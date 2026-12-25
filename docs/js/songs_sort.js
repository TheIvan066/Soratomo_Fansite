let allSongs = [];
let songsActiveLanguage = localStorage.getItem('soratomo_lang') || 'en';
let songsViewMode = 'all';
let songsSearchQuery = '';
let songsSortCol = 3;
let songsSortAsc = false;
let albumSortDesc = true;
let selectedAlbumKey = null;
let expandedAlbums = new Set();
let returnSourceSong = null;

const songsDict = {
    en: {
        title: '🎵 Songs Overview',
        search_placeholder: 'Search title, album, or release date...',
        view_all: 'All Songs',
        view_album: 'Album View',
        album_sort_desc: 'Newest First ▼',
        album_sort_asc: 'Oldest First ▲',
        back_to_albums: '← All Albums',
        return_to_song: '↩ Back to {song}',
        viewing_album: 'Album:',
        th_cover: 'Cover',
        th_title: 'Title',
        th_album: 'Album',
        th_date: 'Release Date',
        track_count: '{n} tracks',
        track_count_single: '1 track',
        no_album: 'Singles / Other',
        empty: 'No songs match your search.'
    },
    ja: {
        title: '🎵 楽曲一覧',
        search_placeholder: '曲名・アルバム・リリース日で検索...',
        view_all: '全曲表示',
        view_album: 'アルバム別表示',
        album_sort_desc: '新しい順 ▼',
        album_sort_asc: '古い順 ▲',
        back_to_albums: '← アルバム一覧へ',
        return_to_song: '↩ {song} に戻る',
        viewing_album: 'アルバム:',
        th_cover: 'ジャケット',
        th_title: '曲名',
        th_album: 'アルバム',
        th_date: 'リリース日',
        track_count: '{n}曲',
        track_count_single: '1曲',
        no_album: 'シングル / その他',
        empty: '該当する楽曲が見つかりませんでした。'
    },
    zh: {
        title: '🎵 歌曲一覽',
        search_placeholder: '搜尋歌名、專輯或發售日期...',
        view_all: '所有歌曲',
        view_album: '專輯檢視',
        album_sort_desc: '由新到舊 ▼',
        album_sort_asc: '由舊到新 ▲',
        back_to_albums: '← 返回全部專輯',
        return_to_song: '↩ 返回 {song}',
        viewing_album: '專輯：',
        th_cover: '封面',
        th_title: '曲名',
        th_album: '專輯',
        th_date: '推出日期',
        track_count: '{n} 首歌曲',
        track_count_single: '1 首歌曲',
        no_album: '單曲 / 其他',
        empty: '找不到符合條件的歌曲。'
    }
};

function getFormattedSongTitle(song) {
    const originalTitle = song.title || '';
    if (songsActiveLanguage === 'ja') return originalTitle;
    const translated = song.translations?.[songsActiveLanguage];
    if (translated && translated.toLowerCase() !== originalTitle.toLowerCase()) {
        return `${originalTitle} (${translated})`;
    }
    return originalTitle;
}

function getSongsI18n(key) {
    return (songsDict[songsActiveLanguage] && songsDict[songsActiveLanguage][key]) || songsDict.en[key] || key;
}

function getAlbumKey(albumName) {
    return (!albumName || albumName === 'N/A') ? '__NO_ALBUM__' : albumName;
}

function getAlbumDisplayName(albumKey) {
    return albumKey === '__NO_ALBUM__' ? getSongsI18n('no_album') : albumKey;
}

function ensureSongsLangGroup() {
    const ids = ['songs-lang-en', 'songs-lang-ja', 'songs-lang-zh'];
    const buttons = ids.map(id => document.getElementById(id)).filter(Boolean);
    if (buttons.length === 0) return;

    const first = buttons[0];
    const parent = first.parentElement;
    if (!parent) return;

    let group = parent.classList.contains('songs-lang-group') ? parent : null;
    if (!group) {
        group = document.createElement('div');
        group.className = 'songs-lang-group';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', 'Language');
        parent.insertBefore(group, first);
    } else {
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', 'Language');
    }

    buttons.forEach(btn => {
        if (btn.parentElement !== group) group.appendChild(btn);
    });
}

