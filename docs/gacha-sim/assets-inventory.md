# 抽卡模拟素材清单与资源方案

> 生成于 2026-11-26 02:25（阶段 A1）。数据源：`design/gacha-assets/`（213 个文件 / 70979 KB）。

## 一、结论

**全部走云开发存储，任何抽卡素材都不进主包。**

理由：

1. 主包当前 1865.6 KiB，预警线 1689.6 KiB、上限 2 MB —— 主包已超预警，塞不进任何封面级图片。
2. 微信小程序**单个分包/主包上限 2 MB**，总量 20 MB。素材原图 70 MB、压缩后仍约 6–8 MB，分包要拆 4–5 个才能装下，且每次改素材都要重新上传代码包。
3. 项目已有成熟的云存储通道（`scripts/upload-cloud-assets.mjs`，白名单 + dry-run + 机器级凭证），奇波/角色/灵子图片本来就在 `cloud://…/images/wiki/`，抽卡图放 `cloud://…/images/gacha/` 与现有架构一致。
4. 微信 `<image>` 直接支持 `cloud://` fileID，不需要先换临时 URL，页面代码只需一张映射表。

## 二、素材分类与处理口径

| 目录 | 文件数 | 原始体积 | 内容 | 目标宽度 | 压缩后（估） | 去向 |
|---|---|---|---|---|---|---|
| `slab/` | 24 | 21410 KB | 角色十连/单抽竖版立绘（750×1200 PNG） | 720 | ~1.4 MB | 云 `images/gacha/slab/` |
| `flip/` | 24 | 11562 KB | 翻牌背面/过程图 | 720 | ~1.0 MB | 云 `images/gacha/flip/` |
| `big/` | 27 | 14454 KB | 灵子大图（宽幅插画） | 720 | ~1.2 MB | 云 `images/gacha/big/` |
| `soul/` | 15 | 5275 KB | 灵子卡面/背景（限定池拼贴） | 640 | ~0.6 MB | 云 `images/gacha/soul/` |
| `summon/` | 3 | 2754 KB | 五星召唤立绘（centered） | 720 | ~0.2 MB | 云 `images/gacha/summon/` |
| `card/` | 99 | 1456 KB | 记录页/分享图卡面（WebP 240×300 / 220×220） | 原样 | 1.4 MB | 云 `images/gacha/card/` |
| 根目录 | 21 | 14066 KB | 卡池封面（5 张 1.3–1.9 MB PNG）、材料图标、元素图标、Qibo 签名等 | 封面 900 / 小图原样 | ~0.8 MB | 云 `images/gacha/` |
| **合计** | **213** | **70979 KB** | | | **~6.6 MB** | |

转换工具：`scripts/build-gacha-web.mjs`（ffmpeg → libwebp，quality 82，增量、跳过未变更文件），产物落 `assets/gacha-web/`（保持相对路径），再由 `scripts/upload-cloud-assets.mjs` 白名单上传。

## 三、设计稿引用点（`design/gacha-flow.html`，63 处）

| 引用 | 次数 | 用途 |
|---|---|---|
| `gacha-assets/card/char-<id>.webp` / `soul-<key>.webp` | 动态生成，覆盖 19 角色 + 75 灵子 | 记录页卡面、分享图卡面 |
| `gacha-assets/slab/*` | 十连/单抽立绘 | 结果页大卡 |
| `gacha-assets/flip/*` | 翻牌过程 | 单抽翻牌动画 |
| `gacha-assets/summon/*-centered.png` | 3 | 五星召唤立绘（米砂 107002 / 璐璐卡 108002 / 末音 109001） |
| `gacha-assets/big/*` | 14 | 灵子十连大图 |
| `gacha-assets/soul/*` | 15 | 限定灵子池拼贴卡（7 张倾斜叠放）与背景 |
| `gacha-assets/*-cover.png` | 5 | 五个卡池封面 |
| `gacha-assets/material-limited.png` / `material-standard.png` | 4 | 抽卡按钮材料图标（金 / 蓝） |
| `gacha-assets/element-*.png`、`attack-mastery.png` | 8 | 元素 / 定位图标（需求 3 复用） |
| `gacha-assets/tushan-xiaoyu-*.png` | 7 | 限定角色池封面/立绘 |

## 四、映射与降级

- 小程序端映射表：`src/data/gacha/assets.js`（脚本生成，key = `gacha-assets` 下的相对路径，value = `cloud://<env>.<bucket>/images/gacha/<相对路径>`）。
- 云基址常量：`src/config/cloud.js` 的 `CLOUD_GACHA_BASE`（与 `CLOUD_STORAGE_BASE` 同桶，不重复抄桶名）。
- **上传失败降级**：失败文件写入 `docs/gacha-sim/assets-fallback.md`，页面侧 `assetUrl()` 在映射缺失时回退 `assets/gacha-web/<相对路径>` 本地副本；本地副本按 ≤2 MB 分包拆分，只放失败那几张。
- 音源（6 段 CC0）：源文件不在本机（`assets/gacha-audio/` 已确认无音频文件），小程序阶段**默认静音**，只保留开关与占位映射，登记到待确认清单 #6。

## 五、待办

- [x] 压缩脚本 `scripts/build-gacha-web.mjs`
- [x] 执行压缩：213 个文件、70979 KB → **9820 KB（14%）**，失败 0
- [x] 白名单 + dry-run 清单（`--only gacha`：213 张 / 9820 KB）
- [x] 上传云存储：**成功 213 / 失败 0**，fileID 前缀 `cloud://<env>.<bucket>/images/gacha/`
- [x] 生成映射表 `src/data/gacha/assets.js`（213 个 key）
- [ ] 页面接入与真机验证（阶段 B）

## 六、上传记录（2026-11-26 02:26）

```
node scripts/build-gacha-web.mjs                    → 213 转 0 失败，70979 KB → 9820 KB
node scripts/upload-cloud-assets.mjs --only gacha   → dry-run 213 张 / 9820 KB
node scripts/upload-cloud-assets.mjs --only gacha --yes
  ✔ 上传完成：成功 213 / 失败 0
```

无失败项，因此**不需要本地降级目录**；`assetUrl` 仍保留「映射缺失 → 返回空串 → 首字色块占位」的兜底路径，用于后续新增素材时的过渡。

