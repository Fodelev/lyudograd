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
const SHOP_FRAME_PRICE = 180;
const SHOP_PIN_PRICE = 250;
const SHOP_NEWSPAPER_PRICE = 250;

function saveShopState() {
    localStorage.setItem('rp_shop', JSON.stringify(shopState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('shop', shopState);
    }
}

// Списание грошей при покупке в Лавке
function spendGroshi(userName, amount, reason) {
    if (!userName || userName === 'Гость' || typeof economyState === 'undefined') return false;
    const cost = Math.floor(Number(amount) || 0);
    if (cost <= 0) return true;
    const cur = typeof getUserBalance === 'function' ? getUserBalance(userName) : 0;
    if (cur < cost) return false;
    economyState.balances[userName] = cur - cost;
    if (typeof recordEconomyTx === 'function') {
        recordEconomyTx(userName, 'Городская Лавка', cost, reason || 'Покупка в Лавке');
    }
    if (typeof saveEconomyState === 'function') saveEconomyState();
    return true;
}

function getUserFrameColor(userName) {
    if (!userName || !shopState.frames || !shopState.frames[userName]) return '';
    const rec = shopState.frames[userName];
    const raw = typeof rec === 'string' ? rec : (rec.active || '');
    const map = {
        gold: '#fbbf24', cyan: '#38bdf8', blue: '#3b82f6',
        purple: '#a855f7', violet: '#a855f7', pink: '#ec4899',
        crimson: '#f43f5e', red: '#ef4444', green: '#4ade80', emerald: '#10b981'
    };
    if (map[raw]) return map[raw];
    return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : '#38bdf8';
}

function getUserTitleTagHTML(userName) {
    if (!userName || !shopState.titles || !shopState.titles[userName]) return '';
    const t = shopState.titles[userName];
    if (!t || !t.text) return '';
    const color = /^#[0-9a-fA-F]{3,8}$/.test(t.color || '') ? t.color : '#a855f7';
    return ' <span class="shop-custom-title" style="color:' + esc(color) + ';border-color:' + esc(color) + '88;background:' + esc(color) + '1a;">' + esc(t.text) + '</span>';
}

function getActivePinnedPost() {
    if (!shopState.pinnedPost || !shopState.pinnedPost.postId) return null;
    if (shopState.pinnedPost.expiresAt && Date.now() > Number(shopState.pinnedPost.expiresAt)) {
        return null;
    }
    return shopState.pinnedPost;
}

function getActivePinnedPostId() {
    const p = getActivePinnedPost();
    return p ? Number(p.postId) : null;
}

function buyCustomTitle() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы покупать титулы.')) return;
    const inp = document.querySelector('#shop input[type="text"]');
    const colInputs = document.querySelectorAll('#shop input[type="color"]');
    const text = inp ? inp.value.trim() : '';
    const color = colInputs[0] ? colInputs[0].value : '#a855f7';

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
    const colInputs = document.querySelectorAll('#shop input[type="color"]');
    const frameColorInp = colInputs.length > 1 ? colInputs[1] : colInputs[0];
    const color = frameColorInp ? frameColorInp.value : '#38bdf8';

    if (!spendGroshi(currentUser.name, SHOP_FRAME_PRICE, 'Покупка неоновой рамки аватара')) {
        toast('Недостаточно грошей! Нужно ' + SHOP_FRAME_PRICE + ' 🪙.', 'error');
        return;
    }

    shopState.frames[currentUser.name] = { owned: [color], active: color };
    saveShopState();
    refreshShopWidgets();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof updateTopAvatar === 'function') updateTopAvatar();
    toast('💫 Неоновая рамка аватара куплена и надета!', 'success');
}

function buyOrEquipAvatarFrame(frameId) {
    if (frameId && /^#[0-9a-fA-F]{6}$/.test(frameId)) {
        const colInputs = document.querySelectorAll('#shop input[type="color"]');
        const frameColorInp = colInputs.length > 1 ? colInputs[1] : colInputs[0];
        if (frameColorInp) frameColorInp.value = frameId;
    }
    buyAvatarFrame();
}

