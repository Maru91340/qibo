import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import uni from '@dcloudio/vite-plugin-uni';

// P1-0 主包瘦身（2026-11-04）：构建小程序/H5 时把全量图鉴 JSON 替换为离线回退子集
// （catalogs-bundled.json：无远程 icon URL / 精简字段 / item 400 条，由 collect 脚本生成）。
// 云端种子导出（seed:export）走 esbuild 不经过 vite，仍携带全量，通过 getCatalog 下发。

// 生成 gzip+base64 内联模块（运行时用 pako inflate 解出 JSON）。
function compressedJsonString(raw) {
  const compressed = gzipSync(Buffer.from(raw, 'utf8'), { level: 9 }).toString('base64');
  return `import { inflate } from 'pako/lib/inflate.js';
    const encoded = ${JSON.stringify(compressed)};
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const bytes = new Uint8Array(encoded.length / 4 * 3 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0));
    for (let i = 0, out = 0; i < encoded.length; i += 4) {
      const bits = (alphabet.indexOf(encoded[i]) << 18) | (alphabet.indexOf(encoded[i + 1]) << 12) | ((alphabet.indexOf(encoded[i + 2]) & 63) << 6) | (alphabet.indexOf(encoded[i + 3]) & 63);
      if (out < bytes.length) bytes[out++] = bits >> 16;
      if (out < bytes.length) bytes[out++] = bits >> 8;
      if (out < bytes.length) bytes[out++] = bits;
    }
    export default JSON.parse(inflate(bytes, { to: 'string' }));`;
}

function compressedJsonModule(filePath) {
  return compressedJsonString(readFileSync(filePath, 'utf8'));
}

function slimCatalogPlugin() {
  return {
    name: 'qbxzs-slim-catalogs',
    enforce: 'pre',
    // 构建时将内置资料指向压缩模块。
    resolveId(source, importer) {
      if (source === './generated/catalogs.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        const slimPath = join(dirname(importer), 'generated', 'catalogs-bundled.json');
        if (existsSync(slimPath)) return '\0qbxzs-compressed-catalog';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-catalog') return null;
      const slimPath = join(process.cwd(), 'src', 'data', 'generated', 'catalogs-bundled.json');
      this.addWatchFile(slimPath);
      return compressedJsonModule(slimPath);
    }
  };
}

// 奇波战斗数据（collect-cbt3-pets.mjs 产物）体积较大，仅 pkg-qibo 分包详情页引用；
// 构建时同样 gzip 内联，跟随分包下发，不占主包体积。
function combatDataPlugin() {
  return {
    name: 'qbxzs-combat-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === '../data/generated/qibo-combat.json' && importer && /[\\/]pkg-qibo[\\/]combat\.js$/.test(importer)) {
        return '\0qbxzs-compressed-combat';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-combat') return null;
      const combatPath = join(process.cwd(), 'src', 'data', 'generated', 'qibo-combat.json');
      this.addWatchFile(combatPath);
      return compressedJsonModule(combatPath);
    }
  };
}

// 灵子数据（collect-cbt3-soulessence.mjs 产物）：主包详情页引用，gzip 内联控制体积。
function soulDataPlugin() {
  return {
    name: 'qbxzs-soul-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/soul-essence.json' && importer && /[\\/]data[\\/]soul-essence\.js$/.test(importer)) {
        return '\0qbxzs-compressed-soul';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-soul') return null;
      const soulPath = join(process.cwd(), 'src', 'data', 'generated', 'soul-essence.json');
      this.addWatchFile(soulPath);
      return compressedJsonModule(soulPath);
    }
  };
}

// 站点2 字段补齐数据（2026-11-17 采集产物）：仅 catalog.js 引用；原文内联曾使主包
// data/catalog.js 达 1749 KiB 触发包体检查失败，与其他大 JSON 一致走 gzip 内联。
// 2026-11-30 MP 再瘦身：该 gzip 块 base64 长达 298KB，是主包最大冗余项；云端 seed 的
// qibo/character 已是补齐后的最终形态（含 desc/element/weapon 等），不再依赖这段原始补齐数据。
// MP 端换空模块（applyStation2Overlay 遇空数组原样返回 payload，逻辑安全），省约 298KB；
// H5 无包体限制仍保留 gzip 原文供离线回退。
function station2DataPlugin() {
  const EMPTY = `export default { source: '', qibo: [], character: [] };\n`;
  return {
    name: 'qbxzs-station2-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/station2-qibo-character.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return process.env.UNI_PLATFORM === 'mp-weixin' ? '\0qbxzs-empty-station2' : '\0qbxzs-compressed-station2';
      }
      return null;
    },
    load(id) {
      if (id === '\0qbxzs-empty-station2') return EMPTY;
      if (id !== '\0qbxzs-compressed-station2') return null;
      const station2Path = join(process.cwd(), 'src', 'data', 'generated', 'station2-qibo-character.json');
      this.addWatchFile(station2Path);
      return compressedJsonModule(station2Path);
    }
  };
}

