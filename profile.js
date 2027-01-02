/* =========================================================
   ЛЮДОГРАД · ЯДРО: УТИЛИТЫ, ПОЛЬЗОВАТЕЛИ, ПАСПОРТ
   ========================================================= */

// ---------- УТИЛИТЫ ----------
function esc(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function jsStr(value) {
    return String(value == null ? '' : value)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r?\n/g, ' ');
}

function attrStr(value) {
    return jsStr(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function safeParse(raw) {
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
}

function nowTime(date) {
    const d = date || new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function formatJoinDate(date) {
    const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const d = date || new Date();
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear() + ' г.';
}

function toast(message, type) {
    type = type || 'info';
    let box = document.getElementById('toastContainer');
    if (!box) {
        box = document.createElement('div');
        box.id = 'toastContainer';
        box.className = 'toast-container';
        document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = message;
    el.onclick = function () { el.remove(); };
    box.appendChild(el);
    setTimeout(function () {
        el.classList.add('toast-out');
        setTimeout(function () { el.remove(); }, 260);
    }, 3300);
}

function compressImageFile(file, maxW, maxH, quality) {
    return new Promise(function (resolve, reject) {
        if (!file || !file.type || file.type.indexOf('image/') !== 0) {
            reject(new Error('Файл не является изображением'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = function () { reject(new Error('Не удалось прочитать файл')); };
        reader.onload = function (e) {
            const img = new Image();
            img.onerror = function () { reject(new Error('Не удалось открыть картинку')); };
            img.onload = function () {
                let w = img.width;
                let h = img.height;
                if (w > maxW || h > maxH) {
                    const ratio = Math.min(maxW / w, maxH / h);
                    w = Math.max(1, Math.round(w * ratio));
                    h = Math.max(1, Math.round(h * ratio));
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#141823';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                try {
                    resolve(canvas.toDataURL('image/jpeg', quality || 0.78));
                } catch (err) {
                    reject(err);
                }
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}
// ---------- ВЛОЖЕНИЯ: ОБЩИЕ ФУНКЦИИ ОТОБРАЖЕНИЯ ----------
function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' Б';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' КБ';
    return (n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' МБ';
}

function attachmentIsImage(a) {
    if (!a) return false;
    if (a.isImage) return true;
    if (String(a.mime || '').toLowerCase().indexOf('image/') === 0) return true;
    return /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(String(a.url || ''));
}

function renderAttachmentsHTML(list) {
    if (!Array.isArray(list) || list.length === 0) return '';
    const valid = list.filter(function (a) { return a && a.url; });
    if (valid.length === 0) return '';

    const images = valid.filter(attachmentIsImage);
    const files = valid.filter(function (a) { return !attachmentIsImage(a); });

    let html = '<div class="attachments-block">';
    if (images.length > 0) {
        html += '<div class="attachments-images">';
        images.forEach(function (a) {
            html += '<a class="attachment-thumb" href="' + esc(a.url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' +
                '<img src="' + esc(a.url) + '" alt="' + esc(a.name || 'Изображение') + '" loading="lazy">' +
                '</a>';
        });
        html += '</div>';
    }
    if (files.length > 0) {
        html += '<div class="attachments-files">';
        files.forEach(function (a) {
            html += '<a class="attachment-file-chip" href="' + esc(a.url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' +
                '<span>📎</span>' +
                '<span class="attach-file-name">' + esc(a.name || 'Файл') + '</span>' +
                (a.size ? '<span class="attach-file-size">' + esc(formatFileSize(a.size)) + '</span>' : '') +
                '</a>';
        });
        html += '</div>';
    }
    html += '</div>';
    return html;
}

function attachmentPreviewItemHTML(a, removeOnclick) {
    const isImg = attachmentIsImage(a);
    return '<div class="attach-preview-item">' +
        (isImg
            ? '<img src="' + esc(a.url) + '" alt="">'
            : '<span class="attach-preview-icon">📎</span>') +
        '<span class="attach-preview-name">' + esc(a.name || 'Файл') + '</span>' +
        '<button type="button" class="attach-remove-btn" onclick="' + removeOnclick + '" title="Убрать">✕</button>' +
        '</div>';
}
// ---------- ЮЗЕРНЕЙМЫ ----------
const cyrToLatMap = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh', 'з': 'z',
    'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r',
    'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
    'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
};

function sanitizeToLatinUsername(rawText) {
    if (!rawText) return 'citizen';
    const lower = String(rawText).toLowerCase().trim();
    let result = '';
    for (let i = 0; i < lower.length; i++) {
        const ch = lower[i];
        if (cyrToLatMap[ch] !== undefined) result += cyrToLatMap[ch];
        else if (/[a-z0-9_]/.test(ch)) result += ch;
        else if (ch === ' ' || ch === '-') result += '_';
    }
    result = result.replace(/_+/g, '_').replace(/^_+|_+$/g, '');
    return result || 'citizen';
}

function generateUniqueUsername(desiredText, excludeUserName) {
    const base = sanitizeToLatinUsername(desiredText);
    const allUsers = Object.values(typeof usersRegistry !== 'undefined' ? usersRegistry : {});
    const isTaken = function (candidate) {
        return allUsers.some(function (u) {
            return u && u.name !== excludeUserName && u.username &&
                String(u.username).toLowerCase() === candidate.toLowerCase();
        });
    };
    if (!isTaken(base)) return base;
    let counter = 1;
    while (isTaken(base + '_' + counter)) counter++;
    return base + '_' + counter;
}

// ---------- РЕЕСТР ЖИТЕЛЕЙ ----------
let usersRegistry = safeParse(localStorage.getItem('rp_users_registry')) || {};
if (typeof usersRegistry !== 'object' || Array.isArray(usersRegistry)) usersRegistry = {};

const RESERVED_NAMES = ['Управа', 'Управа Людограда', 'Гость'];

function isProtectedName(name) {
    return RESERVED_NAMES.indexOf(String(name || '')) !== -1;
}

function isProtectedUser(name) {
    const u = usersRegistry[name];
    if (isProtectedName(name)) return true;
    return Boolean(u && (u.role === 'dev' || u.role === 'system_uprava'));
}

function normalizeUser(u, fallbackName) {
    const src = u || {};
    const name = src.name || fallbackName || 'Гражданин';
    const out = {
        name: name,
        username: src.username || sanitizeToLatinUsername(name),
        bio: src.bio || '',
        avatar: src.avatar || '',
        banner: src.banner || '',
        role: src.role || 'user',
        status: src.status || 'active',
        hasPosted: Boolean(src.hasPosted),
        joinedDate: src.joinedDate || '17 декабря 2026 г.',
        lastSeen: src.lastSeen || null,
        isArchitectFavorite: Boolean(src.isArchitectFavorite),
        customNickColor: src.customNickColor || '',
        strikeInfo: src.strikeInfo || null
    };
    if (src.id) out.id = src.id;
    if (src.dailyQuests && typeof src.dailyQuests === 'object') out.dailyQuests = src.dailyQuests;
    if (src.questBonusOv !== undefined) out.questBonusOv = Number(src.questBonusOv) || 0;
    return out;
}

function createGuestUser() {
    return normalizeUser({
        name: 'Гость',
        username: 'gost',
        bio: '',
        role: 'user',
        status: 'active'
    }, 'Гость');
}

function ensureSystemAccounts() {
    const official = Object.assign({}, usersRegistry['Управа Людограда'] || {}, {
        name: 'Управа Людограда',
        username: 'uprava_official',
        bio: 'Официальное ведомство и администрация города Людоград.',
        avatar: 'favicon.png',
        banner: '',
        role: 'system_uprava',
        status: 'active',
        joinedDate: '17 декабря 2026 г.'
    });
    delete official.id;
    usersRegistry['Управа Людограда'] = normalizeUser(official, 'Управа Людограда');
}
ensureSystemAccounts();

let currentUser = safeParse(localStorage.getItem('rp_current_user')) || createGuestUser();
currentUser = normalizeUser(currentUser, currentUser.name);

let viewingUserName = currentUser.name;

// ---------- РОЛИ И ПРАВА ----------
function isDev() {
    return Boolean(currentUser && currentUser.role === 'dev');
}

function hasAdminRole() {
    return Boolean(currentUser && (currentUser.role === 'dev' || currentUser.role === 'admin'));
}

// Права «мастера» для управления заглушками (сохраняются при переключении на заглушку)
function isStaff() {
    if (hasAdminRole()) return true;
    const master = safeParse(localStorage.getItem('rp_master_staff'));
    return Boolean(master && (master.role === 'dev' || master.role === 'admin'));
}

// Гость — тот, кто открыл сайт без входа в аккаунт
function isGuestUser() {
    return !currentUser || !currentUser.name || currentUser.name === 'Гость';
}

// Для действий, доступных только жителям: тост + открыть окно регистрации
function requireAuthForAction(message) {
    if (!isGuestUser()) return true;
    toast(message || '🔐 Войдите или зарегистрируйтесь, чтобы взаимодействовать с городом.', 'warn');
    if (typeof openAuthModal === 'function') openAuthModal('register');
    return false;
}

function canUserWrite() {
    if (isGuestUser()) {
        requireAuthForAction('🔐 Войдите или зарегистрируйтесь, чтобы писать и публиковать.');
        return false;
    }
    const reg = usersRegistry[currentUser.name];
    const status = (reg && reg.status && reg.status !== 'active' ? reg.status : currentUser.status) || (reg && reg.status) || 'active';
    if (status === 'banned') {
        toast('⛔ Ваш аккаунт заблокирован навсегда.', 'error');
        return false;
    }
    if (status === 'strike') {
        toast('⚠️ На вас наложен страйк: публикации временно запрещены до решения Разработчика.', 'warn');
        return false;
    }
    return true;
}

// ---------- СИНХРОНИЗАЦИЯ С РЕЕСТРОМ ----------
function syncUpravaMembership(userName, userRole) {
    if (!userName) return;
    const saved = safeParse(localStorage.getItem('rp_factions')) || [];
    if (!Array.isArray(saved) || !saved.length) return;
    const uprava = saved.find(function (f) { return f && (f.id === 1 || f.isSystem); });
    if (!uprava) return;
    if (!Array.isArray(uprava.members)) uprava.members = ['Управа Людограда'];
    if (!uprava.members.includes('Управа Людограда')) uprava.members.unshift('Управа Людограда');

    let changed = false;

    if (userRole === 'dev' || userRole === 'admin') {
        // ВАЖНО: движения НЕ расформировываем, лидерство НЕ отбираем.
        // Если житель — лидер своего движения, остаётся и в нём, и в Управе.
        saved.forEach(function (f) {
            if (!f || f === uprava || f.id === 1 || f.isSystem) return;
            if (f.leader === userName) return;
            if (Array.isArray(f.members) && f.members.includes(userName)) {
                f.members = f.members.filter(function (m) { return m !== userName; });
                changed = true;
            }
        });
        if (!uprava.members.includes(userName)) {
            uprava.members.push(userName);
            changed = true;
        }
    } else {
        if (uprava.members.includes(userName)) {
            uprava.members = uprava.members.filter(function (m) { return m !== userName; });
            changed = true;
        }
    }

    if (!changed) return;
    localStorage.setItem('rp_factions', JSON.stringify(saved));
    if (typeof factions !== 'undefined' && Array.isArray(factions)) {
        factions.splice(0, factions.length, ...saved);
    }
    if (typeof renderFactions === 'function') renderFactions();
}

function syncCurrentUserToRegistry() {
    if (!currentUser || !currentUser.name) return;
    const merged = normalizeUser(Object.assign({}, usersRegistry[currentUser.name] || {}, currentUser), currentUser.name);
    usersRegistry[currentUser.name] = merged;
    currentUser = Object.assign({}, currentUser, merged);
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    syncUpravaMembership(currentUser.name, currentUser.role);
}

function persistUser(targetName) {
    const u = usersRegistry[targetName];
    if (!u) return;
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('users_registry', usersRegistry);
    }
    if (u.id) {
        if (typeof pushProfileToCloud === 'function') pushProfileToCloud(u);
    } else {
        const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[targetName] = u;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }
}

// ---------- ВЕРХНЕЕ МЕНЮ ----------
document.addEventListener('click', function () {
    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');
    const god = document.getElementById('godActionsDropdown');
    if (god) god.classList.remove('open');
});

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal-overlay.open').forEach(function (m) { m.classList.remove('open'); });
    if (typeof closePolicyModal === 'function') closePolicyModal();
    const pd = document.getElementById('topProfileDropdown');
    if (pd) pd.classList.remove('open');
    const gm = document.getElementById('godActionsDropdown');
    if (gm) gm.classList.remove('open');
    const nd = document.getElementById('notifDropdownMenu');
    if (nd) nd.classList.remove('open');
    if (typeof isNotifMenuOpen !== 'undefined') isNotifMenuOpen = false;
    const authScr = document.getElementById('authScreen');
    if (authScr && !authScr.classList.contains('hidden') && typeof closeAuthModal === 'function') {
        closeAuthModal();
    }
});

function toggleTopProfileMenu(event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('topProfileDropdown');
    if (!menu) return;
    renderTestAccountsMenu();
    const willOpen = !menu.classList.contains('open');
    menu.classList.toggle('open', willOpen);

    const nd = document.getElementById('notifDropdownMenu');
    if (nd) nd.classList.remove('open');
    if (typeof isNotifMenuOpen !== 'undefined') isNotifMenuOpen = false;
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

    const allowDummies = isStaff();
    if (createBtn) createBtn.style.display = allowDummies ? 'block' : 'none';
    if (sectionLabel) sectionLabel.style.display = allowDummies ? 'block' : 'none';
    if (firstDivider) firstDivider.style.display = allowDummies ? 'block' : 'none';
    list.style.display = allowDummies ? 'block' : 'none';
    if (!allowDummies) return;

    list.innerHTML = '';
    const roleIcons = { dev: '👑', admin: '🛡️', user: '👤' };
    const masterUser = safeParse(localStorage.getItem('rp_master_staff'));

    const accounts = Object.values(usersRegistry).filter(function (acc) {
        if (!acc || !acc.name) return false;
        if (acc.name === 'Управа Людограда' || acc.name === 'Управа') return false;
        return acc.name === currentUser.name || (masterUser && acc.name === masterUser.name) || !acc.id;
    });

    accounts.forEach(function (acc) {
        const isCurrent = acc.name === currentUser.name;
        const isProtected = acc.role === 'dev' || acc.name === 'Фоделев';

        const row = document.createElement('div');
        row.className = 'dropdown-acc-row';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dropdown-item-btn' + (isCurrent ? ' active-acc' : '');
        btn.innerHTML = '<span>' + (roleIcons[acc.role] || '👤') + ' ' + esc(acc.name) + '</span>' +
            (isCurrent ? '<span>✓</span>' : '');
        btn.onclick = function () { switchTestAccount(acc.name); };
        row.appendChild(btn);

        if (!isProtected) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'delete-acc-btn';
            delBtn.title = 'Удалить заглушку';
            delBtn.textContent = '✕';
            delBtn.onclick = function (e) {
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
    const raw = prompt('Введи имя / позывной для нового аккаунта-заглушки:');
    if (!raw) return;
    const cleanName = raw.trim();
    if (!cleanName || cleanName.length > 30) {
        toast('Имя должно быть от 1 до 30 символов.', 'error');
        return;
    }
    if (isProtectedName(cleanName)) {
        toast('Это имя зарезервировано городом.', 'error');
        return;
    }
    if (Object.values(usersRegistry).some(function (u) {
        return u && String(u.name).toLowerCase() === cleanName.toLowerCase();
    })) {
        toast('Житель с таким именем уже существует!', 'error');
        return;
    }

    const isAdmin = confirm('Сделать этот аккаунт членом Управы (Админом)?\n\nОК — Админ (серебряный ник)\nОтмена — Обычный гражданин');

    usersRegistry[cleanName] = normalizeUser({
        name: cleanName,
        username: generateUniqueUsername(cleanName),
        bio: 'Персонаж-заглушка Людограда.',
        role: isAdmin ? 'admin' : 'user',
        status: 'active',
        joinedDate: formatJoinDate()
    }, cleanName);

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
    myDummies[cleanName] = usersRegistry[cleanName];
    localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    switchTestAccount(cleanName);
}

function deleteDummyAccount(accName) {
    if (!isStaff()) return;
    if (!usersRegistry[accName]) return;
    if (!confirm('Удалить аккаунт-заглушку «' + accName + '»?')) return;

    delete usersRegistry[accName];
    const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
    delete myDummies[accName];
    localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));

    if (currentUser.name === accName) {
        const master = safeParse(localStorage.getItem('rp_master_staff'));
        const fallback = (master && usersRegistry[master.name]) || usersRegistry['Фоделев'] || Object.values(usersRegistry).find(function (u) { return u && u.id; });
        if (fallback) {
            switchTestAccount(fallback.name);
            return;
        }
    }
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (viewingUserName === accName) openProfilePage();
    renderTestAccountsMenu();
}

function switchTestAccount(accName) {
    if (!isStaff()) return;
    const targetAcc = usersRegistry[accName];
    if (!targetAcc) return;

    if (currentUser && currentUser.name && currentUser.name !== 'Гость') {
        if (currentUser.id) {
            usersRegistry[currentUser.name] = normalizeUser(Object.assign({}, usersRegistry[currentUser.name] || {}, currentUser), currentUser.name);
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        }
    }

    currentUser = normalizeUser(Object.assign({}, targetAcc), targetAcc.name);
    viewingUserName = currentUser.name;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));

    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');

    if (!hasAdminRole()) {
        const adminPage = document.getElementById('adminPanel');
        if (adminPage && adminPage.classList.contains('active')) openTab('feed');
    }

    updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    if (hasAdminRole() && typeof renderAdminPanel === 'function') renderAdminPanel();
    if (typeof renderNotifications === 'function') renderNotifications();
    const profilePage = document.getElementById('profile');
    if (profilePage && profilePage.classList.contains('active')) renderProfile();
}

// ---------- АВАТАРКИ И НИКИ ----------
function renderAvatarHTML(authorName, isSmall) {
    const name = String(authorName || '');
    if (name === 'Управа Людограда') {
        return '<span class="mini-avatar uprava-mini-avatar' + (isSmall ? ' small' : '') +
            '" onclick="event.stopPropagation(); openUserProfile(\'' + attrStr(name) + '\')" title="Управа Людограда">' +
            '<img src="favicon.png" alt="Герб"></span>';
    }
    const userObj = (name === currentUser.name && currentUser) ? currentUser : usersRegistry[name];
    const avatarSrc = userObj ? (userObj.avatar || '') : '';
    const inner = avatarSrc
        ? '<img src="' + esc(avatarSrc) + '" alt="">'
        : esc(name.charAt(0).toUpperCase() || '?');
    return '<span class="mini-avatar' + (isSmall ? ' small' : '') +
        '" onclick="event.stopPropagation(); openUserProfile(\'' + attrStr(name) + '\')" title="Открыть профиль">' +
        inner + '</span>';
}

function renderNickHTML(authorName) {
    const name = String(authorName || '');
    if (name === 'Управа Людограда') {
        return '<span class="nick-uprava-official" title="Официальное ведомство Людограда" ' +
            'onclick="event.stopPropagation(); openUserProfile(\'' + attrStr(name) + '\')">' +
            '🏛️ Управа Людограда <span class="uprava-verified-mark">✓</span></span>';
    }

    const u = usersRegistry[name] || (name === currentUser.name ? currentUser : null) || {};
    let role = u.role || 'user';
    if (name === 'Управа') role = 'admin';

    const classes = ['role-nick'];
    let tooltip = '';
    let style = '';

    if (role === 'dev') {
        classes.push('nick-dev');
        tooltip = 'Разработчик';
    } else if (role === 'admin') {
        classes.push('nick-admin');
        tooltip = 'Член Управы';
    } else if (u.isArchitectFavorite) {
        classes.push('nick-architect-fav');
        tooltip = '✨ Любимец Архитектора';
    } else if (u.customNickColor && /^#[0-9a-fA-F]{3,8}$/.test(u.customNickColor)) {
        classes.push('nick-custom');
        style = ' style="color:' + u.customNickColor + ';"';
        tooltip = 'Особый цвет ника';
    }

    return '<span class="' + classes.join(' ') + '"' +
        (tooltip ? ' data-role-title="' + esc(tooltip) + '"' : '') + style +
        ' onclick="event.stopPropagation(); openUserProfile(\'' + attrStr(name) + '\')">' +
        esc(name) + '</span>';
}

// ---------- ВЕРХНИЙ УГОЛ ----------
function updateAdminTabVisibility() {
    const adminBtn = document.getElementById('adminNavBtn');
    if (adminBtn) adminBtn.style.display = hasAdminRole() ? 'flex' : 'none';
    if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();
}

function updateTopAvatar() {
    const avatarBox = document.getElementById('topProfileAvatar');
    const nameLabel = document.getElementById('topProfileName');
    const profileBar = document.getElementById('topProfileBar');
    const loginBtn = document.getElementById('topLoginBtn');
    const notifWrap = document.getElementById('notifWrapper');
    const dropdown = document.getElementById('topProfileDropdown');

    const guest = isGuestUser();

    // Гостю вместо меню профиля — кнопка «Войти», колокольчик скрываем
    if (loginBtn) loginBtn.style.display = guest ? 'inline-flex' : 'none';
    if (profileBar) profileBar.style.display = guest ? 'none' : 'flex';
    if (notifWrap) notifWrap.style.display = guest ? 'none' : '';
    if (guest && dropdown) dropdown.classList.remove('open');

    if (avatarBox && nameLabel && !guest) {
        nameLabel.textContent = currentUser.name || 'Гражданин';
        if (currentUser.avatar) {
            avatarBox.innerHTML = '<img src="' + esc(currentUser.avatar) + '" alt="Аватар">';
        } else {
            avatarBox.textContent = (currentUser.name || '?').charAt(0).toUpperCase();
        }
    }
    updateAdminTabVisibility();
}

// ---------- НАВИГАЦИЯ В ПРОФИЛЬ ----------
function openProfilePage() {
    openUserProfile(currentUser.name);
}

function openUserProfile(targetName) {
    if (!targetName) return;
    viewingUserName = targetName;
    if (typeof saveLastTab === 'function') saveLastTab('profile', targetName);
    document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });
    const page = document.getElementById('profile');
    if (page) page.classList.add('active');
    toggleProfileEditor(false);
    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');
    const god = document.getElementById('godActionsDropdown');
    if (god) god.classList.remove('open');
    renderProfile();
    const main = document.querySelector('.main-content');
    if (main) main.scrollTop = 0;
}

// ---------- ОНЛАЙН-СТАТУС ----------
function getUserOnlineStatusHTML(userObj) {
    if (!userObj) return '<span style="color:#888;">● не в сети</span>';
    if (userObj.name === currentUser.name && userObj.id) {
        return '<span style="color:#4ade80;">● в сети</span>';
    }
    if (!userObj.lastSeen) return '<span style="color:#888;">● не в сети</span>';

    const diffMs = Date.now() - new Date(userObj.lastSeen).getTime();
    if (isNaN(diffMs)) return '<span style="color:#888;">● не в сети</span>';
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 2) return '<span style="color:#4ade80;">● в сети</span>';
    if (diffMins < 60) return '<span style="color:#888;">● был(а) в сети ' + diffMins + ' мин. назад</span>';
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return '<span style="color:#888;">● был(а) в сети ' + diffHours + ' ч. назад</span>';
    const d = new Date(userObj.lastSeen);
    const dateStr = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    return '<span style="color:#888;">● был(а) в сети ' + dateStr + '</span>';
}

function renderOnlineWidget() {
    const listEl = document.getElementById('onlineUsersWidgetList');
    const countEl = document.getElementById('onlineUsersCount');
    if (!listEl || !countEl) return;

    const now = Date.now();
    let onlineUsers = Object.values(usersRegistry).filter(function (u) {
        if (!u || !u.name) return false;
        if (u.name === 'Управа Людограда' || u.name === 'Управа' || u.name === 'Гость') return false;
        if (u.name === currentUser.name && u.id) return true;
        if (!u.lastSeen) return false;
        const diffMins = Math.floor((now - new Date(u.lastSeen).getTime()) / 60000);
        return diffMins < 2;
    });

    if (currentUser && currentUser.id && currentUser.name !== 'Гость' &&
        !onlineUsers.some(function (u) { return u.name === currentUser.name; })) {
        onlineUsers.unshift(currentUser);
    }

    countEl.textContent = onlineUsers.length;
    listEl.innerHTML = '';

    if (onlineUsers.length === 0) {
        listEl.innerHTML = '<div class="online-empty">На улицах пока тихо...</div>';
        return;
    }

    const roleTitles = { dev: 'Разработчик', admin: 'Член Управы', user: 'Гражданин', system_uprava: 'Управа' };

    onlineUsers.forEach(function (u) {
        const row = document.createElement('div');
        row.className = 'online-user-row';
        row.innerHTML = renderAvatarHTML(u.name, true) +
            '<div class="online-user-info">' +
                '<div>' + renderNickHTML(u.name) + '</div>' +
                '<div class="online-user-sub">' + (roleTitles[u.role] || 'Гражданин') + '</div>' +
            '</div>';
        row.onclick = function () { openUserProfile(u.name); };
        listEl.appendChild(row);
    });
}

// ---------- ВЛИЯНИЕ ----------
function getPostsSafe() {
    if (typeof posts !== 'undefined' && Array.isArray(posts)) return posts;
    return safeParse(localStorage.getItem('rp_posts')) || [];
}

const INFLUENCE_RANKS = [
    { min: 0, title: '🌱 Новоприбывший', color: '#9ca3af' },
    { min: 25, title: '🏙️ Обыватель площади', color: '#60a5fa' },
    { min: 75, title: '🗣️ Голос улицы', color: '#34d399' },
    { min: 180, title: '🔥 Активист Людограда', color: '#fbbf24' },
    { min: 350, title: '🏛️ Почётный гражданин', color: '#c084fc' },
    { min: 700, title: '👑 Легенда безумия', color: '#f87171' }
];

function getInfluenceRankState(points) {
    let currentRank = INFLUENCE_RANKS[0];
    let nextRank = null;
    for (let i = 0; i < INFLUENCE_RANKS.length; i++) {
        if (points >= INFLUENCE_RANKS[i].min) {
            currentRank = INFLUENCE_RANKS[i];
            nextRank = INFLUENCE_RANKS[i + 1] || null;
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

    return {
        currentRank: currentRank,
        nextRank: nextRank,
        progressPercent: progressPercent,
        nextLabel: nextLabel
    };
}

function calculateUserInfluence(userName) {
    let points = 0;
    const stats = { posts: 0, comments: 0, messages: 0, reactions: 0, suggestions: 0 };

    getPostsSafe().forEach(function (p) {
        if (!p) return;
        if (p.author === userName) {
            stats.posts++;
            points += 15;
            if (p.userReactions) {
                const others = Object.keys(p.userReactions).filter(function (r) { return r !== userName && p.userReactions[r]; }).length;
                stats.reactions += others;
                points += others * 3;
            }
        }
        if (Array.isArray(p.comments)) {
            p.comments.forEach(function (c) {
                if (c && c.author === userName) {
                    stats.comments++;
                    points += 5;
                }
            });
        }
    });

    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        chats.forEach(function (ch) {
            if (!ch || !Array.isArray(ch.messages)) return;
            ch.messages.forEach(function (m) {
                if (!m || m.author !== userName) return;
                stats.messages++;
                points += 2;
                if (m.userReactions) {
                    const others = Object.keys(m.userReactions).filter(function (r) { return r !== userName && m.userReactions[r]; }).length;
                    stats.reactions += others;
                    points += others * 3;
                }
            });
        });
    }

    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        suggestions.forEach(function (s) {
            if (s && s.author === userName) {
                stats.suggestions++;
                points += 10;
            }
        });
    }

    return Object.assign({ points: points, stats: stats }, getInfluenceRankState(points));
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
            '<span title="Посты (+15) • Комменты (+5) • Сообщения (+2) • Реакции (+3)">📝 ' + inf.stats.posts +
            ' • 💬 ' + (inf.stats.comments + inf.stats.messages) + ' • ❤️ ' + inf.stats.reactions + '</span>' +
        '</div>';
}
// ---------- ДОСТИЖЕНИЯ ----------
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

    const checkNight = function (ts, timeStr) {
        if (ts) {
            const h = new Date(ts).getHours();
            if (h >= 1 && h < 5) hasNightActivity = true;
        } else if (typeof timeStr === 'string' && timeStr.indexOf(':') !== -1) {
            const h = parseInt(timeStr.split(':')[0], 10);
            if (h >= 1 && h < 5) hasNightActivity = true;
        }
    };

    getPostsSafe().forEach(function (p) {
        if (!p) return;
        if (p.author === userName) {
            postsCount++;
            if (p.text && p.text.length >= 500) hasLongPost = true;
            checkNight(p.createdAt || (typeof p.id === 'number' && p.id > 1700000000000 ? p.id : null), p.time);
            if (p.userReactions) {
                const rCount = Object.keys(p.userReactions).filter(function (r) { return r !== userName && p.userReactions[r]; }).length;
                totalReacts += rCount;
                if (rCount > maxSinglePostReacts) maxSinglePostReacts = rCount;
            }
        }
        if (Array.isArray(p.comments)) {
            p.comments.forEach(function (c) {
                if (c && c.author === userName) {
                    commentsCount++;
                    checkNight(c.createdAt, c.time);
                }
            });
        }
    });

    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        chats.forEach(function (ch) {
            if (!ch) return;
            if (!ch.isSystem && ch.author === userName) ownChatsCount++;
            if (Array.isArray(ch.messages)) {
                ch.messages.forEach(function (m) {
                    if (m && m.author === userName) {
                        messagesCount++;
                        checkNight(m.createdAt, m.time);
                        if (m.userReactions) {
                            totalReacts += Object.keys(m.userReactions).filter(function (r) { return r !== userName && m.userReactions[r]; }).length;
                        }
                    }
                });
            }
        });
    }

    let isFactionLeader = false;
    let isFactionMember = false;
    if (typeof factions !== 'undefined' && Array.isArray(factions)) {
        factions.forEach(function (f) {
            if (!f) return;
            if (f.leader === userName) isFactionLeader = true;
            if (Array.isArray(f.members) && f.members.includes(userName)) isFactionMember = true;
        });
    }

    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        suggestions.forEach(function (s) {
            if (!s || s.author !== userName) return;
            suggestionsCount++;
            if (s.status === 'in_progress' || s.status === 'done' || s.status === 'accepted') hasAcceptedSuggestion = true;
        });
    }

    let reportsCount = 0;
    if (typeof reports !== 'undefined' && Array.isArray(reports)) {
        reportsCount = reports.filter(function (r) { return r && r.reporter === userName; }).length;
    }

    const joined = userObj.joinedDate || '';
    const isOld = joined.indexOf('декабря 2026') !== -1;

    const catalog = [
        { icon: '✨', title: 'Любимец Архитектора', desc: 'Особое расположение создателя Людограда (дарует уникальное свечение ника)', rarity: 'favorite', unlocked: Boolean(userObj.isArchitectFavorite) },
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
        { icon: '🏆', title: 'Гений города', desc: 'Предложение получило статус «В разработке» или «Исполнено»', rarity: 'epic', unlocked: hasAcceptedSuggestion },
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
    const unlocked = all.filter(function (a) { return a.unlocked; });

    let badgesHTML = '';
    if (unlocked.length === 0) {
        badgesHTML = '<div style="font-size:12px;color:#777;">Пока нет открытых наград — проявите активность в городе!</div>';
    } else {
        badgesHTML = unlocked.map(function (a) {
            return '<div class="ach-pill ach-' + a.rarity + '" title="' + esc(a.title + ': ' + a.desc) + '">' +
                '<span class="ach-icon">' + a.icon + '</span>' +
                '<span class="ach-name">' + esc(a.title) + '</span>' +
                '</div>';
        }).join('');
    }

    el.innerHTML =
        '<div class="ach-header-row" onclick="toggleAchievementsBlock()" style="cursor:pointer;user-select:none;">' +
            '<span>🏅 Достижения гражданина</span>' +
            '<span style="font-size:12px;color:#888;">' + unlocked.length + ' из ' + all.length +
            ' <span id="achToggleArrow" style="margin-left:4px;font-size:10px;">' + (isAchievementsExpanded ? '▲' : '▼') + '</span></span>' +
        '</div>' +
        '<div id="achGridContainer" class="ach-grid" style="display:' + (isAchievementsExpanded ? 'flex' : 'none') + ';">' + badgesHTML + '</div>';
}

// ---------- ГОСТЕВАЯ КНИГА ----------
let guestbookEntries = safeParse(localStorage.getItem('rp_guestbook')) || [];
if (!Array.isArray(guestbookEntries)) guestbookEntries = [];

function saveGuestbook() {
    localStorage.setItem('rp_guestbook', JSON.stringify(guestbookEntries));
}

function addGuestbookEntry() {
    const input = document.getElementById('guestbookInput');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    if (!canUserWrite()) return;

    const targetOwner = viewingUserName || currentUser.name;
    guestbookEntries.unshift({
        id: Date.now() + Math.random(),
        owner: targetOwner,
        author: currentUser.name,
        text: text,
        createdAt: Date.now(),
        time: nowTime()
    });
    input.value = '';
    saveGuestbook();
    renderGuestbook(targetOwner);
}

function deleteGuestbookEntry(entryId) {
    const entry = guestbookEntries.find(function (e) { return String(e.id) === String(entryId); });
    if (!entry) return;
    const canDelete = entry.owner === currentUser.name || entry.author === currentUser.name || hasAdminRole();
    if (!canDelete) return;
    guestbookEntries = guestbookEntries.filter(function (e) { return String(e.id) !== String(entryId); });
    saveGuestbook();
    renderGuestbook(entry.owner);
}

function renderGuestbook(targetOwner) {
    const listEl = document.getElementById('guestbookList');
    const countEl = document.getElementById('guestbookCountBadge');
    if (!listEl) return;

    const ownerName = targetOwner || viewingUserName || currentUser.name;
    const entries = guestbookEntries.filter(function (e) { return e && e.owner === ownerName; });

    if (countEl) countEl.textContent = entries.length;
    listEl.innerHTML = '';

    if (entries.length === 0) {
        listEl.innerHTML = '<div class="guestbook-empty">В гостевой книге пока пусто — будьте первым!</div>';
        return;
    }

    entries.forEach(function (entry) {
        let displayTime = entry.time || '';
        if (entry.createdAt) displayTime = nowTime(new Date(entry.createdAt));

        const canDelete = entry.owner === currentUser.name || entry.author === currentUser.name || hasAdminRole();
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
                    '<div style="display:flex;align-items:center;gap:6px;">' +
                        '<span style="font-size:11px;color:#777;">' + esc(displayTime) + '</span>' +
                        delBtnHTML +
                    '</div>' +
                '</div>' +
                '<div class="guestbook-entry-text">' + esc(entry.text) + '</div>' +
            '</div>';
        listEl.appendChild(row);
    });
}

// ---------- РЕНДЕР ПРОФИЛЯ ----------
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
    let targetUser;
    if (isOwnProfile) {
        targetUser = normalizeUser(currentUser, currentUser.name);
    } else if (usersRegistry[viewingUserName]) {
        targetUser = normalizeUser(usersRegistry[viewingUserName], viewingUserName);
    } else {
        targetUser = normalizeUser({
            name: viewingUserName,
            username: sanitizeToLatinUsername(viewingUserName),
            role: viewingUserName === 'Управа' ? 'admin' : 'user'
        }, viewingUserName);
    }

    if (bannerEl) {
        if (targetUser.banner) {
            bannerEl.style.backgroundImage = 'url("' + targetUser.banner.replace(/"/g, '%22') + '")';
        } else {
            bannerEl.style.backgroundImage = 'linear-gradient(135deg, #1d2744 0%, #151922 100%)';
        }
    }

    if (avatarEl) {
        if (targetUser.avatar) avatarEl.innerHTML = '<img src="' + esc(targetUser.avatar) + '" alt="Аватар">';
        else avatarEl.innerHTML = '<span>' + esc((targetUser.name || '?').charAt(0).toUpperCase()) + '</span>';
    }

    nameEl.innerHTML = renderNickHTML(targetUser.name);
    if (metaEl) {
        metaEl.innerHTML = '@' + esc(targetUser.username || '—') + ' • ' + getUserOnlineStatusHTML(targetUser) +
            ' • В Людограде с ' + esc(targetUser.joinedDate || '—');
    }

    if (statusBox) {
        if (targetUser.status === 'banned') {
            statusBox.style.display = 'block';
            statusBox.innerHTML = '🔨 <strong>Аккаунт забанен навсегда</strong> решением Разработчика.';
        } else if (targetUser.status === 'strike') {
            const reason = targetUser.strikeInfo && targetUser.strikeInfo.reason ? ' Причина: ' + esc(targetUser.strikeInfo.reason) + '.' : '';
            statusBox.style.display = 'block';
            statusBox.innerHTML = '⚠️ <strong>Выдан страйк:</strong> запрещено писать посты и комментарии. Профиль передан на рассмотрение Разработчику.' + reason;
        } else {
            statusBox.style.display = 'none';
        }
    }

    const targetRole = targetUser.role || 'user';
    const protectedTarget = isProtectedUser(targetUser.name);

    // ---- КНОПКИ ДЕЙСТВИЙ ----
    let buttonsHTML = '';
    if (isOwnProfile) {
        buttonsHTML = isGuestUser()
            ? '<button type="button" class="publish-btn action-sm" onclick="openAuthModal(\'register\')">🔐 Войти в город</button>'
            : '<button type="button" class="faction-edit-btn" onclick="toggleProfileEditor(true)">✏️ Редактировать</button>';
    } else {
        buttonsHTML += '<button type="button" class="publish-btn action-sm" onclick="openDirectMessageWith(\'' + attrStr(targetUser.name) + '\')">✉️ Написать лично</button>';

        if (hasAdminRole() && !protectedTarget) {
            const isDevUser = currentUser.role === 'dev';
            const canPunish = isDevUser ? targetRole !== 'dev' : (currentUser.role === 'admin' && targetRole === 'user');
            let items = '';

            if (isDevUser) {
                items += '<button type="button" class="god-menu-item" onclick="toggleArchitectFavorite(\'' + attrStr(targetUser.name) + '\')">' +
                    (targetUser.isArchitectFavorite ? '💔 Забрать «Любимца Архитектора»' : '✨ Выдать «Любимца Архитектора»') + '</button>';
                items += '<button type="button" class="god-menu-item" onclick="changeUserCustomNickColor(\'' + attrStr(targetUser.name) + '\')">🎨 Сменить цвет ника</button>';
                if (targetRole !== 'dev') {
                    items += '<button type="button" class="god-menu-item" onclick="openResetProfileModal(\'' + attrStr(targetUser.name) + '\')">🧹 Сбросить профиль…</button>';
                }
                items += '<div class="dropdown-divider"></div>';
            }
            if (canPunish) {
                items += '<button type="button" class="god-menu-item warn" onclick="openBanModal(\'' + attrStr(targetUser.name) + '\')">🔨 Наказание / бан</button>';
            }
            if (isDevUser && targetRole !== 'dev') {
                items += '<button type="button" class="god-menu-item danger" onclick="deleteCloudAccount(\'' + attrStr(targetUser.name) + '\')">🗑️ Удалить аккаунт навсегда</button>';
            }

            if (items) {
                buttonsHTML += '<div class="god-menu-wrap">' +
                    '<button type="button" class="faction-edit-btn action-sm god-menu-toggle" onclick="toggleGodActionsMenu(event)">⚡ Действия ▼</button>' +
                    '<div id="godActionsDropdown" class="god-actions-dropdown" onclick="event.stopPropagation()">' + items + '</div>' +
                    '</div>';
            }
        }
    }
    if (actionsBox) actionsBox.innerHTML = buttonsHTML;

    // ---- ФРАКЦИЯ ----
    if (badgesEl) {
        if (targetUser.name === 'Управа Людограда') {
            badgesEl.innerHTML = '<span class="faction-badge" style="color:#fbbf24;border-color:#fbbf24;background-color:rgba(251,191,36,.12);">🏛️ Официальное ведомство</span>';
        } else {
            const myFaction = typeof getUserFaction === 'function' ? getUserFaction(targetUser.name) : null;
            if (myFaction) {
                const color = /^#[0-9a-fA-F]{3,8}$/.test(myFaction.color || '') ? myFaction.color : '#5b7cfa';
                badgesEl.innerHTML = '<span class="faction-badge" style="color:' + color + '; border:1px solid ' + color + '; background-color:' + color + '1a;">🚩 ' + esc(myFaction.name) + '</span>';
            } else {
                badgesEl.innerHTML = '<span class="faction-badge" style="color:#888; border:1px solid #333; background:#1a1e28;">Без движения</span>';
            }
        }
    }

    if (bioEl) bioEl.textContent = targetUser.bio || '';

    // ---- УПРАВЛЕНИЕ РОЛЬЮ (DEV) ----
    if (roleManagerBox) {
        if (isDev() && !isOwnProfile && targetRole !== 'dev' && !protectedTarget) {
            roleManagerBox.style.display = 'flex';
            const safeTarget = attrStr(targetUser.name);
            roleManagerBox.innerHTML =
                '<span>👑 <strong>Управление ролью жителя:</strong></span>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                    '<button type="button" class="role-choice-btn' + (targetRole === 'user' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'user\')">👤 Юзер</button>' +
                    '<button type="button" class="role-choice-btn' + (targetRole === 'admin' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'admin\')">🛡️ Админ</button>' +
                    '<button type="button" class="role-choice-btn' + (targetRole === 'dev' ? ' active-role' : '') + '" onclick="assignUserRole(\'' + safeTarget + '\', \'dev\')">👑 Разработчик</button>' +
                '</div>';
        } else {
            roleManagerBox.style.display = 'none';
            roleManagerBox.innerHTML = '';
        }
    }

    // ---- СТАТИСТИКА ----
    const allPosts = getPostsSafe();
    let userPosts = 0;
    let userComments = 0;
    allPosts.forEach(function (p) {
        if (!p) return;
        if (p.author === targetUser.name) userPosts++;
        if (Array.isArray(p.comments)) {
            p.comments.forEach(function (c) {
                if (c && c.author === targetUser.name) userComments++;
            });
        }
    });
    if (postsCountEl) postsCountEl.textContent = userPosts;
    if (commentsCountEl) commentsCountEl.textContent = userComments;

    renderInfluenceBlock(targetUser.name);
    renderAchievementsBlock(targetUser.name);
    renderGuestbook(targetUser.name);
}

// ---------- ДЕЙСТВИЯ DEV С НИКОМ И АЧИВКОЙ ----------
function toggleGodActionsMenu(event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('godActionsDropdown');
    if (menu) menu.classList.toggle('open');
}

async function toggleArchitectFavorite(targetName) {
    if (!isDev()) return;
    const u = usersRegistry[targetName];
    if (!u || isProtectedUser(targetName)) return;

    u.isArchitectFavorite = !u.isArchitectFavorite;
    usersRegistry[targetName] = normalizeUser(u, targetName);
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    if (typeof sbClient !== 'undefined' && sbClient) {
        try {
            await sbClient.from('app_state').upsert(
                { key: 'users_registry', data: usersRegistry },
                { onConflict: 'key' }
            );
        } catch (e) {}
    }

    if (u.isArchitectFavorite && typeof addNotification === 'function') {
        addNotification(targetName, currentUser.name, 'даровал(а) вам ачивку «✨ Любимец Архитектора»!', 'profile');
    }
    toast(u.isArchitectFavorite ? '✨ Ачивка «Любимец Архитектора» выдана.' : 'Ачивка снята.', 'success');

    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    renderOnlineWidget();
}

function changeUserCustomNickColor(targetName) {
    if (!isDev()) return;
    const u = usersRegistry[targetName];
    if (!u || isProtectedUser(targetName)) return;

    document.getElementById('nickColorTargetInput').value = targetName;
    document.getElementById('nickColorTargetLabel').textContent = targetName;
    const current = /^#[0-9a-fA-F]{6}$/.test(u.customNickColor || '') ? u.customNickColor : '#38bdf8';
    document.getElementById('nickColorPicker').value = current;
    document.getElementById('nickColorModal').classList.add('open');
}

function closeNickColorModal() {
    const m = document.getElementById('nickColorModal');
    if (m) m.classList.remove('open');
}

function saveNickColor() {
    if (!isDev()) return;
    const targetName = document.getElementById('nickColorTargetInput').value;
    const u = usersRegistry[targetName];
    if (!u || isProtectedUser(targetName)) return;
    const color = document.getElementById('nickColorPicker').value;
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
        toast('Некорректный цвет.', 'error');
        return;
    }
    u.customNickColor = color;
    persistUser(targetName);
    closeNickColorModal();
    toast('Цвет ника обновлён.', 'success');
    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    renderOnlineWidget();
}

function clearNickColor() {
    if (!isDev()) return;
    const targetName = document.getElementById('nickColorTargetInput').value;
    const u = usersRegistry[targetName];
    if (!u || isProtectedUser(targetName)) return;
    u.customNickColor = '';
    persistUser(targetName);
    closeNickColorModal();
    toast('Цвет ника сброшен.', 'info');
    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    renderOnlineWidget();
}

// ---------- НАКАЗАНИЯ ----------
function applyPunishment(targetName, newStatus, reason) {
    const target = usersRegistry[targetName];
    if (!target) return;
    if (targetName === currentUser.name) return;
    if (isProtectedUser(targetName)) {
        toast('Этот аккаунт защищён от наказаний.', 'error');
        return;
    }

    const myRole = currentUser.role;
    const targetRole = target.role || 'user';

    if (newStatus === 'banned' && myRole !== 'dev') {
        toast('Только Разработчик может банить навсегда.', 'error');
        return;
    }
    if (newStatus === 'strike' && !(myRole === 'dev' || (myRole === 'admin' && targetRole === 'user'))) {
        toast('Недостаточно прав для страйка.', 'error');
        return;
    }
    if (newStatus === 'active' && myRole !== 'dev') {
        toast('Только Разработчик может снимать ограничения.', 'error');
        return;
    }
    if (newStatus === 'strike' && target.status !== 'active') {
        toast('Сначала снимите текущее ограничение.', 'warn');
        return;
    }
    if (newStatus === 'active' && target.status !== 'strike' && target.status !== 'banned') return;

    target.status = newStatus;
    if (newStatus === 'strike') {
        const cleanReason = String(reason || '').trim() || 'Нарушение правил города (без уточнения)';
        target.strikeInfo = { reason: cleanReason, issuedBy: currentUser.name, time: nowTime() };
    } else {
        delete target.strikeInfo;
    }

    if (currentUser.name === targetName) {
        currentUser.status = newStatus;
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    }

    persistUser(targetName);

    if (typeof addAdminLog === 'function') {
        if (newStatus === 'strike') {
            addAdminLog('⚠️ Выдача страйка', '#fbbf24',
                'Администратор <strong>' + esc(currentUser.name) + '</strong> выдал страйк жителю <strong>' + esc(targetName) + '</strong>. Причина: ' + esc(target.strikeInfo.reason));
        } else if (newStatus === 'banned') {
            addAdminLog('🔨 Перманентный бан', '#ef4444',
                'Разработчик <strong>' + esc(currentUser.name) + '</strong> забанил жителя <strong>' + esc(targetName) + '</strong>.');
        } else {
            addAdminLog('✅ Снятие ограничений', '#4ade80',
                'Разработчик <strong>' + esc(currentUser.name) + '</strong> разблокировал жителя <strong>' + esc(targetName) + '</strong>.');
        }
    }

    if (newStatus === 'strike') toast('Жителю «' + targetName + '» выдан страйк.', 'warn');
    else if (newStatus === 'banned') toast('Житель «' + targetName + '» забанен.', 'error');
    else toast('Ограничения с «' + targetName + '» сняты.', 'success');

    if (viewingUserName === targetName) renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderAdminPanel === 'function' && hasAdminRole()) renderAdminPanel();
    renderOnlineWidget();
}

// ---------- СБРОС ПРОФИЛЯ (DEV) ----------
function openResetProfileModal(targetName) {
    if (!isDev()) return;
    const targetObj = usersRegistry[targetName];
    if (!targetObj || isProtectedUser(targetName)) return;
    document.getElementById('resetTargetNameInput').value = targetName;
    document.getElementById('resetTargetLabel').textContent = targetName;
    document.getElementById('resetProfileModal').classList.add('open');
}

function closeResetProfileModal() {
    const m = document.getElementById('resetProfileModal');
    if (m) m.classList.remove('open');
}

function executeProfileReset(mode) {
    if (!isDev()) return;
    const oldName = document.getElementById('resetTargetNameInput').value;
    const targetObj = usersRegistry[oldName];
    if (!targetObj || isProtectedUser(oldName)) return;

    const actionsLog = [];
    let finalName = oldName;

    if (mode === 'name' || mode === 'all') {
        let newName = 'Гражданин';
        let i = 2;
        while (usersRegistry[newName] && newName !== oldName) {
            newName = 'Гражданин ' + i;
            i++;
        }
        if (newName !== oldName) {
            const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
            if (myDummies[oldName]) {
                delete myDummies[oldName];
                localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
            }
            delete usersRegistry[oldName];
            renameAuthorEverywhere(oldName, newName);
            targetObj.name = newName;
            targetObj.username = generateUniqueUsername(newName, newName);
            finalName = newName;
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

    usersRegistry[finalName] = normalizeUser(targetObj, finalName);

    if (currentUser && currentUser.name === oldName) {
        currentUser = normalizeUser(Object.assign({}, currentUser, usersRegistry[finalName]), finalName);
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    }

    persistUser(finalName);

    if ((mode === 'avatar' || mode === 'all') && typeof pushProfileImagesToCloud === 'function') {
        pushProfileImagesToCloud(usersRegistry[finalName]);
    }

    if (typeof addAdminLog === 'function') {
        addAdminLog('🧹 Сброс профиля', '#f59e0b',
            'Разработчик <strong>' + esc(currentUser.name) + '</strong> сбросил ' + actionsLog.join(', ') + ' жителя <strong>' + esc(oldName) + '</strong>.');
    }

    closeResetProfileModal();
    viewingUserName = finalName;
    renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderAdminPanel === 'function') renderAdminPanel();
    toast('Профиль жителя сброшен.', 'success');
}

// ---------- РОЛИ ----------
function assignUserRole(targetName, newRole) {
    if (!isDev()) return;
    const roleNames = { user: 'Обычный гражданин', admin: 'Член Управы (Админ)', dev: 'Разработчик' };
    if (!usersRegistry[targetName]) return;
    if (!confirm('Назначить жителю «' + targetName + '» роль «' + roleNames[newRole] + '»?')) return;

    const u = usersRegistry[targetName];
    const oldRole = u.role || 'user';
    u.role = newRole;

    if (targetName === currentUser.name) {
        currentUser.role = newRole;
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
        if (newRole === 'dev' || newRole === 'admin') localStorage.setItem('rp_master_staff', JSON.stringify(currentUser));
        else localStorage.removeItem('rp_master_staff');
    }

    persistUser(targetName);
    syncUpravaMembership(targetName, newRole);

    if (typeof addAdminLog === 'function') {
        addAdminLog('👑 Смена роли', '#a78bfa',
            'Разработчик <strong>' + esc(currentUser.name) + '</strong> сменил роль жителя <strong>' + esc(targetName) + '</strong>: ' + (roleNames[oldRole] || oldRole) + ' → <strong>' + roleNames[newRole] + '</strong>.');
    }

    updateTopAvatar();
    if (viewingUserName === targetName) renderProfile();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderAdminPanel === 'function' && hasAdminRole()) renderAdminPanel();
    if (typeof renderTestAccountsMenu === 'function') renderTestAccountsMenu();
    toast('Роль жителя обновлена.', 'success');
}

// ---------- РЕДАКТОР ПАСПОРТА ----------
function toggleProfileEditor(show) {
    const editor = document.getElementById('profileEditor');
    if (!editor) return;
    if (show) {
        if (!requireAuthForAction('🔐 Войдите, чтобы редактировать паспорт.')) return;
        document.getElementById('editNameInput').value = currentUser.name || '';
        document.getElementById('editUsernameInput').value = currentUser.username || '';
        document.getElementById('editBioInput').value = currentUser.bio || '';
        editor.classList.add('open');
        const nameInput = document.getElementById('editNameInput');
        if (nameInput) nameInput.focus();
    } else {
        editor.classList.remove('open');
    }
}

function handleImageUpload(input, type) {
    const file = input && input.files ? input.files[0] : null;
    if (!file) return;

    function applyImage(value) {
        if (type === 'avatar') currentUser.avatar = value;
        else if (type === 'banner') currentUser.banner = value;
        saveUser();
        if (typeof pushProfileImagesToCloud === 'function') pushProfileImagesToCloud(currentUser);
        renderProfile();
        toast(type === 'avatar' ? 'Аватарка обновлена.' : 'Шапка профиля обновлена.', 'success');
    }

    function fallbackBase64() {
        const maxW = type === 'avatar' ? 240 : 900;
        const maxH = type === 'avatar' ? 240 : 320;
        compressImageFile(file, maxW, maxH, 0.78).then(applyImage).catch(function (err) {
            toast('Ошибка загрузки картинки: ' + err.message, 'error');
        }).finally(function () {
            if (input) input.value = '';
        });
    }

    if (currentUser && currentUser.id && typeof uploadProfileImageToCloud === 'function') {
        uploadProfileImageToCloud(file, type)
            .then(function (res) { applyImage(res.url); })
            .catch(function (err) {
                toast('Ошибка загрузки картинки: ' + (err && err.message ? err.message : err), 'error');
            })
            .finally(function () { if (input) input.value = ''; });
    } else {
        fallbackBase64();
    }
}

function renameAuthorEverywhere(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return;

    const saveRenamedStore = function (storageKey, cloudKey, data) {
        try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch (e) {}
        if (typeof pushStateToCloud === 'function') pushStateToCloud(cloudKey, data);
    };

    // Посты
    if (typeof posts !== 'undefined' && Array.isArray(posts)) {
        let changed = false;
        posts.forEach(function (p) {
            if (!p) return;
            if (p.author === oldName) { p.author = newName; changed = true; }
            if (p.realAuthor === oldName) { p.realAuthor = newName; changed = true; }
            if (p.userReactions && p.userReactions[oldName]) {
                p.userReactions[newName] = p.userReactions[oldName];
                delete p.userReactions[oldName];
                changed = true;
            }
            if (Array.isArray(p.comments)) {
                p.comments.forEach(function (c) {
                    if (c && c.author === oldName) { c.author = newName; changed = true; }
                });
            }
            if (p.poll && Array.isArray(p.poll.options)) {
                p.poll.options.forEach(function (opt) {
                    if (opt && Array.isArray(opt.voters) && opt.voters.includes(oldName)) {
                        opt.voters = opt.voters.map(function (v) { return v === oldName ? newName : v; });
                        changed = true;
                    }
                });
            }
        });
        if (changed) localStorage.setItem('rp_posts', JSON.stringify(posts));
    }

    // Беседы
    if (typeof chats !== 'undefined' && Array.isArray(chats)) {
        let changed = false;
        chats.forEach(function (c) {
            if (!c) return;
            if (c.author === oldName) { c.author = newName; changed = true; }
            if (Array.isArray(c.members) && c.members.includes(oldName)) {
                c.members = c.members.map(function (m) { return m === oldName ? newName : m; });
                changed = true;
            }
            if (Array.isArray(c.pendingRequests) && c.pendingRequests.includes(oldName)) {
                c.pendingRequests = c.pendingRequests.map(function (m) { return m === oldName ? newName : m; });
                changed = true;
            }
            if (c.pinnedMsg && c.pinnedMsg.author === oldName) { c.pinnedMsg.author = newName; changed = true; }
            if (c.isDirect && Array.isArray(c.members)) {
                const newTitle = c.members.join(' ↔ ');
                if (c.title !== newTitle) { c.title = newTitle; changed = true; }
            }
            if (Array.isArray(c.messages)) {
                c.messages.forEach(function (m) {
                    if (!m) return;
                    if (m.author === oldName) { m.author = newName; changed = true; }
                    if (m.replyTo && m.replyTo.author === oldName) { m.replyTo.author = newName; changed = true; }
                    if (m.userReactions && m.userReactions[oldName]) {
                        m.userReactions[newName] = m.userReactions[oldName];
                        delete m.userReactions[oldName];
                        changed = true;
                    }
                });
            }
        });
        if (changed) localStorage.setItem('rp_chats', JSON.stringify(chats));
    }

    // Движения
    if (typeof factions !== 'undefined' && Array.isArray(factions)) {
        let changed = false;
        factions.forEach(function (f) {
            if (!f) return;
            if (f.leader === oldName) { f.leader = newName; changed = true; }
            if (Array.isArray(f.members) && f.members.includes(oldName)) {
                f.members = f.members.map(function (m) { return m === oldName ? newName : m; });
                changed = true;
            }
            if (Array.isArray(f.joinRequests)) {
                f.joinRequests.forEach(function (r) {
                    if (r && r.user === oldName) { r.user = newName; changed = true; }
                });
            }
            if (f.memberRoles && f.memberRoles[oldName]) {
                f.memberRoles[newName] = f.memberRoles[oldName];
                delete f.memberRoles[oldName];
                changed = true;
            }
        });
        if (changed) localStorage.setItem('rp_factions', JSON.stringify(factions));
    }

    // Предложения
    if (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) {
        let changed = false;
        suggestions.forEach(function (s) {
            if (!s) return;
            if (s.author === oldName) { s.author = newName; changed = true; }
            if (s.stars && s.stars[oldName]) {
                s.stars[newName] = s.stars[oldName];
                delete s.stars[oldName];
                changed = true;
            }
        });
        if (changed) localStorage.setItem('rp_suggestions', JSON.stringify(suggestions));
    }

    // Гостевая книга
    if (typeof guestbookEntries !== 'undefined' && Array.isArray(guestbookEntries)) {
        let changed = false;
        guestbookEntries.forEach(function (e) {
            if (!e) return;
            if (e.owner === oldName) { e.owner = newName; changed = true; }
            if (e.author === oldName) { e.author = newName; changed = true; }
        });
        if (changed) saveRenamedStore('rp_guestbook', 'guestbook', guestbookEntries);
    }

    // Жалобы
    if (typeof reports !== 'undefined' && Array.isArray(reports)) {
        let changed = false;
        reports.forEach(function (r) {
            if (!r) return;
            if (r.reporter === oldName) { r.reporter = newName; changed = true; }
            if (r.postAuthor === oldName) { r.postAuthor = newName; changed = true; }
        });
        if (changed) saveRenamedStore('rp_reports', 'reports', reports);
    }

    // Уведомления
    if (typeof notifications !== 'undefined' && Array.isArray(notifications)) {
        let changed = false;
        notifications.forEach(function (n) {
            if (!n) return;
            if (n.targetUser === oldName) { n.targetUser = newName; changed = true; }
            if (n.actor === oldName) { n.actor = newName; changed = true; }
        });
        if (changed) saveRenamedStore('rp_notifications', 'notifications', notifications);
    }

    // Экономика
    if (typeof economyState !== 'undefined' && economyState) {
        let changed = false;
        if (economyState.balances && economyState.balances[oldName] !== undefined) {
            economyState.balances[newName] = economyState.balances[oldName];
            delete economyState.balances[oldName];
            changed = true;
        }
        if (economyState.daily && economyState.daily[oldName] !== undefined) {
            economyState.daily[newName] = economyState.daily[oldName];
            delete economyState.daily[oldName];
            changed = true;
        }
        if (Array.isArray(economyState.tx)) {
            economyState.tx.forEach(function (t) {
                if (!t) return;
                if (t.from === oldName) { t.from = newName; changed = true; }
                if (t.to === oldName) { t.to = newName; changed = true; }
            });
        }
        if (changed) saveRenamedStore('rp_economy', 'economy', economyState);
    }

    // Магазин
    if (typeof shopState !== 'undefined' && shopState) {
        let changed = false;
        ['titles', 'frames', 'newspaperThemes'].forEach(function (field) {
            if (shopState[field] && shopState[field][oldName] !== undefined) {
                shopState[field][newName] = shopState[field][oldName];
                delete shopState[field][oldName];
                changed = true;
            }
        });
        if (changed) saveRenamedStore('rp_shop', 'shop', shopState);
    }

    // Карма
    if (typeof karmaVotesState !== 'undefined' && karmaVotesState) {
        let changed = false;
        if (karmaVotesState[oldName]) {
            karmaVotesState[newName] = karmaVotesState[oldName];
            delete karmaVotesState[oldName];
            changed = true;
        }
        Object.keys(karmaVotesState).forEach(function (targetKey) {
            const map = karmaVotesState[targetKey];
            if (map && typeof map === 'object' && map[oldName] !== undefined) {
                map[newName] = map[oldName];
                delete map[oldName];
                changed = true;
            }
        });
        if (changed) saveRenamedStore('rp_karma', 'karma', karmaVotesState);
    }

    // Чёрный рынок
    if (typeof blackMarketState !== 'undefined' && blackMarketState) {
        let changed = false;
        ['keys', 'wiretapCooldowns'].forEach(function (field) {
            if (blackMarketState[field] && blackMarketState[field][oldName] !== undefined) {
                blackMarketState[field][newName] = blackMarketState[field][oldName];
                delete blackMarketState[field][oldName];
                changed = true;
            }
        });
        if (changed) saveRenamedStore('rp_black_market', 'black_market', blackMarketState);
    }

    // Суд
    if (typeof courtState !== 'undefined' && courtState) {
        let changed = false;
        if (courtState.judgeName === oldName) { courtState.judgeName = newName; changed = true; }
        if (Array.isArray(courtState.claims)) {
            courtState.claims.forEach(function (cl) {
                if (!cl) return;
                if (cl.plaintiff === oldName) { cl.plaintiff = newName; changed = true; }
                if (cl.accused === oldName) { cl.accused = newName; changed = true; }
            });
        }
        if (Array.isArray(courtState.cases)) {
            courtState.cases.forEach(function (c) {
                if (!c) return;
                ['judge', 'victim', 'accused', 'prosecutor', 'defender'].forEach(function (field) {
                    if (c[field] === oldName) { c[field] = newName; changed = true; }
                });
                if (Array.isArray(c.messages)) {
                    c.messages.forEach(function (m) {
                        if (m && m.author === oldName) { m.author = newName; changed = true; }
                    });
                }
            });
        }
        if (changed) saveRenamedStore('rp_court', 'court', courtState);
    }

    // Контракты
    if (typeof contractsList !== 'undefined' && Array.isArray(contractsList)) {
        let changed = false;
        contractsList.forEach(function (c) {
            if (!c) return;
            if (c.client === oldName) { c.client = newName; changed = true; }
            if (c.worker === oldName) { c.worker = newName; changed = true; }
        });
        if (changed) saveRenamedStore('rp_contracts', 'contracts', contractsList);
    }

    // Штабы движений
    if (typeof factionHqState !== 'undefined' && factionHqState) {
        let changed = false;
        Object.keys(factionHqState).forEach(function (fid) {
            const bucket = factionHqState[fid];
            if (bucket && Array.isArray(bucket.messages)) {
                bucket.messages.forEach(function (m) {
                    if (m && m.author === oldName) { m.author = newName; changed = true; }
                });
            }
        });
        if (changed) saveRenamedStore('rp_faction_hq', 'faction_hq', factionHqState);
    }

    // Трудовая книжка
    if (typeof userWorkbooksState !== 'undefined' && userWorkbooksState) {
        let changed = false;
        if (Array.isArray(userWorkbooksState[oldName])) {
            userWorkbooksState[newName] = userWorkbooksState[oldName].concat(userWorkbooksState[newName] || []);
            delete userWorkbooksState[oldName];
            changed = true;
        }
        if (changed) saveRenamedStore('rp_workbooks', 'workbooks', userWorkbooksState);
    }

    // Квесты
    if (typeof allDailyQuestsState !== 'undefined' && allDailyQuestsState) {
        let changed = false;
        if (allDailyQuestsState[oldName]) {
            allDailyQuestsState[newName] = allDailyQuestsState[oldName];
            delete allDailyQuestsState[oldName];
            changed = true;
        }
        if (changed) saveRenamedStore('rp_quests', 'quests', allDailyQuestsState);
    }
    const oldLegacyQuest = safeParse(localStorage.getItem('rp_daily_quests_' + oldName));
    if (oldLegacyQuest) {
        try {
            localStorage.setItem('rp_daily_quests_' + newName, JSON.stringify(oldLegacyQuest));
            localStorage.removeItem('rp_daily_quests_' + oldName);
        } catch (e) {}
    }
}

function saveProfileChanges() {
    if (!requireAuthForAction('🔐 Войдите, чтобы редактировать паспорт.')) return;
    const newName = document.getElementById('editNameInput').value.trim();
    const rawUsername = document.getElementById('editUsernameInput').value.trim().replace(/^@+/, '');
    const newBio = document.getElementById('editBioInput').value.trim();

    if (!newName) {
        toast('Никнейм не может быть пустым.', 'error');
        return;
    }
    if (newName.length > 30) {
        toast('Слишком длинный никнейм (максимум 30).', 'error');
        return;
    }
    if (isProtectedName(newName)) {
        toast('Это имя зарезервировано городом.', 'error');
        return;
    }

    const oldName = currentUser.name;

    if (newName !== oldName && usersRegistry[newName]) {
        toast('Житель с таким именем уже существует в городе.', 'error');
        return;
    }
    if (newName !== oldName && Object.values(usersRegistry).some(function (u) {
        return u && String(u.name).toLowerCase() === newName.toLowerCase() && u.name !== oldName;
    })) {
        toast('Имя занято (регистр не важен). Выбери другое.', 'error');
        return;
    }

    const base = rawUsername || newName;
    const uniqueUsername = generateUniqueUsername(base, oldName);

    if (oldName !== newName) {
        delete usersRegistry[oldName];
        const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
        if (myDummies[oldName]) {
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
    if (typeof renderAdminPanel === 'function' && hasAdminRole()) renderAdminPanel();
    toast('Паспорт сохранён.', 'success');
}

function saveUser() {
    if (!currentUser || !currentUser.name) return;
    const merged = normalizeUser(Object.assign({}, usersRegistry[currentUser.name] || {}, currentUser), currentUser.name);
    usersRegistry[merged.name] = merged;
    currentUser = Object.assign({}, merged);

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));

    if (currentUser.role === 'dev' || currentUser.role === 'admin') {
        localStorage.setItem('rp_master_staff', JSON.stringify(currentUser));
    }

    if (currentUser.id) {
        if (typeof pushProfileToCloud === 'function') pushProfileToCloud(currentUser);
    } else {
        const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
        myDummies[currentUser.name] = currentUser;
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }

    syncUpravaMembership(currentUser.name, currentUser.role);

    updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    renderOnlineWidget();
    const profilePage = document.getElementById('profile');
    if (profilePage && profilePage.classList.contains('active')) renderProfile();
}

// ---------- АВТОЗАПОЛНЕНИЕ БРАУЗЕРА ----------
function markAutofill(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.closest && el.closest('#authScreen')) return;

    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
    if (tag === 'INPUT') {
        const t = (el.getAttribute('type') || 'text').toLowerCase();
        if (t !== 'text' && t !== 'search' && t !== 'password' && t !== 'email' && t !== 'tel' && t !== 'url') return;
    }

    // one-time-code: Chrome/Edge/Яндекс не считают поле логином и не предлагают пароли
    el.setAttribute('autocomplete', 'one-time-code');
    el.setAttribute('data-lpignore', 'true');
    el.setAttribute('data-1p-ignore', 'true');
    el.setAttribute('data-bwignore', 'true');
    el.setAttribute('data-form-type', 'other');
}

