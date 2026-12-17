let suggestions = JSON.parse(localStorage.getItem('rp_suggestions')) || [
    {
        id: 1,
        type: 'suggestion', // 'suggestion' или 'bug'
        title: 'Сделать ночной рынок в Людограде',
        text: 'Было бы круто открывать тайную лавку с редкими артефактами после полуночи.',
        author: 'Управа',
        time: '17 дек.',
        status: 'registered', // 'registered', 'in_progress', 'done', 'rejected'
        resolution: '',
        stars: {}
    }
];

let currentStatusFilter = 'all';
let onlyMySuggestions = false;

const statusLabelsMap = {
    registered: { text: 'ЗАРЕГИСТРИРОВАНО', color: '#94a3b8' },
    in_progress: { text: 'В РАЗРАБОТКЕ', color: '#fbbf24' },
    done: { text: 'ИСПОЛНЕНО', color: '#4ade80' },
    rejected: { text: 'ОТКЛОНЕНО', color: '#f87171' }
};

function toggleSuggestionCreator(show) {
    if (show && !canUserWrite()) return;
    const box = document.getElementById('suggestionCreator');
    const btn = document.getElementById('openSuggestionBtn');
    if (show) {
        box.classList.add('open');
        btn.style.display = 'none';
        document.getElementById('sugTitleInput').focus();
    } else {
        box.classList.remove('open');
        btn.style.display = 'block';
    }
}

function setSuggestionFilter(status, btnEl) {
    currentStatusFilter = status;
    document.querySelectorAll('.sug-filter-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderSuggestions();
}

function setSuggestionOwnerFilter(onlyMine, btnEl) {
    onlyMySuggestions = onlyMine;
    document.querySelectorAll('.sug-owner-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderSuggestions();
}

function createSuggestion() {
    if (!canUserWrite()) return;
    const type = document.getElementById('sugTypeSelect').value;
    const title = document.getElementById('sugTitleInput').value.trim();
    const text = document.getElementById('sugTextInput').value.trim();

    if (!title || !text) {
        alert('Заполни и заголовок, и описание!');
        return;
    }

    const now = new Date();
    const months = ['янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];
    const dateStr = now.getDate() + ' ' + months[now.getMonth()];

    suggestions.unshift({
        id: Date.now(),
        type: type,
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
}

function toggleSuggestionStar(id) {
    const item = suggestions.find(s => s.id === id);
    if (!item) return;
    if (!item.stars) item.stars = {};

    if (item.stars[currentUser.name]) {
        delete item.stars[currentUser.name];
    } else {
        item.stars[currentUser.name] = true;
    }
    saveAndRenderSuggestions();
}

function deleteSuggestion(id) {
    const item = suggestions.find(s => s.id === id);
    if (!item) return;
    // Удалять может ТОЛЬКО автор или Разработчик (Админ не может)
    if (item.author !== currentUser.name && currentUser.role !== 'dev') return;

    if (!confirm('Отозвать (удалить) это прошение?')) return;
    suggestions = suggestions.filter(s => s.id !== id);
    saveAndRenderSuggestions();
}

function renderSuggestions() {
    const container = document.getElementById('suggestionsContainer');
    if (!container) return;

    let filtered = suggestions.slice();
    if (currentStatusFilter !== 'all') {
        filtered = filtered.filter(s => s.status === currentStatusFilter);
    }
    if (onlyMySuggestions) {
        filtered = filtered.filter(s => s.author === currentUser.name);
    }

    container.innerHTML = '';
    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint" style="margin-top: 40px;">По выбранным фильтрам прошений пока нет.</div>';
        return;
    }

    filtered.forEach(s => {
        if (!s.stars) s.stars = {};
        const starCount = Object.keys(s.stars).length;
        const isStarred = Boolean(s.stars[currentUser.name]);
        const stInfo = statusLabelsMap[s.status] || statusLabelsMap.registered;

        const typeBadge = s.type === 'bug'
            ? '<span class="sug-type-tag bug">🐞 БАГ</span>'
            : '<span class="sug-type-tag idea">💡 ПРЕДЛОЖЕНИЕ</span>';

        const resolutionBlock = s.resolution
            ? '<div class="sug-resolution-box"><strong>📜 Резолюция Управы:</strong> ' + s.resolution + '</div>'
            : '';

        const canDelete = (s.author === currentUser.name) || (currentUser.role === 'dev');
        const rightActionHTML = canDelete
            ? '<button class="sug-revoke-btn" onclick="deleteSuggestion(' + s.id + ')">Отозвать</button>'
            : '';

        const card = document.createElement('div');
        card.className = 'sug-card';
        card.innerHTML =
            '<div class="sug-star-col">' +
                '<button class="sug-star-btn' + (isStarred ? ' starred' : '') + '" onclick="toggleSuggestionStar(' + s.id + ')" title="Поддержать звездой">' +
                    '<span>⭐</span>' +
                    '<strong>' + starCount + '</strong>' +
                '</button>' +
            '</div>' +
            '<div class="sug-main-col">' +
                '<div class="sug-top-meta">' +
                    '<span class="sug-status-text" style="color: ' + stInfo.color + ';">' + stInfo.text + '</span>' +
                    ' • ' + typeBadge +
                '</div>' +
                '<h3 class="sug-title">' + s.title + '</h3>' +
                '<div class="sug-text">' + s.text + '</div>' +
                resolutionBlock +
                '<div class="sug-footer">' +
                    '<div class="comment-author-wrap">' + renderAvatarHTML(s.author, true) + ' ' + renderNickHTML(s.author) + ' <span style="color: #777;">• ' + s.time + '</span></div>' +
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
    if (typeof renderAdminSuggestionsTab === 'function') renderAdminSuggestionsTab();
}


renderSuggestions();
