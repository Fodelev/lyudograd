/* =========================================================
   ЛЮДОГРАД · ДВИЖЕНИЯ И ПАРТИИ
   ========================================================= */

let factions = safeParse(localStorage.getItem('rp_factions')) || [
    {
        id: 1,
        isSystem: true,
        isClosed: true,
        name: 'Управа Людограда',
        desc: 'Официальный орган управления городом абсолютного безумия.',
        color: '#4a6ee0',
        leader: 'Управа Людограда',
        members: ['Управа Людограда']
    }
];
if (!Array.isArray(factions)) factions = [];

const UPRAVA_NAME = 'Управа Людограда';
const UPRAVA_DESC = 'Официальный орган управления городом абсолютного безумия.';
const UPRAVA_COLOR = '#4a6ee0';

let editingFactionId = null;

function factionIdArg(id) {
    return (typeof id === 'number') ? String(id) : "'" + attrStr(id) + "'";
}

function factionColor(f) {
    const c = String((f && f.color) || '');
    return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#4a6ee0';
}

function isOfficialUpravaShape(f) {
    if (!f) return false;
    const desc = String(f.desc || '').toLowerCase();
    return String(f.name || '') === UPRAVA_NAME &&
        desc.indexOf('официальный орган управления') !== -1;
}

// ---------- ДЕДУПЛИКАЦИЯ ДВИЖЕНИЙ ----------
// Сливает движения с одинаковым названием (без учёта регистра) или одинаковым id.
// Приоритет при слиянии: системная Управа > обычное движение. Участники суммируются.
function dedupeFactions() {
    if (!Array.isArray(factions)) return false;
    let changed = false;

    const priority = function (f) {
        if (!f) return 99;
        if (f.id === 1 || f.isSystem === true) return 0;
        return 1;
    };

    const mergeInto = function (main, other) {
        if (!main || !other || main === other) return;
        if (!Array.isArray(main.members)) main.members = [];
        (other.members || []).forEach(function (m) {
            if (m && main.members.indexOf(m) === -1) main.members.push(m);
        });
        if (!main.desc && other.desc) main.desc = other.desc;
        if (!main.leader && other.leader) main.leader = other.leader;
        if (!main.color && other.color) main.color = other.color;
        if (main.isClosed === undefined && other.isClosed !== undefined) main.isClosed = other.isClosed;
    };

    // 1) по названию
    const byName = new Map();
    factions.forEach(function (f) {
        if (!f) return;
        const k = String(f.name || '').trim().toLowerCase();
        if (!k) return;
        if (!byName.has(k)) byName.set(k, []);
        byName.get(k).push(f);
    });

    const afterName = [];
    const seenName = new Set();
    factions.forEach(function (f) {
        if (!f) return;
        const k = String(f.name || '').trim().toLowerCase();
        const list = k && byName.get(k);
        if (!list || list.length === 1) {
            afterName.push(f);
            return;
        }
        if (seenName.has(k)) return;
        seenName.add(k);
        const sorted = list.slice().sort(function (a, b) { return priority(a) - priority(b); });
        const main = sorted[0];
        for (let i = 1; i < sorted.length; i++) {
            mergeInto(main, sorted[i]);
            changed = true;
        }
        afterName.push(main);
    });

    // 2) по id
    const byId = new Map();
    afterName.forEach(function (f) {
        if (!f || f.id === undefined || f.id === null) return;
        const k = String(f.id);
        if (!byId.has(k)) byId.set(k, []);
        byId.get(k).push(f);
    });

    const afterId = [];
    const seenId = new Set();
    afterName.forEach(function (f) {
        if (!f || f.id === undefined || f.id === null) {
            afterId.push(f);
            return;
        }
        const k = String(f.id);
        const list = byId.get(k);
        if (!list || list.length === 1) {
            afterId.push(f);
            return;
        }
        if (seenId.has(k)) return;
        seenId.add(k);
        const sorted = list.slice().sort(function (a, b) { return priority(a) - priority(b); });
        const main = sorted[0];
        for (let i = 1; i < sorted.length; i++) {
            mergeInto(main, sorted[i]);
            changed = true;
        }
        afterId.push(main);
    });

    if (changed) factions.splice(0, factions.length, ...afterId);
    return changed;
}

