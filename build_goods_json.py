import csv
import hashlib
import io
import json
import mimetypes
import os
import re
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

# ==============================================================================
# CONFIGURATION
# ==============================================================================
SPREADSHEET_ID = "1KUBjEnonmSb0qazWlnv12LCxXtwpSflFa2vsiSI19hg"
MAIN_SHEET_NAME = "Main"
TAGS_SHEET_NAME = "Tags_mappings"
TRANSLATIONS_SHEET_NAME = "Translations"

REPO_ROOT = Path(__file__).resolve().parent
OUTPUT_JSON_PATH = REPO_ROOT / "docs" / "data" / "goods.json"
IMAGES_DIR = REPO_ROOT / "docs" / "assets" / "goods_images"
WEB_IMAGE_PREFIX = "/assets/goods_images"

LOCAL_MAIN_CSV = REPO_ROOT / "Sora_Goods_Main.csv"
LOCAL_TAGS_CSV = REPO_ROOT / "Sora_Goods_Tags_mappings.csv"
LOCAL_TRANSLATIONS_CSV = REPO_ROOT / "Sora_Goods_Translations.csv"

MAX_WORKERS = 10
REQUEST_TIMEOUT = 20
BASE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8,zh-TW;q=0.7,zh;q=0.6",
    "Sec-Fetch-Dest": "image",
    "Sec-Fetch-Mode": "no-cors",
    "Sec-Fetch-Site": "cross-site",
}

TAG_TYPO_FALLBACKS = {
    "cards_postcardss_postcards": "cards_postcards",
    "fabric_posters": "posters",
}

SERIES_MOTHER_RULES = [
    (re.compile(r"^c(9[5-9]|10[0-9]|110)$", re.I), "comiket"),
    (re.compile(r"^([3-9]|10)th_anniversary$", re.I), "anniversary"),
    (re.compile(r"^birthday_20(19|2[0-6])$", re.I), "birthday"),
    (re.compile(r"^holo_fes_[1-8]$", re.I), "holo_fes"),
    (re.compile(r"^(live_|soraz_first_gravity|soraz_setsunateki)", re.I), "live"),
]

