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

// pools.js 是无依赖 ESM：拷进临时 .mjs 直接 import（gen-rarity-map.mjs 同款做法，避免手抄漂移）
const tmp = mkdtempSync(join(tmpdir(), 'qbxzs-pools-'));
writeFileSync(join(tmp, 'pools.mjs'), source);
const pools = await import(pathToFileURL(join(tmp, 'pools.mjs')).href);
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
const values = [...rows.values()]
  .sort((a, b) => a.kind.localeCompare(b.kind, 'zh') || a.name.localeCompare(b.name, 'zh'))
  .map((r) => `  ('${esc(r.name)}', ${r.rarity}, '${esc(r.kind)}', NULL)`);
const out = `-- 自动生成，勿手改：node scripts/gen-gacha-roster-sql.mjs
-- 源：src/pkg-gacha/lib/pools.js 官方名单 + 限定池 UP（涂山小玉/花之舞），共 ${rows.size} 条。
-- INSERT IGNORE：重复执行安全；补录新卡或改稀有度用 REPLACE INTO / UPDATE（DBX 或控制台 SQL 编辑器）。
INSERT IGNORE INTO gacha_roster (name, rarity, kind, alias) VALUES
${values.join(',\n')};
`;
const outPath = join(projectRoot, 'docs', 'sql', 'gacha-roster-seed.sql');
writeFileSync(outPath, out);
console.log(`✔ 已生成 ${rows.size} 条名单 → ${outPath.slice(projectRoot.length + 1)}`);
