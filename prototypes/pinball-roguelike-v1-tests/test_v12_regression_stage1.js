/* ============================================================================
 * 핀볼 로그라이크 v1.1 — 1단계 물리 구조 자동 테스트 (Node v22, DOM 없음)
 *  1. 중앙 드레인 갭 26~38px + 대칭
 *  2. 중앙 직진 드레인 / 플리퍼 작동 세이브
 *  3. 좌우 아웃레인(드레인) / 인레인(플리퍼 복귀) 경로 + 경로 분기
 *  4. 정지 플리퍼 접촉은 순서 도전(N03·S11·R19·L27)에 0, 작동 플리퍼는 인정
 *  5. 발사 레인 원웨이 게이트 (스폰 개방 → 발사 진입 → 폐쇄 → 역진입 차단 → 재스폰 개방)
 *  6. 기존 물리 회귀 (원본 physics_test 9항목 불변식)
 * ========================================================================== */
const fs = require('fs'), vm = require('vm'), path = require('path');
const { P, C, E, S, R, G } = require('./load.js');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function drainFlashes(run) { return run.flashes.splice(0, run.flashes.length); }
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
function newRunWith(ids) {
  const run = G.createRun(5000 + Math.floor(Math.random() * 1000));
  G.startRun(run);
  (ids || []).forEach(id => E.addEffect(run.effects, id));
  return run;
}

/* ───────────── 1. 갭 ───────────── */
(function () {
  const w = P.createWorld();
  function tip(f) { return { x: f.px + Math.cos(f.rest) * f.len, y: f.py + Math.sin(f.rest) * f.len }; }
  const tl = tip(w.flippers[0]), tr = tip(w.flippers[1]);
  const dist = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const gap = dist - 2 * P.FLIP_R;
  const midX = (tl.x + tr.x) / 2;
  out.sections.gap = { tipL: tl, tipR: tr, centerDist: dist, surfaceGap: gap, midX, pivots: [w.flippers[0].px, w.flippers[1].px] };
  check('gap.surfaceGap 26~38px', gap >= 26 && gap <= 38, gap);
  check('gap.symmetric about field center x=179', Math.abs(midX - 179) < 0.01, midX);
  check('gap.pivots symmetric (L+R=358)', Math.abs((w.flippers[0].px + w.flippers[1].px) - 358) < 1e-9);
  check('gap.tips at same height', Math.abs(tl.y - tr.y) < 1e-9);
  // 공 지름(20)보다 넓어 공이 통과 가능
  check('gap.wider than ball diameter', gap > P.BALL_R * 2, { gap, ballD: P.BALL_R * 2 });
})();

/* ───────────── 2. 중앙 드레인 & 세이브 ───────────── */
function dropCenter(x0, y0, flipAtY, side, both) {
  const w = P.createWorld();
  const b = P.spawnBall(w, x0, y0, 0, 0);
  let flipped = false, flipStep = -1, flipEventActive = null, minVyAfterFlip = 999, drainStep = -1;
  let postFlipDrains = 0;
  for (let i = 0; i < 200; i++) {
    if (!flipped && flipAtY != null && w.balls.length && w.balls[0].y >= flipAtY) {
      if (both) { P.setFlipper(w, 'L', true); P.setFlipper(w, 'R', true); } else P.setFlipper(w, side, true);
      flipped = true; flipStep = i;
    }
    P.step(w, P.DT);
    if (flipped) {
      for (const ev of w.events) if (ev.type === 'flipper' && (flipEventActive == null || ev.active)) flipEventActive = ev.active;
      if (w.balls.length) minVyAfterFlip = Math.min(minVyAfterFlip, w.balls[0].vy);
    }
    if (w.stats.drains > 0 && drainStep < 0) drainStep = i;
    if (flipped && drainStep >= 0) postFlipDrains = 1;
  }
  return { drains: w.stats.drains, flipperHits: w.stats.flipperHits, flipped, flipStep, minVyAfterFlip, postFlipDrains, drainStep };
}
(function () {
  const res = {};
  for (const x of [179, 176, 182]) {
    const r = dropCenter(x, 660, null, null, false);
    res['x' + x] = r;
    check('centerDrain.x=' + x + ' drains without flipper touch', r.drains === 1 && r.flipperHits === 0, r);
  }
  // 세이브: 공이 갭 쪽(왼/오른 플리퍼 끝 부근)으로 떨어질 때 플리퍼 작동 → 위로 튕겨 살아남음
  for (const [side, x0] of [['L', 170], ['R', 188]]) {
    let saved = false, detail = null;
    for (const atY of [706, 712, 718, 724]) {
      const r = dropCenter(x0, 660, atY, side, false);
      const aliveAfter = r.drainStep < 0 || r.drainStep > r.flipStep + 45;
      if (r.flipperHits >= 1 && r.minVyAfterFlip < -100 && aliveAfter) { saved = true; detail = { atY, ...r }; break; }
      detail = detail || { atY, ...r };
    }
    out.sections['save_' + side] = detail;
    check('save.' + side + ' flip saves ball near gap', saved, detail);
  }
  out.sections.center = res;
})();

