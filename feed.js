/* =========================================================
   ЛЮДОГРАД · ЛЕНТА, ПОСТЫ, ОПРОСЫ
   ========================================================= */

let posts = safeParse(localStorage.getItem('rp_posts')) || [];
if (!Array.isArray(posts)) posts = [];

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

        const canDeletePost = post.author === currentUser.name || hasAdminRole();
        const rightActionBtn = canDeletePost
            ? '<button type="button" class="action-btn delete-btn" onclick="deletePost(' + post.id + ')">Удалить</button>'
            : '<button type="button" class="action-btn report-post-btn" onclick="openReportModal(' + post.id + ')">Жалоба</button>';

        const postElement = document.createElement('div');
        postElement.className = 'post-card';
        postElement.innerHTML =
            '<div class="post-header">' +
                '<div class="author-info">' +
                    renderAvatarHTML(post.author, false) +
                    '<span class="author-name">' + renderNickHTML(post.author) + '</span>' +
                    factionHTML +
                '</div>' +
                '<span class="post-time">' + esc(formatLocalPostTime(post)) + '</span>' +
            '</div>' +
            (post.text ? '<div class="post-text">' + esc(post.text) + '</div>' : '') +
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

renderPosts();
