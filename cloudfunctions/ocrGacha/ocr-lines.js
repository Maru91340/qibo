'use strict';

// OCR 文字块 → 行文本（云函数侧）。单独成文件是为了能脱离 wx-server-sdk 单测，
// 也方便线上（ocrGacha）与回放脚本共用同一套聚类规则。
//
// 两条经验（2026-11-30 线上数据核对）：
//   1. 微信 OCR 会把同一行同一段文字返回两次（坐标几乎重合）→ 一行变两条记录 → 抽数虚高，必须去重；
//   2. 不能用「运行均值」当行锚——均值会被后并入的块持续拉低、阈值又随最高块放大，
//      整页会一路漂移并成一行（前端拿到 x 排序的乱序长串）。

// 检测结果 → 规范化文字块（保留行中心纵坐标 cy 与高度 h，供聚类与行位估算）
function toBlocks(detections) {
  return (detections || [])
    .map((d) => {
      const p = d.pos || {};
      const top = (p.left_top && p.left_top.y) || 0;
      const bottom = (p.right_bottom && p.right_bottom.y) || 0;
      const left = (p.left_top && p.left_top.x) || 0;
      const text = String(d.text || '').trim();
      return { text, left, cy: (top + bottom) / 2, h: Math.max(1, bottom - top) };
    })
    .filter((b) => b.text);
}

// 同一段文字在同一纵向位置重复出现 → 只留第一个。
// 只合并「同文本且纵向贴近」的块：不同 y 的同名文本是不同抽卡行（十连双黄靠它区分），必须保留。
function dedupeBlocks(blocks) {
  const kept = [];
  const dropped = [];
  blocks.forEach((b) => {
    const dup = kept.some((u) => u.text === b.text && Math.abs(u.cy - b.cy) <= Math.max(6, Math.min(u.h, b.h) * 0.4));
    if (dup) dropped.push(b);
    else kept.push(b);
  });
  return { blocks: kept, dropped };
}

// 按行聚类：以「行首块」为锚做纵向重叠判定（与锚块重叠 ≥ 较矮者一半，或中心距 ≤12px 视为同一行）
function clusterRows(blocks) {
  const rows = [];
  blocks.forEach((b) => {
    const last = rows[rows.length - 1];
    const overlap = last
      ? Math.min(last.cy + last.h / 2, b.cy + b.h / 2) - Math.max(last.cy - last.h / 2, b.cy - b.h / 2)
      : 0;
    if (last && (Math.abs(b.cy - last.cy) <= 12 || overlap >= Math.min(last.h, b.h) * 0.5)) {
      last.items.push(b);
      last.h = Math.max(last.h, b.h);
      // 故意不更新 last.cy：行锚固定为首块中心，用运行均值会被后并入的块持续拉低、阈值一路放宽
    } else {
      rows.push({ cy: b.cy, h: b.h, items: [b] });
    }
  });
  return rows;
}

// 入口：返回 { lines, lineCy, dropped }。lineCy 与 lines 同序，客户端据此估算页内绝对行位。
function blocksToLines(detections) {
  const blocks = toBlocks(detections).sort((a, b) => a.cy - b.cy);
  const { blocks: uniq, dropped } = dedupeBlocks(blocks);
  const rows = clusterRows(uniq);
  const lines = rows.map((r) => r.items.sort((a, b) => a.left - b.left).map((i) => i.text).join(' '));
  const lineCy = rows.map((r) => Math.round(r.cy));
  return { lines, lineCy, dropped };
}

module.exports = { toBlocks, dedupeBlocks, clusterRows, blocksToLines };
