import jsQR from 'jsqr';
import * as C from './core.js';

/* ================= 상태·저장 ================= */
const LS = 'sajulotto.v1';
const ALARM0 = { on: false, pid: null, h: 8, m: 0 }; // 행운이 강한 날 알림 (기본 꺼짐)
const S = { profiles: [], deleted: [], activeId: null, draws: {}, history: [], tickets: [], tdel: [], tmode: 'profile', hot: { on: false, by: {} }, cview: 'lucky', alarm: { ...ALARM0 } };
const UI = { tab: 'num', period: 'day', form: null, modal: null, busyRound: null, cloud: 'local', delAsk: null, more: false, hotBusy: false, hotErr: '', hotTried: 0, alarmBusy: false, alarmErr: '', fetchFail: false, cmonth: null };

// 안드로이드 앱(Capacitor)에서 실행 중인지
const NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
const nat = (plugin, method, opts) => window.Capacitor.nativePromise(plugin, method, opts || {});
const CAN_SCAN = NATIVE && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

function applyLoaded(j) {
  if (j) Object.assign(S, { profiles: j.profiles || [], deleted: j.deleted || [], activeId: j.activeId || null, draws: j.draws || {}, history: j.history || [], tickets: j.tickets || [], tdel: j.tdel || [], tmode: j.tmode === 'shared' ? 'shared' : 'profile', hot: { on: !!(j.hot && j.hot.on), by: (j.hot && j.hot.by) || {} }, cview: j.cview === 'mine' ? 'mine' : 'lucky', alarm: { ...ALARM0, ...(j.alarm || {}) } });
}
function loadLocal() {
  try { applyLoaded(JSON.parse(localStorage.getItem(LS) || 'null')); } catch (e) { /* 저장소 없음 */ }
}
function saveLocal() {
  const json = JSON.stringify(S);
  try { localStorage.setItem(LS, json); } catch (e) { /* 무시 */ }
  // 앱에서는 기기의 앱 저장소에도 함께 보관 (웹뷰 저장소가 비워져도 복구)
  if (NATIVE) nat('Preferences', 'set', { key: LS, value: json }).catch(() => {});
}
async function restoreNative() {
  if (!NATIVE) return;
  try {
    let had = null;
    try { had = localStorage.getItem(LS); } catch (e) { /* 무시 */ }
    if (had) return;
    const r = await nat('Preferences', 'get', { key: LS });
    if (r && r.value) {
      applyLoaded(JSON.parse(r.value));
      if (!S.profiles.some((p) => p.id === S.activeId)) S.activeId = S.profiles[0] ? S.profiles[0].id : null;
      try { localStorage.setItem(LS, r.value); } catch (e) { /* 무시 */ }
      render();
    }
  } catch (e) { /* 무시 */ }
}

// 계정 저장소(있을 때만): 기기 저장이 지워져도 남도록
let cloud = null;
const pending = {}, busy = {};
const docData = (name) => (name === 'profiles' ? { list: S.profiles, deleted: S.deleted, activeId: S.activeId }
  : name === 'draws' ? { map: S.draws } : name === 'tickets' ? { list: S.tickets.slice(-400), deleted: S.tdel, mode: S.tmode } : { list: S.history.slice(-400) });
async function pump(name) {
  if (busy[name]) return;
  busy[name] = true;
  while (pending[name]) {
    pending[name] = false;
    try { await cloud.db.doc(cloud.base + name).set(docData(name)); } catch (e) { UI.cloud = 'local'; break; }
  }
  busy[name] = false;
}
function save(name) {
  saveLocal();
  if (cloud && cloud.ready) { pending[name] = true; pump(name); }
}
const hkey = (h) => `${h.pid}|${h.type}|${h.key}`;
async function initCloud() {
  try {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    cloud = { db, base: `data/users/${id}/`, ready: false };
    const names = ['profiles', 'draws', 'history', 'tickets'];
    const snaps = await Promise.all(names.map((n) => db.doc(cloud.base + n).get()));
    const data = snaps.map((s) => (s && s.exists ? s.data() : null));
    const before = JSON.stringify(S);
    if (data[0]) {
      const del = new Set([...(data[0].deleted || []), ...S.deleted]);
      const byId = new Map();
      for (const p of [...(data[0].list || []), ...S.profiles]) if (!del.has(p.id)) byId.set(p.id, byId.get(p.id) || { ...p });
      S.profiles = [...byId.values()];
      S.deleted = [...del];
      if (!S.activeId) S.activeId = data[0].activeId || null;
    }
    if (data[1]) S.draws = { ...(data[1].map || {}), ...S.draws };
    if (data[2]) {
      const m = new Map();
      for (const h of [...(data[2].list || []), ...S.history]) if (!m.has(hkey(h))) m.set(hkey(h), { ...h, lines: h.lines.map((l) => [...l]) });
      S.history = [...m.values()].sort((a, b) => a.ts - b.ts);
    }
    if (data[3]) {
      const del = new Set([...(data[3].deleted || []), ...S.tdel]);
      const m = new Map();
      for (const t of [...(data[3].list || []), ...S.tickets]) if (!del.has(t.id) && !m.has(t.id)) m.set(t.id, { ...t, games: t.games.map((g) => ({ n: [...g.n], kind: g.kind || '' })) });
      S.tickets = [...m.values()].sort((a, b) => a.ts - b.ts);
      S.tdel = [...del];
      if (!S.tickets.length || !before.includes('"tickets":[{')) S.tmode = data[3].mode === 'shared' ? 'shared' : S.tmode;
    }
    if (!S.profiles.some((p) => p.id === S.activeId)) S.activeId = S.profiles[0] ? S.profiles[0].id : null;
    cloud.ready = true;
    UI.cloud = 'account';
    saveLocal();
    names.forEach((n, i) => { if (!data[i] || JSON.stringify(S) !== before) { pending[n] = true; pump(n); } });
    render();
  } catch (e) { cloud = null; }
}

/* ================= 도우미 ================= */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const active = () => S.profiles.find((p) => p.id === S.activeId) || null;
const ballCls = (n) => (n <= 10 ? 'b1' : n <= 20 ? 'b2' : n <= 30 ? 'b3' : n <= 40 ? 'b4' : 'b5');
const ball = (n, cls = '') => `<span class="ball ${ballCls(n)} ${cls}">${n}</span>`;
const DOW = ['월', '화', '수', '목', '금'];
const TYPE_KO = { day: '오늘', week: '이번 주', month: '이번 달', mine: '내 로또' };
const TYPE_TAG = { day: '일', week: '주', month: '월' };
const drawTime = (r) => { const d = C.dateOfRound(r); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 20, 45); };
const drawn = (r) => Date.now() >= drawTime(r).getTime();
const roundLabel = (r) => { const d = C.ymd(C.dateOfRound(r)); return `제${r}회 (${d.m}/${d.d} 추첨)`; };

function birthText(p) {
  const t = p.timeKnown ? ` ${pad(p.hh)}:${pad(p.mm)}` : ' 시간 모름';
  return `${p.cal === 'lunar' ? '음력' : '양력'} ${p.y}.${pad(p.m)}.${pad(p.d)}${p.cal === 'lunar' && p.leap ? '(윤달)' : ''}${t}`;
}

const todayKey = () => C.keyOf(C.ymd(new Date()));
// 프로필별 표시 시작일: 앱을 처음 쓴 달의 1일. 그 달 1일부터의 평일 번호를 (지난 날짜 포함) 표시
function ensureSince(p) {
  let v = p.since;
  if (!v) {
    const ts = S.history.filter((h) => h.pid === p.id).map((h) => h.ts).filter((t) => t > 1e12);
    v = ts.length ? C.keyOf(C.ymd(new Date(Math.min(...ts)))) : todayKey();
  }
  v = v.slice(0, 8) + '01';
  if (p.since === v) return false;
  p.since = v;
  return true;
}
// 프로필의 기간별 번호 (같은 날에는 항상 동일)
function compute(p, type, today) {
  const P = C.profilePillars(p);
  if (!P) return null;
  const info = C.periodInfo(type, today);
  const f = C.fortune(P, info);
  if (type === 'month') return { P, info, f, lines: [], days: [] }; // 이번 달: 운 설명 + 요일별 번호 목록
  if (type === 'day') {
    // 오늘: 이번 주 요일별 번호 중 오늘 요일의 1줄 (토·일은 없음)
    const wd = today.getDay();
    if (wd === 0 || wd === 6) return { P, info, f, lines: [], days: [], weekend: true };
    const w = compute(p, 'week', today);
    return { P, info, f, lines: [w.lines[wd - 1]], days: [w.days[wd - 1]], skip: 0, hot: w.hot };
  }
  // 이번 주(월~일): 월~금 각 요일의 일진으로 1줄씩
  const seed = `${C.profileSeed(p.name, P)}|${type}|${info.key}`;
  const sat = C.weekSat(today), lines = [], days = [], seen = new Set();
  // 자주 나온 번호 옵션이 적용된 주: 그 2개를 먼저 넣고 나머지 4개만 사주(오행 비중)로 뽑는다
  const hot = S.hot.by[C.roundOfSaturday(sat)] || null, fixed = hot ? hot.n : [];
  let skip = 0;
  for (let i = 0; i < 5; i++) {
    const dt = C.addDays(sat, i - 5), di = C.periodInfo('day', dt), df = C.fortune(P, di);
    for (let a = 0; a < 50; a++) {
      const l = C.luckyLines(`${seed}|d${i}|${a}`, df.w, 1, fixed)[0];
      if (!seen.has(l.join(','))) { seen.add(l.join(',')); lines.push(l); break; }
    }
    const x = C.ymd(dt);
    if (p.since && C.keyOf(x) < p.since) skip = i + 1; // 표시 시작일(첫 달 1일) 전 날짜는 제외
    days.push({ dow: DOW[i], md: `${x.m}/${x.d}`, p: di.parts[0].p, dom: df.dom, rel: df.rel, ws: C.wealthScore(P, di) });
  }
  return { P, info, f, lines, days, skip, hot };
}
// 표시 시작일이 든 주부터 이번 주까지의 요일별 번호를 기록으로 남김 (지난 날짜도 같은 규칙으로 계산)
function record(p, today) {
  let changed = ensureSince(p);
  if (changed) save('profiles');
  const cur = C.weekSat(today);
  // 정리: 예전 방식의 월 5줄·추첨 전 '오늘' 기록, 아직 시작하지 않은 주의 기록
  const keep = S.history.filter((h) => !(h.type === 'month'
    || (h.type === 'day' && !C.targetRounds(h.type, h.key).some(drawn))
    || (h.type === 'week' && C.fromKey(h.key) > cur)));
  if (keep.length !== S.history.length) { S.history = keep; changed = true; }
  let sat = C.weekSat(C.fromKey(p.since));
  for (let n = 0; sat <= cur && n < 120; n++, sat = C.addDays(sat, 7)) {
    const r = compute(p, 'week', sat);
    if (!r || r.skip >= 5) continue;
    const k = `${p.id}|week|${r.info.key}`;
    const old = S.history.find((h) => hkey(h) === k);
    if (!old) {
      S.history.push({ pid: p.id, type: 'week', key: r.info.key, label: r.info.label, lines: r.lines, dow: true, skip: r.skip, ts: Date.now() });
      changed = true;
    } else if (!old.dow && !C.targetRounds('week', old.key).some(drawn)) {
      old.lines = r.lines; old.dow = true; old.skip = r.skip; // 요일별 방식 이전 기록(추첨 전)만 새 방식으로 교체
      changed = true;
    }
  }
  if (changed) save('history');
}

