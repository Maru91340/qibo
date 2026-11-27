# -*- coding: utf-8 -*-
"""
裁掉角色详情页 hero 立绘的透明留白，让主体在 aspectFit 图区里显示更大。

配套 scripts/analyze-hero-occupancy.py（先跑分析确认，再跑本脚本修图）。
原理：hero 图区是 aspectFit（theme.css .banner 高 440rpx），裁掉画布四周的
透明 padding 后，主体在同样的显示框里按比例放大，无需改任何代码/样式。

安全措施：
  - 默认预演（--dry-run），只打印每张图的裁剪计划，不写盘；
  - --apply 才真正写盘，且写盘前把原图备份到 .backup/hero-art/；
  - 裁剪保留 pad 比例的内容边距（默认 4%），避免主体顶满显局促；
  - 只处理透明留白超阈值的图，其余跳过（满幅图天然跳过）。

用法：
  python scripts/trim-hero-art.py                 # 预演
  python scripts/trim-hero-art.py --apply         # 备份后写盘
  python scripts/trim-hero-art.py --pad 0.04 --threshold 0.90 --apply
"""
import argparse
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'src/data/generated/catalogs.json'
WIKI_RUNTIME = ROOT / 'src/data/generated/wiki-runtime.json'
STATIC = ROOT / 'src/static' / 'wiki'
BACKUP = ROOT / '.backup' / 'hero-art'          # 在 src 外，不会被打进小程序包
ALPHA_MIN = 16


def content_bbox(img: Image.Image):
    """内容外接框：(l,t,r,b) 或 None。仅按 alpha（hero art 均为带透明通道的立绘）。"""
    alpha = img.convert('RGBA').getchannel('A')
    if sum(alpha.histogram()[:ALPHA_MIN]) < img.width * img.height * 0.01:
        return None  # 无有效透明区（满幅图），交给 analyze 脚本确认
    return alpha.point(lambda a: 255 if a > ALPHA_MIN else 0).getbbox()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pad', type=float, default=0.04, help='裁后保留的内容边距（占画布最大边比例，默认 0.04）')
    parser.add_argument('--threshold', type=float, default=0.90, help='画布占比低于该值的图才处理（默认 0.90）')
    parser.add_argument('--apply', action='store_true', help='真正写盘（默认预演）')
    args = parser.parse_args()

    catalog = json.loads(CATALOG.read_text(encoding='utf-8'))
    runtime = json.loads(WIKI_RUNTIME.read_text(encoding='utf-8'))
    slots = runtime['types'].get('charWiki', {})
    items = catalog['types']['charWiki']['items']

    plan, skipped, errors = [], [], []
    for item in items:
        name = item.get('name', '?')
        art = (slots.get(item['id']) or {}).get('art')
        if not art:
            skipped.append((name, '无 art 槽位'))
            continue
        path = STATIC / art
        if not path.exists():
            errors.append((name, f'文件缺失 {art}'))
            continue
        img = Image.open(path)
        w, h = img.size
        canvas_ratio = 1.0
        bbox = content_bbox(img)
        if bbox:
            canvas_ratio = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) / (w * h)
        if canvas_ratio >= args.threshold:
            skipped.append((name, f'画布占比 {canvas_ratio:.0%} 已达标'))
            continue
        if not bbox:
            skipped.append((name, '无透明留白可裁（满幅/纯色边）'))
            continue
        # pad：四周各留内容边距，clamp 到画布内
        pad = round(args.pad * max(w, h))
        l = max(0, bbox[0] - pad)
        t = max(0, bbox[1] - pad)
        r = min(w, bbox[2] + pad)
        b = min(h, bbox[3] + pad)
        if (r - l) >= w and (b - t) >= h:
            skipped.append((name, '裁剪框未小于画布'))
            continue
        plan.append({'name': name, 'path': path, 'size': (w, h), 'crop': (l, t, r, b),
                     'before': canvas_ratio, 'after': (r - l) * (b - t) / (w * h)})

    print(f"待处理 {len(plan)} 张 / 跳过 {len(skipped)} / 错误 {len(errors)}（pad={args.pad}, threshold={args.threshold:.0%}）\n")
    for p in plan:
        w, h = p['size']
        l, t, r, b = p['crop']
        print(f"  {p['name']:<6} {w}x{h} → 裁 ({l},{t},{r},{b}) 输出 {r-l}x{b-t}，画布占比 {p['before']:.0%} → {p['after']:.0%}")
    for name, why in skipped:
        print(f"  [跳过] {name}: {why}")
    for name, why in errors:
        print(f"  [错误] {name}: {why}")

    if not plan:
        return
    if not args.apply:
        print('\n预演结束，未写盘。确认后加 --apply 执行。')
        return

    BACKUP.mkdir(parents=True, exist_ok=True)
    print()
    for p in plan:
        backup_path = BACKUP / p['path'].name
        if not backup_path.exists():
            shutil.copy2(p['path'], backup_path)
        img = Image.open(p['path'])
        cropped = img.convert('RGBA').crop(p['crop'])
        cropped.save(p['path'], 'WEBP', quality=90, method=6)
        print(f"  [已写入] {p['name']}: {p['path'].name}（备份：{backup_path.relative_to(ROOT)}）")
    print(f"\n完成。H5 端刷新即生效；微信端图片走 cloud:// images/wiki/，需后续用 upload-cloud-assets 同步后才生效。")


if __name__ == '__main__':
    sys.exit(main())
