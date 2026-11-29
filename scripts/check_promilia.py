# -*- coding: utf-8 -*-
"""promilia.wiki 数据差异核对（只读，不修改任何数据文件）

用法：
    python scripts/check_promilia.py --board soulessence            # 目录级核对（1 次请求）
    python scripts/check_promilia.py --board soulessence --deep     # 追加详情级核对（逐条详情，限速）
    python scripts/check_promilia.py --board soulessence --no-cache # 强制重拉（默认读 .tmp 快照）

输出：docs/数据核对/promilia-<board>-<日期>.md，并 stdout 摘要。

核对口径（soulessence 灵子）：
  A 详情侧  promilia catalogs/soulessence vs src/data/generated/soul-essence.json（CBT3 75 + promilia 增量）
  B 列表侧  promilia 目录 vs catalogs.json types.spirit（BWIKI 75 条）+ manual-catalogs.js
            spiritSupplement 兜底（catalog.js 运行时按名称去重合并，本脚本按同一口径核对）
描述文案与图标源说明：本仓既有 75 条详情采集自 CBT3（csxylic），promilia 为公测口径，
描述措辞/图标域名差异按「来源口径差异」呈现，是否跟进以人工审阅报告为准。
"""
import argparse
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import promilia_common as pc  # noqa: E402

BOARD_TITLE = {"soulessence": "灵子"}
STARS_TO_RARITY = {5: "SSR", 4: "SR", 3: "R"}


def load_manual_supplement():
    """从 manual-catalogs.js 提取 spiritSupplement 条目名（手工维护块，正则粗提即可）。"""
    path = os.path.join(pc.PROJECT_ROOT, "src", "data", "manual-catalogs.js")
    with open(path, "r", encoding="utf-8") as handle:
        text = handle.read()
    matched = re.search(r"export const spiritSupplement[\s\S]*?(?=\nexport const |\Z)", text)
    if not matched:
        return {}
    block = matched.group(0)
    names = {}
    for item_text in re.findall(r"\{\s*id:[\s\S]*?\}(?=,\s*\n\s*\{|\n\s*\])", block):
        name = re.search(r"name:\s*'([^']+)'", item_text)
        rarity = re.search(r"rarity:\s*'([^']+)'", item_text)
        if name:
            names[pc.normalize_name(name.group(1))] = rarity.group(1) if rarity else ""
    return names


def compare_stats(detail, entry):
    """promilia 详情四维 vs 本仓 stats，返回差异说明列表。"""
    diffs = []
    local_stats = entry.get("stats") or {}
    remote = {}
    for attr in (detail.get("numeric") or {}).get("attributes") or []:
        # promilia 的属性 id 是字符串（"1"/"3"/"5"），本仓映射键为整数
        try:
            key = pc.STAT_IDS.get(int(attr.get("id")))
        except (TypeError, ValueError):
            key = None
        if key and attr.get("values"):
            remote[key] = attr["values"]
    for key in ("hp", "atk", "def"):
        if key in remote and key not in local_stats:
            diffs.append("缺 %s" % key)
        elif key in local_stats and key not in remote:
            diffs.append("promilia 无 %s" % key)
        elif key in remote and key in local_stats and remote[key] != local_stats[key]:
            diffs.append("%s 数值不同(%d级)" % (key, len(remote[key])))
    extra = set(local_stats) - set(remote) - {"brk"}
    if extra:
        diffs.append("本仓多 %s" % ",".join(sorted(extra)))
    return diffs, remote


