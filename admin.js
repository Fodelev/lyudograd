/* =========================================================
   ЛЮДОГРАД · АДМИН-ПАНЕЛЬ, ЖАЛОБЫ, СТРАЙКИ, ЖУРНАЛ
   ========================================================= */

let reports = safeParse(localStorage.getItem('rp_reports')) || [];
if (!Array.isArray(reports)) reports = [];

let adminLogs = safeParse(localStorage.getItem('rp_admin_logs')) || [];
if (!Array.isArray(adminLogs)) adminLogs = [];

let activeAdminSubtab = 'reports';

// ---------- ЖУРНАЛ РЕШЕНИЙ ----------
function addAdminLog(actionTitle, color, detailsHTML, quotedText) {
    try {
        const dateStr = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + nowTime();
        adminLogs.unshift({
            id: Date.now() + Math.floor(Math.random() * 1000),
            actor: currentUser.name,
            actionTitle: actionTitle,
            color: color,
            detailsHTML: detailsHTML,
            quotedText: quotedText || '',
            time: dateStr
        });
        if (adminLogs.length > 150) adminLogs.length = 150;
        localStorage.setItem('rp_admin_logs', JSON.stringify(adminLogs));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('logs', adminLogs);
    } catch (e) { console.error(e); }
}

function clearAdminLogs() {
    if (!isDev()) return;
    if (!confirm('Очистить весь архив решений Управы?')) return;
    adminLogs = [];
    localStorage.setItem('rp_admin_logs', JSON.stringify(adminLogs));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('logs', adminLogs);
    renderAdminPanel();
    toast('Архив решений очищен.', 'info');
}

// ---------- БЕЙДЖИ И ПОДВКЛАДКИ ----------
function getStrikedUsers() {
    return Object.values(usersRegistry).filter(function (u) {
        return u && u.status === 'strike' && !isProtectedUser(u.name);
    });
}

function updateAdminBadgeCount() {
    const navBadge = document.getElementById('adminNavBadge');
    const repTabBadge = document.getElementById('adminReportsTabBadge');
    const strikeTabBadge = document.getElementById('adminStrikesTabBadge');

    if (!hasAdminRole()) {
        if (navBadge) navBadge.style.display = 'none';
        if (repTabBadge) repTabBadge.style.display = 'none';
        if (strikeTabBadge) strikeTabBadge.style.display = 'none';
        return;
    }

    const repCount = reports.length;
    const strikeCount = getStrikedUsers().length;
    const totalCount = currentUser.role === 'dev' ? (repCount + strikeCount) : repCount;

    if (navBadge) {
        navBadge.style.display = totalCount > 0 ? 'inline-flex' : 'none';
        navBadge.textContent = totalCount;
    }
    if (repTabBadge) {
        repTabBadge.style.display = repCount > 0 ? 'inline-flex' : 'none';
        repTabBadge.textContent = repCount;
    }
    if (strikeTabBadge) {
        strikeTabBadge.style.display = (currentUser.role === 'dev' && strikeCount > 0) ? 'inline-flex' : 'none';
        strikeTabBadge.textContent = strikeCount;
    }
}

function openAdminSubtab(subtabName, btnEl) {
    activeAdminSubtab = subtabName;
    document.querySelectorAll('.admin-subpage').forEach(function (p) { p.classList.remove('active'); });
    document.querySelectorAll('.admin-subtab-btn').forEach(function (b) { b.classList.remove('active'); });

    const targetPage = document.getElementById('adminSub-' + subtabName);
    if (targetPage) targetPage.classList.add('active');
    if (btnEl) btnEl.classList.add('active');

    renderAdminPanel();
}

function renderAdminPanel() {
    if (!hasAdminRole()) return;
    ensureAdminNewsSubtab();
    updateAdminBadgeCount();
    renderDevBackupPanel();
    renderReportsTab();
    renderStrikesTab();
    renderCitizensTab();
    renderLogsTab();
    renderAdminSuggestionsTab();
    renderAdminNewsTab();
}

