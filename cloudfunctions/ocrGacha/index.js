'use strict';

// 云函数：抽卡截图 OCR 识别 + 持久化抽卡分析记录。
// action（默认 ocr，兼容旧调用 { fileID }）：
//   ocr        : 传 fileID，返回聚类文本行 lines（微信 openapi.ocr.printedText）
//   save       : 传 uid + records，按内容去重合并后写入 gacha_analysis（doc id = uid），同时把 uid 记到该 openid 名下
//   load       : 传 uid，返回该 UID 已持久化的记录
//   loadByOpenid: 不传参，用调用者 openid 找到其最近绑定的 uid 并返回记录（免上传看历史）
//   clear      : 传 uid，清空该 UID 的记录（开发调试用）
// openid 绑定：集合 gacha_openid_binding，doc id = openid，存 { uid, updatedAt }。
// 去重键：time|name|rarity|footPage|row。排序：时间降序 → 页脚页码升序 → 图片序号 → 行序。
// 额度：微信服务市场 OCR 免费 100 次/天（挂资源方小程序）。

const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// 稀有度纠偏表（scripts/gen-rarity-map.mjs 从 pools.js 官方名单生成）：
// 名称命中名单的记录一律以名单为准——OCR 常把小字号「(N星)」误读（三星灵子被存成五星，好运值虚高），
// save/load 时按名称归一，可自动清洗旧版入库的脏数据。
const { RARITY_BY_NAME } = require('./rarity-map.js');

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

// 去重键含页脚页码与行序：OCR 时间只到分钟，同分钟同名的多条抽卡（十连常见）不能被误并。
function dedupKey(r) {
  return [r && r.time, r && r.name, r && r.rarity, r && r.footPage, r && r.row].join('|');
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

// 稀有度纠偏：名称在官方名单里的记录一律以名单为准（同名卡牌稀有度固定，OCR 数字不可信）。
function correctRarity(r) {
  if (!r || !r.name) return r;
  const known = RARITY_BY_NAME[r.name];
  if (known === undefined || Number(r.rarity) === known) return r;
  console.log('[ocrGacha] 稀有度纠偏：' + r.name + ' ' + r.rarity + '星 → ' + known + '星');
  return Object.assign({}, r, { rarity: known });
}

// 名字纠偏：OCR 会丢字/误字（如「屋嘟娃娃」→「屋娃娃」）。未命中名单时，在同稀有度的官方名单里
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

function correctName(r) {
  if (!r || !r.name || RARITY_BY_NAME[r.name] !== undefined) return r;
  const rarity = Number(r.rarity) || 0;
  if (!rarity) return r;
  let best = '';
  let bestScore = 0;
  let second = 0;
  Object.keys(RARITY_BY_NAME).forEach((n) => {
    if (RARITY_BY_NAME[n] !== rarity) return;
    const score = lcsRatio(r.name, n);
    if (score > bestScore) {
      second = bestScore;
      best = n;
      bestScore = score;
    } else if (score > second) {
      second = score;
    }
  });
  if (bestScore < 0.5 || bestScore - second < 0.1) return r;
  console.log('[ocrGacha] 名字纠偏：' + r.name + ' → ' + best);
  return Object.assign({}, r, { name: best });
}

function correctRecord(r) {
  return correctRarity(correctName(r));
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
      console.log('[ocrGacha] 今日 OCR 次数已达上限 openid = ' + openid.slice(0, 8) + '…，已用 ' + quota.count);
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

// ── 读取某 UID 的持久化记录 ──
async function loadRecords(uid) {
  await ensureCollection();
  const res = await db.collection(COLLECTION).doc(uid).get().catch(() => ({ data: null }));
  const doc = res && res.data;
  // 读取即纠偏：旧版已入库的误星记录在下次读取时自动归一（写回要等下次 save）
  return (doc && Array.isArray(doc.records)) ? doc.records.map(correctRecord) : [];
}

async function actionLoad(uid) {
  const records = await loadRecords(uid);
  console.log('[ocrGacha] load uid = ' + uid + '，历史记录数 = ' + records.length);
  return response(0, 'success', { uid, records, count: records.length });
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
  return response(0, 'success', { uid, records, count: records.length });
}

// 把 uid 绑定到调用者 openid：同一微信用户换 UID 时以最近一次为准
async function bindOpenid(openid, uid) {
  if (!openid || !uid) return;
  await db.collection(BINDING_COLLECTION).doc(openid).set({
    data: { uid, updatedAt: Date.now() }
  });
  console.log('[ocrGacha] 绑定 openid → uid = ' + uid);
}

// ── 按 UID 去重合并写入 ──
async function actionSave(uid, incoming, openid) {
  await ensureCollection();
  // existing 已在 loadRecords 内纠偏；incoming 入库前同样纠偏。
  // 纠偏会让旧脏数据（如 命土|5星）的键变成 命土|3星，与本次正确解析的记录自然去重合并，云端随之收敛。
  const existing = await loadRecords(uid);
  const map = new Map();
  existing.forEach((r) => map.set(dedupKey(r), r));
  let added = 0;
  let duplicates = 0;
  incoming.map(correctRecord).forEach((r) => {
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
  console.log('[ocrGacha] save uid = ' + uid + '，历史 ' + existing.length + ' 条 + 本次 ' + incoming.length +
    ' 条 → 新增 ' + added + '，重复 ' + duplicates + '，合并后 ' + merged.length + ' 条');
  return response(0, 'success', {
    uid,
    records: merged,
    previousCount: existing.length,
    incomingCount: incoming.length,
    added,
    duplicates,
    total: merged.length
  });
}

async function actionClear(uid) {
  await ensureCollection();
  await db.collection(COLLECTION).doc(uid).remove().catch(() => null);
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
      return await actionSave(uid, records, openid);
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
