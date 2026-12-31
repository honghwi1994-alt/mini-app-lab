/* ============================================================================
 * 핀볼 로그라이크 v1.3 — 8종 통합 패치 자동 테스트 (Node v22, DOM 없음)
 *   1. 게임판 400×800 세로 확장 + 옆 드레인 완화 (아웃레인/인레인)
 *   2. (UI 버그 — Playwright pw_v13.py 에서 검증)
 *   3. (성능 — MAX_SUBSTEPS/터널링은 여기, DOM/오디오/파티클은 pw_v13.py)
 *   4. S14 세이프티 범퍼 30초 한시 유지 + 재발동
 *   5. 콤보 마일스톤 즉시 보너스 (×5 +300 / ×10 +700)
 *   6. 테스트용 목표 점수 하향 (3,000 / 6,000 / 보스 HP 50)
 *   7. (PC 키보드 — Playwright pw_v13.py 에서 실 키 이벤트로 검증)
 *   8. (상단 칩 간결화 · 팝업 스태거 — Playwright pw_v13.py 에서 검증)
 * ========================================================================== */
const fs = require('fs');
const { P, C, E, S, R, G } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.3';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function drainFlashes(run) { return run.flashes.splice(0, run.flashes.length); }
let seedCtr = 9000;
function newRunWith(ids, stageKind) {
  const run = G.createRun(++seedCtr);
  G.startRun(run);
  (ids || []).forEach(id => E.addEffect(run.effects, id));
  if (stageKind === 'elite' || stageKind === 'boss') G.startStage(run, stageKind === 'elite' ? 2 : 3);
  run.goal = 1e9;   // v1.3 목표 하향(3,000)으로 단위 테스트가 조기 클리어되지 않도록 (목표 자체는 6번 섹션에서 별도 검증)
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
function stepFlash(run, pred, maxSteps) {
  for (let i = 0; i < (maxSteps || 40); i++) {
    G.stepRun(run);
    if (run.flashes.some(pred)) { drainFlashes(run); return true; }
    if (run.phase !== 'playing') return false;
  }
  return false;
}
function hitBumper(run, idx, ball) {
  const w = run.world, b = w.table.bumpers[idx];
  placeBall(run, b.x, b.y - b.r - P.BALL_R - 4, 0, 800, ball);
  drainFlashes(run);
  const ok = stepFlash(run, f => f.kind === 'bumper' && f.idx === idx && !f.virtual);
  park(run); drainFlashes(run);
  return ok;
}
function hitTarget(run, idx, ball) {
  const w = run.world, t = w.table.targets[idx];
  placeBall(run, t.x, t.y - t.r - P.BALL_R - 4, 0, 800, ball);
  drainFlashes(run);
  const kind = t.kind === 'boss' ? 'bossHit' : 'target';
  const ok = stepFlash(run, f => f.kind === kind && f.idx === idx && !f.virtual);
  park(run); drainFlashes(run);
  return ok;
}
function hitSling(run, idx, ball) {
  const w = run.world, s = w.table.slings[idx];
  const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
  let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
  let nx = dy, ny = -dx; if (nx < 0) { nx = -nx; ny = -ny; }
  placeBall(run, mx + nx * (P.WALL_R + P.BALL_R + 4), my + ny * (P.WALL_R + P.BALL_R + 4), -nx * 600, -ny * 600, ball);
  drainFlashes(run);
  const ok = stepFlash(run, f => f.kind === 'sling' && f.idx === idx);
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
  const ok = stepFlash(run, fl => fl.kind === 'flipper' && fl.side === side, 40);
  if (active) P.setFlipper(w, side, false);
  park(run); drainFlashes(run);
  return ok;
}
function resetCombo(run) { run.combo = {}; run.comboLastBallId = null; }
function hitPopups(run) { return run.popups.filter(p => p.kind === 'hit'); }

/* ==================== 1. 게임판 400×800 세로 확장 + 옆 드레인 완화 ==================== */
(function () {
  const sec = {};
  // 1a. 월드·하단 구조물 수치
  (function () {
    const w = C.createStageWorld('normal');
    const t = w.table;
    const seg = (kind) => t.segments.filter(s => s.kind === kind);
    const outlane = seg('outlane'), inlane = seg('inlane');
    const divider = seg('divider')[0], laneFloor = seg('laneFloor')[0];
    const walls = seg('wall');
    const f0 = w.flippers[0], f1 = w.flippers[1];
    const t3 = t.targets.find(x => x.id === 'T3');
    const danger = t.sensors.find(s => s.kind === 'drainDanger');

    sec.dims = {
      WORLD_W: P.WORLD_W, WORLD_H: P.WORLD_H, DRAIN_Y: P.DRAIN_Y,
      flipPy: [f0.py, f1.py], flipperPivotX: [f0.px, f1.px],
      T3: { x: t3.x, y: t3.y, r: t3.r },
      target3ToFlipperGap: (f0.py - (t3.y + t3.r)),
      laneRestY: t.laneRestY, divider: [divider.ax, divider.ay, divider.bx, divider.by],
      laneFloorY: laneFloor.ay,
      outlaneSegs: outlane.map(s => [s.ax, s.ay, s.bx, s.by]),
      inlaneSegs: inlane.map(s => [s.ax, s.ay, s.bx, s.by]),
      branchSegs: t.segments.filter(s => s.kind === 'branch').map(s => [s.ax, s.ay, s.bx, s.by, s.r]),
      posts: (t.posts || []).map(p => [p.id, p.x, p.y, p.r]),
      wallBottoms: walls.map(s => Math.max(s.ay, s.by)),
      danger: danger ? [danger.x, danger.y, danger.w, danger.h] : null,
      maxSubsteps: P.MAX_SUBSTEPS
    };
    check('1a. WORLD 400×800 (+100px)', P.WORLD_W === 400 && P.WORLD_H === 800, { w: P.WORLD_W, h: P.WORLD_H });
    check('1a. DRAIN_Y 790 / FLIP py 700 (+100)', P.DRAIN_Y === 790 && f0.py === 700 && f1.py === 700, [P.DRAIN_Y, f0.py, f1.py]);
    check('1a. 타깃 3 ↔ 플리퍼 공백 243px (445+12 → 700) — v1.8.0 가로 1줄 타깃(y=445)', Math.abs((f0.py - (t3.y + t3.r)) - 243) < 1e-9, sec.dims.target3ToFlipperGap);
    check('1a. laneRestY 748 · laneFloor 760 · divider 300~750', t.laneRestY === 748 && laneFloor.ay === 760 && divider.by === 750, sec.dims);
    // v1.4: 레일 상단에 분기 포스트(44/314, y590, r5)를 얹어 outlane 레일은 590~750
    const inWall = t.segments.filter(s => s.kind === 'inlane' && s.ax === s.bx);
    const curveKinds = {}; for (const s of t.segments) if (/infloor|swoosh|slingwall/.test(s.kind)) curveKinds[s.kind] = (curveKinds[s.kind] || 0) + 1;
    check('1a. 외벽 하단 760 · outlane 590~750 · v1.8.0 인레인 내벽 2개(슬링 왼쪽 세로변 x 90.25/267.75, y 556~622.75) · 인레인 바닥 곡선·스우시 가이드·슬링 아랫변', Math.min(...sec.dims.wallBottoms) === 760 && outlane.every(s => s.ay === 590 && s.by === 750) && inWall.length === 2 && inWall.every(s => s.ay === 556 && s.by === 622.75) && inWall[0].ax === 90.25 && curveKinds.infloorL >= 3 && curveKinds.infloorR >= 3 && curveKinds.swooshL >= 10 && curveKinds.swooshR >= 10 && curveKinds.slingwall === 2, { inWall: inWall.map(s => [s.ax, s.ay, s.bx, s.by]), curveKinds });
    check('1a. v1.4 Y-분기 포스트 좌우 대칭 (PL 44,590 r5 / PR 314,590 r5)', JSON.stringify(sec.dims.posts) === JSON.stringify([['PL', 44, 590, 5], ['PR', 314, 590, 5]]), sec.dims.posts);
    check('1a. v1.4 분기 암(깔때기 가이드) 좌우 대칭 (38,558)→(44,590) r1.5', JSON.stringify(sec.dims.branchSegs) === JSON.stringify([[38, 558, 44, 590, 1.5], [320, 558, 314, 590, 1.5]]), sec.dims.branchSegs);
    check('1a. drainDanger 센서 y 745 h 45 (745~790)', danger && danger.y === 745 && danger.h === 45, sec.dims.danger);
    // 상단 오브젝트는 기존 자리 그대로
    const bm = t.bumpers.map(b => [b.id, b.x, b.y]);
    const tg = t.targets.map(x => [x.id, x.x, x.y]);
    const sl = t.slings.map(s => [s.id, s.ax, s.ay, s.bx, s.by]);
    sec.top = { bm, tg, sl };
    check('1a. v1.8.0 ref2 오브젝트 좌표: 삼각 범퍼 A(120,250)·B(238,250)·C(179,340) · 가로 1줄 타깃 1·2·3 (y=445) · 슬링샷 플리퍼 옆(556~622.75)',
      JSON.stringify(bm) === JSON.stringify([['A', 120, 250], ['B', 238, 250], ['C', 179, 340]]) &&
      JSON.stringify(tg) === JSON.stringify([['T1', 119, 445], ['T2', 179, 445], ['T3', 239, 445]]) &&
      JSON.stringify(sl) === JSON.stringify([['SL', 90.25, 556, 136.5, 622.75], ['SR', 267.75, 556, 221.5, 622.75]]), sec.top);
  })();

  // 1b. 중앙 드레인 갭 (기본 32.39 / N03 25.32) 유지
  (function () {
    const w = P.createWorld();
    const g0 = P.measureDrainGap(w);
    P.setFlipperLength(w, P.FLIP_LEN_MAX);
    for (let i = 0; i < 40; i++) P.step(w, P.DT);
    const gMax = P.measureDrainGap(w);
    sec.gap = { base: +g0.toFixed(2), max: +gMax.toFixed(2), lenMax: w.flippers[0].len, flips: w.flippers.map(f => [f.len, f.py]) };
    check('1b. 기본 드레인 갭 32.39px (±0.05)', Math.abs(g0 - 32.39) < 0.05, sec.gap.base);
    check('1b. N03 최대 확장 갭 25.32px (±0.05)', w.flippers[0].len === 74 && Math.abs(gMax - 25.32) < 0.05, sec.gap.max);
    check('1b. 두 갭 모두 공 지름 20px보다 큼 (통과 여유 12.4 / 5.3px)', g0 - 20 > 12 && gMax - 20 > 5, sec.gap);
  })();

  // 1c. 아웃레인/인레인 폭 및 비율
  (function () {
    // v1.4: 레일 44/314 · 분기 포스트(y590 r5) 옆 통과 폭 23px · 레일 아래 통과 폭 26px
    const railX = P.OUTLANE_RAIL_X;                     // 44
    const wallX = 14, guideTopX = 78, center = 179;
    const outClear = (railX - P.WALL_R) - (wallX + P.WALL_R);          // 26
    const outClearAtPost = (railX - P.BRANCH_POST_R) - (wallX + P.WALL_R);  // 23
    const outCenterW = railX - wallX;                                  // 30
    const inClear = (guideTopX - P.WALL_R) - (railX + P.WALL_R);       // 30
    const inCenterW = guideTopX - railX;                               // 34
    const armClearAtTip = (P.BRANCH_ARM_TX - P.BRANCH_ARM_R) - (wallX + P.WALL_R);  // 20.5
    sec.widths = {
      railX, rightRailX: 358 - railX, outClear, outClearAtPost, outCenterW, inClear, inCenterW, armClearAtTip,
      outShareCenterPct: +(outCenterW / (outCenterW + inCenterW) * 100).toFixed(1),
      inShareCenterPct: +(inCenterW / (outCenterW + inCenterW) * 100).toFixed(1),
      ballDia: P.BALL_R * 2
    };
    check('1c. 아웃레인 통과 폭 26px (공 20px 통과 가능, 벽·레일 표면 간)', outClear === 26 && outClear > P.BALL_R * 2, sec.widths);
    check('1c. 분기 포스트 옆 통과 폭 23px · 분기 암 윗끝 틈 20.5px (> 공 지름 20px)', outClearAtPost === 23 && outClearAtPost > 20 && armClearAtTip === 20.5 && armClearAtTip > 20, sec.widths);
    check('1c. 인레인 입구 중심선 34px (아웃레인 30px, 레일 44/314)', outCenterW === 30 && inCenterW === 34 && railX === 44, sec.widths);
    const outX = P.createWorld().table.segments.filter(s => s.kind === 'outlane').map(s => s.ax).sort((a, b) => a - b);
    sec.rails = outX;
    check('1c. 좌우 대칭 (레일 44 / 314)', JSON.stringify(outX) === JSON.stringify([44, 314]), outX);
  })();

  // 1d. 실제 물리 통과: 아웃레인 채널(통과 폭 전체) → 드레인, 인레인 → 플리퍼 복귀
  (function () {
    function dropAt(x0, y0, vx, vy, maxSteps) {
      const w = P.createWorld();
      P.spawnBall(w, x0, y0, vx || 0, vy || 0);
      let drainX = null, drainStep = -1, trace = [];
      for (let i = 0; i < (maxSteps || 420); i++) {
        P.step(w, P.DT);
        for (const ev of w.events) if (ev.type === 'drain' && drainX == null) { drainX = ev.x; drainStep = i; }
        if (w.balls.length && i % 15 === 0) trace.push([Math.round(w.balls[0].x), Math.round(w.balls[0].y)]);
        if (!w.balls.length) break;
      }
      return { drains: w.stats.drains, flipperHits: w.stats.flipperHits, drainX, drainStep, trace };
    }
    const res = {};
    // 아웃레인 통과 대역 전체(공 중심 26~28 / 우측 330~332)에서 모두 통과해야 한다
    for (const [name, x] of [['L_out_26.2', 26.2], ['L_out_27', 27], ['L_out_27.8', 27.8], ['R_out_330.2', 330.2], ['R_out_331', 331], ['R_out_331.8', 331.8]]) {
      const r = dropAt(x, 560, 0, 60);
      res[name] = { drainX: r.drainX != null ? +r.drainX.toFixed(1) : null, flipperHits: r.flipperHits, drainStep: r.drainStep };
      const sideOk = name[0] === 'L' ? (r.drainX != null && r.drainX < 34) : (r.drainX != null && r.drainX > 326);
      check('1d. 아웃레인 통과 ' + name + ' → 사이드 드레인(플리퍼 0)', r.drains === 1 && r.flipperHits === 0 && sideOk, res[name]);
    }
    // 인레인: 입구 여러 지점에서 플리퍼 구역으로 복귀 (플리퍼 접촉 또는 중앙 드레인 — 아웃레인 채널로 빠지지 않음)
    let inWithHit = 0;
    for (const [name, x] of [['L_in_56', 56], ['L_in_62', 62], ['L_in_68', 68], ['L_in_74', 74], ['R_in_302', 302], ['R_in_296', 296], ['R_in_290', 290], ['R_in_284', 284]]) {
      const r = dropAt(x, 560, 0, 60);
      const center = r.drainX != null && r.drainX > 120 && r.drainX < 240;
      res[name] = { drainX: r.drainX != null ? +r.drainX.toFixed(1) : null, flipperHits: r.flipperHits, center };
      if (r.flipperHits >= 1) inWithHit++;
      check('1d. 인레인 복귀 ' + name + ' → 플리퍼 구역 복귀 · 아웃레인 아님', (r.flipperHits >= 1 || center) && !(r.drainX != null && r.drainX < 50), res[name]);
    }
    res.inWithFlipperHit = inWithHit;
    // 분포 측정: 좌측 옆 구간(외벽~인레인 입구)에 균일 낙하 → 아웃레인/인레인 비율
    let outCnt = 0, inCnt = 0, n = 0;
    for (let x = 17; x <= 78; x++) {
      const r = dropAt(x, 560, 0, 80);
      n++;
      if (r.drainX != null && r.drainX < 50) outCnt++;
      else if (r.flipperHits >= 1 || (r.drainX != null && r.drainX > 120)) inCnt++;
    }
    sec.distribution = { n, outlane: outCnt, inlane: inCnt, outPct: +(outCnt / n * 100).toFixed(1), inPct: +(inCnt / n * 100).toFixed(1) };
    check('1d. 균일 낙하 분포: 인레인이 아웃레인보다 우세 (아웃레인 < 45%)', outCnt < inCnt && outCnt / n < 0.45, sec.distribution);
    sec.drops = res;
  })();

  // 1e. 중앙 드레인 갭 물리 통과 (기본 / N03 확장)
  (function () {
    function gapPass(len) {
      const w = P.createWorld();
      if (len > P.FLIP_LEN) { P.setFlipperLength(w, len); for (let i = 0; i < 60; i++) P.step(w, P.DT); }
      P.spawnBall(w, 179, 690, 0, 200);
      let drained = false, drainStep = -1;
      for (let i = 0; i < 60; i++) { P.step(w, P.DT); if (w.stats.drains > 0) { drained = true; drainStep = i; break; } }
      return { drained, drainStep, len: w.flippers[0].len, gap: +P.measureDrainGap(w).toFixed(2) };
    }
    const a = gapPass(70), b = gapPass(74);
    sec.gapPass = { base: a, wide: b };
    check('1e. 기본 갭: 공이 중앙으로 통과해 드레인', a.drained && a.len === 70, a);
    check('1e. N03 확장 갭(25.32px): 공이 통과해 드레인', b.drained && b.len === 74, b);
  })();

  // 1f. 터널링 0 (고속 CCD) — MAX_SUBSTEPS 32 안전 하한 유지
  (function () {
    const need = P.computeSubsteps(P.MAX_SPEED, P.DT);
    sec.substeps = { need, max: P.MAX_SUBSTEPS, base: P.BASE_SUBSTEPS };
    check('1f. MAX_SUBSTEPS 32 (v1.3 상한 다듬기) — 최고 속도 필요분 16의 2배 여유', P.MAX_SUBSTEPS === 32 && need === 16 && need * 2 <= P.MAX_SUBSTEPS, sec.substeps);

    // (i) 최고 속도(2200)로 테이블을 가로질러 쏘아도 벽을 뚫지 않는다
    let maxOv = 0, oob = 0, escaped = 0, finite = true, drains = 0;
    for (const [x, y, vx, vy] of [[30, 400, 2200, 200], [350, 240, -2200, 400], [179, 90, 1400, 2100], [60, 520, 2100, -1500], [300, 520, -2000, -1200]]) {
      const w = P.createWorld();
      P.spawnBall(w, x, y, vx, vy);
      for (let i = 0; i < 240; i++) {
        P.step(w, P.DT);
        if (i % 3 === 0) { const ov = P.measureMaxOverlap(w); if (ov > maxOv) maxOv = ov; }
        for (const b of w.balls) {
          if (!isFinite(b.x + b.y + b.vx + b.vy)) finite = false;
          if (b.x < 12 || b.x > 388 || b.y < -2) escaped++;
        }
        if (!w.balls.length) break;
      }
      oob += w.stats.outOfBounds; drains += w.stats.drains;
      w.events.length = 0;
    }
    sec.tunnel = { maxOverlap: +maxOv.toFixed(3), outOfBounds: oob, escaped, finite, drains, substepsPeak: P.MAX_SUBSTEPS };
    check('1f. 고속 2200 CCD: 관통(maxOverlap) ≤ 0.05px · 월드 이탈 0 · NaN 0', maxOv <= 0.05 && oob === 0 && escaped === 0 && finite, sec.tunnel);

    // (ii) 얇은 분리벽(두께 4px)을 옆에서 최고 속도로 쏘아도 뚫고 레인으로 넘어가지 않는다
    const w = P.createWorld();
    w.table.gate.open = false;
    const b = P.spawnBall(w, 250, 400, P.MAX_SPEED, 0);
    let crossed = false;
    for (let i = 0; i < 30; i++) {
      P.step(w, P.DT);
      if (b.x > 344) crossed = true;
      w.events.length = 0;
    }
    sec.divider = { crossed, finalX: +b.x.toFixed(1), finalVx: +b.vx.toFixed(1) };
    check('1f. 얇은 분리벽(x=344) 고속 충돌: 관통 없음', !crossed && b.x < 344, sec.divider);

    // (iii) 멀티볼 3공 고속 연쇄에서 스파이크 억제 + 관통 0
    const w3 = P.createWorld();
    P.spawnBall(w3, 100, 300, 2200, -400);
    P.spawnBall(w3, 250, 300, -2200, 500);
    P.spawnBall(w3, 179, 150, 900, 2100);
    let ov3 = 0, stepsPeak = 0, oob3 = 0, fin3 = true;
    for (let i = 0; i < 300; i++) {
      P.step(w3, P.DT);
      if (w3.stats.lastSubsteps > stepsPeak) stepsPeak = w3.stats.lastSubsteps;
      if (i % 3 === 0) { const ov = P.measureMaxOverlap(w3); if (ov > ov3) ov3 = ov; }
      for (const bb of w3.balls) if (!isFinite(bb.x + bb.y + bb.vx + bb.vy)) fin3 = false;
      if (!w3.balls.length) break;
    }
    oob3 = w3.stats.outOfBounds;
    sec.multiHigh = { maxOverlap: +ov3.toFixed(3), substepsPeak: stepsPeak, outOfBounds: oob3, finite: fin3 };
    check('1f. 3공 고속 연쇄: substeps ≤ 32 · 관통 ≤ 0.1 · 이탈 0 · NaN 0', stepsPeak <= P.MAX_SUBSTEPS && ov3 <= 0.1 && oob3 === 0 && fin3, sec.multiHigh);
  })();

  out.sections.geometry = sec;
})();

/* ==================== 4. S14 세이프티 범퍼 30초 한시 유지 + 재발동 ==================== */
(function () {
  const sec = {};
  const run = newRunWith(['S14']);
  const b = primaryBall(run);
  const pos = C.TUNE.safetyPos, dur = C.TUNE.safetyDuration;
  check('4. safetyDuration 30s · safetyBlinkLast 5s · 위치 (179,768)', dur === 30 && C.TUNE.safetyBlinkLast === 5 && pos.x === 179 && pos.y === 768 && pos.r === 12, { dur, pos });

  for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
  const sf1 = run.world.table.safety;
  const until1 = run.effects.buf.safetyUntil;
  sec.spawn = { fired: run.effectTotals.S14 || 0, sf: sf1 && { x: sf1.x, y: sf1.y, r: sf1.r }, untilMinusNow: +(until1 - run.time).toFixed(2), flag: run.effects.buf.safetyBumperSpawned };
  check('4. 5회 타격 → 세이프티 범퍼 (179,768) 생성 · 유지 30초 타이머 시작', !!sf1 && sf1.y === 768 && run.effectTotals.S14 === 1 && Math.abs((until1 - run.time) - 30) < 1.2, sec.spawn);

  // HUD: 남은 유지 시간 표시
  const stA = E.getStatus(run).find(s => s.id === 'S14');
  const chA = E.getChallengeHud(run);
  sec.hud30 = { status: stA, ch: { id: chA.id, state: chA.state, countText: chA.countText, timeLeft: chA.timeLeft != null ? +chA.timeLeft.toFixed(1) : null, barFrac: chA.barFrac != null ? +chA.barFrac.toFixed(2) : null, note: chA.note } };
  check('4. getStatus S14 active + "안전 범퍼 Ns" 남은 시간', stA && stA.state === 'active' && /^안전 범퍼 \d+s$/.test(stA.text), sec.hud30.status);
  check('4. ACTIVE CHALLENGE S14 active: 남은 시간·진행 바 표시', chA.id === 'S14' && chA.state === 'active' && /안전 범퍼 \d+s/.test(chA.countText) && chA.timeLeft > 28 && chA.timeLeft <= 30 && chA.barFrac > 0.9, sec.hud30.ch);

  // 유지 중 추가 타격: 중복 생성·타이머 리셋 없음
  for (let i = 0; i < 6; i++) hitBumper(run, i % 3, b);
  sec.noReset = { untilSame: run.effects.buf.safetyUntil === until1, fired: run.effectTotals.S14, exists: !!run.world.table.safety };
  check('4. 배치 중 추가 타격: 중복·중첩 없음, 타이머 리셋 없음', run.effects.buf.safetyUntil === until1 && run.effectTotals.S14 === 1 && !!run.world.table.safety, sec.noReset);

  // 공을 레인에 정지시킨 채 30초 경과 (실제 고정 스텝)
  P.setFlipper(run.world, 'L', false); P.setFlipper(run.world, 'R', false);
  park(run);
  const spawnTime = until1 - 30;
  let midHeld = null, expiredAt = null, expireFlash = false;
  for (let steps = 0; steps < 60 * 36; steps++) {
    G.stepRun(run); park(run);
    drainFlashes(run).forEach(f => { if (f.kind === 'safetyExpire') expireFlash = true; });
    const since = run.time - spawnTime;
    if (!midHeld && since >= 24.0) {
      const st = E.getStatus(run).find(x => x.id === 'S14');
      const c = E.getChallengeHud(run);
      midHeld = { at: +since.toFixed(2), exists: !!run.world.table.safety, left: +(run.effects.buf.safetyUntil - run.time).toFixed(2), status: st && st.text, hud: c && c.countText, hudTime: c && c.timeLeft != null ? +c.timeLeft.toFixed(1) : null };
    }
    if (!run.world.table.safety && expiredAt == null) { expiredAt = since; break; }
    if (run.phase !== 'playing') break;
  }
  sec.lifetime = {
    midHeld,
    expiredAt: expiredAt != null ? +expiredAt.toFixed(2) : null,
    expireFlash,
    existsAfter: !!run.world.table.safety,
    flagAfter: run.effects.buf.safetyBumperSpawned,
    phase: run.phase
  };
  check('4. 유지 중 24초 시점: 범퍼 존재 · HUD "안전 범퍼 Ns" 감소 표시', midHeld && midHeld.exists && midHeld.left > 4 && midHeld.left <= 6 && /안전 범퍼 \d+s/.test(midHeld.status) && /안전 범퍼 \d+s/.test(midHeld.hud), midHeld);
  check('4. 설치 후 30초 경과 → 자동 소멸 (safetyExpire 연출 · flag 해제)', expiredAt != null && run.world.table.safety === null && run.effects.buf.safetyBumperSpawned === false && expireFlash === true, sec.lifetime);
  check('4. 소멸 시점이 설치 후 약 30초 (29.5~31.5s)', expiredAt != null && Math.abs(expiredAt - 30) < 1.5, expiredAt);

  // 소멸 후 HUD → 다시 5회 카운트 모드 (0/5)
  const stAfter = E.getStatus(run).find(s => s.id === 'S14');
  sec.hudAfterExpire = stAfter;
  // v1.5.1 의도 변경: 개발자 용어 '오브젝트' → '장치'
  check('4. 소멸 후 HUD: 다시 "장치 0/5" 카운트 모드', stAfter && stAfter.state !== 'active' && stAfter.text === '장치 0/5', stAfter);

  // 조건 재달성 → 재생성
  for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
  const sf2 = run.world.table.safety;
  sec.respawn = { fired: run.effectTotals.S14 || 0, sf: sf2 && { x: sf2.x, y: sf2.y }, untilMinusNow: +(run.effects.buf.safetyUntil - run.time).toFixed(2) };
  check('4. 소멸 후 5회 다시 달성 → 세이프티 범퍼 재생성 (발동 2회, 새 30초 타이머)', !!sf2 && sf2.y === 768 && run.effectTotals.S14 === 2 && Math.abs((run.effects.buf.safetyUntil - run.time) - 30) < 1.2, sec.respawn);

  // 재생성 후 30초 다시 경과 → 소멸 (2회차)
  park(run);
  let expired2 = false;
  for (let i = 0; i < 60 * 33 && run.phase === 'playing'; i++) {
    G.stepRun(run); park(run);
    if (!run.world.table.safety) { expired2 = true; break; }
  }
  sec.respawnExpire = { expired2, fired: run.effectTotals.S14, safety: !!run.world.table.safety };
  check('4. 2회차 세이프티 범퍼도 30초 뒤 소멸', expired2 && run.world.table.safety === null && run.effectTotals.S14 === 2, sec.respawnExpire);

  // 스테이지가 바뀌면 세이프티 범퍼·타이머 초기화
  const run2 = newRunWith(['S14']);
  const b2 = primaryBall(run2);
  for (let i = 0; i < 5; i++) hitBumper(run2, i % 3, b2);
  const had = !!run2.world.table.safety;
  G.startStage(run2, 2);
  sec.stageReset = { had, after: !!run2.world.table.safety, flag: run2.effects.buf.safetyBumperSpawned, until: run2.effects.buf.safetyUntil };
  check('4. 새 스테이지 시작 시 세이프티 범퍼/타이머 초기화', had && run2.world.table.safety === null && run2.effects.buf.safetyBumperSpawned === false && run2.effects.buf.safetyUntil === 0, sec.stageReset);

  out.sections.safety = sec;
})();

/* ==================== 5. 콤보 마일스톤 즉시 보너스 (×5 +300 / ×10 +700) ==================== */
(function () {
  const sec = {};
  check('5. comboMilestone: ×5 / ×10만 마일스톤 (그 외 0)', C.comboMilestone(4) === 0 && C.comboMilestone(5) === 5 && C.comboMilestone(7) === 0 && C.comboMilestone(9) === 0 && C.comboMilestone(10) === 10 && C.comboMilestone(11) === 0, null);
  check('5. 보너스 상수: ×5 +300 / ×10 +700 (effect)', C.TUNE.comboMilestone5 === 300 && C.TUNE.comboMilestone10 === 700 && C.comboMilestoneBonus(5) === 300 && C.comboMilestoneBonus(10) === 700, C.TUNE);

  // 5a. 체인 1회차: 범퍼 10회 + 타깃 1회(11th) — ×5 / ×10 지급, 그 외 미지급
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const rows = [];
    for (let i = 1; i <= 11; i++) {
      run.flashes.length = 0; run.popups.length = 0;
      const s0 = run.score, e0 = run.scoreSrc.effect;
      let msFlash = null;
      if (i <= 10) hitBumper(run, i % 3, b); else hitTarget(run, 0, b);
      const p = hitPopups(run)[0];
      rows.push({ i, combo: p && p.combo, milestone: p && p.milestone, total: p && p.total, base: p && p.base, effect: p && p.effect, delta: run.score - s0, effDelta: run.scoreSrc.effect - e0, hasEffect: p && p.hasEffect });
      void msFlash;
    }
    sec.chain = rows;
    check('5a. ×5 즉시 +300: 5번째 팝업 total 450 (기본 150 + ✦ 300), effect 집계 +300', rows[4].combo === 5 && rows[4].milestone === 5 && rows[4].total === 450 && rows[4].base === 150 && rows[4].effect === 300 && rows[4].effDelta === 300 && rows[4].hasEffect, rows[4]);
    check('5a. ×10 즉시 +700: 10번째 팝업 total 850 (기본 150 + ✦ 700)', rows[9].combo === 10 && rows[9].milestone === 10 && rows[9].total === 850 && rows[9].base === 150 && rows[9].effect === 700 && rows[9].effDelta === 700, rows[9]);
    const others = rows.filter((r, idx) => idx !== 4 && idx !== 9);
    check('5a. 다른 콤보(1~4,6~9,11)에서는 마일스톤·보너스 미지급', others.every(r => r.milestone === 0 && r.effect === 0 && r.effDelta === 0 && r.total === r.base), others.map(r => [r.i, r.milestone, r.effect]));
    check('5a. 각 마일스톤은 같은 체인에서 1회만 지급', rows.filter(r => r.milestone === 5).length === 1 && rows.filter(r => r.milestone === 10).length === 1, rows.map(r => r.milestone));
    // scoreSrc.effect 합 == 팝업 effect 합, run.score == base+effect+synergy
    const srcSum = run.scoreSrc.base + run.scoreSrc.effect + run.scoreSrc.synergy;
    check('5a. scoreSrc 합 == run.score (effect 300+700 누적)', srcSum === run.score && run.scoreSrc.effect === 1000 && run.runScoreSrc.effect === 1000, { srcSum, score: run.score, src: run.scoreSrc });
    check('5a. 보너스는 효과 발동(effectTotals)으로 집계되지 않음', Object.keys(run.effectTotals).length === 0, run.effectTotals);
  })();

  // 5b. 플리퍼 초기화 후 새 체인에서 다시 획득 가능
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    for (let i = 0; i < 5; i++) hitBumper(run, i % 3, b);
    const e1 = run.scoreSrc.effect, c1 = C.getComboForBall(run, b.id);
    flipperHit(run, 'L', true);                      // 플리퍼 접촉 → 이 공 콤보 초기화
    const cAfterFlip = C.getComboForBall(run, b.id);
    const rows = [];
    for (let i = 1; i <= 5; i++) {
      run.popups.length = 0; run.flashes.length = 0;
      hitTarget(run, i % 3, b);
      const p = hitPopups(run)[0];
      rows.push({ i, combo: p && p.combo, milestone: p && p.milestone, effect: p && p.effect, total: p && p.total });
    }
    const e2 = run.scoreSrc.effect;
    sec.newChain = { c1, cAfterFlip, e1, e2, rows };
    check('5b. 플리퍼 접촉 → 콤보 0으로 초기화', c1 === 5 && cAfterFlip === 0, sec.newChain);
    check('5b. 새 체인 5번째에서 ×5 +300 재획득 (effect 누적 600)', rows[4].combo === 5 && rows[4].milestone === 5 && rows[4].effect === 300 && e1 === 300 && e2 === 600, sec.newChain);
  })();

  // 5c. 가상 충돌 제외 · 공별 독립 · N05 연동
  (function () {
    // 가상 충돌은 콤보/마일스톤에 관여하지 않는다 (S13: 실제 4회 + 5번째 실제 타격 시 가상 2회 발생)
    const run = newRunWith(['S13']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitBumper(run, 1, b); hitBumper(run, 2, b);   // 3 distinct → S13 pending
    run.popups.length = 0;
    const s0 = run.score, e0 = run.scoreSrc.effect, c0 = C.getComboForBall(run, b.id);
    hitBumper(run, 0, b);                                              // 실제 4번째(콤보 4) + 가상 2회
    const cAfter4 = C.getComboForBall(run, b.id);
    const p4 = hitPopups(run);
    run.popups.length = 0;
    hitBumper(run, 1, b);                                              // 실제 5번째(콤보 5) → +300, 가상은 콤보 없음
    const cAfter5 = C.getComboForBall(run, b.id);
    const p5 = hitPopups(run);
    const real5 = p5.find(p => !p.virtual), virt5 = p5.filter(p => p.virtual);
    sec.virtual = { s0, e0, c0, cAfter4, p4Count: p4.length, p4Virtual: p4.filter(p => p.virtual).length, cAfter5, real5: real5 && { combo: real5.combo, milestone: real5.milestone, effect: real5.effect }, virt5: virt5.map(p => ({ combo: p.combo, milestone: p.milestone, effect: p.effect })) };
    // 4번째 실제 타격이 S13 발동? 아니다(3번째에 발동). 4번째는 가상 2회(콤보 0).
    check('5c. 가상 충돌 팝업은 combo 0 / milestone 0 / effect 0', p4.filter(p => p.virtual).length === 2 && p4.filter(p => p.virtual).every(p => p.combo === 0 && p.milestone === 0 && p.effect === 0), sec.virtual);
    check('5c. 실제 타격만 콤보 증가(4→5) · ×5 보너스도 실제 타격 거래에 1회', cAfter4 === 4 && cAfter5 === 5 && real5 && real5.combo === 5 && real5.milestone === 5 && real5.effect === 300 && virt5.every(p => p.combo === 0 && p.milestone === 0), sec.virtual);

    // 직접 virtualHit 호출은 콤보·마일스톤에 영향 없음
    const runV = newRunWith([]);
    const bv = primaryBall(runV);
    for (let i = 0; i < 4; i++) hitBumper(runV, i % 3, bv);
    runV.popups.length = 0;
    const eV0 = runV.scoreSrc.effect;
    C.virtualHit(runV, 'bumper', 0, { cause: 'TEST' });
    C.virtualHit(runV, 'target', 0, { cause: 'TEST' });
    sec.virtualDirect = { combo: C.getComboForBall(runV, bv.id), effDelta: runV.scoreSrc.effect - eV0, popups: hitPopups(runV).map(p => ({ virtual: p.virtual, combo: p.combo, milestone: p.milestone })) };
    check('5c. virtualHit 직접 호출: 콤보 유지 · 마일스톤 보너스 0', sec.virtualDirect.combo === 4 && sec.virtualDirect.effDelta === 0 && sec.virtualDirect.popups.every(p => p.virtual && p.combo === 0 && p.milestone === 0), sec.virtualDirect);

    // 공별 독립: 공 A(4)는 그대로, 공 B가 5회 → B만 +300
    const runM = newRunWith([]);
    const w = runM.world, a = primaryBall(runM);
    const b2 = P.spawnBall(w, 120, 200, 0, 0); b2.extra = true; runM.ballMeta[b2.id] = { extra: true };
    park(runM);
    for (let i = 0; i < 4; i++) hitBumper(runM, i % 3, a);
    const eA0 = runM.scoreSrc.effect;
    for (let i = 0; i < 5; i++) hitBumper(runM, i % 3, b2);
    sec.perBall = { comboA: C.getComboForBall(runM, a.id), comboB: C.getComboForBall(runM, b2.id), effGain: runM.scoreSrc.effect - eA0 };
    check('5c. 공별 독립: A(4) 유지 · B만 ×5 +300 지급', sec.perBall.comboA === 4 && sec.perBall.comboB === 5 && sec.perBall.effGain === 300, sec.perBall);
  })();

  // 5d. N05 콤보 체인지(+500) 연동: 4번째 충돌에서 +500, 5번째 충돌에서 +300 — 같은 단일 팝업 규칙 유지
  (function () {
    const run = newRunWith(['N05']);
    const b = primaryBall(run);
    hitBumper(run, 0, b); hitTarget(run, 0, b); hitSling(run, 0, b);
    run.popups.length = 0;
    hitTarget(run, 1, b);                       // 4번째 충돌 → N05 발동 +500 (콤보 4)
    const p4 = hitPopups(run)[0];
    run.popups.length = 0;
    hitTarget(run, 2, b);                       // 5번째 충돌 → 콤보 ×5 +300 (N05는 쿨다운)
    const p5 = hitPopups(run)[0];
    sec.n05 = { fired: run.effectTotals.N05 || 0, p4: p4 && { combo: p4.combo, total: p4.total, base: p4.base, effect: p4.effect }, p5: p5 && { combo: p5.combo, milestone: p5.milestone, total: p5.total, base: p5.base, effect: p5.effect }, n4: hitPopups(run).length };
    check('5d. N05 4번째 충돌: 단일 팝업 300+500=800 (base 300 + effect 500)', run.effectTotals.N05 === 1 && p4 && p4.combo === 4 && p4.total === 800 && p4.base === 300 && p4.effect === 500, sec.n05.p4);
    check('5d. 5번째 충돌: 단일 팝업 300+300=600 (×5 milestone, ✦ 표시 규칙)', p5 && p5.combo === 5 && p5.milestone === 5 && p5.total === 600 && p5.base === 300 && p5.effect === 300, sec.n05.p5);
  })();

  out.sections.combo = sec;
})();

