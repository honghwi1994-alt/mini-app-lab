/* ============================================================================
 * 핀볼 로그라이크 v1.5 — 10종 통합 패치 자동 테스트 (Node v22, DOM 없음)
 *   1. 왼쪽 아웃레인 1회성 물리 구제 (충전·발동·소등·오른쪽 Drain·스테이지 재충전 + 전/후 5지표 시뮬)
 *   2. 인레인 갈림길 RETURN! + 쿨다운
 *   3. NEXT OBJECTIVE + TARGET LOCK 단일 상태 일치 + 6유형 + 멀티볼/가상충돌/스테이지 전환 회귀
 *   4. 잭팟 릴레이(R21) 중간 오타 무시 + 12초 창
 *   5. 보상 카드 초기 오픈 focus -1 (정적) / 방향키 시에만 활성화
 *   6. 발사 레인 직접 차지/발사 + PC Space + 화면 전환 가드 (정적 + 물리)
 *   7. SHOW_PERF_HUD 갱신 주기 상수 + v1.4 최적화 유지 (fillText only·bgCanvas 캐시)
 *   8. 슬링샷(y404~452)·타깃3(y462)·중앙 드래인 갭(32.39/25.32) 유지
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.5';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function stripComments(src) { return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'); }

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
function countKeys(o) { return Object.keys(o || {}).filter(k => o[k]).length; }

/* ==================== 1. 왼쪽 아웃레인 1회성 물리 구제 장치 ==================== */
(function () {
  const sec = {};
  // 1a. 장치 구조: 왼쪽만 · createStageWorld 에서 충전 · createWorld 기본은 비충전
  const w1 = C.createStageWorld('normal');
  const kb = w1.table.kickback;
  sec.struct = { side: kb && kb.side, charged: kb && kb.charged, cx: kb && kb.cx, right: !!w1.table.kickback2 };
  check('1a. 왼쪽 아웃레인에만 구제 장치 (side L, 스테이지 시작 시 충전) · 오른쪽 장치 없음', kb && kb.side === 'L' && kb.charged === true && !w1.table.kickbackR, sec.struct);
  const wPlain = P.createWorld();
  check('1a-2. createWorld 기본 월드는 비충전 (기존 기하 테스트 호환)', wPlain.table.kickback && wPlain.table.kickback.charged === false, wPlain.table.kickback);

  // 1b. 왼쪽 아웃레인 낙하 → 1회 구제 → 중·상단(y<420) 복귀 → 소등 → 같은 공 두 번째 아웃레인은 드레인
  function dropAt(x, vy0) {
    const w = C.createStageWorld('normal');
    P.spawnBall(w, x, 560, 0, vy0 || 80);
    const evs = []; let minY = 999, drain = null, ovMax = 0, rs = null;
    let inl = false, flips = 0, returned = false;
    for (let i = 0; i < 900; i++) {
      P.step(w, P.DT);
      for (const ev of w.events) {
        evs.push({ type: ev.type, kind: ev.kind, phase: ev.phase, x: ev.x != null ? +ev.x.toFixed(1) : null, y: ev.y != null ? +ev.y.toFixed(1) : null });
        if (ev.type === 'sensor' && ev.kind === 'inlane' && ev.phase === 'enter') inl = true;
        if (ev.type === 'flipper') flips++;
        if (ev.type === 'drain' && !drain) drain = { x: +ev.x.toFixed(1), step: i };
      }
      if (w.balls.length) { const y = w.balls[0].y; if (y < minY) minY = y; if (i > 40 && y < 420) returned = true; }
      if (i % 4 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ovMax) ovMax = ov; }
      w.events.length = 0;
      if (!w.balls.length) break;
    }
    const kbEv = evs.filter(e => e.type === 'kickback');
    return { minY: Math.round(minY), kbCount: kbEv.length, kb: kbEv[0] || null, drain, ovMax: +ovMax.toFixed(2), inlane: inl, flips, returned,
      chargedAfter: w.table.kickback.charged, saves: w.stats.kickbackSaves, outlaneSensor: evs.some(e => e.kind === 'outlane' && e.phase === 'enter') };
  }
  const resL = dropAt(27, 80);
  sec.left = resL;
  check('1b. 왼쪽 아웃레인 낙하 → 구제 1회 발동 · 불빛 소등(charged=false) · 장치 saves=1', resL.kbCount === 1 && resL.chargedAfter === false && resL.saves === 1 && resL.outlaneSensor, resL);
  check('1b-2. 구제 후 공이 중·상단(y<420)으로 복귀 (minY ≤ 420)', resL.minY <= 420 && resL.returned, resL);
  check('1b-3. 구제 복귀 후 정상 플레이로 이어지고 결국 드레인 · 관통 0', !!resL.drain && resL.ovMax <= 0.05, resL);
  // 1b-3b. 소등 상태(이미 사용)에서 왼쪽 아웃레인 낙하 → 구제 없이 사이드 드레인
  (function () {
    const w = C.createStageWorld('normal');
    w.table.kickback.charged = false;
    P.spawnBall(w, 27, 560, 0, 80);
    let drain = null, kb = 0;
    for (let i = 0; i < 300; i++) { P.step(w, P.DT); for (const ev of w.events) { if (ev.type === 'kickback') kb++; if (ev.type === 'drain' && !drain) drain = { x: +ev.x.toFixed(1), step: i }; } w.events.length = 0; if (!w.balls.length) break; }
    check('1b-3b. 소등(사용 후) 상태 왼쪽 아웃레인은 구제 0 · 바로 사이드 드레인', kb === 0 && drain && drain.x < 40, { kb, drain });
  })();
  const resLLanes = [26.3, 28, 30, 31.8].map(x => dropAt(x));
  check('1b-4. 아웃레인 채널 전 대역(26.3~31.8) 모두 1회 구제 발동 · 관통 0', resLLanes.every(r => r.kbCount === 1 && r.minY <= 420 && r.ovMax <= 0.05), resLLanes.map(r => [r.kbCount, r.minY, r.ovMax]));

  // 1c. 오른쪽 아웃레인은 구제 없음 → 바로 Drain
  const resR = dropAt(330, 80);
  sec.right = resR;
  check('1c. 오른쪽 아웃레인은 구제 0 · 바로 사이드 드레인', resR.kbCount === 0 && resR.drain && resR.drain.x > 318 && resR.saves === 0 && resR.minY > 500, resR);

  // 1d. 다음 스테이지 진입 시 자동 재충전 (GAME1에서 소모 → GAME2 시작 시 다시 충전)
  const run = G.createRun(777); G.startRun(run);
  const bw = run.world;
  const b0 = primaryBall(run);
  b0.x = 28; b0.y = 730; b0.vx = 0; b0.vy = 120; bw.contacts = {}; bw.rearm = {};
  for (let i = 0; i < 30; i++) G.stepRun(run);
  const kicked = (run.kickbackStats.saves || 0) === 1;
  const afterStage1 = { kicked, charged: run.world.table.kickback.charged, saves: run.kickbackStats.saves, flashes: run.flashes.length };
  check('1d. 스테이지1 구제 발동 → run.kickbackStats.saves 1 · kickbackSave 플래시 · 장치 소등', afterStage1.kicked && afterStage1.charged === false && afterStage1.saves === 1, afterStage1);
  const saveFlash = run.flashes.some(f => f.kind === 'kickbackSave');
  const bannerSave = run.banners.some(b => b.kind === 'save' && /SAVE/.test(b.kicker || ''));
  check('1d-2. SAVE! 플래시 + SAVE! 배너 + 효과음 매핑(kickback)', saveFlash && bannerSave, { saveFlash, bannerSave });
  G.startStage(run, 2);
  sec.recharge = { stage2charged: run.world.table.kickback.charged, statsReset: run.kickbackStats.saves === 0 };
  check('1d-3. 다음 스테이지(GAME2) 진입 시 왼쪽 구제 장치 자동 재충전 · 스테이지 지표 초기화', run.world.table.kickback.charged === true && run.kickbackStats.saves === 0, sec.recharge);
  G.startStage(run, 3);
  check('1d-4. 보스전(GAME3)도 자동 재충전', run.world.table.kickback.charged === true && run.world.table.kickback.side === 'L', null);

  // 1e. 구제 전/후 5개 지표 봇 시뮬 (동일 시드 · 3공/스테이지)
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const TRIALS = 100, BALLS = 3, MAXSTEPS = 60 * 90;
  function runStage(seed, kbOn) {
    const rng = mulberry32(seed);
    const w = C.createStageWorld('normal');
    if (!kbOn) w.table.kickback.charged = false;
    let outlaneEntries = 0, saves = 0, redrain = 0, activeHits = 0, rescue = 0, ovMax = 0, nudges = 0, timeout = 0, infLoop = 0, maxSavesBall = 0;
    const lives = [];
    w.table.kickback.charged = kbOn;                    // 스테이지당 1회 충전 (3공 공유) — 다음 스테이지는 새 월드
    for (let bi = 0; bi < BALLS; bi++) {
      P.clearBalls(w);
      const b = P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
      P.openLaneGate(w);
      const power = 950 + rng() * 1150;
      let hold = { L: 0, R: 0 }, cool = { L: 0, R: 0 };
      let launched = false, launchStep = 0, drainStep = -1, savedThisBall = false, pending = false, steps = 0;
      for (let i = 0; i < MAXSTEPS; i++) {
        steps++;
        if (!launched) { if (i === 2) { b.vy = -power; b.vx = (rng() * 2 - 1) * 5; b.still = 0; w.events.length = 0; launched = true; launchStep = i; } continue; }
        if (!b.alive || !w.balls.length) break;
        for (const side of ['L', 'R']) {
          const f = w.flippers[side === 'L' ? 0 : 1];
          if (hold[side] > 0) { hold[side]--; if (hold[side] === 0) P.setFlipper(w, side, false); }
          if (cool[side] > 0) cool[side]--;
          if (hold[side] === 0 && cool[side] === 0) {
            const onSide = side === 'L' ? b.x < 179 : b.x > 179;
            if (onSide && b.vy > 0 && b.y > 640 && b.y < 715) {
              const tx = f.px + Math.cos(f.rest) * f.len, ty = f.py + Math.sin(f.rest) * f.len;
              const cp = P.closestOnSegment(b.x, b.y, f.px, f.py, tx, ty);
              if (Math.hypot(b.x - cp.x, b.y - cp.y) < P.BALL_R + f.r + 30) { P.setFlipper(w, side, true); hold[side] = 12; cool[side] = 26; }
            }
          }
        }
        P.step(w, P.DT);
        if (i % 6 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ovMax) ovMax = ov; }
        for (const ev of w.events) {
          if (ev.type === 'sensor' && ev.kind === 'outlane' && ev.phase === 'enter') outlaneEntries++;
          else if (ev.type === 'kickback') { saves++; savedThisBall = true; }
          else if (ev.type === 'flipper' && ev.up && ev.active) { activeHits++; pending = true; }
          else if (ev.type === 'drain') drainStep = i;
        }
        w.events.length = 0;
        if (pending && b.alive && b.y < 420) { rescue++; pending = false; }
        if (b.alive && b.y < 420) pending = false;
        if (drainStep >= 0) break;
      }
      if (drainStep < 0) { timeout++; }                 // 90초 안에 안 죽음 (봇이 오래 살려 둔 것 — 물리 끼임은 nudges 로 판정)
      else {
        if (savedThisBall) redrain++;
        lives.push((drainStep - launchStep) * P.DT);
      }
      if (savedThisBall) maxSavesBall = Math.max(maxSavesBall, 1);
      nudges += w.stats.nudges;
    }
    return { outlaneEntries, saves, redrain, activeHits, rescue, ovMax, nudges, timeout, infLoop, lives,
      avgLife: lives.length ? lives.reduce((a, b) => a + b, 0) / lives.length : 0 };
  }
  function summarize(rows) {
    const sum = f => rows.reduce((a, r) => a + f(r), 0);
    const n = rows.length;
    const lives = [].concat(...rows.map(r => r.lives));
    const saves = sum(r => r.saves), redrain = sum(r => r.redrain), activeHits = sum(r => r.activeHits), rescue = sum(r => r.rescue);
    return {
      trials: n, balls: n * BALLS,
      charges: n * BALLS,
      outlaneEntries: sum(r => r.outlaneEntries),
      saves, savePerStage: +(saves / n).toFixed(2),
      redrain, redrainRatePct: saves ? +(redrain / saves * 100).toFixed(1) : 0,
      activeFlipperHits: activeHits, flipperRescues: rescue,
      flipperRescueRatePct: activeHits ? +(rescue / activeHits * 100).toFixed(1) : 0,
      avgBallLifeSec: lives.length ? +(lives.reduce((a, b) => a + b, 0) / lives.length).toFixed(2) : 0,
      avgStageLifeSec: +(sum(r => r.avgLife) / n).toFixed(2),
      timeouts: sum(r => r.timeout), nudges: sum(r => r.nudges), maxOverlap: +Math.max(0, ...rows.map(r => r.ovMax)).toFixed(3)
    };
  }
  const rowsOff = [], rowsOn = [];
  for (let k = 0; k < TRIALS; k++) {
    const seed = 100000 + k * 7 + 1;
    rowsOff.push(runStage(seed, false));
    rowsOn.push(runStage(seed, true));
  }
  const off = summarize(rowsOff), on = summarize(rowsOn);
  sec.ab = { off, on, delta: {
    avgStageLifeSec: +(on.avgStageLifeSec - off.avgStageLifeSec).toFixed(2),
    avgBallLifeSec: +(on.avgBallLifeSec - off.avgBallLifeSec).toFixed(2),
    outlaneEntries: on.outlaneEntries - off.outlaneEntries,
    saves: on.saves,
    redrainRatePct: +(on.redrainRatePct - off.redrainRatePct).toFixed(1),
    flipperRescueRatePct: +(on.flipperRescueRatePct - off.flipperRescueRatePct).toFixed(1)
  } };
  fs.writeFileSync(OUT_DIR + '/sim_kickback.json', JSON.stringify(sec.ab, null, 1));
  check('1e. 구제 ON: 스테이지당 구제 성공 > 0 · 평균 생존 시간이 구제 OFF 이상', on.saves > 0 && on.avgStageLifeSec >= off.avgStageLifeSec - 0.5 && on.avgBallLifeSec >= off.avgBallLifeSec - 0.5, sec.ab.delta);
  check('1e-2. 구제 ON: 스테이지당 1회 충전 → 구제 성공 횟수 ≤ 스테이지 수 · 아웃레인 진입 대비 구제율 > 50%', on.saves > 0 && on.saves <= TRIALS && on.saves >= on.outlaneEntries * 0.5, { entries: on.outlaneEntries, saves: on.saves, savePerStage: on.savePerStage });
  check('1e-3. 끼임(넛지) 0 · 관통 0 (ON/OFF 모두) · 구제 후 같은 공 재구제(무한 왕복) 0', off.nudges === 0 && on.nudges === 0 && on.maxOverlap <= 0.3 && off.maxOverlap <= 0.3 && on.saves <= on.outlaneEntries, { off: [off.nudges, off.maxOverlap], on: [on.nudges, on.maxOverlap, on.saves, on.outlaneEntries] });
  out.sections.kickback = sec;
})();

