// node 解析钩子：把 `@/xxx` 映射到 `src/xxx`，供只能在构建期用别名的模块（如 pkg-gacha/lib/report.js）被 node 直跑。
// 仅测试脚本使用，不参与小程序/H5 产物。
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// import.meta.dirname 需 Node ≥20.11，本机 20.9 没有 → 用 URL 反推
const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '../..');

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const target = pathToFileURL(resolvePath(ROOT, 'src', specifier.slice(2))).href;
    // 根 package.json 无 type 字段，.js 会被按 CJS 解析 → 显式声明 ESM（src/ 源码均为 ESM）
    return { url: target, format: 'module', shortCircuit: true };
  }
  const resolved = await nextResolve(specifier, context);
  if (resolved.url.startsWith(pathToFileURL(ROOT).href) && resolved.url.endsWith('.js')) {
    return { ...resolved, format: 'module' };
  }
  return resolved;
}
