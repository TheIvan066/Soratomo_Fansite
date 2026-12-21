import csv
import hashlib
import io
import json
import mimetypes
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

import requests

SHEET_ID = "1KvNkcxyNJL2ZhYj9myZ5QV1JdoYvc3rlpVeZuPckFq8"
CSV_EXPORT_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=csv"

BASE_DIR = Path(__file__).resolve().parent / "docs"
OUTPUT_JSON = BASE_DIR / "data" / "pilgrimage.json"
IMAGE_DIR = BASE_DIR / "assets" / "map_images"
IMAGE_URL_PREFIX = "/assets/map_images"
CACHE_FILE = IMAGE_DIR / ".image_cache.json"

REQUEST_TIMEOUT = 20
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (compatible; PilgrimageSync/1.0; +https://soratomo-fansite.com/)"
    )
}

DEFAULT_CONFIG = {
    "defaultCenter": {"lat": 35.6595, "lng": 139.7004, "zoom": 6},
    "datePalette": {
        "start": "#38bdf8",
        "mid": "#a855f7",
        "end": "#f43f5e",
        "fallback": "#64748b",
    },
    "events": {
        "live": {
            "color": "#7c3aed",
            "label": {"zh": "演唱會 / Live", "en": "Live Concerts", "ja": "ライブ"},
        },
        "collab": {
            "color": "#0284c7",
            "label": {"zh": "聯動活動", "en": "Collabs", "ja": "コラボ"},
        },
        "media": {
            "color": "#ec4899",
            "label": {"zh": "MV / 企劃取景", "en": "MV & Projects", "ja": "MV・企画"},
        },
        "restaurants": {
            "color": "#f97316",
            "label": {"zh": "餐廳", "en": "Restaurants", "ja": "飲食店"},
        },
        "shops": {
            "color": "#eab308",
            "label": {"zh": "商店", "en": "Shops", "ja": "ショップ"},
        },
        "hotels": {
            "color": "#14b8a6",
            "label": {"zh": "飯店 / 住宿", "en": "Hotels", "ja": "ホテル"},
        },
        "other": {
            "color": "#059669",
            "label": {"zh": "其他聖地", "en": "Other Spots", "ja": "その他"},
        },
    },
}

DEFAULT_SOURCE_LABEL = {
    "zh": "來源連結",
    "en": "Source",
    "ja": "出典・リンク",
}

def load_cache() -> Dict[str, str]:
    if CACHE_FILE.exists():
        try:
            with CACHE_FILE.open("r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    return data
        except (json.JSONDecodeError, OSError):
            pass
    return {}


def save_cache(cache: Dict[str, str]) -> None:
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    with CACHE_FILE.open("w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=2)


def extract_urls(raw: str) -> List[str]:
    if not raw:
        return []
    parts = re.split(r"[\r\n,;\s]+", raw.strip())
    urls = []
    seen = set()
    for p in parts:
        u = p.strip()
        if u.startswith(("http://", "https://")) and u not in seen:
            seen.add(u)
            urls.append(u)
    return urls


def guess_extension(url: str, content_type: Optional[str] = None) -> str:
    if content_type:
        ct = content_type.split(";")[0].strip().lower()
        ext = mimetypes.guess_extension(ct)
        if ext in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"}:
            return ".jpg" if ext == ".jpe" else ext

    path = urlparse(url).path.lower()
    for candidate in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"):
        if path.endswith(candidate):
            return candidate
    return ".jpg"


def download_image_cached(url: str, cache: Dict[str, str]) -> Optional[str]:

    IMAGE_DIR.mkdir(parents=True, exist_ok=True)

    if url in cache:
        cached_file = IMAGE_DIR / cache[url]
        if cached_file.exists() and cached_file.stat().st_size > 0:
            return f"{IMAGE_URL_PREFIX}/{cache[url]}"

    url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()[:12]

    existing = list(IMAGE_DIR.glob(f"{url_hash}.*"))
    if existing and existing[0].stat().st_size > 0:
        cache[url] = existing[0].name
        return f"{IMAGE_URL_PREFIX}/{existing[0].name}"

    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT, stream=True)
        resp.raise_for_status()
        ext = guess_extension(url, resp.headers.get("Content-Type"))
        filename = f"{url_hash}{ext}"
        dest = IMAGE_DIR / filename

        with dest.open("wb") as f:
            for chunk in resp.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)

        cache[url] = filename
        print(f"  [DOWNLOADED] {url} -> {dest}")
        return f"{IMAGE_URL_PREFIX}/{filename}"
    except Exception as e:
        print(f"  [FAILED] {url} ({e})")
        return None


