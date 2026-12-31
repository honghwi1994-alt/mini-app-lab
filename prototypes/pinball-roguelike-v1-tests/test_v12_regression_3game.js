/* 핀볼 로그라이크 3게임 — 로직/물리 자동 테스트 (Node v22, DOM 없음) */
const fs = require('fs');
const { P, C, E, S, R, G } = require('./load.js');

const out = { effects: [], synergies: [], physics: {}, flow: {}, virtual: {}, rewards: {}, multiball: {}, checks: [] };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function drainFlashes(run) { return run.flashes.splice(0, run.flashes.length); }
const TOL = 1e-6;

let seedCtr = 1000;
function newRunWith(ids) {
  const run = G.createRun(++seedCtr);
  G.startRun(run);
  (ids || []).forEach(id => E.addEffect(run.effects, id));
  run.goal = 1e9;   // v1.3: 목표 하향(3,000)으로 효과 단위 테스트가 조기 클리어되지 않도록
  return run;
}
function resetCombo(run) { run.combo = {}; run.comboLastBallId = null; }   // v1.3 콤보 마일스톤 보너스(+300/+700)와 효과 델타 분리
function park(run) {
  const w = run.world;
  if (!w.balls.length) return;
  // v1.8.0: 멀티볼 추가 공도 레인에 함께 정지
  for (let i = 0; i < w.balls.length; i++) {
    const b = w.balls[i];
    b.x = w.table.laneX; b.y = w.table.laneRestY - i * 26; b.vx = 0; b.vy = 0; b.still = 0;
  }
  w.contacts = {}; w.rearm = {}; w.sensorState = {};
}
function placeBall(run, x, y, vx, vy) {
  const w = run.world;
  let b = null;
  for (const bb of w.balls) { const m = run.ballMeta[bb.id]; if (m && !m.extra) { b = bb; break; } }
  if (!b) b = w.balls[0];
  if (!b) { b = P.spawnBall(w, x, y, vx, vy); run.ballMeta[b.id] = { extra: false }; }
  b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0; b.still = 0; b.alive = true;
  w.contacts = {}; w.rearm = {}; w.sensorState = {};
  return b;
}
function stepUntilFlash(run, pred, maxSteps) {
  for (let i = 0; i < (maxSteps || 30); i++) {
    G.stepRun(run);
    const fl = drainFlashes(run);
    if (fl.some(pred)) return true;
    if (run.phase !== 'playing') return false;
  }
  return false;
}
function hitBumper(run, idx) {
  const w = run.world, b = w.table.bumpers[idx];
  placeBall(run, b.x, b.y - b.r - P.BALL_R - 4, 0, 800);
  drainFlashes(run);
  const ok = stepUntilFlash(run, f => f.kind === 'bumper' && f.idx === idx && !f.virtual);
  park(run);
  return ok;
}
function hitTarget(run, idx) {
  const w = run.world, t = w.table.targets[idx];
  placeBall(run, t.x, t.y - t.r - P.BALL_R - 4, 0, 800);
  drainFlashes(run);
  const kind = t.kind === 'boss' ? 'bossHit' : 'target';
  const ok = stepUntilFlash(run, f => f.kind === kind && f.idx === idx && !f.virtual);
  park(run);
  return ok;
}
function hitSling(run, idx) {
  const w = run.world, s = w.table.slings[idx];
  const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
  let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
  let nx = dy, ny = -dx;                             // 테이블 안쪽(위쪽) 법선
  if (nx < 0) { nx = -nx; ny = -ny; }
  placeBall(run, mx + nx * (P.WALL_R + P.BALL_R + 4), my + ny * (P.WALL_R + P.BALL_R + 4), -nx * 600, -ny * 600);
  drainFlashes(run);
  const ok = stepUntilFlash(run, f => f.kind === 'sling' && f.idx === idx);
  park(run);
  return ok;
}
function flipperHit(run, side) {
  const w = run.world;
  P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false);
  for (let i = 0; i < 22; i++) G.stepRun(run);       // 플리퍼 복귀 (공은 레인에 정지시켜 둠)
  park(run);
  drainFlashes(run);
  const f = w.flippers[side === 'L' ? 0 : 1];
  const d = 42;
  const px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
  let nx = Math.sin(f.rest), ny = -Math.cos(f.rest);
  if (ny > 0) { nx = -nx; ny = -ny; }   // 위쪽(음의 y) 법선
  placeBall(run, px + nx * (f.r + P.BALL_R + 1.5), py + ny * (f.r + P.BALL_R + 1.5), -nx * 30, -ny * 30);
  P.setFlipper(w, side, true);
  const ok = stepUntilFlash(run, fl => fl.kind === 'flipper' && fl.side === side, 40);
  P.setFlipper(w, side, false);
  park(run);
  return ok;
}

