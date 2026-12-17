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

function renderPosts() {
    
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
                '<span class="post-time">' + post.time + '</span>' +
            '</div>' +
            '<div class="post-text">' + post.text + '</div>' +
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
    if (!text) {
        alert('Напиши хоть что-нибудь в тексте поста!');
        return;
    }
    const now = new Date();
    const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    posts.unshift({
        id: Date.now(),
        author: currentUser.name,
        faction: "",
        text: text,
        time: timeString,
        userReactions: {},
        comments: []
    });
    currentUser.hasPosted = true;
    localStorage.setItem('rp_current_user', JSON.stringify(currentUser));
    saveAndRender();
    textInput.value = '';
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
    if (!text) return;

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
