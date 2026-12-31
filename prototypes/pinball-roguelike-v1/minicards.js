/* ============================================================================
 * minicards.js — v1.6.x STARFALL GARDEN 미니루프 B안: 64×20 2칸 도식 + 2.1초 점등
 * ----------------------------------------------------------------------------
 *  · 사용자 제공 MINI_LOOP_SPECS(64×20 논리 규격: 좌 26px 트리거 / 중앙 12px 화살표 / 우 26px 이펙트)를
 *    그대로 채용하고, 빈 슬롯을 ref8 도감 기준 17종 고유 픽셀 아이콘으로 채운다.
 *  · 캔버스는 기존 카드 썸네일 슬롯(canvas.miniCv 92×72 CSS) 안에서 정수 픽셀 배율로 그린다:
 *      px = floor(min(canvasW / 64, canvasH / 20))  → dpr 1.5(138×108) 이면 px = 2 (128×40) 가운데 정렬.
 *  · 2.1초 루프: 0~0.7s 트리거 점등 → 0.7~1.1s 화살표 → 1.1~1.85s 이펙트 발동 → 1.85~2.1s 휴지.
 *  · 사용자 미세 수정점: S16 은 체크 대신 AUTO 배지(showTrigger:false 유지) · N08/S14 누적형은 진행률 핍.
 *  · 수치는 effects.js 기준(별씨앗 수집 +1 재화 등) — 시안의 오기재(+1 coin 표기) 대신 실제 효과 문구를 따른다.
 *  · 화면에 박자(비트) 용어 문구 0건. dpr 상한 1.5. 화면이 닫히면 stopAll() 로 rAF 즉시 정지.
 * ========================================================================== */