// ---------- ЖАЛОБЫ ----------
function openReportModal(postId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы пожаловаться на публикацию.')) return;
    const post = posts.find(function (p) { return p && String(p.id) === String(postId); });
    if (!post) return;

    const modal = document.getElementById('reportModal');
    const postIdInput = document.getElementById('reportTargetPostId');
    const previewBox = document.getElementById('reportPostPreview');
    const reasonInput = document.getElementById('reportReasonInput');
    if (!modal) return;

    postIdInput.value = post.id;
    const text = String(post.text || '');
    previewBox.innerHTML = '<strong>Пост от ' + esc(post.author) + ':</strong>\n' + esc(text.slice(0, 120)) + (text.length > 120 ? '...' : '');
    reasonInput.value = '';
    modal.classList.add('open');
    reasonInput.focus();
}

function closeReportModal() {
    const m = document.getElementById('reportModal');
    if (m) m.classList.remove('open');
}

function submitReport() {
    if (!requireAuthForAction('🔐 Войдите, чтобы отправить жалобу.')) return;
    const postIdRaw = document.getElementById('reportTargetPostId').value;
    const reason = document.getElementById('reportReasonInput').value.trim();

    if (!reason) {
        toast('Опиши суть проблемы перед отправкой жалобы!', 'error');
        return;
    }

    const post = posts.find(function (p) { return p && String(p.id) === String(postIdRaw); });
    if (!post) {
        toast('Этот пост уже был удалён.', 'warn');
        closeReportModal();
        return;
    }
    if (post.author === currentUser.name) {
        toast('На свой собственный пост жаловаться не нужно.', 'warn');
        return;
    }

    reports.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        postId: post.id,
        postAuthor: post.author,
        postText: post.text,
        reporter: currentUser.name,
        reason: reason,
        time: nowTime()
    });

    localStorage.setItem('rp_reports', JSON.stringify(reports));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    updateAdminBadgeCount();
    closeReportModal();
    toast('✅ Жалоба отправлена в Управу Людограда.', 'success');
}

function renderReportsTab() {
    const container = document.getElementById('adminReportsList');
    if (!container) return;

    container.innerHTML = '';
    if (reports.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">Нарушений не зафиксировано. На площади всё спокойно.</div>';
        return;
    }

    reports.forEach(function (rep) {
        if (!rep) return;
        const postExists = posts.some(function (p) { return p && p.id === rep.postId; });

        const card = document.createElement('div');
        card.className = 'report-card';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div>🚨 Жалоба от ' + renderNickHTML(rep.reporter) + ' <span style="color:#777;font-size:12px;">(' + esc(rep.time || '') + ')</span></div>' +
                '<span class="report-badge">На рассмотрении</span>' +
            '</div>' +
            '<div class="report-reason"><strong>Причина:</strong> ' + esc(rep.reason || '') + '</div>' +
            '<div class="report-quoted-post">' +
                '<div class="report-quoted-author">Автор поста: ' + renderNickHTML(rep.postAuthor) +
                    (postExists ? '' : ' • <span style="color:#f87171;">пост уже удалён</span>') + '</div>' +
                '<div class="report-quoted-text">' + esc(rep.postText || '') + '</div>' +
            '</div>' +
            '<div class="report-actions">' +
                (postExists
                    ? '<button type="button" class="ban-btn" onclick="resolveReportDeletePost(' + rep.id + ', ' + rep.postId + ')">🗑️ Удалить пост и закрыть</button>'
                    : '<button type="button" class="faction-edit-btn" onclick="resolveReportOnly(' + rep.id + ')">🗂️ Закрыть жалобу (пост уже удалён)</button>') +
                '<button type="button" class="faction-edit-btn" onclick="dismissReport(' + rep.id + ')">✕ Отклонить жалобу</button>' +
            '</div>';
        container.appendChild(card);
    });
}

