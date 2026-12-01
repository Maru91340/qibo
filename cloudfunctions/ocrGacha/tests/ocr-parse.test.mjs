// 抽卡截图解析回归（线上解析与历史清洗共用 lib/ocr-parse.js，这里锁住关键口径）
import test from 'node:test';
import assert from 'node:assert';

import { parseShot, rowBasesOf, normalizeTime, canonName, canonRarity } from '../../../src/pkg-gacha/lib/ocr-parse.js';

const ROW = (name, star, pool, time) => `${name}(${star}星) ${pool} ${time}`;

test('日期时间粘连也能解析（线上 71 处 2026-11-2614:46）', () => {
  const shot = parseShot([ROW('夜鸮图腾', 3, '桃笺为契', '2026-11-2614:46')]);
  assert.strictEqual(shot.hits.length, 1);
  assert.strictEqual(shot.hits[0].time, '2026-11-26 14:46:00');
  assert.strictEqual(shot.poolId, 'limited-taojian');
});

test('列序错乱（时间夹在名称与卡池名之间）也能解析', () => {
  const shot = parseShot(['枫糖(4星) 2026-11-26 20:29 角色 桃笺为契']);
  assert.strictEqual(shot.hits.length, 1);
  assert.strictEqual(shot.hits[0].name, '枫糖');
  assert.strictEqual(shot.poolId, 'limited-taojian');
});

test('整页聚成一行时逐条拆开，且时间在名称前也能对上', () => {
  const line = '弦定观测 类型 名称 卡池名称 抽卡时间 羁点观测 2026-11-26 20:32 角色 艾妮丝(4星) 桃笺为契 '
    + '灵子 传承(3星) 桃笺为契 2026-11-26 20:32 新手观测 灵子 命土(3星) 桃笺为契 2026-11-26 20:32 1/4 42ms UID:14681542246';
  const shot = parseShot([line]);
  assert.deepStrictEqual(shot.hits.map((h) => h.name), ['艾妮丝', '传承', '命土']);
  assert.strictEqual(shot.footPage, 1);
  assert.strictEqual(shot.pageTotal, 4);
  assert.strictEqual(shot.uid, '14681542246');
  // 一行多条时行号用 base*10+k 错开，避免互相吞
  assert.deepStrictEqual(shot.hits.map((h) => h.row), [11, 12, 13]);
});

test('行号按页内绝对行位：OCR 漏一行不会让后面的行整体前移', () => {
  assert.deepStrictEqual(rowBasesOf([100, 140, 180, 220, 260], 5), [1, 2, 3, 4, 5]);
  // 第 3 行被漏掉 → 保留空档 1,2,4,5（旧实现会变成 1,2,3,4，去重键随之失效）
  assert.deepStrictEqual(rowBasesOf([100, 140, 220, 260], 4), [1, 2, 4, 5]);
  // 样本不足/坐标缺失 → 返回 null，调用方退回按行序编号
  assert.strictEqual(rowBasesOf([100], 1), null);
  assert.strictEqual(rowBasesOf(null, 3), null);
});

test('没有 lineCy（旧版云函数）时退回按命中行序编号，且不猜重复', () => {
  const shot = parseShot([ROW('A', 3, '桃笺为契', '2026-11-26 20:29'), ROW('B', 3, '桃笺为契', '2026-11-26 20:29')]);
  assert.deepStrictEqual(shot.hits.map((h) => h.row), [1, 2]);
  // 没坐标就分不清「OCR 返回两次」和「十连出了两张」→ 一律保留
  const dup = ROW('A', 3, '桃笺为契', '2026-11-26 20:29');
  assert.strictEqual(parseShot([dup, dup]).hits.length, 2);
});

test('有 lineCy 且纵向几乎重合的整行重复才算重复识别', () => {
  const dup = ROW('淳朴之音', 3, '桃笺为契', '2026-11-29 20:40');
  // 坐标几乎重合（2px）→ 同一行被返回两次
  const near = parseShot([dup, dup, dup], [100, 102, 101]);
  assert.strictEqual(near.hits.length, 1);
  assert.strictEqual(near.duplicateLines.length, 2);
  // 正常行距（40px）→ 十连真出了三张，必须保留三条
  const spaced = parseShot([dup, dup, dup], [100, 140, 180]);
  assert.strictEqual(spaced.hits.length, 3);
});

test('同页同分钟同名不同行必须保留（十连双黄）', () => {
  const cy = [100, 140, 180, 220, 260];
  const lines = [
    ROW('淳朴之音', 3, '桃笺为契', '2026-11-29 20:40'),
    ROW('森境之灵', 3, '桃笺为契', '2026-11-29 20:40'),
    ROW('璇枢', 3, '桃笺为契', '2026-11-29 20:40'),
    ROW('淳朴之音', 3, '桃笺为契', '2026-11-29 20:40'),
    ROW('淳朴之音', 3, '桃笺为契', '2026-11-29 20:40')
  ];
  const shot = parseShot(lines, cy);
  assert.strictEqual(shot.hits.filter((h) => h.name === '淳朴之音').length, 3);
  assert.deepStrictEqual(shot.hits.map((h) => h.row), [1, 2, 3, 4, 5]);
});

test('名字别名与稀有度以官方名单为准', () => {
  assert.strictEqual(canonName('禁呪', 3), '禁咒');
  assert.strictEqual(canonName('小小木', 3), '小小木雕');
  assert.strictEqual(canonName('远古秘销', 3), '远古秘钥');
  assert.strictEqual(canonRarity('禁呪', 5), 3); // OCR 把三星读成五星 → 以名单为准
  const shot = parseShot(['禁呪(5星) 恒常观测 2026-11-26 21:36']);
  assert.strictEqual(shot.hits[0].name, '禁咒');
  assert.strictEqual(shot.hits[0].rarity, 3);
  assert.strictEqual(shot.hits[0].ocrRarity, 5);
});

test('时间归一：补秒、补前导零、兼容 ISO 的 T 分隔', () => {
  assert.strictEqual(normalizeTime('2026-11-26 20:29'), '2026-11-26 20:29:00');
  assert.strictEqual(normalizeTime('2026-11-2614:46'), '2026-11-26 14:46:00');
  assert.strictEqual(normalizeTime('2026-11-26T09:05'), '2026-11-26 09:05:00');
  assert.strictEqual(normalizeTime('2026-11-26 20:29:00'), '2026-11-26 20:29:00');
});

test('名单外的误读保持原样（不硬猜）', () => {
  assert.strictEqual(canonName('股柜', 3), '股柜');
  assert.strictEqual(canonRarity('股柜', 3), 3);
});
