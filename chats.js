let chats = JSON.parse(localStorage.getItem('rp_chats')) || [
    {
        id: 1,
        isSystem: true,
        isPrivate: false,
        author: "Управа",
        avatar: "",
        title: "Площадь Людограда",
        desc: "Общий городской чат для всех жителей",
        members: [],
        pendingRequests: [],
        pinnedMsg: null,
        messages: [
            { id: 101, author: "Управа", text: "Добро пожаловать в общий чат! Здесь обсуждают дела города.", time: "12:00", userReactions: {} }
        ]
    },
    {
        id: 2,
        isSystem: true,
        isPrivate: false,
        author: "Управа",
        avatar: "",
        title: "Таверна «Безумие»",
        desc: "Свободный отыгрыш и слухи",
        members: [],
        pendingRequests: [],
        pinnedMsg: null,
        messages: []
    }
];

let activeChatId = chats.length > 0 ? chats[0].id : null;
let openChatMenuId = null;
let openMsgMenuId = null;
let showReactionPicker = false;
let replyingToMsg = null;
let tempChatAvatarBase64 = "";

const availableReactions = ['❤️', '🔥', '😂', '👍', '👎', '💀'];

document.addEventListener('click', () => {
    if (openChatMenuId !== null || openMsgMenuId !== null) {
        openChatMenuId = null;
        openMsgMenuId = null;
        showReactionPicker = false;
        renderChats();
    }
});

function isChatMember(chat) {
    if (!chat) return false;
    if (currentUser.role === 'dev') return true;
    if (chat.isSystem || chat.id === 1 || chat.id === 2) return true;
    if (chat.author === currentUser.name) return true;
    return Array.isArray(chat.members) && chat.members.includes(currentUser.name);
}


