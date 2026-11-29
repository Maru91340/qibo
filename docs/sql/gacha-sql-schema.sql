-- 抽卡分析 SQL 型数据库表结构（腾讯云开发 SQL 型数据库，MySQL 协议）。
-- 用途：抽卡记录拆行存储，用户可在 DBX/Navicat 或控制台「SQL 编辑器」直接核对/修正数据。
-- 使用方式：DBX / 控制台 SQL 编辑器 整文件执行即可（CREATE IF NOT EXISTS 可重复跑）。
-- 注意：云函数访问走管理面（wx-server-sdk / mysql2），不走客户端权限体系，
--       控制台提示的「缺 _openid 字段」可忽略；表名/列名与 cloudfunctions/ocrGacha/sql.js 强耦合，改动需两端同步。
-- 凭证红线：连接密码只存 DBX / 云函数环境变量，不入仓库、不入对话（见 AGENTS.md）。

-- ── 抽卡记录：一条抽卡一行（替代旧 gacha_analysis 大文档 records 数组）──────────────
CREATE TABLE IF NOT EXISTS gacha_record (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  uid VARCHAR(20) NOT NULL COMMENT '游戏内 UID',
  pool_id VARCHAR(30) NOT NULL DEFAULT '' COMMENT '卡池 id（peach/silk/beginner/standard-role/standard-soul）',
  pool_name VARCHAR(50) NOT NULL DEFAULT '' COMMENT '卡池名（桃笺为契/绯影入怀/…）',
  name VARCHAR(50) NOT NULL COMMENT '名称（入库前已按 gacha_roster 纠偏）',
  name_confirmed TINYINT NOT NULL DEFAULT 1 COMMENT '1=命中官方名单；0=名单外（官方新卡未收录），展示为未收录',
  rarity TINYINT NOT NULL COMMENT '稀有度 3/4/5（入库前已纠偏）',
  draw_time DATETIME NOT NULL COMMENT '抽卡时间（OCR 精度到分钟，秒补 :00）',
  foot_page SMALLINT DEFAULT NULL COMMENT '截图页脚页码（1=最新页）',
  page_total SMALLINT DEFAULT NULL COMMENT '页脚总页数',
  img_index SMALLINT DEFAULT NULL COMMENT '本次分析中的图片序号',
  row_idx SMALLINT DEFAULT NULL COMMENT '图片内命中行序',
  dedup_key VARCHAR(140) NOT NULL COMMENT '去重键 time|name|rarity|footPage|row（与文档型 dedupKey 同口径）',
  source_file VARCHAR(300) DEFAULT NULL COMMENT '来源截图云存储路径（客户端发版后回填，便于溯源）',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- 唯一键必须含 uid：不同用户完全可能出现同分钟同名同页同行序的记录（三星常见），
  -- 全局唯一会把后入库用户的那条静默吞掉（2026-11-30 修正）
  UNIQUE KEY uk_uid_dedup (uid, dedup_key),
  KEY idx_uid_time (uid, draw_time),
  KEY idx_uid_pool (uid, pool_id),
  KEY idx_unconfirmed (name_confirmed)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='抽卡 OCR 记录';

-- ── 官方名单（云控）：出新角色/灵子 INSERT 一行即生效，无需发版 ────────────────────
-- 播种见 docs/sql/gacha-roster-seed.sql（node scripts/gen-gacha-roster-sql.mjs 从 pools.js 生成）。
CREATE TABLE IF NOT EXISTS gacha_roster (
  name VARCHAR(50) PRIMARY KEY COMMENT '官方名称（ocrGacha 纠偏的权威口径）',
  rarity TINYINT NOT NULL COMMENT '稀有度 3/4/5',
  kind VARCHAR(10) NOT NULL DEFAULT '' COMMENT '角色/灵子',
  alias VARCHAR(300) DEFAULT NULL COMMENT 'OCR 常见误读别名，分号分隔，如 屋娃娃;屋嘟娃',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='抽卡纠偏官方名单';

-- ── 观运评价分档（云控）：好运值 → 称号/评语，DBX 改字即生效（5 分钟缓存），无需发版 ──
-- 播种见 docs/sql/gacha-verdict-seed.sql（星临者措辞初版）。客户端拉不到时回退内置兜底。
CREATE TABLE IF NOT EXISTS gacha_verdict (
  min_score INT UNSIGNED PRIMARY KEY COMMENT '好运值下限（含），0 必须存在作为兜底档',
  title VARCHAR(100) NOT NULL COMMENT '称号抬头，如 稳中带欧 · 幸运星临者',
  comment VARCHAR(200) NOT NULL DEFAULT '' COMMENT '评语一句话',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='抽卡观运评价分档';

-- ── 分析批次（溯源）：一次上传的截图清单；客户端发版带上 fileIds 后自动写入 ─────────
-- 若你已按旧稿建过只有 id/uid 两列的 gacha_batch（空表），先 DROP 再执行本段。
CREATE TABLE IF NOT EXISTS gacha_batch (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  uid VARCHAR(20) NOT NULL,
  file_ids TEXT COMMENT '本次上传的截图云存储路径 JSON 数组',
  record_count INT DEFAULT NULL COMMENT '本次 save 新增记录数（参考值）',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_uid (uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='抽卡分析上传批次';
