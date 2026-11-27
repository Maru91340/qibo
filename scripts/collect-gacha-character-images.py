"""从 BWIKI 角色一览下载 24 名角色的初始立绘原图，供后续抽卡界面使用。

用法：python -B scripts/collect-gacha-character-images.py
重下：python -B scripts/collect-gacha-character-images.py --refresh
产物：assets/gacha-characters/ 下的 images、manifest.json、failures.json、index.html。
图片下载复用项目现有 fetch；不裁切、不缩放、不上传，也不修改页面图片映射。
"""

import argparse
import hashlib
import html
import importlib.util
import io
import json
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import Request, urlopen

from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "assets" / "gacha-characters"
LOCAL_ARCHIVE = ROOT.parent / "images" / "wiki.biligame.com" / "角色"
SOURCE = "https://wiki.biligame.com/ap/" + quote("角色一览")
EXPECTED_COUNT = 24
PAGE_LOCK = threading.Lock()
LAST_PAGE_REQUEST = 0.0
SPEC = importlib.util.spec_from_file_location(
    "gacha_image_downloader", ROOT / "scripts" / "download-remote-images.py"
)
DOWNLOADER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(DOWNLOADER)


class WikiImages(HTMLParser):
    """读取角色卡片和详情页的初始大立绘，不混入技能图或头像。"""

    def __init__(self):
        """初始化卡片层级和大图列表。"""
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.card_depth = 0
        self.current = None
        self.read_name = False
        self.characters = []
        self.full_images = []
        self.hero_images = []

    def handle_starttag(self, tag, attrs):
        """按页面语义类名收集角色名称、页面、编号及大图地址。"""
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "div":
            self.depth += 1
            if "ap-hero-child" in classes:
                self.card_depth = self.depth
                self.current = {
                    "name": "",
                    "rarity": attrs.get("data-param1", ""),
                    "elements": attrs.get("data-param2", ""),
                }
        if self.current is not None:
            if tag == "span" and "hero-name" in classes:
                self.read_name = True
            if tag == "a" and attrs.get("href", "").startswith("/ap/"):
                self.current["page"] = urljoin(SOURCE, attrs["href"])
            if tag == "img" and "hero-img" in classes:
                match = re.search(r"hero_l_(\d+)", attrs.get("src", ""))
                if match:
                    self.current["id"] = match.group(1)
        hero_match = re.search(r"Tex[_ ]icon[_ ]hero[_ ]l[_ ](\d+)", attrs.get("alt", "")) if tag == "img" else None
        if hero_match and attrs.get("src"):
            self.hero_images.append({
                "id": hero_match.group(1),
                "thumbnailUrl": urljoin(SOURCE, attrs["src"]),
                "sourceWidth": int(attrs.get("data-file-width", "0")),
                "sourceHeight": int(attrs.get("data-file-height", "0")),
                "alt": attrs.get("alt", ""),
            })
        if tag == "img" and "hero-full-img" in classes and attrs.get("src"):
            self.full_images.append({
                "thumbnailUrl": urljoin(SOURCE, attrs["src"]),
                "sourceWidth": int(attrs.get("data-file-width", "0")),
                "sourceHeight": int(attrs.get("data-file-height", "0")),
                "alt": attrs.get("alt", ""),
            })

    def handle_endtag(self, tag):
        """结束名称读取，并在卡片闭合时保存该角色。"""
        if tag == "span":
            self.read_name = False
        if tag == "div":
            if self.current is not None and self.depth == self.card_depth:
                self.current["name"] = self.current["name"].strip()
                self.characters.append(self.current)
                self.current = None
            self.depth -= 1

    def handle_data(self, data):
        """保留角色名称的原始文字。"""
        if self.read_name and self.current is not None:
            self.current["name"] += data


def ascii_url(url):
    """转义中文路径和空格，保留已有的 URL 百分号编码。"""
    return quote(url, safe=":/?&=%#,+;@")