// ---------- СИСТЕМНАЯ УПРАВА ----------
// Ищем СТРОГО по системным признакам (id === 1 или isSystem === true).
// По названию никогда — иначе партия с «УПРАВЛЕНИЕ» в имени превращается в Управу.
function findUpravaFaction() {
    if (!Array.isArray(factions)) return null;

    const candidates = factions.filter(function (f) {
        return f && (f.id === 1 || f.isSystem === true);
    });

    if (candidates.length > 0) {
        const official = candidates.find(isOfficialUpravaShape);
        if (official) return official;
        const byName = candidates.find(function (f) { return String(f.name || '') === UPRAVA_NAME; });
        return byName || candidates[0];
    }

    return factions.find(isOfficialUpravaShape) ||
        factions.find(function (f) { return f && String(f.name || '') === UPRAVA_NAME; }) ||
        null;
}

function isUpravaRef(f) {
    const u = findUpravaFaction();
    return Boolean(f && u && f === u);
}

function normalizeUpravaMembers() {
    if (!Array.isArray(factions)) return false;
    const uprava = findUpravaFaction();
    if (!uprava) return false;
    if (!Array.isArray(uprava.members)) uprava.members = [];

    const clean = [UPRAVA_NAME];
    uprava.members.forEach(function (name) {
        if (!name || name === UPRAVA_NAME || name === 'Управа') return;
        const u = usersRegistry[name];
        const role = u ? (u.role || 'user') : 'user';
        if (role !== 'dev' && role !== 'admin') return;
        if (clean.indexOf(name) === -1) clean.push(name);
    });

    const same = clean.length === uprava.members.length &&
        clean.every(function (n, i) { return uprava.members[i] === n; });
    if (same) return false;

    uprava.members = clean;
    localStorage.setItem('rp_factions', JSON.stringify(factions));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    return true;
}

// Снимаем системные флаги с дубликатов, кроме канонической Управы
function normalizeDuplicateUpravas(keep) {
    let changed = false;
    factions.forEach(function (f) {
        if (!f || f === keep) return;
        if (f.id === 1) {
            f.id = Date.now() + Math.floor(Math.random() * 10000);
            changed = true;
        }
        if (f.isSystem === true) {
            f.isSystem = false;
            changed = true;
        }
    });
    return changed;
}

function ensureUpravaFaction() {
    if (!Array.isArray(factions)) factions = [];
    let changed = false;

    if (dedupeFactions()) changed = true;

    let uprava = findUpravaFaction();

    if (!uprava) {
        uprava = {
            id: 1, isSystem: true, isClosed: true,
            name: UPRAVA_NAME,
            desc: UPRAVA_DESC,
            color: UPRAVA_COLOR,
            leader: UPRAVA_NAME,
            members: [UPRAVA_NAME]
        };
        factions.unshift(uprava);
        changed = true;
    } else {
        if (uprava.id !== 1) { uprava.id = 1; changed = true; }
        if (uprava.isSystem !== true) { uprava.isSystem = true; changed = true; }
        if (uprava.isClosed !== true) { uprava.isClosed = true; changed = true; }
        if (uprava.name !== UPRAVA_NAME) { uprava.name = UPRAVA_NAME; changed = true; }
        if (uprava.leader !== UPRAVA_NAME) { uprava.leader = UPRAVA_NAME; changed = true; }
        if (!Array.isArray(uprava.members)) { uprava.members = [UPRAVA_NAME]; changed = true; }
    }

    if (normalizeDuplicateUpravas(uprava)) changed = true;

    // Авто-чистка: если кто-то до обновы перешёл в чужую партию, расформировываем его старую
    factions.slice().forEach(function (f) {
        if (!f || isUpravaRef(f) || !Array.isArray(f.members)) return;
        f.members.forEach(function (memberName) {
            if (memberName && memberName !== f.leader) {
                if (enforceSingleFactionOwnershipForUser(memberName, f.id)) {
                    changed = true;
                }
            }
        });
    });

    if (changed) {
        localStorage.setItem('rp_factions', JSON.stringify(factions));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    }
    normalizeUpravaMembers();
}

