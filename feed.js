let openCommentBoxes = {};
let openPostReactionId = null;

const postReactionsList = ['❤️', '🔥', '😂', '👍', '👎', '💀'];

document.addEventListener('click', () => {
    if (openPostReactionId !== null) {
        openPostReactionId = null;
        renderPosts();
    }
});

function openTab(tabName, clickedButton) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(tabName).classList.add('active');
    if (clickedButton) clickedButton.classList.add('active');
}

function toggleCreator(show) {
    if (show && !canUserWrite()) return;
    const creator = document.getElementById('postCreator');
    const openBtn = document.getElementById('openCreatorBtn');
    if (show) {
        creator.classList.add('open');
        openBtn.style.display = 'none';
        document.getElementById('postTextInput').focus();
    } else {
        creator.classList.remove('open');
        openBtn.style.display = 'block';
    }
}

let posts = JSON.parse(localStorage.getItem('rp_posts')) || [];

function getUserFaction(username) {
    const savedFactions = JSON.parse(localStorage.getItem('rp_factions')) || [];
    return savedFactions.find(f => f.members && f.members.includes(username)) || null;
}
// --- МОДУЛЬ ОПРОСОВ В ПОСТАХ ---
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
        if (document.getElementById('pollQuestionInput')) document.getElementById('pollQuestionInput').value = '';
        if (document.getElementById('pollAnonymousCheckbox')) document.getElementById('pollAnonymousCheckbox').checked = false;
        if (list) list.innerHTML = '';
    }
}

function addPollOptionInput() {
    const list = document.getElementById('pollOptionsInputs');
    if (!list) return;
    const count = list.children.length;
    if (count >= 10) {
        alert('Максимум 10 вариантов ответа!');
        return;
    }

    const row = document.createElement('div');
    row.className = 'poll-option-input-row';
    row.innerHTML =
        '<input type="text" class="poll-opt-field" placeholder="Вариант ' + (count + 1) + '">' +
        (count >= 2 ? '<button type="button" class="close-creator-btn" onclick="this.parentElement.remove(); updatePollOptionPlaceholders();" title="Удалить">✕</button>' : '');
    list.appendChild(row);
    updatePollOptionPlaceholders();
}

function updatePollOptionPlaceholders() {
    const list = document.getElementById('pollOptionsInputs');
    const addBtn = document.getElementById('addPollOptionBtn');
    if (!list) return;
    const fields = list.querySelectorAll('.poll-opt-field');
    fields.forEach((inp, idx) => {
        inp.placeholder = 'Вариант ' + (idx + 1);
    });
    if (addBtn) addBtn.style.display = fields.length >= 10 ? 'none' : 'inline-block';
}

function collectPollDataFromBuilder() {
    if (!isPollBuilderActive) return null;
    const qInput = document.getElementById('pollQuestionInput');
    const anonCheck = document.getElementById('pollAnonymousCheckbox');
    const fields = document.querySelectorAll('#pollOptionsInputs .poll-opt-field');

    const options = [];
    fields.forEach((f, idx) => {
        const val = f.value.trim();
        if (val) {
            options.push({ id: idx + 1, text: val, voters: [] });
        }
    });

    if (options.length < 2) {
        alert('Для опроса нужно заполнить минимум 2 варианта ответа!');
        return 'INVALID';
    }

    return {
        question: qInput ? qInput.value.trim() : '',
        isAnonymous: anonCheck ? anonCheck.checked : false,
        options: options
    };
}

function voteInPostPoll(postId, optionIndex) {
    const post = posts.find(p => p.id === postId);
    if (!post || !post.poll || !Array.isArray(post.poll.options)) return;

    const userName = currentUser.name;
    let previousIndex = -1;

    post.poll.options.forEach((opt, idx) => {
        if (!Array.isArray(opt.voters)) opt.voters = [];
        if (opt.voters.includes(userName)) {
            previousIndex = idx;
            opt.voters = opt.voters.filter(v => v !== userName);
        }
    });

    if (previousIndex !== optionIndex && post.poll.options[optionIndex]) {
        post.poll.options[optionIndex].voters.push(userName);
    }

    localStorage.setItem('rp_posts', JSON.stringify(posts));
    renderPosts();
}