def fetch_page(url):
    """读取站点 HTML，网络错误时重试三次。"""
    global LAST_PAGE_REQUEST
    for attempt in range(3):
        try:
            with PAGE_LOCK:
                delay = 1.5 - (time.monotonic() - LAST_PAGE_REQUEST)
                if delay > 0:
                    time.sleep(delay)
                request = Request(ascii_url(url), headers={"User-Agent": "Mozilla/5.0"})
                LAST_PAGE_REQUEST = time.monotonic()
                with urlopen(request, timeout=30) as response:
                    return response.read().decode("utf-8")
        except (OSError, UnicodeError):
            if attempt == 2:
                raise
            time.sleep(4 * (attempt + 1))


def original_url(thumbnail):
    """将 MediaWiki 缩略图 URL 还原成同一文件的原图地址。"""
    parts = urlsplit(thumbnail)
    path = parts.path
    if "/thumb/" in path:
        path = path.replace("/thumb/", "/", 1).rsplit("/", 1)[0]
    return ascii_url(urlunsplit((parts.scheme, parts.netloc, path, "", "")))


def inspect_image(body, minimum_width=1000):
    """验证 PNG 可完整解码，并读取原始尺寸、透明度和摘要。"""
    with Image.open(io.BytesIO(body)) as image:
        if image.format != "PNG":
            raise ValueError("大立绘不是 PNG，不按 PNG 文件名保存")
        image.verify()
    with Image.open(io.BytesIO(body)) as image:
        image.load()
        width, height = image.size
        if width < minimum_width or height < 300:
            raise ValueError("图片尺寸过小：%s × %s" % (width, height))
        alpha = image.getchannel("A") if "A" in image.getbands() else None
        return {
            "width": width,
            "height": height,
            "mode": image.mode,
            "hasTransparency": alpha is not None and alpha.getextrema()[0] < 255,
            "contentBounds": list(alpha.getbbox()) if alpha is not None else [0, 0, width, height],
            "bytes": len(body),
            "sha256": hashlib.sha256(body).hexdigest(),
        }


def reuse_local_archive(character, destination):
    """优先复用项目已有的 BWIKI 原图缓存，无法提供大图时回退头像。"""
    candidates = [
        (LOCAL_ARCHIVE / ("Tex_icon_hero_get_" + character["id"] + ".png"), "art"),
        (LOCAL_ARCHIVE / ("Tex_icon_hero_l_" + character["id"] + ".png"), "avatar-fallback"),
    ]
    for local_source, image_role in candidates:
        if not local_source.is_file():
            continue
        try:
            body = local_source.read_bytes()
            info = inspect_image(body, 300 if image_role == "avatar-fallback" else 1000)
        except (OSError, ValueError):
            continue
        temporary = destination.with_suffix(".png.part")
        temporary.write_bytes(body)
        temporary.replace(destination)
        return info, image_role, local_source
    return None


