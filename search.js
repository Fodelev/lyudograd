/* =========================================================
   ЛЮДОГРАД · ГЛОБАЛЬНЫЙ ПОИСК ПО ГОРОДУ С ФИЛЬТРАМИ
   ========================================================= */

let activeCitySearchFilter = 'all';

const SEARCH_FILTERS_DEF = [
    { id: 'all',      label: 'Все' },
    { id: 'posts',    label: '📝 Посты' },
    { id: 'comments', label: '💬 Комментарии' },
    { id: 'users',    label: '👤 Граждане' },
    { id: 'factions', label: '🚩 Партии' }
];

function injectCitySearchStyles() {
    if (document.getElementById('citySearchCustomStyles')) return;
    const st = document.createElement('style');
    st.id = 'citySearchCustomStyles';
    st.textContent =
        '.city-search-box{position:relative;flex:1;max-width:460px;margin:0 auto 0 16px;}' +
        '.city-search-input{width:100%;padding:8px 34px 8px 14px !important;border-radius:11px !important;background:var(--panel-2) !important;border:1px solid var(--border-2) !important;color:var(--text) !important;font-size:13.5px !important;}' +
        '.city-search-input:focus{border-color:var(--accent) !important;outline:none;}' +
        '.city-search-clear{position:absolute;right:9px;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--mute);cursor:pointer;font-size:14px;display:none;}' +
        '.city-search-dd{position:absolute;top:calc(100% + 8px);left:0;right:0;background:var(--panel);border:1px solid var(--border-2);border-radius:14px;box-shadow:0 14px 36px rgba(0,0,0,.65);z-index:1100;padding:10px;display:none;max-height:420px;overflow-y:auto;}' +
        '.city-search-dd.open{display:block;}' +
        '.city-search-tabs{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--border);}' +
        '.city-search-tab{padding:4px 9px;border-radius:7px;border:1px solid var(--border);background:var(--panel-2);color:var(--dim);font-size:11.5px;font-weight:700;cursor:pointer;}' +
        '.city-search-tab.active{background:var(--accent);color:#fff;border-color:var(--accent);}' +
        '.city-search-row{padding:8px 10px;border-radius:9px;cursor:pointer;display:flex;flex-direction:column;gap:3px;border-bottom:1px solid rgba(255,255,255,.04);}' +
        '.city-search-row:hover{background:var(--panel-2);}' +
        '.city-search-row-top{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:var(--text);}' +
        '.city-search-row-sub{font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
        '@media(max-width:820px){.top-profile-wrapper{left:12px !important;right:12px !important;}.city-search-box{margin:0 !important;max-width:none !important;}}';
    document.head.appendChild(st);
}

function mountCitySearchBar() {
    injectCitySearchStyles();
    const topWrap = document.querySelector('.top-profile-wrapper');
    if (!topWrap || document.getElementById('cityGlobalSearchBox')) return;

    const box = document.createElement('div');
    box.id = 'cityGlobalSearchBox';
    box.className = 'city-search-box';
    box.onclick = function (e) { e.stopPropagation(); };

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.id = 'cityGlobalSearchInput';
    inp.className = 'city-search-input';
    inp.placeholder = '🔍 Поиск по постам, комментариям, гражданам и партиям...';
    inp.oninput = runCityGlobalSearch;
    inp.onfocus = function () { if (inp.value.trim()) runCityGlobalSearch(); };

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.id = 'cityGlobalSearchClear';
    clearBtn.className = 'city-search-clear';
    clearBtn.textContent = '✕';
    clearBtn.onclick = function () {
        inp.value = '';
        clearBtn.style.display = 'none';
        document.getElementById('cityGlobalSearchDropdown').classList.remove('open');
    };

    const dd = document.createElement('div');
    dd.id = 'cityGlobalSearchDropdown';
    dd.className = 'city-search-dd';

    box.appendChild(inp);
    box.appendChild(clearBtn);
    box.appendChild(dd);
    box.appendChild(dd);

    // Ставим поиск в одну строку с колокольчиком и профилем, выровняв по левому краю контента
    box.appendChild(dd);

    topWrap.style.left = '276px';
    topWrap.style.right = '24px';
    topWrap.style.width = 'auto';
    topWrap.style.display = 'flex';
    topWrap.style.alignItems = 'center';
    topWrap.style.justifyContent = 'space-between';
    topWrap.style.gap = '14px';

    box.style.flex = '1';
    box.style.maxWidth = '640px';
    box.style.margin = '0 auto 0 0';

    topWrap.insertBefore(box, topWrap.firstChild);

    function alignSearchWithFeed() {
        if (window.innerWidth <= 820) return;
        const anchor = document.querySelector('#feed .header-card') || document.querySelector('.main-content');
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        if (rect.left > 240) {
            topWrap.style.left = Math.round(rect.left) + 'px';
            box.style.maxWidth = Math.round(rect.width) + 'px';
        }
    }
    alignSearchWithFeed();
    setTimeout(alignSearchWithFeed, 300);
    window.addEventListener('resize', alignSearchWithFeed);
}
function setCitySearchFilter(fId) {
    activeCitySearchFilter = fId;
    runCityGlobalSearch();
}