function injectSongsStyles() {
    if (document.getElementById('songs-custom-styles')) return;
    const style = document.createElement('style');
    style.id = 'songs-custom-styles';
    style.innerHTML = `
        #songs-app-root { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
        #songs-filter-bar {
            background-color: rgba(15, 23, 42, 0.96);
            border: 1px solid #374151;
            padding: 0.6rem 0.75rem;
            margin-bottom: 0.75rem;
            border-radius: 0.5rem;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
        }
        .songs-search-input {
            flex: 1 1 240px;
            min-width: 170px;
            padding: 0.42rem 0.68rem;
            border-radius: 0.375rem;
            border: 1px solid #4b5563;
            background-color: #0f172a;
            color: #f8fafc;
            font-size: 0.88rem;
            outline: none;
            box-sizing: border-box;
        }
        .songs-search-input:focus { border-color: #60a5fa; }
        .songs-view-toggle-group {
            display: inline-flex;
            gap: 0.3rem;
            flex-wrap: wrap;
        }
        .songs-view-btn {
            padding: 0.4rem 0.72rem;
            border-radius: 0.375rem;
            font-size: 0.8rem;
            font-weight: 700;
            cursor: pointer;
            border: 1px solid #4b5563;
            background-color: #1e293b;
            color: #cbd5e1;
            transition: all 0.15s ease;
            white-space: nowrap;
        }
        .songs-view-btn:hover { background-color: #334155; color: #ffffff; }
        .songs-view-btn.active {
            background-color: #ffffff;
            color: #000000;
            border-color: #ffffff;
        }
        #songs-active-album-bar {
            margin-top: 0.55rem;
            padding-top: 0.55rem;
            border-top: 1px solid #334155;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
            font-size: 0.86rem;
        }
        .songs-album-bar-actions {
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            flex-wrap: wrap;
        }
        .songs-album-link-btn {
            background: none;
            border: none;
            padding: 0;
            color: #cbd5e1;
            font: inherit;
            font-weight: 700;
            text-decoration: underline;
            text-decoration-color: rgba(148, 163, 184, 0.45);
            text-underline-offset: 2px;
            cursor: pointer;
            text-align: left;
        }
        .songs-album-link-btn:hover { color: #93c5fd; text-decoration-color: #93c5fd; }
        #songs-table-scroll-wrap {
            width: 100%;
            max-width: 100%;
            overflow-x: auto;
            border-radius: 0.5rem;
        }
        #songs-dashboard-table {
            width: 100%;
            min-width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            font-size: 0.92rem;
        }
        #songs-dashboard-table th {
            padding: 0.65rem 0.65rem;
            background-color: rgba(15, 23, 42, 0.95);
            color: #f8fafc;
            font-weight: 800;
            font-size: 0.88rem;
            text-align: left;
            border-bottom: 2px solid #475569;
            white-space: nowrap;
        }
        #songs-dashboard-table th:nth-child(1), #songs-dashboard-table td:nth-child(1) { width: 80px; text-align: center; }
        #songs-dashboard-table th:nth-child(2), #songs-dashboard-table td:nth-child(2) { width: 46%; }
        #songs-dashboard-table th:nth-child(3), #songs-dashboard-table td:nth-child(3) { width: 28%; }
        #songs-dashboard-table th:nth-child(4), #songs-dashboard-table td:nth-child(4) { width: 124px; }
        #songs-dashboard-table td {
            padding: 0.58rem 0.65rem;
            border-bottom: 1px solid #374151;
            vertical-align: middle;
            font-weight: 600;
            color: #f8fafc;
            word-break: break-word;
        }
        #songs-dashboard-table tbody tr:hover { background-color: rgba(30, 41, 59, 0.6); }
        #songs-dashboard-table tbody tr.song-row-return-highlight {
            background-color: rgba(59, 130, 246, 0.25);
            outline: 1px solid rgba(147, 197, 253, 0.75);
        }
        .song-title-link {
            color: #f8fafc;
            font-weight: 700;
            font-size: 0.94rem;
            text-decoration: underline;
            text-decoration-color: rgba(148, 163, 184, 0.45);
            text-underline-offset: 3px;
            transition: color 0.15s ease;
        }
        .song-title-link:hover { color: #93c5fd; text-decoration-color: #93c5fd; }
        .song-cover-img, .album-cover-thumb {
            object-fit: cover;
            border-radius: 0.375rem;
            border: 1px solid #475569;
            cursor: zoom-in;
            transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .song-cover-img {
            width: 84px;
            height: 84px;
            display: block;
            margin: 0 auto;
        }
        .album-cover-thumb {
            width: 75px;
            height: 75px;
            flex-shrink: 0;
        }
        .song-cover-img:hover, .album-cover-thumb:hover {
            transform: scale(1.05);
            border-color: #93c5fd;
        }

        .songs-lang-group,
        [data-songs-lang-bar] {
            display: inline-flex !important;
            align-items: center !important;
            gap: 0.25rem !important;
            padding: 0.22rem !important;
            border-radius: 0.5rem !important;
            background-color: #0f172a !important;
            border: 1px solid #475569 !important;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35) !important;
        }

        .songs-lang-group button,
        [id^="songs-lang-"] {
            appearance: none !important;
            background-color: transparent !important;
            color: #9ca3af !important;
            border: 1px solid transparent !important;
            border-radius: 0.375rem !important;
            padding: 0.28rem 0.65rem !important;
            font-size: 0.8rem !important;
            font-weight: 700 !important;
            line-height: 1.2 !important;
            cursor: pointer !important;
            white-space: nowrap !important;
            transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease !important;
        }

        .songs-lang-group button:hover,
        [id^="songs-lang-"]:hover {
            background-color: #1e293b !important;
            color: #f8fafc !important;
            border-color: #64748b !important;
        }

        .songs-lang-group button[aria-pressed="true"],
        [id^="songs-lang-"].is-active {
            background-color: #ffffff !important;
            color: #000000 !important;
            border-color: #ffffff !important;
        }

        .album-card {
            border: 1px solid #334155;
            border-radius: 0.5rem;
            background-color: rgba(15, 23, 42, 0.85);
            margin-bottom: 0.65rem;
            overflow: hidden;
        }
        .album-header-row {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            padding: 0.7rem 0.85rem;
            background-color: rgba(30, 41, 59, 0.7);
            color: #f8fafc;
            cursor: pointer;
            transition: background-color 0.15s ease;
            user-select: none;
            box-sizing: border-box;
        }
        .album-header-row:hover { background-color: rgba(51, 65, 85, 0.78); }
        .album-header-left {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            min-width: 0;
            flex: 1;
        }
        .album-title-btn {
            background: none;
            border: none;
            padding: 0;
            font-size: 1.02rem;
            font-weight: 800;
            color: #ffffff;
            line-height: 1.3;
            cursor: pointer;
            text-align: left;
            text-decoration: underline;
            text-decoration-color: rgba(148, 163, 184, 0.35);
            text-underline-offset: 3px;
        }
        .album-title-btn:hover { color: #93c5fd; text-decoration-color: #93c5fd; }
        .album-meta-text {
            font-size: 0.8rem;
            color: #94a3b8;
            font-weight: 600;
            margin-top: 0.1rem;
        }
        .album-chevron {
            display: inline-block;
            color: #cbd5e1;
            font-size: 1rem;
            font-weight: 800;
            padding: 0 0.25rem;
            flex-shrink: 0;
            transition: transform 0.2s ease, color 0.15s ease;
        }
        .album-header-row:hover .album-chevron { color: #ffffff; }
        .album-card.expanded .album-chevron { transform: rotate(180deg); }
        .album-tracks-wrap {
            display: none;
            border-top: 1px solid #334155;
        }
        .album-card.expanded .album-tracks-wrap { display: block; }
        .album-tracks-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.9rem;
        }
        .album-tracks-table td {
            padding: 0.58rem 0.85rem;
            border-bottom: 1px solid #1e293b;
            color: #f8fafc;
            font-weight: 600;
        }
        .album-tracks-table tr:last-child td { border-bottom: none; }
        .album-tracks-table tr:hover { background-color: rgba(30, 41, 59, 0.45); }

        #cover-lightbox-backdrop {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 1.25rem;
            background: rgba(2, 6, 23, 0.86);
            backdrop-filter: blur(4px);
        }
        #cover-lightbox-backdrop.open { display: flex; }
        #cover-lightbox-card {
            position: relative;
            max-width: min(92vw, 840px);
            max-height: 90vh;
            background: #0f172a;
            border: 1px solid #475569;
            border-radius: 0.65rem;
            padding: 0.75rem;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
        }
        #cover-lightbox-img {
            max-width: 100%;
            max-height: calc(90vh - 5rem);
            object-fit: contain;
            border-radius: 0.4rem;
            display: block;
        }
        #cover-lightbox-caption {
            font-size: 0.88rem;
            font-weight: 700;
            color: #e2e8f0;
            text-align: center;
            word-break: break-word;
        }
        #cover-lightbox-close {
            position: absolute;
            top: 0.45rem;
            right: 0.45rem;
            width: 2rem;
            height: 2rem;
            border-radius: 9999px;
            border: 1px solid #475569;
            background: rgba(15, 23, 42, 0.92);
            color: #f8fafc;
            font-size: 1rem;
            font-weight: 800;
            cursor: pointer;
        }
        #cover-lightbox-close:hover { background: #334155; }

        @media (max-width: 640px) {
            #songs-ui-title { font-size: 1.2rem !important; }
            #songs-dashboard-table { font-size: 0.84rem; }
            .song-title-link { font-size: 0.86rem; }
            .album-title-btn { font-size: 0.92rem; }
            .song-cover-img { width: 69px; height: 69px; }
            .album-cover-thumb { width: 63px; height: 63px; }
        }
    `;
    document.head.appendChild(style);
}

