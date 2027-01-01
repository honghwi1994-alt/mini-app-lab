/* ============================================================================
 * v2data.js — STARFALL GARDEN v2.0 밸런스·경로·상점·이벤트·보스 데이터 테이블
 * ----------------------------------------------------------------------------
 *  · 여기 값만 고치면 경로 생성 확률 / 상점 가격 / 이벤트 보상 / 보스 HP /
 *    등급별 재발동 대기시간 / Phase 목표점수가 전부 바뀐다 (순수 데이터 · DOM 비의존).
 *  · 경로: Phase 당 6구간 = 1~5구간 2갈래 선택(일반/정예/상점/이벤트), 6구간 보스 고정.
 *    상점·이벤트는 Phase 마다 최소 1회씩 보장.
 *  · 보스: Phase 별 HP = PHASES[n].bossHp (60 / 100 / 140) · 약점 직접 −10 / 가상 −2 / 프리즘 −2.
 *    Phase 2·3 보스 기믹 = GIMMICKS (P2 쉴드 · P3 쉴드 + 약점 좌/중/우 이동).
 *  · 등급별 재발동 대기: Normal 6s · Special 8s · Rare 10s · Legend 12s.
 * ========================================================================== */
(function (root) {
  'use strict';

  var D = {
    VERSION: '0.9.2',
    GRADE_COOLDOWN: { NORMAL: 6, SPECIAL: 8, RARE: 10, LEGEND: 12 },
    GRADES: { NORMAL: '노멀', SPECIAL: '스페셜', RARE: '레어', LEGEND: '레전드' },

    SEGMENTS_PER_PHASE: 6,        // 1~5 선택 + 6 보스
    CHOICE_ROWS: 5,
    BASE_BALLS: 3,                // 노드 시작 기본 공
    BALLS_MIN: 2,                 // 이벤트 리스크로 내려갈 수 있는 최소 공
    BALLS_MAX: 6,

    /* Phase 1~3 — 스테이지 배경(stage1~3) · 목표 점수 · 보스 HP */
    PHASES: [
      // v0.9.2 Phase 2·3 목표 점수 상향(스노우볼 방지) · 보스 HP 는 적정선 유지 (P1: 일반 5,000 · 정예 9,000 · 보스 HP 60)
      //   P2 일반 7,500→12,000 · 정예 17,000→24,000 · 보스 HP 100 (쉴드 임계 50)
      //   P3 일반 13,000→25,000 · 정예 20,000→40,000 · 보스 HP 140 (쉴드 임계 70 + 약점 이동)
      { no: 1, name: '잠든 정원', sub: 'PHASE 1', stage: 1, goalNormal: 5000, goalElite: 9000, bossHp: 60 },
      { no: 2, name: '깨어나는 정원', sub: 'PHASE 2', stage: 2, goalNormal: 12000, goalElite: 24000, bossHp: 100 },
      { no: 3, name: '별빛 정원', sub: 'PHASE 3', stage: 3, goalNormal: 25000, goalElite: 40000, bossHp: 140 }
    ],

    /* ── 경로 생성 확률 (가중치 합 100) ─────────────────────────────── */
    ROUTE: {
      weights: { normal: 44, elite: 20, shop: 16, event: 20 },
      guarantee: { shop: 1, event: 1, elite: 1 },   // Phase 마다 최소 등장 횟수
      row0Combat: true,                              // 첫 구간 한 칸은 반드시 전투(일반/정예)
      maxShopPerPhase: 2,                            // 같은 Phase 상점 최대
      maxEventPerPhase: 2
    },

    NODE_META: {
      normal: { type: 'normal', name: '일반 게임', short: '일반', icon: '⚔', color: '#8FA3B6', desc: '목표 점수를 달성하면 조합 카드를 고른다' },
      elite: { type: 'elite', name: '정예 게임', short: '정예', icon: '♛', color: '#F3C052', desc: '목표가 높은 대신 레어 이상 카드 확정' },
      shop: { type: 'shop', name: '상점', short: '상점', icon: '◈', color: '#3FE0C5', desc: '별씨앗으로 카드·공·시설 강화를 산다' },
      event: { type: 'event', name: '이벤트', short: '이벤트', icon: '✦', color: '#B57CFF', desc: '선택에 따라 보상과 위험이 갈린다' },
      boss: { type: 'boss', name: '보스전', short: '보스', icon: '✧', color: '#E05252', desc: '보스의 약점을 맞혀 HP를 0으로 만든다' }
    },

    /* ── 재화(별씨앗) 수급 ────────────────────────────────────────────── */
    CURRENCY: {
      normalClear: 2,
      eliteClear: 4,
      bossClear: 4,
      n08Bonus: 1,          // N08 별씨앗 수집 완료 시 (기존 규칙 유지)
      max: 999
    },

    /* ── 상점 품목·가격 ────────────────────────────────────────────────── */
    SHOP: {
      slots: 4,
      cardSlots: 2,                      // 슬롯 0·1 = 조합 카드
      cardMode: 'normal',                // 상점 카드 등급 확률 (rewards.js normal 분포)
      cardPrice: { NORMAL: 5, SPECIAL: 7, RARE: 10, LEGEND: 14 },
      ballPrice: 6,                      // 볼 +1 회복 (다음 전투부터 최대 공 +1)
      facilityPrice: 8,                  // 시설 랜덤 강화 +1Lv
      rerollBase: 3,                     // 카드 2장 새로고침 (1회차)
      rerollStep: 2,                     // 회차마다 +2
      rerollMax: 2
    },

    /* ── 이벤트 6종 (선택지 2~3개 · 리스크-리턴) ──────────────────────── */
    EVENTS: [
      {
        id: 'fountain', name: '별꽃의 샘', en: 'CELESTIAL FOUNTAIN', icon: '✧',
        desc: '별빛이 솟는 오래된 샘. 물속에서 작은 꽃들이 천천히 피고 진다.',
        choices: [
          { label: '샘물을 마신다', tip: '시설 하나 Lv+1', actions: [{ type: 'facility', kind: 'random' }], result: '정원의 기운이 시설 하나를 깨웠다 — {facility} Lv.{lv}!' },
          { label: '별씨앗을 건진다', tip: '재화 +2', actions: [{ type: 'currency', amount: 2 }], result: '반짝이는 별씨앗 2개를 건졌다.' },
          { label: '조용히 지나친다', tip: '아무 일도 없다', actions: [], result: '샘은 잔잔히 빛났다. 아무 일도 일어나지 않았다.' }
        ]
      },
      {
        id: 'gardener', name: '잊힌 정원사', en: 'FORGOTTEN GARDENER', icon: '❀',
        desc: '낡은 가위를 든 유령 정원사가 천천히 고개를 돌린다.',
        choices: [
          { label: '씨앗 주머니를 받는다', tip: '재화 +3 · 다음 전투 볼 −1', actions: [{ type: 'currency', amount: 3 }, { type: 'ball', delta: -1 }], result: '주머니에서 별씨앗 3개가 쏟아졌다. 대신 무언가가 어깨를 짓눌렀다. (다음 전투 볼 −1)' },
          { label: '가위질을 부탁한다', tip: '희귀 카드 1장', actions: [{ type: 'card', mode: 'rare' }], result: '정원사가 가위를 들고 조합 카드 3장 중 1장을 고르게 한다.' },
          { label: '고개를 숙이고 지나간다', tip: '아무 일도 없다', actions: [], result: '정원사는 다시 화단으로 시선을 돌렸다.' }
        ]
      },
      {
        id: 'moontrade', name: '달빛 거래', en: 'MOONLIGHT TRADE', icon: '☾',
        desc: '은빛 상인이 반짝이는 주사위를 내민다. "운을 사시겠습니까?"',
        choices: [
          { label: '주사위를 굴린다', tip: '절반 확률로 재화 +4 / −2', actions: [{ type: 'gamble', chance: 0.5, win: [{ type: 'currency', amount: 4 }], lose: [{ type: 'currency', amount: -2 }] }], result: '{gamble}', gambleText: { win: '주사위가 눈부시게 빛났다! 별씨앗 4개를 얻었다.', lose: '주사위가 어둡게 꺼졌다… 별씨앗 2개를 잃었다.' } },
          { label: '값을 치르고 카드를 산다', tip: '재화 −3 → 조합 카드 1장', needCurrency: 3, actions: [{ type: 'currency', amount: -3 }, { type: 'card', mode: 'normal' }], result: '은빛 상인이 카드 한 장을 내밀었다.' },
          { label: '거절한다', tip: '아무 일도 없다', actions: [], result: '상인은 어깨를 으쓱하고 사라졌다.' }
        ]
      },
      {
        id: 'goldbranch', name: '금빛 가지', en: 'GOLDEN BRANCH', icon: '❋',
        desc: '황금 잎이 달린 가지가 손에 닿을 듯 낮게 드리웠다.',
        choices: [
          { label: '잎을 딴다', tip: '재화 +2 · 다음 전투 볼 −1', actions: [{ type: 'currency', amount: 2 }, { type: 'ball', delta: -1 }], result: '금빛 잎이 손에서 별씨앗 2개로 바스러졌다. (다음 전투 볼 −1)' },
          { label: '가지를 흔든다', tip: '절반 확률로 조합 카드 1장', actions: [{ type: 'gamble', chance: 0.5, win: [{ type: 'card', mode: 'normal' }], lose: [] }], result: '{gamble}', gambleText: { win: '가지가 흔들리며 카드 한 장을 떨어뜨렸다!', lose: '잎 몇 장만 흩날리고 끝이었다.' } },
          { label: '지나간다', tip: '아무 일도 없다', actions: [], result: '가지가 바람에 살랑였다.' }
        ]
      },
      {
        id: 'seed', name: '고대의 씨앗', en: 'ANCIENT SEED', icon: '✿',
        desc: '땅속에서 잠든 거대한 씨앗이 느리게 맥박친다.',
        choices: [
          { label: '씨앗을 심는다', tip: '재화 −2 → 시설 하나 Lv+1', needCurrency: 2, actions: [{ type: 'currency', amount: -2 }, { type: 'facility', kind: 'random' }], result: '씨앗이 뿌리를 내렸다 — {facility} Lv.{lv}!' },
          { label: '씨앗의 기운을 삼킨다', tip: '다음 전투 볼 +1', actions: [{ type: 'ball', delta: 1 }], result: '몸 안에 별빛이 채워진다. (다음 전투 볼 +1)' },
          { label: '깨우지 않고 지나간다', tip: '아무 일도 없다', actions: [], result: '씨앗은 다시 깊이 잠들었다.' }
        ]
      },
      {
        id: 'meteor', name: '유성우의 밤', en: 'METEOR SHOWER', icon: '✵',
        desc: '별들이 정원 위로 쏟아진다. 소원을 빌 시간은 한순간뿐이다.',
        choices: [
          { label: '소원을 빈다', tip: '재화 +1', actions: [{ type: 'currency', amount: 1 }], result: '별 하나가 손끝에 내려앉아 별씨앗 1개가 되었다.' },
          { label: '떨어진 별조각을 줍는다', tip: '절반 확률로 재화 +3 / −1', actions: [{ type: 'gamble', chance: 0.5, win: [{ type: 'currency', amount: 3 }], lose: [{ type: 'currency', amount: -1 }] }], result: '{gamble}', gambleText: { win: '별조각을 꽉 잡았다! 별씨앗 3개를 얻었다.', lose: '별조각이 손끝에서 재가 되었다… 별씨앗 1개를 잃었다.' } },
          { label: '가만히 올려다본다', tip: '아무 일도 없다', actions: [], result: '별들이 조용히 사라졌다.' }
        ]
      }
    ],

    /* ── 보스 ────────────────────────────────────────────────────────── */
    BOSS: {
      baseHp: 60, hpPerPhase: 40,        // (구 공식 — 이제 PHASES[].bossHp 가 우선: 60 / 100 / 140)
      directDamage: 10,                   // 약점 실제 타격
      virtualDamage: 2,                   // 가상 타격 (L26·L27 프리즘 연동)
      prismDamage: 2,                     // L27 프리즘 추가 HP −2
      weakR: 20,                          // boss-battle.png 약점 마커 반지름(world)
      phaseNames: ['별빛 심장', '달빛 심장', '영원의 심장'],
      /* v0.9.2 보스 기믹 — Phase 1 기본(기믹 없음) · Phase 2 쉴드 · Phase 3 쉴드 + 약점 이동
       *  · shield: 보스 HP가 50% 이하가 되면 1회 보호막 전개 (직접 피격 차단)
       *            타깃 1→2→3 순차 1세트 또는 범퍼 A·B·C 각 1회(실제 타격)로 파괴
       *  · exposedSec / exposedMult: 파괴 직후 약점 노출 — 직접 타격 ×1.5 (5초)
       *  · moveEvery: 직접 약점 타격 n회마다 약점 위치가 좌/중/우로 이동 */
      GIMMICKS: {
        1: null,
        2: { shield: true, shieldPct: 0.5, exposedSec: 5, exposedMult: 1.5, moveEvery: 0 },
        3: { shield: true, shieldPct: 0.5, exposedSec: 5, exposedMult: 1.5, moveEvery: 3 }
      },
      WEAK_MOVE_CYCLE: [0, -1, 1],      // 중앙 → 좌 → 우 → 중앙 …
      WEAK_MOVE_OFFSET: 34              // world (±34 = 보스 연꽃 몸통 안쪽)
    }
  };

  /* ── 경로 생성 (순수 함수 · rng() 0..1) ───────────────────────────── */
  function weightedType(rng) {
    var w = D.ROUTE.weights;
    var keys = ['normal', 'elite', 'shop', 'event'];
    var tot = 0, i;
    for (i = 0; i < keys.length; i++) tot += w[keys[i]];
    var r = rng() * tot, acc = 0;
    for (i = 0; i < keys.length; i++) { acc += w[keys[i]]; if (r < acc) return keys[i]; }
    return 'normal';
  }

  function countType(rows, type) {
    var n = 0;
    for (var i = 0; i < rows.length; i++) for (var j = 0; j < rows[i].length; j++) if (rows[i][j].type === type) n++;
    return n;
  }

  /* 노드마다 고유 id 부여 · 5행 × 2열 · 6구간 보스 고정
   *  · 한 줄에 같은 종류 2개 금지 · 상점/이벤트 상한 준수 · 상점·이벤트·정예 최소 1회 보장 · 1구간 전투 1개 */
  function generateRoute(rng, phaseNo) {
    var R = D.ROUTE, rows = [], i, j;
    var counts = { normal: 0, elite: 0, shop: 0, event: 0 };
    var keys = ['normal', 'elite', 'shop', 'event'];
    function allowed(t, sib) {
      if (t === sib) return false;
      if (t === 'shop' && counts.shop >= R.maxShopPerPhase) return false;
      if (t === 'event' && counts.event >= R.maxEventPerPhase) return false;
      return true;
    }
    function pick(sib) {
      var w = R.weights, total = 0, k, t;
      for (k = 0; k < 4; k++) { t = keys[k]; if (allowed(t, sib)) total += w[t]; }
      var r = rng() * total, acc = 0;
      for (k = 0; k < 4; k++) {
        t = keys[k]; if (!allowed(t, sib)) continue;
        acc += w[t];
        if (r < acc) { counts[t]++; return t; }
      }
      counts.normal++; return 'normal';
    }
    for (i = 0; i < D.CHOICE_ROWS; i++) {
      var a = pick(null), b = pick(a);
      rows.push([{ type: a }, { type: b }]);
    }
    /* 1구간은 전투 최소 1개 */
    if (R.row0Combat && rows[0][0].type !== 'normal' && rows[0][0].type !== 'elite' &&
        rows[0][1].type !== 'normal' && rows[0][1].type !== 'elite') {
      counts[rows[0][0].type]--; counts.normal++; rows[0][0].type = 'normal';
    }
    /* 상점·이벤트·정예 최소 보장 — 남는 칸(1구간 제외)에서 보장 이상 타입을 빼앗지 않고 바꾼다 */
    function ensure(type) {
      if (counts[type] >= R.guarantee[type]) return;
      var cands = [];
      for (i = 1; i < D.CHOICE_ROWS; i++) for (j = 0; j < 2; j++) {
        var c = rows[i][j], sib = rows[i][1 - j].type;
        if (c.type === type || sib === type) continue;
        var cur = c.type;
        if (cur !== 'normal' && counts[cur] <= R.guarantee[cur]) continue;
        cands.push([i, j]);
      }
      if (!cands.length) return;
      var k2 = Math.floor(rng() * cands.length) % cands.length;
      var cell = rows[cands[k2][0]][cands[k2][1]];
      counts[cell.type]--; counts[type]++; cell.type = type;
    }
    ensure('shop'); ensure('event'); ensure('elite');
    for (i = 0; i < D.CHOICE_ROWS; i++) for (j = 0; j < 2; j++) {
      rows[i][j].row = i + 1;
      rows[i][j].col = j;
      rows[i][j].id = 'n' + (i + 1) + '-' + j;
    }
    return { phase: phaseNo || 1, rows: rows, boss: { type: 'boss', id: 'boss', row: 6 } };
  }

  function phaseInfo(no) {
    for (var i = 0; i < D.PHASES.length; i++) if (D.PHASES[i].no === no) return D.PHASES[i];
    return D.PHASES[D.PHASES.length - 1];
  }
  function bossHpFor(phaseNo) {
    var pi = phaseInfo(phaseNo || 1);
    if (pi && pi.bossHp != null) return pi.bossHp;
    return D.BOSS.baseHp + D.BOSS.hpPerPhase * ((phaseNo || 1) - 1);
  }
  function bossGimmickFor(phaseNo) { return (D.BOSS.GIMMICKS && D.BOSS.GIMMICKS[phaseNo || 1]) || null; }
  function maxPhases() { return D.PHASES.length; }
  function eventById(id) {
    for (var i = 0; i < D.EVENTS.length; i++) if (D.EVENTS[i].id === id) return D.EVENTS[i];
    return D.EVENTS[0];
  }
  function pickEvent(rng, seen) {
    seen = seen || {};
    var pool = [];
    for (var i = 0; i < D.EVENTS.length; i++) if (!seen[D.EVENTS[i].id]) pool.push(D.EVENTS[i]);
    if (!pool.length) { pool = D.EVENTS.slice(); seen = {}; }
    var ev = pool[Math.floor(rng() * pool.length) % pool.length];
    seen[ev.id] = true;
    return ev;
  }

  D.weightedType = weightedType;
  D.countType = countType;
  D.generateRoute = generateRoute;
  D.phaseInfo = phaseInfo;
  D.bossHpFor = bossHpFor;
  D.bossGimmickFor = bossGimmickFor;
  D.maxPhases = maxPhases;
  D.eventById = eventById;
  D.pickEvent = pickEvent;

  root.PinballV2Data = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