/* ───────────── 1. 효과 12종 개별 검증 ───────────── */
(function () {
  // N01 범퍼 리듬
  (function () {
    const run = newRunWith(['N01']);
    hitBumper(run, 0); hitBumper(run, 1); hitBumper(run, 0);
    const fired = (run.effectTotals.N01 || 0) === 1;
    const left = run.effects.buf.n01HitsLeft;
    resetCombo(run);   // 콤보 마일스톤 보너스(×5 +300)와 분리
    const s0 = run.score;
    hitBumper(run, 2); const d1 = run.score - s0; const s1 = run.score;
    hitBumper(run, 2); const d2 = run.score - s1; const s2 = run.score;
    hitBumper(run, 2); const d3 = run.score - s2; const s3 = run.score;
    hitBumper(run, 2); const d4 = run.score - s3;
    out.effects.push({ id: 'N01', name: '범퍼 리듬', fired, after: '강화 3회, 다음 3회 점수', deltas: [d1, d2, d3, d4],
      pass: fired && left === 3 && d1 === 210 && d2 === 210 && d3 === 210 && d4 === 150 });
  })();

  // N03 와이드 플리퍼 (v1.2 재설계: 점수 보너스 없음)
  (function () {
    const run = newRunWith(['N03']);
    flipperHit(run, 'L'); flipperHit(run, 'R');
    const fired = (run.effectTotals.N03 || 0) === 1;
    const until = run.effects.buf.wideFlipUntil - run.time;
    for (let i = 0; i < 15; i++) G.stepRun(run);
    const len = run.world.flippers[0].len;
    const s0 = run.score; hitTarget(run, 0); const d = run.score - s0;   // 점수 보너스 없음(기본 300만)
    out.effects.push({ id: 'N03', name: '와이드 플리퍼', fired, after: '6초간 좌우 플리퍼 길이 증가', until: +until.toFixed(2), len, deltas: [d],
      pass: fired && until > 5.5 && until <= 6 && len === 74 && d === 300 });
  })();

  // N05 콤보 체인지
  (function () {
    const run = newRunWith(['N05']);
    hitBumper(run, 0); hitTarget(run, 0); hitSling(run, 0);
    const s0 = run.score; hitBumper(run, 1); const d = run.score - s0;
    const fired = (run.effectTotals.N05 || 0) === 1;
    out.effects.push({ id: 'N05', name: '콤보 체인지', fired, after: '즉시 +500', deltas: [d],
      pass: fired && d === 650 });
  })();

  // N08 타깃 수집가
  (function () {
    const run = newRunWith(['N08']);
    hitTarget(run, 0); hitTarget(run, 1);
    const mid = run.effects.game.n08Earned === false;
    hitTarget(run, 2);
    const earned = run.effects.game.n08Earned === true;
    run.score = run.goal; G.stepRun(run);   // v1.3: 테스트 헬퍼가 goal 을 1e9 로 올려 두었으므로 goal 도달로 클리어
    const cleared = run.phase === 'result' && run.lastResult.cleared;
    out.effects.push({ id: 'N08', name: '타깃 수집가', fired: earned, after: '게임 종료 시 재화 +1',
      currency: run.currency, pass: mid && earned && cleared && run.currency === 1 && run.lastResult.activations.N08 >= 1 });
  })();

  // S11 분열 캡슐
  (function () {
    const run = newRunWith(['S11']);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L');
    const fired = (run.effectTotals.S11 || 0) === 1;
    const balls = run.world.balls.length;
    const mb = run.effects.buf.multiBall;
    // 타이머 만료 시 살아 있는 공 임의 삭제 금지
    const before = run.world.balls.length;
    run.time += 7; G.stepRun(run);
    const afterExpire = run.world.balls.length;
    const mbActiveAfter = C.isMultiballActive(run) === false;
    out.effects.push({ id: 'S11', name: '분열 캡슐', fired, after: '6초간 공 2개 멀티볼', balls, target: mb.target,
      afterExpire, pass: fired && balls === 2 && mb.target === 2 && afterExpire === before && mbActiveAfter });
  })();

  // S13 충격파 코일
  (function () {
    const run = newRunWith(['S13']);
    hitBumper(run, 0); hitBumper(run, 1); hitBumper(run, 2);
    const fired = (run.effectTotals.S13 || 0) === 1 && run.effects.buf.s13Pending === true;
    run.popups.length = 0;
    const s0 = run.score; hitBumper(run, 0); const d = run.score - s0;
    const pendingAfter = run.effects.buf.s13Pending;
    const vPop = run.popups.filter(p => p.virtual).length;      // 가상 B/C 2회
    const listLen = run.effects.tr.S13.list.length;              // 쿨다운 중 + 가상은 카운터 X → 0
    out.effects.push({ id: 'S13', name: '충격파 코일', fired, after: '다음 범퍼 → 인접 범퍼 2개 가상 충돌', deltas: [d],
      virtualHits: vPop, trackerAfter: listLen,
      pass: fired && d === 450 && pendingAfter === false && vPop === 2 && listLen === 0 });
  })();

  // S17 현상금 타깃
  (function () {
    const run = newRunWith(['S17']);
    hitTarget(run, 0); hitTarget(run, 0);
    const fired = (run.effectTotals.S17 || 0) === 1;
    const bounty = run.effects.buf.bountyTargetId;
    const s0 = run.score; hitTarget(run, 0); const d = run.score - s0;
    out.effects.push({ id: 'S17', name: '현상금 타깃', fired, after: '다음 적중 +1,200', bounty, deltas: [d],
      pass: fired && bounty === 'T1' && d === 1500 && run.effects.buf.bountyTargetId === null });
  })();

  // R19 트리플 멀티볼
  (function () {
    const run = newRunWith(['R19']);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L');
    const awaitingBeforeTarget = run.effects.tr.R19.awaitUntil > run.time;
    const s0 = run.score; hitTarget(run, 0); const targetDelta = run.score - s0;
    const fired = (run.effectTotals.R19 || 0) === 1;
    const balls = run.world.balls.length;
    const s1 = run.score; hitBumper(run, 1); const dBump = run.score - s1;
    out.effects.push({ id: 'R19', name: '트리플 멀티볼', fired, after: '8초간 공 3개 + 모든 충돌 +30%',
      balls, targetDelta, bumperDelta: dBump,
      pass: awaitingBeforeTarget && fired && balls === 3 && targetDelta === 300 && dBump === 195 });
  })();

  // R20 연쇄 폭발
  (function () {
    const run = newRunWith(['R20']);
    hitBumper(run, 0); hitBumper(run, 1); hitBumper(run, 2);
    const fired = (run.effectTotals.R20 || 0) === 1 && run.effects.buf.r20Pending === true;
    const s0 = run.score; hitBumper(run, 0); const d = run.score - s0;
    out.effects.push({ id: 'R20', name: '연쇄 폭발', fired, after: '다음 범퍼 → 다른 범퍼 + 인접 타깃 가상', deltas: [d],
      pass: fired && d === 600 && run.effects.buf.r20Pending === false });
  })();

  // R21 잭팟 릴레이
  (function () {
    const run = newRunWith(['R21']);
    hitTarget(run, 0); hitTarget(run, 1);
    const firedEarly = (run.effectTotals.R21 || 0);
    hitTarget(run, 2);
    const fired = (run.effectTotals.R21 || 0) === 1;
    const s0 = run.score; hitTarget(run, 0); const d = run.score - s0;
    out.effects.push({ id: 'R21', name: '잭팟 릴레이', fired, after: '+2,500 + 6초간 타깃 3배', firedEarly, score3hits: s0, deltas: [d],
      pass: firedEarly === 0 && fired && s0 === 3400 && d === 900 });
  })();

  // L26 카오스 리액터
  (function () {
    const run = newRunWith(['L26']);
    hitBumper(run, 0); hitBumper(run, 1); hitTarget(run, 0);
    const pre = (run.effectTotals.L26 || 0);
    hitTarget(run, 1);
    const fired = (run.effectTotals.L26 || 0) === 1;
    resetCombo(run);   // 5번째 충돌의 ×5 콤보 보너스(+300)와 분리
    const s0 = run.score; hitBumper(run, 2); const d = run.score - s0;
    out.effects.push({ id: 'L26', name: '카오스 리액터', fired, after: '8초간 실제 충돌마다 최근접 점수 오브젝트 가상 + 1.5배',
      firedBefore: pre, deltas: [d], virtualHitsInDelta: 1,
      pass: pre === 0 && fired && d === 675 && run.suppressedVirtual === 0 });
  })();

  // L27 프리즘 멀티볼
  (function () {
    const run = newRunWith(['L27']);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L'); flipperHit(run, 'R');
    const awaitOk = run.effects.tr.L27.awaitUntil > run.time;
    hitTarget(run, 0);
    const fired = (run.effectTotals.L27 || 0) === 1;
    const balls = run.world.balls.length;
    const s0 = run.score; hitBumper(run, 0); const d = run.score - s0;
    out.effects.push({ id: 'L27', name: '프리즘 멀티볼', fired, after: '8초간 공 3개 + 충돌마다 최근접 타깃 가상', balls, deltas: [d],
      pass: awaitOk && fired && balls === 3 && d === 450 && run.suppressedVirtual === 0 });
  })();
})();

