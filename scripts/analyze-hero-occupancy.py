# -*- coding: utf-8 -*-
"""
分析角色详情页顶部立绘（hero art）的内容占比。

背景：pkg-character/detail.vue 的 hero 图区为固定 440rpx 高、mode=aspectFit、
图底近白（theme.css .banner__img background rgba(255,255,255,0.92)）。若立绘
画布本身留白（透明 padding 或纯色边）过大，主体在页面上就显得很小。

对每张 src/static/wiki/角色/*-art.webp：
  1) 优先按 alpha 通道取内容外接框（透明 padding）；
  2) 无有效 alpha 时按四角采样的背景色距离取内容外接框（纯色边）；
  3) 计算：画布占比 / 模拟 aspectFit 装入 hero 盒后的主体显示占比 / 四侧留白；
  4) 输出建议裁剪框（像素与百分比），供后续修图参考。

用法：
  python scripts/analyze-hero-occupancy.py            # 控制台报告（按显示占比升序）
  python scripts/analyze-hero-occupancy.py --csv out  # 另存 CSV
"""
import argparse
import csv
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'src/data/generated/catalogs.json'
WIKI_RUNTIME = ROOT / 'src/data/generated/wiki-runtime.json'
STATIC = ROOT / 'src/static' / 'wiki'  # wiki-runtime 槽位路径相对 static/wiki/（H5 端本地原图档）
BANNER_W, BANNER_H = 702.0, 440.0  # hero 盒估算尺寸（rpx）：750 减左右页边距，高 440（theme.css .banner）
USER_FLAG = {'佩佩', '兰香子', '卡塔露', '星临者'}  # 用户点名的偏小角色
ALPHA_MIN = 16      # alpha 视为内容的下限
BG_DIST = 28        # 与背景色的距离阈值（0-255）