/* ================= 화면: 번호 ================= */
// 오행의 전통 대응(색·방위·시간)
const POINT = [
  { color: '초록·청색', dir: '동쪽', time: '새벽 3~7시', si: '인·묘시', digit: '3·8' },
  { color: '빨강·분홍', dir: '남쪽', time: '오전 9시~오후 1시', si: '사·오시', digit: '2·7' },
  { color: '노랑·황토색', dir: '중앙', time: '오전 7~9시, 오후 1~3시', si: '진·미시', digit: '5·0' },
  { color: '흰색·은색', dir: '서쪽', time: '오후 3~7시', si: '신·유시', digit: '4·9' },
  { color: '검정·남색', dir: '북쪽', time: '밤 9시~새벽 1시', si: '해·자시', digit: '1·6' },
];
// ① 평일: 오늘의 행운 포인트
function pointCard(f) {
  const e = f.dom, pt = POINT[e];
  return `<section class="card point"><div class="card-h"><h2>오늘의 행운 포인트</h2><span class="chip strong e${e}t">${C.EL_KO[e]}(${C.EL[e]}) 기운</span></div>
    <div class="tiles">
      <div class="tile"><span>색</span><b><i class="dot e${e}"></i>${pt.color}</b></div>
      <div class="tile"><span>방향</span><b>${pt.dir}</b></div>
      <div class="tile"><span>시간대</span><b>${pt.time}</b><small>${pt.si}</small></div>
      <div class="tile"><span>끝자리 숫자</span><b>${pt.digit}</b></div>
    </div>
    <p class="muted tnote">오늘 강한 오행의 전통 대응(색·방위·시간)을 따른 참고·오락용 정보입니다.</p></section>`;
}
const cdText = (ts, done) => {
  const m = Math.ceil((ts - Date.now()) / 60000);
  if (m <= 0) return done;
  return (m >= 60 ? `${Math.floor(m / 60)}시간 ` : '') + `${m % 60}분 남음`;
};
const cd = (ts, done) => `<span class="cd" data-cd="${ts}" data-done="${done}">${cdText(ts, done)}</span>`;
// ③ 토요일: 추첨일 안내
function drawDayCard(p, today) {
  const w = compute(p, 'week', today), r = C.roundOfSaturday(today);
  const at = (h, m) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m).getTime();
  const over = drawn(r);
  return `<section class="card drawday"><div class="card-h"><h2>오늘은 추첨일</h2><span class="muted">제${r}회</span></div>
    ${over ? `<p class="ftext">추첨이 끝났습니다. 당첨 여부를 확인해 보세요.</p><div class="btns"><button class="btn primary" data-act="tab" data-v="check">당첨조회로 가기</button></div>`
      : `<div class="times"><div class="trow"><span>판매 마감 <b>오후 8:00</b></span>${cd(at(20, 0), '마감')}</div><div class="trow"><span>추첨 <b>오후 8:35</b></span>${cd(at(20, 35), '추첨 중')}</div></div>`}
    <h3>이번 주 내 번호</h3>
    ${w.skip >= 5 ? '<p class="muted">이번 주에 받은 번호가 없습니다.</p>' : `<div class="lines compact">${w.lines.map((l, i) => (i < w.skip ? '' : `<div class="line"><span class="lno">${DOW[i]}</span>${l.map((n) => ball(n)).join('')}</div>`)).join('')}</div>`}</section>`;
}
// ④ 일요일: 이번 주 추첨 결과 + 다음 주 미리보기
function sundayCards(p, today) {
  const lastSat = C.addDays(today, -1), key = C.keyOf(C.ymd(lastSat)), r = C.roundOfSaturday(lastSat);
  const h = S.history.find((x) => x.pid === p.id && x.type === 'week' && x.key === key);
  const d = S.draws[r];
  let body;
  const sk = h ? h.skip || 0 : 0;
  if (!h) body = '<p class="ftext">이번 주에 받은 번호가 없습니다.</p>';
  else if (!d) body = `<p class="ftext">이번 주 번호가 기록되어 있습니다. 당첨번호를 조회하면 결과를 보여 드립니다.</p><div class="btns"><button class="btn small primary" data-act="fetch" data-r="${r}" ${UI.busyRound === r ? 'disabled' : ''}>${UI.busyRound === r ? '조회 중…' : '당첨번호 조회'}</button></div>`;
  else {
    const rs = h.lines.slice(sk).map((l) => C.rankOf(l, d));
    const wins = rs.filter((x) => x.rank), best = Math.max(...rs.map((x) => x.hit));
    body = `<p class="ftext">${wins.length ? `<b>${Math.min(...wins.map((x) => x.rank))}등 당첨</b>이 있습니다. (당첨 ${wins.length}줄)` : `당첨된 줄은 없습니다. 가장 많이 맞은 줄은 ${best}개가 일치했습니다.`}</p>
      <div class="win-nums wl2">${d.n.map((n) => ball(n, 'tiny')).join('')}<i>+</i>${ball(d.b, 'tiny')}</div>
      <div class="lines compact">${h.lines.map((l, i) => (i < sk ? '' : lineResult(l, d, h.dow ? DOW[i] : ''))).join('')}</div>`;
  }
  const w = compute(p, 'week', C.addDays(today, 1));
  return `<section class="card lastweek"><div class="card-h"><h2>이번 주 추첨 결과</h2><span class="muted">${roundLabel(r)}</span></div>${body}</section>
  <section class="card preview"><div class="card-h"><h2>다음 주 미리보기</h2><span class="muted">${esc(w.info.label)}</span></div>
    ${wealthDays(w.days, '다음 주')}
    <p class="muted tnote">재물 기운은 일간 기준 재성과 식상의 비중으로 봤습니다. 번호는 월요일부터 이번 주 탭에 표시됩니다.</p></section>`;
}
// 재물 기운이 가장 강한 요일의 위치 (화면과 알림이 같은 기준을 쓴다)
function bestDay(days) {
  let bi = 0;
  days.forEach((x, i) => { if (x.ws > days[bi].ws + 1e-9) bi = i; });
  return bi;
}
// 월~금 요일별 기운과 재물 기운이 가장 강한 날
function wealthDays(days, when) {
  const bi = bestDay(days);
  const b = days[bi];
  return `<div class="week5">${days.map((x, i) => `<div class="wd ${i === bi ? 'best' : ''}"><b>${x.dow}</b><span>${x.md}</span><em class="e${x.dom}t">${C.EL_KO[x.dom]}</em><small>${x.rel}</small></div>`).join('')}</div>
    <p class="ftext">${when}는 <b>${b.dow}요일(${b.md})</b>에 재물 기운이 가장 강합니다. ${C.gz(b.p)}일로 ${C.EL_KO[b.dom]} 기운이 강한 날입니다.</p>`;
}
// 이번 달: 1일부터 이번 주까지의 평일 번호 목록
function monthCard(p, today) {
  const t = C.ymd(today), cur = C.weekSat(today);
  const hs = S.history.filter((h) => h.pid === p.id && h.type === 'week' && C.fromKey(h.key) <= cur).sort((a, b) => (a.key < b.key ? -1 : 1));
  let total = 0, wins = 0, nb = 0;
  const groups = hs.map((h) => {
    const sat = C.fromKey(h.key), r = C.roundOfSaturday(sat), d = S.draws[r], sk = h.skip || 0, bt = boughtSet(p, r);
    const rows = [];
    h.lines.forEach((l, i) => {
      const x = C.ymd(C.addDays(sat, i - 5));
      if (i < sk || x.y !== t.y || x.m !== t.m) return; // 다른 달의 날짜는 그 달 탭에 표시
      const res = d ? C.rankOf(l, d) : null;
      total++; if (res && res.rank) wins++;
      if (bt.has(l.join(','))) nb++;
      rows.push(`<div class="line ${bt.has(l.join(',')) ? 'bt' : ''}"><span class="mday"><b>${x.d}</b>${DOW[i]}</span>${l.map((n) => ball(n, d ? (d.n.includes(n) ? 'hit' : (res.rank === 2 && n === d.b ? 'hit bonus' : 'miss')) : '')).join('')}<span class="rank ${res && res.rank ? 'win r' + res.rank : ''}">${res ? (res.rank ? res.rank + '등' : res.hit + '개') : ''}</span></div>`);
    });
    if (!rows.length) return '';
    return `<div class="mgroup"><div class="rhead"><span>${roundLabel(r)}</span>${drawStatus(r)}</div><div class="lines mlist">${rows.join('')}</div></div>`;
  }).join('');
  return `<section class="card month"><div class="card-h"><h2>이번 달 번호</h2><span class="muted">${total ? `${total}줄${wins ? ` · 당첨 ${wins}줄` : ''}` : ''}</span></div>
    ${groups || `<p class="ftext">아직 표시할 번호가 없습니다.</p>`}
    <p class="muted dnote">${t.m}월 1일부터 이번 주까지의 평일(월~금) 번호입니다. 지난 날짜도 그날의 운으로 뽑은 번호를 보여 주며, 추첨이 끝난 주는 일치 개수와 등수를 함께 표시합니다.${nb ? ' 날짜가 주황색인 줄은 구입한 번호입니다.' : ''}</p></section>`;
}
function pillarCard(P, p) {
  const cols = [['시', P.hour], ['일', P.day], ['월', P.month], ['년', P.year]];
  const cell = (x, isStem) => {
    if (!x) return '<div class="gz none">?</div>';
    const i = isStem ? x.s : x.b, el = isStem ? C.stemEl(i) : C.branchEl(i);
    return `<div class="gz e${el}"><b>${isStem ? C.STEMS[i] : C.BRANCHES[i]}</b><small>${isStem ? C.STEMS_KO[i] : C.BRANCHES_KO[i]}·${C.EL_KO[el]}</small></div>`;
  };
  const nat = C.natalElements(P), tot = nat.reduce((a, b) => a + b, 0);
  const s = C.solarBirth(p);
  const term = !p.timeKnown && s ? C.termOnDate(s.y, s.m, s.d) : null;
  const du = p.gender && s ? C.daeun(P, { ...s, timeKnown: p.timeKnown, hh: p.hh, mm: p.mm }, p.gender, C.ymd(new Date())) : null;
  const duText = du ? (du.cur ? `<b>${C.gz(du.cur.p)}</b> ${C.gzKo(du.cur.p)} (${du.cur.from}~${du.cur.to}년)` : `${du.firstFrom}년부터 시작`) + ` · ${du.fwd ? '순행' : '역행'}, 대운수 ${du.num}` : '';
  return `<section class="card">
    <div class="card-h"><h2>${esc(p.name)}님의 사주</h2><span class="muted">${esc(birthText(p))}</span></div>
    <div class="pillars">${cols.map(([n, x]) => `<div class="pcol"><span class="plabel">${n}주${n === '일' ? ' · 나' : ''}</span>${cell(x, true)}${cell(x, false)}</div>`).join('')}</div>
    <div class="elbar">${nat.map((v, e) => `<div class="elrow"><span class="eln e${e}t">${C.EL_KO[e]}${C.EL[e]}</span><span class="track"><i class="e${e}" style="width:${(v / tot) * 100}%"></i></span><span class="elv">${v}</span></div>`).join('')}</div>
    <p class="muted stline">일간의 힘: <b>${C.STRENGTH_KO[C.strength(P).kind]}</b></p>
    ${du ? `<p class="muted stline dline">지금 대운: ${duText}</p>` : ''}
    ${term ? `<p class="note warn">태어난 날이 절기가 바뀌는 날입니다(${term} 절입). 태어난 시간에 따라 월주가 달라질 수 있어, 시간을 입력하면 더 정확합니다.</p>` : ''}
  </section>`;
}

