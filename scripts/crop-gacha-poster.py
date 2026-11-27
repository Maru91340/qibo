#!/usr/bin/env python3
"""生成抽卡卡池背景图（`src/pkg-gacha/static/peach-scene-clean.jpg`）。

源图 `design/gacha-assets/src/peach-scene.jpg` 是 2340×1080（2.167:1）的官方海报，
但它不是一整张画，而是「三段拼的」（逐列量过，方差为 0）：
  - x 0~400    ：**纯 #282433 硬边填充**，不是画出来的暗角
  - x 400~1940 ：真正的内容（小玉本体 + 右侧巨大的眼部特写 + 渐隐）
  - x 1940~2340：纯 #f9f8f4 奶白填充

放进卡池页（横屏 2.16:1，`aspectFill` 铺满）时，左边那 400px 就是屏幕上约 17%
（844 宽 ≈ 144px）的一条死黑，压在卡池列表下面，看着像「留白/黑边」。

为什么不能直接裁掉——两个硬约束：
  1. 人物耳朵尖在 y=0、裙摆在 y=1079，**上下都是贴边的，一竖裁就切掉**；
  2. 内容区只有 1940 宽（1.796:1），裁掉左带后铺满 2.16 要么竖裁切人，
     要么让画面放大约 20%、把人物整个推到卡池列表下面（实测卡片会压住脸）。

所以默认做法是把左带「补成画面的一部分」，而不是留一条黑：
  1. 先清掉左上角「蓝色星原」官方 logo（水印坐标 444~626 落在内容区里）。
  2. 镜像 x 400~1600 的镜像块贴回左带（右缘正好落在 x=400，接缝天然连续）。
  3. 三段渐进景深（28 / 56 / 92）叠加，越靠左越虚，接缝处退化成原图，
     左带变成人物自身的散景延伸；同时降饱和到 0.86、提亮 1.04，避免发脏。
  4. 画幅保持 2340×1080，`aspectFill` 不裁上下，人物和标题都不动位置。

模式：
    --mode dof    默认，左带补成渐进散景（黑边消失，构图不变）
    --mode shift  硬裁左带，右侧用取色补回原宽（黑边消失，但人物会滑到列表下）
    --mode keep   保持原画幅（旧行为，左侧仍是死黑）

用法：
    python scripts/crop-gacha-poster.py
    python scripts/crop-gacha-poster.py --mode shift
    python scripts/crop-gacha-poster.py --dry-run
输出：
    src/pkg-gacha/static/peach-scene-clean.jpg
"""

import argparse
import pathlib
import sys

try:
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
except ImportError:  # pragma: no cover
    sys.exit("缺少 Pillow，请先执行：python -m pip install pillow")

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "design/gacha-assets/src/peach-scene.jpg"
OUT = ROOT / "src/pkg-gacha/static/peach-scene-clean.jpg"

JPEG_QUALITY = 90

# 左上角「蓝色星原」logo（源图像素坐标）
WATERMARK_BOX = (444, 42, 626, 118)
WATERMARK_DONOR_DY = 120  # 供体：同 x 范围、整体下移 120px 的纯暗背景
WATERMARK_FEATHER = 6     # 边缘羽化，避免硬边
RING_INSET = 4            # 取框外这圈像素估亮度，用来对齐供体色阶

# 左侧纯色填充带检测
FLAT_TOL = 6
FLAT_RATIO = 0.9
BAND_MAX_RATIO = 0.35

# 渐进景深：由内到外（半径, 遮罩右界）
DOF_LAYERS = ((28, 560), (56, 420), (92, 300))
DOF_MIRROR_W = 1200   # 参与镜像的内容宽度
DOF_BRIGHT = 1.04
DOF_COLOR = 0.86
# 右侧取色延伸的交叉淡入宽度
SEAM_FADE = 120


def _mean_rgb(px, box):
    x0, y0, x1, y1 = box
    total = [0, 0, 0]
    n = 0
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = px[x, y]
            total[0] += p[0]
            total[1] += p[1]
            total[2] += p[2]
            n += 1
    return tuple(v / n for v in total) if n else (0.0, 0.0, 0.0)


def clean_watermark(im):
    """用下方同色暗背景克隆掉左上角的水印文字。"""
    im = im.copy()
    x0, y0, x1, y1 = WATERMARK_BOX
    w, h = x1 - x0, y1 - y0
    donor_box = (x0, y0 + WATERMARK_DONOR_DY, x1, y1 + WATERMARK_DONOR_DY)
    patch = im.crop(donor_box)

    # 海报背景有极淡的上下渐变：按框外上下两条像素的均值对齐供体色阶
    px_src = im.load()
    top_strip = (x0, max(0, y0 - RING_INSET), x1, y0)
    bottom_strip = (x0, y1, x1, min(im.height, y1 + RING_INSET))
    target = tuple(
        (_mean_rgb(px_src, top_strip)[i] + _mean_rgb(px_src, bottom_strip)[i]) / 2
        for i in range(3)
    )
    donor_mean = _mean_rgb(px_src, donor_box)
    delta = tuple(target[i] - donor_mean[i] for i in range(3))
    if any(abs(d) > 1 for d in delta):
        px_patch = patch.load()
        for y in range(h):
            for x in range(w):
                p = px_patch[x, y]
                px_patch[x, y] = tuple(
                    max(0, min(255, int(round(p[i] + delta[i])))) for i in range(3)
                )

    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            edge = min(x, y, w - 1 - x, h - 1 - y)
            if edge < WATERMARK_FEATHER:
                mpx[x, y] = int(255 * (edge + 1) / (WATERMARK_FEATHER + 1))
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))

    im.paste(patch, (x0, y0), mask)
    return im


