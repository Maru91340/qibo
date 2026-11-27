# -*- coding: utf-8 -*-
"""家园建筑图鉴采集（2026-11-24）：cbt3 站 46 个建筑 数据 + 建造材料 + 可制作关联 + 图标落本地。

数据源（列表单页含全部 46 张卡片）：
    列表页 https://ap-cbt3.csxylic.com/home/building/
      <a class="card card-link home-card home-card-center" data-name data-search data-type
         href="/home/building/<编号>/">（图标 /icons/home/*.png）
    详情页 /home/building/<编号>/：
      hero tags（类型 / 工种:X / 可收纳 / 可建造数量:N / 解锁条件 / LvN / 可升级）
      等级信息卡（Lv + 多行描述 + 表：建造上限/解锁条件/建造时间/建造材料）
      该建筑可制作：产品网格（/home/product/<id>/ 图标 + 名称 + 类型 + 耗时）

产物：
    src/data/generated/building-cbt3.json   46 条（列表筛选 + 详情展示 + 可制作关联）
    assets/wiki-missing/家园/<原名>.png     建筑本体图标（→ images/wiki/家园/）
    assets/wiki-missing/物品/<原名>.png     可制品/建造材料图标（→ images/wiki/物品/，与副本批次共用）

用法：
    python scripts/collect-cbt3-building.py                # 全量：列表 + 详情 + 图标
    python scripts/collect-cbt3-building.py list           # 只抓列表页（快速核对字段）
    python scripts/collect-cbt3-building.py --limit 5      # 只采前 5 个（试采）
"""
import concurrent.futures
import json
import os
import re
import sys
import time
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

LIST_URL = 'https://ap-cbt3.csxylic.com/home/building/'
BASE = 'https://ap-cbt3.csxylic.com'
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'building-cbt3.json')
OUT_BUILDING_ICON_DIR = os.path.join(ROOT, 'assets', 'wiki-missing', '家园')
OUT_ITEM_ICON_DIR = os.path.join(ROOT, 'assets', 'wiki-missing', '物品')
ITEM_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'catalogs.json')
DETAIL_WORKERS = 6
DETAIL_DELAY = 0.25

UA = {'User-Agent': 'Mozilla/5.0 (compatible; qbxzs-collect/1.0)'}


def fetch(url, retries=2):
    last = None
    for _ in range(retries + 1):
        try:
            with urlopen(Request(url, headers=UA), timeout=30) as r:
                return r.read().decode('utf-8')
        except Exception as error:  # noqa: BLE001
            last = '%s: %s' % (type(error).__name__, str(error)[:100])
            time.sleep(1.2)
    raise RuntimeError(last)


def text_of(fragment):
    """HTML 片段 → 纯文本（多行保留换行）。"""
    text = re.sub(r'<br\s*/?>', '\n', fragment)
    text = re.sub(r'<[^>]+>', '', text)
    text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"')
    lines = [re.sub(r'\s+', ' ', line).strip() for line in text.split('\n')]
    return '\n'.join(line for line in lines if line)


def parse_list(html):
    """列表页 → 46 张卡片（data-name/data-search/data-type/编号/图标）。"""
    items = []
    blocks = re.findall(r'<a class="card card-link home-card home-card-center"[\s\S]*?</a>', html)
    for block in blocks:
        name = (re.search(r'data-name="([^"]*)"', block) or [None, ''])[1].strip()
        href = re.search(r'href="(/home/building/\d+)/"', block)
        if not name or not href:
            continue
        no = re.search(r'\d+', href.group(1)).group(0)
        btype = (re.search(r'data-type="([^"]*)"', block) or [None, ''])[1].strip()
        # data-search = "名称 类型 解锁文案 可建造数量：N"，解锁文案可能多词
        search = (re.search(r'data-search="([^"]*)"', block) or [None, ''])[1]
        icon = re.search(r'src="(/icons/home/[^"]+)"', block)
        items.append({
            'no': no,
            'name': name,
            'type': btype,
            'search': search,
            'icon': BASE + icon.group(1) if icon else '',
        })
    return items


def parse_materials(cell_html):
    """建造材料格 → [{siteItemId,name,count,icon}]。"""
    mats = []
    for m in re.finditer(r'<a class="dungeon-reward-item" href="(/items/\d+/)"[^>]*>[\s\S]*?</a>', cell_html):
        block = m.group(0)
        icon = re.search(r'src="(/icons/[^"]+)"', block)
        name_m = re.search(r'dungeon-reward-name"[^>]*>\s*([^<]+?)\s*<', block)
        count_m = re.search(r'dungeon-reward-count"[^>]*>\s*×([\d,]+)', block)
        mats.append({
            'name': name_m.group(1).strip() if name_m else '',
            'count': int(count_m.group(1).replace(',', '')) if count_m else None,
            'icon': BASE + icon.group(1) if icon else '',
            'siteItemId': re.search(r'\d+', m.group(1)).group(0),
        })
    return mats


