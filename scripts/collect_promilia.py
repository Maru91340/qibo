# -*- coding: utf-8 -*-
"""promilia.wiki 公测数据补齐合并（以 promilia.wiki 国服公测为准，2026-11-29 计划落地）

用法：
    python scripts/collect_promilia.py --board soulessence            # dry-run：只列变更，不写文件
    python scripts/collect_promilia.py --board soulessence --yes      # 实际写入 src/data/generated/
    python scripts/collect_promilia.py --board soulessence --no-cache # 强制重拉 promilia 数据

合并规则（soulessence 灵子，本仓 77 条详情 vs promilia 公测目录）：
  1. n/stars/prof/desc  ← promilia 目录（title/tags星级/category/summary），不同则更新；
     prof 变为「全职业通用」时删除失配的 profIc，五大职业按 PROFESSION_ICONS 同步图标路径。
  2. stats.hp/atk/def    ← promilia 详情 numeric（id 5/1/3，公测平衡数值）；
     stats.brk           ← id 230 破韧值（本仓缺的补上）。
     比率属性（1001 攻击加成等）与 2229 超限强度固定加成不入库：详情页 ATTR_META 固定
     只渲染 hp/atk/def/brk，入悬空数据无意义；后续页面增强另行立项。
  3. skill.n / skill.lvls ← promilia skills[0]（公测技能文案与逐级数值，compress 同口径）；
     不可压缩时回退 skill.d=body；skill.ic 保留本仓 CSXYLIC 图标路径（图标基名不同仅在
     报告记录，Phase D 统一做图片对比）；skill.ele 不动。
  4. obtain/decomp/tpl/vars/icon 等其余字段不动；新增条目仍走
     scripts/collect-promilia-soulessence.mjs（本脚本只校准既有条目）。

产物：
  - src/data/generated/soul-essence.json（--yes 时写入，git 可回滚）
  - docs/数据核对/promilia-soulessence-merge-<日期>.md（变更明细，无论是否 --yes 都落盘）
"""
import argparse
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import promilia_common as pc  # noqa: E402

TARGET = os.path.join("src", "data", "generated", "soul-essence.json")
PET_TARGET = os.path.join("src", "data", "generated", "qibo-combat.json")
PET_INDEX = os.path.join("src", "data", "generated", "qibo-index.js")
PET_SUPPLEMENT = os.path.join("src", "data", "generated", "promilia-qibo-supplement.js")
PET_IMG_QIBO = os.path.join("assets", "cloud-missing", "promilia-pet", "奇波图标")
PET_IMG_SKILL = os.path.join("assets", "cloud-missing", "promilia-pet", "技能图标")
MERGE_NOTE = "2026-11-29 promilia.wiki 公测校准（scripts/collect_promilia.py）"


def merge_soulessence(yes, use_cache):
    catalog = pc.fetch_gz_json(pc.catalog_url("soulessence"), use_cache)
    soul = pc.load_json(TARGET)
    soul_items = soul.get("items") or {}
    today = datetime.date.today().isoformat()

    change_rows = []          # (id, name, [变更说明])
    changed_count = 0
    icon_mismatch = []        # (id, name, 本地图标基名, promilia 图标基名)
    new_ids = []

    for item in catalog.get("items") or []:
        item_id = str(item.get("id"))
        entry = soul_items.get(item_id)
        if entry is None:
            new_ids.append((item_id, item.get("title")))
            continue
        changes = []

        # 1) 目录级字段
        title = item.get("title")
        if entry.get("n") != title:
            changes.append("名称 %r→%r" % (entry.get("n"), title))
            entry["n"] = title
        stars = pc.stars_from_tags(item.get("tags"))
        if stars and entry.get("stars") != stars:
            changes.append("星级 %s→%s" % (entry.get("stars"), stars))
            entry["stars"] = stars
        prof = item.get("category") or ""
        if prof and entry.get("prof") != prof:
            changes.append("职业 %r→%r" % (entry.get("prof"), prof))
            entry["prof"] = prof
            if pc.PROFESSION_ICONS.get(prof):
                entry["profIc"] = pc.PROFESSION_ICONS[prof]
            elif "profIc" in entry:
                del entry["profIc"]  # 全职业通用无职业图标
        summary = (item.get("summary") or "").strip()
        if summary and entry.get("desc") != summary:
            changes.append("描述跟进公测文案")
            entry["desc"] = summary

        # 2) 详情四维/技能（读 .tmp 快照；没有快照时先跑 check_promilia.py --deep 采集）
        detail_cache = os.path.join(
            pc.CACHE_DIR, "_content_v2_details_soulessence_%s.json.gz" % item_id)
        if os.path.isfile(detail_cache):
            detail = pc.fetch_gz_json(pc.detail_url("soulessence", item_id), use_cache)
            remote_stats = {}
            for attr in (detail.get("numeric") or {}).get("attributes") or []:
                try:
                    key = pc.STAT_IDS.get(int(attr.get("id")))
                except (TypeError, ValueError):
                    key = None
                if key and attr.get("values"):
                    remote_stats[key] = attr["values"]
            stats = entry.get("stats") or {}
            for key, values in remote_stats.items():
                if stats.get(key) != values:
                    changes.append("stats.%s 公测数值校准" % key)
                    stats[key] = values
            if remote_stats:
                entry["stats"] = stats

            # 3) 技能
            skills = detail.get("skills") or []
            if skills:
                remote = skills[0]
                skill = entry.get("skill") or {}
                if skill.get("n") != remote.get("title"):
                    changes.append("技能名 %r→%r" % (skill.get("n"), remote.get("title")))
                    skill["n"] = remote.get("title")
                levels = [lv.get("description", "") for lv in remote.get("levels") or []]
                packed = pc.compress_levels(levels)
                if packed:
                    if skill.get("lvls") != packed:
                        changes.append("技能逐级描述/数值跟进公测")
                        skill["lvls"] = packed
                    skill.pop("d", None)
                elif remote.get("body"):
                    if skill.get("d") != remote["body"]:
                        changes.append("技能描述跟进公测")
                        skill["d"] = remote["body"]
                    skill.pop("lvls", None)
                entry["skill"] = skill
                local_base = os.path.splitext(os.path.basename(str(skill.get("ic") or "")))[0]
                remote_base = os.path.splitext(
                    str((remote.get("image") or {}).get("url") or "").split("/")[-1])[0]
                if local_base and remote_base and local_base != remote_base:
                    icon_mismatch.append((item_id, entry.get("n", "?"), local_base, remote_base))

        if changes:
            changed_count += 1
            change_rows.append((item_id, entry.get("n", "?"), changes))

    # 报告
    lines = [
        "# promilia.wiki 灵子公测校准合并（%s）" % today,
        "",
        "- 模式：%s" % ("已写入 soul-essence.json" if yes else "dry-run（未写任何文件，加 --yes 生效）"),
        "- promilia 目录 %d 条；本仓 %d 条；有变更 %d 条；新增待走 collect-promilia-soulessence.mjs %d 条"
        % (catalog.get("count", 0), len(soul_items), changed_count, len(new_ids)),
        "",
    ]
    for item_id, name, changes in change_rows:
        lines.append("- **%s %s**：%s" % (item_id, name, "；".join(changes)))
    if new_ids:
        lines.append("")
        lines.append("## 新增条目（本脚本不处理）")
        for item_id, name in new_ids:
            lines.append("- %s %s" % (item_id, name))
    if icon_mismatch:
        lines.append("")
        lines.append("## 技能图标基名不一致（保留本仓图标，Phase D 处理）")
        for item_id, name, local_base, remote_base in icon_mismatch:
            lines.append("- %s %s：本仓 %s ≠ promilia %s" % (item_id, name, local_base, remote_base))
    lines.append("")

    if yes and change_rows:
        soul["generatedAt"] = today
        source = soul.get("source", "")
        if MERGE_NOTE not in source:
            soul["source"] = (source + "；" if source else "") + MERGE_NOTE
        pc.save_json(TARGET, soul)
    report_path = pc.write_report("promilia-soulessence-merge-%s.md" % today, "\n".join(lines) + "\n")

    print("有变更条目：%d；新增 %d；图标基名不一致 %d" % (changed_count, len(new_ids), len(icon_mismatch)))
    print("变更明细：%s" % report_path)
    if yes:
        print("已写入：%s（git 可回滚）" % TARGET)
    else:
        print("dry-run 未写文件；确认无误后加 --yes 执行。")


def merge_soulessence_before_main_marker():
    pass


# ==================== 奇波（pet）====================
# 映射关系（promilia 详情 -> 本仓 qibo-combat schema，详见 docs/数据板块核对 报告）：
#   petSkills.battle/duel -> b/d（图标基名 tex_icon_petskill_* 匹配，逐级描述 compress 同口径）
#   petTraits[0]          -> tr（专属特性 n/d）
#   facets + attributes   -> c（阶段/体型/身高/可捕捉/种族/星结回响）
#   petEcology.labor/ranch -> h（jobs/drops，图标按名称复用既有 204 只的同名素材路径）
#   petAcquisition.evolution -> f（进化链节点，奇波图标走 promilia catalog-thumbs 覆盖列）
#   六维资质 r / 基因 g / 星临图志 a·al 不生成：promilia 无同源数据，详情页有守卫可降级。

import json as _json  # noqa: E402


def _basename(path_or_url):
    # 统一小写：promilia 素材路径大小写不稳定（Tex_icon_petskill / tex_icon_petskill 混用），
    # 基名匹配必须忽略大小写，否则重复并入（2026-11-29 第二轮实测教训）
    return os.path.splitext(os.path.basename(str(path_or_url or "").split("?")[0]))[0].lower()


def _load_job_drop_icons(combat_pets):
    """从既有 204 只奇波的家园区块收集 名称->图标路径 映射（新宠复用同素材）。"""
    job_icons, drop_icons = {}, {}
    for pet in combat_pets.values():
        for job in (pet.get("h") or {}).get("jobs") or []:
            if job.get("n") and job.get("ic") and job["n"] not in job_icons:
                job_icons[job["n"]] = job["ic"]
        for drop in (pet.get("h") or {}).get("drops") or []:
            if drop.get("n") and drop.get("ic") and drop["n"] not in drop_icons:
                drop_icons[drop["n"]] = drop["ic"]
    return job_icons, drop_icons