// 더보기: 총점과 재물운·애정운·소망운 — 사방 레이더(위 총점, 오른쪽 재물, 아래 애정, 왼쪽 소망)
function radarHtml(d, info) {
  const R = 95, k = (v) => (R * v / 100);
  const ty = (150 - k(d.total)).toFixed(1), rx = (150 + k(d.wealth)).toFixed(1);
  const by = (150 + k(d.love)).toFixed(1), lx = (150 - k(d.wish)).toFixed(1);
  const grid = [1, 0.75, 0.5, 0.25].map((t) => { const r = R * t; return `<path d="M150,${150 - r} L${150 + r},150 L150,${150 + r} L${150 - r},150 Z"/>`; }).join('');
  const parts = [['재물운', d.wealth], ['애정운', d.love], ['소망운', d.wish]];
  const best = parts.reduce((a, b) => (b[1] > a[1] ? b : a)), weak = parts.reduce((a, b) => (b[1] < a[1] ? b : a));
  const label = `${TYPE_KO[info.type]} 총점`;
  const aria = `${label} ${d.total}점, 재물운 ${d.wealth}점, 애정운 ${d.love}점, 소망운 ${d.wish}점`;
  return `<div class="radar" role="img" aria-label="${aria}">
      <svg viewBox="0 0 300 300" aria-hidden="true">
        <g class="rgrid">${grid}<path d="M150,55 V245 M55,150 H245"/></g>
        <path class="rpoly" d="M150,${ty} L${rx},150 L150,${by} L${lx},150 Z"/>
        <circle class="rdot t" cx="150" cy="${ty}" r="5"/><circle class="rdot w" cx="${rx}" cy="150" r="5"/><circle class="rdot l" cx="150" cy="${by}" r="5"/><circle class="rdot s" cx="${lx}" cy="150" r="5"/>
        <text class="rl t" x="150" y="26" text-anchor="middle">${label}</text><text class="rv t" x="150" y="45" text-anchor="middle">${d.total}</text>
        <text class="rl x" x="253" y="145">재물운</text><text class="rv x" x="253" y="164">${d.wealth}</text>
        <text class="rl x" x="150" y="266" text-anchor="middle">애정운</text><text class="rv x" x="150" y="285" text-anchor="middle">${d.love}</text>
        <text class="rl x" x="47" y="145" text-anchor="end">소망운</text><text class="rv x" x="47" y="164" text-anchor="end">${d.wish}</text>
      </svg>
    </div>
    <div class="rinsight">${best[1] === weak[1] ? '<div><span>세 기운이 고르게 균형을 이룹니다</span></div>'
      : `<div><span>가장 강한 기운</span><b>${best[0]} ${best[1]}</b></div><div><span>보완할 기운</span><b>${weak[0]} ${weak[1]}</b></div>`}</div>`;
}
// 대운 계산에 넘길 값 (성별이 없으면 대운을 보지 않는다)
function daeunOpt(p) {
  const s = p.gender ? C.solarBirth(p) : null;
  return s ? { gender: p.gender, birth: { ...s, timeKnown: p.timeKnown, hh: p.hh, mm: p.mm } } : {};
}
function moreHtml(d, info, p) {
  const sec = (name, lines) => `<h3>${name}</h3>${lines.map((l) => `<p class="ftext">${esc(l)}</p>`).join('')}`;
  return `<div class="more">
    ${radarHtml(d, info)}
    ${sec('총운', d.general)}${sec('재물운', d.wealthLines)}${sec('애정운', d.loveLines)}${sec('소망운', d.wishLines)}
    ${p && !p.gender ? '<p class="muted dnote">프로필에 성별을 넣으면 대운(10년 흐름)이 함께 보입니다. <button class="link" data-act="edit" data-id="' + p.id + '">프로필 수정</button></p>' : ''}
  </div>`;
}
// 옵션: 자주 나온 번호 2개 + 사주 번호 4개 (기본은 꺼짐 = 사주 번호 6개)
function hotOption(hot, round) {
  const on = S.hot.on;
  let st = '';
  if (UI.hotBusy) st = `<p class="hotst muted">최근 ${C.HOT_SPAN}회 당첨번호를 불러오는 중…</p>`;
  else if (UI.hotErr) st = `<p class="hotst err">${esc(UI.hotErr)}</p>${on ? '<div class="btns"><button class="btn small" data-act="hotretry">다시 시도</button></div>' : ''}`;
  else if (hot) st = `<p class="hotst">최근 ${C.HOT_SPAN}회(제${hot.from}~${hot.to}회)에서 자주 나온 번호 ${hot.n.map((n, i) => `${ball(n, 'tiny hot')}<b>${hot.c[i]}회</b>`).join(' ')}</p><p class="hotst muted">보너스 번호는 세지 않았습니다. 자주 나온 번호라고 해서 당첨 확률이 높아지는 것은 아닙니다.</p>`;
  else if (on && drawn(round)) st = '<p class="hotst muted">이번 주 추첨이 끝나 다음 주 번호부터 적용됩니다.</p>';
  return `<div class="opt"><div class="optrow"><div class="optt"><b>자주 나온 번호 2개 넣기</b><small>${on ? '자주 나온 번호 2개 + 사주 번호 4개로 보여 드립니다. 끄면 사주 번호 6개로 돌아갑니다.' : '1등 당첨에 자주 나오는 번호를 선택하시려면 옵션을 켜주세요'}</small></div>
    <button class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="자주 나온 번호 2개 넣기" data-act="hot" ${UI.hotBusy ? 'disabled' : ''}><i></i></button></div>${st}</div>`;
}
function periodCards(p, today, r) {
  const { info, f, lines, days, weekend, skip, hot } = r;
  const isDay = info.type === 'day';
  const rounds = C.targetRounds(info.type, info.key);
  const bt = isDay || info.type === 'week' ? boughtSet(p, rounds[0]) : new Set();
  return `  <section class="card">
    <div class="card-h"><h2>${TYPE_KO[info.type]}의 운</h2><span class="muted">${esc(info.label)}</span></div>
    <div class="chips">${info.parts.map((x) => `<span class="chip">${x.name} <b>${C.gz(x.p)}</b> ${C.gzKo(x.p)}</span>`).join('')}<span class="chip strong e${f.dom}t">${C.EL_KO[f.dom]}(${C.EL[f.dom]}) 강함 · ${f.rel}</span></div>
    ${f.lines.map((l) => `<p class="ftext">${esc(l)}</p>`).join('')}
    <div class="btns morebtn"><button class="btn small" data-act="more" aria-expanded="${UI.more}">${UI.more ? '접기' : '더보기'}</button></div>
    ${UI.more ? moreHtml(C.detail(r.P, info, `${C.profileSeed(p.name, r.P)}|more|${info.type}|${info.key}`, daeunOpt(p)), info, p) : ''}
  </section>
  ${info.type === 'month' ? monthCard(p, today) : weekend ? `<section class="card weekend"><div class="card-h"><h2>오늘의 행운번호</h2></div>
    <p class="ftext">토요일과 일요일에는 번호를 뽑지 않습니다. 월~금 요일별 번호는 <button class="link big" data-act="period" data-v="week">이번 주</button> 탭에서 볼 수 있습니다.</p></section>${today.getDay() === 6 ? drawDayCard(p, today) : sundayCards(p, today)}` : `<section class="card">
    <div class="card-h"><h2>${isDay ? '오늘의 행운번호' : '이번 주 행운번호'}</h2><span class="muted">${roundLabel(rounds[0])}과 비교</span></div>
    ${skip >= 5 ? '<p class="ftext">이번 주에 표시할 번호가 없습니다. 월요일이 되면 새 주 번호가 나옵니다.</p>' : `<div class="lines bydow">${lines.map((l, i) => (i < skip ? '' : `<div class="dcap"><b>${days[i].dow}요일</b> ${days[i].md} · <span class="hj">${C.gz(days[i].p)}</span> ${C.gzKo(days[i].p)} · <span class="e${days[i].dom}t">${C.EL_KO[days[i].dom]} 강함</span> · ${days[i].rel}</div><div class="line"><span class="lno">${days[i].dow}</span>${l.map((n) => ball(n, hot && hot.n.includes(n) ? 'hot' : '')).join('')}${bt.has(l.join(',')) ? '<span class="bought">구입</span>' : ''}</div>`)).join('')}</div>
    <p class="muted dnote">${isDay ? '오늘 일진의 오행을 반영한 1줄입니다. 이번 주 탭의 같은 요일 줄과 같은 번호입니다.' : '월~금 요일마다 그날 일진의 오행을 반영해 1줄씩 뽑았습니다.'} 끝자리 3·8은 목, 2·7은 화, 5·0은 토, 4·9는 금, 1·6은 수로 봅니다.</p>`}
    ${hotOption(hot, rounds[0])}
  </section>${isDay ? pointCard(f) : `<section class="card wealthweek"><div class="card-h"><h2>이번 주 재물 기운</h2><span class="muted">${esc(info.label)}</span></div>
    ${wealthDays(days, '이번 주')}
    <p class="muted tnote">재물 기운은 일간 기준 재성과 식상의 비중으로 본 참고·오락용 정보입니다.</p>${alarmOption(p)}</section>`}`}
`;
}
/* ---------- 행운이 강한 날 알림 (안드로이드 앱 전용, 기기 안에서만 예약) ---------- */
const ALARM_WEEKS = 8, ALARM_CH = 'luckyday';
const hmText = (h, m) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(m)}`;
const alarmProfile = () => S.profiles.find((x) => x.id === S.alarm.pid) || null;
// 앞으로 8주 동안의 알림 시각: 주마다 재물 기운이 가장 강한 날 하루
function alarmTimes(p, now) {
  const out = [];
  for (let k = 0; k <= ALARM_WEEKS && out.length < ALARM_WEEKS; k++) {
    const sat = C.addDays(C.weekSat(now), 7 * k), w = compute(p, 'week', sat);
    if (!w) break;
    const d = C.addDays(sat, bestDay(w.days) - 5);
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), S.alarm.h, S.alarm.m);
    if (at > now) out.push(at);
  }
  return out;
}
// 날짜로 알림 번호를 정한다 (같은 날은 항상 같은 번호라 겹쳐 예약되지 않음)
const alarmId = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
let alarmJob = Promise.resolve();
// 저장된 설정대로 예약을 다시 맞춘다. changed: 사용자가 설정을 바꾼 경우 오늘 예약도 새로 잡는다
function syncAlarm(changed = true) {
  if (!NATIVE) return alarmJob;
  alarmJob = alarmJob.then(async () => {
    const now = new Date(), p = S.alarm.on ? alarmProfile() : null;
    if (S.alarm.on && !p) { S.alarm = { ...S.alarm, on: false, pid: null }; saveLocal(); }
    let ok = !!p;
    if (p) {
      const perm = await nat('LocalNotifications', 'checkPermissions');
      ok = perm.display === 'granted';
      UI.alarmErr = ok ? '' : ALARM_DENIED;
    }
    const times = ok ? alarmTimes(p, now) : [], keep = new Set(times.map(alarmId));
    const old = ((await nat('LocalNotifications', 'getPending')).notifications || []).map((n) => n.id);
    // 시간이 됐지만 절전 때문에 아직 울리지 않은 오늘 알림은 그대로 둔다
    const drop = old.filter((id) => !keep.has(id) && (changed || !ok || id !== alarmId(now)));
    if (drop.length) await nat('LocalNotifications', 'cancel', { notifications: drop.map((id) => ({ id })) });
    if (!times.length) return;
    await nat('LocalNotifications', 'createChannel', { id: ALARM_CH, name: '행운이 강한 날 알림', importance: 3 });
    await nat('LocalNotifications', 'schedule', { notifications: times.map((d) => ({
      id: alarmId(d), channelId: ALARM_CH, title: '행운이 강한 날',
      body: `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay() - 1]}요일은 이번 주에 재물 기운이 가장 강한 날입니다. (참고·오락용)`,
      isExactNotification: false, schedule: { at: d.toISOString(), allowWhileIdle: true },
    })) });
  }).catch(() => { if (S.alarm.on) UI.alarmErr = '알림을 예약하지 못했습니다. 껐다가 다시 켜 주세요.'; });
  return alarmJob;
}
const ALARM_DENIED = '알림이 허용되어 있지 않습니다. 폰의 설정 > 앱 > 오늘의 사주 로또 > 알림에서 허용해 주세요.';
// 화면을 다시 볼 때마다 8주치를 채우고, 안내가 달라졌으면 화면도 갱신
async function refreshAlarm() {
  if (!NATIVE || !S.alarm.on) return;
  const before = UI.alarmErr;
  await syncAlarm(false);
  if ((UI.alarmErr !== before || !S.alarm.on) && !UI.form && !UI.modal) render();
}
async function toggleAlarm() {
  const p = active();
  if (UI.alarmBusy || !p) return;
  UI.alarmErr = '';
  if (S.alarm.on) S.alarm = { ...S.alarm, on: false };
  else {
    UI.alarmBusy = true; render();
    let ok = false;
    try { ok = (await nat('LocalNotifications', 'requestPermissions')).display === 'granted'; } catch (e) { /* 허용되지 않은 것으로 처리 */ }
    UI.alarmBusy = false;
    if (ok) S.alarm = { ...S.alarm, on: true, pid: p.id }; else UI.alarmErr = ALARM_DENIED;
  }
  saveLocal(); render();
  if (S.alarm.on || !UI.alarmErr) { await syncAlarm(); render(); }
}
async function changeAlarm(v) {
  S.alarm = { ...S.alarm, ...v };
  saveLocal(); await syncAlarm(); render();
}
function alarmOption(p) {
  if (!NATIVE) return '';
  const on = S.alarm.on, o = on ? alarmProfile() : null, next = o ? alarmTimes(o, new Date())[0] : null;
  const st = UI.alarmErr ? `<p class="hotst err">${esc(UI.alarmErr)}</p>`
    : next ? `<p class="hotst">다음 알림: <b>${next.getMonth() + 1}/${next.getDate()}(${DOW[next.getDay() - 1]}) ${hmText(next.getHours(), next.getMinutes())}</b> · ${esc(o.name)}님 기준</p><p class="hotst muted">폰의 절전 상태에 따라 조금 늦게 울릴 수 있습니다. ${ALARM_WEEKS}주 넘게 앱을 열지 않으면 알림이 멈춥니다.</p>` : '';
  return `<div class="opt alarm"><div class="optrow"><div class="optt"><b>행운이 강한 날 알림</b><small>${on ? '주마다 재물 기운이 가장 강한 날, 정한 시간에 알려 드립니다.' : '재물 기운이 가장 강한 날에 알림을 받으시려면 켜 주세요'}</small></div>
    <button class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="행운이 강한 날 알림" data-act="alarm" ${UI.alarmBusy ? 'disabled' : ''}><i></i></button></div>
    ${on ? `<label class="atime"><span>알림 시간</span><input type="time" id="alarmtime" value="${pad(S.alarm.h)}:${pad(S.alarm.m)}" required></label>` : ''}${st}
    ${o && o.id !== p.id ? `<div class="btns"><button class="btn small" data-act="alarmwho">${esc(p.name)}님 기준으로 바꾸기</button></div>` : ''}</div>`;
}
function viewNum() {
  const p = active();
  if (!p) {
    return `<section class="card empty"><h2>사주를 먼저 등록해 주세요</h2>
      <p class="muted">생년월일과 태어난 시간으로 사주를 계산하고, 월~금 요일마다 그날의 운에 맞춘 번호를 1줄씩 뽑아 드립니다.</p>
      <button class="btn primary" data-act="new">프로필 등록</button></section>`;
  }
  const today = new Date();
  record(p, today);
  const mine = UI.period === 'mine';
  const r = compute(p, mine ? 'week' : UI.period, today);
  if (!r) return `<section class="card empty"><h2>사주를 계산할 수 없습니다</h2><p class="muted">생년월일을 확인해 주세요. (지원 범위 1900~2050년)</p><button class="btn" data-act="edit" data-id="${p.id}">프로필 수정</button></section>`;
  return `${pillarCard(r.P, p)}
  <div class="seg four" role="tablist">${['day', 'week', 'month', 'mine'].map((t) => `<button role="tab" aria-selected="${UI.period === t}" class="${UI.period === t ? 'on' : ''}" data-act="period" data-v="${t}">${TYPE_KO[t]}</button>`).join('')}</div>
  ${mine ? mineCards(p) : periodCards(p, today, r)}
  <p class="disclaimer"><b>면책 조항</b> 본 앱이 제공하는 번호와 운세는 명리학 기반의 참고 및 오락용이며, 실제 당첨을 보장하지 않습니다.</p>`;
}

/* ================= 내 로또 (구입한 로또) ================= */
const KIND = { q: '자동', m: '수동' };
// 보기 범위: 프로필별 / 모두 함께
const myTickets = (p) => S.tickets.filter((t) => S.tmode === 'shared' || t.pid === p.id);
function boughtSet(p, round) {
  const set = new Set();
  myTickets(p).forEach((t) => { if (t.round === round) t.games.forEach((g) => set.add(g.n.join(','))); });
  return set;
}
// 구입한 줄이 행운번호와 같은지: 같으면 '프로필 · 요일'
function luckyMatch(p, round, n) {
  const k = n.join(',');
  for (const h of S.history) {
    if (h.type !== 'week' || C.roundOfSaturday(C.fromKey(h.key)) !== round) continue;
    if (S.tmode !== 'shared' && h.pid !== p.id) continue;
    const i = h.lines.findIndex((l, idx) => idx >= (h.skip || 0) && l.join(',') === k);
    if (i >= 0) { const o = S.profiles.find((x) => x.id === h.pid); return `${h.pid !== p.id && o ? o.name + ' · ' : ''}${DOW[i]}요일`; }
  }
  return '';
}
// 지금 살 수 있는 회차 (토요일 오후 8시 판매 마감 이후는 다음 회차)
function buyRound() {
  const now = new Date(), sat = C.weekSat(now), r = C.roundOfSaturday(sat);
  return now.getTime() >= new Date(sat.getFullYear(), sat.getMonth(), sat.getDate(), 20, 0).getTime() ? r + 1 : r;
}
function gameRow(p, round, g, i, d) {
  const res = d ? C.rankOf(g.n, d) : null, lm = luckyMatch(p, round, g.n);
  return `<div class="line"><span class="lno">${'ABCDE'[i]}</span>${g.n.map((n) => ball(n, d ? (d.n.includes(n) ? 'hit' : (res.rank === 2 && n === d.b ? 'hit bonus' : 'miss')) : '')).join('')}${KIND[g.kind] ? `<span class="kind">${KIND[g.kind]}</span>` : ''}<span class="rank ${res && res.rank ? 'win r' + res.rank : ''}">${res ? (res.rank ? res.rank + '등' : res.hit + '개') : ''}</span></div>${lm ? `<div class="lm">행운번호와 같은 줄입니다 (${esc(lm)})</div>` : ''}`;
}
function ticketBlock(p, t, d, withDel) {
  const o = S.profiles.find((x) => x.id === t.pid), dt = C.ymd(new Date(t.ts));
  const ask = UI.delAsk === t.id;
  return `<div class="ticket"><div class="thead"><span class="muted">${t.src === 'qr' ? 'QR 등록' : '직접 입력'} · ${dt.m}/${dt.d}${S.tmode === 'shared' && o ? ' · ' + esc(o.name) : ''}</span>${withDel ? (ask ? `<span class="tdelask"><button class="btn tiny" data-act="delno">취소</button><button class="btn tiny danger" data-act="tdelyes" data-id="${t.id}">삭제 확인</button></span>` : `<button class="btn tiny" data-act="tdel" data-id="${t.id}">삭제</button>`) : ''}</div>
    <div class="lines mlist">${t.games.map((g, i) => gameRow(p, t.round, g, i, d)).join('')}</div></div>`;
}
const drawStatus = (r) => { const d = S.draws[r]; return d ? `<span class="win-nums">${d.n.map((n) => ball(n, 'tiny')).join('')}<i>+</i>${ball(d.b, 'tiny')}</span>` : drawn(r) ? `<button class="btn small primary" data-act="fetch" data-r="${r}" ${UI.busyRound === r ? 'disabled' : ''}>${UI.busyRound === r ? '조회 중…' : '당첨번호 조회'}</button>` : '<span class="muted">추첨 전</span>'; };
// 한꺼번에 정리할 용지: 당첨번호가 있는 회차의 용지 중 당첨된 줄이 하나도 없는 것 (당첨 용지·추첨 전·당첨번호 없는 회차는 남김)
const lostTickets = (p) => myTickets(p).filter((t) => { const d = S.draws[t.round]; return d && !t.games.some((g) => C.rankOf(g.n, d).rank); });
function cleanHtml(p) {
  const n = lostTickets(p).length;
  if (!n) return '';
  return UI.delAsk === 'lost'
    ? `<div class="tclean"><p class="muted">추첨이 끝난 낙첨용지 ${n}장을 전부 삭제합니다. 당첨된 용지와 추첨 전 용지는 남습니다. 삭제한 용지는 당첨조회 통계에서도 빠집니다.</p><div class="btns"><button class="btn small" data-act="delno">취소</button><button class="btn small danger" data-act="tcleanyes">${n}장 삭제</button></div></div>`
    : `<div class="tclean"><button class="btn small" data-act="tclean">추첨 끝난 낙첨용지 전부 삭제</button></div>`;
}
function mineCards(p) {
  const ts = myTickets(p), rounds = [...new Set(ts.map((t) => t.round))].sort((a, b) => b - a);
  const games = ts.reduce((a, t) => a + t.games.length, 0);
  const list = rounds.map((r) => `<div class="mgroup"><div class="rhead"><span>${roundLabel(r)}</span>${drawStatus(r)}</div>${ts.filter((t) => t.round === r).sort((a, b) => b.ts - a.ts).map((t) => ticketBlock(p, t, S.draws[r], true)).join('')}</div>`).join('');
  return `<section class="card mine"><div class="card-h"><h2>내 로또 등록</h2><span class="muted">구입한 로또</span></div>
    <div class="addbtns">${CAN_SCAN ? '<button class="btn primary wide" data-act="scan">QR 스캔 (카메라)</button>' : ''}<label class="btn ${CAN_SCAN ? '' : 'primary'} filebtn">QR 사진으로 등록<input type="file" id="qrfile" accept="image/*"></label><button class="btn" data-act="tnew">QR 주소·번호 입력</button></div>
    <p class="muted tnote">${CAN_SCAN ? '카메라로 용지의 QR을 비추면 회차와 번호를 읽습니다. 잘 안 되면 QR을 찍은 사진을 올리거나,' : '용지의 QR을 찍은 사진을 올리면 회차와 번호를 읽습니다. 사진이 안 읽히면'} QR 주소를 붙여 넣거나 번호를 직접 입력할 수 있습니다.</p>
    <div class="fld modefld"><span>저장·보기 범위</span><div class="seg two"><button class="${S.tmode === 'profile' ? 'on' : ''}" data-act="tmode" data-v="profile">프로필별로 따로</button><button class="${S.tmode === 'shared' ? 'on' : ''}" data-act="tmode" data-v="shared">모두 함께</button></div></div>
  </section>
  <section class="card minelist"><div class="card-h"><h2>${S.tmode === 'shared' ? '구입한 로또 (전체)' : esc(p.name) + '님이 구입한 로또'}</h2><span class="muted">${games ? games + '줄' : ''}</span></div>
    ${list || '<p class="ftext">아직 등록한 로또가 없습니다.</p>'}${cleanHtml(p)}</section>`;
}

/* ================= 화면: 당첨조회 ================= */
function lineResult(line, d, tag, bt) {
  const r = C.rankOf(line, d);
  const balls = line.map((n) => ball(n, d.n.includes(n) ? 'hit' : (r.rank === 2 && n === d.b ? 'hit bonus' : 'miss'))).join('');
  return `<div class="line ${bt ? 'bt' : ''}">${tag ? `<span class="lno">${tag}</span>` : ''}${balls}<span class="rank ${r.rank ? 'win r' + r.rank : ''}">${r.rank ? r.rank + '등' : r.hit + '개'}</span></div>`;
}
function viewCheck() {
  const p = active();
  if (!p) return `<section class="card empty"><h2>등록된 프로필이 없습니다</h2><button class="btn primary" data-act="new">프로필 등록</button></section>`;
  record(p, new Date());
  const hist = S.history.filter((h) => h.pid === p.id && h.type === 'week');
  const ts = myTickets(p);
  const byRound = new Map();
  const slot = (r) => { if (!byRound.has(r)) byRound.set(r, { h: null, ts: [] }); return byRound.get(r); };
  hist.forEach((h) => { slot(C.roundOfSaturday(C.fromKey(h.key))).h = h; });
  ts.forEach((t) => slot(t.round).ts.push(t));
  if (!byRound.size) return `<section class="card empty"><h2>아직 기록이 없습니다</h2><p class="muted">평일(월~금) 번호가 나오거나 내 로또를 등록하면 여기에 기록되고, 추첨 후 당첨 여부를 비교합니다.</p></section>`;
  const mineView = S.cview === 'mine';
  const rounds = [...byRound.keys()].sort((a, b) => b - a);
  // 월별 보기: 회차는 추첨일(토요일)이 속한 달로 나눈다. 기본은 이번 달, 기록이 있는 달로만 이동
  const monthOf = (r) => { const d = C.dateOfRound(r); return d.getFullYear() * 12 + d.getMonth(); };
  const nowD = new Date(), curM = nowD.getFullYear() * 12 + nowD.getMonth();
  const months = [...new Set([curM, ...rounds.map(monthOf)])].sort((a, b) => a - b);
  const selM = months.includes(UI.cmonth) ? UI.cmonth : curM;
  const mi = months.indexOf(selM), prevM = months[mi - 1], nextM = months[mi + 1];
  const mbtn = (m, ch, name) => `<button class="mstep" data-act="cmonth" data-v="${m === undefined ? '' : m}" aria-label="${name}" ${m === undefined ? 'disabled' : ''}>${ch}</button>`;
  const monthNav = `<div class="mnav">${mbtn(prevM, '‹', '이전 달')}<b>${Math.floor(selM / 12)}년 ${selM % 12 + 1}월</b>${mbtn(nextM, '›', '다음 달')}</div>`;
  const inMonth = rounds.filter((r) => monthOf(r) === selM);
  const need = inMonth.filter((r) => drawn(r) && !S.draws[r]);
  const sl = [0, 0, 0, 0, 0, 0], st = [0, 0, 0, 0, 0, 0];
  let nl = 0, nt = 0;
  rounds.forEach((r) => {
    const d = S.draws[r], x = byRound.get(r);
    if (!d) return;
    if (x.h) x.h.lines.slice(x.h.skip || 0).forEach((l) => { sl[C.rankOf(l, d).rank]++; nl++; });
    x.ts.forEach((t) => t.games.forEach((g) => { st[C.rankOf(g.n, d).rank]++; nt++; }));
  });
  const needHtml = need.length ? `<section class="card"><div class="card-h"><h2>당첨번호가 필요한 회차</h2></div>
    ${need.map((r) => `<div class="needrow"><span>${roundLabel(r)}</span><button class="btn small primary" data-act="fetch" data-r="${r}" ${UI.busyRound === r ? 'disabled' : ''}>${UI.busyRound === r ? '조회 중…' : '조회'}</button></div>`).join('')}
    <p class="muted">자동 조회를 먼저 시도하고, 안 되면 직접 입력 화면으로 넘어갑니다.</p></section>` : '';
  const statRow = (cls, name, n, v) => `<div class="statrow ${cls}"><div class="sname"><b>${name}</b><span class="muted">${n}줄 비교</span></div>
    <div class="stats">${[1, 2, 3, 4, 5].map((k) => `<div class="stat ${v[k] ? 'has' : ''}"><b>${v[k]}</b><span>${k}등</span></div>`).join('')}<div class="stat"><b>${v[0]}</b><span>낙첨</span></div></div></div>`;
  const statHtml = (mineView ? nt : nl) ? `<section class="card"><div class="card-h"><h2>누적 결과</h2><span class="muted">${mineView && S.tmode === 'shared' ? '전체 내 로또' : esc(p.name) + '님'}</span></div>
    ${mineView ? statRow('s-mine', '내 로또', nt, st) : statRow('s-lucky', '행운번호', nl, sl)}</section>` : '';
  // 같은 번호가 두 번 보이지 않도록 행운번호와 내 로또 중 고른 쪽만 표시
  const toggle = `<div class="seg two cview" role="tablist">${[['lucky', '행운번호'], ['mine', '내 로또']].map(([v, name]) => `<button role="tab" aria-selected="${(v === 'mine') === mineView}" class="${(v === 'mine') === mineView ? 'on' : ''}" data-act="cview" data-v="${v}">${name}</button>`).join('')}</div>`;
  const shown = inMonth.filter((r) => (mineView ? byRound.get(r).ts.length : byRound.get(r).h));
  const items = shown.map((r) => {
    const d = S.draws[r], x = byRound.get(r), h = x.h, bt = boughtSet(p, r);
    const head = d ? `<span class="win-nums">${d.n.map((n) => ball(n, 'tiny')).join('')}<i>+</i>${ball(d.b, 'tiny')}${d.m ? `<button class="link" data-act="manual" data-r="${r}">당첨번호 수정</button>` : ''}</span>` : `<span class="muted">${drawn(r) ? '당첨번호 필요' : '추첨 전'}</span>`;
    const lucky = !mineView ? `<div class="sub"><h3><span class="tag t-week">행</span>행운번호 <span class="muted">${esc(h.label)}</span></h3>
      <div class="lines">${h.lines.map((l, i) => (i < (h.skip || 0) ? '' : d ? lineResult(l, d, DOW[i], bt.has(l.join(','))) : `<div class="line ${bt.has(l.join(',')) ? 'bt' : ''}"><span class="lno">${DOW[i]}</span>${l.map((n) => ball(n)).join('')}</div>`)).join('')}</div></div>` : '';
    const mine = mineView ? `<div class="sub"><h3><span class="tag t-day">내</span>내 로또 <span class="muted">${x.ts.reduce((a, t) => a + t.games.length, 0)}줄</span></h3>
      ${x.ts.sort((a, b) => b.ts - a.ts).map((t) => ticketBlock(p, t, d, false)).join('')}</div>` : '';
    return `<section class="card hist"><div class="rhead"><span>${roundLabel(r)}</span>${head}</div>${lucky}${mine}</section>`;
  }).join('') || `<section class="card empty"><h2>${selM % 12 + 1}월에는 ${mineView ? '등록한 로또가 없습니다' : '행운번호 기록이 없습니다'}</h2><p class="muted">${mineView ? '번호 탭의 내 로또에서 구입한 로또를 등록하면 여기에서 당첨 여부를 비교합니다.' : '평일(월~금) 번호가 나오면 여기에 기록됩니다.'}${months.length > 1 ? ' 위의 화살표로 다른 달을 볼 수 있습니다.' : ''}</p></section>`;
  return `${toggle}${statHtml}${monthNav}${needHtml}${items}
    ${UI.fetchFail && need.length ? '<button class="btn block" data-act="manual" data-r="">다른 회차 당첨번호 직접 입력</button>' : ''}`;
}

/* ================= 화면: 가족 ================= */
function formHtml() {
  const f = UI.form;
  return `<section class="card"><p class="note privacy">${UI.cloud === 'account' ? '입력하신 정보는 이 기기와 내 Claude 계정의 비공개 저장 공간에만 보관됩니다.' : '입력하신 정보는 기기에만 보관됩니다.'}</p>
    <div class="card-h"><h2>${f.id ? '프로필 수정' : '프로필 등록'}</h2></div>
  <form id="pform" novalidate>
    <label class="fld"><span>이름</span><input name="name" maxlength="12" value="${esc(f.name)}" placeholder="예: 나, 아내, 큰딸" autocomplete="off"></label>
    <div class="fld"><span>달력</span><div class="radio"><label><input type="radio" name="cal" value="solar" ${f.cal === 'solar' ? 'checked' : ''}> 양력</label><label><input type="radio" name="cal" value="lunar" ${f.cal === 'lunar' ? 'checked' : ''}> 음력</label>
      <label class="${f.cal === 'lunar' ? '' : 'off'}" id="leapwrap"><input type="checkbox" name="leap" ${f.leap ? 'checked' : ''} ${f.cal === 'lunar' ? '' : 'disabled'}> 윤달<small> (음력만)</small></label></div></div>
    <div class="fld"><span>성별 (대운 계산용, 선택)</span><div class="radio"><label><input type="radio" name="gender" value="m" ${f.gender === 'm' ? 'checked' : ''}> 남</label><label><input type="radio" name="gender" value="f" ${f.gender === 'f' ? 'checked' : ''}> 여</label><label><input type="radio" name="gender" value="" ${f.gender ? '' : 'checked'}> 선택 안 함</label></div></div>
    <div class="fld"><span>생년월일</span><div class="row3"><input name="y" inputmode="numeric" placeholder="년(4자리)" value="${f.y}"><input name="m" inputmode="numeric" placeholder="월" value="${f.m}"><input name="d" inputmode="numeric" placeholder="일" value="${f.d}"></div></div>
    <div class="fld"><span>태어난 시간</span><div class="row3"><input name="hh" inputmode="numeric" placeholder="시(0~23)" value="${f.hh}" ${f.timeKnown ? '' : 'disabled'}><input name="mm" inputmode="numeric" placeholder="분" value="${f.mm}" ${f.timeKnown ? '' : 'disabled'}><label class="chk"><input type="checkbox" name="unknown" ${f.timeKnown ? '' : 'checked'}> 모름</label></div></div>
    <label class="chk wide"><input type="checkbox" name="adj30" ${f.adj30 ? 'checked' : ''}> 시간을 30분 늦춰 계산 (한국 경도 보정, 23:30~01:30을 자시로 봄)</label>
    <p class="err" id="ferr" role="alert">${esc(f.err || '')}</p>
    <div class="btns"><button type="button" class="btn" data-act="cancel">취소</button><button type="submit" class="btn primary">저장</button></div>
  </form></section>`;
}
// 앱 정보: 버전, 면책, 개인정보처리방침 요약, 문의처, 오픈소스
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'; // package.json의 version (화면 표시용)
const POLICY_URL = 'https://github.com/webzigi-alt/app-project/blob/main/saju-lotto/docs/privacy-policy.md';
const CONTACT = 'dongki76@naver.com';
function aboutHtml() {
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="앱 정보"><div class="sheet about">
    <h2>앱 정보</h2>
    <p class="aline"><b>오늘의 사주 로또</b> <span class="muted">버전 ${esc(APP_VERSION)}</span></p>
    <p class="muted">사주 데이터 기반 로또 행운번호 분석 앱입니다. 동행복권과 관계없는 비공식 앱이며, 복권을 판매하거나 구매를 대행하지 않습니다.</p>
    <h3>면책 조항</h3>
    <p class="muted">본 앱이 제공하는 번호와 운세는 명리학 기반의 참고 및 오락용이며, 실제 당첨을 보장하지 않습니다. 앱의 내용을 근거로 한 결정과 그 결과에 대한 책임은 이용자에게 있습니다.</p>
    <h3>개인정보 처리</h3>
    <p class="muted">입력하신 이름, 생년월일, 태어난 시간, 성별(선택), 번호 기록, 등록한 로또는 이 기기에만 저장되며 개발자에게 전송되지 않습니다. 카메라는 로또 용지의 QR을 읽는 데만 쓰고 영상을 저장하거나 전송하지 않습니다. 행운이 강한 날 알림은 켠 경우에만 이 기기 안에서 예약합니다. 당첨번호를 조회할 때는 동행복권 누리집에 회차 번호만 요청합니다. 광고와 이용 분석 도구는 넣지 않았습니다.</p>
    <p class="muted"><a href="${POLICY_URL}" target="_blank" rel="noopener">개인정보처리방침 전문 보기</a></p>
    <h3>문의</h3>
    <p class="muted">개발자 권영진 · <a href="mailto:${CONTACT}">${CONTACT}</a></p>
    <h3>오픈소스</h3>
    <p class="muted">Capacitor (MIT), jsQR (Apache-2.0), korean-lunar-calendar (MIT), astronomy-engine (MIT, 절기 계산)</p>
    <div class="btns"><button type="button" class="btn" data-act="mclose">닫기</button></div></div></div>`;
}
function wipeAll() {
  Object.assign(S, { profiles: [], deleted: [], activeId: null, draws: {}, history: [], tickets: [], tdel: [], tmode: 'profile', hot: { on: false, by: {} }, cview: 'lucky', alarm: { ...ALARM0 } });
  syncAlarm();
  try { localStorage.removeItem(LS); } catch (e) { /* 무시 */ }
  if (NATIVE) nat('Preferences', 'remove', { key: LS }).catch(() => {});
  Object.assign(UI, { tab: 'fam', period: 'day', form: null, modal: null, busyRound: null, delAsk: null, more: false, hotBusy: false, hotErr: '', hotTried: 0, alarmErr: '' });
}
function viewFam() {
  if (UI.form) return formHtml();
  const list = S.profiles.map((p) => {
    const P = C.profilePillars(p);
    const sj = P ? ['year', 'month', 'day', 'hour'].map((k) => (P[k] ? C.gz(P[k]) : '??')).join(' ') : '계산 불가';
    const ask = UI.delAsk === p.id;
    return `<section class="card prof ${p.id === S.activeId ? 'cur' : ''}">
      <div class="card-h"><h2>${esc(p.name)}</h2><span class="muted">${esc(birthText(p))}</span></div>
      <p class="sj">${sj}</p>
      <div class="btns">${ask ? `<span class="muted">기록과 등록한 로또도 함께 삭제됩니다.</span><button class="btn small" data-act="delno">취소</button><button class="btn small danger" data-act="delyes" data-id="${p.id}">삭제</button>`
        : `<button class="btn small" data-act="del" data-id="${p.id}">삭제</button><button class="btn small" data-act="edit" data-id="${p.id}">수정</button><button class="btn small primary" data-act="use" data-id="${p.id}">${p.id === S.activeId ? '선택됨' : '선택'}</button>`}</div>
    </section>`;
  }).join('');
  return `${list || '<section class="card empty"><h2>등록된 프로필이 없습니다</h2><p class="muted">본인과 가족을 각각 등록할 수 있습니다.</p></section>'}
    <button class="btn primary block" data-act="new">프로필 추가</button>
    <p class="disclaimer">입력한 생년월일은 ${UI.cloud === 'account' ? '이 기기와 내 Claude 계정의 비공개 저장 공간에만' : '이 기기에만'} 저장됩니다.</p>
    <div class="famfoot">${UI.delAsk === 'all' ? `<p class="muted">프로필, 번호 기록, 등록한 로또, 저장된 당첨번호가 이 기기에서 모두 삭제되며 되돌릴 수 없습니다.</p><div class="btns"><button class="btn small" data-act="delno">취소</button><button class="btn small danger" data-act="wipeyes">모두 삭제</button></div>`
      : `<button class="btn small" data-act="about">앱 정보 · 개인정보처리방침</button>${UI.cloud === 'account' ? '' : '<button class="btn small" data-act="wipe">모든 데이터 삭제</button>'}`}</div>`;
}

