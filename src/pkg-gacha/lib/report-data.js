// 抽卡模拟 · 分享图数据口径（纯函数，无 DOM / 无 uni API，可被 node 直接单测）
// 渲染在 lib/report.js；分享图为「卡池总结」全量口径：全部有记录的卡池各一节。
import { POOLS } from './pools.js';
import { cardArt } from './cards.js';

/** 千分位，避免四位数挤在一起。 */
export function format(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 卡池分节顺序：限定角色 → 限定灵子 → 角色常驻 → 灵子常驻 → 新手（与抽卡分析页口径一致）
const POOL_SECTION_ORDER = { 'limited-role': 0, 'limited-soul': 1, 'standard-role': 2, 'standard-soul': 3, 'beginner': 4 };
const POOL_SECTION_SUB = {
  'limited-role': '限定池 · 出金即 UP',
  'limited-soul': '限定池 · 出金即 UP',
  'standard-role': '角色常驻池',
  'standard-soul': '灵子常驻池',
  'beginner': '新手池'
};

export function poolSectionSub(pool) {
  return POOL_SECTION_SUB[pool.group] || '';
}

/**
 * 全部有记录的卡池各生成一节（没有记录的卡池不出现）：
 * - golds：该池每一金一条（旧→新），pullIndex = 池内第几抽出金（含当抽）
 * - pity：出最后一金后累计的垫抽数（可为 0）
 * - 立绘 via cardArt（角色=立绘缩略、灵子=卡面图），缺图由绘制层首字色块兜底
 */
export function buildPoolSections(store) {
  const ordered = POOLS.slice().sort((a, b) =>
    (POOL_SECTION_ORDER[a.group] !== undefined ? POOL_SECTION_ORDER[a.group] : 9) -
    (POOL_SECTION_ORDER[b.group] !== undefined ? POOL_SECTION_ORDER[b.group] : 9)
  );
  const sections = [];
  ordered.forEach((pool) => {
    const records = store.history.filter((item) => item.poolId === pool.id);
    if (!records.length) return; // 没有记录的卡池直接不出现
    let sinceLast = 0;
    const golds = [];
    records.forEach((r) => {
      sinceLast += 1;
      if (r.rarity === 5) {
        golds.push({
          pullIndex: sinceLast,
          charName: r.name,
          charImg: cardArt({ name: r.name, kind: r.kind || pool.kind }),
          isUp: Boolean(pool.up) && r.name === pool.up
        });
        sinceLast = 0;
      }
    });
    sections.push({
      id: pool.id,
      name: pool.name,
      sub: POOL_SECTION_SUB[pool.group] || '',
      totalPull: records.length,
      goldCount: golds.length,
      uniqueCount: new Set(golds.map((g) => g.charName)).size,
      avgCost: golds.length ? (records.length / golds.length).toFixed(1) : '0.0',
      pity: sinceLast,
      golds   // 旧→新；绘制层倒序展示（新→旧）
    });
  });
  return sections;
}
