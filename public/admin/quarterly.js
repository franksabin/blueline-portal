// Quarterly section of the Compliance page. One checklist per quarter, kept on
// that quarter's "Quarterly compliance review" item (item.reviewChecks). Each
// step opens in turn: ticking it off closes it and opens the next one.
// Step keys and who may sign them are mirrored in worker.js (REVIEW_STEPS).
const QR_ITEM = /^Quarterly compliance review/i;
const QR_FILES_ITEM = /^Staff quarterly submissions/i;
const QR_FROM = '2027-01-01'; // earlier quarters were done the old way

let qrOpenStep = {};     // item id -> step the user opened ('' = all closed)
let qrOpenQuarter = {};  // item id -> true/false once the user has clicked

const qrIsReview = (it) => QR_ITEM.test(it.item) && String(it.dueDate) >= QR_FROM;

// The quarter being reviewed: named in the item, or the one before the due date.
function qrQuarter(it) {
  const [y, m] = String(it.dueDate).split('-').map(Number);
  const named = String(it.item).match(/\bQ([1-4])(?:\s+(\d{4}))?/);
  const q = named ? Number(named[1]) : (Math.floor((m - 1) / 3) || 4);
  const year = named && named[2] ? Number(named[2]) : (q > Math.ceil(m / 3) || (q === 4 && m <= 3) ? y - 1 : y);
  return { q, year, label: `Q${q} ${year}` };
}

function qrFilesItem(it) {
  return allItems.filter((x) => QR_FILES_ITEM.test(x.item))
    .map((x) => ({ x, gap: dayGap(x.dueDate, it.dueDate) }))
    .filter(({ gap }) => gap >= 0 && gap <= 45).sort((a, b) => a.gap - b.gap).map(({ x }) => x)[0] || null;
}

function qrSteps(it) {
  const q4 = qrQuarter(it).q === 4;
  const both = (k) => [{ key: `${k}Jenn`, who: 'Jennifer', label: 'Reviewed' }, { key: `${k}Frank`, who: 'Frank', label: 'Final sign-off', after: `${k}Jenn` }];
  return [
    { id: 'files', title: 'Files from Jenn', files: true, signs: [{ key: 'files', who: 'Jennifer', label: 'Files are in the folder' }],
      list: ['Client trade export and trade error file', 'Staff trade records and preclearance requests',
        q4 ? 'Quarterly and annual attestations, with holdings' : 'Quarterly attestations',
        'Billing file, agreements for the sampled accounts, and custodian fee debits', 'Email and text search results'] },
    { id: 'trades', title: 'Client trades', folder: 'Trade Review', signs: both('trades'),
      line: 'Prices, allocation, staff trading ahead of clients, errors and large trader limits.' },
    { id: 'staff', title: 'Staff trades and attestations', folder: 'Employee Trading', signs: both('staff'),
      line: q4 ? 'Personal trades, preclearance, attestations and annual holdings.' : 'Personal trades, preclearance and attestations.' },
    { id: 'fees', title: 'Client fees', folder: 'Billing', signs: both('fees'),
      line: 'A sample of fees recalculated against signed agreements.' },
    { id: 'messages', title: 'Email and texts', folder: 'Email Review', signs: both('messages'),
      line: 'Hits from the keyword search.' },
    { id: 'frankOwn', title: 'Frank’s own activity', signs: [{ key: 'frankOwn', who: 'Jennifer', label: 'Reviewed' }],
      line: 'Frank’s personal trades, attestation, email and texts. Only Jenn signs this.' },
  ];
}

// The signature on a line: {by, on, note} or null.
function qrSigned(it, key) {
  if (key === 'files') {
    const f = qrFilesItem(it);
    if (f) return isClosed(f) ? { by: f.completedBy, on: f.completedAt } : null;
  }
  return (it.reviewChecks || {})[key] || null;
}
const qrDone = (it, step) => step.signs.every((s) => qrSigned(it, s.key));
const qrTurn = (it, step) => { const s = step.signs.find((x) => !qrSigned(it, x.key)); return s ? s.who : ''; };

