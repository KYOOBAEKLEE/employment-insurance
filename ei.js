// 고용보험 적용 대상 판정 (2026 현행 · 2027-01-01 새 기준) — 확인일 2026-12-14
// 법: 고용보험법 법률 제21473호(2026-03-17 공포) 제10조, 부칙 1조(제10조는 2027-01-01 시행)·2조(경과조치).
// 80만원: 고용보험법 시행령 개정안 제3조①(고용노동부공고 제2026-357호 입법예고). 2026-12-14 현재 공포 전 → '예정' 표시.
//   shortcut: 시행령 공포 전 값, plan 35(12-31 점검)에서 공포본으로 재확인하고 PENDING을 false로 바꾼다.
// 현행: 시행령 제3조 — 1개월 60시간 미만이거나 1주 15시간 미만이면 제외, 3개월 이상 계속 근로·일용근로자는 적용.
// 보수: 법 2조5호 — 근로소득에서 비과세 근로소득을 뺀 금액. 근로자 보험료: 징수법 13조② 실업급여 요율(1.8%)의 1/2.
var EI = { THRESHOLD: 800000, PENDING: true, EMP_RATE: 0.009, MIN_WAGE_2027: 10700 };

// alba-calc/calc.js와 같은 식(주휴는 주 15시간 이상, 월 시간은 365/7/12주 기준 반올림)
function holidayHours(w) { return w < 15 ? 0 : Math.min(w, 40) / 40 * 8; }
function monthHours(w) { return Math.round((w + holidayHours(w)) * 365 / 7 / 12); }

// inp: { mode:'hour'|'month', wage, monthPay, weekHours, nontax, period:'day'|'short'|'long', other, insured, age65 }
function monthlyPay(inp) {
  var gross = inp.mode === 'hour' ? monthHours(inp.weekHours) * inp.wage : inp.monthPay;
  return { gross: gross, pay: Math.max(0, gross - (inp.nontax || 0)), hours: inp.mode === 'hour' ? monthHours(inp.weekHours) : null };
}

function judge2027(inp) {
  var m = monthlyPay(inp), T = EI.THRESHOLD, r = { pay: m.pay, gross: m.gross, hours: m.hours, gap: Math.max(0, T - m.pay) };
  if (inp.period === 'day') { r.status = 'in'; r.why = '일용근로자(1개월 미만 고용)는 보수와 관계없이 적용 (법 10조②1호)'; }
  else if (m.pay >= T) { r.status = 'in'; r.why = '월 보수가 80만원 이상 (법 10조①2호, 시행령 개정안 3조①)'; }
  else if (inp.period === 'long') { r.status = 'in'; r.why = '보수는 80만원 미만이지만 같은 곳에서 3개월 이상 계속 근로 (법 10조②2호)'; }
  else if (inp.insured) { r.status = 'keep'; r.why = '2027년 1월 1일 전에 가입했다면 이 일을 그만둘 때까지 가입 유지 (부칙 2조 경과조치)'; }
  else if (inp.other > 0 && m.pay + inp.other >= T) { r.status = 'sum'; r.why = '다른 일자리와 합치면 80만원 이상 → 본인이 보수 합산을 신청하면 가입 (법 10조②3호)'; }
  else { r.status = 'out'; r.why = '월 보수 80만원 미만, 3개월 미만 근무 → 적용 제외'; }
  return r;
}

function judge2026(inp) {
  var w = inp.weekHours, r = {};
  if (inp.period === 'day') { r.status = 'in'; r.why = '일용근로자는 근로시간과 관계없이 적용 (시행령 3조②2호)'; }
  else if (w >= 15 && w * 365 / 7 / 12 >= 60) { r.status = 'in'; r.why = '주 15시간 이상(월 60시간 이상) 근로'; }
  else if (inp.period === 'long') { r.status = 'in'; r.why = '주 15시간 미만이지만 3개월 이상 계속 근로 (시행령 3조②1호)'; }
  else { r.status = 'out'; r.why = '주 15시간 미만, 3개월 미만 근무 → 적용 제외 (합산 가입 제도 없음)'; }
  return r;
}

// 근로자 몫 고용보험료(실업급여분, 10원 미만 버림 — 가정). 65세 이후 새로 고용되면 징수 안 함(징수법 13조③)
function employeePremium(pay, age65) { return age65 ? 0 : Math.floor(Math.round(pay * EI.EMP_RATE * 1e6) / 1e7) * 10; }  // 부동소수 오차 제거 후 10원 미만 버림

// 시급 wage에서 비과세 nontax를 빼고 월 보수 80만원이 되는 가장 짧은 주 소정근로시간(0.5시간 단위)
function minWeekHours(wage, nontax) {
  for (var h = 0.5; h <= 52; h += 0.5) if (monthHours(h) * wage - (nontax || 0) >= EI.THRESHOLD) return h;
  return null;
}

