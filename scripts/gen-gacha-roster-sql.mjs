#!/usr/bin/env node
// 生成 docs/sql/gacha-roster-seed.sql：gacha_roster 官方名单播种（INSERT IGNORE，可重复执行）。
// 数据源与 gen-rarity-map.mjs 同源同口径：src/pkg-gacha/lib/pools.js 官方名单 + 两个限定池 UP。
// 用法：node scripts/gen-gacha-roster-sql.mjs
// 官方出新角色/灵子后：改 pools.js 名单 → 重跑本脚本 → DBX/控制台执行产物 SQL，5 分钟内云函数生效。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(projectRoot, 'src/pkg-gacha/lib/pools.js'), 'utf8');

// pools.js / name-alias.js 都是无依赖 ESM：拷进临时 .mjs 直接 import（gen-rarity-map.mjs 同款做法，避免手抄漂移）
const tmp = mkdtempSync(join(tmpdir(), 'qbxzs-pools-'));
writeFileSync(join(tmp, 'pools.mjs'), source);
const pools = await import(pathToFileURL(join(tmp, 'pools.mjs')).href);
writeFileSync(join(tmp, 'alias.mjs'), readFileSync(join(projectRoot, 'src/pkg-gacha/lib/name-alias.js'), 'utf8'));
const { NAME_ALIAS } = await import(pathToFileURL(join(tmp, 'alias.mjs')).href);
rmSync(tmp, { recursive: true, force: true });

const groups = [
  [pools.ROLE_FIVE, 5, '角色'],
  [pools.ROLE_FOUR, 4, '角色'],
  [pools.SOUL_FIVE, 5, '灵子'],
  [pools.SOUL_FOUR, 4, '灵子'],
  [pools.SOUL_THREE, 3, '灵子'],
  [['涂山小玉'], 5, '角色'], // 桃笺为契 UP（rate.js buildCatalog 同口径）
  [['花之舞'], 5, '灵子']    // 绯影入怀 UP
];
const rows = new Map();
for (const [names, rarity, kind] of groups) {
  for (const name of names) {
    const prev = rows.get(name);
    if (prev && (prev.rarity !== rarity || prev.kind !== kind)) {
      throw new Error(`名单冲突：${name} 已是 ${prev.rarity}星/${prev.kind}，又出现为 ${rarity}星/${kind}`);
    }
    rows.set(name, { name, rarity, kind });
  }
}

const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/'/g, "''");

// OCR 误读别名（源 src/pkg-gacha/lib/name-alias.js，与前端/云函数同口径）→ 按官方名归并成「别名1;别名2」
const aliasOf = new Map();
Object.entries(NAME_ALIAS).forEach(([variant, official]) => {
  if (!rows.has(official)) throw new Error(`别名目标不在官方名单里：${variant} → ${official}`);
  if (aliasOf.has(official)) aliasOf.get(official).push(variant);
  else aliasOf.set(official, [variant]);
});

const values = [...rows.values()]
  .sort((a, b) => a.kind.localeCompare(b.kind, 'zh') || a.name.localeCompare(b.name, 'zh'))
  .map((r) => {
    const alias = aliasOf.get(r.name);
    return `  ('${esc(r.name)}', ${r.rarity}, '${esc(r.kind)}', ${alias ? `'${esc(alias.join(';'))}'` : 'NULL'})`;
  });

// INSERT IGNORE 不会覆盖已存在的行，别名要单独 UPDATE 才能在已播种的库里生效（可重复执行）
const aliasUpdates = [...aliasOf.entries()]
  .sort((a, b) => a[0].localeCompare(b[0], 'zh'))
  .map(([official, list]) => `UPDATE gacha_roster SET alias = '${esc(list.join(';'))}' WHERE name = '${esc(official)}';`);

const out = `-- 自动生成，勿手改：node scripts/gen-gacha-roster-sql.mjs
-- 源：src/pkg-gacha/lib/pools.js 官方名单（${rows.size} 条）+ 限定池 UP（涂山小玉/花之舞）
--     + src/pkg-gacha/lib/name-alias.js OCR 误读别名（${aliasOf.size} 张卡、${Object.keys(NAME_ALIAS).length} 个变体）。
-- INSERT IGNORE：重复执行安全；补录新卡或改稀有度用 REPLACE INTO / UPDATE（DBX 或控制台 SQL 编辑器）。
INSERT IGNORE INTO gacha_roster (name, rarity, kind, alias) VALUES
${values.join(',\n')};

-- 别名补录：INSERT IGNORE 不会更新已存在的行，这里单独 UPDATE，老库也能吃到最新别名（幂等）。
${aliasUpdates.join('\n')}
`;
const outPath = join(projectRoot, 'docs', 'sql', 'gacha-roster-seed.sql');
writeFileSync(outPath, out);
console.log(`✔ 已生成 ${rows.size} 条名单 / ${aliasOf.size} 张卡带别名 → ${outPath.slice(projectRoot.length + 1)}`);
