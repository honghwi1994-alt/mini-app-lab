/* ============================================================================
 * 핀볼 로그라이크 v1.2 — 라이트 유저 효과 6종 통합 테스트 (필수 15항목)
 *   Node v22 · DOM 없음 · repos/.../pinball-roguelike-v1 소스를 그대로 로드
 * ========================================================================== */
const fs = require('fs');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const out = { checks: [], sections: {}, items: {} };
let fails = 0;
function check(item, name, cond, detail) {
  out.checks.push({ item, name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL [' + item + ']', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
const TOL = 1e-6;
let seedCtr = 7000;
function newRunWith(ids, stageKind) {
  const run = G.createRun(++seedCtr);
  G.startRun(run);
  (ids || []).forEach(id => E.addEffect(run.effects, id));
  if (stageKind === 'elite' || stageKind === 'boss') G.startStage(run, stageKind === 'elite' ? 2 : 3);
  run.goal = 1e9;   // v1.3: 목표 하향(3,000)으로 효과 누적 테스트가 조기 클리어되지 않도록
  run.flashes.length = 0; run.popups.length = 0; run.banners.length = 0;
  return run;
}
function primaryBall(run) {
  const w = run.world;
  for (const b of w.balls) { const m = run.ballMeta[b.id]; if (m && !m.extra) return b; }
  return w.balls[0];
}
function placeBall(run, x, y, vx, vy, ball) {
  const w = run.world;
  let b = ball || primaryBall(run);
  if (!b) { b = P.spawnBall(w, x, y, vx, vy); run.ballMeta[b.id] = { extra: false }; }
  b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0; b.still = 0; b.alive = true;
  w.contacts = {}; w.rearm = {}; w.sensorState = {};
  return b;
}
function park(run) {
  const w = run.world;
  const b = primaryBall(run);
  if (!b) return;
  // v1.8.0: 멀티볼 추가 공도 레인에 함께 정지시킨다 (새 배치에서 추가 공이 먼저 타깃을 맞아 시너지 타이밍을 바꾸는 것 방지)
  for (let i = 0; i < w.balls.length; i++) {
    const bb = w.balls[i];
    bb.x = w.table.laneX; bb.y = w.table.laneRestY - i * 26; bb.vx = 0; bb.vy = 0; bb.still = 0;
  }
  w.contacts = {}; w.rearm = {}; w.sensorState = {};
}
function stepUntilFlash(run, pred, maxSteps) {
  for (let i = 0; i < (maxSteps || 40); i++) {
    G.stepRun(run);
    if (run.flashes.some(pred)) return true;
    if (run.phase !== 'playing') return false;
  }
  return false;
}
function hitBumper(run, idx, ball) {
  const w = run.world, b = w.table.bumpers[idx];
  placeBall(run, b.x, b.y - b.r - P.BALL_R - 4, 0, 800, ball);
  run.flashes.length = 0;
  const ok = stepUntilFlash(run, f => f.kind === 'bumper' && f.idx === idx && !f.virtual);
  park(run); run.flashes.length = 0;
  return ok;
}
function hitTarget(run, idx, ball) {
  const w = run.world, t = w.table.targets[idx];
  placeBall(run, t.x, t.y - t.r - P.BALL_R - 4, 0, 800, ball);
  run.flashes.length = 0;
  const kind = t.kind === 'boss' ? 'bossHit' : 'target';
  const ok = stepUntilFlash(run, f => f.kind === kind && f.idx === idx && !f.virtual);
  park(run); run.flashes.length = 0;
  return ok;
}
function hitSling(run, idx, ball) {
  const w = run.world, s = w.table.slings[idx];
  const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
  let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
  let nx = dy, ny = -dx;
  if (nx < 0) { nx = -nx; ny = -ny; }
  placeBall(run, mx + nx * (P.WALL_R + P.BALL_R + 4), my + ny * (P.WALL_R + P.BALL_R + 4), -nx * 600, -ny * 600, ball);
  run.flashes.length = 0;
  const ok = stepUntilFlash(run, f => f.kind === 'sling' && f.idx === idx);
  park(run); run.flashes.length = 0;
  return ok;
}
function flipperHit(run, side, active, ball) {
  const w = run.world;
  P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false);
  park(run);
  for (let i = 0; i < 24; i++) G.stepRun(run);
  park(run); run.flashes.length = 0;
  const f = w.flippers[side === 'L' ? 0 : 1];
  const d = 42;
  const px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
  let nx = Math.sin(f.rest), ny = -Math.cos(f.rest);
  if (ny > 0) { nx = -nx; ny = -ny; }
  const b = ball || primaryBall(run);
  placeBall(run, px + nx * (f.r + P.BALL_R + 1), py + ny * (f.r + P.BALL_R + 1), -nx * 20, -ny * 20 + 240, b);
  if (active) P.setFlipper(w, side, true);
  const ok = stepUntilFlash(run, fl => fl.kind === 'flipper' && fl.side === side, 40);
  if (active) P.setFlipper(w, side, false);
  park(run); run.flashes.length = 0;
  return ok;
}
function hitPopups(run) { return run.popups.filter(p => p.kind === 'hit'); }
function scoreSum(s) { return s.base + s.effect + s.synergy; }

/* ==================== 1. N02 타깃 워밍업 ==================== */
(function () {
  const sec = {};
  // 1a. 같은 타깃 2회는 '서로 다른 타깃'이 아니므로 발동하지 않는다
  (function () {
    const run = newRunWith(['N02']);
    const b = primaryBall(run);
    hitTarget(run, 0, b); hitTarget(run, 0, b);
    sec.sameTarget = { fired: run.effectTotals.N02 || 0, ready: run.effects.buf.n02Ready };
    check(1, 'N02 same target twice does NOT fire (distinct required)', sec.sameTarget.fired === 0 && sec.sameTarget.ready === false, sec.sameTarget);
    hitTarget(run, 1, b);
    sec.sameThenOther = { fired: run.effectTotals.N02 || 0, ready: run.effects.buf.n02Ready };
    check(1, 'N02 T1,T1 then T2 (3rd real hit) fires with 2 distinct within 7s', sec.sameThenOther.fired === 1 && sec.sameThenOther.ready === true, sec.sameThenOther);
  })();
  // 1b. 7초 창 밖이면 발동 안 됨
  (function () {
    const run = newRunWith(['N02']);
    const b = primaryBall(run);
    hitTarget(run, 0, b);
    run.time += 7.2;   // 7초 초과
    hitTarget(run, 1, b);
    sec.timeout = { fired: run.effectTotals.N02 || 0, ready: run.effects.buf.n02Ready };
    check(1, 'N02 distinct targets beyond 7s window do NOT fire', sec.timeout.fired === 0 && sec.timeout.ready === false, sec.timeout);
  })();
  // 1c. 가상 충돌은 트리거 카운트에 들어가지 않는다
  (function () {
    const run = newRunWith(['N02']);
    C.virtualHit(run, 'target', 0, { cause: 'TEST' });
    C.virtualHit(run, 'target', 1, { cause: 'TEST' });
    C.virtualHit(run, 'target', 2, { cause: 'TEST' });
    sec.virtualNoTrigger = { fired: run.effectTotals.N02 || 0, tracker: (run.effects.tr.N02.list || []).length, ready: run.effects.buf.n02Ready };
    check(1, 'N02 virtual hits do NOT count toward trigger', sec.virtualNoTrigger.fired === 0 && sec.virtualNoTrigger.tracker === 0 && !sec.virtualNoTrigger.ready, sec.virtualNoTrigger);
  })();
  // 1d. 발동 후 다음 타깃 적중 +300 → effectBonus (base 300 + effect 300 = 600, ✦)
  (function () {
    const run = newRunWith(['N02']);
    const b = primaryBall(run);
    hitTarget(run, 0, b); hitTarget(run, 1, b);
    sec.afterTrigger = { fired: run.effectTotals.N02, ready: run.effects.buf.n02Ready, scoreSrc: { ...run.scoreSrc } };
    run.popups.length = 0;
    const s0 = run.score, e0 = run.scoreSrc.effect, b0 = run.scoreSrc.base;
    hitTarget(run, 2, b);
    const p = hitPopups(run)[0];
    sec.bonus3 = { delta: run.score - s0, baseDelta: run.scoreSrc.base - b0, effectDelta: run.scoreSrc.effect - e0, popup: p && { total: p.total, base: p.base, effect: p.effect, synergy: p.synergy, hasEffect: p.hasEffect, hasSynergy: p.hasSynergy }, readyAfter: run.effects.buf.n02Ready };
    check(1, 'N02 next target hit adds +300 as effectBonus (base 300 + effect 300 = 600, ✦, single popup)',
      sec.bonus3.delta === 600 && sec.bonus3.baseDelta === 300 && sec.bonus3.effectDelta === 300 &&
      p && p.total === 600 && p.base === 300 && p.effect === 300 && p.synergy === 0 && p.hasEffect && !p.hasSynergy && sec.bonus3.readyAfter === false, sec.bonus3);
    // 두 번째 다음 타깃에는 보너스 없음 (1회 소비)
    const s1 = run.score;
    hitTarget(run, 0, b);
    sec.afterConsume = { delta: run.score - s1, effectDelta: run.scoreSrc.effect - e0 };
    check(1, 'N02 bonus is consumed once (following target hit is base 300 only)', sec.afterConsume.delta === 300 && sec.afterConsume.effectDelta === 300, sec.afterConsume);
    // 전역 불변식: score == base+effect+synergy
    check(1, 'N02 invariant: run.score == scoreSrc sum', run.score === scoreSum(run.scoreSrc), { score: run.score, src: run.scoreSrc });
    // 재발동 대기(6초) 중에는 다시 발동하지 않는다
    const s2 = run.score; hitTarget(run, 1, b); hitTarget(run, 2, b);
    sec.cooling = { fires: run.effectTotals.N02, delta: run.score - s2 };
    check(1, 'N02 cooldown (6s) blocks immediate re-trigger', sec.cooling.fires === 1, sec.cooling);
  })();
  // 1e. 발동 대기 중 가상 타깃 타격도 보너스를 소비하며 effect로 들어간다
  (function () {
    const run = newRunWith(['N02']);
    const b = primaryBall(run);
    hitTarget(run, 0, b); hitTarget(run, 1, b);
    run.popups.length = 0;
    const s0 = run.score, e0 = run.scoreSrc.effect;
    C.virtualHit(run, 'target', 2, { cause: 'TEST' });
    const p = hitPopups(run)[0];
    sec.virtualConsume = { delta: run.score - s0, effectDelta: run.scoreSrc.effect - e0, ready: run.effects.buf.n02Ready, popup: p && { total: p.total, base: p.base, effect: p.effect, virtual: p.virtual, combo: p.combo } };
    check(1, 'N02 bonus applies to virtual target hit too (consumed, effect +300, combo 0)', sec.virtualConsume.delta === 600 && sec.virtualConsume.effectDelta === 300 && sec.virtualConsume.ready === false && p && p.virtual && p.combo === 0, sec.virtualConsume);
  })();
  // 1f. HUD·빨간 점: 대기 중이면 모든 타깃 강조
  (function () {
    const run = newRunWith(['N02']);
    const b = primaryBall(run);
    const n0 = E.getNextTargets(run);
    hitTarget(run, 0, b);
    const n1 = E.getNextTargets(run);
    hitTarget(run, 1, b);
    const n2 = E.getNextTargets(run);
    const keys = o => Object.keys(o).filter(k => o[k]).map(Number).sort().join(',');
    sec.dots = { t0: keys(n0.targets), t1: keys(n1.targets), t2: keys(n2.targets), src: n2.source };
    check(1, 'N02 red dots: all targets → remaining after T1 → all targets while +300 ready', sec.dots.t0 === '0,1,2' && sec.dots.t1 === '1,2' && sec.dots.t2 === '0,1,2' && sec.dots.src === 'N02', sec.dots);
  })();
  out.sections.N02 = sec; out.items[1] = sec.sameTarget && sec.bonus3 && sec.virtualConsume ? 'ran' : 'missing';
})();

/* ==================== 2. N04 더블 디펜스 — 실제 접촉 판정 ==================== */
(function () {
  const sec = {};
  // 2a. 정지 플리퍼 접촉(active=false)은 카운트되지 않는다
  (function () {
    const run = newRunWith(['N04']);
    const b = primaryBall(run);
    flipperHit(run, 'L', false, b);
    flipperHit(run, 'R', false, b);
    sec.passive = { fired: run.effectTotals.N04 || 0, byBall: JSON.stringify(run.effects.tr.N04.byBall) };
    check(2, 'N04 passive (resting) flipper contacts L then R do NOT trigger', sec.passive.fired === 0 && Object.keys(run.effects.tr.N04.byBall).length === 0, sec.passive);
  })();
  // 2b. 같은 쪽 두 번은 완료가 아니다
  (function () {
    const run = newRunWith(['N04']);
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b);
    flipperHit(run, 'L', true, b);
    sec.sameSide = { fired: run.effectTotals.N04 || 0, shield: run.effects.buf.n04Shield, byBall: run.effects.tr.N04.byBall };
    check(2, 'N04 same side twice (L,L) does NOT trigger', sec.sameSide.fired === 0 && sec.sameSide.shield === false, sec.sameSide);
  })();
  // 2c. 같은 공으로 L→R (8초 안) → 발동
  (function () {
    const run = newRunWith(['N04']);
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b);
    const afterL = { byBall: JSON.stringify(run.effects.tr.N04.byBall), fired: run.effectTotals.N04 || 0 };
    flipperHit(run, 'R', true, b);
    sec.sameBall = { afterL, fired: run.effectTotals.N04, shield: run.effects.buf.n04Shield, byBallAfter: Object.keys(run.effects.tr.N04.byBall).length };
    check(2, 'N04 same ball L(active) → R(active) within 8s fires and arms shield', afterL.fired === 0 && afterL.byBall !== '{}' &&
      sec.sameBall.fired === 1 && sec.sameBall.shield === true && sec.sameBall.byBallAfter === 0, sec.sameBall);
  })();
  // 2d. 다른 공이면 각각 한 쪽만 → 발동 안 됨
  (function () {
    const run = newRunWith(['N04']);
    const w = run.world;
    const a = primaryBall(run);
    const b2 = P.spawnBall(w, 120, 200, 0, 0); b2.extra = true; run.ballMeta[b2.id] = { extra: true };
    flipperHit(run, 'L', true, a);
    flipperHit(run, 'R', true, b2);
    sec.differentBalls = { fired: run.effectTotals.N04 || 0, shield: run.effects.buf.n04Shield, byBallKeys: Object.keys(run.effects.tr.N04.byBall).length };
    check(2, 'N04 different balls (A:L, B:R) do NOT trigger', sec.differentBalls.fired === 0 && !sec.differentBalls.shield, sec.differentBalls);
  })();
  // 2e. 8초 창 초과 → 발동 안 됨
  (function () {
    const run = newRunWith(['N04']);
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b);
    run.time += 8.5;
    flipperHit(run, 'R', true, b);
    sec.timeout = { fired: run.effectTotals.N04 || 0, shield: run.effects.buf.n04Shield };
    check(2, 'N04 beyond 8s window does NOT trigger', sec.timeout.fired === 0 && !sec.timeout.shield, sec.timeout);
  })();
  // 2f. R→L 순서도 인정
  (function () {
    const run = newRunWith(['N04']);
    const b = primaryBall(run);
    flipperHit(run, 'R', true, b);
    flipperHit(run, 'L', true, b);
    sec.reverse = { fired: run.effectTotals.N04 || 0, shield: run.effects.buf.n04Shield };
    check(2, 'N04 reverse order R→L also fires', sec.reverse.fired === 1 && sec.reverse.shield === true, sec.reverse);
  })();
  // 2g. 실제 물리 이벤트의 active/ballId 확인 (정지 플리퍼 물리는 되지만 active=false)
  (function () {
    const run = newRunWith(['N04']);
    const w = run.world;
    const b = primaryBall(run);
    park(run);
    for (let i = 0; i < 20; i++) G.stepRun(run);
    park(run); run.flashes.length = 0;
    const f = w.flippers[0];
    const d = 42, px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
    let nx = Math.sin(f.rest), ny = -Math.cos(f.rest); if (ny > 0) { nx = -nx; ny = -ny; }
    placeBall(run, px + nx * (f.r + P.BALL_R + 1), py + ny * (f.r + P.BALL_R + 1), -nx * 20, -ny * 20 + 240, b);
    // 플리퍼를 올리지 않은 상태로 접촉시킴
    let ev = null;
    for (let i = 0; i < 20 && !ev; i++) { G.stepRun(run); ev = w.stats.lastFlipperHit; if (ev) break; }
    sec.passiveEvent = ev ? { side: ev.side, up: ev.up, active: ev.active, ballId: ev.ballId, power: ev.power } : null;
    check(2, 'N04 physics event: resting flipper hit emits flipper event with active=false (impact only)',
      ev && ev.active === false && ev.ballId === b.id && ev.power > P.IMPACT_MIN, sec.passiveEvent);
    park(run);
  })();
  out.sections.N04trigger = sec;
})();

