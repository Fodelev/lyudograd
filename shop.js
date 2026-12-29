/* =========================================================
   ЛЮДОГРАД · ГОРОДСКАЯ ЛАВКА (МАГАЗИН ЗА ГРОШИ)
   ========================================================= */

const SHOP_PRICES = {
    title: 400,
    frame: 180,
    pin: 250
};

let shopState = safeParse(localStorage.getItem('rp_shop')) || {
    titles: {},      // userName -> { text, color }
    frames: {},      // userName -> color
    pinnedPost: null // { postId, author, expiresAt }
};
if (!shopState || typeof shopState !== 'object') shopState = { titles: {}, frames: {}, pinnedPost: null };
if (!shopState.titles || typeof shopState.titles !== 'object') shopState.titles = {};
if (!shopState.frames || typeof shopState.frames !== 'object') shopState.frames = {};

function saveShopState() {
    localStorage.setItem('rp_shop', JSON.stringify(shopState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('shop', shopState);
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    const pp = document.getElementById('profile');
    if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
    const sp = document.getElementById('shop');
    if (sp && sp.classList.contains('active')) renderShopPage();
}

function getActivePinnedPost() {
    if (!shopState.pinnedPost || !shopState.pinnedPost.postId) return null;
    if (Date.now() >= Number(shopState.pinnedPost.expiresAt || 0)) {
        shopState.pinnedPost = null;
        localStorage.setItem('rp_shop', JSON.stringify(shopState));
        return null;
    }
    const exists = Array.isArray(posts) && posts.some(function (p) { return p && p.id === shopState.pinnedPost.postId; });
    if (!exists) return null;
    return shopState.pinnedPost;
}

function buyCustomTitle() {
    if (!requireAuthForAction('🔐 Войдите, чтобы покупать товары в лавке.')) return;
    const textInp = document.getElementById('shopTitleTextInput');
    const colorInp = document.getElementById('shopTitleColorInput');
    if (!textInp || !colorInp) return;

    const text = textInp.value.trim();
    const color = colorInp.value;
    if (!text) { toast('Введи текст своего титула!', 'error'); return; }
    if (text.length > 22) { toast('Максимум 22 символа для титула.', 'error'); return; }
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) { toast('Некорректный цвет.', 'error'); return; }

    const bal = getUserBalance(currentUser.name);
    if (bal < SHOP_PRICES.title) {
        toast('Не хватает грошей! Нужно ' + SHOP_PRICES.title + ' 🪙 (у вас ' + bal + ' 🪙).', 'error');
        return;
    }
    if (!confirm('Купить кастомный титул «' + text + '» за ' + SHOP_PRICES.title + ' 🪙?')) return;

    economyState.balances[currentUser.name] = bal - SHOP_PRICES.title;
    recordEconomyTx(currentUser.name, 'Городская Лавка', SHOP_PRICES.title, 'Покупка титула «' + text + '»');
    saveEconomyState();

    shopState.titles[currentUser.name] = { text: text, color: color };
    textInp.value = '';
    saveShopState();
    toast('🏷️ Титул «' + text + '» успешно установлен!', 'success');
}

function devRemoveUserTitle(targetName) {
    if (!isDev()) return;
    if (!shopState.titles[targetName]) return;
    if (!confirm('Удалить титул жителя «' + targetName + '» БЕЗ возврата грошей?')) return;

    const removedText = shopState.titles[targetName].text;
    delete shopState.titles[targetName];
    saveShopState();

    if (typeof addAdminLog === 'function') {
        addAdminLog('🚫 Конфискация титула', '#f87171',
            'Разработчик <strong>' + esc(currentUser.name) + '</strong> удалил титул «' + esc(removedText) + '» у жителя <strong>' + esc(targetName) + '</strong> без возврата средств.');
    }
    if (typeof addNotification === 'function') {
        addNotification(targetName, 'Управа Людограда', 'удалила ваш титул «' + removedText + '» за нарушение правил (без возврата средств)', 'profile');
    }
    toast('Титул удалён без возврата средств.', 'warn');
}
function removeMyCustomTitle() {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    if (!shopState.titles[currentUser.name]) return;
    if (!confirm('Снять и удалить свой титул? Потраченные гроши не возвращаются!')) return;

    delete shopState.titles[currentUser.name];
    saveShopState();
    toast('Титул удалён.', 'info');
}

function removeMyAvatarFrame() {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    if (!shopState.frames[currentUser.name]) return;
    if (!confirm('Снять и удалить неоновую рамку аватара? Потраченные гроши не возвращаются!')) return;

    delete shopState.frames[currentUser.name];
    saveShopState();
    toast('Неоновая рамка удалена.', 'info');
}
function buyAvatarFrame() {
    if (!requireAuthForAction('🔐 Войдите, чтобы покупать товары в лавке.')) return;
    const colorInp = document.getElementById('shopFrameColorInput');
    if (!colorInp) return;

    const color = colorInp.value;
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) { toast('Некорректный цвет.', 'error'); return; }

    const bal = getUserBalance(currentUser.name);
    if (bal < SHOP_PRICES.frame) {
        toast('Не хватает грошей! Нужно ' + SHOP_PRICES.frame + ' 🪙 (у вас ' + bal + ' 🪙).', 'error');
        return;
    }
    if (!confirm('Купить неоновую рамку вокруг аватара за ' + SHOP_PRICES.frame + ' 🪙?')) return;

    economyState.balances[currentUser.name] = bal - SHOP_PRICES.frame;
    recordEconomyTx(currentUser.name, 'Городская Лавка', SHOP_PRICES.frame, 'Покупка неоновой рамки аватара');
    saveEconomyState();

    shopState.frames[currentUser.name] = color;
    saveShopState();
    toast('💫 Неоновая рамка установлена!', 'success');
}

