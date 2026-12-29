/* =========================================================
   ЛЮДОГРАД · ЭКОНОМИКА, КОШЕЛЁК И ВАЛЮТА «ГРОШИ»
   ========================================================= */

let economyState = safeParse(localStorage.getItem('rp_economy')) || { balances: {}, daily: {}, tx: [] };
if (!economyState || typeof economyState !== 'object') economyState = { balances: {}, daily: {}, tx: [] };
if (!economyState.balances || typeof economyState.balances !== 'object') economyState.balances = {};
if (!economyState.daily || typeof economyState.daily !== 'object') economyState.daily = {};
if (!Array.isArray(economyState.tx)) economyState.tx = [];

let lastChatRewardAt = 0;

function formatGroshi(amount) {
    return Math.floor(Number(amount) || 0).toLocaleString('ru-RU') + ' 🪙';
}

function getUserBalance(userName) {
    if (!userName || userName === 'Гость') return 0;
    if (economyState.balances[userName] === undefined) economyState.balances[userName] = 50;
    return Math.floor(Number(economyState.balances[userName]) || 0);
}

function saveEconomyState() {
    localStorage.setItem('rp_economy', JSON.stringify(economyState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('economy', economyState);
    renderWalletInProfileMenu();
    const econPage = document.getElementById('economy');
    if (econPage && econPage.classList.contains('active')) renderEconomyPage();
}

function recordEconomyTx(from, to, amount, reason) {
    economyState.tx.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        from: from, to: to,
        amount: Math.floor(Number(amount) || 0),
        reason: reason || '',
        time: nowTime(),
        date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    });
    if (economyState.tx.length > 120) economyState.tx.length = 120;
}

function grantGroshi(userName, amount, reason, silent) {
    if (!userName || userName === 'Гость' || userName === 'Управа Людограда') return;
    const val = Math.floor(Number(amount) || 0);
    if (val <= 0) return;
    economyState.balances[userName] = getUserBalance(userName) + val;
    recordEconomyTx('Казна Людограда', userName, val, reason);
    saveEconomyState();
    if (!silent && currentUser && currentUser.name === userName) toast('+' + val + ' 🪙 · ' + reason, 'success');
}

function canClaimDailyGroshi(userName) {
    if (!userName || userName === 'Гость') return false;
    return (Date.now() - (Number(economyState.daily[userName]) || 0)) >= 86400000;
}

function getDailyCooldownText(userName) {
    const leftMs = 86400000 - (Date.now() - (Number(economyState.daily[userName]) || 0));
    if (leftMs <= 0) return 'Доступно сейчас';
    return 'Через ' + Math.floor(leftMs / 3600000) + ' ч. ' + Math.floor((leftMs % 3600000) / 60000) + ' мин.';
}

function claimDailyGroshi() {
    if (!requireAuthForAction('🔐 Войдите, чтобы получать ежедневное пособие.')) return;
    if (!canClaimDailyGroshi(currentUser.name)) {
        toast('⏳ Пособие уже получено. Следующее: ' + getDailyCooldownText(currentUser.name), 'warn');
        return;
    }
    economyState.daily[currentUser.name] = Date.now();
    grantGroshi(currentUser.name, 25, 'Ежедневное пособие гражданина');
}
function openTransferModal(presetRecipient) {
    if (!requireAuthForAction('🔐 Войдите, чтобы переводить гроши.')) return;
    const modal = document.getElementById('transferGroshiModal');
    const select = document.getElementById('transferRecipientSelect');
    const amountInp = document.getElementById('transferAmountInput');
    const noteInp = document.getElementById('transferNoteInput');
    const balLabel = document.getElementById('transferMyBalanceLabel');
    if (!modal || !select) return;

    select.innerHTML = '';
    Object.values(usersRegistry).filter(function (u) {
        return u && u.name && u.name !== currentUser.name && u.name !== 'Гость' && u.name !== 'Управа Людограда' && u.name !== 'Управа';
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ru'); }).forEach(function (u) {
        const opt = document.createElement('option');
        opt.value = u.name;
        opt.textContent = u.name + ' (@' + (u.username || '—') + ')';
        if (presetRecipient && u.name === presetRecipient) opt.selected = true;
        select.appendChild(opt);
    });

    if (balLabel) balLabel.textContent = formatGroshi(getUserBalance(currentUser.name));
    if (amountInp) amountInp.value = '';
    if (noteInp) noteInp.value = '';
    modal.classList.add('open');
    if (amountInp) amountInp.focus();
}

