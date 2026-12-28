// The screen. Everything is drawn from (use case, entry, step); a "Not now" reply and the screen between the text
// and Optum Assistant (hop) are the only extra state.
import { USECASES as ALL, STAGES, ENTRIES } from '../usecases.js';
import { SHOW } from '../config.js';
import { FAQ, TAGS } from '../faq.js';
import { HOP_MS, HOP_STORY, LAST, gate, hopStrip, linkText, smsHint } from './handoff.js';
const fmt = n => `Day ${n}`;

const USECASES = ALL.filter(u => SHOW.includes(u.id)), hidden = ALL.filter(u => !SHOW.includes(u.id)).map(u => u.id.toUpperCase());
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const state = { uc: 0, step: 0, entry: 'text', alt: null, hop: 0 };
let hopTimer = null;
const uc = () => USECASES[state.uc];
const cur = () => uc().steps[state.step];
const who = () => 'Devin';
const entry = () => (uc().textOnly ? 'text' : state.entry); // UC1 is text only; the choice made on another tab is kept
const hasHops = () => !!phoneOf(cur()).help; // the text opens Optum Assistant through a secure link and a sign-in
const stages = () => uc().loop || STAGES;
const phoneOf = s => (entry() === 'app' && s.phoneApp ? s.phoneApp : s.phone);

const OP = { ai: 'AI', rule: 'Rule', tool: 'Tool', guard: 'Guardrail', hand: 'Hand-off' };
const accessCls = a => /to confirm/i.test(a) ? 'warn' : /member/i.test(a) ? 'member' : 'inside';
const MED = { seen: 'Calculated', jump: 'Triggers', ok: 'Clear' };

function readUrl() {
  const q = new URLSearchParams(location.search);
  const i = USECASES.findIndex(u => u.id === q.get('uc'));
  if (i >= 0) state.uc = i;
  if (ENTRIES.some(e => e.id === q.get('entry'))) state.entry = q.get('entry');
  const s = parseInt(q.get('step'), 10);
  if (s >= 1) state.step = Math.min(s - 1, uc().steps.length - 1);
  const h = parseInt(q.get('hop'), 10);
  if (h >= 1 && hasHops()) state.hop = Math.min(h, LAST);
}

// ---------- header, timeline, loop ----------
function renderTabs() {
  $('tabs').innerHTML = USECASES.map((u, i) =>
    `<button data-uc="${u.id}" aria-pressed="${i === state.uc}"><b>${i + 1}</b>${esc(u.tab)}</button>`).join('');
  $('entry').innerHTML = `<span>${who()} hears first by</span>` + ENTRIES.map(e =>
    `<button data-entry="${e.id}" aria-pressed="${e.id === entry()}"${uc().textOnly && e.id === 'app' ? ' disabled title="This use case sends texts only"' : ''}>${esc(e.label)}</button>`).join('');
  $('entry').setAttribute('aria-label', `How ${who()} hears first`);
  $('panePhone').setAttribute('aria-label', `What ${who()} sees`);
  $('phoneLabel').textContent = `3 · What ${who()} sees`;
  $('dayNote').textContent = uc().dayNote || 'Day 0 is the last fill.';
}
function renderHead() {
  const s = cur(), u = uc();
  $('kicker').textContent = s.kicker;
  $('headline').textContent = s.headline;
  $('facts').innerHTML = [['Signal', u.signal], ['Source', u.source], [u.offerLabel || 'Offer', u.offer], ['Done when', u.outcome]]
    .map(([k, v]) => `<div><i>${k}</i><b>${esc(v)}</b></div>`).join('');
  $('clock').textContent = fmt(s.day);
  $('stepNo').textContent = `step ${state.step + 1} of ${u.steps.length}`;
  $('nextBtn').disabled = state.step >= u.steps.length - 1;
  $('backBtn').disabled = state.step === 0;
  $('testName').textContent = u.testName;
}
function renderTrack() {
  const days = uc().steps.map(s => s.day), lo = days[0], hi = days.at(-1);
  const span = Math.max(1, hi - lo), x = d => ((d - lo) / span) * 100, now = cur().day;
  let h = `<div class="tl-line"><span class="tl-fill" style="width:${x(now)}%"></span></div>`;
  for (const d of [...new Set(days)]) {
    const isNow = d === now;
    h += `<i class="tl-dot${d <= now ? ' on' : ''}${isNow ? ' cur' : ''}" style="left:${x(d)}%"></i>`;
    if (!isNow) h += `<span class="tl-tick${Math.abs(x(d) - x(now)) < 18 ? ' near' : ''}" style="left:${x(d)}%">${fmt(d)}</span>`;
  }
  h += `<span class="tl-here" style="left:${x(now)}%">${fmt(now)}</span>`;
  $('track').innerHTML = h;
}
function renderLoop() {
  const s = cur(), at = stages().findIndex(g => g.id === s.stage);
  $('loop').innerHTML = stages().map((g, i) =>
    `<div class="lp${i === at ? ' on' : i < at ? ' done' : ''}" title="${esc(g.who)}"><b>${esc(g.name)}</b><span>${esc(g.who)}</span></div>`)
    .join('<i class="la">→</i>');
  const ops = s.ops || [];
  $('ops').innerHTML = `<span class="who">${esc(uc().actor || 'Agent')}</span><div class="chips">${ops.length ? ops.map(o =>
    `<span class="op ${o.k}"><em>${OP[o.k]}</em>${esc(o.t)}</span>`).join('') : `<span class="op idle">Nothing yet: this is ${who()}'s day.</span>`}</div>`;
}