# ==============================================================================
# COLUMN B (イベント) TRANSLATIONS FOR ENGLISH & TRADITIONAL CHINESE
# ==============================================================================
EVENT_TRANSLATIONS: Dict[str, Tuple[str, str]] = {
    "100万人記念": ("1 Million Subscribers Celebration", "100萬訂閱紀念"),
    "1st LIVE『Dream!』": ("1st LIVE 'Dream!'", "1st LIVE『Dream!』"),
    "2nd LIVE『パラレルタイム』": ("2nd LIVE 'Parallel Time'", "2nd LIVE『Parallel Time』"),
    "9th Anniversary Party「Everyday of Light」": (
        "9th Anniversary Party 'Everyday of Light'",
        "9週年紀念派對「Everyday of Light」",
    ),
    "c97": ("C97", "C97"),
    "c99 set ready. hololive!": ("C99 set ready. hololive!", "C99 set ready. hololive!"),
    "c101": ("C101", "C101"),
    "c102 ホロライブ・サマー2023": ("C102 hololive Summer 2023", "C102 hololive Summer 2023"),
    "c103": ("C103", "C103"),
    "c104": ("C104", "C104"),
    "c105": ("C105", "C105"),
    "c108": ("C108", "C108"),
    "holo*27": ("holo*27", "holo*27"),
    "hololive 0th Generation x ANIPLUS Collab Café": (
        "hololive 0th Generation x ANIPLUS Collab Café",
        "hololive 0期生 × ANIPLUS 聯名咖啡廳",
    ),
    "hololive 1st fes.": ("hololive 1st fes.", "hololive 1st fes."),
    "hololive 1st fes. 『ノンストップ・ストーリー』.": (
        "hololive 1st fes. 'Nonstop Story'",
        "hololive 1st fes.『Nonstop Story』",
    ),
    "hololive 2nd fes.": ("hololive 2nd fes.", "hololive 2nd fes."),
    "hololive 2nd fes. Beyond the Stage": (
        "hololive 2nd fes. Beyond the Stage",
        "hololive 2nd fes. Beyond the Stage",
    ),
    "hololive 3rd fes.": ("hololive 3rd fes.", "hololive 3rd fes."),
    "hololive 4th fes.": ("hololive 4th fes.", "hololive 4th fes."),
    "hololive 4th fes. Our Bright Parade": (
        "hololive 4th fes. Our Bright Parade",
        "hololive 4th fes. Our Bright Parade",
    ),
    "hololive 5th fes Capture the Moment": (
        "hololive 5th fes. Capture the Moment",
        "hololive 5th fes. Capture the Moment",
    ),
    "hololive 6th fes. Color Rise Harmony": (
        "hololive 6th fes. Color Rise Harmony",
        "hololive 6th fes. Color Rise Harmony",
    ),
    "hololive 7th fes. Ridin' on Dreams": (
        "hololive 7th fes. Ridin' on Dreams",
        "hololive 7th fes. Ridin' on Dreams",
    ),
    "HOLOLIVE ALTERNATIVE": ("HOLOLIVE ALTERNATIVE", "HOLOLIVE ALTERNATIVE"),
    "hololive CITY'24": ("hololive CITY'24", "hololive CITY'24"),
    "hololive closet": ("hololive closet", "hololive closet"),
    "hololive ERROR": ("hololive ERROR", "hololive ERROR"),
    "hololive friends": ("hololive friends", "hololive friends"),
    "hololive friends with u": ("hololive friends with u", "hololive friends with u"),
    "hololive OFFICIAL CARD GAME": (
        "hololive OFFICIAL CARD GAME",
        "hololive OFFICIAL CARD GAME",
    ),
    "Hololive Produciton x Octopus Card": (
        "hololive production x Octopus Card",
        "hololive production × 八達通",
    ),
    "hololive Seasonal Days ウィンターランデブー": (
        "hololive Seasonal Days Winter Rendezvous",
        "hololive Seasonal Days 冬季邂逅",
    ),
    "hololive SUPER EXPO": ("hololive SUPER EXPO", "hololive SUPER EXPO"),
    "hololive SUPER EXPO 2022": ("hololive SUPER EXPO 2022", "hololive SUPER EXPO 2022"),
    "hololive SUPER EXPO 2023": ("hololive SUPER EXPO 2023", "hololive SUPER EXPO 2023"),
    "hololive SUPER EXPO 2024": ("hololive SUPER EXPO 2024", "hololive SUPER EXPO 2024"),
    "hololive SUPER EXPO 2025": ("hololive SUPER EXPO 2025", "hololive SUPER EXPO 2025"),
    "hololive SUPER EXPO 2026": ("hololive SUPER EXPO 2026", "hololive SUPER EXPO 2026"),
    "hololive×ANIPLUS": ("hololive × ANIPLUS", "hololive × ANIPLUS"),
    "hololive×ANIPLUS AGF2024": ("hololive × ANIPLUS AGF2024", "hololive × ANIPLUS AGF2024"),
    "hololive×アズールレーン": ("hololive × Azur Lane", "hololive × 碧藍航線"),
    "ホロライブ × アズールレーン": ("hololive × Azur Lane", "hololive × 碧藍航線"),
    "hololive × HoneyWorks（ホロハニ）": (
        "hololive × HoneyWorks (HoloHani)",
        "hololive × HoneyWorks（HoloHani）",
    ),
    "Hoshimatic Project": ("Hoshimatic Project", "Hoshimatic Project"),
    "Live Blu-ray『ときのそら 6th Anniversary Party「Keep Shinin'」』": (
        "Live Blu-ray 'Tokino Sora 6th Anniversary Party \"Keep Shinin'\"'",
        "Live Blu-ray『時乃空 6週年紀念派對「Keep Shinin'」』",
    ),
    "Live Blu-ray『ときのそら 8th Anniversary Party「Starry Bl∞min'」』": (
        "Live Blu-ray 'Tokino Sora 8th Anniversary Party \"Starry Bl∞min'\"'",
        "Live Blu-ray『時乃空 8週年紀念派對「Starry Bl∞min'」』",
    ),
    "New Year's Party 2026「Dreams in Motion」": (
        "New Year's Party 2026 'Dreams in Motion'",
        "2026新年派對「Dreams in Motion」",
    ),
    "SorAZ Major Debut Live「First Gravity」": (
        "SorAZ Major Debut Live 'First Gravity'",
        "SorAZ 主流出道演唱會「First Gravity」",
    ),
    "Theatrical Cover Live『Role:Play』": (
        "Theatrical Cover Live 'Role:Play'",
        "戲劇翻唱演唱會『Role:Play』",
    ),
    "TUBEOUT! Vol.1": ("TUBEOUT! Vol.1", "TUBEOUT! Vol.1"),
    "V-Carnival VOL.2": ("V-Carnival VOL.2", "V-Carnival VOL.2"),
    "「CHECK！」リリース": ("'CHECK!' Release", "「CHECK！」發行"),
    "「私たちだってVRライブを盛り上げたい！」バーチャル音楽フェス": (
        "'Watashitachi Datte VR Live o Moriagetai!' Virtual Music Fes",
        "「我們也想炒熱VR演唱會！」虛擬音樂祭",
    ),
    "ときのそらFC": ("Tokino Sora Fan Club", "時乃空FC"),
    "ときのそらくじ": ("Tokino Sora Kuji", "時乃空抽獎"),
    "ねんどろいど ホロライブプロダクション": (
        "Nendoroid hololive production",
        "黏土人 hololive production",
    ),
    "みずほ銀行コラボ": ("Mizuho Bank Collab", "瑞穗銀行聯名"),
    "イタジャガ ホロライブ vol.1": ("Itajaga hololive vol.1", "Itajaga hololive vol.1"),
    "ツクモネットショップ×ホロライブ コラボキャンペーン Vol.2": (
        "TSUKUMO Net Shop × hololive Collab Campaign Vol.2",
        "TSUKUMO網路商店 × hololive 聯名活動 Vol.2",
    ),
    "ブシロード": ("Bushiroad", "武士道"),
    "ホロナツパラダイス": ("Holo Natsu Paradise", "Holo夏樂園"),
    "ホロライブ × PACIFIC RACING TEAM": (
        "hololive × PACIFIC RACING TEAM",
        "hololive × PACIFIC RACING TEAM",
    ),
    "ホロライブ × アトレ秋葉原": ("hololive × Atre Akihabara", "hololive × Atre秋葉原"),
    "ホロライブプロダクション×アトレ秋葉原「ホロライブ夏祭り」": (
        "hololive production × Atre Akihabara 'hololive Summer Festival'",
        "hololive production × Atre秋葉原「hololive夏祭」",
    ),
    "ホロライブポップアップストア 春のそら祭り": (
        "hololive Pop-Up Store Spring Sora Festival",
        "hololive快閃店 春之空祭",
    ),
    "ホロライブ・サマー2019": ("hololive Summer 2019", "hololive Summer 2019"),
    "ホロライブ ねんどろいどぷらす": ("hololive Nendoroid Plus", "hololive 黏土人Plus"),
    "ホロライブ×ダーツライブ": ("hololive × DARTSLIVE", "hololive × DARTSLIVE"),
    "ホロライブ×ツクモ": ("hololive × TSUKUMO", "hololive × TSUKUMO"),
    "ホロライブ×ツクモ 第二弾": ("hololive × TSUKUMO Wave 2", "hololive × TSUKUMO 第二彈"),
    "ホロライブ×ドン・キホーテ": ("hololive × Don Quijote", "hololive × 唐吉訶德"),
    "ホロライブ×ファミマ": ("hololive × FamilyMart", "hololive × 全家"),
    "ホロライブ×ローソン": ("hololive × LAWSON", "hololive × LAWSON"),
    "ホロライブご当地": ("hololive Local Series", "hololive 各地限定系列"),
    "ホロライブバレンタインボイス2021": (
        "hololive Valentine Voice 2021",
        "hololive 2021情人節音聲",
    ),
    "ホロライブ事務所グッズ": ("hololive Production Goods", "hololive 事務所週邊"),
    "ホロ活": ("Holo-Katsu", "Holo活"),
    "ホロ花火": ("Holo Hanabi", "Holo花火"),
    "ボイス": ("Voice Track", "音聲"),
    "リリース「Beyond」": ("'Beyond' Release", "「Beyond」發行"),
    "リリース「CHECK！」": ("'CHECK!' Release", "「CHECK！」發行"),
    "リリース「Dreaming!」": ("'Dreaming!' Release", "「Dreaming!」發行"),
    "リリース「Futurity Step」": ("'Futurity Step' Release", "「Futurity Step」發行"),
    "リリース「My Loving」": ("'My Loving' Release", "「My Loving」發行"),
    "リリース「ON STAGE!」": ("'ON STAGE!' Release", "「ON STAGE!」發行"),
    "リリース「Pulse」": ("'Pulse' Release", "「Pulse」發行"),
    "リリース「Re:Play」": ("'Re:Play' Release", "「Re:Play」發行"),
    "リリース「Sign」": ("'Sign' Release", "「Sign」發行"),
    "リリース「STAR STAR☆T」": ("'STAR STAR☆T' Release", "「STAR STAR☆T」發行"),
    "リリース「おかえりなさい」": ("'Okaerinasai' Release", "「おかえりなさい」發行"),
    "リリース「青空のシンフォニー」": (
        "'Aozora no Symphony' Release",
        "「青空交響曲」發行",
    ),
    "一番くじ ホロライブ": ("Ichiban Kuji hololive", "一番賞 hololive"),
    "一番くじ ホロライブ vol.2": ("Ichiban Kuji hololive vol.2", "一番賞 hololive vol.2"),
    "一番くじ ホロライブ ちょこのっこコレクション 2026ver.": (
        "Ichiban Kuji hololive Chokonokko Collection 2026ver.",
        "一番賞 hololive Chokonokko Collection 2026ver.",
    ),
    "一番くじ ホロライブ アートアクリルコレクション": (
        "Ichiban Kuji hololive Art Acrylic Collection",
        "一番賞 hololive Art Acrylic Collection",
    ),
    "四月一日さん家シリーズ": ("Watanuki-san Chi Series", "四月一日三姐妹之家庭故事系列"),
    "四月一日さん家の ON STAGE": (
        "Watanuki-san Chi no ON STAGE",
        "四月一日三姐妹之家庭故事 ON STAGE",
    ),
    "四月一日さん家の × プリンセスカフェ池袋新館": (
        "Watanuki-san Chi no × Princess Cafe Ikebukuro Shinkan",
        "四月一日三姐妹之家庭故事 × Princess Cafe池袋新館",
    ),
    "四月一日さん家の × TSUTAYA": (
        "Watanuki-san Chi no × TSUTAYA",
        "四月一日三姐妹之家庭故事 × TSUTAYA",
    ),
    "四月一日さん家の × 秋葉原ヤムヤムモンキー": (
        "Watanuki-san Chi no × Akihabara Yum Yum Monkey",
        "四月一日三姐妹之家庭故事 × 秋葉原Yum Yum Monkey",
    ),
    "常駐シリーズ": ("Regular Series", "常駐系列"),
    "極楽湯・RAKU SPAコラボ第5弾『フロライフ』": (
        "Gokurakuyu / RAKU SPA Collab Vol.5 'Furo Life'",
        "極樂湯・RAKU SPA聯名第5彈『Furo Life』",
    ),
    "活動5周年記念": ("5th Anniversary Celebration", "5週年紀念"),
    "活動6周年記念": ("6th Anniversary Celebration", "6週年紀念"),
    "活動7周年記念": ("7th Anniversary Celebration", "7週年紀念"),
    "活動8周年記念": ("8th Anniversary Celebration", "8週年紀念"),
    "活動9周年記念": ("9th Anniversary Celebration", "9週年紀念"),
    "活動四周年記念": ("4th Anniversary Celebration", "4週年紀念"),
    "誕生日記念2021": ("Birthday Celebration 2021", "2021生日紀念"),
    "誕生日記念2022": ("Birthday Celebration 2022", "2022生日紀念"),
    "誕生日記念2023": ("Birthday Celebration 2023", "2023生日紀念"),
    "誕生日記念2024": ("Birthday Celebration 2024", "2024生日紀念"),
    "誕生日記念2025": ("Birthday Celebration 2025", "2025生日紀念"),
    "誕生日記念2026": ("Birthday Celebration 2026", "2026生日紀念"),
    "誕生日記念シングル「Happy Meowthday!!」": (
        "Birthday Celebration Single 'Happy Meowthday!!'",
        "生日紀念單曲「Happy Meowthday!!」",
    ),
    "誕生祭2019": ("Birthday Festival 2019", "2019誕生祭"),
}


