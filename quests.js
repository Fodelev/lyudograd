/* =========================================================
   ЛЮДОГРАД · ЕЖЕДНЕВНЫЕ ПОРУЧЕНИЯ УПРАВЫ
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

function getQuestScoreForCompare(rec, today) {
    if (!rec || rec.date !== today) return -1;
    const p = rec.progress || {};
    const c = rec.claimed || {};
    return (Number(p.comments) || 0) + (Number(p.poll) || 0) + (Number(p.reacts) || 0) + (Object.keys(c).length * 20);
}

function getMyDailyQuestData() {
    const today = getTodayQuestKey();
    const userKey = (!isGuestUser() && currentUser && currentUser.name) ? currentUser.name : 'guest';

    const regRec = (userKey !== 'guest' && usersRegistry[userKey] && usersRegistry[userKey].dailyQuests) ? usersRegistry[userKey].dailyQuests : null;
    const cloudRec = allDailyQuestsState[userKey] || null;
    const legacyRec = safeParse(localStorage.getItem('rp_daily_quests_' + userKey));

    let best = null;
    let bestScore = -1;
    [regRec, cloudRec, legacyRec].forEach(function (cand) {
        const sc = getQuestScoreForCompare(cand, today);
        if (sc > bestScore) {
            bestScore = sc;
            best = cand;
        }
    });

    const prevBonus = Math.max(
        Number(regRec && regRec.bonusOv) || 0,
        Number(cloudRec && cloudRec.bonusOv) || 0,
        Number(legacyRec && legacyRec.bonusOv) || 0,
        Number(userKey !== 'guest' && usersRegistry[userKey] && usersRegistry[userKey].questBonusOv) || 0
    );

    let data = best ? JSON.parse(JSON.stringify(best)) : {
        date: today,
        progress: { comments: 0, poll: 0, reacts: 0 },
        claimed: {},
        bonusOv: prevBonus,
        reactedPostIds: []
    };

    if (!data.progress) data.progress = { comments: 0, poll: 0, reacts: 0 };
    if (!data.claimed) data.claimed = {};
    if (!Array.isArray(data.reactedPostIds)) data.reactedPostIds = [];
    data.bonusOv = Math.max(Number(data.bonusOv) || 0, prevBonus);

    if (userKey !== 'guest' && usersRegistry[userKey]) {
        const regScore = getQuestScoreForCompare(regRec, today);
        if (bestScore > regScore) {
            usersRegistry[userKey].dailyQuests = data;
            usersRegistry[userKey].questBonusOv = data.bonusOv;
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
            setTimeout(function () {
                if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);
            }, 600);
        }
    }

    return { userKey: userKey, data: data };
}

function saveMyDailyQuestData(wrap) {
    if (wrap && wrap.userKey && wrap.userKey !== 'guest') {
        allDailyQuestsState[wrap.userKey] = wrap.data;
        localStorage.setItem('rp_quests', JSON.stringify(allDailyQuestsState));
        localStorage.setItem('rp_daily_quests_' + wrap.userKey, JSON.stringify(wrap.data));

        if (usersRegistry[wrap.userKey]) {
            usersRegistry[wrap.userKey].dailyQuests = wrap.data;
            usersRegistry[wrap.userKey].questBonusOv = wrap.data.bonusOv;
            localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
            if (typeof pushStateToCloud === 'function') pushStateToCloud('users_registry', usersRegistry);
        }
        if (typeof pushStateToCloud === 'function') pushStateToCloud('quests', allDailyQuestsState);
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
        currentUser.questBonusOv = wrap.data.bonusOv;
        localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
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

        const regBonus = (usersRegistry[userName] && usersRegistry[userName].questBonusOv) ? Number(usersRegistry[userName].questBonusOv) : 0;
        const stBonus = (allDailyQuestsState[userName] && allDailyQuestsState[userName].bonusOv) ? Number(allDailyQuestsState[userName].bonusOv) : 0;
        const bonus = Math.max(regBonus, stBonus);

        if (bonus > 0) {
            res.points = (Number(res.points) || 0) + bonus;
            if (typeof getInfluenceRankState === 'function') {
                Object.assign(res, getInfluenceRankState(res.points));
            }
        }
        return res;
    };
}

// Квест «комментарии» — считаем только реально добавленные комментарии
if (typeof addComment === 'function') {
    const origAddCommentQuest = addComment;
    addComment = function (postId) {
        const post = posts.find(function (p) { return p && p.id === postId; });
        const before = post && Array.isArray(post.comments) ? post.comments.length : 0;
        origAddCommentQuest(postId);
        const after = post && Array.isArray(post.comments) ? post.comments.length : 0;
        if (after > before && !isGuestUser()) advanceDailyQuest('comments', 1);
    };
}

// Квест «опрос» — считаем только реальное голосование
if (typeof voteInPostPoll === 'function') {
    const origVotePollQuest = voteInPostPoll;
    voteInPostPoll = function (postId, optionIndex) {
        const post = posts.find(function (p) { return p && p.id === postId; });
        const beforeOpt = post && post.poll && Array.isArray(post.poll.options) ? post.poll.options[optionIndex] : null;
        const hadVote = Boolean(beforeOpt && Array.isArray(beforeOpt.voters) && currentUser && beforeOpt.voters.includes(currentUser.name));

        origVotePollQuest(postId, optionIndex);

        const afterPost = posts.find(function (p) { return p && p.id === postId; });
        const afterOpt = afterPost && afterPost.poll && Array.isArray(afterPost.poll.options) ? afterPost.poll.options[optionIndex] : null;
        const hasVote = Boolean(afterOpt && Array.isArray(afterOpt.voters) && currentUser && afterOpt.voters.includes(currentUser.name));

        if (!hadVote && hasVote && !isGuestUser()) advanceDailyQuest('poll', 1);
    };
}

// Квест «реакции» — считаем реакции на постах, а не чат
if (typeof togglePostReaction === 'function') {
    const origTogglePostReactionQuest = togglePostReaction;
    togglePostReaction = function (event, postId, emoji) {
        const post = posts.find(function (p) { return p && p.id === postId; });
        const before = post && post.userReactions && currentUser ? post.userReactions[currentUser.name] : undefined;
        origTogglePostReactionQuest(event, postId, emoji);
        const after = post && post.userReactions && currentUser ? post.userReactions[currentUser.name] : undefined;
        if (!isGuestUser() && after && after !== before) {
            advanceDailyQuest('reacts', 1, postId);
        }
    };
}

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
    head.className = 'online-widget-header';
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
setTimeout(renderDailyQuestsWidget, 1000);
setInterval(renderDailyQuestsWidget, 4000);

// --- ПЕРЕКЛЮЧАТЕЛЬ ТЕМ ОФОРМЛЕНИЯ ---
const CITY_THEMES_LIST = [
    { id: 'dark',      className: '',                label: '🌌 Ночь' },
    { id: 'light',     className: 'theme-light',     label: '☀️ День' },
    { id: 'newspaper', className: 'theme-newspaper', label: '📰 Газета' },
    { id: 'terminal',  className: 'theme-terminal',  label: '📟 Терминал' }
];

function isUpravaOrAdminUser() {
    if (isGuestUser() || !currentUser || !currentUser.name) return false;
    if (typeof isDev === 'function' && isDev()) return true;
    const role = String(currentUser.role || (usersRegistry[currentUser.name] && usersRegistry[currentUser.name].role) || '').toLowerCase();
    if (role.includes('админ') || role.includes('admin') || role.includes('управ') || role.includes('разраб')) return true;
    if (Array.isArray(factions)) {
        const uprava = factions.find(function (f) { return f && (f.name === 'Управа Людограда' || f.title === 'Управа Людограда'); });
        if (uprava && (uprava.leader === currentUser.name || (Array.isArray(uprava.members) && uprava.members.includes(currentUser.name)))) {
            return true;
        }
    }
    return false;
}

function hasPurchasedNewspaperTheme() {
    if (isGuestUser() || !currentUser || !currentUser.name) return false;
    return Boolean(typeof shopState !== 'undefined' && shopState.newspaperThemes && shopState.newspaperThemes[currentUser.name]);
}

function getAvailableCityThemes() {
    return CITY_THEMES_LIST.filter(function (t) {
        if (t.id === 'newspaper') return hasPurchasedNewspaperTheme();
        if (t.id === 'terminal') return isUpravaOrAdminUser();
        return true;
    });
}

function applyCityTheme(themeId) {
    const allowed = getAvailableCityThemes();
    const found = allowed.find(function (t) { return t.id === themeId; }) || allowed[0];
    document.body.classList.remove('theme-light', 'theme-newspaper', 'theme-terminal');
    if (found.className) document.body.classList.add(found.className);
    localStorage.setItem('rp_city_theme', found.id);
    const btn = document.getElementById('cityThemeToggleBtn');
    if (btn) btn.textContent = found.label;
}

function cycleCityTheme() {
    const allowed = getAvailableCityThemes();
    const curId = localStorage.getItem('rp_city_theme') || 'dark';
    const idx = allowed.findIndex(function (t) { return t.id === curId; });
    const next = allowed[(idx + 1) % allowed.length];
    applyCityTheme(next.id);
    toast('Тема оформления: ' + next.label, 'info');
}

(function initCityThemeSwitcher() {
    const saved = localStorage.getItem('rp_city_theme') || 'dark';
    applyCityTheme(saved);

    const sidebar = document.querySelector('.sidebar');
    if (!sidebar || document.getElementById('cityThemeToggleBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'cityThemeToggleBtn';
    btn.className = 'tab-btn theme-switcher-btn';
    btn.title = 'Сменить тему оформления (Газета покупается в Лавке, Терминал доступен Управе)';
    btn.onclick = cycleCityTheme;

    const allowed = getAvailableCityThemes();
    const found = allowed.find(function (t) { return t.id === saved; }) || allowed[0];
    btn.textContent = found.label;

    sidebar.appendChild(btn);
})();

setTimeout(function () {
    applyCityTheme(localStorage.getItem('rp_city_theme') || 'dark');
}, 1200);