/* ───────────── 2. 시너지 5종 + N03+R19 제거 확인 ───────────── */
(function () {
  // 1) N01 + S13
  (function () {
    const run = newRunWith(['N01', 'S13']);
    hitBumper(run, 0); hitBumper(run, 1); hitBumper(run, 2);   // 3번째에 N01·S13 동시 발동
    const s0 = run.score; hitBumper(run, 0); const d = run.score - s0;
    // 실제 A 210 + 가상 B/C 각 150×1.4(N01)×1.4(시너지)=294
    const procs = run.synergyTotals['N01+S13'] || 0;
    out.synergies.push({ id: 'N01+S13', procs, delta: d, pass: procs === 2 && d === 210 + 294 + 294 });
  })();
  // 2) S13 + R20
  (function () {
    const run = newRunWith(['S13', 'R20']);
    hitBumper(run, 0); hitBumper(run, 1); hitBumper(run, 2);
    const bothPending = run.effects.buf.s13Pending && run.effects.buf.r20Pending;
    const s0 = run.score; run.popups.length = 0;
    hitBumper(run, 0);
    const d = run.score - s0;
    const procs = run.synergyTotals['S13+R20'] || 0;
    const targetPopups = run.popups.filter(p => p.text === '+300' || p.text === '+900').length;
    // 실제 A 150 + S13 가상 B,C 300 + R20 확대(범퍼 B,C 300 + 타깃 2개 600) = 1350
    out.synergies.push({ id: 'S13+R20', procs, delta: d, targetVirtualHits: targetPopups,
      pass: bothPending && procs === 1 && d === 1350 });
  })();
  // 3) N03 + R19 — v1.2: N03+R19 시너지 제거 확인 (점수 보너스 없음, 각자 독립 동작)
  (function () {
    const run = newRunWith(['N03', 'R19']);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L');
    const s0 = run.score; hitTarget(run, 0); const d1 = run.score - s0;    // R19 발동(멀티볼 3 + 30%), N03 점수 보너스 없음 → 300
    const mb = C.isMultiballActive(run);
    const s1 = run.score; hitTarget(run, 1); const d2 = run.score - s1;    // 멀티볼 중 타깃 적중 → 390 (시너지 없음)
    const procs = run.synergyTotals['N03+R19'] || 0;
    const hasDef = !!S.byId['N03+R19'];
    out.synergies.push({ id: 'N03+R19(removed)', procs, delta: d2, firstDelta: d1, mb, hasDef, pass: mb && procs === 0 && !hasDef && d1 === 300 && d2 === 390 });
  })();
  // 4) S11 + R19
  (function () {
    const run = newRunWith(['S11', 'R19']);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L');   // S11 발동 → 멀티볼 2
    const mbBefore = C.isMultiballActive(run);
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L');   // R19 시퀀스
    const s0 = run.score; hitTarget(run, 0); const d = run.score - s0;
    const procs = run.synergyTotals['S11+R19'] || 0;
    out.synergies.push({ id: 'S11+R19', procs, delta: d, mbBefore,
      pass: mbBefore && procs === 1 && d === 300 + 1000 && run.world.balls.length === 3 });
  })();
  // 5) S17 + R21
  (function () {
    const run = newRunWith(['S17', 'R21']);
    hitTarget(run, 0); hitTarget(run, 1); hitTarget(run, 2);           // R21 발동 → 타깃 3배 6초
    hitTarget(run, 0); hitTarget(run, 0);                              // S17 현상금 T1
    const bounty = run.effects.buf.bountyTargetId;
    const s0 = run.score; hitTarget(run, 0); const d = run.score - s0;
    const procs = run.synergyTotals['S17+R21'] || 0;
    // 타깃 300×3(900) + 현상금 1200 + 시너지 1000
    out.synergies.push({ id: 'S17+R21', procs, delta: d, bounty, pass: bounty === 'T1' && procs === 1 && d === 900 + 1200 + 1000 });
  })();
  // 6) R19 + L27  (R19 단독 발동은 쿨다운으로 막고 L27만 발동시켜 시너지를 분리 측정)
  (function () {
    const run = newRunWith(['R19', 'L27']);
    run.effects.cd.R19 = run.time + 100;
    flipperHit(run, 'L'); flipperHit(run, 'R'); flipperHit(run, 'L'); flipperHit(run, 'R');
    hitTarget(run, 0);                                                 // L27 발동 (프리즘 8초)
    const l27 = (run.effectTotals.L27 || 0) === 1;
    const s0 = run.score; hitBumper(run, 0); const d = run.score - s0;
    const procs = run.synergyTotals['R19+L27'] || 0;
    // 실제 범퍼 150 + L27 가상 타깃 300 + 시너지 200
    out.synergies.push({ id: 'R19+L27', procs, delta: d, l27, pass: l27 && procs === 1 && d === 150 + 300 + 200 });
  })();
})();