function ensureLightbox() {
    if (document.getElementById('cover-lightbox-backdrop')) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'cover-lightbox-backdrop';
    backdrop.innerHTML = `
        <div id="cover-lightbox-card" role="dialog" aria-modal="true">
            <button id="cover-lightbox-close" type="button" aria-label="Close">✕</button>
            <img id="cover-lightbox-img" alt="">
            <div id="cover-lightbox-caption"></div>
        </div>
    `;
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeCoverLightbox();
    });
    backdrop.querySelector('#cover-lightbox-close').addEventListener('click', closeCoverLightbox);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeCoverLightbox();
    });
    document.body.appendChild(backdrop);
}

function openCoverLightbox(src, caption) {
    ensureLightbox();
    const backdrop = document.getElementById('cover-lightbox-backdrop');
    const img = document.getElementById('cover-lightbox-img');
    const cap = document.getElementById('cover-lightbox-caption');
    img.src = src;
    img.alt = caption || '';
    cap.textContent = caption || '';
    backdrop.classList.add('open');
}

function closeCoverLightbox() {
    const backdrop = document.getElementById('cover-lightbox-backdrop');
    if (backdrop) backdrop.classList.remove('open');
}

function normalizeDateForSort(dateStr) {
    if (!dateStr) return '0000/00/00';
    let clean = String(dateStr).trim().replace(/-/g, '/');
    if (/^\d{3}\//.test(clean)) clean = '2' + clean;
    return clean;
}

function getAlbumLatestDateMap(songs) {
    const latestMap = new Map();
    songs.forEach(song => {
        const key = getAlbumKey(song.album);
        const d = normalizeDateForSort(song.releaseDate);
        const current = latestMap.get(key);
        if (!current || d > current) latestMap.set(key, d);
    });
    return latestMap;
}

function getFilteredSongs() {
    const q = songsSearchQuery.trim().toLowerCase();
    return allSongs.filter(song => {
        if (!q) return true;
        const formattedTitle = getFormattedSongTitle(song).toLowerCase();
        const album = (song.album || '').toLowerCase();
        const date = (song.releaseDate || '').toLowerCase();
        const en = (song.translations?.en || '').toLowerCase();
        const zh = (song.translations?.zh || '').toLowerCase();
        return formattedTitle.includes(q) || song.title.toLowerCase().includes(q) || en.includes(q) || zh.includes(q) || album.includes(q) || date.includes(q);
    });
}

function sortSongsTable(columnIndex) {
    if (songsSortCol === columnIndex) {
        songsSortAsc = !songsSortAsc;
    } else {
        songsSortCol = columnIndex;
        songsSortAsc = columnIndex !== 3;
    }
    updateSongsUI();
    renderSongsView();
}

function toggleAlbumSortOrder() {
    albumSortDesc = !albumSortDesc;
    updateSongsUI();
    renderSongsView();
}

function openAlbumView(albumKey, sourceSong = null) {
    selectedAlbumKey = albumKey;
    expandedAlbums.add(albumKey);
    returnSourceSong = sourceSong ? { ...sourceSong, albumKey } : null;
    const url = new URL(window.location.href);
    url.searchParams.set('album', albumKey);
    window.history.replaceState({}, '', url.toString());
    setSongsViewMode('album', { preserveReturnSong: true });
}

function clearSelectedAlbum() {
    selectedAlbumKey = null;
    returnSourceSong = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('album');
    window.history.replaceState({}, '', url.toString());
    updateAlbumBar();
    renderSongsView();
}

function returnToSourceSong() {
    const target = returnSourceSong;
    selectedAlbumKey = null;
    returnSourceSong = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('album');
    window.history.replaceState({}, '', url.toString());
    setSongsViewMode('all');

    if (!target) return;
    const tbody = document.getElementById('dashboard-table-body');
    if (!tbody) return;

    const links = Array.from(tbody.querySelectorAll('a.song-title-link'));
    const matchLink = links.find(a =>
        (target.slug && a.getAttribute('href') === target.slug) ||
        (target.title && a.textContent.trim() === target.title)
    );
    const row = matchLink ? matchLink.closest('tr') : null;
    if (row) {
        row.classList.add('song-row-return-highlight');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => row.classList.remove('song-row-return-highlight'), 2200);
    }
}

