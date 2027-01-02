/* =========================================================
   ЛЮДОГРАД · ПОТЁРТЫЙ КЛЮЧ И «ЧЁРНЫЙ РЫНОК» В ЛАВКЕ
   ========================================================= */

let blackMarketState = safeParse(localStorage.getItem('rp_black_market')) || {
    keys: {},
    shields: {},
    wiretapCooldowns: {}
};
if (!blackMarketState.keys) blackMarketState.keys = {};
if (!blackMarketState.shields) blackMarketState.shields = {};
if (!blackMarketState.wiretapCooldowns) blackMarketState.wiretapCooldowns = {};

let activeShopSubtab = 'official';

const BM_KEY_PRICE = 600;
const BM_ANON_PRICE = 100;
const BM_WIRETAP_PRICE = 250;
const BM_SHIELD_PRICE = 200;

function saveBlackMarketState() {
    localStorage.setItem('rp_black_market', JSON.stringify(blackMarketState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('black_market', blackMarketState);
    }
}

function hasBlackMarketKey(userName) {
    return Boolean(userName && blackMarketState.keys && blackMarketState.keys[userName]);
}

function buyBlackMarketKey() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы покупать товары.')) return;
    const me = currentUser.name;
    if (hasBlackMarketKey(me)) {
        switchShopSubtab('black');
        return;
    }
    if (!spendGroshi(me, BM_KEY_PRICE, 'Покупка загадочного ключа в Лавке')) {
        toast('Недостаточно грошей! Нужно ' + BM_KEY_PRICE + ' 🪙.', 'error');
        return;
    }
    blackMarketState.keys[me] = true;
    saveBlackMarketState();
    if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
    switchShopSubtab('black');
    toast('🗝️ Ключ провернулся в замке... За прилавком открылась потайная дверь!', 'success');
}

function publishBlackMarketLeak() {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    if (!canUserWrite()) return;
    const me = currentUser.name;
    if (!hasBlackMarketKey(me)) return;

    const inp = document.getElementById('bmAnonPostText');
    const text = inp ? inp.value.trim() : '';
    if (!text) { toast('Напишите текст анонимного вброса!', 'error'); return; }

    if (!spendGroshi(me, BM_ANON_PRICE, 'Анонимный вброс на Чёрном рынке')) {
        toast('Недостаточно грошей! Нужно ' + BM_ANON_PRICE + ' 🪙.', 'error');
        return;
    }

    const newPost = {
        id: Date.now(),
        author: '🕵️ Тайный осведомитель',
        realAuthor: me,
        isBlackMarketLeak: true,
        text: text,
        time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
        createdAt: Date.now(),
        likes: [],
        dislikes: [],
        userReactions: {},
        comments: [],
        views: 1
    };

    if (Array.isArray(posts)) {
        posts.unshift(newPost);
        if (typeof savePosts === 'function') savePosts();
        else if (typeof renderPosts === 'function') renderPosts();
    }
    if (inp) inp.value = '';
    if (typeof pushCityNews === 'function') {
        pushCityNews('🕵️', 'СЛУХИ ПЛОЩАДИ: в городе появился свежий анонимный вброс от Тайного осведомителя!');
    }
    refreshBlackMarketUI();
    toast('🕵️ Анонимный вброс опубликован на Общей площади!', 'success');
}

