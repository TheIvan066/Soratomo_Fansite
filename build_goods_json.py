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

import requests

SPREADSHEET_ID = "1KUBjEnonmSb0qazWlnv12LCxXtwpSflFa2vsiSI19hg"
MAIN_SHEET = "Main"
TAGS_SHEET = "Tags_mappings"
TRANS_SHEET = "Translations"

ROOT = Path(__file__).resolve().parent
OUT_JSON = ROOT / "docs" / "data" / "goods.json"
IMG_DIR = ROOT / "docs" / "assets" / "goods_images"
WEB_PREFIX = "/assets/goods_images"

LOCAL_MAIN = ROOT / "Sora_Goods_Main.csv"
LOCAL_TAGS = ROOT / "Sora_Goods_Tags_mappings.csv"
LOCAL_TRANS = ROOT / "Sora_Goods_Translations.csv"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8,zh-TW;q=0.7,zh;q=0.6",
}

TAG_FIX = {"cards_postcardss_postcards": "cards_postcards", "fabric_posters": "posters"}
MOTHER_RULES = [
    (re.compile(r"^c(9[5-9]|10[0-9]|110)$", re.I), "comiket"),
    (re.compile(r"^([3-9]|10)th_anniversary$", re.I), "anniversary"),
    (re.compile(r"^birthday_20(19|2[0-6])$", re.I), "birthday"),
    (re.compile(r"^holo_fes_[1-8]$", re.I), "holo_fes"),
    (re.compile(r"^(live_|soraz_first_gravity|soraz_setsunateki)", re.I), "live"),
]
WAYBACK_RE = re.compile(r"^https?://web\.archive\.org/web/\d+(?:[a-z_]+)?/(https?://.+)$", re.I)

EXTRA_GLOSSARY = [
    ("マイクロファイバータオル", "Microfiber Towel", "超細纖維毛巾"),
    ("ミニアクリルボード", "Mini Acrylic Board", "迷你亞克力板"),
    ("キャラファイングラフ", "Chara-Fine Graph", "角色精緻複製畫（Chara-Fine Graph）"),
    ("オリジナルリュック", "Original Backpack", "原創背包"),
    ("トラックジャケット", "Track Jacket", "運動外套"),
    ("マスキングテープ", "Masking Tape", "紙膠帶"),
    ("フェイスタオル", "Face Towel", "洗臉毛巾"),
    ("バングルライト", "Bangle Light", "手環燈"),
    ("滑り止めシート", "Non-Slip Mat", "防滑墊"),
    ("ブランケット", "Blanket", "毛毯"),
    ("レターセット", "Letter Set", "信紙套裝"),
    ("ショッパー", "Shopper Bag", "購物袋"),
    ("昼公演", "Daytime Performance", "日場公演"),
    ("夜公演", "Evening Performance", "夜場公演"),
]