function qrFolder(it, step) {
  if (!step.folder || !folderBase) return '';
  const { q, year } = qrQuarter(it);
  const due = String(it.dueDate).slice(0, 4);
  const listed = String(it.folder || '').split(';').map((p) => p.trim()).find((p) => p.split('/').includes(step.folder));
  const path = listed || `_${due}/${step.folder}/${year} Q${q}`;
  return `<a class="qr-folder" href="${escapeHtml(folderBase + path.split('/').map(encodeURIComponent).join('/'))}" target="_blank" rel="noopener">Open folder</a>`;
}

function qrSignHtml(it, s) {
  const sig = qrSigned(it, s.key);
  const closed = isClosed(it);
  const mine = s.key === 'files' ? !!ME : ME === s.who;
  const waiting = s.after && !qrSigned(it, s.after);
  const off = closed || !mine || (waiting && !sig);
  const hint = sig ? `${escapeHtml(personName(sig.by))}, ${escapeHtml(fmtDay(sig.on))}` : waiting ? 'After Jenn' : '';
  return `<label class="qr-sign ${sig ? 'on' : ''} ${off ? 'off' : ''}">
    <input type="checkbox" data-id="${escapeHtml(it.id)}" data-key="${s.key}" ${sig ? 'checked' : ''} ${off ? 'disabled' : ''} />
    <span><strong>${escapeHtml(shortName(s.who))}</strong> ${escapeHtml(s.label.toLowerCase())}</span><em>${hint}</em>
  </label>${sig && sig.note ? `<p class="qr-note">${escapeHtml(sig.note)}</p>` : ''}`;
}

function qrStepHtml(it, step, open) {
  const done = qrDone(it, step);
  const turn = qrTurn(it, step);
  const canSign = !isClosed(it) && !step.files && step.signs.some((s) => s.who === ME && !qrSigned(it, s.key) && (!s.after || qrSigned(it, s.after)));
  return `<section class="qr-step ${done ? 'done' : ''} ${open ? 'open' : ''}">
    <button type="button" class="qr-step-head" data-id="${escapeHtml(it.id)}" data-step="${step.id}" aria-expanded="${open}">
      <span class="qr-mark">${done ? '&check;' : ''}</span><span class="qr-title">${escapeHtml(step.title)}</span>
      <span class="qr-state">${done ? 'Done' : step.signs.length > 1 && turn === 'Jennifer' ? 'Not signed yet' : `With ${escapeHtml(shortName(turn))}`}</span><span class="qr-chev"></span>
    </button>
    ${open ? `<div class="qr-body">
      ${step.line ? `<p>${escapeHtml(step.line)} ${qrFolder(it, step)}</p>` : ''}
      ${step.list ? `<ul>${step.list.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>` : ''}
      ${canSign ? '<textarea class="input qr-text" rows="2" maxlength="1000" aria-label="Exceptions or comments" placeholder="Exceptions or comments, if any. Write these before you check the box."></textarea>' : ''}
      ${step.signs.map((s) => qrSignHtml(it, s)).join('')}
    </div>` : ''}
  </section>`;
}

