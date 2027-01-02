/* =========================================================
   ЛЮДОГРАД · ОБЛАКО (SUPABASE: АВТОРИЗАЦИЯ И СИНХРОНИЗАЦИЯ)
   ========================================================= */

const SUPABASE_URL = 'https://lyudograd.vercel.app';
const SUPABASE_KEY = 'sb_publishable_TLiIBHtxf24AhHo1-m2y-A_jXdaKlT1';

let sbClient = null;
let isCloudReady = false;
let authMode = 'login';
let currentAuthUserId = null;
let isApplyingRemote = false;
let isPublicGuestView = false;

const lastPushedJson = {};
const lastSyncedState = {};
const statePushInFlight = {};
const statePushQueued = {};

const CLOUD_STATE_KEYS = {
    rp_posts: 'posts',
    rp_chats: 'chats',
    rp_factions: 'factions',
    rp_suggestions: 'suggestions',
    rp_notifications: 'notifications',
    rp_economy: 'economy',
    rp_shop: 'shop',
    rp_court: 'court',
    rp_karma: 'karma',
    rp_workbooks: 'workbooks',
    rp_faction_hq: 'faction_hq',
    rp_quests: 'quests',
    rp_news_ticker: 'news_ticker',
    rp_black_market: 'black_market',
    rp_contracts: 'contracts',
    rp_stickers: 'stickers',
    rp_users_registry: 'users_registry',
    rp_reports: 'reports',
    rp_admin_logs: 'logs',
    rp_guestbook: 'guestbook',
    rp_chronicles: 'chronicles',
    rp_saved_posts: 'saved_posts'
};

const ALL_CLOUD_KEYS = Object.values(CLOUD_STATE_KEYS);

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
    baseData.forEach(function (item, idx) { baseMap.set(stateItemKey(item, idx), JSON.stringify(item)); });

    const localMap = new Map();
    local.forEach(function (item, idx) { localMap.set(stateItemKey(item, idx), item); });

    const cloudMap = new Map();
    cloud.forEach(function (item, idx) { cloudMap.set(stateItemKey(item, idx), item); });

    baseMap.forEach(function (_, k) {
        if (!localMap.has(k)) cloudMap.delete(k);
    });

    localMap.forEach(function (item, k) {
        const localStr = JSON.stringify(item);
        const baseStr = baseMap.get(k);
        if (baseStr === undefined || localStr !== baseStr) {
            cloudMap.set(k, item);
        }
    });

    const result = [];
    local.forEach(function (item, idx) {
        const k = stateItemKey(item, idx);
        if (cloudMap.has(k)) {
            result.push(cloudMap.get(k));
            cloudMap.delete(k);
        }
    });
    cloudMap.forEach(function (item) { result.push(item); });
    return result;
}

function writeLocalState(storageKey, data) {
    isApplyingRemote = true;
    try {
        localStorage.setItem(storageKey, JSON.stringify(data));
    } finally {
        isApplyingRemote = false;
    }
}

function setCloudStatus(text, color) {
    const el = document.getElementById('cloudSyncStatus');
    if (!el) return;
    el.textContent = text;
    if (color) el.style.color = color;
}

const lastLocalWriteTime = {};

