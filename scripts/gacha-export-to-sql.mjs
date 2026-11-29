#!/usr/bin/env node
// 把 ocrGacha exportAll 导出的 JSON（控制台「云函数测试」响应，可多页多个文件）转成 DBX 可执行的 .sql。
// 纯字符串处理零依赖：不连数据库、不读任何凭证——数据经你手动中转，绕开云函数→SQL 网络链路。
//
// 用法：
//   node scripts/gacha-export-to-sql.mjs export-0.json export-1.json --out import.sql
//   node scripts/gacha-export-to-sql.mjs export-*.json          # 不带 --out 时打印到 stdout
// 之后在 DBX / 控制台「SQL 编辑器」执行生成的 import.sql（INSERT IGNORE 幂等，可重复执行）。
import { readFileSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const outIdx = argv.indexOf('--out');
const outPath = outIdx >= 0 ? argv[outIdx + 1] : '';
const files = argv.filter((a, i) => (outIdx === -1 || i !== outIdx && i !== outIdx + 1) && !a.startsWith('--'));

if (!files.length) {
  console.error('用法：node scripts/gacha-export-to-sql.mjs <export-*.json...> [--out import.sql]');
  process.exit(1);
}

const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/'/g, "''");
const num = (v) => (v === undefined || v === null || isNaN(Number(v))) ? 'NULL' : String(Number(v));
const str = (v) => v === undefined || v === null || v === '' ? 'NULL' : `'${esc(v)}'`;

let totalRows = 0;
const statements = [];
const seen = new Set(); // 跨页去重（dedup_key）

for (const file of files) {
  let payload;
  try {
    payload = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`✘ ${file} 不是合法 JSON（确认复制的是「云函数测试」完整响应）：${err.message}`);
    process.exit(1);
  }
  const data = payload && payload.data ? payload.data : payload;
  const docs = (data && data.docs) || [];
  const rows = [];
  for (const doc of docs) {
    const uid = doc && doc.uid;
    if (!uid) continue;
    for (const r of doc.records || []) {
      if (!r || !r.name || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(r.time || ''))) continue;
      const key = [r.time, r.name, r.rarity, Number(r.footPage) || 0, Number(r.row) || 0].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push([
        `'${esc(uid)}'`, str(r.poolId), str(r.poolName), `'${esc(r.name)}'`,
        r.nameConfirmed === false ? '0' : '1', String(Number(r.rarity) || 0), `'${esc(r.time)}'`,
        num(r.footPage), num(r.pageTotal), num(r.imgIndex), num(r.row),
        `'${esc(key)}'`
      ]);
    }
  }
  for (let i = 0; i < rows.length; i += 200) {
    statements.push('INSERT IGNORE INTO gacha_record (uid, pool_id, pool_name, name, name_confirmed, rarity, draw_time, foot_page, page_total, img_index, row_idx, dedup_key) VALUES\n  ' + rows.slice(i, i + 200).map((r) => '(' + r.join(', ') + ')').join(',\n  ') + ';');
  }
  totalRows += rows.length;
  console.error(`✔ ${file}：${docs.length} 文档，累计唯一记录 ${totalRows} 条`);
}

const sql = `-- 由 scripts/gacha-export-to-sql.mjs 生成：${files.join(' ')}\n-- 共 ${totalRows} 条唯一记录（INSERT IGNORE 幂等，可重复执行）\n${statements.join('\n\n')}\n`;
if (outPath) {
  writeFileSync(outPath, sql, 'utf8');
  console.error(`✔ 已生成 ${outPath}（${totalRows} 条）→ 到 DBX / 控制台「SQL 编辑器」执行，然后 SELECT COUNT(*) FROM gacha_record 核对`);
} else {
  process.stdout.write(sql);
}
