/* =========================================================
   ЛЮДОГРАД · ЗАКРЫТЫЕ ШТАБЫ ДВИЖЕНИЙ (ТАКТИЧЕСКИЙ КАНАЛ)
   ========================================================= */

let factionHqState = safeParse(localStorage.getItem('rp_faction_hq')) || {};
// Структура: { factionId: { directive: '', messages: } }
if (!factionHqState || typeof factionHqState !== 'object' || Array.isArray(factionHqState)) {
    factionHqState = {};
}

let activeHqFactionId = null;

function saveFactionHqState() {
    localStorage.setItem('rp_faction_hq', JSON.stringify(factionHqState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('faction_hq', factionHqState);
    }
    if (activeHqFactionId) renderFactionHqModal();
}

function canAccessFactionHq(f) {
    if (!f || f.isSystem || isGuestUser() || !currentUser || !currentUser.name) return false;
    if (typeof isDev === 'function' && isDev()) return true;
    const members = Array.isArray(f.members) ? f.members : [];
    return f.leader === currentUser.name || members.includes(currentUser.name);
}

function ensureHqBucket(factionId) {
    const key = String(factionId);
    if (!factionHqState[key] || typeof factionHqState[key] !== 'object') {
        factionHqState[key] = { directive: '', messages: [] };
    }
    if (!Array.isArray(factionHqState[key].messages)) {
        factionHqState[key].messages = [];
    }
    return factionHqState[key];
}

function openFactionHq(factionId) {
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f) return;
    if (!canAccessFactionHq(f)) {
        toast('🔒 Доступ запрещён! Штаб открыт только для участников движения.', 'error');
        return;
    }

    activeHqFactionId = factionId;
    ensureHqBucket(factionId);
    renderFactionHqModal();

    const modal = document.getElementById('factionHqModal');
    if (modal) modal.classList.add('open');

    setTimeout(function () {
        const box = document.getElementById('hqMessagesViewport');
        if (box) box.scrollTop = box.scrollHeight;
        const inp = document.getElementById('hqMessageInput');
        if (inp) inp.focus();
    }, 50);
}

function closeFactionHq() {
    const modal = document.getElementById('factionHqModal');
    if (modal) modal.classList.remove('open');
    activeHqFactionId = null;
}

function editFactionHqDirective() {
    if (!activeHqFactionId) return;
    const f = factions.find(function (x) { return x && x.id === activeHqFactionId; });
    if (!f) return;

    const canEdit = (typeof isDev === 'function' && isDev()) ||
        f.leader === currentUser.name ||
        (typeof hasFactionPerm === 'function' && hasFactionPerm(f, currentUser.name, 'canEdit'));
    if (!canEdit) {
        toast('Только глава или офицеры могут менять директиву штаба!', 'error');
        return;
    }

    const bucket = ensureHqBucket(f.id);
    const nextDir = prompt('Введите текст приказа / директивы для всех участников штаба (оставьте пустым, чтобы убрать):', bucket.directive || '');
    if (nextDir === null) return;

    bucket.directive = nextDir.trim().slice(0, 260);
    saveFactionHqState();
    toast('📌 Директива штаба обновлена.', 'success');
}
function sendFactionHqMessage() {
    if (!activeHqFactionId || isGuestUser()) return;
    const f = factions.find(function (x) { return x && x.id === activeHqFactionId; });
    if (!f || !canAccessFactionHq(f)) return;

    const inp = document.getElementById('hqMessageInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;

    let roleBadge = 'Участник';
    let roleColor = f.color || '#5b7cfa';
    if (f.leader === currentUser.name) {
        roleBadge = '👑 Глава движения';
        roleColor = '#fbbf24';
    } else if (typeof getMemberRoleObj === 'function') {
        const rObj = getMemberRoleObj(f, currentUser.name);
        if (rObj) {
            roleBadge = rObj.name;
            roleColor = rObj.color || roleColor;
        }
    }

    const bucket = ensureHqBucket(f.id);
    bucket.messages.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        author: currentUser.name,
        roleBadge: roleBadge,
        roleColor: roleColor,
        text: text,
        time: nowTime(),
        date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    });

    if (bucket.messages.length > 150) {
        bucket.messages = bucket.messages.slice(-150);
    }

    inp.value = '';
    saveFactionHqState();

    const box = document.getElementById('hqMessagesViewport');
    if (box) box.scrollTop = box.scrollHeight;
    inp.focus();
}

