// --- ТРАНСЛИТ И ГЕНЕРАЦИЯ УНИКАЛЬНОГО ЮЗЕРНЕЙМА ---
const cyrToLatMap = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y',
    'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f',
    'х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'
};

function sanitizeToLatinUsername(rawText) {
    if (!rawText) return 'citizen';
    let lower = rawText.toLowerCase().trim();
    let result = '';
    for (let i = 0; i < lower.length; i++) {
        const ch = lower[i];
        if (cyrToLatMap[ch] !== undefined) {
            result += cyrToLatMap[ch];
        } else if (/[a-z0-9_]/.test(ch)) {
            result += ch;
        } else if (ch === ' ' || ch === '-') {
            result += '_';
        }
    }
    result = result.replace(/_+/g, '_').replace(/^_|_$/g, '');
    return result || 'citizen';
}

function generateUniqueUsername(desiredText, excludeUserName = '') {
    const base = sanitizeToLatinUsername(desiredText);
    const allUsers = Object.values(typeof usersRegistry !== 'undefined' ? usersRegistry : {});

    const isTaken = (candidate) => {
        return allUsers.some(u => u.name !== excludeUserName && u.username && u.username.toLowerCase() === candidate.toLowerCase());
    };

    if (!isTaken(base)) return base;

    let counter = 1;
    while (isTaken(base + '_' + counter)) {
        counter++;
    }
    return base + '_' + counter;
}

let usersRegistry = JSON.parse(localStorage.getItem('rp_users_registry')) || {};

let currentUser = JSON.parse(localStorage.getItem('rp_current_user')) || usersRegistry["Фоделев"];

// Автоматическое зачисление Разработчиков и Админов в движение «Управа Людограда»
function syncUpravaMembership(userName, userRole) {
    let savedFactions = JSON.parse(localStorage.getItem('rp_factions')) || [];
    const uprava = savedFactions.find(f => f.id === 1);
    if (!uprava) return;

    if (!uprava.members) uprava.members = ['Управа'];

    if (userRole === 'dev' || userRole === 'admin') {
        // Выходим из других движений, если состояли, и вступаем в Управу
        savedFactions.forEach(f => {
            if (f.id !== 1) {
                f.members = (f.members || []).filter(m => m !== userName);
            }
        });
        if (!uprava.members.includes(userName)) {
            uprava.members.push(userName);
        }
    } else {
        // Если разжаловали в обычного юзера — убираем из Управы
        uprava.members = uprava.members.filter(m => m !== userName);
    }

    localStorage.setItem('rp_factions', JSON.stringify(savedFactions));
    if (typeof factions !== 'undefined') factions = savedFactions;
    if (typeof pushStateToCloud === 'function') pushStateToCloud('factions', savedFactions);
}

function syncCurrentUserToRegistry() {
    usersRegistry[currentUser.name] = Object.assign({}, usersRegistry[currentUser.name], currentUser);
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    syncUpravaMembership(currentUser.name, currentUser.role);
}
syncCurrentUserToRegistry();


let viewingUserName = currentUser.name;
document.addEventListener('click', () => {
    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');
});

function toggleTopProfileMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('topProfileDropdown');
    if (!menu) return;
    renderTestAccountsMenu();
    menu.classList.toggle('open');
}

function openProfileFromMenu() {
    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');
    openProfilePage();
}

