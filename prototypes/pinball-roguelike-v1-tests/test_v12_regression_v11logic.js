/* ============================================================================
 * 핀볼 로그라이크 v1.1 — 2~6단계 로직 자동 테스트 (콤보·점수 출처·HUD·목표 점·연출)
 * ========================================================================== */
const fs = require('fs');
const { P, C, E, S, R, G } = require('./load.js');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function drainFlashes(run) { return run.flashes.splice(0, run.flashes.length); }
let seedCtr = 2000;
function newRunWith(ids, stageKind) {
  const run = G.createRun(++seedCtr);
  G.startRun(run);
  (ids || []).forEach(id => E.addEffect(run.effects, id));
  if (stageKind === 'elite' || stageKind === 'boss') G.startStage(run, stageKind === 'elite' ? 2 : 3);
  run.goal = 1e9;   // v1.3: 목표 하향(3,000)으로 로직 테스트가 조기 클리어되지 않도록 (B9 는 개별적으로 goal 지정)
  drainFlashes(run);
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
  b.x = w.table.laneX; b.y = w.table.laneRestY; b.vx = 0; b.vy = 0; b.still = 0;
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
  drainFlashes(run);
  const ok = stepUntilFlash(run, f => f.kind === 'bumper' && f.idx === idx && !f.virtual);
  park(run); drainFlashes(run);
  return ok;
}
function hitTarget(run, idx, ball) {
  const w = run.world, t = w.table.targets[idx];
  placeBall(run, t.x, t.y - t.r - P.BALL_R - 4, 0, 800, ball);
  drainFlashes(run);
  const kind = t.kind === 'boss' ? 'bossHit' : 'target';
  const ok = stepUntilFlash(run, f => f.kind === kind && f.idx === idx && !f.virtual);
  park(run); drainFlashes(run);
  return ok;
}
function hitSling(run, idx, ball) {
  const w = run.world, s = w.table.slings[idx];
  const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
  let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
  let nx = dy, ny = -dx;
  if (nx < 0) { nx = -nx; ny = -ny; }
  placeBall(run, mx + nx * (P.WALL_R + P.BALL_R + 4), my + ny * (P.WALL_R + P.BALL_R + 4), -nx * 600, -ny * 600, ball);
  drainFlashes(run);
  const ok = stepUntilFlash(run, f => f.kind === 'sling' && f.idx === idx);
  park(run); drainFlashes(run);
  return ok;
}
function flipperHit(run, side, active) {
  const w = run.world;
  P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false);
  park(run);
  for (let i = 0; i < 24; i++) G.stepRun(run);
  park(run); drainFlashes(run);
  const f = w.flippers[side === 'L' ? 0 : 1];
  const d = 42;
  const px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
  let nx = Math.sin(f.rest), ny = -Math.cos(f.rest);
  if (ny > 0) { nx = -nx; ny = -ny; }
  placeBall(run, px + nx * (f.r + P.BALL_R + 1), py + ny * (f.r + P.BALL_R + 1), -nx * 20, -ny * 20 + 240);
  if (active) P.setFlipper(w, side, true);
  const ok = stepUntilFlash(run, fl => fl.kind === 'flipper' && fl.side === side, 40);
  if (active) P.setFlipper(w, side, false);
  park(run); drainFlashes(run);
  return ok;
}
function hitPopupsOf(run) { return run.popups.filter(p => p.kind === 'hit'); }
function scoreSum(s) { return s.base + s.effect + s.synergy; }