function disableBrowserAutofill() {
    document.querySelectorAll('input, textarea').forEach(markAutofill);
}

disableBrowserAutofill();

const autofillObserver = new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
            if (node.nodeType !== 1) return;
            if (node.matches && node.matches('input, textarea')) markAutofill(node);
            if (node.querySelectorAll) node.querySelectorAll('input, textarea').forEach(markAutofill);
        });
    });
});
autofillObserver.observe(document.body, { childList: true, subtree: true });

// ---------- СТАРТ ----------
if (currentUser && currentUser.name && currentUser.name !== 'Гость') {
    syncCurrentUserToRegistry();
}

updateTopAvatar();
renderOnlineWidget();

// Периодически освежаем онлайн-виджет и статусы в открытом паспорте
setInterval(function () {
    if (document.hidden) return;
    renderOnlineWidget();
}, 30000);
// --- МОДУЛЬ ПОЛИТИКИ И ПРАВИЛ ГОРОДА ---
const DEFAULT_CITY_POLICY = 
`1. Общие положения
Людоград — закрытый развлекательный ролевой проект. Регистрируясь и находясь на территории города, вы принимаете настоящие правила.

2. Запрещённый контент
На Площади, в беседах, паспортах и движениях строго запрещено публиковать материалы, нарушающие законодательство РФ (экстремизм, запрещённые вещества, призывы к насилию, спам, шок-контент и чужие личные данные).

3. Конфиденциальность
Проект собирает минимально необходимые данные для работы игрового профиля (email для входа, выбранный никнейм, аватар и игровую активность). Данные не передаются третьим лицам.

4. Права Управы и Архитектора
Администрация оставляет за собой право удалять любые публикации, ограничивать доступ (выдавать страйки/баны) и редактировать элементы города без объяснения причин.`;

