# -*- coding: utf-8 -*-
"""敌人图鉴采集（2026-11-22）：cbt3 站 321 名实装敌人 数据 + 图标 落本地。

数据源（与站内筛选器同口径）：
    列表页 https://ap-cbt3.csxylic.com/enemy/
      <a class="card card-link" data-name data-type(1=Boss,2=精英,3=普通) data-element(0无..9暗)
         data-multihp(血条段数) data-catch(野外可星结) data-break(破韧合击) data-drops(专属掉落)
         href="/enemy/<编号>/" + icon: /icons/enemy/tex_icon_pet_*.png + drops-pill title(专属素材掉落明细)
    详情页 /enemy/<编号>/：描述 / 对应奇波 / 基础属性(基准+类型系数) / 技能名 / 架势机制文案

产物：
    src/data/generated/enemy-cbt3.json   321 条（catalog-list 数据契约 + element/mechanics/no 等筛选字段）
    assets/cloud-missing/enemy-cbt3/敌人/<原名>.png  图标（→ images/detail-assets/敌人/，配合 upload_cloud_assets.py）

用法：
    python scripts/collect-cbt3-enemy.py                # 全量：列表 + 详情 + 图标
    python scripts/collect-cbt3-enemy.py list           # 只抓列表页（快速核对字段）
    python scripts/collect-cbt3-enemy.py --limit 5      # 只采前 5 个（试采）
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

LIST_URL = 'https://ap-cbt3.csxylic.com/enemy/'
BASE = 'https://ap-cbt3.csxylic.com'
TYPES = {'1': 'BOSS', '2': '精英', '3': '普通'}
ELEMENTS = {'0': '无', '1': '火', '2': '风', '3': '地', '4': '木', '5': '冰', '6': '水', '7': '雷', '8': '光', '9': '暗'}
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'enemy-cbt3.json')
OUT_ICON_DIR = os.path.join(ROOT, 'assets', 'cloud-missing', 'enemy-cbt3', '敌人')
DETAIL_WORKERS = 6
DETAIL_DELAY = 0.3


def fetch(url, retries=2):
    last = None
    for _ in range(retries + 1):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; qbxzs-collect/1.0)'}), timeout=30) as r:
                return r.read().decode('utf-8')
        except Exception as error:  # noqa: BLE001
            last = '%s: %s' % (type(error).__name__, str(error)[:100])
            time.sleep(1.2)
    raise RuntimeError(last)


def parse_list(html):
    """列表页 → 基础条目（整块捕获：data-* 属性 + href + 图标 + 掉落 title）。"""
    items = []
    blocks = re.findall(r'<a class="card card-link"[\s\S]*?</a>', html)
    for block in blocks:
        attr = dict(re.findall(r'data-([\w-]+)="([^"]*)"', block))
        href = re.search(r'href="(/enemy/\d+)/"', block)
        icon = re.search(r'src="(/icons/[^"]+)"', block)
        drops = re.search(r'title="(专属素材掉落[^"]*)"', block)
        if not href:
            continue
        no = re.search(r'\d+', href.group(1)).group(0)
        name = attr.get('name', '').strip()
        if not name:
            continue
        multihp = int(attr.get('multihp') or 0)
        mechanics = []
        if multihp > 0:
            mechanics.append('%d段血条' % multihp if multihp > 2 else '多段血条')
        if attr.get('catch') == '1':
            mechanics.append('野外可星结')
        if attr.get('break') == '1':
            mechanics.append('破韧合击')
        if attr.get('drops') == '1':
            mechanics.append('专属掉落')
        items.append({
            'no': no,
            'name': name,
            'type': TYPES.get(attr.get('type'), '普通'),
            'element': ELEMENTS.get(attr.get('element'), '无'),
            'multihp': multihp,
            'catchable': attr.get('catch') == '1',
            'breakable': attr.get('break') == '1',
            'dropsFlag': attr.get('drops') == '1',
            'dropsTitle': drops.group(1) if drops else '',
            'mechanics': mechanics,
            'icon': BASE + (icon.group(1) if icon else ''),
        })
    return items


def strip_tags(fragment):
    text = re.sub(r'<[^>]+>', '|', fragment)
    return re.sub(r'\|+', '|', text)


def parse_detail(no, name, html):
    """详情页 → 描述/对应奇波/基础属性/技能/机制文案（尽力而为，失败字段留空）。"""
    out = {}
    # 描述：元素徽章之后、基础属性标题之前的长文本（徽章前有空格，容忍连续竖线/空段）
    flow = strip_tags(re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>', '', html))
    m = re.search(r'\|\s*(?:无|火|风|地|木|冰|水|雷|光|暗)属性[\s|]*([^|]{20,300})\|', flow)
    if m:
        out['desc'] = re.sub(r'\s+', ' ', m.group(1)).strip()
    # 对应奇波（名称在可选 img 标签之后的链接文本里）
    m = re.search(r'对应奇波[\s\S]{0,260}?/pet/(\d+)/"[^>]*>(?:\s*<img[^>]*>)?\s*([^<\s][^<]*)<', html)
    if m:
        out['petNo'] = m.group(1)
        out['petName'] = m.group(2).strip()
    # 基础属性：基准值 + 类型系数（攻击/生命/防御/架势槽长度有系数；暴击为单值）
    for label, key in (('攻击', 'atk'), ('生命', 'hp'), ('防御', 'def'), ('架势槽长度', 'stance')):
        m = re.search(re.escape(label) + r'\|?\s*\|?\s*×([\d.]+)[\s\S]{0,120}?\|\s*\|([\d,]+)\|', flow)
        if m:
            out[key + 'Coef'] = float(m.group(1))
            out[key + 'Base'] = int(m.group(2).replace(',', ''))
    m = re.search(r'暴击率\|?\s*\|?\s*\|([\d.]+%)', flow)
    if m:
        out['critRate'] = m.group(1)
    m = re.search(r'暴击伤害\|?\s*\|?\s*\|([\d.]+%)', flow)
    if m:
        out['critDmg'] = m.group(1)
    # 架势机制文案
    m = re.search(r'((?:基础目标|拥有独立架势槽|精英与Boss专属)[^|<]{10,120})', flow)
    if m:
        out['stanceText'] = m.group(1).strip()
    # 技能名：技能区与掉落区之间的短 token
    seg = flow.split('|技能|')
    if len(seg) > 1:
        tokens = seg[1].split('|击杀专属素材掉落|')[0].split('|')
        skills = []
        for token in tokens:
            token = token.strip()
            # 页脚导航（← 上一件 X / 下一件 → Y / 首页 / 更新日志）技能清单到此为止
            if token in ('← 上一件', '下一件 →', '首页', '更新日志'):
                break
            if 2 <= len(token) <= 10 and not re.search(r'[\d%×/]', token) and token not in skills and token != name:
                skills.append(token)
        out['skills'] = skills[:6]
    return out


def collect_icons(entries):
    """图标去重下载 → assets/cloud-missing/enemy-cbt3/敌人/。"""
    uniq = {}
    for entry in entries:
        if entry.get('icon'):
            uniq[entry['icon'].rsplit('/', 1)[-1]] = entry['icon']
    os.makedirs(OUT_ICON_DIR, exist_ok=True)
    todo = [(name, url) for name, url in sorted(uniq.items()) if not os.path.exists(os.path.join(OUT_ICON_DIR, name))]
    print('图标去重后 %d 个，本地缺失 %d 个待下载。' % (len(uniq), len(todo)))
    ok = fail = 0
    for i, (name, url) in enumerate(todo, 1):
        try:
            data = urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read()
            with open(os.path.join(OUT_ICON_DIR, name), 'wb') as handle:
                handle.write(data)
            ok += 1
        except Exception as error:  # noqa: BLE001
            fail += 1
            print('  ✘ %s：%s' % (name, error))
        if i % 20 == 0 or i == len(todo):
            print('图标进度 %d/%d' % (i, len(todo)))
        time.sleep(0.15)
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

    print('抓取列表页…')
    html = fetch(LIST_URL)
    entries = parse_list(html)
    if limit:
        entries = entries[:limit]
    print('解析到 %d 个敌人（Boss %d / 精英 %d / 普通 %d）。' % (
        len(entries),
        sum(1 for e in entries if e['type'] == 'BOSS'),
        sum(1 for e in entries if e['type'] == '精英'),
        sum(1 for e in entries if e['type'] == '普通')))
    if list_only:
        for entry in entries[:8]:
            print('  ', entry['no'], entry['name'], entry['type'], entry['element'], entry['mechanics'], '|', entry['icon'].rsplit('/', 1)[-1])
        return

    # 详情并发抓取
    details = {}
    done = 0

    def work(entry):
        time.sleep(DETAIL_DELAY * (hash(entry['no']) % 5) / 5)
        html = fetch(BASE + '/enemy/' + entry['no'] + '/')
        return entry['no'], parse_detail(entry['no'], entry['name'], html)

    with concurrent.futures.ThreadPoolExecutor(max_workers=DETAIL_WORKERS) as pool:
        futures = [pool.submit(work, entry) for entry in entries]
        for future in concurrent.futures.as_completed(futures):
            try:
                no, detail = future.result()
                details[no] = detail
            except Exception as error:  # noqa: BLE001
                print('  ✘ 详情失败：', str(error)[:80])
            done += 1
            if done % 30 == 0 or done == len(entries):
                print('详情进度 %d/%d' % (done, len(entries)))

    items = []
    for entry in entries:
        detail = details.get(entry['no'], {})
        drops_title = entry.pop('dropsTitle', '')
        mechanics = entry['mechanics']
        element = entry['element']
        fields = [
            {'label': '类型', 'value': entry['type']},
            {'label': '元素', 'value': element + ('属性' if element != '无' else '')},
            {'label': '编号', 'value': 'No.' + entry['no']},
        ]
        if detail.get('petName'):
            fields.append({'label': '对应奇波', 'value': detail['petName'] + '（No.' + detail.get('petNo', '') + '）'})
        for label, key in (('攻击基准', 'atkBase'), ('生命基准', 'hpBase'), ('防御基准', 'defBase'), ('架势槽', 'stanceBase')):
            if detail.get(key) is not None:
                row = {'label': label, 'value': '{:,}'.format(detail[key])}
                coef_key = key.replace('Base', '') + 'Coef'
                if detail.get(coef_key) is not None:
                    row['value'] += '（Boss ×%s / 精英 / 普通）' % detail[coef_key]
                fields.append(row)
        if detail.get('critRate'):
            fields.append({'label': '暴击率', 'value': detail['critRate']})
        if detail.get('critDmg'):
            fields.append({'label': '暴击伤害', 'value': detail['critDmg']})
        if detail.get('stanceText'):
            fields.append({'label': '架势机制', 'value': detail['stanceText']})
        sections = []
        if drops_title:
            sections.append({'title': '击杀专属掉落', 'text': drops_title.replace('专属素材掉落: ', '')})
        if detail.get('skills'):
            sections.append({'title': '技能', 'text': '、'.join(detail['skills'])})
        items.append({
            'id': 'enemy-' + entry['no'],
            'no': entry['no'],
            'name': entry['name'],
            'category': entry['type'],
            'element': element,
            'mechanics': mechanics,
            'multihp': entry['multihp'],
            'catchable': entry['catchable'],
            'breakable': entry['breakable'],
            'dropsFlag': entry['dropsFlag'],
            'icon': entry['icon'],
            'tags': [element] if element != '无' else [],
            'summary': (drops_title.split('（')[0].replace('专属素材掉落: ', '') if drops_title else (entry['type'] + '敌人')),
            'desc': detail.get('desc', ''),
            'fields': fields,
            'sections': sections,
            'verified': True,
        })

    payload = {
        'source': 'https://ap-cbt3.csxylic.com/enemy/',
        'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'count': len(items),
        'items': items,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
        handle.write('\n')
    print('✔ 数据已写入 %s（%d 条）' % (OUT_JSON, len(items)))
    ok, fail = collect_icons(items)
    print('✔ 图标下载：成功 %d / 失败 %d' % (ok, fail))
    print('下一步：python scripts/upload_cloud_assets.py --only 敌人 --yes   # 上传图标到 images/detail-assets/敌人/')


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, OSError):
        pass
    main()
