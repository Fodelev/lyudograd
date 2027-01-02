/* =========================================================
   ЛЮДОГРАД · ЛЕНТА, ПОСТЫ, ОПРОСЫ
   ========================================================= */

let posts = safeParse(localStorage.getItem('rp_posts')) || [];
if (!Array.isArray(posts)) posts = [];
const LAST_TAB_KEY = 'rp_last_tab';

function saveLastTab(tabName, extraUser) {
    try {
        localStorage.setItem(LAST_TAB_KEY, JSON.stringify({
            tab: String(tabName || 'feed'),
            user: extraUser || null
        }));
    } catch (e) {}
}

let openCommentBoxes = {};
let openPostReactionId = null;
let pendingPostAttachments = [];
let pendingCommentAttachments = {};
let uploadingCommentFiles = {};
let isUploadingPostFiles = false;

const postReactionsList = ['❤️', '🔥', '😂', '👍', '👎', '💀'];

function savePosts() {
    localStorage.setItem('rp_posts', JSON.stringify(posts));
    renderPosts();
}

// ---------- НАВИГАЦИЯ ----------
function openTab(tabName, clickedButton) {
    const page = document.getElementById(tabName);
    if (!page) return;

    document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });

    page.classList.add('active');
    const btn = clickedButton || document.querySelector('.sidebar .tab-btn[data-tab="' + tabName + '"]');
    if (btn) btn.classList.add('active');
    saveLastTab(tabName);

    if (tabName === 'adminPanel' && typeof renderAdminPanel === 'function') renderAdminPanel();
    if (tabName === 'suggestions' && typeof renderSuggestions === 'function') renderSuggestions();
    if (tabName === 'chats' && typeof renderChats === 'function') renderChats();
    if (tabName === 'factions' && typeof renderFactions === 'function') renderFactions();
    if (tabName === 'feed' && typeof renderOnlineWidget === 'function') renderOnlineWidget();

    const main = document.querySelector('.main-content');
    if (main) main.scrollTop = 0;
}

// ---------- СОЗДАНИЕ ПОСТА ----------
function toggleCreator(show) {
    if (show && !canUserWrite()) return;
    const creator = document.getElementById('postCreator');
    const openBtn = document.getElementById('openCreatorBtn');
    if (!creator) return;
    if (show) {
        creator.classList.add('open');
        if (openBtn) openBtn.style.display = 'none';
        const ta = document.getElementById('postTextInput');
        if (ta) ta.focus();
    } else {
        creator.classList.remove('open');
        if (openBtn) openBtn.style.display = 'block';
    }
}

function getUserFaction(username) {
    const list = (typeof factions !== 'undefined' && Array.isArray(factions))
        ? factions
        : (safeParse(localStorage.getItem('rp_factions')) || []);
    return list.find(function (f) {
        return f && Array.isArray(f.members) && f.members.includes(username);
    }) || null;
}

// ---------- КОНСТРУКТОР ОПРОСА ----------
let isPollBuilderActive = false;

function togglePollBuilder(forceState) {
    const box = document.getElementById('pollBuilderBox');
    const btn = document.getElementById('togglePollBuilderBtn');
    const list = document.getElementById('pollOptionsInputs');
    if (!box) return;

    isPollBuilderActive = typeof forceState === 'boolean' ? forceState : !isPollBuilderActive;
    box.style.display = isPollBuilderActive ? 'flex' : 'none';
    if (btn) btn.style.display = isPollBuilderActive ? 'none' : 'inline-block';

    if (isPollBuilderActive && list && list.children.length === 0) {
        addPollOptionInput();
        addPollOptionInput();
    }
    if (!isPollBuilderActive) {
        const q = document.getElementById('pollQuestionInput');
        const anon = document.getElementById('pollAnonymousCheckbox');
        if (q) q.value = '';
        if (anon) anon.checked = false;
        if (list) list.innerHTML = '';
    }
}

function addPollOptionInput() {
    const list = document.getElementById('pollOptionsInputs');
    if (!list) return;
    const count = list.children.length;
    if (count >= 10) {
        toast('Максимум 10 вариантов ответа.', 'warn');
        return;
    }

    const row = document.createElement('div');
    row.className = 'poll-option-input-row';
    row.innerHTML =
        '<input type="text" class="poll-opt-field" placeholder="Вариант ' + (count + 1) + '" maxlength="100">' +
        (count >= 2 ? '<button type="button" class="close-creator-btn" onclick="this.parentElement.remove(); updatePollOptionPlaceholders();" title="Удалить">✕</button>' : '');
    list.appendChild(row);
    updatePollOptionPlaceholders();
    const last = row.querySelector('input');
    if (last) last.focus();
}

function updatePollOptionPlaceholders() {
    const list = document.getElementById('pollOptionsInputs');
    const addBtn = document.getElementById('addPollOptionBtn');
    if (!list) return;
    const fields = list.querySelectorAll('.poll-opt-field');
    fields.forEach(function (inp, idx) { inp.placeholder = 'Вариант ' + (idx + 1); });
    if (addBtn) addBtn.style.display = fields.length >= 10 ? 'none' : 'inline-block';
}

function collectPollDataFromBuilder() {
    if (!isPollBuilderActive) return null;
    const qInput = document.getElementById('pollQuestionInput');
    const anonCheck = document.getElementById('pollAnonymousCheckbox');
    const fields = document.querySelectorAll('#pollOptionsInputs .poll-opt-field');

    const options = [];
    fields.forEach(function (f, idx) {
        const val = f.value.trim();
        if (val) options.push({ id: idx + 1, text: val, voters: [] });
    });

    if (options.length < 2) {
        toast('Для опроса нужно заполнить минимум 2 варианта ответа.', 'error');
        return 'INVALID';
    }

    return {
        question: qInput ? qInput.value.trim() : '',
        isAnonymous: anonCheck ? anonCheck.checked : false,
        options: options
    };
}