function qrQuarterHtml(it, current) {
  const steps = qrSteps(it);
  const { label } = qrQuarter(it);
  const closed = isClosed(it);
  const n = steps.filter((s) => qrDone(it, s)).length;
  const id = escapeHtml(it.id);
  const open = it.id in qrOpenQuarter ? qrOpenQuarter[it.id] : it.id === current;
  const nextStep = steps.find((s) => !qrDone(it, s));
  const openStep = it.id in qrOpenStep ? qrOpenStep[it.id] : (closed || !nextStep ? '' : nextStep.id);
  const d = dueBits(it);
  const sub = closed ? `Finished ${fmtDay(it.completedAt)}` : n || it.id === current ? `${n} of ${steps.length} done` : '';
  return `<div class="qr-q ${closed ? 'closed' : ''}">
    <button type="button" class="qr-q-head" data-id="${id}" aria-expanded="${open}">
      <span class="qr-q-name">${escapeHtml(label)}</span><span class="qr-q-sub">${escapeHtml(sub)}</span>
      <span class="qr-q-due ${d.overdue ? 'late' : ''}">${closed ? '' : escapeHtml(d.text)}</span><span class="qr-chev"></span>
    </button>
    ${open ? `<div class="qr-bar"><i style="width:${Math.round((closed ? 1 : n / steps.length) * 100)}%"></i></div>
      ${steps.map((s) => qrStepHtml(it, s, s.id === openStep)).join('')}
      <div class="qr-finish">
        <span>${closed ? `Closed by ${escapeHtml(personName(it.completedBy))}` : nextStep ? 'Check off every step to finish the quarter.' : ME === 'Frank' ? 'Every step is signed.' : 'Every step is signed. Frank finishes the quarter.'}</span>
        <button type="button" class="btn btn-ghost btn-small qr-print" data-id="${id}">Print record</button>
        ${closed || ME !== 'Frank' ? '' : `<button type="button" class="btn btn-primary btn-small qr-close" data-id="${id}" ${nextStep ? 'disabled' : ''}>Finish ${escapeHtml(label)}</button>`}
      </div>` : ''}
  </div>`;
}