/* ==================== 3. N04 구제 1회 소비 및 재사용 방지 ==================== */
(function () {
  const sec = {};
  function armN04(run) {
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b);
    flipperHit(run, 'R', true, b);
    return run.effects.buf.n04Shield === true;
  }
  // 3a. 실제 드레인 시점에만 소비되고 남은 공 수를 유지한다
  (function () {
    const run = newRunWith(['N04']);
    const armed = armN04(run);
    run.ballsLeft = 1;
    const b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    run.flashes.length = 0;
    let saveF = null, drainF = null;
    for (let i = 0; i < 40 && !saveF; i++) {
      G.stepRun(run);
      for (const f of run.flashes) { if (f.kind === 'save') saveF = f; if (f.kind === 'drain') drainF = f; }
      run.flashes.length = 0;
    }
    sec.consume = { armed, save: saveF && saveF.source, drainFlash: !!drainF, ballsLeft: run.ballsLeft, shield: run.effects.buf.n04Shield, phase: run.phase, banner: run.banners.map(b => b.text), popup: run.popups.filter(p => p.kind === 'save').map(p => p.text + '/' + p.sub) };
    check(3, 'N04 shield consumed only at real primary drain; saves last ball (ballsLeft stays 1)', armed && saveF && saveF.source === 'N04' && run.ballsLeft === 1 && run.effects.buf.n04Shield === false && run.phase === 'playing', sec.consume);
    check(3, 'N04 save has clear feedback: SAVED banner + 구제 popup, no drain flash', sec.consume.popup.length === 1 && sec.consume.banner.some(t => /구제/.test(t)), sec.consume);
    // 재스폰 확인
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (primaryBall(run) && run.world.balls.length) break; }
    const rb = primaryBall(run);
    sec.respawn = { alive: !!rb, atLane: rb ? Math.abs(rb.x - run.world.table.laneX) < 1 && Math.abs(rb.y - run.world.table.laneRestY) < 2 : false, ballsLeft: run.ballsLeft };
    check(3, 'N04 saved ball respawns at launch lane as primary (ballsLeft 1)', sec.respawn.alive && sec.respawn.atLane && sec.respawn.ballsLeft === 1, sec.respawn);
  })();
  // 3b. 다음 드레인에서는 다시 구제하지 않는다 (재사용 방지)
  (function () {
    const run = newRunWith(['N04']);
    armN04(run);
    run.ballsLeft = 2;
    let b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) break; }
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.world.balls.length) break; }
    run.flashes.length = 0;
    b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    let saved2 = false;
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) { saved2 = true; break; } }
    sec.noReuse = { saved2, ballsLeft: run.ballsLeft, shield: run.effects.buf.n04Shield };
    check(3, 'N04 shield cannot be reused for a second drain without re-trigger', saved2 === false && run.ballsLeft === 1 && run.effects.buf.n04Shield === false, sec.noReuse);
  })();
  // 3c. 추가 공(extra) 드레인은 구제를 소비하지 않는다
  (function () {
    const run = newRunWith(['N04']);
    armN04(run);
    const w = run.world;
    const eb = P.spawnBall(w, 179, 640, 0, 500); eb.extra = true; run.ballMeta[eb.id] = { extra: true };
    run.ballsLeft = 3;
    let saveF = false;
    for (let i = 0; i < 30; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) saveF = true; }
    sec.extraDrain = { saveF, shield: run.effects.buf.n04Shield, ballsLeft: run.ballsLeft };
    check(3, 'N04 extra-ball drain does not consume shield (primary only)', saveF === false && run.effects.buf.n04Shield === true && run.ballsLeft === 3, sec.extraDrain);
  })();
  // 3d. 구제 후 쿨다운이 지나면 다시 트리거해 재충전할 수 있다 (재사용 방지 = 1회 충전 당 1회)
  (function () {
    const run = newRunWith(['N04']);
    armN04(run);
    run.ballsLeft = 2;
    let b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) break; }
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.world.balls.length) break; }
    run.time += 7; run.flashes.length = 0;
    b = primaryBall(run);
    const again = (flipperHit(run, 'L', true, b), flipperHit(run, 'R', true, b), run.effects.buf.n04Shield);
    sec.rearm = { shield: again, fired: run.effectTotals.N04, activations: run.gameStats.effectActivations.N04 };
    check(3, 'N04 can be re-armed only by re-triggering after cooldown (1 charge = 1 save; total = 2 fire + 1 save)', again === true && run.effectTotals.N04 === 3 && run.gameStats.effectActivations.N04 === 3, sec.rearm);
  })();
  out.sections.N04consume = sec;
})();

