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
    return { type, at: t, yearP: yearMonthPillars(t.y, t.m, t.d).year, key: keyOf(t), label: `${t.m}월 ${t.d}일`, parts: [{ name: '일진', p: dp }], vec: v, gz: [{ p: dp, w: 1 }] };
  }
  if (type === 'week') {
    // 한 주는 월~일, 추첨은 그 주 토요일
    const sat = weekSat(today), mon = addDays(sat, -5);
    const gzs = [];
    for (let i = 0; i < 7; i++) { const x = ymd(addDays(mon, i)), dp2 = dayPillar(x.y, x.m, x.d); add(dp2, 1); gzs.push({ p: dp2, w: 1 }); }
    const a = ymd(mon), b = ymd(sat), e = ymd(addDays(sat, 1));
    return {
      type, at: b, yearP: yearMonthPillars(b.y, b.m, b.d).year, key: keyOf(b), label: `${a.m}/${a.d} ~ ${e.m}/${e.d}`,
      parts: [{ name: '추첨일 일진', p: dayPillar(b.y, b.m, b.d) }], vec: v, gz: gzs,
    };
  }
  const ym = yearMonthPillars(t.y, t.m, 15, 12, 0);
  add(ym.month, 1); add(ym.year, 0.5);
  return {
    type, at: { y: t.y, m: t.m, d: 15 }, yearP: ym.year, key: `${t.y}-${String(t.m).padStart(2, '0')}`, label: `${t.y}년 ${t.m}월`,
    parts: [{ name: '월건', p: ym.month }, { name: '세운', p: ym.year }], vec: v, gz: [{ p: ym.month, w: 1 }, { p: ym.year, w: 0.5 }],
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
// 사주 네 지지의 자리별 비중 (일지가 가장 크다)
const POS = [['day', '일지', 1], ['month', '월지', 0.7], ['year', '년지', 0.4], ['hour', '시지', 0.4]];
// 한 지지(b)와 사주 지지들의 합·충: {v, haps:[...], chungs:[...]}
function hcWith(P, b) {
  let v = 0;
  const haps = [], chungs = [];
  for (const [key, name, w] of POS) {
    if (!P[key]) continue;
    const r = branchRel(P[key].b, b);
    if (!r) continue;
    v += w * HC_V[r];
    (r === 'chung' ? chungs : haps).push({ name, b: P[key].b, r });
  }
  return { v: Math.max(-1, Math.min(1, v)), haps, chungs };
}
// 기간의 합·충: v는 -1(충)~+1(합)
export function periodHC(P, info) {
  if (info.type === 'week') {
    let hap = 0, chung = 0, sum = 0;
    for (const { p } of info.gz) {
      const x = hcWith(P, p.b);
      sum += x.v;
      if (x.v > 0.3) hap++; else if (x.v < -0.3) chung++;
    }
    const parts = [];
    if (hap) parts.push(`합이 드는 날이 ${hap}일`);
    if (chung) parts.push(`충이 드는 날이 ${chung}일`);
    const v = Math.max(-1, Math.min(1, sum / 3));
    return { v, kind: v > 0.25 ? 'hap' : v < -0.25 ? 'chung' : null, stemHap: false, summary: parts.length ? `이번 주에는 사주와 ${parts.join(', ')} 있습니다.` : '' };
  }
  const pp = info.parts[0].p, x = hcWith(P, pp.b);
  const what = info.type === 'day' ? '오늘 일진' : '이번 달 월건';
  const hapStr = x.haps.map((h) => `${h.name} ${brName(h.b, '과', '와')} ${HC_KO[h.r]}`).join(', ');
  const chStr = x.chungs.map((h) => `${h.name} ${brName(h.b, '과', '와')}`).join(', ');
  let summary = '';
  if (hapStr && chStr) summary = `${what}의 ${brName(pp.b, '이', '가')} ${hapStr}을 이루고, ${chStr} 충이 됩니다.`;
  else if (hapStr) summary = `${what}의 ${brName(pp.b, '이', '가')} ${hapStr}을 이룹니다.`;
  else if (chStr) summary = `${what}의 ${brName(pp.b, '이', '가')} ${chStr} 충이 됩니다.`;
  return { v: x.v, kind: x.v > 0.25 ? 'hap' : x.v < -0.25 ? 'chung' : null, stemHap: stemHap(P.day.s, pp.s), summary };
}

/* ---------- 십성(음양 구분 10가지)과 일간의 힘 ---------- */
export const TEN = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
const BR_MAIN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8]; // 지지의 본기 천간: 子癸 丑己 寅甲 卯乙 辰戊 巳丙 午丁 未己 申庚 酉辛 戌戊 亥壬
// 일간(ds)에서 본 천간(s)의 십성 번호
export function tenIdx(ds, s) {
  return ((stemEl(s) - stemEl(ds) + 5) % 5) * 2 + (s % 2 === ds % 2 ? 0 : 1);
}
// 기간 간지를 십성 비중으로
function tenShares(P, info) {
  const v = new Array(10).fill(0);
  for (const { p, w } of info.gz) { v[tenIdx(P.day.s, p.s)] += w * 1.1; v[tenIdx(P.day.s, BR_MAIN[p.b])] += w; }
  return norm(v);
}
// 일간의 힘: 일간을 돕는 글자(비겁·인성)의 비중. 월지 3, 일지 1.5, 그 밖의 글자 1로 본다.
export function strength(P) {
  const ds = P.day.s;
  let sup = 0, tot = 0;
  const add = (stem, w) => { const k = (stemEl(stem) - stemEl(ds) + 5) % 5; tot += w; if (k === 0 || k === 4) sup += w; };
  for (const key of ['year', 'month', 'hour']) if (P[key]) add(P[key].s, 1);
  add(BR_MAIN[P.month.b], 3); add(BR_MAIN[P.day.b], 1.5); add(BR_MAIN[P.year.b], 1);
  if (P.hour) add(BR_MAIN[P.hour.b], 1);
  const r = sup / tot;
  // 여러 사주로 계산한 비중의 가운데 값이 0.41쯤이라 이를 기준으로 삼는다. 0.30 이하 신약, 0.52 이상 신강 (각 3분의 1쯤)
  return { r, g: Math.max(-1, Math.min(1, (r - 0.41) / 0.22)), kind: r >= 0.52 ? 'strong' : r <= 0.3 ? 'weak' : 'even' };
}
export const STRENGTH_KO = { strong: '강한 편 (신강)', weak: '약한 편 (신약)', even: '고른 편 (중화)' };


