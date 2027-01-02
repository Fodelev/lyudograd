/* =========================================================
   ЛЮДОГРАД · КАСТОМНЫЕ СТИКЕРЫ ГОРОДА (КОДЫ :ИМЯ: И ПОДСКАЗКИ)
   ========================================================= */

const DEFAULT_STICKER_PRESETS = [
    { code: 'uprava',   title: 'Указ Управы' },
    { code: 'court',    title: 'В Суд!' },
    { code: 'guilty',   title: 'Виновен!' },
    { code: 'ban',      title: 'КПЗ / Бан' },
    { code: 'groshi',   title: 'Сыплю гроши' },
    { code: 'broke',    title: 'Казна пуста' },
    { code: 'rally',    title: 'На баррикады!' },
    { code: 'hq',       title: 'Штабной заговор' },
    { code: 'madness',  title: 'Абсолютное безумие' },
    { code: 'popcorn',  title: 'Попкорн на площади' },
    { code: 'based',    title: 'База / Одобряю' },
    { code: 'facepalm', title: 'Кринж / Рукалицо' }
];

let cityStickersPack = safeParse(localStorage.getItem('rp_stickers'));
if (!Array.isArray(cityStickersPack)) cityStickersPack = [];

function canManageStickers() {
    if (typeof isUpravaOrAdminUser === 'function') return isUpravaOrAdminUser();
    if (isGuestUser() || !currentUser) return false;
    return typeof isDev === 'function' && isDev();
}

function saveCityStickersPack() {
    localStorage.setItem('rp_stickers', JSON.stringify(cityStickersPack));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('stickers', cityStickersPack);
    }
}

async function syncStickersFromCloud() {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
        const { data, error } = await sbClient.from('app_state').select('data').eq('key', 'stickers').maybeSingle();
        if (!error && data && Array.isArray(data.data)) {
            if (data.data.length === 0 && cityStickersPack.length > 0) {
                saveCityStickersPack();
                return;
            }
            if (JSON.stringify(cityStickersPack) !== JSON.stringify(data.data)) {
                cityStickersPack = data.data;
                localStorage.setItem('rp_stickers', JSON.stringify(cityStickersPack));
                renderCityStickersGrid();
                applyStickersToMessagesAndPosts();
            }
        } else if (cityStickersPack.length > 0) {
            saveCityStickersPack();
        }
    } catch (e) {}
}

