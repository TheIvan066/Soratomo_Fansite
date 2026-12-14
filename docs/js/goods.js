function getSubgroupEntries() {
    const rawSubgroups = (typeof TAG_SUBGROUPS === 'object' && TAG_SUBGROUPS) ? TAG_SUBGROUPS : {};
    const entries = Object.entries(rawSubgroups).map(([key, cfg]) => ({
        key,
        category: cfg?.category || 'item',
        defaultOpen: Boolean(cfg?.defaultOpen),
        color: cfg?.color || null,
        icon: cfg?.icon || '',
        tags: Array.isArray(cfg?.tags) ? [...cfg.tags] : []
    }));

    const assignedTags = new Set();
    entries.forEach(entry => {
        entry.tags.forEach(t => assignedTags.add(String(t).trim().toLowerCase()));
    });

    const unassigned = (typeof ALL_TAGS !== 'undefined' ? ALL_TAGS : [])
        .filter(t => !assignedTags.has(String(t).trim().toLowerCase()));

    let otherEntry = entries.find(e => e.key === 'other');
    if (!otherEntry) {
        otherEntry = {
            key: 'other',
            category: 'item',
            defaultOpen: false,
            color: { bg: '#64748b', text: '#ffffff' },
            icon: '📦',
            tags: []
        };
        entries.push(otherEntry);
    }
    if (!otherEntry.color) {
        otherEntry.color = { bg: '#64748b', text: '#ffffff' };
    }
    unassigned.forEach(t => {
        if (!otherEntry.tags.includes(t)) {
            otherEntry.tags.push(t);
        }
    });

    return entries;
}

function getSubgroupForTag(tag) {
    const t = String(tag).trim().toLowerCase();
    const entries = getSubgroupEntries();
    for (const entry of entries) {
        if (entry.key === 'other') continue;
        if (entry.tags.some(item => String(item).trim().toLowerCase() === t)) {
            return entry;
        }
    }
    return entries.find(e => e.key === 'other') || null;
}

function getTagIcon(tag) {
    const t = String(tag).trim().toLowerCase();
    if (typeof TAG_ICONS === 'object' && TAG_ICONS && TAG_ICONS[t]) {
        return TAG_ICONS[t];
    }
    const sub = getSubgroupForTag(t);
    if (sub && sub.icon) return sub.icon;
    const conf = getTagConfig(t);
    if (conf.group === 'character') return '🌟';
    if (conf.group === 'event' || PARENT_TAG_GROUPS.includes(conf.group)) return '✨';
    return '🏷️';
}

function formatTagWithIcon(tag) {
    const label = getLocalizedTag(tag);
    const icon = getTagIcon(tag);
    return icon ? `${label} ${icon}` : label;
}

function getTagConfig(tag) {
    const t = String(tag).trim().toLowerCase();
    const sub = getSubgroupForTag(t);

    for (const rule of TAG_PATTERN_RULES) {
        if (rule.pattern.test(t) || t === rule.parent) {
            const base = { ...TAG_COLORS[rule.configKey] };
            if (sub && sub.key !== 'other' && sub.color) {
                return { ...base, bg: sub.color.bg, text: sub.color.text };
            }
            return base;
        }
    }

    if (TAG_DEFINITIONS[t]) {
        const def = { ...TAG_DEFINITIONS[t] };
        if (sub && sub.key === 'other' && sub.color) {
            return { ...def, bg: sub.color.bg, text: sub.color.text };
        }
        return def;
    }

    if (sub && sub.color) {
        return { bg: sub.color.bg, text: sub.color.text, group: sub.category || 'item' };
    }

    return { ...TAG_COLORS.item };
}

let goodsInventory = [];
let goodsActiveLanguage = localStorage.getItem('soratomo_lang') || 'en';
let collapsedSubgroups = new Set();
let hasInitializedSubgroupDefaults = false;

let whitelistTags = new Set();
let blacklistTags = new Set();
let goodsListTarget = 'whitelist';
let goodsMatchLogic = 'ALL';
let isFilterDropdownOpen = false;
let isSideDrawerOpen = false;
let goodsSortingDirection = [true, true, true, false];

let goodsSearchQuery = '';
let goodsSearchCaseSensitive = false;
let goodsDateFrom = '';
let goodsDateTo = '';
let goodsSortOrder = 'date_desc';

let reverseSearchActive = false;
let reverseSearchSourceLabel = '';
let reverseSearchTargetFeature = null;
let reverseSearchScoresByItem = new WeakMap();
let reverseSearchMinScore = 0.20;
let currentDetailModalItem = null;

const GOODS_NOT_AVAILABLE_IMAGE = '/assets/goods_images/not_available.png';
let imageZoomMode = 'none';
let imageHoldTimer = null;
let imagePointerDownPos = null;
const IMAGE_LONG_HOLD_MS = 350;

const FALLBACK_I18N = {
    other_subgroup: 'Other',
    subgroups: {},
    search_placeholder: 'Search name, tag, date... (use !term to exclude)',
    case_sensitive: 'Case Sensitive',
    date_from: 'From',
    date_to: 'To',
    date_range_label: 'Release Date',
    clear_dates: 'Clear Dates',
    sort_label: 'Sort By',
    sort_old_new: 'Old to New',
    sort_new_old: 'New to Old',
    sort_name: 'Order of Name',
    side_btn: 'Filters',
    drawer_title: 'Filters & Search',
    collapse_sidebar: 'Collapse Menu',
    msrp_label: 'MSRP',
    msrp_na_see_desc: 'N/A or see descriptions',
    msrp_needs_confirmation: 'Needs confirmation',
    description_label: 'Description',
    links_label: 'Links',
    link_fallback_label: 'Official Link',
    close_modal: 'Close',
    not_available: '—',
    rev_search_btn: '🖼️ Reverse Image Search',
    rev_url_placeholder: 'Paste image URL...',
    rev_match_url_btn: 'Match URL',
    rev_clear_btn: '✕ Clear',
    rev_indexing: 'Indexing images for "{label}"...',
    rev_matched: 'Matched: {label} (≥{pct}%)',
    rev_err_file: 'Could not read image features from the uploaded file.',
    rev_err_url: 'Could not load or analyze that image URL (check the URL or CORS permissions).',
    rev_err_item: "Could not analyze this item's image.",
    rev_default_label: 'Image',
    rev_default_file_label: 'Uploaded Image',
    similar_label: 'Visually Similar Merch',
    similar_filter_btn: 'Filter Table by Image',
    similar_loading: 'Scanning images...',
    similar_empty: 'No visually similar items found.'
};

function getSubgroupLabel(subgroupKey, lang = goodsActiveLanguage) {
    if (subgroupKey === 'other') return getI18n('other_subgroup', lang);
    const dict = (typeof goodsDict !== 'undefined' && goodsDict[lang]?.subgroups) || {};
    if (dict[subgroupKey] !== undefined) return dict[subgroupKey];
    const enDict = (typeof goodsDict !== 'undefined' && goodsDict.en?.subgroups) || {};
    if (enDict[subgroupKey] !== undefined) return enDict[subgroupKey];
    return subgroupKey.replace(/_/g, ' ');
}

function ensureSubgroupDefaultsInitialized() {
    if (hasInitializedSubgroupDefaults) return;
    hasInitializedSubgroupDefaults = true;
    getSubgroupEntries().forEach(entry => {
        if (!entry.defaultOpen) {
            collapsedSubgroups.add(entry.key);
        }
    });
}

function toggleSubgroupCollapse(subgroupKey) {
    ensureSubgroupDefaultsInitialized();
    if (collapsedSubgroups.has(subgroupKey)) {
        collapsedSubgroups.delete(subgroupKey);
    } else {
        collapsedSubgroups.add(subgroupKey);
    }
    renderTagSearchBox();
}

function getI18n(key, lang = goodsActiveLanguage) {
    const dict = (typeof goodsDict !== 'undefined' && goodsDict[lang]) || {};
    if (dict[key] !== undefined) return dict[key];
    const enDict = (typeof goodsDict !== 'undefined' && goodsDict.en) || {};
    if (enDict[key] !== undefined) return enDict[key];
    return FALLBACK_I18N[key] || key;
}

function formatI18n(key, vars = {}, lang = goodsActiveLanguage) {
    let str = getI18n(key, lang);
    Object.entries(vars).forEach(([k, v]) => {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    });
    return str;
}

function formatMsrpValue(msrp, lang = goodsActiveLanguage) {
    if (msrp === undefined || msrp === null || String(msrp).trim() === '') {
        return getI18n('not_available', lang);
    }
    const normalized = String(msrp).trim();
    if (normalized === '-1') {
        return getI18n('msrp_na_see_desc', lang);
    }
    if (normalized === '-2') {
        return getI18n('msrp_needs_confirmation', lang);
    }
    return normalized;
}

function applyImageFallback(imgEl, src, alt = '') {
    if (!imgEl) return;
    const resolvedSrc = (src && String(src).trim()) || GOODS_NOT_AVAILABLE_IMAGE;

    imgEl.onerror = () => {
        imgEl.onerror = null;
        imgEl.src = GOODS_NOT_AVAILABLE_IMAGE;
        imgEl.dataset.zoomSrc = GOODS_NOT_AVAILABLE_IMAGE;
    };

    imgEl.alt = alt;
    imgEl.dataset.zoomSrc = resolvedSrc;
    imgEl.dataset.zoomAlt = alt;
    imgEl.src = resolvedSrc;
}

const VISUAL_SIMILARITY_CONFIG = {
    hashSize: 8,          // 8x8 = 64-bit average hash
    histBinsPerCh: 4,     // 4x4x4 = 64-bin RGB histogram
    hashWeight: 0.65,
    histWeight: 0.35,
    topK: 6,
    minSimilarity: 0.25,
    maxConcurrentLoads: 6,
    loadTimeoutMs: 4500
};

const visualFeatureCache = new Map(); // resolvedUrl -> { hashHi, hashLo, hist } | null
let visualIndexPromise = null;

function resolveVisualAssetUrl(pictureUrl) {
    if (!pictureUrl || typeof pictureUrl !== "string") return null;
    const trimmed = pictureUrl.trim();
    if (!trimmed || trimmed === GOODS_NOT_AVAILABLE_IMAGE) return null;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/") || trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
        return trimmed;
    }
    return "/" + trimmed.replace(/^\.?\//, "");
}

function computeVisualFeaturesFromImage(img) {
    const N = VISUAL_SIMILARITY_CONFIG.hashSize;
    const bins = VISUAL_SIMILARITY_CONFIG.histBinsPerCh;
    const canvas = document.createElement("canvas");
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, N, N);
    const { data } = ctx.getImageData(0, 0, N, N);

    const gray = new Float32Array(N * N);
    const hist = new Float32Array(bins * bins * bins);
    let sumGray = 0;

    for (let i = 0, p = 0; i < N * N; i++, p += 4) {
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const alpha = data[p + 3] / 255;

        const cr = r * alpha + 15 * (1 - alpha);
        const cg = g * alpha + 23 * (1 - alpha);
        const cb = b * alpha + 42 * (1 - alpha);

        const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
        gray[i] = lum;
        sumGray += lum;

        const bi = Math.min(bins - 1, Math.floor((cr / 256) * bins));
        const gi = Math.min(bins - 1, Math.floor((cg / 256) * bins));
        const ri = Math.min(bins - 1, Math.floor((cb / 256) * bins));
        hist[(ri * bins + gi) * bins + bi] += 1;
    }

    const meanGray = sumGray / (N * N);
    let hashHi = 0;
    let hashLo = 0;

    for (let i = 0; i < 64; i++) {
        const bit = gray[i] >= meanGray ? 1 : 0;
        if (i < 32) {
            if (bit) hashHi = (hashHi | (1 << (31 - i))) >>> 0;
        } else {
            if (bit) hashLo = (hashLo | (1 << (63 - i))) >>> 0;
        }
    }

    const totalPixels = N * N || 1;
    for (let k = 0; k < hist.length; k++) {
        hist[k] /= totalPixels;
    }

    return { hashHi, hashLo, hist };
}

function hammingDistance64(a, b) {
    let xorHi = (a.hashHi ^ b.hashHi) >>> 0;
    let xorLo = (a.hashLo ^ b.hashLo) >>> 0;
    let dist = 0;
    while (xorHi) {
        dist += xorHi & 1;
        xorHi >>>= 1;
    }
    while (xorLo) {
        dist += xorLo & 1;
        xorLo >>>= 1;
    }
    return dist;
}

function histogramIntersection(h1, h2) {
    let sum = 0;
    for (let i = 0; i < h1.length; i++) {
        sum += Math.min(h1[i], h2[i]);
    }
    return sum;
}