function getChatAvatarHTML(chat) {
    if (chat.avatar) {
        return '<div class="chat-avatar-circle"><img src="' + chat.avatar + '" alt=""></div>';
    }
    const cleanLetter = chat.title.replace(/^[^a-zA-Zа-яА-Я0-9]+/, '').charAt(0) || chat.title.charAt(0);
    return '<div class="chat-avatar-circle">' + cleanLetter.toUpperCase() + '</div>';
}
function renderChats() {
    const listContainer = document.getElementById('chatList');
    const headerAvatar = document.getElementById('activeChatAvatar');
    const headerTitle = document.getElementById('activeChatTitle');
    const headerDesc = document.getElementById('activeChatDesc');
    const membersBtn = document.getElementById('chatMembersBtn');
    const reqBadge = document.getElementById('chatRequestsBadge');
    const pinnedBar = document.getElementById('pinnedMessageBar');
    const messagesBox = document.getElementById('chatMessages');
    const replyBar = document.getElementById('replyPreviewBar');
    const joinBar = document.getElementById('chatJoinBar');
    const inputBar = document.getElementById('chatInputBar');
    if (!listContainer) return;

    listContainer.innerHTML = '';
    chats.forEach((chat, index) => {
        if (!chat.members) chat.members = chat.author ? [chat.author] : [];
        if (!chat.pendingRequests) chat.pendingRequests = [];

        const isSystem = chat.isSystem || index < 2;
        const isAuthor = chat.author === currentUser.name;
        const canDelete = !isSystem && (isAuthor || currentUser.role === 'dev');
        const memberNow = isChatMember(chat);

        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');
        item.onclick = () => selectChat(chat.id);

        let dropdownOptions = '';
        if (!isSystem) {
            if (isAuthor) {
                dropdownOptions += '<button class="dropdown-normal-btn" onclick="openChatSettingsModal(' + chat.id + ')">⚙️ Настроить</button>';
            }
            if (memberNow && !isAuthor) {
                dropdownOptions += '<button class="dropdown-normal-btn" onclick="leaveChatRoom(' + chat.id + ')">🚪 Покинуть</button>';
            }
            if (canDelete) {
                dropdownOptions += '<button class="dropdown-delete-btn" onclick="deleteChat(' + chat.id + ')">🗑️ Удалить</button>';
            }
        }

        let menuHTML = '';
        if (dropdownOptions) {
            const isMenuOpen = openChatMenuId === chat.id;
            menuHTML =
                '<button class="chat-more-btn' + (isMenuOpen ? ' open' : '') + '" onclick="toggleChatMenu(event, ' + chat.id + ')" title="Действия">•••</button>' +
                (isMenuOpen ? '<div class="chat-dropdown" onclick="event.stopPropagation()">' + dropdownOptions + '</div>' : '');
        }

        const lockIcon = chat.isPrivate ? '🔒 ' : '';
        const subText = (chat.isPrivate && !memberNow)
            ? 'Приватная беседа'
            : (chat.messages.length > 0 ? chat.messages[chat.messages.length - 1].text : chat.desc);

        item.innerHTML =
            '<div class="chat-item-row">' +
                getChatAvatarHTML(chat) +
                '<div class="chat-item-info">' +
                    '<div class="chat-item-title">' + lockIcon + chat.title + '</div>' +
                    '<div class="chat-item-sub">' + subText + '</div>' +
                '</div>' +
            '</div>' +
            menuHTML;
        listContainer.appendChild(item);
    });

    const currentChat = chats.find(c => c.id === activeChatId);
    if (!currentChat) return;

    const isSystem = currentChat.isSystem || currentChat.id === 1 || currentChat.id === 2;
    const isAuthor = currentChat.author === currentUser.name;
    const memberNow = isChatMember(currentChat);

    if (headerAvatar) {
        headerAvatar.outerHTML = getChatAvatarHTML(currentChat).replace('class="chat-avatar-circle"', 'id="activeChatAvatar" class="chat-avatar-circle"');
    }
    headerTitle.textContent = (currentChat.isPrivate ? '🔒 ' : '') + currentChat.title;
    headerDesc.textContent = currentChat.desc + (!isSystem && currentChat.author ? ' • Создатель: ' + currentChat.author : '');

    if (membersBtn) {
        if (!isSystem) {
            membersBtn.style.display = 'flex';
            const pendingCount = (isAuthor && currentChat.pendingRequests) ? currentChat.pendingRequests.length : 0;
            if (reqBadge) {
                reqBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
                reqBadge.textContent = pendingCount;
            }
        } else {
            membersBtn.style.display = 'none';
        }
    }

    if (currentChat.isPrivate && !memberNow) {
        pinnedBar.style.display = 'none';
        replyBar.style.display = 'none';
        joinBar.style.display = 'none';
        inputBar.style.display = 'none';

        const alreadyRequested = currentChat.pendingRequests && currentChat.pendingRequests.includes(currentUser.name);
        messagesBox.innerHTML =
            '<div class="private-lock-screen">' +
                '<div style="font-size: 42px;">🔒</div>' +
                '<h3 style="margin: 0;">Это закрытая беседа</h3>' +
                '<p style="color: #888; max-width: 380px; margin: 0;">Просмотр сообщений и участие доступны только одобренным участникам.</p>' +
                (alreadyRequested
                    ? '<button class="faction-locked-btn" disabled style="margin-top: 10px;">⏳ Заявка отправлена создателю</button>'
                    : '<button class="publish-btn" style="align-self: center; margin-top: 10px;" onclick="requestJoinChat(' + currentChat.id + ')">📩 Запросить вступление</button>') +
            '</div>';
        return;
    }

    if (!currentChat.isPrivate && !memberNow) {
        inputBar.style.display = 'none';
        replyBar.style.display = 'none';
        joinBar.style.display = 'flex';
        joinBar.innerHTML = '<button class="publish-btn" onclick="joinPublicChat(' + currentChat.id + ')">➕ Присоединиться к беседе</button>';
    } else {
        joinBar.style.display = 'none';
        inputBar.style.display = 'flex';
    }
    if (currentChat.pinnedMsg) {
        pinnedBar.style.display = 'flex';
        pinnedBar.innerHTML =
            '<div class="pinned-info">' +
                '<div class="pinned-label">📌 Закрепленное сообщение (' + currentChat.pinnedMsg.author + ')</div>' +
                '<div class="pinned-text">' + currentChat.pinnedMsg.text + '</div>' +
            '</div>' +
            '<button class="unpin-btn" onclick="unpinMessage()" title="Открепить">✕</button>';
    } else {
        pinnedBar.style.display = 'none';
    }

    if (replyingToMsg && memberNow) {
        replyBar.style.display = 'flex';
        replyBar.innerHTML =
            '<span>↩ Ответ для <strong>' + replyingToMsg.author + '</strong>: ' + replyingToMsg.text.slice(0, 45) + '</span>' +
            '<button class="unpin-btn" onclick="cancelReply()" title="Отменить ответ">✕</button>';
    } else {
        replyBar.style.display = 'none';
    }

    messagesBox.innerHTML = '';
    if (currentChat.messages.length === 0) {
        messagesBox.innerHTML = '<div class="empty-chat-hint">В этой беседе пока тихо. Напиши первым!</div>';
    } else {
        currentChat.messages.forEach(msg => {
            if (!msg.userReactions) msg.userReactions = {};
            const isMine = msg.author === currentUser.name;
            const isPopupOpen = openMsgMenuId === msg.id;

            const quoteHTML = msg.replyTo
                ? '<div class="msg-reply-quote">' +
                      '<div class="msg-reply-author">' + msg.replyTo.author + '</div>' +
                      '<div class="msg-reply-text">' + msg.replyTo.text + '</div>' +
                  '</div>'
                : '';

            let reactionsHTML = '';
            const counts = {};
            Object.values(msg.userReactions).forEach(em => {
                if (em) counts[em] = (counts[em] || 0) + 1;
            });

            const reactionKeys = Object.keys(counts);
            if (reactionKeys.length > 0) {
                reactionsHTML = '<div class="msg-reactions" onclick="event.stopPropagation()">';
                reactionKeys.forEach(emoji => {
                    const isMyReaction = msg.userReactions[currentUser.name] === emoji;
                    reactionsHTML += '<button class="reaction-pill' + (isMyReaction ? ' my-reaction' : '') + '" onclick="toggleReaction(' + msg.id + ', \'' + emoji + '\')">' + emoji + ' ' + counts[emoji] + '</button>';
                });
                reactionsHTML += '</div>';
            }

            let popupHTML = '';
            if (isPopupOpen && memberNow) {
                let pickerHTML = '';
                if (showReactionPicker) {
                    pickerHTML = '<div class="reaction-picker">';
                    availableReactions.forEach(emoji => {
                        pickerHTML += '<button class="emoji-choice-btn" onclick="toggleReaction(' + msg.id + ', \'' + emoji + '\')">' + emoji + '</button>';
                    });
                    pickerHTML += '</div>';
                }

                popupHTML =
                    '<div class="msg-popup-menu" onclick="event.stopPropagation()">' +
                        pickerHTML +
                        '<button class="popup-icon-btn" onclick="openReactionBar(event)" title="Реакция">+</button>' +
                        '<button class="popup-icon-btn" onclick="startReply(' + msg.id + ')" title="Ответить">↩</button>' +
                        '<button class="popup-icon-btn" onclick="pinMessage(' + msg.id + ')" title="Закрепить">📌</button>' +
                        ((isMine || isStaff()) ? '<button class="popup-icon-btn del" onclick="deleteChatMessage(' + msg.id + ')" title="Удалить">🗑️</button>' : '') +
                    '</div>';
            }

            const msgEl = document.createElement('div');
            msgEl.className = 'chat-msg' + (isMine ? ' mine' : '') + (isPopupOpen ? ' menu-open' : '');
            msgEl.onclick = (e) => toggleMsgMenu(e, msg.id);
            msgEl.innerHTML =
                quoteHTML +
                '<div class="msg-top">' +
                    '<span class="msg-author msg-author-wrap">' + renderAvatarHTML(msg.author, true) + renderNickHTML(msg.author) + '</span>' +
                    '<span class="msg-time">' + msg.time + '</span>' +
                '</div>' +
                '<div class="msg-text">' + msg.text + '</div>' +
                reactionsHTML +
                popupHTML;
            messagesBox.appendChild(msgEl);
        });
    }
}