function voteInPostPoll(postId, optionIndex) {
    if (!requireAuthForAction('🔐 Войдите, чтобы голосовать в опросах.')) return;
    const post = posts.find(function (p) { return p.id === postId; });
    if (!post || !post.poll || !Array.isArray(post.poll.options)) return;
    if (!post.poll.options[optionIndex]) return;

    const userName = currentUser.name;
    let previousIndex = -1;

    post.poll.options.forEach(function (opt, idx) {
        if (!Array.isArray(opt.voters)) opt.voters = [];
        if (opt.voters.includes(userName)) {
            previousIndex = idx;
            opt.voters = opt.voters.filter(function (v) { return v !== userName; });
        }
    });

    if (previousIndex !== optionIndex) {
        post.poll.options[optionIndex].voters.push(userName);
    }

    savePosts();
}

function openPollVotersModal(postId) {
    const post = posts.find(function (p) { return p.id === postId; });
    if (!post || !post.poll || post.poll.isAnonymous) return;

    const modal = document.getElementById('pollVotersModal');
    const titleEl = document.getElementById('pollVotersModalTitle');
    const listEl = document.getElementById('pollVotersList');
    if (!modal || !listEl) return;

    titleEl.textContent = '👥 ' + (post.poll.question || 'Результаты голосования');
    listEl.innerHTML = '';

    post.poll.options.forEach(function (opt) {
        const voters = Array.isArray(opt.voters) ? opt.voters : [];
        const section = document.createElement('div');
        section.style.marginBottom = '14px';

        let votersHTML = '';
        if (voters.length === 0) {
            votersHTML = '<div style="font-size:12px;color:#666;padding:4px 0;">Пока никто не выбрал этот вариант</div>';
        } else {
            votersHTML = voters.map(function (vName) {
                return '<div class="member-list-item" style="padding:6px 10px;">' +
                    '<div class="comment-author-wrap">' + renderAvatarHTML(vName, true) + ' ' + renderNickHTML(vName) + '</div>' +
                    '</div>';
            }).join('');
        }

        section.innerHTML =
            '<div style="font-size:13px;font-weight:700;color:#93c5fd;padding-bottom:6px;border-bottom:1px solid #2b2f3a;margin-bottom:6px;word-break:break-word;">' +
                esc(opt.text) + ' (' + voters.length + ')' +
            '</div>' + votersHTML;
        listEl.appendChild(section);
    });

    modal.classList.add('open');
}

function closePollVotersModal() {
    const m = document.getElementById('pollVotersModal');
    if (m) m.classList.remove('open');
}

function renderPostPollHTML(post) {
    if (!post.poll || !Array.isArray(post.poll.options) || post.poll.options.length === 0) return '';

    const userName = currentUser.name;
    let totalVotes = 0;
    let myOptionIndex = -1;

    post.poll.options.forEach(function (opt, idx) {
        const voters = Array.isArray(opt.voters) ? opt.voters : [];
        totalVotes += voters.length;
        if (voters.includes(userName)) myOptionIndex = idx;
    });

    const showResults = myOptionIndex !== -1 || post.author === userName;

    const optionsHTML = post.poll.options.map(function (opt, idx) {
        const count = Array.isArray(opt.voters) ? opt.voters.length : 0;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const isSelected = idx === myOptionIndex;

        if (!showResults) {
            return '<button type="button" class="poll-choice-btn" onclick="voteInPostPoll(' + post.id + ', ' + idx + ')">' +
                '<div class="poll-choice-content"><span>' + esc(opt.text) + '</span></div>' +
                '</button>';
        }

        return '<button type="button" class="poll-choice-btn voted' + (isSelected ? ' my-choice' : '') + '" onclick="voteInPostPoll(' + post.id + ', ' + idx + ')" title="Нажми, чтобы проголосовать, переголосовать или снять голос">' +
            '<div class="poll-fill-bar" style="width:' + pct + '%;"></div>' +
            '<div class="poll-choice-content">' +
                '<span>' + (isSelected ? '✓ ' : '') + esc(opt.text) + '</span>' +
                '<span class="poll-pct-label">' + pct + '% (' + count + ')</span>' +
            '</div>' +
            '</button>';
    }).join('');

    let footerRightHTML = '';
    if (post.poll.isAnonymous) {
        footerRightHTML = '<span>🕵️ Анонимный опрос</span>';
    } else if (showResults && totalVotes > 0) {
        footerRightHTML = '<span class="poll-link" onclick="openPollVotersModal(' + post.id + ')">👥 Кто проголосовал</span>';
    } else {
        footerRightHTML = '<span>Проголосуйте, чтобы увидеть итоги</span>';
    }

    return '<div class="post-poll-box">' +
        (post.poll.question ? '<div class="post-poll-question">📊 ' + esc(post.poll.question) + '</div>' : '') +
        '<div class="post-poll-options">' + optionsHTML + '</div>' +
        '<div class="post-poll-footer">' +
            '<span>Всего голосов: ' + totalVotes + '</span>' +
            footerRightHTML +
        '</div>' +
        '</div>';
}
// ---------- ВЛОЖЕНИЯ ПОСТОВ И КОММЕНТАРИЕВ ----------
function renderPostAttachPreview() {
    const box = document.getElementById('postAttachPreview');
    if (!box) return;
    if (pendingPostAttachments.length === 0 && !isUploadingPostFiles) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    box.style.display = 'flex';
    let html = '';
    pendingPostAttachments.forEach(function (a, idx) {
        html += attachmentPreviewItemHTML(a, 'removePostAttachment(' + idx + ')');
    });
    if (isUploadingPostFiles) {
        html += '<div class="attach-preview-item"><span>⏳ Загрузка файлов…</span></div>';
    }
    box.innerHTML = html;
}