function jumpToSearchResult(type, idOrName) {
    const dd = document.getElementById('cityGlobalSearchDropdown');
    if (dd) dd.classList.remove('open');

    if (type === 'user') {
        if (typeof openUserProfile === 'function') openUserProfile(idOrName);
        else if (typeof switchTab === 'function') switchTab('profile');
    } else if (type === 'faction') {
        if (typeof switchTab === 'function') switchTab('factions');
    } else if (type === 'post') {
        if (typeof switchTab === 'function') switchTab('feed');
        setTimeout(function () {
            const btn = document.querySelector('#postsContainer [onclick*="toggleComments(' + idOrName + ')"]');
            const card = btn ? btn.closest('.post-card') : null;
            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                card.style.outline = '2px solid var(--accent)';
                setTimeout(function () { card.style.outline = ''; }, 2000);
            }
        }, 120);
    }
}

function runCityGlobalSearch() {
    const inp = document.getElementById('cityGlobalSearchInput');
    const clearBtn = document.getElementById('cityGlobalSearchClear');
    const dd = document.getElementById('cityGlobalSearchDropdown');
    if (!inp || !dd) return;

    const q = inp.value.trim().toLowerCase();
    if (clearBtn) clearBtn.style.display = q ? 'block' : 'none';
    if (!q) { dd.classList.remove('open'); return; }

    const results = [];

    if ((activeCitySearchFilter === 'all' || activeCitySearchFilter === 'users') && typeof usersRegistry === 'object') {
        Object.keys(usersRegistry).forEach(function (uName) {
            const u = usersRegistry[uName] || {};
            const hay = (uName + ' ' + (u.role || '') + ' ' + (u.bio || '')).toLowerCase();
            if (hay.includes(q)) {
                results.push({ type: 'user', id: uName, badge: '👤 Гражданин', title: uName, sub: u.bio || u.role || 'Житель Людограда' });
            }
        });
    }

    if ((activeCitySearchFilter === 'all' || activeCitySearchFilter === 'factions') && Array.isArray(factions)) {
        factions.forEach(function (f) {
            if (!f) return;
            const fName = f.name || f.title || '';
            const fDesc = f.description || f.desc || '';
            if ((fName + ' ' + fDesc + ' ' + (f.leader || '')).toLowerCase().includes(q)) {
                results.push({ type: 'faction', id: f.id, badge: '🚩 Партия', title: fName, sub: fDesc || ('Глава: ' + (f.leader || '—')) });
            }
        });
    }

    if ((activeCitySearchFilter === 'all' || activeCitySearchFilter === 'posts') && Array.isArray(posts)) {
        posts.forEach(function (p) {
            if (!p) return;
            const author = p.isAnon ? 'Аноним' : (p.author || '');
            if ((String(p.text || '') + ' ' + author).toLowerCase().includes(q)) {
                results.push({ type: 'post', id: p.id, badge: '📝 Пост · ' + author, title: String(p.text || 'Пост без текста').slice(0, 65), sub: p.time || '' });
            }
        });
    }

    if ((activeCitySearchFilter === 'all' || activeCitySearchFilter === 'comments') && Array.isArray(posts)) {
        posts.forEach(function (p) {
            if (!p || !Array.isArray(p.comments)) return;
            p.comments.forEach(function (c) {
                if (!c) return;
                if ((String(c.text || '') + ' ' + (c.author || '')).toLowerCase().includes(q)) {
                    results.push({ type: 'post', id: p.id, badge: '💬 Комментарий · ' + (c.author || ''), title: String(c.text || '').slice(0, 65), sub: 'К посту: ' + String(p.text || '').slice(0, 40) });
                }
            });
        });
    }

    const tabsHTML = '<div class="city-search-tabs">' + SEARCH_FILTERS_DEF.map(function (f) {
        return '<button type="button" class="city-search-tab' + (activeCitySearchFilter === f.id ? ' active' : '') + '" onclick="setCitySearchFilter(\'' + f.id + '\')">' + f.label + '</button>';
    }).join('') + '</div>';

    const listHTML = results.length === 0
        ? '<div class="muted-text" style="padding:12px;text-align:center;font-size:12.5px;">Ничего не найдено по запросу «' + esc(q) + '»</div>'
        : results.slice(0, 20).map(function (r) {
            return '<div class="city-search-row" onclick="jumpToSearchResult(\'' + r.type + '\', \'' + attrStr(String(r.id)) + '\')">' +
                '<div class="city-search-row-top"><span>' + esc(r.title) + '</span><span style="color:var(--accent);font-size:11px;">' + esc(r.badge) + '</span></div>' +
                (r.sub ? '<div class="city-search-row-sub">' + esc(r.sub) + '</div>' : '') +
            '</div>';
        }).join('');

    dd.innerHTML = tabsHTML + listHTML;
    dd.classList.add('open');
}

document.addEventListener('click', function () {
    const dd = document.getElementById('cityGlobalSearchDropdown');
    if (dd) dd.classList.remove('open');
});

function updateCitySearchVisibility() {
    const box = document.getElementById('cityGlobalSearchBox');
    const feedPage = document.getElementById('feed');
    if (!box) return;
    const isFeedActive = !feedPage || feedPage.classList.contains('active');
    box.style.visibility = isFeedActive ? 'visible' : 'hidden';
    box.style.pointerEvents = isFeedActive ? 'auto' : 'none';
}

function initCitySearchWithObserver() {
    mountCitySearchBar();
    updateCitySearchVisibility();

    const feedPage = document.getElementById('feed');
    if (feedPage && !feedPage.dataset.searchObserved) {
        feedPage.dataset.searchObserved = '1';
        const obs = new MutationObserver(updateCitySearchVisibility);
        obs.observe(feedPage, { attributes: true, attributeFilter: ['class'] });
    }
}

initCitySearchWithObserver();
setTimeout(initCitySearchWithObserver, 300);
setTimeout(initCitySearchWithObserver, 1000);
