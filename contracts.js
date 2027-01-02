/* =========================================================
   ЛЮДОГРАД · БИРЖА КОНТРАКТОВ В ГОРОДСКОЙ ЛАВКЕ
   ========================================================= */

let contractsList = safeParse(localStorage.getItem('rp_contracts')) || [];
if (!Array.isArray(contractsList)) contractsList = [];

function saveContractsList() {
    localStorage.setItem('rp_contracts', JSON.stringify(contractsList));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('contracts', contractsList);
    }
}

function createCityContract() {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы создавать контракты.')) return;
    if (!canUserWrite()) return;

    const titleInp = document.getElementById('contractTitleInput');
    const descInp = document.getElementById('contractDescInput');
    const rewardInp = document.getElementById('contractRewardInput');

    const title = titleInp ? titleInp.value.trim() : '';
    const desc = descInp ? descInp.value.trim() : '';
    const reward = Math.floor(Number(rewardInp ? rewardInp.value : 0) || 0);

    if (!title) { toast('Укажите суть поручения!', 'error'); return; }
    if (reward < 10) { toast('Минимальная награда — 10 🪙.', 'error'); return; }

    if (!spendGroshi(currentUser.name, reward, 'Резерв по контракту «' + title + '»')) {
        toast('Недостаточно грошей для заморозки награды!', 'error');
        return;
    }

    contractsList.unshift({
        id: Date.now(),
        title: title,
        desc: desc || '',
        reward: reward,
        client: currentUser.name,
        worker: null,
        takenAt: 0,
        status: 'open',
        createdAt: Date.now()
    });

    if (titleInp) titleInp.value = '';
    if (descInp) descInp.value = '';
    if (rewardInp) rewardInp.value = '50';

    saveContractsList();
    if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
    else if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    if (typeof pushCityNews === 'function') {
        pushCityNews('📋', 'БИРЖА: ' + currentUser.name + ' выставил(а) контракт «' + title + '» на ' + reward + ' 🪙!');
    }
    toast('📋 Контракт размещён! ' + reward + ' 🪙 заморожены в гарант-резерве.', 'success');
}

function takeCityContract(contractId) {
    if (!requireAuthForAction('🔐 Войдите в паспорт, чтобы брать заказы.')) return;
    if (!canUserWrite()) return;
    const c = contractsList.find(function (x) { return x && Number(x.id) === Number(contractId); });
    if (!c || c.status !== 'open') return;
    if (c.client === currentUser.name) {
        toast('Нельзя взять собственный контракт!', 'warn');
        return;
    }

    c.worker = currentUser.name;
    c.takenAt = Date.now();
    c.status = 'in_progress';
    saveContractsList();
    if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    toast('🤝 Вы взялись за контракт «' + c.title + '»!', 'success');
}

function releaseStaleContract(contractId) {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    const c = contractsList.find(function (x) { return x && Number(x.id) === Number(contractId); });
    if (!c || c.status !== 'in_progress') return;
    if (c.client !== currentUser.name) return;

    c.worker = null;
    c.takenAt = 0;
    c.status = 'open';
    saveContractsList();
    if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    toast('🔄 Исполнитель снят из-за просрочки, контракт снова открыт.', 'info');
}

function completeCityContract(contractId) {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    const c = contractsList.find(function (x) { return x && Number(x.id) === Number(contractId); });
    if (!c || c.status !== 'in_progress' || !c.worker) return;

    const isDeveloper = (typeof isDev === 'function' && isDev());
    if (c.client !== currentUser.name && !isDeveloper) {
        toast('Подтвердить выполнение может только заказчик!', 'error');
        return;
    }

    c.status = 'done';
    c.doneAt = Date.now();
    if (typeof grantGroshi === 'function') {
        grantGroshi(c.worker, c.reward, 'Оплата по контракту «' + c.title + '»');
    }
    if (typeof addWorkbookEntry === 'function') {
        addWorkbookEntry(c.worker, 'Выполнил(а) контракт «' + c.title + '» для ' + c.client + ' (+' + c.reward + ' 🪙)');
        addWorkbookEntry(c.client, 'Закрыл(а) контракт «' + c.title + '» с исполнителем ' + c.worker);
    }

    saveContractsList();
    if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
    else if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    if (typeof pushCityNews === 'function') {
        pushCityNews('✅', 'СДЕЛКА ЗАКРЫТА: ' + c.worker + ' выполнил(а) контракт «' + c.title + '» за ' + c.reward + ' 🪙!');
    }
    toast('✅ Работа принята! ' + c.reward + ' 🪙 переведены исполнителю ' + c.worker + '.', 'success');
}