function selectSongsLanguage(lang) {
    ensureSongsLangGroup();
    songsActiveLanguage = lang;
    localStorage.setItem('soratomo_lang', lang);
    ['en', 'ja', 'zh'].forEach(l => {
        const btn = document.getElementById(`songs-lang-${l}`);
        if (!btn) return;
        const isActive = l === lang;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
        btn.style.removeProperty('background-color');
        btn.style.removeProperty('color');
        btn.style.removeProperty('border-color');
    });
    updateSongsUI();
    renderSongsView();
}

function setSongsViewMode(mode, options = {}) {
    if (mode !== 'album' && !options.preserveReturnSong) {
        returnSourceSong = null;
    }
    songsViewMode = mode;
    document.getElementById('view-btn-all')?.classList.toggle('active', mode === 'all');
    document.getElementById('view-btn-album')?.classList.toggle('active', mode === 'album');
    const sortBtn = document.getElementById('album-sort-btn');
    if (sortBtn) sortBtn.style.display = mode === 'album' ? 'inline-flex' : 'none';
    document.getElementById('songs-table-scroll-wrap').style.display = mode === 'all' ? 'block' : 'none';
    document.getElementById('songs-album-view-container').style.display = mode === 'album' ? 'block' : 'none';
    updateAlbumBar();
    renderSongsView();
}

