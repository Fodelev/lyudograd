/* =========================================================
   ЛЮДОГРАД · ЕЖЕДНЕВНЫЕ ПОРУЧЕНИЯ УПРАВЫ (ПОЛНАЯ СИНХРОНИЗАЦИЯ)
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

function getTodayQuestKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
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

    // Если подхватили старый локальный прогресс, которого ещё нет в облаке — сразу пушим в Supabase!
    if (userKey !== 'guest' && legacyRec && legacyRec.date === today && !cloudRec) {
        allDailyQuestsState[userKey] = data;
        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
        setTimeout(function () {
            if (typeof pushStateToCloud === 'function') pushStateToCloud('quests', allDailyQuestsState);
        }, 800);
    }

    return { userKey: userKey, data: data };
}

function saveMyDailyQuestData(wrap) {
    if (wrap && wrap.userKey && wrap.userKey !== 'guest') {
        allDailyQuestsState[wrap.userKey] = wrap.data;
        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
        localStorage.setItem('rp_daily_quests_' + wrap.userKey, JSON.stringify(wrap.data));
        if (typeof pushStateToCloud === 'function') {
            pushStateToCloud('quests', allDailyQuestsState);
        }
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

    if (isGuestUser()) {
        box.innerHTML =
            '<div class="online-widget-head">' +
                '<div class="online-widget-title"><span>🎯 Ежедневные поручения</span></div>' +
            '</div>' +
            '<div class="muted-text" style="font-size:12.5px;line-height:1.45;">Войдите в паспорт, чтобы выполнять ежедневные задания и получать бонусные ОВ и гроши.</div>';
        return;
    }

    const wrap = getMyDailyQuestData();
    const rowsHTML = DAILY_QUESTS_LIST.map(function (q) {
        const cur = Math.min(q.target, Number(wrap.data.progress[q.id]) || 0);
        const isDone = cur >= q.target;
        const isClaimed = Boolean(wrap.data.claimed[q.id]);
        const pct = Math.round((cur / q.target) * 100);

        let actionHTML = '<span class="quest-progress-pill">' + cur + ' / ' + q.target + '</span>';
        if (isClaimed) {
            actionHTML = '<span class="quest-claimed-tag">✓ Получено</span>';
        } else if (isDone) {
            actionHTML = '<button type="button" class="quest-claim-btn" onclick="claimDailyQuestReward(\'' + q.id + '\')">🎁 +' + q.rewardOv + ' ОВ</button>';
        }

        return '<div class="daily-quest-item' + (isDone && !isClaimed ? ' ready' : '') + '">' +
            '<div class="daily-quest-top">' +
                '<span class="daily-quest-name">' + q.icon + ' ' + esc(q.title) + '</span>' +
                actionHTML +
            '</div>' +
            '<div class="daily-quest-sub">' +
                '<span>Награда: +' + q.rewardOv + ' ОВ и +' + q.rewardGroshi + ' 🪙</span>' +
            '</div>' +
            '<div class="daily-quest-bar"><div class="daily-quest-fill" style="width:' + pct + '%;"></div></div>' +
        '</div>';
    }).join('');

    box.innerHTML =
        '<div class="online-widget-head">' +
            '<div class="online-widget-title"><span>🎯 Ежедневные поручения</span></div>' +
        '</div>' +
        '<div class="daily-quests-list">' + rowsHTML + '</div>';
}

renderDailyQuestsWidget();
setTimeout(renderDailyQuestsWidget, 600);
setTimeout(renderDailyQuestsWidget, 1800);
