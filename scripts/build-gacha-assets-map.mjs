#!/usr/bin/env node
// 生成抽卡素材映射表：assets/gacha-web/** → src/data/gacha/assets.js
// 只读本地产物，不访问网络；上传成功与否由 upload-cloud-assets.mjs 负责，
// 映射表始终按「本地已构建文件」生成，缺失的 key 由调用方兜底占位。
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(projectRoot, 'assets', 'gacha-web');
const OUT = join(projectRoot, 'src', 'data', 'gacha', 'assets.js');

const cloudConfig = readFileSync(join(projectRoot, 'src', 'config', 'cloud.js'), 'utf8');
const base = (cloudConfig.match(/export const CLOUD_GACHA_BASE = '([^']+)'/) || [])[1] || '';
if (!base) {
  console.error('未在 src/config/cloud.js 找到 CLOUD_GACHA_BASE');
  process.exit(1);
}

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    if (!/\.(webp|png|jpe?g|mp3|m4a|wav)$/i.test(name)) continue;
    files.push(relative(SRC, full).split(sep).join('/'));
  }
})(SRC);
files.sort();

const lines = [];
lines.push('// 由 scripts/build-gacha-assets-map.mjs 生成，勿手改。');
lines.push('// 键 = assets/gacha-web 下的相对路径；值 = 1（存在）。实际 URL = CLOUD_GACHA_BASE + 键。');
lines.push("export const GACHA_ASSET_BASE = '" + base + "';");
lines.push('');
lines.push('export const GACHA_ASSET_FILES = {');
for (const f of files) lines.push("  '" + f + "': 1,");
lines.push('};');
lines.push('');

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log('已生成 %s：%d 个素材', relative(projectRoot, OUT), files.length);
