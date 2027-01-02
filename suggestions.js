/* =========================================================
   ЛЮДОГРАД · ПРЕДЛОЖЕНИЯ И БАГ-РЕПОРТЫ
   ========================================================= */

let suggestions = safeParse(localStorage.getItem('rp_suggestions')) || [
    {
        id: 1,
        type: 'suggestion',
        title: 'Сделать ночной рынок в Людограде',
        text: 'Было бы круто открывать тайную лавку с редкими артефактами после полуночи.',
        author: 'Управа',
        time: '17 дек.',
        status: 'registered',
        resolution: '',
        stars: {}
    }
];
if (!Array.isArray(suggestions)) suggestions = [];

let currentStatusFilter = 'all';
let onlyMySuggestions = false;

const statusLabelsMap = {
    registered: { text: 'ЗАРЕГИСТРИРОВАНО', color: '#94a3b8' },
    in_progress: { text: 'В РАЗРАБОТКЕ', color: '#fbbf24' },
    done: { text: 'ИСПОЛНЕНО', color: '#4ade80' },
    rejected: { text: 'ОТКЛОНЕНО', color: '#f87171' }
};

function toggleSuggestionCreator(show) {
    const box = document.getElementById('suggestionCreator');
    const btn = document.getElementById('openSuggestionBtn');
    if (!box) return;

    if (show) {
        if (!canUserWrite()) return;
        box.classList.add('open');
        if (btn) btn.style.display = 'none';
        const titleInput = document.getElementById('sugTitleInput');
        if (titleInput) titleInput.focus();
    } else {
        box.classList.remove('open');
        if (btn) btn.style.display = 'block';
    }
}

function setSuggestionFilter(status, btnEl) {
    currentStatusFilter = status;
    document.querySelectorAll('#suggestions .sug-filter-btn').forEach(function (b) { b.classList.remove('active'); });
    if (btnEl) btnEl.classList.add('active');
    renderSuggestions();
}

function setSuggestionOwnerFilter(onlyMine, btnEl) {
    onlyMySuggestions = Boolean(onlyMine);
    document.querySelectorAll('#suggestions .sug-owner-btn').forEach(function (b) { b.classList.remove('active'); });
    if (btnEl) btnEl.classList.add('active');
    renderSuggestions();
}

function createSuggestion() {
    if (!canUserWrite()) return;
    const type = document.getElementById('sugTypeSelect').value;
    const title = document.getElementById('sugTitleInput').value.trim();
    const text = document.getElementById('sugTextInput').value.trim();

    if (!title || !text) {
        toast('Заполни и заголовок, и описание!', 'error');
        return;
    }
    if (title.length > 120) {
        toast('Слишком длинный заголовок (максимум 120).', 'error');
        return;
    }

    const now = new Date();
    const months = ['янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];
    const dateStr = now.getDate() + ' ' + months[now.getMonth()];

    suggestions.unshift({
        id: Date.now(),
        type: type === 'bug' ? 'bug' : 'suggestion',
        title: title,
        text: text,
        author: currentUser.name,
        time: dateStr,
        status: 'registered',
        resolution: '',
        stars: {}
    });

    document.getElementById('sugTitleInput').value = '';
    document.getElementById('sugTextInput').value = '';
    toggleSuggestionCreator(false);
    saveAndRenderSuggestions();
    toast('Прошение опубликовано.', 'success');
}

function toggleSuggestionStar(id) {
    if (!requireAuthForAction('🔐 Войдите, чтобы поддерживать прошения.')) return;
    const item = suggestions.find(function (s) { return s && s.id === id; });
    if (!item) return;
    if (!item.stars || typeof item.stars !== 'object') item.stars = {};

    if (item.stars[currentUser.name]) {
        delete item.stars[currentUser.name];
    } else {
        item.stars[currentUser.name] = true;
    }
    saveAndRenderSuggestions();
}

function deleteSuggestion(id) {
    const item = suggestions.find(function (s) { return s && s.id === id; });
    if (!item) return;
    if (item.author !== currentUser.name && currentUser.role !== 'dev') return;

    if (!confirm('Отозвать (удалить) это прошение?')) return;
    suggestions = suggestions.filter(function (s) { return s.id !== id; });
    saveAndRenderSuggestions();
}

function renderSuggestions() {
    const container = document.getElementById('suggestionsContainer');
    if (!container) return;

    let filtered = suggestions.slice();
    if (currentStatusFilter !== 'all') {
        filtered = filtered.filter(function (s) { return s && s.status === currentStatusFilter; });
    }
    if (onlyMySuggestions) {
        filtered = filtered.filter(function (s) { return s && s.author === currentUser.name; });
    }

    container.innerHTML = '';
    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">По выбранным фильтрам прошений пока нет.</div>';
        return;
    }

    filtered.forEach(function (s) {
        if (!s) return;
        if (!s.stars || typeof s.stars !== 'object') s.stars = {};
        const starCount = Object.keys(s.stars).length;
        const isStarred = Boolean(s.stars[currentUser.name]);
        const stInfo = statusLabelsMap[s.status] || statusLabelsMap.registered;

        const typeBadge = s.type === 'bug'
            ? '<span class="sug-type-tag bug">🐞 БАГ</span>'
            : '<span class="sug-type-tag idea">💡 ПРЕДЛОЖЕНИЕ</span>';

        const resolutionBlock = s.resolution
            ? '<div class="sug-resolution-box"><strong>📜 Резолюция Управы:</strong> ' + esc(s.resolution) + '</div>'
            : '';

        const canDelete = (s.author === currentUser.name) || (currentUser.role === 'dev');
        const rightActionHTML = canDelete
            ? '<button type="button" class="sug-revoke-btn" onclick="deleteSuggestion(' + s.id + ')">Отозвать</button>'
            : '';

        const card = document.createElement('div');
        card.className = 'sug-card';
        card.innerHTML =
            '<div class="sug-star-col">' +
                '<button type="button" class="sug-star-btn' + (isStarred ? ' starred' : '') + '" onclick="toggleSuggestionStar(' + s.id + ')" title="Поддержать звездой">' +
                    '<span>⭐</span>' +
                    '<strong>' + starCount + '</strong>' +
                '</button>' +
            '</div>' +
            '<div class="sug-main-col">' +
                '<div class="sug-top-meta">' +
                    '<span style="color:' + stInfo.color + ';">' + stInfo.text + '</span>' +
                    ' • ' + typeBadge +
                '</div>' +
                '<h3 class="sug-title">' + esc(s.title || '') + '</h3>' +
                '<div class="sug-text">' + esc(s.text || '') + '</div>' +
                resolutionBlock +
                '<div class="sug-footer">' +
                    '<div class="comment-author-wrap">' + renderAvatarHTML(s.author, true) + ' ' + renderNickHTML(s.author) +
                    ' <span style="color:#777;">• ' + esc(s.time || '') + '</span></div>' +
                    rightActionHTML +
                '</div>' +
            '</div>';
        container.appendChild(card);
    });
}

function saveAndRenderSuggestions() {
    localStorage.setItem('rp_suggestions', JSON.stringify(suggestions));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('suggestions', suggestions);
    renderSuggestions();
    if (typeof renderAdminSuggestionsTab === 'function' && typeof hasAdminRole === 'function' && hasAdminRole()) {
        renderAdminSuggestionsTab();
    }
}

renderSuggestions();