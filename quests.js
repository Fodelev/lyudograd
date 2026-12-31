/* =========================================================
   ЛЮДОГРАД · ЕЖЕДНЕВНЫЕ ПОРУЧЕНИЯ УПРАВЫ (ПРЯМАЯ СИНХРОНИЗАЦИЯ)
   ========================================================= */

const DAILY_QUESTS_LIST = [
    { id: 'comments', icon: '💬', title: 'Оставь 3 комментария', target: 3, rewardOv: 10, rewardGroshi: 15 },
    { id: 'poll',     icon: '📊', title: 'Проголосуй в опросе',   target: 1, rewardOv: 10, rewardGroshi: 15 },
    { id: 'reacts',   icon: '❤️', title: 'Оцени 5 постов',        target: 5, rewardOv: 10, rewardGroshi: 15 }
];

let allDailyQuestsState = safeParse(localStorage.getItem('rp_quests')) || {};
if (!allDailyQuestsState || typeof allDailyQuestsState !== 'object' || Array.isArray(allDailyQuestsState)) {
    allDailyQuestsState = {};
}

let isQuestsSyncing = false;

function getTodayQuestKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

async function syncQuestsWithSupabase(forcePushLocal) {
    if (typeof sbClient === 'undefined' || !sbClient || isQuestsSyncing) return;
    isQuestsSyncing = true;
    try {
        if (forcePushLocal) {
            await sbClient.from('app_state').upsert({ key: 'quests', data: allDailyQuestsState }, { onConflict: 'key' });
        } else {
            const { data, error } = await sbClient.from('app_state').select('data').eq('key', 'quests').maybeSingle();
            if (!error && data && data.data && typeof data.data === 'object') {
                const remote = data.data;
                const userKey = (!isGuestUser() && currentUser && currentUser.name) ? currentUser.name : null;
                const today = getTodayQuestKey();

                if (userKey && allDailyQuestsState[userKey] && allDailyQuestsState[userKey].date === today) {
                    const loc = allDailyQuestsState[userKey];
                    const rem = remote[userKey] && remote[userKey].date === today ? remote[userKey] : null;
                    const locScore = (loc.progress?.comments || 0) + (loc.progress?.poll || 0) + (loc.progress?.reacts || 0) + Object.keys(loc.claimed || {}).length * 10;
                    const remScore = rem ? ((rem.progress?.comments || 0) + (rem.progress?.poll || 0) + (rem.progress?.reacts || 0) + Object.keys(rem.claimed || {}).length * 10) : -1;

                    if (locScore > remScore) {
                        const merged = Object.assign({}, remote, { [userKey]: loc });
                        allDailyQuestsState = merged;
                        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
                        await sbClient.from('app_state').upsert({ key: 'quests', data: allDailyQuestsState }, { onConflict: 'key' });
                        renderDailyQuestsWidget();
                        return;
                    }
                }

                if (JSON.stringify(allDailyQuestsState) !== JSON.stringify(remote)) {
                    allDailyQuestsState = Object.assign({}, remote);
                    localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
                    renderDailyQuestsWidget();
                    if (typeof renderPosts === 'function') renderPosts();
                }
            }
        }
    } catch (e) {
        console.warn('syncQuestsWithSupabase:', e);
    } finally {
        isQuestsSyncing = false;
    }
}
function getMyDailyQuestData() {
    const today = getTodayQuestKey();
    const userKey = (!isGuestUser() && currentUser && currentUser.name) ? currentUser.name : 'guest';

    const cloudRec = allDailyQuestsState[userKey];
    const legacyRec = safeParse(localStorage.getItem('rp_daily_quests_' + userKey));
    let data = cloudRec || legacyRec;

    if (!data || data.date !== today) {
        const prevBonus = Math.max(
            Number(cloudRec && cloudRec.bonusOv) || 0,
            Number(legacyRec && legacyRec.bonusOv) || 0
        );
        data = {
            date: today,
            progress: { comments: 0, poll: 0, reacts: 0 },
            claimed: {},
            bonusOv: prevBonus,
            reactedPostIds: []
        };
    }
    if (!data.progress) data.progress = { comments: 0, poll: 0, reacts: 0 };
    if (!data.claimed) data.claimed = {};
    if (!Array.isArray(data.reactedPostIds)) data.reactedPostIds = [];

    if (userKey !== 'guest' && legacyRec && legacyRec.date === today && !cloudRec) {
        allDailyQuestsState[userKey] = data;
        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
    }

    return { userKey: userKey, data: data };
}

