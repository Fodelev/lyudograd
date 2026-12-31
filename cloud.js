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
const lastSyncedState = {};      // key -> последний снимок, который реально лежит в облаке
const statePushInFlight = {};    // key -> сейчас идёт запись
const statePushQueued = {};      // key -> последние локальные данные, ждущие записи

function cloneJson(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return value; }
}

function stateItemKey(item, index) {
    if (item && item.id !== undefined && item.id !== null) return 'id:' + String(item.id);
    return 'raw:' + index + ':' + JSON.stringify(item);
}

function mergeCloudArrayWithLocal(cloudData, localData, baseData) {
    const cloud = Array.isArray(cloudData) ? cloneJson(cloudData) : [];
    const local = Array.isArray(localData) ? cloneJson(localData) : [];
    if (!Array.isArray(baseData)) return local;

    const baseMap = new Map();
    baseData.forEach(function (item, i) { baseMap.set(stateItemKey(item, i), item); });
    const localMap = new Map();
    local.forEach(function (item, i) { localMap.set(stateItemKey(item, i), item); });
    const cloudMap = new Map();
    cloud.forEach(function (item, i) { cloudMap.set(stateItemKey(item, i), item); });

    // 1. Удалённое локально (было в базе, нет в local) — удаляем и из облака
    baseMap.forEach(function (_item, k) {
        if (!localMap.has(k)) cloudMap.delete(k);
    });

    // 2. Локальные новые/изменённые элементы — кладём в облако
    localMap.forEach(function (item, k) {
        const b = baseMap.get(k);
        if (!b || JSON.stringify(b) !== JSON.stringify(item)) {
            cloudMap.set(k, item);
        }
    });

    // 3. Сборка результата: новые локальные сверху, остальное в облачном порядке
    const result = [];
    const resultKeys = new Set();

    local.forEach(function (item, i) {
        const k = stateItemKey(item, i);
        if (!baseMap.has(k) && cloudMap.has(k)) {
            result.push(cloudMap.get(k));
            resultKeys.add(k);
        }
    });
    cloud.forEach(function (item, i) {
        const k = stateItemKey(item, i);
        if (cloudMap.has(k) && !resultKeys.has(k)) {
            result.push(cloudMap.get(k));
            resultKeys.add(k);
        }
    });
    cloudMap.forEach(function (item, k) {
        if (!resultKeys.has(k)) {
            result.push(item);
            resultKeys.add(k);
        }
    });

    return result;
}