def compare_skill(detail, entry):
    """promilia skills[0] vs 本仓 skill（名称/图标基名/逐级描述模板）。"""
    local_skill = entry.get("skill")
    remote_skills = detail.get("skills") or []
    if not remote_skills:
        return (["promilia 无技能"], None) if local_skill else ([], None)
    remote = remote_skills[0]
    diffs = []
    remote_levels = [lv.get("description", "") for lv in remote.get("levels") or []]
    remote_packed = pc.compress_levels(remote_levels)
    if not local_skill:
        return ["本仓缺技能"], remote
    if remote.get("title") != local_skill.get("n"):
        diffs.append("技能名 %r≠%r" % (local_skill.get("n"), remote.get("title")))
    local_icon = str(local_skill.get("ic") or "")
    remote_icon = os.path.splitext(str((remote.get("image") or {}).get("url") or "").split("/")[-1])[0]
    if local_icon and remote_icon and os.path.splitext(os.path.basename(local_icon))[0] != remote_icon:
        diffs.append("技能图标基名 %s≠%s" % (os.path.splitext(os.path.basename(local_icon))[0], remote_icon))
    if local_skill.get("lvls") and remote_packed:
        if remote_packed["tpl"] != local_skill["lvls"].get("tpl"):
            diffs.append("逐级描述模板不同")
        elif remote_packed["nums"] != local_skill["lvls"].get("nums"):
            diffs.append("逐级数值不同")
    elif local_skill.get("d") and remote.get("body") and local_skill["d"] != remote.get("body"):
        diffs.append("技能描述文案不同")
    else:
        if remote_levels and not (local_skill.get("lvls") or local_skill.get("d")):
            diffs.append("本仓技能无描述")
    return diffs, remote