# ==============================================================================
# TRANSLATIONS SHEET GLOSSARY & CONCATENATION HELPERS
# ==============================================================================
def build_translation_glossary(
    translation_rows: List[Dict[str, str]],
) -> List[Tuple[str, str, str]]:
    entries: List[Tuple[str, str, str]] = []
    seen = set()
    for row in translation_rows:
        ja = row.get("Japanese", "").strip()
        en = row.get("English", "").strip()
        zh = row.get("Chinese", "").strip()
        if ja and ja not in seen:
            seen.add(ja)
            entries.append((ja, en or ja, zh or ja))
    entries.sort(key=lambda item: len(item[0]), reverse=True)
    return entries


def _is_ascii_word_char(ch: str) -> bool:
    return bool(re.match(r"[A-Za-z0-9]", ch))


def _needs_space(prev_str: str, next_str: str) -> bool:
    if not prev_str or not next_str:
        return False
    if prev_str[-1].isspace() or next_str[0].isspace():
        return False
    return _is_ascii_word_char(prev_str[-1]) and _is_ascii_word_char(next_str[0])


def apply_glossary_translation(
    raw_ja: str,
    glossary: List[Tuple[str, str, str]],
) -> Tuple[str, str]:
    text = raw_ja.strip()
    if not text:
        return ("", "")

    for ja, en, zh in glossary:
        if text == ja:
            return (en, zh)

    def _replace_lang(src: str, lang_idx: int) -> str:
        spans: List[Tuple[int, int, str]] = []
        occupied = [False] * len(src)
        for ja, en, zh in glossary:
            replacement = en if lang_idx == 1 else zh
            start = 0
            while True:
                idx = src.find(ja, start)
                if idx == -1:
                    break
                end = idx + len(ja)
                if not any(occupied[idx:end]):
                    for i in range(idx, end):
                        occupied[i] = True
                    spans.append((idx, end, replacement))
                start = end

        spans.sort(key=lambda s: s[0])
        tokens: List[str] = []
        cursor = 0
        for s_idx, e_idx, rep in spans:
            if cursor < s_idx:
                tokens.append(src[cursor:s_idx])
            tokens.append(rep)
            cursor = e_idx
        if cursor < len(src):
            tokens.append(src[cursor:])

        joined = ""
        for tok in tokens:
            if _needs_space(joined, tok):
                joined += " " + tok
            else:
                joined += tok
        return re.sub(r"\s+", " ", joined).strip()

    return (_replace_lang(text, 1), _replace_lang(text, 2))