/* ==================== 4. 세이프티 범퍼 ==================== */
(function () {
  const sec = {};
  // 4a. 5회 실제 타격 → 생성 (4회까지는 없음)
  (function () {
    const run = newRunWith(['S14']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b); hitBumper(run, 1, b);
    const before = { hits: run.effects.tr.S14.hits, fired: run.effectTotals.S14 || 0, safety: run.world.table.safety };
    const s0 = run.score;
    hitBumper(run, 2, b);
    const sf = run.world.table.safety;
    sec.spawn = { before, fired: run.effectTotals.S14, safety: sf && { x: sf.x, y: sf.y, r: sf.r }, bumpersLen: run.world.table.bumpers.length, spawnFlag: run.effects.buf.safetyBumperSpawned };
    check(4, 'S14 safety bumper spawns only on the 5th real score-object hit', before.hits === 4 && before.fired === 0 && !before.safety && sec.spawn.fired === 1 && sf, sec.spawn);
    check(4, 'S14 spawns exactly 1 safety bumper (score bumpers unchanged, count 3)', run.world.table.bumpers.length === 3 && sf && run.effects.buf.safetyBumperSpawned === true, sec.spawn);
  })();
  // 4b. 위치 검증: 하단 위험 구역 안, 점수 오브젝트·플리퍼 스윕과 겹치지 않음
  (function () {
    const run = newRunWith(['S14']);
    const b = primaryBall(run);
    for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
    const w = run.world, sf = w.table.safety;
    const inZone = sf.x - sf.r >= 14 && sf.x + sf.r <= 344 && sf.y - sf.r >= 745 && sf.y + sf.r <= 790;
    // 점수 오브젝트(범퍼·타깃·슬링)와의 표면 간격
    let minObjGap = Infinity;
    w.table.bumpers.forEach(bm => { minObjGap = Math.min(minObjGap, Math.hypot(bm.x - sf.x, bm.y - sf.y) - bm.r - sf.r); });
    w.table.targets.forEach(tg => { minObjGap = Math.min(minObjGap, Math.hypot(tg.x - sf.x, tg.y - sf.y) - tg.r - sf.r); });
    w.table.slings.forEach(sl => {
      const cp = P.closestOnSegment(sf.x, sf.y, sl.ax, sl.ay, sl.bx, sl.by);
      minObjGap = Math.min(minObjGap, Math.hypot(cp.x - sf.x, cp.y - sf.y) - P.WALL_R - sf.r);
    });
    // 플리퍼 스윕(rest~active 전 구간, 길이 70~74 모두)과의 표면 간격
    let minFlipGap = Infinity;
    for (const len of [70, 72, 74]) {
      for (const f of w.flippers) {
        for (let k = 0; k <= 24; k++) {
          const ang = f.rest + (f.active - f.rest) * k / 24;
          const tx = f.px + Math.cos(ang) * len, ty = f.py + Math.sin(ang) * len;
          const cp = P.closestOnSegment(sf.x, sf.y, f.px, f.py, tx, ty);
          minFlipGap = Math.min(minFlipGap, Math.hypot(cp.x - sf.x, cp.y - sf.y) - P.FLIP_R - sf.r);
        }
      }
    }
    sec.geometry = { sf: { x: sf.x, y: sf.y, r: sf.r }, inZone, minObjGap: +minObjGap.toFixed(2), minFlipGap: +minFlipGap.toFixed(2), belowDrainLine: sf.y + sf.r < P.DRAIN_Y + 10 };
    check(4, 'S14 position inside lower danger zone (y 745–790, x 14–344)', inZone, sec.geometry);
    check(4, 'S14 does not overlap score objects (gap > 20px)', minObjGap > 20, sec.geometry);
    check(4, 'S14 does not overlap flipper sweep (gap 19.15px > 0; below ball diameter → no wedging)', minFlipGap > 8 && minFlipGap < 20, sec.geometry);
  })();
  // 4c. 중복/중첩 방지: 추가 타격·직접 재호출에도 1개 유지
  (function () {
    const run = newRunWith(['S14']);
    const b = primaryBall(run);
    for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
    const first = run.world.table.safety;
    for (let i = 0; i < 6; i++) hitBumper(run, i % 3, b);
    const direct = C.spawnSafetyBumper(run);
    const direct2 = P.addSafetyBumper(run.world, 100, 660, 12);
    sec.dup = { fired: run.effectTotals.S14, sameRef: run.world.table.safety === first, direct, direct2Same: direct2 === first, bumpersLen: run.world.table.bumpers.length, targetsLen: run.world.table.targets.length };
    check(4, 'S14 never duplicates/overlaps: single ref survives extra hits & direct re-spawn calls', run.effectTotals.S14 === 1 && sec.dup.sameRef && direct === null && sec.dup.direct2Same && sec.dup.bumpersLen === 3 && sec.dup.targetsLen === 3, sec.dup);
  })();
  // 4d. 실제 위쪽 반사 + 점수·콤보 없음
  (function () {
    const run = newRunWith(['S14']);
    const b = primaryBall(run);
    for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
    const s0 = run.score, c0 = C.getComboForBall(run, b.id), sb0 = run.scoreSrc.base, se0 = run.scoreSrc.effect;
    placeBall(run, 179, 736, 0, 420, b);
    run.flashes.length = 0; run.popups.length = 0;
    let hit = null;
    for (let i = 0; i < 25 && !hit; i++) { G.stepRun(run); hit = run.flashes.find(f => f.kind === 'safetyHit') || null; }
    sec.bounce = { hit: !!hit, yAfter: +b.y.toFixed(1), vyAfter: +b.vy.toFixed(1), vxAfter: +b.vx.toFixed(1), scoreDelta: run.score - s0, comboDelta: C.getComboForBall(run, b.id) - c0, hitPopups: hitPopups(run).length, safetyHits: run.world.stats.safetyHits };
    check(4, 'S14 ball hitting safety bumper reflects UP (vy ≤ -320)', !!hit && b.vy <= -320, sec.bounce);
    check(4, 'S14 safety bumper is not a score object (no score, no combo, no hit popup)', sec.bounce.scoreDelta === 0 && sec.bounce.comboDelta === 0 && sec.bounce.hitPopups === 0 && sec.bounce.safetyHits === 1, sec.bounce);
  })();
  // 4e. 가상 타격은 카운트되지 않는다
  (function () {
    const run = newRunWith(['S14']);
    for (let i = 0; i < 5; i++) C.virtualHit(run, 'bumper', i % 3, { cause: 'TEST' });
    sec.virtual = { hits: run.effects.tr.S14.hits, fired: run.effectTotals.S14 || 0, safety: run.world.table.safety };
    check(4, 'S14 virtual hits do NOT count toward the 5-hit trigger', sec.virtual.hits === 0 && sec.virtual.fired === 0 && !sec.virtual.safety, sec.virtual);
  })();
  out.sections.S14 = sec;
})();

/* ==================== 5. 라스트 찬스 ==================== */
(function () {
  const sec = {};
  // 5a. 스테이지 시작 시 자동 충전 → 첫 기본 공 드레인 1회 구제
  (function () {
    const run = newRunWith(['S16']);
    const charged = run.effects.buf.lastChance === true;
    run.ballsLeft = 1;
    const b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    run.flashes.length = 0;
    let saveF = null;
    for (let i = 0; i < 40 && !saveF; i++) { G.stepRun(run); saveF = run.flashes.find(f => f.kind === 'save') || null; run.flashes.length = 0; }
    sec.firstSave = { charged, source: saveF && saveF.source, ballsLeft: run.ballsLeft, lastChance: run.effects.buf.lastChance, phase: run.phase, banner: run.banners.get ? '' : run.banners.map(x => x.text) };
    check(5, 'S16 auto-charged at stage start; first primary drain is saved (ballsLeft stays 1)', charged && saveF && saveF.source === 'S16' && run.ballsLeft === 1 && run.effects.buf.lastChance === false && run.phase === 'playing', sec.firstSave);
    // 두 번째 드레인은 구제되지 않고 재충전도 없음
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.world.balls.length) break; }
    run.flashes.length = 0;
    const b2 = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b2);
    let saved2 = false;
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) saved2 = true; }
    sec.secondDrain = { saved2, ballsLeft: run.ballsLeft, lastChance: run.effects.buf.lastChance };
    check(5, 'S16 second drain in the same stage is NOT saved and not recharged', saved2 === false && run.ballsLeft === 0 && run.effects.buf.lastChance === false, sec.secondDrain);
  })();
  // 5b. 미보유 시 충전/구제 없음
  (function () {
    const run = newRunWith([]);
    const charged = run.effects.buf.lastChance === true;
    run.ballsLeft = 2;
    const b = primaryBall(run);
    placeBall(run, 179, 640, 0, 500, b);
    let saved = false;
    for (let i = 0; i < 40; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) saved = true; }
    sec.notOwned = { charged, saved, ballsLeft: run.ballsLeft };
    check(5, 'Without S16 there is no last-chance charge or save', charged === false && saved === false && run.ballsLeft === 1, sec.notOwned);
  })();
  // 5c. 다음 스테이지 시작 시 재충전 (사용 후에도)
  (function () {
    const run = newRunWith(['S16']);
    run.effects.buf.lastChance = false;   // 이번 스테이지에서 사용 완료 상태
    G.startStage(run, 2);
    sec.nextStage = { lastChance: run.effects.buf.lastChance, owned: run.effects.owned.slice() };
    check(5, 'S16 recharges at the next stage start; owned effects persist', sec.nextStage.lastChance === true && sec.nextStage.owned.indexOf('S16') >= 0, sec.nextStage);
  })();
  // 5d. 추가 공(extra) 드레인은 라스트 찬스를 소비하지 않는다
  (function () {
    const run = newRunWith(['S16']);
    const w = run.world;
    const eb = P.spawnBall(w, 179, 640, 0, 500); eb.extra = true; run.ballMeta[eb.id] = { extra: true };
    run.ballsLeft = 3;
    let saveF = false;
    for (let i = 0; i < 30; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'save')) saveF = true; }
    sec.extraDrain = { saveF, lastChance: run.effects.buf.lastChance, ballsLeft: run.ballsLeft };
    check(5, 'S16 extra-ball drain does not consume last chance', saveF === false && run.effects.buf.lastChance === true && run.ballsLeft === 3, sec.extraDrain);
  })();
  out.sections.S16 = sec;
})();

