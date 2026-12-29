/* =========================================================
   ЛЮДОГРАД · БЕСЕДЫ, КАНАЛЫ И ЛИЧНЫЕ СООБЩЕНИЯ
   ========================================================= */

let chats = safeParse(localStorage.getItem('rp_chats')) || [];
if (!Array.isArray(chats)) chats = [];

const DEFAULT_CHATS = [
    {
        id: 1, isSystem: true, isPrivate: false, author: 'Управа', avatar: '',
        title: 'Площадь Людограда',
        desc: 'Общий городской чат для всех жителей',
        members: [], pendingRequests: [], pinnedMsg: null,
        messages: [
            { id: 101, author: 'Управа', text: 'Добро пожаловать в общий чат! Здесь обсуждают дела города.', time: '12:00', userReactions: {} }
        ]
    },
    {
        id: 2, isSystem: true, isPrivate: false, author: 'Управа', avatar: '',
        title: 'Таверна «Безумие»',
        desc: 'Свободный отыгрыш и слухи',
        members: [], pendingRequests: [], pinnedMsg: null, messages: []
    }
];

function ensureSystemChats() {
    let changed = false;
    DEFAULT_CHATS.slice().reverse().forEach(function (def) {
        const exists = chats.some(function (c) { return c && c.id === def.id; });
        if (!exists) {
            chats.unshift(JSON.parse(JSON.stringify(def)));
            changed = true;
        }
    });
    if (changed) localStorage.setItem('rp_chats', JSON.stringify(chats));
}
ensureSystemChats();

let activeChatId = chats.length > 0 ? chats[0].id : null;
let openChatMenuId = null;
let openMsgMenuId = null;
let showReactionPicker = false;
let replyingToMsg = null;
let tempChatAvatarBase64 = '';
let pendingChatAttachments = {};
let isUploadingChatFiles = {};

const availableReactions = ['❤️', '🔥', '😂', '👍', '👎', '💀'];

function chatMsgUniqueId() {
    return Date.now() + Math.floor(Math.random() * 1000);
}

function isSystemChat(chat) {
    return Boolean(chat && (chat.isSystem || chat.id === 1 || chat.id === 2));
}

function getDirectChatPartnerName(chat) {
    if (!chat || !chat.isDirect || !Array.isArray(chat.members)) return null;
    const partner = chat.members.find(function (m) { return m !== currentUser.name; });
    return partner || chat.members[0] || 'Собеседник';
}

function getChatDisplayTitle(chat) {
    if (chat && chat.isDirect) return getDirectChatPartnerName(chat) || chat.title || 'Личная переписка';
    return (chat && chat.title) || 'Беседа';
}

function isChatMember(chat) {
    if (!chat) return false;
    if (currentUser.role === 'dev') return true;
    if (isSystemChat(chat)) return true;
    if (chat.author === currentUser.name) return true;
    return Array.isArray(chat.members) && chat.members.includes(currentUser.name);
}

function getChatAvatarInnerHTML(chat) {
    if (!chat) return '💬';
    if (chat.avatar) return '<img src="' + esc(chat.avatar) + '" alt="">';
    const raw = getChatDisplayTitle(chat) || '';
    const clean = raw.replace(/^[^a-zA-Zа-яА-ЯёЁ0-9]+/, '');
    return esc((clean.charAt(0) || raw.charAt(0) || '?').toUpperCase());
}

function getChatAvatarHTML(chat) {
    return '<div class="chat-avatar-circle">' + getChatAvatarInnerHTML(chat) + '</div>';
}

function getChatLastMessageText(chat) {
    if (!chat || !Array.isArray(chat.messages) || chat.messages.length === 0) return '';
    const m = chat.messages[chat.messages.length - 1];
    if (!m) return '';
    const preview = m.text || (Array.isArray(m.attachments) && m.attachments.length > 0
        ? (m.attachments.length > 1 ? '📎 Вложений: ' + m.attachments.length : '📎 Вложение')
        : '');
    return (m.author ? m.author + ': ' : '') + preview;
}

document.addEventListener('click', function () {
    if (openChatMenuId !== null || openMsgMenuId !== null) {
        openChatMenuId = null;
        openMsgMenuId = null;
        showReactionPicker = false;
        renderChats();
    }
});

