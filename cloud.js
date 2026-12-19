const SUPABASE_URL = 'https://' + 'anunjqlblynsfphznygg' + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_TLiIBHtxf24AhHo1-m2y-A_jXdaKlT1';
let isCloudReady = false;
const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let authMode = 'login';
let currentAuthUserId = null;

function switchAuthMode(mode) {
    authMode = mode;
    document.getElementById('authTabLogin').classList.toggle('active', mode === 'login');
    document.getElementById('authTabRegister').classList.toggle('active', mode === 'register');
    document.getElementById('authNameGroup').style.display = mode === 'register' ? 'block' : 'none';
    document.getElementById('authSubmitBtn').textContent = mode === 'register' ? 'Получить паспорт и войти' : 'Войти в город';
    document.getElementById('authErrorMsg').style.display = 'none';
}

function showAuthError(msg) {
    const errEl = document.getElementById('authErrorMsg');
    errEl.textContent = msg;
    errEl.style.display = 'block';
}

async function submitAuth() {
    const rawLogin = document.getElementById('authLoginInput').value.trim().toLowerCase();
    const password = document.getElementById('authPasswordInput').value;
    const displayName = document.getElementById('authDisplayName').value.trim();

    if (!rawLogin || !password) {
        showAuthError('Заполни логин и пароль!');
        return;
    }
    if (password.length < 6) {
        showAuthError('Пароль должен быть не короче 6 символов.');
        return;
    }

    const cleanLogin = rawLogin.replace(/[^a-z0-9_]/g, '');
    if (!cleanLogin) {
        showAuthError('Логин должен содержать английские буквы или цифры.');
        return;
    }
    const fakeEmail = cleanLogin + '@gmail.com';

    const btn = document.getElementById('authSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Подключение к Управе...';

    try {
        if (authMode === 'register') {
            if (!displayName) {
                showAuthError('Введи имя / позывной персонажа!');
                btn.disabled = false;
                btn.textContent = 'Получить паспорт и войти';
                return;
            }

            const { data: existingName } = await sbClient.from('profiles').select('id').eq('name', displayName).maybeSingle();
            if (existingName) {
                showAuthError('Житель с таким именем уже существует!');
                btn.disabled = false;
                btn.textContent = 'Получить паспорт и войти';
                return;
            }

            const { data: signUpData, error: signUpErr } = await sbClient.auth.signUp({
                email: fakeEmail,
                password: password
            });

            if (signUpErr) {
                showAuthError(signUpErr.message.includes('already registered') ? 'Этот логин уже занят!' : signUpErr.message);
                btn.disabled = false;
                btn.textContent = 'Получить паспорт и войти';
                return;
            }

            const userId = signUpData.user.id;
            const now = new Date();
            const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
            const joinedStr = now.getDate() + ' ' + months[now.getMonth()] + ' ' + now.getFullYear() + ' г.';

            const newProfile = {
                id: userId,
                login: cleanLogin,
                name: displayName,
                username: typeof generateUniqueUsername === 'function' ? generateUniqueUsername(displayName) : cleanLogin,
                bio: 'Житель города абсолютного безумия.',
                avatar: '',
                banner: '',
                role: 'user',
                status: 'active',
                has_posted: false,
                joined_date: joinedStr,
                last_seen: new Date().toISOString()
            };

            const { error: profErr } = await sbClient.from('profiles').insert(newProfile);
            if (profErr) {
                showAuthError('Ошибка создания паспорта: ' + profErr.message);
                btn.disabled = false;
                return;
            }

            await initCloudSession(userId);
        } else {
            const { data: signInData, error: signInErr } = await sbClient.auth.signInWithPassword({
                email: fakeEmail,
                password: password
            });

            if (signInErr) {
                showAuthError('Неверный логин или пароль.');
                btn.disabled = false;
                btn.textContent = 'Войти в город';
                return;
            }

            await initCloudSession(signInData.user.id);
        }
    } catch (e) {
        showAuthError('Ошибка сети: ' + e.message);
    }

    btn.disabled = false;
    btn.textContent = authMode === 'register' ? 'Получить паспорт и войти' : 'Войти в город';
}
async function logoutUser() {
    await sbClient.auth.signOut();
    localStorage.removeItem('rp_current_user');
    localStorage.removeItem('rp_master_staff');
    location.reload();
    isCloudReady = true;
}

async function initCloudSession(userId) {
    currentAuthUserId = userId;
    const authScreenEl = document.getElementById('authScreen');
    if (authScreenEl) authScreenEl.style.display = 'none';

    await sbClient.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', userId);

    const { data: allProfiles } = await sbClient.from('profiles').select('*');
    
        const myCloudProfile = allProfiles ? allProfiles.find(p => p.id === userId) : null;
    if (!myCloudProfile) {
        const autoProfile = {
            id: userId,
            login: 'fodelevv',
            name: 'Фоделев',
            username: 'fodelevv',
            bio: 'Житель города абсолютного безумия.',
            avatar: '',
            banner: '',
            role: 'user',
            status: 'active',
            has_posted: false,
            joined_date: '17 декабря 2026 г.',
            last_seen: new Date().toISOString()
        };
        await sbClient.from('profiles').insert(autoProfile);
        if (allProfiles) allProfiles.push(autoProfile);
    }

    if (allProfiles) {
        const { data: dummiesRow } = await sbClient.from('app_state').select('data').eq('key', 'dummies').maybeSingle();
        const cloudDummies = (dummiesRow && dummiesRow.data && typeof dummiesRow.data === 'object') ? dummiesRow.data : {};
        const localDummies = JSON.parse(localStorage.getItem('rp_my_dummies')) || {};
        usersRegistry = Object.assign({}, cloudDummies, localDummies);


        allProfiles.forEach(p => {
            usersRegistry[p.name] = {
                id: p.id,
                name: p.name,
                username: p.username,
                bio: p.bio || '',
                avatar: p.avatar || '',
                banner: p.banner || '',
                role: p.role || 'user',
                status: p.status || 'active',
                strikeInfo: p.strike_info || null,
                hasPosted: Boolean(p.has_posted),
                joinedDate: p.joined_date || '17 декабря 2026 г.',
                lastSeen: p.last_seen
            };
            if (p.id === userId) {
                currentUser = Object.assign({}, usersRegistry[p.name]);
                viewingUserName = currentUser.name;
            }
        });
        localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    }

    const { data: stateRows } = await sbClient.from('app_state').select('*');
    if (stateRows) {
        stateRows.forEach(row => applyCloudStateRow(row.key, row.data));
        const dRow = stateRows.find(r => r.key === 'dummies');
        if (dRow && dRow.data && typeof dRow.data === 'object') {
            Object.values(dRow.data).forEach(d => {
                usersRegistry[d.name] = Object.assign({}, usersRegistry[d.name], d);
            });
        }
    }


    if (typeof syncUpravaMembership === 'function') syncUpravaMembership(currentUser.name, currentUser.role);
    if (currentUser.role === 'dev' || currentUser.role === 'admin') {
        localStorage.setItem('rp_master_staff', JSON.stringify(currentUser));
    } else {
        localStorage.removeItem('rp_master_staff');
    }

    updateTopAvatar();
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    if (typeof renderAdminPanel === 'function') renderAdminPanel();
}

async function pushStateToCloud(key, data) {
    if (!currentAuthUserId) return;
    await sbClient.from('app_state').upsert({ key: key, data: data });
}

async function pushProfileToCloud(userObj) {
    if (!userObj || !userObj.id) return;
    await sbClient.from('profiles').update({
        name: userObj.name,
        username: userObj.username,
        bio: userObj.bio,
        avatar: userObj.avatar,
        banner: userObj.banner,
        role: userObj.role,
        status: userObj.status,
        strike_info: userObj.strikeInfo || null,
        has_posted: Boolean(userObj.hasPosted),
        last_seen: new Date().toISOString()
    }).eq('id', userObj.id);
}

sbClient.channel('ludograd-live')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_state' }, payload => {
        const { key, data } = payload.new;
        if (key === 'posts') { posts = data; if (typeof renderPosts === 'function') renderPosts(); }
        if (key === 'chats') { chats = data; if (typeof renderChats === 'function') renderChats(); }
        if (key === 'factions') { factions = data; if (typeof renderFactions === 'function') renderFactions(); }
        if (key === 'suggestions') { suggestions = data; if (typeof renderSuggestions === 'function') renderSuggestions(); }
        if (key === 'reports') { reports = data; if (typeof renderAdminPanel === 'function') renderAdminPanel(); }
        if (key === 'logs') { adminLogs = data; if (typeof renderAdminPanel === 'function') renderAdminPanel(); }
    })
    .subscribe();