def is_promotional_note_event(raw_event: str) -> bool:
    ev = " ".join(raw_event.strip().split())
    return len(ev) > 65 or ev.startswith("期間中、")


def translate_event(
    raw_event: str,
    glossary: Optional[List[Tuple[str, str, str]]] = None,
) -> Tuple[str, str, str]:
    ev = " ".join(raw_event.strip().split())
    if not ev or ev.upper() == "N/A" or is_promotional_note_event(ev):
        return ("", "", "")

    if glossary:
        for ja, en, zh in glossary:
            if ev == ja:
                return (ev, en, zh)

    if ev in EVENT_TRANSLATIONS:
        en_val, zh_val = EVENT_TRANSLATIONS[ev]
        return (ev, en_val, zh_val)

    m_bday = re.fullmatch(r"誕生日記念(\d{4})", ev)
    if m_bday:
        yr = m_bday.group(1)
        return (ev, f"Birthday Celebration {yr}", f"{yr}生日紀念")

    m_anniv = re.fullmatch(r"活動(\d+)周年記念", ev)
    if m_anniv:
        num = m_anniv.group(1)
        return (ev, f"{num}th Anniversary Celebration", f"{num}週年紀念")

    m_rel = re.fullmatch(r"リリース[「『](.+)[」』]", ev)
    if m_rel:
        title = m_rel.group(1)
        return (ev, f"'{title}' Release", f"「{title}」發行")

    if glossary:
        fb_en, fb_zh = apply_glossary_translation(ev, glossary)
        return (ev, fb_en or ev, fb_zh or ev)

    return (ev, ev, ev)