// ---------- ОТРИСОВКА ----------
function renderChats() {
    const listContainer = document.getElementById('chatList');
    if (!listContainer) return;

    listContainer.innerHTML = '';
    if (chats.length === 0) {
        listContainer.innerHTML = '<div class="chat-list-empty">Пока нет бесед. Создай первую кнопкой «+».</div>';
    }

    chats.forEach(function (chat) {
        if (!chat) return;
        if (!Array.isArray(chat.members)) chat.members = chat.author ? [chat.author] : [];
        if (!Array.isArray(chat.pendingRequests)) chat.pendingRequests = [];
        if (!Array.isArray(chat.messages)) chat.messages = [];

        const system = isSystemChat(chat);
        const isAuthor = chat.author === currentUser.name;
        const isDirect = Boolean(chat.isDirect);
        const canDelete = !system && (isAuthor || currentUser.role === 'dev');
        const memberNow = isChatMember(chat);

        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');
        item.onclick = function () { selectChat(chat.id); };

        let dropdownOptions = '';
        if (!system) {
            if (isAuthor && !isDirect) {
                dropdownOptions += '<button type="button" class="dropdown-normal-btn" onclick="openChatSettingsModal(' + chat.id + ')">⚙️ Настроить</button>';
            }
            if (!isDirect && memberNow && !isAuthor) {
                dropdownOptions += '<button type="button" class="dropdown-normal-btn" onclick="leaveChatRoom(' + chat.id + ')">🚪 Покинуть</button>';
            }
            if (canDelete) {
                dropdownOptions += '<button type="button" class="dropdown-delete-btn" onclick="deleteChat(' + chat.id + ')">' +
                    (isDirect ? '🗑️ Удалить переписку' : '🗑️ Удалить') + '</button>';
            }
        }

        let menuHTML = '';
        if (dropdownOptions) {
            menuHTML =
                '<button type="button" class="chat-more-btn' + (openChatMenuId === chat.id ? ' open' : '') +
                '" onclick="toggleChatMenu(event, ' + chat.id + ')" title="Действия">•••</button>' +
                (openChatMenuId === chat.id ? '<div class="chat-dropdown" onclick="event.stopPropagation()">' + dropdownOptions + '</div>' : '');
        }

        const lockIcon = (chat.isPrivate && !isDirect) ? '🔒 ' : '';
        const dmTag = isDirect ? '<span class="dm-badge-tag" style="margin-left:6px;vertical-align:middle;">ЛС</span>' : '';

        let subText;
        if (isDirect) {
            const lastDm = getChatLastMessageText(chat);
            subText = lastDm || 'Личная переписка';
        } else if (chat.isPrivate && !memberNow) {
            subText = 'Приватная беседа';
        } else if (isAuthor && chat.pendingRequests.length > 0) {
            subText = '📩 Заявок на вступление: ' + chat.pendingRequests.length;
        } else {
            const last = getChatLastMessageText(chat);
            subText = last || chat.desc || '';
        }

        item.innerHTML =
            '<div class="chat-item-row">' +
                getChatAvatarHTML(chat) +
                '<div class="chat-item-info">' +
                    '<div class="chat-item-title" style="display:block;">' + lockIcon + esc(getChatDisplayTitle(chat)) + dmTag + '</div>' +
                    '<div class="chat-item-sub">' + esc(subText) + '</div>' +
                '</div>' +
            '</div>' + menuHTML;
        listContainer.appendChild(item);
    });

    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    const headerAvatar = document.getElementById('activeChatAvatar');
    const headerTitle = document.getElementById('activeChatTitle');
    const headerDesc = document.getElementById('activeChatDesc');
    const membersBtn = document.getElementById('chatMembersBtn');
    const dmBtn = document.getElementById('deleteDmHeaderBtn');
    const reqBadge = document.getElementById('chatRequestsBadge');
    const pinnedBar = document.getElementById('pinnedMessageBar');
    const messagesBox = document.getElementById('chatMessages');
    const replyBar = document.getElementById('replyPreviewBar');
    const joinBar = document.getElementById('chatJoinBar');
    const inputBar = document.getElementById('chatInputBar');

    if (!currentChat) {
        if (headerAvatar) headerAvatar.innerHTML = '💬';
        if (headerTitle) headerTitle.textContent = 'Выберите беседу';
        if (headerDesc) headerDesc.textContent = '';
        if (membersBtn) membersBtn.style.display = 'none';
        if (dmBtn) dmBtn.style.display = 'none';
        if (pinnedBar) { pinnedBar.style.display = 'none'; pinnedBar.innerHTML = ''; }
        if (replyBar) { replyBar.style.display = 'none'; replyBar.innerHTML = ''; }
        if (joinBar) { joinBar.style.display = 'none'; joinBar.innerHTML = ''; }
        if (inputBar) inputBar.style.display = 'none';
        hideChatAttachPreviewBar();
        if (messagesBox) messagesBox.innerHTML = '<div class="empty-chat-hint">Выбери беседу слева или создай новую.</div>';
        return;
    }

    if (!Array.isArray(currentChat.members)) currentChat.members = currentChat.author ? [currentChat.author] : [];
    if (!Array.isArray(currentChat.pendingRequests)) currentChat.pendingRequests = [];
    if (!Array.isArray(currentChat.messages)) currentChat.messages = [];

    const system = isSystemChat(currentChat);
    const isAuthor = currentChat.author === currentUser.name;
    const isDirect = Boolean(currentChat.isDirect);
    const memberNow = isChatMember(currentChat);

    if (headerAvatar) headerAvatar.innerHTML = getChatAvatarInnerHTML(currentChat);
    if (headerTitle) {
        headerTitle.textContent = (currentChat.isPrivate && !isDirect ? '🔒 ' : '') + getChatDisplayTitle(currentChat);
    }
    if (headerDesc) {
        let desc = currentChat.desc || '';
        if (isDirect) desc = 'Личная переписка';
        else if (!system && currentChat.author) desc += ' • Создатель: ' + currentChat.author;
        headerDesc.textContent = desc;
    }

    if (membersBtn) {
        if (!system && !isDirect) {
            membersBtn.style.display = 'flex';
            const pendingCount = isAuthor ? currentChat.pendingRequests.length : 0;
            if (reqBadge) {
                reqBadge.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
                reqBadge.textContent = pendingCount;
            }
        } else {
            membersBtn.style.display = 'none';
            if (reqBadge) reqBadge.style.display = 'none';
        }
    }

    if (dmBtn) {
        const isParticipant = Array.isArray(currentChat.members) && currentChat.members.includes(currentUser.name);
        dmBtn.style.display = (isDirect && (isParticipant || currentUser.role === 'dev')) ? 'inline-flex' : 'none';
    }

    // Закрытая беседа без доступа
    if (currentChat.isPrivate && !memberNow) {
        if (pinnedBar) pinnedBar.style.display = 'none';
        if (replyBar) { replyBar.style.display = 'none'; replyBar.innerHTML = ''; }
        if (joinBar) joinBar.style.display = 'none';
        if (inputBar) inputBar.style.display = 'none';
        hideChatAttachPreviewBar();

        const alreadyRequested = currentChat.pendingRequests.includes(currentUser.name);
        if (messagesBox) {
            messagesBox.innerHTML =
                '<div class="private-lock-screen">' +
                    '<div style="font-size:42px;">🔒</div>' +
                    '<h3>Это закрытая беседа</h3>' +
                    '<p>Просмотр сообщений и участие доступны только одобренным участникам.</p>' +
                    (alreadyRequested
                        ? '<button type="button" class="faction-locked-btn" disabled style="margin-top:6px;">⏳ Заявка отправлена создателю</button>'
                        : (isGuestUser()
                            ? '<button type="button" class="publish-btn" style="margin-top:6px;" onclick="openAuthModal(\'register\')">🔐 Войдите, чтобы запросить вступление</button>'
                            : '<button type="button" class="publish-btn" style="margin-top:6px;" onclick="requestJoinChat(' + currentChat.id + ')">📩 Запросить вступление</button>')) +
                '</div>';
        }
        return;
    }

    // Публичная беседа без вступления
    if (!currentChat.isPrivate && !memberNow) {
        if (inputBar) inputBar.style.display = 'none';
        if (replyBar) { replyBar.style.display = 'none'; replyBar.innerHTML = ''; }
        hideChatAttachPreviewBar();
        if (joinBar) {
            joinBar.style.display = 'flex';
            joinBar.innerHTML = isGuestUser()
                ? '<button type="button" class="publish-btn" onclick="openAuthModal(\'register\')">🔐 Войдите, чтобы присоединиться к беседе</button>'
                : '<button type="button" class="publish-btn" onclick="joinPublicChat(' + currentChat.id + ')">➕ Присоединиться к беседе</button>';
        }
    } else if (isGuestUser()) {
        // Гость может ЧИТАТЬ системные беседы, но писать не может
        if (inputBar) inputBar.style.display = 'none';
        if (replyBar) { replyBar.style.display = 'none'; replyBar.innerHTML = ''; }
        hideChatAttachPreviewBar();
        if (joinBar) {
            joinBar.style.display = 'flex';
            joinBar.innerHTML = '<button type="button" class="publish-btn" onclick="openAuthModal(\'register\')">🔐 Войдите, чтобы писать в беседу</button>';
        }
    } else {
        if (joinBar) { joinBar.style.display = 'none'; joinBar.innerHTML = ''; }
        if (inputBar) inputBar.style.display = 'flex';
        renderChatAttachPreview();
    }

    // Закреп
    if (pinnedBar) {
        if (currentChat.pinnedMsg) {
            pinnedBar.style.display = 'flex';
            const canUnpin = !isGuestUser() && (memberNow || hasAdminRole());
            pinnedBar.innerHTML =
                '<div class="pinned-info">' +
                    '<div class="pinned-label">📌 Закреплённое сообщение (' + esc(currentChat.pinnedMsg.author || '') + ')</div>' +
                    '<div class="pinned-text">' + esc(currentChat.pinnedMsg.text || '') + '</div>' +
                '</div>' +
                (canUnpin ? '<button type="button" class="unpin-btn" onclick="unpinMessage()" title="Открепить">✕</button>' : '');
        } else {
            pinnedBar.style.display = 'none';
            pinnedBar.innerHTML = '';
        }
    }

    // Ответ
    if (replyBar) {
        if (replyingToMsg && memberNow) {
            replyBar.style.display = 'flex';
            replyBar.innerHTML =
                '<span>↩ Ответ для <strong>' + esc(replyingToMsg.author) + '</strong>: ' + esc(String(replyingToMsg.text || '').slice(0, 45)) + '</span>' +
                '<button type="button" class="unpin-btn" onclick="cancelReply()" title="Отменить ответ">✕</button>';
        } else {
            replyBar.style.display = 'none';
            replyBar.innerHTML = '';
        }
    }

    // Сообщения
    if (!messagesBox) return;
    messagesBox.innerHTML = '';
    if (currentChat.messages.length === 0) {
        messagesBox.innerHTML = '<div class="empty-chat-hint">В этой беседе пока тихо. Напиши первым!</div>';
    } else {
        currentChat.messages.forEach(function (msg) {
            if (!msg) return;
            if (!msg.userReactions || typeof msg.userReactions !== 'object') msg.userReactions = {};

            const isMine = msg.author === currentUser.name;
            const isPopupOpen = openMsgMenuId === msg.id;

            let quoteHTML = '';
            if (msg.replyTo) {
                quoteHTML =
                    '<div class="msg-reply-quote">' +
                        '<div class="msg-reply-author">' + esc(msg.replyTo.author || '') + '</div>' +
                        '<div class="msg-reply-text">' + esc(msg.replyTo.text || '') + '</div>' +
                    '</div>';
            }

            let reactionsHTML = '';
            const counts = {};
            Object.values(msg.userReactions).forEach(function (em) {
                if (em) counts[em] = (counts[em] || 0) + 1;
            });
            const reactionKeys = Object.keys(counts);
            if (reactionKeys.length > 0) {
                reactionsHTML = '<div class="msg-reactions" onclick="event.stopPropagation()">';
                reactionKeys.forEach(function (emoji) {
                    const isMyReaction = msg.userReactions[currentUser.name] === emoji;
                    reactionsHTML += '<button type="button" class="reaction-pill' + (isMyReaction ? ' my-reaction' : '') +
                        '" onclick="toggleReaction(' + msg.id + ', \'' + attrStr(emoji) + '\')">' + esc(emoji) + ' ' + counts[emoji] + '</button>';
                });
                reactionsHTML += '</div>';
            }

            let popupHTML = '';
            if (isPopupOpen && memberNow && !isGuestUser()) {
                let pickerHTML = '';
                if (showReactionPicker) {
                    pickerHTML = '<div class="reaction-picker">';
                    availableReactions.forEach(function (emoji) {
                        pickerHTML += '<button type="button" class="emoji-choice-btn" onclick="toggleReaction(' + msg.id + ', \'' + attrStr(emoji) + '\')">' + emoji + '</button>';
                    });
                    pickerHTML += '</div>';
                }
                const canDeleteMsg = isMine || hasAdminRole();
                popupHTML =
                    '<div class="msg-popup-menu" onclick="event.stopPropagation()">' +
                        pickerHTML +
                        '<button type="button" class="popup-icon-btn" onclick="openReactionBar(event)" title="Реакция">+</button>' +
                        '<button type="button" class="popup-icon-btn" onclick="startReply(' + msg.id + ')" title="Ответить">↩</button>' +
                        '<button type="button" class="popup-icon-btn" onclick="pinMessage(' + msg.id + ')" title="Закрепить">📌</button>' +
                        (canDeleteMsg ? '<button type="button" class="popup-icon-btn del" onclick="deleteChatMessage(' + msg.id + ')" title="Удалить">🗑️</button>' : '') +
                    '</div>';
            }

            const msgEl = document.createElement('div');
            msgEl.className = 'chat-msg' + (isMine ? ' mine' : '') + (isPopupOpen ? ' menu-open' : '');
            msgEl.onclick = function (e) { toggleMsgMenu(e, msg.id); };
            msgEl.innerHTML =
                quoteHTML +
                '<div class="msg-top">' +
                    '<span class="msg-author msg-author-wrap">' + renderAvatarHTML(msg.author, true) + renderNickHTML(msg.author) + '</span>' +
                    '<span class="msg-time">' + esc(msg.time || '') + '</span>' +
                '</div>' +
                renderAttachmentsHTML(msg.attachments) +
                (msg.text ? '<div class="msg-text">' + esc(msg.text) + '</div>' : '') +
                reactionsHTML +
                popupHTML;
            messagesBox.appendChild(msgEl);
        });
    }
}

