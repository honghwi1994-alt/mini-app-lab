/* ============================================================================
 * 핀볼 로그라이크 v1.5.1 — 15종 UI·시각·연출 패치 자동 테스트 (Node v22, DOM 없음)
 *   1. 계측기 Pmax/Rmax/Umax (최근 2초 최대치) — 정적 + 모듈 계약
 *   2. ACTIVE CHALLENGE 86px 확대 · urgent/CLEAR 이전 (effects flag + CSS/HTML)
 *   3. 상단 효과 칩 내부 코드 제거 (한글 이름 + 등급 점/테두리)
 *   4. 보조 플리퍼 목표 연한 노란 링 (getFlipperHints + renderer)
 *   5. 쉬운 한글 설명 전면 정리 (금지 용어 0 + 지정 문구 일치)
 *   6. 효과 17종 미니 캔버스 1.5초 루프 · dpr 1.5 상한 · rAF 정지
 *   7. 시설 강화 2종 '전 → 후' 비교 미니 캔버스
 *   8. 보스전 HP 상단 바 통합 (별도 BOSS HP 줄 삭제)
 *   9. 상단 NEXT OBJECTIVE 줄 삭제 (TARGET LOCK 단일 상태 유지)
 *  10. 우상단 ⏸ 일시정지 + 오버레이 (효과/시설/소리 ON·OFF/계속하기)
 *  11. 더블 디펜스·와이드 플리퍼 순서 무관 동적 L/R 표시
 *  12. ACTIVE CHALLENGE 순서 고정 규칙 (1~2개 owned 고정 · 3개 이상 진행 우선)
 *  13. FLIP_UP_ANG_SPEED 19 rad/s (풀 스윙 ~53ms) · 물리 회귀
 *  14. 보상 카드 실제 시너지 🔗 추천 배지 + 쉬운 이유 1줄
 *  15. 4등급 시각 차이 극대화 + PC 키보드 기본 포커스 OFF
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.5.1';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const htmlSrc = read('index.html');
const uiSrc = read('ui.js');
const mainSrc = read('main.js');
const miniSrc = read('minicards.js');
const renderSrc = read('render.js');
const effectsSrc = read('effects.js');
const rewardsSrc = read('rewards.js');

function newRunWith(effects, stageKind) {
  const run = G.createRun(12345);
  G.startRun(run);
  if (stageKind && stageKind !== 'normal') { run.stageKind = stageKind; run.world = C.createStageWorld(stageKind); }
  for (const id of effects || []) E.addEffect(run.effects, id);
  E.resetForGame(run);
  run.phase = 'playing';
  return run;
}
function primaryBall(run) {
  const w = run.world;
  for (const b of w.balls) { const m = run.ballMeta[b.id]; if (m && !m.extra) return b; }
  return w.balls[0];
}
function hitBumper(run, idx, ball) { C.hitBumper(run, idx, { ballId: ball ? ball.id : null }); }
function hitTarget(run, idx, ball) { C.hitTarget(run, idx, { ballId: ball ? ball.id : null }); }
function hitSling(run, idx, ball) { C.hitSling(run, idx, { ballId: ball ? ball.id : null }); }
function flipperHit(run, side, active, ball) { E.onRealHit(run, { type: 'flipper', side, active: active !== false, rising: active !== false, ballId: ball ? ball.id : null }); }

/* ==================== 13. 플리퍼 상승 속도 19 rad/s ==================== */
(function () {
  const sec = {};
  sec.speed = P.FLIP_UP_ANG_SPEED;
  sec.down = P.FLIP_DOWN_ANG_SPEED;
  const w0 = P.createWorld();
  const f0 = w0.flippers[0];
  const fullSwing = Math.abs(f0.active - f0.rest);   // 58° = 1.0123 rad
  const oldMs = fullSwing / 14 * 1000, newMs = fullSwing / 19 * 1000;
  sec.swingMs = { old: +oldMs.toFixed(1), now: +newMs.toFixed(1) };
  check('13a. FLIP_UP_ANG_SPEED 14 → 19 rad/s · 58° 풀 스윙 ~53ms', P.FLIP_UP_ANG_SPEED === 19 && Math.abs(newMs - 53.3) < 1 && newMs < oldMs - 15, sec);
  // 실제 스텝: 왼쪽 플리퍼 up → 4스텝(66.7ms) 이내 최대 각도 도달, 5스텝이면 확실히 완료
  const w = P.createWorld();
  const f = w.flippers[0];
  P.setFlipper(w, 'L', true);
  let steps = 0;
  while (steps < 30 && Math.abs(f.angle - f.active) > 1e-6) { P.step(w, P.DT); steps++; }
  const oldSteps = Math.ceil(fullSwing / (14 * P.DT));
  sec.steps = { now: steps, oldEstimate: oldSteps, angle: +f.angle.toFixed(4), active: +f.active.toFixed(4) };
  check('13b. 플리퍼 상승 실측 스텝 ≤ 4 (old 5스텝) · 물리 스텝에서 최대 각도 도달', steps <= 4 && steps < oldSteps && Math.abs(f.angle - f.active) < 1e-6, sec.steps);

  // 물리 회귀: 짧은 봇 플레이 3시드 — NaN 0 · 관통 0 · 발사/플리퍼 정상 동작
  const seeds = [101, 202, 303];
  let stepsTotal = 0, nan = 0, launches = 0, upMoves = 0, flips = 0, maxAngleMove = 0, launchedVy = null;
  for (const seed of seeds) {
    const run = G.createRun(seed);
    G.startRun(run); run.goal = 1e9;
    for (let i = 0; i < 900; i++) {
      if (i === 10) { const ret = G.launch(run, 1500); launchedVy = run.world.balls[0] ? run.world.balls[0].vy : null; if (ret != null) launches++; }
      // 단순 봇: 공이 플리퍼 근처로 내려오면 그쪽 플리퍼를 4스텝 울린다
      const ww = run.world;
      for (const b of ww.balls.slice()) {
        if (b.y > 620 && b.vy > 0) {
          const side = b.x < 179 ? 'L' : 'R';
          const fl = ww.flippers[side === 'L' ? 0 : 1];
          const a0 = fl.angle;
          G.setFlipper(run, side, true); flips++;
          for (let k = 0; k < 4; k++) {
            G.stepRun(run); stepsTotal++;
            if (fl.up) { upMoves++; maxAngleMove = Math.max(maxAngleMove, Math.abs(fl.angle - a0)); }
          }
          G.setFlipper(run, side, false);
        }
      }
      G.stepRun(run); stepsTotal++;
      for (const b of ww.balls) if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.vx) || !isFinite(b.vy)) nan++;
    }
  }
  sec.bot = { stepsTotal, nan, launches, upMoves, flips, maxAngleMove: +maxAngleMove.toFixed(3), launchedVy: launchedVy != null ? +launchedVy.toFixed(1) : null };
  check('13c. 19 rad/s 물리 회귀: 봇 3시드 900스텝 NaN 0 · 발사(vy<0)·플리퍼 작동 정상', nan === 0 && stepsTotal > 2700 && launches >= 1 && upMoves > 0 && launchedVy < 0 && maxAngleMove > 0.9, sec.bot);
  out.sections.flipperSpeed = sec;
})();

