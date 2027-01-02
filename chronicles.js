/* =========================================================
   ЛЮДОГРАД · ХРОНИКИ ГОРОДА (ЭНЦИКЛОПЕДИЯ И ЛОР)
   ========================================================= */

const CHRONICLE_CATEGORIES = [
    { id: 'persons', label: '👑 Личности',         eraPlaceholder: 'Титул / Статус (напр. Основатель)' },
    { id: 'parties', label: '🚩 Партии',           eraPlaceholder: 'Идеология / Годы активности' },
    { id: 'events',  label: '⚡ Значимые события', eraPlaceholder: 'Дата или эпоха события' },
    { id: 'codex',   label: '📜 Уложение и лор',   eraPlaceholder: 'Параграф или категория (напр. § 1)' }
];

const DEFAULT_CHRONICLES_SEED = [
    {
        id: 1001,
        category: 'persons',
        title: 'Фоделев',
        era: 'Архитектор и Создатель',
        subtitle: 'Основатель цифровой площади Людограда',
        text: 'Главный зодчий и летописец города, возведший стены Площади, Верховный Суд, Казну и систему движений.',
        author: 'Управа Людограда'
    },
    {
        id: 1002,
        category: 'persons',
        title: 'TRX',
        era: 'Вечный Реформатор',
        subtitle: 'Идеолог городских преобразований',
        text: 'Инициатор ключевых резолюций по развитию экономики, титулов, штабов и летописи Людограда.',
        author: 'Управа Людограда'
    },
    {
        id: 1003,
        category: 'parties',
        title: 'Управа Людограда',
        era: 'Системный институт',
        subtitle: 'Высший орган городского управления и порядка',
        text: 'Следит за соблюдением Уложения, публикует официальные указы, организует поручения и поддерживает баланс в городе.',
        author: 'Управа Людограда'
    },
    {
        id: 1004,
        category: 'events',
        title: 'Великая Реформа 2027 года',
        era: 'Рубеж 2026–2027 гг.',
        subtitle: 'Запуск экономики, Суда, штабов и тем оформления',
        text: 'Масштабное обновление устройства Людограда: введены гроши, Городская Лавка, Верховный Суд с залом заседаний, закрытые тактические штабы партий и печатные «Ведомости Людограда».',
        author: 'Управа Людограда'
    },
    {
        id: 1005,
        category: 'codex',
        title: 'Закон Общей площади',
        era: '§ 1 Уложения',
        subtitle: 'Главный принцип жизни в городе',
        text: 'Людоград — площадь абсолютного безумия и свободы слова, где каждый гражданин волен создавать движения, вносить законопроекты и отстаивать свою позицию в Верховном Суде.',
        author: 'Управа Людограда'
    }
];

let chroniclesList = safeParse(localStorage.getItem('rp_chronicles'));
if (!Array.isArray(chroniclesList) || chroniclesList.length === 0) {
    chroniclesList = JSON.parse(JSON.stringify(DEFAULT_CHRONICLES_SEED));
}

let activeChronicleCat = 'persons';
let editingChronicleId = null;
let isChronicleEditorOpen = false;

function canEditChronicles() {
    if (typeof isUpravaOrAdminUser === 'function') return isUpravaOrAdminUser();
    if (isGuestUser() || !currentUser) return false;
    return typeof isDev === 'function' && isDev();
}

function saveChroniclesList() {
    localStorage.setItem('rp_chronicles', JSON.stringify(chroniclesList));
    if (typeof pushStateToCloud === 'function') {
        pushStateToCloud('chronicles', chroniclesList);
    }
}

