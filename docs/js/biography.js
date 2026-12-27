(function () {
  const JSON_URL = '/data/biography.json';
  const STORAGE_KEY = 'soratomo_lang';
  const SESSION_STATE_KEY = 'soratomo_bio_session_v1';
  const DEBUT_TS = new Date(2017, 8, 7).getTime(); // Sept 7, 2017

  const UI_DICT = {
    en: {
      title: 'The Journey of Tokino Sora',
      subtitle: 'Made with the help of @tanv0ltz. Translations might not be accurate.',
      searchPlaceholder: 'Search events, tags, dates... (use !term to exclude)',
      caseSensitive: 'Case Sensitive',
      milestonesOnly: '★ Milestones Only',
      viewTimeline: 'Timeline',
      viewTable: 'Detailed List',
      sortNewest: 'Newest First',
      sortOldest: 'Oldest First',
      modeLabel: 'Filter Mode',
      smode_any: 'Match Any',
      smode_all: 'Match All',
      smode_exclude: 'Exclude',
      dateFrom: 'From',
      dateTo: 'To',
      clearDates: 'Clear',
      resetAll: 'Reset All',
      filtersToggle: 'Filters',
      noEvents: 'No matching events found.',
      sources: 'Sources',
      tagsLabel: 'Tags',
      closeModal: 'Close',
      watchOnYouTube: 'Watch on YouTube',
      preDebutShow: 'Pre-debut ({n})',
      preDebutHide: 'Hide pre-debut ({n})',
      playVideo: 'Play video',
      tags: {
        milestone: 'Milestone',
        life: 'Life',
        debut: 'Debut',
        model: 'Model & Outfits',
        album: 'Music & Releases',
        live: 'Live',
        collab: 'Collab',
        media: 'Media',
        event: 'Event',
        birthday: 'Birthday',
        anniversary: 'Anniversary',
        hololive: 'Hololive',
        subscribers: 'Subscribers',
        games: 'Games',
        others: 'Others'
      }
    },
    ja: {
      title: 'ときのそらのキセキ',
      subtitle: '@tanv0ltz のご協力でお届けしています。翻訳は修正中のため、間違っている可能性があります。',
      searchPlaceholder: 'イベント、タグ、日付を検索（「!」で除外）',
      caseSensitive: '大小文字区別',
      milestonesOnly: '★ マイルストーンのみ',
      viewTimeline: 'タイムライン',
      viewTable: '詳細リスト',
      sortNewest: '新しい順',
      sortOldest: '古い順',
      modeLabel: '検索モード',
      smode_any: 'いずれか一致',
      smode_all: 'すべて一致',
      smode_exclude: '除外',
      dateFrom: '開始',
      dateTo: '終了',
      clearDates: 'クリア',
      resetAll: 'すべてリセット',
      filtersToggle: ' 絞り込み',
      noEvents: '一致するイベントが見つかりませんでした。',
      sources: '出典・リンク',
      tagsLabel: 'タグ',
      closeModal: '閉じる',
      watchOnYouTube: 'YouTubeで見る',
      preDebutShow: 'デビュー前 ({n})',
      preDebutHide: 'デビュー前を隠す ({n})',
      playVideo: '動画を再生',
      tags: {
        milestone: 'マイルストーン',
        life: 'ライフ',
        debut: 'デビュー',
        model: 'モデル・衣装',
        album: '音楽・リリース',
        live: 'ライブ',
        collab: 'コラボ',
        media: 'メディア',
        event: 'イベント',
        birthday: '誕生日',
        anniversary: '記念日',
        hololive: 'ホロライブ',
        subscribers: '登録者数',
        games: 'ゲーム',
        others: 'その他'
      }
    },
    zh: {
      title: '時乃空的活動歷程',
      subtitle: '鳴謝 @tanv0ltz 協力製作。翻譯可能有錯。',
      searchPlaceholder: '搜尋事件、標籤、日期（使用「!」可排除）',
      caseSensitive: '區分大小寫',
      milestonesOnly: '★ 僅顯示里程碑',
      viewTimeline: '時間軸',
      viewTable: '詳細列表',
      sortNewest: '新到舊',
      sortOldest: '舊到新',
      modeLabel: '搜尋模式',
      smode_any: '符合任一',
      smode_all: '符合全部',
      smode_exclude: '排除所選',
      dateFrom: '由',
      dateTo: '至',
      clearDates: '清除',
      resetAll: '全部重設',
      filtersToggle: '篩選',
      noEvents: '找不到符合條件的事件。',
      sources: '相關來源',
      tagsLabel: '標籤',
      closeModal: '關閉',
      watchOnYouTube: '在 YouTube 上觀看',
      preDebutShow: '出道前 ({n})',
      preDebutHide: '隱藏出道前 ({n})',
      playVideo: '播放影片',
      tags: {
        milestone: '里程碑',
        life: '生活',
        debut: '出道',
        model: '模組與服裝',
        album: '音樂與發行',
        live: 'Live',
        collab: '聯動與合作',
        media: '媒體',
        event: '活動',
        birthday: '生日',
        anniversary: '週年紀念',
        hololive: 'Hololive',
        subscribers: '訂閱數',
        games: '遊戲',
        others: '其他'
      }
    }
  };

  const BIO_TAG_COLORS = {
    milestone: { bg: '#ec4899', text: '#ffffff' },
    life: { bg: '#14b8a6', text: '#0f172a' },
    debut: { bg: '#f43f5e', text: '#ffffff' },
    model: { bg: '#8b5cf6', text: '#ffffff' },
    album: { bg: '#7c3aed', text: '#ffffff' },
    live: { bg: '#6366f1', text: '#ffffff' },
    collab: { bg: '#0d9488', text: '#ffffff' },
    media: { bg: '#0284c7', text: '#ffffff' },
    event: { bg: '#06b6d4', text: '#0f172a' },
    birthday: { bg: '#f59e0b', text: '#0f172a' },
    anniversary: { bg: '#eab308', text: '#0f172a' },
    hololive: { bg: '#38bdf8', text: '#0f172a' },
    subscribers: { bg: '#3b82f6', text: '#ffffff' },
    games: { bg: '#10b981', text: '#0f172a' },
    others: { bg: '#64748b', text: '#ffffff' }
  };

  const TAG_CANONICAL_MAP = {
    major_milestone: 'milestone',
    minor_milestone: null,
    life_events: 'life',
    event_appearance: 'event',
    host_mc: 'event',
    tournament: 'event',
    model_upgrade: 'model',
    outfits: 'model',
    sponsors: 'collab',
    original_song: 'album',
    radio_tv_news: 'media',
    magazine_manga_books: 'media',
    game: 'games'
  };

  function loadSessionState() {
    try {
      const raw = sessionStorage.getItem(SESSION_STATE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }

  function saveSessionState(extra = {}) {
    try {
      const scroller = document.getElementById('bio-htl-scroller');
      const payload = {
        view: state.view,
        sort: state.sort,
        searchMode: state.searchMode,
        searchQuery: state.searchQuery,
        caseSensitive: state.caseSensitive,
        milestonesOnly: state.milestonesOnly,
        preDebutExpanded: state.preDebutExpanded,
        dateFrom: state.dateFrom,
        dateTo: state.dateTo,
        selectedTags: Array.from(state.selectedTags),
        isFilterDrawerOpen: state.isFilterDrawerOpen,
        activeYear: state.activeYear,
        timelineScrollLeft: scroller ? scroller.scrollLeft : (state.savedTimelineScrollLeft || 0),
        pageScrollY: window.scrollY || window.pageYOffset || 0,
        ...extra
      };
      sessionStorage.setItem(SESSION_STATE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  const savedSession = loadSessionState();

  let state = {
    lang: ['en', 'ja', 'zh'].includes(localStorage.getItem(STORAGE_KEY))
      ? localStorage.getItem(STORAGE_KEY)
      : 'en',
    view: savedSession.view === 'table' ? 'table' : 'timeline',
    sort: savedSession.sort === 'newest' ? 'newest' : 'oldest',
    searchMode: ['ANY', 'ALL', 'EXCLUDE'].includes(savedSession.searchMode) ? savedSession.searchMode : 'ANY',
    searchQuery: typeof savedSession.searchQuery === 'string' ? savedSession.searchQuery : '',
    caseSensitive: Boolean(savedSession.caseSensitive),
    milestonesOnly: typeof savedSession.milestonesOnly === 'boolean' ? savedSession.milestonesOnly : true,
    preDebutExpanded: Boolean(savedSession.preDebutExpanded),
    dateFrom: typeof savedSession.dateFrom === 'string' ? savedSession.dateFrom : '',
    dateTo: typeof savedSession.dateTo === 'string' ? savedSession.dateTo : '',
    selectedTags: new Set(Array.isArray(savedSession.selectedTags) ? savedSession.selectedTags : []),
    isFilterDrawerOpen: Boolean(savedSession.isFilterDrawerOpen),
    activeYear: savedSession.activeYear || null,
    savedTimelineScrollLeft: Number(savedSession.timelineScrollLeft) || 0,
    savedPageScrollY: Number(savedSession.pageScrollY) || 0,
    shouldRestoreScroll: Boolean(savedSession.timelineScrollLeft || savedSession.pageScrollY),
    activeModalEvent: null,
    events: [],
    allTags: new Set(),
    tagTranslations: {}
  };

  let bootInFlight = false;
  let globalListenersBound = false;
  let saveScrollTimer = null;

  function scheduleSaveSession() {
    if (saveScrollTimer) clearTimeout(saveScrollTimer);
    saveScrollTimer = setTimeout(() => saveSessionState(), 150);
  }

  function t(key, vars = {}) {
    const dict = UI_DICT[state.lang] || UI_DICT.en;
    let str = dict[key] ?? UI_DICT.en[key] ?? key;
    Object.entries(vars).forEach(([k, v]) => {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    });
    return str;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(html || '');
    return (tmp.textContent || tmp.innerText || '').trim();
  }

  function getCanonicalTag(tag) {
    const key = String(tag || '').trim().toLowerCase();
    if (!key || key === '/') return null;
    if (Object.prototype.hasOwnProperty.call(TAG_CANONICAL_MAP, key)) {
      return TAG_CANONICAL_MAP[key];
    }
    return key;
  }

  function getTagConfig(tag) {
    const key = getCanonicalTag(tag);
    return BIO_TAG_COLORS[key] || { bg: '#64748b', text: '#ffffff' };
  }

  function getLocalizedTag(tag) {
    const key = getCanonicalTag(tag);
    if (!key) return '';
    return UI_DICT[state.lang]?.tags?.[key]
      || UI_DICT.en?.tags?.[key]
      || state.tagTranslations?.[key]?.[state.lang]
      || state.tagTranslations?.[key]?.en
      || key;
  }

  function getLocalizedText(field) {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'object') {
      const lang = state.lang;
      if (lang === 'ja') {
        const v = field.ja || field.jp || field.JA || field.JP;
        if (v) return v;
      } else if (lang === 'zh') {
        const v = field.zh || field['zh-tw'] || field['zh-TW'] || field['zh-hant'] || field['zh-Hant'] || field['zh-cn'] || field.ZH;
        if (v) return v;
      } else if (field[lang]) {
        return field[lang];
      }
      return field.en || field.EN || field.ja || field.jp || field.zh || Object.values(field)[0] || '';
    }
    return '';
  }

  function getEventExcerpt(ev) {
    if (Array.isArray(ev.content)) {
      const textBlock = ev.content.find(b => b.type === 'text');
      if (textBlock) return stripHtml(getLocalizedText(textBlock));
    }
    return stripHtml(getLocalizedText(ev.description || ev.mainDescription));
  }

  function parseEventDate(ev) {
    const raw = String(ev?.date || '').trim().replace(/[./]/g, '-');
    if (!raw) return { year: 'Unknown', ts: 0, display: 'TBD' };
    const m = raw.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
    if (m) {
      const y = Number(m[1]);
      const mo = m[2] ? Number(m[2]) : 1;
      const d = m[3] ? Number(m[3]) : 1;
      const ts = new Date(y, mo - 1, d).getTime();
      let display = raw;
      if (ev.precision === 'year' || !m[2]) display = `${m[1]}`;
      else if (ev.precision === 'month' || !m[3]) display = `${m[1]}-${String(mo).padStart(2, '0')}`;
      else display = `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { year: String(y), ts, display };
    }
    const parsed = Date.parse(raw);
    const dt = Number.isNaN(parsed) ? null : new Date(parsed);
    return {
      year: dt ? String(dt.getFullYear()) : 'Unknown',
      ts: dt ? dt.getTime() : 0,
      display: raw
    };
  }

  function isMilestone(ev) {
    if (ev.milestone === true) return true;
    return Array.isArray(ev.tags) && ev.tags.some(tag => {
      const tKey = String(tag).toLowerCase();
      return tKey === 'milestone' || tKey === 'major_milestone';
    });
  }

  function isPreDebut(dateMeta) {
    return dateMeta.ts > 0 && dateMeta.ts < DEBUT_TS;
  }

  function getEventAccent(ev) {
    if (isMilestone(ev)) return '#ec4899';
    const firstTag = (ev.tags || [])[0];
    return firstTag ? getTagConfig(firstTag).bg : '#38bdf8';
  }

  function parseYouTubeStartSeconds(raw) {
    if (!raw) return 0;
    const str = String(raw).trim().toLowerCase();
    if (/^\d+$/.test(str)) return Number(str);
    let total = 0;
    const h = str.match(/(\d+)h/);
    const m = str.match(/(\d+)m/);
    const s = str.match(/(\d+)s/);
    if (h) total += Number(h[1]) * 3600;
    if (m) total += Number(m[1]) * 60;
    if (s) total += Number(s[1]);
    return total;
  }

  function getYouTubeEmbedUrl(url, autoplay = false) {
    if (!url) return '';
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, '');
      let videoId = '';

      if (host === 'youtu.be') {
        videoId = parsed.pathname.slice(1).split('/')[0];
      } else if (host.endsWith('youtube.com')) {
        if (parsed.pathname.startsWith('/embed/')) {
          videoId = parsed.pathname.split('/embed/')[1].split('/')[0];
        } else if (parsed.pathname.startsWith('/live/')) {
          videoId = parsed.pathname.split('/live/')[1].split('/')[0];
        } else if (parsed.pathname.startsWith('/shorts/')) {
          videoId = parsed.pathname.split('/shorts/')[1].split('/')[0];
        } else {
          videoId = parsed.searchParams.get('v') || '';
        }
      }

      if (!videoId) return url;

      const startRaw = parsed.searchParams.get('t') || parsed.searchParams.get('start');
      const startSec = parseYouTubeStartSeconds(startRaw);
      const params = new URLSearchParams();
      if (startSec > 0) params.set('start', String(startSec));
      if (autoplay) params.set('autoplay', '1');
      params.set('rel', '0');

      const qs = params.toString();
      return `https://www.youtube.com/embed/${videoId}${qs ? `?${qs}` : ''}`;
    } catch {
      return url;
    }
  }

  function isYouTubeUrl(url) {
    return typeof url === 'string' && (url.includes('youtube.com') || url.includes('youtu.be'));
  }

  function getYouTubeVideoId(url) {
    if (!url) return '';
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') {
        return parsed.pathname.slice(1).split('/')[0] || '';
      }
      if (host.endsWith('youtube.com')) {
        if (parsed.pathname.startsWith('/embed/')) return parsed.pathname.split('/embed/')[1].split('/')[0] || '';
        if (parsed.pathname.startsWith('/live/')) return parsed.pathname.split('/live/')[1].split('/')[0] || '';
        if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/shorts/')[1].split('/')[0] || '';
        return parsed.searchParams.get('v') || '';
      }
      return '';
    } catch {
      return '';
    }
  }

  function getEventThumbnail(ev) {
    if (Array.isArray(ev.content)) {
      for (const block of ev.content) {
        if (block.type === 'image' && block.url) {
          return { url: block.url, alt: block.alt || '', isVideo: false };
        }
        if (block.type === 'video' && block.url && isYouTubeUrl(block.url)) {
          const vid = getYouTubeVideoId(block.url);
          if (vid) return { url: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`, alt: '', isVideo: true };
        }
      }
    } else {
      const imgs = ev.images || (ev.image ? [ev.image] : []);
      for (const img of imgs) {
        const url = typeof img === 'string' ? img : img?.url;
        if (url) return { url, alt: '', isVideo: false };
      }
      const vids = ev.videos || (ev.video ? [ev.video] : []);
      for (const vid of vids) {
        const url = typeof vid === 'string' ? vid : vid?.url;
        if (url && isYouTubeUrl(url)) {
          const id = getYouTubeVideoId(url);
          if (id) return { url: `https://img.youtube.com/vi/${id}/hqdefault.jpg`, alt: '', isVideo: true };
        }
      }
    }
    return null;
  }

  function renderYouTubeFacadeHtml(url, title) {
    const vid = getYouTubeVideoId(url);
    const embedUrl = getYouTubeEmbedUrl(url, true);
    const thumbUrl = vid ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg` : '';
    return `
      <div class="bio-content-block">
        <div class="bio-video-wrap bio-yt-facade" data-embed-url="${escapeHtml(embedUrl)}" role="button" tabindex="0" aria-label="${escapeHtml(t('playVideo'))}">
          ${thumbUrl ? `<img class="bio-yt-facade-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">` : ''}
          <span class="bio-yt-facade-play" aria-hidden="true">▶</span>
        </div>
        <div style="margin-top:0.4rem;">
          <a class="bio-source-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">▶ ${escapeHtml(t('watchOnYouTube'))} ↗</a>
        </div>
      </div>
    `;
  }

  function buildEventBodyHtml(ev, title) {
    let bodyHtml = '';
    if (Array.isArray(ev.content)) {
      bodyHtml = ev.content.map(block => {
        if (block.type === 'text') return `<div class="bio-content-block">${getLocalizedText(block)}</div>`;
        if (block.type === 'image' && block.url) {
          return `<div class="bio-content-block"><img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt || title)}" loading="lazy" decoding="async"></div>`;
        }
        if (block.type === 'video' && block.url) {
          if (isYouTubeUrl(block.url)) {
            return renderYouTubeFacadeHtml(block.url, title);
          }
          return `<div class="bio-content-block"><video controls preload="none" style="width:100%;border-radius:0.5rem;border:1px solid #334155;"><source src="${escapeHtml(block.url)}" type="video/mp4"></video></div>`;
        }
        return '';
      }).join('');
    } else {
      const imgs = ev.images || (ev.image ? [ev.image] : []);
      imgs.forEach(img => {
        const url = typeof img === 'string' ? img : img?.url;
        if (url) bodyHtml += `<div class="bio-content-block"><img src="${escapeHtml(url)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async"></div>`;
      });
      const vids = ev.videos || (ev.video ? [ev.video] : []);
      vids.forEach(vid => {
        const url = typeof vid === 'string' ? vid : vid?.url;
        if (!url) return;
        if (isYouTubeUrl(url)) {
          bodyHtml += renderYouTubeFacadeHtml(url, title);
        } else {
          bodyHtml += `<div class="bio-content-block"><video controls preload="none" style="width:100%;border-radius:0.5rem;border:1px solid #334155;"><source src="${escapeHtml(url)}" type="video/mp4"></video></div>`;
        }
      });
      const desc = getLocalizedText(ev.description || ev.mainDescription);
      if (desc) bodyHtml += `<div class="bio-content-block">${desc}</div>`;
    }
    return bodyHtml;
  }

  function buildSourcesHtml(ev) {
    if (!Array.isArray(ev.sources) || ev.sources.length === 0) return '';
    return `<span style="font-size:0.75rem;font-weight:700;color:#94a3b8;">${escapeHtml(t('sources'))}:</span>` +
      ev.sources.map(s => `<a class="bio-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">🔗 ${escapeHtml(getLocalizedText(s.label) || s.url)} ↗</a>`).join('');
  }

  function injectStyles() {
    if (document.getElementById('bio-h-styles')) return;
    const style = document.createElement('style');
    style.id = 'bio-h-styles';
    style.textContent = `
      .md-content__inner > h1:first-of-type { display: none; }
      #biography-app { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; color: #f8fafc; font-family: ui-sans-serif, system-ui, sans-serif; }
      .bio-topbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding-bottom: 0.85rem;
        margin-bottom: 0.9rem;
        border-bottom: 1px solid #334155;
      }
      .bio-title {
        margin: 0;
        font-size: 1.85rem;
        font-weight: 800;
        color: #ffffff;
        line-height: 1.25;
        letter-spacing: -0.01em;
      }
      .bio-subtitle {
        margin: 0.2rem 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
      }
      
      .bio-lang-group, .bio-view-switch { display: inline-flex; align-items: center; gap: 0.2rem; background: rgba(15, 23, 42, 0.9); border: 1px solid #475569; border-radius: 0.45rem; padding: 0.2rem; }
      .bio-lang-btn, .bio-switch-btn { border: none; border-radius: 0.3rem; padding: 0.3rem 0.72rem; font-size: 0.76rem; font-weight: 800; cursor: pointer; background: transparent; color: #cbd5e1; white-space: nowrap; transition: background-color 0.15s ease, color 0.15s ease; }
      .bio-lang-btn:hover, .bio-switch-btn:hover { color: #ffffff; background: rgba(255, 255, 255, 0.08); }
      .bio-lang-btn.is-active, .bio-switch-btn.is-active { background: #ffffff; color: #0f172a; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35); }

      .bio-sticky-bar { position: sticky; top: 3.1rem; z-index: 25; background: rgba(15, 23, 42, 0.96); border: 1px solid #374151; border-radius: 0.5rem; padding: 0.55rem 0.75rem; margin-bottom: 0.85rem; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4); }
      .bio-search-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
      .bio-search-input { flex: 1 1 200px; min-width: 140px; padding: 0.36rem 0.65rem; border-radius: 0.375rem; border: 1px solid #4b5563; background: #0f172a; color: #f8fafc; font-size: 0.8rem; outline: none; box-sizing: border-box; }
      .bio-search-input:focus { border-color: #60a5fa; }
      .bio-btn { padding: 0.3rem 0.6rem; border-radius: 0.375rem; font-size: 0.75rem; font-weight: 700; cursor: pointer; border: 1px solid #4b5563; background: #1e293b; color: #e2e8f0; white-space: nowrap; transition: background-color 0.15s ease, border-color 0.15s ease; }
      .bio-btn:hover { background: #334155; color: #ffffff; }
      .bio-btn.is-active { background: #ffffff; color: #000000; border-color: #ffffff; }
      .bio-btn.is-milestone.is-active { background: #ec4899; color: #ffffff; border-color: #f472b6; }
      .bio-btn.is-danger { background: #991b1b; color: #ffffff; border-color: #dc2626; }
      .bio-select { padding: 0.3rem 0.5rem; border-radius: 0.375rem; border: 1px solid #4b5563; background: #1e293b; color: #f8fafc; font-size: 0.75rem; font-weight: 700; cursor: pointer; }

      .bio-filter-drawer { margin-top: 0.55rem; padding-top: 0.55rem; border-top: 1px solid #334155; display: flex; flex-direction: column; gap: 0.55rem; }
      .bio-filter-drawer.is-hidden { display: none; }
      .bio-drawer-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.75rem; color: #cbd5e1; }
      .bio-date-group, .bio-mode-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.32rem; }
      .bio-date-input { padding: 0.22rem 0.45rem; border-radius: 0.3rem; border: 1px solid #4b5563; background: #0f172a; color: #f8fafc; font-size: 0.74rem; color-scheme: dark; }
      .bio-tag-cloud { display: flex; flex-wrap: wrap; gap: 0.32rem; }
      .bio-tag-btn { border-radius: 0.25rem; padding: 0.2rem 0.48rem; font-size: 0.72rem; font-weight: 700; cursor: pointer; border: 1px solid rgba(255, 255, 255, 0.14); white-space: nowrap; }
      .bio-tag-btn.is-selected { border: 2px solid #ffffff; }

      .bio-year-pills { display: flex; gap: 0.32rem; overflow-x: auto; padding-top: 0.45rem; margin-top: 0.45rem; border-top: 1px dashed #334155; scrollbar-width: thin; }
      .bio-year-pill { border: 1px solid #475569; background: #1e293b; color: #cbd5e1; border-radius: 999px; padding: 0.16rem 0.6rem; font-size: 0.72rem; font-weight: 700; cursor: pointer; white-space: nowrap; transition: background-color 0.15s ease, color 0.15s ease; }
      .bio-year-pill:hover { border-color: #38bdf8; color: #f8fafc; }
      .bio-year-pill.is-active { background: #38bdf8; color: #0f172a; border-color: #38bdf8; }

      .bio-htl-shell { position: relative; border: 1px solid #334155; border-radius: 0.65rem; background: #0f172a; overflow: hidden; }
      .bio-htl-nav-btn { position: absolute; top: 50%; transform: translateY(-50%); z-index: 12; width: 34px; height: 52px; border-radius: 0.45rem; border: 1px solid #475569; background: rgba(15, 23, 42, 0.88); color: #f8fafc; font-size: 1.25rem; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45); }
      .bio-htl-nav-btn:hover { background: #2563eb; border-color: #60a5fa; }
      .bio-htl-nav-btn.prev { left: 8px; }
      .bio-htl-nav-btn.next { right: 8px; }

      .bio-htl-scroller {
        overflow-x: auto;
        overflow-y: auto;
        max-height: 75vh;
        padding: 1.5rem 3.5rem;
        scroll-behavior: smooth;
        scrollbar-color: #475569 #0f172a;
        scrollbar-width: thin;
        -webkit-overflow-scrolling: touch;
      }
      .bio-htl-scroller::-webkit-scrollbar { height: 8px; width: 8px; }
      .bio-htl-scroller::-webkit-scrollbar-track { background: #0f172a; }
      .bio-htl-scroller::-webkit-scrollbar-thumb { background: #475569; border-radius: 999px; }

      .bio-htl-track { position: relative; display: flex; align-items: center; min-height: 820px; width: max-content; padding-left: 1rem; padding-right: 3.5rem; }
      .bio-htl-spine { position: absolute; left: 0; right: 16px; top: 50%; height: 2px; background: linear-gradient(90deg, #475569, #60a5fa, #475569); transform: translateY(-50%); pointer-events: none; z-index: 1; }
      .bio-htl-spine::after { content: ''; position: absolute; right: -10px; top: 50%; transform: translateY(-50%); border-top: 6px solid transparent; border-bottom: 6px solid transparent; border-left: 10px solid #60a5fa; }

      .bio-htl-predebut-slot { position: relative; flex: 0 0 auto; width: 120px; height: 820px; z-index: 6; display: flex; align-items: center; justify-content: flex-start; }
      .bio-htl-predebut-btn { position: relative; display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.38rem 0.65rem; border-radius: 999px; border: 1px solid #60a5fa; background: #1e293b; color: #93c5fd; font-size: 0.72rem; font-weight: 800; cursor: pointer; white-space: nowrap; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45); transition: background-color 0.15s ease, color 0.15s ease; }
      .bio-htl-predebut-btn:hover { background: #2563eb; color: #ffffff; }
      .bio-htl-predebut-btn.is-expanded { background: #ec4899; border-color: #f472b6; color: #ffffff; }

      .bio-htl-year-marker { position: relative; flex: 0 0 68px; width: 68px; height: 820px; z-index: 3; }
      .bio-htl-year-tick { position: absolute; left: 50%; top: 50%; width: 2px; height: 22px; background: #60a5fa; transform: translate(-50%, -50%); }
      .bio-htl-year-badge { position: absolute; left: 50%; top: calc(50% + 16px); transform: translateX(-50%); background: #0f172a; border: 1px solid #60a5fa; color: #93c5fd; font-size: 0.72rem; font-weight: 900; padding: 0.12rem 0.42rem; border-radius: 999px; white-space: nowrap; font-variant-numeric: tabular-nums; }

      .bio-htl-node { position: relative; width: 280px; flex: 0 0 280px; height: 820px; z-index: 2; }
      .bio-htl-dot { position: absolute; left: 24px; top: 50%; width: 12px; height: 12px; border-radius: 50%; background: var(--accent, #38bdf8); border: 2px solid #0f172a; transform: translate(-50%, -50%); box-shadow: 0 0 0 2px rgba(255,255,255,0.22); z-index: 4; }
      .bio-htl-stem { position: absolute; left: 24px; width: 2px; background: var(--accent, #64748b); opacity: 0.8; transform: translateX(-50%); z-index: 2; height: var(--stem-h, 36px); }
      .bio-htl-node.is-top .bio-htl-stem { bottom: 50%; }
      .bio-htl-node.is-bottom .bio-htl-stem { top: 50%; }

      .bio-htl-card { position: absolute; left: 10px; right: 14px; display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.75rem 0.8rem; background: #1e293b; border: 1px solid #334155; border-radius: 0.6rem; cursor: pointer; text-align: left; color: #f8fafc; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35); transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease; }
      .bio-htl-node.is-top .bio-htl-card { bottom: calc(50% + var(--stem-h, 36px)); }
      .bio-htl-node.is-bottom .bio-htl-card { top: calc(50% + var(--stem-h, 36px)); }
      .bio-htl-card:hover { border-color: var(--accent, #60a5fa); transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.5); z-index: 10; }

      .bio-htl-card-text { flex: 1 1 auto; min-width: 0; }
      .bio-htl-date { font-size: 0.72rem; font-weight: 800; color: #94a3b8; font-variant-numeric: tabular-nums; margin-bottom: 0.25rem; }
      .bio-htl-title { font-size: 0.86rem; font-weight: 800; color: #ffffff; line-height: 1.35; margin-bottom: 0.3rem; word-break: break-word; }
      .bio-htl-excerpt { font-size: 0.74rem; color: #cbd5e1; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .bio-htl-thumb-wrap {
        position: relative;
        width: 100%;
        height: 96px;
        margin-top: 0.45rem;
        border-radius: 0.4rem;
        overflow: hidden;
        border: 1px solid #334155;
        background: #0f172a;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .bio-htl-thumb {
        max-width: 100%;
        max-height: 100%;
        width: auto;
        height: auto;
        object-fit: contain;
        display: block;
      }

      .bio-htl-thumb-play {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(15, 23, 42, 0.3);
        color: #ffffff;
        font-size: 1.15rem;
        text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
        pointer-events: none;
      }

      .bio-htl-card-badges { display: flex; flex-wrap: wrap; gap: 0.22rem; margin-top: 0.4rem; }

      .bio-htl-circle { flex: 0 0 42px; width: 42px; height: 42px; border-radius: 50%; background: var(--accent, #38bdf8); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 0.78rem; font-weight: 900; border: 3px solid #0f172a; box-shadow: 0 0 0 2px var(--accent, #38bdf8); margin-top: 2px; }
      .bio-chip { display: inline-block; padding: 0.12rem 0.38rem; border-radius: 0.25rem; font-size: 0.65rem; font-weight: 700; white-space: nowrap; }

      .bio-vlist { position: relative; padding: 0.75rem 0 1.5rem 2.2rem; }
      .bio-vlist::before { content: ''; position: absolute; left: 11px; top: 0; bottom: 10px; width: 3px; background: linear-gradient(180deg, #475569, #60a5fa, #475569); border-radius: 999px; }
      .bio-vlist::after { content: ''; position: absolute; left: 6px; bottom: 0; border-left: 6.5px solid transparent; border-right: 6.5px solid transparent; border-top: 11px solid #60a5fa; }

      .bio-vitem { position: relative; margin-bottom: 1.25rem; }
      .bio-vitem-dot { position: absolute; left: -2.2rem; top: 50%; transform: translate(5px, -50%); width: 15px; height: 15px; border-radius: 50%; background: var(--accent, #38bdf8); border: 3px solid #0f172a; box-shadow: 0 0 0 2px var(--accent, #38bdf8); z-index: 2; }
      .bio-vitem-card { background: #0f172a; border: 1px solid #334155; border-left: 4px solid var(--accent, #38bdf8); border-radius: 0.65rem; padding: 1.1rem 1.2rem; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32); }
      .bio-vitem-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.55rem; margin-bottom: 0.45rem; }
      .bio-vitem-date { font-size: 0.8rem; font-weight: 800; color: #93c5fd; font-variant-numeric: tabular-nums; }
      .bio-vitem-title { margin: 0 0 0.65rem; font-size: 1.12rem; font-weight: 800; color: #ffffff; line-height: 1.35; }
      .bio-vitem-body { font-size: 0.88rem; line-height: 1.65; color: #e2e8f0; }

      .bio-empty { text-align: center; padding: 2.5rem 1rem; color: #94a3b8; font-size: 0.9rem; }

      #bio-detail-backdrop { display: none; position: fixed; inset: 0; background: rgba(2, 6, 23, 0.88); z-index: 100040; justify-content: center; align-items: center; padding: 1rem; box-sizing: border-box; overflow-y: auto; }
      #bio-detail-backdrop.open { display: flex; }
      #bio-detail-card { position: relative; width: min(680px, 96vw); max-height: 90vh; overflow-y: auto; background: #0f172a; color: #f8fafc; border: 1px solid #334155; border-radius: 0.75rem; padding: 1.25rem 1.35rem; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75); box-sizing: border-box; -webkit-overflow-scrolling: touch; }
      #bio-detail-close-btn { position: sticky; top: 0; float: right; background: #1e293b; color: #e2e8f0; border: 1px solid #475569; border-radius: 0.375rem; padding: 0.25rem 0.6rem; font-size: 0.85rem; font-weight: 700; cursor: pointer; z-index: 3; }
      #bio-detail-close-btn:hover { background: #dc2626; border-color: #ef4444; color: #ffffff; }
      #bio-detail-date { font-size: 0.8rem; font-weight: 800; color: #93c5fd; margin-bottom: 0.25rem; }
      #bio-detail-title { margin: 0 0 0.65rem 0; font-size: 1.2rem; font-weight: 800; color: #ffffff; line-height: 1.35; padding-right: 2.5rem; }
      #bio-detail-tags { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.85rem; }
      #bio-detail-body { font-size: 0.86rem; line-height: 1.6; color: #e2e8f0; }
      .bio-content-block { margin-bottom: 0.75rem; }
      .bio-content-block img {
        max-width: 100%;
        max-height: 360px;
        width: auto;
        height: auto;
        object-fit: contain;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        display: block;
        cursor: zoom-in;
        transition: opacity 0.15s ease;
      }
      .bio-content-block img:hover { opacity: 0.9; }

      #bio-lightbox-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(2, 6, 23, 0.94);
        z-index: 100060;
        justify-content: center;
        align-items: center;
        padding: 1.5rem;
        box-sizing: border-box;
        cursor: zoom-out;
      }
      #bio-lightbox-backdrop.open { display: flex; }
      #bio-lightbox-img {
        max-width: 96vw;
        max-height: 92vh;
        width: auto;
        height: auto;
        object-fit: contain;
        border-radius: 0.5rem;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85);
      }
      #bio-lightbox-close {
        position: fixed;
        top: 1rem;
        right: 1rem;
        background: #1e293b;
        color: #f8fafc;
        border: 1px solid #475569;
        border-radius: 0.375rem;
        padding: 0.3rem 0.65rem;
        font-size: 0.9rem;
        font-weight: 700;
        cursor: pointer;
        z-index: 100061;
      }
      #bio-lightbox-close:hover { background: #dc2626; border-color: #ef4444; }

      .bio-video-wrap { position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 0.5rem; border: 1px solid #334155; background: #020617; }
      .bio-video-wrap iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .bio-yt-facade { cursor: pointer; display: block; }
      .bio-yt-facade-thumb { position: absolute; inset: 0; width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; object-fit: cover !important; border: none !important; border-radius: 0 !important; cursor: pointer !important; }
      .bio-yt-facade-play {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 56px;
        height: 40px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.25);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.25rem;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
        transition: background-color 0.15s ease, transform 0.15s ease;
        pointer-events: none;
      }
      .bio-yt-facade:hover .bio-yt-facade-play { background: #dc2626; transform: translate(-50%, -50%) scale(1.06); }

      .bio-sources { margin-top: 0.9rem; padding-top: 0.75rem; border-top: 1px solid #334155; display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
      
      #biography-app .bio-title {
        margin: 0 !important;
        font-size: 1.5rem !important;
        font-weight: 800 !important;
        color: #ffffff !important;
        line-height: 1.25 !important;
        letter-spacing: -0.01em;
      }
      #biography-app .bio-subtitle {
        margin: 0.25rem 0 0 !important;
        font-size: 0.85rem !important;
        font-weight: 600 !important;
        color: #cbd5e1 !important;
      }

      #biography-app a.bio-source-link,
      #bio-detail-backdrop a.bio-source-link {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.35rem 0.65rem;
        border-radius: 0.4rem;
        background: #1d4ed8;
        color: #ffffff !important;
        border: 1px solid #3b82f6;
        font-size: 0.76rem;
        font-weight: 700;
        text-decoration: none !important;
      }
      #biography-app a.bio-source-link:hover,
      #bio-detail-backdrop a.bio-source-link:hover {
        background: #2563eb;
        color: #ffffff !important;
      }

      @media (max-width: 640px) {
        #biography-app .bio-title { font-size: 1.2rem !important; margin-bottom: 0.25rem !important; }
        #biography-app .bio-subtitle { font-size: 0.8rem !important; }
        .bio-htl-node { width: 250px; flex: 0 0 250px; }
        .bio-htl-scroller { padding: 1.25rem 2.2rem; }
        .bio-vlist { padding-left: 1.8rem; }
        .bio-vitem-dot { left: -1.8rem; transform: translate(5px, -50%); }
      }
    `;
    document.head.appendChild(style);
  }

  function openLightbox(src, alt) {
    let lb = document.getElementById('bio-lightbox-backdrop');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'bio-lightbox-backdrop';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.innerHTML = `
        <button id="bio-lightbox-close" type="button" aria-label="Close">✕</button>
        <img id="bio-lightbox-img" src="" alt="">
      `;
      document.body.appendChild(lb);
      lb.addEventListener('click', closeLightbox);
      document.getElementById('bio-lightbox-close')?.addEventListener('click', closeLightbox);
    }
    const img = document.getElementById('bio-lightbox-img');
    if (img) {
      img.src = src;
      img.alt = alt || '';
    }
    lb.classList.add('open');
  }

  function closeLightbox() {
    document.getElementById('bio-lightbox-backdrop')?.classList.remove('open');
  }

  function activateYouTubeFacade(facadeEl) {
    if (!facadeEl) return;
    const embedUrl = facadeEl.dataset.embedUrl;
    if (!embedUrl || facadeEl.querySelector('iframe')) return;
    const iframe = document.createElement('iframe');
    iframe.src = embedUrl;
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    facadeEl.classList.remove('bio-yt-facade');
    facadeEl.removeAttribute('role');
    facadeEl.removeAttribute('tabindex');
    facadeEl.innerHTML = '';
    facadeEl.appendChild(iframe);
  }

  function bindGlobalListeners() {
    if (globalListenersBound) return;
    globalListenersBound = true;

    document.addEventListener('click', e => {
      const target = e.target;
      if (!target) return;

      const facade = target.closest('.bio-yt-facade');
      if (facade) {
        e.preventDefault();
        activateYouTubeFacade(facade);
        return;
      }

      if (target.tagName === 'IMG' && target.closest('.bio-content-block') && !target.classList.contains('bio-yt-facade-thumb')) {
        openLightbox(target.src, target.alt);
        return;
      }

      const sourceLink = target.closest('a.bio-source-link');
      if (sourceLink) {
        saveSessionState();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const lb = document.getElementById('bio-lightbox-backdrop');
        if (lb && lb.classList.contains('open')) closeLightbox();
        else closeDetailModal();
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target?.classList?.contains('bio-yt-facade')) {
        e.preventDefault();
        activateYouTubeFacade(e.target);
      }
    });

    window.addEventListener('scroll', scheduleSaveSession, { passive: true });
    window.addEventListener('pagehide', () => saveSessionState());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveSessionState();
    });
  }

  function setupDetailModal() {
    if (!document.getElementById('bio-detail-backdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'bio-detail-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div id="bio-detail-card">
          <button id="bio-detail-close-btn" type="button">✕</button>
          <div id="bio-detail-date"></div>
          <h2 id="bio-detail-title"></h2>
          <div id="bio-detail-tags"></div>
          <div id="bio-detail-body"></div>
          <div id="bio-detail-sources" class="bio-sources" style="display:none;"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', e => { if (e.target === backdrop) closeDetailModal(); });
      document.getElementById('bio-detail-close-btn')?.addEventListener('click', closeDetailModal);
    }
    bindGlobalListeners();
  }

  function openDetailModal(ev) {
    if (!ev) return;
    setupDetailModal();
    state.activeModalEvent = ev;

    const dateMeta = parseEventDate(ev);
    const title = getLocalizedText(ev.title || ev.name);
    const closeBtn = document.getElementById('bio-detail-close-btn');
    const dateEl = document.getElementById('bio-detail-date');
    const titleEl = document.getElementById('bio-detail-title');
    const tagsEl = document.getElementById('bio-detail-tags');
    const bodyEl = document.getElementById('bio-detail-body');
    const sourcesEl = document.getElementById('bio-detail-sources');

    if (closeBtn) { closeBtn.title = t('closeModal'); closeBtn.setAttribute('aria-label', t('closeModal')); }
    if (dateEl) dateEl.textContent = `${isMilestone(ev) ? '★ ' : ''}📅 ${dateMeta.display}`;
    if (titleEl) titleEl.textContent = title;
    if (tagsEl) tagsEl.innerHTML = renderBadgesHtml(ev.tags);

    const bodyHtml = buildEventBodyHtml(ev, title);
    if (bodyEl) bodyEl.innerHTML = bodyHtml || '<span style="color:#94a3b8;">—</span>';

    if (sourcesEl) {
      const sHtml = buildSourcesHtml(ev);
      if (sHtml) {
        sourcesEl.style.display = 'flex';
        sourcesEl.innerHTML = sHtml;
      } else {
        sourcesEl.style.display = 'none';
        sourcesEl.innerHTML = '';
      }
    }

    document.getElementById('bio-detail-backdrop')?.classList.add('open');
  }

  function closeDetailModal() {
    state.activeModalEvent = null;
    document.getElementById('bio-detail-backdrop')?.classList.remove('open');
    const bodyEl = document.getElementById('bio-detail-body');
    if (bodyEl) {
      bodyEl.querySelectorAll('iframe').forEach(f => f.remove());
    }
  }

  function renderBadgesHtml(tags) {
    const seen = new Set();
    return (tags || []).map(tag => {
      const canonical = getCanonicalTag(tag);
      if (!canonical || seen.has(canonical)) return '';
      seen.add(canonical);
      const conf = getTagConfig(canonical);
      return `<span class="bio-chip" style="background:${conf.bg};color:${conf.text};">${escapeHtml(getLocalizedTag(canonical))}</span>`;
    }).join('');
  }

  function getFilteredEvents() {
    const rawQ = state.searchQuery.trim();
    const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];

    const list = state.events.map((ev, idx) => ({
      ev,
      idx,
      dateMeta: parseEventDate(ev),
      milestone: isMilestone(ev)
    })).filter(({ ev, dateMeta, milestone }) => {
      if (state.milestonesOnly && !milestone) return false;
      if (state.dateFrom) {
        const fromTs = parseEventDate({ date: state.dateFrom }).ts;
        if (fromTs && dateMeta.ts < fromTs) return false;
      }
      if (state.dateTo) {
        const toTs = parseEventDate({ date: state.dateTo }).ts;
        if (toTs && dateMeta.ts > toTs) return false;
      }
      if (state.selectedTags.size > 0) {
        const evTags = (ev.tags || []).map(getCanonicalTag).filter(Boolean);
        const sel = Array.from(state.selectedTags);
        const matches = sel.filter(s => evTags.includes(s)).length;
        if (state.searchMode === 'ANY' && matches === 0) return false;
        if (state.searchMode === 'ALL' && matches < sel.length) return false;
        if (state.searchMode === 'EXCLUDE' && matches > 0) return false;
      }
      if (tokens.length > 0) {
        const parts = [dateMeta.display, ev.date || ''];
        if (ev.title && typeof ev.title === 'object') parts.push(...Object.values(ev.title));
        else if (ev.title) parts.push(ev.title);
        if (ev.name && typeof ev.name === 'object') parts.push(...Object.values(ev.name));
        else if (ev.name) parts.push(ev.name);
        if (Array.isArray(ev.content)) {
          ev.content.forEach(b => { if (b.type === 'text') parts.push(b.en || '', b.ja || '', b.jp || '', b.zh || ''); });
        } else {
          if (ev.description && typeof ev.description === 'object') parts.push(...Object.values(ev.description));
          else if (ev.description) parts.push(ev.description);
        }
        (ev.tags || []).forEach(tag => {
          parts.push(tag);
          ['en', 'ja', 'zh'].forEach(l => parts.push(UI_DICT[l]?.tags?.[String(tag).toLowerCase()] || ''));
        });
        const hayRaw = parts.join(' \n ');
        const hay = state.caseSensitive ? hayRaw : hayRaw.toLowerCase();
        for (const tok of tokens) {
          const isNeg = tok.startsWith('!') && tok.length > 1;
          const termRaw = isNeg ? tok.slice(1) : tok;
          const term = state.caseSensitive ? termRaw : termRaw.toLowerCase();
          const found = hay.includes(term);
          if (isNeg && found) return false;
          if (!isNeg && !found) return false;
        }
      }
      return true;
    });

    list.sort((a, b) => state.sort === 'newest' ? b.dateMeta.ts - a.dateMeta.ts : a.dateMeta.ts - b.dateMeta.ts);
    return list;
  }

  function renderShell(root) {
    root.innerHTML = `
      <div class="bio-topbar">
        <div>
          <h2 id="bio-v2-title" class="bio-title"></h2>
          <p id="bio-v2-subtitle" class="bio-subtitle"></p>
        </div>
        <div class="bio-lang-group">
          <button type="button" class="bio-lang-btn" data-lang="en">EN</button>
          <button type="button" class="bio-lang-btn" data-lang="ja">日本語</button>
          <button type="button" class="bio-lang-btn" data-lang="zh">繁中</button>
        </div>
      </div>

      <div id="bio-sticky-bar" class="bio-sticky-bar">
        <div class="bio-search-row">
          <input type="text" id="bio-search-input" class="bio-search-input" value="${escapeHtml(state.searchQuery)}">
          <button type="button" id="bio-case-btn" class="bio-btn" title="Aa">Aa</button>
          <button type="button" id="bio-milestone-btn" class="bio-btn is-milestone"></button>
          <button type="button" id="bio-filter-toggle-btn" class="bio-btn"></button>
          <select id="bio-sort-select" class="bio-select"></select>
          <div class="bio-view-switch" role="group" aria-label="View switch">
            <button type="button" id="bio-view-timeline" class="bio-switch-btn"></button>
            <button type="button" id="bio-view-table" class="bio-switch-btn"></button>
          </div>
        </div>

        <div id="bio-filter-drawer" class="bio-filter-drawer is-hidden">
          <div class="bio-drawer-row">
            <div class="bio-date-group">
              <span id="bio-date-from-lbl"></span>
              <input type="date" id="bio-date-from" class="bio-date-input" value="${escapeHtml(state.dateFrom)}">
              <span id="bio-date-to-lbl"></span>
              <input type="date" id="bio-date-to" class="bio-date-input" value="${escapeHtml(state.dateTo)}">
              <button type="button" id="bio-clear-dates-btn" class="bio-btn"></button>
            </div>
            <div class="bio-mode-group">
              <span id="bio-mode-lbl" style="font-weight:700;"></span>
              <button type="button" class="bio-btn bio-mode-btn" data-mode="ANY"></button>
              <button type="button" class="bio-btn bio-mode-btn" data-mode="ALL"></button>
              <button type="button" class="bio-btn bio-mode-btn" data-mode="EXCLUDE"></button>
              <button type="button" id="bio-reset-all-btn" class="bio-btn is-danger"></button>
            </div>
          </div>
          <div id="bio-tag-cloud" class="bio-tag-cloud"></div>
        </div>

        <div id="bio-year-pills" class="bio-year-pills"></div>
      </div>

      <div id="bio-main-area"></div>
    `;

    root.querySelectorAll('.bio-lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.lang = btn.dataset.lang;
        localStorage.setItem(STORAGE_KEY, state.lang);
        saveSessionState();
        updateView(root);
        if (state.activeModalEvent) openDetailModal(state.activeModalEvent);
      });
    });

    root.querySelector('#bio-search-input')?.addEventListener('input', e => {
      state.searchQuery = e.target.value;
      saveSessionState();
      renderContent(root);
    });
    root.querySelector('#bio-case-btn')?.addEventListener('click', () => { state.caseSensitive = !state.caseSensitive; saveSessionState(); updateView(root); });
    root.querySelector('#bio-milestone-btn')?.addEventListener('click', () => { state.milestonesOnly = !state.milestonesOnly; saveSessionState(); updateView(root); });
    root.querySelector('#bio-filter-toggle-btn')?.addEventListener('click', () => { state.isFilterDrawerOpen = !state.isFilterDrawerOpen; saveSessionState(); syncControls(root); });
    root.querySelector('#bio-sort-select')?.addEventListener('change', e => { state.sort = e.target.value; saveSessionState(); renderContent(root); });
    root.querySelector('#bio-view-timeline')?.addEventListener('click', () => { state.view = 'timeline'; saveSessionState(); updateView(root); });
    root.querySelector('#bio-view-table')?.addEventListener('click', () => { state.view = 'table'; saveSessionState(); updateView(root); });
    root.querySelector('#bio-date-from')?.addEventListener('change', e => { state.dateFrom = e.target.value; saveSessionState(); renderContent(root); });
    root.querySelector('#bio-date-to')?.addEventListener('change', e => { state.dateTo = e.target.value; saveSessionState(); renderContent(root); });
    root.querySelector('#bio-clear-dates-btn')?.addEventListener('click', () => {
      state.dateFrom = '';
      state.dateTo = '';
      const fromEl = root.querySelector('#bio-date-from');
      const toEl = root.querySelector('#bio-date-to');
      if (fromEl) fromEl.value = '';
      if (toEl) toEl.value = '';
      saveSessionState();
      renderContent(root);
    });
    root.querySelectorAll('.bio-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => { state.searchMode = btn.dataset.mode; saveSessionState(); updateView(root); });
    });
    root.querySelector('#bio-reset-all-btn')?.addEventListener('click', () => {
      state.searchQuery = '';
      state.caseSensitive = false;
      state.milestonesOnly = true;
      state.preDebutExpanded = false;
      state.dateFrom = '';
      state.dateTo = '';
      state.selectedTags.clear();
      state.savedTimelineScrollLeft = 0;
      state.savedPageScrollY = 0;
      const sEl = root.querySelector('#bio-search-input');
      const fromEl = root.querySelector('#bio-date-from');
      const toEl = root.querySelector('#bio-date-to');
      if (sEl) sEl.value = '';
      if (fromEl) fromEl.value = '';
      if (toEl) toEl.value = '';
      saveSessionState({ timelineScrollLeft: 0, pageScrollY: 0 });
      updateView(root);
    });
  }

  function syncControls(root) {
    const titleEl = root.querySelector('#bio-v2-title');
    const subEl = root.querySelector('#bio-v2-subtitle');
    const searchEl = root.querySelector('#bio-search-input');
    const caseBtn = root.querySelector('#bio-case-btn');
    const msBtn = root.querySelector('#bio-milestone-btn');
    const ftBtn = root.querySelector('#bio-filter-toggle-btn');
    const drawer = root.querySelector('#bio-filter-drawer');
    const sortSel = root.querySelector('#bio-sort-select');
    const viewTl = root.querySelector('#bio-view-timeline');
    const viewTb = root.querySelector('#bio-view-table');
    const fromLbl = root.querySelector('#bio-date-from-lbl');
    const toLbl = root.querySelector('#bio-date-to-lbl');
    const clearBtn = root.querySelector('#bio-clear-dates-btn');
    const modeLbl = root.querySelector('#bio-mode-lbl');
    const resetBtn = root.querySelector('#bio-reset-all-btn');
    const cloud = root.querySelector('#bio-tag-cloud');

    if (titleEl) titleEl.textContent = t('title');
    if (subEl) subEl.textContent = t('subtitle');
    if (searchEl) searchEl.placeholder = t('searchPlaceholder');

    root.querySelectorAll('.bio-lang-btn').forEach(btn => btn.classList.toggle('is-active', btn.dataset.lang === state.lang));
    if (caseBtn) {
      caseBtn.classList.toggle('is-active', state.caseSensitive);
      caseBtn.title = t('caseSensitive');
    }

    if (msBtn) {
      msBtn.textContent = t('milestonesOnly');
      msBtn.classList.toggle('is-active', state.milestonesOnly);
    }

    const activeCount = state.selectedTags.size + (state.dateFrom || state.dateTo ? 1 : 0);
    if (ftBtn) {
      ftBtn.textContent = `${t('filtersToggle')}${activeCount ? ` (${activeCount})` : ''} ${state.isFilterDrawerOpen ? '▲' : '▼'}`;
      ftBtn.classList.toggle('is-active', state.isFilterDrawerOpen);
    }
    if (drawer) drawer.classList.toggle('is-hidden', !state.isFilterDrawerOpen);

    if (sortSel) {
      sortSel.innerHTML = `
        <option value="oldest" ${state.sort === 'oldest' ? 'selected' : ''}>${escapeHtml(t('sortOldest'))}</option>
        <option value="newest" ${state.sort === 'newest' ? 'selected' : ''}>${escapeHtml(t('sortNewest'))}</option>
      `;
    }

    if (viewTl) {
      viewTl.textContent = t('viewTimeline');
      viewTl.classList.toggle('is-active', state.view === 'timeline');
    }
    if (viewTb) {
      viewTb.textContent = t('viewTable');
      viewTb.classList.toggle('is-active', state.view === 'table');
    }

    if (fromLbl) fromLbl.textContent = t('dateFrom');
    if (toLbl) toLbl.textContent = t('dateTo');
    if (clearBtn) clearBtn.textContent = t('clearDates');
    if (modeLbl) modeLbl.textContent = `${t('modeLabel')}:`;
    if (resetBtn) resetBtn.textContent = t('resetAll');

    root.querySelectorAll('.bio-mode-btn').forEach(btn => {
      const m = btn.dataset.mode;
      btn.textContent = t(`smode_${m.toLowerCase()}`);
      btn.classList.toggle('is-active', state.searchMode === m);
    });

    if (cloud) {
      cloud.innerHTML = '';
      Array.from(state.allTags).sort().forEach(tag => {
        const conf = getTagConfig(tag);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bio-tag-btn${state.selectedTags.has(tag) ? ' is-selected' : ''}`;
        btn.style.backgroundColor = conf.bg;
        btn.style.color = conf.text;
        btn.textContent = getLocalizedTag(tag);
        btn.addEventListener('click', () => {
          if (state.selectedTags.has(tag)) state.selectedTags.delete(tag);
          else state.selectedTags.add(tag);
          saveSessionState();
          updateView(root);
        });
        cloud.appendChild(btn);
      });
    }
  }

  function restoreScrollIfNeeded(scroller) {
    if (!state.shouldRestoreScroll) return;
    state.shouldRestoreScroll = false;
    requestAnimationFrame(() => {
      if (scroller && state.savedTimelineScrollLeft > 0) {
        scroller.scrollLeft = state.savedTimelineScrollLeft;
      }
      if (state.savedPageScrollY > 0) {
        window.scrollTo({ top: state.savedPageScrollY, behavior: 'auto' });
      }
    });
  }

  function renderContent(root) {
    const mainArea = root.querySelector('#bio-main-area');
    const yearPills = root.querySelector('#bio-year-pills');
    if (!mainArea || !yearPills) return;
    const filtered = getFilteredEvents();

    if (filtered.length === 0) {
      yearPills.innerHTML = '';
      mainArea.innerHTML = `<div class="bio-empty">${escapeHtml(t('noEvents'))}</div>`;
      return;
    }

    if (state.view === 'table') {
      yearPills.innerHTML = '';
      yearPills.style.display = 'none';

      const itemsHtml = filtered.map(({ ev, dateMeta, milestone }) => {
        const accent = getEventAccent(ev);
        const title = getLocalizedText(ev.title || ev.name);
        const bodyHtml = buildEventBodyHtml(ev, title);
        const sourcesHtml = buildSourcesHtml(ev);

        return `
          <div class="bio-vitem" style="--accent:${accent};">
            <span class="bio-vitem-dot"></span>
            <div class="bio-vitem-card">
              <div class="bio-vitem-header">
                <span class="bio-vitem-date">${milestone ? '★ ' : ''}📅 ${escapeHtml(dateMeta.display)}</span>
                ${renderBadgesHtml(ev.tags)}
              </div>
              <h3 class="bio-vitem-title">${escapeHtml(title)}</h3>
              ${bodyHtml ? `<div class="bio-vitem-body">${bodyHtml}</div>` : ''}
              ${sourcesHtml ? `<div class="bio-sources">${sourcesHtml}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      mainArea.innerHTML = `<div class="bio-vlist">${itemsHtml}</div>`;
      restoreScrollIfNeeded(null);
      return;
    }

    const preDebutItems = filtered.filter(item => isPreDebut(item.dateMeta));
    const postDebutItems = filtered.filter(item => !isPreDebut(item.dateMeta));
    const visibleItems = state.preDebutExpanded ? filtered : postDebutItems;

    if (visibleItems.length === 0 && preDebutItems.length === 0) {
      yearPills.innerHTML = '';
      mainArea.innerHTML = `<div class="bio-empty">${escapeHtml(t('noEvents'))}</div>`;
      return;
    }

    const years = [];
    const seenYears = new Set();
    visibleItems.forEach(item => {
      if (!seenYears.has(item.dateMeta.year)) {
        seenYears.add(item.dateMeta.year);
        years.push(item.dateMeta.year);
      }
    });
    if (!state.activeYear || !seenYears.has(state.activeYear)) state.activeYear = years[0] || null;

    yearPills.style.display = 'flex';
    yearPills.innerHTML = years.map(y =>
      `<button type="button" class="bio-year-pill${state.activeYear === y ? ' is-active' : ''}" data-year="${escapeHtml(y)}">${escapeHtml(y)}</button>`
    ).join('');

    let trackHtml = '';
    if (preDebutItems.length > 0) {
      const btnLabel = state.preDebutExpanded
        ? `› ${t('preDebutHide', { n: preDebutItems.length })}`
        : `‹ ${t('preDebutShow', { n: preDebutItems.length })}`;
      trackHtml += `
        <div class="bio-htl-predebut-slot">
          <button type="button" id="bio-predebut-toggle" class="bio-htl-predebut-btn${state.preDebutExpanded ? ' is-expanded' : ''}">
            ${escapeHtml(btnLabel)}
          </button>
        </div>
      `;
    }

    let lastYear = null;
    let lastTs = null;
    const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

    visibleItems.forEach(({ ev, dateMeta, milestone }, i) => {
      if (dateMeta.year !== lastYear) {
        trackHtml += `
          <div class="bio-htl-year-marker" data-year-marker="${escapeHtml(dateMeta.year)}">
            <span class="bio-htl-year-tick"></span>
            <span class="bio-htl-year-badge">${escapeHtml(dateMeta.year)}</span>
          </div>
        `;
        lastYear = dateMeta.year;
      }

      const isTop = i % 2 === 0;
      const isClose = lastTs !== null && Math.abs(dateMeta.ts - lastTs) < SIX_MONTHS_MS;
      const stemH = isClose ? (Math.floor(i / 2) % 2 === 0 ? 34 : 112) : 38;
      lastTs = dateMeta.ts;

      const accent = getEventAccent(ev);
      const title = escapeHtml(getLocalizedText(ev.title || ev.name));
      const excerpt = escapeHtml(getEventExcerpt(ev));
      const shortYear = dateMeta.year !== 'Unknown' ? `'${dateMeta.year.slice(-2)}` : '—';
      const circleText = milestone ? `★${shortYear}` : shortYear;
      const thumb = getEventThumbnail(ev);
      const thumbHtml = thumb
        ? `<div class="bio-htl-thumb-wrap">
             <img class="bio-htl-thumb" src="${escapeHtml(thumb.url)}" alt="${escapeHtml(thumb.alt || title)}" loading="lazy" decoding="async">
             ${thumb.isVideo ? '<span class="bio-htl-thumb-play">▶</span>' : ''}
           </div>`
        : '';

      trackHtml += `
        <div class="bio-htl-node ${isTop ? 'is-top' : 'is-bottom'}" data-year="${escapeHtml(dateMeta.year)}" style="--accent:${accent};--stem-h:${stemH}px;">
          <span class="bio-htl-dot"></span>
          <span class="bio-htl-stem"></span>
          <button type="button" class="bio-htl-card" data-idx="${i}">
            <div class="bio-htl-card-text">
              <div class="bio-htl-date">${escapeHtml(dateMeta.display)}</div>
              <div class="bio-htl-title">${title}</div>
              ${excerpt ? `<div class="bio-htl-excerpt">${excerpt}</div>` : ''}
              ${thumbHtml}
              <div class="bio-htl-card-badges">${renderBadgesHtml((ev.tags || []).slice(0, 2))}</div>
            </div>
            <div class="bio-htl-circle">${escapeHtml(circleText)}</div>
          </button>
        </div>
      `;
    });

    mainArea.innerHTML = `
      <div class="bio-htl-shell">
        <button type="button" class="bio-htl-nav-btn prev" id="bio-htl-prev" aria-label="Scroll left">‹</button>
        <div class="bio-htl-scroller" id="bio-htl-scroller">
          <div class="bio-htl-track">
            <div class="bio-htl-spine"></div>
            ${trackHtml}
          </div>
        </div>
        <button type="button" class="bio-htl-nav-btn next" id="bio-htl-next" aria-label="Scroll right">›</button>
      </div>
    `;

    const scroller = mainArea.querySelector('#bio-htl-scroller');
    if (scroller) {
      scroller.addEventListener('scroll', scheduleSaveSession, { passive: true });
    }
    mainArea.querySelector('#bio-htl-prev')?.addEventListener('click', () => scroller?.scrollBy({ left: -560, behavior: 'smooth' }));
    mainArea.querySelector('#bio-htl-next')?.addEventListener('click', () => scroller?.scrollBy({ left: 560, behavior: 'smooth' }));

    mainArea.querySelector('#bio-predebut-toggle')?.addEventListener('click', () => {
      state.preDebutExpanded = !state.preDebutExpanded;
      saveSessionState();
      renderContent(root);
    });

    mainArea.querySelectorAll('.bio-htl-card').forEach(card => {
      card.addEventListener('click', () => openDetailModal(visibleItems[Number(card.dataset.idx)].ev));
    });

    yearPills.querySelectorAll('.bio-year-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const y = pill.dataset.year;
        state.activeYear = y;
        saveSessionState();
        yearPills.querySelectorAll('.bio-year-pill').forEach(p => p.classList.toggle('is-active', p.dataset.year === y));
        const escYear = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(y) : y.replace(/"/g, '\\"');
        const target = mainArea.querySelector(`.bio-htl-year-marker[data-year-marker="${escYear}"]`)
          || mainArea.querySelector(`.bio-htl-node[data-year="${escYear}"]`);
        if (target && scroller) {
          scroller.scrollTo({ left: Math.max(0, target.offsetLeft - 36), behavior: 'smooth' });
        }
      });
    });

    restoreScrollIfNeeded(scroller);
  }

  function updateView(root) {
    syncControls(root);
    renderContent(root);
  }

  async function boot() {
    const root = document.getElementById('biography-app');
    if (!root || bootInFlight) return;
    bootInFlight = true;
    try {
      injectStyles();
      setupDetailModal();
      if (state.events.length === 0) {
        const res = await fetch(JSON_URL, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${JSON_URL}`);
        const data = await res.json();
        state.events = Array.isArray(data) ? data : (data.events || []);
        state.tagTranslations = (!Array.isArray(data) && data.tagTranslations) ? data.tagTranslations : {};
        state.allTags.clear();
        state.events.forEach(ev => (ev.tags || []).forEach(tag => {
          const canonical = getCanonicalTag(tag);
          if (canonical) state.allTags.add(canonical);
        }));
      }
      renderShell(root);
      updateView(root);
    } catch (err) {
      console.error('Failed to load biography data:', err);
      root.innerHTML = `<div class="bio-empty" style="color:#ef4444;">Failed to load ${escapeHtml(JSON_URL)}</div>`;
    } finally {
      bootInFlight = false;
    }
  }

  if (typeof document$ !== 'undefined' && document$.subscribe) {
    document$.subscribe(() => { boot(); });
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