const CLOUD_STATE_KEYS = {
    rp_posts: 'posts',
    rp_chats: 'chats',
    rp_factions: 'factions',
    rp_suggestions: 'suggestions',
    rp_reports: 'reports',
    rp_admin_logs: 'logs',
    rp_guestbook: 'guestbook',
    rp_economy: 'economy',
    rp_shop: 'shop',
    rp_court: 'court',
    rp_karma: 'karma',
    rp_workbooks: 'workbooks',
    rp_faction_hq: 'faction_hq',
    rp_quests: 'quests',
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
function applyCloudStateRow(key, data, force) {
    if (key === 'dummies') {
        mergeDummiesFromCloud(data);
        return;
    }
    if (key === 'economy' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (typeof economyState !== 'undefined' && JSON.stringify(economyState) !== JSON.stringify(data)) {
            economyState = Object.assign({ balances: {}, daily: {}, tx: [] }, data);
            writeLocalState('rp_economy', economyState);
            if (typeof renderWalletInProfileMenu === 'function') renderWalletInProfileMenu();
            const ep = document.getElementById('economy');
            if (ep && ep.classList.contains('active') && typeof renderEconomyPage === 'function') renderEconomyPage();
        }
        return;
    }
    if (key === 'shop' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (typeof shopState !== 'undefined' && JSON.stringify(shopState) !== JSON.stringify(data)) {
            shopState = Object.assign({ titles: {}, frames: {}, pinnedPost: null }, data);
            writeLocalState('rp_shop', shopState);
            if (typeof renderPosts === 'function') renderPosts();
            if (typeof renderChats === 'function') renderChats();
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            const sp = document.getElementById('shop');
            if (sp && sp.classList.contains('active') && typeof renderShopPage === 'function') renderShopPage();
        }
        return;
    }
    if (key === 'court' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (key === 'court' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['court']) return;
        if (typeof courtState !== 'undefined' && JSON.stringify(courtState) !== JSON.stringify(data)) {
            const keepActiveId = courtState.activeCaseId;
            courtState = Object.assign({ judgeName: '', claims: [], cases: [], activeCaseId: keepActiveId, activeSeats: {}, bubbles: {} }, data);
            if (keepActiveId && courtState.cases.some(function (c) { return c && c.id === keepActiveId; })) {
                courtState.activeCaseId = keepActiveId;
            }
            writeLocalState('rp_court', courtState);
            const cp = document.getElementById('court');
            if (cp && cp.classList.contains('active') && typeof renderCourtPage === 'function') renderCourtPage();
        }
        return;
    }

        if (typeof courtState !== 'undefined' && JSON.stringify(courtState) !== JSON.stringify(data)) {
            const keepActiveId = courtState.activeCaseId;
            courtState = Object.assign({ judgeName: '', claims: [], cases: [], activeCaseId: keepActiveId, activeSeats: {}, bubbles: {} }, data);
            if (keepActiveId && courtState.cases.some(function (c) { return c && c.id === keepActiveId; })) {
                courtState.activeCaseId = keepActiveId;
            }
            writeLocalState('rp_court', courtState);
            const cp = document.getElementById('court');
            if (cp && cp.classList.contains('active') && typeof renderCourtPage === 'function') renderCourtPage();
        }
        return;
    }
    if (key === 'karma' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (typeof karmaVotesState !== 'undefined' && JSON.stringify(karmaVotesState) !== JSON.stringify(data)) {
            karmaVotesState = Object.assign({}, data);
            writeLocalState('rp_karma', karmaVotesState);
            const pp = document.getElementById('profile');
            if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
        }
        return;
    }
    if (key === 'workbooks' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (typeof userWorkbooksState !== 'undefined' && JSON.stringify(userWorkbooksState) !== JSON.stringify(data)) {
            userWorkbooksState = Object.assign({}, data);
            writeLocalState('rp_workbooks', userWorkbooksState);
            if (typeof isWorkbookTabOpen !== 'undefined' && isWorkbookTabOpen && typeof renderPassportWorkbookContent === 'function') {
                renderPassportWorkbookContent();
            }
        }
        return;
    }
    if (key === 'faction_hq' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (typeof factionHqState !== 'undefined' && JSON.stringify(factionHqState) !== JSON.stringify(data)) {
            factionHqState = Object.assign({}, data);
            writeLocalState('rp_faction_hq', factionHqState);
            if (typeof activeHqFactionId !== 'undefined' && activeHqFactionId && typeof renderFactionHqModal === 'function') {
                const vp = document.getElementById('hqMessagesViewport');
                const wasNearBottom = vp ? (vp.scrollHeight - vp.scrollTop - vp.clientHeight < 90) : true;
                renderFactionHqModal();
                if (vp && wasNearBottom) vp.scrollTop = vp.scrollHeight;
            }
            if (typeof renderFactions === 'function') renderFactions();
        }
        return;
    }
    if (key === 'quests' && data && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['quests']) return;
        if (typeof allDailyQuestsState !== 'undefined' && JSON.stringify(allDailyQuestsState) !== JSON.stringify(data)) {
            allDailyQuestsState = Object.assign({}, data);
            writeLocalState('rp_quests', allDailyQuestsState);
            if (typeof renderDailyQuestsWidget === 'function') renderDailyQuestsWidget();
            if (typeof renderPosts === 'function') renderPosts();
        }
        return;
    }
    if (!Array.isArray(data)) return;
    if (!force && statePushInFlight[key]) return;

    lastSyncedState[key] = cloneJson(data);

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
async function performSafePush(key, localData) {
    if (!currentAuthUserId || !sbClient) return;

    let cloudData = null;
    try {
        const res = await sbClient.from('app_state').select('data').eq('key', key).maybeSingle();
        if (res && !res.error && res.data) cloudData = res.data.data;
    } catch (e) {}

    let merged;
    if (Array.isArray(localData)) {
        const base = Array.isArray(lastSyncedState[key]) ? lastSyncedState[key] : null;
        merged = mergeCloudArrayWithLocal(cloudData, localData, base);
    } else if (localData && typeof localData === 'object' && cloudData && typeof cloudData === 'object' && !Array.isArray(cloudData)) {
        merged = Object.assign({}, cloudData, localData);
    } else {
        merged = localData;
    }

    const mergedJson = JSON.stringify(merged);

    if (lastPushedJson[key] !== mergedJson) {
        try {
            const { error } = await sbClient.from('app_state')
                .upsert({ key: key, data: merged }, { onConflict: 'key' });
            if (error) {
                console.error('Ошибка сохранения в облако (' + key + '):', error.message);
                return;
            }
            lastPushedJson[key] = mergedJson;
        } catch (e) {
            console.error(e);
            return;
        }
    }

    lastSyncedState[key] = cloneJson(merged);

    // Если облако после мержа отличается от локального — обновляем и локально
    if (JSON.stringify(localData) !== mergedJson) {
        applyCloudStateRow(key, merged, true);
    }
}