setInterval(() => {
    if (currentAuthUserId) {
        sbClient.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentAuthUserId);
    }
}, 45000);

(async function checkInitialAuth() {
    const { data } = await sbClient.auth.getSession();
    if (data && data.session && data.session.user) {
        await initCloudSession(data.session.user.id);
    }
})();
// Удаление реального аккаунта из облачной базы Supabase
async function deleteCloudAccount(targetName) {
    const targetObj = usersRegistry[targetName];
    if (!targetObj) return;

    if (targetObj.role === 'dev') {
        alert('⛔ Аккаунт Разработчика защищен от удаления.');
        return;
    }

    const isSelf = targetName === currentUser.name;
    const confirmMsg = isSelf
        ? 'Ты уверен, что хочешь НАВСЕГДА удалить свой паспорт «' + targetName + '» из Людограда? Это действие необратимо.'
        : 'Вы уверены, что хотите НАВСЕГДА удалить аккаунт жителя «' + targetName + '» из базы данных?';

    if (!confirm(confirmMsg)) return;

    // Если у аккаунта есть облачный UUID — удаляем из таблицы profiles
    if (targetObj.id && sbClient) {
        const { error } = await sbClient.from('profiles').delete().eq('id', targetObj.id);
        if (error) {
            alert('Ошибка удаления из базы: ' + error.message);
            return;
        }
    }

    // Вычеркиваем из локального реестра и из всех движений
    delete usersRegistry[targetName];
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (typeof cleanupDeletedUserFromFactions === 'function') {
        cleanupDeletedUserFromFactions(targetName);
    }

    if (isSelf) {
        await logoutUser();
    } else {
        if (typeof addAdminLog === 'function') {
            addAdminLog('🗑️ Удаление аккаунта', '#ef4444', 'Разработчик <strong>' + currentUser.name + '</strong> удалил аккаунт жителя <strong>' + targetName + '</strong> из базы.');
        }
        alert('✅ Аккаунт «' + targetName + '» удален.');
        openProfilePage();
    }
}

