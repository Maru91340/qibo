#!/usr/bin/env node
// 云开发存储只读下载器：拉取小程序抽卡分析上传的 OCR 截图（ocr/analysis-*.png）到本地核对。
// 与 upload-cloud-assets.mjs 同源的凭证口径：只读机器级环境变量 TENCENT_SECRET_ID / TENCENT_SECRET_KEY，
// 日志不回显密钥；本脚本只做 list/download，不做任何写/删/上传操作。
//
// 用法：
//   node scripts/download-ocr-samples.mjs                          # dry-run：列出 ocr/ 全部文件（名称/大小/时间）
//   node scripts/download-ocr-samples.mjs --match 1770             # 只显示文件名含 1770 的批次
//   node scripts/download-ocr-samples.mjs --match 1770 --out "ocr-samples/用户-月下飞天镜"
//                                                                  # 实际下载到本地目录（目录不入库，见 .gitignore）
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// 云环境信息以 src/config/cloud.js 为唯一事实源（同 upload-cloud-assets.mjs）
const cloudConfig = readFileSync(join(projectRoot, 'src', 'config', 'cloud.js'), 'utf8');
function pick(name) {
  const hit = cloudConfig.match(new RegExp("export const " + name + " = '([^']+)'"));
  return hit ? hit[1] : '';
}
const ENV_ID = pick('CLOUD_ENV_ID');
const BUCKET = (cloudConfig.match(/=\s*'cloud:\/\/[^'.]+\.([^'/]+)\//) || [])[1] || '';

const argv = process.argv.slice(2);
function argOf(name, def) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : def;
}
const PREFIX = argOf('--prefix', 'ocr/');
const MATCH = argOf('--match', '');
const OUT = argOf('--out', '');
const LIMIT = Number(argOf('--limit', '2000'));

function fail(message) {
  console.error('✘ ' + message);
  process.exit(1);
}

async function main() {
  if (!ENV_ID || !BUCKET) fail('无法从 src/config/cloud.js 解析环境 ID / 桶名，请检查配置。');
  const secretId = process.env.TENCENT_SECRET_ID || '';
  const secretKey = process.env.TENCENT_SECRET_KEY || '';
  if (!secretId || !secretKey) {
    fail('缺少机器级环境变量 TENCENT_SECRET_ID / TENCENT_SECRET_KEY（用户级 setx 配置，见 AGENTS.md）。');
  }

  let CloudBase;
  try {
    CloudBase = (await import('@cloudbase/manager-node')).default;
  } catch {
    fail('缺少依赖：npm i -D @cloudbase/manager-node');
  }
  const app = new CloudBase({ secretId, secretKey, envId: ENV_ID });

  const files = await app.storage.listDirectoryFiles(PREFIX);
  const list = files
    .filter((f) => !MATCH || String(f.Key || f.key || '').includes(MATCH))
    .slice(0, LIMIT);
  if (!list.length) {
    console.log('✔ 云端 %s 下没有匹配 %j 的文件。', PREFIX, MATCH);
    return;
  }
  console.log('环境 %s（桶 %s…）；%s 下共 %d 个文件，匹配 %d 个：', ENV_ID, BUCKET.slice(0, 12), PREFIX, files.length, list.length);
  const fmt = (ms) => (Number.isFinite(ms) ? new Date(ms + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' (UTC+8)' : '(时间未知)');
  const parseTime = (raw) => {
    if (!raw) return NaN;
    if (raw instanceof Date) return raw.getTime();
    if (typeof raw === 'number') return raw;
    const t = Date.parse(String(raw).replace(' ', 'T'));
    return Number.isFinite(t) ? t : NaN;
  };
  for (const f of list) {
    const key = String(f.Key || f.key || '');
    const modified = parseTime(f.LastModified || f.lastModified);
    console.log('  %s  %s KB  %s', fmt(modified), String(Math.round((Number(f.Size || f.size) || 0) / 1024)).padStart(6), key);
  }

  if (!OUT) {
    console.log('\ndry-run 结束。实际下载请加：--out "ocr-samples/<目录名>"');
    return;
  }

  const outDir = resolve(projectRoot, OUT);
  mkdirSync(outDir, { recursive: true });
  let ok = 0;
  for (const f of list) {
    const key = String(f.Key || f.key || '');
    const localPath = join(outDir, key.split('/').pop() || 'file');
    try {
      const res = await app.storage.downloadFile({ cloudPath: key, localPath });
      // 部分实现返回 ReadableStream：兜底手动写盘
      if (!res || typeof res === 'string') {
        ok += 1;
      } else if (res.on) {
        await new Promise((resolveP, rejectP) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => { writeFileSync(localPath, Buffer.concat(chunks)); resolveP(); });
          res.on('error', rejectP);
        });
        ok += 1;
      } else {
        ok += 1;
      }
      console.log('  ✔ %s', key);
    } catch (error) {
      console.error('  ✘ %s：%s', key, String((error && error.message) || error).slice(0, 160));
    }
  }
  console.log('✔ 下载完成：成功 %d / 失败 %d → %s', ok, list.length - ok, OUT);
  if (list.length - ok) process.exitCode = 1;
}

main();