def concat_event_and_name(event_prefix: str, item_name: str) -> str:
    ev = event_prefix.strip()
    nm = item_name.strip()
    if not ev:
        return nm
    if not nm:
        return ev
    if nm.lower().startswith(ev.lower()):
        return nm
    return f"{ev} {nm}"


# ==============================================================================
# GOOGLE SHEET FETCHING
# ==============================================================================
def fetch_sheet_rows(
    sheet_name: str,
    fallback_csv: Optional[Path] = None,
    optional: bool = False,
) -> List[Dict[str, str]]:
    encoded_sheet = urllib.parse.quote(sheet_name)
    url = (
        f"https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}"
        f"/gviz/tq?tqx=out:csv&sheet={encoded_sheet}"
    )
    try:
        resp = requests.get(url, headers=BASE_HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
        resp.encoding = "utf-8"
        reader = csv.DictReader(io.StringIO(resp.text))
        rows = [{k.strip(): (v or "").strip() for k, v in row.items() if k is not None} for row in reader]
        print(f"[OK] Fetched {len(rows)} rows from Google Sheet '{sheet_name}'")
        return rows
    except Exception as exc:
        if fallback_csv and fallback_csv.exists():
            print(f"[WARN] Could not fetch '{sheet_name}' online ({exc}); falling back to {fallback_csv}")
            with fallback_csv.open("r", encoding="utf-8-sig", newline="") as f:
                reader = csv.DictReader(f)
                return [{k.strip(): (v or "").strip() for k, v in row.items() if k is not None} for row in reader]
        if optional:
            print(f"[WARN] Optional sheet '{sheet_name}' unavailable ({exc}); continuing without it.")
            return []
        raise


# ==============================================================================
# TAG MAPPING & MOTHER TAG RESOLUTION
# ==============================================================================
def build_tag_lookup(mapping_rows: List[Dict[str, str]]) -> Dict[str, Tuple[str, str]]:
    lookup: Dict[str, Tuple[str, str]] = {}
    for row in mapping_rows:
        src = row.get("google_sheet_tag", "").strip()
        dst = row.get("json_tag", "").strip()
        mother = row.get("mother_tag", "").strip()
        if src:
            lookup[src.lower()] = (dst or src, mother)
    return lookup


def resolve_tags(raw_tag_cell: str, lookup: Dict[str, Tuple[str, str]], unmapped_log: set) -> List[str]:
    if not raw_tag_cell:
        return []

    ordered_tags: List[str] = []
    seen = set()

    def add_tag(tag: str):
        t = tag.strip()
        if not t or t in seen:
            return
        seen.add(t)
        ordered_tags.append(t)

    def expand_tag(raw_t: str, visited: Optional[set] = None):
        if visited is None:
            visited = set()
        key = raw_t.strip().lower()
        if not key or key in visited:
            return
        visited.add(key)

        if key in TAG_TYPO_FALLBACKS:
            key = TAG_TYPO_FALLBACKS[key].lower()

        if key in lookup:
            mapped_tag, mother_tag = lookup[key]
            if mother_tag:
                expand_tag(mother_tag, visited)
            add_tag(mapped_tag)
            for pattern, inferred_mother in SERIES_MOTHER_RULES:
                if pattern.match(mapped_tag):
                    add_tag(inferred_mother)
        else:
            unmapped_log.add(raw_t.strip())
            add_tag(raw_t.strip())
            for pattern, inferred_mother in SERIES_MOTHER_RULES:
                if pattern.match(raw_t.strip()):
                    add_tag(inferred_mother)

    for token in raw_tag_cell.split(","):
        token = token.strip()
        if token and token.upper() != "N/A":
            expand_tag(token)

    return ordered_tags


# ==============================================================================
# IMAGE DOWNLOADING (WITH 403/429 RESILIENCE & REMOTE URL FALLBACK)
# ==============================================================================
WAYBACK_PREFIX_RE = re.compile(r"^https?://web\.archive\.org/web/\d+(?:[a-z_]+)?/(https?://.+)$", re.I)


def detect_extension(url: str, content_type: str, data: bytes) -> str:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"GIF87a") or data.startswith(b"GIF89a"):
        return ".gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"

    ctype = (content_type or "").split(";")[0].strip().lower()
    ctype_map = {
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "image/avif": ".avif",
    }
    if ctype in ctype_map:
        return ctype_map[ctype]

    path = urllib.parse.urlparse(url).path
    ext = os.path.splitext(path)[1].lower()
    if ext in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}:
        return ".jpg" if ext == ".jpeg" else ext

    guessed = mimetypes.guess_extension(ctype)
    return guessed if guessed else ".jpg"


