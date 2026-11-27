# -*- coding: utf-8 -*-
"""M1 数据管线：从 ap-map 站点存档生成小程序地图数据与静态资源。

产出：
  src/pages-explore/map/regions.js     区域配置 + 分类 + 子类元数据（全量共享，体积小）
  src/pages-explore/map/markers-<rid>.js 索引档点位（字典编码：名称/图标/描述去重）
  src/static/map/<code>_z2.webp    4 区域 z2 整图底图（微信端由 prune-package-assets.mjs 剥离，走云存储）
  src/static/map/icons/*.webp      Boss 等 individual 图标（64px 重压缩）
  src/static/map/sprites/*.png     (大类-子类) 精灵帧（来自站点 spritesheet）
  scripts/map-coords-fixture.json  坐标换算测试锚点（真实站点点位）

用法：
  python scripts/build-map-data.py                       # 默认源 D:\\qibo\\ap-map-analysis
  python scripts/build-map-data.py --src <ap-map-analysis 路径>

来源约定（与 docs/地图功能_ap-map站点分析与实施计划_2026-11-24.md 一致）：
  <src>/site-data/markers_*.json        站点全量点位（download_resources.py 产物）
  <src>/site-data/index-Dl2u3i7_.js     站点 JS（提取 et 精灵帧/子类元数据）
  <src>/site-data/marker_categories.json
  <src>/site-icons/*.webp               individual 图标存档（部分为 HTML 兜底页，需魔数校验）
  <src>/site-assets/spritesheet.webp    站点精灵图
  <src>/demo/images/<code>_z2.webp      已拼合的 z2 底图（缺省时从 site-tiles 现拼）
"""
import argparse
import json
import os
import re
import struct
import sys

from PIL import Image

REPO = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

REGIONS = {
    100: {"code": "100000", "name": "新芽山谷", "en": "Thalassa Valley", "img": "100000_z2.webp",
          "origW": 8192, "imgSize": 2048, "scale": 3.90095238, "originX": 11, "originZ": -44,
          "rotation": 0},
    101: {"code": "101000", "name": "弗利斯城邦", "en": "Felis Archipelagos", "img": "101000_z2.webp",
          "origW": 8192, "imgSize": 2048, "scale": 3.2768, "originX": 600, "originZ": 600,
          "rotation": 0},
    200: {"code": "200000", "name": "夏露露村", "en": "Chalulu Village", "img": "200000_z2.webp",
          "origW": 2048, "imgSize": 2048, "scale": 5.85142857, "originX": 20, "originZ": -2.2894,
          "rotation": 180},
    701: {"code": "701001", "name": "家园海岛", "en": "Homeland Sky Island", "img": "701001_z2.webp",
          "origW": 8192, "imgSize": 2048, "scale": 11.70285714, "originX": 0, "originZ": 0,
          "rotation": 90},
}

CATS = [
    {"t": 1, "name": "星脉传送", "color": "#38bdf8"},
    {"t": 3, "name": "每日随机宝箱", "color": "#f59e0b"},
    {"t": 4, "name": "星律神瞳", "color": "#a855f7"},
    {"t": 5, "name": "奇波体系", "color": "#10b981"},
    {"t": 6, "name": "首领强敌", "color": "#ef4444"},
    {"t": 7, "name": "解谜挑战", "color": "#06b6d4"},
    {"t": 8, "name": "生活采集", "color": "#84cc16"},
    {"t": 9, "name": "功能设施", "color": "#ec4899"},
]
CAT_NAMES = {c["t"]: c["name"] for c in CATS}


def is_webp(path):
    """魔数校验：站点部分 individual 图标 URL 返回 HTML 兜底页，不能只看扩展名。"""
    try:
        with open(path, "rb") as f:
            head = f.read(16)
        return head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    except OSError:
        return False