function openPollVotersModal(postId) {
    const post = posts.find(p => p.id === postId);
    if (!post || !post.poll || post.poll.isAnonymous) return;

    const modal = document.getElementById('pollVotersModal');
    const titleEl = document.getElementById('pollVotersModalTitle');
    const listEl = document.getElementById('pollVotersList');

    titleEl.textContent = '👥 ' + (post.poll.question || 'Результаты голосования');
    listEl.innerHTML = '';

    post.poll.options.forEach(opt => {
        const voters = Array.isArray(opt.voters) ? opt.voters : [];
        const section = document.createElement('div');
        section.style.marginBottom = '14px';

        let votersHTML = '';
        if (voters.length === 0) {
            votersHTML = '<div style="font-size: 12px; color: #666; padding: 4px 0;">Пока никто не выбрал этот вариант</div>';
        } else {
            votersHTML = voters.map(vName =>
                '<div class="member-list-item" style="padding: 6px 0;">' +
                    '<div class="comment-author-wrap">' + renderAvatarHTML(vName, true) + ' ' + renderNickHTML(vName) + '</div>' +
                '</div>'
            ).join('');
        }

        section.innerHTML =
            '<div style="font-size: 13px; font-weight: bold; color: #93c5fd; padding-bottom: 6px; border-bottom: 1px solid #2b2f3a; margin-bottom: 6px;">' +
                opt.text + ' (' + voters.length + ')' +
            '</div>' +
            votersHTML;
        listEl.appendChild(section);
    });

    modal.classList.add('open');
}

function closePollVotersModal() {
    document.getElementById('pollVotersModal').classList.remove('open');
}

function renderPostPollHTML(post) {
    if (!post.poll || !Array.isArray(post.poll.options)) return '';

    const userName = currentUser.name;
    let totalVotes = 0;
    let myOptionIndex = -1;

    post.poll.options.forEach((opt, idx) => {
        const voters = Array.isArray(opt.voters) ? opt.voters : [];
        totalVotes += voters.length;
        if (voters.includes(userName)) myOptionIndex = idx;
    });

    const showResults = myOptionIndex !== -1 || post.author === userName;

    const optionsHTML = post.poll.options.map((opt, idx) => {
        const count = Array.isArray(opt.voters) ? opt.voters.length : 0;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const isSelected = idx === myOptionIndex;

        if (!showResults) {
            return '<button type="button" class="poll-choice-btn" onclick="voteInPostPoll(' + post.id + ', ' + idx + ')">' +
                '<span>' + opt.text + '</span>' +
            '</button>';
        }

        return '<button type="button" class="poll-choice-btn voted' + (isSelected ? ' my-choice' : '') + '" onclick="voteInPostPoll(' + post.id + ', ' + idx + ')" title="Нажмите, чтобы проголосовать, переголосовать или снять голос">' +
            '<div class="poll-fill-bar" style="width: ' + pct + '%;"></div>' +
            '<div class="poll-choice-content">' +
                '<span>' + (isSelected ? '✓ ' : '') + opt.text + '</span>' +
                '<span class="poll-pct-label">' + pct + '% (' + count + ')</span>' +
            '</div>' +
        '</button>';
    }).join('');

    let footerRightHTML = '';
    if (post.poll.isAnonymous) {
        footerRightHTML = '<span style="color: #888;">🕵️ Анонимный опрос</span>';
    } else if (showResults && totalVotes > 0) {
        footerRightHTML = '<span style="color: #93c5fd; cursor: pointer; text-decoration: underline;" onclick="openPollVotersModal(' + post.id + ')">👥 Кто проголосовал</span>';
    } else {
        footerRightHTML = '<span style="color: #777;">Проголосуйте, чтобы увидеть итоги</span>';
    }

    return '<div class="post-poll-box">' +
        (post.poll.question ? '<div class="post-poll-question">📊 ' + post.poll.question + '</div>' : '') +
        '<div class="post-poll-options">' + optionsHTML + '</div>' +
        '<div class="post-poll-footer">' +
            '<span>Всего голосов: ' + totalVotes + '</span>' +
            footerRightHTML +
        '</div>' +
    '</div>';
}

function formatLocalPostTime(postObj) {
    const ts = postObj && (postObj.createdAt || (typeof postObj.id === 'number' && postObj.id > 1700000000000 ? postObj.id : null));
    if (ts) {
        const d = new Date(ts);
        return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
    }
    return (postObj && postObj.time) ? postObj.time : '';
}