EVENTS = {
    "100万人記念": ("1 Million Subscribers Celebration", "100萬訂閱紀念"),
    "1st LIVE『Dream!』": ("1st LIVE 'Dream!'", "1st LIVE『Dream!』"),
    "2nd LIVE『パラレルタイム』": ("2nd LIVE 'Parallel Time'", "2nd LIVE『Parallel Time』"),
    "8th Anniversary Party「Starry Bl∞min'」": ("8th Anniversary Party 'Starry Bl∞min''", "8週年紀念派對「Starry Bl∞min'」"),
    "9th Anniversary Party「Everyday of Light」": ("9th Anniversary Party 'Everyday of Light'", "9週年紀念派對「Everyday of Light」"),
    "c97": ("C97", "C97"),
    "c99 set ready. hololive!": ("C99 set ready. hololive!", "C99 set ready. hololive!"),
    "c101": ("C101", "C101"),
    "c102 ホロライブ・サマー2023": ("C102 hololive Summer 2023", "C102 hololive Summer 2023"),
    "c103": ("C103", "C103"),
    "c104": ("C104", "C104"),
    "c105": ("C105", "C105"),
    "c108": ("C108", "C108"),
    "holo*27": ("holo*27", "holo*27"),
    "hololive 0th Generation x ANIPLUS Collab Café": ("hololive 0th Generation x ANIPLUS Collab Café", "hololive 0期生 × ANIPLUS 聯名咖啡廳"),
    "hololive 1st fes.": ("hololive 1st fes.", "hololive 1st fes."),
    "hololive 1st fes. 『ノンストップ・ストーリー』.": ("hololive 1st fes. 'Nonstop Story'", "hololive 1st fes.『Nonstop Story』"),
    "hololive 2nd fes.": ("hololive 2nd fes.", "hololive 2nd fes."),
    "hololive 2nd fes. Beyond the Stage": ("hololive 2nd fes. Beyond the Stage", "hololive 2nd fes. Beyond the Stage"),
    "hololive 3rd fes.": ("hololive 3rd fes.", "hololive 3rd fes."),
    "hololive 4th fes.": ("hololive 4th fes.", "hololive 4th fes."),
    "hololive 4th fes. Our Bright Parade": ("hololive 4th fes. Our Bright Parade", "hololive 4th fes. Our Bright Parade"),
    "hololive 5th fes Capture the Moment": ("hololive 5th fes. Capture the Moment", "hololive 5th fes. Capture the Moment"),
    "hololive 6th fes. Color Rise Harmony": ("hololive 6th fes. Color Rise Harmony", "hololive 6th fes. Color Rise Harmony"),
    "hololive 7th fes. Ridin' on Dreams": ("hololive 7th fes. Ridin' on Dreams", "hololive 7th fes. Ridin' on Dreams"),
    "HOLOLIVE ALTERNATIVE": ("HOLOLIVE ALTERNATIVE", "HOLOLIVE ALTERNATIVE"),
    "hololive CITY'24": ("hololive CITY'24", "hololive CITY'24"),
    "hololive closet": ("hololive closet", "hololive closet"),
    "hololive ERROR": ("hololive ERROR", "hololive ERROR"),
    "hololive friends": ("hololive friends", "hololive friends"),
    "hololive friends with u": ("hololive friends with u", "hololive friends with u"),
    "hololive Meet 5周年記念": ("hololive Meet 5th Anniversary", "hololive Meet 5週年紀念"),
    "hololive OFFICIAL CARD GAME": ("hololive OFFICIAL CARD GAME", "hololive OFFICIAL CARD GAME"),
    "Hololive Produciton x Octopus Card": ("hololive production x Octopus Card", "hololive production × 八達通"),
    "hololive Seasonal Days ウィンターランデブー": ("hololive Seasonal Days Winter Rendezvous", "hololive Seasonal Days 冬季邂逅"),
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
    "hololive × HoneyWorks（ホロハニ）": ("hololive × HoneyWorks (HoloHani)", "hololive × HoneyWorks（HoloHani）"),
    "Hoshimatic Project": ("Hoshimatic Project", "Hoshimatic Project"),
    "Live Blu-ray『ときのそら 6th Anniversary Party「Keep Shinin'」』": ("Live Blu-ray 'Tokino Sora 6th Anniversary Party \"Keep Shinin'\"'", "Live Blu-ray『時乃空 6週年紀念派對「Keep Shinin'」』"),
    "Live Blu-ray『ときのそら 8th Anniversary Party「Starry Bl∞min'」』": ("Live Blu-ray 'Tokino Sora 8th Anniversary Party \"Starry Bl∞min'\"'", "Live Blu-ray『時乃空 8週年紀念派對「Starry Bl∞min'」』"),
    "New Year's Party 2026「Dreams in Motion」": ("New Year's Party 2026 'Dreams in Motion'", "2026新年派對「Dreams in Motion」"),
    "SorAZ Major Debut Live「First Gravity」": ("SorAZ Major Debut Live 'First Gravity'", "SorAZ 主流出道演唱會「First Gravity」"),
    "Theatrical Cover Live『Role:Play』": ("Theatrical Cover Live 'Role:Play'", "戲劇翻唱演唱會『Role:Play』"),
    "TUBEOUT! Vol.1": ("TUBEOUT! Vol.1", "TUBEOUT! Vol.1"),
    "V-Carnival VOL.2": ("V-Carnival VOL.2", "V-Carnival VOL.2"),
    "「CHECK！」リリース": ("'CHECK!' Release", "「CHECK！」發行"),
    "「hololive Dreams OFFICIAL POP UP SHOP」東京駅一番街": ("'hololive Dreams OFFICIAL POP UP SHOP' Tokyo Station First Avenue", "「hololive Dreams OFFICIAL POP UP SHOP」東京車站一番街"),
    "「私たちだってVRライブを盛り上げたい！」バーチャル音楽フェス": ("'Watashitachi Datte VR Live o Moriagetai!' Virtual Music Fes", "「我們也想炒熱VR演唱會！」虛擬音樂祭"),
    "ときのそらFC": ("Tokino Sora Fan Club", "時乃空FC"),
    "ときのそらくじ": ("Tokino Sora Kuji", "時乃空抽獎"),
    "ねんどろいど ホロライブプロダクション": ("Nendoroid hololive production", "黏土人 hololive production"),
    "みずほ銀行コラボ": ("Mizuho Bank Collab", "瑞穗銀行聯名"),
    "イタジャガ ホロライブ vol.1": ("Itajaga hololive vol.1", "Itajaga hololive vol.1"),
    "ツクモネットショップ×ホロライブ コラボキャンペーン Vol.2": ("TSUKUMO Net Shop × hololive Collab Campaign Vol.2", "TSUKUMO網路商店 × hololive 聯名活動 Vol.2"),
    "ブシロード": ("Bushiroad", "武士道"),
    "ホロナツパラダイス": ("Holo Natsu Paradise", "Holo夏樂園"),
    "ホロライブ × PACIFIC RACING TEAM": ("hololive × PACIFIC RACING TEAM", "hololive × PACIFIC RACING TEAM"),
    "ホロライブ × アトレ秋葉原": ("hololive × Atre Akihabara", "hololive × Atre秋葉原"),
    "ホロライブプロダクション×アトレ秋葉原「ホロライブ夏祭り」": ("hololive production × Atre Akihabara 'hololive Summer Festival'", "hololive production × Atre秋葉原「hololive夏祭」"),
    "ホロライブポップアップストア 春のそら祭り": ("hololive Pop-Up Store Spring Sora Festival", "hololive快閃店 春之空祭"),
    "ホロライブ・サマー2019": ("hololive Summer 2019", "hololive Summer 2019"),
    "ホロライブ ねんどろいどぷらす": ("hololive Nendoroid Plus", "hololive 黏土人Plus"),
    "ホロライブ×ダーツライブ": ("hololive × DARTSLIVE", "hololive × DARTSLIVE"),
    "ホロライブ×ツクモ": ("hololive × TSUKUMO", "hololive × TSUKUMO"),
    "ホロライブ×ツクモ 第二弾": ("hololive × TSUKUMO Wave 2", "hololive × TSUKUMO 第二彈"),
    "ホロライブ×ドン・キホーテ": ("hololive × Don Quijote", "hololive × 唐吉訶德"),
    "ホロライブ×ファミマ": ("hololive × FamilyMart", "hololive × 全家"),
    "ホロライブ×ローソン": ("hololive × LAWSON", "hololive × LAWSON"),
    "ホロライブご当地": ("hololive Local Series", "hololive 各地限定系列"),
    "ホロライブバレンタインボイス2021": ("hololive Valentine Voice 2021", "hololive 2021情人節音聲"),
    "ホロライブ事務所グッズ": ("hololive Production Goods", "hololive 事務所週邊"),
    "ホロ活": ("Holo-Katsu", "Holo活"),
    "ホロ花火": ("Holo Hanabi", "Holo花火"),
    "ボイス": ("Voice Track", "音聲"),
    "リリース「Beyond」": ("'Beyond' Release", "「Beyond」發行"),
    "リリース「CHECK！」": ("'CHECK!' Release", "「CHECK！」發行"),
    "リリース「Dreaming!」": ("'Dreaming!' Release", "「Dreaming！」發行"),
    "リリース「Futurity Step」": ("'Futurity Step' Release", "「Futurity Step」發行"),
    "リリース「My Loving」": ("'My Loving' Release", "「My Loving」發行"),
    "リリース「ON STAGE!」": ("'ON STAGE!' Release", "「ON STAGE!」發行"),
    "リリース「Pulse」": ("'Pulse' Release", "「Pulse」發行"),
    "リリース「Re:Play」": ("'Re:Play' Release", "「Re:Play」發行"),
    "リリース「Sign」": ("'Sign' Release", "「Sign」發行"),
    "リリース「STAR STAR☆T」": ("'STAR STAR☆T' Release", "「STAR STAR☆T」發行"),
    "リリース「おかえりなさい」": ("'Okaerinasai' Release", "「おかえりなさい」發行"),
    "リリース「青空のシンフォニー」": ("'Aozora no Symphony' Release", "「青空交響曲」發行"),
    "一番くじ ホロライブ": ("Ichiban Kuji hololive", "一番賞 hololive"),
    "一番くじ ホロライブ vol.2": ("Ichiban Kuji hololive vol.2", "一番賞 hololive vol.2"),
    "一番くじ ホロライブ ちょこのっこコレクション 2026ver.": ("Ichiban Kuji hololive Chokonokko Collection 2026ver.", "一番賞 hololive Chokonokko Collection 2026ver."),
    "一番くじ ホロライブ アートアクリルコレクション": ("Ichiban Kuji hololive Art Acrylic Collection", "一番賞 hololive Art Acrylic Collection"),
    "四月一日さん家シリーズ": ("Watanuki-san Chi Series", "四月一日三姐妹之家庭故事系列"),
    "四月一日さん家の ON STAGE": ("Watanuki-san Chi no ON STAGE", "四月一日三姐妹之家庭故事 ON STAGE"),
    "四月一日さん家の × プリンセスカフェ池袋新館": ("Watanuki-san Chi no × Princess Cafe Ikebukuro Shinkan", "四月一日三姐妹之家庭故事 × Princess Cafe池袋新館"),
    "四月一日さん家の × TSUTAYA": ("Watanuki-san Chi no × TSUTAYA", "四月一日三姐妹之家庭故事 × TSUTAYA"),
    "四月一日さん家の × 秋葉原ヤムヤムモンキー": ("Watanuki-san Chi no × Akihabara Yum Yum Monkey", "四月一日三姐妹之家庭故事 × 秋葉原Yum Yum Monkey"),
    "常駐シリーズ": ("Regular Series", "常駐系列"),
    "極楽湯・RAKU SPAコラボ第5弾『フロライフ』": ("Gokurakuyu / RAKU SPA Collab Vol.5 'Furo Life'", "極樂湯・RAKU SPA聯名第5彈『Furo Life』"),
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
    "誕生日記念シングル「Happy Meowthday!!」": ("Birthday Celebration Single 'Happy Meowthday!!'", "生日紀念單曲「Happy Meowthday!!」"),
    "誕生祭2019": ("Birthday Festival 2019", "2019誕生祭"),
}