// ---------- СОЗДАНИЕ / РЕДАКТИРОВАНИЕ ----------
function toggleFactionCreator(show, editId) {
    const box = document.getElementById('factionCreator');
    const openBtn = document.getElementById('openFactionCreatorBtn');
    const titleEl = document.getElementById('factionFormTitle');
    const nameInput = document.getElementById('factionNameInput');
    const descInput = document.getElementById('factionDescInput');
    const colorInput = document.getElementById('factionColorInput');
    const closedInput = document.getElementById('factionClosedInput');
    const saveBtn = document.getElementById('saveFactionBtn');
    if (!box) return;

    if (show) {
        editingFactionId = null;

        if (editId) {
            const f = factions.find(function (item) { return String(item.id) === String(editId); });
            if (!f) return;
            if (isUpravaRef(f)) {
                toast('Управу редактировать нельзя — это системное движение.', 'warn');
                return;
            }
            if (f.leader !== currentUser.name && currentUser.role !== 'dev') return;
            editingFactionId = f.id;
            titleEl.textContent = 'Редактирование движения';
            nameInput.value = f.name || '';
            descInput.value = f.desc || '';
            colorInput.value = /^#[0-9a-fA-F]{6}$/.test(String(f.color || '')) ? f.color : '#e04a6e';
            closedInput.checked = Boolean(f.isClosed);
            saveBtn.textContent = 'Сохранить изменения';
        } else {
            if (!canUserWrite()) return;
            titleEl.textContent = 'Новое движение';
            nameInput.value = '';
            descInput.value = '';
            colorInput.value = '#e04a6e';
            closedInput.checked = false;
            saveBtn.textContent = 'Создать движение';
        }

        box.classList.add('open');
        if (openBtn) openBtn.style.display = 'none';
        nameInput.focus();
    } else {
        editingFactionId = null;
        box.classList.remove('open');
        if (openBtn) openBtn.style.display = 'block';
    }
}

function saveFaction() {
    const name = document.getElementById('factionNameInput').value.trim();
    const desc = document.getElementById('factionDescInput').value.trim();
    const color = document.getElementById('factionColorInput').value;
    const isClosed = document.getElementById('factionClosedInput').checked;
    const wasEdit = Boolean(editingFactionId);

    if (!name) {
        toast('Введи название движения!', 'error');
        return;
    }
    if (name.length > 80) {
        toast('Слишком длинное название (максимум 80 символов).', 'error');
        return;
    }
    if (name === UPRAVA_NAME) {
        toast('Это имя занято системным движением.', 'error');
        return;
    }
    if (!wasEdit && !canUserWrite()) return;

    const dup = factions.some(function (f) {
        return f && String(f.id) !== String(editingFactionId) &&
            String(f.name || '').toLowerCase() === name.toLowerCase();
    });
    if (dup) {
        toast('Движение с таким названием уже существует.', 'error');
        return;
    }

    if (editingFactionId) {
        const f = factions.find(function (item) { return String(item.id) === String(editingFactionId); });
        if (f && !isUpravaRef(f) && (f.leader === currentUser.name || currentUser.role === 'dev')) {
            f.name = name;
            f.desc = desc || 'Описание отсутствует.';
            f.color = color;
            f.isClosed = Boolean(isClosed);
        }
    } else {
        const myOwned = factions.find(function (f) { return f && f.leader === currentUser.name && !isUpravaRef(f); });
        if (myOwned) {
            const ok = confirm('У тебя уже есть своё движение «' + myOwned.name + '». Если создашь новое, старое будет расформировано. Продолжить?');
            if (!ok) return;
            factions = factions.filter(function (f) { return f.id !== myOwned.id; });
        }

        factions.forEach(function (f) {
            if (!f || isUpravaRef(f)) return;
            if (Array.isArray(f.members)) {
                f.members = f.members.filter(function (m) { return m !== currentUser.name; });
            }
        });

        factions.unshift({
            id: Date.now(),
            isSystem: false,
            isClosed: Boolean(isClosed),
            name: name,
            desc: desc || 'Описание отсутствует.',
            color: color,
            leader: currentUser.name,
            members: [currentUser.name]
        });
    }

    toggleFactionCreator(false);
    saveAndRenderFactions();
    toast(wasEdit ? 'Движение обновлено.' : 'Движение создано.', 'success');
}

function cleanupDisbandedFactionRefs(disbandedId) {
    if (!Array.isArray(factions)) return;
    factions.forEach(function (f) {
        if (!f) return;
        if (Array.isArray(f.allies)) {
            f.allies = f.allies.filter(function (id) { return String(id) !== String(disbandedId); });
        }
        if (Array.isArray(f.enemies)) {
            f.enemies = f.enemies.filter(function (id) { return String(id) !== String(disbandedId); });
        }
    });
}

