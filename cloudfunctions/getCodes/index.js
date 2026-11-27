'use strict';

// 兑换码页（pages/codes/codes）数据云控。
// 数据存云开发数据库 codes 集合：云开发控制台 → 数据库 → codes，直接改记录即可动态更新，
// 无需重新部署云函数、无需发小程序新版本。记录结构：
//   { _id: 'LSXY1126', code: 'LSXY1126', status: '可兑换', reward: '公测福利：秘虹晶×50', source: '…', sort: 15 }
// 集合为空时自动写入下方 SEED 兜底数据（_id 与 code 同名，控制台好找）；
// _meta 记录保存 updatedAt（用户在控制台编辑后可顺手更新，页头会显示「数据更新 日期」）。
// 客户端拉取失败/超时一律回退前端内置静态表（src/data/content.js codeEntries），不会开天窗。
// 部署：开发者工具右键本云函数「上传并部署：云端安装依赖」。
const { ensureCollection, getDocument, initCloud } = require('../shared/cloud');

const COLLECTION = 'codes';
const SEED_UPDATED_AT = '2026-11-26';

// 与 src/data/content.js 的 codeEntries 保持一致（首次播种用，之后以数据库为准）。
// 口径：9 条渠道码星结卡×5（B站UP维度云实测 9 码合计 45 张；WeGame 码另有尤尼×8000，
// 来源 3733/gc.com.cn）；6 条通用福利码秘虹晶×50（LSXY1126/LSXY999 玩家实测，其余四条
// 为 TapTap 汇总帖推断口径，未逐条实测）。渠道码有效期 11/26 ~ 12/31 23:59，且可能互斥。
const SEED_CODES = [
  { code: 'LSXYTAP1126', status: '可兑换', reward: 'TapTap 渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 1 },
  { code: 'LSXYBILIBILI1126', status: '可兑换', reward: 'B站渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 2 },
  { code: 'LSXYHYKB1126', status: '可兑换', reward: '好快爆渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 3 },
  { code: 'LSXYXIAOMI1126', status: '可兑换', reward: '小米渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 4 },
  { code: 'LSXYWEGAME1126', status: '可兑换', reward: 'WeGame 渠道公测礼包：星结卡×5、尤尼×8000', source: '3733 / gc.com.cn（渠道活动码，非全平台通用）', sort: 5 },
  { code: 'LSXY43991126', status: '可兑换', reward: '4399 渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 6 },
  { code: 'LSXYDOUYIN1126', status: '可兑换', reward: '抖音渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 7 },
  { code: 'LSXYHUAWEI1126', status: '可兑换', reward: '华为渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 8 },
  { code: 'LSXYLIANXIANG1126', status: '可兑换', reward: '联想渠道公测礼包：星结卡×5', source: '游侠网 / 巴哈姆特 / TapTap 汇总', sort: 9 },
  { code: 'LSXY520', status: '可兑换', reward: '公测福利：秘虹晶×50', source: 'TapTap / 巴哈姆特汇总（社区情报，未逐条实测）', sort: 10 },
  { code: 'LSXYFULI', status: '可兑换', reward: '公测福利：秘虹晶×50', source: 'TapTap / 巴哈姆特汇总（社区情报，未逐条实测）', sort: 11 },
  { code: 'LSXYGONGCE', status: '可兑换', reward: '公测福利：秘虹晶×50', source: 'TapTap / 巴哈姆特汇总（社区情报，未逐条实测）', sort: 12 },
  { code: 'LSXYLIBAO', status: '可兑换', reward: '公测福利：秘虹晶×50', source: 'TapTap / 巴哈姆特汇总（社区情报，未逐条实测）', sort: 13 },
  { code: 'LSXY1126', status: '可兑换', reward: '公测福利：秘虹晶×50', source: '官方码（玩家实测 2026-11-26）', sort: 14 },
  { code: 'LSXY999', status: '可兑换', reward: '公测福利：秘虹晶×50', source: '官方码（玩家实测 2026-11-26）', sort: 15 }
];

function response(data) {
  return { code: 0, message: 'success', data };
}

function fail(error) {
  return { code: 1, message: (error && error.message) || 'CODES_READ_FAILED' };
}

// 控制台记录 → 客户端结构；剔除 _meta 与无 code 的脏记录。
function clean(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const code = String(doc.code || '').trim();
  if (!code) return null;
  return {
    code,
    status: String(doc.status || '可兑换'),
    reward: String(doc.reward || ''),
    source: String(doc.source || ''),
    note: String(doc.note || '')
  };
}

async function seed(coll) {
  for (const item of SEED_CODES) {
    const doc = Object.assign({}, item);
    const id = doc.code;
    delete doc._id;
    await coll.doc(id).set({ data: doc });
  }
  await coll.doc('_meta').set({ data: { updatedAt: SEED_UPDATED_AT, note: '兑换码页数据源：控制台直接改本集合记录即可动态更新' } });
}

exports.main = async () => {
  try {
    const { db } = initCloud();
    await ensureCollection(db, COLLECTION);
    const coll = db.collection(COLLECTION);

    const count = await coll.count();
    if (!count.total) await seed(coll);

    const result = await coll.orderBy('sort', 'asc').limit(50).get();
    const codes = (result.data || []).map(clean).filter(Boolean);
    const meta = await getDocument(coll, '_meta');
    return response({
      codes: codes.length ? codes : SEED_CODES.map(clean).filter(Boolean),
      updatedAt: (meta && meta.updatedAt) || SEED_UPDATED_AT
    });
  } catch (error) {
    // 数据库不可用也兜底：把内置清单直接下发，客户端页面永远有数据。
    return response({
      codes: SEED_CODES.map(clean).filter(Boolean),
      updatedAt: SEED_UPDATED_AT,
      fallback: true,
      error: (error && error.message) || 'CODES_DB_UNAVAILABLE'
    });
  }
};