function renderTestAccountsMenu() {
    const list = document.getElementById('testAccountsList');
    const createBtn = document.querySelector('.create-dummy-btn');
    const sectionLabel = document.querySelector('#topProfileDropdown .dropdown-section-label');
    const firstDivider = document.querySelector('#topProfileDropdown .dropdown-divider');
    
    if (!list) return;

    // Разрешаем меню заглушек и переключения СТРОГО администрации
    const allowDummies = isStaff();
    if (createBtn) createBtn.style.display = allowDummies ? 'block' : 'none';
    if (sectionLabel) sectionLabel.style.display = allowDummies ? 'block' : 'none';
    if (firstDivider) firstDivider.style.display = allowDummies ? 'block' : 'none';
    list.style.display = allowDummies ? 'block' : 'none';

    if (!allowDummies) return;

    list.innerHTML = '';
    const roleIcons = { dev: '👑', admin: '🛡️', user: '👤' };

    const masterUser = JSON.parse(localStorage.getItem('rp_master_staff'));
    Object.values(usersRegistry)
        .filter(acc => acc.name === currentUser.name || (masterUser && acc.name === masterUser.name) || !acc.id)
        .forEach(acc => {
        const isCurrent = acc.name === currentUser.name;
        const isProtected = acc.role === 'dev' || acc.name === 'Фоделев';

        const row = document.createElement('div');
        row.className = 'dropdown-acc-row';

        const btn = document.createElement('button');
        btn.className = 'dropdown-item-btn' + (isCurrent ? ' active-acc' : '');
        btn.onclick = () => switchTestAccount(acc.name);
        btn.innerHTML =
            '<span>' + (roleIcons[acc.role] || '👤') + ' ' + acc.name + '</span>' +
            (isCurrent ? '<span>✓</span>' : '');

        row.appendChild(btn);

        if (!isProtected) {
            const delBtn = document.createElement('button');
            delBtn.className = 'delete-acc-btn';
            delBtn.title = 'Удалить заглушку';
            delBtn.textContent = '✕';
            delBtn.onclick = (e) => {
                e.stopPropagation();
                deleteDummyAccount(acc.name);
            };
            row.appendChild(delBtn);
        }

        list.appendChild(row);
    });
}


function createDummyAccount() {
    if (!isStaff()) return;
    const name = prompt('Введи имя / позывной для нового аккаунта-заглушки:');
    if (!name || !name.trim()) return;
    const cleanName = name.trim();

    if (usersRegistry[cleanName]) {
        alert('Аккаунт с таким именем уже существует!');
        return;
    }

    const isAdmin = confirm('Сделать этот аккаунт Членом Управы (Админом)?\n\nОК — Админ (серебряный ник)\nОтмена — Обычный гражданин');

    usersRegistry[cleanName] = {
        name: cleanName,
        username: generateUniqueUsername(cleanName),
        bio: "Персонаж-заглушка Людограда.",
        avatar: "",
        banner: "",
        role: isAdmin ? 'admin' : 'user',
        status: "active",
        hasPosted: false,
        joinedDate: "17 декабря 2026 г."
    };

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
    myDummies[cleanName] = usersRegistry[cleanName];
    localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    switchTestAccount(cleanName);
}

function deleteDummyAccount(accName) {
    if (!isStaff()) return;
    if (!confirm('Удалить аккаунт-заглушку «' + accName + '»?')) return;

    delete usersRegistry[accName];
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
    delete myDummies[accName];
    localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));

    function deleteDummyAccount(accName) {
    if (!isStaff()) return;
    if (!confirm('Удалить аккаунт «' + accName + '»?')) return;

    delete usersRegistry[accName];
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    // Вычеркиваем удаленный аккаунт из всех движений
    if (typeof cleanupDeletedUserFromFactions === 'function') {
        cleanupDeletedUserFromFactions(accName);
    }

    if (currentUser.name === accName) {
        const fallback = usersRegistry["Фоделев"] || Object.values(usersRegistry)[0];
        if (fallback) {
            switchTestAccount(fallback.name);
            return;
        }
    }

    renderTestAccountsMenu();
}

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    if (currentUser.name === accName) {
        const fallback = usersRegistry["Фоделев"] || Object.values(usersRegistry)[0];
        if (fallback) {
            switchTestAccount(fallback.name);
            return;
        }
    }

    renderTestAccountsMenu();
}

function switchTestAccount(accName) {
        if (!isStaff()) return;
    syncCurrentUserToRegistry();
    const targetAcc = usersRegistry[accName];
    if (!targetAcc) return;

    currentUser = Object.assign({}, targetAcc);
    viewingUserName = currentUser.name;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));

    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');

    if (!isStaff() && document.getElementById('adminPanel').classList.contains('active')) {
        openTab('feed', document.querySelector('.tab-btn'));
    }

    updateTopAvatar();
    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderSuggestions === 'function') renderSuggestions();
}

