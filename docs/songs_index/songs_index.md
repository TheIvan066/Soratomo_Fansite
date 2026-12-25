---
hide:
  - toc
title: "歌 Songs Overview - ときのそら 時乃空 Tokino Sora"
description: "ときのそら (Tokino Sora) 官方專輯 (Albums アルバム) 與單曲 (Singles シングル) 總覽，收錄完整 Discography、樂曲與歌詞資訊。"
---

<div id="songs-app-root" style="width:100%; max-width:100%; box-sizing:border-box; color:#f8fafc;">
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.6rem; margin-bottom:0.65rem;">
        <h1 id="songs-ui-title" style="margin:0; font-size:1.45rem; font-weight:800; color:#ffffff; letter-spacing:-0.01em;">
            🎵 Songs Overview
        </h1>
        <div style="display:inline-flex; gap:0.3rem; align-items:center;">
            <button id="songs-lang-en" type="button" onclick="selectSongsLanguage('en')"
                style="padding:0.25rem 0.55rem; border-radius:0.375rem; font-size:0.75rem; font-weight:700; cursor:pointer; border:1px solid #4b5563;">EN</button>
            <button id="songs-lang-ja" type="button" onclick="selectSongsLanguage('ja')"
                style="padding:0.25rem 0.55rem; border-radius:0.375rem; font-size:0.75rem; font-weight:700; cursor:pointer; border:1px solid #4b5563;">日本語</button>
            <button id="songs-lang-zh" type="button" onclick="selectSongsLanguage('zh')"
                style="padding:0.25rem 0.55rem; border-radius:0.375rem; font-size:0.75rem; font-weight:700; cursor:pointer; border:1px solid #4b5563;">繁體中文</button>
        </div>
    </div>

    <div id="songs-filter-bar">
        <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
            <input id="song-search" type="text" class="songs-search-input" placeholder="Search title, album, or release date..." />
            <div class="songs-view-toggle-group">
                <button id="view-btn-all" type="button" onclick="setSongsViewMode('all')" class="songs-view-btn active">All Songs</button>
                <button id="view-btn-album" type="button" onclick="setSongsViewMode('album')" class="songs-view-btn">Album View</button>
                <button id="album-sort-btn" type="button" onclick="toggleAlbumSortOrder()" class="songs-view-btn" style="display:none;">Newest First ▼</button>
            </div>
        </div>
        <div id="songs-active-album-bar" style="display:none;"></div>
    </div>

    <div id="songs-table-scroll-wrap">
        <table id="songs-dashboard-table">
            <thead>
                <tr>
                    <th id="th-song-cover">Cover</th>
                    <th id="th-song-title" onclick="sortSongsTable(1)" style="cursor:pointer;">Title ▼</th>
                    <th id="th-song-album" onclick="sortSongsTable(2)" style="cursor:pointer;">Album ▼</th>
                    <th id="th-song-date" onclick="sortSongsTable(3)" style="cursor:pointer;">Release Date ▼</th>
                </tr>
            </thead>
            <tbody id="dashboard-table-body"></tbody>
        </table>
    </div>

    <div id="songs-album-view-container" style="display:none;"></div>
</div>

<script src="/js/songs_sort.js"></script>