# -*- coding: utf-8 -*-
"""Phase D：promilia 补齐条目图标清单核对（2026-11-29 计划落地）

逐板块盘点 generated 数据里引用的 promilia 图标 URL，按消费分类核对本地落盘情况：
  - 缺失的自动补下载到对应 assets/cloud-missing/promilia-*/<分类>/（复用 fetch 魔数校验）
  - 已落盘但未上传的汇总待传清单（上传仍走 upload-cloud-assets.mjs 唯一通道）

用法：
    python scripts/audit_promilia_icons.py            # 核对 + 补下载
    python scripts/audit_promilia_icons.py --report   # 只报告，不下载

覆盖板块与分类（与 site-images.js DETAIL_CATEGORY_RULES / 各页调用口径一致）：
  soul-essence.json        vars[].ic        -> 灵子      （assets/cloud-missing/promilia-spirit/灵子）
  qibo-combat.json         b/d ic           -> 技能图标  （assets/cloud-missing/promilia-pet/技能图标）
  qibo-index.js            第 5 列图标覆盖   -> 奇波图标  （assets/cloud-missing/promilia-pet/奇波图标）
  qibo-combat.json         f.chain[].icon   -> 奇波图标  （同上）
  promilia-p1-supplement   equipment        -> 装备      （assets/cloud-missing/promilia-p1/装备）
  promilia-p1-supplement   food             -> 美食      （assets/cloud-missing/promilia-p1/美食）
  promilia-p1-supplement   item             -> 物品      （assets/cloud-missing/promilia-p1/物品）
  enemy-cbt3.json          icon             -> 敌人      （assets/cloud-missing/promilia-p2/敌人）
  building-cbt3.json       icon             -> 家园建筑  （assets/cloud-missing/promilia-p2/家园建筑）
"""
import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import promilia_common as pc  # noqa: E402

SECTIONS = [
    ("灵子", os.path.join("src", "data", "generated", "soul-essence.json"),
     os.path.join("assets", "cloud-missing", "promilia-spirit", "灵子"),
     lambda data: [
         icon for entry in (data.get("items") or {}).values()
         for icon in [str((v or {}).get("ic") or "") for v in entry.get("vars") or []]
         if icon.startswith("http")
     ]),
    ("技能图标", os.path.join("src", "data", "generated", "qibo-combat.json"),
     os.path.join("assets", "cloud-missing", "promilia-pet", "技能图标"),
     lambda data: [
         str(sk.get("ic") or "") for pet in (data.get("pets") or {}).values()
         for key in ("b", "d") for sk in (pet.get(key) or [])
     ]),
    ("奇波图标", os.path.join("src", "data", "generated", "qibo-combat.json"),
     os.path.join("assets", "cloud-missing", "promilia-pet", "奇波图标"),
     lambda data: [
         str(node.get("icon") or "") for pet in (data.get("pets") or {}).values()
         for node in ((pet.get("f") or {}).get("chain") or [])
     ]),
    ("装备", os.path.join("src", "data", "generated", "promilia-p1-supplement.js"),
     os.path.join("assets", "cloud-missing", "promilia-p1", "装备"),
     "equipment"),
    ("美食", os.path.join("src", "data", "generated", "promilia-p1-supplement.js"),
     os.path.join("assets", "cloud-missing", "promilia-p1", "美食"),
     "food"),
    ("物品", os.path.join("src", "data", "generated", "promilia-p1-supplement.js"),
     os.path.join("assets", "cloud-missing", "promilia-p1", "物品"),
     "item"),
    ("敌人", os.path.join("src", "data", "generated", "enemy-cbt3.json"),
     os.path.join("assets", "cloud-missing", "promilia-p2", "敌人"),
     lambda data: [str(i.get("icon") or "") for i in data.get("items") or []]),
    ("家园建筑", os.path.join("src", "data", "generated", "building-cbt3.json"),
     os.path.join("assets", "cloud-missing", "promilia-p2", "家园建筑"),
     lambda data: [str(i.get("icon") or "") for i in data.get("items") or []]),
]

PROMILIA_URL_RE = re.compile(r"^https://promilia\.wiki/")


def extract_supplement(section_key):
    path = os.path.join(pc.PROJECT_ROOT, SECTIONS[4][1])
    with open(path, "r", encoding="utf-8") as handle:
        text = handle.read()
    matched = re.search(r"promiliaP1Supplement = (\{[\s\S]*\});\s*$", text)
    if not matched:
        return []
    data = json.loads(matched.group(1))
    return [str(i.get("icon") or "") for i in (data.get(section_key) or {}).get("items") or []]


def main():
    parser = argparse.ArgumentParser(description="promilia 图标清单核对（Phase D）")
    parser.add_argument("--report", action="store_true", help="只报告，不补下载")
    args = parser.parse_args()

    fetcher = None
    report_lines = ["# promilia 图标清单核对（Phase D）", ""]
    total_missing = 0
    total_ok = 0
    for category, source, local_dir, extractor in SECTIONS:
        if callable(extractor):
            data = pc.load_json(source)
            urls = extractor(data)
        else:
            urls = extract_supplement(extractor)
        promilia_urls = [u for u in urls if PROMILIA_URL_RE.match(u)]
        if not promilia_urls:
            continue
        missing = []
        for url in promilia_urls:
            basename = url.split("/")[-1]
            if not basename:
                continue
            out = os.path.join(pc.PROJECT_ROOT, local_dir, basename)
            if os.path.isfile(out) and os.path.getsize(out) > 0:
                continue
            missing.append((url, out))
        total_ok += len(promilia_urls) - len(missing)
        report_lines.append("- **%s**：引用 %d 个 promilia 图标，本地已齐 %d，缺 %d"
                            % (category, len(promilia_urls), len(promilia_urls) - len(missing), len(missing)))
        if missing and not args.report:
            if fetcher is None:
                fetcher = pc.image_fetcher()
            for url, out in missing:
                if pc.download_image(fetcher, url, out):
                    total_missing += 1
                else:
                    report_lines.append("  - ⚠ 下载失败 %s" % url)
        elif missing:
            total_missing += len(missing)
            for url, _ in missing[:5]:
                report_lines.append("  - 缺 %s" % url.split("/")[-1])
    report_lines.append("")
    uploaded_hint = []
    for category, _, local_dir, _ in SECTIONS:
        dir_path = os.path.join(pc.PROJECT_ROOT, local_dir)
        if os.path.isdir(dir_path):
            count = len([n for n in os.listdir(dir_path) if n[0] != "."])
            uploaded_hint.append("%s %d 个" % (category, count))
    report_lines.append("## 各分类本地落盘总量")
    report_lines.append("")
    report_lines.append("；".join(uploaded_hint))
    report_lines.append("")
    report_lines.append("上传：`node scripts/upload-cloud-assets.mjs --only <分类>` 先 dry-run 后 `--yes`。")
    report_path = pc.write_report("promilia-icons-audit-%s.md" % __import__("datetime").date.today().isoformat(),
                                  "\n".join(report_lines) + "\n")
    print("引用核对完成：本地已齐 %d，缺失 %d（%s）" % (total_ok, total_missing, "已补下载" if not args.report else "未下载，--report 模式"))
    print("报告：%s" % report_path)


if __name__ == "__main__":
    main()