def check_soulessence(deep, use_cache, today):
    catalog = pc.fetch_gz_json(pc.catalog_url("soulessence"), use_cache)
    items = catalog.get("items") or []
    soul = pc.load_json(os.path.join("src", "data", "generated", "soul-essence.json"))
    soul_items = soul.get("items") or {}
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    spirit_items = (cat.get("types", {}).get("spirit") or {}).get("items") or []
    spirit_names = {pc.normalize_name(i.get("name")): i for i in spirit_items}
    supplement = load_manual_supplement()

    prom_ids = {str(item.get("id")) for item in items}
    new_detail = [item for item in items if str(item.get("id")) not in soul_items]
    detail_only = sorted(item_id for item_id in soul_items if item_id not in prom_ids)
    list_missing = [item for item in items
                    if pc.normalize_name(item.get("title")) not in spirit_names
                    and pc.normalize_name(item.get("title")) not in supplement]

    lines = []
    lines.append("# promilia.wiki 灵子差异核对（%s）" % today)
    lines.append("")
    lines.append("- 数据源：promilia.wiki 国服公测目录 dataVersion %s，共 %d 条"
                 % (catalog.get("dataVersion", catalog.get("version", "?")), catalog.get("count", len(items))))
    lines.append("- 本仓详情（soul-essence.json）：%d 条；本仓列表（BWIKI %d + spiritSupplement %d）"
                 % (len(soul_items), len(spirit_items), len(supplement)))
    lines.append("- 核对模式：%s" % ("目录级 + 详情级（--deep）" if deep else "目录级（--deep 可加详情核对）"))
    lines.append("")

    # A1 新条目
    lines.append("## 1. promilia 有、本仓详情缺（%d 条）" % len(new_detail))
    if new_detail:
        lines.append("")
        lines.append("| id | 名称 | 星级 | 职业 | 摘要 |")
        lines.append("|---|---|---|---|---|")
        for item in new_detail:
            lines.append("| %s | %s | %d星 | %s | %s |"
                         % (item.get("id"), item.get("title"), pc.stars_from_tags(item.get("tags")),
                            item.get("category", ""), (item.get("summary") or "")[:60]))
    else:
        lines.append("无 ✅")
    lines.append("")

    # A2 本仓独有
    lines.append("## 2. 本仓详情有、promilia 无（%d 条）" % len(detail_only))
    if detail_only:
        lines.append("")
        lines.append("| id | 名称 | 说明 |")
        lines.append("|---|---|---|")
        for item_id in detail_only:
            entry = soul_items[item_id] or {}
            lines.append("| %s | %s | %s |" % (item_id, entry.get("n", "?"),
                                               "CBT3 条目，promilia 公测目录未收录"))
    else:
        lines.append("无 ✅")
    lines.append("")

    # B 列表侧缺口
    lines.append("## 3. 列表侧缺口（promilia 有，BWIKI+兜底均无，%d 条）" % len(list_missing))
    if list_missing:
        lines.append("")
        for item in list_missing:
            lines.append("- %s %s（%d星 %s）" % (item.get("id"), item.get("title"),
                                                pc.stars_from_tags(item.get("tags")), item.get("category", "")))
    else:
        lines.append("无 ✅（promilia 目录已被 BWIKI+spiritSupplement 全覆盖）")
    lines.append("")

    # 字段级差异（目录级就有的字段）
    field_rows = []
    for item in items:
        item_id = str(item.get("id"))
        entry = soul_items.get(item_id)
        if not entry:
            continue
        stars = pc.stars_from_tags(item.get("tags"))
        diffs = []
        if entry.get("n") != item.get("title"):
            diffs.append("名称 %r≠%r" % (entry.get("n"), item.get("title")))
        if stars and entry.get("stars") != stars:
            diffs.append("星级 %s≠%s星" % (entry.get("stars"), stars))
        if item.get("category") and entry.get("prof") != item.get("category"):
            diffs.append("职业 %r≠%r" % (entry.get("prof"), item.get("category")))
        summary = (item.get("summary") or "").strip()
        desc = (entry.get("desc") or "").strip()
        if summary and desc and summary != desc:
            diffs.append("描述文案不同（CBT3/promilia 口径）")
        rarity = STARS_TO_RARITY.get(stars, "")
        spirit_hit = spirit_names.get(pc.normalize_name(item.get("title")))
        if spirit_hit and rarity and spirit_hit.get("rarity") != rarity:
            diffs.append("列表稀有度 %s≠promilia %s星(%s)" % (spirit_hit.get("rarity"), stars, rarity))
        if diffs:
            field_rows.append((item_id, entry.get("n", "?"), "；".join(diffs)))

    lines.append("## 4. 字段差异（本仓详情 vs promilia 目录，%d 条）" % len(field_rows))
    lines.append("")
    if field_rows:
        lines.append("| id | 名称 | 差异 |")
        lines.append("|---|---|---|")
        for item_id, name, diff_text in field_rows:
            lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
    else:
        lines.append("无 ✅")
    lines.append("")

    # deep：详情级（四维/技能）
    stat_diff_rows, skill_diff_rows = [], []
    if deep:
        fetcher = None
        for index, item in enumerate(items):
            item_id = str(item.get("id"))
            entry = soul_items.get(item_id)
            if not entry:
                continue
            if index % 10 == 0:
                print("  deep %d/%d %s" % (index, len(items), item.get("title")), flush=True)
            detail = pc.fetch_gz_json(pc.detail_url("soulessence", item_id), use_cache)
            stat_diffs, _ = compare_stats(detail, entry)
            if stat_diffs:
                stat_diff_rows.append((item_id, entry.get("n", "?"), "；".join(stat_diffs)))
            skill_diffs, _ = compare_skill(detail, entry)
            if skill_diffs:
                skill_diff_rows.append((item_id, entry.get("n", "?"), "；".join(skill_diffs)))
            if index + 1 < len(items):
                import time
                time.sleep(pc.SLEEP_SEC)

        lines.append("## 5. 详情级差异（--deep）")
        lines.append("")
        lines.append("### 5.1 四维数值（%d 条）" % len(stat_diff_rows))
        lines.append("")
        if stat_diff_rows:
            lines.append("| id | 名称 | 差异 |")
            lines.append("|---|---|---|")
            for item_id, name, diff_text in stat_diff_rows:
                lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
        else:
            lines.append("无 ✅")
        lines.append("")
        lines.append("### 5.2 技能（名称/图标基名/逐级描述模板，%d 条）" % len(skill_diff_rows))
        lines.append("")
        if skill_diff_rows:
            lines.append("| id | 名称 | 差异 |")
            lines.append("|---|---|---|")
            for item_id, name, diff_text in skill_diff_rows:
                lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
        else:
            lines.append("无 ✅")
        lines.append("")

    # 结论
    total_issue = len(new_detail) + len(detail_only) + len(list_missing) + len(field_rows)
    lines.append("## 结论")
    lines.append("")
    if total_issue == 0:
        lines.append("灵子板块与 promilia.wiki 目录级口径一致 ✅"
                     + ("（含详情级核对）" if deep else "，详情级核对请追加 --deep。"))
    else:
        lines.append("目录级差异 %d 处；处理顺序建议：新条目补采 → 列表侧兜底 → 字段差异人工审阅。"
                     % total_issue)
    return "\n".join(lines) + "\n", total_issue