function renderQuarterly() {
  const wrap = document.getElementById('qr-view');
  const list = allItems.filter(qrIsReview).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  if (!list.length) { wrap.innerHTML = '<p class="empty">No quarterly reviews yet. Add an item named “Quarterly compliance review (Q1 2027)”.</p>'; return; }
  const cur = list.find((it) => !isClosed(it)) || list[list.length - 1];
  // The current quarter first, then what is coming, then finished ones, newest first.
  const rest = list.filter((it) => it !== cur);
  const order = [cur, ...rest.filter((it) => !isClosed(it)), ...rest.filter(isClosed).reverse()];
  wrap.innerHTML = `${order.map((it) => qrQuarterHtml(it, cur.id)).join('')}`;
  const on = (sel, ev, fn) => wrap.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
  const refocus = (sel) => { const el = wrap.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
  on('.qr-q-head', 'click', (el) => {
    qrOpenQuarter[el.dataset.id] = el.getAttribute('aria-expanded') !== 'true';
    renderQuarterly(); refocus(`.qr-q-head[data-id="${el.dataset.id}"]`);
  });
  on('.qr-step-head', 'click', (el) => {
    qrOpenStep[el.dataset.id] = el.getAttribute('aria-expanded') === 'true' ? '' : el.dataset.step;
    renderQuarterly(); refocus(`.qr-step-head[data-id="${el.dataset.id}"][data-step="${el.dataset.step}"]`);
  });
  on('.qr-sign input', 'change', qrTick);
  on('.qr-close', 'click', async (el) => {
    const it = allItems.find((x) => x.id === el.dataset.id);
    if (await askConfirm(`Finish ${qrQuarter(it).label}? The sign-offs are locked after this.`, { okLabel: 'Finish' })) {
      delete qrOpenStep[it.id]; delete qrOpenQuarter[it.id];
      saveStep(el, { finishReview: true }, `${qrQuarter(it).label} is finished.`);
    }
  });
  on('.qr-print', 'click', (el) => qrPrint(allItems.find((x) => x.id === el.dataset.id)));
}

async function qrTick(box) {
  const it = allItems.find((x) => x.id === box.dataset.id);
  const key = box.dataset.key;
  const done = box.checked;
  const step = qrSteps(it).find((s) => s.signs.some((x) => x.key === key));
  const text = box.closest('.qr-body').querySelector('.qr-text');
  if (!done && !(await askConfirm(key.endsWith('Jenn') && qrSigned(it, key.replace(/Jenn$/, 'Frank'))
    ? 'Remove this sign-off? Frank’s final sign-off on this report is removed too.' : 'Remove this sign-off?', { okLabel: 'Remove' }))) { box.checked = true; return; }
  let ok;
  const files = key === 'files' && qrFilesItem(it);
  // Set before saving, because a save redraws the page. Once the whole step is
  // signed, forget the opened step so the next unfinished one opens.
  const was = qrOpenStep[it.id];
  if (done && step.signs.every((s) => s.key === key || qrSigned(it, s.key))) delete qrOpenStep[it.id];
  else qrOpenStep[it.id] = step.id;
  if (files) {
    const own = files.owner === ME && !files.reviewerRequired;
    box.dataset.id = files.id;
    ok = await saveStep(box, done
      ? (own ? { ownerCompleted: todayIso(), complete: true } : { complete: true, singleSignoff: true, singleSignoffReason: '' })
      : { complete: false, ownerCompleted: '' }, 'Saved.');
  } else {
    ok = await saveStep(box, { reviewStep: { key, done, note: text && done ? text.value.trim() : '' } }, 'Saved.');
  }
  if (!ok) { box.dataset.id = it.id; box.checked = !done; if (was === undefined) delete qrOpenStep[it.id]; else qrOpenStep[it.id] = was; }
}

// One page for the file: what was reviewed, who signed, when, and any comments.
function qrPrint(it) {
  const w = window.open('', '_blank');
  if (!w) { setStatus('Allow pop-ups for this site to print the record.'); return; }
  const cell = (s) => { const g = s && qrSigned(it, s.key); return !s ? '' : g ? `${escapeHtml(personName(g.by))}<br>${escapeHtml(fmtDay(g.on))}${g.note ? `<br><i>${escapeHtml(g.note)}</i>` : ''}` : '<b>Not signed</b>'; };
  const { label } = qrQuarter(it);
  w.document.write(`<!doctype html><title>${escapeHtml(label)} Quarterly Compliance Review</title>
    <style>body{font:11pt Cambria,Georgia,serif;color:#1b2a41;margin:.7in}h1{font-size:18pt;margin:0}table{width:100%;border-collapse:collapse;margin-top:18px}th{background:#1b365d;color:#fff;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}td,th{padding:8px;border-bottom:1px solid #ccd3dd;vertical-align:top}td+td{width:27%}span{color:#566}</style>
    <h1>${escapeHtml(label)} Quarterly Compliance Review</h1><p>BlueLine Advisors LLC. ${isClosed(it) ? `Finished ${escapeHtml(fmtDay(it.completedAt))}.` : '<b>In progress. Not final.</b>'}</p>
    <table><tr><th>Review</th><th>Jenn Young, Alternate CCO</th><th>Frank Sabin, CCO, final</th></tr>
    ${qrSteps(it).map((s) => `<tr><td><b>${escapeHtml(s.title)}</b><br><span>${escapeHtml(s.line || s.list.join('; '))}</span></td><td>${cell(s.signs.find((x) => x.who === 'Jennifer'))}</td><td>${cell(s.signs.find((x) => x.who === 'Frank'))}</td></tr>`).join('')}</table>`);
  w.document.close();
  w.focus(); w.print();
}

// ---------- Annual ----------
// The same checklist for the year. Its steps ARE the tracker's annual items, so
// nothing is signed twice: ticking here signs the item itself.
let anOpenStep = ''; let otAll = false; let anOpenYear = {}; let anShowDone = {};
const AN_MEMO = /year-end review|annual review memo/i;
const anIsItem = (it) => (it.frequency === 'Annual' || AN_MEMO.test(it.item)) && !QR_ITEM.test(it.item) && /^\d{4}-/.test(String(it.dueDate));
// The memo written early in a year closes out the year before.
const anYear = (it) => { const [y, m] = String(it.dueDate).split('-').map(Number); return AN_MEMO.test(it.item) && m <= 3 ? y - 1 : y; };

// "What to do" is stored as one paragraph: "Due Jun 30. 1) ... [R]. 2) ... [F]."
// Shown as a numbered list with the codes spelled out. Text that isn't numbered
// is shown as it is, and the saved text is never changed.
const AN_CODES = { R: 'Required by rule', F: 'Firm policy' };
function anCodes(text) {
  return escapeHtml(text).replace(/\s*\[([^\]]*)\]/g, (all, code) => {
    if (!/^[RF]\b/.test(code)) return all;
    const words = code.split(/;\s*/).map((c) => c.replace(/^([RF])\b\s*(.*)$/, (m, k, more) => AN_CODES[k] + (more && !/^for\b/.test(more) ? ': ' : ' ') + more).trim()).join('; ');
    return ` <span class="an-code">(${words})</span>`;
  });
}
function anWhatHtml(raw) {
  let text = String(raw || '').replace(/\s*Sign-off:\s*Owner, Date, Exceptions found, Action taken(, Reviewer)?\.?\s*/i, ' ').trim();
  if (!text) return '';
  let all = '';
  text = text.replace(/\s*All steps \[([RF])\]\./, (m, k) => { all = `Every step: ${AN_CODES[k].toLowerCase()}.`; return ''; });
  // Split on "1) ", "2) " only while the numbers run in order.
  const steps = []; let rest = text; let intro = null;
  for (let n = 1; ; n += 1) {
    const m = new RegExp(`(^|\\s)${n}\\)\\s+`).exec(rest);
    if (!m) { if (n === 1) return `<p>${anCodes(text)}</p>`; steps.push(rest.trim()); break; }
    const before = rest.slice(0, m.index).trim();
    if (n === 1) intro = before; else steps.push(before);
    rest = rest.slice(m.index + m[0].length);
  }
  // A sentence after the last step's code belongs to the item, not that step.
  let after = '';
  const tail = /^([\s\S]*?\[[RF][^\]]*\]\.)\s+([\s\S]+)$/.exec(steps[steps.length - 1]);
  if (tail) { steps[steps.length - 1] = tail[1]; after = tail[2]; }
  if (/^Due [A-Z][a-z]+ \d+\.?$/.test(intro)) intro = ''; // the row already shows the date
  const note = (t) => (t ? `<p class="an-note">${anCodes(t)}</p>` : '');
  return note([intro, all].filter(Boolean).join(' '))
    + `<ol class="an-steps">${steps.map((s) => `<li>${anCodes(s)}</li>`).join('')}</ol>` + note(after);
}