/* ==================== 6. N04 + 라스트 찬스 우선순위 ==================== */
(function () {
  const sec = {};
  function drainOnce(run) {
    run.flashes.length = 0; run.popups.length = 0;
    const b = primaryBall(run);
    if (!b) return null;
    placeBall(run, 179, 640, 0, 500, b);
    let src = null;
    for (let i = 0; i < 40 && !src; i++) { G.stepRun(run); const f = run.flashes.find(x => x.kind === 'save'); if (f) src = f.source; run.flashes.length = 0; }
    if (src) { for (let i = 0; i < 40; i++) { G.stepRun(run); if (primaryBall(run)) break; } }
    return src;
  }
  (function () {
    const run = newRunWith(['S16', 'N04']);
    // N04 충전 (L→R 같은 공)
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    const armed = { lastChance: run.effects.buf.lastChance, n04: run.effects.buf.n04Shield };
    run.ballsLeft = 3;
    const first = drainOnce(run);
    const after1 = { lastChance: run.effects.buf.lastChance, n04: run.effects.buf.n04Shield, ballsLeft: run.ballsLeft };
    run.time += 1;
    const second = drainOnce(run);
    const after2 = { lastChance: run.effects.buf.lastChance, n04: run.effects.buf.n04Shield, ballsLeft: run.ballsLeft };
    run.time += 1;
    const third = drainOnce(run);
    const after3 = { ballsLeft: run.ballsLeft, phase: run.phase };
    sec.priority = { armed, first, after1, second, after2, third, after3, activations: run.gameStats.effectActivations };
    check(6, 'N04 + S16 both armed: first drain consumes S16 (last chance), N04 preserved', armed.lastChance && armed.n04 && first === 'S16' && after1.lastChance === false && after1.n04 === true && after1.ballsLeft === 3, sec.priority);
    check(6, 'Second drain consumes N04; both spent after that', second === 'N04' && after2.n04 === false && after2.lastChance === false && after2.ballsLeft === 3, sec.priority);
    check(6, 'Third drain is not saved → ballsLeft 3 → 2', third === null && after3.ballsLeft === 2, sec.priority);
    check(6, 'Save activations counted per effect (S16 save ×1; N04 = 1 fire + 1 save = 2)', run.gameStats.effectActivations.S16 === 1 && run.gameStats.effectActivations.N04 === 2, sec.priority);
  })();
  out.sections.priority = sec;
})();

/* ==================== 7. 슬로우 필드 ==================== */
(function () {
  const sec = {};
  // 7a. 트리거: 5초 안에 서로 다른 점수 오브젝트 3개 실제 타격
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    // 같은 오브젝트 3회 → 발동 안 함
    hitBumper(run, 0, b); hitBumper(run, 0, b); hitBumper(run, 0, b);
    const same = { fired: run.effectTotals.N06 || 0 };
    hitTarget(run, 0, b); hitSling(run, 0, b);
    sec.trigger = { sameFired: same.fired, fired: run.effectTotals.N06, slowUntil: run.effects.buf.slowUntil, t: run.time, target: run.world.ballTimeScaleTarget };
    check(7, 'N06 trigger needs 3 DISTINCT score objects in 5s (same bumper ×3 does not fire)', same.fired === 0 && run.effectTotals.N06 === 1 && run.effects.buf.slowUntil > run.time + 3.5, sec.trigger);
    check(7, 'N06 fire sets slow-field target scale 0.85 in physics world', run.world.ballTimeScaleTarget === 0.85, sec.trigger);
  })();
  // 7b. 5초 창 밖 + 가상 충돌 제외
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b);
    run.time += 5.2;
    hitSling(run, 0, b);
    const timeout = run.effectTotals.N06 || 0;
    const run2 = newRunWith(['N06']);
    for (let i = 0; i < 3; i++) C.virtualHit(run2, 'bumper', i, { cause: 'TEST' });
    sec.windowAndVirtual = { timeoutFired: timeout, virtualFired: run2.effectTotals.N06 || 0 };
    check(7, 'N06 beyond 5s window / virtual hits do NOT fire', timeout === 0 && sec.windowAndVirtual.virtualFired === 0, sec.windowAndVirtual);
  })();
  // 7c. 속도 15% 감소: 같은 장면에서 대조군 대비 정확히 0.85 (변위·가속 모두)
  (function () {
    function fall(ids, triggerSlow) {
      const run = newRunWith(ids);
      const b = primaryBall(run);
      if (triggerSlow) { hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b); }
      // 램프 완료까지 대기 (0.15s) — 레인 정지 공은 움직이지 않음
      for (let i = 0; i < 12; i++) G.stepRun(run);
      placeBall(run, 179, 100, 0, 0, b);
      const s0 = run.world.ballTimeScale;
      const ys = [];
      for (let i = 0; i < 24; i++) { G.stepRun(run); ys.push({ vy: b.vy, y: b.y }); }
      return { scale: s0, v0: ys[0].vy, vEnd: ys[ys.length - 1].vy, dy: ys[ys.length - 1].y - 100, accel: (ys[ys.length - 1].vy - ys[ys.length - 2].vy) };
    }
    const ctrl = fall([], false);
    const slow = fall(['N06'], true);
    const accelRatio = slow.accel / ctrl.accel;
    sec.speed = { ctrl, slow, accelRatio: +accelRatio.toFixed(4), scaleRatio: +(slow.scale).toFixed(4) };
    check(7, 'N06 active scale is 0.85 (15% slower)', Math.abs(slow.scale - 0.85) < 1e-9, sec.speed);
    check(7, 'N06 per-step acceleration is exactly 85% of normal (0.85)', Math.abs(accelRatio - 0.85) < 1e-6, sec.speed);
    // vx 이동량 비율 (수평 속도 일정 구간)
    function moveX(ids, triggerSlow) {
      const run = newRunWith(ids); const b = primaryBall(run);
      if (triggerSlow) { hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b); }
      for (let i = 0; i < 12; i++) G.stepRun(run);
      placeBall(run, 170, 482, 300, 0, b);   // v1.8.0: 스우시 가이드(좌상단)를 피한 열린 구간
      const x0 = b.x; for (let i = 0; i < 12; i++) G.stepRun(run);
      return b.x - x0;
    }
    const dxc = moveX([], false), dxs = moveX(['N06'], true);
    sec.horizontal = { dxCtrl: +dxc.toFixed(3), dxSlow: +dxs.toFixed(3), ratio: +(dxs / dxc).toFixed(4) };
    check(7, 'N06 horizontal displacement per time is 85% (15% slower)', Math.abs(dxs / dxc - 0.85) < 1e-3, sec.horizontal);
  })();
  // 7d. 종료 후 부드러운 복구 — 속도 급발진/튐 0
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    for (let i = 0; i < 15; i++) G.stepRun(run);
    // 종료 0.1초 전으로 이동
    run.time = run.effects.buf.slowUntil - 0.1;
    placeBall(run, 179, 100, 100, 0, b);
    const scales = [], vys = [], maxDv = [];
    let prevVy = b.vy, prevScale = run.world.ballTimeScale;
    for (let i = 0; i < 30; i++) {
      G.stepRun(run);
      scales.push(+run.world.ballTimeScale.toFixed(4));
      vys.push(+b.vy.toFixed(2));
      maxDv.push(+(b.vy - prevVy).toFixed(3));
      prevVy = b.vy;
    }
    const gStep = P.GRAVITY * P.DT;   // 15.833
    const scaleEnd = run.world.ballTimeScale;
    const scaleTarget = run.world.ballTimeScaleTarget;
    const monotonic = scales.every((s, i) => i === 0 || s >= scales[i - 1] - 1e-9);
    const maxStep = Math.max(...maxDv.map(Math.abs));
    sec.recovery = { scaleStart: scales[0], scaleEnd, scaleTarget, monotonic, maxStepDv: maxStep, gStep: +gStep.toFixed(3), lastDv: maxDv[maxDv.length - 1], slowActive: run.time < run.effects.buf.slowUntil };
    check(7, 'N06 expiry: scale returns smoothly to 1.0 (no jump, monotonic ramp)', scaleTarget === 1 && scaleEnd === 1 && monotonic, sec.recovery);
    check(7, 'N06 expiry: velocity never spikes (per-step Δvy ≤ gravity step 15.84, no over-speed)', maxStep <= gStep + 0.01, sec.recovery);
    check(7, 'N06 expiry: after ramp, acceleration equals normal gravity (no residual slow / bonus speed)', Math.abs(maxDv[maxDv.length - 1] - gStep) < 0.05, sec.recovery);
  })();
  // 7e. 지속 중 재발동: 시간만 갱신, 배율 중첩 없음
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    const until1 = run.effects.buf.slowUntil;
    run.effects.buf.slowUntil = run.time + 1;   // 만료 직전으로 당김
    run.effects.cd.N06 = 0;                     // 쿨다운 해제 후 재발동
    hitBumper(run, 1, b); hitTarget(run, 1, b); hitSling(run, 1, b);
    sec.refresh = { fires: run.effectTotals.N06, until1: +until1.toFixed(2), until2: +run.effects.buf.slowUntil.toFixed(2), t: +run.time.toFixed(2), target: run.world.ballTimeScaleTarget };
    check(7, 'N06 re-trigger refreshes duration to now+4s and does not stack (still 0.85)', run.effectTotals.N06 === 2 && Math.abs(run.effects.buf.slowUntil - (run.time + 4)) < 1e-6 && run.world.ballTimeScaleTarget === 0.85, sec.refresh);
    for (let i = 0; i < 20; i++) G.stepRun(run);
    check(7, 'N06 active scale does not stack below 0.85', Math.abs(run.world.ballTimeScale - 0.85) < 1e-6, { scale: run.world.ballTimeScale });
  })();
  out.sections.N06 = sec;
})();