async function pushStateToCloud(key, localData) {
    if (isApplyingRemote) return;
    if (!currentAuthUserId || !sbClient) return;

    statePushQueued[key] = cloneJson(localData);
    if (statePushInFlight[key]) return;

    statePushInFlight[key] = true;
    try {
        while (statePushQueued[key] !== undefined) {
            const nextData = statePushQueued[key];
            delete statePushQueued[key];
            await performSafePush(key, nextData);
        }
    } finally {
        statePushInFlight[key] = false;
    }
}

async function pushProfileToCloud(userObj) {
    if (!userObj || !userObj.id || !sbClient) return;
    try {
        await sbClient.from('profiles').update({
            name: userObj.name,
            username: userObj.username,
            bio: userObj.bio || '',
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

let lastImagePushAt = 0;

async function pushProfileImagesToCloud(userObj) {
    if (!userObj || !userObj.id || !sbClient) return;
    lastImagePushAt = Date.now();
    try {
        const { error } = await sbClient.from('profiles').update({
            avatar: userObj.avatar || '',
            banner: userObj.banner || ''
        }).eq('id', userObj.id);
        if (error) console.error('pushProfileImagesToCloud:', error.message);
    } catch (e) { console.error('pushProfileImagesToCloud:', e); }
}

async function uploadProfileImageToCloud(file, kind) {
    if (!sbClient) throw new Error('нет связи с сервером');
    if (!currentAuthUserId) throw new Error('войдите в аккаунт ещё раз и повторите');
    if (!file) throw new Error('файл не выбран');

    const maxSide = kind === 'avatar' ? 220 : 800;
    const blob = await compressImageFileToBlob(file, maxSide, 0.74);
    const path = currentAuthUserId + '/profile_' + kind + '_' + Date.now() + '_' +
        Math.random().toString(36).slice(2, 6) + '.jpg';

    const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).upload(path, blob, {
        cacheControl: '31536000',
        upsert: false,
        contentType: 'image/jpeg'
    });
    if (error) throw new Error(error.message || 'ошибка загрузки');

    const pub = sbClient.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
    const url = pub && pub.data && pub.data.publicUrl;
    if (!url) throw new Error('не удалось получить ссылку');
    return { url: url, path: path };
}

async function syncMyProfileMedia() {
    if (!currentAuthUserId || !sbClient) return;
    if (Date.now() - lastImagePushAt < 15000) return; // только что загружали сами — не перетираем
    try {
        const res = await sbClient
            .from('profiles')
            .select('avatar, banner')
            .eq('id', currentAuthUserId)
            .maybeSingle();
        if (!res || res.error || !res.data) return;

        const newAvatar = res.data.avatar || '';
        const newBanner = res.data.banner || '';
        const changed = (currentUser.avatar || '') !== newAvatar || (currentUser.banner || '') !== newBanner;
        if (!changed) return;

        currentUser.avatar = newAvatar;
        currentUser.banner = newBanner;
        if (usersRegistry[currentUser.name]) {
            usersRegistry[currentUser.name].avatar = newAvatar;
            usersRegistry[currentUser.name].banner = newBanner;
        }
        writeLocalState('rp_current_user', currentUser);
        writeLocalState('rp_users_registry', usersRegistry);

        if (typeof updateTopAvatar === 'function') updateTopAvatar();
        if (typeof renderPosts === 'function') renderPosts();
        if (typeof renderChats === 'function') renderChats();
        const pp = document.getElementById('profile');
        if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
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
    await syncProfilesLight();
    await syncSpecialNickAttributesFromCloud();
    await syncMyProfileMedia();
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

setInterval(backgroundSync, 60000);

// Полный снимок app_state — только как страховка, если realtime отвалился
setInterval(function () {
    if ((!currentAuthUserId && !isPublicGuestView) || !sbClient || document.hidden) return;
    syncCloudState();
}, 600000);

setInterval(function () {
    if (!currentAuthUserId || !sbClient || document.hidden) return;
    sbClient.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentAuthUserId);
}, 60000);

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
// ---------- ВЛОЖЕНИЯ: ЗАГРУЗКА В ХРАНИЛИЩЕ SUPABASE ----------
const ATTACHMENTS_BUCKET = 'attachments';
const ATTACHMENTS_MAX_IMAGE_MB = 25;
const ATTACHMENTS_MAX_FILE_MB = 10;

function isImageMime(mime) {
    return String(mime || '').toLowerCase().indexOf('image/') === 0;
}

function compressImageFileToBlob(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onerror = function () { reject(new Error('не удалось прочитать файл')); };
        reader.onload = function (e) {
            const img = new Image();
            img.onerror = function () { reject(new Error('не удалось открыть картинку')); };
            img.onload = function () {
                let w = img.width;
                let h = img.height;
                if (w > maxSide || h > maxSide) {
                    const ratio = Math.min(maxSide / w, maxSide / h);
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
                canvas.toBlob(function (blob) {
                    if (blob) resolve(blob);
                    else reject(new Error('не удалось сжать картинку'));
                }, 'image/jpeg', quality || 0.82);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

async function uploadAttachmentToCloud(file) {
    if (!sbClient) throw new Error('нет связи с сервером города');
    if (!currentAuthUserId) throw new Error('войдите в аккаунт ещё раз и повторите');
    if (!file) throw new Error('файл не выбран');

    const isImg = isImageMime(file.type);
    const limitMb = isImg ? ATTACHMENTS_MAX_IMAGE_MB : ATTACHMENTS_MAX_FILE_MB;
    if (file.size > limitMb * 1024 * 1024) {
        throw new Error('слишком большой файл (максимум ' + limitMb + ' МБ)');
    }

    let uploadBlob = file;
    let mime = file.type || 'application/octet-stream';
    let fileName = file.name || 'file';
    let ext = (String(fileName).match(/\.[a-zA-Z0-9]{1,8}$/) || [''])[0].toLowerCase();

    if (isImg) {
        uploadBlob = await compressImageFileToBlob(file, 1600, 0.82);
        mime = 'image/jpeg';
        ext = '.jpg';
        fileName = String(fileName).replace(/\.[^.]+$/, '') + '.jpg';
    }

    const path = currentAuthUserId + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + ext;

    const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).upload(path, uploadBlob, {
        cacheControl: '31536000',
        upsert: false,
        contentType: mime
    });
    if (error) throw new Error(error.message || 'ошибка загрузки');

    const pub = sbClient.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
    const url = pub && pub.data && pub.data.publicUrl;
    if (!url) throw new Error('не удалось получить ссылку на файл');

    return {
        id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
        name: fileName,
        url: url,
        path: path,
        mime: mime,
        isImage: isImageMime(mime),
        size: uploadBlob.size || file.size || 0
    };
}

async function uploadAttachmentFiles(fileList, onEachDone) {
    const files = Array.from(fileList || []);
    for (let i = 0; i < files.length; i++) {
        try {
            const att = await uploadAttachmentToCloud(files[i]);
            if (typeof onEachDone === 'function') onEachDone(att);
        } catch (e) {
            toast('Не удалось прикрепить «' + ((files[i] && files[i].name) || 'файл') + '»: ' + ((e && e.message) ? e.message : e), 'error');
        }
    }
}
async function deleteAttachmentsFromCloud(attachments) {
    if (!sbClient || !Array.isArray(attachments)) return;
    const paths = attachments
        .map(function (a) { return a && a.path; })
        .filter(Boolean);
    if (paths.length === 0) return;
    try {
        const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).remove(paths);
        if (error) console.error('deleteAttachmentsFromCloud:', error.message);
    } catch (e) { console.error(e); }
}