function updateAlbumBar() {
    const bar = document.getElementById('songs-active-album-bar');
    if (!bar) return;
    if (songsViewMode === 'album' && selectedAlbumKey) {
        bar.style.display = 'flex';
        const returnBtnHtml = returnSourceSong
            ? `<button type="button" class="songs-view-btn" onclick="returnToSourceSong()">${getSongsI18n('return_to_song').replace('{song}', returnSourceSong.title || '')}</button>`
            : '';
        bar.innerHTML = `
            <span style="color:#cbd5e1; font-weight:700;">
                ${getSongsI18n('viewing_album')} <strong style="color:#ffffff;">${getAlbumDisplayName(selectedAlbumKey)}</strong>
            </span>
            <div class="songs-album-bar-actions">
                ${returnBtnHtml}
                <button type="button" class="songs-view-btn" onclick="clearSelectedAlbum()">${getSongsI18n('back_to_albums')}</button>
            </div>
        `;
    } else {
        bar.style.display = 'none';
        bar.innerHTML = '';
    }
}

function toggleAlbumExpand(albumKey) {
    if (expandedAlbums.has(albumKey)) expandedAlbums.delete(albumKey);
    else expandedAlbums.add(albumKey);
    const isExpanded = expandedAlbums.has(albumKey);
    const card = document.querySelector(`[data-album-key="${CSS.escape(albumKey)}"]`);
    if (card) {
        card.classList.toggle('expanded', isExpanded);
        const headerRow = card.querySelector('.album-header-row');
        if (headerRow) headerRow.setAttribute('aria-expanded', String(isExpanded));
    }
}

function updateSongsUI() {
    const setTxt = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setTxt('songs-ui-title', getSongsI18n('title'));
    setTxt('view-btn-all', getSongsI18n('view_all'));
    setTxt('view-btn-album', getSongsI18n('view_album'));
    setTxt('album-sort-btn', albumSortDesc ? getSongsI18n('album_sort_desc') : getSongsI18n('album_sort_asc'));
    setTxt('th-song-cover', getSongsI18n('th_cover'));

    const arrow = (col) => (songsSortCol === col ? (songsSortAsc ? ' ▲' : ' ▼') : ' ▼');
    setTxt('th-song-title', getSongsI18n('th_title') + arrow(1));
    setTxt('th-song-album', getSongsI18n('th_album') + arrow(2));
    setTxt('th-song-date', getSongsI18n('th_date') + arrow(3));

    const searchInput = document.getElementById('song-search');
    if (searchInput) searchInput.placeholder = getSongsI18n('search_placeholder');
    updateAlbumBar();
}

