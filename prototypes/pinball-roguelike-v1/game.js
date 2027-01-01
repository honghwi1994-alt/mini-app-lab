/* ============================================================================
 * game.js — STARFALL GARDEN v2.0 상태 머신 (DOM 비의존 · 헤드리스 테스트 가능)
 * ----------------------------------------------------------------------------
 *  phase: title → map → playing → clear → reward → map …
 *                 ├→ shop → map
 *                 ├→ event → (reward) → map
 *                 ├→ (볼 소진) gameover
 *                 └→ (Phase 마지막 보스 격파) victory
 *
 *  v2.0 구조 (3 Phase × 6구간 = 18노드 런):
 *   · Phase 1~3 (잠든 정원 / 깨어나는 정원 / 별빛 정원) — 각 Phase 는 6구간.
 *   · 1~5구간: 2갈래 중 하나 선택 (일반 / 정예 / 상점 / 이벤트 — 상점·이벤트 최소 1회 보장)
 *   · 6구간: 보스전 고정 (boss-battle.png 실측 테이블 = stage 4)
 *   · 일반/정예 클리어 → 클리어 화면 → 조합 카드 3택1 → 경로 지도
 *   · 상점: 조합 카드 2 + 볼 +1 회복 + 시설 랜덤 강화 +1Lv (+ 카드 리롤)
 *   · 이벤트: 6종 테마 · 2~3선택지 (재화/카드/공±1/시설강화/도박)
 *   · 보스 격파 → 클리어 화면 → 다음 Phase 경로 지도 (Phase 3 보스 격파 → victory)
 *   · 재화(별씨앗): 일반 +2 / 정예 +4 / 보스 +4 / N08 +1 / 이벤트 보상
 *   · 시설 성장(facilityGrowth)·보유 이펙트·재화·볼 보정은 런 내내 유지
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;
  function D() { return root.PinballV2Data; }
  function C0() { return root.PinballCollision; }

  /* HUD/렌더 표시용 스테이지 메타 (1~3 = Phase 배경, 4 = boss-battle 보스 아레나) */
  var STAGES = {
    1: { index: 1, name: '잠든 정원', stage: 1 },
    2: { index: 2, name: '깨어나는 정원', stage: 2 },
    3: { index: 3, name: '별빛 정원', stage: 3 },
    4: { index: 4, name: '별빛 심장', stage: 4 }
  };

  function copyObj(o) {
    var r = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k];
    return r;
  }

  /* ==========================================================================
   * 런 생성 · 초기화
   * ======================================================================== */
  function blankRun(seed) {
    var sd = (seed == null) ? (Math.floor(Math.random() * 0xffffffff) >>> 0) : (seed >>> 0);
    return {
      v2: true,
      seed: sd,
      rng: root.PinballRewards.makeRng(sd),
      phase: 'title',
      /* v2 진행 */
      phaseNo: 1,
      seg: 0,                    // 완료한 구간 수 (0..6)
      route: null,               // { phase, rows[5][2], boss }
      nodeType: null,            // 'normal' | 'elite' | 'boss' | 'shop' | 'event'
      visited: [],               // 완료 노드 기록
      ballsBonus: 0,             // 노드 시작 공 보정 (−1..+3)
      currency: 0,               // 별씨앗
      roundNo: 0,                // 진행한 노드 수
      /* 엔진 상태 */
      gameIndex: 0,              // 1..3 = Phase 배경, 4 = 보스 아레나
      stageKind: null,           // 'normal' | 'elite' | 'boss'
      time: 0,
      gameTime: 0,
      score: 0,
      totalScore: 0,
      goal: 0,
      ballsLeft: 0,
      bossHp: 0,
      bossMaxHp: 0,
      facilityGrowth: C0().blankFacilityGrowth(),
      effects: root.PinballEffects.createState(),
      effectTotals: {},
      synergyTotals: {},
      gameStats: { effectActivations: {}, synergyProcs: {}, effectFires: [] },
      armor: [0, 0, 0],
      seqNext: 1,
      world: null,
      ballMeta: {},
      respawnAt: 0,
      dangerBalls: {},
      virtualDepth: 0,
      suppressedVirtual: 0,
      combo: {},
      comboLastBallId: null,
      scoreSrc: { base: 0, effect: 0, synergy: 0 },
      runScoreSrc: { base: 0, effect: 0, synergy: 0 },
      bannerSeen: {},
      banners: [], popups: [], flashes: [],
      lastResult: null,
      gameLog: [],
      rewardChoices: null,
      rewardMode: null,
      rewardOrigin: null,        // 'clear' | 'event'
      victory: null,
      pickedEffects: [],
      seenEvents: {},
      shop: null,
      event: null,
      kickbackStats: { outlaneEntries: 0, saves: 0, savedBalls: {}, redrainAfterSave: 0 },
      lastReturnAt: null,
      /* v2.1 [7] 왼쪽 아웃레인 별가루 +1 래치 — 공(ballId)당 1회 · 오른쪽은 0 */
      starDust: 0, starDustTotal: 0, starDustBalls: {}, dustLatch: {}, rightDustGiven: 0,
      debugLog: [],
      flipMon: null,
      _touch: {}
    };
  }

  function createRun(seed) { return blankRun(seed); }

  /* 새 런 데이터로 초기화 (타이틀 → PLAY / 다시 도전) */
  function beginRun(run, seed) {
    if (seed != null) { run.seed = seed >>> 0; run.rng = root.PinballRewards.makeRng(run.seed); }
    run.phase = 'map';
    run.phaseNo = 1;
    run.seg = 0;
    run.visited = [];
    run.currency = 0;
    run.starDust = 0; run.starDustTotal = 0; run.starDustBalls = {}; run.dustLatch = {}; run.rightDustGiven = 0;
    run.ballsBonus = 0;
    run.roundNo = 0;
    run.totalScore = 0;
    run.gameLog = [];
    run.pickedEffects = [];
    run.effectTotals = {};
    run.synergyTotals = {};
    run.runScoreSrc = { base: 0, effect: 0, synergy: 0 };
    run.facilityGrowth = C0().blankFacilityGrowth();
    run.effects = root.PinballEffects.createState();
    run.rewardChoices = null; run.rewardMode = null; run.rewardOrigin = null;
    run.shop = null; run.event = null;
    run.lastResult = null; run.victory = null;
    run.seenEvents = {};
    run.nodeType = null;
    run.world = null;
    run.route = D().generateRoute(run.rng, 1);
    return run;
  }

  function phaseInfo(no) { return D().phaseInfo(no); }
  function stageIndexForPhase(no) { return phaseInfo(no).stage; }

  /* ==========================================================================
   * 노드 시작 — normal / elite / boss → playing, shop → shop, event → event
   * ======================================================================== */
  function ballsForRun(run) {
    var d = D();
    var n = d.BASE_BALLS + (run.ballsBonus || 0);
    return Math.max(d.BALLS_MIN, Math.min(d.BALLS_MAX, n));
  }

  function routeRowType(run, row, col) {
    if (!run.route || !run.route.rows[row - 1]) return 'normal';
    return run.route.rows[row - 1][col].type;
  }

  function startNode(run, type) {
    var d = D();
    var pi = phaseInfo(run.phaseNo);
    run.nodeType = type;
    run.roundNo = (run.roundNo || 0) + 1;
    run.rewardChoices = null; run.rewardMode = null; run.rewardOrigin = null;
    run.event = null;
    if (type === 'shop') {
      run.phase = 'shop';
      run.shop = rollShop(run);
      return run;
    }
    if (type === 'event') {
      run.phase = 'event';
      var ev = d.pickEvent(run.rng, run.seenEvents);
      run.event = { id: ev.id, choice: -1, result: null, outcome: null, pendingCard: null, done: false };
      return run;
    }
    /* 전투 노드 (normal / elite / boss) */
    var isBoss = type === 'boss';
    var stIdx = isBoss ? 4 : pi.stage;
    run.gameIndex = stIdx;
    run.stageKind = type;
    run.goal = isBoss ? 0 : (type === 'elite' ? pi.goalElite : pi.goalNormal);
    run.bossMaxHp = isBoss ? d.bossHpFor(run.phaseNo) : 0;
    run.bossHp = isBoss ? run.bossMaxHp : 0;
    run.score = 0;
    run.ballsLeft = ballsForRun(run);
    run.gameTime = 0;
    run.armor = [0, 0, 0];
    run.seqNext = 1;
    run.ballMeta = {};
    run.dangerBalls = {};
    run.respawnAt = 0;
    run.virtualDepth = 0;
    run.chainDepth = 0; run.maxChainDepth = 0; run.suppressedVirtual = 0;
    run.bossEffBank = 0; run.bossHpConverted = 0; run.bossVHitCd = 0; run.bossVHitTimes = []; run.bossVHitSuppressed = 0;
    run.bossHitFlip = false; run.multiballActivations = 0; run.maxBallsSeen = 0;
    run.combo = {};
    run.eliteGimmick = { armorBreaks: 0, armorDestroys: 0, armorBonus: 0, seqSteps: 0, seqCompletes: 0, seqBonus: 0 };   // v2.1.6: 정예 기믹 기여 계측(시뮬 리포트용)
    run.comboLastBallId = null;
    run.scoreSrc = { base: 0, effect: 0, synergy: 0 };
    run.bannerSeen = {};
    run.gameStats = { effectActivations: {}, synergyProcs: {}, effectFires: [] };
    run.world = C0().createStageWorld(stIdx, type);
    /* v0.9.2 보스 기믹 초기화 (Phase 2·3 쉴드 · Phase 3 약점 이동) — world 생성 뒤(보스 타깃 좌표 기준) */
    run.bossGimmick = (C0().initBossGimmick) ? C0().initBossGimmick(run) : null;
    root.PinballEffects.resetForGame(run);
    run.kickbackStats = { outlaneEntries: 0, saves: 0, savedBalls: {}, redrainAfterSave: 0 };
    run.lastReturnAt = null;
    run.starDustBalls = {}; run.dustLatch = {};       // v2.1: 노드(월드)마다 ballId 가 새로 시작하므로 래치 초기화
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

  function spawnPrimary(run) {
    var w = run.world;
    if (!w || w.balls.length >= 3) return false;
    var b = P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
    b.extra = false;
    run.ballMeta[b.id] = { extra: false };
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

  /* v1.x 호환: startStage(run, index 1..3|4) — 지정 스테이지로 바로 플레이 시작 */
  function startStage(run, index) {
    if (index === 4) return startNode(run, 'boss');
    run.phaseNo = index;
    return startNode(run, 'normal');
  }

  /* 새 런 시작 + 첫 전투 바로 진입 (bench.js · 물리 테스트용) */
  function startRun(run) {
    beginRun(run);
    run.phaseNo = 1;
    run.seg = 0;
    return startNode(run, 'normal');
  }

  /* ==========================================================================
   * 고정 1/60s 스텝
   * ======================================================================== */
  function stepRun(run) {
    if (run.phase !== 'playing') return;
    var w = run.world;
    run.time += P.DT;
    run.gameTime += P.DT;
    P.step(w, P.DT);
    root.PinballCollision.resolveEvents(run);
    if (root.PinballCollision.syncFieldEffects) root.PinballCollision.syncFieldEffects(run);
    if (root.PinballTelemetry && root.PinballTelemetry.onStep) root.PinballTelemetry.onStep(run);
    if (w.balls.length === 0 && run.ballsLeft > 0 && run.time >= run.respawnAt) {
      spawnPrimary(run);
    }
    checkEnd(run);
  }

  function checkEnd(run) {
    if (run.phase !== 'playing') return;
    var w = run.world;
    if (run.stageKind === 'boss') {
      if (run.bossHp <= 0) { finishNode(run, true); return; }
    } else if (run.score >= run.goal) {
      finishNode(run, true);
      return;
    }
    if (run.ballsLeft <= 0 && w.balls.length === 0) finishNode(run, false);
  }

  function addCurrency(run, n) {
    var d = D();
    var before = run.currency;
    run.currency = Math.max(0, Math.min(d.CURRENCY.max, run.currency + n));
    return run.currency - before;
  }

  function finishNode(run, cleared) {
    var d = D();
    var pureKinds = (run.nodeType === 'elite') ? 'elite' : (run.nodeType === 'boss' ? 'boss' : 'normal');
    var curBeforeEnd = run.currency;
    root.PinballEffects.onGameEnd(run);           // N08 보너스 재화 +1 (기존 규칙 유지)
    var n08gain = run.currency - curBeforeEnd;
    var res = {
      game: run.phaseNo,
      kind: pureKinds,
      phaseNo: run.phaseNo,
      seg: run.seg + 1,
      label: 'PHASE ' + run.phaseNo + ' · ' + phaseInfo(run.phaseNo).name,
      cleared: cleared,
      score: run.score,
      scoreSrc: { base: run.scoreSrc.base, effect: run.scoreSrc.effect, synergy: run.scoreSrc.synergy },
      goal: run.goal,
      bossHp: run.bossHp,
      bossMaxHp: run.bossMaxHp,
      ballsLeft: run.ballsLeft,
      ballsForNode: ballsForRun(run),
      time: Math.round(run.gameTime * 10) / 10,
      effects: run.effects.owned.slice(),
      activations: copyObj(run.gameStats.effectActivations),
      synergyProcs: copyObj(run.gameStats.synergyProcs),
      currencyGain: 0,
      currencyBefore: run.currency,
      currency: run.currency
    };
    if (cleared) {
      var gain = pureKinds === 'elite' ? d.CURRENCY.eliteClear : (pureKinds === 'boss' ? d.CURRENCY.bossClear : d.CURRENCY.normalClear);
      var added = addCurrency(run, gain);
      res.currencyGain = added + n08gain;
      res.currency = run.currency;
      res.rewardMode = pureKinds === 'elite' ? 'elite' : 'normal';
    }
    run.totalScore += run.score;
    run.runScoreSrc.base += run.scoreSrc.base;
    run.runScoreSrc.effect += run.scoreSrc.effect;
    run.runScoreSrc.synergy += run.scoreSrc.synergy;
    run.gameLog.push(res);
    run.lastResult = res;
    if (run.world && run.world.flippers) {
      run.world.flippers[0].up = false;
      run.world.flippers[1].up = false;
    }
    if (!cleared) {
      run.phase = 'gameover';
      run.victory = false;
      return;
    }
    run.seg = Math.min(d.SEGMENTS_PER_PHASE, run.seg + 1);
    run.visited.push({ phase: run.phaseNo, seg: run.seg, type: pureKinds });
    run.phase = 'clear';
  }

  /* 클리어 화면 → 다음 (카드 선택 or 다음 Phase / 승리) */
  function advanceFromClear(run) {
    if (run.phase !== 'clear') return false;
    var res = run.lastResult;
    if (!res) return false;
    if (res.kind === 'boss') {
      return nextPhase(run);
    }
    /* 카드 3택1 */
    run.rewardMode = res.kind === 'elite' ? 'elite' : 'normal';
    run.rewardOrigin = 'clear';
    run.rewardChoices = root.PinballRewards.rollEffectCards(run.effects.ownedSet, run.rewardMode, run.rng);
    run.phase = 'reward';
    return true;
  }

  /* 보스 격파 후 — 다음 Phase 경로 지도 or 런 승리 */
  function nextPhase(run) {
    var d = D();
    if (run.phaseNo >= d.maxPhases()) {
      run.phase = 'victory';
      run.victory = true;
      run.phaseNo = d.maxPhases();
      run.seg = d.SEGMENTS_PER_PHASE;
      return true;
    }
    run.phaseNo += 1;
    run.seg = 0;
    run.route = d.generateRoute(run.rng, run.phaseNo);
    run.nodeType = null;
    run.world = null;
    run.phase = 'map';
    return true;
  }

  /* 카드 선택 (클리어 보상 / 이벤트 보상) */
  function chooseReward(run, id) {
    if (run.phase !== 'reward') return false;
    if (!run.rewardChoices || run.rewardChoices.indexOf(id) < 0) return false;
    root.PinballEffects.addEffect(run.effects, id);
    run.pickedEffects.push(id);
    var origin = run.rewardOrigin;
    run.rewardChoices = null;
    run.rewardMode = null;
    run.rewardOrigin = null;
    if (origin === 'event') {
      /* 이벤트 결과 화면으로 복귀 → 계속 버튼으로 지도 이동 */
      if (run.event) { run.event.pendingCard = null; run.event.done = true; run.event.outcome.card = id; }
      run.phase = 'event';
      return true;
    }
    run.phase = 'map';
    return true;
  }
  /* 구버전 이름 호환 */
  function chooseEffect(run, id) { return chooseReward(run, id); }

  /* ==========================================================================
   * 상점
   * ======================================================================== */
  function rollShopCards(run) {
    return root.PinballRewards.rollEffectCards(run.effects.ownedSet, D().SHOP.cardMode, run.rng);
  }
  function rollShop(run) {
    var d = D().SHOP;
    var cards = rollShopCards(run).slice(0, d.cardSlots);   // 슬롯 0·1 = 조합 카드 2장
    return {
      cards: cards,                 // 슬롯 0·1 조합 카드 (미보유 · 중복 없음)
      bought: [false, false],
      ballBought: false,
      facilityBought: false,
      rerolls: 0,
      rerollCost: d.rerollBase,
      log: []
    };
  }
  function shopCardPrice(run, slot) {
    var s = run.shop; if (!s) return 0;
    var id = s.cards[slot];
    if (!id) return 0;
    var def = root.PinballEffects.defOf(id);
    var p = D().SHOP.cardPrice[def ? def.grade : 'NORMAL'] || 5;
    return p;
  }
  function buyShopSlot(run, slot) {
    if (run.phase !== 'shop' || !run.shop) return { ok: false, reason: 'phase' };
    var s = run.shop, d = D().SHOP;
    if (slot === 0 || slot === 1) {
      if (s.bought[slot] || !s.cards[slot]) return { ok: false, reason: 'sold' };
      var price = shopCardPrice(run, slot);
      if (run.currency < price) return { ok: false, reason: 'poor', price: price };
      run.currency -= price;
      root.PinballEffects.addEffect(run.effects, s.cards[slot]);
      run.pickedEffects.push(s.cards[slot]);
      s.bought[slot] = true;
      return { ok: true, kind: 'card', id: s.cards[slot], price: price };
    }
    if (slot === 2) {
      if (s.ballBought) return { ok: false, reason: 'sold' };
      if (run.currency < d.ballPrice) return { ok: false, reason: 'poor', price: d.ballPrice };
      run.currency -= d.ballPrice;
      s.ballBought = true;
      run.ballsBonus = Math.min(D().BALLS_MAX - D().BASE_BALLS, (run.ballsBonus || 0) + 1);
      return { ok: true, kind: 'ball', price: d.ballPrice };
    }
    if (slot === 3) {
      if (s.facilityBought) return { ok: false, reason: 'sold' };
      if (run.currency < d.facilityPrice) return { ok: false, reason: 'poor', price: d.facilityPrice };
      run.currency -= d.facilityPrice;
      s.facilityBought = true;
      var up = upgradeFacility(run, 'random');
      return { ok: true, kind: 'facility', facility: up.kind, lv: up.lv, price: d.facilityPrice };
    }
    return { ok: false, reason: 'slot' };
  }
  function rerollShop(run) {
    if (run.phase !== 'shop' || !run.shop) return { ok: false, reason: 'phase' };
    var s = run.shop, d = D().SHOP;
    if (s.rerolls >= d.rerollMax) return { ok: false, reason: 'max' };
    if (run.currency < s.rerollCost) return { ok: false, reason: 'poor', price: s.rerollCost };
    run.currency -= s.rerollCost;
    s.rerolls += 1;
    s.rerollCost = d.rerollBase + d.rerollStep * s.rerolls;
    s.cards = rollShopCards(run);
    s.bought = [false, false];
    return { ok: true, kind: 'reroll', cards: s.cards };
  }
  function leaveShop(run) {
    if (run.phase !== 'shop') return false;
    run.shop = null;
    run.seg = Math.min(D().SEGMENTS_PER_PHASE, run.seg + 1);
    run.visited.push({ phase: run.phaseNo, seg: run.seg, type: 'shop' });
    run.phase = 'map';
    return true;
  }

  /* ==========================================================================
   * 시설 강화 (+1 Lv — 최대 3)
   * ======================================================================== */
  function upgradeFacility(run, kind) {
    var C = C0();
    var kinds = C.FACILITY_KINDS || ['bumper', 'target', 'sling'];
    if (!run.facilityGrowth) run.facilityGrowth = C.blankFacilityGrowth();
    var pool = [];
    for (var i = 0; i < kinds.length; i++) {
      var g = run.facilityGrowth[kinds[i]] || { hits: 0, lv: 1 };
      if ((g.lv || 1) < 3) pool.push(kinds[i]);
    }
    if (!pool.length) return { kind: null, lv: 0, full: true };
    var pick = kind && kind !== 'random' ? kind : pool[Math.floor(run.rng() * pool.length) % pool.length];
    var fg = run.facilityGrowth[pick] || (run.facilityGrowth[pick] = { hits: 0, lv: 1 });
    var cur = fg.lv || 1;
    if (cur >= 3) return { kind: pick, lv: 3, full: true };
    var nextLv = cur + 1;
    // hits 를 다음 레벨 문턱에 맞춘다 (collision.growFacility 가 hits 로 레벨을 다시 계산하므로)
    var th = (C.nextThreshold ? C.nextThreshold(pick, nextLv - 1) : 0) || 0;
    fg.lv = nextLv;
    fg.hits = Math.max(fg.hits || 0, th);
    return { kind: pick, lv: nextLv, full: false, meta: (C.FACILITY_META && C.FACILITY_META[pick]) || null };
  }

  /* ==========================================================================
   * 이벤트
   * ======================================================================== */
  function canChooseEvent(run, idx) {
    var ev = run.event ? D().eventById(run.event.id) : null;
    if (!ev) return false;
    var ch = ev.choices[idx];
    if (!ch) return false;
    if (ch.needCurrency && run.currency < ch.needCurrency) return false;
    return true;
  }

  function applyActions(run, actions, ctx) {
    var d = D();
    ctx = ctx || {};
    ctx.cardMode = null;
    for (var i = 0; i < (actions || []).length; i++) {
      var a = actions[i];
      if (a.type === 'currency') { addCurrency(run, a.amount); ctx.currencyDelta = (ctx.currencyDelta || 0) + a.amount; }
      else if (a.type === 'ball') {
        var lo = d.BALLS_MIN - d.BASE_BALLS, hi = d.BALLS_MAX - d.BASE_BALLS;
        run.ballsBonus = Math.max(lo, Math.min(hi, (run.ballsBonus || 0) + a.delta));
        ctx.ballDelta = (ctx.ballDelta || 0) + a.delta;
      }
      else if (a.type === 'facility') {
        var up = upgradeFacility(run, a.kind || 'random');
        if (up.kind) {
          ctx.facilityKind = up.kind;
          ctx.facility = (up.meta && up.meta.name) || up.kind;
          ctx.facilityLv = up.lv;
        }
      }
      else if (a.type === 'card') { ctx.cardMode = a.mode || 'normal'; }
      else if (a.type === 'gamble') {
        var win = run.rng() < (a.chance == null ? 0.5 : a.chance);
        ctx.gambleWin = win;
        applyActions(run, win ? a.win : a.lose, ctx);
        if (!ctx.gambleText) ctx.gambleText = { win: '성공!', lose: '실패…' };
      }
    }
    return ctx;
  }

  function chooseEvent(run, idx) {
    if (run.phase !== 'event' || !run.event || run.event.done) return false;
    var ev = D().eventById(run.event.id);
    var ch = ev.choices[idx];
    if (!ch) return false;
    if (!canChooseEvent(run, idx)) return false;
    var ctx = applyActions(run, ch.actions || [], {});
    var text = ch.result || '';
    if (ch.gambleText) {
      text = ctx.gambleWin ? ch.gambleText.win : ch.gambleText.lose;
      /* 도박 뒤 추가 카드가 걸린 경우 안내 유지 */
      if (ctx.cardMode) text += ' 조합 카드를 고른다.';
    }
    text = text.replace('{facility}', ctx.facility || '시설')
               .replace('{lv}', String(ctx.facilityLv || 1))
               .replace('{gamble}', '');
    run.event.choice = idx;
    run.event.result = text;
    run.event.outcome = { currencyDelta: ctx.currencyDelta || 0, ballDelta: ctx.ballDelta || 0, facility: ctx.facility || null, facilityLv: ctx.facilityLv || 0, gambleWin: ctx.gambleWin === true ? true : (ctx.gambleWin === false ? false : null), cardMode: ctx.cardMode || null };
    if (ctx.cardMode) {
      run.event.pendingCard = ctx.cardMode;
      run.rewardMode = ctx.cardMode;
      run.rewardOrigin = 'event';
      run.rewardChoices = root.PinballRewards.rollEffectCards(run.effects.ownedSet, ctx.cardMode, run.rng);
      run.phase = 'reward';
    } else {
      run.event.done = true;
    }
    return true;
  }

  function finishEvent(run) {
    if (run.phase !== 'event') return false;
    if (run.event && !run.event.done) return false;
    run.seg = Math.min(D().SEGMENTS_PER_PHASE, run.seg + 1);
    run.visited.push({ phase: run.phaseNo, seg: run.seg, type: 'event' });
    run.event = null;
    run.phase = 'map';
    return true;
  }

  /* ==========================================================================
   * 세이브 / 최고 기록 (localStorage · 실패해도 게임은 정상)
   * ======================================================================== */
  var SAVE_KEY = 'starfall_v2_save';
  var BEST_KEY = 'starfall_v2_best';
  function store() { try { return root.localStorage || null; } catch (e) { return null; } }

  function serializeRun(run) {
    if (!run || !run.route) return null;
    var pe = run.pickedEffects ? run.pickedEffects.slice() : [];
    return {
      v: 2, seed: run.seed, phaseNo: run.phaseNo, seg: run.seg,
      routeTypes: run.route.rows.map(function (r) { return r.map(function (c) { return c.type; }); }),
      currency: run.currency, ballsBonus: run.ballsBonus, roundNo: run.roundNo,
      visited: run.visited.slice(-24),
      picked: pe,
      facilityGrowth: { bumper: { hits: run.facilityGrowth.bumper.hits, lv: run.facilityGrowth.bumper.lv }, target: { hits: run.facilityGrowth.target.hits, lv: run.facilityGrowth.target.lv }, sling: { hits: run.facilityGrowth.sling.hits, lv: run.facilityGrowth.sling.lv } },
      totalScore: run.totalScore, gameLog: run.gameLog.slice(-24), seenEvents: copyObj(run.seenEvents)
    };
  }
  function saveRun(run) {
    var ls = store(); if (!ls) return false;
    try {
      var s = serializeRun(run);
      if (!s) return false;
      ls.setItem(SAVE_KEY, JSON.stringify(s));
      return true;
    } catch (e) { return false; }
  }
  function clearSave() { var ls = store(); if (!ls) return; try { ls.removeItem(SAVE_KEY); } catch (e) { /* noop */ } }
  function hasSave() { var ls = store(); if (!ls) return false; try { return !!ls.getItem(SAVE_KEY); } catch (e) { return false; } }
  function loadSave() {
    var ls = store(); if (!ls) return null;
    try { var s = JSON.parse(ls.getItem(SAVE_KEY) || 'null'); return (s && s.v === 2) ? s : null; } catch (e) { return null; }
  }
  /* 저장 스냅샷 → run 복원 (지도 화면 상태로) */
  function restoreRun(run, s) {
    if (!s) return null;
    run.seed = s.seed >>> 0;
    run.rng = root.PinballRewards.makeRng((run.seed ^ 0x9e3779b9) >>> 0);
    run.phaseNo = s.phaseNo; run.seg = s.seg; run.currency = s.currency; run.ballsBonus = s.ballsBonus || 0;
    run.roundNo = s.roundNo || 0;
    run.visited = s.visited || [];
    run.totalScore = s.totalScore || 0;
    run.gameLog = s.gameLog || [];
    run.seenEvents = s.seenEvents || {};
    run.facilityGrowth = C0().blankFacilityGrowth();
    var fk = ['bumper', 'target', 'sling'];
    for (var i = 0; i < fk.length; i++) if (s.facilityGrowth && s.facilityGrowth[fk[i]]) run.facilityGrowth[fk[i]] = { hits: s.facilityGrowth[fk[i]].hits || 0, lv: s.facilityGrowth[fk[i]].lv || 1 };
    run.effects = root.PinballEffects.createState();
    run.pickedEffects = [];
    for (var p = 0; p < (s.picked || []).length; p++) {
      root.PinballEffects.addEffect(run.effects, s.picked[p]);
      run.pickedEffects.push(s.picked[p]);
    }
    /* 경로 복원 (저장된 타입 그대로) */
    var rows = (s.routeTypes || []).map(function (r, ri) {
      return r.map(function (t, ci) { return { type: t, row: ri + 1, col: ci, id: 'n' + (ri + 1) + '-' + ci }; });
    });
    while (rows.length < D().CHOICE_ROWS) rows.push([{ type: 'normal', row: rows.length + 1, col: 0, id: 'n' + (rows.length + 1) + '-0' }, { type: 'elite', row: rows.length + 1, col: 1, id: 'n' + (rows.length + 1) + '-1' }]);
    run.route = { phase: run.phaseNo, rows: rows, boss: { type: 'boss', id: 'boss', row: 6 } };
    run.phase = 'map';
    run.nodeType = null; run.world = null; run.event = null; run.shop = null;
    run.rewardChoices = null; run.rewardMode = null; run.rewardOrigin = null;
    return run;
  }
  function getBest() {
    var ls = store(); if (!ls) return { score: 0, phase: 0, cleared: 0, runs: 0 };
    try {
      var b = JSON.parse(ls.getItem(BEST_KEY) || 'null');
      return b || { score: 0, phase: 0, cleared: 0, runs: 0 };
    } catch (e) { return { score: 0, phase: 0, cleared: 0, runs: 0 }; }
  }
  function submitBest(run) {
    var b = getBest();
    var rec = (run.totalScore || 0) > (b.score || 0);
    if (rec) { b.score = run.totalScore || 0; b.phase = run.phaseNo || 0; b.cleared = run.victory ? 1 : 0; }
    b.runs = (b.runs || 0) + 1;
    var ls = store();
    if (ls) { try { ls.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* noop */ } }
    return { best: b, newRecord: rec };
  }

  function launch(run, power) {
    if (run.phase !== 'playing') return null;
    return P.firePlunger(run.world, power);
  }
  function setFlipper(run, side, up) {
    if (run.phase === 'playing' && run.world) P.setFlipper(run.world, side, up);
  }
  function newRun(seed) { return createRun(seed); }
  function stageInfo(index) { return STAGES[index] || STAGES[1]; }

  /* ==========================================================================
   * v1.5 PinballTelemetry — 플리퍼 반응 구간 로컬 디버그 이벤트 로그 (DOM 비의존)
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
    function onStep(run) {
      var m = run.flipMon, w = run.world;
      if (!m || !w) return;
      var t = run.time, ms = nowMs(), balls = w.balls, i, id;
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
      for (i = 0; i < balls.length; i++) {
        var b = balls[i];
        var side = b.x < ((w.flippers[0].px + w.flippers[1].px) / 2) ? 'L' : 'R';
        var f = side === 'L' ? w.flippers[0] : w.flippers[1];
        var rf = m.rapidFall[b.id];
        if (!rf && b.vy > 420 && b.y >= 600 && b.y <= 700) {
          rf = m.rapidFall[b.id] = { t: t, ms: ms, side: side, reacted: !!f.up, reactT: 0, reachedUpper: false };
          log(run, { type: 'rapidFall', ballId: b.id, side: side, vy: Math.round(b.vy), y: Math.round(b.y), reacted: !!f.up, t: r3(t) });
        }
        if (rf) {
          if (!rf.reacted && f.up) { rf.reacted = true; rf.reactT = t; }
          if (b.y < 420) rf.reachedUpper = true;
          if (rf.reachedUpper || t - rf.t > 2.2) delete m.rapidFall[b.id];
        }
        var be = m.bumperEject[b.id];
        if (be) {
          if (be.state === 'zone' && b.y < 420) be.reachedUpper = true;
          if (be.state === 'wait' && t - be.t <= 1.5 && b.vy > 0 && b.y >= 620 && b.y <= 705) { be.state = 'zone'; be.side = side; }
          if (be.reachedUpper || t - be.t > 3.0) delete m.bumperEject[b.id];
        }
      }
    }
    return { newMonitor: newMonitor, touch: touch, onFlipperHit: onFlipperHit, noteBumperHit: noteBumperHit, onStep: onStep, log: log };
  })();
  root.PinballTelemetry = Tele;

  root.PinballGame = {
    STAGES: STAGES,
    createRun: createRun,
    newRun: newRun,
    beginRun: beginRun,
    startRun: startRun,
    startStage: startStage,
    startNode: startNode,
    stepRun: stepRun,
    advanceFromClear: advanceFromClear,
    nextPhase: nextPhase,
    chooseReward: chooseReward,
    chooseEffect: chooseEffect,
    rollShop: rollShop,
    shopCardPrice: shopCardPrice,
    buyShopSlot: buyShopSlot,
    rerollShop: rerollShop,
    leaveShop: leaveShop,
    chooseEvent: chooseEvent,
    canChooseEvent: canChooseEvent,
    finishEvent: finishEvent,
    upgradeFacility: upgradeFacility,
    ballsForRun: ballsForRun,
    addCurrency: addCurrency,
    launch: launch,
    setFlipper: setFlipper,
    primaryAlive: primaryAlive,
    stageInfo: stageInfo,
    routeRowType: routeRowType,
    saveRun: saveRun, clearSave: clearSave, hasSave: hasSave, loadSave: loadSave, restoreRun: restoreRun,
    getBest: getBest, submitBest: submitBest
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