function findShopPinSelect() {
    return document.getElementById('shopPinPostSelect') ||
        document.getElementById('pinPostSelect') ||
        document.querySelector('#shop .shop-item-card:nth-child(3) select') ||
        document.querySelector('#shop select');
}
function buyPinPost() { return buyPinnedPostSlot(); }
function purchasePinnedPost() { return buyPinnedPostSlot(); }
function buyPostPin() { return buyPinnedPostSlot(); }
function buyPinnedPostSlot() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы закреплять посты.')) return;
    if (getActivePinnedPostId()) {
        toast('⏳ Слот закрепления сейчас занят! Дождитесь окончания 24 часов.', 'warn');
        return;
    }

    const sel = findShopPinSelect();
    const postId = sel ? Number(sel.value) : 0;
    if (!postId) {
        toast('Выберите свой пост из списка!', 'error');
        return;
    }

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
    if (!shopState.newspaperThemes || typeof shopState.newspaperThemes !== 'object') {
        shopState.newspaperThemes = {};
    }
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
    refreshShopWidgets();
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

    const top = document.createElement('div');
    top.className = 'shop-item-top';
    top.innerHTML = '<span class="shop-item-icon">📰</span>' +
        '<span class="shop-price-tag">' + (hasPaper ? '✓ Куплено' : (SHOP_NEWSPAPER_PRICE + ' 🪙')) + '</span>';

    const h3 = document.createElement('h3');
    h3.className = 'shop-item-title';
    h3.textContent = 'Тема «Ведомости Людограда»';

    const p = document.createElement('p');
    p.className = 'shop-item-desc';
    p.textContent = 'Эксклюзивное печатное оформление всего города в стиле старой архивной газеты. Остаётся навсегда.';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = hasPaper ? 'unban-btn' : 'publish-btn';
    btn.style.cssText = 'width:100%;margin-top:auto;';
    btn.textContent = hasPaper ? '✓ Куплено · Включить' : ('Купить за ' + SHOP_NEWSPAPER_PRICE + ' 🪙');
    btn.onclick = buyNewspaperTheme;

    card.appendChild(top);
    card.appendChild(h3);
    card.appendChild(p);
    card.appendChild(btn);
    grid.appendChild(card);
}

function refreshShopWidgets() {
    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const bal = (me && typeof getUserBalance === 'function') ? getUserBalance(me) : 0;

    const topBalPill = document.querySelector('#shop .header-card .shop-price-tag, #shop .feed-header .shop-price-tag, #shop .header-card > div:last-child, #shop .header-card > span:last-child');
    if (topBalPill && topBalPill.textContent.includes('Баланс')) {
        topBalPill.textContent = 'Баланс: ' + bal + ' 🪙';
    }

    const activeBar = document.querySelector('#shop .shop-active-bar');
    if (activeBar) {
        const items = [];
        if (me) {
            const tObj = shopState.titles[me];
            if (tObj && tObj.text) {
                const col = /^#[0-9a-fA-F]{3,8}$/.test(tObj.color || '') ? tObj.color : '#a855f7';
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:' + esc(col) + ';border-color:' + esc(col) + '88;background:' + esc(col) + '1a;">' +
                        '🏷️ ' + esc(tObj.text) +
                        '<button type="button" onclick="removeShopAttr(\'title\')" title="Снять титул" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0 0 0 2px;opacity:.8;">✕</button>' +
                    '</span>'
                );
            }
            const fCol = getUserFrameColor(me);
            if (fCol) {
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:' + esc(fCol) + ';border-color:' + esc(fCol) + '88;background:' + esc(fCol) + '1a;box-shadow:0 0 10px ' + esc(fCol) + '26;">' +
                        '💫 Неоновая рамка' +
                        '<button type="button" onclick="removeShopAttr(\'frame\')" title="Снять рамку" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0 0 0 2px;opacity:.8;">✕</button>' +
                    '</span>'
                );
            }
            if (shopState.newspaperThemes && shopState.newspaperThemes[me]) {
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:var(--gold);border-color:rgba(251,191,36,.5);background:rgba(251,191,36,.14);">' +
                        '📰 Ведомости Людограда' +
                    '</span>'
                );
            }
        }
        if (items.length > 0) {
            activeBar.style.display = 'flex';
            activeBar.innerHTML = '<span class="muted-text" style="font-weight:700;">Ваши атрибуты:</span> ' + items.join(' ');
        } else {
            activeBar.style.display = 'none';
            activeBar.innerHTML = '';
        }
    }

    const pinStatusBox = document.querySelector('#shop .shop-pin-status');
    if (pinStatusBox) {
        const activePinId = getActivePinnedPostId();
        if (activePinId && shopState.pinnedPost) {
            const leftMs = Math.max(0, Number(shopState.pinnedPost.expiresAt) - Date.now());
            const hrs = Math.floor(leftMs / 3600000);
            const mins = Math.floor((leftMs % 3600000) / 60000);
            pinStatusBox.innerHTML = '⏳ Слот занят (<strong>' + esc(shopState.pinnedPost.author || 'житель') + '</strong>) · освободится через ' + hrs + ' ч. ' + mins + ' мин.';
        } else {
            pinStatusBox.innerHTML = '🟢 Слот свободен — ваш пост поднимется на самый верх!';
        }
    }

    const sel = findShopPinSelect();
    if (sel) {
        const myPosts = Array.isArray(posts)
            ? posts.filter(function (p) { return p && p.author === me && !p.isAnon; }).slice(0, 25)
            : [];
        sel.innerHTML = myPosts.length === 0
            ? '<option value="">Нет доступных постов</option>'
            : myPosts.map(function (p) {
                return '<option value="' + p.id + '">' + esc(String(p.text || 'Пост без текста').slice(0, 48)) + '</option>';
            }).join('');
    }
    const pinCard = Array.from(document.querySelectorAll('#shop .shop-item-card')).find(function (c) {
        return c.textContent && c.textContent.includes('Закреп поста');
    });
    if (pinCard) {
        const pinBtn = pinCard.querySelector('button');
        if (pinBtn) pinBtn.onclick = buyPinnedPostSlot;
    }
    injectNewspaperShopCard();
}

