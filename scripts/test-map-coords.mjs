// M1 数据管线验证：坐标换算锚点 + 字典解码回环 + 关联字段抽查。
// 运行：node scripts/test-map-coords.mjs
// 产物为 ESM 但 package.json 非 module 类型，故用 data: URL 直载源码（产物本身无相对依赖）。
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const load = async (rel) => {
  const src = readFileSync(join(root, rel), 'utf8');
  return import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
};

let failed = 0;
const ok = (cond, label, detail = '') => {
  if (!cond) { failed += 1; console.error(`  FAIL ${label} ${detail}`); }
  else console.log(`  PASS ${label}`);
};

const coords = await load('src/utils/map-coords.js');
const { MAP_REGIONS } = await load('src/pages-explore/map/regions.js');
const decode = await load('src/pages-explore/map/decode.js');
const fixture = JSON.parse(readFileSync(join(root, 'scripts/map-coords-fixture.json'), 'utf8'));

console.log('== 坐标换算锚点（真实站点点位）==');
for (const f of fixture) {
  const R = MAP_REGIONS[f.rid];
  const uv = coords.imgPxToUv(f.x, f.y, R);
  const w = coords.pxToWorld(uv.px, uv.py, R);
  const dwx = Math.abs(w.wx - f.expectWx);
  const dwz = Math.abs(w.wz - f.expectWz);
  ok(dwx <= 0.2 && dwz <= 0.2, `[${f.rid}] ${f.name} → (${w.wx}, ${w.wz}) 期望 (${f.expectWx}, ${f.expectWz})`);
  const back = coords.worldToPx(w.wx, w.wz, R);
  ok(Math.abs(back.px - uv.px) <= 0.6 && Math.abs(back.py - uv.py) <= 0.6,
    `[${f.rid}] ${f.name} 逆变换回环 (${back.px.toFixed(1)}, ${back.py.toFixed(1)}) ≈ (${uv.px.toFixed(1)}, ${uv.py.toFixed(1)})`);
}

console.log('== 解码与数据完整性 ==');
const expectCounts = { 100: 6009, 101: 5879, 200: 40, 701: 4 };
const all = {};
for (const rid of Object.keys(expectCounts)) {
  const mod = (await load(`src/pages-explore/map/markers-${rid}.js`)).default;
  const rows = decode.expandRows(mod);
  all[rid] = rows;
  ok(rows.length === expectCounts[rid], `markers-${rid} 行数 ${rows.length}`);
}

const bird = all[100].find((r) => r.name === '巨刺凶鸟');
ok(Boolean(bird) && bird.extra && bird.extra.enemyId === 400064, '巨刺凶鸟 enemyId=400064');
ok(Boolean(bird) && bird.desc.startsWith('生有狞恶角刺'), '巨刺凶鸟 描述截断正常');
ok(Boolean(bird) && bird.iconBg === 'tex_icon_mapnode_boss_02', '巨刺凶鸟 iconBg 正确');
const node1 = all[100].find((r) => r.name === '狼嚎平原·星脉节点');
ok(Boolean(node1) && node1.extra && node1.extra.posId === 10050, '狼嚎平原·星脉节点 posId=10050');
const juice = all[100].find((r) => r.name === '赤化汁石');
ok(Boolean(juice) && juice.extra && juice.extra.itemId === 602002 && juice.extra.gatherTypeName === '浆果',
  '赤化汁石 itemId=602002 / 采集类=浆果');
const shop = all[701].find((r) => r.name === '栗栗种子铺');
ok(Boolean(shop) && Math.abs(shop.wx - -69.33) < 0.01, '家园海岛 栗栗种子铺 wx=-69.33（90° 旋转区）');

// 分类计数（图层树基数；已解码行直接按 t 统计）
const counts100 = {};
for (const r of all[100]) counts100[r.t] = (counts100[r.t] || 0) + 1;
console.log(`== 新芽山谷分类计数 == ${JSON.stringify(counts100)}`);
ok((counts100[6] || 0) === 15, '新芽山谷 首领强敌 15 处');
ok((counts100[8] || 0) === 4740, '新芽山谷 生活采集 4740 处');

if (failed) {
  console.error(`\n${failed} 项失败`);
  process.exit(1);
}
console.log('\n全部通过 ✓');