function resolveReportDeletePost(reportId, postId) {
    if (!hasAdminRole()) return;
    if (!confirm('Удалить этот пост с площади и закрыть жалобу?')) return;

    const rep = reports.find(function (r) { return r && r.id === reportId; });
    const targetPost = posts.find(function (p) { return p && p.id === postId; });

    if (targetPost) {
        if (targetPost.author !== currentUser.name) {
            addAdminLog('🗑️ Удаление поста по жалобе', '#f87171',
                'Модератор <strong>' + esc(currentUser.name) + '</strong> удалил пост жителя <strong>' + esc(targetPost.author) + '</strong>' +
                (rep && rep.reason ? ' (Причина жалобы: ' + esc(rep.reason) + ')' : '') + '.',
                targetPost.text);
        }
        if (typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(targetPost.attachments);
        posts = posts.filter(function (p) { return p.id !== postId; });
        localStorage.setItem('rp_posts', JSON.stringify(posts));
        if (typeof renderPosts === 'function') renderPosts();
    }

    reports = reports.filter(function (r) { return r.postId !== postId && r.id !== reportId; });
    localStorage.setItem('rp_reports', JSON.stringify(reports));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    renderAdminPanel();
    toast('Пост удалён, жалоба закрыта.', 'success');
}

function resolveReportOnly(reportId) {
    if (!hasAdminRole()) return;
    const rep = reports.find(function (r) { return r && r.id === reportId; });
    if (rep) {
        addAdminLog('🗂️ Закрытие жалобы', '#94a3b8',
            'Модератор <strong>' + esc(currentUser.name) + '</strong> закрыл жалобу от <strong>' + esc(rep.reporter) +
            '</strong>: пост жителя <strong>' + esc(rep.postAuthor) + '</strong> уже удалён.');
    }
    reports = reports.filter(function (r) { return r.id !== reportId; });
    localStorage.setItem('rp_reports', JSON.stringify(reports));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    renderAdminPanel();
}

function dismissReport(reportId) {
    if (!hasAdminRole()) return;
    const rep = reports.find(function (r) { return r && r.id === reportId; });
    if (rep) {
        addAdminLog('✕ Отклонение жалобы', '#94a3b8',
            'Модератор <strong>' + esc(currentUser.name) + '</strong> отклонил жалобу от <strong>' + esc(rep.reporter) +
            '</strong> на пост жителя <strong>' + esc(rep.postAuthor) + '</strong>.');
    }
    reports = reports.filter(function (r) { return r.id !== reportId; });
    localStorage.setItem('rp_reports', JSON.stringify(reports));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('reports', reports);
    renderAdminPanel();
}

// ---------- ОЧЕРЕДЬ СТРАЙКОВ ----------
function renderStrikesTab() {
    const container = document.getElementById('adminStrikesList');
    if (!container) return;

    const strikedUsers = getStrikedUsers();
    container.innerHTML = '';

    if (strikedUsers.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">Очередь страйков пуста. Никто не ожидает суда Разработчика.</div>';
        return;
    }

    strikedUsers.forEach(function (u) {
        const info = u.strikeInfo || { reason: 'Причина не указана', issuedBy: 'Управа', time: '' };

        let verdictButtonsHTML = '';
        if (currentUser.role === 'dev') {
            verdictButtonsHTML =
                '<div class="report-actions">' +
                    '<button type="button" class="ban-btn" onclick="devStrikeVerdict(\'' + attrStr(u.name) + '\', \'banned\')">🔨 Забанить навсегда</button>' +
                    '<button type="button" class="unban-btn" onclick="devStrikeVerdict(\'' + attrStr(u.name) + '\', \'active\')">✅ Помиловать (снять страйк)</button>' +
                '</div>';
        } else {
            verdictButtonsHTML = '<div class="report-meta">⏳ Ожидает финального решения Разработчика.</div>';
        }

        const card = document.createElement('div');
        card.className = 'report-card';
        card.style.borderLeftColor = '#f59e0b';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div class="comment-author-wrap">' + renderAvatarHTML(u.name, false) + ' ' + renderNickHTML(u.name) +
                ' <span style="color:#777;font-size:12px;">(@' + esc(u.username || '') + ')</span></div>' +
                '<span class="report-badge" style="color:#fbbf24;border-color:#d97706;background-color:rgba(251,191,36,.14);">⚠️ Страйк</span>' +
            '</div>' +
            '<div class="report-reason"><strong>Причина страйка:</strong> ' + esc(info.reason || '') + '</div>' +
            '<div class="report-meta">Выдал: ' + renderNickHTML(info.issuedBy || 'Управа') + (info.time ? ' в ' + esc(info.time) : '') + '</div>' +
            verdictButtonsHTML;
        container.appendChild(card);
    });
}

function devStrikeVerdict(targetName, finalStatus) {
    if (!isDev()) return;
    const target = usersRegistry[targetName];
    if (!target || isProtectedUser(targetName)) return;

    if (finalStatus === 'banned') {
        if (!confirm('Вынести окончательный приговор: ЗАБАНИТЬ НАВСЕГДА жителя «' + targetName + '»?')) return;
        applyPunishment(targetName, 'banned');
    } else {
        if (!confirm('Помиловать жителя «' + targetName + '» и снять страйк?')) return;
        applyPunishment(targetName, 'active');
    }
    renderAdminPanel();
}

// ---------- РЕЕСТР ЖИТЕЛЕЙ ----------
function renderCitizensTab() {
    const container = document.getElementById('adminCitizensList');
    const searchInput = document.getElementById('citizenSearchInput');
    if (!container) return;

    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const roleWeight = { dev: 0, admin: 1, user: 2 };

    const allUsers = Object.values(usersRegistry).filter(function (u) {
        if (!u || !u.name) return false;
        if (u.name === 'Управа Людограда' || u.name === 'Управа' || u.name === 'Гость') return false;
        if (!query) return true;
        return (u.name && u.name.toLowerCase().indexOf(query) !== -1) ||
            (u.username && u.username.toLowerCase().indexOf(query) !== -1);
    }).sort(function (a, b) {
        const wa = roleWeight[a.role] != null ? roleWeight[a.role] : 3;
        const wb = roleWeight[b.role] != null ? roleWeight[b.role] : 3;
        if (wa !== wb) return wa - wb;
        return String(a.name).localeCompare(String(b.name), 'ru');
    });

    container.innerHTML = '';
    if (allUsers.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">Жители не найдены.</div>';
        return;
    }

    allUsers.forEach(function (user) {
        let statusBadge;
        if (user.status === 'banned') statusBadge = '<span class="citizen-status-pill status-banned">🔨 Забанен</span>';
        else if (user.status === 'strike') statusBadge = '<span class="citizen-status-pill status-strike">⚠️ Страйк</span>';
        else statusBadge = '<span class="citizen-status-pill status-ok">Активен</span>';

        let rolePill = '';
        if (user.role === 'dev') rolePill = '<span class="role-pill">👑 Разработчик</span>';
        else if (user.role === 'admin') rolePill = '<span class="role-pill">🛡️ Член Управы</span>';

        const onlineText = typeof getUserOnlineStatusHTML === 'function' ? getUserOnlineStatusHTML(user) : '';

        const row = document.createElement('div');
        row.className = 'citizen-row-card';
        row.innerHTML =
            '<div class="citizen-row-left">' +
                renderAvatarHTML(user.name, false) +
                '<div class="citizen-row-info">' +
                    '<div class="citizen-row-top">' +
                        renderNickHTML(user.name) +
                        statusBadge +
                        rolePill +
                    '</div>' +
                    '<div class="citizen-row-meta">@' + esc(user.username || '—') + ' • ' + onlineText +
                    ' • В городе с ' + esc(user.joinedDate || '17 декабря 2026 г.') + '</div>' +
                '</div>' +
            '</div>' +
            '<button type="button" class="faction-edit-btn action-sm" onclick="openUserProfile(\'' + attrStr(user.name) + '\')">Открыть паспорт</button>';
        container.appendChild(row);
    });
}

// ---------- ЖУРНАЛ ----------
function renderLogsTab() {
    const header = document.getElementById('adminLogsHeader');
    const container = document.getElementById('adminLogsList');
    if (!header || !container) return;

    header.innerHTML =
        '<span class="admin-logs-count">Всего записей в архиве: ' + adminLogs.length + '</span>' +
        (currentUser.role === 'dev' && adminLogs.length > 0
            ? '<button type="button" class="faction-leave-btn" onclick="clearAdminLogs()">🗑️ Очистить архив</button>'
            : '');

    container.innerHTML = '';
    if (adminLogs.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">Журнал решений Управы пока пуст.</div>';
        return;
    }

    adminLogs.forEach(function (log) {
        if (!log) return;
        const color = /^#[0-9a-fA-F]{3,8}$/.test(String(log.color || '')) ? log.color : '#64748b';

        const card = document.createElement('div');
        card.className = 'log-card';
        card.style.borderLeftColor = color;
        card.innerHTML =
            '<div class="log-card-top">' +
                '<span class="log-type-tag" style="color:' + color + ';">' + esc(log.actionTitle || '') + '</span>' +
                '<span class="log-time">' + esc(log.time || '') + '</span>' +
            '</div>' +
            '<div class="log-details">' + (log.detailsHTML || '') + '</div>' +
            (log.quotedText ? '<div class="log-quote">«' + esc(log.quotedText) + '»</div>' : '');
        container.appendChild(card);
    });
}

// ---------- ПРЕДЛОЖЕНИЯ В АДМИНКЕ ----------
function renderAdminSuggestionsTab() {
    const container = document.getElementById('adminSuggestionsList');
    if (!container) return;

    const list = (typeof suggestions !== 'undefined' && Array.isArray(suggestions))
        ? suggestions
        : (safeParse(localStorage.getItem('rp_suggestions')) || []);

    container.innerHTML = '';
    if (list.length === 0) {
        container.innerHTML = '<div class="empty-chat-hint">Предложений и баг-репортов от жителей пока нет.</div>';
        return;
    }

    list.forEach(function (s) {
        if (!s) return;
        const starCount = s.stars ? Object.keys(s.stars).length : 0;
        const typeText = s.type === 'bug' ? '🐞 Баг' : '💡 Предложение';
        const delBtnHTML = currentUser.role === 'dev'
            ? '<button type="button" class="faction-leave-btn" onclick="deleteSuggestion(' + s.id + ')">🗑️ Удалить</button>'
            : '';

        const card = document.createElement('div');
        card.className = 'report-card';
        card.style.borderLeftColor = s.type === 'bug' ? '#ef4444' : '#4a6ee0';
        card.innerHTML =
            '<div class="report-card-header">' +
                '<div style="min-width:0;"><strong>' + esc(s.title || '') + '</strong> ' +
                '<span style="color:#888;font-size:12px;">(' + typeText + ' • ⭐ ' + starCount + ')</span></div>' +
                '<div class="report-meta">Автор: ' + renderNickHTML(s.author) + '</div>' +
            '</div>' +
            '<div class="report-quoted-text" style="font-size:13px;">' + esc(s.text || '') + '</div>' +
            '<div class="admin-sug-controls">' +
                '<select id="adminSugStatus-' + s.id + '" class="admin-select">' +
                    '<option value="registered"' + (s.status === 'registered' ? ' selected' : '') + '>Зарегистрировано</option>' +
                    '<option value="in_progress"' + (s.status === 'in_progress' ? ' selected' : '') + '>В разработке</option>' +
                    '<option value="done"' + (s.status === 'done' ? ' selected' : '') + '>Исполнено</option>' +
                    '<option value="rejected"' + (s.status === 'rejected' ? ' selected' : '') + '>Отклонено</option>' +
                '</select>' +
                '<textarea id="adminSugRes-' + s.id + '" class="comment-input" rows="3" style="width:100%; resize:vertical; font-family:inherit;" placeholder="Текст резолюции Управы (необязательно)...">' + esc(s.resolution || '') + '</textarea>' +
                '<button type="button" class="publish-btn" style="padding:9px 14px;" onclick="saveSuggestionVerdict(' + s.id + ')">Сохранить</button>' +
                delBtnHTML +
            '</div>';
        container.appendChild(card);
    });
}

function saveSuggestionVerdict(id) {
    const statusEl = document.getElementById('adminSugStatus-' + id);
    const resEl = document.getElementById('adminSugRes-' + id);
    if (!statusEl) return;

    const newStatus = statusEl.value;
    const newRes = resEl ? resEl.value.trim() : '';

    const arr = (typeof suggestions !== 'undefined' && Array.isArray(suggestions)) ? suggestions : [];
    const item = arr.find(function (s) { return s && s.id === id; });
    if (!item) return;

    item.status = newStatus;
    item.resolution = newRes;

    const statusNames = { registered: 'Зарегистрировано', in_progress: 'В разработке', done: 'Исполнено', rejected: 'Отклонено' };
    addAdminLog('💡 Вердикт по предложению', '#60a5fa',
        'Модератор <strong>' + esc(currentUser.name) + '</strong> изменил статус прошения «' + esc(item.title) +
        '» на <strong>' + (statusNames[newStatus] || newStatus) + '</strong>' +
        (newRes ? ' с резолюцией: «' + esc(newRes) + '».' : '.'));

    if (typeof saveAndRenderSuggestions === 'function') saveAndRenderSuggestions();
    else renderAdminSuggestionsTab();

    if (typeof addNotification === 'function' && item.author && item.author !== currentUser.name) {
        addNotification(item.author, currentUser.name,
            'обновил(а) статус вашего прошения «' + item.title + '»: ' + (statusNames[newStatus] || newStatus), 'suggestions');
    }
    toast('Статус и резолюция сохранены.', 'success');
}

// ---------- МОДАЛКА НАКАЗАНИЯ ----------
function openBanModal(targetName) {
    if (!hasAdminRole()) return;
    const target = usersRegistry[targetName];
    if (!target || isProtectedUser(targetName) || targetName === currentUser.name) return;

    const targetRole = target.role || 'user';
    const status = target.status || 'active';
    const me = currentUser.role;

    const canStrike = status === 'active' && (me === 'dev' || (me === 'admin' && targetRole === 'user'));
    const canBan = me === 'dev' && status !== 'banned';
    const canUnban = me === 'dev' && (status === 'strike' || status === 'banned');

    if (!canStrike && !canBan && !canUnban) {
        toast('Нет доступных действий для этого жителя.', 'warn');
        return;
    }

    document.getElementById('banTargetNameInput').value = targetName;
    document.getElementById('banTargetLabel').textContent = targetName;

    const reasonWrapper = document.getElementById('banReasonWrapper');
    const reasonInput = document.getElementById('banReasonInput');
    if (reasonWrapper) reasonWrapper.style.display = canStrike ? 'block' : 'none';
    if (reasonInput) reasonInput.value = '';

    let actionsHTML = '';
    if (canStrike) actionsHTML += '<button type="button" class="strike-btn modal-action-btn" onclick="submitBanModalAction(\'strike\')">⚠️ Выдать страйк</button>';
    if (canBan) actionsHTML += '<button type="button" class="ban-btn modal-action-btn" onclick="submitBanModalAction(\'banned\')">🔨 Забанить навсегда</button>';
    if (canUnban) actionsHTML += '<button type="button" class="unban-btn modal-action-btn" onclick="submitBanModalAction(\'active\')">✅ Снять ограничения / помиловать</button>';

    document.getElementById('banActionsBox').innerHTML = actionsHTML;
    document.getElementById('banModal').classList.add('open');
}

function closeBanModal() {
    const m = document.getElementById('banModal');
    if (m) m.classList.remove('open');
}

function submitBanModalAction(action) {
    const targetName = document.getElementById('banTargetNameInput').value;
    const reasonInput = document.getElementById('banReasonInput');
    const reason = reasonInput ? reasonInput.value.trim() : '';

    if (action === 'banned') {
        if (!confirm('Забанить жителя «' + targetName + '» навсегда?')) return;
        closeBanModal();
        applyPunishment(targetName, 'banned');
    } else if (action === 'active') {
        if (!confirm('Снять все ограничения с жителя «' + targetName + '»?')) return;
        closeBanModal();
        applyPunishment(targetName, 'active');
    } else if (action === 'strike') {
        closeBanModal();
        applyPunishment(targetName, 'strike', reason);
    }
}

// ---------- БЭКАП ГОРОДА (DEV) ----------
function renderDevBackupPanel() {
    const wrap = document.getElementById('devBackupPanel');
    if (!wrap) return;

    if (!isDev()) {
        wrap.innerHTML = '';
        return;
    }

    wrap.innerHTML =
        '<div class="dev-backup-panel">' +
            '<div class="dev-backup-info">' +
                '<strong>🛡️ Резервная копия Людограда (Архитектор)</strong>' +
                '<div>Сохрани снимок всех постов, бесед, движений и профилей на ПК</div>' +
            '</div>' +
            '<div class="dev-backup-actions">' +
                '<button type="button" class="publish-btn action-sm" onclick="downloadCityBackup()">💾 Скачать бэкап (.json)</button>' +
                '<button type="button" class="faction-edit-btn action-sm" style="border-color:rgba(251,191,36,.6);color:#fbbf24;" onclick="triggerRestoreCityBackup()">♻️ Восстановить из файла</button>' +
            '</div>' +
        '</div>';
}

async function downloadCityBackup() {
    if (!isDev() || typeof sbClient === 'undefined' || !sbClient) return;
    try {
        const { data: stateRows, error: err1 } = await sbClient.from('app_state').select('*');
        const { data: profilesRows, error: err2 } = await sbClient.from('profiles').select('*');
        if (err1 || err2) {
            toast('Ошибка выгрузки бэкапа: ' + ((err1 && err1.message) || (err2 && err2.message)), 'error');
            return;
        }

        const dump = {
            exportedAt: new Date().toISOString(),
            app_state: stateRows || [],
            profiles: profilesRows || []
        };

        const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'lyudograd_backup_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        toast('Бэкап скачан.', 'success');
    } catch (e) {
        toast('Ошибка выгрузки: ' + e.message, 'error');
    }
}

function triggerRestoreCityBackup() {
    if (!isDev() || typeof sbClient === 'undefined' || !sbClient) return;

    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
            const text = await file.text();
            const dump = JSON.parse(text);
            if (!dump || !Array.isArray(dump.app_state) || dump.app_state.length === 0) {
                toast('Неверный формат файла бэкапа!', 'error');
                return;
            }
            if (!confirm('Восстановить город из бэкапа от ' + (dump.exportedAt || 'неизвестной даты') +
                '?\n\nТекущие посты, беседы и движения будут заменены данными из файла.')) return;

            for (let i = 0; i < dump.app_state.length; i++) {
                const row = dump.app_state[i];
                if (row && row.key && row.data !== undefined) {
                    const { error } = await sbClient.from('app_state')
                        .upsert({ key: row.key, data: row.data }, { onConflict: 'key' });
                    if (error) {
                        toast('Ошибка восстановления: ' + error.message, 'error');
                        return;
                    }
                }
            }
            toast('✅ Город восстановлен из бэкапа! Перезагрузка...', 'success');
            setTimeout(function () { location.reload(); }, 1200);
        } catch (err) {
            toast('Ошибка чтения файла: ' + err.message, 'error');
        }
    };
    inp.click();
}