/* ───────────── 3. 아웃레인 / 인레인 ───────────── */
function dropAt(x0, y0, vx, vy, maxSteps) {
  const w = P.createWorld();
  const b = P.spawnBall(w, x0, y0, vx || 0, vy || 0);
  let drainX = null, drainStep = -1, trace = [];
  for (let i = 0; i < (maxSteps || 360); i++) {
    P.step(w, P.DT);
    for (const ev of w.events) if (ev.type === 'drain' && drainX == null) { drainX = ev.x; drainStep = i; }
    if (w.balls.length && i % 15 === 0) trace.push([Math.round(w.balls[0].x), Math.round(w.balls[0].y)]);
    if (!w.balls.length) break;
  }
  return { drains: w.stats.drains, flipperHits: w.stats.flipperHits, drainX, drainStep, trace };
}
(function () {
  const sec = {};
  // 아웃레인: 외벽 쪽 채널에 들어가면 플리퍼를 못 맞고 드레인
  // v1.3: 아웃레인 레일 40/318 → 통과 폭 22px (공 중심 통과 대역 26~28 / 330~332)
  for (const [name, x, y, vy] of [['L_outlane', 27, 620, 40], ['L_outlane_wall', 27.5, 570, 80],
                                  ['R_outlane', 331, 620, 40], ['R_outlane_wall', 330.5, 570, 80]]) {
    const r = dropAt(x, y, 0, vy);
    sec[name] = r;
    const expX = name[0] === 'L' ? (r.drainX > 20 && r.drainX < 46) : (r.drainX > 312 && r.drainX < 344);
    check('outlane.' + name + ' drains via side channel, no flipper', r.drains === 1 && r.flipperHits === 0 && expX, r);
  }
  // 인레인: 아웃레인 레일 안쪽으로 들어오면 인레인 바닥 레일을 타고 플리퍼에 닿는다
  for (const [name, x] of [['L_inlane', 62], ['L_inlane2', 68], ['R_inlane', 296], ['R_inlane2', 290]]) {
    const r = dropAt(x, 584, 0, 40);
    sec[name] = r;
    check('inlane.' + name + ' returns to flipper (flipper contact)', r.flipperHits >= 1, r);
    // 플리퍼에 닿은 뒤 플리퍼를 작동하지 않으면 플리퍼를 타고 중앙(또는 플리퍼 끝)으로 드레인
    check('inlane.' + name + ' does not drain outlane side', r.drainX != null && r.drainX > 140 && r.drainX < 220, { drainX: r.drainX, flipperHits: r.flipperHits });
  }
  // 인레인 복귀 후 플리퍼 작동 → 발사(위로 튕김)
  (function () {
    let ok = false, detail = null;
    for (const side of ['L', 'R']) {
      const run = newRunWith([]);
      const w = run.world;
      // 레인에 있는 기본 공을 인레인 입구로 옮긴다
      const b = w.balls[0];
      b.x = side === 'L' ? 62 : 296; b.y = 584; b.vx = 0; b.vy = 40; b.still = 0;
      w.contacts = {}; w.rearm = {}; w.sensorState = {};
      let pressed = false, launched = false, minVy = 999;
      for (let i = 0; i < 240 && run.phase === 'playing'; i++) {
        G.stepRun(run);
        const bb = w.balls[0];
        if (!bb) break;
        if (!pressed && w.stats.flipperHits >= 1 && bb.y > 690) {
          P.setFlipper(w, side, true); pressed = true;
        }
        if (pressed) {
          minVy = Math.min(minVy, bb.vy);
          if (bb.vy < -200) launched = true;
          if (i > 0 && w.stats.flipperHits >= 2) break;
        }
      }
      detail = { side, pressed, launched, minVy: Math.round(minVy), flipperHits: w.stats.flipperHits, drains: w.stats.drains };
      if (pressed && launched && w.stats.drains === 0) { ok = true; break; }
    }
    sec.inlane_flip = detail;
    check('inlane.return then active flip launches ball upward', ok, detail);
  })();
  out.sections.lanes = sec;
})();

