let notifications = JSON.parse(localStorage.getItem('rp_notifications')) || [];
let isNotifMenuOpen = false;
let lastKnownPostsSnapshot = null;

function getMyNotifications() {
    return notifications.filter(n => n.targetUser === currentUser.name);
}

function toggleNotifMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('notifDropdownMenu');
    const profMenu = document.getElementById('topProfileDropdown');
    if (profMenu) profMenu.classList.remove('open');

    if (!menu) return;
    isNotifMenuOpen = !isNotifMenuOpen;
    menu.classList.toggle('open', isNotifMenuOpen);

    if (isNotifMenuOpen) {
        notifications.forEach(n => {
            if (n.targetUser === currentUser.name) n.read = true;
        });
        saveNotifications();
        renderNotifications();
    }
}

document.addEventListener('click', () => {
    if (isNotifMenuOpen) {
        isNotifMenuOpen = false;
        const menu = document.getElementById('notifDropdownMenu');
        if (menu) menu.classList.remove('open');
    }
});

function addNotification(targetUser, actorName, actionText, targetTab) {
    if (!targetUser || !actorName || targetUser === actorName) return;

    const now = new Date();
    const timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    notifications.unshift({
        id: Date.now() + Math.random(),
        targetUser: targetUser,
        actor: actorName,
        text: actionText,
        tab: targetTab || 'feed',
        time: timeStr,
        read: false
    });

    if (notifications.length > 60) {
        notifications = notifications.slice(0, 60);
    }
    saveNotifications();
    renderNotifications();
}
function removeSingleNotification(event, notifId) {
    event.stopPropagation();
    notifications = notifications.filter(n => n.id !== notifId);
    saveNotifications();
    renderNotifications();
}

function clearAllMyNotifications(event) {
    event.stopPropagation();
    notifications = notifications.filter(n => n.targetUser !== currentUser.name);
    saveNotifications();
    renderNotifications();
}

function openNotificationTarget(notifId, tabName) {
    isNotifMenuOpen = false;
    const menu = document.getElementById('notifDropdownMenu');
    if (menu) menu.classList.remove('open');

    if (tabName === 'chats') {
        const chatBtn = document.querySelectorAll('.sidebar .tab-btn')[1];
        if (chatBtn) openTab('chats', chatBtn);
    } else {
        const feedBtn = document.querySelectorAll('.sidebar .tab-btn')[0];
        if (feedBtn) openTab('feed', feedBtn);
    }
}

function renderNotifications() {
    const badge = document.getElementById('notifCountBadge');
    const listEl = document.getElementById('notifListContainer');
    if (!badge || !listEl) return;

    const myNotifs = getMyNotifications();
    const unreadCount = myNotifs.filter(n => !n.read).length;

    if (unreadCount > 0) {
        badge.style.display = 'flex';
        badge.textContent = unreadCount > 9 ? '9+' : unreadCount;
    } else {
        badge.style.display = 'none';
    }

    listEl.innerHTML = '';
    if (myNotifs.length === 0) {
        listEl.innerHTML = '<div style="padding: 24px; text-align: center; color: #777; font-size: 13px;">Пока тихо — новых вестей нет</div>';
        return;
    }

    myNotifs.forEach(n => {
        const row = document.createElement('div');
        row.className = 'notif-item-row';
        row.onclick = () => openNotificationTarget(n.id, n.tab);
        row.innerHTML =
            renderAvatarHTML(n.actor, true) +
            '<div class="notif-item-body">' +
                '<div class="notif-item-text">' + renderNickHTML(n.actor) + ' ' + n.text + '</div>' +
                '<div class="notif-item-time">' + n.time + '</div>' +
            '</div>' +
            '<button class="notif-close-btn" onclick="removeSingleNotification(event, ' + n.id + ')" title="Скрыть">✕</button>';
        listEl.appendChild(row);
    });
}

// Сравнение постов при обновлении из облака для генерации уведомлений
function checkNewActivityForNotifications(newPosts) {
    if (!Array.isArray(newPosts) || typeof currentUser === 'undefined') return;

    if (!lastKnownPostsSnapshot) {
        lastKnownPostsSnapshot = JSON.parse(JSON.stringify(newPosts));
        return;
    }

    newPosts.forEach(newPost => {
        const oldPost = lastKnownPostsSnapshot.find(p => p.id === newPost.id);
        if (!oldPost) return;

        // Проверяем новые комментарии на твоём посте
        if (newPost.author === currentUser.name && Array.isArray(newPost.comments)) {
            const oldCount = Array.isArray(oldPost.comments) ? oldPost.comments.length : 0;
            if (newPost.comments.length > oldCount) {
                const added = newPost.comments.slice(oldCount);
                added.forEach(c => {
                    addNotification(currentUser.name, c.author, 'прокомментировал(а) ваш пост', 'feed');
                });
            }
        }

        // Проверяем новые реакции на твоём посте
        if (newPost.author === currentUser.name && newPost.userReactions) {
            const oldReacts = oldPost.userReactions || {};
            Object.keys(newPost.userReactions).forEach(reactor => {
                const emoji = newPost.userReactions[reactor];
                if (emoji && oldReacts[reactor] !== emoji) {
                    addNotification(currentUser.name, reactor, 'отреагировал(а) ' + emoji + ' на ваш пост', 'feed');
                }
            });
        }
    });

    lastKnownPostsSnapshot = JSON.parse(JSON.stringify(newPosts));
}

function saveNotifications() {
    localStorage.setItem('rp_notifications', JSON.stringify(notifications));
}

renderNotifications();
