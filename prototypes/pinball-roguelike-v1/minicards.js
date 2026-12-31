/* ============================================================================
 * minicards.js — v1.8.0 STARFALL GARDEN 미니루프 17종: ref8 HD PNG(1648×328) + 17칸 정중앙 bbox 점등 오버레이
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

  /* ── ref8 HD 스프라이트 시트 (1648×328 · 풀컬러 PNG, 2×) ─────────────────
   *  v1.8.0: 17칸 우상단 체크 배지 제거 · N08 과녁 3개+"+1" · N04 "L → R Flip" · S16 AUTO 배지 로 직접 픽셀 교정.
   *  CELL[id] = [sx, sy, sw, sh] — 시트 픽셀 crop (meta_miniloop_hd.json cell2x 그대로). */
  var SHEET_SRC = 'starfall-miniloop17.webp';
  var SHEET_W = 1648, SHEET_H = 328;
  var CELL = {
    N01: [4, 4, 210, 74], N02: [218, 4, 210, 74], N03: [432, 4, 212, 74], N04: [648, 4, 212, 74],
    N05: [864, 4, 212, 74], N06: [1080, 4, 210, 74], N08: [1294, 4, 210, 74], S11: [4, 82, 316, 76],
    S13: [324, 82, 326, 76], S14: [654, 82, 326, 76], S16: [984, 82, 330, 76], S17: [1318, 82, 326, 76],
    R19: [4, 162, 366, 82], R20: [374, 162, 366, 82], R21: [744, 162, 366, 82], L26: [4, 248, 342, 76],
    L27: [350, 248, 342, 76]
  };
  /* 17칸 정중앙 점등 박스 — 교정된 HD 시트에서 실제 (트리거/화살표/이펙트) 그룹 bbox 실측 (셀 로컬 px)
   *  [tx0,ty0,tx1,ty1, ax0,ay0,ax1,ay1, ex0,ey0,ex1,ey1] */
  var GROUPS = {
    N01: [8, 11, 87, 66, 94, 29, 117, 44, 131, 11, 193, 62],
    N02: [14, 11, 81, 66, 94, 28, 117, 44, 143, 11, 194, 62],
    N03: [6, 19, 88, 65, 90, 28, 119, 45, 133, 14, 198, 62],
    N04: [10, 12, 81, 62, 95, 28, 118, 44, 135, 18, 193, 62],
    N05: [13, 16, 84, 62, 95, 29, 118, 44, 144, 11, 181, 62],
    N06: [11, 14, 81, 62, 94, 28, 118, 44, 131, 12, 195, 62],
    N08: [9, 16, 84, 65, 94, 29, 118, 44, 149, 14, 176, 61],
    S11: [42, 13, 111, 63, 141, 28, 165, 46, 201, 15, 261, 63],
    S13: [39, 13, 129, 67, 152, 28, 176, 45, 198, 13, 292, 63],
    S14: [38, 19, 132, 63, 152, 28, 176, 47, 214, 10, 266, 63],
    S16: [37, 11, 125, 68, 152, 27, 176, 45, 211, 19, 269, 62],
    S17: [52, 14, 121, 67, 151, 28, 176, 47, 218, 13, 263, 63],
    R19: [53, 14, 146, 69, 171, 31, 196, 48, 216, 14, 322, 66],
    R20: [62, 15, 133, 66, 170, 31, 196, 48, 216, 13, 323, 66],
    R21: [45, 16, 153, 70, 171, 31, 195, 48, 232, 16, 300, 66],
    L26: [34, 10, 136, 60, 158, 25, 183, 43, 204, 8, 308, 60],
    L27: [39, 9, 140, 64, 164, 25, 189, 43, 219, 7, 307, 60]
  };
  var PAD_X = 5, PAD_Y = 4;                  // 점등 박스 여유 (셀 px)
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
    ctx.imageSmoothingEnabled = false;      // 오버레이·핍(픽셀 도형)은 crisp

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
    // v1.8.0 HD 시트는 1648×328 풀컬러 → 축소 시 부드러운 보간 (그리는 동안만 smoothing ON)
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sheetImg, cell[0], cell[1], sw, sh, dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;

    // 2.1초 점등 오버레이 — 17칸 실측 bbox 중심의 정중앙 박스
    drawOverlay(ctx, id, spec, cw, availH, dx, dy, dw, dh, trigLit, arrowLit, effLit, kTrig, kArrow, kEff, alpha);

    // N08 / S14 진행률 핍 (체크 없음)
    if (hasPips) {
      var prog = effLit ? kEff : (t >= T_EFF ? 0 : 0);
      drawPips(ctx, PIPS[id], cw / 2, ch - pipBand + Math.round(pipBand * 0.22), Math.max(1, Math.round(cw / 64)), spec.accent, prog);
    }
    ctx.globalAlpha = 1;
  }

  /* v1.8.0: 17칸 전부 실측 그룹 bbox(GROUPS) 기준 점등 박스 — 어느 카드에서도 정중앙.
   *  0~0.7s 좌측 트리거 → 0.7~1.1s 중앙 화살표 → 1.1~1.85s 우측 이펙트 → 1.85~2.1s 휴지. */
  function drawOverlay(ctx, id, spec, cw, ch, dx, dy, dw, dh, trigLit, arrowLit, effLit, kTrig, kArrow, kEff, alpha) {
    var acc = spec.accent || PAL.mint;
    var cell = CELL[id] || [0, 0, dw, dh];
    var grp = GROUPS[id];
    var sw = cell[2], sh = cell[3];
    var kx = dw / sw, ky = dh / sh;
    function boxOf(i) {
      if (!grp) {
        var f = i === 0 ? [0.015, 0.385] : (i === 1 ? [0.40, 0.58] : [0.615, 0.985]);
        var yy0 = i === 1 ? 0.22 : 0.06, yy1 = i === 1 ? 0.78 : 0.94;
        return [dx + dw * f[0], dy + dh * yy0, dw * (f[1] - f[0]), dh * (yy1 - yy0)];
      }
      var gx0 = grp[i * 4], gy0 = grp[i * 4 + 1], gx1 = grp[i * 4 + 2], gy1 = grp[i * 4 + 3];
      var x0 = Math.max(dx, dx + (gx0 - PAD_X) * kx);
      var y0 = Math.max(dy, dy + (gy0 - PAD_Y) * ky);
      var x1 = Math.min(dx + dw, dx + (gx1 + PAD_X) * kx);
      var y1 = Math.min(dy + dh, dy + (gy1 + PAD_Y) * ky);
      return [x0, y0, Math.max(2, x1 - x0), Math.max(2, y1 - y0)];
    }
    var r = Math.max(3, Math.round(dh / 30));
    ctx.save();
    ctx.globalAlpha = 1;

    if (trigLit) {
      var b0 = boxOf(0), st = Math.sin(kTrig * Math.PI);
      ctx.fillStyle = hexA(acc, (0.05 + 0.10 * st) * alpha);
      rr(ctx, b0[0], b0[1], b0[2], b0[3], r); ctx.fill();
      ctx.strokeStyle = hexA(acc, (0.32 + 0.46 * st) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, b0[0] + 0.6, b0[1] + 0.6, b0[2] - 1.2, b0[3] - 1.2, r); ctx.stroke();
      // 좌→우 스캔 라인 (박스 안쪽 — 얇게)
      var sx = b0[0] + 2 + (b0[2] - 4) * kTrig;
      ctx.fillStyle = hexA(PAL.white, 0.30 * alpha);
      ctx.fillRect(Math.round(sx), b0[1] + 3, 1.5, Math.max(2, b0[3] - 6));
    }
    if (arrowLit) {
      var b1 = boxOf(1), pu = Math.sin(kArrow * Math.PI);
      ctx.fillStyle = hexA(PAL.goldHi, (0.08 + 0.16 * pu) * alpha);
      rr(ctx, b1[0], b1[1], b1[2], b1[3], r); ctx.fill();
      ctx.strokeStyle = hexA(PAL.white, (0.38 + 0.46 * pu) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, b1[0] + 0.6, b1[1] + 0.6, b1[2] - 1.2, b1[3] - 1.2, r); ctx.stroke();
    }
    if (effLit) {
      var b2 = boxOf(2), se = Math.sin(kEff * Math.PI);
      ctx.fillStyle = hexA(acc, (0.05 + 0.11 * se) * alpha);
      rr(ctx, b2[0], b2[1], b2[2], b2[3], r); ctx.fill();
      ctx.strokeStyle = hexA(PAL.goldHi, (0.34 + 0.46 * se) * alpha);
      ctx.lineWidth = 1.2;
      rr(ctx, b2[0] + 0.6, b2[1] + 0.6, b2[2] - 1.2, b2[3] - 1.2, r); ctx.stroke();
      // 반짝임 2점 (박스 안쪽 모서리)
      ctx.fillStyle = hexA(PAL.white, 0.8 * se * alpha);
      var px1 = b2[0] + b2[2] * 0.16, py1 = b2[1] + b2[3] * 0.14;
      ctx.fillRect(Math.round(px1) - 3, Math.round(py1), 7, 1);
      ctx.fillRect(Math.round(px1), Math.round(py1) - 3, 1, 7);
      var px2 = b2[0] + b2[2] * 0.86, py2 = b2[1] + b2[3] * 0.86;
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
    /* v2.1.1: 캔버스 내부 픽셀 = 실제 CSS 박스 비율 × dpr (상점 썸네일 128×46 등 슬롯마다 다른 비율에 맞춘다).
     * 이전엔 127×81 고정 버퍼를 128×46 박스에 늘려 그려 세로로 찌그러져 보였다 — object-fit: contain 과 같은 효과. */
    var cw = cv.clientWidth || W, ch = cv.clientHeight || H;
    if (cw < 4 || ch < 4) { cw = W; ch = H; }
    var pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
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
      var pr = prepare(it.cv);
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
    CELL: CELL, GROUPS: GROUPS, PAD_X: PAD_X, PAD_Y: PAD_Y, PIPS: PIPS,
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
