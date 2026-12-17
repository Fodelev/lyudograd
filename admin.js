let reports = JSON.parse(localStorage.getItem('rp_reports')) || [];
let adminLogs = JSON.parse(localStorage.getItem('rp_admin_logs')) || [];
let activeAdminSubtab = 'reports';

// Универсальная запись события в Журнал решений
function addAdminLog(actionTitle, color, detailsHTML, quotedText = '') {
    const now = new Date();
    const dateStr = now.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' +
                    now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    adminLogs.unshift({
        id: Date.now(),
        actor: currentUser.name,
        actionTitle: actionTitle,
        color: color,
        detailsHTML: detailsHTML,
        quotedText: quotedText,
        time: dateStr
    });

    // Храним последние 100 записей
    if (adminLogs.length > 100) adminLogs.pop();
    localStorage.setItem('rp_admin_logs', JSON.stringify(adminLogs));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('logs', adminLogs);

    
}

function getStrikedUsers() {
    const reg = JSON.parse(localStorage.getItem('rp_users_registry')) || {};
    return Object.values(reg).filter(u => u.status === 'strike');
}

function updateAdminBadgeCount() {
    const navBadge = document.getElementById('adminNavBadge');
    const repTabBadge = document.getElementById('adminReportsTabBadge');
    const strikeTabBadge = document.getElementById('adminStrikesTabBadge');

    const repCount = reports.length;
    const strikeCount = getStrikedUsers().length;
    const totalCount = currentUser.role === 'dev' ? (repCount + strikeCount) : repCount;

    if (navBadge) {
        navBadge.style.display = totalCount > 0 ? 'inline-block' : 'none';
        navBadge.textContent = totalCount;
    }
    if (repTabBadge) {
        repTabBadge.style.display = repCount > 0 ? 'inline-block' : 'none';
        repTabBadge.textContent = repCount;
    }
    if (strikeTabBadge) {
        strikeTabBadge.style.display = strikeCount > 0 ? 'inline-block' : 'none';
        strikeTabBadge.textContent = strikeCount;
    }
}

function openAdminSubtab(subtabName, btnEl) {
    activeAdminSubtab = subtabName;
    document.querySelectorAll('.admin-subpage').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.admin-subtab-btn').forEach(b => b.classList.remove('active'));

    const targetPage = document.getElementById('adminSub-' + subtabName);
    if (targetPage) targetPage.classList.add('active');
    if (btnEl) btnEl.classList.add('active');

    renderAdminPanel();
}

function openReportModal(postId) {
    const post = posts.find(p => p.id === postId);
    if (!post) return;

    const modal = document.getElementById('reportModal');
    const postIdInput = document.getElementById('reportTargetPostId');
    const previewBox = document.getElementById('reportPostPreview');
    const reasonInput = document.getElementById('reportReasonInput');

    postIdInput.value = postId;
    previewBox.innerHTML = '<strong>Пост от ' + post.author + ':</strong><br>' + post.text.slice(0, 120) + (post.text.length > 120 ? '...' : '');
    reasonInput.value = '';
    modal.classList.add('open');
    reasonInput.focus();
}

function closeReportModal() {
    const modal = document.getElementById('reportModal');
    if (modal) modal.classList.remove('open');
}

function submitReport() {
    const postId = Number(document.getElementById('reportTargetPostId').value);
    const reason = document.getElementById('reportReasonInput').value.trim();

    if (!reason) {
        alert('Опиши суть проблемы перед отправкой жалобы!');
        return;
    }

    const post = posts.find(p => p.id === postId);
    if (!post) {
        alert('Этот пост уже был удален.');
        closeReportModal();
        return;
    }

    const now = new Date();
    const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    reports.unshift({
        id: Date.now(),
        postId: post.id,
        postAuthor: post.author,
        postText: post.text,
        reporter: currentUser.name,
        reason: reason,
        time: timeString
    });

    localStorage.setItem('rp_reports', JSON.stringify(reports));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    updateAdminBadgeCount();
    closeReportModal();
    alert('✅ Жалоба отправлена в Управу Людограда.');
}

function renderAdminPanel() {
    updateAdminBadgeCount();
    renderReportsTab();
    renderStrikesTab();
    renderCitizensTab();
    renderLogsTab();
    renderAdminSuggestionsTab();
}