function renderPosts() {
        const upravaWrap = document.getElementById('postAsUpravaWrapper');
    if (upravaWrap) upravaWrap.style.display = (currentUser.role === 'dev') ? 'inline-flex' : 'none';
    
    const banner = document.getElementById('welcomeBanner');
    if (banner) {
        banner.style.display = !(currentUser.hasPosted || posts.some(p => p.author === currentUser.name)) ? 'block' : 'none';

    }

    const container = document.getElementById('postsContainer');
    container.innerHTML = '';

    posts.forEach(post => {
        if (!post.comments) post.comments = [];
        if (!post.userReactions) {
            post.userReactions = {};
            if (post.liked) post.userReactions[currentUser.name] = '❤️';
        }

        const userFaction = getUserFaction(post.author);
        let factionHTML = '';
        if (userFaction) {
            factionHTML = '<span class="faction-badge" style="color: ' + userFaction.color + '; border: 1px solid ' + userFaction.color + '; background-color: ' + userFaction.color + '1a;">' + userFaction.name + '</span>';
        } else if (post.faction) {
            factionHTML = '<span class="faction-badge">' + post.faction + '</span>';
        }

        const isCommentsOpen = openCommentBoxes[post.id] ? 'open' : '';

        const counts = {};
        Object.values(post.userReactions).forEach(em => {
            if (em) counts[em] = (counts[em] || 0) + 1;
        });

        let pillsHTML = '';
        Object.keys(counts).forEach(emoji => {
            const isMine = post.userReactions[currentUser.name] === emoji;
            pillsHTML += '<button class="reaction-pill' + (isMine ? ' my-reaction' : '') + '" onclick="togglePostReaction(event, ' + post.id + ', \'' + emoji + '\')">' + emoji + ' ' + counts[emoji] + '</button>';
        });

        let pickerHTML = '';
        if (openPostReactionId === post.id) {
            pickerHTML = '<div class="post-reaction-picker" onclick="event.stopPropagation()">';
            postReactionsList.forEach(emoji => {
                pickerHTML += '<button class="emoji-choice-btn" onclick="togglePostReaction(event, ' + post.id + ', \'' + emoji + '\')">' + emoji + '</button>';
            });
            pickerHTML += '</div>';
        }
        let commentsListHTML = '';
        post.comments.forEach(c => {
            const canDeleteComment = c.author === currentUser.name || isStaff();
            const delCommentBtn = canDeleteComment
                ? '<button class="delete-comment-btn" onclick="deleteComment(' + post.id + ', ' + c.id + ')" title="Удалить комментарий">✕</button>'
                : '';

            commentsListHTML +=
                '<div class="comment-item">' +
                    '<div class="comment-header">' +
                        '<span class="comment-author comment-author-wrap">' + renderAvatarHTML(c.author, true) + renderNickHTML(c.author) + '</span>' +
                        '<div class="comment-meta">' +
                            '<span>' + c.time + '</span>' +
                            delCommentBtn +
                        '</div>' +
                    '</div>' +
                    '<div class="comment-text">' + c.text + '</div>' +
                '</div>';
        });

        const canDeletePost = post.author === currentUser.name || isStaff();
        const rightActionBtn = canDeletePost
            ? '<button class="action-btn delete-btn" onclick="deletePost(' + post.id + ')">Удалить</button>'
             : '<button class="action-btn report-post-btn" onclick="openReportModal(' + post.id + ')">Жалоба</button>';

        const postElement = document.createElement('div');
        postElement.className = 'post-card';
        postElement.innerHTML =
            '<div class="post-header">' +
                '<div class="author-info">' +
                    renderAvatarHTML(post.author, false) + '<span class="author-name">' + renderNickHTML(post.author) + '</span>' +
                    factionHTML +
                '</div>' +
            '<span class="post-time">' + formatLocalPostTime(post) + '</span>' +
            '</div>' +
            '<div class="post-text">' + post.text + '</div>' +
            renderPostPollHTML(post) +

            '<div class="post-footer">' +
                '<div class="footer-left">' +
                    '<div class="post-reaction-wrap">' +
                        pickerHTML +
                        '<button class="post-add-reaction-btn" onclick="togglePostPicker(event, ' + post.id + ')" title="Добавить реакцию">+</button>' +
                        pillsHTML +
                    '</div>' +
                    '<button class="comment-toggle-btn" onclick="toggleComments(' + post.id + ')">💬 Комментарии (' + post.comments.length + ')</button>' +
                '</div>' +
                rightActionBtn +
            '</div>' +
            '<div id="comments-' + post.id + '" class="comments-section ' + isCommentsOpen + '">' +
                commentsListHTML +
                '<div class="comment-form">' +
                    '<input type="text" id="commentInput-' + post.id + '" class="comment-input" placeholder="Написать комментарий..." onkeydown="if(event.key===\'Enter\') addComment(' + post.id + ')">' +
                    '<button class="comment-send-btn" onclick="addComment(' + post.id + ')">Отправить</button>' +
                '</div>' +
            '</div>';
        container.appendChild(postElement);
    });
}