function useBlackMarketWiretap() {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    if (!canUserWrite()) return;
    const me = currentUser.name;
    if (!hasBlackMarketKey(me)) return;

    const lastCd = Number(blackMarketState.wiretapCooldowns[me] || 0);
    if (lastCd && Date.now() < lastCd) {
        const hrs = Math.ceil((lastCd - Date.now()) / 3600000);
        toast('⏳ Жучок перезаряжается! Осталось примерно ' + hrs + ' ч.', 'warn');
        return;
    }

    const sel = document.getElementById('bmWiretapFactionSelect');
    const targetId = sel ? Number(sel.value) : 0;
    if (!targetId || !Array.isArray(factions)) {
        toast('Выберите партию для прослушки!', 'error');
        return;
    }

    const targetFaction = factions.find(function (f) { return f && Number(f.id) === targetId; });
    if (!targetFaction) { toast('Партия не найдена.', 'error'); return; }
    const fName = targetFaction.name || targetFaction.title || 'Неизвестная партия';

    if (!spendGroshi(me, BM_WIRETAP_PRICE, 'Установка жучка в штаб «' + fName + '»')) {
        toast('Недостаточно грошей! Нужно ' + BM_WIRETAP_PRICE + ' 🪙.', 'error');
        return;
    }

    blackMarketState.wiretapCooldowns[me] = Date.now() + 24 * 3600000;

    const shieldExp = Number(blackMarketState.shields[targetId] || 0);
    if (shieldExp > Date.now()) {
        saveBlackMarketState();
        refreshBlackMarketUI();
        if (typeof pushCityNews === 'function') {
            pushCityNews('🛡️', 'КОНТРРАЗВЕДКА: попытка прослушки штаба партии «' + fName + '» провалилась — сработал шифратор!');
        }
        toast('🛡️ Провал! В штабе партии «' + fName + '» работает глушилка. Сигнал подавлен!', 'warn');
        return;
    }

    const hqStore = (typeof factionHqState !== 'undefined' && factionHqState)
        ? factionHqState
        : (safeParse(localStorage.getItem('rp_faction_hq')) || {});
    const bucket = hqStore ? (hqStore[String(targetId)] || hqStore[targetId]) : null;
    const msgs = (bucket && Array.isArray(bucket.messages)) ? bucket.messages : [];
    const textMsgs = msgs.filter(function (m) { return m && m.text && String(m.text).trim().length > 2; });

    if (textMsgs.length === 0) {
        saveBlackMarketState();
        refreshBlackMarketUI();
        toast('📡 Жучок установлен, но в закрытом штабе «' + fName + '» пока пусто — перехватывать нечего!', 'info');
        return;
    }

    const leaked = textMsgs[Math.floor(Math.random() * textMsgs.length)];
    const leakPost = {
        id: Date.now(),
        author: '📡 Перехват радиограммы',
        realAuthor: me,
        isBlackMarketLeak: true,
        text: '🔒 УТЕЧКА ИЗ ЗАКРЫТОГО ШТАБА ПАРТИИ «' + fName + '»:\n\n' +
              '«' + leaked.text + '»\n— передал(а) ' + (leaked.author || 'участник штаба') + ' (' + (leaked.time || 'архив') + ')',
        time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
        createdAt: Date.now(),
        likes: [],
        dislikes: [],
        userReactions: {},
        comments: [],
        views: 1
    };

    if (Array.isArray(posts)) {
        posts.unshift(leakPost);
        if (typeof savePosts === 'function') savePosts();
        else if (typeof renderPosts === 'function') renderPosts();
    }
    if (typeof pushCityNews === 'function') {
        pushCityNews('📡', 'УТЕЧКА ДНЯ: в сеть слита секретная переписка из закрытого штаба партии «' + fName + '»!');
    }
    saveBlackMarketState();
    refreshBlackMarketUI();
    toast('📡 Перехват успешен! Сообщение из штаба «' + fName + '» слито на Площадь!', 'success');
}

function buyBlackMarketShield() {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    const me = currentUser.name;
    if (!hasBlackMarketKey(me)) return;

    const sel = document.getElementById('bmShieldFactionSelect');
    const targetId = sel ? Number(sel.value) : 0;
    if (!targetId || !Array.isArray(factions)) {
        toast('Выберите партию для установки шифратора!', 'error');
        return;
    }

    const targetFaction = factions.find(function (f) { return f && Number(f.id) === targetId; });
    if (!targetFaction) { toast('Партия не найдена.', 'error'); return; }
    const fName = targetFaction.name || targetFaction.title || 'партии';

    if (!spendGroshi(me, BM_SHIELD_PRICE, 'Шифратор штаба для «' + fName + '»')) {
        toast('Недостаточно грошей! Нужно ' + BM_SHIELD_PRICE + ' 🪙.', 'error');
        return;
    }

    blackMarketState.shields[targetId] = Date.now() + 24 * 3600000;
    saveBlackMarketState();
    refreshBlackMarketUI();
    toast('🛡️ Шифратор активирован! Штаб «' + fName + '» защищён от прослушки на 24 часа.', 'success');
}