/* ============== A. 콤보 규칙 ============== */
(function () {
  const sec = {};
  // A1. 실제 점수 오브젝트 충돌만 콤보 증가
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const id = b.id;
    hitBumper(run, 0, b); const c1 = C.getComboForBall(run, id);
    hitBumper(run, 1, b); const c2 = C.getComboForBall(run, id);
    hitTarget(run, 0, b); const c3 = C.getComboForBall(run, id);
    hitSling(run, 0, b); const c4 = C.getComboForBall(run, id);
    sec.sequence = { c1, c2, c3, c4, display: C.getDisplayCombo(run) };
    check('combo.real bumper→bumper→target→sling = 1,2,3,4', c1 === 1 && c2 === 2 && c3 === 3 && c4 === 4, sec.sequence);
    check('combo.displayCombo = latest ball combo', C.getDisplayCombo(run) === 4, C.getDisplayCombo(run));
  })();
  // A2. 벽·플리퍼 아닌 일반 접촉(벽)은 콤보 유지
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    hitBumper(run, 0, b);
    const before = C.getComboForBall(run, b.id);
    // 왼쪽 벽으로 공을 강하게 밀어 벽 충돌 (타깃·범퍼와 안 겹치는 위치)
    placeBall(run, 30, 210, -600, 0, b);
    drainFlashes(run); run.popups.length = 0;
    let bounced = false;
    for (let i = 0; i < 12 && !bounced; i++) { G.stepRun(run); if (b.vx > 0) bounced = true; }
    const hitDuringWall = run.popups.filter(p => p.kind === 'hit').length;
    const after = C.getComboForBall(run, b.id);
    sec.wallKeep = { before, after, bounced, hitDuringWall };
    check('combo.wall hit keeps combo (no scoring hit)', bounced && after === before && hitDuringWall === 0, sec.wallKeep);
  })();
  // A3. 플리퍼 접촉 → 그 공 콤보 초기화
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitTarget(run, 0, b);
    const before = C.getComboForBall(run, b.id);
    flipperHit(run, 'L', true);       // 플리퍼 접촉 (작동 여부 무관)
    const afterActive = C.getComboForBall(run, b.id);
    hitBumper(run, 0, b); hitBumper(run, 1, b);
    const before2 = C.getComboForBall(run, b.id);
    flipperHit(run, 'R', false);      // 정지 플리퍼 접촉도 콤보 초기화
    const afterPassive = C.getComboForBall(run, b.id);
    sec.flipperReset = { before, afterActive, before2, afterPassive, display: C.getDisplayCombo(run) };
    check('combo.flipper contact resets that ball combo', before === 3 && afterActive === 0 && before2 === 2 && afterPassive === 0, sec.flipperReset);
    check('combo.display falls back to 0 after reset', C.getDisplayCombo(run) === 0, C.getDisplayCombo(run));
  })();
  // A4. 드레인 → 그 공 콤보 종료
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b);
    let ended = false;
    run.ballsLeft = 3; run.respawnAt = run.time + 9999;  // 재스폰은 막고
    placeBall(run, 179, 700, 0, 500, b);                 // 중앙 갭으로 드레인
    for (let i = 0; i < 60; i++) { G.stepRun(run); if (!run.world.balls.find(x => x.id === b.id)) { ended = true; break; } }
    sec.drainEnd = { ended, comboAfter: C.getComboForBall(run, b.id), display: C.getDisplayCombo(run) };
    check('combo.drain ends combo', ended && C.getComboForBall(run, b.id) === 0 && C.getDisplayCombo(run) === 0, sec.drainEnd);
  })();
  // A5. 멀티볼: 공별 독립 + 표시 규칙(최근 공 → 종료 시 남은 공 최고)
  (function () {
    const run = newRunWith([]);
    const w = run.world;
    const a = primaryBall(run);
    const b2 = P.spawnBall(w, 120, 200, 0, 0); b2.extra = true; run.ballMeta[b2.id] = { extra: true };
    const b3 = P.spawnBall(w, 365, 716, 0, 0); b3.extra = true; run.ballMeta[b3.id] = { extra: true };   // v1.8.0: 낙하 중 범퍼/타깃을 맞지 않게 레인에 정지
    // 공 A: 범퍼 2회
    hitBumper(run, 0, a); hitBumper(run, 1, a);
    const cA = C.getComboForBall(run, a.id);
    // 공 B: 타깃 1회 (최근 유효 충돌 공 = B)
    hitTarget(run, 0, b2);
    const cB = C.getComboForBall(run, b2.id);
    const disp1 = C.getDisplayCombo(run);
    const comboAUnchanged = C.getComboForBall(run, a.id);
    // 공 B 드레인 → B 체인 종료 → 남은 공 A의 2 표시
    run.ballsLeft = 3; run.respawnAt = run.time + 9999;
    placeBall(run, 179, 700, 0, 600, b2);
    for (let i = 0; i < 60; i++) { G.stepRun(run); if (!w.balls.find(x => x.id === b2.id)) break; }
    const disp2 = C.getDisplayCombo(run);
    const cBAfter = C.getComboForBall(run, b2.id);
    // 공 C: 콤보 0인데 최근 충돌? C는 아직 충돌 없음 → 표시는 여전히 A의 2
    // 공 A 플리퍼 접촉 초기화 → 활성 체인 없음 → 0
    flipperHit(run, 'L', true);
    const disp3 = C.getDisplayCombo(run);
    sec.multiball = { cA, cB, comboAUnchanged, disp1, disp2, cBAfter, disp3 };
    check('combo.multiball per-ball independent (A=2, B=1, not summed)', cA === 2 && cB === 1 && comboAUnchanged === 2, sec.multiball);
    check('combo.display shows most recent valid hit ball (B=1)', disp1 === 1, disp1);
    check('combo.drained ball B ends only B; display falls back to A=2', disp2 === 2 && cBAfter === 0, sec.multiball);
    check('combo.after A reset, no active chains → display 0', disp3 === 0, disp3);
    void b3;
  })();
  // A6. 가상 충돌은 콤보를 올리지 않는다
  (function () {
    const run = newRunWith(['S13']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // 3 distinct → S13 발동(pending)
    const fired = run.effects.buf.s13Pending === true;
    const cBefore = C.getComboForBall(run, b.id);
    hitBumper(run, 0, b);   // 실제 1 + 가상 2
    const cAfter = C.getComboForBall(run, b.id);
    const vHits = run.popups.filter(p => p.kind === 'hit' && p.virtual).length;
    // 직접 virtualHit 도 증가 없음
    const cMid = C.getComboForBall(run, b.id);
    C.virtualHit(run, 'bumper', 1, { cause: 'TEST' });
    const cAfterVirtual = C.getComboForBall(run, b.id);
    sec.virtualNoCombo = { fired, cBefore, cAfter, cMid, cAfterVirtual, virtualPopupsSeen: vHits };
    check('combo.virtual hits do not increment combo', fired && cAfter === cBefore + 1 && cAfterVirtual === cAfter, sec.virtualNoCombo);
  })();
  // A7. 중복 접촉 방지: 범퍼에 붙어 지속 접촉해도 1회만
  (function () {
    const run = newRunWith([]);
    const w = run.world, b = primaryBall(run);
    const bm = w.table.bumpers[0];
    // 범퍼 위에 공을 대고 0.5초간 계속 눌러 둔다
    b.x = bm.x; b.y = bm.y - bm.r - P.BALL_R - 1; b.vx = 0; b.vy = 30; b.still = 0;
    w.contacts = {}; w.rearm = {};
    let bumperEvents = 0;
    for (let i = 0; i < 40; i++) { G.stepRun(run); for (const f of run.flashes) if (f.kind === 'bumper' && f.idx === 0) bumperEvents++; run.flashes.length = 0; }
    const c = C.getComboForBall(run, b.id);
    sec.dedupe = { bumperEvents, combo: c };
    check('combo.contact dedupe: held contact counts once', c === 1, sec.dedupe);
  })();
  // A8. 마일스톤 ×5 / ×10 (v1.3: ×5 +300, ×10 +700 즉시 보너스)
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const milestones = [];
    const w = run.world;
    for (let i = 1; i <= 12; i++) {
      run.flashes.length = 0; run.popups.length = 0;
      const bm = w.table.bumpers[i % 3];
      placeBall(run, bm.x, bm.y - bm.r - P.BALL_R - 4, 0, 800, b);
      let msFlash = false, hit = false;
      for (let k = 0; k < 30 && !hit; k++) {
        G.stepRun(run);
        for (const f of run.flashes) { if (f.kind === 'comboMilestone') msFlash = true; if (f.kind === 'bumper' && f.idx === i % 3 && !f.virtual) hit = true; }
        run.flashes.length = 0;
      }
      park(run);
      const p = hitPopupsOf(run)[0];
      milestones.push({ i, combo: p ? p.combo : null, milestone: p ? p.milestone : null, msFlash, effect: p ? p.effect : null, total: p ? p.total : null });
    }
    sec.milestones = milestones;
    check('combo.popup carries combo count each hit', milestones.every(m => m.combo === m.i));
    check('combo.milestone at ×5 (+300) and ×10 (+700) only (with flash)', milestones[4].milestone === 5 && milestones[4].msFlash && milestones[4].effect === 300 && milestones[4].total === 450 &&
      milestones[9].milestone === 10 && milestones[9].msFlash && milestones[9].effect === 700 && milestones[9].total === 850 &&
      milestones.filter(m => m.milestone > 0).length === 2, milestones);
  })();
  out.sections.combo = sec;
})();