function applyCloudStateRow(key, data, force) {
    if (!data) return;
    if (!force && lastLocalWriteTime[key] && (Date.now() - lastLocalWriteTime[key] < 4000)) return;

    if (key === 'economy' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['economy']) return;
        if (typeof economyState !== 'undefined' && JSON.stringify(economyState) !== JSON.stringify(data)) {
            economyState = Object.assign({ balances: {}, daily: {}, tx: [] }, data);
            writeLocalState('rp_economy', economyState);
            if (typeof updateTopWalletBadge === 'function') updateTopWalletBadge();
            const ep = document.getElementById('economy');
            if (ep && ep.classList.contains('active') && typeof renderEconomyPage === 'function') renderEconomyPage();
            if (typeof renderWalletInProfileMenu === 'function') renderWalletInProfileMenu();
        }
        return;
    }

    if (key === 'shop' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['shop']) return;
        if (typeof shopState !== 'undefined' && JSON.stringify(shopState) !== JSON.stringify(data)) {
            shopState = Object.assign({ titles: {}, frames: {}, pinnedPost: null, newspaperThemes: {} }, data);
            writeLocalState('rp_shop', shopState);
            if (typeof renderPosts === 'function') renderPosts();
            const sp = document.getElementById('shop');
            if (sp && sp.classList.contains('active') && typeof refreshShopWidgets === 'function') refreshShopWidgets();
        }
        return;
    }

    if (key === 'court' && typeof data === 'object' && !Array.isArray(data)) {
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

    if (key === 'karma' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['karma']) return;
        if (typeof karmaVotesState !== 'undefined' && JSON.stringify(karmaVotesState) !== JSON.stringify(data)) {
            karmaVotesState = Object.assign({}, data);
            writeLocalState('rp_karma', karmaVotesState);
            const pp = document.getElementById('profile');
            if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
        }
        return;
    }

    if (key === 'workbooks' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['workbooks']) return;
        if (typeof userWorkbooksState !== 'undefined' && JSON.stringify(userWorkbooksState) !== JSON.stringify(data)) {
            userWorkbooksState = Object.assign({}, data);
            writeLocalState('rp_workbooks', userWorkbooksState);
        }
        return;
    }

    if (key === 'faction_hq' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['faction_hq']) return;
        if (typeof factionHqState !== 'undefined' && JSON.stringify(factionHqState) !== JSON.stringify(data)) {
            factionHqState = Object.assign({}, data);
            writeLocalState('rp_faction_hq', factionHqState);
            if (typeof activeHqFactionId !== 'undefined' && activeHqFactionId && typeof renderFactionHqModal === 'function') {
                renderFactionHqModal();
            }
            if (typeof renderFactions === 'function') renderFactions();
        }
        return;
    }

    if (key === 'quests' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['quests']) return;
        if (typeof allDailyQuestsState !== 'undefined' && JSON.stringify(allDailyQuestsState) !== JSON.stringify(data)) {
            allDailyQuestsState = Object.assign({}, data);
            writeLocalState('rp_quests', allDailyQuestsState);
            if (typeof renderDailyQuestsWidget === 'function') renderDailyQuestsWidget();
            if (typeof renderPosts === 'function') renderPosts();
        }
        return;
    }

    if (key === 'news_ticker' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['news_ticker']) return;
        if (typeof newsTickerState !== 'undefined' && JSON.stringify(newsTickerState) !== JSON.stringify(data)) {
            newsTickerState = Object.assign({ mskDay: '', items: [] }, data);
            writeLocalState('rp_news_ticker', newsTickerState);
            if (typeof renderNewsTicker === 'function') renderNewsTicker();
        }
        return;
    }

    if (key === 'black_market' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['black_market']) return;
        if (typeof blackMarketState !== 'undefined' && JSON.stringify(blackMarketState) !== JSON.stringify(data)) {
            blackMarketState = Object.assign({ keys: {}, shields: {}, wiretapCooldowns: {} }, data);
            writeLocalState('rp_black_market', blackMarketState);
            if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
        }
        return;
    }

    if (key === 'contracts' && Array.isArray(data)) {
        if (!force && statePushInFlight['contracts']) return;
        const merged = mergeCloudArrayWithLocal(data, contractsList, lastSyncedState['contracts']);
        if (JSON.stringify(contractsList) !== JSON.stringify(merged)) {
            contractsList = merged;
            lastSyncedState['contracts'] = cloneJson(merged);
            writeLocalState('rp_contracts', contractsList);
            if (typeof refreshBlackMarketUI === 'function') refreshBlackMarketUI();
        }
        return;
    }

    if (key === 'stickers' && Array.isArray(data)) {
        if (!force && statePushInFlight['stickers']) return;
        const merged = mergeCloudArrayWithLocal(data, cityStickersPack, lastSyncedState['stickers']);
        if (JSON.stringify(cityStickersPack) !== JSON.stringify(merged)) {
            cityStickersPack = merged;
            lastSyncedState['stickers'] = cloneJson(merged);
            writeLocalState('rp_stickers', cityStickersPack);
            if (typeof renderCityStickersGrid === 'function') renderCityStickersGrid();
            if (typeof applyStickersToMessagesAndPosts === 'function') applyStickersToMessagesAndPosts();
        }
        return;
    }

    if (key === 'users_registry' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['users_registry']) return;
        if (typeof usersRegistry === 'object') {
            let changed = false;
            Object.keys(data).forEach(function (uName) {
                const incoming = data[uName];
                if (!incoming || typeof incoming !== 'object') return;
                const prev = usersRegistry[uName] || {};
                const bestSeen = (prev.lastSeen && incoming.lastSeen)
                    ? (new Date(prev.lastSeen) > new Date(incoming.lastSeen) ? prev.lastSeen : incoming.lastSeen)
                    : (incoming.lastSeen || prev.lastSeen || null);
                const mergedUser = Object.assign({}, prev, incoming, { lastSeen: bestSeen });
                if (JSON.stringify(prev) !== JSON.stringify(mergedUser)) {
                    usersRegistry[uName] = mergedUser;
                    if (typeof currentUser !== 'undefined' && currentUser && currentUser.name === uName) {
                        Object.assign(currentUser, mergedUser);
                        writeLocalState('rp_current_user', currentUser);
                    }
                    changed = true;
                }
            });
            if (changed) {
                writeLocalState('rp_users_registry', usersRegistry);
                if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
                if (typeof renderPosts === 'function') renderPosts();
                if (typeof renderChats === 'function') renderChats();
                const pp = document.getElementById('profile');
                if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();
            }
        }
        return;
    }

    if (key === 'notifications' && Array.isArray(data)) {
        if (!force && statePushInFlight['notifications']) return;
        if (typeof notifications !== 'undefined' && JSON.stringify(notifications) !== JSON.stringify(data)) {
            notifications = cloneJson(data);
            lastSyncedState['notifications'] = cloneJson(data);
            writeLocalState('rp_notifications', notifications);
            if (typeof renderNotifications === 'function') renderNotifications();
        }
        return;
    }

    if (!Array.isArray(data)) return;

    if (key === 'posts') {
        if (!force && statePushInFlight['posts']) return;
        if (JSON.stringify(posts) !== JSON.stringify(data)) {
            if (typeof checkNewActivityForNotifications === 'function') {
                try { checkNewActivityForNotifications(data); } catch (e) {}
            }
            posts = cloneJson(data);
            lastSyncedState['posts'] = cloneJson(data);
            writeLocalState('rp_posts', posts);
            if (typeof renderPosts === 'function') renderPosts();
        }
    } else if (key === 'chats') {
        if (!force && statePushInFlight['chats']) return;
        if (JSON.stringify(chats) !== JSON.stringify(data)) {
            chats = cloneJson(data);
            lastSyncedState['chats'] = cloneJson(data);
            writeLocalState('rp_chats', chats);
            if (typeof renderChats === 'function') renderChats();
        }
    } else if (key === 'factions') {
        if (!force && statePushInFlight['factions']) return;
        if (JSON.stringify(factions) !== JSON.stringify(data)) {
            factions = cloneJson(data);
            lastSyncedState['factions'] = cloneJson(data);
            writeLocalState('rp_factions', factions);
            if (typeof renderFactions === 'function') renderFactions();
        }
    } else if (key === 'suggestions') {
        if (!force && statePushInFlight['suggestions']) return;
        if (JSON.stringify(suggestions) !== JSON.stringify(data)) {
            suggestions = cloneJson(data);
            lastSyncedState['suggestions'] = cloneJson(data);
            writeLocalState('rp_suggestions', suggestions);
            if (typeof renderSuggestions === 'function') renderSuggestions();
            if (typeof hasAdminRole === 'function' && hasAdminRole() && typeof renderAdminSuggestionsTab === 'function') {
                renderAdminSuggestionsTab();
            }
        }
    } else if (key === 'reports') {
        if (!force && statePushInFlight['reports']) return;
        if (typeof reports !== 'undefined' && JSON.stringify(reports) !== JSON.stringify(data)) {
            reports = cloneJson(data);
            lastSyncedState['reports'] = cloneJson(data);
            writeLocalState('rp_reports', reports);
            if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();
            if (typeof renderReportsTab === 'function') renderReportsTab();
        }
    } else if (key === 'logs') {
        if (!force && statePushInFlight['logs']) return;
        if (typeof adminLogs !== 'undefined' && JSON.stringify(adminLogs) !== JSON.stringify(data)) {
            adminLogs = cloneJson(data);
            lastSyncedState['logs'] = cloneJson(data);
            writeLocalState('rp_admin_logs', adminLogs);
            if (typeof renderLogsTab === 'function') renderLogsTab();
        }
    } else if (key === 'guestbook') {
        if (!force && statePushInFlight['guestbook']) return;
        if (typeof guestbookEntries !== 'undefined' && JSON.stringify(guestbookEntries) !== JSON.stringify(data)) {
            guestbookEntries = cloneJson(data);
            lastSyncedState['guestbook'] = cloneJson(data);
            writeLocalState('rp_guestbook', guestbookEntries);
            if (typeof renderGuestbook === 'function') renderGuestbook(viewingUserName);
        }
    } else if (key === 'chronicles') {
        if (!force && statePushInFlight['chronicles']) return;
        if (typeof chroniclesList !== 'undefined' && JSON.stringify(chroniclesList) !== JSON.stringify(data)) {
            chroniclesList = cloneJson(data);
            lastSyncedState['chronicles'] = cloneJson(data);
            writeLocalState('rp_chronicles', chroniclesList);
            if (document.getElementById('chroniclesModal') && typeof renderChroniclesModalBody === 'function') {
                renderChroniclesModalBody();
            }
        }
    } else if (key === 'saved_posts') {
        if (!force && statePushInFlight['saved_posts']) return;
        if (typeof savedPostIds !== 'undefined' && JSON.stringify(savedPostIds) !== JSON.stringify(data)) {
            savedPostIds = cloneJson(data);
            lastSyncedState['saved_posts'] = cloneJson(data);
            writeLocalState('rp_saved_posts', savedPostIds);
            if (typeof updateBookmarksBadge === 'function') updateBookmarksBadge();
            if (typeof renderPosts === 'function') renderPosts();
        }
    }
}

