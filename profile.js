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
// Живой подсчет рейтинга влияния по актуальным постам, комментариям, чатам и реакциям
function calculateUserInfluence(userName) {
    let points = 0;
    let stats = { posts: 0, comments: 0, messages: 0, reactions: 0, suggestions: 0 };

    if (typeof posts !== 'undefined' && Array.isArray(posts)) {
        posts.forEach(p => {
            if (p.author === userName) {
                stats.posts++;
                points += 15;
                if (p.userReactions) {
                    const othersReacts = Object.keys(p.userReactions).filter(r => r !== userName && p.userReactions[r]).length;
                    stats.reactions += othersReacts;
                    points += othersReacts * 3;
                }
            }
            if (Array.isArray(p.comments)) {
                p.comments.forEach(c => {
                    if (c.author === userName) {
                        stats.comments++;
                        points += 5;
                    }
                });
            }
        });
    }

    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        chats.forEach(ch => {
            if (Array.isArray(ch.messages)) {
                ch.messages.forEach(m => {
                    if (m.author === userName) {
                        stats.messages++;
                        points += 2;
                        if (m.userReactions) {
                            const othersMsgReacts = Object.keys(m.userReactions).filter(r => r !== userName && m.userReactions[r]).length;
                            stats.reactions += othersMsgReacts;
                            points += othersMsgReacts * 3;
                        }
                    }
                });
            }
        });
    }

    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        suggestions.forEach(s => {
            if (s.author === userName) {
                stats.suggestions++;
                points += 10;
            }
        });
    }

    const ranks = [
        { min: 0, title: '🌱 Новоприбывший', color: '#9ca3af' },
        { min: 25, title: '🏙️ Обыватель площади', color: '#60a5fa' },
        { min: 75, title: '🗣️ Голос улицы', color: '#34d399' },
        { min: 180, title: '🔥 Активист Людограда', color: '#fbbf24' },
        { min: 350, title: '🏛️ Почётный гражданин', color: '#c084fc' },
        { min: 700, title: '👑 Легенда безумия', color: '#f87171' }
    ];

    let currentRank = ranks[0];
    let nextRank = null;
    for (let i = 0; i < ranks.length; i++) {
        if (points >= ranks[i].min) {
            currentRank = ranks[i];
            nextRank = ranks[i + 1] || null;
        }
    }

    let progressPercent = 100;
    let nextLabel = 'Максимальный статус в городе';
    if (nextRank) {
        const span = nextRank.min - currentRank.min;
        const gained = points - currentRank.min;
        progressPercent = Math.min(100, Math.max(4, Math.round((gained / span) * 100)));
        nextLabel = 'До звания «' + nextRank.title.replace(/^[^\s]+\s/, '') + '»: ' + (nextRank.min - points) + ' ОВ';
    }

    return { points, stats, currentRank, nextRank, progressPercent, nextLabel };
}