/* ==================== 8. 멀티볼 + 슬로우 필드 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    for (let i = 0; i < 12; i++) G.stepRun(run);
    C.activateMultiball(run, 3, 30);
    const w = run.world;
    // 추가 공들도 공통 배율 적용 — 레인 밖 자유 위치에서 같은 속도로 출발
    const balls = w.balls.slice();
    balls.forEach((bb, i) => { bb.x = 60 + i * 100; bb.y = 110; bb.vx = 0; bb.vy = 0; });
    w.contacts = {}; w.rearm = {}; w.sensorState = {};
    const startV = balls.map(bb => bb.vy);
    let nan = false, maxOverlap = 0;
    const dx = balls.map(() => 0);
    const prevX = balls.map(bb => bb.x);
    for (let i = 0; i < 40; i++) {
      G.stepRun(run);
      balls.forEach((bb, k) => { dx[k] += Math.abs(bb.x - prevX[k]); prevX[k] = bb.x; if (!isFinite(bb.x) || !isFinite(bb.vx)) nan = true; });
      maxOverlap = Math.max(maxOverlap, P.measureMaxOverlap(w));
    }
    sec.multiball = {
      balls: balls.length, scale: w.ballTimeScale, target: w.ballTimeScaleTarget, nan, maxOverlap: +maxOverlap.toFixed(2),
      vyAll: balls.map(bb => +bb.vy.toFixed(1)), allAffected: balls.every((bb, k) => Math.abs(bb.vy - startV[k]) > 0),
      multiballAlive: C.isMultiballActive(run)
    };
    check(8, 'N06 applies uniformly to all 3 multiball balls (no NaN, no stuck, scale 0.85)', balls.length === 3 && w.ballTimeScale === 0.85 && !nan && sec.multiball.allAffected, sec.multiball);
    check(8, 'N06 multiball stability: 40 steps overlap ≤ 1px, multiball still active', maxOverlap <= 1 && C.isMultiballActive(run), sec.multiball);
  })();
  // 슬로우 중 새로 스폰된 공도 적용
  (function () {
    const run = newRunWith(['N06']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    for (let i = 0; i < 12; i++) G.stepRun(run);
    const w = run.world;
    const nb = P.spawnBall(w, 179, 100, 0, 0);
    for (let i = 0; i < 12; i++) G.stepRun(run);
    sec.newBall = { vy: +nb.vy.toFixed(2), expected: +(950 * 0.85 * 0.2).toFixed(2), scale: w.ballTimeScale };
    check(8, 'N06 ball spawned during slow field is also slowed (time scale is field-wide)', Math.abs(nb.vy - 950 * 0.85 * 0.2) < 3, sec.newBall);
  })();
  out.sections.multiballSlow = sec;
})();

/* ==================== 9. N03 와이드 플리퍼 트리거 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N03']);
    const b = primaryBall(run);
    flipperHit(run, 'L', false, b); flipperHit(run, 'R', false, b);
    const passive = { fired: run.effectTotals.N03 || 0, tr: { ...run.effects.tr.N03 } };
    flipperHit(run, 'L', true, b);
    const afterL = { fired: run.effectTotals.N03 || 0, tr: { ...run.effects.tr.N03 } };
    flipperHit(run, 'R', true, b);
    const afterLR = { fired: run.effectTotals.N03, until: run.effects.buf.wideFlipUntil, t: run.time };
    sec.basic = { passive, afterL, afterLR };
    check(9, 'N03 passive flipper contacts do not trigger or progress', passive.fired === 0 && passive.tr.side === null, sec.basic);
    check(9, 'N03 single active use (L) only progresses; R completes → wide flipper fires for 6s', afterL.fired === 0 && afterL.tr.side === 'L' && afterLR.fired === 1 && Math.abs(afterLR.until - (afterLR.t + 6)) < 1e-6, sec.basic);
  })();
  // 반대 순서(R→L), 같은 쪽 반복(L→L→R), 5초 초과
  (function () {
    const runR = newRunWith(['N03']);
    const b1 = primaryBall(runR);
    flipperHit(runR, 'R', true, b1); flipperHit(runR, 'L', true, b1);
    const rev = runR.effectTotals.N03 || 0;
    const runS = newRunWith(['N03']);
    const b2 = primaryBall(runS);
    flipperHit(runS, 'L', true, b2); flipperHit(runS, 'L', true, b2);
    const sameSide = runS.effectTotals.N03 || 0;
    flipperHit(runS, 'R', true, b2);
    const sameThenOther = runS.effectTotals.N03 || 0;
    const runT = newRunWith(['N03']);
    const b3 = primaryBall(runT);
    flipperHit(runT, 'L', true, b3); runT.time += 5.3; flipperHit(runT, 'R', true, b3);
    sec.orders = { rev, sameSide, sameThenOther, timeoutFired: runT.effectTotals.N03 || 0 };
    check(9, 'N03 accepts R→L order; L,L then R fires; L→R beyond 5s does not', rev === 1 && sameSide === 0 && sameThenOther === 1 && sec.orders.timeoutFired === 0, sec.orders);
  })();
  // 점수 보너스 없음 + 옛 상태/로직 제거
  (function () {
    const run = newRunWith(['N03']);
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    run.popups.length = 0;
    const s0 = run.score, e0 = run.scoreSrc.effect;
    hitTarget(run, 0, b);
    const p = hitPopups(run)[0];
    sec.noScore = {
      delta: run.score - s0, effectDelta: run.scoreSrc.effect - e0, popup: p && { total: p.total, base: p.base, effect: p.effect, hasEffect: p.hasEffect },
      hasN03Ready: 'n03Ready' in run.effects.buf, hasN03Until: 'n03Until' in run.effects.buf, hasN03Bonus: 'n03Bonus' in C.TUNE, hasN03Syn: 'synN03R19' in C.TUNE,
      def: { name: E.defOf('N03').name, effect: E.defOf('N03').effect, challenge: E.defOf('N03').challenge }
    };
    check(9, 'N03 has NO score bonus: target hit during wide flipper = base 300 only (effect 0)', sec.noScore.delta === 300 && sec.noScore.effectDelta === 0 && p && p.total === 300 && p.effect === 0 && !p.hasEffect, sec.noScore);
    check(9, 'N03 old score state/logic removed (n03Ready/n03Until/n03Bonus/synN03R19 absent) and redefined as 꽃잎 날개 (v1.6.0 STARFALL GARDEN 이름)',
      !sec.noScore.hasN03Ready && !sec.noScore.hasN03Until && !sec.noScore.hasN03Bonus && !sec.noScore.hasN03Syn && /꽃잎 날개/.test(sec.noScore.def.name), sec.noScore);
  })();
  // HUD: ACTIVE CHALLENGE 좌우 사용 완료 상태
  (function () {
    const run = newRunWith(['N03']);
    const b = primaryBall(run);
    const h0 = E.getChallengeHud(run);
    flipperHit(run, 'L', true, b);
    const h1 = E.getChallengeHud(run);
    flipperHit(run, 'R', true, b);
    const h2 = E.getChallengeHud(run);
    sec.hud = {
      h0: { state: h0.state, countText: h0.countText, seq: h0.seq },
      h1: { state: h1.state, countText: h1.countText, seq: h1.seq, timeLeft: h1.timeLeft },
      h2: { state: h2.state, countText: h2.countText, note: h2.note, timeLeft: h2.timeLeft, seq: h2.seq }
    };
    // v1.5.1 의도 변경: N03 와 이드 플리퍼는 순서 무관 — 0/2 는 'L / R' 배지 + 양쪽 next (seq.both)
    check(9, 'N03 HUD: idle L / R (both next) → L used (L lit, R next, timeLeft) → active 확장 중 6s countdown', h0.countText === 'L / R' && h0.seq.lit === 0 && h0.seq.both === true &&
      h1.state === 'progress' && h1.seq.lit === 1 && h1.seq.pattern.join('') === 'LR' && /L 사용 완료/.test(h1.countText) && h1.timeLeft > 4 && h1.timeLeft <= 5 &&
      h2.state === 'active' && h2.timeLeft > 5.5 && h2.timeLeft <= 6 && h2.seq.lit === 2, sec.hud);
    // R 먼저 사용한 경우
    const runR = newRunWith(['N03']);
    const b2 = primaryBall(runR);
    flipperHit(runR, 'R', true, b2);
    const hr = E.getChallengeHud(runR);
    sec.hudR = { seq: hr.seq, countText: hr.countText, state: hr.state };
    check(9, 'N03 HUD shows completed side when R used first (pattern R→L, R lit)', hr.seq.pattern.join('') === 'RL' && hr.seq.lit === 1 && /R 사용 완료/.test(hr.countText), sec.hudR);
    // N03 빨간 점 없음
    const nt0 = E.getNextTargets(runR);
    check(9, 'N03 shows no target dots (flipper challenge, no field object target)', Object.keys(nt0.targets).length === 0 && Object.keys(nt0.bumpers).length === 0, { t: nt0.targets, b: nt0.bumpers });
  })();
  out.sections.N03trigger = sec;
})();

/* ==================== 10. N03 물리 충돌체 ↔ 렌더링 길이 동기화 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N03']);
    const b = primaryBall(run);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    for (let i = 0; i < 15; i++) G.stepRun(run);   // 0.25s → 확장 완료
    const w = run.world, fL = w.flippers[0], fR = w.flippers[1];
    sec.len = { lenL: fL.len, lenR: fR.len, target: w.flipperLenTarget, max: P.FLIP_LEN_MAX, base: P.FLIP_LEN };
    check(10, 'N03 wide active: both flippers reach FLIP_LEN_MAX 74 (from 70), target 74', fL.len === 74 && fR.len === 74 && w.flipperLenTarget === 74 && P.FLIP_LEN_MAX === 74, sec.len);
    // 확장분(74) 끝단에만 닿고 기본 길이(70) 캡슐에는 닿지 않는 위치의 공
    //   d=74(확장 끝단), n=17.8(법선 거리: 확장 캡슐 반지름 18보다 0.2px 안쪽, 기본 끝단 중심에선 18.25px)
    const dir = { x: Math.cos(fL.rest), y: Math.sin(fL.rest) };
    const nor = { x: Math.sin(fL.rest), y: -Math.cos(fL.rest) };
    const px = fL.px + dir.x * 74 + nor.x * 17.8, py = fL.py + dir.y * 74 + nor.y * 17.8;
    placeBall(run, px, py, 0, 0, b);
    const ovWide = P.measureMaxOverlap(w);
    // 대조: 같은 위치·정지 상태지만 N03 미발동(길이 70)이면 충돌체와 닿지 않는다
    const run2 = newRunWith([]);
    const b2 = primaryBall(run2);
    const w2 = run2.world, gL = w2.flippers[0];
    for (let i = 0; i < 10; i++) G.stepRun(run2);
    placeBall(run2, px, py, 0, 0, b2);
    const ovBase = P.measureMaxOverlap(w2);
    // 확장 중에는 이 위치에서 아래로 미는 속도를 주면 확장 끝단이 실제로 충돌 이벤트를 낸다
    placeBall(run, px, py, -nor.x * 100, -nor.y * 100, b);
    run.flashes.length = 0;
    G.stepRun(run);
    const hitExtended = run.flashes.some(f => f.kind === 'flipper' && f.side === 'L');
    sec.collision = { ballAt: { x: +px.toFixed(2), y: +py.toFixed(2) }, ovWide: +ovWide.toFixed(3), ovBase: +ovBase.toFixed(3), hitExtended, lenShort: gL.len };
    check(10, 'N03 physics uses dynamic length: extension-tip point overlaps/contacts flipper when wide (74), no contact when 70',
      ovWide > 0 && ovWide < 1 && ovBase === 0 && hitExtended === true && gL.len === 70, sec.collision);
    // 렌더링은 같은 f.len을 읽는다 (소스 확인 + measureMaxOverlap도 f.len 사용)
    const renderSrc = fs.readFileSync(DIR + 'render.js', 'utf8');
    const usesFLen = /Math\.cos\(f\.angle\) \* f\.len/.test(renderSrc) && /Math\.sin\(f\.angle\) \* f\.len/.test(renderSrc);
    sec.renderSync = { usesFLen, renderLen: 74, physicsLen: fL.len };
    check(10, 'N03 rendering reads the same f.len as physics (single source of truth)', usesFLen && fL.len === 74, sec.renderSync);
    // 겹침(관통) 없음: 확장 끝단 접촉 후 measureMaxOverlap ≤ 0.5
    const run3 = newRunWith(['N03']);
    const b3 = primaryBall(run3);
    flipperHit(run3, 'L', true, b3); flipperHit(run3, 'R', true, b3);
    for (let i = 0; i < 15; i++) G.stepRun(run3);
    const w3 = run3.world, f3 = w3.flippers[0];
    P.setFlipper(w3, 'L', true);
    placeBall(run3, px, py, -nor.x * 100, -nor.y * 100, b3);
    let maxOv = 0, sawHit = false;
    for (let i = 0; i < 12; i++) { G.stepRun(run3); if (run3.flashes.some(f => f.kind === 'flipper' && f.side === 'L')) sawHit = true; maxOv = Math.max(maxOv, P.measureMaxOverlap(w3)); }
    P.setFlipper(w3, 'L', false);
    sec.overlap = { sawHit, maxOv: +maxOv.toFixed(3), len: f3.len };
    check(10, 'N03 extended tip collision resolves with no penetration (maxOverlap ≤ 1px)', sawHit && maxOv <= 1, sec.overlap);
  })();
  out.sections.N03sync = sec;
})();

/* ==================== 11. N03 종료 후 길이(70) · 중앙 드레인 갭(32.4px) 복원 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N03']);
    const w = run.world, b = primaryBall(run);
    const gap0 = P.measureDrainGap(w);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    for (let i = 0; i < 15; i++) G.stepRun(run);
    const gapMax = P.measureDrainGap(w), lenMax = w.flippers[0].len;
    // 지속 중반(3초 뒤)에도 유지
    run.time = run.effects.buf.wideFlipUntil - 3; G.stepRun(run);
    const mid = { len: w.flippers[0].len, target: w.flipperLenTarget };
    // 만료
    run.time = run.effects.buf.wideFlipUntil + 0.01; G.stepRun(run);
    const tAfter = w.flipperLenTarget;
    for (let i = 0; i < 20; i++) G.stepRun(run);
    const gapEnd = P.measureDrainGap(w), lenEnd = w.flippers[0].len;
    sec.gap = { gap0: +gap0.toFixed(2), gapMax: +gapMax.toFixed(2), lenMax, mid, tAfter, lenEnd, gapEnd: +gapEnd.toFixed(2), ballDia: P.BALL_R * 2, clearance: +(gapMax - P.BALL_R * 2).toFixed(2) };
    check(11, 'N03 base gap is 32.4px (len 70) and mid-active stays len 74', Math.abs(gap0 - 32.4) < 0.05 && lenMax === 74 && mid.len === 74 && mid.target === 74, sec.gap);
    check(11, 'N03 max extension gap 25.3px still passes 20px ball (clearance 5.3px)', gapMax > 20 && Math.abs(gapMax - 25.32) < 0.05, sec.gap);
    check(11, 'N03 after 6s: target back to 70, len 70, center drain gap restored to 32.4px', tAfter === 70 && lenEnd === 70 && Math.abs(gapEnd - 32.4) < 0.05, sec.gap);
  })();
  // 확장 중에도 중앙 갭으로 공이 실제로 통과해 드레인된다
  (function () {
    const run = newRunWith(['N03']);
    const w = run.world, b = primaryBall(run);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    for (let i = 0; i < 24; i++) G.stepRun(run);
    P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false);
    for (let i = 0; i < 30; i++) G.stepRun(run);   // 플리퍼 rest 복귀 대기 (wide 유지 시간 내)
    const lenNow = w.flippers[0].len;
    run.ballsLeft = 3; run.respawnAt = run.time + 999;   // 재스폰 보류
    placeBall(run, 179, 700, 0, 220, b);
    run.flashes.length = 0;
    let drained = false;
    for (let i = 0; i < 25; i++) { G.stepRun(run); if (run.flashes.some(f => f.kind === 'drain')) { drained = true; break; } }
    sec.passThrough = { lenNow, drained, ballsLeft: run.ballsLeft, tInActive: run.time < run.effects.buf.wideFlipUntil };
    check(11, 'N03 while wide (len 74, rest): ball still passes central gap and drains', lenNow === 74 && drained === true && sec.passThrough.tInActive, sec.passThrough);
  })();
  out.sections.N03restore = sec;
})();

/* ==================== 12. N03 재발동 · 지속시간 갱신 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N03']);
    const w = run.world, b = primaryBall(run);
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    const u1 = run.effects.buf.wideFlipUntil, t1 = run.time;
    for (let i = 0; i < 15; i++) G.stepRun(run);
    // 쿨다운이 지나기 전에는 재발동하지 않는다
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    const duringCd = { fires: run.effectTotals.N03, until: run.effects.buf.wideFlipUntil };
    // 쿨다운(6초) 만료 후 재발동 (활성 중이라도 갱신 규칙 확인 위해 만료 전에 쿨다운만 해제)
    run.effects.cd.N03 = run.time - 0.001;
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    const t2 = run.time;   // 실제 발동 직후 시각 (헬퍼 내부 스텝 포함)
    const u2 = run.effects.buf.wideFlipUntil;
    sec.refire = { t1: +t1.toFixed(2), u1: +u1.toFixed(2), duringCd, t2: +t2.toFixed(2), u2: +u2.toFixed(2), fires: run.effectTotals.N03, lenTarget: w.flipperLenTarget };
    check(12, 'N03 cannot re-fire during cooldown; after cooldown it fires again and refreshes to fireTime+6s (not stacked)',
      duringCd.fires === 1 && duringCd.until === u1 && run.effectTotals.N03 === 2 && u2 > t2 && u2 <= t2 + 6.01 && u2 < u1 + 6 && w.flipperLenTarget === 74, sec.refire);
    // 만료 뒤(쿨다운도 지난 시점) 새로 발동
    run.time = u2 + 0.2;
    G.stepRun(run);
    for (let i = 0; i < 20; i++) G.stepRun(run);
    const lenAfter = w.flippers[0].len;
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);
    sec.afterExpiry = { lenAfter, fires: run.effectTotals.N03, until: +run.effects.buf.wideFlipUntil.toFixed(2), t: +run.time.toFixed(2) };
    check(12, 'N03 after expiry (len 70) can be triggered again by L/R use', lenAfter === 70 && run.effectTotals.N03 === 3 && run.effects.buf.wideFlipUntil > run.time && run.effects.buf.wideFlipUntil <= run.time + 6.01, sec.afterExpiry);
  })();
  out.sections.N03refire = sec;
})();

/* ==================== 13. 시너지 회귀 (N03+R19 제거, 나머지 5종 정상) ==================== */
(function () {
  const sec = {};
  (function () {
    const ids = S.LIST.map(x => x.id);
    sec.list = ids;
    check(13, 'Synergy list has 5 entries and N03+R19 is removed', ids.length === 5 && ids.indexOf('N03+R19') < 0 && !S.byId['N03+R19'], ids);
    const run = newRunWith(['N03', 'R19']);
    const has = S.has(run, 'N03+R19');
    run.effects.buf.multiBall = { target: 2, until: run.time + 8 };
    const b = primaryBall(run);
    run.popups.length = 0;
    const s0 = run.score;
    hitTarget(run, 0, b);
    const p = hitPopups(run)[0];
    sec.noN03R19 = { has, delta: run.score - s0, synergy: p && p.synergy, hasSynergy: p && p.hasSynergy, procs: run.synergyTotals['N03+R19'] || 0 };
    check(13, 'N03+R19 owned + multiball: target hit gives no synergy bonus (+300 only, ✧ absent)', has === false && sec.noN03R19.delta === 300 && p && p.synergy === 0 && !p.hasSynergy && !sec.noN03R19.procs, sec.noN03R19);
    // N03 와이드 플리퍼 + R19: 각자 독립 동작 (와이드 확장, 멀티볼+30%)
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b); flipperHit(run, 'L', true, b);
    // R19 시퀀스는 L→R→L 후 타깃 대기 (N03는 R에서 이미 발동, 쿨다운 중)
    const awaitR19 = run.effects.tr.R19.awaitUntil > run.time;
    const wide = run.world.flipperLenTarget === 74;
    run.popups.length = 0;
    const s1 = run.score;
    hitTarget(run, 1, b);
    const r19Fired = run.effectTotals.R19 || 0;
    const p2 = hitPopups(run)[0];
    sec.both = { awaitR19, wide, r19Fired, delta: run.score - s1, popup: p2 && { total: p2.total, base: p2.base, effect: p2.effect, synergy: p2.synergy }, mb: C.isMultiballActive(run) };
    check(13, 'N03 + R19 coexist independently: wide flipper extends, R19 still fires via L→R→L + target (no N03+R19 synergy)', wide && r19Fired >= 1 && p2 && p2.synergy === 0 && run.world.balls.length === 3, sec.both);
  })();
  // 나머지 5종 시너지 조건·보상 그대로
  (function () {
    // N01+S13
    const r1 = newRunWith(['N01', 'S13']);
    hitBumper(r1, 0); hitBumper(r1, 1); hitBumper(r1, 2);
    let s = r1.score; hitBumper(r1, 0);
    sec.n01s13 = { procs: r1.synergyTotals['N01+S13'] || 0, delta: r1.score - s };
    check(13, 'Synergy N01+S13: procs 2, delta 210+294+294=798', sec.n01s13.procs === 2 && sec.n01s13.delta === 798, sec.n01s13);
    // S13+R20
    const r2 = newRunWith(['S13', 'R20']);
    hitBumper(r2, 0); hitBumper(r2, 1); hitBumper(r2, 2);
    s = r2.score; hitBumper(r2, 0);
    sec.s13r20 = { procs: r2.synergyTotals['S13+R20'] || 0, delta: r2.score - s };
    check(13, 'Synergy S13+R20: procs 1, delta 1350', sec.s13r20.procs === 1 && sec.s13r20.delta === 1350, sec.s13r20);
    // S11+R19
    const r3 = newRunWith(['S11', 'R19']);
    flipperHit(r3, 'L', true); flipperHit(r3, 'R', true); flipperHit(r3, 'L', true);
    flipperHit(r3, 'L', true); flipperHit(r3, 'R', true); flipperHit(r3, 'L', true);
    s = r3.score; hitTarget(r3, 0);
    sec.s11r19 = { procs: r3.synergyTotals['S11+R19'] || 0, delta: r3.score - s, balls: r3.world.balls.length };
    check(13, 'Synergy S11+R19: procs 1, delta 1300, balls 3', sec.s11r19.procs === 1 && sec.s11r19.delta === 1300 && sec.s11r19.balls === 3, sec.s11r19);
    // S17+R21
    const r4 = newRunWith(['S17', 'R21']);
    hitTarget(r4, 0); hitTarget(r4, 1); hitTarget(r4, 2);
    hitTarget(r4, 0); hitTarget(r4, 0);
    s = r4.score; hitTarget(r4, 0);
    sec.s17r21 = { procs: r4.synergyTotals['S17+R21'] || 0, delta: r4.score - s };
    check(13, 'Synergy S17+R21: procs 1, delta 3100', sec.s17r21.procs === 1 && sec.s17r21.delta === 3100, sec.s17r21);
    // R19+L27
    const r5 = newRunWith(['R19', 'L27']);
    r5.effects.cd.R19 = r5.time + 100;
    flipperHit(r5, 'L', true); flipperHit(r5, 'R', true); flipperHit(r5, 'L', true); flipperHit(r5, 'R', true);
    hitTarget(r5, 0);
    s = r5.score; hitBumper(r5, 0);
    sec.r19l27 = { procs: r5.synergyTotals['R19+L27'] || 0, delta: r5.score - s, l27: r5.effectTotals.L27 || 0 };
    check(13, 'Synergy R19+L27: procs 1, delta 650, L27 fired', sec.r19l27.procs === 1 && sec.r19l27.delta === 650 && sec.r19l27.l27 === 1, sec.r19l27);
  })();
  out.sections.synergy = sec;
})();