def _map_remote_skill(remote, element, catalog_thumbs_by_url):
    """promilia 技能条目 -> 本仓 combat 技能 dict（图标保留 promilia 绝对 URL，前端 combatIcon 直通）。"""
    url = (remote.get("image") or {}).get("url") or ""
    icon = pc.thumb_url(url)
    levels = []
    variants = remote.get("variants") or []
    if variants:
        levels = [lv.get("description", "") for lv in variants[0].get("levels") or []]
    skill = {
        "n": remote.get("title", ""),
        "ic": icon,
        "el": element,
        "cd": "%s秒" % (remote.get("cooldownSeconds") or 0),
        "tp": remote.get("category", ""),
    }
    packed = pc.compress_levels(levels)
    if packed:
        skill["lvls"] = packed
    elif levels:
        skill["d"] = levels[0]
    catalog_thumbs_by_url.add(icon)
    return skill


def _calibrate_existing(item, detail, entry, change_rows, appended_skills):
    """既有奇波按图标基名匹配校准：技能名/CD/类型/逐级数值 + 特性 + 阶段 + 进化链改名。"""
    item_id = str(item.get("id"))
    changes = []
    element = (item.get("category") or "").split("、")[0]
    local_groups = {"b": entry.get("b") or [], "d": entry.get("d") or []}
    for key, local_skills in local_groups.items():
        remote_skills = ((detail.get("petSkills") or {}).get("battle" if key == "b" else "duel")) or []
        remote_by_base = {}
        for s in remote_skills:
            base = _basename((s.get("image") or {}).get("alt") or (s.get("image") or {}).get("url"))
            if base:
                remote_by_base[base] = s
        merged = []
        matched_ids = set()
        used_slots = set()
        for s in remote_skills:  # 按 promilia 槽位序重建，保留本地 segs/bufs 机制解析
            base = _basename((s.get("image") or {}).get("alt") or (s.get("image") or {}).get("url"))
            local = next((sk for sk in local_skills if _basename(sk.get("ic")) == base), None)
            if local is None:
                # 槽位兜底：基名不同但槽位一致（改名+换素材的技能，如 种子倾泻→种子连射）→ 原地改名
                try:
                    slot = int(s.get("slot") or 0)
                except (TypeError, ValueError):
                    slot = 0
                if 0 < slot <= len(local_skills) and slot not in used_slots:
                    candidate = local_skills[slot - 1]
                    if id(candidate) not in matched_ids:
                        local = candidate
                        changes.append("%s 槽位%d 改名+换素材 %s→%s" % (key, slot, candidate.get("n"), s.get("title")))
            if local is not None:
                matched_ids.add(id(local))
            try:
                used_slots.add(int(s.get("slot") or 0))
            except (TypeError, ValueError):
                pass
            skill = _map_remote_skill(s, element, set())
            if local:
                merged_skill = dict(local)
                # 只校准文案/CD/类型与逐级数值：ic 保留 csxylic 相对路径（基名一致，微信端
                # 既有 cloud:// 技能图标/*.png 映射不受影响），el 保留本仓元素标注
                merged_skill.update({k: skill[k] for k in ("n", "cd", "tp") if skill.get(k)})
                if "lvls" in skill:
                    merged_skill["lvls"] = skill["lvls"]
                    merged_skill.pop("d", None)
                    if merged_skill.get("lvls") != local.get("lvls"):
                        changes.append("%s %s 逐级数值校准" % (key, skill["n"]))
                elif "d" in skill:
                    merged_skill["d"] = skill["d"]
                    merged_skill.pop("lvls", None)
                    if merged_skill.get("d") != local.get("d"):
                        changes.append("%s %s 描述校准" % (key, skill["n"]))
                if merged_skill.get("n") != local.get("n"):
                    changes.append("%s %s→%s 改名" % (key, local.get("n"), skill["n"]))
                if merged_skill.get("cd") != local.get("cd"):
                    changes.append("%s %s CD %s→%s" % (key, skill["n"], local.get("cd"), merged_skill.get("cd")))
                merged.append(merged_skill)
            else:
                merged.append(skill)
                appended_skills.append((item_id, entry.get("_name", ""), key, skill.get("n", ""), base))
        missing_locals = [sk for sk in local_skills if id(sk) not in matched_ids]
        # 完全替换场景（promilia 槽位数 == 本地槽位数）：未匹配本地技能的槽位已被 promilia
        # 技能占用 → 该技能是被改名+换素材替换的旧版，移除（promilia 为准）
        if missing_locals and len(local_skills) == len(remote_skills) and remote_skills:
            kept_missing = []
            for sk in missing_locals:
                pos = next((i for i, other in enumerate(local_skills) if other is sk), -1) + 1
                if pos in used_slots:
                    changes.append("%s 旧版技能 %s 被 promilia 槽位%d 替换（移除）" % (key, sk.get("n"), pos))
                else:
                    kept_missing.append(sk)
            missing_locals = kept_missing
        if missing_locals:
            merged.extend(missing_locals)
            for sk in missing_locals:
                changes.append("%s 本地技能 %s promilia 未匹配（保留）" % (key, sk.get("n")))
        # 按基名去重（历史重复并入的条目收敛）：同名基名优先保留 csxylic 相对路径版本
        deduped = []
        seen_base = {}
        for sk in merged:
            base = _basename(sk.get("ic"))
            kept = seen_base.get(base)
            if kept is None:
                seen_base[base] = sk
                deduped.append(sk)
            elif kept.get("ic", "").startswith("http") and not str(sk.get("ic", "")).startswith("http"):
                deduped[deduped.index(kept)] = sk
                seen_base[base] = sk
        if len(deduped) != len(merged):
            changes.append("%s 去重 %d 条历史重复技能" % (key, len(merged) - len(deduped)))
        # 同名收敛（连射能量弹这类 CBT3/promilia 图标素材不同但技能相同的条目）：
        # merged 前段是 promilia 槽位序，同名保留靠前版本，丢弃后段 CBT3 残留
        named = []
        seen_name = set()
        for sk in deduped:
            name_key = re.sub(r"\s+", "", str(sk.get("n") or ""))
            if name_key and name_key in seen_name:
                changes.append("%s 同名收敛丢弃 %s（promilia 槽位版本优先）" % (key, sk.get("n")))
                continue
            if name_key:
                seen_name.add(name_key)
            named.append(sk)
        entry[key] = named
    # 专属特性
    traits = detail.get("petTraits") or []
    if traits and entry.get("tr"):
        remote_tr = traits[0]
        if remote_tr.get("title") and entry["tr"].get("n") != remote_tr["title"]:
            changes.append("特性 %s→%s" % (entry["tr"].get("n"), remote_tr["title"]))
            entry["tr"]["n"] = remote_tr["title"]
        if remote_tr.get("body") and entry["tr"].get("d") != remote_tr["body"]:
            changes.append("特性描述校准")
            entry["tr"]["d"] = remote_tr["body"]
    # 进化阶段
    facets = item.get("facets") or {}
    stage = "、".join(facets.get("阶段") or [])
    if stage and (entry.get("c") or {}).get("stage") and entry["c"]["stage"] != stage:
        changes.append("阶段 %s→%s" % (entry["c"]["stage"], stage))
        entry["c"]["stage"] = stage
    # 进化链节点改名/补充（注意：chain=[] 在 Python 为 falsy，必须先落回 entry 再追加，
    # 否则 `or []` 造出的新列表会让 append 全部丢失）
    evo = ((detail.get("petAcquisition") or {}).get("evolution") or {}).get("nodes") or []
    family = entry.get("f")
    if family is None:
        entry["f"] = family = {}
    chain = family.get("chain")
    if chain is None:
        family["chain"] = chain = []
    chain_by_id = {str(node.get("id")): node for node in chain if node.get("id")}
    remote_ids = {str(node.get("id")) for node in evo}
    for node in evo:
        target = chain_by_id.get(str(node.get("id")))
        if target and target.get("n") and target["n"] != node.get("name"):
            changes.append("进化链 %s→%s" % (target["n"], node.get("name")))
            target["n"] = node.get("name")
    for node in evo:
        if str(node.get("id")) not in chain_by_id:
            chain.append({"id": str(node.get("id")), "n": node.get("name", ""), "st": node.get("stage", "")})
            changes.append("进化链新增 %s %s" % (node.get("id"), node.get("name")))
    _ = remote_ids  # 保留：本地链节点 promilia 缺失时不动（CBT3 独有形态）
    if changes:
        change_rows.append((item_id, entry.get("_name", "") or item.get("title", "?"), changes))


