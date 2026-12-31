/* ============================================================================
 * minicards.js — v1.7.0 STARFALL GARDEN 미니루프 17종: ref8 PNG 스프라이트 시트 + 2.1초 점등 오버레이
 * ----------------------------------------------------------------------------
 *  · 사용자 확정: "그냥 PNG 그대로 붙일래?" → ref8 17칸의 중앙 도식 영역을 정밀 crop 해
 *    starfall-miniloop17.png (824×164 · 팔레트 PNG) 1장으로 패킹한 스프라이트 시트를 그대로 그린다.
 *  · 잘라낸 것: 바깥 카드 테두리 · 카드 제목 · 우상단 체크() · 맨 아래 중복 캡션.
 *  · 덮어쓴/교정한 것 (effects.js 기준):
 *      - N08 별씨앗 수집 : "+1 coin" 오기재 → "+1" (보너스 재화 +1) · 하단 진행률 핍 3칸 유지
 *      - S16 마지막 꽃잎 : "Auto Trigger" → AUTO 배지 (showTrigger:false · 체크 없음)
 *      - N04 뿌리의 가호 : "L → R Lane" → "L → R Flip" (플리퍼 양쪽 받기)
 *      - S14 수호 꽃받침 : 체크 없이 진행률 핍 5칸
 *  · 2.1초 점등 오버레이 (B안 유지):
 *      0~0.7s 좌측 트리거 은은한 강조 → 0.7~1.1s 중앙 화살표 번쩍 →
 *      1.1~1.85s 우측 이펙트 강조 → 1.85~2.1s 휴지.
 *  · 캔버스는 카드 좌측 장식 프레임 안의 .miniCv 슬롯 (CSS 122×78 · 내부 183×117 @dpr1.5) —
 *    imageSmoothingEnabled=false 픽셀 확대. 화면이 닫히면 stopAll() 로 rAF 즉시 정지.
 *  · 화면에 박자(비트) 용어 문구 0건. dpr 상한 1.5.
 * ========================================================================== */
