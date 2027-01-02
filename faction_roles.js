/* =========================================================
   ЛЮДОГРАД · КАСТОМНЫЕ РОЛИ ДВИЖЕНИЙ И ЗАЯВКИ В ЗАКРЫТЫЕ ПАРТИИ
   ========================================================= */

const FACTION_PERMISSIONS_DEF = [
    { key: 'canPost',      label: '📝 Писать посты и указы от лица партии' },
    { key: 'canAccept',    label: '📥 Принимать и отклонять заявки в партию' },
    { key: 'canKick',      label: '👢 Исключать рядовых участников' },
    { key: 'canAssign',    label: '🎖️ Назначать и снимать роли другим' },
    { key: 'canEdit',      label: '✏️ Редактировать название, описание и герб' },
    { key: 'canDiplomacy', label: '🌐 Управлять дипломатией (Союзники / Враги)' }
];

let managingRolesFactionId = null;
let activeFactionHubTab = 'roles';

function persistFactionsData() {
    if (typeof saveFactions === 'function') {
        saveFactions();
    } else {
        localStorage.setItem('rp_factions', JSON.stringify(factions));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', factions);
    }
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof refreshPostAsFactionSelect === 'function') refreshPostAsFactionSelect();
}

function getMemberRoleObj(f, userName) {
    if (!f || !userName || !Array.isArray(f.customRoles) || !f.memberRoles) return null;
    const roleId = f.memberRoles[userName];
    if (!roleId) return null;
    return f.customRoles.find(function (r) { return r && r.id === roleId; }) || null;
}

function hasFactionPerm(f, userName, permKey) {
    if (!f || !userName || userName === 'Гость') return false;
    if (f.leader === userName) return true;
    const roleObj = getMemberRoleObj(f, userName);
    return Boolean(roleObj && roleObj.perms && roleObj.perms[permKey]);
}

function openFactionHubModal(factionId, startTab) {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f) return;

    managingRolesFactionId = factionId;
    activeFactionHubTab = startTab || 'roles';

    const titleEl = document.getElementById('factionRolesModalTitle');
    if (titleEl) titleEl.textContent = '⚙️ Управление: «' + (f.name || f.title || 'Движение') + '»';

    renderFactionHubTabs(f);
    const modal = document.getElementById('factionRolesModal');
    if (modal) modal.classList.add('open');
}

function closeFactionRolesModal() {
    const modal = document.getElementById('factionRolesModal');
    if (modal) modal.classList.remove('open');
    managingRolesFactionId = null;
}

function createCustomFactionRole() {
    if (!managingRolesFactionId) return;
    const f = factions.find(function (x) { return x && x.id === managingRolesFactionId; });
    if (!f || (!isDev() && f.leader !== currentUser.name)) return;

    if (!Array.isArray(f.customRoles)) f.customRoles = [];
    if (f.customRoles.length >= 12) {
        toast('Максимум 12 кастомных ролей на движение!', 'warn');
        return;
    }

    const nameInp = document.getElementById('newFactionRoleNameInput');
    const colorInp = document.getElementById('newFactionRoleColorInput');
    const roleName = nameInp ? nameInp.value.trim() : '';
    const roleColor = colorInp ? colorInp.value : '#38bdf8';

    if (!roleName) { toast('Введи название должности!', 'error'); return; }
    if (roleName.length > 24) { toast('Максимум 24 символа.', 'error'); return; }

    const perms = {};
    FACTION_PERMISSIONS_DEF.forEach(function (p) {
        const cb = document.getElementById('fRolePerm_' + p.key);
        perms[p.key] = Boolean(cb && cb.checked);
        if (cb) cb.checked = false;
    });

    f.customRoles.push({
        id: 'role_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        name: roleName,
        color: roleColor,
        perms: perms
    });

    if (nameInp) nameInp.value = '';
    persistFactionsData();
    renderFactionRolesModalContent();
    toast('🎖️ Роль «' + roleName + '» создана!', 'success');
}

