# -*- coding: utf-8 -*-
"""装备图鉴补采（P2 前置）：BWIKI《装备图鉴》模板全量解析 → 装备详情富数据。

数据源（MediaWiki API，比解析 HTML 稳定）：
    枚举   api.php?action=query&list=categorymembers&cmtitle=分类:装备
    详情   api.php?action=parse&page=<名称>&prop=wikitext
           → {{装备图鉴|id=|名称=|类型(部位)=|稀有度=|图片=|套装=|套装id=|最高强化=|适配职业=
              |主属性N=名 + 原值0/原值满级/百分比/初始/满级（品质×强化两级实测点）
              |词条0..6=名/等级/数值（0=自带词条，1..6=升到 N 星后的词条）
              |套装2件=|套装4件=|描述=|获取方式=}}

产物：
    src/data/generated/equipment-bwiki.json
      items: [{ name, slot, rarity, profession, suit, suitId, maxEnhance, icon,
                stats[], affixes[], suitTwo, suitFour, desc, obtain, extra }]
      missingImages: 本地与上传批次都没有的图标文件名
    assets/cloud-missing/equipment-bwiki/装备/<文件名>   缺失图标（→ images/detail-assets/装备/）

说明：强化材料明细 BWIKI 模板未包含（渲染页亦无），后续可另源补；主属性品质表由
原值0/原值满级/初始/满级 四个实测点 + 线性推算支撑（竞品同口径）。

用法：
    python scripts/collect-bwiki-equipment.py            # 全量：枚举 + 详情 + 缺失图标
    python scripts/collect-bwiki-equipment.py list       # 只枚举清单
    python scripts/collect-bwiki-equipment.py --limit 5  # 试采前 5 个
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

API = 'https://wiki.biligame.com/ap/api.php'
CATEGORY = '分类:装备'
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'equipment-bwiki.json')
CLOUD_BATCH_ICON_DIR = os.path.join(ROOT, 'assets', 'cloud-batch-detail', '装备')
OUT_ICON_DIR = os.path.join(ROOT, 'assets', 'cloud-missing', 'equipment-bwiki', '装备')
DETAIL_DELAY = 0.25
DETAIL_WORKERS = 5


def api_json(params, retries=2):
    url = API + '?' + params + '&format=json&formatversion=2'
    last = None
    for _ in range(retries + 1):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; qbxzs-collect/1.0)'}), timeout=30) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except Exception as error:  # noqa: BLE001
            last = '%s: %s' % (type(error).__name__, str(error)[:100])
            time.sleep(1.2)
    raise RuntimeError(last)


def fetch_wikitext(title):
    data = api_json('action=parse&page=' + quote(title) + '&prop=wikitext')
    return (data.get('parse') or {}).get('wikitext', '')


def list_category():
    """分类:装备 全量成员（带 continue）。"""
    titles = []
    cmcontinue = ''
    while True:
        data = api_json('action=query&list=categorymembers&cmtitle=' + quote(CATEGORY) + '&cmlimit=max' + ('&cmcontinue=' + quote(cmcontinue) if cmcontinue else ''))
        members = data.get('query', {}).get('categorymembers', [])
        titles += [m['title'] for m in members]
        cmcontinue = (data.get('continue') or {}).get('cmcontinue', '')
        if not cmcontinue:
            break
    return titles


def parse_template(wikitext):
    """解析 {{装备图鉴|k=v}} 模板：逐行按 |key= 切段，支持多行值（描述）。"""
    start = wikitext.find('{{装备图鉴')
    if start < 0:
        return None
    body = wikitext[start + len('{{装备图鉴'):]
    body = body.rsplit('}}', 1)[0]
    params = {}
    current = None
    for line in body.split('\n'):
        if line.startswith('|'):
            m = re.match(r'\|([^=|]+?)\s*=(.*)$', line)
            if m:
                current = m.group(1).strip()
                params[current] = m.group(2)
                continue
        if current:
            params[current] = params.get(current, '') + '\n' + line
    return params or None


def parse_item(title, wikitext):
    params = parse_template(wikitext)
    if not params:
        return None
    stats = []
    for key, value in params.items():
        m = re.match(r'^主属性(\d+)$', key)
        if not m:
            continue
        idx = m.group(1)
        stats.append({
            'name': value,
            'base0': params.get('主属性%s原值0' % idx, ''),
            'baseMax': params.get('主属性%s原值满级' % idx, ''),
            'percent': params.get('主属性%s百分比' % idx, '0') == '1',
            'init': params.get('主属性%s初始' % idx, ''),
            'max': params.get('主属性%s满级' % idx, '')
        })
    stats.sort(key=lambda s: s['name'])
    affixes = []
    for key in sorted(params, key=lambda k: (len(k), k)):
        m = re.match(r'^词条(\d+)名$', key)
        if not m:
            continue
        idx = m.group(1)
        affixes.append({
            'index': int(idx),
            'name': params.get('词条%s名' % idx, ''),
            'lv': int(params.get('词条%s等级' % idx) or 0),
            'desc': params.get('词条%s数值' % idx, '')
        })
    affixes.sort(key=lambda a: a['index'])
    item = {
        'name': params.get('名称', title),
        'wikiTitle': title,
        'slot': params.get('类型', ''),
        'rarity': params.get('稀有度', ''),
        'icon': params.get('图片', ''),
        'version': params.get('实装版本', ''),
        'suit': params.get('套装', ''),
        'suitId': params.get('套装id', ''),
        'maxEnhance': int(params.get('最高强化') or 15),
        'profession': params.get('适配职业', '') or '通用',
        'professionId': params.get('适配职业id', ''),
        'stats': stats,
        'affixes': affixes,
        'suitTwo': params.get('套装2件', ''),
        'suitFour': params.get('套装4件', ''),
        'desc': params.get('描述', '').strip(),
        'obtain': params.get('获取方式', '').strip(),
        'extra': {k: v for k, v in params.items() if k.split('原值')[0].split('等级')[0] not in ('名称', '类型', '稀有度', '图片', '实装版本', '套装', '套装id', '最高强化', '适配职业', '适配职业id', '套装2件', '套装4件', '描述', '获取方式') and not re.match(r'^(主属性|词条)\d*', k)}
    }
    item['extra'] = {k: v for k, v in item['extra'].items() if not re.match(r'^(主属性\d+|词条\d+)', k)}
    return item


def missing_images(items):
    """图标不在已上传批次（cloud-batch-detail/装备）里的 → 待下载集合。"""
    missing = []
    for item in items:
        name = item.get('icon')
        if not name:
            continue
        if not os.path.exists(os.path.join(CLOUD_BATCH_ICON_DIR, name)):
            missing.append(name)
    return sorted(set(missing))


def fetch_missing_images(missing):
    """imageinfo API 批量拿直链（50 个/批）→ 下载缺失图标。"""
    os.makedirs(OUT_ICON_DIR, exist_ok=True)
    pending = [m for m in missing if not os.path.exists(os.path.join(OUT_ICON_DIR, m))]
    if not pending:
        print('图标全部就位，无需下载。')
        return 0, 0
    ok = fail = 0
    for i in range(0, len(pending), 50):
        batch = pending[i:i + 50]
        query = 'action=query&prop=imageinfo&iiprop=url&titles=' + quote('|'.join('File:' + m for m in batch))
        data = api_json(query)
        pages = data.get('query', {}).get('pages', [])
        # MediaWiki 标题会把下划线转空格/首字母大写；按归一化形式对回请求名，落盘保留数据里的规范名
        norm = lambda n: re.sub(r'[\s_]+', ' ', str(n).strip()).lower()
        url_by_norm = {}
        for p in pages:
            title = re.sub(r'^(File|文件):', '', p.get('title', ''))
            info = (p.get('imageinfo') or [{}])[0]
            url_by_norm[norm(title)] = info.get('url', '')
        for name in batch:
            url = url_by_norm.get(norm(name), '')
            if not url:
                fail += 1
                print('  ✘ 无直链：', name)
                continue
            try:
                with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30) as resp:
                    body = resp.read()
                with open(os.path.join(OUT_ICON_DIR, name), 'wb') as handle:
                    handle.write(body)
                ok += 1
            except Exception as error:  # noqa: BLE001
                fail += 1
                print('  ✘ %s：%s' % (name, error))
        time.sleep(0.4)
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
    icons_only = 'icons' in sys.argv

    if icons_only:
        data = json.load(open(OUT_JSON, encoding='utf-8'))
        names = sorted({item['icon'] for item in data.get('items', []) if item.get('icon')})
        missing = [n for n in names if not os.path.exists(os.path.join(CLOUD_BATCH_ICON_DIR, n)) and not os.path.exists(os.path.join(OUT_ICON_DIR, n))]
        print('JSON 图标 %d 个，本地缺失 %d 个待补。' % (len(names), len(missing)))
        ok, fail = fetch_missing_images(missing)
        print('✔ 图标补采：成功 %d / 失败 %d' % (ok, fail))
        print('下一步：python scripts/upload_cloud_assets.py --only 装备 --yes')
        return

    print('枚举 分类:装备 …')
    titles = [t for t in list_category() if not t.startswith('分类:') and ':' not in t]
    print('成员 %d 个。' % len(titles))
    if list_only:
        for t in titles:
            print('  ', t)
        return

    if limit:
        titles = titles[:limit]

    items = []
    failed = []
    done = 0

    def work(title):
        time.sleep(DETAIL_DELAY)
        return title, fetch_wikitext(title)

    with concurrent.futures.ThreadPoolExecutor(max_workers=DETAIL_WORKERS) as pool:
        futures = [pool.submit(work, title) for title in titles]
        for future in concurrent.futures.as_completed(futures):
            done += 1
            try:
                title, wikitext = future.result()
                item = parse_item(title, wikitext)
                if item:
                    items.append(item)
                else:
                    failed.append(title)
            except Exception as error:  # noqa: BLE001
                failed.append(str(error)[:60])
            if done % 20 == 0 or done == len(titles):
                print('详情进度 %d/%d（成功 %d）' % (done, len(titles), len(items)))

    items.sort(key=lambda item: (item['suit'], item['slot'], item['name']))
    missing = missing_images(items)
    payload = {
        'source': 'https://wiki.biligame.com/ap/装备一览',
        'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'count': len(items),
        'missingImages': missing,
        'items': items,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
        handle.write('\n')

    suits = len(set(item['suit'] for item in items if item['suit']))
    slots = {}
    for item in items:
        slots[item['slot']] = slots.get(item['slot'], 0) + 1
    print('✔ 数据已写入 %s（%d 条 / %d 个套装 / 部位分布 %s）' % (OUT_JSON, len(items), suits, slots))
    print('   失败 %d 个：%s' % (len(failed), '、'.join(failed[:5]) if failed else '无'))
    print('   缺失图标 %d 个（detail-assets/装备 未覆盖）' % len(missing))
    ok, fail = fetch_missing_images(missing)
    print('✔ 图标下载：成功 %d / 失败 %d' % (ok, fail))
    print('下一步：python scripts/upload_cloud_assets.py --only 装备 --yes   # 上传缺失图标')


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, OSError):
        pass
    main()