function renderInfluenceBlock(userName) {
    const el = document.getElementById('profileInfluenceBlock');
    if (!el) return;

    const inf = calculateUserInfluence(userName);
    el.innerHTML =
        '<div class="influence-top-row">' +
            '<div class="influence-rank-title" style="color: ' + inf.currentRank.color + ';">' + inf.currentRank.title + '</div>' +
            '<div class="influence-points-pill">' + inf.points + ' ОВ</div>' +
        '</div>' +
        '<div class="influence-bar-bg">' +
            '<div class="influence-bar-fill" style="width: ' + inf.progressPercent + '%; background-color: ' + inf.currentRank.color + ';"></div>' +
        '</div>' +
        '<div class="influence-bottom-row">' +
            '<span>' + inf.nextLabel + '</span>' +
            '<span title="Посты (+15) • Комменты (+5) • Сообщения (+2) • Реакции (+3)">📝 ' + inf.stats.posts + ' • 💬 ' + (inf.stats.comments + inf.stats.messages) + ' • ❤️ ' + inf.stats.reactions + '</span>' +
        '</div>';
}
// Расчет и отрисовка 22 достижений гражданина Людограда
function getUserAchievements(userName) {
    const userObj = usersRegistry[userName] || {};
    let postsCount = 0;
    let hasLongPost = false;
    let maxSinglePostReacts = 0;
    let totalReacts = 0;
    let commentsCount = 0;
    let messagesCount = 0;
    let ownChatsCount = 0;
    let suggestionsCount = 0;
    let hasAcceptedSuggestion = false;
    let hasNightActivity = false;

    const checkNight = (ts, timeStr) => {
        if (ts) {
            const h = new Date(ts).getHours();
            if (h >= 1 && h < 5) hasNightActivity = true;
        } else if (typeof timeStr === 'string' && timeStr.includes(':')) {
            const h = parseInt(timeStr.split(':')[0], 10);
            if (h >= 1 && h < 5) hasNightActivity = true;
        }
    };

    if (typeof posts !== 'undefined' && Array.isArray(posts)) {
        posts.forEach(p => {
            if (p.author === userName) {
                postsCount++;
                if (p.text && p.text.length >= 500) hasLongPost = true;
                checkNight(p.createdAt || (typeof p.id === 'number' && p.id > 1700000000000 ? p.id : null), p.time);

                if (p.userReactions) {
                    const rCount = Object.keys(p.userReactions).filter(r => r !== userName && p.userReactions[r]).length;
                    totalReacts += rCount;
                    if (rCount > maxSinglePostReacts) maxSinglePostReacts = rCount;
                }
            }
            if (Array.isArray(p.comments)) {
                p.comments.forEach(c => {
                    if (c.author === userName) {
                        commentsCount++;
                        checkNight(c.createdAt, c.time);
                    }
                });
            }
        });
    }

    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        chats.forEach(ch => {
            if (!ch.isSystem && ch.author === userName) ownChatsCount++;
            if (Array.isArray(ch.messages)) {
                ch.messages.forEach(m => {
                    if (m.author === userName) {
                        messagesCount++;
                        checkNight(m.createdAt, m.time);
                        if (m.userReactions) {
                            totalReacts += Object.keys(m.userReactions).filter(r => r !== userName && m.userReactions[r]).length;
                        }
                    }
                });
            }
        });
    }

    let isFactionLeader = false;
    let isFactionMember = false;
    if (typeof factions !== 'undefined' && Array.isArray(factions)) {
        factions.forEach(f => {
            if (f.leader === userName) isFactionLeader = true;
            if (Array.isArray(f.members) && f.members.includes(userName)) isFactionMember = true;
        });
    }

    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        suggestions.forEach(s => {
            if (s.author === userName) {
                suggestionsCount++;
                if (s.status === 'accepted' || s.status === 'in_progress') hasAcceptedSuggestion = true;
            }
        });
    }

    let reportsCount = 0;
    if (typeof reports !== 'undefined' && Array.isArray(reports)) {
        reportsCount = reports.filter(r => r.reporter === userName).length;
    }

    const joined = userObj.joinedDate || '';
    const isOld = joined.includes('декабря 2026');

    const catalog = [
        { icon: '👁️', title: 'Архитектор безумия', desc: 'Создатель и разработчик города', rarity: 'legendary', unlocked: userObj.role === 'dev' },
        { icon: '🛡️', title: 'Рука Управы', desc: 'Назначен членом городской администрации', rarity: 'epic', unlocked: userObj.role === 'admin' },
        { icon: '🏛️', title: 'Олд Людограда', desc: 'Зарегистрировался в первый месяц запуска города (декабрь 2026)', rarity: 'epic', unlocked: isOld },
        { icon: '🚩', title: 'Вождь движения', desc: 'Основал и возглавляет собственное движение', rarity: 'rare', unlocked: isFactionLeader },
        { icon: '🤝', title: 'Свой в доску', desc: 'Вступил хотя бы в одно движение города', rarity: 'common', unlocked: isFactionMember },

        { icon: '🎤', title: 'Первый крик с трибуны', desc: 'Опубликовал свой первый пост на Общей площади', rarity: 'common', unlocked: postsCount >= 1 || Boolean(userObj.hasPosted) },
        { icon: '📰', title: 'Городской глашатай', desc: 'Написал 5 постов на Площади', rarity: 'common', unlocked: postsCount >= 5 },
        { icon: '📢', title: 'Рупор Людограда', desc: 'Написал 15 постов на Площади', rarity: 'rare', unlocked: postsCount >= 15 },
        { icon: '📜', title: 'Летописец хаоса', desc: 'Написал 30 постов на Площади', rarity: 'epic', unlocked: postsCount >= 30 },
        { icon: '📖', title: 'Толстой из подворотни', desc: 'Написал длинный пост от 500 символов', rarity: 'rare', unlocked: hasLongPost },

        { icon: '✨', title: 'Замечен в толпе', desc: 'Получил 5 реакций от других жителей', rarity: 'common', unlocked: totalReacts >= 5 },
        { icon: '🔥', title: 'Лидер мнений', desc: 'Собрал 25 реакций от других граждан', rarity: 'rare', unlocked: totalReacts >= 25 },
        { icon: '🌟', title: 'Кумир Площади', desc: 'Собрал 75 реакций от жителей города', rarity: 'epic', unlocked: totalReacts >= 75 },
        { icon: '💣', title: 'Взрыв мозга', desc: 'Один пост собрал 10 и более реакций', rarity: 'epic', unlocked: maxSinglePostReacts >= 10 },

        { icon: '🗣️', title: 'Завсегдатай Таверны', desc: 'Отправил 20 сообщений в городских беседах', rarity: 'common', unlocked: messagesCount >= 20 },
        { icon: '🎙️', title: 'Душа компании', desc: 'Отправил 100 сообщений в беседах', rarity: 'rare', unlocked: messagesCount >= 100 },
        { icon: '💬', title: 'Комментатор от бога', desc: 'Оставил 15 комментариев под постами', rarity: 'rare', unlocked: commentsCount >= 15 },
        { icon: '🚪', title: 'Хозяин притона', desc: 'Создал собственную беседу или канал', rarity: 'common', unlocked: ownChatsCount >= 1 },

        { icon: '🧠', title: 'Рационализатор', desc: 'Подал идею в раздел «Предложения»', rarity: 'common', unlocked: suggestionsCount >= 1 },
        { icon: '🏆', title: 'Гений города', desc: 'Предложение получило статус «Принято» или «В разработке»', rarity: 'epic', unlocked: hasAcceptedSuggestion },
        { icon: '⚖️', title: 'Бдительный гражданин', desc: 'Отправил сигнал о нарушении в Управу', rarity: 'common', unlocked: reportsCount >= 1 },
        { icon: '🦉', title: 'Полуночник', desc: 'Проявлял активность глубокой ночью (с 01:00 до 05:00)', rarity: 'rare', unlocked: hasNightActivity }
    ];

    return catalog;
}

