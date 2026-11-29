'use strict';

// 云函数：抽卡截图 OCR 识别 + 持久化抽卡分析记录。
// action（默认 ocr，兼容旧调用 { fileID }）：
//   ocr        : 传 fileID，返回聚类文本行 lines（微信 openapi.ocr.printedText）
//   save       : 传 uid + records（可选 fileIds 截图清单），文档型去重合并写入 gacha_analysis（doc id = uid），
//                并把合并后全量记录回写 SQL 型数据库 gacha_record（INSERT IGNORE 幂等，存量大文档随保存自愈迁移）
//   load       : 传 uid，返回该 UID 已持久化的记录（文档型 ∪ SQL 合并去重，SQL 优先）
//   loadByOpenid: 不传参，用调用者 openid 找到其最近绑定的 uid 并返回记录（免上传看历史）
//   clear      : 传 uid，清空该 UID 的记录（开发调试用）
//   migrateToSql: 传 token（须等于环境变量 SQL_MIGRATE_TOKEN），分批把 gacha_analysis 存量灌入 SQL（skip/pageSize 游标续跑）
//   pingSql     : 传 token，诊断云函数 → SQL 连通性（10s 内必有结论，回答"内网通不通"）
//   exportAll   : 传 token，分批导出 gacha_analysis 原始记录 JSON（云函数→SQL 不通时的兜底：
//                 控制台逐页复制响应存 .json → 本地 node scripts/gacha-export-to-sql.mjs 生成 .sql → DBX 执行）
// openid 绑定：集合 gacha_openid_binding，doc id = openid，存 { uid, updatedAt }。
// 去重键：time|name|rarity|footPage|row（文档型与 SQL gacha_record.dedup_key 同口径）。排序：时间降序 → 页脚页码升序 → 图片序号 → 行序。
// 名单云控：纠偏优先读 SQL gacha_roster（5 分钟缓存），失败回退静态 rarity-map.js——出新卡 INSERT 一行即生效，无需发版。
// 观运评价云控：好运值称号/评语读 SQL gacha_verdict（5 分钟缓存），load/save/loadByOpenid 响应附带 verdictTiers，DBX 改字即生效。
// SQL 接入环境变量与建表见 cloudfunctions/ocrGacha/sql.js 头注与 docs/sql/；未配置时全链路回退文档型，行为同旧版。
// 额度：微信服务市场 OCR 免费 100 次/天（挂资源方小程序）。

const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// 稀有度纠偏表（scripts/gen-rarity-map.mjs 从 pools.js 官方名单生成）：
// 名称命中名单的记录一律以名单为准——OCR 常把小字号「(N星)」误读（三星灵子被存成五星，好运值虚高），
// save/load 时按名称归一，可自动清洗旧版入库的脏数据。
const { RARITY_BY_NAME } = require('./rarity-map.js');
const sqlLayer = require('./sql.js');

const COLLECTION = 'gacha_analysis';
const BINDING_COLLECTION = 'gacha_openid_binding';
// 伪删除归档：整份数据复制到归档集合后再清空活动文档，留档可查、可恢复
const ARCHIVE_COLLECTION = 'gacha_analysis_archived';
// 每用户每日 OCR 次数限制（服务端强制，不向客户端暴露具体数值）
const QUOTA_COLLECTION = 'ocr_quota';
const OCR_DAILY_LIMIT = 80;
// 限额按北京时间自然日归档
const quotaDay = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const db = cloud.database();

function response(code, message, data) {
  return { code, message, data };
}

async function ensureCollection() {
  for (const name of [COLLECTION, BINDING_COLLECTION, ARCHIVE_COLLECTION, QUOTA_COLLECTION]) {
    try {
      await db.createCollection(name);
    } catch (err) {
      // 集合已存在时忽略；其他错误在后续读写中暴露
    }
  }
}

// 去重键含页脚页码与行序：OCR 时间只到分钟，同分钟同名的多条抽卡（十连双黄常见）不能被误并。
// 缺字段按 0 归一（与 sql.js dedupKeyOf 完全同口径，两套存储才能对齐合并）。
function dedupKey(r) {
  return [r && r.time, r && r.name, r && r.rarity, Number(r && r.footPage) || 0, Number(r && r.row) || 0].join('|');
}

