/* =========================================================
   ЛЮДОГРАД · СРОЧНЫЙ ВЫПУСК «ВЕДОМОСТЕЙ» (БЕГУЩАЯ ЛЕНТА)
   ========================================================= */

function getMskDateKey() {
    const nowUtc = Date.now() + (new Date().getTimezoneOffset() * 60000);
    const msk = new Date(nowUtc + (3 * 3600000));
    return msk.getUTCFullYear() + '-' +
        String(msk.getUTCMonth() + 1).padStart(2, '0') + '-' +
        String(msk.getUTCDate()).padStart(2, '0');
}

function getMskTimeStr() {
    const nowUtc = Date.now() + (new Date().getTimezoneOffset() * 60000);
    const msk = new Date(nowUtc + (3 * 3600000));
    return String(msk.getUTCHours()).padStart(2, '0') + ':' +
        String(msk.getUTCMinutes()).padStart(2, '0');
}

let newsTickerState = safeParse(localStorage.getItem('rp_news_ticker')) || {
    mskDay: getMskDateKey(),
    items: []
};
if (!newsTickerState || typeof newsTickerState !== 'object') {
    newsTickerState = { mskDay: getMskDateKey(), items: [] };
}
if (!Array.isArray(newsTickerState.items)) newsTickerState.items = [];

function ensureNewsTickerFreshDay() {
    const todayMsk = getMskDateKey();
    if (newsTickerState.mskDay !== todayMsk) {
        newsTickerState.mskDay = todayMsk;
        newsTickerState.items = [];
        localStorage.setItem('rp_news_ticker', JSON.stringify(newsTickerState));
        if (typeof pushStateToCloud === 'function') {
            pushStateToCloud('news_ticker', newsTickerState);
        }
        return true;
    }
    return false;
}

function pushCityNews(icon, text) {
    if (!text) return;
    ensureNewsTickerFreshDay();

    const cleanText = String(text).trim();
    const last = newsTickerState.items[0];
    if (last && last.text === cleanText) return;

    newsTickerState.items.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        icon: icon || '⚡',
        text: cleanText,
        time: getMskTimeStr()
    });

    if (newsTickerState.items.length > 20) {
        newsTickerState.items.length = 20;
    }

    localStorage.setItem('rp_news_ticker', JSON.stringify(newsTickerState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('news_ticker', newsTickerState);
    }
    renderNewsTicker();
}

function injectNewsTickerStyles() {
    if (document.getElementById('cityNewsTickerStyles')) return;
    const st = document.createElement('style');
    st.id = 'cityNewsTickerStyles';
    st.textContent =
        '.city-ticker-bar{display:flex;align-items:center;width:100%;max-width:955px;height:36px;background:var(--panel);border:1px solid var(--border-2);border-radius:11px;overflow:hidden;margin-bottom:14px;box-shadow:0 4px 14px rgba(0,0,0,.18);box-sizing:border-box;}' +
        '.city-ticker-badge{background:linear-gradient(135deg,#dc2626,#991b1b);color:#fff;font-size:11px;font-weight:900;letter-spacing:.6px;padding:0 12px;height:100%;display:flex;align-items:center;gap:5px;white-space:nowrap;flex-shrink:0;text-transform:uppercase;}' +
        '.city-ticker-track{flex:1;overflow:hidden;position:relative;height:100%;display:flex;align-items:center;}' +
        '.city-ticker-marquee{display:inline-flex;align-items:center;white-space:nowrap;padding-left:100%;animation:cityTickerScroll 34s linear infinite;}' +
        '.city-ticker-bar:hover .city-ticker-marquee{animation-play-state:paused;}' +
        '.city-ticker-item{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text);margin-right:36px;}' +
        '.city-ticker-time{color:var(--mute);font-size:11px;font-weight:700;}' +
        '.city-ticker-sep{color:var(--accent);font-weight:900;margin-left:30px;}' +
        '@keyframes cityTickerScroll{0%{transform:translateX(0);}100%{transform:translateX(-100%);}}';
    document.head.appendChild(st);
}
function syncNewsTickerWidth() {
}

function renderNewsTicker() {
    injectNewsTickerStyles();
    ensureNewsTickerFreshDay();

    const feedPage = document.getElementById('feed');
    if (!feedPage) return;

    let bar = document.getElementById('cityNewsTickerBar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'cityNewsTickerBar';
        bar.className = 'city-ticker-bar';
        feedPage.insertBefore(bar, feedPage.firstChild);
    }

    const items = Array.isArray(newsTickerState.items) ? newsTickerState.items : [];
    let stripHTML = '';

    if (items.length === 0) {
        stripHTML =
            '<span class="city-ticker-item">' +
                '<span>🌙</span>' +
                '<span>Ночной выпуск «Ведомостей»: Людоград ещё спит, на площади тихо — громких событий после полуночи по МСК пока не зафиксировано...</span>' +
            '</span>';
    } else {
        stripHTML = items.map(function (it) {
            return '<span class="city-ticker-item">' +
                '<span class="city-ticker-time">[' + esc(it.time || '') + ' МСК]</span>' +
                '<span>' + esc(it.icon || '⚡') + '</span>' +
                '<span>' + esc(it.text || '') + '</span>' +
                '<span class="city-ticker-sep">•</span>' +
            '</span>';
        }).join('');
    }

    const durationSec = Math.max(22, Math.min(95, items.length * 14 || 26));
    bar.innerHTML =
        '<div class="city-ticker-badge">⚡ Ведомости</div>' +
        '<div class="city-ticker-track">' +
            '<div class="city-ticker-marquee" style="animation-duration:' + durationSec + 's;">' + stripHTML + '</div>' +
        '</div>';

    syncNewsTickerWidth();
    setTimeout(syncNewsTickerWidth, 200);
}