function saveMyDailyQuestData(wrap) {
    if (wrap && wrap.userKey && wrap.userKey !== 'guest') {
        allDailyQuestsState[wrap.userKey] = wrap.data;
        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
        localStorage.setItem('rp_daily_quests_' + wrap.userKey, JSON.stringify(wrap.data));
        syncQuestsWithSupabase(true);
    }
    renderDailyQuestsWidget();
}

function advanceDailyQuest(questId, step, uniquePostId) {
    if (isGuestUser()) return;
    const wrap = getMyDailyQuestData();
    const qDef = DAILY_QUESTS_LIST.find(function (q) { return q.id === questId; });
    if (!qDef) return;

    if (uniquePostId !== undefined && uniquePostId !== null) {
        if (wrap.data.reactedPostIds.includes(uniquePostId)) return;
        wrap.data.reactedPostIds.push(uniquePostId);
    }

    const cur = Number(wrap.data.progress[questId]) || 0;
    if (cur < qDef.target) {
        wrap.data.progress[questId] = Math.min(qDef.target, cur + (step || 1));
        saveMyDailyQuestData(wrap);
        if (wrap.data.progress[questId] >= qDef.target) {
            toast('🎯 Поручение выполнено: «' + qDef.title + '»! Заберите награду на Площади.', 'success');
        }
    }
}

function claimDailyQuestReward(questId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы выполнять поручения Управы.')) return;
    const wrap = getMyDailyQuestData();
    const qDef = DAILY_QUESTS_LIST.find(function (q) { return q.id === questId; });
    if (!qDef) return;

    const cur = Number(wrap.data.progress[questId]) || 0;
    if (cur < qDef.target) { toast('Поручение ещё не выполнено!', 'warn'); return; }
    if (wrap.data.claimed[questId]) { toast('Награда уже получена сегодня.', 'info'); return; }

    wrap.data.claimed[questId] = true;
    wrap.data.bonusOv = (Number(wrap.data.bonusOv) || 0) + qDef.rewardOv;
    saveMyDailyQuestData(wrap);

    if (currentUser && usersRegistry[currentUser.name]) {
        usersRegistry[currentUser.name].questBonusOv = wrap.data.bonusOv;
        currentUser.questBonusOv = wrap.data.bonusOv;
        localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);
    }

    if (typeof grantGroshi === 'function') {
        grantGroshi(currentUser.name, qDef.rewardGroshi, 'Поручение Управы: ' + qDef.title, true);
    }

    if (typeof renderPosts === 'function') renderPosts();
    const pp = document.getElementById('profile');
    if (pp && pp.classList.contains('active') && typeof renderProfile === 'function') renderProfile();

    toast('🎁 Награда получена: +' + qDef.rewardOv + ' ОВ и +' + qDef.rewardGroshi + ' 🪙!', 'success');
}

if (typeof calculateUserInfluence === 'function') {
    const origCalcInfluenceQuests = calculateUserInfluence;
    calculateUserInfluence = function (userName) {
        const res = origCalcInfluenceQuests(userName);
        if (!res || !userName) return res;

        let bonus = 0;
        const qRecord = allDailyQuestsState[userName];
        if (qRecord && qRecord.bonusOv) {
            bonus = Number(qRecord.bonusOv) || 0;
        } else if (usersRegistry[userName] && usersRegistry[userName].questBonusOv) {
            bonus = Number(usersRegistry[userName].questBonusOv) || 0;
        }

        if (bonus > 0) {
            res.points = (Number(res.points) || 0) + bonus;
            if (typeof getRankByPoints === 'function') {
                const rInfo = getRankByPoints(res.points);
                if (rInfo) {
                    res.rankTitle = rInfo.title || res.rankTitle;
                    res.nextRankPoints = rInfo.next || res.nextRankPoints;
                }
            }
        }
        return res;
    };
}
document.addEventListener('click', function (e) {
    if (isGuestUser()) return;
    const target = e.target;
    if (!target) return;

    const reactBtn = target.closest('.reaction-btn, [onclick*="Reaction"], [onclick*="reaction"], [onclick*="reactTo"]');
    if (reactBtn) {
        const card = reactBtn.closest('.post-card');
        let postId = null;
        if (card) {
            const cBtn = card.querySelector('[onclick*="toggleComments("]');
            const m = cBtn ? String(cBtn.getAttribute('onclick')).match(/toggleComments\((\d+)\)/) : null;
            if (m) postId = Number(m[1]);
        }
        advanceDailyQuest('reacts', 1, postId || ('r_' + Date.now()));
        return;
    }

    const pollOpt = target.closest('.poll-option, [onclick*="vote"], [onclick*="Poll"]');
    if (pollOpt && !(pollOpt.id && pollOpt.id.includes('togglePollBuilder'))) {
        advanceDailyQuest('poll', 1);
        return;
    }

    const commentSendBtn = target.closest('[onclick*="addComment("]');
    if (commentSendBtn) {
        setTimeout(function () { advanceDailyQuest('comments', 1); }, 100);
    }
}, true);

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || isGuestUser()) return;
    const inp = e.target;
    if (inp && inp.classList && inp.classList.contains('comment-input') && inp.value.trim()) {
        setTimeout(function () { advanceDailyQuest('comments', 1); }, 100);
    }
}, true);