def make_stable_stem(index_1based: int, release_date: str, url: str) -> str:
    date_part = re.sub(r"[^0-9]", "", release_date)[:8] or "00000000"
    url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()[:10]
    return f"{date_part}_{index_1based:04d}_{url_hash}"


def _build_candidate_urls_and_headers(url: str) -> List[Tuple[str, Dict[str, str]]]:
    parsed = urllib.parse.urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}/"
    hdrs = dict(BASE_HEADERS, Referer=origin)

    candidates: List[Tuple[str, Dict[str, str]]] = [(url, hdrs)]

    m_wb = WAYBACK_PREFIX_RE.match(url)
    if m_wb:
        orig_target = m_wb.group(1)
        t_parsed = urllib.parse.urlparse(orig_target)
        t_hdrs = dict(BASE_HEADERS, Referer=f"{t_parsed.scheme}://{t_parsed.netloc}/")
        candidates.append((orig_target, t_hdrs))

    return candidates


def local_web_path_exists(web_path: str) -> bool:
    if not web_path or not web_path.startswith(WEB_IMAGE_PREFIX + "/"):
        return False
    rel_name = web_path[len(WEB_IMAGE_PREFIX) + 1 :]
    disk_path = IMAGES_DIR / rel_name
    return disk_path.is_file() and disk_path.stat().st_size > 0


def download_single_image(url: str, stem: str, dest_dir: Path) -> Tuple[Optional[str], bool]:
    for existing in dest_dir.glob(f"{stem}.*"):
        if existing.is_file() and existing.stat().st_size > 0:
            return (f"{WEB_IMAGE_PREFIX}/{existing.name}", False)

    blocked_403_429 = False

    for cand_url, cand_hdrs in _build_candidate_urls_and_headers(url):
        max_attempts = 3 if "web.archive.org" in cand_url else 2
        for attempt in range(max_attempts):
            try:
                resp = requests.get(cand_url, headers=cand_hdrs, timeout=REQUEST_TIMEOUT)
                if resp.status_code in (403, 429):
                    blocked_403_429 = True
                    if resp.status_code == 429 and attempt < max_attempts - 1:
                        time.sleep(1.5 * (attempt + 1))
                        continue
                    break

                resp.raise_for_status()
                data = resp.content
                ctype = resp.headers.get("Content-Type", "")
                if not data or "text/html" in ctype.lower():
                    break

                ext = detect_extension(cand_url, ctype, data)
                filename = f"{stem}{ext}"
                (dest_dir / filename).write_bytes(data)
                return (f"{WEB_IMAGE_PREFIX}/{filename}", False)
            except requests.HTTPError as exc:
                status = exc.response.status_code if exc.response is not None else None
                if status in (403, 429):
                    blocked_403_429 = True
                break
            except Exception:
                break

    return (None, blocked_403_429)


def format_release_date(raw_date: str) -> str:
    d = raw_date.strip()
    if not d or d.upper() == "N/A":
        return ""
    return d.replace("-", "/")


def format_msrp(raw_price: str) -> str:
    if raw_price is None:
        return ""
    return raw_price.strip()


def parse_links(raw_links: str) -> List[Dict[str, object]]:
    if not raw_links or raw_links.strip().upper() == "N/A":
        return []

    urls = [u.strip() for u in re.split(r"[\r\n\s]+", raw_links.strip()) if u.strip().startswith("http")]
    total = len(urls)
    result = []
    for idx, url in enumerate(urls, start=1):
        suffix = f" {idx}" if total > 1 else ""
        result.append({
            "label": {
                "en": f"Official Link{suffix}",
                "ja": f"公式リンク{suffix}",
                "zh": f"官方連結{suffix}",
            },
            "url": url,
        })
    return result