function deleteCustomFactionRole(roleId) {
    if (!managingRolesFactionId) return;
    const f = factions.find(function (x) { return x && x.id === managingRolesFactionId; });
    if (!f || (!isDev() && f.leader !== currentUser.name)) return;

    f.customRoles = (Array.isArray(f.customRoles) ? f.customRoles : []).filter(function (r) { return r && r.id !== roleId; });
    if (f.memberRoles && typeof f.memberRoles === 'object') {
        Object.keys(f.memberRoles).forEach(function (m) {
            if (f.memberRoles[m] === roleId) delete f.memberRoles[m];
        });
    }
    persistFactionsData();
    renderFactionRolesModalContent();
    toast('Роль удалена.', 'info');
}
function assignMemberFactionRole(memberName, roleId) {
    if (!managingRolesFactionId) return;
    const f = factions.find(function (x) { return x && x.id === managingRolesFactionId; });
    if (!f) return;

    const canAssign = isDev() || f.leader === currentUser.name || hasFactionPerm(f, currentUser.name, 'canAssign');
    if (!canAssign || memberName === f.leader) return;

    if (!f.memberRoles || typeof f.memberRoles !== 'object') f.memberRoles = {};
    if (!roleId) {
        delete f.memberRoles[memberName];
    } else {
        f.memberRoles[memberName] = roleId;
        const rObj = getMemberRoleObj(f, memberName);
        if (rObj && typeof addNotification === 'function' && memberName !== currentUser.name) {
            addNotification(memberName, currentUser.name, 'назначил(а) вам должность «' + rObj.name + '» в движении «' + (f.name || f.title) + '»', 'factions');
        }
    }
    persistFactionsData();
    renderFactionRolesModalContent();
    toast('Должность обновлена.', 'success');
}

function kickMemberByOfficer(factionId, memberName) {
    const f = factions.find(function (x) { return x && x.id === factionId; });
    if (!f || memberName === f.leader) return;
    if (!isDev() && !hasFactionPerm(f, currentUser.name, 'canKick')) return;
    if (!confirm('Исключить ' + memberName + ' из движения «' + (f.name || f.title) + '»?')) return;

    f.members = (Array.isArray(f.members) ? f.members : []).filter(function (m) { return m !== memberName; });
    if (f.memberRoles) delete f.memberRoles[memberName];
    persistFactionsData();
    if (managingRolesFactionId === factionId) renderFactionRolesModalContent();
    toast(memberName + ' исключён из движения.', 'warn');
}

function applyToClosedFaction(factionId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы подавать заявки.')) return;
    const f = factions.find(function (x) { return x && x.id === factionId; });
    if (!f) return;

    const members = Array.isArray(f.members) ? f.members : [];
    if (members.includes(currentUser.name)) { toast('Вы уже в этом движении!', 'info'); return; }

    if (!Array.isArray(f.joinRequests)) f.joinRequests = [];
    if (f.joinRequests.some(function (r) { return r && r.user === currentUser.name; })) {
        toast('⏳ Заявка уже отправлена!', 'warn');
        return;
    }

    f.joinRequests.push({ user: currentUser.name, time: nowTime() });
    persistFactionsData();
    if (f.leader && typeof addNotification === 'function') {
        addNotification(f.leader, currentUser.name, 'подал(а) заявку в закрытое движение «' + (f.name || f.title) + '»', 'factions');
    }
    toast('📨 Заявка на вступление отправлена!', 'success');
}

function cancelMyFactionApplication(factionId) {
    if (isGuestUser()) return;
    const f = factions.find(function (x) { return x && x.id === factionId; });
    if (!f || !Array.isArray(f.joinRequests)) return;
    f.joinRequests = f.joinRequests.filter(function (r) { return r && r.user !== currentUser.name; });
    persistFactionsData();
    toast('Заявка отозвана.', 'info');
}

