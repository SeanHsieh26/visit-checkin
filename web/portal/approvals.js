// Approvals 頁：讀寫正式後台（和手機 Portal 的 Approvals 同一套規則）。只有 head 看得到；後台也只收使用者本人的通行證。
// 核准、拒絕送出後會真的通知業務員，不能收回，所以：核准以外的按鈕都要再按 Confirm（在同一個位置，出現後 0.7 秒內按不算）；送出後沒收到回覆時不自動重送。
window.PORTAL_APPROVALS = function (X) {
'use strict';
const { esc, tn, dl, ic, fbr } = X;
const TYPE = { '建檔': "Mapping didn't match", '搬家': 'Dealer moved', '手動': 'Manual check', '位置確認': 'Location check', '歇業': 'Closed / not found', '資料修改': 'Phone / photos update' };
let AP = null, at = 0, err = '', loading = false, busy = false, tab = 'a', cur = '', arm = '', armT = 0, msg = '', bad = '', rej = false, why = '', other = '', gen = 0;
let use = {}, sel = new Set(), far = { pick: '', cnt: true, join: true };
const DET = {}, PH = {}, VP = {};   // 明細、照片（只在記憶體，登出就清掉）
let pass = null;

/* ----- 後台 ----- */
async function call(action, body, ms) {
  for (let i = 0; ; i++) {
    if (!pass || pass.exp - Date.now() < 60000) { const r = await X.api('lb_pass'); if (!r.ok) { if (r.error === 'login') X.out(); throw new Error(r.message || 'Approvals is not open for this account.'); } pass = r; }
    const r = await X.prod(Object.assign({ action, pass: pass.pass }, body || {}), ms);
    if (r.error === 'auth' && !i) { pass = null; continue; }   // 通行證過期：後台還沒做任何事，換一張再送
    return r;
  }
}
const items = () => !AP ? [] : AP.far.map(x => ({ k: 'far:' + x.id, t: 'far', x })).concat(AP.late.map(x => ({ k: 'late:' + x.id, t: 'late', x })), AP.approvals.map(x => ({ k: 'case:' + x.id, t: 'case', x })), AP.info.map(x => ({ k: 'info:' + x.id, t: 'info', x })));
const sups = () => AP ? AP.sup.map(x => ({ k: 'sup:' + x.key, t: 'sup', x })) : [];
const listOf = () => tab === 'v' ? sups() : tab === 'a' ? items() : [];
const find = () => listOf().find(i => i.k === cur);
const count = () => items().length + sups().length;
async function load() {
  if (loading) return; loading = true; const g = gen;
  try {
    const r = await call('dm_approvals'); if (g !== gen) return; if (!r.ok) throw new Error(r.message || r.error);
    ['approvals', 'info', 'far', 'late', 'sup', 'inconsistent'].forEach(k => { r[k] = r[k] || []; });
    const first = !AP; AP = r; at = Date.now(); err = '';
    const keys = new Set(AP.sup.map(x => x.key)); sel.forEach(k => { if (!keys.has(k)) sel.delete(k); }); if (arm === 'bulk' && !sel.size) arm = '';
    if (first && !items().length && sups().length) tab = 'v';
    if (cur && !find() && !msg) cur = '';
  } catch (e) { if (g === gen) err = e.name === 'AbortError' || e.message === 'Failed to fetch' ? 'No connection to the approval system.' : e.message; }
  finally { if (g === gen) { loading = false; pickFirst(); X.render(); } }
}
function pickFirst() { if (!cur && !msg && innerWidth > 900) { const l = listOf(); if (l.length) open(l[0].k, 1); } }
function open(k, quiet) { cur = k; msg = ''; bad = ''; arm = ''; rej = false; why = ''; other = ''; use = {}; far = { pick: '', cnt: true, join: true }; detail(); if (!quiet) X.render(); }
async function detail() {
  const i = find(), g = gen; if (!i) return; const k = i.k;
  try {
    if (i.t === 'case' || i.t === 'info') { if (DET[k]) return; const r = await call(i.t === 'case' ? 'dm_case' : 'dx_info', i.t === 'case' ? { caseId: i.x.id } : { id: i.x.id }, 90000); if (g !== gen) return; if (!r.ok) throw new Error(r.message || r.error); DET[k] = r.item; }
    else if (i.t === 'sup') return pics();
    else { if (VP[i.x.vid]) return; const r = await call('dx_vphoto', { ids: [i.x.vid] }, 90000); if (g !== gen) return; VP[i.x.vid] = r.ok && r.visits.length ? r.visits[0].pics : []; }
  } catch (e) { if (g !== gen) return; if (i.t === 'far' || i.t === 'late') VP[i.x.vid] = []; else if (cur === k) bad = 'Could not load this item. Press Refresh. ' + e.message; }
  if (cur === k) X.render();
}
// 照片：先拿正在看的，再預先拿後面幾筆
let pl = false;
async function pics() {
  if (pl) return; const g = gen, l = sups(), n = Math.max(0, l.findIndex(i => i.k === cur)), want = [...new Set(l.slice(n, n + 4).flatMap(i => [i.x.photo, i.x.risk && i.x.risk.photo && i.x.risk.photo.photo]))].filter(f => f && !(f in PH)).slice(0, 4);
  if (!want.length || tab !== 'v') return; pl = true; let r = null;
  try { r = await call('dx_sup_photos', { fids: want }, 90000); } catch (e) {}
  pl = false; if (g !== gen) return; want.forEach(f => { PH[f] = ''; }); if (r && r.ok) r.photos.forEach(p => { PH[p.fid] = p.data || ''; });
  X.render(); pics();
}

/* ----- 送出 ----- */
async function send(action, body, keys) {
  if (busy) return; busy = true; bad = ''; arm = ''; X.render(); const g = gen; let r = null, lost = false;
  try { r = await call(action, body, 180000); } catch (e) { lost = true; }
  if (g !== gen) return; busy = false;
  if (lost) { bad = 'We did not get an answer, so we do not know if it was saved. The list is being checked again. If this item is still here, you can try again.'; X.render(); return load(); }
  if (!r.ok) { bad = r.message || r.error; X.render(); if (/state|done|not_found|case|id/.test(r.error || '')) load(); return; }
  msg = r.message || 'Done.'; keys.forEach(k => { delete DET[k]; }); sel.clear(); X.render(); load();
}
function twice(k, fn) { if (arm === k) { if (Date.now() - armT < 700) return; return fn(); } arm = k; armT = Date.now(); rej = false; far.pick = ''; bad = ''; X.render(); }
const act = {
  tab(v) { tab = v; arm = ''; cur = ''; msg = ''; bad = ''; pickFirst(); X.render(); },
  open(v) { open(v); }, back() { cur = ''; arm = ''; msg = ''; X.render(); },
  next() { const l = listOf(); msg = ''; cur = ''; if (l.length) open(l[0].k); else X.render(); },
  step(v) { const l = listOf(), i = l.findIndex(x => x.k === cur) + +v; if (l[i]) open(l[i].k); },
  chk(v) { if (sel.has(v)) sel.delete(v); else sel.add(v); arm = ''; X.render(); },
  all() { const s = AP.sup.filter(x => !x.risk), on = s.length && s.every(x => sel.has(x.key)); s.forEach(x => on ? sel.delete(x.key) : sel.add(x.key)); arm = ''; X.render(); },
  bulk(v) { const k = [...sel]; if (!k.length) return; const f = () => send('dx_sup_decide', { keys: k, pick: v }, []); v === 'ok' ? f() : twice('bulk', f); },
  one(v) { const i = find(); if (!i) return; const f = () => send('dx_sup_decide', { keys: [i.x.key], pick: v }, []); v === 'ok' ? f() : twice('one', f); },
  use(v) { use[v] = !use[v]; bad = ''; X.render(); },
  approve() { const i = find(); if (!i) return; if (i.t === 'info') { const f = () => send('dx_info_decide', { id: i.x.id, decision: 'approve' }, [i.k]); return i.x.type === '歇業' ? twice('approve', f) : f(); }
    const u = Object.keys(use).filter(k => use[k]); if (!u.length) { bad = 'Tick "Use this location" for at least one person.'; return X.render(); } send('dm_decide', { caseId: i.x.id, decision: 'approve', use: u }, [i.k]); },
  dec(v) { const i = find(); if (i) twice(v, () => send('dm_decide', { caseId: i.x.id, decision: v }, [i.k])); },
  rej() { if (Date.now() - armT < 700) return; armT = Date.now(); rej = !rej; arm = ''; why = ''; bad = ''; X.render(); }, off() { if (Date.now() - armT < 700) return; arm = ''; far.pick = ''; rej = false; why = ''; bad = ''; X.render(); }, why(v) { why = v; X.render(); },
  rejDo() { const i = find(), t = (why === '*' ? other : why).trim(); if (!i || !t) { bad = 'Choose or write a reason.'; return X.render(); } send(i.t === 'info' ? 'dx_info_decide' : 'dm_decide', Object.assign(i.t === 'info' ? { id: i.x.id } : { caseId: i.x.id }, { decision: 'reject', reason: t }), [i.k]); },
  far(v) { far = { pick: v, cnt: v !== 'no', join: v !== 'no' }; armT = Date.now(); X.render(); }, cnt() { far.cnt = !far.cnt; X.render(); }, join() { far.join = !far.join; X.render(); },
  farDo() { const i = find(); if (Date.now() - armT < 700) return; if (i && far.pick) send('dx_ck_decide', { id: i.x.id, pick: far.pick, count: far.cnt, join: far.join }, [i.k]); },
  late(v) { const i = find(); if (!i) return; const f = () => send('dx_ck_decide', { id: i.x.id, pick: v }, [i.k]); v === 'ok' ? f() : twice('late' + v, f); },
  zoom(v, el) { const d = document.createElement('div'); d.className = 'azoom'; d.innerHTML = '<img alt="Photo, large"><button class="b" aria-label="Close">Close</button>'; d.querySelector('img').src = el.querySelector('img').src; const off = () => { d.remove(); removeEventListener('keydown', esc1); }, esc1 = e => { if (e.key === 'Escape') off(); }; d.onclick = off; addEventListener('keydown', esc1); document.body.appendChild(d); d.querySelector('button').focus(); }
};

/* ----- 畫面 ----- */
const dist = m => m > 999 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m', gmap = (a, b) => `https://www.google.com/maps/search/?api=1&query=${+a},${+b}`;
const B = (a, v, t, c, off) => `<button type="button" class="b ${c || ''}" data-ap="${a}" data-v="${esc(v || '')}" ${off || busy ? 'disabled' : ''}>${t}</button>`;
const cf = (t, d, x, no, a, v, l, c, off) => `<div class="cf ${c}" role="group" aria-label="${t}"><div class="ct"><b>${t}</b>${d ? `<span class="mu">${d}</span>` : ''}${x || ''}</div><div class="cb">${B(no, '', 'Cancel')}${B(a, v, l, c, off)}</div></div>`;
const ask = (k, t, d, a, v, l, c) => arm === k ? cf(t, d, '', 'off', a, v, l, c) : '';
const img = (d, l) => /^data:image\//.test(d || '') ? `<figure><button type="button" class="ph" data-ap="zoom" aria-label="Enlarge: ${esc(l)}"><img src="${esc(d)}" alt="${esc(l)}"></button><figcaption>${esc(l)}</figcaption></figure>` : '';
const imgs = l => { const h = l.map(p => img(p.data, p.label)).join(''); return h ? `<div class="phs">${h}</div>` : '<p class="mu">No photo</p>'; };
const kv = l => `<dl class="kv">${l.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const tg = (t, c) => `<span class="tag ${c || ''}">${esc(t)}</span>`;
function row(i) {
  const x = i.x, v = { far: () => [tg('Far check-in, ' + dist(x.dist), 'r'), tn(x.who), x.dealer, x.time], late: () => [tg('Late check-in', 'w'), tn(x.who), x.dealer, x.time], case: () => [tg(x.closed ? 'Reported closed' : TYPE[x.type] || x.type, x.closed ? 'r' : 'w'), x.name, x.code + ', ' + x.people + ' people sent', ''], info: () => [tg(TYPE[x.type] || x.type, x.type === '歇業' ? 'r' : ''), x.name, tn(x.who) + ' (' + x.team + ')', x.time],
    sup: () => ['', tn(x.who), x.dealer + (x.kind === 'join' ? ', joined ' + tn(x.by) : ', own visit'), x.time] }[i.t]();
  const mark = i.t === 'sup' ? (x.risk ? tg('Suspicious', 'r') : '') + (x.late ? tg('Late', 'w') : '') + (x.dist > 400 ? tg(dist(x.dist) + ' away', 'r') : '') : v[0];
  const main = `<button type="button" class="li ${i.k === cur ? 'on' : ''}" data-ap="open" data-v="${esc(i.k)}" ${i.k === cur ? 'aria-current="true"' : ''}><span class="gw"><b>${esc(v[1])}</b><span class="mu">${esc(v[2])}</span>${mark ? `<span class="tgs">${mark}</span>` : ''}</span><span class="mu">${esc(v[3])}</span></button>`;
  return i.t === 'sup' ? `<div class="sr"><label><input type="checkbox" data-ap="chk" data-v="${esc(x.key)}" ${sel.has(x.key) ? 'checked' : ''} ${busy ? 'disabled' : ''} aria-label="Select ${esc(tn(x.who))}, ${esc(x.dealer)}"></label>${main}</div>` : main;
}
const wait = '<p class="mu">Loading…</p>';
let pts = [];
const mapBox = l => { pts = l.filter(p => p && p.la != null && p.lo != null); return pts.length ? '<div class="amap" id="amap"></div><p class="mu lg2">' + pts.map(p => `<span><i style="background:${p.c}">${esc(p.m)}</i> <a href="${gmap(p.la, p.lo)}" target="_blank" rel="noopener">${esc(p.l)}</a></span>`).join('') + '</p>' : ''; };
const COL = ['#2F66F0', '#0B7A3B', '#B25E00', '#7A3FC4', '#0E7C86', '#A3195B'];
const rejBox = R => rej ? cf('Reject: choose a reason', 'The reason is sent to the salespeople.', `<div class="rs">${R.map(r => B('why', r, esc(r), why === r ? 'k' : '')).join('')}${B('why', '*', 'Other reason', why === '*' ? 'k' : '')}</div>${why === '*' ? `<input id="apo" class="inp" maxlength="200" placeholder="Write the reason in English" aria-label="Other reason" value="${esc(other)}">` : ''}`, 'rej', 'rejDo', '', 'Confirm: Reject', 'rs1', !why) : '';
function body(i) {
  const x = i.x; let h = '', f = '', t = '', s = '';
  if (i.t === 'sup') {
    const k = x.risk, ph = fid => !fid ? '<p class="mu">No photo</p>' : fid in PH ? PH[fid] ? `<div class="phs one">${img(PH[fid], 'Visit photo')}</div>` : '<p class="mu">Photo not available</p>' : wait, ln = o => esc([o.who ? tn(o.who) + (o.team ? ' (' + o.team + ')' : '') : '', o.dealer, o.time].filter(Boolean).join(', '));
    t = esc(tn(x.who)); s = `<span class="mu">${esc(x.roleEn)}</span>${tg(x.kind === 'join' ? 'Joined ' + tn(x.by) + (x.byTeam ? ' (' + x.byTeam + ')' : '') : 'Own visit')}${x.late ? tg('Late check-in', 'w') : ''}`;
    h = (k ? `<div class="risk"><b>Suspicious. We suggest rejecting.</b>${k.photo ? `<span>Same photo as ${ln(k.photo)}</span>` : ''}${k.fast ? `<span>Moved too fast: ${esc(k.fast.km)} km in ${esc(k.fast.min)} min, from ${ln(k.fast)}</span>` : ''}</div>` : '')
      + `<div class="ab"><div>${k && k.photo && k.photo.photo ? `<p><b>This check-in</b></p>${ph(x.photo)}<p><b>Earlier check-in</b></p>${ph(k.photo.photo)}` : ph(x.photo)}</div>${kv([['Dealer', `<b>${esc(x.dealer)}</b>`], ['Visit time', esc(x.time) + (x.late ? ', sent ' + esc(x.sent) : '')], x.late && x.reason && ['Late reason', esc(x.reason)], ['Distance', x.dist == null ? 'Dealer has no saved location' : `<span class="${x.dist > 400 ? 're' : ''}">${dist(x.dist)} from the dealer</span>`], ['Purpose', esc(x.purpose)], ['With', x.with.length ? esc(x.with.map(tn).join(', ')) : 'Nobody'], x.note && ['Note', esc(x.note)]])}</div>`;
    const l = sups(), n = l.findIndex(y => y.k === i.k); f = ask('one', 'Reject this visit?', 'It will not count.', 'one', 'no', 'Confirm: Reject', 'rs1') || `<span class="mu">${n + 1} of ${l.length}</span>${B('step', '-1', '‹ Previous', '', !n)}${B('step', '1', 'Next ›', '', n === l.length - 1)}<i class="sp"></i>${B('one', 'no', 'Reject', 'rd')}${B('one', 'ok', 'Approve', 'gr')}`;
  } else if (i.t === 'far' || i.t === 'late') {
    const v = VP[x.vid]; t = esc(tn(x.who)); s = `<span class="mu">${esc(x.roleEn)}</span>${i.t === 'far' ? tg('Far check-in, ' + dist(x.dist), 'r') : tg('Late check-in', 'w')}`;
    const p = v ? imgs(v) : wait;
    if (i.t === 'far') {
      h = (x.back ? `<div class="note"><b>Location check finished${x.back.when ? ', ' + esc(x.back.when) : ''}: ${esc(x.back.result)}</b>${x.back.m != null ? ` Their check-in is ${dist(x.back.m)} from the dealer location now.` : ''}</div>` : '') + (x.open ? `<div class="note"><b>A location check is already open for this dealer.</b> ${esc(x.open)}</div>` : '')
        + `<div class="ab"><div>${p}</div><div>${mapBox([x.lat != null && { la: x.lat, lo: x.lng, m: '1', c: COL[0], l: 'Where they checked in' }, x.dlat != null && { la: x.dlat, lo: x.dlng, m: 'D', c: '#15181D', l: 'Where the dealer is saved' }])}${kv([['Dealer', `<b>${esc(x.dealer)}</b> ${esc(x.code)}`], ['Checked in', esc(x.time) + (x.acc != null ? `, GPS ±${esc(x.acc)} m` : '')], ['Distance', `<span class="re">${dist(x.dist)} from the saved location</span>`], ['Their note', x.note ? esc(x.note) : 'No note'], ['Purpose', esc(x.purpose)], ['With', x.with.length ? esc(x.with.map(tn).join(', ')) : 'Nobody'], x.past.length && ['Far, last 30 days', x.past.map(esc).join('<br>')]])}</div></div>`;
      const w = x.open ? ['wait', 'Wait for the open check'] : ['send', 'Send people to check'], N = { ok: 'Approve', no: 'Reject', send: w[1], wait: w[1] }[far.pick];
      const box = `<label><input type="checkbox" data-ap="cnt" ${far.cnt ? 'checked' : ''}> Count this visit for ${esc(tn(x.who))}</label>${x.with.length ? `<label><input type="checkbox" data-ap="join" ${far.join ? 'checked' : ''}> Count joins for ${esc(x.with.map(tn).join(', '))}</label>` : ''}`;
      f = far.pick ? cf(N + (far.pick === 'ok' || far.pick === 'no' ? ' this check-in?' : '?'), { ok: 'The saved dealer location stays the same.', no: 'You do not accept it.', send: '2 colleagues will check the location. It comes back here with the result.', wait: 'It comes back here when that check is finished.' }[far.pick], box, 'off', 'farDo', '', 'Confirm: ' + ({ send: 'Send', wait: 'Wait' }[far.pick] || N), { ok: 'gr', no: 'rs1' }[far.pick] || 'k')
        : `<i class="sp"></i>${x.back ? '' : B('far', w[0], w[1], 'wd')}${B('far', 'no', 'Reject', 'rd')}${B('far', 'ok', 'Approve', 'gr')}`;
    } else {
      h = (x.join ? `<div class="note"><b>A salesperson added them to a visit near this time.</b> ${esc(tn(x.join.by))} (${esc(x.join.team)}) checked in at ${esc(x.join.dealer)} at ${esc(x.join.time)}, ${esc(x.join.min)} minutes apart.</div>` : '') + `<div class="ab"><div>${p}</div>${kv([['Dealer', `<b>${esc(x.dealer)}</b> ${esc(x.code)}`], ['Visit time', esc(x.time)], ['Sent at', esc(x.sent)], ['Reason', esc(x.note)], ['Purpose', esc(x.purpose)], x.photoTime && ['Photo taken', esc(x.photoTime)], ['Sent from', x.dist == null ? 'Dealer has no saved location' : `<span class="${x.dist > 400 ? 're' : ''}">${dist(x.dist)} from the dealer</span>`], x.other && x.other.length && ['Other check-ins that day', x.other.map(v => esc(v.time + ', ' + v.dealer)).join('<br>')]])}</div>`;
      f = ask('lateno', 'Reject this check-in?', 'It will not count.', 'late', 'no', 'Confirm: Reject', 'rs1') || ask('latejoin', 'Count as join?', x.join ? 'Counted as a join with ' + esc(tn(x.join.by)) + '.' : '', 'late', 'join', 'Confirm: Count as join', 'k') || `<i class="sp"></i>${B('late', 'no', 'Reject', 'rd')}${x.join ? B('late', 'join', 'Count as join') : ''}${B('late', 'ok', 'Approve', 'gr')}`;
    }
  } else if (i.t === 'info') {
    const d = DET[i.k], close = x.type === '歇業'; t = esc(x.name); s = `<span class="mu">${esc(x.code)}</span>${tg(TYPE[x.type] || x.type, close ? 'r' : '')}`;
    if (!d) h = wait; else {
      const b = d.before || { photos: [] }, a = d.after;
      h = kv([['Reported by', `${esc(tn(d.who))} (${esc(d.team)}), ${esc(d.time)}`], d.note && ['Note', esc(d.note)], d.lat != null && ['Where they were', `<a href="${gmap(d.lat, d.lng)}" target="_blank" rel="noopener">Open in Google Maps</a>${d.dist !== '' && d.dist != null ? ', ' + dist(+d.dist) + ' from the saved location' : ''}`], d.merged.length && ['Also reported by', d.merged.map(m => esc(`${tn(m.who)} (${m.team}), ${m.time}`)).join('<br>')]])
        + `<div class="ba"><div><h3>Before</h3>${close ? '<p>Open, in the dealer list</p>' : `<p>Phone: ${b.phone ? esc(b.phone) : 'none'}</p>`}${imgs(b.photos)}</div><div><h3>After</h3>${close ? `<p class="re"><b>${esc(a.reason)}</b></p><p class="mu">Removed from the dealer list, search, nearby and dealer mapping. The big group is told.</p>${a.photos.length ? imgs(a.photos) : ''}` : `<p>Phone: ${a.phone ? `<b>${esc(a.phone)}</b>` : 'no change'}</p>${imgs(a.photos)}`}</div></div>`;
      f = rejBox(close ? ['Dealer is still open', 'Wrong dealer', 'Need more proof'] : ['Wrong number', 'Photos unclear', 'Not the same dealer']) || ask('approve', 'Approve closed?', 'The dealer is removed from the list. The big group is told.', 'approve', '', 'Confirm: Approve closed', 'gr') || `<i class="sp"></i>${B('rej', '', 'Reject', 'rd')}${B('approve', '', close ? 'Approve closed' : 'Approve', 'gr')}`;
    }
  } else {
    const c = DET[i.k]; t = esc(x.name); s = `<span class="mu">${esc(x.code)}, ${esc(x.kind)}</span>${tg(x.closed ? 'Reported closed' : TYPE[x.type] || x.type, 'w')}`;
    if (!c) h = wait; else {
      const loc = c.type === '搬家' || c.type === '位置確認', b = c.before;
      h = (c.how ? `<p class="mu">${esc(c.how)}</p>` : '') + `<div class="ab"><div>${mapBox(c.people.map((p, n) => ({ la: p.lat, lo: p.lng, m: String(n + 1), c: COL[n % 6], l: tn(p.name) })).concat(c.old ? [{ la: c.old.lat, lo: c.old.lng, m: 'D', c: '#15181D', l: 'Saved now' }] : [], c.proposed ? [{ la: c.proposed.lat, lo: c.proposed.lng, m: 'P', c: '#B3261E', l: 'Proposed' }] : []))}</div><div>${c.dists.length ? `<h3>Distances</h3>${kv(c.dists.map(d => [esc(d.a.split(' ↔ ').map(tn).join(' to ')), `<b class="${d.m <= 25 ? 'gn' : d.m <= 40 ? 'or' : 're'}">${dist(d.m)}</b>`]))}` : ''}${loc && c.proposed && c.proposed.moved != null ? `<p>The new location moves the dealer <b>${dist(c.proposed.moved)}</b>.</p>` : ''}${c.closed && (c.missing || []).length ? `<h3>Not sent yet</h3>${kv(c.missing.map(m => [esc(tn(m.name)) + ' (' + esc(m.team) + ')', 'due ' + esc(dl(m.due))]))}` : ''}</div></div>`
        + (loc && b && b.photos.length ? `<h3>Saved now${b.updated ? ', updated ' + esc(b.updated) : ''}</h3>${imgs(b.photos)}` : '')
        + ((c.reports || []).length ? `<h3>Reports</h3>${c.reports.map(r => `<p>${esc(tn(r.who))} (${esc(r.team)}): ${esc(TYPE[r.type] || r.type)}, ${esc(r.time)}${r.merged ? ', added later' : ''}${r.flag ? ', ' + esc(r.flag) : ''}${r.note ? '. ' + esc(r.note) : ''}</p>`).join('')}` : '')
        + `<div class="pp">${c.people.map((p, n) => `<div class="pc"><div><i class="mk" style="background:${COL[n % 6]}">${n + 1}</i> <b>${esc(tn(p.name))}</b> <span class="mu">${esc(p.team)}, ${esc(p.time)}${p.acc ? ', ±' + esc(p.acc) + ' m' : ''}</span></div>${p.closed ? `<p class="re"><b>${/^找不到/.test(p.note) ? "Reported: can't find the dealer" : 'Reported: dealer closed'}</b></p>` : ''}${p.note.replace(/^(歇業|找不到)：?/, '') ? `<p>Note: ${esc(p.note.replace(/^(歇業|找不到)：?/, ''))}</p>` : ''}${p.closed && !p.front ? '' : imgs([{ data: p.front, label: 'Front' }, { data: p.display, label: 'Display' }, { data: p.card, label: 'Name card' }])}${c.closed || p.closed ? '' : `<label class="us"><input type="checkbox" data-ap="use" data-v="${esc(p.id)}" ${use[p.id] ? 'checked' : ''}> Use this location</label>`}</div>`).join('') || '<p class="mu">No photos yet.</p>'}</div>`;
      f = rejBox(["Not the same dealer", 'Photos unclear', "Location doesn't match", 'Dealer closed']) || ask('more', 'Send 1 more person?', 'One more colleague will check this dealer.', 'dec', 'more', 'Confirm: Send 1 more', 'k') || ask('open', 'Still open?', 'The dealer stays in the list. More people are sent if the mapping still needs them.', 'dec', 'open', 'Confirm: Still open', 'k') || ask('closed', 'Approve closed?', 'The dealer is removed from the list.', 'dec', 'closed', 'Confirm: Approve closed', 'rs1') || (c.closed ? `<span class="mu">Approve closed removes the dealer from the list.</span><i class="sp"></i>${B('dec', 'more', 'Send 1 more')}${B('dec', 'open', 'Still open')}${B('dec', 'closed', 'Approve closed', 'rd')}` : `<span class="mu">Approve uses the average of the people you tick.</span><i class="sp"></i>${B('dec', 'more', 'Send 1 more')}${B('rej', '', 'Reject', 'rd')}${B('approve', '', 'Approve', 'gr')}`);
    }
  }
  return `<div class="hd">${B('back', '', '‹ List', 't bk')}<h2>${t}</h2>${s}</div><div class="ad" data-sc="ad:${esc(i.k)}">${h}</div>${bad ? `<p class="ae" role="alert">${esc(bad)}</p>` : ''}<div class="af">${busy ? '<b>Sending… please wait.</b>' : f}</div>`;
}
function html() {
  pts = [];
  const n = items().length, v = sups().length, o = AP ? AP.inconsistent.length : 0, T = [['a', 'Approvals', n], ['v', 'Visits', v], ['i', 'Inconsistent', o]], i = find();
  const top = `${fbr('Approvals', [['Show', `<div class="sg" role="group" aria-label="Show">${T.map(x => `<button type="button" data-ap="tab" data-v="${x[0]}" class="${x[0] === tab ? 'on' : ''}" aria-pressed="${x[0] === tab}">${x[1]}${AP ? ' ' + x[2] : ''}</button>`).join('')}</div>`], ['', '<span class="dv mu">Your decision is sent at once and cannot be undone.</span>']])}<div class="wrap">${err ? `<p class="note">${esc(err)}${AP ? ' This is the last list.' : ''} Press Refresh to try again.</p>` : ''}`;
  if (!AP) return top + (err ? '' : wait) + '</div>';
  if (tab === 'i') return top + `<p class="mu">View only. Dealers mapped after an extra person, and who did not match.</p><div class="c">${AP.inconsistent.map(x => `<div class="li"><span class="gw"><b>${esc(x.name)}</b><span class="mu">${esc(x.code)}, ${esc(x.how)}</span></span><b class="re">${esc(x.who)}</b></div>`).join('') || '<p class="pad mu">No inconsistent points yet.</p>'}</div></div>`;
  const l = listOf(), safe = AP.sup.filter(x => !x.risk), m = sel.size;
  const right = msg ? `<div class="empty">${ic('approvals', 40)}<h2>Done</h2><p style="white-space:pre-line">${esc(msg)}</p>${l.length ? B('next', '', loading ? 'Checking the list…' : 'Next item', 'k', loading) : '<p class="mu">Nothing else is waiting.</p>'}${B('back', '', '‹ List', 't bk')}</div>` : i ? body(i) : `<p class="pad mu">${l.length ? 'Choose an item on the left.' : 'Nothing is waiting for you.'}</p>`;
  return top + `<div class="mc am ${i || msg ? 'has' : ''}"><div class="c ml">${tab === 'v' && l.length ? `<label class="sa"><input type="checkbox" data-ap="all" ${safe.length && safe.every(x => sel.has(x.key)) ? 'checked' : ''} ${safe.length && !busy ? '' : 'disabled'}> Select all ${safe.length}${safe.length < l.length ? ', except suspicious' : ''}</label>` : ''}<div class="scr" data-sc="al${tab}">${l.map(row).join('') || '<p class="pad mu">Nothing waiting.</p>'}</div>${tab === 'v' && l.length ? `<div class="af">${ask('bulk', 'Reject ' + m + ' visits?', 'They will not count.', 'bulk', 'no', 'Confirm: Reject ' + m, 'rs1') || `<span class="mu">${m} selected</span><i class="sp"></i>${B('bulk', 'no', 'Reject ' + m, 'rd', !m)}${B('bulk', 'ok', 'Approve ' + m, 'gr', !m)}`}</div>` : ''}</div><div class="c mt">${right}</div></div></div>`;
}

/* ----- 地圖：同一個地圖元件重複用，重畫頁面時搬回去 ----- */
let map = null, mapEl = null, marks = [], mkey = '', lib = null;
const style = 'https://tiles.openfreemap.org/styles/bright';
function after() {
  const o = document.getElementById('apo'); if (o) o.oninput = () => { other = o.value; };
  const box = document.getElementById('amap'); if (!box) return;
  if (!lib) lib = new Promise((ok, no) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'portal/maplibre-gl-4.7.1.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'portal/maplibre-gl-4.7.1.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const P = pts.slice();
  lib.then(() => {
    if (!box.isConnected) return;
    if (!map) { mapEl = document.createElement('div'); mapEl.className = 'amapin'; box.appendChild(mapEl); map = new maplibregl.Map({ container: mapEl, style, center: [104.92, 11.56], zoom: 12, attributionControl: { compact: true } }); map.addControl(new maplibregl.NavigationControl({ showCompass: false })); map.on('error', () => {}); }
    else if (mapEl.parentNode !== box) { box.appendChild(mapEl); map.resize(); }
    const k = JSON.stringify(P); if (k === mkey) return; mkey = k; marks.forEach(m => m.remove());
    const b = new maplibregl.LngLatBounds(); marks = P.map(p => { const e = document.createElement('i'); e.className = 'mk'; e.style.background = p.c; e.textContent = p.m; e.title = p.l; b.extend([+p.lo, +p.la]); return new maplibregl.Marker({ element: e }).setLngLat([+p.lo, +p.la]).addTo(map); });
    map.fitBounds(b, { padding: 50, maxZoom: 17, duration: 0 });
  }).catch(() => { box.remove(); });
}
function click(e) { const b = e.target.closest('[data-ap]'); if (!b || b.disabled) return false; const f = act[b.dataset.ap]; if (busy && !['zoom'].includes(b.dataset.ap)) { e.preventDefault(); return true; } f(b.dataset.v, b); return true; }
function reset() { gen++; AP = null; pass = null; at = 0; err = msg = bad = cur = arm = why = other = ''; rej = loading = busy = pl = false; sel.clear(); use = {}; tab = 'a'; [DET, PH, VP].forEach(o => Object.keys(o).forEach(k => delete o[k])); document.querySelectorAll('.azoom').forEach(x => x.remove()); if (map) { map.remove(); map = mapEl = null; marks = []; mkey = ''; } }
return { html, after, click, load, reset, count, typing: () => document.activeElement && document.activeElement.id === 'apo', busy: () => busy, at: () => at, err: () => err, refresh() { [DET, VP].forEach(o => Object.keys(o).forEach(k => delete o[k])); Object.keys(PH).forEach(k => { if (!PH[k]) delete PH[k]; }); bad = ''; at = 0; X.render(); return load().then(detail); } };
};