function selectChat(id) {
    activeChatId = id;
    openChatMenuId = null;
    openMsgMenuId = null;
    showReactionPicker = false;
    replyingToMsg = null;
    renderChats();
    const messagesBox = document.getElementById('chatMessages');
    if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
}

function toggleChatMenu(event, chatId) {
    event.stopPropagation();
    openMsgMenuId = null;
    openChatMenuId = openChatMenuId === chatId ? null : chatId;
    renderChats();
}

function toggleMsgMenu(event, msgId) {
    event.stopPropagation();
    openChatMenuId = null;
    if (openMsgMenuId === msgId) {
        openMsgMenuId = null;
        showReactionPicker = false;
    } else {
        openMsgMenuId = msgId;
        showReactionPicker = false;
    }
    renderChats();
}
function openChatSettingsModal(editChatId) {
    openChatMenuId = null;
    const modal = document.getElementById('chatSettingsModal');
    const titleHeader = document.getElementById('chatSettingsModalTitle');
    const idInput = document.getElementById('editChatIdInput');
    const nameInput = document.getElementById('chatTitleInput');
    const descInput = document.getElementById('chatDescInput');
    const privInput = document.getElementById('chatPrivateInput');
    const statusText = document.getElementById('chatAvatarStatusText');

    if (editChatId) {
        const chat = chats.find(c => c.id === editChatId);
        if (!chat || chat.author !== currentUser.name) return;
        titleHeader.textContent = '⚙️ Настройка беседы';
        idInput.value = chat.id;
        nameInput.value = chat.title;
        descInput.value = chat.desc;
        privInput.checked = Boolean(chat.isPrivate);
        tempChatAvatarBase64 = chat.avatar || '';
        statusText.textContent = chat.avatar ? 'Аватарка установлена' : 'Без картинки';
    } else {
        titleHeader.textContent = '💬 Новая беседа';
        idInput.value = '';
        nameInput.value = '';
        descInput.value = '';
        privInput.checked = false;
        tempChatAvatarBase64 = '';
        statusText.textContent = 'Без картинки';
    }

    modal.classList.add('open');
    nameInput.focus();
}

