/* =========================================================
   ЛЮДОГРАД · ГОРОДСКОЙ СУД, СЦЕНА ЗАСЕДАНИЯ И ПРИГОВОРЫ
   ========================================================= */

let courtState = safeParse(localStorage.getItem('rp_court')) || {
    judgeName: '',       // Ник действующего Верховного Судьи
    claims: [],          // Очередь поданных исков (видна только Судье и Dev)
    cases: [],           // Принятые и назначенные дела (видны всем)
    activeCaseId: null,  // ID открытого дела для просмотра
    activeSeats: {},     // caseId -> { judge: bool, prosecutor: bool, victim: bool, defender: bool, accused: bool }
    bubbles: {}          // caseId -> { roleKey: { text, expiresAt } }
};
if (!courtState || typeof courtState !== 'object') courtState = { judgeName: '', claims: [], cases: [], activeCaseId: null, activeSeats: {}, bubbles: {} };
if (!Array.isArray(courtState.claims)) courtState.claims = [];
if (!Array.isArray(courtState.cases)) courtState.cases = [];
if (!courtState.activeSeats || typeof courtState.activeSeats !== 'object') courtState.activeSeats = {};
if (!courtState.bubbles || typeof courtState.bubbles !== 'object') courtState.bubbles = {};

let pendingCourtClaimId = null; // ID иска, на основе которого Судья создаёт дело

function isActingJudge() {
    if (isGuestUser()) return false;
    return isDev() || (Boolean(courtState.judgeName) && currentUser.name === courtState.judgeName);
}

function saveCourtState() {
    localStorage.setItem('rp_court', JSON.stringify(courtState));
    if (typeof pushStateToCloud === 'function') pushStateToCloud('court', courtState);
    const cp = document.getElementById('court');
    if (cp && cp.classList.contains('active')) renderCourtPage();
}

// Назначение Верховного Судьи (Dev или Admin)
function assignSupremeJudge() {
    if (!hasAdminRole()) return;
    const sel = document.getElementById('courtAssignJudgeSelect');
    if (!sel) return;
    const chosen = sel.value;
    courtState.judgeName = chosen;
    saveCourtState();

    if (chosen && typeof addNotification === 'function') {
        addNotification(chosen, currentUser.name, 'назначил(а) вас Верховным Судьёй Людограда!', 'court');
    }
    toast(chosen ? '⚖️ Верховным Судьёй назначен(а): ' + chosen : 'Должность Судьи освобождена.', 'success');
}

// Подача иска любым гражданином (бесплатно)
function openSubmitClaimModal() {
    if (!requireAuthForAction('🔐 Войдите, чтобы подать иск в суд.')) return;
    const modal = document.getElementById('courtClaimModal');
    const sel = document.getElementById('claimAccusedSelect');
    const descInp = document.getElementById('claimDescInput');
    const fineInp = document.getElementById('claimFineInput');
    if (!modal || !sel) return;

    sel.innerHTML = '';
    Object.values(usersRegistry).filter(function (u) {
        return u && u.name && u.name !== currentUser.name && u.name !== 'Гость' && u.name !== 'Управа Людограда' && u.name !== 'Управа';
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ru'); }).forEach(function (u) {
        const opt = document.createElement('option');
        opt.value = u.name;
        opt.textContent = u.name + ' (@' + (u.username || '—') + ')';
        sel.appendChild(opt);
    });

    if (descInp) descInp.value = '';
    if (fineInp) fineInp.value = '50';
    modal.classList.add('open');
    if (descInp) descInp.focus();
}

function closeSubmitClaimModal() {
    const m = document.getElementById('courtClaimModal');
    if (m) m.classList.remove('open');
}