function enforceSingleFactionOwnershipForUser(userName, keepFactionId) {
    if (!userName || userName === UPRAVA_NAME || !Array.isArray(factions)) return false;
    const ownedList = factions.filter(function (f) {
        return f && !isUpravaRef(f) && f.leader === userName && String(f.id) !== String(keepFactionId || '');
    });
    if (ownedList.length === 0) return false;

    ownedList.forEach(function (oldF) {
        factions = factions.filter(function (x) { return x && x.id !== oldF.id; });
        cleanupDisbandedFactionRefs(oldF.id);
        if (typeof pushCityNews === 'function') {
            pushCityNews('🚩', 'РАСПУСК: движение «' + oldF.name + '» расформировано после перехода лидера ' + userName + ' в другую партию!');
        }
    });
    return true;
}

// ---------- ВСТУПЛЕНИЕ / ВЫХОД ----------
function joinFaction(factionId) {
    const target = factions.find(function (f) { return String(f.id) === String(factionId); });
    if (!target || target.isClosed || isUpravaRef(target)) return;
    if (!canUserWrite()) return;

    const myOwned = factions.find(function (f) {
        return f && !isUpravaRef(f) && f.leader === currentUser.name && String(f.id) !== String(factionId);
    });
    if (myOwned) {
        const ok = confirm('Точно вступить в «' + target.name + '»? Ваше движение «' + myOwned.name + '» будет расформировано!');
        if (!ok) return;
        enforceSingleFactionOwnershipForUser(currentUser.name, factionId);
    }

    factions.forEach(function (f) {
        if (!f || isUpravaRef(f)) return;
        if (Array.isArray(f.members)) {
            f.members = f.members.filter(function (m) { return m !== currentUser.name; });
        }
    });

    if (!Array.isArray(target.members)) target.members = [];
    if (!target.members.includes(currentUser.name)) target.members.push(currentUser.name);

    saveAndRenderFactions();
    toast('Ты вступил(а) в движение «' + target.name + '».', 'success');
}


function leaveFaction(factionId) {
    const target = factions.find(function (f) { return String(f.id) === String(factionId); });
    if (!target || isUpravaRef(target)) return;

    if (target.leader === currentUser.name) {
        const ok = confirm('Ты лидер этого движения. Выход приведёт к его полному расформированию. Точно выйти?');
        if (!ok) return;
        factions = factions.filter(function (f) { return f.id !== target.id; });
        cleanupDisbandedFactionRefs(target.id);
    } else {
        target.members = (target.members || []).filter(function (m) { return m !== currentUser.name; });
    }

    saveAndRenderFactions();
    toast('Движение «' + target.name + '» покинуто.', 'info');
}

function adminDeleteFaction(factionId) {
    if (!hasAdminRole()) return;
    const f = factions.find(function (x) { return String(x.id) === String(factionId); });
    if (!f || isUpravaRef(f)) return;
    if (!confirm('Удалить движение «' + f.name + '» без возможности восстановления?')) return;

    factions = factions.filter(function (x) { return String(x.id) !== String(factionId); });
    cleanupDisbandedFactionRefs(factionId);
    if (typeof addAdminLog === 'function') {
        addAdminLog('🚩 Удаление движения', '#f87171',
            'Модератор <strong>' + esc(currentUser.name) + '</strong> расформировал движение <strong>' + esc(f.name) + '</strong>.');
    }
    saveAndRenderFactions();
}

function cleanupDeletedUserFromFactions(deletedName) {
    if (!deletedName) return;
    let changed = false;
    const kept = [];

    factions.forEach(function (f) {
        if (!f) return;
        if (f.leader === deletedName) {
            if (isUpravaRef(f)) {
                f.leader = UPRAVA_NAME;
                changed = true;
                kept.push(f);
                return;
            }
            changed = true;
            return;
        }
        if (Array.isArray(f.members) && f.members.includes(deletedName)) {
            f.members = f.members.filter(function (m) { return m !== deletedName; });
            changed = true;
        }
        kept.push(f);
    });

    if (!changed) return;
    factions = kept;
    saveAndRenderFactions();
}

