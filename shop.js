/* =========================================================
   ЛЮДОГРАД · ГОРОДСКАЯ ЛАВКА (ТИТУЛЫ, РАМКИ, ЗАКРЕПЫ, ТЕМЫ)
   ========================================================= */

let shopState = safeParse(localStorage.getItem('rp_shop')) || {
    titles: {},
    frames: {},
    pinnedPost: null,
    newspaperThemes: {}
};

if (!shopState.titles || typeof shopState.titles !== 'object') shopState.titles = {};
if (!shopState.frames || typeof shopState.frames !== 'object') shopState.frames = {};
if (!shopState.newspaperThemes || typeof shopState.newspaperThemes !== 'object') shopState.newspaperThemes = {};

const SHOP_TITLE_PRICE = 400;
const SHOP_FRAME_PRICE = 250;
const SHOP_PIN_PRICE = 150;
const SHOP_NEWSPAPER_PRICE = 250;

function saveShopState() {
    localStorage.setItem('rp_shop', JSON.stringify(shopState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('shop', shopState);
    }
}

function getUserTitleTagHTML(userName) {
    if (!userName || !shopState.titles || !shopState.titles[userName]) return '';
    const t = shopState.titles[userName];
    if (!t || !t.text) return '';
    const color = /^#[0-9a-fA-F]{3,8}$/.test(t.color || '') ? t.color : '#38bdf8';
    return ' <span class="shop-custom-title" style="color:' + esc(color) + ';border-color:' + esc(color) + '66;background:' + esc(color) + '18;">' + esc(t.text) + '</span>';
}

function getUserAvatarFrameClass(userName) {
    if (!userName || !shopState.frames || !shopState.frames[userName]) return '';
    const rec = shopState.frames[userName];
    const fId = typeof rec === 'string' ? rec : (rec.active || '');
    return fId ? (' avatar-frame-' + fId) : '';
}

function getActivePinnedPostId() {
    if (!shopState.pinnedPost || !shopState.pinnedPost.postId) return null;
    if (shopState.pinnedPost.expiresAt && Date.now() > Number(shopState.pinnedPost.expiresAt)) {
        return null;
    }
    return Number(shopState.pinnedPost.postId);
}

function buyCustomTitle() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы покупать титулы.')) return;
    const inp = document.querySelector('#shop input[type="text"]');
    const colInp = document.querySelector('#shop input[type="color"]');
    const text = inp ? inp.value.trim() : '';
    const color = colInp ? colInp.value : '#38bdf8';

    if (!text) { toast('Введите текст титула!', 'error'); return; }
    if (text.length > 22) { toast('Максимум 22 символа.', 'error'); return; }

    if (!spendGroshi(currentUser.name, SHOP_TITLE_PRICE, 'Покупка титула «' + text + '»')) {
        toast('Недостаточно грошей! Нужно ' + SHOP_TITLE_PRICE + ' 🪙.', 'error');
        return;
    }

    shopState.titles[currentUser.name] = { text: text, color: color };
    saveShopState();
    if (inp) inp.value = '';
    refreshShopWidgets();
    if (typeof renderPosts === 'function') renderPosts();
    toast('🏷️ Титул «' + text + '» установлен в ваш паспорт!', 'success');
}

function buyAvatarFrame() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы покупать рамки.')) return;
    const selects = document.querySelectorAll('#shop select');
    const sel = selects[0];
    const frameId = sel ? sel.value : 'gold';
    if (!frameId) { toast('Выберите цвет рамки!', 'error'); return; }

    if (!spendGroshi(currentUser.name, SHOP_FRAME_PRICE, 'Покупка рамки аватара')) {
        toast('Недостаточно грошей! Нужно ' + SHOP_FRAME_PRICE + ' 🪙.', 'error');
        return;
    }

    shopState.frames[currentUser.name] = { owned: [frameId], active: frameId };
    saveShopState();
    refreshShopWidgets();
    if (typeof renderPosts === 'function') renderPosts();
    toast('🖼️ Рамка аватара куплена и надета!', 'success');
}

function buyOrEquipAvatarFrame(frameId) {
    if (frameId) {
        const selects = document.querySelectorAll('#shop select');
        if (selects[0]) selects[0].value = frameId;
    }
    buyAvatarFrame();
}
function buyPinnedPostSlot() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы закреплять посты.')) return;
    const selects = document.querySelectorAll('#shop select');
    const sel = selects.length > 1 ? selects[selects.length - 1] : selects[0];
    const postId = sel ? Number(sel.value) : 0;
    if (!postId) { toast('Выберите свой пост из списка!', 'error'); return; }

    if (!spendGroshi(currentUser.name, SHOP_PIN_PRICE, 'Закрепление поста на 24 часа')) {
        toast('Недостаточно грошей! Нужно ' + SHOP_PIN_PRICE + ' 🪙.', 'error');
        return;
    }

    shopState.pinnedPost = {
        postId: postId,
        author: currentUser.name,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
    };
    saveShopState();
    refreshShopWidgets();
    if (typeof renderPosts === 'function') renderPosts();
    toast('📌 Пост закреплён вверху Общей площади на 24 часа!', 'success');
}