(function (root) {
  'use strict';

  var MAX_DPR = 1.5;
  var LOOP_MS = 2100;
  var W = 92, H = 72;            // 기존 카드 썸네일 슬롯 (CSS px · 바꾸지 않는다)
  var GW = 64, GH = 20;          // B안 논리 도식 그리드: [0..26) 트리거 · [26..38) 화살표 · [38..64) 이펙트

  /* ── 팔레트 (STARFALL GARDEN UI 시스템) ─────────────────────────── */
  var PAL = {
    bg: '#0C1522', bg2: '#132234', bgLit: '#182B3C', line: '#4B3D24', lineLit: '#C9A96E',
    gold: '#F3C052', goldHi: '#FFE89E', brass: '#C9A96E', cream: '#F5EBD6', white: '#FFFDF5',
    mint: '#3FE0C5', mintHi: '#A8FFF0', mintDk: '#15473C', emerald: '#247A5E',
    amber: '#FF8A3D', amberHi: '#FFC58A', purple: '#B57CFF', purpleHi: '#D9B8FF',
    red: '#F87171', dim: '#33475A', dimLit: '#6E8AA0'
  };

  /* ── 사용자 제공 64×20 2칸 도식 규격 (MINI_LOOP_SPECS) ──────────────
   *  trig/eff 는 도식 코드(의미 단축), 실제 수치는 effects.js 정의를 따른다. */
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

  /* v1.5.2 호환: effects.js 정의를 그대로 구독하는 카드 메타 */
  var LOOPS = (function () {
    var out = {}, E = root.PinballEffects, list = (E && E.EFFECTS) ? E.EFFECTS : [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      out[d.id] = { trigger: d.trigger, effect: d.effect, showTrigger: !!d.showTrigger };
    }
    return out;
  })();

  /* ── 3×5 픽셀 폰트 (대문자·숫자·기호만) ─────────────────────────── */
  var FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    'A': ['010', '101', '111', '101', '101'], 'B': ['110', '101', '110', '101', '110'],
    'C': ['111', '100', '100', '100', '111'], 'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'], 'F': ['111', '100', '110', '100', '100'],
    'G': ['111', '100', '101', '101', '111'], 'H': ['101', '101', '111', '101', '101'],
    'I': ['111', '010', '010', '010', '111'], 'J': ['001', '001', '001', '101', '111'],
    'K': ['101', '101', '110', '101', '101'], 'L': ['100', '100', '100', '100', '111'],
    'M': ['101', '111', '101', '101', '101'], 'N': ['101', '111', '111', '111', '101'],
    'O': ['111', '101', '101', '101', '111'], 'P': ['111', '101', '111', '100', '100'],
    'Q': ['111', '101', '101', '111', '001'], 'R': ['111', '101', '110', '101', '101'],
    'S': ['111', '100', '111', '001', '111'], 'T': ['111', '010', '010', '010', '010'],
    'U': ['101', '101', '101', '101', '111'], 'V': ['101', '101', '101', '101', '010'],
    'W': ['101', '101', '111', '111', '101'], 'X': ['101', '101', '010', '101', '101'],
    'Y': ['101', '101', '010', '010', '010'], 'Z': ['111', '001', '010', '100', '111'],
    '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
    '%': ['101', '001', '010', '100', '101'], '×': ['000', '101', '010', '101', '000'],
    '.': ['000', '000', '000', '000', '010'], ' ': ['000', '000', '000', '000', '000']
  };

  function textWidth(str, sc) { sc = sc || 1; return str.length * (4 * sc) - sc; }

  /* ── 브러시: 64×20 논리 좌표 → 캔버스 정수 픽셀 ─────────────────── */
  function makeBrush(ctx, px, ox, oy) {
    var b = {
      px: px, ox: ox, oy: oy, ctx: ctx,
      r: function (x, y, w, h, c) {
        if (w <= 0 || h <= 0) return;
        ctx.fillStyle = c;
        ctx.fillRect(ox + x * px, oy + y * px, w * px, h * px);
      },
      p: function (x, y, c) { ctx.fillStyle = c; ctx.fillRect(ox + x * px, oy + y * px, px, px); },
      a: function (al) { ctx.globalAlpha = al; },
      text: function (str, x, y, c, sc) {
        sc = sc || 1;
        for (var i = 0; i < str.length; i++) {
          var g = FONT[str.charAt(i)] || FONT[' '];
          for (var row = 0; row < 5; row++) {
            var line = g[row];
            for (var col = 0; col < 3; col++) {
              if (line.charAt(col) === '1') b.r(x + i * 4 * sc + col * sc, y + row * sc, sc, sc, c);
            }
          }
        }
      }
    };
    return b;
  }

  /* ── 픽셀 아이콘 도우미 (논리 좌표) ─────────────────────────────── */
  function disc(b, cx, cy, r, c, cEdge) {
    var ri = Math.round(r);
    for (var dy = -ri; dy <= ri; dy++) {
      var hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)) + 0.35);
      if (hw < 0) continue;
      if (cEdge && hw >= ri - 0 && Math.abs(dy) >= ri - 0) { /* edge handled below */ }
      b.r(cx - hw, cy + dy, hw * 2 + 1, 1, c);
    }
    if (cEdge) {
      var e = Math.round(r);
      b.p(cx - e, cy, cEdge); b.p(cx + e, cy, cEdge);
      b.p(cx, cy - e, cEdge); b.p(cx, cy + e, cEdge);
    }
  }
  function diamond(b, cx, cy, r, c) {
    for (var dy = -r; dy <= r; dy++) {
      var hw = r - Math.abs(dy);
      b.r(cx - hw, cy + dy, hw * 2 + 1, 1, c);
    }
  }
  function plusMark(b, x, y, arm, c, core) {
    b.r(x - arm, y, arm * 2 + 1, 1, c);
    b.r(x, y - arm, 1, arm * 2 + 1, c);
    if (core) b.p(x, y, core);
  }
  function iconBumper(b, cx, cy, r, lit, colBase, colLit) {
    disc(b, cx, cy, r, lit ? colLit : colBase);
    if (lit) { b.p(cx, cy, PAL.white); b.p(cx - 1, cy, PAL.white); b.p(cx, cy - 1, PAL.white); b.p(cx + 1, cy, PAL.white); b.p(cx, cy + 1, PAL.white); }
    else { disc(b, cx, cy, Math.max(0, r - 1.4), PAL.bg2); b.p(cx, cy, colBase); }
  }
  function iconTarget(b, cx, cy, w, h, lit, colBase, colLit) {
    // 살짝 뾰족한 물방울형 판넬 (달빛 열매)
    b.r(cx - w + 1, cy - h + 1, w * 2 - 2, h * 2 - 2, lit ? colLit : colBase);
    b.r(cx - w, cy - h + 2, w * 2, h * 2 - 4, lit ? colLit : colBase);
    b.r(cx - w + 2, cy - h, w * 2 - 4, 1, lit ? colLit : colBase);
    if (lit) b.r(cx - 1, cy - 1, 3, 3, PAL.white);
    else b.r(cx - 1, cy - 1, 3, 3, PAL.bg2);
  }
  function iconFlipper(b, x, y, dir, len, lit, colBase, colLit) {
    // dir: +1 = 오른쪽 아래로 꺾인 왼쪽 플리퍼 / -1 = 왼쪽 아래로 꺾인 오른쪽 플리퍼
    var c = lit ? colLit : colBase;
    for (var k = 0; k < len; k++) {
      var px = x + dir * k;
      var py = y + Math.floor(k * 0.5);
      b.r(px, py, 1, 2, c);
    }
    b.p(x, y, lit ? PAL.white : colBase);
  }
  function iconSling(b, x, y, dir, lit, colBase, colLit) {
    var c = lit ? colLit : colBase;
    for (var k = 0; k < 6; k++) b.r(x + dir * k, y - Math.floor(k * 0.7), 1, 2, c);
  }
  function iconBall(b, cx, cy, r, c) {
    disc(b, cx, cy, r, c || PAL.white);
    b.p(cx - 1, cy - 1, PAL.white);
  }
  function iconCrescent(b, cx, cy, r, col, bg) {
    disc(b, cx, cy, r, col);
    disc(b, cx + 2, cy - 1, Math.max(1, r - 1.4), bg || PAL.bg2);
  }
  function iconPip(b, x, y, w, on, accent) {
    b.r(x - 1, y - 1, w + 2, w + 2, PAL.line);
    b.r(x, y, w, w, on ? accent : '#1E2E3E');
  }
  function iconShield(b, cx, cy, w, h, col, hi) {
    for (var dy = -h; dy <= h; dy++) {
      var hw = dy <= 0 ? w : Math.max(0, Math.round(w * (1 - (dy / (h + 1)))));
      b.r(cx - hw, cy + dy, hw * 2 + 1, 1, col);
    }
    b.r(cx, cy - h + 1, 1, h * 2 - 1, hi);
  }
  function iconWave(b, cx, cy, col, wide) {
    var i, r;
    if (!wide) {
      for (i = 0; i < 3; i++) {
        r = 3 + i * 2.6;
        arcPixels(b, cx, cy, r, -0.9, 0.9, col);
        arcPixels(b, cx, cy, r, Math.PI - 0.9, Math.PI + 0.9, col);
      }
    } else {
      for (i = 0; i < 3; i++) {
        r = 4 + i * 3;
        arcPixels(b, cx, cy, r, 0, Math.PI * 2, i === 0 ? PAL.amberHi : col);
      }
    }
  }
  function arcPixels(b, cx, cy, r, a0, a1, c) {
    var steps = Math.max(6, Math.round(Math.abs(a1 - a0) * r * 1.6));
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * (i / steps);
      b.p(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), c);
    }
  }
  function iconClock(b, cx, cy, r, col) {
    arcPixels(b, cx, cy, r, 0, Math.PI * 2, col);
    b.r(cx, cy - r + 1, 1, r, col);
    b.r(cx, cy, r - 1, 1, col);
  }
  function iconReactor(b, cx, cy, r, col, hi) {
    diamond(b, cx, cy, r, col);
    diamond(b, cx, cy, Math.max(1, r - 2), hi);
    b.p(cx, cy, PAL.white);
  }
  function iconCoin(b, cx, cy, r, col, hi) {
    disc(b, cx, cy, r, col);
    b.p(cx - 1, cy, hi); b.p(cx, cy - 1, hi); b.p(cx + 1, cy, hi); b.p(cx, cy + 1, hi);
    b.p(cx, cy, hi);
  }
  function prismLine(b, x0, y0, x1, y1) {
    var cols = ['#F87171', '#F3C052', '#4ADE80', '#3FE0C5', '#818CF8', '#B57CFF'];
    var len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (var i = 0; i <= len; i++) {
      var k = i / len;
      var c = cols[Math.min(cols.length - 1, Math.floor(k * cols.length))];
      b.p(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k), c);
    }
  }

  /* ── 공통 슬롯 (배경·테두리·화살표) ─────────────────────────────── */
  var TRIG_BOX = { x: 2, y: 3, w: 24, h: 14 };
  var EFF_BOX = { x: 38, y: 3, w: 24, h: 14 };

  function drawSlotBase(b, state, trigLit, effLit, accent) {
    var i;
    // 바탕 (모서리 한 칸 베어낸 16비트 프레임)
    b.r(1, 0, GW - 2, GH, PAL.bg);
    b.r(0, 1, GW, GH - 2, PAL.bg);
    // 테두리
    var bc = state === 'ACTIVE' ? PAL.gold : (state === 'PROGRESS' ? PAL.mint : (state === 'DONE' ? '#3A3020' : PAL.line));
    b.r(1, 0, GW - 2, 1, bc); b.r(1, GH - 1, GW - 2, 1, bc);
    b.r(0, 1, 1, GH - 2, bc); b.r(GW - 1, 1, 1, GH - 2, bc);
    b.p(1, 0, PAL.bg); b.p(GW - 2, 0, PAL.bg); b.p(1, GH - 1, PAL.bg); b.p(GW - 2, GH - 1, PAL.bg);
    // 좌·우 도식 칸
    b.r(TRIG_BOX.x, TRIG_BOX.y, TRIG_BOX.w, TRIG_BOX.h, trigLit ? PAL.bgLit : PAL.bg2);
    b.r(EFF_BOX.x, EFF_BOX.y, EFF_BOX.w, EFF_BOX.h, effLit ? PAL.bgLit : PAL.bg2);
    // 칸 테두리 (4귀퉁이 픽셀)
    var tlc = trigLit ? accent : PAL.line, elc = effLit ? accent : PAL.line;
    for (i = 0; i < TRIG_BOX.w; i += 1) { /* top/bottom 1px 점선 느낌 대신 4모서리만 */ }
    b.r(TRIG_BOX.x, TRIG_BOX.y, 4, 1, tlc); b.r(TRIG_BOX.x, TRIG_BOX.y, 1, 4, tlc);
    b.r(TRIG_BOX.x + TRIG_BOX.w - 4, TRIG_BOX.y, 4, 1, tlc); b.r(TRIG_BOX.x + TRIG_BOX.w - 1, TRIG_BOX.y, 1, 4, tlc);
    b.r(TRIG_BOX.x, TRIG_BOX.y + TRIG_BOX.h - 1, 4, 1, tlc); b.r(TRIG_BOX.x, TRIG_BOX.y + TRIG_BOX.h - 4, 1, 4, tlc);
    b.r(TRIG_BOX.x + TRIG_BOX.w - 4, TRIG_BOX.y + TRIG_BOX.h - 1, 4, 1, tlc); b.r(TRIG_BOX.x + TRIG_BOX.w - 1, TRIG_BOX.y + TRIG_BOX.h - 4, 1, 4, tlc);
    b.r(EFF_BOX.x, EFF_BOX.y, 4, 1, elc); b.r(EFF_BOX.x, EFF_BOX.y, 1, 4, elc);
    b.r(EFF_BOX.x + EFF_BOX.w - 4, EFF_BOX.y, 4, 1, elc); b.r(EFF_BOX.x + EFF_BOX.w - 1, EFF_BOX.y, 1, 4, elc);
    b.r(EFF_BOX.x, EFF_BOX.y + EFF_BOX.h - 1, 4, 1, elc); b.r(EFF_BOX.x, EFF_BOX.y + EFF_BOX.h - 4, 1, 4, elc);
    b.r(EFF_BOX.x + EFF_BOX.w - 4, EFF_BOX.y + EFF_BOX.h - 1, 4, 1, elc); b.r(EFF_BOX.x + EFF_BOX.w - 1, EFF_BOX.y + EFF_BOX.h - 4, 1, 4, elc);
  }

  /* 중앙 화살표: → (한 줄) / ⇒ (두 줄) — 화살표 박자에 번쩍인다 */
  function drawArrow(b, sep, lit, k) {
    var c = lit ? (k > 0.5 ? PAL.white : PAL.goldHi) : PAL.brass;
    var y = 9;
    if (sep === '⇒') {
      b.r(27, 8, 6, 1, c); b.p(33, 7, c); b.p(33, 8, c); b.p(34, 9, c); b.p(33, 10, c); b.p(33, 11, c); b.r(27, 11, 6, 1, c);
    } else {
      b.r(27, y, 7, 1, c); b.r(34, y - 1, 1, 3, c); b.p(35, y, c); b.p(33, y - 2, c); b.p(33, y + 2, c);
    }
  }

  /* ── 17종 미니루프 장면: 각자 고유한 트리거/이펙트 픽셀 아이콘 + 점등 ───
   *   trig(b, k, lit, accent): k=0..1 트리거 박자 진행도
   *   eff(b, q, lit, accent) : q=0..1 이펙트 박자 진행도 */
  var SCENES = {

    /* N01 별꽃 리듬 — 범퍼 A·B·C 3회 → 다음 범퍼 3번 동안 +40% */
    N01: {
      trig: function (b, k, lit, ac) {
        var pos = [[8, 10], [14, 7], [20, 10]], n = k * 3;
        for (var i = 0; i < 3; i++) {
          var on = n > i, cur = n > i && n < i + 1;
          iconBumper(b, pos[i][0], pos[i][1], 3, cur || (on && !lit), lit ? ac : '#2E8F86', ac);
          if (on && !cur) plusMark(b, pos[i][0], pos[i][1], 2, lit ? ac : '#1F6E68');
        }
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        diamond(b, 42, 10, on ? 3 : 2, on ? ac : '#6B5426');
        if (on) b.p(42, 10, PAL.white);
        b.text('+40%', 46, 8, on ? ac : '#6B5426');
      }
    },

    /* N02 달빛 예열 — 다른 타깃 2개 → 다음 타깃 +300 */
    N02: {
      trig: function (b, k, lit, ac) {
        var t1 = k > 0.05, t2 = k > 0.55, cur1 = k <= 0.55 && k > 0.05, cur2 = k > 0.55;
        iconTarget(b, 9, 10, 3, 4, cur1 || (t1 && !lit), '#2E8F86', ac);
        iconTarget(b, 19, 10, 3, 4, cur2 || (t2 && !lit), '#2E8F86', ac);
        if (t1) plusMark(b, 9, 10, 3, lit ? ac : '#1F6E68');
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconCrescent(b, 42, 10, 3, on ? ac : '#6B5426', on ? PAL.bgLit : PAL.bg2);
        b.text('+300', 46, 8, on ? ac : '#6B5426');
      }
    },

    /* N03 꽃잎 날개 — 왼쪽·오른쪽 플리퍼 한 번씩 → 6초 동안 플리퍼가 길어짐 */
    N03: {
      trig: function (b, k, lit, ac) {
        var lOn = k > 0.04 && k <= 0.5, rOn = k > 0.5;
        iconFlipper(b, 4, 8, 1, 6, lOn, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 24, 8, -1, 6, rOn, lit ? ac : '#2E8F86', ac);
        b.r(12, 13, 4, 1, lOn ? ac : PAL.line); b.r(16, 12, 1, 3, lOn ? ac : PAL.line);
        b.r(19, 13, 3, 1, rOn ? ac : PAL.line);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        // 길어진 두 플리퍼 (가로로 길게) + 6s
        var c = on ? ac : '#6B5426';
        b.r(40, 12, 8, 2, c); b.p(48, 11, c); b.p(48, 13, c); b.p(49, 12, c);
        b.r(54, 12, 8, 2, c); b.p(53, 11, c); b.p(53, 13, c); b.p(52, 12, c);
        b.text('6S', 48, 5, on ? ac : '#6B5426');
      }
    },

    /* N04 뿌리의 가호 — 같은 공으로 좌·우 플리퍼 → 빠져도 1번 살려 줌 */
    N04: {
      trig: function (b, k, lit, ac) {
        var lOn = k > 0.04 && k <= 0.5, rOn = k > 0.5;
        iconFlipper(b, 4, 8, 1, 6, lOn, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 24, 8, -1, 6, rOn, lit ? ac : '#2E8F86', ac);
        b.p(14, 11, (k > 0.04) ? ac : PAL.line); b.p(15, 11, (k > 0.04) ? ac : PAL.line);
        b.p(16, 11, rOn ? ac : PAL.line); b.p(17, 11, rOn ? ac : PAL.line); b.p(18, 11, rOn ? ac : PAL.line);
        b.p(18, 10, rOn ? ac : PAL.line); b.p(18, 12, rOn ? ac : PAL.line);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconCrescent(b, 43, 10, 3, on ? ac : '#6B5426', on ? PAL.bgLit : PAL.bg2);
        b.text('×1', 48, 8, on ? ac : '#6B5426');
      }
    },

    /* N05 꽃잎 콤보 — 범퍼·타깃·막대 4번 → 바로 +500 */
    N05: {
      trig: function (b, k, lit, ac) {
        var n = k * 4;
        for (var i = 0; i < 4; i++) {
          var x = 6 + i * 5, on = n > i, cur = n > i && n < i + 1;
          if (cur) { plusMark(b, x, 10, 2, ac, PAL.white); }
          else if (on) { plusMark(b, x, 10, 2, lit ? ac : '#1F6E68'); }
          else { b.p(x, 10, PAL.line); }
        }
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        diamond(b, 42, 10, on ? 3 : 2, on ? ac : '#6B5426');
        if (on) b.p(42, 10, PAL.white);
        b.text('+500', 46, 8, on ? ac : '#6B5426');
      }
    },

    /* N06 달빛 정적 — 서로 다른 장치 3개 → 4초간 공이 천천히 */
    N06: {
      trig: function (b, k, lit, ac) {
        var n = k * 3;
        var base = lit ? ac : '#2E8F86';
        iconBumper(b, 7, 10, 2.4, n > 2 && n < 3, base, ac);
        iconTarget(b, 14, 10, 2, 3, n > 1 && n < 2, base, ac);
        iconSling(b, 19, 12, 1, n > 0 && n < 1, base, ac);
        b.r(4, 14, n > 0 ? 6 : 0, 1, lit ? ac : '#1F6E68');
        b.r(11, 14, n > 1 ? 6 : 0, 1, lit ? ac : '#1F6E68');
        b.r(18, 14, n > 2 ? 6 : 0, 1, lit ? ac : '#1F6E68');
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconClock(b, 42, 10, 3, on ? ac : '#6B5426');
        b.text('4S', 47, 8, on ? ac : '#6B5426');
        b.text('SLOW', 42, 15, on ? ac : '#6B5426');
      }
    },

    /* N08 별씨앗 수집 — 한 게임 안에 타깃 1·2·3 모두(순서 무관) → 게임 끝나면 보너스 재화 +1 (누적형: 진행률 핍) */
    N08: {
      trig: function (b, k, lit, ac) {
        // 순서 무관: 2 → 1 → 3 순으로 점등(화살표 없음)
        var order = [1, 0, 2], n = k * 3, pos = [7, 14, 21];
        for (var i = 0; i < 3; i++) {
          var done = false, cur = false;
          for (var j = 0; j < 3; j++) { if (order[j] === i) { done = n > j; cur = n > j && n < j + 1; } }
          iconTarget(b, pos[i], 8, 2, 3, cur, lit ? ac : '#2E8F86', ac);
          if (done && !cur) b.r(pos[i] - 2, 8, 5, 1, lit ? ac : '#1F6E68');
        }
        // 진행률 핍 3칸 (체크 아이콘 대신)
        for (var p = 0; p < 3; p++) {
          iconPip(b, 4 + p * 6, 13, 3, n > p, lit ? ac : '#1F6E68');
        }
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconCoin(b, 43, 7, 3, on ? ac : '#6B5426', on ? PAL.white : '#8A6A3A');
        b.text('+1', 48, 5, on ? ac : '#6B5426');
        for (var p = 0; p < 3; p++) iconPip(b, 40 + p * 6, 12, 3, on && q > p * 0.25, on ? ac : '#6B5426');
      }
    },

    /* S11 쌍둥이 별씨앗 — 왼→오른→왼 플리퍼 → 6초간 공 2개 */
    S11: {
      trig: function (b, k, lit, ac) {
        var n = k * 3;
        iconFlipper(b, 4, 8, 1, 5, n > 0 && n < 1, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 23, 8, -1, 5, n > 1 && n < 2, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 9, 13, 1, 5, n > 2, lit ? ac : '#2E8F86', ac);
        if (n > 0) b.r(15, 6, 3, 1, ac); if (n > 1) b.r(15, 8, 3, 1, ac); if (n > 2) b.r(15, 10, 3, 1, ac);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        iconBall(b, 44, 10, 3, c);
        iconBall(b, 56, 10, 3, c);
        b.r(50, 10, 1, 1, c);
      }
    },

    /* S13 꽃가루 파동 — 범퍼 A·B·C → 다음 범퍼 타격 시 옆 범퍼 2개 추가 득점 (좁은 민트 파동) */
    S13: {
      trig: function (b, k, lit, ac) {
        var n = k * 3, pos = [[8, 10], [14, 7], [20, 10]];
        for (var i = 0; i < 3; i++) {
          var cur = n > i && n < i + 1;
          iconBumper(b, pos[i][0], pos[i][1], 3, cur, lit ? ac : '#2E8F86', ac);
          if (n > i && !cur) plusMark(b, pos[i][0], pos[i][1], 2, lit ? ac : '#1F6E68');
        }
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconWave(b, 50, 10, on ? ac : '#6B5426', false);
        if (on) b.p(50, 10, PAL.white);
      }
    },

    /* S14 수호 꽃받침 — 한 판에서 5번 맞히기 → 아래 구멍 앞 안전 범퍼 30초 (누적형: 진행률 핍) */
    S14: {
      trig: function (b, k, lit, ac) {
        var n = k * 5;
        for (var i = 0; i < 5; i++) {
          iconPip(b, 4 + i * 4, 8, 3, n > i, (n > i && n < i + 1) ? PAL.white : (lit ? ac : '#1F6E68'));
        }
        // 아래에서 솟는 안전 범퍼 표식
        b.r(8, 14, 4, 1, lit ? ac : '#1F6E68'); b.p(10, 13, lit ? ac : '#1F6E68');
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        iconShield(b, 43, 10, 3, 4, c, on ? PAL.white : '#8A6A3A');
        b.text('30S', 48, 8, c);
      }
    },

    /* S16 마지막 꽃잎 — (showTrigger:false) 자동 충전 → 이번 판 첫 공 빠짐 자동 구출 1번. 체크 대신 AUTO 배지 */
    S16: {
      trig: function (b, k, lit, ac) {
        // AUTO 배지 (트리거 슬롯) — 자동 발동형: 점등 대신 은은한 충전 펄스
        var glow = Math.sin(k * Math.PI) > 0.35;
        b.r(6, 6, 17, 9, glow ? '#3A2E10' : '#201A0C');
        b.r(6, 6, 17, 1, ac); b.r(6, 14, 17, 1, ac); b.r(6, 6, 1, 9, ac); b.r(22, 6, 1, 9, ac);
        b.text('AUTO', 7, 8, glow ? PAL.white : ac);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        iconCrescent(b, 43, 10, 3, on ? ac : '#6B5426', on ? PAL.bgLit : PAL.bg2);
        b.text('1', 49, 8, on ? ac : '#6B5426');
        if (on) plusMark(b, 54, 10, 2, ac, PAL.white);
      }
    },

    /* S17 황금 열매 표식 — 같은 타깃 2번 → 그 타깃에 현상금, 다음에 맞히면 +1,200 */
    S17: {
      trig: function (b, k, lit, ac) {
        var hit = (k > 0.12 && k < 0.4) || (k > 0.55 && k < 0.85);
        iconTarget(b, 14, 11, 4, 5, hit || k > 0.85, lit ? ac : '#2E8F86', ac);
        if (hit) plusMark(b, 14, 4, 2, ac, PAL.white);
        b.text('X2', 20, 5, lit ? ac : '#6B5426');
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0;
        b.text('+1200', 41, 8, on ? ac : '#6B5426');
        b.r(41, 14, 19, 1, on ? ac : '#6B5426');
      }
    },

    /* R19 삼중 별씨앗 — L→R→L 플리퍼 뒤 타깃 → 8초간 공 3개 + 모든 점수 +30% */
    R19: {
      trig: function (b, k, lit, ac) {
        var n = k * 4;
        iconFlipper(b, 3, 5, 1, 4, n > 0 && n < 1, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 11, 5, -1, 4, n > 1 && n < 2, lit ? ac : '#2E8F86', ac);
        iconFlipper(b, 3, 12, 1, 4, n > 2 && n < 3, lit ? ac : '#2E8F86', ac);
        iconTarget(b, 19, 11, 3, 4, n > 3, lit ? ac : '#2E8F86', ac);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        iconBall(b, 43, 6, 2, c); iconBall(b, 48, 6, 2, c); iconBall(b, 53, 6, 2, c);
        b.text('+30%', 43, 10, c);
      }
    },

    /* R20 꽃가루 폭풍 — 4초 안에 A·B·C → 다음 범퍼 타격 시 다른 범퍼+옆 타깃까지 (넓은 앰버 폭발) */
    R20: {
      trig: function (b, k, lit, ac) {
        var n = k * 3, pos = [[8, 10], [14, 7], [20, 10]];
        for (var i = 0; i < 3; i++) {
          var cur = n > i && n < i + 1;
          iconBumper(b, pos[i][0], pos[i][1], 3, cur, '#7A4A1E', ac);
          if (n > i && !cur) b.r(pos[i][0] - 3, pos[i][1], 7, 1, ac);
        }
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        iconWave(b, 50, 10, c, true);
        diamond(b, 50, 10, on ? 3 : 2, on ? PAL.amberHi : '#6B5426');
        if (on) b.p(50, 10, PAL.white);
      }
    },

    /* R21 별열매 잭팟 — 12초 안에 타깃 1→2→3 순서(⇒) → 바로 +2,500, 6초간 타깃 점수 3배 */
    R21: {
      trig: function (b, k, lit, ac) {
        var n = k * 3, pos = [6, 13, 20];
        for (var i = 0; i < 3; i++) {
          var cur = n > i && n < i + 1;
          iconTarget(b, pos[i], 10, 2.5, 4, cur || n > i, lit ? ac : '#2E8F86', ac);
          if (i < 2) b.p(pos[i] + 4, 10, n > i ? ac : PAL.line);
        }
        b.text('123', 22, 4, lit ? ac : '#6B5426');
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        diamond(b, 42, 10, on ? 3 : 2, c);
        if (on) b.p(42, 10, PAL.white);
        b.text('2500', 46, 8, c);
        b.text('X3', 42, 14, c);
      }
    },

    /* L26 별빛 순환 — 다른 범퍼 2 + 다른 타깃 2 → 8초간 칠 때마다 가까운 장치 1개 추가 발동 + 1.5배 */
    L26: {
      trig: function (b, k, lit, ac) {
        var n = k * 4;
        iconBumper(b, 8, 7, 2.6, n > 0 && n < 1, lit ? ac : '#5A3E8E', ac);
        iconBumper(b, 20, 7, 2.6, n > 1 && n < 2, lit ? ac : '#5A3E8E', ac);
        iconTarget(b, 8, 13, 2.2, 3, n > 2 && n < 3, lit ? ac : '#5A3E8E', ac);
        iconTarget(b, 20, 13, 2.2, 3, n > 3, lit ? ac : '#5A3E8E', ac);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#4A3A6E';
        iconReactor(b, 42, 10, on ? 4 : 3, c, on ? PAL.purpleHi : '#3A2A5E');
        b.text('×1.5', 47, 8, c);
      }
    },

    /* L27 프리즘 개화 — L→R→L→R 플리퍼 + 타깃 → 8초간 공 3개, 장치 타격마다 가까운 타깃 1개 추가 (보스 약점이면 HP −2) */
    L27: {
      trig: function (b, k, lit, ac) {
        var n = k * 5, xs = [3, 8, 13, 18];
        for (var i = 0; i < 4; i++) {
          var cur = n > i && n < i + 1;
          var dir = (i % 2 === 0) ? 1 : -1;
          iconFlipper(b, dir > 0 ? xs[i] : xs[i] + 4, 5, dir, 4, cur, lit ? ac : '#2E8F86', ac);
        }
        iconTarget(b, 13, 12, 2.5, 3.5, n > 4, lit ? ac : '#2E8F86', ac);
      },
      eff: function (b, q, lit, ac) {
        var on = lit || q > 0, c = on ? ac : '#6B5426';
        iconBall(b, 42, 6, 2, c); iconBall(b, 46, 6, 2, c); iconBall(b, 50, 6, 2, c);
        b.text('HP-2', 44, 9, on ? PAL.cream : '#6B5426');
        if (on) prismLine(b, 40, 15, 60, 15);
      }
    }
  };

  /* ── 한 장면 그리기 (B안 2.1초 타임라인) ─────────────────────────── */
  var T_TRIG = 0.70, T_ARROW = 1.10, T_EFF = 1.85;      // 초 단위

  function drawFrame(ctx, id, p, state, lay) {
    var spec = MINI_LOOP_SPECS[id];
    if (!spec) return;
    var px = lay.px, ox = lay.ox, oy = lay.oy;
    // 캔버스 전체 지우기 (이전 프레임 잔상 방지)
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, lay.cw, lay.ch);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;

    var st = state || 'ACTIVE';
    var alpha = st === 'DONE' ? 0.45 : (st === 'IDLE' ? 0.7 : 1);
    var pp = p - Math.floor(p);
    var t = pp * (LOOP_MS / 1000);
    var trigLit = t < T_TRIG;
    var arrowLit = t >= T_TRIG && t < T_ARROW;
    var effLit = t >= T_ARROW && t < T_EFF;
    var kTrig = Math.max(0, Math.min(1, t / T_TRIG));
    var kArrow = arrowLit ? (t - T_TRIG) / (T_ARROW - T_TRIG) : (t >= T_ARROW ? 1 : 0);
    var kEff = Math.max(0, Math.min(1, (t - T_ARROW) / (T_EFF - T_ARROW)));
    if (t >= T_EFF) kEff = 0;                              // 휴지: 이펙트 소등

    var b = makeBrush(ctx, px, ox, oy);
    ctx.globalAlpha = alpha;

    drawSlotBase(b, st, trigLit, effLit, spec.accent);

    // 트리거 슬롯 (점등 중에는 밝게, 이후 은은하게)
    if (trigLit) {
      SCENES[id].trig(b, kTrig, true, spec.accent);
    } else {
      ctx.globalAlpha = alpha * 0.55;
      SCENES[id].trig(b, 1, false, spec.accent);
      ctx.globalAlpha = alpha;
    }
    drawArrow(b, spec.sep, arrowLit, kArrow);

    // 이펙트 슬롯
    if (effLit) {
      SCENES[id].eff(b, kEff, true, spec.accent);
    } else if (t >= T_EFF) {
      ctx.globalAlpha = alpha * 0.5;
      SCENES[id].eff(b, 0, false, spec.accent);
      ctx.globalAlpha = alpha;
    } else {
      ctx.globalAlpha = alpha * 0.4;
      SCENES[id].eff(b, 0, false, spec.accent);
      ctx.globalAlpha = alpha;
    }
    ctx.globalAlpha = 1;
  }

  /* 레이아웃: 캔버스 안에 64×20 그리드를 정수 배율로 가운데 정렬 */
  function layoutFor(cw, ch) {
    var px = Math.max(1, Math.floor(Math.min(cw / GW, ch / GH)));
    var ox = Math.floor((cw - GW * px) / 2);
    var oy = Math.floor((ch - GH * px) / 2);
    return { px: px, ox: ox, oy: oy, cw: cw, ch: ch };
  }

  /* 기존 API 호환 진입점: drawEffect(ctx, id, p [, state]) — 기본 레이아웃은 dpr 1.5 (138×108) */
  function drawEffect(ctx, id, p, state) {
    p = (p == null) ? 0 : p;
    var lay = layoutFor(138, 108);
    drawFrame(ctx, id, p, state || 'ACTIVE', lay);
  }
  function drawOnCanvas(ctx, cv, id, p, state) {
    var lay = layoutFor(cv.width, cv.height);
    drawFrame(ctx, id, p == null ? 0 : p, state || 'ACTIVE', lay);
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
    W: W,
    H: H,
    GW: GW,
    GH: GH,
    T_TRIG: T_TRIG,
    T_ARROW: T_ARROW,
    T_EFF: T_EFF,
    MINI_LOOP_SPECS: MINI_LOOP_SPECS,
    LOOPS: LOOPS,
    SCENES: SCENES,
    drawEffect: drawEffect,
    drawOnCanvas: drawOnCanvas,
    layoutFor: layoutFor,
    start: start,
    stopAll: stopAll,
    activeCount: function () { return items.length; },
    isRunning: function () { return !!rafId; },
    getDpr: getDpr
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