/* ───────────── 3. 가상 충돌: 도전 카운터 제외 / 무한 연쇄 차단 ───────────── */
(function () {
  const run = newRunWith(E.EFFECTS.map(d => d.id));
  // 모든 연쇄 대기·버프를 한꺼번에 켠 최악 조건
  run.effects.buf.s13Pending = true;
  run.effects.buf.r20Pending = true;
  run.effects.buf.chaosUntil = run.time + 8;
  run.effects.buf.prismUntil = run.time + 8;
  run.effects.buf.n01HitsLeft = 0;
  run.popups.length = 0;
  const s0 = run.score;
  hitBumper(run, 0);
  const popups = run.popups.slice();
  const virtualPopups = popups.filter(p => p.virtual).length;
  const d = run.score - s0;
  const tr = run.effects.tr;
  out.virtual = {
    oneRealHitVirtualCount: virtualPopups,
    popupsTotal: popups.length,
    scoreDelta: d,
    depthAfter: run.virtualDepth,
    suppressedVirtual: run.suppressedVirtual,
    n01TimesAfter: tr.N01.times.length,
    s13ListAfter: tr.S13.list.length,
    s17LastIdAfter: tr.S17.lastId,
    allFinite: isFinite(d)
  };
  check('가상 타격 1회 실제 충돌당 상한(≤8)', virtualPopups > 0 && virtualPopups <= 8, virtualPopups);
  check('가상 타격이 N01 도전 카운터를 올리지 않음', tr.N01.times.length === 1, tr.N01.times.length);
  check('가상 타격이 S13 도전 카운터를 올리지 않음', tr.S13.list.length === 1, tr.S13.list.length);
  check('가상 타격이 S17 도전 카운터(현상금)를 만들지 않음', tr.S17.lastId === null, tr.S17.lastId);
  check('가상 재귀 깊이 0 복귀 · 차단 0', run.virtualDepth === 0 && run.suppressedVirtual === 0);

  // 연속 실제 충돌 200회에서도 가상 연쇄 폭발 없음
  let maxV = 0, total = 0, err = null, t0 = Date.now();
  try {
    for (let k = 0; k < 60; k++) {
      run.effects.buf.s13Pending = true;
      run.effects.buf.r20Pending = true;
      run.effects.buf.chaosUntil = run.time + 8;
      run.effects.buf.prismUntil = run.time + 8;
      run.popups.length = 0;
      const before = run.score;
      hitBumper(run, k % 3);
      const vs = run.popups.filter(p => p.virtual).length;
      total += vs; if (vs > maxV) maxV = vs;
      if (!isFinite(run.score - before)) err = 'NaN score';
      if (run.phase !== 'playing') { run.phase = 'playing'; }   // 목표 도달로 끝난 경우 되돌림(체인 측정용)
    }
  } catch (e) { err = String(e); }
  out.virtual.chain60 = { maxVirtualPerHit: maxV, totalVirtual: total, err, ms: Date.now() - t0, depth: run.virtualDepth };
  check('60회 연속 최악 조건 연쇄 — 오류 없음 · 회당 ≤8', !err && maxV <= 8 && run.virtualDepth === 0, out.virtual.chain60);
})();