function submitCourtClaim() {
    if (!requireAuthForAction('🔐 Войдите, чтобы подать иск.')) return;
    const accused = document.getElementById('claimAccusedSelect').value;
    const desc = document.getElementById('claimDescInput').value.trim();
    const desiredFine = Math.max(0, Math.floor(Number(document.getElementById('claimFineInput').value) || 0));

    if (!accused || !usersRegistry[accused]) { toast('Выберите обвиняемого!', 'error'); return; }
    if (!desc) { toast('Опишите суть претензии и доказательства!', 'error'); return; }

    courtState.claims.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        plaintiff: currentUser.name,
        accused: accused,
        desc: desc,
        desiredFine: desiredFine,
        time: nowTime(),
        date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    });

    saveCourtState();
    closeSubmitClaimModal();

    if (courtState.judgeName && typeof addNotification === 'function') {
        addNotification(courtState.judgeName, currentUser.name, 'подал(а) новый судебный иск против ' + accused, 'court');
    }
    toast('⚖️ Иск отправлен в канцелярию Верховного Судьи.', 'success');
}

function rejectCourtClaim(claimId) {
    if (!isActingJudge()) return;
    const claim = courtState.claims.find(function (c) { return c && c.id === claimId; });
    if (!claim) return;
    if (!confirm('Отклонить иск от ' + claim.plaintiff + ' против ' + claim.accused + '?')) return;

    courtState.claims = courtState.claims.filter(function (c) { return c.id !== claimId; });
    saveCourtState();

    if (typeof addNotification === 'function') {
        addNotification(claim.plaintiff, 'Верховный Суд', 'отклонил ваш судебный иск против ' + claim.accused, 'court');
    }
    toast('Иск отклонён.', 'info');
}
function fillCitizenSelectOptions(selectEl, includeEmpty, emptyLabel) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    if (includeEmpty) {
        const emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = emptyLabel || '— Не назначен —';
        selectEl.appendChild(emptyOpt);
    }
    Object.values(usersRegistry).filter(function (u) {
        return u && u.name && u.name !== 'Гость' && u.name !== 'Управа Людограда' && u.name !== 'Управа';
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ru'); }).forEach(function (u) {
        const opt = document.createElement('option');
        opt.value = u.name;
        opt.textContent = u.name;
        selectEl.appendChild(opt);
    });
}

// Открыть форму создания дела (claimId = null -> без иска, иначе из иска)
function openCreateCaseModal(claimId) {
    if (!isActingJudge()) return;
    const modal = document.getElementById('courtCreateCaseModal');
    const titleHead = document.getElementById('courtCaseModalTitle');
    const titleInp = document.getElementById('caseTitleInput');
    const descInp = document.getElementById('caseDescInput');
    const timeInp = document.getElementById('caseScheduleInput');
    const victimSel = document.getElementById('caseVictimSelect');
    const accusedSel = document.getElementById('caseAccusedSelect');
    const prosSel = document.getElementById('caseProsecutorSelect');
    const defSel = document.getElementById('caseDefenderSelect');
    if (!modal) return;

    fillCitizenSelectOptions(victimSel, false);
    fillCitizenSelectOptions(accusedSel, false);
    fillCitizenSelectOptions(prosSel, true, '— Без прокурора —');
    fillCitizenSelectOptions(defSel, true, '— Без адвоката —');

    pendingCourtClaimId = claimId || null;

    if (claimId) {
        const claim = courtState.claims.find(function (c) { return c && c.id === claimId; });
        if (!claim) return;
        titleHead.textContent = '⚖️ Назначить слушание по иску #' + String(claim.id).slice(-4);
        titleInp.value = 'Дело: ' + claim.plaintiff + ' против ' + claim.accused;
        descInp.value = claim.desc + (claim.desiredFine > 0 ? '\n(Запрошенный истцом штраф: ' + claim.desiredFine + ' 🪙)' : '');
        const isoNow = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        timeInp.value = isoNow;
        victimSel.value = claim.plaintiff;
        accusedSel.value = claim.accused;
        victimSel.disabled = true;
        accusedSel.disabled = true;
    } else {
        titleHead.textContent = '⚖️ Назначить новое судебное дело';
        titleInp.value = '';
        descInp.value = '';
        const isoNow = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        timeInp.value = isoNow;
        victimSel.disabled = false;
        accusedSel.disabled = false;
    }

    modal.classList.add('open');
    titleInp.focus();
}