def fetch_rows(sheet, fallback, optional=False):
    url = f"https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet={urllib.parse.quote(sheet)}"
    try:
        r = requests.get(url, headers=HEADERS, timeout=20)
        r.raise_for_status()
        r.encoding = "utf-8"
        return [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in csv.DictReader(io.StringIO(r.text))]
    except Exception:
        if fallback.exists():
            with fallback.open("r", encoding="utf-8-sig", newline="") as f:
                return [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in csv.DictReader(f)]
        if optional:
            return []
        raise


def build_glossary(rows):
    seen, out = set(), []
    for r in rows:
        ja = r.get("Japanese", "").strip()
        if ja and ja not in seen:
            seen.add(ja)
            out.append((ja, r.get("English", "").strip() or ja, r.get("Chinese", "").strip() or ja))
    for item in EXTRA_GLOSSARY:
        if item[0] not in seen:
            seen.add(item[0])
            out.append(item)
    return sorted(out, key=lambda x: len(x[0]), reverse=True)


def translate_text(text, glossary):
    text = text.strip()
    if not text:
        return "", ""
    for ja, en, zh in glossary:
        if text == ja:
            return en, zh

    def replace_for(idx):
        occupied, spans = [False] * len(text), []
        for ja, en, zh in glossary:
            rep = en if idx == 1 else zh
            start = 0
            while (pos := text.find(ja, start)) != -1:
                end = pos + len(ja)
                if not any(occupied[pos:end]):
                    occupied[pos:end] = [True] * len(ja)
                    spans.append((pos, end, rep))
                start = end
        spans.sort()
        parts, cur = [], 0
        for s, e, rep in spans:
            if cur < s:
                parts.append(text[cur:s])
            parts.append(rep)
            cur = e
        if cur < len(text):
            parts.append(text[cur:])
        res = ""
        for p in parts:
            if res and p and not res[-1].isspace() and not p[0].isspace() and res[-1].isascii() and res[-1].isalnum() and p[0].isascii() and p[0].isalnum():
                res += " "
            res += p
        return re.sub(r"\s+", " ", res).strip()

    return replace_for(1), replace_for(2)