def collect_character(character, old, refresh):
    """提取一个角色的初始大图并下载，保留像素、透明通道与来源。"""
    record = dict(character)
    try:
        if not refresh and old.get("status") == "success" and old.get("file"):
            cached_file = OUTPUT / old["file"]
            if cached_file.is_file():
                info = inspect_image(cached_file.read_bytes(), 300 if old.get("imageRole") == "avatar-fallback" else 1000)
                if info["sha256"] == old.get("sha256"):
                    return dict(old, **info, cached=True)
        safe_name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", character["name"]).strip(" .")
        relative = Path("images") / (character["id"] + "_" + safe_name + ".png")
        destination = OUTPUT / relative
        if not refresh:
            reused = reuse_local_archive(character, destination)
            if reused:
                info, image_role, local_source = reused
                record.update(
                    info,
                    imageRole=image_role,
                    sourceFile=local_source.name,
                    sourcePage=character["page"],
                    file=relative.as_posix(),
                    status="success",
                    downloadedUrl=character["page"],
                    localSource=str(local_source),
                    cached=False,
                    reusedLocal=True,
                )
                return record
        parser = WikiImages()
        parser.feed(fetch_page(character["page"]))
        images = parser.full_images
        image_role = "art"
        if not images and parser.hero_images:
            images = [item for item in parser.hero_images if item["id"] == character["id"]][:1]
            image_role = "avatar-fallback"
        if not images:
            raise ValueError("详情页没有 hero-full-img 大立绘，未使用头像代替")
        image = images[0]
        source_url = original_url(image["thumbnailUrl"])
        record.update(image)
        record["imageRole"] = image_role
        record["originalUrl"] = source_url
        record["sourceFile"] = unquote(urlsplit(image["thumbnailUrl"]).path.rsplit("/", 1)[-1])
        record["skin"] = "初始装扮"
        record["file"] = relative.as_posix()
        if not refresh and destination.is_file() and old.get("originalUrl") == source_url:
            info = inspect_image(destination.read_bytes(), 300 if image_role == "avatar-fallback" else 1000)
            if info["sha256"] == old.get("sha256"):
                record.update(info, status="success", downloadedUrl=old.get("downloadedUrl", source_url), cached=True)
                return record
        errors = []
        candidates = list(dict.fromkeys([source_url, ascii_url(image["thumbnailUrl"])]))
        for url in candidates:
            body, status = DOWNLOADER.fetch(url, retries=2, timeout=35)
            if body is None:
                errors.append("%s: %s" % (url, status))
                continue
            try:
                info = inspect_image(body, 300 if image_role == "avatar-fallback" else 1000)
            except (OSError, ValueError) as error:
                errors.append("%s: %s" % (url, error))
                continue
            temporary = destination.with_suffix(".png.part")
            temporary.write_bytes(body)
            temporary.replace(destination)
            record.update(info, status="success", downloadedUrl=url, httpStatus=status, cached=False)
            return record
        local_candidates = [
            LOCAL_ARCHIVE / ("Tex_icon_hero_get_" + character["id"] + ".png"),
            LOCAL_ARCHIVE / ("Tex_icon_hero_l_" + character["id"] + ".png"),
        ]
        for local_source in local_candidates:
            if not local_source.is_file():
                continue
            try:
                body = local_source.read_bytes()
                info = inspect_image(body, 300 if image_role == "avatar-fallback" else 1000)
            except (OSError, ValueError) as error:
                errors.append("%s: %s" % (local_source, error))
                continue
            temporary = destination.with_suffix(".png.part")
            temporary.write_bytes(body)
            temporary.replace(destination)
            record.update(info, status="success", downloadedUrl=source_url, localSource=str(local_source), cached=False, reusedLocal=True)
            return record
        raise RuntimeError("; ".join(errors))
    except Exception as error:
        record.update(status="failed", error="%s: %s" % (type(error).__name__, error))
        return record


def write_json(path, value):
    """以 UTF-8 和 LF 原子保存本次下载清单。"""
    temporary = path.with_suffix(path.suffix + ".part")
    with temporary.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    temporary.replace(path)


