import csv
import hashlib
import io
import json
import mimetypes
import re
import time
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple
from urllib.parse import urlparse

import requests

SPREADSHEET_ID = "1dtuyzAe-PUMBKKFuNBeAlnA7ZlAQDfzJo3mCvaOyY14"
MAIN_SHEET_NAME = "シート1"
TAG_SHEET_NAME = "tag_translation"

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_JSON = BASE_DIR / "docs" / "data" / "biography.json"
IMAGE_DIR = BASE_DIR / "docs" / "assets" / "biography_images"
MANIFEST_FILE = IMAGE_DIR / ".image_manifest.json"
WEB_IMAGE_PREFIX = "/assets/biography_images"

REQUEST_TIMEOUT = 20
MAX_RETRIES = 3
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    )
}

MONTH_NAMES_EN = [
    "", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
]

# Column indices in シート1 (0-based)
IMAGE_COL_IDX = 8  # Column I

# Column indices in tag_translation (0-based)
TAG_CANONICAL_COL = 0
TAG_ALIAS_COLS = (0, 1, 2, 3)


def fetch_sheet_csv(spreadsheet_id: str, sheet_name: str) -> List[List[str]]:
    url = (
        f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}/gviz/tq"
        f"?tqx=out:csv&sheet={requests.utils.quote(sheet_name)}"
    )
    resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
    resp.raise_for_status()
    resp.encoding = "utf-8"
    reader = csv.reader(io.StringIO(resp.text))
    return list(reader)


def get_cell(row: List[str], idx: int) -> str:
    return row[idx].strip() if idx < len(row) else ""


def extract_urls(cell_text: str) -> List[str]:
    if not cell_text:
        return []
    # Matches plain URLs, multi-line URLs, comma-separated URLs, and =IMAGE("url")
    urls = re.findall(r"https?://[^\s,;\")'\]<>]+", cell_text)
    seen = set()
    out = []
    for u in urls:
        u = u.strip()
        if u and u not in seen:
            seen.add(u)
            out.append(u)
    return out


def parse_bracketed_labels(cell_text: str) -> List[str]:
    text = cell_text.strip()
    if not text:
        return []
    if text.startswith("[") and text.endswith("]"):
        text = text[1:-1]
    parts = [p.strip() for p in re.split(r"[;；]", text)]
    return [p for p in parts if p]


def is_youtube_url(url: str) -> bool:
    lower = url.lower()
    return "youtube.com" in lower or "youtu.be" in lower


def parse_int_safe(val: str) -> Optional[int]:
    m = re.search(r"\d+", val or "")
    return int(m.group(0)) if m else None


def build_date_fields(year_raw: str, month_raw: str, day_raw: str) -> Tuple[str, str, Dict[str, str]]:
    y = parse_int_safe(year_raw)
    m = parse_int_safe(month_raw)
    d = parse_int_safe(day_raw)

    if not y:
        raw_fallback = " ".join(x for x in (year_raw, month_raw, day_raw) if x).strip() or "TBD"
        return raw_fallback, "unknown", {"en": raw_fallback, "ja": raw_fallback, "zh": raw_fallback}

    if m and 1 <= m <= 12:
        if d and 1 <= d <= 31:
            iso = f"{y:04d}-{m:02d}-{d:02d}"
            return iso, "day", {
                "en": f"{MONTH_NAMES_EN[m]} {d}, {y}",
                "ja": f"{y}年{m}月{d}日",
                "zh": f"{y}年{m}月{d}日",
            }
        iso = f"{y:04d}-{m:02d}"
        return iso, "month", {
            "en": f"{MONTH_NAMES_EN[m]} {y}",
            "ja": f"{y}年{m}月",
            "zh": f"{y}年{m}月",
        }

    iso = f"{y:04d}"
    return iso, "year", {
        "en": f"{y}",
        "ja": f"{y}年",
        "zh": f"{y}年",
    }


def make_slug(text: str, max_len: int = 24) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return slug[:max_len] if slug else "event"