function isStaff() {
    if (currentUser.role === 'dev' || currentUser.role === 'admin') return true;
    const master = JSON.parse(localStorage.getItem('rp_master_staff'));
    return Boolean(master && (master.role === 'dev' || master.role === 'admin'));
}

function canUserWrite() {
    const me = usersRegistry[currentUser.name] || currentUser;
    if (me.status === 'banned') {
        alert('⛔ Ваш аккаунт заблокирован навсегда.');
        return false;
    }
    if (me.status === 'strike') {
        alert('⚠️ На ваш профиль наложен страйк Управой. Публикация постов и комментариев временно запрещена до решения Разработчика.');
        return false;
    }
    return true;
}

function renderAvatarHTML(authorName, isSmall = false) {
    const userObj = usersRegistry[authorName];
    const avatarSrc = (authorName === currentUser.name) ? currentUser.avatar : (userObj ? userObj.avatar : '');
    const safeName = authorName.replace(/'/g, "\\'");
    const sizeClass = isSmall ? ' small' : '';
    const inner = avatarSrc
        ? '<img src="' + avatarSrc + '" alt="">'
        : authorName.charAt(0).toUpperCase();

    return '<span class="mini-avatar' + sizeClass + '" onclick="event.stopPropagation(); openUserProfile(\'' + safeName + '\')" title="Открыть профиль">' + inner + '</span>';
}

function renderNickHTML(authorName) {
    const userObj = usersRegistry[authorName];
    let role = userObj ? userObj.role : 'user';
    if (authorName === 'Управа') role = 'admin';

    let roleClass = '';
    let tooltipAttr = '';

    if (role === 'dev') {
        roleClass = ' nick-dev';
        tooltipAttr = ' data-role-title="Разработчик"';
    } else if (role === 'admin') {
        roleClass = ' nick-admin';
        tooltipAttr = ' data-role-title="Член Управы"';
    }

    const safeName = authorName.replace(/'/g, "\\'");
    return '<span class="role-nick' + roleClass + '"' + tooltipAttr + ' onclick="event.stopPropagation(); openUserProfile(\'' + safeName + '\')">' + authorName + '</span>';
}
function updateAdminTabVisibility() {
    const adminBtn = document.getElementById('adminNavBtn');
    if (adminBtn) {
        adminBtn.style.display = isStaff() ? 'flex' : 'none';
    }
}

function updateTopAvatar() {
    const avatarBox = document.getElementById('topProfileAvatar');
    const nameLabel = document.getElementById('topProfileName');
    if (!avatarBox || !nameLabel) return;

    nameLabel.textContent = currentUser.name;
    if (currentUser.avatar) {
        avatarBox.innerHTML = '<img src="' + currentUser.avatar + '" alt="Аватар">';
    } else {
        avatarBox.textContent = currentUser.name.charAt(0).toUpperCase();
    }
    updateAdminTabVisibility();
}

function openProfilePage() {
    openUserProfile(currentUser.name);
}

function openUserProfile(targetName) {
    viewingUserName = targetName;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('profile').classList.add('active');
    toggleProfileEditor(false);
    renderProfile();
}
// Расчет живого статуса «в сети / был в сети» по метке lastSeen из облака
function getUserOnlineStatusHTML(userObj) {
    if (!userObj) return '<span style="color: #888;">● не в сети</span>';
    if (userObj.name === currentUser.name && userObj.id) {
        return '<span style="color: #4ade80;">● в сети</span>';
    }
    if (!userObj.lastSeen) {
        return '<span style="color: #888;">● не в сети</span>';
    }

    const diffMs = Date.now() - new Date(userObj.lastSeen).getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 2) {
        return '<span style="color: #4ade80;">● в сети</span>';
    }
    if (diffMins < 60) {
        return '<span style="color: #888;">● был в сети ' + diffMins + ' мин. назад</span>';
    }
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
        return '<span style="color: #888;">● был в сети ' + diffHours + ' ч. назад</span>';
    }
    const d = new Date(userObj.lastSeen);
    const dateStr = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    return '<span style="color: #888;">● был в сети ' + dateStr + '</span>';
}