function removePostAttachment(idx) {
    pendingPostAttachments.splice(idx, 1);
    renderPostAttachPreview();
}

async function handlePostAttachmentsSelected(input) {
    const files = input && input.files ? Array.from(input.files) : [];
    if (input) input.value = '';
    if (files.length === 0) return;
    if (!requireAuthForAction('🔐 Войдите, чтобы прикреплять файлы к постам.')) return;

    isUploadingPostFiles = true;
    renderPostAttachPreview();
    await uploadAttachmentFiles(files, function (att) {
        pendingPostAttachments.push(att);
        renderPostAttachPreview();
    });
    isUploadingPostFiles = false;
    renderPostAttachPreview();
}

function renderCommentAttachPreview(postId) {
    const box = document.getElementById('commentAttachPreview-' + postId);
    if (!box) return;
    const list = Array.isArray(pendingCommentAttachments[postId]) ? pendingCommentAttachments[postId] : [];
    const uploading = Boolean(uploadingCommentFiles[postId]);
    if (list.length === 0 && !uploading) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    box.style.display = 'flex';
    let html = '';
    list.forEach(function (a, idx) {
        html += attachmentPreviewItemHTML(a, 'removeCommentAttachment(' + postId + ', ' + idx + ')');
    });
    if (uploading) html += '<div class="attach-preview-item"><span>⏳ Загрузка файлов…</span></div>';
    box.innerHTML = html;
}

function removeCommentAttachment(postId, idx) {
    const list = pendingCommentAttachments[postId];
    if (!Array.isArray(list)) return;
    list.splice(idx, 1);
    renderCommentAttachPreview(postId);
}

async function handleCommentAttachmentsSelected(postId, input) {
    const files = input && input.files ? Array.from(input.files) : [];
    if (input) input.value = '';
    if (files.length === 0) return;
    if (!requireAuthForAction('🔐 Войдите, чтобы прикреплять файлы к комментариям.')) return;

    if (!Array.isArray(pendingCommentAttachments[postId])) pendingCommentAttachments[postId] = [];
    uploadingCommentFiles[postId] = true;
    renderCommentAttachPreview(postId);
    await uploadAttachmentFiles(files, function (att) {
        if (!Array.isArray(pendingCommentAttachments[postId])) pendingCommentAttachments[postId] = [];
        pendingCommentAttachments[postId].push(att);
        renderCommentAttachPreview(postId);
    });
    uploadingCommentFiles[postId] = false;
    renderCommentAttachPreview(postId);
}
// ---------- ОТРИСОВКА ЛЕНТЫ ----------
function formatLocalPostTime(postObj) {
    const ts = postObj && (postObj.createdAt || (typeof postObj.id === 'number' && postObj.id > 1700000000000 ? postObj.id : null));
    if (ts) {
        const d = new Date(ts);
        if (!isNaN(d.getTime())) return nowTime(d);
    }
    return (postObj && postObj.time) ? postObj.time : '';
}

