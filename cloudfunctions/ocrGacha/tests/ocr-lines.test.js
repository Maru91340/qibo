'use strict';

// OCR 文字块 → 行文本的单元测试：重点保证「重复块去重」不会误伤真·十连双黄。
const test = require('node:test');
const assert = require('node:assert');

const { toBlocks, dedupeBlocks, blocksToLines } = require('../ocr-lines');

// 造一个 OCR 检测块：text + 左上角 y + 高度 + x
const det = (text, y, x = 10, h = 20) => ({
  text,
  pos: { left_top: { x, y }, right_bottom: { x: x + 60, y: y + h } }
});

test('同一行同一段文字重复返回时只算一次', () => {
  // 线上真实故障：一行被返回两次（坐标几乎重合）→ 两行文本 → 两条记录 → 抽数虚高
  const { lines, dropped } = blocksToLines([
    det('枫糖(4星)', 100, 10),
    det('2026-11-26 20:29', 100, 200),
    det('枫糖(4星)', 101, 10), // 同一段文字，纵向几乎重合
    det('2026-11-26 20:29', 100, 200)
  ]);
  assert.strictEqual(dropped.length, 2);
  assert.strictEqual(lines.length, 1);
  assert.strictEqual(lines[0], '枫糖(4星) 2026-11-26 20:29');
});

test('不同行的同名文本必须保留（十连双黄）', () => {
  const { lines, dropped } = blocksToLines([
    det('涂山小玉(5星)', 100, 10),
    det('桃笺为契 09:52', 100, 200),
    det('涂山小玉(5星)', 140, 10), // 同一张卡，不同行
    det('桃笺为契 09:52', 140, 200)
  ]);
  assert.strictEqual(dropped.length, 0);
  assert.strictEqual(lines.length, 2);
  assert.match(lines[0], /涂山小玉/);
  assert.match(lines[1], /涂山小玉/);
});

test('同一行的多个块按 x 从左到右拼接', () => {
  const { lines } = blocksToLines([
    det('2026-11-26 20:29', 100, 300),
    det('角色', 100, 10),
    det('艾妮丝(4星)', 100, 90)
  ]);
  assert.strictEqual(lines.length, 1);
  assert.strictEqual(lines[0], '角色 艾妮丝(4星) 2026-11-26 20:29');
});

test('lineCy 与 lines 一一对应，且随行递增', () => {
  const { lines, lineCy } = blocksToLines([
    det('A(3星) 1/4', 100),
    det('B(3星) 2/4', 150),
    det('C(3星) 3/4', 200)
  ]);
  assert.strictEqual(lines.length, 3);
  assert.strictEqual(lineCy.length, 3);
  assert.ok(lineCy[0] < lineCy[1] && lineCy[1] < lineCy[2]);
});

test('去重只针对同文本，不合并不同文本的相邻块', () => {
  const blocks = toBlocks([det('A(3星)', 100), det('B(3星)', 100, 100)]);
  const { blocks: kept, dropped } = dedupeBlocks(blocks);
  assert.strictEqual(dropped.length, 0);
  assert.strictEqual(kept.length, 2);
});
