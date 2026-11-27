// 奇波变体采集（2026-11-24）：异色 / 闪光 / 星彩 结构化标志 + 异色图槽位。
//
// 数据源（BWIKI，站点限速走 EdgeOne，请求间必须留间隔）：
//   1. 奇波一览 https://wiki.biligame.com/ap/奇波一览 —— 每行 data-param5(异色 有/无) /
//      data-param6(星彩 是/否) / data-param7(闪光 有/无)，行内 alt="Tex icon pet <code>.png"
//      即 CBT3 编码；204 行覆盖列表骨架全部条目。
//   2. 各页面 SMW |异色=1（collect-bwiki.mjs 已抓进 catalogs.json fields「异色=有」）——
//      一览未收录的新奇波（伊欧利安/托纳缇欧/赛可洛）以 SMW 兜底；闪光无独立参数，
//      除一览明确「无」的 14 个星彩个体外全站皆有，SMW 兜底条目按有闪光处理（见 summary）。
//
// 产物：
//   src/data/generated/qibo-variants.json         flags + 图片槽位 manifest（本脚本与
//                                                 sync-site-data.mjs 的合并增量源）
//   src/data/generated/qibo-variants-cache.json   一览页 API 原始缓存（--offline 复用）
//   src/data/generated/catalogs.json              qiboWiki 条目原地补 altColor/shiny/starColor
//   IMAGE_LIB 奇波/Tex_icon_pet_ys<code>.png      缺图时下载或从 sprite 裁第一帧兜底
//
// 图片链路：本地原图库 D:/qibo/images/wiki.biligame.com 已含绝大部分 ys/_s1 素材；
// 槽位经 sync-site-data（或本脚本直补）进入 image-map.json / _image-jobs.json，
// build-site-images.mjs 转 WebP 落 /static/wiki/奇波/，--stage 拷贝至 assets/qibo-variants/
// 供 upload-cloud-assets.mjs 白名单上传 images/wiki/奇波/。
//
// 用法：
//   node scripts/collect-qibo-variants.mjs              抓取+落 flags+manifest（含必要下载）
//   node scripts/collect-qibo-variants.mjs --offline    只用缓存与本地原图库，不联网
//   node scripts/collect-qibo-variants.mjs --map        把 manifest 槽位并入既有 image-map/_image-jobs
//   node scripts/collect-qibo-variants.mjs --stage      把已生成的 WebP 拷入 assets/qibo-variants/
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import https from 'node:https';

const execFileAsync = promisify(execFile);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://wiki.biligame.com/ap/api.php';
const UA = 'Mozilla/5.0 (compatible; qbxzs-data/1.0; +local)';
const LIST_PAGE = '奇波一览';
const CATALOGS_FILE = join(projectRoot, 'src/data/generated/catalogs.json');
const IMAGE_MAP_FILE = join(projectRoot, 'src/data/site/image-map.json');
const JOBS_FILE = join(projectRoot, 'src/data/site/_image-jobs.json');
const MANIFEST_FILE = join(projectRoot, 'src/data/generated/qibo-variants.json');
const CACHE_FILE = join(projectRoot, 'src/data/generated/qibo-variants-cache.json');
const STAGE_DIR = join(projectRoot, 'assets/qibo-variants');
// 与 sync-site-data.mjs / build-site-images.mjs 同源：本地 wiki 原图库 + 工程 WebP 根
const IMAGE_LIB = 'D:/qibo/images/wiki.biligame.com';
const ASSETS_ROOT = 'src/static/wiki/';
const CATEGORY = '奇波';
const SHINE_FILES = [
  { role: 'frame', file: 'Tex_pet_card_shining.png', width: 312 },
  { role: 'glow1', file: 'Tex_pet_card_shining_glow1.png', width: 149 },
  { role: 'glow2', file: 'Tex_pet_card_shining_glow2.png', width: 93 },
  { role: 'glow3', file: 'Tex_pet_card_shining_glow3.png', width: 74 }
];
const OFFLINE = process.argv.includes('--offline');
const WANT_MAP = process.argv.includes('--map');
const WANT_STAGE = process.argv.includes('--stage');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EDGEONE_DELAY_MS = 3000;