function closeChatSettingsModal() {
    document.getElementById('chatSettingsModal').classList.remove('open');
}

function handleChatAvatarUpload(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        tempChatAvatarBase64 = e.target.result;
        document.getElementById('chatAvatarStatusText').textContent = '✅ Картинка выбрана';
    };
    reader.readAsDataURL(file);
}

function saveChatSettings() {
    const editId = document.getElementById('editChatIdInput').value;
    const title = document.getElementById('chatTitleInput').value.trim();
    const desc = document.getElementById('chatDescInput').value.trim();
    const isPrivate = document.getElementById('chatPrivateInput').checked;

    if (!title) {
        alert('Введи название беседы!');
        return;
    }

    if (editId) {
        const chat = chats.find(c => c.id === Number(editId));
        if (chat && chat.author === currentUser.name) {
            chat.title = title;
            chat.desc = desc || 'Пользовательская беседа';
            chat.isPrivate = isPrivate;
            chat.avatar = tempChatAvatarBase64;
        }
    } else {
        const newChat = {
            id: Date.now(),
            isSystem: false,
            isPrivate: isPrivate,
            author: currentUser.name,
            avatar: tempChatAvatarBase64,
            title: title,
            desc: desc || 'Пользовательская беседа',
            members: [currentUser.name],
            pendingRequests: [],
            pinnedMsg: null,
            messages: []
        };
        chats.push(newChat);
        activeChatId = newChat.id;
    }

    closeChatSettingsModal();
    saveAndRenderChats();
}

function joinPublicChat(chatId) {
    const chat = chats.find(c => c.id === chatId);
    if (!chat || chat.isPrivate) return;
    if (!chat.members) chat.members = [];
    if (!chat.members.includes(currentUser.name)) {
        chat.members.push(currentUser.name);
        saveAndRenderChats();
    }
}

function requestJoinChat(chatId) {
    const chat = chats.find(c => c.id === chatId);
    if (!chat || !chat.isPrivate) return;
    if (!chat.pendingRequests) chat.pendingRequests = [];
    if (!chat.pendingRequests.includes(currentUser.name)) {
        chat.pendingRequests.push(currentUser.name);
        saveAndRenderChats();
    }
}

function leaveChatRoom(chatId) {
    const chat = chats.find(c => c.id === chatId);
    if (!chat || chat.author === currentUser.name) return;
    if (!confirm('Покинуть беседу «' + chat.title + '»?')) return;
    chat.members = (chat.members || []).filter(m => m !== currentUser.name);
    openChatMenuId = null;
    saveAndRenderChats();
}

