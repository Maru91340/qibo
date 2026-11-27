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

const COLLECTION = 'gacha_analysis';
const BINDING_COLLECTION = 'gacha_openid_binding';
const db = cloud.database();

function response(code, message, data) {
  return { code, message, data };
}

async function ensureCollection() {
  for (const name of [COLLECTION, BINDING_COLLECTION]) {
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

// ── OCR 识别单张截图 ──
async function recognize(fileID) {
  console.log('[ocrGacha] 入口(OCR)，fileID =', fileID);
  if (!fileID) {
    console.warn('[ocrGacha] [失败] 缺少 fileID，直接返回 40001');
    return response(40001, '缺少 fileID', null);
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
  const rows = [];
  for (const b of blocks) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(b.cy - last.cy) <= Math.max(12, last.h * 0.6)) {
      last.items.push(b);
      last.cy = last.items.reduce((s, i) => s + i.cy, 0) / last.items.length;
      last.h = Math.max(last.h, b.h);
    } else {
      rows.push({ cy: b.cy, h: b.h, items: [b] });
    }
  }
  const lines = rows.map((r) => r.items.sort((a, b) => a.left - b.left).map((i) => i.text).join(' '));
  console.log('[ocrGacha] 按行聚类完成，共 ' + lines.length + ' 行，返回给前端：', JSON.stringify(lines));

  return response(0, 'success', { lines, count: lines.length });
}

// ── 读取某 UID 的持久化记录 ──
async function loadRecords(uid) {
  await ensureCollection();
  const res = await db.collection(COLLECTION).doc(uid).get().catch(() => ({ data: null }));
  const doc = res && res.data;
  return (doc && Array.isArray(doc.records)) ? doc.records : [];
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
  const existing = await loadRecords(uid);
  const map = new Map();
  existing.forEach((r) => map.set(dedupKey(r), r));
  let added = 0;
  let duplicates = 0;
  incoming.forEach((r) => {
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

  if (action === 'load' || action === 'save' || action === 'clear') {
    const uid = String((event && event.uid) || '').trim();
    if (!uid) {
      console.warn('[ocrGacha] [失败] ' + action + ' 缺少 uid');
      return response(40010, '缺少 uid', null);
    }
    try {
      if (action === 'load') return await actionLoad(uid);
      if (action === 'clear') return await actionClear(uid);
      const records = Array.isArray(event.records) ? event.records : [];
      return await actionSave(uid, records, openid);
    } catch (err) {
      console.error('[ocrGacha] [失败] ' + action + ' 异常：', (err && (err.errMsg || err.message)) || err);
      return response(50010, (err && (err.errMsg || err.message)) || '持久化操作失败', null);
    }
  }

  return recognize(event && event.fileID);
};
