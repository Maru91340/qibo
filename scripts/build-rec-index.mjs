// 从角色详情采集 JSON（CBT3 + BWIKI）预计算推荐配置反向索引：
//   灵子名 / 装备名 → 推荐该灵子/装备的角色名列表
// 产出 src/data/generated/character-recs-index.json（几 KB），供主包的
// src/utils/character-recs.js 引用（主包不能直接 import 4.9MB 的角色详情 JSON）。
// 提取规则与 pkg-character/detail.vue 的 parseRecommend 对齐：
//   灵子 = 推荐配置组内 tex_icon_soulessence[bs]_ 图标的 alt（非空）；
//   装备 = 「装备推荐」组内 tex_icon_equipment_ 图标的 alt（非空）。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const load = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));

const REC_TITLES = ['奇波搭配推荐', '灵子搭配推荐', '装备推荐'];

function extractRecNames(records) {
  const out = { spirit: new Set(), gear: new Set() };
  let group = null;
  for (const row of records || []) {
    if (row.type === 'heading') {
      group = REC_TITLES.includes(row.value) ? row.value : null;
      continue;
    }
    if (!group || row.type !== 'image') continue;
    const url = String(row.url || '');
    if (/status_star2|formationpetsell|soulessence_bg_|accessory_icon_bg/.test(url)) continue;
    if (!row.alt) continue;
    if (/tex_icon_soulessence[bs]_/.test(url)) out.spirit.add(String(row.alt).trim());
    else if (/tex_icon_equipment_/.test(url) && group === '装备推荐') out.gear.add(String(row.alt).trim());
  }
  return out;
}

const sources = [
  'src/data/generated/character-detail-cbt3.json',
  'src/data/generated/character-detail-bwiki.json'
];
const spirit = new Map();
const gear = new Map();
const add = (map, name, character) => {
  const key = String(name || '').replace(/\s/g, '');
  if (!key || !character) return;
  if (!map.has(key)) map.set(key, []);
  const list = map.get(key);
  if (!list.includes(character)) list.push(character);
};

let characterCount = 0;
for (const rel of sources) {
  const data = load(rel);
  for (const entry of data.characters || []) {
    if (!entry || !entry.name) continue;
    characterCount += 1;
    for (const page of Object.values(entry.pages || {})) {
      const names = extractRecNames(page && page.records);
      names.spirit.forEach((name) => add(spirit, name, entry.name));
      names.gear.forEach((name) => add(gear, name, entry.name));
    }
  }
}

const toObject = (map) => Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'zh')));
const payload = {
  generatedAt: new Date().toISOString(),
  source: sources.map((rel) => rel.split('/').pop()),
  characters: characterCount,
  spirit: toObject(spirit),
  gear: toObject(gear)
};
// 主包体积贴近 2MB 硬上限，索引必须压缩输出（不换行不缩进）
const OUT = 'src/data/generated/character-recs-index.json';
writeFileSync(path.join(ROOT, OUT), JSON.stringify(payload));
console.log(`[build-rec-index] ${characterCount} 角色已扫描；灵子 ${spirit.size} 名 / 装备 ${gear.size} 件 → ${OUT}`);