function handleFactionJoinRequest(factionId, applicantName, isAccept) {
    const f = factions.find(function (x) { return x && x.id === factionId; });
    if (!f || (!isDev() && !hasFactionPerm(f, currentUser.name, 'canAccept'))) return;

    f.joinRequests = (Array.isArray(f.joinRequests) ? f.joinRequests : []).filter(function (r) { return r && r.user !== applicantName; });
    if (isAccept) {
        if (!Array.isArray(f.members)) f.members = [];
        if (!f.members.includes(applicantName)) f.members.push(applicantName);
        if (typeof addNotification === 'function') {
            addNotification(applicantName, currentUser.name, 'одобрил(а) вашу заявку в движение «' + (f.name || f.title) + '»!', 'factions');
        }
        toast('✅ ' + applicantName + ' принят(а) в движение!', 'success');
    } else {
        if (typeof addNotification === 'function') {
            addNotification(applicantName, currentUser.name, 'отклонил(а) вашу заявку в движение «' + (f.name || f.title) + '»', 'factions');
        }
        toast('Заявка отклонена.', 'info');
    }
    persistFactionsData();
}
function switchFactionHubTab(tabName) {
    activeFactionHubTab = tabName;
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === managingRolesFactionId; }) : null;
    if (f) renderFactionHubTabs(f);
}

function saveFactionSettingsFromHub(factionId) {
    const f = Array.isArray(factions) ? factions.find(function (x) { return x && x.id === factionId; }) : null;
    if (!f) return;
    const canEdit = isDev() || f.leader === currentUser.name || hasFactionPerm(f, currentUser.name, 'canEdit');
    if (!canEdit) {
        toast('Нет прав на изменение настроек движения.', 'error');
        return;
    }
    const newName = document.getElementById('hubEditFactionName').value.trim();
    const newDesc = document.getElementById('hubEditFactionDesc').value.trim();
    const newColor = document.getElementById('hubEditFactionColor').value;
    const isClosed = document.getElementById('hubEditFactionPrivacy').value === 'closed';
    if (!newName) { toast('Название не может быть пустым!', 'error'); return; }

    if ('name' in f) f.name = newName;
    if ('title' in f) f.title = newName;
    if (!('name' in f) && !('title' in f)) f.name = newName;
    if ('description' in f) f.description = newDesc;
    if ('desc' in f) f.desc = newDesc;
    if (!('description' in f) && !('desc' in f)) f.description = newDesc;

    f.color = newColor;
    f.isClosed = isClosed;
    f.closed = isClosed;
    if ('type' in f) f.type = isClosed ? 'closed' : 'open';

    persistFactionsData();
    renderFactionHubTabs(f);
    toast('✅ Настройки движения обновлены!', 'success');
}