function closeTransferModal() {
    const m = document.getElementById('transferGroshiModal');
    if (m) m.classList.remove('open');
}

function submitGroshiTransfer() {
    if (!requireAuthForAction('🔐 Войдите, чтобы переводить гроши.')) return;
    const toName = document.getElementById('transferRecipientSelect').value;
    const amount = Math.floor(Number(document.getElementById('transferAmountInput').value) || 0);
    const note = document.getElementById('transferNoteInput').value.trim();

    if (!toName || !usersRegistry[toName]) { toast('Выбери получателя перевода!', 'error'); return; }
    if (amount <= 0) { toast('Укажи сумму больше 0 грошей.', 'error'); return; }
    const myBal = getUserBalance(currentUser.name);
    if (amount > myBal) { toast('Недостаточно грошей в кошельке!', 'error'); return; }

    economyState.balances[currentUser.name] = myBal - amount;
    economyState.balances[toName] = getUserBalance(toName) + amount;
    recordEconomyTx(currentUser.name, toName, amount, note ? 'Перевод: ' + note : 'Личный перевод');
    saveEconomyState();

    if (typeof addNotification === 'function') {
        addNotification(toName, currentUser.name, 'перевёл(а) вам ' + amount + ' 🪙' + (note ? ' («' + note + '»)' : ''), 'economy');
    }
    closeTransferModal();
    toast('✅ Переведено ' + formatGroshi(amount) + ' жителю ' + toName, 'success');
}

function devEmitOrConfiscateGroshi(isAdd) {
    if (!isDev()) return;
    const targetName = document.getElementById('devEconTargetSelect').value;
    const amount = Math.floor(Number(document.getElementById('devEconAmountInput').value) || 0);
    const reason = document.getElementById('devEconReasonInput').value.trim() || (isAdd ? 'Выплата из казны Архитектора' : 'Конфискация в казну');
    if (!targetName || amount <= 0) { toast('Выбери жителя и укажи сумму!', 'error'); return; }

    const cur = getUserBalance(targetName);
    if (isAdd) {
        economyState.balances[targetName] = cur + amount;
        recordEconomyTx('Архитектор (Эмиссия)', targetName, amount, reason);
        if (typeof addNotification === 'function' && targetName !== currentUser.name) {
            addNotification(targetName, 'Управа Людограда', 'начислила вам ' + amount + ' 🪙 (' + reason + ')', 'economy');
        }
        toast('Начислено ' + formatGroshi(amount) + ' → ' + targetName, 'success');
    } else {
        const actual = Math.min(cur, amount);
        economyState.balances[targetName] = Math.max(0, cur - actual);
        recordEconomyTx(targetName, 'Казна Людограда', actual, reason);
        toast('Списано ' + formatGroshi(actual) + ' у ' + targetName, 'warn');
    }
    document.getElementById('devEconAmountInput').value = '';
    document.getElementById('devEconReasonInput').value = '';
    saveEconomyState();
}