/* ============== B. 점수 출처 · 단일 팝업 ============== */
(function () {
  const sec = {};
  // B1. 기본만: 흰색 +300 (총점 1개)
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    run.popups.length = 0;
    hitTarget(run, 0, b);
    const hp = hitPopupsOf(run);
    const p = hp[0];
    sec.baseOnly = { n: hp.length, total: p && p.total, base: p && p.base, effect: p && p.effect, synergy: p && p.synergy, hasEffect: p && p.hasEffect, hasSynergy: p && p.hasSynergy, src: run.scoreSrc, score: run.score };
    check('score.base-only: exactly 1 popup +300, no marks', hp.length === 1 && p.total === 300 && p.base === 300 && p.effect === 0 && p.synergy === 0 && !p.hasEffect && !p.hasSynergy, sec.baseOnly);
    check('score.base-only: run.score == scoreSrc sum', run.score === scoreSum(run.scoreSrc), sec.baseOnly);
  })();
  // B2. 이펙트 포함: 금색 +420 ✦ (예: N01 버프 범퍼 150→210, R19 +30% 조합 150×1.4×1.3=273)
  (function () {
    const run = newRunWith(['N01']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // → N01 발동 (버프 3회)
    const n01 = run.effects.buf.n01HitsLeft;
    run.popups.length = 0;
    hitBumper(run, 0, b);
    const hp = hitPopupsOf(run);
    const p = hp[0];
    sec.effectOnly = { n01, n: hp.length, total: p && p.total, base: p && p.base, effect: p && p.effect, synergy: p && p.synergy, hasEffect: p && p.hasEffect, hasSynergy: p && p.hasSynergy };
    check('score.effect-only: 1 popup total 210 (base 150 + effect 60), ✦ flag', n01 === 3 && hp.length === 1 && p.total === 210 && p.base === 150 && p.effect === 60 && p.synergy === 0 && p.hasEffect && !p.hasSynergy, sec.effectOnly);
  })();
  // B3. 시너지만 (v1.2: N01+S13 — N03+R19 시너지는 제거됨): S13 가상 범퍼 = 기본 150 + 시너지 60 = 210 ✧
  (function () {
    const run = newRunWith(['N01', 'S13']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // N01·S13 동시 발동
    run.effects.buf.n01HitsLeft = 0;                                      // N01 버프는 소진시켜 시너지만 남김
    run.popups.length = 0;
    hitBumper(run, 0, b);                                                 // 실제 A 150 + 가상 B/C(시너지 60씩)
    const hp = hitPopupsOf(run);
    const vs = hp.filter(p => p.virtual);
    const p = vs[0];
    sec.synergyOnly = { n: hp.length, virtualCount: vs.length, total: p && p.total, base: p && p.base, effect: p && p.effect, synergy: p && p.synergy, hasEffect: p && p.hasEffect, hasSynergy: p && p.hasSynergy };
    check('score.synergy-only: virtual S13 bumper popup total 210 (base 150 + synergy 60), ✧ flag only', hp.length === 3 && vs.length === 2 && p.total === 210 && p.base === 150 && p.effect === 0 && p.synergy === 60 && !p.hasEffect && p.hasSynergy, sec.synergyOnly);
  })();
  // B4. 둘 다: N01 버프(+40%) + N01+S13 시너지(+40%) → 기본 150 + 이펙트 60 + 시너지 84 = 294
  (function () {
    const run = newRunWith(['N01', 'S13']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // n01HitsLeft = 3 유지
    run.popups.length = 0;
    hitBumper(run, 0, b);
    const hp = hitPopupsOf(run);
    const vs = hp.filter(p => p.virtual);
    const p = vs[0];
    sec.both = { n: hp.length, total: p && p.total, base: p && p.base, effect: p && p.effect, synergy: p && p.synergy, hasEffect: p && p.hasEffect, hasSynergy: p && p.hasSynergy };
    check('score.both: virtual S13 bumper popup total 294 (150 + 60 + 84), ✦✧ flags', hp.length === 3 && vs.length === 2 && p.total === 294 && p.base === 150 && p.effect === 60 && p.synergy === 84 && p.hasEffect && p.hasSynergy, sec.both);
  })();
  // B5. N05 발동(+500)도 같은 충돌 팝업 1개에 합산
  (function () {
    const run = newRunWith(['N05']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    run.popups.length = 0;
    const s0 = run.score;
    hitBumper(run, 1, b);
    const hp = hitPopupsOf(run);
    const p = hp[0];
    sec.n05 = { N05fired: run.effectTotals.N05 || 0, n: hp.length, delta: run.score - s0, total: p && p.total, base: p && p.base, effect: p && p.effect, hasEffect: p && p.hasEffect, allPopups: run.popups.map(x => x.kind) };
    check('score.N05 instant +500 folds into same single popup (150+500=650)', (run.effectTotals.N05 || 0) === 1 && hp.length === 1 && p.total === 650 && p.base === 150 && p.effect === 500 && p.hasEffect, sec.n05);
  })();
  // B6. S17 현상금(+1200) 합산
  (function () {
    const run = newRunWith(['S17']);
    const b = primaryBall(run);
    hitTarget(run, 0, b); hitTarget(run, 0, b);       // 2회 → 현상금 T1
    const bounty = run.effects.buf.bountyTargetId;
    run.popups.length = 0;
    hitTarget(run, 0, b);
    const hp = hitPopupsOf(run);
    const p = hp[0];
    sec.s17 = { bounty, n: hp.length, total: p && p.total, base: p && p.base, effect: p && p.effect, hasEffect: p && p.hasEffect };
    check('score.S17 bounty +1200 folds into single popup (300+1200=1500)', bounty === 'T1' && hp.length === 1 && p.total === 1500 && p.base === 300 && p.effect === 1200, sec.s17);
  })();
  // B7. 보스전: 총점 팝업(위)과 -10 HP 피해 팝업(아래) 방향 분리 — 겹침 0
  (function () {
    const run = newRunWith([], 'boss');
    const w = run.world;
    const bossIdx = w.table.targets.findIndex(t => t.kind === 'boss');
    const boss = w.table.targets[bossIdx];
    const b = primaryBall(run);
    run.popups.length = 0;
    const hp0 = run.bossHp;
    const s0 = run.score;
    hitTarget(run, bossIdx, b);
    const hits = run.popups.filter(p => p.kind === 'hit');
    const dmg = run.popups.filter(p => p.kind === 'bossDamage');
    const p = hits[0], d = dmg[0];
    const sep = p && d ? (d.y - p.y) : 0;
    sec.boss = { hpBefore: hp0, hpAfter: run.bossHp, delta: run.score - s0, hits: hits.length, dmg: dmg.length,
      hitY: p && p.y, dmgY: d && d.y, sep, hitTotal: p && p.total, hitCombo: p && p.combo, dmgText: d && d.text, dmgX: d && d.x, hitX: p && p.x };
    check('boss.hit: 1 score popup above + 1 HP popup below, HP -10', hp0 === 100 && run.bossHp === 90 && hits.length === 1 && dmg.length === 1 && p.total === 300 && d.text === '-10 HP', sec.boss);
    check('boss.popups vertically separated (no overlap, > 60px)', sep > 60, sec.boss);
    // 가상 보스 타격: 콤보 없는 별도 팝업, HP -2
    run.popups.length = 0;
    const b2 = P.spawnBall(w, 120, 200, 0, 0); b2.extra = true; run.ballMeta[b2.id] = { extra: true };
    C.virtualHit(run, 'target', bossIdx, { cause: 'L27' });
    const vh = run.popups.filter(p => p.kind === 'hit');
    const vd = run.popups.filter(p => p.kind === 'bossDamage');
    sec.bossVirtual = { vh: vh.length, vd: vd.length, combo: vh[0] && vh[0].combo, virtual: vh[0] && vh[0].virtual, dmgText: vd[0] && vd[0].text, hp: run.bossHp };
    check('boss.virtual hit: combo 0, HP -2 popup text (가상)', vh.length === 1 && vd.length === 1 && vh[0].combo === 0 && vh[0].virtual && vd[0].text === '-2 HP (가상)' && run.bossHp === 88, sec.bossVirtual);
  })();
  // B8. 엘리트: 장갑 파괴 +600 · 순차 타깃 보너스는 base 귀속, 팝업은 1개
  (function () {
    const run = newRunWith([], 'elite');
    const b = primaryBall(run);
    run.popups.length = 0; hitBumper(run, 0, b);
    let hp = hitPopupsOf(run); const first = hp[0];
    run.popups.length = 0; hitBumper(run, 0, b);
    hp = hitPopupsOf(run); const second = hp[0];
    sec.eliteArmor = { first: { total: first.total, base: first.base, effect: first.effect }, second: { total: second.total, base: second.base, effect: second.effect }, infoPopups: run.popups.filter(p => p.kind === 'info').map(p => p.text) };
    check('elite.armor break→destroy: base 150 then 750 (150+600), 1 score popup each', first.total === 150 && first.base === 150 && second.total === 750 && second.base === 750 && second.effect === 0, sec.eliteArmor);
    // 순차 타깃 1→2→3
    run.popups.length = 0; hitTarget(run, 0, b); const t1 = hitPopupsOf(run)[0];
    run.popups.length = 0; hitTarget(run, 1, b); const t2 = hitPopupsOf(run)[0];
    run.popups.length = 0; hitTarget(run, 2, b); const t3 = hitPopupsOf(run)[0];
    sec.eliteSeq = { t1: [t1.total, t1.base], t2: [t2.total, t2.base], t3: [t3.total, t3.base], scoreSum: scoreSum(run.scoreSrc), score: run.score };
    // v1.3: T3 적중이 이 공의 5번째 콤보(×5 +300 effect) — base 1700 + effect 300 = 2000
    check('elite.sequence: +400 step / +1000 complete in base, 1 popup each (+×5 combo 300)', t1.total === 700 && t2.total === 700 && t3.base === 1700 && t3.total === 2000 && t3.effect === 300, sec.eliteSeq);
    check('elite.scoreSrc sum == score', run.score === scoreSum(run.scoreSrc), sec.eliteSeq);
  })();
  // B9. 결과 화면 데이터: lastResult.scoreSrc + 점수 합 == res.score
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b);
    run.goal = run.score; G.stepRun(run);
    const res = run.lastResult;
    sec.result = { phase: run.phase, cleared: res.cleared, score: res.score, src: res.scoreSrc, runSrc: run.runScoreSrc };
    check('result.scoreSrc included and sums to score', res && res.scoreSrc && scoreSum(res.scoreSrc) === res.score && res.scoreSrc.base + res.scoreSrc.effect + res.scoreSrc.synergy === res.score, sec.result);
    check('result.runScoreSrc accumulates', run.runScoreSrc && scoreSum(run.runScoreSrc) === run.totalScore, sec.result);
  })();
  out.sections.score = sec;
})();