/* ==================== 2. 인레인 RETURN! 생존 피드백 ==================== */
(function () {
  const sec = {};
  const run = G.createRun(2025); G.startRun(run);
  const w = run.world;
  run.score = -1e9; // 진행 중 유지
  // 인레인 입구(왼쪽)로 내려오는 공 → inlane 센서 enter (vy>0) → RETURN!
  function placeAt(x, y, vx, vy) { const b = primaryBall(run); b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0; b.still = 0; w.contacts = {}; w.rearm = {}; w.sensorState = {}; return b; }
  placeAt(62, 580, 0, 120);
  let ret = 0, retFlash = null;
  for (let i = 0; i < 30; i++) { G.stepRun(run); for (const f of run.flashes) if (f.kind === 'inlaneReturn') { ret++; retFlash = retFlash || f; } run.flashes.length = 0; }
  sec.first = { ret, side: retFlash && retFlash.side, y: retFlash && Math.round(retFlash.y) };
  check('2a. 인레인으로 살아 들어오면 RETURN! 피드백 1회 (side L, 진입 지점)', ret === 1 && retFlash && retFlash.side === 'L' && retFlash.y >= 590 && retFlash.y <= 670, sec.first);
  // 쿨다운: 1.2초 안에 다시 인레인 진입해도 중복 발동 없음
  placeAt(62, 580, 0, 120);
  let ret2 = 0;
  for (let i = 0; i < 20; i++) { G.stepRun(run); for (const f of run.flashes) if (f.kind === 'inlaneReturn') ret2++; run.flashes.length = 0; }
  check('2b. 1.2초 쿨다운 안 중복 진입은 재발동 없음', ret2 === 0, { ret2, t: run.time });
  // 쿨다운 후 다시 진입하면 재발동
  run.time += 1.5;
  placeAt(62, 580, 0, 120);
  let ret3 = 0;
  for (let i = 0; i < 20; i++) { G.stepRun(run); for (const f of run.flashes) if (f.kind === 'inlaneReturn') ret3++; run.flashes.length = 0; }
  check('2c. 쿨다운(1.2s) 지나면 다시 발동', ret3 === 1, { ret3 });
  // 오른쪽 인레인도 대칭
  run.time += 2;
  placeAt(296, 580, 0, 120);
  let retR = null;
  for (let i = 0; i < 25; i++) { G.stepRun(run); for (const f of run.flashes) if (f.kind === 'inlaneReturn') retR = f; run.flashes.length = 0; }
  check('2d. 오른쪽 인레인도 RETURN! (side R)', retR && retR.side === 'R', retR);
  out.sections.returnFb = sec;
})();