def write_preview(records):
    """生成只引用本地原图的核对画廊，方便查看角色与图片对应关系。"""
    cards = []
    for record in records:
        title = html.escape(record["name"])
        if record["status"] == "success":
            image_path = quote(record["file"])
            body = '<a href="%s"><img loading="lazy" src="%s" alt="%s"></a>' % (image_path, image_path, title)
            caption = "%s · %s × %s · %s" % (
                record["rarity"], record["width"], record["height"],
                ("透明 PNG" if record["hasTransparency"] else "PNG") + (" · 头像回退" if record.get("imageRole") == "avatar-fallback" else ""),
            )
        else:
            body = '<p class="error">下载失败：%s</p>' % html.escape(record["error"])
            caption = record["rarity"]
        cards.append('<article>%s<h2>%s</h2><p>%s</p><a class="source" href="%s">BWIKI 角色页</a></article>' % (
            body, title, html.escape(caption), html.escape(ascii_url(record["page"]), quote=True),
        ))
    content = """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>抽卡角色原图核对</title><style>
body{margin:0;padding:28px;background:#f3f4f0;color:#243449;font:14px/1.6 "Microsoft YaHei",sans-serif}
h1{font-weight:500;font-size:25px;margin:0 0 8px}header{margin-bottom:24px}header p,p{color:#75808d;margin:4px 0}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
article{padding:12px;border:1px solid #dde3df;border-radius:8px;background:#fff}
article>a:first-child{display:block;background:repeating-conic-gradient(#e4e8eb 0 25%,#f5f7f8 0 50%) 0/24px 24px;border-radius:5px}
img{display:block;width:100%;height:235px;object-fit:contain}h2{font-size:16px;margin:12px 0 0;font-weight:500}
.source{font-size:11px;color:#56809b}.error{color:#b45d4d;min-height:235px}
</style></head><body><header><h1>角色初始立绘 · 本地原图</h1>
<p>来自 BWIKI 角色一览，共 __COUNT__ 名角色。点击图片可查看下载后的完整文件；图片保留原始像素与透明通道。</p>
<p>这里是网站的初始角色立绘，不保证包含游戏抽卡动画中的完整背景、特效和全身画面。</p></header><main>__CARDS__</main></body></html>
""".replace("__COUNT__", str(len(records))).replace("__CARDS__", "\n".join(cards))
    with (OUTPUT / "index.html").open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(content)


def main():
    """核对角色数量，下载全部角色大图并输出可续传的清单和预览。"""
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("--refresh", action="store_true", help="忽略已验证缓存，重新下载")
    args = arguments.parse_args()
    parser = WikiImages()
    parser.feed(fetch_page(SOURCE))
    characters = parser.characters
    identifiers = [item.get("id") for item in characters]
    if len(characters) != EXPECTED_COUNT or len(set(identifiers)) != EXPECTED_COUNT:
        raise ValueError("角色数量或编号异常：期望 24 名，实际 %s 名、%s 个编号；未写入素材" % (len(characters), len(set(identifiers))))
    if any(not item.get("name") or not item.get("page") or not re.fullmatch(r"\d+", item.get("id", "")) for item in characters):
        raise ValueError("角色卡片信息不完整，未写入素材")
    print("已从角色一览读取 24 名角色：" + "、".join(item["name"] for item in characters), flush=True)
    manifest_path = OUTPUT / "manifest.json"
    old = {}
    if manifest_path.exists():
        previous = json.loads(manifest_path.read_text(encoding="utf-8"))
        old = {item["id"]: item for item in previous.get("characters", [])}
    (OUTPUT / "images").mkdir(parents=True, exist_ok=True)
    results = {}
    with ThreadPoolExecutor(max_workers=1) as executor:
        futures = {executor.submit(collect_character, item, old.get(item["id"], {}), args.refresh): item for item in characters}
        for future in as_completed(futures):
            record = future.result()
            results[record["id"]] = record
            status = "%s × %s，%s" % (record["width"], record["height"], "缓存已校验" if record["cached"] else "已下载") if record["status"] == "success" else record["error"]
            print("[%s/24] %s：%s" % (len(results), record["name"], status), flush=True)
            ordered = [results[item["id"]] for item in characters if item["id"] in results]
            failures = [item for item in ordered if item["status"] != "success"]
            write_json(manifest_path, {
                "source": SOURCE,
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "expectedCount": EXPECTED_COUNT,
                "processedCount": len(ordered),
                "successCount": len(ordered) - len(failures),
                "failureCount": len(failures),
                "characters": ordered,
            })
            write_json(OUTPUT / "failures.json", failures)
    records = [results[item["id"]] for item in characters]
    write_preview(records)
    failures = [item for item in records if item["status"] != "success"]
    print("完成：成功 %s / 失败 %s；目录 %s" % (len(records) - len(failures), len(failures), OUTPUT), flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        sys.exit(main())
    except (OSError, ValueError) as error:
        print("采集停止：%s" % error, file=sys.stderr)
        sys.exit(1)