function renderPosts() {
    const upravaWrap = document.getElementById('postAsUpravaWrapper');
    if (upravaWrap) upravaWrap.style.display = isDev() ? 'inline-flex' : 'none';

    const banner = document.getElementById('welcomeBanner');
    if (banner) {
        const hasPosts = posts.some(function (p) { return p && p.author === currentUser.name; });
        banner.style.display = !(currentUser.hasPosted || hasPosts) ? 'block' : 'none';
    }

    const container = document.getElementById('postsContainer');
    if (!container) return;
    container.innerHTML = '';

    if (posts.length === 0) {
        container.innerHTML = '<div class="empty-feed">На площади пока тихо. Напиши первый пост — и город оживёт!</div>';
        return;
    }

    posts.forEach(function (post) {
        if (!post) return;
        if (!Array.isArray(post.comments)) post.comments = [];
        if (!Array.isArray(post.attachments)) post.attachments = [];
        if (!post.userReactions || typeof post.userReactions !== 'object') {
            post.userReactions = {};
            if (post.liked) post.userReactions[currentUser.name] = '❤️';
        }

        const userFaction = post.isOfficial ? null : getUserFaction(post.author);
        let factionHTML = '';
        if (userFaction) {
            const color = /^#[0-9a-fA-F]{3,8}$/.test(userFaction.color || '') ? userFaction.color : '#5b7cfa';
            factionHTML = '<span class="faction-badge" style="color:' + color + '; border:1px solid ' + color + '; background-color:' + color + '1a;">' + esc(userFaction.name) + '</span>';
        } else if (post.faction) {
            factionHTML = '<span class="faction-badge">' + esc(post.faction) + '</span>';
        }

        const isCommentsOpen = openCommentBoxes[post.id] ? 'open' : '';

        const counts = {};
        Object.values(post.userReactions).forEach(function (em) {
            if (em) counts[em] = (counts[em] || 0) + 1;
        });

        let pillsHTML = '';
        Object.keys(counts).forEach(function (emoji) {
            const isMine = post.userReactions[currentUser.name] === emoji;
            pillsHTML += '<button type="button" class="reaction-pill' + (isMine ? ' my-reaction' : '') +
                '" onclick="togglePostReaction(event, ' + post.id + ', \'' + attrStr(emoji) + '\')">' + esc(emoji) + ' ' + counts[emoji] + '</button>';
        });

        let pickerHTML = '';
        if (openPostReactionId === post.id) {
            pickerHTML = '<div class="post-reaction-picker" onclick="event.stopPropagation()">';
            postReactionsList.forEach(function (emoji) {
                pickerHTML += '<button type="button" class="emoji-choice-btn" onclick="togglePostReaction(event, ' + post.id + ', \'' + attrStr(emoji) + '\')">' + emoji + '</button>';
            });
            pickerHTML += '</div>';
        }

        let commentsListHTML = '';
        post.comments.forEach(function (c) {
            if (!c) return;
            const canDeleteComment = c.author === currentUser.name || hasAdminRole();
            const delCommentBtn = canDeleteComment
                ? '<button type="button" class="delete-comment-btn" onclick="deleteComment(' + post.id + ', ' + c.id + ')" title="Удалить комментарий">✕</button>'
                : '';

            commentsListHTML +=
                '<div class="comment-item">' +
                    '<div class="comment-header">' +
                        '<span class="comment-author comment-author-wrap">' + renderAvatarHTML(c.author, true) + renderNickHTML(c.author) + '</span>' +
                        '<div class="comment-meta">' +
                            '<span>' + esc(c.time || '') + '</span>' +
                            delCommentBtn +
                        '</div>' +
                    '</div>' +
                    (c.text ? '<div class="comment-text">' + esc(c.text) + '</div>' : '') +
                    renderAttachmentsHTML(c.attachments) +
                '</div>';
        });

        const createdTs = Number(post.createdAt || (typeof post.id === 'number' && post.id > 1700000000000 ? post.id : 0));
        const canEditPost = !isGuestUser() && post.author === currentUser.name && createdTs > 0 && (Date.now() - createdTs < 3600000);
        const isEditingThisPost = typeof editingPostId !== 'undefined' && editingPostId === post.id;

        const canDeletePost = post.author === currentUser.name || hasAdminRole();
        const editBtnHTML = canEditPost
            ? '<button type="button" class="action-btn" style="color:var(--accent);" onclick="startEditPost(' + post.id + ')">Редактировать</button>'
            : '';
        const rightActionBtn = canDeletePost
            ? '<div style="display:flex;align-items:center;gap:8px;">' + editBtnHTML + '<button type="button" class="action-btn delete-btn" onclick="deletePost(' + post.id + ')">Удалить</button></div>'
            : '<button type="button" class="action-btn report-post-btn" onclick="openReportModal(' + post.id + ')">Жалоба</button>';

        const editedBadgeHTML = post.editedAt ? ' <span style="opacity:.65;font-size:11px;" title="Публикация была отредактирована">(изм.)</span>' : '';

        let bodyContentHTML = '';
        if (isEditingThisPost) {
            bodyContentHTML =
                '<div style="display:flex;flex-direction:column;gap:8px;margin:6px 0 10px;">' +
                    '<textarea id="editPostTextarea-' + post.id + '" rows="4" style="width:100%;resize:vertical;">' + esc(post.text || '') + '</textarea>' +
                    '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
                        '<button type="button" class="sug-filter-btn" onclick="cancelEditPost()">Отмена</button>' +
                        '<button type="button" class="publish-btn" style="padding:6px 14px;" onclick="saveEditedPost(' + post.id + ')">Сохранить</button>' +
                    '</div>' +
                '</div>';
        } else if (post.text) {
            bodyContentHTML = '<div class="post-text">' + esc(post.text) + '</div>';
        }

        const postElement = document.createElement('div');
        postElement.className = 'post-card';
        postElement.innerHTML =
            '<div class="post-header">' +
                '<div class="author-info">' +
                    renderAvatarHTML(post.author, false) +
                    '<span class="author-name">' + renderNickHTML(post.author) + '</span>' +
                    factionHTML +
                '</div>' +
                '<span class="post-time">' + esc(formatLocalPostTime(post)) + editedBadgeHTML + '</span>' +
            '</div>' +
            bodyContentHTML +
            renderAttachmentsHTML(post.attachments) +
            renderPostPollHTML(post) +
            '<div class="post-footer">' +
                '<div class="footer-left">' +
                    '<div class="post-reaction-wrap">' +
                        pickerHTML +
                        '<button type="button" class="post-add-reaction-btn" onclick="togglePostPicker(event, ' + post.id + ')" title="Добавить реакцию">+</button>' +
                        pillsHTML +
                    '</div>' +
                    '<button type="button" class="comment-toggle-btn" onclick="toggleComments(' + post.id + ')">💬 Комментарии (' + post.comments.length + ')</button>' +
                '</div>' +
                rightActionBtn +
            '</div>' +
            '<div id="comments-' + post.id + '" class="comments-section ' + isCommentsOpen + '">' +
                commentsListHTML +
                '<div class="comment-form">' +
                    (isGuestUser()
                        ? '<button type="button" class="comment-guest-btn" onclick="openAuthModal(\'register\')">🔐 Войдите, чтобы оставить комментарий</button>'
                        : '<label class="comment-attach-btn" title="Прикрепить фото или файл">📎<input type="file" multiple style="display:none;" onchange="handleCommentAttachmentsSelected(' + post.id + ', this)"></label>' +
                          '<input type="text" id="commentInput-' + post.id + '" class="comment-input" placeholder="Написать комментарий..." maxlength="1000" onkeydown="if(event.key===\'Enter\') addComment(' + post.id + ')">' +
                          '<button type="button" class="comment-send-btn" onclick="addComment(' + post.id + ')">Отправить</button>') +
                '</div>' +
                '<div id="commentAttachPreview-' + post.id + '" class="attach-preview-row" style="display:none;"></div>' +
            '</div>';
        container.appendChild(postElement);
        if (Array.isArray(pendingCommentAttachments[post.id]) && pendingCommentAttachments[post.id].length > 0) {
            renderCommentAttachPreview(post.id);
        }
    });
}

document.addEventListener('click', function () {
    if (openPostReactionId !== null) {
        openPostReactionId = null;
        renderPosts();
    }
});