async function pushStateToCloud(key, data) {
    if (!sbClient || !isCloudReady || isApplyingRemote) return;
    if (statePushInFlight[key]) {
        statePushQueued[key] = cloneJson(data);
        return;
    }

    statePushInFlight[key] = true;
    setCloudStatus('⏳ Сохранение...', '#fbbf24');

    try {
        let payloadToWrite = cloneJson(data);

        if (Array.isArray(payloadToWrite)) {
            const { data: remoteRow } = await sbClient.from('app_state').select('data').eq('key', key).maybeSingle();
            if (remoteRow && Array.isArray(remoteRow.data)) {
                payloadToWrite = mergeCloudArrayWithLocal(remoteRow.data, payloadToWrite, lastSyncedState[key]);
            }
        }

        const serialized = JSON.stringify(payloadToWrite);
        if (lastPushedJson[key] === serialized) {
            statePushInFlight[key] = false;
            setCloudStatus('🟢 Облако подключено', '#4ade80');
            return;
        }

        const { error } = await sbClient.from('app_state')
            .upsert({ key: key, data: payloadToWrite }, { onConflict: 'key' });

        if (!error) {
            lastPushedJson[key] = serialized;
            if (Array.isArray(payloadToWrite)) {
                lastSyncedState[key] = cloneJson(payloadToWrite);
                applyCloudStateRow(key, payloadToWrite, true);
            }
            setCloudStatus('🟢 Облако подключено', '#4ade80');
        } else {
            console.warn('pushStateToCloud error:', key, error.message);
            setCloudStatus('🟡 Ошибка синхронизации', '#fbbf24');
        }
    } catch (e) {
        console.warn('pushStateToCloud exception:', key, e);
    } finally {
        statePushInFlight[key] = false;
        if (statePushQueued[key] !== undefined) {
            const nextData = statePushQueued[key];
            delete statePushQueued[key];
            pushStateToCloud(key, nextData);
        }
    }
}