/* ================= 모달: 당첨번호 입력 ================= */
function ticketModalHtml(m) {
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="내 로또 등록"><form class="sheet" id="tform" novalidate>
    <h2>내 로또 등록</h2>
    ${m.msg ? `<p class="note ${m.ok ? '' : 'warn'}">${esc(m.msg)}</p>` : ''}
    <div class="fld"><span>QR 주소 붙여넣기 (선택)</span><div class="pasterow"><input name="qr" value="${esc(m.qr)}" placeholder="https://qr.dhlottery.co.kr/?v=…" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="btn" data-act="tparse">읽기</button></div></div>
    <label class="fld"><span>회차</span><input name="r" inputmode="numeric" value="${m.r}" class="short2"></label>
    <div class="fld"><span>번호 (산 줄만 입력, 최대 5줄)</span>${m.rows.map((row, i) => `<div class="trow6"><b>${'ABCDE'[i]}</b>${row.map((v, j) => `<input name="g${i}_${j}" inputmode="numeric" maxlength="2" value="${v}" aria-label="${'ABCDE'[i]}줄 ${j + 1}번째 번호">`).join('')}</div>`).join('')}</div>
    <button type="button" class="btn small" data-act="tfill">이 회차의 내 행운번호 채우기</button>
    <p class="err" id="terr" role="alert">${esc(m.err || '')}</p>
    <div class="btns"><button type="button" class="btn" data-act="mclose">닫기</button><button type="submit" class="btn primary">저장</button></div>
  </form></div>`;
}
const blankRows = () => [0, 1, 2, 3, 4].map(() => ['', '', '', '', '', '']);
function openTicket(parsed, msg, ok) {
  UI.modal = { kind: 'ticket', r: buyRound(), rows: blankRows(), kinds: [], key: '', orig: null, origRound: null, qr: '', msg: msg || '', ok: !!ok, err: '' };
  if (parsed) applyParsed(UI.modal, parsed);
  render();
}
function readTicketForm(fm) {
  const m = UI.modal;
  m.qr = fm.elements.qr.value.trim(); m.r = fm.elements.r.value.trim();
  m.rows = [0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4, 5].map((j) => fm.elements[`g${i}_${j}`].value.trim()));
  return m;
}
function applyParsed(m, parsed) {
  m.r = parsed.round; m.rows = blankRows();
  parsed.games.forEach((g, i) => { m.rows[i] = g.n.map(String); });
  m.kinds = parsed.games.map((g) => g.kind); m.key = parsed.key;
  m.orig = parsed.games.map((g) => g.n.join(',')); m.origRound = parsed.round;
  m.msg = `QR에서 제${parsed.round}회 ${parsed.games.length}줄을 읽었습니다. 확인한 뒤 저장해 주세요.`; m.ok = true; m.err = '';
}
function submitTicket(fm) {
  const m = readTicketForm(fm), p = active();
  const r = /^\d+$/.test(String(m.r)) ? Number(m.r) : NaN;
  const games = [];
  let err = '';
  if (!(r >= 1 && r <= 5000)) err = '회차를 확인해 주세요.';
  m.rows.forEach((row, i) => {
    if (err || row.every((v) => v === '')) return;
    const n = row.map((v) => (/^\d+$/.test(v) ? Number(v) : NaN));
    if (!n.every((x) => x >= 1 && x <= 45) || new Set(n).size !== 6) { err = `${'ABCDE'[i]}줄: 1~45 사이의 서로 다른 번호 6개를 입력해 주세요.`; return; }
    n.sort((a, b) => a - b);
    // QR에서 읽은 그대로인 줄만 자동/수동 구분을 유지
    games.push({ n, kind: m.orig && m.orig[i] === n.join(',') ? m.kinds[i] || '' : '' });
  });
  if (!err && !games.length) err = '번호를 한 줄 이상 입력해 주세요.';
  const same = m.orig && m.orig.length === games.length && games.every((g, i) => g.n.join(',') === m.orig[i]) && Number(m.origRound) === r;
  const key = same ? m.key : '';
  if (!err && key && S.tickets.some((t) => t.key === key)) err = '이미 등록한 용지입니다.';
  if (err) { m.err = err; $('#terr').textContent = err; return; }
  S.tickets.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: p.id, round: r, games, src: key ? 'qr' : 'manual', key, ts: Date.now() });
  UI.modal = null; UI.tab = 'num'; UI.period = 'mine';
  save('tickets'); render();
}
async function decodeQrFile(file) {
  const bmp = await createImageBitmap(file);
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  for (const max of [1200, 2000, 700]) {
    const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    cv.width = Math.max(1, Math.round(bmp.width * sc)); cv.height = Math.max(1, Math.round(bmp.height * sc));
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const got = jsQR(img.data, cv.width, cv.height);
    if (got && got.data) return got.data;
    if (sc === 1 && max >= Math.max(bmp.width, bmp.height)) break; // 더 키울 수 없음
  }
  return null;
}
// 카메라 QR 스캔 (앱 전용)
let scan = null;
function stopScan() {
  if (!scan) return;
  clearInterval(scan.timer);
  scan.stream.getTracks().forEach((t) => t.stop());
  scan = null;
}
async function startScan() {
  UI.modal = { kind: 'scan' };
  render();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    const v = $('#qrvideo');
    if (!UI.modal || UI.modal.kind !== 'scan' || !v) { stream.getTracks().forEach((t) => t.stop()); return; }
    v.srcObject = stream;
    await v.play().catch(() => {});
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!v.videoWidth) return;
      const sc = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
      cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
      ctx.drawImage(v, 0, 0, cv.width, cv.height);
      const img = ctx.getImageData(0, 0, cv.width, cv.height);
      const got = jsQR(img.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      if (!got || !got.data) return;
      const parsed = C.parseQr(got.data);
      if (parsed) { stopScan(); openTicket(parsed); } else { const el = $('#scanmsg'); if (el) el.textContent = '로또 용지의 QR이 아닙니다. 용지에 인쇄된 QR을 비춰 주세요.'; }
    };
    scan = { stream, timer: setInterval(tick, 300) };
  } catch (e) {
    stopScan();
    openTicket(null, '카메라를 사용할 수 없습니다. 카메라 권한을 허용했는지 확인하거나, QR 주소 붙여넣기·직접 입력을 이용해 주세요.');
  }
}
function modalHtml() {
  const m = UI.modal;
  if (!m) return '';
  if (m.kind === 'scan') return `<div class="modal" role="dialog" aria-modal="true" aria-label="QR 스캔"><div class="sheet scan"><h2>QR 스캔</h2>
    <div class="vwrap"><video id="qrvideo" playsinline muted autoplay></video><div class="frame"></div></div>
    <p class="muted" id="scanmsg" role="status">용지의 QR을 네모 안에 맞춰 주세요.</p>
    <div class="btns"><button type="button" class="btn" data-act="mclose">닫기</button></div></div></div>`;
  if (m.kind === 'ticket') return ticketModalHtml(m);
  if (m.kind === 'about') return aboutHtml();
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="당첨번호 입력"><form class="sheet" id="mform" novalidate>
    <h2>당첨번호 입력</h2>
    ${m.msg ? `<p class="note warn">${esc(m.msg)}</p>` : ''}
    <label class="fld"><span>회차</span><input name="r" inputmode="numeric" value="${m.r}" placeholder="예: 1255"></label>
    <div class="fld"><span>당첨번호 6개</span><div class="row6">${[0, 1, 2, 3, 4, 5].map((i) => `<input name="n${i}" inputmode="numeric" maxlength="2" value="${m.n[i]}" aria-label="당첨번호 ${i + 1}">`).join('')}</div></div>
    <label class="fld"><span>보너스 번호</span><input name="b" inputmode="numeric" maxlength="2" value="${m.b}" class="short"></label>
    <p class="muted">당첨번호는 <a href="https://www.dhlottery.co.kr/lt645/result${m.r ? '?ltEpsd=' + encodeURIComponent(m.r) : ''}" target="_blank" rel="noopener">동행복권 추첨 결과</a>에서 확인할 수 있습니다.</p>
    <p class="err" id="merr" role="alert">${esc(m.err || '')}</p>
    <div class="btns"><button type="button" class="btn" data-act="mclose">닫기</button><button type="submit" class="btn primary">저장</button></div>
  </form></div>`;
}
function openManual(r, msg) {
  const d = r && S.draws[r];
  UI.modal = { r: r || '', n: d ? [...d.n] : ['', '', '', '', '', ''], b: d ? d.b : '', msg: msg || '', err: '' };
  render();
}
async function autoFetch(r, need = true) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(`https://www.dhlottery.co.kr/lt645/selectPstLt645InfoNew.do?srchDir=center&srchLtEpsd=${r}&_=${Date.now()}`, { signal: ctl.signal });
    const j = await res.json();
    const list = (j && j.data && j.data.list) || [];
    const out = {};
    // 응답에 함께 오는 주변 회차도 같이 저장
    for (const x of list) {
      const n = [1, 2, 3, 4, 5, 6].map((i) => Number(x[`tm${i}WnNo`])).sort((p, q) => p - q);
      const b = Number(x.bnsWnNo), ep = Number(x.ltEpsd);
      if (Number.isInteger(ep) && ep >= 1 && validDraw(n, b)) out[ep] = { n, b };
    }
    if (need && !out[r]) throw new Error('no data');
    return out;
  } finally { clearTimeout(timer); }
}
/* ---------- 자주 나온 번호 옵션 ---------- */
const curRound = () => C.roundOfSaturday(C.weekSat(new Date()));
// round 회 직전 50회 당첨번호 중 기기에 없는 회차를 받아 온다 (응답에 함께 오는 주변 회차를 활용)
async function loadRecent(round) {
  const missing = () => { for (let r = round - 1; r >= round - C.HOT_SPAN; r--) if (!S.draws[r]) return r; return 0; };
  const merge = (o) => { for (const k of Object.keys(o)) if (!S.draws[k]) S.draws[k] = o[k]; };
  let up = 0, got = false;
  for (let i = 0; i < 60; i++) {
    const top = missing();
    if (!top) break;
    const c = Math.max(1, top - up);
    let out = await autoFetch(c, false);
    if (!out[top] && c !== top) { up = 0; out = await autoFetch(top, false); }
    if (!out[top]) throw new Error('no data');
    const ks = Object.keys(out).map(Number);
    up = c === top ? Math.max(0, Math.max(...ks) - top) : Math.min(up, Math.max(0, Math.max(...ks) - c));
    merge(out); got = true;
  }
  if (got) save('draws');
  if (missing()) throw new Error('incomplete');
}
// 추첨 전 주간 기록은 지우고 다시 뽑게 한다 (추첨이 끝난 기록은 그대로)
function redrawOpenWeeks() {
  S.history = S.history.filter((h) => !(h.type === 'week' && !C.targetRounds('week', h.key).some(drawn)));
  save('history');
}
// 이번 주(추첨 전)에 옵션 적용. 추첨이 끝났으면 다음 주부터
async function applyHot() {
  const r = curRound();
  if (S.hot.by[r] || drawn(r)) return;
  UI.hotBusy = true; UI.hotErr = ''; UI.hotTried = r; render();
  try {
    await loadRecent(r);
    const h = C.hotNumbers(S.draws, r);
    if (!h) throw new Error('incomplete');
    if (S.hot.on && !drawn(r)) {
      S.hot.by[r] = h;
      const ks = Object.keys(S.hot.by).map(Number).sort((a, b) => a - b);
      for (const k of ks.slice(0, -130)) delete S.hot.by[k];
      redrawOpenWeeks();
    }
  } catch (e) {
    UI.hotErr = `최근 ${C.HOT_SPAN}회 당첨번호를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요. 그동안은 사주 번호 6개로 보여 드립니다.`;
  }
  UI.hotBusy = false; saveLocal(); render();
}
async function toggleHot() {
  if (UI.hotBusy) return;
  UI.hotErr = '';
  if (S.hot.on) {
    S.hot.on = false;
    const r = curRound();
    if (S.hot.by[r] && !drawn(r)) { delete S.hot.by[r]; redrawOpenWeeks(); }
    saveLocal(); render();
    return;
  }
  S.hot.on = true; saveLocal();
  await applyHot();
  render(); // 추첨이 끝난 주에는 applyHot이 바로 끝나므로 여기서 화면을 갱신
  // 처음 켤 때 불러오기에 실패하면 꺼진 상태로 되돌린다
  if (UI.hotErr && !S.hot.by[curRound()]) { S.hot.on = false; UI.hotErr = UI.hotErr.replace(' 그동안은 사주 번호 6개로 보여 드립니다.', ''); saveLocal(); render(); }
}
// 옵션이 켜진 채 새 주가 되면 한 번 자동으로 적용
function autoHot() {
  const r = curRound();
  // 집계 범위가 바뀌기 전에 계산해 둔 이번 주(추첨 전) 값은 버리고 다시 계산
  const h = S.hot.by[r];
  if (h && !drawn(r) && h.to - h.from + 1 !== C.HOT_SPAN) { delete S.hot.by[r]; redrawOpenWeeks(); saveLocal(); UI.hotTried = 0; if (!S.hot.on) render(); }
  if (S.hot.on && !S.hot.by[r] && !drawn(r) && !UI.hotBusy && UI.hotTried !== r && S.profiles.length) applyHot();
}
function validDraw(n, b) {
  const ok = (x) => Number.isInteger(x) && x >= 1 && x <= 45;
  return n.length === 6 && n.every(ok) && ok(b) && new Set([...n, b]).size === 7;
}