// ---------- pane 1 and 2 ----------
function renderSignals() {
  const u = uc(), vis = u.signals.filter(g => g.from <= state.step);
  $('signals').innerHTML = vis.map(g => `<li class="${g.from === state.step ? 'new' : ''}">
    <div class="s1"><span class="nm">${g.icon} ${esc(g.name)}</span><span class="acc ${accessCls(g.access)}">${esc(g.access)}</span></div>
    <p>${esc(g.detail)}</p></li>`).join('') || '<li class="empty">No signal yet.</li>';
  $('assume').innerHTML = `<div class="label">Assumptions</div><ul>${u.assumptions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
}
function renderAgent() {
  const s = cur(), u = uc();
  const dec = u.steps.slice(0, state.step + 1).reverse().find(x => x.decision);
  $('decision').innerHTML = dec ? `<b>Decision</b>${esc(dec.decision)}` : '<b>Decision</b><span class="dim">None yet. There is nothing to act on.</span>';
  $('meds').innerHTML = s.showMeds ? u.meds(state.step).map(m => `<div class="med ${m.status}">
      <div class="mh"><h3>${esc(m.name)}</h3><span class="ms ${m.status}">${MED[m.status]}</span></div>
      <p>${esc(m.line)}</p></div>`).join('')
    : '<div class="empty">The data run works out the dates. The results show here once the rules test them.</div>';
  $('authority').innerHTML = s.authority ? `<span>Authority</span><b>${esc(s.authority)}</b><em>The agent notices and offers. Devin chooses; a person answers clinical questions.</em>` : '';
  $('authority').hidden = !s.authority;
  const log = [];
  u.steps.slice(0, state.step + 1).forEach((st, i) => (st.ops || []).forEach(o => log.push({ i, d: st.day, o })));
  $('runlog').innerHTML = log.map(({ i, d, o }) =>
    `<li class="${i === state.step ? 'now' : ''}"><span class="mono">${fmt(d)}</span><em class="${o.k}">${OP[o.k]}</em>${esc(o.t)}</li>`).join('')
    || '<li class="dim">Empty</li>';
}

// ---------- pane 3: the phone ----------
const buttons = bs => bs && bs.length ? `<div class="pbtns">${bs.map(b => b.next
  ? `<button class="${b.go ? 'go' : ''}" data-next>${esc(b.label)}</button>`
  : b.jump !== undefined ? `<button data-jump="${b.jump}">${esc(b.label)}</button>`
  : `<button data-alt="${esc(b.label)}">${esc(b.label)}</button>`).join('')}</div>` : '';
const oaTop = () => `<div class="ph-top"><i></i>Optum Assistant<span>${who()}</span></div>`;
const altReply = p => { const b = (p.buttons || []).find(x => x.label === state.alt); return b ? [{ from: 'member', text: b.label }, { from: 'assistant', text: b.alt }] : []; };
const bubbles = list => list.map((m, i) => `<div class="bub ${m.from}${i >= list.length - 1 ? ' fresh' : ''}">${esc(m.text)}</div>`).join('');
const homeCards = `<div class="hcard"><b>💊 My medicines</b><span>4 active</span></div>
  <div class="hcard muted"><b>📦 Orders</b><span>Nothing on the way</span></div>`;

// Show the newest message and log line. Runs again after layout, because the other panes change the phone's height.
const toLatest = () => { const p = $('phone'), r = $('runlog'); r.scrollTop = r.scrollHeight; p.scrollTop = state.hop ? 0 : p.scrollHeight; };
function renderPhone() {
  const s = cur(), p = phoneOf(s);
  let h = '', app = 'Optum Assistant';
  if (p.help && (state.hop === 1 || state.hop === 2)) {
    app = state.hop === 1 ? 'Secure link' : 'Optum Rx sign-in (mock)';
    h = gate(state.hop);
  } else if (p.help && state.hop === LAST) {
    const o = p.help;
    h = `${oaTop()}<div class="chat"><div class="bub assistant">${esc(o.say)}</div></div>
      <div class="medcard"><span class="kick">About</span><b>${esc(o.med)}</b><dl>${o.card.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
      ${state.alt ? `<div class="chat">${bubbles(altReply(o))}</div>` : buttons(o.buttons)}`;
  } else if (p.screen === 'home') {
    h = `${oaTop()}<div class="home"><h2 class="large-title">Hi ${who()}</h2>${homeCards}<div class="hcard muted"><b>💬 Messages</b><span>No new messages</span></div></div>`;
  } else if (p.screen === 'sms') {
    app = 'Messages (text)';
    h = `<div class="sms-top"><b>Optum Rx</b><span>Text message${p.texts ? ' · sender name to confirm' : ''}</span></div><div class="chat sms">
      ${p.texts ? p.texts.map((t, i) => `<div class="sms-day">${fmt(p.days[i])}</div><div class="bub assistant sms-bub">${esc(t)}</div>`).join('')
        : `<div class="bub assistant sms-bub">${linkText(esc(p.text))}</div>`}${state.alt ? bubbles(altReply(p)) : ''}</div>
      ${p.help ? smsHint : ''}`;
  } else if (p.screen === 'banner') {
    h = `${oaTop()}<div class="home"><h2 class="large-title">Hi ${who()}</h2><div class="banner-card"><span class="kick">For you</span><b>${esc(p.title)}</b><p>${esc(p.body)}</p></div>
      ${state.alt ? `<div class="chat">${bubbles(altReply(p))}</div>` : '<div class="hcard"><b>💊 My medicines</b><span>4 active</span></div>'}</div>${state.alt ? '' : buttons(p.buttons)}`;
  } else if (p.screen === 'oa') {
    h = `${oaTop()}<div class="medcard"><span class="kick">Opened on</span><b>${esc(p.med)}</b><dl>${p.card.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
      <div class="chat">${bubbles([...p.chat, ...altReply(p)])}</div>${state.alt ? '' : buttons(p.buttons)}`;
  } else if (p.screen === 'call') {
    app = 'Direct Connect (call)';
    h = `<div class="call"><span class="kick">Calling…</span><h4>${esc(p.to)}</h4><div class="call-ring"><i></i></div>
      <div class="call-ctx"><b>They already see</b><ul>${p.context.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
      <p class="ph-note">Devin does not repeat himself.</p></div>`;
  }
  $('phone').innerHTML = h;
  $('device').dataset.app = p.help && state.hop ? (state.hop === LAST ? 'oa' : 'gate') : p.screen;
  $('device').dataset.way = p.help ? state.hop : 0;
  $('hops').hidden = !p.help; $('hops').innerHTML = p.help ? hopStrip(state.hop) : '';
  const tab = { home: 'home', banner: 'home', oa: 'meds' }[p.screen];
  document.querySelectorAll('#tabbar [data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
  toLatest();
  $('appName').textContent = app;
  const n = $('notif');
  if (s.stage === 'reach' && entry() === 'text' && !state.alt && !p.help) {
    n.innerHTML = `<i></i><div><b>Optum Rx <span>now</span></b><p>${esc((p.text || p.texts.at(-1)).replace(/^Optum Rx: /, '').replace('[link]', '').slice(0, 90))}…</p></div>`;
    n.hidden = false; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
  } else n.hidden = true;
}

function renderStory() {
  const s = cur(), g = stages().find(x => x.id === s.stage);
  $('story').innerHTML = `<span class="tell-step"><b>Step ${state.step + 1} of ${uc().steps.length}</b>${esc(g.name)}</span><p class="tell">${esc((hasHops() && (state.hop === LAST ? phoneOf(s).help.story : HOP_STORY[state.hop])) || s.story)}</p>`;
}

function render() {
  renderTabs(); renderHead(); renderTrack(); renderLoop(); renderSignals(); renderAgent(); renderPhone(); renderStory();
  history.replaceState(null, '', `?${new URLSearchParams({ uc: uc().id, entry: state.entry, step: state.step + 1, ...(state.hop ? { hop: state.hop } : {}), ...(hidden.length ? { show: SHOW.join(',') } : {}) })}`);
  toLatest();
}

// ---------- modals ----------
function renderFaq() {
  $('faqLegend').innerHTML = Object.values(TAGS).map(t => `<span class="tag ${t.cls}">${t.label}</span>`).join('');
  $('faqBody').innerHTML = FAQ.filter(f => !hidden.some(id => (f.q + f.a).includes(id))).map((f, i) => `<details${i === 0 ? ' open' : ''}><summary><span class="tag ${TAGS[f.tag].cls}">${TAGS[f.tag].label}</span>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
}
function renderUc() {
  const n = USECASES.length, t = `${n} use case${n === 1 ? '' : 's'}`; $('ucBtn').textContent = t; $('ucTitle').textContent = t;
  $('ucBody').innerHTML = `<table class="uct"><thead><tr><th>#</th><th>Use case</th><th>Signal</th><th>Source</th><th>Sends or offers</th><th>Done when</th><th></th></tr></thead><tbody>${
    USECASES.map((u, i) => `<tr><td>${i + 1}</td><td><b>${esc(u.title)}</b></td><td>${esc(u.signal)}</td><td>${esc(u.source)}</td>
      <td>${esc(u.offer)}</td><td>${esc(u.outcome)}</td><td><button class="ghost dark" data-open="${i}">Open</button></td></tr>`).join('')}</tbody></table>${hidden.length ? '' : `<p class="note">One data run works out the dates behind the scenes, and fixed rules decide in all three. UC1 sends two fixed texts at most and stops when a new fill shows up. In UC2 and UC3 the AI writes the message, Optum Assistant opens on that medicine, and Direct Connect hands a person the context. No clinical advice.</p>`}`;
}
const open = id => { $(id).hidden = false; };
const closeAll = () => document.querySelectorAll('.modal-back').forEach(m => { m.hidden = true; });

// ---------- actions ----------
function clear() { clearTimeout(hopTimer); hopTimer = null; state.alt = null; state.hop = 0; }
function setHop(n) { clearTimeout(hopTimer); hopTimer = null; state.hop = Math.min(n, LAST); render(); }
// Next on a text plays the way in by itself (link, sign in, help). A second Next skips to Optum Assistant.
function playHops() { setHop(state.hop + 1); if (state.hop < LAST) hopTimer = setTimeout(playHops, HOP_MS); }
function go(ucIdx, step = 0) { state.uc = ucIdx; state.step = step; clear(); render(); }
function next() {
  if (hasHops() && state.hop < LAST) return hopTimer ? setHop(LAST) : playHops();
  if (state.step < uc().steps.length - 1) { state.step++; clear(); render(); }
}
function back() {
  if (state.hop) return setHop(0);
  if (state.step > 0) { state.step--; clear(); render(); }
}
function jump(step) { state.step = Math.min(step, uc().steps.length - 1); clear(); render(); }
function setEntry(e) { state.entry = e; clear(); render(); }

$('nextBtn').onclick = next;
$('backBtn').onclick = back;
$('resetBtn').onclick = () => go(0, 0);
$('faqBtn').onclick = () => open('faqModal');
$('ucBtn').onclick = () => open('ucModal');
$('tabs').onclick = e => { const b = e.target.closest('button[data-uc]'); if (b) go(USECASES.findIndex(u => u.id === b.dataset.uc)); };
$('entry').onclick = e => { const b = e.target.closest('button[data-entry]'); if (b) setEntry(b.dataset.entry); };
$('phone').onclick = e => {
  if (e.target.closest('[data-hop]')) return setHop(state.hop + 1);
  if (e.target.closest('[data-next]')) return next();
  const j = e.target.closest('[data-jump]'); if (j) return jump(+j.dataset.jump);
  const a = e.target.closest('[data-alt]'); if (a) { state.alt = a.dataset.alt; renderPhone(); }
};
$('ucBody').onclick = e => { const b = e.target.closest('[data-open]'); if (b) { closeAll(); go(+b.dataset.open); } };
document.querySelectorAll('.modal-back').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; }));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') return closeAll();
  if (!document.querySelector('.modal-back:not([hidden])')) { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') back(); }
});

readUrl(); renderFaq(); renderUc(); render();
document.fonts?.ready.then(toLatest); addEventListener('resize', toLatest);
