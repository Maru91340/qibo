'use strict';

// getOrderBoard 的 SQL 型数据库访问层（腾讯云开发 SQL 型数据库，MySQL 协议，mysql2 驱动）。
// 设计原则：SQL 是唯一数据源（依赖 seed）——环境变量未配置或任何 SQL 报错时返回 null，
// 由 index.js 返回失败状态，客户端展示空列表 + 重试按钮，不用静态兜底冒充实时行情。
// 云函数超时用户已设为 60s；本层单次查询硬超时 10s，避免单次慢查询拖垮整体。
//
// 所需云函数环境变量（云开发控制台 → 云函数 → getOrderBoard → 函数配置 → 环境变量）：
//   SQL_HOST / SQL_PORT / SQL_USER / SQL_PASSWORD / SQL_DB，可选 SQL_SSL=1。
// 密码只存控制台环境变量与用户本地 DBX，不入仓库不入日志（AGENTS.md 凭证红线）。
//
// 表结构：docs/sql/order-board-sql-schema.sql；种子：docs/sql/order-board-seed.sql。
// 日期回退：查询指定 stat_date，无记录则取 <= 该日期的最近一日并标记 data_status='yesterday'。

let pool = null;
let mysqlLib = null;

function sqlEnabled() {
  return Boolean(process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_PASSWORD && process.env.SQL_DB);
}

function getPool() {
  if (!pool) {
    if (!mysqlLib) mysqlLib = require('mysql2/promise');
    pool = mysqlLib.createPool({
      host: process.env.SQL_HOST,
      port: Number(process.env.SQL_PORT) || 3306,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB,
      connectionLimit: 3,
      enableKeepAlive: true,
      connectTimeout: 8000,
      ssl: process.env.SQL_SSL === '1' ? {} : undefined,
      charset: 'utf8mb4_general_ci',
      // DATE 列默认返回 JS Date 对象：每行是独立实例，=== 比引用会让回退分支的
      // rows.filter(r => r.stat_date === statDate) 把 294 行过滤成 1 行，且 JSON
      // 序列化成 ISO 串（11-30T00:00:00.000Z）。这里让驱动直接返回 'YYYY-MM-DD' 字符串。
      dateStrings: true
    });
  }
  return pool;
}

function errBrief(err) {
  return String((err && (err.message || err.errMsg)) || err).slice(0, 160);
}

const Q_TIMEOUT = 10 * 1000;
function withTimeout(promise, label) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('SQL_TIMEOUT（' + label + ' 超过 ' + Q_TIMEOUT + 'ms）')), Q_TIMEOUT);
    })
  ]).finally(() => clearTimeout(timer));
}

async function query(sql, params) {
  const [rows] = await withTimeout(getPool().execute(sql, params || []), 'query');
  return rows;
}