def check_pet(deep, use_cache, today):
    """奇波三层核对：战斗 id（qibo-combat）/ 列表名称（qiboWiki）/ 字段与技能。"""
    import time
    catalog = pc.fetch_gz_json(pc.catalog_url("pet"), use_cache)
    items = catalog.get("items") or []
    combat = pc.load_json(os.path.join("src", "data", "generated", "qibo-combat.json"))
    combat_pets = combat.get("pets") or {}
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    qibo_items = (cat.get("types", {}).get("qiboWiki") or {}).get("items") or []
    list_by_name = {pc.normalize_name(i.get("name")): i for i in qibo_items}
    # promilia 兜底条目（collect_promilia.py 生成，catalog.js 并入 qibo 目录）也算已覆盖
    supp_names = set()
    supp_path = os.path.join(pc.PROJECT_ROOT, "src", "data", "generated", "promilia-qibo-supplement.js")
    if os.path.isfile(supp_path):
        supp_match = re.search(r"promiliaQiboSupplement = (\{[\s\S]*\});\s*$", open(supp_path, encoding="utf-8").read())
        if supp_match:
            try:
                supp_data = json.loads(supp_match.group(1))
                supp_names = {pc.normalize_name(i.get("name")) for i in supp_data.get("items") or []}
            except ValueError:
                pass

    prom_by_id = {str(i.get("id")): i for i in items}
    new_ids = [item for item in items if str(item.get("id")) not in combat_pets]
    only_combat = sorted(pid for pid in combat_pets if pid not in prom_by_id)
    new_names = [item for item in items if pc.normalize_name(item.get("title")) not in list_by_name
                   and pc.normalize_name(item.get("title")) not in supp_names]
    only_list = [entry for name, entry in list_by_name.items()
                 if name not in {pc.normalize_name(i.get("title")) for i in items}]

    lines = [
        "# promilia.wiki 奇波差异核对（%s）" % today,
        "",
        "- promilia 目录 %d 条；本仓战斗数据 %d 只（CBT3）；本仓列表 %d 条（BWIKI）"
        % (len(items), len(combat_pets), len(qibo_items)),
        "- 核对模式：%s" % ("目录级 + 详情级（--deep，详情快照同步入缓存）" if deep else "目录级"),
        "",
        "## 1. 公测新奇波（promilia 有，本仓战斗数据无，%d 只）" % len(new_ids),
        "",
    ]
    if new_ids:
        lines.append("| id | 名称 | 元素 | 阶段 | 定位 | 图鉴号 |")
        lines.append("|---|---|---|---|---|---|")
        for item in new_ids:
            facets = item.get("facets") or {}
            lines.append("| %s | %s | %s | %s | %s | NO.%s |" % (
                item.get("id"), item.get("title"), item.get("category", ""),
                "、".join(facets.get("阶段") or []), "、".join(facets.get("战斗定位") or []),
                item.get("iconographyNumber", "?")))
    else:
        lines.append("无 ✅")
    lines.append("")
    lines.append("## 2. 本仓战斗数据有、promilia 无（%d 只）" % len(only_combat))
    lines.append("")
    lines.append("无 ✅（promilia 公测目录完整覆盖 CBT3 全部战斗 id）" if not only_combat
                 else "\n".join("- %s" % pid for pid in only_combat))
    lines.append("")
    lines.append("## 3. 列表名称侧（promilia 有，BWIKI 列表无，%d 条）" % len(new_names))
    lines.append("")
    if new_names:
        for item in new_names:
            in_combat = str(item.get("id")) in combat_pets
            lines.append("- %s %s（%s）%s" % (item.get("id"), item.get("title"),
                                              item.get("category", ""),
                                              "——战斗数据已有，仅列表缺" if in_combat else "——战斗数据也缺，需新增"))
    lines.append("")
    lines.append("## 4. BWIKI 列表独有名称（promilia 无，%d 条，疑公测改名/下架，需人工审阅）" % len(only_list))
    lines.append("")
    if only_list:
        for entry in only_list:
            lines.append("- %s（tags: %s）" % (entry.get("name"), ",".join(entry.get("tags") or [])))
    else:
        lines.append("无 ✅")
    lines.append("")

    # 字段差异（按名称配对的既有条目）
    field_rows = []
    for item in items:
        entry = list_by_name.get(pc.normalize_name(item.get("title")))
        if not entry:
            continue
        diffs = []
        summary = (item.get("summary") or "").strip()
        if summary and (entry.get("summary") or "").strip() != summary:
            diffs.append("描述文案不同")
        list_elements = {t for t in entry.get("tags") or []}
        prom_elements = {part for part in (item.get("category") or "").replace(" ", "").split("、") if part}
        if list_elements and prom_elements and list_elements != prom_elements:
            diffs.append("元素 %s≠%s" % ("/".join(sorted(list_elements)), "/".join(sorted(prom_elements))))
        facets = item.get("facets") or {}
        list_fields = {f.get("label"): f.get("value") for f in entry.get("fields") or []}
        stage = "、".join(facets.get("阶段") or [])
        if stage and list_fields.get("阶段") and list_fields["阶段"] != stage:
            diffs.append("阶段 %s≠%s" % (list_fields["阶段"], stage))
        race = "、".join(facets.get("种族") or [])
        if race and list_fields.get("种族") and list_fields["种族"] != race:
            diffs.append("种族 %s≠%s" % (list_fields["种族"], race))
        if diffs:
            field_rows.append((item.get("id"), item.get("title"), "；".join(diffs)))

    lines.append("## 5. 列表字段差异（名称配对，%d 条）" % len(field_rows))
    lines.append("")
    if field_rows:
        lines.append("| id | 名称 | 差异 |")
        lines.append("|---|---|---|")
        for item_id, name, diff_text in field_rows[:40]:
            lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
        if len(field_rows) > 40:
            lines.append("")
            lines.append("（其余 %d 条见报告文件同表）" % (len(field_rows) - 40))
            for item_id, name, diff_text in field_rows[40:]:
                lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
    else:
        lines.append("无 ✅")
    lines.append("")

    # deep：缓存全部详情 + 技能名集对比
    battle_name_rows = []
    if deep:
        for index, item in enumerate(items):
            item_id = str(item.get("id"))
            if index % 20 == 0:
                print("  deep %d/%d %s" % (index, len(items), item.get("title")), flush=True)
            detail = pc.fetch_gz_json(pc.detail_url("pet", item_id), use_cache)
            combat_entry = combat_pets.get(item_id)
            if combat_entry:
                battle = (detail.get("petSkills") or {}).get("battle") or []
                remote_names = [s.get("title") for s in battle]
                local_names = [s.get("n") for s in combat_entry.get("b") or []]
                if remote_names and local_names and remote_names != local_names:
                    battle_name_rows.append((item_id, item.get("title"),
                                             "技能名/顺序 %s≠%s" % ("|".join(local_names), "|".join(remote_names))))
            if index + 1 < len(items):
                time.sleep(pc.SLEEP_SEC)
        lines.append("## 6. 战斗技能名集差异（--deep，%d 只；数值校准在合并阶段做）" % len(battle_name_rows))
        lines.append("")
        if battle_name_rows:
            lines.append("| id | 名称 | 差异 |")
            lines.append("|---|---|---|")
            for item_id, name, diff_text in battle_name_rows:
                lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
        else:
            lines.append("无 ✅（204 只战斗技能名集一致）")
        lines.append("")

    total_issue = len(new_ids) + len(only_combat) + len(new_names) + len(only_list) + len(field_rows)
    lines.append("## 结论")
    lines.append("")
    lines.append("公测新增 %d 只（战斗+列表需补齐）；BWIKI 独有 %d 条待人工审阅；既有条目列表字段差异 %d 条。"
                 % (len(new_ids), len(only_list), len(field_rows)))
    return "\n".join(lines) + "\n", total_issue