def merge_pet(yes, use_cache):
    import time

    catalog = pc.fetch_gz_json(pc.catalog_url("pet"), use_cache)
    items = catalog.get("items") or []
    catalog_by_id = {str(i.get("id")): i for i in items}
    combat = pc.load_json(PET_TARGET)
    pets = combat.get("pets") or {}
    new_items = [i for i in items if str(i.get("id")) not in pets]
    change_rows = []
    appended_skills = []

    # ---- 既有 204 只校准（详情读缓存；无缓存项跳过并提示先跑 check --deep）----
    for index, item in enumerate(items):
        item_id = str(item.get("id"))
        entry = pets.get(item_id)
        if entry is None:
            continue
        detail_cache = os.path.join(pc.CACHE_DIR, "_content_v2_details_pet_%s.json.gz" % item_id)
        if not os.path.isfile(detail_cache):
            detail = None
        else:
            with open(detail_cache, "r", encoding="utf-8") as handle:
                detail = _json.load(handle)
        if not detail:
            continue
        if index % 40 == 0:
            print("  校准 %d/%d" % (index, len(items)), flush=True)
        entry["_name"] = item.get("title")
        changes = []
        _calibrate_existing(item, detail, entry, change_rows, appended_skills)
        entry.pop("_name", None)
        if changes:
            change_rows.append((item_id, item.get("title", "?"), changes))
        if index + 1 < len(items):
            time.sleep(0.05)

    # ---- 新增奇波构建 ----
    fetcher = None
    job_icons, drop_icons = _load_job_drop_icons(pets)
    new_rows = []
    new_rows_extra = []
    downloaded = []
    supplement_items = []
    catalog_thumbs_needed = []
    for item in new_items:
        item_id = str(item.get("id"))
        detail = pc.fetch_gz_json(pc.detail_url("pet", item_id), use_cache)
        time.sleep(pc.SLEEP_SEC)
        facets = item.get("facets") or {}
        element = (item.get("category") or "").split("、")[0]
        pet = {}
        battle = [ _map_remote_skill(s, element, set()) for s in (detail.get("petSkills") or {}).get("battle") or [] ]
        duel = [ _map_remote_skill(s, element, set()) for s in (detail.get("petSkills") or {}).get("duel") or [] ]
        if battle:
            pet["b"] = battle
        if duel:
            pet["d"] = duel
        traits = detail.get("petTraits") or []
        if traits:
            pet["tr"] = {"n": traits[0].get("title", ""), "b": "专属固有特性", "d": traits[0].get("body", "")}
        attrs = {a.get("label"): a.get("value") for a in detail.get("attributes") or []}
        c = {}
        stage = "、".join(facets.get("阶段") or [])
        if stage:
            c["stage"] = stage
        size_text = ("%s %s" % (attrs.get("身高", ""), "、".join(facets.get("体型") or []))).strip()
        if size_text:
            c["size"] = size_text
        sources = (detail.get("petAcquisition") or {}).get("sources") or []
        if any(s.get("kind") == "野外捕捉" for s in sources):
            c["catch"] = "可"
        race = "、".join(facets.get("种族") or [])
        if race:
            c["race"] = race
        echo = ((detail.get("petProgress") or {}).get("pulse") or {}).get("echo")
        if echo:
            c["echo"] = {"item": "%s ×%s" % (echo.get("name", ""), echo.get("quantity", 1))}
        if c:
            pet["c"] = c
        h = {}
        jobs = []
        for job in (detail.get("petEcology") or {}).get("labor") or []:
            jobs.append({"ic": job_icons.get(job.get("name", ""), ""),
                         "n": job.get("name", ""),
                         "score": "%s–%s" % (job.get("min", 0), job.get("max", 0))})
        if jobs:
            h["jobs"] = jobs
        drops = []
        for drop in (detail.get("petEcology") or {}).get("ranch") or []:
            drops.append({"ic": drop_icons.get(drop.get("name", ""), ""),
                          "n": drop.get("name", ""),
                          "cat": "牧场产物",
                          "rate": "%s/天" % drop.get("expectedPerDay", ""),
                          "qty": "%s-%s" % (drop.get("min", 0), drop.get("max", 0))})
        if drops:
            h["drops"] = drops
        if h:
            pet["h"] = h
        evo = ((detail.get("petAcquisition") or {}).get("evolution") or {}).get("nodes") or []
        if evo:
            chain = []
            for node in evo:
                node_item = catalog_by_id.get(str(node.get("id"))) or {}
                thumb = pc.thumb_url((node_item.get("image") or {}).get("url") or "")
                chain.append({"id": str(node.get("id", "")), "n": node.get("name", ""),
                              "st": node.get("stage", ""),
                              "cur": 1 if str(node.get("id")) == item_id else None,
                              "icon": thumb})
                if thumb:
                    catalog_thumbs_needed.append(thumb)
            pet["f"] = {"name": "", "chain": chain}
        pets[item_id] = pet
        new_rows.append((item_id, item.get("title", "?"),
                         "b%d d%d %s" % (len(battle), len(duel), " ".join(sorted(pet)))))
        supplement_items.append(_build_supplement_entry(item, detail))
        # 图标下载：目录缩略图 + 技能图标
        if yes:
            if fetcher is None:
                fetcher = pc.image_fetcher()
            thumb = pc.thumb_url((item.get("image") or {}).get("url") or "")
            if thumb:
                catalog_thumbs_needed.append(thumb)
            for section in ("battle", "duel"):
                for s in (detail.get("petSkills") or {}).get(section) or []:
                    icon = pc.thumb_url((s.get("image") or {}).get("url") or "")
                    if icon and "pet-skill-icons" in icon:
                        out = os.path.join(pc.PROJECT_ROOT, PET_IMG_SKILL, icon.split("/")[-1])
                        if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                            downloaded.append(out)

    # 奇波图标（含进化链节点）统一落 奇波图标/<原名.webp>
    if yes:
        if fetcher is None:
            fetcher = pc.image_fetcher()
        for thumb in dict.fromkeys(catalog_thumbs_needed):
            if "catalog-thumbs" not in thumb:
                continue
            out = os.path.join(pc.PROJECT_ROOT, PET_IMG_QIBO, thumb.split("/")[-1])
            if not os.path.isfile(out) and pc.download_image(fetcher, thumb, out):
                downloaded.append(out)

    # ---- 列表兜底条目 + qibo-index 插行 ----
    # 兜底范围 = promilia 名称不在 BWIKI 列表的全部条目（含 500751 莱朵斯这类公测改名条目）
    spirit_cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    bwiki_names = {pc.normalize_name(i.get("name"))
                   for i in (spirit_cat.get("types", {}).get("qiboWiki") or {}).get("items") or []}
    supplement_ids = {entry.get("id") for entry in supplement_items}
    for item in items:
        item_id = str(item.get("id"))
        if pc.normalize_name(item.get("title")) in bwiki_names or ("qi-promilia-%s" % item_id) in supplement_ids:
            continue
        detail = pc.fetch_gz_json(pc.detail_url("pet", item_id), use_cache)
        supplement_items.append(_build_supplement_entry(item, detail))
        supplement_ids.add("qi-promilia-%s" % item_id)
        if item_id in pets and not str(item_id) in {str(i.get("id")) for i in new_items}:
            new_rows_extra.append((item_id, item.get("title", "?"), "列表兜底（战斗数据已有）"))
    index_changed = _update_qibo_index(items, yes)
    if yes and supplement_items:
        _write_supplement_js(supplement_items)

    # ---- 报告 ----
    today = datetime.date.today().isoformat()
    lines = [
        "# promilia.wiki 奇波公测合并（%s）" % today,
        "",
        "- 模式：%s" % ("已写入 qibo-combat.json / qibo-index.js / promilia-qibo-supplement.js" if yes
                        else "dry-run（未写任何文件，加 --yes 生效）"),
        "- promilia 目录 %d 条；本仓战斗数据 %d→%d 只；既有校准 %d 只；新增 %d 只；索引变更 %s"
        % (len(items), len(pets) - len(new_items), len(pets), len(change_rows), len(new_items),
           "有" if index_changed else "无"),
        "",
        "## 1. 公测新增（%d 只）" % len(new_rows),
        "",
    ]
    for item_id, name, summary in new_rows:
        lines.append("- **%s %s**：%s" % (item_id, name, summary))
    if new_rows_extra:
        lines.append("")
        for item_id, name, summary in new_rows_extra:
            lines.append("- **%s %s**：%s" % (item_id, name, summary))
    lines.append("")
    lines.append("## 2. 既有校准（%d 只）" % len(change_rows))
    lines.append("")
    for item_id, name, changes in change_rows:
        lines.append("- **%s %s**：%s" % (item_id, name, "；".join(changes)))
    if appended_skills:
        lines.append("")
        lines.append("## 3. 既有奇波 promilia 新增技能（已按槽位并入）")
        for item_id, name, key, title, base in appended_skills:
            lines.append("- %s %s %s + %s（%s）" % (item_id, name, key, title, base))
    if downloaded:
        lines.append("")
        lines.append("## 4. 图标落盘待传（%d 个）" % len(downloaded))
        lines.append("")
        lines.append("- %s（奇波图标 %d + 技能图标 %d）；上传：node scripts/upload-cloud-assets.mjs 先 dry-run 后 --yes"
                     % (PET_IMG_QIBO.split("assets/")[-1] + "、".join([PET_IMG_SKILL.split("assets/")[-1]]),
                        len([p for p in downloaded if "奇波图标" in p]),
                        len([p for p in downloaded if "技能图标" in p])))
    lines.append("")
    report_path = pc.write_report("promilia-pet-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("新增 %d 只；既有校准 %d 只；新增技能并入 %d 处；索引变更 %s"
          % (len(new_rows), len(change_rows), len(appended_skills), "有" if index_changed else "无"))
    print("报告：%s" % report_path)
    if yes:
        combat["generatedAt"] = today
        source = combat.get("source", "")
        if MERGE_NOTE not in source:
            combat["source"] = (source + "；" if source else "") + MERGE_NOTE
        pc.save_json(PET_TARGET, combat)
        print("已写入：%s" % PET_TARGET)
    else:
        print("dry-run 未写文件；确认无误后加 --yes 执行。")


# 元素中文名 -> 本仓 element key（src/data/element.js 十元素 + 无属性 + unknown 兜底）
QIBO_ELEMENT_KEYS = {
    "火": "flame", "风": "wind", "地": "earth", "木": "grove", "冰": "frost",
    "水": "flow", "雷": "bolt", "光": "astral", "暗": "dark", "无": "none",
}


def _build_supplement_entry(item, detail):
    """列表兜底条目（normalizeQibo 兼容形状，seed 校验必填 element/kind/habitat/desc）。"""
    facets = item.get("facets") or {}
    attrs = {a.get("label"): a.get("value") for a in detail.get("attributes") or []}
    element_parts = [part for part in (item.get("category") or "").replace(" ", "").split("、") if part]
    element_keys = [QIBO_ELEMENT_KEYS.get(part, "unknown") for part in element_parts] or ["unknown"]
    stage = "、".join(facets.get("阶段") or [])
    race = "、".join(facets.get("种族") or [])
    battle = (detail.get("petSkills") or {}).get("battle") or []
    skill_desc = ""
    if battle:
        variants = battle[0].get("variants") or [{}]
        levels = variants[0].get("levels") or []
        if levels:
            skill_desc = "；技能：%s" % levels[0].get("description", "")
    fields = []
    for label in ("阶段", "种族", "体型", "身高", "家园工种", "战斗定位", "获得印记", "牧场产物", "骑乘类型"):
        values = "、".join(facets.get(label) or [])
        if values:
            fields.append({"label": label, "value": values})
    if attrs.get("身高") and not any(f["label"] == "身高" for f in fields):
        fields.append({"label": "身高", "value": attrs["身高"]})
    habitat = "、".join(facets.get("捕捉地图") or []) or "资料整理中"
    # normalizeQibo desc 上限 120 字符（LIMITS.text），summary+技能首级描述截断
    desc_full = ((item.get("summary") or "").strip() + skill_desc).strip("；")
    return {
        "id": "qi-promilia-%s" % item.get("id"),
        "name": item.get("title", ""),
        "category": "公测图鉴",
        # normalizeQibo 必填：element 须为元素 key（check.mjs seed 校验），多元素全量入 elements
        "element": element_keys[0],
        "elements": element_keys,
        "kind": "图鉴收录",  # filters.kinds 白名单值（公测图鉴标识保留在 category 字段）
        "habitat": habitat,
        "usage": ["战斗"],
        "stages": facets.get("阶段") or ["幼年期", "成熟期"],
        "role": "、".join(facets.get("战斗定位") or []) or "待补充",
        "rarity": "%d星" % pc.stars_from_tags(item.get("tags")) if pc.stars_from_tags(item.get("tags")) else "未知",
        "tags": element_parts,
        "summary": (item.get("summary") or "").strip(),
        "desc": desc_full[:120],
        "altColor": False,
        "shiny": False,
        "starColor": False,
        "fields": fields,
        "sections": [],
        "icon": pc.thumb_url((item.get("image") or {}).get("url") or ""),
        "verified": True,
        "skills": [],
    }


