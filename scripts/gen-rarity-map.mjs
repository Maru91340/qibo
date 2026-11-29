#!/usr/bin/env node
// 生成 cloudfunctions/ocrGacha/rarity-map.js：名称 → 稀有度。
// 数据源 src/pkg-gacha/lib/pools.js 官方名单 + rate.js buildCatalog 的两个限定池 UP（涂山小玉/花之舞）。
// 前端展示纠偏用同一口径（rate.js CATALOG）；云函数用本产物在 save/load 时清洗 OCR 误星的旧脏数据。
// 用法：node scripts/gen-rarity-map.mjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(projectRoot, 'src/pkg-gacha/lib/pools.js'), 'utf8');

// pools.js 是无依赖 ESM：拷进临时 .mjs 直接 import，避免手抄名单造成漂移
const tmp = mkdtempSync(join(tmpdir(), 'qbxzs-pools-'));
const tmpFile = join(tmp, 'pools.mjs');
writeFileSync(tmpFile, source);
const pools = await import(pathToFileURL(tmpFile).href);
rmSync(tmp, { recursive: true, force: true });

const groups = [
  [pools.ROLE_FIVE, 5],
  [pools.ROLE_FOUR, 4],
  [pools.SOUL_FIVE, 5],
  [pools.SOUL_FOUR, 4],
  [pools.SOUL_THREE, 3],
  [['涂山小玉'], 5], // 桃笺为契 UP（rate.js buildCatalog 同口径）
  [['花之舞'], 5]    // 绯影入怀 UP
];
const map = {};
for (const [names, rarity] of groups) {
  for (const name of names) {
    if (map[name] !== undefined && map[name] !== rarity) throw new Error(`名单冲突：${name} 既是 ${map[name]} 星又是 ${rarity} 星`);
    map[name] = rarity;
  }
}
const entries = Object.keys(map).sort((a, b) => a.localeCompare(b, 'zh')).map((name) => `  '${name}': ${map[name]}`);
const out = `// 自动生成，勿手改：node scripts/gen-rarity-map.mjs
// 源：src/pkg-gacha/lib/pools.js 官方名单 + rate.js buildCatalog 口径（含限定池 UP 涂山小玉/花之舞）。
// 用途：ocrGacha 在 save/load 时按名称纠偏稀有度，清洗 OCR 把三星灵子误存成五星的历史脏数据。
'use strict';
exports.RARITY_BY_NAME = {
${entries.join(',\n')}
};
`;
const outFile = join(projectRoot, 'cloudfunctions/ocrGacha/rarity-map.js');
writeFileSync(outFile, out);
console.log(`✓ 已生成 ${outFile}（共 ${entries.length} 个名称）`);
