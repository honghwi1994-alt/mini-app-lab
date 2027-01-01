/* ============================================================================
 * effects.js — 효과 17종 (도전 조건 ≠ 효과, 조건 달성 시 자동 발동)
 * ----------------------------------------------------------------------------
 *  v1.6.0 STARFALL GARDEN — 별빛 정원: 효과 이름 17종을 정원 테마 이름으로 교체 (ID N01~L27 내부 유지)
 *  NORMAL  N01 별꽃 리듬 / N02 달빛 예열 / N03 꽃잎 날개 / N04 뿌리의 가호
 *          N05 꽃잎 콤보 / N06 달빛 정적 / N08 별씨앗 수집
 *  SPECIAL S11 쌍둥이 별씨앗 / S13 꽃가루 파동 / S14 수호 꽃받침 / S16 마지막 꽃잎 / S17 황금 열매 표식
 *  RARE    R19 삼중 별씨앗 / R20 꽃가루 폭풍 / R21 별열매 잭팟
 *  LEGEND  L26 별빛 순환 / L27 프리즘 개화
 *
 *  · 도전 카운터는 실제 물리 충돌(onRealHit)로만 올라간다.
 *  · 재발동 대기시간: 노멀 6 / 스페셜 8 / 레어 10 / 레전드 12초 (등급 기준).
 *  · 타이머는 게임 시간(run.time, 고정 1/60s 스텝) 기준.
 *  · v1.2: 라이트 유저용 효과 6종(N02·N04·S14·S16·N06 신규 + N03 와이드 플리퍼 전면 변경).
 *          생존 구제(S16 → N04)는 기본 공(primary) 드레인이 발생한 시점에만 1회 소비한다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var GRADES = { NORMAL: '노멀', SPECIAL: '스페셜', RARE: '레어', LEGEND: '레전드' };
  var GRADE_COOLDOWN = { NORMAL: 6, SPECIAL: 8, RARE: 10, LEGEND: 12 };

  /* v1.5.2: 17종 전부 { trigger, effect, showTrigger } 트리거 → 이펙트 2박자 구조로 통일.
   *   · trigger    : 플레이어가 달성해야 하는 조건
   *   · effect     : 조건 달성 후 자동으로 일어나는 결과
   *   · showTrigger: 화면(카드·미니 루프)에 트리거를 함께 노출할지 여부
   *       - false = 자동/단순 발동형 (트리거 설명을 숨기고 이펙트만 노출)
   *       - true  = 도전 달성형 (트리거 → 이펙트 2박자 노출) */
  /* v2.1.5 — 17종 단일 조합: 조건/효과 문구·판정 범위([ball]/[table]/[stage])·운영 규칙을
   *  이 테이블 하나에서 관리한다. 카드·상점·보상·일시정지·도감·마이크로 칩 상세 팝업이 모두
   *  def.trigger / def.effect / scopeTextOf(def) / def.rule 을 그대로 렌더하므로 표기 불일치 0. */
  var SCOPE_TEXT = {
    ball: '공별 [ball]',
    table: '테이블 [table]',
    stage: '스테이지 [stage]',
    'ball/table': '공별+테이블 [ball/table]'
  };
  var EFFECTS = [
    {
      id: 'N01', name: '별꽃 리듬', grade: 'NORMAL', tag: '범퍼 · 점수', short: '별꽃', scope: 'table',
      rule: '실제 범퍼 타격만 집계 (가상 타격 미반영)',
      showTrigger: true,
      trigger: '5초 안에 범퍼 3번 맞히기',
      effect: '다음 범퍼 3번 치는 동안 점수 +40%'
    },
    {
      id: 'N02', name: '달빛 예열', grade: 'NORMAL', tag: '타깃 · 점수', short: '달빛', scope: 'table',
      rule: '단순 점수형 · 다음 타깃 1번에만 +300',
      showTrigger: true,
      trigger: '7초 안에 다른 타깃 2개 맞히기',
      effect: '다음 타깃 맞히면 +300'
    },
    {
      id: 'N03', name: '꽃잎 날개', grade: 'NORMAL', tag: '플리퍼 · 조작', short: '날개', scope: 'table',
      rule: '피벗 고정 · 재사용 대기 6초로 상시 유지 방지',
      showTrigger: true,
      trigger: '5초 안에 왼쪽·오른쪽 플리퍼 한 번씩 누르기',
      effect: '6초 동안 플리퍼가 길어짐'
    },
    {
      id: 'N04', name: '뿌리의 가호', grade: 'NORMAL', tag: '플리퍼 · 생존', short: '가호', scope: 'ball',
      rule: '수동 조건 달성형 자동 구제 · 스테이지당 1회 · 재사용 대기 6초',
      showTrigger: true,
      trigger: '8초 안에 같은 공으로 왼쪽·오른쪽 플리퍼 받기',
      effect: '이번 판 1번, 공 빠짐 살려 줌 (스테이지당 1회)'
    },
    {
      id: 'N05', name: '꽃잎 콤보', grade: 'NORMAL', tag: '콤보 · 점수', short: '콤보', scope: 'table',
      rule: '실제 물리 충돌만 집계 (가상 타격 미반영)',
      showTrigger: true,
      trigger: '5초 안에 범퍼·타깃·막대 4번 맞히기',
      effect: '바로 +500'
    },
    {
      id: 'N06', name: '달빛 정적', grade: 'NORMAL', tag: '조작 · 감속', short: '정적', scope: 'table',
      rule: '공만 감속 · 타이머는 정상 흐름 그대로',
      showTrigger: true,
      trigger: '5초 안에 서로 다른 장치 3개 맞히기',
      effect: '4초간 공만 조금 천천히 움직임'
    },
    {
      id: 'N08', name: '별씨앗 수집', grade: 'NORMAL', tag: '타깃 · 재화', short: '수집', scope: 'stage',
      rule: '순서 무관 · 스테이지(한 게임) 누적',
      showTrigger: true,
      trigger: '한 게임 안에 타깃 1·2·3 모두 맞히기 (순서 무관)',
      effect: '게임이 끝나면 보너스 재화 +1'
    },
    {
      id: 'S11', name: '쌍둥이 별씨앗', grade: 'SPECIAL', tag: '멀티볼 · 플리퍼', short: '쌍둥', scope: 'ball',
      rule: '활성 중 재발동은 공 추가 없이 +300·시간 연장 · 최대 공 3개',
      showTrigger: true,
      trigger: '7초 안에 왼쪽 → 오른쪽 → 왼쪽 플리퍼 누르기',
      effect: '6초간 공 2개로 늘어남'
    },
    {
      id: 'S13', name: '꽃가루 파동', grade: 'SPECIAL', tag: '범퍼 · 연쇄', short: '파동', scope: 'table',
      rule: '좁은 청록 충격파(옆 범퍼 2개) · 가상 타격 미반영',
      showTrigger: true,
      trigger: '6초 안에 범퍼 A·B·C 모두 맞히기',
      effect: '다음에 범퍼 치면 옆 범퍼 2개도 추가 득점'
    },
    {
      id: 'S14', name: '수호 꽃받침', grade: 'SPECIAL', tag: '생존 · 범퍼', short: '받침', scope: 'table',
      rule: '끝나면 5회 다시 치면 재생성 · 실제 충돌만 집계',
      showTrigger: true,
      trigger: '한 판에서 범퍼·타깃·막대 5번 맞히기',
      effect: '아래 구멍 앞에 안전 범퍼 30초 생성 (끝나면 5회 다시 치면 재생성)'
    },
    {
      id: 'S16', name: '마지막 꽃잎', grade: 'SPECIAL', tag: '생존 · 구제', short: '꽃잎', scope: 'table',
      rule: '자동 발동(조건 없음) · 스테이지당 1회 · N04 수동 조건형과 역할 분리',
      showTrigger: false,
      trigger: '판을 시작하면 자동으로 켜짐',
      effect: '이번 판 첫 번째 공 빠짐 자동 구출 (스테이지당 1회)'
    },
    {
      id: 'S17', name: '황금 열매 표식', grade: 'SPECIAL', tag: '타깃 · 점수', short: '표식', scope: 'table',
      rule: 'N02보다 조건 난이도·보상 위계 상향 (재사용 대기 8초)',
      showTrigger: true,
      trigger: '7초 안에 같은 타깃 2번 맞히기',
      effect: '그 타깃에 현상금 — 다음에 맞히면 +1,200'
    },
    {
      id: 'R19', name: '삼중 별씨앗', grade: 'RARE', tag: '멀티볼 · 플리퍼 · 점수', short: '삼중', scope: 'ball/table',
      rule: '순수 멀티볼·점수형 · 활성 중 재발동은 공 추가 없이 +300·시간 연장 · 최대 공 3개',
      showTrigger: true,
      trigger: '7초 안에 왼쪽 → 오른쪽 → 왼쪽 플리퍼, 이어서 7초 안에 타깃 맞히기',
      effect: '8초간 공 3개 + 모든 점수 +30%'
    },
    {
      id: 'R20', name: '꽃가루 폭풍', grade: 'RARE', tag: '범퍼 · 연쇄', short: '폭풍', scope: 'table',
      rule: '넓은 주황 폭발(S13보다 넓은 범위·긴 쿨다운 10초) · 연쇄 깊이 3 · 가상 타격 미반영',
      showTrigger: true,
      trigger: '4초 안에 범퍼 A·B·C 모두 맞히기',
      effect: '다음에 범퍼 치면 다른 범퍼·옆 타깃도 추가 득점'
    },
    {
      id: 'R21', name: '별열매 잭팟', grade: 'RARE', tag: '타깃 · 점수', short: '잭팟', scope: 'stage',
      rule: '스테이지 누적 순서(1→2→3) · 12초 창',
      showTrigger: true,
      trigger: '12초 안에 타깃 1 → 2 → 3 순서로 맞히기',
      effect: '바로 +2,500, 6초간 타깃 점수 3배'
    },
    {
      id: 'L26', name: '별빛 순환', grade: 'LEGEND', tag: '범퍼 · 연쇄 · 특수', short: '순환', scope: 'table',
      rule: '방사형 전격 연쇄 · 연쇄 깊이 3 · 가상 타격 미반영 · 보스전 다단히트 상한',
      showTrigger: true,
      trigger: '8초 안에 다른 범퍼 2개 + 다른 타깃 2개 맞히기',
      effect: '8초간 칠 때마다 가까운 장치 1개 추가 작동 + 점수 1.5배'
    },
    {
      id: 'L27', name: '프리즘 개화', grade: 'LEGEND', tag: '멀티볼 · 타깃 · 연쇄', short: '개화', scope: 'ball/table',
      rule: '3분열+프리즘 빔 · 최대 공 3개 · 보스 가상 피격 내부 쿨다운 0.4초',
      showTrigger: true,
      trigger: '8초 안에 왼쪽 → 오른쪽 → 왼쪽 → 오른쪽 플리퍼, 이어서 8초 안에 타깃 맞히기',
      effect: '8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 추가 득점 (보스 약점이면 HP −2)'
    }
  ];

  var DEF_BY_ID = {};
  for (var di = 0; di < EFFECTS.length; di++) {
    EFFECTS[di].gradeName = GRADES[EFFECTS[di].grade];
    EFFECTS[di].cooldown = GRADE_COOLDOWN[EFFECTS[di].grade];
    EFFECTS[di].scopeText = SCOPE_TEXT[EFFECTS[di].scope] || SCOPE_TEXT.table;
    DEF_BY_ID[EFFECTS[di].id] = EFFECTS[di];
  }
  function scopeTextOf(def) { return (def && (def.scopeText || SCOPE_TEXT[def.scope])) || SCOPE_TEXT.table; }
  function shortOf(id) { var d = DEF_BY_ID[id]; return d ? (d.short || d.name.slice(0, 2)) : ''; }

  var SEQS = {
    // v1.2 N03 와이드 플리퍼는 순서 고정(L→R)이 아니라 좌·우 어느 쪽이든 각각 1회 사용 → 전용 트래커
    S11: { pattern: ['L', 'R', 'L'], window: 7 },
    R19: { pattern: ['L', 'R', 'L'], window: 7 },
    L27: { pattern: ['L', 'R', 'L', 'R'], window: 8 }
  };
  var N03_USE_WINDOW = 5;     // 좌·우 각각 실제 사용의 인정 창 (초)
  var N04_WINDOW = 8;         // 같은 공으로 좌·우 받아내기 창 (초)
  var N02_WINDOW = 7;         // 서로 다른 타깃 2개 창 (초)
  var N06_WINDOW = 5;         // 서로 다른 점수 오브젝트 3개 창 (초)
  var N06_DURATION = 4;       // 슬로우 필드 지속 (초)
  var N03_DURATION = 6;       // 와이드 플리퍼 지속 (초)
  var S14_NEED = 5;           // 세이프티 범퍼: 스테이지 내 점수 오브젝트 실제 타격 수
  var S14_DURATION = 30;      // v1.3: 세이프티 범퍼 유지 시간 (초) — collision.TUNE.safetyDuration 과 동일
  var R21_WINDOW = 12;        // v1.5: 잭팟 릴레이 순서 판정 창 8→12초 (중간 오타 무시)
  var OBJ_HOLD_SEC = 1.0;     // v1.5: NEXT OBJECTIVE 대표 목표 최소 노출 시간(사소한 값 변화로 안 바뀌게)
  var OBJ_CLEAR_SEC = 0.6;    // v1.5: 도전 완수 시 CLEAR 표시 시간 (0.4~0.7s)

  function defOf(id) { return DEF_BY_ID[id]; }
  function owns(st, id) { return !!st.ownedSet[id]; }
  function cooling(st, t, id) { return (st.cd[id] || 0) > t; }

  function initTracker(id) {
    switch (id) {
      case 'N01': return { times: [] };
      case 'N02': return { list: [] };
      case 'N03': return { side: null, t: 0 };
      case 'N04': return { byBall: {} };
      case 'N05': return { times: [] };
      case 'N06': return { list: [] };
      case 'N08': return {};
      case 'S11': return { seq: 0, seqStart: 0 };
      case 'S13': return { list: [] };
      case 'S14': return { hits: 0 };
      case 'S16': return {};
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
      n02Ready: false,        // N02 타깃 워밍업: 다음 타깃 +300 대기
      wideFlipUntil: 0,       // N03 와이드 플리퍼: 플리퍼 확장 종료 시각
      n04Shield: false,       // N04 더블 디펜스: 드레인 1회 구제 충전
      n04Used: false,         // v2.1.4: N04 스테이지당 최대 1회 제한 (발동 후 이번 스테이지 재충전 불가)
      lastChance: false,      // S16 라스트 찬스: 스테이지 첫 드레인 1회 구제 충전
      slowUntil: 0,           // N06 슬로우 필드: 감속 종료 시각
      safetyBumperSpawned: false, // S14 세이프티 범퍼: 현재 필드에 배치 중
      safetyUntil: 0,         // v1.3: 세이프티 범퍼 소멸 시각 (run.time 기준, +30초)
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
      game: { distinctTargets: {}, n08Earned: false },
      // v1.5 NEXT OBJECTIVE + TARGET LOCK 단일 상태
      objRev: 0, objClear: null, objHold: null
    };
  }

  function addEffect(st, id) {
    if (!DEF_BY_ID[id] || st.ownedSet[id]) return false;
    st.owned.push(id);
    st.ownedSet[id] = true;
    // S16 라스트 찬스: 지금 막 보유하면 다음 스테이지 시작 전이라도 충전 상태로 둔다 (resetForGame 에서도 재충전)
    if (id === 'S16' && st.buf) st.buf.lastChance = true;
    return true;
  }

  /* 게임(스테이지) 시작 시: 버프·대기·도전 진행 초기화 (보유 효과는 유지) */
  function resetForGame(run) {
    var st = run.effects;
    st.cd = {};
    st.buf = createBuf();
    st.tr = initTrackers();
    st.game = { distinctTargets: {}, n08Earned: false };
    st.objRev = (st.objRev || 0) + 1;
    st.objClear = null;
    st.objHold = null;
    // S16 라스트 찬스: 스테이지 시작 시 자동 충전 (구제 후에는 이 스테이지에서 재충전 불가)
    if (owns(st, 'S16')) st.buf.lastChance = true;
    // 필드 효과 초기화 (와이드 플리퍼 길이·슬로우 필드 배율도 새 스테이지 기본값으로)
    if (root.PinballCollision && root.PinballCollision.syncFieldEffects) root.PinballCollision.syncFieldEffects(run);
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
      case 'N02':
        buf.n02Ready = true;                         // 다음 타깃 적중 +300
        break;
      case 'N03':
        // 재발동·지속 갱신: 남은 시간이 있으면 t+6 으로 갱신(6초를 넘겨 누적하지 않음)
        buf.wideFlipUntil = Math.max(buf.wideFlipUntil > t ? buf.wideFlipUntil : 0, t + N03_DURATION);
        run.flashes.push({ kind: 'wideFlip', t: t });
        break;
      case 'N04':
        buf.n04Shield = true;                        // 드레인 1회 구제 충전 (중첩 없음)
        buf.n04Used = true;                          // v2.1.4: 스테이지당 1회 — 이번 판 재충전 불가(spent)
        run.flashes.push({ kind: 'n04Ready', t: t });
        break;
      case 'N05':
        C.award(run, C.TUNE.n05Bonus, run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 200, 250, def.name + ' +' + C.TUNE.n05Bonus, '#fde047', false);
        break;
      case 'N06':
        buf.slowUntil = Math.max(buf.slowUntil > t ? buf.slowUntil : 0, t + N06_DURATION);
        run.flashes.push({ kind: 'slowField', t: t });
        break;
      case 'S14':
        if (C.spawnSafetyBumper) C.spawnSafetyBumper(run);
        buf.safetyBumperSpawned = !!run.world.table.safety;
        break;
      case 'S16':
        break;                                      // S16 은 자동 충전(트리거 없음) — 소비는 consumeDrainSave
      case 'S17':
        buf.bountyTargetId = (arg && arg.targetId) || null;
        break;
      case 'R21':
        C.award(run, C.TUNE.r21Instant, run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 179, 220, '잭팟! +' + C.TUNE.r21Instant, '#fde68a', false);
        buf.targetMultUntil = t + 6;
        break;
      case 'R19':
        if (S.has(run, 'S11+R19') && C.isMultiballActive(run)) {
          S.proc(run, 'S11+R19', C.TUNE.synS11R19, run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 179, 240, '분열 연쇄 +' + C.TUNE.synS11R19);
        }
        C.activateMultiball(run, 3, 8, 'R19');
        buf.globalMultUntil = Math.max(buf.globalMultUntil, t + 8);
        break;
      case 'S11':
        C.activateMultiball(run, 2, 6, 'S11');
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
        C.activateMultiball(run, 3, 8, 'L27');
        buf.prismUntil = Math.max(buf.prismUntil, t + 8);
        break;
      default:
        break;
    }

    run.effectTotals[id] = (run.effectTotals[id] || 0) + 1;
    run.gameStats.effectActivations[id] = (run.gameStats.effectActivations[id] || 0) + 1;
    run.gameStats.effectFires.push({ id: id, t: t });
    // v1.5: 도전 완수 순간 짧은 CLEAR 표시(0.6s) 후 다음 목표로 전환 — EFFECT ACTIVATED 배너와 분리
    st.objClear = { id: id, name: def.name, until: t + OBJ_CLEAR_SEC };
    st.objHold = null;
    st.objRev = (st.objRev || 0) + 1;
    run.flashes.push({ kind: 'objectiveClear', id: id, name: def.name, t: t });
    // v1.1 발동 배너: EFFECT ACTIVATED + 효과명 (점수 보너스 표식 ✦ 와는 다른 역할)
    var eb = { kind: 'effect', id: id, name: def.name, kicker: '조건 달성', text: def.name, t: t };
    if (C.pushBanner) C.pushBanner(run, eb, 0.3); else run.banners.push(eb);
    run.flashes.push({ kind: 'effect', id: id, t: t });
    // 필드 효과 즉시 반영 (와이드 플리퍼 길이 목표 · 슬로우 필드 시간 배율 목표)
    if (C.syncFieldEffects) C.syncFieldEffects(run);
  }

  /* ---- v1.2 생존 구제: 기본 공 드레인 시점에만 소비 ------------------------ *
   *  우선순위: S16 라스트 찬스(스테이지 첫 드레인 1회) → N04 더블 디펜스(1회).
   *  S16 을 먼저 소비해 N04 충전은 그대로 보존한다. 사용한 것은 스테이지 내 재충전 불가.
   *  반환: 'S16' | 'N04' | null
   * ------------------------------------------------------------------------ */
  function consumeDrainSave(run, ev) {
    var st = run.effects, buf = st.buf, t = run.time;
    var source = null;
    if (owns(st, 'S16') && buf.lastChance) { buf.lastChance = false; source = 'S16'; }
    else if (owns(st, 'N04') && buf.n04Shield) { buf.n04Shield = false; source = 'N04'; }
    if (!source) return null;
    st.objRev = (st.objRev || 0) + 1;           // v2.1.4: 구제 소비 직후 대표 목표/상태 즉시 갱신(spent)
    st.objHold = null;
    run.effectTotals[source] = (run.effectTotals[source] || 0) + 1;
    run.gameStats.effectActivations[source] = (run.gameStats.effectActivations[source] || 0) + 1;
    run.gameStats.effectFires.push({ id: source, t: t, save: true });
    var def = DEF_BY_ID[source];
    var text = def.name + ' 구제!';
    var C = root.PinballCollision;
    if (C && C.pushBanner) C.pushBanner(run, { kind: 'save', id: source, kicker: 'SAVED', text: text, t: t }, 0.2);
    run.popups.push({
      kind: 'save', x: (ev && ev.x != null) ? ev.x : (run.world && run.world.table ? (run.world.table.worldW || 400) / 2 : 179), y: 588,
      text: '구제!', sub: def.name, source: source,
      color: source === 'S16' ? '#fde68a' : '#6ee7b7', t: t
    });
    return source;
  }

  /* ---- 실제 물리 충돌만 도전 카운터를 올린다 ------------------------------ */
  /* v1.5: v1.1~v1.4 onRealHit 본체. 앞뒤로 NEXT OBJECTIVE 진행 피드백 플래시를 감싼다. */
  function onRealHit(run, hit) {
    var before = getObjective(run);
    onRealHitCore(run, hit);
    var st = run.effects;
    st.objRev = (st.objRev || 0) + 1;
    var after = getObjective(run);
    if (after.sig !== before.sig) {
      if (after.clear) {
        // CLEAR 플래시는 fire() 에서 이미 넣었다
      } else {
        var fx = null, fy = null, w = run.world;
        if (w && hit.type === 'bumper' && w.table.bumpers[hit.idx]) { fx = w.table.bumpers[hit.idx].x; fy = w.table.bumpers[hit.idx].y; }
        else if (w && hit.type === 'target' && w.table.targets[hit.idx]) { fx = w.table.targets[hit.idx].x; fy = w.table.targets[hit.idx].y; }
        else if (w && hit.type === 'sling' && w.table.slings[hit.idx]) { fx = (w.table.slings[hit.idx].ax + w.table.slings[hit.idx].bx) / 2; fy = (w.table.slings[hit.idx].ay + w.table.slings[hit.idx].by) / 2; }
        else if (hit.type === 'flipper' && w) {
          var fl = w.flippers[hit.side === 'L' ? 0 : 1];
          if (fl) { fx = fl.px + Math.cos(fl.angle) * fl.len * 0.55; fy = fl.py + Math.sin(fl.angle) * fl.len * 0.55; }
        }
        run.flashes.push({ kind: 'objectiveHit', hitType: hit.type, idx: hit.idx, side: hit.side, x: fx, y: fy, afterType: after.type, t: run.time });
      }
    }
  }

  function onRealHitCore(run, hit) {
    var st = run.effects, t = run.time, buf = st.buf;
    var C = root.PinballCollision;

    if (hit.type === 'flipper') {
      // v1.1: 플레이어가 실제로 플리퍼를 작동시킨 타격(f.up === true)만 인정.
      //        물리 반발과 플래시는 정지 플리퍼에서도 그대로 일어나고, 카운터만 올리지 않는다.
      if (hit.active !== true) return;
      var side = hit.side;
      // v1.2 N03 와이드 플리퍼: 좌·우 플리퍼를 각각 실제 사용 (순서 무관, 5초 안)
      if (owns(st, 'N03') && !cooling(st, t, 'N03')) {
        var w3 = st.tr.N03 || (st.tr.N03 = initTracker('N03'));
        if (!w3.side) { w3.side = side; w3.t = t; }
        else if (w3.side === side) { w3.t = t; }
        else if (t - w3.t <= N03_USE_WINDOW) { fire(run, 'N03'); }
        else { w3.side = side; w3.t = t; }
      }
      // v1.2 N04 더블 디펜스: 같은 공으로 8초 안에 좌·우 플리퍼 각각 받아내기
      // v2.1.4: 스테이지당 최대 1회 — 이미 발동/구제에 쓴 스테이지에서는 다시 충전하지 않는다(spent).
      if (owns(st, 'N04') && !buf.n04Used && !cooling(st, t, 'N04') && hit.ballId != null) {
        var w4 = st.tr.N04 || (st.tr.N04 = initTracker('N04'));
        var rec = w4.byBall[hit.ballId];
        if (rec && rec.side !== side && t - rec.t <= N04_WINDOW) {
          delete w4.byBall[hit.ballId];
          fire(run, 'N04');
        } else {
          w4.byBall[hit.ballId] = { side: side, t: t };
          for (var kb in w4.byBall) if (t - w4.byBall[kb].t > N04_WINDOW) delete w4.byBall[kb];
        }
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

    // v1.2 점수 오브젝트 실제 타격(범퍼·타깃·슬링)만 — 가상 충돌(onRealHit 미호출) 제외
    var isScoreObj = (hit.type === 'bumper' || hit.type === 'target' || hit.type === 'sling');
    if (isScoreObj) {
      // S14 세이프티 범퍼: 한 스테이지에서 실제 점수 오브젝트 5회 타격 → 안전 범퍼 1개 생성 (중복 없음)
      if (owns(st, 'S14') && !buf.safetyBumperSpawned && !cooling(st, t, 'S14')) {
        if (!st.tr.S14) st.tr.S14 = initTracker('S14');
        st.tr.S14.hits++;
        if (st.tr.S14.hits >= S14_NEED) fire(run, 'S14');
      }
      // N06 슬로우 필드: 5초 안에 서로 다른 점수 오브젝트 3개 실제 타격
      if (owns(st, 'N06') && !cooling(st, t, 'N06')) {
        var key6 = (hit.type === 'bumper' ? 'b:' : (hit.type === 'target' ? 't:' : 's:')) +
          (hit.type === 'sling' ? hit.idx : hit.id);
        if (trackDistinct(st.tr.N06, key6, t, N06_WINDOW) >= 3) fire(run, 'N06');
      }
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

      // v1.2 N02 타깃 워밍업: 7초 안에 서로 다른 타깃 2개 실제 타격 → 다음 타깃 +300 대기
      if (owns(st, 'N02') && !cooling(st, t, 'N02')) {
        if (trackDistinct(st.tr.N02, tid, t, N02_WINDOW) >= 2) fire(run, 'N02');
      }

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
        // v1.5 잭팟 릴레이 판정 완화: 순서가 아닌 다른 타깃 접촉은 무시하고 진행 유지(1→3 중간 오타도 next=2 유지,
        //      2→2 중간 오타도 next=3 유지). 창은 8→12초. 시간이 지났으면 처음부터 다시.
        var r = st.tr.R21;
        if (r.next > 1 && t - r.start > R21_WINDOW) { r.next = 1; r.start = 0; }
        if (num === 1) {
          if (r.next === 1) { r.next = 2; r.start = t; }
          // 기대 순서가 2/3일 때 타깃 1을 다시 스쳐도 진행·타이머를 건드리지 않는다
        } else if (r.next > 1 && num === r.next) {
          r.next++;
          if (r.next > 3) fire(run, 'R21');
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
          var nb = { kind: 'effect', id: 'N08', name: '별씨앗 수집', kicker: '조건 달성', text: DEF_BY_ID.N08.name + ' — 게임 종료 시 재화 +1', t: t };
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
      var gb = { kind: 'effect', id: 'N08', name: '별씨앗 수집', kicker: 'BONUS', text: DEF_BY_ID.N08.name + ' 보너스 재화 +1', t: run.time };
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
        case 'N02':
          if (buf.n02Ready) { state = 'active'; text = '타깃 대기 +300'; }
          else text = '타깃 ' + distinctInList(tr.list, t, N02_WINDOW) + '/2';
          break;
        case 'N03':
          if (t < buf.wideFlipUntil) { state = 'active'; text = '와이드 ' + Math.max(0, buf.wideFlipUntil - t).toFixed(1) + 's'; }
          else text = 'L↔R ' + (tr.side ? 1 : 0) + '/2';
          break;
        case 'N04':
          if (buf.n04Shield) { state = 'active'; text = '구제 대기'; }
          else if (buf.n04Used) { state = 'spent'; text = '이번 판 사용됨'; }
          else text = '좌우 받기 ' + (n04Latest(tr, t) ? '1' : '0') + '/2';
          break;
        case 'N05': text = '충돌 ' + (tr.times ? tr.times.length : 0) + '/4'; break;
        case 'N06':
          if (t < buf.slowUntil) { state = 'active'; text = '감속 ' + Math.max(0, buf.slowUntil - t).toFixed(1) + 's'; }
          else text = '장치 ' + distinctInList(tr.list, t, N06_WINDOW) + '/3';
          break;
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
        case 'S14':
          if (buf.safetyBumperSpawned) {
            state = 'active';
            text = '안전 범퍼 ' + Math.max(0, Math.ceil((buf.safetyUntil || 0) - t)) + 's';
          } else text = '장치 ' + ((tr && tr.hits) || 0) + '/5';
          break;
        case 'S16':
          if (buf.lastChance) { state = 'active'; text = '구제 1회'; }
          else { state = 'spent'; text = '사용 완료'; }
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
      if (state !== 'active' && state !== 'spent' && cd > 0) { state = 'cd'; text = Math.ceil(cd) + '초'; }
      out.push({ id: id, name: def.name, grade: def.grade, state: state, text: text });
    }
    return out;
  }

  /* N04 진행 중(8초 안) 가장 최근 공 기록 — HUD 표시용 */
  function n04Latest(tr, t) {
    if (!tr || !tr.byBall) return null;
    var best = null;
    for (var b in tr.byBall) {
      if (!Object.prototype.hasOwnProperty.call(tr.byBall, b)) continue;
      var r = tr.byBall[b];
      if (t - r.t <= N04_WINDOW && (!best || r.t > best.t)) best = { side: r.side, t: r.t };
    }
    return best;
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

  /* ---- 하단 HUD: ACTIVE CHALLENGE ------------------------------------------ *
   *  보유 이펙트의 트리거 조건 하나를 HUD용 구조로 돌려준다.
   *  (CURRENT COMBO 상시 표시는 없다 — 콤보는 충돌 순간 팝업만)
   *  반환: { id, name, grade, state:'active'|'progress'|'idle'|'cd',
   *          count, target, countText, timeLeft, timeTotal, barFrac,
   *          seq:{kind:'flipper',pattern:[...],lit} | {kind:'target',nums:[1,2,3],lit},
   *          note, score }
   * ------------------------------------------------------------------------ */
  var WINDOWS = { N01: 5, N03: 5, N05: 5, N08: 0, S11: 7, S13: 6, S17: 7, R19: 7, R20: 4, R21: 12, L26: 8, L27: 8 };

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
      seq: null, note: '', score: 0, urgent: false, clear: false
    };
    var clearFlash = !!(st.objClear && st.objClear.id === id && t < st.objClear.until);
    function winTimes(times) {
      if (!times) return [];
      var out = [];
      for (var i = 0; i < times.length; i++) if (times[i] >= t - w) out.push({ t: times[i] });
      return out;
    }
    // 재발동 대기 중이어도 실제 발동 효과(버프·대기·현상금 등)가 살아 있으면 그 상태를 우선 표시한다.
    function cdItem() {
      it.clear = clearFlash;
      it.state = 'cd'; it.timeLeft = cdLeft; it.timeTotal = def.cooldown || w;
      it.countText = '재사용까지 ' + cdLeft.toFixed(1) + 's';
      it.note = '다음 효과 대기';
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
      case 'N02': {
        if (buf.n02Ready) {
          it.state = 'active'; it.countText = '타깃 명중 대기'; it.note = '다음 타깃 +300';
          it.barFrac = 1; it.score = 2.8;
        } else {
          var d2 = distinctInWindow(tr.list, t, N02_WINDOW);
          it.count = d2.count; it.target = 2;
          it.countText = d2.count + ' / 2 TARGET';
          it.note = '7초 안에 서로 다른 타깃 2개';
          it.barFrac = d2.count / 2;
          if (d2.count) {
            it.state = 'progress';
            it.timeLeft = Math.max(0, N02_WINDOW - (t - d2.arr[0].t)); it.timeTotal = N02_WINDOW;
            it.score = 2 + 1.0 * (d2.count / 2) + 0.15 * (1 - it.timeLeft / N02_WINDOW);
          }
        }
        break;
      }
      case 'N03': {
        // v1.2 와이드 플리퍼: 좌·우 각각 실제 사용 → 6초 확장
        if (t < buf.wideFlipUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.wideFlipUntil - t); it.timeTotal = N03_DURATION;
          it.countText = '플리퍼 확장 중'; it.note = '6초 동안 플리퍼가 길어짐';
          it.seq = { kind: 'flipper', pattern: ['L', 'R'], lit: 2 };
          it.barFrac = Math.max(0, Math.min(1, it.timeLeft / N03_DURATION)); it.score = 2.6;
        } else {
          var w3 = tr || {};
          var used = w3.side ? 1 : 0;
          it.count = used; it.target = 2;
          if (used) {
            var other = w3.side === 'L' ? 'R' : 'L';
            it.countText = w3.side + ' 사용 완료 · ' + other + ' 대기';
            it.seq = { kind: 'flipper', pattern: [w3.side, other], lit: 1 };
            it.state = 'progress';
            it.timeLeft = Math.max(0, N03_USE_WINDOW - (t - w3.t)); it.timeTotal = N03_USE_WINDOW;
            it.barFrac = 0.5;
            it.score = 2 + 0.5 + 0.15 * (1 - it.timeLeft / N03_USE_WINDOW);
          } else {
            // v1.5.1: 순서 무관 — 0/2 는 L / R (양쪽 다음) 표시
            it.countText = 'L / R';
            it.seq = { kind: 'flipper', pattern: ['L', 'R'], lit: 0, both: true };
            it.barFrac = 0;
          }
          it.note = '5초 안에 왼쪽·오른쪽 플리퍼 한 번씩';
        }
        break;
      }
      case 'N04': {
        if (buf.n04Shield) {
          it.state = 'active'; it.countText = '구제권 1회 준비됨'; it.note = '공 빠짐 1번 살려 줌';
          it.barFrac = 1; it.score = 2.9;
        } else if (buf.n04Used) {
          it.state = 'spent'; it.countText = '사용 완료'; it.note = '이번 판 사용함 · 다음 판에 다시 충전';
          it.barFrac = 0; it.score = -0.5;
        } else {
          var r4 = n04Latest(tr, t);
          if (r4) {
            var other4 = r4.side === 'L' ? 'R' : 'L';
            it.state = 'progress'; it.count = 1; it.target = 2;
            it.countText = r4.side + ' 받기 완료 · ' + other4 + ' 대기';
            it.seq = { kind: 'flipper', pattern: [r4.side, other4], lit: 1 };
            it.note = '같은 공으로 반대쪽 플리퍼에도 받기';
            it.timeLeft = Math.max(0, N04_WINDOW - (t - r4.t)); it.timeTotal = N04_WINDOW;
            it.barFrac = 0.5;
            it.score = 2 + 0.5 + 0.15 * (1 - it.timeLeft / N04_WINDOW);
          } else {
            it.count = 0; it.target = 2;
            it.countText = 'L / R';
            it.seq = { kind: 'flipper', pattern: ['L', 'R'], lit: 0, both: true };
            it.note = '8초 안에 같은 공으로 왼쪽·오른쪽 받기';
            it.barFrac = 0;
          }
        }
        break;
      }
      case 'N05': {
        var a5 = winTimes(tr.times);
        it.count = a5.length; it.target = 4;
        it.countText = a5.length + ' / 4 HIT';
        it.note = '범퍼·타깃·막대 4번 맞히기';
        it.barFrac = a5.length / 4;
        if (a5.length) {
          it.state = 'progress'; it.timeLeft = Math.max(0, 5 - (t - a5[0].t));
          it.score = 2 + 1.0 * (a5.length / 4) + 0.15 * (1 - it.timeLeft / 5);
        }
        break;
      }
      case 'N06': {
        if (t < buf.slowUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.slowUntil - t); it.timeTotal = N06_DURATION;
          it.countText = '공 속도 −15%'; it.note = '4초 동안 감속';
          it.barFrac = Math.max(0, Math.min(1, it.timeLeft / N06_DURATION)); it.score = 2.5;
        } else {
          var d6 = distinctInWindow(tr.list, t, N06_WINDOW);
          it.count = d6.count; it.target = 3;
          it.countText = d6.count + ' / 3 OBJECT';
          it.note = '5초 안에 서로 다른 장치 3개';
          it.barFrac = d6.count / 3;
          if (d6.count) {
            it.state = 'progress';
            it.timeLeft = Math.max(0, N06_WINDOW - (t - d6.arr[0].t)); it.timeTotal = N06_WINDOW;
            it.score = 2 + 1.0 * (d6.count / 3) + 0.15 * (1 - it.timeLeft / N06_WINDOW);
          }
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
          it.note = '다음에 범퍼 치면 옆 범퍼 2개도 추가 득점';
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
      case 'S14': {
        if (buf.safetyBumperSpawned) {
          var s14Left = Math.max(0, (buf.safetyUntil || 0) - t);
          it.state = 'active';
          it.timeLeft = s14Left; it.timeTotal = S14_DURATION;
          it.countText = '안전 범퍼 ' + Math.max(0, Math.ceil(s14Left)) + 's';
          it.note = '아래 구멍 앞 안전 범퍼 · 끝나면 5번 다시';
          it.barFrac = Math.max(0, Math.min(1, s14Left / S14_DURATION));
          it.score = 2.45;
        } else {
          var h14 = (tr && tr.hits) || 0;
          it.count = h14; it.target = S14_NEED;
          it.countText = h14 + ' / ' + S14_NEED + ' HIT';
          it.note = '한 판에서 범퍼·타깃·막대 5번';
          it.barFrac = h14 / S14_NEED;
          if (h14) { it.state = 'progress'; it.score = 2 + 1.0 * (h14 / S14_NEED); }
        }
        break;
      }
      case 'S16': {
        if (buf.lastChance) {
          it.state = 'active'; it.countText = '자동 구제 1회 대기'; it.note = '이번 판 첫 번째 공 빠짐 자동 구출';
          it.barFrac = 1; it.score = 2.3;
        } else {
          it.state = 'spent'; it.countText = '사용 완료'; it.note = '다음 판 시작 때 다시 켜짐';
          it.barFrac = 0; it.score = -0.5;
        }
        break;
      }
      case 'S17': {
        var lastId = tr.lastId, lastT = tr.lastT || 0;
        if (buf.bountyTargetId) {
          it.state = 'active'; it.count = 2; it.target = 2;
          it.countText = buf.bountyTargetId + ' 명중 대기';
          it.note = '그 타깃에 현상금 — 다음에 맞히면 +1,200'; it.barFrac = 1; it.score = 2.8;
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
          it.note = '다음에 범퍼 치면 다른 범퍼 + 옆 타깃도 추가 득점';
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
          it.timeLeft = Math.max(0, R21_WINDOW - (t - tr.start)); it.timeTotal = R21_WINDOW;
          it.score = 2 + 1.0 * ((nx - 1) / 3) + 0.15 * (1 - it.timeLeft / R21_WINDOW);
        }
        break;
      }
      case 'L26': {
        if (t < buf.chaosUntil) {
          it.state = 'active'; it.timeLeft = Math.max(0, buf.chaosUntil - t); it.timeTotal = 8;
          it.countText = '×1.5 적용 중'; it.note = '칠 때마다 가까운 장치 1개 추가 작동';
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
          it.countText = '프리즘 적용 중'; it.note = '칠 때마다 가까운 타깃 1개 추가 득점 (보스 약점 HP −2)';
          it.barFrac = it.timeLeft / 8; it.score = 2.6;
        } else if (tr.awaitUntil > t) {
          it.state = 'active'; it.timeLeft = tr.awaitUntil - t; it.timeTotal = 8;
          it.countText = '타깃 명중 대기'; it.note = '8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 추가 득점';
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
    // v1.5.1: urgent 강조(남은 시간 ≤2s 또는 게이지 ≤25%) · CLEAR 초록 플래시 플래그
    if (it.state === 'progress' && it.timeLeft != null && it.timeLeft > 0) {
      it.urgent = it.timeLeft <= 2 || it.timeLeft <= 0.25 * (it.timeTotal || 99) ||
        (it.barFrac > 0 && it.barFrac <= 0.25);
    }
    // 쿨다운 중이고 살아 있는 활성 효과도 없으면 재발동 대기 표시 (spent 는 스테이지 내내 유지)
    if (it.state !== 'active' && it.state !== 'spent' && cdLeft > 0) return cdItem();
    it.clear = clearFlash;
    return it;
  }

  /* v1.5.2 ACTIVE CHALLENGE 정렬 규칙 — strict owned order
   *  · 보유 수(1~17개)와 무관하게 정렬 기준은 오직 effects.owned 획득순.
   *  · 진행/발동/CLEAR/쿨다운/재충전 상태가 바뀌어도 칩·행의 위치를 재정렬하지 않는다.
   *    상태는 각 행 내부의 색·게이지·카운트·타이머로만 표현한다.
   *  · 새 이펙트는 항상 owned 맨 뒤에 추가된다. 상세 노출은 앞 2개, 나머지는 more 로 축약. */
  function getChallengeHudList(run) {
    var st = run.effects;
    if (!st || !st.owned.length) return null;
    var shown = [];
    var total = st.owned.length;
    for (var i = 0; i < total && shown.length < 2; i++) {
      shown.push(challengeItem(run, st.owned[i]));
    }
    return { items: shown, more: Math.max(0, total - shown.length), total: total };
  }

  /* 보유 효과 전체 후보 중 1개 선택 — 진행 중·달성에 가까운 조건 우선 (v1.1 호환) */
  function getChallengeHud(run) {
    var list = getChallengeHudList(run);
    return list ? list.items[0] : null;
  }

  /* ---- v1.5 NEXT OBJECTIVE + TARGET LOCK 단일 상태 ------------------------- *
   *  상단 NEXT OBJECTIVE 한 줄 안내와 render.js 필드 TARGET LOCK 이 모두
   *  getObjective(run) 하나만 구독한다 (대표 목표·유효 대상·유형·진행도 동일).
   * ------------------------------------------------------------------------ */
  function objBlank() {
    return {
      kicker: 'NEXT OBJECTIVE', id: null, name: '', type: 'none', state: 'idle',
      text: '', detail: '', timeLeft: null, timeTotal: null, barFrac: 0, urgent: false,
      targets: { bumpers: {}, targets: {} }, flipper: null, clear: false,
      targetSource: null, sig: ''
    };
  }

  function flipperStates(pattern, lit) {
    var out = [];
    for (var i = 0; i < pattern.length; i++) out.push(i < lit ? 'done' : (i === lit ? 'next' : 'wait'));
    return out;
  }

  function setFlip(o, pattern, states, text) {
    o.type = 'flipper';
    o.flipper = { pattern: pattern.slice(), states: states.slice() };
    o.text = text;
  }

  function objectiveSig(o) {
    var tk = [];
    for (var b in o.targets.bumpers) if (Object.prototype.hasOwnProperty.call(o.targets.bumpers, b)) tk.push('b' + b + ':' + o.targets.bumpers[b].mode + ':' + (o.targets.bumpers[b].badge || ''));
    for (var t in o.targets.targets) if (Object.prototype.hasOwnProperty.call(o.targets.targets, t)) tk.push('t' + t + ':' + o.targets.targets[t].mode + ':' + (o.targets.targets[t].badge || '') + ':' + (o.targets.targets[t].num || '') + ':' + (o.targets.targets[t].seq ? 'seq' : ''));
    var fl = o.flipper ? o.flipper.pattern.join('') + '/' + o.flipper.states.join(',') : '';
    return [o.id, o.type, o.state, o.text, o.detail, tk.sort().join('|'), fl].join('~');
  }

  function fmtGoal(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function objectiveFor(run, it) {
    var o = objBlank();
    var st = run.effects, buf = st.buf, t = run.time, tr = st.tr[it.id] || {};
    var w = run.world, ts = (w.table.targets || []), bs = (w.table.bumpers || []);
    var id = it.id;
    o.id = id; o.name = it.name; o.state = it.state;
    function allBumpers() { for (var k = 0; k < bs.length; k++) o.targets.bumpers[k] = { mode: 'secondary' }; }
    function allTargets() { for (var k = 0; k < ts.length; k++) if ((ts[k].kind || 'target') !== 'boss') o.targets.targets[k] = { mode: 'secondary' }; }
    function remainingBumpers(win) {
      var d = distinctInWindow(tr.list, t, win);
      for (var k = 0; k < bs.length; k++) if (!d.keys[bs[k].id]) o.targets.bumpers[k] = { mode: 'secondary' };
    }
    function remainingTargets(win) {
      var d = win ? distinctInWindow(tr.list, t, win) : null;
      for (var k = 0; k < ts.length; k++) {
        var tg = ts[k];
        if ((tg.kind || 'target') === 'boss') continue;
        if (d ? !d.keys[tg.id] : !(st.game && st.game.distinctTargets[tg.id])) o.targets.targets[k] = { mode: 'secondary' };
      }
    }
    function targetIdxById(tid) { for (var k = 0; k < ts.length; k++) if (ts[k].id === tid) return k; return -1; }
    function targetIdxByNum(n) { for (var k = 0; k < ts.length; k++) if ((ts[k].kind || 'target') !== 'boss' && ts[k].num === n) return k; return -1; }

    switch (id) {
      case 'N01': {
        o.type = 'multi';
        if (buf.n01HitsLeft > 0) { o.text = '범퍼 강화 ' + buf.n01HitsLeft + '회 남음'; o.detail = buf.n01HitsLeft + '/3'; }
        else { o.text = '범퍼 3회 연속 타격'; o.detail = it.count + '/3'; }
        allBumpers();
        break;
      }
      case 'N02': {
        o.type = 'multi';
        if (buf.n02Ready) { o.text = '타깃 명중 → +300'; o.detail = '대기'; allTargets(); }
        else {
          var d2 = distinctInWindow(tr.list, t, N02_WINDOW);
          o.text = '서로 다른 타깃 2개 명중'; o.detail = d2.count + '/2';
          remainingTargets(N02_WINDOW);
        }
        break;
      }
      case 'N03': {
        if (t < buf.wideFlipUntil) {
          setFlip(o, ['L', 'R'], ['done', 'done'], '꽃잎 날개 확장 중');
          o.detail = Math.max(0, buf.wideFlipUntil - t).toFixed(1) + 's';
        } else if (tr.side) {
          var other3 = tr.side === 'L' ? 'R' : 'L';
          setFlip(o, [tr.side, other3], ['done', 'next'], (other3 === 'L' ? '왼쪽' : '오른쪽') + ' 플리퍼 누르기');
          o.detail = '1/2';
        } else {
          setFlip(o, ['L', 'R'], ['next', 'next'], '좌 · 우 플리퍼 각각 사용');
          o.detail = 'L / R';
        }
        break;
      }
      case 'N04': {
        if (buf.n04Shield) { o.type = 'none'; o.text = '공 빠짐 1번 살려 줌 준비'; o.detail = ''; }
        else if (buf.n04Used) { o.type = 'none'; o.text = '뿌리의 가호 사용 완료'; o.detail = ''; }
        else {
          var r4 = n04Latest(tr, t);
          if (r4) {
            var o4 = r4.side === 'L' ? 'R' : 'L';
            setFlip(o, [r4.side, o4], ['done', 'next'], (o4 === 'L' ? '왼쪽' : '오른쪽') + ' 플리퍼로 받아내기');
            o.detail = '1/2';
          } else {
            // v1.5.1: 순서 무관 — 0/2 는 양쪽 모두 다음(next) 노란 링 + L / R
            setFlip(o, ['L', 'R'], ['next', 'next'], '같은 공으로 좌 · 우 받아내기');
            o.detail = 'L / R';
          }
        }
        break;
      }
      case 'N05': o.type = 'none'; o.text = '범퍼·타깃·막대 4번 맞히기'; o.detail = it.count + '/4'; break;
      case 'N06': {
        if (t < buf.slowUntil) { o.type = 'none'; o.text = '달빛 정적 −15%'; o.detail = Math.max(0, buf.slowUntil - t).toFixed(1) + 's'; }
        else {
          o.type = 'multi';
          var d6 = distinctInWindow(tr.list, t, N06_WINDOW);
          o.text = '서로 다른 장치 3개 맞히기'; o.detail = d6.count + '/3';
          for (var b6 = 0; b6 < bs.length; b6++) if (!d6.keys[bs[b6].id]) o.targets.bumpers[b6] = { mode: 'secondary' };
          for (var t6 = 0; t6 < ts.length; t6++) if ((ts[t6].kind || 'target') !== 'boss' && !d6.keys[ts[t6].id]) o.targets.targets[t6] = { mode: 'secondary' };
        }
        break;
      }
      case 'N08': {
        if (st.game.n08Earned) { o.type = 'none'; o.text = '별씨앗 수집 달성 — 재화 +1'; o.detail = '3/3'; }
        else { o.type = 'multi'; o.text = '서로 다른 타깃 3개 명중'; o.detail = countKeys(st.game.distinctTargets) + '/3'; remainingTargets(0); }
        break;
      }
      case 'S11': {
        var mb = buf.multiBall || {};
        if (t < (mb.until || 0) && (mb.target || 0) >= 2) {
          setFlip(o, ['L', 'R', 'L'], ['done', 'done', 'done'], '쌍둥이 별씨앗 멀티볼');
          o.detail = Math.max(0, mb.until - t).toFixed(1) + 's';
        } else {
          var s11 = tr.seq || 0, pat11 = ['L', 'R', 'L'];
          setFlip(o, pat11, flipperStates(pat11, s11), s11 === 0 ? 'L → R → L 플리퍼' : ((pat11[s11] === 'L' ? '왼쪽' : '오른쪽') + ' 플리퍼 누르기'));
          o.detail = s11 + '/3';
        }
        break;
      }
      case 'S13': {
        o.type = 'multi';
        if (buf.s13Pending) { o.text = '다음 범퍼 명중 대기'; o.detail = '대기'; allBumpers(); }
        else { var d13 = distinctInWindow(tr.list, t, 6); o.text = '서로 다른 범퍼 3개 명중'; o.detail = d13.count + '/3'; remainingBumpers(6); }
        break;
      }
      case 'S14': {
        o.type = 'none';
        if (buf.safetyBumperSpawned) { o.text = '안전 범퍼 ' + Math.max(0, Math.ceil((buf.safetyUntil || 0) - t)) + 's'; o.detail = ''; }
        else { o.text = '범퍼·타깃·막대 5번 맞히기'; o.detail = ((tr && tr.hits) || 0) + '/5'; }
        break;
      }
      case 'S16': { o.type = 'none'; o.text = buf.lastChance ? '공 빠짐 1번 자동 구출 준비' : '자동 구출 사용 완료'; o.detail = ''; break; }
      case 'S17': {
        if (buf.bountyTargetId) {
          var bi = targetIdxById(buf.bountyTargetId);
          o.type = 'repeat'; o.text = '황금 열매 표식 명중'; o.detail = '+1,200';
          if (bi >= 0) o.targets.targets[bi] = { mode: 'strong', badge: '2/2' };
        } else if (tr.lastId && t - (tr.lastT || 0) <= 7) {
          var li = targetIdxById(tr.lastId);
          o.type = 'repeat'; o.text = '같은 타깃 한 번 더'; o.detail = '1/2';
          if (li >= 0) o.targets.targets[li] = { mode: 'strong', badge: '1/2' };
        } else { o.type = 'none'; o.text = '같은 타깃 2회 명중'; o.detail = '0/2'; }
        break;
      }
      case 'R19': {
        if (t < buf.globalMultUntil) { o.type = 'none'; o.text = '삼중 별씨앗 +30%'; o.detail = Math.max(0, buf.globalMultUntil - t).toFixed(1) + 's'; }
        else if (tr.awaitUntil > t) { o.type = 'multi'; o.text = '타깃 명중 → 멀티볼'; o.detail = '대기'; allTargets(); }
        else {
          var s19 = tr.seq || 0, pat19 = ['L', 'R', 'L'];
          setFlip(o, pat19, flipperStates(pat19, s19), s19 === 0 ? 'L → R → L 플리퍼' : ((pat19[s19] === 'L' ? '왼쪽' : '오른쪽') + ' 플리퍼 누르기'));
          o.detail = s19 + '/3';
        }
        break;
      }
      case 'R20': {
        o.type = 'multi';
        if (buf.r20Pending) { o.text = '다음 범퍼 명중 대기'; o.detail = '대기'; allBumpers(); }
        else { var d20 = distinctInWindow(tr.list, t, 4); o.text = '서로 다른 범퍼 3개 명중'; o.detail = d20.count + '/3'; remainingBumpers(4); }
        break;
      }
      case 'R21': {
        if (t < buf.targetMultUntil) { o.type = 'none'; o.text = '별열매 잭팟 ×3 점수'; o.detail = Math.max(0, buf.targetMultUntil - t).toFixed(1) + 's'; }
        else {
          var nx = tr.next > 1 ? tr.next : 1;
          var ti21 = targetIdxByNum(nx);
          o.type = 'seq'; o.text = '다음 타깃: ' + nx + '번'; o.detail = (nx - 1) + '/3';
          if (ti21 >= 0) o.targets.targets[ti21] = { mode: 'strong', num: String(nx) };
        }
        break;
      }
      case 'L26': {
        if (t < buf.chaosUntil) { o.type = 'none'; o.text = '별빛 순환 ×1.5'; o.detail = Math.max(0, buf.chaosUntil - t).toFixed(1) + 's'; }
        else {
          o.type = 'multi';
          var arr = inWindow(tr.list, t, 8), bset = {}, tset = {}, nb = 0, nt = 0;
          for (var k26 = 0; k26 < arr.length; k26++) {
            if (arr[k26].kind === 'b') { if (!bset[arr[k26].key]) { bset[arr[k26].key] = true; nb++; } }
            else if (!tset[arr[k26].key]) { tset[arr[k26].key] = true; nt++; }
          }
          o.text = '범퍼 2 + 타깃 2 명중'; o.detail = (Math.min(nb, 2) + Math.min(nt, 2)) + '/4';
          if (nb < 2) for (var b26 = 0; b26 < bs.length; b26++) if (!bset[bs[b26].id]) o.targets.bumpers[b26] = { mode: 'secondary' };
          if (nt < 2) for (var t26 = 0; t26 < ts.length; t26++) if ((ts[t26].kind || 'target') !== 'boss' && !tset[ts[t26].id]) o.targets.targets[t26] = { mode: 'secondary' };
        }
        break;
      }
      case 'L27': {
        if (t < buf.prismUntil) { o.type = 'none'; o.text = '프리즘 개화'; o.detail = Math.max(0, buf.prismUntil - t).toFixed(1) + 's'; }
        else if (tr.awaitUntil > t) { o.type = 'multi'; o.text = '타깃 명중 → 프리즘'; o.detail = '대기'; allTargets(); }
        else {
          var s27 = tr.seq || 0, pat27 = ['L', 'R', 'L', 'R'];
          setFlip(o, pat27, flipperStates(pat27, s27), s27 === 0 ? 'L → R → L → R 플리퍼' : ((pat27[s27] === 'L' ? '왼쪽' : '오른쪽') + ' 플리퍼 누르기'));
          o.detail = s27 + '/4';
        }
        break;
      }
    }
    o.timeLeft = it.timeLeft;
    o.timeTotal = it.timeTotal;
    if (o.timeLeft != null && o.timeTotal) o.barFrac = Math.max(0, Math.min(1, o.timeLeft / o.timeTotal));
    else if (it.barFrac != null) o.barFrac = it.barFrac;
    o.urgent = o.timeLeft != null && (o.timeLeft <= 2 || o.timeLeft <= 0.25 * (o.timeTotal || 99));
    return o;
  }

  function eliteObjective(run) {
    var o = objBlank();
    var ts = run.world.table.targets || [];
    o.id = 'ELITE_SEQ'; o.name = '정예 순차 타깃'; o.type = 'seq';
    o.state = run.seqNext > 1 ? 'progress' : 'idle';
    o.text = '다음 타깃: ' + run.seqNext + '번'; o.detail = (run.seqNext - 1) + '/3';
    o.barFrac = (run.seqNext - 1) / 3;
    for (var i = 0; i < ts.length; i++) {
      if ((ts[i].kind || 'target') !== 'boss' && ts[i].num === run.seqNext) o.targets.targets[i] = { mode: 'strong', num: String(run.seqNext), seq: true };
    }
    return o;
  }

  function addEliteFallback(run, o) {
    var ts = run.world.table.targets || [];
    for (var i = 0; i < ts.length; i++) {
      if ((ts[i].kind || 'target') !== 'boss' && ts[i].num === run.seqNext) {
        o.targets.targets[i] = { mode: 'secondary', num: String(run.seqNext), seq: true };
        o.targetSource = 'ELITE_SEQ';
        return;
      }
    }
  }

  function stageObjective(run) {
    var o = objBlank();
    var kind = run.stageKind;
    if (kind === 'elite') return eliteObjective(run);
    if (kind === 'boss') {
      o.id = 'STAGE'; o.name = '보스전'; o.type = 'multi'; o.state = 'progress';
      o.text = '보스 약점을 맞히기'; o.detail = run.bossHp + '/' + run.bossMaxHp;
      o.barFrac = run.bossMaxHp ? (1 - run.bossHp / run.bossMaxHp) : 0;
      var ts = run.world.table.targets || [];
      for (var i = 0; i < ts.length; i++) if (ts[i].kind === 'boss') o.targets.targets[i] = { mode: 'secondary' };
      return o;
    }
    o.id = 'STAGE'; o.name = '일반전'; o.type = 'none'; o.state = run.score > 0 ? 'progress' : 'idle';
    var pct = run.goal ? Math.min(100, Math.floor(run.score / run.goal * 100)) : 0;
    o.text = '목표 ' + fmtGoal(run.goal) + '점 돌파'; o.detail = pct + '%';
    o.barFrac = run.goal ? Math.min(1, run.score / run.goal) : 0;
    return o;
  }

  function buildObjective(run, skipClear) {
    var st = run.effects, t = run.time;
    var o;
    if (!skipClear && st.objClear && t < st.objClear.until) {
      o = objBlank();
      o.clear = true; o.type = 'clear'; o.id = st.objClear.id; o.name = st.objClear.name;
      o.state = 'active'; o.text = 'CLEAR · ' + st.objClear.name; o.detail = '';
      o.sig = 'clear~' + st.objClear.id;
      return o;
    }
    var items = [];
    for (var i = 0; i < st.owned.length; i++) items.push(challengeItem(run, st.owned[i]));
    items.sort(function (a, b) { return (b.score - a.score) || (st.owned.indexOf(a.id) - st.owned.indexOf(b.id)); });
    // 쿨다운 항목 제외한 최상위 후보
    var top = null;
    for (var j = 0; j < items.length; j++) { if (items[j].state !== 'cd') { top = items[j]; break; } }
    // 최소 노출 시간: 사소한 값 변화로 대표 목표가 바뀌지 않게 (만료 임박·달성 직전은 즉시 교체)
    var hold = st.objHold;
    if (top && hold && hold.id && hold.id !== top.id && t - hold.since < OBJ_HOLD_SEC) {
      var held = null;
      for (var k = 0; k < items.length; k++) if (items[k].id === hold.id) { held = items[k]; break; }
      if (held && held.state !== 'cd') {
        var urgentTop = top.timeLeft != null && (top.timeLeft <= 2 || top.timeLeft <= 0.25 * (top.timeTotal || 99));
        var oneAway = top.state === 'progress' && top.count === top.target - 1;
        var heldLive = held.state === 'progress' || held.state === 'active';
        if (!urgentTop && !oneAway && heldLive) top = held;
      }
    }
    if (top) {
      if (!hold || hold.id !== top.id) st.objHold = { id: top.id, since: t };
      o = objectiveFor(run, top);
    } else {
      st.objHold = null;
      o = stageObjective(run);
    }
    // 정예전: 효과 목표에 보드 타깃이 없으면 정예 순차 타깃을 보조 락온으로 표시
    var boardCount = countKeys(o.targets.bumpers) + countKeys(o.targets.targets);
    if (run.stageKind === 'elite' && o.id !== 'ELITE_SEQ' && boardCount === 0) addEliteFallback(run, o);
    if (boardCount > 0 && o.targetSource == null) o.targetSource = o.id;
    o.sig = objectiveSig(o);
    return o;
  }

  /* v1.5.1 보조 플리퍼 목표 힌트: 대표 목표가 플리퍼가 아니어도 보유한 플리퍼 조건 효과
   *  (쿨다운 아닌 것)가 요구하는 다음 플리퍼에 연한 노란 링을 띄우기 위한 계산. */
  function getFlipperHints(run) {
    var out = { L: false, R: false };
    if (!run || !run.effects || !run.effects.owned) return out;
    var st = run.effects, buf = st.buf, t = run.time;
    if (!st.ownedSet) return out;
    for (var i = 0; i < st.owned.length; i++) {
      var id = st.owned[i], tr = st.tr[id] || {};
      if (cooling(st, t, id)) continue;
      switch (id) {
        case 'N03':
          if (t < buf.wideFlipUntil) break;
          if (tr.side === 'L') out.R = true;
          else if (tr.side === 'R') out.L = true;
          else { out.L = true; out.R = true; }
          break;
        case 'N04':
          if (buf.n04Shield || buf.n04Used) break;
          var r4 = n04Latest(tr, t);
          if (r4) { if (r4.side === 'L') out.R = true; else out.L = true; }
          else { out.L = true; out.R = true; }
          break;
        case 'S11':
          if (t < buf.multiBall.until && buf.multiBall.target >= 2) break;
          out[SEQS.S11.pattern[tr.seq || 0] || 'L'] = true;
          break;
        case 'R19':
          if (t < buf.globalMultUntil || tr.awaitUntil > t) break;
          out[SEQS.R19.pattern[tr.seq || 0] || 'L'] = true;
          break;
        case 'L27':
          if (t < buf.prismUntil || tr.awaitUntil > t) break;
          out[SEQS.L27.pattern[tr.seq || 0] || 'L'] = true;
          break;
      }
    }
    return out;
  }

  /* 대표 목표 + 유효 대상 목록 단일 계산 — UI와 renderer(TARGET LOCK)가 같은 결과를 구독 */
  function getObjective(run) {
    if (!run || !run.world || !run.effects) return objBlank();
    var st = run.effects;
    var rev = st.objRev || 0;
    var c = run._objCache;
    if (c && c.rev === rev && c.time === run.time && c.game === run.stageKind) return c.val;
    var val = buildObjective(run);
    run._objCache = { rev: rev, time: run.time, game: run.stageKind, val: val };
    return val;
  }

  /* v1.1~v1.4 호환: 다음 목표 오브젝트(빨간 점) → v1.5 부터 TARGET LOCK 과 같은 단일 계산(buildObjective)을 구독한다.
   *  CLEAR 연출(0.6s) 중에도 진행 중인 다음 목표의 대상 목록을 그대로 돌려준다(기존 호출 호환). */
  function getNextTargets(run) {
    if (!run || !run.world || !run.effects) return { bumpers: {}, targets: {}, source: null };
    var o = buildObjective(run, true);
    var out = { bumpers: {}, targets: {}, source: o ? (o.targetSource || o.id) : null };
    if (o && o.targets) {
      for (var b in o.targets.bumpers) if (Object.prototype.hasOwnProperty.call(o.targets.bumpers, b)) out.bumpers[b] = true;
      for (var tg in o.targets.targets) if (Object.prototype.hasOwnProperty.call(o.targets.targets, tg)) out.targets[tg] = true;
    }
    return out;
  }

  root.PinballEffects = {
    EFFECTS: EFFECTS,
    DEF_BY_ID: DEF_BY_ID,
    GRADES: GRADES,
    GRADE_COOLDOWN: GRADE_COOLDOWN,
    defOf: defOf,
    SCOPE_TEXT: SCOPE_TEXT,
    scopeTextOf: scopeTextOf,
    shortOf: shortOf,
    createState: createState,
    addEffect: addEffect,
    resetForGame: resetForGame,
    consumeBumperBuff: consumeBumperBuff,
    consumeDrainSave: consumeDrainSave,
    getModifiers: getModifiers,
    onRealHit: onRealHit,
    onGameEnd: onGameEnd,
    getStatus: getStatus,
    getChallengeHud: getChallengeHud,
    getChallengeHudList: getChallengeHudList,
    getNextTargets: getNextTargets,
    getObjective: getObjective,
    getFlipperHints: getFlipperHints,
    WINDOWS: WINDOWS
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