HERO_FIELD_RULES = (
    # (字段, promilia 取值函数, 比较模式)  阵营两站粒度不同（BWIKI 王国级 / promilia 区域级），只报告不强并
    ("元素", lambda item, f: "、".join(f.get("元素") or []), "set"),
    ("职业", lambda item, f: (f.get("职业") or [""])[0], "exact"),
    ("稀有度", lambda item, f: (f.get("稀有度") or [""])[0], "exact"),
    ("种族", lambda item, f: (f.get("种族") or [""])[0], "exact"),
    ("武器", lambda item, f: (item.get("tags") or [""])[0], "exact"),
    ("阵营", lambda item, f: (f.get("阵营") or [""])[0], "taxonomy"),
)


def check_hero(deep, use_cache, today):
    """角色核对：promilia 23（星临者女/男两条）vs 本仓 BWIKI 口径 24（星临者单条）。"""
    catalog = pc.fetch_gz_json(pc.catalog_url("hero"), use_cache)
    items = catalog.get("items") or []
    info = pc.load_json(os.path.join("src", "data", "generated", "character-bwiki-info.json"))
    info_by_name = {pc.normalize_name(c.get("name")): c for c in info.get("characters") or []}
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    char_items = (cat.get("types", {}).get("charWiki") or {}).get("items") or []
    char_names = {pc.normalize_name(i.get("name")) for i in char_items}
    covered = set(info_by_name) | char_names
    prom_names = {pc.normalize_name(i.get("title")) for i in items}
    prom_stripped = {re.sub(r"（[男女]）$", "", name) for name in prom_names}

    def local_key(item):
        name = pc.normalize_name(item.get("title"))
        if name in covered:
            return name
        stripped = re.sub(r"（[男女]）$", "", name)
        return stripped if stripped in covered else name

    new_rows, field_rows = [], []
    for item in items:
        key = local_key(item)
        entry = info_by_name.get(key)
        if entry is None and key not in char_names:
            new_rows.append(item)
            continue
        f = item.get("facets") or {}
        diffs = []
        for field, getter, mode in HERO_FIELD_RULES:
            remote = getter(item, f)
            local_value = (entry or {}).get("fields", {}).get(field, "")
            if not remote or not local_value:
                continue
            if mode == "set":
                local_parts = sorted(re.split("[、,，]", local_value))
                remote_parts = remote.split("、")
                if len(local_parts) != len(remote_parts) or local_parts != sorted(remote_parts):
                    diffs.append("元素 %s≠%s" % (local_value, remote))
            elif mode == "exact" and local_value != remote:
                diffs.append("%s %s≠%s" % (field, local_value, remote))
            elif mode == "taxonomy" and local_value != remote:
                diffs.append("阵营口径不同 %s(BWIKI 王国级)≠%s(promilia 区域级)" % (local_value, remote))
        if diffs:
            field_rows.append((item.get("id"), item.get("title"), "；".join(diffs)))

    missing = sorted(name for name in covered
                     if name not in prom_names and name not in prom_stripped)

    lines = [
        "# promilia.wiki 角色差异核对（%s）" % today,
        "",
        "- promilia %d 条（星临者女/男两条）；本仓 BWIKI 列表 %d 条（星临者单条）+ bwiki-info %d 条"
        % (len(items), len(char_items), len(info.get("characters") or [])),
        "",
        "## 1. promilia 有、本仓无（%d 条）" % len(new_rows),
        "",
    ]
    if new_rows:
        lines.extend("- %s %s" % (i.get("id"), i.get("title")) for i in new_rows)
    else:
        lines.append("无 ✅")
    lines.append("")
    lines.append("## 2. 本仓有、promilia 无（%d 条）" % len(missing))
    lines.append("")
    lines.append("、".join(missing) if missing else "无 ✅（星临者单条对应 promilia 女/男两条）")
    lines.append("")
    lines.append("## 3. 字段差异（%d 条；阵营为口径差异不自动合并）" % len(field_rows))
    lines.append("")
    if field_rows:
        lines.append("| id | 名称 | 差异 |")
        lines.append("|---|---|---|")
        for item_id, name, diff_text in field_rows:
            lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
    else:
        lines.append("无 ✅")
    lines.append("")
    lines.append("## 说明")
    lines.append("")
    lines.append("- 详情页（pkg-character/detail.vue）技能仍走 CBT3 记录流口径（运行时 parseSkills 解析），")
    lines.append("  promilia 结构化技能接入需详情页改造，列 Phase D 后处理；本仓 23 名角色 sourceId 与 promilia id 一致。")
    total_issue = len(new_rows) + len(missing) + len(field_rows)
    return "\n".join(lines) + "\n", total_issue