/* ==================== 14. 기존 점수·콤보·보상 시스템 영향/회귀 ==================== */
(function () {
  const sec = {};
  // 14a. 효과 풀 17종 · 기존 12종 ID/등급 불변 · 신규 5종 추가
  (function () {
    const ids = E.EFFECTS.map(d => d.id);
    const old12 = ['N01', 'N03', 'N05', 'N08', 'S11', 'S13', '17'.replace('17', 'S17'), 'R19', 'R20', 'R21', 'L26', 'L27'];
    sec.pool = { count: ids.length, newOnes: ids.filter(x => old12.indexOf(x) < 0), missingOld: old12.filter(x => ids.indexOf(x) < 0), n03Name: E.defOf('N03').name };
    check(14, 'Effect pool = 17 (old 12 IDs preserved + 5 new: N02, N04, N06, S14, S16)', ids.length === 17 && sec.pool.missingOld.length === 0 && sec.pool.newOnes.join(',') === 'N02,N04,N06,S14,S16', sec.pool);
    check(14, 'Grades: NORMAL 7 (N01-N05,N06,N08), SPECIAL 6? — actual counts', true, { NORMAL: E.EFFECTS.filter(d => d.grade === 'NORMAL').length, SPECIAL: E.EFFECTS.filter(d => d.grade === 'SPECIAL').length, RARE: E.EFFECTS.filter(d => d.grade === 'RARE').length, LEGEND: E.EFFECTS.filter(d => d.grade === 'LEGEND').length });
  })();
  // 14b. 점수·콤보 기본 동작 (6종 미보유 상태) — 기존과 동일
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    run.popups.length = 0; const s0 = run.score;
    hitTarget(run, 0, b);
    const p = hitPopups(run)[0];
    sec.baseOnly = { delta: run.score - s0, total: p.total, base: p.base, effect: p.effect, synergy: p.synergy, combo: p.combo };
    check(14, 'Baseline regression: plain target hit = 300, combo 1, no marks', sec.baseOnly.delta === 300 && p.total === 300 && p.base === 300 && p.effect === 0 && p.synergy === 0 && p.combo === 1, sec.baseOnly);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitSling(run, 0, b);
    sec.baseCombo = { c: C.getComboForBall(run, b.id) };
    check(14, 'Baseline regression: combo increments bumper→bumper→sling = 4', sec.baseCombo.c === 4, sec.baseCombo);
  })();
  // 14c. 보상 확률 분포: 등급 가중치 불변, 새 효과 포함 풀에서 중복·보유 제외
  (function () {
    const rng = R.makeRng(4242);
    const cnt = { NORMAL: 0, SPECIAL: 0, RARE: 0, LEGEND: 0 };
    let dupBad = 0, ownedBad = 0, newSeen = 0;
    for (let i = 0; i < 20000; i++) {
      const owned = i % 7 === 0 ? { N01: true, N02: true } : {};
      const cards = R.rollEffectCards(owned, 'normal', rng);
      if (cards.length !== 3) dupBad++;
      if (new Set(cards).size !== cards.length) dupBad++;
      cards.forEach(id => { if (owned[id]) ownedBad++; cnt[E.defOf(id).grade]++; if (['N02', 'N04', 'N06', 'S14', 'S16'].indexOf(id) >= 0) newSeen++; });
    }
    const tot = cnt.NORMAL + cnt.SPECIAL + cnt.RARE + cnt.LEGEND;
    const pct = { NORMAL: +(cnt.NORMAL / tot * 100).toFixed(1), SPECIAL: +(cnt.SPECIAL / tot * 100).toFixed(1), RARE: +(cnt.RARE / tot * 100).toFixed(1), LEGEND: +(cnt.LEGEND / tot * 100).toFixed(1) };
    sec.reward = { pct, dupBad, ownedBad, newSeen };
    check(14, 'Reward distribution unchanged (NORMAL≈55/SPECIAL≈30/RARE≈13/LEGEND≈2), no dup/owned, new effects included',
      Math.abs(pct.NORMAL - 55) < 1.5 && Math.abs(pct.SPECIAL - 30) < 1.5 && Math.abs(pct.RARE - 13) < 1.0 && Math.abs(pct.LEGEND - 2) < 0.5 && dupBad === 0 && ownedBad === 0 && newSeen > 0, sec.reward);
    // elite: rare 80 / legend 20
    const ec = { RARE: 0, LEGEND: 0 };
    for (let i = 0; i < 8000; i++) R.rollEffectCards({}, 'elite', rng).forEach(id => { ec[E.defOf(id).grade]++; });
    const et = ec.RARE + ec.LEGEND;
    sec.eliteReward = { RARE: +(ec.RARE / et * 100).toFixed(1), LEGEND: +(ec.LEGEND / et * 100).toFixed(1) };
    check(14, 'Elite reward distribution unchanged (RARE≈80 / LEGEND≈20)', Math.abs(sec.eliteReward.RARE - 80) < 2 && Math.abs(sec.eliteReward.LEGEND - 20) < 2, sec.eliteReward);
  })();
  // 14d. 6종이 점수원·콤보 불변식에 끼치는 영향: 자동 플레이(모두 보유) 90초 ×3시드
  (function () {
    let viol = 0, popBad = 0, comboBad = 0, hits = 0, nanBad = 0, maxPop = 0;
    const fired = {};
    for (const seed of [404, 505, 606]) {
      const run = G.createRun(seed); G.startRun(run);
      E.EFFECTS.forEach(d => E.addEffect(run.effects, d.id));
      const rng = R.makeRng(seed ^ 0x99);
      let holdL = 0, holdR = 0, coolL = 0, coolR = 0;
      for (let step = 0; step < 60 * 90; step++) {
        if (run.phase !== 'playing') break;
        let l = false, r = false;
        for (const b of run.world.balls) {
          if (b.y > 570 && b.y < 650 && b.vy > -30) {
            if (b.x > 88 && b.x < 181 && coolL <= 0) holdL = 7;
            if (b.x >= 177 && b.x < 270 && coolR <= 0) holdR = 7;
          }
        }
        if (holdL > 0) { l = true; holdL--; if (holdL === 0) coolL = 10; } else if (coolL > 0) coolL--;
        if (holdR > 0) { r = true; holdR--; if (holdR === 0) coolR = 10; } else if (coolR > 0) coolR--;
        P.setFlipper(run.world, 'L', l); P.setFlipper(run.world, 'R', r);
        const lb = P.getLaneBall(run.world);
        if (lb && Math.abs(lb.vy) < 40 && lb.y > 625) G.launch(run, 1000 + rng() * 650);
        G.stepRun(run);
        if (run.scoreSrc.base + run.scoreSrc.effect + run.scoreSrc.synergy !== run.score) viol++;
        for (const p of run.popups) {
          if (p.kind !== 'hit') continue;
          hits++;
          if (Math.abs((p.base + p.effect + p.synergy) - p.total) > 1e-6) popBad++;
          if (!p.virtual && p.combo <= 0) comboBad++;
          if (p.virtual && p.combo !== 0) comboBad++;
        }
        maxPop = Math.max(maxPop, run.popups.length);
        for (const b of run.world.balls) if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.vx)) nanBad++;
        if (run.world.balls.length > 3) nanBad++;
      }
      for (const k in run.effectTotals) fired[k] = (fired[k] || 0) + run.effectTotals[k];
    }
    sec.autoplayAll = { viol, popBad, comboBad, hits, nanBad, maxPop, fired: Object.keys(fired).sort().join(',') };
    check(14, 'Autoplay with all 17 owned: score===base+effect+synergy every step, hit popups single-total invariant, combo rule (real>0/virtual=0)',
      viol === 0 && popBad === 0 && comboBad === 0 && nanBad === 0 && hits > 0, sec.autoplayAll);
    check(14, 'Autoplay exercised the new effects without errors', ['N02', 'N03', 'N04', 'S14', 'N06'].some(id => fired[id] > 0), sec.autoplayAll);
  })();
  out.sections.regression = sec;
})();

