import * as C from '../src/core.js';
import KLC from 'korean-lunar-calendar';
let fail = 0;
const eq = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const str = (P) => ['year', 'month', 'day', 'hour'].map((k) => (P[k] ? C.gz(P[k]) : '--')).join(' ');

// 알려진 사주
eq('2000-01-01 12:00', str(C.pillars({ y: 2000, m: 1, d: 1, timeKnown: true, hh: 12, mm: 0 })), '己卯 丙子 戊午 戊午');
eq('2024-02-10 설날', str(C.pillars({ y: 2024, m: 2, d: 10, timeKnown: false })), '甲辰 丙寅 甲辰 --');
// 입춘 경계: 2024-02-04 17:27 KST
eq('입춘 직전', str(C.pillars({ y: 2024, m: 2, d: 4, timeKnown: true, hh: 17, mm: 20 })).slice(0, 5), '癸卯 乙丑');
eq('입춘 직후', str(C.pillars({ y: 2024, m: 2, d: 4, timeKnown: true, hh: 17, mm: 30 })).slice(0, 5), '甲辰 丙寅');
eq('절입일 표시', C.termOnDate(2024, 2, 4), '17:27');
eq('절입일 아님', C.termOnDate(2024, 2, 5), null);
// 시주: 甲일 23:10 → 子시(甲子), 30분 보정 시 亥시
const d0 = C.pillars({ y: 2024, m: 2, d: 10, timeKnown: true, hh: 23, mm: 10 });
eq('자시', C.gz(d0.hour), '甲子');
eq('30분 보정', C.gz(C.pillars({ y: 2024, m: 2, d: 10, timeKnown: true, hh: 23, mm: 10, adj30: true }).hour), '乙亥');
eq('00:10 보정', C.gz(C.pillars({ y: 2024, m: 2, d: 10, timeKnown: true, hh: 0, mm: 10, adj30: true }).hour), '甲子');

// 일진: 라이브러리와 전수 대조 (1900~2050, 매 7일)
const KO = (p) => C.gzKo(p) + '일';
let bad = 0, n = 0;
for (let t = Date.UTC(1900, 2, 1); t < Date.UTC(2050, 11, 1); t += 7 * 86400000) {
  const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
  const c = new KLC(); c.setSolarDate(y, m, dd);
  n++; if (c.getGapja().day !== KO(C.dayPillar(y, m, dd))) bad++;
}
eq(`일진 대조 ${n}건`, bad, 0);

// 음력 변환
eq('음력 2024-01-01', C.lunarToSolar(2024, 1, 1, false), { y: 2024, m: 2, d: 10 });
eq('윤달 2023 윤2월 15', C.lunarToSolar(2023, 2, 15, true), { y: 2023, m: 4, d: 5 });
eq('없는 윤달', C.lunarToSolar(2024, 3, 1, true), null);
eq('양력 검증', C.validSolar(2023, 2, 29), false);