let cityPolicyText = localStorage.getItem('rp_city_policy') || DEFAULT_CITY_POLICY;

function openPolicyModal() {
    const modal = document.getElementById('cityPolicyModal');
    const readBox = document.getElementById('policyReadContainer');
    const editBtn = document.getElementById('editPolicyDevBtn');
    if (!modal || !readBox) return;

    readBox.textContent = cityPolicyText;
    togglePolicyEditMode(false);

    // Показываем кнопку редактирования только Разработчику
    const isDev = typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'dev';
    if (editBtn) editBtn.style.display = isDev ? 'inline-block' : 'none';

    modal.style.display = 'flex';
    modal.classList.add('open');
}

function closePolicyModal() {
    const modal = document.getElementById('cityPolicyModal');
    if (!modal) return;
    modal.style.display = 'none';
    modal.classList.remove('open');
}

function togglePolicyEditMode(forceEdit) {
    const readBox = document.getElementById('policyReadContainer');
    const editBox = document.getElementById('policyEditContainer');
    const textarea = document.getElementById('policyEditTextarea');
    const editBtn = document.getElementById('editPolicyDevBtn');
    if (!readBox || !editBox) return;

    const isEditing = typeof forceEdit === 'boolean' ? forceEdit : (editBox.style.display === 'none');
    
    if (isEditing && textarea) {
        textarea.value = cityPolicyText;
        readBox.style.display = 'none';
        editBox.style.display = 'flex';
        if (editBtn) editBtn.style.display = 'none';
    } else {
        readBox.style.display = 'block';
        editBox.style.display = 'none';
        const isDev = typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'dev';
        if (editBtn) editBtn.style.display = isDev ? 'inline-block' : 'none';
    }
}