function anSignHtml(it, role) {
  const who = it[role];
  const on = it[`${role}Completed`];
  const waiting = role === 'reviewer' && !it.ownerCompleted;
  const off = ME !== who || waiting && !on;
  return `<label class="qr-sign ${on ? 'on' : ''} ${off ? 'off' : ''}">
    <input type="checkbox" data-id="${escapeHtml(it.id)}" data-role="${role}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''} />
    <span><strong>${escapeHtml(shortName(who))}</strong> ${role === 'owner' ? 'done' : 'reviewed'}</span>
    <em>${on ? `${escapeHtml(personName(it[`${role}CompletedBy`]) || shortName(who))}, ${escapeHtml(fmtDay(on))}` : waiting ? `After ${escapeHtml(shortName(it.owner))}` : ''}</em></label>`;
}

function anStepHtml(it, open) {
  const done = isClosed(it);
  const d = dueBits(it);
  const id = escapeHtml(it.id);
  const links = folderLinks(it);
  return `<section class="qr-step ${done ? 'done' : ''} ${open ? 'open' : ''}">
    <button type="button" class="qr-step-head" data-id="${id}" aria-expanded="${open}">
      <span class="qr-mark">${done ? '&check;' : ''}</span><span class="qr-title" title="${escapeHtml(it.item).replace(/"/g, '&quot;')}">${escapeHtml(shortItem(it.item))}${it.requirement === 'Required' ? '' : ' <span class="an-code">(optional)</span>'}</span>
      <span class="qr-state ${d.overdue ? 'late' : ''}">${done ? 'Done' : `${escapeHtml(d.text)} · ${escapeHtml(shortName(turnOf(it)))}`}</span><span class="qr-chev"></span>
    </button>
    ${open ? `<div class="qr-body">${anWhatHtml(it.whatToDo)}${links ? `<p>${links}</p>` : ''}
      ${anSignHtml(it, 'owner')}${it.reviewerRequired ? anSignHtml(it, 'reviewer') : ''}
      <button type="button" class="cmp-back an-details" data-id="${id}">Details and notes</button></div>` : ''}
  </section>`;
}