def is_promo_note(ev):
    s = " ".join(ev.split())
    return len(s) > 65 or s.startswith("期間中、")


def translate_event(raw, glossary):
    ev = " ".join(raw.split())
    if not ev or ev.upper() == "N/A" or is_promo_note(ev):
        return "", "", ""
    for ja, en, zh in glossary:
        if ev == ja:
            return ev, en, zh
    if ev in EVENTS:
        return ev, *EVENTS[ev]
    if m := re.fullmatch(r"誕生日記念(\d{4})", ev):
        return ev, f"Birthday Celebration {m.group(1)}", f"{m.group(1)}生日紀念"
    if m := re.fullmatch(r"活動(\d+)周年記念", ev):
        return ev, f"{m.group(1)}th Anniversary Celebration", f"{m.group(1)}週年紀念"
    if m := re.fullmatch(r"リリース[「『](.+)[」』]", ev):
        return ev, f"'{m.group(1)}' Release", f"「{m.group(1)}」發行"
    en, zh = translate_text(ev, glossary)
    return ev, en or ev, zh or ev


def join_name(ev, name):
    ev, name = ev.strip(), name.strip()
    if not ev or name.lower().startswith(ev.lower()):
        return name
    return f"{ev} {name}" if name else ev


def resolve_tags(cell, lookup):
    out, seen = [], set()

    def add(t):
        t = t.strip()
        if t and t not in seen:
            seen.add(t)
            out.append(t)

    def expand(raw, visited=None):
        visited = visited or set()
        k = TAG_FIX.get(raw.strip().lower(), raw.strip().lower())
        if not k or k in visited:
            return
        visited.add(k)
        if k in lookup:
            dst, mother = lookup[k]
            if mother:
                expand(mother, visited)
            add(dst)
        else:
            dst = raw.strip()
            add(dst)
        for pat, mom in MOTHER_RULES:
            if pat.match(dst):
                add(mom)

    for tok in cell.split(","):
        if tok.strip() and tok.strip().upper() != "N/A":
            expand(tok)
    return out