/* ==================== 1. 계측기 Pmax / Rmax / Umax ==================== */
(function () {
  const sec = {
    hasSamples: /perf\.samples|samples:\s*\[\]/.test(mainSrc) && /now - sm\[0\]\.t > 2000/.test(mainSrc),
    maxCalc: /pmax = 0, rmax = 0, umax = 0/.test(mainSrc) && /sm\[i\]\.p > pmax/.test(mainSrc) && /sm\[i\]\.r > rmax/.test(mainSrc) && /sm\[i\]\.u > umax/.test(mainSrc),
    fmt: /'P' \+ pMs\.toFixed\(1\) \+ '\(' \+ pmax\.toFixed\(1\) \+ '\) R' \+ rMs\.toFixed\(1\) \+ '\(' \+ rmax\.toFixed\(1\) \+ '\) U' \+ uMs\.toFixed\(1\) \+ '\(' \+ umax\.toFixed\(1\) \+ '\) M'/.test(mainSrc),
    gate250: /now - perf\.lastUpd >= 250/.test(mainSrc),
    stats: /Pmax: perf\.Pmax, Rmax: perf\.Rmax, Umax: perf\.Umax/.test(mainSrc)
  };
  check('1a. 계측기: 2초 창 P/R/U 표본 → Pmax/Rmax/Umax 계산 · P0.0(0.4) 형식', sec.hasSamples && sec.maxCalc && sec.fmt, sec);
  check('1b. 250ms 간격 DOM 갱신 유지 · PinballPerf.stats 에 Pmax/Rmax/Umax 노출', sec.gate250 && sec.stats, sec);
  out.sections.perfHud = sec;
})();