function buyNewspaperTheme() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы покупать товары в Лавке.')) return;
    const me = currentUser.name;
    if (shopState.newspaperThemes[me]) {
        if (typeof applyCityTheme === 'function') applyCityTheme('newspaper');
        toast('Тема «Ведомости Людограда» уже куплена и включена!', 'info');
        return;
    }
    if (!spendGroshi(me, SHOP_NEWSPAPER_PRICE, 'Покупка темы «Ведомости Людограда»')) {
        toast('Недостаточно грошей! Нужно ' + SHOP_NEWSPAPER_PRICE + ' 🪙.', 'error');
        return;
    }
    shopState.newspaperThemes[me] = true;
    saveShopState();
    if (typeof applyCityTheme === 'function') applyCityTheme('newspaper');
    injectNewspaperShopCard();
    toast('📰 Тема «Ведомости Людограда» куплена и активирована!', 'success');
}

function injectNewspaperShopCard() {
    const grid = document.querySelector('#shop .shop-grid');
    if (!grid) return;

    const old = document.getElementById('shopNewspaperLotCard');
    if (old) old.remove();

    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const hasPaper = Boolean(me && shopState.newspaperThemes && shopState.newspaperThemes[me]);

    const card = document.createElement('div');
    card.id = 'shopNewspaperLotCard';
    card.className = 'shop-item-card';
    card.innerHTML =
        '<div class="shop-item-top">' +
            '<span style="font-size:22px;">📰</span>' +
            '<span class="faction-badge" style="color:var(--gold);border-color:rgba(251,191,36,.4);">' + (hasPaper ? '✓ Куплено' : (SHOP_NEWSPAPER_PRICE + ' 🪙')) + '</span>' +
        '</div>' +
        '<h3 class="shop-item-title">Тема «Ведомости Людограда»</h3>' +
        '<p class="shop-item-desc">Эксклюзивное печатное оформление всего города в стиле старой архивной газеты. Остаётся навсегда.</p>' +
        '<button type="button" class="' + (hasPaper ? 'unban-btn' : 'publish-btn') + '" style="width:100%;margin-top:auto;" onclick="buyNewspaperTheme()">' +
            (hasPaper ? '✓ Куплено · Включить' : ('Купить за ' + SHOP_NEWSPAPER_PRICE + ' 🪙')) +
        '</button>';

    grid.appendChild(card);
}

function refreshShopWidgets() {
    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const activeBar = document.querySelector('#shop .shop-active-bar');
    if (activeBar && me) {
        const bal = typeof getUserBalance === 'function' ? getUserBalance(me) : 0;
        const tObj = shopState.titles[me];
        activeBar.innerHTML =
            '<span>Ваш кошелёк: <strong style="color:var(--gold);">' + bal + ' 🪙</strong></span>' +
            (tObj && tObj.text ? '<span>Титул: <strong>' + esc(tObj.text) + '</strong></span>' : '');
    }

    const myPosts = Array.isArray(posts)
        ? posts.filter(function (p) { return p && p.author === me && !p.isAnon; }).slice(0, 25)
        : [];
    const optionsHTML = myPosts.length === 0
        ? '<option value="">Нет доступных постов</option>'
        : myPosts.map(function (p) {return '<option value="' + p.id + '">' + esc(String(p.text || 'Пост без текста').slice(0, 48)) + '</option>';

            return '<option value="' + p.id + '">#' + p.id + ' — ' + esc(String(p.text || 'Пост без текста').slice(0, 42)) + '</option>';
        }).join('');

    const pinSelById = document.getElementById('shopPinPostSelect') || document.getElementById('pinPostSelect');
    if (pinSelById) {
        pinSelById.innerHTML = optionsHTML;
    } else {
        const selects = document.querySelectorAll('#shop select');
        if (selects.length > 0) {
            selects[selects.length - 1].innerHTML = optionsHTML;
        }
    }

    injectNewspaperShopCard();
}


refreshShopWidgets();
if (typeof switchTab === 'function') {
    const origSwitchTabShopFull = switchTab;
    switchTab = function (tabId) {
        origSwitchTabShopFull(tabId);
        if (tabId === 'shop') refreshShopWidgets();
    };
}