function renderAnnual() {
  renderOther();
  const wrap = document.getElementById('an-view');
  const years = {};
  allItems.filter(anIsItem).forEach((it) => { (years[anYear(it)] ||= []).push(it); });
  const keys = Object.keys(years).sort();
  if (!keys.length) { wrap.innerHTML = '<p class="empty">No annual items yet.</p>'; return; }
  const cur = keys.find((y) => years[y].some((it) => !isClosed(it))) || keys[keys.length - 1];
  const order = [cur, ...keys.filter((y) => y > cur), ...keys.filter((y) => y < cur).reverse()];
  wrap.innerHTML = order.map((y) => {
    // By due date, with the year-end memo last because it sums up the rest.
    const list = years[y].slice().sort((a, b) => AN_MEMO.test(a.item) - AN_MEMO.test(b.item) || String(a.dueDate).localeCompare(String(b.dueDate)));
    const todo = list.filter((it) => !isClosed(it));
    const done = list.filter(isClosed);
    const late = todo.filter((it) => dueBits(it).overdue).length;
    const open = y in anOpenYear ? anOpenYear[y] : todo.length > 0;
    const openId = anOpenStep;
    return `<div class="qr-q ${todo.length ? '' : 'closed'}">
      <button type="button" class="qr-q-head" data-year="${y}" aria-expanded="${open}">
        <span class="qr-q-name">${y}</span><span class="qr-q-sub">${done.length} of ${list.length} done</span>
        <span class="qr-q-due ${late ? 'late' : ''}">${late ? `${late} overdue` : ''}</span><span class="qr-chev"></span></button>
      ${open ? `<div class="qr-bar"><i style="width:${Math.round(done.length / list.length * 100)}%"></i></div>
        ${todo.map((it) => anStepHtml(it, it.id === openId)).join('')}
        ${done.length ? `<button type="button" class="qr-step-head an-done" data-year="${y}" aria-expanded="${!!anShowDone[y]}"><span class="qr-title">${done.length} done</span><span class="qr-state"></span><span class="qr-chev"></span></button>
          ${anShowDone[y] ? done.map((it) => anStepHtml(it, it.id === openId)).join('') : ''}` : ''}` : ''}
    </div>`;
  }).join('');
  const on = (sel, ev, fn) => wrap.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
  const isOpen = (el) => el.getAttribute('aria-expanded') === 'true';
  on('.qr-q-head', 'click', (el) => { anOpenYear[el.dataset.year] = !isOpen(el); renderAnnual(); });
  on('.an-done', 'click', (el) => { anShowDone[el.dataset.year] = !isOpen(el); renderAnnual(); });
  on('.qr-step-head[data-id]', 'click', (el) => {
    anOpenStep = isOpen(el) ? '' : el.dataset.id; renderAnnual();
    const again = wrap.querySelector(`.qr-step-head[data-id="${CSS.escape(el.dataset.id)}"]`); if (again) again.focus({ preventScroll: true });
  });
  on('.an-details', 'click', (el) => openDrawerEdit(el.dataset.id));
  on('.qr-sign input', 'change', anTick);
}