function togglePostPicker(event, postId) {
    if (event) event.stopPropagation();
    if (!requireAuthForAction('🔐 Войдите, чтобы ставить реакции.')) return;
    openPostReactionId = openPostReactionId === postId ? null : postId;
    renderPosts();
}

function togglePostReaction(event, postId, emoji) {
    if (event) event.stopPropagation();
    if (!requireAuthForAction('🔐 Войдите, чтобы ставить реакции.')) return;
    const post = posts.find(function (p) { return p.id === postId; });
    if (!post) return;
    if (!post.userReactions) post.userReactions = {};
    if (post.userReactions[currentUser.name] === emoji) {
        delete post.userReactions[currentUser.name];
    } else {
        post.userReactions[currentUser.name] = emoji;
    }
    openPostReactionId = null;
    savePosts();
}

function createPost() {
    if (!canUserWrite()) return;
    if (isUploadingPostFiles) {
        toast('⏳ Файлы ещё загружаются, подождите пару секунд.', 'warn');
        return;
    }
    const textInput = document.getElementById('postTextInput');
    const text = textInput.value.trim();
    const pollData = collectPollDataFromBuilder();
    const attachments = pendingPostAttachments.slice();

    if (pollData === 'INVALID') return;
    if (!text && !pollData && attachments.length === 0) {
        toast('Напиши текст поста или прикрепи файл!', 'error');
        return;
    }

    const upravaCheck = document.getElementById('postAsUpravaCheckbox');
    const isUpravaPost = isDev() && upravaCheck && upravaCheck.checked;
    const postAuthorName = isUpravaPost ? 'Управа Людограда' : currentUser.name;
    const finalText = text || (pollData && pollData.question ? '📊 ' + pollData.question : (pollData ? '📊 Опрос' : ''));

    posts.unshift({
        id: Date.now(),
        author: postAuthorName,
        isOfficial: isUpravaPost,
        faction: '',
        text: finalText,
        attachments: attachments,
        time: nowTime(),
        createdAt: Date.now(),
        poll: pollData,
        userReactions: {},
        comments: []
    });

    currentUser.hasPosted = true;
    const regUser = usersRegistry[currentUser.name] || normalizeUser(currentUser, currentUser.name);
    regUser.hasPosted = true;
    usersRegistry[currentUser.name] = regUser;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    localStorage.setItem('rp_users_registry', JSON.stringify(usersRegistry));
    if (regUser.id && typeof pushProfileToCloud === 'function') pushProfileToCloud(regUser);

    savePosts();
    textInput.value = '';
    pendingPostAttachments = [];
    renderPostAttachPreview();
    togglePollBuilder(false);
    if (upravaCheck) upravaCheck.checked = false;
    toggleCreator(false);
}

function toggleComments(postId) {
    openCommentBoxes[postId] = !openCommentBoxes[postId];
    const section = document.getElementById('comments-' + postId);
    if (section) {
        section.classList.toggle('open', Boolean(openCommentBoxes[postId]));
        if (openCommentBoxes[postId]) {
            const input = document.getElementById('commentInput-' + postId);
            if (input) input.focus();
        }
    }
}

function addComment(postId) {
    if (!canUserWrite()) return;
    if (uploadingCommentFiles[postId]) {
        toast('⏳ Файлы ещё загружаются, подождите пару секунд.', 'warn');
        return;
    }
    const input = document.getElementById('commentInput-' + postId);
    if (!input) return;
    const text = input.value.trim();
    const attachments = Array.isArray(pendingCommentAttachments[postId]) ? pendingCommentAttachments[postId].slice() : [];
    if (!text && attachments.length === 0) return;

    const post = posts.find(function (p) { return p.id === postId; });
    if (!post) return;
    if (!Array.isArray(post.comments)) post.comments = [];

    post.comments.push({
        id: Date.now(),
        author: currentUser.name,
        text: text,
        attachments: attachments,
        time: nowTime(),
        createdAt: Date.now()
    });

    pendingCommentAttachments[postId] = [];
    openCommentBoxes[postId] = true;
    savePosts();
    renderCommentAttachPreview(postId);

    const newInput = document.getElementById('commentInput-' + postId);
    if (newInput) newInput.focus();
}

