/* =========================================================
   ЛЮДОГРАД · ОБЛАКО (SUPABASE): АВТОРИЗАЦИЯ И СИНХРОНИЗАЦИЯ
   ========================================================= */

const SUPABASE_URL = 'https://anunjqlblynsfphznygg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_TLiIBHtxf24AhHo1-m2y-A_jXdaKlT1';

let sbClient = null;
let isCloudReady = false;
let authMode = 'login';
let currentAuthUserId = null;
let isApplyingRemote = false;
let isPublicGuestView = false;

const lastPushedJson = {};

const CLOUD_STATE_KEYS = {
    rp_posts: 'posts',
    rp_chats: 'chats',
    rp_factions: 'factions',
    rp_suggestions: 'suggestions',
    rp_reports: 'reports',
    rp_admin_logs: 'logs',
    rp_guestbook: 'guestbook',
    rp_my_dummies: 'dummies'
};

try {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
        sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
} catch (e) {
    console.error('Supabase init failed:', e);
}

// ---------- ЛОКАЛЬНЫЕ ХЕЛПЕРЫ ЗАПИСИ ----------
function writeLocalState(key, value) {
    const prev = isApplyingRemote;
    isApplyingRemote = true;
    try {
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    } finally {
        isApplyingRemote = prev;
    }
}

function mergeDummiesFromCloud(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const prev = isApplyingRemote;
    isApplyingRemote = true;
    let changed = false;
    try {
        Object.keys(data).forEach(function (name) {
            const d = data[name];
            if (!d || typeof d !== 'object' || !d.name) return;
            const existing = usersRegistry[d.name];
            if (existing && existing.id) return; // не перетираем реальный аккаунт
            const merged = normalizeUser(Object.assign({}, existing || {}, d), d.name);
            if (JSON.stringify(merged) !== JSON.stringify(existing || {})) {
                usersRegistry[d.name] = merged;
                changed = true;
            }
        });
        if (changed) {
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        }
    } finally {
        isApplyingRemote = prev;
    }
}

// ---------- ПРИМЕНЕНИЕ ДАННЫХ ИЗ ОБЛАКА ----------
function applyCloudStateRow(key, data) {
    if (key === 'dummies') {
        mergeDummiesFromCloud(data);
        return;
    }
    if (!Array.isArray(data)) return;

    const prev = isApplyingRemote;
    isApplyingRemote = true;
    try {
        if (key === 'posts') {
            if (typeof posts === 'undefined') return;
            if (JSON.stringify(posts) === JSON.stringify(data)) return;
            if (typeof checkNewActivityForNotifications === 'function') {
                try { checkNewActivityForNotifications(data); } catch (e) {}
            }
            posts.splice(0, posts.length, ...data);
            localStorage.setItem('rp_posts', JSON.stringify(posts));
            if (typeof renderPosts === 'function') renderPosts();
        } else if (key === 'chats') {
            if (typeof chats === 'undefined') return;
            if (JSON.stringify(chats) === JSON.stringify(data)) return;
            chats.splice(0, chats.length, ...data);
            localStorage.setItem('rp_chats', JSON.stringify(chats));
            if (typeof renderChats === 'function') renderChats();
        } else if (key === 'factions') {
            if (typeof factions === 'undefined') return;
            if (JSON.stringify(factions) === JSON.stringify(data)) return;
            factions.splice(0, factions.length, ...data);
            localStorage.setItem('rp_factions', JSON.stringify(factions));
            if (typeof renderFactions === 'function') renderFactions();
            if (typeof renderPosts === 'function') renderPosts();
            const pp = document.getElementById('profile');
            if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
        } else if (key === 'suggestions') {
            if (typeof suggestions === 'undefined') return;
            if (JSON.stringify(suggestions) === JSON.stringify(data)) return;
            suggestions.splice(0, suggestions.length, ...data);
            localStorage.setItem('rp_suggestions', JSON.stringify(suggestions));
            if (typeof renderSuggestions === 'function') renderSuggestions();
            if (typeof hasAdminRole === 'function' && hasAdminRole() && typeof renderAdminSuggestionsTab === 'function') {
                renderAdminSuggestionsTab();
            }
        } else if (key === 'reports') {
            if (typeof reports === 'undefined') return;
            if (JSON.stringify(reports) === JSON.stringify(data)) return;
            reports.splice(0, reports.length, ...data);
            localStorage.setItem('rp_reports', JSON.stringify(reports));
            if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();
            if (typeof hasAdminRole === 'function' && hasAdminRole() && typeof renderAdminPanel === 'function') renderAdminPanel();
        } else if (key === 'logs') {
            if (typeof adminLogs === 'undefined') return;
            if (JSON.stringify(adminLogs) === JSON.stringify(data)) return;
            adminLogs.splice(0, adminLogs.length, ...data);
            localStorage.setItem('rp_admin_logs', JSON.stringify(adminLogs));
            if (typeof hasAdminRole === 'function' && hasAdminRole() && typeof renderAdminPanel === 'function') renderAdminPanel();
        } else if (key === 'guestbook') {
            if (typeof guestbookEntries === 'undefined') return;
            if (JSON.stringify(guestbookEntries) === JSON.stringify(data)) return;
            guestbookEntries.splice(0, guestbookEntries.length, ...data);
            localStorage.setItem('rp_guestbook', JSON.stringify(guestbookEntries));
            const pp = document.getElementById('profile');
            if (pp && pp.classList.contains('active') && typeof renderGuestbook === 'function') {
                renderGuestbook(typeof viewingUserName !== 'undefined' ? viewingUserName : currentUser.name);
            }
        }
    } finally {
        isApplyingRemote = prev;
    }
}