// 调用者 openid：小程序云调用会注入，兼容本地调试缺省。
function getOpenid() {
  try {
    const wxCtx = cloud.getWXContext();
    return (wxCtx && (wxCtx.OPENID || wxCtx.openid)) || '';
  } catch (err) {
    return '';
  }
}

function sortRecords(list) {
  return list.slice().sort((a, b) => {
    const ta = String((a && a.time) || '');
    const tb = String((b && b.time) || '');
    if (ta !== tb) return tb.localeCompare(ta); // 时间降序：越新越靠前
    const pa = Number((a && a.footPage) || 0);
    const pb = Number((b && b.footPage) || 0);
    if (pa !== pb) return pa - pb; // 页脚 1/4 比 2/4 新
    const ia = Number((a && a.imgIndex) || 0);
    const ib = Number((b && b.imgIndex) || 0);
    if (ia !== ib) return ia - ib;
    return Number((a && a.row) || 0) - Number((b && b.row) || 0);
  });
}

// ── 纠偏：名单云控优先（SQL gacha_roster，loadRoster 内置 5 分钟缓存），失败回退静态 rarity-map.js ──
function rosterToRarityMap(roster) {
  const map = {};
  Object.keys(roster.byName || {}).forEach((n) => { map[n] = roster.byName[n].rarity; });
  return map;
}

// 一次取名单（缓存命中则零开销）；SQL 未启用/出错时返回静态表口径
async function resolveRarityMap() {
  const roster = await sqlLayer.loadRoster();
  return roster ? rosterToRarityMap(roster) : RARITY_BY_NAME;
}

// 稀有度纠偏：名称在官方名单里的记录一律以名单为准（同名卡牌稀有度固定，OCR 数字不可信）。
function correctRarity(r, rarityByName) {
  if (!r || !r.name) return r;
  const known = rarityByName[r.name];
  if (known === undefined || Number(r.rarity) === known) return r;
  console.log('[ocrGacha] 稀有度纠偏：' + r.name + ' ' + r.rarity + '星 → ' + known + '星');
  return Object.assign({}, r, { rarity: known });
}

// 名字纠偏：先查 gacha_roster.alias 精确别名（DBX 里随时补一行即生效）；未命中时在同稀有度的官方名单里
// 做保守相似度匹配（最长公共子序列占比 ≥0.5 且显著优于第二名才纠），无法确认的误读保持原样不硬猜。
function lcsRatio(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || !y) return 0;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i += 1) {
    const cur = [0];
    for (let j = 1; j <= y.length; j += 1) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[y.length] / Math.max(x.length, y.length);
}

function correctName(r, rarityByName, aliasMap) {
  if (!r || !r.name) return r;
  let name = String(r.name);
  const alias = aliasMap || {};
  if (alias[name] && rarityByName[alias[name]] !== undefined) {
    console.log('[ocrGacha] 别名纠偏：' + name + ' → ' + alias[name]);
    name = alias[name];
    return Object.assign({}, r, { name, nameConfirmed: true });
  }
  if (rarityByName[name] !== undefined) return Object.assign({}, r, { name, nameConfirmed: true });
  const rarity = Number(r.rarity) || 0;
  if (!rarity) return Object.assign({}, r, { name, nameConfirmed: false });
  let best = '';
  let bestScore = 0;
  let second = 0;
  Object.keys(rarityByName).forEach((n) => {
    if (rarityByName[n] !== rarity) return;
    const score = lcsRatio(name, n);
    if (score > bestScore) {
      second = bestScore;
      best = n;
      bestScore = score;
    } else if (score > second) {
      second = score;
    }
  });
  if (bestScore < 0.5 || bestScore - second < 0.1) return Object.assign({}, r, { name, nameConfirmed: false });
  console.log('[ocrGacha] 名字纠偏：' + name + ' → ' + best);
  return Object.assign({}, r, { name: best, nameConfirmed: true });
}

