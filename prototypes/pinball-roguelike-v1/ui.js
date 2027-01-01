/* ============================================================================
 * ui.js — STARFALL GARDEN v2.0 화면 렌더 (타이틀 · 경로 지도 · 상점 · 이벤트 · 클리어 · 카드 선택 · 종료)
 * ----------------------------------------------------------------------------
 *  · 장면(Scene): 400×800 world 박스(.sceneBox)에 메뉴 배경 PNG + world 좌표 DOM —
 *    fitScenes() 가 화면 비율에 맞춰 cover 스케일(translate(-50%,-50%) scale(s))을 적용.
 *  · 플레이 HUD(#hud · #chCard)는 v1.9.0 그대로 — 값이 바뀔 때만 DOM 쓰기.
 *  · 카드 선택(#screenReward)은 v1.8.0 ref5 카드 + HD 미니루프(minicards.js) 재사용.
 * ========================================================================== */
(function (root) {
  'use strict';

  var E = root.PinballEffects;
  var R = root.PinballRewards;
  var G = root.PinballGame;
  function D() { return root.PinballV2Data; }

  var $ = function (id) { return document.getElementById(id); };

  var U = {
    handlers: null,
    lastPhase: null,
    lastScore: -1, lastGoal: -1, lastObjScore: -1, lastObjGoal: -1,
    lastBalls: -1, lastGameIndex: -1, lastPhaseKey: '',
    chipsKey: '', chipsAt: 0, chipEls: {}, chipMode: '', lastAct: {}, _actRef: null,
    _plungerV: -1,
    rewardScreen: null, rewardFocus: -1,
    dbg: { domWrites: 0 },
    bannerQueue: [], bannerBusy: false, bannerTimer: null,
    sceneKey: ''
  };

  /* ---- 값이 바뀔 때만 DOM 쓰기 ---- */
  function setTxt(el, v) {
    if (!el) return;
    v = v == null ? '' : String(v);
    if (el._v !== v) { el._v = v; el.textContent = v; U.dbg.domWrites++; }
  }
  function setScaleX(el, frac) {
    if (!el) return;
    var v = Math.round(Math.max(0, Math.min(1, frac || 0)) * 1000) / 1000;
    if (el._sx !== v) { el._sx = v; el.style.transform = 'scaleX(' + v + ')'; U.dbg.domWrites++; }
  }
  function setClass(el, cls, on) {
    if (!el) return;
    on = !!on;
    var k = '_c_' + cls;
    if (el[k] !== on) { el[k] = on; el.classList.toggle(cls, on); U.dbg.domWrites++; }
  }
  function setAttr(el, name, val) {
    if (!el) return;
    var k = '_a_' + name;
    if (el[k] !== val) { el[k] = val; el.setAttribute(name, val); U.dbg.domWrites++; }
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
  }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtTime(sec) {
    var s = Math.round(sec); var m = Math.floor(s / 60); s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function gradeBadgeText(g) { return g || ''; }

  /* ── 최고 콤보 추적 ── */
  var comboMaxMap = (typeof WeakMap === 'function') ? new WeakMap() : null;
  function trackCombo(run) {
    if (!run || !run.combo) return;
    var m = 0;
    for (var k in run.combo) { var v = run.combo[k] | 0; if (v > m) m = v; }
    if (comboMaxMap && m > (comboMaxMap.get(run) || 0)) comboMaxMap.set(run, m);
  }
  U.getMaxCombo = function (run) { return (!run || !comboMaxMap) ? 0 : (comboMaxMap.get(run) || 0); };

  /* ── 도넛 그래프 (순수 Canvas) ── */
  var PIE_DEF = [
    { key: 'base', label: '기본 점수', cls: 'base', color: '#C9A96E' },
    { key: 'effect', label: '✦ 조합 보너스', cls: 'effect', color: '#F3C052' },
    { key: 'synergy', label: '✧ 시너지 보너스', cls: 'synergy', color: '#3FE0C5' }
  ];
  function pieModel(src) {
    src = src || {};
    var items = [], total = 0, i;
    for (i = 0; i < PIE_DEF.length; i++) {
      var v0 = Number(src[PIE_DEF[i].key]); if (!isFinite(v0) || v0 < 0) v0 = 0; total += v0;
    }
    var acc = 0, lastPos = -1;
    for (i = 0; i < PIE_DEF.length; i++) {
      var d = PIE_DEF[i], val = Number(src[d.key]); if (!isFinite(val) || val < 0) val = 0;
      var frac = total > 0 ? val / total : 0;
      var start = acc, end = acc;
      if (frac > 0) { acc += frac; end = acc; lastPos = i; }
      items.push({ key: d.key, label: d.label, cls: d.cls, color: d.color, value: val, frac: frac, start: start, end: end });
    }
    if (lastPos >= 0) items[lastPos].end = 1;
    return { total: total, items: items, empty: total <= 0 };
  }
  function drawPieCanvas(cv, model, size) {
    if (!cv || !model || typeof cv.getContext !== 'function') return false;
    var ctx = cv.getContext('2d'); if (!ctx) return false;
    size = size || 96;
    var dpr = Math.min((root.devicePixelRatio || 1), 2);
    var px = Math.round(size * dpr);
    if (cv.width !== px) cv.width = px;
    if (cv.height !== px) cv.height = px;
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    var cx = size / 2, cy = size / 2, r = size * 0.385, lw = size * 0.135;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(148,163,184,.18)'; ctx.stroke();
    if (!model.empty) {
      for (var i = 0; i < model.items.length; i++) {
        var it = model.items[i];
        if (!(it.value > 0) || !(it.end > it.start)) continue;
        ctx.beginPath(); ctx.lineWidth = lw; ctx.strokeStyle = it.color;
        if (it.end - it.start >= 0.9999) ctx.arc(cx, cy, r, 0, Math.PI * 2);
        else ctx.arc(cx, cy, r, -Math.PI / 2 + it.start * Math.PI * 2, -Math.PI / 2 + it.end * Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = model.empty ? '#64748b' : '#f8fafc';
    ctx.font = '900 ' + Math.round(size * 0.13) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(model.empty ? '0' : fmt(model.total), cx, cy);
    return true;
  }
  U.pieModel = pieModel; U.drawPieCanvas = drawPieCanvas;

  /* ── 장면(Scene) contain 스케일 (v2.1.3: 450×800 = 9:16) ──
   * 450×800 월드를 피클 상·하단 크롬을 제외한 가용 영역(safe-area inset 반영) 안에 통째로 넣는다.
   * 배경 5종(900×1600 = 9:16)이 좌우 잘림 없이 월드에 1:1로 채워지고, 오버레이는 배경 표시 영역 안에 정렬된다. */
  var insetProbe = null;
  function safeInsets() {
    if (typeof document === 'undefined' || !document.createElement) return { top: 0, bottom: 0 };
    if (!insetProbe || !insetProbe.parentNode) {
      insetProbe = document.createElement('div');
      insetProbe.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
      (document.body || document.documentElement).appendChild(insetProbe);
    }
    var cs = null;
    try { cs = root.getComputedStyle ? root.getComputedStyle(insetProbe) : null; } catch (e) { cs = null; }
    return { top: cs ? (parseFloat(cs.paddingTop) || 0) : 0, bottom: cs ? (parseFloat(cs.paddingBottom) || 0) : 0 };
  }
  U.fitScenes = function () {
    var w = root.innerWidth || 390, h = root.innerHeight || 844;
    var ins = safeInsets();
    var availH = Math.max(200, h - ins.top - ins.bottom);
    var s = Math.min(w / 450, availH / 800);
    var y = ins.top + Math.max(0, (availH - 800 * s) / 2);
    var boxes = document.querySelectorAll('.sceneBox');
    var tr = 'translate(-50%, ' + y.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
    for (var i = 0; i < boxes.length; i++) {
      if (boxes[i]._tr !== tr) { boxes[i].style.transform = tr; boxes[i]._tr = tr; }
    }
    U._sceneScale = s; U._sceneY = y;
  };
  if (root.addEventListener) root.addEventListener('resize', function () { U.fitScenes(); });

  /* ==========================================================================
   * init — 이벤트 위임 연결
   * ======================================================================== */
  function on(id, ev, fn) { var el = $(id); if (el) el.addEventListener(ev, fn); }

  U.init = function (handlers) {
    U.handlers = handlers;
    U.fitScenes();
    /* HUD · 일시정지 */
    var bp = $('btnPause');
    if (bp) {
      bp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bp.addEventListener('click', function (ev) { ev.stopPropagation(); if (handlers.onPause) handlers.onPause(); });
    }
    on('btnResume', 'click', function () { if (handlers.onResume) handlers.onResume(); });
    on('btnSound', 'click', function () { if (handlers.onToggleSound) { var on2 = handlers.onToggleSound(); U.setSoundState(on2); } });
    var bpt = $('btnPerfToggle');
    if (bpt) {
      bpt.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bpt.addEventListener('click', function (ev) { ev.stopPropagation(); if (handlers.onTogglePerf) handlers.onTogglePerf(); });
    }
    /* 타이틀 */
    on('btnPlay', 'click', function () { if (handlers.onStart) handlers.onStart(); });
    on('btnContinue', 'click', function () { if (handlers.onContinue) handlers.onContinue(); });
    on('btnRecords', 'click', function () { var p = $('recordsPanel'); if (p) p.classList.toggle('hidden'); });
    on('btnRecordsClose', 'click', function () { var p = $('recordsPanel'); if (p) p.classList.add('hidden'); });
    on('btnTitleSound', 'click', function () { if (handlers.onToggleSound) handlers.onToggleSound(); U.refreshTitle(); });
    /* 경로 지도 (위임) */
    var mc = $('mapChoices');
    if (mc) mc.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-pick]') : null;
      if (!b) return;
      var pick = b.getAttribute('data-pick');
      if (pick === 'boss') { if (handlers.onPickBoss) handlers.onPickBoss(); return; }
      var parts = pick.split('-');
      if (handlers.onPickNode) handlers.onPickNode(parseInt(parts[0], 10), parseInt(parts[1], 10));
    });
    /* 상점 (위임) */
    var ss = $('shopSlots');
    if (ss) ss.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-buy]') : null;
      if (!b) return;
      if (handlers.onShopBuy) handlers.onShopBuy(parseInt(b.getAttribute('data-buy'), 10));
    });
    on('shopReroll', 'click', function () { if (handlers.onShopReroll) handlers.onShopReroll(); });
    on('shopLeave', 'click', function () { if (handlers.onShopLeave) handlers.onShopLeave(); });
    /* 이벤트 (위임) */
    var ec = $('evChoices');
    if (ec) ec.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-choice]') : null;
      if (!b || b.classList.contains('dim')) return;
      if (handlers.onEventChoose) handlers.onEventChoose(parseInt(b.getAttribute('data-choice'), 10));
    });
    var er = $('evResult');
    if (er) er.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('#btnEvContinue') : null;
      if (b && handlers.onEventContinue) handlers.onEventContinue();
    });
    /* 클리어 */
    on('btnClearNext', 'click', function () { if (handlers.onClearNext) handlers.onClearNext(); });
    /* 카드 선택 (위임) */
    var rb = $('rewardEffectBody');
    if (rb) rb.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== this && !el.getAttribute('data-id')) el = el.parentNode;
      if (el && el !== this && handlers.onChooseReward) handlers.onChooseReward(el.getAttribute('data-id'));
    });
    /* 종료 화면 */
    on('btnEndTitle', 'click', function () { if (handlers.onEndTitle) handlers.onEndTitle(); });
    on('btnEndRetry', 'click', function () { if (handlers.onEndRetry) handlers.onEndRetry(); });
    /* v2.1.5 하단 마이크로 칩(탭 → 상세 팝업) · 도감 버튼 · 도감 닫기 */
    for (var ci = 0; ci < 2; ci++) {
      (function (idx) {
        var chip = $('mchip' + idx);
        if (!chip) return;
        chip.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
        chip.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (U.isChipDetailOpen() && U._chipPopIdx === idx) { U.hideChipDetail(); return; }
          U.showChipDetail(idx);
        });
      })(ci);
    }
    var cpc = $('chipPopClose');
    if (cpc) { cpc.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }); cpc.addEventListener('click', function (ev) { ev.stopPropagation(); U.hideChipDetail(); }); }
    var cp = $('chipPop');
    if (cp) cp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    var bc = $('btnCodex');
    if (bc) {
      bc.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bc.addEventListener('click', function (ev) { ev.stopPropagation(); U.openCodex(); });
    }
    var cc = $('btnCodexClose');
    if (cc) { cc.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }); cc.addEventListener('click', function (ev) { ev.stopPropagation(); U.closeCodex(); }); }
    var cx = $('screenCodex');
    if (cx) cx.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
  };

  /* ==========================================================================
   * 장면 표시 전환
   * ======================================================================== */
  var SCENES = ['scTitle', 'scMap', 'scShop', 'scEvent', 'scClear'];
  var SCENE_OF_PHASE = { title: 'scTitle', map: 'scMap', shop: 'scShop', event: 'scEvent', clear: 'scClear' };
  function showScene(id) {
    for (var i = 0; i < SCENES.length; i++) {
      var el = $(SCENES[i]); if (!el) continue;
      if (SCENES[i] === id) el.classList.remove('hidden'); else el.classList.add('hidden');
    }
  }
  function showOverlay(id) {
    var ids = ['screenReward', 'screenEnd'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]); if (!el) continue;
      if (ids[i] === id) el.classList.remove('hidden'); else el.classList.add('hidden');
    }
  }

  /* ==========================================================================
   * 타이틀
   * ======================================================================== */
  U.refreshTitle = function () {
    var best = {};
    try { best = G.getBest(); } catch (e) { best = {}; }
    setTxt($('titleBest'), fmt(best.score || 0));
    var btn = $('btnContinue'), sub = $('continueSub');
    var save = null;
    try { save = G.hasSave() ? G.loadSave() : null; } catch (e) { save = null; }
    if (btn) {
      if (save) {
        btn.classList.remove('dim');
        btn.classList.add('col');
        btn.innerHTML = '<span class="sub">▶ 이어하기</span><span>PHASE ' + (save.phaseNo || 1) + ' · ' + (save.seg || 0) + '/6구간</span>';
      } else {
        btn.classList.add('dim'); btn.classList.add('col');
        btn.innerHTML = '<span class="sub">☾ 이어하기</span><span>저장된 런 없음</span>';
      }
    }
    var snd = $('btnTitleSound');
    if (snd) {
      var on = true;
      try { if (root.PinballApp && root.PinballApp.audio && root.PinballApp.audio.isEnabled) on = root.PinballApp.audio.isEnabled(); } catch (e) { on = true; }
      setTxt(snd, on ? '♪ 소리 ON' : '♪ 소리 OFF');
    }
    var rb = $('recordsBody');
    if (rb) {
      rb.innerHTML =
        '<div class="rRow"><span>최고 점수</span><b>' + fmt(best.score || 0) + '</b></div>' +
        '<div class="rRow"><span>최고 도달 Phase</span><b>' + (best.phase || 0) + ' / ' + D().maxPhases() + '</b></div>' +
        '<div class="rRow"><span>런 클리어</span><b>' + (best.cleared ? '달성' : '—') + '</b></div>' +
        '<div class="rRow"><span>도전 횟수</span><b>' + (best.runs || 0) + '</b></div>';
    }
  };

  /* ==========================================================================
   * 경로 지도
   * ======================================================================== */
  /* v2.1.3: 450×800 세계 기준 지도 좌표 — #mapEdges 캔버스 426×500 (left 12 · top 58) */
  var MAP_NODE_X = [142, 308];
  var MAP_ROW_Y = [432, 368, 304, 240, 176];
  var MAP_BOSS_Y = 112, MAP_START_Y = 502;
  var MAP_PANEL_X = 12, MAP_PANEL_Y = 58;   // #mapEdges 캔버스 좌표계 기준 (426x500)
  /* v2.1.3: 보스 엠블럼 — 해골 기호 제거, 별꽃/다이아몬드(#F3C052 + #FFFDF5). 정예 왕관(♛)과 구분 */
  var BOSS_EMBLEM_SVG = '<svg class="bossEmblem" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0.5 L12.3 7.7 L19.5 10 L12.3 12.3 L10 19.5 L7.7 12.3 L0.5 10 L7.7 7.7 Z" fill="#F3C052"/><path d="M10 4.4 L11.4 8.6 L15.6 10 L11.4 11.4 L10 15.6 L8.6 11.4 L4.4 10 L8.6 8.6 Z" fill="#FFFDF5"/></svg>';

  function takenColForRow(run, row) {
    var v = run.visited || [];
    for (var i = v.length - 1; i >= 0; i--) {
      if (v[i].phase === run.phaseNo && v[i].seg === row) {
        var t = v[i].type;
        var r = run.route.rows[row - 1];
        if (r[0].type === t) return 0;
        if (r[1].type === t) return 1;
        return -1;       // 상점/이벤트처럼 경로와 무관한 기록
      }
    }
    return -1;
  }

  function drawMapEdges(run) {
    var cv = $('mapEdges'); if (!cv) return;
    var ctx = cv.getContext('2d'); if (!ctx) return;
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    var seg = run.seg;
    function pt(x, y) { return { x: x - MAP_PANEL_X, y: y - MAP_PANEL_Y }; }
    function line(a, b, style, w, dash) {
      ctx.save();
      ctx.strokeStyle = style; ctx.lineWidth = w;
      if (dash && ctx.setLineDash) ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
    /* v2.1.4 경로선 위계 — 지나간 경로는 어둡게 가라앉히고, 현재 선택 가능한 분기선만 밝게 강조 */
    var PASSED = 'rgba(84,100,122,.38)', FAINT = 'rgba(110,126,148,.20)';
    var NOW_MINT = 'rgba(63,224,197,.90)', NOW_GOLD = 'rgba(243,192,82,.92)';
    var start = pt(225, MAP_START_Y);
    var takenRow1 = takenColForRow(run, 1);
    // start → row1
    for (var c = 0; c < 2; c++) {
      var target = pt(MAP_NODE_X[c], MAP_ROW_Y[0]);
      if (seg === 0) line(start, target, NOW_MINT, 2.4, null);
      else if (takenRow1 === c) line(start, target, PASSED, 1.6, [4, 5]);
      else line(start, target, FAINT, 1.4, [4, 5]);
    }
    // row k → row k+1
    for (var r = 0; r < 4; r++) {
      var takenA = takenColForRow(run, r + 1), takenB = takenColForRow(run, r + 2);
      for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
        var pa = pt(MAP_NODE_X[a], MAP_ROW_Y[r]), pb = pt(MAP_NODE_X[b], MAP_ROW_Y[r + 1]);
        var passed = seg >= r + 2 && takenA === a && takenB === b;
        var current = seg === r + 1 && takenA === a;
        if (current) line(pa, pb, NOW_MINT, 2.4, null);
        else if (passed) line(pa, pb, PASSED, 1.6, [4, 5]);
        else line(pa, pb, FAINT, 1.4, [4, 5]);
      }
    }
    // row5 → boss
    var taken5 = takenColForRow(run, 5);
    for (var c2 = 0; c2 < 2; c2++) {
      var p5 = pt(MAP_NODE_X[c2], MAP_ROW_Y[4]), pB = pt(225, MAP_BOSS_Y);
      if (seg === 5 && taken5 === c2) line(p5, pB, NOW_GOLD, 2.4, null);
      else if (seg >= 6 && taken5 === c2) line(p5, pB, PASSED, 1.6, [4, 5]);
      else line(p5, pB, FAINT, 1.4, [4, 5]);
    }
  }

  function nodeHtml(type, x, y, state, label, extraCls) {
    var meta = D().NODE_META[type] || D().NODE_META.normal;
    var icon = state === 'done' ? '✓' : meta.icon;
    return '<div class="mapNode ' + state + ' ' + type + ' ' + (extraCls || '') + '" style="left:' + x + 'px;top:' + y + 'px">' + icon +
      (label ? '<span class="nLab">' + esc(label) + '</span>' : '') + '</div>';
  }

  function renderMap(run) {
    var d = D(), pi = d.phaseInfo(run.phaseNo);
    setTxt($('mapCurrency'), fmt(run.currency));
    setTxt($('mapPhase'), pi.sub + ' · ' + pi.name);
    setTxt($('mapSub'), '경로 선택 · ' + run.seg + ' / ' + d.SEGMENTS_PER_PHASE);
    var balls = G.ballsForRun(run);
    setTxt($('mapBallsTxt'), '×' + balls);
    var dots = ''; for (var i = 0; i < balls; i++) dots += '<i></i>';
    var de = $('mapBallsDots'); if (de && de._d !== dots) { de._d = dots; de.innerHTML = dots; }

    /* 노드 */
    var html = '';
    for (var r = 1; r <= 5; r++) {
      for (var c = 0; c < 2; c++) {
        var type = run.route.rows[r - 1][c].type;
        var state = 'locked';
        if (r <= run.seg) {
          var tc = takenColForRow(run, r);
          state = (tc === c) ? 'taken' : 'done';
        } else if (r === run.seg + 1) { state = 'next cur'; }
        html += nodeHtml(type, MAP_NODE_X[c], MAP_ROW_Y[r - 1], state, '', '');
      }
    }
    /* 시작 · 보스 */
    html += '<div class="mapNode taken" style="left:225px;top:' + MAP_START_Y + 'px">✦</div>';
    var bossState = run.seg >= 6 ? 'taken' : (run.seg === 5 ? 'next cur' : 'locked');
    html += '<div class="mapNode ' + bossState + ' boss" style="left:225px;top:' + MAP_BOSS_Y + 'px">' + BOSS_EMBLEM_SVG + '</div>';
    var nodesEl = $('mapNodes'); nodesEl.innerHTML = html;
    drawMapEdges(run);

    /* 하단 선택 카드 */
    var ch = $('mapChoices');
    if (run.seg < 5) {
      var row = run.seg + 1;
      setTxt($('mapHintTxt'), '구간 ' + row + ' / 6 — 경로를 선택하세요');
      setTxt($('mapHintSub'), '상점·이벤트 각 1회 이상 보장');
      var h = '';
      for (var cc = 0; cc < 2; cc++) {
        var tp = run.route.rows[row - 1][cc].type;
        var m = d.NODE_META[tp] || d.NODE_META.normal;
        var goalTxt = '', descTxt = '';
        /* v2.1.4: 비교 카드 텍스트 행 고정(목표 1줄 + 설명 1줄) · 이벤트 중복 문구 제거 */
        if (tp === 'normal') { goalTxt = '목표 ' + fmt(pi.goalNormal) + '점 · 카드 보상'; descTxt = '달성하면 조합 카드 3택1'; }
        else if (tp === 'elite') { goalTxt = '목표 ' + fmt(pi.goalElite) + '점 · 레어↑ 보상'; descTxt = '레어 이상 조합 카드 확정'; }
        else if (tp === 'shop') { goalTxt = '카드 · 공 회복 · 시설 강화'; descTxt = '별씨앗으로 산다'; }
        else if (tp === 'event') { goalTxt = '선택에 따라 보상 · 위험'; descTxt = '카드 · 별씨앗 · 시설 · 공'; }
        h += '<div class="mapChoice ' + tp + '" data-pick="' + row + '-' + cc + '">' +
          '<div class="cIcon">' + m.icon + '</div>' +
          '<div class="cName">' + esc(m.name) + '</div>' +
          '<div class="cGoal">' + esc(goalTxt) + '</div>' +
          '<div class="cDesc">' + esc(descTxt || m.desc) + '</div>' +
          '<div class="cGo">▸ 출발</div></div>';
      }
      ch.innerHTML = h;
    } else {
      setTxt($('mapHintTxt'), '구간 6 / 6 — 보스전');
      setTxt($('mapHintSub'), '약점을 맞혀 HP를 0으로');
      var hp = d.bossHpFor(run.phaseNo);
      ch.innerHTML = '<div class="mapChoice boss" data-pick="boss" style="width:100%;flex:1 1 auto;height:196px">' +
        '<div class="cIcon">' + BOSS_EMBLEM_SVG + '</div>' +
        '<div class="cName" style="font-size:17px">' + esc(d.BOSS.phaseNames[(run.phaseNo - 1) % d.BOSS.phaseNames.length]) + ' · 보스전</div>' +
        '<div class="cGoal">보스 HP ' + hp + ' · 약점 직접 −' + d.BOSS.directDamage + '</div>' +
        '<div class="cDesc">보스-battle 아레나에서 약점을 맞힌다. 격파하면 ' + (run.phaseNo >= d.maxPhases() ? '런 클리어!' : '다음 Phase로 진입') + '</div>' +
        '<div class="cGo">▸ 보스전 출발</div></div>';
    }
  }

  /* ==========================================================================
   * 상점
   * ======================================================================== */
  function slotPos(i) {
    return i === 0 ? [30, 183] : i === 1 ? [232, 183] : i === 2 ? [30, 448] : [232, 448];
  }

  function renderShop(run) {
    var d = D(), s = run.shop; if (!s) return;
    setTxt($('shopCurrency'), fmt(run.currency));
    setTxt($('shopSub'), 'PHASE ' + run.phaseNo + ' · 상점');
    var rrBtn = $('shopReroll');
    if (rrBtn) {
      var maxed = s.rerolls >= d.SHOP.rerollMax;
      rrBtn.textContent = maxed ? '↻ 새로고침 끝' : ('↻ 카드 새로고침 ◉' + s.rerollCost);
      rrBtn.classList.toggle('dim', maxed || run.currency < s.rerollCost);
    }
    setTxt($('shopNote'), '산 물건은 즉시 적용');
    var html = '';
    for (var i = 0; i < 4; i++) {
      var pos = slotPos(i);
      if (i <= 1) {
        var id = s.cards[i];
        var def = id ? E.defOf(id) : null;
        if (!def) {
          html += '<div class="shopSlot" style="left:' + pos[0] + 'px;top:' + pos[1] + 'px" data-state="sold"><div class="sTop"><span class="sName">품절</span></div><div class="sRows"><div class="sRow">남은 카드가 없다.</div></div></div>';
          continue;
        }
        var price = G.shopCardPrice(run, i);
        var sold = s.bought[i];
        var poor = run.currency < price;
        html += '<div class="shopSlot" style="left:' + pos[0] + 'px;top:' + pos[1] + 'px" data-state="' + (sold ? 'sold' : 'on') + '">' +
          '<div class="sTop"><span class="sName">' + esc(def.name) + '</span><span class="sTag ' + def.grade + '">' + esc(def.grade) + '</span></div>' +
          '<div class="sArt"><canvas class="miniCv" data-kind="effect" data-id="' + def.id + '"></canvas></div>' +
          '<div class="sRows">' + (def.showTrigger ? '<div class="sRow"><span class="lbl">조건</span>' + esc(def.trigger) + '</div>' : '') +
          '<div class="sRow"><span class="lbl fx">효과</span>' + esc(def.effect) + '</div></div>' +
          '<div class="sPrice"><span class="sCost' + ((poor && !sold) ? ' poor' : '') + '">◉ ' + price + '</span>' +
          '<button class="btn16 sBuy' + (sold ? ' dim' : (poor ? ' dim' : '')) + '" data-buy="' + i + '" type="button">' + (sold ? '구매됨' : 'BUY') + '</button></div>' +
          '</div>';
      } else if (i === 2) {
        var sold2 = s.ballBought, poor2 = run.currency < d.SHOP.ballPrice;
        var curBalls = G.ballsForRun(run);
        html += '<div class="shopSlot" style="left:' + pos[0] + 'px;top:' + pos[1] + 'px" data-state="' + (sold2 ? 'sold' : 'on') + '">' +
          '<div class="sTop"><span class="sName">별빛 회복</span><span class="sTag SPECIAL">공 +1</span></div>' +
          '<div class="sArt"><span class="sIcon">●</span></div>' +
          '<div class="sRows"><div class="sRow"><span class="lbl fx">효과</span>다음 전투부터 시작 공이 1개 늘어난다. (현재 ' + curBalls + ' → ' + Math.min(d.BALLS_MAX, curBalls + 1) + ')</div></div>' +
          '<div class="sPrice"><span class="sCost' + ((poor2 && !sold2) ? ' poor' : '') + '">◉ ' + d.SHOP.ballPrice + '</span>' +
          '<button class="btn16 sBuy' + (sold2 ? ' dim' : (poor2 ? ' dim' : '')) + '" data-buy="2" type="button">' + (sold2 ? '구매됨' : 'BUY') + '</button></div>' +
          '</div>';
      } else {
        var sold3 = s.facilityBought, poor3 = run.currency < d.SHOP.facilityPrice;
        html += '<div class="shopSlot" style="left:' + pos[0] + 'px;top:' + pos[1] + 'px" data-state="' + (sold3 ? 'sold' : 'on') + '">' +
          '<div class="sTop"><span class="sName">정원사의 가호</span><span class="sTag RARE">시설 ↑</span></div>' +
          '<div class="sArt"><span class="sIcon" style="color:#F3C052">✿</span></div>' +
          '<div class="sRows"><div class="sRow"><span class="lbl fx">효과</span>시설 하나(별꽃 범퍼 · 달빛 열매 · 탄성 덩굴)를 무작위로 Lv+1 강화한다. (최대 Lv.3)</div></div>' +
          '<div class="sPrice"><span class="sCost' + ((poor3 && !sold3) ? ' poor' : '') + '">◉ ' + d.SHOP.facilityPrice + '</span>' +
          '<button class="btn16 sBuy' + (sold3 ? ' dim' : (poor3 ? ' dim' : '')) + '" data-buy="3" type="button">' + (sold3 ? '구매됨' : 'BUY') + '</button></div>' +
          '</div>';
      }
    }
    $('shopSlots').innerHTML = html;
    if (root.PinballMiniCards) { try { root.PinballMiniCards.start($('shopSlots')); } catch (e) { /* noop */ } }
  }

  /* ==========================================================================
   * 이벤트
   * ======================================================================== */
  function renderEvent(run) {
    var d = D();
    if (!run.event) return;
    var ev = d.eventById(run.event.id);
    setTxt($('evCurrency'), fmt(run.currency));
    setTxt($('evSub'), 'PHASE ' + run.phaseNo + ' · ' + (run.seg + 1) + ' / ' + d.SEGMENTS_PER_PHASE + ' · 이벤트');
    var art = $('evArt');
    /* v2.1: 중앙 꽃 아이콘·영문 겹침 제거 — 모든 이벤트가 같은 일러스트 위에 하단 명판(한글 이름 + 영문 소제)만 올린다 */
    art.className = 'w fountain';
    art.innerHTML = '<div class="evPlate"><div class="evName">' + esc(ev.name) + '</div><div class="evEn">' + esc(ev.en) + '</div></div>';
    setTxt($('evDesc'), ev.desc);
    var chEl = $('evChoices'), resEl = $('evResult');
    if (run.event.result == null) {
      chEl.classList.remove('hidden'); resEl.classList.add('hidden');
      var cls = ['', 'violet', 'dark'];
      var html = '';
      for (var i = 0; i < ev.choices.length; i++) {
        var c = ev.choices[i];
        var ok = G.canChooseEvent(run, i);
        var tip = c.tip || '';
        if (!ok && c.needCurrency) tip = '재화 부족 (필요 ◉' + c.needCurrency + ') · ' + tip;
        html += '<button class="btn16 evChoice ' + cls[i % 3] + (ok ? '' : ' dim') + '" data-choice="' + i + '" style="top:' + (4 + i * 66) + 'px" type="button">' +
          '<span class="chLab">' + (i + 1) + '. ' + esc(c.label) + '</span><span class="chTip">' + esc(tip) + '</span></button>';
      }
      chEl.innerHTML = html;
    } else {
      chEl.classList.add('hidden'); resEl.classList.remove('hidden');
      var o = run.event.outcome || {};
      var chips = '';
      if (o.currencyDelta) chips += '<span class="rChip">별씨앗 ' + (o.currencyDelta > 0 ? '+' : '') + o.currencyDelta + '</span>';
      if (o.ballDelta) chips += '<span class="rChip">다음 전투 공 ' + (o.ballDelta > 0 ? '+' : '') + o.ballDelta + '</span>';
      if (o.facility) chips += '<span class="rChip">' + esc(o.facility) + ' Lv.' + o.facilityLv + '</span>';
      if (o.cardMode) chips += '<span class="rChip">조합 카드 획득</span>';
      resEl.innerHTML = '<div class="rKick">EVENT RESULT</div>' +
        '<div class="rText">' + esc(run.event.result || '') + '</div>' +
        '<div class="rDelta">' + chips + '</div>' +
        '<button id="btnEvContinue" class="btn16" type="button">계속 → 경로 지도</button>';
    }
    var coins = $('evCurrency'); if (coins) setTxt(coins, fmt(run.currency));
  }

  /* ==========================================================================
   * 클리어 화면
   * ======================================================================== */
  function renderClear(run) {
    var res = run.lastResult; if (!res) return;
    var isBoss = res.kind === 'boss';
    setTxt($('clrKicker'), isBoss ? 'BOSS CLEAR' : 'STAGE CLEAR');
    var sub = 'PHASE ' + res.phaseNo + ' · ' + D().phaseInfo(res.phaseNo).name + ' — ' + (isBoss ? '보스 격파' : (res.kind === 'elite' ? '정예 게임' : '일반 게임'));
    setTxt($('clrSub'), sub);
    var pie = pieModel(res.scoreSrc || {});
    var h = '';
    if (isBoss) {
      h += '<div class="clrScoreRow"><span class="lbl">BOSS DOWN</span><span><span class="val">' + fmt(res.score) + '</span> <span class="goal">HP 0 / ' + res.bossMaxHp + '</span></span></div>';
    } else {
      h += '<div class="clrScoreRow"><span class="lbl">FINAL SCORE</span><span><span class="val">' + fmt(res.score) + '</span> <span class="goal">/ ' + fmt(res.goal) + '</span></span></div>';
    }
    h += '<div class="clrPie"><canvas width="84" height="84" data-pie="1" data-base="' + pie.items[0].value + '" data-effect="' + pie.items[1].value + '" data-synergy="' + pie.items[2].value + '"></canvas><div class="pl">' +
      '<div class="row"><span>기본 점수</span><b>' + fmt(pie.items[0].value) + '</b></div>' +
      '<div class="row"><span>✦ 조합 보너스</span><b>+' + fmt(pie.items[1].value) + '</b></div>' +
      '<div class="row"><span>✧ 시너지 보너스</span><b>+' + fmt(pie.items[2].value) + '</b></div>' +
      '</div></div>';
    var acts = 0, synP = 0, kk;
    for (kk in (res.activations || {})) acts += res.activations[kk] || 0;
    for (kk in (res.synergyProcs || {})) synP += res.synergyProcs[kk] || 0;
    var mm = Math.floor((res.time || 0) / 60), ss = Math.round((res.time || 0) % 60);
    h += '<div class="clrStats">' +
      '<div class="st"><div class="k">남은 공</div><div class="v">' + res.ballsLeft + '</div></div>' +
      '<div class="st"><div class="k">별씨앗 획득</div><div class="v">+' + (res.currencyGain || 0) + '</div></div>' +
      '<div class="st"><div class="k">최고 콤보</div><div class="v">×' + U.getMaxCombo(run) + '</div></div>' +
      '</div>' +
      '<div class="clrStats">' +
      '<div class="st"><div class="k">플레이 시간</div><div class="v">' + mm + ':' + (ss < 10 ? '0' : '') + ss + '</div></div>' +
      '<div class="st"><div class="k">조합 효과</div><div class="v">' + acts + '</div></div>' +
      '<div class="st"><div class="k">시너지 효과</div><div class="v">' + synP + '</div></div>' +
      '</div>';
    $('clrBody').innerHTML = h;
    /* 도넛 그리기 */
    var cv = $('clrBody').querySelector('canvas[data-pie]');
    if (cv) drawPieCanvas(cv, pie, 84);
    var nb = $('btnClearNext');
    if (isBoss) {
      var last = res.phaseNo >= D().maxPhases();
      nb.textContent = last ? '✦ 런 완료 보기' : '▶ 다음 Phase로 →';
    } else {
      nb.textContent = '다음 → 조합 카드 선택 (' + (res.kind === 'elite' ? '레어↑' : '3장 중 1장') + ')';
    }
  }

  /* ==========================================================================
   * 카드 선택
   * ======================================================================== */
  function rewardCards() { return Array.prototype.slice.call($('rewardEffectBody').querySelectorAll('.card')); }
  function applyRewardFocus(scroll) {
    var cards = rewardCards();
    for (var i = 0; i < cards.length; i++) setClass(cards[i], 'kbdFocus', U.rewardFocus >= 0 && i === U.rewardFocus);
    if (scroll && U.rewardFocus >= 0 && cards[U.rewardFocus] && cards[U.rewardFocus].scrollIntoView) {
      try { cards[U.rewardFocus].scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ }
    }
  }
  U.resetRewardFocus = function () { U.rewardFocus = -1; applyRewardFocus(false); };
  U.moveRewardFocus = function (delta) {
    var cards = rewardCards(); if (!cards.length) return false;
    if (U.rewardFocus < 0) U.rewardFocus = delta > 0 ? 0 : cards.length - 1;
    else U.rewardFocus = (U.rewardFocus + delta + cards.length) % cards.length;
    applyRewardFocus(true); return true;
  };
  U.getRewardFocusId = function () { if (U.rewardFocus < 0) return null; var c = rewardCards()[U.rewardFocus]; return c ? c.getAttribute('data-id') : null; };
  U.getRewardIdAt = function (idx) { var c = rewardCards()[idx]; return c ? c.getAttribute('data-id') : null; };

  function renderReward(run) {
    var elite = run.rewardMode === 'elite';
    var rare = run.rewardMode === 'rare';
    $('rewardEffectTitle').textContent = rare ? '✦ 희귀 보상 ✦' : (elite ? '✦ 정예 보상 ✦' : '✦ 조합 카드 선택 ✦');
    $('rewardEffectSub').textContent = run.rewardOrigin === 'event' ? '이벤트 보상 · 3장 중 1장 선택' : '3장 중 1장 선택';
    var odds = $('rewardOdds');
    if (odds) odds.textContent = rare ? '희귀 보상 확률 · 레어 72% / 레전드 28%'
      : (elite ? '정예 보상 확률 · 레어 80% / 레전드 20%' : '보상 확률 · 55% / 30% / 13% / 2%');
    var html = '';
    var list = run.rewardChoices || [];
    for (var i = 0; i < list.length; i++) {
      var d = E.defOf(list[i]); if (!d) continue;
      var recs = (root.PinballSynergy && root.PinballSynergy.recommendFor) ? root.PinballSynergy.recommendFor(run, d.id) : [];
      var synHtml = recs.length ? '<div class="cSyn">✦ 시너지 · ' + esc(recs[0].name) + ' — ' + esc(recs[0].reason) + '</div>' : '';
      var trigRow = d.showTrigger ? '<div class="cardRow trigRow"><span class="lbl">조건</span>' + esc(d.trigger) + '</div>' : '';
      html += '<button class="card" data-id="' + d.id + '" data-grade="' + d.grade + '" data-show-trigger="' + (d.showTrigger ? '1' : '0') + '">' +
        '<span class="cnr tl"></span><span class="cnr tr"></span><span class="cnr bl"></span><span class="cnr br"></span>' +
        '<div class="cArt"><canvas class="miniCv" data-kind="effect" data-id="' + d.id + '"></canvas></div>' +
        '<div class="cMain">' +
        '<div class="cTop"><span class="cardName">' + esc(d.name) + '</span><span class="gradeTag">' + esc(gradeBadgeText(d.grade)) + '</span></div>' +
        '<div class="cardFoot">' + esc(d.tag) + ' · 재사용 대기 ' + d.cooldown + '초</div>' + synHtml +
        '<div class="cRows">' + trigRow + '<div class="cardRow fxRow"><span class="lbl fx">효과</span>' + esc(d.effect) + '</div></div>' +
        '<div class="cSelect">✦ 선택 ✦</div>' +
        '</div></button>';
    }
    if (!list.length) html = '<div class="listBox none">받을 수 있는 조합 카드가 없다.</div>';
    $('rewardEffectBody').innerHTML = html;
    U.resetRewardFocus();
    if (root.PinballMiniCards) { try { root.PinballMiniCards.start($('rewardEffectBody')); } catch (e) { /* noop */ } }
  }

  /* ==========================================================================
   * 게임오버 / 승리
   * ======================================================================== */
  function renderEnd(run) {
    var win = run.phase === 'victory';
    setTxt($('endKicker'), win ? 'RUN COMPLETE' : 'GAME OVER');
    var t = $('endTitle');
    t.textContent = win ? '정원의 밤 — 통과' : '정원에 잠들다';
    t.className = 'endTitle' + (win ? '' : ' fail');
    setTxt($('endSub'), win ? '세 개의 Phase 를 모두 통과했다!' : ('PHASE ' + run.phaseNo + ' · ' + run.seg + ' / ' + D().SEGMENTS_PER_PHASE + '구간에서 공을 모두 잃었다'));
    setTxt($('endScore'), fmt(run.totalScore || 0));
    setTxt($('endStats'), '최고 콤보 ×' + U.getMaxCombo(run) + ' · 보유 조합 ' + (run.effects.owned.length) + ' · 별씨앗 ◉' + run.currency);
    try { if (win || run.phase === 'gameover') G.submitBest(run); } catch (e) { /* noop */ }
    G.clearSave();
  }

  /* ==========================================================================
   * HUD (플레이 중)
   * ======================================================================== */
  function updateHud(run) {
    var d = D();
    var pi = d.phaseInfo(run.phaseNo);
    var isBoss = run.stageKind === 'boss';
    var kindTxt = isBoss ? '보스전' : (run.stageKind === 'elite' ? '정예전' : '일반전');
    var key = run.phaseNo + '|' + run.stageKind;
    if (key !== U.lastPhaseKey) {
      U.lastPhaseKey = key;
      $('gameNo').textContent = pi.sub;
      $('gameNo').className = isBoss ? 'boss' : (run.stageKind === 'elite' ? 'elite' : '');
      $('gameName').textContent = pi.name + ' · ' + kindTxt;
    }
    if (run.score !== U.lastScore) { U.lastScore = run.score; setTxt($('scoreVal'), fmt(run.score)); }
    if (run.ballsLeft !== U.lastBalls) {
      U.lastBalls = run.ballsLeft;
      var dots = $('ballsLeft').children;
      for (var i = 0; i < dots.length; i++) dots[i].className = 'ballDot' + (i < run.ballsLeft ? '' : ' off');
    }
    var objWrap = $('objWrap');
    setAttr(objWrap, 'data-boss', isBoss ? '1' : '0');
    /* v2.1: 보스전은 HP 바 줄과 점수 줄을 분리한다 — #scoreRow 를 #hud 의 HP 줄 아래로 옮기고, 일반전이면 objRow 안으로 되돌린다 */
    if (U._bossLayout !== isBoss) {
      U._bossLayout = isBoss;
      var hudEl = $('hud'), srEl = $('scoreRow');
      if (hudEl) hudEl.setAttribute('data-boss', isBoss ? '1' : '0');
      if (srEl) {
        if (isBoss) {
          var chipsEl = $('effectChips');
          if (hudEl && srEl.parentNode !== hudEl) hudEl.insertBefore(srEl, chipsEl || null);
        } else if (objWrap && objWrap.parentNode && srEl.parentNode !== objWrap.parentNode) {
          objWrap.parentNode.insertBefore(srEl, objWrap.nextSibling);
        }
      }
    }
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
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - U.chipsAt > 100) { U.chipsAt = now; U.syncChips(E.getStatus(run), run); }
    U.checkChipPulse(run);
    updateChallenge(run);
    if (run.banners.length) { for (var b = 0; b < run.banners.length; b++) U.enqueueBanner(run.banners[b]); run.banners.length = 0; }
    if (!U.bannerBusy && U.bannerQueue.length) showNextBanner();
  }

  /* v2.1: 상단 보유 칩은 최대 3개만 노출하고 나머지는 "+N" 칩으로 축약한다 (우측 잘림 방지)
   * v2.1.4: 정예전에서는 보유 조합이 없을 때 그 자리에 정예 기믹 1줄 힌트를 보여준다. */
  var CHIP_MAX_SHOWN = 3;
  U.syncChips = function (st, run) {
    var box = $('effectChips');
    var eliteEmpty = !!(run && run.stageKind === 'elite');
    var emptyHtml = eliteEmpty
      ? '<span class="chipEmpty eliteHint">장갑 2타 +600 · 순차 1→2→3 +1,000</span>'
      : '<span class="chipEmpty">보유 조합 없음 — 클리어 후 조합 카드 선택</span>';
    if (!st || !st.length) {
      if (U.chipMode !== 'empty' || U.chipEmptyHtml !== emptyHtml) {
        U.chipMode = 'empty'; U.chipEmptyHtml = emptyHtml;
        box.innerHTML = emptyHtml;
        U.chipEls = {}; U.chipMoreEl = null; U.dbg.domWrites++;
      }
      return;
    }
    if (U.chipMode !== 'chips') { U.chipMode = 'chips'; box.innerHTML = ''; U.chipEls = {}; U.chipMoreEl = null; U.dbg.domWrites++; }
    var vis = st.slice(0, CHIP_MAX_SHOWN);
    var seen = {};
    for (var i = 0; i < vis.length; i++) {
      var s = vis[i]; seen[s.id] = true;
      var el = U.chipEls[s.id];
      if (!el) {
        el = document.createElement('span'); el.className = 'chip'; el.setAttribute('data-id', s.id); el.setAttribute('data-grade', s.grade);
        var cdot = document.createElement('span'); cdot.className = 'cdot';
        var cn = document.createElement('span'); cn.className = 'cname'; cn.textContent = s.name;
        el.appendChild(cdot); el.appendChild(cn); U.chipEls[s.id] = el; box.appendChild(el); U.dbg.domWrites++;
      }
      setAttr(el, 'data-state', s.state);
    }
    for (var id in U.chipEls) {
      if (!seen[id]) { var old = U.chipEls[id]; if (old.parentNode) old.parentNode.removeChild(old); delete U.chipEls[id]; U.dbg.domWrites++; }
    }
    var extra = st.length - vis.length;
    if (extra > 0) {
      if (!U.chipMoreEl) { U.chipMoreEl = document.createElement('span'); U.chipMoreEl.className = 'chipMore'; box.appendChild(U.chipMoreEl); U.dbg.domWrites++; }
      setTxt(U.chipMoreEl, '+' + extra);
    } else if (U.chipMoreEl && U.chipMoreEl.parentNode) {
      U.chipMoreEl.parentNode.removeChild(U.chipMoreEl); U.chipMoreEl = null; U.dbg.domWrites++;
    }
  };
  U.checkChipPulse = function (run) {
    var gs = run.gameStats;
    if (!gs || !gs.effectActivations) return;
    if (U._actRef !== gs) { U._actRef = gs; U.lastAct = {}; }
    var act = gs.effectActivations;
    for (var id in act) {
      var n = act[id] || 0, prev = U.lastAct[id] || 0;
      if (n > prev) { U.lastAct[id] = n; U.pulseChip(id); } else if (n < prev) U.lastAct[id] = n;
    }
  };
  U.pulseChip = function (id) {
    var el = U.chipEls[id]; if (!el) return false;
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

  /* ---- ACTIVE CHALLENGE 카드 ---- */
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
  /* v2.1.4 ACTIVE CHALLENGE 피드백 — 평상시 차분 · 카운트 전진 민트 1px 펄스(240ms·쿨다운) · 달성 직전 코너 핍 점멸(CSS) · CLEAR 골드 플래시 → 차분한 완료
   *  · 블러 box-shadow 0 · 캔버스 그림자 효과 0 · 1px 테두리·불투명도 기반. */
  U._chPrev = [null, null]; U._chPulseCd = [0, 0]; U._chPulseLog = []; U._chTimers = [null, null]; U._chStageKey = '';
  function nowMsUi() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  U.pulseChItem = function (idx, kind) {
    var els = U._chEls; if (!els || !els[idx]) return false;
    var el = els[idx].item; if (!el) return false;
    var now = nowMsUi();
    if (kind === 'mint') {
      if (now - (U._chPulseCd[idx] || 0) < 240) return false;     // 연속 충돌 난사 방지
      U._chPulseCd[idx] = now;
      if (U._chTimers[idx]) clearTimeout(U._chTimers[idx]);
      el.classList.remove('chPulseMint'); el.classList.remove('chPulseClear'); void el.offsetWidth; el.classList.add('chPulseMint');
      U._chTimers[idx] = setTimeout(function () { el.classList.remove('chPulseMint'); }, 250);
      U._chPulseLog.push({ idx: idx, kind: 'mint', at: now });
      return true;
    }
    if (kind === 'clear') {
      if (U._chTimers[idx]) clearTimeout(U._chTimers[idx]);
      el.classList.remove('chPulseMint'); el.classList.remove('chPulseClear'); void el.offsetWidth; el.classList.add('chPulseClear');
      U._chTimers[idx] = setTimeout(function () { el.classList.remove('chPulseClear'); }, 270);
      U._chPulseLog.push({ idx: idx, kind: 'clear', at: now });
      return true;
    }
    return false;
  };
  U.getChPulseLog = function () { return U._chPulseLog.slice(); };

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
    var stageKey = (run.phaseNo || 0) + '|' + (run.stageKind || '') + '|' + (run.world ? (run.world.table.stage || 0) : 0);
    if (U._chStageKey !== stageKey) {
      U._chStageKey = stageKey; U._chPrev = [null, null]; U._chPulseCd = [0, 0];
      U._mcPrev = [null, null]; U._mcKey = '';
      for (var ti = 0; ti < 2; ti++) {
        if (els[ti] && els[ti].item) { els[ti].item.classList.remove('chPulseMint'); els[ti].item.classList.remove('chPulseClear'); }
        if (U._chTimers[ti]) { clearTimeout(U._chTimers[ti]); U._chTimers[ti] = null; }
      }
    }
    var key = items.map(function (it) {
      var seqKey = it.seq ? (it.seq.kind + ':' + (it.seq.kind === 'flipper' ? it.seq.pattern.join('') : it.seq.nums.join('')) + ':' + it.seq.lit + ':' + (it.seq.both ? 'b' : '')) : '';
      return [it.id, it.state, it.clear ? 'CLEAR' : '', it.urgent ? 'URGENT' : '', it.countText, it.note, seqKey].join('|');
    }).join('##') + '#' + (list ? list.more : 'none') + '#' + (run.effects.owned.length);
    if (key !== U.chKey) {
      U.chKey = key;
      if (!items.length) {
        card.setAttribute('data-state', 'none');
        els[0].item.style.visibility = 'visible';
        els[0].item.setAttribute('data-state', 'none');
        els[0].name.textContent = '보유 조합 없음 — 클리어 후 조합 카드 선택';
        els[0].id.textContent = ''; els[0].count.textContent = ''; els[0].seq.innerHTML = '';
        els[0].note.textContent = '클리어 후 조합 카드를 선택하면 조건·효과가 여기 표시된다';
        els[1].item.style.visibility = 'hidden';
        els[1].item.setAttribute('data-state', 'none');
        $('chMore').textContent = '';
      } else {
        card.setAttribute('data-state', items[0].state);
        for (var k = 0; k < 2; k++) {
          var it = items[k], eEl = els[k];
          if (!it) { eEl.item.style.visibility = 'hidden'; eEl.item.setAttribute('data-state', 'none'); continue; }
          eEl.item.style.visibility = 'visible';
          var effState = it.clear ? 'clear' : (it.urgent ? 'urgent' : it.state);
          eEl.item.setAttribute('data-state', effState);
          eEl.name.textContent = it.name;
          eEl.id.textContent = '';
          eEl.count.textContent = it.clear ? 'CLEAR ✓' : (it.countText || '');
          eEl.note.textContent = it.note || '';
          eEl.seq.innerHTML = it.clear ? '' : seqHtml(it.seq);
        }
        $('chMore').textContent = list.more > 0 ? ('+' + list.more + '개') : '';
      }
    }
    // v2.1.4 상태 전이 감지 → 펄스 (카운트 전진 = 민트 / CLEAR = 골드)
    for (var pj = 0; pj < 2; pj++) {
      var cur = items[pj], prev = U._chPrev[pj];
      if (cur && prev && prev.id === cur.id) {
        if (cur.clear && !prev.clear) U.pulseChItem(pj, 'clear');
        else if (!cur.clear && (cur.state === 'progress' || cur.state === 'active')) {
          var curLit = cur.seq ? (cur.seq.lit || 0) : (cur.count || 0);
          var prevLit = prev.seq ? (prev.seq.lit || 0) : (prev.count || 0);
          var advanced = curLit > prevLit || (cur.countText && prev.countText && cur.countText !== prev.countText && curLit >= prevLit && prev.state !== 'idle' && cur.state === 'progress');
          if (advanced) U.pulseChItem(pj, 'mint');
        }
      }
      U._chPrev[pj] = cur ? { id: cur.id, count: cur.count || 0, lit: cur.seq ? (cur.seq.lit || 0) : -1, state: cur.state, clear: !!cur.clear, countText: cur.countText || '', seq: cur.seq } : null;
    }
    for (var j = 0; j < 2; j++) {
      var it2 = items[j], el = els[j];
      if (!it2) { setTxt(el.time, ''); setScaleX(el.bar, 0); continue; }
      if (it2.clear) { setTxt(el.time, ''); setScaleX(el.bar, 1); continue; }
      setTxt(el.time, it2.timeLeft != null ? Math.max(0, it2.timeLeft).toFixed(1) + 's' : '');
      setScaleX(el.bar, it2.barFrac || 0);
    }
    var lbEl = $('chLineB');
    if (lbEl) lbEl.classList.toggle('on', items.length > 1);
    U._lastRun = run; U._lastChItems = items;
    updateMicroChips(items);
  }

  /* ==== v2.1.5 아랫줄 마이크로 조합 칩 2개 (등급 색 점 + 2자 약칭) + 도감 버튼 ==== */
  U._mcPrev = [null, null]; U._mcIds = [null, null]; U._mcBlinkLog = []; U._mcTimers = [null, null]; U._mcKey = '';
  function blinkChipDot(idx, kind) {
    var chip = $('mchip' + idx); if (!chip) return false;
    var dot = chip.querySelector('.mdot'); if (!dot) return false;
    if (U._mcTimers[idx]) clearTimeout(U._mcTimers[idx]);
    dot.classList.remove('blinkOnce'); dot.classList.remove('clearBlink'); void dot.offsetWidth;
    dot.classList.add('blinkOnce'); if (kind === 'clear') dot.classList.add('clearBlink');
    U._mcTimers[idx] = setTimeout(function () { dot.classList.remove('blinkOnce'); dot.classList.remove('clearBlink'); }, 290);
    U._mcBlinkLog.push({ idx: idx, kind: kind, at: nowMsUi() });
    if (U._mcBlinkLog.length > 40) U._mcBlinkLog.shift();
    return true;
  }
  U.blinkChipDot = blinkChipDot;
  U.getChipBlinkLog = function () { return U._mcBlinkLog.slice(); };
  function updateMicroChips(items) {
    items = items || [];
    var key = items.slice(0, 2).map(function (it) { return [it.id, it.state, it.clear ? 'C' : '', it.urgent ? 'U' : '', it.grade].join('|'); }).join('#');
    if (key !== U._mcKey) {
      U._mcKey = key;
      for (var k = 0; k < 2; k++) {
        var chip = $('mchip' + k); if (!chip) continue;
        var it = items[k];
        var txt = chip.querySelector('.mtext');
        if (!it) {
          chip.setAttribute('data-empty', '1'); chip.setAttribute('data-grade', 'NORMAL'); chip.setAttribute('data-state', 'none');
          if (txt) txt.textContent = '—';
          U._mcIds[k] = null;
        } else {
          chip.setAttribute('data-empty', '0'); chip.setAttribute('data-grade', it.grade);
          chip.setAttribute('data-state', it.clear ? 'clear' : (it.urgent ? 'urgent' : it.state));
          if (txt) txt.textContent = (root.PinballEffects && root.PinballEffects.shortOf) ? root.PinballEffects.shortOf(it.id) : it.id;
          U._mcIds[k] = it.id;
        }
      }
    }
    // 색 점 연동 점멸: 달성 직전 진입 1회 · CLEAR 진입 1회 (전이 순간에만)
    for (var j = 0; j < 2; j++) {
      var cur = items[j] || null;
      var curS = cur ? { id: cur.id, urgent: !!cur.urgent, clear: !!cur.clear } : null;
      var prev = U._mcPrev[j];
      if (curS && prev && prev.id === curS.id) {
        if (curS.clear && !prev.clear) blinkChipDot(j, 'clear');
        else if (curS.urgent && !prev.urgent) blinkChipDot(j, 'urgent');
      }
      U._mcPrev[j] = curS;
    }
  }
  U.updateMicroChips = updateMicroChips;

  /* ==== v2.1.5 마이크로 칩 상세 팝업 ==== */
  function defRowHtml(def) {
    return '<div class="cpHead"><i class="cpDot"></i><span class="cpName">' + esc(def.name) + '</span><span class="cpGrade">' + esc(def.grade) + '</span></div>' +
      (def.showTrigger ? '<div class="cpRow"><span class="cpLbl">조건</span>' + esc(def.trigger) + '</div>' : '') +
      '<div class="cpRow"><span class="cpLbl fx">효과</span>' + esc(def.effect) + '</div>' +
      '<div class="cpRow"><span class="cpLbl scope">범위</span>' + esc(def.scopeText || '') + '</div>' +
      (def.rule ? '<div class="cpRule">' + esc(def.rule) + '</div>' : '');
  }
  U.showChipDetail = function (idx) {
    var pop = $('chipPop'); if (!pop) return false;
    var E = root.PinballEffects;
    var items = U._lastChItems || [];
    var it = items[idx];
    var id = it ? it.id : (U._mcIds ? U._mcIds[idx] : null);
    var def = (id && E && E.defOf) ? E.defOf(id) : null;
    if (!def) return false;
    var body = $('chipPopBody');
    var nowTxt = '';
    if (it) {
      var stTxt = it.clear ? 'CLEAR ✓' : (it.state === 'active' ? '효과 발동 중' : (it.state === 'progress' ? '조건 진행 중' : (it.state === 'cd' ? '재사용 대기' : (it.state === 'spent' ? '사용 완료' : '조건 대기'))));
      nowTxt = '<div class="cpNow">현재 · ' + esc(stTxt) + (it.countText ? ' · ' + esc(it.countText) : '') + (it.timeLeft != null && !it.clear ? ' · ' + Math.max(0, it.timeLeft).toFixed(1) + 's' : '') + '</div>';
    }
    body.innerHTML = defRowHtml(def) + nowTxt;
    pop.setAttribute('data-grade', def.grade);
    pop.setAttribute('data-id', def.id);
    pop.classList.remove('hidden');
    U._chipPopIdx = idx;
    return true;
  };
  U.hideChipDetail = function () { var pop = $('chipPop'); if (pop) pop.classList.add('hidden'); U._chipPopIdx = -1; return true; };
  U.isChipDetailOpen = function () { var pop = $('chipPop'); return !!(pop && !pop.classList.contains('hidden')); };

  /* ==== v2.1.5 조합 도감 (17종 조건·효과·범위·규칙 + 미니루프) ==== */
  var CODEX_GRADES = ['NORMAL', 'SPECIAL', 'RARE', 'LEGEND'];
  U.renderCodex = function () {
    var E = root.PinballEffects; if (!E) return 0;
    var run = U._lastRun;
    var owned = (run && run.effects && run.effects.ownedSet) ? run.effects.ownedSet : {};
    var html = '', n = 0;
    for (var g = 0; g < CODEX_GRADES.length; g++) {
      var gr = CODEX_GRADES[g], rows = '';
      for (var i = 0; i < E.EFFECTS.length; i++) {
        var d = E.EFFECTS[i]; if (d.grade !== gr) continue;
        n++;
        rows += '<div class="cxItem" data-id="' + d.id + '" data-grade="' + d.grade + '" data-owned="' + (owned[d.id] ? '1' : '0') + '">' +
          '<canvas class="miniCv" data-kind="effect" data-id="' + d.id + '"></canvas>' +
          '<div class="cxMain">' +
            '<div class="cxTop"><span class="cxName">' + esc(d.name) + '</span>' + (owned[d.id] ? '<span class="cxOwned">보유</span>' : '') + '<span class="cxBadge">' + esc(d.grade) + '</span></div>' +
            '<div class="cxTag">' + esc(d.tag) + ' · 재사용 대기 ' + d.cooldown + '초</div>' +
            (d.showTrigger ? '<div class="cxRow"><span class="lbl">조건</span>' + esc(d.trigger) + '</div>' : '') +
            '<div class="cxRow"><span class="lbl fx">효과</span>' + esc(d.effect) + '</div>' +
            '<div class="cxRow"><span class="lbl scope">범위</span>' + esc(d.scopeText || '') + '</div>' +
            (d.rule ? '<div class="cxRule">' + esc(d.rule) + '</div>' : '') +
          '</div></div>';
      }
      if (rows) html += '<div class="cxGrade">' + E.GRADES[gr] + ' · ' + gr + '</div>' + rows;
    }
    $('codexBody').innerHTML = html;
    var cnt = $('codexCount'); if (cnt) cnt.textContent = String(n);
    if (root.PinballMiniCards) { try { root.PinballMiniCards.start($('codexBody')); } catch (e) { /* noop */ } }
    return n;
  };
  U.isCodexOpen = function () { var el = $('screenCodex'); return !!(el && !el.classList.contains('hidden')); };
  U.closeCodex = function () {
    var el = $('screenCodex'); if (!el || el.classList.contains('hidden')) return false;
    el.classList.add('hidden');
    if (root.PinballMiniCards) { try { root.PinballMiniCards.stopAll(); } catch (e) { /* noop */ } }
    if (U.handlers && U.handlers.onCodex) U.handlers.onCodex(false);
    return true;
  };
  U.openCodex = function () {
    var el = $('screenCodex'); if (!el) return false;
    U.hideChipDetail();
    U.renderCodex();
    el.classList.remove('hidden');
    if (U.handlers && U.handlers.onCodex) U.handlers.onCodex(true);
    return true;
  };

  /* ---- 배너 ---- */
  var BANNER_PRIORITY = { save: 4, bossHit: 3, synergy: 2, effect: 1 };
  U.enqueueBanner = function (b) {
    var prio = BANNER_PRIORITY[b.kind] || 0;
    var key = (b.kind || '') + '|' + (b.text || '');
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (b.kind === 'save') {
      U.bannerQueue.length = 0; U.lastBannerKey = null;
      if (U.bannerBusy) { if (U.bannerTimer) { clearTimeout(U.bannerTimer); U.bannerTimer = null; } $('banner').classList.remove('show'); U.bannerBusy = false; }
    }
    if (U.lastBannerKey === key && now - (U.lastBannerShownAt || 0) < 500) return;
    for (var i = 0; i < U.bannerQueue.length; i++) if (((U.bannerQueue[i].kind || '') + '|' + (U.bannerQueue[i].text || '')) === key) return;
    b._prio = prio;
    var idx = U.bannerQueue.length;
    for (var j = 0; j < U.bannerQueue.length; j++) if ((U.bannerQueue[j]._prio || 0) < prio) { idx = j; break; }
    U.bannerQueue.splice(idx, 0, b);
    if (U.bannerQueue.length > 3) U.bannerQueue.length = 3;
  };
  function showNextBanner() {
    var b = U.bannerQueue.shift(); if (!b) return;
    U.bannerBusy = true;
    var el = $('banner');
    if (b.kicker) el.innerHTML = '<span class="bnrKick">' + esc(b.kicker) + '</span><span class="bnrMain">' + esc(b.text || '') + '</span>';
    else el.textContent = b.text || '';
    el.setAttribute('data-kind', b.kind || 'effect');
    el.classList.add('show');
    U.lastBannerKey = (b.kind || '') + '|' + (b.text || '');
    U.lastBannerShownAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    U.bannerTimer = setTimeout(function () {
      el.classList.remove('show');
      U.bannerTimer = setTimeout(function () { U.bannerBusy = false; if (U.bannerQueue.length) showNextBanner(); }, 120);
    }, 1150);
  }

  U.setPlungerCharge = function (v) { var f = Math.max(0, Math.min(1, v || 0)); var q = Math.round(f * 1000) / 1000; if (U._plungerV !== q) U._plungerV = q; };
  U.setPaused = function (p) { $('pausedNote').classList.toggle('show', !!p); };

  U.setSoundState = function (on) {
    var b = $('btnSound'); if (b) { b.setAttribute('data-on', on ? 'true' : 'false'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '소리 ON' : '소리 OFF'; }
  };
  U.setPerfState = function (on) {
    var b = $('btnPerfToggle'); if (!b) return;
    b.setAttribute('data-on', on ? 'true' : 'false'); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '성능 수치: ON' : '성능 수치: OFF';
  };

  /* ---- 일시정지 ---- */
  U.showPause = function (run) {
    var body = $('pauseBody'); var html = '';
    var own = (run.effects && run.effects.owned) ? run.effects.owned : [];
    html += '<div class="ovSection">보유 조합 (' + own.length + ')</div>';
    if (!own.length) html += '<div class="pauseNone">아직 보유한 조합이 없다 — 게임을 클리어하면 조합 카드를 고른다.</div>';
    else {
      for (var i = 0; i < own.length; i++) {
        var d = E.defOf(own[i]); if (!d) continue;
        html += '<div class="pauseItem" data-grade="' + d.grade + '">' +
          '<div class="pArt"><canvas class="miniCv" data-kind="effect" data-id="' + d.id + '"></canvas></div>' +
          '<div class="pText"><div class="pName">' + esc(d.name) + '<span class="pGrade">' + esc(gradeBadgeText(d.grade)) + '</span></div>' +
          (d.showTrigger ? '<div class="pDesc"><span class="plbl">조건</span>' + esc(d.trigger) + '</div>' : '') +
          '<div class="pDesc"><span class="plbl fx">효과</span>' + esc(d.effect) + '</div></div></div>';
      }
    }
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
    try { if (root.PinballApp && root.PinballApp.audio && root.PinballApp.audio.isEnabled) on = root.PinballApp.audio.isEnabled(); } catch (e) { on = true; }
    U.setSoundState(on);
    var pon = false;
    try { if (root.PinballPerf && root.PinballPerf.isOn) pon = root.PinballPerf.isOn(); } catch (e) { pon = false; }
    U.setPerfState(pon);
    $('screenPause').classList.remove('hidden');
    if (root.PinballMiniCards) { try { root.PinballMiniCards.start(body); } catch (e) { /* noop */ } }
  };
  U.hidePause = function () {
    var sp = $('screenPause'); if (sp) sp.classList.add('hidden');
    var body = $('pauseBody'); if (body) body.innerHTML = '';
    if (root.PinballMiniCards) { try { root.PinballMiniCards.stopAll(); } catch (e) { /* noop */ } }
  };

  /* ==========================================================================
   * update — phase 변화 감지 → 장면 렌더
   * ======================================================================== */
  U.update = function (run) {
    trackCombo(run);
    var phase = run.phase;
    var key = phase + ':' + run.phaseNo + ':' + run.seg + ':' + (run.nodeType || '') + ':' + (run.lastResult ? run.lastResult.kind + run.lastResult.score : '') + ':' + (run.event ? (run.event.id + ':' + (run.event.result != null ? 'r' : 'c')) : '') + ':' + (run.shop ? (run.shop.rerolls + ':' + run.shop.ballsBought + run.shop.facilityBought + run.shop.bought.join('')) : '') ;
    if (key !== U.lastPhaseKey && phase !== 'playing') {
      U.lastPhaseKey = key;
      document.getElementById('app').setAttribute('data-phase', phase);
      if (root.PinballMiniCards) { try { root.PinballMiniCards.stopAll(); } catch (e) { /* noop */ } }
      U.lastScore = -1; U.lastObjScore = -1; U.lastObjGoal = -1; U.lastBalls = -1; U.lastGoal = -1;
      if (phase === 'title') { showScene('scTitle'); showOverlay(''); U.refreshTitle(); }
      else if (phase === 'map') { showScene('scMap'); showOverlay(''); renderMap(run); }
      else if (phase === 'shop') { showScene('scShop'); showOverlay(''); renderShop(run); }
      else if (phase === 'event') { showScene('scEvent'); showOverlay(''); renderEvent(run); }
      else if (phase === 'clear') { showScene('scClear'); showOverlay(''); renderClear(run); }
      else if (phase === 'reward') { showScene(''); showOverlay('screenReward'); renderReward(run); }
      else if (phase === 'gameover' || phase === 'victory') { showScene(''); showOverlay('screenEnd'); renderEnd(run); }
      return;
    }
    if (phase === 'playing') {
      if (document.getElementById('app').getAttribute('data-phase') !== 'playing') {
        document.getElementById('app').setAttribute('data-phase', 'playing');
        showScene(''); showOverlay('');
        U.lastPhaseKey = ''; U.lastScore = -1; U.lastObjScore = -1; U.lastObjGoal = -1; U.lastBalls = -1; U.lastGoal = -1;
        U.chKey = undefined; U._bossLayout = undefined;
        /* v2.1: 이전 화면(보스전 등)의 상단 배너가 남아 일반전에 뜨지 않게 큐·타이머를 비운다 */
        U.bannerQueue.length = 0; U.bannerBusy = false; U.lastBannerKey = null;
        if (U.bannerTimer) { clearTimeout(U.bannerTimer); U.bannerTimer = null; }
        var bnEl = $('banner'); if (bnEl) { bnEl.classList.remove('show'); bnEl.textContent = ''; }
      }
      updateHud(run);
    }
  };

  root.PinballUI = U;
})(typeof globalThis !== 'undefined' ? globalThis : this);