def load_tag_map(rows: List[List[str]]) -> Tuple[Dict[str, str], Set[str], Dict[str, Dict[str, str]]]:
    tag_map: Dict[str, str] = {}
    allowed_tags: Set[str] = set()
    tag_translations: Dict[str, Dict[str, str]] = {}
    if not rows:
        return tag_map, allowed_tags, tag_translations

    start_idx = 0
    header = [c.strip().lower() for c in rows[0]]
    if any(k in " ".join(header) for k in ("tag", "key", "en", "jp", "ja", "zh", "cn")):
        start_idx = 1

    for row in rows[start_idx:]:
        canonical_raw = get_cell(row, TAG_CANONICAL_COL)
        if not canonical_raw or canonical_raw == "/":
            continue
        canonical = canonical_raw.lower().replace(" ", "_")
        allowed_tags.add(canonical)

        # Adjust column indices (0, 1, 2, 3) if your sheet orders EN/JA/ZH differently
        en_lbl = get_cell(row, 1) or canonical_raw
        ja_lbl = get_cell(row, 2) or en_lbl
        zh_lbl = get_cell(row, 3) or en_lbl
        tag_translations[canonical] = {"en": en_lbl, "ja": ja_lbl, "zh": zh_lbl}

        for col_idx in TAG_ALIAS_COLS:
            val = get_cell(row, col_idx)
            if val:
                tag_map[val.lower()] = canonical
                tag_map[val.lower().replace(" ", "_")] = canonical

    return tag_map, allowed_tags, tag_translations


def parse_tags(raw_tag_cell: str, tag_map: Dict[str, str], allowed_tags: Set[str]) -> List[str]:
    if not raw_tag_cell:
        return []
    tokens = re.split(r"[,;、，；\n]+", raw_tag_cell)
    result: List[str] = []
    seen = set()
    for tok in tokens:
        t = tok.strip()
        if not t or t == "/":
            continue
        key = t.lower()
        canonical = tag_map.get(key) or tag_map.get(key.replace(" ", "_"))
        if canonical and canonical in allowed_tags and canonical not in seen:
            seen.add(canonical)
            result.append(canonical)
    return result


def load_manifest() -> Dict[str, dict]:
    if MANIFEST_FILE.exists():
        try:
            data = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {"url_to_file": {}, "sha256_to_file": {}}


def save_manifest(manifest: Dict[str, dict]) -> None:
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_FILE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def guess_extension(url: str, content_type: str) -> str:
    if content_type:
        ct = content_type.split(";")[0].strip().lower()
        ext = mimetypes.guess_extension(ct)
        if ext in (".jpe", ".jpeg"):
            return ".jpg"
        if ext:
            return ext
    path_ext = Path(urlparse(url).path).suffix.lower()
    if path_ext in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"):
        return ".jpg" if path_ext == ".jpeg" else path_ext
    return ".jpg"


def download_image_incremental(
    url: str,
    manifest: Dict[str, dict],
    stats: Dict[str, int],
) -> Optional[str]:
    url_map = manifest.setdefault("url_to_file", {})
    hash_map = manifest.setdefault("sha256_to_file", {})

    if url in url_map:
        existing_file = url_map[url]
        if (IMAGE_DIR / existing_file).exists():
            stats["skipped"] += 1
            return f"{WEB_IMAGE_PREFIX}/{existing_file}"

    resp = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            r = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
            if r.status_code in (429, 500, 502, 503, 504):
                time.sleep(attempt * 2)
                continue
            r.raise_for_status()
            resp = r
            break
        except Exception as e:
            if attempt == MAX_RETRIES:
                print(f"  [WARN] Failed to download image {url}: {e}")
                stats["failed"] += 1
                return None
            time.sleep(attempt * 1.5)

    if resp is None:
        stats["failed"] += 1
        return None

    content = resp.content
    digest = hashlib.sha256(content).hexdigest()

    if digest in hash_map and (IMAGE_DIR / hash_map[digest]).exists():
        filename = hash_map[digest]
        url_map[url] = filename
        stats["deduped"] += 1
        return f"{WEB_IMAGE_PREFIX}/{filename}"

    ext = guess_extension(url, resp.headers.get("Content-Type", ""))
    filename = f"{digest[:16]}{ext}"
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    (IMAGE_DIR / filename).write_bytes(content)

    url_map[url] = filename
    hash_map[digest] = filename
    stats["downloaded"] += 1
    return f"{WEB_IMAGE_PREFIX}/{filename}"