/* ============== C. ACTIVE CHALLENGE (하단 HUD 데이터) ============== */
(function () {
  const sec = {};
  // C1. 효과 없음 → null
  (function () {
    const run = newRunWith([]);
    check('hud.no effects → null', E.getChallengeHud(run) === null);
  })();
  // C2. N05 진행 (1/4 HIT + 남은 시간)
  (function () {
    const run = newRunWith(['N05']);
    const b = primaryBall(run);
    hitBumper(run, 0, b);
    const h = E.getChallengeHud(run);
    sec.n05 = { id: h.id, state: h.state, count: h.count, target: h.target, countText: h.countText, timeLeft: h.timeLeft, timeTotal: h.timeTotal, barFrac: h.barFrac };
    check('hud.N05 progress 1/4 HIT with timeLeft & bar', h.id === 'N05' && h.state === 'progress' && h.count === 1 && h.target === 4 && h.countText === '1 / 4 HIT' && h.timeLeft > 4 && h.timeLeft <= 5 && Math.abs(h.barFrac - 0.25) < 1e-6, sec.n05);
  })();
  // C3. N03 와이드 플리퍼: L 사용 완료(진행) → R 완료 시 확장 활성(6초)
  (function () {
    const run = newRunWith(['N03']);
    flipperHit(run, 'L', true);
    const h1 = E.getChallengeHud(run);
    flipperHit(run, 'R', true);
    const h2 = E.getChallengeHud(run);
    sec.n03 = { h1: { state: h1.state, countText: h1.countText, seq: h1.seq, timeLeft: h1.timeLeft }, h2: { state: h2.state, countText: h2.countText, seq: h2.seq, timeLeft: h2.timeLeft } };
    check('hud.N03 L used → progress L 완료·R 대기 (L lit) → R → active 확장 중 (both lit, ~6s)', h1.state === 'progress' && h1.seq && h1.seq.kind === 'flipper' && h1.seq.lit === 1 && /L 사용 완료 · R 대기/.test(h1.countText) && h1.timeLeft != null &&
      h2.state === 'active' && /확장/.test(h2.countText) && h2.seq.lit === 2 && h2.timeLeft != null && h2.timeLeft > 5.5, sec.n03);
  })();
  // C4. R21 순서형 타깃 1→2→3 점등
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    const h0 = E.getChallengeHud(run);
    hitTarget(run, 0, b);
    const h1 = E.getChallengeHud(run);
    hitTarget(run, 1, b);
    const h2 = E.getChallengeHud(run);
    sec.r21 = { h0: { state: h0.state, countText: h0.countText, seq: h0.seq }, h1: { state: h1.state, countText: h1.countText, seq: h1.seq, timeLeft: h1.timeLeft }, h2: { state: h2.state, countText: h2.countText, seq: h2.seq } };
    check('hud.R21 target sequence lights 1→2→3', h0.seq.kind === 'target' && h0.seq.lit === 0 && h0.countText === '0 / 3 TARGET' &&
      h1.seq.lit === 1 && h1.countText === '1 / 3 TARGET' && h1.state === 'progress' && h1.timeLeft != null &&
      h2.seq.lit === 2 && h2.countText === '2 / 3 TARGET', sec.r21);
  })();
  // C5. S11 순서 L→R→L
  (function () {
    const run = newRunWith(['S11']);
    flipperHit(run, 'L', true); flipperHit(run, 'R', true);
    const h = E.getChallengeHud(run);
    sec.s11 = { seq: h.seq, countText: h.countText, state: h.state, timeLeft: h.timeLeft };
    check('hud.S11 L→R→L pattern lit 2 after L,R', h.seq.pattern.join('') === 'LRL' && h.seq.lit === 2 && h.countText === '2 / 3 FLIP' && h.timeLeft != null, sec.s11);
  })();
  // C6. N01 버프 활성 표시
  (function () {
    const run = newRunWith(['N01']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b);
    const h1 = E.getChallengeHud(run);
    hitBumper(run, 2, b);
    const h2 = E.getChallengeHud(run);
    sec.n01 = { h1: { state: h1.state, countText: h1.countText, timeLeft: h1.timeLeft }, h2: { state: h2.state, countText: h2.countText, barFrac: h2.barFrac } };
    check('hud.N01 progress 2/3 then active buff 3/3', h1.state === 'progress' && h1.countText === '2 / 3 HIT' && h1.timeLeft != null &&
      h2.state === 'active' && h2.countText === '강화 3 / 3' && h2.barFrac === 1, sec.n01);
  })();
  // C7. 우선순위: 진행 중 조건 > 유휴; 달성 직전/활성 조건 우선
  (function () {
    const run = newRunWith(['N05', 'S17']);
    const b = primaryBall(run);
    const hIdle = E.getChallengeHud(run);
    hitBumper(run, 0, b);
    const hProg = E.getChallengeHud(run);
    hitTarget(run, 0, b);       // S17 1/2, N05 2/4
    hitBumper(run, 1, b);       // N05 3/4
    const hBoth = E.getChallengeHud(run);
    sec.priority = { idle: hIdle.id, afterOne: hProg.id + ':' + hProg.state, afterBoth: hBoth.id + ':' + hBoth.countText };
    check('hud.priority picks in-progress over idle', hProg.state === 'progress' && hProg.id === 'N05', sec.priority);
    check('hud.priority among progressing picks closer to completion (N05 3/4)', hBoth.id === 'N05' && hBoth.count === 3, sec.priority);
  })();
  // C8. 쿨다운 상태 표시
  (function () {
    const run = newRunWith(['N05']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b); hitBumper(run, 1, b);   // 발동 → 쿨다운
    const h = E.getChallengeHud(run);
    sec.cd = { id: h.id, state: h.state, countText: h.countText, timeLeft: h.timeLeft };
    check('hud.cooldown state shows 재발동까지', (run.effectTotals.N05 || 0) === 1 && h.state === 'cd' && /재발동까지/.test(h.countText) && h.timeLeft > 0, sec.cd);
  })();
  out.sections.hud = sec;
})();

