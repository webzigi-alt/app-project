import * as C from '../src/core.js';
import * as T from '../src/fortune_text.js';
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
// 십성(음양 구분)
eq('십성 甲일간', [0,1,2,3,4,5,6,7,8,9].map((x) => C.TEN[C.tenIdx(0, x)]).join(' '), '비견 겁재 식신 상관 편재 정재 편관 정관 편인 정인');
eq('십성 辛일간: 丙 정관, 丁 편관, 甲 정재, 乙 편재, 庚 겁재', [2, 3, 0, 1, 6].map((x) => C.TEN[C.tenIdx(7, x)]).join(' '), '정관 편관 정재 편재 겁재');
eq('십성 庚일간: 丙 편관, 甲 편재', [2, 0].map((x) => C.TEN[C.tenIdx(6, x)]).join(' '), '편관 편재');
// 일간의 힘: 같은 오행으로 가득한 사주는 신강, 설기·극하는 글자만 있으면 신약
eq('신강 예(甲寅 甲寅 甲寅 甲子)', C.strength({ year: { s: 0, b: 2 }, month: { s: 0, b: 2 }, day: { s: 0, b: 2 }, hour: { s: 0, b: 0 } }).kind, 'strong');
eq('신약 예(庚申 庚申 甲申 庚午)', C.strength({ year: { s: 6, b: 8 }, month: { s: 6, b: 8 }, day: { s: 0, b: 8 }, hour: { s: 6, b: 6 } }).kind, 'weak');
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
        if (all.length < 9 || all.some((x) => !x || /[{}]|undefined/.test(x))) bad++;
        if (type === 'day') { texts.add(d.general[0]); totals.add(d.total); sumTot += d.total; if (d.hc.kind) hcDays++; }
        const f = C.fortune(PP, info); if (d.hc.summary && !f.lines.includes(d.hc.summary)) bad++;
      } } }
  eq(`더보기 ${n}건 형식·결정성`, bad, 0);
  console.log('    점수 범위', min, max, '일 총점 평균', (sumTot / 2190).toFixed(1), '총점 종류', totals.size, '총운 문장 종류', texts.size, '합충 있는 날 비율', (hcDays / 2190).toFixed(2));
  eq('점수 폭(최저 45 이하, 최고 88 이상)', min <= 45 && max >= 88, true);
  eq('총운 문장 18종 모두 사용', texts.size, 18);
}
// 사람마다 구분되는 정도: 같은 날 사주 360개
{
  const today2 = new Date(2026, 11, 13), combos = new Map(), kinds = { strong: 0, weak: 0, even: 0 }; let n2 = 0;
  for (let y = 1950; y < 2010; y++) for (const [mm, dd] of [[1, 15], [3, 3], [5, 11], [7, 22], [9, 14], [11, 30]]) {
    const PP = C.pillars({ y, m: mm, d: dd, timeKnown: false }), d = C.detail(PP, C.periodInfo('day', today2), 'x');
    const k = [d.total, d.wealth, d.love, d.wish].join('/'); combos.set(k, (combos.get(k) || 0) + 1); kinds[d.strength]++; n2++;
  }
  const top = Math.max(...combos.values());
  console.log('    같은 날 사주', n2, '개: 점수 조합', combos.size, '종, 가장 흔한 조합', top, '명, 신강/신약/중화', JSON.stringify(kinds));
  eq('점수 조합 200종 이상, 최다 중복 8명 이하', combos.size >= 200 && top <= 8, true);
  eq('신강·신약·중화가 각각 15% 이상', Object.values(kinds).every((v) => v / n2 >= 0.15), true);
}
// 사용자가 알려 준 두 생일(둘 다 금 일간, 목 없음)이 이제 다르게 나오는지
{
  const A = C.pillars({ y: 2007, m: 9, d: 14, timeKnown: false }), B = C.pillars({ y: 2006, m: 5, d: 11, timeKnown: false });
  let same = 0; const rows = [];
  for (const type of ['day', 'week', 'month']) { const info = C.periodInfo(type, new Date(2026, 11, 13));
    const a2 = C.detail(A, info, 'a'), b2 = C.detail(B, info, 'b'); rows.push(`${type} ${a2.total}/${a2.wealth}/${a2.love}/${a2.wish}(${a2.ten},${a2.strength}) vs ${b2.total}/${b2.wealth}/${b2.love}/${b2.wish}(${b2.ten},${b2.strength})`);
    if ([a2.total, a2.wealth, a2.love, a2.wish].join() === [b2.total, b2.wealth, b2.love, b2.wish].join()) same++; }
  console.log('    ' + rows.join('\n    '));
  eq('두 생일의 점수가 세 기간 모두 다름', same, 0);
}
// 문구의 개인차: 두 생일 × 이름 조합에서 네 항목의 문구가 모두 같은 경우가 드문지
{
  const names = ['큰딸', '작은딸', '아들', '딸', '첫째', '둘째', '아내', '남편', '엄마', '아빠', '지우', '서연', '하준', '도윤'];
  const A = C.pillars({ y: 2007, m: 9, d: 14, timeKnown: false }), B = C.pillars({ y: 2006, m: 5, d: 11, timeKnown: false });
  const sec = (nm, PP, info) => { const d = C.detail(PP, info, `${C.profileSeed(nm, PP)}|more|${info.type}|${info.key}`); return [d.general.join(' '), d.wealthLines.join(' '), d.loveLines.join(' '), d.wishLines.join(' ')]; };
  let pairs = 0, all4 = 0, three = 0; const used = new Set();
  for (let i = 0; i < 28; i++) { const dt = C.addDays(new Date(2026, 11, 1), i);
    for (const type of ['day', 'week', 'month']) { const info = C.periodInfo(type, dt);
      for (const na of names) for (const nb of names) { if (na === nb) continue; const a2 = sec(na, A, info), b2 = sec(nb, B, info); const k = a2.filter((x, j) => x === b2[j]).length; pairs++; if (k === 4) all4++; if (k >= 3) three++; a2.forEach((x) => used.add(x)); } } }
  console.log('    두 사람 비교', pairs, '건: 네 항목 모두 같은 비율', (all4 / pairs * 100).toFixed(2) + '%', '세 항목 이상', (three / pairs * 100).toFixed(2) + '%', '서로 다른 문단 수', used.size);
  eq('네 항목이 모두 같은 경우 0.5% 미만', all4 / pairs < 0.005, true);
  const info = C.periodInfo('week', new Date(2026, 11, 13)); eq('같은 사람·같은 기간은 항상 같은 문구', sec('큰딸', A, info), sec('큰딸', A, info));
}
// 십성·합충 문장 묶음: 십성마다 4문장, 합·충 5문장씩, 전체 문장에 중복이 없고 마침표로 끝나는지
{
  const banks = [T.GENERAL_TG, T.WEALTH_TG, T.LOVE_TG, T.WISH_TG];
  eq('십성 문장 4묶음 × 10십성 × 4문장', banks.map((b) => b.length + ':' + b.every((a) => a.length === 4)), ['10:true', '10:true', '10:true', '10:true']);
  eq('합·충·천간합 문장 수', [T.HC_TEXT.hap.length, T.HC_TEXT.chung.length, T.HC_TEXT.stemHap.length], [5, 5, 3]);
  const all = [...banks.flat(2), ...Object.values(T.HC_TEXT).flat()];
  eq('문장 173개 중복 없음', [all.length, new Set(all).size], [173, 173]);
  eq('모든 문장이 마침표로 끝나고 빈칸·치환자 없음', all.filter((x) => !/[가-힣]\.$/.test(x) || /\{|\s{2}|^\s|undefined/.test(x)).length, 0);
  const TEN = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
  eq('십성 문장이 제 십성 이름으로 시작', banks.every((b) => b.every((a, k) => a.every((x) => x.startsWith(TEN[k])))), true);
  // 두 생일: 같은 십성·같은 합충이 걸렸을 때 문장까지 같은 비율
  const names = ['큰딸', '작은딸', '아들', '딸', '첫째', '둘째', '아내', '남편', '엄마', '아빠', '지우', '서연', '하준', '도윤'];
  const A = C.pillars({ y: 2007, m: 9, d: 14, timeKnown: false }), B = C.pillars({ y: 2006, m: 5, d: 11, timeKnown: false });
  const det = (nm, PP, info) => C.detail(PP, info, `${C.profileSeed(nm, PP)}|more|${info.type}|${info.key}`);
  let hcBoth = 0, hcSame = 0, lines = 0, lineSame = 0, usedHc = new Set(), usedTg = new Set();
  for (let i = 0; i < 28; i++) { const dt = C.addDays(new Date(2026, 11, 1), i);
    for (const type of ['day', 'week', 'month']) { const info = C.periodInfo(type, dt);
      for (const na of names) for (const nb of names) { if (na === nb) continue; const a = det(na, A, info), b = det(nb, B, info);
        if (a.hc.kind && a.hc.kind === b.hc.kind) { hcBoth++; if (a.general[3] === b.general[3]) hcSame++; }
        if (a.hc.kind) usedHc.add(a.general[3]);
        for (const k of ['wealthLines', 'loveLines', 'wishLines']) { lines++; if (a[k][1] === b[k][1]) lineSame++; usedTg.add(a[k][1]); }
        lines++; if (a.general[1] === b.general[1]) lineSame++; usedTg.add(a.general[1]); } } }
  console.log('    같은 합·충일 때 문장까지 같은 비율', (hcSame / hcBoth * 100).toFixed(1) + '%', `(${hcBoth}건)`, '십성 문장이 같은 비율', (lineSame / lines * 100).toFixed(1) + '%', '쓰인 합충 문장', usedHc.size, '쓰인 십성 문장', usedTg.size);
  eq('같은 합·충이어도 문장이 같은 경우 30% 미만', hcSame / hcBoth < 0.3, true);
  eq('십성 문장이 같은 경우 10% 미만', lineSame / lines < 0.1, true);
  const wk = C.periodInfo('week', new Date(2026, 11, 14)); eq('이번 주(12/14~) 라벨', wk.label, '12/14 ~ 12/20');
}
{ const PP = C.pillars({ y: 1975, m: 5, d: 20, timeKnown: true, hh: 9, mm: 30 });
  eq('조사: 화는', C.fortune(PP, C.periodInfo('week', new Date(2026, 11, 13))).lines[0], '이번 주는 화(火) 기운이 강합니다. 화는 열정과 확산의 기운입니다.');
  console.log('    주간 합충:', C.periodHC(PP, C.periodInfo('week', new Date(2026, 11, 13))).summary); }
// 알려진 예: 丙辰 丙申 辛丑 己亥, 2026-12-13 일진 辛酉 → 일지 丑과 반합, 년지 辰과 육합
{ const PP = C.pillars({ y: 1976, m: 8, d: 17, timeKnown: true, hh: 22, mm: 0 }); const info = C.periodInfo('day', new Date(2026, 11, 13));
  eq('예시 사주', ['year', 'month', 'day', 'hour'].map((k) => C.gz(PP[k])).join(' '), '丙辰 丙申 辛丑 己亥');
  eq('예시 합충 문구', C.periodHC(PP, info).summary, '오늘 일진의 酉(유)가 일지 丑(축)과 반합, 년지 辰(진)과 육합을 이룹니다.');
  const PQ = { year: { s: 0, b: 3 }, month: { s: 0, b: 2 }, day: { s: 0, b: 1 }, hour: { s: 0, b: 3 } };
  eq('합과 충이 함께', C.periodHC(PQ, info).summary, '오늘 일진의 酉(유)가 일지 丑(축)과 반합을 이루고, 년지 卯(묘)와, 시지 卯(묘)와 충이 됩니다.'); }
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
// ---- 자주 나온 번호 옵션 ----
{
  let good = true; const assert = { equal: (a, b) => { if (a !== b) good = false; }, deepEqual: (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) good = false; }, ok: (v) => { if (!v) good = false; } };
  const draws = {};
  // 1151~1200회: 7은 50회 모두, 13은 30회, 21은 30회(13보다 최근까지), 나머지는 회차마다 다르게
  for (let r = 1151; r <= 1200; r++) {
    const base = [7, (r <= 1180 ? 13 : 30 + (r % 3)), (r > 1170 ? 21 : 36 + (r % 3)), 40 + (r % 2), 42 + (r % 2), 44 + (r % 2)];
    draws[r] = { n: [...new Set(base)].sort((a, b) => a - b), b: 1 };
    assert.equal(draws[r].n.length, 6, 'fixture ' + r);
  }
  const h = C.hotNumbers(draws, 1201, 50);
  assert.deepEqual(h.n, [7, 21]); // 13·21 동률(30회) → 더 최근에 나온 21
  assert.deepEqual(h.c, [50, 30]);
  assert.equal(h.from, 1151); assert.equal(h.to, 1200);
  assert.equal(C.hotNumbers(draws, 1202, 50), null); // 1201회 없음 → 계산하지 않음
  delete draws[1175];
  assert.equal(C.hotNumbers(draws, 1201, 50), null);
  // 고정 번호 2개 + 나머지 4개: 항상 6개, 중복 없음, 고정 번호 포함, 같은 입력이면 같은 결과
  const w = [1, 2, 1, 1, 1];
  for (let i = 0; i < 300; i++) {
    const [l] = C.luckyLines('hot' + i, w, 1, [7, 21]);
    assert.equal(l.length, 6); assert.equal(new Set(l).size, 6);
    assert.ok(l.includes(7) && l.includes(21)); assert.ok(l.every((x) => x >= 1 && x <= 45));
    assert.deepEqual(l, [...l].sort((a, b) => a - b));
    assert.deepEqual(l, C.luckyLines('hot' + i, w, 1, [7, 21])[0]);
    // 옵션을 켜도 사주 번호는 2개까지만 바뀐다(나머지 4개 이상은 그대로)
    const [o] = C.luckyLines('hot' + i, w, 1);
    assert.ok(o.filter((x) => l.includes(x)).length >= 4);
  }
  // 옵션을 쓰지 않으면 기존 결과와 완전히 같음
  assert.deepEqual(C.luckyLines('same', w, 5), C.luckyLines('same', w, 5, []));
  assert.equal(C.HOT_SPAN, 52);
  eq('자주 나온 번호 2개 + 사주 4개', good, true);
}