// 회차
eq('1239회', C.roundOfSaturday(new Date(2026, 7, 29)), 1239);
eq('1239회 날짜', C.keyOf(C.ymd(C.dateOfRound(1239))), '2026-08-29');
eq('주 토요일(일)', C.keyOf(C.ymd(C.saturdayOf(new Date(2026, 11, 13)))), '2026-12-19');
eq('주 토요일(토)', C.keyOf(C.ymd(C.saturdayOf(new Date(2026, 11, 12)))), '2026-12-12');
eq('12월 회차', C.targetRounds('month', '2026-12'), [1253, 1254, 1255, 1256]);
eq('일 회차', C.targetRounds('day', '2026-12-13'), [1255]);
eq('월~일 주: 일요일은 전날 토요일', C.keyOf(C.ymd(C.weekSat(new Date(2026, 11, 13)))), '2026-12-12');
eq('월~일 주: 월요일', C.keyOf(C.ymd(C.weekSat(new Date(2026, 11, 14)))), '2026-12-19');
eq('월~일 주: 토요일', C.keyOf(C.ymd(C.weekSat(new Date(2026, 11, 19)))), '2026-12-19');
eq('주 라벨(일요일)', C.periodInfo('week', new Date(2026, 11, 13)).label, '12/7 ~ 12/13');
eq('주 라벨(해 넘김)', C.periodInfo('week', new Date(2026, 11, 30)).label, '12/28 ~ 1/3');
const qr = C.parseQr('https://qr.dhlottery.co.kr/?v=1243q131617192739q041113253637q020310153740n000000000000n000000000000122859754011110245');
eq('QR 회차', qr && qr.round, 1243);
eq('QR 번호', qr && qr.games.map((g) => g.kind + g.n.join(',')), ['q13,16,17,19,27,39', 'q4,11,13,25,36,37', 'q2,3,10,15,37,40']);
eq('QR 5줄·수동', C.parseQr('http://m.dhlottery.co.kr/?v=0900m010203040506m070809101112q131415161718q192021222324m2526272829301234567890').games.length, 5);
eq('QR 잘못된 번호', C.parseQr('https://qr.dhlottery.co.kr/?v=1243q131617192799n000000000000'), null);
eq('QR 중복 번호', C.parseQr('https://qr.dhlottery.co.kr/?v=1243q131313192739'), null);
eq('QR 아님', C.parseQr('https://example.com/?v=abc'), null);
eq('QR 빈 용지', C.parseQr('https://qr.dhlottery.co.kr/?v=1243n000000000000'), null);
// 합·충
eq('육합 子丑', C.branchRel(0, 1), 'yukhap'); eq('육합 寅亥', C.branchRel(2, 11), 'yukhap'); eq('육합 午未', C.branchRel(6, 7), 'yukhap');
eq('충 子午', C.branchRel(0, 6), 'chung'); eq('충 卯酉', C.branchRel(3, 9), 'chung'); eq('충 巳亥', C.branchRel(11, 5), 'chung');
eq('반합 巳酉丑', [C.branchRel(1, 9), C.branchRel(5, 1), C.branchRel(9, 5)], ['banhap', 'banhap', 'banhap']);
eq('반합 申子辰', C.branchRel(8, 4), 'banhap'); eq('무관 子寅', C.branchRel(0, 2), null); eq('같은 글자', C.branchRel(4, 4), null);
{ let sym = 0, yk = 0, ch = 0, bh = 0; for (let a2 = 0; a2 < 12; a2++) for (let b2 = 0; b2 < 12; b2++) { const r = C.branchRel(a2, b2); if (r !== C.branchRel(b2, a2)) sym++; if (r === 'yukhap') yk++; if (r === 'chung') ch++; if (r === 'banhap') bh++; }
  eq('합충 대칭·개수(육합 12, 충 12, 반합 24)', [sym, yk, ch, bh], [0, 12, 12, 24]); }
eq('천간합 甲己·丙辛', [C.stemHap(0, 5), C.stemHap(7, 2), C.stemHap(0, 1)], [true, true, false]);
// 더보기 점수·문구: 2년치 날짜 × 사주 3개
{
  const profs = [{ y: 1975, m: 5, d: 20, timeKnown: true, hh: 9, mm: 30 }, { y: 1976, m: 8, d: 17, timeKnown: true, hh: 22, mm: 0 }, { y: 1990, m: 12, d: 1, timeKnown: false }];
  let bad = 0, n = 0, min = 100, max = 0; const texts = new Set(), totals = new Set(); let hcDays = 0, sumTot = 0;
  for (const pf of profs) { const PP = C.pillars(pf);
    for (let i = 0; i < 730; i++) { const dt = C.addDays(new Date(2026, 0, 1), i);
      for (const type of (i % 7 === 0 ? ['day', 'week', 'month'] : ['day'])) {
        const info = C.periodInfo(type, dt), d = C.detail(PP, info, 'seed|' + type + '|' + info.key), d2 = C.detail(PP, info, 'seed|' + type + '|' + info.key);
        n++; const all = [...d.general, ...d.wealthLines, ...d.loveLines, ...d.wishLines];
        if (JSON.stringify(d) !== JSON.stringify(d2)) bad++;
        for (const v of [d.total, d.wealth, d.love, d.wish]) { if (!(Number.isInteger(v) && v >= 30 && v <= 98)) bad++; min = Math.min(min, v); max = Math.max(max, v); }
        if (all.length < 8 || all.some((t) => !t || /[{}]|undefined/.test(t))) bad++;
        if (type === 'day') { texts.add(d.general[0]); totals.add(d.total); sumTot += d.total; if (d.hc.kind) hcDays++; }
        const f = C.fortune(PP, info); if (!!d.hc.summary !== f.lines.includes(d.hc.summary) && d.hc.summary) bad++;
      } } }
  eq(`더보기 ${n}건 형식·결정성`, bad, 0);
  console.log('    점수 범위', min, max, '일 총점 평균', (sumTot / 2190).toFixed(1), '총점 종류', totals.size, '총운 문장 종류', texts.size, '합충 있는 날 비율', (hcDays / 2190).toFixed(2));
  eq('점수 폭(최저 50 이하, 최고 85 이상)', min <= 50 && max >= 85, true);
  eq('총운 문장 18종 모두 사용', texts.size, 18);
}
{ const PP = C.pillars({ y: 1975, m: 5, d: 20, timeKnown: true, hh: 9, mm: 30 });
  eq('조사: 화는', C.fortune(PP, C.periodInfo('week', new Date(2026, 11, 13))).lines[0], '이번 주는 화(火) 기운이 강합니다. 화는 열정과 확산의 기운입니다.');
  eq('조사: 寅(인)과', C.periodHC(PP, C.periodInfo('week', new Date(2026, 11, 13))).summary, '이번 주에는 일지 寅(인)과 합이 드는 날이 1일, 충이 드는 날이 1일 있습니다.'); }