// 装备富数据（collect-bwiki-equipment.py 产物，143 条套装/词条/品质点）：仅 catalog.js 引用，gzip 内联。
function equipmentBwikiDataPlugin() {
  return {
    name: 'qbxzs-equipment-bwiki',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/equipment-bwiki.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return 'qbxzs-virtual-equipment-bwiki';
      }
      return null;
    },
    load(id) {
      if (id !== 'qbxzs-virtual-equipment-bwiki') return null;
      const wikiPath = join(process.cwd(), 'src', 'data', 'generated', 'equipment-bwiki.json');
      this.addWatchFile(wikiPath);
      return compressedJsonModule(wikiPath);
    }
  };
}

// 敌人图鉴数据（collect-cbt3-enemy.py 产物，321 条含描述/掉落/筛选字段）：仅 catalog.js 引用；
// 原文 404 KB 直转会再次触发主包硬上限，与其他大 JSON 一致走 gzip 内联。
// 成就图鉴数据（collect-cbt3-achievement.py 产物，355 条含描述/点数/分类）：仅 catalog.js 引用，gzip 内联。
function achievementDataPlugin() {
  return {
    name: 'qbxzs-achievement-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/achievement-cbt3.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return 'qbxzs-compressed-achievement';
      }
      return null;
    },
    load(id) {
      if (id !== 'qbxzs-compressed-achievement') return null;
      const achPath = join(process.cwd(), 'src', 'data', 'generated', 'achievement-cbt3.json');
      this.addWatchFile(achPath);
      return compressedJsonModule(achPath);
    }
  };
}

// promilia 公测补齐 supplement（2026-11-29 P0-P3）：裸 JSON 直转曾使主包 2147.7 KiB 超
// 微信 2048 KiB 硬限。MP 构建时 p1（装备/物品/料理 330 条）、p3（阅读物/游戏教程 123 条）
// 与 egg（孵化查询 94 条，2026-11-30）三个大段替换为空模块——增量走云端 getCatalog 下发
// （与 catalogs-bundled item 400 条子集同一「离线子集 + 云端全量」取舍）；qibo 段 12 条
// 新宠小体积保留原文。H5 无包体限制，保留全量数据。
function promiliaSupplementSwapPlugin() {
  const SOURCES = new Set([
    './generated/promilia-p1-supplement.js',
    './generated/promilia-p3-supplement.js',
    './generated/promilia-egg-data.js'
  ]);
  const EMPTY = {
    p1: `export const promiliaP1Supplement = { notice: 'MP 主包瘦身：promilia 增量走云端 getCatalog 下发，离线回退不含', equipment: { notice: '', items: [] }, item: { notice: '', items: [] }, food: { notice: '', items: [] } };\n`,
    p3: `export const promiliaP3Supplement = { notice: 'MP 主包瘦身：promilia 增量走云端 getCatalog 下发，离线回退不含', book: { notice: '', items: [] }, guide: { notice: '', items: [] } };\n`,
    egg: `export const promiliaEggData = { notice: 'MP 主包瘦身：孵化数据走云端 getCatalog 下发，离线回退不含', version: '', items: [] };\n`
  };
  return {
    name: 'qbxzs-promilia-supplement-swap',
    enforce: 'pre',
    resolveId(source, importer) {
      if (process.env.UNI_PLATFORM !== 'mp-weixin') return null;
      if (!SOURCES.has(source) || !importer || !/[\\/]data[\\/](catalog|content)\.js$/.test(importer)) return null;
      if (source.includes('p1-supplement')) return '\0qbxzs-empty-p1';
      if (source.includes('p3-supplement')) return '\0qbxzs-empty-p3';
      return '\0qbxzs-empty-egg';
    },
    load(id) {
      if (id === '\0qbxzs-empty-p1') return EMPTY.p1;
      if (id === '\0qbxzs-empty-p3') return EMPTY.p3;
      if (id === '\0qbxzs-empty-egg') return EMPTY.egg;
      return null;
    }
  };
}