/* ───────────── 4. 정지 플리퍼 접촉은 순서 조건에 인정하지 않음 ───────────── */
function flipperTap(run, side, active) {
  // 플리퍼 윗면 위에 공을 놓고 아래로 떨어뜨려 플리퍼 이벤트를 만든다
  const w = run.world;
  P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false);
  // 플리퍼 복귀 대기 (레인에 공을 두고)
  placeBall(run, 365, w.table.laneRestY, 0, 0);
  for (let i = 0; i < 26; i++) G.stepRun(run);
  const f = w.flippers[side === 'L' ? 0 : 1];
  const d = 40;
  const px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
  let nx = Math.sin(f.rest), ny = -Math.cos(f.rest);
  if (ny > 0) { nx = -nx; ny = -ny; }
  placeBall(run, px + nx * (f.r + P.BALL_R + 1), py + ny * (f.r + P.BALL_R + 1), -nx * 20, -ny * 20 + 260);
  if (active) P.setFlipper(w, side, true);
  let ev = null;
  for (let i = 0; i < 40 && !ev; i++) {
    G.stepRun(run);
    for (const fl of run.flashes) if (fl.kind === 'flipper' && fl.side === side) ev = fl;
  }
  drainFlashes(run);
  if (active) P.setFlipper(w, side, false);
  placeBall(run, 365, w.table.laneRestY, 0, 0);
  for (let i = 0; i < 20; i++) G.stepRun(run);   // 플리퍼 복귀
  drainFlashes(run);
  return ev;
}
(function () {
  const sec = {};
  // 각 순서 효과: 정지 플리퍼 타격(물리 이벤트는 발생!)은 카운트 0
  // v1.2: N03 와이드 플리퍼는 순서형(seq)이 아니라 '좌·우 각각 실제 사용' 트래커(side) — 정지 접촉은 무시
  (function () {
    const run = newRunWith(['N03']);
    run.effects.cd = {};
    const ev = flipperTap(run, 'L', false);              // 정지 L 히트(물리 이벤트는 발생)
    const sideAfterPassive = run.effects.tr.N03.side;
    const ev2 = flipperTap(run, 'L', true);              // 작동 L
    const sideAfterActive = run.effects.tr.N03.side;
    sec.N03 = { passiveEvent: ev, sideAfterPassive, activeEvent: ev2, sideAfterActive };
    check('passiveFlipper.N03 physical flipper event still fires', !!ev, ev);
    check('passiveFlipper.N03 resting flipper contact does NOT start challenge', sideAfterPassive === null, sideAfterPassive);
    check('passiveFlipper.N03 active (up=true) flipper contact records used side', sideAfterActive === 'L', sideAfterActive);
  })();
  for (const id of ['S11', 'R19', 'L27']) {
    const run = newRunWith([id]);
    run.effects.cd = {};
    // L 정지 히트 → 이벤트는 나지만 seq 0
    const ev = flipperTap(run, 'L', false);
    const seqAfterPassive = run.effects.tr[id].seq;
    const ev2 = flipperTap(run, 'L', true);
    const seqAfterActive = run.effects.tr[id].seq;
    sec[id] = { passiveEvent: ev, seqAfterPassive, activeEvent: ev2, seqAfterActive };
    check('passiveFlipper.' + id + ' physical flipper event still fires', !!ev, ev);
    check('passiveFlipper.' + id + ' resting flipper contact does NOT advance sequence', seqAfterPassive === 0, seqAfterPassive);
    check('passiveFlipper.' + id + ' active (up=true) flipper contact advances sequence', seqAfterActive === 1, seqAfterActive);
  }
  // v1.2 N03: 패시브 R 는 진행을 못 시키고, 작동 R 이 완성해야 함 (와이드 플리퍼 발동)
  (function () {
    const run = newRunWith(['N03']);
    flipperTap(run, 'L', true);
    const side1 = run.effects.tr.N03.side;
    flipperTap(run, 'R', false);            // 정지 R 접촉
    const sideAfterPassiveR = run.effects.tr.N03.side;
    const firedAfterPassive = run.effectTotals.N03 || 0;
    flipperTap(run, 'R', true);             // 작동 R
    const firedAfterActive = (run.effectTotals.N03 || 0) === 1;
    const wide = run.effects.buf.wideFlipUntil > run.time;
    sec.N03_flow = { side1, sideAfterPassiveR, firedAfterPassive, firedAfterActive, wide };
    check('passiveFlipper.N03 active L → side L', side1 === 'L', side1);
    check('passiveFlipper.N03 passive R does not complete', sideAfterPassiveR === 'L' && firedAfterPassive === 0, sec.N03_flow);
    check('passiveFlipper.N03 active R completes → wide flipper fires (6s)', firedAfterActive && wide, sec.N03_flow);
  })();
  // S11: L(active) → R(passive 무시) → L(active) 로는 발동 안 함, L-R-L active 로 발동
  (function () {
    flipperTap; const run = newRunWith(['S11']);
    flipperTap(run, 'L', true);
    flipperTap(run, 'R', false);
    const seqAfterPassiveR = run.effects.tr.S11.seq;
    flipperTap(run, 'L', true);              // 아직 R 이 없었으므로 L 재시작(seq 1)
    const firedEarly = (run.effectTotals.S11 || 0);
    flipperTap(run, 'R', true);
    flipperTap(run, 'L', true);
    const fired = (run.effectTotals.S11 || 0) === 1;
    sec.S11_flow = { seqAfterPassiveR, firedEarly, fired };
    check('passiveFlipper.S11 passive R ignored in L→R→L', seqAfterPassiveR === 1 && firedEarly === 0, sec.S11_flow);
    check('passiveFlipper.S11 all-active L→R→L fires', fired, sec.S11_flow);
  })();
  out.sections.passiveFlipper = sec;
})();