// 单条纠偏（入参名单已解析）；nameConfirmed=false 表示名单外（官方新卡未收录），记录保留不吞、待补名单后重纠
function correctRecord(r, rarityByName, aliasMap) {
  const fixed = correctRarity(correctName(r, rarityByName, aliasMap), rarityByName);
  if (!fixed || !fixed.name) return fixed;
  return Object.assign({}, fixed, { nameConfirmed: rarityByName[fixed.name] !== undefined });
}

// ── 每日 OCR 配额：按 openid + 北京时间自然日计数 ──
async function ocrQuotaOf(openid) {
  const id = openid + '_' + quotaDay();
  const res = await db.collection(QUOTA_COLLECTION).doc(id).get().catch(() => ({ data: null }));
  return { id, count: Number((res.data && res.data.count) || 0) };
}

async function ocrQuotaInc(id) {
  try {
    const _ = db.command;
    await db.collection(QUOTA_COLLECTION).doc(id).update({ data: { count: _.inc(1), updatedAt: Date.now() } });
  } catch (err) {
    // 首次使用文档不存在：直接建档
    await db.collection(QUOTA_COLLECTION).doc(id).set({ data: { count: 1, updatedAt: Date.now() } }).catch(() => null);
  }
}

// ── OCR 识别单张截图 ──
async function recognize(fileID, quotaKey) {
  console.log('[ocrGacha] 入口(OCR)，fileID =', fileID);
  if (!fileID) {
    console.warn('[ocrGacha] [失败] 缺少 fileID，直接返回 40001');
    return response(40001, '缺少 fileID', null);
  }

  // 每日次数预检：超额直接拒绝，不再调用商用 OCR（文案不暴露具体限额）
  let quota = null;
  if (quotaKey) {
    quota = await ocrQuotaOf(quotaKey);
    if (quota.count >= OCR_DAILY_LIMIT) {
      console.log('[ocrGacha] 今日 OCR 次数已达上限 quotaKey = ' + String(quotaKey).slice(0, 8) + '…，已用 ' + quota.count);
      return response(40030, '今日识别次数已用完，明天再来观测吧', { exhausted: true });
    }
  }

  let url = '';
  try {
    const urlRes = await cloud.getTempFileURL({ fileList: [fileID] });
    url = urlRes && urlRes.fileList && urlRes.fileList[0] && urlRes.fileList[0].tempFileURL;
    console.log('[ocrGacha] getTempFileURL ' + (url ? '成功' : '未取得 URL') + '，url =', url);
  } catch (err) {
    console.error('[ocrGacha] [失败] 获取图片地址抛错：', (err && (err.errMsg || err.message)) || err);
    return response(40002, '获取图片地址失败：' + ((err && (err.errMsg || err.message)) || ''), null);
  }
  if (!url) {
    console.error('[ocrGacha] [失败] fileID 换不到临时 URL，fileID = ' + fileID);
    return response(40002, '获取图片地址失败', null);
  }

  let ocrRes;
  try {
    ocrRes = await cloud.openapi.ocr.printedText({ type: 'general', imgUrl: url });
    const dets = (ocrRes && ocrRes.items) || [];
    console.log('[ocrGacha] OCR 服务调用成功，文字块数量 = ' + dets.length);
    console.log('[ocrGacha] OCR 原始文字块：', JSON.stringify(dets.map((d) => d.text)));
  } catch (err) {
    console.error('[ocrGacha] [失败] OCR 服务调用失败：', JSON.stringify({
      errMsg: err && err.errMsg,
      message: err && err.message,
      errCode: err && err.errCode,
      code: err && err.code
    }));
    return response(50001, (err && (err.errMsg || err.message)) || 'OCR 识别失败', null);
  }

  const detections = (ocrRes && ocrRes.items) || [];
  const blocks = detections
    .map((d) => {
      const p = d.pos || {};
      const top = (p.left_top && p.left_top.y) || 0;
      const bottom = (p.right_bottom && p.right_bottom.y) || 0;
      const left = (p.left_top && p.left_top.x) || 0;
      const text = String(d.text || '').trim();
      return { text, left, cy: (top + bottom) / 2, h: Math.max(1, bottom - top) };
    })
    .filter((b) => b.text);
  console.log('[ocrGacha] 过滤空文本后有效文字块 = ' + blocks.length);

  blocks.sort((a, b) => a.cy - b.cy);
  // 按行聚类：以「行首块」为锚做纵向重叠判定。不能用运行均值当行锚——
  // 均值会被后并入的块持续拉低，阈值又随最高块放大，整页会一路“漂移”并成一行（前端拿到 x 排序的乱序长串）。
  const rows = [];
  for (const b of blocks) {
    const last = rows[rows.length - 1];
    // 与锚块纵向重叠 ≥ 较矮者一半，或中心距 ≤12px，视为同一行
    const overlap = last
      ? Math.min(last.cy + last.h / 2, b.cy + b.h / 2) - Math.max(last.cy - last.h / 2, b.cy - b.h / 2)
      : 0;
    if (last && (Math.abs(b.cy - last.cy) <= 12 || overlap >= Math.min(last.h, b.h) * 0.5)) {
      last.items.push(b);
      last.h = Math.max(last.h, b.h);
    } else {
      rows.push({ cy: b.cy, h: b.h, items: [b] });
    }
  }
  const lines = rows.map((r) => r.items.sort((a, b) => a.left - b.left).map((i) => i.text).join(' '));
  console.log('[ocrGacha] 按行聚类完成，共 ' + lines.length + ' 行，返回给前端：', JSON.stringify(lines));

  if (quotaKey && quota) await ocrQuotaInc(quota.id); // 识别成功才计数

  return response(0, 'success', { lines, count: lines.length });
}

