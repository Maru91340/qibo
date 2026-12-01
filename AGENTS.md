# AGENTS.md — AI 协作须知

本文件供任何 AI 工具/模型（ZCode、Cursor、Codex、Claude Code 等）在本仓库发起新会话时自动读取。
改动云开发接入方式时必须同步更新本文件。

## 项目速览

- 「奇波陪你走」资料小程序（uni-app + Vue3，H5 + 微信小程序双端）：图鉴数据经 `scripts/` 下的采集脚本落到 `src/data/generated/`，页面只读生成物。
- 图片分层（`src/data/site-images.js`）：H5 端 BWIKI/CSXYLIC 热链；微信端走云开发存储 `cloud://` fileID，映射规则见同文件 `cloudDetailAsset` / `WIKI_PREFIX`。
- 采集脚本复用约定：下载图片一律复用 `scripts/download-remote-images.py` 的 `fetch()`（带重试与图片魔数校验），参考 `scripts/collect-spirit-detail.py`、`scripts/download-missing-images.py` 的 importlib 用法。

## 云开发（腾讯云 TCB）接入

- 环境 ID / 桶名 / 目录前缀的唯一事实源：`src/config/cloud.js`。不要把桶名抄进文档或脚本。
- 凭证：机器级环境变量 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`（Windows 用户级 `setx` 配置，CAM 子账号最小权限，只授云开发存储写+只读权限：写传素材、读拉 `ocr/` 用户截图核对）。凭证**只存在于机器环境变量**，仓库内不得出现任何密钥文件。

### 上传通道（唯一合法方式）

```bash
node scripts/upload-cloud-assets.mjs               # dry-run：列出待传清单，不做任何改动
node scripts/upload-cloud-assets.mjs --yes         # 实际上传
node scripts/upload-cloud-assets.mjs --only 灵子   # 只传指定云目录分类
```

白名单映射（`scripts/upload-cloud-assets.mjs` 内 `WHITELIST`，扩充需经用户确认并同步本文件）：

| 本地目录 | 云存储目录 |
|---|---|
| `assets/cloud-batch-detail/<分类>/` | `images/detail-assets/<分类>/` |
| `assets/cloud-missing/<批次>/<分类>/` | `images/detail-assets/<分类>/` |
| `assets/qibo-cbt3-patches/` | `images/qibo-cbt3/` |
| `assets/wiki-missing/` | `images/wiki/`（wiki 原图补传，2026-11-20） |
| `assets/qibo-variants/奇波/` | `images/wiki/奇波/`（奇波异色图 + 公共闪光光效，2026-11-24 确认） |
| `assets/cloud-missing/region-icons/资料图/` | `images/detail-assets/资料图/`（地区阵营徽记/官图，脚本独立规则限定分类=资料图，2026-11-24 确认） |
| `assets/home-banner/` | `images/home/`（首页顶部 banner，crop-home-banner.py 产出，2026-11-25 确认） |
| `assets/gacha-web/` | `images/gacha/`（抽卡模拟素材，`scripts/build-gacha-web.mjs` 由 `design/gacha-assets/` 压缩产出，2026-11-26 确认） |
| `assets/codes-guide/` | `images/codes-guide/`（兑换码页图文指引截图，`scripts/build-codes-guide.py` 由 `design/codes-guide-source/` 压缩产出，2026-11-29 微信审核要求） |
| `assets/cloud-missing/promilia-egg/奇波蛋/` | `images/detail-assets/奇波蛋/`（孵化查询蛋缩略图，promilia catalog-thumbs 同类共用图标去重后 24 张，走 `assets/cloud-missing` 通用规则 + CATEGORY_DIRS 新增分类，2026-11-30 确认） |

### 上传安全规则（硬性，任何会话不得绕过）

1. **上传是外发操作**：先跑 dry-run 展示清单，向用户确认后再 `--yes` 执行。
2. 只允许白名单目录 → 固定云目录的映射；不得上传白名单外文件，不得另写绕过该脚本的上传代码。
3. 凭证红线：不得要求用户把密钥贴进对话；不得把密钥写入任何文件（含 `.env` 提交物）；不得在输出/日志中回显密钥。
4. 密钥一旦出现在聊天记录、截图、仓库文件中，立即提醒用户到腾讯云 CAM 控制台**轮换并吊销**旧密钥。
5. 上传后报告成功/失败数与 fileID 前缀（`cloud://<envId>.<bucket>/…`）供用户在云开发控制台核对。