function togglePostPicker(event, postId) {
    event.stopPropagation();
    openPostReactionId = openPostReactionId === postId ? null : postId;
    renderPosts();
}

function togglePostReaction(event, postId, emoji) {
    event.stopPropagation();
    const post = posts.find(p => p.id === postId);
    if (post) {
        if (!post.userReactions) post.userReactions = {};
        if (post.userReactions[currentUser.name] === emoji) {
            delete post.userReactions[currentUser.name];
        } else {
            post.userReactions[currentUser.name] = emoji;
        }
        openPostReactionId = null;
        saveAndRender();
    }
}

function createPost() {
    if (!canUserWrite()) return;
    const textInput = document.getElementById('postTextInput');
    const text = textInput.value.trim();
        const pollData = collectPollDataFromBuilder();
        const upravaCheck = document.getElementById('postAsUpravaCheckbox');
        const isUpravaPost = (currentUser.role === 'dev') && upravaCheck && upravaCheck.checked;
        const postAuthorName = isUpravaPost ? 'Управа Людограда' : currentUser.name;

    if (pollData === 'INVALID') return;
    if (!text) {
        alert('Напиши хоть что-нибудь в тексте поста!');
        return;
    }
    const now = new Date();
    const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    posts.unshift({
        id: Date.now(),
        author: postAuthorName,
        isOfficial: isUpravaPost,
        faction: "",
        text: text,
        time: timeString,
        poll: pollData,
        userReactions: {},
        comments: []
    });
    currentUser.hasPosted = true;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    saveAndRender();
    textInput.value = '';
    togglePollBuilder(false);
    if (upravaCheck) upravaCheck.checked = false;
    toggleCreator(false);
}

function toggleComments(postId) {
    openCommentBoxes[postId] = !openCommentBoxes[postId];
    const section = document.getElementById('comments-' + postId);
    if (section) {
        section.classList.toggle('open');
        if (openCommentBoxes[postId]) {
            document.getElementById('commentInput-' + postId).focus();
        }
    }
}

function addComment(postId) {
    if (!canUserWrite()) return;
    const input = document.getElementById('commentInput-' + postId);
    const text = input.value.trim();
     const pollData = collectPollDataFromBuilder();
    const upravaCheck = document.getElementById('postAsUpravaCheckbox');
    const isUpravaPost = (currentUser.role === 'dev') && upravaCheck && upravaCheck.checked;
    const postAuthorName = isUpravaPost ? 'Управа Людограда' : currentUser.name;

    if (pollData === 'INVALID') return;
    if (!text && !pollData) return;


    const post = posts.find(p => p.id === postId);
    if (post) {
        if (!post.comments) post.comments = [];
        const now = new Date();
        const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

        post.comments.push({
            id: Date.now(),
            author: currentUser.name,
            text: text,
            time: timeString
        });

        openCommentBoxes[postId] = true;
        saveAndRender();
    }
}

function deleteComment(postId, commentId) {
    const post = posts.find(p => p.id === postId);
    if (post && post.comments) {
        const comment = post.comments.find(c => c.id === commentId);
        if (!comment || (comment.author !== currentUser.name && !isStaff())) return;
        post.comments = post.comments.filter(c => c.id !== commentId);
        saveAndRender();
    }
}

function deletePost(id) {
    const post = posts.find(p => p.id === id);
    if (!post || (post.author !== currentUser.name && !isStaff())) return;
    if (post.author !== currentUser.name && typeof addAdminLog === 'function') {
        addAdminLog('🗑️ Удаление поста с площади', '#f87171', 'Модератор <strong>' + currentUser.name + '</strong> удалил публикацию жителя <strong>' + post.author + '</strong>.', post.text);
    }
    posts = posts.filter(p => p.id !== id);
    saveAndRender();
    function saveAndRender() {
    localStorage.setItem('rp_posts', JSON.stringify(posts));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('posts', posts);
    renderPosts();
}

}

function saveAndRender() {
    localStorage.setItem('rp_posts', JSON.stringify(posts));
    renderPosts();
}

renderPosts();
