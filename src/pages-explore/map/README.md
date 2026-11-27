# 地图数据（M1 数据管线产物）

来源：ap-map.csxylic.com 社区地图站 v0.3.0（分析见 `docs/地图功能_ap-map站点分析与实施计划_2026-11-24.md`）。
本目录全部文件由脚本生成，**不要手改**；站点数据更新后重跑即可同步。

## 文件

| 文件 | 内容 |
|---|---|
| `regions.js` | `MAP_REGIONS`（4 区域配置：瓦片尺寸/缩放/原点/旋转）、`MAP_CATS`（8 大分类）、`MAP_SUBMETA`（子类名称/颜色/默认可见，键 `"t-s"`） |
| `markers-<rid>.js` | 各区域点位索引档（字典编码，`rid` ∈ 100/101/200/701） |
| `decode.js` | 解码器：`expandRow / expandRows / countByCat`，schema 说明见文件头注释 |

静态资源在 `src/static/map/`（z2 底图 4 张 + `icons/` Boss 专属图标 54 个 + `sprites/` 子类精灵帧），
H5/dev 本地可用；微信端由 `scripts/prune-package-assets.mjs` 剥离出包，待云存储管线映射 `cloud://`。

## 常用命令

```bash
npm run map:build     # 重新生成（源存档默认 D:\qibo\ap-map-analysis）
npm run map:test      # 坐标锚点 + 解码回环验证（node scripts/test-map-coords.mjs）
```

## 与小程序数据的关联键

- `extra.enemyId` → `src/data/generated/enemy-cbt3.json` 的 `items[].no`（已验证 17/17 全命中）
- `extra.petId` → `src/data/qibo-index.js`（petId→图鉴编号→名称）→ `src/data/qibo.js`
- `extra.itemId` / 点位名 → `src/data/generated/catalogs.json`（名称匹配约 94.8%，剩余为设施点）

## 包体口径（微信端）

- `src/pages-explore/map/` 计入分包（pages-explore）：约 1.5MB，预算 2048KB 内
- `src/static/map/` 约 1.7MB：H5 打包含入；微信端剥离（云存储上传需另行确认白名单，见 AGENTS.md 上传规则）
