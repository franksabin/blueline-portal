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

// Jenn provides the data, Frank runs each report and Jenn reviews it, Frank signs
// off on all of them, and Jenn signs off on whatever concerns Frank himself.
const QR_REPORTS = ['trades', 'staff', 'fees', 'messages', 'marketing'];
// What Jenn provides. Each line is checked off on its own.
const qrData = (q4) => [
  { key: 'dataAttest', label: q4 ? 'Attestations: every quarterly and annual reply received and saved' : 'Attestations: quarterly email sent within five business days after quarter-end, every reply received and saved', folder: 'Employee Attestation' },
  { key: 'dataStaff', label: 'Staff trades: Tamarac export for each access person, statements for any account not covered, and preclearance requests', folder: 'Employee Trading' },
  { key: 'dataTrades', label: 'Client trades: Schwab and Betterment blotters and the trade error file', folder: 'Trade Review' },
  { key: 'dataFees', label: 'Client fees: billing file, sampled agreements and custodian fee debits', folder: 'Billing' },
  { key: 'dataMessages', label: 'Email and texts: keyword search results', folder: 'Email Review' },
  { key: 'dataMarketing', label: 'Marketing: website changes, posts, emails and presentations used this quarter, with approvals', folder: 'Marketing Materials Review' },
  { key: 'dataWeb', label: 'Website backup: dated copy of the live site', folder: 'Marketing Materials Review' },
  { key: 'dataChanges', label: 'Changes: staff list, complaints and incidents, or none', folder: '' },
].map((d) => ({ ...d, who: 'Jennifer' }));
function qrSteps(it) {
  const q4 = qrQuarter(it).q === 4;
  const report = (id, title, folder, list) => ({ id, title, folder, line: 'Check:', list, signs: [
    { key: `${id}Run`, who: 'Frank', label: 'Ran the report' },
    { key: `${id}Jenn`, who: 'Jennifer', label: 'Reviewed it', needs: [`${id}Run`], wait: 'After Frank runs it' }] });
  const reviewed = QR_REPORTS.map((r) => `${r}Jenn`);
  return [
    { id: 'files', title: 'Data from Jenn', files: true, checks: qrData(q4), signs: [{ key: 'files', who: 'Jennifer', label: 'Sent everything to Frank', needs: qrData(q4).map((d) => d.key), wait: 'After every line is checked' }] },
    report('trades', 'Client trades', 'Trade Review', [
      'Execution prices and costs, allocation of aggregated trades, and trade errors',
      'Front-running or preferential treatment',
      'Trades Jenn entered',
      'Large trader limits: no day reached 2 million shares or $20 million, and no month reached 20 million shares or $200 million. If one did, file Form 13H within 10 days']),
    report('staff', 'Staff trades and attestations', 'Employee Trading', [
      'Trade data or statements are in for every access person’s accounts',
      'No personal trading ahead of clients, and any IPO or private investment was precleared',
      'Every attestation reply is in, and each exception was followed up',
      ...(q4 ? ['Every holdings confirmation, annual attestation and Code acknowledgment is in, and the access person list is current'] : [])]),
    report('fees', 'Client fees', 'Billing', [
      'A sample of fees recalculated against signed agreements: rates, valuation, household breakpoints and refunds on termination',
      'Fees match Form ADV, and consent or notice is on file for any fee change']),
    report('messages', 'Email and texts', 'Email Review', ['Every keyword search hit reviewed, and the results saved']),
    report('marketing', 'Marketing', 'Marketing Materials Review', ['A sample was approved before use', 'Claims can be supported, and required disclosures are included']),
    { id: 'finalFrank', title: 'Frank’s final sign-off', signs: [{ key: 'finalFrank', who: 'Frank', label: 'Final sign-off on all five reports', needs: reviewed, wait: 'After Jenn reviews all five' }],
      line: 'Confirm Jenn’s comments are resolved. Log each material exception with a responsible person and a target date. Then sign once for all five reports.' },
    { id: 'frankOwn', title: 'Jenn’s report and sign-off', signs: [{ key: 'frankOwn', who: 'Jennifer', label: 'Signed off on Frank’s reports and items', needs: [...reviewed, 'finalFrank'], wait: 'After Frank’s final sign-off' }],
      line: 'Review Frank’s items in the five reports and note any exceptions:',
      list: ['Client trades Frank placed or directed', 'Frank’s personal trades and preclearance', 'Frank’s attestation replies, including gifts and outside activities', 'Frank’s email and texts'] },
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
// The data lines each report is built from.
const QR_FEEDS = { trades: ['dataTrades'], staff: ['dataStaff', 'dataAttest', 'dataChanges'], fees: ['dataFees'], messages: ['dataMessages'], marketing: ['dataMarketing', 'dataWeb'] };
const qrReady = (it, s) => (s.needs || []).every((k) => qrSigned(it, k));
const qrDone = (it, step) => step.signs.every((s) => qrSigned(it, s.key));

function qrFolder(it, step) {
  if (!step.folder || !folderBase) return '';
  const { q, year } = qrQuarter(it);
  const due = String(it.dueDate).slice(0, 4);
  const listed = String(it.folder || '').split(';').map((p) => p.trim()).find((p) => p.split('/').includes(step.folder));
  const path = listed || `_${due}/${step.folder}${step.folder === 'Marketing Materials Review' ? '' : `/${year} Q${q}`}`;
  return `<a class="qr-folder" href="${escapeHtml(folderBase + path.split('/').map(encodeURIComponent).join('/'))}" target="_blank" rel="noopener">Open folder</a>`;
}

function qrSignHtml(it, s) {
  const sig = qrSigned(it, s.key);
  const closed = isClosed(it);
  const mine = s.key === 'files' ? !!ME : ME === s.who;
  const waiting = !qrReady(it, s);
  const off = closed || !mine || (waiting && !sig);
  const hint = sig ? `${escapeHtml(personName(sig.by))}, ${escapeHtml(fmtDay(sig.on))}` : waiting ? s.wait : '';
  return `<label class="qr-sign ${sig ? 'on' : ''} ${off ? 'off' : ''}">
    <input type="checkbox" data-id="${escapeHtml(it.id)}" data-key="${s.key}" ${sig ? 'checked' : ''} ${off ? 'disabled' : ''} />
    <span><strong>${escapeHtml(shortName(s.who))}</strong> ${escapeHtml(s.label.charAt(0).toLowerCase() + s.label.slice(1))}</span><em>${hint}</em>
  </label>${sig && sig.note ? `<p class="qr-note">${escapeHtml(sig.note)}</p>` : ''}`;
}

// One line of Jenn's data checklist. Locked once she has sent everything.
function qrCheckHtml(it, c) {
  const sig = qrSigned(it, c.key);
  const off = isClosed(it) || ME !== c.who || !!qrSigned(it, 'files');
  return `<div class="qr-line ${sig ? 'on' : ''}"><label><input type="checkbox" data-id="${escapeHtml(it.id)}" data-key="${c.key}" ${sig ? 'checked' : ''} ${off ? 'disabled' : ''} />
    <span>${escapeHtml(c.label)}</span></label>${sig ? `<em>${escapeHtml(fmtDay(sig.on))}</em>` : qrFolder(it, c)}</div>`;
}
const qrDataHtml = (it, step) => `<div class="qr-lines">${step.checks.map((c) => qrCheckHtml(it, c)).join('')}</div>`;

// One box in the grid. Highlighted when that person can sign it now.
function qrBoxHtml(it, s, name, fed) {
  const sig = qrSigned(it, s.key);
  const ready = qrReady(it, s);
  const off = isClosed(it) || ME !== s.who || (!ready && !sig);
  if (sig && off) return `<span class="qg-c off" title="${escapeHtml(`${personName(sig.by)}, ${fmtDay(sig.on)}`)}"><b class="qg-ok" role="img" aria-label="${escapeHtml(`${shortName(s.who)} signed: ${name}`)}">&check;</b><em>${escapeHtml(fmtDay(sig.on).replace(/, \d{4}$/, ''))}</em></span>`;
  return `<label class="qg-c ${sig ? 'on' : ''} ${off ? 'off' : ''} ${!off && !sig && fed ? 'now' : ''}" title="${escapeHtml(sig ? `${personName(sig.by)}, ${fmtDay(sig.on)}` : ready ? '' : s.wait || '')}">
    <input type="checkbox" aria-label="${escapeHtml(`${shortName(s.who)}: ${name}`)}" data-id="${escapeHtml(it.id)}" data-key="${s.key}" ${sig ? 'checked' : ''} ${off ? 'disabled' : ''} />
    ${sig ? `<em>${escapeHtml(fmtDay(sig.on).replace(/, \d{4}$/, ''))}</em>` : ''}</label>`;
}

// One row of the grid. Clicking the name shows what to check and a comment box.
function qrRowHtml(it, row, openId) {
  const open = row.id === openId;
  const signs = row.steps.flatMap((s) => s.signs);
  const fed = row.feeds ? row.feeds.every((k) => qrSigned(it, k)) : null;
  const canSign = !isClosed(it) && signs.some((s) => s.who === ME && !qrSigned(it, s.key) && qrReady(it, s));
  const notes = signs.map((s) => [s, qrSigned(it, s.key)]).filter(([, g]) => g && g.note);
  return `<div class="qg-item ${row.feeds ? '' : 'final'}">
    <div class="qg-row">
      <button type="button" class="qr-step-head qg-name" data-id="${escapeHtml(it.id)}" data-step="${row.id}" aria-expanded="${open}"><span>${escapeHtml(row.title)}</span><span class="qr-chev"></span></button>
      <span class="qg-d ${fed ? 'in' : ''}">${row.feeds ? (fed ? 'In' : 'Not in') : ''}</span>
      ${['Frank', 'Jennifer'].map((w) => qrBoxHtml(it, signs.find((s) => s.who === w), row.title, fed !== false)).join('')}
    </div>
    ${notes.map(([s, g]) => `<p class="qr-note"><strong>${escapeHtml(shortName(s.who))}:</strong> ${escapeHtml(g.note)}</p>`).join('')}
    ${open ? `<div class="qg-more">
      ${row.steps.map((s) => `${s.line ? `<p>${row.feeds ? '' : `<strong>${s.signs[0].who === 'Frank' ? 'Frank' : 'Jenn'}:</strong> `}${escapeHtml(s.line)} ${qrFolder(it, s)}</p>` : ''}${s.list ? `<ul>${s.list.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>` : ''}`).join('')}
      ${canSign ? '<textarea class="input qr-text" rows="2" maxlength="1000" aria-label="Comments" placeholder="Comments, if any. Write them before you check your box."></textarea>' : ''}
      ${row.feeds ? '' : `<button type="button" class="btn btn-ghost btn-small qr-jenn" data-id="${escapeHtml(it.id)}">Print Jenn’s report</button>`}
    </div>` : ''}
  </div>`;
}


function qrQuarterHtml(it, current) {
  const all = qrSteps(it);
  const data = all[0];
  const rows = [...all.filter((s) => QR_REPORTS.includes(s.id)).map((s) => ({ id: s.id, title: s.title, steps: [s], feeds: QR_FEEDS[s.id] })),
    { id: 'final', title: 'Final sign-off', steps: all.filter((s) => s.id === 'finalFrank' || s.id === 'frankOwn') }];
  const closed = isClosed(it);
  const n = rows.filter((x) => x.steps.every((s) => qrDone(it, s))).length;
  const got = data.checks.filter((c) => qrSigned(it, c.key)).length;
  const ready = n === rows.length && qrDone(it, data);
  const id = escapeHtml(it.id);
  const open = it.id in qrOpenQuarter ? qrOpenQuarter[it.id] : it.id === current;
  const d = dueBits(it);
  const sub = closed ? `Finished ${fmtDay(it.completedAt)}` : `${n} of ${rows.length} done`;
  return `<div class="qr-q ${closed ? 'closed' : ''}">
    <button type="button" class="qr-q-head" data-id="${id}" aria-expanded="${open}">
      <span class="qr-q-name">Quarterly review covering ${escapeHtml(qrQuarter(it).label)}</span><span class="qr-q-sub">${escapeHtml(sub)}</span>
      <span class="qr-q-due ${d.overdue ? 'late' : ''}">${closed ? '' : escapeHtml(d.text)}</span><span class="qr-chev"></span>
    </button>
    ${open ? `<div class="qg">
      <div class="qg-row qg-head"><span>Report</span><span>Jenn’s data</span><span>Frank ran it</span><span>Jenn reviewed</span></div>
      ${rows.map((x) => qrRowHtml(it, x, qrOpenStep[it.id])).join('')}</div>
      ${qrFilesItem(it) ? '' : `<div class="qr-body">${qrDataHtml(it, data)}${data.signs.map((s) => qrSignHtml(it, s)).join('')}</div>`}
      <div class="qr-finish">
        <span>${closed ? `Closed by ${escapeHtml(personName(it.completedBy))}` : ready ? 'Every box is signed.' : got < data.checks.length ? `Jenn’s data: ${got} of ${data.checks.length} in.` : 'Click a report to see what to check or add a comment.'}</span>
        <button type="button" class="btn btn-ghost btn-small qr-print" data-id="${id}">Print record</button>
        ${closed || !ME ? '' : `<button type="button" class="btn btn-primary btn-small qr-close" data-id="${id}" ${ready ? '' : 'disabled'}>Finish review</button>`}
      </div>` : ''}
  </div>`;
}

function qrWire(wrap) {
  const on = (sel, ev, fn) => wrap.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
  const refocus = (sel) => { const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
  on('.qr-q-head', 'click', (el) => {
    qrOpenQuarter[el.dataset.id] = el.getAttribute('aria-expanded') !== 'true';
    renderHome(); refocus(`.qr-q-head[data-id="${el.dataset.id}"]`);
  });
  on('.qr-step-head[data-step]', 'click', (el) => {
    qrOpenStep[el.dataset.id] = el.getAttribute('aria-expanded') === 'true' ? '' : el.dataset.step;
    renderHome(); refocus(`.qr-step-head[data-id="${el.dataset.id}"][data-step="${el.dataset.step}"]`);
  });
  on('.qr-body input[data-key], .qg input[data-key]', 'change', qrTick);
  on('.qr-close', 'click', async (el) => {
    const it = allItems.find((x) => x.id === el.dataset.id);
    if (await askConfirm(`Finish the review covering ${qrQuarter(it).label}? The sign-offs are locked after this.`, { okLabel: 'Finish' })) {
      delete qrOpenStep[it.id]; delete qrOpenQuarter[it.id];
      saveStep(el, { finishReview: true }, `The review covering ${qrQuarter(it).label} is finished.`);
    }
  });
  on('.qr-print', 'click', (el) => qrPrint(allItems.find((x) => x.id === el.dataset.id)));
  on('.qr-jenn', 'click', (el) => qrPrintJenn(allItems.find((x) => x.id === el.dataset.id)));
}

async function qrTick(box) {
  const it = allItems.find((x) => x.id === box.dataset.id);
  const key = box.dataset.key;
  const done = box.checked;
  const step = qrSteps(it).find((s) => [...s.signs, ...(s.checks || [])].some((x) => x.key === key));
  const text = box.closest('.qr-body, .qg-item').querySelector('.qr-text');
  if (!done && !(await askConfirm(qrSteps(it).some((x) => x.signs.some((s) => (s.needs || []).includes(key) && qrSigned(it, s.key)))
    ? 'Remove this sign-off? Later sign-offs that relied on it are removed too.' : 'Remove this sign-off?', { okLabel: 'Remove' }))) { box.checked = true; return; }
  let ok;
  // The same checklist also shows under Jenn's name; keep that row open too.
  const row = box.closest('.an-list') && box.closest('.qr-step').querySelector('.qr-step-head').dataset.id;
  const wasRow = anOpenStep;
  if (row) anOpenStep = row;
  const files = key === 'files' && qrFilesItem(it);
  const was = qrOpenStep[it.id];
  if (files) {
    const own = files.owner === ME && !files.reviewerRequired;
    box.dataset.id = files.id;
    ok = await saveStep(box, done
      ? (own ? { ownerCompleted: todayIso(), complete: true } : { complete: true, singleSignoff: true, singleSignoffReason: '' })
      : { complete: false, ownerCompleted: '' }, 'Saved.');
  } else {
    ok = await saveStep(box, { reviewStep: { key, done, note: text && done ? text.value.trim() : '' } }, 'Saved.');
  }
  if (!ok) { box.dataset.id = it.id; box.checked = !done; anOpenStep = wasRow; if (was === undefined) delete qrOpenStep[it.id]; else qrOpenStep[it.id] = was; }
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
    <table><tr><th>Step</th><th>Frank Sabin, CCO</th><th>Jenn Young, Alternate CCO</th></tr>
    ${qrSteps(it).map((s) => `<tr><td><b>${escapeHtml(s.title)}</b><br><span>${escapeHtml([s.line, (s.list || (s.checks || []).map((c) => c.label)).join('; ')].filter(Boolean).join(' '))}</span></td><td>${cell(s.signs.find((x) => x.who === 'Frank'))}</td><td>${cell(s.signs.find((x) => x.who === 'Jennifer'))}</td></tr>`).join('')}</table>`);
  w.document.close();
  w.focus(); w.print();
}

// Jenn's own report: her comments on each of Frank's reports, the items of his
// she reviewed, and her sign-off. Built from what she already entered.
function qrPrintJenn(it) {
  const w = window.open('', '_blank');
  if (!w) { setStatus('Allow pop-ups for this site to print the report.'); return; }
  const { label } = qrQuarter(it);
  const steps = qrSteps(it);
  const day = (g) => (g ? escapeHtml(fmtDay(g.on)) : '<b>Not yet</b>');
  const own = steps.find((s) => s.id === 'frankOwn');
  const sig = qrSigned(it, 'frankOwn');
  const files = qrSigned(it, 'files');
  w.document.write(`<!doctype html><title>${escapeHtml(label)} Alternate CCO Report</title>
    <style>body{font:11pt Cambria,Georgia,serif;color:#1b2a41;margin:.7in}h1{font-size:18pt;margin:0}h2{font-size:13pt;margin:22px 0 6px;color:#1b365d}table{width:100%;border-collapse:collapse}th{background:#1b365d;color:#fff;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}td,th{padding:8px;border-bottom:1px solid #ccd3dd;vertical-align:top}td:nth-child(2),td:nth-child(3){width:17%}td:nth-child(4){width:36%}</style>
    <h1>${escapeHtml(label)} Alternate CCO Report</h1><p>BlueLine Advisors LLC. Prepared by Jennifer Young, Alternate CCO. ${sig ? '' : '<b>In progress. Not signed.</b>'}</p>
    <p>Data provided: ${day(files)}</p>
    <h2>Review of the CCO’s reports</h2>
    <table><tr><th>Report</th><th>Run by Frank</th><th>Reviewed by Jenn</th><th>Jenn’s comments</th></tr>
    ${steps.filter((s) => QR_REPORTS.includes(s.id)).map((s) => { const g = qrSigned(it, `${s.id}Jenn`); return `<tr><td>${escapeHtml(s.title)}</td><td>${day(qrSigned(it, `${s.id}Run`))}</td><td>${day(g)}</td><td>${g ? escapeHtml(g.note || 'None') : ''}</td></tr>`; }).join('')}</table>
    <h2>Review of the CCO’s own items</h2><ul>${own.list.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
    <p><b>Exceptions or comments:</b> ${sig ? escapeHtml(sig.note || 'None') : ''}</p>
    <h2>Sign-off</h2><p>${sig ? `Signed by Jennifer Young, Alternate CCO (${escapeHtml(sig.by)}), ${escapeHtml(fmtDay(sig.on))}.` : '<b>Not signed</b>'}</p>`);
  w.document.close();
  w.focus(); w.print();
}

// ---------- Annual ----------
// The same checklist for the year. Its steps ARE the tracker's annual items, so
// nothing is signed twice: ticking here signs the item itself.
let anOpenStep = '';
const AN_MEMO = /year-end review|annual review memo/i;
const anIsItem = (it) => (it.frequency === 'Annual' || AN_MEMO.test(it.item)) && !QR_ITEM.test(it.item) && /^\d{4}-/.test(String(it.dueDate));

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
  // Split on "1) " or "1. " only while the numbers run in order. "1."
  // must start a sentence, so "by Jan 1. Then" is not a step.
  const steps = []; let rest = text; let intro = null;
  for (let n = 1; ; n += 1) {
    const m = new RegExp(`(?:(?:^|\\s)${n}\\)|(?<=^|[.:;\\]]\\s)${n}\\.)\\s+`).exec(rest);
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
  // Jenn's quarterly data row is step 1 of that quarter's review: same boxes.
  const review = QR_FILES_ITEM.test(it.item) && allItems.find((x) => qrIsReview(x) && qrFilesItem(x) === it);
  const data = review && qrSteps(review)[0];
  const got = review ? data.checks.filter((c) => qrSigned(review, c.key)).length : 0;
  return `<section class="qr-step ${done ? 'done' : ''} ${open ? 'open' : ''}">
    <button type="button" class="qr-step-head" data-id="${id}" aria-expanded="${open}">
      <span class="qr-mark">${done ? '&check;' : ''}</span><span class="qr-title" title="${escapeHtml(it.item).replace(/"/g, '&quot;')}">${escapeHtml(shortItem(it.item, it.dueDate))}${it.requirement === 'Required' ? '' : ' <span class="an-code">(optional)</span>'}${review && !done ? ` <span class="an-code">${got} of ${data.checks.length}</span>` : ''}</span>
      <span class="qr-state ${d.overdue ? 'late' : ''}">${done ? 'Done' : `${escapeHtml(d.text)} · ${escapeHtml(anWho(it))}`}</span><span class="qr-chev"></span>
    </button>
    ${open ? `<div class="qr-body">${review ? `${qrDataHtml(review, data)}${data.signs.map((s) => qrSignHtml(review, s)).join('')}` : `${anWhatHtml(it.whatToDo)}${links ? `<p>${links}</p>` : ''}
      ${anSignHtml(it, 'owner')}${it.reviewerRequired ? anSignHtml(it, 'reviewer') : ''}`}
      <button type="button" class="cmp-back an-details" data-id="${id}">Details and notes</button></div>` : ''}
  </section>`;
}

// One plain list, by due date.
function anListHtml(list) {
  return `<div class="qr-q an-list">${list.map((it) => anStepHtml(it, it.id === anOpenStep)).join('')}</div>`;
}
function anWire(wrap) {
  const on = (sel, ev, fn) => wrap.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
  on('.qr-step-head[data-id]:not([data-step])', 'click', (el) => {
    anOpenStep = el.getAttribute('aria-expanded') === 'true' ? '' : el.dataset.id;
    renderHome();
    const again = document.querySelector(`#home-view .qr-step-head[data-id="${CSS.escape(el.dataset.id)}"]:not([data-step])`); if (again) again.focus({ preventScroll: true });
  });
  on('.an-details', 'click', (el) => openDrawerEdit(el.dataset.id));
  on('.qr-sign input[data-role]', 'change', anTick);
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
    const heads = [...box.closest('.an-list').querySelectorAll('.qr-step:not(.done) .qr-step-head[data-id]')].map((h) => h.dataset.id);
    anOpenStep = heads[heads.indexOf(it.id) + 1] || '';
  } else anOpenStep = it.id;
  const body = { [`${role}Completed`]: done ? todayIso() : '' };
  if (closes) body.complete = true;
  if (!done && role === 'owner' && it.reviewerRequired) body.reviewerCompleted = ''; // the review relied on it
  if (!done && isClosed(it)) body.complete = false;
  if (!(await saveStep(box, body, 'Saved.'))) { box.checked = !done; anOpenStep = was; }
}

