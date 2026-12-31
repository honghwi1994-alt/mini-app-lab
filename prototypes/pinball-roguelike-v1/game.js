/* ============================================================================
 * game.js — 3게임 연속 플레이 상태 머신 (DOM 비의존 · 헤드리스 테스트 가능)
 * ----------------------------------------------------------------------------
 *  phase: intro → playing → result → rewardEffect → playing …
 *                                        └→ summary (보스전 승리 / 어느 게임 실패)
 *  v1.6.0 STARFALL GARDEN: GAME 1 잠든 정원(10,000점) → 이펙트 3택1 → 곧바로 GAME 2 달빛 정원(20,000점)
 *       → 이펙트 3택1(Rare/Legend) → GAME 3 별빛 정원(보스 HP 100 → 0)
 *       ※ 선택형 시설 보상(rewardFacility) 제거 — 시설은 런 내내 실제 적중으로 자동 성장(run.facilityGrowth).
 *       ※ 목표 10,000 / 20,000 / HP 100 유지.
 *  드레인 규칙: 기본 공(primary) 드레인만 남은 공 -1, 멀티볼 추가 공(extra)은
 *  독립적으로 사라질 뿐 남은 공을 깎지 않는다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;

  /* v1.6.0 스테이지 서사명 — STARFALL GARDEN: 잠든 정원 → 달빛 정원 → 별빛 정원 (부제 일반전/정예전/보스전 유지) */
  var STAGES = {
    1: { index: 1, kind: 'normal', label: 'GAME 1', name: '잠든 정원', sub: '일반전', goal: 10000, balls: 3, bossHp: 0 },
    2: { index: 2, kind: 'elite', label: 'GAME 2', name: '달빛 정원', sub: '정예전', goal: 20000, balls: 3, bossHp: 0 },
    3: { index: 3, kind: 'boss', label: 'GAME 3', name: '별빛 정원', sub: '보스전', goal: 0, balls: 3, bossHp: 100 }
  };

  function C0() { return root.PinballCollision; }

  function copyObj(o) {
    var r = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k];
    return r;
  }

  function createRun(seed) {
    var sd = (seed == null) ? (Math.floor(Math.random() * 0xffffffff) >>> 0) : (seed >>> 0);
    return {
      seed: sd,
      rng: root.PinballRewards.makeRng(sd),
      phase: 'intro',
      gameIndex: 0,
      stageKind: null,
      time: 0,                // 런 전체 게임 시간 (효과 타이머 기준, 고정 스텝 누적)
      gameTime: 0,            // 현재 게임 시간
      score: 0,
      totalScore: 0,
      goal: 0,
      ballsLeft: 0,
      bossHp: 0,
      bossMaxHp: 100,
      // v1.6.0 시설군 공유 자동 성장 — 런(GAME 1→2→3) 내내 유지, 런 종료/새 게임 시 초기화
      facilityGrowth: C0().blankFacilityGrowth(),
      currency: 0,
      effects: root.PinballEffects.createState(),
      effectTotals: {},
      synergyTotals: {},
      gameStats: { effectActivations: {}, synergyProcs: {}, effectFires: [] },
      armor: [0, 0, 0],       // 정예전 장갑 범퍼: 0=장갑, 1=해제(균열)
      seqNext: 1,             // 정예전 순차 타깃 다음 번호
      world: null,
      ballMeta: {},           // ballId → { extra }
      respawnAt: 0,
      dangerBalls: {},        // 드레인 위험 센서 안의 공
      virtualDepth: 0,
      suppressedVirtual: 0,
      // v1.1: 콤보(공별 독립) · 점수 출처 집계 · 배너 중복 방지
      combo: {},              // ballId → 콤보 수
      comboLastBallId: null,
      scoreSrc: { base: 0, effect: 0, synergy: 0 },      // 현재 게임 점수 출처
      runScoreSrc: { base: 0, effect: 0, synergy: 0 },   // 런 전체 점수 출처
      bannerSeen: {},
      banners: [], popups: [], flashes: [],
      lastResult: null,
      gameLog: [],
      rewardChoices: null,
      rewardMode: null,
      victory: null,
      pickedEffects: [],
      // v1.5: 왼쪽 아웃레인 구제 지표 · RETURN! 쿨다운 · 플리퍼 반응 계측 로그
      kickbackStats: { outlaneEntries: 0, saves: 0, savedBalls: {}, redrainAfterSave: 0 },
      lastReturnAt: null,
      debugLog: [],
      flipMon: null,
      _touch: {}
    };
  }

  function stageInfo(index) { return STAGES[index]; }

  function startStage(run, index) {
    var info = STAGES[index];
    // v1.6.0: 시설 성장은 스테이지가 바뀌어도 유지한다 (런 종료·새 게임에서만 초기화)
    if (!run.facilityGrowth) run.facilityGrowth = C0().blankFacilityGrowth();
    run.gameIndex = index;
    run.stageKind = info.kind;
    run.goal = info.goal;
    run.bossMaxHp = info.bossHp || 100;
    run.bossHp = info.bossHp || 0;
    run.score = 0;
    run.ballsLeft = info.balls;
    run.gameTime = 0;
    run.armor = [0, 0, 0];
    run.seqNext = 1;
    run.ballMeta = {};
    run.dangerBalls = {};
    run.respawnAt = 0;
    run.virtualDepth = 0;
    run.combo = {};
    run.comboLastBallId = null;
    run.scoreSrc = { base: 0, effect: 0, synergy: 0 };
    run.bannerSeen = {};
    run.gameStats = { effectActivations: {}, synergyProcs: {}, effectFires: [] };
    run.world = root.PinballCollision.createStageWorld(index);   // v1.9.0: 스테이지별 실측 테이블(1/2/3)
    root.PinballEffects.resetForGame(run);
    run.kickbackStats = { outlaneEntries: 0, saves: 0, savedBalls: {}, redrainAfterSave: 0 };
    run.lastReturnAt = null;
    run.debugLog = [];
    run._touch = {};
    run.flipMon = (root.PinballTelemetry && root.PinballTelemetry.newMonitor) ? root.PinballTelemetry.newMonitor() : null;
    run.banners.length = 0;
    run.popups.length = 0;
    run.flashes.length = 0;
    spawnPrimary(run);
    run.phase = 'playing';
    return run;
  }

  /* 새 런 시작 — 시설 성장 초기화 (GAME 1 Lv.1 / 0회) */
  function startRun(run) {
    run.facilityGrowth = C0().blankFacilityGrowth();
    return startStage(run, 1);
  }

  function spawnPrimary(run) {
    var w = run.world;
    if (!w || w.balls.length >= 3) return false;
    var b = P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
    b.extra = false;
    run.ballMeta[b.id] = { extra: false };
    // v1.1 발사 레인 원웨이 게이트: 새 기본 공 스폰 시에만 다시 연다
    if (P.openLaneGate) P.openLaneGate(w);
    run.flashes.push({ kind: 'respawn', ballId: b.id, t: run.time });
    return true;
  }

  function primaryAlive(run) {
    var w = run.world;
    for (var i = 0; i < w.balls.length; i++) {
      var m = run.ballMeta[w.balls[i].id];
      if (m && !m.extra) return true;
    }
    return false;
  }

  /* 고정 1/60s 스텝 1회 */
  function stepRun(run) {
    if (run.phase !== 'playing') return;
    var w = run.world;
    run.time += P.DT;
    run.gameTime += P.DT;
    P.step(w, P.DT);
    root.PinballCollision.resolveEvents(run);
    // v1.2 필드 효과 동기화: N03 와이드 플리퍼 길이 · N06 슬로우 필드 시간 배율 (매 스텝)
    if (root.PinballCollision.syncFieldEffects) root.PinballCollision.syncFieldEffects(run);
    // v1.5 플리퍼 반응 계측 (급격한 하강 · 범퍼 직후 이젝트 → 플리퍼 반응/구출 추적)
    if (root.PinballTelemetry && root.PinballTelemetry.onStep) root.PinballTelemetry.onStep(run);
    // v1.5.2: 멀티볼 추가 공(extra)이 하나라도 살아 있으면 새 기본 공을 장전하지 않는다.
    //   모든 공이 빠졌을 때(w.balls.length === 0)만 ballsLeft·respawnAt 규칙대로 새 기본 공 1개 장전.
    if (w.balls.length === 0 && run.ballsLeft > 0 && run.time >= run.respawnAt) {
      spawnPrimary(run);
    }
    checkEnd(run);
  }

  function checkEnd(run) {
    if (run.phase !== 'playing') return;
    var w = run.world;
    if (run.stageKind === 'boss') {
      if (run.bossHp <= 0) { finishStage(run, true); return; }
    } else if (run.score >= run.goal) {
      finishStage(run, true);
      return;
    }
    if (run.ballsLeft <= 0 && w.balls.length === 0) finishStage(run, false);
  }

  function finishStage(run, cleared) {
    var info = STAGES[run.gameIndex];
    root.PinballEffects.onGameEnd(run);
    var res = {
      game: run.gameIndex,
      kind: run.stageKind,
      label: info.label + ' · ' + info.name,
      cleared: cleared,
      score: run.score,
      scoreSrc: { base: run.scoreSrc.base, effect: run.scoreSrc.effect, synergy: run.scoreSrc.synergy },
      goal: run.goal,
      bossHp: run.bossHp,
      bossMaxHp: run.bossMaxHp,
      ballsLeft: run.ballsLeft,
      time: Math.round(run.gameTime * 10) / 10,
      effects: run.effects.owned.slice(),
      activations: copyObj(run.gameStats.effectActivations),
      synergyProcs: copyObj(run.gameStats.synergyProcs),
      currency: run.currency
    };
    run.totalScore += run.score;
    run.gameLog.push(res);
    run.lastResult = res;
    if (cleared) {
      if (run.gameIndex === 1) {
        run.rewardMode = 'normal';
        run.rewardChoices = root.PinballRewards.rollEffectCards(run.effects.ownedSet, 'normal', run.rng);
      } else if (run.gameIndex === 2) {
        run.rewardMode = 'elite';
        run.rewardChoices = root.PinballRewards.rollEffectCards(run.effects.ownedSet, 'elite', run.rng);
      }
    }
    run.world.flippers[0].up = false;
    run.world.flippers[1].up = false;
    run.phase = 'result';
  }

  /* 결과 화면에서 "계속" */
  function advance(run) {
    if (run.phase !== 'result') return false;
    var res = run.lastResult;
    if (!res.cleared) {
      run.phase = 'summary';
      run.victory = false;
      return true;
    }
    if (run.gameIndex === 3) {
      run.phase = 'summary';
      run.victory = true;
      return true;
    }
    run.phase = 'rewardEffect';
    return true;
  }

  /* 효과 카드 3택1 — v1.6.0: GAME 1 클리어 후 이펙트 선택 → 곧바로 GAME 2 (시설 보상 단계 없음) */
  function chooseEffect(run, id) {
    if (run.phase !== 'rewardEffect') return false;
    if (!run.rewardChoices || run.rewardChoices.indexOf(id) < 0) return false;
    root.PinballEffects.addEffect(run.effects, id);
    run.pickedEffects.push(id);
    run.rewardChoices = null;
    run.rewardMode = null;
    startStage(run, run.gameIndex === 1 ? 2 : 3);
    return true;
  }

  function launch(run, power) {
    if (run.phase !== 'playing') return null;
    return P.firePlunger(run.world, power);
  }

  function setFlipper(run, side, up) {
    if (run.phase === 'playing' && run.world) P.setFlipper(run.world, side, up);
  }

  function newRun(seed) {
    return createRun(seed);
  }

  /* ==========================================================================
   * v1.5 PinballTelemetry — 플리퍼 반응 구간 로컬 디버그 이벤트 로그 (DOM 비의존)
   * --------------------------------------------------------------------------
   *  · 터치(pointerdown) side · seqBefore→seqAfter(그 side 플리퍼 시퀀스) · 충돌 flipper side ·
   *    active · 터치→충돌 지연(ms)
   *  · 공이 위에서 급격히 떨어질 때(vy>420, y 600~700) 플리퍼 반응 여부
   *  · 범퍼 직후 플리퍼 앞에 튕겨 나왔을 때(0.9s 안에 y 620~705) 구출 여부
   *  ※ run.debugLog 최대 300개 링 버퍼 (메모리만 — 저장 없음)
   * ======================================================================== */
  var Tele = (function () {
    function nowMs() {
      return (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    }
    function newMonitor() {
      return { rapidFall: {}, bumperEject: {}, lastBumper: null };
    }
    function r3(v) { return Math.round(v * 1000) / 1000; }
    function log(run, e) {
      if (!run.debugLog) run.debugLog = [];
      run.debugLog.push(e);
      if (run.debugLog.length > 300) run.debugLog.splice(0, run.debugLog.length - 300);
    }
    function touch(run, side, seqBefore, seqAfter, seqs) {
      var ms = nowMs();
      if (!run._touch) run._touch = {};
      run._touch[side] = { ms: ms, side: side, seqBefore: seqBefore, seqAfter: seqAfter, t: run.time };
      log(run, {
        type: 'touch', side: side, seqBefore: seqBefore, seqAfter: seqAfter,
        seqL: seqs ? seqs.L : null, seqR: seqs ? seqs.R : null,
        t: r3(run.time), ms: Math.round(ms * 10) / 10
      });
    }
    function onFlipperHit(run, ev) {
      var ms = nowMs();
      var lt = run._touch && run._touch[ev.side];
      var otherSide = ev.side === 'L' ? 'R' : 'L';
      var ot = run._touch && run._touch[otherSide];
      // 같은 side 터치가 없으면 최근(400ms) 반대쪽 터치를 후보로 기록 — 좌우 매칭 불일치 확인용
      //   (플리퍼가 실제 작동한 active 충돌에만 적용 — 정지 플리퍼에 공이 스친 것은 매칭 대상 아님)
      var mismatchTouch = (!lt && ev.active && ot && ms - ot.ms < 400) ? ot : null;
      var used = lt || mismatchTouch;
      log(run, {
        type: 'flipperHit', flipperSide: ev.side, touchSide: used ? used.side : null,
        match: used ? (used.side === ev.side) : null,
        active: !!ev.active, up: !!ev.up, rising: !!ev.rising,
        seqBefore: used ? used.seqBefore : null, seqAfter: used ? used.seqAfter : null,
        flipperSeq: ev.flipperSeq || 0,
        latencyMs: (used && (ms - used.ms) <= 600) ? Math.max(0, Math.round((ms - used.ms) * 10) / 10) : null,
        ballId: ev.ballId, inSpeed: ev.inSpeed != null ? Math.round(ev.inSpeed) : null,
        y: Math.round(ev.y), t: r3(run.time)
      });
      if (run.flipMon && ev.ballId != null) {
        var be = run.flipMon.bumperEject[ev.ballId];
        if (be && ev.active) be.flipperHit = true;
        var rf = run.flipMon.rapidFall[ev.ballId];
        if (rf && ev.active && !rf.reacted) { rf.reacted = true; rf.reactT = run.time; }
      }
    }
    function noteBumperHit(run, info) {
      if (!run.flipMon || info.virtual) return;
      run.flipMon.lastBumper = { t: run.time, ms: nowMs() };
      if (info.ballId != null) {
        run.flipMon.bumperEject[info.ballId] = { t: run.time, ms: nowMs(), state: 'wait', flipperHit: false, reachedUpper: false };
      }
    }
    function finishRapid(run, id, rf) {
      log(run, {
        type: 'rapidFallEnd', ballId: id, side: rf.side, reacted: rf.reacted,
        outcome: rf.reachedUpper ? 'saved' : 'drain', t: r3(run.time)
      });
    }
    function finishEject(run, id, be) {
      var saved = !!be.reachedUpper;
      log(run, {
        type: 'bumperEjectEnd', ballId: id, side: be.side || null, inZone: be.state === 'zone',
        flipperHit: be.flipperHit, saved: saved, outcome: saved ? 'saved' : 'drain', t: r3(run.time)
      });
    }
    function onStep(run) {
      var m = run.flipMon, w = run.world;
      if (!m || !w) return;
      var t = run.time, ms = nowMs(), balls = w.balls, i, id;
      // 터치(pointerdown) → 플리퍼가 실제로 움직이기 시작한 순간까지의 작동 지연(ms)
      if (run._touch && w.flippers) {
        for (var si = 0; si < w.flippers.length; si++) {
          var fl = w.flippers[si];
          var lt = run._touch[fl.side];
          if (lt && !lt.actLogged && fl.up && fl.angle !== fl.rest) {
            lt.actLogged = true;
            log(run, { type: 'flipperAct', side: fl.side, touchSide: lt.side, latencyMs: Math.max(0, Math.round((ms - lt.ms) * 10) / 10), t: r3(t) });
          }
        }
      }
      var alive = {};
      for (i = 0; i < balls.length; i++) {
        var b = balls[i];
        alive[b.id] = true;
        var side = b.x < ((w.flippers[0].px + w.flippers[1].px) / 2) ? 'L' : 'R';
        var f = side === 'L' ? w.flippers[0] : w.flippers[1];
        // (1) 위에서 급격히 떨어질 때 플리퍼 반응 여부
        var rf = m.rapidFall[b.id];
        if (!rf && b.vy > 420 && b.y >= 600 && b.y <= 700) {
          rf = m.rapidFall[b.id] = { t: t, ms: ms, side: side, reacted: !!f.up, reactT: 0, reachedUpper: false };
          log(run, { type: 'rapidFall', ballId: b.id, side: side, vy: Math.round(b.vy), y: Math.round(b.y), reacted: !!f.up, t: r3(t) });
        }
        if (rf) {
          if (!rf.reacted && f.up) {
            rf.reacted = true; rf.reactT = t;
            log(run, { type: 'rapidFallReact', ballId: b.id, side: side, lagMs: Math.round((ms - rf.ms) * 10) / 10, t: r3(t) });
          }
          if (b.y < 420) rf.reachedUpper = true;
          if (rf.reachedUpper || t - rf.t > 2.2) { finishRapid(run, b.id, rf); delete m.rapidFall[b.id]; }
        }
        // (2) 범퍼 직후 플리퍼 앞으로 튕겨 나왔을 때 구출 여부
        var be = m.bumperEject[b.id];
        if (be) {
          if (be.state === 'zone' && b.y < 420) be.reachedUpper = true;
          if (be.state === 'wait' && t - be.t <= 1.5 && b.vy > 0 && b.y >= 620 && b.y <= 705) {
            be.state = 'zone'; be.side = side;
            log(run, { type: 'bumperEject', ballId: b.id, side: side, y: Math.round(b.y), t: r3(t) });
          }
          if (be.reachedUpper || t - be.t > 3.0) { if (be.state === 'zone') finishEject(run, b.id, be); delete m.bumperEject[b.id]; }
        }
      }
      for (id in m.rapidFall) { if (!alive[id]) { finishRapid(run, id, m.rapidFall[id]); delete m.rapidFall[id]; } }
      for (id in m.bumperEject) { if (!alive[id]) { if (m.bumperEject[id].state === 'zone') finishEject(run, id, m.bumperEject[id]); delete m.bumperEject[id]; } }
    }
    function pct(arr, p) {
      if (!arr.length) return null;
      var s = arr.slice().sort(function (a, b) { return a - b; });
      var k = Math.min(s.length - 1, Math.max(0, Math.ceil(s.length * p) - 1));
      return s[k];
    }
    function stats(run) {
      var L = run.debugLog || [];
      var s = {
        touches: 0, flipperHits: 0, activeHits: 0, sideMismatch: 0, noTouchHits: 0, latencies: [], actLatencies: [],
        rapidFall: 0, rapidReacted: 0, rapidSaved: 0, rapidDrain: 0,
        bumperEject: 0, bumperEjectSaved: 0, bumperEjectDrain: 0, bumperEjectFlipperHit: 0, logLen: L.length,
        recent: L.slice(-12)
      };
      for (var i = 0; i < L.length; i++) {
        var e = L[i];
        if (e.type === 'touch') s.touches++;
        else if (e.type === 'flipperAct') { if (e.latencyMs != null) s.actLatencies.push(e.latencyMs); }
        else if (e.type === 'flipperHit') {
          s.flipperHits++;
          if (e.active) s.activeHits++;
          if (e.touchSide && e.match === false) s.sideMismatch++;
          if (e.touchSide == null) s.noTouchHits++;
          if (e.latencyMs != null) s.latencies.push(e.latencyMs);
        } else if (e.type === 'rapidFall') s.rapidFall++;
        else if (e.type === 'rapidFallEnd') { if (e.reacted) s.rapidReacted++; if (e.outcome === 'saved') s.rapidSaved++; else s.rapidDrain++; }
        else if (e.type === 'bumperEject') s.bumperEject++;
        else if (e.type === 'bumperEjectEnd') { if (e.saved) s.bumperEjectSaved++; else s.bumperEjectDrain++; if (e.flipperHit) s.bumperEjectFlipperHit++; }
      }
      var lat = s.latencies.slice().sort(function (a, b) { return a - b; });
      s.latencyN = lat.length;
      s.latencyAvg = lat.length ? Math.round(lat.reduce(function (a, b) { return a + b; }, 0) / lat.length * 10) / 10 : null;
      s.latencyP50 = pct(lat, 0.5);
      s.latencyP95 = pct(lat, 0.95);
      s.latencyMax = lat.length ? lat[lat.length - 1] : null;
      delete s.latencies;
      var al = s.actLatencies.slice().sort(function (a, b) { return a - b; });
      s.actN = al.length;
      s.actAvg = al.length ? Math.round(al.reduce(function (a, b) { return a + b; }, 0) / al.length * 1000) / 1000 : null;
      s.actMax = al.length ? al[al.length - 1] : null;
      delete s.actLatencies;
      return s;
    }
    return { newMonitor: newMonitor, touch: touch, onFlipperHit: onFlipperHit, noteBumperHit: noteBumperHit, onStep: onStep, stats: stats, log: log };
  })();

  root.PinballTelemetry = Tele;

  root.PinballGame = {
    STAGES: STAGES,
    createRun: createRun,
    newRun: newRun,
    stageInfo: stageInfo,
    startRun: startRun,
    startStage: startStage,
    stepRun: stepRun,
    advance: advance,
    chooseEffect: chooseEffect,
    launch: launch,
    setFlipper: setFlipper,
    primaryAlive: primaryAlive
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
