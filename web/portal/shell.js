(function () {
'use strict';
const CFG = window.PORTAL_SETTINGS, ENTRY = window.PORTAL_ENTRY === 'web' ? 'web' : 'company';
const $ = s => document.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k) { try { return localStorage.getItem('pt2_' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('pt2_' + k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem('pt2_' + k); } catch (e) {} } };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = () => new Date(Date.now() + 252e5).toISOString().slice(0, 10), addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), wd = d => new Date(d + 'T00:00:00Z').getUTCDay();
const dl = d => `${WD[wd(d)]} ${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}`, when = t => (t.slice(0, 10) === today() ? '' : dl(t.slice(0, 10)) + ' ') + t.slice(11, 16);
const num = n => Math.round(n).toLocaleString('en-US'), pct = x => x == null || !isFinite(x) ? '–' : (x * 100).toFixed(1) + '%', K = n => n == null ? '–' : num(n / 1000) + 'K';
// 全大寫的姓名改成每個字第一個字大寫
const tn = s => { s = String(s || ''); return s === s.toUpperCase() && !/\d/.test(s) ? s.toLowerCase().replace(/(^|[\s.'’()-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s; };
const IC = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>', leaders: '<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6L12 16.5l-5.4 3 1.2-6L3.400 9.300l6-.7z"/>',
  sales: '<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>', live: '<path d="M20 10c0 5.500-8 12-8 12S4 15.500 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  dashboard: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', dealers: '<path d="M4 10v10h16V10M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M9 20v-6h6v6"/>',
  approvals: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10M9 12l2 2 4-4"/>', messages: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5"/>'
};
const ic = (k, s) => `<svg aria-hidden="true" width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

/* ---------- 後台（只讀） ---------- */
// 登入只放在這個分頁的 sessionStorage：關掉分頁或瀏覽器就沒了；另外太久沒操作也會登出
const ss = { get(k) { try { return sessionStorage.getItem('pt2_' + k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem('pt2_' + k, v); } catch (e) {} }, del(k) { try { sessionStorage.removeItem('pt2_' + k); } catch (e) {} } };
const IDLE = (CFG.idleHours || 3) * 36e5, RELOAD = 10000;
let session = ss.get('session') || '', who = null, lastAct = +ss.get('act') || 0, note = ''; try { who = JSON.parse(ss.get('who')); } catch (e) {}
const revoke = s => { if (s) api('lb_logout', { session: s }).catch(() => {}); };   // 後台的登入碼也一起作廢
let D = null, err = '', at = 0, tried = 0, busy = false;
const api = (action, body) => post(CFG.api, Object.assign({ action }, session ? { session } : {}, body || {}), 40000);
async function post(url, o, ms) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms || 60000);
  try {
    const r = await fetch(url, { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const roleOf = r => r.all ? 'head' : /^Section /.test(r.scope || '') ? 'section' : 'supervisor';
async function load() {
  if (busy || !session) return; busy = true; tried = Date.now(); const bad = err;
  const t = today(), mon = addD(t, -((wd(t) + 6) % 7)), s = session;
  try {
    const r = await api('lb_data', { from: [t.slice(0, 8) + '01', mon].sort()[0], to: t, v: D && D.today === t ? D.ver : '', af: addD(t, -30) });
    if (s !== session) return;
    if (!r.ok) { if (r.error === 'login') { signOut(); return; } throw new Error(r.message || r.error); }
    err = ''; at = Date.now();
    if (!r.same) { r.people.forEach(p => { p.n = tn(p.n); }); D = r; remind(); who = { name: tn(r.me), role: roleOf(r), scope: r.scope, admin: !!r.admin }; ss.set('who', JSON.stringify(who)); }
    if (r.same && !bad && page === 'messages') status(); else if (page !== 'none' || !r.same) route();
  } catch (e) { err = e.name === 'AbortError' || e.message === 'Failed to fetch' ? 'No connection to the check-in system.' : e.message; render(); }
  finally { busy = false; }
}
// 有點擊、打字、捲動才算操作；畫面自己更新不算。先檢查有沒有過期再重新計時，離開很久後的第一下不會續命
function idle() { if (session && Date.now() - lastAct > IDLE) { const s = session; note = `You were logged out after ${CFG.idleHours || 3} hours without activity.`; signOut(); revoke(s); return true; } return false; }
let actS = 0;
function touch() { if (!session || idle()) return; lastAct = Date.now(); if (lastAct - actS > 5000) { actS = lastAct; ss.set('act', lastAct); } }
['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(t => addEventListener(t, touch, { capture: true, passive: true }));
setInterval(idle, 5000); addEventListener('focus', idle); document.addEventListener('visibilitychange', idle);
// 重新整理時，離開和再打開只差一下子；瀏覽器關掉後「恢復上次的分頁」會隔比較久，就要重新登入
addEventListener('pagehide', () => { if (session) { ss.set('act', lastAct); ss.set('left', Date.now()); } });
addEventListener('pageshow', e => { if (e.persisted) { const l = +ss.get('left'); ss.del('left'); if (session && Date.now() - l > RELOAD) { const s = session; signOut(); revoke(s); } } });
function signOut() { rfT = 0; rfCb = null; AV.reset(); msgReset(); session = ''; who = null; D = null; ['session', 'who', 'act', 'left'].forEach(ss.del); try { sessionStorage.removeItem('lbt_last'); localStorage.removeItem('lbt_last'); } catch (e) {} frames.board = drop(frames.board); frames.dash = drop(frames.dash); login(); }
const drop = f => { if (f) f.remove(); return null; };

/* ---------- 登入：用現有的 Telegram 掃碼 ---------- */
let qrT = 0, qrN = 0;
// 電腦上一定要用手機掃；只有用手機開 Portal 時（掃不到自己的畫面）才給按鈕
const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
async function login(again) {
  clearTimeout(qrT); if (!again) qrN = 0; const box = h => { $('#nav').innerHTML = ''; show(''); $('#page').innerHTML = `<div class="c lg"><h1>Sales Portal</h1>${h}</div>`; };
  box('<p class="mu">Loading…</p>'); let q;
  // 手機切去 Telegram 再回來時，瀏覽器可能重新載入這一頁：沿用剛才那組號碼，才接得上剛按的 Log in
  if (PHONE && !again) { try { const p = JSON.parse(ss.get('qr') || 'null'); if (p && p.end - Date.now() > 5000) q = p; } catch (e) {} }
  if (!q) try { q = await api('lb_qr_new', PHONE && ENTRY === 'web' ? { go: 1 } : {}); if (!q.ok) throw new Error(); q.end = Date.now() + q.ttl * 1000; if (PHONE) ss.set('qr', JSON.stringify(q)); } catch (e) { return box('<p>No connection to the check-in system.</p><button class="b k" data-a="login">Try again</button>'); }
  const g = qrcode(0, 'M'); g.addData(q.link); g.make();
  const tg = PHONE && /^https:\/\/t\.me\//.test(q.link), num = `<p class="mu">Your number</p><div class="num">${esc(q.num)}</div>`;
  box(`${note ? `<p class="note">${note}</p>` : ''}` + (tg ? `${num}<ol><li>Tap Open Telegram.</li><li>Check that it shows the same number, then tap Log in.</li><li>Tap Open Portal in browser.</li></ol><a class="b k" href="${esc(q.link)}">Open Telegram</a>` : `<p class="mu">Log in with your phone</p><div class="qr">${g.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>${num}
<ol><li>Scan the QR code with your phone camera.</li><li>Telegram opens. Check that it shows the same number.</li><li>Tap Log in.</li></ol>`));
  const end = q.end;
  const poll = async () => {
    if (session) return;
    if (Date.now() > end) { if (++qrN < 3) return login(true); return box('<p>The QR code has expired.</p><button class="b k" data-a="login">Show a new code</button>'); }
    try { const r = await api('lb_qr_poll', { code: q.code, key: q.key }); if (r.st === 'ok') { session = r.session; ss.del('qr'); lastAct = Date.now(); note = ''; ss.set('session', session); ss.set('act', lastAct); $('#page').innerHTML = '<p class="pad mu">Loading…</p>'; return load(); } if (r.st === 'expired') return login(true); } catch (e) {}
    qrT = setTimeout(poll, 2500);
  };
  qrT = setTimeout(poll, 3000);
}

// 從 Telegram 按 Open Portal in browser 過來：網址最後面帶一次性碼，先從網址拿掉，再換成登入
async function goLogin(t) {
  $('#nav').innerHTML = ''; $('#page').innerHTML = '<div class="c lg"><h1>Sales Portal</h1><p class="mu">Logging in…</p></div>'; let r;
  try { r = await api('lb_go', { t }); } catch (e) { r = {}; }
  if (!r.ok || !r.session) { note = r.error === 'expired' ? 'That link has expired. Please log in again.' : 'Could not log in. Please try again.'; return login(); }
  session = r.session; ss.del('qr'); lastAct = Date.now(); note = ''; ss.set('session', session); ss.set('act', lastAct); load();
}

/* ---------- 案件資料：只在公司版，從這台電腦的檔案讀 ---------- */
let CASE = null, caseErr = '';
const RAW = {}; window.PORTAL_CASE = (k, v) => { RAW[k] = v; };
const caseBase = new URL(CFG.caseDataFolder || "./", location.href).href;
const rows = t => { const l = t.replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(x => x.split(',')), h = l.shift(); return l.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] === '' ? null : x[i]]))); };
async function loadCase() {
  if (ENTRY !== 'company' || CASE) return;
  const get = f => new Promise(ok => { const s = document.createElement('script'); s.src = caseBase + f + '.js?' + Date.now(); s.onload = () => ok(true); s.onerror = () => ok(false); document.head.appendChild(s); });
  const r = await Promise.all(['meta', 'achievement', 'rates_month', 'disb_month'].map(get));
  if (r.includes(false)) { caseErr = 'No case numbers on this computer yet.'; return render(); }
  const m = RAW.meta.dataDate, ym = m.slice(0, 7), U = {}, put = (t, k) => rows(RAW[t]).forEach(x => { if (x[k] === ym) U[x.unit] = Object.assign(U[x.unit] || {}, x); });
  put('achievement', '月'); put('rates_month', '期間'); put('disb_month', '撥款月');
  const days = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
  CASE = { date: m, U, prog: +m.slice(8) / days }; render();
}
const cu = u => { const x = CASE && CASE.U[u]; if (!x) return null; const n = k => x[k] == null ? null : +x[k]; return { amt: n('撥款金額'), tgt: n('撥款目標'), ach: n('業績達成率'), units: n('撥款台數'), sub: n('有效送件'), ov: n('Overall核准率') }; };
const showCase = () => ENTRY === 'company' && who && who.role === 'head';

/* ---------- 頁面 ---------- */
const AV = window.PORTAL_APPROVALS({ fbr: (...a) => fbr(...a), esc, tn, dl, ic, api, prod: (o, ms) => post(CFG.approvalsApi, o, ms), out: () => signOut(), render: () => { if (session && who) { if (page === 'approvals') render(); else { $('#nav').innerHTML = nav(); status(); } } } });
const canAp = () => pages().some(p => p.id === 'approvals' && p.ready);
let page = '', Q = {}, last = null, msgs = ls.get('seen') ? JSON.parse(ls.get('seen')) : {}, bTab = '', bSt = '', bBad = false;
const frames = { board: null, dash: null }, TAB = { live: 'V', dealers: 'D', sales: 'S' }, BACK = { V: 'live', D: 'dealers', S: 'sales' };
const link = (p, q) => '#' + p + (Object.keys(q || {}).some(k => q[k]) ? '?' + Object.keys(q).filter(k => q[k]).map(k => k + '=' + encodeURIComponent(q[k])).join('&') : '');
const go = (p, q) => { const h = link(p, q); if (location.hash !== h) location.hash = h; route(); };
const pages = () => who ? CFG.pages.filter(p => (p.where === 'both' || ENTRY === 'company') && p.view.includes(who.role) && (!['approvals', 'messages'].includes(p.id) || who.admin !== false)) : [];   // Approvals、Messages 只給管理帳號看

function route() {
  const was = page;
  last = location.hash; if (!session) return;
  const [p, s] = location.hash.slice(1).split('?'); Q = {}; new URLSearchParams(s || '').forEach((v, k) => { Q[k] = v; });
  page = !who ? '' : pages().some(x => x.id === p) ? p : p && CFG.pages.some(x => x.id === p) ? 'none' : CFG.startPage; if (page === 'messages' && was !== page && D) setTimeout(load, Math.max(0, FAST - (Date.now() - tried))); render();
}
function show(k) { $('#page').hidden = !!k; ['board', 'dash'].forEach(f => { if (frames[f]) frames[f].classList.toggle('show', f === k); }); }
const say = o => { if (frames.board) frames.board.contentWindow.postMessage(Object.assign({ to: 'board' }, o), '*'); };
let apT = 0, away = null, want = '';   // want：剛叫看板去的那一頁；看板到了以後，才把它回報的頁當成使用者自己換的
function board(p) {
  if (!frames.board) {
    const f = document.createElement('iframe'); f.title = 'Live, Sales and Dealers'; f.name = JSON.stringify({ s: session, api: CFG.api }); f.src = 'portal/board.html'; $('main').appendChild(f); frames.board = f; bTab = ''; f.onload = () => { away = null; board(page); };
    show('board'); return;
  }
  show('board'); const c = { away: 0 };
  if (Q.e) c.emp = Q.e; else if (Q.v) c.visit = Q.v; else if (Q.t) c.team = Q.t; else if (bTab !== TAB[p]) c.tab = TAB[p];
  const cmd = Q.e || Q.v || Q.t; if (away !== 0 || cmd || c.tab) say(c); away = 0;
  if (cmd) { bTab = 'V'; history.replaceState(null, '', link('live')); last = location.hash; Q = {}; } else if (c.tab) bTab = c.tab;
  if (cmd || c.tab) want = bTab;
}
addEventListener('message', e => {
  if (e.data && e.data.act && ['board', 'dash'].some(f => frames[f] && e.source === frames[f].contentWindow)) return touch();
  if (!frames.board || e.source !== frames.board.contentWindow || !e.data || e.data.from !== 'board') return; const m = e.data;
  if (m.login) return signOut();
  if (m.rfd && rfCb) rfCb();
  if (m.st) { bSt = m.st; bBad = m.bad; status(); }
  if (m.tab && want) { if (m.tab === want) want = ''; return; }
  if (m.tab && m.tab !== bTab && away === 0 && TAB[page]) { bTab = m.tab; const p = BACK[m.tab]; if (p !== page) { location.hash = link(p); route(); } }   // 在看板裡面換了頁，外面的選單跟著換
});
// Refresh：按下去到全部抓完，名字下面和按鈕都顯示 Updating；完成就回到原本的樣子
let rfT = 0, rfCb = null;
function rfBtn() { const b = document.querySelector('.nb.rf'); if (!b || b.classList.contains('up') === !!rfT) return; b.classList.toggle('up', !!rfT); b.disabled = !!rfT; b.setAttribute('aria-label', rfT ? 'Updating' : 'Refresh'); b.firstElementChild.textContent = rfT ? 'Updating' : 'Refresh'; }
function rfDo(run) {
  if (rfT) return; const my = rfT = Date.now(), off = () => { if (rfT === my) { rfT = 0; rfCb = null; status(); } }, end = () => setTimeout(off, Math.max(0, 700 - (Date.now() - my)));
  status(); Promise.resolve(run()).then(end, end); setTimeout(off, 60000);
}
async function rfRun() {
  if (page === 'approvals') return AV.busy() ? null : AV.refresh();
  if (page === 'dashboard' && frames.dash) { frames.dash = drop(frames.dash); CASE = null; const p = loadCase(); render(); return p; }
  if (TAB[page]) return new Promise(ok => { rfCb = ok; say({ away: 0, refresh: 1 }); });
  while (busy) await new Promise(ok => setTimeout(ok, 150));
  at = 0; if (D) D.ver = ''; status(); return load();
}
function status() { rfBtn(); const M = document.querySelector('.menu'), on = M && M.querySelector('a.on'); if (on) { const L = on.offsetLeft - M.offsetLeft; if (L < M.scrollLeft || L + on.offsetWidth > M.scrollLeft + M.clientWidth) M.scrollLeft = L - (M.clientWidth - on.offsetWidth) / 2; }
  const s = $('#st'); if (!s) return; const v = page === 'approvals', b = !!TAB[page], t = b ? bSt : v ? AV.err() ? 'No connection' : AV.at() ? 'Updated ' + new Date(AV.at() + 252e5).toISOString().slice(11, 19) : 'Loading…' : err ? err : at ? 'Updated ' + new Date(at + 252e5).toISOString().slice(11, 19) : 'Loading…';
  if (rfT && page !== 'dashboard') { s.textContent = 'Updating…'; s.classList.add('dot', 'bad'); return; }
  s.textContent = page === 'dashboard' ? CASE ? 'Case data to ' + dl(CASE.date) : '' : t; s.classList.toggle('dot', page !== 'dashboard' && !/^Loading/.test(t) && !!t); s.classList.toggle('bad', b ? bBad : v ? !!AV.err() : !!err && page !== 'dashboard');
}
// 打招呼：Sean、Leo、Ted 只叫名字，其他同事用全名（和 Live board 一樣）
const hiName = n => (/^(Sean|Leo|Ted) /.exec(n + ' ') || [, n])[1];
// Live 裡面的三頁（Sean 12-27 選 A）：選單平常只有 Live，進到 Live 才展開。誰看得到仍照 settings.js
const LVP = ['live', 'sales', 'dealers'], lvn = p => p.id === 'live' ? 'Overview' : p.name;
// Dashboard 的分頁放在上方選單中間（分頁清單由 Dashboard 傳來）
let DT = null;
const dsu = () => DT ? `<div class="su" role="group" aria-label="Dashboard pages">${DT.tabs.map(t => `<a href="#dashboard" data-dpg="${esc(t[0])}"${t[0] === DT.cur ? ' class="on" aria-current="page"' : ''}>${esc(t[1])}</a>`).join('')}</div>` : '';
addEventListener('message', e => {
  if (!frames.dash || e.source !== frames.dash.contentWindow || !e.data || e.data.from !== 'dash' || !e.data.tabs) return;
  const k = JSON.stringify([e.data.tabs, e.data.cur]); if (DT && k === DT.k) return; DT = { tabs: e.data.tabs, cur: e.data.cur, k };
  if (page === 'dashboard' && session && who) { $('#nav').innerHTML = nav(); status(); }
});
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-dpg]'); if (!a || !frames.dash) return; e.preventDefault(); frames.dash.contentWindow.postMessage({ to: 'dash', page: a.dataset.dpg }, '*'); frames.dash.contentWindow.focus(); });
function nav() {
  const u = unread().length, n = canAp() ? AV.count() : 0, G = pages().filter(p => TAB[p.id]).sort((a, b) => LVP.indexOf(a.id) - LVP.indexOf(b.id)), g0 = G[0], inG = G.length > 1 && !!TAB[page],
    a = pages().filter(p => !TAB[p.id] || p === g0).map(p => `<a href="${link(p.id)}" class="${p.id === 'messages' || p.id === 'approvals' && n ? 'ms' : ''} ${p.id === page || inG && p === g0 ? 'on' : ''}"${p.id === page && !inG ? ' aria-current="page"' : ''}>${ic(p.id)}<span>${p.name}</span>${p.id === 'messages' && u ? `<b class="bg" aria-label="${u} new">${u}</b>` : ''}${p.id === 'approvals' && n ? `<b class="bg" aria-label="${n} waiting">${n}</b>` : ''}</a>${p.id === 'dashboard' && page === 'dashboard' ? dsu() : ''}${inG && p === g0 ? `<div class="su" role="group" aria-label="Live pages">${G.map(x => `<a href="${link(x.id)}"${x.id === page ? ' class="on" aria-current="page"' : ''}>${lvn(x)}</a>`).join('')}</div>` : ''}`).join('');
  return `<nav aria-label="Main"><b class="logo"><i><svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="m12 3 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5"/></svg></i>Sales Portal</b><div class="menu">${a}</div><i class="sp"></i><div class="hi">${who && who.name ? `<b>Hi ${esc(hiName(who.name))}</b>` : ''}<span class="st" id="st"></span></div>${inG ? `<select class="lvs" id="lvs" aria-label="Live page">${G.map(x => `<option value="${x.id}"${x.id === page ? ' selected' : ''}>${lvn(x)}</option>`).join('')}</select>` : ''}<button class="nb rf" data-a="refresh" aria-label="Refresh"><span>Refresh</span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.500-4L3 9.500M3 4v5.500h5.500M4 13a8 8 0 0 0 14.500 4l2.500-2.500M21 20v-5.500h-5.500"/></svg></button><button class="nb" data-a="out">Log out</button></nav>`;
}
function render() {
  if (!session) return;
  if (!who) { $('#page').innerHTML = err ? `<div class="empty"><h1>Could not load</h1><p>${esc(err)}</p><button class="b k" data-a="refresh">Try again</button><button class="b" data-a="out">Log in again</button></div>` : '<p class="pad mu">Loading…</p>'; return show(''); }
  $('#nav').innerHTML = nav(); status(); const cur = CFG.pages.find(p => p.id === page);
  if (TAB[page]) return board(page);
  if (away === 0) { say({ away: 1 }); away = 1; }
  if (page === 'approvals' && AV.typing()) return;   // 正在打字：先不重畫
  if (page === 'dashboard') {
    if (!frames.dash) { const f = document.createElement('iframe'); f.title = 'Dashboard'; f.name = JSON.stringify({ base: caseBase }); f.src = 'portal/dashboard.html'; $('main').appendChild(f); frames.dash = f; }
    return show('dash');
  }
  show(''); const y = $('#page').scrollTop, ys = [...document.querySelectorAll('[data-sc]')].map(e => [e.dataset.sc, e.scrollTop]), same = $('#page').dataset.k === location.hash;
  const ty = same && page === 'messages' && D && document.activeElement && document.activeElement.id === 'rbT';
  if (ty && msgTyping()) return;
  $('#page').innerHTML = page === 'none' ? `<div class="empty"><h1>This page is not open to you</h1><p>${ENTRY === 'web' ? 'It may only be in the company version, or your role cannot see it.' : 'Your role cannot see it.'}</p><a class="b k" href="${link(CFG.startPage)}">Go to Live</a></div>`
    : !cur.ready ? `<div class="empty">${ic(page, 40)}<h1>${cur.name}</h1><p>${esc(cur.note)}</p><p class="mu">This page is not built yet.</p></div>`
    : page === 'approvals' ? AV.html()
    : !D ? `<p class="pad mu">${esc(err || 'Loading…')}</p>` : (n => (page === 'messages' ? messages() : page === 'home' ? home() : leaders()).replace('<div class="wrap">', m => m + n))(err ? `<p class="note">${esc(err)} These are the last numbers.</p>` : '');
  $('#page').dataset.k = location.hash; const ms = page === 'messages' && !!D; if (ms) { vpMount(); rbFit(); }
  if (same || ms) { ys.forEach(([k, v]) => { const e = [...document.querySelectorAll('[data-sc]')].find(x => x.dataset.sc === k); if (e) e.scrollTop = v; }); $('#page').scrollTop = same || ys.some(x => x[0] === ($('.cl') || { dataset: {} }).dataset.sc) ? y : 0; }
  if (ms && !same) { const e = $('.tp.s'); if (e && e.offsetWidth) e.scrollIntoView({ block: 'nearest' }); if (wrF) { wrF = 0; const t = $('#rbT'); if (t) t.focus(); } }
  if (page === 'approvals') { AV.after(); if (!AV.at() && !AV.err()) AV.load(); }
}

/* ---------- 計算：規則和 Live board 相同 ---------- */
const PER = [['today', 'Today'], ['yday', 'Yesterday'], ['week', 'This week'], ['month', 'This month']];
function range(p) { const t = D.today, m = addD(t, -((wd(t) + 6) % 7)); return { yday: [addD(t, -1), addD(t, -1)], week: [m, t], month: [t.slice(0, 8) + '01', t] }[p] || [t, t]; }
const lvAm = l => String(l[2] || '').includes('A') || String(l[4] || '').split(',').some(x => x && x.slice(0, 5) <= '08:00' && x.slice(6) >= '12:00');   // 上午請假
function calc(p) {
  const [a, b] = range(p), one = a === b, inD = d => d >= a && d <= b, m = {};
  D.people.forEach(x => { m[x.e] = Object.assign({}, x, { v: [], j: [], g: 0, days: new Set() }); });
  D.visits.forEach(v => { const d = v.t.slice(0, 10); if (!inD(d)) return; if (m[v.e]) { m[v.e].v.push(v); m[v.e].days.add(d); } (v.we || []).forEach(k => { if (!m[k]) return; m[k].days.add(d); if (m[k].r !== 'S') m[k].j.push(v); }); });   // 業務員陪同事拜訪那天也算出門（和 Sales 頁一樣），但不算自己的拜訪
  D.maps.forEach(x => { if (m[x[0]] && inD(x[1])) m[x[0]].g += x[2]; });
  const work = D.days.filter(d => inD(d[0]) && d[1] && (one || d[0] !== D.today)).map(d => d[0]), hf = new Set(D.days.filter(d => d[1] === 2).map(d => d[0])), P = Object.values(m);   // hf＝上班的週六：早上或下午有去都算；上午請假、整天沒去＝On leave
  P.forEach(x => {
    x.lo = (D.leave || []).filter(l => l[0] === x.e && inD(l[1])); const full = new Set(x.lo.filter(l => (hf.has(l[1]) ? lvAm(l) : l[2] === 'AP')).map(l => l[1]));
    x.k = x.x ? 'g' : x.v.length || x.j.length ? '' : one && !work.length ? 'g' : x.g ? 'o' : 'z'; if (x.k === 'z' && work.length && work.every(d => full.has(d))) x.k = 'l'; x.tm = x.t || x.s;
    x.miss = work.filter(d => !x.days.has(d) && !full.has(d)).length;
  });
  const S = P.filter(x => x.r === 'S' && !x.x), L = P.filter(x => x.r !== 'S' && !x.x);
  return { p, a, b, one, off: one && !work.length, P, S, L };
}
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), act = x => x.v.length + x.j.length;
const agg = S => { const v = sum(S, x => x.v.length), d = sum(S, x => x.days.size); return { v, d, per: d ? (v / d).toFixed(1) : '–', in: S.filter(x => x.v.length).length, of: S.filter(x => x.k !== 'l').length }; };
// 篩選列：和 Live 同一個比例（board.html 的 scale × 1.15，要改兩邊一起改）
const ZL = [.25, .3333, .5, .6667, .75, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5], ZS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4]; let zuV = 1;
const ZU = () => { const w = innerWidth, h = innerHeight, W0 = outerWidth, H0 = outerHeight, r = devicePixelRatio; if (!w || !h || !W0 || !H0) return zuV; const ok = ZL.filter(u => w * u <= W0 * 1.01 && h * u <= H0 * 1.01), m = ok.filter(u => ZS.some(s => Math.abs(r / u / s - 1) < .012)); return zuV = (m.length ? m : ok.length ? ok : [1]).pop(); };
let sbW = -1;
const fbZ = () => { if (sbW < 0) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;visibility:hidden;width:60px;height:60px;overflow:scroll'; document.body.appendChild(d); sbW = (d.offsetWidth - d.clientWidth) * ZU(); d.remove(); } const w = document.documentElement.clientWidth; const u = ZU(); return w <= 900 ? 1 : Math.max(.7, (w * u - sbW) / 1720) * (w > 1200 ? 1.15 : 1); };
const fbr = (title, G, end) => (document.documentElement.style.setProperty('--fz', fbZ()), `<div class="fbr" style="zoom:${fbZ()}"><h1>${title}</h1>${G.map(g => g[1] ? `<div class="fg"><small>${g[0]}</small>${g[1]}</div>` : '').join('')}${end ? `<i class="sp"></i>${end}` : ''}</div>`);
addEventListener('resize', () => { const e = $('.fbr'), z = fbZ(); if (e) { e.style.zoom = z; document.documentElement.style.setProperty('--fz', z); } });
const seg = (k, cur) => `<div class="sg" role="group" aria-label="Period">${PER.map(x => `<button type="button" data-q="p:${x[0]}" class="${x[0] === cur ? 'on' : ''}" aria-pressed="${x[0] === cur}">${x[1]}</button>`).join('')}</div>`;
const span = c => c.one ? dl(c.a) : dl(c.a < CFG.firstDay ? CFG.firstDay : c.a) + ' to ' + dl(c.b);
const DN = {}; const dname = v => { const n = String(v.n || ''); if (/^(CUSTOMER|V999230001)$/.test(String(v.c).trim())) return 'Customer'; if (n.includes('_')) { const q = n.split('_').map(x => x.trim()).filter(Boolean); return q.slice(q.length > 2 ? 1 : 0).join(' '); } const m = /\(([^()]*)\)\s*$/.exec(n); return m && !/cambodia/i.test(m[1]) ? m[1] : n; };
const secs = c => [...new Set(c.P.map(x => x.s))].filter(s => /^[A-Z]$/.test(s)).sort();
const teams = (c, s) => [...new Set(c.P.filter(x => !s || x.s === s).map(x => x.t).filter(t => /^[A-Z]-\d/.test(t)))].sort();

/* ---------- Home ---------- */
function home() {
  const c = calc(Q.p || 'today'), A = agg(c.S), lv = c.S.filter(x => x.lo.length).length, T = (v, t, n, href, cl) => { const h = `<span class="v ${cl || ''}">${v}</span>${t}${n ? `<br><span class="n">${n}</span>` : ''}`; return href ? `<a class="c" href="${href}">${h}</a>` : `<div class="c">${h}</div>`; };
  const nov = c.S.filter(x => x.k === 'z'), nol = c.L.filter(x => !act(x) && x.k !== 'g' && x.k !== 'l'), far = c.P.flatMap(x => x.v.filter(v => v.d > 400).map(v => [x, v])).sort((p, q) => p[1].t < q[1].t ? 1 : -1), un = unread(), sc = showCase(), U = sc && CASE ? cu('全公司') : null;
  const tab = Q.c || 'nov', TB = [['nov', nov.length, 'No visit sales'], ['nol', nol.length, 'No visit leader'], ['far', far.length, 'Over 400 m'], ['rep', un.length, 'Unread']];
  const byT = (a, b) => a.tm < b.tm ? -1 : a.tm > b.tm ? 1 : a.n < b.n ? -1 : 1, li = x => `<a class="li" href="${c.one && c.p === 'today' ? link('live', { e: x.e }) : link('live')}"><span class="mu tm">${esc(x.tm)}</span><b class="gw">${esc(x.n)}</b></a>`;
  const list = tab === 'far' ? far.map(([x, v]) => `<a class="li" href="${link('live', { v: v.i + '~' + x.e + '~' + v.t.slice(0, 10) })}"><span class="mu tm">${esc(x.tm)}</span><span class="gw"><b>${esc(x.n)}</b><span class="mu">${esc(dname(v))}, ${when(v.t)}</span></span><b class="re">${v.d > 999 ? (v.d / 1000).toFixed(1) + ' km' : v.d + ' m'}</b></a>`)
    : tab === 'rep' ? un.map(a => { const r = a.rp[a.rp.length - 1]; return `<a class="li" href="${link('messages', { m: a.id })}"><span class="mu tm">${esc(a.tm)}</span><span class="gw"><b>${esc(tn(r.by))}</b><span class="mu">${esc(r.en || r.o)}</span></span><span class="mu">${when(r.t)}</span></a>`; }) : (tab === 'nol' ? nol : nov).sort(byT).map(li);
  const row = (n, S, L, u, s, tot) => { const g = agg(S), k = sc && CASE ? cu(u) : null; return `<tr class="${tot ? 'tot' : 'go'}" ${tot ? '' : `data-go="${link('leaders', { s: s })}"`}><td>${n}</td><td>${g.v}</td><td>${g.in}/${g.of}</td><td>${g.per}</td><td>${L.filter(act).length}/${L.length}</td>${sc && CASE ? `<td>${k ? K(k.amt) : '–'}</td><td>${k ? K(k.tgt) : '–'}</td><td class="${k && k.ach != null ? k.ach >= CASE.prog ? 'gn' : 're' : ''}">${k ? pct(k.ach) : '–'}</td><td>${k && k.sub != null ? num(k.sub) : '–'}</td><td>${k ? pct(k.ov) : '–'}</td>` : ''}</tr>`; };
  return `${fbr('Home', [['Period', seg('p', c.p)], ['Dates', `<span class="dv">${span(c)}${c.off ? ', not a working day' : ''}</span>`]])}<div class="wrap">
<div class="tl">${T(A.v, 'sales visits', A.per + ' per sales per day out', link('live'))}${T(`${A.in}/${A.of}`, 'sales checked in', lv ? lv + ' on leave' : '', link('live'), 'gn')}${T(`${c.L.filter(act).length}/${c.L.length}`, 'leaders checked in', 'Own or joined visits', who.role === 'supervisor' ? '' : link('leaders'))}${T(nov.length, 'sales with no visit', '', link('home', { p: Q.p, c: 'nov' }), nov.length ? 're' : '')}</div>
${sc ? U ? `<div class="bar"><h2>This month's cases</h2><span class="mu">Case data to ${dl(CASE.date)}. ${pct(CASE.prog)} of the month has passed.</span></div><div class="tl">${T('$' + num(U.amt), 'disbursed', 'Target $' + num(U.tgt), link('dashboard'))}${T(pct(U.ach), 'of disbursement target', '', link('dashboard'), U.ach >= CASE.prog ? 'gn' : 're')}${T(num(U.units), 'units disbursed', '', link('dashboard'))}${T(num(U.sub), 'valid submissions', '', link('dashboard'))}${T(pct(U.ov), 'overall approval rate', '', link('dashboard'))}</div>` : `<p class="note">${esc(caseErr || 'Loading case numbers…')}${caseErr ? ' 請在 Portal 資料夾點兩下「更新案件資料.bat」。' : ''}</p>` : ''}
<div class="two"><div class="c"><div class="hd"><h2>Sections</h2><span class="mu">Click a section to see its leaders</span></div><div class="tw"><table><thead><tr><th>Section</th><th>Sales visits</th><th>Checked in</th><th>Per day out</th><th>Leaders in</th>${sc && CASE ? '<th>Disbursed</th><th>Target</th><th>Achieved</th><th>Submitted</th><th>Approval</th>' : ''}</tr></thead><tbody>${secs(c).map(s => row('Section ' + s, c.S.filter(x => x.s === s), c.L.filter(x => x.s === s), '科 ' + s, s)).join('')}${who.role === 'head' ? row('PP total', c.S.filter(x => /^[A-Z]$/.test(x.s)), c.L.filter(x => /^[A-Z]$/.test(x.s)), 'PP', '', 1) : ''}</tbody></table></div>${sc && CASE ? '<p class="mu pad">Visits follow the period above. Case numbers are always this month to the case data date.</p>' : ''}</div>
<div class="c"><div class="hd"><h2>To check</h2></div><div class="tabs">${TB.map(x => `<button type="button" data-q="c:${x[0]}" class="${x[0] === tab ? 'on' : ''}" aria-pressed="${x[0] === tab}"><b>${x[1]}</b> ${x[2]}</button>`).join('')}</div><div class="scr" data-sc="chk">${list.join('') || '<p class="pad mu">Nothing to check here.</p>'}</div></div></div>`;
}

/* ---------- Leaders ---------- */
function leaders() {
  const c = calc(Q.p || 'week'), all = c.P.filter(x => x.r !== 'S'), sc = showCase() && CASE;
  if (Q.t && teams(c).includes(Q.t)) return team(c, Q.t);
  const S = secs(c), s = S.includes(Q.s) ? Q.s : '', cards = [];
  S.filter(x => !s || x === s).forEach(k => {
    const mg = all.filter(x => x.s === k && x.r === 'M'), ts = teams(c, k);
    cards.push(`<h2 class="sec">Section ${k}</h2><div class="cards">${mg.map(x => card(c, x, 'Section manager', c.S.filter(y => y.s === k), '科 ' + k, '', sc)).join('')}${ts.map(t => { const l = all.filter(x => x.t === t && x.r === 'L'), sl = c.S.filter(x => x.t === t); return l.length ? l.map(x => card(c, x, 'Supervisor', sl, '組 ' + t, t, sc)).join('') : card(c, null, 'No supervisor listed', sl, '組 ' + t, t, sc); }).join('')}</div>`);
  });
  return `${fbr('Leaders', [['Section', S.length > 1 ? `<div class="sg" role="group" aria-label="Section">${[['', 'All']].concat(S.map(x => [x, x])).map(x => `<button type="button" data-q="s:${x[0]}" class="${x[0] === s ? 'on' : ''}" aria-pressed="${x[0] === s}">${x[1]}</button>`).join('')}</div>` : ''], ['Period', seg('p', c.p)], ['Dates', `<span class="dv">${span(c)}</span>`]])}<div class="wrap">${cards.join('')}</div>`;
}
function card(c, x, role, S, u, t, sc) {
  const g = agg(S), k = sc ? cu(u) : null, f = (v, n, cl) => `<div><b class="${cl || ''}">${v}</b><span>${n}</span></div>`;
  return `<a class="c card" style="color:inherit" href="${t ? link('leaders', { p: Q.p, t }) : link('leaders', { p: Q.p, s: S.length ? S[0].s : '' })}"><div class="hd"><h3>${x ? esc(x.n) : 'Team ' + t}</h3><span class="tag">${t || 'Section ' + (x ? x.s : '')}</span><span class="mu">${role}</span></div>
<div class="g4">${x ? f(x.v.length, 'own visits', !x.v.length && !x.x ? 're' : '') + f(x.j.length, 'joined visits', !act(x) && !x.x ? 're' : '') + f(x.days.size, 'days out') : ''}${f(g.v, 'sales visits')}${f(`${g.in}/${g.of}`, 'sales checked in')}${f(g.per, 'per day out')}</div>
${k ? `<div class="g4 g5">${f(K(k.amt), 'disbursed')}${f(pct(k.ach), 'of target', k.ach == null ? '' : k.ach >= CASE.prog ? 'gn' : 're')}${f(k.sub == null ? '–' : num(k.sub), 'submitted')}${f(pct(k.ov), 'approval')}</div><div class="pb" title="Black line: ${pct(CASE.prog)} of the month has passed"><i style="width:${Math.min(100, (k.ach || 0) * 100)}%"></i><u style="left:${CASE.prog * 100}%"></u></div>` : ''}</a>`;
}
function team(c, t) {
  const P = c.P.filter(x => x.t === t).sort((a, b) => (a.r === 'S') - (b.r === 'S') || b.v.length - a.v.length || (a.n < b.n ? -1 : 1)), sc = showCase() && CASE, k = sc ? cu('組 ' + t) : null, g = agg(c.S.filter(x => x.t === t));
  const T = (v, n, cl) => `<div class="c"><span class="v ${cl || ''}">${v}</span>${n}</div>`;
  return `${fbr('Team ' + esc(t), [['Back to', `<a class="dv bx" href="${link('leaders', { p: Q.p })}">‹ Leaders</a>`], ['Team', `<b class="dv">${esc(t)}</b>`], ['Period', seg('p', c.p)], ['Dates', `<span class="dv">${span(c)}</span>`]], `<a class="dv bx" href="${link('live', { t })}">See on Live (today)</a>`)}<div class="wrap">
<div class="tl">${T(g.v, 'sales visits')}${T(`${g.in}/${g.of}`, 'sales checked in')}${T(g.per, 'visits per day out')}${k ? T('$' + num(k.amt), 'disbursed this month, target $' + num(k.tgt)) + T(pct(k.ach), 'of disbursement target', k.ach >= CASE.prog ? 'gn' : 're') + T(num(k.sub), 'valid submissions, ' + pct(k.ov) + ' approved') : ''}</div>
<div class="c"><div class="tw"><table><thead><tr><th>Name</th><th class="l">Role</th><th>Own visits</th><th>Joined visits</th><th>Days out</th><th>Per day out</th><th>Dealers visited</th><th>Days missed</th><th>Last visit</th></tr></thead><tbody>${P.map(x => { const o = x.r === 'S' ? x.days.size : new Set(x.v.map(v => v.t.slice(0, 10))).size, l = x.v.concat(x.j).map(v => v.t).sort().pop(); return `<tr class="go" data-go="${link('live', { e: x.e })}"><td><b>${esc(x.n)}</b></td><td class="l">${x.r === 'S' ? 'Sales' : x.r === 'L' ? 'Supervisor' : 'Section manager'}</td><td class="${x.v.length || x.x ? '' : 're'}">${x.v.length}</td><td>${x.r === 'S' ? '–' : x.j.length}</td><td>${x.days.size}</td><td>${o ? (x.v.length / o).toFixed(1) : '–'}</td><td>${new Set(x.v.filter(v => dname(v) !== 'Customer').map(v => v.c + '|' + (v.c === 'MANUAL' ? v.n : ''))).size}</td><td class="${x.miss && x.r === 'S' && !x.x ? 're' : ''}">${x.r === 'S' && !x.x ? x.miss : '–'}</td><td>${l ? when(l) : x.lo.length ? 'On leave' : '–'}</td></tr>`; }).join('')}</tbody></table></div></div><p class="mu">Click a name to see today's visits on Live. Days missed counts working days without a visit, not today and not leave.</p>`;
}

/* ---------- Messages：左＝一個人一列，中＝這個人的對話（一筆拜訪一段），右＝點開的那筆拜訪 ---------- */
// 一則提問底下的往來：業務員的回覆（rp）和從這裡追加的訊息（fu），照時間、同一分鐘照 Telegram 訊息編號排
const talk = a => a.rp.concat((a.fu || []).map(x => Object.assign({ fu: 1 }, x))).sort((x, y) => x.t < y.t ? -1 : x.t > y.t ? 1 : (x.m || 0) - (y.m || 0));
const lastOf = a => { const l = talk(a); return l[l.length - 1]; }, lastT = a => { const z = lastOf(a); return z ? z.t : a.t; };
const asks = () => (D && D.asks || []).slice().sort((a, b) => lastT(a) < lastT(b) ? 1 : -1);
// Waiting＝最後說話的是我們、對方還沒回，也沒按 Done；Unread＝自己問的，對方回了還沒看
const mineLast = a => { const z = lastOf(a); return !z || !!z.fu; }, wt = a => !a.dn && mineLast(a), isUn = a => !!a.m && a.rp.length > (msgs[a.id] || 0), unread = () => asks().filter(isUn);
// 超級群組的訊息才有連結；cl 只收數字
const tgl = (a, m) => /^\d+$/.test(a.cl || '') && Number(m) ? `<a ${PHONE ? `href="https://t.me/c/${a.cl}/${Number(m)}" target="_blank" rel="noopener noreferrer"` : `href="tg://privatepost?channel=${a.cl}&post=${Number(m)}"`}>Open in Telegram</a>` : '';
// 追加訊息：先預覽英文，按 Send 才送；每則對話各自記住還沒送的字
const RB = {}, rbOf = id => RB[id] = RB[id] || { text: '', pv: null, err: '', busy: 0 };
function rbox(a) {
  if (!D.admin) return ''; if (a.ro) return '<div class="rb"><span class="mu">View only: this person changed team, or the Telegram group changed. Ask a new question on Live.</span></div>'; const r = rbOf(a.id), e = r.err ? `<p class="re" role="alert">${esc(r.err)}</p>` : '';
  return `<div class="rb"><div class="r">${r.pv ? `<div class="pv"><span class="mu">To ${esc(tn(r.pv.to))}, ${esc(r.pv.group)}</span><p>${esc(r.pv.en)}</p>${r.pv.km ? `<p>${esc(r.pv.km)}</p>` : ''}</div><button class="b k" data-rb="send" ${r.busy ? 'disabled' : ''}>${r.busy ? 'Sending…' : 'Send'}</button><button class="b" data-rb="edit" ${r.busy ? 'disabled' : ''}>Edit</button>`
    : `<textarea id="rbT" rows="1" maxlength="500" aria-label="Message" placeholder="Type in Chinese or English…">${esc(r.text)}</textarea><button class="b k" data-rb="pre" ${r.busy ? 'disabled' : ''}>${r.busy ? 'Translating…' : 'Preview'}</button>`}</div>${e}</div>`;
}
const rbShow = id => { if (page === 'messages' && Q.m === id) { const e = document.querySelector('.rb'), a = D && D.asks.find(x => x.id === id); if (e && a) { e.outerHTML = rbox(a); rbFit(); } } };
const rbFit = () => { const t = $('#rbT'); if (t) { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight + 2) + 'px'; } };
async function rbDo(k) {
  const a = D && D.asks.find(x => x.id === Q.m); if (!a) return; const id = a.id, r = rbOf(id); if (r.busy) return; r.err = '';
  if (k === 'edit') { r.pv = null; rbShow(id); const t = $('#rbT'); if (t) t.focus(); return; }
  if (k === 'pre') {
    const text = r.text.trim(); if (!text) { r.err = 'Type a message first.'; return rbShow(id); }
    r.busy = 1; rbShow(id);
    try { const x = await api('lb_preview', { emp: a.e, team: a.tm, text }); if (!x.ok) throw new Error(x.message || x.error); r.pv = { to: x.to, group: x.group, en: x.en, km: x.km, text, at: Date.now(), rid: Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('') }; }
    catch (e) { r.err = offline(e) ? 'No connection. Please try again.' : e.message; }
    r.busy = 0; return rbShow(id);
  }
  const p = r.pv; if (!p || Date.now() - p.at < 700) return; r.busy = 1; rbShow(id);
  try { const x = await api('lb_more', { id, rid: p.rid, text: p.text, en: p.en, km: p.km }); if (!x.ok) throw new Error(x.message || x.error); RB[id] = null; rbShow(id); if (D) D.ver = ''; load(); }
  catch (e) { r.err = offline(e) ? 'No connection. Tap Send again. It will not be sent twice.' : e.message; }
  r.busy = 0; rbShow(id);
}
const offline = e => e.name === 'AbortError' || e.message === 'Failed to fetch';
document.addEventListener('input', e => { if (e.target.id === 'rbT') { rbOf(Q.m).text = e.target.value; rbFit(); } });
// Done（記在後台，不發訊息）、Undo、Remind（發到群組）；AC＝每則對話正在做的事和錯誤
const AC = {};
async function acDo(id, k) {
  const c = AC[id] = AC[id] || {}; if (c.busy) return; c.busy = k; c.err = ''; render(); const s = session;
  try {
    const x = await api(k === 'rem' ? 'lb_remind' : 'lb_done', k === 'undo' ? { id, off: 1 } : { id }); if (s !== session) return; if (!x.ok) throw new Error(x.message || x.error);
    const a = D && D.asks.find(y => y.id === id); if (a) { if (k === 'rem') { a.rm++; remind(); } else a.dn = k === 'done' ? 1 : 0; D.ver = ''; } load();
  } catch (e) { c.err = offline(e) ? k === 'rem' ? 'No connection. Check Telegram before you remind again.' : 'No connection. Please try again.' : e.message; }
  c.busy = ''; render();
}
const dm = t => t.slice(0, 10) === today() ? t.slice(11, 16) : dl(t.slice(0, 10)).slice(4), visId = a => /^V\d{8}\d+$/.test(a.v || '') ? a.v : '';
const visOf = a => D.visits.find(v => v.i === a.v) || (VS[a.v] || {}).v;
// 這一段在講哪一筆拜訪：車商、拜訪時間；跟拜訪無關的寫提問日期
function about(a) {
  if (!visId(a)) return ['Not about a visit', dl(a.t.slice(0, 10)).slice(4)]; const v = visOf(a); if (v) return [dname(v), dl(v.t.slice(0, 10)).slice(4) + ' ' + v.t.slice(11)];
  const p = String(a.lb || '').split(' · '); return [dname({ n: p[0].trim() }) || 'Visit', (p[1] || '').replace(/^[A-Z][a-z]{2} /, '')];
}
const PK = a => a.k === 'team' ? 'T:' + a.tm : a.e;
const people = () => { const m = new Map(); asks().forEach(a => { const k = PK(a); if (!m.has(k)) m.set(k, []); m.get(k).push(a); }); return [...m].map(([k, l]) => ({ k, l, un: l.filter(isUn).length, wt: l.filter(wt).length })); };
const badge = (n, c) => n ? `<b class="rn ${c || ''}">${n}</b>` : '', says = (a, r) => r ? (r.fu ? r.me ? 'You' : tn(r.by) : tn(r.by)) + ': ' + (r.en || r.o) : (a.m ? 'You' : tn(a.by)) + ': ' + (a.en || a.o);
const shut = {}; let wrF = '', ovB = 0;
function conv(a, cur) {
  const s = a === cur, w = wt(a), o = shut[a.id] == null ? s || w : !shut[a.id], [n, d] = about(a), l = talk(a), z = l[l.length - 1], c = AC[a.id] || {}, dis = c.busy ? 'disabled' : '';
  const bm = (me, who, t, o2, m) => `<div class="bm ${me ? 'me' : ''}">${esc(t)}${o2 ? `<span class="mu">${esc(o2)}</span>` : ''}<span class="mu">${who ? esc(who) + ', ' : ''}${m}</span></div>`, rm = r => w && a.rm && r === z ? `, reminded ${a.rm === 1 ? 'once' : a.rm + ' times'}` : '';
  const st = isUn(a) ? '<span class="tag r">Unread</span>' : w ? '<span class="or">Waiting</span>' : a.dn && mineLast(a) ? '<span class="tag">Done</span>' : '<span class="tag ok">Answered</span>';
  const ac = !D.admin || !mineLast(a) ? '' : a.dn ? `<div class="ac"><button class="b" data-ac="undo" ${dis}>Undo Done</button></div>` : `<div class="ac"><button class="b" data-ac="done" ${dis}>${c.busy === 'done' ? 'Saving…' : 'Done'}</button>${a.ro ? '' : `${s ? '' : '<button class="b" data-ac="write">Write</button>'}<button class="b" data-ac="rem" ${dis || (a.rm >= 3 ? 'disabled' : '')}>${c.busy === 'rem' ? 'Sending…' : a.rm >= 3 ? 'Reminded 3 times' : 'Remind'}</button>`}</div>`;
  const lk = tgl(a, z && z.m || a.mi) + (visId(a) ? '<button class="vb" data-vs>See the visit</button>' : '');
  return `<section class="tp ${s ? 's' : ''}" data-id="${esc(a.id)}"><button class="h" data-cv aria-expanded="${o}"><span class="cv" aria-hidden="true">${o ? '▾' : '▸'}</span><span class="gw"><b>${esc(n)}</b> <span class="mu">${esc(d)}</span>${o ? '' : `<span class="ls">${esc(z ? z.en || z.o : a.en || a.o)}</span>`}</span>${st}</button>${o ? `${lk ? `<div class="lk">${lk}</div>` : ''}<div class="th">${bm(1, a.m ? '' : tn(a.by), a.en || a.o, '', dm(a.t) + rm(undefined))}${l.map(r => bm(r.fu, r.fu && r.me ? '' : tn(r.by), r.en || r.o, !r.fu && r.en && r.o !== r.en ? r.o : '', dm(r.t) + (r.maybe ? ', maybe a reply' : '') + rm(r))).join('')}</div>${ac}${c.err ? `<p class="re ce" role="alert">${esc(c.err)}</p>` : ''}${s ? rbox(a) : ''}` : ''}</section>`;
}
// 還沒回的排最上面；停在同一個人時順序不動，打字或按 Done 才不會跳位置（新的對話放最前面）
let ORD = { k: '', ids: [] };
function order(g) {
  const L = g.l.filter(wt).concat(g.l.filter(a => !wt(a))); if (ORD.k !== g.k) ORD = { k: g.k, ids: L.map(a => a.id) };
  const add = L.filter(a => !ORD.ids.includes(a.id)).map(a => a.id); ORD.ids = add.concat(ORD.ids); return ORD.ids.map(i => L.find(a => a.id === i)).filter(Boolean);
}
function messages() {
  const cur = asks().find(a => a.id === Q.m), ck = cur && PK(cur);
  if (cur) { let n = 0; asks().forEach(a => { if (PK(a) === ck && isUn(a) && (a === cur || (shut[a.id] == null ? wt(a) : !shut[a.id]))) { msgs[a.id] = a.rp.length; n = 1; } }); if (n) { ls.set('seen', JSON.stringify(msgs)); setTimeout(() => { $('#nav').innerHTML = nav(); status(); }); } }
  if (!cur) ORD.k = '';
  const G = people(), F = [['', 'All ' + G.length, G], ['new', 'Unread', G.filter(g => g.un), ''], ['wait', 'Waiting', G.filter(g => g.wt), 'w']], f = F.find(x => x[0] === (Q.f || '')) || F[0], P = {}; D.people.forEach(p => { P[p.e] = p; });
  const name = a => a.k === 'team' ? 'Team ' + a.tm : P[a.e] ? P[a.e].n : a.e, g0 = G.find(g => g.k === ck), pick = g => (g.l.find(isUn) || g.l.find(wt) || g.l[0]).id, vis = cur && visId(cur);
  const row = g => { const a = g.l[0]; return `<a class="li ${g === g0 ? 'on' : ''} ${g.un ? 'nu' : ''}" ${g === g0 ? 'aria-current="true"' : ''} href="${link('messages', { f: Q.f, m: pick(g) })}"><span class="gw"><b>${esc(name(a))}</b>${a.k === 'team' ? '' : ` <span class="mu tm2">${esc(a.tm)}</span>`}<span class="mu ll">${esc(says(a, lastOf(a)))}</span></span><span class="r2"><span class="mu">${dm(lastT(a))}</span>${g.un ? `<span class="lb">Unread${badge(g.un)}</span>` : ''}${g.wt ? `<span class="lb">Waiting${badge(g.wt, 'w')}</span>` : ''}</span></a>`; };
  return `${fbr('Messages', [['Show', `<div class="sg" role="group" aria-label="Show">${F.map(x => `<button type="button" data-q="f:${x[0]}" class="${x === f ? 'on' : ''}" aria-pressed="${x === f}">${x[1]}${x[0] ? badge(x[2].length, x[3]) || ' 0' : ''}</button>`).join('')}</div>`]])}<div class="wrap">
<div class="mc m3 ${cur ? 'has' : ''} ${vis ? 'v3' : ''} ${vis && Q.o ? 'ov' : ''}"><div class="c ml"><div class="scr" data-sc="ml">${G.filter(g => f[2].includes(g) || g === g0).map(row).join('') || '<p class="pad mu">No messages here.</p>'}</div></div>
<div class="c mt">${cur ? `<div class="hd"><a class="b t" href="${link('messages', { f: Q.f })}">‹ List</a><h2>${esc(name(cur))}</h2>${cur.k === 'team' ? '' : `<span class="tag">${esc(cur.tm)}</span>`}</div><div class="cl" data-sc="cl:${esc(ck)}">${order(g0).map(a => conv(a, cur)).join('')}</div>` : `<p class="pad mu">Choose a person on the left.${D.admin ? ` To ask a new question, open a person or a visit on <a href="${link('live', {})}">Live</a>.` : ''}</p>`}</div>${vis ? '<div id="vp"></div>' : ''}</div></div>`;
}
// 打字時的更新：正在打字的那一格留著不動，只換它前後的內容
function around(p, q, keepP, keepQ) { [...p.childNodes].forEach(n => { if (n !== keepP) n.remove(); }); let aft = 0;[...q.childNodes].forEach(n => { if (n === keepQ) aft = 1; else if (aft) p.append(n); else p.insertBefore(n, keepP); }); }
function msgTyping() {
  const n = document.createElement('template'); n.innerHTML = messages(); const N = n.content, B = $('.tp.s'), A = N.querySelector('.tp.s'); if (!A || !B || !A.querySelector('#rbT') || !B.querySelector('#rbT')) return false;
  const k = B.querySelector('.rb'), y = k.getBoundingClientRect().top, my = $('.ml .scr').scrollTop, c = $('.cl'); ['.fbr', '.ml', '.mt>.hd'].forEach(q => $(q).replaceWith(N.querySelector(q))); $('.ml .scr').scrollTop = my;
  around(c, N.querySelector('.cl'), B, A); around(B, A, k, A.querySelector('.rb')); (c.scrollHeight > c.clientHeight + 1 ? c : $('#page')).scrollTop += k.getBoundingClientRect().top - y; vpDraw(); return true;
}

/* 右欄：這筆拜訪的照片、資料和小地圖。元件留著重用，畫面更新時地圖不用重載 */
const VS = {}; let VP = null, vpId = '', vpMap = null, vpMk = null, vpLib = null, vpAt = '';
function vpMount() {
  const s = $('#vp'); if (!s) { vpId = ''; return; }
  if (!VP) { VP = document.createElement('div'); VP.className = 'c vp'; VP.innerHTML = '<div class="hd"><button class="b t" data-vb>‹ Back</button><h2></h2><span class="tag"></span></div><div class="in"></div><div class="gl"><div class="gm"></div><p class="mu gx"></p></div>'; }
  s.replaceWith(VP); vpDraw();
}
const set = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
function vpDraw() {
  const a = D && D.asks.find(x => x.id === Q.m), id = a && visId(a); if (!id || !VP || !VP.isConnected) return; const s = VS[id] = VS[id] || {}, v = visOf(a), [n, d] = about(a), I = VP.querySelector('.in');
  if (vpId !== id) { vpId = id; I.scrollTop = 0; } I.dataset.sc = 'vp:' + id; if (!s.go) vpLoad(id);
  VP.querySelector('h2').textContent = n; VP.querySelector('.tag').textContent = d;
  const km = v && v.d != null ? (v.d > 999 ? (v.d / 1000).toFixed(1) + ' km' : v.d + ' m') + ' from dealer' : '–', P = s.pics, wait1 = s.busy && !('gt' in s) ? '…' : '–';
  const L = v ? [['Purpose', esc(v.p || '–')], ['Distance', v.d > 400 ? `<span class="or">${km}</span>` : km], ['Garage type', esc(s.gt || wait1)], [/ /.test(s.ld || '') ? 'Lead teams' : 'Lead team', esc((s.ld || wait1).replace(/^(\S+) (\S+)$/, '$1, $2'))]].concat(v.w ? [['With', esc(v.w.map(tn).join(', '))]] : [], v.l ? [['Entry', 'Late entry']] : [], v.q ? [['Status', 'Not approved yet']] : []) : [];
  set(I, (P && P.length ? `<div class="ph3 n${Math.min(3, P.length)}">${P.slice(0, 3).map((p, i) => `<button data-pz="${i}" aria-label="${esc(p.label || 'Photo')}, larger"><img src="${esc(p.data)}" alt="${esc(p.label || 'Photo')}"><span>${esc(p.label || '')}${i === 2 && P.length > 3 ? ` +${P.length - 3}` : ''}</span></button>`).join('')}</div>` : s.perr ? '<p class="mu">Photos could not load. <button class="vb on" data-vr>Try again</button></p>' : P ? '' : s.err ? '' : '<p class="mu">Loading photos…</p>')
    + (v ? `<dl>${L.map(x => `<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>${v.nt ? `<div class="nt">${esc(v.nt)}</div>` : ''}<div class="lk"><a href="${link('live', { v: v.i + '~' + v.e + '~' + v.t.slice(0, 10) })}">See the visit on Live</a>${v.la != null ? `<a href="https://www.google.com/maps/search/?api=1&query=${v.la},${v.ln}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>` : ''}</div>` : s.err ? `<p class="mu">${esc(s.err)} <button class="vb on" data-vr>Try again</button></p>` : '<p class="mu">Loading the visit…</p>'));
  vpGeo(v, s);
}
async function vpLoad(id) {
  const s = VS[id], me = session, v0 = D.visits.find(v => v.i === id), ok = () => me === session && VS[id] === s; s.go = s.busy = 1; s.err = s.perr = '';
  const ph = async day => { try { const r = await api('lb_pics', { ids: [id], day }); if (!ok()) return; if (!r.ok) throw new Error(r.error); s.pics = ((r.visits.find(x => x.id === id) || {}).pics || []).filter(p => /^data:image\//.test(p.data)); } catch (e) { s.perr = 1; } if (ok()) vpDraw(); };
  if (v0) ph(v0.t.slice(0, 10));
  try { const r = await api('lb_visit', { id }); if (!ok()) return; if (!r.ok) throw new Error(r.message || r.error); s.v = r.v; s.gt = r.gt; s.ld = r.ld; } catch (e) { if (!ok()) return; if (!v0) s.err = offline(e) ? 'No connection.' : e.message; else s.gt = s.ld = ''; }
  s.busy = 0; if (page === 'messages') { if (!v0 && s.v) render(); else vpDraw(); } if (!v0 && s.v) ph(s.v.t.slice(0, 10));
}
function vpGeo(v, s) {
  const box = VP.querySelector('.gm'), x = VP.querySelector('.gx'), has = v && v.la != null && v.ln != null; box.hidden = !has; x.textContent = has ? '' : v ? 'No location for this visit.' : ''; if (!has || !box.offsetWidth) return;
  if (!vpLib) vpLib = window.maplibregl ? Promise.resolve() : new Promise((ok, no) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'portal/maplibre-gl-4.7.1.css'; document.head.appendChild(c); const j = document.createElement('script'); j.src = 'portal/maplibre-gl-4.7.1.js'; j.onload = ok; j.onerror = no; document.head.appendChild(j); });
  const id = v.i; vpLib.then(() => {
    if (vpId !== id || !box.offsetWidth) return; const c = [v.ln, v.la], k = id + c;
    if (!vpMap) { vpMap = new maplibregl.Map({ container: box, style: 'https://tiles.openfreemap.org/styles/bright', center: c, zoom: 14.5, attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false, touchPitch: false }); vpMap.addControl(new maplibregl.NavigationControl({ showCompass: false })); vpMap.on('error', () => {}); vpMk = new maplibregl.Marker({ color: '#2F66F0' }).setLngLat(c).addTo(vpMap); }
    else { vpMap.resize(); if (vpAt !== k) { vpMk.setLngLat(c); vpMap.jumpTo({ center: c, zoom: 14.5 }); } } vpAt = k;
  }).catch(() => { vpLib = null; if (vpId === id) { box.hidden = !vpMap; x.textContent = vpMap ? '' : 'The map could not load.'; } });
}
async function vpZoom(i) {
  const id = vpId, P = VS[id].pics, p = P && P[i]; if (!p) return; const z = document.createElement('div'), me = session; let k = i; z.className = 'azoom'; z.innerHTML = `<img alt="Photo, large"><button class="b" aria-label="Close">Close</button>${P.length > 1 ? '<button class="b nx" aria-label="Next photo">Next photo</button>' : ''}`;
  const img = z.querySelector('img'), show = async () => { const q = P[k]; img.src = q.full || q.data; const v = VS[id] && (D.visits.find(y => y.i === id) || VS[id].v); if (q.full || !q.thumb || !v) return; try { const r = await api('lb_pics', { ids: [id], day: v.t.slice(0, 10), full: q.id }), g = r.ok && r.visits[0] && r.visits[0].pics[0]; if (g && me === session && /^data:image\//.test(g.data)) { q.full = g.data; if (P[k] === q) img.src = g.data; } } catch (e) {} };
  const off = () => { z.remove(); removeEventListener('keydown', key); }, nx = n => { k = (k + n + P.length) % P.length; show(); }, key = e => { if (e.key === 'Escape') off(); else if (e.key === 'ArrowRight') nx(1); else if (e.key === 'ArrowLeft') nx(-1); };
  z.onclick = e => e.target.closest('.nx') ? nx(1) : off(); addEventListener('keydown', key); document.body.appendChild(z); z.querySelector('button').focus(); show();
}
function msgReset() { [VS, RB, AC, shut].forEach(o => Object.keys(o).forEach(k => delete o[k])); if (vpMap) vpMap.remove(); if (VP) VP.remove(); VP = vpMap = vpMk = null; vpId = vpAt = ORD.k = ''; document.querySelectorAll('.azoom').forEach(x => x.remove()); }
addEventListener('resize', () => { if (page === 'messages') vpDraw(); });
document.addEventListener('click', e => {
  if (page !== 'messages') return; const t = q => e.target.closest(q), id = (t('.tp') || { dataset: {} }).dataset.id, to = o => go('messages', Object.assign({ f: Q.f, m: id }, o)); let b;
  if ((b = t('[data-rb]'))) return rbDo(b.dataset.rb);
  if ((b = t('[data-ac]'))) { if (b.dataset.ac !== 'write') return acDo(id, b.dataset.ac); wrF = 1; shut[id] = 0; return to(); }
  if (t('[data-vs]')) { ovB = 1; shut[id] = 0; return to({ o: 1 }); }
  if (t('[data-vb]')) { if (ovB) { ovB = 0; return history.back(); } return go('messages', { f: Q.f, m: Q.m }); }
  if (t('[data-cv]')) { const o = t('[data-cv]').getAttribute('aria-expanded') === 'true'; if (id === Q.m) { shut[id] = o ? 1 : 0; return render(); } shut[id] = 0; return to(); }
  if ((b = t('[data-pz]'))) return vpZoom(+b.dataset.pz);
  if (t('[data-vr]')) { VS[vpId] = {}; vpDraw(); }
});

/* ---------- 操作 ---------- */
document.addEventListener('click', e => {
  const q = e.target.closest('[data-q]'), a = e.target.closest('[data-a]'), g = e.target.closest('[data-go]');
  if (page === 'approvals' && AV.click(e)) return;
  if (q) { const i = q.dataset.q.indexOf(':'); return go(page, Object.assign({}, Q, { [q.dataset.q.slice(0, i)]: q.dataset.q.slice(i + 1) }, page === 'messages' ? { m: '' } : {})); }
  if (a) { const k = a.dataset.a; if (k === 'login') return login(); if (k === 'refresh') return rfDo(rfRun); if (k === 'out') { const s = session; note = ''; signOut(); revoke(s); } return; }
  if (g) go(...(h => { const [p, s] = h.slice(1).split('?'); return [p, Object.fromEntries(new URLSearchParams(s || ''))]; })(g.dataset.go));
});
addEventListener('hashchange', () => { if (/^#go=/.test(location.hash)) return location.reload(); if (location.hash !== last) route(); });
$('#app').innerHTML = '<div id="nav"></div><main><div id="page"></div></main>';
setInterval(() => { if (session && who && !document.hidden && canAp() && !AV.busy() && Date.now() - Math.max(AV.at(), apT) > (page === 'approvals' ? 12e4 : 3e5)) { apT = Date.now(); AV.load(); } }, 5000);   // 待核准的數字：在這一頁 2 分鐘、其他頁 5 分鐘更新一次
// 多久更新一次：停在 Messages，而且 10 分鐘內有自己的問題（或提醒、追加的訊息）還沒人回＝5 秒；其他時候 1 分鐘。上一次還沒回來就不送下一次
const FAST = 5000, SLOW = 60000, WAIT = 600000, rmN = {}, rmT = {};
function remind() { (D.asks || []).forEach(a => { if (a.id in rmN && a.rm > rmN[a.id]) rmT[a.id] = Date.now(); rmN[a.id] = a.rm; }); }
const waiting = () => page === 'messages' && !err && !!D && (D.asks || []).some(a => { const l = talk(a), z = l[l.length - 1], T = x => Date.parse(x.t.replace(' ', 'T') + ':00+07:00'); return !a.dn && (a.m && !a.rp.length || z && z.fu && z.me) && Date.now() - Math.max(T(z && z.fu && z.me ? z : a), rmT[a.id] || 0) < WAIT; });
setInterval(() => { if (session && !document.hidden && !TAB[page] && page !== 'dashboard' && Date.now() - tried >= (waiting() ? FAST : err ? 10000 : SLOW)) load(); }, 1000);
document.addEventListener('visibilitychange', () => { if (session && !document.hidden && Date.now() - at > 60000) load(); });
const old = ls.get('session'); ls.del('session'); ls.del('who'); try { localStorage.removeItem('lbt_last'); } catch (e) {} revoke(old);   // 以前放 7 天的登入：清掉
const goT = (/^#go=([0-9a-f]{64})$/.exec(location.hash) || [])[1]; if (/^#go=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
if (goT) { const s = session; session = ''; who = null; ['session', 'who', 'act', 'left'].forEach(ss.del); revoke(s); goLogin(goT); } else if (session) {
  const gap = Date.now() - (+ss.get('left') || 0); ss.del('left');
  if (gap > RELOAD || (performance.getEntriesByType('navigation')[0] || {}).type === 'back_forward') { const s = session; signOut(); revoke(s); } else if (!idle()) { route(); load(); }
} else login();
document.addEventListener('change', e => { if (e.target.id === 'lvs') location.hash = link(e.target.value); });
loadCase();
})();