function refreshShopWidgets() {
    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const bal = (me && typeof getUserBalance === 'function') ? getUserBalance(me) : 0;

    const topBalPill = document.querySelector('#shop .header-card .shop-price-tag, #shop .feed-header .shop-price-tag, #shop .header-card > div:last-child, #shop .header-card > span:last-child');
    if (topBalPill && topBalPill.textContent.includes('Баланс')) {
        topBalPill.textContent = 'Баланс: ' + bal + ' 🪙';
    }

    const activeBar = document.querySelector('#shop .shop-active-bar');
    if (activeBar) {
        const items = [];
        if (me) {
            const tObj = shopState.titles[me];
            if (tObj && tObj.text) {
                const col = /^#[0-9a-fA-F]{3,8}$/.test(tObj.color || '') ? tObj.color : '#a855f7';
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:' + esc(col) + ';border-color:' + esc(col) + '88;background:' + esc(col) + '1a;">' +
                        '🏷️ ' + esc(tObj.text) +
                        '<button type="button" onclick="removeShopAttr(\'title\')" title="Снять титул" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0 0 0 2px;opacity:.8;">✕</button>' +
                    '</span>'
                );
            }

            const fCol = getUserFrameColor(me);
            if (fCol) {
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:' + esc(fCol) + ';border-color:' + esc(fCol) + '88;background:' + esc(fCol) + '1a;box-shadow:0 0 10px ' + esc(fCol) + '26;">' +
                        '💫 Неоновая рамка' +
                        '<button type="button" onclick="removeShopAttr(\'frame\')" title="Снять рамку" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0 0 0 2px;opacity:.8;">✕</button>' +
                    '</span>'
                );
            }

            if (shopState.newspaperThemes && shopState.newspaperThemes[me]) {
                items.push(
                    '<span class="faction-badge" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;color:var(--gold);border-color:rgba(251,191,36,.5);background:rgba(251,191,36,.14);">' +
                        '📰 Ведомости Людограда' +
                    '</span>'
                );
            }
        }

        if (items.length > 0) {
            activeBar.style.display = 'flex';
            activeBar.innerHTML = '<span class="muted-text" style="font-weight:700;">Ваши атрибуты:</span> ' + items.join(' ');
        } else {
            activeBar.style.display = 'none';
            activeBar.innerHTML = '';
        }
    }

    const pinStatusBox = document.querySelector('#shop .shop-pin-status');
    if (pinStatusBox) {
        const activePinId = getActivePinnedPostId();
        if (activePinId && shopState.pinnedPost) {
            const leftMs = Math.max(0, Number(shopState.pinnedPost.expiresAt) - Date.now());
            const hrs = Math.floor(leftMs / 3600000);
            const mins = Math.floor((leftMs % 3600000) / 60000);
            pinStatusBox.innerHTML = '⏳ Слот занят (<strong>' + esc(shopState.pinnedPost.author || 'житель') + '</strong>) · освободится через ' + hrs + ' ч. ' + mins + ' мин.';
        } else {
            pinStatusBox.innerHTML = '🟢 Слот свободен — ваш пост поднимется на самый верх!';
        }
    }

    const myPosts = Array.isArray(posts)
        ? posts.filter(function (p) { return p && p.author === me && !p.isAnon; }).slice(0, 25)
        : [];
    const optionsHTML = myPosts.length === 0
        ? '<option value="">Нет доступных постов</option>'
        : myPosts.map(function (p) {
            return '<option value="' + p.id + '">' + esc(String(p.text || 'Пост без текста').slice(0, 48)) + '</option>';
        }).join('');

    const selects = document.querySelectorAll('#shop select');
    if (selects.length > 0) {
        selects[selects.length - 1].innerHTML = optionsHTML;
    }

    injectNewspaperShopCard();
}

