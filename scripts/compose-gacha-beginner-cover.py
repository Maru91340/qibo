# -*- coding: utf-8 -*-
"""合成新手观测卡池的横版主视觉。

用法：python -B scripts/compose-gacha-beginner-cover.py
产物：design/gacha-assets/beginner-cover.png
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
IMAGE_DIR = ROOT / "assets" / "gacha-characters" / "images"
OUTPUT = ROOT / "design" / "gacha-assets" / "beginner-cover.png"
WIDTH, HEIGHT = 1920, 1080


def find_character(character_id: str) -> Path:
    """按角色编号找到本地透明立绘。"""
    matches = sorted(IMAGE_DIR.glob(character_id + "_*.png"))
    if not matches:
        raise FileNotFoundError(f"缺少角色图片：{character_id}")
    return matches[0]


def crop_transparent_art(image: Image.Image, character_id: str) -> Image.Image:
    """裁掉透明留白，保留角色主体。"""
    alpha = image.getchannel("A")
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError(f"角色图片没有可见内容：{character_id}")
    margin_x = max(18, round(image.width * 0.018))
    margin_y = max(18, round(image.height * 0.018))
    left, top, right, bottom = bounds
    return image.crop(
        (
            max(0, left - margin_x),
            max(0, top - margin_y),
            min(image.width, right + margin_x),
            min(image.height, bottom + margin_y),
        )
    )


def resize_to_height(image: Image.Image, target_height: int) -> Image.Image:
    """按目标高度等比缩放角色立绘。"""
    target_width = round(image.width * target_height / image.height)
    return image.resize((target_width, target_height), Image.Resampling.LANCZOS)


def feather_edges(image: Image.Image, radius: int = 90) -> Image.Image:
    """给素材边缘增加轻微透明羽化，消除拼接痕迹。"""
    width, height = image.size
    edge = Image.new("L", (width, height), 255)
    pixels = edge.load()
    for y in range(height):
        for x in range(width):
            distance = min(x, y, width - 1 - x, height - 1 - y)
            pixels[x, y] = min(255, round(distance * 255 / radius))
    image.putalpha(ImageChops.multiply(image.getchannel("A"), edge))
    return image


def make_background() -> Image.Image:
    """生成参考图的紫灰到薄荷白渐变背景。"""
    image = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 255))
    pixels = image.load()
    left = (64, 57, 87)
    middle = (185, 211, 204)
    right = (249, 247, 239)
    for x in range(WIDTH):
        ratio = x / (WIDTH - 1)
        if ratio < 0.52:
            amount = ratio / 0.52
            color = tuple(round(left[i] * (1 - amount) + middle[i] * amount) for i in range(3))
        else:
            amount = (ratio - 0.52) / 0.48
            color = tuple(round(middle[i] * (1 - amount) + right[i] * amount) for i in range(3))
        for y in range(HEIGHT):
            shade = round(10 * (1 - y / HEIGHT))
            pixels[x, y] = tuple(min(255, channel + shade) for channel in color) + (255,)

    glow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    draw.ellipse((570, -290, 1770, 900), fill=(231, 255, 244, 104))
    draw.ellipse((1120, 220, 2140, 1270), fill=(255, 255, 250, 122))
    draw.ellipse((-460, 610, 810, 1450), fill=(46, 48, 85, 64))
    image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(92)))
    return image


def paste_character(canvas: Image.Image, character_id: str, target_height: int, position: tuple[int, int]) -> None:
    """缩放一名角色并放到指定位置。"""
    source = Image.open(find_character(character_id)).convert("RGBA")
    art = resize_to_height(crop_transparent_art(source, character_id), target_height)
    art = feather_edges(art)
    canvas.alpha_composite(art, position)


def add_finish(canvas: Image.Image) -> None:
    """增加薄雾、星点和右侧淡出，给标题留出干净区域。"""
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    pixels = overlay.load()
    for y in range(HEIGHT):
        for x in range(WIDTH):
            right = max(0, min(1, (x - 1130) / 790))
            bottom = max(0, min(1, (y - 760) / 320))
            amount = right * 0.72 + bottom * 0.16
            pixels[x, y] = (251, 249, 240, round(amount * 220))
    canvas.alpha_composite(overlay)

    decoration = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(decoration)
    for x, y, radius, alpha in [(170, 170, 3, 150), (400, 260, 2, 120), (1100, 142, 3, 110), (1480, 208, 2, 130), (1760, 320, 3, 100)]:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=(235, 249, 226, alpha))
    canvas.alpha_composite(decoration)


def main() -> None:
    """按艾妮丝在左、阿比在右的层级生成新手池主图。"""
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    canvas = make_background()
    # 艾妮丝作为左侧主角色，比例略大并向画面下方延伸。
    paste_character(canvas, "112002", 1110, (-150, 15))
    # 阿比作为右侧陪伴角色，缩小后垂直居中。
    paste_character(canvas, "107003", 745, (820, 180))
    add_finish(canvas)
    canvas.convert("RGB").save(OUTPUT, "PNG", optimize=True)
    print(f"已生成：{OUTPUT}（{WIDTH} × {HEIGHT}）")


if __name__ == "__main__":
    main()
