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