/* ============== D. 다음 목표 빨간 점 (getNextTargets) ============== */
(function () {
  const sec = {};
  function keys(o) { return Object.keys(o).filter(k => o[k]).map(Number).sort().join(','); }
  (function () {
    const run = newRunWith([]);
    const nt = E.getNextTargets(run);
    check('dot.no effects → none', keys(nt.bumpers) === '' && keys(nt.targets) === '', nt);
  })();
  (function () {
    const run = newRunWith(['N01']);
    const nt = E.getNextTargets(run);
    sec.n01 = { bumpers: keys(nt.bumpers), targets: keys(nt.targets), source: nt.source };
    check('dot.N01 → all bumpers A/B/C', sec.n01.bumpers === '0,1,2' && sec.n01.targets === '', sec.n01);
  })();
  (function () {
    const run = newRunWith(['N08']);
    const b = primaryBall(run);
    const n0 = E.getNextTargets(run);
    hitTarget(run, 0, b);
    const n1 = E.getNextTargets(run);
    sec.n08 = { t0: keys(n0.targets), t1: keys(n1.targets) };
    check('dot.N08 remaining targets after hitting T1 → T2,T3', sec.n08.t0 === '0,1,2' && sec.n08.t1 === '1,2', sec.n08);
  })();
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    const n0 = E.getNextTargets(run);
    hitTarget(run, 0, b);
    const n1 = E.getNextTargets(run);
    hitTarget(run, 1, b);
    const n2 = E.getNextTargets(run);
    sec.r21 = { n0: keys(n0.targets), n1: keys(n1.targets), n2: keys(n2.targets) };
    check('dot.R21 next target 1 → 2 → 3', sec.r21.n0 === '0' && sec.r21.n1 === '1' && sec.r21.n2 === '2', sec.r21);
  })();
  (function () {
    const run = newRunWith(['N03']);
    flipperHit(run, 'L', true);
    const n1 = E.getNextTargets(run);
    flipperHit(run, 'R', true);
    const n2 = E.getNextTargets(run);
    sec.n03 = { afterL: keys(n1.targets), afterLR: keys(n2.targets), src: n2.source };
    check('dot.N03 (v1.2 wide flipper) shows no target dots before or during wide flipper', sec.n03.afterL === '' && sec.n03.afterLR === '' && sec.n03.src === 'N03', sec.n03);
  })();
  (function () {
    const run = newRunWith(['S13']);
    const b = primaryBall(run);
    const n0 = E.getNextTargets(run);
    hitBumper(run, 0, b);
    const n1 = E.getNextTargets(run);
    hitBumper(run, 1, b); hitBumper(run, 2, b);
    const n2 = E.getNextTargets(run);
    sec.s13 = { n0: keys(n0.bumpers), n1: keys(n1.bumpers), n2: keys(n2.bumpers), pending: !!run.effects.buf.s13Pending };
    check('dot.S13 remaining bumpers then all bumpers while pending', sec.s13.n0 === '0,1,2' && sec.s13.n1 === '1,2' && sec.s13.pending && sec.s13.n2 === '0,1,2', sec.s13);
  })();
  (function () {
    const run = newRunWith(['S17']);
    const b = primaryBall(run);
    const n0 = E.getNextTargets(run);
    hitTarget(run, 0, b);
    const n1 = E.getNextTargets(run);
    hitTarget(run, 0, b);   // 발동 → 현상금 T1
    const n2 = E.getNextTargets(run);
    hitTarget(run, 0, b);   // 수령
    const n3 = E.getNextTargets(run);
    sec.s17 = { n0: keys(n0.targets), n1: keys(n1.targets), n2: keys(n2.targets), n3: keys(n3.targets) };
    check('dot.S17 2nd hit on T1 → bounty target T1 → none after claim', sec.s17.n0 === '' && sec.s17.n1 === '0' && sec.s17.n2 === '0' && sec.s17.n3 === '', sec.s17);
  })();
  (function () {
    // 정예전 순차 타깃 규칙: 효과 목표가 없으면 다음 순서 타깃에 점
    const run = newRunWith(['S11'], 'elite');
    const n0 = E.getNextTargets(run);
    const b = primaryBall(run);
    hitTarget(run, 0, b);
    const n1 = E.getNextTargets(run);
    sec.eliteSeq = { n0: keys(n0.targets), src0: n0.source, n1: keys(n1.targets), src1: n1.source };
    check('dot.elite seq rule: next target follows seqNext (1 → 2)', sec.eliteSeq.n0 === '0' && sec.eliteSeq.src0 === 'ELITE_SEQ' && sec.eliteSeq.n1 === '1', sec.eliteSeq);
  })();
  (function () {
    // 보스 약점은 빨간 점 대상이 아니다 (이미 약점 표시가 있음)
    const run = newRunWith(['N08'], 'boss');
    const nt = E.getNextTargets(run);
    const bossIdx = run.world.table.targets.findIndex(t => t.kind === 'boss');
    check('dot.boss weak point excluded from dots', bossIdx === 3 && !nt.targets[bossIdx] && keys(nt.targets) === '0,1,2', { bossIdx, targets: keys(nt.targets) });
  })();
  out.sections.dots = sec;
})();