// ---------- ОТПРАВКА В ОБЛАКО ----------
async function pushStateToCloud(key, data) {
    if (!currentAuthUserId || !sbClient) return;
    let json = '';
    try { json = JSON.stringify(data); } catch (e) { return; }
    if (!json) return;
    if (lastPushedJson[key] === json) return;
    lastPushedJson[key] = json;

    try {
        const { error } = await sbClient.from('app_state').upsert({ key: key, data: data }, { onConflict: 'key' });
        if (error) {
            delete lastPushedJson[key];
            console.error('Ошибка сохранения в облако (' + key + '):', error.message);
        }
    } catch (e) {
        delete lastPushedJson[key];
        console.error(e);
    }
}

async function pushProfileToCloud(userObj) {
    if (!userObj || !userObj.id || !sbClient) return;
    try {
        await sbClient.from('profiles').update({
            name: userObj.name,
            username: userObj.username,
            bio: userObj.bio || '',
            avatar: userObj.avatar || '',
            banner: userObj.banner || '',
            role: userObj.role || 'user',
            status: userObj.status || 'active',
            strike_info: userObj.strikeInfo || null,
            has_posted: Boolean(userObj.hasPosted),
            last_seen: new Date().toISOString()
        }).eq('id', userObj.id);
    } catch (e) { console.error('pushProfileToCloud:', e); }

    try {
        await sbClient.from('profiles').update({
            is_architect_favorite: Boolean(userObj.isArchitectFavorite),
            custom_nick_color: userObj.customNickColor || ''
        }).eq('id', userObj.id);
    } catch (e) {}
}

// Автоматическая отправка в облако при сохранении любых городских данных
(function installLocalStorageBridge() {
    try {
        const nativeSetItem = localStorage.setItem.bind(localStorage);

        localStorage.setItem = function (key, value) {
            nativeSetItem(key, value);
            if (isApplyingRemote || !currentAuthUserId || !sbClient) return;
            const cloudKey = CLOUD_STATE_KEYS[key];
            if (!cloudKey) return;
            try {
                pushStateToCloud(cloudKey, JSON.parse(value));
            } catch (e) {}
        };
    } catch (e) {
        console.error('localStorage bridge error:', e);
    }
})();

// ---------- АВТОРИЗАЦИЯ ----------
function setAuthBtnText() {
    const btn = document.getElementById('authSubmitBtn');
    if (!btn) return;
    btn.textContent = authMode === 'register' ? 'Получить паспорт и войти' : 'Войти в город';
}

function switchAuthMode(mode) {
    authMode = (mode === 'register') ? 'register' : 'login';

    const tabLogin = document.getElementById('authTabLogin');
    const tabReg = document.getElementById('authTabRegister');
    if (tabLogin) tabLogin.classList.toggle('active', authMode === 'login');
    if (tabReg) tabReg.classList.toggle('active', authMode === 'register');

    const nameGroup = document.getElementById('authNameGroup');
    if (nameGroup) nameGroup.style.display = authMode === 'register' ? 'block' : 'none';

    // Подсказки для менеджера паролей — ТОЛЬКО здесь, на экране входа/регистрации
    const loginInput = document.getElementById('authLoginInput');
    const passInput = document.getElementById('authPasswordInput');
    const displayInput = document.getElementById('authDisplayName');
    if (loginInput) loginInput.setAttribute('autocomplete', 'username');
    if (passInput) passInput.setAttribute('autocomplete', authMode === 'register' ? 'new-password' : 'current-password');
    if (displayInput) displayInput.setAttribute('autocomplete', 'nickname');

    setAuthBtnText();
    const err = document.getElementById('authErrorMsg');
    if (err) { err.style.display = 'none'; err.textContent = ''; }
}