/* ───────────── 5. 발사 레인 원웨이 게이트 ───────────── */
(function () {
  const sec = {};
  const run = G.createRun(77);
  G.startRun(run);
  const w = run.world, gate = w.table.gate;
  check('gate.open on initial spawn', gate.open === true && w.balls.length === 1 && Math.abs(w.balls[0].x - 365) < 1 && Math.abs(w.balls[0].y - w.table.laneRestY) < 1, { open: gate.open, y: w.balls[0].y, laneRestY: w.table.laneRestY });
  const primaryId = w.balls[0].id;

  // 발사: 정상 통과 → 필드 진입 → 게이트 폐쇄 → 역진입 없음
  let closedStep = -1, exitStep = -1, passedGateUp = 0, gateWallHits = 0, reentered = 0, drainStep = -1;
  drainFlashes(run);
  P.firePlunger(w, 1150);
  let gateFlashSeen = { open: false, close: false };
  for (let i = 0; i < 900; i++) {
    G.stepRun(run);
    for (const fl of run.flashes) {
      if (fl.kind === 'gate') { gateFlashSeen[fl.open ? 'open' : 'close'] = true; }
      if (fl.kind === 'wall' && fl.kind === 'gate') gateWallHits++;
    }
    run.flashes.length = 0;
    const bb = w.balls.find(b => b.id === primaryId);
    if (!bb) { if (drainStep < 0) drainStep = i; continue; }
    if (bb.y < 300 && bb.x > 344) passedGateUp++;
    if (closedStep < 0 && !gate.open) closedStep = i;
    if (exitStep < 0 && bb.x < 344) exitStep = i;
    if (closedStep >= 0 && exitStep >= 0 && bb.x > 346 && bb.y > 310 && bb.y < 740) reentered++;
    if (exitStep >= 0 && i > exitStep + 5 && bb.x > 344 && bb.y > 310 && bb.y < 740) reentered++;
  }
  sec.launch = { closedStep, exitStep, passedGateUp, reentered, drainStep, gateFlashSeen, stats: { drains: w.stats.drains, gateOpen: gate.open, ballsLeft: run.ballsLeft } };
  check('gate.launch passes up through open gate into field', exitStep > 0, sec.launch);
  check('gate.closes after ball exits lane', closedStep > 0 && gateFlashSeen.close === true, sec.launch);
  check('gate.ball never re-enters lane while closed', reentered === 0, sec.launch);
  check('gate.launched ball drains in field (drain event)', w.stats.drains >= 1 || drainStep >= 0, sec.launch);

  // 폐쇄된 게이트: 레인 위에서 아래로 재진입 시도 → 필드로 되튕겨 나가 레인에 못 들어감
  (function () {
    const w2 = P.createWorld();
    w2.table.gate.open = false;
    const b = P.spawnBall(w2, 365, 220, 0, 250);
    let entered = false, drainX = null;
    for (let i = 0; i < 300; i++) {
      P.step(w2, P.DT);
      for (const ev of w2.events) if (ev.type === 'drain' && drainX == null) drainX = ev.x;
      if (w2.balls.length) {
        const bb = w2.balls[0];
        if (bb.x > 344 && bb.y > 310) entered = true;
      }
      if (!w2.balls.length) break;
    }
    sec.closedReentry = { entered, drainX, stats: w2.stats.drains };
    check('gate.closed blocks lane re-entry from field', entered === false, sec.closedReentry);
    check('gate.closed redirects ball back into field', drainX != null && drainX < 344, sec.closedReentry);
  })();

  // 다음 기본 공 스폰 → 재개방 → 다시 발사 가능
  (function () {
    // 위 run 에서 기본 공이 드레인되어 새 공이 스폰됐는지 확인(시간이 지났으면 이미 스폰됨)
    let spawned = false;
    for (let i = 0; i < 300 && run.phase === 'playing'; i++) {
      G.stepRun(run);
      if (w.balls.length && w.balls.some(b => { const m = run.ballMeta[b.id]; return m && !m.extra && Math.abs(b.x - 365) < 2 && Math.abs(b.y - w.table.laneRestY) < 2; })) { spawned = true; break; }
    }
    const respawnBall = w.balls.find(b => { const m = run.ballMeta[b.id]; return m && !m.extra; });
    const openAfterRespawn = gate.open === true;
    let exited2 = false, closed2 = false;
    if (respawnBall) {
      P.firePlunger(w, 1150);
      for (let i = 0; i < 120; i++) {
        G.stepRun(run);
        if (!gate.open) closed2 = true;
        const bb = w.balls.find(b => b.id === respawnBall.id);
        if (bb && bb.x < 344) { exited2 = true; break; }
        if (!bb) break;
      }
    }
    sec.respawn = { spawned, openAfterRespawn, exited2, closed2 };
    check('gate.reopens on next primary spawn', spawned && openAfterRespawn, sec.respawn);
    check('gate.second launch works again after reopen', exited2 && closed2, sec.respawn);
  })();
  out.sections.gate = sec;
})();