function openChatMembersModal() {
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat) return;

    const modal = document.getElementById('chatMembersModal');
    const pendingSec = document.getElementById('chatPendingSection');
    const pendingList = document.getElementById('chatPendingList');
    const membersList = document.getElementById('chatMembersList');

    const isAuthor = chat.author === currentUser.name;

    if (isAuthor && chat.pendingRequests && chat.pendingRequests.length > 0) {
        pendingSec.style.display = 'block';
        pendingList.innerHTML = '';
        chat.pendingRequests.forEach(reqUser => {
            const safeUser = reqUser.replace(/'/g, "\\'");
            const row = document.createElement('div');
            row.className = 'member-list-item';
            row.innerHTML =
                '<div class="comment-author-wrap">' + renderAvatarHTML(reqUser, true) + ' ' + renderNickHTML(reqUser) + '</div>' +
                '<div style="display: flex; gap: 6px;">' +
                    '<button class="unban-btn" style="padding: 4px 10px; font-size: 12px;" onclick="handleChatRequest(\'' + safeUser + '\', true)">Принять</button>' +
                    '<button class="ban-btn" style="padding: 4px 10px; font-size: 12px;" onclick="handleChatRequest(\'' + safeUser + '\', false)">Отклонить</button>' +
                '</div>';
            pendingList.appendChild(row);
        });
    } else {
        pendingSec.style.display = 'none';
    }

    membersList.innerHTML = '';
    const allMembers = chat.members || [];
    allMembers.forEach(mName => {
        const safeUser = mName.replace(/'/g, "\\'");
        const isCreator = mName === chat.author;
        const kickBtn = (isAuthor && !isCreator)
            ? '<button class="delete-comment-btn" onclick="kickChatMember(\'' + safeUser + '\')" title="Исключить">✕</button>'
            : (isCreator ? '<span style="color: #8ea8ff; font-size: 11px;">Создатель</span>' : '');

        const row = document.createElement('div');
        row.className = 'member-list-item';
        row.innerHTML =
            '<div class="comment-author-wrap">' + renderAvatarHTML(mName, true) + ' ' + renderNickHTML(mName) + '</div>' +
            kickBtn;
        membersList.appendChild(row);
    });

    modal.classList.add('open');
}

function closeChatMembersModal() {
    document.getElementById('chatMembersModal').classList.remove('open');
}

function handleChatRequest(userName, accept) {
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat || chat.author !== currentUser.name) return;

    chat.pendingRequests = (chat.pendingRequests || []).filter(u => u !== userName);
    if (accept && !chat.members.includes(userName)) {
        chat.members.push(userName);
    }
    saveAndRenderChats();
    openChatMembersModal();
}

function kickChatMember(userName) {
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat || chat.author !== currentUser.name || userName === chat.author) return;
    chat.members = (chat.members || []).filter(u => u !== userName);
    saveAndRenderChats();
    openChatMembersModal();
}

function openReactionBar(event) {
    event.stopPropagation();
    showReactionPicker = !showReactionPicker;
    renderChats();
}

function toggleReaction(msgId, emoji) {
    const currentChat = chats.find(c => c.id === activeChatId);
    if (!currentChat) return;
    const msg = currentChat.messages.find(m => m.id === msgId);
    if (msg) {
        if (!msg.userReactions) msg.userReactions = {};
        if (msg.userReactions[currentUser.name] === emoji) {
            delete msg.userReactions[currentUser.name];
        } else {
            msg.userReactions[currentUser.name] = emoji;
        }
        openMsgMenuId = null;
        showReactionPicker = false;
        saveAndRenderChats();
    }
}

function startReply(msgId) {
    const currentChat = chats.find(c => c.id === activeChatId);
    if (!currentChat) return;
    const msg = currentChat.messages.find(m => m.id === msgId);
    if (msg) {
        replyingToMsg = { id: msg.id, author: msg.author, text: msg.text };
        openMsgMenuId = null;
        renderChats();
        document.getElementById('chatMessageInput').focus();
    }
}

function cancelReply() {
    replyingToMsg = null;
    renderChats();
}

function pinMessage(msgId) {
    const currentChat = chats.find(c => c.id === activeChatId);
    if (!currentChat) return;
    const msg = currentChat.messages.find(m => m.id === msgId);
    if (msg) {
        currentChat.pinnedMsg = { id: msg.id, author: msg.author, text: msg.text };
        openMsgMenuId = null;
        saveAndRenderChats();
    }
}

function unpinMessage() {
    const currentChat = chats.find(c => c.id === activeChatId);
    if (currentChat) {
        currentChat.pinnedMsg = null;
        saveAndRenderChats();
    }
}

function deleteChat(chatId) {
    const chat = chats.find(c => c.id === chatId);
    if (!chat) return;
    if (chat.author !== currentUser.name && currentUser.role !== 'dev') return;
    if (!confirm('Удалить беседу «' + chat.title + '»?')) return;

    chats = chats.filter(c => c.id !== chatId);
    openChatMenuId = null;
    if (activeChatId === chatId) {
        activeChatId = chats.length > 0 ? chats[0].id : null;
    }
    saveAndRenderChats();
}

