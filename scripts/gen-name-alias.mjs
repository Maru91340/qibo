#!/usr/bin/env node
// 生成 cloudfunctions/ocrGacha/name-alias.js：OCR 名字误读 → 官方名单名。
// 唯一数据源：src/pkg-gacha/lib/name-alias.js（前端 canonName 与云函数 correctName 必须同口径）。
// 云函数是 CommonJS 且不能跨目录 require 前端文件，故沿用 rarity-map.js 的做法生成本地副本。
// 用法：node scripts/gen-name-alias.mjs（改完 name-alias.js 后重跑，避免两端漂移）
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcFile = join(projectRoot, 'src/pkg-gacha/lib/name-alias.js');
const src = readFileSync(srcFile, 'utf8');

// 直接从 ESM 源码里抠对象字面量：只认「'变体': '正式名'」形态，避免为此引入打包/转译依赖
const body = src.slice(src.indexOf('export const NAME_ALIAS'), src.indexOf('};', src.indexOf('export const NAME_ALIAS')));
const pairs = [...body.matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]);
if (!pairs.length) throw new Error('未能从 src/pkg-gacha/lib/name-alias.js 解析出别名对');

const entries = pairs.map(([from, to]) => `  '${from}': '${to}'`);
const out = `// 自动生成，勿手改：node scripts/gen-name-alias.mjs
// 源：src/pkg-gacha/lib/name-alias.js（前端 canonName 同表）。
// 用途：ocrGacha 在 save/load 时把 OCR 误读名纠回官方名——名字一变，去重键跟着变，
// 同一张卡此前因名字写法不同被存成多条的历史重复会自然收敛。
'use strict';
exports.NAME_ALIAS = {
${entries.join(',\n')}
};
`;
const outFile = join(projectRoot, 'cloudfunctions/ocrGacha/name-alias.js');
writeFileSync(outFile, out);
console.log(`✓ 已生成 ${outFile}（共 ${pairs.length} 条别名）`);