function showAuthError(msg) {
    const errEl = document.getElementById('authErrorMsg');
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.style.display = 'block';
}
// ---------- ОКНО ВХОДА / РЕГИСТРАЦИИ (по кнопке «🔐 Войти») ----------
function openAuthModal(mode) {
    const el = document.getElementById('authScreen');
    if (!el) return;
    switchAuthMode(mode || 'register');
    el.classList.remove('hidden');
    setTimeout(function () {
        const first = (authMode === 'register')
            ? document.getElementById('authDisplayName')
            : document.getElementById('authLoginInput');
        if (first) first.focus();
    }, 60);
}

function closeAuthModal() {
    const el = document.getElementById('authScreen');
    if (!el) return;
    el.classList.add('hidden');
    const pass = document.getElementById('authPasswordInput');
    if (pass) pass.value = '';
    const err = document.getElementById('authErrorMsg');
    if (err) { err.style.display = 'none'; err.textContent = ''; }
}

async function generateUniqueUsernameCloud(displayName) {
    const taken = new Set();

    try {
        const res = await sbClient.from('profiles').select('username');
        if (res && Array.isArray(res.data)) {
            res.data.forEach(function (r) {
                if (r && r.username) taken.add(String(r.username).toLowerCase());
            });
        }
    } catch (e) {}

    Object.values(usersRegistry).forEach(function (u) {
        if (u && u.username) taken.add(String(u.username).toLowerCase());
    });

    const base = sanitizeToLatinUsername(displayName);
    let candidate = base;
    let n = 1;
    while (taken.has(candidate.toLowerCase())) {
        candidate = base + '_' + n;
        n++;
    }
    return candidate;
}

async function submitAuth() {
    if (!sbClient) {
        showAuthError('Не удалось подключиться к серверу города. Проверь интернет и обнови страницу.');
        return;
    }

    const rawLogin = document.getElementById('authLoginInput').value.trim().toLowerCase();
    const password = document.getElementById('authPasswordInput').value;
    const displayName = document.getElementById('authDisplayName').value.trim();

    const cleanLogin = rawLogin.replace(/[^a-z0-9_]/g, '');

    if (!rawLogin || !password) {
        showAuthError('Заполни логин и пароль!');
        return;
    }
    if (!cleanLogin) {
        showAuthError('Логин должен содержать латинские буквы, цифры или «_».');
        return;
    }
    if (cleanLogin !== rawLogin) {
        showAuthError('Логин может содержать только латинские буквы, цифры и «_» (без пробелов и кириллицы).');
        return;
    }
    if (password.length < 6) {
        showAuthError('Пароль должен быть не короче 6 символов.');
        return;
    }

    if (authMode === 'register') {
        if (!displayName) {
            showAuthError('Введи имя / позывной персонажа!');
            return;
        }
        if (displayName.length > 30) {
            showAuthError('Имя слишком длинное (максимум 30 символов).');
            return;
        }
        if (isProtectedName(displayName)) {
            showAuthError('Это имя зарезервировано городом. Выбери другое.');
            return;
        }
        if (Object.values(usersRegistry).some(function (u) {
            return u && String(u.name).toLowerCase() === displayName.toLowerCase();
        })) {
            showAuthError('Житель с таким именем уже существует!');
            return;
        }
    }

    const fakeEmail = cleanLogin + '@gmail.com';
    const btn = document.getElementById('authSubmitBtn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Подключение к Управе...';
    }

    try {
        if (authMode === 'register') {
            const { data: existingName } = await sbClient
                .from('profiles').select('id').eq('name', displayName).maybeSingle();
            if (existingName) {
                showAuthError('Житель с таким именем уже существует!');
                return;
            }

            const { data: signUpData, error: signUpErr } = await sbClient.auth.signUp({
                email: fakeEmail,
                password: password
            });

            if (signUpErr) {
                const msg = String(signUpErr.message || '');
                showAuthError(msg.toLowerCase().indexOf('already') !== -1 || msg.toLowerCase().indexOf('registered') !== -1
                    ? 'Этот логин уже занят!'
                    : 'Не удалось зарегистрироваться: ' + msg);
                return;
            }

            const signUpUser = signUpData && signUpData.user;
            if (!signUpUser || !signUpUser.id) {
                showAuthError('Не удалось создать аккаунт. Попробуй ещё раз.');
                return;
            }
            if (Array.isArray(signUpUser.identities) && signUpUser.identities.length === 0) {
                showAuthError('Этот логин уже занят!');
                return;
            }

            const userId = signUpUser.id;
            const uname = await generateUniqueUsernameCloud(displayName);

            const newProfile = {
                id: userId,
                login: cleanLogin,
                name: displayName,
                username: uname,
                bio: 'Житель города абсолютного безумия.',
                avatar: '',
                banner: '',
                role: 'user',
                status: 'active',
                has_posted: false,
                joined_date: formatJoinDate(),
                last_seen: new Date().toISOString()
            };

            const { error: profErr } = await sbClient.from('profiles').insert(newProfile);
            if (profErr) {
                console.error('Ошибка создания паспорта:', profErr.message);
            }

            // если insert не прошёл, initCloudSession сам досоздаст профиль с уникальным именем
            currentUser = normalizeUser(Object.assign({}, currentUser, newProfile), displayName);

            await initCloudSession(userId);
        } else {
            const { data: signInData, error: signInErr } = await sbClient.auth.signInWithPassword({
                email: fakeEmail,
                password: password
            });

            if (signInErr || !signInData || !signInData.user) {
                showAuthError('Неверный логин или пароль.');
                return;
            }
            await initCloudSession(signInData.user.id);
        }
    } catch (e) {
        showAuthError('Ошибка сети: ' + (e && e.message ? e.message : String(e)));
    } finally {
        if (btn) {
            btn.disabled = false;
            setAuthBtnText();
        }
    }
}