async function pullAllCloudState(force) {
    if (!sbClient) return;
    try {
        const { data: rows, error } = await sbClient.from('app_state')
            .select('key, data')
            .in('key', ALL_CLOUD_KEYS);
        if (error || !Array.isArray(rows)) return;

        rows.forEach(function (row) {
            if (!row || !row.key) return;
            lastPushedJson[row.key] = JSON.stringify(row.data);
            applyCloudStateRow(row.key, row.data, Boolean(force));
        });
        setCloudStatus('🟢 Облако подключено', '#4ade80');
    } catch (e) {
        console.warn('pullAllCloudState:', e);
    }
}

function subscribeToCloudRealtime() {
    if (!sbClient) return;
    try {
        sbClient.channel('lyudograd-state-sync')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'app_state' }, function (payload) {
                const row = payload && payload.new;
                if (!row || !row.key || !ALL_CLOUD_KEYS.includes(row.key)) return;
                lastPushedJson[row.key] = JSON.stringify(row.data);
                applyCloudStateRow(row.key, row.data, false);
            })
            .subscribe();
    } catch (e) {
        console.warn('subscribeToCloudRealtime:', e);
    }
}

const ATTACHMENTS_BUCKET = 'attachments';

function isImageMime(mime) {
    return /^image\/(png|jpeg|jpg|gif|webp|avif)$/i.test(mime || '');
}