function saveCityPolicy() {
    const canEdit = (typeof isDev === 'function')
        ? isDev()
        : Boolean(currentUser && currentUser.role === 'dev');
    if (!canEdit) {
        toast('Редактировать политику может только Разработчик.', 'error');
        return;
    }

    const textarea = document.getElementById('policyEditTextarea');
    if (!textarea) return;

    cityPolicyText = textarea.value.trim() || DEFAULT_CITY_POLICY;
    localStorage.setItem('rp_city_policy', cityPolicyText);

    if (typeof sbClient !== 'undefined' && sbClient) {
        sbClient.from('app_state').upsert({ key: 'city_policy', data: cityPolicyText }, { onConflict: 'key' }).then();
    }

    const readBox = document.getElementById('policyReadContainer');
    if (readBox) readBox.textContent = cityPolicyText;
    togglePolicyEditMode(false);
}

// Автоматически вставляем гиперссылку «Политика» строго под подписью в подвале левой панели
function injectPolicyLinkToSidebar() {
    if (document.getElementById('sidebarPolicyLink')) return;
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar) return;

    const walker = document.createTreeWalker(sidebar, NodeFilter.SHOW_TEXT, null, false);
    let targetNode = null;
    while (walker.nextNode()) {
        if (walker.currentNode.nodeValue.includes('площадь абсолютного безумия')) {
            targetNode = walker.currentNode.parentElement;
            break;
        }
    }

    if (targetNode) {
        const link = document.createElement('div');
        link.id = 'sidebarPolicyLink';
        link.style.marginTop = '6px';
        link.innerHTML = '<a href="#" onclick="event.preventDefault(); openPolicyModal();" style="color: #6b7280; text-decoration: none; font-size: 11px; transition: color 0.15s;" onmouseover="this.style.color=\'#d1d5db\'; this.style.textDecoration=\'underline\';" onmouseout="this.style.color=\'#6b7280\'; this.style.textDecoration=\'none\';">Политика</a>';
        
        // Вставляем внутрь самого контейнера подписи, в самый его низ
        targetNode.appendChild(link);
    }
}