function renderWalletInProfileMenu() {
    const dropdown = document.getElementById('topProfileDropdown');
    if (!dropdown || isGuestUser()) return;
    let walletCard = document.getElementById('dropdownWalletCard');
    if (!walletCard) {
        walletCard = document.createElement('div');
        walletCard.id = 'dropdownWalletCard';
        walletCard.className = 'wallet-dropdown-card';
        const firstDivider = dropdown.querySelector('.dropdown-divider');
        if (firstDivider) dropdown.insertBefore(walletCard, firstDivider);
        else dropdown.prepend(walletCard);
    }
    const bal = getUserBalance(currentUser.name);
    const dailyReady = canClaimDailyGroshi(currentUser.name);
    walletCard.innerHTML =
        '<div class="wallet-top-row"><span class="wallet-label">🪙 Кошелёк</span><strong class="wallet-amount">' + formatGroshi(bal) + '</strong></div>' +
        '<div class="wallet-actions-row">' +
            '<button type="button" class="wallet-mini-btn primary" onclick="event.stopPropagation(); document.getElementById(\'topProfileDropdown\').classList.remove(\'open\'); openTransferModal();">💸 Перевод</button>' +
            '<button type="button" class="wallet-mini-btn' + (dailyReady ? ' glow' : '') + '" onclick="event.stopPropagation(); claimDailyGroshi();" title="' + esc(getDailyCooldownText(currentUser.name)) + '">' + (dailyReady ? '🎁 +25 🪙' : '⏳ Пособие') + '</button>' +
        '</div>';
}
function renderEconomyPage() {
    const myBalEl = document.getElementById('econMyBalanceValue');
    const dailyBtn = document.getElementById('econDailyClaimBtn');
    const dailyHint = document.getElementById('econDailyHint');
    const richListEl = document.getElementById('econRichList');
    const txListEl = document.getElementById('econTxList');
    const devBox = document.getElementById('econDevTreasuryBox');
    if (!richListEl || !txListEl) return;

    const isGuest = isGuestUser();
    if (myBalEl) myBalEl.textContent = isGuest ? '0 🪙 (Войдите)' : formatGroshi(getUserBalance(currentUser.name));

    if (dailyBtn && dailyHint) {
        if (isGuest) { dailyBtn.disabled = true; dailyHint.textContent = 'Доступно гражданам с паспортом'; }
        else if (canClaimDailyGroshi(currentUser.name)) { dailyBtn.disabled = false; dailyBtn.textContent = '🎁 Забрать пособие (+25 🪙)'; dailyHint.textContent = 'Ежедневная выплата от Управы готова'; }
        else { dailyBtn.disabled = true; dailyBtn.textContent = '✓ Пособие получено'; dailyHint.textContent = getDailyCooldownText(currentUser.name); }
    }

    if (devBox) {
        if (isDev()) {
            devBox.style.display = 'flex';
            const sel = document.getElementById('devEconTargetSelect');
            if (sel && sel.options.length === 0) {
                Object.values(usersRegistry).filter(function (u) {
                    return u && u.name && u.name !== 'Гость' && u.name !== 'Управа Людограда' && u.name !== 'Управа';
                }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ru'); }).forEach(function (u) {
                    const opt = document.createElement('option');
                    opt.value = u.name; opt.textContent = u.name; sel.appendChild(opt);
                });
            }
        } else { devBox.style.display = 'none'; }
    }

    const citizens = Object.values(usersRegistry).filter(function (u) {
        return u && u.name && u.name !== 'Гость' && u.name !== 'Управа Людограда' && u.name !== 'Управа';
    }).map(function (u) { return { name: u.name, balance: getUserBalance(u.name) }; }).sort(function (a, b) { return b.balance - a.balance; });

    richListEl.innerHTML = citizens.length === 0 ? '<div class="empty-chat-hint">Граждан пока нет.</div>' : '';
    citizens.forEach(function (c, idx) {
        const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '#' + (idx + 1)));
        const row = document.createElement('div');
        row.className = 'econ-rich-row';
        row.innerHTML =
            '<div class="econ-rich-left"><span class="econ-rank-badge">' + medal + '</span>' + renderAvatarHTML(c.name, true) + renderNickHTML(c.name) + '</div>' +
            '<div class="econ-rich-right"><span class="econ-bal-pill">' + formatGroshi(c.balance) + '</span>' +
            (!isGuest && c.name !== currentUser.name ? '<button type="button" class="faction-edit-btn" style="padding:4px 8px;font-size:11px;" onclick="openTransferModal(\'' + attrStr(c.name) + '\')" title="Перевести">💸</button>' : '') + '</div>';
        richListEl.appendChild(row);
    });

    txListEl.innerHTML = economyState.tx.length === 0 ? '<div class="empty-chat-hint">История переводов пока пуста.</div>' : '';
    economyState.tx.slice(0, 40).forEach(function (t) {
        const row = document.createElement('div');
        row.className = 'econ-tx-row';
        row.innerHTML =
            '<div class="econ-tx-top"><span><strong>' + esc(t.from) + '</strong> → <strong>' + esc(t.to) + '</strong></span><span class="econ-tx-amount">+' + formatGroshi(t.amount) + '</span></div>' +
            '<div class="econ-tx-sub"><span>' + esc(t.reason || 'Перевод') + '</span><span>' + esc((t.date ? t.date + ' ' : '') + (t.time || '')) + '</span></div>';
        txListEl.appendChild(row);
    });
}