async function uploadMediaToCloudStorage(dataUrl, folder) {
    if (!sbClient) return dataUrl;
    try {
        const parts = String(dataUrl).split(',');
        if (parts.length < 2) return dataUrl;
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
        const ext = mime.split('/')[1] || 'webp';
        const bin = atob(parts[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const blob = new Blob([arr], { type: mime });

        const path = (folder || 'media') + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;
        const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).upload(path, blob, { contentType: mime, upsert: true });
        if (error) return dataUrl;

        const { data: pub } = sbClient.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
        return (pub && pub.publicUrl) ? pub.publicUrl : dataUrl;
    } catch (e) {
        return dataUrl;
    }
}

async function uploadAttachmentToCloud(file) {
    if (!sbClient || !file) throw new Error('Нет подключения к облаку');
    const fileName = file.name || 'file';
    const mime = file.type || 'application/octet-stream';
    const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : 'bin';
    const path = 'files/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;

    const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).upload(path, file, { contentType: mime, upsert: false });
    if (error) throw error;

    const { data: pub } = sbClient.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
    return {
        id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
        name: fileName,
        url: pub && pub.publicUrl ? pub.publicUrl : '',
        path: path,
        mime: mime,
        isImage: isImageMime(mime),
        size: file.size || 0
    };
}

async function uploadAttachmentFiles(fileList, onEachDone) {
    const files = Array.from(fileList || []);
    for (let i = 0; i < files.length; i++) {
        try {
            const att = await uploadAttachmentToCloud(files[i]);
            if (typeof onEachDone === 'function') onEachDone(att);
        } catch (e) {
            toast('Не удалось прикрепить «' + ((files[i] && files[i].name) || 'файл') + '»', 'error');
        }
    }
}

async function deleteAttachmentsFromCloud(attachments) {
    if (!sbClient || !Array.isArray(attachments)) return;
    const paths = attachments.map(function (a) { return a && a.path; }).filter(Boolean);
    if (paths.length === 0) return;
    try {
        await sbClient.storage.from(ATTACHMENTS_BUCKET).remove(paths);
    } catch (e) {
        console.warn('deleteAttachmentsFromCloud:', e);
    }
}

function forceRenderAllSyncedViews() {
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderChats === 'function') renderChats();
    if (typeof renderFactions === 'function') renderFactions();
    if (typeof renderSuggestions === 'function') renderSuggestions();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    if (typeof renderNewsTicker === 'function') renderNewsTicker();
    if (typeof renderDailyQuestsWidget === 'function') renderDailyQuestsWidget();
    if (typeof renderNotifications === 'function') renderNotifications();
    if (typeof updateAdminBadgeCount === 'function') updateAdminBadgeCount();
    const ap = document.getElementById('adminPanel');
    if (ap && ap.classList.contains('active') && typeof renderAdminPanel === 'function') renderAdminPanel();
}

async function initCloudSync() {
    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
        setCloudStatus('🔴 Локальный режим', '#f87171');
        return;
    }

    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    isCloudReady = true;

    await pullAllCloudState(true);
    await syncProfilesLastSeenFromCloud();
    await updateMyLastSeenInCloud();
    forceRenderAllSyncedViews();

    setTimeout(async function () {
        await pullAllCloudState(true);
        await syncProfilesLastSeenFromCloud();
        forceRenderAllSyncedViews();
    }, 2500);

    setInterval(function () {
        if (document.hidden) return;
        pullAllCloudState(false);
        updateMyLastSeenInCloud();
        syncProfilesLastSeenFromCloud();
    }, 25000);
}