// ---------- СОСТАВ ДВИЖЕНИЯ ----------
function openFactionMembersModal(factionId) {
    const f = factions.find(function (item) { return String(item.id) === String(factionId); });
    if (!f) return;

    const isMember = Array.isArray(f.members) && f.members.includes(currentUser.name);
   if (!isMember && !hasAdminRole() && !isGuestUser()) return;

    const modal = document.getElementById('factionMembersModal');
    const titleEl = document.getElementById('factionMembersModalTitle');
    const listEl = document.getElementById('factionMembersList');
    if (!modal) return;

    titleEl.textContent = '🚩 Состав: ' + f.name;
    listEl.innerHTML = '';

    const members = Array.isArray(f.members) ? f.members.filter(Boolean) : [];
    if (members.length === 0) {
        listEl.innerHTML = '<div class="muted-text" style="padding:8px 0;">В движении пока нет участников.</div>';
    }

    members.forEach(function (memberName) {
        const isLeader = memberName === f.leader;
        const row = document.createElement('div');
        row.className = 'member-list-item';
        row.innerHTML =
            '<div class="comment-author-wrap">' + renderAvatarHTML(memberName, true) + ' ' + renderNickHTML(memberName) + '</div>' +
            (isLeader ? '<span style="color:#fbbf24;font-size:11px;font-weight:800;">Лидер</span>' : '');
        listEl.appendChild(row);
    });

    modal.classList.add('open');
}

function closeFactionMembersModal() {
    const m = document.getElementById('factionMembersModal');
    if (m) m.classList.remove('open');
}

// ---------- ОТРИСОВКА ----------
function renderFactions() {
    ensureUpravaFaction();
    const container = document.getElementById('factionsContainer');
    if (!container) return;

    const upravaRef = findUpravaFaction();

    container.innerHTML = '';
    if (factions.length === 0) {
        container.innerHTML = '<div class="empty-feed">В городе пока нет движений. Заведи первое!</div>';
        return;
    }

    factions.forEach(function (f) {
        if (!f) return;
        if (!Array.isArray(f.members)) f.members = [];

        const systemFaction = Boolean(upravaRef && f === upravaRef);
        const isMember = f.members.includes(currentUser.name);
        const isLeader = f.leader === currentUser.name;
        const isLocked = Boolean(f.isClosed) || systemFaction;
        const canSeeMembers = isMember || hasAdminRole() || isGuestUser();
        const color = systemFaction ? UPRAVA_COLOR : factionColor(f);
        const idArg = factionIdArg(f.id);

        let actionButtonsHTML = '';
        if (systemFaction) {
            actionButtonsHTML = isMember
                ? '<span class="faction-locked-btn" style="cursor:default;">🏛️ Городская власть</span>'
                : '<span class="faction-locked-btn">🔒 Закрыто</span>';
        } else if (isLeader) {
            actionButtonsHTML =
                '<button type="button" class="faction-edit-btn" onclick="toggleFactionCreator(true, ' + idArg + ')">✏️ Править</button>' +
                '<button type="button" class="faction-leave-btn" onclick="leaveFaction(' + idArg + ')">Расформировать</button>';
        } else if (isMember) {
            actionButtonsHTML = '<button type="button" class="faction-leave-btn" onclick="leaveFaction(' + idArg + ')">Выйти</button>';
        } else if (isLocked) {
            actionButtonsHTML = '<button type="button" class="faction-locked-btn" disabled title="Вступление только по приглашению">🔒 Закрыто</button>';
        } else {
            actionButtonsHTML = '<button type="button" class="faction-join-btn" onclick="joinFaction(' + idArg + ')">Вступить</button>';
        }

        if (!systemFaction && hasAdminRole() && !isLeader) {
            actionButtonsHTML += '<button type="button" class="faction-leave-btn" onclick="adminDeleteFaction(' + idArg + ')" title="Удалить движение">🗑️ Удалить</button>';
        }

        const membersLabelHTML = canSeeMembers
            ? '<span class="faction-members-link" onclick="openFactionMembersModal(' + idArg + ')" title="Посмотреть состав">Участников: ' + f.members.length + '</span>'
            : '<span>Участников: ' + f.members.length + '</span>';

        const closedBadge = isLocked ? ' • 🔒 Закрытое' : '';
        const leaderHTML = f.leader ? renderNickHTML(f.leader) : '—';

        const card = document.createElement('div');
        card.className = 'faction-card';
        card.style.borderLeft = '4px solid ' + color;
        card.innerHTML =
            '<div class="faction-card-top">' +
                '<div style="min-width:0;">' +
                    '<span class="faction-title-badge" style="color:' + color + '; border-color:' + color + '; background-color:' + color + '1a;">' + esc(f.name) + '</span>' +
                    '<div class="faction-meta">Лидер: ' + leaderHTML + ' • ' + membersLabelHTML + closedBadge + '</div>' +
                '</div>' +
                '<div class="faction-actions">' + actionButtonsHTML + '</div>' +
            '</div>' +
            '<div class="faction-desc">' + esc(f.desc || '') + '</div>';
        container.appendChild(card);
    });
}

