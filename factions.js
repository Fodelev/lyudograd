let factions = JSON.parse(localStorage.getItem('rp_factions')) || [
    {
        id: 1,
        isClosed: true,
        name: "Управа Людограда",
        desc: "Официальный орган управления городом абсолютного безумия.",
        color: "#4a6ee0",
        leader: "Управа",
        members: ["Управа"]
    }
];

let editingFactionId = null;

function toggleFactionCreator(show, editId = null) {
    const box = document.getElementById('factionCreator');
    const openBtn = document.getElementById('openFactionCreatorBtn');
    const titleEl = document.getElementById('factionFormTitle');
    const nameInput = document.getElementById('factionNameInput');
    const descInput = document.getElementById('factionDescInput');
    const colorInput = document.getElementById('factionColorInput');
    const closedInput = document.getElementById('factionClosedInput');
    const saveBtn = document.getElementById('saveFactionBtn');

    if (show) {
        editingFactionId = editId;
        if (editId) {
            const f = factions.find(item => item.id === editId);
            if (f) {
                titleEl.textContent = 'Редактирование движения';
                nameInput.value = f.name;
                descInput.value = f.desc;
                colorInput.value = f.color;
                closedInput.checked = Boolean(f.isClosed);
                saveBtn.textContent = 'Сохранить изменения';
            }
        } else {
            titleEl.textContent = 'Новое движение';
            nameInput.value = '';
            descInput.value = '';
            colorInput.value = '#e04a6e';
            closedInput.checked = false;
            saveBtn.textContent = 'Создать движение';
        }
        box.classList.add('open');
        openBtn.style.display = 'none';
        nameInput.focus();
    } else {
        editingFactionId = null;
        box.classList.remove('open');
        openBtn.style.display = 'block';
    }
}

function saveFaction() {
    const name = document.getElementById('factionNameInput').value.trim();
    const desc = document.getElementById('factionDescInput').value.trim();
    const color = document.getElementById('factionColorInput').value;
    const isClosed = document.getElementById('factionClosedInput').checked;

    if (!name) {
        alert('Введи название движения!');
        return;
    }

    if (editingFactionId) {
        const f = factions.find(item => item.id === editingFactionId);
        if (f) {
            f.name = name;
            f.desc = desc || 'Описание отсутствует.';
            f.color = color;
            f.isClosed = isClosed;
        }
    } else {
        const myOwned = factions.find(f => f.leader === currentUser.name);
        if (myOwned) {
            const ok = confirm('У тебя уже есть своё движение «' + myOwned.name + '». Если создашь новое, старое будет расформировано. Продолжить?');
            if (!ok) return;
            factions = factions.filter(f => f.id !== myOwned.id);
        }

        factions.forEach(f => {
            f.members = f.members.filter(m => m !== currentUser.name);
        });

        factions.unshift({
            id: Date.now(),
            isClosed: isClosed,
            name: name,
            desc: desc || 'Описание отсутствует.',
            color: color,
            leader: currentUser.name,
            members: [currentUser.name]
        });
    }

    toggleFactionCreator(false);
    saveAndRenderFactions();
}

function joinFaction(factionId) {
    const target = factions.find(f => f.id === factionId);
    if (!target || target.isClosed || target.id === 1) return;

    const myOwned = factions.find(f => f.leader === currentUser.name && f.id !== factionId);
    if (myOwned) {
        const ok = confirm('Точно вступить? Ваше движение «' + myOwned.name + '» будет расформировано!');
        if (!ok) return;
        factions = factions.filter(f => f.id !== myOwned.id);
    }

    factions.forEach(f => {
        f.members = f.members.filter(m => m !== currentUser.name);
    });

    if (!target.members.includes(currentUser.name)) {
        target.members.push(currentUser.name);
    }

    saveAndRenderFactions();
}

function leaveFaction(factionId) {
    const target = factions.find(f => f.id === factionId);
    if (!target) return;

    if (target.leader === currentUser.name) {
        const ok = confirm('Ты лидер этого движения. Выход приведёт к его полному расформированию. Точно выйти?');
        if (!ok) return;
        factions = factions.filter(f => f.id !== factionId);
    } else {
        target.members = target.members.filter(m => m !== currentUser.name);
    }

    saveAndRenderFactions();
}

// Режим админской отладки: принудительное удаление любого движения
function adminDeleteFaction(factionId) {
    if (factionId === 1) return;
    factions = factions.filter(f => f.id !== factionId);
    saveAndRenderFactions();
}

// Очистка состава движений от удаленных аккаунтов
function cleanupDeletedUserFromFactions(deletedName) {
    let changed = false;
    factions.forEach(f => {
        if (f.members && f.members.includes(deletedName)) {
            f.members = f.members.filter(m => m !== deletedName);
            changed = true;
        }
    });
    if (changed) saveAndRenderFactions();
}