// ---------- The page ----------
// One dropdown per quarter work is DUE in, and one for year-end (December).
// Inside each, the work is grouped by its owner. Optional items
// are labeled. Overdue work moves into the first
// open period.
let pdOpen = {}; let pdDone = {};
const PD_MONTHS = { 1: 'January to March', 2: 'April to June', 3: 'July to September', 4: 'October and November', 5: 'in December' };

function pdOf(it) { // "2027-1" ... "2027-4", "2027-5" for year-end
  const [y, m] = String(it.dueDate || '').split('-').map(Number);
  return !y || !m ? '' : `${y}-${m === 12 ? 5 : Math.ceil(m / 3)}`;
}
// "Due January to March 2027", "Covering Q4 2026": Q only ever means the quarter covered.
const pdName = (key) => { const [y, n] = key.split('-'); return `Due ${PD_MONTHS[n]} ${y}`; };
const pdCovers = (key) => { const [y, n] = key.split('-').map(Number); return n === 5 ? 'Year-end' : `Covering Q${n === 1 ? 4 : n - 1} ${n === 1 ? y - 1 : y}`; };
const pdSort = (a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || String(a.item).localeCompare(String(b.item));

function anWho(it) {
  const stage = stageOf(it);
  if (stage === 'review') return `${shortName(it.reviewer)} to review`;
  return shortName(turnOf(it)) + (stage === 'todo' && it.reviewerRequired && it.reviewer !== turnOf(it) ? `, then ${shortName(it.reviewer)}` : '');
}

function pdHtml(key, list, open) {
  const todo = list.filter((it) => !isClosed(it));
  const done = list.filter(isClosed);
  const rows = (items) => (items.some((it) => !qrIsReview(it)) ? anListHtml(items.filter((it) => !qrIsReview(it))) : '')
    + items.filter(qrIsReview).map((it) => qrQuarterHtml(it, '')).join('');
  const group = (label, items) => (items.length ? `<h3 class="hv-h">${label}</h3>${rows(items)}` : '');
  const soon = todo.find((it) => !dueBits(it).overdue);
  const next = soon ? `Next due ${dueBits(soon).text.replace(/^Due (?=[A-Z])/, '')}` : '';
  return `<div class="pd">
    <button type="button" class="pd-head" data-pd="${key}" aria-expanded="${open}">
      <span class="pd-name">${pdName(key)}</span><span class="pd-sub">${pdCovers(key)}</span>
      <span class="pd-due">${todo.length ? escapeHtml(next) : 'All done'}</span><span class="qr-chev"></span></button>
    ${open ? `<div class="pd-body">
      ${owners.map((o) => group(shortName(o), todo.filter((it) => it.owner === o))).join('')}
      ${group('Other', todo.filter((it) => !owners.includes(it.owner)))}
      ${done.length ? `<button type="button" class="cmp-back hv-more pd-done" data-pd="${key}">${pdDone[key] ? 'Hide' : 'Show'} ${done.length} done</button>${pdDone[key] ? `<div style="margin-top:8px;">${rows(done)}</div>` : ''}` : ''}
    </div>` : ''}
  </div>`;
}

function renderHome() {
  const base = allItems.filter((it) => it.dueDate).sort(pdSort);
  const periods = {};
  const now = pdOf({ dueDate: todayIso() });
  const isLate = (it) => !isClosed(it) && dueBits(it).overdue;
  base.filter((it) => !isLate(it)).forEach((it) => { (periods[pdOf(it)] ||= []).push(it); });
  // Finished periods drop off; they are under "Search and history".
  const keys = Object.keys(periods).sort().filter((k) => k && (k > now || periods[k].some((it) => !isClosed(it))));
  // Overdue work moves into the first open period, marked in red.
  const late = base.filter(isLate);
  let first = keys.find((k) => periods[k].some((it) => !isClosed(it)));
  if (late.length) {
    if (!first) { first = now; if (!keys.includes(now)) keys.unshift(now); }
    periods[first] = [...late, ...(periods[first] || [])];
  }
  const wrap = document.getElementById('qr-view');
  wrap.innerHTML = (keys.length ? keys.map((k) => pdHtml(k, periods[k], k in pdOpen ? pdOpen[k] : k === first)).join('') : '<p class="empty">Nothing is due.</p>');
  wrap.querySelectorAll('.pd-head').forEach((b) => b.addEventListener('click', () => {
    pdOpen[b.dataset.pd] = b.getAttribute('aria-expanded') !== 'true'; renderHome();
    const again = document.querySelector(`.pd-head[data-pd="${b.dataset.pd}"]`); if (again) again.focus({ preventScroll: true });
  }));
  wrap.querySelectorAll('.pd-done').forEach((b) => b.addEventListener('click', () => { pdDone[b.dataset.pd] = !pdDone[b.dataset.pd]; renderHome(); }));
  qrWire(wrap); anWire(wrap);
}