function enemyDataPlugin() {
  return {
    name: 'qbxzs-enemy-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/enemy-cbt3.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return '\0qbxzs-compressed-enemy';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-enemy') return null;
      const enemyPath = join(process.cwd(), 'src', 'data', 'generated', 'enemy-cbt3.json');
      this.addWatchFile(enemyPath);
      return compressedJsonModule(enemyPath);
    }
  };
}

// 副本图鉴数据（collect-cbt3-dungeon.py 产物，170 条含敌人阵容/奖励/筛选字段）：仅 catalog.js 引用；
// 原文 547 KB 直转会显著抬升主包，与敌人数据一致走 gzip 内联。
function dungeonDataPlugin() {
  return {
    name: 'qbxzs-dungeon-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/dungeon-cbt3.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return '\0qbxzs-compressed-dungeon';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-dungeon') return null;
      const dungeonPath = join(process.cwd(), 'src', 'data', 'generated', 'dungeon-cbt3.json');
      this.addWatchFile(dungeonPath);
      return compressedJsonModule(dungeonPath);
    }
  };
}

// 家园建筑图鉴数据（collect-cbt3-building.py 产物，46 条含等级信息/可制品 406 条）：
// 仅 catalog.js 引用；原文 135 KB 直转会抬升主包（硬上限余量小），与副本数据一致走 gzip 内联。
function buildingDataPlugin() {
  return {
    name: 'qbxzs-building-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/building-cbt3.json' && importer && /[\\/]data[\\/]catalog\.js$/.test(importer)) {
        return '\0qbxzs-compressed-building';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-building') return null;
      const buildingPath = join(process.cwd(), 'src', 'data', 'generated', 'building-cbt3.json');
      this.addWatchFile(buildingPath);
      return compressedJsonModule(buildingPath);
    }
  };
}

// content.js 只消费 catalogs.json 的 guideWiki（22 条一图流），构建时仅压缩该子集内联，
// 避免原文 JSON（~50KB）进入主包（2026-11-24 主包瘦身）。
function contentGuideDataPlugin() {
  return {
    name: 'qbxzs-content-guide-data',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/catalogs.json' && importer && /[\\/]data[\\/]content\.js$/.test(importer)) {
        return '\0qbxzs-compressed-content-guide';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-compressed-content-guide') return null;
      const fullPath = join(process.cwd(), 'src', 'data', 'generated', 'catalogs.json');
      this.addWatchFile(fullPath);
      const full = JSON.parse(readFileSync(fullPath, 'utf8'));
      const guide = (full.types || {}).guideWiki || { items: [] };
      return compressedJsonString(JSON.stringify({ types: { guideWiki: guide } }));
    }
  };
}

// H5 dev/preview：uni 静态中间件对含中文目录的 /static 路径会 SPA fallback（返回 text/html），
// 本地图库（src/static/wiki/<中文分类>/…）全部无法显示；这里前置拦截该前缀，
// 手动解码读盘并按扩展名回 content-type。微信端图库被剥离，不受影响。
const WIKI_MIME = {
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', svg: 'image/svg+xml'
};

