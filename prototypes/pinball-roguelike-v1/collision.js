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
 *  · v1.6.0 STARFALL GARDEN: 시설군 공유 자동 성장(facilityGrowth) —
 *      v0.9.2 완만화: 범퍼(별꽃) 0/30/80 · 타깃(달빛 열매) 0/25/65 · 슬링샷(탄성 덩굴) 0/18/45회
 *      → Lv.2 ×1.2 / Lv.3 ×1.4 (기본 점수 base 에만 적용 · 실제 물리 충돌만 누적).
 *      선택형 시설 보상(+30%)은 제거 — 시설 배율은 성장 레벨 하나로만 관리.
 *  · v0.9.2 보스 기믹(bossGimmick) — P2: HP 50% 이하 1회 보호막(직접 피격 차단),
 *      타깃 1→2→3 순차 1세트 또는 범퍼 A·B·C 각 1회로 파괴 → 5초 약점 노출 ×1.5.
 *      P3: 같은 보호막 + 직접 약점 타격 3회마다 약점 위치가 중앙→좌→우로 이동.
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
  /* v1.6.0 시설군 공유 자동 성장 — 실제 물리 충돌(!virtual)만 누적.
   *  v0.9.2 레벨업 속도 하향:
   *  · 범퍼 A·B·C(별꽃): 0 / 30 / 80회 → Lv.1 / 2 / 3
   *  · 타깃 1·2·3(달빛 열매): 0 / 25 / 65회 → Lv.1 / 2 / 3
   *  · 슬링샷 좌·우(탄성 덩굴): 0 / 18 / 45회 → Lv.1 / 2 / 3 (반발력·물리 불변)
   *  · 점수 배율 Lv.1 ×1.0 / Lv.2 ×1.2 / Lv.3 ×1.4 — 기본 점수(base)에만 곱한다.
   *    (기존 트리거·이펙트·시너지 배율과 분리 — effect/synergy 집계 오염 없음) */
  var FACILITY_GROWTH = {
    bumper: { lv2: 30, lv3: 80 },
    target: { lv2: 25, lv3: 65 },
    sling: { lv2: 18, lv3: 45 }
  };
  var FACILITY_LV_MULT = { 1: 1.0, 2: 1.2, 3: 1.4 };
  var FACILITY_KINDS = ['bumper', 'target', 'sling'];
  var FACILITY_META = {
    bumper: { name: '별꽃 범퍼', obj: '범퍼 A·B·C', max: 80 },
    target: { name: '달빛 열매', obj: '타깃 1·2·3', max: 65 },
    sling: { name: '탄성 덩굴', obj: '슬링샷 좌·우', max: 45 }
  };
  function blankFacilityGrowth() {
    return { bumper: { hits: 0, lv: 1 }, target: { hits: 0, lv: 1 }, sling: { hits: 0, lv: 1 } };
  }
  function facilityLvFor(kind, hits) {
    var g = FACILITY_GROWTH[kind];
    if (!g) return 1;
    if (hits >= g.lv3) return 3;
    if (hits >= g.lv2) return 2;
    return 1;
  }
  function nextThreshold(kind, lv) {
    var g = FACILITY_GROWTH[kind];
    if (!g) return 0;
    return lv === 1 ? g.lv2 : (lv === 2 ? g.lv3 : 0);
  }
  function facilityLv(run, kind) {
    if (!run || !run.facilityGrowth || !run.facilityGrowth[kind]) return 1;
    return run.facilityGrowth[kind].lv || 1;
  }
  function facilityMult(run, kind) {
    return FACILITY_LV_MULT[facilityLv(run, kind)] || 1;
  }
  /* 실제 물리 충돌 1회당 시설군 누적 +1. 레벨이 오르면 bloomUp 플래시(연출) */
  function growFacility(run, kind) {
    if (!run.facilityGrowth) run.facilityGrowth = blankFacilityGrowth();
    var fg = run.facilityGrowth[kind];
    if (!fg) return null;
    fg.hits++;
    var before = fg.lv || 1;
    var lv = facilityLvFor(kind, fg.hits);
    fg.lv = lv;
    if (lv > before) {
      run.flashes.push({ kind: 'bloomUp', facility: kind, lv: lv, hits: fg.hits, t: run.time });
    }
    return { hits: fg.hits, lv: lv, leveled: lv > before };
  }

  var TUNE = {
    n01Mult: 1.4,                     // N01 다음 범퍼 3회 +40%
    n02Bonus: 300,                    // v1.2 N02 타깃 워밍업: 다음 타깃 적중 +300 (effect)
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
    bossScoreToHp: 600,               // v2.1.5: 보스전 점수형 효과(효과+시너지 점수) 600점 = 보스 HP −1 환산
    bossVirtualCd: 0.4,               // v2.1.5: 연쇄·추가 타격(L26·L27·R20·S13) 보스 가상 피격 내부 쿨다운(초)
    bossVirtualMaxPerWin: 3,          // v2.1.5: 1.5초 창 가상 보스 피격 상한
    bossVirtualWin: 1.5,
    multiballMax: 3,                  // v2.1.5: 동시 최대 공 개수 캡 (멀티볼 재분열 포함)
    multiballRecompense: 300,         // v2.1.5: 멀티볼 활성 중 재발동 → 공 추가 대신 +300·시간 연장
    chainDepthMax: 3,                 // v2.1.5: 연쇄 깊이 상한 depth <= 3
    synN01S13Mult: 1.4,               // 시너지 N01+S13: 충격파 가상 범퍼 +40%
    synS11R19: 1000,                  // 시너지 S11+R19
    synS17R21: 1000,                  // 시너지 S17+R21
    synR19L27: 200,                   // 시너지 R19+L27
    // v1.2 라이트 유저 효과 6종
    wideFlipBonus: 4,                 // N03 와이드 플리퍼: 길이 70 → 74 (+4px, 최대 갭 25.3px 유지)
    wideFlipDuration: 6,              // 6초 지속
    n04Window: 8,                     // N04 더블 디펜스: 같은 공 좌·우 받아내기 8초
    safetyHitsNeeded: 5,              // S14 세이프티 범퍼: 스테이지 내 점수 오브젝트 5회
    safetyPos: { x: 179, y: 768, r: 12 }, // v1.3: 하단 위험 구역(745~790) 중앙, 플리퍼 스윕과 분리
    safetyDuration: 30,               // v1.3: 설치 후 30초 지속 뒤 자동 소멸 → 5회 다시 달성 시 재생성
    safetyBlinkLast: 5,               // v1.3: 종료 임박 마지막 5초 깜빡임
    comboMilestone5: 300,             // v1.3: 콤보 ×5 달성 즉시 +300 (effect)
    comboMilestone10: 700,            // v1.3: 콤보 ×10 달성 즉시 +700 (effect)
    slowObjectsNeeded: 3,             // N06 슬로우 필드: 5초 안에 서로 다른 점수 오브젝트 3개
    slowWindow: 5,
    slowDuration: 4,                  // 4초 지속
    slowFieldFactor: 0.85,            // 공 속도 15% 감소
    rolloverScore: 40                 // v2.1.3: 상단 롤오버 게이트 1회 통과 기본 점수(소량)
  };

  /* ---- 단계별 테이블 구성 (v1.9.0: physics.STAGE_TABLES 실측 좌표) ------ */
  function stageIdxOf(kindOrStage) {
    if (kindOrStage === 2 || kindOrStage === 3 || kindOrStage === 4) return kindOrStage;
    if (kindOrStage === 'elite') return 2;
    if (kindOrStage === 'boss') return 4;     // v2.0: 보스전은 boss-battle.png 실측 테이블(4)
    return 1;
  }
  function makeBumpers(stage) {
    var G = P.STAGE_TABLES[stageIdxOf(stage)];
    return G.bumpers.map(function (b) {
      return { id: b.id, x: b.x, y: b.y, r: b.r, e: P.E_BUMPER, kick: P.BUMPER_KICK };
    });
  }
  function makeTargets(withBoss, stage) {
    var G = P.STAGE_TABLES[stageIdxOf(stage)];
    var t = G.targets.map(function (tg) {
      return { id: tg.id, num: tg.num, x: tg.x, y: tg.y, r: tg.r, kind: 'target', e: P.E_TARGET, kick: P.TARGET_KICK };
    });
    if (withBoss && G.boss) {
      t.push({ id: 'BOSS', num: 0, x: G.boss.x, y: G.boss.y, r: G.boss.r, kind: 'boss', e: P.E_TARGET, kick: P.TARGET_KICK });
    }
    return t;
  }
  function makeSlings(stage) {
    var G = P.STAGE_TABLES[stageIdxOf(stage)];
    return ['SL', 'SR'].map(function (k) {
      var g = G.slings[k];
      return { id: k, ax: g.hy[0][0], ay: g.hy[0][1], bx: g.hy[1][0], by: g.hy[1][1] };
    });
  }
  function makeSensors(stage) {
    return P.STAGE_TABLES[stageIdxOf(stage)].sensors;
  }

  /* kind: 'normal' | 'elite' | 'boss'  또는 스테이지 인덱스 1|2|3
   * v2.1.4: kind 를 physics 로 넘겨 일반전 오른쪽 아웃레인 닫힘(16.0)/정예 22.0/보스 개방을 반영한다. */
  function createStageWorld(kindOrStage, kind) {
    var st = stageIdxOf(kindOrStage);
    var k = kind || ((typeof kindOrStage === 'string') ? kindOrStage : 'normal');
    return P.createWorld({ stage: st, kind: k, kickback: true });   // v1.5: 스테이지 시작 시 왼쪽 아웃레인 구제 장치 자동 충전
  }

  /* ---- 공용 헬퍼 ---------------------------------------------------------- */
  /* v1.1 점수 출처 집계 (base / effect / synergy) — 한 번의 충돌 = 하나의 "점수 거래(tx)".
   *  · baseScore    : 오브젝트 기본 점수 × 시설 강화(영구 강화는 기본 점수에 귀속)
   *                   + 단계 규칙 보너스(정예 장갑 파괴 +600, 정예 순차 +400/+1000)
   *  · effectBonus  : 보유 효과로 붙은 배수/보너스 (N01 +40%, R19 +30%, R21 타깃 3배,
   *                   L26 ×1.5, S17 현상금, N03 대기 보너스, N05/R21 즉시 점수)
   *  · synergyBonus : 시너지 6종으로 붙은 점수
   *  · total = base + effect + synergy = run.score 증가분
   *  · 거래가 끝날 때(kEnd) 총점 팝업을 무조건 1개만 낸다. 가상 충돌은 각자 별도 거래.
   * ------------------------------------------------------------------------ */
  var txStack = [];
  function currentTx() { return txStack.length ? txStack[txStack.length - 1] : null; }

  function txBegin(run, opts) {
    var tx = {
      x: opts.x, y: opts.y,
      ballId: (opts.ballId == null ? null : opts.ballId),
      virtual: !!opts.virtual, cause: opts.cause || null,
      bossTarget: !!opts.bossTarget, bossSide: opts.bossSide || 0,
      base: 0, effect: 0, synergy: 0, combo: 0, milestone: 0
    };
    txStack.push(tx);
    return tx;
  }

  function addScore(run, source, pts) {
    if (!(pts > 0)) return 0;
    run.score += pts;
    if (!run.scoreSrc) run.scoreSrc = { base: 0, effect: 0, synergy: 0 };
    if (!run.runScoreSrc) run.runScoreSrc = { base: 0, effect: 0, synergy: 0 };
    run.scoreSrc[source] += pts;
    run.runScoreSrc[source] += pts;
    var tx = currentTx();
    if (tx) tx[source] += pts;
    return pts;
  }

  function txEnd(run) {
    var tx = txStack.pop();
    if (!tx) return null;
    var total = tx.base + tx.effect + tx.synergy;
    tx.total = total;
    if (total > 0) {
      run.popups.push({
        kind: 'hit', x: tx.x, y: tx.y, total: total,
        base: tx.base, effect: tx.effect, synergy: tx.synergy,
        hasEffect: tx.effect > 0, hasSynergy: tx.synergy > 0,
        combo: tx.combo, milestone: tx.milestone,
        bossTarget: tx.bossTarget, bossSide: tx.bossSide,
        virtual: tx.virtual, ballId: tx.ballId, t: run.time
      });
    }
    // v2.1.5 보스전 환산: 점수형 효과(효과+시너지 보너스)도 보스 HP 피해로 환산 (600점 = HP 1)
    if (run.stageKind === 'boss' && (tx.effect + tx.synergy) > 0 && run.bossHp > 0 && !tx.bossScoreInternal) {
      convertBossEffectScore(run, tx.effect + tx.synergy, tx.ballId);
    }
    return tx;
  }

  /* 기존 award() 시그니처 유지 — 거래 안이면 effect 점수로 합산, 거래 밖이면 단독 팝업 1개 */
  function award(run, pts, x, y, text, color, virtual) {
    if (!(pts > 0)) return 0;
    if (currentTx()) return addScore(run, 'effect', pts);
    var cxD = (run && run.world && run.world.table) ? (run.world.table.worldW || 400) / 2 : 179;
    txBegin(run, { x: x == null ? cxD : x, y: y == null ? 200 : y, virtual: !!virtual });
    addScore(run, 'effect', pts);
    txEnd(run);
    return pts;
  }

  /* 시너지 점수 — 거래 안이면 synergy 점수로 합산(별도 팝업 없음) */
  function addSynergy(run, pts) {
    if (!(pts > 0)) return 0;
    if (currentTx()) return addScore(run, 'synergy', pts);
    var cxS = (run && run.world && run.world.table) ? (run.world.table.worldW || 400) / 2 : 179;
    txBegin(run, { x: cxS, y: 220 });
    addScore(run, 'synergy', pts);
    txEnd(run);
    return pts;
  }

  /* ---- v1.1 콤보 (공별 독립) --------------------------------------------- */
  function registerComboHit(run, ballId) {
    if (ballId == null) return 0;
    if (!run.combo) run.combo = {};
    var n = (run.combo[ballId] || 0) + 1;
    run.combo[ballId] = n;
    run.comboLastBallId = ballId;
    return n;
  }

  function resetComboForBall(run, ballId) {
    if (!run.combo || ballId == null) return;
    if (run.combo[ballId] != null) {
      delete run.combo[ballId];
      if (run.comboLastBallId === ballId) run.comboLastBallId = null;
    }
  }

  /* HUD/표시용: 가장 최근 유효 충돌 공의 콤보, 없으면 남은 공 중 최고값, 없으면 0 */
  function getDisplayCombo(run) {
    var c = run.combo || {}, last = run.comboLastBallId;
    if (last != null && (c[last] || 0) > 0) return c[last];
    var best = 0;
    for (var id in c) { if (c[id] > best) best = c[id]; }
    return best;
  }

  function getComboForBall(run, ballId) { return (run.combo && run.combo[ballId]) || 0; }
  // v1.3: 콤보 마일스톤 — ×5 즉시 +300, ×10 즉시 +700 (같은 체인에서 각 1회, 플리퍼 초기화 후 재획득 가능)
  function comboMilestone(n) { return (n === 5 || n === 10) ? n : 0; }
  function comboMilestoneBonus(n) {
    if (n === 5) return TUNE.comboMilestone5;
    if (n === 10) return TUNE.comboMilestone10;
    return 0;
  }
  /* 실제 점수 오브젝트 충돌 거래(tx) 안에서 콤보 등록 + 마일스톤 보너스(effect 집계) */
  function applyComboMilestone(run, tx, cnt, x, y) {
    tx.combo = cnt;
    var ms = comboMilestone(cnt);
    if (!ms) return 0;
    var bonus = comboMilestoneBonus(ms);
    addScore(run, 'effect', bonus);
    tx.milestone = ms;
    run.flashes.push({ kind: 'comboMilestone', count: cnt, bonus: bonus, x: x, y: y, t: run.time });
    return bonus;
  }

  /* 배너 중복 방지 (같은 kind:id 가 짧은 간격에 반복되면 1개만) */
  function pushBanner(run, b, minGap) {
    if (!run.bannerSeen) run.bannerSeen = {};
    var key = b.kind + ':' + (b.id || b.text || '');
    var last = run.bannerSeen[key];
    if (last != null && run.time - last < (minGap == null ? 0.5 : minGap)) return false;
    run.bannerSeen[key] = run.time;
    run.banners.push(b);
    return true;
  }

  function bossTargetOf(run) {
    var w = run && run.world, ts = w && w.table && w.table.targets;
    if (!ts) return null;
    for (var i = 0; i < ts.length; i++) if (ts[i].kind === 'boss') return ts[i];
    return null;
  }

  /* v0.9.2 보스 기믹(Phase 2·3): 쉴드 · 약점 노출 · 약점 이동 */
  function bossGimmickCfg(run) {
    var D = root.PinballV2Data;
    if (!D || !D.bossGimmickFor) return null;
    return D.bossGimmickFor(run && run.phaseNo);
  }
  function initBossGimmick(run) {
    run.bossGimmick = null;
    if (!run || run.stageKind !== 'boss') return null;
    var cfg = bossGimmickCfg(run);
    if (!cfg) return null;
    var gi = {
      phase: run.phaseNo,
      shield: false, shieldUsed: false,
      shieldAtHp: Math.max(1, Math.floor(run.bossMaxHp * (cfg.shieldPct || 0.5))),
      seqNext: 1, bumperMask: 0,
      exposedUntil: 0, exposedSec: cfg.exposedSec || 5, exposedMult: cfg.exposedMult || 1.5,
      moveEvery: cfg.moveEvery || 0, directHits: 0, weakPos: 0, baseX: null,
      blocks: 0, breaks: 0, moves: 0, exposedHits: 0
    };
    var bt = bossTargetOf(run);
    if (bt) gi.baseX = bt.x;
    run.bossGimmick = gi;
    return gi;
  }
  function bossExposed(run) {
    var gi = run && run.bossGimmick;
    return !!(gi && gi.exposedUntil > run.time);
  }
  function moveBossWeakpoint(run) {
    var gi = run && run.bossGimmick;
    if (!gi || !gi.moveEvery) return false;
    var D = root.PinballV2Data;
    var cyc = (D && D.BOSS.WEAK_MOVE_CYCLE) || [0, -1, 1];
    var off = (D && D.BOSS.WEAK_MOVE_OFFSET) || 34;
    var bt = bossTargetOf(run);
    if (!bt) return false;
    if (gi.baseX == null) gi.baseX = bt.x;
    gi.weakPos = (gi.weakPos + 1) % cyc.length;
    var ww = (run.world && run.world.table && run.world.table.worldW) || 450;
    var nx = Math.max(60, Math.min(ww - 60, gi.baseX + cyc[gi.weakPos] * off));
    bt.x = nx;
    gi.moves++;
    run.flashes.push({ kind: 'weakMove', x: nx, y: bt.y, t: run.time });
    run.popups.push({ kind: 'info', x: nx, y: bt.y - 44, text: '약점 이동!', color: '#F3C052', t: run.time });
    return true;
  }
  function breakBossShield(run, gi) {
    gi.shield = false; gi.breaks++;
    gi.exposedUntil = run.time + (gi.exposedSec || 5);
    var bt = bossTargetOf(run);
    var bx = bt ? bt.x : 225, by = bt ? bt.y : 300;
    run.flashes.push({ kind: 'shieldBreak', x: bx, y: by, t: run.time });
    run.popups.push({ kind: 'info', x: bx, y: by - 74, text: 'BREAK!', color: '#FFE89E', t: run.time, big: true });
    pushBanner(run, { kind: 'bossHit', text: '보호막 파괴!  약점 노출 ×1.5 (' + (gi.exposedSec || 5) + '초)', t: run.time }, 0.3);
  }
  /* 보호막 활성 중 실제 타격: 범퍼 A·B·C 각 1회 또는 타깃 1→2→3 순차 1세트 → 파괴 */
  function bossGimmickOnRealHit(run, type, key) {
    var gi = run && run.bossGimmick;
    if (!gi || !gi.shield) return false;
    if (type === 'bumper') {
      var bit = (key === 'A') ? 1 : (key === 'B') ? 2 : (key === 'C') ? 4 : 0;
      if (!bit) return false;
      gi.bumperMask |= bit;
      if ((gi.bumperMask & 7) === 7) { breakBossShield(run, gi); return true; }
    } else if (type === 'target') {
      var num = parseInt(key, 10) || 0;
      if (!num) return false;
      if (num === gi.seqNext) {
        gi.seqNext++;
        if (gi.seqNext > 3) { breakBossShield(run, gi); return true; }
      } else {
        gi.seqNext = (num === 1) ? 2 : 1;
      }
    }
    return false;
  }

  /* v2.1.5 보스 HP 피해 팝업은 '보스 위'(약점 코어 위쪽 고정열)로만 —
   *  점수(+300) 팝업은 타깃 바깥 좌/우 번갈아 배치라 서로 겹치지 않는다. */
  function damageBoss(run, dmg, virtual, opts) {
    /* v2.1: 보스 HP 피해는 보스전(6구간)에서만 처리한다.
     *  일반전(stage1~3)에 보스형 타깃이 있어도 HP·토스트·비네트가 뜨지 않는다. */
    if (run.stageKind !== 'boss') return;
    opts = opts || {};
    dmg = Math.max(0, dmg);
    if (!dmg) return;
    var gi0 = run.bossGimmick;
    /* v0.9.2: 보호막 활성 중에는 모든 보스 HP 피해 차단 (0 + 튀김 연출) */
    if (gi0 && gi0.shield) {
      gi0.blocks++;
      var btS = bossTargetOf(run);
      run.flashes.push({ kind: 'shieldBlock', x: btS ? btS.x : 225, y: btS ? btS.y : 300, t: run.time });
      if (!opts.silent) pushBanner(run, { kind: 'bossHit', text: '보호막 — 피해 차단!  타깃 1→2→3 · 범퍼 A·B·C 로 파괴', t: run.time }, 0.9);
      return;
    }
    run.bossHp = Math.max(0, run.bossHp - dmg);
    run.flashes.push({ kind: 'bossDamage', dmg: dmg, virtual: !!virtual, convert: !!opts.convert, t: run.time });
    /* v0.9.2: HP 50% 이하가 되면 1회 보호막 전개 (Phase 2·3) */
    if (gi0 && !gi0.shieldUsed && run.bossHp > 0 && run.bossHp <= gi0.shieldAtHp) {
      gi0.shield = true; gi0.shieldUsed = true;
      var btU = bossTargetOf(run);
      run.flashes.push({ kind: 'shieldUp', x: btU ? btU.x : 225, y: btU ? btU.y : 300, t: run.time });
      pushBanner(run, { kind: 'bossHit', text: '보호막 전개!  타깃 1→2→3 · 범퍼 A·B·C 를 맞혀 파괴', t: run.time }, 0.5);
    }
    var bt = bossTargetOf(run);
    var cxB = bt ? bt.x : ((run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 200));
    /* v2.1.6: -10 HP 팝업 시작 y — 보스 상단 림 위 20 (타이틀 명판 아래 · 최대 3개까지 위로 20px 스택, render 가 타이틀 안전선 클램프) */
    var topY = bt ? (bt.y - bt.r - 20) : 250;
    run.popups.push({
      kind: 'bossDamage', x: cxB, y: topY,
      dmg: dmg, text: '-' + dmg + ' HP' + (virtual ? ' (가상)' : (opts.convert ? ' (환산)' : '')),
      color: virtual ? '#fca5a5' : '#f87171', t: run.time, virtual: !!virtual, convert: !!opts.convert
    });
    if (!opts.silent) {
      pushBanner(run, {
        kind: 'bossHit',
        text: (virtual ? '약점 가상 타격  -' : (opts.convert ? '효과 환산  -' : '약점 직접 타격  -')) + dmg,
        t: run.time
      }, 0.3);
    }
  }

  /* v2.1.5 보스전 점수형 효과 → HP 환산: 효과+시너지 보너스 점수가 TUNE.bossScoreToHp 누적 시 HP −1
   *  (보스 약점을 직접 맞히지 않아도 점수형 조합이 보스전에서 의미를 갖도록) */
  function convertBossEffectScore(run, pts, ballId) {
    if (run.stageKind !== 'boss' || !(pts > 0) || run.bossHp <= 0) return 0;
    var per = TUNE.bossScoreToHp || 600;
    run.bossEffBank = (run.bossEffBank || 0) + pts;
    var hpDmg = Math.floor(run.bossEffBank / per);
    if (hpDmg <= 0) return 0;
    run.bossEffBank -= hpDmg * per;
    run.bossHpConverted = (run.bossHpConverted || 0) + hpDmg;
    damageBoss(run, hpDmg, false, { convert: true, silent: true });
    return hpDmg;
  }

  /* v2.1.5 연쇄·추가 타격형(L26·L27·R20·S13) 보스 가상 피격 가드: 내부 쿨다운 + 1.5초 창 상한 3회 */
  function bossVirtualAllowed(run) {
    var t = run.time;
    if (t < (run.bossVHitCd || 0)) { run.bossVHitSuppressed = (run.bossVHitSuppressed || 0) + 1; return false; }
    var win = TUNE.bossVirtualWin || 1.5, times = run.bossVHitTimes || (run.bossVHitTimes = []);
    var cut = t - win, out = [];
    for (var i = 0; i < times.length; i++) if (times[i] >= cut) out.push(times[i]);
    run.bossVHitTimes = out;
    if (out.length >= (TUNE.bossVirtualMaxPerWin || 3)) { run.bossVHitSuppressed = (run.bossVHitSuppressed || 0) + 1; return false; }
    out.push(t);
    run.bossVHitCd = t + (TUNE.bossVirtualCd || 0.4);
    return true;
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
          hitBumper(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power, ballId: ev.ballId });
          break;
        case 'target':
          hitTarget(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power, ballId: ev.ballId });
          break;
        case 'sling':
          hitSling(run, ev.idx, { virtual: false, x: ev.x, y: ev.y, power: ev.power, ballId: ev.ballId });
          break;
        case 'flipper':
          onFlipper(run, ev);
          break;
        case 'drain':
          onDrain(run, ev);
          break;
        case 'safety':
          // v1.2 세이프티 범퍼: 점수·콤보·도전 카운터 없음 — 반사 연출만
          run.flashes.push({ kind: 'safetyHit', x: ev.x, y: ev.y, power: ev.power, ballId: ev.ballId, t: run.time });
          break;
        case 'kickback':
          onKickback(run, ev);
          break;
        case 'sensor':
          if (ev.kind === 'drainDanger') {
            if (ev.phase === 'enter') run.dangerBalls[ev.ballId] = true;
            else delete run.dangerBalls[ev.ballId];
            run.flashes.push({ kind: 'sensor', sensorId: ev.sensorId, phase: ev.phase, ballId: ev.ballId, t: run.time });
          } else if (ev.kind === 'outlane') {
            if (ev.phase === 'enter') {
              if (!run.kickbackStats) run.kickbackStats = blankKickbackStats();
              run.kickbackStats.outlaneEntries++;
              /* v2.1 [7] 왼쪽 아웃레인 별가루 +1 래치: 공(ballId)당 최대 1회. 오른쪽 아웃레인은 이 센서가 없고 호출도 막혀 있다. */
              grantLeftOutlaneDust(run, ev);
            }
          } else if (ev.kind === 'inlane') {
            if (ev.phase === 'enter' && ev.vy > 0) onInlaneReturn(run, ev);
          }
          break;
        case 'rollover':
          // v2.1.3: 상단 리턴 레인 롤오버 게이트 — 소량 기본 점수 + 게이트 점등 플래시(효과·시너지 배율 없음)
          addScore(run, 'base', TUNE.rolloverScore);
          run.flashes.push({ kind: 'rollover', idx: ev.idx, x: ev.x, y: ev.y, ballId: ev.ballId, t: run.time });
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

  function blankKickbackStats() {
    return { outlaneEntries: 0, saves: 0, savedBalls: {}, redrainAfterSave: 0 };
  }

  /* v2.1 [7] 왼쪽 아웃레인 별가루 +1 래치
   *  · 공 단위(ballId + run.dustLatch) 로 잠금 — 같은 공이 왼쪽 아웃레인 센서를 여러 번 지나도 최대 1회.
   *  · 지급 순서는 이 한 곳에 고정: (1) 왼쪽 아웃레인 enter 센서 → (2) 물리 구제(kickback) 판정 → (3) 드레인 처리(onDrain).
   *    grantLeftOutlaneDust 는 enter 센서 시점에만 호출되고, right(outlaneR) 는 센서 자체가 없어 지급 경로가 없다.
   *  · 재화(별씨앗) +1 과 별가루 카운터(run.starDust)를 함께 올린다. */
  function grantLeftOutlaneDust(run, ev) {
    if (!ev || ev.side !== 'L') return 0;                       // 오른쪽 지급 없음
    if (ev.ballId == null) return 0;
    if (!run.dustLatch) run.dustLatch = {};
    if (run.dustLatch[ev.ballId]) return 0;                     // 이 공은 이미 지급됨
    run.dustLatch[ev.ballId] = true;
    if (!run.starDustBalls) run.starDustBalls = {};
    run.starDustBalls[ev.ballId] = (run.starDustBalls[ev.ballId] || 0) + 1;
    run.starDust = (run.starDust || 0) + 1;
    run.starDustTotal = (run.starDustTotal || 0) + 1;
    var G = root.PinballGame;
    if (G && G.addCurrency) G.addCurrency(run, 1);
    run.flashes.push({ kind: 'starDust', ballId: ev.ballId, x: 34 * ((run.world && run.world.table && run.world.table.sx) || 1), y: 610, t: run.time });
    return 1;
  }

  /* v1.5 왼쪽 아웃레인 1회성 구제 발동 */
  function onKickback(run, ev) {
    if (!run.kickbackStats) run.kickbackStats = blankKickbackStats();
    run.kickbackStats.saves++;
    if (ev.ballId != null) run.kickbackStats.savedBalls[ev.ballId] = true;
    run.flashes.push({ kind: 'kickbackSave', x: ev.x, y: ev.y, fromX: ev.fromX, fromY: ev.fromY, toX: ev.toX, toY: ev.toY, ballId: ev.ballId, power: ev.power, t: run.time });
    pushBanner(run, { kind: 'save', id: 'KICKBACK', kicker: 'SAVE!', text: '왼쪽 아웃레인 구제!', t: run.time }, 0.2);
  }

  /* v1.5 인레인 진입 생존 피드백 RETURN! — 같은 진입이 짧은 간격에 중복 발동하지 않도록 쿨다운 */
  var INLANE_RETURN_COOLDOWN = 1.2;
  function onInlaneReturn(run, ev) {
    if (run.lastReturnAt != null && run.time - run.lastReturnAt < INLANE_RETURN_COOLDOWN) return;
    run.lastReturnAt = run.time;
    run.flashes.push({ kind: 'inlaneReturn', side: ev.side, x: ev.x, y: ev.y, ballId: ev.ballId, t: run.time });
  }

  /* v2.1.7: 플리퍼 잔상(발광 아웃라인)·사운드 피드백은 '실제 스윙 상승 중 타격'에서만 발동한다.
   *  · 최소 상대 법선 속도(ev.power) 임계값 + rising 조건 — 정지/비활성 플리퍼에 공이 닿기만 하거나
   *    저속으로 굴러가는 접촉에서는 잔상·히트 이펙트 0.
   *  · 물리 반발·콤보 초기화·도전 카운터(active) 로직은 기존 그대로. */
  var FLIPPER_FX_MIN_POWER = 170;
  function isFlipperFxHit(ev) {
    return !!(ev && ev.rising && ev.power >= FLIPPER_FX_MIN_POWER);
  }
  function onFlipper(run, ev) {
    run.flashes.push({ kind: 'flipper', side: ev.side, rising: !!ev.rising, active: !!ev.active, power: ev.power, fxHit: isFlipperFxHit(ev), t: run.time });
    // v1.1 콤보: 해당 공이 플리퍼에 접촉하면 그 공의 콤보만 초기화 (다른 공 콤보는 유지)
    if (ev.ballId != null) resetComboForBall(run, ev.ballId);
    // v1.5 플리퍼 반응 계측 (터치 side ↔ 충돌 flipper side · active · seqBefore→seqAfter · 지연 ms)
    if (root.PinballTelemetry && root.PinballTelemetry.onFlipperHit) root.PinballTelemetry.onFlipperHit(run, ev);
    // v1.1: 플레이어가 실제로 작동시킨 플리퍼 타격(up=true)만 도전 순서에 인정
    // v1.2: N04 더블 디펜스(같은 공 좌·우 받아내기)를 위해 ballId도 전달
    root.PinballEffects.onRealHit(run, { type: 'flipper', side: ev.side, active: !!ev.active, rising: !!ev.rising, ballId: ev.ballId });
  }

  /* 드레인 처리 — 순서를 여기 한 곳에 고정한다 (v2.1):
   *   0) 물리 단계에서 이미 왼쪽 아웃레인 구제(kickback, charged=true)가 드레인 판정보다 먼저 발동해 공을 살려낸다.
   *   1) 드레인된 공의 메타·위험 표시 정리 →  2) 재드레인 통계 →  3) 공별 콤보 종료
   *   4) 기본 공이면 생존 구제(S16 → N04) 소비 판정: 살아나면 공 수 유지·재스폰
   *   5) 아니면 드레인 확정(남은 공 −1)
   *   별가루 +1 래치(grantLeftOutlaneDust)는 센서 enter 시점에 이미 공 단위로 잠겼으므로 여기서 다시 지급하지 않는다. */
  function onDrain(run, ev) {
    var meta = run.ballMeta[ev.ballId];
    delete run.ballMeta[ev.ballId];
    delete run.dangerBalls[ev.ballId];
    // v1.5 지표: 구제된 공이 다시 드레인된 경우
    if (run.kickbackStats && run.kickbackStats.savedBalls[ev.ballId]) {
      delete run.kickbackStats.savedBalls[ev.ballId];
      run.kickbackStats.redrainAfterSave++;
    }
    // v1.1 콤보: 드레인된 공의 콤보 체인 종료 (다른 공 영향 없음)
    resetComboForBall(run, ev.ballId);
    if (meta && !meta.extra) {
      // v1.2 생존 구제: 기본 공 드레인 시점에만 소비. 라스트 찬스(S16) 우선 → N04 더블 디펜스.
      //   추가 공(extra) 드레인은 공 수를 깎지 않으므로 구제를 소비하지 않는다.
      var E2 = root.PinballEffects;
      var save = (E2 && E2.consumeDrainSave) ? E2.consumeDrainSave(run, ev) : null;
      if (save) {
        run.respawnAt = run.time + 0.35;      // 남은 공 수 유지 → 즉시 기본 공 재스폰
        run.flashes.push({ kind: 'save', source: save, x: ev.x, y: ev.y, t: run.time });
        return;
      }
      run.flashes.push({ kind: 'drain', ballId: ev.ballId, t: run.time, x: ev.x, y: ev.y });
      // 기본 공(primary) 드레인만 남은 공 -1. 멀티볼 추가 공(extra)은 독립 드레인.
      run.ballsLeft = Math.max(0, run.ballsLeft - 1);
      run.respawnAt = run.time + 0.5;
      return;
    }
    run.flashes.push({ kind: 'drain', ballId: ev.ballId, t: run.time, x: ev.x, y: ev.y });
  }

  /* ---- 범퍼 실제/가상 충돌 ------------------------------------------------ */
  function hitBumper(run, idx, opts) {
    var w = run.world, b = w.table.bumpers[idx];
    if (!b) return;
    var E = root.PinballEffects;
    var S = root.PinballSynergy;
    var mods = E.getModifiers(run);
    var virtual = !!opts.virtual;

    // 출처별 집계: base(기본×시설 성장 배율) × effect배수 × synergy배수
    var facMult = facilityMult(run, 'bumper');
    var synS13 = (opts.cause === 'S13' && S.has(run, 'N01+S13'));
    var effectMult = 1;
    if (mods.n01Active) effectMult *= TUNE.n01Mult;
    effectMult *= mods.globalMult * mods.chaosMult;
    var synergyMult = synS13 ? TUNE.synN01S13Mult : 1;
    var basePts = Math.round(BASE_SCORES.bumper * facMult);
    var effOnly = Math.round(basePts * effectMult);
    var pts = Math.round(basePts * effectMult * synergyMult);

    // 정예전 장갑 범퍼 — 실제 충돌만: 1타=장갑 해제, 2타=파괴 보너스 후 재장갑 (단계 규칙 → base)
    var armorNote = null, stageBonus = 0;
    if (!virtual && run.stageKind === 'elite') {
      if (run.armor[idx] === 0) {
        run.armor[idx] = 1; armorNote = 'break';
      } else {
        run.armor[idx] = 0; armorNote = 'destroy';
        stageBonus = TUNE.eliteArmorDestroy;
      }
    }

    var tx = txBegin(run, {
      x: opts.x != null ? opts.x : b.x,
      y: opts.y != null ? opts.y - 6 : b.y - 16,
      ballId: opts.ballId, virtual: virtual, cause: opts.cause
    });
    addScore(run, 'base', basePts + stageBonus);
    addScore(run, 'effect', effOnly - basePts);
    addScore(run, 'synergy', pts - effOnly);
    run.flashes.push({ kind: 'bumper', idx: idx, virtual: virtual, t: run.time });

    if (run.eliteGimmick) {
      if (armorNote === 'break') run.eliteGimmick.armorBreaks++;
      else if (armorNote === 'destroy') { run.eliteGimmick.armorDestroys++; run.eliteGimmick.armorBonus += stageBonus; }
    }
    if (armorNote) {
      run.flashes.push({ kind: armorNote === 'break' ? 'armorBreak' : 'armorDestroy', idx: idx, t: run.time });
      run.popups.push({
        kind: 'info', x: b.x, y: b.y - 40,
        text: armorNote === 'break' ? '장갑 해제!' : '장갑 파괴!',
        color: armorNote === 'break' ? '#7dd3fc' : '#fbbf24', t: run.time
      });
    }
    if (synS13) S.proc(run, 'N01+S13', 0, b.x, b.y - 20, '충격파 과충전');

    if (virtual) { txEnd(run); return; }   // 가상 충돌: 콤보·도전 카운터·연쇄·시설 경험치 없음

    // v1.6.0 시설군 자동 성장: 실제 범퍼 충돌만 누적 (이번 타격 점수는 타격 전 레벨 기준)
    growFacility(run, 'bumper');
    // v0.9.2 보스 보호막: 범퍼 A·B·C 각 1회 (실제 타격만)
    bossGimmickOnRealHit(run, 'bumper', b.id);

    // v1.5 계측: 실제 범퍼 충돌 직후 플리퍼 앞으로 튕겨 나오는지 추적
    if (root.PinballTelemetry && root.PinballTelemetry.noteBumperHit) root.PinballTelemetry.noteBumperHit(run, { virtual: false, x: b.x, y: b.y, ballId: opts.ballId });

    // v1.1 콤보: 실제 점수 오브젝트 충돌만 +1 (공별 독립) — v1.3: ×5/×10 마일스톤 즉시 보너스
    var cnt = registerComboHit(run, opts.ballId);
    applyComboMilestone(run, tx, cnt, b.x, b.y);

    if (mods.n01Active) E.consumeBumperBuff(run);

    resolvePendingBumperTriggers(run, idx);
    procChaosAndPrism(run, b.x, b.y, 'bumper:' + idx);

    E.onRealHit(run, { type: 'bumper', idx: idx, id: b.id, x: b.x, y: b.y });
    txEnd(run);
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
    var bossFight = isBoss && run.stageKind === 'boss';    // v2.1: 보스 HP·약점 토스트는 보스전에서만

    var mult = mods.globalMult * mods.chaosMult * (mods.targetMult || 1);
    // v1.6.0: 타깃 1·2·3(달빛 열매)은 시설군 성장 배율 적용 — 보스 약점은 별개(×1.0, 성장 누적 없음)
    var basePts = Math.round(BASE_SCORES.target * (isBoss ? 1 : facilityMult(run, 'target')));
    var pts = Math.round(basePts * mult);

    // 정예전 순차 타깃 1→2→3 (실제 충돌 + 번호 타깃만) — 단계 규칙 보너스 → base
    var seqNote = null, stageBonus = 0;
    if (!virtual && run.stageKind === 'elite' && !isBoss) {
      if (t.num === run.seqNext) {
        stageBonus += TUNE.eliteSeqStep;
        run.seqNext++;
        if (run.seqNext > 3) {
          stageBonus += TUNE.eliteSeqComplete;
          seqNote = '순차 완성!';
          run.seqNext = 1;
        } else {
          seqNote = '순차 단계!';
        }
        if (run.eliteGimmick) {
          run.eliteGimmick.seqSteps++; run.eliteGimmick.seqBonus += stageBonus;
          if (seqNote === '순차 완성!') run.eliteGimmick.seqCompletes++;
        }
      } else {
        run.seqNext = (t.num === 1) ? 2 : 1;
      }
    }

    // v2.1.5 보스전 팝업 분리: HP 피해는 '보스 위'(damageBoss 고정), 점수 팝업은 타깃 바깥 좌/우 번갈아
    var bossSide = 0;
    if (isBoss && bossFight) { run.bossHitFlip = !run.bossHitFlip; bossSide = run.bossHitFlip ? 1 : -1; }
    var tx = txBegin(run, {
      /* v2.1.6: 보스 점수 팝업은 보스 좌/우 바깥 + 보스 중심보다 위(y=t.y−40) — WEAKPOINT 라벨·타이틀과 겹침 0 */
      x: isBoss ? (t.x + bossSide * (t.r + 66)) : t.x,
      y: isBoss ? (t.y - 40) : (t.y - t.r - 10),
      ballId: opts.ballId, virtual: virtual, cause: opts.cause,
      bossTarget: isBoss && bossFight, bossSide: bossSide
    });
    addScore(run, 'base', basePts + stageBonus);
    addScore(run, 'effect', pts - basePts);
    run.flashes.push({ kind: bossFight ? 'bossHit' : 'target', idx: idx, virtual: virtual, t: run.time });
    if (seqNote) {
      run.popups.push({ kind: 'info', x: t.x, y: t.y - 44, text: seqNote, color: '#fbbf24', t: run.time });
    }

    var buf = run.effects.buf;

    // S17 현상금 타깃 (번호 타깃, 실제/가상 모두 처리 — 타깃 보상 → effect)
    if (!isBoss && buf.bountyTargetId === t.id) {
      buf.bountyTargetId = null;
      addScore(run, 'effect', TUNE.s17Bounty);
      run.flashes.push({ kind: 'bountyClaim', idx: idx, t: run.time });
      if (mods.targetJackpotActive && S.has(run, 'S17+R21')) {
        S.proc(run, 'S17+R21', TUNE.synS17R21, t.x, t.y - 64, '현상금 잭팟 +' + TUNE.synS17R21);
      }
    }

    // N03 좌우 리듬(와이드 플리퍼)은 점수 보너스가 없다 — v1.2에서 타깃 +500 및 n03Ready 제거.
    // N02 타깃 워밍업: 다음 타깃 적중 점수 +300 → effect (번호 타깃만, 실제·가상 모두 소비)
    if (!isBoss && buf.n02Ready) {
      buf.n02Ready = false;
      addScore(run, 'effect', TUNE.n02Bonus);
      run.flashes.push({ kind: 'n02Bonus', idx: idx, t: run.time });
    }

    // 시너지 R19+L27: 프리즘 멀티볼의 타깃 추가 적중 보너스 → synergy
    if (virtual && opts.cause === 'L27' && S.has(run, 'R19+L27')) {
      S.proc(run, 'R19+L27', TUNE.synR19L27, t.x, t.y - 100, '프리즘 추가 타격 +' + TUNE.synR19L27);
    }

    if (bossFight) {
      // 보스 약점(보스전 전용): 실제 -10 HP(노출 중 ×1.5 = -15) / 가상 -2 HP — HP 팝업은 보스 위 고정열
      // v0.9.2: 보호막 활성 중에는 damageBoss가 차단(0) · 노출 중 직접 타격은 ×1.5
      var gi = run.bossGimmick;
      if (!virtual) {
        var dBoss = TUNE.bossDirectDamage;
        var exposedNow = !!(gi && gi.exposedUntil > run.time);
        if (exposedNow) dBoss = Math.round(dBoss * (gi.exposedMult || 1.5));
        damageBoss(run, dBoss, false);
        if (gi && !gi.shield && run.bossHp > 0) {
          gi.directHits++;
          if (exposedNow) gi.exposedHits++;
          if (gi.moveEvery && gi.directHits % gi.moveEvery === 0) moveBossWeakpoint(run);
        }
      } else if (bossVirtualAllowed(run)) {
        damageBoss(run, TUNE.bossVirtualDamage, true);
      }
    }

    if (virtual) { txEnd(run); return; }   // 가상 충돌: 콤보·도전 카운터·연쇄·시설 경험치 없음

    // v0.9.2 보스 보호막: 번호 타깃 1→2→3 순차 1세트 (실제 타격만)
    if (!isBoss) bossGimmickOnRealHit(run, 'target', t.num);

    // v1.6.0 시설군 자동 성장: 번호 타깃(1·2·3) 실제 충돌만 누적 (보스 약점 제외)
    if (!isBoss) growFacility(run, 'target');

    // v1.1 콤보: 실제 타깃(보스 약점 포함) 충돌만 +1 — v1.3: ×5/×10 마일스톤 즉시 보너스
    var cnt = registerComboHit(run, opts.ballId);
    applyComboMilestone(run, tx, cnt, t.x, t.y);

    procChaosAndPrism(run, t.x, t.y, 'target:' + idx);

    if (!isBoss) E.onRealHit(run, { type: 'target', idx: idx, id: t.id, num: t.num });
    txEnd(run);
  }

  /* ---- 슬링샷 충돌 -------------------------------------------------------- */
  function hitSling(run, idx, opts) {
    var E = root.PinballEffects;
    var mods = E.getModifiers(run);
    // v1.6.0: 슬링샷(탄성 덩굴)도 시설군 성장 배율 — 외형·점수만 성장, 반발력/물리는 불변
    var basePts = Math.round(BASE_SCORES.sling * facilityMult(run, 'sling'));
    var pts = Math.round(basePts * mods.globalMult * mods.chaosMult);
    var tx = txBegin(run, { x: opts.x, y: opts.y - 10, ballId: opts.ballId, virtual: !!opts.virtual });
    addScore(run, 'base', basePts);
    addScore(run, 'effect', pts - basePts);
    run.flashes.push({ kind: 'sling', idx: idx, t: run.time });
    if (opts.virtual) { txEnd(run); return; }
    growFacility(run, 'sling');
    var cnt = registerComboHit(run, opts.ballId);
    applyComboMilestone(run, tx, cnt, opts.x, opts.y);
    procChaosAndPrism(run, opts.x, opts.y, 'sling:' + idx);
    E.onRealHit(run, { type: 'sling', idx: idx });
    txEnd(run);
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

  /* ---- 가상 충돌 (연쇄 깊이 depth <= 3 상한 · 현재 구현은 virtualDepth 1) --- */
  function virtualHit(run, type, idx, opts) {
    var maxDepth = TUNE.chainDepthMax || 3;
    run.chainDepth = run.chainDepth || 0;
    if (run.virtualDepth >= 1 || run.chainDepth >= maxDepth) {
      run.suppressedVirtual = (run.suppressedVirtual || 0) + 1;
      return;
    }
    run.virtualDepth++; run.chainDepth++;
    if (run.chainDepth > (run.maxChainDepth || 0)) run.maxChainDepth = run.chainDepth;
    try {
      opts = opts || {};
      if (type === 'bumper') hitBumper(run, idx, { virtual: true, cause: opts.cause });
      else if (type === 'target') hitTarget(run, idx, { virtual: true, cause: opts.cause });
    } finally {
      run.virtualDepth--; run.chainDepth--;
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
  /* v1.9.0: 스테이지 실측 테이블 기준 멀티볼 스폰 후보 (범퍼·타깃 사이 빈 공간) */
  function spawnCandidates(table) {
    var bs = table.bumpers, ts = table.targets;
    var a = bs[0], b = bs[1], c = bs[2] || bs[0];
    var t1 = ts[0], t3 = ts[ts.length > 3 ? 2 : ts.length - 1];
    var cx = (t1.x + t3.x) / 2;
    return [
      { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 34, vx: -130, vy: 90 },
      { x: cx, y: t1.y - 78, vx: 130, vy: 90 },
      { x: t1.x - 22, y: t1.y + 62, vx: 120, vy: 100 },
      { x: t3.x + 22, y: t3.y + 62, vx: -120, vy: 100 },
      { x: (a.x + b.x) / 2 + 20, y: c.y - 60, vx: 60, vy: 130 }
    ];
  }

  function freeSpot(run, x, y) {
    var w = run.world, r = P.BALL_R, i, segs = w.table.segments;
    var ln = w.table.lane;
    var sxA = w.table.sx || 1;   // v2.1.1: 월드 가로 배율(원본 비율 복원)
    if (x < 26 * sxA || x > ln.dividerX - 10 || y < 60 || y > ln.restY - 60) return false;
    var need = P.WALL_R + r + 6;
    for (i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (sg.kind === 'sling') continue;
      var cp = P.closestOnSegment(x, y, sg.ax, sg.ay, sg.bx, sg.by);
      var sx = x - cp.x, sy = y - cp.y;
      if (sx * sx + sy * sy < need * need) return false;
    }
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
      var cp2 = P.closestOnSegment(x, y, s.ax, s.ay, s.bx, s.by);
      var sx2 = x - cp2.x, sy2 = y - cp2.y;
      if (sx2 * sx2 + sy2 * sy2 < (P.WALL_R + r + 6) * (P.WALL_R + r + 6)) return false;
    }
    for (i = 0; i < w.balls.length; i++) {
      var bb = w.balls[i];
      var dx = x - bb.x, dy = y - bb.y;
      if (dx * dx + dy * dy < (2 * r + 6) * (2 * r + 6)) return false;
    }
    return true;
  }

  function spawnExtraBall(run) {
    var w = run.world;
    if (w.balls.length >= (TUNE.multiballMax || 3)) return false;
    var cands = spawnCandidates(w.table);
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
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

  /* v2.1.5 멀티볼: 활성 중 재발동은 재분열(공 추가) 금지 — 시간 연장 + 점수 보정(+300).
   *  새 발동도 최대 공 개수 캡(TUNE.multiballMax = 3)을 넘지 않는다. */
  function activateMultiball(run, target, duration, srcId) {
    var mb = run.effects.buf.multiBall;
    var wasActive = run.time < mb.until && (mb.target || 0) >= 2;
    var cap = TUNE.multiballMax || 3;
    if (wasActive) {
      mb.target = Math.min(cap, Math.max(mb.target || 0, target));
      mb.until = Math.max(mb.until, run.time + duration);
      /* v2.1.6: 활성 중 재발동이라도 현재 활성 공 수 < min(cap, target) 이면 부족한 개수만큼만 보충
       *  (예: S11 2공 → R19 3공이면 딱 1개). 이미 충분하면 기존대로 공 추가 없이 +300 + 시간 연장. */
      var want = Math.min(cap, target);
      var spawned = 0, guard2 = 0;
      while (run.world.balls.length < want && guard2 < 4) {
        guard2++;
        if (!spawnExtraBall(run)) break;
        spawned++;
      }
      if (spawned === 0) {
        var cxR = (run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 200);
        award(run, TUNE.multiballRecompense, cxR, 250, DEF_NAME(srcId) + ' 연장 +' + TUNE.multiballRecompense, '#3FE0C5', false);
      }
      run.flashes.push({ kind: spawned > 0 ? 'multiballSupplement' : 'multiballExtend', target: mb.target, spawned: spawned, id: srcId || null, t: run.time });
    } else {
      mb.target = Math.min(cap, target);
      mb.until = run.time + duration;
      var guard = 0;
      while (run.world.balls.length < Math.min(cap, mb.target) && guard < 4) {
        guard++;
        if (!spawnExtraBall(run)) break;
      }
      run.flashes.push({ kind: 'multiball', target: mb.target, t: run.time });
    }
    run.multiballActivations = (run.multiballActivations || 0) + 1;
    if (run.world && run.world.balls.length > (run.maxBallsSeen || 0)) run.maxBallsSeen = run.world.balls.length;
  }
  function DEF_NAME(id) {
    if (!id) return '멀티볼';
    var E = root.PinballEffects;
    var d = E && E.defOf ? E.defOf(id) : null;
    return d ? d.name : '멀티볼';
  }

  /* ---- v1.2 필드 효과 동기화: 와이드 플리퍼 길이 · 슬로우 필드 시간 배율 ------ */
  function syncFieldEffects(run) {
    if (!run || !run.world) return;
    var P2 = root.PinballPhysics;
    var st = run.effects, t = run.time, buf = st.buf;
    var wide = !!(st.ownedSet.N03 && buf && t < buf.wideFlipUntil);
    P2.setFlipperLength(run.world, (run.world.flipLenBase || P2.FLIP_LEN) + (wide ? TUNE.wideFlipBonus : 0));
    var slow = !!(st.ownedSet.N06 && buf && t < buf.slowUntil);
    P2.setBallTimeScale(run.world, slow ? TUNE.slowFieldFactor : 1);
    // v1.3 S14 세이프티 범퍼 한시 유지: 30초 지속 뒤 자동 소멸 → 다시 5회 달성하면 재생성
    if (buf && buf.safetyBumperSpawned && run.world.table.safety && t >= (buf.safetyUntil || 0)) {
      var ex = run.world.table.safety;
      if (P2.removeSafetyBumper) P2.removeSafetyBumper(run.world);
      buf.safetyBumperSpawned = false;
      buf.safetyUntil = 0;
      run.flashes.push({ kind: 'safetyExpire', x: ex.x, y: ex.y, t: t });
    }
  }

  /* ---- v1.2 세이프티 범퍼 생성 (중복·중첩 방지) -------------------------- */
  function spawnSafetyBumper(run) {
    if (!run || !run.world) return null;
    if (run.world.table.safety) return null;     // 이미 있으면 다시 만들지 않는다 (중복·중첩 방지)
    var sp = run.world.table.safetyDefault || TUNE.safetyPos;
    var s = P.addSafetyBumper(run.world, sp.x, sp.y, sp.r);
    var buf = run.effects.buf;
    buf.safetyBumperSpawned = true;
    buf.safetyUntil = run.time + TUNE.safetyDuration;
    run.flashes.push({ kind: 'safetySpawn', x: s.x, y: s.y, t: run.time });
    return s;
  }

  root.PinballCollision = {
    BASE_SCORES: BASE_SCORES,
    FACILITY_GROWTH: FACILITY_GROWTH,
    FACILITY_LV_MULT: FACILITY_LV_MULT,
    FACILITY_KINDS: FACILITY_KINDS,
    FACILITY_META: FACILITY_META,
    blankFacilityGrowth: blankFacilityGrowth,
    facilityLvFor: facilityLvFor,
    nextThreshold: nextThreshold,
    facilityLv: facilityLv,
    facilityMult: facilityMult,
    growFacility: growFacility,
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
    syncFieldEffects: syncFieldEffects,
    spawnSafetyBumper: spawnSafetyBumper,
    freeSpot: freeSpot,
    award: award,
    damageBoss: damageBoss,
    initBossGimmick: initBossGimmick,
    bossGimmickOnRealHit: bossGimmickOnRealHit,
    moveBossWeakpoint: moveBossWeakpoint,
    bossExposed: bossExposed,
    convertBossEffectScore: convertBossEffectScore,
    bossVirtualAllowed: bossVirtualAllowed,
    bossTargetOf: bossTargetOf,
    // v1.1 점수 출처·콤보·배너
    addScore: addScore,
    addSynergy: addSynergy,
    registerComboHit: registerComboHit,
    resetComboForBall: resetComboForBall,
    getDisplayCombo: getDisplayCombo,
    getComboForBall: getComboForBall,
    comboMilestone: comboMilestone,
    comboMilestoneBonus: comboMilestoneBonus,
    pushBanner: pushBanner,
    FLIPPER_FX_MIN_POWER: FLIPPER_FX_MIN_POWER,
    isFlipperFxHit: isFlipperFxHit
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
