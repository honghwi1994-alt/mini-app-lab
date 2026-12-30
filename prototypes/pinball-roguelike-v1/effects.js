/* ============================================================================
 * effects.js — 효과 12종 (도전 조건 ≠ 효과, 조건 달성 시 자동 발동)
 * ----------------------------------------------------------------------------
 *  NORMAL  N01 범퍼 리듬 / N03 좌우 리듬 / N05 콤보 체인지 / N08 타깃 수집가
 *  SPECIAL S11 분열 캡슐 / S13 충격파 코일 / S17 현상금 타깃
 *  RARE    R19 트리플 멀티볼 / R20 연쇄 폭발 / R21 잭팟 릴레이
 *  LEGEND  L26 카오스 리액터 / L27 프리즘 멀티볼
 *
 *  · 도전 카운터는 실제 물리 충돌(onRealHit)로만 올라간다.
 *  · 재발동 대기시간: 노멀 6 / 스페셜 8 / 레어 10 / 레전드 12초 (등급 기준).
 *  · 타이머는 게임 시간(run.time, 고정 1/60s 스텝) 기준.
 * ========================================================================== */
(function (root) {
  'use strict';

  var GRADES = { NORMAL: '노멀', SPECIAL: '스페셜', RARE: '레어', LEGEND: '레전드' };
  var GRADE_COOLDOWN = { NORMAL: 6, SPECIAL: 8, RARE: 10, LEGEND: 12 };

  var EFFECTS = [
    {
      id: 'N01', name: '범퍼 리듬', grade: 'NORMAL', tag: '범퍼 · 점수',
      challenge: '5초 안에 범퍼 3회 타격',
      effect: '다음 범퍼 3회 충돌 점수 +40%'
    },
    {
      id: 'N03', name: '좌우 리듬', grade: 'NORMAL', tag: '플리퍼 · 점수',
      challenge: '좌 → 우 플리퍼 실제 타격 후 5초 안에 타깃 명중',
      effect: '타깃 적중 시 +500'
    },
    {
      id: 'N05', name: '콤보 체인지', grade: 'NORMAL', tag: '콤보 · 점수',
      challenge: '5초 안에 점수 오브젝트 4회 충돌',
      effect: '즉시 +500'
    },
    {
      id: 'N08', name: '타깃 수집가', grade: 'NORMAL', tag: '타깃 · 재화',
      challenge: '한 게임 안에 서로 다른 타깃 3개 명중',
      effect: '게임 종료 시 보너스 재화 +1'
    },
    {
      id: 'S11', name: '분열 캡슐', grade: 'SPECIAL', tag: '멀티볼 · 플리퍼',
      challenge: '좌 → 우 → 좌 플리퍼 실제 타격 (7초)',
      effect: '6초간 공 2개 멀티볼'
    },
    {
      id: 'S13', name: '충격파 코일', grade: 'SPECIAL', tag: '범퍼 · 연쇄',
      challenge: '6초 안에 서로 다른 범퍼 3개 명중',
      effect: '다음 범퍼 충돌 시 인접 범퍼 2개 가상 충돌'
    },
    {
      id: 'S17', name: '현상금 타깃', grade: 'SPECIAL', tag: '타깃 · 점수',
      challenge: '7초 안에 같은 타깃 2회 명중',
      effect: '그 타깃에 현상금 — 다음 적중 시 +1,200'
    },
    {
      id: 'R19', name: '트리플 멀티볼', grade: 'RARE', tag: '멀티볼 · 플리퍼 · 점수',
      challenge: '좌 → 우 → 좌 플리퍼 타격(7초) 후 7초 안에 타깃 명중',
      effect: '8초간 공 3개 + 모든 충돌 점수 +30%'
    },
    {
      id: 'R20', name: '연쇄 폭발', grade: 'RARE', tag: '범퍼 · 연쇄',
      challenge: '4초 안에 서로 다른 범퍼 3개 명중',
      effect: '다음 범퍼 충돌 시 다른 범퍼 + 인접 타깃 가상 충돌'
    },
    {
      id: 'R21', name: '잭팟 릴레이', grade: 'RARE', tag: '타깃 · 점수',
      challenge: '8초 안에 타깃 1 → 2 → 3 순서 명중',
      effect: '즉시 +2,500, 6초간 타깃 점수 3배'
    },
    {
      id: 'L26', name: '카오스 리액터', grade: 'LEGEND', tag: '범퍼 · 연쇄 · 특수',
      challenge: '8초 안에 서로 다른 범퍼 2개 + 타깃 2개 명중',
      effect: '8초간 실제 충돌마다 가장 가까운 점수 오브젝트 가상 충돌 + 점수 1.5배'
    },
    {
      id: 'L27', name: '프리즘 멀티볼', grade: 'LEGEND', tag: '멀티볼 · 타깃 · 연쇄',
      challenge: '좌 → 우 → 좌 → 우 플리퍼 타격(8초) 후 8초 안에 타깃 명중',
      effect: '8초간 공 3개 + 충돌마다 가장 가까운 타깃 가상 충돌'
    }
  ];

  var DEF_BY_ID = {};
  for (var di = 0; di < EFFECTS.length; di++) {
    EFFECTS[di].gradeName = GRADES[EFFECTS[di].grade];
    EFFECTS[di].cooldown = GRADE_COOLDOWN[EFFECTS[di].grade];
    DEF_BY_ID[EFFECTS[di].id] = EFFECTS[di];
  }

  var SEQS = {
    N03: { pattern: ['L', 'R'], window: 5 },
    S11: { pattern: ['L', 'R', 'L'], window: 7 },
    R19: { pattern: ['L', 'R', 'L'], window: 7 },
    L27: { pattern: ['L', 'R', 'L', 'R'], window: 8 }
  };

  function defOf(id) { return DEF_BY_ID[id]; }
  function owns(st, id) { return !!st.ownedSet[id]; }
  function cooling(st, t, id) { return (st.cd[id] || 0) > t; }

  function initTracker(id) {
    switch (id) {
      case 'N01': return { times: [] };
      case 'N03': return { seq: 0, seqStart: 0 };
      case 'N05': return { times: [] };
      case 'N08': return {};
      case 'S11': return { seq: 0, seqStart: 0 };
      case 'S13': return { list: [] };
      case 'S17': return { lastId: null, lastT: 0 };
      case 'R19': return { seq: 0, seqStart: 0, awaitUntil: 0 };
      case 'R20': return { list: [] };
      case 'R21': return { next: 1, start: 0 };
      case 'L26': return { list: [] };
      case 'L27': return { seq: 0, seqStart: 0, awaitUntil: 0 };
    }
    return {};
  }

  function initTrackers() {
    var tr = {};
    for (var i = 0; i < EFFECTS.length; i++) tr[EFFECTS[i].id] = initTracker(EFFECTS[i].id);
    return tr;
  }

  function createBuf() {
    return {
      n01HitsLeft: 0,
      globalMultUntil: 0,     // R19: 모든 충돌 +30%
      targetMultUntil: 0,     // R21: 타깃 3배
      chaosUntil: 0,          // L26
      prismUntil: 0,          // L27
      n03Until: 0,            // N03 대기 창
      n03Ready: false,
      s13Pending: false,
      r20Pending: false,
      bountyTargetId: null,   // S17
      multiBall: { target: 0, until: 0 }
    };
  }

  function createState() {
    return {
      owned: [],
      ownedSet: {},
      cd: {},
      buf: createBuf(),
      tr: initTrackers(),
      game: { distinctTargets: {}, n08Earned: false }
    };
  }

  function addEffect(st, id) {
    if (!DEF_BY_ID[id] || st.ownedSet[id]) return false;
    st.owned.push(id);
    st.ownedSet[id] = true;
    return true;
  }

  /* 게임(스테이지) 시작 시: 버프·대기·도전 진행 초기화 (보유 효과는 유지) */
  function resetForGame(run) {
    var st = run.effects;
    st.cd = {};
    st.buf = createBuf();
    st.tr = initTrackers();
    st.game = { distinctTargets: {}, n08Earned: false };
  }

  function consumeBumperBuff(run) {
    var buf = run.effects.buf;
    if (buf.n01HitsLeft > 0) buf.n01HitsLeft--;
  }

  function getModifiers(run) {
    var st = run.effects, buf = st.buf, t = run.time, own = st.ownedSet;
    var chaosActive = !!own.L26 && t < buf.chaosUntil;
    var prismActive = !!own.L27 && t < buf.prismUntil;
    var globalMult = (!!own.R19 && t < buf.globalMultUntil) ? root.PinballCollision.TUNE.r19GlobalMult : 1;
    var targetMult = (!!own.R21 && t < buf.targetMultUntil) ? root.PinballCollision.TUNE.r21TargetMult : 1;
    var mb = buf.multiBall;
    return {
      n01Active: buf.n01HitsLeft > 0,
      n01HitsLeft: buf.n01HitsLeft,
      globalMult: globalMult,
      targetMult: targetMult,
      chaosMult: chaosActive ? root.PinballCollision.TUNE.l26Mult : 1,
      chaosActive: chaosActive,
      prismActive: prismActive,
      targetJackpotActive: targetMult > 1,
      multiballActive: mb.target >= 2 && t < mb.until
    };
  }

  /* ---- 도전 조건 트래커 --------------------------------------------------- */
  function advanceSeq(st, id, side, t) {
    var spec = SEQS[id];
    var tr = st.tr[id];
    if (tr.seq > 0 && t - tr.seqStart > spec.window) tr.seq = 0;
    if (tr.seq === 0) {
      if (side === spec.pattern[0]) { tr.seq = 1; tr.seqStart = t; }
      return false;
    }
    if (side === spec.pattern[tr.seq]) {
      tr.seq++;
      if (tr.seq >= spec.pattern.length) { tr.seq = 0; return true; }
    } else if (side === spec.pattern[0]) {
      tr.seq = 1; tr.seqStart = t;
    } else {
      tr.seq = 0;
    }
    return false;
  }

  function pushWindow(tr, t, windowSec) {
    tr.times.push(t);
    var cut = t - windowSec, out = [];
    for (var i = 0; i < tr.times.length; i++) if (tr.times[i] >= cut) out.push(tr.times[i]);
    tr.times = out;
    return out.length;
  }

  function trackDistinct(tr, key, t, windowSec) {
    tr.list.push({ key: key, t: t });
    var cut = t - windowSec, out = [], seen = {}, count = 0;
    for (var i = 0; i < tr.list.length; i++) {
      var e = tr.list[i];
      if (e.t >= cut) {
        out.push(e);
        if (!seen[e.key]) { seen[e.key] = true; count++; }
      }
    }
    tr.list = out;
    return count;
  }

  function countKeys(o) {
    var n = 0;
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) n++;
    return n;
  }

  /* ---- 효과 발동 ---------------------------------------------------------- */
  function fire(run, id, arg) {
    var st = run.effects, t = run.time, buf = st.buf;
    var def = DEF_BY_ID[id];
    var C = root.PinballCollision;
    var S = root.PinballSynergy;

    st.cd[id] = t + def.cooldown;
    st.tr[id] = initTracker(id);

    switch (id) {
      case 'N01':
        buf.n01HitsLeft = 3;
        break;
      case 'N05':
        C.award(run, C.TUNE.n05Bonus, 200, 250, '콤보 체인지 +' + C.TUNE.n05Bonus, '#fde047', false);
        break;
      case 'S17':
        buf.bountyTargetId = (arg && arg.targetId) || null;
        break;
      case 'R21':
        C.award(run, C.TUNE.r21Instant, 179, 220, '잭팟! +' + C.TUNE.r21Instant, '#fde68a', false);
        buf.targetMultUntil = t + 6;
        break;
      case 'R19':
        if (S.has(run, 'S11+R19') && C.isMultiballActive(run)) {
          S.proc(run, 'S11+R19', C.TUNE.synS11R19, 179, 240, '분열 연쇄 +' + C.TUNE.synS11R19);
        }
        C.activateMultiball(run, 3, 8);
        buf.globalMultUntil = Math.max(buf.globalMultUntil, t + 8);
        break;
      case 'S11':
        C.activateMultiball(run, 2, 6);
        break;
      case 'S13':
        buf.s13Pending = true;
        break;
      case 'R20':
        buf.r20Pending = true;
        break;
      case 'L26':
        buf.chaosUntil = Math.max(buf.chaosUntil, t + 8);
        break;
      case 'L27':
        C.activateMultiball(run, 3, 8);
        buf.prismUntil = Math.max(buf.prismUntil, t + 8);
        break;
      default:
        break;
    }

    run.effectTotals[id] = (run.effectTotals[id] || 0) + 1;
    run.gameStats.effectActivations[id] = (run.gameStats.effectActivations[id] || 0) + 1;
    run.gameStats.effectFires.push({ id: id, t: t });
    // v1.1 발동 배너: EFFECT ACTIVATED + 효과명 (점수 보너스 표식 ✦ 와는 다른 역할)
    var eb = { kind: 'effect', id: id, name: def.name, kicker: 'EFFECT ACTIVATED', text: def.name, t: t };
    if (C.pushBanner) C.pushBanner(run, eb, 0.3); else run.banners.push(eb);
    run.flashes.push({ kind: 'effect', id: id, t: t });
  }

  /* ---- 실제 물리 충돌만 도전 카운터를 올린다 ------------------------------ */
  function onRealHit(run, hit) {
    var st = run.effects, t = run.time;
    var C = root.PinballCollision;

    if (hit.type === 'flipper') {
      // v1.1: 플레이어가 실제로 플리퍼를 작동시킨 타격(f.up === true)만 순서 조건에 인정.
      //        물리 반발과 플래시는 정지 플리퍼에서도 그대로 일어나고, 카운터만 올리지 않는다.
      if (hit.active !== true) return;
      var side = hit.side;
      if (owns(st, 'N03') && !cooling(st, t, 'N03')) {
        if (advanceSeq(st, 'N03', side, t)) { st.buf.n03Ready = true; st.buf.n03Until = t + 5; }
      }
      if (owns(st, 'S11') && !cooling(st, t, 'S11')) {
        if (advanceSeq(st, 'S11', side, t)) fire(run, 'S11');
      }
      if (owns(st, 'R19') && !cooling(st, t, 'R19')) {
        if (advanceSeq(st, 'R19', side, t)) st.tr.R19.awaitUntil = t + 7;
      }
      if (owns(st, 'L27') && !cooling(st, t, 'L27')) {
        if (advanceSeq(st, 'L27', side, t)) st.tr.L27.awaitUntil = t + 8;
      }
      return;
    }

    // N05 콤보 체인지: 점수 오브젝트(범퍼·타깃·슬링) 4회 / 5초
    if ((hit.type === 'bumper' || hit.type === 'target' || hit.type === 'sling') &&
        owns(st, 'N05') && !cooling(st, t, 'N05')) {
      var c = pushWindow(st.tr.N05, t, 5);
      if (c >= 4) fire(run, 'N05');
    }

    if (hit.type === 'bumper') {
      var bid = hit.id;
      if (owns(st, 'N01') && !cooling(st, t, 'N01')) {
        if (pushWindow(st.tr.N01, t, 5) >= 3) fire(run, 'N01');
      }
      if (owns(st, 'S13') && !cooling(st, t, 'S13')) {
        if (trackDistinct(st.tr.S13, bid, t, 6) >= 3) fire(run, 'S13');
      }
      if (owns(st, 'R20') && !cooling(st, t, 'R20')) {
        if (trackDistinct(st.tr.R20, bid, t, 4) >= 3) fire(run, 'R20');
      }
      if (owns(st, 'L26') && !cooling(st, t, 'L26')) {
        st.tr.L26.list.push({ kind: 'b', key: bid, t: t });
        if (l26Check(st.tr.L26, t, 8)) fire(run, 'L26');
      }
      return;
    }

    if (hit.type === 'target') {
      var tid = hit.id, num = hit.num;

      // 대기 중인 "플리퍼 시퀀스 후 타깃" 효과
      if (owns(st, 'R19') && !cooling(st, t, 'R19') && st.tr.R19.awaitUntil && t <= st.tr.R19.awaitUntil) {
        fire(run, 'R19');
      }
      if (owns(st, 'L27') && !cooling(st, t, 'L27') && st.tr.L27.awaitUntil && t <= st.tr.L27.awaitUntil) {
        fire(run, 'L27');
      }

      if (owns(st, 'S17') && !cooling(st, t, 'S17')) {
        var s = st.tr.S17;
        if (s.lastId === tid && t - s.lastT <= 7) {
          fire(run, 'S17', { targetId: tid });
        } else {
          s.lastId = tid; s.lastT = t;
        }
      }

      if (owns(st, 'R21') && !cooling(st, t, 'R21')) {
        var r = st.tr.R21;
        if (num === 1) {
          r.next = 2; r.start = t;
        } else if (r.next > 1) {
          if (t - r.start <= 8 && num === r.next) {
            r.next++;
            if (r.next > 3) fire(run, 'R21');
          } else {
            r.next = 1;
          }
        }
      }

      if (owns(st, 'L26') && !cooling(st, t, 'L26')) {
        st.tr.L26.list.push({ kind: 't', key: tid, t: t });
        if (l26Check(st.tr.L26, t, 8)) fire(run, 'L26');
      }

      if (owns(st, 'N08') && !st.game.n08Earned) {
        st.game.distinctTargets[tid] = true;
        if (countKeys(st.game.distinctTargets) >= 3) {
          st.game.n08Earned = true;
          var nb = { kind: 'effect', id: 'N08', name: '타깃 수집가', kicker: 'EFFECT ACTIVATED', text: '타깃 수집가 — 게임 종료 시 재화 +1', t: t };
          if (C.pushBanner) C.pushBanner(run, nb, 0.3); else run.banners.push(nb);
          run.flashes.push({ kind: 'effect', id: 'N08', t: t });
        }
      }
      return;
    }
  }

  function l26Check(tr, t, windowSec) {
    var cut = t - windowSec, out = [], bseen = {}, tseen = {}, b = 0, tt = 0;
    for (var i = 0; i < tr.list.length; i++) {
      var e = tr.list[i];
      if (e.t < cut) continue;
      out.push(e);
      if (e.kind === 'b') { if (!bseen[e.key]) { bseen[e.key] = true; b++; } }
      else { if (!tseen[e.key]) { tseen[e.key] = true; tt++; } }
    }
    tr.list = out;
    return b >= 2 && tt >= 2;
  }

  /* 게임 종료 시: N08 보너스 재화 지급 */
  function onGameEnd(run) {
    var st = run.effects;
    if (owns(st, 'N08') && st.game.n08Earned) {
      run.currency += 1;
      run.effectTotals.N08 = (run.effectTotals.N08 || 0) + 1;
      run.gameStats.effectActivations.N08 = (run.gameStats.effectActivations.N08 || 0) + 1;
      var gb = { kind: 'effect', id: 'N08', name: '타깃 수집가', kicker: 'BONUS', text: '타깃 수집가 보너스 재화 +1', t: run.time };
      if (root.PinballCollision && root.PinballCollision.pushBanner) root.PinballCollision.pushBanner(run, gb, 0.1);
      else run.banners.push(gb);
    }
    st.game.n08Earned = false;
  }

  /* ---- HUD 칩 표시용 진행 상태 (v1.1: 살아 있는 활성 효과가 있으면 쿨다운보다 우선) ---- */
  function getStatus(run) {
    var st = run.effects, buf = st.buf, t = run.time, out = [];
    for (var i = 0; i < st.owned.length; i++) {
      var id = st.owned[i], def = DEF_BY_ID[id], tr = st.tr[id] || {};
      var cd = Math.max(0, (st.cd[id] || 0) - t);
      var state = 'idle', text = '';
      switch (id) {
        case 'N01':
          if (buf.n01HitsLeft > 0) { state = 'active'; text = '강화 ' + buf.n01HitsLeft + '회'; }
          else text = '범퍼 ' + (tr.times ? tr.times.length : 0) + '/3';
          break;
        case 'N03':
          if (buf.n03Ready) { state = 'active'; text = '타깃 대기 ' + Math.max(0, buf.n03Until - t).toFixed(1) + 's'; }
          else text = 'L→R ' + (tr.seq || 0) + '/2';
          break;
        case 'N05': text = '충돌 ' + (tr.times ? tr.times.length : 0) + '/4'; break;
        case 'N08':
          if (st.game.n08Earned) { state = 'active'; text = '달성!'; }
          else text = '타깃 ' + countKeys(st.game.distinctTargets) + '/3';
          break;
        case 'S11':
          if (t < buf.multiBall.until && buf.multiBall.target >= 2) { state = 'active'; text = '멀티볼 ' + Math.max(0, buf.multiBall.until - t).toFixed(1) + 's'; }
          else text = 'L→R→L ' + (tr.seq || 0) + '/3';
          break;
        case 'S13':
          if (buf.s13Pending) { state = 'active'; text = '다음 범퍼!'; }
          else text = '서로 다른 범퍼 ' + distinctInList(tr.list, t, 6) + '/3';
          break;
        case 'S17':
          if (buf.bountyTargetId) { state = 'active'; text = buf.bountyTargetId + ' 현상금'; }
          else text = '같은 타깃 2회';
          break;
        case 'R19':
          if (t < buf.globalMultUntil) { state = 'active'; text = '+30% ' + (buf.globalMultUntil - t).toFixed(1) + 's'; }
          else if (tr.awaitUntil > t) { state = 'active'; text = '타깃 대기'; }
          else text = 'L→R→L ' + (tr.seq || 0) + '/3';
          break;
        case 'R20':
          if (buf.r20Pending) { state = 'active'; text = '다음 범퍼!'; }
          else text = '서로 다른 범퍼 ' + distinctInList(tr.list, t, 4) + '/3';
          break;
        case 'R21':
          if (t < buf.targetMultUntil) { state = 'active'; text = '타깃 ×3 ' + (buf.targetMultUntil - t).toFixed(1) + 's'; }
          else text = '타깃 ' + (tr.next > 1 ? (tr.next - 1) + '/3' : '1부터');
          break;
        case 'L26':
          if (t < buf.chaosUntil) { state = 'active'; text = '×1.5 ' + (buf.chaosUntil - t).toFixed(1) + 's'; }
          else text = 'B' + countKind(tr.list, t, 'b') + '/2 · T' + countKind(tr.list, t, 't') + '/2';
          break;
        case 'L27':
          if (t < buf.prismUntil) { state = 'active'; text = '프리즘 ' + (buf.prismUntil - t).toFixed(1) + 's'; }
          else if (tr.awaitUntil > t) { state = 'active'; text = '타깃 대기'; }
          else text = 'L→R→L→R ' + (tr.seq || 0) + '/4';
          break;
      }
      if (state !== 'active' && cd > 0) { state = 'cd'; text = Math.ceil(cd) + '초'; }
      out.push({ id: id, name: def.name, grade: def.grade, state: state, text: text });
    }
    return out;
  }

  function distinctInList(list, t, windowSec) {
    if (!list) return 0;
    var w = windowSec == null ? 8 : windowSec;
    var seen = {}, n = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].t < t - w) continue;
      if (!seen[list[i].key]) { seen[list[i].key] = true; n++; }
    }
    return n;
  }

  function countKind(list, t, kind) {
    if (!list) return 0;
    var seen = {}, n = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].t < t - 8 || list[i].kind !== kind) continue;
      if (!seen[list[i].key]) { seen[list[i].key] = true; n++; }
    }
    return n;
  }

  /* ---- v1.1 하단 HUD: ACTIVE CHALLENGE ----------------------------------- *
   *  보유 효과의 도전 조건 중 "지금 진행 중이거나 달성에 가장 가까운" 조건 하나를
   *  HUD용 구조로 돌려준다. (CURRENT COMBO 상시 표시는 없다 — 콤보는 충돌 순간 팝업만)
   *  반환: { id, name, grade, state:'active'|'progress'|'idle'|'cd',
   *          count, target, countText, timeLeft, timeTotal, barFrac,
   *          seq:{kind:'flipper',pattern:[...],lit} | {kind:'target',nums:[1,2,3],lit},
   *          note, score }
   * ------------------------------------------------------------------------ */
  var WINDOWS = { N01: 5, N03: 5, N05: 5, N08: 0, S11: 7, S13: 6, S17: 7, R19: 7, R20: 4, R21: 8, L26: 8, L27: 8 };

  function inWindow(list, t, w) {
    var out = [];
    if (!list) return out;
    for (var i = 0; i < list.length; i++) if (list[i].t >= t - w) out.push(list[i]);
    return out;
  }

  function distinctInWindow(list, t, w) {
    var arr = inWindow(list, t, w), seen = {}, keys = {}, n = 0;
    for (var i = 0; i < arr.length; i++) {
      if (!seen[arr[i].key]) { seen[arr[i].key] = true; keys[arr[i].key] = true; n++; }
    }
    return { count: n, keys: keys, arr: arr };
  }

  function challengeItem(run, id) {
    var st = run.effects, buf = st.buf, t = run.time, tr = st.tr[id] || {};
    var def = DEF_BY_ID[id], w = WINDOWS[id] || 5;
    var cdLeft = Math.max(0, (st.cd[id] || 0) - t);
    var it = {
      id: id, name: def.name, grade: def.grade, state: 'idle', cdLeft: cdLeft,
      count: 0, target: 1, countText: '', timeLeft: null, timeTotal: w, barFrac: 0,
      seq: null, note: '', score: 0
    };
    function winTimes(times) {
      if (!times) return [];
      var out = [];
      for (var i = 0; i < times.length; i++) if (times[i] >= t - w) out.push({ t: times[i] });
      return out;
    }
    // 재발동 대기 중이어도 실제 발동 효과(버프·대기·현상금 등)가 살아 있으면 그 상태를 우선 표시한다.
    function cdItem() {
      it.state = 'cd'; it.timeLeft = cdLeft; it.timeTotal = def.cooldown || w;
      it.countText = '재발동까지 ' + cdLeft.toFixed(1) + 's';
      it.note = '다음 발동 대기';
      it.seq = null;
      it.barFrac = Math.max(0, 1 - cdLeft / (def.cooldown || 1));
      it.score = -1 - cdLeft;
      return it;
    }
    switch (id) {
      case 'N01': {
        if (buf.n01HitsLeft > 0) {
          it.state = 'active'; it.count = buf.n01HitsLeft; it.target = 3;
          it.countText = '강화 ' + buf.n01HitsLeft + ' / 3';
          it.note = '다음 범퍼 점수 +40%'; it.barFrac = buf.n01HitsLeft / 3;
          it.score = 2.5 + 0.2 * (buf.n01HitsLeft / 3);
        } else {
          var a = winTimes(tr.times);
          it.count = a.length; it.target = 3;
          it.countText = a.length + ' / 3 HIT';
          it.note = '범퍼를 연속으로 맞히기';
          it.barFrac = a.length / 3;
          if (a.length) {
            it.state = 'progress';
            it.timeLeft = Math.max(0, w - (t - a[0].t));
            it.score = 2 + 1.0 * (a.length / 3) + 0.15 * (1 - it.timeLeft / w);
          }
        }
        break;
      }
      case 'N03': {
        if (buf.n03Ready && t <= buf.n03Until) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.n03Until - t); it.timeTotal = 5;
          it.countText = '타깃 명중 대기'; it.note = '타깃 적중 시 +500';
          it.seq = { kind: 'flipper', pattern: ['L', 'R'], lit: 2 };
          it.barFrac = it.timeLeft / 5;
          it.score = 2.85 + 0.2 * (1 - it.timeLeft / 5);
        } else {
          var sq = tr.seq || 0;
          it.count = sq; it.target = 2;
          it.countText = sq + ' / 2 FLIP';
          it.seq = { kind: 'flipper', pattern: ['L', 'R'], lit: sq };
          it.note = '실제 작동 플리퍼 타격만 인정';
          it.barFrac = sq / 2;
          if (sq > 0) {
            it.state = 'progress';
            it.timeLeft = Math.max(0, 5 - (t - tr.seqStart));
            it.score = 2 + 1.0 * (sq / 2) + 0.15 * (1 - it.timeLeft / 5);
          }
        }
        break;
      }
      case 'N05': {
        var a5 = winTimes(tr.times);
        it.count = a5.length; it.target = 4;
        it.countText = a5.length + ' / 4 HIT';
        it.note = '점수 오브젝트 4회 충돌';
        it.barFrac = a5.length / 4;
        if (a5.length) {
          it.state = 'progress'; it.timeLeft = Math.max(0, 5 - (t - a5[0].t));
          it.score = 2 + 1.0 * (a5.length / 4) + 0.15 * (1 - it.timeLeft / 5);
        }
        break;
      }
      case 'N08': {
        var n8 = countKeys(st.game.distinctTargets);
        it.count = n8; it.target = 3;
        it.countText = n8 + ' / 3 TARGET';
        it.barFrac = n8 / 3;
        if (st.game.n08Earned) {
          it.state = 'active'; it.countText = '3 / 3 달성';
          it.note = '게임 종료 시 재화 +1';
          it.score = 2.4;
        } else {
          it.note = '서로 다른 타깃 3개';
          if (n8 > 0) { it.state = 'progress'; it.score = 2 + 1.0 * (n8 / 3); }
        }
        break;
      }
      case 'S11': {
        var mb = buf.multiBall || {};
        if (t < (mb.until || 0) && (mb.target || 0) >= 2) {
          it.state = 'active'; it.timeLeft = Math.max(0, mb.until - t); it.timeTotal = 6;
          it.countText = '멀티볼 ×' + mb.target + ' 진행 중'; it.note = '6초간 공 2개 멀티볼';
          it.barFrac = Math.max(0, Math.min(1, it.timeLeft / 6)); it.score = 2.5;
          break;
        }
        var s11 = tr.seq || 0;
        it.count = s11; it.target = 3;
        it.countText = s11 + ' / 3 FLIP';
        it.seq = { kind: 'flipper', pattern: ['L', 'R', 'L'], lit: s11 };
        it.note = '6초간 공 2개 멀티볼';
        it.barFrac = s11 / 3;
        if (s11 > 0) {
          it.state = 'progress';
          it.timeLeft = Math.max(0, 7 - (t - tr.seqStart));
          it.score = 2 + 1.0 * (s11 / 3) + 0.15 * (1 - it.timeLeft / 7);
        }
        break;
      }
      case 'S13': {
        if (buf.s13Pending) {
          it.state = 'active'; it.countText = '다음 범퍼 명중 대기';
          it.note = '인접 범퍼 2개 가상 충돌';
          it.barFrac = 1; it.score = 2.8;
        } else {
          var d13 = distinctInWindow(tr.list, t, 6);
          it.count = d13.count; it.target = 3;
          it.countText = d13.count + ' / 3 BUMPER';
          it.note = '서로 다른 범퍼 3개';
          it.barFrac = d13.count / 3;
          if (d13.count) {
            it.state = 'progress'; it.timeLeft = Math.max(0, 6 - (t - d13.arr[0].t)); it.timeTotal = 6;
            it.score = 2 + 1.0 * (d13.count / 3) + 0.15 * (1 - it.timeLeft / 6);
          }
        }
        break;
      }
      case 'S17': {
        var lastId = tr.lastId, lastT = tr.lastT || 0;
        if (buf.bountyTargetId) {
          it.state = 'active'; it.count = 2; it.target = 2;
          it.countText = buf.bountyTargetId + ' 명중 대기';
          it.note = '현상금 +1,200'; it.barFrac = 1; it.score = 2.8;
        } else if (lastId && t - lastT <= 7) {
          var num = 0;
          if (run.world && run.world.table.targets) {
            for (var i = 0; i < run.world.table.targets.length; i++) {
              if (run.world.table.targets[i].id === lastId) num = run.world.table.targets[i].num || 0;
            }
          }
          it.state = 'progress'; it.count = 1; it.target = 2;
          it.countText = '1 / 2 HIT';
          it.note = (num ? '타깃 ' + num + ' 한 번 더' : '같은 타깃 한 번 더');
          it.timeLeft = Math.max(0, 7 - (t - lastT)); it.barFrac = 1 / 2;
          it.score = 2 + 1.0 * 0.5 + 0.15 * (1 - it.timeLeft / 7);
        } else {
          it.countText = '0 / 2 HIT'; it.note = '같은 타깃 2회'; it.barFrac = 0;
        }
        break;
      }
      case 'R19': {
        if (t < buf.globalMultUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.globalMultUntil - t); it.timeTotal = 8;
          it.countText = '×1.3 적용 중'; it.note = '모든 충돌 점수 +30%';
          it.barFrac = it.timeLeft / 8; it.score = 2.6;
        } else if (tr.awaitUntil > t) {
          it.state = 'active'; it.timeLeft = tr.awaitUntil - t; it.timeTotal = 7;
          it.countText = '타깃 명중 대기'; it.note = '8초간 공 3개 + 모든 충돌 +30%';
          it.seq = { kind: 'flipper', pattern: ['L', 'R', 'L'], lit: 3 };
          it.barFrac = it.timeLeft / 7;
          it.score = 2.9 + 0.2 * (1 - it.timeLeft / 7);
        } else {
          var s19 = tr.seq || 0;
          it.count = s19; it.target = 3;
          it.countText = s19 + ' / 3 FLIP';
          it.seq = { kind: 'flipper', pattern: ['L', 'R', 'L'], lit: s19 };
          it.note = '실제 작동 플리퍼 타격만 인정';
          it.barFrac = s19 / 3;
          if (s19 > 0) {
            it.state = 'progress'; it.timeLeft = Math.max(0, 7 - (t - tr.seqStart));
            it.score = 2 + 1.0 * (s19 / 3) + 0.15 * (1 - it.timeLeft / 7);
          }
        }
        break;
      }
      case 'R20': {
        if (buf.r20Pending) {
          it.state = 'active'; it.countText = '다음 범퍼 명중 대기';
          it.note = '다른 범퍼 + 인접 타깃 가상 충돌';
          it.barFrac = 1; it.score = 2.8;
        } else {
          var d20 = distinctInWindow(tr.list, t, 4);
          it.count = d20.count; it.target = 3;
          it.countText = d20.count + ' / 3 BUMPER';
          it.note = '4초 안에 서로 다른 범퍼 3개';
          it.barFrac = d20.count / 3;
          if (d20.count) {
            it.state = 'progress'; it.timeLeft = Math.max(0, 4 - (t - d20.arr[0].t)); it.timeTotal = 4;
            it.score = 2 + 1.0 * (d20.count / 3) + 0.15 * (1 - it.timeLeft / 4);
          }
        }
        break;
      }
      case 'R21': {
        if (t < buf.targetMultUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.targetMultUntil - t); it.timeTotal = 6;
          it.countText = '타깃 ×3 적용 중'; it.note = '6초간 타깃 점수 3배';
          it.barFrac = Math.max(0, Math.min(1, it.timeLeft / 6)); it.score = 2.6;
          break;
        }
        var nx = tr.next > 1 ? tr.next : 1;
        it.count = nx - 1; it.target = 3;
        it.countText = (nx - 1) + ' / 3 TARGET';
        it.seq = { kind: 'target', nums: [1, 2, 3], lit: nx - 1 };
        it.note = '다음 차례: 타깃 ' + nx;
        it.barFrac = (nx - 1) / 3;
        if (nx > 1) {
          it.state = 'progress';
          it.timeLeft = Math.max(0, 8 - (t - tr.start)); it.timeTotal = 8;
          it.score = 2 + 1.0 * ((nx - 1) / 3) + 0.15 * (1 - it.timeLeft / 8);
        }
        break;
      }
      case 'L26': {
        if (t < buf.chaosUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.chaosUntil - t); it.timeTotal = 8;
          it.countText = '×1.5 적용 중'; it.note = '실제 충돌마다 연쇄 가상 타격';
          it.barFrac = it.timeLeft / 8; it.score = 2.6;
        } else {
          var arr = inWindow(tr.list, t, 8);
          var bs = {}, ts = {}, nb = 0, nt = 0;
          for (var k = 0; k < arr.length; k++) {
            var e = arr[k];
            if (e.kind === 'b') { if (!bs[e.key]) { bs[e.key] = true; nb++; } }
            else { if (!ts[e.key]) { ts[e.key] = true; nt++; } }
          }
          it.count = Math.min(nb, 2) + Math.min(nt, 2); it.target = 4;
          it.countText = '범퍼 ' + Math.min(nb, 2) + ' / 2 · 타깃 ' + Math.min(nt, 2) + ' / 2';
          it.note = '서로 다른 범퍼 2 + 타깃 2';
          it.barFrac = it.count / 4;
          if (arr.length) {
            it.state = 'progress'; it.timeLeft = Math.max(0, 8 - (t - arr[0].t));
            it.score = 2 + 1.0 * (it.count / 4) + 0.15 * (1 - it.timeLeft / 8);
          }
        }
        break;
      }
      case 'L27': {
        if (t < buf.prismUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.prismUntil - t); it.timeTotal = 8;
          it.countText = '프리즘 적용 중'; it.note = '충돌마다 가장 가까운 타깃 가상 충돌';
          it.barFrac = it.timeLeft / 8; it.score = 2.6;
        } else if (tr.awaitUntil > t) {
          it.state = 'active'; it.timeLeft = tr.awaitUntil - t; it.timeTotal = 8;
          it.countText = '타깃 명중 대기'; it.note = '8초간 공 3개 + 타깃 연쇄';
          it.seq = { kind: 'flipper', pattern: ['L', 'R', 'L', 'R'], lit: 4 };
          it.barFrac = it.timeLeft / 8;
          it.score = 2.9 + 0.2 * (1 - it.timeLeft / 8);
        } else {
          var s27 = tr.seq || 0;
          it.count = s27; it.target = 4;
          it.countText = s27 + ' / 4 FLIP';
          it.seq = { kind: 'flipper', pattern: ['L', 'R', 'L', 'R'], lit: s27 };
          it.note = '실제 작동 플리퍼 타격만 인정';
          it.barFrac = s27 / 4;
          if (s27 > 0) {
            it.state = 'progress'; it.timeLeft = Math.max(0, 8 - (t - tr.seqStart)); it.timeTotal = 8;
            it.score = 2 + 1.0 * (s27 / 4) + 0.15 * (1 - it.timeLeft / 8);
          }
        }
        break;
      }
    }
    // 쿨다운 중이고 살아 있는 활성 효과도 없으면 재발동 대기 표시
    if (it.state !== 'active' && cdLeft > 0) return cdItem();
    return it;
  }

  /* 보유 효과 전체 후보 중 1개 선택 — 진행 중·달성에 가까운 조건 우선 */
  function getChallengeHud(run) {
    var st = run.effects;
    if (!st || !st.owned.length) return null;
    var best = null;
    for (var i = 0; i < st.owned.length; i++) {
      var it = challengeItem(run, st.owned[i]);
      if (!best || it.score > best.score) best = it;
    }
    return best;
  }

  /* ---- v1.1 다음 목표 오브젝트 (빨간 점 •) ------------------------------- */
  function effectNextTargets(run, id) {
    var st = run.effects, buf = st.buf, t = run.time, tr = st.tr[id] || {};
    var out = { bumpers: {}, targets: {} };
    var w = run.world;
    if (!w) return out;
    var ts = w.table.targets || [], bs = w.table.bumpers || [];
    function allBumpers() { for (var i = 0; i < bs.length; i++) out.bumpers[i] = true; }
    function allTargets() { for (var i = 0; i < ts.length; i++) if ((ts[i].kind || 'target') !== 'boss') out.targets[i] = true; }
    function remainingBumpers(windowSec) {
      var d = distinctInWindow(tr.list, t, windowSec);
      for (var i = 0; i < bs.length; i++) if (!d.keys[bs[i].id]) out.bumpers[i] = true;
    }
    function remainingTargets() {
      for (var i = 0; i < ts.length; i++) {
        var tg = ts[i];
        if ((tg.kind || 'target') === 'boss') continue;
        if (st.game && st.game.distinctTargets[tg.id]) continue;
        out.targets[i] = true;
      }
    }
    function targetById(tid) {
      for (var i = 0; i < ts.length; i++) if (ts[i].id === tid) { out.targets[i] = true; return; }
    }
    switch (id) {
      case 'N01': allBumpers(); break;        // 버프 중이든 카운트 중이든 범퍼 A/B/C
      case 'N03': if (buf.n03Ready && t <= buf.n03Until) allTargets(); break;
      case 'S11': break;
      case 'N05': break;                      // 아무 점수 오브젝트나 가능 → 점 표시 없음
      case 'N08': remainingTargets(); break;
      case 'S13': if (buf.s13Pending) allBumpers(); else remainingBumpers(6); break;
      case 'S17': {
        if (buf.bountyTargetId) targetById(buf.bountyTargetId);
        else if (tr.lastId && t - (tr.lastT || 0) <= 7) targetById(tr.lastId);
        break;
      }
      case 'R19': if (tr.awaitUntil > t) allTargets(); break;
      case 'R20': if (buf.r20Pending) allBumpers(); else remainingBumpers(4); break;
      case 'R21': {
        var want = tr.next > 1 ? tr.next : 1;
        for (var i = 0; i < ts.length; i++) if (ts[i].kind !== 'boss' && ts[i].num === want) out.targets[i] = true;
        break;
      }
      case 'L26': {
        if (t < buf.chaosUntil) break;
        var arr = inWindow(tr.list, t, 8), bset = {}, tset = {}, nb = 0, nt = 0;
        for (var k = 0; k < arr.length; k++) {
          if (arr[k].kind === 'b') { if (!bset[arr[k].key]) { bset[arr[k].key] = true; nb++; } }
          else if (!tset[arr[k].key]) { tset[arr[k].key] = true; nt++; }
        }
        if (nb < 2) for (var bi = 0; bi < bs.length; bi++) if (!bset[bs[bi].id]) out.bumpers[bi] = true;
        if (nt < 2) for (var ti = 0; ti < ts.length; ti++) if (ts[ti].kind !== 'boss' && !tset[ts[ti].id]) out.targets[ti] = true;
        break;
      }
      case 'L27': if (tr.awaitUntil > t) allTargets(); break;
    }
    return out;
  }

  /* 현재 다음 목표 오브젝트: 진행 중 도전 조건(우선순위)의 다음 대상.
   * 효과 목표가 없으면 정예전 순차 타깃 규칙의 다음 번호 타깃을 표시한다. */
  function getNextTargets(run) {
    var out = { bumpers: {}, targets: {}, source: null };
    if (!run || !run.world) return out;
    var hud = getChallengeHud(run);
    if (hud && hud.state !== 'cd') {
      var r = effectNextTargets(run, hud.id);
      out.bumpers = r.bumpers; out.targets = r.targets; out.source = hud.id;
    }
    var any = countKeys(out.bumpers) + countKeys(out.targets);
    if (!any && run.stageKind === 'elite' && run.world) {
      var ts = run.world.table.targets || [];
      for (var i = 0; i < ts.length; i++) {
        if (ts[i].kind !== 'boss' && ts[i].num === run.seqNext) { out.targets[i] = true; out.source = 'ELITE_SEQ'; }
      }
    }
    return out;
  }

  root.PinballEffects = {
    EFFECTS: EFFECTS,
    DEF_BY_ID: DEF_BY_ID,
    GRADES: GRADES,
    GRADE_COOLDOWN: GRADE_COOLDOWN,
    defOf: defOf,
    createState: createState,
    addEffect: addEffect,
    resetForGame: resetForGame,
    consumeBumperBuff: consumeBumperBuff,
    getModifiers: getModifiers,
    onRealHit: onRealHit,
    onGameEnd: onGameEnd,
    getStatus: getStatus,
    getChallengeHud: getChallengeHud,
    getNextTargets: getNextTargets,
    WINDOWS: WINDOWS
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
