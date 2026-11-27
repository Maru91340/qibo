// 生成「抽卡模拟」用的角色定位与元素表：src/data/gacha/char-info.js
// 数据源 = src/data/generated/catalogs.json（只读，不修改）；本脚本只做派生，不写回主线数据。
// 用法：node scripts/build-gacha-char-info.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const catalogPath = path.join(root, 'src/data/generated/catalogs.json');
const outPath = path.join(root, 'src/data/gacha/char-info.js');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const items = (catalog.types && catalog.types.charWiki && catalog.types.charWiki.items) || [];

const rows = {};
for (const item of items) {
  if (!item || !item.name) continue;
  const role = typeof item.role === 'string' ? item.role.trim() : '';
  const elements = Array.isArray(item.tags) ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim()) : [];
  const rarity = Number(String(item.rarity || '').replace(/[^0-9]/g, '')) || 0;
  if (!role && !elements.length) continue;
  // 召唤页题词：取角色简介首句，压到 46 字以内，避免长段落撑破版面。
  const summary = String(item.summary || item.desc || '')
    .replace(/\s+/g, ' ')
    .split(/[。！!？?]/)[0]
    .trim()
    .slice(0, 46);
  rows[item.name] = { role, elements, rarity, summary };
}

const body = Object.entries(rows)
  .map(([name, info]) => {
    const elements = '[' + info.elements.map((tag) => JSON.stringify(tag)).join(', ') + ']';
    return (
      '  ' + JSON.stringify(name) + ': { role: ' + JSON.stringify(info.role) +
      ', elements: ' + elements +
      ', rarity: ' + info.rarity +
      ', summary: ' + JSON.stringify(info.summary) + ' }'
    );
  })
  .join(',\n');

const output = `// 由 scripts/build-gacha-char-info.mjs 生成，勿手改。
// 源：src/data/generated/catalogs.json → types.charWiki.items（BWIKI，抓取 ${catalog.generatedAt || '未知'}）。
// role = 定位（辅助 / 猛攻 / 生存 …），elements = 元素（首个为主元素），rarity = 星级数字。
export const CHAR_INFO = {
${body}
};

/** 取某角色的定位与元素；查不到返回空对象，由调用方降级不显示。 */
export function charInfoOf(name) {
  return CHAR_INFO[name] || null;
}
`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, output);
console.log('char-info.js 生成完成：' + Object.keys(rows).length + ' 个角色 → ' + path.relative(root, outPath));