/* ============== E. 이펙트·시너지 발동 연출 ============== */
(function () {
  const sec = {};
  // E1. 발동 순간 EFFECT ACTIVATED 배너
  (function () {
    const run = newRunWith(['N01']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b);
    const before = run.banners.filter(x => x.kind === 'effect').length;
    run.banners.length = 0;
    hitBumper(run, 2, b);    // 3회 → N01 발동
    const banners = run.banners.filter(x => x.kind === 'effect');
    sec.effectBanner = banners.map(x => ({ id: x.id, kicker: x.kicker, text: x.text }));
    check('fx.activation banner: EFFECT ACTIVATED + name', banners.length === 1 && banners[0].id === 'N01' && banners[0].kicker === 'EFFECT ACTIVATED' && banners[0].text === '별꽃 리듬', sec.effectBanner);
    void before;
  })();
  // E2. 점수 보너스(✦)만으로는 발동 배너가 반복되지 않는다
  (function () {
    const run = newRunWith(['N01']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // 발동
    run.banners.length = 0;
    run.popups.length = 0;
    hitBumper(run, 0, b);    // 버프 점수만 (✦)
    const p = hitPopupsOf(run)[0];
    const effBanners = run.banners.filter(x => x.kind === 'effect').length;
    sec.bonusNoBanner = { hasEffect: p.hasEffect, effect: p.effect, effBanners };
    check('fx.bonus score shows ✦ mark only, no repeated activation banner', p.hasEffect && p.effect === 60 && effBanners === 0, sec.bonusNoBanner);
  })();
  // E3. 시너지 발동 배너(kind synergy, kicker SYNERGY) + 같은 시너지 중복 배너 1개만 (v1.2: N01+S13)
  (function () {
    const run = newRunWith(['N01', 'S13']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // N01·S13 발동
    run.banners.length = 0;
    run.popups.length = 0;
    hitBumper(run, 0, b);                                                 // 실제 A + 가상 B/C(시너지 발동 배너)
    const syn = run.banners.filter(x => x.kind === 'synergy');
    const vs = hitPopupsOf(run).filter(p => p.virtual);
    sec.synergyBanner = { banners: syn.map(x => ({ id: x.id, kicker: x.kicker, text: x.text })), hasSynergy: vs[0] && vs[0].hasSynergy, total: vs[0] && vs[0].total };
    check('fx.synergy banner: SYNERGY + name, popup hasSynergy + single', syn.length === 1 && syn[0].id === 'N01+S13' && syn[0].kicker === 'SYNERGY' && vs[0].hasSynergy && vs[0].total === 294, sec.synergyBanner);
    // 같은 시너지 연속 발동(0.6초 내) → pushBanner 중복 차단
    run.banners.length = 0;
    C.pushBanner(run, { kind: 'synergy', id: 'N01+S13', kicker: 'SYNERGY', text: '충격파 과충전', t: run.time }, 0.6);
    const dup = run.banners.filter(x => x.kind === 'synergy' && x.id === 'N01+S13').length;
    sec.synergyDedupe = { dup };
    check('fx.same synergy banner deduped within gap', dup === 0, sec.synergyDedupe);
  })();
  // E4. 보스 타격 배너 우선순위 메타 (kind bossHit)
  (function () {
    const run = newRunWith([], 'boss');
    const w = run.world;
    const bossIdx = w.table.targets.findIndex(t => t.kind === 'boss');
    const b = primaryBall(run);
    run.banners.length = 0;
    hitTarget(run, bossIdx, b);
    const bh = run.banners.filter(x => x.kind === 'bossHit');
    sec.bossBanner = bh.map(x => x.text);
    check('fx.boss hit banner pushed', bh.length === 1 && /약점 직접 타격/.test(bh[0].text), sec.bossBanner);
  })();
  out.sections.fx = sec;
})();

/* ============== F. 자동 플레이 중 불변식 (점수 출처 합 == 점수, 콤보·팝업 1개 원칙) ============== */
(function () {
  const sec = {};
  let violations = 0, hitPopupsBad = 0, comboBad = 0, maxPopups = 0, totalHits = 0;
  for (const seed of [101, 202, 303]) {
    const run = G.createRun(seed);
    G.startRun(run);
    const rng = R.makeRng(seed ^ 0x55);
    let holdL = 0, holdR = 0, coolL = 0, coolR = 0;
    let lastScore = 0;
    const srcSum = () => run.scoreSrc.base + run.scoreSrc.effect + run.scoreSrc.synergy;
    for (let step = 0; step < 60 * 90; step++) {
      if (run.phase !== 'playing') break;
      let l = false, r = false;
      for (const b of run.world.balls) {
        if (b.y > 675 && b.y < 745 && b.vy > -30) {
          if (b.x > 90 && b.x < 181 && coolL <= 0) holdL = 7;
          if (b.x >= 177 && b.x < 268 && coolR <= 0) holdR = 7;
        }
      }
      if (holdL > 0) { l = true; holdL--; if (holdL === 0) coolL = 10; } else if (coolL > 0) coolL--;
      if (holdR > 0) { r = true; holdR--; if (holdR === 0) coolR = 10; } else if (coolR > 0) coolR--;
      P.setFlipper(run.world, 'L', l); P.setFlipper(run.world, 'R', r);
      const lb = P.getLaneBall(run.world);
      if (lb && Math.abs(lb.vy) < 40 && lb.y > 725) G.launch(run, 1000 + rng() * 650);
      G.stepRun(run);
      if (srcSum() !== run.score) violations++;
      for (const p of run.popups) {
        if (p.kind !== 'hit') continue;
        totalHits++;
        if (Math.abs((p.base + p.effect + p.synergy) - p.total) > 1e-6) hitPopupsBad++;
        if (!p.virtual && p.combo <= 0) comboBad++;
        if (p.virtual && p.combo !== 0) comboBad++;
      }
      if (run.popups.length > maxPopups) maxPopups = run.popups.length;
    }
    // scoreSrc.runSrc 합 == totalScore? (게임이 아직 안 끝났으면 scoreSrc 합 == score)
    if (run.runScoreSrc.base + run.runScoreSrc.effect + run.runScoreSrc.synergy < run.score) violations++;
  }
  sec.autoplay = { violations, hitPopupsBad, comboBad, totalHits, maxPopups };
  check('autoplay.invariant: score == base+effect+synergy every step', violations === 0, sec.autoplay);
  check('autoplay.hit popups: total==base+effect+synergy; real→combo>0, virtual→combo 0', hitPopupsBad === 0 && comboBad === 0 && totalHits > 0, sec.autoplay);
  out.sections.autoplay = sec;
})();

out.fails = fails;
fs.writeFileSync('/workspace/tmp/pinball-v1.2-effects/results_v12_regression_v11logic.json', JSON.stringify(out, null, 1));
console.log('v1.2 regression v11logic checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