/* ---------- 재물 창고(재고)와 대운 ---------- */
// 재고: 재성 오행의 묘지(墓). 목→未, 화→戌, 토→戌(화토동궁), 금→丑, 수→辰
const TOMB = [7, 10, 10, 1, 4];
export const vaultBranch = (P) => TOMB[(stemEl(P.day.s) + 2) % 5];
const idx60 = (p) => { for (let i = p.s; i < 60; i += 10) if (i % 12 === p.b) return i; return 0; };
// t(UTC 분) 앞뒤의 절(節) 시각
function termsAround(tMin) {
  const a = TERMS.t;
  let lo = 0, hi = a.length - 1;
  if (tMin < a[0] || tMin >= a[hi]) return null;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (a[mid] <= tMin) lo = mid; else hi = mid - 1; }
  return { prev: a[lo], next: a[lo + 1] };
}
const YEAR_MIN = 365.2425 * 1440;
// 대운. b: 양력 생일 {y,m,d,timeKnown,hh,mm}, gender: 'm'|'f', at: 보는 날 {y,m,d}
// 양년생 남자·음년생 여자는 순행, 그 밖은 역행. 생일에서 다음(이전) 절까지의 날수 3일을 1년으로 쳐서 첫 대운이 시작된다.
export function daeun(P, b, gender, at) {
  if (gender !== 'm' && gender !== 'f') return null;
  const hh = b.timeKnown ? b.hh : 12, mm = b.timeKnown ? b.mm : 0;
  const birth = toUtcMin(b.y, b.m, b.d, hh, mm);
  const ta = termsAround(birth);
  if (!ta) return null;
  const fwd = (P.year.s % 2 === 0) === (gender === 'm');
  const startAge = (fwd ? ta.next - birth : birth - ta.prev) / 1440 / 3; // 년
  const start = birth + startAge * YEAR_MIN;
  const now = toUtcMin(at.y, at.m, at.d, 12, 0);
  const n = Math.floor((now - start) / (10 * YEAR_MIN)); // 0부터. 음수면 첫 대운 전
  const m0 = idx60(P.month);
  const at60 = (k) => { const i = (((m0 + (fwd ? k : -k)) % 60) + 60) % 60; return { s: i % 10, b: i % 12 }; };
  const yearOf = (k) => new Date((start + (k - 1) * 10 * YEAR_MIN + KST) * 60000).getUTCFullYear();
  const list = [];
  for (let k = 1; k <= 9; k++) list.push({ p: at60(k), from: yearOf(k) });
  const cur = n >= 0 ? { p: at60(n + 1), from: yearOf(n + 1), to: yearOf(n + 2) - 1 } : null;
  return { fwd, startAge, num: Math.max(1, Math.round(startAge)), cur, firstFrom: yearOf(1), list };
}