let isAchievementsExpanded = false;

function toggleAchievementsBlock() {
    isAchievementsExpanded = !isAchievementsExpanded;
    const grid = document.getElementById('achGridContainer');
    const arrow = document.getElementById('achToggleArrow');
    if (grid) grid.style.display = isAchievementsExpanded ? 'flex' : 'none';
    if (arrow) arrow.textContent = isAchievementsExpanded ? '▲' : '▼';
}

function renderAchievementsBlock(userName) {
    const el = document.getElementById('profileAchievementsBlock');
    if (!el) return;

    const all = getUserAchievements(userName);
    const unlocked = all.filter(a => a.unlocked);

    let badgesHTML = '';
    if (unlocked.length === 0) {
        badgesHTML = '<div style="font-size: 12px; color: #777;">Пока нет открытых наград — проявите активность в городе!</div>';
    } else {
        badgesHTML = unlocked.map(a =>
            '<div class="ach-pill ach-' + a.rarity + '" title="' + a.title + ': ' + a.desc + '">' +
                '<span class="ach-icon">' + a.icon + '</span>' +
                '<span class="ach-name">' + a.title + '</span>' +
            '</div>'
        ).join('');
    }

    el.innerHTML =
        '<div class="ach-header-row" onclick="toggleAchievementsBlock()" style="cursor: pointer; user-select: none;">' +
            '<span style="font-size: 13px; font-weight: bold; color: #e5e7eb;">🏅 Достижения гражданина</span>' +
            '<span style="font-size: 12px; color: #888;">' + unlocked.length + ' из ' + all.length + ' <span id="achToggleArrow" style="margin-left: 4px; font-size: 10px;">' + (isAchievementsExpanded ? '▲' : '▼') + '</span></span>' +
        '</div>' +
        '<div id="achGridContainer" class="ach-grid" style="display: ' + (isAchievementsExpanded ? 'flex' : 'none') + ';">' + badgesHTML + '</div>';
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
        if (!isOwnProfile) {
        const safeDmName = targetUser.name.replace(/'/g, "\\'");
        buttonsHTML += '<button class="publish-btn" style="padding: 8px 14px; font-size: 13px;" onclick="openDirectMessageWith(\'' + safeDmName + '\')">✉️ Написать лично</button>';
    }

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
        renderInfluenceBlock(targetUser.name);
    renderAchievementsBlock(targetUser.name);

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
// Отрисовка виджета «В городе сейчас» справа от ленты
function renderOnlineWidget() {
    const listEl = document.getElementById('onlineUsersWidgetList');
    const countEl = document.getElementById('onlineUsersCount');
    if (!listEl || !countEl) return;

    const now = Date.now();
    const onlineUsers = Object.values(usersRegistry).filter(u => {
        if (!u || !u.name) return false;
        if (u.name === currentUser.name && u.id) return true;
        if (!u.lastSeen) return false;
        const diffMins = Math.floor((now - new Date(u.lastSeen).getTime()) / 60000);
        return diffMins < 2;
    });

    // Гарантируем, что текущий авторизованный игрок всегда в списке
    if (currentUser && currentUser.id && !onlineUsers.some(u => u.name === currentUser.name)) {
        onlineUsers.unshift(currentUser);
    }

    countEl.textContent = onlineUsers.length;
    listEl.innerHTML = '';

    if (onlineUsers.length === 0) {
        listEl.innerHTML = '<div style="font-size: 12px; color: #777; padding: 6px 0;">На улицах пока тихо...</div>';
        return;
    }

    const roleTitles = { dev: 'Разработчик', admin: 'Член Управы', user: 'Гражданин' };

    onlineUsers.forEach(u => {
        const safeName = u.name.replace(/'/g, "\\'");
        const row = document.createElement('div');
        row.className = 'online-user-row';
        row.onclick = () => openUserProfile(u.name);
        row.innerHTML =
            renderAvatarHTML(u.name, true) +
            '<div class="online-user-info">' +
                '<div>' + renderNickHTML(u.name) + '</div>' +
                '<div class="online-user-sub">' + (roleTitles[u.role] || 'Гражданин') + '</div>' +
            '</div>';
        listEl.appendChild(row);
    });
}
renderOnlineWidget();
// Жестко блокируем всплывающий менеджер паролей Яндекс.Браузера / Chrome
function disableBrowserAutofill() {
    // Если игрок уже авторизован — удаляем скрытую форму с полем password из DOM,

    document.querySelectorAll('input, textarea').forEach(el => {
        if (el.closest('#authScreen')) return;
        el.setAttribute('autocomplete', 'one-time-code');
        el.setAttribute('data-lpignore', 'true');
        el.setAttribute('data-form-type', 'other');
    });
}
disableBrowserAutofill();
new MutationObserver(disableBrowserAutofill).observe(document.body, { childList: true, subtree: true });
// --- ГОСТЕВАЯ КНИГА В ПАСПОРТЕ ---
let guestbookEntries = JSON.parse(localStorage.getItem('rp_guestbook')) || [];

function addGuestbookEntry() {
    const input = document.getElementById('guestbookInput');
    if (!input) return;

    const text = input.value.trim();
    if (!text) return;

    const targetOwner = viewingUserName || currentUser.name;
    const now = new Date();
    const timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    guestbookEntries.unshift({
        id: Date.now() + Math.random(),
        owner: targetOwner,
        author: currentUser.name,
        text: text,
        createdAt: Date.now(),
        time: timeStr
    });

    input.value = '';
    saveGuestbook();
    renderGuestbook(targetOwner);
}

function deleteGuestbookEntry(entryId) {
    const entry = guestbookEntries.find(e => e.id === entryId);
    if (!entry) return;

    const canDelete = entry.owner === currentUser.name || entry.author === currentUser.name || (typeof isStaff === 'function' && isStaff());
    if (!canDelete) return;

    guestbookEntries = guestbookEntries.filter(e => e.id !== entryId);
    saveGuestbook();
    renderGuestbook(entry.owner);
}

function renderGuestbook(targetOwner) {
    const listEl = document.getElementById('guestbookList');
    const countEl = document.getElementById('guestbookCountBadge');
    if (!listEl) return;

    const ownerName = targetOwner || viewingUserName || currentUser.name;
    const entries = guestbookEntries.filter(e => e.owner === ownerName);

    if (countEl) countEl.textContent = entries.length;
    listEl.innerHTML = '';

    if (entries.length === 0) {
        listEl.innerHTML = '<div style="font-size: 13px; color: #777; text-align: center; padding: 14px 0;">В гостевой книге пока пусто — будьте первым!</div>';
        return;
    }

    entries.forEach(entry => {
        let displayTime = entry.time || '';
        if (entry.createdAt) {
            const d = new Date(entry.createdAt);
            displayTime = d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }

        const canDelete = entry.owner === currentUser.name || entry.author === currentUser.name || (typeof isStaff === 'function' && isStaff());
        const delBtnHTML = canDelete
            ? '<button type="button" class="notif-close-btn" onclick="deleteGuestbookEntry(' + entry.id + ')" title="Удалить запись">✕</button>'
            : '';

        const row = document.createElement('div');
        row.className = 'guestbook-entry-row';
        row.innerHTML =
            renderAvatarHTML(entry.author, true) +
            '<div class="guestbook-entry-body">' +
                '<div class="guestbook-entry-top">' +
                    '<div>' + renderNickHTML(entry.author) + '</div>' +
                    '<div style="display: flex; align-items: center; gap: 6px;">' +
                        '<span style="font-size: 11px; color: #777;">' + displayTime + '</span>' +
                        delBtnHTML +
                    '</div>' +
                '</div>' +
                '<div class="guestbook-entry-text">' + entry.text + '</div>' +
            '</div>';
        listEl.appendChild(row);
    });
}

function saveGuestbook() {
    localStorage.setItem('rp_guestbook', JSON.stringify(guestbookEntries));
}

// Автоматически обновляем гостевую книгу при открытии любого паспорта
const origRenderProfileForGb = renderProfile;
renderProfile = function() {
    origRenderProfileForGb();
    renderGuestbook(viewingUserName || currentUser.name);
};
// --- СИСТЕМНЫЙ ПРОФИЛЬ УПРАВЫ, СВЕЧЕНИЕ ЛЮБИМЧИКА И МЕНЮ ДЕЙСТВИЙ РАЗРАБОТЧИКА ---

// Регистрируем официальный аккаунт Управы для постов от лица системы
usersRegistry['Управа Людограда'] = Object.assign({}, usersRegistry['Управа Людограда'] || {}, {
    name: 'Управа Людограда',
    username: 'uprava_official',
    bio: 'Официальное ведомство и администрация города Людоград.',
    avatar: 'favicon.png',
    banner: '',
    role: 'system_uprava',
    status: 'active',
    joinedDate: '17 декабря 2026 г.'
});

// Перехват отрисовки ника (добавляем свечение Любимца Архитектора, кастомный цвет и бейдж Управы)
const origRenderNickForArch = renderNickHTML;
renderNickHTML = function(userName) {
    if (userName === 'Управа Людограда') {
        return '<span class="nick-uprava-official" title="Официальное ведомство Людограда">🏛️ Управа Людограда <span class="uprava-verified-mark">✓</span></span>';
    }

    const u = usersRegistry[userName];
    let baseHTML = origRenderNickForArch(userName);

    if (u && u.role !== 'dev' && u.role !== 'admin') {
        if (u.isArchitectFavorite) {
            baseHTML = '<span class="nick-architect-fav" title="✨ Любимец Архитектора">' + userName + '</span>';
        } else if (u.customNickColor) {
            baseHTML = '<span style="color: ' + u.customNickColor + '; font-weight: bold; text-shadow: 0 0 8px ' + u.customNickColor + '55;">' + userName + '</span>';
        }
    }
    return baseHTML;
};

// Добавляем секретную 23-ю ачивку «Любимец Архитектора» в каталог достижений
const origGetUserAchievements = getUserAchievements;
getUserAchievements = function(userName) {
    const list = origGetUserAchievements(userName);
    const u = usersRegistry[userName] || {};
    list.unshift({
        icon: '✨',
        title: 'Любимец Архитектора',
        desc: 'Особое расположение создателя Людограда (дарует уникальное свечение ника)',
        rarity: 'favorite',
        unlocked: Boolean(u.isArchitectFavorite)
    });
    return list;
};

// Выдача / снятие ачивки «Любимец Архитектора»
function toggleArchitectFavorite(targetName) {
    if (currentUser.role !== 'dev') return;
    const u = usersRegistry[targetName];
    if (!u) return;

    u.isArchitectFavorite = !u.isArchitectFavorite;
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (!u.id) {
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[targetName] = u;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }
    if (typeof pushProfileToCloud === 'function') pushProfileToCloud(u);

    if (typeof addNotification === 'function' && u.isArchitectFavorite) {
        addNotification(targetName, currentUser.name, 'даровал(а) вам секретную ачивку «✨ Любимец Архитектора»!', 'profile');
    }

    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
}

// Смена персонального цвета ника жителя
function changeUserCustomNickColor(targetName) {
    if (currentUser.role !== 'dev') return;
    const u = usersRegistry[targetName];
    if (!u) return;

    const choice = prompt(
        'Введите HEX-цвет ника для «' + targetName + '» (например: #ff6b6b, #38bdf8, #a78bfa, #f472b6) или оставьте пустым, чтобы сбросить цвет:',
        u.customNickColor || '#38bdf8'
    );
    if (choice === null) return;

    u.customNickColor = choice.trim();
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (!u.id) {
        const myDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[targetName] = u;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }
    if (typeof pushProfileToCloud === 'function') pushProfileToCloud(u);

    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
}

// Сворачиваем все кнопки власти в одно аккуратное выпадающее меню «⚡ Действия» рядом с «Написать лично»
function toggleGodActionsMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('godActionsDropdown');
    if (menu) menu.classList.toggle('open');
}

document.addEventListener('click', () => {
    const menu = document.getElementById('godActionsDropdown');
    if (menu) menu.classList.remove('open');
});

const origRenderProfileForGodMenu = renderProfile;
renderProfile = function() {
    origRenderProfileForGodMenu();

    const targetName = viewingUserName || currentUser.name;
    if (targetName === currentUser.name) return;

    const actionsBox = document.getElementById('passportActionButtons');
    if (!actionsBox) return;

    const targetObj = usersRegistry[targetName];
    if (!targetObj) return;

    const safeName = targetName.replace(/'/g, "\\'");
    const isStaffUser = typeof isStaff === 'function' && isStaff();
    const isDevUser = currentUser.role === 'dev';

    if (!isStaffUser && !isDevUser) return;

    // Оставляем снаружи только кнопку «✉️ Написать лично», а остальные прячем в меню «⚡ Действия»
    let menuItemsHTML = '';

    if (isDevUser) {
        const favLabel = targetObj.isArchitectFavorite ? '💔 Забрать «Любимца Архитектора»' : '✨ Выдать «Любимца Архитектора»';
        menuItemsHTML += '<button type="button" class="god-menu-item" onclick="toggleArchitectFavorite(\'' + safeName + '\')">' + favLabel + '</button>';
        menuItemsHTML += '<button type="button" class="god-menu-item" onclick="changeUserCustomNickColor(\'' + safeName + '\')">🎨 Сменить цвет ника</button>';
        if (targetObj.role !== 'dev') {
            menuItemsHTML += '<button type="button" class="god-menu-item" onclick="openResetProfileModal(\'' + safeName + '\')">🧹 Сбросить профиль...</button>';
        }
        menuItemsHTML += '<div class="dropdown-divider"></div>';
    }

    if (targetObj.role !== 'dev' && !(currentUser.role === 'admin' && targetObj.role === 'admin')) {
        menuItemsHTML += '<button type="button" class="god-menu-item" style="color: #fbbf24;" onclick="openBanModal(\'' + safeName + '\')">🔨 Выдать наказание / Бан</button>';
    }

    if (isDevUser && targetObj.role !== 'dev') {
        menuItemsHTML += '<button type="button" class="god-menu-item" style="color: #f87171;" onclick="deleteCloudAccount(\'' + safeName + '\')">🗑️ Удалить аккаунт навсегда</button>';
    }

    if (!menuItemsHTML) return;

    actionsBox.innerHTML =
        '<button class="publish-btn" style="padding: 8px 14px; font-size: 13px;" onclick="openDirectMessageWith(\'' + safeName + '\')">✉️ Написать лично</button>' +
        '<div style="position: relative; display: inline-block;">' +
            '<button type="button" class="faction-edit-btn" style="padding: 8px 14px; font-size: 13px; border-color: #fbbf24; color: #fbbf24;" onclick="toggleGodActionsMenu(event)">⚡ Действия ▼</button>' +
            '<div id="godActionsDropdown" class="god-actions-dropdown" onclick="event.stopPropagation()">' +
                menuItemsHTML +
            '</div>' +
        '</div>';
};
// Жестко привязываем герб favicon.png к аватарке Управы Людограда
const origRenderAvatarForUprava = renderAvatarHTML;
renderAvatarHTML = function(userName, isSmall) {
    if (userName === 'Управа Людограда') {
        const size = isSmall ? 26 : 38;
        return '<img src="favicon.png" alt="Управа" style="width: ' + size + 'px; height: ' + size + 'px; border-radius: 50%; object-fit: contain; background-color: #181a20; padding: 3px; border: 1px solid #fbbf24; flex-shrink: 0;">';
    }
    return origRenderAvatarForUprava(userName, isSmall);
};
if (typeof renderPosts === 'function') renderPosts();
if (typeof renderFactions === 'function') renderFactions();