function closeCreateCaseModal() {
    const m = document.getElementById('courtCreateCaseModal');
    if (m) m.classList.remove('open');
    pendingCourtClaimId = null;
}

function submitCreateCourtCase() {
    if (!isActingJudge()) return;
    const title = document.getElementById('caseTitleInput').value.trim();
    const desc = document.getElementById('caseDescInput').value.trim();
    const schedule = formatCourtDatetime(document.getElementById('caseScheduleInput').value);
    const victim = document.getElementById('caseVictimSelect').value;
    const accused = document.getElementById('caseAccusedSelect').value;
    const prosecutor = document.getElementById('caseProsecutorSelect').value;
    const defender = document.getElementById('caseDefenderSelect').value;

    if (!title || !desc) { toast('Заполни название и фабулу дела!', 'error'); return; }
    if (!victim || !accused) { toast('Укажи потерпевшего и обвиняемого!', 'error'); return; }
    if (victim === accused) { toast('Потерпевший и обвиняемый не могут быть одним лицом!', 'error'); return; }

    let desiredFine = 0;
    if (pendingCourtClaimId) {
        const cl = courtState.claims.find(function (c) { return c && c.id === pendingCourtClaimId; });
        if (cl) desiredFine = cl.desiredFine || 0;
        courtState.claims = courtState.claims.filter(function (c) { return c.id !== pendingCourtClaimId; });
    }

    const newCase = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: title,
        desc: desc,
        schedule: schedule,
        status: 'scheduled', // scheduled -> live -> deliberation -> closed
        judge: courtState.judgeName || currentUser.name,
        victim: victim,
        accused: accused,
        prosecutor: prosecutor || '',
        defender: defender || '',
        desiredFine: desiredFine,
        messages: [],
        verdict: null // { outcome: 'guilty'|'innocent', resolution, fineAmount, fineTarget: 'victim'|'burn' }
    };

    courtState.cases.unshift(newCase);
    courtState.activeCaseId = newCase.id;
    courtState.activeSeats[newCase.id] = {};
    courtState.bubbles[newCase.id] = {};

    closeCreateCaseModal();
    saveCourtState();

    // Уведомляем всех участников процесса
    [victim, accused, prosecutor, defender].forEach(function (person) {
        if (person && person !== currentUser.name && typeof addNotification === 'function') {
            addNotification(person, 'Городской Суд', 'вызывает вас на заседание по делу «' + title + '» (' + schedule + ')', 'court');
        }
    });

    toast('⚖️ Судебное дело назначено и опубликовано!', 'success');
}

function getMyCourtRoleInCase(c) {
    if (!c || isGuestUser()) return null;
    const me = currentUser.name;
    if (me === c.judge || (isDev() && me === courtState.judgeName)) return 'judge';
    if (me === c.prosecutor) return 'prosecutor';
    if (me === c.victim) return 'victim';
    if (me === c.defender) return 'defender';
    if (me === c.accused) return 'accused';
    return null;
}
function toggleIdleJudgeSeat() {
    if (!isActingJudge() || !courtState.judgeName) return;
    courtState.idleJudgeSeated = !courtState.idleJudgeSeated;
    saveCourtState();
}

function formatCourtDatetime(rawVal) {
    if (!rawVal) return 'По решению суда';
    const d = new Date(rawVal);
    if (isNaN(d.getTime())) return String(rawVal);
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }) + ' г., ' +
        String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function toggleCourtSeat(caseId) {
    if (!requireAuthForAction('🔐 Войдите в аккаунт.')) return;
    const c = courtState.cases.find(function (x) { return x && x.id === caseId; });
    if (!c || c.status === 'closed') return;

    const roleKey = getMyCourtRoleInCase(c);
    if (!roleKey) { toast('Вы зритель — места за столами только для участников процесса.', 'warn'); return; }
    if (c.status === 'deliberation' && roleKey === 'judge') {
        toast('Вы удалились на совещание — вернитесь в зал или вынесите приговор.', 'warn');
        return;
    }

    if (!courtState.activeSeats[caseId]) courtState.activeSeats[caseId] = {};
    courtState.activeSeats[caseId][roleKey] = !courtState.activeSeats[caseId][roleKey];
    saveCourtState();
}