def parse_site_js(js_text):
    """从站点主 JS 提取 et 子类元数据（帧/默认可见）与 ax 具名帧。"""
    subs = {}
    # et 条目含嵌套 frame:{...}，允许一层嵌套花括号
    for m in re.finditer(r'"(\d+-\d+)":\{((?:[^{}]|\{[^{}]*\})*)\}', js_text):
        key, body = m.group(1), m.group(2)
        if not re.match(r'^\d+-\d+$', key) or ('categoryId' not in body and 'frame' not in body):
            continue  # 跳过同名结构的其它对象（如每日宝箱 groupId 条目）
        name = re.search(r'name:"([^"]+)"', body)
        color = re.search(r'color:"([^"]+)"', body)
        dv = re.search(r'defaultVisible:(!0|!1)', body)
        hidden = re.search(r'hidden:!0', body)
        frame = re.search(r'frame:\{x:(\d+),y:(\d+),w:(\d+),h:(\d+)\}', body)
        entry = {
            "name": name.group(1) if name else None,
            "color": color.group(1) if color else None,
            "def": 1 if (dv and dv.group(1) == "!0") else 0,
            "hidden": bool(hidden),
        }
        if frame:
            entry["frame"] = [int(g) for g in frame.groups()]
        subs[key] = entry
    named = {}
    for m in re.finditer(r'(tex_icon_[a-z0-9_]+):\{x:(\d+),y:(\d+),w:(\d+),h:(\d+)\}', js_text):
        named[m.group(1)] = [int(g) for g in m.groups()[1:]]
    return subs, named


def dict_index(d, value):
    if value not in d:
        d[value] = len(d)
    return d[value]