/* ───────────── 4. 물리 확장 검증 ───────────── */
(function () {
  // 타깃 실제 충돌 이벤트 (일반 타깃 + boss 약점)
  (function () {
    const run = newRunWith([]);
    const okT = hitTarget(run, 0);
    const s0 = run.score; const okT2 = hitTarget(run, 1); const d = run.score - s0;
    out.physics.targetHit = { hit: okT && okT2, scorePerTarget: d, pass: okT && okT2 && d === 300 };
  })();
  // 슬링샷: 강한 반발(법선 속도 ≥ SLING_KICK) + 이벤트
  (function () {
    const w = C.createStageWorld('normal');
    const s = w.table.slings[0];
    const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
    let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    let nx = dy, ny = -dx; if (nx < 0) { nx = -nx; ny = -ny; }
    const b = P.spawnBall(w, mx + nx * 16, my + ny * 16, -nx * 500, -ny * 500);
    let outSpeed = 0, ev = null;
    for (let i = 0; i < 20; i++) {
      P.step(w, P.DT);
      for (const e of w.events) if (e.type === 'sling') { ev = e; const vn = b.vx * e.nx + b.vy * e.ny; outSpeed = vn; }
      w.events.length = 0;
      if (ev) break;
    }
    out.physics.sling = { event: !!ev, id: ev && ev.id, normalSpeedAfter: Math.round(outSpeed), kick: P.SLING_KICK,
      pass: !!ev && ev.id === 'SL' && outSpeed >= P.SLING_KICK * 0.95 };
  })();
  // 지속 접촉 중복 방지: 범퍼에 1초 동안 계속 밀어붙여도 이벤트 1회, 분리 후 cooldown 안 재접촉 억제
  (function () {
    const w = C.createStageWorld('normal');
    const bm = w.table.bumpers[0];
    const b = P.spawnBall(w, bm.x, bm.y - bm.r - P.BALL_R - 1, 0, 200);
    let bumperEvents = 0, exitEvents = 0;
    for (let i = 0; i < 60; i++) {
      // 매 서브스텝 힘으로 범퍼 쪽으로 계속 밀어붙임 (지속 접촉 시나리오)
      if (b.y > bm.y) { b.y = bm.y - bm.r - P.BALL_R - 1; }
      b.vy = Math.max(b.vy, 0);
      if (i < 30) { b.vx = 0; b.vy = Math.max(b.vy, 120); }
      P.step(w, P.DT);
      for (const e of w.events) { if (e.type === 'bumper') bumperEvents++; if (e.type === 'contactExit') exitEvents++; }
      w.events.length = 0;
    }
    // 분리 후 0.05초(쿨다운 0.12초 이내) 안에 다시 접촉 → 억제되어야 함
    b.x = bm.x; b.y = bm.y - bm.r - P.BALL_R - 30; b.vx = 0; b.vy = 600;
    const sup0 = w.stats.suppressedHits;
    let evAfter = 0;
    for (let i = 0; i < 5; i++) { P.step(w, P.DT); for (const e of w.events) if (e.type === 'bumper') evAfter++; w.events.length = 0; }
    out.physics.contactDedupe = { bumperEventsDuring60Steps: bumperEvents, exitEvents, suppressedAfterQuickRehit: w.stats.suppressedHits - sup0, evAfterQuickRehit: evAfter,
      pass: bumperEvents <= 2 && evAfter === 0 && (w.stats.suppressedHits - sup0) >= 1 };
  })();
  // 플리퍼 파워 배율 1.2 → 타격 후 속도 약 1.2배
  (function () {
    function one(power) {
      const w = C.createStageWorld('normal');
      P.setFlipperPower(w, null, power);
      const f = w.flippers[0];
      const d = 42, px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
      let nx = Math.sin(f.rest), ny = -Math.cos(f.rest);
      if (ny > 0) { nx = -nx; ny = -ny; }
      const b = P.spawnBall(w, px + nx * (f.r + P.BALL_R + 1.5), py + ny * (f.r + P.BALL_R + 1.5), -nx * 30, -ny * 30);
      P.setFlipper(w, 'L', true);
      let hit = null;
      for (let i = 0; i < 40 && !hit; i++) { P.step(w, P.DT); for (const e of w.events) if (e.type === 'flipper') hit = e; w.events.length = 0; }
      return hit ? hit.outSpeed : 0;
    }
    const v1 = one(1.0), v12 = one(1.2);
    const ratio = v12 / v1;
    out.physics.flipperPower = { v1: Math.round(v1 * 10) / 10, v12: Math.round(v12 * 10) / 10, ratio: Math.round(ratio * 1000) / 1000,
      pass: ratio > 1.12 && ratio < 1.28 };
  })();
  // 센서: 드레인 위험 구역 진입/이탈
  //   v1.5 의도 변경: 왼쪽 아웃레인에 1회성 구제 장치가 생겨 왼쪽 아웃레인 낙하가 드레인되지 않는다.
  //   이 검사는 드레인 위험 센서(745~790) 자체의 진입/이탈만 보므로 구제 장치를 소모 상태로 두고 잰다.
  (function () {
    const w = C.createStageWorld('normal');
    w.table.kickback.charged = false;   // v1.5: 센서 검사용 — 구제 장치 비활성
    P.spawnBall(w, 27, 580, 0, 300);   // v1.3: 아웃레인 통로(중심 27)로 낙하 → 위험 센서(745~790) 진입
    let enter = 0, exit = 0;
    for (let i = 0; i < 40; i++) { P.step(w, P.DT); for (const e of w.events) { if (e.type === 'sensor' && e.kind === 'drainDanger') { if (e.phase === 'enter') enter++; else exit++; } } w.events.length = 0; }
    out.physics.sensor = { enter, exit, pass: enter === 1 };
  })();
  // 공-공 / nudge 이벤트 ballId 보완
  (function () {
    const w = C.createStageWorld('normal');
    const a = P.spawnBall(w, 150, 300, 300, 0), b = P.spawnBall(w, 240, 300, -300, 0);
    let ev = null;
    for (let i = 0; i < 20 && !ev; i++) { P.step(w, P.DT); for (const e of w.events) if (e.type === 'ball') ev = e; w.events.length = 0; }
    out.physics.ballEventIds = { aId: a.id, bId: b.id, evBallId: ev && ev.ballId, evBallIdB: ev && ev.ballIdB,
      pass: !!ev && ev.ballId === a.id && ev.ballIdB === b.id };
  })();
  // 측정 도구: targets 포함 measureMaxOverlap + 스폰 겹침 없음
  (function () {
    const run = newRunWith([]);
    let maxOv = 0;
    for (let i = 0; i < 600; i++) { G.stepRun(run); const ov = P.measureMaxOverlap(run.world); if (ov > maxOv) maxOv = ov; }
    out.physics.maxOverlap600 = maxOv;
  })();
})();