function renderReportsTab() {
    const container = document.getElementById('adminReportsList');
    if (!container) return;

    container.innerHTML = '';
    if (reports.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint" style="margin-top: 40px;">Нарушений не зафиксировано. На площади всё спокойно.</div>';
        return;
    }

    reports.forEach(rep => {
        const card = document.createElement('div');
        card.className = 'report-card';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div>🚨 Жалоба от ' + renderNickHTML(rep.reporter) + ' <span style="color: #777; font-size: 12px;">(' + rep.time + ')</span></div>' +
                '<span class="report-badge">На рассмотрении</span>' +
            '</div>' +
            '<div class="report-reason"><strong>Причина:</strong> ' + rep.reason + '</div>' +
            '<div class="report-quoted-post">' +
                '<div style="font-size: 12px; color: #999; margin-bottom: 4px;">Автор поста: ' + renderNickHTML(rep.postAuthor) + '</div>' +
                '<div style="color: #e5e7eb; white-space: pre-wrap;">' + rep.postText + '</div>' +
            '</div>' +
            '<div class="report-actions">' +
                '<button class="ban-btn" onclick="resolveReportDeletePost(' + rep.id + ', ' + rep.postId + ')">🗑️ Удалить пост и закрыть</button>' +
                '<button class="faction-edit-btn" onclick="dismissReport(' + rep.id + ')">✕ Отклонить жалобу</button>' +
            '</div>';
        container.appendChild(card);
    });
}

