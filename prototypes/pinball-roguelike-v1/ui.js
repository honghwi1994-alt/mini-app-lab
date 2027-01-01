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
    /* v2.1.6 상단 스트립 칩(동적 생성 · 탭 → 상세 팝업) · 도감 버튼 · 도감 닫기 */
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
    /* v0.9.2: 도감 탭 [조합 카드 | 시설] */
    var cxt = $('codexTabs');
    if (cxt) cxt.addEventListener('click', function (ev) {
      var tb = ev.target && ev.target.closest ? ev.target.closest('[data-cxtab]') : null;
      if (!tb) return;
      ev.stopPropagation();
      U.setCodexTab(tb.getAttribute('data-cxtab'));
    });
    /* v0.9.2: 타이틀 도감 · 제작정보 버튼 + 모달 닫기 */
    var tc = $('btnTitleCodex');
    if (tc) { tc.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }); tc.addEventListener('click', function (ev) { ev.stopPropagation(); U.openCodex(); }); }
    var tr = $('btnTitleCredits');
    if (tr) { tr.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }); tr.addEventListener('click', function (ev) { ev.stopPropagation(); U.openCredits(); }); }
    var crc = $('btnCreditsClose');
    if (crc) { crc.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }); crc.addEventListener('click', function (ev) { ev.stopPropagation(); U.closeCredits(); }); }
    var crs = $('screenCredits');
    if (crs) crs.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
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
    /* v2.1.7: 보스전도 HP 바 + HP 수치 + 점수를 objRow 한 줄에 압축한다 — #scoreRow 는 항상 objRow 안(재배치 없음).
     *  HUD 줄 수가 일반전과 같아져 보드가 아래로 밀리지 않는다. data-boss 는 색·강조용. */
    if (U._bossLayout !== isBoss) {
      U._bossLayout = isBoss;
      var hudEl = $('hud');
      if (hudEl) hudEl.setAttribute('data-boss', isBoss ? '1' : '0');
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
    updateChallenge(run);
    if (run.banners.length) { for (var b = 0; b < run.banners.length; b++) U.enqueueBanner(run.banners[b]); run.banners.length = 0; }
    if (!U.bannerBusy && U.bannerQueue.length) showNextBanner();
  }

  /* ==========================================================================
   * v0.9 상단 1줄 액티브 스트립(~34px) — 보유 칩 최대 2개 상세:
   *   [● 이름(2자 약칭) 진행도·남은 시간] + 하단 실시간 채움 진행 바(.cfill · 등급색) + 나머지 +N + 도감
   *   · 보유 0개면 빈 칩 없이 문구만. 래퍼(#effectChips)는 pointer-events:none — .chip · #btnCodex 만 auto
   *   · 3상태 피드백 유지: 카운트 전진 민트 1px 펄스(240ms·쿨다운) / 달성 직전 코너 핍(CSS) / CLEAR 골드 플래시
   * ======================================================================== */
  U._chPrev = [null, null]; U._chPulseCd = [0, 0]; U._chPulseLog = []; U._chTimers = [null, null]; U._chStageKey = '';
  U._chipEls = []; U._chipMode = ''; U._chipKey = '';
  function nowMsUi() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  /* 칩 우측 진행/상태 텍스트 (v0.9): 이름 옆에 진행도·남은 시간을 한눈에
   *   진행  `2/3 · 4.2s` · 발동 `발동 중 · 5.1s` · 완료 `CLEAR` · 대기 `0/3` · 소모 `완료` · 쿨다운 `대기 · 3.2s` */
  function chipProgText(it) {
    if (!it) return '';
    if (it.clear) return 'CLEAR';
    var tl = (it.timeLeft != null) ? (Math.max(0, it.timeLeft).toFixed(1) + 's') : '';
    var ptxt = '';
    if (it.seq) {
      var len = it.seq.kind === 'flipper' ? it.seq.pattern.length : it.seq.nums.length;
      ptxt = (it.seq.lit || 0) + '/' + len;
    } else if (it.count != null && it.target) ptxt = it.count + '/' + it.target;
    if (it.state === 'active') return tl ? ('발동 중 · ' + tl) : (ptxt ? ('발동 중 · ' + ptxt) : '발동 중');
    if (it.state === 'spent') return '완료';
    if (it.state === 'cd') return tl ? ('대기 · ' + tl) : '대기';
    if (it.state === 'progress') {
      if (!ptxt) ptxt = '진행';
      return tl ? (ptxt + ' · ' + tl) : ptxt;
    }
    /* idle 등 대기: 진행도 (예 0/3) */
    return ptxt || (it.state === 'progress' ? '진행' : '0/1');
  }
  U.chipProgText = chipProgText;
  /* v0.9 진행 바 채움 비율(0..1) — 현재/목표 비율 또는 효과 남은 시간 비율(it.barFrac) */
  function chipFillFrac(it) {
    if (!it) return 0;
    if (it.clear) return 1;
    if (it.state === 'spent') return 0;
    var f = (it.barFrac != null && isFinite(it.barFrac)) ? it.barFrac : 0;
    return Math.max(0, Math.min(1, f));
  }
  U.chipFillFrac = chipFillFrac;

  U.pulseChItem = function (idx, kind) {
    var el = U._chipEls && U._chipEls[idx]; if (!el) return false;
    var now = nowMsUi();
    if (kind === 'mint') {
      if (now - (U._chPulseCd[idx] || 0) < 240) return false;     // 연속 충돌 난사 방지
      U._chPulseCd[idx] = now;
      if (U._chTimers[idx]) clearTimeout(U._chTimers[idx]);
      el.classList.remove('chPulseMint'); el.classList.remove('chPulseClear'); void el.offsetWidth; el.classList.add('chPulseMint');
      U._chTimers[idx] = setTimeout(function () { el.classList.remove('chPulseMint'); }, 250);
      U._chPulseLog.push({ idx: idx, kind: 'mint', at: now });
      if (U._chPulseLog.length > 60) U._chPulseLog.shift();
      return true;
    }
    if (kind === 'clear') {
      if (U._chTimers[idx]) clearTimeout(U._chTimers[idx]);
      el.classList.remove('chPulseMint'); el.classList.remove('chPulseClear'); void el.offsetWidth; el.classList.add('chPulseClear');
      U._chTimers[idx] = setTimeout(function () { el.classList.remove('chPulseClear'); }, 270);
      U._chPulseLog.push({ idx: idx, kind: 'clear', at: now });
      if (U._chPulseLog.length > 60) U._chPulseLog.shift();
      return true;
    }
    return false;
  };
  U.getChPulseLog = function () { return U._chPulseLog.slice(); };

  function buildChipEl(idx, id) {
    var btn = document.createElement('button');
    btn.className = 'chip'; btn.type = 'button';
    btn.setAttribute('data-idx', String(idx)); btn.setAttribute('data-id', id);
    var dot = document.createElement('i'); dot.className = 'mdot';
    var sh = document.createElement('span'); sh.className = 'cshort';
    var pr = document.createElement('span'); pr.className = 'cprog';
    var fl = document.createElement('i'); fl.className = 'cfill'; fl.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot); btn.appendChild(sh); btn.appendChild(pr); btn.appendChild(fl);
    btn.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var k = parseInt(this.getAttribute('data-idx'), 10);
      if (U.isChipDetailOpen() && U._chipPopIdx === k) { U.hideChipDetail(); return; }
      U.showChipDetail(k);
    });
    return btn;
  }

  function updateChallenge(run) {
    var list = E.getChallengeHudList ? E.getChallengeHudList(run) : null;
    var items = (list && list.items) ? list.items : [];
    var more = (list && list.more) ? list.more : 0;
    var row = $('chipsRow');
    if (!row) { U._lastRun = run; U._lastChItems = items; return; }
    var stageKey = (run.phaseNo || 0) + '|' + (run.stageKind || '') + '|' + (run.world ? (run.world.table.stage || 0) : 0);
    if (U._chStageKey !== stageKey) {
      U._chStageKey = stageKey; U._chPrev = [null, null]; U._chPulseCd = [0, 0];
      U._chipKey = '';
      for (var ti = 0; ti < 2; ti++) {
        if (U._chTimers[ti]) { clearTimeout(U._chTimers[ti]); U._chTimers[ti] = null; }
      }
      if (U.isChipDetailOpen()) U.hideChipDetail();
    }
    var eliteEmpty = !!(run && run.stageKind === 'elite');
    var emptyHtml = eliteEmpty
      ? '<span class="chipEmpty eliteHint">장갑 2타 +600 · 순차 1→2→3 +1,000</span>'
      : '<span class="chipEmpty">보유 조합 없음</span>';
    var key = items.map(function (it) {
      return [it.id, it.state, it.clear ? 'C' : '', it.urgent ? 'U' : '', chipProgText(it), it.grade].join('|');
    }).join('##') + '#' + more + '#' + (items.length ? '' : emptyHtml);
    if (key !== U._chipKey) {
      U._chipKey = key;
      if (!items.length) {
        row.innerHTML = emptyHtml;
        U._chipEls = []; U._chipMode = 'empty';
        U.dbg.domWrites++;
      } else {
        var same = (U._chipMode === 'chips') && U._chipEls && U._chipEls.length === items.length;
        if (same) {
          for (var s = 0; s < items.length; s++) {
            if (!U._chipEls[s] || U._chipEls[s].getAttribute('data-id') !== items[s].id) { same = false; break; }
          }
        }
        if (!same) {
          row.innerHTML = '';
          U._chipEls = [];
          for (var c = 0; c < items.length; c++) {
            var el = buildChipEl(c, items[c].id);
            row.appendChild(el); U._chipEls.push(el); U.dbg.domWrites++;
          }
          U._chipMode = 'chips';
        }
        var E2 = root.PinballEffects;
        for (var k = 0; k < items.length; k++) {
          var it = items[k], cel = U._chipEls[k];
          if (!cel) continue;
          var effState = it.clear ? 'clear' : (it.urgent ? 'urgent' : it.state);
          setAttr(cel, 'data-state', effState);
          setAttr(cel, 'data-grade', it.grade);
          var shortTxt = (E2 && E2.shortOf) ? E2.shortOf(it.id) : String(it.name || '').slice(0, 2);
          var pTxt = chipProgText(it);
          var shEl = cel.querySelector('.cshort'), prEl = cel.querySelector('.cprog');
          if (shEl && shEl.textContent !== shortTxt) { shEl.textContent = shortTxt; U.dbg.domWrites++; }
          if (prEl && prEl.textContent !== pTxt) { prEl.textContent = pTxt; U.dbg.domWrites++; }
          var aria = it.name + ' ' + pTxt;
          if (cel.getAttribute('aria-label') !== aria) cel.setAttribute('aria-label', aria);
        }
        var moreEl = row.querySelector('.chipMore');
        if (more > 0) {
          if (!moreEl || !moreEl.parentNode) { moreEl = document.createElement('span'); moreEl.className = 'chipMore'; row.appendChild(moreEl); U.dbg.domWrites++; }
          setTxt(moreEl, '+' + more);
        } else if (moreEl && moreEl.parentNode) {
          moreEl.parentNode.removeChild(moreEl); U.dbg.domWrites++;
        }
      }
    }
    // v0.9 실시간 채움 진행 바 — text 키 변경과 무관하게 매 프레임 barFrac 비율을 .cfill scaleX 로 반영
    if (items.length) {
      for (var fi2 = 0; fi2 < items.length; fi2++) {
        var cel2 = U._chipEls[fi2];
        if (!cel2) continue;
        var fEl = cel2.querySelector ? cel2.querySelector('.cfill') : null;
        if (!fEl) continue;
        var frac2 = chipFillFrac(items[fi2]);
        if (cel2._chFrac == null || Math.abs(cel2._chFrac - frac2) > 0.004) {
          cel2._chFrac = frac2;
          if (fEl.style.transform !== 'scaleX(' + frac2.toFixed(3) + ')') fEl.style.transform = 'scaleX(' + frac2.toFixed(3) + ')';
        }
      }
    }
    // v2.1.6 상태 전이 감지 → 펄스 (카운트 전진 = 민트 / CLEAR = 골드)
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
    U._lastRun = run; U._lastChItems = items;
  }

  /* ==== v2.1.6 칩 상세 팝업 (상단 스트립 바로 아래 배치 · 아치/플리퍼 침범 최소) ==== */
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
    var id = it ? it.id : null;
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
    // 스트립 바로 아래에 배치 — 보스전(점수 줄 추가)에서도 HUD 하단 기준으로 자동 이동
    var hud = $('hud'), app = $('app');
    if (hud && app) {
      var hr = hud.getBoundingClientRect(), ar = app.getBoundingClientRect();
      pop.style.top = Math.max(0, Math.round(hr.bottom - ar.top + 5)) + 'px';
    }
    var wasOpen = U.isChipDetailOpen();
    if (!wasOpen) {
      var cpNow = $('chipPopNow');
      if (cpNow) cpNow.innerHTML = '<span class="cpPauseIc">⏸</span> 일시정지 중 — 닫으면 계속';
    }
    pop.classList.remove('hidden');
    U._chipPopIdx = idx;
    /* v2.1.7: 팝업이 열려 있는 동안 게임 자동 일시정지 (닫을 때 onChipPop(false) 로 복원) */
    if (!wasOpen && U.handlers && U.handlers.onChipPop) U.handlers.onChipPop(true);
    return true;
  };
  U.hideChipDetail = function () {
    var pop = $('chipPop');
    var wasOpen = U.isChipDetailOpen();
    if (pop) pop.classList.add('hidden');
    U._chipPopIdx = -1;
    /* v2.1.7: 실제로 열려 있던 팝업을 닫을 때만 일시정지 해제 콜백 (도감 전환 시에도 순서 보장) */
    if (wasOpen && U.handlers && U.handlers.onChipPop) U.handlers.onChipPop(false);
    return true;
  };
  U.isChipDetailOpen = function () { var pop = $('chipPop'); return !!(pop && !pop.classList.contains('hidden')); };

  /* ==== v2.1.5 조합 도감 (17종 조건·효과·범위·규칙 + 미니루프) · v0.9.2 [조합 카드 | 시설] 탭 ==== */
  var CODEX_GRADES = ['NORMAL', 'SPECIAL', 'RARE', 'LEGEND'];
  var CODEX_NOTE_CARDS = '모든 조건 카운터는 실제 물리 타격만 집계한다 — 가상 타격 미반영 · 판정 범위 [ball] 공별 / [table] 테이블 / [stage] 스테이지';
  var CODEX_NOTE_FAC = '시설은 실제 물리 타격만으로 성장한다 — 가상 타격 미반영 · 런이 끝나면 Lv.1 로 초기화 · 수치는 collision.js 상수에서 실시간 반영';
  var codexTab = 'cards';
  function updateCodexTabs() {
    var tabs = $('codexTabs');
    if (tabs) {
      var bs = tabs.querySelectorAll('[data-cxtab]');
      for (var i = 0; i < bs.length; i++) {
        var on = bs[i].getAttribute('data-cxtab') === codexTab;
        bs[i].classList.toggle('on', on);
        bs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      }
    }
    var tt = $('codexTitleText'); if (tt) tt.textContent = (codexTab === 'facility') ? '시설 도감' : '조합 도감';
    var cnt = $('codexCount'); if (cnt) cnt.style.display = (codexTab === 'facility') ? 'none' : '';
    var note = $('codexNote'); if (note) note.textContent = (codexTab === 'facility') ? CODEX_NOTE_FAC : CODEX_NOTE_CARDS;
  }
  /* v0.9.2 시설 탭 — 업그레이드 시설 3군(실제 픽셀 스프라이트 LV.1~3 + 성장 임계·배율은 collision.js 상수) + 기타 장치 */
  function renderCodexFacility() {
    var FC = root.PinballCollision;
    var body = $('codexBody');
    if (!FC || !body) return 0;
    var kinds = FC.FACILITY_KINDS || ['bumper', 'target', 'sling'];
    var meta = FC.FACILITY_META || {};
    var growth = FC.FACILITY_GROWTH || {};
    var mult = FC.FACILITY_LV_MULT || { 1: 1.0, 2: 1.2, 3: 1.4 };
    var bases = FC.BASE_SCORES || {};
    var run = U._lastRun;
    var active = !!(run && run.phase === 'playing' && run.facilityGrowth);
    var fmtM = function (v) { return '×' + (Math.round((v || 1) * 100) / 100).toFixed(1); };
    var html = '';
    if (root.PinballMiniCards) { try { root.PinballMiniCards.stopAll(); } catch (e) { /* noop */ } }
    for (var k = 0; k < kinds.length; k++) {
      var kind = kinds[k], gm = meta[kind] || {}, g = growth[kind] || { lv2: 0, lv3: 0 };
      var fg = (run && run.facilityGrowth && run.facilityGrowth[kind]) ? run.facilityGrowth[kind] : { hits: 0, lv: 1 };
      var curLv = active ? (fg.lv || 1) : 0;
      var lv2 = g.lv2, lv3 = g.lv3;
      var rows = '<div class="fxRow' + (curLv === 1 ? ' cur' : '') + '" data-lv="1"><span class="lv">Lv.1</span>0회~ · 기본 ' + (bases[kind] || 0) + '점<span class="mul">' + fmtM(mult[1]) + '</span></div>' +
                 '<div class="fxRow' + (curLv === 2 ? ' cur' : '') + '" data-lv="2"><span class="lv">Lv.2</span>' + lv2 + '회~<span class="mul">' + fmtM(mult[2]) + '</span></div>' +
                 '<div class="fxRow' + (curLv === 3 ? ' cur' : '') + '" data-lv="3"><span class="lv">Lv.3</span>' + lv3 + '회~<span class="mul">' + fmtM(mult[3]) + '</span></div>';
      var nowTxt = '';
      if (active) {
        var prog = (fg.lv >= 3) ? '최고 Lv.3' : ((fg.hits || 0) + '/' + (fg.lv === 1 ? lv2 : lv3) + '회');
        nowTxt = '<span class="fxNow">현재 Lv.' + (fg.lv || 1) + ' · ' + prog + '</span>';
      }
      var sprs = '';
      for (var lv = 1; lv <= 3; lv++) {
        sprs += '<div class="fxLv' + (curLv === lv ? ' cur' : '') + '" data-lv="' + lv + '">' +
                '<img src="art_' + kind + '_lv' + lv + '.webp" alt="' + esc(gm.name || kind) + ' LV.' + lv + '" draggable="false">' +
                '<span class="fxLvT">LV.' + lv + '</span></div>';
      }
      html += '<div class="fxCard" data-kind="' + kind + '">' +
        '<div class="fxSprites">' + sprs + '</div>' +
        '<div class="fxInfo">' +
          '<div class="fxTop"><span class="fxName">' + esc(gm.name || kind) + '</span><span class="fxObj">' + esc(gm.obj || '') + '</span>' + nowTxt + '</div>' +
          '<div class="fxRows">' + rows + '</div>' +
        '</div></div>';
    }
    html += '<div class="cxGrade">기타 장치</div>' +
      '<div class="fxEtc">' +
        '<div class="fxEtcRow"><b>SAVE!</b>왼쪽 아웃레인 1회 구제 — 스테이지마다 1회 재충전</div>' +
        '<div class="fxEtcRow"><b>롤오버 게이트</b>상단 아치 안쪽 통과 보너스 (+40점 · 필드 중앙으로 약한 유도)</div>' +
        '<div class="fxEtcRow"><b class="g">스킬샷 구멍</b>Stage 1 상단 아치 개방부 — 발사 게이지에 맞춰 구멍으로 통과</div>' +
        '<div class="fxEtcRow"><b class="g">보스 약점 코어</b>보스전 중앙 약점 타깃 — 직접 −10 HP · Phase 2·3 은 보호막·약점 이동 기믹</div>' +
      '</div>';
    body.innerHTML = html;
    updateCodexTabs();
    return kinds.length;
  }
  U.getCodexTab = function () { return codexTab; };
  U.setCodexTab = function (tab) {
    codexTab = (tab === 'facility') ? 'facility' : 'cards';
    U.renderCodex();
    var cb = $('codexBody'); if (cb) cb.scrollTop = 0;
    return codexTab;
  };
  U.renderCodex = function () {
    if (codexTab === 'facility') return renderCodexFacility();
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
    updateCodexTabs();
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

  /* ==== v0.9.2 제작정보 모달 (타이틀 하단 '제작정보 v0.9.2') ==== */
  var CREDITS_HTML = [
    '<div class="crSec">v0.9.2 — STARFALL GARDEN 폴리시</div>',
    '<ul class="crList">',
    '<li>보스 맵 안쪽 곡선 레일·가로 지지대를 지우고, 그 자리에 평면 덩굴 인레이를 새겼다 (바깥쪽 레일 = 물리 벽 1:1)</li>',
    '<li>보스전 <b>길게 눌러 발사</b> 안내 필이 타깃 3과 닿지 않게 위로 조정</li>',
    '<li>타이틀에 <b>도감</b> · <b>제작정보 v0.9.2</b> 버튼과 © 홍크크 표시 추가</li>',
    '<li>도감에 <b>조합 카드 | 시설</b> 탭 — 시설 3군의 LV.1~3 픽셀 스프라이트·성장 조건·배율·현재 진행도 표시</li>',
    '<li>Phase 2·3 목표 점수 상향 (P2 12,000 / 24,000 · P3 25,000 / 40,000) · 보스 HP 60 / 100 / 140 유지</li>',
    '<li>Phase 2 보스 <b>보호막</b> 기믹 — HP 50% 이하(≤ 50)에서 전개, 타깃 1→2→3 또는 범퍼 A·B·C 로 파괴 → 5초 약점 노출 ×1.5</li>',
    '<li>Phase 3 보스는 보호막(HP 50% 이하 ≤ 70) + 직접 타격 3회마다 <b>약점 위치가 좌·중·우로 이동</b></li>',
    '<li>시설 레벨업 속도 완만화 — 범퍼 30/80 · 타깃 25/65 · 슬링 18/45회</li>',
    '<li>보스전 범퍼·타깃·슬링 최신 VFX 복구 · 왼쪽 아웃레인 입구 황동 러버 포스트 추가(직행 완화)</li>',
    '</ul>',
    '<div class="crSec">v0.9 — 혜성 꼬리 리본 · 스킬샷 구멍</div>',
    '<ul class="crList">',
    '<li>공 잔상을 좌표 히스토리 테이퍼드 리본(아이보리→민트→골드)으로 교체</li>',
    '<li>Stage 1 상단 아치 꼭대기 상시 개방 스킬샷 구멍 · 상단 액티브 스트립 34px 진행 바</li>',
    '<li>타겟 간격 확대 · 범퍼 반경 조정(물리↔배경 아트 1:1) · 보스 첫 발사 궤적 교정</li>',
    '</ul>',
    '<div class="crSec">v2.1.x — STARFALL GARDEN 별빛 정원</div>',
    '<ul class="crList">',
    '<li>17종 조합 카드 · 5종 시너지 · 3 Phase × 6구간 로그라이트 런 (일반 → 조합 카드 → 정예 → 보상 → 상점·이벤트 → 보스)</li>',
    '<li>시설 3군(별꽃 범퍼 · 달빛 열매 · 탄성 덩굴) 자동 성장 Lv.1~3 · 황동 아치 레일 · 보스 약점 코어</li>',
    '<li>6종 VFX 시트 · 17종 미니 루프 · SAVE! 왼쪽 아웃레인 구제 · 롤오버 게이트</li>',
    '</ul>',
    '<div class="crSec">© 2026 홍크크 · STARFALL GARDEN</div>'
  ].join('');
  U.isCreditsOpen = function () { var el = $('screenCredits'); return !!(el && !el.classList.contains('hidden')); };
  U.openCredits = function () {
    var el = $('screenCredits'); if (!el) return false;
    var body = $('creditsBody'); if (body && !body._filled) { body.innerHTML = CREDITS_HTML; body._filled = true; }
    el.classList.remove('hidden');
    if (body) body.scrollTop = 0;
    return true;
  };
  U.closeCredits = function () {
    var el = $('screenCredits'); if (!el || el.classList.contains('hidden')) return false;
    el.classList.add('hidden');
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