function switchShopSubtab(tab) {
    if (tab === 'black' || tab === 'contracts') {
        activeShopSubtab = tab;
    } else {
        activeShopSubtab = 'official';
    }
    refreshBlackMarketUI();
}

function makeBmCard(borderColor, icon, priceText, title, desc, controlEl, btnText, btnBg, onClickFn) {
    const card = document.createElement('div');
    card.className = 'shop-item-card';
    card.style.borderColor = borderColor;

    const top = document.createElement('div');
    top.className = 'shop-item-top';
    const ic = document.createElement('span');
    ic.className = 'shop-item-icon';
    ic.textContent = icon;
    const pr = document.createElement('span');
    pr.className = 'shop-price-tag';
    pr.style.color = borderColor.startsWith('rgba') ? 'var(--gold)' : borderColor;
    pr.textContent = priceText;
    top.appendChild(ic);
    top.appendChild(pr);

    const h3 = document.createElement('h3');
    h3.className = 'shop-item-title';
    h3.textContent = title;

    const p = document.createElement('p');
    p.className = 'shop-item-desc';
    p.textContent = desc;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'publish-btn';
    btn.style.cssText = 'width:100%;margin-top:auto;background:' + btnBg + ';';
    btn.textContent = btnText;
    btn.onclick = onClickFn;

    card.appendChild(top);
    card.appendChild(h3);
    card.appendChild(p);
    if (controlEl) card.appendChild(controlEl);
    card.appendChild(btn);
    return card;
}

