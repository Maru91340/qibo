// 小程序数据体检（2026-11-29 测试方案 L1 自动层，见 docs/小程序自检测试方案_2026-11-29.md）
// 跨页引用完整性 / 字段完备率 / 目录一致性 / 静态 UI 资源，四类检查产出
// docs/数据巡检/体检报告-<日期>.md（数据问题按 P0/P1/P2 分级 + UI 优化建议）。
//
// 用法：
//   node scripts/audit-data-quality.mjs            # 全量体检并写报告
//   node scripts/audit-data-quality.mjs --quiet    # 只输出摘要到 stdout
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUIET = process.argv.includes('--quiet');
const today = new Date().toISOString().slice(0, 10);

// esbuild 打包 src/data/catalog.js / content.js（与 bundle-catalog 同款加载方式，含全部
// promilia supplement 合并结果），seed LIMITS 直接读云函数共享常量。
function requireBundle(entryPoint) {
  const bundlePath = join(mkdtempSync(join(tmpdir(), 'qbxzs-audit-')), `bundle-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`);
  buildSync({ entryPoints: [join(projectRoot, entryPoint)], bundle: true, format: 'cjs', platform: 'node', outfile: bundlePath, logLevel: 'silent' });
  return createRequire(join(projectRoot, 'noop.cjs'))(bundlePath);
}

const catalog = requireBundle('src/data/catalog.js').bundledCatalog;
const content = requireBundle('src/data/content.js');
const nodeRequire = createRequire(import.meta.url);
const { LIMITS } = nodeRequire(join(projectRoot, 'cloudfunctions', 'shared', 'constants.js'));

const readJson = (rel) => JSON.parse(readFileSync(join(projectRoot, rel), 'utf8'));
const qiboCombat = readJson('src/data/generated/qibo-combat.json');
const soulEssence = readJson('src/data/generated/soul-essence.json');
const qiboIndexSrc = readFileSync(join(projectRoot, 'src/data/generated/qibo-index.js'), 'utf8');
const indexMatch = qiboIndexSrc.match(/const rawIndex = `([\s\S]*?)`/);
const qiboIndex = indexMatch[1].split('\n').filter(Boolean).map((line) => {
  const [wikiId, number, suffix, name, icon] = line.split('|');
  return { wikiId, number, suffix: suffix || '', name, icon: icon || '' };
});
const norm = (value) => String(value || '').replace(/\s+/g, '').replace(/[「」『』]/g, '').toLowerCase();

const findings = []; // { level: P0|P1|P2, domain, title, detail, items[] }
const suggestions = []; // UI 优化建议
const stats = {}; // 板块完备率统计输出

function finding(level, domain, title, detail, items = []) {
  findings.push({ level, domain, title, detail, items });
}
function suggest(title, detail) {
  suggestions.push({ title, detail });
}
function rate(name, total, missing, label, itemsSample) {
  stats[name] = { total, missing, label, itemsSample };
}

// ---------- L1-A 引用完整性 ----------
// A1 编号索引 ↔ 目录条目（列表骨架 → detailId 必须可解析，否则详情 404）
{
  const byName = new Map(catalog.qibo.items.map((item) => [norm(item.name), item]));
  const missing = qiboIndex.filter((entry) => {
    const key = norm(entry.name);
    return !byName.has(key) && !byName.has(norm(`${entry.name}（特殊）`));
  });
  if (missing.length) {
    finding('P1', '引用完整性', '编号索引条目无目录数据（详情页 404）',
      `${missing.length} 条索引记录在 qibo 目录（含兜底）中找不到同名条目`, missing.map((e) => `${e.wikiId} ${e.name}`));
  }
  const combatIds = new Set(Object.keys(qiboCombat.pets || {}));
  const noCombat = qiboIndex.filter((entry) => !combatIds.has(entry.wikiId));
  if (noCombat.length) {
    finding('P2', '引用完整性', '索引条目缺战斗数据（详情页战斗区空态）',
      `${noCombat.length} 条`, noCombat.map((e) => `${e.wikiId} ${e.name}`).slice(0, 20));
  }
  const ghost = [...combatIds].filter((id) => !qiboIndex.some((e) => e.wikiId === id));
  if (ghost.length) {
    finding('P2', '引用完整性', '战斗数据未进编号索引（列表不展示）', `${ghost.length} 只`, ghost.slice(0, 20));
  }
}

