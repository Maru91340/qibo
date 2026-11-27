# -*- coding: utf-8 -*-
"""首页顶部 banner 裁剪：官方公测宣传图 → 首页 hero 图。

输入：C:/Users/Administrator/Desktop/9c7f14bf-994b-460a-8d35-8894235c4803.png（1402×1122，
涂山小玉公测宣传图）。
输出：assets/home-banner/home-hero-tushan-xiaoyu.webp（约 16:9，适配首页 hero 媒体区
固定 16:9 + aspectFit，无需改布局）。

裁剪规则（方案 A，2026-11-25 与用户确认）：
- x ≥ 330：裁掉左上官方 logo（x<330）与左侧城堡、竖排 UP 牌，留出干净的左上区域给
  首页自带的倒计时胶囊/标题浮层；
- y ≤ 600：保留脸 + 狐耳（中左）、白狐团子（右）、樱花枝（右上），裁掉下半全部文字
  （大字书法 / 日期胶囊 / 奖励 chips / 手写体）。
- 输出 WebP（质量 88），云目录 images/home/，经 scripts/upload-cloud-assets.mjs 白名单上传。
"""
from PIL import Image
from pathlib import Path

SRC = Path(r"C:\Users\Administrator\Desktop\9c7f14bf-994b-460a-8d35-8894235c4803.png")
OUT = Path(__file__).resolve().parent.parent / "assets" / "home-banner" / "home-hero-tushan-xiaoyu.webp"
BOX = (330, 0, 1402, 600)  # (left, top, right, bottom) → 1072×600 ≈ 1.787:1
QUALITY = 88

def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(SRC)
    crop = img.crop(BOX)
    crop.save(OUT, "WEBP", quality=QUALITY, method=6)
    print(f"saved: {OUT}")
    print(f"size: {crop.size[0]}x{crop.size[1]}  bytes: {OUT.stat().st_size}")

if __name__ == "__main__":
    main()