function cancelCityContract(contractId) {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    const c = contractsList.find(function (x) { return x && Number(x.id) === Number(contractId); });
    if (!c || c.status !== 'open') return;

    const isDeveloper = (typeof isDev === 'function' && isDev());
    if (c.client !== currentUser.name && !isDeveloper) return;

    c.status = 'cancelled';
    if (typeof grantGroshi === 'function') {
        grantGroshi(c.client, c.reward, 'Возврат резерва за отменённый контракт «' + c.title + '»');
    }
    saveContractsList();
    if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
    else if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    toast('↩️ Контракт отменён, ' + c.reward + ' 🪙 возвращены в кошелёк.', 'info');
}

function canManageCityContracts() {
    if (typeof currentUser === 'undefined' || !currentUser) return false;
    const role = String(currentUser.role || '').toLowerCase();
    const name = String(currentUser.name || '');
    return role === 'dev' || role === 'developer' || role === 'admin' || role === 'moderator' || name === 'Фоделев';
}

function adminDeleteCityContract(contractId) {
    if (!canManageCityContracts()) return;
    const idx = contractsList.findIndex(function (x) { return x && Number(x.id) === Number(contractId); });
    if (idx === -1) return;
    const c = contractsList[idx];

    if ((c.status === 'open' || c.status === 'in_progress') && c.client && typeof grantGroshi === 'function') {
        grantGroshi(c.client, c.reward, 'Возврат резерва (лот удалён Управой)');
    }

    contractsList.splice(idx, 1);
    saveContractsList();
    if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
    else if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
    toast('🗑 Лот удалён с Биржи.', 'info');
}

function formatContractUserLink(userName) {
    if (!userName) return '';
    const nickHtml = typeof renderNickHTML === 'function' ? renderNickHTML(userName) : ('<strong>' + esc(userName) + '</strong>');
    return '<span onclick="if(typeof openUserProfile===\'function\')openUserProfile(\'' + attrStr(userName) + '\')" style="cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;" title="Открыть паспорт">' + nickHtml + '</span>';
}

function disputeCityContract(contractId) {
    if (!requireAuthForAction('🔐 Войдите в паспорт.')) return;
    const c = contractsList.find(function (x) { return x && Number(x.id) === Number(contractId); });
    if (!c) return;

    const opponent = c.client === currentUser.name ? c.worker : c.client;
    if (typeof openTab === 'function') openTab('court');
    setTimeout(function () {
        if (typeof openSubmitClaimModal === 'function') openSubmitClaimModal();
        const accSel = document.getElementById('claimAccusedSelect');
        const descInp = document.getElementById('claimDescInput');
        const fineInp = document.getElementById('claimFineInput');
        if (accSel && opponent) {
            const hasOpt = Array.from(accSel.options).some(function (o) { return o.value === opponent; });
            if (hasOpt) accSel.value = opponent;
        }
        if (descInp) descInp.value = 'Спор по контракту Биржи «' + c.title + '» (замороженный резерв: ' + c.reward + ' 🪙). Прошу суд рассмотреть исполнение обязательств.';
        if (fineInp) fineInp.value = String(c.reward);
    }, 150);
}