// Открыть список участников (доступно ТОЛЬКО членам этого движения или Разработчику)
function openFactionMembersModal(factionId) {
    const f = factions.find(item => item.id === factionId);
    if (!f) return;

    const isMember = f.members && f.members.includes(currentUser.name);
    if (!isMember && currentUser.role !== 'dev') return;

    const modal = document.getElementById('factionMembersModal');
    const titleEl = document.getElementById('factionMembersModalTitle');
    const listEl = document.getElementById('factionMembersList');

    titleEl.textContent = '🚩 Состав: ' + f.name;
    listEl.innerHTML = '';

    (f.members || []).forEach(memberName => {
        const safeName = memberName.replace(/'/g, "\\'");
        const isLeader = memberName === f.leader;
        const badgeText = isLeader ? '<span style="color: #fbbf24; font-size: 11px; font-weight: bold;">Лидер</span>' : '';

        const row = document.createElement('div');
        row.className = 'member-list-item';
        row.innerHTML =
            '<div class="comment-author-wrap">' + renderAvatarHTML(memberName, true) + ' ' + renderNickHTML(memberName) + '</div>' +
            badgeText;
        listEl.appendChild(row);
    });

    modal.classList.add('open');
}

function closeFactionMembersModal() {
    document.getElementById('factionMembersModal').classList.remove('open');
}

function renderFactions() {
    const container = document.getElementById('factionsContainer');
    if (!container) return;


    container.innerHTML = '';

    factions.forEach(f => {
        const isMember = f.members.includes(currentUser.name);
        const isLeader = f.leader === currentUser.name;
        const isLocked = f.isClosed || f.id === 1;
        const canSeeMembers = isMember || currentUser.role === 'dev';

        let actionButtonsHTML = '';
        if (isLeader) {
            actionButtonsHTML =
                '<button class="faction-edit-btn" onclick="toggleFactionCreator(true, ' + f.id + ')">✏️ Править</button>' +
                '<button class="faction-leave-btn" onclick="leaveFaction(' + f.id + ')">Расформировать</button>';
        } else if (isMember) {
            actionButtonsHTML =
                '<button class="faction-leave-btn" onclick="leaveFaction(' + f.id + ')">Выйти</button>';
        } else if (isLocked) {
            actionButtonsHTML =
                '<button class="faction-locked-btn" disabled title="Вступление только по приглашению">🔒 Закрыто</button>';
        } else {
            actionButtonsHTML =
                '<button class="faction-join-btn" onclick="joinFaction(' + f.id + ')">Вступить</button>';
        }

        if (f.id !== 1 && !isLeader && isStaff()) {
            actionButtonsHTML += '<button class="faction-leave-btn" onclick="adminDeleteFaction(' + f.id + ')" title="Удалить движение">🗑️ Удалить</button>';
        }

        // Если игрок состоит в движении — делаем счетчик участников кликабельным
        const membersLabelHTML = canSeeMembers
            ? '<span style="color: #93c5fd; cursor: pointer; text-decoration: underline;" onclick="openFactionMembersModal(' + f.id + ')" title="Посмотреть состав">Участников: ' + f.members.length + '</span>'
            : '<span>Участников: ' + f.members.length + '</span>';

        const closedBadge = isLocked ? ' • 🔒 Закрытое' : '';

        const card = document.createElement('div');
        card.className = 'faction-card';
        card.style.borderLeft = '4px solid ' + f.color;
        card.innerHTML =
            '<div class="faction-card-top">' +
                '<div>' +
                    '<span class="faction-title-badge" style="color: ' + f.color + '; border-color: ' + f.color + '; background-color: ' + f.color + '1a;">' + f.name + '</span>' +
                    '<div class="faction-meta">Лидер: ' + renderNickHTML(f.leader) + ' • ' + membersLabelHTML + closedBadge + '</div>' +
                '</div>' +
                '<div class="faction-actions">' + actionButtonsHTML + '</div>' +
            '</div>' +
            '<div class="faction-desc">' + f.desc + '</div>';
        container.appendChild(card);
    });
}

function saveAndRenderFactions() {
    localStorage.setItem('rp_factions', JSON.stringify(factions));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    renderFactions();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderProfile === 'function') renderProfile();
}

renderFactions();
// Передаем системное движение «Управа» официальному аккаунту с золотой галочкой
function syncUpravaFactionOwner() {
    if (typeof factions === 'undefined' || !Array.isArray(factions)) return;
    let updated = false;
    factions.forEach(f => {
        const titleLow = (f.title || '').toLowerCase();
        if (f.isSystem || f.id === 1 || titleLow.includes('управ')) {
            if (f.leader !== 'Управа Людограда') {
                const oldLeader = f.leader;
                f.leader = 'Управа Людограда';
                if (Array.isArray(f.members)) {
                    f.members = f.members.filter(m => m !== oldLeader);
                    if (!f.members.includes('Управа Людограда')) {
                        f.members.unshift('Управа Людограда');
                    }
                }
                updated = true;
            }
        }
    });
    if (updated) {
        localStorage.setItem('rp_factions', JSON.stringify(factions));
    }
}

syncUpravaFactionOwner();
if (typeof renderFactions === 'function') {
    const origRenderFactionsForUprava = renderFactions;
    renderFactions = function() {
        syncUpravaFactionOwner();
        origRenderFactionsForUprava();
    };
    renderFactions();
}