def _update_qibo_index(items, yes):
    """把 promilia 新奇波插入 qibo-index.js 的 rawIndex（第 5 列 = promilia 图标覆盖 URL），
    并把改名条目（如 500751 拉缇亚→莱朵斯）刷新为 promilia 口径。返回是否有变更。"""
    index_path = os.path.join(pc.PROJECT_ROOT, PET_INDEX)
    with open(index_path, "r", encoding="utf-8") as handle:
        text = handle.read()
    matched = re.match(r"([\s\S]*?const rawIndex = `)([\s\S]*?)(`;[\s\S]*$)", text)
    if not matched:
        print("⚠ qibo-index.js 结构不符，跳过索引更新")
        return False
    head, body, tail = matched.group(1), matched.group(2), matched.group(3)
    lines = [line for line in body.split("\n") if line.strip()]
    known_ids = {line.split("|")[0] for line in lines}
    catalog_by_id = {str(i.get("id")): i for i in items}

    new_lines = []
    for item in items:
        item_id = str(item.get("id"))
        if item_id in known_ids:
            continue
        number = str(item.get("iconographyNumber") or "")
        number_match = re.match(r"^(\d+)([A-Z]?)$", number)
        if not number_match:
            continue
        number, suffix = number_match.group(1), number_match.group(2)
        icon = pc.thumb_url((item.get("image") or {}).get("url") or "")
        new_lines.append("|".join([item_id, number, suffix, item.get("title", ""), icon]))

    renamed = []
    out_lines = []
    for line in lines:
        parts = line.split("|")
        item = catalog_by_id.get(parts[0]) if len(parts) >= 4 else None
        if item and item.get("title") and parts[3] != item["title"]:
            renamed.append("%s %s→%s" % (parts[0], parts[3], item["title"]))
            parts[3] = item["title"]
            if len(parts) == 4:
                icon = pc.thumb_url((item.get("image") or {}).get("url") or "")
                if icon:
                    parts.append(icon)
            line = "|".join(parts)
        out_lines.append(line)

    def sort_key(line):
        parts = line.split("|")
        try:
            number_value = int(parts[1])
        except (ValueError, IndexError):
            number_value = 9999
        return (number_value, parts[2] or "", parts[0])
    all_lines = sorted(out_lines + new_lines, key=sort_key)
    changed = bool(new_lines or renamed)
    if changed and yes:
        with open(index_path, "w", encoding="utf-8") as handle:
            handle.write(head + "\n".join(all_lines) + tail)
    for line in new_lines:
        parts = line.split("|")
        print("  索引+ %s NO.%s%s" % (parts[3], parts[1], parts[2]))
    for record in renamed:
        print("  索引改名 %s" % record)
    return changed


def _write_supplement_js(supplement_items):
    """生成 src/data/generated/promilia-qibo-supplement.js（列表兜底，catalog.js 并入 qibo 目录）。"""
    payload = _json.dumps({"notice": "promilia.wiki 公测图鉴兜底条目（collect_promilia.py 自动生成）；BWIKI 收录同名条目后按名称去重自动让位。",
                           "items": supplement_items}, ensure_ascii=False, indent=2)
    content = (
        "// promilia.wiki 公测奇波目录兜底（scripts/collect_promilia.py --board pet 自动生成，勿手改）。\n"
        "// 形状对齐 BWIKI qiboWiki 条目（tags=元素、fields=筛选面），由 catalog.js 并入 qibo 目录；\n"
        "// BWIKI 收录同名条目后按名称去重自动让位。图标为 promilia catalog-thumbs 直链\n"
        "// （H5 热链；微信端经 site-images.js 的 promilia 规则映射云存储 detail-assets/奇波图标/）。\n"
        "export const promiliaQiboSupplement = %s;\n" % payload)
    path = os.path.join(pc.PROJECT_ROOT, PET_SUPPLEMENT)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(content)


# ==================== 角色（hero）====================
# 本仓角色详情是 CBT3 记录流（运行时 parseSkills 解析），不做结构化覆写；
# 本适配器只校准列表侧 character-bwiki-info.json 的 fields。
# 合并规则：种族/武器 跟进 promilia（以 promilia 为准）；元素顺序与「无」补位不动；
# 阵营两站粒度不同（BWIKI 王国级 / promilia 区域级）不合并；洛卿/源千代 promilia 未收录（疑未开放获取）保留 BWIKI。
HERO_INFO_TARGET = os.path.join("src", "data", "generated", "character-bwiki-info.json")


def merge_hero(yes, use_cache):
    catalog = pc.fetch_gz_json(pc.catalog_url("hero"), use_cache)
    items = catalog.get("items") or []
    info = pc.load_json(HERO_INFO_TARGET)
    characters = info.get("characters") or []
    today = datetime.date.today().isoformat()
    change_rows, taxonomy_rows = [], []
    for item in items:
        title = pc.normalize_name(item.get("title"))
        entry = next((c for c in characters if pc.normalize_name(c.get("name")) == title), None)
        if entry is None:
            continue  # 星临者（女）/（男）→ 本仓单条已一致，无需处理
        fields = entry.get("fields") or {}
        f = item.get("facets") or {}
        changes = []
        remote_race = (f.get("种族") or [""])[0]
        if remote_race and fields.get("种族") and fields["种族"] != remote_race:
            changes.append("种族 %s→%s" % (fields["种族"], remote_race))
            fields["种族"] = remote_race
        remote_weapon = (item.get("tags") or [""])[0]
        if remote_weapon and fields.get("武器") and fields["武器"] != remote_weapon:
            changes.append("武器 %s→%s" % (fields["武器"], remote_weapon))
            fields["武器"] = remote_weapon
        remote_camp = (f.get("阵营") or [""])[0]
        if remote_camp and fields.get("阵营") and fields["阵营"] != remote_camp:
            taxonomy_rows.append((item.get("id"), item.get("title"),
                                  "%s(BWIKI 王国级)≠%s(promilia 区域级)" % (fields["阵营"], remote_camp)))
        if changes:
            change_rows.append((item.get("id"), entry.get("name", "?"), changes))
    # 洛卿/源千代等本仓独有条目核对（星临者 strip 后对应 promilia（女）/（男）两条）
    prom_names = {pc.normalize_name(i.get("title")) for i in items}
    prom_stripped = {re.sub(r"（[男女]）$", "", name) for name in prom_names}
    local_only = [pc.normalize_name(c.get("name")) for c in characters
                  if pc.normalize_name(c.get("name")) not in prom_names
                  and pc.normalize_name(c.get("name")) not in prom_stripped]

    lines = [
        "# promilia.wiki 角色公测校准合并（%s）" % today,
        "",
        "- 模式：%s" % ("已写入 character-bwiki-info.json" if yes else "dry-run（未写文件，加 --yes 生效）"),
        "- promilia %d 条；字段变更 %d 条；洛卿/源千代等本仓独有 %d 条（promilia 未收录，疑未开放获取，保留 BWIKI 口径）"
        % (len(items), len(change_rows), len(local_only)),
        "",
    ]
    for item_id, name, changes in change_rows:
        lines.append("- **%s %s**：%s" % (item_id, name, "；".join(changes)))
    if local_only:
        lines.append("")
        lines.append("## 本仓独有（保留）：" + "、".join(local_only))
    if taxonomy_rows:
        lines.append("")
        lines.append("## 阵营口径差异（不合并）")
        for item_id, name, note in taxonomy_rows:
            lines.append("- %s %s：%s" % (item_id, name, note))
    lines.append("")
    if yes and change_rows:
        pc.save_json(HERO_INFO_TARGET, info)
    report_path = pc.write_report("promilia-hero-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("字段变更 %d 条；本仓独有 %d；阵营口径差异 %d（不合并）" % (len(change_rows), len(local_only), len(taxonomy_rows)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s" % HERO_INFO_TARGET)
    else:
        print("dry-run 未写文件；确认无误后加 --yes 执行。")


# ==================== P1：装备 / 物品 / 料理 ====================
# 补齐产物统一写 generated/promilia-p1-supplement.js（equipment/food/items 三段），
# catalog.js 按名称去重并入对应目录（BWIKI 收录同名条目后自动让位）。
# 物品（items）板块两站口径差异大（BWIKI 物品含料理类、promilia 含任务道具/奇波蛋等 572 条），
# 是否并入、并入范围由用户拍板后接入（见 docs/数据核对/promilia-items-*.md 分类统计）。
P1_BOARD_CONFIG = {
    "equipment": {"local_type": "equipment", "label": "装备"},
    "items": {"local_type": "item", "label": "物品"},
    "food": {"local_type": "food", "label": "料理"},
}
# 物品板块并入范围（用户拍板 2026-11-29「精选并入 294 条」）：排除一次性任务道具，
# 收录 道具/奇波蛋/奇波鞍具/货币（任务道具 278 条不并入，见 promilia-items 核对报告）
P1_ITEMS_CATEGORIES = {"道具", "奇波蛋", "奇波鞍具", "货币"}
P1_SUPPLEMENT = os.path.join("src", "data", "generated", "promilia-p1-supplement.js")
P1_IMG_DIR = {
    "equipment": os.path.join("assets", "cloud-missing", "promilia-p1", "装备"),
    "food": os.path.join("assets", "cloud-missing", "promilia-p1", "美食"),
    "items": os.path.join("assets", "cloud-missing", "promilia-p1", "物品"),
}


def _prom_star(item):
    for tag in item.get("tags") or []:
        matched = re.match(r"^(\d+)星$", str(tag))
        if matched:
            return matched.group(1) + "星"
    return ""
# 名称别名：promilia 简体名 -> 本仓 BWIKI 繁体笔误名（同物不同写，跳过以免重复建卡）
P1_ALIAS = {"暗华缭乱": "暗華缭乱"}


def _load_p1_supplement():
    path = os.path.join(pc.PROJECT_ROOT, P1_SUPPLEMENT)
    if os.path.isfile(path):
        text = open(path, encoding="utf-8").read()
        matched = re.search(r"promiliaP1Supplement = (\{[\s\S]*\});\s*$", text)
        if matched:
            return _json.loads(matched.group(1))
    return {
        "notice": "promilia.wiki 公测补齐条目（collect_promilia.py 自动生成）；BWIKI 收录同名条目后按名称去重自动让位。",
        "equipment": {"notice": "公测新装备（promilia.wiki 口径）。", "items": []},
        "item": {"notice": "公测新物品（promilia.wiki 口径，并入范围待定）。", "items": []},
        "food": {"notice": "公测新料理档位（promilia.wiki 口径）。", "items": []},
    }


