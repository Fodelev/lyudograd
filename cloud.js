/* =========================================================
   ЛЮДОГРАД · ОБЛАКО (SUPABASE: АВТОРИЗАЦИЯ И СИНХРОНИЗАЦИЯ)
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
const lastSyncedState = {};
const statePushInFlight = {};
const statePushQueued = {};

const CLOUD_STATE_KEYS = {
    rp_posts: 'posts',
    rp_chats: 'chats',
    rp_factions: 'factions',
    rp_suggestions: 'suggestions',
    rp_users_registry: 'users_registry',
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
    rp_users_registry: 'users_registry'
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

    // Удаляем из облачной копии то, что было в прошлой синхронизации, но удалено локально
    baseMap.forEach(function (_, k) {
        if (!localMap.has(k)) {
            cloudMap.delete(k);
        }
    });

    // Обновляем изменённые и добавляем новые локальные элементы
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
    cloudMap.forEach(function (item) {
        result.push(item);
    });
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

    if (key === 'users_registry' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['users_registry']) return;
        const merged = Object.assign({}, usersRegistry, data);
        if (JSON.stringify(usersRegistry) !== JSON.stringify(merged)) {
            usersRegistry = merged;
            writeLocalState('rp_users_registry', usersRegistry);
            if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            if (typeof renderDailyQuestsWidget === 'function') renderDailyQuestsWidget();
        }
        return;
    }

    if (key === 'economy' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['economy']) return;
        if (typeof economyState !== 'undefined' && JSON.stringify(economyState) !== JSON.stringify(data)) {
            economyState = Object.assign({ balances: {}, lastAllowance: {}, transactions: [] }, data);
            writeLocalState('rp_economy', economyState);
            if (typeof updateTopWalletBadge === 'function') updateTopWalletBadge();
            const ep = document.getElementById('economy');
            if (ep && ep.classList.contains('active') && typeof renderEconomyPage === 'function') renderEconomyPage();
        }
        return;
    }

    if (key === 'shop' && typeof data === 'object' && !Array.isArray(data)) {
        if (!force && statePushInFlight['shop']) return;
        if (typeof shopState !== 'undefined' && JSON.stringify(shopState) !== JSON.stringify(data)) {
            shopState = Object.assign({ titles: {}, frames: {}, pinnedPost: null }, data);
            writeLocalState('rp_shop', shopState);
            if (typeof renderPosts === 'function') renderPosts();
            const sp = document.getElementById('shop');
            if (sp && sp.classList.contains('active') && typeof renderShopPage === 'function') renderShopPage();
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
                if (prev.lastSeen !== bestSeen || !prev.name) {
                    usersRegistry[uName] = Object.assign({}, prev, incoming, { lastSeen: bestSeen });
                    changed = true;
                }
            });
            if (changed) {
                writeLocalState('rp_users_registry', usersRegistry);
                if (typeof renderOnlineWidget === 'function') renderOnlineWidget();
            }
        }
        return;
    }

    if (!Array.isArray(data)) return;

    if (key === 'posts') {
        if (!force && statePushInFlight['posts']) return;
        if (JSON.stringify(posts) !== JSON.stringify(data)) {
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
        }
    } else if (key === 'notifications') {
        if (!force && statePushInFlight['notifications']) return;
        if (typeof notificationsList !== 'undefined' && JSON.stringify(notificationsList) !== JSON.stringify(data)) {
            notificationsList = cloneJson(data);
            lastSyncedState['notifications'] = cloneJson(data);
            writeLocalState('rp_notifications', notificationsList);
            if (typeof updateNotifBadge === 'function') updateNotifBadge();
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

        const { error } = await sbClient.from('app_state').update({ data: payloadToWrite }).eq('key', key);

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
        const { data: rows, error } = await sbClient.from('app_state').select('key, data').in('key', ALL_CLOUD_KEYS);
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
    subscribeToCloudRealtime();

    setInterval(function () {
        if (document.hidden) return;
        updateMyLastSeenInCloud();
        syncProfilesLastSeenFromCloud();
    }, 45000);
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
    try {
        await sbClient.from('profiles').update({ last_seen: nowIso }).eq('name', currentUser.name);
    } catch (e) {}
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
