#!/usr/bin/env node
// 一次性验证脚本：上传测试截图 → 调用 ocrGacha 云函数 → 打印 OCR 聚类行
// 密钥只从机器级环境变量读取（与 upload-cloud-assets.mjs 同源），不落仓库。
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IMG = process.argv[2] || '';
if (!IMG) { console.error('用法: node scripts/test-ocr-gacha.mjs <图片路径>'); process.exit(1); }

const cloudConfig = readFileSync(join(projectRoot, 'src/config/cloud.js'), 'utf8');
const ENV_ID = (cloudConfig.match(/export const CLOUD_ENV_ID = '([^']+)'/) || [])[1];
const secretId = process.env.TENCENT_SECRET_ID || '';
const secretKey = process.env.TENCENT_SECRET_KEY || '';
if (!secretId || !secretKey) { console.error('✘ 缺少机器级环境变量 TENCENT_SECRET_ID/KEY'); process.exit(1); }

const { default: CloudBase } = await import('@cloudbase/manager-node');
const app = new CloudBase({ secretId, secretKey, envId: ENV_ID });

const cloudPath = 'images/ocr-test/import-' + Date.now() + '.png';
console.log('上传 %s → %s', IMG, cloudPath);
await app.storage.uploadFile({ localPath: IMG, cloudPath });
const fileID = `cloud://${ENV_ID}.${process.env.QBXZS_BUCKET || ''}`.replace(/\.$/, '');
// fileID 拼装：cloud://<envId>.<bucket>/<cloudPath>；桶名从 CLOUD_STORAGE_BASE 提取
const base = (cloudConfig.match(/CLOUD_STORAGE_BASE = 'cloud:\/\/[^.]+\.([^/]+)\//) || [])[1] || '';
const fullFileID = `cloud://${ENV_ID}.${base}/${cloudPath}`;
console.log('fileID =', fullFileID);

console.log('调用云函数 ocrGacha …');
const res = await app.functions.invokeFunction('ocrGacha', { fileID: fullFileID });
console.log(JSON.stringify(res, null, 2).slice(0, 6000));