function wikiStaticMiddleware() {
  return function wikiStaticHandler(req, res, next) {
    if (!req.url || !req.url.startsWith('/static/wiki/')) return next();
    let pathname;
    try {
      pathname = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      return next();
    }
    const wikiRoot = join(process.cwd(), 'src', 'static', 'wiki');
    const filePath = join(wikiRoot, pathname.replace(/^\/static\/wiki\//, ''));
    if (!filePath.startsWith(wikiRoot)) return next();
    try {
      const data = readFileSync(filePath);
      const ext = filePath.slice(filePath.lastIndexOf('.') + 1).toLowerCase();
      res.writeHead(200, {
        'Content-Type': WIKI_MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(data);
    } catch {
      next();
    }
  };
}

function wikiStaticDevPlugin() {
  return {
    name: 'qbxzs-wiki-static-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(wikiStaticMiddleware());
    }
  };
}

// H5 dev/preview：分包里的 static（pkg-gacha/static 的场景图、BGM、音效）在小程序里走
// /pkg-xxx/static/…，H5 没有分包概念，该 URL 会被 SPA fallback 成 index.html，
// 预览时表现为「图不显示、音乐不出声」。这里把它映射回 src/pkg-xxx/static/… 读盘。
const PKG_MIME = {
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', m4a: 'audio/mp4',
  wav: 'audio/wav', ogg: 'audio/ogg'
};

function subpackageStaticMiddleware() {
  return function subpackageStaticHandler(req, res, next) {
    if (!req.url) return next();
    const matched = /^\/(pkg-[a-z0-9-]+)\/static\/(.+)$/.exec(req.url.split('?')[0]);
    if (!matched) return next();
    let relative;
    try {
      relative = decodeURIComponent(matched[2]);
    } catch {
      return next();
    }
    const root = join(process.cwd(), 'src', matched[1], 'static');
    const filePath = join(root, relative);
    if (!filePath.startsWith(root)) return next();
    try {
      const data = readFileSync(filePath);
      const ext = filePath.slice(filePath.lastIndexOf('.') + 1).toLowerCase();
      res.writeHead(200, {
        'Content-Type': PKG_MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(data);
    } catch {
      next();
    }
  };
}

function subpackageStaticPlugin() {
  return {
    name: 'qbxzs-subpackage-static',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(subpackageStaticMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(subpackageStaticMiddleware());
    }
  };
}

function wikiStaticPreviewPlugin() {
  return {
    name: 'qbxzs-wiki-static-preview',
    apply: 'serve',
    configurePreviewServer(server) {
      server.middlewares.use(wikiStaticMiddleware());
    }
  };
}

// 本地原图索引（wiki-runtime.json，由 scripts/build-wiki-runtime.mjs 从 image-map.json 生成）：
// H5/dev 与微信端都 gzip 内联全量索引（mp 端原图档走云存储 cloud://，见 site-images.js 的
// WIKI_PREFIX 条件编译；CLOUD_STORAGE_BASE 未配置时 mp 候选链自动回退热链）。
// 图库本体仍不入 mp 包（scripts/prune-package-assets.mjs 剥离 static/wiki）。
function wikiIndexPlugin() {
  return {
    name: 'qbxzs-wiki-index',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './generated/wiki-runtime.json' && importer && /[\\/]data[\\/]site-images\.js$/.test(importer)) {
        return '\0qbxzs-wiki-runtime';
      }
      return null;
    },
    load(id) {
      if (id !== '\0qbxzs-wiki-runtime') return null;
      const wikiPath = join(process.cwd(), 'src', 'data', 'generated', 'wiki-runtime.json');
      this.addWatchFile(wikiPath);
      return compressedJsonModule(wikiPath);
    }
  };
}

export default defineConfig({
  // dev 服务器忽略 design/ 目录（线框图/设计稿被编辑器等程序占用时 Windows watcher 抛
  // EBUSY 会直接崩掉 dev server，2026-11-25 两次崩溃均在 design/gacha-assets）。
  server: {
    watch: {
      ignored: ['**/design/**']
    }
  },
  plugins: [wikiStaticDevPlugin(), wikiStaticPreviewPlugin(), subpackageStaticPlugin(), slimCatalogPlugin(), contentGuideDataPlugin(), combatDataPlugin(), soulDataPlugin(), station2DataPlugin(), enemyDataPlugin(), dungeonDataPlugin(), buildingDataPlugin(), equipmentBwikiDataPlugin(), achievementDataPlugin(), promiliaSupplementSwapPlugin(), wikiIndexPlugin(), {
    name: 'qbxzs-character-details',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === '../data/generated/character-detail-cbt3.json' && importer && /[\\/]pkg-character[\\/]/.test(importer)) return '\0qbxzs-character-cbt3';
      if (source === '../data/generated/character-detail-bwiki.json' && importer && /[\\/]pkg-character[\\/]/.test(importer)) return '\0qbxzs-character-bwiki';
      return null;
    },
    load(id) {
      if (!['\0qbxzs-character-cbt3', '\0qbxzs-character-bwiki'].includes(id)) return null;
      const path = join(process.cwd(), 'src', 'data', 'generated', id.endsWith('cbt3') ? 'character-detail-cbt3.json' : 'character-detail-bwiki.json');
      this.addWatchFile(path);
      return compressedJsonModule(path);
    }
  }, uni()]
});