def detect_left_band(im):
    """返回左侧纯色填充带的宽度（像素）；0 表示没有填充带。"""
    w, h = im.size
    px = im.load()
    base = px[1, 1]
    limit = int(w * BAND_MAX_RATIO)
    rows = range(0, h, 8)
    need = len(rows) * FLAT_RATIO

    def flat_col(x):
        hit = 0
        for y in rows:
            p = px[x, y]
            if abs(p[0] - base[0]) + abs(p[1] - base[1]) + abs(p[2] - base[2]) <= FLAT_TOL:
                hit += 1
        return hit >= need

    band = 0
    while band < limit and flat_col(band):
        band += 1
    return band


def _ramp(w, h, x1):
    """左实右透的水平渐变遮罩（1 → 0 于 x1 处）。"""
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for x in range(0, min(w, x1)):
        v = int(255 * (x1 - x) / x1)
        for y in range(h):
            mp[x, y] = v
    return mask


def fill_dof(im, band):
    """把左带补成人物自身的渐进散景：黑边消失，构图和人物位置都不动。"""
    w, h = im.size
    strip = im.crop((band, 0, min(w, band + DOF_MIRROR_W), h)).transpose(Image.FLIP_LEFT_RIGHT)
    ext = im.copy()
    ext.paste(strip, (band - strip.size[0], 0))
    ext = ImageEnhance.Brightness(ext).enhance(DOF_BRIGHT)
    ext = ImageEnhance.Color(ext).enhance(DOF_COLOR)

    out = im.copy()
    for radius, right in DOF_LAYERS:
        layer = ext.filter(ImageFilter.GaussianBlur(radius))
        out = Image.composite(layer, out, _ramp(w, h, right))
    return out


def fill_right(im, band, seam_fade=SEAM_FADE):
    """硬裁左带，右侧用取色延伸补回原宽（右端本来就是纯奶白）。"""
    w, h = im.size
    art = im.crop((band, 0, w, h))
    out = Image.new("RGB", (w, h))
    out.paste(art, (0, 0))
    aw = art.size[0]
    if aw >= w:
        return out

    apx = art.load()
    acc = [0, 0, 0]
    n = 0
    for x in range(max(0, aw - 4), aw):
        for y in range(0, h, 12):
            p = apx[x, y]
            acc[0] += p[0]
            acc[1] += p[1]
            acc[2] += p[2]
            n += 1
    color = tuple(int(round(v / n)) for v in acc)
    out.paste(Image.new("RGB", (w - aw, h), color), (aw, 0))

    if seam_fade > 0 and aw > seam_fade:
        fade = out.crop((aw - seam_fade, 0, aw, h))
        solid = Image.new("RGB", (seam_fade, h), color)
        mask = Image.new("L", (seam_fade, h), 0)
        dm = ImageDraw.Draw(mask)
        for i in range(seam_fade):
            dm.line([(i, 0), (i, h)], fill=int(255 * (i / (seam_fade - 1))))
        out.paste(Image.composite(solid, fade, mask), (aw - seam_fade, 0))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="生成抽卡卡池背景图")
    parser.add_argument("--dry-run", action="store_true", help="只打印参数，不写文件")
    parser.add_argument("--keep-watermark", action="store_true", help="保留左上角「蓝色星原」logo")
    parser.add_argument(
        "--mode",
        choices=("dof", "shift", "keep"),
        default="dof",
        help="dof=左带补渐进散景（默认）；shift=硬裁左带并补宽；keep=保持原画幅",
    )
    args = parser.parse_args()

    if not SRC.exists():
        sys.exit(f"源图不存在：{SRC}")

    with Image.open(SRC) as im:
        im = im.convert("RGB")
        if not args.keep_watermark:
            im = clean_watermark(im)

        w, h = im.size
        band = detect_left_band(im) if args.mode != "keep" else 0

        if args.mode == "dof" and band > 0:
            out = fill_dof(im, band)
            desc = f"左带 {band}px 补渐进散景"
        elif args.mode == "shift" and band > 0:
            out = fill_right(im, band)
            desc = f"硬裁左侧 {band}px，右侧取色补回 {band}px"
        else:
            out = im.copy()
            desc = "保持原画幅"

        print(
            f"源图 {w}x{h} → {desc} → {out.size[0]}x{out.size[1]}"
            f"（{out.size[0] / out.size[1]:.3f}:1）"
            f"{'，已清理水印' if not args.keep_watermark else '，保留水印'}"
        )
        if args.dry_run:
            return 0

        OUT.parent.mkdir(parents=True, exist_ok=True)
        out.save(OUT, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)

    print(f"已生成 {OUT.relative_to(ROOT)}（{OUT.stat().st_size / 1024:.1f} KiB）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