function todayStr() {
  // 云函数运行环境通常是 UTC；直接 getDate() 会把北京时间当天 00:00-08:00 算成前一天，
  // 导致 11-30 凌晨查 11-29、命中不到种子里的 11-30 行情。统一按 UTC+8（Asia/Shanghai）取业务日期。
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 日期归一化：无论驱动返回 'YYYY-MM-DD' 字符串还是 JS Date 对象，统一成 'YYYY-MM-DD'。
// 作为 dateStrings:true 之外的第二层保险——即使连接池配置被覆盖，回退分支也不会再把
// 同一天的多行过滤成 1 行，isToday 比较和前端 dateLabel.slice(5) 也保持正确。
function dayKey(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

// 拉取订单看板数据：resolveDay 为客户端请求的日期（YYYY-MM-DD），空则取今日。
// 返回 null 表示 SQL 不可用/无数据，交给 index.js 返回失败状态（客户端空列表 + 重试）。
// 诊断：为何 SQL 不可用（不回显凭证值，只报缺失项与错误摘要）
function diagnose() {
  const need = ['SQL_HOST', 'SQL_PORT', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB'];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) return '环境变量缺失：' + missing.join('、');
  return '环境变量已配置';
}

async function fetchBoard(resolveDay) {
  if (!sqlEnabled()) return null;
  const wanted = /^\d{4}-\d{2}-\d{2}$/.test(resolveDay || '') ? resolveDay : todayStr();
  try {
    // 1) 先查请求日的行情；2) 无记录则回退 <= 该日的最近一日，标记 yesterday
    const cols = 'SELECT stat_date, goods_name, grade, base_price, sell_price, rise_pct, event_name, day_type, note ';
    let rows = await query(
      cols + 'FROM order_market WHERE stat_date = ? ORDER BY day_type, sell_price DESC',
      [wanted]
    );
    let isToday = true;
    // 预告态：快照日 D 的 next 行归属 D+1。查询日恰为 D+1 且源站尚未更新时，
    // 把 D 的「明日预告」当作「今日预告」返回，避免昨日行情冒充今日，也避免顶部
    // 一直挂「数据截止」——那份预告本来就是今天的数据。
    let forecast = false;
    let forecastDate = '';
    let statDate = wanted;
    if (!rows.length) {
      // 请求日无记录：先回退 <= 该日的最近一日；若种子是提前抓取的次日数据，再向后找最近一日。
      rows = await query(
        cols + 'FROM order_market WHERE stat_date <= ? ORDER BY stat_date DESC, day_type, sell_price DESC LIMIT 1000',
        [wanted]
      );
      if (!rows.length) {
        rows = await query(
          cols + 'FROM order_market WHERE stat_date > ? ORDER BY stat_date ASC, day_type, sell_price DESC LIMIT 1000',
          [wanted]
        );
      }
      if (!rows.length) {
        // 精确诊断：区分「连错库/表空」和「种子日期不匹配」，避免笼统提示执行 seed.sql。
        const probe = await query('SELECT COUNT(*) AS cnt, MIN(stat_date) AS minDate, MAX(stat_date) AS maxDate FROM order_market');
        const p = probe[0] || {};
        lastError = '未查到 ' + wanted + ' 的行情（order_market 共 ' + Number(p.cnt || 0) + ' 行'
          + (p.minDate ? '，日期范围 ' + p.minDate + ' ~ ' + p.maxDate : '') + '）';
        return null;
      }
      statDate = dayKey(rows[0].stat_date);
      isToday = statDate === wanted;
      // 快照次日 = 查询日 → 该快照的 next 行就是「今天」的预告
      if (!isToday && /^\d{4}-\d{2}-\d{2}$/.test(statDate)) {
        const d = new Date(statDate + 'T00:00:00.000Z');
        d.setUTCDate(d.getUTCDate() + 1);
        if (d.toISOString().slice(0, 10) === wanted) {
          forecast = true;
          forecastDate = wanted;
        }
      }
      rows = rows.filter((r) => dayKey(r.stat_date) === statDate);
    }
    // 2) 商品底库（图标/稀有度）
    let goods = [];
    try {
      goods = await query('SELECT name, icon, rarity, category, sort FROM order_goods ORDER BY sort, name');
    } catch (e) { goods = []; }
    const goodsMap = {};
    goods.forEach((g) => { goodsMap[g.name] = g; });

    // 3) 元信息 updatedAt
    let updatedAt = '';
    try {
      const meta = await query("SELECT meta_value FROM order_meta WHERE meta_key = 'updatedAt' LIMIT 1");
      updatedAt = meta.length ? meta[0].meta_value : '';
    } catch (e) { updatedAt = ''; }

    const todayRows = rows.filter((r) => r.day_type === 'today').map((r) => ({
      name: r.goods_name,
      grade: r.grade,
      base: Number(r.base_price),
      price: Number(r.sell_price),
      rise: Number(r.rise_pct),
      event: r.event_name,
      note: r.note,
      image: goodsMap[r.goods_name] ? goodsMap[r.goods_name].icon : '',
      rarity: goodsMap[r.goods_name] ? goodsMap[r.goods_name].rarity : ''
    }));
    const nextRows = rows.filter((r) => r.day_type === 'next').map((r) => ({
      name: r.goods_name,
      grade: r.grade,
      base: Number(r.base_price),
      price: Number(r.sell_price),
      rise: Number(r.rise_pct),
      event: r.event_name,
      note: r.note,
      image: goodsMap[r.goods_name] ? goodsMap[r.goods_name].icon : ''
    }));

    // 预告态兼容（2026-12-01）：已提交审核的小程序版本里，service 层尚未透传 forecast，
    // 前端的预告态 UI 用不上。这里直接把数据整形为「今日口径」：statDate=今天、isToday=true，
    // today 用快照的明日名单（基础价、涨幅 0），避免顶部显示「数据截止」、卡片显示
    // 「昨日」和昨日 +35% 冒充今日。等下次发版 service 层透传 forecast 后，前端会自动
    // 切换到更完整的「今日预告」展示。源站转正写入今日行情后本分支自然不再触发。
    if (forecast && nextRows.length) {
      const asToday = nextRows.map((r) => Object.assign({}, r, { price: r.base, rise: 0 }));
      return {
        code: 0,
        message: 'success',
        data: {
          statDate: forecastDate,
          isToday: true,
          forecast: true,
          forecastDate,
          updatedAt,
          source: 'sql',
          today: asToday,
          next: nextRows,
          goods
        }
      };
    }

    return {
      code: 0,
      message: 'success',
      data: {
        statDate,
        isToday,
        forecast,
        forecastDate,
        updatedAt,
        source: 'sql',
        today: todayRows,
        next: nextRows,
        goods
      }
    };
  } catch (err) {
    // 记入 lastError，供 index.js 拼出可诊断的失败原因（只摘要，不含凭证）
    lastError = errBrief(err);
    return null; // 任何 SQL 异常都返回失败状态，由客户端展示空列表 + 重试
  }
}

let lastError = '';
function getLastError() { return lastError; }

module.exports = { sqlEnabled, fetchBoard, errBrief, diagnose, getLastError };
