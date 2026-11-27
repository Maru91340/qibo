# -*- coding: utf-8 -*-
"""地区阵营图标补采（2026-11-24）：BWIKI《普罗米利亚》世界观页的地区官图 + 阵营徽记。

背景（regionCatalog 手工数据缺图）：
  1) 阵营徽记：模块:Icon/groups 的 tex_icon_group_large_NN.png（游戏内阵营 UI 图，150px 档够列表/详情用）；
  2) 地区官图：官网世界地图 / 新芽山谷介绍 / feilisi（弗利斯概念图）等无徽记条目的配图。
  艾登兰/天穹洛特兰/语音提及地区（黄金海岸等）BWIKI 无图，不采集——列表页对缺图条目
  直接隐藏图片区（catalog-list hide-empty-icon），不落占位格。

  直链清单来自《普罗米利亚》渲染页 img 标签 + imageinfo API（api.php 被 WAF 限流时，
  可用浏览器代查 imageinfo，仅 patchwiki CDN 直链始终可下载）。

产物（目录结构配合 scripts/upload-cloud-assets.mjs 白名单映射）：
    assets/cloud-missing/region-icons/资料图/<宽>px-<原名>   → images/detail-assets/资料图/
    assets/cloud-missing/region-icons/manifest.json          # thumb url → 本地/云端路径/字节数
  文件名用 URL 末段的解码名：cloudDetailAsset 按 decodeURIComponent(末段) 映射，
  云端文件名必须与之同名（中文文件名 URL 里是编码形态，落盘/上传用解码形态）。

条目 icon 字段直接引用本清单里的 patchwiki 缩略直链：
  H5 热链直出；微信端 catalog-list/catalog-detail 的 fallback 走 cloudDetailAsset → cloud://。

用法：
    python scripts/collect-region-icons.py            # 核对 + 下载缺失
    python scripts/collect-region-icons.py report     # 只打印直链清单，不下载
"""
import importlib.util
import json
import os
import sys
import time
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

# 复用 download-remote-images.py 的 fetch（带重试与图片魔数校验），只引用不触发 __main__
_spec = importlib.util.spec_from_file_location('dri', os.path.join(ROOT, 'scripts', 'download-remote-images.py'))
dri = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(dri)

OUT_DIR = os.path.join(ROOT, 'assets', 'cloud-missing', 'region-icons')
CATEGORY = '资料图'
MANIFEST_PATH = os.path.join(OUT_DIR, 'manifest.json')
CDN = 'https://patchwiki.biligame.com/images/ap/'

