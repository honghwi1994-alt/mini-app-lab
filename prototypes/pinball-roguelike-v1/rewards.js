/* ============================================================================
 * rewards.js — 효과 보상 3택1 / 시설 강화 2택1 / 확률 분포
 * ----------------------------------------------------------------------------
 *  일반 보상(게임1 클리어): NORMAL 55 / SPECIAL 30 / RARE 13 / LEGEND 2 (칸마다)
 *  정예 보상(게임2 클리어): RARE 80 / LEGEND 20 (칸마다 · 레어 이상 보장)
 *  · 중복 제시 없음, 이미 보유한 효과 제외.
 *  · 한 등급 풀이 비면 확률 순으로 다음 등급 풀에서 채운다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var E = root.PinballEffects;

  var GRADE_WEIGHTS = {
    normal: [['NORMAL', 55], ['SPECIAL', 30], ['RARE', 13], ['LEGEND', 2]],
    elite: [['RARE', 80], ['LEGEND', 20]]
  };

  var FACILITIES = [
    {
      id: 'bumper', name: '시설 A · 강화 범퍼',
      short: '강화 범퍼',
      desc: '모든 범퍼 점수 +30%. 범퍼에 금빛 강화 테두리가 생긴다.'
    },
    {
      id: 'target', name: '시설 B · 타깃 부스터',
      short: '타깃 부스터',
      desc: '모든 타깃 기본 점수 +30%. 타깃에 부스터 테두리가 생기고 점수에 반영된다.'
    }
  ];

  /* 시드 고정 가능한 RNG (mulberry32) */
  function makeRng(seed) {
    var a = (seed == null ? 123456789 : seed) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickGrade(mode, rng) {
    var weights = GRADE_WEIGHTS[mode] || GRADE_WEIGHTS.normal;
    var r = rng() * 100, acc = 0;
    for (var i = 0; i < weights.length; i++) {
      acc += weights[i][1];
      if (r < acc) return weights[i][0];
    }
    return weights[weights.length - 1][0];
  }

  function poolByGrade(ownedSet, excludeSet, grade) {
    var out = [], list = E.EFFECTS;
    for (var i = 0; i < list.length; i++) {
      var id = list[i].id;
      if (list[i].grade !== grade) continue;
      if (ownedSet && ownedSet[id]) continue;
      if (excludeSet && excludeSet[id]) continue;
      out.push(id);
    }
    return out;
  }

  /* 효과 카드 3장 (중복 없음 · 보유 제외) */
  function rollEffectCards(ownedSet, mode, rng) {
    var weights = GRADE_WEIGHTS[mode] || GRADE_WEIGHTS.normal;
    var order = [];
    for (var w = 0; w < weights.length; w++) order.push(weights[w][0]);
    order.sort(function (a, b) {
      var wa = 0, wb = 0;
      for (var k = 0; k < weights.length; k++) {
        if (weights[k][0] === a) wa = weights[k][1];
        if (weights[k][0] === b) wb = weights[k][1];
      }
      return wb - wa;                                   // 확률 높은 등급부터 fallback
    });

    var chosen = [], exclude = {};
    for (var slot = 0; slot < 3; slot++) {
      var grade = pickGrade(mode, rng);
      var pool = poolByGrade(ownedSet, exclude, grade);
      if (!pool.length) {
        for (var o = 0; o < order.length && !pool.length; o++) {
          pool = poolByGrade(ownedSet, exclude, order[o]);
        }
      }
      if (!pool.length) break;                          // 남은 카드 없음
      var pick = pool[Math.floor(rng() * pool.length) % pool.length];
      chosen.push(pick);
      exclude[pick] = true;
    }
    return chosen;
  }

  function facilityChoices() {
    return ['bumper', 'target'];
  }

  function facilityDef(id) {
    for (var i = 0; i < FACILITIES.length; i++) if (FACILITIES[i].id === id) return FACILITIES[i];
    return null;
  }

  root.PinballRewards = {
    GRADE_WEIGHTS: GRADE_WEIGHTS,
    FACILITIES: FACILITIES,
    makeRng: makeRng,
    pickGrade: pickGrade,
    rollEffectCards: rollEffectCards,
    facilityChoices: facilityChoices,
    facilityDef: facilityDef
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