def emit_js(path, expr):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(expr)
        f.write("\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=r"D:\qibo\ap-map-analysis")
    ap.add_argument("--d-len", type=int, default=80, help="点位描述截断长度（0=不含描述）")
    ap.add_argument("--icon-px", type=int, default=64)
    ap.add_argument("--skip-assets", action="store_true", help="只生成数据，不复制图片/图标")
    args = ap.parse_args()

    site_data = os.path.join(args.src, "site-data")
    site_icons = os.path.join(args.src, "site-icons")
    site_assets = os.path.join(args.src, "site-assets")
    demo_imgs = os.path.join(args.src, "demo", "images")
    site_tiles = os.path.join(args.src, "site-tiles")

    out_data = os.path.join(REPO, "src", "pages-explore", "map")
    out_static = os.path.join(REPO, "src", "static", "map")
    os.makedirs(out_data, exist_ok=True)
    os.makedirs(out_static, exist_ok=True)

    with open(os.path.join(site_data, "marker_categories.json"), encoding="utf-8") as f:
        raw_cats = json.load(f)
    cat_icon = {c["id"]: c["icon"] for c in raw_cats}
    with open(os.path.join(site_data, "index-Dl2u3i7_.js"), encoding="utf-8", errors="replace") as f:
        js_text = f.read()
    subs_meta, named_frames = parse_site_js(js_text)

    # ---- 共享 regions.js ----
    submeta = {}
    for key, e in subs_meta.items():
        t = int(key.split("-")[0])
        if t not in CAT_NAMES:
            continue  # 隐藏类(2 宝箱/未实装)不在分类色板里时也保留，供图层树展示
        submeta[key] = {"n": e["name"], "c": e["color"], "d": e["def"], "h": 1 if e["hidden"] else 0}
    regions_cfg = {}
    for rid, cfg in REGIONS.items():
        regions_cfg[str(rid)] = {k: cfg[k] for k in ("code", "name", "en", "img", "imgSize", "origW", "scale", "originX", "originZ", "rotation")}
    emit_js(os.path.join(out_data, "regions.js"),
            "// 由 scripts/build-map-data.py 生成：区域配置/分类/子类元数据（站点 ap-map v0.3.0，见 docs/地图功能*.md）\n"
            "export const MAP_REGIONS = " + json.dumps(regions_cfg, ensure_ascii=False, separators=(",", ":")) + ";\n"
            "export const MAP_CATS = " + json.dumps(CATS, ensure_ascii=False, separators=(",", ":")) + ";\n"
            "export const MAP_SUBMETA = " + json.dumps(submeta, ensure_ascii=False, separators=(",", ":")) + ";\n")

    # ---- 点位索引档（数组行 + 二次字典编码，schema 见 src/pages-explore/map/decode.js）----
    fixture = []
    report = {}
    icon_used = set()
    for rid, cfg in REGIONS.items():
        with open(os.path.join(site_data, f"markers_{rid}.json"), encoding="utf-8") as f:
            raw = json.load(f)
        ratio = cfg["imgSize"] / cfg["origW"]
        names, icons, dtexts, strs = {}, {}, {}, {}
        rows = []
        for m in raw:
            ex = m.get("extra") or {}
            icon = m.get("icon") or cat_icon.get(m["t"], "")
            ii = dict_index(icons, icon) if icon else -1
            if icon:
                icon_used.add(icon)
            bi = dict_index(icons, m["iconBg"]) if m.get("iconBg") else -1
            if m.get("iconBg"):
                icon_used.add(m["iconBg"])
            d = (m.get("d") or "").strip()
            di = dict_index(dtexts, d[:args.d_len]) if (args.d_len > 0 and d) else -1
            # extra 压缩：数值键直存；字符串键全部入 strs 字典；petName/bookName 入 names
            e = {}
            for k in ("itemId", "enemyId", "petId", "posId", "spawnerId"):
                if k in ex:
                    e[k] = ex[k]
            for src_k, out_k in (("rarity", "r"), ("recommendLevel", "rl")):
                if src_k in ex:
                    e[out_k] = ex[src_k]
            if "element" in ex:
                e["el"] = dict_index(strs, str(ex["element"]))
            if "probability" in ex:
                e["p"] = ex["probability"]
            for src_k, out_k in (("gatherTypeName", "gi"), ("tag", "tg"), ("timeLabel", "ti"),
                                 ("nestType", "nt"), ("npcTitle", "ct"), ("author", "au"), ("areaName", "an")):
                if src_k in ex:
                    e[out_k] = dict_index(strs, str(ex[src_k]))
            for src_k, out_k in (("petName", "pn"), ("bookName", "bn")):
                if src_k in ex:
                    e[out_k] = dict_index(names, str(ex[src_k]))
            row = [
                m["id"], m["t"], m.get("sub"),
                round(m["wx"], 2), round(m["wz"], 2),
                round(m["wy"], 1) if m.get("wy") is not None else None,
                int(round(m["x"] * ratio * 10)), int(round(m["y"] * ratio * 10)),
                dict_index(names, m["n"]), ii, bi, di,
                e if e else None,
            ]
            rows.append(row)
        # 测试锚点：每区域取 2 个有代表性的点（首个 + 名称最长的）
        inv_names = {ni: n for n, ni in names.items()}
        longest_ni = max(inv_names, key=lambda ni: len(inv_names[ni])) if inv_names else None
        pick = next((i for i, r in enumerate(rows) if r[8] == longest_ni), None)
        chosen = ({0} | ({pick} if pick is not None else set())) if rows else set()
        for idx in sorted(chosen):
            r = rows[idx]
            fixture.append({"rid": rid, "x": r[6] / 10, "y": r[7] / 10,
                            "expectWx": r[3], "expectWz": r[4], "name": inv_names[r[8]]})

        mod = {"rid": rid, "names": list(names), "icons": list(icons), "dtexts": list(dtexts),
               "strs": list(strs), "rows": rows}
        path = os.path.join(out_data, f"markers-{rid}.js")
        emit_js(path, "// 由 scripts/build-map-data.py 生成（索引档：数组行 schema 见 decode.js）\nexport default "
                + json.dumps(mod, ensure_ascii=False, separators=(",", ":")))
        report[f"markers-{rid}.js"] = os.path.getsize(path)
        print(f"{rid} {cfg['name']}: {len(rows)} 点, 名称 {len(names)}, 图标 {len(icons)}, 描述 {len(dtexts)}, 通用串 {len(strs)}")

    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "map-coords-fixture.json"), "w", encoding="utf-8") as f:
        json.dump(fixture, f, ensure_ascii=False, indent=1)

    if args.skip_assets:
        print("跳过静态资源复制")
    else:
        # ---- z2 底图 ----
        for rid, cfg in REGIONS.items():
            dst = os.path.join(out_static, cfg["img"])
            src = os.path.join(demo_imgs, cfg["img"])
            if os.path.exists(src):
                with open(src, "rb") as a, open(dst, "wb") as b:
                    b.write(a.read())
            else:
                # 从瓦片现拼（z2 = 4x4 张 512px）
                n, tw = 4, 512
                full = Image.new("RGB", (tw * n, tw * n), (15, 23, 42))
                for gx in range(n):
                    for gy in range(n):
                        p = os.path.join(site_tiles, cfg["code"], "2", f"{gx}_{gy}.webp")
                        if os.path.exists(p):
                            full.paste(Image.open(p).convert("RGB"), (gx * tw, gy * tw))
                full.save(dst, "WEBP", quality=80, method=6)
            report[cfg["img"]] = os.path.getsize(dst)

        # ---- spritesheet 精灵帧 ----
        spr_dir = os.path.join(out_static, "sprites")
        os.makedirs(spr_dir, exist_ok=True)
        sheet_path = os.path.join(site_assets, "spritesheet.webp")
        if os.path.exists(sheet_path):
            sheet = Image.open(sheet_path).convert("RGBA")
            total_spr = 0
            for key, e in subs_meta.items():
                fr = e.get("frame")
                if not fr:
                    continue
                x, y, w, h = fr
                out = os.path.join(spr_dir, f"s-{key}.png")
                sheet.crop((x, y, x + w, y + h)).save(out)
                total_spr += os.path.getsize(out)
            for name, (x, y, w, h) in named_frames.items():
                out = os.path.join(spr_dir, f"n-{name}.png")
                sheet.crop((x, y, x + w, y + h)).save(out)
                total_spr += os.path.getsize(out)
            report["sprites/"] = total_spr

        # ---- individual 图标（魔数校验 + 64px 重压缩）----
        ico_dir = os.path.join(out_static, "icons")
        os.makedirs(ico_dir, exist_ok=True)
        ok = bad = 0
        total_ico = 0
        for name in sorted(icon_used):
            src = os.path.join(site_icons, f"{name}.webp")
            if not is_webp(src):
                bad += 1
                continue
            im = Image.open(src).convert("RGBA")
            if max(im.size) > args.icon_px:
                sc = args.icon_px / max(im.size)
                im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.LANCZOS)
            out = os.path.join(ico_dir, f"{name}.webp")
            im.save(out, "WEBP", quality=80, method=6)
            total_ico += os.path.getsize(out)
            ok += 1
        report["icons/"] = total_ico
        print(f"图标: 有效 {ok}, 无效剔除 {bad}")

    print("\n==== 体积报告 ====")
    data_total = sum(v for k, v in report.items() if k.startswith("markers") or k in ("regions.js",))
    asset_total = sum(v for k, v in report.items() if not k.startswith("markers") and k != "regions.js")
    for k, v in sorted(report.items()):
        print(f"  {k}: {v/1024:.1f} KB")
    print(f"  数据合计(src/pages-explore/map): {data_total/1024:.0f} KB  → 微信端计入分包（预算 2048KB，{'OK' if data_total < 1.8*1024*1024 else '超出'}）")
    print(f"  静态合计(src/static/map): {asset_total/1024:.0f} KB  → H5 本地；微信端由 prune-package-assets.mjs 剥离走云存储")


if __name__ == "__main__":
    sys.exit(main())