updateAdminBadgeCount();
// ---------- УПРАВЛЕНИЕ БЕГУЩЕЙ ЛЕНТОЙ «ВЕДОМОСТИ» (DEV + ADMIN) ----------
function ensureAdminNewsSubtab() {
    if (!hasAdminRole()) return;
    const panel = document.getElementById('adminPanel');
    if (!panel) return;

    const anyTabBtn = panel.querySelector('.admin-subtab-btn');
    const tabsBar = anyTabBtn ? anyTabBtn.parentElement : null;
    if (tabsBar && !document.getElementById('adminNewsSubtabBtn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'adminNewsSubtabBtn';
        btn.className = 'admin-subtab-btn';
        btn.textContent = '⚡ Ведомости';
        btn.onclick = function () { openAdminSubtab('news', btn); };
        tabsBar.appendChild(btn);
    }

    const anySubpage = panel.querySelector('.admin-subpage');
    const subHost = anySubpage ? anySubpage.parentElement : panel;
    if (subHost && !document.getElementById('adminSub-news')) {
        const page = document.createElement('div');
        page.id = 'adminSub-news';
        page.className = 'admin-subpage';
        page.innerHTML = '<div id="adminNewsManagerBox"></div>';
        subHost.appendChild(page);
    }
}

function adminPublishCustomNews() {
    if (!hasAdminRole()) return;
    const iconEl = document.getElementById('adminNewsIconSelect');
    const textEl = document.getElementById('adminNewsTextInput');
    const icon = iconEl ? iconEl.value : '⚡';
    const text = textEl ? textEl.value.trim() : '';

    if (!text) {
        toast('Введите текст новости для бегущей строки!', 'error');
        return;
    }

    if (typeof pushCityNews === 'function') {
        pushCityNews(icon, text);
    } else if (typeof newsTickerState !== 'undefined') {
        newsTickerState.items.unshift({
            id: Date.now() + Math.floor(Math.random() * 1000),
            icon: icon,
            text: text,
            time: nowTime()
        });
        localStorage.setItem('rp_news_ticker', JSON.stringify(newsTickerState));
        if (typeof pushStateToCloud === 'function') pushStateToCloud('news_ticker', newsTickerState);
        if (typeof renderNewsTicker === 'function') renderNewsTicker();
    }

    if (textEl) textEl.value = '';
    addAdminLog('⚡ Выпуск в «Ведомости»', '#fbbf24',
        'Модератор <strong>' + esc(currentUser.name) + '</strong> запустил(а) новость в бегущую строку: «' + esc(text) + '».');
    renderAdminNewsTab();
    toast('⚡ Новость запущена в бегущую строку!', 'success');
}

function adminDeleteTickerNews(newsId) {
    if (!hasAdminRole() || typeof newsTickerState === 'undefined' || !Array.isArray(newsTickerState.items)) return;
    newsTickerState.items = newsTickerState.items.filter(function (it) { return it && String(it.id) !== String(newsId); });
    localStorage.setItem('rp_news_ticker', JSON.stringify(newsTickerState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('news_ticker', newsTickerState);
    if (typeof renderNewsTicker === 'function') renderNewsTicker();
    renderAdminNewsTab();
    toast('Новость удалена из ленты.', 'info');
}

function adminClearAllTickerNews() {
    if (!hasAdminRole() || typeof newsTickerState === 'undefined') return;
    if (!confirm('Очистить всю бегущую строку «Ведомостей» на сегодня?')) return;
    newsTickerState.items = [];
    localStorage.setItem('rp_news_ticker', JSON.stringify(newsTickerState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('news_ticker', newsTickerState);
    if (typeof renderNewsTicker === 'function') renderNewsTicker();
    addAdminLog('🗑️ Очистка «Ведомостей»', '#f87171',
        'Модератор <strong>' + esc(currentUser.name) + '</strong> очистил(а) бегущую ленту новостей.');
    renderAdminNewsTab();
    toast('Лента «Ведомостей» очищена.', 'info');
}
function renderAdminNewsTab() {
    const box = document.getElementById('adminNewsManagerBox');
    if (!box || !hasAdminRole()) return;

    const items = (typeof newsTickerState !== 'undefined' && Array.isArray(newsTickerState.items))
        ? newsTickerState.items
        : [];

    let listHTML = '';
    if (items.length === 0) {
        listHTML = '<div class="empty-chat-hint">В бегущей строке за сегодня пока пусто — крутится ночная заглушка.</div>';
    } else {
        listHTML = items.map(function (it) {
            return '<div class="report-card" style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
                '<div style="min-width:0;font-size:13.5px;">' +
                    '<span style="color:#888;font-size:11.5px;font-weight:700;">[' + esc(it.time || '') + ' МСК]</span> ' +
                    '<span>' + esc(it.icon || '⚡') + '</span> ' +
                    '<span>' + esc(it.text || '') + '</span>' +
                '</div>' +
                '<button type="button" class="ban-btn" style="padding:5px 10px;flex-shrink:0;" onclick="adminDeleteTickerNews(\'' + attrStr(it.id) + '\')">🗑️ Удалить</button>' +
            '</div>';
        }).join('');
    }

    box.innerHTML =
        '<div class="report-card" style="border-left-color:#fbbf24;margin-bottom:14px;">' +
            '<div class="report-card-header">' +
                '<strong>⚡ Запустить срочную новость в «Ведомости»</strong>' +
                (items.length > 0 ? '<button type="button" class="faction-leave-btn" onclick="adminClearAllTickerNews()">🗑️ Очистить всю ленту</button>' : '') +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
                '<select id="adminNewsIconSelect" class="admin-select" style="width:74px;">' +
                    '<option value="⚡">⚡</option>' +
                    '<option value="🚨">🚨</option>' +
                    '<option value="🏛️">🏛️</option>' +
                    '<option value="🔨">🔨</option>' +
                    '<option value="🔥">🔥</option>' +
                    '<option value="📢">📢</option>' +
                '</select>' +
                '<input type="text" id="adminNewsTextInput" class="comment-input" style="flex:1;min-width:220px;" placeholder="Текст экстренной сводки для Общей площади..." onkeydown="if(event.key===\'Enter\')adminPublishCustomNews()">' +
                '<button type="button" class="publish-btn" style="padding:9px 16px;" onclick="adminPublishCustomNews()">В эфир</button>' +
            '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;">' + listHTML + '</div>';
}

setTimeout(ensureAdminNewsSubtab, 300);