async function logoutUser() {
    try {
        if (sbClient) await sbClient.auth.signOut();
    } catch (e) {}
    localStorage.removeItem('rp_current_user');
    localStorage.removeItem('rp_master_staff');
    location.reload();
}

// ---------- ЗАГРУЗКА СЕССИИ ----------
async function initCloudSession(userId) {
    currentAuthUserId = userId;
    isCloudReady = true;
    isPublicGuestView = false;

    // Полностью убираем форму входа из DOM: иначе менеджер паролей считает
    // страницу формой логина и подставляет логин/пароль во все поля.
    const authScreenEl = document.getElementById('authScreen');
    if (authScreenEl) authScreenEl.remove();
    document.querySelectorAll('input[type="password"]').forEach(function (el) { el.remove(); });

    // отметимся в сети
    try {
        await sbClient.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', userId);
    } catch (e) {}

    // 1. Все профили
    let allProfiles = [];
    try {
        const res = await sbClient.from('profiles').select('*');
        if (res && res.error) console.error('profiles load:', res.error.message);
        allProfiles = (res && Array.isArray(res.data)) ? res.data : [];
    } catch (e) {}

    let myProfile = allProfiles.find(function (p) { return p && p.id === userId; });

    if (!myProfile) {
        let baseName = (currentUser && currentUser.name && currentUser.name !== 'Гость' && !isProtectedName(currentUser.name))
            ? currentUser.name
            : ('Гражданин ' + String(userId).slice(0, 4));

        let candidateName = baseName;
        let suffix = 2;
        while (allProfiles.some(function (p) {
            return p && String(p.name || '').toLowerCase() === candidateName.toLowerCase();
        })) {
            candidateName = baseName + ' ' + suffix;
            suffix++;
        }

        const uname = await generateUniqueUsernameCloud(candidateName);

        const autoProfile = {
            id: userId,
            login: '',
            name: candidateName,
            username: uname,
            bio: 'Житель города абсолютного безумия.',
            avatar: '',
            banner: '',
            role: 'user',
            status: 'active',
            has_posted: false,
            joined_date: formatJoinDate(),
            last_seen: new Date().toISOString()
        };

        try {
            const ins = await sbClient.from('profiles').insert(autoProfile);
            if (ins && ins.error) console.error('auto profile insert:', ins.error.message);
        } catch (e) {}

        allProfiles.push(autoProfile);
        myProfile = autoProfile;
    }

    // 2. Заглушки из облака + локальные
    let cloudDummies = {};
    try {
        const dRes = await sbClient.from('app_state').select('data').eq('key', 'dummies').maybeSingle();
        if (dRes && dRes.data && dRes.data.data && typeof dRes.data.data === 'object' && !Array.isArray(dRes.data.data)) {
            cloudDummies = dRes.data.data;
        }
    } catch (e) {}

    const localDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
    usersRegistry = Object.assign({}, usersRegistry, cloudDummies, localDummies);
    if (typeof ensureSystemAccounts === 'function') ensureSystemAccounts();

    // 3. Профили -> реестр
    allProfiles.forEach(function (p) {
        if (!p || !p.name) return;
        const prev = usersRegistry[p.name] || {};

        const normalized = normalizeUser({
            id: p.id,
            name: p.name,
            username: p.username || sanitizeToLatinUsername(p.name),
            bio: p.bio || '',
            avatar: p.avatar || '',
            banner: p.banner || '',
            role: p.role || 'user',
            status: p.status || 'active',
            strikeInfo: p.strike_info || null,
            hasPosted: Boolean(p.has_posted),
            joinedDate: p.joined_date || '17 декабря 2026 г.',
            lastSeen: p.last_seen || null,
            isArchitectFavorite: (p.is_architect_favorite !== undefined)
                ? Boolean(p.is_architect_favorite)
                : Boolean(prev.isArchitectFavorite),
            customNickColor: (p.custom_nick_color !== undefined)
                ? (p.custom_nick_color || '')
                : (prev.customNickColor || '')
        }, p.name);
        normalized.id = p.id;
        usersRegistry[p.name] = normalized;

        if (p.id === userId) {
            currentUser = Object.assign({}, normalized);
            viewingUserName = currentUser.name;
        }
    });

    if (!currentUser || !currentUser.name) currentUser = createGuestUser();

    // 4. Состояние города
    try {
        const { data: stateRows, error: sErr } = await sbClient.from('app_state').select('*');
        if (!sErr && Array.isArray(stateRows)) {
            stateRows.forEach(function (row) {
                if (!row || !row.key) return;
                applyCloudStateRow(row.key, row.data);
            });
        }
    } catch (e) {}

    // 5. Членство в Управе, права мастера
    if (typeof syncUpravaMembership === 'function') {
        syncUpravaMembership(currentUser.name, currentUser.role || 'user');
    }

    if (currentUser.role === 'dev' || currentUser.role === 'admin') {
        localStorage.setItem('rp_master_staff', JSON.stringify(currentUser));
    } else {
        localStorage.removeItem('rp_master_staff');
    }

    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));

    if (typeof factions !== 'undefined' && typeof pushStateToCloud === 'function') {
        try { pushStateToCloud('factions', factions); } catch (e) {}
    }

    // 6. Отрисовка
    if (typeof updateTopAvatar === 'function') updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    if (typeof renderNotifications === 'function') renderNotifications();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();

    if (typeof hasAdminRole === 'function' && hasAdminRole() && typeof renderAdminPanel === 'function') {
        renderAdminPanel();
    }

    const profilePage = document.getElementById('profile');
    if (profilePage && profilePage.classList.contains('active') && typeof renderProfile === 'function') renderProfile();

    if (typeof renderTestAccountsMenu === 'function') {
        const menu = document.getElementById('topProfileDropdown');
        if (menu && menu.classList.contains('open')) renderTestAccountsMenu();
    }
}

