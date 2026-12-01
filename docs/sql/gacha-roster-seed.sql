-- 自动生成，勿手改：node scripts/gen-gacha-roster-sql.mjs
-- 源：src/pkg-gacha/lib/pools.js 官方名单（76 条）+ 限定池 UP（涂山小玉/花之舞）
--     + src/pkg-gacha/lib/name-alias.js OCR 误读别名（10 张卡、11 个变体）。
-- INSERT IGNORE：重复执行安全；补录新卡或改稀有度用 REPLACE INTO / UPDATE（DBX 或控制台 SQL 编辑器）。
INSERT IGNORE INTO gacha_roster (name, rarity, kind, alias) VALUES
  ('阿比', 5, '角色', NULL),
  ('艾妮丝', 4, '角色', '艾明丝'),
  ('法兰塔', 5, '角色', NULL),
  ('枫糖', 4, '角色', NULL),
  ('寒悠悠', 4, '角色', NULL),
  ('红宝石', 5, '角色', NULL),
  ('姬瑟贝露', 5, '角色', NULL),
  ('卡塔露', 4, '角色', NULL),
  ('兰香子', 5, '角色', NULL),
  ('莉莉', 4, '角色', NULL),
  ('璐璐卡', 5, '角色', NULL),
  ('米蒂', 4, '角色', NULL),
  ('米砂', 5, '角色', NULL),
  ('末音', 5, '角色', NULL),
  ('诺诺', 4, '角色', NULL),
  ('佩佩', 5, '角色', NULL),
  ('芃芃', 4, '角色', NULL),
  ('忒拉拉', 4, '角色', '拉拉'),
  ('涂山小玉', 5, '角色', NULL),
  ('西芙莉雅', 4, '角色', NULL),
  ('夏儿', 5, '角色', NULL),
  ('暗中观察', 4, '灵子', NULL),
  ('黯星花', 3, '灵子', NULL),
  ('碧空之下', 5, '灵子', NULL),
  ('残局', 3, '灵子', NULL),
  ('苍鹰图腾', 3, '灵子', NULL),
  ('彻底清理！', 5, '灵子', NULL),
  ('充能时间', 5, '灵子', NULL),
  ('厨房的秘密', 5, '灵子', NULL),
  ('传承', 3, '灵子', NULL),
  ('淳朴之音', 3, '灵子', '净朴之音'),
  ('恶作剧前奏', 4, '灵子', NULL),
  ('飞行试验', 4, '灵子', NULL),
  ('分道扬镳', 3, '灵子', NULL),
  ('风语之愿', 4, '灵子', NULL),
  ('功夫是这样的！', 4, '灵子', NULL),
  ('归来', 4, '灵子', NULL),
  ('花之舞', 5, '灵子', NULL),
  ('怀疑', 3, '灵子', NULL),
  ('唤灵', 5, '灵子', NULL),
  ('魂引', 3, '灵子', NULL),
  ('禁咒', 3, '灵子', '禁呪'),
  ('精打细算', 4, '灵子', NULL),
  ('可以吃吗', 4, '灵子', NULL),
  ('来者何人', 4, '灵子', NULL),
  ('岚境之灵', 3, '灵子', NULL),
  ('狼魂图腾', 3, '灵子', NULL),
  ('命土', 3, '灵子', NULL),
  ('女仆的疗养日', 4, '灵子', NULL),
  ('攀高的幼崽', 4, '灵子', NULL),
  ('陪伴', 4, '灵子', NULL),
  ('森境之灵', 3, '灵子', NULL),
  ('失控飞行', 4, '灵子', NULL),
  ('狩猎姿态', 4, '灵子', '狩惜姿态'),
  ('水境之灵', 3, '灵子', NULL),
  ('甜点时光', 4, '灵子', NULL),
  ('往事', 3, '灵子', NULL),
  ('未来之星', 4, '灵子', NULL),
  ('屋嘟娃娃', 3, '灵子', '屋娃娃'),
  ('五谷丰登', 3, '灵子', NULL),
  ('宵祝', 3, '灵子', NULL),
  ('小小木雕', 3, '灵子', '小小木'),
  ('新生', 5, '灵子', NULL),
  ('星晚的追忆', 4, '灵子', NULL),
  ('修行中', 5, '灵子', NULL),
  ('璇枢', 3, '灵子', NULL),
  ('焰境之灵', 3, '灵子', NULL),
  ('药草大丰收', 4, '灵子', NULL),
  ('夜鸮图腾', 3, '灵子', '夜明图腾'),
  ('一点都不痛', 4, '灵子', '点都不痛'),
  ('一梦千约', 5, '灵子', NULL),
  ('羽夜的思念', 5, '灵子', NULL),
  ('远古秘钥', 3, '灵子', '远古秘销;远古秘明'),
  ('月下秘仪', 5, '灵子', NULL),
  ('折纸寄情', 4, '灵子', NULL),
  ('汁石就是力量', 4, '灵子', NULL);

-- 别名补录：INSERT IGNORE 不会更新已存在的行，这里单独 UPDATE，老库也能吃到最新别名（幂等）。
UPDATE gacha_roster SET alias = '艾明丝' WHERE name = '艾妮丝';
UPDATE gacha_roster SET alias = '净朴之音' WHERE name = '淳朴之音';
UPDATE gacha_roster SET alias = '禁呪' WHERE name = '禁咒';
UPDATE gacha_roster SET alias = '狩惜姿态' WHERE name = '狩猎姿态';
UPDATE gacha_roster SET alias = '拉拉' WHERE name = '忒拉拉';
UPDATE gacha_roster SET alias = '屋娃娃' WHERE name = '屋嘟娃娃';
UPDATE gacha_roster SET alias = '小小木' WHERE name = '小小木雕';
UPDATE gacha_roster SET alias = '夜明图腾' WHERE name = '夜鸮图腾';
UPDATE gacha_roster SET alias = '点都不痛' WHERE name = '一点都不痛';
UPDATE gacha_roster SET alias = '远古秘销;远古秘明' WHERE name = '远古秘钥';