def _save_p1_supplement(data):
    payload = _json.dumps(data, ensure_ascii=False, indent=2)
    content = (
        "// promilia.wiki 公测补齐目录兜底（scripts/collect_promilia.py --board <equipment|food|items> 自动生成，勿手改）。\n"
        "// 形状对齐 BWIKI 条目，由 catalog.js 按名称去重并入 item/equipment/food 目录；\n"
        "// 图标为 promilia catalog-thumbs 直链（H5 热链；微信端经 site-images.js imageSources\n"
        "// 的 promilia 候选档映射云存储 detail-assets/<分类>/）。\n"
        "export const promiliaP1Supplement = %s;\n" % payload)
    path = os.path.join(pc.PROJECT_ROOT, P1_SUPPLEMENT)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(content)


def _p1_supplement_entry(item, local_type):
    stars = ""
    for tag in item.get("tags") or []:
        matched = re.match(r"^(\d+)星$", str(tag))
        if matched:
            stars = matched.group(1) + "星"
    category = item.get("category") or ""
    summary = (item.get("summary") or item.get("body") or "").strip()
    return {
        "id": "promilia-%s-%s" % (local_type, item.get("id")),
        "name": item.get("title", ""),
        "category": category,
        "rarity": stars,
        "tags": [],
        "summary": "%s · %s" % (category, stars) if stars else category,
        "desc": summary,
        "fields": [],
        "sections": [],
        "verified": True,
        "skills": [],
        "icon": pc.thumb_url((item.get("image") or {}).get("url") or ""),
    }


