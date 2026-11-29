# -*- coding: utf-8 -*-
"""promilia.wiki 公测数据补齐 —— 公共库（2026-11-29 计划落地，P0 灵子当样板）

供 check_promilia.py / collect_promilia.py / download_promilia_images.py 复用。

promilia.wiki 接口形态（2026-11-29 实测，dataVersion 3217420，全部 16 板块可用）：
- 目录  https://promilia.wiki/content/v2/catalogs/<board>.json.gz
        -> { count, items: [{ id, title, category, tags[], summary, image: {url} }] }
- 详情  https://promilia.wiki/content/v2/details/<board>/<id>.json.gz
        -> { numeric: { attributes: [{id, values[]}] }, skills: [{title, image:{url}, levels[], body}], ... }

约定：
- 图片下载一律复用 scripts/download-remote-images.py 的 fetch()（带重试与图片魔数校验），
  经 importlib 引入、只引用不触发 __main__（AGENTS.md 约定，参考 collect-spirit-detail.py）。
- 原始 catalog/详情快照缓存到 .tmp/promilia-cache/（已 gitignore，可随时删除重拉）。
- 差异报告统一落 docs/数据核对/。
- 网络礼貌：详情逐条请求间隔 SLEEP_SEC 秒。
"""
import gzip
import importlib.util
import json
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMILIA = "https://promilia.wiki"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) qbxzs-promilia-sync/1.0 (+local reference-use)"
SLEEP_SEC = 1.0
CACHE_DIR = os.path.join(PROJECT_ROOT, ".tmp", "promilia-cache")
REPORT_DIR = os.path.join(PROJECT_ROOT, "docs", "数据核对")

# promilia numeric.attributes id -> 本仓 soul-essence stats 键
# （比率属性如 攻击加成 id=1001 不入库，与 CBT3 采集口径一致；230 破韧值与 CBT3 brk 对齐）
STAT_IDS = {1: "atk", 3: "def", 5: "hp", 230: "brk"}

# 职业 -> CSXYLIC 职业图标路径（与 collect-promilia-soulessence.mjs 同源；全职业通用无图标）
PROFESSION_ICONS = {
    "猛攻": "icons/soulessence/tex_common_icon_profession_01.png",
    "爆发": "icons/soulessence/tex_common_icon_profession_02.png",
    "破坏": "icons/soulessence/tex_common_icon_profession_03.png",
    "增幅": "icons/soulessence/tex_common_icon_profession_04.png",
    "赋予": "icons/soulessence/tex_common_icon_profession_05.png",
}

NUM_RE = re.compile(r"\d+(?:\.\d+)?")


def catalog_url(board):
    return "%s/content/v2/catalogs/%s.json.gz" % (PROMILIA, board)


def detail_url(board, item_id):
    return "%s/content/v2/details/%s/%s.json.gz" % (PROMILIA, board, item_id)


def thumb_url(path):
    """promilia 站内相对图片路径 -> 绝对 URL。"""
    if not path:
        return ""
    return path if path.startswith("http") else PROMILIA + path


def _http_get(url, timeout=30):
    request = Request(url, headers={
        "User-Agent": UA,
        "Accept": "*/*",
        "Accept-Encoding": "gzip",
    })
    with urlopen(request, timeout=timeout) as response:
        return response.read()


def fetch_gz_json(url, use_cache=True):
    """拉取 .json.gz 接口并解码为 dict/list；优先读 .tmp/promilia-cache 快照。"""
    os.makedirs(CACHE_DIR, exist_ok=True)
    cache_name = re.sub(r"[^A-Za-z0-9._-]", "_", url.replace(PROMILIA, ""))
    cache_path = os.path.join(CACHE_DIR, cache_name)
    if use_cache and os.path.isfile(cache_path):
        with open(cache_path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    body = gzip.decompress(_http_get(url))
    data = json.loads(body.decode("utf-8"))
    if not use_cache:
        return data
    with open(cache_path, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False)
    return data


def image_fetcher():
    """经 importlib 复用 download-remote-images.py 的 fetch()（重试 + 魔数校验）。"""
    spec = importlib.util.spec_from_file_location(
        "dri", os.path.join(PROJECT_ROOT, "scripts", "download-remote-images.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def download_image(fetcher, url, output_path):
    """下载单张图片；成功返回 True。目录不存在时自动创建。"""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    body, status = fetcher.fetch(url)
    if not body:
        return False
    with open(output_path, "wb") as handle:
        handle.write(body)
    return True


def load_json(relpath):
    with open(os.path.join(PROJECT_ROOT, relpath), "r", encoding="utf-8") as handle:
        return json.load(handle)


def save_json(relpath, data):
    path = os.path.join(PROJECT_ROOT, relpath)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, separators=(",", ":"))
    return path


def write_report(filename_stem, md_text):
    """差异报告落 docs/数据核对/，返回绝对路径。"""
    os.makedirs(REPORT_DIR, exist_ok=True)
    path = os.path.join(REPORT_DIR, filename_stem)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(md_text)
    return path


def compress_levels(details):
    """把技能逐级描述压成 {tpl, nums} 模板（与本仓 collect-cbt3-soulessence.mjs
    的 compressLevels 同口径），便于逐级描述 diff。无法对齐时返回 None。"""
    if not details or len(details) < 2:
        return None
    template = NUM_RE.sub("{}", str(details[0]))
    nums = []
    for text in details:
        if NUM_RE.sub("{}", str(text)) != template:
            return None
        nums.append(NUM_RE.findall(str(text)))
    return {"tpl": template, "nums": nums}


def expand_skill_levels(skill):
    """本仓 skill.lvls（{tpl,nums}）展开回逐级描述列表，与 promilia levels 对比用。"""
    packed = (skill or {}).get("lvls")
    if not packed:
        return None
    tpl, nums = packed.get("tpl", ""), packed.get("nums", [])
    out = []
    for level_nums in nums:
        parts = tpl.split("{}")
        text = parts[0] if parts else ""
        for i, value in enumerate(level_nums):
            text += str(value) + (parts[i + 1] if i + 1 < len(parts) else "")
        out.append(text)
    return out


def stars_from_tags(tags):
    """promilia tags（如 ['4星','攻击']）-> 星级整数，取不到返回 0。"""
    for tag in tags or []:
        matched = re.match(r"^(\d+)星$", str(tag))
        if matched:
            return int(matched.group(1))
    return 0


def normalize_name(name):
    # 去空白 + 去书名号装饰（BWIKI 物品名带「」，promilia 不带）+ 小写（promilia 素材路径
    # 大小写不稳定，名称对齐同理容错）
    return re.sub(r"[\s「」『』]+", "", str(name or "")).lower()
