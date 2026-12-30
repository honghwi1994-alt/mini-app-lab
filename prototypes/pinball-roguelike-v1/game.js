/* ============================================================================
 * game.js — 3게임 연속 플레이 상태 머신 (DOM 비의존 · 헤드리스 테스트 가능)
 * ----------------------------------------------------------------------------
 *  phase: intro → playing → result → rewardEffect → rewardFacility → playing …
 *                                        └→ summary (보스전 승리 / 어느 게임 실패)
 *  GAME 1 일반전(3,000점) → 효과 3택1 → 시설 2택1 → GAME 2 정예전(6,000점)
 *       → 효과 3택1(Rare/Legend) → GAME 3 보스전(HP 50 → 0)   ※ v1.3: 테스트용 목표 하향
 *  드레인 규칙: 기본 공(primary) 드레인만 남은 공 -1, 멀티볼 추가 공(extra)은
 *  독립적으로 사라질 뿐 남은 공을 깎지 않는다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;

  var STAGES = {
    1: { index: 1, kind: 'normal', label: 'GAME 1', name: '일반전', goal: 3000, balls: 3, bossHp: 0 },
    2: { index: 2, kind: 'elite', label: 'GAME 2', name: '정예전', goal: 6000, balls: 3, bossHp: 0 },
    3: { index: 3, kind: 'boss', label: 'GAME 3', name: '보스전', goal: 0, balls: 3, bossHp: 50 }
  };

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
      bossMaxHp: 50,
      facilities: { bumper: false, target: false },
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
      pickedFacilities: []
    };
  }

  function stageInfo(index) { return STAGES[index]; }

  function startStage(run, index) {
    var info = STAGES[index];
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
    run.world = root.PinballCollision.createStageWorld(info.kind);
    root.PinballEffects.resetForGame(run);
    run.banners.length = 0;
    run.popups.length = 0;
    run.flashes.length = 0;
    spawnPrimary(run);
    run.phase = 'playing';
    return run;
  }

  function startRun(run) { return startStage(run, 1); }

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
    if (!primaryAlive(run) && run.ballsLeft > 0 && run.time >= run.respawnAt) {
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

  /* 효과 카드 3택1 */
  function chooseEffect(run, id) {
    if (run.phase !== 'rewardEffect') return false;
    if (!run.rewardChoices || run.rewardChoices.indexOf(id) < 0) return false;
    root.PinballEffects.addEffect(run.effects, id);
    run.pickedEffects.push(id);
    if (run.gameIndex === 1) {
      run.rewardChoices = null;
      run.rewardMode = null;
      run.phase = 'rewardFacility';
    } else {
      run.rewardChoices = null;
      run.rewardMode = null;
      startStage(run, 3);
    }
    return true;
  }

  /* 시설 강화 카드 2택1 */
  function chooseFacility(run, id) {
    if (run.phase !== 'rewardFacility') return false;
    if (id !== 'bumper' && id !== 'target') return false;
    run.facilities[id] = true;
    run.pickedFacilities.push(id);
    run.rewardChoices = null;
    run.rewardMode = null;
    startStage(run, 2);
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
    chooseFacility: chooseFacility,
    launch: launch,
    setFlipper: setFlipper,
    primaryAlive: primaryAlive
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