/* ==================== 6. 목표 점수 원복 (v1.5.2: 10,000 / 20,000 / 보스 HP 100) ==================== */
(function () {
  const sec = {};
  const s1 = G.STAGES[1], s2 = G.STAGES[2], s3 = G.STAGES[3];
  sec.stages = { g1: s1.goal, g2: s2.goal, g3boss: s3.bossHp };
  check('6. GAME1 10,000 / GAME2 20,000 / GAME3 보스 HP 100 (v1.5.2 원복)', s1.goal === 10000 && s2.goal === 20000 && s3.bossHp === 100, sec.stages);

  // GAME 1: 9,999는 미클리어, 10,000에서 클리어
  const r1 = G.createRun(11); G.startRun(r1);
  check('6. GAME1 시작 목표 10,000 · bossHp 0', r1.goal === 10000 && r1.stageKind === 'normal', { goal: r1.goal });
  r1.score = 9999; G.stepRun(r1);
  const notYet = r1.phase === 'playing';
  r1.score = 10000; G.stepRun(r1);
  sec.g1 = { notYet, phase: r1.phase, cleared: r1.lastResult && r1.lastResult.cleared, goal: r1.lastResult && r1.lastResult.goal };
  check('6. GAME1 9,999 미클리어 → 10,000 클리어(result)', notYet && r1.phase === 'result' && r1.lastResult.cleared === true && r1.lastResult.goal === 10000, sec.g1);

  // GAME 2: 19,999 미클리어 → 20,000 클리어
  const r2 = G.createRun(12); G.startRun(r2);
  G.startStage(r2, 2);
  check('6. GAME2 시작 목표 20,000 (정예)', r2.goal === 20000 && r2.stageKind === 'elite', { goal: r2.goal });
  r2.score = 19999; G.stepRun(r2);
  const notYet2 = r2.phase === 'playing';
  r2.score = 20000; G.stepRun(r2);
  sec.g2 = { notYet2, phase: r2.phase, cleared: r2.lastResult && r2.lastResult.cleared, goal: r2.lastResult && r2.lastResult.goal };
  check('6. GAME2 19,999 미클리어 → 20,000 클리어(result)', notYet2 && r2.phase === 'result' && r2.lastResult.cleared === true && r2.lastResult.goal === 20000, sec.g2);

  // GAME 3: 보스 HP 100 (max 100) — 직접 타격 10회(-10)로 격파
  const r3 = G.createRun(13); G.startRun(r3);
  G.startStage(r3, 3);
  sec.g3start = { bossHp: r3.bossHp, bossMaxHp: r3.bossMaxHp, kind: r3.stageKind };
  check('6. GAME3 시작 보스 HP 100 / 100', r3.phase === 'playing' && r3.bossHp === 100 && r3.bossMaxHp === 100 && r3.stageKind === 'boss', sec.g3start);
  const bossIdx = r3.world.table.targets.findIndex(t => t.kind === 'boss');
  let nHits = 0;
  while (r3.phase === 'playing' && nHits < 15) { hitTarget(r3, bossIdx); nHits++; }
  sec.g3end = { hits: nHits, bossHp: r3.bossHp, phase: r3.phase, cleared: r3.lastResult && r3.lastResult.cleared };
  check('6. 보스 HP 100 → 직접 타격 10회(-10)로 HP 0 · 승리 result', nHits === 10 && r3.bossHp === 0 && r3.phase === 'result' && r3.lastResult.cleared === true, sec.g3end);

  out.sections.goals = sec;
})();

/* ==================== 7. 기존 17종 효과 · 5종 시너지 회귀 기준값 ==================== */
(function () {
  const ids = E.EFFECTS.map(d => d.id);
  sec_effect_ids: {
    const expect = ['N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N08', 'S11', 'S13', 'S14', 'S16', '17'.replace('17', 'S17'), 'R19', 'R20', 'R21', 'L26', 'L27'];
    check('7. 효과 17종 ID 불변', JSON.stringify(ids) === JSON.stringify(expect) && ids.length === 17, ids);
    check('7. 시너지 5종 (N01+S13, S13+R20, S11+R19, S17+R21, R19+L27)', S.LIST.length === 5 && S.LIST.map(x => x.id).join(',') === 'N01+S13,S13+R20,S11+R19,S17+R21,R19+L27', S.LIST.map(x => x.id));
    const s14 = E.defOf('S14');
    check('7. S14 효과 설명 30초 한시 반영', /30초/.test(s14.effect) && /재생성/.test(s14.effect), s14.effect);
  }
  out.sections.registry = { effects: ids.length, synergies: S.LIST.length };
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v13.json', JSON.stringify(out, null, 1));
console.log('v1.3 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