async function updateMyLastSeenInCloud() {
    if (!sbClient || typeof currentUser === 'undefined' || !currentUser || !currentUser.name || currentUser.name === 'Гость') return;
    const nowIso = new Date().toISOString();
    currentUser.lastSeen = nowIso;
    if (typeof usersRegistry === 'object') {
        if (!usersRegistry[currentUser.name]) {
            usersRegistry[currentUser.name] = { name: currentUser.name, role: currentUser.role || 'user', status: 'active' };
        }
        usersRegistry[currentUser.name].lastSeen = nowIso;
        writeLocalState('rp_users_registry', usersRegistry);
        if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    }
    if (currentUser.id) {
        try {
            await sbClient.from('profiles').update({ last_seen: nowIso }).eq('id', currentUser.id);
        } catch (e) {}
    }
    if (typeof pushStateToCloud === 'function' && typeof usersRegistry === 'object') {
        pushStateToCloud('users_registry', usersRegistry);
    }
}

async function syncProfilesLastSeenFromCloud() {
    if (!sbClient || typeof usersRegistry !== 'object') return;
    try {
        const { data, error } = await sbClient.from('profiles').select('*');
        if (error || !Array.isArray(data)) return;
        let changed = false;
        data.forEach(function (row) {
            if (!row || !row.name) return;
            const prev = usersRegistry[row.name] || {};
            const cloudSeen = row.lastSeen || row.last_seen || prev.lastSeen || null;
            const bestSeen = (prev.lastSeen && cloudSeen)
                ? (new Date(prev.lastSeen) > new Date(cloudSeen) ? prev.lastSeen : cloudSeen)
                : (cloudSeen || prev.lastSeen || null);

            if (prev.lastSeen !== bestSeen || prev.status !== (row.status || prev.status) || prev.role !== (row.role || prev.role)) {
                usersRegistry[row.name] = Object.assign({}, prev, {
                    id: row.id || prev.id,
                    name: row.name,
                    username: row.username || prev.username,
                    bio: row.bio !== undefined ? row.bio : prev.bio,
                    avatar: row.avatar !== undefined ? row.avatar : prev.avatar,
                    banner: row.banner !== undefined ? row.banner : prev.banner,
                    role: row.role || prev.role || 'user',
                    status: row.status || prev.status || 'active',
                    lastSeen: bestSeen
                });
                changed = true;
            }
        });
        if (changed) {
            writeLocalState('rp_users_registry', usersRegistry);
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
        }
    } catch (e) {}
}

let lastActivityPingTs = 0;
document.addEventListener('click', function () {
    if (Date.now() - lastActivityPingTs > 15000) {
        lastActivityPingTs = Date.now();
        updateMyLastSeenInCloud();
    }
});

initCloudSync();

(function hookLocalStorageToCloud() {
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (storageKey, value) {
        origSetItem(storageKey, value);
        if (isApplyingRemote) return;
        const cloudKey = CLOUD_STATE_KEYS[storageKey];
        if (!cloudKey) return;
        lastLocalWriteTime[cloudKey] = Date.now();
        try {
            const parsed = JSON.parse(value);
            pushStateToCloud(cloudKey, parsed);
        } catch (e) {}
    };
})();

// ---------- АВТОРИЗАЦИЯ И ПРОФИЛИ В SUPABASE ----------
function loginToInternalEmail(login) {
    const clean = String(login || '').trim().toLowerCase();
    return clean.includes('@') ? clean : (clean + '@gmail.com');
}

function showAuthError(msg) {
    const errEl = document.getElementById('authErrorMsg');
    if (!errEl) return;
    if (!msg) {
        errEl.style.display = 'none';
        errEl.textContent = '';
    } else {
        errEl.style.display = 'block';
        errEl.textContent = msg;
    }
}

function openAuthModal(mode) {
    const scr = document.getElementById('authScreen');
    if (!scr) return;
    showAuthError('');
    switchAuthMode(mode || 'login');
    scr.classList.remove('hidden');
    const firstInp = (mode === 'register')
        ? document.getElementById('authDisplayName')
        : document.getElementById('authLoginInput');
    if (firstInp) setTimeout(function () { firstInp.focus(); }, 50);
}

function closeAuthModal() {
    const scr = document.getElementById('authScreen');
    if (scr) scr.classList.add('hidden');
    showAuthError('');
}

function switchAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    showAuthError('');
    const tabL = document.getElementById('authTabLogin');
    const tabR = document.getElementById('authTabRegister');
    const nameGrp = document.getElementById('authNameGroup');
    const subBtn = document.getElementById('authSubmitBtn');
    if (tabL) tabL.classList.toggle('active', authMode === 'login');
    if (tabR) tabR.classList.toggle('active', authMode === 'register');
    if (nameGrp) nameGrp.style.display = authMode === 'register' ? 'block' : 'none';
    if (subBtn) subBtn.textContent = authMode === 'register' ? 'Получить паспорт и войти' : 'Войти в город';
}

