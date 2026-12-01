'use strict';

// 定时同步 promilia.wiki 行情 → SQL 数据库（2026-12-01）。
// 触发：config.json 的 timer，每天北京时间 01:30（源站约 00:01 抓取，留 1.5h 余量）；
//       也可在云开发控制台手动测试调用（event.force / event.allowStale 见下）。
//
// 数据源：https://promilia.wiki/api/home/v1/market（no-store 实时接口）。
//   /market 页面是 Next.js 客户端渲染，HTML 内不含行情，因此只抓接口、不抓页面。
// 状态口径：仅 status === 'current' 才写库；stale 时跳过，避免把过期快照覆盖成"今日行情"。
// 幂等：order_meta.lastFetchedAtUtc 与接口 fetchedAtUtc 相同则跳过（除非 force）。
//
// 入参（均可选）：
//   { force: true }      忽略 fetchedAtUtc 幂等，仍受 stale 拦截
//   { allowStale: true } 允许 stale 数据入库（仅调试用，不建议）
// 环境变量：SQL_HOST / SQL_PORT / SQL_USER / SQL_PASSWORD / SQL_DB（可选 SQL_SSL=1），
//   与 getOrderBoard 同一套；凭证只存控制台，不入仓库不入日志。

const https = require('https');
const sqlLayer = require('./sql.js');

const API_URL = 'https://promilia.wiki/api/home/v1/market';
const GRADES = ['普通', '优质', '卓越', '完美', '臻品'];
const FETCH_TIMEOUT = 25 * 1000;

function ok(message, extra) {
  return Object.assign({ code: 0, message: String(message || 'success').slice(0, 200) }, extra || {});
}
function fail(message, extra) {
  return Object.assign({ code: 1, message: String(message || '同步失败').slice(0, 200) }, extra || {});
}

// Node 内置 https 拉取 JSON，避免额外依赖；显式 identity 防压缩（云函数无需解压）
function fetchJson(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'Accept': 'application/json',
        'Accept-Encoding': 'identity',
        'User-Agent': 'qbxzs-order-board-sync/1.0'
      },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('HTTP ' + res.statusCode));
        return;
      }
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buf += chunk;
        if (buf.length > 4 * 1024 * 1024) {
          reject(new Error('响应超过 4MB，已中止'));
          res.destroy();
        }
      });
      res.on('end', () => {
        try { resolve(JSON.parse(buf)); }
        catch (e) { reject(new Error('JSON 解析失败：' + e.message)); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('请求超时（' + timeoutMs + 'ms）')));
    req.on('error', reject);
  });
}

// 商品名带品质前缀（如"普通夏露露风味烤串"）→ { grade, goodsName }；无前缀视为"单品"
function splitName(name) {
  const raw = String(name || '').trim();
  for (const grade of GRADES) {
    if (raw.startsWith(grade)) return { grade, goodsName: raw.slice(grade.length) };
  }
  return { grade: '单品', goodsName: raw };
}

function bjDate(iso) {
  // 抓取时间转北京日期时间，仅用于日志/诊断，不参与写库
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 8 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

// 接口快照 → SQL 行。今日/明日分别映射 day_type，null 价格/涨幅按 0 存（与 seed 口径一致）
function toRows(snapshot) {
  const statDate = String(snapshot.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(statDate)) throw new Error('快照 date 非法：' + statDate);
  const todayEvent = String(snapshot.todayEvent || '');
  const nextEvent = String(snapshot.tomorrowEvent || '');

  const goodsMap = new Map();
  function mapItem(item, dayType) {
    const parsed = splitName(item.name);
    const goodsName = parsed.goodsName;
    if (!goodsName) return null;
    const itemId = String(item.itemId || '');
    if (!goodsMap.has(goodsName)) {
      // 新商品补底库：图标/稀有度/分类留空，不影响已有的人工校准数据
      goodsMap.set(goodsName, [goodsName, '', '', '', 9999]);
    }
    return [
      statDate,
      'today', // data_status：由接口写入的都视为当日更新
      goodsName,
      parsed.grade,
      Number(item.basePrice) || 0,
      Number(item.calculatedPrice) || 0,
      Number(item.marketPercent) || 0,
      dayType === 'today' ? todayEvent : nextEvent,
      dayType,
      (dayType === 'next' ? '涨幅未公布;' : '') + (itemId ? 'itemId=' + itemId : '')
    ];
  }

  const today = (Array.isArray(snapshot.prices) ? snapshot.prices : [])
    .map((x) => mapItem(x, 'today')).filter(Boolean);
  const next = (Array.isArray(snapshot.tomorrowItems) ? snapshot.tomorrowItems : [])
    .map((x) => mapItem(x, 'next')).filter(Boolean);
  if (!today.length && !next.length) throw new Error('快照中无可用行情行');
  return { statDate, today, next, goods: Array.from(goodsMap.values()) };
}

exports.main = async (event = {}) => {
  if (!sqlLayer.sqlEnabled()) {
    return fail('SQL 环境变量未配置：' + sqlLayer.diagnose() + '（在函数配置中添加后重新部署）');
  }
  let payload;
  try {
    payload = await fetchJson(API_URL + '?ts=' + Date.now(), FETCH_TIMEOUT);
  } catch (err) {
    return fail('抓取源站失败：' + sqlLayer.errBrief(err));
  }

  const status = String(payload.status || '');
  const snapshot = payload.snapshot || {};
  const fetchedAtUtc = String(snapshot.fetchedAtUtc || '');
  const statDate = String(snapshot.date || '').slice(0, 10);
  const base = {
    sourceStatus: status,
    sourceDate: statDate,
    fetchedAtUtc,
    fetchedAtBj: bjDate(fetchedAtUtc)
  };

  if (status !== 'current' && !event.allowStale) {
    return ok('源站状态为 ' + status + '，跳过写入（避免过期快照冒充今日行情）', Object.assign(base, { skipped: 'stale' }));
  }

  let mapped;
  try {
    mapped = toRows(snapshot);
  } catch (err) {
    return fail('快照解析失败：' + sqlLayer.errBrief(err), base);
  }

  if (!event.force) {
    try {
      const last = await sqlLayer.getMeta('lastFetchedAtUtc');
      if (last && last === fetchedAtUtc) {
        return ok('数据未变化，跳过写入（fetchedAtUtc 相同）', Object.assign(base, { skipped: 'unchanged' }));
      }
    } catch (err) {
      return fail('读取同步状态失败：' + sqlLayer.errBrief(err), base);
    }
  }

  try {
    const written = await sqlLayer.replaceBoard({
      statDate: mapped.statDate,
      today: mapped.today,
      next: mapped.next,
      goods: mapped.goods,
      fetchedAtUtc
    });
    return ok('同步完成：' + written.market + ' 行行情（今日 ' + written.today + ' / 明日 ' + written.next + '）', Object.assign(base, {
      written,
      allowStale: Boolean(event.allowStale),
      force: Boolean(event.force)
    }));
  } catch (err) {
    return fail('写库失败：' + sqlLayer.errBrief(err) + '（' + sqlLayer.diagnose() + '）', base);
  }
};