/* ================= 렌더·이벤트 ================= */
function render() {
  const p = active();
  $('#chips').innerHTML = S.profiles.map((x) => `<button class="pchip ${p && x.id === p.id ? 'on' : ''}" data-act="use" data-id="${x.id}">${esc(x.name)}</button>`).join('');
  $('#view').innerHTML = UI.tab === 'num' ? viewNum() : UI.tab === 'check' ? viewCheck() : viewFam();
  $('#modal').innerHTML = modalHtml();
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === UI.tab));
}
const blankForm = () => ({ id: null, name: '', gender: '', cal: 'solar', leap: false, y: '', m: '', d: '', timeKnown: true, hh: '', mm: '', adj30: false, err: '' });

function readForm(fm) {
  const g = (k) => fm.elements[k];
  const f = UI.form;
  Object.assign(f, {
    name: g('name').value.trim(), gender: fm.querySelector('[name=gender]:checked').value, cal: fm.querySelector('[name=cal]:checked').value, leap: g('leap').checked,
    y: g('y').value.trim(), m: g('m').value.trim(), d: g('d').value.trim(),
    timeKnown: !g('unknown').checked, hh: g('hh').value.trim(), mm: g('mm').value.trim(), adj30: g('adj30').checked,
  });
  return f;
}
function submitProfile(fm) {
  const f = readForm(fm);
  const int = (s) => (/^\d+$/.test(s) ? Number(s) : NaN);
  const y = int(f.y), m = int(f.m), d = int(f.d);
  let err = '';
  if (!f.name) err = '이름을 입력해 주세요.';
  else if (!(y >= C.RANGE.min && y <= C.RANGE.max)) err = `태어난 해는 ${C.RANGE.min}~${C.RANGE.max}년 사이로 입력해 주세요.`;
  else if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) err = '월과 일을 확인해 주세요.';
  let hh = 0, mm = 0;
  if (!err && f.timeKnown) {
    hh = int(f.hh); mm = f.mm === '' ? 0 : int(f.mm);
    if (!(hh >= 0 && hh <= 23) || !(mm >= 0 && mm <= 59)) err = '태어난 시간을 0~23시, 0~59분으로 입력하거나 "모름"을 선택해 주세요.';
  }
  const p = { id: f.id || 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name, cal: f.cal, leap: f.cal === 'lunar' && f.leap, y, m, d, timeKnown: f.timeKnown, hh, mm, adj30: f.adj30 };
  if (f.gender) p.gender = f.gender;
  const prev = S.profiles.find((x) => x.id === p.id);
  p.since = (prev && prev.since) || todayKey();
  if (!err && !C.solarBirth(p)) err = f.cal === 'lunar' ? (p.leap ? '그해에는 해당 윤달이 없거나 날짜가 맞지 않습니다.' : '음력 날짜가 맞지 않습니다.') : '없는 날짜입니다.';
  if (!err && !C.profilePillars(p)) err = '사주를 계산할 수 없는 날짜입니다.';
  if (err) { f.err = err; const e = $('#ferr'); if (e) e.textContent = err; return; }
  const i = S.profiles.findIndex((x) => x.id === p.id);
  if (i >= 0) {
    S.profiles[i] = p;
    S.history = S.history.filter((h) => !(h.pid === p.id && !C.targetRounds(h.type, h.key).some(drawn)));
    save('history');
  } else S.profiles.push(p);
  S.activeId = p.id;
  UI.form = null; UI.tab = 'num';
  save('profiles'); render(); window.scrollTo(0, 0);
  if (S.alarm.on) syncAlarm().then(() => { if (!UI.form && !UI.modal) render(); });
}
function submitDraw(fm) {
  const v = (k) => fm.elements[k].value.trim();
  const m = UI.modal;
  m.r = v('r'); m.n = [0, 1, 2, 3, 4, 5].map((i) => v('n' + i)); m.b = v('b');
  const r = /^\d+$/.test(m.r) ? Number(m.r) : NaN;
  const n = m.n.map((x) => (/^\d+$/.test(x) ? Number(x) : NaN)), b = /^\d+$/.test(m.b) ? Number(m.b) : NaN;
  let err = '';
  if (!(r >= 1 && r <= 5000)) err = '회차를 확인해 주세요.';
  else if (!drawn(r)) err = '아직 추첨 전인 회차입니다.';
  else if (!validDraw(n, b)) err = '1~45 사이의 서로 다른 번호 6개와 보너스 번호를 입력해 주세요.';
  if (err) { m.err = err; $('#merr').textContent = err; return; }
  S.draws[r] = { n: n.sort((a, c) => a - c), b, m: 1 }; // m: 손으로 입력한 회차(당첨조회에서 '당첨번호 수정' 표시)
  UI.modal = null;
  save('draws'); render();
}