function deleteOwnAccount() {
    deleteCloudAccount(currentUser.name);
}
// Автоматическая отправка в облако при любом сохранении постов, чатов, движений и жалоб
const originalSetItem = localStorage.setItem.bind(localStorage);
localStorage.setItem = function(key, value) {
    originalSetItem(key, value);
    if (!currentAuthUserId || !sbClient) return;

    const cloudMap = {
        'rp_posts': 'posts',
        'rp_chats': 'chats',
        'rp_factions': 'factions',
        'rp_suggestions': 'suggestions',
        'rp_reports': 'reports',
        'rp_admin_logs': 'logs',
        'rp_guestbook': 'guestbook',
        'rp_my_dummies': 'dummies'
    };

    if (cloudMap[key]) {
        try {
            const parsedData = JSON.parse(value);
            sbClient.from('app_state')
                .upsert({ key: cloudMap[key], data: parsedData }, { onConflict: 'key' })
                .then(({ error }) => {
                    if (error) console.error('Ошибка сохранения в облако:', error.message);
                });
        } catch (e) {}
    }
};
// Безопасное обновление массивов из облака (работает даже с const)
function applyCloudStateRow(key, data) {
    if (!Array.isArray(data)) return;
    const writeLocal = typeof originalSetItem === 'function' ? originalSetItem : localStorage.setItem.bind(localStorage);

    if (key === 'posts' && typeof posts !== 'undefined' && Array.isArray(data)) {
        if (JSON.stringify(posts) !== JSON.stringify(data)) {
            if (typeof checkNewActivityForNotifications === 'function') checkNewActivityForNotifications(data);
            posts.splice(0, posts.length, ...data);
            writeLocal('rp_posts', JSON.stringify(posts));
            if (typeof renderPosts === 'function') renderPosts();
        }
    }
    if (key === 'chats' && typeof chats !== 'undefined' && Array.isArray(data)) {
        if (JSON.stringify(chats) !== JSON.stringify(data)) {
            chats.splice(0, chats.length, ...data);
            writeLocal('rp_chats', JSON.stringify(chats));
            if (typeof renderChats === 'function') renderChats();
        }
    }
    if (key === 'factions' && typeof factions !== 'undefined' && JSON.stringify(factions) !== JSON.stringify(data)) {
        factions.splice(0, factions.length, ...data);
        writeLocal('rp_factions', JSON.stringify(factions));
        if (typeof renderFactions === 'function') renderFactions();
    }
    if (key === 'suggestions' && typeof suggestions !== 'undefined' && JSON.stringify(suggestions) !== JSON.stringify(data)) {
        suggestions.splice(0, suggestions.length, ...data);
        writeLocal('rp_suggestions', JSON.stringify(suggestions));
        if (typeof renderSuggestions === 'function') renderSuggestions();
    }
    if (key === 'reports' && typeof reports !== 'undefined' && JSON.stringify(reports) !== JSON.stringify(data)) {
        reports.splice(0, reports.length, ...data);
        writeLocal('rp_reports', JSON.stringify(reports));
        if (typeof renderAdminPanel === 'function') renderAdminPanel();
    }
    if (key === 'logs' && typeof adminLogs !== 'undefined' && JSON.stringify(adminLogs) !== JSON.stringify(data)) {
        adminLogs.splice(0, adminLogs.length, ...data);
        writeLocal('rp_admin_logs', JSON.stringify(adminLogs));
        if (typeof renderAdminPanel === 'function') renderAdminPanel();
    }
        if (key === 'guestbook' && typeof guestbookEntries !== 'undefined' && JSON.stringify(guestbookEntries) !== JSON.stringify(data)) {
        guestbookEntries.splice(0, guestbookEntries.length, ...data);
        writeLocal('rp_guestbook', JSON.stringify(guestbookEntries));
        if (typeof renderGuestbook === 'function') renderGuestbook();
    }
}