async function submitAuth() {
    if (!sbClient) {
        showAuthError('Облако ещё подключается, попробуйте через секунду.');
        return;
    }
    const loginVal = (document.getElementById('authLoginInput') || {}).value || '';
    const passVal = (document.getElementById('authPasswordInput') || {}).value || '';
    const nameVal = (document.getElementById('authDisplayName') || {}).value || '';

    const cleanLogin = loginVal.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanLogin)) {
        showAuthError('Логин: 3–24 символа (латинские буквы, цифры или _).');
        return;
    }
    if (passVal.length < 6) {
        showAuthError('Пароль должен содержать минимум 6 символов.');
        return;
    }

    const email = loginToInternalEmail(cleanLogin);
    const subBtn = document.getElementById('authSubmitBtn');
    if (subBtn) subBtn.disabled = true;
    showAuthError('');

    try {
        if (authMode === 'register') {
            const displayName = nameVal.trim();
            if (!displayName || displayName.length > 30) {
                showAuthError('Укажите имя персонажа (от 1 до 30 символов).');
                return;
            }
            if (typeof isProtectedName === 'function' && isProtectedName(displayName)) {
                showAuthError('Это имя зарезервировано городом.');
                return;
            }
            if (Object.values(usersRegistry).some(function (u) {
                return u && String(u.name).toLowerCase() === displayName.toLowerCase();
            })) {
                showAuthError('Житель с таким именем уже существует!');
                return;
            }

            const { data: signUpData, error: signUpErr } = await sbClient.auth.signUp({
                email: email,
                password: passVal
            });
            if (signUpErr) {
                showAuthError(signUpErr.message.includes('already') ? 'Этот логин уже занят!' : signUpErr.message);
                return;
            }

            const uid = signUpData && signUpData.user ? signUpData.user.id : ('u_' + Date.now());
            const newProfile = normalizeUser({
                id: uid,
                name: displayName,
                username: generateUniqueUsername(cleanLogin),
                bio: 'Житель города абсолютного безумия.',
                role: 'user',
                status: 'active',
                joinedDate: formatJoinDate(),
                lastSeen: new Date().toISOString()
            }, displayName);

            await sbClient.from('profiles').upsert({
                id: uid,
                name: newProfile.name,
                username: newProfile.username,
                bio: newProfile.bio,
                role: newProfile.role,
                status: newProfile.status,
                joined_date: newProfile.joinedDate,
                last_seen: newProfile.lastSeen
            });

            currentUser = newProfile;
            usersRegistry[newProfile.name] = newProfile;
            localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
            if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);

            closeAuthModal();
            updateTopAvatar();
            if (typeof renderPosts === 'function') renderPosts();
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            if (typeof renderNotifications === 'function') renderNotifications();
            if (typeof renderWalletInProfileMenu === 'function') renderWalletInProfileMenu();
            toast('🎉 Добро пожаловать в Людоград, ' + newProfile.name + '!', 'success');
        } else {
            const { data: signInData, error: signInErr } = await sbClient.auth.signInWithPassword({
                email: email,
                password: passVal
            });
            if (signInErr) {
                const msg = String(signInErr.message || '');
                if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('CLOSED')) {
                    showAuthError('Нет связи с сервером облака (провайдер блокирует Supabase — попробуйте включить VPN).');
                } else {
                    showAuthError('Неверный логин или пароль.');
                }
                return;
            }

            const uid = signInData && signInData.user ? signInData.user.id : null;
            let row = null;
            if (uid) {
                const res = await sbClient.from('profiles').select('*').eq('id', uid).maybeSingle();
                row = res.data;
            }

            const loadedName = (row && row.name) || cleanLogin;
            const prevReg = usersRegistry[loadedName] || {};
            const restored = normalizeUser(Object.assign({}, prevReg, {
                id: uid || prevReg.id,
                name: loadedName,
                username: (row && row.username) || prevReg.username || cleanLogin,
                bio: (row && row.bio !== undefined) ? row.bio : (prevReg.bio || ''),
                avatar: (row && row.avatar) || prevReg.avatar || '',
                banner: (row && row.banner) || prevReg.banner || '',
                role: (row && row.role) || prevReg.role || 'user',
                status: (row && row.status) || prevReg.status || 'active',
                joinedDate: (row && (row.joined_date || row.joinedDate)) || prevReg.joinedDate || '17 декабря 2026 г.',
                lastSeen: new Date().toISOString()
            }), loadedName);

            currentUser = restored;
            usersRegistry[restored.name] = restored;
            localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
            if (restored.role === 'dev' || restored.role === 'admin') {
                localStorage.setItem('rp_master_staff', JSON.stringify(restored));
            }
            updateMyLastSeenInCloud();

            closeAuthModal();
            updateTopAvatar();
            if (typeof renderPosts === 'function') renderPosts();
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            if (typeof refreshShopWidgets === 'function') refreshShopWidgets();
            if (typeof renderNotifications === 'function') renderNotifications();
            if (typeof renderWalletInProfileMenu === 'function') renderWalletInProfileMenu();
            toast('👋 С возвращением в Людоград, ' + restored.name + '!', 'success');
        }
    } catch (e) {
        showAuthError('Ошибка входа: ' + (e && e.message ? e.message : e));
    } finally {
        if (subBtn) subBtn.disabled = false;
    }
}