// ── 读取某 UID 的持久化记录：文档型 ∪ SQL 合并（同键 SQL 优先），统一纠偏后返回 ──
// 读取即纠偏：旧版误星记录、以及名单更新后的存量记录，都会在读取时按最新名单归一。
async function loadRecords(uid) {
  await ensureCollection();
  const res = await db.collection(COLLECTION).doc(uid).get().catch(() => ({ data: null }));
  const docRecords = (res && res.data && Array.isArray(res.data.records)) ? res.data.records : [];
  const sqlRecords = (await sqlLayer.selectByUid(uid)) || [];
  const rarityByName = await resolveRarityMap();
  const aliasMap = (await sqlLayer.loadRoster());
  const map = new Map();
  docRecords.forEach((r) => {
    const c = correctRecord(r, rarityByName, aliasMap ? aliasMap.alias : null);
    if (c && c.name) map.set(dedupKey(c), c);
  });
  sqlRecords.forEach((r) => {
    const c = correctRecord(r, rarityByName, aliasMap ? aliasMap.alias : null);
    if (c && c.name) map.set(dedupKey(c), c); // 同键覆盖：SQL 行带 nameConfirmed 等新字段，优先
  });
  return sortRecords(Array.from(map.values()));
}

async function actionLoad(uid) {
  const records = await loadRecords(uid);
  console.log('[ocrGacha] load uid = ' + uid + '，历史记录数 = ' + records.length);
  return response(0, 'success', { uid, records, count: records.length, verdictTiers: (await sqlLayer.loadVerdict()) || null });
}

// 按调用者 openid 找到其最近绑定的 UID，再取记录（免上传查看历史）
async function actionLoadByOpenid(openid) {
  if (!openid) return response(40011, '未取得用户标识', { uid: '', records: [], count: 0 });
  await ensureCollection();
  let uid = '';
  const bind = await db.collection(BINDING_COLLECTION).doc(openid).get().catch(() => ({ data: null }));
  uid = String((bind && bind.data && bind.data.uid) || '').trim();
  if (!uid) {
    // 兜底：绑定集合写入失败或历史遗留数据时，直接从分析记录里找该 openid 最近更新的 UID
    const res = await db.collection(COLLECTION).where({ openid }).orderBy('updatedAt', 'desc').limit(1).get().catch(() => null);
    const doc = res && res.data && res.data[0];
    if (doc && doc.uid) {
      uid = String(doc.uid).trim();
      console.log('[ocrGacha] loadByOpenid 绑定缺失，按记录内 openid 兜底命中 uid = ' + uid);
    }
  }
  if (!uid) {
    console.log('[ocrGacha] loadByOpenid openid = ' + openid + '，尚无绑定 UID');
    return response(0, 'success', { uid: '', records: [], count: 0 });
  }
  const records = await loadRecords(uid);
  console.log('[ocrGacha] loadByOpenid openid = ' + openid + ' → uid = ' + uid + '，历史记录数 = ' + records.length);
  return response(0, 'success', { uid, records, count: records.length, verdictTiers: (await sqlLayer.loadVerdict()) || null });
}

