#!/usr/bin/env node
// 抽卡模拟素材压缩：design/gacha-assets/ → assets/gacha-web/（保持相对路径）
// 目的：设计稿里 60MB+ 的 PNG 不能进小程序包（主包 2MB / 单分包 2MB），统一转 WebP 后走云存储
// 用法：
//   node scripts/build-gacha-web.mjs            # 增量转换（默认）
//   node scripts/build-gacha-web.mjs --force    # 全量重转
//   node scripts/build-gacha-web.mjs --report   # 只打印清单，不转
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(projectRoot, 'design', 'gacha-assets');
const OUT = join(projectRoot, 'assets', 'gacha-web');
const argv = process.argv.slice(2);
const FORCE = argv.includes('--force');
const REPORT_ONLY = argv.includes('--report');

// 每个子目录的目标宽度（px）。card 已是 240×300 的成品 WebP，只做拷贝。
const WIDTH = { slab: 720, flip: 720, summon: 720, big: 720, soul: 640, card: 0 };
const QUALITY = 82;
const IMG_RE = /\.(png|jpe?g|webp)$/i;

function walk(dir, bucket) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walk(full, bucket || name));
      continue;
    }
    if (!IMG_RE.test(name)) continue;
    out.push({ full, rel: relative(SRC, full).split(sep).join('/'), bucket: bucket || '', size: st.size });
  }
  return out;
}

if (!existsSync(SRC)) {
  console.error('未找到素材目录：' + SRC);
  process.exit(1);
}

const files = walk(SRC, '');
const plan = files.map((f) => {
  const base = f.bucket || f.rel.split('/')[0];
  const width = Object.prototype.hasOwnProperty.call(WIDTH, base) ? WIDTH[base] : 900; // 根目录封面 900
  const target = join(OUT, f.rel.replace(IMG_RE, '.webp'));
  return { ...f, width, target };
});

if (REPORT_ONLY) {
  let before = 0;
  for (const f of plan) before += f.size;
  const byBucket = {};
  for (const f of plan) {
    const b = f.bucket || '根目录';
    byBucket[b] = byBucket[b] || { n: 0, kb: 0, width: f.width };
    byBucket[b].n += 1;
    byBucket[b].kb += Math.round(f.size / 1024);
  }
  console.log('源目录 %s，共 %d 个文件、%d KB', relative(projectRoot, SRC), plan.length, Math.round(before / 1024));
  for (const [b, s] of Object.entries(byBucket)) {
    console.log('  %-8s %3d 个 / %6d KB → 目标宽度 %s', b, s.n, s.kb, s.width || '原样拷贝');
  }
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
let done = 0;
let skipped = 0;
let before = 0;
let after = 0;
const failed = [];

for (const f of plan) {
  before += f.size;
  if (existsSync(f.target) && !FORCE && statSync(f.target).mtimeMs >= statSync(f.full).mtimeMs) {
    skipped += 1;
    after += statSync(f.target).size;
    continue;
  }
  mkdirSync(dirname(f.target), { recursive: true });
  try {
    if (!f.width) {
      copyFileSync(f.full, f.target);
    } else {
      execFileSync('ffmpeg', [
        '-y', '-v', 'error',
        '-i', f.full,
        '-vf', `scale='min(${f.width},iw)':-2`,
        '-c:v', 'libwebp',
        '-quality', String(QUALITY),
        '-compression_level', '5',
        f.target
      ], { stdio: 'pipe' });
    }
    done += 1;
    after += statSync(f.target).size;
  } catch (error) {
    failed.push({ file: f.rel, message: String(error.stderr || error.message).slice(0, 200) });
  }
}

console.log('转换完成：新转 %d / 跳过 %d / 失败 %d', done, skipped, failed.length);
console.log('体积：%d KB → %d KB（%s%%）', Math.round(before / 1024), Math.round(after / 1024), before ? Math.round((after / before) * 100) : 0);
if (failed.length) {
  for (const f of failed) console.error('  ✘ %s：%s', f.file, f.message);
  writeFileSync(join(projectRoot, 'docs', 'gacha-sim', 'build-failed.json'), JSON.stringify(failed, null, 2));
  process.exitCode = 1;
}