// 알려진 예: 일지 丑, 2026-12-13 일진 辛酉 → 반합
{ const PP = C.pillars({ y: 1976, m: 8, d: 17, timeKnown: true, hh: 22, mm: 0 }); const info = C.periodInfo('day', new Date(2026, 11, 13));
  eq('예시 사주', ['year', 'month', 'day', 'hour'].map((k) => C.gz(PP[k])).join(' '), '丙辰 丙申 辛丑 己亥');
  eq('예시 합충 문구', C.periodHC(PP, info).summary, '일지 丑(축)과 오늘 일진의 酉(유)가 반합을 이루는 날입니다.'); }
// 등수
const dr = { n: [1, 2, 3, 4, 5, 6], b: 7 };
eq('1등', C.rankOf([1, 2, 3, 4, 5, 6], dr).rank, 1);
eq('2등', C.rankOf([1, 2, 3, 4, 5, 7], dr).rank, 2);
eq('3등', C.rankOf([1, 2, 3, 4, 5, 8], dr).rank, 3);
eq('4등', C.rankOf([1, 2, 3, 4, 9, 8], dr).rank, 4);
eq('5등', C.rankOf([1, 2, 3, 10, 9, 8], dr).rank, 5);
eq('낙첨', C.rankOf([1, 2, 11, 10, 9, 8], dr).rank, 0);

// 번호: 형식·결정성·가중치 효과
const prof = { name: '테스트', cal: 'solar', y: 1975, m: 5, d: 20, timeKnown: true, hh: 9, mm: 30 };
const P = C.profilePillars(prof);
console.log('    사주', str(P), '오행', C.natalElements(P).join(','));
const today = new Date(2026, 11, 13);
for (const type of ['day', 'week', 'month']) {
  const info = C.periodInfo(type, today), f = C.fortune(P, info);
  const a = C.luckyLines(C.profileSeed(prof.name, P) + '|' + type + '|' + info.key, f.w);
  const b = C.luckyLines(C.profileSeed(prof.name, P) + '|' + type + '|' + info.key, f.w);
  const okFmt = a.length === 5 && a.every((l) => l.length === 6 && new Set(l).size === 6 && l.every((x) => x >= 1 && x <= 45) && l.join() === [...l].sort((x, y) => x - y).join());
  eq(`${type} 형식`, okFmt, true); eq(`${type} 결정성`, a, b);
  console.log('    ', info.key, info.label, info.parts.map((p) => p.name + C.gz(p.p)).join(' '), 'w', f.w.map((x) => x.toFixed(2)).join(' '));
  f.lines.forEach((l) => console.log('      ', l)); console.log('      ', a.map((l) => l.join(' ')).join(' | '));
}
// 운 적합도
eq('적합도 최대', C.lineFit([2, 7, 12, 17, 22, 27], [1, 3, 1, 1, 1]), 100);
eq('적합도 최소', C.lineFit([1, 3, 4, 5, 6, 8], [1, 3, 1, 1, 1]), 0);
eq('적합도 중간', C.lineFit([2, 7, 12, 1, 3, 4], [1, 3, 1, 1, 1]), 50);
eq('적합도 균등', C.lineFit([1, 2, 3, 4, 5, 6], [1, 1, 1, 1, 1]), 100);
// 가중치가 실제로 반영되는지: 화 가중 3배면 끝자리 2·7 비중이 커야 함
let fire = 0, tot = 0;
for (let i = 0; i < 400; i++) for (const l of C.luckyLines('s' + i, [1, 3, 1, 1, 1], 1)) for (const x of l) { tot++; if (C.numEl(x) === 1) fire++; }
eq('가중치 반영(화 비중 0.3 이상)', fire / tot > 0.3, true);
const cnt = [0, 0, 0, 0, 0]; for (let x = 1; x <= 45; x++) cnt[C.numEl(x)]++;
eq('오행별 번호 수', cnt, [9, 9, 9, 9, 9]);
eq('범위 밖', C.pillars({ y: 1890, m: 1, d: 1 }), null);
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