function refreshBlackMarketUI() {
    const shopPage = document.getElementById('shop');
    if (!shopPage) return;

    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const unlocked = hasBlackMarketKey(me);
    if (!unlocked && activeShopSubtab === 'black') activeShopSubtab = 'official';

    const officialGrid = shopPage.querySelector('.shop-grid');
    if (!officialGrid) return;

    const oldKeyCard = document.getElementById('shopMysteriousKeyCard');
    if (oldKeyCard) oldKeyCard.remove();

    const keyCard = makeBmCard(
        'rgba(251,191,36,.45)',
        '🗝️',
        unlocked ? '✓ Открыто' : (BM_KEY_PRICE + ' 🪙'),
        'Потёртый ключ без бирки',
        'Тяжёлый ключ из потемневшего металла. На бирке выцарапано лишь: «Не для лишних глаз. Открывает дверь за прилавком, когда площадь засыпает».',
        null,
        unlocked ? '✓ Дверь открыта · Войти' : ('Купить за ' + BM_KEY_PRICE + ' 🪙'),
        unlocked ? '#166534' : '',
        buyBlackMarketKey
    );
    keyCard.id = 'shopMysteriousKeyCard';
    officialGrid.appendChild(keyCard);

    let subNav = document.getElementById('shopSubtabsNav');
    if (!subNav) {
        subNav = document.createElement('div');
        subNav.id = 'shopSubtabsNav';
        subNav.style.cssText = 'display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;';
        officialGrid.parentNode.insertBefore(subNav, officialGrid);
    }
    subNav.style.display = 'flex';
    subNav.innerHTML = '';

    const b1 = document.createElement('button');
    b1.type = 'button';
    b1.className = 'sug-filter-btn ' + (activeShopSubtab === 'official' ? 'active' : '');
    b1.textContent = '🏪 Официальная витрина';
    b1.onclick = function () { switchShopSubtab('official'); };
    subNav.appendChild(b1);

    const b2 = document.createElement('button');
    b2.type = 'button';
    b2.className = 'sug-filter-btn ' + (activeShopSubtab === 'contracts' ? 'active' : '');
    b2.textContent = '📋 Биржа контрактов';
    b2.onclick = function () { switchShopSubtab('contracts'); };
    subNav.appendChild(b2);

    if (unlocked) {
        const b3 = document.createElement('button');
        b3.type = 'button';
        b3.className = 'sug-filter-btn ' + (activeShopSubtab === 'black' ? 'active' : '');
        b3.style.cssText = activeShopSubtab === 'black'
            ? 'background:#7f1d1d;border-color:#dc2626;color:#fff;'
            : 'border-color:rgba(220,38,38,.45);color:#f87171;';
        b3.textContent = '🕶️ Чёрный рынок';
        b3.onclick = function () { switchShopSubtab('black'); };
        subNav.appendChild(b3);
    }

    let bmGrid = document.getElementById('shopBlackMarketGrid');
    if (!bmGrid) {
        bmGrid = document.createElement('div');
        bmGrid.id = 'shopBlackMarketGrid';
        bmGrid.className = 'shop-grid';
        officialGrid.parentNode.insertBefore(bmGrid, officialGrid.nextSibling);
    }

    let contractsWrap = document.getElementById('shopContractsWrap');
    if (!contractsWrap) {
        contractsWrap = document.createElement('div');
        contractsWrap.id = 'shopContractsWrap';
        officialGrid.parentNode.insertBefore(contractsWrap, bmGrid.nextSibling);
    }

    officialGrid.style.display = activeShopSubtab === 'official' ? '' : 'none';
    bmGrid.style.display = (unlocked && activeShopSubtab === 'black') ? '' : 'none';
    contractsWrap.style.display = activeShopSubtab === 'contracts' ? '' : 'none';

    if (activeShopSubtab === 'contracts' && typeof renderContractsBoard === 'function') {
        renderContractsBoard(contractsWrap);
        return;
    }

    if (!unlocked || activeShopSubtab !== 'black') return;

    bmGrid.innerHTML = '';

    const ta = document.createElement('textarea');
    ta.id = 'bmAnonPostText';
    ta.rows = 2;
    ta.placeholder = 'Текст тайного вброса...';
    ta.style.cssText = 'width:100%;margin-bottom:8px;resize:vertical;';
    bmGrid.appendChild(makeBmCard(
        '#f87171',
        '🕵️',
        BM_ANON_PRICE + ' 🪙',
        'Анонимный вброс',
        'Публикует пост на Общей площади от имени «🕵️ Тайный осведомитель». Имя отправителя скрыто.',
        ta,
        'Запустить вброс за ' + BM_ANON_PRICE + ' 🪙',
        '#991b1b',
        publishBlackMarketLeak
    ));

    const makeFactionSel = function (id) {
        const s = document.createElement('select');
        s.id = id;
        s.style.cssText = 'width:100%;margin-bottom:8px;';
        (Array.isArray(factions) ? factions : []).forEach(function (f) {
            const o = document.createElement('option');
            o.value = f.id;
            o.textContent = f.name || f.title || 'Партия';
            s.appendChild(o);
        });
        return s;
    };

    bmGrid.appendChild(makeBmCard(
        '#f87171',
        '📡',
        BM_WIRETAP_PRICE + ' 🪙',
        'Жучок в закрытый штаб',
        'Вытаскивает 1 случайное сообщение из закрытого штаба партии и сливает его на Площадь (раз в 24 ч.).',
        makeFactionSel('bmWiretapFactionSelect'),
        'Поставить жучок за ' + BM_WIRETAP_PRICE + ' 🪙',
        '#991b1b',
        useBlackMarketWiretap
    ));

    bmGrid.appendChild(makeBmCard(
        '#38bdf8',
        '🛡️',
        BM_SHIELD_PRICE + ' 🪙',
        'Шифратор штаба (24 ч.)',
        'Глушит любые жучки в штабе выбранной партии на 24 часа. Враг сгорит в «Ведомостях».',
        makeFactionSel('bmShieldFactionSelect'),
        'Включить защиту за ' + BM_SHIELD_PRICE + ' 🪙',
        '#0369a1',
        buyBlackMarketShield
    ));
}

if (typeof refreshShopWidgets === 'function') {
    const origRefreshShop = refreshShopWidgets;
    refreshShopWidgets = function () {
        origRefreshShop();
        refreshBlackMarketUI();
    };
}
refreshBlackMarketUI();