async function anTick(box) {
  const it = allItems.find((x) => x.id === box.dataset.id);
  const { role } = box.dataset;
  const done = box.checked;
  if (!done && !(await askConfirm('Remove this sign-off?', { okLabel: 'Remove' }))) { box.checked = true; return; }
  const was = anOpenStep;
  const closes = done && (role === 'reviewer' || !it.reviewerRequired);
  // A finished item closes and the next unfinished one opens.
  if (closes) {
    const heads = [...box.closest('#an-view, #ot-view').querySelectorAll('.qr-step:not(.done) .qr-step-head[data-id]')].map((h) => h.dataset.id);
    anOpenStep = heads[heads.indexOf(it.id) + 1] || '';
  } else anOpenStep = it.id;
  const body = { [`${role}Completed`]: done ? todayIso() : '' };
  if (closes) body.complete = true;
  if (!done && role === 'owner' && it.reviewerRequired) body.reviewerCompleted = ''; // the review relied on it
  if (!done && isClosed(it)) body.complete = false;
  if (!(await saveStep(box, body, 'Saved.'))) { box.checked = !done; anOpenStep = was; }
}

// ---------- Other items ----------
// Whatever isn't in the quarterly or annual process: one-time work, Form 13F
// and the optional items. A repeating item shows its next date only, until
// "later dates" is opened. Staff submissions are the "Files from Jenn" step.
const otIsItem = (it) => !isClosed(it) && !qrIsReview(it) && !anIsItem(it) && !(QR_FILES_ITEM.test(it.item) && String(it.dueDate) >= QR_FROM);
const otKind = (it) => shortItem(it.item).replace(/\s*\(Q[1-4][^)]*\)\s*$/, '');

function renderOther() {
  const wrap = document.getElementById('ot-view');
  const list = allItems.filter(otIsItem).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || String(a.item).localeCompare(String(b.item)));
  if (!list.length) { wrap.innerHTML = '<p class="empty">Nothing else is open.</p>'; return; }
  const seen = new Set();
  const next = list.filter((it) => dueBits(it).overdue || (!seen.has(otKind(it)) && seen.add(otKind(it))));
  const later = list.length - next.length;
  const shown = otAll ? list : next;
  wrap.innerHTML = `<div class="qr-q">${shown.map((it) => anStepHtml(it, it.id === anOpenStep)).join('')}
    ${later ? `<button type="button" class="qr-step-head an-done" id="ot-later" aria-expanded="${otAll}"><span class="qr-title">${otAll ? 'Hide' : 'Show'} ${later} later date${later === 1 ? '' : 's'}</span><span class="qr-state"></span><span class="qr-chev"></span></button>` : ''}</div>`;
  const on = (sel, ev, fn) => wrap.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
  on('#ot-later', 'click', () => { otAll = !otAll; renderOther(); });
  on('.qr-step-head[data-id]', 'click', (el) => {
    anOpenStep = el.getAttribute('aria-expanded') === 'true' ? '' : el.dataset.id; renderAnnual();
    const again = wrap.querySelector(`.qr-step-head[data-id="${CSS.escape(el.dataset.id)}"]`); if (again) again.focus({ preventScroll: true });
  });
  on('.an-details', 'click', (el) => openDrawerEdit(el.dataset.id));
  on('.qr-sign input', 'change', anTick);
}

// From "Next up": open the item where it sits on the page and scroll to it.
function showOnChecklist(id) {
  const it = allItems.find((x) => x.id === id);
  if (!it) return false;
  let review = qrIsReview(it) ? it : null;
  if (!review && QR_FILES_ITEM.test(it.item)) review = allItems.find((x) => qrIsReview(x) && qrFilesItem(x) === it) || null;
  if (review) { qrOpenQuarter[review.id] = true; if (review !== it) qrOpenStep[review.id] = 'files'; }
  else { anOpenStep = id; if (anIsItem(it)) anOpenYear[anYear(it)] = true; }
  render();
  const at = document.querySelector(review ? `.qr-q-head[data-id="${CSS.escape(review.id)}"]` : `#home-view .qr-step-head[data-id="${CSS.escape(id)}"]`);
  if (!at) return false;
  at.scrollIntoView({ behavior: 'smooth', block: 'center' });
  at.focus({ preventScroll: true });
  return true;
}