def build() -> None:
    print(f"Fetching '{TAG_SHEET_NAME}'...")
    tag_rows = fetch_sheet_csv(SPREADSHEET_ID, TAG_SHEET_NAME)
    tag_map, allowed_tags, tag_translations = load_tag_map(tag_rows)
    print(f"  Loaded {len(allowed_tags)} allowed canonical tags ({len(tag_map)} lookup entries).")

    print(f"Fetching '{MAIN_SHEET_NAME}'...")
    rows = fetch_sheet_csv(SPREADSHEET_ID, MAIN_SHEET_NAME)
    if not rows:
        print("No rows returned from sheet.")
        return

    manifest = load_manifest()
    img_stats = {"downloaded": 0, "skipped": 0, "deduped": 0, "failed": 0}
    events: List[dict] = []

    print("SAMPLE tag_map keys:", list(tag_map.items())[:10])
    print("SAMPLE allowed_tags:", list(allowed_tags)[:10])
    print("MAIN SHEET HEADER:", rows[0])
    for i, r in enumerate(rows[1:6], start=2):
        print(f"ROW {i} col6={repr(get_cell(r, 6))}")

    for row_num, row in enumerate(rows[1:], start=2):
        year_raw = get_cell(row, 0)
        month_raw = get_cell(row, 1)
        day_raw = get_cell(row, 2)

        desc_en = get_cell(row, 3)
        desc_zh = get_cell(row, 4)
        desc_ja = get_cell(row, 5)

        raw_tags = get_cell(row, 6)
        raw_sources = get_cell(row, 7)
        raw_images = get_cell(row, IMAGE_COL_IDX)  # Column I

        src_names_ja = parse_bracketed_labels(get_cell(row, 10))  # Column K
        src_names_en = parse_bracketed_labels(get_cell(row, 11))  # Column L
        src_names_zh = parse_bracketed_labels(get_cell(row, 12))  # Column M

        title_ja = get_cell(row, 13)  # Column N
        title_en = get_cell(row, 14)  # Column O
        title_zh = get_cell(row, 15)  # Column P

        if not any((year_raw, desc_en, desc_ja, desc_zh, title_en, title_ja, title_zh)):
            continue

        date_iso, precision, date_display = build_date_fields(year_raw, month_raw, day_raw)
        tags = parse_tags(raw_tags, tag_map, allowed_tags)
        is_milestone = ("milestone" in tags) or ("major_milestone" in tags)

        source_urls = extract_urls(raw_sources)
        sources: List[dict] = []
        videos: List[str] = []
        seen_videos = set()

        for i, url in enumerate(source_urls):
            label_ja = src_names_ja[i] if i < len(src_names_ja) else ""
            label_en = src_names_en[i] if i < len(src_names_en) else ""
            label_zh = src_names_zh[i] if i < len(src_names_zh) else ""

            if not (label_ja or label_en or label_zh):
                domain = urlparse(url).netloc or url
                label_ja = label_en = label_zh = domain

            sources.append({
                "label": {
                    "en": label_en or label_ja or label_zh,
                    "ja": label_ja or label_en or label_zh,
                    "zh": label_zh or label_en or label_ja,
                },
                "url": url,
            })

            if is_youtube_url(url) and url not in seen_videos:
                seen_videos.add(url)
                videos.append(url)

        image_urls = extract_urls(raw_images)
        images: List[str] = []
        seen_imgs = set()
        for img_url in image_urls:
            local_path = download_image_incremental(img_url, manifest, img_stats)
            final_img = local_path if local_path else img_url
            if final_img and final_img not in seen_imgs:
                seen_imgs.add(final_img)
                images.append(final_img)

        content_blocks: List[dict] = []
        if desc_en or desc_ja or desc_zh:
            content_blocks.append({
                "type": "text",
                "en": desc_en,
                "ja": desc_ja,
                "zh": desc_zh,
            })
        for img_path in images:
            content_blocks.append({
                "type": "image",
                "url": img_path,
                "alt": title_en or title_ja or title_zh or date_iso,
            })
        for vid_url in videos:
            content_blocks.append({
                "type": "video",
                "url": vid_url,
            })

        slug = make_slug(title_en or f"row-{row_num}")
        event_id = f"{date_iso}-{row_num}-{slug}"

        events.append({
            "id": event_id,
            "date": date_iso,
            "precision": precision,
            "dateDisplay": date_display,
            "milestone": is_milestone,
            "tags": tags,
            "title": {
                "en": title_en or title_ja or title_zh,
                "ja": title_ja or title_en or title_zh,
                "zh": title_zh or title_en or title_ja,
            },
            "description": {
                "en": desc_en,
                "ja": desc_ja,
                "zh": desc_zh,
            },
            "images": images,
            "videos": videos,
            "content": content_blocks,
            "sources": sources,
        })

    save_manifest(manifest)
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "tagTranslations": tag_translations,
        "events": events,
    }
    new_json_text = json.dumps(payload, ensure_ascii=False, indent=2)

    if OUTPUT_JSON.exists() and OUTPUT_JSON.read_text(encoding="utf-8") == new_json_text:
        print(f"No changes detected in {OUTPUT_JSON} ({len(events)} events).")
    else:
        OUTPUT_JSON.write_text(new_json_text, encoding="utf-8")
        print(f"Updated {OUTPUT_JSON} with {len(events)} events.")

    print(
        f"Images: {img_stats['downloaded']} downloaded, "
        f"{img_stats['skipped']} cached (skipped), "
        f"{img_stats['deduped']} deduplicated, "
        f"{img_stats['failed']} failed."
    )


if __name__ == "__main__":
    build()