function deleteFactionHqMessage(msgId) {
    if (!activeHqFactionId) return;
    const f = factions.find(function (x) { return x && x.id === activeHqFactionId; });
    if (!f) return;

    const bucket = ensureHqBucket(f.id);
    const msg = bucket.messages.find(function (m) { return m && m.id === msgId; });
    if (!msg) return;

    const canDel = (typeof isDev === 'function' && isDev()) ||
        f.leader === currentUser.name ||
        msg.author === currentUser.name;
    if (!canDel) return;

    bucket.messages = bucket.messages.filter(function (m) { return m.id !== msgId; });
    saveFactionHqState();
}
function renderFactionHqModal() {
    if (!activeHqFactionId) return;
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === activeHqFactionId; }) : null;
    if (!f || !canAccessFactionHq(f)) {
        closeFactionHq();
        return;
    }

    const fTitle = f.name || f.title || 'Движение';
    const fColor = /^#[0-9a-fA-F]{3,8}$/.test(f.color || '') ? f.color : '#5b7cfa';
    const bucket = ensureHqBucket(f.id);

    const shell = document.getElementById('hqModalShell');
    if (shell) {
        shell.style.borderColor = fColor + '77';
        shell.style.boxShadow = '0 24px 64px rgba(0,0,0,.85), 0 0 36px ' + fColor + '22';
    }

    const emblemEl = document.getElementById('hqHeaderEmblem');
    if (emblemEl) {
        emblemEl.innerHTML = f.avatar
            ? '<div class="faction-emblem-circle" style="width:42px;height:42px;border-color:' + esc(fColor) + ';"><img src="' + esc(f.avatar) + '" alt=""></div>'
            : '<div class="faction-emblem-circle" style="width:42px;height:42px;border-color:' + esc(fColor) + ';background:' + esc(fColor) + '22;color:' + esc(fColor) + ';">🛡️</div>';
    }

    const titleEl = document.getElementById('hqHeaderTitle');
    if (titleEl) {
        titleEl.style.color = fColor;
        titleEl.textContent = 'Штаб: «' + fTitle + '»';
    }

    // Полоса участников штаба
    const rosterEl = document.getElementById('hqRosterStrip');
    if (rosterEl) {
        const members = Array.isArray(f.members) ? f.members : [];
        rosterEl.innerHTML = members.map(function (m) {
            const isL = m === f.leader;
            const rObj = !isL && typeof getMemberRoleObj === 'function' ? getMemberRoleObj(f, m) : null;
            const badge = isL ? '👑' : (rObj ? '🎖️' : '');
            return '<span class="hq-member-pill" title="' + esc(m) + '">' +
                renderAvatarHTML(m, true) +
                '<span>' + esc(m) + '</span>' +
                (badge ? '<span style="font-size:11px;">' + badge + '</span>' : '') +
            '</span>';
        }).join('');
    }

    // Блок директивы штаба
    const dirBox = document.getElementById('hqDirectiveBox');
    if (dirBox) {
        const canEdit = (typeof isDev === 'function' && isDev()) ||
            f.leader === currentUser.name ||
            (typeof hasFactionPerm === 'function' && hasFactionPerm(f, currentUser.name, 'canEdit'));

        if (bucket.directive) {
            dirBox.style.display = 'flex';
            dirBox.style.borderColor = fColor + '55';
            dirBox.innerHTML =
                '<div style="min-width:0;">' +
                    '<div style="font-size:10.5px;font-weight:800;letter-spacing:.8px;color:' + esc(fColor) + ';">📌 ДИРЕКТИВА ШТАБА</div>' +
                    '<div style="font-size:13px;color:#fff;margin-top:2px;line-height:1.4;">' + esc(bucket.directive) + '</div>' +
                '</div>' +
                (canEdit ? '<button type="button" class="faction-edit-btn" style="padding:4px 9px;font-size:11px;flex-shrink:0;" onclick="editFactionHqDirective()">✏️</button>' : '');
        } else if (canEdit) {
            dirBox.style.display = 'flex';
            dirBox.style.borderColor = 'var(--border)';
            dirBox.innerHTML =
                '<span class="muted-text" style="font-size:12px;">Директива штаба не задана</span>' +
                '<button type="button" class="faction-edit-btn" style="padding:4px 10px;font-size:11.5px;" onclick="editFactionHqDirective()">📌 Закрепить приказ</button>';
        } else {
            dirBox.style.display = 'none';
        }
    }

    // Лента сообщений штаба
    const viewport = document.getElementById('hqMessagesViewport');
    if (viewport) {
        if (bucket.messages.length === 0) {
            viewport.innerHTML =
                '<div style="text-align:center;padding:42px 16px;color:var(--mute);">' +
                    '<div style="font-size:32px;margin-bottom:8px;">📡</div>' +
                    '<div style="font-size:14px;color:var(--dim);font-weight:700;">Закрытый канал связи «' + esc(fTitle) + '» активен</div>' +
                    '<div style="font-size:12px;margin-top:4px;">Переписку видят только бойцы этого движения. Передайте первое сообщение в штаб!</div>' +
                '</div>';
        } else {
            viewport.innerHTML = bucket.messages.map(function (m) {
                const isMine = currentUser && m.author === currentUser.name;
                const canDel = (typeof isDev === 'function' && isDev()) || f.leader === currentUser.name || isMine;
                return '<div class="hq-radio-card' + (isMine ? ' mine' : '') + '" style="border-left-color:' + esc(m.roleColor || fColor) + ';">' +
                    '<div class="hq-radio-top">' +
                        '<div style="display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap;">' +
                            renderAvatarHTML(m.author, true) +
                            renderNickHTML(m.author) +
                            '<span class="shop-custom-title" style="color:' + esc(m.roleColor || fColor) + ';border-color:' + esc(m.roleColor || fColor) + '66;background:' + esc(m.roleColor || fColor) + '18;">' + esc(m.roleBadge || 'Участник') + '</span>' +
                        '</div>' +
                        '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
                            '<span class="msg-time">' + esc((m.date ? m.date + ' ' : '') + (m.time || '')) + '</span>' +
                            (canDel ? '<button type="button" onclick="deleteFactionHqMessage(' + m.id + ')" style="background:none;border:none;color:var(--mute);cursor:pointer;font-size:11px;padding:0;" title="Удалить">✕</button>' : '') +
                        '</div>' +
                    '</div>' +
                    '<div class="hq-radio-text">' + esc(m.text || '') + '</div>' +
                '</div>';
            }).join('');
        }
    }
}

