import KLC from 'korean-lunar-calendar';
import TERMS from './terms.json';
import * as T from './fortune_text.js';

export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const STEMS_KO = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const BRANCHES_KO = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
export const EL = ['木', '火', '土', '金', '水'];
export const EL_KO = ['목', '화', '토', '금', '수'];
const BRANCH_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
export const stemEl = (s) => Math.floor(s / 2);
export const branchEl = (b) => BRANCH_EL[b];

const KST = 9 * 60; // 분
const DAY = 86400000;

/* ---------- 달력 ---------- */
export function lunarToSolar(y, m, d, leap) {
  const c = new KLC();
  if (!c.setLunarDate(y, m, d, !!leap)) return null;
  const s = c.getSolarCalendar();
  return { y: s.year, m: s.month, d: s.day };
}
export function solarToLunar(y, m, d) {
  const c = new KLC();
  if (!c.setSolarDate(y, m, d)) return null;
  const l = c.getLunarCalendar();
  return { y: l.year, m: l.month, d: l.day, leap: !!l.intercalation };
}
export function validSolar(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/* ---------- 절기 ---------- */
// 한국 표준시(UTC+9) 기준 시각을 UTC 분으로
const toUtcMin = (y, m, d, hh, mm) => Math.round(Date.UTC(y, m - 1, d, hh, mm) / 60000) - KST;

// t(UTC 분) 이전의 마지막 절(節). 반환: {year, k} k=0 소한 … 11 대설
function lastTerm(tMin) {
  const a = TERMS.t;
  let lo = 0, hi = a.length - 1;
  if (tMin < a[0] || tMin > a[hi] + 20 * 1440) return null;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (a[mid] <= tMin) lo = mid; else hi = mid - 1;
  }
  return { year: TERMS.y0 + Math.floor(lo / 12), k: lo % 12, at: a[lo] };
}
// 해당 날짜(KST)에 절입 시각이 있으면 'HH:MM' 반환
export function termOnDate(y, m, d) {
  const s = toUtcMin(y, m, d, 0, 0), e = s + 1440;
  for (const t of TERMS.t) {
    if (t >= s && t < e) {
      const k = t + KST - Math.round(Date.UTC(y, m - 1, d) / 60000);
      return String(Math.floor(k / 60)).padStart(2, '0') + ':' + String(k % 60).padStart(2, '0');
    }
    if (t >= e) break;
  }
  return null;
}

/* ---------- 간지 ---------- */
function dayIndex(y, m, d) {
  const jdn = Math.round(Date.UTC(y, m - 1, d) / DAY) + 2440588;
  return (((jdn + 49) % 60) + 60) % 60;
}
export function dayPillar(y, m, d) {
  const i = dayIndex(y, m, d);
  return { s: i % 10, b: i % 12 };
}
// 년주·월주 (절기 기준)
export function yearMonthPillars(y, m, d, hh = 12, mm = 0) {
  const lt = lastTerm(toUtcMin(y, m, d, hh, mm));
  if (!lt) return null;
  const sy = lt.k === 0 ? lt.year - 1 : lt.year;
  const ys = (((sy - 4) % 10) + 10) % 10;
  const yb = (((sy - 4) % 12) + 12) % 12;
  const mb = (lt.k + 1) % 12;
  const ms = (((ys % 5) * 2 + 2) + ((mb - 2 + 12) % 12)) % 10;
  return { year: { s: ys, b: yb }, month: { s: ms, b: mb } };
}

// 사주팔자. p: {y,m,d(양력), timeKnown, hh, mm, adj30}
export function pillars(p) {
  const hh = p.timeKnown ? p.hh : 12, mm = p.timeKnown ? p.mm : 0;
  const ym = yearMonthPillars(p.y, p.m, p.d, hh, mm);
  if (!ym) return null;
  const day = dayPillar(p.y, p.m, p.d);
  let hour = null;
  if (p.timeKnown) {
    let t = hh * 60 + mm - (p.adj30 ? 30 : 0);
    if (t < 0) t += 1440;
    const hb = Math.floor((t + 60) / 120) % 12;
    hour = { s: ((day.s % 5) * 2 + hb) % 10, b: hb };
  }
  return { year: ym.year, month: ym.month, day, hour };
}
export const gz = (p) => STEMS[p.s] + BRANCHES[p.b];
export const gzKo = (p) => STEMS_KO[p.s] + BRANCHES_KO[p.b];