// ---------------------------------------------------------------- wiki 请求

function httpGet(url, { timeout = 30000 } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const request = https.get(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN' } }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolvePromise({ status: response.statusCode, body: Buffer.concat(chunks) }));
    });
    request.on('error', rejectPromise);
    request.setTimeout(timeout, () => {
      request.destroy(new Error(`timeout after ${timeout}ms`));
    });
  });
}

async function apiJson(url, label) {
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const { status, body } = await httpGet(url);
      const text = body.toString('utf8');
      if (status !== 200) throw new Error(`HTTP ${status}`);
      if (text.includes('EdgeOne') || text.includes('statusCode')) throw new Error('EdgeOne 拦截页');
      return JSON.parse(text);
    } catch (error) {
      lastError = error.message;
      console.warn(`  ↻ ${label} 第 ${attempt} 次失败：${lastError}`);
      if (attempt < 3) await sleep(30000 * attempt);
    }
  }
  throw new Error(`${label} 连续失败：${lastError}`);
}

async function fetchListHtml() {
  if (!OFFLINE) {
    const url = `${API}?action=parse&page=${encodeURIComponent(LIST_PAGE)}&prop=text&format=json&formatversion=2`;
    const parsed = await apiJson(url, '奇波一览');
    writeFileSync(CACHE_FILE, JSON.stringify(parsed));
    await sleep(EDGEONE_DELAY_MS);
    return parsed;
  }
  if (!existsSync(CACHE_FILE)) throw new Error('--offline 但缓存不存在，先联网跑一次');
  return JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
}

// 原图直链（patchwiki 哈希路径无法从文件名构造）：imageinfo 批量查询，50 个标题/次
async function fetchOriginUrls(titles) {
  const found = {};
  for (let start = 0; start < titles.length; start += 50) {
    if (OFFLINE) break;
    const chunk = titles.slice(start, start + 50);
    const url = `${API}?action=query&titles=${chunk.map((t) => encodeURIComponent(`File:${t}`)).join('|')}&prop=imageinfo&iiprop=url%7Csize&format=json&formatversion=2`;
    const response = await apiJson(url, `imageinfo ${start + 1}-${start + chunk.length}`);
    for (const page of response.query?.pages || []) {
      const info = page.imageinfo && page.imageinfo[0];
      if (info) found[String(page.title).replace(/^文件:/, '')] = { url: info.url, width: info.width, height: info.height };
    }
    await sleep(EDGEONE_DELAY_MS);
  }
  return found;
}

async function downloadTo(url, dest) {
  const { status, body } = await httpGet(url, { timeout: 60000 });
  if (status !== 200) throw new Error(`HTTP ${status}`);
  writeFileSync(dest, body);
}

// ---------------------------------------------------------------- 解析

