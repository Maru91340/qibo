// 公测新灵子补采（2026-11-28）：promilia.wiki 国服公测目录（azpr-content/2，dataVersion 3217420）
// 增量合并进 src/data/generated/soul-essence.json —— collect-cbt3-soulessence.mjs 的既有 75 条不动。
// 背景：此身为枪(10098)/桃芳春笺(10123) 为公测新增四星灵子，CBT3 站与 BWIKI 均未收录，
// CSXYLIC 也无对应图标文件 → 图标走 promilia 直链：H5 热链，微信端经 site-images.js 的
// promilia catalog-thumbs → 灵子 规则映射云存储 images/detail-assets/灵子/<同名>（本脚本同步落盘）。
// 注意：collect-cbt3-soulessence.mjs 全量重建时会丢失本脚本产物，重跑本脚本即可增量找回。
//
// 用法：
//   node scripts/collect-promilia-soulessence.mjs            # 核对 + 增量补采
//   node scripts/collect-promilia-soulessence.mjs --report   # 只报告差异，不写任何文件
import { gunzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_PATH = join(projectRoot, 'src/data/generated/soul-essence.json');
const IMG_DIR = join(projectRoot, 'assets/cloud-missing/promilia-spirit/灵子');
const WIKI = 'https://promilia.wiki';
const CATALOG_URL = `${WIKI}/content/v2/catalogs/soulessence.json.gz`;
const UA = 'Mozilla/5.0 (compatible; qbxzs-data/1.0; +local reference-use)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REPORT = process.argv.includes('--report');

// 职业 → CSXYLIC 职业图标路径（与既有条目同源，promilia 详情未提供职业图标文件）
const PROFESSION_ICONS = {
  猛攻: 'icons/soulessence/tex_common_icon_profession_01.png',
  爆发: 'icons/soulessence/tex_common_icon_profession_02.png',
  破坏: 'icons/soulessence/tex_common_icon_profession_03.png',
  增幅: 'icons/soulessence/tex_common_icon_profession_04.png',
  赋予: 'icons/soulessence/tex_common_icon_profession_05.png'
};
// promilia numeric.attributes id → 本仓 stats 键（比率属性如 攻击加成 id=1001 不入库：
// CBT3 采集口径同样不含比率四维，详情页四维表只渲染 hp/atk/def/brk）
const STAT_IDS = { 1: 'atk', 3: 'def', 5: 'hp' };

// R2-6 同款分级压缩（与 collect-cbt3-soulessence.mjs 一致；那边是可执行脚本不能 import）
function compressLevels(details) {
  if (!Array.isArray(details) || details.length < 2) return null;
  const tpl = String(details[0]).replace(/\d+(?:\.\d+)?/g, '{}');
  const nums = details.map((text) => {
    const wild = String(text).replace(/\d+(?:\.\d+)?/g, '{}');
    if (wild !== tpl) return null;
    return (String(text).match(/\d+(?:\.\d+)?/g) || []);
  });
  if (nums.some((list) => !list)) return null;
  return { tpl, nums };
}

async function fetchGzJson(url) {
  const response = await fetch(url, { headers: { 'user-agent': UA } });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8'));
}

async function fetchImage(url) {
  const response = await fetch(url, { headers: { 'user-agent': UA } });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

// promilia 技能图标是站内 webp（/media/hero-loadout/tex_icon_status_skill_entry_27.webp），
// 与 CSXYLIC 同名 PNG 为同一素材（灵子专属技能共用 entry_27，既有条目已在用）→ 取基名换回
// CSXYLIC 路径，两端解析复用既有链路（H5 热链 + 微信 cloud://灵子/）。
function csxylicSkillIcon(url) {
  const base = String(url || '').split('/').pop().replace(/\.webp$/i, '');
  return base ? `icons/soulessence/${base}.png` : '';
}

function mapDetail(catalogItem, detail) {
  const stars = Number((catalogItem.tags || []).find((t) => /星$/.test(t))?.replace(/星/, '')) || 0;
  const prof = catalogItem.category || '';
  const stats = {};
  for (const attr of detail.numeric?.attributes || []) {
    if (STAT_IDS[attr.id] && Array.isArray(attr.values) && attr.values.length) stats[STAT_IDS[attr.id]] = attr.values;
  }
  const raw = detail.skills?.[0];
  let skill = null;
  if (raw) {
    skill = {
      n: raw.title || '',
      ic: csxylicSkillIcon(raw.image?.url),
      ele: `[${prof}] 专属技能`
    };
    const packed = compressLevels((raw.levels || []).map((lv) => lv.description));
    if (packed) skill.lvls = packed;
    else if (raw.body) skill.d = raw.body;
  }
  const thumbUrl = catalogItem.image?.url ? WIKI + catalogItem.image.url : '';
  const entry = { src: 'promilia.wiki' };
  if (catalogItem.title) entry.n = catalogItem.title;
  if (stars) entry.stars = stars;
  if (prof) entry.prof = prof;
  if (PROFESSION_ICONS[prof]) entry.profIc = PROFESSION_ICONS[prof];
  if (catalogItem.summary) entry.desc = catalogItem.summary;
  if (thumbUrl) {
    // 图标与变体同源：promilia 仅一张 S 版立绘（详情图 alt 为 tex_icon_soulessences_*），
    // B 版待游戏实装后随 CBT3/BWIKI 更新补齐
    entry.vars = [{ ic: thumbUrl, lb: 'S 版' }];
    entry.icon = thumbUrl;
  }
  if (Object.keys(stats).length) entry.stats = stats;
  if (skill) entry.skill = skill;
  return { entry, thumbUrl };
}

// ---------- 主流程 ----------
const catalog = await fetchGzJson(CATALOG_URL);
const soul = JSON.parse(readFileSync(OUT_PATH, 'utf8'));
const missing = (catalog.items || []).filter((item) => !soul.items[item.id]);
console.log(`promilia 目录 ${catalog.count} 条，本仓 ${Object.keys(soul.items).length} 条，待补 ${missing.length} 条`);
if (!missing.length) { console.log('✓ 无新增，数据已齐。'); process.exit(0); }

const staged = [];
for (const item of missing) {
  await sleep(1000);
  const detail = await fetchGzJson(`${WIKI}/content/v2/details/soulessence/${item.id}.json.gz`);
  const { entry, thumbUrl } = mapDetail(item, detail);
  const flags = [entry.stats && '四维', entry.skill && '技能', entry.icon && '图标'].filter(Boolean).join(' ');
  console.log(`  [${item.id} ${entry.n}] ${flags || '⚠ 无数据'}`);
  if (!REPORT && thumbUrl && !existsSync(join(IMG_DIR, thumbUrl.split('/').pop()))) {
    mkdirSync(IMG_DIR, { recursive: true });
    writeFileSync(join(IMG_DIR, thumbUrl.split('/').pop()), await fetchImage(thumbUrl));
    staged.push(thumbUrl.split('/').pop());
  }
  soul.items[item.id] = entry;
}

if (REPORT) { console.log('--report：不写文件'); process.exit(0); }

soul.generatedAt = new Date().toISOString().slice(0, 10);
soul.source = 'https://ap-cbt3.csxylic.com + https://promilia.wiki（公测新条目增量补采）';
mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(soul));
console.log(`\n完成：合并 ${missing.length} 条 → ${OUT_PATH}`);
if (staged.length) console.log(`图标已落盘待传：assets/cloud-missing/promilia-spirit/灵子/（${staged.join('、')}）\n上传：node scripts/upload-cloud-assets.mjs 先 dry-run，确认后 --yes`);
else console.log('图标目录已齐，无新落盘。');