function renderFactionHubTabs(f) {
    const modalBox = document.querySelector('#factionRolesModal .modal-box');
    if (!modalBox || !f) return;

    const me = currentUser ? currentUser.name : '';
    const isLeaderOrDev = isDev() || f.leader === me;
    const canRoles = isLeaderOrDev || hasFactionPerm(f, me, 'canAssign');
    const canDiplo = f.leader === me || hasFactionPerm(f, me, 'canDiplomacy');
    const canEdit = f.leader === me || hasFactionPerm(f, me, 'canEdit');

    let hubNav = document.getElementById('factionHubNavBar');
    if (!hubNav) {
        hubNav = document.createElement('div');
        hubNav.id = 'factionHubNavBar';
        hubNav.className = 'sug-filter-group';
        hubNav.style.marginBottom = '10px';
        const topHead = modalBox.querySelector('.creator-top');
        if (topHead && topHead.nextSibling) modalBox.insertBefore(hubNav, topHead.nextSibling);
    }

    hubNav.innerHTML =
        (canRoles ? '<button type="button" class="sug-filter-btn' + (activeFactionHubTab === 'roles' ? ' active' : '') + '" onclick="switchFactionHubTab(\'roles\')">🎖️ Роли и состав</button>' : '') +
        (canDiplo ? '<button type="button" class="sug-filter-btn' + (activeFactionHubTab === 'diplo' ? ' active' : '') + '" onclick="switchFactionHubTab(\'diplo\')">🌐 Дипломатия</button>' : '') +
        ((isDev() || canEdit) ? '<button type="button" class="sug-filter-btn' + (activeFactionHubTab === 'emblem' ? ' active' : '') + '" onclick="switchFactionHubTab(\'emblem\')">🖼️ Герб</button>' : '') +
        (canEdit  ? '<button type="button" class="sug-filter-btn' + (activeFactionHubTab === 'settings' ? ' active' : '') + '" onclick="switchFactionHubTab(\'settings\')">✏️ Настройки</button>' : '');

    const creatorBox = document.getElementById('factionRoleCreatorBox');
    const rolesListWrap = document.getElementById('factionRolesExistingList')?.parentElement;
    const membersListWrap = document.getElementById('factionRolesMembersList')?.parentElement;

    let extraPanel = document.getElementById('factionHubExtraPanel');
    if (!extraPanel) {
        extraPanel = document.createElement('div');
        extraPanel.id = 'factionHubExtraPanel';
        modalBox.appendChild(extraPanel);
    }
    extraPanel.style.display = 'none';

    const showRoles = activeFactionHubTab === 'roles';
    if (creatorBox) creatorBox.style.display = (showRoles && isLeaderOrDev) ? 'flex' : 'none';
    if (rolesListWrap) rolesListWrap.style.display = showRoles ? 'block' : 'none';
    if (membersListWrap) membersListWrap.style.display = showRoles ? 'block' : 'none';

    if (showRoles) {
        extraPanel.style.display = 'none';
        renderFactionRolesModalContent();
    } else if (activeFactionHubTab === 'diplo') {
        extraPanel.style.display = 'flex';
        extraPanel.style.flexDirection = 'column';
        extraPanel.style.gap = '8px';
        editingDiplomacyFactionId = f.id;
        extraPanel.innerHTML = '<div id="diplomacyRelationsList" style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto;"></div>';
        if (typeof renderFactionDiplomacyList === 'function') renderFactionDiplomacyList();
    } else if (activeFactionHubTab === 'emblem') {
        extraPanel.style.display = 'flex';
        extraPanel.style.flexDirection = 'column';
        extraPanel.style.alignItems = 'center';
        extraPanel.style.gap = '12px';
        extraPanel.style.padding = '16px 0';
        extraPanel.innerHTML =
            (typeof renderFactionEmblemHTML === 'function' ? renderFactionEmblemHTML(f, 84) : '') +
            '<div class="muted-text">Рекомендуется квадратное изображение</div>' +
            '<div style="display:flex;gap:8px;">' +
                '<button type="button" class="publish-btn action-sm" onclick="uploadFactionAvatar(' + f.id + ')">🖼️ Загрузить герб</button>' +
                (f.avatar ? '<button type="button" class="ban-btn action-sm" onclick="removeFactionAvatar(' + f.id + ')">🗑️ Удалить герб</button>' : '') +
            '</div>';
    } else if (activeFactionHubTab === 'settings') {
        extraPanel.style.display = 'flex';
        extraPanel.style.flexDirection = 'column';
        extraPanel.style.gap = '10px';
        const curName = f.name || f.title || '';
        const curDesc = f.description || f.desc || '';
        const curColor = /^#[0-9a-fA-F]{3,8}$/.test(f.color || '') ? f.color : '#5b7cfa';
        const isClosed = Boolean(f.isClosed || f.closed || f.type === 'closed');
        extraPanel.innerHTML =
            '<div><label class="field-label">Название движения:</label><input type="text" id="hubEditFactionName" value="' + esc(curName) + '" maxlength="32"></div>' +
            '<div><label class="field-label">Описание и манифест:</label><textarea id="hubEditFactionDesc" rows="3" maxlength="300">' + esc(curDesc) + '</textarea></div>' +
            '<div class="creator-row">' +
                '<div><label class="field-label">Цвет:</label><input type="color" id="hubEditFactionColor" value="' + esc(curColor) + '" style="width:100%;height:38px;"></div>' +
                '<div><label class="field-label">Режим вступления:</label><select id="hubEditFactionPrivacy" class="admin-select" style="width:100%;height:38px;"><option value="open"' + (!isClosed ? ' selected' : '') + '>🌍 Открытое</option><option value="closed"' + (isClosed ? ' selected' : '') + '>🔒 Закрытое</option></select></div>' +
            '</div>' +
            '<button type="button" class="publish-btn" style="width:100%;" onclick="saveFactionSettingsFromHub(' + f.id + ')">💾 Сохранить настройки</button>';
    }
}
function renderFactionRolesModalContent() {
    const rolesListEl = document.getElementById('factionRolesExistingList');
    const membersListEl = document.getElementById('factionRolesMembersList');
    const countLabel = document.getElementById('factionRolesCountLabel');
    if (!rolesListEl || !membersListEl || !managingRolesFactionId) return;

    const f = factions.find(function (x) { return x && x.id === managingRolesFactionId; });
    if (!f) return;

    const roles = Array.isArray(f.customRoles) ? f.customRoles : [];
    const isLeaderOrDev = isDev() || f.leader === currentUser.name;
    const canAssign = isLeaderOrDev || hasFactionPerm(f, currentUser.name, 'canAssign');
    const canKick = isDev() || hasFactionPerm(f, currentUser.name, 'canKick');

    if (countLabel) countLabel.textContent = roles.length + ' / 12';

    rolesListEl.innerHTML = roles.length === 0
        ? '<div class="muted-text">Кастомных ролей пока нет.</div>'
        : roles.map(function (r) {
            const activePerms = FACTION_PERMISSIONS_DEF
                .filter(function (p) { return r.perms && r.perms[p.key]; })
                .map(function (p) { return p.label.split(' ')[0]; })
                .join(' ');
            return '<div class="diplomacy-target-row">' +
                '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
                    '<span class="shop-custom-title" style="color:' + esc(r.color) + ';border-color:' + esc(r.color) + ';background:' + esc(r.color) + '1a;">' + esc(r.name) + '</span>' +
                    '<span style="font-size:11.5px;color:var(--mute);">' + (activePerms || 'Без спец. прав') + '</span>' +
                '</div>' +
                (isLeaderOrDev ? '<button type="button" class="ban-btn" style="padding:4px 8px;font-size:11px;" onclick="deleteCustomFactionRole(\'' + attrStr(r.id) + '\')">✕</button>' : '') +
            '</div>';
        }).join('');

    const members = Array.isArray(f.members) ? f.members : [];
    membersListEl.innerHTML = members.map(function (m) {
        const isLeader = m === f.leader;
        const curRoleId = (f.memberRoles && f.memberRoles[m]) || '';
        let controlHTML = '';
        if (isLeader) {
            controlHTML = '<span class="faction-badge" style="color:var(--gold);border-color:rgba(251,191,36,.5);">👑 Глава движения</span>';
        } else if (canAssign) {
            const opts = '<option value="">— Рядовой участник —</option>' + roles.map(function (r) {
                return '<option value="' + esc(r.id) + '"' + (curRoleId === r.id ? ' selected' : '') + '>' + esc(r.name) + '</option>';
            }).join('');
            controlHTML =
                '<select class="admin-select" style="padding:5px 8px;font-size:12px;" onchange="assignMemberFactionRole(\'' + attrStr(m) + '\', this.value)">' + opts + '</select>' +
                (canKick ? '<button type="button" class="ban-btn" style="padding:5px 8px;font-size:11px;" onclick="kickMemberByOfficer(' + f.id + ', \'' + attrStr(m) + '\')">👢</button>' : '');
        } else {
            const rObj = getMemberRoleObj(f, m);
            controlHTML = rObj
                ? '<span class="shop-custom-title" style="color:' + esc(rObj.color) + ';border-color:' + esc(rObj.color) + ';">' + esc(rObj.name) + '</span>'
                : '<span class="muted-text">Участник</span>';
        }
        return '<div class="diplomacy-target-row">' +
            '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' + renderAvatarHTML(m, true) + renderNickHTML(m) + '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' + controlHTML + '</div>' +
        '</div>';
    }).join('');
}