// ---------- УДАЛЕНИЕ АККАУНТА ----------
async function deleteCloudAccount(targetName) {
    const targetObj = usersRegistry[targetName];
    if (!targetObj) return;

    if (isProtectedUser(targetName) || targetObj.role === 'dev') {
        toast('⛔ Аккаунт Разработчика защищён от удаления.', 'error');
        return;
    }

    const isSelf = targetName === currentUser.name;
    const confirmMsg = isSelf
        ? 'Ты уверен(а), что хочешь НАВСЕГДА удалить свой паспорт «' + targetName + '» из Людограда? Это действие необратимо.'
        : 'Вы уверены, что хотите НАВСЕГДА удалить аккаунт жителя «' + targetName + '» из базы данных?';

    if (!confirm(confirmMsg)) return;

    if (targetObj.id && sbClient) {
        try {
            const { error } = await sbClient.from('profiles').delete().eq('id', targetObj.id);
            if (error) {
                toast('Ошибка удаления из базы: ' + error.message, 'error');
                return;
            }
        } catch (e) {
            toast('Ошибка сети при удалении: ' + e.message, 'error');
            return;
        }
    }

    delete usersRegistry[targetName];
    const myDummies = safeParse(localStorage.getItem('rp_my_dummies')) || {};
    if (myDummies[targetName]) {
        delete myDummies[targetName];
        localStorage.setItem('rp_my_dummies', JSON.stringify(myDummies));
    }
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));

    if (typeof cleanupDeletedUserFromFactions === 'function') {
        cleanupDeletedUserFromFactions(targetName);
    }

    if (isSelf) {
        await logoutUser();
        return;
    }

    if (typeof addAdminLog === 'function' && hasAdminRole()) {
        addAdminLog('🗑️ Удаление аккаунта', '#ef4444',
            'Разработчик <strong>' + esc(currentUser.name) + '</strong> удалил аккаунт жителя <strong>' + esc(targetName) + '</strong> из базы.');
    }

    toast('✅ Аккаунт «' + targetName + '» удалён.', 'success');

    const profilePage = document.getElementById('profile');
    if (profilePage && profilePage.classList.contains('active') && typeof openProfilePage === 'function') {
        openProfilePage();
    }
    if (hasAdminRole() && typeof renderAdminPanel === 'function') renderAdminPanel();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
}