function deleteComment(postId, commentId) {
    const post = posts.find(function (p) { return p.id === postId; });
    if (!post || !Array.isArray(post.comments)) return;
    const comment = post.comments.find(function (c) { return c.id === commentId; });
    if (!comment) return;
    if (comment.author !== currentUser.name && !hasAdminRole()) return;
        if (typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(comment.attachments);
    post.comments = post.comments.filter(function (c) { return c.id !== commentId; });
    savePosts();
}

function deletePost(id) {
    const post = posts.find(function (p) { return p.id === id; });
    if (!post) return;
    if (post.author !== currentUser.name && !hasAdminRole()) return;
    if (!confirm('Удалить эту публикацию?')) return;

    if (post.author !== currentUser.name && typeof addAdminLog === 'function') {
        addAdminLog('🗑️ Удаление поста с площади', '#f87171',
            'Модератор <strong>' + esc(currentUser.name) + '</strong> удалил публикацию жителя <strong>' + esc(post.author) + '</strong>.',
            post.text);
    }
    if (typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(post.attachments);
    posts = posts.filter(function (p) { return p.id !== id; });
    delete openCommentBoxes[id];
    delete pendingCommentAttachments[id];
    if (openPostReactionId === id) openPostReactionId = null;
    savePosts();
}
let editingPostId = null;

function startEditPost(postId) {
    const post = posts.find(function (p) { return p && p.id === postId; });
    if (!post || post.author !== currentUser.name) return;
    const createdTs = Number(post.createdAt || (typeof post.id === 'number' && post.id > 1700000000000 ? post.id : 0));
    if (!createdTs || Date.now() - createdTs >= 3600000) {
        toast('⏳ Время редактирования истекло (доступно только в течение 1 часа).', 'warn');
        renderPosts();
        return;
    }
    editingPostId = postId;
    renderPosts();
    const ta = document.getElementById('editPostTextarea-' + postId);
    if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
    }
}

function cancelEditPost() {
    editingPostId = null;
    renderPosts();
}

function saveEditedPost(postId) {
    const post = posts.find(function (p) { return p && p.id === postId; });
    if (!post || post.author !== currentUser.name) return;
    const createdTs = Number(post.createdAt || (typeof post.id === 'number' && post.id > 1700000000000 ? post.id : 0));
    if (!createdTs || Date.now() - createdTs >= 3600000) {
        editingPostId = null;
        toast('⏳ Время редактирования истекло (1 час).', 'warn');
        renderPosts();
        return;
    }

    const ta = document.getElementById('editPostTextarea-' + postId);
    const newText = ta ? ta.value.trim() : '';
    const hasAttachments = Array.isArray(post.attachments) && post.attachments.length > 0;
    const hasPoll = Boolean(post.poll && Array.isArray(post.poll.options) && post.poll.options.length > 0);

    if (!newText && !hasAttachments && !hasPoll) {
        toast('Текст поста не может быть пустым!', 'error');
        return;
    }

    if (newText !== (post.text || '')) {
        post.text = newText;
        post.editedAt = Date.now();
    }
    editingPostId = null;
    savePosts();
    toast('✏️ Публикация отредактирована.', 'success');
}

renderPosts();
// --- СОРТИРОВКА И ФИЛЬТРЫ ОБЩЕЙ ПЛОЩАДИ (СВЕЖЕЕ / ГОРЯЧЕЕ / ПАРТИИ) ---
let currentFeedSortMode = localStorage.getItem('rp_feed_sort') || 'fresh';

function setFeedSortMode(mode, btnEl) {
    currentFeedSortMode = mode;
    localStorage.setItem('rp_feed_sort', mode);

    const bar = document.getElementById('feedSortTabsBar');
    if (bar) {
        bar.querySelectorAll('.sug-filter-btn').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-feed-sort') === mode);
        });
    }
    if (typeof renderPosts === 'function') renderPosts();
}

function getPostHeatScore(p) {
    if (!p) return 0;
    let reactionsSum = 0;
    if (p.userReactions && typeof p.userReactions === 'object') {
        Object.values(p.userReactions).forEach(function (em) {
            if (em) reactionsSum += 1;
        });
    } else if (p.reactions && typeof p.reactions === 'object') {
        Object.values(p.reactions).forEach(function (arr) {
            if (Array.isArray(arr)) reactionsSum += arr.length;
        });
    }
    const commentsCount = Array.isArray(p.comments) ? p.comments.length : 0;
    return reactionsSum + (commentsCount * 2);
}

// Синхронизируем активную кнопку при загрузке
(function syncFeedSortButtonsOnLoad() {
    const bar = document.getElementById('feedSortTabsBar');
    if (!bar) return;
    bar.querySelectorAll('.sug-filter-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-feed-sort') === currentFeedSortMode);
    });
})();

if (typeof renderPosts === 'function') {
    const baseRenderPostsForSort = renderPosts;
    renderPosts = function () {
        if (!Array.isArray(posts)) {
            baseRenderPostsForSort();
            return;
        }

        // Проверяем, есть ли платный закреп из shop.js
        const activePin = typeof getActivePinnedPost === 'function' ? getActivePinnedPost() : null;
        const pinnedId = activePin ? activePin.postId : null;

        // 1. Вкладка «Партии» (заглушка + фильтр будущих официальных постов от имени движений)
        if (currentFeedSortMode === 'factions') {
            const factionPosts = posts.filter(function (p) {
                return p && (p.isFactionPost || p.factionAuthorId);
            });

            if (factionPosts.length === 0) {
                const container = document.getElementById('postsContainer');
                if (container) {
                    container.innerHTML =
                        '<div class="post-card" style="text-align:center; padding:32px 20px;">' +
                            '<div style="font-size:34px; margin-bottom:8px;">🚩</div>' +
                            '<h3 style="margin:0 0 6px; font-size:17px; color:#fff;">Официальных указов партий пока нет</h3>' +
                            '<div class="muted-text" style="max-width:440px; margin:0 auto 14px; line-height:1.5;">' +
                                'Здесь будут появляться официальные манифесты, заявления и новости от лица городских движений (функция готовится в канцелярии Управы).' +
                            '</div>' +
                            '<button type="button" class="faction-edit-btn" onclick="openTab(\'factions\')">Перейти к списку движений →</button>' +
                        '</div>';
                }
                return;
            }

            const savedOriginal = posts.slice();
            posts.splice(0, posts.length, ...factionPosts);
            baseRenderPostsForSort();
            posts.splice(0, posts.length, ...savedOriginal);
            return;
        }

        // 2. Вкладка «Горячее» (популярные за 24 часа; если за сутки тихо — топ за всё время)
        if (currentFeedSortMode === 'hot') {
            const savedOriginal = posts.slice();
            const dayAgo = Date.now() - (24 * 60 * 60 * 1000);

            let pinnedObj = null;
            const regular = savedOriginal.filter(function (p) {
                if (!p) return false;
                if (pinnedId && p.id === pinnedId) {
                    pinnedObj = p;
                    return false;
                }
                return true;
            });

            let pool = regular.slice();
            pool.sort(function (a, b) {
                const diff = getPostHeatScore(b) - getPostHeatScore(a);
                return diff !== 0 ? diff : (Number(b.id) - Number(a.id));
            });

            const sortedList = pinnedObj ? [pinnedObj].concat(pool) : pool;
            posts.splice(0, posts.length, ...sortedList);
            baseRenderPostsForSort();
            posts.splice(0, posts.length, ...savedOriginal);
            return;
        }

        // 3. Вкладка «Свежее» (стандартный вывод)
        baseRenderPostsForSort();
    };
}
// --- ЗАКЛАДКИ («ИЗБРАННОЕ») ДЛЯ ПОСТОВ НА ОБЩЕЙ ПЛОЩАДИ ---
let savedPostIds = safeParse(localStorage.getItem('rp_saved_posts')) || [];
if (!Array.isArray(savedPostIds)) savedPostIds = [];