function computeVisualSimilarity(featA, featB) {
    if (!featA || !featB) return 0;
    const dist = hammingDistance64(featA, featB);
    const hashSim = 1 - dist / 64;
    const histSim = histogramIntersection(featA.hist, featB.hist);
    return VISUAL_SIMILARITY_CONFIG.hashWeight * hashSim + VISUAL_SIMILARITY_CONFIG.histWeight * histSim;
}

function extractVisualFeatureForUrl(pictureUrl) {
    const resolved = resolveVisualAssetUrl(pictureUrl);
    if (!resolved) return Promise.resolve(null);

    const shouldCache = !resolved.startsWith("blob:");
    if (shouldCache && visualFeatureCache.has(resolved)) {
        return Promise.resolve(visualFeatureCache.get(resolved));
    }

    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";

        let done = false;
        const finish = (features) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (shouldCache) {
                visualFeatureCache.set(resolved, features);
            }
            resolve(features);
        };

        const timer = setTimeout(() => finish(null), VISUAL_SIMILARITY_CONFIG.loadTimeoutMs);

        img.onload = () => {
            try {
                finish(computeVisualFeaturesFromImage(img));
            } catch (_) {
                finish(null);
            }
        };

        img.onerror = () => finish(null);
        img.src = resolved;
    });
}

async function buildVisualSimilarityIndex(items = goodsInventory) {
    if (!Array.isArray(items) || items.length === 0) return;
    if (visualIndexPromise) return visualIndexPromise;

    const urls = Array.from(new Set(
        items
            .map(item => resolveVisualAssetUrl(item?.pictureUrl))
            .filter(url => url && !visualFeatureCache.has(url))
    ));

    if (urls.length === 0) return;

    visualIndexPromise = (async () => {
        const concurrency = VISUAL_SIMILARITY_CONFIG.maxConcurrentLoads;
        let index = 0;

        async function worker() {
            while (index < urls.length) {
                const currentIdx = index++;
                await extractVisualFeatureForUrl(urls[currentIdx]);
            }
        }

        const workers = Array.from({ length: Math.min(concurrency, urls.length) }, worker);
        await Promise.all(workers);
    })().finally(() => {
        visualIndexPromise = null;
    });

    return visualIndexPromise;
}

async function findVisuallySimilarGoods(targetItem, options = {}) {
    if (!targetItem || !Array.isArray(goodsInventory) || goodsInventory.length === 0) {
        return [];
    }

    const topK = options.topK ?? VISUAL_SIMILARITY_CONFIG.topK;
    const minSimilarity = options.minSimilarity ?? VISUAL_SIMILARITY_CONFIG.minSimilarity;
    const excludeIdenticalImage = options.excludeIdenticalImage ?? false;

    const targetUrl = resolveVisualAssetUrl(targetItem.pictureUrl);
    if (!targetUrl) return [];

    const targetFeat = await extractVisualFeatureForUrl(targetUrl);
    if (!targetFeat) return [];

    await buildVisualSimilarityIndex(goodsInventory);

    const matches = [];
    for (const candidate of goodsInventory) {
        if (candidate === targetItem) continue;
        const candUrl = resolveVisualAssetUrl(candidate?.pictureUrl);
        if (!candUrl) continue;
        if (excludeIdenticalImage && candUrl === targetUrl) continue;

        const candFeat = visualFeatureCache.get(candUrl);
        if (!candFeat) continue;

        const score = computeVisualSimilarity(targetFeat, candFeat);
        if (score >= minSimilarity) {
            matches.push({ item: candidate, score });
        }
    }

    matches.sort((a, b) => b.score - a.score);
    return matches.slice(0, topK);
}

function recomputeReverseSearchScores() {
    reverseSearchScoresByItem = new WeakMap();
    if (!reverseSearchActive || !reverseSearchTargetFeature) return;

    for (const item of goodsInventory) {
        const resolved = resolveVisualAssetUrl(item?.pictureUrl);
        if (!resolved) continue;
        const candFeat = visualFeatureCache.get(resolved);
        if (!candFeat) continue;
        const score = computeVisualSimilarity(reverseSearchTargetFeature, candFeat);
        reverseSearchScoresByItem.set(item, score);
    }
}

async function activateReverseImageSearchWithFeature(feat, label) {
    if (!feat) return;
    reverseSearchTargetFeature = feat;
    reverseSearchSourceLabel = label || '';
    reverseSearchActive = true;
    updateReverseSearchUI();
    renderGoodsTable();

    await buildVisualSimilarityIndex(goodsInventory);
    recomputeReverseSearchScores();
    updateReverseSearchUI();
    renderGoodsTable();
}

async function runReverseImageSearchFromFile(file) {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
        const feat = await extractVisualFeatureForUrl(objectUrl);
        if (!feat) {
            alert(getI18n('rev_err_file'));
            return;
        }
        await activateReverseImageSearchWithFeature(feat, file.name || getI18n('rev_default_file_label'));
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

async function runReverseImageSearchFromUrl(url) {
    const trimmed = (url || "").trim();
    if (!trimmed) return;
    const feat = await extractVisualFeatureForUrl(trimmed);
    if (!feat) {
        alert(getI18n('rev_err_url'));
        return;
    }
    await activateReverseImageSearchWithFeature(feat, trimmed);
}

async function runReverseImageSearchFromItem(item) {
    if (!item) return;
    const feat = await extractVisualFeatureForUrl(item.pictureUrl);
    if (!feat) {
        alert(getI18n('rev_err_item'));
        return;
    }
    closeGoodsDetailModal();
    await activateReverseImageSearchWithFeature(feat, getLocalizedName(item));
}

function clearReverseImageSearch() {
    reverseSearchActive = false;
    reverseSearchSourceLabel = "";
    reverseSearchTargetFeature = null;
    reverseSearchScoresByItem = new WeakMap();
    updateReverseSearchUI();
    renderGoodsTable();
}

function buildReverseSearchBlock(prefix) {
    const box = document.createElement("div");
    box.className = "goods-reverse-search-box";
    box.style.cssText = `
        display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;
        margin-top:0.45rem;padding-top:0.45rem;border-top:1px dashed #334155;
        font-size:0.75rem;color:#e2e8f0;
    `;

    const fileInput = document.createElement("input");
    fileInput.id = `${prefix}-rev-file`;
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) runReverseImageSearchFromFile(f);
        e.target.value = "";
    });

    const uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "goods-action-btn goods-rev-upload-btn";
    uploadBtn.style.cssText = "background:#1e3a8a;color:#ffffff;border-color:#3b82f6;";
    uploadBtn.textContent = getI18n('rev_search_btn');
    uploadBtn.onclick = () => fileInput.click();

    const urlInput = document.createElement("input");
    urlInput.id = `${prefix}-rev-url`;
    urlInput.type = "url";
    urlInput.placeholder = getI18n('rev_url_placeholder');
    urlInput.className = "goods-search-input goods-rev-url-input";
    urlInput.style.cssText = "flex:1 1 160px;min-width:130px;padding:0.25rem 0.5rem;font-size:0.74rem;";
    urlInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            runReverseImageSearchFromUrl(urlInput.value);
        }
    });

    const urlBtn = document.createElement("button");
    urlBtn.type = "button";
    urlBtn.className = "goods-action-btn goods-rev-url-btn";
    urlBtn.style.cssText = "background:#1e293b;color:#f8fafc;";
    urlBtn.textContent = getI18n('rev_match_url_btn');
    urlBtn.onclick = () => runReverseImageSearchFromUrl(urlInput.value);

    const thresholdWrap = document.createElement("label");
    thresholdWrap.style.cssText = "display:inline-flex;align-items:center;gap:0.25rem;color:#cbd5e1;font-size:0.72rem;white-space:nowrap;";

    const thresholdInput = document.createElement("input");
    thresholdInput.type = "range";
    thresholdInput.min = "0.05";
    thresholdInput.max = "0.90";
    thresholdInput.step = "0.05";
    thresholdInput.value = String(reverseSearchMinScore);
    thresholdInput.className = "goods-rev-threshold";
    thresholdInput.style.cssText = "width:70px;cursor:pointer;";

    const thresholdVal = document.createElement("span");
    thresholdVal.className = "goods-rev-threshold-val";
    thresholdVal.textContent = `≥${Math.round(reverseSearchMinScore * 100)}%`;

    thresholdInput.addEventListener("input", (e) => {
        reverseSearchMinScore = parseFloat(e.target.value) || 0.20;
        document.querySelectorAll(".goods-rev-threshold").forEach(el => {
            el.value = String(reverseSearchMinScore);
        });
        document.querySelectorAll(".goods-rev-threshold-val").forEach(el => {
            el.textContent = `≥${Math.round(reverseSearchMinScore * 100)}%`;
        });
        updateReverseSearchUI();
        if (reverseSearchActive) {
            renderGoodsTable();
        }
    });

    thresholdWrap.appendChild(thresholdInput);
    thresholdWrap.appendChild(thresholdVal);

    const statusSpan = document.createElement("span");
    statusSpan.className = "goods-rev-status";
    statusSpan.style.cssText = "color:#93c5fd;font-weight:700;font-size:0.72rem;";

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "goods-action-btn goods-rev-clear";
    clearBtn.style.cssText = "background:#7f1d1d;color:#ffffff;border-color:#ef4444;display:none;";
    clearBtn.textContent = getI18n('rev_clear_btn');
    clearBtn.onclick = clearReverseImageSearch;

    box.appendChild(fileInput);
    box.appendChild(uploadBtn);
    box.appendChild(urlInput);
    box.appendChild(urlBtn);
    box.appendChild(thresholdWrap);
    box.appendChild(statusSpan);
    box.appendChild(clearBtn);
    return box;
}

function updateReverseSearchUI() {
    const label = reverseSearchSourceLabel || getI18n('rev_default_label');
    const pct = Math.round(reverseSearchMinScore * 100);

    document.querySelectorAll(".goods-reverse-search-box").forEach(box => {
        const uploadEl = box.querySelector(".goods-rev-upload-btn");
        const urlInputEl = box.querySelector(".goods-rev-url-input");
        const urlBtnEl = box.querySelector(".goods-rev-url-btn");
        const statusEl = box.querySelector(".goods-rev-status");
        const clearEl = box.querySelector(".goods-rev-clear");

        if (uploadEl) uploadEl.textContent = getI18n('rev_search_btn');
        if (urlInputEl) urlInputEl.placeholder = getI18n('rev_url_placeholder');
        if (urlBtnEl) urlBtnEl.textContent = getI18n('rev_match_url_btn');

        if (statusEl) {
            if (!reverseSearchActive) {
                statusEl.textContent = "";
            } else if (visualIndexPromise) {
                statusEl.textContent = formatI18n('rev_indexing', { label });
            } else {
                statusEl.textContent = formatI18n('rev_matched', { label, pct });
            }
        }
        if (clearEl) {
            clearEl.textContent = getI18n('rev_clear_btn');
            clearEl.style.display = reverseSearchActive ? "inline-block" : "none";
        }
    });
}