if (typeof refreshPostAsFactionSelect === 'function') {
    refreshPostAsFactionSelect = function () {
        const sel = document.getElementById('postAsFactionSelect');
        if (!sel || isGuestUser() || !Array.isArray(factions)) {
            if (sel) sel.style.display = 'none';
            return;
        }
        const available = factions.filter(function (f) {
            const fName = f && (f.name || f.title);
            if (!f || !fName || f.isSystem || fName === 'Управа Людограда') return false;
            return (isDev() && f.leader === currentUser.name) || hasFactionPerm(f, currentUser.name, 'canPost');
        });
        if (available.length === 0) {
            sel.style.display = 'none';
            sel.value = '';
            return;
        }
        const prevVal = sel.value;
        sel.innerHTML = '<option value="">👤 От своего имени</option>';
        available.forEach(function (f) {
            const opt = document.createElement('option');
            opt.value = String(f.id);
            opt.textContent = '🚩 От лица «' + (f.name || f.title) + '»';
            sel.appendChild(opt);
        });
        if (prevVal && available.some(function (f) { return String(f.id) === prevVal; })) sel.value = prevVal;
        sel.style.display = 'inline-block';
    };
}

if (typeof renderFactions === 'function') {
    const origRenderFactionsFinal = renderFactions;
    renderFactions = function () {
        origRenderFactionsFinal();

        const container = document.getElementById('factionsContainer');
        if (!container || !Array.isArray(factions)) return;

        container.querySelectorAll('.faction-card').forEach(function (card, index) {
            const f = factions[index];
            if (!f || f.isSystem) return;

            const isGuest = isGuestUser();
            const me = !isGuest && currentUser ? currentUser.name : '';
            const isLeader = !isGuest && f.leader === me;
            const hasOfficerPerm = !isGuest && (
                hasFactionPerm(f, me, 'canAssign') ||
                hasFactionPerm(f, me, 'canDiplomacy') ||
                hasFactionPerm(f, me, 'canEdit')
            );
            const canAccept = !isGuest && (isDev() || hasFactionPerm(f, me, 'canAccept'));
            const isMember = !isGuest && Array.isArray(f.members) && f.members.includes(me);

            card.querySelectorAll('.faction-avatar-btn, .faction-diplo-btn, .faction-roles-btn').forEach(function (b) { b.remove(); });
            card.querySelectorAll('.faction-leave-btn').forEach(function (b) {
                if (b.textContent.trim() === '✕') b.remove();
            });
            card.querySelectorAll('button').forEach(function (b) {
                if (b.disabled && b.textContent.includes('Закрыто')) b.remove();
            });

            const rightActions = card.firstElementChild ? card.firstElementChild.lastElementChild : null;
            if (rightActions) {
                if (isLeader || hasOfficerPerm) {
                    rightActions.querySelectorAll('.faction-edit-btn').forEach(function (b) { b.remove(); });
                    if (!rightActions.querySelector('.faction-hub-btn')) {
                        const hubBtn = document.createElement('button');
                        hubBtn.type = 'button';
                        hubBtn.className = 'faction-edit-btn faction-hub-btn';
                        hubBtn.textContent = '⚙️ Управление';
                        hubBtn.onclick = function () { openFactionHubModal(f.id, 'roles'); };
                        rightActions.insertBefore(hubBtn, rightActions.firstChild);
                    }
                } else if (isDev() && !rightActions.querySelector('.faction-dev-dots-wrap')) {
                    const dotsWrap = document.createElement('div');
                    dotsWrap.className = 'faction-dev-dots-wrap';
                    dotsWrap.style.cssText = 'position:relative;display:inline-block;';

                    const dotsBtn = document.createElement('button');
                    dotsBtn.type = 'button';
                    dotsBtn.className = 'faction-edit-btn';
                    dotsBtn.style.cssText = 'padding:5px 9px;font-weight:800;';
                    dotsBtn.textContent = '•••';

                    const menu = document.createElement('div');
                    menu.className = 'god-actions-dropdown faction-dots-dd';
                    menu.onclick = function (e) { e.stopPropagation(); };

                    [
                        { label: '🎖️ Роли и состав', fn: function () { openFactionHubModal(f.id, 'roles'); } },
                        { label: '🖼️ Герб партии', fn: function () { openFactionHubModal(f.id, 'emblem'); } }
                    ].forEach(function (it) {


                        const b = document.createElement('button');
                        b.type = 'button';
                        b.className = 'god-menu-item';
                        b.textContent = it.label;
                        b.onclick = function () { menu.classList.remove('open'); it.fn(); };
                        menu.appendChild(b);
                    });

                    dotsBtn.onclick = function (e) {
                        e.stopPropagation();
                        document.querySelectorAll('.faction-dots-dd').forEach(function (el) {
                            if (el !== menu) el.classList.remove('open');
                        });
                        menu.classList.toggle('open');
                    };

                    dotsWrap.appendChild(dotsBtn);
                    dotsWrap.appendChild(menu);
                    rightActions.insertBefore(dotsWrap, rightActions.firstChild);
                }
            }

            const oldStaff = card.querySelector('.faction-staff-roles-box');
            if (oldStaff) oldStaff.remove();

            if (f.memberRoles && Array.isArray(f.customRoles) && f.customRoles.length > 0) {
                const membersArr = Array.isArray(f.members) ? f.members : [];
                const titled = membersArr.filter(function (m) {
                    return m !== f.leader && Boolean(getMemberRoleObj(f, m));
                });
                if (titled.length > 0) {
                    const box = document.createElement('div');
                    box.className = 'faction-staff-roles-box';
                    titled.forEach(function (m) {
                        const r = getMemberRoleObj(f, m);
                        const chip = document.createElement('span');
                        chip.className = 'faction-staff-chip';
                        chip.textContent = m + ' ';
                        const tag = document.createElement('span');
                        tag.className = 'shop-custom-title';
                        tag.style.cssText = 'color:' + r.color + ';border-color:' + r.color + ';background:' + r.color + '1a;';
                        tag.textContent = r.name;
                        chip.appendChild(tag);
                        box.appendChild(chip);
                    });
                    card.appendChild(box);
                }
            }

            const isClosed = Boolean(f.isClosed || f.closed || f.type === 'closed' || card.textContent.includes('Закрытое'));
            if (isClosed && !isGuest && !isMember && !card.querySelector('.faction-apply-btn')) {
                const applied = Array.isArray(f.joinRequests) && f.joinRequests.some(function (r) { return r && r.user === me; });
                const bar = document.createElement('div');
                bar.style.cssText = 'margin-top:10px;display:flex;gap:8px;align-items:center;';
                if (applied) {
                    const s = document.createElement('span');
                    s.className = 'muted-text';
                    s.textContent = '⏳ Заявка отправлена';
                    const cb = document.createElement('button');
                    cb.type = 'button';
                    cb.className = 'faction-leave-btn faction-apply-btn';
                    cb.style.cssText = 'padding:5px 10px;font-size:12px;';
                    cb.textContent = 'Отозвать';
                    cb.onclick = function () { cancelMyFactionApplication(f.id); };
                    bar.appendChild(s);
                    bar.appendChild(cb);
                } else {
                    const ab = document.createElement('button');
                    ab.type = 'button';
                    ab.className = 'publish-btn action-sm faction-apply-btn';
                    ab.textContent = '📨 Подать заявку на вступление';
                    ab.onclick = function () { applyToClosedFaction(f.id); };
                    bar.appendChild(ab);
                }
                card.appendChild(bar);
            }

            const oldReq = card.querySelector('.faction-requests-box');
            if (oldReq) oldReq.remove();

            const reqs = Array.isArray(f.joinRequests) ? f.joinRequests : [];
            if (canAccept && reqs.length > 0) {
                const rBox = document.createElement('div');
                rBox.className = 'faction-requests-box';
                reqs.forEach(function (r) {
                    const row = document.createElement('div');
                    row.className = 'diplomacy-target-row';
                    const left = document.createElement('div');
                    left.style.cssText = 'display:flex;align-items:center;gap:8px;';
                    left.textContent = '📥 Заявка: ' + r.user;
                    const right = document.createElement('div');
                    right.style.cssText = 'display:flex;gap:6px;';
                    const ok = document.createElement('button');
                    ok.type = 'button';
                    ok.className = 'unban-btn';
                    ok.style.cssText = 'padding:4px 9px;font-size:11.5px;';
                    ok.textContent = '✅ Принять';
                    ok.onclick = function () { handleFactionJoinRequest(f.id, r.user, true); };
                    const no = document.createElement('button');
                    no.type = 'button';
                    no.className = 'ban-btn';
                    no.style.cssText = 'padding:4px 8px;font-size:11.5px;';
                    no.textContent = '✕';
                    no.onclick = function () { handleFactionJoinRequest(f.id, r.user, false); };
                    right.appendChild(ok);
                    right.appendChild(no);
                    row.appendChild(left);
                    row.appendChild(right);
                    rBox.appendChild(row);
                });
                card.appendChild(rBox);
            }
        });
    };
    renderFactions();
}

document.addEventListener('click', function () {
    document.querySelectorAll('.faction-dots-dd').forEach(function (el) { el.classList.remove('open'); });
});