### 首次配置（仅用户一次性手工操作，AI 不代做）

1. 腾讯云控制台 → 访问管理 CAM → 新建子用户，访问方式只勾「编程访问」，挂两条策略（缺一不可）：
   - `QcloudTCBFullAccess`（云开发全读写：管理面 + 数据面接口，storage.getUploadMetadata 等）；
   - **COS 桶写权限**——文件实际是直传环境共享桶（`putObject`），TCB 预设策略不含 COS，缺了会报
     `Access Denied.`（典型误诊：以为 TCB 策略没生效）。推荐自定义策略 `qbxzs-tcb-storage-upload`，
     只授本环境桶的写入+只读（GetObject/GetBucket，2026-11-29 增补读取用于 OCR 截图核对下载），
     JSON 见 docs/云开发接入.md 或向用户索取。
2. 为该子用户生成 SecretId/SecretKey，然后写入**用户级**环境变量（新开终端生效，不在项目里留痕）：
   ```powershell
   setx TENCENT_SECRET_ID "<SecretId>"
   setx TENCENT_SECRET_KEY "<SecretKey>"
   ```
3. 依赖已就绪（`npm i -D @cloudbase/manager-node`）；换机器后重跑该命令即可。
4. 注意：CAM 策略挂上后有约 1-2 分钟生效延迟，Access Denied 时先等一等再重试。

### 云控云函数（无需发版的动态更新）

| 云函数 | 数据源 | 客户端服务 | 更新方式 |
|---|---|---|---|
| `getHomeConfig` | 函数内 HOME_CONFIG 常量 | `src/services/home-config.js` | 改函数代码 → 开发者工具右键「上传并部署」 |
| `getCatalog` | 数据库（manifests/snapshots 集合） | `src/services/catalog.js` 等 | seedCatalog 流程 |
| `getCodes`（2026-11-26） | 数据库 `codes` 集合（空集合自动播种内置 15 条；`_meta.updatedAt` 控制页头「数据更新」标注） | `src/services/codes-config.js`（失败回退 `src/data/content.js` codeEntries） | 云开发控制台 → 数据库 → `codes` 改记录即生效，无需重新部署 |
| `getHeroOverride`（2026-11-29） | 函数内 `PHOTO_OVERRIDE` 常量（角色 id → 图片地址，支持 `cloud://` / `https` / 包内路径） | `src/services/hero-override.js`（失败回退 `pkg-character/detail.vue` 的 `HERO_LOCAL_OVERRIDE` 包内安全图，再回退 wiki 原链路；内存缓存 5 分钟） | 改常量 → 开发者工具右键「上传并部署」；客户端重进小程序或 5 分钟后生效，无需发版 |

约定：新增云控数据一律按「云函数 + 客户端 service 解析 + 内置兜底」三件套走，客户端拉取失败/超时/未部署必须回退内置数据，不得开天窗。

### SQL 型数据库（抽卡分析，2026-11-29）

抽卡分析等高频核对/人工修数的功能走 SQL 型数据库（MySQL 协议），图鉴数据继续文档型不动。分工原则：**需要用户在 DBX/Navicat/控制台「SQL 编辑器」直接看表改数据的，用 SQL**。

