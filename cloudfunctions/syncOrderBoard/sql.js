'use strict';

// syncOrderBoard 的 SQL 型数据库写入层（腾讯云开发 SQL 型数据库，MySQL 协议，mysql2 驱动）。
// 职责：把 promilia.wiki 的当日行情快照幂等写入 order_market / order_goods / order_meta。
// 表结构与 getOrderBoard 共用：docs/sql/order-board-sql-schema.sql（唯一键 uk_date_goods_grade_type）。
//
// 环境变量（与 getOrderBoard 同一套，云函数 → 函数配置 → 环境变量）：
//   SQL_HOST / SQL_PORT / SQL_USER / SQL_PASSWORD / SQL_DB，可选 SQL_SSL=1。
// 凭证只存控制台，不入仓库不入日志（AGENTS.md 凭证红线）。
//
// 写入策略：
//   1) 单个事务内先删该 statDate 的 today/next 行，再整批插入——保证源站下架的行不会残留；
//   2) order_goods 遇到新商品 INSERT IGNORE 补底库（图标/稀有度留空，前端兜底）；
//   3) order_meta 记 lastFetchedAtUtc 做幂等，供 index.js 跳过重复同步。

let pool = null;
let mysqlLib = null;
let lastError = '';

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
      connectionLimit: 2,
      enableKeepAlive: true,
      connectTimeout: 8000,
      ssl: process.env.SQL_SSL === '1' ? {} : undefined,
      charset: 'utf8mb4_general_ci'
    });
  }
  return pool;
}

function errBrief(err) {
  return String((err && (err.message || err.errMsg)) || err).slice(0, 200);
}

const Q_TIMEOUT = 20 * 1000;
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
  const [rows] = await withTimeout(getPool().query(sql, params || []), 'query');
  return rows;
}

function diagnose() {
  const need = ['SQL_HOST', 'SQL_PORT', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB'];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) return '环境变量缺失：' + missing.join('、');
  return '环境变量已配置';
}

async function getMeta(key) {
  const rows = await query('SELECT meta_value FROM order_meta WHERE meta_key = ? LIMIT 1', [key]);
  return rows.length ? String(rows[0].meta_value || '') : '';
}

// 整批插入（每批 100 行），mysql2 query 支持 VALUES ? 二维数组展开
async function insertBatches(conn, sql, rows) {
  const size = 100;
  for (let i = 0; i < rows.length; i += size) {
    await conn.query(sql + ' VALUES ?', [rows.slice(i, i + size)]);
  }
}

// 事务写入：删旧 + 插今日/明日 + 补底库 + 更新 meta
// rows 元素顺序须与 INSERT 列顺序一致（见下方常量）
async function replaceBoard(payload) {
  const statDate = payload.statDate;
  const todayRows = payload.today || [];
  const nextRows = payload.next || [];
  const goods = payload.goods || [];
  const now = payload.fetchedAtUtc || '';

  let conn;
  try {
    conn = await withTimeout(getPool().getConnection(), 'getConnection');
    await withTimeout(conn.beginTransaction(), 'beginTransaction');

    const marketCols = '(stat_date, data_status, goods_name, grade, base_price, sell_price, rise_pct, event_name, day_type, note)';
    const marketSql = 'INSERT INTO order_market ' + marketCols;
    // 先删该日行情（含今日与明日），保证源站下架项不残留；唯一键冲突由整批新数据覆盖
    await withTimeout(conn.execute('DELETE FROM order_market WHERE stat_date = ?', [statDate]), 'DELETE market');
    await insertBatches(conn, marketSql, todayRows.concat(nextRows));

    if (goods.length) {
      // 新商品先补底库；已存在行不覆盖人工校准过的 icon/rarity/category
      await insertBatches(conn, 'INSERT IGNORE INTO order_goods (name, icon, rarity, category, sort)', goods);
    }

    const meta = [
      ['lastFetchedAtUtc', now],
      ['updatedAt', statDate],
      ['source', 'promilia.wiki/api/home/v1/market'],
      ['lastSyncAt', new Date().toISOString()]
    ];
    for (const [k, v] of meta) {
      await withTimeout(
        conn.query(
          'INSERT INTO order_meta (meta_key, meta_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE meta_value = VALUES(meta_value)',
          [k, v]
        ),
        'meta ' + k
      );
    }

    await withTimeout(conn.commit(), 'commit');
    conn.release();
    conn = null;
    return { market: todayRows.length + nextRows.length, today: todayRows.length, next: nextRows.length, goods: goods.length };
  } catch (err) {
    lastError = errBrief(err);
    if (conn) {
      try { await conn.rollback(); } catch (_) { /* 回滚失败不影响错误上报 */ }
      try { conn.release(); } catch (_) { /* ignore */ }
    }
    throw err;
  }
}

function getLastError() { return lastError; }

module.exports = { sqlEnabled, getPool, query, getMeta, replaceBoard, errBrief, diagnose, getLastError, withTimeout };