// A2 奇波同元素关联目标（模拟 detail.vue 过滤后逐目标校验 combat + index）
{
  const nameToWiki = (() => {
    const counts = qiboIndex.reduce((acc, e) => ({ ...acc, [e.name]: (acc[e.name] || 0) + 1 }), {});
    const map = new Map();
    qiboIndex.forEach((e) => {
      const key = counts[e.name] > 1 && e.suffix ? `${e.name}（特殊）` : e.name;
      if (!map.has(key)) map.set(key, e.wikiId);
    });
    return map;
  })();
  const wikiIdOf = (entry) => nameToWiki.get(String(entry.name || '')) || nameToWiki.get(String(entry.name || '').replace(/（特殊）$/, '')) || '';
  const combatIds = new Set(Object.keys(qiboCombat.pets || {}));
  const badTargets = [];
  for (const item of catalog.qibo.items) {
    if (!item.element) continue;
    const targets = catalog.qibo.items.filter((e) => e.id !== item.id && e.element === item.element && wikiIdOf(e));
    for (const t of targets) {
      const wikiId = wikiIdOf(t);
      if (!combatIds.has(wikiId)) badTargets.push(`${item.name} → ${t.name}`);
    }
  }
  if (badTargets.length) {
    finding('P0', '引用完整性', '同元素关联目标缺战斗数据（点击为空壳详情）', `${badTargets.length} 条跳转`, badTargets.slice(0, 20));
  }
}

// A3 灵子推荐携带角色（反向索引 → 角色目录 → 角色详情记录）
{
  const recs = readJson('src/data/generated/character-recs-index.json');
  const charItems = catalog.character.items;
  const cbt3 = readJson('src/data/generated/character-detail-cbt3.json');
  const cbt3Names = new Set((cbt3.characters || []).map((c) => norm(c.name)));
  const missing = [];
  for (const group of recs.spirit ? [] : []) void group; // 结构兼容占位
  const spiritEntries = recs.spirit instanceof Map ? [] : Object.entries(recs.spirit || {});
  for (const [spiritName, charNames] of spiritEntries) {
    for (const charName of charNames || []) {
      const hit = charItems.find((entry) => norm(entry.name) === norm(charName));
      if (!hit) missing.push(`${spiritName} → 角色「${charName}」目录无条目`);
      else if (!cbt3Names.has(norm(charName))) missing.push(`${spiritName} → 角色「${charName}」无详情记录`);
    }
  }
  if (missing.length) {
    finding('P1', '引用完整性', '灵子推荐携带角色跳转目标缺失', `${missing.length} 条`, missing.slice(0, 20));
  }
}

// A4 建筑可制品跳转目标检查（与 catalog-detail.vue goProduct 修复后逻辑同口径：
// 建筑类 itemId 为旧 BWIKI hash id，运行时按产物名称回查新目录，未命中回列表页；
// 其余类型按 itemId 直查目标目录）
{
  const routes = { item: 'item', material: 'material', food: 'food', equipment: 'equipment', spirit: 'spirit', building: 'building' };
  const catalogById = {};
  for (const [type, section] of Object.entries(catalog)) {
    (section.items || []).forEach((item) => { catalogById[`${type}:${item.id}`] = item; });
  }
  const missing = [];
  let fallback = 0;
  for (const building of catalog.building.items || []) {
    for (const product of building.products || []) {
      if (!product.itemId) continue;
      const prefix = String(product.itemId).split('-')[0];
      const type = routes[prefix];
      if (!type) { missing.push(`${building.name} → ${product.name}（未知前缀 ${prefix}）`); continue; }
      if (type === 'building') {
        const byName = (catalog.building.items || []).find((entry) => entry.name === product.name);
        if (!byName) { fallback += 1; continue; } // 名称回查未命中 → 运行时回列表页（有兜底）
        continue;
      }
      if (!catalogById[`${type}:${product.itemId}`]) missing.push(`${building.name} → ${product.name}（${product.itemId} 目录无条目）`);
    }
  }
  if (fallback) {
    finding('P2', '引用完整性', `建筑可制品 ${fallback} 条名称回查未命中（运行时回退列表页，有兜底）`, '建议对齐产物命名');
  }
  if (missing.length) {
    finding('P1', '引用完整性', '建筑可制品跳转目标缺失', `${missing.length} 条`, missing.slice(0, 20));
  }
}

// A5 剧情读物 related 内链
{
  const broken = [];
  for (const type of ['tutorial', 'story']) {
    const collection = content.getContentCollection(type);
    for (const item of collection.items || []) {
      for (const rid of item.related || []) {
        if (!content.findContentItem(type, rid)) broken.push(`${type}/${item.id} → ${rid}`);
      }
    }
  }
  if (broken.length) {
    finding('P2', '引用完整性', '剧情/教程内链 related 目标缺失', `${broken.length} 条`, broken.slice(0, 20));
  }
}