P1_BOARD_CONFIG = {
    # promilia board -> 本仓 catalogs.json types 键
    "equipment": {"local_type": "equipment", "label": "装备"},
    "items": {"local_type": "item", "label": "物品"},
    "food": {"local_type": "food", "label": "料理"},
}


def _prom_star(item):
    for tag in item.get("tags") or []:
        matched = re.match(r"^(\d+)星$", str(tag))
        if matched:
            return matched.group(1) + "星"
    return ""


def check_p1(board, deep, use_cache, today):
    """P1 目录级核对：装备/物品/料理（名称对齐 + 星级 + 描述措辞覆盖）。"""
    cfg = P1_BOARD_CONFIG[board]
    catalog = pc.fetch_gz_json(pc.catalog_url(board), use_cache)
    items = catalog.get("items") or []
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    local_items = (cat.get("types", {}).get(cfg["local_type"]) or {}).get("items") or []
    local_by_name = {pc.normalize_name(i.get("name")): i for i in local_items}
    # promilia P1 兜底条目（collect_promilia.py 生成的 promilia-p1-supplement.js）也算已覆盖
    supp_path = os.path.join(pc.PROJECT_ROOT, "src", "data", "generated", "promilia-p1-supplement.js")
    if os.path.isfile(supp_path):
        supp_match = re.search(r"promiliaP1Supplement = (\{[\s\S]*\});\s*$", open(supp_path, encoding="utf-8").read())
        if supp_match:
            try:
                supp_items = (json.loads(supp_match.group(1)).get(cfg["local_type"]) or {}).get("items") or []
                for entry in supp_items:
                    local_by_name.setdefault(pc.normalize_name(entry.get("name")), entry)
            except ValueError:
                pass
    prom_by_name = {pc.normalize_name(i.get("title")): i for i in items}

    new_rows = [i for i in items if pc.normalize_name(i.get("title")) not in local_by_name]
    missing = [i.get("name") for i in local_items if pc.normalize_name(i.get("name")) not in prom_by_name]

    rarity_rows, wording_rows = [], []
    for item in items:
        local = local_by_name.get(pc.normalize_name(item.get("title")))
        if not local:
            continue
        prom_star = _prom_star(item)
        if prom_star and local.get("rarity") and local["rarity"] != prom_star:
            rarity_rows.append((item.get("id"), item.get("title"), "%s≠%s" % (local["rarity"], prom_star)))
        summary = (item.get("summary") or "").strip()
        desc = (local.get("desc") or "")
        if summary and summary not in desc:
            wording_rows.append((item.get("id"), item.get("title")))

    lines = [
        "# promilia.wiki %s差异核对（%s）" % (cfg["label"], today),
        "",
        "- promilia %d 条；本仓 BWIKI 口径 %d 条" % (len(items), len(local_items)),
        "",
        "## 1. 公测新增（promilia 有，本仓无，%d 条）" % len(new_rows),
        "",
    ]
    if new_rows:
        lines.append("| id | 名称 | 分类 | 星级 |")
        lines.append("|---|---|---|---|")
        for item in new_rows:
            lines.append("| %s | %s | %s | %s |" % (item.get("id"), item.get("title"),
                                                    item.get("category", ""), _prom_star(item)))
    else:
        lines.append("无 ✅")
    lines.append("")
    lines.append("## 2. 本仓有、promilia 无（%d 条）" % len(missing))
    lines.append("")
    lines.append("、".join(missing[:60]) + ("…" if len(missing) > 60 else "") if missing else "无 ✅")
    lines.append("")
    lines.append("## 3. 星级差异（%d 条）" % len(rarity_rows))
    lines.append("")
    if rarity_rows:
        lines.append("| id | 名称 | 本仓≠promilia |")
        lines.append("|---|---|---|")
        for item_id, name, diff_text in rarity_rows[:40]:
            lines.append("| %s | %s | %s |" % (item_id, name, diff_text))
        if len(rarity_rows) > 40:
            lines.append("| … | 其余 %d 条见合并阶段 | |" % (len(rarity_rows) - 40))
    else:
        lines.append("无 ✅")
    lines.append("")
    lines.append("## 4. 描述措辞差异（本仓 desc 不含 promilia summary，%d 条；BWIKI 复合文案口径，合并阶段仅统计不逐条覆写）" % len(wording_rows))
    lines.append("")
    lines.append("、".join("%s %s" % (i, n) for i, n in wording_rows[:30]) + ("…" if len(wording_rows) > 30 else "") if wording_rows else "无 ✅")
    lines.append("")
    total_issue = len(new_rows) + len(missing) + len(rarity_rows)
    return "\n".join(lines) + "\n", total_issue