function deleteOwnAccount() {
    deleteCloudAccount(currentUser.name);
}

// ---------- СИНХРОНИЗАЦИЯ ----------
async function syncCloudState() {
    if ((!currentAuthUserId && !isPublicGuestView) || !sbClient) return;
    try {
        const { data: stateRows } = await sbClient.from('app_state').select('*');
        if (!Array.isArray(stateRows)) return;
        stateRows.forEach(function (row) {
            if (!row || !row.key) return;
            applyCloudStateRow(row.key, row.data);
        });
    } catch (e) {}
}

async function syncProfilesLight() {
    if ((!currentAuthUserId && !isPublicGuestView) || !sbClient) return;
    try {
        const res = await sbClient
            .from('profiles')
            .select('id, name, username, bio, role, status, strike_info, has_posted, joined_date, last_seen');
        if (!res || res.error || !Array.isArray(res.data)) return;

        let registryChanged = false;
        let visualChanged = false;
        let meChanged = false;

        res.data.forEach(function (p) {
            if (!p || !p.id || !p.name) return;
            const isMe = p.id === currentAuthUserId;

            // переименование профиля — убираем старый ключ
            Object.keys(usersRegistry).forEach(function (existingName) {
                const u = usersRegistry[existingName];
                if (u && u.id === p.id && existingName !== p.name) {
                    delete usersRegistry[existingName];
                    registryChanged = true;
                    visualChanged = true;
                }
            });

            const old = usersRegistry[p.name];
            const newStrike = p.strike_info || null;
            const oldStrike = old ? (old.strikeInfo || null) : null;

            const visualDiffers = !old ||
                old.id !== p.id ||
                (old.role || 'user') !== (p.role || 'user') ||
                (old.status || 'active') !== (p.status || 'active') ||
                (old.bio || '') !== (p.bio || '') ||
                (old.username || '') !== (p.username || '') ||
                Boolean(old.hasPosted) !== Boolean(p.has_posted) ||
                JSON.stringify(oldStrike) !== JSON.stringify(newStrike) ||
                (old.joinedDate || '') !== (p.joined_date || (old && old.joinedDate) || '');

            const lastSeenDiffers = !old || (old.lastSeen || null) !== (p.last_seen || null);

            const merged = normalizeUser(Object.assign({}, old || {}, {
                id: p.id,
                name: p.name,
                username: p.username || (old && old.username) || sanitizeToLatinUsername(p.name),
                bio: p.bio || '',
                role: p.role || 'user',
                status: p.status || 'active',
                strikeInfo: newStrike,
                hasPosted: Boolean(p.has_posted),
                joinedDate: p.joined_date || (old && old.joinedDate) || '17 декабря 2026 г.',
                lastSeen: p.last_seen || null
            }), p.name);
            merged.id = p.id;
            usersRegistry[p.name] = merged;

            if (visualDiffers) visualChanged = true;
            if (visualDiffers || (!isMe && lastSeenDiffers)) registryChanged = true;

            // Обновляем себя только если сейчас реально сидим в своём облачном аккаунте
            if (isMe && currentUser && currentUser.id === currentAuthUserId) {
                const prevStr = JSON.stringify({
                    name: currentUser.name, username: currentUser.username, bio: currentUser.bio,
                    role: currentUser.role, status: currentUser.status,
                    strikeInfo: currentUser.strikeInfo || null, hasPosted: Boolean(currentUser.hasPosted),
                    joinedDate: currentUser.joinedDate
                });

                const updatedMe = normalizeUser(Object.assign({}, currentUser, {
                    name: merged.name,
                    username: merged.username,
                    bio: merged.bio,
                    role: merged.role,
                    status: merged.status,
                    strikeInfo: merged.strikeInfo,
                    hasPosted: merged.hasPosted,
                    joinedDate: merged.joinedDate,
                    lastSeen: merged.lastSeen
                }), merged.name);
                updatedMe.id = p.id;

                const nextStr = JSON.stringify({
                    name: updatedMe.name, username: updatedMe.username, bio: updatedMe.bio,
                    role: updatedMe.role, status: updatedMe.status,
                    strikeInfo: updatedMe.strikeInfo || null, hasPosted: Boolean(updatedMe.hasPosted),
                    joinedDate: updatedMe.joinedDate
                });

                currentUser = updatedMe;
                if (prevStr !== nextStr) meChanged = true;
            }
        });

        if (!registryChanged && !meChanged) return;

        writeLocalState('rp_users_registry', usersRegistry);
        if (meChanged) writeLocalState('rp_current_user', currentUser);

        if (registryChanged || meChanged) {
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            const pp = document.getElementById('profile');
            if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
        }

        if (visualChanged || meChanged) {
            if (typeof updateTopAvatar === 'function') updateTopAvatar();
            if (typeof renderPosts === 'function') renderPosts();
            if (typeof renderChats === 'function') renderChats();
            if (typeof renderFactions === 'function') renderFactions();
            if (typeof renderSuggestions === 'function') renderSuggestions();
            if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();

            if (typeof hasAdminRole === 'function') {
                if (hasAdminRole()) {
                    const ap = document.getElementById('adminPanel');
                    if (ap && ap.classList.contains('active') && typeof renderAdminPanel === 'function') renderAdminPanel();
                } else {
                    const ap = document.getElementById('adminPanel');
                    if (ap && ap.classList.contains('active') && typeof openTab === 'function') openTab('feed');
                }
            }

            if (typeof renderTestAccountsMenu === 'function') {
                const menu = document.getElementById('topProfileDropdown');
                if (menu && menu.classList.contains('open')) renderTestAccountsMenu();
            }
        }
    } catch (e) {
        console.error('syncProfilesLight:', e);
    }
}