// ---------- L1-B 字段完备率（卡片占位 / 详情空态风险） ----------
function completeness(name, items, checks) {
  for (const [label, fn] of Object.entries(checks)) {
    const missing = items.filter((item) => !fn(item));
    rate(`${name}·${label}`, items.length, missing.length, label,
      missing.slice(0, 8).map((item) => item.name || item.id));
  }
}
completeness('奇波', catalog.qibo.items, {
  图标: (i) => !!i.icon,
  描述: (i) => !!i.desc,
  元素: (i) => !!i.element && i.element !== 'unknown',
});
completeness('灵子', catalog.spirit.items, {
  图标: (i) => !!i.icon,
  描述: (i) => !!i.desc,
  星级: (i) => !!i.rarity,
});
completeness('物品', catalog.item.items, { 图标: (i) => !!i.icon, 描述: (i) => !!i.desc });
completeness('装备', catalog.equipment.items, { 图标: (i) => !!i.icon, 描述: (i) => !!i.desc });
completeness('料理', catalog.food.items, { 图标: (i) => !!i.icon, 描述: (i) => !!i.desc });
completeness('敌人', catalog.enemy.items, { 图标: (i) => !!i.icon, 摘要: (i) => !!i.summary });
completeness('角色', catalog.character.items, { 图标: (i) => !!i.icon, 描述: (i) => !!i.desc });
completeness('阅读物', catalog.book.items, { 摘要: (i) => !!i.summary });
completeness('建筑', catalog.building.items, { 描述: (i) => !!i.desc });

// 详情空态率：奇波无六维资质（r 缺失 → 详情六维区空态）、灵子无技能
{
  const noR = Object.entries(qiboCombat.pets || {}).filter(([, p]) => !p.r).length;
  rate('奇波·六维资质', Object.keys(qiboCombat.pets || {}).length, noR, 'r');
  if (noR) suggest('奇波详情六维资质空态', `${noR} 只无六维资质（promilia 新宠暂无该数据），详情页对应区显空态——可考虑隐藏空区或标注「公测资料整理中」`);
  const noSkill = Object.values(soulEssence.items || {}).filter((e) => !e.skill).length;
  if (noSkill) suggest('灵子技能空态', `${noSkill} 颗灵子无技能数据`);
}

// ---------- L1-C 目录一致性 ----------
{
  const dupCheck = (type, items) => {
    const seen = new Set();
    const dups = [];
    for (const item of items) {
      if (seen.has(item.id)) dups.push(item.id);
      seen.add(item.id);
    }
    if (dups.length) finding('P0', '一致性', `${type} 目录存在重复 id`, `${dups.length} 个`, dups.slice(0, 10));
  };
  for (const [type, section] of Object.entries(catalog)) dupCheck(type, section.items || []);
}
{
  // 灵子详情 ↔ 列表 双向对齐
  const soulNames = new Set(Object.values(soulEssence.items || {}).map((e) => norm(e.n)));
  const listNames = new Set(catalog.spirit.items.map((i) => norm(i.name)));
  const detailOnly = [...soulNames].filter((n) => !listNames.has(n));
  const listOnly = [...listNames].filter((n) => !soulNames.has(n));
  if (detailOnly.length) finding('P2', '一致性', '灵子详情有、列表目录无（列表不可达）', `${detailOnly.length} 条`, detailOnly.slice(0, 10));
  if (listOnly.length) finding('P2', '一致性', '灵子列表有、详情数据无（详情空态）', `${listOnly.length} 条`, listOnly.slice(0, 10));
}
{
  // 筛选项覆盖：数据里存在、筛选未提供的值（UI 优化）
  const kindsInData = [...new Set(catalog.qibo.items.map((i) => i.kind).filter(Boolean))];
  const kindsOffered = ['收藏型', '实用派', '图鉴收录', '实机补充', '特殊个体'];
  const missingKinds = kindsInData.filter((k) => !kindsOffered.includes(k));
  if (missingKinds.length) finding('P1', '筛选覆盖', '奇波 kind 值未进筛选面板', missingKinds.join('、'));
  const elementsInData = [...new Set(catalog.qibo.items.map((i) => i.element).filter(Boolean))];
  suggest('奇波元素筛选覆盖确认', `数据中元素值：${elementsInData.join('、')}（none/unknown 需确认筛选面板可达性）`);
}
{
  // seed LIMITS 余量（≥90% 预警）
  const counts = {
    items: (catalog.item.items || []).length,
    qibo: (catalog.qibo.items || []).length,
    achievement: (catalog.achievement.items || []).length,
    enemy: (catalog.enemy.items || []).length,
    building: (catalog.building.items || []).length,
    food: (catalog.food.items || []).length,
    equipment: (catalog.equipment.items || []).length,
    book: (catalog.book.items || []).length,
  };
  for (const [type, count] of Object.entries(counts)) {
    const limit = LIMITS[type];
    if (!limit) continue;
    const pct = Math.round((count / limit) * 100);
    if (pct >= 90) finding('P2', '容量', `${type} 目录 ${count}/${limit} 条（${pct}%，接近 seed 上限）`, '下次扩容需同步 LIMITS 并重新 seed 发布');
  }
}

