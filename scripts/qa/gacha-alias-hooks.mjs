// node 解析钩子：把 `@/xxx` 映射到 `src/xxx`，供只能在构建期用别名的模块（如 pkg-gacha/lib/report.js）被 node 直跑。
// 仅测试脚本使用，不参与小程序/H5 产物。
import { resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolvePath(import.meta.dirname, '../..');

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const target = pathToFileURL(resolvePath(ROOT, 'src', specifier.slice(2))).href;
    return nextResolve(target, context);
  }
  return nextResolve(specifier, context);
}