function saveAndRenderFactions() {
    if (Array.isArray(factions)) {
        factions.forEach(function (f) {
            if (!f || isUpravaRef(f) || !Array.isArray(f.members)) return;
            f.members.forEach(function (memberName) {
                if (memberName && memberName !== f.leader) {
                    enforceSingleFactionOwnershipForUser(memberName, f.id);
                }
            });
        });
    }
    localStorage.setItem('rp_factions', JSON.stringify(factions));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    renderFactions();
    if (typeof renderPosts === 'function') renderPosts();
    const profilePage = document.getElementById('profile');
    if (profilePage && profilePage.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
}


// ---------- СТАРТ ----------
ensureUpravaFaction();
localStorage.setItem('rp_factions', JSON.stringify(factions));
if (typeof syncUpravaMembership === 'function') {
    syncUpravaMembership(currentUser.name, currentUser.role || 'user');
}
normalizeUpravaMembers();
renderFactions();
// --- АВАТАРКИ (ГЕРБЫ) ДЛЯ ДВИЖЕНИЙ ---
function renderFactionEmblemHTML(f, sizePx) {
    const size = sizePx || 44;
    const col = /^#[0-9a-fA-F]{3,8}$/.test(f.color || '') ? f.color : '#5b7cfa';
    const safeTitle = esc(f.title || 'Движение');

    if (f.avatar) {
        return '<div class="faction-emblem-circle" style="width:' + size + 'px;height:' + size + 'px;border-color:' + col + ';box-shadow:0 0 12px ' + col + '55;">' +
            '<img src="' + esc(f.avatar) + '" alt="' + safeTitle + '">' +
        '</div>';
    }

    return '';
}

function uploadFactionAvatar(factionId) {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f) return;

    const canEdit = isDev() || (currentUser && currentUser.name === f.leader);
    if (!canEdit) {
        toast('Только лидер движения может менять герб!', 'error');
        return;
    }

    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = function (e) {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) {
            toast('Файл слишком большой (макс. 8 МБ).', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = function (ev) {
            const img = new Image();
            img.onload = async function () {
                const canvas = document.createElement('canvas');
                const targetSize = 256;
                canvas.width = targetSize;
                canvas.height = targetSize;
                const ctx = canvas.getContext('2d');

                const side = Math.min(img.width, img.height);
                const sx = (img.width - side) / 2;
                const sy = (img.height - side) / 2;
                ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

                const dataUrl = canvas.toDataURL('image/webp', 0.85);
                let finalUrl = dataUrl;

                if (typeof uploadMediaToCloudStorage === 'function') {
                    toast('⏳ Загружаем герб движения...', 'info');
                    finalUrl = await uploadMediaToCloudStorage(dataUrl, 'factions');
                }

                f.avatar = finalUrl;
                if (typeof saveFactions === 'function') {
                    saveFactions();
                } else {
                    localStorage.setItem('rp_factions', JSON.stringify(factions));
                    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
                }
                if (typeof renderFactions === 'function') renderFactions();
                toast('🛡️ Герб движения успешно обновлён!', 'success');
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    };
    inp.click();
}

function removeFactionAvatar(factionId) {
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f || !f.avatar) return;
    const canEdit = isDev() || (currentUser && currentUser.name === f.leader);
    if (!canEdit) return;
    if (!confirm('Удалить герб движения «' + f.title + '»?')) return;

    f.avatar = '';
    if (typeof saveFactions === 'function') {
        saveFactions();
    } else {
        localStorage.setItem('rp_factions', JSON.stringify(factions));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    }
    if (typeof renderFactions === 'function') renderFactions();
    toast('Герб движения удалён.', 'info');
}

// Встраиваем отображение герба и кнопку загрузки в карточки движений
if (typeof renderFactions === 'function') {
    const origRenderFactionsAvatar = renderFactions;
    renderFactions = function () {
        origRenderFactionsAvatar();

        const container = document.getElementById('factionsContainer');
        if (!container || !Array.isArray(factions)) return;

        const cards = container.querySelectorAll('.faction-card');
        cards.forEach(function (card, index) {
            const f = factions[index];
            if (!f) return;

            // 1. Вставляем круглый герб слева от названия движения (только если загружен)
            if (f.avatar && !card.querySelector('.faction-emblem-circle')) {
                const topFlex = card.firstElementChild;
                const leftInfo = topFlex ? topFlex.firstElementChild : null;
                if (leftInfo && leftInfo.parentNode) {
                    const rowWrap = document.createElement('div');
                    rowWrap.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:0;';
                    rowWrap.innerHTML = renderFactionEmblemHTML(f, 46);
                    leftInfo.parentNode.insertBefore(rowWrap, leftInfo);
                    rowWrap.appendChild(leftInfo);
                }
            }

            // 2. Добавляем кнопку «🖼️ Герб» рядом с кнопкой редактирования
            const canEdit = !isGuestUser() && (isDev() || (currentUser && currentUser.name === f.leader));
            if (canEdit && !card.querySelector('.faction-avatar-btn')) {
                const editBtn = card.querySelector('.faction-edit-btn');
                const targetBar = editBtn ? editBtn.parentElement : card;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'faction-edit-btn faction-avatar-btn';
                btn.textContent = '🖼️ Герб';
                btn.title = 'Загрузить аватарку / герб движения';
                btn.onclick = function () { uploadFactionAvatar(f.id); };

                if (editBtn) {
                    targetBar.insertBefore(btn, editBtn);
                } else {
                    targetBar.appendChild(btn);
                }

                if (f.avatar) {
                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'faction-leave-btn';
                    delBtn.style.padding = '5px 8px';
                    delBtn.textContent = '✕';
                    delBtn.title = 'Сбросить герб';
                    delBtn.onclick = function () { removeFactionAvatar(f.id); };
                    targetBar.insertBefore(delBtn, btn.nextSibling);
                }
            }
        });
    };
    renderFactions();
}
// --- ДИПЛОМАТИЯ МЕЖДУ ДВИЖЕНИЯМИ (СОЮЗНИКИ И ВРАГИ) ---
let editingDiplomacyFactionId = null;

function openFactionDiplomacyModal(factionId) {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f) return;

    const canEdit = isDev() || (currentUser && currentUser.name === f.leader);
    if (!canEdit) {
        toast('Дипломатией управляет только лидер движения!', 'error');
        return;
    }

    editingDiplomacyFactionId = factionId;
    const titleEl = document.getElementById('diplomacyModalTitle');
    if (titleEl) titleEl.textContent = '🌐 Дипломатия: «' + (f.name || f.title || 'Движение') + '»';

    renderFactionDiplomacyList();
    const modal = document.getElementById('factionDiplomacyModal');
    if (modal) modal.classList.add('open');
}

function closeFactionDiplomacyModal() {
    const modal = document.getElementById('factionDiplomacyModal');
    if (modal) modal.classList.remove('open');
    editingDiplomacyFactionId = null;
}

function setFactionRelation(sourceId, targetId, relationType) {
    const f = Array.isArray(factions)
        ? factions.find(function (x) { return x && String(x.id) === String(sourceId); })
        : null;
    if (!f) return;

    if (!Array.isArray(f.allies)) f.allies = [];
    if (!Array.isArray(f.enemies)) f.enemies = [];

    f.allies = f.allies.filter(function (id) { return String(id) !== String(targetId); });
    f.enemies = f.enemies.filter(function (id) { return String(id) !== String(targetId); });

    if (relationType === 'ally') {
        f.allies.push(targetId);
    } else if (relationType === 'enemy') {
        f.enemies.push(targetId);
    }

    localStorage.setItem('rp_factions', JSON.stringify(factions));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);

    renderFactionDiplomacyList();
    if (typeof renderFactions === 'function') renderFactions();
}