function deleteChatMessage(msgId) {
    const currentChat = chats.find(c => c.id === activeChatId);
    if (currentChat) {
        currentChat.messages = currentChat.messages.filter(m => m.id !== msgId);
        if (currentChat.pinnedMsg && currentChat.pinnedMsg.id === msgId) {
            currentChat.pinnedMsg = null;
        }
        openMsgMenuId = null;
        saveAndRenderChats();
    }
}

function sendChatMessage() {
    const input = document.getElementById('chatMessageInput');
    const text = input.value.trim();
    if (!text || !activeChatId) return;

    const currentChat = chats.find(c => c.id === activeChatId);
    if (currentChat && isChatMember(currentChat)) {
        const now = new Date();
        const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
        currentChat.messages.push({
            id: Date.now(),
            author: currentUser.name,
            text: text,
            time: timeString,
            replyTo: replyingToMsg,
            userReactions: {}
        });
        input.value = '';
        replyingToMsg = null;
        saveAndRenderChats();
        const messagesBox = document.getElementById('chatMessages');
        if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
    }
}

function saveAndRenderChats() {
    localStorage.setItem('rp_chats', JSON.stringify(chats));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('chats', chats);
    renderChats();

}

renderChats();
// --- ЛИЧНЫЕ СООБЩЕНИЯ (ЛС) И ИХ УДАЛЕНИЕ ---
function openDirectMessageWith(targetName) {
    if (!targetName || targetName === currentUser.name) return;

    let dmChat = chats.find(c =>
        c.isDirect === true &&
        Array.isArray(c.members) &&
        c.members.includes(currentUser.name) &&
        c.members.includes(targetName)
    );

    if (!dmChat) {
        dmChat = {
            id: Date.now(),
            isSystem: false,
            isPrivate: true,
            isDirect: true,
            author: currentUser.name,
            avatar: '',
            title: currentUser.name + ' ↔ ' + targetName,
            desc: 'Личная переписка',
            members: [currentUser.name, targetName],
            pendingRequests: [],
            pinnedMsg: null,
            messages: []
        };
        chats.unshift(dmChat);
        localStorage.setItem('rp_chats', JSON.stringify(chats));
    }

    const chatTabBtn = document.querySelectorAll('.sidebar .tab-btn')[1];
    if (typeof openTab === 'function' && chatTabBtn) {
        openTab('chats', chatTabBtn);
    }
    if (typeof selectChat === 'function') {
        selectChat(dmChat.id);
    }
}

function getDirectChatPartnerName(chat) {
    if (!chat || !chat.isDirect || !Array.isArray(chat.members)) return null;
    const partner = chat.members.find(m => m !== currentUser.name);
    return partner || chat.members[0] || 'Собеседник';
}

function deleteDirectChat(chatId) {
    const target = chats.find(c => c.id === chatId);
    if (!target || !target.isDirect) return;

    const isParticipant = Array.isArray(target.members) && target.members.includes(currentUser.name);
    if (!isParticipant && currentUser.role !== 'dev') return;

    if (!confirm('Удалить эту личную переписку навсегда для обоих собеседников?')) return;

    const idx = chats.findIndex(c => c.id === chatId);
    if (idx !== -1) {
        chats.splice(idx, 1);
        localStorage.setItem('rp_chats', JSON.stringify(chats));
    }

    if (typeof activeChatId !== 'undefined' && activeChatId === chatId) {
        activeChatId = chats.length > 0 ? chats[0].id : null;
    }

    if (typeof renderChats === 'function') renderChats();
}

// Автоматически добавляем кнопку «🗑️ Удалить ЛС» в шапку открытого личного диалога
setInterval(() => {
    if (typeof activeChatId === 'undefined' || !activeChatId) return;
    const currentChat = chats.find(c => c.id === activeChatId);
    const headerRight = document.querySelector('.chat-window-header .chat-header-actions') || document.querySelector('.chat-window-header');
    if (!headerRight) return;

    const existingBtn = document.getElementById('deleteDmHeaderBtn');
    if (currentChat && currentChat.isDirect) {
        if (!existingBtn) {
            const btn = document.createElement('button');
            btn.id = 'deleteDmHeaderBtn';
            btn.type = 'button';
            btn.className = 'faction-leave-btn';
            btn.style.marginLeft = '8px';
            btn.textContent = '🗑️ Удалить ЛС';
            btn.onclick = () => deleteDirectChat(currentChat.id);
            headerRight.appendChild(btn);
        } else {
            existingBtn.onclick = () => deleteDirectChat(currentChat.id);
        }
    } else if (existingBtn) {
        existingBtn.remove();
    }
}, 400);