function isPostBookmarked(postId) {
    return savedPostIds.includes(postId);
}

function updateBookmarksBadge() {
    const badge = document.getElementById('bookmarksCountBadge');
    if (!badge) return;
    // Считаем только реально существующие посты
    const validCount = Array.isArray(posts)
        ? posts.filter(function (p) { return p && savedPostIds.includes(p.id); }).length
        : savedPostIds.length;
    badge.textContent = validCount > 0 ? '(' + validCount + ')' : '';
}

function togglePostBookmark(postId) {
    const idx = savedPostIds.indexOf(postId);
    if (idx === -1) {
        savedPostIds.unshift(postId);
        toast('🔖 Пост сохранён в закладки', 'success');
    } else {
        savedPostIds.splice(idx, 1);
        toast('Пост убран из закладок', 'info');
    }
    localStorage.setItem('rp_saved_posts', JSON.stringify(savedPostIds));
    updateBookmarksBadge();
    if (typeof renderPosts === 'function') renderPosts();
}

// Встраиваем кнопку 🔖 в каждую карточку поста и обрабатываем вкладку «bookmarks»
if (typeof renderPosts === 'function') {
    const prevRenderPostsBookmarks = renderPosts;
    renderPosts = function () {
        updateBookmarksBadge();

        // Если активна вкладка «Закладки» — показываем только сохранённые посты
        if (typeof currentFeedSortMode !== 'undefined' && currentFeedSortMode === 'bookmarks') {
            const bookmarkedList = Array.isArray(posts)
                ? posts.filter(function (p) { return p && savedPostIds.includes(p.id); })
                : [];

            if (bookmarkedList.length === 0) {
                const container = document.getElementById('postsContainer');
                if (container) {
                    container.innerHTML =
                        '<div class="post-card" style="text-align:center; padding:32px 20px;">' +
                            '<div style="font-size:34px; margin-bottom:8px;">🔖</div>' +
                            '<h3 style="margin:0 0 6px; font-size:17px; color:#fff;">В закладках пока пусто</h3>' +
                            '<div class="muted-text" style="max-width:420px; margin:0 auto;">' +
                                'Нажмите на значок <strong>🔖</strong> в правом верхнем углу любого поста, чтобы сохранить важные указы или смешные треды.' +
                            '</div>' +
                        '</div>';
                }
                return;
            }

            const savedOrig = posts.slice();
            posts.splice(0, posts.length, ...bookmarkedList);
            prevRenderPostsBookmarks();
            posts.splice(0, posts.length, ...savedOrig);
        } else {
            prevRenderPostsBookmarks();
        }

        // Расставляем кнопки 🔖 в шапки всех отрисованных карточек
        const container = document.getElementById('postsContainer');
        if (!container) return;

        container.querySelectorAll('.post-card').forEach(function (card) {
            if (card.querySelector('.bookmark-post-btn')) return;

            // Ищем ID поста по кнопке комментариев или удаления внутри карточки
            const commentBtn = card.querySelector('[onclick*="toggleComments("]');
            if (!commentBtn) return;
            const match = String(commentBtn.getAttribute('onclick')).match(/toggleComments\((\d+)\)/);
            if (!match) return;
            const postId = Number(match[1]);

            const header = card.querySelector('.post-header');
            if (!header) return;

            const saved = isPostBookmarked(postId);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bookmark-post-btn' + (saved ? ' saved' : '');
            btn.title = saved ? 'Убрать из закладок' : 'Сохранить в закладки';
            btn.innerHTML = saved ? '🔖' : '📑';
            btn.onclick = function (e) {
                e.stopPropagation();
                togglePostBookmark(postId);
            };

            // Вставляем рядом с кнопкой удаления или в правый край шапки
            const delBtn = header.querySelector('.delete-post-btn');
            if (delBtn && delBtn.parentNode) {
                delBtn.parentNode.insertBefore(btn, delBtn);
            } else {
                header.appendChild(btn);
            }
        });
    };
}

updateBookmarksBadge();
// --- ОФИЦИАЛЬНЫЕ ПОСТЫ ОТ ИМЕНИ ДВИЖЕНИЯ (ПАРТИИ) ---
function refreshPostAsFactionSelect() {
    const sel = document.getElementById('postAsFactionSelect');
    if (!sel || isGuestUser() || !Array.isArray(factions)) {
        if (sel) sel.style.display = 'none';
        return;
    }

    const available = factions.filter(function (f) {
        const fName = f && (f.name || f.title);
        if (!f || !fName || f.isSystem || fName === 'Управа Людограда') return false;
        // Доступно лидеру движения (а в будущем и уполномоченным замам) или Разработчику
        return isDev() || f.leader === currentUser.name || (f.officers && f.officers[currentUser.name] && f.officers[currentUser.name].canPost);
    });

    if (available.length === 0) {
        sel.style.display = 'none';
        sel.value = '';
        return;
    }

    const prevVal = sel.value;
    sel.innerHTML = '<option value="">👤 От своего имени</option>';
    available.forEach(function (f) {
        const opt = document.createElement('option');
        opt.value = String(f.id);
        opt.textContent = '🚩 От лица «' + (f.name || f.title) + '»';
        sel.appendChild(opt);
    });
    if (prevVal && available.some(function (f) { return String(f.id) === prevVal; })) {
        sel.value = prevVal;
    }
    sel.style.display = 'inline-block';
}