def merge_p1(board, yes, use_cache):
    """装备/料理/物品公测新增兜底（items 按 P1_ITEMS_CATEGORIES 精选范围，2026-11-29 用户拍板）。"""
    local_type = P1_BOARD_CONFIG[board]["local_type"]
    label = P1_BOARD_CONFIG[board]["label"]
    catalog = pc.fetch_gz_json(pc.catalog_url(board), use_cache)
    items = catalog.get("items") or []
    if board == "items":
        items = [i for i in items if i.get("category") in P1_ITEMS_CATEGORIES]
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    local_items = (cat.get("types", {}).get(local_type) or {}).get("items") or []
    local_names = set()
    for entry in local_items:
        name = pc.normalize_name(entry.get("name"))
        local_names.add(name)
        # 繁简折叠：BWIKI 个别条目为繁体笔误（暗華缭乱），promilia 简体同名视为已收录
        local_names.add(re.sub(r"華", "华", name))

    supplement = _load_p1_supplement()
    existing_names = {pc.normalize_name(i.get("name")) for i in supplement[local_type]["items"]}
    new_items, skipped_alias, skipped_scope = [], [], 0
    for item in items:
        name = pc.normalize_name(item.get("title"))
        alias = P1_ALIAS.get(name)
        if alias and pc.normalize_name(alias) in local_names:
            skipped_alias.append((item.get("id"), item.get("title"), alias))
            continue
        if name in local_names or name in existing_names:
            continue
        new_items.append(item)

    today = datetime.date.today().isoformat()
    downloaded = []
    if new_items and yes:
        fetcher = pc.image_fetcher()
        for item in new_items:
            entry = _p1_supplement_entry(item, local_type)
            supplement[local_type]["items"].append(entry)
            icon = entry.get("icon")
            if icon:
                out = os.path.join(pc.PROJECT_ROOT, P1_IMG_DIR[board], icon.split("/")[-1])
                if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                    downloaded.append(out)
        _save_p1_supplement(supplement)
    elif new_items:
        for item in new_items:
            supplement[local_type]["items"].append(_p1_supplement_entry(item, local_type))

    lines = [
        "# promilia.wiki %s公测补齐合并（%s）" % (label, today),
        "",
        "- 模式：%s" % ("已写入 promilia-p1-supplement.js（%s 段 %d 条）" % (local_type, len(supplement[local_type]["items"])) if yes else "dry-run（未写文件）"),
        "- promilia %d 条；本仓 %d 条；本次兜底新增 %d 条；繁简别名跳过 %d 条"
        % (len(items), len(local_items), len(new_items), len(skipped_alias)),
        "",
    ]
    for item in new_items:
        lines.append("- %s %s（%s %s）" % (item.get("id"), item.get("title"),
                                           item.get("category", ""), _prom_star(item)))
    for item_id, name, alias in skipped_alias:
        lines.append("- 跳过 %s %s（本仓已有繁体笔误名 %s，同物）" % (item_id, name, alias))
    if downloaded:
        lines.append("")
        lines.append("## 图标落盘待传（%d 个）：%s" % (len(downloaded), P1_IMG_DIR[board]))
    lines.append("")
    report_path = pc.write_report("promilia-%s-merge-%s.md" % (board, today), "\n".join(lines) + "\n")
    print("新增 %d 条；别名跳过 %d" % (len(new_items), len(skipped_alias)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s（%s 段累计 %d 条）" % (P1_SUPPLEMENT, local_type, len(supplement[local_type]["items"])))
    else:
        print("dry-run 未写文件；确认无误后加 --yes 执行。")


# ==================== P2：成就 / 敌人 / 副本 / 建筑 ====================
# 成就/敌人/副本直接增量进各 cbt3 JSON（页面经 catalog.js 消费）；建筑口径单独拍板（见下）。
P2_TARGETS = {
    "building": os.path.join("src", "data", "generated", "building-cbt3.json"),
    "achievement": os.path.join("src", "data", "generated", "achievement-cbt3.json"),
    "enemy": os.path.join("src", "data", "generated", "enemy-cbt3.json"),
    "dungeon": os.path.join("src", "data", "generated", "dungeon-cbt3.json"),
}
P2_IMG_ENEMY = os.path.join("assets", "cloud-missing", "promilia-p2", "敌人")
# promilia 成就颜色 -> 本仓 tier/点数（对照同名成就实测：Ⅰ=2 / Ⅱ=5 / Ⅲ=10）
P2_TIER_MAP = {"铜": ("Ⅰ", 2), "银": ("Ⅱ", 5), "金": ("Ⅲ", 10), "彩": ("Ⅲ", 10)}
DUNGEON_KIND_MAP = {"材料副本": "材料本"}


def merge_p2_achievement(yes, use_cache):
    catalog = pc.fetch_gz_json(pc.catalog_url("achievement"), use_cache)
    items = catalog.get("items") or []
    target = pc.load_json(P2_TARGETS["achievement"])
    local_items = target.get("items") or []
    local_names = {pc.normalize_name(i.get("name")) for i in local_items}
    new_items, changed_rows = [], []
    for item in items:
        name = pc.normalize_name(item.get("title"))
        local = next((i for i in local_items if pc.normalize_name(i.get("name")) == name), None)
        tags = item.get("tags") or []
        color = tags[3] if len(tags) > 3 else ""
        tier, points = P2_TIER_MAP.get(color, ("Ⅱ", 5))
        desc = (item.get("body") or item.get("summary") or "").strip()
        if local:
            if local.get("desc") != desc and desc:
                changed_rows.append((item.get("id"), item.get("title"), "描述文案校准"))
                if yes:
                    local["desc"] = desc
            continue
        new_items.append({
            "id": "achievement-p%s" % item.get("id"),
            "no": str(item.get("id")),
            "name": item.get("title", ""),
            "desc": desc,
            "points": points,
            "tier": tier,
            "category": item.get("category", ""),
            "categoryIcon": (local_items[0].get("categoryIcon") if local_items else ""),
            "categoryEng": "",
        })
    if yes and new_items:
        target["items"] = local_items + new_items
        target["count"] = len(target["items"])
        # 分类计数（categories 数组含 count 字段时刷新）
        cat_counts = {}
        for entry in target["items"]:
            cat_counts[entry.get("category")] = cat_counts.get(entry.get("category"), 0) + 1
        for cat in target.get("categories") or []:
            if isinstance(cat, dict) and cat.get("name") in cat_counts:
                cat["count"] = cat_counts[cat["name"]]
        target["generatedAt"] = datetime.date.today().isoformat()
        source = target.get("source", "")
        note = "；2026-11-29 promilia.wiki 公测增量（scripts/collect_promilia.py）"
        if "promilia" not in source:
            target["source"] = source + note
        pc.save_json(P2_TARGETS["achievement"], target)
    today = datetime.date.today().isoformat()
    lines = ["# promilia.wiki 成就公测合并（%s）" % today, "",
             "- promilia %d 条；本仓 %d 条；新增 %d 条；描述校准 %d 条"
             % (len(items), len(local_items), len(new_items), len(changed_rows)), ""]
    for item in new_items:
        lines.append("- %s %s（%s %s +%d）" % (item["no"], item["name"], item["category"],
                                               item["tier"], item["points"]))
    for item_id, name, note_text in changed_rows:
        lines.append("- 校准 %s %s：%s" % (item_id, name, note_text))
    lines.append("")
    report_path = pc.write_report("promilia-achievement-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("成就新增 %d；描述校准 %d" % (len(new_items), len(changed_rows)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s（共 %d 项）" % (P2_TARGETS["achievement"], target["count"]))


def merge_p2_enemy(yes, use_cache):
    catalog = pc.fetch_gz_json(pc.catalog_url("enemy"), use_cache)
    items = catalog.get("items") or []
    target = pc.load_json(P2_TARGETS["enemy"])
    local_items = target.get("items") or []
    local_names = {pc.normalize_name(i.get("name")) for i in local_items}
    new_items, downloaded = [], []
    calibrated_rows = []
    fetcher = None
    # 既有条目摘要/描述校准（公测措辞）：2026-11-29 补充核对 294/321 条与公测不同
    by_name = {}
    for item in items:
        by_name.setdefault(pc.normalize_name(item.get("title")), item)
    for entry in local_items:
        item = by_name.get(pc.normalize_name(entry.get("name")))
        if not item:
            continue
        remote_summary = (item.get("summary") or item.get("body") or "").strip()
        if remote_summary and entry.get("summary") != remote_summary:
            entry["summary"] = remote_summary[:120]
            entry["desc"] = (item.get("body") or remote_summary).strip()[:120]
            calibrated_rows.append((entry.get("name", "?"), "摘要/描述跟进公测"))
    for item in items:
        name = pc.normalize_name(item.get("title"))
        if name in local_names:
            continue
        tags = item.get("tags") or []
        element = tags[1] if len(tags) > 1 else "无"
        icon = pc.thumb_url((item.get("image") or {}).get("url") or "")
        # normalizeEnemy summary 必填：部分公测怪目录 summary 为空，回退 body/占位
        enemy_summary = (item.get("summary") or "").strip() \
            or (item.get("body") or "").strip() or "公测新增敌人，资料整理中。"
        new_items.append({
            "id": "enemy-%s" % item.get("id"),
            "no": str(item.get("id")),
            "name": item.get("title", ""),
            "category": item.get("category", "普通"),
            "element": element,
            "mechanics": [],
            "multihp": 0,
            "catchable": False,
            "breakable": False,
            "dropsFlag": False,
            "icon": icon,
            "tags": [element],
            "summary": enemy_summary[:120],
            "desc": (item.get("body") or item.get("summary") or "").strip()[:120],
            "fields": [],
            "sections": [],
            "verified": True,
        })
        if yes and icon:
            if fetcher is None:
                fetcher = pc.image_fetcher()
            out = os.path.join(pc.PROJECT_ROOT, P2_IMG_ENEMY, icon.split("/")[-1])
            if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                downloaded.append(out)
    if yes and (new_items or calibrated_rows):
        target["items"] = local_items + new_items
        target["count"] = len(target["items"])
        target["generatedAt"] = datetime.date.today().isoformat()
        source = target.get("source", "")
        if "promilia" not in source:
            target["source"] = source + "；2026-11-29 promilia.wiki 公测增量（scripts/collect_promilia.py）"
        pc.save_json(P2_TARGETS["enemy"], target)
    today = datetime.date.today().isoformat()
    by_cat = {}
    for item in new_items:
        by_cat[item["category"]] = by_cat.get(item["category"], 0) + 1
    lines = ["# promilia.wiki 敌人公测合并（%s）" % today, "",
             "- promilia %d 条；本仓 %d 条；新增 %d 只（%s）；既有摘要/描述校准 %d 条；CBT3 测试怪保留（副本阵容仍引用）"
             % (len(items), len(local_items), len(new_items),
                "、".join("%s%d" % (k, v) for k, v in sorted(by_cat.items())), len(calibrated_rows)), ""]
    for item in new_items:
        lines.append("- %s %s（%s · %s）" % (item["no"], item["name"], item["category"], item["element"]))
    if calibrated_rows:
        lines.append("")
        lines.append("## 既有条目校准")
        for name, note in calibrated_rows:
            lines.append("- %s：%s" % (name, note))
    if downloaded:
        lines.append("")
        lines.append("## 图标落盘待传（%d 个）：%s" % (len(downloaded), P2_IMG_ENEMY))
    lines.append("")
    report_path = pc.write_report("promilia-enemy-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("敌人新增 %d（%s）；既有校准 %d；图标 %d 个" % (len(new_items), by_cat, len(calibrated_rows), len(downloaded)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s（共 %d 只）" % (P2_TARGETS["enemy"], target["count"]))


def merge_p2_dungeon(yes, use_cache):
    catalog = pc.fetch_gz_json(pc.catalog_url("dungeon"), use_cache)
    items = catalog.get("items") or []
    target = pc.load_json(P2_TARGETS["dungeon"])
    local_items = target.get("items") or []
    rename_rows, uncertain_rows = [], []

    def level_of(text):
        matched = re.search(r"Lv\.?\s*(\d+)", str(text or ""))
        return int(matched.group(1)) if matched else 0

    def difficulty_of(text):
        matched = re.search(r"难度\s*(\d+)", str(text or ""))
        return int(matched.group(1)) if matched else 0

    def sig(item):
        names = [r.get("name", "") for r in (item.get("rewardPreview") or [])]
        return "|".join(sorted(set(n for n in names if n)))

    def local_sig(item):
        names = [r.get("name", "") for r in (item.get("listRewards") or [])]
        return "|".join(sorted(set(n for n in names if n)))

    for kind_local, kind_prom in (("委托", "委托"), ("危机战役", "危机战役"), ("材料本", "材料副本")):
        prom_group = [i for i in items if i.get("category") == kind_prom]
        local_group = [i for i in local_items if i.get("kind") == kind_local]
        if not prom_group or not local_group:
            continue
        # 分组键：委托/材料本用 Lv（promilia 材料副本 subtitle 带 Lv，本地材料本有 14 个等级，
        # 难度秩映射不适用 2026-11-29 实测）；危机战役无 Lv，用难度秩 ↔ 本地等级升序秩
        if kind_local in ("委托", "材料本"):
            local_keys = {}
            for entry in local_group:
                local_keys.setdefault(entry.get("level") or 0, []).append(entry)
            prom_keys = {}
            for item in prom_group:
                prom_keys.setdefault(level_of(item.get("subtitle")), []).append(item)
        else:
            local_levels = sorted({entry.get("level") or 0 for entry in local_group})
            local_keys = {}
            for entry in local_group:
                rank = local_levels.index(entry.get("level") or 0) + 1
                local_keys.setdefault(rank, []).append(entry)
            prom_keys = {}
            for item in prom_group:
                prom_keys.setdefault(difficulty_of(item.get("subtitle")), []).append(item)
        for key, local_sub in local_keys.items():
            prom_sub = prom_keys.get(key) or []
            local_sub = sorted(local_sub, key=lambda i: str(i.get("no")))
            if not prom_sub:
                uncertain_rows.append((kind_local, key, "promilia 无对应难度组（%d 条本地保留）" % len(local_sub)))
                continue
            if len(prom_sub) != len(local_sub):
                uncertain_rows.append((kind_local, key, "数量不等 本地%d vs promilia%d，整组保留" % (len(local_sub), len(prom_sub))))
                continue
            # 签名配对：奖励名单完全相等且唯一才锁定（危机战役奖励集会跨条目重复，
            # 宽松重合会误配成环，2026-11-29 实测教训）；其余全部进人工核对不自动应用
            pairs = []
            used = set()
            for local in local_sub:
                local_set = set(n for n in local_sig(local).split("|") if n)
                hits = [i for i in prom_sub
                        if id(i) not in used and sig(i)
                        and set(sig(i).split("|")) == local_set and len(local_set) >= 2]
                if len(hits) == 1:
                    pairs.append((local, hits[0]))
                    used.add(id(hits[0]))
                else:
                    pairs.append((local, None))
            for local, item in pairs:
                if item is None:
                    uncertain_rows.append((kind_local, key, "%s：奖励签名不唯一/不相等，未应用" % local.get("name")))
                    continue
                title = item.get("title", "")
                if pc.normalize_name(local.get("name")) == pc.normalize_name(title):
                    continue
                rename_rows.append((kind_local, local.get("level"), local.get("name"), title))
                if yes:
                    local["name"] = title
    # 奖励校准（公测为准）：改名完成后按 名称+类型 配对，listRewards/rewards 以
    # promilia rewardPreview 重排——同名保留本地 count/icon/itemId，新增补空，多余移除
    reward_rows = []
    for item in items:
        kind_local = DUNGEON_KIND_MAP.get(item.get("category"), item.get("category"))
        if kind_local not in ("委托", "危机战役", "材料本"):
            continue
        preview = []
        for row in item.get("rewardPreview") or []:
            name = (row.get("name") or "").strip()
            if name and name not in preview:
                preview.append(name)
        if not preview:
            continue
        local = next((i for i in local_items if i.get("kind") == kind_local
                      and pc.normalize_name(i.get("name")) == pc.normalize_name(item.get("title"))), None)
        if not local:
            continue
        changed = []
        for key in ("listRewards", "rewards"):
            rows = local.get(key)
            if not isinstance(rows, list) or not rows:
                continue
            by_name = {}
            for row in rows:
                by_name.setdefault(pc.normalize_name(row.get("name")), row)
            old_names = {n for n in by_name if n}
            new_names = {pc.normalize_name(n) for n in preview}
            added = sorted(new_names - old_names)
            removed = sorted(old_names - new_names)
            if not added and not removed:
                continue
            out = []
            for name in preview:
                hit = by_name.get(pc.normalize_name(name))
                out.append(hit if hit is not None else {"name": name, "count": "", "icon": "", "itemId": ""})
            local[key] = out
            changed.append("%s +%s -%s" % (key, ",".join(added) or "—", ",".join(removed) or "—"))
        if changed:
            reward_rows.append((kind_local, local.get("level"), local.get("name"), "；".join(changed)))
    if yes and (rename_rows or reward_rows):
        target["generatedAt"] = datetime.date.today().isoformat()
        pc.save_json(P2_TARGETS["dungeon"], target)
    today = datetime.date.today().isoformat()
    lines = ["# promilia.wiki 副本公测对齐（%s）" % today, "",
             "- promilia %d 条；本仓 %d 条；改名 %d（签名匹配）；奖励校准 %d（公测为准，同名保留本地明细）；顺序推断未应用 %d"
             % (len(items), len(local_items), len(rename_rows), len(reward_rows), len(uncertain_rows)), ""]
    for kind, level, old, new in rename_rows:
        lines.append("- %s Lv%s：%s → %s" % (kind, level, old, new))
    if reward_rows:
        lines.append("")
        lines.append("## 奖励校准（公测为准）")
        for kind, level, name, note in reward_rows:
            lines.append("- %s Lv%s %s：%s" % (kind, level, name, note))
    if uncertain_rows:
        lines.append("")
        lines.append("## 未应用（需人工核对）")
        for kind, key, note in uncertain_rows:
            lines.append("- %s 组%s：%s" % (kind, key, note))
    lines.append("")
    report_path = pc.write_report("promilia-dungeon-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("副本改名 %d（签名匹配）；未应用 %d" % (len(rename_rows), len(uncertain_rows)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s" % P2_TARGETS["dungeon"])


P2_IMG_BUILDING = os.path.join("assets", "cloud-missing", "promilia-p2", "家园建筑")


def merge_p2_building(yes, use_cache):
    """建筑板块（2026-11-29 用户拍板：并入采集建筑 37 + 家园设施 22 真建筑，家园物件/装饰不并）。
    本仓 46 建筑与 promilia 名称已对齐，仅增量；新条目为薄 schema（无等级/产物明细，详情页空态）。"""
    catalog = pc.fetch_gz_json(pc.catalog_url("home"), use_cache)
    items = catalog.get("items") or []
    target = pc.load_json(P2_TARGETS["building"])
    local_items = target.get("items") or []
    local_names = {pc.normalize_name(i.get("name")) for i in local_items}
    new_items, downloaded = [], []
    fetcher = None
    for index, item in enumerate(items):
        if item.get("category") not in ("采集建筑", "家园设施"):
            continue
        name = pc.normalize_name(item.get("title"))
        if name in local_names:
            continue
        icon = pc.thumb_url((item.get("image") or {}).get("url") or "")
        # normalizeBuilding no 上限 12 字符：promilia home id 过长（facility-* 等），用短序号
        new_items.append({
            "no": "p%02d" % (len([x for x in new_items]) + 1),
            "name": item.get("title", ""),
            "type": item.get("category", ""),
            "icon": icon,
            "labor": (item.get("facets") or {}).get("工种", [""])[0] if (item.get("facets") or {}).get("工种") else "",
            "storable": False,
            "buildLimit": "",
            "level": {},
            "levelDesc": (item.get("summary") or item.get("body") or "").strip(),
            "products": [],
            "upgradable": False,
        })
        local_names.add(name)
        if yes and icon:
            if fetcher is None:
                fetcher = pc.image_fetcher()
            out = os.path.join(pc.PROJECT_ROOT, P2_IMG_BUILDING, icon.split("/")[-1])
            if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                downloaded.append(out)
    if yes and new_items:
        target["items"] = local_items + new_items
        counts = {}
        for entry in target["items"]:
            counts[entry.get("type")] = counts.get(entry.get("type"), 0) + 1
        target["counts"] = {"total": len(target["items"]), "types": counts, "detailMissing": 0}
        target["collectedAt"] = datetime.date.today().isoformat()
        source = target.get("source", "")
        if "promilia" not in source:
            target["source"] = source + "；2026-11-29 promilia.wiki 公测增量（scripts/collect_promilia.py）"
        pc.save_json(P2_TARGETS["building"], target)
    today = datetime.date.today().isoformat()
    by_cat = {}
    for item in new_items:
        by_cat[item["type"]] = by_cat.get(item["type"], 0) + 1
    lines = ["# promilia.wiki 建筑公测合并（%s）" % today, "",
             "- promilia home %d 条；本仓 %d 座；并入 %d 座（%s）；家园物件/装饰/订单等不并入（用户拍板）"
             % (len(items), len(local_items), len(new_items),
                "、".join("%s%d" % (k, v) for k, v in sorted(by_cat.items()))), ""]
    for item in new_items:
        lines.append("- %s %s（%s）" % (item["no"], item["name"], item["type"]))
    if downloaded:
        lines.append("")
        lines.append("## 图标落盘待传（%d 个）：%s" % (len(downloaded), P2_IMG_BUILDING))
    lines.append("")
    report_path = pc.write_report("promilia-building-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("建筑并入 %d（%s）；图标 %d" % (len(new_items), by_cat, len(downloaded)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s（共 %d 座）" % (P2_TARGETS["building"], target["items"].__len__()))


def merge_p2(board, yes, use_cache):
    if board == "achievement":
        merge_p2_achievement(yes, use_cache)
    elif board == "enemy":
        merge_p2_enemy(yes, use_cache)
    elif board == "dungeon":
        merge_p2_dungeon(yes, use_cache)
    elif board == "building":
        merge_p2_building(yes, use_cache)
    else:
        print("板块 %r 尚未接入" % board)
        sys.exit(2)


# ==================== P3：阅读物 / 教程攻略 ====================
# 阅读物（reading）：公测新书籍进 story 页（content.js bookItems）与 book 目录；
# 教程攻略（guide）：promilia guide 板块 = guide_pic 教程视频关键帧 305 张（不并入，性质是
# 游戏内教学截图）+ 教程 65 条机制说明（并入 guideWiki 目录，分类「游戏教程」）。
P3_SUPPLEMENT = os.path.join("src", "data", "generated", "promilia-p3-supplement.js")
P3_IMG_DIR = {
    "reading": os.path.join("assets", "cloud-missing", "promilia-p3", "阅读物"),
    "guide": os.path.join("assets", "cloud-missing", "promilia-p3", "游戏教程"),
}


def _load_p3_supplement():
    path = os.path.join(pc.PROJECT_ROOT, P3_SUPPLEMENT)
    if os.path.isfile(path):
        matched = re.search(r"promiliaP3Supplement = (\{[\s\S]*\});\s*$", open(path, encoding="utf-8").read())
        if matched:
            return json.loads(matched.group(1))
    return {
        "notice": "promilia.wiki 公测 P3 补齐条目（collect_promilia.py 自动生成）；BWIKI 收录同名条目后按名称去重自动让位。",
        "book": {"notice": "公测新阅读物（promilia.wiki 口径）。", "items": []},
        "guide": {"notice": "游戏内教程（promilia.wiki 口径，机制说明 65 条；视频关键帧不并入）。", "items": []},
    }


def _save_p3_supplement(data):
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    content = (
        "// promilia.wiki 公测 P3 补齐（scripts/collect_promilia.py --board <reading|guide> 自动生成，勿手改）。\n"
        "// book 段经 content.js bookItems 并入剧情读物页；guide 段（游戏教程 65 条）经 catalog.js\n"
        "// 并入 guideWiki 目录。图标为 promilia catalog-thumbs 直链（H5 热链，微信端 imageSources\n"
        "// promilia 候选档按类型映射）。\n"
        "export const promiliaP3Supplement = %s;\n" % payload)
    path = os.path.join(pc.PROJECT_ROOT, P3_SUPPLEMENT)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(content)


def merge_p3(board, yes, use_cache):
    prom_board = "reading" if board == "reading" else "guide"
    local_type = "book" if board == "reading" else "guideWiki"
    label = "阅读物" if board == "reading" else "游戏教程"
    catalog = pc.fetch_gz_json(pc.catalog_url(prom_board), use_cache)
    items = catalog.get("items") or []
    if board == "guide":
        items = [i for i in items if i.get("category") == "教程"]
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    local_items = (cat.get("types", {}).get(local_type) or {}).get("items") or []
    local_names = {pc.normalize_name(i.get("name")) for i in local_items}

    supplement = _load_p3_supplement()
    section_key = "book" if board == "reading" else "guide"
    existing_names = {pc.normalize_name(i.get("name")) for i in supplement[section_key]["items"]}
    new_items = []
    for item in items:
        name = pc.normalize_name(item.get("title"))
        if name in local_names or name in existing_names:
            continue
        entry = {
            "id": "promilia-%s-%s" % (local_type, item.get("id")),
            "name": item.get("title", ""),
            "category": "游戏教程" if board == "guide" else (item.get("category") or "读物"),
            "rarity": "",
            "tags": [t for t in item.get("tags") or [] if t != (item.get("category") or "")][:4],
            # normalizeBook summary/desc 上限 120 字符
            "summary": (item.get("summary") or "").strip()[:120],
            "desc": (item.get("body") or item.get("summary") or "").strip()[:120],
            "fields": [],
            "sections": [],
            "verified": True,
            "icon": pc.thumb_url((item.get("image") or {}).get("url") or ""),
        }
        new_items.append(entry)

    today = datetime.date.today().isoformat()
    downloaded = []
    if yes and new_items:
        fetcher = pc.image_fetcher()
        for entry in new_items:
            supplement[section_key]["items"].append(entry)
            icon = entry.get("icon")
            if icon:
                out = os.path.join(pc.PROJECT_ROOT, P3_IMG_DIR[board], icon.split("/")[-1])
                if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                    downloaded.append(out)
        _save_p3_supplement(supplement)
    else:
        for entry in new_items:
            supplement[section_key]["items"].append(entry)

    lines = ["# promilia.wiki %s公测补齐合并（%s）" % (label, today), "",
             "- 模式：%s（%s 段累计 %d 条）" % ("已写入 promilia-p3-supplement.js" if yes else "dry-run（未写文件）",
                                              section_key, len(supplement[section_key]["items"])),
             "- promilia %d 条（%s）；本仓 %d 条；本次新增 %d 条"
             % (catalog.get("count", 0), "仅教程分类" if board == "guide" else "全部", len(local_items), len(new_items)),
             ""]
    for entry in new_items[:40]:
        lines.append("- %s（%s）" % (entry["name"], entry["category"]))
    if len(new_items) > 40:
        lines.append("- …其余 %d 条见 supplement 文件" % (len(new_items) - 40))
    lines.append("")
    report_path = pc.write_report("promilia-%s-merge-%s.md" % (board, today), "\n".join(lines) + "\n")
    print("%s 新增 %d 条" % (label, len(new_items)))
    print("报告：%s" % report_path)
    if yes:
        print("已写入：%s" % P3_SUPPLEMENT)


# ==================== 孵化查询（egg）====================
# 奇波蛋孵化查询数据（2026-11-30）：items 板块 category=奇波蛋 94 枚，P1 时只并入过薄卡
# （名称/星级/描述，fields/sections 全空），本适配器补采详情 eggHatching 孵化结构 +
# 获取途径，产出独立 promilia-egg-data.js 供 pages/hatch/* 孵化查询消费（不混入通用
# item schema；MP 构建经 vite promiliaSupplementSwapPlugin 换空模块走云端下发）。
# 概率口径（promilia notice 原文随数据下发）：客户端配置基础概率 = 分档池概率 × 池内比例，
# 未计保底/蛋词条/特殊形态/服务端修正，非实测概率。
# 候选奇波不存图标/详情 id：94 蛋共 83 个候选名 100% 可按名称 join 本仓 qibo 目录
# （BWIKI + promilia-qibo-supplement），图标与跳转由页面运行时解析（零新增图片下载）。
EGG_SUPPLEMENT = os.path.join("src", "data", "generated", "promilia-egg-data.js")
EGG_IMG_DIR = os.path.join("assets", "cloud-missing", "promilia-egg", "奇波蛋")
# 蛋预设编号段 → 列表分组（列表 facet；同名蛋多预设时靠 id 而非名称区分）
EGG_GROUP_RULES = [
    (("egg-20004", "egg-30004", "egg-40004"), "指定宠蛋"),
    (("egg-20101", "egg-20201", "egg-30101", "egg-30201"), "地区蛋"),
    (("egg-30102", "egg-30202"), "元素蛋"),
    (("egg-40003",), "闪耀蛋"),
    (("egg-50001", "egg-50003"), "保底蛋"),
]
EGG_POOL_LABELS = {"kipopool1": "定向池", "kipopool2": "闪光池", "kipopool3": "普通池", "kipopool4": "常规池"}
# 页脚免责（2026-11-30 用户拍板改写版 C）：保留 promilia 三层意思，末句换玩家视角表述
EGG_NOTICE = ("奇波蛋孵化概率为客户端配置基础概率（分档池概率 × 池内比例），非实测；"
              "未计保底、蛋词条与服务端修正。同名蛋（例如两颗「稀有的恩赞奇波蛋」）"
              "可能对应不同的概率配置，请以蛋的星级与说明区分。")


def _egg_group(item_id):
    for prefixes, label in EGG_GROUP_RULES:
        if any(item_id.startswith(prefix) for prefix in prefixes):
            return label
    return "其他蛋"


def _egg_outcome(branches):
    """一句话结论（列表卡片/详情头部）：必得 X / N 选 1 / 双分支「16% 闪光X · 84% 常规」。
    2026-11-30 用户拍板措辞：闪光池（kipopool2）用「闪光」，定向池（kipopool1，原「必得池」）
    用「定向」——避免「16% 必得」这种自相矛盾的表述。"""
    if not branches:
        return "孵化结果待补充"
    if len(branches) == 1:
        cands = branches[0].get("candidates") or []
        if len(cands) == 1:
            return "必得 %s" % (cands[0].get("name") or "?")
        return "%d 选 1" % len(cands)
    first = branches[0]
    first_cands = first.get("candidates") or []
    total = sum(len(b.get("candidates") or []) for b in branches)
    rest = 100 - first.get("percent", 0)
    if len(first_cands) == 1:
        kind = "闪光" if first.get("key") == "kipopool2" else "定向"
        return "%g%% %s%s · %g%% 常规" % (first.get("percent", 0), kind, first_cands[0].get("name") or "?", rest)
    return "%g%% %s · %d 选 1" % (first.get("percent", 0), EGG_POOL_LABELS.get(first.get("key"), "闪光"), total)


def _load_qibo_names():
    """本仓 qibo 目录全部名称（BWIKI qiboWiki + promilia 公测兜底），候选 join 覆盖率核对用。"""
    names = set()
    cat = pc.load_json(os.path.join("src", "data", "generated", "catalogs.json"))
    for i in (cat.get("types", {}).get("qiboWiki") or {}).get("items") or []:
        names.add(pc.normalize_name(i.get("name")))
    path = os.path.join(pc.PROJECT_ROOT, "src", "data", "generated", "promilia-qibo-supplement.js")
    if os.path.isfile(path):
        matched = re.search(r"promiliaQiboSupplement = (\{[\s\S]*\});\s*$", open(path, encoding="utf-8").read())
        if matched:
            for i in _json.loads(matched.group(1)).get("items") or []:
                names.add(pc.normalize_name(i.get("name")))
    return names


def merge_egg(yes, use_cache):
    import time

    catalog = pc.fetch_gz_json(pc.catalog_url("items"), use_cache)
    eggs = [i for i in catalog.get("items") or [] if i.get("category") == "奇波蛋"]
    qibo_names = _load_qibo_names()
    items = []
    downloaded = []
    versions = set()
    missing_candidates = set()
    fetcher = None
    for item in eggs:
        item_id = str(item.get("id"))
        detail = pc.fetch_gz_json(pc.detail_url("items", item_id), use_cache)
        time.sleep(pc.SLEEP_SEC)
        attrs = {a.get("label"): a.get("value") for a in detail.get("attributes") or []}
        element_name = str(attrs.get("元素") or "").strip()
        hatching = detail.get("eggHatching") or {}
        if hatching.get("sourcePackageVersion"):
            versions.add(str(hatching["sourcePackageVersion"]))
        branches = []
        for branch in hatching.get("branches") or []:
            cands = []
            for cand in branch.get("candidates") or []:
                try:
                    within = round(float(cand.get("withinPoolPercent") or 0), 2)
                except (TypeError, ValueError):
                    within = 0.0
                try:
                    percent = round(float(cand.get("basePercent") or 0), 2)
                except (TypeError, ValueError):
                    percent = 0.0
                name = str(cand.get("name") or "").strip()
                if name and pc.normalize_name(name) not in qibo_names:
                    missing_candidates.add(name)
                cands.append({"id": str(cand.get("id") or ""), "name": name,
                              "percent": percent, "within": within})
            key = str(branch.get("key") or "")
            try:
                pool_percent = round(float(branch.get("poolPercent") or 0), 2)
            except (TypeError, ValueError):
                pool_percent = 0.0
            branches.append({
                "key": key,
                "label": EGG_POOL_LABELS.get(key, key),
                "poolId": str(branch.get("poolId") or ""),
                "percent": pool_percent,
                "candidates": cands,
            })
        sources = []
        for source in hatching.get("sources") or []:
            desc = str(source.get("description") or "").strip()
            sources.append({"kind": str(source.get("kind") or "").strip(),
                            "title": str(source.get("title") or "").strip(),
                            "desc": desc[:200]})
        stars = pc.stars_from_tags(item.get("tags"))
        icon = pc.thumb_url((item.get("image") or {}).get("url") or "")
        entry = {
            "id": item_id,
            "name": str(item.get("title") or "").strip(),
            "category": _egg_group(item_id),
            "rarity": "%d星" % stars if stars else "",
            # 数字星级（2026-11-30 补）：此前只有 rarity 字符串，客户端排序/星标用 stars 数字
            "stars": stars,
            "element": QIBO_ELEMENT_KEYS.get(element_name, "unknown"),
            "elementName": element_name or "未解析",
            "icon": icon,
            "summary": str(item.get("summary") or "").strip(),
            "outcome": _egg_outcome(branches),
            # desc 上限 800（normalizeEgg longText 同口径）；风味文案从 body 去掉 summary 首段重复
            "desc": str(detail.get("body") or item.get("summary") or "").strip()[:800],
            "tags": [t for t in item.get("tags") or [] if t not in ("同类共用图标", "奇波蛋")],
            "hatchTime": str(attrs.get("孵化时间") or "").strip(),
            "hatchCost": str(attrs.get("孵化费用") or "").strip(),
            "branches": branches,
            "sources": sources,
            "verified": True,
        }
        items.append(entry)
        if yes and icon:
            if fetcher is None:
                fetcher = pc.image_fetcher()
            out = os.path.join(pc.PROJECT_ROOT, EGG_IMG_DIR, icon.split("/")[-1])
            if not os.path.isfile(out) and pc.download_image(fetcher, icon, out):
                downloaded.append(out)

    # 稳定排序：分组序（EGG_GROUP_RULES 顺序）→ id，保证产物 diff 稳定
    group_order = {label: index for index, (_, label) in enumerate(EGG_GROUP_RULES)}
    items.sort(key=lambda e: (group_order.get(e["category"], 99), e["id"]))
    payload = {
        # 2026-11-30 用户拍板改写版 C：不再透传 promilia notice 原文（含「蛋预设编号」等内部口径）
        "notice": EGG_NOTICE,
        "version": sorted(versions)[0] if len(versions) == 1 else "、".join(sorted(versions)),
        "items": items,
    }
    today = datetime.date.today().isoformat()
    by_group = {}
    for entry in items:
        by_group[entry["category"]] = by_group.get(entry["category"], 0) + 1
    by_source = {}
    for entry in items:
        for source in entry["sources"]:
            by_source[source["kind"]] = by_source.get(source["kind"], 0) + 1
    lines = [
        "# promilia.wiki 奇波蛋孵化数据采集（%s）" % today,
        "",
        "- 模式：%s（promilia-egg-data.js %d 条）" % ("已写入" if yes else "dry-run（未写文件，加 --yes 生效）", len(items)),
        "- 数据版本 %s；分组 %s；获取来源 %s；候选 join 缺失 %d"
        % (payload["version"],
           "、".join("%s%d" % (k, v) for k, v in sorted(by_group.items())),
           "、".join("%s%d" % (k, v) for k, v in sorted(by_source.items())),
           len(missing_candidates)),
        "- 蛋图标落盘：%s（同类共用图标，实际去重后张数远小于蛋数）；候选奇波图标运行时 join qibo 目录，不落盘" % EGG_IMG_DIR,
        "",
    ]
    for entry in items:
        lines.append("- %s %s（%s · %s · %s）" % (entry["id"], entry["name"], entry["category"],
                                                  entry["rarity"], entry["outcome"]))
    if missing_candidates:
        lines.append("")
        lines.append("## 候选奇波未 join 到本仓目录（详情页将渲染占位徽章）")
        for name in sorted(missing_candidates):
            lines.append("- %s" % name)
    lines.append("")
    report_path = pc.write_report("promilia-egg-merge-%s.md" % today, "\n".join(lines) + "\n")
    print("奇波蛋 %d 枚（%s）；候选 join 缺失 %d；图标 %d 个"
          % (len(items), by_group, len(missing_candidates), len(downloaded)))
    print("报告：%s" % report_path)
    if yes:
        content = (
            "// promilia.wiki 奇波蛋孵化查询数据（scripts/collect_promilia.py --board egg 自动生成，勿手改）。\n"
            "// 概率为客户端配置基础概率（分档池概率 × 池内比例），非实测；notice 原文随数据下发。\n"
            "// 候选奇波不存图标/图鉴 id：页面按名称 join qibo 目录解析图标与跳转（零新增图片下载）。\n"
            "// MP 构建经 vite promiliaSupplementSwapPlugin 换空模块，数据走云端 getCatalog('egg') 下发。\n"
            "export const promiliaEggData = %s;\n" % _json.dumps(payload, ensure_ascii=False, indent=1))
        path = os.path.join(pc.PROJECT_ROOT, EGG_SUPPLEMENT)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(content)
        print("已写入：%s" % EGG_SUPPLEMENT)
    else:
        print("dry-run 未写文件；确认无误后加 --yes 执行。")


def main():
    parser = argparse.ArgumentParser(description="promilia.wiki 公测数据合并")
    parser.add_argument("--board", required=True,
                        help="板块：soulessence / pet / hero / equipment / food / items / egg")
    parser.add_argument("--yes", action="store_true", help="实际写入（默认 dry-run）")
    parser.add_argument("--no-cache", action="store_true", help="强制重拉 promilia 数据")
    args = parser.parse_args()
    if args.board == "soulessence":
        merge_soulessence(args.yes, not args.no_cache)
    elif args.board == "pet":
        merge_pet(args.yes, not args.no_cache)
    elif args.board == "hero":
        merge_hero(args.yes, not args.no_cache)
    elif args.board in ("equipment", "food", "items"):
        merge_p1(args.board, args.yes, not args.no_cache)
    elif args.board == "egg":
        merge_egg(args.yes, not args.no_cache)
    elif args.board in ("achievement", "enemy", "dungeon", "building"):
        merge_p2(args.board, args.yes, not args.no_cache)
    elif args.board in ("reading", "guide"):
        merge_p3(args.board, args.yes, not args.no_cache)
    else:
        print("板块 %r 尚未接入" % args.board)
        sys.exit(2)


if __name__ == "__main__":
    main()