function buyPinPost24h() {
    if (!requireAuthForAction('🔐 Войдите, чтобы закреплять посты.')) return;

    const activePin = getActivePinnedPost();
    if (activePin) {
        toast('⏳ Место закрепа сейчас занято постом от ' + activePin.author + '. Подождите окончания срока.', 'warn');
        return;
    }

    const select = document.getElementById('shopPinPostSelect');
    if (!select || !select.value) {
        toast('Выбери свой пост из списка!', 'error');
        return;
    }

    const postId = Number(select.value);
    const targetPost = Array.isArray(posts) ? posts.find(function (p) { return p && p.id === postId && p.author === currentUser.name; }) : null;
    if (!targetPost) {
        toast('Пост не найден или принадлежит не вам.', 'error');
        return;
    }

    const bal = getUserBalance(currentUser.name);
    if (bal < SHOP_PRICES.pin) {
        toast('Не хватает грошей! Нужно ' + SHOP_PRICES.pin + ' 🪙 (у вас ' + bal + ' 🪙).', 'error');
        return;
    }
    if (!confirm('Закрепить выбранный пост на вершине Площади на 24 часа за ' + SHOP_PRICES.pin + ' 🪙?')) return;

    economyState.balances[currentUser.name] = bal - SHOP_PRICES.pin;
    recordEconomyTx(currentUser.name, 'Городская Лавка', SHOP_PRICES.pin, 'Закреп поста на 24 часа');
    saveEconomyState();

    shopState.pinnedPost = {
        postId: targetPost.id,
        author: currentUser.name,
        expiresAt: Date.now() + (24 * 60 * 60 * 1000)
    };
    saveShopState();
    toast('📌 Пост закреплён на вершине Площади на 24 часа!', 'success');
}

