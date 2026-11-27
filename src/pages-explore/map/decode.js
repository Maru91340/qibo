// 地图索引档解码（M1 数据管线产物，schema 与 scripts/build-map-data.py 对齐）。
// 本文件不 import 任何模块，保持自包含（node 测试可直载数据文件验证）。
//
// markers-<rid>.js 默认导出：{ rid, names[], icons[], dtexts[], strs[], rows[] }
// rows 每行为数组，列位固定：
//   0 id          站点点位唯一 ID（打卡键）
//   1 t           大分类（见 regions.js MAP_CATS）
//   2 s           子分类（见 regions.js MAP_SUBMETA 的 "t-s" 键）
//   3 w           世界坐标 wx
//   4 z           世界坐标 wz
//   5 h           世界坐标 wy（高度，可能为 null）
//   6 x10         底图 2048 空间像素 x × 10（整数）
//   7 y10         底图 2048 空间像素 y × 10（整数）
//   8 (names 下标) 点位名
//   9 (icons 下标) 图标名，-1 无
//  10 (icons 下标) Boss 底框图标名，-1 无
//  11 (dtexts 下标) 描述（截断至 --d-len，默认 80 字），-1 无
//  12 extra 对象或 null，键含义：
//      itemId/enemyId/petId/posId/spawnerId —— 关联小程序敌人/奇波/材料与游戏 ID
//      r=稀有度  rl=推荐等级  p=出现概率(%)  el=元素(strs)
//      gi=采集类名(strs)  tg=标签(strs)  ti=出没时段(strs)  nt=巢穴类型(strs)
//      ct=NPC头衔(strs)  au=作者(strs)  an=区域名(strs)
//      pn=奇波名(names)  bn=读物名(names)

export function expandRow(row, mod) {
  const [id, t, sub, wx, wz, wy, x10, y10, ni, ii, bi, di, e] = row;
  const out = {
    id,
    t,
    sub,
    wx,
    wz,
    wy,
    x: x10 / 10,
    y: y10 / 10,
    name: mod.names[ni] || '',
    icon: ii >= 0 ? mod.icons[ii] || '' : '',
    iconBg: bi >= 0 ? mod.icons[bi] || '' : '',
    desc: di >= 0 ? mod.dtexts[di] || '' : '',
    extra: null
  };
  if (e) {
    const s = mod.strs || [];
    out.extra = {
      itemId: e.itemId,
      enemyId: e.enemyId,
      petId: e.petId,
      posId: e.posId,
      spawnerId: e.spawnerId,
      rarity: e.r,
      recommendLevel: e.rl,
      probability: e.p,
      element: e.el !== undefined ? s[e.el] : undefined,
      gatherTypeName: e.gi !== undefined ? s[e.gi] : undefined,
      tag: e.tg !== undefined ? s[e.tg] : undefined,
      timeLabel: e.ti !== undefined ? s[e.ti] : undefined,
      nestType: e.nt !== undefined ? s[e.nt] : undefined,
      npcTitle: e.ct !== undefined ? s[e.ct] : undefined,
      author: e.au !== undefined ? s[e.au] : undefined,
      areaName: e.an !== undefined ? s[e.an] : undefined,
      petName: e.pn !== undefined ? mod.names[e.pn] : undefined,
      bookName: e.bn !== undefined ? mod.names[e.bn] : undefined
    };
  }
  return out;
}

export function expandRows(mod) {
  return mod.rows.map((row) => expandRow(row, mod));
}

// 按大分类聚合计数（图层树/探索度用）
export function countByCat(rows) {
  const counts = {};
  for (const row of rows) counts[row[1]] = (counts[row[1]] || 0) + 1;
  return counts;
}
