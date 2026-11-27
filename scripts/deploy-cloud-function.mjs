#!/usr/bin/env node
// 云函数命令行部署（AGENTS.md「开发者工具右键部署」通道之外的补充，2026-11-27）：
// 机器级 TENCENT_SECRET_ID/KEY（与 upload-cloud-assets.mjs 同源，仓库与日志中永不出现密钥）
// + @cloudbase/manager-node，把 cloudfunctions/<名> 部署到 src/config/cloud.js 的 CLOUD_ENV_ID 环境。
// 用法：node scripts/deploy-cloud-function.mjs <函数名> [超时秒]
// 注意：openapi 云调用权限（config.json permissions）随代码包上传；若小程序端调用报权限错误，
// 以微信开发者工具对同名函数「上传并部署」覆盖一次为准。
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NAME = process.argv[2] || '';
const TIMEOUT = Number(process.argv[3] || 20);
if (!NAME) {
  console.error('用法: node scripts/deploy-cloud-function.mjs <函数名> [超时秒]');
  process.exit(1);
}
const fnDir = join(projectRoot, 'cloudfunctions', NAME);
if (!existsSync(join(fnDir, 'index.js'))) {
  console.error('✘ 未找到云函数：' + fnDir);
  process.exit(1);
}

const cloudConfig = readFileSync(join(projectRoot, 'src', 'config', 'cloud.js'), 'utf8');
const ENV_ID = (cloudConfig.match(/export const CLOUD_ENV_ID = '([^']+)'/) || [])[1] || '';
if (!ENV_ID) {
  console.error('✘ 未在 src/config/cloud.js 找到 CLOUD_ENV_ID');
  process.exit(1);
}
const secretId = process.env.TENCENT_SECRET_ID || '';
const secretKey = process.env.TENCENT_SECRET_KEY || '';
if (!secretId || !secretKey) {
  console.error('✘ 缺少机器级环境变量 TENCENT_SECRET_ID / TENCENT_SECRET_KEY（见 AGENTS.md）');
  process.exit(1);
}

const { default: CloudBase } = await import('@cloudbase/manager-node');
const app = new CloudBase({ secretId, secretKey, envId: ENV_ID });
const rootPath = join(projectRoot, 'cloudfunctions');

async function main() {
  const list = await app.functions.getFunctionList(50, 0);
  const fns = list.Functions || [];
  const existing = fns.find((f) => f.FunctionName === NAME);
  // 创建新函数时沿用环境里现有函数的 runtime（保持一致），没有则 Nodejs16.13
  const runtime = (fns[0] && fns[0].Runtime) || 'Nodejs16.13';
  const func = { name: NAME, timeout: TIMEOUT, installDependency: true, runtime };

  if (existing) {
    console.log('函数 %s 已存在（Runtime %s），更新代码与配置…', NAME, existing.Runtime);
    await app.functions.updateFunctionCode({ func: { name: NAME }, functionRootPath: rootPath });
    try {
      await app.functions.updateFunctionConfiguration({ func, functionRootPath: rootPath });
    } catch (error) {
      console.warn('  配置更新跳过：%s（代码已更新）', (error && error.message) || error);
    }
    console.log('✔ 已更新 %s（超时 %ss）', NAME, TIMEOUT);
  } else {
    console.log('函数不存在，创建（runtime %s，超时 %ss）…', runtime, TIMEOUT);
    await app.functions.createFunction({ func, functionRootPath: rootPath });
    console.log('✔ 已创建 %s', NAME);
  }
}

main().catch((error) => {
  console.error('✘ 部署失败：%s', (error && error.message) || error);
  process.exit(1);
});