function renderFactionDiplomacyList() {
    const listEl = document.getElementById('diplomacyRelationsList');
    if (!listEl || !editingDiplomacyFactionId || !Array.isArray(factions)) return;

    const source = factions.find(function (x) { return x && String(x.id) === String(editingDiplomacyFactionId); });
    if (!source) return;

    const allies = Array.isArray(source.allies) ? source.allies : [];
    const enemies = Array.isArray(source.enemies) ? source.enemies : [];

    const others = factions.filter(function (x) {
        if (!x || String(x.id) === String(source.id) || x.isSystem) return false;
        const n = x.name || x.title;
        return Boolean(n && n !== 'Управа Людограда');
    });

    if (others.length === 0) {
        listEl.innerHTML = '<div class="muted-text" style="padding:12px 0;">Других движений в городе пока нет.</div>';
        return;
    }

    listEl.innerHTML = others.map(function (other) {
        const oName = other.name || other.title || 'Движение';
        const oCol = /^#[0-9a-fA-F]{3,8}$/.test(other.color || '') ? other.color : '#5b7cfa';
        const isAlly = allies.some(function (id) { return String(id) === String(other.id); });
        const isEnemy = enemies.some(function (id) { return String(id) === String(other.id); });
        const isNeutral = !isAlly && !isEnemy;
        const srcArg = factionIdArg(source.id);
        const othArg = factionIdArg(other.id);

        return '<div class="diplomacy-target-row">' +
            '<span class="faction-badge" style="color:' + esc(oCol) + ';border-color:' + esc(oCol) + '66;">🚩 ' + esc(oName) + '</span>' +
            '<div class="diplomacy-btn-group">' +
                '<button type="button" class="diplo-choice-btn' + (isNeutral ? ' active-neutral' : '') + '" onclick="setFactionRelation(' + srcArg + ', ' + othArg + ', \'neutral\')" title="Нейтралитет">⚪</button>' +
                '<button type="button" class="diplo-choice-btn' + (isAlly ? ' active-ally' : '') + '" onclick="setFactionRelation(' + srcArg + ', ' + othArg + ', \'ally\')" title="Союзник">🤝 Союз</button>' +
                '<button type="button" class="diplo-choice-btn' + (isEnemy ? ' active-enemy' : '') + '" onclick="setFactionRelation(' + srcArg + ', ' + othArg + ', \'enemy\')" title="Враг">⚔️ Враг</button>' +
            '</div>' +
        '</div>';
    }).join('');
}