function stripOuterWhiteBgToPng(file) {
    return new Promise(function (resolve) {
        const reader = new FileReader();
        reader.onload = function (ev) {
            const img = new Image();
            img.onload = function () {
                const maxSide = 256;
                const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                const w = Math.round(img.width * scale);
                const h = Math.round(img.height * scale);
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);

                const imgData = ctx.getImageData(0, 0, w, h);
                const d = imgData.data;
                const visited = new Uint8Array(w * h);
                const stack = [];

                function isWhite(idx) {
                    const p = idx * 4;
                    return d[p + 3] > 200 && d[p] > 242 && d[p + 1] > 242 && d[p + 2] > 242;
                }

                for (let x = 0; x < w; x++) {
                    if (isWhite(x)) { visited[x] = 1; stack.push(x); }
                    const bIdx = (h - 1) * w + x;
                    if (isWhite(bIdx)) { visited[bIdx] = 1; stack.push(bIdx); }
                }
                for (let y = 0; y < h; y++) {
                    const lIdx = y * w;
                    if (isWhite(lIdx)) { visited[lIdx] = 1; stack.push(lIdx); }
                    const rIdx = y * w + (w - 1);
                    if (isWhite(rIdx)) { visited[rIdx] = 1; stack.push(rIdx); }
                }

                while (stack.length > 0) {
                    const cur = stack.pop();
                    d[cur * 4 + 3] = 0;
                    const cx = cur % w;
                    const cy = (cur - cx) / w;
                    const neighbors = [];
                    if (cx > 0) neighbors.push(cur - 1);
                    if (cx < w - 1) neighbors.push(cur + 1);
                    if (cy > 0) neighbors.push(cur - w);
                    if (cy < h - 1) neighbors.push(cur + w);
                    for (let i = 0; i < neighbors.length; i++) {
                        const n = neighbors[i];
                        if (!visited[n] && isWhite(n)) {
                            visited[n] = 1;
                            stack.push(n);
                        }
                    }
                }

                ctx.putImageData(imgData, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function injectCityStickersStyles() {
    if (document.getElementById('cityStickersStyles')) return;
    const st = document.createElement('style');
    st.id = 'cityStickersStyles';
    st.textContent =
        '.stk-picker-pop{position:fixed;bottom:76px;right:24px;width:330px;max-width:92vw;background:var(--panel);border:1px solid var(--border-2);border-radius:16px;box-shadow:0 16px 40px rgba(0,0,0,.75);z-index:1300;padding:12px;display:none;flex-direction:column;gap:10px;}' +
        '.stk-picker-pop.open{display:flex;}' +
        '.stk-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:270px;overflow-y:auto;}' +
        '.stk-cell{background:var(--panel-2);border:1px solid var(--border);border-radius:10px;padding:6px;cursor:pointer;position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;transition:.12s;}' +
        '.stk-cell:hover{border-color:var(--accent);transform:scale(1.05);}' +
        '.stk-cell img{width:100%;height:100%;object-fit:contain;}' +
        '.stk-del-x{position:absolute;top:2px;right:2px;background:rgba(239,68,68,.9);color:#fff;border:none;border-radius:50%;width:16px;height:16px;font-size:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;}' +
        '.stk-edit-btn{position:absolute;top:2px;left:2px;background:rgba(59,130,246,.9);color:#fff;border:none;border-radius:50%;width:16px;height:16px;font-size:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;}' +
        '.city-sticker-inline{width:118px;height:118px;object-fit:contain;display:block;margin:6px 0;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35));}';
    document.head.appendChild(st);
}

function getStickerMeta(stk, index) {
    const preset = DEFAULT_STICKER_PRESETS[index] || { code: 'sticker_' + (index + 1), title: 'Стикер #' + (index + 1) };
    const code = (stk && stk.code) ? stk.code : preset.code;
    const title = (stk && stk.title) ? stk.title : preset.title;
    return { code: code, title: title };
}

function ensureStickerPickerPopup() {
    injectCityStickersStyles();
    let pop = document.getElementById('cityStickerPickerPopup');
    if (pop) return pop;

    pop = document.createElement('div');
    pop.id = 'cityStickerPickerPopup';
    pop.className = 'stk-picker-pop';
    pop.onclick = function (e) { e.stopPropagation(); };

    pop.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;">' +
            '<strong style="font-size:13.5px;">🎭 Стикеры Людограда</strong>' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
                '<label id="stkUploadLabel" class="publish-btn" style="display:none;padding:4px 9px;font-size:11.5px;cursor:pointer;">+ Загрузить<input type="file" id="stkFilesInput" accept="image/*" multiple style="display:none;" onchange="handleUploadStickersFiles(this.files)"></label>' +
                '<button type="button" class="close-btn" style="width:24px;height:24px;font-size:12px;" onclick="closeStickerPicker()">✕</button>' +
            '</div>' +
        '</div>' +
        '<div id="cityStickersGridBox" class="stk-grid"></div>';

    document.body.appendChild(pop);
    return pop;
}

function toggleStickerPicker(e) {
    if (e) e.stopPropagation();
    const pop = ensureStickerPickerPopup();
    if (pop.classList.contains('open')) {
        pop.classList.remove('open');
        return;
    }
    renderCityStickersGrid();
    pop.classList.add('open');
}

function closeStickerPicker() {
    const pop = document.getElementById('cityStickerPickerPopup');
    if (pop) pop.classList.remove('open');
}

async function handleUploadStickersFiles(fileList) {
    if (!canManageStickers()) return;
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    toast('⏳ Обрабатываю и загружаю стикеры (' + files.length + ' шт.)...', 'info');
    for (let i = 0; i < files.length; i++) {
        const idx = cityStickersPack.length;
        const preset = DEFAULT_STICKER_PRESETS[idx] || { code: 'sticker_' + (idx + 1), title: 'Стикер #' + (idx + 1) };
        const cleanDataUrl = await stripOuterWhiteBgToPng(files[i]);
        let finalUrl = cleanDataUrl;
        if (typeof uploadMediaToCloudStorage === 'function') {
            finalUrl = await uploadMediaToCloudStorage(cleanDataUrl, 'stickers');
        }
        cityStickersPack.push({
            id: 'stk_' + Date.now() + '_' + i,
            code: preset.code,
            title: preset.title,
            url: finalUrl
        });
    }
    saveCityStickersPack();
    renderCityStickersGrid();
    applyStickersToMessagesAndPosts();
    toast('🎭 Загружено стикеров: ' + files.length + ' шт.!', 'success');
}

function renameCitySticker(stkId, e) {
    if (e) e.stopPropagation();
    if (!canManageStickers()) return;
    const idx = cityStickersPack.findIndex(function (s) { return s && s.id === stkId; });
    if (idx === -1) return;
    const meta = getStickerMeta(cityStickersPack[idx], idx);
    const newTitle = prompt('Название стикера (показывается при наведении):', meta.title);
    if (newTitle === null) return;
    const newCode = prompt('Короткий код латиницей для ввода в тексте (без двоеточий):', meta.code);
    if (newCode === null) return;

    cityStickersPack[idx].title = newTitle.trim() || meta.title;
    cityStickersPack[idx].code = newCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || meta.code;
    saveCityStickersPack();
    renderCityStickersGrid();
    applyStickersToMessagesAndPosts();
    toast('✏️ Параметры стикера обновлены!', 'success');
}

function deleteCitySticker(stkId, e) {
    if (e) e.stopPropagation();
    if (!canManageStickers()) return;
    if (!confirm('Удалить этот стикер из пака?')) return;
    cityStickersPack = cityStickersPack.filter(function (s) { return s && s.id !== stkId; });
    saveCityStickersPack();
    renderCityStickersGrid();
    applyStickersToMessagesAndPosts();
}

function sendOrInsertSticker(stkId) {
    const idx = cityStickersPack.findIndex(function (s) { return s && s.id === stkId; });
    if (idx === -1) return;
    const meta = getStickerMeta(cityStickersPack[idx], idx);
    const shortTag = ':' + meta.code + ':';
    closeStickerPicker();

    const postTa = document.getElementById('postTextInput') || document.querySelector('#createPostModal textarea, .modal-box textarea');
    if (postTa) {
        postTa.value = (postTa.value ? postTa.value + '\n' : '') + shortTag;
        postTa.focus();
    }
}

function renderCityStickersGrid() {
    const grid = document.getElementById('cityStickersGridBox');
    const upLbl = document.getElementById('stkUploadLabel');
    if (!grid) return;

    const canEdit = canManageStickers();
    if (upLbl) upLbl.style.display = canEdit ? 'inline-flex' : 'none';

    if (cityStickersPack.length === 0) {
        grid.innerHTML = '<div class="muted-text" style="grid-column:1/-1;text-align:center;padding:18px 6px;font-size:12px;">Стикерпак пока пуст.' + (canEdit ? ' Нажмите «+ Загрузить» и выберите нарезанные PNG!' : '') + '</div>';
        return;
    }

    grid.innerHTML = cityStickersPack.map(function (s, idx) {
        const meta = getStickerMeta(s, idx);
        const editBtn = canEdit ? '<button type="button" class="stk-edit-btn" title="Переименовать" onclick="renameCitySticker(\'' + s.id + '\', event)">✎</button>' : '';
        const delBtn = canEdit ? '<button type="button" class="stk-del-x" title="Удалить" onclick="deleteCitySticker(\'' + s.id + '\', event)">✕</button>' : '';
        return '<div class="stk-cell" title="' + esc(meta.title) + ' (:' + esc(meta.code) + ':)" onclick="sendOrInsertSticker(\'' + s.id + '\')">' +
            '<img src="' + esc(s.url) + '" alt="' + esc(meta.title) + '">' + editBtn + delBtn +
        '</div>';
    }).join('');
}

// Заменяет :код: и [sticker:id] на картинки в тексте
function applyStickersToMessagesAndPosts() {
    if (!Array.isArray(cityStickersPack) || cityStickersPack.length === 0) return;

    document.querySelectorAll('.post-text, .msg-text, .chat-msg-text, .chat-bubble, .comment-text').forEach(function (el) {
        let html = el.innerHTML;
        let changed = false;

        html = html.replace(/:([a-zA-Z0-9_-]{2,24}):/g, function (match, code) {
            const idx = cityStickersPack.findIndex(function (s, i) {
                return getStickerMeta(s, i).code === code.toLowerCase();
            });
            if (idx === -1) return match;
            const meta = getStickerMeta(cityStickersPack[idx], idx);
            changed = true;
            return '<img src="' + esc(cityStickersPack[idx].url) + '" class="city-sticker-inline" title="' + esc(meta.title) + '" alt="' + esc(meta.title) + '">';
        });

        html = html.replace(/\[sticker:([a-zA-Z0-9_-]+)\]/g, function (_, id) {
            const idx = cityStickersPack.findIndex(function (s) { return s && s.id === id; });
            if (idx === -1) return '';
            const meta = getStickerMeta(cityStickersPack[idx], idx);
            changed = true;
            return '<img src="' + esc(cityStickersPack[idx].url) + '" class="city-sticker-inline" title="' + esc(meta.title) + '" alt="' + esc(meta.title) + '">';
        });

        if (changed) el.innerHTML = html;
    });
}

function mountStickerButtons() {
    injectCityStickersStyles();
    const rtBar = document.getElementById('postRichTextToolbar');
    if (rtBar && !document.getElementById('openPostStickersBtn')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'openPostStickersBtn';
        b.className = 'rt-btn';
        b.style.width = 'auto';
        b.style.padding = '0 8px';
        b.title = 'Стикеры Людограда';
        b.textContent = '🎭 Стикеры';
        b.onclick = function (e) { toggleStickerPicker(e); };
        rtBar.appendChild(b);
    }
}

// Главное: стикеры применяются синхронно сразу после каждой отрисовки ленты и чатов,
// поэтому текст :madness: больше не мелькает перед картинкой.
(function hookStickersToRenders() {
    if (typeof renderPosts === 'function') {
        const origRenderPostsStickers = renderPosts;
        renderPosts = function () {
            const res = origRenderPostsStickers.apply(this, arguments);
            applyStickersToMessagesAndPosts();
            return res;
        };
    }
    if (typeof renderChats === 'function') {
        const origRenderChatsStickers = renderChats;
        renderChats = function () {
            const res = origRenderChatsStickers.apply(this, arguments);
            applyStickersToMessagesAndPosts();
            return res;
        };
    }
})();

document.addEventListener('click', function () {
    closeStickerPicker();
    setTimeout(mountStickerButtons, 60);
    setTimeout(applyStickersToMessagesAndPosts, 80);
});

mountStickerButtons();
applyStickersToMessagesAndPosts();
setTimeout(syncStickersFromCloud, 1200);

// Мгновенная кастомная подсказка с названием стикера при наведении
(function initInstantStickerTooltip() {
    let tip = document.getElementById('cityStickerHoverTip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'cityStickerHoverTip';
        tip.style.cssText = 'position:fixed;z-index:2500;pointer-events:none;background:rgba(10,14,24,0.96);border:1px solid var(--accent);color:var(--text);padding:4px 9px;border-radius:8px;font-size:12px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.65);display:none;white-space:nowrap;';
        document.body.appendChild(tip);
    }

    document.addEventListener('mouseover', function (e) {
        const cell = e.target.closest('.stk-cell, .city-sticker-inline');
        if (!cell) { tip.style.display = 'none'; return; }
        const text = cell.getAttribute('title') || (cell.querySelector('img') && cell.querySelector('img').getAttribute('alt')) || '';
        if (!text) return;
        tip.textContent = text;
        tip.style.display = 'block';
    });

    document.addEventListener('mousemove', function (e) {
        if (tip.style.display === 'block') {
            tip.style.left = (e.clientX + 12) + 'px';
            tip.style.top = (e.clientY - 28) + 'px';
        }
    });

    document.addEventListener('mouseout', function (e) {
        if (!e.relatedTarget || !e.relatedTarget.closest('.stk-cell, .city-sticker-inline')) {
            tip.style.display = 'none';
        }
    });
})();