def parse_links(raw):
    if not raw or raw.upper() == "N/A":
        return []
    urls = [u for u in re.split(r"\s+", raw) if u.startswith("http")]
    n = len(urls)
    return [
        {
            "label": {"en": f"Official Link{f' {i}' if n > 1 else ''}", "ja": f"公式リンク{f' {i}' if n > 1 else ''}", "zh": f"官方連結{f' {i}' if n > 1 else ''}"},
            "url": u,
        }
        for i, u in enumerate(urls, 1)
    ]


def local_exists(web_path):
    if not web_path.startswith(WEB_PREFIX + "/"):
        return False
    p = IMG_DIR / web_path[len(WEB_PREFIX) + 1 :]
    return p.is_file() and p.stat().st_size > 0


def img_stem(idx, date_str, url):
    d = re.sub(r"\D", "", date_str)[:8] or "00000000"
    h = hashlib.sha256(url.encode("utf-8")).hexdigest()[:10]
    return f"{d}_{idx:04d}_{h}"


def detect_ext(url, ctype, data):
    for sig, ext in ((b"\x89PNG\r\n\x1a\n", ".png"), (b"\xff\xd8\xff", ".jpg"), (b"GIF87a", ".gif"), (b"GIF89a", ".gif")):
        if data.startswith(sig):
            return ext
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    ct = ctype.split(";")[0].strip().lower()
    m = {"image/jpeg": ".jpg", "image/jpg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif"}
    if ct in m:
        return m[ct]
    ext = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower()
    if ext in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}:
        return ".jpg" if ext == ".jpeg" else ext
    return mimetypes.guess_extension(ct) or ".jpg"