// Подгружаем актуальный текст из Supabase при запуске (если есть)
setTimeout(async () => {
    injectPolicyLinkToSidebar();
    if (typeof sbClient !== 'undefined' && sbClient) {
        const { data } = await sbClient.from('app_state').select('data').eq('key', 'city_policy').maybeSingle();
        if (data && typeof data.data === 'string' && data.data.trim()) {
            cityPolicyText = data.data;
            localStorage.setItem('rp_city_policy', cityPolicyText);
        }
    }
}, 800);
// --- СИСТЕМА КАРМЫ (УВАЖЕНИЕ / ПОЗОР В ПАСПОРТЕ) ---
let karmaVotesState = safeParse(localStorage.getItem('rp_karma')) || {};
// Структура: { targetUserName: { voterName: 1 | -1 } }
if (!karmaVotesState || typeof karmaVotesState !== 'object' || Array.isArray(karmaVotesState)) {
    karmaVotesState = {};
}

function saveKarmaState() {
    localStorage.setItem('rp_karma', JSON.stringify(karmaVotesState));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('karma', karmaVotesState);
    }
    const pp = document.getElementById('profile');
    if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') {
        renderProfile();
    }
}

function getUserKarmaScore(userName) {
    const map = karmaVotesState[userName];
    if (!map || typeof map !== 'object') return 0;
    let sum = 0;
    Object.values(map).forEach(function (v) {
        if (v === 1 || v === -1) sum += v;
    });
    return sum;
}

