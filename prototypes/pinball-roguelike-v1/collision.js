/* ============================================================================
 * collision.js — 단계별 테이블 구성 + 실제/가상 충돌 판정 + 점수/보스 피해 처리
 * ----------------------------------------------------------------------------
 *  · physics.js(PinballPhysics)의 이벤트(world.events)를 게임 규칙 이벤트로 해석.
 *  · 실제 충돌(real)  : 점수 → N01 버프 소비 → 대기 중인 연쇄(S13/R20) →
 *                       L26/L27 연쇄 → 도전 카운터(effects.onRealHit) 순서.
 *  · 가상 충돌(virtual): 점수/타깃 보상/시너지 보너스/보스 피해는 처리하되
 *                       도전 카운터를 올리지 않고, 연쇄를 다시 발생시키지 않는다
 *                       (virtualDepth 상한 1 — 무한 연쇄 차단).
 *  · 물리 충돌체는 만들지 않는다 — 가상 타격은 논리 이벤트다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;

  /* ---- 기본 점수 / 배수 --------------------------------------------------- */
  var BASE_SCORES = {
    bumper: 150,
    target: 300,
    sling: 75
  };
  var FACILITY_MULT = 1.3;            // 강화 범퍼 / 타깃 부스터: +30%

  var TUNE = {
    n01Mult: 1.4,                     // N01 다음 범퍼 3회 +40%
    n03Bonus: 500,                    // N03 좌우 리듬 타깃 +500
    r19GlobalMult: 1.3,               // R19 모든 충돌 +30%
    r21TargetMult: 3,                 // R21 타깃 3배
    r21Instant: 2500,                 // R21 즉시 +2,500
    l26Mult: 1.5,                     // L26 1.5배
    s17Bounty: 1200,                  // S17 현상금 +1,200
    n05Bonus: 500,                    // N05 즉시 +500
    eliteArmorDestroy: 600,           // 정예 장갑 범퍼 두 번째 충돌 파괴 보너스
    eliteSeqStep: 400,                // 정예 순차 타깃 한 단계 보너스
    eliteSeqComplete: 1000,           // 1→2→3 완성 추가 보너스
    bossDirectDamage: 10,             // 보스 약점 실제 충돌 HP -10
    bossVirtualDamage: 2,             // 보스 약점 가상 타격 HP -2 (직접의 20%)
    synN01S13Mult: 1.4,               // 시너지 N01+S13: 충격파 가상 범퍼 +40%
    synN03R19: 300,                   // 시너지 N03+R19
    synS11R19: 1000,                  // 시너지 S11+R19
    synS17R21: 1000,                  // 시너지 S17+R21
    synR19L27: 200                    // 시너지 R19+L27
  };

  /* ---- 단계별 테이블 구성 ------------------------------------------------- */
  function makeBumpers() {
    return [
      { id: 'A', x: 110, y: 255, r: 22, e: P.E_BUMPER, kick: P.BUMPER_KICK },
      { id: 'B', x: 248, y: 255, r: 22, e: P.E_BUMPER, kick: P.BUMPER_KICK },
      { id: 'C', x: 179, y: 360, r: 22, e: P.E_BUMPER, kick: P.BUMPER_KICK }
    ];
  }

  function makeTargets(withBoss) {
    var t = [
      { id: 'T1', num: 1, x: 62, y: 320, r: 12, kind: 'target', e: P.E_TARGET, kick: P.TARGET_KICK },
      { id: 'T2', num: 2, x: 296, y: 320, r: 12, kind: 'target', e: P.E_TARGET, kick: P.TARGET_KICK },
      { id: 'T3', num: 3, x: 179, y: 462, r: 12, kind: 'target', e: P.E_TARGET, kick: P.TARGET_KICK }
    ];
    if (withBoss) {
      t.push({ id: 'BOSS', num: 0, x: 179, y: 150, r: 24, kind: 'boss', e: P.E_TARGET, kick: P.TARGET_KICK });
    }
    return t;
  }

  function makeSlings() {
    return [
      { id: 'SL', ax: 26, ay: 404, bx: 72, by: 452 },
      { id: 'SR', ax: 332, ay: 404, bx: 286, by: 452 }
    ];
  }

  function makeSensors() {
    // 드레인(DRAIN_Y=690) 바로 위 위험 구역 — 물리 반응 없는 센서
    return [{ id: 'danger', kind: 'drainDanger', x: 14, y: 645, w: 330, h: 45 }];
  }

  /* kind: 'normal' | 'elite' | 'boss' */
  function createStageWorld(kind) {
    return P.createWorld({
      bumpers: makeBumpers(),
      targets: makeTargets(kind === 'boss'),
      slings: makeSlings(),
      sensors: makeSensors()
    });
  }

  /* ---- 공용 헬퍼 ---------------------------------------------------------- */
  function award(run, pts, x, y, text, color, virtual) {
    if (!(pts > 0)) return 0;
    run.score += pts;
    run.popups.push({
      x: x == null ? 200 : x, y: y == null ? 200 : y,
      text: (text != null ? text : '+' + pts),
      color: color || '#fde047',
      t: run.time,
      virtual: !!virtual,
      big: false
    });
    return pts;
  }

  function damageBoss(run, dmg, virtual, x, y) {
    run.bossHp = Math.max(0, run.bossHp - dmg);
    run.flashes.push({ kind: 'bossDamage', dmg: dmg, virtual: !!virtual, t: run.time });
    run.popups.push({
      x: x == null ? 179 : x, y: y == null ? 150 : y,
      text: '-' + dmg + ' HP' + (virtual ? ' (가상)' : ''),
      color: '#f87171', t: run.time, virtual: !!virtual, big: true
    });
    run.banners.push({
      kind: 'bossHit',
      text: (virtual ? '약점 가상 타격  -' : '약점 직접 타격  -') + dmg,
      t: run.time
    });
  }

  /* ---- 물리 이벤트 → 게임 규칙 ------------------------------------------- */
  function resolveEvents(run) {
    var w = run.world;
    if (!w || !w.events.length) return;
    var evs = w.events.slice();
    w.events.length = 0;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      switch (ev.type) {
        case 'bumper':
          hitBumper(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power });
          break;
        case 'target':
          hitTarget(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power });
          break;
        case 'sling':
          hitSling(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power });
          break;
        case 'flipper':
          onFlipper(run, ev);
          break;
        case 'drain':
          onDrain(run, ev);
          break;
        case 'sensor':
          if (ev.kind === 'drainDanger') {
            if (ev.phase === 'enter') run.dangerBalls[ev.ballId] = true;
            else delete run.dangerBalls[ev.ballId];
            run.flashes.push({ kind: 'sensor', sensorId: ev.sensorId, phase: ev.phase, ballId: ev.ballId, t: run.time });
          }
          break;
        case 'launch':
          run.flashes.push({ kind: 'launch', ballId: ev.ballId, t: run.time });
          break;
        case 'gate':
          run.flashes.push({ kind: 'gate', open: !!ev.open, phase: ev.phase, ballId: ev.ballId, t: run.time });
          break;
        default:
          break;
      }
    }
  }

  function onFlipper(run, ev) {
    run.flashes.push({ kind: 'flipper', side: ev.side, t: run.time });
    // v1.1: 플레이어가 실제로 작동시킨 플리퍼 타격(up=true)만 도전 순서에 인정
    root.PinballEffects.onRealHit(run, { type: 'flipper', side: ev.side, active: !!ev.active, rising: !!ev.rising });
  }

  function onDrain(run, ev) {
    var meta = run.ballMeta[ev.ballId];
    delete run.ballMeta[ev.ballId];
    delete run.dangerBalls[ev.ballId];
    run.flashes.push({ kind: 'drain', ballId: ev.ballId, t: run.time, x: ev.x, y: ev.y });
    if (meta && !meta.extra) {
      // 기본 공(primary) 드레인만 남은 공 -1. 멀티볼 추가 공(extra)은 독립 드레인.
      run.ballsLeft = Math.max(0, run.ballsLeft - 1);
      run.respawnAt = run.time + 0.5;
    }
  }

  /* ---- 범퍼 실제/가상 충돌 ------------------------------------------------ */
  function hitBumper(run, idx, opts) {
    var w = run.world, b = w.table.bumpers[idx];
    if (!b) return;
    var E = root.PinballEffects;
    var S = root.PinballSynergy;
    var mods = E.getModifiers(run);
    var virtual = !!opts.virtual;

    var mult = 1;
    if (mods.n01Active) mult *= TUNE.n01Mult;
    mult *= mods.globalMult * mods.chaosMult;
    var synS13 = (opts.cause === 'S13' && S.has(run, 'N01+S13'));
    if (synS13) mult *= TUNE.synN01S13Mult;
    var facMult = run.facilities.bumper ? FACILITY_MULT : 1;
    var pts = Math.round(BASE_SCORES.bumper * facMult * mult);

    // 정예전 장갑 범퍼 — 실제 충돌만: 1타=장갑 해제, 2타=파괴 보너스 후 재장갑
    var armorNote = null;
    if (!virtual && run.stageKind === 'elite') {
      if (run.armor[idx] === 0) {
        run.armor[idx] = 1; armorNote = 'break';
      } else {
        run.armor[idx] = 0; armorNote = 'destroy';
        pts += TUNE.eliteArmorDestroy;
      }
    }

    award(run, pts, opts.x != null ? opts.x : b.x, (opts.y != null ? opts.y : b.y) - 8,
      '+' + pts, virtual ? '#fcd34d' : '#fde047', virtual);
    run.flashes.push({ kind: 'bumper', idx: idx, virtual: virtual, t: run.time });

    if (armorNote) {
      run.flashes.push({ kind: armorNote === 'break' ? 'armorBreak' : 'armorDestroy', idx: idx, t: run.time });
      run.popups.push({
        x: b.x, y: b.y - 36,
        text: armorNote === 'break' ? '장갑 해제!' : '장갑 파괴 +' + TUNE.eliteArmorDestroy,
        color: armorNote === 'break' ? '#7dd3fc' : '#fbbf24', t: run.time, big: true
      });
    }
    if (synS13) S.proc(run, 'N01+S13', 0, b.x, b.y - 20, '충격파 과충전');

    if (virtual) return;                  // 가상 충돌: 도전 카운터/연쇄 없음

    if (mods.n01Active) E.consumeBumperBuff(run);

    resolvePendingBumperTriggers(run, idx);
    procChaosAndPrism(run, b.x, b.y, 'bumper:' + idx);

    E.onRealHit(run, { type: 'bumper', idx: idx, id: b.id, x: b.x, y: b.y });
  }

  /* ---- 타깃(일반/보스 약점) 실제/가상 충돌 -------------------------------- */
  function hitTarget(run, idx, opts) {
    var w = run.world, t = w.table.targets[idx];
    if (!t) return;
    var E = root.PinballEffects;
    var S = root.PinballSynergy;
    var mods = E.getModifiers(run);
    var virtual = !!opts.virtual;
    var isBoss = t.kind === 'boss';

    var mult = mods.globalMult * mods.chaosMult * (mods.targetMult || 1);
    var base = BASE_SCORES.target * (run.facilities.target ? FACILITY_MULT : 1);
    var pts = Math.round(base * mult);

    // 정예전 순차 타깃 1→2→3 (실제 충돌 + 번호 타깃만)
    var seqNote = null;
    if (!virtual && run.stageKind === 'elite' && !isBoss) {
      if (t.num === run.seqNext) {
        pts += TUNE.eliteSeqStep;
        run.seqNext++;
        if (run.seqNext > 3) {
          pts += TUNE.eliteSeqComplete;
          seqNote = '순차 완성! +' + (TUNE.eliteSeqStep + TUNE.eliteSeqComplete);
          run.seqNext = 1;
        } else {
          seqNote = '순차 단계 +' + TUNE.eliteSeqStep;
        }
      } else {
        run.seqNext = (t.num === 1) ? 2 : 1;
      }
    }

    award(run, pts, t.x, t.y - t.r - 8, '+' + pts, isBoss ? '#f87171' : '#f0abfc', virtual);
    run.flashes.push({ kind: isBoss ? 'bossHit' : 'target', idx: idx, virtual: virtual, t: run.time });
    if (seqNote) {
      run.popups.push({ x: t.x, y: t.y - 38, text: seqNote, color: '#fbbf24', t: run.time, big: true });
    }

    var buf = run.effects.buf;

    // S17 현상금 타깃 (번호 타깃, 실제/가상 모두 처리 — 타깃 보상)
    if (!isBoss && buf.bountyTargetId === t.id) {
      buf.bountyTargetId = null;
      award(run, TUNE.s17Bounty, t.x, t.y - 46, '현상금 +' + TUNE.s17Bounty, '#fde68a', virtual);
      run.flashes.push({ kind: 'bountyClaim', idx: idx, t: run.time });
      if (mods.targetJackpotActive && S.has(run, 'S17+R21')) {
        S.proc(run, 'S17+R21', TUNE.synS17R21, t.x, t.y - 64, '현상금 잭팟 +' + TUNE.synS17R21);
      }
    }

    // N03 좌우 리듬 대기 보너스
    if (buf.n03Ready && run.time <= buf.n03Until) {
      buf.n03Ready = false;
      award(run, TUNE.n03Bonus, t.x, t.y - 72, '좌우 리듬 +' + TUNE.n03Bonus, '#86efac', virtual);
    }

    // 시너지 N03+R19: 멀티볼 중 타깃 적중 추가 점수
    if (mods.multiballActive && S.has(run, 'N03+R19')) {
      S.proc(run, 'N03+R19', TUNE.synN03R19, t.x, t.y - 86, '좌우 리듬 × 멀티볼 +' + TUNE.synN03R19);
    }
    // 시너지 R19+L27: 프리즘 멀티볼의 타깃 추가 적중 보너스
    if (virtual && opts.cause === 'L27' && S.has(run, 'R19+L27')) {
      S.proc(run, 'R19+L27', TUNE.synR19L27, t.x, t.y - 100, '프리즘 추가 타격 +' + TUNE.synR19L27);
    }

    if (isBoss) {
      // 보스 약점: 실제 -10 HP / 가상 -2 HP
      damageBoss(run, virtual ? TUNE.bossVirtualDamage : TUNE.bossDirectDamage, virtual, t.x, t.y - t.r - 4);
    }

    if (virtual) return;                  // 가상 충돌: 도전 카운터/연쇄 없음

    procChaosAndPrism(run, t.x, t.y, 'target:' + idx);

    if (!isBoss) E.onRealHit(run, { type: 'target', idx: idx, id: t.id, num: t.num });
  }

  /* ---- 슬링샷 충돌 -------------------------------------------------------- */
  function hitSling(run, idx, opts) {
    var E = root.PinballEffects;
    var mods = E.getModifiers(run);
    var pts = Math.round(BASE_SCORES.sling * mods.globalMult * mods.chaosMult);
    award(run, pts, opts.x, opts.y - 10, '+' + pts, '#fdba74', false);
    run.flashes.push({ kind: 'sling', idx: idx, t: run.time });
    if (opts.virtual) return;
    procChaosAndPrism(run, opts.x, opts.y, 'sling:' + idx);
    E.onRealHit(run, { type: 'sling', idx: idx });
  }

  /* ---- 대기 중인 범퍼 연쇄(S13 / R20) ------------------------------------ */
  function otherBumpersByDistance(run, srcIdx) {
    var bs = run.world.table.bumpers, src = bs[srcIdx];
    var list = [];
    for (var i = 0; i < bs.length; i++) {
      if (i === srcIdx) continue;
      var dx = bs[i].x - src.x, dy = bs[i].y - src.y;
      list.push({ idx: i, d: dx * dx + dy * dy });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    var out = [];
    for (var k = 0; k < list.length; k++) out.push(list[k].idx);
    return out;
  }

  function resolvePendingBumperTriggers(run, srcIdx) {
    var buf = run.effects.buf;
    var S = root.PinballSynergy;
    var src = run.world.table.bumpers[srcIdx];

    if (buf.s13Pending) {
      buf.s13Pending = false;
      var others = otherBumpersByDistance(run, srcIdx);
      for (var i = 0; i < others.length && i < 2; i++) {
        virtualHit(run, 'bumper', others[i], { cause: 'S13' });
      }
      run.flashes.push({ kind: 'shockwave', idx: srcIdx, t: run.time });
    }

    if (buf.r20Pending) {
      buf.r20Pending = false;
      var expand = S.has(run, 'S13+R20');
      var ob = otherBumpersByDistance(run, srcIdx);
      if (expand) {
        for (var j = 0; j < ob.length && j < 2; j++) virtualHit(run, 'bumper', ob[j], { cause: 'R20' });
        var ts = nearestTargets(run, src.x, src.y, 2);
        for (var k = 0; k < ts.length; k++) virtualHit(run, 'target', ts[k], { cause: 'R20' });
        S.proc(run, 'S13+R20', 0, src.x, src.y - 28, '연쇄 확산');
      } else {
        if (ob.length) virtualHit(run, 'bumper', ob[0], { cause: 'R20' });
        var t1 = nearestTargets(run, src.x, src.y, 1);
        if (t1.length) virtualHit(run, 'target', t1[0], { cause: 'R20' });
      }
      run.flashes.push({ kind: 'chainblast', idx: srcIdx, t: run.time });
    }
  }

  /* ---- L26 카오스 / L27 프리즘: 실제 점수 오브젝트 충돌마다 가상 충돌 ----- */
  function procChaosAndPrism(run, x, y, excludeKey) {
    var mods = root.PinballEffects.getModifiers(run);
    if (mods.chaosActive) {
      var ni = nearestScoreObject(run, x, y, excludeKey);
      if (ni) virtualHit(run, ni.type, ni.idx, { cause: 'L26' });
    }
    if (mods.prismActive) {
      var ts = nearestTargets(run, x, y, 1);
      if (ts.length) virtualHit(run, 'target', ts[0], { cause: 'L27' });
    }
  }

  /* ---- 가상 충돌 (재귀 깊이 상한 1) -------------------------------------- */
  function virtualHit(run, type, idx, opts) {
    if (run.virtualDepth >= 1) {
      run.suppressedVirtual = (run.suppressedVirtual || 0) + 1;
      return;
    }
    run.virtualDepth++;
    try {
      opts = opts || {};
      if (type === 'bumper') hitBumper(run, idx, { virtual: true, cause: opts.cause });
      else if (type === 'target') hitTarget(run, idx, { virtual: true, cause: opts.cause });
    } finally {
      run.virtualDepth--;
    }
  }

  /* ---- 탐색: 가장 가까운 타깃 / 점수 오브젝트 ---------------------------- */
  function nearestTargets(run, x, y, k) {
    var ts = run.world.table.targets;
    var list = [];
    for (var i = 0; i < ts.length; i++) {
      var dx = ts[i].x - x, dy = ts[i].y - y;
      list.push({ idx: i, d: dx * dx + dy * dy });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    var out = [];
    for (var j = 0; j < list.length && j < k; j++) out.push(list[j].idx);
    return out;
  }

  function nearestScoreObject(run, x, y, excludeKey) {
    var bs = run.world.table.bumpers, ts = run.world.table.targets;
    var best = null, i, dx, dy, d;
    for (i = 0; i < bs.length; i++) {
      if (excludeKey === 'bumper:' + i) continue;
      dx = bs[i].x - x; dy = bs[i].y - y; d = dx * dx + dy * dy;
      if (!best || d < best.d) best = { type: 'bumper', idx: i, d: d };
    }
    for (i = 0; i < ts.length; i++) {
      if (ts[i].disabled) continue;
      if (excludeKey === 'target:' + i) continue;
      dx = ts[i].x - x; dy = ts[i].y - y; d = dx * dx + dy * dy;
      if (!best || d < best.d) best = { type: 'target', idx: i, d: d };
    }
    return best;
  }

  /* ---- 멀티볼 (최대 동시 공 3개, 기존 공과 안 겹치게, 종료 시 삭제 없음) -- */
  var SPAWN_CANDIDATES = [
    { x: 179, y: 250, vx: -130, vy: 90 },
    { x: 179, y: 250, vx: 130, vy: 90 },
    { x: 70, y: 220, vx: 120, vy: 100 },
    { x: 288, y: 220, vx: -120, vy: 100 },
    { x: 179, y: 230, vx: 60, vy: 130 }
  ];

  function freeSpot(run, x, y) {
    var w = run.world, r = P.BALL_R, i;
    if (x < 24 || x > 336 || y < 70 || y > 600) return false;
    for (i = 0; i < w.table.bumpers.length; i++) {
      var b = w.table.bumpers[i];
      var bx = x - b.x, by = y - b.y;
      if (bx * bx + by * by < (b.r + r + 6) * (b.r + r + 6)) return false;
    }
    for (i = 0; i < w.table.targets.length; i++) {
      var t = w.table.targets[i];
      var tx = x - t.x, ty = y - t.y;
      if (tx * tx + ty * ty < (t.r + r + 6) * (t.r + r + 6)) return false;
    }
    for (i = 0; i < w.table.slings.length; i++) {
      var s = w.table.slings[i];
      var cp = P.closestOnSegment(x, y, s.ax, s.ay, s.bx, s.by);
      var sx = x - cp.x, sy = y - cp.y;
      if (sx * sx + sy * sy < (P.WALL_R + r + 6) * (P.WALL_R + r + 6)) return false;
    }
    if (x - 14 < P.WALL_R + r + 6) return false;
    if (x > 344 - P.WALL_R - r - 6 && y > 290) return false;
    for (i = 0; i < w.balls.length; i++) {
      var bb = w.balls[i];
      var dx = x - bb.x, dy = y - bb.y;
      if (dx * dx + dy * dy < (2 * r + 6) * (2 * r + 6)) return false;
    }
    return true;
  }

  function spawnExtraBall(run) {
    var w = run.world;
    if (w.balls.length >= 3) return false;
    for (var i = 0; i < SPAWN_CANDIDATES.length; i++) {
      var c = SPAWN_CANDIDATES[i];
      if (!freeSpot(run, c.x, c.y)) continue;
      var b = P.spawnBall(w, c.x, c.y, c.vx, c.vy);
      b.extra = true;
      run.ballMeta[b.id] = { extra: true };
      run.flashes.push({ kind: 'multiballSpawn', x: b.x, y: b.y, ballId: b.id, t: run.time });
      return true;
    }
    return false;
  }

  function isMultiballActive(run) {
    var mb = run.effects.buf.multiBall;
    return mb.target >= 2 && run.time < mb.until;
  }

  function activateMultiball(run, target, duration) {
    var mb = run.effects.buf.multiBall;
    if (run.time >= mb.until) mb.target = target;              // 만료 후 새 발동이면 목표 리셋
    else mb.target = Math.max(mb.target || 0, target);
    mb.until = Math.max(run.time < mb.until ? mb.until : 0, run.time + duration);
    var guard = 0;
    while (run.world.balls.length < Math.min(3, mb.target) && guard < 4) {
      guard++;
      if (!spawnExtraBall(run)) break;
    }
    run.flashes.push({ kind: 'multiball', target: mb.target, t: run.time });
  }

  root.PinballCollision = {
    BASE_SCORES: BASE_SCORES,
    FACILITY_MULT: FACILITY_MULT,
    TUNE: TUNE,
    createStageWorld: createStageWorld,
    makeBumpers: makeBumpers,
    makeTargets: makeTargets,
    makeSlings: makeSlings,
    makeSensors: makeSensors,
    resolveEvents: resolveEvents,
    hitBumper: hitBumper,
    hitTarget: hitTarget,
    hitSling: hitSling,
    virtualHit: virtualHit,
    nearestTargets: nearestTargets,
    nearestScoreObject: nearestScoreObject,
    otherBumpersByDistance: otherBumpersByDistance,
    activateMultiball: activateMultiball,
    isMultiballActive: isMultiballActive,
    spawnExtraBall: spawnExtraBall,
    freeSpot: freeSpot,
    award: award,
    damageBoss: damageBoss
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