def download_image(url, stem):
    for existing in IMG_DIR.glob(f"{stem}.*"):
        if existing.is_file() and existing.stat().st_size > 0:
            return f"{WEB_PREFIX}/{existing.name}"
    candidates = [url]
    if m := WAYBACK_RE.match(url):
        candidates.append(m.group(1))
    for target in candidates:
        p = urllib.parse.urlparse(target)
        hdrs = dict(HEADERS, Referer=f"{p.scheme}://{p.netloc}/")
        for attempt in range(3 if "web.archive.org" in target else 2):
            try:
                r = requests.get(target, headers=hdrs, timeout=20)
                if r.status_code == 429 and attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                r.raise_for_status()
                ct = r.headers.get("Content-Type", "")
                if not r.content or "text/html" in ct.lower():
                    break
                name = f"{stem}{detect_ext(target, ct, r.content)}"
                (IMG_DIR / name).write_bytes(r.content)
                return f"{WEB_PREFIX}/{name}"
            except Exception:
                break
    return None


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

    main_rows = [r for r in fetch_rows(MAIN_SHEET, LOCAL_MAIN) if r.get("Name (Original Japanese)", "").strip()]
    tag_lookup = {
        r["google_sheet_tag"].strip().lower(): (r.get("json_tag", "").strip() or r["google_sheet_tag"].strip(), r.get("mother_tag", "").strip())
        for r in fetch_rows(TAGS_SHEET, LOCAL_TAGS)
        if r.get("google_sheet_tag", "").strip()
    }
    glossary = build_glossary(fetch_rows(TRANS_SHEET, LOCAL_TRANS, optional=True))

    existing = []
    if OUT_JSON.exists():
        try:
            loaded = json.loads(OUT_JSON.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                existing = loaded
        except Exception:
            pass

    existing_map = {}
    for item in existing:
        key = (str((item.get("name") or {}).get("ja", "")).strip(), str(item.get("releaseDate", "")).strip())
        existing_map.setdefault(key, []).append(item)

    plan, tasks = [], {}
    stats = {"unchanged": 0, "updated": 0, "new": 0, "retried": 0}

    for idx, row in enumerate(main_rows, 1):
        raw_ev = row.get("イベント", "")
        ev_ja, ev_en, ev_zh = translate_event(raw_ev, glossary)
        raw_ja = row.get("Name (Original Japanese)", "").strip()
        raw_en = row.get("Name (English)", "").strip()
        raw_zh = row.get("Name (Traditional Chinese)", "").strip()
        if not raw_en or not raw_zh:
            fb_en, fb_zh = translate_text(raw_ja, glossary)
            raw_en, raw_zh = raw_en or fb_en or raw_ja, raw_zh or fb_zh or raw_ja

        full_ja = join_name(ev_ja, raw_ja)
        full_en = join_name(ev_en, raw_en)
        full_zh = join_name(ev_zh, raw_zh)

        desc_ja = row.get("Other description", "").strip() or (" ".join(raw_ev.split()) if is_promo_note(raw_ev) else "")
        desc_zh = row.get("Description (Traditional Chinese)", "").strip()
        desc_en = row.get("Description (English)", "").strip()
        if desc_ja and (not desc_en or not desc_zh):
            fb_en, fb_zh = translate_text(desc_ja, glossary)
            desc_en, desc_zh = desc_en or fb_en, desc_zh or fb_zh

        rel_date = "" if (d := row.get("発売日", "").strip()).upper() == "N/A" else d.replace("-", "/")
        img_url = row.get("Image Link", "").strip()
        candidate = {
            "releaseDate": rel_date,
            "msrp": row.get("Price (MSRP)", "").strip(),
            "description": {"en": desc_en, "ja": desc_ja, "zh": desc_zh},
            "links": parse_links(row.get("リンク", "")),
            "pictureUrl": img_url if img_url.startswith("http") else "",
            "tags": resolve_tags(row.get("Tag", ""), tag_lookup),
            "name": {"en": full_en, "ja": full_ja, "zh": full_zh},
        }

        bucket = existing_map.get((full_ja, rel_date))
        old = bucket.pop(0) if bucket else None

        if old:
            same_meta = all(old.get(k) == candidate.get(k) for k in ("releaseDate", "msrp", "description", "links", "tags", "name"))
            old_pic = str(old.get("pictureUrl", "")).strip()
            if same_meta and local_exists(old_pic):
                stats["unchanged"] += 1
                plan.append(("keep", old, None))
            elif same_meta and old_pic.startswith("http") and old_pic == img_url:
                stats["unchanged"] += 1
                tasks.setdefault(old_pic, img_stem(idx, rel_date, old_pic))
                plan.append(("retry", old, old_pic))
            elif same_meta and not old_pic and not img_url.startswith("http"):
                stats["unchanged"] += 1
                plan.append(("keep", old, None))
            else:
                stats["updated"] += 1
                if img_url.startswith("http") and not (local_exists(old_pic) and old_pic == img_url):
                    tasks.setdefault(img_url, img_stem(idx, rel_date, img_url))
                elif local_exists(old_pic):
                    candidate["pictureUrl"] = old_pic
                plan.append(("write", candidate, img_url))
        else:
            stats["new"] += 1
            if img_url.startswith("http"):
                tasks.setdefault(img_url, img_stem(idx, rel_date, img_url))
            plan.append(("write", candidate, img_url))

    downloaded = {}
    if tasks:
        with ThreadPoolExecutor(max_workers=10) as pool:
            futs = {pool.submit(download_image, u, s): u for u, s in tasks.items()}
            for fut in as_completed(futs):
                if res := fut.result():
                    downloaded[futs[fut]] = res

    output = []
    for mode, obj, url in plan:
        if mode == "keep":
            output.append(obj)
        elif mode == "retry":
            if url in downloaded:
                obj["pictureUrl"] = downloaded[url]
                stats["retried"] += 1
            output.append(obj)
        else:
            if url in downloaded:
                obj["pictureUrl"] = downloaded[url]
            output.append(obj)

    OUT_JSON.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[DONE] {len(output)} items | unchanged: {stats['unchanged']} | updated: {stats['updated']} | new: {stats['new']} | retried ok: {stats['retried']}")


if __name__ == "__main__":
    main()