if (typeof module !== 'undefined') module.exports = { EI: EI, holidayHours: holidayHours, monthHours: monthHours, monthlyPay: monthlyPay, judge2027: judge2027, judge2026: judge2026, employeePremium: employeePremium, minWeekHours: minWeekHours };

// 검증: node ei.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert');
  var base = function (o) { var x = { mode: 'hour', wage: 10700, weekHours: 15, nontax: 0, period: 'short', other: 0, insured: false, age65: false }; for (var k in o) x[k] = o[k]; return x; };
  // 2027 최저임금 월 환산 2,236,300원(209시간, 고용노동부 고시)
  a.strictEqual(monthHours(40) * EI.MIN_WAGE_2027, 2236300);
  // 최저임금 주 15시간: 주휴 3시간 → 월 78시간 834,600원 ≥ 80만 → 적용 / 주 14시간: 주휴 없음 61시간 652,700원 → 제외
  var r = judge2027(base({})); a.deepStrictEqual([r.pay, r.status], [834600, 'in']);
  r = judge2027(base({ weekHours: 14 })); a.deepStrictEqual([r.pay, r.status, r.gap], [652700, 'out', 147300]);
  a.strictEqual(minWeekHours(10700, 0), 15);           // 최저임금이면 문턱은 사실상 주 15시간 그대로
  a.strictEqual(minWeekHours(14000, 0), 13.5);         // 59시간 × 14,000 = 826,000 (13시간은 56시간 784,000)
  a.strictEqual(monthHours(13) * 14000, 784000); a.strictEqual(monthHours(13.5) * 14000, 826000);
  // 시급 14,000원 주 13.5시간: 2026엔 15시간 미만이라 제외, 2027엔 적용 (개편의 실제 효과)
  a.strictEqual(judge2026(base({ wage: 14000, weekHours: 13.5 })).status, 'out');
  a.strictEqual(judge2027(base({ wage: 14000, weekHours: 13.5 })).status, 'in');
  // 비과세 식대 20만원: 월급 95만원 → 보수 75만원 → 제외
  r = judge2027(base({ mode: 'month', monthPay: 950000, nontax: 200000, weekHours: 20 })); a.deepStrictEqual([r.pay, r.status], [750000, 'out']);
  a.strictEqual(judge2026(base({ mode: 'month', monthPay: 950000, weekHours: 20 })).status, 'in');  // 현행은 시간 기준이라 적용
  a.strictEqual(judge2027(base({ mode: 'month', monthPay: 800000 })).status, 'in');  // 경계: 80만원 '이상'
  a.strictEqual(judge2027(base({ mode: 'month', monthPay: 799999 })).status, 'out');
  // 예외: 일용·3개월 이상·경과조치·합산
  a.strictEqual(judge2027(base({ weekHours: 5, period: 'day' })).status, 'in');
  a.strictEqual(judge2027(base({ weekHours: 5, period: 'long' })).status, 'in');
  a.strictEqual(judge2026(base({ weekHours: 5, period: 'long' })).status, 'in');
  a.strictEqual(judge2027(base({ weekHours: 10, insured: true })).status, 'keep');
  r = judge2027(base({ weekHours: 10, other: 400000 })); a.deepStrictEqual([r.pay, r.status], [hoursPay(10), 'sum']);  // 43h×10,700=460,100 + 40만
  a.strictEqual(judge2027(base({ weekHours: 10, other: 300000 })).status, 'out');                                   // 760,100 < 80만
  a.strictEqual(judge2026(base({ weekHours: 10, other: 400000 })).status, 'out');
  // 보험료: 834,600 × 0.9% = 7,511.4 → 7,510원, 65세 이후 새로 고용 → 0
  a.strictEqual(employeePremium(834600, false), 7510); a.strictEqual(employeePremium(834600, true), 0);
  a.strictEqual(employeePremium(800000, false), 7200);
  // 본문 숫자가 계산 결과와 같은지 (index.html이 옆에 있을 때)
  var fs = require('fs'), p = require('path').join(__dirname, 'index.html');
  if (fs.existsSync(p)) {
    var html = fs.readFileSync(p, 'utf8'), won = function (v) { return v.toLocaleString('en-US') + '원'; };
    [10700, 12000, 13000, 15000, 20000].forEach(function (w) {
      var h = minWeekHours(w, 0); a.ok(html.includes('<td>' + h + '시간</td><td>' + won(monthHours(h) * w)), '표 ' + w);
    });
    [won(834600), won(652700), won(826000), won(810000), won(460100), won(860100), won(employeePremium(800000)), won(employeePremium(1000000)), '7,510원'].forEach(function (s) { a.ok(html.includes(s), '본문 ' + s); });
    a.strictEqual(employeePremium(834600), 7510);
  }
  console.log('ok 고용보험 적용 판정 검증 통과');
}
function hoursPay(w) { return monthHours(w) * 10700; }