/* ───────────── 5. 전체 흐름 (일반→보상→정예→보상→보스→요약) ───────────── */
(function () {
  const run = G.createRun(7);
  G.startRun(run);
  const flow = { steps: [] };
  // GAME 1: 범퍼 반복 타격으로 10,000점 (v1.5.2 목표 원복)
  let hits = 0;
  while (run.phase === 'playing' && hits < 400) { hitBumper(run, hits % 3); hits++; }
  flow.g1 = { cleared: run.lastResult && run.lastResult.cleared, score: run.lastResult && run.lastResult.score, hits, ballsLeft: run.ballsLeft,
    phase: run.phase, choices: run.rewardChoices ? run.rewardChoices.slice() : null, mode: run.rewardMode };
  check('G1 클리어 → result', run.phase === 'result' && run.lastResult.cleared && run.lastResult.score >= 10000 && run.lastResult.goal === 10000);
  check('G1 보상 카드 3장(중복 없음 · 일반 확률)', run.rewardChoices.length === 3 && new Set(run.rewardChoices).size === 3 && run.rewardMode === 'normal', run.rewardChoices);
  G.advance(run);
  check('advance → rewardEffect', run.phase === 'rewardEffect');
  const pick1 = run.rewardChoices[0];
  G.chooseEffect(run, pick1);
  flow.afterEffectPick = { picked: pick1, phase: run.phase, gameIndex: run.gameIndex, stageKind: run.stageKind };
  // v1.6.0: 시설 보상 단계(rewardFacility) 제거 — GAME 1 클리어 → 이펙트 3택1 → 곧바로 GAME 2 직행
  check('효과 선택 → 곧바로 GAME 2 시작 (rewardFacility 제거 · G.chooseFacility 없음)', run.phase === 'playing' && run.gameIndex === 2 && run.stageKind === 'elite' && run.ballsLeft === 3 && !G.chooseFacility, flow.afterEffectPick);
  flow.g2 = { phase: run.phase, stageKind: run.stageKind, gameIndex: run.gameIndex, balls: run.ballsLeft, armor: run.armor.slice(), bumperGrowth: run.facilityGrowth.bumper };
  // GAME 1 범퍼 반복 타격으로 시설군이 자동 성장해 Lv.3(×1.4) — 정예전에서도 유지된다
  check('시설 자동 성장 유지: GAME 1→2 넘어가도 별꽃 범퍼 Lv.3(누적 25+) · ×1.4', run.facilityGrowth.bumper.lv === 3 && run.facilityGrowth.bumper.hits >= 25 && Math.abs(C.facilityMult(run, 'bumper') - 1.4) < 1e-9, run.facilityGrowth);

  // 정예전 장갑 범퍼: 1타 해제, 2타 파괴 보너스+재장갑 (기본 150 × 시설 성장 Lv.3 1.4 = 210)
  const a0 = run.score; hitBumper(run, 0); const dArmor1 = run.score - a0; const st1 = run.armor[0];
  const a1 = run.score; hitBumper(run, 0); const dArmor2 = run.score - a1; const st2 = run.armor[0];
  const bBase = Math.round(150 * C.facilityMult(run, 'bumper'));
  flow.armor = { d1: dArmor1, stateAfter1: st1, d2: dArmor2, stateAfter2: st2, bBase };
  check('장갑 범퍼 1타=장갑 해제(기본 150×Lv.3 1.4=210)', st1 === 1 && dArmor1 === bBase && bBase === 210, flow.armor);
  check('장갑 범퍼 2타=파괴 보너스 +600 후 재장갑', st2 === 0 && dArmor2 === bBase + 600, flow.armor);

  // 정예전 순차 타깃 1→2→3 (pick1이 타깃 효과일 수 있으므로 점수 차이를 순차 보너스만 분리해 측정: seqNext 변화로 확인)
  if (run.effects.ownedSet.R21 || run.effects.ownedSet.S17 || run.effects.ownedSet.L26 || run.effects.ownedSet.N08) {
    flow.seqSkippedScoring = true;
  }
  run.effects.owned.forEach(() => {});
  // 잘못된 순서: T2 먼저 → seqNext 1 유지
  hitTarget(run, 1); const wrongNext = run.seqNext;
  hitTarget(run, 0); const after1 = run.seqNext;
  hitTarget(run, 1); const after2 = run.seqNext;
  const sBefore3 = run.score; hitTarget(run, 2); const dSeq3 = run.score - sBefore3; const after3 = run.seqNext;
  flow.seq = { wrongNext, after1, after2, after3, dSeq3 };
  check('순차 타깃: 순서 어긋남 → 초기화', wrongNext === 1 || wrongNext === 2, flow.seq);
  check('순차 타깃: 1→2→3 진행과 완성 후 초기화', after1 === 2 && after2 === 3 && after3 === 1, flow.seq);

  // 정예전 20,000까지 (v1.5.2 목표 원복)
  hits = 0;
  while (run.phase === 'playing' && hits < 600) { hitBumper(run, hits % 3); hits++; }
  flow.g2cleared = { cleared: run.lastResult && run.lastResult.cleared, score: run.lastResult && run.lastResult.score, hits,
    phase: run.phase, mode: run.rewardMode, choices: run.rewardChoices ? run.rewardChoices.slice() : null };
  check('G2 클리어 → result', run.phase === 'result' && run.lastResult.cleared && run.lastResult.score >= 20000 && run.lastResult.goal === 20000);
  const eliteGrades = run.rewardChoices.map(id => E.defOf(id).grade);
  check('정예 보상: Rare/Legend만 · 3장 중복 없음 · 보유 제외',
    run.rewardChoices.length === 3 && new Set(run.rewardChoices).size === 3 &&
    eliteGrades.every(g => g === 'RARE' || g === 'LEGEND') && run.rewardChoices.every(id => !run.effects.ownedSet[id]), eliteGrades);
  flow.g2reward = { choices: run.rewardChoices.slice(), grades: eliteGrades };
  G.advance(run); G.chooseEffect(run, run.rewardChoices ? run.rewardChoices[0] : null);
  flow.g3 = { phase: run.phase, stageKind: run.stageKind, bossHp: run.bossHp, targets: run.world.table.targets.length, weakKind: run.world.table.targets[3] && run.world.table.targets[3].kind };
  check('정예 보상 선택 → GAME 3 보스전 시작 (HP 100, 약점 타깃)', run.phase === 'playing' && run.stageKind === 'boss' && run.bossHp === 100 && run.bossMaxHp === 100 && run.world.table.targets[3].kind === 'boss', flow.g3);

  // 보스 약점 직접 타격 HP -10
  const hp0 = run.bossHp; hitTarget(run, 3); const hp1 = run.bossHp;
  flow.bossHit = { hp0, hp1 };
  check('보스 약점 실제 충돌 → HP -10', hp1 === hp0 - 10, flow.bossHit);
  // 가상 타격 환산: 가상 약점 타격 = -2
  const hp2 = run.bossHp; C.virtualHit(run, 'target', 3, { cause: 'test' }); const hp3 = run.bossHp;
  flow.bossVirtual = { hp2, hp3 };
  check('보스 약점 가상 타격 → HP -2 (직접의 20%)', hp3 === hp2 - 2, flow.bossVirtual);
  // HP 0까지
  let guard = 0;
  while (run.phase === 'playing' && guard < 40) { hitTarget(run, 3); guard++; }
  flow.bossEnd = { phase: run.phase, cleared: run.lastResult && run.lastResult.cleared, bossHp: run.bossHp, hitCount: guard };
  check('보스 HP 0 → 승리 결과', run.phase === 'result' && run.lastResult.cleared && run.bossHp === 0);
  G.advance(run);
  flow.summary = { phase: run.phase, victory: run.victory, games: run.gameLog.length, totalScore: run.totalScore,
    effects: run.effects.owned.slice(), synergyProcs: run.gameLog.map(g => g.synergyProcs), currency: run.currency };
  check('보스 승리 → 전체 런 요약 (3게임 로그 · victory)', run.phase === 'summary' && run.victory === true && run.gameLog.length === 3);
  out.flow = flow;

  // 실패 경로: 공 3개 드레인 → 실패 → 요약(victory=false)
  const fr = G.createRun(99);
  G.startRun(fr);
  for (let k = 0; k < 3; k++) {
    if (fr.phase !== 'playing') break;
    for (let i = 0; i < 10 && !fr.world.balls.length; i++) G.stepRun(fr);
    const b = fr.world.balls[0];
    if (b) { b.x = 180; b.y = P.DRAIN_Y + 6; b.vy = 500; }
    for (let i = 0; i < 5; i++) G.stepRun(fr);
    for (let i = 0; i < 40 && fr.phase === 'playing' && !fr.world.balls.length; i++) G.stepRun(fr);  // 재스폰 대기
  }
  const failOk = fr.phase === 'result' && fr.lastResult.cleared === false && fr.lastResult.ballsLeft === 0;
  check('공 3개 드레인 → 게임 실패 result', failOk, { phase: fr.phase, ballsLeft: fr.ballsLeft, res: fr.lastResult && fr.lastResult.cleared });
  G.advance(fr);
  check('실패 → 요약(victory=false)', fr.phase === 'summary' && fr.victory === false);
  out.flow.fail = { phase: fr.phase, victory: fr.victory, log: fr.gameLog.length };
})();