// Встраиваем кнопку «🌐 Дипломатия» и плашки Союзников/Врагов в карточки движений
if (typeof renderFactions === 'function') {
    const origRenderFactionsDiplo = renderFactions;
    renderFactions = function () {
        origRenderFactionsDiplo();

        const container = document.getElementById('factionsContainer');
        if (!container || !Array.isArray(factions)) return;

        const cards = container.querySelectorAll('.faction-card');
        cards.forEach(function (card, index) {
            const f = factions[index];
            if (!f || f.isSystem) return;

            // 1. Кнопка «🌐 Дипломатия» для лидера движения или Разработчика
            const canEdit = !isGuestUser() && (isDev() || (currentUser && currentUser.name === f.leader));
            if (canEdit && !card.querySelector('.faction-diplo-btn')) {
                const editBtn = card.querySelector('.faction-edit-btn:not(.faction-avatar-btn)');
                const targetBar = editBtn ? editBtn.parentElement : null;
                if (targetBar) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'faction-edit-btn faction-diplo-btn';
                    btn.textContent = '🌐 Дипломатия';
                    btn.onclick = function () { openFactionDiplomacyModal(f.id); };
                    targetBar.insertBefore(btn, editBtn);
                }
            }

            // 2. Отображаем плашки союзников и врагов в карточке движения
            const oldDiploBox = card.querySelector('.faction-diplo-summary');
            if (oldDiploBox) oldDiploBox.remove();

            const allyObjs = (Array.isArray(f.allies) ? f.allies : [])
                .map(function (id) { return factions.find(function (x) { return x && x.id === id; }); })
                .filter(Boolean);
            const enemyObjs = (Array.isArray(f.enemies) ? f.enemies : [])
                .map(function (id) { return factions.find(function (x) { return x && x.id === id; }); })
                .filter(Boolean);

            if (allyObjs.length > 0 || enemyObjs.length > 0) {
                const box = document.createElement('div');
                box.className = 'faction-diplo-summary';

                if (allyObjs.length > 0) {
                    const allyTags = allyObjs.map(function (a) {
                        const c = /^#[0-9a-fA-F]{3,8}$/.test(a.color || '') ? a.color : '#4ade80';
                        return '<span class="diplo-mini-tag ally" style="color:' + esc(c) + ';border-color:' + esc(c) + '55;">' + esc(a.name || a.title) + '</span>';
                    }).join('');
                    box.innerHTML += '<div class="diplo-line"><span class="diplo-line-label ally">🤝 Союзники:</span> ' + allyTags + '</div>';
                }

                if (enemyObjs.length > 0) {
                    const enemyTags = enemyObjs.map(function (e) {
                        const c = /^#[0-9a-fA-F]{3,8}$/.test(e.color || '') ? e.color : '#f87171';
                        return '<span class="diplo-mini-tag enemy" style="color:' + esc(c) + ';border-color:' + esc(c) + '55;">' + esc(e.name || e.title) + '</span>';
                    }).join('');
                    box.innerHTML += '<div class="diplo-line"><span class="diplo-line-label enemy">⚔️ Враги:</span> ' + enemyTags + '</div>';
                }

                card.appendChild(box);
            }
        });
    };
    renderFactions();
}