// Экономная фоновая синхронизация (раз в 25 сек и только когда вкладка открыта)
setInterval(async () => {
    if (!currentAuthUserId || !sbClient || document.hidden) return;

    const { data: stateRows } = await sbClient.from('app_state').select('*');
    if (stateRows) {
        stateRows.forEach(row => applyCloudStateRow(row.key, row.data));
        const dRow = stateRows.find(r => r.key === 'dummies');
        if (dRow && dRow.data && typeof dRow.data === 'object') {
            Object.values(dRow.data).forEach(d => {
                usersRegistry[d.name] = Object.assign({}, usersRegistry[d.name], d);
            });
        }
    }

    // Не качаем тяжелые картинки (avatar, banner) в фоне — только легкие поля статуса и ролей
    const { data: allProfiles } = await sbClient
        .from('profiles')
        .select('id, name, username, bio, role, status, strike_info, has_posted, joined_date, last_seen');

    if (allProfiles) {
        let profilesChanged = false;
        allProfiles.forEach(p => {
            Object.keys(usersRegistry).forEach(existingName => {
                if (usersRegistry[existingName] && usersRegistry[existingName].id === p.id && existingName !== p.name) {
                    delete usersRegistry[existingName];
                    profilesChanged = true;
                }
            });

            const old = usersRegistry[p.name];
            if (!old || old.role !== p.role || old.status !== p.status || old.bio !== (p.bio || '') || old.username !== p.username || old.lastSeen !== p.last_seen) {
                profilesChanged = true;
            }
            usersRegistry[p.name] = Object.assign({}, old || {}, {
                id: p.id,
                name: p.name,
                username: p.username,
                bio: p.bio || '',
                role: p.role || 'user',
                status: p.status || 'active',
                strikeInfo: p.strike_info || null,
                hasPosted: Boolean(p.has_posted),
                joinedDate: p.joined_date || '17 декабря 2026 г.',
                lastSeen: p.last_seen
            });
            if (p.id === currentAuthUserId) {
                currentUser = Object.assign({}, usersRegistry[p.name]);
            }
        });

        if (profilesChanged) {
            const writeLocal = typeof originalSetItem === 'function' ? originalSetItem : localStorage.setItem.bind(localStorage);
            writeLocal('rp_users_registry', JSON.stringify(usersRegistry));
            writeLocal('rp_current_user', JSON.stringify(currentUser));
            if (typeof updateTopAvatar === 'function') updateTopAvatar();
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            if (typeof renderPosts === 'function') renderPosts();
            if (typeof renderChats === 'function') renderChats();
            if (typeof renderFactions === 'function') renderFactions();
            if (typeof renderProfile === 'function') renderProfile();
            if (typeof renderAdminPanel === 'function') renderAdminPanel();
        }
    }
}, 25000);
// Автоматическая отправка заглушек в облако при их создании или смене роли
const origSetForDummies = localStorage.setItem.bind(localStorage);
localStorage.setItem = function(key, value) {
    origSetForDummies(key, value);
    if (key === 'rp_my_dummies' && currentAuthUserId && sbClient) {
        try {
            sbClient.from('app_state').upsert({ key: 'dummies', data: JSON.parse(value) }, { onConflict: 'key' });
        } catch (e) {}
    }
};
// --- СИНХРОНИЗАЦИЯ АЧИВКИ «ЛЮБИМЕЦ АРХИТЕКТОРА» И ЦВЕТА НИКА ---
if (typeof pushProfileToCloud === 'function') {
    const origPushProfileToCloud = pushProfileToCloud;
    pushProfileToCloud = async function(profileObj) {
        await origPushProfileToCloud(profileObj);
        if (!profileObj || !profileObj.id || !sbClient) return;
        await sbClient.from('profiles').update({
            is_architect_favorite: Boolean(profileObj.isArchitectFavorite),
            custom_nick_color: profileObj.customNickColor || ''
        }).eq('id', profileObj.id);
    };
}