// ---------- ВЫБОР И МЕНЮ ----------
function selectChat(id) {
    activeChatId = id;
    openChatMenuId = null;
    openMsgMenuId = null;
    showReactionPicker = false;
    replyingToMsg = null;
    renderChats();
    const box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
}

function toggleChatMenu(event, chatId) {
    if (event) event.stopPropagation();
    openMsgMenuId = null;
    showReactionPicker = false;
    openChatMenuId = (openChatMenuId === chatId) ? null : chatId;
    renderChats();
}

function toggleMsgMenu(event, msgId) {
    if (event) event.stopPropagation();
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

// ---------- НАСТРОЙКИ БЕСЕДЫ ----------
function openChatSettingsModal(editChatId) {
    openChatMenuId = null;

    const modal = document.getElementById('chatSettingsModal');
    const titleHeader = document.getElementById('chatSettingsModalTitle');
    const idInput = document.getElementById('editChatIdInput');
    const nameInput = document.getElementById('chatTitleInput');
    const descInput = document.getElementById('chatDescInput');
    const privInput = document.getElementById('chatPrivateInput');
    const statusText = document.getElementById('chatAvatarStatusText');
    if (!modal || !nameInput) return;

    if (editChatId) {
        const chat = chats.find(function (c) { return c.id === editChatId; });
        if (!chat || chat.isDirect || isSystemChat(chat)) return;
        if (chat.author !== currentUser.name && currentUser.role !== 'dev') return;
        titleHeader.textContent = '⚙️ Настройка беседы';
        idInput.value = chat.id;
        nameInput.value = chat.title || '';
        descInput.value = chat.desc || '';
        privInput.checked = Boolean(chat.isPrivate);
        tempChatAvatarBase64 = chat.avatar || '';
        statusText.textContent = chat.avatar ? 'Аватарка установлена' : 'Без картинки';
    } else {
        if (!canUserWrite()) return;
        titleHeader.textContent = '💬 Новая беседа';
        idInput.value = '';
        nameInput.value = '';
        descInput.value = '';
        privInput.checked = false;
        tempChatAvatarBase64 = '';
        statusText.textContent = 'Без картинки';
    }

    renderChats();
    modal.classList.add('open');
    nameInput.focus();
}

function closeChatSettingsModal() {
    const m = document.getElementById('chatSettingsModal');
    if (m) m.classList.remove('open');
}

function handleChatAvatarUpload(input) {
    const file = input && input.files ? input.files[0] : null;
    if (!file) return;
    const statusText = document.getElementById('chatAvatarStatusText');
    compressImageFile(file, 240, 240, 0.78).then(function (dataUrl) {
        tempChatAvatarBase64 = dataUrl;
        if (statusText) statusText.textContent = '✅ Картинка выбрана';
    }).catch(function (err) {
        toast('Не удалось загрузить картинку: ' + err.message, 'error');
    }).finally(function () {
        if (input) input.value = '';
    });
}

function saveChatSettings() {
    const editId = document.getElementById('editChatIdInput').value;
    const title = document.getElementById('chatTitleInput').value.trim();
    const desc = document.getElementById('chatDescInput').value.trim();
    const isPrivate = document.getElementById('chatPrivateInput').checked;

    if (!title) {
        toast('Введи название беседы!', 'error');
        return;
    }
    if (title.length > 60) {
        toast('Слишком длинное название (максимум 60 символов).', 'error');
        return;
    }

    if (editId) {
        const chat = chats.find(function (c) { return c.id === Number(editId); });
        if (chat && (chat.author === currentUser.name || currentUser.role === 'dev')) {
            chat.title = title;
            chat.desc = desc || 'Пользовательская беседа';
            chat.isPrivate = isPrivate;
            chat.avatar = tempChatAvatarBase64;
        }
    } else {
        if (!canUserWrite()) return;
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
        chats.unshift(newChat);
        activeChatId = newChat.id;
    }

    closeChatSettingsModal();
    saveAndRenderChats();
    const box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
}

// ---------- ВСТУПЛЕНИЕ / ВЫХОД ----------
function joinPublicChat(chatId) {
    const chat = chats.find(function (c) { return c.id === chatId; });
    if (!chat || chat.isPrivate) return;
    if (!canUserWrite()) return;
    if (!Array.isArray(chat.members)) chat.members = [];
    if (!chat.members.includes(currentUser.name)) {
        chat.members.push(currentUser.name);
        saveAndRenderChats();
    }
}

function requestJoinChat(chatId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы подавать заявки на вступление.')) return;
    const chat = chats.find(function (c) { return c.id === chatId; });
    if (!chat || !chat.isPrivate) return;
    if (!Array.isArray(chat.pendingRequests)) chat.pendingRequests = [];
    if (!chat.pendingRequests.includes(currentUser.name)) {
        chat.pendingRequests.push(currentUser.name);
        saveAndRenderChats();
        if (chat.author && chat.author !== currentUser.name && typeof addNotification === 'function') {
            addNotification(chat.author, currentUser.name, 'просит вступить в беседу «' + chat.title + '»', 'chats');
        }
    }
}

function leaveChatRoom(chatId) {
    const chat = chats.find(function (c) { return c.id === chatId; });
    if (!chat || chat.isDirect || chat.author === currentUser.name || isSystemChat(chat)) return;
    if (!confirm('Покинуть беседу «' + chat.title + '»?')) return;
    chat.members = (chat.members || []).filter(function (m) { return m !== currentUser.name; });
    if (Array.isArray(chat.pendingRequests)) {
        chat.pendingRequests = chat.pendingRequests.filter(function (m) { return m !== currentUser.name; });
    }
    openChatMenuId = null;
    saveAndRenderChats();
}

// ---------- УЧАСТНИКИ БЕСЕДЫ ----------
function openChatMembersModal() {
    const chat = chats.find(function (c) { return c.id === activeChatId; });
    if (!chat || chat.isDirect || isSystemChat(chat)) return;

    const isAuthor = chat.author === currentUser.name;
    const memberNow = isChatMember(chat);
    if (!isAuthor && !memberNow && currentUser.role !== 'dev' && !isGuestUser()) return;

    const modal = document.getElementById('chatMembersModal');
    const pendingSec = document.getElementById('chatPendingSection');
    const pendingList = document.getElementById('chatPendingList');
    const membersList = document.getElementById('chatMembersList');
    if (!modal) return;

    if (!Array.isArray(chat.pendingRequests)) chat.pendingRequests = [];

    if (isAuthor && chat.pendingRequests.length > 0) {
        pendingSec.style.display = 'block';
        pendingList.innerHTML = '';
        chat.pendingRequests.forEach(function (reqUser) {
            const row = document.createElement('div');
            row.className = 'member-list-item';
            row.innerHTML =
                '<div class="comment-author-wrap">' + renderAvatarHTML(reqUser, true) + ' ' + renderNickHTML(reqUser) + '</div>' +
                '<div style="display:flex;gap:6px;">' +
                    '<button type="button" class="unban-btn" style="padding:4px 10px;font-size:12px;" onclick="handleChatRequest(\'' + attrStr(reqUser) + '\', true)">Принять</button>' +
                    '<button type="button" class="ban-btn" style="padding:4px 10px;font-size:12px;" onclick="handleChatRequest(\'' + attrStr(reqUser) + '\', false)">Отклонить</button>' +
                '</div>';
            pendingList.appendChild(row);
        });
    } else {
        pendingSec.style.display = 'none';
        pendingList.innerHTML = '';
    }

    membersList.innerHTML = '';
    const allMembers = Array.isArray(chat.members) ? chat.members.slice() : [];
    if (allMembers.length === 0) {
        membersList.innerHTML = '<div class="muted-text" style="padding:8px 0;">В беседе пока никого нет.</div>';
    }
    allMembers.forEach(function (mName) {
        const isCreator = mName === chat.author;
        const kickBtn = (isAuthor && !isCreator)
            ? '<button type="button" class="delete-comment-btn" onclick="kickChatMember(\'' + attrStr(mName) + '\')" title="Исключить">✕</button>'
            : (isCreator ? '<span style="color:#8ea8ff;font-size:11px;font-weight:700;">Создатель</span>' : '');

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
    const m = document.getElementById('chatMembersModal');
    if (m) m.classList.remove('open');
}

function handleChatRequest(userName, accept) {
    const chat = chats.find(function (c) { return c.id === activeChatId; });
    if (!chat || chat.author !== currentUser.name) return;

    chat.pendingRequests = (chat.pendingRequests || []).filter(function (u) { return u !== userName; });
    if (accept) {
        if (!Array.isArray(chat.members)) chat.members = [];
        if (!chat.members.includes(userName)) chat.members.push(userName);
        if (typeof addNotification === 'function') {
            addNotification(userName, currentUser.name, 'принял(а) вашу заявку в беседу «' + chat.title + '»', 'chats');
        }
    }
    saveAndRenderChats();
    openChatMembersModal();
}

function kickChatMember(userName) {
    const chat = chats.find(function (c) { return c.id === activeChatId; });
    if (!chat || chat.author !== currentUser.name || userName === chat.author) return;
    chat.members = (chat.members || []).filter(function (u) { return u !== userName; });
    if (typeof addNotification === 'function') {
        addNotification(userName, currentUser.name, 'исключил(а) вас из беседы «' + chat.title + '»', 'chats');
    }
    saveAndRenderChats();
    openChatMembersModal();
}

// ---------- РЕАКЦИИ, ОТВЕТЫ, ЗАКРЕП ----------
function openReactionBar(event) {
    if (event) event.stopPropagation();
    showReactionPicker = !showReactionPicker;
    renderChats();
}

function toggleReaction(msgId, emoji) {
    if (!requireAuthForAction('🔐 Войдите, чтобы ставить реакции в беседах.')) return;
    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat || !Array.isArray(currentChat.messages)) return;
    if (!isChatMember(currentChat)) return;

    const msg = currentChat.messages.find(function (m) { return m.id === msgId; });
    if (!msg) return;
    if (!msg.userReactions || typeof msg.userReactions !== 'object') msg.userReactions = {};

    if (msg.userReactions[currentUser.name] === emoji) {
        delete msg.userReactions[currentUser.name];
    } else {
        msg.userReactions[currentUser.name] = emoji;
    }
    openMsgMenuId = null;
    showReactionPicker = false;
    saveAndRenderChats();
}

function startReply(msgId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы отвечать на сообщения.')) return;
    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat || !Array.isArray(currentChat.messages)) return;
    const msg = currentChat.messages.find(function (m) { return m.id === msgId; });
    if (!msg) return;

    replyingToMsg = { id: msg.id, author: msg.author, text: msg.text || '📎 Вложение' };
    openMsgMenuId = null;
    showReactionPicker = false;
    renderChats();
    const input = document.getElementById('chatMessageInput');
    if (input) input.focus();
}

function cancelReply() {
    replyingToMsg = null;
    renderChats();
}

function pinMessage(msgId) {
    if (!requireAuthForAction('🔐 Войдите, чтобы закреплять сообщения.')) return;
    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat || !isChatMember(currentChat)) return;
    const msg = (currentChat.messages || []).find(function (m) { return m.id === msgId; });
    if (!msg) return;

    currentChat.pinnedMsg = { id: msg.id, author: msg.author, text: msg.text || '📎 Вложение' };
    openMsgMenuId = null;
    showReactionPicker = false;
    saveAndRenderChats();
}