function getMyVoteForUser(targetName) {
    if (isGuestUser() || !currentUser || !currentUser.name) return 0;
    const map = karmaVotesState[targetName];
    if (!map || typeof map !== 'object') return 0;
    return map[currentUser.name] || 0;
}

function getKarmaBadgeInfo(score) {
    if (score >= 50) return { label: '🕊️ Живая легенда площади', cls: 'karma-pos-4' };
    if (score >= 25) return { label: '👑 Народный кумир', cls: 'karma-pos-3' };
    if (score >= 10) return { label: '⭐ Столп Людограда', cls: 'karma-pos-2' };
    if (score >= 5)  return { label: '🤝 Уважаемый горожанин', cls: 'karma-pos-1' };

    if (score <= -50) return { label: '☣️ Главный изгой Людограда', cls: 'karma-neg-4' };
    if (score <= -25) return { label: '🤡 Позор площади', cls: 'karma-neg-3' };
    if (score <= -10) return { label: '🍅 Городской душнила', cls: 'karma-neg-2' };
    if (score <= -5)  return { label: '😒 Сомнительный тип', cls: 'karma-neg-1' };

    return null;
}

function voteUserKarma(targetName, dir) {
    if (!requireAuthForAction('🔐 Войдите, чтобы оценивать репутацию граждан.')) return;
    if (!targetName || targetName === currentUser.name || targetName === 'Управа Людограда' || targetName === 'Гость') return;
    if (dir !== 1 && dir !== -1) return;

    if (!karmaVotesState[targetName] || typeof karmaVotesState[targetName] !== 'object') {
        karmaVotesState[targetName] = {};
    }

    const prev = karmaVotesState[targetName][currentUser.name] || 0;
    if (prev === dir) {
        delete karmaVotesState[targetName][currentUser.name];
        toast('Оценка репутации снята.', 'info');
    } else {
        karmaVotesState[targetName][currentUser.name] = dir;
        toast(dir === 1 ? '👍 Вы выразили уважение жителю ' + targetName : '👎 Вы выразили позор жителю ' + targetName, dir === 1 ? 'success' : 'warn');
        if (typeof addNotification === 'function') {
            addNotification(
                targetName,
                currentUser.name,
                dir === 1 ? 'повысил(а) вашу карму (👍 Уважение)!' : 'понизил(а) вашу карму (👎 Позор)!',
                'profile'
            );
        }
    }

    saveKarmaState();
}