function renderContractsBoard(container) {
    const wrap = container || document.getElementById('shopContractsWrap');
    if (!wrap) return;

    const me = (!isGuestUser() && currentUser) ? currentUser.name : '';
    const canModerate = canManageCityContracts();
    wrap.innerHTML = '';

    const creator = document.createElement('div');
    creator.className = 'econ-panel-box';
    creator.style.marginBottom = '16px';

    const cTitle = document.createElement('div');
    cTitle.className = 'econ-panel-title';
    cTitle.textContent = '📋 Разместить новый контракт (гроши замораживаются до сдачи работы)';
    creator.appendChild(cTitle);

    const row1 = document.createElement('div');
    row1.style.cssText = 'display:grid;grid-template-columns:1fr 120px auto;gap:8px;margin-top:10px;';

    const tInp = document.createElement('input');
    tInp.id = 'contractTitleInput';
    tInp.type = 'text';
    tInp.placeholder = 'Суть поручения (напр. Написать манифест или защитить в суде)';

    const rInp = document.createElement('input');
    rInp.id = 'contractRewardInput';
    rInp.type = 'number';
    rInp.min = '10';
    rInp.value = '50';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'publish-btn';
    addBtn.textContent = '+ Выставить';
    addBtn.onclick = createCityContract;

    row1.appendChild(tInp);
    row1.appendChild(rInp);
    row1.appendChild(addBtn);
    creator.appendChild(row1);

    const dInp = document.createElement('input');
    dInp.id = 'contractDescInput';
    dInp.type = 'text';
    dInp.placeholder = 'Детали и требования к исполнению (необязательно)...';
    dInp.style.cssText = 'width:100%;margin-top:8px;';
    creator.appendChild(dInp);

    wrap.appendChild(creator);

    const visible = contractsList.filter(function (c) { return c && c.status !== 'cancelled'; }).slice(0, 20);
    if (visible.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'econ-panel-box muted-text';
        empty.textContent = 'На Бирже пока тихо — создайте первый заказ сверху!';
        wrap.appendChild(empty);
        return;
    }

    const listEl = document.createElement('div');
    listEl.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    visible.forEach(function (c) {
        const card = document.createElement('div');
        card.className = 'econ-panel-box';
        card.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:14px 16px;';

        const top = document.createElement('div');
        top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;';

        const left = document.createElement('div');
        let stHtml = '🟢 Свободен · ищет исполнителя';
        if (c.status === 'in_progress') {
            stHtml = '⏳ В работе у ' + formatContractUserLink(c.worker);
        } else if (c.status === 'done') {
            stHtml = '✅ Выполнил ' + formatContractUserLink(c.worker);
        }
        left.innerHTML = '<strong style="font-size:15px;">' + esc(c.title) + '</strong>' +
            '<div class="muted-text" style="font-size:12px;margin-top:3px;">Заказчик: ' + formatContractUserLink(c.client) + ' · ' + stHtml + '</div>';

        const price = document.createElement('span');
        price.className = 'shop-price-tag';
        price.style.fontSize = '14px';
        price.textContent = '🔒 ' + c.reward + ' 🪙';

        top.appendChild(left);
        top.appendChild(price);
        card.appendChild(top);

        if (c.desc) {
            const descEl = document.createElement('div');
            descEl.className = 'post-text';
            descEl.style.fontSize = '13.5px';
            descEl.textContent = c.desc;
            card.appendChild(descEl);
        }

        const acts = document.createElement('div');
        acts.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:2px;';

        if (c.status === 'open' && me && me !== c.client) {
            const bTake = document.createElement('button');
            bTake.type = 'button';
            bTake.className = 'publish-btn';
            bTake.style.padding = '6px 14px';
            bTake.textContent = '🤝 Взяться за работу';
            bTake.onclick = function () { takeCityContract(c.id); };
            acts.appendChild(bTake);
        }
        if (c.status === 'open' && me === c.client) {
            const bCancel = document.createElement('button');
            bCancel.type = 'button';
            bCancel.className = 'sug-filter-btn';
            bCancel.textContent = 'Отменить и вернуть ' + c.reward + ' 🪙';
            bCancel.onclick = function () { cancelCityContract(c.id); };
            acts.appendChild(bCancel);
        }
        if (c.status === 'in_progress' && me === c.client) {
            const bDone = document.createElement('button');
            bDone.type = 'button';
            bDone.className = 'unban-btn';
            bDone.textContent = '✅ Принять и выплатить ' + c.reward + ' 🪙';
            bDone.onclick = function () { completeCityContract(c.id); };
            acts.appendChild(bDone);

            if (c.takenAt && (Date.now() - Number(c.takenAt) > 24 * 3600000)) {
                const bDrop = document.createElement('button');
                bDrop.type = 'button';
                bDrop.className = 'sug-filter-btn';
                bDrop.textContent = '🔄 Снять просроченного исполнителя';
                bDrop.onclick = function () { releaseStaleContract(c.id); };
                acts.appendChild(bDrop);
            }
        }
        if (c.status === 'in_progress' && (me === c.client || me === c.worker)) {
            const bCourt = document.createElement('button');
            bCourt.type = 'button';
            bCourt.className = 'sug-filter-btn';
            bCourt.textContent = '⚖️ Подать спор в Суд';
            bCourt.onclick = function () { disputeCityContract(c.id); };
            acts.appendChild(bCourt);
        }
        if (canModerate) {
            const bDel = document.createElement('button');
            bDel.type = 'button';
            bDel.className = 'ban-btn';
            bDel.style.marginLeft = 'auto';
            bDel.textContent = '🗑 Удалить лот';
            bDel.onclick = function () { adminDeleteCityContract(c.id); };
            acts.appendChild(bDel);
        }

        if (acts.children.length > 0) card.appendChild(acts);
        listEl.appendChild(card);
    });

    wrap.appendChild(listEl);
}