document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-act]');
  if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === 'tab') { UI.tab = t.dataset.v; UI.form = null; UI.delAsk = null; render(); window.scrollTo(0, 0); }
  else if (a === 'period') { UI.period = t.dataset.v; render(); }
  else if (a === 'more') { UI.more = !UI.more; render(); }
  else if (a === 'hot') toggleHot();
  else if (a === 'hotretry') applyHot();
  else if (a === 'alarm') toggleAlarm();
  else if (a === 'alarmwho') changeAlarm({ pid: S.activeId });
  else if (a === 'cmonth') { if (t.dataset.v !== '') { UI.cmonth = Number(t.dataset.v); render(); } }
  else if (a === 'cview') { S.cview = t.dataset.v === 'mine' ? 'mine' : 'lucky'; saveLocal(); render(); }
  else if (a === 'use') { S.activeId = id; save('profiles'); if (UI.tab === 'fam') UI.tab = 'num'; render(); }
  else if (a === 'new') { UI.tab = 'fam'; UI.form = blankForm(); render(); window.scrollTo(0, 0); }
  else if (a === 'edit') {
    const p = S.profiles.find((x) => x.id === id);
    UI.tab = 'fam';
    UI.form = { ...blankForm(), ...p, y: String(p.y), m: String(p.m), d: String(p.d), hh: p.timeKnown ? String(p.hh) : '', mm: p.timeKnown ? String(p.mm) : '' };
    render(); window.scrollTo(0, 0);
  }
  else if (a === 'cancel') { UI.form = null; render(); }
  else if (a === 'del') { UI.delAsk = id; render(); }
  else if (a === 'delno') { UI.delAsk = null; render(); }
  else if (a === 'about') { UI.modal = { kind: 'about' }; render(); }
  else if (a === 'wipe') { UI.delAsk = 'all'; render(); }
  else if (a === 'wipeyes') { wipeAll(); render(); window.scrollTo(0, 0); }
  else if (a === 'delyes') {
    S.profiles = S.profiles.filter((x) => x.id !== id);
    S.history = S.history.filter((h) => h.pid !== id);
    S.tickets.filter((x) => x.pid === id).forEach((x) => S.tdel.push(x.id));
    S.tickets = S.tickets.filter((x) => x.pid !== id);
    S.deleted.push(id);
    if (S.activeId === id) S.activeId = S.profiles[0] ? S.profiles[0].id : null;
    UI.delAsk = null;
    save('profiles'); save('history'); save('tickets'); render();
    if (S.alarm.on && S.alarm.pid === id) syncAlarm();
  }
  else if (a === 'tnew') openTicket(null);
  else if (a === 'tparse' || a === 'tfill') {
    const m = readTicketForm(t.closest('form'));
    m.err = ''; m.msg = '';
    if (a === 'tparse') {
      const parsed = C.parseQr(m.qr);
      if (parsed) applyParsed(m, parsed); else m.err = 'QR 주소를 읽지 못했습니다. 주소 전체를 붙여 넣었는지 확인하거나 번호를 직접 입력해 주세요.';
    } else {
      const r = Number(m.r), p = active();
      const h = S.history.find((x) => x.pid === p.id && x.type === 'week' && C.roundOfSaturday(C.fromKey(x.key)) === r);
      if (!h) m.err = '이 회차의 행운번호가 없습니다.';
      else { m.rows = blankRows(); h.lines.slice(h.skip || 0).forEach((l, i) => { m.rows[i] = l.map(String); }); m.kinds = []; m.key = ''; m.orig = null; m.msg = `제${r}회 행운번호 ${h.lines.length - (h.skip || 0)}줄을 채웠습니다. 사지 않은 줄은 지워 주세요.`; m.ok = true; }
    }
    render();
  }
  else if (a === 'tmode') { S.tmode = t.dataset.v === 'shared' ? 'shared' : 'profile'; save('tickets'); render(); }
  else if (a === 'tdel') { UI.delAsk = id; render(); }
  else if (a === 'tclean') { UI.delAsk = 'lost'; render(); }
  else if (a === 'tcleanyes') {
    const o = active(), ids = new Set(o ? lostTickets(o).map((x) => x.id) : []);
    S.tickets = S.tickets.filter((x) => !ids.has(x.id)); S.tdel.push(...ids); UI.delAsk = null; save('tickets'); render();
  }
  else if (a === 'tdelyes') { S.tickets = S.tickets.filter((x) => x.id !== id); S.tdel.push(id); UI.delAsk = null; save('tickets'); render(); }
  else if (a === 'manual') openManual(t.dataset.r ? Number(t.dataset.r) : '', '');
  else if (a === 'mclose') { stopScan(); UI.modal = null; render(); }
  else if (a === 'scan') startScan();
  else if (a === 'fetch') {
    const r = Number(t.dataset.r);
    UI.busyRound = r; render();
    try {
      const got = await autoFetch(r);
      for (const k of Object.keys(got)) if (!S.draws[k]) S.draws[k] = got[k];
      UI.busyRound = null; save('draws'); render();
    } catch (e) {
      UI.busyRound = null; UI.fetchFail = true; // 자동 조회가 안 된 뒤에만 '다른 회차 당첨번호 직접 입력'을 보여 준다
      openManual(r, '자동 조회가 되지 않았습니다. 당첨번호를 직접 입력해 주세요.');
    }
  }
});
/* ---------- 번호 칸: 2자리를 치면 다음 칸으로, 빈 칸에서 지우면 이전 칸으로 ---------- */
const NUMBOX = '.trow6 input, .row6 input, #mform input[name="b"]';
const numBoxes = (el) => [...el.form.querySelectorAll(NUMBOX)];
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!el.matches || !el.matches(NUMBOX)) return;
  const v = el.value.replace(/\D/g, '').slice(0, 2);
  if (v !== el.value) el.value = v;
  if (v.length < 2 || (ev.inputType || '').startsWith('delete')) return;
  const bs = numBoxes(el), nx = bs[bs.indexOf(el) + 1];
  if (nx) { nx.focus(); nx.select(); }
});
let backAt = 0;
function backBox(ev) {
  const el = ev.target;
  if (!el.matches || !el.matches(NUMBOX) || el.value !== '') return;
  const bs = numBoxes(el), pv = bs[bs.indexOf(el) - 1];
  if (!pv) return;
  ev.preventDefault();
  if (Date.now() - backAt < 80) return; // keydown과 beforeinput이 둘 다 오는 키보드에서 두 칸 넘어가지 않게
  backAt = Date.now();
  pv.focus(); const n = pv.value.length; try { pv.setSelectionRange(n, n); } catch (e) { /* 선택 범위를 못 쓰는 입력 */ }
}
document.addEventListener('keydown', (ev) => { if (ev.key === 'Backspace') backBox(ev); });
document.addEventListener('beforeinput', (ev) => { if (ev.inputType === 'deleteContentBackward') backBox(ev); });
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (ev.target.id === 'pform') submitProfile(ev.target);
  else if (ev.target.id === 'mform') submitDraw(ev.target);
  else if (ev.target.id === 'tform') submitTicket(ev.target);
});
document.addEventListener('change', async (ev) => {
  if (ev.target.id === 'alarmtime') {
    const m = /^(\d\d):(\d\d)/.exec(ev.target.value);
    if (m) changeAlarm({ h: Number(m[1]), m: Number(m[2]) }); else render();
    return;
  }
  if (ev.target.id === 'qrfile') {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    let text = null;
    try { text = await decodeQrFile(file); } catch (e) { text = null; }
    const parsed = text ? C.parseQr(text) : null;
    if (parsed) openTicket(parsed);
    else openTicket(null, text ? '사진의 QR이 로또 용지 형식이 아닙니다. QR 주소를 붙여 넣거나 번호를 직접 입력해 주세요.' : '사진에서 QR을 읽지 못했습니다. QR이 크고 선명하게 나오도록 다시 찍거나, QR 주소를 붙여 넣거나 번호를 직접 입력해 주세요.');
    return;
  }
  const fm = ev.target.closest('#pform');
  if (!fm) return;
  if (ev.target.name === 'cal') { const lunar = ev.target.value === 'lunar'; fm.querySelector('#leapwrap').classList.toggle('off', !lunar); fm.elements.leap.disabled = !lunar; }
  if (ev.target.name === 'unknown') { fm.elements.hh.disabled = fm.elements.mm.disabled = ev.target.checked; }
});
// 남은 시간 표시 갱신
setInterval(() => {
  document.querySelectorAll('[data-cd]').forEach((el) => { el.textContent = cdText(Number(el.dataset.cd), el.dataset.done); });
}, 20000);
// 날짜가 바뀐 뒤 다시 열면 새 번호로
let lastDay = C.keyOf(C.ymd(new Date()));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && scan) { stopScan(); UI.modal = null; render(); }
  const k = C.keyOf(C.ymd(new Date()));
  if (!document.hidden && k !== lastDay) { lastDay = k; if (!UI.form && !UI.modal) render(); }
  if (!document.hidden) { autoHot(); refreshAlarm(); }
});

loadLocal();
if (!S.profiles.some((p) => p.id === S.activeId)) S.activeId = S.profiles[0] ? S.profiles[0].id : null;
render();
restoreNative().then(() => { autoHot(); refreshAlarm(); });
initCloud();