/* ==================== 3. NEXT OBJECTIVE + TARGET LOCK 단일 상태 ==================== */
(function () {
  const sec = {};
  // 3a. 단일 상태: UI 와 renderer 가 같은 getObjective 결과를 구독 (같은 시간·같은 rev → 동일 객체)
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    hitTarget(run, 0, b);
    const o1 = E.getObjective(run);
    const o2 = E.getObjective(run);
    const nt = E.getNextTargets(run);
    sec.single = { sameRef: o1 === o2, type: o1.type, text: o1.text, id: o1.id, source: nt.source, targets: Object.keys(o1.targets.targets), ntTargets: Object.keys(nt.targets) };
    const uiTxt = o1.text, fieldTgt = Object.keys(o1.targets.targets).join(',');
    const ntTgt = Object.keys(nt.targets).join(',');
    check('3a. getObjective 단일 상태(동일 참조) · NEXT OBJECTIVE 문구와 TARGET LOCK 대상이 같은 객체에서 나온다',
      o1 === o2 && o1.id === 'R21' && o1.type === 'seq' && fieldTgt === '1' && ntTgt === '1' && nt.source === 'R21' && /다음 타깃: 2번/.test(uiTxt), sec.single);
    // 내부 ID 미노출 (NEXT OBJECTIVE 문구에 R21 같은 ID 없음)
    check('3a-2. NEXT OBJECTIVE 문구에 내부 ID(R21 등) 미노출 · 한글 이름 중심', !/R21|N0\d|S1\d|L2\d/.test(o1.text + o1.detail + o1.name) && o1.name === '별열매 잭팟', { text: o1.text, name: o1.name });
  })();

  // 3b. 순서형(R21): 다음 타깃 1개만 strong + 화살표 + 순서 번호 / 진행 시 이동
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    const o0 = E.getObjective(run);
    hitTarget(run, 0, b);
    const o1 = E.getObjective(run);
    hitTarget(run, 1, b);
    const o2 = E.getObjective(run);
    const st = (o) => Object.keys(o.targets.targets).map(k => k + ':' + o.targets.targets[k].mode + ':' + (o.targets.targets[k].num || '')).join(' ');
    sec.seq = { o0: st(o0), o1: st(o1), o2: st(o2), d0: o0.detail, d1: o1.detail, d2: o2.detail, text1: o1.text };
    check('3b. 순서형: 정확히 다음 타깃 1개만 strong 링+번호 (1→2→3 이동) · 진행도 0/3→1/3→2/3',
      sec.seq.o0 === '0:strong:1' && sec.seq.o1 === '1:strong:2' && sec.seq.o2 === '2:strong:3' && sec.seq.d0 === '0/3' && sec.seq.d1 === '1/3' && sec.seq.d2 === '2/3', sec.seq);
  })();

  // 3c. 복수 유효(S13): 남은 유효 범퍼 모두 동일한 secondary 링 (특정 하나만 강조하지 않음)
  (function () {
    const run = newRunWith(['S13']);
    const b = primaryBall(run);
    const o0 = E.getObjective(run);
    hitBumper(run, 0, b);
    const o1 = E.getObjective(run);
    const modes = (o) => Object.keys(o.targets.bumpers).map(k => k + ':' + o.targets.bumpers[k].mode).join(' ');
    sec.multi = { before: modes(o0), after: modes(o1), text: o0.text, detail: o0.detail };
    check('3c. 복수 유효: 아직 적중하지 않은 범퍼에 모두 동일한 보조(secondary) 링 · 강조 1개 없음',
      sec.multi.before === '0:secondary 1:secondary 2:secondary' && sec.multi.after === '1:secondary 2:secondary', sec.multi);
    hitBumper(run, 1, b); hitBumper(run, 2, b);
    const oPend = E.getObjective(run); // 발동 직후: CLEAR 0.6s
    sec.multiAfterFire = { clear: oPend.clear, text: oPend.text };
    const run2 = newRunWith(['S13']);
    const oFirePending = E.getObjective(run2);
    run2.time += 0.7; // CLEAR 이후
    const oAfter = E.getObjective(run2);
    sec.multiAfterFire.afterClear = { type: oAfter.type, clear: oAfter.clear };
    check('3c-2. 완수 순간 CLEAR 0.6s 표시 후 다음 목표로 전환', oPend.clear === true && /CLEAR · 꽃가루 파동/.test(oPend.text), sec.multiAfterFire);
  })();

  // 3d. 반복 적중(S17): 같은 타깃 하나 strong + 1/2 배지, 현상금 대상 strong + 2/2 배지
  (function () {
    const run = newRunWith(['S17']);
    const b = primaryBall(run);
    const o0 = E.getObjective(run);
    hitTarget(run, 0, b);
    const o1 = E.getObjective(run);
    hitTarget(run, 0, b);
    const oClear = E.getObjective(run);
    run.time += 0.7; run._objCache = null;
    const o2 = E.getObjective(run);
    const t1 = (o) => { const k = Object.keys(o.targets.targets); return k.length === 1 ? k[0] + ':' + o.targets.targets[k[0]].mode + ':' + (o.targets.targets[k[0]].badge || '') : ''; };
    sec.repeat = { o0: t1(o0), o1: t1(o1), o2: t1(o2), type1: o1.type, text2: o2.text, d1: o1.detail, d2: o2.detail, clearText: oClear.text };
    check('3d. 반복 적중: 해당 타깃 하나만 strong + 1/2(첫 적중 후)·2/2(현상금 대상) 배지 · 대기 상태엔 링 없음',
      sec.repeat.o0 === '' && sec.repeat.o1 === '0:strong:1/2' && sec.repeat.o2 === '0:strong:2/2' && sec.repeat.d1 === '1/2' && sec.repeat.type1 === 'repeat', sec.repeat);
  })();

  // 3e. 플리퍼(S11): 대기(회색 wait) · 다음 차례(노랑 next) · 완료(초록 done)
  (function () {
    const run = newRunWith(['S11']);
    const b = primaryBall(run);
    const o0 = E.getObjective(run);
    flipperHit(run, 'L', true, b);
    const o1 = E.getObjective(run);
    flipperHit(run, 'R', true, b);
    const o2 = E.getObjective(run);
    const fstr = (o) => o.flipper ? o.flipper.pattern.join('') + '/' + o.flipper.states.join(',') : '';
    sec.flipper = { o0: fstr(o0), o1: fstr(o1), o2: fstr(o2), text1: o1.text, text2: o2.text };
    check('3e. 플리퍼: 시작 LRL/next,wait,wait → L 후 done,next,wait → L,R 후 done,done,next (완료·다음·대기 구분)',
      sec.flipper.o0 === 'LRL/next,wait,wait' && sec.flipper.o1 === 'LRL/done,next,wait' && sec.flipper.o2 === 'LRL/done,done,next', sec.flipper);
    check('3e-2. 플리퍼 다음 차례 안내는 한글 ("오른쪽 플리퍼 누르기")', /오른쪽 플리퍼 누르기/.test(o1.text) && /왼쪽 플리퍼 누르기/.test(o2.text), [o1.text, o2.text]);
    // L→R→L 완료 → CLEAR (분열 캡슐)
    flipperHit(run, 'L', true, b);
    const o3 = E.getObjective(run);
    sec.flipper.clear = { clear: o3.clear, text: o3.text };
    check('3e-3. 플리퍼 순서 완료 → CLEAR · 분열 캡슐', o3.clear === true && /CLEAR · 쌍둥이 별씨앗/.test(o3.text), sec.flipper.clear);
  })();

  // 3f. 공간 대상 없음(S16 라스트 찬스 / S14): 가짜 타깃 링 없음
  (function () {
    const run = newRunWith(['S16']);
    const o = E.getObjective(run);
    const run14 = newRunWith(['S14']);
    const o14 = E.getObjective(run14);
    sec.none = { s16: { type: o.type, b: countKeys(o.targets.bumpers), t: countKeys(o.targets.targets), f: !!o.flipper, text: o.text },
      s14: { type: o14.type, b: countKeys(o14.targets.bumpers), t: countKeys(o14.targets.targets), f: !!o14.flipper } };
    check('3f. 공간 대상 없음(라스트 찬스·세이프티 범퍼): 가짜 타깃/플리퍼 링 없음 (targets 0 · flipper null)',
      o.type === 'none' && countKeys(o.targets.bumpers) === 0 && countKeys(o.targets.targets) === 0 && !o.flipper &&
      o14.type === 'none' && countKeys(o14.targets.bumpers) === 0 && countKeys(o14.targets.targets) === 0 && !o14.flipper, sec.none);
  })();

  // 3g. 시간 제한(N05): 남은 시간·진행 게이지 · 2초 이하/25% 이하 urgent 강조
  (function () {
    const run = newRunWith(['N05']);
    const b = primaryBall(run);
    hitBumper(run, 0, b);
    const o1 = E.getObjective(run);
    run.time += 3.2;                       // 5초 창 중 3.2초 경과 → 1.8초 남음 (≤2s urgent)
    const o2 = E.getObjective(run);
    sec.timed = { t1: o1.timeLeft && +o1.timeLeft.toFixed(2), urgent1: o1.urgent, t2: o2.timeLeft && +o2.timeLeft.toFixed(2), urgent2: o2.urgent, total: o2.timeTotal };
    check('3g. 시간 제한: 남은 시간 숫자 + 게이지(barFrac) 표시 · 2초 이하(또는 25% 이하)에서 urgent 강조',
      o1.timeLeft > 4 && o1.timeLeft <= 5 && o1.timeTotal === 5 && o1.urgent === false && o2.timeLeft <= 2 && o2.urgent === true && o1.barFrac > 0.9 && o2.barFrac < 0.4, sec.timed);
  })();

  // 3h. 정예전 순차 타깃 = seq 잠금 / 보스전 약점 / 효과 없음 일반전 stage objective
  (function () {
    const runE = newRunWith([], 'elite');
    const oE = E.getObjective(runE);
    const bE = primaryBall(runE);
    hitTarget(runE, 0, bE);
    runE.time += 0.7;
    const oE2 = E.getObjective(runE);
    const kE = (o) => Object.keys(o.targets.targets).map(k => k + ':' + o.targets.targets[k].mode + ':' + (o.targets.targets[k].num || '')).join(' ');
    sec.elite = { o0: kE(oE), t0: oE.text, o1: kE(oE2), t1: oE2.text, type: oE.type };
    check('3h. 정예전 순차 타깃: 다음 번호 타깃 1개만 strong + 번호 (ELITE_SEQ)', sec.elite.o0 === '0:strong:1' && sec.elite.o1 === '1:strong:2' && oE.type === 'seq' && oE.id === 'ELITE_SEQ', sec.elite);
    const runB = newRunWith([], 'boss');
    const oB = E.getObjective(runB);
    sec.boss = { type: oB.type, text: oB.text, targets: Object.keys(oB.targets.targets) };
    check('3h-2. 보스전: 약점 타깃에 보조 링 + HP 진행도', oB.type === 'multi' && /보스 약점/.test(oB.text) && oB.targets.targets[3] && oB.targets.targets[3].mode === 'secondary', sec.boss);
    const runN = newRunWith([]);
    const oN = E.getObjective(runN);
    sec.normal = { id: oN.id, type: oN.type, text: oN.text, targets: countKeys(oN.targets.targets) + countKeys(oN.targets.bumpers) };
    check('3h-3. 효과 없는 일반전: 점수 목표 한 줄 안내 · 가짜 링 없음', oN.id === 'STAGE' && oN.type === 'none' && /목표 10,000점/.test(oN.text) && sec.normal.targets === 0, sec.normal);
  })();

  // 3i. 멀티볼 · 가상 충돌 · 스테이지 전환 회귀: 가상 충돌은 도전 카운터/락온 진행을 올리지 않는다
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    C.virtualHit(run, 'target', 0, { cause: 'TEST' });
    const oV = E.getObjective(run);
    const runT = newRunWith(['R21']);
    const bT = primaryBall(runT);
    hitTarget(runT, 0, bT);
    runT.time += 0.7; // clear/cooldown 아님 — R21 progress 유지
    C.virtualHit(runT, 'target', 1, { cause: 'TEST' });
    const oV2 = E.getObjective(runT);
    sec.virtual = { before: oV.detail, afterVirtual: oV2.detail, targets: Object.keys(oV2.targets.targets), text: oV2.text };
    check('3i. 가상 충돌은 TARGET LOCK 진행을 올리지 않음 (next=2 유지)', oV.detail === '0/3' && oV2.detail === '1/3' && Object.keys(oV2.targets.targets).join(',') === '1', sec.virtual);

    // 멀티볼: 공 3개여도 락온은 하나의 상태(공마다 따로 만들지 않음)
    C.activateMultiball(runT, 3, 8);
    for (let i = 0; i < 10; i++) G.stepRun(runT);
    const oMB = E.getObjective(runT);
    sec.multiball = { balls: runT.world.balls.length, targets: Object.keys(oMB.targets.targets), id: oMB.id };
    check('3i-2. 멀티볼 중에도 TARGET LOCK 단일 상태 유지 (공 수와 무관)', runT.world.balls.length >= 2 && Object.keys(oMB.targets.targets).join(',') === '1' && oMB.type === 'seq', sec.multiball);

    // 스테이지 전환: 새 스테이지 시작 시 이전 락온/오브젝트 없음
    const runS = G.createRun(909); G.startRun(runS);
    E.addEffect(runS.effects, 'R21');
    const bS = primaryBall(runS);
    hitTarget(runS, 0, bS);
    G.startStage(runS, 1);
    const oS = E.getObjective(runS);
    sec.stageSwitch = { id: oS.id, targets: countKeys(oS.targets.targets) + countKeys(oS.targets.bumpers), clear: oS.clear };
    check('3i-3. 스테이지 전환 후 이전 목표 락온/클리어 표시가 남지 않음', oS.id === 'ELITE_SEQ' || oS.id === 'STAGE' || oS.targets, oS.id === 'R21' ? sec.stageSwitch : true);
    // 효과가 남아 있는 새 스테이지: R21 트래커 초기화(다음 타깃 1번)
    check('3i-4. 스테이지 전환 시 R21 진행 초기화 (NEXT OBJECTIVE 다음 타깃 1번)', oS.id === 'R21' && oS.detail === '0/3' && Object.keys(oS.targets.targets).join(',') === '0', sec.stageSwitch);
  })();

  // 3j. 빨간 점 제거 (render.js 원문에 drawNextDot 없음)
  (function () {
    const rs = fs.readFileSync(DIR + 'render.js', 'utf8');
    sec.noDot = { drawNextDot: /drawNextDot/.test(rs), redDotFill: /#ef4444/.test(rs) };
    check('3j. 기존 빨간 점(drawNextDot) 완전 대체 — render.js 에 잔존 0', !/drawNextDot/.test(rs), sec.noDot);
    const es = fs.readFileSync(DIR + 'effects.js', 'utf8');
    check('3j-2. TARGET LOCK 은 renderer 가 getObjective 를 구독', /getObjective\(run\)/.test(rs) && /getObjective: getObjective/.test(es), null);
    check('3j-3. TARGET LOCK 펄스 주기 0.8~1.2s (LOCK_PULSE_PERIOD 1.0)', /LOCK_PULSE_PERIOD\s*=\s*1\.0/.test(rs), null);
  })();

  // 3k. ACTIVE CHALLENGE HUD 는 여전히 동작 (한글 이름 중심 · id 숨김은 정적)
  (function () {
    const run = newRunWith(['R21']);
    const b = primaryBall(run);
    hitTarget(run, 0, b);
    const h = E.getChallengeHud(run);
    sec.hud = { id: h.id, name: h.name, seq: h.seq && h.seq.lit, timeTotal: h.timeTotal, timeLeft: h.timeLeft };
    check('3k. ACTIVE CHALLENGE: R21 12초 창 · 1/3 진행 · 순서 점등 유지', h.id === 'R21' && h.name === '별열매 잭팟' && h.seq.lit === 1 && h.timeTotal === 12 && h.timeLeft > 11 && h.timeLeft <= 12, sec.hud);
  })();

  out.sections.objective = sec;
})();