/* ───────────── 6. 기존 물리 회귀 (원본 physics_test.js 불변식) ───────────── */
(function () {
  try {
    const fixture = path.join(__dirname, 'fixtures', 'physics_test.js');
    const src = fs.readFileSync(fs.existsSync(fixture) ? fixture : '/workspace/tmp/pinball-physics-lab/physics_test.js', 'utf8');
    vm.runInThisContext(src);
    const R2 = JSON.parse(globalThis.__RESULTS);
    const sec = {
      basicDrop: { allFinite: R2.basicDrop.allFinite, maxOverlapPx: R2.basicDrop.maxOverlapPx, outOfBounds: R2.basicDrop.outOfBounds, drains: R2.basicDrop.drains, flipperHits: R2.basicDrop.flipperHits },
      bumper: { angleErrorDeg: R2.bumper.analytic.angleErrorDeg, speedError: R2.bumper.analytic.speedError, maxOverlapPx: R2.bumper.maxOverlapPx, outOfBounds: R2.bumper.outOfBounds, allFinite: R2.bumper.allFinite, stuckInside: R2.bumper.stuckInside },
      flipper: R2.flipper.map(f => ({ name: f.name, hitAtR: f.hitAtR, outSpeed: f.outSpeed, finalY: f.finalY, allFinite: f.allFinite })),
      highSpeed: { firstStepSubsteps: R2.highSpeed.firstStepSubsteps, maxSpeedCap: R2.highSpeed.maxSpeedCap, maxSpeedReached: R2.highSpeed.maxSpeedReached, tunnelsDetected: R2.highSpeed.tunnelsDetected, maxOverlapPx: R2.highSpeed.maxOverlapPx, outOfBounds: R2.highSpeed.outOfBounds, drains: R2.highSpeed.drains, allFinite: R2.highSpeed.allFinite },
      consecutive: { totalBumperHits: R2.consecutive.totalBumperHits, distinctBumpers: R2.consecutive.distinctBumpers, maxOverlapPx: R2.consecutive.maxOverlapPx, allFinite: R2.consecutive.allFinite },
      multiBall: { ballHits: R2.multiBall.ballHits, maxOverlapPx: R2.multiBall.maxOverlapPx, outOfBounds: R2.multiBall.outOfBounds, ballsRemaining: R2.multiBall.ballsRemaining, allFinite: R2.multiBall.allFinite },
      ballBall: { afterVxA: R2.ballBall.afterVxA, afterVxB: R2.ballBall.afterVxB, maxOverlapPx: R2.ballBall.maxOverlapPx },
      speedLimits: { clampAfter1Step: R2.speedLimits.clampAfter1Step, nudges: R2.speedLimits.nudges }
    };
    out.sections.regression = sec;
    check('reg.basicDrop finite/overlap/outOfBounds', R2.basicDrop.allFinite && R2.basicDrop.maxOverlapPx <= 0.05 && R2.basicDrop.outOfBounds === 0, sec.basicDrop);
    check('reg.bumper analytic reflection exact', R2.bumper.analytic.angleErrorDeg < 0.01 && R2.bumper.analytic.speedError < 0.5, sec.bumper);
    check('reg.bumper no overlap/outOfBounds', R2.bumper.maxOverlapPx <= 0.05 && R2.bumper.outOfBounds === 0 && R2.bumper.allFinite && !R2.bumper.stuckInside, sec.bumper);
    check('reg.flipper tip stronger than inner', R2.flipper[2].outSpeed > R2.flipper[1].outSpeed && R2.flipper[1].outSpeed > R2.flipper[0].outSpeed && R2.flipper.every(f => f.allFinite), sec.flipper);
    check('reg.highSpeed CCD no tunnels / no overlap', R2.highSpeed.tunnelsDetected === 0 && R2.highSpeed.maxOverlapPx <= 0.05 && R2.highSpeed.outOfBounds === 0 && R2.highSpeed.allFinite && R2.highSpeed.firstStepSubsteps === 16 && R2.highSpeed.maxSpeedCap === 2200, sec.highSpeed);
    check('reg.consecutive bumpers hit / no overlap', R2.consecutive.totalBumperHits >= 3 && R2.consecutive.distinctBumpers >= 2 && R2.consecutive.maxOverlapPx <= 0.05 && R2.consecutive.allFinite, sec.consecutive);
    check('reg.multiBall no overlap/outOfBounds/finite, balls collide', R2.multiBall.ballHits >= 1 && R2.multiBall.maxOverlapPx <= 0.1 && R2.multiBall.outOfBounds === 0 && R2.multiBall.allFinite, sec.multiBall);
    check('reg.ball-ball equal mass analytic', R2.ballBall.afterVxA === -304 && R2.ballBall.afterVxB === 304, sec.ballBall);
    check('reg.speed clamp', R2.speedLimits.clampAfter1Step === 2200, sec.speedLimits);
    // 저속 정체 넛지: 평평한 테스트 발판 위에 정지 공을 놓으면 1.5초 뒤 넛지
    (function () {
      const w = P.createWorld();
      w.table.segments.push({ ax: 100, ay: 500, bx: 160, by: 500, kind: 'wall', e: 0.1, r: 2 });
      P.spawnBall(w, 130, 486, 0, 0);
      for (let i = 0; i < 120; i++) P.step(w, P.DT);
      sec.stallNudge = { nudges: w.stats.nudges };
      check('reg.stall nudge fires after 1.5s rest', w.stats.nudges >= 1, sec.stallNudge);
    })();
  } catch (e) {
    check('reg.base physics test ran', false, String(e && e.stack || e));
  }
})();

out.fails = fails;
fs.writeFileSync('/workspace/tmp/pinball-v1.2-effects/results_v12_regression_stage1.json', JSON.stringify(out, null, 1));
console.log('v1.2 regression stage1 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