async function syncSpecialNickAttributesFromCloud() {
    if (!sbClient || !currentAuthUserId) return;
    const { data } = await sbClient
        .from('profiles')
        .select('id, name, is_architect_favorite, custom_nick_color');
    if (!data) return;

    let changed = false;
    data.forEach(p => {
        const u = usersRegistry[p.name];
        if (u) {
            const fav = Boolean(p.is_architect_favorite);
            const col = p.custom_nick_color || '';
            if (u.isArchitectFavorite !== fav || (u.customNickColor || '') !== col) {
                u.isArchitectFavorite = fav;
                u.customNickColor = col;
                changed = true;
            }
            if (p.id === currentAuthUserId && currentUser) {
                currentUser.isArchitectFavorite = fav;
                currentUser.customNickColor = col;
            }
        }
    });

    if (changed) {
        const writeLocal = typeof originalSetItem === 'function' ? originalSetItem : localStorage.setItem.bind(localStorage);
        writeLocal('rp_users_registry', JSON.stringify(usersRegistry));
        writeLocal('rp_current_user', JSON.stringify(currentUser));
        if (typeof renderPosts === 'function') renderPosts();
        if (typeof renderChats === 'function') renderChats();
        if (typeof renderProfile === 'function') renderProfile();
        if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    }
}

setTimeout(syncSpecialNickAttributesFromCloud, 1500);
setInterval(() => {
    if (!document.hidden) syncSpecialNickAttributesFromCloud();
}, 25000);