// Встраиваем компактную карму в метаданные и убираем лишние кнопки из шапки в меню «•••»
if (typeof renderProfile === 'function') {
    const origRenderProfileKarma = renderProfile;
    renderProfile = function () {
        origRenderProfileKarma();

        const targetName = viewingUserName || currentUser.name;
        if (targetName === 'Управа Людограда' || targetName === 'Гость') return;

        const score = getUserKarmaScore(targetName);
        const badgeInfo = getKarmaBadgeInfo(score);
        const isOtherUser = targetName !== currentUser.name && !isGuestUser();

        // 1. Счётчик кармы и мини-кнопки в метаданных
        const metaEl = document.getElementById('passportMeta');
        if (metaEl && !metaEl.querySelector('.passport-karma-inline')) {
            const color = score > 0 ? '#4ade80' : (score < 0 ? '#f87171' : 'var(--dim)');
            const sign = score > 0 ? '+' : '';
            const myVote = getMyVoteForUser(targetName);

            const voteBtnsHTML = isOtherUser
                ? ' <button type="button" class="karma-inline-btn up' + (myVote === 1 ? ' active' : '') + '" onclick="voteUserKarma(\'' + attrStr(targetName) + '\', 1)" title="Уважение (+1)">👍</button>' +
                  '<button type="button" class="karma-inline-btn down' + (myVote === -1 ? ' active' : '') + '" onclick="voteUserKarma(\'' + attrStr(targetName) + '\', -1)" title="Позор (-1)">👎</button>'
                : '';

            metaEl.innerHTML += ' • <span class="passport-karma-inline" style="color:' + color + ';font-weight:700;">Карма: ' + sign + score + voteBtnsHTML + '</span>';
        }

        // 2. Бейдж кармы — вешаем в passportBadges (там он реально есть в HTML)
        const badgesEl = document.getElementById('passportBadges');
        const oldBadge = document.getElementById('passportKarmaTierBadge');
        if (oldBadge) oldBadge.remove();

        if (badgeInfo && badgesEl) {
            const badgeEl = document.createElement('span');
            badgeEl.id = 'passportKarmaTierBadge';
            badgeEl.className = 'karma-tier-badge ' + badgeInfo.cls;
            badgeEl.textContent = badgeInfo.label;
            badgesEl.appendChild(badgeEl);
        }

        // 3. Кнопки действий: «Написать лично» + меню «•••»
        const actionsBox = document.getElementById('passportActionButtons');
        if (actionsBox && isOtherUser) {
            const godDropdown = document.getElementById('godActionsDropdown');
            const safeName = attrStr(targetName);

            let extraItemsHTML = '<button type="button" class="god-menu-item" onclick="document.getElementById(\'passportMoreDropdown\').classList.remove(\'open\'); openTransferModal(\'' + safeName + '\')">💸 Перевести гроши</button>';

            if (godDropdown && godDropdown.innerHTML.trim()) {
                extraItemsHTML += '<div class="dropdown-divider"></div>' + godDropdown.innerHTML;
            }

            actionsBox.innerHTML =
                '<button type="button" class="publish-btn action-sm" onclick="openDirectMessageWith(\'' + safeName + '\')">✉️ Написать лично</button>' +
                '<div style="position:relative;display:inline-block;">' +
                    '<button type="button" class="faction-edit-btn action-sm" style="padding:7px 11px;font-weight:800;" onclick="event.stopPropagation(); document.getElementById(\'passportMoreDropdown\').classList.toggle(\'open\');" title="Дополнительные действия">•••</button>' +
                    '<div id="passportMoreDropdown" class="god-actions-dropdown" onclick="event.stopPropagation()">' +
                        extraItemsHTML +
                    '</div>' +
                '</div>';
        }
    };
}

