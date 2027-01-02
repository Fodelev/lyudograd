/* =========================================================
   ЛЮДОГРАД · КОМПАКТНАЯ ПАНЕЛЬ ФОРМАТИРОВАНИЯ ТЕКСТА
   ========================================================= */

function injectRichTextStyles() {
    if (document.getElementById('richTextCustomStyles')) return;
    const st = document.createElement('style');
    st.id = 'richTextCustomStyles';
    st.textContent =
        '.rt-toolbar{display:inline-flex;align-items:center;gap:2px;margin-top:8px;margin-bottom:4px;padding:4px 6px;background:var(--panel-2);border:1px solid var(--border-2);border-radius:10px;}' +
        '.rt-btn{background:transparent;border:none;color:var(--dim);width:30px;height:28px;border-radius:7px;font-size:13.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:.12s;}' +
        '.rt-btn:hover{background:var(--panel-3);color:var(--text);}' +
        '.rt-sep{width:1px;height:18px;background:var(--border-2);margin:0 4px;}' +
        '.rt-spoiler{background:#090d16;color:transparent;border-radius:5px;padding:1px 6px;cursor:pointer;user-select:none;border:1px dashed var(--border-2);transition:.15s;}' +
        '.rt-spoiler.revealed{background:rgba(91,124,250,0.14);color:inherit;user-select:text;border-style:solid;}' +
        '.rt-quote{border-left:3px solid var(--accent);padding:4px 10px;margin:4px 0;background:rgba(91,124,250,0.08);border-radius:0 7px 7px 0;color:var(--dim);font-style:italic;display:block;}' +
        '.rt-heading{font-size:16.5px;font-weight:800;color:var(--text);margin:4px 0 2px;display:block;}';
    document.head.appendChild(st);
}

function formatRichPostText(rawText) {
    let html = esc(String(rawText || ''));
    html = html.replace(/^###?\s+(.+)$/gm, '<span class="rt-heading">$1</span>');
    html = html.replace(/^&gt;\s+(.+)$/gm, '<span class="rt-quote">$1</span>');
    html = html.replace(/\|\|(.+?)\|\|/g, '<span class="rt-spoiler" title="Нажмите, чтобы раскрыть спойлер" onclick="this.classList.toggle(\'revealed\')">$1</span>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.+?)__/g, '<u>$1</u>');
    html = html.replace(/(^|[^\*])\*([^\*\n]+?)\*/g, '$1<em>$2</em>');
    html = html.replace(/~~(.+?)~~/g, '<del>$1</del>');
    return html;
}

function wrapTextareaSelection(textarea, prefix, suffix, placeholder) {
    if (!textarea) return;
    textarea.focus();
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    const val = textarea.value;
    const selected = val.slice(start, end) || placeholder || 'текст';
    const nextVal = val.slice(0, start) + prefix + selected + suffix + val.slice(end);
    textarea.value = nextVal;
    textarea.selectionStart = start + prefix.length;
    textarea.selectionEnd = start + prefix.length + selected.length;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function attachRichTextToolbar() {
    injectRichTextStyles();
    const ta = document.getElementById('postTextInput') || document.querySelector('#createPostModal textarea, .modal-box textarea');
    if (!ta || document.getElementById('postRichTextToolbar')) return;

    const bar = document.createElement('div');
    bar.id = 'postRichTextToolbar';
    bar.className = 'rt-toolbar';

    const tools = [
        { html: 'Ж',        title: 'Жирный (**текст**)',          fn: function () { wrapTextareaSelection(ta, '**', '**', 'текст'); } },
        { html: '<em>К</em>', title: 'Курсив (*текст*)',           fn: function () { wrapTextareaSelection(ta, '*', '*', 'текст'); } },
        { html: '<u>Ч</u>', title: 'Подчёркнутый (__текст__)',     fn: function () { wrapTextareaSelection(ta, '__', '__', 'текст'); } },
        { html: '<s>З</s>', title: 'Зачёркнутый (~~текст~~)',      fn: function () { wrapTextareaSelection(ta, '~~', '~~', 'текст'); } },
        { sep: true },
        { html: '&gt;',     title: 'Цитата (> текст)',             fn: function () { wrapTextareaSelection(ta, '\n> ', '\n', 'цитата'); } },
        { html: '👁',       title: 'Спойлер (||текст||)',          fn: function () { wrapTextareaSelection(ta, '||', '||', 'секрет'); } }
    ];

    tools.forEach(function (t) {
        if (t.sep) {
            const s = document.createElement('span');
            s.className = 'rt-sep';
            bar.appendChild(s);
            return;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rt-btn';
        b.title = t.title;
        b.innerHTML = t.html;
        b.onclick = function (e) { e.preventDefault(); t.fn(); };
        bar.appendChild(b);
    });

    ta.parentElement.insertBefore(bar, ta.nextSibling);
}

function applyRichFormattingToFeed() {
    injectRichTextStyles();
    document.querySelectorAll('.post-text').forEach(function (el) {
        if (el.dataset.rtDone === '1') return;
        const raw = el.textContent;
        if (/(\*\*|__|\*|~~|\|\||^>|^#)/m.test(raw)) {
            el.innerHTML = formatRichPostText(raw);
        }
        el.dataset.rtDone = '1';
    });
}

attachRichTextToolbar();
applyRichFormattingToFeed();

if (typeof renderPosts === 'function') {
    const origRenderPostsRich = renderPosts;
    renderPosts = function () {
        origRenderPostsRich.apply(this, arguments);
        applyRichFormattingToFeed();
    };
}

document.addEventListener('click', function () {
    setTimeout(attachRichTextToolbar, 50);
});