function renderDailyQuestsWidget() {
    const rightCol = document.querySelector('.feed-right-col');
    if (!rightCol) return;

    let box = document.getElementById('dailyQuestsWidgetCard');
    if (!box) {
        box = document.createElement('div');
        box.id = 'dailyQuestsWidgetCard';
        box.className = 'online-widget-card';
        box.style.marginTop = '14px';
        rightCol.appendChild(box);
    }

    box.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'online-widget-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'online-widget-title';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = '🎯 Ежедневные поручения';
    titleWrap.appendChild(titleSpan);
    head.appendChild(titleWrap);
    box.appendChild(head);

    if (isGuestUser()) {
        const hint = document.createElement('div');
        hint.className = 'muted-text';
        hint.style.cssText = 'font-size:12.5px;line-height:1.45;';
        hint.textContent = 'Войдите в паспорт, чтобы выполнять ежедневные задания и получать бонусные ОВ и гроши.';
        box.appendChild(hint);
        return;
    }

    const wrap = getMyDailyQuestData();
    const listEl = document.createElement('div');
    listEl.className = 'daily-quests-list';

    DAILY_QUESTS_LIST.forEach(function (q) {
        const cur = Math.min(q.target, Number(wrap.data.progress[q.id]) || 0);
        const isDone = cur >= q.target;
        const isClaimed = Boolean(wrap.data.claimed[q.id]);
        const pct = Math.round((cur / q.target) * 100);

        const item = document.createElement('div');
        item.className = 'daily-quest-item' + (isDone && !isClaimed ? ' ready' : '');

        const top = document.createElement('div');
        top.className = 'daily-quest-top';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'daily-quest-name';
        nameSpan.textContent = q.icon + ' ' + q.title;
        top.appendChild(nameSpan);

        if (isClaimed) {
            const doneTag = document.createElement('span');
            doneTag.className = 'quest-claimed-tag';
            doneTag.textContent = '✓ Получено';
            top.appendChild(doneTag);
        } else if (isDone) {
            const claimBtn = document.createElement('button');
            claimBtn.type = 'button';
            claimBtn.className = 'quest-claim-btn';
            claimBtn.textContent = '🎁 +' + q.rewardOv + ' ОВ';
            claimBtn.onclick = function () { claimDailyQuestReward(q.id); };
            top.appendChild(claimBtn);
        } else {
            const pill = document.createElement('span');
            pill.className = 'quest-progress-pill';
            pill.textContent = cur + ' / ' + q.target;
            top.appendChild(pill);
        }

        const sub = document.createElement('div');
        sub.className = 'daily-quest-sub';
        sub.textContent = 'Награда: +' + q.rewardOv + ' ОВ и +' + q.rewardGroshi + ' 🪙';

        const bar = document.createElement('div');
        bar.className = 'daily-quest-bar';
        const fill = document.createElement('div');
        fill.className = 'daily-quest-fill';
        fill.style.width = pct + '%';
        bar.appendChild(fill);

        item.appendChild(top);
        item.appendChild(sub);
        item.appendChild(bar);
        listEl.appendChild(item);
    });

    box.appendChild(listEl);
}

renderDailyQuestsWidget();
setTimeout(function () { syncQuestsWithSupabase(false); }, 1000);
setInterval(function () { syncQuestsWithSupabase(false); }, 8000);