// 把 uid 绑定到调用者 openid：同一微信用户换 UID 时以最近一次为准
async function bindOpenid(openid, uid) {
  if (!openid || !uid) return;
  await db.collection(BINDING_COLLECTION).doc(openid).set({
    data: { uid, updatedAt: Date.now() }
  });
  console.log('[ocrGacha] 绑定 openid → uid = ' + uid);
}

// ── 按 UID 去重合并写入（文档型照旧）+ SQL 全量回写（INSERT IGNORE 幂等）──
async function actionSave(uid, incoming, openid, fileIds) {
  await ensureCollection();
  // existing 已在 loadRecords 内纠偏并合并了 SQL∪文档；incoming 入库前按最新名单纠偏。
  // 纠偏会让旧脏数据（如 命土|5星）的键变成 命土|3星，与本次正确解析的记录自然去重合并，云端随之收敛。
  const existing = await loadRecords(uid);
  const rarityByName = await resolveRarityMap();
  const aliasMap = (await sqlLayer.loadRoster());
  const alias = aliasMap ? aliasMap.alias : null;
  const map = new Map();
  existing.forEach((r) => map.set(dedupKey(r), r));
  let added = 0;
  let duplicates = 0;
  incoming.map((r) => correctRecord(r, rarityByName, alias)).forEach((r) => {
    if (!r || !r.name) return;
    const key = dedupKey(r);
    if (map.has(key)) {
      duplicates += 1;
    } else {
      map.set(key, r);
      added += 1;
    }
  });
  const merged = sortRecords(Array.from(map.values()));
  await db.collection(COLLECTION).doc(uid).set({
    data: { uid, openid: openid || '', records: merged, updatedAt: Date.now(), total: merged.length }
  });
  await bindOpenid(openid, uid);
  // SQL 增强：合并后全量回写（幂等去重，旧文档型存量随每次保存自愈迁移）；失败不影响主链路
  const sqlRes = await sqlLayer.insertRecords(merged.map((r) => Object.assign({ uid }, r)));
  if (Array.isArray(fileIds) && fileIds.length) await sqlLayer.insertBatch(uid, fileIds, sqlRes ? sqlRes.inserted : null);
  console.log('[ocrGacha] save uid = ' + uid + '，历史 ' + existing.length + ' 条 + 本次 ' + incoming.length +
    ' 条 → 新增 ' + added + '，重复 ' + duplicates + '，合并后 ' + merged.length + ' 条，SQL 新增 ' +
    (sqlRes ? sqlRes.inserted : '未启用/失败'));
  return response(0, 'success', {
    uid,
    records: merged,
    previousCount: existing.length,
    incomingCount: incoming.length,
    added,
    duplicates,
    total: merged.length,
    verdictTiers: (await sqlLayer.loadVerdict()) || null
  });
}