function unpinMessage() {
    if (!requireAuthForAction('🔐 Войдите, чтобы управлять закреплёнными сообщениями.')) return;
    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat) return;
    if (!isChatMember(currentChat) && !hasAdminRole()) return;
    currentChat.pinnedMsg = null;
    saveAndRenderChats();
}

// ---------- УДАЛЕНИЕ ----------
function deleteChat(chatId) {
    const chat = chats.find(function (c) { return c.id === chatId; });
    if (!chat) return;

    if (chat.isDirect) {
        deleteDirectChat(chatId);
        return;
    }
    if (isSystemChat(chat)) return;
    if (chat.author !== currentUser.name && currentUser.role !== 'dev') return;
    if (!confirm('Удалить беседу «' + chat.title + '»?')) return;
    (chat.messages || []).forEach(function (m) {
        if (m && typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(m.attachments);
    });
    chats = chats.filter(function (c) { return c.id !== chatId; });
    openChatMenuId = null;
    if (activeChatId === chatId) activeChatId = chats.length > 0 ? chats[0].id : null;
    replyingToMsg = null;
    saveAndRenderChats();
}

function deleteActiveDirectChat() {
    const chat = chats.find(function (c) { return c.id === activeChatId; });
    if (!chat || !chat.isDirect) return;
    deleteDirectChat(chat.id);
}

function deleteDirectChat(chatId) {
    const target = chats.find(function (c) { return c.id === chatId; });
    if (!target || !target.isDirect) return;

    const isParticipant = Array.isArray(target.members) && target.members.includes(currentUser.name);
    if (!isParticipant && currentUser.role !== 'dev') return;
    if (!confirm('Удалить эту личную переписку навсегда для обоих собеседников?')) return;
    (target.messages || []).forEach(function (m) {
        if (m && typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(m.attachments);
    });
    const other = Array.isArray(target.members)
        ? target.members.find(function (m) { return m !== currentUser.name; })
        : null;

    chats = chats.filter(function (c) { return c.id !== chatId; });
    openChatMenuId = null;
    openMsgMenuId = null;
    if (activeChatId === chatId) activeChatId = chats.length > 0 ? chats[0].id : null;
    replyingToMsg = null;

    if (other && typeof addNotification === 'function') {
        addNotification(other, currentUser.name, 'удалил(а) вашу личную переписку', 'chats');
    }
    saveAndRenderChats();
}

function deleteChatMessage(msgId) {
    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat || !Array.isArray(currentChat.messages)) return;

    const msg = currentChat.messages.find(function (m) { return m.id === msgId; });
    if (!msg) return;
    if (msg.author !== currentUser.name && !hasAdminRole()) return;
    if (typeof deleteAttachmentsFromCloud === 'function') deleteAttachmentsFromCloud(msg.attachments);
    currentChat.messages = currentChat.messages.filter(function (m) { return m.id !== msgId; });
    if (currentChat.pinnedMsg && currentChat.pinnedMsg.id === msgId) currentChat.pinnedMsg = null;
    openMsgMenuId = null;
    showReactionPicker = false;
    saveAndRenderChats();
}

// ---------- ОТПРАВКА ----------
// ---------- ВЛОЖЕНИЯ В БЕСЕДАХ ----------
function getPendingChatAttachments(chatId) {
    if (!Array.isArray(pendingChatAttachments[chatId])) pendingChatAttachments[chatId] = [];
    return pendingChatAttachments[chatId];
}

function hideChatAttachPreviewBar() {
    const bar = document.getElementById('chatAttachPreviewBar');
    if (bar) {
        bar.style.display = 'none';
        bar.innerHTML = '';
    }
}

function renderChatAttachPreview() {
    const bar = document.getElementById('chatAttachPreviewBar');
    if (!bar) return;
    const chatId = activeChatId;
    const list = (chatId !== null && chatId !== undefined && Array.isArray(pendingChatAttachments[chatId]))
        ? pendingChatAttachments[chatId] : [];
    const uploading = Boolean(chatId !== null && chatId !== undefined && isUploadingChatFiles[chatId]);

    if (list.length === 0 && !uploading) {
        bar.style.display = 'none';
        bar.innerHTML = '';
        return;
    }
    bar.style.display = 'flex';
    let html = '';
    list.forEach(function (a, idx) {
        html += attachmentPreviewItemHTML(a, 'removeChatAttachment(' + idx + ')');
    });
    if (uploading) html += '<div class="attach-preview-item"><span>⏳ Загрузка файлов…</span></div>';
    bar.innerHTML = html;
}

function removeChatAttachment(idx) {
    const list = pendingChatAttachments[activeChatId];
    if (!Array.isArray(list)) return;
    list.splice(idx, 1);
    renderChatAttachPreview();
}

async function handleChatAttachmentsSelected(input) {
    const files = input && input.files ? Array.from(input.files) : [];
    if (input) input.value = '';
    if (files.length === 0) return;
    const chatId = activeChatId;
    if (chatId === null || chatId === undefined) return;
    if (!requireAuthForAction('🔐 Войдите, чтобы прикреплять файлы в беседах.')) return;

    getPendingChatAttachments(chatId);
    isUploadingChatFiles[chatId] = true;
    renderChatAttachPreview();
    await uploadAttachmentFiles(files, function (att) {
        getPendingChatAttachments(chatId).push(att);
        if (activeChatId === chatId) renderChatAttachPreview();
    });
    isUploadingChatFiles[chatId] = false;
    if (activeChatId === chatId) renderChatAttachPreview();
}
function handleChatInputKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendChatMessage();
    }
}