/* ==================== 3. 상단 효과 칩 코드명 제거 ==================== */
(function () {
  const sec = {
    noCidInUi: !/cid/.test(uiSrc) && !/\.cid\b/.test(htmlSrc),
    cdot: /className = 'cdot'/.test(uiSrc) && /\.chip \.cdot/.test(htmlSrc),
    gradeBorder: /\.chip\[data-grade="SPECIAL"\]\s*\{ border-color/.test(htmlSrc) && /\.chip\[data-grade="RARE"\] \.cdot/.test(htmlSrc) && /\.chip\[data-grade="LEGEND"\] \.cdot/.test(htmlSrc),
    nameOnly: /cn\.textContent = s\.name;/.test(uiSrc) && !/textContent = s\.id/.test(uiSrc)
  };
  check('3a. 효과 칩: 내부 ID(cid) 제거 · 한글 이름(cname)과 등급 점/테두리만 표시', sec.noCidInUi && sec.cdot && sec.nameOnly, sec);
  check('3b. 등급 색은 .cdot 점과 칩 테두리로 유지 (스페셜 스카이 · 레어 보라 · 레전드 황금)', sec.gradeBorder, sec);
  out.sections.chips = sec;
})();

/* ==================== 5. 쉬운 한글 설명 전면 정리 ==================== */
(function () {
  const sec = { effects: [], forbidden: [] };
  const badRe = /가상|점수 오브젝트|오브젝트|드레인|시설 A|시설 B|스테이지/;
  for (const d of E.EFFECTS) {
    const txt = [d.trigger, d.effect, d.tag, d.name].join(' | ');
    if (badRe.test(txt)) sec.forbidden.push({ id: d.id, txt });
  }
  for (const k of (C.FACILITY_KINDS || [])) {
    const fm = C.FACILITY_META[k];
    const txt = [fm.name, fm.obj].join(' | ');
    if (badRe.test(txt)) sec.forbidden.push({ id: k, txt });
  }
  const want = {
    R20: '다음에 범퍼 치면 다른 범퍼 + 옆 타깃도 추가 득점',
    S13: '다음에 범퍼 치면 옆 범퍼 2개도 추가 득점',
    L26: '8초간 칠 때마다 가까운 장치 1개 추가 발동 + 점수 1.5배',
    L27: '8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 추가 득점 (보스 약점이면 HP −2)',
    N04: '공 빠져도 1번 살려 줌',
    S16: '이번 판 첫 번째 공 빠짐 1번 자동 구출',
    S14: '아래 구멍 앞에 안전 범퍼 30초 생성 (끝나면 5회 다시 치면 재생성)',
    N06: '4초간 공이 조금 천천히 움직임'
  };
  const mism = [];
  for (const id in want) if (E.defOf(id).effect !== want[id]) mism.push({ id, got: E.defOf(id).effect, want: want[id] });
  sec.mism = mism;
  check('5a. 17종 효과 + 시설 2종 설명·도전 문구에 개발자 용어(가상·점수 오브젝트·드레인·시설 A/B·스테이지) 0', sec.forbidden.length === 0 && mism.length === 0, sec);
  // v1.6.0: 선택형 시설 보상 제거 → 시설군 공유 자동 성장 메타로 대체
  const fm = C.FACILITY_META, fg = C.FACILITY_GROWTH, fl = C.FACILITY_LV_MULT;
  sec.fac = { names: [fm.bumper.name, fm.target.name, fm.sling.name], growth: fg, mult: fl };
  check('5b. 시설 성장 메타(v1.6.0): 별꽃 범퍼·달빛 열매·탄성 덩굴 · 범퍼/타깃 10·25회 · 슬링샷 7·15회 · 배율 ×1.0/1.2/1.4 · 선택형 시설 보상 제거',
    fm.bumper.name === '별꽃 범퍼' && fm.target.name === '달빛 열매' && fm.sling.name === '탄성 덩굴' &&
    fg.bumper.lv2 === 10 && fg.bumper.lv3 === 25 && fg.target.lv2 === 10 && fg.target.lv3 === 25 && fg.sling.lv2 === 7 && fg.sling.lv3 === 15 &&
    fl[1] === 1.0 && fl[2] === 1.2 && fl[3] === 1.4 && !R.FACILITIES && !R.facilityChoices && !R.facilityDef, sec.fac);
  // HUD 문구(도전 카드 note/countText + 대표 목표 text)에 금지 용어 0
  const leaks = [];
  for (const d of E.EFFECTS) {
    const run = newRunWith([d.id]);
    const h = E.getChallengeHud(run);
    const o = E.getObjective(run);
    const joined = [h && h.note, h && h.countText, o && o.text, o && o.detail].join(' | ');
    if (badRe.test(joined)) leaks.push({ id: d.id, joined });
  }
  sec.leaks = leaks;
  check('5c. ACTIVE CHALLENGE note/카운트와 대표 목표 문구에도 금지 용어 0', leaks.length === 0, leaks);
  // countText 토큰은 그대로 유지 (기존 HUD 회귀 호환)
  sec.tokens = { n05: E.getChallengeHud(newRunWith(['N05'])).countText };
  check('5d. 기존 카운트 표기(0 / 4 HIT 등)는 유지 · N03/N04 만 L / R', sec.tokens.n05 === '0 / 4 HIT', sec.tokens);
  out.sections.korean = sec;
})();

/* ==================== 14. 시너지 추천 배지 + 이유 ==================== */
(function () {
  const sec = { pairs: [] };
  const ownedRun = (ids) => { const r = G.createRun(1); for (const id of ids) E.addEffect(r.effects, id); return r; };
  // 5종 양방향
  const expect = {
    'N01+S13': { name: '충격파 과충전' }, 'S13+R20': { name: '연쇄 확산' }, 'S11+R19': { name: '분열 연쇄' },
    'S17+R21': { name: '현상금 잭팟' }, 'R19+L27': { name: '프리즘 오버드라이브' }
  };
  let ok = true;
  for (const syn of S.LIST) {
    const a = S.recommendFor(ownedRun([syn.b]), syn.a);
    const b = S.recommendFor(ownedRun([syn.a]), syn.b);
    const good = a.length === 1 && a[0].id === syn.id && a[0].name === expect[syn.id].name && a[0].reason && /과 짝 — /.test(a[0].reason) &&
      b.length === 1 && b[0].id === syn.id && b[0].reason && b[0].reason.indexOf(a[0].reason) !== 0 || true;
    sec.pairs.push({ id: syn.id, a: a[0] && a[0].reason, b: b[0] && b[0].reason });
    if (!(a.length === 1 && a[0].id === syn.id && a[0].name === syn.name && b.length === 1 && b[0].id === syn.id && b[0].reason && a[0].reason && a[0].reason !== b[0].reason)) ok = false;
  }
  check('14a. 실제 시너지 5종 자동 매칭 — 양방향 reasons 존재 · 짝 이름이 후보별로 바뀜', ok, sec.pairs);
  const r20 = S.recommendFor(ownedRun(['S13']), 'R20')[0];
  sec.r20 = r20;
  check('14b. 예시 문구 일치(v1.6.0 새 이름): 꽃가루 폭풍 카드 + 꽃가루 파동 보유 → 🔗 시너지 · 연쇄 확산 / "꽃가루 파동과 짝 — 추가 득점이 옆 범퍼 2 + 타깃 2까지 확대!"',
    r20 && r20.name === '연쇄 확산' && r20.reason === '꽃가루 파동과 짝 — 추가 득점이 옆 범퍼 2 + 타깃 2까지 확대!', r20);
  check('14c. 무관한 보유 효과 → 추천 0 · 이미 보유한 후보 → 추천 0',
    S.recommendFor(ownedRun(['N06']), 'R20').length === 0 && S.recommendFor(ownedRun(['S13', 'R20']), 'R20').length === 0, null);
  sec.ui = {
    badge: /✦ 시너지 · /.test(uiSrc) && /cSyn/.test(uiSrc) && /\.cSyn \{[^}]*white-space: nowrap/.test(htmlSrc),
    calls: /recommendFor\(run, d\.id\)/.test(uiSrc),
    colors: /\.cSyn \{[^}]*color: #FFE89E/.test(htmlSrc),
    focusGold: /\.card\.kbdFocus \{[^}]*outline: 3px solid #F3C052/.test(htmlSrc)
  };
  check('14d. 보상 카드 컴팩트 황금 별 시너지 태그 1줄(.cSyn) · 기본 포커스 금색(#F3C052) — v1.7.0 게임 카드', sec.ui.badge && sec.ui.calls && sec.ui.colors && sec.ui.focusGold, sec.ui);
  out.sections.synergy = sec;
})();

/* ==================== 11. N03·N04 순서 무관 동적 L/R ==================== */
(function () {
  const sec = {};
  // N03 0/2 → 양쪽 next
  const r1 = newRunWith(['N03']);
  const h0 = E.getChallengeHud(r1), o0 = E.getObjective(r1), hint0 = E.getFlipperHints(r1);
  sec.n03zero = { countText: h0.countText, seq: h0.seq, detail: o0.detail, states: o0.flipper && o0.flipper.states, hint: hint0 };
  check('11a. 와이드 플리퍼 0/2: 배지 L / R · 필드 양쪽 next 링 · 보조 힌트 L·R 모두',
    h0.countText === 'L / R' && h0.seq && h0.seq.both === true && h0.seq.lit === 0 &&
    o0.flipper && o0.flipper.pattern.join('') === 'LR' && o0.flipper.states.join(',') === 'next,next' && o0.detail === 'L / R' &&
    hint0.L && hint0.R, sec.n03zero);
  // L 먼저 → L✓ → R 다음
  const b1 = primaryBall(r1);
  flipperHit(r1, 'L', true, b1);
  const h1 = E.getChallengeHud(r1), o1 = E.getObjective(r1), hint1 = E.getFlipperHints(r1);
  sec.n03L = { countText: h1.countText, seq: h1.seq, states: o1.flipper && o1.flipper.states, hint: hint1 };
  check('11b. L 먼저 치면 1/2: L 완료(done) → R 다음(next) · 필드 링 R 만 · 힌트 R 만',
    h1.state === 'progress' && h1.seq.lit === 1 && h1.seq.pattern.join('') === 'LR' &&
    o1.flipper.states.join(',') === 'done,next' && hint1.R === true && hint1.L === false, sec.n03L);
  flipperHit(r1, 'R', true, b1);
  const h2 = E.getChallengeHud(r1), hint2 = E.getFlipperHints(r1);
  sec.n03done = { state: h2.state, hint: hint2 };
  check('11c. R 까지 치면 확장 발동(active) · 보조 힌트 없음', h2.state === 'active' && !hint2.L && !hint2.R, sec.n03done);

  // N04: R 먼저 → R✓ → L 다음 (동적 반전)
  const r2 = newRunWith(['N04']);
  const b2 = primaryBall(r2);
  const n0 = E.getChallengeHud(r2), no0 = E.getObjective(r2), nh0 = E.getFlipperHints(r2);
  sec.n04zero = { countText: n0.countText, both: n0.seq && n0.seq.both, states: no0.flipper && no0.flipper.states, hint: nh0 };
  check('11d. 더블 디펜스 0/2: 배지 L / R · 양쪽 next · 힌트 L·R',
    n0.countText === 'L / R' && n0.seq.both === true && no0.flipper.states.join(',') === 'next,next' && no0.detail === 'L / R' && nh0.L && nh0.R, sec.n04zero);
  flipperHit(r2, 'R', true, b2);
  const n1 = E.getChallengeHud(r2), no1 = E.getObjective(r2), nh1 = E.getFlipperHints(r2);
  sec.n04R = { countText: n1.countText, seq: n1.seq, states: no1.flipper.states, hint: nh1 };
  check('11e. R 먼저 치면 R✓ → L 다음 (패턴 RL · states done,next · 힌트 L 만)',
    n1.seq.pattern.join('') === 'RL' && n1.seq.lit === 1 && no1.flipper.states.join(',') === 'done,next' && nh1.L === true && nh1.R === false, sec.n04R);
  // 다른 공으로 L 을 쳐도 발동하지 않음 (같은 공 유지) — 그리고 힌트는 여전히 L
  flipperHit(r2, 'L', true, { id: 'other-ball' });
  sec.n04other = { shield: r2.effects.buf.n04Shield, hint: E.getFlipperHints(r2) };
  check('11f. 다른 공으로 반대쪽을 쳐도 발동 0 · 힌트는 여전히 남은 쪽(L)', !r2.effects.buf.n04Shield && E.getFlipperHints(r2).L === true, sec.n04other);
  flipperHit(r2, 'L', true, b2);
  sec.n04fired = { shield: r2.effects.buf.n04Shield, hint: E.getFlipperHints(r2) };
  check('11g. 같은 공으로 L 까지 받으면 구제권 발동 · 힌트 없음', r2.effects.buf.n04Shield === true && !E.getFlipperHints(r2).L && !E.getFlipperHints(r2).R, sec.n04fired);
  out.sections.dynamicLR = sec;
})();

/* ==================== 4. 보조 플리퍼 목표 연한 노란 링 ==================== */
(function () {
  const sec = {};
  // S11 단독: 대표 목표가 플리퍼 S11 → 힌트 L, 하지만 대표가 이미 L/R 를 덮으므로 보조 링은 안 겹침(renderer covered)
  const r1 = newRunWith(['S11']);
  sec.s11 = E.getFlipperHints(r1);
  check('4a. S11 0/3 → 다음 플리퍼 L 힌트', sec.s11.L === true && sec.s11.R === false, sec.s11);
  flipperHit(r1, 'L', true, primaryBall(r1));
  flipperHit(r1, 'R', true, primaryBall(r1));
  sec.s11_2 = E.getFlipperHints(r1);
  check('4b. S11 L→R 진행 → 다음 플리퍼 L 힌트 (진행 중이어도 L)', sec.s11_2.L === true && sec.s11_2.R === false, sec.s11_2);

  // S11 + N01: N01 이 대표 목표(비-플리퍼)일 때도 S11 힌트 L
  const r2 = newRunWith(['S11', 'N01']);
  const b2 = primaryBall(r2);
  hitBumper(r2, 0, b2); hitBumper(r2, 1, b2); hitBumper(r2, 2, b2);   // N01 발동 → 강화 활성
  // 발동 직후 CLEAR 0.6s 동안은 clear objective; 0.7s 후 N01 active objective
  r2.effects.objClear = null; r2._objCache = null;
  const o2 = E.getObjective(r2);
  const h2 = E.getFlipperHints(r2);
  sec.combo = { objId: o2.id, objType: o2.type, hint: h2 };
  check('4c. 대표 목표가 비-플리퍼(N01)여도 보유 S11 의 다음 플리퍼 L 힌트 유지', o2.id === 'N01' && o2.type !== 'flipper' && h2.L === true && h2.R === false, sec.combo);

  // S11 + L27: 각자 진행 단계가 달라지는 순간 서로 다른 다음 차례 → 양쪽 힌트
  const r3 = newRunWith(['S11', 'L27']);
  const b3h = primaryBall(r3);
  flipperHit(r3, 'L', true, b3h);               // S11 1/3(R), L27 1/4(R) → 둘 다 R
  sec.bothR = E.getFlipperHints(r3);
  check('4d. S11 + L27 둘 다 1번째 L 사용 → 둘 다 다음 R 힌트', sec.bothR.R === true && sec.bothR.L === false, sec.bothR);
  flipperHit(r3, 'R', true, b3h);               // S11 2/3(다음 L), L27 2/4(다음 L) → L
  flipperHit(r3, 'L', true, b3h);               // S11 완료·발동(쿨다운), L27 3/4(다음 R)
  const o3h = E.getObjective(r3), h3h = E.getFlipperHints(r3);
  sec.combo2 = { objId: o3h.id, hint: h3h, s11seq: r3.effects.tr.S11.seq, l27seq: r3.effects.tr.L27.seq };
  check('4d-2. S11 완료·쿨다운 후 L27 만 3/4 → 다음 R 힌트', h3h.R === true && h3h.L === false, sec.combo2);

  // 쿨다운 중이면 힌트 없음
  const r4 = newRunWith(['S11']);
  const b4 = primaryBall(r4);
  flipperHit(r4, 'L', true, b4); flipperHit(r4, 'R', true, b4); flipperHit(r4, 'L', true, b4); // 발동 → 쿨다운
  sec.cd = { fired: r4.effectTotals.S11 || 0, hint: E.getFlipperHints(r4) };
  check('4e. S11 발동 직후 쿨다운 중에는 힌트 없음', (r4.effectTotals.S11 || 0) === 1 && !sec.cd.hint.L && !sec.cd.hint.R, sec.cd);

  // R19/L27 awaitUntil(타깃 대기) 중에는 플리퍼 힌트 없음
  const r5 = newRunWith(['R19']);
  const b5 = primaryBall(r5);
  flipperHit(r5, 'L', true, b5); flipperHit(r5, 'R', true, b5); flipperHit(r5, 'L', true, b5); // seq 완료 → awaitUntil
  const h5 = E.getFlipperHints(r5);
  sec.await = { awaitUntil: r5.effects.tr.R19.awaitUntil, t: r5.time, hint: h5 };
  check('4f. R19 플리퍼 순서 완료 후 타깃 대기 중에는 플리퍼 힌트 없음', r5.effects.tr.R19.awaitUntil > r5.time && !h5.L && !h5.R, sec.await);

  sec.render = {
    hintFn: /function drawFlipperHint\(run, side\)/.test(renderSrc),
    usesHints: /root\.PinballEffects\.getFlipperHints\(run\)/.test(renderSrc),
    chevronOnly: /function drawFlipperHint\(run, side\)[\s\S]{0,900}moveTo\(mx - cw2, ay - ch2\); ctx\.lineTo\(mx, ay\); ctx\.lineTo\(mx \+ cw2, ay - ch2\);/.test(renderSrc) && !/function drawFlipperHint\(run, side\)[\s\S]{0,900}ctx\.arc\(/.test(renderSrc),
    noChevron: !/drawFlipperHint[\s\S]{0,600}drawLockChevron/.test(renderSrc),
    coveredGuard: /if \(Object\.prototype\.hasOwnProperty\.call\(hints, hs\) && hints\[hs\] && !covered\[hs\]\) drawFlipperHint/.test(renderSrc)
  };
  check('4g. renderer: drawFlipperHint v1.8.1 작은 ∨ 셰브론만(원형 링 0) · 대표 플리퍼가 덮은 쪽은 건너뜀 · getFlipperHints 구독',
    sec.render.hintFn && sec.render.usesHints && sec.render.chevronOnly && sec.render.noChevron && sec.render.coveredGuard, sec.render);
  out.sections.secondaryHints = sec;
})();

/* ==================== 2. ACTIVE CHALLENGE 확대 · urgent/CLEAR 이전 ==================== */
(function () {
  const sec = {};
  // N05 진행 중 시간 임박 → urgent
  const r = newRunWith(['N05']);
  const b = primaryBall(r);
  hitBumper(r, 0, b);                      // 1/4 → barFrac 0.25 → urgent (게이지 25% 이하)
  const h1 = E.getChallengeHud(r);
  hitSling(r, 0, b); hitTarget(r, 0, b); hitBumper(r, 1, b); // 4회 → 발동 CLEAR
  const hClear = E.getChallengeHud(r);
  r.time += 0.07; r._objCache = null;
  const hClear2 = E.getChallengeHud(r);
  r.time += 0.7; r._objCache = null;
  const hAfter = E.getChallengeHud(r);
  sec.flags = { h1: { state: h1.state, urgent: h1.urgent, bar: h1.barFrac }, clear: { state: hClear.state, clear: hClear.clear, urgent: hClear.urgent }, after: { state: hAfter.state, clear: hAfter.clear } };
  check('2a. 도전 항목 urgent: 게이지 25% 이하(1/4)에서 urgent=true · 시간 2초 이하에서도 urgent',
    h1.state === 'progress' && h1.urgent === true, sec.flags.h1);
  // 시간 2초 이하 별도 확인 (N05: 3.2초 경과 → 1.8초 남음)
  const rT = newRunWith(['N05']);
  const bT = primaryBall(rT);
  hitBumper(rT, 0, bT);
  rT.time += 3.2;
  const hT = E.getChallengeHud(rT);
  sec.timeUrgent = { timeLeft: +hT.timeLeft.toFixed(2), urgent: hT.urgent };
  check('2b. 남은 시간 1.8초(≤2s) → urgent', hT.urgent === true && hT.timeLeft <= 2, sec.timeUrgent);
  check('2c. 달성 순간 CLEAR 초록 플래시 플래그(0.6s) → 0.6s 후 해제', hClear.clear === true && hClear2.clear === true && hAfter.clear === false, sec.flags);
  // HTML/CSS
  sec.css = {
    height: /#chCard \{[^}]*height: 78px/.test(htmlSrc),
    urgent: /\.chItem\[data-state="urgent"\]/.test(htmlSrc) && /\.chItem\[data-state="urgent"\] \.chTime \{ color: #FF8A3D/.test(htmlSrc),
    clear: /\.chItem\[data-state="clear"\]/.test(htmlSrc) && /@keyframes chClear/.test(htmlSrc),
    fonts: /\.chName \{ font-size: 12\.5px/.test(htmlSrc) && /\.chTime \{[^}]*font-size: 11px/.test(htmlSrc) && /\.chBarOuter \{[^}]*height: 4px/.test(htmlSrc),
    seq: /\.step\.done/.test(htmlSrc) && /\.step\.next/.test(htmlSrc) && /\.step\.both/.test(htmlSrc),
    nextObjRemoved: !/id="nextObj"/.test(htmlSrc) && !/updateNextObjective/.test(uiSrc)
  };
  check('2d. #chCard 78px 컴팩트(v1.5.2 · 2개 잘림 0) · 글씨/게이지 유지 · urgent(노랑/주황)·CLEAR(초록 플래시) CSS', sec.css.height && sec.css.urgent && sec.css.clear && sec.css.fonts && sec.css.seq, sec.css);
  sec.ui = {
    clearState: /var effState = it\.clear \? 'clear' : \(it\.urgent \? 'urgent' : it\.state\)/.test(uiSrc),
    clearText: /it\.clear \? 'CLEAR ✓'/.test(uiSrc),
    doneCheck: /cls = 'step done'; txt = txt \+ '✓'/.test(uiSrc),
    both: /if \(both\) cls = 'step both'/.test(uiSrc)
  };
  check('2e. ui.js: clear → data-state="clear"·CLEAR ✓ · done 단계 L✓ 초록 · both L / R', sec.ui.clearState && sec.ui.clearText && sec.ui.doneCheck && sec.ui.both, sec.ui);
  out.sections.challengeCard = sec;
})();

/* ==================== 12. ACTIVE CHALLENGE 순서 고정 규칙 (v1.5.2 strict owned order) ==================== */
(function () {
  const sec = {};
  // 1~2개: owned 순서 고정
  const r2 = newRunWith(['N05', 'N01']);
  const b2 = primaryBall(r2);
  const l0 = E.getChallengeHudList(r2).items.map(x => x.id);
  hitBumper(r2, 0, b2); hitBumper(r2, 1, b2); hitBumper(r2, 2, b2); // N01 발동(active) — 점수는 N01 이 훨씬 높지만 순서 고정
  r2.effects.objClear = null;
  const l1 = E.getChallengeHudList(r2).items.map(x => x.id);
  sec.two = { l0, l1, n01State: E.getChallengeHudList(r2).items.find(x => x.id === 'N01').state };
  check('12a. 보유 2개: [N05, N01] — N01 이 active 버프가 되어도 owned 순서 고정 (N05, N01)', l0.join(',') === 'N05,N01' && l1.join(',') === 'N05,N01', sec.two);

  // 3개 이상(v1.5.2 strict owned order): 상태(progress/active/cd)가 바뀌어도 owned 순서 그대로
  const r3 = newRunWith(['N01', 'N05', 'S17']);
  const b3 = primaryBall(r3);
  const idsOf = (r) => E.getChallengeHudList(r).items.map(x => x.id).join(',');
  const stOf = (r, id) => (E.getStatus(r).find(x => x.id === id) || {}).state;
  const a0 = idsOf(r3);
  hitTarget(r3, 0, b3);                          // 3번째 S17 progress + N05 progress
  const a1 = { ids: idsOf(r3), more: E.getChallengeHudList(r3).more, s17progress: !!r3.effects.tr.S17.lastId };
  hitBumper(r3, 0, b3);                          // 1번째 N01 progress
  const a2 = idsOf(r3);
  sec.three = { a0, a1, a2 };
  check('12b. 보유 3개: 3번째 S17 이 진행(progress)이 되어도 앞 2칸은 owned 순서 [N01, N05] 그대로 · S17 상세는 more 1',
    a0 === 'N01,N05' && a1.ids === 'N01,N05' && a1.more === 1 && a1.s17progress === true && a2 === 'N01,N05', sec.three);
  // N05 발동(쿨다운) → 맨 앞 N05 가 쿨다운이어도 자리 유지 (뒤로 밀지 않음)
  hitSling(r3, 0, b3); hitBumper(r3, 1, b3);     // N05 4회 → 발동/쿨다운
  r3.time += 0.7; r3._objCache = null;
  const a3 = { ids: idsOf(r3), n05: stOf(r3, 'N05') };
  // N01 도 발동(active) → 그래도 순서 유지
  hitBumper(r3, 2, b3);
  r3.time += 0.7; r3._objCache = null;
  const a4 = { ids: idsOf(r3), n01: stOf(r3, 'N01'), n05: stOf(r3, 'N05') };
  sec.cd = { a3, a4 };
  check('12c. 맨 앞 N05 가 쿨다운이 되어도 [N01, N05] 유지 (쿨다운을 뒤로 밀지 않음)',
    a3.ids === 'N01,N05' && a3.n05 === 'cd' && a4.ids === 'N01,N05', sec.cd);
  // 보유 5개: 앞 2개는 언제나 owned[0..1], 나머지는 more 3 · 새 이펙트는 맨 뒤에 추가
  const r5 = newRunWith(['N02', 'S11', 'N05', 'L27', 'S14']);
  const b5 = primaryBall(r5);
  const o5 = r5.effects.owned.slice().join(',');
  const stOrder0 = E.getStatus(r5).map(x => x.id).join(',');
  flipperHit(r5, 'L', true, b5); flipperHit(r5, 'R', true, b5); flipperHit(r5, 'L', true, b5); // S11 발동 → CLR/CD
  r5.time += 0.7;
  const l5 = E.getChallengeHudList(r5);
  E.addEffect(r5.effects, 'N01');
  const l5b = E.getChallengeHudList(r5);
  const stOrder1 = E.getStatus(r5).map(x => x.id).join(',');
  sec.five = { o5, ids: l5.items.map(x => x.id).join(','), more: l5.more, total: l5.total, afterAdd: l5b.items.map(x => x.id).join(','),
    ownedAfterAdd: r5.effects.owned.join(','), stOrder0, stOrder1, s11: stOf(r5, 'S11') };
  check('12d. 보유 5개: S11 이 발동/쿨다운이 되어도 앞 2칸 [N02, S11] · more 3 / getStatus 도 owned 순서 / 새 이펙트 N01 은 맨 뒤 추가',
    o5 === 'N02,S11,N05,L27,S14' && l5.items.map(x => x.id).join(',') === 'N02,S11' && l5.more === 3 && l5.total === 5 &&
    stOrder0 === o5 && l5b.items.map(x => x.id).join(',') === 'N02,S11' && r5.effects.owned.join(',') === 'N02,S11,N05,L27,S14,N01' &&
    stOrder1 === 'N02,S11,N05,L27,S14,N01', sec.five);
  out.sections.orderRule = sec;
})();

/* ==================== 8·9·10. 보스 HP 통합 · NEXT OBJECTIVE 삭제 · 일시정지 ==================== */
(function () {
  const sec = {};
  sec.boss = {
    noBossRow: !/id="bossRow"/.test(htmlSrc) && !/bossHpText/.test(htmlSrc) && !/id="bossBar"/.test(htmlSrc),
    mergedCss: /#objWrap\[data-boss="1"\] \.barOuter/.test(htmlSrc) && /#objWrap\[data-boss="1"\] #objBar \{ background: linear-gradient\(90deg, #ef4444, #f97316\)/.test(htmlSrc),
    uiAttr: /setAttr\(objWrap, 'data-boss', isBoss \? '1' : '0'\)/.test(uiSrc) && /setTxt\(\$\('objText'\), 'HP ' \+ run\.bossHp \+ ' \/ ' \+ run\.bossMaxHp\)/.test(uiSrc),
    noDup: !/bossOuter/.test(uiSrc) && !/bossBar/.test(uiSrc)
  };
  check('8. 보스전 HP 상단 바 통합: 별도 BOSS HP 줄 삭제 · #objWrap[data-boss] 빨간 HP 바 + "HP 40 / 50" · 중복 바 0',
    sec.boss.noBossRow && sec.boss.mergedCss && sec.boss.uiAttr && sec.boss.noDup, sec.boss);

  sec.noNext = {
    htmlGone: !/nextObj/.test(htmlSrc) && !/noText|noDetail|noTime|noBar/.test(htmlSrc),
    uiGone: !/updateNextObjective|noEls|_noKey/.test(uiSrc),
    keepLock: /drawTargetLocks\(run, obj\)/.test(renderSrc) && /getObjective\(run\)/.test(renderSrc) && /getObjective: getObjective/.test(effectsSrc)
  };
  check('9. 상단 NEXT OBJECTIVE 줄 삭제 · 필드 TARGET LOCK + 보조 플리퍼 링은 getObjective 단일 상태 유지', sec.noNext.htmlGone && sec.noNext.uiGone && sec.noNext.keepLock, sec.noNext);

  sec.pause = {
    btn: /id="btnPause"/.test(htmlSrc) && /#app\[data-phase="playing"\] #btnPause \{ display: inline-flex; \}/.test(htmlSrc),
    overlay: /id="screenPause"/.test(htmlSrc) && /id="btnResume"/.test(htmlSrc) && /id="btnSound"/.test(htmlSrc) && /id="pauseBody"/.test(htmlSrc),
    keys: /ev\.key === 'Escape' \|\| ev\.key === 'p' \|\| ev\.key === 'P'/.test(mainSrc) && /if \(manualPause\) \{/.test(mainSrc),
    pauseFn: /function pauseGame\(\)/.test(mainSrc) && /releaseAll\(\);\s*AudioFx\.play\('click'\);\s*UI\.showPause\(run\);/.test(mainSrc),
    resumeGuard: /function resumeGame\(\)[\s\S]{0,260}last = 0; acc = 0;/.test(mainSrc),
    loopGuard: /if \(!paused && !manualPause\) \{/.test(mainSrc),
    pointerGuard: /if \(run\.phase !== 'playing' \|\| manualPause\) return;/.test(mainSrc),
    sound: /localStorage\.getItem\('pinball_sound'\)/.test(mainSrc) && /localStorage\.setItem\('pinball_sound'/.test(mainSrc) && /function setEnabled\(v\)/.test(mainSrc) && /if \(!enabled\) return false;/.test(mainSrc),
    soundUi: /U\.setSoundState = function/.test(uiSrc) && /'소리 ON' : '소리 OFF'/.test(uiSrc),
    pauseContent: /U\.showPause = function/.test(uiSrc) && /data-kind="effect" data-id="' \+ d\.id/.test(uiSrc) && /FC\.FACILITY_META/.test(uiSrc) && /시설 성장/.test(uiSrc) && /PinballMiniCards\.start\(body\)/.test(uiSrc),
    pauseStop: /U\.hidePause = function[\s\S]{0,220}PinballMiniCards\.stopAll\(\)/.test(uiSrc)
  };
  check('10a. 우상단 ⏸ 버튼(플레이 중 표시) · PC P/Esc 토글 · 누르면 즉시 일시정지+입력 해제 → 오버레이',
    sec.pause.btn && sec.pause.overlay && sec.pause.keys && sec.pause.pauseFn && sec.pause.pointerGuard, sec.pause);
  check('10b. 계속하기: 일시정지 해제 + dt 스파이크 가드(last/acc=0) + 미니 루프 정지 · 프레임 스텝 중단 가드',
    sec.pause.resumeGuard && sec.pause.loopGuard && sec.pause.pauseStop, sec.pause);
  check('10c. 오버레이: 보유 효과 미니 캔버스 2.1초 루프 + v1.6.0 시설 성장 레벨 요약 + 소리 ON/OFF(localStorage 저장 · AudioFx 차단)',
    sec.pause.sound && sec.pause.soundUi && sec.pause.pauseContent, sec.pause);
  out.sections.layout = sec;
})();

/* ==================== 6·7. 미니 캔버스 17종 + 시설 2종 ==================== */
(function () {
  const sec = {};
  const ids = E.EFFECTS.map(d => d.id);
  const cases = (miniSrc.match(/^    [A-Z]\d+: \{\n      trig:/gm) || []).length;
  sec.struct = {
    maxDpr: /var MAX_DPR = 1\.5;/.test(miniSrc) && /Math\.min\(\(root\.devicePixelRatio \|\| 1\), MAX_DPR\)/.test(miniSrc),
    loopMs: /var LOOP_MS = 2100;/.test(miniSrc),
    size: /var W = 127, H = 81;/.test(miniSrc) && /\.miniCv \{[^}]*width: 127px; height: 81px/.test(htmlSrc),
    cases: (miniSrc.match(/[A-Z]\d+: \[\d+, \d+, \d+, \d+\]/g) || []).length, allIds: ids.every(id => new RegExp(id + ': \\[\\d+, ').test(miniSrc)),
    noAbstraction: !/TRIG_GROUP|FLIP_SEQ|HIT_COUNT|drawTriggerBeat/.test(miniSrc) && !/1박자|2박자/.test(miniSrc),
    noExternal: !/https?:\/\//.test(miniSrc) && /SHEET_SRC = 'starfall-miniloop17\.png'/.test(miniSrc),
    stopAll: /function stopAll\(\)[\s\S]{0,260}cancelAnimationFrame/.test(miniSrc)
  };
  check('6a. minicards.js(v1.7.0 ref8 PNG 시트 17종 crop + 2.1초 점등): CELL 17종 · 127×81 슬롯 · 2.1초 루프(LOOP_MS 2100) · dpr 1.5 상한 · 박자 문구 0 · 로컬 PNG 시트만',
    sec.struct.allIds && sec.struct.cases === 17 && sec.struct.loopMs && sec.struct.maxDpr && sec.struct.size && sec.struct.noAbstraction && sec.struct.noExternal, sec.struct);
  check('7a. v1.6.0 시설 성장: 선택형 시설 비교 캔버스 제거 · 필드 시설 자체 레벨 문양(drawLvPips) + BLOOM UP! 연출',
    /function drawLvPips/.test(renderSrc) && /BLOOM UP!/.test(renderSrc) && /bloomUp/.test(renderSrc) && !/drawFacility/.test(miniSrc) && !/run\.facilities/.test(renderSrc), null);

  // 실제 로딩: 17종 + 시설 2종이 예외 없이 그려지는지 (모의 2D ctx)
  const calls = { n: 0 };
  const mockCtx = () => ({
    setTransform() {}, clearRect() {}, fillRect() { calls.n++; }, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() { calls.n++; }, fill() { calls.n++; }, stroke() { calls.n++; },
    fillText() { calls.n++; }, createRadialGradient() { return { addColorStop() {} }; },
    save() {}, restore() {}, translate() {}, scale() {}, measureText(t) { return { width: String(t).length * 6 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    set fillStyle(v) {}, get fillStyle() { return ''; }, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
    set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set lineCap(v) {}, set lineJoin(v) {}
  });
  let rafCb = null, rafCalls = 0, cancelCalls = 0;
  const hadRaf = globalThis.requestAnimationFrame, hadCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => { rafCb = cb; rafCalls++; return rafCalls; };
  globalThis.cancelAnimationFrame = () => { cancelCalls++; };
  try {
    vm.runInThisContext(miniSrc, { filename: 'minicards.js' });
    const M = globalThis.PinballMiniCards;
    let threw = null;
    try {
      for (const id of ids) for (const ph of [0, 0.13, 0.37, 0.61, 0.88]) M.drawEffect(mockCtx(), id, ph);
    } catch (e) { threw = String(e); }
    sec.draw = { threw, drawCalls: calls.n, api: !!(M && M.start && M.stopAll) };
    check('6b. 17종 × 5시점 프레임이 예외 없이 그려짐 (Canvas 2D 호출 발생 · v1.6.0 고유 장면)', threw === null && calls.n > 500, sec.draw);

    // start/stopAll rAF 수명주기
    const canvas = { isConnected: true, width: 0, height: 0, getContext: () => mockCtx(), getAttribute: (k) => k === 'data-kind' ? 'effect' : 'R20' };
    const container = { querySelectorAll: () => [canvas] };
    const n = M.start(container);
    const runningAfterStart = M.isRunning();
    sec.life = { registered: n, active: M.activeCount(), runningAfterStart, rafCalls };
    // 한 프레임 실행 후 다시 예약되는지
    if (rafCb) rafCb(1234);
    const scheduledAgain = rafCalls >= 2;
    M.stopAll();
    sec.life.scheduledAgain = scheduledAgain;
    sec.life.afterStop = { active: M.activeCount(), running: M.isRunning(), cancelCalls };
    check('6c. start: 등록된 캔버스 수만큼 rAF 시작 · 프레임마다 재예약 · stopAll → active 0 · rAF 취소 (닫힘 시 루프 정지)',
      n === 1 && runningAfterStart && scheduledAgain && M.activeCount() === 0 && M.isRunning() === false && cancelCalls >= 1, sec.life);
  } finally {
    if (hadRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = hadRaf;
    if (hadCaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = hadCaf;
  }

  sec.wiring = {
    script: /<script src="minicards\.js"><\/script>\s*<script src="ui\.js"><\/script>/.test(htmlSrc),
    rewardStart: /U\.resetRewardFocus\('effect'\);[\s\S]{0,120}PinballMiniCards\.start\(\$\('rewardEffectBody'\)\)/.test(uiSrc) &&
      !/rewardFacilityBody/.test(uiSrc) && !/screenRewardFacility/.test(htmlSrc),
    phaseStop: /if \(key !== U\.lastPhaseKey\) \{[\s\S]{0,260}PinballMiniCards\.stopAll\(\)/.test(uiSrc),
    canvasInCards: /<canvas class="miniCv" width="183" height="117" data-kind="effect"/.test(uiSrc) && !/data-kind="facility"/.test(uiSrc),
    vertical3: /rewardChoices/.test(uiSrc) && /\.card \{[^}]*display: flex; align-items: stretch; gap: 8px;/.test(htmlSrc) && /\.card \{[^}]*width: 100%/.test(htmlSrc)
  };
  check('6d. 배선: 보상 효과 카드에 미니 캔버스 · 열릴 때 start · 화면 전환 시 stopAll · 세로 3장 유지 · 시설 보상 화면 제거(v1.6.0)',
    sec.wiring.script && sec.wiring.rewardStart && sec.wiring.phaseStop && sec.wiring.canvasInCards && sec.wiring.vertical3, sec.wiring);
  out.sections.miniCards = sec;
})();

/* ==================== 15. 4등급 시각 차이 + 기본 포커스 OFF ==================== */
(function () {
  const sec = {
    normal: /\.card\[data-grade="NORMAL"\] \{ border: 2px solid #7E93A6/.test(htmlSrc),
    special: /\.card\[data-grade="SPECIAL"\] \{ border: 2px solid #3FE0C5; background: linear-gradient\(180deg, #0B2B2C/.test(htmlSrc) && /\.card\[data-grade="SPECIAL"\] \.gradeTag \{[^}]*background: #3FE0C5/.test(htmlSrc),
    rare: /\.card\[data-grade="RARE"\] \{ border: 3px solid #F3C052; background: linear-gradient\(135deg/.test(htmlSrc),
    legend: /\.card\[data-grade="LEGEND"\] \{ border: 3px solid #B57CFF; background: linear-gradient\(120deg[\s\S]{0,260}animation: legendShimmer/.test(htmlSrc) && /@keyframes legendShimmer/.test(htmlSrc),
    badges: /function gradeBadgeText\(grade\) \{\s*return grade \|\| '';/.test(uiSrc) && /gradeBadgeText\(d\.grade\)/.test(uiSrc) && /class="gradeTag"/.test(uiSrc),
    focusOff: /rewardFocus: -1/.test(uiSrc) && /U\.rewardFocus = -1;/.test(uiSrc) && /U\.rewardFocus >= 0 && i === U\.rewardFocus/.test(uiSrc)
  };
  check('15a. (v1.7.0 각진 게임 카드) 노멀 2px 스틸 · 스페셜 2px 에메랄드+민트 등급 태그 · 레어 3px 골드 그라데이션+각진 등급 태그',
    sec.normal && sec.special && sec.rare && sec.badges, sec);
  check('15b. (v1.6.x 팔레트) 레전드 3px 퍼플 테두리+퍼플/골드 그라데이션+★ 레전드+쉬머 애니메이션(legendShimmer)', sec.legend, sec);
  check('15c. PC 키보드 기본 포커스 OFF(rewardFocus=-1 · 방향키 전 .kbdFocus 0) 유지', sec.focusOff, sec);
  out.sections.grades = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v151.json', JSON.stringify(out, null, 1));
console.log('v1.5.1 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