function renderProfile() {
    const bannerEl = document.getElementById('passportBanner');
    const avatarEl = document.getElementById('passportAvatar');
    const nameEl = document.getElementById('passportName');
    const metaEl = document.getElementById('passportMeta');
    const badgesEl = document.getElementById('passportBadges');
    const bioEl = document.getElementById('passportBio');
    const actionsBox = document.getElementById('passportActionButtons');
    const statusBox = document.getElementById('passportStatusAlert');
    const postsCountEl = document.getElementById('statPostsCount');
    const commentsCountEl = document.getElementById('statCommentsCount');
    const roleManagerBox = document.getElementById('devRoleManager');

    if (!nameEl) return;

    const isOwnProfile = viewingUserName === currentUser.name;
    const targetUser = isOwnProfile
        ? currentUser
        : (usersRegistry[viewingUserName] || {
            name: viewingUserName,
            username: sanitizeToLatinUsername(viewingUserName),
            bio: "",
            avatar: "",
            banner: "",
            role: viewingUserName === 'Управа' ? 'admin' : 'user',
            status: "active",
            joinedDate: "17 декабря 2026 г."
        });

    if (targetUser.banner) {
        bannerEl.style.backgroundImage = 'url(' + targetUser.banner + ')';
    } else {
        bannerEl.style.backgroundImage = 'linear-gradient(135deg, #1d2744 0%, #151922 100%)';
    }

    if (targetUser.avatar) {
        avatarEl.innerHTML = '<img src="' + targetUser.avatar + '" alt="Аватар">';
    } else {
        avatarEl.innerHTML = '<span>' + targetUser.name.charAt(0).toUpperCase() + '</span>';
    }

    nameEl.innerHTML = renderNickHTML(targetUser.name);
    metaEl.innerHTML = '@' + targetUser.username + ' • ' + getUserOnlineStatusHTML(targetUser) + ' • В Людограде с ' + targetUser.joinedDate;

    if (targetUser.status === 'banned') {
        statusBox.style.display = 'block';
        statusBox.innerHTML = '🔨 <strong>Аккаунт забанен навсегда</strong> решением Разработчика.';
    } else if (targetUser.status === 'strike') {
        statusBox.style.display = 'block';
        statusBox.innerHTML = '⚠️ <strong>Выдан страйк:</strong> запрещено писать посты и комментарии. Профиль передан на рассмотрение Разработчику.';
    } else {
        statusBox.style.display = 'none';
    }

    let buttonsHTML = '';
    if (isOwnProfile) {
        buttonsHTML = '<button class="faction-edit-btn" onclick="toggleProfileEditor(true)">✏️ Редактировать</button>';
    } else if (targetUser.role !== 'dev') {
        if (currentUser.role === 'admin' && targetUser.role === 'user') {
            if (targetUser.status !== 'strike' && targetUser.status !== 'banned') {
                buttonsHTML += '<button class="strike-btn" onclick="applyPunishment(\'' + targetUser.name + '\', \'strike\')">⚠️ Страйк</button>';
            }
        } else if (currentUser.role === 'dev') {
            if (targetUser.status !== 'banned') {
                buttonsHTML += '<button class="ban-btn" onclick="applyPunishment(\'' + targetUser.name + '\', \'banned\')">🔨 Забанить</button>';
            }
            if (targetUser.status === 'strike' || targetUser.status === 'banned') {
                buttonsHTML += '<button class="unban-btn" onclick="applyPunishment(\'' + targetUser.name + '\', \'active\')">✅ Снять ограничения</button>';
            }
                        const safeDelName = targetUser.name.replace(/'/g, "\\'");
                                    const safeResetName = targetUser.name.replace(/'/g, "\\'");
            buttonsHTML += '<button class="faction-edit-btn" style="border-color: #f59e0b; color: #fbbf24;" onclick="openResetProfileModal(\'' + safeResetName + '\')" title="Выборочный сброс данных">🧹 Сбросить профиль</button>';
            buttonsHTML += '<button class="faction-leave-btn" onclick="deleteCloudAccount(\'' + safeDelName + '\')" title="Удалить аккаунт из базы">🗑️ Удалить</button>';

        }
    }
    actionsBox.innerHTML = buttonsHTML;

    const myFaction = typeof getUserFaction === 'function' ? getUserFaction(targetUser.name) : null;
    if (myFaction) {
        badgesEl.innerHTML = '<span class="faction-badge" style="color: ' + myFaction.color + '; border: 1px solid ' + myFaction.color + '; background-color: ' + myFaction.color + '1a;">🚩 ' + myFaction.name + '</span>';
    } else {
        badgesEl.innerHTML = '<span class="faction-badge" style="color: #888; border: 1px solid #333; background: #222;">Без движения</span>';
    }

    bioEl.textContent = targetUser.bio || '';

    if (roleManagerBox) {
        if (currentUser.role === 'dev' && !isOwnProfile) {
            const safeTarget = targetUser.name.replace(/'/g, "\\'");
            roleManagerBox.style.display = 'flex';
            roleManagerBox.innerHTML =
                '<span>👑 <strong>Управление ролью жителя:</strong></span>' +
                '<div style="display: flex; gap: 6px;">' +
                    '<button class="role-choice-btn' + (targetUser.role === 'user' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'user\')">👤 Юзер</button>' +
                    '<button class="role-choice-btn' + (targetUser.role === 'admin' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'admin\')">🛡️ Админ</button>' +
                    '<button class="role-choice-btn' + (targetUser.role === 'dev' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'dev\')">👑 Разработчик</button>' +
                '</div>';
        } else {
            roleManagerBox.style.display = 'none';
        }
    }

    const allPosts = JSON.parse(localStorage.getItem('rp_posts')) || [];
    const userPosts = allPosts.filter(p => p.author === targetUser.name);
    let userComments = 0;
    allPosts.forEach(p => {
        if (p.comments) {
            userComments += p.comments.filter(c => c.author === targetUser.name).length;
        }
    });

    postsCountEl.textContent = userPosts.length;
    commentsCountEl.textContent = userComments;
}

function applyPunishment(targetName, newStatus) {
    let strikeReason = '';
    if (newStatus === 'strike') {
        const inputReason = prompt('Укажите причину страйка для игрока «' + targetName + '» (она отобразится у Разработчика):');
        if (inputReason === null) return;
        strikeReason = inputReason.trim() || 'Нарушение правил города (без уточнения)';
    } else if (newStatus === 'banned') {
        if (!confirm('Вы уверены, что хотите ЗАБАНИТЬ НАВСЕГДА игрока «' + targetName + '»?')) return;
    } else {
        if (!confirm('Снять все ограничения с игрока «' + targetName + '»?')) return;
    }

    if (!usersRegistry[targetName]) {
        usersRegistry[targetName] = {
            name: targetName,
            username: sanitizeToLatinUsername(targetName),
            bio: "",
            avatar: "",
            banner: "",
            role: "user",
            status: newStatus,
            joinedDate: "17 декабря 2026 г."
        };
    }

    usersRegistry[targetName].status = newStatus;

    if (newStatus === 'strike') {
        const now = new Date();
        const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
        usersRegistry[targetName].strikeInfo = {
            reason: strikeReason,
            issuedBy: currentUser.name,
            time: timeString
        };
    } else {
        delete usersRegistry[targetName].strikeInfo;
    }

    if (typeof addAdminLog === 'function') {
        if (newStatus === 'strike') {
            addAdminLog('⚠️ Выдача страйка', '#fbbf24', 'Администратор <strong>' + currentUser.name + '</strong> выдал страйк жителю <strong>' + targetName + '</strong>. Причина: ' + strikeReason);
        } else if (newStatus === 'banned') {
            addAdminLog('🔨 Перманентный бан', '#ef4444', 'Разработчик <strong>' + currentUser.name + '</strong> забанил жителя <strong>' + targetName + '</strong>.');
        } else {
            addAdminLog('✅ Снятие ограничений', '#4ade80', 'Разработчик <strong>' + currentUser.name + '</strong> разблокировал жителя <strong>' + targetName + '</strong>.');
        }
    }

    if (currentUser.name === targetName) {
        currentUser.status = newStatus;
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    }

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        if (typeof pushProfileToCloud === 'function') pushProfileToCloud(usersRegistry[targetName]);
    renderProfile();
    if (typeof renderAdminPanel === 'function') renderAdminPanel();
}
// Открытие окна выбора сброса (только для Разработчика)
function openResetProfileModal(targetName) {
    if (currentUser.role !== 'dev') return;
    const targetObj = usersRegistry[targetName];
    if (!targetObj || targetObj.role === 'dev') return;

    document.getElementById('resetTargetNameInput').value = targetName;
    document.getElementById('resetTargetLabel').textContent = targetName;
    document.getElementById('resetProfileModal').classList.add('open');
}

function closeResetProfileModal() {
    document.getElementById('resetProfileModal').classList.remove('open');
}

function executeProfileReset(mode) {
    if (currentUser.role !== 'dev') return;
    const targetName = document.getElementById('resetTargetNameInput').value;
    const targetObj = usersRegistry[targetName];
    if (!targetObj || targetObj.role === 'dev') return;

    let currentName = targetName;
    const actionsLog = [];

    if (mode === 'name' || mode === 'all') {
        const newName = 'Гражданин';
        if (currentName !== newName) {
            delete usersRegistry[currentName];
            if (!targetObj.id) {
                const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
                delete myDummies[currentName];
                localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
            }
            if (typeof renameAuthorEverywhere === 'function') {
                renameAuthorEverywhere(currentName, newName);
            }
            targetObj.name = newName;
            currentName = newName;
        }
        actionsLog.push('никнейм');
    }

    if (mode === 'bio' || mode === 'all') {
        targetObj.bio = 'Житель города абсолютного безумия.';
        actionsLog.push('описание');
    }

    if (mode === 'avatar' || mode === 'all') {
        targetObj.avatar = '';
        if (mode === 'all') targetObj.banner = '';
        actionsLog.push('аватарку');
    }

    usersRegistry[currentName] = targetObj;
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    if (!targetObj.id) {
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[currentName] = targetObj;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }

    if (typeof pushProfileToCloud === 'function') {
        pushProfileToCloud(targetObj);
    }

    if (typeof addAdminLog === 'function') {
        addAdminLog('🧹 Сброс профиля', '#f59e0b', 'Разработчик <strong>' + currentUser.name + '</strong> сбросил ' + actionsLog.join(', ') + ' жителя <strong>' + targetName + '</strong>.');
    }

    closeResetProfileModal();
    viewingUserName = currentName;
    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderAdminPanel === 'function') renderAdminPanel();
}


function assignUserRole(targetName, newRole) {
    const roleNames = { user: 'Обычный гражданин', admin: 'Член Управы (Админ)', dev: 'Разработчик' };
    if (!confirm('Назначить жителю «' + targetName + '» роль «' + roleNames[newRole] + '»?')) return;

    if (!usersRegistry[targetName]) {
        usersRegistry[targetName] = {
            name: targetName,
            username: sanitizeToLatinUsername(targetName),
            bio: "",
            avatar: "",
            banner: "",
            role: newRole,
            status: "active",
            joinedDate: "17 декабря 2026 г."
        };
    } else {
        usersRegistry[targetName].role = newRole;
    }

    if (typeof syncUpravaMembership === 'function') {
        syncUpravaMembership(targetName, newRole);
    }

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    if (!usersRegistry[targetName].id) {
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[targetName] = usersRegistry[targetName];
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }

    if (typeof pushProfileToCloud === 'function') {
        pushProfileToCloud(usersRegistry[targetName]);
    }

    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
}


function toggleProfileEditor(show) {
    const editor = document.getElementById('profileEditor');
    if (!editor) return;
    if (show) {
        document.getElementById('editNameInput').value = currentUser.name;
        document.getElementById('editUsernameInput').value = currentUser.username;
        document.getElementById('editBioInput').value = currentUser.bio;
        editor.classList.add('open');
    } else {
        editor.classList.remove('open');
    }
}

function handleImageUpload(input, type) {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const maxW = type === 'avatar' ? 220 : 900;
            const maxH = type === 'avatar' ? 220 : 300;
            let w = img.width;
            let h = img.height;

            if (w > maxW || h > maxH) {
                const ratio = Math.min(maxW / w, maxH / h);
                w = Math.round(w * ratio);
                h = Math.round(h * ratio);
            }

            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);

            const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
            if (type === 'avatar') {
                currentUser.avatar = compressedDataUrl;
            } else if (type === 'banner') {
                currentUser.banner = compressedDataUrl;
            }
            saveUser();
            renderProfile();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// Переименование автора во всех постах, комментариях, беседах, движениях и предложениях
function renameAuthorEverywhere(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return;

    if (typeof posts !== 'undefined' && Array.isArray(posts)) {
        posts.forEach(p => {
            if (p.author === oldName) p.author = newName;
            if (p.userReactions && p.userReactions[oldName]) {
                p.userReactions[newName] = p.userReactions[oldName];
                delete p.userReactions[oldName];
            }
            if (Array.isArray(p.comments)) {
                p.comments.forEach(c => {
                    if (c.author === oldName) c.author = newName;
                });
            }
        });
        localStorage.setItem('rp_posts', JSON.stringify(posts));
    }

    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        chats.forEach(c => {
            if (c.author === oldName) c.author = newName;
            if (Array.isArray(c.members)) c.members = c.members.map(m => m === oldName ? newName : m);
            if (Array.isArray(c.pendingRequests)) c.pendingRequests = c.pendingRequests.map(m => m === oldName ? newName : m);
            if (c.pinnedMsg && c.pinnedMsg.author === oldName) c.pinnedMsg.author = newName;
            if (Array.isArray(c.messages)) {
                c.messages.forEach(m => {
                    if (m.author === oldName) m.author = newName;
                    if (m.replyTo && m.replyTo.author === oldName) m.replyTo.author = newName;
                    if (m.userReactions && m.userReactions[oldName]) {
                        m.userReactions[newName] = m.userReactions[oldName];
                        delete m.userReactions[oldName];
                    }
                });
            }
        });
        localStorage.setItem('rp_chats', JSON.stringify(chats));
    }

    if (typeof factions !== 'undefined' && Array.isArray(factions)) {
        factions.forEach(f => {
            if (f.leader === oldName) f.leader = newName;
            if (Array.isArray(f.members)) f.members = f.members.map(m => m === oldName ? newName : m);
        });
        localStorage.setItem('rp_factions', JSON.stringify(factions));
    }

    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        suggestions.forEach(s => {
            if (s.author === oldName) s.author = newName;
            if (s.stars && s.stars[oldName]) {
                s.stars[newName] = s.stars[oldName];
                delete s.stars[oldName];
            }
        });
        localStorage.setItem('rp_suggestions', JSON.stringify(suggestions));
    }
}

function saveProfileChanges() {
    const newName = document.getElementById('editNameInput').value.trim();
    const rawUsername = document.getElementById('editUsernameInput').value.trim().replace(/^@/, '');
    const newBio = document.getElementById('editBioInput').value.trim();

    if (!newName) {
        alert('Никнейм не может быть пустым!');
        return;
    }

    const oldName = currentUser.name;
    const baseForUsername = rawUsername || newName;
    const uniqueUsername = generateUniqueUsername(baseForUsername, oldName);

    if (oldName !== newName) {
        delete usersRegistry[oldName];
        if (!currentUser.id) {
            const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
            delete myDummies[oldName];
            localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
        }
        renameAuthorEverywhere(oldName, newName);
    }

    currentUser.name = newName;
    currentUser.username = uniqueUsername;
    currentUser.bio = newBio;
    viewingUserName = newName;

    saveUser();
    toggleProfileEditor(false);
    renderProfile();
    if (typeof renderSuggestions === 'function') renderSuggestions();
}

function saveUser() {
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    syncCurrentUserToRegistry();

    if (!currentUser.id) {
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[currentUser.name] = currentUser;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }

    if (typeof pushProfileToCloud === 'function') {
        pushProfileToCloud(currentUser);
    }

    updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderChats === 'function') renderChats();
}


updateTopAvatar();