- 连接：云开发控制台 → SQL 型数据库 → 连接管理 取连接串；本地 DBX/Navicat 直连。**连接密码只存 DBX 与云函数环境变量，不入仓库不入对话**（与腾讯云密钥同一条红线）
- 表结构 `docs/sql/gacha-sql-schema.sql`（gacha_record 一抽一行 + gacha_roster 官方名单 + gacha_verdict 观运评价分档 + gacha_batch 批次溯源）；名单播种 `docs/sql/gacha-roster-seed.sql` 由 `node scripts/gen-gacha-roster-sql.mjs` 从 pools.js 生成（INSERT IGNORE 可重复跑）；评价种子 `docs/sql/gacha-verdict-seed.sql`（星临者措辞初版，改字直接 UPDATE，5 分钟生效无需发版；唯一键注意 gacha_record 用 (uid, dedup_key) 复合唯一，跨用户同键不互吞）
- 云函数接入：ocrGacha 的 `sql.js`（mysql2 连接池单例）。环境变量在云开发控制台 → 云函数 → ocrGacha → 函数配置配置：`SQL_HOST` / `SQL_PORT` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB`（可选 `SQL_SSL=1`、`SQL_MIGRATE_TOKEN`）。**未配置时全链路自动回退文档型老路，部署零风险**
- 行为：save 双写（文档型照旧 + SQL INSERT IGNORE 幂等回写，旧存量随保存自愈迁移）；load 合并读（文档型 ∪ SQL，同键 SQL 优先）；纠偏优先读 `gacha_roster`（5 分钟缓存）失败回退静态 rarity-map.js——**官方出新卡在 DBX 里 INSERT/UPDATE gacha_roster 一行即生效，无需发版**；名单外记录存 `name_confirmed=0` 不吞不猜，补名单后读时自动归一
- 修数姿势（用户自助）：`UPDATE gacha_record SET rarity=5 WHERE id=…` 单条改；`UPDATE gacha_record r JOIN gacha_roster t ON r.name=t.name SET r.rarity=t.rarity WHERE r.rarity<>t.rarity` 批量纠偏
- 存量迁移：云开发控制台「云函数测试」调 `{ "action": "migrateToSql", "token": "<SQL_MIGRATE_TOKEN>" }`（幂等可重跑）
- 控制台提示表缺 `_openid` 字段可忽略——云函数走管理面，不经客户端权限体系

审核期头图（2026-11-29）：`pkg-character/detail.vue` 的 `HERO_LOCAL_OVERRIDE` 把涂山小玉/艾妮丝/夏儿的头图指向 `src/pkg-character/static/hero/*.webp`（安全图，进分包不进主包）。要换回原立绘**不必改代码**：去 `cloudfunctions/getHeroOverride/index.js` 打开 `PHOTO_OVERRIDE` 里对应注释并部署，客户端 5 分钟内生效；云控未部署时页面与现在完全一致。

## 本地核对命令

- npm 在 PowerShell 可能被执行策略拦截（`npm.ps1` 禁止运行）；改用 Git Bash 或 `npm.cmd`。
- 图片巡检（列表图 + 详情杂图覆盖情况）：`node scripts/audit-page-images.mjs`，报告在 `docs/图片巡检/`。
- OCR 截图核对下载（用户反馈排查）：`node scripts/download-ocr-samples.mjs [--match <批次>] --out "ocr-samples/<目录>"`，只读拉取云存储 `ocr/` 下用户上传的抽卡截图，产物 gitignore 不入库（2026-11-29）。
- 详情杂图补采：`python scripts/collect-spirit-detail.py`（灵子详情页）/ `python scripts/download-missing-images.py`（全量），产物进 `assets/cloud-missing/` 待上传目录。
- 公测新灵子补采（2026-11-28）：`node scripts/collect-promilia-soulessence.mjs`，从 promilia.wiki 国服公测目录增量合并 `soul-essence.json`（CBT3/BWIKI 未收录条目，如 10098 此身为枪、10123 桃芳春笺；目录条目同步手工兜底在 `manual-catalogs.js` spiritSupplement），图标 WebP 落 `assets/cloud-missing/promilia-spirit/灵子/` 待传 `images/detail-assets/灵子/`；H5 热链 promilia 直链，微信端经 site-images.js 的 promilia catalog-thumbs → 灵子 规则映射云存储。CBT3 全量重建会丢这些增量条目，重跑本脚本即可找回。
- 抽卡分析稀有度纠偏表（2026-11-28）：改 `src/pkg-gacha/lib/pools.js` 名单后跑 `node scripts/gen-rarity-map.mjs` 重新生成 `cloudfunctions/ocrGacha/rarity-map.js`，并重新部署 ocrGacha。云函数 save/load 按该表把记录稀有度归一到官方名单（修复 OCR 把三星灵子误存成五星）；前端展示纠偏用同口径的 `rate.js` CATALOG。2026-11-29 起纠偏名单云控优先：SQL `gacha_roster` 表（5 分钟缓存）优先于静态 rarity-map.js——**日常出新卡直接在 DBX/SQL 编辑器改 `gacha_roster` 表即可（见「SQL 型数据库」小节），只有名单结构变化才需要重跑本条静态兜底**；名单种子同步用 `node scripts/gen-gacha-roster-sql.mjs`。
- promilia.wiki 公测数据补齐流水线（2026-11-29，P0→P1→P2→图标对比→P3 计划见 docs/数据板块核对_参考站点差异_2026-11-29.md）：`python scripts/check_promilia.py --board <板块> [--deep]` 只读核对（报告落 `docs/数据核对/`，详情快照缓存 `.tmp/promilia-cache/`）；`python scripts/collect_promilia.py --board <板块> [--yes]` 以 promilia 公测口径合并进 `src/data/generated/`（默认 dry-run）。公共库 `scripts/promilia_common.py`（promilia catalog/details `.json.gz` 接口）。已完成：灵子 soulessence（77 条技能/四维/职业/描述校准）＋奇波 pet（215 只：11 只公测新宠入 combat schema + qibo-index 第 5 列 promilia 图标覆盖 + `generated/promilia-qibo-supplement.js` 列表兜底经 catalog.js 并入 + 拉缇亚→莱朵斯改名 + 204 只技能/数值/特性/进化链校准；promilia 素材路径大小写不稳定，基名匹配一律 lower）＋角色 hero（bwiki-info 种族/武器 5 字段校准；阵营两站粒度不同不合并；洛卿/源千代 promilia 未收录保留 BWIKI；详情页 records 仍 CBT3 口径列 Phase D）。P0 图标已上传云存储（奇波图标 236 + 技能图标 349，2026-11-29，fileID 前缀 cloud://cloud1-d7gx1tocd9762a9ba.636c-…）。图片产物落 `assets/cloud-missing/promilia-<批次>/<分类>/`（已 gitignore），上传仍走 upload-cloud-assets.mjs 唯一通道（支持 --only 分类）。P2 已完成（2026-11-29）：成就 355→459（+104 公测新增，tier 色彩映射 铜Ⅰ2/银Ⅱ5/金Ⅲ10）＋敌人 321→374（+53 公测新怪；14 只 CBT3 测试怪保留——副本阵容仍引用）＋副本 170 对齐公测改名 22 个（奖励集完全相等才配对改名，16 条待人工见 promilia-dungeon-merge 报告）＋建筑 46→101（用户拍板并入采集建筑 33 + 家园设施 22，家园物件/装饰不并；upload CATEGORY_DIRS 增加家园建筑分类）。P2 图标已上传（敌人 340 + 家园建筑 22，0 失败）。P1 已完成（2026-11-29）：装备 +4（繁简别名「暗華缭乱/暗华缭乱」跳过）、料理 +32（公测档位）、物品精选 +294（用户拍板：道具/奇波蛋/鞍具/货币并入，任务道具 278 不并入）→ `generated/promilia-p1-supplement.js` 三段经 catalog.js 名称去重并入，装备 147/物品 1409/料理 281；图标已上传（装备 299 + 美食 12 + 物品 840，0 失败）。site-images.js imageSources 对 promilia icon 按类型映射云存储候选档（装备/物品/美食/敌人）；enemy list.vue 与建筑构建器对 promilia 直链显式分类。P3 已完成（2026-11-29）：阅读物 57→115（`generated/promilia-p3-supplement.js` book 段 58 册公测新书，content.js bookItems 并入剧情读物页 + catalog.js book 目录）＋游戏教程 +65（promilia guide 板块仅并入「教程」分类 65 条机制说明进 guideWiki 目录；guide_pic 305 张教程视频关键帧不并入）。图标已上传（阅读物 6 + 游戏教程 43，0 失败）。孵化查询（2026-11-30，2026-12-01 措辞 v2 + stars 字段）：`python scripts/collect_promilia.py --board egg [--yes]` 采 items 板块 category=奇波蛋 94 枚详情 `eggHatching`（分档池 branches/候选奇波概率/获取途径 sources；概率口径=客户端配置基础概率非实测；notice 为用户拍板改写版 C，不再透传 promilia 原文；**条目带数字 stars 字段**（此前只有 rarity 字符串导致排序/星标 NaN 失效，页面另有 parseInt 兜底）；池 label kipopool1=定向池；双分支蛋 outcome 措辞「16% 闪光X · 84% 常规」/「16% 定向X · 84% 常规」）→ `generated/promilia-egg-data.js` 独立 egg schema（catalog-core.js `normalizeEgg` 校验；同名蛋多预设按 id 区分，P1 时并入 item 目录的薄卡不冲突）；`cloudfunctions/shared/constants.js` + `src/services/content.js` 的 CATALOG_TYPES 加 `egg`（19 类，check.mjs 单行数组比对勿在数组内写注释）；页面 `pages/hatch/list`（2026-11-30 重构为查询式，**不再走 catalog-list**：双视图 seg 切换「孵化概率（默认）/ 全部奇波蛋」；概率视图=吸顶筛选（搜索+蛋 chip 弹层+星级 chip）→ 蛋选择弹层分「多种结果/必得」两板块（稀有度降序）→ 蛋信息卡 + 蛋内小切换「孵化概率/蛋档案」（分支概率条+最高并列全标 / 获取途径+图鉴描述+候选速览小卡网格）；图鉴视图=搜索+排序图标键+星级/类别两行 chip + 3 列网格；无收藏无 facet；候选奇波**不存图标**，按名称 join qibo 目录解析图标与跳转，零新增图片）+ `pages/hatch/detail`（保留：物品详情页蛋条目入口卡的跳转目标，概率分档+获取途径+免责页脚；候选奇波 join 同上）；入口：首页热门页 nav cell（`NAV_PAGES` main 项，顶替 codes 位置；codes 挪工具页，New 角标转移给 hatch）+ 全局搜索 query.js egg + 物品详情页蛋条目跳转卡；图标 `src/static/icons/hatch.png`（128px，采集的星彩蛋 catalog-thumbs 原图转 PNG，保留官方倾斜姿态，仿抽卡模拟固定图标模式；emoji 🥚 兜底）。蛋图标 24 张落 `assets/cloud-missing/promilia-egg/奇波蛋/` 待传 `images/detail-assets/奇波蛋/`（site-images.js imageSources promilia 类型映射表加 egg）。

构建适配（2026-11-29 提交后修复；2026-11-30 swap 增 egg 段）：promilia supplement 裸内联曾使 MP 主包 2147.7 KiB 超微信 2048 KiB——vite.config.js 新增 `promiliaSupplementSwapPlugin`（MP 构建把 promilia-p1/p3-supplement 与 promilia-egg-data 换空模块走云端 getCatalog 下发，qibo 段 12 条保留原文；H5 保留全量），check-package-size 硬上限 1.9→1.92 MiB（微信真实上限 2048 KiB；2026-11-30 订单看板入主包后调至 1.95 MiB）；**加 egg 首发曾报 HISTORY_CONFLICT**（2026-11-30 线上实测）：publish 事务对 current manifest 的历史补写校验按新类表硬校验旧结构（缺新类型指针+版本哈希按新类表重算必失配）——已修复 `validateManifestShape`/`versionOf` 支持传入 manifest 自身类型集（seedCatalog/index.js + shared/catalog-core.js，历史/回滚按自身 keys 容错），回归测试 `seed-catalog.test.js`（18 类 manifest 上首发 19 类成功）；**今后新增 CATALOG_TYPES 类型后的首次发布走同一条已修复路径，无需再手工处理**；seed 校验配套：seed LIMITS.items 1200→1600、qibo 兜底条目补 normalizeQibo 必填字段（element 元素 key/kind=图鉴收录/habitat/desc≤120）、敌人 28 只空 summary 回填 + 4 个重复 id 重编号 + 超长截断、建筑 no 超 12 字符重编号 p01…、book/game教程 summary 截断；seed/bundled.json 已重新导出——**线上云函数 seed 需重新执行 seedCatalog 导入，否则 getCatalog 仍是旧数据**。Phase D 已完成（2026-11-29）：新脚本 `scripts/audit_promilia_icons.py` 全板块图标清单核对（543 个 promilia 引用 100% 本地落盘，缺失自动补下载）；site-images.js 增 promilia `/media/cbt3/` 技能图标规则（Tex_icon_petskill/skill/PetSkillPool → 技能图标，109 个补下载）；死链处理：建筑 10 条（采集小屋/投食点 promilia historical-media 404）换回 csxylic 素材名走既有链、物品「祈云特色服饰」死链清空走占位符、家园图标 70 张上传；副本改名补全 90 个（危机战役 22 奖励集验证 + 材料本 68 难度后缀命名，材料本按 Lv 配对——本地 14 等级组不能用难度秩）。已知遗留：BWIKI 列表 98 条描述措辞与 promilia 不同（等 BWIKI 同步或后续 overlay）；伊欧利安/托纳缇欧/赛可洛为 BWIKI 独有名称待审阅（未渲染）；角色详情 records 仍 CBT3 口径（详情页改造另立项）；副本 2 条重复奖励集无法签名区分（占 1.2%，见 promilia-dungeon-merge 报告）。