function decodeHtml(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

function parseListRows(html) {
  const blocks = html.split('<div class="divsort ap-kibo-child"').slice(1);
  const rows = [];
  for (const block of blocks) {
    const get = (key) => (block.match(new RegExp(`data-${key}="([^"]*)"`)) || [])[1] || '';
    const no = (block.match(/class="kibo-number">([^<]*)</) || [])[1] || '';
    const name = decodeHtml((block.match(/class="kibo-name">([^<]*)</) || [])[1] || '');
    const href = decodeHtml((block.match(/href="([^"]*)"><\/a>/) || [])[1] || '');
    const code = (block.match(/alt="Tex icon pet (\d+)\.png"/) || [])[1] || '';
    rows.push({
      no,
      suffix: no.endsWith('A') ? 'A' : '',
      name,
      pageName: decodeURIComponent(href).replace(/^\/ap\//, ''),
      code,
      altColor: get('param5') === '有',
      starColor: get('param6') === '是',
      shiny: get('param7') === '有'
    });
  }
  return rows;
}

// ---------------------------------------------------------------- 本地图库工具

function pngSize(buffer) {
  if (buffer.length >= 24 && buffer.readUInt32BE(0) === 0x89504e47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  return null;
}

function libRecord(relPath) {
  const abs = join(IMAGE_LIB, relPath);
  if (!existsSync(abs)) return null;
  const buffer = readFileSync(abs);
  const size = pngSize(buffer);
  return {
    sourceFile: relPath,
    bytes: buffer.length,
    width: size ? size.width : 0,
    height: size ? size.height : 0
  };
}

function libFiles() {
  return new Set(readdirSync(join(IMAGE_LIB, CATEGORY)));
}

// 缺 ys 静态图标时的兜底：从 8 帧 sprite（768×96）裁第一帧 96×96
async function cropSpriteIcon(code) {
  const spriteRel = `${CATEGORY}/Tex_icon_pet_ys${code}_sprite.png`;
  const destRel = `${CATEGORY}/Tex_icon_pet_ys${code}.png`;
  const sprite = join(IMAGE_LIB, spriteRel);
  const dest = join(IMAGE_LIB, destRel);
  if (!existsSync(sprite)) return null;
  await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', '-i', sprite, '-vf', 'crop=96:96:0:0', dest], { timeout: 60000 });
  return existsSync(dest) ? destRel : null;
}

async function ensureYsIcon(code, files, origin) {
  const rel = `${CATEGORY}/Tex_icon_pet_ys${code}.png`;
  if (files.has(`Tex_icon_pet_ys${code}.png`)) return { rel, source: 'library' };
  const fileName = `Tex_icon_pet_ys${code}.png`;
  if (!OFFLINE && origin[fileName] && origin[fileName].url) {
    try {
      await downloadTo(origin[fileName].url, join(IMAGE_LIB, rel));
      await sleep(EDGEONE_DELAY_MS);
      console.log(`  ✔ ${code} ys 图标已从 wiki 下载`);
      return { rel, source: 'wiki-download' };
    } catch (error) {
      console.warn(`  ↻ ${code} ys 图标下载失败：${error.message}`);
    }
  }
  const sprite = libRecord(`${CATEGORY}/Tex_icon_pet_ys${code}_sprite.png`);
  if (!sprite) return null;
  if (OFFLINE) {
    console.warn(`  ⚠ ${code} 缺静态 ys 图标且 --offline，跳过（联网跑可下载或从 sprite 裁帧兜底）`);
    return null;
  }
  const cropped = await cropSpriteIcon(code);
  await sleep(1000);
  if (!cropped) return null;
  console.log(`  ✔ ${code} ys 图标缺失，已从 sprite 裁第一帧兜底`);
  return { rel: cropped, source: 'sprite-frame1' };
}

async function ensureCardS1(code, files, origin) {
  const fileName = `Tex_pet_kibo_card_kibo_${code}_s1.png`;
  if (files.has(fileName)) return `${CATEGORY}/${fileName}`;
  if (OFFLINE || !origin[fileName] || !origin[fileName].url) return null;
  const rel = `${CATEGORY}/${fileName}`;
  try {
    await downloadTo(origin[fileName].url, join(IMAGE_LIB, rel));
    await sleep(EDGEONE_DELAY_MS);
    console.log(`  ✔ ${code} _s1 卡图已从 wiki 下载`);
    return rel;
  } catch (error) {
    console.warn(`  ↻ ${code} _s1 卡图下载失败：${error.message}`);
    return null;
  }
}

// ---------------------------------------------------------------- 主流程

function imageSlot(role, relPath, variantWidth, origin, tag) {
  const base = libRecord(relPath);
  if (!base) return null;
  const stem = relPath.split('/').slice(1).join('/').replace(/\.[a-z0-9]+$/i, '');
  const fileName = relPath.split('/').pop();
  const info = origin[fileName] || {};
  return {
    role,
    sourceFile: relPath,
    asset: `${ASSETS_ROOT}${CATEGORY}/${stem}-${role}.webp`,
    variantWidth,
    width: base.width,
    height: base.height,
    bytes: base.bytes,
    category: CATEGORY,
    tag: tag || '奇波异色图标/卡面',
    originUrl: info.url || '',
    descriptionUrl: `https://wiki.biligame.com/ap/${encodeURIComponent(`文件:${fileName}`)}`
  };
}

function smwAltColorNames(catalogItems) {
  const names = new Set();
  for (const item of catalogItems) {
    const field = (item.fields || []).find((row) => row.label === '异色');
    if (field && field.value === '有') names.add(item.name);
  }
  return names;
}

async function buildManifest() {
  const parsed = await fetchListHtml();
  const html = parsed.parse && parsed.parse.text ? parsed.parse.text : '';
  if (!html) throw new Error('一览页 HTML 为空');
  const rows = parseListRows(html);
  if (rows.length < 180) throw new Error(`一览行数异常：${rows.length}（预期 204 左右）`);

  const map = JSON.parse(readFileSync(IMAGE_MAP_FILE, 'utf8'));
  const qiboMapRows = map.types.qiboWiki || [];
  const catalog = JSON.parse(readFileSync(CATALOGS_FILE, 'utf8'));
  const items = (catalog.types.qiboWiki || {}).items || [];
  const itemById = new Map(items.map((item) => [item.id, item]));

  // 行 → 条目 join，优先级（2026-11-24 修正）：
  //   1. 名称（页面标题 / 名称+（特殊））：站点页标题与条目名是项目自身的去重对齐键，
  //      且 catalogs 内名称唯一——image-map 里 11 个条目的 wikiId 历史上错共享为 500001
  //      （见 build-wiki-runtime.mjs QIBO_CBT3_CLOUD_PATCH_IDS），编码不可作首选。
  //   2. image-map wikiId：仅当该编码只对应一个条目时才可信。
  //   3. 条目 icon URL 内的编码：同样受 11 条错图标影响，只能兜底。
  const rowByCode = new Map();
  for (const row of rows) {
    if (row.code) rowByCode.set(row.code, row);
  }
  const codeCounts = new Map();
  for (const entry of qiboMapRows) {
    if (entry.wikiId) codeCounts.set(entry.wikiId, (codeCounts.get(entry.wikiId) || 0) + 1);
  }
  const uniqueIdByCode = new Map();
  for (const entry of qiboMapRows) {
    if (entry.wikiId && codeCounts.get(entry.wikiId) === 1 && !uniqueIdByCode.has(entry.wikiId)) {
      uniqueIdByCode.set(entry.wikiId, entry.id);
    }
  }
  const itemByName = new Map(items.map((item) => [item.name, item]));
  const codeOfItem = (item) => {
    const match = String(item.icon || '').match(/Tex_icon_pet_(\d+)\.png/);
    return match ? match[1] : '';
  };
  const joinRow = (row) => {
    // 只认页面标题与「名称+（特殊）」：裸名称兜底会让 A 后缀行（NO.xA）错误覆盖
    // 同名基础条目的 flags（如 NO.13A 把菜鸡改写成星彩），故不可回退到 row.name。
    const byName = itemByName.get(row.pageName) || itemByName.get(`${row.name}（特殊）`);
    if (byName) return byName.id;
    const byCode = row.code ? uniqueIdByCode.get(row.code) : '';
    if (byCode) return byCode;
    const byIcon = row.code ? items.find((item) => codeOfItem(item) === row.code) : null;
    return byIcon ? byIcon.id : '';
  };

  const flags = [];
  const patched = new Set();
  for (const row of rows) {
    const id = joinRow(row);
    flags.push({ id, code: row.code, no: row.no, name: row.pageName || row.name, altColor: row.altColor, shiny: row.shiny, starColor: row.starColor, flagSource: 'list-page' });
    const item = itemById.get(id);
    if (item) {
      item.altColor = row.altColor;
      item.shiny = row.shiny;
      item.starColor = row.starColor;
      patched.add(id);
    }
  }
  // SMW 兜底：页面标「异色=有」但一览未收录的新奇波。闪光无逐奇波文件可证，
  // 按全站 190/190（除星彩个体）皆有闪光的比例按 true 处理，starColor 无证据按 false。
  for (const item of items) {
    if (patched.has(item.id)) continue;
    if (smwAltColorNames([item]).has(item.name)) {
      item.altColor = true;
      item.shiny = true;
      item.starColor = false;
      patched.add(item.id);
      flags.push({ id: item.id, code: codeOfItem(item), no: '', name: item.name, altColor: true, shiny: true, starColor: false, flagSource: 'smw-fallback' });
    }
  }

  const writeBack = JSON.stringify(catalog);
  writeFileSync(CATALOGS_FILE, writeBack);

  // ---- 图片槽位：异色=有 且 本地图库可用的编码 ----
  const files = libFiles();
  const wantedTitles = [];
  for (const flag of flags) {
    if (flag.altColor && flag.code) {
      wantedTitles.push(`Tex_icon_pet_ys${flag.code}.png`, `Tex_pet_kibo_card_kibo_${flag.code}_s1.png`);
    }
  }
  for (const shine of SHINE_FILES) wantedTitles.push(shine.file);
  let origin = {};
  try {
    origin = await fetchOriginUrls(wantedTitles);
  } catch (error) {
    console.warn(`⚠ imageinfo 批量查询失败（直链留空，不影响本地图链路）：${error.message}`);
  }

  const images = {};
  let iconOk = 0;
  let cardOk = 0;
  const cardMissing = [];
  for (const flag of flags) {
    if (!flag.altColor || !flag.code || !flag.id) continue;
    const slot = {};
    const icon = await ensureYsIcon(flag.code, files, origin);
    if (icon) {
      slot.iconYs = imageSlot('iconYs', icon.rel, 200, origin, icon.source === 'sprite-frame1' ? '异色图标（sprite 裁帧兜底）' : undefined);
      if (slot.iconYs) iconOk += 1;
    }
    const cardRel = await ensureCardS1(flag.code, files, origin);
    if (cardRel) {
      slot.cardYs = imageSlot('cardYs', cardRel, 320, origin);
      if (slot.cardYs) cardOk += 1;
    } else {
      cardMissing.push(flag.code);
    }
    if (slot.iconYs || slot.cardYs) images[flag.id] = slot;
  }

  const shine = {};
  for (const shineFile of SHINE_FILES) {
    const rel = `${CATEGORY}/${shineFile.file}`;
    if (!files.has(shineFile.file)) {
      console.warn(`⚠ 公共光效缺失：${shineFile.file}`);
      continue;
    }
    shine[shineFile.role] = imageSlot(shineFile.role, rel, shineFile.width, origin, '奇波闪光公共光效');
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    source: 'BWIKI 奇波一览 data-param5/6/7 + 页面 SMW 异色（scripts/collect-qibo-variants.mjs）',
    summary: {
      rows: rows.length,
      flags: flags.length,
      patchedItems: patched.size,
      altColor: flags.filter((flag) => flag.altColor).length,
      shiny: flags.filter((flag) => flag.shiny).length,
      starColor: flags.filter((flag) => flag.starColor).length,
      smwFallback: flags.filter((flag) => flag.flagSource === 'smw-fallback').map((flag) => flag.name),
      iconYsSlots: iconOk,
      cardYsSlots: cardOk,
      cardYsMissing: cardMissing
    },
    flags,
    images,
    shine
  };
  writeFileSync(MANIFEST_FILE, JSON.stringify(manifest));
  return manifest;
}

// ---------------------------------------------------------------- 槽位合并（直补 image-map / 供 sync-site-data 复用）

// sync-site-data.mjs 全量重跑会重建 mapTypes，故导出此函数在同一位置增量并回，
// 保证 image-map.json / _image-jobs.json 不丢变体槽位。
export function applyVariantMap({ mapTypes, register, manifest }) {
  const rows = mapTypes.qiboWiki || (mapTypes.qiboWiki = []);
  const byId = new Map(rows.map((row) => [row.id, row]));
  let added = 0;
  for (const [itemId, slots] of Object.entries(manifest.images || {})) {
    const row = byId.get(itemId);
    if (!row) continue;
    row.images = row.images || {};
    for (const role of ['iconYs', 'cardYs']) {
      const rec = slots[role];
      if (rec && !row.images[role]) {
        row.images[role] = rec;
        if (register) register(rec);
        added += 1;
      }
    }
  }
  if (manifest.shine && Object.keys(manifest.shine).length) {
    mapTypes.shine = [{
      id: 'kibo-shine',
      name: '奇波闪光光效（公共）',
      siteTitle: '',
      wikiId: '',
      siteIconFile: '',
      missingReason: '',
      images: { ...manifest.shine }
    }];
    if (register) Object.values(manifest.shine).forEach((rec) => register(rec));
  }
  return added;
}

function mergeIntoImageMap(manifest) {
  const map = JSON.parse(readFileSync(IMAGE_MAP_FILE, 'utf8'));
  const jobs = JSON.parse(readFileSync(JOBS_FILE, 'utf8'));
  const jobByAsset = new Map(jobs.map((job) => [job.asset, job]));
  const register = (rec) => {
    if (rec && !jobByAsset.has(rec.asset)) {
      jobByAsset.set(rec.asset, { asset: rec.asset, sourceFile: rec.sourceFile, width: rec.variantWidth, category: rec.category, role: rec.role });
    }
  };
  const added = applyVariantMap({ mapTypes: map.types, register, manifest });
  const stats = map.stats || (map.stats = {});
  const shineRows = map.types.shine || [];
  stats.shine = { items: shineRows.length, withImage: shineRows.filter((row) => Object.keys(row.images || {}).length).length, missing: 0 };
  writeFileSync(IMAGE_MAP_FILE, JSON.stringify(map));
  writeFileSync(JOBS_FILE, JSON.stringify([...jobByAsset.values()], null, 2));
  console.log(`✔ image-map 并入变体槽位 ${added} 个 + shine 条目（jobs 共 ${jobByAsset.size}）`);
}

// ---------------------------------------------------------------- 转码产物拷贝上传暂存区

function stageAssets(manifest) {
  const slots = [];
  for (const images of Object.values(manifest.images || {})) slots.push(...Object.values(images));
  slots.push(...Object.values(manifest.shine || {}));
  let copied = 0;
  let missing = 0;
  for (const rec of slots) {
    const src = join(projectRoot, rec.asset);
    if (!existsSync(src)) {
      missing += 1;
      continue;
    }
    const dest = join(STAGE_DIR, CATEGORY, rec.asset.split('/').pop());
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
    copied += 1;
  }
  console.log(`✔ 暂存 assets/qibo-variants/${CATEGORY}/：${copied} 个 WebP${missing ? `（缺 ${missing} 个，先跑 build-site-images.mjs）` : ''}`);
}

// ---------------------------------------------------------------- 入口

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const manifest = await buildManifest();
  const s = manifest.summary;
  console.log(`✔ 一览 ${s.rows} 行 → flags ${s.flags} 条（补写 catalogs ${s.patchedItems} 条）`);
  console.log(`  异色 ${s.altColor} / 闪光 ${s.shiny} / 星彩 ${s.starColor}；SMW 兜底：${s.smwFallback.join('、') || '无'}`);
  console.log(`  槽位：iconYs ${s.iconYsSlots}，cardYs ${s.cardYsSlots}${s.cardYsMissing.length ? `，cardYs 缺 ${s.cardYsMissing.join('、')}` : ''}`);
  if (WANT_MAP) mergeIntoImageMap(manifest);
  if (WANT_STAGE) stageAssets(manifest);
}