(function hookCityEventsToNewsTicker() {
    if (typeof submitCourtVerdict === 'function') {
        const origVerdict = submitCourtVerdict;
        submitCourtVerdict = function () {
            const cId = Number((document.getElementById('verdictCaseIdInput') || {}).value);
            const c = typeof courtState !== 'undefined' && Array.isArray(courtState.cases)
                ? courtState.cases.find(function (x) { return x && x.id === cId; }) : null;
            origVerdict();
            if (c && c.status === 'closed' && c.verdict) {
                const res = c.verdict.outcome === 'guilty' ? 'признан ВИНОВНЫМ' : 'ОПРАВДАН';
                const fine = (c.verdict.outcome === 'guilty' && c.verdict.fineAmount > 0) ? (' (штраф ' + c.verdict.fineAmount + ' 🪙)') : '';
                pushCityNews('🔨', 'ПРИГОВОР СУДА: ' + c.accused + ' ' + res + ' по делу «' + c.title + '»' + fine);
            }
        };
    }

    if (typeof setFactionRelation === 'function') {
        const origRel = setFactionRelation;
        setFactionRelation = function (sourceId, targetId, relationType) {
            origRel(sourceId, targetId, relationType);
            if (!Array.isArray(factions)) return;
            const s = factions.find(function (x) { return x && x.id === sourceId; });
            const t = factions.find(function (x) { return x && x.id === targetId; });
            if (!s || !t) return;
            const sName = s.name || s.title;
            const tName = t.name || t.title;
            if (relationType === 'enemy') pushCityNews('⚔️', 'ДИПЛОМАТИЯ: движение «' + sName + '» объявило врагом партию «' + tName + '»!');
            if (relationType === 'ally') pushCityNews('🤝', 'СОЮЗ: движения «' + sName + '» и «' + tName + '» заключили альянс!');
        };
    }

    if (typeof voteUserKarma === 'function') {
        const origKarma = voteUserKarma;
        voteUserKarma = function (targetName, dir) {
            const before = typeof getMyVoteForUser === 'function' ? getMyVoteForUser(targetName) : 0;
            origKarma(targetName, dir);
            const after = typeof getMyVoteForUser === 'function' ? getMyVoteForUser(targetName) : 0;
            if (after !== 0 && after !== before && currentUser) {
                pushCityNews(dir === 1 ? '👍' : '👎', currentUser.name + (dir === 1 ? ' выразил(а) уважение жителю ' : ' заклеймил(а) позором жителя ') + targetName);
            }
        };
    }

    if (typeof buyPinnedPostSlot === 'function') {
        const origPin = buyPinnedPostSlot;
        buyPinnedPostSlot = function () {
            const wasPinned = typeof getActivePinnedPostId === 'function' ? getActivePinnedPostId() : null;
            origPin();
            const nowPinned = typeof getActivePinnedPostId === 'function' ? getActivePinnedPostId() : null;
            if (!wasPinned && nowPinned && currentUser) {
                pushCityNews('📌', 'ЛАВКА: ' + currentUser.name + ' выкупил(а) главный слот закрепа на Общей площади!');
            }
        };
    }

    if (typeof submitGroshiTransfer === 'function') {
        const origTx = submitGroshiTransfer;
        submitGroshiTransfer = function () {
            const toName = (document.getElementById('transferRecipientSelect') || {}).value;
            const amount = Math.floor(Number((document.getElementById('transferAmountInput') || {}).value) || 0);
            const beforeLen = (typeof economyState !== 'undefined' && Array.isArray(economyState.tx)) ? economyState.tx.length : 0;
            origTx();
            const afterLen = (typeof economyState !== 'undefined' && Array.isArray(economyState.tx)) ? economyState.tx.length : 0;
            if (afterLen > beforeLen && amount >= 100 && currentUser) {
                pushCityNews('💸', 'КРУПНЫЙ ПЕРЕВОД: ' + currentUser.name + ' перевёл(а) ' + amount + ' 🪙 жителю ' + toName);
            }
        };
    }
})();

window.addEventListener('resize', syncNewsTickerWidth);
renderNewsTicker();
setInterval(renderNewsTicker, 30000);