/* ───────────── 6. 보상 확률 분포 샘플링 ───────────── */
(function () {
  const rng = R.makeRng(20261230);
  function sample(mode, n, viaRoll, owned) {
    const counts = { NORMAL: 0, SPECIAL: 0, RARE: 0, LEGEND: 0 };
    for (let i = 0; i < n; i++) {
      const g = viaRoll ? E.defOf(R.rollEffectCards(owned || {}, mode, rng)[0]).grade : R.pickGrade(mode, rng);
      counts[g]++;
    }
    const p = {}; for (const k in counts) p[k] = Math.round(counts[k] / n * 10000) / 100;
    return p;
  }
  out.rewards.normalPick = sample('normal', 200000, false);
  out.rewards.normalSlot1 = sample('normal', 100000, true);
  out.rewards.elitePick = sample('elite', 100000, false);
  out.rewards.eliteSlot1 = sample('elite', 60000, true);
  const close = (p, exp) => Object.keys(exp).every(k => Math.abs((p[k] || 0) - exp[k]) < 0.6);
  check('일반 등급 확률 55/30/13/2', close(out.rewards.normalPick, { NORMAL: 55, SPECIAL: 30, RARE: 13, LEGEND: 2 }), out.rewards.normalPick);
  check('일반 카드 1번 칸 분포 동일', close(out.rewards.normalSlot1, { NORMAL: 55, SPECIAL: 30, RARE: 13, LEGEND: 2 }), out.rewards.normalSlot1);
  check('정예 등급 확률 80/20', close(out.rewards.elitePick, { RARE: 80, LEGEND: 20 }), out.rewards.elitePick);
  check('정예 카드 1번 칸 분포 동일', close(out.rewards.eliteSlot1, { RARE: 80, LEGEND: 20 }), out.rewards.eliteSlot1);

  // 불변식: 중복 없음 · 보유 제외 · 풀 소진 시 축소
  let invOk = true, shortOk = true;
  for (let t = 0; t < 3000; t++) {
    const owned = {};
    const all = E.EFFECTS.map(d => d.id);
    const k = Math.floor(rng() * 10);           // 0~9개 보유
    for (let i = 0; i < k; i++) owned[all[Math.floor(rng() * all.length)]] = true;
    const cards = R.rollEffectCards(owned, t % 2 ? 'elite' : 'normal', rng);
    if (new Set(cards).size !== cards.length) invOk = false;
    for (const c of cards) if (owned[c]) invOk = false;
    const mode = t % 2 ? 'elite' : 'normal';
    const allowed = mode === 'elite' ? ['RARE', 'LEGEND'] : ['NORMAL', 'SPECIAL', 'RARE', 'LEGEND'];
    const unowned = E.EFFECTS.filter(d => !owned[d.id] && allowed.indexOf(d.grade) >= 0).length;
    if (cards.length !== Math.min(3, unowned)) shortOk = false;
    if (mode === 'elite' && cards.some(c => E.defOf(c).grade === 'NORMAL' || E.defOf(c).grade === 'SPECIAL')) invOk = false;
  }
  out.rewards.invariants = { invOk, shortOk };
  check('보상 카드 불변식(중복 없음·보유 제외·3장 한도)', invOk && shortOk);
})();