// 타고난 사주(원국)의 십성 개수: 일간을 뺀 천간 3자와 지지 4자의 본기
export function natalTen(P) {
  const v = new Array(10).fill(0);
  for (const k of ['year', 'month', 'hour']) if (P[k]) v[tenIdx(P.day.s, P[k].s)]++;
  for (const k of ['year', 'month', 'day', 'hour']) if (P[k]) v[tenIdx(P.day.s, BR_MAIN[P[k].b])]++;
  return v;
}

/* ---------- 더보기: 총점·재물운·애정운·소망운 ---------- */
const DURING = { day: '오늘', week: '이번 주', month: '이번 달' };
const clampScore = (x) => Math.max(30, Math.min(98, Math.round(x)));
const tier = (x) => (x >= 75 ? 'hi' : x >= 55 ? 'mid' : 'lo');
// 점수: 기간 간지의 십성 비중(음양 구분), 일간의 힘에 맞는 기운인지, 부족한 오행의 보완, 사주 지지와의 합·충으로 계산한다.
// opt: { gender, birth } 가 있으면 대운을 함께 본다
export function detail(P, info, seed, opt = {}) {
  const dm = stemEl(P.day.s), per = norm(info.vec), nat = natalElements(P);
  const mx = Math.max(...nat), lack = norm(nat.map((x) => mx - x));
  const bal = per.reduce((a, x, e) => a + x * lack[e], 0);
  const t = tenShares(P, info); // 비견 겁재 식신 상관 편재 정재 편관 정관 편인 정인
  const sh = [0, 1, 2, 3, 4].map((k) => t[2 * k] + t[2 * k + 1]); // 비겁 식상 재성 관성 인성
  const st = strength(P);
  const u = (sh[0] + sh[4]) - (sh[1] + sh[2] + sh[3]); // 기간의 기운이 일간을 돕는 쪽(+)인지 쓰게 하는 쪽(-)인지
  const fit = -st.g * u; // 약한 일간에는 돕는 기운, 강한 일간에는 쓰게 하는 기운이 맞다
  const hc = periodHC(P, info);
  // 재물 창고(재고): 기간에 재고 글자가 드는 비중, 사주의 재고를 충하는 비중
  const vb = vaultBranch(P), gzW = info.gz.reduce((a, x) => a + x.w, 0);
  const natVault = ['year', 'month', 'day', 'hour'].some((k) => P[k] && P[k].b === vb);
  const vaultIn = info.gz.reduce((a, x) => a + (x.p.b === vb ? x.w : 0), 0) / gzW;
  const vaultOpen = natVault ? info.gz.reduce((a, x) => a + (x.p.b === (vb + 6) % 12 ? x.w : 0), 0) / gzW : 0;
  // 대운: 일간의 힘에 맞는 기운이면 +, 넘치게 하는 기운이면 -
  const du = opt.birth && info.at ? daeun(P, opt.birth, opt.gender, info.at) : null;
  let dFit = 0, dRel = -1, dTen = -1;
  if (du && du.cur) {
    dTen = tenIdx(P.day.s, du.cur.p.s); dRel = dTen >> 1;
    const rb = tenIdx(P.day.s, BR_MAIN[du.cur.p.b]) >> 1;
    const help = (r) => (r === 0 || r === 4 ? 1 : -1);
    dFit = -st.g * (0.5 * help(dRel) + 0.5 * help(rb));
  }
  // 원국: 편재가 있고 일간이 약하지 않으면(편재가 이로운 역할) 횡재 구조, 식상과 재성이 함께 있으면 식신생재 구조
  const nt = natalTen(P);
  const natPJ = nt[4] > 0, natPJGood = natPJ && st.kind !== 'weak', natSJ = nt[2] + nt[3] > 0 && nt[4] + nt[5] > 0;
  // 횡재는 편재를 정재보다 크게 본다
  const wealth = clampScore(55 + 38 * (t[4] + 0.9 * t[5] + 0.55 * t[2] + 0.4 * t[3] - 0.55 * t[1] - 0.3 * t[0])
    + 10 * fit + 8 * st.g * sh[2] + 8 * bal + 8 * hc.v + 6 * vaultIn + 3 * vaultOpen + 4 * dFit + (dRel === 2 ? 3 : dRel === 1 ? 2 : 0) + (natPJGood ? 3 : 0) + (natSJ ? 2 : 0));
  const love = clampScore(55 + 22 * (t[5] + 0.85 * t[4] + t[7] + 0.7 * t[6]) + 8 * t[2] - 4 * t[3] - 10 * t[1] - 5 * t[0] + 4 * t[9]
    + 9 * fit + 5 * bal + 15 * hc.v + (hc.stemHap ? 8 : 0) + 3 * dFit);
  const wish = clampScore(55 + 32 * (t[9] + 0.7 * t[8] + 0.5 * t[7] + 0.3 * t[6] + 0.4 * t[2] + 0.2 * t[3]) - 6 * t[1]
    + 12 * fit + 10 * bal + 6 * hc.v + 4 * dFit);
  const total = clampScore(0.4 * wealth + 0.3 * love + 0.3 * wish);
  let ten = 0;
  t.forEach((x, k) => { if (x > t[ten] + 1e-9) ten = k; });
  // 문구 선택용 난수(0~1). 번호 추출에 쓰는 hash()와 별개로, 항목마다 서로 독립이 되도록 한 번 더 섞는다.
  const rnd = (key) => {
    let h = hash(`${seed}|${key}`);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  // 항목마다 기간에 들어온 십성 가운데 하나를 비중에 따라 고른다 (사람과 항목에 따라 다른 십성 문장이 나온다)
  const tenFor = (key) => {
    let x = rnd(`ten|${key}`), k = 0;
    while (k < 9 && x >= t[k]) { x -= t[k]; k++; }
    return t[k] > 0 ? k : ten;
  };
  const fill = (x) => x.replace(/\{때\}/g, WHEN[info.type]).replace(/\{동안\}/g, DURING[info.type]);
  const pick = (bank, score, key) => { const a = bank[tier(score)]; return fill(a[Math.floor(rnd(key) * a.length)]); };
  const stKey = st.kind === 'even' ? 'even' : `${st.kind}_${u > 0 ? 'help' : 'use'}`;
  const one = (a, key) => a[Math.floor(rnd(key) * a.length)]; // 여러 문장 가운데 하나
  const general = [pick(T.GENERAL, total, 'g'), one(T.GENERAL_TG[ten], 'tg|g'), fill(T.STRENGTH_TEXT[stKey])];
  const tw = tenFor('w'), tl = tenFor('l'), ts = tenFor('s');
  if (hc.kind) general.push(one(T.HC_TEXT[hc.kind], 'hc'));
  const loveLines = [pick(T.LOVE, love, 'l'), one(T.LOVE_TG[tl], 'tg|l')];
  if (hc.stemHap) loveLines.push(one(T.HC_TEXT.stemHap, 'sh'));
  const wealthLines = [pick(T.WEALTH, wealth, 'w'), one(T.WEALTH_TG[tw], 'tg|w')];
  const wishLines = [pick(T.WISH, wish, 's'), one(T.WISH_TG[ts], 'tg|s')];
  // 횡재(편재)·식신생재·재물 창고
  const vname = `${BRANCHES[vb]}(${BRANCHES_KO[vb]})`;
  const vfill = (x) => fill(x).replace(/\{고\}/g, vname);
  const windfall = t[4] >= 0.2, saengjae = sh[1] >= 0.2 && sh[2] >= 0.2;
  if (windfall) wealthLines.push(fill(one(T.WINDFALL_TEXT, 'wf')));
  if (saengjae) wealthLines.push(one(T.SIKSANG_SAENGJAE_TEXT, 'sj'));
  if (vaultIn > 0) wealthLines.push(vfill(T.VAULT_TEXT.period));
  else if (vaultOpen > 0) wealthLines.push(vfill(T.VAULT_TEXT.open));
  else if (natVault) wealthLines.push(vfill(T.VAULT_TEXT.natal));
  if (natPJ) wealthLines.push(natPJGood ? T.NATAL_WEALTH_TEXT.pj : T.NATAL_WEALTH_TEXT.pjWeak);
  if (natSJ) wealthLines.push(T.NATAL_WEALTH_TEXT.sj);
  // 올해 운(세운)
  let year = null;
  if (info.yearP) {
    const yt = tenIdx(P.day.s, info.yearP.s), yr = branchRel(P.day.b, info.yearP.b);
    year = { p: info.yearP, ten: TEN[yt] };
    let line = `올해 ${STEMS[info.yearP.s]}${BRANCHES[info.yearP.b]}(${gzKo(info.yearP)})년은 일간 기준 ${TEN[yt]}의 해입니다. ${T.YEAR_TG[yt]}`;
    if (yr) line += ` 올해의 ${brName(info.yearP.b, '이', '가')} 일지 ${brName(P.day.b, '과', '와')} ${HC_KO[yr]}${yr === 'chung' ? '이 되어 변화와 이동이 잦을 수 있습니다.' : '을 이루어 일이 순조롭게 맞물립니다.'}`;
    general.push(line);
  }
  // 대운
  let dn = null;
  if (du && du.cur) {
    const dp = du.cur.p, kind = dFit > 0.25 ? 'good' : dFit < -0.25 ? 'bad' : 'even';
    dn = { p: dp, from: du.cur.from, to: du.cur.to, ten: TEN[dTen], kind };
    general.push(`지금은 ${STEMS[dp.s]}${BRANCHES[dp.b]}(${gzKo(dp)}) 대운(${du.cur.from}~${du.cur.to}년)으로, 일간 기준 ${TEN[dTen]}의 대운입니다. ${T.DAEUN_TG[dTen]}`);
    general.push(T.DAEUN_FIT[kind]);
    wealthLines.push(T.DAEUN_WEALTH[dRel]);
    wishLines.push(T.DAEUN_WISH[dRel]);
  }
  return {
    total, wealth, love, wish, ten: TEN[ten], strength: st.kind, hc, year, daeun: dn,
    flags: { windfall, saengjae, vaultIn: vaultIn > 0, vaultOpen: vaultOpen > 0, natVault, natPJ, natPJGood, natSJ },
    general, wealthLines, loveLines, wishLines,
  };
}

// 재물 기운 점수('행운이 강한 날'): 편재 + 정재의 0.85 + 식상(재성을 생하는 기운)의 절반. 횡재는 편재를 더 크게 본다
export function wealthScore(P, info) {
  const t = tenShares(P, info);
  return t[4] + 0.85 * t[5] + 0.5 * (t[2] + t[3]);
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
// fixed: 꼭 넣을 번호(자주 나온 번호 옵션). 사주 번호 6개를 먼저 뽑고, 뒤에 뽑힌 번호부터 fixed로 바꾼다.
// 그래서 옵션을 켜도 사주 번호는 fixed 개수만큼만 바뀐다
function pickLine(seedStr, w, fixed = []) {
  const r = rng(hash(seedStr));
  const pool = [];
  for (let n = 1; n <= 45; n++) pool.push({ n, w: w[numEl(n)] });
  const base = [];
  for (let i = 0; i < 6; i++) {
    const tot = pool.reduce((a, x) => a + x.w, 0);
    let x = r() * tot, j = 0;
    while (j < pool.length - 1 && x >= pool[j].w) { x -= pool[j].w; j++; }
    base.push(pool[j].n);
    pool.splice(j, 1);
  }
  const out = [...fixed, ...base.filter((n) => !fixed.includes(n)).slice(0, 6 - fixed.length)];
  return out.sort((a, b) => a - b);
}
// 같은 사람·같은 기간이면 항상 같은 5줄
export function luckyLines(seedBase, w, count = 5, fixed = []) {
  const lines = [], seen = new Set();
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 50; a++) {
      const l = pickLine(`${seedBase}|${i}|${a}`, w, fixed);
      const k = l.join(',');
      if (!seen.has(k)) { seen.add(k); lines.push(l); break; }
    }
  }
  return lines;
}
// 자주 나온 번호: round 회 직전 span회(보너스 제외)에서 가장 많이 나온 k개.
// 동률이면 더 최근에 나온 번호, 그다음 작은 번호 순. 필요한 회차가 하나라도 없으면 null
export const HOT_SPAN = 52; // 최근 52회(약 1년). 동행복권 통계의 '최근 52주'와 같은 범위
export function hotNumbers(draws, round, span = HOT_SPAN, k = 2) {
  const cnt = new Array(46).fill(0), last = new Array(46).fill(0);
  for (let r = round - span; r < round; r++) {
    const d = draws[r];
    if (!d || !Array.isArray(d.n) || d.n.length !== 6) return null;
    for (const n of d.n) { cnt[n]++; last[n] = r; }
  }
  const order = [];
  for (let n = 1; n <= 45; n++) order.push(n);
  order.sort((a, b) => cnt[b] - cnt[a] || last[b] - last[a] || a - b);
  const n = order.slice(0, k);
  return { n, c: n.map((x) => cnt[x]), from: round - span, to: round - 1 };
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