// ---------- L1-D 静态 UI 资源 ----------
{
  const staticRefs = [
    'src/static/icons/rarity-star.png',
    ...Object.values({ flame: 'flame', wind: 'wind', earth: 'earth', grove: 'grove', frost: 'frost', flow: 'flow', bolt: 'bolt', astral: 'astral', dark: 'dark' })
      .map((key) => `src/static/element/${key}.png`),
  ];
  const missing = staticRefs.filter((rel) => !existsSync(join(projectRoot, rel)));
  if (missing.length) finding('P0', '静态资源', '代码引用的静态图标缺失', missing.join('、'));
}
{
  // pages.json 路由 ↔ 文件
  const pj = readJson('src/pages.json');
  const missing = [];
  for (const page of pj.pages) {
    const file = join(projectRoot, 'src', `${page.path}.vue`);
    if (!existsSync(file)) missing.push(page.path);
  }
  for (const sub of pj.subPackages || []) {
    for (const page of sub.pages) {
      const file = join(projectRoot, 'src', sub.root, `${page.path}.vue`);
      if (!existsSync(file)) missing.push(`${sub.root}/${page.path}`);
    }
  }
  if (missing.length) finding('P0', '路由', 'pages.json 路由无对应页面文件', missing.join('、'));
  // 导航标题一致性（UI 建议）
  const titles = {};
  for (const page of pj.pages) titles[page.style?.navigationBarTitleText || '(无)'] = (titles[page.style?.navigationBarTitleText || '(无)'] || 0) + 1;
  suggest('导航栏标题一致性', `当前标题分布：${JSON.stringify(titles)}——多数页面为「奇波小助手」，可评估是否按板块命名（如「灵子图鉴 · 奇波小助手」）提升层级感`);
}

// ---------- 输出报告 ----------
const levelOrder = { P0: 0, P1: 1, P2: 2 };
findings.sort((a, b) => levelOrder[a.level] - levelOrder[b.level]);

const lines = [`# 小程序数据体检报告（${today}）`, ''];
lines.push(`- 检查脚本：scripts/audit-data-quality.mjs（方案见 docs/小程序自检测试方案_2026-11-29.md）`);
lines.push(`- 发现：P0 ×${findings.filter((f) => f.level === 'P0').length} / P1 ×${findings.filter((f) => f.level === 'P1').length} / P2 ×${findings.filter((f) => f.level === 'P2').length}；UI 优化建议 ${suggestions.length} 条`);
lines.push('');
if (findings.length) {
  lines.push('## 数据问题');
  for (const f of findings) {
    lines.push('');
    lines.push(`### [${f.level}] ${f.domain} · ${f.title}`);
    lines.push('');
    lines.push(f.detail);
    if (f.items.length) {
      lines.push('');
      lines.push('```');
      lines.push(...f.items.slice(0, 10));
      if (f.items.length > 10) lines.push(`… 其余 ${f.items.length - 10} 条`);
      lines.push('```');
    }
  }
} else {
  lines.push('## 数据问题', '', '无 ✅');
}
lines.push('');
lines.push('## UI 优化建议');
lines.push('');
if (suggestions.length) {
  for (const s of suggestions) lines.push(`- **${s.title}**：${s.detail}`);
} else {
  lines.push('无');
}
lines.push('');
lines.push('## 板块完备率');
lines.push('');
lines.push('| 板块·检查项 | 总数 | 缺失 | 示例 |');
lines.push('|---|---:|---:|---|');
for (const [name, s] of Object.entries(stats)) {
  lines.push(`| ${name} | ${s.total} | ${s.missing} | ${(s.itemsSample || []).join('、') || '—'} |`);
}
lines.push('');

const reportDir = join(projectRoot, 'docs', '数据巡检');
mkdirSync(reportDir, { recursive: true });
const reportPath = join(reportDir, `体检报告-${today}.md`);
if (!QUIET) writeFileSync(reportPath, lines.join('\n'));
if (!QUIET) console.log(`报告：${reportPath}`);
console.log(`体检完成：P0 ${findings.filter((f) => f.level === 'P0').length} / P1 ${findings.filter((f) => f.level === 'P1').length} / P2 ${findings.filter((f) => f.level === 'P2').length}；建议 ${suggestions.length} 条`);
