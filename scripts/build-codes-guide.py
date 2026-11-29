# -*- coding: utf-8 -*-
"""兑换码图文指引压缩：design/codes-guide-source/ → assets/codes-guide/。

微信审核要求兑换码页面提供「游戏官网链接地址 + 详细路径」；为图文并茂，页面顶部
兑换方法板块可展开看 5 张游戏内实操截图。主包仅剩约 23 KiB 余量（上限 1.9MB），
截图一律转 WebP（限宽 1000px，质量 82）走云存储 images/codes-guide/，不进主包。

素材：2026-11-29 用户提供的实机截图（左上设置 / 账户-兑换码 / 输入确认 / 邮件入口 /
邮箱领取）。第 4、5 张原图 md5 相同（同一张邮件入口截图），去重后 5 张。
输出：assets/codes-guide/*.webp，经 scripts/upload-cloud-assets.mjs 白名单上传。
"""
from PIL import Image
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "design" / "codes-guide-source"
OUT = ROOT / "assets" / "codes-guide"
MAX_WIDTH = 1000
QUALITY = 82


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    files = sorted([p for p in SRC.iterdir() if p.suffix.lower() in (".png", ".jpg", ".jpeg")])
    total_before = total_after = 0
    for src in files:
        img = Image.open(src).convert("RGB")
        if img.width > MAX_WIDTH:
            ratio = MAX_WIDTH / img.width
            img = img.resize((MAX_WIDTH, round(img.height * ratio)), Image.LANCZOS)
        target = OUT / (src.stem + ".webp")
        img.save(target, "WEBP", quality=QUALITY, method=6)
        total_before += src.stat().st_size
        total_after += target.stat().st_size
        print(f"{src.name} -> {target.name}  {img.width}x{img.height}  {target.stat().st_size // 1024} KB")
    print(f"合计 {len(files)} 张：{total_before // 1024} KB -> {total_after // 1024} KB")


if __name__ == "__main__":
    main()