function setCourtCaseStage(caseId, newStage) {
    const c = courtState.cases.find(function (x) { return x && x.id === caseId; });
    if (!c) return;
    if (!isActingJudge() && currentUser.name !== c.judge) return;

    c.status = newStage;
    if (!courtState.activeSeats[caseId]) courtState.activeSeats[caseId] = {};

    if (newStage === 'live') {
        courtState.activeSeats[caseId].judge = true;
        toast('🔨 Заседание объявляется открытым!', 'success');
    } else if (newStage === 'deliberation') {
        courtState.activeSeats[caseId].judge = false;
        toast('🏛️ Суд удалился в совещательную комнату. Чат открыт для зрителей.', 'info');
    }
    saveCourtState();
}

function sendCourtChatMessage(caseId) {
    if (!canUserWrite()) return;
    const c = courtState.cases.find(function (x) { return x && x.id === caseId; });
    if (!c) return;
    const inp = document.getElementById('courtChatInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;

    const roleKey = getMyCourtRoleInCase(c);
    const roleLabels = {
        judge: '⚖️ Судья',
        prosecutor: '🗡️ Прокурор',
        victim: '💔 Потерпевший',
        defender: '🛡️ Адвокат',
        accused: '⛓️ Обвиняемый'
    };

    if (!Array.isArray(c.messages)) c.messages = [];
    c.messages.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        author: currentUser.name,
        roleKey: roleKey || 'spectator',
        roleBadge: roleKey ? roleLabels[roleKey] : '👀 Зритель',
        text: text,
        time: nowTime()
    });

    // Если пишет участник из пятёрки — зажигаем облачко над его головой на 9 секунд
    if (roleKey) {
        if (!courtState.activeSeats[caseId]) courtState.activeSeats[caseId] = {};
        // Если судья не на совещании — сажаем на место при реплике
        if (!(c.status === 'deliberation' && roleKey === 'judge')) {
            courtState.activeSeats[caseId][roleKey] = true;
        }
        if (!courtState.bubbles[caseId]) courtState.bubbles[caseId] = {};
        courtState.bubbles[caseId][roleKey] = {
            text: text,
            expiresAt: Date.now() + 9000
        };
    }

    inp.value = '';
    saveCourtState();
    const box = document.getElementById('courtChatMessagesBox');
    if (box) box.scrollTop = box.scrollHeight;
    inp.focus();
}
function openVerdictModal(caseId) {
    const c = courtState.cases.find(function (x) { return x && x.id === caseId; });
    if (!c || c.status === 'closed') return;
    if (!isActingJudge() && currentUser.name !== c.judge) return;

    const modal = document.getElementById('courtVerdictModal');
    if (!modal) return;
    document.getElementById('verdictCaseIdInput').value = c.id;
    document.getElementById('verdictOutcomeSelect').value = 'guilty';
    document.getElementById('verdictResolutionInput').value = '';
    document.getElementById('verdictFineAmountInput').value = c.desiredFine || 50;
    document.getElementById('verdictFineTargetSelect').value = 'victim';
    toggleVerdictFineFields();
    modal.classList.add('open');
}

function closeVerdictModal() {
    const m = document.getElementById('courtVerdictModal');
    if (m) m.classList.remove('open');
}

function toggleVerdictFineFields() {
    const outcome = document.getElementById('verdictOutcomeSelect').value;
    const fineBox = document.getElementById('verdictFineFieldsBox');
    if (fineBox) fineBox.style.display = outcome === 'guilty' ? 'flex' : 'none';
}