# (thumb 路径（CDN 域名后）, 备注)；路径末段 = <宽>px-<文件名>，落盘/云映射均用其解码形态
THUMBS = [
    ('thumb/0/05/bttp92slaieu81pd37gf33utjtcrblc.png/150px-Tex_icon_group_large_01.png', '辰王朝'),
    ('thumb/3/34/o4mxa10mddlvg0ztg54ifz8bihoun79.png/150px-Tex_icon_group_large_02.png', '罗吉亚帝国'),
    ('thumb/9/97/kwpozyfz2e4jfzgsb5th0jfvo0eefys.png/150px-Tex_icon_group_large_03.png', '罗吉尼亚联邦'),
    ('thumb/7/78/0lo1pel6hbr1o1cmms0b011fifxgcoh.png/150px-Tex_icon_group_large_04.png', '祈云'),
    ('thumb/5/5a/ltl760vl2m5kb29qgzmlrxshbyivgrs.png/150px-Tex_icon_group_large_06.png', '洛斯兰瑟'),
    ('thumb/6/66/g444yv042athlbc16kbd52pyr5tvu2m.png/150px-Tex_icon_group_large_07.png', '阿瓦利安'),
    ('thumb/1/1c/nzukhoz75gnz291lzwy05ztzywzdb3q.png/150px-Tex_icon_group_large_08.png', '夏露露村'),
    ('thumb/a/a2/ootitaqngbqn02mohdrbor9u50k8bdt.png/150px-Tex_icon_group_large_09.png', '断风磐'),
    ('thumb/7/78/gf1jn2gt7ep7sboybipqdhk9ddwgmkq.png/150px-Tex_icon_group_large_10.png', '弗利斯城邦'),
    ('thumb/3/35/lo8oy77xhlcjl9eg1tveun5l0bh5rxb.png/150px-Tex_icon_group_large_18.png', '青华乡'),
    ('thumb/6/6c/0x4wcgylf9yhdriw7pg10za62t6v4dy.png/469px-%E6%96%B0%E8%8A%BD%E5%B1%B1%E8%B0%B7%E4%BB%8B%E7%BB%8D.png', '新芽山谷（官网介绍图）'),
    ('thumb/9/9a/f274kxvqsa3sa8xmnm249yuh5ufrvqw.png/468px-%E9%95%9C%E8%8A%B1%E6%B4%B2%E4%BB%8B%E7%BB%8D.png', '镜花洲（官网介绍图）'),
    ('thumb/c/cb/5zveutju2a2cm5oyjl37bm3i2kfexuq.png/518px-Feilisi.f9679f5c.png', '弗利斯（官网概念图）'),
    ('thumb/8/8f/2rcwk1s6xk53ley1sml75xunfkboar0.png/518px-Lebe.1093428a.png', '勒布（官网概念图）'),
    ('thumb/7/7e/5ow18x2x6shx93t95amjvnhvtab0sne.png/600px-%E5%AE%98%E7%BD%91%E4%B8%96%E7%95%8C%E5%9C%B0%E5%9B%BE.png', '普罗米利亚大陆（官网世界地图）'),
]
REQUEST_INTERVAL = 0.5


def main():
    download = 'report' not in sys.argv[1:]
    print('待核对 %d 张。' % len(THUMBS))
    for path, note in THUMBS:
        print('  [%s] %s' % (note, CDN + path))
    if not download:
        print('（report 模式，不下载）')
        return

    try:
        manifest = json.load(open(MANIFEST_PATH, encoding='utf-8'))
    except (OSError, ValueError):
        manifest = {}
    records = manifest.setdefault('files', {})
    ok = skip = fail = 0
    for index, (path, note) in enumerate(THUMBS, 1):
        url = CDN + path
        local_name = urllib.parse.unquote(path.rsplit('/', 1)[-1])
        target = os.path.join(OUT_DIR, CATEGORY, local_name)
        if os.path.isfile(target) and records.get(url, {}).get('status') == 'success':
            skip += 1
            continue
        if index > 1:
            time.sleep(REQUEST_INTERVAL)
        body, status = dri.fetch(url)
        if body is None:
            fail += 1
            records[url] = {'error': str(status), 'category': CATEGORY, 'downloadedAt': time.strftime('%Y-%m-%dT%H:%M:%S')}
            print('  ✘ %s：%s' % (local_name, status))
            continue
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, 'wb') as handle:
            handle.write(body)
        ok += 1
        records[url] = {
            'status': 'success',
            'note': note,
            'file': os.path.relpath(target, ROOT).replace('\\', '/'),
            'cloudPath': 'images/detail-assets/' + CATEGORY + '/' + local_name,
            'bytes': len(body),
            'downloadedAt': time.strftime('%Y-%m-%dT%H:%M:%S'),
        }
        print('  ✔ %s（%d bytes）' % (local_name, len(body)))

    manifest['generatedAt'] = time.strftime('%Y-%m-%dT%H:%M:%S')
    with open(MANIFEST_PATH, 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(manifest, handle, ensure_ascii=False, indent=1)
        handle.write('\n')
    print('完成：成功 %d / 跳过 %d / 失败 %d；清单 %s' % (ok, skip, fail, os.path.relpath(MANIFEST_PATH, ROOT)))
    if fail:
        sys.exit(1)


if __name__ == '__main__':
    main()
