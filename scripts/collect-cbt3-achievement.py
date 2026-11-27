# -*- coding: utf-8 -*-
"""成就图鉴采集（2026-11-23）：cbt3 站 355 名实装成就（5 分类组）数据 + 分类图标。

数据源（两级结构）：
    导航页 /achievement/          → 5 个分类卡（组id / 名称 / 图标 / 成就数 / 点数）
    组页   /achievement/<组id>/   → 该组成就表（表格：档位 | 名称 | 描述 | 点数，行含 ach-point）

产物：
    src/data/generated/achievement-cbt3.json
      categories: [{ id, name, icon(文件名), count, points, eng }]
      items:      [{ id, name, desc, points, tier, category(组名), categoryIcon, fields, sections, verified }]
    assets/cloud-missing/achievement-cbt3/成就分类/<文件名>  分类装饰图标（→ images/detail-assets/成就分类/）

说明：成就条目本身无独立图标（源站表格无 img），卡片用分类图标/首字占位；
      分类图标需加入 upload-cloud-assets.mjs 的 CATEGORY_DIRS（'成就分类'）后上传。

用法：
    python scripts/collect-cbt3-achievement.py            # 全量（5 个分类页，约 10 秒）
    python scripts/collect-cbt3-achievement.py list       # 只核对分类与条数
    python scripts/collect-cbt3-achievement.py --limit 10 # 每分类限采 10 条（试采）
"""
import concurrent.futures
import json
import os
import re
import sys
import time
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

BASE = 'https://ap-cbt3.csxylic.com'
NAV_URL = BASE + '/achievement/'
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'achievement-cbt3.json')
OUT_ICON_DIR = os.path.join(ROOT, 'assets', 'cloud-missing', 'achievement-cbt3', '成就分类')


def fetch(url, retries=2):
    last = None
    for _ in range(retries + 1):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; qbxzs-collect/1.0)'}), timeout=30) as resp:
                return resp.read().decode('utf-8')
        except Exception as error:  # noqa: BLE001
            last = '%s: %s' % (type(error).__name__, str(error)[:100])
            time.sleep(1.2)
    raise RuntimeError(last)


def strip_tags(fragment):
    text = re.sub(r'<[^>]+>', '|', fragment)
    return re.sub(r'\s+', ' ', re.sub(r'\|+', '|', text)).replace('|', ' ').strip()


def parse_categories(nav_html):
    """导航页 → 分类卡（id/名称/图标/成就数/点数/英文代号）。"""
    cats = []
    blocks = re.findall(r'<a class="card card-link"[\s\S]*?</a>', nav_html)
    for block in blocks:
        href = re.search(r'href="/achievement/(\d+)/"', block)
        name = re.search(r'card-name">([^<]+)<', block)
        icon = re.search(r'src="(/icons/achievement/[^"]+)"', block)
        eng = re.search(r'card-eng mono">([^<]+)<', block)
        tags = re.findall(r'class="tag">([^<]+)<', block)
        if not (href and name):
            continue
        count = next((t for t in tags if '成就数' in t), '')
        points = next((t for t in tags if '点数' in t), '')
        cats.append({
            'id': href.group(1),
            'name': name.group(1).strip(),
            'icon': BASE + (icon.group(1) if icon else ''),
            'eng': (eng.group(1).strip() if eng else ''),
            'count': int(re.search(r'\d+', count).group(0)) if count else 0,
            'points': int(re.search(r'\d+', points).group(0)) if points else 0
        })
    return cats


def parse_category_rows(html):
    """组页 → 成就行（仅含 ach-point 的行：档位|名称|描述|点数）。"""
    rows = []
    for row_html in re.findall(r'<tr>([\s\S]*?)</tr>', html):
        if 'ach-point' not in row_html:
            continue
        tds = re.findall(r'<td[^>]*>([\s\S]*?)</td>', row_html)
        if len(tds) < 4:
            continue
        tier = strip_tags(tds[0])
        name = strip_tags(tds[1])
        desc_m = re.search(r'ach-desc[^>]*>([^<]+)<', tds[2])
        desc = (desc_m.group(1) if desc_m else strip_tags(tds[2])).strip()
        points = strip_tags(tds[3]).lstrip('+')
        rows.append({'tier': tier, 'name': name, 'desc': desc, 'points': int(points) if points.isdigit() else 0})
    return rows


def collect_icons(categories):
    """分类装饰图标去重下载 → assets/cloud-missing/achievement-cbt3/成就分类/。"""
    uniq = {}
    for cat in categories:
        if cat.get('icon'):
            uniq[cat['icon'].rsplit('/', 1)[-1]] = cat['icon']
    os.makedirs(OUT_ICON_DIR, exist_ok=True)
    todo = [(name, url) for name, url in sorted(uniq.items()) if not os.path.exists(os.path.join(OUT_ICON_DIR, name))]
    print('分类图标去重 %d 个，本地缺失 %d 个待下载。' % (len(uniq), len(todo)))
    ok = fail = 0
    for name, url in todo:
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30) as resp:
                body = resp.read()
            with open(os.path.join(OUT_ICON_DIR, name), 'wb') as handle:
                handle.write(body)
            ok += 1
        except Exception as error:  # noqa: BLE001
            fail += 1
            print('  ✘ %s：%s' % (name, error))
    return ok, fail


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    limit = 0
    if '--limit' in sys.argv:
        try:
            limit = int(sys.argv[sys.argv.index('--limit') + 1])
        except (IndexError, ValueError):
            pass
    list_only = 'list' in sys.argv

    print('抓取分类导航页…')
    nav_html = fetch(NAV_URL)
    categories = parse_categories(nav_html)
    print('解析到 %d 个分类：%s' % (len(categories), '、'.join('%s(%d)' % (c['name'], c['count']) for c in categories)))
    if list_only:
        return

    # 逐分类抓组页表格
    all_rows = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        futures = {c['id']: pool.submit(fetch, BASE + '/achievement/' + c['id'] + '/') for c in categories}
        pages = {cid: fut.result() for cid, fut in futures.items()}
    cat_by_id = {c['id']: c for c in categories}
    total_rows = 0
    for cat in categories:
        rows = parse_category_rows(pages[cat['id']])
        total_rows += len(rows)
        print('  %s（%s）：%d 条' % (cat['name'], cat['id'], len(rows)))
        for idx, row in enumerate(rows, 1):
            all_rows.append({
                'id': 'achievement-%s-%d' % (cat['id'], idx),
                'no': '%s-%03d' % (cat['id'], idx),
                'name': row['name'],
                'desc': row['desc'],
                'points': row['points'],
                'tier': row['tier'],
                'category': cat['name'],
                'categoryIcon': cat['icon'].rsplit('/', 1)[-1],
                'categoryEng': cat['eng'],
            })
    if limit:
        all_rows = all_rows[:limit]
    print('成就条目合计：%d 条。' % len(all_rows))

    payload = {
        'source': BASE + '/achievement/',
        'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'count': len(all_rows),
        'categories': [{
            'id': c['id'], 'name': c['name'], 'eng': c['eng'],
            'icon': c['icon'].rsplit('/', 1)[-1], 'count': c['count'], 'points': c['points']
        } for c in categories],
        'items': all_rows,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
        handle.write('\n')
    print('✔ 数据已写入 %s' % OUT_JSON)
    ok, fail = collect_icons(categories)
    print('✔ 分类图标下载：成功 %d / 失败 %d' % (ok, fail))
    print('下一步：python scripts/upload_cloud_assets.py --only 成就分类 --yes   # 上传分类图标')


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, OSError):
        pass
    main()