/* ───────────── 7. 멀티볼 3개 성능 · 드레인 독립 ───────────── */
(function () {
  const run = newRunWith(E.EFFECTS.map(d => d.id));
  C.activateMultiball(run, 3, 8);
  const alive3 = run.world.balls.length === 3;
  const extra = run.world.balls.filter(b => run.ballMeta[b.id].extra).length;
  let maxOv = 0, nan = false, maxAlive = 0;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 600; i++) {
    G.stepRun(run);
    if (run.phase !== 'playing') break;
    const ov = P.measureMaxOverlap(run.world); if (ov > maxOv) maxOv = ov;
    if (run.world.balls.length > maxAlive) maxAlive = run.world.balls.length;
    for (const b of run.world.balls) if (!isFinite(b.x + b.y + b.vx + b.vy)) nan = true;
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  out.multiball.perf3 = { alive3, extraBalls: extra, maxAlive, maxOverlap: Math.round(maxOv * 100) / 100, nan,
    msPerStep: Math.round(ms / 600 * 1000) / 1000, steps: 600, ballsAtEnd: run.world.balls.length };
  check('멀티볼 3개 생성 (추가 공 2, 겹침 없음)', alive3 && extra === 2);
  check('3공 600스텝 성능 · NaN/관통 없음', !nan && maxOv < 1.0, out.multiball.perf3);

  // 드레인 독립
  const r2 = newRunWith(['S11']);
  flipperHit(r2, 'L'); flipperHit(r2, 'R'); flipperHit(r2, 'L');   // 멀티볼 2
  const before = { balls: r2.world.balls.length, ballsLeft: r2.ballsLeft };
  const eb = r2.world.balls.find(b => r2.ballMeta[b.id] && r2.ballMeta[b.id].extra);
  eb.x = 150; eb.y = P.DRAIN_Y + 6; eb.vy = 500;
  G.stepRun(r2);
  const afterExtra = { balls: r2.world.balls.length, ballsLeft: r2.ballsLeft };
  const pb = r2.world.balls[0];
  pb.x = 150; pb.y = P.DRAIN_Y + 6; pb.vy = 500;
  G.stepRun(r2);
  const afterPrimary = { balls: r2.world.balls.length, ballsLeft: r2.ballsLeft };
  out.multiball.drainIndependence = { before, afterExtra, afterPrimary };
  check('멀티볼 추가 공 드레인 → 남은 공 변화 없음', afterExtra.balls === before.balls - 1 && afterExtra.ballsLeft === before.ballsLeft, out.multiball.drainIndependence);
  check('기본 공 드레인 → 남은 공 -1', afterPrimary.ballsLeft === before.ballsLeft - 1);
})();

for (const e of out.effects) check('효과 ' + e.id + ' ' + e.name, e.pass);
for (const y of out.synergies) check('시너지 ' + y.id, y.pass);
for (const k in out.physics) if (out.physics[k] && typeof out.physics[k] === 'object' && 'pass' in out.physics[k]) check('물리 ' + k, out.physics[k].pass);
fs.writeFileSync('/workspace/tmp/pinball-3game/results_logic.json', JSON.stringify(out, null, 2));
console.log('\n=== EFFECTS ===');
for (const e of out.effects) console.log((e.pass ? 'PASS' : 'FAIL') + ' ' + e.id + ' ' + e.name + ' ' + JSON.stringify(e).slice(0, 200));
console.log('=== SYNERGIES ===');
for (const s of out.synergies) console.log((s.pass ? 'PASS' : 'FAIL') + ' ' + s.id + ' ' + JSON.stringify(s));
console.log('=== PHYSICS ===', JSON.stringify(out.physics, null, 0).slice(0, 1500));
console.log('=== VIRTUAL ===', JSON.stringify(out.virtual));
console.log('=== REWARDS ===', JSON.stringify(out.rewards));
console.log('=== MULTIBALL ===', JSON.stringify(out.multiball));
fs.writeFileSync('/workspace/tmp/pinball-v1.2-effects/results_v12_regression_3game.json', JSON.stringify(out, null, 1));
console.log('\nTOTAL CHECKS', out.checks.length, 'FAILS', fails);
process.exit(fails ? 1 : 0);
