/* ============================================================================
 * synergy.js — 효과 시너지 6종
 * ----------------------------------------------------------------------------
 *  각 시너지는 두 효과를 모두 보유했을 때만 성립한다.
 *  발동 지점(호출하는 쪽):
 *    N01+S13 : collision.hitBumper — S13 가상 범퍼 타격 점수 ×1.4
 *    S13+R20 : collision.resolvePendingBumperTriggers — R20 범위 확대(범퍼 2 + 타깃 2)
 *    N03+R19 : collision.hitTarget — 멀티볼 중 타깃 적중 +300
 *    S11+R19 : effects.fire('R19') — 멀티볼 중 R19 발동 +1,000
 *    S17+R21 : collision.hitTarget — 잭팟(타깃 3배) 중 현상금 적중 +1,000
 *    R19+L27 : collision.hitTarget — L27 가상 타깃 적중마다 +200
 * ========================================================================== */
(function (root) {
  'use strict';

  var LIST = [
    {
      id: 'N01+S13', a: 'N01', b: 'S13',
      name: '충격파 과충전',
      desc: '충격파 코일 가상 충돌에도 범퍼 점수 +40% 적용'
    },
    {
      id: 'S13+R20', a: 'S13', b: 'R20',
      name: '연쇄 확산',
      desc: '연쇄 폭발 가상 충돌 범위 확대 (다른 범퍼 2 + 가까운 타깃 2)'
    },
    {
      id: 'N03+R19', a: 'N03', b: 'R19',
      name: '좌우 리듬 멀티볼',
      desc: '멀티볼 중 타깃 적중 시 +300'
    },
    {
      id: 'S11+R19', a: 'S11', b: 'R19',
      name: '분열 연쇄',
      desc: '멀티볼 상태에서 트리플 멀티볼 발동 시 +1,000'
    },
    {
      id: 'S17+R21', a: 'S17', b: 'R21',
      name: '현상금 잭팟',
      desc: '잭팟 릴레이(타깃 3배) 중 현상금 타깃 적중 시 +1,000'
    },
    {
      id: 'R19+L27', a: 'R19', b: 'L27',
      name: '프리즘 오버드라이브',
      desc: '프리즘 멀티볼의 타깃 추가 적중마다 +200'
    }
  ];

  var BY_ID = {};
  for (var i = 0; i < LIST.length; i++) BY_ID[LIST[i].id] = LIST[i];

  function has(run, id) {
    var def = BY_ID[id];
    if (!def) return false;
    var own = run.effects.ownedSet;
    return !!(own[def.a] && own[def.b]);
  }

  function activeIds(run) {
    var out = [];
    for (var k = 0; k < LIST.length; k++) if (has(run, LIST[k].id)) out.push(LIST[k].id);
    return out;
  }

  /* 시너지 발동 1회 기록. bonus > 0 이면 점수 지급 — v1.1: 현재 충돌 거래(tx)의 synergy 점수로 합산
   * (팝업은 충돌당 1개 원칙에 따라 거래가 끝날 때 합산 총점으로 한 번에 표시된다). */
  function proc(run, id, bonus, x, y, text) {
    var def = BY_ID[id];
    if (!def) return 0;
    run.synergyTotals[id] = (run.synergyTotals[id] || 0) + 1;
    run.gameStats.synergyProcs[id] = (run.gameStats.synergyProcs[id] || 0) + 1;
    if (bonus > 0) {
      if (root.PinballCollision && root.PinballCollision.addSynergy) root.PinballCollision.addSynergy(run, bonus);
      else run.score += bonus;
    }
    var banner = { kind: 'synergy', id: id, name: def.name, kicker: 'SYNERGY', text: def.name, t: run.time };
    if (root.PinballCollision && root.PinballCollision.pushBanner) root.PinballCollision.pushBanner(run, banner, 0.6);
    else run.banners.push(banner);
    run.flashes.push({ kind: 'synergy', id: id, t: run.time });
    return bonus;
  }

  root.PinballSynergy = {
    LIST: LIST,
    byId: BY_ID,
    has: has,
    activeIds: activeIds,
    proc: proc
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