document.addEventListener('click', function () {
    const m = document.getElementById('passportMoreDropdown');
    if (m) m.classList.remove('open');
});
// --- ТРУДОВАЯ КНИЖКА В ПАСПОРТЕ ---
let userWorkbooksState = safeParse(localStorage.getItem('rp_workbooks')) || {};
if (!userWorkbooksState || typeof userWorkbooksState !== 'object' || Array.isArray(userWorkbooksState)) {
    userWorkbooksState = {};
}

function saveWorkbooksState() {
    localStorage.setItem('rp_workbooks', JSON.stringify(userWorkbooksState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('workbooks', userWorkbooksState);
}

function addWorkbookEntry(userName, text, icon, color) {
    if (!userName || userName === 'Гость' || userName === 'Управа Людограда') return;
    if (!Array.isArray(userWorkbooksState[userName])) userWorkbooksState[userName] = [];
    const dateStr = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }) + ' г.';
    const timeStr = nowTime();
    const last = userWorkbooksState[userName][0];
    if (last && last.text === text && last.date === dateStr && last.time === timeStr) return;
    userWorkbooksState[userName].unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        icon: icon || '📌',
        color: color || '#5b7cfa',
        text: text,
        date: dateStr,
        time: timeStr
    });
    if (userWorkbooksState[userName].length > 80) userWorkbooksState[userName].length = 80;
    saveWorkbooksState();
}

function getUserWorkbookList(userName) {
    const list = Array.isArray(userWorkbooksState[userName]) ? userWorkbooksState[userName].slice() : [];
    const uObj = usersRegistry[userName] || {};
    list.push({
        id: 0,
        icon: '🪪',
        color: '#38bdf8',
        text: 'Выдан паспорт гражданина Людограда',
        date: uObj.joinedDate || 'С основания города',
        time: ''
    });
    return list;
}

if (typeof saveProfileChanges === 'function') {
    const origSaveProfileWorkbook = saveProfileChanges;
    saveProfileChanges = function () {
        const oldName = currentUser ? currentUser.name : '';
        origSaveProfileWorkbook();
        const newName = currentUser ? currentUser.name : '';
        if (oldName && newName && oldName !== newName) {
            if (Array.isArray(userWorkbooksState[oldName])) {
                userWorkbooksState[newName] = userWorkbooksState[oldName].concat(userWorkbooksState[newName] || []);
                delete userWorkbooksState[oldName];
            }
            addWorkbookEntry(newName, 'Сменил(а) имя гражданина: «' + oldName + '» → «' + newName + '»', '✍️', '#a855f7');
        }
    };
}

let isWorkbookTabOpen = false;

function togglePassportWorkbookView(openState) {
    isWorkbookTabOpen = Boolean(openState);
    const wbTabBtn = document.getElementById('passportWorkbookTabBtn');
    const mainTabBtn = document.getElementById('passportMainTabBtn');
    const wbContainer = document.getElementById('passportWorkbookContainer');
    const tabsBar = document.getElementById('passportWorkbookTabsBar');
    if (!tabsBar || !wbContainer) return;

    if (wbTabBtn) wbTabBtn.classList.toggle('active', isWorkbookTabOpen);
    if (mainTabBtn) mainTabBtn.classList.toggle('active', !isWorkbookTabOpen);

    let sibling = tabsBar.nextElementSibling;
    while (sibling) {
        if (sibling.id !== 'passportWorkbookContainer') {
            sibling.style.display = isWorkbookTabOpen ? 'none' : '';
        }
        sibling = sibling.nextElementSibling;
    }

    if (isWorkbookTabOpen) {
        wbContainer.style.display = 'flex';
        const targetName = viewingUserName || currentUser.name;
        const entries = getUserWorkbookList(targetName);
        wbContainer.innerHTML =
            '<div class="workbook-header-note">📜 Послужной список гражданина <strong>' + esc(targetName) + '</strong></div>' +
            entries.map(function (item) {
                return '<div class="workbook-entry-row">' +
                    '<div class="workbook-icon-box" style="border-color:' + esc(item.color) + '66; background:' + esc(item.color) + '1a; color:' + esc(item.color) + ';">' + esc(item.icon) + '</div>' +
                    '<div class="workbook-entry-body">' +
                        '<div class="workbook-entry-text">' + esc(item.text) + '</div>' +
                        '<div class="workbook-entry-date">' + esc(item.date) + (item.time ? ' • ' + esc(item.time) : '') + '</div>' +
                    '</div>' +
                '</div>';
            }).join('');
    } else {
        wbContainer.style.display = 'none';
    }
}

if (typeof renderProfile === 'function') {
    const origRenderProfileWorkbook = renderProfile;
    renderProfile = function () {
        isWorkbookTabOpen = false;
        origRenderProfileWorkbook();

        const targetName = viewingUserName || currentUser.name;
        const profilePage = document.getElementById('profile');
        if (!profilePage || targetName === 'Управа Людограда' || targetName === 'Гость') return;

        const passportCard = profilePage.querySelector('.passport-card') || profilePage.firstElementChild;
        if (!passportCard || !passportCard.parentNode) return;

        let tabsBar = document.getElementById('passportWorkbookTabsBar');
        if (!tabsBar) {
            tabsBar = document.createElement('div');
            tabsBar.id = 'passportWorkbookTabsBar';
            tabsBar.className = 'sug-filter-group';
            tabsBar.style.margin = '14px 0';
            tabsBar.innerHTML =
                '<button type="button" id="passportMainTabBtn" class="sug-filter-btn active" onclick="togglePassportWorkbookView(false)">📰 Стена и гостевая</button>' +
                '<button type="button" id="passportWorkbookTabBtn" class="sug-filter-btn" onclick="togglePassportWorkbookView(true)"></button>';
            passportCard.parentNode.insertBefore(tabsBar, passportCard.nextSibling);
        }

        const count = getUserWorkbookList(targetName).length;
        const mainBtn = document.getElementById('passportMainTabBtn');
        const wbBtn = document.getElementById('passportWorkbookTabBtn');
        if (mainBtn) mainBtn.classList.add('active');
        if (wbBtn) {
            wbBtn.classList.remove('active');
            wbBtn.textContent = '📓 Трудовая книжка (' + count + ')';
        }

        let wbContainer = document.getElementById('passportWorkbookContainer');
        if (!wbContainer) {
            wbContainer = document.createElement('div');
            wbContainer.id = 'passportWorkbookContainer';
            wbContainer.className = 'workbook-list-wrap';
            wbContainer.style.display = 'none';
            tabsBar.parentNode.insertBefore(wbContainer, tabsBar.nextSibling);
        } else {
            wbContainer.style.display = 'none';
        }
    };
}