// ---- v0.4: 횡재(편재)·재물 창고·올해 운·대운 ----
{
  const b = { y: 1990, m: 5, d: 15, timeKnown: true, hh: 14, mm: 30 }, P = C.pillars(b);
  const at = { y: 2026, m: 12, d: 31 };
  const dm = C.daeun(P, b, 'm', at), df = C.daeun(P, b, 'f', at);
  eq('대운: 양년생 남자 순행, 여자 역행', [dm.fwd, df.fwd], [true, false]);
  eq('대운수 (남 7, 여 3)', [dm.num, df.num], [7, 3]);
  eq('대운 순서 (남)', dm.list.slice(0, 3).map((x) => C.gz(x.p)), ['壬午', '癸未', '甲申']);
  eq('대운 순서 (여)', df.list.slice(0, 3).map((x) => C.gz(x.p)), ['庚辰', '己卯', '戊寅']);
  eq('지금 대운 (남)', [C.gz(dm.cur.p), dm.cur.from, dm.cur.to], ['甲申', 2017, 2026]);
  eq('성별 없으면 대운 없음', C.daeun(P, b, '', at), null);
  const baby = { y: 2024, m: 3, d: 1, timeKnown: true, hh: 8, mm: 0 };
  eq('첫 대운 전에는 cur 없음', C.daeun(C.pillars(baby), baby, 'f', at).cur, null);
  const info = C.periodInfo('day', new Date(2026, 11, 31));
  const d0 = C.detail(P, info, 's'), d1 = C.detail(P, info, 's', { gender: 'm', birth: b });
  eq('성별 없으면 대운 문장 없음', [d0.daeun, d0.general.some((x) => x.includes('대운'))], [null, false]);
  eq('성별 있으면 총운·재물운·소망운에 대운 문장', [d1.general, d1.wealthLines, d1.wishLines].map((a) => a.some((x) => x.includes('대운'))), [true, true, true]);
  eq('올해 운 문장', d0.general.some((x) => x.startsWith('올해 丙午(병오)년은 일간 기준')), true);
  eq('사주에 재고가 있으면 재물운에 창고 문장', d0.flags.natVault && d0.wealthLines.some((x) => x.includes('재물 창고')), true);
  // 재고 글자: 일간 오행별
  eq('재고 글자', [0, 2, 4, 6, 8].map((s) => C.BRANCHES[C.vaultBranch({ day: { s, b: 0 } })]), ['戌', '丑', '辰', '未', '戌']);
  // 편재가 든 날은 정재가 든 날보다 재물 기운 점수가 높고, 횡재 문장이 나온다
  let pj = null, jj = null;
  for (let i = 0; i < 120 && !(pj && jj); i++) {
    const dt = new Date(2026, 0, 1 + i), inf = C.periodInfo('day', dt), p = inf.parts[0].p;
    const ts = C.tenIdx(P.day.s, p.s), tb = C.tenIdx(P.day.s, [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8][p.b]);
    if (ts === 4 && tb === 4 && !pj) pj = inf;
    if (ts === 5 && tb === 5 && !jj) jj = inf;
  }
  eq('편재만 든 날 > 정재만 든 날 (행운이 강한 날 점수)', C.wealthScore(P, pj) > C.wealthScore(P, jj), true);
  eq('편재가 든 날 횡재 문장', C.detail(P, pj, 'k').wealthLines.some((x) => x.includes('편재')), true);
  eq('횡재 표시', [C.detail(P, pj, 'k').flags.windfall, C.detail(P, jj, 'k').flags.windfall], [true, false]);
  // 번호는 성별·대운과 무관: profileSeed에 성별이 없다
  eq('번호 씨앗에 성별 없음', C.profileSeed('나', P), '나/庚午/辛巳/' + C.gz(P.day) + '/' + C.gz(P.hour));
  // 점수 범위
  let okR = true;
  for (let i = 0; i < 200; i++) {
    const bb = { y: 1950 + (i * 7) % 60, m: 1 + i % 12, d: 1 + i % 28, timeKnown: i % 3 > 0, hh: i % 24, mm: 0 }, PP = C.pillars(bb);
    for (const type of ['day', 'week', 'month']) {
      const d = C.detail(PP, C.periodInfo(type, new Date(2027, i % 12, 1 + i % 28)), 'r' + i, { gender: i % 2 ? 'm' : 'f', birth: bb });
      if (![d.total, d.wealth, d.love, d.wish].every((x) => x >= 30 && x <= 98) || !d.daeun || [...d.general, ...d.wealthLines, ...d.wishLines].some((x) => /undefined|\{/.test(x))) okR = false;
    }
  }
  eq('대운 포함 점수 30~98, 문장에 빈칸 없음', okR, true);
}

// ---- 원국의 편재·식신생재 ----
{
  let seen = { pj: 0, weak: 0, sj: 0, none: 0 }, ok = true;
  for (let i = 0; i < 400; i++) {
    const bb = { y: 1950 + (i * 7) % 60, m: 1 + i % 12, d: 1 + i % 28, timeKnown: i % 3 > 0, hh: i % 24, mm: 0 }, PP = C.pillars(bb);
    const nt = C.natalTen(PP), d = C.detail(PP, C.periodInfo('day', new Date(2027, 0, 5)), 'n' + i), w = d.wealthLines.join(' ');
    const total = nt.reduce((a, b) => a + b, 0);
    if (total !== (PP.hour ? 7 : 5)) ok = false;
    if (d.flags.natPJ !== nt[4] > 0) ok = false;
    if (w.includes('타고난 사주에 편재') !== d.flags.natPJ) ok = false;
    if (w.includes('감당할 힘') !== d.flags.natPJGood) ok = false;
    if (d.flags.natPJGood && d.strength === 'weak') ok = false;
    if (w.includes('식신생재의 구조') !== d.flags.natSJ) ok = false;
    if (d.flags.natPJGood) seen.pj++; else if (d.flags.natPJ) seen.weak++; else seen.none++;
    if (d.flags.natSJ) seen.sj++;
  }
  eq('원국 편재·식신생재 문장이 판정과 일치', ok, true);
  eq('원국 판정 네 경우가 모두 나옴', Object.values(seen).every((x) => x > 0), true);
}
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
