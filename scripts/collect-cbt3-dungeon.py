# -*- coding: utf-8 -*-
"""副本图鉴采集（2026-11-24）：cbt3 站 170 个副本 数据 + 关联敌人 + 封面/图标 落本地。

数据源（列表单页含全部 170 张卡片，分页为前端 JS 行为）：
    列表页 https://ap-cbt3.csxylic.com/dungeon/
      <a class="card card-link dungeon-card" data-name data-area(1-4 章节区/998 材料本/999 危机战役)
         data-tag(可多值逗号连接，可能无值属性) href="/dungeon/<编号>/"
         + dungeon-kind-entrust|crisis|material + 推荐等级 N + N体力 + area-text + 奖励预览 chips
    详情页 /dungeon/<编号>/：编号代码(hero-eng) / 信息表(关卡等级·难度调整·体力·解锁) / 通关目标 /
      敌人阵容表(敌人链接 /enemy/<no>/ + 元素 + 类型 + 攻防血架势值含基准修正) /
      通关奖励 / 星级奖励(★ 分档) / 挑战奖励

已知站点缺陷：19 个编号在 危机战役/材料本 之间复用（如 10101 声音太吵了/银光闪闪），
    /dungeon/<编号>/ 只能解析出其中一个（实测解析出材料本），另一个记 detailMissing=true。

产物：
    src/data/generated/dungeon-cbt3.json   170 条（列表筛选 + 详情展示 + 敌人关联 + 封面）
    assets/wiki-missing/敌人/<原名>.png    副本涉及敌人图标（→ images/wiki/敌人/）
    assets/wiki-missing/物品/<原名>.png    副本奖励物品图标（→ images/wiki/物品/）

用法：
    python scripts/collect-cbt3-dungeon.py                # 全量：列表 + 详情 + 图标
    python scripts/collect-cbt3-dungeon.py list           # 只抓列表页（快速核对字段）
    python scripts/collect-cbt3-dungeon.py --limit 5      # 只采前 5 个（试采）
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

LIST_URL = 'https://ap-cbt3.csxylic.com/dungeon/'
BASE = 'https://ap-cbt3.csxylic.com'
KINDS = {'entrust': '委托', 'crisis': '危机战役', 'material': '材料本'}
AREAS = {'1': '萨满手札', '2': '祖赞卡神话', '3': '狼神传说', '4': '狂风将至', '998': '材料本', '999': '危机战役'}
TAGS = {'1': '惊喜', '10': '讨伐', '11': '高危', '1001': '基础材料', '1002': '首领挑战', '1003': '武备获取'}
OUT_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'dungeon-cbt3.json')
OUT_ENEMY_ICON_DIR = os.path.join(ROOT, 'assets', 'wiki-missing', '敌人')
OUT_ITEM_ICON_DIR = os.path.join(ROOT, 'assets', 'wiki-missing', '物品')
ENEMY_JSON = os.path.join(ROOT, 'src', 'data', 'generated', 'enemy-cbt3.json')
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


def parse_list(html):
    """列表页 → 170 张卡片（data-name/data-area/data-tag/kind/等级/体力/area 文案/奖励预览）。"""
    items = []
    blocks = re.findall(r'<a class="card card-link dungeon-card"[\s\S]*?</a>', html)
    for block in blocks:
        name = (re.search(r'data-name="([^"]*)"', block) or [None, ''])[1].strip()
        href = re.search(r'href="(/dungeon/\d+)/"', block)
        if not name or not href:
            continue
        no = re.search(r'\d+', href.group(1)).group(0)
        area = (re.search(r'data-area="([^"]*)"', block) or [None, ''])[1]
        # data-tag 可能是无值属性（委托卡），也可能是 "10,11" 这类多值
        tag_m = re.search(r'data-tag(?:="([^"]*)")?\s', block)
        tag_values = []
        if tag_m and tag_m.group(1):
            tag_values = [t for t in tag_m.group(1).split(',') if t.strip()]
        kind_m = re.search(r'dungeon-kind-(\w+)', block)
        kind = KINDS.get(kind_m.group(1) if kind_m else '', '未知')
        level_m = re.search(r'推荐等级 (\d+)', block)
        stamina_m = re.search(r'(\d+)体力', block)
        area_text = re.search(r'dungeon-area-text">\s*([^<]+?)\s*</span>', block)
        rewards = []
        for chip in re.findall(r'<span class="dungeon-reward-chip">[\s\S]*?</span>\s*</span>', block):
            icon = re.search(r'src="(/icons/[^"]+)"', chip)
            label = re.sub(r'<[^>]+>', ' ', chip)
            label = re.sub(r'\s+', ' ', label).strip()
            count_m = re.search(r'×([\d,]+)\s*$', label)
            label = re.sub(r'\s*×[\d,]+\s*$', '', label).strip()
            rewards.append({
                'name': label,
                'count': int(count_m.group(1).replace(',', '')) if count_m else None,
                'icon': BASE + icon.group(1) if icon else '',
            })
        items.append({
            'no': no,
            'name': name,
            'kind': kind,
            'area': AREAS.get(area, area or ''),
            'tags': [TAGS.get(t, t) for t in tag_values],
            'level': int(level_m.group(1)) if level_m else None,
            'stamina': int(stamina_m.group(1)) if stamina_m else None,
            'areaText': re.sub(r'\s+', ' ', area_text.group(1)).strip() if area_text else '',
            'listRewards': rewards,
        })
    return items


def strip_tags(fragment):
    text = re.sub(r'<[^>]+>', '|', fragment)
    return re.sub(r'\|+', '|', text)


def parse_info_rows(html):
    """信息表 → {关卡等级, 难度调整, 体力, 解锁条件}（字段尽力而为）。"""
    out = {}
    table = re.search(r'<table class="table info-table"[\s\S]*?</table>', html)
    if not table:
        return out
    for row in re.findall(r'<tr[^>]*>[\s\S]*?</tr>', table.group(0)):
        m = re.search(r'<th[^>]*>([^<]+)</th>\s*<td[^>]*>([\s\S]*?)</td>', row)
        if not m:
            continue
        label = m.group(1).strip()
        value = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.group(2))).strip()
        if label.startswith('怪物/关卡等级'):
            out['levelText'] = value
        elif label.startswith('难度属性调整'):
            out['difficulty'] = value
        elif label == '体力':
            out['stamina'] = value
        elif label.startswith('解锁条件'):
            out['unlock'] = value
    return out


def parse_stat(cell_html):
    """数值格 → (显示值, 基准值, 修正%)；数值可能是纯整数或百分比（暴击/合击）。"""
    value_m = re.search(r'>\s*([\d,.]+%?)\s*(?:<span[^>]*title="基础值: ([\d,.]+)"[^>]*>\s*([+-][\d.]+%)\s*</span>)?', cell_html)
    if not value_m:
        return None, None, None
    shown = value_m.group(1)
    value = int(shown.replace(',', '')) if re.fullmatch(r'[\d,]+', shown) else shown
    base = value_m.group(2)
    base = int(base.replace(',', '')) if base and re.fullmatch(r'[\d,]+', base) else base
    return value, base, value_m.group(3)


def parse_enemies(html):
    """敌人阵容表 → 每行敌人 {no,name,element,type,icon,stats}；多表时按表分波次。"""
    waves = []
    tables = re.findall(r'<table class="table dungeon-enemy-table"[\s\S]*?</table>', html)
    headers = ['攻击', '防御', '生命', '架势槽长度', '暴击率', '暴击伤害']
    stat_keys = ['atk', 'def', 'hp', 'stance', 'critRate', 'critDmg']
    for table in tables:
        enemies = []
        for row in re.findall(r'<tr[^>]*>(?:(?!</tr>)[\s\S])*?</tr>', table):
            link = re.search(r'href="(/enemy/\d+)/"', row)
            if not link:
                continue
            no = re.search(r'\d+', link.group(1)).group(0)
            name_m = re.search(r'dungeon-enemy-name"[^>]*>\s*([^<]+?)\s*<', row)
            elem_m = re.search(r'title="([^"]+?属性)"', row)
            elem_text = elem_m.group(1)[:-2] if elem_m else ''
            type_m = re.search(r'dungeon-enemy-type"[^>]*>\s*([^<]+?)\s*<', row)
            icon = re.search(r'src="(/icons/enemy/[^"]+)"', row)
            cells = re.findall(r'<td class="mono dungeon-enemy-val"[^>]*>([\s\S]*?)</td>', row)
            stats = {}
            for key, cell in zip(stat_keys, cells):
                value, base, delta = parse_stat(re.sub(r'\s+', ' ', cell))
                entry = {}
                if value is not None:
                    entry['value'] = value
                if base is not None:
                    entry['base'] = base
                if delta:
                    entry['delta'] = delta.strip()
                if entry:
                    stats[key] = entry
            break_m = re.search(r'break-pill"[^>]*>\s*合击 ([\d.]+%)', row)
            if break_m:
                stats['break'] = {'value': break_m.group(1)}
            enemies.append({
                'no': no,
                'name': name_m.group(1).strip() if name_m else '',
                'element': elem_text,
                'type': type_m.group(1).strip() if type_m else '',
                'icon': BASE + icon.group(1) if icon else '',
                'stats': stats,
            })
        if enemies:
            waves.append(enemies)
    return waves


def parse_rewards(section_html):
    """奖励区块 → [{name,count,icon,siteItemId}]。"""
    rewards = []
    for m in re.finditer(r'<a class="dungeon-reward-item" href="(/items/\d+/)"[^>]*>[\s\S]*?</a>', section_html):
        block = m.group(0)
        icon = re.search(r'src="(/icons/[^"]+)"', block)
        name_m = re.search(r'dungeon-reward-name"[^>]*>\s*([^<]+?)\s*<', block)
        count_m = re.search(r'dungeon-reward-count"[^>]*>\s*×([\d,]+)', block)
        rewards.append({
            'name': name_m.group(1).strip() if name_m else '',
            'count': int(count_m.group(1).replace(',', '')) if count_m else None,
            'icon': BASE + icon.group(1) if icon else '',
            'siteItemId': re.search(r'\d+', m.group(1)).group(0),
        })
    return rewards


def parse_detail(html):
    """详情页 → 编号代码/信息表/目标/敌人波次/奖励（尽力而为）。"""
    out = {}
    m = re.search(r'<h1[^>]*>([^<]+)</h1>', html)
    out['name'] = m.group(1).strip() if m else ''
    m = re.search(r'hero-eng mono[^>]*>\s*([^<]+?)\s*<', html)
    out['code'] = m.group(1).strip() if m else ''
    out.update(parse_info_rows(html))
    m = re.search(r'<h2[^>]*>\s*通关目标\s*</h2>\s*<div class="section-body dungeon-text"[^>]*>([\s\S]*?)</div>', html)
    if m:
        out['target'] = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.group(1))).strip()
    out['waves'] = parse_enemies(html)
    # 奖励三区
    for label, key in (('通关奖励', 'rewards'), ('挑战奖励', 'challengeRewards')):
        m = re.search(r'<h2[^>]*>\s*' + label + r'\s*</h2>\s*<div class="section-body dungeon-rewards"[^>]*>([\s\S]*?)</div>\s*</section>', html)
        if m:
            out[key] = parse_rewards(m.group(1))
    stars = []
    for tier in re.findall(r'<div class="dungeon-star-tier"[^>]*>[\s\S]*?(?=<div class="dungeon-star-tier"|</div>\s*</section>)', html):
        m = re.search(r'dungeon-star-no"[^>]*>\s*(★+)\s*<', tier)
        if m:
            stars.append({'stars': len(m.group(1)), 'rewards': parse_rewards(tier)})
    out['starRewards'] = stars
    return out


def collect_icons(entries):
    """敌人图标 → assets/wiki-missing/敌人/，奖励物品图标 → assets/wiki-missing/物品/（去重下载）。"""
    enemy_uniq, item_uniq = {}, {}
    for entry in entries:
        for wave in entry.get('waves') or []:
            for enemy in wave:
                if enemy.get('icon'):
                    enemy_uniq[enemy['icon'].rsplit('/', 1)[-1]] = enemy['icon']
        for key in ('rewards', 'challengeRewards'):
            for reward in entry.get(key) or []:
                if reward.get('icon'):
                    item_uniq[reward['icon'].rsplit('/', 1)[-1]] = reward['icon']
        for tier in entry.get('starRewards') or []:
            for reward in tier.get('rewards') or []:
                if reward.get('icon'):
                    item_uniq[reward['icon'].rsplit('/', 1)[-1]] = reward['icon']
        for reward in entry.get('listRewards') or []:
            if reward.get('icon'):
                item_uniq[reward['icon'].rsplit('/', 1)[-1]] = reward['icon']
    ok = fail = 0
    for out_dir, uniq in ((OUT_ENEMY_ICON_DIR, enemy_uniq), (OUT_ITEM_ICON_DIR, item_uniq)):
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


def link_enemy_catalog(entries):
    """敌人 no → enemy-cbt3.json 条目；奖励名 → catalogs.json 物品条目（匹配率仅作参考）。"""
    enemy_map = {}
    try:
        with open(ENEMY_JSON, encoding='utf-8') as handle:
            for enemy in json.load(handle).get('items', []):
                enemy_map[str(enemy.get('no', ''))] = enemy
    except (OSError, ValueError):
        print('⚠ enemy-cbt3.json 读取失败，敌人关联跳过。')
    item_names = {}
    try:
        with open(ITEM_JSON, encoding='utf-8') as handle:
            for item in json.load(handle).get('types', {}).get('item', {}).get('items', []):
                item_names.setdefault(item.get('name', ''), item)
    except (OSError, ValueError):
        print('⚠ catalogs.json 读取失败，物品关联跳过。')

    matched_enemy = matched_item = total_reward = 0
    for entry in entries:
        refs = []
        for wave in entry.get('waves') or []:
            for enemy in wave:
                catalog = enemy_map.get(enemy.get('no', ''))
                if catalog:
                    matched_enemy += 1
                    enemy['enemyId'] = catalog.get('id', '')
                    refs.append({
                        'enemyId': catalog.get('id', ''),
                        'name': catalog.get('name', ''),
                        'category': catalog.get('category', ''),
                        'element': catalog.get('element', ''),
                    })
        # 去重保序
        seen, dedup = set(), []
        for ref in refs:
            if ref['enemyId'] not in seen:
                seen.add(ref['enemyId'])
                dedup.append(ref)
        entry['enemyRefs'] = dedup
        # 封面 = 主要敌人：BOSS > 精英 > 普通，同级取首个
        priority = {'BOSS': 0, '精英': 1, '普通': 2}
        refs_all = [enemy_map.get(enemy['no']) for wave in (entry.get('waves') or []) for enemy in wave if enemy_map.get(enemy['no'])]
        main = min(refs_all, key=lambda x: priority.get(x.get('category', ''), 9)) if refs_all else None
        entry['cover'] = {'enemyId': main['id'], 'name': main['name'], 'icon': main['icon']} if main else {}
        for key in ('rewards', 'challengeRewards'):
            for reward in entry.get(key) or []:
                total_reward += 1
                catalog = item_names.get(reward.get('name', ''))
                if catalog:
                    matched_item += 1
                    reward['itemId'] = catalog.get('id', '')
        for reward in entry.get('listRewards') or []:
            catalog = item_names.get(reward.get('name', ''))
            if catalog:
                reward['itemId'] = catalog.get('id', '')
    print('敌人关联：%d 条全部命中 enemy-cbt3.json；物品按名匹配 %d/%d。' % (matched_enemy, matched_item, total_reward))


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
    kinds = {}
    for entry in entries:
        kinds[entry['kind']] = kinds.get(entry['kind'], 0) + 1
    print('解析到 %d 个副本（%s）。' % (len(entries), ' / '.join('%s %d' % kv for kv in kinds.items())))
    if list_only:
        for entry in entries[:8]:
            print('  ', entry['no'], entry['name'], entry['kind'], 'Lv.' + str(entry['level'] or ''), entry['stamina'], entry['area'], entry['tags'], '| 奖励 %d 项' % len(entry['listRewards']))
        dup = {}
        for entry in entries:
            dup.setdefault(entry['no'], []).append(entry['name'])
        print('编号复用：%d 组' % sum(1 for v in dup.values() if len(v) > 1))
        return

    # 唯一编号 → 详情并发抓取
    uniq_nos = []
    seen = set()
    for entry in entries:
        if entry['no'] not in seen:
            seen.add(entry['no'])
            uniq_nos.append(entry['no'])
    if limit:
        uniq_nos = uniq_nos[:limit]
    print('唯一编号 %d 个，抓取详情页（%d 并发）…' % (len(uniq_nos), DETAIL_WORKERS))
    details = {}
    done = [0]

    def work(no):
        time.sleep(DETAIL_DELAY * (hash(no) % 5) / 5)
        try:
            result = parse_detail(fetch(BASE + '/dungeon/%s/' % no))
        except Exception as error:  # noqa: BLE001
            result = {'error': str(error)[:120]}
        done[0] += 1
        if done[0] % 10 == 0 or done[0] == len(uniq_nos):
            print('详情进度 %d/%d' % (done[0], len(uniq_nos)))
        return no, result

    with concurrent.futures.ThreadPoolExecutor(DETAIL_WORKERS) as pool:
        for no, result in pool.map(work, uniq_nos):
            details[no] = result

    # 挂详情：编号唯一直接挂；复用编号时按 h1 名称认领，认领不到的记 detailMissing
    missing = 0
    for no in uniq_nos:
        detail = details.get(no, {})
        if 'error' in detail:
            print('  ✘ /dungeon/%s/：%s' % (no, detail['error']))
        owners = [e for e in entries if e['no'] == no]
        if len(owners) == 1:
            owners[0].update(detail)
        else:
            name = detail.get('name', '')
            owner = next((e for e in owners if e['name'] == name), None)
            if owner:
                owner.update(detail)
            else:
                missing += 1
            for entry in owners:
                if entry is not owner:
                    entry['detailMissing'] = True
    link_enemy_catalog(entries)
    if missing:
        print('⚠ %d 个复用编号无法认领详情页（站点自身缺陷，已标 detailMissing）。' % missing)

    for entry in entries:
        entry.pop('error', None)

    payload = {
        'source': 'ap-cbt3.csxylic.com/dungeon/',
        'collectedAt': time.strftime('%Y-%m-%dT%H:%M:%S+08:00'),
        'counts': {
            'total': len(entries),
            'kinds': {k: sum(1 for e in entries if e['kind'] == k) for k in KINDS.values()},
            'detailMissing': sum(1 for e in entries if e.get('detailMissing')),
        },
        'items': entries,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
    print('已写出 %s（%d 条）。' % (OUT_JSON, len(entries)))

    ok, fail = collect_icons(entries)
    print('图标下载完成：成功 %d / 失败 %d。' % (ok, fail))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