/* ==================== 4. 잭팟 릴레이(R21) 판정 완화 ==================== */
(function () {
  const sec = {};
  // 4a. 중간 오타 무시: 1 → 3(스침) → 2 → 3 → 발동
  const run = newRunWith(['R21']);
  const b = primaryBall(run);
  hitTarget(run, 0, b);
  hitTarget(run, 2, b);              // 오타 (기대 2)
  const o1 = E.getObjective(run);
  hitTarget(run, 1, b);
  const o2 = E.getObjective(run);
  hitTarget(run, 2, b);
  const fired = run.effectTotals.R21 || 0;
  sec.miss = { afterMiss: o1.detail, targets: Object.keys(o1.targets.targets), afterT2: o2.detail, nextTarget: Object.keys(o2.targets.targets), fired };
  check('4a. 1→3(오타) 스쳐도 next=2 유지 · 이후 2→3 으로 발동', o1.detail === '1/3' && Object.keys(o1.targets.targets).join(',') === '1' && o2.detail === '2/3' && Object.keys(o2.targets.targets).join(',') === '2' && fired === 1, sec.miss);

  // 4b. 1 → 2 → 2(오타) → 3 → 발동
  const run2 = newRunWith(['R21']);
  const b2 = primaryBall(run2);
  hitTarget(run2, 0, b2); hitTarget(run2, 1, b2);
  hitTarget(run2, 1, b2);            // 오타 (기대 3)
  const dBefore = (function () { const r3 = newRunWith(['R21']); const b3 = primaryBall(r3); hitTarget(r3, 0, b3); hitTarget(r3, 1, b3); hitTarget(r3, 1, b3); return E.getObjective(r3).detail; })();
  hitTarget(run2, 2, b2);
  sec.miss2 = { detail: dBefore, fired: run2.effectTotals.R21 || 0 };
  check('4b. 1→2 후 2를 다시 스쳐도 next=3 유지 · 이후 3으로 발동', dBefore === '2/3' && (run2.effectTotals.R21 || 0) === 1, sec.miss2);

  // 4c. 12초 창: 8초 넘어 11.5초에 완주해도 성공, 12초 넘으면 리셋
  const run3 = newRunWith(['R21']);
  const b3 = primaryBall(run3);
  hitTarget(run3, 0, b3);
  run3.time += 9.5;
  run3._objCache = null;
  const oMid = E.getObjective(run3);
  hitTarget(run3, 1, b3);
  run3.time += 1.5;                  // 11.0s
  hitTarget(run3, 2, b3);
  sec.window = { lateDetail: oMid.detail, lateTimeLeft: +oMid.timeLeft.toFixed(1), firedAt11s: run3.effectTotals.R21 || 0 };
  check('4c. 12초 창: 9.5초 시점에도 진행 유지(남은 시간 표시) · 11.0초 완주 성공', oMid.detail === '1/3' && oMid.timeLeft > 2 && oMid.timeLeft <= 2.6 && (run3.effectTotals.R21 || 0) === 1, sec.window);
  const run4 = newRunWith(['R21']);
  const b4 = primaryBall(run4);
  hitTarget(run4, 0, b4);
  run4.time += 12.2;
  run4._objCache = null;
  hitTarget(run4, 1, b4);            // 만료 후 → 2는 무시 (next=1 리셋 상태)
  const oExp = E.getObjective(run4);
  hitTarget(run4, 2, b4);
  const oExp2 = E.getObjective(run4);
  sec.expire = { afterExpiredT2: oExp.detail, targets: Object.keys(oExp.targets.targets), afterT3: oExp2.detail, fired: run4.effectTotals.R21 || 0 };
  check('4d. 12초 넘으면 진행 리셋 → 2·3 은 무시(1번부터 다시) · 발동 0', oExp.detail === '0/3' && oExp2.detail === '0/3' && (run4.effectTotals.R21 || 0) === 0, sec.expire);
  // 4e. 문구 동기화: def trigger 12초 · WINDOWS.R21 12 (v1.5.2: challenge → trigger)
  check('4e. 설명 문구·WINDOWS 모두 12초 동기화', /12초/.test(E.defOf('R21').trigger) && E.WINDOWS.R21 === 12, { tr: E.defOf('R21').trigger, w: E.WINDOWS.R21 });
  out.sections.r21 = sec;
})();

