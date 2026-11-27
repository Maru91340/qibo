"""使用本地角色透明立绘合成常驻卡池封面。

用法：python -B scripts/compose-gacha-standard-cover.py
产物：assets/gacha-characters/standard-cover.png
"""

from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
IMAGE_DIR = ROOT / "assets" / "gacha-characters" / "images"
OUTPUT = ROOT / "assets" / "gacha-characters" / "standard-cover.png"
WIDTH, HEIGHT = 1920, 1080


def find_character(character_id):
    """按角色编号查找采集目录中的本地立绘。"""
    matches = sorted(IMAGE_DIR.glob(character_id + "_*.png"))
    if not matches:
        raise FileNotFoundError("缺少角色图片：" + character_id)
    return matches[0]


def crop_transparent_art(image, character_id):
    """按透明通道裁出角色主体，保留少量羽翼和服装边缘。"""
    alpha = image.getchannel("A")
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError("角色图片没有可见内容：" + character_id)
    if character_id == "109002":
        return image.crop((280, 380, 1850, 1900))
    if character_id == "111001":
        return image.crop((620, 0, 2250, 1900))
    left, top, right, bottom = bounds
    margin_x = max(18, int(image.width * 0.018))
    margin_y = max(18, int(image.height * 0.018))
    bounds = (
        max(0, left - margin_x),
        max(0, top - margin_y),
        min(image.width, right + margin_x),
        min(image.height, bottom + margin_y),
    )
    return image.crop(bounds)


def resize_to_height(image, target_height):
    """按目标高度等比缩放立绘。"""
    width = round(image.width * target_height / image.height)
    return image.resize((width, target_height), Image.Resampling.LANCZOS)


def feather_edges(image, radius=100):
    """羽化原图四边，消除角色大图自带背景的矩形接缝。"""
    width, height = image.size
    edge = Image.new("L", (width, height), 255)
    pixels = edge.load()
    for y in range(height):
        for x in range(width):
            distance = min(x, y, width - 1 - x, height - 1 - y)
            pixels[x, y] = min(255, round(distance * 255 / radius))
    alpha = ImageChops.multiply(image.getchannel("A"), edge)
    image.putalpha(alpha)
    return image


def paste_shadow(canvas, image, position, blur=22, opacity=75):
    """在角色下方添加柔和投影，帮助前后层次分离。"""
    alpha = image.getchannel("A").filter(ImageFilter.GaussianBlur(blur))
    alpha = alpha.point(lambda value: value * opacity // 255)
    shadow = Image.new("RGBA", image.size, (18, 35, 66, 0))
    shadow.putalpha(alpha)
    shadow_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shadow_layer.alpha_composite(shadow, (position[0] + 12, position[1] + 28))
    canvas.alpha_composite(shadow_layer)


def paste_character(canvas, character_id, target_height, position, front=True, opacity=255):
    """载入一名角色、缩放后放入指定层级和位置。"""
    source = Image.open(find_character(character_id)).convert("RGBA")
    art = resize_to_height(crop_transparent_art(source, character_id), target_height)
    art = feather_edges(art, radius=85 if front else 125)
    if opacity < 255:
        art.putalpha(art.getchannel("A").point(lambda value: value * opacity // 255))
    paste_shadow(canvas, art, position, blur=18 if front else 28, opacity=70 if front else 45)
    canvas.alpha_composite(art, position)


def make_background():
    """生成蓝灰到奶白的横向渐变和轻微星光纹理。"""
    image = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 255))
    pixels = image.load()
    left = (49, 73, 113)
    middle = (119, 145, 171)
    right = (246, 242, 232)
    for x in range(WIDTH):
        ratio = x / (WIDTH - 1)
        if ratio < 0.58:
            amount = ratio / 0.58
            color = tuple(round(left[i] * (1 - amount) + middle[i] * amount) for i in range(3))
        else:
            amount = (ratio - 0.58) / 0.42
            color = tuple(round(middle[i] * (1 - amount) + right[i] * amount) for i in range(3))
        for y in range(HEIGHT):
            shade = round(7 * (1 - y / HEIGHT))
            pixels[x, y] = tuple(min(255, channel + shade) for channel in color) + (255,)
    glow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    draw.ellipse((1120, -300, 2100, 650), fill=(255, 250, 243, 76))
    draw.ellipse((-310, 590, 700, 1450), fill=(96, 131, 184, 58))
    draw.ellipse((1320, 640, 2070, 1300), fill=(255, 255, 255, 82))
    glow = glow.filter(ImageFilter.GaussianBlur(86))
    image.alpha_composite(glow)
    return image


def add_finish(canvas):
    """增加边缘暗角、柔光和少量装饰星点。"""
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for x, y, radius, alpha in [(116, 126, 3, 160), (330, 220, 2, 120), (1370, 142, 3, 150), (1648, 322, 2, 120), (1780, 196, 2, 120)]:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=(255, 244, 205, alpha))
    edge = Image.new("L", canvas.size, 0)
    edge_draw = ImageDraw.Draw(edge)
    edge_draw.rectangle((0, 0, WIDTH - 1, HEIGHT - 1), outline=180, width=50)
    edge = edge.filter(ImageFilter.GaussianBlur(40))
    vignette = Image.new("RGBA", canvas.size, (21, 36, 63, 0))
    vignette.putalpha(edge.point(lambda value: value * 34 // 255))
    overlay.alpha_composite(vignette)
    canvas.alpha_composite(overlay)
    mist = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    pixels = mist.load()
    for y in range(HEIGHT):
        bottom = max(0, min(1, (y - 740) / 340))
        bottom = bottom * bottom * (3 - 2 * bottom)
        for x in range(WIDTH):
            right = max(0, min(1, (x - 1450) / 470))
            right = right * right * (3 - 2 * right)
            amount = 1 - (1 - right) * (1 - bottom * 0.88)
            pixels[x, y] = (247, 246, 242, round(amount * 255))
    canvas.alpha_composite(mist)


def main():
    """按指定的角色层级合成并保存常驻卡池封面。"""
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    canvas = make_background()
    # 法兰塔位于最上方和最后一层，作为羽翼轮廓。
    paste_character(canvas, "111001", 650, (825, -110), front=False, opacity=230)
    # 夏儿占据左侧最大面积，佩佩和末音位于中后景。
    paste_character(canvas, "109001", 650, (1180, 105), front=False, opacity=224)
    paste_character(canvas, "109002", 1200, (-280, -100), front=False, opacity=255)
    paste_character(canvas, "101008", 440, (1060, 400), front=False, opacity=255)
    # 阿比在画面中间最前方，承担封面的视觉中心。
    paste_character(canvas, "107003", 760, (710, 400), front=True)
    add_finish(canvas)
    canvas.convert("RGB").save(OUTPUT, "PNG", optimize=True)
    print("已生成：%s（%d × %d）" % (OUTPUT, WIDTH, HEIGHT))


if __name__ == "__main__":
    main()