if (typeof createPost === 'function') {
    const origCreatePostEcon = createPost;
    createPost = function () {
        const beforeLen = Array.isArray(posts) ? posts.length : 0;
        origCreatePostEcon();
        if (Array.isArray(posts) && posts.length > beforeLen && !isGuestUser()) grantGroshi(currentUser.name, 15, 'Публикация на Площади');
    };
}
if (typeof addComment === 'function') {
    const origAddCommentEcon = addComment;
    addComment = function (postId) {
        const post = posts.find(function (p) { return p && p.id === postId; });
        const beforeC = post && Array.isArray(post.comments) ? post.comments.length : 0;
        origAddCommentEcon(postId);
        const afterC = post && Array.isArray(post.comments) ? post.comments.length : 0;
        if (afterC > beforeC && !isGuestUser()) grantGroshi(currentUser.name, 5, 'Комментарий под постом');
    };
}
if (typeof sendChatMessage === 'function') {
    const origSendChatEcon = sendChatMessage;
    sendChatMessage = function () {
        const ch = chats.find(function (c) { return c && c.id === activeChatId; });
        const beforeM = ch && Array.isArray(ch.messages) ? ch.messages.length : 0;
        origSendChatEcon();
        const afterM = ch && Array.isArray(ch.messages) ? ch.messages.length : 0;
        if (afterM > beforeM && !isGuestUser() && (Date.now() - lastChatRewardAt > 60000)) {
            lastChatRewardAt = Date.now();
            grantGroshi(currentUser.name, 2, 'Общение в беседе', true);
        }
    };
}
if (typeof createSuggestion === 'function') {
    const origCreateSugEcon = createSuggestion;
    createSuggestion = function () {
        const beforeS = Array.isArray(suggestions) ? suggestions.length : 0;
        origCreateSugEcon();
        if (Array.isArray(suggestions) && suggestions.length > beforeS && !isGuestUser()) grantGroshi(currentUser.name, 10, 'Идея для Управы');
    };
}
if (typeof toggleTopProfileMenu === 'function') {
    const origToggleProfileMenuEcon = toggleTopProfileMenu;
    toggleTopProfileMenu = function (event) { origToggleProfileMenuEcon(event); renderWalletInProfileMenu(); };
}
if (typeof openTab === 'function') {
    const origOpenTabEcon = openTab;
    openTab = function (tabName, clickedButton) { origOpenTabEcon(tabName, clickedButton); if (tabName === 'economy') renderEconomyPage(); };
}
if (typeof renderProfile === 'function') {
    const origRenderProfileEcon = renderProfile;
    renderProfile = function () {
        origRenderProfileEcon();
        const targetName = viewingUserName || currentUser.name;
        const metaEl = document.getElementById('passportMeta');
        const actionsBox = document.getElementById('passportActionButtons');
        if (metaEl && targetName !== 'Управа Людограда' && targetName !== 'Гость' && !metaEl.innerHTML.includes('🪙')) {
            metaEl.innerHTML += ' • <strong style="color:var(--gold);">' + formatGroshi(getUserBalance(targetName)) + '</strong>';
        }
        if (actionsBox && targetName !== currentUser.name && !isGuestUser() && targetName !== 'Управа Людограда' && !actionsBox.querySelector('.transfer-passport-btn')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'faction-edit-btn action-sm transfer-passport-btn';
            btn.style.borderColor = 'rgba(251, 191, 36, 0.5)';
            btn.style.color = '#fbbf24';
            btn.textContent = '💸 Перевести гроши';
            btn.onclick = function () { openTransferModal(targetName); };
            actionsBox.insertBefore(btn, actionsBox.children[1] || null);
        }
    };
}
renderWalletInProfileMenu();