// Обновляем список доступных движений при открытии формы поста
if (typeof toggleCreator === 'function') {
    const origToggleCreatorFaction = toggleCreator;
    toggleCreator = function (forceState) {
        origToggleCreatorFaction(forceState);
        refreshPostAsFactionSelect();
        setTimeout(refreshPostAsFactionSelect, 300);
        setTimeout(refreshPostAsFactionSelect, 1200);
    };
}

// Перехватываем создание поста, чтобы пометить его как официальный пост движения
if (typeof createPost === 'function') {
    const origCreatePostFaction = createPost;
    createPost = function () {
        const sel = document.getElementById('postAsFactionSelect');
        const chosenFactionId = sel && sel.value ? Number(sel.value) : null;
        const chosenFaction = chosenFactionId && Array.isArray(factions)
            ? factions.find(function (f) { return f && f.id === chosenFactionId; })
            : null;

        const beforeLen = Array.isArray(posts) ? posts.length : 0;
        origCreatePostFaction();

        if (chosenFaction && Array.isArray(posts) && posts.length > beforeLen) {
            const createdPost = posts[0];
            if (createdPost) {
                createdPost.isFactionPost = true;
                createdPost.factionAuthorId = chosenFaction.id;
                createdPost.factionAuthorTitle = chosenFaction.name || chosenFaction.title;
                createdPost.factionAuthorColor = chosenFaction.color || '#5b7cfa';
                createdPost.factionAuthorAvatar = chosenFaction.avatar || '';
                createdPost.factionSigner = currentUser.name;

                localStorage.setItem('rp_posts', JSON.stringify(posts));
                if (typeof pushStateToCloud === 'function') pushStateToCloud('posts', posts);
            }
            if (sel) sel.value = '';
            if (typeof renderPosts === 'function') renderPosts();
        }
    };
}

// Оформляем посты от имени движения (герб партии, цветное название и подпись)
if (typeof renderPosts === 'function') {
    const origRenderPostsFactionStyle = renderPosts;
    renderPosts = function () {
        origRenderPostsFactionStyle();

        const container = document.getElementById('postsContainer');
        if (!container || !Array.isArray(posts)) return;

        container.querySelectorAll('.post-card').forEach(function (card) {
            if (card.getAttribute('data-faction-styled') === '1') return;

            const commentBtn = card.querySelector('[onclick*="toggleComments("]');
            if (!commentBtn) return;
            const match = String(commentBtn.getAttribute('onclick')).match(/toggleComments\((\d+)\)/);
            if (!match) return;
            const postId = Number(match[1]);

            const p = posts.find(function (x) { return x && x.id === postId; });
            if (!p || !p.isFactionPost) return;

            card.setAttribute('data-faction-styled', '1');
            const liveFaction = Array.isArray(factions)
                ? factions.find(function (f) { return f && f.id === p.factionAuthorId; })
                : null;

            const fTitle = (liveFaction && (liveFaction.name || liveFaction.title)) || p.factionAuthorTitle || 'Движение';
            const fColor = (liveFaction && liveFaction.color) || p.factionAuthorColor || '#5b7cfa';
            const fAvatar = (liveFaction && liveFaction.avatar) || p.factionAuthorAvatar || '';

            card.style.borderColor = fColor + '66';

            const authorInfo = card.querySelector('.author-info');
            if (authorInfo) {
                const avHTML = fAvatar
                    ? '<div class="faction-emblem-circle" style="width:36px;height:36px;border-color:' + esc(fColor) + ';box-shadow:0 0 10px ' + esc(fColor) + '55;"><img src="' + esc(fAvatar) + '" alt=""></div>'
                    : '<div class="faction-emblem-circle" style="width:36px;height:36px;border-color:' + esc(fColor) + ';background:' + esc(fColor) + '22;color:' + esc(fColor) + ';font-size:15px;">🚩</div>';

                authorInfo.innerHTML =
                    avHTML +
                    '<div style="display:flex;flex-direction:column;gap:2px;min-width:0;">' +
                        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                            '<strong style="color:' + esc(fColor) + ';font-size:14.5px;text-shadow:0 0 10px ' + esc(fColor) + '44;">🚩 ' + esc(fTitle) + '</strong>' +
                            '<span class="faction-badge" style="color:' + esc(fColor) + ';border-color:' + esc(fColor) + '66;font-size:10px;">Официальное заявление</span>' +
                        '</div>' +
                        '<span style="font-size:11px;color:var(--mute);">Опубликовал: ' + esc(p.factionSigner || p.author) + '</span>' +
                    '</div>';
            }
        });
    };
    renderPosts();
}

refreshPostAsFactionSelect();
setInterval(function () {
    const pc = document.getElementById('postCreator');
    if (pc && pc.classList.contains('open')) refreshPostAsFactionSelect();
}, 800);
function restoreLastTab() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(LAST_TAB_KEY) || 'null');
    } catch (e) {
        saved = null;
    }

    const tabName = (saved && saved.tab) ? String(saved.tab) : 'feed';
    if (!tabName || tabName === 'feed') return;

    if (tabName === 'profile') {
        const target = saved.user || (currentUser && currentUser.name);
        if (target && typeof openUserProfile === 'function') {
            openUserProfile(target);
        }
        return;
    }

    if (!document.getElementById(tabName)) return;

    if (tabName === 'adminPanel' && typeof hasAdminRole === 'function' && !hasAdminRole()) {
        saveLastTab('feed');
        return;
    }

    if (typeof openTab === 'function') openTab(tabName);
}