function renderAllSongsTable(songs) {
    const tbody = document.getElementById('dashboard-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (songs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:1.25rem; color:#94a3b8;">${getSongsI18n('empty')}</td></tr>`;
        return;
    }

    const albumLatestDateMap = getAlbumLatestDateMap(songs);

    const sorted = [...songs].sort((a, b) => {
        if (songsSortCol === 1) {
            const valA = getFormattedSongTitle(a);
            const valB = getFormattedSongTitle(b);
            return songsSortAsc
                ? valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' })
                : valB.localeCompare(valA, undefined, { numeric: true, sensitivity: 'base' });
        }
        if (songsSortCol === 2) {
            const keyA = getAlbumKey(a.album);
            const keyB = getAlbumKey(b.album);
            if (keyA === '__NO_ALBUM__' && keyB !== '__NO_ALBUM__') return 1;
            if (keyB === '__NO_ALBUM__' && keyA !== '__NO_ALBUM__') return -1;
            const valA = getAlbumDisplayName(keyA);
            const valB = getAlbumDisplayName(keyB);
            return songsSortAsc
                ? valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' })
                : valB.localeCompare(valA, undefined, { numeric: true, sensitivity: 'base' });
        }

        const keyA = getAlbumKey(a.album);
        const keyB = getAlbumKey(b.album);
        if (keyA === '__NO_ALBUM__' && keyB !== '__NO_ALBUM__') return 1;
        if (keyB === '__NO_ALBUM__' && keyA !== '__NO_ALBUM__') return -1;

        const albumDateA = albumLatestDateMap.get(keyA) || '0000/00/00';
        const albumDateB = albumLatestDateMap.get(keyB) || '0000/00/00';
        if (albumDateA !== albumDateB) {
            return songsSortAsc
                ? albumDateA.localeCompare(albumDateB)
                : albumDateB.localeCompare(albumDateA);
        }

        const songDateA = normalizeDateForSort(a.releaseDate);
        const songDateB = normalizeDateForSort(b.releaseDate);
        return songsSortAsc
            ? songDateA.localeCompare(songDateB)
            : songDateB.localeCompare(songDateA);
    });

    sorted.forEach(song => {
        const tr = document.createElement('tr');
        const displayTitle = getFormattedSongTitle(song);
        const albumKey = getAlbumKey(song.album);
        const displayAlbum = getAlbumDisplayName(albumKey);

        const coverImg = document.createElement('img');
        coverImg.src = song.coverUrl;
        coverImg.alt = displayTitle;
        coverImg.className = 'song-cover-img';
        coverImg.loading = 'lazy';
        coverImg.addEventListener('click', () => openCoverLightbox(song.coverUrl, displayTitle));

        const tdCover = document.createElement('td');
        tdCover.appendChild(coverImg);

        const tdTitle = document.createElement('td');
        tdTitle.innerHTML = `<a href="${song.slug}" class="song-title-link">${displayTitle}</a>`;

        const tdAlbum = document.createElement('td');
        const albumBtn = document.createElement('button');
        albumBtn.type = 'button';
        albumBtn.className = 'songs-album-link-btn';
        albumBtn.textContent = displayAlbum;
        albumBtn.addEventListener('click', () => openAlbumView(albumKey, {
            slug: song.slug,
            title: displayTitle
        }));
        tdAlbum.appendChild(albumBtn);

        const tdDate = document.createElement('td');
        tdDate.style.cssText = 'color:#9ca3af; white-space:nowrap;';
        tdDate.textContent = song.releaseDate || 'TBD';

        tr.append(tdCover, tdTitle, tdAlbum, tdDate);
        tbody.appendChild(tr);
    });
}