function ensureSimilarGoodsSectionInModal() {
    const card = document.getElementById("goods-detail-card");
    if (!card || document.getElementById("goods-detail-similar-section")) return;

    const section = document.createElement("div");
    section.id = "goods-detail-similar-section";
    section.className = "goods-detail-section";
    section.style.marginTop = "0.9rem";
    section.style.paddingTop = "0.75rem";
    section.style.borderTop = "1px solid #334155";
    section.style.marginBottom = "0";

    section.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
            <span id="goods-detail-similar-label" class="goods-detail-meta-label" style="margin-bottom:0;"></span>
            <button id="goods-detail-filter-similar-btn" type="button" class="goods-action-btn" style="background:#1e3a8a;color:#ffffff;border-color:#3b82f6;padding:0.2rem 0.5rem;font-size:0.7rem;"></button>
        </div>
        <div id="goods-detail-similar-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:0.55rem;margin-top:0.45rem;"></div>
    `;

    card.appendChild(section);
}

async function renderSimilarGoodsInModal(item) {
    ensureSimilarGoodsSectionInModal();
    const section = document.getElementById("goods-detail-similar-section");
    const labelEl = document.getElementById("goods-detail-similar-label");
    const gridEl = document.getElementById("goods-detail-similar-grid");
    const filterBtn = document.getElementById("goods-detail-filter-similar-btn");
    if (!section || !labelEl || !gridEl) return;

    labelEl.textContent = getI18n('similar_label');
    if (filterBtn) {
        filterBtn.textContent = getI18n('similar_filter_btn');
        filterBtn.onclick = () => runReverseImageSearchFromItem(item);
    }

    gridEl.innerHTML = `<span style="color:#94a3b8;font-size:0.78rem;">${getI18n('similar_loading')}</span>`;

    const matches = await findVisuallySimilarGoods(item, { topK: 6, minSimilarity: 0.25 });

    if (currentDetailModalItem !== item) return;

    gridEl.innerHTML = "";
    if (!matches.length) {
        gridEl.innerHTML = `<span style="color:#94a3b8;font-size:0.78rem;">${getI18n('similar_empty')}</span>`;
        return;
    }

    matches.forEach(({ item: simItem, score }) => {
        const cardBtn = document.createElement("button");
        cardBtn.type = "button";
        cardBtn.style.cssText = `
            display:flex;flex-direction:column;align-items:center;gap:0.35rem;
            padding:0.45rem;border-radius:0.5rem;border:1px solid #334155;
            background:#1e293b;color:#f8fafc;cursor:pointer;text-align:center;
        `;
        cardBtn.addEventListener("click", () => openGoodsDetailModal(simItem));

        const thumb = document.createElement("img");
        thumb.style.cssText = "width:64px;height:64px;object-fit:contain;border-radius:0.35rem;background:#0f172a;";
        applyImageFallback(thumb, simItem.pictureUrl, getLocalizedName(simItem));

        const titleSpan = document.createElement("span");
        titleSpan.style.cssText = "font-size:0.72rem;font-weight:700;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;";
        titleSpan.textContent = getLocalizedName(simItem);

        const pctSpan = document.createElement("span");
        pctSpan.style.cssText = "font-size:0.68rem;color:#93c5fd;font-weight:700;";
        pctSpan.textContent = `${Math.round(score * 100)}%`;

        cardBtn.appendChild(thumb);
        cardBtn.appendChild(titleSpan);
        cardBtn.appendChild(pctSpan);
        gridEl.appendChild(cardBtn);
    });
}

document.addEventListener("DOMContentLoaded", startGoodsEngine);

function pruneExtraTableHeaders() {
    const root = document.getElementById("goods-app-root");
    const table = root?.querySelector("table") || document.getElementById("goods-table-body")?.closest("table");
    if (!table) return;

    table.querySelectorAll("colgroup").forEach(colgroup => {
        const cols = Array.from(colgroup.children).filter(el => el.tagName === "COL");
        cols.slice(4).forEach(extraCol => extraCol.remove());
        colgroup.querySelectorAll("col").forEach(col => {
            col.removeAttribute("style");
            col.removeAttribute("width");
        });
    });

    table.querySelectorAll("thead tr").forEach(tr => {
        const headers = Array.from(tr.children).filter(el => el.tagName === "TH");
        headers.slice(4).forEach(extraTh => extraTh.remove());
    });
}

function injectGoodsStyles() {
    document.getElementById("goods-rotate-overlay")?.remove();

    if (!document.getElementById("goods-mobile-responsive-css")) {
        const style = document.createElement("style");
        style.id = "goods-mobile-responsive-css";
        style.innerHTML = `
            #goods-app-root {
                width: 100%;
                max-width: 100%;
                min-width: 0;
                overflow-x: hidden;
                box-sizing: border-box;
            }

            #goods-table-scroll-wrap {
                width: 100%;
                max-width: 100%;
                min-width: 0;
                overflow-x: hidden;
                border-radius: 0.5rem;
                box-sizing: border-box;
            }

            #goods-table-scroll-wrap table {
                width: 100%;
                max-width: 100%;
                min-width: 0;
                table-layout: fixed;
                border-collapse: collapse;
                box-sizing: border-box;
            }

            #goods-table-scroll-wrap th:nth-child(1),
            #goods-table-scroll-wrap td:nth-child(1) {
                width: 34%;
            }

            #goods-table-scroll-wrap th:nth-child(2),
            #goods-table-scroll-wrap td:nth-child(2) {
                width: 96px;
            }

            #goods-table-scroll-wrap th:nth-child(3),
            #goods-table-scroll-wrap td:nth-child(3) {
                width: 38%;
            }

            #goods-table-scroll-wrap th:nth-child(4),
            #goods-table-scroll-wrap td:nth-child(4) {
                width: 104px;
            }

            #goods-table-scroll-wrap th,
            #goods-table-scroll-wrap td {
                box-sizing: border-box;
                overflow-wrap: anywhere;
                word-break: break-word;
            }

            .goods-table-tags-wrap {
                display: flex;
                flex-wrap: wrap;
                gap: clamp(0.14rem, 0.45vw, 0.2rem);
                align-items: center;
                min-width: 0;
            }

            .goods-table-tag-chip {
                display: inline-block;
                width: clamp(3.6rem, 16vw, 6.2rem);
                max-width: 100%;
                min-width: 0;
                padding: clamp(0.12rem, 0.4vw, 0.2rem) clamp(0.25rem, 1vw, 0.48rem);
                border-radius: 0.25rem;
                font-size: clamp(0.56rem, 2vw, 0.72rem);
                line-height: 1.35;
                font-weight: 700;
                text-align: center;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                vertical-align: middle;
                box-sizing: border-box;
            }

            .goods-table-tag-chip.is-overflowing {
                text-align: left;
            }

            .goods-subgroup-list {
                display: flex;
                flex-direction: column;
                gap: 0.4rem;
                margin-top: 0.25rem;
            }

            .goods-subgroup-box {
                background-color: rgba(30, 41, 59, 0.55);
                border: 1px solid #334155;
                border-radius: 0.375rem;
                padding: 0.35rem 0.45rem;
            }

            .goods-subgroup-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                width: 100%;
                background: transparent;
                border: none;
                padding: 0.1rem 0.15rem;
                color: #e2e8f0;
                font-size: 0.72rem;
                font-weight: 700;
                cursor: pointer;
                text-align: left;
            }

            .goods-subgroup-header:hover {
                color: #93c5fd;
            }

            .goods-subgroup-meta {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                font-size: 0.68rem;
                color: #94a3b8;
            }

            .goods-subgroup-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 0.28rem;
                margin-top: 0.35rem;
                padding-top: 0.3rem;
                border-top: 1px dashed rgba(148, 163, 184, 0.22);
            }

            .goods-subgroup-tags.collapsed {
                display: none;
            }

            .goods-name-trigger {
                display: block;
                width: 100%;
                min-width: 0;
                background: none;
                border: none;
                padding: 0;
                margin: 0;
                color: #f8fafc;
                font-weight: 700;
                font-size: clamp(0.56rem, 2vw, 0.72rem);
                line-height: 1.35;
                text-align: left;
                cursor: pointer;
                overflow-wrap: anywhere;
                word-break: break-word;
                text-decoration: underline;
                text-decoration-color: rgba(148, 163, 184, 0.45);
                text-underline-offset: 3px;
                transition: color 0.15s ease, text-decoration-color 0.15s ease;
            }

            .goods-name-trigger:hover {
                color: #93c5fd;
                text-decoration-color: #93c5fd;
            }

            .goods-thumb-img {
                max-width: 84px;
                max-height: 112px;
                border-radius: 0.5rem;
                object-fit: cover;
                border: 1px solid #374151;
                cursor: zoom-in;
                user-select: none;
                -webkit-user-select: none;
                -webkit-touch-callout: none;
                transition: transform 0.15s ease, border-color 0.15s ease;
            }

            .goods-thumb-img:hover {
                border-color: #60a5fa;
                transform: scale(1.03);
            }

            #goods-detail-backdrop {
                display: none;
                position: fixed;
                inset: 0;
                background-color: rgba(2, 6, 23, 0.78);
                backdrop-filter: blur(4px);
                z-index: 100030;
                justify-content: center;
                align-items: center;
                padding: 1rem;
                box-sizing: border-box;
                overflow-y: auto;
            }

            #goods-detail-backdrop.open {
                display: flex;
            }

            #goods-detail-card {
                position: relative;
                width: min(640px, 96vw);
                max-height: 90vh;
                overflow-y: auto;
                background-color: #0f172a;
                color: #f8fafc;
                border: 1px solid #334155;
                border-radius: 0.75rem;
                padding: 1.25rem;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
                box-sizing: border-box;
            }

            #goods-detail-close-btn {
                position: sticky;
                top: 0;
                float: right;
                background-color: #1e293b;
                color: #e2e8f0;
                border: 1px solid #475569;
                border-radius: 0.375rem;
                padding: 0.25rem 0.6rem;
                font-size: 0.85rem;
                font-weight: 700;
                cursor: pointer;
                z-index: 3;
            }

            #goods-detail-close-btn:hover {
                background-color: #dc2626;
                border-color: #ef4444;
                color: #ffffff;
            }

            #goods-detail-hero {
                display: flex;
                justify-content: center;
                align-items: center;
                margin-bottom: 1rem;
                padding-top: 0.25rem;
            }

            #goods-detail-img {
                max-width: min(320px, 75vw);
                max-height: 300px;
                width: auto;
                height: auto;
                border-radius: 0.6rem;
                object-fit: contain;
                border: 1px solid #475569;
                background-color: #020617;
                cursor: zoom-in;
                user-select: none;
                -webkit-user-select: none;
                -webkit-touch-callout: none;
                transition: transform 0.15s ease, border-color 0.15s ease;
            }

            #goods-detail-img:hover {
                border-color: #60a5fa;
                transform: scale(1.02);
            }

            #goods-detail-title {
                margin: 0 0 0.75rem 0;
                font-size: 1.15rem;
                font-weight: 800;
                color: #ffffff;
                line-height: 1.4;
                text-align: center;
            }

            .goods-detail-meta-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
                gap: 0.6rem;
                margin-bottom: 0.85rem;
                padding: 0.7rem;
                background-color: #1e293b;
                border: 1px solid #334155;
                border-radius: 0.5rem;
                font-size: 0.82rem;
            }

            .goods-detail-meta-label {
                display: block;
                font-size: 0.7rem;
                font-weight: 700;
                color: #94a3b8;
                text-transform: uppercase;
                letter-spacing: 0.04em;
                margin-bottom: 0.2rem;
            }

            .goods-detail-section {
                margin-bottom: 0.85rem;
            }

            .goods-detail-desc {
                margin: 0;
                padding: 0.65rem 0.75rem;
                background-color: rgba(15, 23, 42, 0.7);
                border: 1px solid #334155;
                border-radius: 0.5rem;
                font-size: 0.85rem;
                line-height: 1.55;
                color: #e2e8f0;
                white-space: pre-line;
            }

            .goods-detail-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 0.3rem;
            }

            .goods-detail-links {
                display: flex;
                flex-wrap: wrap;
                gap: 0.45rem;
            }

            .goods-detail-link-btn {
                display: inline-flex;
                align-items: center;
                gap: 0.3rem;
                padding: 0.4rem 0.7rem;
                border-radius: 0.45rem;
                background-color: #1d4ed8;
                color: #ffffff;
                border: 1px solid #3b82f6;
                text-decoration: none;
                font-size: 0.78rem;
                font-weight: 700;
                transition: background-color 0.15s ease;
            }

            .goods-detail-link-btn:hover {
                background-color: #2563eb;
            }

            #goods-image-zoom-overlay {
                display: none;
                position: fixed;
                inset: 0;
                background-color: rgba(2, 6, 23, 0.88);
                backdrop-filter: blur(4px);
                z-index: 100050;
                justify-content: center;
                align-items: center;
                padding: 1.5rem;
                box-sizing: border-box;
                user-select: none;
                -webkit-user-select: none;
            }

            #goods-image-zoom-overlay.open {
                display: flex;
            }

            #goods-image-zoom-img {
                max-width: min(92vw, 1100px);
                max-height: 88vh;
                width: auto;
                height: auto;
                border-radius: 0.65rem;
                border: 2px solid #475569;
                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.75);
                object-fit: contain;
                cursor: zoom-out;
                user-select: none;
                -webkit-user-select: none;
                -webkit-touch-callout: none;
            }

            #goods-sticky-filter-bar {
                position: relative;
                z-index: 20;
                background-color: rgba(15, 23, 42, 0.96);
                border: 1px solid #374151;
                padding: 0.55rem 0.75rem;
                margin-top: 0.5rem;
                margin-bottom: 0.75rem;
                border-radius: 0.5rem;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
                box-sizing: border-box;
            }

            .goods-search-row {
                display: flex;
                align-items: center;
                gap: 0.45rem;
                width: 100%;
                box-sizing: border-box;
            }

            #goods-search-row {
                margin-bottom: 0.45rem;
            }

            .goods-search-input {
                flex: 1 1 auto;
                width: 100%;
                min-width: 0;
                padding: 0.36rem 0.65rem;
                border-radius: 0.375rem;
                border: 1px solid #4b5563;
                background-color: #0f172a;
                color: #f8fafc;
                font-size: 0.8rem;
                outline: none;
                box-sizing: border-box;
            }

            .goods-search-input:focus {
                border-color: #60a5fa;
            }

            .goods-case-toggle-btn {
                position: relative;
                flex: 0 0 auto;
                width: 2.15rem;
                height: 2.05rem;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                border-radius: 0.375rem;
                font-size: 0.8rem;
                font-weight: 800;
                letter-spacing: -0.03em;
                cursor: pointer;
                border: 1px solid #4b5563;
                background-color: #1e293b;
                color: #cbd5e1;
                white-space: nowrap;
                box-sizing: border-box;
            }

            .goods-case-toggle-btn:hover {
                background-color: #334155;
                color: #ffffff;
            }

            .goods-case-toggle-btn.active-case {
                background-color: #2563eb;
                border-color: #60a5fa;
                color: #ffffff;
            }

            .goods-case-toggle-btn::after {
                content: attr(data-tooltip);
                position: absolute;
                bottom: calc(100% + 6px);
                right: 0;
                background-color: #020617;
                color: #f8fafc;
                border: 1px solid #475569;
                border-radius: 0.35rem;
                padding: 0.25rem 0.5rem;
                font-size: 0.72rem;
                font-weight: 600;
                letter-spacing: normal;
                white-space: nowrap;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
                opacity: 0;
                pointer-events: none;
                transform: translateY(2px);
                transition: opacity 0.14s ease, transform 0.14s ease;
                z-index: 10020;
            }

            .goods-case-toggle-btn:hover::after,
            .goods-case-toggle-btn:focus-visible::after {
                opacity: 1;
                transform: translateY(0);
            }

            #goods-filter-topbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.5rem;
                flex-wrap: wrap;
            }

            .goods-date-sort-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.6rem;
                flex-wrap: wrap;
                margin-top: 0.45rem;
                padding-top: 0.45rem;
                border-top: 1px dashed #334155;
                font-size: 0.75rem;
                color: #e2e8f0;
            }

            .goods-date-group {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                flex-wrap: wrap;
            }

            .goods-date-input {
                padding: 0.22rem 0.4rem;
                border-radius: 0.3rem;
                border: 1px solid #4b5563;
                background-color: #0f172a;
                color: #f8fafc;
                font-size: 0.75rem;
                white-space: nowrap;
            }

            .goods-sort-group {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                flex-wrap: wrap;
            }

            .goods-sort-select {
                padding: 0.25rem 0.5rem;
                border-radius: 0.3rem;
                border: 1px solid #4b5563;
                background-color: #1e293b;
                color: #f8fafc;
                font-size: 0.75rem;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }

            #goods-filter-dropdown-body {
                margin-top: 0.55rem;
                padding-top: 0.55rem;
                border-top: 1px solid #374151;
            }

            #goods-filter-dropdown-body.hidden-dropdown {
                display: none !important;
            }

            .goods-mode-controls-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.5rem;
                flex-wrap: wrap;
                margin-bottom: 0.5rem;
            }

            .goods-toggle-group {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                flex-wrap: wrap;
            }

            .goods-action-btn {
                padding: 0.3rem 0.65rem;
                border-radius: 0.375rem;
                font-size: 0.75rem;
                font-weight: 700;
                cursor: pointer;
                border: 1px solid #4b5563;
                transition: all 0.15s ease;
                white-space: nowrap;
            }

            #goods-filter-toggle-btn {
                background-color: #1e293b;
                color: #f8fafc;
            }
            #goods-filter-toggle-btn:hover {
                background-color: #334155;
            }

            .goods-reset-all-btn {
                background-color: #991b1b;
                color: #ffffff;
                border-color: #dc2626;
            }
            .goods-reset-all-btn:hover {
                background-color: #b91c1c;
            }

            .goods-reset-current-footer {
                display: flex;
                justify-content: flex-end;
                margin-top: 0.75rem;
                padding-top: 0.5rem;
                border-top: 1px dashed #374151;
            }

            .goods-reset-current-btn {
                background-color: #374151;
                color: #f3f4f6;
                border-color: #6b7280;
            }
            .goods-reset-current-btn:hover {
                background-color: #4b5563;
            }

           #goods-side-trigger-btn {
                position: fixed;
                right: 0;
                top: 50%;
                transform: translateY(-50%);
                z-index: 10000;
                writing-mode: vertical-rl;
                text-orientation: mixed;
                padding: 0.75rem 0.45rem;
                background-color: #1e293b;
                color: #f8fafc;
                border: 1px solid #475569;
                border-right: none;
                border-radius: 0.5rem 0 0 0.5rem;
                box-shadow: -4px 4px 14px rgba(0, 0, 0, 0.55);
                font-size: 0.8rem;
                font-weight: 700;
                cursor: pointer;
                letter-spacing: 0.05em;
                white-space: nowrap;
            }
            #goods-side-trigger-btn:hover {
                background-color: #2563eb;
                border-color: #60a5fa;
            }

            #goods-side-backdrop {
                display: none;
                position: fixed;
                inset: 0;
                background-color: rgba(2, 6, 23, 0.65);
                backdrop-filter: blur(2px);
                z-index: 10001;
            }
            #goods-side-backdrop.open {
                display: block;
            }

            #goods-side-drawer-shell {
                position: fixed;
                top: 0;
                right: -600px;
                width: min(560px, 92vw);
                height: 100vh;
                z-index: 10002;
                transition: right 0.22s ease;
                box-sizing: border-box;
                overflow: visible;
            }
            #goods-side-drawer-shell.open {
                right: 0;
            }

            #goods-side-collapse-btn {
                position: absolute;
                top: 50%;
                left: -1.45rem;
                transform: translateY(-50%);
                z-index: 10003;
                width: 1.45rem;
                height: 4.5rem;
                display: flex;
                align-items: center;
                justify-content: center;
                background-color: #1e293b;
                color: #e2e8f0;
                border: 1px solid #475569;
                border-right: none;
                border-radius: 0.5rem 0 0 0.5rem;
                box-shadow: -3px 0 10px rgba(0, 0, 0, 0.45);
                font-size: 0.9rem;
                font-weight: 800;
                cursor: pointer;
                padding: 0;
            }
            #goods-side-collapse-btn:hover {
                background-color: #2563eb;
                border-color: #60a5fa;
                color: #ffffff;
            }

            #goods-side-drawer {
                width: 100%;
                height: 100%;
                background-color: #0f172a;
                color: #f8fafc;
                border-left: 1px solid #334155;
                box-shadow: -8px 0 24px rgba(0, 0, 0, 0.65);
                padding: 0.9rem 1rem;
                overflow-y: auto;
                box-sizing: border-box;
            }

            #goods-side-drawer-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.5rem;
                padding-bottom: 0.6rem;
                margin-bottom: 0.65rem;
                border-bottom: 1px solid #334155;
                position: sticky;
                top: 0;
                background-color: #0f172a;
                z-index: 2;
            }

            #goods-side-drawer-title {
                font-size: 0.95rem;
                font-weight: 700;
                color: #ffffff;
                white-space: nowrap;
            }

            .goods-drawer-section {
                margin-bottom: 0.75rem;
                padding-bottom: 0.6rem;
                border-bottom: 1px dashed #334155;
            }

            .goods-drawer-section-label {
                font-size: 0.75rem;
                font-weight: 700;
                color: #94a3b8;
                margin-bottom: 0.35rem;
                display: block;
            }

            .goods-drawer-tags-wrap {
                display: flex;
                flex-wrap: wrap;
                gap: 0.35rem;
            }

            .goods-drawer-tags-wrap button {
                white-space: nowrap;
            }

            @media (max-width: 640px) {
                #goods-app-root {
                    font-size: 0.78rem !important;
                }

                #ui-title {
                    font-size: 1.2rem !important;
                    margin-bottom: 0.5rem !important;
                }

                #ui-mode-label, #ui-label-events, #ui-label-items, #ui-label-chars {
                    font-size: 0.72rem !important;
                }

                #goods-app-root button:not(.goods-name-trigger) {
                    font-size: clamp(0.54rem, 2.2vw, 0.65rem);
                    padding: 0.2rem 0.38rem !important;
                }

                #goods-tags-event button,
                #goods-tags-character button,
                #goods-tags-item button,
                .goods-drawer-tags-wrap button {
                    font-size: 0.65rem !important;
                    padding: 0.15rem 0.35rem !important;
                }

                .goods-name-trigger {
                    font-size: clamp(0.54rem, 2.2vw, 0.65rem);
                }

                .goods-table-tag-chip {
                    width: clamp(3.3rem, 15.5vw, 5.2rem);
                    font-size: clamp(0.54rem, 2.2vw, 0.65rem);
                    line-height: 1.35;
                    padding: 0.12rem 0.28rem;
                }

                #goods-app-root table {
                    font-size: 0.72rem !important;
                }

                #goods-table-scroll-wrap th:nth-child(1),
                #goods-table-scroll-wrap td:nth-child(1) {
                    width: 34%;
                }

                #goods-table-scroll-wrap th:nth-child(2),
                #goods-table-scroll-wrap td:nth-child(2) {
                    width: 56px;
                }

                #goods-table-scroll-wrap th:nth-child(3),
                #goods-table-scroll-wrap td:nth-child(3) {
                    width: 38%;
                }

                #goods-table-scroll-wrap th:nth-child(4),
                #goods-table-scroll-wrap td:nth-child(4) {
                    width: 74px;
                }

                #goods-app-root td, #goods-app-root th {
                    padding: 0.35rem 0.22rem !important;
                }

                .goods-thumb-img {
                    max-width: 48px !important;
                    max-height: 64px !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    setupDetailModal();
    setupImageZoomLightbox();
}