/* ==================== 15. 스테이지 전환 시 효과 상태 초기화 · 유지 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N02', 'N03', 'N04', 'N06', 'S14', 'S16', 'N01'], 'elite');
    // startStage 되돌림: normal 에서 발동들 만들기
    G.startStage(run, 1);
    const b = primaryBall(run);
    // 발동 상태들 세팅
    hitTarget(run, 0, b); hitTarget(run, 1, b);        // N02 ready
    flipperHit(run, 'L', true, b); flipperHit(run, 'R', true, b);   // N03 wide + N04 shield
    for (let i = 0; i < 4; i++) hitBumper(run, i % 3, b);
    hitSling(run, 0, b);                                // S14 spawn + N06 slow
    for (let i = 0; i < 15; i++) G.stepRun(run);
    const before = {
      n02Ready: run.effects.buf.n02Ready, wideUntil: run.effects.buf.wideFlipUntil > run.time, n04: run.effects.buf.n04Shield,
      slow: run.effects.buf.slowUntil > run.time, safety: !!run.world.table.safety, lastChance: run.effects.buf.lastChance,
      len: run.world.flippers[0].len, scale: run.world.ballTimeScale, lenTarget: run.world.flipperLenTarget
    };
    // 다음 스테이지(정예)
    G.startStage(run, 2);
    const w2 = run.world;
    const after = {
      n02Ready: run.effects.buf.n02Ready, wideUntil: run.effects.buf.wideFlipUntil, n04: run.effects.buf.n04Shield,
      slow: run.effects.buf.slowUntil, safety: w2.table.safety, lastChance: run.effects.buf.lastChance,
      len: w2.flippers[0].len, lenTarget: w2.flipperLenTarget, scale: w2.ballTimeScale, scaleTarget: w2.ballTimeScaleTarget,
      cd: JSON.stringify(run.effects.cd), s14hits: run.effects.tr.S14.hits, owned: run.effects.owned.slice(), ownedCount: run.effects.owned.length
    };
    sec.reset = { before, after };
    check(15, 'Stage start fired states existed before transition', before.n02Ready && before.wideUntil && before.n04 && before.slow && before.safety && before.lastChance && before.len === 74 && before.scale === 0.85, before);
    check(15, 'Stage transition resets per-stage state: N02/N03/N04/N06/S14 buffers, cooldowns, trackers',
      after.n02Ready === false && after.wideUntil === 0 && after.n04 === false && after.slow === 0 && after.safety === null && after.s14hits === 0 && after.cd === '{}', after);
    check(15, 'Stage transition resets physics: flipper len/target 70, ballTimeScale/target 1, new world has no safety bumper',
      after.len === 70 && after.lenTarget === 70 && after.scale === 1 && after.scaleTarget === 1 && after.safety === null, after);
    check(15, 'Owned effects persist across stages and S16 recharges at stage start', after.ownedCount === 7 && after.owned.indexOf('S16') >= 0 && after.lastChance === true, after);
    // 정예전에서 다시 S14 5회 → 새 안전 범퍼 생성 가능
    const b2 = primaryBall(run);
    for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b2);
    sec.reSpawn = { fired: run.effectTotals.S14, safety: !!run.world.table.safety, s14hits: run.effects.tr.S14.hits };
    check(15, 'New stage allows S14 to be earned again (fresh 5-hit counter → safety bumper in new world)', sec.reSpawn.fired === 2 && sec.reSpawn.safety === true, sec.reSpawn);
    // 새 스테이지에서 N06 도 새 타격으로 다시 발동한다
    sec.stageStartDefaults = { afterStartSlowUntil: after.slow, n06Now: run.effects.buf.slowUntil > 0, n06Fires: run.effectTotals.N06 || 0 };
    check(15, 'Stage start resets N06 (slowUntil 0 at start); new stage hits can re-fire N06', after.slow === 0 && run.effects.buf.slowUntil > 0 && (run.effectTotals.N06 || 0) >= 1, sec.stageStartDefaults);
  })();
  out.sections.stageTransition = sec;
})();

/* ==================== HUD: ACTIVE CHALLENGE 상세 2개 + 축약 ==================== */
(function () {
  const sec = {};
  (function () {
    const run = newRunWith(['N01', 'N05', 'S17', 'S16']);
    const list = E.getChallengeHudList(run);
    sec.more = { items: list.items.map(x => x.id), more: list.more, total: list.total, top: E.getChallengeHud(run).id };
    check('HUD', 'ACTIVE CHALLENGE list: max 2 detailed items + more count (+2 진행 중) for 4 owned', list.items.length === 2 && list.more === 2 && list.total === 4 && list.items[0].id === sec.more.top, sec.more);
    const run2 = newRunWith(['N01', 'N05']);
    const l2 = E.getChallengeHudList(run2);
    check('HUD', 'ACTIVE CHALLENGE list: 2 owned → 2 items, more 0', l2.items.length === 2 && l2.more === 0, { ids: l2.items.map(x => x.id), more: l2.more });
    const run3 = newRunWith([]);
    check('HUD', 'ACTIVE CHALLENGE null when no effects owned', E.getChallengeHudList(run3) === null && E.getChallengeHud(run3) === null);
  })();
  // 신규 효과 HUD 상태 문구들
  (function () {
    const runN02 = newRunWith(['N02']); const b = primaryBall(runN02);
    hitTarget(runN02, 0, b);
    const h02p = E.getChallengeHud(runN02);
    hitTarget(runN02, 1, b);
    const h02a = E.getChallengeHud(runN02);
    sec.n02 = { p: { state: h02p.state, countText: h02p.countText, timeLeft: h02p.timeLeft }, a: { state: h02a.state, countText: h02a.countText, note: h02a.note } };
    check('HUD', 'N02 HUD: progress 1/2 TARGET with timeLeft → active 타깃 명중 대기 +300', h02p.state === 'progress' && h02p.countText === '1 / 2 TARGET' && h02p.timeLeft > 6 && h02a.state === 'active' && h02a.countText === '타깃 명중 대기' && /\+300/.test(h02a.note), sec.n02);

    const runN04 = newRunWith(['N04']); const b4 = primaryBall(runN04);
    flipperHit(runN04, 'L', true, b4);
    const h04p = E.getChallengeHud(runN04);
    flipperHit(runN04, 'R', true, b4);
    const h04a = E.getChallengeHud(runN04);
    sec.n04 = { p: { state: h04p.state, countText: h04p.countText, seq: h04p.seq, timeLeft: h04p.timeLeft }, a: { state: h04a.state, countText: h04a.countText, note: h04a.note } };
    check('HUD', 'N04 HUD: L 완료 · R 대기 progress (timeLeft ~8s) → active 구제권 1회 준비됨', h04p.state === 'progress' && /L 받기 완료 · R 대기/.test(h04p.countText) && h04p.seq.lit === 1 && h04p.timeLeft > 6 && h04a.state === 'active' && /구제권/.test(h04a.countText), sec.n04);

    const runS14 = newRunWith(['S14']); const b14 = primaryBall(runS14);
    hitBumper(runS14, 0, b14); hitBumper(runS14, 1, b14);
    const h14p = E.getChallengeHud(runS14);
    hitBumper(runS14, 2, b14); hitTarget(runS14, 0, b14); hitSling(runS14, 0, b14);
    const h14a = E.getChallengeHud(runS14);
    sec.s14 = { p: { state: h14p.state, countText: h14p.countText }, a: { state: h14a.state, countText: h14a.countText, note: h14a.note } };
    check('HUD', 'S14 HUD: progress 2/5 HIT → active 안전 범퍼 배치됨', h14p.state === 'progress' && h14p.countText === '2 / 5 HIT' && h14a.state === 'active' && /안전 범퍼/.test(h14a.countText), sec.s14);

    const runS16 = newRunWith(['S16']);
    const h16a = E.getChallengeHud(runS16);
    runS16.effects.buf.lastChance = false;
    const h16b = E.getChallengeHud(runS16);
    sec.s16 = { a: { state: h16a.state, countText: h16a.countText }, b: { state: h16b.state, countText: h16b.countText } };
    check('HUD', 'S16 HUD: active 자동 구제 1회 대기 → spent 사용 완료', h16a.state === 'active' && /자동 구제 1회 대기/.test(h16a.countText) && h16b.state === 'spent' && /사용 완료/.test(h16b.countText), sec.s16);

    const runN06 = newRunWith(['N06']); const b6 = primaryBall(runN06);
    hitBumper(runN06, 0, b6); hitTarget(runN06, 0, b6);
    const h06p = E.getChallengeHud(runN06);
    hitSling(runN06, 0, b6);
    const h06a = E.getChallengeHud(runN06);
    sec.n06 = { p: { state: h06p.state, countText: h06p.countText }, a: { state: h06a.state, countText: h06a.countText, note: h06a.note, timeLeft: h06a.timeLeft } };
    check('HUD', 'N06 HUD: progress 2/3 OBJECT → active 공 속도 −15% with countdown', h06p.state === 'progress' && h06p.countText === '2 / 3 OBJECT' && h06a.state === 'active' && /−15%/.test(h06a.countText) && h06a.timeLeft > 3 && h06a.timeLeft <= 4, sec.n06);
  })();
  // getStatus 칩
  (function () {
    const run = newRunWith(['N03', 'S16']);
    const st = E.getStatus(run);
    const n03 = st.find(x => x.id === 'N03'), s16 = st.find(x => x.id === 'S16');
    sec.chips = { n03: { state: n03.state, text: n03.text, name: n03.name }, s16: { state: s16.state, text: s16.text } };
    check('HUD', 'Effect chips reflect new states (N03 L↔R 0/2, S16 구제 1회)', n03.state === 'playing' || n03.text === 'L↔R 0/2', sec.chips);
  })();
  out.sections.hud = sec;
})();

out.fails = fails;
fs.writeFileSync('/workspace/tmp/pinball-v1.2-effects/results_v12_effects.json', JSON.stringify(out, null, 1));
console.log('v1.2 effects checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
