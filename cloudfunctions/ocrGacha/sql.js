'use strict';

// ocrGacha 的 SQL 型数据库访问层（腾讯云开发 SQL 型数据库，MySQL 协议，mysql2 驱动）。
// 设计原则：SQL 是增强不是依赖——环境变量未配置或任何 SQL 报错时一律返回空/失败标记，
// 由 index.js 回退到文档型老路，绝不让抽卡分析开天窗（AGENTS.md 三件套兜底约定）。
//
// 所需云函数环境变量（云开发控制台 → 云函数 → ocrGacha → 函数配置 → 环境变量）：
//   SQL_HOST / SQL_PORT / SQL_USER / SQL_PASSWORD / SQL_DB，可选 SQL_SSL=1、SQL_MIGRATE_TOKEN。
// 密码只存控制台环境变量与用户本地 DBX，不入仓库不入日志（AGENTS.md 凭证红线）。
//
// 表结构：docs/sql/gacha-sql-schema.sql；名单播种：docs/sql/gacha-roster-seed.sql。

let pool = null;
let mysqlLib = null;
const ROSTER_TTL = 5 * 60 * 1000; // 名单缓存 5 分钟（getHeroOverride 同款口径）
let rosterCache = { data: null, at: 0 };
let verdictCache = { data: null, at: 0 }; // 观运评价分档缓存（gacha_verdict 表）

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
      connectionLimit: 3, // 云函数多实例并发，池子必须小
      enableKeepAlive: true,
      connectTimeout: 8000,
      ssl: process.env.SQL_SSL === '1' ? {} : undefined,
      charset: 'utf8mb4_general_ci'
    });
  }
  return pool;
}

// 错误摘要：只留 message 前 160 字符，不回显连接串/密码
function errBrief(err) {
  return String((err && (err.message || err.errMsg)) || err).slice(0, 160);
}

// 硬超时：mysql2 的 connectTimeout 覆盖不了 DNS 解析挂住等场景（实测云函数会吊死到 60s 上限），
// 所有 SQL 操作统一 race 一个 10s 定时器，超时必有错误结论。
const Q_TIMEOUT = 10 * 1000;
function withTimeout(promise, label) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('SQL_TIMEOUT（' + label + ' 超过 ' + Q_TIMEOUT + 'ms，多为网络/内网地址不通）')), Q_TIMEOUT);
    })
  ]).finally(() => clearTimeout(timer));
}

// ── 官方名单（云控）：出新卡 INSERT gacha_roster 一行，5 分钟内生效，无需发版 ────────
// 返回 { byName: {名称: {rarity, kind}}, alias: {别名: 官方名} }；未启用/出错返回 null（调用方回退静态表）
async function loadRoster(force) {
  if (!sqlEnabled()) return null;
  if (!force && rosterCache.data && Date.now() - rosterCache.at < ROSTER_TTL) return rosterCache.data;
  try {
    const [rows] = await withTimeout(getPool().query('SELECT name, rarity, kind, alias FROM gacha_roster'), 'SELECT roster');
    const data = { byName: {}, alias: {} };
    for (const row of rows) {
      data.byName[row.name] = { rarity: Number(row.rarity) || 0, kind: String(row.kind || '') };
      const alias = String(row.alias || '').trim();
      if (alias) {
        for (const a of alias.split(/[;；,，]/).map((s) => s.trim()).filter(Boolean)) {
          if (!data.alias[a]) data.alias[a] = row.name;
        }
      }
    }
    rosterCache = { data, at: Date.now() };
    return data;
  } catch (err) {
    console.error('[ocrGacha][sql] 名单读取失败（回退静态表）：', errBrief(err));
    return null;
  }
}

// ── 写入：INSERT IGNORE 按 dedup_key 去重，分块提交 ────────────────────────────────
// 记录须已完成纠偏；时间形如 '2026-11-27 09:52:00'。返回 { inserted }；SQL 未启用返回 null。
function dedupKeyOf(r) {
  return [r.time, r.name, r.rarity, (r.footPage === undefined || r.footPage === null) ? 0 : r.footPage, (r.row === undefined || r.row === null) ? 0 : r.row].join('|');
}

const CHUNK = 200;
async function insertRecords(records) {
  if (!sqlEnabled() || !records || !records.length) return null;
  const rows = [];
  for (const r of records) {
    if (!r || !r.name || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(r.time || ''))) continue;
    rows.push([
      String(r.uid || ''), String(r.poolId || ''), String(r.poolName || ''), String(r.name),
      r.nameConfirmed === false ? 0 : 1, Number(r.rarity) || 0, String(r.time),
      r.footPage == null ? null : Number(r.footPage), r.pageTotal == null ? null : Number(r.pageTotal),
      r.imgIndex == null ? null : Number(r.imgIndex), r.row == null ? null : Number(r.row), dedupKeyOf(r)
    ]);
  }
  if (!rows.length) return { inserted: 0 };
  let inserted = 0;
  try {
    const sql = 'INSERT IGNORE INTO gacha_record (uid, pool_id, pool_name, name, name_confirmed, rarity, draw_time, foot_page, page_total, img_index, row_idx, dedup_key) VALUES ?';
    for (let i = 0; i < rows.length; i += CHUNK) {
      const [res] = await withTimeout(getPool().query(sql, [rows.slice(i, i + CHUNK)]), 'INSERT');
      inserted += Number(res.affectedRows) || 0;
    }
    return { inserted };
  } catch (err) {
    console.error('[ocrGacha][sql] 记录写入失败（不影响文档型链路）：', errBrief(err));
    return null;
  }
}