function devUnpinShopPost() {
    if (!isDev() || !shopState.pinnedPost) return;
    if (!confirm('Принудительно снять платный закреп с Площади?')) return;
    shopState.pinnedPost = null;
    saveShopState();
    toast('Закреп снят Разработчиком.', 'info');
}
function renderShopPage() {
    const balEl = document.getElementById('shopMyBalanceBadge');
    const pinStatusBox = document.getElementById('shopPinSlotStatus');
    const pinSelect = document.getElementById('shopPinPostSelect');
    const pinBtn = document.getElementById('shopBuyPinBtn');
    const myItemsBox = document.getElementById('shopMyActiveItems');
    if (!balEl) return;

    const isGuest = isGuestUser();
    balEl.textContent = isGuest ? '0 🪙 (Войдите)' : formatGroshi(getUserBalance(currentUser.name));

    // Текущие купленные атрибуты игрока
    if (myItemsBox) {
        if (isGuest) {
            myItemsBox.innerHTML = '<div class="muted-text">Войдите в паспорт, чтобы совершать покупки.</div>';
        } else {
            const myTitle = shopState.titles[currentUser.name];
            const myFrame = shopState.frames[currentUser.name];
            let itemsHTML = '';
            if (myTitle) {
                itemsHTML += '<span class="shop-custom-title" style="color:' + esc(myTitle.color) + ';border-color:' + esc(myTitle.color) + ';background:' + esc(myTitle.color) + '1a;display:inline-flex;align-items:center;gap:6px;">' +
                    esc(myTitle.text) +
                    '<button type="button" onclick="removeMyCustomTitle()" title="Снять титул (без возврата грошей)" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0;line-height:1;opacity:0.8;">✕</button>' +
                '</span>';
            }
            if (myFrame) {
                itemsHTML += '<span class="faction-badge" style="color:' + esc(myFrame) + ';border-color:' + esc(myFrame) + ';display:inline-flex;align-items:center;gap:6px;">' +
                    '💫 Рамка аватара активна' +
                    '<button type="button" onclick="removeMyAvatarFrame()" title="Снять рамку (без возврата грошей)" style="background:none;border:none;color:inherit;cursor:pointer;font-size:11px;padding:0;line-height:1;opacity:0.8;">✕</button>' +
                '</span>';
            }
            myItemsBox.innerHTML = itemsHTML || '<div class="muted-text">У вас пока нет активных покупок из лавки.</div>';

        }
    }

    // Статус слота закрепа на 24 часа
    const activePin = getActivePinnedPost();
    if (pinStatusBox && pinSelect && pinBtn) {
        if (activePin) {
            const leftMs = Math.max(0, activePin.expiresAt - Date.now());
            const hrs = Math.floor(leftMs / 3600000);
            const mins = Math.floor((leftMs % 3600000) / 60000);
            pinStatusBox.innerHTML = '🔒 <strong>Слот занят:</strong> пост от ' + renderNickHTML(activePin.author) + ' (освободится через ' + hrs + ' ч. ' + mins + ' мин.)';
            pinSelect.style.display = 'none';
            pinBtn.disabled = true;
            pinBtn.textContent = 'Слот занят на 24ч';
        } else {
            pinStatusBox.innerHTML = '🟢 <strong>Слот свободен!</strong> Ваш пост будет висеть первым на Площади ровно 24 часа.';
            pinSelect.style.display = 'block';
            pinBtn.disabled = isGuest;
            pinBtn.textContent = 'Купить за ' + SHOP_PRICES.pin + ' 🪙';

            pinSelect.innerHTML = '';
            const myPosts = (!isGuest && Array.isArray(posts))
                ? posts.filter(function (p) { return p && p.author === currentUser.name; })
                : [];
            if (myPosts.length === 0) {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = 'Сначала опубликуйте хотя бы один пост';
                pinSelect.appendChild(opt);
                pinBtn.disabled = true;
            } else {
                myPosts.forEach(function (p) {
                    const opt = document.createElement('option');
                    opt.value = p.id;
                    const shortTxt = String(p.text || 'Пост без текста').slice(0, 48);
                    opt.textContent = shortTxt + (String(p.text || '').length > 48 ? '...' : '');
                    pinSelect.appendChild(opt);
                });
            }
        }
    }
}

// 1. Отображение кастомного титула рядом с ником
if (typeof renderNickHTML === 'function') {
    const origRenderNickShop = renderNickHTML;
    renderNickHTML = function (authorName) {
        let html = origRenderNickShop(authorName);
        const titleObj = shopState && shopState.titles && shopState.titles[authorName];
        if (titleObj && titleObj.text && authorName !== 'Управа Людограда') {
            const col = /^#[0-9a-fA-F]{3,8}$/.test(titleObj.color || '') ? titleObj.color : '#a9bcff';
            html += ' <span class="shop-custom-title" style="color:' + col + ';border-color:' + col + ';background:' + col + '1a;">' + esc(titleObj.text) + '</span>';
        }
        return html;
    };
}

