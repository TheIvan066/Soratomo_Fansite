(function () {
  const STORAGE_KEY = "soratomo_lang";
  const UI_TEXT = {
    zh: {
      title: "聖地巡禮地圖",
      subtitle: "",
      allEvents: "全部",
      source: "來源連結",
      date: "日期",
      noDate: "未註明日期",
      listTitle: "地點清單",
      toggleOpen: "展開清單",
      toggleClose: "收起清單",
      missingKey: "尚未設定 Google Maps API 金鑰（window.SORATOMO_GMAPS_KEY），目前顯示備援地圖。"
    },
    en: {
      title: "Pilgrimage Map",
      subtitle: "",
      allEvents: "All",
      source: "Source",
      date: "Date",
      noDate: "No Date",
      listTitle: "Locations",
      toggleOpen: "Open List",
      toggleClose: "Collapse List",
      missingKey: "Google Maps API key (window.SORATOMO_GMAPS_KEY) is not set; showing fallback map."
    },
    ja: {
      title: "聖地巡礼マップ",
      subtitle: "",
      allEvents: "すべて",
      source: "出典・リンク",
      date: "日付",
      noDate: "日付なし",
      listTitle: "スポット一覧",
      toggleOpen: "一覧を開く",
      toggleClose: "一覧を閉じる",
      missingKey: "Google Maps APIキー（window.SORATOMO_GMAPS_KEY）未設定のため代替マップを表示中です。"
    }
  };

  let state = {
    lang: ["zh", "en", "ja"].includes(localStorage.getItem(STORAGE_KEY))
      ? localStorage.getItem(STORAGE_KEY)
      : "en",
    selectedEvents: new Set(),
    isDrawerOpen: false,
    data: null,
    map: null,
    infoWindow: null,
    markers: []
  };

  function pickLang(obj) {
    if (!obj) return "";
    return obj[state.lang] || obj.en || obj.ja || obj.zh || "";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeHex(hex, fallback = "#64748b") {
    if (typeof hex !== "string") return fallback;
    let clean = hex.trim().replace(/^#/, "");
    if (clean.length === 3) clean = clean.split("").map(c => c + c).join("");
    return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toLowerCase()}` : fallback;
  }

  function hexToRgb(hex) {
    const num = parseInt(normalizeHex(hex).slice(1), 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgbToHex({ r, g, b }) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
    return "#" + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, "0")).join("");
  }

  function lerpHex(hexA, hexB, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex({
      r: a.r + (b.r - a.r) * clamped,
      g: a.g + (b.g - a.g) * clamped,
      b: a.b + (b.b - a.b) * clamped
    });
  }

  function getContrastText(hex) {
    const { r, g, b } = hexToRgb(hex);
    const toLin = v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    return lum > 0.36 ? "#0f172a" : "#ffffff";
  }

  function parseSingleDate(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return null;
    const normalized = dateStr.trim().replace(/[./]/g, "-");
    const m = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    const ts = Date.parse(dateStr);
    return Number.isNaN(ts) ? null : ts;
  }

  function parseSpotDateRange(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return null;
    const parts = dateStr
      .split(/\s*(?:–|—|~|〜|\s-\s|(?<=\d)-(?=\d{4}[/-]))\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      const startTs = parseSingleDate(parts[0]);
      const endTs = parseSingleDate(parts[parts.length - 1]);
      if (startTs !== null && endTs !== null) {
        const minTs = Math.min(startTs, endTs);
        const maxTs = Math.max(startTs, endTs);
        return { startTs: minTs, endTs: maxTs, midTs: (minTs + maxTs) / 2 };
      }
    }

    const singleTs = parseSingleDate(dateStr);
    if (singleTs !== null) {
      return { startTs: singleTs, endTs: singleTs, midTs: singleTs };
    }
    return null;
  }

  function getDateRangeInfo() {
    const spots = state.data?.spots || [];
    let minTs = Infinity;
    let maxTs = -Infinity;
    let minStr = "";
    let maxStr = "";

    spots.forEach(spot => {
      const range = parseSpotDateRange(spot.date);
      if (!range) return;
      if (range.startTs < minTs) { minTs = range.startTs; minStr = spot.date; }
      if (range.endTs > maxTs) { maxTs = range.endTs; maxStr = spot.date; }
    });

    if (!Number.isFinite(minTs) || !Number.isFinite(maxTs)) {
      return { minTs: null, maxTs: null, minStr: "", maxStr: "" };
    }
    return { minTs, maxTs, minStr, maxStr };
  }

  function getSpotDateColor(spot, range = getDateRangeInfo()) {
    const palette = state.data?.datePalette || {};
    const startHex = normalizeHex(palette.start, "#38bdf8");
    const midHex = normalizeHex(palette.mid, "#a855f7");
    const endHex = normalizeHex(palette.end, "#f43f5e");
    const fallbackHex = normalizeHex(palette.fallback, "#64748b");

    const parsed = parseSpotDateRange(spot?.date);
    if (!parsed || range.minTs === null || range.maxTs === null) return fallbackHex;
    if (range.maxTs === range.minTs) return midHex;

    const ratio = (parsed.midTs - range.minTs) / (range.maxTs - range.minTs);
    if (ratio <= 0.5) return lerpHex(startHex, midHex, ratio * 2);
    return lerpHex(midHex, endHex, (ratio - 0.5) * 2);
  }

  function getSpotTags(spot) {
    if (Array.isArray(spot?.tags) && spot.tags.length > 0) return spot.tags;
    return spot?.event ? [spot.event] : [];
  }

  function injectStyles() {
    if (document.getElementById("pilgrimage-styles")) return;
    const style = document.createElement("style");
    style.id = "pilgrimage-styles";
    style.textContent = `
      .md-content__inner > h1:first-of-type { display: none; }
      #pilgrimage-app { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; overflow-x: hidden; }
      .pilgrimage-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.65rem; }
      #pilgrimage-app .pilgrimage-title {
        margin: 0 !important;
        font-size: 1.5rem !important;
        font-weight: 800 !important;
        color: #ffffff !important;
        line-height: 1.25 !important;
        letter-spacing: -0.01em;
      }
      #pilgrimage-app .pilgrimage-subtitle {
        margin: 0.25rem 0 0 !important;
        font-size: 0.85rem !important;
        font-weight: 600 !important;
        color: #cbd5e1 !important;
      }
      .pilgrimage-lang-group { display: inline-flex; align-items: center; gap: 0.25rem; background: rgba(15, 23, 42, 0.75); border: 1px solid #334155; border-radius: 0.375rem; padding: 0.2rem; }
      .pilgrimage-lang-btn { border: none; border-radius: 0.25rem; padding: 0.28rem 0.65rem; font-size: 0.75rem; font-weight: 700; cursor: pointer; background: transparent; color: #9ca3af; transition: background-color 0.15s ease, color 0.15s ease; }
      .pilgrimage-lang-btn.is-active { background: #ffffff; color: #000000; }
      .pilgrimage-filter-bar { background-color: rgba(15, 23, 42, 0.96); border: 1px solid #374151; padding: 0.55rem 0.75rem; margin-bottom: 0.75rem; border-radius: 0.5rem; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35); display: flex; flex-direction: column; gap: 0.5rem; box-sizing: border-box; }
      .pilgrimage-tags-row { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
      .pilgrimage-tag-btn { border-radius: 0.25rem; padding: 0.2rem 0.48rem; font-size: 0.72rem; font-weight: 700; cursor: pointer; white-space: nowrap; border: 1px solid rgba(255, 255, 255, 0.14); transition: opacity 0.15s ease, border-color 0.15s ease; }
      .pilgrimage-tag-btn.is-active { border: 2px solid #ffffff; }
      .pilgrimage-date-legend { display: flex; align-items: center; gap: 0.5rem; font-size: 0.72rem; color: #cbd5e1; flex-wrap: wrap; }
      .pilgrimage-date-bar { flex: 1 1 160px; min-width: 120px; height: 8px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18); }
      .pilgrimage-notice { margin-bottom: 0.75rem; padding: 0.55rem 0.75rem; border-radius: 0.5rem; background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.5); font-size: 0.82rem; color: #fef3c7; }
      .pilgrimage-map-shell { position: relative; width: 100%; height: clamp(460px, 68vh, 720px); border-radius: 0.5rem; overflow: hidden; border: 1px solid #374151; background: #0f172a; box-sizing: border-box; }
      .pilgrimage-map-shell:fullscreen { width: 100vw; height: 100vh; border-radius: 0; border: none; }
      .pilgrimage-map-shell:-webkit-full-screen { width: 100vw; height: 100vh; border-radius: 0; border: none; }
      .pilgrimage-map { width: 100%; height: 100%; }
      .pilgrimage-fallback-frame { width: 100%; height: 100%; border: 0; }
      .pilgrimage-left-drawer { position: absolute; top: 0; left: 0; bottom: 0; width: min(300px, 82%); background: rgba(15, 23, 42, 0.96); backdrop-filter: blur(6px); border-right: 1px solid #334155; box-shadow: 6px 0 24px rgba(0, 0, 0, 0.55); transform: translateX(-100%); transition: transform 0.22s ease; z-index: 20; display: flex; flex-direction: column; box-sizing: border-box; }
      .pilgrimage-left-drawer.is-open { transform: translateX(0); }
      .pilgrimage-drawer-header { display: flex; align-items: center; justify-content: space-between; padding: 0.65rem 0.75rem; border-bottom: 1px solid #334155; color: #f8fafc; font-weight: 700; font-size: 0.88rem; flex-shrink: 0; }
      .pilgrimage-drawer-close { background: #1e293b; color: #e2e8f0; border: 1px solid #475569; border-radius: 0.25rem; padding: 0.15rem 0.45rem; font-size: 0.75rem; cursor: pointer; }
      .pilgrimage-list { flex: 1 1 auto; overflow-y: auto; padding: 0.55rem; display: flex; flex-direction: column; gap: 0.4rem; }
      .pilgrimage-list-item { display: flex; align-items: center; gap: 0.5rem; width: 100%; text-align: left; padding: 0.45rem 0.55rem; border-radius: 0.375rem; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-size: 0.8rem; font-weight: 600; cursor: pointer; transition: border-color 0.15s ease, background-color 0.15s ease; box-sizing: border-box; }
      .pilgrimage-list-item:hover { border-color: #60a5fa; background: #273449; }
      .pilgrimage-list-item.is-static { display: block; cursor: default; }
      .pilgrimage-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
      .pilgrimage-drawer-toggle { position: absolute; top: 50%; left: 0; transform: translateY(-50%); z-index: 21; writing-mode: vertical-rl; text-orientation: mixed; padding: 0.7rem 0.38rem; background: #1e293b; color: #f8fafc; border: 1px solid #475569; border-left: none; border-radius: 0 0.45rem 0.45rem 0; box-shadow: 4px 4px 14px rgba(0, 0, 0, 0.55); font-size: 0.75rem; font-weight: 700; cursor: pointer; letter-spacing: 0.05em; transition: left 0.22s ease, background-color 0.15s ease; }
      .pilgrimage-drawer-toggle:hover { background: #2563eb; border-color: #60a5fa; }
      .pilgrimage-left-drawer.is-open + .pilgrimage-drawer-toggle { left: min(300px, 82%); }
      .pilgrimage-fullscreen-btn { position: absolute; top: 10px; right: 10px; z-index: 15; background: rgba(15, 23, 42, 0.9); color: #f8fafc; border: 1px solid #475569; border-radius: 0.375rem; padding: 0.35rem 0.55rem; font-size: 0.85rem; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); }
      .pilgrimage-fullscreen-btn:hover { background: #2563eb; border-color: #60a5fa; }
      .pilgrimage-popup { max-width: 260px; color: #0f172a; font-size: 0.84rem; }
      .pilgrimage-popup-img { width: 100%; max-height: 140px; object-fit: cover; border-radius: 0.375rem; margin-bottom: 0.45rem; }
      .pilgrimage-popup-head { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
      .pilgrimage-badge { padding: 0.15rem 0.45rem; border-radius: 0.25rem; font-size: 0.72rem; font-weight: 700; }
      .pilgrimage-popup-date { padding: 0.14rem 0.42rem; border-radius: 0.25rem; font-size: 0.72rem; font-weight: 700; }
      .pilgrimage-popup-title { margin: 0.35rem 0 0.25rem; font-size: 0.98rem; font-weight: 800; }
      .pilgrimage-popup-desc { margin: 0 0 0.5rem; line-height: 1.4; }
      .pilgrimage-popup-link { font-weight: 700; color: #0284c7; text-decoration: none; }
      @media (max-width: 640px) {
        #pilgrimage-app .pilgrimage-title { font-size: 1.2rem !important; margin-bottom: 0.25rem !important; }
        #pilgrimage-app .pilgrimage-subtitle { font-size: 0.8rem !important; }
        .pilgrimage-map-shell { height: 420px; }
        .pilgrimage-tag-btn { font-size: 0.65rem; padding: 0.16rem 0.38rem; }
      }
    `;
    document.head.appendChild(style);
  }

  function createPinIcon(color) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44">
      <path d="M17 1C8.7 1 2 7.7 2 16c0 11.4 15 27 15 27s15-15.6 15-27C32 7.7 25.3 1 17 1z" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="17" cy="16" r="6" fill="#ffffff"/>
    </svg>`;
    return {
      url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(34, 44),
      anchor: new google.maps.Point(17, 44),
      labelOrigin: new google.maps.Point(17, -6)
    };
  }

  function buildPopupHtml(spot, dateColor) {
    const events = state.data?.events || {};
    const spotTags = getSpotTags(spot);
    const name = escapeHtml(pickLang(spot.name));
    const desc = escapeHtml(pickLang(spot.description));
    const srcLabel = escapeHtml(pickLang(spot.sourceLabel) || UI_TEXT[state.lang].source);
    const imgHtml = spot.image
      ? `<img class="pilgrimage-popup-img" src="${escapeHtml(spot.image)}" alt="${name}" onerror="this.style.display='none'">`
      : "";

    const tagBadges = spotTags.map(tagKey => {
      const ev = events[tagKey];
      const label = escapeHtml(pickLang(ev?.label) || tagKey);
      const bg = normalizeHex(ev?.color, "#6366f1");
      const fg = getContrastText(bg);
      return `<span class="pilgrimage-badge" style="background:${bg};color:${fg}">${label}</span>`;
    }).join("");

    const dateText = spot.date || UI_TEXT[state.lang].noDate;
    const dateFg = getContrastText(dateColor);
    const dateHtml = `<span class="pilgrimage-popup-date" style="background:${dateColor};color:${dateFg}">${escapeHtml(UI_TEXT[state.lang].date)}: ${escapeHtml(dateText)}</span>`;
    const linkHtml = spot.sourceUrl
      ? `<a class="pilgrimage-popup-link" href="${escapeHtml(spot.sourceUrl)}" target="_blank" rel="noopener noreferrer">${srcLabel} ↗</a>`
      : "";

    return `
      <div class="pilgrimage-popup">
        ${imgHtml}
        <div class="pilgrimage-popup-head">
          ${dateHtml}
          ${tagBadges}
        </div>
        <h4 class="pilgrimage-popup-title">${name}</h4>
        <p class="pilgrimage-popup-desc">${desc}</p>
        ${linkHtml}
      </div>
    `;
  }

  function getFilteredSpots() {
    const allSpots = state.data?.spots || [];
    if (state.selectedEvents.size === 0) return allSpots;
    return allSpots.filter(spot => {
      const tags = getSpotTags(spot);
      return tags.some(t => state.selectedEvents.has(t));
    });
  }

  function renderFilterBar(root) {
    const t = UI_TEXT[state.lang];
    const events = state.data?.events || {};
    const bar = root.querySelector("#pilgrimage-filter-bar");
    if (!bar) return;

    const allActive = state.selectedEvents.size === 0;
    const buttons = [
      `<button type="button" class="pilgrimage-tag-btn ${allActive ? "is-active" : ""}" data-event="all" style="background-color:#475569;color:#ffffff;">${escapeHtml(t.allEvents)}</button>`,
      ...Object.entries(events).map(([key, ev]) => {
        const active = state.selectedEvents.has(key);
        const bg = normalizeHex(ev.color, "#6366f1");
        const fg = getContrastText(bg);
        return `<button type="button" class="pilgrimage-tag-btn ${active ? "is-active" : ""}" data-event="${escapeHtml(key)}" style="background-color:${bg};color:${fg};">${escapeHtml(pickLang(ev.label))}</button>`;
      })
    ];

    const range = getDateRangeInfo();
    const palette = state.data?.datePalette || {};
    const gradCss = `linear-gradient(90deg, ${normalizeHex(palette.start, "#38bdf8")}, ${normalizeHex(palette.mid, "#a855f7")}, ${normalizeHex(palette.end, "#f43f5e")})`;
    const rangeText = range.minStr && range.maxStr
      ? `${escapeHtml(range.minStr)} → ${escapeHtml(range.maxStr)}`
      : escapeHtml(t.noDate);

    bar.innerHTML = `
      <div class="pilgrimage-tags-row">${buttons.join("")}</div>
      <div class="pilgrimage-date-legend">
        <span>${escapeHtml(t.date)}:</span>
        <div class="pilgrimage-date-bar" style="background:${gradCss}"></div>
        <span>${rangeText}</span>
      </div>
    `;

    bar.querySelectorAll(".pilgrimage-tag-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.event;
        if (key === "all") {
          state.selectedEvents.clear();
        } else if (state.selectedEvents.has(key)) {
          state.selectedEvents.delete(key);
        } else {
          state.selectedEvents.add(key);
        }
        renderFilterBar(root);
        updateMarkersAndList(root);
      });
    });
  }

  function syncDrawerUI(root) {
    const t = UI_TEXT[state.lang];
    const drawer = root.querySelector("#pilgrimage-left-drawer");
    const toggle = root.querySelector("#pilgrimage-drawer-toggle");
    if (drawer) drawer.classList.toggle("is-open", state.isDrawerOpen);
    if (toggle) toggle.textContent = `${t.listTitle} ${state.isDrawerOpen ? "‹" : "›"}`;
  }

  function renderControls(root) {
    const t = UI_TEXT[state.lang];
    root.innerHTML = `
      <div class="pilgrimage-topbar">
        <div>
          <h2 class="pilgrimage-title">${escapeHtml(t.title)}</h2>
          <p class="pilgrimage-subtitle">${escapeHtml(t.subtitle)}</p>
        </div>
        <div class="pilgrimage-lang-group">
          <button type="button" class="pilgrimage-lang-btn ${state.lang === "en" ? "is-active" : ""}" data-lang="en">EN</button>
          <button type="button" class="pilgrimage-lang-btn ${state.lang === "ja" ? "is-active" : ""}" data-lang="ja">日本語</button>
          <button type="button" class="pilgrimage-lang-btn ${state.lang === "zh" ? "is-active" : ""}" data-lang="zh">繁中</button>
        </div>
      </div>
      <div id="pilgrimage-filter-bar" class="pilgrimage-filter-bar"></div>
      <div id="pilgrimage-notice" class="pilgrimage-notice" hidden></div>
      <div id="pilgrimage-map-shell" class="pilgrimage-map-shell">
        <div id="pilgrimage-map" class="pilgrimage-map"></div>
        <aside id="pilgrimage-left-drawer" class="pilgrimage-left-drawer" aria-label="${escapeHtml(t.listTitle)}">
          <div class="pilgrimage-drawer-header">
            <span>${escapeHtml(t.listTitle)}</span>
            <button type="button" id="pilgrimage-drawer-close" class="pilgrimage-drawer-close" title="${escapeHtml(t.toggleClose)}">✕</button>
          </div>
          <div id="pilgrimage-list" class="pilgrimage-list"></div>
        </aside>
        <button type="button" id="pilgrimage-drawer-toggle" class="pilgrimage-drawer-toggle"></button>
        <button type="button" id="pilgrimage-fullscreen-btn" class="pilgrimage-fullscreen-btn" title="Fullscreen">⛶</button>
      </div>
    `;

    renderFilterBar(root);
    syncDrawerUI(root);

    root.querySelectorAll(".pilgrimage-lang-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        localStorage.setItem(STORAGE_KEY, state.lang);
        initMapAndList(root);
      });
    });

    root.querySelector("#pilgrimage-drawer-toggle")?.addEventListener("click", () => {
      state.isDrawerOpen = !state.isDrawerOpen;
      syncDrawerUI(root);
    });

    root.querySelector("#pilgrimage-drawer-close")?.addEventListener("click", () => {
      state.isDrawerOpen = false;
      syncDrawerUI(root);
    });

    root.querySelector("#pilgrimage-fullscreen-btn")?.addEventListener("click", () => {
      const shell = root.querySelector("#pilgrimage-map-shell");
      if (!shell) return;
      if (document.fullscreenElement === shell) document.exitFullscreen?.();
      else shell.requestFullscreen?.();
    });
  }

  function clearGoogleMarkers() {
    state.markers.forEach(m => m.setMap(null));
    state.markers = [];
  }

  function updateMarkersAndList(root) {
    const spots = getFilteredSpots();
    const range = getDateRangeInfo();
    const listEl = root.querySelector("#pilgrimage-list");
    if (!listEl) return;
    listEl.innerHTML = "";

    clearGoogleMarkers();
    if (state.infoWindow) state.infoWindow.close();

    if (!window.google || !window.google.maps || !state.map) {
      spots.forEach(spot => {
        const dateColor = getSpotDateColor(spot, range);
        const div = document.createElement("div");
        div.className = "pilgrimage-list-item is-static";
        div.innerHTML = buildPopupHtml(spot, dateColor);
        listEl.appendChild(div);
      });
      return;
    }

    const bounds = new google.maps.LatLngBounds();

    spots.forEach(spot => {
      const dateColor = getSpotDateColor(spot, range);
      const pos = { lat: spot.lat, lng: spot.lng };
      bounds.extend(pos);

      const marker = new google.maps.Marker({
        position: pos,
        map: state.map,
        title: pickLang(spot.name),
        icon: createPinIcon(dateColor)
      });

      marker.addListener("click", () => {
        state.infoWindow.setOptions({ disableAutoPan: true });
        state.infoWindow.setContent(buildPopupHtml(spot, dateColor));
        state.infoWindow.open({ anchor: marker, map: state.map, shouldFocus: false });
      });

      state.markers.push(marker);

      const item = document.createElement("button");
      item.type = "button";
      item.className = "pilgrimage-list-item";
      item.innerHTML = `
        <span class="pilgrimage-dot" style="background:${dateColor}"></span>
        <span>${escapeHtml(pickLang(spot.name))}</span>
      `;
      item.addEventListener("click", () => {
        state.map.panTo(pos);
        if ((state.map.getZoom() || 6) < 14) {
          state.map.setZoom(14);
        }
        state.infoWindow.setOptions({ disableAutoPan: false });
        state.infoWindow.setContent(buildPopupHtml(spot, dateColor));
        state.infoWindow.open({ anchor: marker, map: state.map, shouldFocus: false });
        if (window.innerWidth <= 640) {
          state.isDrawerOpen = false;
          syncDrawerUI(root);
        }
      });
      listEl.appendChild(item);
    });

    if (spots.length > 1) state.map.fitBounds(bounds, 48);
    else if (spots.length === 1) state.map.setCenter({ lat: spots[0].lat, lng: spots[0].lng });
  }

  let mapsLoadPromise = null;
  let bootInFlight = false;

  function loadGoogleMapsApi(apiKey) {
    if (window.google && window.google.maps) return Promise.resolve(true);
    if (!apiKey) return Promise.resolve(false);
    if (mapsLoadPromise) return mapsLoadPromise;

    mapsLoadPromise = new Promise(resolve => {
      const cbName = "__soratomoGmapsReady";
      window[cbName] = () => resolve(true);
      const existing = document.querySelector('script[data-soratomo-gmaps="1"]');
      if (existing) {
        existing.addEventListener("error", () => {
          mapsLoadPromise = null;
          resolve(false);
        });
        return;
      }
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=${cbName}`;
      script.async = true;
      script.defer = true;
      script.setAttribute("data-soratomo-gmaps", "1");
      script.onerror = () => {
        mapsLoadPromise = null;
        resolve(false);
      };
      document.head.appendChild(script);
    });
    return mapsLoadPromise;
  }

  async function initMapAndList(root) {
    renderControls(root);
    const apiKey = window.SORATOMO_GMAPS_KEY || root.dataset.gmapsKey || "";
    const hasGoogle = await loadGoogleMapsApi(apiKey);
    const mapEl = root.querySelector("#pilgrimage-map");
    if (!mapEl) return;

    if (!hasGoogle) {
      const notice = root.querySelector("#pilgrimage-notice");
      if (notice) {
        notice.hidden = false;
        notice.textContent = UI_TEXT[state.lang].missingKey;
      }
      const c = state.data.defaultCenter || { lat: 35.6595, lng: 139.7004, zoom: 6 };
      mapEl.innerHTML = `<iframe class="pilgrimage-fallback-frame" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${c.lng - 2}%2C${c.lat - 1.5}%2C${c.lng + 2}%2C${c.lat + 1.5}&layer=mapnik"></iframe>`;
      updateMarkersAndList(root);
      return;
    }

    const c = state.data.defaultCenter || { lat: 35.6595, lng: 139.7004, zoom: 6 };
    state.map = new google.maps.Map(mapEl, {
      center: { lat: c.lat, lng: c.lng },
      zoom: c.zoom || 6,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false
    });
    state.infoWindow = new google.maps.InfoWindow({ disableAutoPan: true });
    state.map.addListener("click", () => {
      if (state.infoWindow) state.infoWindow.close();
    });
    updateMarkersAndList(root);
    requestAnimationFrame(() => {
      if (state.map) google.maps.event.trigger(state.map, "resize");
    });
  }

  async function boot() {
    const root = document.getElementById("pilgrimage-app");
    if (!root || bootInFlight) return;
    bootInFlight = true;
    try {
      injectStyles();
      if (!state.data) {
        const res = await fetch("/data/pilgrimage.json", { cache: "no-cache" });
        state.data = await res.json();
      }
      await initMapAndList(root);
    } finally {
      bootInFlight = false;
    }
    if (!document.body.dataset.pilgrimageOutsideCloseBound) {
      document.body.dataset.pilgrimageOutsideCloseBound = "1";
      document.addEventListener("click", (e) => {
        if (!state.infoWindow) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (
          target.closest("#pilgrimage-map") ||
          target.closest(".gm-style-iw") ||
          target.closest(".gm-style-iw-a") ||
          target.closest("#pilgrimage-left-drawer") ||
          target.closest("#pilgrimage-drawer-toggle") ||
          target.closest("#pilgrimage-filter-bar")
        ) {
          return;
        }
        state.infoWindow.close();
      });
    }
  }

  if (typeof document$ !== "undefined" && document$.subscribe) {
    document$.subscribe(() => { boot(); });
  } else {
    document.addEventListener("DOMContentLoaded", boot);
  }
})();