function submitCourtVerdict() {
    const caseId = Number(document.getElementById('verdictCaseIdInput').value);
    const c = courtState.cases.find(function (x) { return x && x.id === caseId; });
    if (!c || c.status === 'closed') return;
    if (!isActingJudge() && currentUser.name !== c.judge) return;

    const outcome = document.getElementById('verdictOutcomeSelect').value;
    const resolution = document.getElementById('verdictResolutionInput').value.trim();
    const fineAmount = outcome === 'guilty' ? Math.max(0, Math.floor(Number(document.getElementById('verdictFineAmountInput').value) || 0)) : 0;
    const fineTarget = document.getElementById('verdictFineTargetSelect').value;

    if (!resolution) { toast('Напиши резолюцию суда!', 'error'); return; }

    // Исполнение финансового приговора
    if (outcome === 'guilty' && fineAmount > 0 && typeof economyState !== 'undefined') {
        const accusedBal = getUserBalance(c.accused);
        const actualPaid = Math.min(accusedBal, fineAmount);
        economyState.balances[c.accused] = Math.max(0, accusedBal - actualPaid);

        if (fineTarget === 'victim') {
            economyState.balances[c.victim] = getUserBalance(c.victim) + actualPaid;
            recordEconomyTx(c.accused, c.victim, actualPaid, 'Штраф по решению суда («' + c.title + '»)');
        } else {
            recordEconomyTx(c.accused, 'Казна Людограда (Утиль)', actualPaid, 'Судебный штраф («' + c.title + '»)');
        }
        saveEconomyState();
    }

    c.status = 'closed';
    c.verdict = {
        outcome: outcome,
        resolution: resolution,
        fineAmount: fineAmount,
        fineTarget: fineTarget,
        time: nowTime()
    };

    if (!courtState.activeSeats[caseId]) courtState.activeSeats[caseId] = {};
    courtState.activeSeats[caseId].judge = true;

    closeVerdictModal();
    saveCourtState();

    if (typeof addNotification === 'function') {
        const resWord = outcome === 'guilty' ? 'ВИНОВЕН' : 'ОПРАВДАН';
        addNotification(c.accused, 'Городской Суд', 'вынес приговор по делу «' + c.title + '»: ' + resWord, 'court');
        addNotification(c.victim, 'Городской Суд', 'вынес приговор по делу «' + c.title + '»: ' + resWord, 'court');
    }
    toast('🔨 Приговор оглашён и вступил в силу!', 'success');
}

function deleteCourtCase(caseId) {
    if (!isDev()) return;
    if (!confirm('Удалить это судебное дело из архива?')) return;
    courtState.cases = courtState.cases.filter(function (c) { return c.id !== caseId; });
    if (courtState.activeCaseId === caseId) courtState.activeCaseId = courtState.cases[0] ? courtState.cases[0].id : null;
    saveCourtState();
}

