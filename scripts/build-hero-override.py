# 临时脚本（2026-11-29 审核期）：为指定角色生成"头像特写"版头图。
# 素材：assets/gacha-characters/images/<code>_<name>.png（2600x1900 RGBA 立绘）
# 做法：按脸部框裁切 -> 近景锐化前景 + 全图模糊做背景 -> 输出 815x458 WebP。
# 过审后连同 src/pkg-character/static/hero/ 与 detail.vue 的 HERO_LOCAL_OVERRIDE 一起删除。
from PIL import Image, ImageFilter, ImageEnhance
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'src', 'pkg-character', 'static', 'hero')
SIZE = (815, 458)

# code -> (源文件, 裁切框(左, 上, 右, 下), 背景取景中心(相对全图 0-1))
JOBS = {
    '112002': ('assets/gacha-characters/images/112002_艾妮丝.png', (800, 455, 1796, 1015), (0.50, 0.38)),
    '109002': ('assets/gacha-characters/images/109002_夏儿.png', (709, 384, 1777, 984), (0.48, 0.36)),
}
# 素材编号 -> 图鉴角色 id（输出文件名与 detail.vue 的 HERO_LOCAL_OVERRIDE 键保持一致）
ID_MAP = {
    '112002': 'ch-e04a1c88a4',
    '109002': 'ch-21a34ef5b7',
}


def cover(img, size, focus):
    """把整图按 cover 方式缩放到 size，focus 为取景中心（0-1）。"""
    tw, th = size
    scale = max(tw / img.width, th / img.height)
    resized = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left = int(resized.width * focus[0] - tw / 2)
    top = int(resized.height * focus[1] - th / 2)
    left = max(0, min(left, resized.width - tw))
    top = max(0, min(top, resized.height - th))
    return resized.crop((left, top, left + tw, top + th))


def build(code, src, box, focus):
    art = Image.open(os.path.join(ROOT, src)).convert('RGBA')
    flat = Image.new('RGBA', art.size, (243, 245, 249, 255))
    flat.alpha_composite(art)
    flat = flat.convert('RGB')

    background = cover(flat, SIZE, focus).filter(ImageFilter.GaussianBlur(26))
    background = ImageEnhance.Brightness(background).enhance(1.06)

    face = art.crop(box).resize(SIZE, Image.LANCZOS)
    face = face.filter(ImageFilter.UnsharpMask(radius=2, percent=95, threshold=2))

    background.paste(face, (0, 0), face)
    out = os.path.join(OUT_DIR, f'{ID_MAP.get(code, code)}.webp')
    background.save(out, 'WEBP', quality=86, method=6)
    print(f'{code}: {Image.open(out).size} {round(os.path.getsize(out) / 1024, 1)} KB -> {out}')


os.makedirs(OUT_DIR, exist_ok=True)
for code, (src, box, focus) in JOBS.items():
    build(code, src, box, focus)