function getLocalizedDescription(item) {
    if (!item || !item.description) return '';
    if (typeof item.description === 'string') return item.description;
    if (typeof item.description === 'object') {
        return item.description[goodsActiveLanguage] || item.description.en || item.description.ja || item.description.zh || '';
    }
    return '';
}

function getNormalizedLinks(item) {
    const rawLinks = [];
    if (Array.isArray(item?.links)) {
        item.links.forEach((entry, idx) => {
            if (!entry) return;
            if (typeof entry === 'string') {
                rawLinks.push({
                    url: entry,
                    label: `${getI18n('link_fallback_label')} ${item.links.length > 1 ? idx + 1 : ''}`.trim()
                });
            } else if (typeof entry === 'object' && entry.url) {
                const labelObj = entry.label;
                const label = typeof labelObj === 'object'
                    ? (labelObj[goodsActiveLanguage] || labelObj.en || getI18n('link_fallback_label'))
                    : (labelObj || `${getI18n('link_fallback_label')} ${item.links.length > 1 ? idx + 1 : ''}`.trim());
                rawLinks.push({ url: entry.url, label });
            }
        });
    }
    if (rawLinks.length === 0 && item?.originalUrl) {
        rawLinks.push({
            url: item.originalUrl,
            label: getI18n('link_fallback_label')
        });
    }
    return rawLinks;
}

