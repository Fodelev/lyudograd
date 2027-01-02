/* =========================================================
   ЛЮДОГРАД · УВЕДОМЛЕНИЯ
   ========================================================= */

let notifications = safeParse(localStorage.getItem('rp_notifications')) || [];
if (!Array.isArray(notifications)) notifications = [];

let isNotifMenuOpen = false;
let lastKnownPostsSnapshot = null;

function getMyNotifications() {
    if (!currentUser || !currentUser.name) return [];
    return notifications.filter(function (n) { return n && n.targetUser === currentUser.name; });
}

function saveNotifications() {
    localStorage.setItem('rp_notifications', JSON.stringify(notifications));
}

function toggleNotifMenu(event) {
    if (event) event.stopPropagation();

    const menu = document.getElementById('notifDropdownMenu');
    const profMenu = document.getElementById('topProfileDropdown');
    if (profMenu) profMenu.classList.remove('open');
    const godMenu = document.getElementById('godActionsDropdown');
    if (godMenu) godMenu.classList.remove('open');
    if (!menu) return;

    isNotifMenuOpen = !isNotifMenuOpen;
    menu.classList.toggle('open', isNotifMenuOpen);

    if (isNotifMenuOpen) {
        let changed = false;
        notifications.forEach(function (n) {
            if (n && n.targetUser === currentUser.name && !n.read) {
                n.read = true;
                changed = true;
            }
        });
        if (changed) saveNotifications();
        renderNotifications();
    }
}

document.addEventListener('click', function () {
    if (isNotifMenuOpen) {
        isNotifMenuOpen = false;
        const menu = document.getElementById('notifDropdownMenu');
        if (menu) menu.classList.remove('open');
    }
});

function addNotification(targetUser, actorName, actionText, targetTab) {
    if (!targetUser || !actorName || targetUser === actorName) return;
    if (targetUser === 'Гость' || targetUser === 'Управа Людограда' || targetUser === 'Управа') return;

    notifications.unshift({
        id: Date.now() + Math.random(),
        targetUser: targetUser,
        actor: actorName,
        text: actionText,
        tab: targetTab || 'feed',
        time: nowTime(),
        read: false
    });

    if (notifications.length > 80) notifications.length = 80;
    saveNotifications();
    renderNotifications();
}

function removeSingleNotification(event, notifId) {
    if (event) event.stopPropagation();
    notifications = notifications.filter(function (n) { return n.id !== notifId; });
    saveNotifications();
    renderNotifications();
}

function clearAllMyNotifications(event) {
    if (event) event.stopPropagation();
    notifications = notifications.filter(function (n) { return n.targetUser !== currentUser.name; });
    saveNotifications();
    renderNotifications();
}

function openNotificationTarget(notifId, tabName) {
    isNotifMenuOpen = false;
    const menu = document.getElementById('notifDropdownMenu');
    if (menu) menu.classList.remove('open');

    const notif = notifications.find(function (n) { return n && n.id === notifId; });
    const tab = tabName || (notif && notif.tab) || 'feed';

    if (tab === 'profile') {
        if (notif && notif.actor && usersRegistry[notif.actor] && typeof openUserProfile === 'function') {
            openUserProfile(notif.actor);
        } else if (typeof openProfilePage === 'function') {
            openProfilePage();
        }
        return;
    }

    if (typeof openTab === 'function') {
        const known = ['feed', 'chats', 'factions', 'suggestions', 'economy', 'shop', 'court', 'adminPanel'];
        openTab(known.includes(tab) ? tab : 'feed');
    }
}

function renderNotifications() {
    const badge = document.getElementById('notifCountBadge');
    const listEl = document.getElementById('notifListContainer');
    if (!badge || !listEl) return;

    const myNotifs = getMyNotifications();
    const unread = myNotifs.filter(function (n) { return !n.read; }).length;

    if (unread > 0) {
        badge.style.display = 'flex';
        badge.textContent = unread > 9 ? '9+' : String(unread);
    } else {
        badge.style.display = 'none';
    }

    listEl.innerHTML = '';
    if (myNotifs.length === 0) {
        listEl.innerHTML = '<div class="notif-empty">Пока тихо — новых вестей нет</div>';
        return;
    }

    myNotifs.forEach(function (n) {
        const row = document.createElement('div');
        row.className = 'notif-item-row';
        row.onclick = function () { openNotificationTarget(n.id, n.tab); };
        row.innerHTML =
            renderAvatarHTML(n.actor, true) +
            '<div class="notif-item-body">' +
                '<div class="notif-item-text">' + renderNickHTML(n.actor) + ' ' + esc(n.text || '') + '</div>' +
                '<div class="notif-item-time">' + esc(n.time || '') + '</div>' +
            '</div>' +
            '<button type="button" class="notif-close-btn" onclick="removeSingleNotification(event, ' + n.id + ')" title="Скрыть">✕</button>';
        listEl.appendChild(row);
    });
}

// Сравнение постов при обновлении из облака — генерация уведомлений
function checkNewActivityForNotifications(newPosts) {
    if (!Array.isArray(newPosts) || typeof currentUser === 'undefined' || !currentUser) return;

    if (!lastKnownPostsSnapshot) {
        lastKnownPostsSnapshot = JSON.parse(JSON.stringify(newPosts));
        return;
    }

    const snapshot = lastKnownPostsSnapshot;
    newPosts.forEach(function (newPost) {
        if (!newPost) return;
        const oldPost = snapshot.find(function (p) { return p && p.id === newPost.id; });
        if (!oldPost) return;

        if (newPost.author === currentUser.name) {
            if (Array.isArray(newPost.comments)) {
                const oldCount = Array.isArray(oldPost.comments) ? oldPost.comments.length : 0;
                if (newPost.comments.length > oldCount) {
                    newPost.comments.slice(oldCount).forEach(function (c) {
                        if (c && c.author !== currentUser.name) {
                            addNotification(currentUser.name, c.author, 'прокомментировал(а) ваш пост', 'feed');
                        }
                    });
                }
            }
            if (newPost.userReactions && typeof newPost.userReactions === 'object') {
                const oldReacts = oldPost.userReactions || {};
                Object.keys(newPost.userReactions).forEach(function (reactor) {
                    const emoji = newPost.userReactions[reactor];
                    if (emoji && oldReacts[reactor] !== emoji && reactor !== currentUser.name) {
                        addNotification(currentUser.name, reactor, 'отреагировал(а) ' + emoji + ' на ваш пост', 'feed');
                    }
                });
            }
        }
    });

    lastKnownPostsSnapshot = JSON.parse(JSON.stringify(newPosts));
}

if (typeof posts !== 'undefined' && Array.isArray(posts)) {
    lastKnownPostsSnapshot = JSON.parse(JSON.stringify(posts));
}

renderNotifications();