async function insertBatch(uid, fileIds, recordCount) {
  if (!sqlEnabled() || !uid) return;
  try {
    await withTimeout(getPool().query('INSERT INTO gacha_batch (uid, file_ids, record_count) VALUES (?, ?, ?)', [
      String(uid), JSON.stringify(fileIds || []), recordCount == null ? null : Number(recordCount)
    ]), 'INSERT batch');
  } catch (err) {
    console.error('[ocrGacha][sql] 批次写入失败：', errBrief(err));
  }
}

// ── 读取：按 UID 取全部记录，映射回文档型记录形状（time 保持 'YYYY-MM-DD HH:MM:SS' 字符串）──
// 出错返回 null（调用方只合并文档型数据）。
async function selectByUid(uid) {
  if (!sqlEnabled() || !uid) return null;
  try {
    const [rows] = await withTimeout(getPool().query(
      'SELECT uid, pool_id, pool_name, name, name_confirmed, rarity, DATE_FORMAT(draw_time, "%Y-%m-%d %H:%i:%s") AS t, foot_page, page_total, img_index, row_idx FROM gacha_record WHERE uid = ? ORDER BY draw_time DESC',
      [String(uid)]
    ), 'SELECT by uid');
    return rows.map((row) => ({
      uid: row.uid,
      time: row.t,
      name: row.name,
      nameConfirmed: Number(row.name_confirmed) === 1,
      rarity: Number(row.rarity) || 0,
      poolId: row.pool_id,
      poolName: row.pool_name,
      footPage: row.foot_page == null ? 0 : Number(row.foot_page),
      pageTotal: row.page_total == null ? 0 : Number(row.page_total),
      imgIndex: row.img_index == null ? 0 : Number(row.img_index),
      row: row.row_idx == null ? 0 : Number(row.row_idx)
    }));
  } catch (err) {
    console.error('[ocrGacha][sql] 记录读取失败（仅用文档型数据）：', errBrief(err));
    return null;
  }
}

// ── 删除：clear / softDelete 时同步清 SQL，避免已删数据被合并读"复活"（失败不阻断主流程）──
async function deleteByUid(uid) {
  if (!sqlEnabled() || !uid) return;
  try {
    await withTimeout(getPool().query('DELETE FROM gacha_record WHERE uid = ?', [String(uid)]), 'DELETE');
  } catch (err) {
    console.error('[ocrGacha][sql] 记录删除失败：', errBrief(err));
  }
}

// ── 连通性诊断：pingSql action 专用。10s 内必有结论，直接回答"云函数到 SQL 通不通" ──
async function pingSql() {
  if (!sqlEnabled()) return { enabled: false, note: 'SQL 环境变量未配置' };
  const t0 = Date.now();
  try {
    await withTimeout(getPool().query('SELECT 1'), 'ping SELECT 1');
    const [rows] = await withTimeout(getPool().query(
      'SELECT (SELECT COUNT(*) FROM gacha_record) AS recordCount, (SELECT COUNT(*) FROM gacha_roster) AS rosterCount, (SELECT COUNT(*) FROM gacha_batch) AS batchCount'
    ), 'ping counts');
    return { enabled: true, ok: true, ms: Date.now() - t0, counts: rows[0] };
  } catch (err) {
    return { enabled: true, ok: false, ms: Date.now() - t0, error: errBrief(err) };
  }
}

// ── 观运评价分档（云控）：DBX 改 gacha_verdict 即生效（5 分钟缓存），拉不到返回 null 由客户端内置兜底 ──
async function loadVerdict(force) {
  if (!sqlEnabled()) return null;
  if (!force && verdictCache.data && Date.now() - verdictCache.at < ROSTER_TTL) return verdictCache.data;
  try {
    const [rows] = await withTimeout(getPool().query('SELECT min_score, title, comment FROM gacha_verdict ORDER BY min_score DESC'), 'SELECT verdict');
    const data = rows
      .map((row) => ({ min: Number(row.min_score) || 0, title: String(row.title || ''), comment: String(row.comment || '') }))
      .filter((t) => t.title);
    verdictCache = { data, at: Date.now() };
    return data.length ? data : null;
  } catch (err) {
    console.error('[ocrGacha][sql] 评价分档读取失败（回退内置）：', errBrief(err));
    return null;
  }
}

module.exports = { sqlEnabled, loadRoster, loadVerdict, insertRecords, insertBatch, selectByUid, deleteByUid, pingSql, dedupKeyOf, errBrief };