(function (root) {
  'use strict';

  var MAX_DPR = 1.5;
  var LOOP_MS = 2100;
  var W = 127, H = 81;              // .miniCv CSS 슬롯 (127×81)
  var GW = 64, GH = 20;             // 호환용 논리 그리드 상수 (v1.6.x 규격 유지)

  /* ── 팔레트 ─────────────────────────────────────────────────────── */
  var PAL = {
    gold: '#F3C052', goldHi: '#FFE89E', brass: '#C9A96E', cream: '#F5EBD6', white: '#FFFDF5',
    mint: '#3FE0C5', mintHi: '#A8FFF0', purple: '#B57CFF', purpleHi: '#D9B8FF',
    amber: '#FF8A3D', amberHi: '#FFC58A', ink: '#060B14'
  };

  /* ── ref8 스프라이트 시트 (824×164 · 팔레트 PNG) ─────────────────────
   *  CELL[id] = [sx, sy, sw, sh] — 3px 아트 그리드에서 1/3 로 다운샘플한 네이티브 픽셀 crop. */
  var SHEET_SRC = 'starfall-miniloop17.png';
  var SHEET_W = 824, SHEET_H = 164;
  var CELL = {
    N01: [2, 2, 105, 37], N02: [109, 2, 105, 37], N03: [216, 2, 106, 37], N04: [324, 2, 106, 37],
    N05: [432, 2, 106, 37], N06: [540, 2, 105, 37], N08: [647, 2, 105, 37],
    S11: [2, 41, 158, 38], S13: [162, 41, 163, 38], S14: [327, 41, 163, 38], S16: [492, 41, 165, 38], S17: [659, 41, 163, 38],
    R19: [2, 81, 183, 41], R20: [187, 81, 183, 41], R21: [372, 81, 183, 41],
    L26: [2, 124, 171, 38], L27: [175, 124, 171, 38]
  };
  var PIPS = { N08: 3, S14: 5 };             // 진행률 핍 (체크 대신) — effects.js 기준

  /* 기존 호환 메타 (도식 코드) — 실제 수치는 effects.js 정의를 따른다 */
  var MINI_LOOP_SPECS = {
    N01: { trig: 'B3', sep: '→', eff: 'P40', accent: '#3FE0C5' },
    N02: { trig: 'T2', sep: '→', eff: 'M300', accent: '#3FE0C5' },
    N03: { trig: 'LR', sep: '→', eff: 'W6S', accent: '#3FE0C5' },
    N04: { trig: 'L2R', sep: '→', eff: 'G1', accent: '#3FE0C5' },
    N05: { trig: 'H4', sep: '→', eff: 'M500', accent: '#3FE0C5' },
    N06: { trig: 'D3', sep: '→', eff: 'SLW', accent: '#3FE0C5' },
    N08: { trig: 'T123', sep: '→', eff: 'C+1', accent: '#F3C052' },
    S11: { trig: 'LRL', sep: '→', eff: 'B2', accent: '#3FE0C5' },
    S13: { trig: 'ABC', sep: '→', eff: 'WV_N', accent: '#3FE0C5' },
    S14: { trig: 'H5', sep: '→', eff: 'GD30', accent: '#3FE0C5' },
    S16: { trig: 'AUTO', sep: '→', eff: 'SAV1', accent: '#F3C052' },
    S17: { trig: 'TT2', sep: '→', eff: 'M1200', accent: '#F3C052' },
    R19: { trig: 'LRLT', sep: '→', eff: 'B3_30', accent: '#F3C052' },
    R20: { trig: 'ABC4', sep: '→', eff: 'BL_W', accent: '#FF8A3D' },
    R21: { trig: '123O', sep: '⇒', eff: 'J2500', accent: '#F3C052' },
    L26: { trig: '2B2T', sep: '→', eff: 'RX15', accent: '#B57CFF' },
    L27: { trig: 'LR4T', sep: '→', eff: 'PR_HP', accent: '#3FE0C5' }
  };
  var LOOPS = (function () {
    var out = {}, E = root.PinballEffects, list = (E && E.EFFECTS) ? E.EFFECTS : [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      out[d.id] = { trigger: d.trigger, effect: d.effect, showTrigger: !!d.showTrigger };
    }
    return out;
  })();

  /* ── 스프라이트 시트 로더 ───────────────────────────────────────── */
  var sheetImg = null, sheetState = 'idle';    // idle → loading → ready | error
  function loadSheet() {
    if (sheetState !== 'idle') return;
    if (typeof root.Image === 'undefined') { sheetState = 'error'; return; }
    sheetState = 'loading';
    var img = new root.Image();
    img.onload = function () { sheetState = 'ready'; };
    img.onerror = function () { sheetState = 'error'; };
    img.src = SHEET_SRC;
    sheetImg = img;
  }

  /* ── 한 장면 그리기 (2.1초 타임라인) ─────────────────────────────── */
  var T_TRIG = 0.70, T_ARROW = 1.10, T_EFF = 1.85;      // 초 단위

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    ctx.lineTo(x + w, y + h - r); ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    ctx.closePath();
  }

  function drawPips(ctx, n, cx, y, px, accent, prog) {
    // 진행률 핍: n칸, prog(0..1) 만큼 채움 (점등 박자에 맞춰 함께 차오른다)
    var gap = px * 2, size = px * 3;
    var total = n * size + (n - 1) * gap;
    var x0 = cx - total / 2;
    for (var i = 0; i < n; i++) {
      var x = x0 + i * (size + gap);
      ctx.fillStyle = 'rgba(4,6,13,0.9)';
      ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
      ctx.fillStyle = '#3A3020';
      ctx.fillRect(x, y, size, size);
      var thr = (i + 1) / n;
      if (prog >= thr - 0.001) {
        ctx.fillStyle = accent;
        ctx.fillRect(x, y, size, size);
        ctx.fillStyle = PAL.goldHi;
        ctx.fillRect(x, y, size, Math.max(1, Math.floor(px)));
      }
    }
  }

  function drawFrame(ctx, id, p, state, lay) {
    var cell = CELL[id];
    if (!cell) return;
    var spec = MINI_LOOP_SPECS[id] || { accent: PAL.mint };
    var cw = lay.cw, ch = lay.ch;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;

    var st = state || 'ACTIVE';
    var alpha = st === 'DONE' ? 0.45 : (st === 'IDLE' ? 0.72 : 1);
    var pp = p - Math.floor(p);
    var t = pp * (LOOP_MS / 1000);                 // 0..2.1s
    var trigLit = t < T_TRIG;
    var arrowLit = t >= T_TRIG && t < T_ARROW;
    var effLit = t >= T_ARROW && t < T_EFF;
    var kTrig = Math.max(0, Math.min(1, t / T_TRIG));
    var kArrow = arrowLit ? (t - T_TRIG) / (T_ARROW - T_TRIG) : (t >= T_ARROW ? 1 : 0);
    var kEff = Math.max(0, Math.min(1, (t - T_ARROW) / (T_EFF - T_ARROW)));
    if (t >= T_EFF) kEff = 0;                       // 휴지: 이펙트 소등

    if (sheetState === 'idle') loadSheet();
    var hasPips = !!PIPS[id];
    var pipBand = hasPips ? Math.round(ch * 0.16) : 0;
    var availH = ch - pipBand;

    if (sheetState !== 'ready' || !sheetImg) {
      // 시트 로딩 전/실패: 자리 표시 (박스 + 점등만)
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#0C1522';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#4B3D24';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
      ctx.globalAlpha = 1;
      drawOverlay(ctx, id, spec, cw, availH, 0, 0, cw, availH, trigLit, arrowLit, effLit, kTrig, kArrow, kEff, alpha);
      if (hasPips) drawPips(ctx, PIPS[id], cw / 2, ch - pipBand + Math.round(pipBand * 0.25), Math.max(1, Math.round(cw / 60)), spec.accent, effLit ? kEff : (t >= T_EFF ? 0 : 0));
      return;
    }

    var sw = cell[2], sh = cell[3];
    var scale = Math.min(cw / sw, availH / sh);
    var dw = sw * scale, dh = sh * scale;
    var dx = Math.floor((cw - dw) / 2);
    var dy = Math.floor((availH - dh) / 2);

    ctx.globalAlpha = alpha;
    ctx.drawImage(sheetImg, cell[0], cell[1], sw, sh, dx, dy, dw, dh);
    ctx.globalAlpha = 1;

    // 2.1초 점등 오버레이 — 스프라이트 위에 얇게 얹는다 (원본 픽셀은 살아 있게)
    drawOverlay(ctx, id, spec, cw, availH, dx, dy, dw, dh, trigLit, arrowLit, effLit, kTrig, kArrow, kEff, alpha);

    // N08 / S14 진행률 핍 (체크 없음)
    if (hasPips) {
      var prog = effLit ? kEff : (t >= T_EFF ? 0 : 0);
      drawPips(ctx, PIPS[id], cw / 2, ch - pipBand + Math.round(pipBand * 0.22), Math.max(1, Math.round(cw / 64)), spec.accent, prog);
    }
    ctx.globalAlpha = 1;
  }

  /* 좌측 트리거(0~38%) · 중앙 화살표(40~58%) · 우측 이펙트(62~100%) 구간 강조 — 얇고 은은하게 */
  function drawOverlay(ctx, id, spec, cw, ch, dx, dy, dw, dh, trigLit, arrowLit, effLit, kTrig, kArrow, kEff, alpha) {
    var acc = spec.accent || PAL.mint;
    var xArr0 = dx + dw * 0.40, xArr1 = dx + dw * 0.58;
    var xTrig0 = dx + dw * 0.015, xTrig1 = dx + dw * 0.385;
    var xEff0 = dx + dw * 0.615, xEff1 = dx + dw * 0.985;
    var r = Math.max(3, Math.round(dw / 44));
    var py = dy + dh * 0.06, ph = dh * 0.88;
    ctx.save();
    ctx.globalAlpha = 1;

    if (trigLit) {
      var st = Math.sin(kTrig * Math.PI);
      ctx.fillStyle = hexA(acc, (0.05 + 0.10 * st) * alpha);
      rr(ctx, xTrig0, py, xTrig1 - xTrig0, ph, r); ctx.fill();
      ctx.strokeStyle = hexA(acc, (0.30 + 0.45 * st) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, xTrig0 + 0.6, py + 0.6, xTrig1 - xTrig0 - 1.2, ph - 1.2, r); ctx.stroke();
      // 좌→우 스캔 라인 (얇게)
      var sx = xTrig0 + 2 + (xTrig1 - xTrig0 - 4) * kTrig;
      ctx.fillStyle = hexA(PAL.white, 0.30 * alpha);
      ctx.fillRect(Math.round(sx), py + 3, 1.5, ph - 6);
    }
    if (arrowLit) {
      var pu = Math.sin(kArrow * Math.PI);
      ctx.fillStyle = hexA(PAL.goldHi, (0.07 + 0.15 * pu) * alpha);
      rr(ctx, xArr0, dy + dh * 0.22, xArr1 - xArr0, dh * 0.56, r); ctx.fill();
      ctx.strokeStyle = hexA(PAL.white, (0.35 + 0.45 * pu) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, xArr0 + 0.6, dy + dh * 0.22 + 0.6, xArr1 - xArr0 - 1.2, dh * 0.56 - 1.2, r); ctx.stroke();
    }
    if (effLit) {
      var se = Math.sin(kEff * Math.PI);
      ctx.fillStyle = hexA(acc, (0.05 + 0.11 * se) * alpha);
      rr(ctx, xEff0, py, xEff1 - xEff0, ph, r); ctx.fill();
      ctx.strokeStyle = hexA(PAL.goldHi, (0.32 + 0.45 * se) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, xEff0 + 0.6, py + 0.6, xEff1 - xEff0 - 1.2, ph - 1.2, r); ctx.stroke();
      // 반짝임 2점
      ctx.fillStyle = hexA(PAL.white, 0.8 * se * alpha);
      var px1 = xEff0 + (xEff1 - xEff0) * 0.18, py1 = py + ph * 0.14;
      ctx.fillRect(Math.round(px1) - 3, Math.round(py1), 7, 1);
      ctx.fillRect(Math.round(px1), Math.round(py1) - 3, 1, 7);
      var px2 = xEff0 + (xEff1 - xEff0) * 0.86, py2 = py + ph * 0.86;
      ctx.fillRect(Math.round(px2) - 2, Math.round(py2), 5, 1);
      ctx.fillRect(Math.round(px2), Math.round(py2) - 2, 1, 5);
    }
    ctx.restore();
  }

  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    a = Math.max(0, Math.min(1, a));
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
  }

  /* 레이아웃: 캔버스 내부 픽셀 크기 그대로 사용 (내부 183×117 @dpr1.5) */
  function layoutFor(cw, ch) {
    return { cw: cw, ch: ch, px: Math.max(1, Math.floor(cw / 64)), ox: 0, oy: 0 };
  }

  /* 기존 API 호환 진입점: drawEffect(ctx, id, p [, state]) */
  function drawEffect(ctx, id, p, state) {
    p = (p == null) ? 0 : p;
    drawFrame(ctx, id, p, state || 'ACTIVE', layoutFor(183, 117));
  }
  function drawOnCanvas(ctx, cv, id, p, state) {
    drawFrame(ctx, id, p == null ? 0 : p, state || 'ACTIVE', layoutFor(cv.width, cv.height));
  }

  /* ── rAF 루프 관리 (화면이 닫히면 반드시 stopAll) ─────────────────── */
  var items = [];
  var rafId = 0;
  function nowMs() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
  function getDpr() { return Math.min((root.devicePixelRatio || 1), MAX_DPR); }

  function prepare(cv) {
    var dpr = getDpr();
    var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    var ctx = cv.getContext('2d');
    if (!ctx) return null;
    return { ctx: ctx, dpr: dpr };
  }

  function tick(ts) {
    rafId = 0;
    if (!items.length) return;
    var t = (typeof ts === 'number' ? ts : nowMs());
    var phase = (t % LOOP_MS) / LOOP_MS;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (!it.cv || !it.cv.isConnected) { items.splice(i, 1); continue; }
      var pr = it.ctx ? null : prepare(it.cv);
      if (pr) { it.ctx = pr.ctx; it.dpr = pr.dpr; }
      if (!it.ctx) continue;
      var state = it.cv.getAttribute ? (it.cv.getAttribute('data-state') || 'ACTIVE') : 'ACTIVE';
      drawOnCanvas(it.ctx, it.cv, it.id, phase, state);
    }
    if (items.length) rafId = root.requestAnimationFrame(tick);
  }

  function stopAll() {
    items.length = 0;
    if (rafId && root.cancelAnimationFrame) {
      try { root.cancelAnimationFrame(rafId); } catch (e) { /* noop */ }
    }
    rafId = 0;
  }

  function start(container) {
    stopAll();
    if (!container || !container.querySelectorAll) return 0;
    loadSheet();
    var cvs = container.querySelectorAll('canvas.miniCv');
    for (var i = 0; i < cvs.length; i++) {
      var cv = cvs[i];
      var pr = prepare(cv);
      if (!pr) continue;
      var entry = { cv: cv, ctx: pr.ctx, dpr: pr.dpr, id: cv.getAttribute('data-id') || '' };
      items.push(entry);
      drawOnCanvas(pr.ctx, cv, entry.id, 0, (cv.getAttribute && cv.getAttribute('data-state')) || 'ACTIVE');
    }
    if (items.length && !rafId && root.requestAnimationFrame) rafId = root.requestAnimationFrame(tick);
    return items.length;
  }

  root.PinballMiniCards = {
    MAX_DPR: MAX_DPR,
    LOOP_MS: LOOP_MS,
    W: W, H: H, GW: GW, GH: GH,
    SHEET_SRC: SHEET_SRC, SHEET_W: SHEET_W, SHEET_H: SHEET_H,
    CELL: CELL, PIPS: PIPS,
    T_TRIG: T_TRIG, T_ARROW: T_ARROW, T_EFF: T_EFF,
    MINI_LOOP_SPECS: MINI_LOOP_SPECS,
    LOOPS: LOOPS,
    drawEffect: drawEffect,
    drawOnCanvas: drawOnCanvas,
    layoutFor: layoutFor,
    start: start,
    stopAll: stopAll,
    sheetState: function () { return sheetState; },
    activeCount: function () { return items.length; },
    isRunning: function () { return !!rafId; },
    getDpr: getDpr
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
