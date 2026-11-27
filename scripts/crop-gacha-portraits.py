# -*- coding: utf-8 -*-
"""把 assets/gacha-characters/images 的横版立绘裁成抽卡动画素材。

输出两套（均按 alpha 通道检测角色主体 bbox）：
- design/gacha-assets/flip/<id>.png   800x2160（10:27）主体完整居中，供小卡
- design/gacha-assets/slab/<id>.png   750x1200（10:16）填满优先：偏瘦主体贴底补顶，
  偏宽主体保高裁侧，让角色撑满角色整板
"""
from __future__ import annotations

import os

from PIL import Image

SRC = r"D:\qibo\qbxzs\assets\gacha-characters\images"
FLIP_DIR = r"D:\qibo\qbxzs\design\gacha-assets\flip"
SLAB_DIR = r"D:\qibo\qbxzs\design\gacha-assets\slab"
FLIP_SIZE = (800, 2160)         # 10:27
SLAB_SIZE = (750, 1200)         # 10:16
FLIP_MARGIN = 1.06              # 小卡：主体四周留 6% 呼吸空隙


def subject(path: str) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    bbox = im.split()[3].getbbox()
    if bbox is None:
        raise ValueError(f"全透明图：{path}")
    return im.crop(bbox)


def out_name(path: str) -> str:
    return os.path.splitext(os.path.basename(path))[0].split("_")[0] + ".png"


def make_flip(crop: Image.Image) -> Image.Image:
    cw, ch = crop.size
    target = FLIP_SIZE[0] / FLIP_SIZE[1]
    if cw / ch > target:        # 主体偏宽：以宽定高
        w = int(cw * FLIP_MARGIN)
        h = int(w / target)
    else:                       # 主体偏瘦：以高定宽
        h = int(ch * FLIP_MARGIN)
        w = int(h * target)
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    canvas.paste(crop, ((w - cw) // 2, (h - ch) // 2), crop)
    return canvas.resize(FLIP_SIZE, Image.LANCZOS)


def make_slab(crop: Image.Image) -> Image.Image:
    cw, ch = crop.size
    target = SLAB_SIZE[0] / SLAB_SIZE[1]
    if cw / ch > target:        # 偏宽：保满高、裁两侧，撑满整板
        w, h = int(ch * target), ch
        canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        canvas.paste(crop.crop(((cw - w) // 2, 0, (cw - w) // 2 + w, ch)), (0, 0))
    else:                       # 偏瘦：保满宽、贴底、顶部补透明
        w, h = cw, int(cw / target)
        canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        canvas.paste(crop, (0, h - ch), crop)
    return canvas.resize(SLAB_SIZE, Image.LANCZOS)


def main() -> None:
    os.makedirs(FLIP_DIR, exist_ok=True)
    os.makedirs(SLAB_DIR, exist_ok=True)
    for name in sorted(os.listdir(SRC)):
        if not name.lower().endswith(".png"):
            continue
        crop = subject(os.path.join(SRC, name))
        base = out_name(name)
        make_flip(crop).save(os.path.join(FLIP_DIR, base))
        make_slab(crop).save(os.path.join(SLAB_DIR, base))
        print(f"{name} -> {base} (主体 {crop.size[0]}x{crop.size[1]})")


if __name__ == "__main__":
    main()
