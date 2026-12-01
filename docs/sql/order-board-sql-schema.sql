-- 订单看板 SQL 型数据库表结构（腾讯云开发 SQL 型数据库，MySQL 协议）。
-- 用途：家园收购行情按日入库，用户可在 DBX/Navicat 或控制台「SQL 编辑器」直接核对/修正价格。
-- 使用方式：DBX / 控制台 SQL 编辑器 整文件执行即可（CREATE IF NOT EXISTS 可重复跑）。
-- 注意：云函数访问走管理面（mysql2），不走客户端权限体系，控制台提示「缺 _openid」可忽略；
--       表名/列名与 cloudfunctions/getOrderBoard/sql.js 强耦合，改动需两端同步。
-- 凭证红线：连接密码只存 DBX / 云函数环境变量，不入仓库、不入对话（见 AGENTS.md）。
--
-- 设计口径（2026-11-30 与用户确认）：
--   · 静态底库（商品名/图标/稀有度）来自 promilia.wiki 详情接口自动采集，落 order_goods；
--   · 每日行情来自 promilia.wiki /api/home/v1/market（no-store 实时接口，含 date/fetchedAtUtc/prices/tomorrowItems），
--     一行 = 某日某商品某品质；运营也可在 DBX/Navicat 直接改行，改完即生效。
--   · 日期维度预留：stat_date 是筛选主键；当日无记录时查询自动回退最近一日并标 data_status='yesterday'。

-- ── 商品底库：名称 / 图标 / 稀有度（wiki 自动采集，人工校准）────────────────────────
CREATE TABLE IF NOT EXISTS order_goods (
  name VARCHAR(50) PRIMARY KEY COMMENT '商品名（wiki 口径，如 蜜汁新月薯）',
  icon VARCHAR(500) NOT NULL DEFAULT '' COMMENT '图标地址：wiki 热链 或 cloud:// fileID',
  rarity VARCHAR(10) NOT NULL DEFAULT '' COMMENT '稀有度：2星/3星/4星/5星',
  category VARCHAR(30) NOT NULL DEFAULT '' COMMENT '分类：料理/原料/奇波素材…',
  sort INT NOT NULL DEFAULT 0 COMMENT '展示顺序，越小越靠前',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='订单看板商品底库';

-- ── 每日行情：一行 = 某日某商品某品质；回退逻辑靠 stat_date + data_status ────────────
-- 播种见 docs/sql/order-board-seed.sql（行情日 2026-11-30：今日 167 品质行 + 明日 127 预告行，77 款商品底库）。
CREATE TABLE IF NOT EXISTS order_market (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  stat_date DATE NOT NULL COMMENT '行情归属日期（筛选主键），如 2026-11-30',
  data_status VARCHAR(10) NOT NULL DEFAULT 'today' COMMENT 'today=当日更新；yesterday=回退的最近一日',
  goods_name VARCHAR(50) NOT NULL COMMENT '商品名，关联 order_goods.name',
  grade VARCHAR(10) NOT NULL DEFAULT '普通' COMMENT '品质：普通/优质/卓越/完美/臻品/单品',
  base_price INT NOT NULL DEFAULT 0 COMMENT '基础价（未涨价，回退态用）',
  sell_price INT NOT NULL DEFAULT 0 COMMENT '收购价（涨价后，今日态用）',
  rise_pct SMALLINT NOT NULL DEFAULT 0 COMMENT '涨幅百分比，如 79',
  event_name VARCHAR(50) NOT NULL DEFAULT '' COMMENT '事件名：花间蜜语/暖心炖锅…',
  day_type VARCHAR(10) NOT NULL DEFAULT 'today' COMMENT 'today=今日行情；next=明日预告（涨幅可为 0 表示未公布）',
  note VARCHAR(200) NOT NULL DEFAULT '' COMMENT '备注：用到的涨价原料、预告说明等',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_date_goods_grade_type (stat_date, goods_name, grade, day_type),
  KEY idx_date_status (stat_date, data_status),
  KEY idx_day_type (day_type),
  KEY idx_goods (goods_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='订单看板每日收购行情';

-- ── 数据版本：页头「数据更新 日期」标注（改一行即生效，无需发版）──────────────────────
CREATE TABLE IF NOT EXISTS order_meta (
  meta_key VARCHAR(30) PRIMARY KEY COMMENT '键：updatedAt / source 等',
  meta_value VARCHAR(200) NOT NULL DEFAULT '' COMMENT '值',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='订单看板元信息';

-- 初始化元信息（可重复执行；seed 文件会覆盖为实际抓取时间）
INSERT IGNORE INTO order_meta (meta_key, meta_value) VALUES
  ('updatedAt', '2026-11-30'),
  ('source', '今日主题与收购价数据');