# ==============================================================================
# INCREMENTAL JSON MATCHING & UNCHANGED ITEM CHECK
# ==============================================================================
def load_existing_goods(json_path: Path) -> List[Dict[str, Any]]:
    if not json_path.exists():
        return []
    try:
        with json_path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception as exc:
        print(f"[WARN] Could not read existing {json_path} ({exc}); building fresh list.")
        return []


def build_existing_index(existing_items: List[Dict[str, Any]]) -> Dict[Tuple[str, str], List[Dict[str, Any]]]:
    idx: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
    for item in existing_items:
        name_ja = str((item.get("name") or {}).get("ja", "")).strip()
        rel_date = str(item.get("releaseDate", "")).strip()
        idx.setdefault((name_ja, rel_date), []).append(item)
    return idx


def pop_matching_existing(
    existing_index: Dict[Tuple[str, str], List[Dict[str, Any]]],
    full_ja: str,
    release_date: str,
) -> Optional[Dict[str, Any]]:
    bucket = existing_index.get((full_ja.strip(), release_date.strip()))
    if bucket:
        return bucket.pop(0)
    return None


def is_item_unchanged(
    existing_item: Dict[str, Any],
    candidate_item: Dict[str, Any],
    source_img_url: str,
) -> bool:
    """
    Returns True when all metadata/links/tags/name/releaseDate match existing_item
    and the source image link has not changed.
    """
    core_keys = ("releaseDate", "msrp", "description", "links", "tags", "name")
    for k in core_keys:
        if existing_item.get(k) != candidate_item.get(k):
            return False

    existing_pic = str(existing_item.get("pictureUrl", "")).strip()
    src_url = source_img_url.strip()

    if existing_pic.startswith("http"):
        # Still on a remote link: unchanged iff it keeps the same original link
        return existing_pic == src_url
    elif local_web_path_exists(existing_pic):
        # Already downloaded locally: unchanged if source URL matches (or was blank)
        return True
    else:
        # Local file missing/empty: treat as needing re-check/re-download
        return False