// ── 存量迁移：把 gacha_analysis 文档记录分批灌入 SQL（幂等，可重复执行）──
// 微信云函数上限 60s，全量一次跑不完 → 分批+游标续跑：每次调用只处理 pageSize 个文档，
// 返回 nextSkip / done；控制台「云函数测试」重复调用直到 done=true。
// 调用：{ "action": "migrateToSql", "token": "<SQL_MIGRATE_TOKEN>", "skip": 0, "pageSize": 30 }
// 令牌须与云函数环境变量 SQL_MIGRATE_TOKEN 一致；INSERT IGNORE 幂等，中断重跑不重复。
async function actionMigrateToSql(token, opts) {
  const expect = String(process.env.SQL_MIGRATE_TOKEN || '');
  if (!expect) return response(40040, '未配置环境变量 SQL_MIGRATE_TOKEN，迁移已拒绝', null);
  if (String(token || '') !== expect) return response(40040, '迁移令牌不匹配', null);
  if (!sqlLayer.sqlEnabled()) return response(40041, 'SQL 环境变量未配置（SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB）', null);
  await ensureCollection();
  const skip = Math.max(0, Number(opts && opts.skip) || 0);
  const pageSize = Math.max(1, Math.min(Number(opts && opts.pageSize) || 30, 200));
  const res = await db.collection(COLLECTION).skip(skip).limit(pageSize).get().catch(() => ({ data: null }));
  const list = (res && res.data) || [];
  const rarityByName = await resolveRarityMap();
  const aliasMap = (await sqlLayer.loadRoster());
  const alias = aliasMap ? aliasMap.alias : null;
  const perUid = [];
  const buffer = [];
  for (const doc of list) {
    const records = (doc && Array.isArray(doc.records)) ? doc.records : [];
    if (!doc.uid || !records.length) continue;
    const corrected = records.map((r) => correctRecord(r, rarityByName, alias)).filter((r) => r && r.name);
    corrected.forEach((c) => buffer.push(Object.assign({ uid: doc.uid }, c)));
    perUid.push({ uid: doc.uid, total: corrected.length });
    console.log('[ocrGacha][migrate] uid = ' + doc.uid + '，' + corrected.length + ' 条入队');
  }
  // 本批聚合一次写入（分块 200/条），减少 SQL 往返
  const r = buffer.length ? await sqlLayer.insertRecords(buffer) : { inserted: 0 };
  const inserted = r ? r.inserted : -1;
  const done = list.length < pageSize;
  console.log('[ocrGacha][migrate] skip=' + skip + ' 处理 ' + list.length + ' 文档 / ' + perUid.length + ' UID，SQL 新增 ' + (r ? inserted : '失败'));
  return response(0, done ? '迁移完成' : '本批完成，请带 nextSkip 继续调用', {
    processedDocs: list.length,
    uids: perUid.length,
    inserted,
    done,
    nextSkip: done ? null : skip + pageSize,
    perUid,
    hint: done ? null : { action: 'migrateToSql', token: '***', skip: skip + pageSize, pageSize }
  });
}

// ── SQL 连通性诊断：10s 内必有结论。控制台测试传 { "action": "pingSql", "token": "<SQL_MIGRATE_TOKEN>" } ──
async function actionPingSql(token) {
  const expect = String(process.env.SQL_MIGRATE_TOKEN || '');
  if (!expect) return response(40040, '未配置环境变量 SQL_MIGRATE_TOKEN，诊断已拒绝', null);
  if (String(token || '') !== expect) return response(40040, '令牌不匹配', null);
  const result = await sqlLayer.pingSql();
  console.log('[ocrGacha][pingSql]', JSON.stringify(result));
  return response(result.enabled && result.ok ? 0 : 40042, result.ok ? 'SQL 连通正常' : (result.note || 'SQL 连通失败，见 data.error'), result);
}