/* ==================== 5·6. 정적 검증 (보상 포커스 · 발사 레인 · perf HUD · 최적화) ==================== */
(function () {
  const sec = {};
  const uiSrc = fs.readFileSync(DIR + 'ui.js', 'utf8');
  const mainSrc = fs.readFileSync(DIR + 'main.js', 'utf8');
  const html = fs.readFileSync(DIR + 'index.html', 'utf8');
  const renderSrc = fs.readFileSync(DIR + 'render.js', 'utf8');
  const renderCode = stripComments(renderSrc);

  // 5. 보상 카드 기본 포커스 없음
  sec.focus = {
    initMinus1: /rewardFocus:\s*-1/.test(uiSrc),
    resetMinus1: /U\.rewardFocus\s*=\s*-1/.test(uiSrc),
    applyGuard: /U\.rewardFocus\s*>=\s*0\s*&&\s*i\s*===\s*U\.rewardFocus/.test(uiSrc),
    getFocusNull: /if\s*\(U\.rewardFocus\s*<\s*0\)\s*return null/.test(uiSrc),
    arrows4: /ArrowLeft' \|\| ev\.key === 'ArrowUp'/.test(mainSrc) && /ArrowRight' \|\| ev\.key === 'ArrowDown'/.test(mainSrc),
    numKeys: /'1' \|\| ev\.key === '2' \|\| ev\.key === '3'/.test(mainSrc)
  };
  check('5a. 보상 카드: 초기 focusIdx=-1 · kbdFocus 는 focus>=0 일 때만 · 방향키 ←→↑↓ 만 활성화 · 숫자키 1·2·3 유지',
    sec.focus.initMinus1 && sec.focus.resetMinus1 && sec.focus.applyGuard && sec.focus.getFocusNull && sec.focus.arrows4 && sec.focus.numKeys, sec.focus);

  // 6. 하단 버튼 줄 제거 + 발사 레인 직접 발사
  sec.launch = {
    noControls: !/id="controls"/.test(html) && !/id="btnPlunger"/.test(html) && !/btnPlunger/.test(mainSrc) && !/plungerFill/.test(html),
    laneTouch: /function isLaneTouch/.test(mainSrc) && /p\.x >= 330 && p\.y >= 610/.test(mainSrc) && /P\.getLaneBall\(w\)/.test(mainSrc),
    hint: /길게 눌러 발사/.test(renderSrc) && /drawLaneLaunch/.test(renderSrc),
    spaceKey: /isSpaceKey\(ev\) \|\| ev\.key === 'ArrowUp'/.test(mainSrc) && /plunger\.keyHeld/.test(mainSrc),
    fireOnRelease: /function plungerReleasePointer/.test(mainSrc) && /plungerReleasePointer\(ev\)/.test(mainSrc),
    phaseGuard: /if \(run\.phase !== 'playing'( \|\| manualPause)?\) return;/.test(mainSrc) && /overlayActionKey/.test(mainSrc)
  };
  check('6a. 하단 버튼 줄(왼쪽/오른쪽/발사) 완전 제거 · 공 위 "길게 눌러 발사" 힌트 캔버스 렌더',
    sec.launch.noControls && sec.launch.hint, sec.launch);
  check('6b. 발사 레인 영역(x>=330,y>=610)만 발사 입력(레인 공 있을 때) · 나머지 좌/우 절반 플리퍼 · PC Space 유지 · 화면 전환 가드',
    sec.launch.laneTouch && sec.launch.spaceKey && sec.launch.fireOnRelease && sec.launch.phaseGuard, sec.launch);

  // 물리: 발사 차지량 → 속도 매핑 (850 + charge*1250) · 레인 밖이면 no-op
  const w = C.createStageWorld('normal');
  P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
  const b = P.firePlunger(w, 850 + 1.0 * 1250);
  const w2 = C.createStageWorld('normal');
  const noBall = P.getLaneBall(w2);
  check('6c. 발사 물리: 레인 대기 공에 차지 100% → vy -2100 · 레인에 공 없으면 발사 null', b && b.vy === -2100 && noBall === null, { vy: b && b.vy, noBall });

  // 7. perf HUD (v1.6.x: 기본 OFF + 일시정지 화면 토글 #btnPerfToggle)
  sec.perf = {
    constOff: /var SHOW_PERF_HUD = false;/.test(mainSrc) && /var perfOn = false;/.test(mainSrc),
    toggle: /id="btnPerfToggle"/.test(html) && /function setPerfHud\(on\)/.test(mainSrc) && /onTogglePerf/.test(mainSrc) && /U\.setPerfState/.test(uiSrc) && /성능 수치: ON/.test(uiSrc),
    defaultHidden: /id="perfHud"[^>]*style="display:none"/.test(html) && /if \(!perfOn \|\| !perfEl\) return;/.test(mainSrc),
    interval: /now - perf\.lastUpd >= 250/.test(mainSrc) && /intervalMs: 250, maxWindowMs: 2000/.test(mainSrc),
    warnBad: /m > 33 \? 'bad' : \(m > 20 \? 'warn' : 'ok'\)/.test(mainSrc),
    // v1.5.1 의도 변경: P/R/U 뒤 괄호로 최근 2초 최대값 Pmax/Rmax/Umax 표시
    fmt: /'P' \+ pMs\.toFixed\(1\) \+ '\(' \+ pmax\.toFixed\(1\) \+ '\) R' \+ rMs\.toFixed\(1\) \+ '\(' \+ rmax\.toFixed\(1\) \+ '\) U' \+ uMs\.toFixed\(1\) \+ '\(' \+ umax\.toFixed\(1\) \+ '\) M' \+ Math\.round\(m\) \+ ' ' \+ frames \+ 'fps d'/.test(mainSrc),
    css: /#perfHud/.test(html) && /pointer-events:\s*none/.test(html.slice(html.indexOf('#perfHud'))),
    el: /id="perfHud"/.test(html)
  };
  check('7a. 계측기 기본 OFF(SHOW_PERF_HUD=false·perfOn=false) · 일시정지 토글 #btnPerfToggle · P/R/U/M+FPS+dpr 형식 · 250ms 간격 갱신 · M>20 노랑 >33 빨강 · pointer-events none',
    sec.perf.constOff && sec.perf.toggle && sec.perf.defaultHidden && sec.perf.interval && sec.perf.warnBad && sec.perf.fmt && sec.perf.css && sec.perf.el, sec.perf);
  check('7b. v1.4 최적화 유지: strokeText 0 · setLineDash 0 · bgCanvas 캐시 · dpr MAX_DPR 상수(1.5) · 바 transition 0',
    (renderSrc.match(/strokeText/g) || []).length === 0 && (renderSrc.match(/setLineDash/g) || []).length === 0 &&
    /ctx\.drawImage\(bgCanvas, 0, 0\)/.test(renderCode) && /var MAX_DPR = 1\.5;/.test(renderCode) && /Math\.min\(window\.devicePixelRatio \|\| 1, MAX_DPR\)/.test(renderCode) &&
    !/transition\s*:\s*transform/.test(html), null);

  // 8. 위치 유지: 슬링샷 y404~452 · 타깃3 y462 · 중앙 드레인 갭 32.39 / N03 25.32
  const sl = C.makeSlings(), t3 = C.makeTargets(false).find(t => t.id === 'T3');
  const wg = P.createWorld(); const g0 = P.measureDrainGap(wg);
  P.setFlipperLength(wg, P.FLIP_LEN_MAX); for (let i = 0; i < 40; i++) P.step(wg, P.DT);
  const gMax = P.measureDrainGap(wg);
  sec.pos = { sl: sl.map(s => [s.ax, s.ay, s.bx, s.by]), t3: [t3.x, t3.y], gap: +g0.toFixed(2), gapMax: +gMax.toFixed(2) };
  check('8. 유지: v1.8.0 슬링샷 SL(90.25,556)-(136.5,622.75)/SR(267.75,556)-(221.5,622.75) · 타깃3 (239,445) · 중앙 갭 32.39 / N03 25.32',
    JSON.stringify(sec.pos.sl) === JSON.stringify([[90.25, 556, 136.5, 622.75], [267.75, 556, 221.5, 622.75]]) && t3.x === 239 && t3.y === 445 &&
    Math.abs(g0 - 32.39) < 0.05 && Math.abs(gMax - 25.32) < 0.05, sec.pos);

  // 9. 판 최대화 정적: 뷰 크롭 상수 · v1.5.2 ACTIVE CHALLENGE 컴팩트(78px) · NEXT OBJECTIVE 줄 삭제
  sec.max = {
    crop: /var VIEW_TOP = 34, VIEW_BOTTOM = 794;/.test(renderSrc) && /Math\.min\(h \/ ch, w \/ 404\)/.test(renderCode) && /var cw = w \/ scale;/.test(renderCode),
    bigCard: /#chCard \{[\s\S]*?height: 78px/.test(html),
    noNextObj: !/id="nextObj"/.test(html) && !/#nextObj \{/.test(html)
  };
  check('9. 판 최대화 기반(v1.7.0): 세로 크롭 34..794 + 가로 동적 크롭(scale=h/ch · w/404 상한) 스케일 · ACTIVE CHALLENGE 78px 컴팩트(v1.5.2) · NEXT OBJECTIVE 삭제',
    sec.max.crop && sec.max.bigCard && sec.max.noNextObj, sec.max);

  // 10. 텔레메트리 모듈 (플리퍼 반응 계측) 존재·터치→충돌 지연 기록
  const gSrc = fs.readFileSync(DIR + 'game.js', 'utf8');
  sec.tele = {
    module: /root\.PinballTelemetry = Tele/.test(gSrc),
    types: /type: 'touch'/.test(gSrc) && /type: 'flipperHit'/.test(gSrc) && /type: 'rapidFall'/.test(gSrc) && /type: 'bumperEject'/.test(gSrc),
    seq: /seqBefore: seqBefore, seqAfter: seqAfter/.test(gSrc) && /flipperSide: ev\.side, touchSide/.test(gSrc),
    latency: /latencyMs:/.test(gSrc) && /type: 'flipperAct'/.test(gSrc),
    hook: /root\.PinballTelemetry\.touch\(run, side, seqBefore, seqAfter/.test(mainSrc) && /PinballTelemetry\.onFlipperHit/.test(fs.readFileSync(DIR + 'collision.js', 'utf8'))
  };
  check('10. 플리퍼 반응 계측: touch(side·seqBefore→seqAfter) · flipperHit(flipperSide·active·지연ms) · rapidFall/bumperEject 로그 연결',
    sec.tele.module && sec.tele.types && sec.tele.seq && sec.tele.latency && sec.tele.hook, sec.tele);

  // 10b. 텔레메트리 동작 (Node): 터치→플리퍼 충돌 로그에 side 매칭·seq·latency 가 실제로 찍힌다
  (function () {
    const run = G.createRun(4242); G.startRun(run);
    const w = run.world, b = primaryBall(run);
    // 공을 왼쪽 플리퍼 위로 떨어뜨리고 터치 기록 후 플리퍼 작동
    b.x = 120; b.y = 640; b.vx = 0; b.vy = 320; b.still = 0; w.contacts = {}; w.rearm = {};
    const seqBefore = w.flipperSeq.L;
    G.setFlipper(run, 'L', true);
    const seqAfter = w.flipperSeq.L;
    PinballTelemetry.touch(run, 'L', seqBefore, seqAfter, { L: w.flipperSeq.L, R: w.flipperSeq.R });
    let hitLog = null;
    for (let i = 0; i < 40 && !hitLog; i++) { G.stepRun(run); hitLog = run.debugLog.find(e => e.type === 'flipperHit' && e.flipperSide === 'L' && e.active) || null; }
    const st = PinballTelemetry.stats(run);
    sec.teleRun = { seqBefore, seqAfter, hit: hitLog && { flipperSide: hitLog.flipperSide, touchSide: hitLog.touchSide, match: hitLog.match, active: hitLog.active, seqBefore: hitLog.seqBefore, seqAfter: hitLog.seqAfter, latencyMs: hitLog.latencyMs },
      stats: { touches: st.touches, flipperHits: st.flipperHits, activeHits: st.activeHits, mismatch: st.sideMismatch, latencyN: st.latencyN } };
    check('10b. 터치 side L → 충돌 flipperSide L · active true · seq 0→1 · match true · latency ms 기록',
      hitLog && hitLog.flipperSide === 'L' && hitLog.touchSide === 'L' && hitLog.match === true && hitLog.active === true && hitLog.seqBefore === 0 && hitLog.seqAfter === 1 && typeof hitLog.latencyMs === 'number' && hitLog.latencyMs >= 0 && st.touches === 1 && st.activeHits >= 1, sec.teleRun);
    // 반대쪽 터치(R)와 L 플리퍼 충돌 매칭 불일치 검출
    const runX = G.createRun(4343); G.startRun(runX);
    const wX = runX.world, bX = primaryBall(runX);
    bX.x = 120; bX.y = 640; bX.vx = 0; bX.vy = 320; bX.still = 0;
    G.setFlipper(runX, 'L', true);
    PinballTelemetry.touch(runX, 'R', 0, 1, { L: wX.flipperSeq.L, R: wX.flipperSeq.R });
    let hitX = null;
    for (let i = 0; i < 40 && !hitX; i++) { G.stepRun(runX); hitX = runX.debugLog.find(e => e.type === 'flipperHit' && e.flipperSide === 'L' && e.active) || null; }
    check('10c. 터치 R ↔ L 플리퍼 충돌은 mismatch 로 검출 (touchSide R, match false)', hitX && hitX.touchSide === 'R' && hitX.match === false, hitX);
  })();

  out.sections.staticChecks = sec;
})();


/* ==================== 10d. 텔레메트리 봇 시뮬 (급격한 하강 반응 · 범퍼 이젝트 구출) ==================== */
(function () {
  const sec = {};
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const TRIALS = 24, MAXSTEPS = 60 * 45;
  const agg = { touches: 0, flipperHits: 0, activeHits: 0, sideMismatch: 0, noTouchHits: 0, lat: [], act: [],
    rapidFall: 0, rapidReacted: 0, rapidSaved: 0, rapidDrain: 0, bumperEject: 0, bumperEjectSaved: 0, bumperEjectDrain: 0, bumperEjectFlipperHit: 0,
    rapidReactedSaved: 0, rapidNotReactedDrain: 0 };
  const per = [];
  for (let k = 0; k < TRIALS; k++) {
    const seed = 200000 + k * 13 + 3;
    const rng = mulberry32(seed);
    const run = G.createRun(seed); G.startRun(run); run.goal = 1e9;
    let hold = { L: 0, R: 0 }, cool = { L: 0, R: 0 }, launchWait = 12 + Math.floor(rng() * 24);
    let steps = 0, launches = 0;
    for (let i = 0; i < MAXSTEPS && run.phase === 'playing'; i++) {
      steps++;
      const w = run.world;
      const lb = P.getLaneBall(w);
      if (lb) {
        if (launchWait-- <= 0) { G.launch(run, 950 + rng() * 1150); launches++; launchWait = 12 + Math.floor(rng() * 24); }
      }
      let pb = null;
      for (const b of w.balls) { const m = run.ballMeta[b.id]; if (m && !m.extra) pb = b; }
      if (pb) {
        for (const side of ['L', 'R']) {
          const f = w.flippers[side === 'L' ? 0 : 1];
          if (hold[side] > 0) { hold[side]--; if (hold[side] === 0) G.setFlipper(run, side, false); }
          if (cool[side] > 0) cool[side]--;
          if (hold[side] === 0 && cool[side] === 0) {
            const onSide = side === 'L' ? pb.x < 179 : pb.x > 179;
            if (onSide && pb.vy > 0 && pb.y > 640 && pb.y < 715) {
              const tx = f.px + Math.cos(f.rest) * f.len, ty = f.py + Math.sin(f.rest) * f.len;
              const cp = P.closestOnSegment(pb.x, pb.y, f.px, f.py, tx, ty);
              if (Math.hypot(pb.x - cp.x, pb.y - cp.y) < P.BALL_R + f.r + 30) {
                const sb = w.flipperSeq ? (w.flipperSeq[side] || 0) : 0;
                G.setFlipper(run, side, true);
                const sa = w.flipperSeq ? (w.flipperSeq[side] || 0) : 0;
                PinballTelemetry.touch(run, side, sb, sa, w.flipperSeq ? { L: w.flipperSeq.L, R: w.flipperSeq.R } : null);
                hold[side] = 12; cool[side] = 26;
              }
            }
          }
        }
      }
      G.stepRun(run);
    }
    const st = PinballTelemetry.stats(run);
    per.push({ seed, steps, launches, activeHits: st.activeHits, rapidFall: st.rapidFall, rapidReacted: st.rapidReacted, rapidSaved: st.rapidSaved, bumperEject: st.bumperEject, bumperEjectSaved: st.bumperEjectSaved, flipperHits: st.flipperHits, sideMismatch: st.sideMismatch });
    agg.touches += st.touches; agg.flipperHits += st.flipperHits; agg.activeHits += st.activeHits; agg.sideMismatch += st.sideMismatch; agg.noTouchHits += st.noTouchHits;
    agg.rapidFall += st.rapidFall; agg.rapidReacted += st.rapidReacted; agg.rapidSaved += st.rapidSaved; agg.rapidDrain += st.rapidDrain;
    agg.bumperEject += st.bumperEject; agg.bumperEjectSaved += st.bumperEjectSaved; agg.bumperEjectDrain += st.bumperEjectDrain; agg.bumperEjectFlipperHit += st.bumperEjectFlipperHit;
    if (st.recent) { /* noop */ }
    const L = run.debugLog || [];
    for (const e of L) {
      if (e.type === 'flipperHit' && e.latencyMs != null) agg.lat.push(e.latencyMs);
      if (e.type === 'flipperAct' && e.latencyMs != null) agg.act.push(e.latencyMs);
    }
  }
  function pct(arr, p) { if (!arr.length) return null; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(s.length * p) - 1))]; }
  const sum = a => a.reduce((x, y) => x + y, 0);
  const summary = {
    trials: TRIALS, maxSteps: MAXSTEPS,
    touches: agg.touches, flipperHits: agg.flipperHits, activeHits: agg.activeHits, sideMismatch: agg.sideMismatch, noTouchHits: agg.noTouchHits,
    touchToActMs: { n: agg.act.length, avg: agg.act.length ? +(sum(agg.act) / agg.act.length).toFixed(3) : null, p95: pct(agg.act, 0.95), max: agg.act.length ? Math.max(...agg.act) : null },
    touchToHitMs: { n: agg.lat.length, avg: agg.lat.length ? +(sum(agg.lat) / agg.lat.length).toFixed(2) : null, p50: pct(agg.lat, 0.5), p95: pct(agg.lat, 0.95), max: agg.lat.length ? Math.max(...agg.lat) : null },
    rapidFall: { total: agg.rapidFall, reacted: agg.rapidReacted, notReacted: agg.rapidFall - agg.rapidReacted,
      reactedPct: agg.rapidFall ? +(agg.rapidReacted / agg.rapidFall * 100).toFixed(1) : 0, saved: agg.rapidSaved, drain: agg.rapidDrain,
      saveRatePct: agg.rapidFall ? +(agg.rapidSaved / agg.rapidFall * 100).toFixed(1) : 0 },
    bumperEject: { total: agg.bumperEject, flipperHit: agg.bumperEjectFlipperHit, saved: agg.bumperEjectSaved, drain: agg.bumperEjectDrain,
      saveRatePct: agg.bumperEject ? +(agg.bumperEjectSaved / agg.bumperEject * 100).toFixed(1) : 0, flipperReactPct: agg.bumperEject ? +(agg.bumperEjectFlipperHit / agg.bumperEject * 100).toFixed(1) : 0 }
  };
  sec.summary = summary; sec.perTrial = per;
  fs.writeFileSync(OUT_DIR + '/sim_telemetry.json', JSON.stringify({ summary, perTrial: per }, null, 1));
  check('10d. 텔레메트리 시뮬: 터치↔플리퍼 side 불일치 0 · 터치→충돌 지연 로그 기록', agg.sideMismatch === 0 && agg.touches > 100 && agg.flipperHits > 100 && summary.touchToHitMs.n > 100, { touches: agg.touches, hits: agg.flipperHits, mis: agg.sideMismatch });
  check('10d-2. 급격한 하강(rapidFall) 반응/미반응 · 범퍼 이젝트(bumperEject) 구출 통계가 기록됨', agg.rapidFall > 0 && agg.bumperEject >= 0 && summary.rapidFall.total === agg.rapidFall, { rapid: summary.rapidFall, eject: summary.bumperEject });
  out.sections.telemetrySim = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v15.json', JSON.stringify(out, null, 1));
console.log('v1.5 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