def parse_detail(html):
    """详情页 → hero 标签 / 等级信息（Lv/描述/建造上限/解锁/时间/材料）/ 可制品列表。"""
    out = {}
    m = re.search(r'<h1[^>]*>([^<]+)</h1>', html)
    out['name'] = m.group(1).strip() if m else ''
    # hero 标签行（<div class="tags"> 内 span 列表）
    tags_m = re.search(r'<div class="tags">([\s\S]*?)</div>', html)
    tags = []
    if tags_m:
        for span in re.findall(r'<span[^>]*>([^<]*)</span>', tags_m.group(1)):
            tag = span.strip()
            if tag:
                tags.append(tag)
    out['heroTags'] = tags
    # 工种 / 可收纳 / 可升级 / 解锁 / 建造数量 从 heroTags 拆字段
    for tag in tags:
        if tag.startswith('工种:'):
            out['labor'] = tag.split(':', 1)[1].strip()
        elif tag == '可收纳':
            out['storable'] = True
        elif tag == '可升级':
            out['upgradeable'] = True
        elif tag.startswith('可建造数量：'):
            try:
                out['buildLimit'] = int(tag.split('：', 1)[1])
            except ValueError:
                pass
        elif tag.startswith('Lv') and re.fullmatch(r'Lv\d+', tag):
            out['level'] = tag
    # 等级信息卡（每建筑实测只有一张）
    card_m = re.search(r'<div class="card home-level-card">([\s\S]*?)</table>\s*</div>', html)
    if card_m:
        seg = card_m.group(1)
        desc_m = re.search(r'<p class="home-level-desc">([\s\S]*?)</p>', seg)
        if desc_m:
            out['levelDesc'] = text_of(desc_m.group(1))
        rows = {}
        for row in re.findall(r'<tr[^>]*>[\s\S]*?</tr>', seg):
            rm = re.search(r'<th[^>]*>([^<]+)</th>\s*<td[^>]*>([\s\S]*?)</td>', row)
            if not rm:
                continue
            label = rm.group(1).strip()
            if label == '建造材料':
                rows[label] = parse_materials(rm.group(2))
            else:
                rows[label] = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', rm.group(2))).strip()
        level = {}
        if rows.get('建造上限'):
            level['buildLimit'] = rows['建造上限']
        if rows.get('解锁条件'):
            level['unlock'] = rows['解锁条件']
        if rows.get('建造时间'):
            level['buildTime'] = rows['建造时间']
        if rows.get('建造材料'):
            level['materials'] = rows['建造材料']
        out['level'] = level
    # 该建筑可制作
    craft_idx = html.find('该建筑可制作')
    products = []
    if craft_idx >= 0:
        craft = html[craft_idx:]
        for m in re.finditer(
            r'<a[^>]*href="(/home/product/\d+/)"[\s\S]*?<img class="card-icon" src="([^"]+)"'
            r'[\s\S]*?<span class="card-name">\s*([^<]*?)\s*</span>\s*<span class="home-card-meta">\s*'
            r'<span class="tag">([^<]*)</span>\s*<span class="mono">([^<]*)</span>', craft):
            products.append({
                'name': m.group(3).strip(),
                'tag': m.group(4).strip(),
                'time': m.group(5).strip(),
                'icon': BASE + m.group(2) if m.group(2) else '',
                'siteItemId': re.search(r'\d+', m.group(1)).group(0),
            })
    out['products'] = products
    return out


def collect_icons(entries):
    """建筑图标 → assets/wiki-missing/家园/，可制品+材料图标 → assets/wiki-missing/物品/（去重下载）。"""
    building_uniq, item_uniq = {}, {}
    for entry in entries:
        if entry.get('icon'):
            building_uniq[entry['icon'].rsplit('/', 1)[-1]] = entry['icon']
        level = entry.get('level') or {}
        for mat in level.get('materials') or []:
            if mat.get('icon'):
                item_uniq[mat['icon'].rsplit('/', 1)[-1]] = mat['icon']
        for product in entry.get('products') or []:
            if product.get('icon'):
                item_uniq[product['icon'].rsplit('/', 1)[-1]] = product['icon']
    ok = fail = 0
    for out_dir, uniq in ((OUT_BUILDING_ICON_DIR, building_uniq), (OUT_ITEM_ICON_DIR, item_uniq)):
        os.makedirs(out_dir, exist_ok=True)
        todo = [(name, url) for name, url in sorted(uniq.items()) if not os.path.exists(os.path.join(out_dir, name))]
        print('%s：去重 %d 个，本地缺失 %d 个待下载。' % (out_dir.rsplit(os.sep, 1)[-1], len(uniq), len(todo)))
        for i, (name, url) in enumerate(todo, 1):
            try:
                data = urlopen(Request(url, headers=UA), timeout=30).read()
                with open(os.path.join(out_dir, name), 'wb') as handle:
                    handle.write(data)
                ok += 1
            except Exception as error:  # noqa: BLE001
                fail += 1
                print('  ✘ %s：%s' % (name, error))
            if i % 20 == 0 or i == len(todo):
                print('图标进度 %d/%d' % (i, len(todo)))
            time.sleep(0.12)
    return ok, fail


