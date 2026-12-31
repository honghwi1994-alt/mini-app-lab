/* ============================================================================
 * ui.js — DOM HUD · 오버레이 화면(시작/결과/보상/일시정지/요약) · 배너 · 카드 선택
 * v1.6.0 STARFALL GARDEN: 시설 보상 화면 제거 · 일시정지에 시설 성장 레벨 요약 추가 · 스테이지 서사명
 * ----------------------------------------------------------------------------
 *  v1.3: 목표 % 바 0% 고정 버그 수정 · 진행 바 transform:scaleX/scaleY 전환 ·
 *        DOM 쓰기 직전 값 비교(setTxt/setScaleX/setClass) · 효과 칩 간결화+발동 펄스 ·
 *        보상 카드 키보드 포커스 API
 * ========================================================================== */
(function (root) {
  'use strict';

  var E = root.PinballEffects;
  var R = root.PinballRewards;
  var G = root.PinballGame;

  var $ = function (id) { return document.getElementById(id); };

  var U = {
    handlers: null,
    lastPhase: null,
    lastScore: -1,
    lastGoal: -1,
    lastObjScore: -1,
    lastObjGoal: -1,
    lastBalls: -1,
    lastBoss: -1,
    lastBossMax: -1,
    lastGameIndex: -1,
    lastPhaseKey: '',
    chipsKey: '',
    chipsAt: 0,
    chipEls: {},
    chipMode: '',
    lastAct: {},
    _actRef: null,
    _plungerV: -1,
    _plungerDown: null,
    rewardScreen: null,
    rewardFocus: -1,          // v1.5: 처음 열릴 때 포커스 없음(-1) — 모바일엔 순수 등급 색만 보이게
    dbg: { domWrites: 0 },
    bannerQueue: [],
    bannerBusy: false,
    bannerTimer: null
  };

  /* ---- 값이 바뀔 때만 DOM 쓰기 (v1.3 리플로우 최소화) ---- */
  function setTxt(el, v) {
    v = v == null ? '' : String(v);
    if (el._v !== v) { el._v = v; el.textContent = v; U.dbg.domWrites++; }
  }
  function setScaleX(el, frac) {
    var v = Math.round(Math.max(0, Math.min(1, frac || 0)) * 1000) / 1000;
    if (el._sx !== v) { el._sx = v; el.style.transform = 'scaleX(' + v + ')'; U.dbg.domWrites++; }
  }
  function setClass(el, cls, on) {
    on = !!on;
    var k = '_c_' + cls;
    if (el[k] !== on) { el[k] = on; el.classList.toggle(cls, on); U.dbg.domWrites++; }
  }
  function setAttr(el, name, val) {
    var k = '_a_' + name;
    if (el[k] !== val) { el[k] = val; el.setAttribute(name, val); U.dbg.domWrites++; }
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fmtTime(sec) {
    var s = Math.round(sec);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ── v1.7.0 최고 콤보 추적 (UI 전용 관찰 — game.js 무수정: run.combo 값을 읽어 런별 최댓값만 기억) ── */
  var comboMaxMap = (typeof WeakMap === 'function') ? new WeakMap() : null;
  function trackCombo(run) {
    if (!run || !run.combo) return;
    var m = 0;
    for (var k in run.combo) { var v = run.combo[k] | 0; if (v > m) m = v; }
    if (comboMaxMap) {
      var prev = comboMaxMap.get(run) || 0;
      if (m > prev) comboMaxMap.set(run, m);
    }
  }
  U.getMaxCombo = function (run) {
    if (!run) return 0;
    return comboMaxMap ? (comboMaxMap.get(run) || 0) : 0;
  };

  /* ── v1.5.2 점수 구성 원그래프(도넛) — 순수 Canvas 2D, 외부 라이브러리 없음 ── */
  var PIE_SIZE = 96;
  var PIE_DEF = [
    { key: 'base', label: '기본 점수', cls: 'base', color: '#C9A96E' },
    { key: 'effect', label: '✦ 이펙트 보너스', cls: 'effect', color: '#F3C052' },
    { key: 'synergy', label: '✧ 시너지 보너스', cls: 'synergy', color: '#3FE0C5' }
  ];

  /* 실제 수치 → 비율 구간(0..1) 모델. 항목 0 / 합계 0 이어도 NaN 없이 안전. */
  function pieModel(src) {
    src = src || {};
    var items = [], total = 0, i;
    for (i = 0; i < PIE_DEF.length; i++) {
      var v0 = Number(src[PIE_DEF[i].key]);
      if (!isFinite(v0) || v0 < 0) v0 = 0;
      total += v0;
    }
    var acc = 0, lastPos = -1;
    for (i = 0; i < PIE_DEF.length; i++) {
      var d = PIE_DEF[i], val = Number(src[d.key]);
      if (!isFinite(val) || val < 0) val = 0;
      var frac = total > 0 ? val / total : 0;
      var start = acc, end = acc;
      if (frac > 0) { acc += frac; end = acc; lastPos = i; }
      items.push({ key: d.key, label: d.label, cls: d.cls, color: d.color, value: val, frac: frac, start: start, end: end });
    }
    if (lastPos >= 0) items[lastPos].end = 1;
    return { total: total, items: items, empty: total <= 0 };
  }

  function drawPieCanvas(cv, model) {
    if (!cv || !model || typeof cv.getContext !== 'function') return false;
    var ctx = cv.getContext('2d');
    if (!ctx) return false;
    var dpr = Math.min((root.devicePixelRatio || 1), 2);
    var px = Math.round(PIE_SIZE * dpr);
    if (cv.width !== px) cv.width = px;
    if (cv.height !== px) cv.height = px;
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PIE_SIZE, PIE_SIZE);
    var cx = PIE_SIZE / 2, cy = PIE_SIZE / 2, r = 37, lw = 13;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(148,163,184,.18)'; ctx.stroke();
    if (!model.empty) {
      for (var i = 0; i < model.items.length; i++) {
        var it = model.items[i];
        if (!(it.value > 0) || !(it.end > it.start)) continue;
        ctx.beginPath();
        ctx.lineWidth = lw; ctx.strokeStyle = it.color;
        if (it.end - it.start >= 0.9999) ctx.arc(cx, cy, r, 0, Math.PI * 2);
        else ctx.arc(cx, cy, r, -Math.PI / 2 + it.start * Math.PI * 2, -Math.PI / 2 + it.end * Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = model.empty ? '#64748b' : '#f8fafc';
    ctx.font = '800 11px "JetBrains Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(model.empty ? '0' : fmt(model.total), cx, cy);
    return true;
  }

  function pieHtml(title, src) {
    var m = pieModel(src);
    var h = '<div class="ovSection">' + title + '</div><div class="pieBox">' +
      '<canvas class="pieCv" width="' + PIE_SIZE + '" height="' + PIE_SIZE + '" data-pie="1" data-base="' + m.items[0].value +
      '" data-effect="' + m.items[1].value + '" data-synergy="' + m.items[2].value + '" aria-label="' + esc(title) + ' 원그래프"></canvas>' +
      '<div class="pieLegend">';
    for (var i = 0; i < m.items.length; i++) {
      var it = m.items[i];
      h += '<div class="row"><span class="pLabel"><span class="sw ' + it.cls + '"></span>' + esc(it.label) + '</span><b>' +
        (it.key === 'base' ? '' : '+') + fmt(it.value) + '</b></div>';
    }
    h += '<div class="row pieTotal"><span class="pLabel">합계</span><b>' + fmt(m.total) + '</b></div>';
    return h + '</div></div>';
  }

  U.pieModel = pieModel;
  U.drawPieCanvas = drawPieCanvas;
  U.drawScorePies = function (container) {
    if (!container || !container.querySelectorAll) return 0;
    var cvs = container.querySelectorAll('canvas.pieCv');
    var n = 0;
    for (var i = 0; i < cvs.length; i++) {
      var cv = cvs[i];
      var src = {
        base: Number(cv.getAttribute('data-base')) || 0,
        effect: Number(cv.getAttribute('data-effect')) || 0,
        synergy: Number(cv.getAttribute('data-synergy')) || 0
      };
      if (drawPieCanvas(cv, pieModel(src))) n++;
    }
    return n;
  };

  function showScreen(id) {
    var ids = ['screenStart', 'screenResult', 'screenRewardEffect', 'screenSummary'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (ids[i] === id) el.classList.remove('hidden');
      else el.classList.add('hidden');
    }
  }

  U.init = function (handlers) {
    U.handlers = handlers;
    // v1.5.1 일시정지 버튼 · 오버레이 버튼 (포인터 이벤트가 플리퍼/발사로 새지 않게 stopPropagation)
    var bp = $('btnPause');
    if (bp) {
      bp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bp.addEventListener('click', function (ev) { ev.stopPropagation(); if (handlers.onPause) handlers.onPause(); });
    }
    var br = $('btnResume');
    if (br) br.addEventListener('click', function () { if (handlers.onResume) handlers.onResume(); });
    var bs = $('btnSound');
    if (bs) bs.addEventListener('click', function () { if (handlers.onToggleSound) { var on = handlers.onToggleSound(); U.setSoundState(on); } });
    // v1.6.x 성능 수치 계측기 토글 (기본 OFF — 일시정지 화면에서만 켜고 끈다)
    var bpt = $('btnPerfToggle');
    if (bpt) {
      bpt.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bpt.addEventListener('click', function (ev) { ev.stopPropagation(); if (handlers.onTogglePerf) handlers.onTogglePerf(); });
    }
    $('btnStart').addEventListener('click', function () { handlers.onStart(); });
    $('btnResultNext').addEventListener('click', function () { handlers.onAdvance(); });
    $('btnNewGame').addEventListener('click', function () { handlers.onNewGame(); });
    // v1.7.0 결과/요약 화면: 민트 [다시 도전] + 골드 [계속 / 로비로]
    var brr = $('btnResultRetry');
    if (brr) brr.addEventListener('click', function () { if (handlers.onNewGame) handlers.onNewGame(); });
    var bsl = $('btnSummaryLobby');
    if (bsl) bsl.addEventListener('click', function () { try { root.location.reload(); } catch (e) { /* noop */ } });
    // 카드 선택은 이벤트 위임
    $('rewardEffectBody').addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== this && !el.getAttribute('data-id')) el = el.parentNode;
      if (el && el !== this) handlers.onChooseEffect(el.getAttribute('data-id'));
    });
  };

  /* ---- 화면별 렌더 ------------------------------------------------------- */
  function renderResult(run) {
    var res = run.lastResult;
    if (!res) return;
    var maxCombo = U.getMaxCombo(run);
    $('resultKicker').textContent = res.cleared ? 'STAGE CLEAR' : 'GAME OVER';
    var t = $('resultTitle');
    t.textContent = res.label;
    t.className = 'resTitle ' + (res.cleared ? 'win' : 'fail');
    $('resultSub').textContent = res.cleared
      ? (res.game === 3 ? '보스를 쓰러뜨렸다!' : '목표 점수를 달성했다.')
      : '공을 모두 잃었다 — 다시 도전하자.';
    $('resultScore').textContent = fmt(res.score);
    $('resultStats').innerHTML = '최고 콤보 <b>×' + maxCombo + '</b> · 도달 스테이지 <b>' + res.game + ' / 3</b> · 남은 공 <b>' + res.ballsLeft + '</b>';

    var html = '<div class="statGrid">';
    html += '<div class="stat"><div class="k">남은 공</div><div class="v">' + res.ballsLeft + '</div></div>';
    html += '<div class="stat"><div class="k">플레이 시간</div><div class="v small">' + fmtTime(res.time) + '</div></div>';
    html += '<div class="stat"><div class="k">보너스 재화</div><div class="v">' + res.currency + '</div></div>';
    if (res.kind === 'boss') {
      html += '<div class="stat"><div class="k">보스 HP</div><div class="v small">' + res.bossHp + ' / ' + res.bossMaxHp + '</div></div>';
    }
    html += '</div>';

    // v1.5.2 점수 구성: 실제 비율 기반 도넛 원그래프 + 항목별 수치 · 합계 병기
    if (res.scoreSrc) {
      html += pieHtml('점수 구성', res.scoreSrc);
    }

    var act = res.activations || {}, any = false, li = '';
    for (var id in act) {
      if (!act[id]) continue;
      any = true;
      var def = E.defOf(id);
      li += '<li><span>✦ ' + esc(def ? def.name : '이펙트') + '</span><span class="rb">×' + act[id] + '</span></li>';
    }
    html += '<div class="ovSection">✦ 발동한 이펙트</div>' + (any ? '<ul class="resList">' + li + '</ul>'
      : '<div class="listBox"><div class="none">' + (res.effects.length ? '이번 게임에는 발동하지 않음' : '보유 이펙트 없음') + '</div></div>');

    var sp = res.synergyProcs || {}, total = 0, sli = '';
    for (var sid in sp) total += sp[sid];
    html += '<div class="ovSection">✦ 시너지 발동 횟수</div>';
    if (total === 0) html += '<div class="listBox"><div class="none">' + (res.effects.length < 2 ? '이펙트 2개 이상 보유 시 시너지가 열린다' : '시너지 발동 0회') + '</div></div>';
    else {
      for (var k in sp) {
        if (!sp[k]) continue;
        var sdef = root.PinballSynergy.byId[k];
        sli += '<li><span>✦ ' + esc(sdef ? sdef.name : '시너지') + '</span><span class="rb">×' + sp[k] + '</span></li>';
      }
      html += '<ul class="resList">' + sli + '</ul>';
    }

    html += '<div class="ovSection">✦ 보유 이펙트</div>';
    if (!res.effects.length) html += '<div class="listBox"><div class="none">없음</div></div>';
    else {
      var eli = '';
      for (var ei = 0; ei < res.effects.length; ei++) {
        var ed = E.defOf(res.effects[ei]);
        if (!ed) continue;
        eli += '<li><span>✦ ' + esc(ed.name) + ' <span class="rg">' + esc(gradeBadgeText(ed.grade)) + '</span></span></li>';
      }
      html += '<ul class="resList">' + eli + '</ul>';
    }

    $('resultBody').innerHTML = html;
    U.drawScorePies($('resultBody'));
    $('btnResultNext').textContent = res.cleared
      ? (res.game === 3 ? '런 요약 보기' : '다음: 이펙트 선택')
      : '런 요약 보기';
  }

  /* v1.7.0 각진 등급 태그 문구 — NORMAL / SPECIAL / RARE / LEGEND */
  function gradeBadgeText(grade) {
    return grade || '';
  }

  function renderRewardEffect(run) {
    var elite = run.rewardMode === 'elite';
    $('rewardEffectTitle').textContent = elite ? '✦ 정예 보상 ✦' : '✦ 이펙트 선택 ✦';
    $('rewardEffectSub').textContent = '3장 중 1장 선택';
    if ($('rewardOdds')) $('rewardOdds').textContent = elite
      ? '정예 보상 확률 · 레어 80% / 레전드 20%'
      : '보상 확률 · 55% / 30% / 13% / 2%';
    var html = '';
    var list = run.rewardChoices || [];
    for (var i = 0; i < list.length; i++) {
      var d = E.defOf(list[i]);
      if (!d) continue;
      // 실제 시너지 추천 — 컴팩트한 황금 별 태그 1줄
      var recs = (root.PinballSynergy && root.PinballSynergy.recommendFor) ? root.PinballSynergy.recommendFor(run, d.id) : [];
      var synHtml = '';
      if (recs.length) {
        synHtml = '<div class="cSyn">✦ 시너지 · ' + esc(recs[0].name) + ' — ' + esc(recs[0].reason) + '</div>';
      }
      // showTrigger:false(자동/단순 발동형)는 트리거 행을 숨기고 이펙트만 노출
      var trigRow = d.showTrigger
        ? '<div class="cardRow trigRow"><span class="lbl">트리거</span>' + esc(d.trigger) + '</div>'
        : '';
      html += '<button class="card" data-id="' + d.id + '" data-grade="' + d.grade + '" data-show-trigger="' + (d.showTrigger ? '1' : '0') + '">' +
        '<span class="cnr tl"></span><span class="cnr tr"></span><span class="cnr bl"></span><span class="cnr br"></span>' +
        '<div class="cArt"><canvas class="miniCv" width="183" height="117" data-kind="effect" data-id="' + d.id + '"></canvas></div>' +
        '<div class="cMain">' +
        '<div class="cTop"><span class="cardName">' + esc(d.name) + '</span><span class="gradeTag">' + esc(gradeBadgeText(d.grade)) + '</span></div>' +
        '<div class="cardFoot">' + esc(d.tag) + ' · 재발동 대기 ' + d.cooldown + '초</div>' +
        synHtml +
        '<div class="cRows">' + trigRow +
        '<div class="cardRow fxRow"><span class="lbl fx">이펙트</span>' + esc(d.effect) + '</div>' +
        '</div>' +
        '<div class="cSelect">✦ 선택 ✦</div>' +
        '</div>' +
        '</button>';
    }
    if (!list.length) html = '<div class="listBox none">받을 수 있는 이펙트가 없다.</div>';
    $('rewardEffectBody').innerHTML = html;
    U.resetRewardFocus('effect');
    if (root.PinballMiniCards) root.PinballMiniCards.start($('rewardEffectBody'));
  }

  function renderSummary(run) {
    var v = run.victory === true;
    var maxCombo = U.getMaxCombo(run);
    $('summaryKicker').textContent = v ? 'RUN CLEAR' : 'GAME OVER';
    var t = $('summaryTitle');
    t.textContent = v ? '정원의 밤 — 통과' : 'GAME OVER · 정원의 밤';
    t.className = 'resTitle ' + (v ? 'win' : 'fail');
    $('summarySub').textContent = v
      ? '일반전 · 정예전 · 보스전을 모두 통과했다.'
      : '도전을 마쳤다 — 다시 도전하자.';
    $('summaryScore').textContent = fmt(run.totalScore);
    var reached = run.gameLog ? run.gameLog.length : 0;
    $('summaryStats').innerHTML = '최고 콤보 <b>×' + maxCombo + '</b> · 도달 스테이지 <b>' + Math.min(3, reached) + ' / 3</b> · 보너스 재화 <b>' + run.currency + '</b>';

    var html = '';
    if (run.runScoreSrc) {
      html += pieHtml('점수 구성 (런 전체)', run.runScoreSrc);
    }

    html += '<div class="ovSection">✦ 게임별 기록</div><ul class="resList">';
    for (var i = 0; i < run.gameLog.length; i++) {
      var g = run.gameLog[i];
      html += '<li><span>✦ ' + esc(g.label) + ' <span class="rg ' + (g.cleared ? 'clearYes' : 'clearNo') + '">' +
        (g.cleared ? '클리어' : '실패') + ' · ' + fmtTime(g.time) + (g.kind === 'boss' ? ' · HP ' + g.bossHp : '') + '</span></span>' +
        '<span class="rb">' + fmt(g.score) + '</span></li>';
    }
    html += '</ul>';

    html += '<div class="ovSection">✦ 획득한 이펙트</div>';
    if (!run.effects.owned.length) html += '<div class="listBox"><div class="none">없음</div></div>';
    else {
      html += '<ul class="resList">' + run.effects.owned.map(function (id) {
        var d = E.defOf(id);
        if (!d) return '';
        return '<li><span>✦ ' + esc(d.name) + ' <span class="rg">' + esc(gradeBadgeText(d.grade)) + '</span></span><span class="rb">' + (run.effectTotals[id] || 0) + '회</span></li>';
      }).join('') + '</ul>';
    }

    html += '<div class="ovSection">✦ 시너지 총 발동</div>';
    var total = 0, rows = '';
    for (var sid in run.synergyTotals) {
      total += run.synergyTotals[sid];
      var sy = root.PinballSynergy.byId[sid];
      rows += '<li><span>✦ ' + esc(sy ? sy.name : '시너지') + '</span><span class="rb">×' + run.synergyTotals[sid] + '</span></li>';
    }
    if (!total) html += '<div class="listBox"><div class="none">없음</div></div>';
    else html += '<ul class="resList">' + rows + '</ul>';

    $('summaryBody').innerHTML = html;
    U.drawScorePies($('summaryBody'));
  }

  /* ---- HUD --------------------------------------------------------------- */
  function updateHud(run) {
    var info = G.STAGES[run.gameIndex] || G.STAGES[1];
    if (run.gameIndex !== U.lastGameIndex) {
      U.lastGameIndex = run.gameIndex;
      $('gameNo').textContent = info.label;
      $('gameNo').className = info.kind === 'elite' ? 'elite' : (info.kind === 'boss' ? 'boss' : '');
      $('gameName').textContent = info.name + (info.sub ? ' · ' + info.sub : '');
    }

    if (run.score !== U.lastScore) {
      U.lastScore = run.score;
      setTxt($('scoreVal'), fmt(run.score));
    }

    // 공 표시
    if (run.ballsLeft !== U.lastBalls) {
      U.lastBalls = run.ballsLeft;
      var dots = $('ballsLeft').children;
      for (var i = 0; i < dots.length; i++) dots[i].className = 'ballDot' + (i < run.ballsLeft ? '' : ' off');
    }

    // v1.5.1 보스전: 별도 BOSS HP 줄 제거 → 맨 위 진행 바 자리에 빨간 HP 바로 통합
    var isBoss = run.stageKind === 'boss';
    var objWrap = $('objWrap');
    setAttr(objWrap, 'data-boss', isBoss ? '1' : '0');
    var objBar = $('objBar');
    if (!isBoss) {
      if (run.score !== U.lastObjScore || run.goal !== U.lastObjGoal) {
        U.lastObjScore = run.score; U.lastObjGoal = run.goal;
        var pct = run.goal ? Math.min(100, run.score / run.goal * 100) : 0;
        setScaleX(objBar, pct / 100);
        setTxt($('objText'), '목표 ' + fmt(run.goal) + '점 · ' + Math.floor(pct) + '%');
        setTxt($('scoreGoal'), '/ ' + fmt(run.goal));
      }
    } else {
      setScaleX(objBar, run.bossMaxHp ? run.bossHp / run.bossMaxHp : 0);
      setTxt($('objText'), 'HP ' + run.bossHp + ' / ' + run.bossMaxHp);
      setTxt($('scoreGoal'), '');
    }

    // 효과 칩 (10Hz 상태 동기화 — 값이 바뀐 칩만 DOM 갱신)
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - U.chipsAt > 100) {
      U.chipsAt = now;
      U.syncChips(E.getStatus(run));
    }
    U.checkChipPulse(run);

    // v1.1 하단 HUD: ACTIVE CHALLENGE (CURRENT COMBO 상시 표시 없음)
    updateChallenge(run);

    // 배너
    if (run.banners.length) {
      for (var b = 0; b < run.banners.length; b++) U.enqueueBanner(run.banners[b]);
      run.banners.length = 0;
    }
    if (!U.bannerBusy && U.bannerQueue.length) {
      showNextBanner();
    }
  }

  /* ---- v1.3 상단 효과 칩: ID + 짧은 이름만 · 값이 바뀐 칩만 갱신 · 발동 펄스 ---- */
  U.syncChips = function (st) {
    var box = $('effectChips');
    if (!st || !st.length) {
      if (U.chipMode !== 'empty') {
        U.chipMode = 'empty';
        box.innerHTML = '<span class="chipEmpty">보유 이펙트 없음 — 클리어 후 카드 선택</span>';
        U.chipEls = {};
        U.dbg.domWrites++;
      }
      return;
    }
    if (U.chipMode !== 'chips') {
      U.chipMode = 'chips';
      box.innerHTML = '';
      U.chipEls = {};
      U.dbg.domWrites++;
    }
    var seen = {};
    for (var i = 0; i < st.length; i++) {
      var s = st[i];
      seen[s.id] = true;
      var el = U.chipEls[s.id];
      if (!el) {
        el = document.createElement('span');
        el.className = 'chip';
        el.setAttribute('data-id', s.id);
        el.setAttribute('data-grade', s.grade);
        var cdot = document.createElement('span'); cdot.className = 'cdot';
        var cn = document.createElement('span'); cn.className = 'cname'; cn.textContent = s.name;
        el.appendChild(cdot); el.appendChild(cn);
        U.chipEls[s.id] = el;
        box.appendChild(el);
        U.dbg.domWrites++;
      }
      setAttr(el, 'data-state', s.state);
    }
    for (var id in U.chipEls) {
      if (!seen[id]) {
        var old = U.chipEls[id];
        if (old.parentNode) old.parentNode.removeChild(old);
        delete U.chipEls[id];
        U.dbg.domWrites++;
      }
    }
  };

  /* 효과 발동(effectActivations 증가) 감지 → 해당 칩만 펄스/글로우 (Web Animations, 리플로우 없음) */
  U.checkChipPulse = function (run) {
    var gs = run.gameStats;
    if (!gs || !gs.effectActivations) return;
    if (U._actRef !== gs) { U._actRef = gs; U.lastAct = {}; }
    var act = gs.effectActivations;
    for (var id in act) {
      var n = act[id] || 0, prev = U.lastAct[id] || 0;
      if (n > prev) { U.lastAct[id] = n; U.pulseChip(id); }
      else if (n < prev) U.lastAct[id] = n;
    }
  };

  U.pulseChip = function (id) {
    var el = U.chipEls[id];
    if (!el) return false;
    if (typeof el.animate === 'function') {
      try {
        el._pulseAnim = el.animate([
          { transform: 'scale(1)', boxShadow: '0 0 0 rgba(253,224,71,0)' },
          { transform: 'scale(1.18)', boxShadow: '0 0 10px rgba(253,224,71,.95)', offset: 0.25 },
          { transform: 'scale(1)', boxShadow: '0 0 0 rgba(253,224,71,0)' }
        ], { duration: 640, easing: 'ease-out' });
      } catch (e) { /* noop */ }
    }
    setClass(el, 'firing', true);
    if (U._pulseTimer) clearTimeout(U._pulseTimer);
    U._pulseTimer = setTimeout(function () { setClass(el, 'firing', false); }, 640);
    return true;
  };

  /* ---- v1.3 보상 카드 키보드 포커스 (←/→ 이동 · Space/Enter 확정 · 숫자키 즉시 선택) ---- */
  function rewardCards() {
    var id = U.rewardScreen === 'effect' ? 'rewardEffectBody' : null;
    if (!id) return [];
    return Array.prototype.slice.call($(id).querySelectorAll('.card'));
  }
  function applyRewardFocus(scroll) {
    var cards = rewardCards();
    for (var i = 0; i < cards.length; i++) setClass(cards[i], 'kbdFocus', U.rewardFocus >= 0 && i === U.rewardFocus);
    if (scroll && U.rewardFocus >= 0 && cards[U.rewardFocus] && cards[U.rewardFocus].scrollIntoView) {
      try { cards[U.rewardFocus].scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ }
    }
  }
  U.resetRewardFocus = function (screen) {
    U.rewardScreen = screen;
    U.rewardFocus = -1;              // v1.5: 기본 금색 포커스 테두리 없음 — PC 방향키 입력 시에만 활성화
    applyRewardFocus(false);
  };
  U.moveRewardFocus = function (delta) {
    var cards = rewardCards();
    if (!cards.length) return false;
    if (U.rewardFocus < 0) U.rewardFocus = delta > 0 ? 0 : cards.length - 1;
    else U.rewardFocus = (U.rewardFocus + delta + cards.length) % cards.length;
    applyRewardFocus(true);
    return true;
  };
  U.getRewardFocusId = function () {
    if (U.rewardFocus < 0) return null;
    var c = rewardCards()[U.rewardFocus];
    return c ? c.getAttribute('data-id') : null;
  };
  U.getRewardIdAt = function (idx) {
    var c = rewardCards()[idx];
    return c ? c.getAttribute('data-id') : null;
  };
  U.getRewardFocusInfo = function () {
    var cards = rewardCards();
    var focused = 0;
    for (var i = 0; i < cards.length; i++) if (cards[i].classList.contains('kbdFocus')) focused++;
    return { screen: U.rewardScreen, focus: U.rewardFocus, count: cards.length, id: U.getRewardFocusId(), focused: focused };
  };

  /* ---- v1.2 하단 ACTIVE CHALLENGE 카드: 상세 최대 2개 + 나머지 '+N개 진행 중' 축약 ---- */
  var CH_IDS = [
    { item: 'chItem0', name: 'chName', id: 'chId', count: 'chCount', seq: 'chSeq', time: 'chTime', bar: 'chBar', note: 'chNote' },
    { item: 'chItemB', name: 'chNameB', id: 'chIdB', count: 'chCountB', seq: 'chSeqB', time: 'chTimeB', bar: 'chBarB', note: 'chNoteB' }
  ];
  function seqHtml(seq) {
    if (!seq) return '';
    var labels = seq.kind === 'flipper' ? seq.pattern : seq.nums;
    var both = !!(seq.both && seq.lit === 0);
    var html = '';
    for (var i = 0; i < labels.length; i++) {
      if (i) html += '<span class="arrow">' + (both ? '/' : '→') + '</span>';
      var cls, txt = String(labels[i]);
      if (both) cls = 'step both';
      else if (i < seq.lit) { cls = 'step done'; txt = txt + '✓'; }
      else if (i === seq.lit) cls = 'step next';
      else cls = 'step';
      html += '<span class="' + cls + '">' + esc(txt) + '</span>';
    }
    return html;
  }
  function updateChallenge(run) {
    var list = E.getChallengeHudList ? E.getChallengeHudList(run) : null;
    var card = $('chCard');
    var els = U._chEls;
    if (!els) {
      els = U._chEls = CH_IDS.map(function (c) {
        return { item: $(c.item), name: $(c.name), id: $(c.id), count: $(c.count), seq: $(c.seq), time: $(c.time), bar: $(c.bar), note: $(c.note) };
      });
    }
    var items = (list && list.items) ? list.items : [];
    var key = items.map(function (it) {
      var seqKey = it.seq ? (it.seq.kind + ':' + (it.seq.kind === 'flipper' ? it.seq.pattern.join('') : it.seq.nums.join('')) + ':' + it.seq.lit + ':' + (it.seq.both ? 'b' : '')) : '';
      return [it.id, it.state, it.clear ? 'CLEAR' : '', it.urgent ? 'URGENT' : '', it.countText, it.note, seqKey].join('|');
    }).join('##') + '#' + (list ? list.more : 'none');
    if (key !== U.chKey) {
      U.chKey = key;
      if (!items.length) {
        card.setAttribute('data-state', 'none');
        els[0].item.style.visibility = 'visible';
        els[0].item.setAttribute('data-state', 'none');
        els[0].name.textContent = '보유 이펙트 없음';
        els[0].id.textContent = '';
        els[0].count.textContent = '';
        els[0].seq.innerHTML = '';
        els[0].note.textContent = '클리어 후 이펙트를 고르면 트리거 조건이 여기 표시된다';
        els[1].item.style.visibility = 'hidden';
        $('chMore').textContent = '';
      } else {
        card.setAttribute('data-state', items[0].state);
        for (var k = 0; k < 2; k++) {
          var it = items[k], eEl = els[k];
          if (!it) { eEl.item.style.visibility = 'hidden'; continue; }
          eEl.item.style.visibility = 'visible';
          // v1.5.1: CLEAR 초록 플래시 · urgent 노랑/주황 강조를 ACTIVE CHALLENGE 항목으로 이동
          var effState = it.clear ? 'clear' : (it.urgent ? 'urgent' : it.state);
          eEl.item.setAttribute('data-state', effState);
          eEl.name.textContent = it.name;
          eEl.id.textContent = '';               // v1.5: ACTIVE CHALLENGE 는 한글 이름 중심 — 내부 ID 숨김
          eEl.count.textContent = it.clear ? 'CLEAR ✓' : (it.countText || '');
          eEl.note.textContent = it.note || '';
          eEl.seq.innerHTML = it.clear ? '' : seqHtml(it.seq);
        }
        $('chMore').textContent = list.more > 0 ? ('+ ' + list.more + '개 진행 중') : '';
      }
    }
    // 시간·게이지는 매 프레임 — 값이 바뀔 때만 DOM 반영 (변경 체크)
    for (var j = 0; j < 2; j++) {
      var it2 = items[j], el = els[j];
      if (!it2) { setTxt(el.time, ''); setScaleX(el.bar, 0); continue; }
      if (it2.clear) { setTxt(el.time, ''); setScaleX(el.bar, 1); continue; }
      setTxt(el.time, it2.timeLeft != null ? Math.max(0, it2.timeLeft).toFixed(1) + 's' : '');
      setScaleX(el.bar, it2.barFrac || 0);
    }
  }

  /* ---- 배너 큐: 우선순위(보스 > 시너지 > 효과)와 중복 방지 -------------- */
  var BANNER_PRIORITY = { save: 4, bossHit: 3, synergy: 2, effect: 1 };
  U.enqueueBanner = function (b) {
    var prio = BANNER_PRIORITY[b.kind] || 0;
    var key = (b.kind || '') + '|' + (b.text || '');
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (b.kind === 'save') {
      // v1.2 생존 구제는 발동 순간 즉시 보여준다 — 이전 EFFECT 배너·대기열을 밀어낸다
      U.bannerQueue.length = 0;
      U.lastBannerKey = null;
      if (U.bannerBusy) {
        if (U.bannerTimer) { clearTimeout(U.bannerTimer); U.bannerTimer = null; }
        $('banner').classList.remove('show');
        U.bannerBusy = false;
      }
    }
    if (U.lastBannerKey === key && now - (U.lastBannerShownAt || 0) < 500) return;
    for (var i = 0; i < U.bannerQueue.length; i++) {
      if (((U.bannerQueue[i].kind || '') + '|' + (U.bannerQueue[i].text || '')) === key) return;
    }
    b._prio = prio;
    var idx = U.bannerQueue.length;
    for (var j = 0; j < U.bannerQueue.length; j++) {
      if ((U.bannerQueue[j]._prio || 0) < prio) { idx = j; break; }
    }
    U.bannerQueue.splice(idx, 0, b);
    if (U.bannerQueue.length > 3) U.bannerQueue.length = 3;
  };

  function showNextBanner() {
    var b = U.bannerQueue.shift();
    if (!b) return;
    U.bannerBusy = true;
    var el = $('banner');
    if (b.kicker) {
      el.innerHTML = '<span class="bnrKick">' + esc(b.kicker) + '</span><span class="bnrMain">' + esc(b.text || '') + '</span>';
    } else {
      el.textContent = b.text || '';
    }
    el.setAttribute('data-kind', b.kind || 'effect');
    el.classList.add('show');
    U.lastBannerKey = (b.kind || '') + '|' + (b.text || '');
    U.lastBannerShownAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    U.bannerTimer = setTimeout(function () {
      el.classList.remove('show');
      U.bannerTimer = setTimeout(function () {
        U.bannerBusy = false;
        if (U.bannerQueue.length) showNextBanner();
      }, 120);
    }, 1150);
  }

  U.setPlungerCharge = function (v) {
    // v1.5: 하단 발사 버튼 제거 → DOM 없음. 차지량은 renderer 가 캔버스에 직접 게이지로 그린다.
    var f = Math.max(0, Math.min(1, v || 0));
    var q = Math.round(f * 1000) / 1000;
    if (U._plungerV !== q) { U._plungerV = q; }
  };

  U.setPaused = function (p) {
    $('pausedNote').classList.toggle('show', !!p);
  };

  /* ---- v1.5.1 일시정지 오버레이: 보유 효과(미니 캔버스 2.1초 루프) + v1.6.0 시설 성장 레벨 요약 + 소리 ON/OFF ---- */
  U.setSoundState = function (on) {
    var b = $('btnSound');
    if (!b) return;
    b.setAttribute('data-on', on ? 'true' : 'false');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '소리 ON' : '소리 OFF';
  };
  U.setPerfState = function (on) {
    var b = $('btnPerfToggle');
    if (!b) return;
    b.setAttribute('data-on', on ? 'true' : 'false');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '성능 수치: ON' : '성능 수치: OFF';
  };
  U.showPause = function (run) {
    var body = $('pauseBody');
    var html = '';
    var own = (run.effects && run.effects.owned) ? run.effects.owned : [];
    html += '<div class="ovSection">보유 이펙트 (' + own.length + ')</div>';
    if (!own.length) html += '<div class="pauseNone">아직 보유한 이펙트가 없다 — 게임을 클리어하면 이펙트 카드를 고른다.</div>';
    else {
      for (var i = 0; i < own.length; i++) {
        var d = E.defOf(own[i]);
        if (!d) continue;
        html += '<div class="pauseItem" data-grade="' + d.grade + '">' +
          '<div class="pArt"><canvas class="miniCv" width="183" height="117" data-kind="effect" data-id="' + d.id + '"></canvas></div>' +
          '<div class="pText"><div class="pName">' + esc(d.name) + '<span class="pGrade">' + esc(gradeBadgeText(d.grade)) + '</span></div>' +
          '<div class="pDesc">' + esc(d.effect) + '</div></div></div>';
      }
    }
    // v1.6.0 시설 성장 요약 (선택 보상 없음 — 실제 적중 누적 레벨·다음 배율 안내)
    var FC = root.PinballCollision;
    if (FC && FC.FACILITY_META && run.facilityGrowth) {
      html += '<div class="ovSection">시설 성장</div><div class="listBox">';
      var fkinds = FC.FACILITY_KINDS || ['bumper', 'target', 'sling'];
      for (var j = 0; j < fkinds.length; j++) {
        var fk = fkinds[j], fm = FC.FACILITY_META[fk], fg = run.facilityGrowth[fk] || { hits: 0, lv: 1 };
        var next = FC.nextThreshold ? FC.nextThreshold(fk, fg.lv) : 0;
        var multNow = FC.FACILITY_LV_MULT[fg.lv] || 1;
        var prog = fg.lv >= 3 ? '최고 Lv.3' : (fg.hits + '/' + next + '회 → Lv.' + (fg.lv + 1));
        html += '<div class="row"><span>' + esc(fm.name) + ' <span style="color:#64748b">' + esc(fm.obj) + '</span></span><b>Lv.' + fg.lv + ' ×' + multNow.toFixed(1) + ' · ' + esc(prog) + '</b></div>';
      }
      html += '</div>';
    }
    body.innerHTML = html;
    var on = true;
    try {
      if (root.PinballApp && root.PinballApp.audio && root.PinballApp.audio.isEnabled) on = root.PinballApp.audio.isEnabled();
    } catch (e) { on = true; }
    U.setSoundState(on);
    var pon = false;
    try { if (root.PinballPerf && root.PinballPerf.isOn) pon = root.PinballPerf.isOn(); } catch (e) { pon = false; }
    U.setPerfState(pon);
    $('screenPause').classList.remove('hidden');
    if (root.PinballMiniCards) root.PinballMiniCards.start(body);
  };
  U.hidePause = function () {
    var sp = $('screenPause');
    if (sp) sp.classList.add('hidden');
    var body = $('pauseBody');
    if (body) body.innerHTML = '';
    if (root.PinballMiniCards) root.PinballMiniCards.stopAll();
  };

  U.update = function (run) {
    trackCombo(run);
    var phase = run.phase;
    var key = phase + ':' + run.gameIndex + ':' + (run.lastResult ? run.lastResult.game + ':' + run.lastResult.cleared : '');
    if (key !== U.lastPhaseKey) {
      U.lastPhaseKey = key;
      document.getElementById('app').setAttribute('data-phase', phase);
      // v1.5.1: 화면이 바뀌면 미니 캔버스 rAF 루프를 반드시 정지 (플레이 중 렉 0)
      if (root.PinballMiniCards) root.PinballMiniCards.stopAll();
      if (phase === 'intro') { U.rewardScreen = null; showScreen('screenStart'); }
      else if (phase === 'playing') { U.rewardScreen = null; showScreen(''); U.lastScore = -1; U.lastObjScore = -1; U.lastObjGoal = -1; U.lastBalls = -1; U.lastBoss = -1; U.lastGoal = -1; }
      else if (phase === 'result') { U.rewardScreen = null; renderResult(run); showScreen('screenResult'); }
      else if (phase === 'rewardEffect') { renderRewardEffect(run); showScreen('screenRewardEffect'); }
      else if (phase === 'summary') { U.rewardScreen = null; renderSummary(run); showScreen('screenSummary'); }
    }
    updateHud(run);
  };

  root.PinballUI = U;

})(typeof globalThis !== 'undefined' ? globalThis : this);