def content_mask(img: Image.Image):
    """返回 (灰度 mask 图, 背景类型)。内容=255。"""
    rgba = img.convert('RGBA')
    alpha = rgba.getchannel('A')
    hist = alpha.histogram()
    transparent = sum(hist[:ALPHA_MIN])
    if transparent > rgba.width * rgba.height * 0.01:  # 有意义的透明区
        return alpha.point(lambda a: 255 if a > ALPHA_MIN else 0), 'alpha'
    # 无透明：取四角 8x8 采样中位色当背景
    rgb = rgba.convert('RGB')
    corners = []
    for box in [(0, 0, 8, 8), (rgba.width - 8, 0, rgba.width, 8),
                (0, rgba.height - 8, 8, rgba.height), (rgba.width - 8, rgba.height - 8, rgba.width, rgba.height)]:
        region = rgb.crop(box)
        px = list(region.getdata())
        px.sort(key=lambda p: sum(p))
        corners.append(px[len(px) // 2])
    bg = tuple(sorted(c[1] for c in corners)[1] for c in range(3))  # 取中位的三通道
    bg_img = Image.new('RGB', rgb.size, bg)
    diff = ImageChops.difference(rgb, bg_img).convert('L')
    return diff.point(lambda v: 255 if v > BG_DIST else 0), 'corner'


def analyze(path: Path):
    img = Image.open(path)
    w, h = img.size
    mask, bg_type = content_mask(img)
    bbox = mask.getbbox()
    if not bbox:
        return None
    bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
    canvas_ratio = bw * bh / (w * h)
    scale = min(BANNER_W / w, BANNER_H / h)  # aspectFit：以画布为单位缩放
    sub_w, sub_h = bw * scale, bh * scale
    display_ratio = (sub_w * sub_h) / (BANNER_W * BANNER_H)  # 主体在 hero 盒内的显示占比
    return {
        'bbox': bbox,
        'canvas': (w, h),
        'bg_type': bg_type,
        'canvas_ratio': canvas_ratio,          # 内容外接框 / 画布
        'display_ratio': display_ratio,        # 模拟 hero 盒内主体显示占比
        'subject_aspect': bw / bh,
        'margins': {                           # 四侧留白占画布百分比
            'left': bbox[0] / w, 'top': bbox[1] / h,
            'right': (w - bbox[2]) / w, 'bottom': (h - bbox[3]) / h,
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--csv', dest='csv_path', default=None, help='另存 CSV 路径')
    args = parser.parse_args()

    catalog = json.loads(CATALOG.read_text(encoding='utf-8'))
    runtime = json.loads(WIKI_RUNTIME.read_text(encoding='utf-8'))
    slots = runtime['types'].get('charWiki', {})
    items = catalog['types']['charWiki']['items']

    rows = []
    for item in items:
        name = item.get('name', '?')
        art = (slots.get(item['id']) or {}).get('art')
        if not art:
            rows.append({'name': name, 'error': '无 art 槽位'})
            continue
        path = STATIC / art
        if not path.exists():
            rows.append({'name': name, 'error': f'文件缺失 {art}'})
            continue
        result = analyze(path)
        if result is None:
            rows.append({'name': name, 'error': '无内容 mask'})
            continue
        rows.append({'name': name, 'file': art.split('/')[-1], **result})

    rows = [r for r in rows if 'error' not in r] + [r for r in rows if 'error' in r]
    ranked = sorted([r for r in rows if 'error' not in r], key=lambda r: r['display_ratio'])

    print(f"hero 盒按 {int(BANNER_W)}x{int(BANNER_H)}rpx（aspectFit）模拟；显示占比=主体面积/hero盒面积\n")
    header = f"{'角色':<6} {'画布':<11} {'画布占比':>7} {'显示占比':>7} {'主体宽高比':>8} {'留白 L/T/R/B':<22} 文件"
    print(header)
    print('-' * len(header))
    for r in ranked:
        flag = ' ← 用户点名' if r['name'] in USER_FLAG else ''
        m = r['margins']
        canvas_label = f"{r['canvas'][0]}x{r['canvas'][1]}"
        print(f"{r['name']:<6} {canvas_label:<11} "
              f"{r['canvas_ratio']:>6.1%} {r['display_ratio']:>6.1%} {r['subject_aspect']:>8.2f} "
              f"{m['left']:.0%}/{m['top']:.0%}/{m['right']:.0%}/{m['bottom']:.0%}   {r['file']}{flag}")
    for r in rows:
        if 'error' in r:
            print(f"{r['name']:<6} ERROR {r['error']}")

    print('\n建议（按显示占比升序，越靠前越需要修图）：')
    for r in ranked:
        if r['display_ratio'] < 0.35 or r['name'] in USER_FLAG:
            b = r['bbox']
            w, h = r['canvas']
            print(f"  {r['name']}: 裁到 bbox=({b[0]},{b[1]},{b[2]},{b[3]})，"
                  f"即 left={b[0]/w:.0%} top={b[1]/h:.0%} right={(w - b[2])/w:.0%} bottom={(h - b[3])/h:.0%} 处裁切")

    if args.csv_path:
        with open(args.csv_path, 'w', newline='', encoding='utf-8-sig') as fh:
            writer = csv.writer(fh)
            writer.writerow(['name', 'file', 'canvas_w', 'canvas_h', 'canvas_ratio', 'display_ratio',
                             'subject_aspect', 'margin_left', 'margin_top', 'margin_right', 'margin_bottom',
                             'bbox'])
            for r in ranked:
                w, h = r['canvas']
                writer.writerow([r['name'], r['file'], w, h, f"{r['canvas_ratio']:.3f}", f"{r['display_ratio']:.3f}",
                                 f"{r['subject_aspect']:.2f}", f"{r['margins']['left']:.3f}", f"{r['margins']['top']:.3f}",
                                 f"{r['margins']['right']:.3f}", f"{r['margins']['bottom']:.3f}", r['bbox']])
        print(f"\nCSV 已保存：{args.csv_path}")


if __name__ == '__main__':
    sys.exit(main())