def parse_coords(raw: str) -> Optional[Tuple[float, float]]:
    if not raw:
        return None
    parts = [p.strip() for p in raw.split(",")]
    if len(parts) < 2:
        return None
    try:
        return float(parts[0]), float(parts[1])
    except ValueError:
        return None


def parse_tags(raw: str) -> List[str]:
    if not raw:
        return ["other"]
    tags = [t.strip().lower() for t in re.split(r"[,;\r\n]+", raw) if t.strip()]
    return tags or ["other"]


def slugify_id(name_en: str, name_jp: str, row_index: int) -> str:
    base = name_en.strip().lower() if name_en else ""
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")
    if not base:
        h = hashlib.md5((name_jp or str(row_index)).encode("utf-8")).hexdigest()[:8]
        return f"spot-{row_index}-{h}"
    return base


def normalize_date(raw: str) -> str:
    if not raw:
        return ""
    s = raw.strip()
    m = re.match(r"^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$", s)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    return s

def fetch_sheet_rows() -> List[Dict[str, str]]:
    resp = requests.get(CSV_EXPORT_URL, headers=HEADERS, timeout=REQUEST_TIMEOUT)
    resp.raise_for_status()
    resp.encoding = "utf-8"
    reader = csv.DictReader(io.StringIO(resp.text))
    return list(reader)


def load_base_config() -> dict:
    if OUTPUT_JSON.exists():
        try:
            with OUTPUT_JSON.open("r", encoding="utf-8") as f:
                existing = json.load(f)
            return {
                "defaultCenter": existing.get("defaultCenter", DEFAULT_CONFIG["defaultCenter"]),
                "datePalette": existing.get("datePalette", DEFAULT_CONFIG["datePalette"]),
                "events": existing.get("events", DEFAULT_CONFIG["events"]),
            }
        except (json.JSONDecodeError, OSError):
            pass
    return dict(DEFAULT_CONFIG)


def main() -> None:
    print("Fetching Google Sheet...")
    rows = fetch_sheet_rows()
    print(f"Found {len(rows)} row(s).")

    cache = load_cache()
    used_ids: Dict[str, int] = {}
    spots = []

    for idx, row in enumerate(rows, start=1):
        coords = parse_coords(row.get("Coods", ""))
        if not coords:
            print(f"[SKIP] Row {idx}: missing or invalid coordinates ({row.get('Coods', '')!r})")
            continue
        lat, lng = coords

        name_jp = (row.get("Name_JP") or "").strip()
        name_en = (row.get("Name_EN") or "").strip()
        name_zh = (row.get("Name_ZH") or "").strip()

        des_jp = (row.get("Des_JP") or "").strip()
        des_en = (row.get("Des_EN") or "").strip()
        des_zh = (row.get("Des_ZH") or "").strip()

        spot_id = slugify_id(name_en, name_jp, idx)
        if spot_id in used_ids:
            used_ids[spot_id] += 1
            spot_id = f"{spot_id}-{used_ids[spot_id]}"
        else:
            used_ids[spot_id] = 1

        image_urls = extract_urls(row.get("Image_link", ""))
        local_images: List[str] = []
        for img_url in image_urls:
            local_path = download_image_cached(img_url, cache)
            if local_path:
                local_images.append(local_path)

        source_urls = extract_urls(row.get("Source", ""))

        tags = parse_tags(row.get("Tags", ""))

        spot = {
            "id": spot_id,
            "event": tags[0],
            "tags": tags,
            "lat": lat,
            "lng": lng,
            "date": normalize_date(row.get("Date", "")),
            "image": local_images[0] if local_images else "",
            "images": local_images,
            "name": {
                "zh": name_zh or name_en or name_jp,
                "en": name_en or name_jp or name_zh,
                "ja": name_jp or name_en or name_zh,
            },
            "description": {
                "zh": des_zh or des_en or des_jp,
                "en": des_en or des_jp or des_zh,
                "ja": des_jp or des_en or des_zh,
            },
            "sourceLabel": dict(DEFAULT_SOURCE_LABEL),
            "sourceUrl": source_urls[0] if source_urls else "",
            "sourceUrls": source_urls,
        }
        spots.append(spot)

    save_cache(cache)

    output_data = load_base_config()
    output_data["spots"] = spots

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_JSON.open("w", encoding="utf-8") as f:
        json.dump(output_data, f, ensure_ascii=False, indent=2)

    print(f"Done! Wrote {len(spots)} spot(s) to {OUTPUT_JSON}")
    print(f"Images saved to: {IMAGE_DIR.resolve()}")

if __name__ == "__main__":
    main()