function renderCourtPage() {
    const judgeLabel = document.getElementById('courtCurrentJudgeLabel');
    const staffPanel = document.getElementById('courtStaffAssignBox');
    const judgeControls = document.getElementById('courtJudgePanelBox');
    const claimsList = document.getElementById('courtClaimsQueueList');
    const casesTabs = document.getElementById('courtCasesListBar');
    const stageArea = document.getElementById('courtActiveStageArea');
    if (!stageArea) return;

    if (judgeLabel) {
        judgeLabel.innerHTML = courtState.judgeName
            ? renderNickHTML(courtState.judgeName)
            : '<span style="color:var(--mute);">Не назначен</span>';
    }

    // Блок назначения судьи (Dev / Admin)
    if (staffPanel) {
        if (hasAdminRole()) {
            staffPanel.style.display = 'flex';
            const sel = document.getElementById('courtAssignJudgeSelect');
            if (sel) {
                fillCitizenSelectOptions(sel, true, '— Снять судью —');
                sel.value = courtState.judgeName || '';
            }
        } else {
            staffPanel.style.display = 'none';
        }
    }

    // Канцелярия Верховного Судьи (очередь исков + кнопка «Создать суд без иска»)
    if (judgeControls && claimsList) {
        if (isActingJudge()) {
            judgeControls.style.display = 'flex';
            claimsList.innerHTML = '';
            if (courtState.claims.length === 0) {
                claimsList.innerHTML = '<div class="muted-text">Входящих исков пока нет.</div>';
            } else {
                courtState.claims.forEach(function (cl) {
                    const row = document.createElement('div');
                    row.className = 'econ-tx-row';
                    row.innerHTML =
                        '<div class="econ-tx-top">' +
                            '<div><strong>Истец:</strong> ' + renderNickHTML(cl.plaintiff) + ' → <strong>Ответчик:</strong> ' + renderNickHTML(cl.accused) + '</div>' +
                            '<span class="econ-tx-amount">Запрос: ' + formatGroshi(cl.desiredFine) + '</span>' +
                        '</div>' +
                        '<div style="color:var(--text);font-size:13px;margin:4px 0;white-space:pre-wrap;">' + esc(cl.desc) + '</div>' +
                        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                            '<button type="button" class="unban-btn" style="padding:5px 11px;font-size:12px;" onclick="openCreateCaseModal(' + cl.id + ')">✅ Принять и назначить суд</button>' +
                            '<button type="button" class="ban-btn" style="padding:5px 11px;font-size:12px;" onclick="rejectCourtClaim(' + cl.id + ')">✕ Отклонить</button>' +
                        '</div>';
                    claimsList.appendChild(row);
                });
            }
        } else {
            judgeControls.style.display = 'none';
        }
    }

    // Список дел
    if (casesTabs) {
        casesTabs.innerHTML = '';
        if (courtState.cases.length === 0) {
            casesTabs.innerHTML = '<div class="muted-text">Назначенных или прошедших заседаний пока нет.</div>';
            const judgeName = courtState.judgeName;
            const isJudgePresent = Boolean(judgeName && courtState.idleJudgeSeated);
            let idleSeatHTML = '';

            if (isJudgePresent) {
                const jObj = usersRegistry[judgeName] || {};
                const avInner = jObj.avatar
                    ? '<img src="' + esc(jObj.avatar) + '" alt="">'
                    : '<span>' + esc(judgeName.charAt(0).toUpperCase()) + '</span>';
                idleSeatHTML =
                    '<div class="court-seat-slot seat-judge">' +
                        '<div class="court-kolobok-avatar" title="⚖️ Верховный Судья: ' + esc(judgeName) + '">' + avInner + '</div>' +
                        '<div class="court-seat-tag">' + esc(judgeName) + '</div>' +
                    '</div>';
            }

            const judgeIdleBtn = (isActingJudge() && judgeName)
                ? '<button type="button" class="' + (isJudgePresent ? 'faction-leave-btn' : 'publish-btn') + ' action-sm" onclick="toggleIdleJudgeSeat()">' +
                  (isJudgePresent ? '🚪 Покинуть трон' : '🪑 Войти в зал (занять трон)') + '</button>'
                : '';

            stageArea.innerHTML =
                '<div class="court-case-header-card">' +
                    '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">' +
                        '<div>' +
                            '<h3 style="margin:0 0 4px;font-size:17px;color:#fff;">🏛️ Зал заседаний свободен</h3>' +
                            '<div class="muted-text">Активных процессов сейчас нет. Подайте иск или дождитесь назначения слушания.</div>' +
                        '</div>' +
                        judgeIdleBtn +
                    '</div>' +
                '</div>' +
                '<div class="court-stage-wrapper">' +
                    '<img src="court_bg.png" alt="Зал суда" class="court-stage-bg">' +
                    idleSeatHTML +
                '</div>';
            return;
        }

        if (!courtState.cases.some(function (c) { return c && c.id === courtState.activeCaseId; })) {
            courtState.activeCaseId = courtState.cases[0].id;
        }

        const stageBadges = {
            scheduled: '🗓️ Назначено',
            live: '🔴 Идёт заседание',
            deliberation: '🏛️ Суд на совещании',
            closed: '📜 Приговор вынесен'
        };

        courtState.cases.forEach(function (c) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sug-filter-btn' + (c.id === courtState.activeCaseId ? ' active' : '');
            btn.innerHTML = esc(stageBadges[c.status] || '') + ' · <strong>' + esc(c.title) + '</strong>';
            btn.onclick = function () { courtState.activeCaseId = c.id; renderCourtPage(); };
            casesTabs.appendChild(btn);
        });
    }

    const activeCase = courtState.cases.find(function (c) { return c && c.id === courtState.activeCaseId; });
    if (!activeCase) return;

    const seats = courtState.activeSeats[activeCase.id] || {};
    const bubbles = courtState.bubbles[activeCase.id] || {};
    const now = Date.now();

    const seatConfig = [
        { key: 'judge', label: '⚖️ Судья', user: activeCase.judge, posClass: 'seat-judge' },
        { key: 'prosecutor', label: '🗡️ Прокурор', user: activeCase.prosecutor, posClass: 'seat-prosecutor' },
        { key: 'victim', label: '💔 Потерпевший', user: activeCase.victim, posClass: 'seat-victim' },
        { key: 'defender', label: '🛡️ Адвокат', user: activeCase.defender, posClass: 'seat-defender' },
        { key: 'accused', label: '⛓️ Обвиняемый', user: activeCase.accused, posClass: 'seat-accused' }
    ];

    let seatsHTML = '';
    seatConfig.forEach(function (s) {
        if (!s.user || !seats[s.key]) return;
        const uObj = usersRegistry[s.user] || {};
        const avInner = uObj.avatar
            ? '<img src="' + esc(uObj.avatar) + '" alt="">'
            : '<span>' + esc(s.user.charAt(0).toUpperCase()) + '</span>';

        const b = bubbles[s.key];
        const bubbleHTML = (b && b.text && Number(b.expiresAt) > now)
            ? '<div class="court-speech-bubble" data-expires="' + Number(b.expiresAt) + '">' + esc(b.text) + '</div>'
            : '';

        seatsHTML +=
            '<div class="court-seat-slot ' + s.posClass + '">' +
                bubbleHTML +
                '<div class="court-kolobok-avatar" title="' + esc(s.label + ': ' + s.user) + '">' + avInner + '</div>' +
                '<div class="court-seat-tag">' + esc(s.user) + '</div>' +
            '</div>';
    });

    // Плашка вердикта поверх зала (если суд завершён)
    let verdictOverlayHTML = '';
    if (activeCase.status === 'closed' && activeCase.verdict) {
        const v = activeCase.verdict;
        const isGuilty = v.outcome === 'guilty';
        const fineLine = isGuilty && v.fineAmount > 0
            ? '<div class="court-verdict-fine">Штраф: ' + formatGroshi(v.fineAmount) +
              (v.fineTarget === 'victim' ? ' → в пользу потерпевшего (' + esc(activeCase.victim) + ')' : ' → списано в пользу города') + '</div>'
            : '';
        verdictOverlayHTML =
            '<div class="court-verdict-banner">' +
                '<div class="court-verdict-stamp ' + (isGuilty ? 'guilty' : 'innocent') + '">' + (isGuilty ? 'ВИНОВЕН' : 'ОПРАВДАН') + '</div>' +
                '<div class="court-verdict-res">' + esc(v.resolution) + '</div>' +
                fineLine +
            '</div>';
    }

    // Кнопки управления для участников и Судьи
    const myRole = getMyCourtRoleInCase(activeCase);
    const isThisJudge = isActingJudge() || currentUser.name === activeCase.judge;
    let controlsHTML = '';

    if (activeCase.status !== 'closed') {
        if (myRole) {
            const seated = Boolean(seats[myRole]);
            controlsHTML += '<button type="button" class="' + (seated ? 'faction-leave-btn' : 'publish-btn') + ' action-sm" onclick="toggleCourtSeat(' + activeCase.id + ')">' +
                (seated ? '🚪 Покинуть место' : '🪑 Войти в зал (занять место)') + '</button>';
        }
        if (isThisJudge) {
            if (activeCase.status === 'scheduled') {
                controlsHTML += '<button type="button" class="unban-btn action-sm" onclick="setCourtCaseStage(' + activeCase.id + ', \'live\')">🔨 Начать заседание</button>';
            } else if (activeCase.status === 'live') {
                controlsHTML += '<button type="button" class="strike-btn action-sm" onclick="setCourtCaseStage(' + activeCase.id + ', \'deliberation\')">🏛️ Удалиться для решения</button>';
            }
            controlsHTML += '<button type="button" class="ban-btn action-sm" onclick="openVerdictModal(' + activeCase.id + ')">⚖️ Вынести приговор</button>';
        }
    }
    if (isDev()) {
        controlsHTML += '<button type="button" class="faction-leave-btn action-sm" onclick="deleteCourtCase(' + activeCase.id + ')">🗑️ Удалить дело</button>';
    }

    // Сообщения чата заседания
    let msgsHTML = '';
    const msgs = Array.isArray(activeCase.messages) ? activeCase.messages : [];
    if (msgs.length === 0) {
        msgsHTML = '<div class="muted-text" style="padding:12px;">Стенограмма заседания пока пуста.</div>';
    } else {
        msgsHTML = msgs.map(function (m) {
            return '<div class="court-chat-msg">' +
                '<div class="court-chat-msg-top">' +
                    '<span class="court-role-pill">' + esc(m.roleBadge || '👀 Зритель') + '</span> ' + renderNickHTML(m.author) +
                    '<span class="msg-time" style="margin-left:auto;">' + esc(m.time || '') + '</span>' +
                '</div>' +
                '<div class="court-chat-msg-text">' + esc(m.text || '') + '</div>' +
            '</div>';
        }).join('');
    }

    stageArea.innerHTML =
        '<div class="court-case-header-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">' +
                '<div>' +
                    '<h3 style="margin:0 0 4px;font-size:18px;color:#fff;">' + esc(activeCase.title) + '</h3>' +
                    '<div class="muted-text">🗓️ ' + esc(activeCase.schedule) + ' • Судья: ' + renderNickHTML(activeCase.judge) + '</div>' +
                '</div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + controlsHTML + '</div>' +
            '</div>' +
            '<div class="court-case-desc">' + esc(activeCase.desc) + '</div>' +
            '<div class="court-roster-bar">' +
                '<span>💔 Потерпевший: ' + renderNickHTML(activeCase.victim) + '</span>' +
                '<span>⛓️ Обвиняемый: ' + renderNickHTML(activeCase.accused) + '</span>' +
                (activeCase.prosecutor ? '<span>🗡️ Прокурор: ' + renderNickHTML(activeCase.prosecutor) + '</span>' : '') +
                (activeCase.defender ? '<span>🛡️ Адвокат: ' + renderNickHTML(activeCase.defender) + '</span>' : '') +
            '</div>' +
        '</div>' +
        '<div class="court-stage-wrapper">' +
            '<img src="court_bg.png" alt="Зал суда" class="court-stage-bg">' +
            seatsHTML +
            verdictOverlayHTML +
        '</div>' +
        '<div class="court-chat-box">' +
            '<div class="court-chat-title">💬 Стенограмма и чат заседания (открыт для участников и зрителей)</div>' +
            '<div id="courtChatMessagesBox" class="court-chat-messages">' + msgsHTML + '</div>' +
            (isGuestUser()
                ? '<div class="comment-form"><button type="button" class="comment-guest-btn" onclick="openAuthModal(\'register\')">🔐 Войдите, чтобы выступать в суде</button></div>'
                : '<div class="comment-form">' +
                    '<input type="text" id="courtChatInput" class="comment-input" placeholder="Сказать в зале суда..." maxlength="600" onkeydown="if(event.key===\'Enter\') sendCourtChatMessage(' + activeCase.id + ')">' +
                    '<button type="button" class="publish-btn" onclick="sendCourtChatMessage(' + activeCase.id + ')">Сказать</button>' +
                  '</div>') +
        '</div>';
}

// Точечная очистка истекших облачков реплик без перерисовки сцены и аватарок
setInterval(function () {
    const now = Date.now();
    document.querySelectorAll('.court-speech-bubble[data-expires]').forEach(function (el) {
        if (now >= Number(el.getAttribute('data-expires'))) {
            el.remove();
        }
    });
}, 1000);


if (typeof openTab === 'function') {
    const origOpenTabCourt = openTab;
    openTab = function (tabName, clickedButton) {
        origOpenTabCourt(tabName, clickedButton);
        if (tabName === 'court') renderCourtPage();
    };
}