// ── 存量导出（云函数→SQL 不通时的兜底链路）：分批返回原始记录 JSON ──
// 控制台逐页复制响应存 .json（export-0.json、export-N.json…），本地跑
// node scripts/gacha-export-to-sql.mjs export-*.json --out import.sql，再到 DBX 执行该 .sql。
async function actionExportAll(token, opts) {
  const expect = String(process.env.SQL_MIGRATE_TOKEN || '');
  if (!expect) return response(40040, '未配置环境变量 SQL_MIGRATE_TOKEN，导出已拒绝', null);
  if (String(token || '') !== expect) return response(40040, '导出令牌不匹配', null);
  await ensureCollection();
  const skip = Math.max(0, Number(opts && opts.skip) || 0);
  const pageSize = Math.max(1, Math.min(Number(opts && opts.pageSize) || 50, 200));
  const res = await db.collection(COLLECTION).skip(skip).limit(pageSize).get().catch(() => ({ data: null }));
  const list = (res && res.data) || [];
  const rarityByName = await resolveRarityMap();
  const aliasMap = (await sqlLayer.loadRoster());
  const alias = aliasMap ? aliasMap.alias : null;
  const docs = list.map((doc) => ({
    uid: doc.uid,
    records: (Array.isArray(doc.records) ? doc.records : []).map((r) => correctRecord(r, rarityByName, alias)).filter((r) => r && r.name)
  }));
  const done = list.length < pageSize;
  console.log('[ocrGacha][export] skip=' + skip + ' 导出 ' + list.length + ' 文档，done=' + done);
  return response(0, done ? '导出完成' : '本页完成，请带 nextSkip 继续调用', {
    done,
    nextSkip: done ? null : skip + pageSize,
    docs,
    hint: done ? null : { action: 'exportAll', token: '***', skip: skip + pageSize, pageSize }
  });
}

async function actionClear(uid) {
  await ensureCollection();
  await db.collection(COLLECTION).doc(uid).remove().catch(() => null);
  await sqlLayer.deleteByUid(uid); // 同步清 SQL，否则下次 load 会从 SQL "复活"
  console.log('[ocrGacha] clear uid = ' + uid);
  return response(0, 'success', { uid, cleared: true });
}

// ── 伪删除：活动文档整份归档到 gacha_analysis_archived（按删除事件一份），再清空活动文档。
// 归档可查（loadArchives）、可恢复（restoreArchive，恢复前现行数据若存在会先自动归档，永不覆盖丢失）。
async function actionSoftDelete(uid, openid) {
  await ensureCollection();
  const res = await db.collection(COLLECTION).doc(uid).get().catch(() => ({ data: null }));
  const doc = res && res.data;
  if (!doc || !Array.isArray(doc.records) || !doc.records.length) {
    return response(40020, '当前没有可归档的数据', null);
  }
  const archivedAt = Date.now();
  const archiveId = uid + '_' + archivedAt;
  await db.collection(ARCHIVE_COLLECTION).doc(archiveId).set({
    data: { uid, openid: openid || doc.openid || '', records: doc.records, total: doc.records.length, archivedAt }
  });
  await db.collection(COLLECTION).doc(uid).remove();
  await sqlLayer.deleteByUid(uid); // SQL 行随归档一并移除（文档归档仍可恢复；恢复后下次 save 会自愈回填 SQL）
  console.log('[ocrGacha] 伪删除 uid = ' + uid + '，' + doc.records.length + ' 条 → 归档 ' + archiveId);
  return response(0, 'success', { uid, archiveId, archivedAt, archivedCount: doc.records.length });
}

async function actionLoadArchives(uid, openid) {
  await ensureCollection();
  let target = String(uid || '').trim();
  if (!target) {
    const bind = await db.collection(BINDING_COLLECTION).doc(openid).get().catch(() => ({ data: null }));
    target = String((bind && bind.data && bind.data.uid) || '').trim();
  }
  if (!target) return response(0, 'success', { uid: '', archives: [] });
  const res = await db.collection(ARCHIVE_COLLECTION).where({ uid: target }).orderBy('archivedAt', 'desc').limit(20).get().catch(() => ({ data: [] }));
  const archives = (res.data || []).map((doc) => ({
    id: doc._id,
    uid: doc.uid,
    total: doc.total || (doc.records || []).length,
    archivedAt: doc.archivedAt,
    records: doc.records || []
  }));
  console.log('[ocrGacha] loadArchives uid = ' + target + '，归档 ' + archives.length + ' 份');
  return response(0, 'success', { uid: target, archives });
}