function setupDetailModal() {
    if (!document.getElementById("goods-detail-backdrop")) {
        const backdrop = document.createElement("div");
        backdrop.id = "goods-detail-backdrop";
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");

        backdrop.innerHTML = `
            <div id="goods-detail-card">
                <button id="goods-detail-close-btn" type="button">✕</button>
                <div id="goods-detail-hero">
                    <img id="goods-detail-img" alt="" draggable="false" />
                </div>
                <h2 id="goods-detail-title"></h2>
                <div class="goods-detail-meta-grid">
                    <div>
                        <span id="goods-detail-date-label" class="goods-detail-meta-label"></span>
                        <span id="goods-detail-date-val"></span>
                    </div>
                    <div>
                        <span id="goods-detail-msrp-label" class="goods-detail-meta-label"></span>
                        <span id="goods-detail-msrp-val"></span>
                    </div>
                </div>
                <div id="goods-detail-desc-section" class="goods-detail-section">
                    <span id="goods-detail-desc-label" class="goods-detail-meta-label"></span>
                    <p id="goods-detail-desc-val" class="goods-detail-desc"></p>
                </div>
                <div id="goods-detail-tags-section" class="goods-detail-section">
                    <span id="goods-detail-tags-label" class="goods-detail-meta-label"></span>
                    <div id="goods-detail-tags-val" class="goods-detail-tags"></div>
                </div>
                <div id="goods-detail-links-section" class="goods-detail-section" style="margin-bottom:0;">
                    <span id="goods-detail-links-label" class="goods-detail-meta-label"></span>
                    <div id="goods-detail-links-val" class="goods-detail-links"></div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) {
                closeGoodsDetailModal();
            }
        });

        document.getElementById("goods-detail-close-btn")?.addEventListener("click", closeGoodsDetailModal);

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && imageZoomMode === 'none') {
                closeGoodsDetailModal();
            }
        });
    }
}

function openGoodsDetailModal(item) {
    if (!item) return;
    setupDetailModal();
    currentDetailModalItem = item;

    const d = goodsDict[goodsActiveLanguage] || goodsDict.en;
    const backdrop = document.getElementById("goods-detail-backdrop");
    const imgEl = document.getElementById("goods-detail-img");
    const titleEl = document.getElementById("goods-detail-title");
    const dateLabelEl = document.getElementById("goods-detail-date-label");
    const dateValEl = document.getElementById("goods-detail-date-val");
    const msrpLabelEl = document.getElementById("goods-detail-msrp-label");
    const msrpValEl = document.getElementById("goods-detail-msrp-val");
    const descSection = document.getElementById("goods-detail-desc-section");
    const descLabelEl = document.getElementById("goods-detail-desc-label");
    const descValEl = document.getElementById("goods-detail-desc-val");
    const tagsLabelEl = document.getElementById("goods-detail-tags-label");
    const tagsValEl = document.getElementById("goods-detail-tags-val");
    const linksLabelEl = document.getElementById("goods-detail-links-label");
    const linksValEl = document.getElementById("goods-detail-links-val");
    const closeBtn = document.getElementById("goods-detail-close-btn");

    const itemName = getLocalizedName(item);

    if (closeBtn) {
        closeBtn.title = getI18n('close_modal');
        closeBtn.setAttribute("aria-label", getI18n('close_modal'));
    }

    if (imgEl) {
        imgEl.style.display = "block";
        applyImageFallback(imgEl, item.pictureUrl, itemName);
        attachZoomHandlersToThumbnail(imgEl, imgEl.dataset.zoomSrc, itemName);
    }

    if (titleEl) titleEl.textContent = itemName;
    if (dateLabelEl) dateLabelEl.textContent = d.header_date;
    if (dateValEl) dateValEl.textContent = item.releaseDate || 'TBD';

    if (msrpLabelEl) msrpLabelEl.textContent = getI18n('msrp_label');
    if (msrpValEl) {
        msrpValEl.textContent = formatMsrpValue(item.msrp);
    }

    const descText = getLocalizedDescription(item);
    if (descLabelEl) descLabelEl.textContent = getI18n('description_label');
    if (descValEl) descValEl.textContent = descText || getI18n('not_available');
    if (descSection) descSection.style.display = "block";

    if (tagsLabelEl) tagsLabelEl.textContent = d.header_tags;
    if (tagsValEl) {
        tagsValEl.innerHTML = (item.tags || []).map(t => {
            const conf = getTagConfig(t);
            return `<span style="background:${conf.bg}; color:${conf.text}; padding: 0.2rem 0.48rem; border-radius: 0.25rem; font-size: 0.72rem; font-weight: 700; white-space: nowrap;">${formatTagWithIcon(t)}</span>`;
        }).join("");
    }

    const links = getNormalizedLinks(item);
    if (linksLabelEl) linksLabelEl.textContent = getI18n('links_label');
    if (linksValEl) {
        linksValEl.innerHTML = "";
        if (links.length === 0) {
            const naSpan = document.createElement("span");
            naSpan.style.color = "#94a3b8";
            naSpan.style.fontSize = "0.82rem";
            naSpan.textContent = getI18n('not_available');
            linksValEl.appendChild(naSpan);
        } else {
            links.forEach(lk => {
                const a = document.createElement("a");
                a.href = lk.url;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                a.className = "goods-detail-link-btn";
                a.textContent = `${lk.label} ↗`;
                linksValEl.appendChild(a);
            });
        }
    }

    if (backdrop) {
        backdrop.classList.add("open");
    }
    renderSimilarGoodsInModal(item);
}

function closeGoodsDetailModal() {
    currentDetailModalItem = null;
    const backdrop = document.getElementById("goods-detail-backdrop");
    if (backdrop) backdrop.classList.remove("open");
}

function setupImageZoomLightbox() {
    if (!document.getElementById("goods-image-zoom-overlay")) {
        const overlay = document.createElement("div");
        overlay.id = "goods-image-zoom-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");

        const zoomImg = document.createElement("img");
        zoomImg.id = "goods-image-zoom-img";
        zoomImg.alt = "";
        zoomImg.draggable = false;

        overlay.appendChild(zoomImg);
        document.body.appendChild(overlay);

        overlay.addEventListener("pointerup", (e) => {
            if (imageZoomMode === 'toggled' && (e.target === overlay || e.target === zoomImg)) {
                closeImageZoom();
            }
        });

        window.addEventListener("pointerup", () => {
            clearImageHoldTimer();
            if (imageZoomMode === 'holding') {
                closeImageZoom();
            }
        });

        window.addEventListener("pointercancel", () => {
            clearImageHoldTimer();
            if (imageZoomMode === 'holding') {
                closeImageZoom();
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && imageZoomMode !== 'none') {
                closeImageZoom();
            }
        });
    }
}

function clearImageHoldTimer() {
    if (imageHoldTimer !== null) {
        clearTimeout(imageHoldTimer);
        imageHoldTimer = null;
    }
}

function openImageZoom(src, alt, mode) {
    const overlay = document.getElementById("goods-image-zoom-overlay");
    const zoomImg = document.getElementById("goods-image-zoom-img");
    if (!overlay || !zoomImg) return;

    const resolvedSrc = (src && String(src).trim()) || GOODS_NOT_AVAILABLE_IMAGE;
    zoomImg.onerror = () => {
        zoomImg.onerror = null;
        zoomImg.src = GOODS_NOT_AVAILABLE_IMAGE;
    };
    zoomImg.src = resolvedSrc;
    zoomImg.alt = alt || "";
    imageZoomMode = mode;
    overlay.classList.add("open");
}

function closeImageZoom() {
    clearImageHoldTimer();
    const overlay = document.getElementById("goods-image-zoom-overlay");
    const zoomImg = document.getElementById("goods-image-zoom-img");
    imageZoomMode = 'none';
    imagePointerDownPos = null;
    if (overlay) overlay.classList.remove("open");
    if (zoomImg) {
        zoomImg.onerror = null;
        zoomImg.removeAttribute("src");
    }
}

function attachZoomHandlersToThumbnail(imgEl, src, alt) {
    if (!imgEl) return;
    const resolvedSrc = (src && String(src).trim()) || GOODS_NOT_AVAILABLE_IMAGE;
    imgEl.dataset.zoomSrc = imgEl.dataset.zoomSrc || resolvedSrc;
    imgEl.dataset.zoomAlt = alt || "";

    if (imgEl.dataset.zoomBound === "true") {
        return;
    }
    imgEl.dataset.zoomBound = "true";
    imgEl.draggable = false;

    imgEl.addEventListener("contextmenu", (e) => {
        e.preventDefault();
    });

    imgEl.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        clearImageHoldTimer();
        imagePointerDownPos = { x: e.clientX, y: e.clientY };

        const currentSrc = imgEl.dataset.zoomSrc || imgEl.currentSrc || resolvedSrc;
        const currentAlt = imgEl.dataset.zoomAlt || alt;

        imageHoldTimer = setTimeout(() => {
            imageHoldTimer = null;
            if (imageZoomMode === 'none') {
                openImageZoom(currentSrc, currentAlt, 'holding');
            }
        }, IMAGE_LONG_HOLD_MS);
    });

    imgEl.addEventListener("pointermove", (e) => {
        if (!imagePointerDownPos || !imageHoldTimer) return;
        const dx = e.clientX - imagePointerDownPos.x;
        const dy = e.clientY - imagePointerDownPos.y;
        if (Math.hypot(dx, dy) > 10) {
            clearImageHoldTimer();
        }
    });

    imgEl.addEventListener("pointerup", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.stopPropagation();
        const wasHolding = imageZoomMode === 'holding';
        const hadPendingHoldTimer = imageHoldTimer !== null;
        clearImageHoldTimer();

        if (wasHolding) {
            closeImageZoom();
            imagePointerDownPos = null;
            return;
        }

        if (hadPendingHoldTimer) {
            const currentSrc = imgEl.dataset.zoomSrc || imgEl.currentSrc || resolvedSrc;
            const currentAlt = imgEl.dataset.zoomAlt || alt;
            if (imageZoomMode === 'toggled') {
                closeImageZoom();
            } else {
                openImageZoom(currentSrc, currentAlt, 'toggled');
            }
        }
        imagePointerDownPos = null;
    });

    imgEl.addEventListener("pointerleave", () => {
        clearImageHoldTimer();
        if (imageZoomMode === 'holding') {
            closeImageZoom();
        }
    });
}

function getDirectChildOfRoot(root, el) {
    let curr = el;
    while (curr && curr.parentElement && curr.parentElement !== root) {
        curr = curr.parentElement;
    }
    return curr && curr.parentElement === root ? curr : null;
}

function findHeaderAnchor(root, tableAnchor) {
    const titleEl = document.getElementById("ui-title");
    const langEl = document.getElementById("lang-btn-en") || document.getElementById("lang-btn-ja") || document.getElementById("lang-btn-zh");

    for (const candidate of [titleEl, langEl]) {
        if (!candidate) continue;
        const directChild = getDirectChildOfRoot(root, candidate);
        if (directChild && directChild !== tableAnchor) {
            return directChild.nextSibling;
        }
    }
    return tableAnchor;
}

function ensureTableScrollWrapper(tableEl) {
    if (!tableEl || !tableEl.parentElement) return;
    if (tableEl.parentElement.id === "goods-table-scroll-wrap") return;

    const wrap = document.createElement("div");
    wrap.id = "goods-table-scroll-wrap";
    tableEl.parentElement.insertBefore(wrap, tableEl);
    wrap.appendChild(tableEl);
}

function setSideDrawerOpen(open) {
    isSideDrawerOpen = Boolean(open);
    const shell = document.getElementById("goods-side-drawer-shell");
    const backdrop = document.getElementById("goods-side-backdrop");
    if (shell) shell.classList.toggle("open", isSideDrawerOpen);
    if (backdrop) backdrop.classList.toggle("open", isSideDrawerOpen);
    if (isSideDrawerOpen) {
        renderSideDrawerControls();
    }
}

function buildDateSortBlock(prefix) {
    const row = document.createElement("div");
    row.className = "goods-date-sort-row";

    const dateGroup = document.createElement("div");
    dateGroup.className = "goods-date-group";

    const dateLabel = document.createElement("span");
    dateLabel.className = "goods-i18n-date-label";
    dateLabel.style.fontWeight = "700";
    dateLabel.style.whiteSpace = "nowrap";

    const fromLabel = document.createElement("span");
    fromLabel.className = "goods-i18n-from-label";
    fromLabel.style.color = "#94a3b8";
    fromLabel.style.whiteSpace = "nowrap";

    const fromInput = document.createElement("input");
    fromInput.id = `${prefix}-date-from`;
    fromInput.type = "date";
    fromInput.className = "goods-date-input";
    fromInput.value = goodsDateFrom;
    fromInput.addEventListener("change", (e) => {
        goodsDateFrom = e.target.value;
        syncInputsFromState();
        renderGoodsTable();
    });

    const toLabel = document.createElement("span");
    toLabel.className = "goods-i18n-to-label";
    toLabel.style.color = "#94a3b8";
    toLabel.style.whiteSpace = "nowrap";

    const toInput = document.createElement("input");
    toInput.id = `${prefix}-date-to`;
    toInput.type = "date";
    toInput.className = "goods-date-input";
    toInput.value = goodsDateTo;
    toInput.addEventListener("change", (e) => {
        goodsDateTo = e.target.value;
        syncInputsFromState();
        renderGoodsTable();
    });

    const clearDatesBtn = document.createElement("button");
    clearDatesBtn.type = "button";
    clearDatesBtn.className = "goods-action-btn goods-i18n-clear-dates";
    clearDatesBtn.style.backgroundColor = "#334155";
    clearDatesBtn.style.color = "#e2e8f0";
    clearDatesBtn.style.padding = "0.2rem 0.45rem";
    clearDatesBtn.onclick = () => {
        goodsDateFrom = '';
        goodsDateTo = '';
        syncInputsFromState();
        renderGoodsTable();
    };

    dateGroup.appendChild(dateLabel);
    dateGroup.appendChild(fromLabel);
    dateGroup.appendChild(fromInput);
    dateGroup.appendChild(toLabel);
    dateGroup.appendChild(toInput);
    dateGroup.appendChild(clearDatesBtn);

    const sortGroup = document.createElement("div");
    sortGroup.className = "goods-sort-group";

    const sortLabel = document.createElement("span");
    sortLabel.className = "goods-i18n-sort-label";
    sortLabel.style.fontWeight = "700";
    sortLabel.style.whiteSpace = "nowrap";

    const sortSelect = document.createElement("select");
    sortSelect.id = `${prefix}-sort-select`;
    sortSelect.className = "goods-sort-select";
    sortSelect.innerHTML = `
        <option value="date_desc"></option>
        <option value="date_asc"></option>
        <option value="name_asc"></option>
    `;
    sortSelect.value = goodsSortOrder;
    sortSelect.addEventListener("change", (e) => {
        goodsSortOrder = e.target.value;
        syncInputsFromState();
        renderGoodsTable();
    });

    sortGroup.appendChild(sortLabel);
    sortGroup.appendChild(sortSelect);

    row.appendChild(dateGroup);
    row.appendChild(sortGroup);
    return row;
}

function buildSearchRow(prefix) {
    const searchRow = document.createElement("div");
    searchRow.className = "goods-search-row";
    if (prefix === "main") searchRow.id = "goods-search-row";

    const searchInput = document.createElement("input");
    searchInput.id = `${prefix}-search-input`;
    searchInput.type = "text";
    searchInput.className = "goods-search-input";
    searchInput.value = goodsSearchQuery;
    searchInput.addEventListener("input", (e) => {
        goodsSearchQuery = e.target.value;
        syncInputsFromState(e.target);
        renderGoodsTable();
    });

    const caseBtn = document.createElement("button");
    caseBtn.id = `${prefix}-case-toggle-btn`;
    caseBtn.type = "button";
    caseBtn.className = "goods-case-toggle-btn";
    caseBtn.innerText = "Aa";
    caseBtn.onclick = () => {
        goodsSearchCaseSensitive = !goodsSearchCaseSensitive;
        updateSearchDateSortLabels();
        renderGoodsTable();
    };

    searchRow.appendChild(searchInput);
    searchRow.appendChild(caseBtn);
    return searchRow;
}

function syncInputsFromState(skipInputEl = null) {
    ["main", "drawer"].forEach(prefix => {
        const sIn = document.getElementById(`${prefix}-search-input`);
        if (sIn && sIn !== skipInputEl && sIn.value !== goodsSearchQuery) {
            sIn.value = goodsSearchQuery;
        }
        const fIn = document.getElementById(`${prefix}-date-from`);
        if (fIn && fIn.value !== goodsDateFrom) fIn.value = goodsDateFrom;

        const tIn = document.getElementById(`${prefix}-date-to`);
        if (tIn && tIn.value !== goodsDateTo) tIn.value = goodsDateTo;

        const sortSel = document.getElementById(`${prefix}-sort-select`);
        if (sortSel && sortSel.value !== goodsSortOrder) sortSel.value = goodsSortOrder;
    });
}

function setupFloatingSideFilter() {
    if (!document.getElementById("goods-side-trigger-btn")) {
        const triggerBtn = document.createElement("button");
        triggerBtn.id = "goods-side-trigger-btn";
        triggerBtn.type = "button";
        triggerBtn.onclick = () => setSideDrawerOpen(!isSideDrawerOpen);
        document.body.appendChild(triggerBtn);
    }

    if (!document.getElementById("goods-side-backdrop")) {
        const backdrop = document.createElement("div");
        backdrop.id = "goods-side-backdrop";
        backdrop.onclick = () => setSideDrawerOpen(false);
        document.body.appendChild(backdrop);
    }

    if (!document.getElementById("goods-side-drawer-shell")) {
        const shell = document.createElement("div");
        shell.id = "goods-side-drawer-shell";

        const collapseBtn = document.createElement("button");
        collapseBtn.id = "goods-side-collapse-btn";
        collapseBtn.type = "button";
        collapseBtn.innerText = "›";
        collapseBtn.onclick = () => setSideDrawerOpen(false);

        const drawer = document.createElement("aside");
        drawer.id = "goods-side-drawer";
        drawer.setAttribute("aria-label", "Goods Filters");

        const header = document.createElement("div");
        header.id = "goods-side-drawer-header";

        const title = document.createElement("span");
        title.id = "goods-side-drawer-title";

        const headerRight = document.createElement("div");
        headerRight.style.display = "inline-flex";
        headerRight.style.gap = "0.4rem";

        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "goods-action-btn goods-reset-all-btn";
        resetBtn.onclick = resetAllFilters;

        headerRight.appendChild(resetBtn);
        header.appendChild(title);
        header.appendChild(headerRight);

        const searchSec = document.createElement("div");
        searchSec.className = "goods-drawer-section";
        searchSec.appendChild(buildSearchRow("drawer"));

        const dateSortSec = document.createElement("div");
        dateSortSec.className = "goods-drawer-section";
        dateSortSec.appendChild(buildDateSortBlock("drawer"));

        const revSec = document.createElement("div");
        revSec.className = "goods-drawer-section";
        revSec.appendChild(buildReverseSearchBlock("drawer"));

        const modeSec = document.createElement("div");
        modeSec.className = "goods-drawer-section";
        modeSec.innerHTML = `
            <div class="goods-mode-controls-row" style="margin-bottom:0;">
                <div class="goods-toggle-group">
                    <button id="drawer-list-whitelist" type="button"></button>
                    <button id="drawer-list-blacklist" type="button"></button>
                </div>
                <div class="goods-toggle-group">
                    <button id="drawer-mode-ALL" type="button"></button>
                    <button id="drawer-mode-ANY" type="button"></button>
                </div>
            </div>
        `;

        const tagsSec = document.createElement("div");
        tagsSec.id = "goods-drawer-tags-container";

        const footerSec = document.createElement("div");
        footerSec.className = "goods-reset-current-footer";
        const resetCurr = document.createElement("button");
        resetCurr.id = "drawer-reset-current-btn";
        resetCurr.type = "button";
        resetCurr.className = "goods-action-btn goods-reset-current-btn";
        resetCurr.onclick = resetCurrentSelectionMode;
        footerSec.appendChild(resetCurr);

        drawer.appendChild(header);
        drawer.appendChild(searchSec);
        drawer.appendChild(dateSortSec);
        drawer.appendChild(revSec);
        drawer.appendChild(modeSec);
        drawer.appendChild(tagsSec);
        drawer.appendChild(footerSec);

        shell.appendChild(collapseBtn);
        shell.appendChild(drawer);
        document.body.appendChild(shell);

        document.getElementById("drawer-list-whitelist")?.addEventListener("click", () => selectListTarget('whitelist'));
        document.getElementById("drawer-list-blacklist")?.addEventListener("click", () => selectListTarget('blacklist'));
        document.getElementById("drawer-mode-ALL")?.addEventListener("click", () => setMatchLogic('ALL'));
        document.getElementById("drawer-mode-ANY")?.addEventListener("click", () => setMatchLogic('ANY'));
    }

    renderSideDrawerControls();
}

function createTagFilterButton(tagKey) {
    const conf = getTagConfig(tagKey);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = getLocalizedTag(tagKey);

    const isWhitelisted = whitelistTags.has(tagKey);
    const isBlacklisted = blacklistTags.has(tagKey);

    let label = formatTagWithIcon(tagKey);
    let bgColor = conf.bg;
    let textColor = conf.text;
    let borderStyle = '1px solid rgba(255, 255, 255, 0.14)';
    let opacityStyle = '1';

    if (isBlacklisted) {
        label = `× ${label}`;
        bgColor = '#4b5563';
        textColor = '#d1d5db';
        opacityStyle = '0.65';
        borderStyle = goodsListTarget === 'blacklist' ? '2px solid #9ca3af' : '1px dashed #9ca3af';
    } else if (isWhitelisted) {
        borderStyle = goodsListTarget === 'whitelist' ? '2px solid #ffffff' : '1px dashed #ffffff';
    }

    btn.innerText = label;
    btn.onclick = () => toggleSelectTag(tagKey);
    btn.style.cssText = `background-color:${bgColor};color:${textColor};border:${borderStyle};opacity:${opacityStyle};border-radius:0.25rem;padding:0.2rem 0.48rem;font-size:0.72rem;font-weight:700;cursor:pointer;white-space:nowrap;`;
    return btn;
}

function buildCollapsibleSubgroupSection(subgroup) {
    ensureSubgroupDefaultsInitialized();
    const isCollapsed = collapsedSubgroups.has(subgroup.key);
    const activeCount = subgroup.tags.filter(t => whitelistTags.has(t) || blacklistTags.has(t)).length;

    const box = document.createElement("div");
    box.className = "goods-subgroup-box";

    const headerBtn = document.createElement("button");
    headerBtn.type = "button";
    headerBtn.className = "goods-subgroup-header";
    headerBtn.setAttribute("aria-expanded", String(!isCollapsed));
    headerBtn.onclick = () => toggleSubgroupCollapse(subgroup.key);

    const titleSpan = document.createElement("span");
    const subIcon = subgroup.icon ? ` ${subgroup.icon}` : '';
    titleSpan.innerText = `${getSubgroupLabel(subgroup.key)}${subIcon}`;

    const metaSpan = document.createElement("span");
    metaSpan.className = "goods-subgroup-meta";
    const countText = activeCount > 0 ? `★${activeCount} · ${subgroup.tags.length}` : `${subgroup.tags.length}`;
    metaSpan.innerText = `${countText} ${isCollapsed ? '▸' : '▾'}`;

    headerBtn.appendChild(titleSpan);
    headerBtn.appendChild(metaSpan);

    const tagsWrap = document.createElement("div");
    tagsWrap.className = `goods-subgroup-tags${isCollapsed ? ' collapsed' : ''}`;

    subgroup.tags.forEach(tagKey => {
        if (ALL_TAGS.includes(tagKey)) {
            tagsWrap.appendChild(createTagFilterButton(tagKey));
        }
    });

    box.appendChild(headerBtn);
    box.appendChild(tagsWrap);
    return box;
}

function renderSideDrawerControls() {
    const d = goodsDict[goodsActiveLanguage] || goodsDict.en;
    const triggerBtn = document.getElementById("goods-side-trigger-btn");
    const drawerTitle = document.getElementById("goods-side-drawer-title");
    const collapseBtn = document.getElementById("goods-side-collapse-btn");
    const resetCurrBtn = document.getElementById("drawer-reset-current-btn");

    const hasDateFilter = Boolean(goodsDateFrom || goodsDateTo) ? 1 : 0;
    const hasSearchFilter = Boolean(goodsSearchQuery.trim()) ? 1 : 0;
    const hasRevFilter = reverseSearchActive ? 1 : 0;
    const totalActive = whitelistTags.size + blacklistTags.size + hasDateFilter + hasSearchFilter + hasRevFilter;

    if (triggerBtn) {
        triggerBtn.innerText = `${getI18n('side_btn')}${totalActive > 0 ? ` (${totalActive})` : ''}`;
    }
    if (drawerTitle) {
        drawerTitle.innerText = `${getI18n('drawer_title')}${totalActive > 0 ? ` (${totalActive})` : ''}`;
    }
    if (collapseBtn) {
        const collapseLabel = getI18n('collapse_sidebar');
        collapseBtn.title = collapseLabel;
        collapseBtn.setAttribute("aria-label", collapseLabel);
    }
    if (resetCurrBtn) {
        const listName = goodsListTarget === 'blacklist' ? d.blacklist : d.whitelist;
        resetCurrBtn.innerText = `${d.reset_current} (${listName})`;
    }

    const wlBtn = document.getElementById("drawer-list-whitelist");
    const blBtn = document.getElementById("drawer-list-blacklist");
    if (wlBtn) {
        const isActive = goodsListTarget === 'whitelist';
        wlBtn.innerText = `${d.whitelist}${whitelistTags.size > 0 ? ` (${whitelistTags.size})` : ''}`;
        wlBtn.style.cssText = `background-color:${isActive ? '#ffffff' : 'transparent'};color:${isActive ? '#000000' : '#d1d5db'};border:${isActive ? '1px solid transparent' : '1px solid #4b5563'};border-radius:0.25rem;padding:0.22rem 0.55rem;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;`;
    }
    if (blBtn) {
        const isActive = goodsListTarget === 'blacklist';
        blBtn.innerText = `${d.blacklist}${blacklistTags.size > 0 ? ` (${blacklistTags.size})` : ''}`;
        blBtn.style.cssText = `background-color:${isActive ? '#dc2626' : 'transparent'};color:${isActive ? '#ffffff' : '#d1d5db'};border:${isActive ? '1px solid transparent' : '1px solid #4b5563'};border-radius:0.25rem;padding:0.22rem 0.55rem;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;`;
    }

    ['ALL', 'ANY'].forEach(logic => {
        const btn = document.getElementById(`drawer-mode-${logic}`);
        if (!btn) return;
        const isActive = goodsMatchLogic === logic;
        btn.innerText = logic === 'ALL' ? d.smode_all : d.smode_any;
        btn.style.cssText = `background-color:${isActive ? '#ffffff' : 'transparent'};color:${isActive ? '#000000' : '#9ca3af'};border:${isActive ? '1px solid transparent' : '1px solid #4b5563'};border-radius:0.25rem;padding:0.22rem 0.55rem;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;`;
    });

    const tagsContainer = document.getElementById("goods-drawer-tags-container");
    if (!tagsContainer) return;
    tagsContainer.innerHTML = "";

    const subgroups = getSubgroupEntries();
    const categories = [
        { label: d.events, cat: 'event' },
        { label: d.items, cat: 'item' },
        { label: d.chars, cat: 'character' }
    ];

    categories.forEach(c => {
        const matchingSubgroups = subgroups.filter(s => s.category === c.cat && s.tags.some(t => ALL_TAGS.includes(t)));
        if (matchingSubgroups.length === 0) return;

        const sec = document.createElement("div");
        sec.className = "goods-drawer-section";

        const lbl = document.createElement("span");
        lbl.className = "goods-drawer-section-label";
        lbl.innerText = c.label;
        sec.appendChild(lbl);

        const list = document.createElement("div");
        list.className = "goods-subgroup-list";
        matchingSubgroups.forEach(sub => list.appendChild(buildCollapsibleSubgroupSection(sub)));
        sec.appendChild(list);

        tagsContainer.appendChild(sec);
    });
}

function setupStickyFilterDropdown() {
    const root = document.getElementById("goods-app-root");
    if (!root) return;

    const tableEl = root.querySelector("table") || document.getElementById("goods-table-body")?.closest("table");
    if (tableEl) {
        ensureTableScrollWrapper(tableEl);
        pruneExtraTableHeaders();
    }

    setupFloatingSideFilter();

    if (document.getElementById("goods-sticky-filter-bar")) return;
    if (!tableEl) return;

    const scrollWrap = document.getElementById("goods-table-scroll-wrap") || tableEl;
    const tableAnchor = getDirectChildOfRoot(root, scrollWrap) || scrollWrap;
    const insertBeforeNode = findHeaderAnchor(root, tableAnchor);

    const stickyBar = document.createElement("div");
    stickyBar.id = "goods-sticky-filter-bar";

    stickyBar.appendChild(buildSearchRow("main"));

    const topBar = document.createElement("div");
    topBar.id = "goods-filter-topbar";

    const toggleBtn = document.createElement("button");
    toggleBtn.id = "goods-filter-toggle-btn";
    toggleBtn.type = "button";
    toggleBtn.className = "goods-action-btn";
    toggleBtn.onclick = toggleFilterDropdown;

    const resetAllBtn = document.createElement("button");
    resetAllBtn.id = "goods-reset-all-btn";
    resetAllBtn.type = "button";
    resetAllBtn.className = "goods-action-btn goods-reset-all-btn";
    resetAllBtn.onclick = resetAllFilters;

    topBar.appendChild(toggleBtn);
    topBar.appendChild(resetAllBtn);
    stickyBar.appendChild(topBar);

    stickyBar.appendChild(buildDateSortBlock("main"));
    stickyBar.appendChild(buildReverseSearchBlock("main"));

    const dropdownBody = document.createElement("div");
    dropdownBody.id = "goods-filter-dropdown-body";
    dropdownBody.className = isFilterDropdownOpen ? "" : "hidden-dropdown";

    const modeRow = document.createElement("div");
    modeRow.className = "goods-mode-controls-row";

    const listToggleGroup = document.createElement("div");
    listToggleGroup.className = "goods-toggle-group";

    const modeLabel = document.getElementById("ui-mode-label");
    if (modeLabel) {
        listToggleGroup.appendChild(modeLabel);
    }

    const whitelistBtn = document.createElement("button");
    whitelistBtn.id = "list-btn-whitelist";
    whitelistBtn.type = "button";
    whitelistBtn.onclick = () => selectListTarget('whitelist');

    const blacklistBtn = document.createElement("button");
    blacklistBtn.id = "list-btn-blacklist";
    blacklistBtn.type = "button";
    blacklistBtn.onclick = () => selectListTarget('blacklist');

    listToggleGroup.appendChild(whitelistBtn);
    listToggleGroup.appendChild(blacklistBtn);

    const matchLogicGroup = document.createElement("div");
    matchLogicGroup.className = "goods-toggle-group";

    const matchAllBtn = document.getElementById("mode-btn-ALL") || document.createElement("button");
    matchAllBtn.id = "mode-btn-ALL";
    matchAllBtn.type = "button";
    matchAllBtn.onclick = () => setMatchLogic('ALL');

    const matchAnyBtn = document.getElementById("mode-btn-ANY") || document.createElement("button");
    matchAnyBtn.id = "mode-btn-ANY";
    matchAnyBtn.type = "button";
    matchAnyBtn.onclick = () => setMatchLogic('ANY');

    const legacyExcludeBtn = document.getElementById("mode-btn-EXCLUDE");
    if (legacyExcludeBtn) legacyExcludeBtn.remove();

    matchLogicGroup.appendChild(matchAllBtn);
    matchLogicGroup.appendChild(matchAnyBtn);

    modeRow.appendChild(listToggleGroup);
    modeRow.appendChild(matchLogicGroup);
    dropdownBody.appendChild(modeRow);

    const tagTargets = [
        document.getElementById("ui-label-events"),
        document.getElementById("goods-tags-event"),
        document.getElementById("ui-label-items"),
        document.getElementById("goods-tags-item"),
        document.getElementById("ui-label-chars"),
        document.getElementById("goods-tags-character")
    ].filter(Boolean);

    const directTagBlocks = [];
    tagTargets.forEach(el => {
        const directChild = getDirectChildOfRoot(root, el);
        if (
            directChild &&
            directChild !== tableAnchor &&
            !directChild.querySelector("#ui-title") &&
            !directChild.querySelector("#lang-btn-en") &&
            !directTagBlocks.includes(directChild)
        ) {
            directTagBlocks.push(directChild);
        }
    });

    directTagBlocks.forEach(block => dropdownBody.appendChild(block));

    Array.from(root.children).forEach(child => {
        if (
            child !== stickyBar &&
            child !== tableAnchor &&
            !child.querySelector("#ui-title") &&
            !child.querySelector("#lang-btn-en") &&
            !child.querySelector("table") &&
            child.innerText.trim() === ""
        ) {
            child.remove();
        }
    });

    const footerDiv = document.createElement("div");
    footerDiv.className = "goods-reset-current-footer";

    const resetCurrentBtn = document.createElement("button");
    resetCurrentBtn.id = "goods-reset-current-btn";
    resetCurrentBtn.type = "button";
    resetCurrentBtn.className = "goods-action-btn goods-reset-current-btn";
    resetCurrentBtn.onclick = resetCurrentSelectionMode;

    footerDiv.appendChild(resetCurrentBtn);
    dropdownBody.appendChild(footerDiv);

    stickyBar.appendChild(dropdownBody);

    root.insertBefore(stickyBar, insertBeforeNode);
}

function toggleFilterDropdown() {
    isFilterDropdownOpen = !isFilterDropdownOpen;
    const body = document.getElementById("goods-filter-dropdown-body");
    if (body) {
        body.classList.toggle("hidden-dropdown", !isFilterDropdownOpen);
    }
    updateFilterHeaderButtons();
}

function updateFilterHeaderButtons() {
    const d = goodsDict[goodsActiveLanguage];
    const toggleBtn = document.getElementById("goods-filter-toggle-btn");
    const resetAllBtns = document.querySelectorAll(".goods-reset-all-btn");
    const resetCurrentBtn = document.getElementById("goods-reset-current-btn");

    const hasDateFilter = Boolean(goodsDateFrom || goodsDateTo) ? 1 : 0;
    const hasSearchFilter = Boolean(goodsSearchQuery.trim()) ? 1 : 0;
    const hasRevFilter = reverseSearchActive ? 1 : 0;
    const totalActive = whitelistTags.size + blacklistTags.size + hasDateFilter + hasSearchFilter + hasRevFilter;
    const arrow = isFilterDropdownOpen ? "▲" : "▼";
    const countBadge = totalActive > 0 ? ` (${totalActive})` : "";

    if (toggleBtn) {
        toggleBtn.innerText = `${d.filter_toggle}${countBadge} ${arrow}`;
    }
    resetAllBtns.forEach(btn => {
        btn.innerText = d.reset_all;
    });
    if (resetCurrentBtn) {
        const currentListName = goodsListTarget === 'blacklist' ? d.blacklist : d.whitelist;
        resetCurrentBtn.innerText = `${d.reset_current} (${currentListName})`;
    }
    renderSideDrawerControls();
}

function updateSearchDateSortLabels() {
    const caseLabel = getI18n('case_sensitive');

    document.querySelectorAll(".goods-search-input:not(.goods-rev-url-input)").forEach(input => {
        input.placeholder = getI18n('search_placeholder');
    });

    document.querySelectorAll(".goods-case-toggle-btn").forEach(btn => {
        btn.innerText = "Aa";
        btn.title = caseLabel;
        btn.setAttribute("data-tooltip", caseLabel);
        btn.setAttribute("aria-label", caseLabel);
        btn.classList.toggle("active-case", goodsSearchCaseSensitive);
    });

    document.querySelectorAll(".goods-i18n-date-label").forEach(el => {
        el.innerText = `${getI18n('date_range_label')}:`;
    });
    document.querySelectorAll(".goods-i18n-from-label").forEach(el => {
        el.innerText = getI18n('date_from');
    });
    document.querySelectorAll(".goods-i18n-to-label").forEach(el => {
        el.innerText = getI18n('date_to');
    });
    document.querySelectorAll(".goods-i18n-clear-dates").forEach(el => {
        el.innerText = getI18n('clear_dates');
    });
    document.querySelectorAll(".goods-i18n-sort-label").forEach(el => {
        el.innerText = `${getI18n('sort_label')}:`;
    });

    document.querySelectorAll(".goods-sort-select").forEach(select => {
        const opts = select.options;
        if (opts[0]) { opts[0].value = 'date_desc'; opts[0].text = getI18n('sort_new_old'); }
        if (opts[1]) { opts[1].value = 'date_asc'; opts[1].text = getI18n('sort_old_new'); }
        if (opts[2]) { opts[2].value = 'name_asc'; opts[2].text = getI18n('sort_name'); }
        select.value = goodsSortOrder;
    });
}

function startGoodsEngine() {
    if (!document.getElementById("goods-app-root")) return;
    injectGoodsStyles();
    setupStickyFilterDropdown();
    const mobileMq = window.matchMedia("(max-width: 640px)");
    const handleBreakpointChange = () => updateTableTagChipAlignment();
    if (mobileMq.addEventListener) {
        mobileMq.addEventListener("change", handleBreakpointChange);
    } else {
        mobileMq.addListener(handleBreakpointChange);
    }
    if (typeof ResizeObserver !== "undefined") {
        const tableWrap = document.getElementById("goods-table-scroll-wrap");
        if (tableWrap) {
            let rafId = null;
            const ro = new ResizeObserver(() => {
                if (rafId !== null) return;
                rafId = requestAnimationFrame(() => {
                    rafId = null;
                    updateTableTagChipAlignment(tableWrap);
                });
            });
            ro.observe(tableWrap);
        }
    }
    fetch('/data/goods.json')
        .then(res => res.json())
        .then(data => {
            goodsInventory = Array.isArray(data) ? data : [];
            selectGoodsLanguage(goodsActiveLanguage);
        })
        .catch(err => {
            console.error("Failed to load /data/goods.json:", err);
            selectGoodsLanguage(goodsActiveLanguage);
        });
}

function updateUI() {
    pruneExtraTableHeaders();

    const d = goodsDict[goodsActiveLanguage];
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
    };
    const setHtml = (id, html) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = html;
    };

    setHtml('ui-title', `${d.title}`);
    setText('ui-mode-label', `${d.mode}:`);

    const wlCount = whitelistTags.size;
    const blCount = blacklistTags.size;
    setText('list-btn-whitelist', `${d.whitelist}${wlCount > 0 ? ` (${wlCount})` : ''}`);
    setText('list-btn-blacklist', `${d.blacklist}${blCount > 0 ? ` (${blCount})` : ''}`);

    setText('mode-btn-ALL', d.smode_all);
    setText('mode-btn-ANY', d.smode_any);

    setText('ui-label-events', d.events);
    setText('ui-label-items', d.items);
    setText('ui-label-chars', d.chars);
    setHtml('th-name', `${d.header_name} ▼`);
    setText('th-pic', d.header_pic);
    setText('th-tags', d.header_tags);
    setHtml('th-date', `${d.header_date} ▼`);

    const thSrc = document.getElementById('th-src');
    if (thSrc) thSrc.remove();

    updateSearchDateSortLabels();
    updateReverseSearchUI();
    updateFilterHeaderButtons();
}

function preserveScrollPosition(callback) {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const tbody = document.getElementById("goods-table-body");
    const table = tbody?.closest("table");
    const prevHeight = table ? table.offsetHeight : 0;

    if (table && prevHeight > 0) {
        table.style.minHeight = `${prevHeight}px`;
    }

    callback();

    requestAnimationFrame(() => {
        window.scrollTo(scrollX, scrollY);
        if (table) {
            table.style.minHeight = "";
        }
    });
}

function syncModeButtonStyles() {
    ['whitelist', 'blacklist'].forEach(target => {
        const btn = document.getElementById(`list-btn-${target}`);
        if (!btn) return;
        const isActive = (goodsListTarget === target);
        btn.style.backgroundColor = isActive ? (target === 'blacklist' ? '#dc2626' : '#ffffff') : 'transparent';
        btn.style.color = isActive ? (target === 'blacklist' ? '#ffffff' : '#000000') : '#d1d5db';
        btn.style.border = isActive ? '1px solid transparent' : '1px solid #4b5563';
        btn.style.borderRadius = '0.25rem';
        btn.style.padding = '0.2rem 0.5rem';
        btn.style.fontSize = '0.75rem';
        btn.style.fontWeight = '700';
        btn.style.cursor = 'pointer';
    });

    ['ALL', 'ANY'].forEach(logic => {
        const btn = document.getElementById(`mode-btn-${logic}`);
        if (!btn) return;
        const isActive = (goodsMatchLogic === logic);
        btn.style.backgroundColor = isActive ? '#ffffff' : 'transparent';
        btn.style.color = isActive ? '#000000' : '#9ca3af';
        btn.style.border = isActive ? '1px solid transparent' : '1px solid #4b5563';
        btn.style.borderRadius = '0.25rem';
        btn.style.padding = '0.2rem 0.5rem';
        btn.style.fontSize = '0.75rem';
        btn.style.fontWeight = '700';
        btn.style.cursor = 'pointer';
    });
}

function selectGoodsLanguage(lang) {
    preserveScrollPosition(() => {
        goodsActiveLanguage = lang;
        localStorage.setItem('soratomo_lang', lang);
        ['en', 'ja', 'zh'].forEach(l => {
            const btn = document.getElementById(`lang-btn-${l}`);
            if (!btn) return;
            btn.style.backgroundColor = (l === lang) ? 'white' : 'transparent';
            btn.style.color = (l === lang) ? 'black' : '#9ca3af';
        });
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();

        const detailBackdrop = document.getElementById("goods-detail-backdrop");
        if (detailBackdrop && detailBackdrop.classList.contains("open") && currentDetailModalItem) {
            openGoodsDetailModal(currentDetailModalItem);
        }
    });
}

function selectListTarget(target) {
    preserveScrollPosition(() => {
        goodsListTarget = target;
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();
    });
}

function setMatchLogic(logic) {
    preserveScrollPosition(() => {
        goodsMatchLogic = logic;
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();
    });
}

function toggleSelectTag(tagKey) {
    preserveScrollPosition(() => {
        if (goodsListTarget === 'blacklist') {
            if (blacklistTags.has(tagKey)) {
                blacklistTags.delete(tagKey);
            } else {
                blacklistTags.add(tagKey);
                whitelistTags.delete(tagKey);
            }
        } else {
            if (whitelistTags.has(tagKey)) {
                whitelistTags.delete(tagKey);
            } else {
                whitelistTags.add(tagKey);
                blacklistTags.delete(tagKey);
            }
        }
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();
    });
}

function resetCurrentSelectionMode() {
    preserveScrollPosition(() => {
        if (goodsListTarget === 'blacklist') {
            blacklistTags.clear();
        } else {
            whitelistTags.clear();
        }
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();
    });
}

function resetAllFilters() {
    preserveScrollPosition(() => {
        whitelistTags.clear();
        blacklistTags.clear();
        goodsSearchQuery = '';
        goodsDateFrom = '';
        goodsDateTo = '';
        clearReverseImageSearch();

        syncInputsFromState();
        syncModeButtonStyles();
        updateUI();
        renderTagSearchBox();
        renderGoodsTable();
    });
}

function getLocalizedName(item) {
    return (item.name && (item.name[goodsActiveLanguage] || item.name['en'])) || 'Unknown Item';
}

function getLocalizedTag(tag) {
    const key = String(tag).toLowerCase();
    return goodsDict[goodsActiveLanguage].tags?.[key] || goodsDict.en.tags?.[key] || tag;
}

function getItemSearchHaystack(item) {
    const parts = [];
    if (item.name && typeof item.name === 'object') {
        Object.values(item.name).forEach(v => { if (v) parts.push(String(v)); });
    }
    if (item.description && typeof item.description === 'object') {
        Object.values(item.description).forEach(v => { if (v) parts.push(String(v)); });
    } else if (typeof item.description === 'string') {
        parts.push(item.description);
    }
    if (item.msrp !== undefined && item.msrp !== null && String(item.msrp).trim() !== '') {
        parts.push(String(item.msrp));
        ['en', 'ja', 'zh'].forEach(lang => {
            parts.push(formatMsrpValue(item.msrp, lang));
        });
    }
    (item.tags || []).forEach(t => {
        parts.push(String(t));
        ['en', 'ja', 'zh'].forEach(lang => {
            const translated = goodsDict?.[lang]?.tags?.[String(t).toLowerCase()];
            if (translated) parts.push(String(translated));
        });
    });
    if (item.releaseDate) parts.push(String(item.releaseDate));
    return parts.join(' \n ');
}

function matchesSearchQuery(item) {
    const raw = goodsSearchQuery.trim();
    if (!raw) return true;

    const tokens = raw.split(/\s+/).filter(Boolean);
    const haystackRaw = getItemSearchHaystack(item);
    const haystack = goodsSearchCaseSensitive ? haystackRaw : haystackRaw.toLowerCase();

    for (const token of tokens) {
        const isNot = token.startsWith('!') && token.length > 1;
        const termRaw = isNot ? token.slice(1) : token;
        const term = goodsSearchCaseSensitive ? termRaw : termRaw.toLowerCase();
        const found = haystack.includes(term);

        if (isNot && found) return false;
        if (!isNot && !found) return false;
    }
    return true;
}

function parseReleaseDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const normalized = dateStr.trim().replace(/[./]/g, '-');
    const match = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (match) {
        const y = Number(match[1]);
        const m = Number(match[2]) - 1;
        const d = Number(match[3]);
        return new Date(y, m, d).getTime();
    }
    const parsed = Date.parse(dateStr);
    return Number.isNaN(parsed) ? null : parsed;
}

function matchesDate(item) {
    if (!goodsDateFrom && !goodsDateTo) return true;
    const itemTs = parseReleaseDate(item.releaseDate);
    if (itemTs === null) return false;

    if (goodsDateFrom) {
        const fromTs = parseReleaseDate(goodsDateFrom);
        if (fromTs !== null && itemTs < fromTs) return false;
    }
    if (goodsDateTo) {
        const toTs = parseReleaseDate(goodsDateTo);
        if (toTs !== null && itemTs > toTs) return false;
    }
    return true;
}

function renderTagSearchBox() {
    const containers = {
        event: document.getElementById("goods-tags-event"),
        character: document.getElementById("goods-tags-character"),
        item: document.getElementById("goods-tags-item")
    };
    Object.values(containers).forEach(c => {
        if (!c) return;
        c.innerHTML = "";
        c.className = "goods-subgroup-list";
    });

    const subgroups = getSubgroupEntries();
    subgroups.forEach(sub => {
        const targetContainer = containers[sub.category] || containers.item;
        if (!targetContainer) return;
        const visibleTags = sub.tags.filter(t => ALL_TAGS.includes(t));
        if (visibleTags.length === 0) return;
        targetContainer.appendChild(buildCollapsibleSubgroupSection({ ...sub, tags: visibleTags }));
    });

    renderSideDrawerControls();
}

function expandSelectedTags(tagSet) {
    return Array.from(tagSet).flatMap(s => {
        if (PARENT_TAG_GROUPS.includes(s)) {
            return ALL_TAGS.filter(t => getTagConfig(t).group === s);
        }
        return [s];
    });
}

function sortFilteredGoods(list) {
    if (reverseSearchActive) {
        return [...list].sort((a, b) => (reverseSearchScoresByItem.get(b) ?? 0) - (reverseSearchScoresByItem.get(a) ?? 0));
    }

    const copy = [...list];
    if (goodsSortOrder === 'name_asc') {
        copy.sort((a, b) => getLocalizedName(a).localeCompare(getLocalizedName(b), goodsActiveLanguage));
    } else if (goodsSortOrder === 'date_asc') {
        copy.sort((a, b) => {
            const ta = parseReleaseDate(a.releaseDate);
            const tb = parseReleaseDate(b.releaseDate);
            if (ta === null && tb === null) return 0;
            if (ta === null) return 1;
            if (tb === null) return -1;
            return ta - tb;
        });
    } else {
        copy.sort((a, b) => {
            const ta = parseReleaseDate(a.releaseDate);
            const tb = parseReleaseDate(b.releaseDate);
            if (ta === null && tb === null) return 0;
            if (ta === null) return 1;
            if (tb === null) return -1;
            return tb - ta;
        });
    }
    return copy;
}

function renderGoodsTable() {
    pruneExtraTableHeaders();
    const tbody = document.getElementById("goods-table-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const expandedBlacklist = expandSelectedTags(blacklistTags);
    const whitelistGroups = Array.from(whitelistTags).map(s =>
        PARENT_TAG_GROUPS.includes(s)
            ? ALL_TAGS.filter(t => getTagConfig(t).group === s)
            : [s]
    );

    let filteredList = goodsInventory.filter(item => {
        const itemTags = item.tags || [];

        if (!matchesSearchQuery(item)) return false;
        if (!matchesDate(item)) return false;

        if (reverseSearchActive) {
            const simScore = reverseSearchScoresByItem.get(item);
            if (typeof simScore !== 'number' || simScore < reverseSearchMinScore) return false;
        }

        if (expandedBlacklist.length > 0) {
            const hasBlacklisted = itemTags.some(t => expandedBlacklist.includes(t));
            if (hasBlacklisted) return false;
        }

        if (whitelistGroups.length > 0) {
            if (goodsMatchLogic === 'ANY') {
                return whitelistGroups.some(group => group.some(t => itemTags.includes(t)));
            } else {
                return whitelistGroups.every(group => group.some(t => itemTags.includes(t)));
            }
        }

        return true;
    });

    filteredList = sortFilteredGoods(filteredList);

    filteredList.forEach(item => {
        const tr = document.createElement("tr");
        tr.style.borderBottom = "1px solid #374151";

        const itemName = getLocalizedName(item);
        const tagsHtml = (item.tags || []).map(t => {
            const conf = getTagConfig(t);
            const fullText = formatTagWithIcon(t);
            const escapedTitle = fullText.replace(/"/g, '&quot;');
            return `<span class="goods-table-tag-chip" title="${escapedTitle}" style="background:${conf.bg}; color:${conf.text};">${fullText}</span>`;
        }).join("");

        const tdName = document.createElement("td");
        tdName.style.cssText = "padding: 0.65rem 0.6rem 0.65rem 0.55rem; font-weight: 700; color: white; vertical-align: middle;";
        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "goods-name-trigger";
        if (reverseSearchActive && reverseSearchScoresByItem.has(item)) {
            const pct = Math.round((reverseSearchScoresByItem.get(item) || 0) * 100);
            nameBtn.textContent = `${itemName} (${pct}%)`;
        } else {
            nameBtn.textContent = itemName;
        }
        nameBtn.addEventListener("click", () => openGoodsDetailModal(item));
        tdName.appendChild(nameBtn);

        const tdPic = document.createElement("td");
        tdPic.style.cssText = "padding: 0.5rem 0.35rem; text-align: center; vertical-align: middle;";
        const imgEl = document.createElement("img");
        imgEl.className = "goods-thumb-img";
        applyImageFallback(imgEl, item.pictureUrl, itemName);
        attachZoomHandlersToThumbnail(imgEl, imgEl.dataset.zoomSrc, itemName);
        tdPic.appendChild(imgEl);

        const tdTags = document.createElement("td");
        tdTags.style.cssText = "padding: 0.55rem 0.45rem; vertical-align: middle;";
        const tagsWrap = document.createElement("div");
        tagsWrap.className = "goods-table-tags-wrap";
        tagsWrap.innerHTML = tagsHtml;
        tdTags.appendChild(tagsWrap);

        const tdDate = document.createElement("td");
        tdDate.style.cssText = "padding: 0.65rem 0.5rem; font-size: 0.82rem; color: #9ca3af; white-space: nowrap; vertical-align: middle;";
        tdDate.textContent = item.releaseDate || 'TBD';

        tr.appendChild(tdName);
        tr.appendChild(tdPic);
        tr.appendChild(tdTags);
        tr.appendChild(tdDate);
        tbody.appendChild(tr);
    });

    updateTableTagChipAlignment(tbody);
    updateFilterHeaderButtons();
}

function updateTableTagChipAlignment(container = document) {
    const chips = Array.from(container.querySelectorAll(".goods-table-tag-chip"));
    if (chips.length === 0) return;
    const overflowStates = chips.map(chip => chip.scrollWidth > chip.clientWidth);
    chips.forEach((chip, i) => {
        chip.classList.toggle("is-overflowing", overflowStates[i]);
    });
}

function sortGoodsTable(columnIndex) {
    reverseSearchActive = false;
    updateReverseSearchUI();
    if (columnIndex === 0) {
        goodsSortOrder = 'name_asc';
    } else if (columnIndex === 3) {
        goodsSortOrder = goodsSortOrder === 'date_desc' ? 'date_asc' : 'date_desc';
    }
    syncInputsFromState();
    renderGoodsTable();
}