async function syncSpecialNickAttributesFromCloud() {
    if (!sbClient || (!currentAuthUserId && !isPublicGuestView)) return;
    try {
        const res = await sbClient.from('profiles').select('id, is_architect_favorite, custom_nick_color');
        if (!res || res.error || !Array.isArray(res.data)) return;

        let changed = false;
        res.data.forEach(function (p) {
            if (!p || !p.id) return;

            let key = null;
            const names = Object.keys(usersRegistry);
            for (let i = 0; i < names.length; i++) {
                const u = usersRegistry[names[i]];
                if (u && u.id === p.id) { key = names[i]; break; }
            }
            if (!key) return;

            const u = usersRegistry[key];
            const fav = Boolean(p.is_architect_favorite);
            const col = p.custom_nick_color || '';

            if (Boolean(u.isArchitectFavorite) !== fav || (u.customNickColor || '') !== col) {
                u.isArchitectFavorite = fav;
                u.customNickColor = col;
                changed = true;

                if (p.id === currentAuthUserId && currentUser && currentUser.id === currentAuthUserId) {
                    currentUser.isArchitectFavorite = fav;
                    currentUser.customNickColor = col;
                }
            }
        });

        if (!changed) return;

        writeLocalState('rp_users_registry', usersRegistry);
        if (currentUser && currentUser.id) writeLocalState('rp_current_user', currentUser);

        if (typeof renderPosts === 'function') renderPosts();
        if (typeof renderChats === 'function') renderChats();
        if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
        const pp = document.getElementById('profile');
        if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
    } catch (e) {}
}

async function backgroundSync() {
    if ((!currentAuthUserId && !isPublicGuestView) || !sbClient || document.hidden) return;
    await syncCloudState();
    await syncProfilesLight();
    await syncSpecialNickAttributesFromCloud();
}