// Встраиваем стильную кнопку «🛡️ Штаб движения» в карточки партий для их участников
if (typeof renderFactions === 'function') {
    const origRenderFactionsHq = renderFactions;
    renderFactions = function () {
        origRenderFactionsHq();

        const container = document.getElementById('factionsContainer');
        if (!container || !Array.isArray(factions)) return;

        container.querySelectorAll('.faction-card').forEach(function (card, index) {
            const f = factions[index];
            if (!f || f.isSystem || !canAccessFactionHq(f)) return;
            if (card.querySelector('.faction-hq-enter-btn')) return;

            const fColor = /^#[0-9a-fA-F]{3,8}$/.test(f.color || '') ? f.color : '#5b7cfa';
            const msgCount = (factionHqState[String(f.id)] && Array.isArray(factionHqState[String(f.id)].messages))
                ? factionHqState[String(f.id)].messages.length
                : 0;

            const bar = document.createElement('div');
            bar.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'faction-hq-enter-btn';
            btn.style.borderColor = fColor + '88';
            btn.style.boxShadow = '0 0 16px ' + fColor + '26';
            btn.innerHTML = '<span>🛡️ Войти в закрытый штаб</span>' +
                (msgCount > 0 ? '<span class="hq-msg-counter" style="background:' + esc(fColor) + ';">' + msgCount + '</span>' : '');
            btn.onclick = function () { openFactionHq(f.id); };

            const lockHint = document.createElement('span');
            lockHint.className = 'muted-text';
            lockHint.style.fontSize = '11.5px';
            lockHint.textContent = '🔒 Закрытый канал партии';

            bar.appendChild(btn);
            bar.appendChild(lockHint);
            card.appendChild(bar);
        });
    };
    renderFactions();
}