async function logoutUser() {
    if (sbClient && currentUser && currentUser.name && currentUser.name !== 'Гость') {
        await updateMyLastSeenInCloud();
        try { await sbClient.auth.signOut(); } catch (e) {}
    }
    localStorage.removeItem('rp_master_staff');
    currentUser = createGuestUser();
    viewingUserName = currentUser.name;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));

    const menu = document.getElementById('topProfileDropdown');
    if (menu) menu.classList.remove('open');

    updateTopAvatar();
    if (typeof openTab === 'function') openTab('feed');
    if (typeof renderPosts === 'function') renderPosts();
    if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
    if (typeof renderNotifications === 'function') renderNotifications();
    toast('Вы вышли из аккаунта.', 'info');
}

async function pushProfileToCloud(userObj) {
    if (!sbClient || !userObj) return;
    if (typeof pushStateToCloud === 'function' && typeof usersRegistry === 'object') {
        pushStateToCloud('users_registry', usersRegistry);
    }
    if (!userObj.id) return;
    try {
        await sbClient.from('profiles').upsert({
            id: userObj.id,
            name: userObj.name,
            username: userObj.username,
            bio: userObj.bio || '',
            avatar: userObj.avatar || '',
            banner: userObj.banner || '',
            role: userObj.role || 'user',
            status: userObj.status || 'active',
            last_seen: userObj.lastSeen || new Date().toISOString()
        }, { onConflict: 'id' });
    } catch (e) {}
}

async function uploadProfileImageToCloud(file, type) {
    if (!sbClient || !file) throw new Error('Нет подключения к облаку');
    const ext = (file.name || 'img.png').split('.').pop().toLowerCase();
    const path = 'profiles/' + (type || 'avatar') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '.' + ext;
    const { error } = await sbClient.storage.from(ATTACHMENTS_BUCKET).upload(path, file, { contentType: file.type, upsert: true });
    if (error) throw error;
    const { data: pub } = sbClient.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
    return { url: pub && pub.publicUrl ? pub.publicUrl : '' };
}

async function deleteOwnAccount() {
    if (isGuestUser() || !currentUser || !currentUser.id) return;
    if (!confirm('Удалить ваш аккаунт и паспорт навсегда?')) return;
    const targetName = currentUser.name;
    try {
        await sbClient.from('profiles').delete().eq('id', currentUser.id);
    } catch (e) {}
    delete usersRegistry[targetName];
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);
    if (typeof cleanupDeletedUserFromFactions === 'function') cleanupDeletedUserFromFactions(targetName);
    await logoutUser();
    toast('Ваш аккаунт удалён.', 'info');
}

async function deleteCloudAccount(targetName) {
    if (!isDev() || !targetName || isProtectedUser(targetName)) return;
    if (!confirm('Удалить аккаунт жителя «' + targetName + '» навсегда?')) return;
    const u = usersRegistry[targetName];
    if (u && u.id && sbClient) {
        try { await sbClient.from('profiles').delete().eq('id', u.id); } catch (e) {}
    }
    delete usersRegistry[targetName];
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);
    if (typeof cleanupDeletedUserFromFactions === 'function') cleanupDeletedUserFromFactions(targetName);
    if (typeof openTab === 'function') openTab('feed');
    toast('Аккаунт жителя «' + targetName + '» удалён.', 'success');
}