function autoResizeChatInput() {
    const input = document.getElementById('chatMessageInput');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight || 42, 150) + 'px';
}
function sendChatMessage() {
    const input = document.getElementById('chatMessageInput');
    if (!input) return;
    const text = input.value.trim();
    if (activeChatId === null || activeChatId === undefined) return;

    const currentChat = chats.find(function (c) { return c.id === activeChatId; });
    if (!currentChat || !isChatMember(currentChat)) return;
    if (!canUserWrite()) return;

    if (isUploadingChatFiles[activeChatId]) {
        toast('⏳ Файлы ещё загружаются, подождите пару секунд.', 'warn');
        return;
    }
    const attachments = getPendingChatAttachments(activeChatId).slice();
    if (!text && attachments.length === 0) return;
    if (text.length > 2000) {
        toast('Слишком длинное сообщение.', 'error');
        return;
    }

    if (!Array.isArray(currentChat.messages)) currentChat.messages = [];
    currentChat.messages.push({
        id: chatMsgUniqueId(),
        author: currentUser.name,
        text: text,
        attachments: attachments,
        time: nowTime(),
        createdAt: Date.now(),
        replyTo: replyingToMsg ? { id: replyingToMsg.id, author: replyingToMsg.author, text: replyingToMsg.text } : null,
        userReactions: {}
    });

    input.value = '';
    autoResizeChatInput();
    pendingChatAttachments[activeChatId] = [];
    renderChatAttachPreview();
    replyingToMsg = null;
    saveAndRenderChats();

    const box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
    input.focus();
}

function saveAndRenderChats() {
    localStorage.setItem('rp_chats', JSON.stringify(chats));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('chats', chats);
    renderChats();
}

// ---------- ЛИЧНЫЕ СООБЩЕНИЯ ----------
function openDirectMessageWith(targetName) {
    if (!requireAuthForAction('🔐 Войдите, чтобы писать личные сообщения.')) return;
    if (!targetName || targetName === currentUser.name) return;
    if (!usersRegistry[targetName]) {
        toast('Житель не найден.', 'error');
        return;
    }

    let dmChat = chats.find(function (c) {
        return c && c.isDirect === true && Array.isArray(c.members) &&
            c.members.includes(currentUser.name) && c.members.includes(targetName);
    });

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
    }

    const chatBtn = document.querySelector('.sidebar .tab-btn[data-tab="chats"]');
    if (typeof openTab === 'function') openTab('chats', chatBtn);
    selectChat(dmChat.id);

    localStorage.setItem('rp_chats', JSON.stringify(chats));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('chats', chats);
}

renderChats();