async function syncChroniclesFromCloud() {
    if (typeof sbClient === 'undefined' || !sbClient) return;
    try {
        const { data, error } = await sbClient.from('app_state').select('data').eq('key', 'chronicles').maybeSingle();
        if (!error && data && Array.isArray(data.data) && data.data.length > 0) {
            if (JSON.stringify(chroniclesList) !== JSON.stringify(data.data)) {
                chroniclesList = data.data;
                localStorage.setItem('rp_chronicles', JSON.stringify(chroniclesList));
                renderChroniclesModalBody();
            }
        }
    } catch (e) {}
}
function ensureChroniclesModal() {
    let modal = document.getElementById('chroniclesModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'chroniclesModal';
    modal.className = 'modal-overlay';
    modal.onclick = function (e) { if (e.target === modal) closeChroniclesModal(); };

    modal.innerHTML =
        '<div class="modal-box chronicles-modal-box">' +
            '<div class="creator-top">' +
                '<div style="display:flex;align-items:center;gap:10px;">' +
                    '<strong style="font-size:18px;">📜 Хроники Людограда</strong>' +
                    '<span class="muted-text" style="font-size:12px;">Летопись, личности и свод города</span>' +
                '</div>' +
                '<button type="button" class="close-btn" onclick="closeChroniclesModal()">✕</button>' +
            '</div>' +
            '<div class="chronicles-toolbar">' +
                '<div id="chroniclesCatTabs" class="sug-filter-group"></div>' +
                '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                    '<input type="text" id="chroniclesSearchInput" class="chronicles-search-input" placeholder="🔍 Поиск по хроникам..." oninput="renderChroniclesModalBody()">' +
                    '<button type="button" id="chroniclesAddToggleBtn" class="publish-btn action-sm" style="display:none;" onclick="openChronicleEditor(null)">+ Добавить запись</button>' +
                '</div>' +
            '</div>' +
            '<div id="chroniclesEditorWrap" style="display:none;"></div>' +
            '<div id="chroniclesCardsContainer" class="chronicles-grid"></div>' +
        '</div>';

    document.body.appendChild(modal);
    return modal;
}

function openChroniclesModal(startCat) {
    ensureChroniclesModal();
    if (startCat) activeChronicleCat = startCat;
    isChronicleEditorOpen = false;
    editingChronicleId = null;
    syncChroniclesFromCloud();
    renderChroniclesModalBody();
    document.getElementById('chroniclesModal').classList.add('open');
}

function closeChroniclesModal() {
    const modal = document.getElementById('chroniclesModal');
    if (modal) modal.classList.remove('open');
}

function switchChronicleCategory(catId) {
    activeChronicleCat = catId;
    isChronicleEditorOpen = false;
    editingChronicleId = null;
    renderChroniclesModalBody();
}

function openChronicleEditor(itemId) {
    if (!canEditChronicles()) return;
    isChronicleEditorOpen = true;
    editingChronicleId = itemId || null;
    renderChroniclesModalBody();
}

function cancelChronicleEditor() {
    isChronicleEditorOpen = false;
    editingChronicleId = null;
    renderChroniclesModalBody();
}

function saveChronicleEntry() {
    if (!canEditChronicles()) return;
    const cat = document.getElementById('chrEditCat').value;
    const title = document.getElementById('chrEditTitle').value.trim();
    const era = document.getElementById('chrEditEra').value.trim();
    const subtitle = document.getElementById('chrEditSubtitle').value.trim();
    const text = document.getElementById('chrEditText').value.trim();

    if (!title || !text) { toast('Заполните заголовок и текст статьи!', 'error'); return; }

    if (editingChronicleId) {
        const idx = chroniclesList.findIndex(function (x) { return x && x.id === editingChronicleId; });
        if (idx !== -1) {
            chroniclesList[idx] = Object.assign({}, chroniclesList[idx], {
                category: cat, title: title, era: era, subtitle: subtitle, text: text
            });
        }
        toast('📜 Запись в Хрониках обновлена!', 'success');
    } else {
        chroniclesList.unshift({
            id: Date.now(),
            category: cat,
            title: title,
            era: era || 'Наши дни',
            subtitle: subtitle,
            text: text,
            author: currentUser ? currentUser.name : 'Управа Людограда'
        });
        toast('📜 Новая запись внесена в Хроники!', 'success');
    }

    isChronicleEditorOpen = false;
    editingChronicleId = null;
    saveChroniclesList();
    renderChroniclesModalBody();
}

function deleteChronicleEntry(itemId) {
    if (!canEditChronicles()) return;
    if (!confirm('Удалить эту запись из Хроник Людограда?')) return;
    chroniclesList = chroniclesList.filter(function (x) { return x && x.id !== itemId; });
    saveChroniclesList();
    renderChroniclesModalBody();
    toast('Запись удалена из Хроник.', 'info');
}

function renderChroniclesModalBody() {
    const tabsEl = document.getElementById('chroniclesCatTabs');
    const addBtn = document.getElementById('chroniclesAddToggleBtn');
    const editorWrap = document.getElementById('chroniclesEditorWrap');
    const container = document.getElementById('chroniclesCardsContainer');
    const searchInp = document.getElementById('chroniclesSearchInput');
    if (!tabsEl || !container) return;

    const canEdit = canEditChronicles();
    if (addBtn) addBtn.style.display = canEdit ? 'inline-flex' : 'none';

    tabsEl.innerHTML = CHRONICLE_CATEGORIES.map(function (c) {
        return '<button type="button" class="sug-filter-btn' + (activeChronicleCat === c.id ? ' active' : '') + '" onclick="switchChronicleCategory(\'' + c.id + '\')">' + c.label + '</button>';
    }).join('');

    if (editorWrap) {
        if (canEdit && isChronicleEditorOpen) {
            const item = editingChronicleId ? chroniclesList.find(function (x) { return x && x.id === editingChronicleId; }) : null;
            const curCat = item ? item.category : activeChronicleCat;
            const catOptions = CHRONICLE_CATEGORIES.map(function (c) {
                return '<option value="' + c.id + '"' + (curCat === c.id ? ' selected' : '') + '>' + c.label + '</option>';
            }).join('');

            editorWrap.style.display = 'block';
            editorWrap.innerHTML =
                '<div class="chronicle-editor-box">' +
                    '<div class="creator-row">' +
                        '<select id="chrEditCat" class="admin-select">' + catOptions + '</select>' +
                        '<input type="text" id="chrEditEra" placeholder="Эпоха / Дата / Параграф" value="' + esc(item ? item.era : '') + '">' +
                    '</div>' +
                    '<div class="creator-row">' +
                        '<input type="text" id="chrEditTitle" placeholder="Имя личности / Название партии или события" value="' + esc(item ? item.title : '') + '">' +
                        '<input type="text" id="chrEditSubtitle" placeholder="Краткий подзаголовок или титул" value="' + esc(item ? item.subtitle : '') + '">' +
                    '</div>' +
                    '<textarea id="chrEditText" rows="3" placeholder="Подробное описание для Хроник Людограда...">' + esc(item ? item.text : '') + '</textarea>' +
                    '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
                        '<button type="button" class="faction-leave-btn" onclick="cancelChronicleEditor()">Отмена</button>' +
                        '<button type="button" class="publish-btn action-sm" onclick="saveChronicleEntry()">💾 Сохранить в Хроники</button>' +
                    '</div>' +
                '</div>';
        } else {
            editorWrap.style.display = 'none';
            editorWrap.innerHTML = '';
        }
    }

    const q = searchInp ? searchInp.value.trim().toLowerCase() : '';
    const filtered = chroniclesList.filter(function (item) {
        if (!item) return false;
        if (q) {
            const hay = (item.title + ' ' + item.subtitle + ' ' + item.era + ' ' + item.text).toLowerCase();
            return hay.includes(q);
        }
        return item.category === activeChronicleCat;
    });

    container.className = (!q && activeChronicleCat === 'events') ? 'chronicles-timeline' : 'chronicles-grid';

    if (filtered.length === 0) {
        container.innerHTML = '<div class="muted-text" style="padding:20px;text-align:center;grid-column:1/-1;">В этом разделе Хроник пока пусто.</div>';
        return;
    }

    container.innerHTML = filtered.map(function (item) {
        const titlePrefix = item.category === 'codex' && item.era ? ('<span class="chronicle-law-num">' + esc(item.era) + '</span>') : '';
        const controls = canEdit
            ? '<div style="display:flex;gap:6px;">' +
                '<button type="button" class="faction-edit-btn" style="padding:3px 7px;font-size:11px;" onclick="openChronicleEditor(' + item.id + ')">✏️</button>' +
                '<button type="button" class="ban-btn" style="padding:3px 7px;font-size:11px;" onclick="deleteChronicleEntry(' + item.id + ')">✕</button>' +
              '</div>'
            : '';

        return '<div class="chronicle-card">' +
            '<div class="chronicle-card-head">' +
                '<div class="chronicle-card-title">' + titlePrefix + esc(item.title) + '</div>' +
                (item.era ? '<span class="chronicle-era-badge">' + esc(item.era) + '</span>' : '') +
            '</div>' +
            (item.subtitle ? '<div class="chronicle-subtitle">' + esc(item.subtitle) + '</div>' : '') +
            '<div class="chronicle-body">' + esc(item.text) + '</div>' +
            '<div class="chronicle-card-footer">' +
                '<span>Летописец: ' + esc(item.author || 'Управа') + '</span>' +
                controls +
            '</div>' +
        '</div>';
    }).join('');
}

// Размещаем аккуратные точки входа: в шапке Площади и в подвале рядом с Политикой
function mountChroniclesEntryPoints() {
    const oldHeaderBtn = document.getElementById('openChroniclesHeaderBtn');
    if (oldHeaderBtn) oldHeaderBtn.remove();

    const sidebar = document.querySelector('.sidebar');
    if (sidebar && !document.getElementById('openChroniclesFooterLink')) {
        const themeBtn = document.getElementById('cityThemeToggleBtn');
        const link = document.createElement('div');
        link.id = 'openChroniclesFooterLink';
        link.style.cssText = 'font-size:12px;color:var(--accent);cursor:pointer;margin-top:6px;padding:4px 6px;font-weight:700;';
        link.textContent = '📜 Хроники Людограда';
        link.onclick = function () { openChroniclesModal('persons'); };
        if (themeBtn && themeBtn.parentElement === sidebar) {
            sidebar.insertBefore(link, themeBtn);
        } else {
            sidebar.appendChild(link);
        }
    }
}

mountChroniclesEntryPoints();
setTimeout(mountChroniclesEntryPoints, 600);
setTimeout(syncChroniclesFromCloud, 1500);

setTimeout(syncChroniclesFromCloud, 1500);