// 2. Отображение купленной цветной рамки на аватарке
if (typeof renderAvatarHTML === 'function') {
    const origRenderAvatarShop = renderAvatarHTML;
    renderAvatarHTML = function (authorName, isSmall) {
        let html = origRenderAvatarShop(authorName, isSmall);
        const frameCol = shopState && shopState.frames && shopState.frames[authorName];
        if (frameCol && /^#[0-9a-fA-F]{3,8}$/.test(frameCol) && authorName !== 'Управа Людограда') {
            html = html.replace('class="mini-avatar', 'style="border-color:' + frameCol + ';box-shadow:0 0 0 1.5px ' + frameCol + ', 0 0 10px ' + frameCol + '99;" class="mini-avatar');
        }
        return html;
    };
}

// 3. Поднятие закреплённого поста на самый верх ленты + подсветка плашкой
if (typeof renderPosts === 'function') {
    const origRenderPostsShop = renderPosts;
    renderPosts = function () {
        const activePin = getActivePinnedPost();
        if (activePin && Array.isArray(posts)) {
            const idx = posts.findIndex(function (p) { return p && p.id === activePin.postId; });
            if (idx > 0) {
                const pinnedObj = posts.splice(idx, 1)[0];
                posts.unshift(pinnedObj);
            }
        }

        origRenderPostsShop();

        if (activePin) {
            const container = document.getElementById('postsContainer');
            const firstCard = container ? container.querySelector('.post-card') : null;
            if (firstCard) {
                firstCard.classList.add('shop-pinned-post-card');
                const leftMs = Math.max(0, activePin.expiresAt - Date.now());
                const hrs = Math.floor(leftMs / 3600000);
                const mins = Math.floor((leftMs % 3600000) / 60000);

                const banner = document.createElement('div');
                banner.className = 'shop-pin-banner';
                banner.innerHTML =
                    '<span>📌 <strong>ЗАКРЕПЛЕНО НА ПЛОЩАДИ</strong> • осталось ' + hrs + ' ч. ' + mins + ' мин.</span>' +
                    (isDev() ? '<button type="button" class="unpin-btn" style="color:#f87171;font-size:12px;" onclick="devUnpinShopPost()">✕ Снять закреп</button>' : '');
                firstCard.insertBefore(banner, firstCard.firstChild);
            }
        }
    };
}

// 4. Рамка в паспорте + кнопка удаления запретного титула в меню Разработчика
if (typeof renderProfile === 'function') {
    const origRenderProfileShop = renderProfile;
    renderProfile = function () {
        origRenderProfileShop();
        const targetName = viewingUserName || currentUser.name;
        const avatarEl = document.getElementById('passportAvatar');
        const frameCol = shopState && shopState.frames && shopState.frames[targetName];
        if (avatarEl) {
            if (frameCol && /^#[0-9a-fA-F]{3,8}$/.test(frameCol)) {
                avatarEl.style.borderColor = frameCol;
                avatarEl.style.boxShadow = '0 0 24px ' + frameCol + '99';
            } else {
                avatarEl.style.borderColor = '#141823';
                avatarEl.style.boxShadow = '0 8px 24px rgba(0, 0, 0, .45)';
            }
        }

        if (isDev() && targetName !== currentUser.name && shopState.titles && shopState.titles[targetName]) {
            const dropdown = document.getElementById('godActionsDropdown');
            if (dropdown && !dropdown.querySelector('.dev-del-title-btn')) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'god-menu-item danger dev-del-title-btn';
                btn.textContent = '🚫 Удалить титул без возврата';
                btn.onclick = function () { devRemoveUserTitle(targetName); };
                dropdown.insertBefore(btn, dropdown.firstChild);
            }
        }
    };
}

if (typeof openTab === 'function') {
    const origOpenTabShop = openTab;
    openTab = function (tabName, clickedButton) {
        origOpenTabShop(tabName, clickedButton);
        if (tabName === 'shop') renderShopPage();
    };
}
if (typeof renderPosts === 'function') renderPosts();
if (typeof renderChats === 'function') renderChats();
if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
const activeProfilePage = document.getElementById('profile');
if (activeProfilePage && activeProfilePage.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