// 오행 분포 [목,화,토,금,수]
export function natalElements(P) {
  const v = [0, 0, 0, 0, 0];
  for (const k of ['year', 'month', 'day', 'hour']) {
    if (!P[k]) continue;
    v[stemEl(P[k].s)]++;
    v[branchEl(P[k].b)]++;
  }
  return v;
}

/* ---------- 날짜 도우미 (로컬 달력) ---------- */
export const ymd = (dt) => ({ y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() });
export const keyOf = (o) => `${o.y}-${String(o.m).padStart(2, '0')}-${String(o.d).padStart(2, '0')}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
// 그 주(일~토)의 토요일
export const saturdayOf = (dt) => addDays(dt, 6 - dt.getDay());
// 월~일을 한 주로 볼 때 그 주의 토요일(추첨일)
export const weekSat = (dt) => (dt.getDay() === 0 ? addDays(dt, -1) : saturdayOf(dt));

/* ---------- 로또 회차 ---------- */
const R1 = Date.UTC(2002, 11, 7); // 1회 추첨일
export function roundOfSaturday(dt) {
  return Math.round((Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) - R1) / (7 * DAY)) + 1;
}
export function dateOfRound(r) {
  const t = new Date(R1 + (r - 1) * 7 * DAY);
  return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}
export function saturdaysOfMonth(y, m) {
  const out = [];
  let dt = saturdayOf(new Date(y, m - 1, 1));
  while (dt.getMonth() === m - 1) { out.push(dt); dt = addDays(dt, 7); }
  return out;
}
// 기록 1건이 비교할 회차 목록
export function targetRounds(type, key) {
  if (type === 'month') {
    const [y, m] = key.split('-').map(Number);
    return saturdaysOfMonth(y, m).map(roundOfSaturday);
  }
  return [roundOfSaturday(saturdayOf(fromKey(key)))];
}
export function rankOf(line, draw) {
  const hit = line.filter((n) => draw.n.includes(n)).length;
  if (hit === 6) return { hit, rank: 1 };
  if (hit === 5 && line.includes(draw.b)) return { hit, rank: 2 };
  if (hit === 5) return { hit, rank: 3 };
  if (hit === 4) return { hit, rank: 4 };
  if (hit === 3) return { hit, rank: 5 };
  return { hit, rank: 0 };
}

/* ---------- 운 ---------- */
// 기간 정보: {type, key, label, sub, vec[5], parts:[{name, p}]}
export function periodInfo(type, today) {
  const v = [0, 0, 0, 0, 0];
  const add = (p, w) => { v[stemEl(p.s)] += w * 1.1; v[branchEl(p.b)] += w; };
  const t = ymd(today);
  if (type === 'day') {
    const dp = dayPillar(t.y, t.m, t.d);
    add(dp, 1);
    return { type, key: keyOf(t), label: `${t.m}월 ${t.d}일`, parts: [{ name: '일진', p: dp }], vec: v };
  }
  if (type === 'week') {
    // 한 주는 월~일, 추첨은 그 주 토요일
    const sat = weekSat(today), mon = addDays(sat, -5);
    for (let i = 0; i < 7; i++) { const x = ymd(addDays(mon, i)); add(dayPillar(x.y, x.m, x.d), 1); }
    const a = ymd(mon), b = ymd(sat), e = ymd(addDays(sat, 1));
    return {
      type, key: keyOf(b), label: `${a.m}/${a.d} ~ ${e.m}/${e.d}`,
      parts: [{ name: '추첨일 일진', p: dayPillar(b.y, b.m, b.d) }], vec: v,
    };
  }
  const ym = yearMonthPillars(t.y, t.m, 15, 12, 0);
  add(ym.month, 1); add(ym.year, 0.5);
  return {
    type, key: `${t.y}-${String(t.m).padStart(2, '0')}`, label: `${t.y}년 ${t.m}월`,
    parts: [{ name: '월건', p: ym.month }, { name: '세운', p: ym.year }], vec: v,
  };
}

// 받침 유무에 따른 조사 선택: josa('축','과','와') → '과'
const josa = (w, withJong, without) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0 ? withJong : without);
const norm = (v) => { const s = v.reduce((a, b) => a + b, 0); return s ? v.map((x) => x / s) : v.map(() => 0); };
const REL = ['비겁', '식상', '재성', '관성', '인성'];
const REL_TEXT = [
  '나와 같은 기운이 더해져 자신감과 추진력이 붙습니다. 경쟁심도 함께 커지니 욕심은 조금 덜어 내면 좋습니다.',
  '표현력과 활동성이 살아납니다. 새로운 시도나 미뤄 둔 일을 시작하기 좋습니다.',
  '사주에서 재물과 결실로 보는 기운입니다. 기회가 보이면 차분히 챙겨 보세요.',
  '책임과 규율의 기운입니다. 무리한 확장보다 원칙대로 신중하게 움직이면 좋습니다.',
  '도움과 배움의 기운입니다. 주변의 조언과 지원을 받기 좋습니다.',
];
const EL_TEXT = ['성장과 시작', '열정과 확산', '안정과 조율', '결단과 결실', '지혜와 흐름'];
const WHEN = { day: '오늘은', week: '이번 주는', month: '이번 달은' };

// 운세 분석: 번호 가중치와 설명
export function fortune(P, info) {
  const dm = stemEl(P.day.s);
  const nat = natalElements(P);
  const per = norm(info.vec);
  const mx = Math.max(...nat);
  const lack = norm(nat.map((x) => mx - x));
  const wealth = (dm + 2) % 5;
  const w = per.map((x, e) => 1 + 3 * x + 2 * lack[e] + (e === wealth ? 0.5 : 0));
  let dom = 0;
  per.forEach((x, e) => { if (x > per[dom] + 1e-9) dom = e; });
  const rel = (dom - dm + 5) % 5;
  const weakest = nat.indexOf(Math.min(...nat));
  const lines = [
    `${WHEN[info.type]} ${EL_KO[dom]}(${EL[dom]}) 기운이 강합니다. ${EL_KO[dom]}${josa(EL_KO[dom], '은', '는')} ${EL_TEXT[dom]}의 기운입니다.`,
    `일간 ${STEMS_KO[P.day.s]}${EL_KO[dm]}(${STEMS[P.day.s]}) 기준으로 ${REL[rel]}에 해당합니다. ${REL_TEXT[rel]}`,
  ];
  const hc = periodHC(P, info);
  if (hc.summary) lines.push(hc.summary);
  if (mx - nat[weakest] >= 1) {
    lines.push(dom === weakest
      ? `사주에 부족한 ${EL_KO[weakest]}(${EL[weakest]}) 기운을 채워 주는 흐름이라 균형이 좋아집니다.`
      : `사주에 부족한 ${EL_KO[weakest]}(${EL[weakest]}) 기운은 번호에서 보완했습니다.`);
  }
  return { dm, nat, per, w, dom, rel: REL[rel], weakest, wealth, lines };
}

/* ---------- 합·충 (일지 기준) ---------- */
const YUKHAP = [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]; // 子丑 寅亥 卯戌 辰酉 巳申 午未
// 두 지지의 관계: 'chung'(충) | 'yukhap'(육합) | 'banhap'(삼합의 반합) | null
export function branchRel(a, b) {
  if (a === b) return null;
  if ((a + 6) % 12 === b) return 'chung';
  if (YUKHAP[a] === b) return 'yukhap';
  if (a % 4 === b % 4) return 'banhap'; // 申子辰·巳酉丑·寅午戌·亥卯未 가운데 두 글자
  return null;
}
export const stemHap = (a, b) => (a + 5) % 10 === b; // 甲己 乙庚 丙辛 丁壬 戊癸
const HC_KO = { chung: '충', yukhap: '육합', banhap: '반합' };
const HC_V = { chung: -1, yukhap: 1, banhap: 0.6 };
const brName = (b, j1, j2) => `${BRANCHES[b]}(${BRANCHES_KO[b]})${j1 ? josa(BRANCHES_KO[b], j1, j2) : ''}`;
// 기간의 합·충: v는 -1(충)~+1(합)
export function periodHC(P, info) {
  const db = P.day.b;
  if (info.type === 'week') {
    const sat = fromKey(info.key);
    let hap = 0, chung = 0, sum = 0;
    for (let i = -5; i <= 1; i++) {
      const x = ymd(addDays(sat, i)), r = branchRel(db, dayPillar(x.y, x.m, x.d).b);
      if (!r) continue;
      if (r === 'chung') chung++; else hap++;
      sum += HC_V[r];
    }
    const parts = [];
    if (hap) parts.push(`합이 드는 날이 ${hap}일`);
    if (chung) parts.push(`충이 드는 날이 ${chung}일`);
    return {
      v: Math.max(-1, Math.min(1, sum / 3)), kind: hap > chung ? 'banhap' : chung > hap ? 'chung' : null, stemHap: false,
      summary: parts.length ? `이번 주에는 일지 ${brName(db, '과', '와')} ${parts.join(', ')} 있습니다.` : '',
    };
  }
  const pp = info.parts[0].p, r = branchRel(db, pp.b);
  const what = info.type === 'day' ? '오늘 일진' : '이번 달 월건';
  const unit = info.type === 'day' ? '날' : '달';
  return {
    v: r ? HC_V[r] : 0, kind: r, stemHap: stemHap(P.day.s, pp.s),
    summary: r ? `일지 ${brName(db, '과', '와')} ${what}의 ${brName(pp.b, '이', '가')} ${HC_KO[r]}${r === 'chung' ? '이 되는' : '을 이루는'} ${unit}입니다.` : '',
  };
}

/* ---------- 더보기: 총점·재물운·애정운·소망운 ---------- */
const DURING = { day: '오늘', week: '이번 주', month: '이번 달' };
const clampScore = (x) => Math.max(30, Math.min(98, Math.round(x)));
const tier = (x) => (x >= 75 ? 'hi' : x >= 55 ? 'mid' : 'lo');
// 점수는 기간 오행을 일간 기준 십성 비중으로 바꾼 값, 부족한 오행의 보완 정도, 일지 합·충으로 계산한다.
export function detail(P, info, seed) {
  const dm = stemEl(P.day.s), per = norm(info.vec), nat = natalElements(P);
  const mx = Math.max(...nat), lack = norm(nat.map((x) => mx - x));
  const sh = [0, 1, 2, 3, 4].map((k) => per[(dm + k) % 5]); // 비겁 식상 재성 관성 인성
  const bal = per.reduce((a, x, e) => a + x * lack[e], 0);
  const hc = periodHC(P, info);
  const wealth = clampScore(55 + 40 * (sh[2] + 0.5 * sh[1] - 0.4 * sh[0]) + 12 * bal + 8 * hc.v);
  const love = clampScore(55 + 22 * (sh[2] + sh[3]) + 6 * sh[1] - 8 * sh[0] + 6 * bal + 16 * hc.v + (hc.stemHap ? 8 : 0));
  const wish = clampScore(55 + 34 * (sh[4] + 0.4 * sh[3] + 0.3 * sh[1]) - 6 * sh[0] + 16 * bal + 6 * hc.v);
  const total = clampScore(0.4 * wealth + 0.3 * love + 0.3 * wish);
  let rel = 0;
  sh.forEach((x, k) => { if (x > sh[rel] + 1e-9) rel = k; });
  const fill = (t) => t.replace(/\{때\}/g, WHEN[info.type]).replace(/\{동안\}/g, DURING[info.type]);
  const pick = (bank, score, key) => { const a = bank[tier(score)]; return fill(a[hash(`${seed}|${key}`) % a.length]); };
  const general = [pick(T.GENERAL, total, 'g'), T.GENERAL_REL[rel]];
  if (hc.kind) general.push(T.HC_TEXT[hc.kind]);
  const loveLines = [pick(T.LOVE, love, 'l'), T.LOVE_REL[rel]];
  if (hc.stemHap) loveLines.push('일간과 천간합이 들어 마음이 통하는 인연의 기운이 있습니다.');
  return {
    total, wealth, love, wish, rel: REL[rel], hc,
    general, wealthLines: [pick(T.WEALTH, wealth, 'w'), T.WEALTH_REL[rel]], loveLines, wishLines: [pick(T.WISH, wish, 's'), T.WISH_REL[rel]],
  };
}

// 재물 기운 점수: 그 기간 오행 중 재성(일간이 극하는 오행) 비중 + 식상(재성을 생하는 오행) 비중의 절반
export function wealthScore(P, info) {
  const dm = stemEl(P.day.s), per = norm(info.vec);
  return per[(dm + 2) % 5] + 0.5 * per[(dm + 1) % 5];
}

/* ---------- 번호 추출 ---------- */
// 끝자리 1·6 수, 2·7 화, 3·8 목, 4·9 금, 5·0 토 (하도 수리)
const DIGIT_EL = [2, 4, 1, 0, 3, 2, 4, 1, 0, 3];
export const numEl = (n) => DIGIT_EL[n % 10];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pickLine(seedStr, w) {
  const r = rng(hash(seedStr));
  const pool = [];
  for (let n = 1; n <= 45; n++) pool.push({ n, w: w[numEl(n)] });
  const out = [];
  for (let i = 0; i < 6; i++) {
    const tot = pool.reduce((a, x) => a + x.w, 0);
    let x = r() * tot, j = 0;
    while (j < pool.length - 1 && x >= pool[j].w) { x -= pool[j].w; j++; }
    out.push(pool[j].n);
    pool.splice(j, 1);
  }
  return out.sort((a, b) => a - b);
}
// 같은 사람·같은 기간이면 항상 같은 5줄
export function luckyLines(seedBase, w, count = 5) {
  const lines = [], seen = new Set();
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 50; a++) {
      const l = pickLine(`${seedBase}|${i}|${a}`, w);
      const k = l.join(',');
      if (!seen.has(k)) { seen.add(k); lines.push(l); break; }
    }
  }
  return lines;
}
// 운 적합도(0~100): 그 줄의 번호들이 이번 운의 오행 비중과 얼마나 맞는지. 당첨 확률과는 무관
export function lineFit(line, w) {
  const all = [];
  for (let n = 1; n <= 45; n++) all.push(w[numEl(n)]);
  all.sort((a, b) => a - b);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const lo = sum(all.slice(0, 6)), hi = sum(all.slice(-6));
  if (hi - lo < 1e-9) return 100;
  return Math.round(((sum(line.map((n) => w[numEl(n)])) - lo) / (hi - lo)) * 100);
}
export function profileSeed(name, P) {
  return [name, gz(P.year), gz(P.month), gz(P.day), P.hour ? gz(P.hour) : '--'].join('/');
}
// 프로필 → 양력 생일
export function solarBirth(p) {
  if (p.cal === 'lunar') return lunarToSolar(p.y, p.m, p.d, p.leap);
  return validSolar(p.y, p.m, p.d) ? { y: p.y, m: p.m, d: p.d } : null;
}
export function profilePillars(p) {
  const s = solarBirth(p);
  if (!s) return null;
  return pillars({ ...s, timeKnown: p.timeKnown, hh: p.hh, mm: p.mm, adj30: p.adj30 });
}
export const RANGE = { min: 1900, max: 2050 };

/* ---------- 로또 용지 QR ---------- */
// QR 주소 예: https://qr.dhlottery.co.kr/?v=1243q131617192739q...n000000000000<일련번호>
// v= 뒤에 회차, 이어서 게임마다 [문자 1개 + 번호 6개(2자리씩)], 빈 게임은 0으로 채워짐
export function parseQr(text) {
  const m = /[?&]v=(\d{1,5})((?:[a-z]\d{12})+)(\d*)/i.exec(String(text || '').trim());
  if (!m) return null;
  const round = Number(m[1]), games = [];
  const re = /([a-z])(\d{12})/gi;
  let g;
  while ((g = re.exec(m[2]))) {
    const n = g[2].match(/\d{2}/g).map(Number);
    if (n.every((x) => x === 0)) continue;
    if (!n.every((x) => x >= 1 && x <= 45) || new Set(n).size !== 6) return null;
    games.push({ n: n.sort((a, b) => a - b), kind: g[1].toLowerCase() });
  }
  if (!round || !games.length || games.length > 5) return null;
  return { round, games, key: m[1] + m[2].toLowerCase() + m[3] };
}