function renderStrikesTab() {
    const container = document.getElementById('adminStrikesList');
    if (!container) return;

    const strikedUsers = getStrikedUsers();
    container.innerHTML = '';

    if (strikedUsers.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint" style="margin-top: 40px;">Очередь страйков пуста. Никто не ожидает суда Разработчика.</div>';
        return;
    }

    strikedUsers.forEach(u => {
        const info = u.strikeInfo || { reason: 'Причина не указана', issuedBy: 'Управа', time: '' };
        const safeName = u.name.replace(/'/g, "\\'");

        let verdictButtonsHTML = '';
        if (currentUser.role === 'dev') {
            verdictButtonsHTML =
                '<div class="report-actions">' +
                    '<button class="ban-btn" onclick="devStrikeVerdict(\'' + safeName + '\', \'banned\')">🔨 Забанить навсегда</button>' +
                    '<button class="unban-btn" onclick="devStrikeVerdict(\'' + safeName + '\', \'active\')">✅ Помиловать (снять страйк)</button>' +
                '</div>';
        } else {
            verdictButtonsHTML = '<div style="font-size: 12px; color: #888;">⏳ Ожидает финального решения Разработчика.</div>';
        }

        const card = document.createElement('div');
        card.className = 'report-card';
        card.style.borderLeftColor = '#f59e0b';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div class="comment-author-wrap">' + renderAvatarHTML(u.name, false) + ' ' + renderNickHTML(u.name) + ' <span style="color: #777; font-size: 12px;">(@' + u.username + ')</span></div>' +
                '<span class="report-badge" style="color: #fbbf24; border-color: #d97706; background-color: #422a08;">⚠️ Страйк</span>' +
            '</div>' +
            '<div class="report-reason"><strong>Причина страйка:</strong> ' + info.reason + '</div>' +
            '<div style="font-size: 12px; color: #999;">Выдал: ' + renderNickHTML(info.issuedBy) + (info.time ? ' в ' + info.time : '') + '</div>' +
            verdictButtonsHTML;
        container.appendChild(card);
    });
}

function renderCitizensTab() {
    const container = document.getElementById('adminCitizensList');
    const searchInput = document.getElementById('citizenSearchInput');
    if (!container) return;

    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const reg = JSON.parse(localStorage.getItem('rp_users_registry')) || usersRegistry || {};
    const allUsers = Object.values(reg).filter(u => {
        if (!query) return true;
        return (u.name && u.name.toLowerCase().includes(query)) ||
               (u.username && u.username.toLowerCase().includes(query));
    });

    container.innerHTML = '';
    if (allUsers.length === 0) {
        container.innerHTML = '<div class="empty-admin-hint">Жители не найдены</div>';
        return;
    }

    allUsers.forEach(user => {
        const safeName = user.name.replace(/'/g, "\\'");
        const statusBadge = user.status === 'banned'
            ? '<span style="color: #f87171; background: rgba(248, 113, 113, 0.12); padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: bold;">🔨 Забанен</span>'
            : (user.status === 'strike'
                ? '<span style="color: #fbbf24; background: rgba(251, 191, 36, 0.12); padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: bold;">⚠️ Страйк</span>'
                : '<span style="color: #4ade80; background: rgba(74, 222, 128, 0.12); padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: bold;">Активен</span>');

        const onlineText = typeof getUserOnlineStatusHTML === 'function' ? getUserOnlineStatusHTML(user) : '';

        const row = document.createElement('div');
        row.className = 'report-card';
        row.setAttribute('style', 'display: flex !important; flex-direction: row !important; justify-content: space-between !important; align-items: center !important; padding: 14px 18px; gap: 16px; margin-bottom: 10px;');

        row.innerHTML =
            '<div style="display: flex; align-items: center; gap: 14px; min-width: 0; flex: 1;">' +
                renderAvatarHTML(user.name) +
                '<div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">' +
                    '<div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">' +
                        renderNickHTML(user.name) +
                        statusBadge +
                    '</div>' +
                    '<div style="font-size: 12px; color: #888; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' +
                        '@' + user.username + ' • ' + onlineText + ' • В городе с ' + (user.joinedDate || '17 декабря 2026 г.') +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<button class="faction-edit-btn" style="flex-shrink: 0; white-space: nowrap;" onclick="openUserProfile(\'' + safeName + '\')">Открыть паспорт</button>';

        container.appendChild(row);
    });
}



function renderLogsTab() {
    const header = document.getElementById('adminLogsHeader');
    const container = document.getElementById('adminLogsList');
    if (!container || !header) return;

    header.innerHTML =
        '<span style="color: #888; font-size: 13px;">Всего записей в архиве: ' + adminLogs.length + '</span>' +
        (currentUser.role === 'dev' && adminLogs.length > 0
            ? '<button class="faction-leave-btn" onclick="clearAdminLogs()">🗑️ Очистить архив</button>'
            : '');

    container.innerHTML = '';
    if (adminLogs.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint" style="margin-top: 30px;">Журнал решений Управы пока пуст.</div>';
        return;
    }

    adminLogs.forEach(log => {
        const quoteBlock = log.quotedText
            ? '<div class="log-quote">«' + log.quotedText + '»</div>'
            : '';

        const card = document.createElement('div');
        card.className = 'log-card';
        card.style.borderLeftColor = log.color || '#64748b';
        card.innerHTML =
            '<div class="log-card-top">' +
                '<span class="log-type-tag" style="color: ' + (log.color || '#fff') + ';">' + log.actionTitle + '</span>' +
                '<span style="color: #666; font-size: 12px;">' + log.time + '</span>' +
            '</div>' +
            '<div style="color: #ddd;">' + log.detailsHTML + '</div>' +
            quoteBlock;
        container.appendChild(card);
    });
}

function clearAdminLogs() {
    if (!confirm('Очистить весь архив решений Управы?')) return;
    adminLogs = [];
    localStorage.setItem('rp_admin_logs', JSON.stringify(adminLogs));
    renderLogsTab();
}

function devStrikeVerdict(targetName, finalStatus) {
    const confirmMsg = finalStatus === 'banned'
        ? 'Вынести окончательный приговор: ЗАБАНИТЬ НАВСЕГДА жителя «' + targetName + '»?'
        : 'Помиловать жителя «' + targetName + '» и снять все ограничения?';

    if (!confirm(confirmMsg)) return;

    if (usersRegistry[targetName]) {
        usersRegistry[targetName].status = finalStatus;
        delete usersRegistry[targetName].strikeInfo;
        localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    }

    if (finalStatus === 'banned') {
        addAdminLog('🔨 Перманентный бан (Вердикт)', '#ef4444', 'Разработчик <strong>' + currentUser.name + '</strong> забанил жителя <strong>' + targetName + '</strong> после рассмотрения страйка.');
    } else {
        addAdminLog('✅ Помилование (Вердикт)', '#4ade80', 'Разработчик <strong>' + currentUser.name + '</strong> снял страйк и оправдал жителя <strong>' + targetName + '</strong>.');
    }

    renderAdminPanel();
}

function resolveReportDeletePost(reportId, postId) {
    if (!confirm('Удалить этот пост с площади и закрыть жалобу?')) return;
    const rep = reports.find(r => r.id === reportId);
    const targetPost = posts.find(p => p.id === postId);

    if (targetPost) {
        addAdminLog(
            '🗑️ Удаление поста по жалобе',
            '#f87171',
            'Модератор <strong>' + currentUser.name + '</strong> удалил пост жителя <strong>' + targetPost.author + '</strong>' + (rep ? ' (Причина жалобы: ' + rep.reason + ')' : '') + '.',
            targetPost.text
        );
    }

    posts = posts.filter(p => p.id !== postId);
    localStorage.setItem('rp_posts', JSON.stringify(posts));
    if (typeof renderPosts === 'function') renderPosts();

    reports = reports.filter(r => r.postId !== postId && r.id !== reportId);
    localStorage.setItem('rp_reports', JSON.stringify(reports));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    renderAdminPanel();
}

function dismissReport(reportId) {
    const rep = reports.find(r => r.id === reportId);
    if (rep) {
        addAdminLog(
            '✕ Отклонение жалобы',
            '#94a3b8',
            'Модератор <strong>' + currentUser.name + '</strong> отклонил жалобу от <strong>' + rep.reporter + '</strong> на пост жителя <strong>' + rep.postAuthor + '</strong>.'
        );
    }
    reports = reports.filter(r => r.id !== reportId);
    localStorage.setItem('rp_reports', JSON.stringify(reports));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    renderAdminPanel();
}

function renderAdminSuggestionsTab() {
    const container = document.getElementById('adminSuggestionsList');
    if (!container) return;

    const list = JSON.parse(localStorage.getItem('rp_suggestions')) || [];
    container.innerHTML = '';

    if (list.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint" style="margin-top: 30px;">Предложений и баг-репортов от жителей пока нет.</div>';
        return;
    }

    list.forEach(s => {
        const starCount = s.stars ? Object.keys(s.stars).length : 0;
        const typeText = s.type === 'bug' ? '🐞 Баг' : '💡 Предложение';
        const delBtnHTML = currentUser.role === 'dev'
            ? '<button class="faction-leave-btn" onclick="deleteSuggestion(' + s.id + ')">🗑️ Удалить</button>'
            : '';

        const card = document.createElement('div');
        card.className = 'report-card';
        card.style.borderLeftColor = s.type === 'bug' ? '#ef4444' : '#4a6ee0';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div><strong>' + s.title + '</strong> <span style="color: #888; font-size: 12px;">(' + typeText + ' • ⭐ ' + starCount + ')</span></div>' +
                '<div>Автор: ' + renderNickHTML(s.author) + '</div>' +
            '</div>' +
            '<div style="color: #ddd; font-size: 13px; white-space: pre-wrap;">' + s.text + '</div>' +
            '<div class="admin-sug-controls">' +
                '<select id="adminSugStatus-' + s.id + '" class="admin-select">' +
                    '<option value="registered"' + (s.status === 'registered' ? ' selected' : '') + '>Зарегистрировано</option>' +
                    '<option value="in_progress"' + (s.status === 'in_progress' ? ' selected' : '') + '>В разработке</option>' +
                    '<option value="done"' + (s.status === 'done' ? ' selected' : '') + '>Исполнено</option>' +
                    '<option value="rejected"' + (s.status === 'rejected' ? ' selected' : '') + '>Отклонено</option>' +
                '</select>' +
                '<input type="text" id="adminSugRes-' + s.id + '" class="comment-input" placeholder="Текст резолюции Управы (необязательно)..." value="' + (s.resolution || '').replace(/"/g, '&quot;') + '">' +
                '<button class="publish-btn" style="padding: 8px 14px;" onclick="saveSuggestionVerdict(' + s.id + ')">Сохранить</button>' +
                delBtnHTML +
            '</div>';
        container.appendChild(card);
    });
}

function saveSuggestionVerdict(id) {
    const newStatus = document.getElementById('adminSugStatus-' + id).value;
    const newRes = document.getElementById('adminSugRes-' + id).value.trim();

    const item = suggestions.find(s => s.id === id);
    if (!item) return;

    item.status = newStatus;
    item.resolution = newRes;

    const statusNames = { registered: 'Зарегистрировано', in_progress: 'В разработке', done: 'Исполнено', rejected: 'Отклонено' };
    addAdminLog(
        '💡 Вердикт по предложению',
        '#60a5fa',
        'Модератор <strong>' + currentUser.name + '</strong> изменил статус прошения «' + item.title + '» на <strong>' + statusNames[newStatus] + '</strong>' + (newRes ? ' с резолюцией: «' + newRes + '».' : '.')
    );

    saveAndRenderSuggestions();
    alert('✅ Статус и резолюция сохранены!');
}

updateAdminBadgeCount();