// Подключаем рамки аватаров, титулы и закреп постов ко всему сайту
(function hookShopVisualsEverywhere() {
    if (typeof renderAvatarHTML === 'function') {
        const origAvatar = renderAvatarHTML;
        renderAvatarHTML = function (authorName, isSmall) {
            let html = origAvatar(authorName, isSmall);
            const fCol = getUserFrameColor(authorName);
            if (fCol) {
                html = html.replace('class="mini-avatar', 'style="border:2px solid ' + fCol + ';box-shadow:0 0 10px ' + fCol + ';" class="mini-avatar');
            }
            return html;
        };
    }

    if (typeof renderNickHTML === 'function') {
        const origNick = renderNickHTML;
        renderNickHTML = function (authorName) {
            return origNick(authorName) + getUserTitleTagHTML(authorName);
        };
    }

    if (typeof updateTopAvatar === 'function') {
        const origTopAv = updateTopAvatar;
        updateTopAvatar = function () {
            origTopAv();
            const avatarBox = document.getElementById('topProfileAvatar');
            if (!avatarBox || isGuestUser()) return;
            const fCol = getUserFrameColor(currentUser.name);
            avatarBox.style.border = fCol ? ('2px solid ' + fCol) : '';
            avatarBox.style.boxShadow = fCol ? ('0 0 10px ' + fCol) : '';
        };
        updateTopAvatar();
    }

    if (typeof renderProfile === 'function') {
        const origProf = renderProfile;
        renderProfile = function () {
            origProf();
            const targetName = viewingUserName || currentUser.name;
            const avatarEl = document.getElementById('passportAvatar');
            if (avatarEl) {
                const fCol = getUserFrameColor(targetName);
                avatarEl.style.borderColor = fCol || '';
                avatarEl.style.boxShadow = fCol ? ('0 0 22px ' + fCol + ', 0 8px 24px rgba(0,0,0,.45)') : '';
            }
        };
    }

    if (typeof renderPosts === 'function') {
        const origPosts = renderPosts;
        renderPosts = function () {
            const activePin = getActivePinnedPost();
            if (activePin && Array.isArray(posts)) {
                const idx = posts.findIndex(function (p) { return p && Number(p.id) === Number(activePin.postId); });
                if (idx > 0) {
                    const pinnedObj = posts.splice(idx, 1)[0];
                    posts.unshift(pinnedObj);
                }
            }
            origPosts();
            if (activePin) {
                const container = document.getElementById('postsContainer');
                const firstCard = container ? container.querySelector('.post-card') : null;
                if (firstCard && !firstCard.querySelector('.shop-pin-banner')) {
                    firstCard.classList.add('shop-pinned-post-card');
                    const banner = document.createElement('div');
                    banner.className = 'shop-pin-banner';
                    banner.textContent = '📌 Закреплено жителем ' + (activePin.author || '') + ' · Городская Лавка';
                    firstCard.insertBefore(banner, firstCard.firstChild);
                }
            }
        };
        renderPosts();
    }
})();

refreshShopWidgets();
if (typeof openTab === 'function') {
    const origOpenTabShop = openTab;
    openTab = function (tabName, clickedButton) {
        origOpenTabShop(tabName, clickedButton);
        if (tabName === 'shop') refreshShopWidgets();
    };
}