// ---------- РЕАЛТАЙМ ----------
try {
    if (sbClient) {
        sbClient.channel('ludograd-live')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'app_state' }, function (payload) {
                if (!currentAuthUserId && !isPublicGuestView) return;
                const row = payload && (payload.new || payload.old);
                if (!row || !row.key) return;
                if (!payload.new) return;
                applyCloudStateRow(row.key, payload.new.data);
            })
            .subscribe();
    }
} catch (e) {
    console.error('realtime init:', e);
}

// ---------- ТАЙМЕРЫ ----------
setTimeout(function () {
    if (currentAuthUserId || isPublicGuestView) syncSpecialNickAttributesFromCloud();
}, 1500);

setInterval(backgroundSync, 25000);

setInterval(function () {
    if (!currentAuthUserId || !sbClient || document.hidden) return;
    sbClient.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentAuthUserId);
}, 45000);

document.addEventListener('visibilitychange', function () {
    if (!document.hidden && (currentAuthUserId || isPublicGuestView)) {
        setTimeout(backgroundSync, 600);
    }
});

// ---------- ГОСТЕВОЙ ПРОСМОТР (БЕЗ ВХОДА) ----------
async function loadPublicCloudData() {
    if (!sbClient) return;

    // 1. Профили жителей (ники, роли, аватарки)
    try {
        const res = await sbClient.from('profiles').select('*');
        if (res && !res.error && Array.isArray(res.data)) {
            res.data.forEach(function (p) {
                if (!p || !p.name) return;
                const prev = usersRegistry[p.name] || {};
                const normalized = normalizeUser({
                    id: p.id,
                    name: p.name,
                    username: p.username || sanitizeToLatinUsername(p.name),
                    bio: p.bio || '',
                    avatar: p.avatar || '',
                    banner: p.banner || '',
                    role: p.role || 'user',
                    status: p.status || 'active',
                    strikeInfo: p.strike_info || null,
                    hasPosted: Boolean(p.has_posted),
                    joinedDate: p.joined_date || '17 декабря 2026 г.',
                    lastSeen: p.last_seen || null,
                    isArchitectFavorite: (p.is_architect_favorite !== undefined)
                        ? Boolean(p.is_architect_favorite)
                        : Boolean(prev.isArchitectFavorite),
                    customNickColor: (p.custom_nick_color !== undefined)
                        ? (p.custom_nick_color || '')
                        : (prev.customNickColor || '')
                }, p.name);
                normalized.id = p.id;
                usersRegistry[p.name] = normalized;
            });
            if (typeof ensureSystemAccounts === 'function') ensureSystemAccounts();
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        }
    } catch (e) {}

    // 2. Состояние города: посты, беседы, движения, предложения и т.д.
    try {
        const { data: stateRows, error: sErr } = await sbClient.from('app_state').select('*');
        if (!sErr && Array.isArray(stateRows)) {
            stateRows.forEach(function (row) {
                if (!row || !row.key) return;
                applyCloudStateRow(row.key, row.data);
            });
        }
    } catch (e) {}
}

async function enterGuestView() {
    if (isPublicGuestView) return;
    isPublicGuestView = true;

    // Никаких прав: даже если в localStorage остались следы прошлого входа — сбрасываем
    currentUser = createGuestUser();
    viewingUserName = currentUser.name;
    localStorage.removeItem('rp_current_user');
    localStorage.removeItem('rp_master_staff');
    if (typeof ensureSystemAccounts === 'function') ensureSystemAccounts();

    await loadPublicCloudData();

    if (typeof activeChatId !== 'undefined' && typeof chats !== 'undefined' && Array.isArray(chats) && chats.length > 0) {
        if (!chats.some(function (c) { return c && c.id === activeChatId; })) {
            activeChatId = chats[0].id;
        }
    }

    if (typeof updateTopAvatar === 'function') updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    if (typeof renderNotifications === 'function') renderNotifications();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
}

// ---------- СТАРТОВАЯ ПРОВЕРКА СЕССИИ ----------
// Окно входа скрыто по умолчанию и открывается кнопкой «🔐 Войти»
if (document.getElementById('authScreen')) switchAuthMode('register');
(async function checkInitialAuth() {
    if (!sbClient) {
        enterGuestView();
        return;
    }
    try {
        const res = await sbClient.auth.getSession();
        const session = res && res.data && res.data.session;
        if (session && session.user && session.user.id) {
            await initCloudSession(session.user.id);
        } else {
            await enterGuestView();
        }
    } catch (e) {
        console.error('checkInitialAuth:', e);
        await enterGuestView();
    }
})();