def main():
    parser = argparse.ArgumentParser(description="promilia.wiki 差异核对（只读）")
    parser.add_argument("--board", required=True, help="板块：soulessence/pet/hero/equipment/items/food")
    parser.add_argument("--deep", action="store_true", help="追加详情级核对（逐条详情请求，限速）")
    parser.add_argument("--no-cache", action="store_true", help="忽略 .tmp 快照强制重拉")
    args = parser.parse_args()

    today = datetime.date.today().isoformat()
    if args.board == "soulessence":
        md, issue_count = check_soulessence(args.deep, not args.no_cache, today)
    elif args.board == "pet":
        md, issue_count = check_pet(args.deep, not args.no_cache, today)
    elif args.board == "hero":
        md, issue_count = check_hero(args.deep, not args.no_cache, today)
    elif args.board in P1_BOARD_CONFIG:
        md, issue_count = check_p1(args.board, args.deep, not args.no_cache, today)
    else:
        print("板块 %r 尚未接入（按 P0→P1→P2 顺序在 check_promilia.py 增加适配器）" % args.board)
        sys.exit(2)
    report_path = pc.write_report("promilia-%s-%s.md" % (args.board, today), md)
    print("报告：%s" % report_path)
    print("完成：目录级差异 %s 处" % issue_count)


if __name__ == "__main__":
    main()