def main():
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)

    main_rows = fetch_sheet_rows(MAIN_SHEET_NAME, LOCAL_MAIN_CSV)
    tags_rows = fetch_sheet_rows(TAGS_SHEET_NAME, LOCAL_TAGS_CSV)
    translation_rows = fetch_sheet_rows(
        TRANSLATIONS_SHEET_NAME, LOCAL_TRANSLATIONS_CSV, optional=True
    )

    valid_rows = [r for r in main_rows if r.get("Name (Original Japanese)", "").strip()]
    print(f"[INFO] Processing {len(valid_rows)} valid merchandise rows...")

    existing_items = load_existing_goods(OUTPUT_JSON_PATH)
    existing_index = build_existing_index(existing_items)

    tag_lookup = build_tag_lookup(tags_rows)
    translation_glossary = build_translation_glossary(translation_rows)
    unmapped_tags = set()

    # Plan each row first so we only download when necessary:
    # - Unchanged + valid local pictureUrl -> keep existing JSON entry verbatim, no download
    # - Unchanged + still remote pictureUrl -> retry download; if downloaded fine, only update pictureUrl
    # - Changed / new -> download (if needed) and build JSON entry
    planned_entries: List[Dict[str, Any]] = []
    download_tasks: Dict[str, str] = {}  # url -> stem

    skipped_unchanged_local = 0
    retry_unchanged_remote = 0
    changed_or_new_count = 0

    for idx, row in enumerate(valid_rows, start=1):
        raw_event = row.get("イベント", "").strip()
        ev_ja, ev_en, ev_zh = translate_event(raw_event, translation_glossary)

        raw_ja = row.get("Name (Original Japanese)", "").strip()
        raw_en = row.get("Name (English)", "").strip()
        raw_zh = row.get("Name (Traditional Chinese)", "").strip()

        if not raw_en or not raw_zh:
            fb_en, fb_zh = apply_glossary_translation(raw_ja, translation_glossary)
            raw_en = raw_en or fb_en or raw_ja
            raw_zh = raw_zh or fb_zh or raw_ja

        full_ja = concat_event_and_name(ev_ja, raw_ja)
        full_en = concat_event_and_name(ev_en, raw_en)
        full_zh = concat_event_and_name(ev_zh, raw_zh)

        desc_ja = row.get("Other description", "").strip()
        if not desc_ja and is_promotional_note_event(raw_event):
            desc_ja = " ".join(raw_event.split())
        desc_zh = row.get("Description (Traditional Chinese)", "").strip()
        desc_en = row.get("Description (English)", "").strip()

        if desc_ja and (not desc_en or not desc_zh):
            fb_desc_en, fb_desc_zh = apply_glossary_translation(desc_ja, translation_glossary)
            desc_en = desc_en or fb_desc_en
            desc_zh = desc_zh or fb_desc_zh

        rel_date = format_release_date(row.get("発売日", ""))
        msrp = format_msrp(row.get("Price (MSRP)", ""))
        links = parse_links(row.get("リンク", ""))
        tags = resolve_tags(row.get("Tag", ""), tag_lookup, unmapped_tags)
        img_url = row.get("Image Link", "").strip()

        candidate_item: Dict[str, Any] = {
            "releaseDate": rel_date,
            "msrp": msrp,
            "description": {
                "en": desc_en,
                "ja": desc_ja,
                "zh": desc_zh,
            },
            "links": links,
            "pictureUrl": img_url if img_url.startswith("http") else "",
            "tags": tags,
            "name": {
                "en": full_en,
                "ja": full_ja,
                "zh": full_zh,
            },
        }

        existing_match = pop_matching_existing(existing_index, full_ja, rel_date)
        if existing_match and is_item_unchanged(existing_match, candidate_item, img_url):
            existing_pic = str(existing_match.get("pictureUrl", "")).strip()
            if local_web_path_exists(existing_pic):
                skipped_unchanged_local += 1
                planned_entries.append({
                    "mode": "keep_verbatim",
                    "existing": existing_match,
                })
            elif existing_pic.startswith("http"):
                retry_unchanged_remote += 1
                if existing_pic not in download_tasks:
                    download_tasks[existing_pic] = make_stable_stem(idx, rel_date, existing_pic)
                planned_entries.append({
                    "mode": "retry_remote_keep_entry",
                    "existing": existing_match,
                    "img_url": existing_pic,
                })
            else:
                skipped_unchanged_local += 1
                planned_entries.append({
                    "mode": "keep_verbatim",
                    "existing": existing_match,
                })
        else:
            changed_or_new_count += 1
            if img_url.startswith("http") and img_url not in download_tasks:
                download_tasks[img_url] = make_stable_stem(idx, rel_date, img_url)
            planned_entries.append({
                "mode": "build_new_or_updated",
                "candidate": candidate_item,
                "img_url": img_url,
            })

    print(
        f"[PLAN] Unchanged & cached locally: {skipped_unchanged_local} | "
        f"Unchanged remote retry: {retry_unchanged_remote} | "
        f"Changed/new items: {changed_or_new_count} | "
        f"Unique URLs to fetch/check: {len(download_tasks)}"
    )

    url_to_local_web_path: Dict[str, str] = {}
    kept_remote_urls: List[str] = []
    other_failed_urls: List[str] = []

    if download_tasks:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
            future_map = {
                pool.submit(download_single_image, url, stem, IMAGES_DIR): url
                for url, stem in download_tasks.items()
            }
            for future in as_completed(future_map):
                url = future_map[future]
                local_path, was_blocked_403_429 = future.result()
                if local_path:
                    url_to_local_web_path[url] = local_path
                elif was_blocked_403_429:
                    kept_remote_urls.append(url)
                    print(f"[SKIP-REMOTE] Keeping original remote URL for 403/429 host: {url}")
                else:
                    other_failed_urls.append(url)
                    print(f"[WARN] Download failed (keeping original remote URL): {url}")

        print(
            f"[OK] Image check complete: {len(url_to_local_web_path)}/{len(download_tasks)} local | "
            f"Kept remote (403/429): {len(kept_remote_urls)} | Other failures: {len(other_failed_urls)}"
        )

    goods_list: List[Dict[str, Any]] = []
    retried_succeeded = 0

    for entry in planned_entries:
        mode = entry["mode"]
        if mode == "keep_verbatim":
            # Do nothing to the JSON entry
            goods_list.append(entry["existing"])
        elif mode == "retry_remote_keep_entry":
            existing_obj = entry["existing"]
            orig_url = entry["img_url"]
            downloaded_local = url_to_local_web_path.get(orig_url)
            if downloaded_local:
                # Picture downloaded fine: only update pictureUrl, leave rest of JSON entry untouched
                existing_obj["pictureUrl"] = downloaded_local
                retried_succeeded += 1
            # If still not downloaded, keep original remote link and leave entry untouched
            goods_list.append(existing_obj)
        else:
            item = entry["candidate"]
            img_url = entry["img_url"]
            item["pictureUrl"] = url_to_local_web_path.get(
                img_url, img_url if img_url.startswith("http") else ""
            )
            goods_list.append(item)

    with OUTPUT_JSON_PATH.open("w", encoding="utf-8") as f:
        json.dump(goods_list, f, ensure_ascii=False, indent=2)

    print(
        f"[DONE] Wrote {len(goods_list)} items to {OUTPUT_JSON_PATH} "
        f"(retried remote images newly downloaded: {retried_succeeded})"
    )
    if unmapped_tags:
        print(f"[NOTE] Unmapped tags passed through as-is: {sorted(unmapped_tags)}")


if __name__ == "__main__":
    main()