function renderAlbumView(songs) {
    const container = document.getElementById('songs-album-view-container');
    if (!container) return;
    container.innerHTML = '';

    if (songs.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:1.25rem; color:#94a3b8; font-weight:700;">${getSongsI18n('empty')}</div>`;
        return;
    }

    const albumMap = new Map();
    songs.forEach(song => {
        const key = getAlbumKey(song.album);
        if (!albumMap.has(key)) {
            albumMap.set(key, {
                key,
                name: getAlbumDisplayName(key),
                coverUrl: song.coverUrl,
                latestDate: normalizeDateForSort(song.releaseDate),
                songs: []
            });
        }
        const entry = albumMap.get(key);
        entry.songs.push(song);
        const d = normalizeDateForSort(song.releaseDate);
        if (d > entry.latestDate) entry.latestDate = d;
    });

    let albums = Array.from(albumMap.values()).sort((a, b) => {
        if (a.key === '__NO_ALBUM__' && b.key !== '__NO_ALBUM__') return 1;
        if (b.key === '__NO_ALBUM__' && a.key !== '__NO_ALBUM__') return -1;
        return albumSortDesc
            ? b.latestDate.localeCompare(a.latestDate)
            : a.latestDate.localeCompare(b.latestDate);
    });

    if (selectedAlbumKey) {
        const filteredAlbums = albums.filter(a => a.key === selectedAlbumKey);
        if (filteredAlbums.length > 0) albums = filteredAlbums;
    }

    albums.forEach(album => {
        const isExpanded = selectedAlbumKey === album.key || expandedAlbums.has(album.key);
        const card = document.createElement('div');
        card.className = `album-card${isExpanded ? ' expanded' : ''}`;
        card.setAttribute('data-album-key', album.key);

        const countText = album.songs.length === 1
            ? getSongsI18n('track_count_single')
            : getSongsI18n('track_count').replace('{n}', album.songs.length);

        const rowsHtml = [...album.songs]
            .sort((a, b) => normalizeDateForSort(a.releaseDate).localeCompare(normalizeDateForSort(b.releaseDate)))
            .map(song => {
                const displayTitle = getFormattedSongTitle(song);
                return `
                    <tr>
                        <td style="width:70%;">
                            <a href="${song.slug}" class="song-title-link">${displayTitle}</a>
                        </td>
                        <td style="width:30%; text-align:right; color:#9ca3af; white-space:nowrap;">
                            ${song.releaseDate || 'TBD'}
                        </td>
                    </tr>
                `;
            }).join('');

        card.innerHTML = `
            <div class="album-header-row" role="button" tabindex="0" aria-expanded="${isExpanded}">
                <div class="album-header-left">
                    <img src="${album.coverUrl}" alt="${album.name}" class="album-cover-thumb" loading="lazy">
                    <div>
                        <button type="button" class="album-title-btn">${album.name}</button>
                        <div class="album-meta-text">${countText} · ${album.latestDate}</div>
                    </div>
                </div>
                <span class="album-chevron" aria-hidden="true">▾</span>
            </div>
            <div class="album-tracks-wrap">
                <table class="album-tracks-table">
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;

        const headerRow = card.querySelector('.album-header-row');
        headerRow.addEventListener('click', () => toggleAlbumExpand(album.key));
        headerRow.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleAlbumExpand(album.key);
            }
        });
        card.querySelector('.album-cover-thumb').addEventListener('click', (e) => {
            e.stopPropagation();
            openCoverLightbox(album.coverUrl, album.name);
        });
        card.querySelector('.album-title-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            openAlbumView(album.key);
        });
        container.appendChild(card);
    });
}

function renderSongsView() {
    const filtered = getFilteredSongs();
    if (songsViewMode === 'album') {
        renderAlbumView(filtered);
    } else {
        renderAllSongsTable(filtered);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    injectSongsStyles();
    ensureSongsLangGroup();
    ensureLightbox();

    const initialAlbum = new URLSearchParams(window.location.search).get('album');
    if (initialAlbum) {
        selectedAlbumKey = initialAlbum;
        expandedAlbums.add(initialAlbum);
        songsViewMode = 'album';
    }

    const searchInput = document.getElementById('song-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            songsSearchQuery = e.target.value;
            renderSongsView();
        });
    }

    fetch('/data/song_list.json')
        .then(res => res.json())
        .then(data => {
            allSongs = Array.isArray(data) ? data : [];
            setSongsViewMode(songsViewMode);
            selectSongsLanguage(songsActiveLanguage);
        })
        .catch(err => {
            console.error('Failed to load song_list.json:', err);
            setSongsViewMode(songsViewMode);
            selectSongsLanguage(songsActiveLanguage);
        });
});