def link_item_catalog(entries):
    """可制品/材料名 → catalogs.json 各类型条目（itemId 关联，匹配率仅作参考）。"""
    item_names = {}
    try:
        with open(ITEM_JSON, encoding='utf-8') as handle:
            types = json.load(handle).get('types', {})
            for type_name in ('item', 'material', 'food', 'equipment', 'building', 'spirit'):
                for item in types.get(type_name, {}).get('items', []):
                    item_names.setdefault(item.get('name', ''), (type_name, item))
    except (OSError, ValueError):
        print('⚠ catalogs.json 读取失败，物品关联跳过。')

    matched_product = total_product = matched_material = 0
    for entry in entries:
        level = entry.get('level') or {}
        for product in entry.get('products') or []:
            total_product += 1
            hit = item_names.get(product.get('name', ''))
            if hit:
                matched_product += 1
                product['itemId'] = hit[1].get('id', '')
                product['itemType'] = hit[0]
        for mat in level.get('materials') or []:
            hit = item_names.get(mat.get('name', ''))
            if hit:
                matched_material += 1
                mat['itemId'] = hit[1].get('id', '')
                mat['itemType'] = hit[0]
    print('可制品按名匹配 %d/%d；建造材料匹配 %d。' % (matched_product, total_product, matched_material))


def slim_entries(entries):
    """写盘前瘦身：heroTags→upgradable、search 去除、icon 只存文件名、
    level.buildLimit 去除（int 版已在顶层）、materials 只留 name/count、
    products 去 siteItemId（itemType 客户端按 itemId 前缀推导）。
    products.icon 压缩存储 '<目录>:<文件名>'（item 目录可省前缀）：
    无 itemId 的可制品（家园设施/鞍具变体）靠它兜底显示图标。"""
    for entry in entries:
        tags = entry.pop('heroTags', [])
        entry['upgradable'] = '可升级' in tags
        entry.pop('search', None)
        entry['icon'] = entry.get('icon', '').rsplit('/icons/home/', 1)[-1]
        level = entry.get('level') or {}
        level.pop('buildLimit', None)
        level['materials'] = [
            {'name': mat.get('name', ''), 'count': mat.get('count', '')}
            for mat in level.get('materials') or []
        ]
        entry['products'] = [
            {'name': p.get('name', ''), 'tag': p.get('tag', ''),
             'time': p.get('time', ''), 'itemId': p.get('itemId', ''),
             'icon': product_icon_key(p.get('icon', ''))}
            for p in entry.get('products') or []
        ]


def product_icon_key(url):
    segments = url.split('/icons/')[-1].split('/')
    if len(segments) < 2:
        return segments[0] if url else ''
    return segments[0] + ':' + segments[1] if segments[0] != 'item' else segments[1]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    limit = 0
    if '--limit' in sys.argv:
        try:
            limit = int(sys.argv[sys.argv.index('--limit') + 1])
        except (IndexError, ValueError):
            pass
    list_only = 'list' in sys.argv

    print('抓取列表页…')
    html = fetch(LIST_URL)
    entries = parse_list(html)
    if limit:
        entries = entries[:limit]
    types = {}
    for entry in entries:
        types[entry['type']] = types.get(entry['type'], 0) + 1
    print('解析到 %d 个建筑（%s）。' % (len(entries), ' / '.join('%s %d' % kv for kv in types.items())))
    if list_only:
        for entry in entries[:10]:
            print('  ', entry['no'], entry['name'], entry['type'], entry['search'])
        return

    nos = [entry['no'] for entry in entries]
    print('编号 %d 个，抓取详情页（%d 并发）…' % (len(nos), DETAIL_WORKERS))
    details = {}
    done = [0]

    def work(no):
        time.sleep(DETAIL_DELAY * (hash(no) % 5) / 5)
        try:
            result = parse_detail(fetch(BASE + '/home/building/%s/' % no))
        except Exception as error:  # noqa: BLE001
            result = {'error': str(error)[:120]}
        done[0] += 1
        if done[0] % 10 == 0 or done[0] == len(nos):
            print('详情进度 %d/%d' % (done[0], len(nos)))
        return no, result

    with concurrent.futures.ThreadPoolExecutor(DETAIL_WORKERS) as pool:
        for no, result in pool.map(work, nos):
            details[no] = result

    for entry in entries:
        detail = details.get(entry['no'], {})
        if 'error' in detail:
            print('  ✘ /home/building/%s/：%s' % (entry['no'], detail['error']))
            entry['detailMissing'] = True
        else:
            entry.update(detail)

    link_item_catalog(entries)

    ok, fail = collect_icons(entries)
    print('图标下载完成：成功 %d / 失败 %d。' % (ok, fail))

    # 瘦身必须放在 collect_icons 之后（图标下载依赖 products/materials 的完整 URL）。
    slim_entries(entries)

    payload = {
        'source': 'ap-cbt3.csxylic.com/home/building/',
        'collectedAt': time.strftime('%Y-%m-%dT%H:%M:%S+08:00'),
        'counts': {
            'total': len(entries),
            'types': types,
            'detailMissing': sum(1 for e in entries if e.get('detailMissing')),
        },
        'items': entries,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
    print('已写出 %s（%d 条）。' % (OUT_JSON, len(entries)))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