async function actionRestoreArchive(archiveId, openid) {
  if (!archiveId) return response(40021, '缺少归档记录 ID', null);
  await ensureCollection();
  const res = await db.collection(ARCHIVE_COLLECTION).doc(archiveId).get().catch(() => ({ data: null }));
  const doc = res && res.data;
  if (!doc || !Array.isArray(doc.records) || !doc.records.length) {
    return response(40022, '归档数据不存在或为空', null);
  }
  // 恢复前若活动文档还有数据，先把现行数据也归档——恢复永远不会覆盖丢失现有数据
  const active = await db.collection(COLLECTION).doc(doc.uid).get().catch(() => ({ data: null }));
  const activeDoc = active && active.data;
  if (activeDoc && Array.isArray(activeDoc.records) && activeDoc.records.length) {
    const movedId = doc.uid + '_' + Date.now();
    await db.collection(ARCHIVE_COLLECTION).doc(movedId).set({
      data: { uid: doc.uid, openid: openid || activeDoc.openid || '', records: activeDoc.records, total: activeDoc.records.length, archivedAt: Date.now() }
    });
    console.log('[ocrGacha] 恢复前现行数据 ' + activeDoc.records.length + ' 条已自动归档 → ' + movedId);
  }
  await db.collection(COLLECTION).doc(doc.uid).set({
    data: { uid: doc.uid, openid: openid || '', records: doc.records, total: doc.records.length, updatedAt: Date.now() }
  });
  await db.collection(ARCHIVE_COLLECTION).doc(archiveId).remove();
  await bindOpenid(openid, doc.uid);
  console.log('[ocrGacha] 恢复归档 ' + archiveId + ' → uid = ' + doc.uid + '，' + doc.records.length + ' 条');
  return response(0, 'success', { uid: doc.uid, records: doc.records, restored: doc.records.length });
}

exports.main = async (event) => {
  const action = (event && event.action) || 'ocr';
  const openid = getOpenid();
  console.log('[ocrGacha] 入口，action = ' + action + '，openid = ' + (openid ? openid.slice(0, 8) + '…' : '(无)') + '，event =', JSON.stringify(event && event.action === 'save'
    ? { action, uid: event.uid, recordsCount: (event.records || []).length }
    : event));

  if (action === 'loadByOpenid') {
    try {
      return await actionLoadByOpenid(openid);
    } catch (err) {
      console.error('[ocrGacha] [失败] loadByOpenid 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '读取历史失败', null);
    }
  }

  if (action === 'migrateToSql') {
    try {
      return await actionMigrateToSql(event && event.token, event);
    } catch (err) {
      console.error('[ocrGacha] [失败] migrateToSql 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '迁移失败', null);
    }
  }

  if (action === 'pingSql') {
    try {
      return await actionPingSql(event && event.token);
    } catch (err) {
      console.error('[ocrGacha] [失败] pingSql 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '诊断失败', null);
    }
  }

  if (action === 'exportAll') {
    try {
      return await actionExportAll(event && event.token, event);
    } catch (err) {
      console.error('[ocrGacha] [失败] exportAll 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '导出失败', null);
    }
  }

  if (action === 'load' || action === 'save' || action === 'clear' || action === 'softDelete' || action === 'loadArchives' || action === 'restoreArchive') {
    const uid = String((event && event.uid) || '').trim();
    try {
      if (action === 'load') return await actionLoad(uid);
      if (action === 'clear') return await actionClear(uid);
      if (action === 'softDelete') {
        if (!uid) return response(40010, '缺少 uid', null);
        return await actionSoftDelete(uid, openid);
      }
      if (action === 'loadArchives') return await actionLoadArchives(uid, openid);
      if (action === 'restoreArchive') return await actionRestoreArchive((event && event.archiveId) || '', openid);
      const records = Array.isArray(event.records) ? event.records : [];
      return await actionSave(uid, records, openid, (event && event.fileIds) || null);
    } catch (err) {
      console.error('[ocrGacha] [失败] ' + action + ' 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '持久化操作失败', null);
    }
  }

  // 限额身份：openid 优先；跨应用云调用（资源方环境）拿不到使用方 openid 时，
  // 退回客户端匿名安装 ID（按安装维度稳定，等同按人限制）
  const quotaKey = openid || String((event && event.clientAnonId) || '').trim();
  return recognize(event && event.fileID, quotaKey);
};
