/* ============================================================================
 * starfallSprites.js — STARFALL GARDEN 스프라이트: ref1/ref3 PNG 11종(시설·플리퍼·초승달) + 사전 캐시 VFX·공
 * ----------------------------------------------------------------------------
 *  · 이미지 파일·crop 없음: 모든 그림을 픽셀 연산으로 오프스크린 캔버스에 1회 굽는다.
 *  · Part 2 — 시설 9종: 별꽃 범퍼 Lv.1~3 · 달빛 열매 타깃 Lv.1~3(Option B 받침대) · 탄성 덩굴 슬링샷 Lv.1~3(삼각 황동 리벳 프레임)
 *             + 별의 꽃잎 플리퍼 · 별빛 공 · SAVE! 초승달 — v1.7.0 ref1/ref3 리워크 (물리 좌표·충돌 반경 불변, 그림만 통통하게)
 *  · Part 3 — VFX 6종 × F1~F5 (일반 충돌 · 강한 충돌 · 범퍼 활성화 · 콤보 발동 · 별빛 공 궤적 · 멀티볼 발동)
 *  · 외곽 크기·충돌 반경은 고정(render.js 가 물리 좌표 그대로 사용) — 내부 디테일만 레벨에 따라 성장.
 *  · 캔버스 그림자 효과·매 프레임 그라디언트 없음. 픽셀은 전부 정수 fillRect 1px 단위.
 *  · 전역: window.PinballStarfallSprites (IIFE · 기존 앱 규칙)
 * ========================================================================== */
(function (root) {
  'use strict';

  /* ── 팔레트 (ref5 UI 통합 시스템) ───────────────────────────────── */
  var C = {
    out: '#091018',       // 1px 흑요석 외곽선
    navy: '#0A121D',
    brass: '#C9A96E',     // 황동
    brassHi: '#EFD8A2',
    brassDk: '#7C5F30',
    bronze: '#8A6A3A',
    gold: '#F3C052',
    goldHi: '#FFE89E',
    goldDk: '#8C561B',
    mint: '#3FE0C5',
    mintHi: '#A8FFF0',
    mintDk: '#15473C',
    teal: '#247A5E',
    tealMd: '#2E9E99',
    tealLt: '#52C9BE',
    cream: '#F5EBD6',
    white: '#FFFDF5',
    red: '#F87171',
    amber: '#FF8A3D',
    purple: '#B57CFF'
  };

  /* ── 캔버스/픽셀 헬퍼 ───────────────────────────────────────────── */
  var cache = {};
  var bakeCount = 0;

  function newCanvas(w, h) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function ctxOf(c) {
    var g = c.getContext ? c.getContext('2d') : null;
    if (g) g.imageSmoothingEnabled = false;
    return g;
  }
  function px(g, x, y, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, 1, 1); }
  function rect(g, x, y, w, h, c) { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); } }
  function run(g, y, x0, x1, c) { if (x1 >= x0) rect(g, x0, y, x1 - x0 + 1, 1, c); }

  /* 원판: 행별 런으로 채운다 (정수 픽셀 중심 판정) */
  function disc(g, cx, cy, r, c) {
    var r2 = r * r;
    for (var y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      var dy = y + 0.5 - cy;
      var q = r2 - dy * dy;
      if (q < 0) continue;
      var hw = Math.sqrt(q);
      var x0 = Math.ceil(cx - hw - 0.5), x1 = Math.floor(cx + hw - 0.5);
      run(g, y, x0, x1, c);
    }
  }
  /* 안쪽 rIn < d ≤ rOut 고리 */
  function annulus(g, cx, cy, rIn, rOut, c) {
    var ro2 = rOut * rOut, ri2 = rIn * rIn;
    for (var y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
      var dy = y + 0.5 - cy;
      var qo = ro2 - dy * dy;
      if (qo < 0) continue;
      var wo = Math.sqrt(qo);
      var x0 = Math.ceil(cx - wo - 0.5), x1 = Math.floor(cx + wo - 0.5);
      if (ri2 - dy * dy > 0) {
        var wi = Math.sqrt(ri2 - dy * dy);
        var ix0 = Math.ceil(cx - wi - 0.5), ix1 = Math.floor(cx + wi - 0.5);
        run(g, y, x0, ix0 - 1, c);
        run(g, y, ix1 + 1, x1, c);
      } else {
        run(g, y, x0, x1, c);
      }
    }
  }
  /* 각도 범위가 있는 고리 (a0..a1 라디안, 0 = +x, 시계방향 = +y) */
  function annulusArc(g, cx, cy, rIn, rOut, a0, a1, c) {
    for (var y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
      for (var x = Math.floor(cx - rOut); x <= Math.ceil(cx + rOut); x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        var d2 = dx * dx + dy * dy;
        if (d2 > rOut * rOut || d2 < rIn * rIn) continue;
        var a = Math.atan2(dy, dx);
        if (a < 0) a += Math.PI * 2;
        if (a >= a0 && a <= a1) px(g, x, y, c);
      }
    }
  }
  /* 다각형 스캔라인 채움 (픽셀 중심 판정) */
  function poly(g, pts, c) {
    var minY = Infinity, maxY = -Infinity, i;
    for (i = 0; i < pts.length; i++) { if (pts[i][1] < minY) minY = pts[i][1]; if (pts[i][1] > maxY) maxY = pts[i][1]; }
    for (var y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      var yc = y + 0.5, xs = [];
      for (i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
      }
      xs.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        var x0 = Math.ceil(xs[i] - 0.5), x1 = Math.floor(xs[i + 1] - 0.5);
        run(g, y, x0, x1, c);
      }
    }
  }
  /* 선 (브레젠험, thickness 픽셀) */
  function line(g, x0, y0, x1, y1, c, th) {
    th = th || 1;
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    var err = dx - dy, guard = 0;
    while (guard++ < 1024) {
      rect(g, x0 - ((th - 1) >> 1), y0 - ((th - 1) >> 1), th, th, c);
      if (x0 === x1 && y0 === y1) break;
      var e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }
  /* n각 별 좌표 */
  function starPts(cx, cy, n, rO, rI, rot) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var a = (rot || 0) + i * Math.PI / n;
      var r = (i % 2 === 0) ? rO : rI;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }
  function star(g, cx, cy, n, rO, rI, rot, c) { poly(g, starPts(cx, cy, n, rO, rI, rot), c); }

  /* 십자 반짝임 (arm 길이, 픽셀) */
  function plus(g, cx, cy, arm, c, cCore) {
    cx = Math.round(cx); cy = Math.round(cy);
    rect(g, cx - arm, cy, arm * 2 + 1, 1, c);
    rect(g, cx, cy - arm, 1, arm * 2 + 1, c);
    if (cCore) px(g, cx, cy, cCore);
  }
  function dot(g, cx, cy, r, c) { disc(g, cx, cy, r, c); }

  /* 둥글게 베이킹한 스프라이트를 캐시에서 가져오거나 만든다 */
  function sprite(key, w, h, draw) {
    if (cache[key]) return cache[key];
    var c = newCanvas(w, h);
    if (!c) return null;
    var g = ctxOf(c);
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    draw(g, w, h);
    cache[key] = c;
    bakeCount++;
    return c;
  }

  /* ══════════════════════════════════════════════════════════════════
   * Part 2 — ref1/ref3 투명 PNG 11종 (v1.8.0 · 비동기 프리로드 · drawImage)
   *   · sf_bumper_lv1~3 · sf_target_lv1~3 · sf_sling_lv1~3 · sf_flipper · sf_save_moon
   *   · PNG 는 부드러운 픽셀아트(AA 포함) → render.js 는 그릴 때만 smoothing true → 즉시 false 복귀.
   *   · 앵커/스케일(월드 단위) — 물리 좌표·반경은 collision.js 가 소유:
   *       bumper : 캔버스 320×320, 링 중심 (160,150), 링 지름 252px = 48 world
   *       target : 캔버스 240×240, 받침 하단 중앙 (120,232). 열매 중심(tg.x,tg.y)은 받침에서 33 world 위
   *       sling  : 캔버스 220×300, 앵커 top-center (110,14), 0.25 world/px
   *       flipper: 캔버스 264×120, 피벗 (50,60), 피벗→끝 187px = (f.len + FLIP_R) world
   *       moon   : 캔버스 128×128, 중심 (64,64), 36 world
   *   · 로드 전 get* 는 null → render.js 가 간단한 원형 폴백을 그린다.
   * ══════════════════════════════════════════════════════════════════ */
  var ASSET_NAMES = [
    'sf_bumper_lv1.png', 'sf_bumper_lv2.png', 'sf_bumper_lv3.png',
    'sf_target_lv1.png', 'sf_target_lv2.png', 'sf_target_lv3.png',
    'sf_sling_lv1.png', 'sf_sling_lv2.png', 'sf_sling_lv3.png',
    'sf_flipper.png', 'sf_save_moon.png'
  ];
  var IMGS = {}, assetsLoaded = 0, assetsFailed = 0, preloadStarted = false;

  function preload(cb) {
    if (preloadStarted) { if (cb && assetsLoaded === ASSET_NAMES.length) cb(); return; }
    preloadStarted = true;
    if (typeof root.Image === 'undefined') { assetsFailed = ASSET_NAMES.length; return; }
    var left = ASSET_NAMES.length;
    for (var i = 0; i < ASSET_NAMES.length; i++) {
      (function (name) {
        var img = new root.Image();
        img.onload = function () {
          IMGS[name] = img; assetsLoaded++; left--;
          if (left === 0 && cb) cb();
        };
        img.onerror = function () { assetsFailed++; left--; if (left === 0 && cb) cb(); };
        img.src = name;
      })(ASSET_NAMES[i]);
    }
  }
  function imgOf(name) { return IMGS[name] || null; }
  function ready() { return assetsLoaded === ASSET_NAMES.length; }
  function assetState() { return { loaded: assetsLoaded, failed: assetsFailed, total: ASSET_NAMES.length }; }

  /* 범퍼: 링 지름 48 world (충돌 r=18 은 collision.js) */
  var BUMPER_RING_WORLD = 48, BUMPER_K = 48 / 252, BUMPER_R = 18;
  var BUMPER_W = 320 * BUMPER_K, BUMPER_AX = 160 * BUMPER_K, BUMPER_AY = 150 * BUMPER_K;
  function getBumper(lv, lit) {
    lv = Math.max(1, Math.min(3, lv | 0 || 1));
    var img = imgOf('sf_bumper_lv' + lv + '.png');
    if (!img) return null;
    return { img: img, w: BUMPER_W, h: BUMPER_W, ax: BUMPER_AX, ay: BUMPER_AY, lit: !!lit };
  }

  /* 타깃: 받침 하단 중앙 앵커(120,232) → 열매 중심은 그 33 world 위 */
  var TARGET_K = 0.26923, TARGET_W = 240 * TARGET_K, TARGET_H = 240 * TARGET_K;
  var TARGET_AX = 120 * TARGET_K, TARGET_AY = 232 * TARGET_K - 33;
  var TARGET_PEDESTAL_DY = 33;
  function getTarget(lv, lit) {
    lv = Math.max(1, Math.min(3, lv | 0 || 1));
    var img = imgOf('sf_target_lv' + lv + '.png');
    if (!img) return null;
    return { img: img, w: TARGET_W, h: TARGET_H, ax: TARGET_AX, ay: TARGET_AY, lit: !!lit };
  }

  /* 슬링샷: 앵커 top-center(110,14), 0.25 world/px → 55×75 world.
   *   SLING_ANCHOR 는 collision.js makeSlings() 의 빗변 좌표와 1:1 (L(113,556) → 좌상(90.25,556)·우하(136.5,622.75)). */
  var SLING_K = 0.25, SLING_W = 220 * SLING_K, SLING_H = 300 * SLING_K;
  var SLING_AX = 110 * SLING_K, SLING_AY = 14 * SLING_K;
  var SLING_ANCHOR = { SL: { x: 113, y: 556 }, SR: { x: 245, y: 556 } };
  function getSling(side, lv) {
    lv = Math.max(1, Math.min(3, lv | 0 || 1));
    var img = imgOf('sf_sling_lv' + lv + '.png');
    if (!img) return null;
    var a = SLING_ANCHOR[side] || SLING_ANCHOR.SL;
    return { img: img, w: SLING_W, h: SLING_H, ax: SLING_AX, ay: SLING_AY, sx: a.x, sy: a.y, side: side };
  }

  /* 플리퍼: 캔버스 264×120 · 피벗 (50,60) · 피벗→끝 187px = 78 world (FLIP_LEN 70 + FLIP_R 8) */
  var FLIP_LEN = 70, FLIP_R = 8;
  var FLIP_W = 264, FLIP_H = 120, FLIP_PIVOT_X = 50, FLIP_PIVOT_Y = 60, FLIP_TIP_PX = 187;
  function getFlipper() {
    var img = imgOf('sf_flipper.png');
    if (!img) return null;
    return { img: img, w: FLIP_W, h: FLIP_H, pivotX: FLIP_PIVOT_X, pivotY: FLIP_PIVOT_Y, tipPx: FLIP_TIP_PX };
  }

  /* SAVE! 초승달: 캔버스 128×128 중심 (64,64), 36 world */
  var CRESCENT_WORLD = 36;
  function getCrescent(on) {
    var img = imgOf('sf_save_moon.png');
    if (!img) return null;
    return { img: img, size: CRESCENT_WORLD, on: !!on };
  }

  /* ── 별빛 공 — 30×30 · 중심 (15,15) · 보이는 반지름 13 (충돌 반경 10 불변) ── */
  var BALL_SIZE = 30, BALL_C = 15;
  function drawBall(g) {
    var cx = BALL_C, cy = BALL_C;
    disc(g, cx, cy, 14.4, 'rgba(9,16,24,0.95)');      // 1px 어두운 외곽
    disc(g, cx, cy, 13.6, '#5A3F14');                 // 어두운 황동 테두리
    disc(g, cx, cy, 13.0, C.gold);                    // 금빛 테두리
    disc(g, cx, cy, 12.0, C.goldHi);                  // 밝은 금빛
    disc(g, cx, cy, 11.0, '#F8FAFC');                 // 은백색 코어
    disc(g, cx, cy + 1.4, 8.6, '#E4DECE');            // 아래쪽 크림 음영
    disc(g, cx - 3.6, cy - 3.8, 3.8, '#FFFFFF');     // 하이라이트
    disc(g, cx - 4.4, cy - 4.6, 1.6, '#FFFFFF');
    px(g, cx + 5, cy + 6, C.goldHi);
    px(g, cx - 6, cy + 3, C.goldHi);
  }
  function getBall() { return sprite('ball', BALL_SIZE, BALL_SIZE, drawBall); }

  /* ══════════════════════════════════════════════════════════════════
   * Part 3 — VFX 6종 × F1~F5 (투명 배경 · 1px 외곽선/2~3단 명암/점묘 파편)
   * ══════════════════════════════════════════════════════════════════ */
  var VFX_TYPES = ['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball'];
  var VFX_FRAMES = 5;
  var VFX_SIZE = { normal: 44, strong: 60, bumper: 64, combo: 68, trail: 6, multiball: 92 };

  function drawVfxNormal(g, f) {
    var s = VFX_SIZE.normal, c = s / 2, i;
    if (f === 0) {
      plus(g, c, c, 2, C.gold);
      plus(g, c, c, 5, C.goldHi, C.white);
      px(g, c - 1, c - 1, C.white); px(g, c + 1, c + 1, C.white);
    } else if (f === 1) {
      annulus(g, c, c, 7.4, 8.6, C.mint);
      for (i = 0; i < 4; i++) { var a = Math.PI / 4 + i * Math.PI / 2; dot(g, c + Math.cos(a) * 11.5 - 0.5, c + Math.sin(a) * 11.5 - 0.5, 1.3, C.gold); }
      px(g, c, c, C.mintHi);
    } else if (f === 2) {
      for (i = 0; i < 8; i++) { var a2 = i * Math.PI / 4; annulusArc(g, c, c, 12.4, 13.6, a2, a2 + 0.34, '#3FE0C5'); }
      for (i = 0; i < 4; i++) { var a3 = i * Math.PI / 2 + Math.PI / 4; px(g, Math.round(c + Math.cos(a3) * 16), Math.round(c + Math.sin(a3) * 16), C.gold); }
    } else if (f === 3) {
      for (i = 0; i < 10; i++) { var a4 = i * Math.PI / 5; annulusArc(g, c, c, 16.4, 17.4, a4, a4 + 0.24, '#2A7A72'); }
      dot(g, c - 1, c - 1, 1.0, C.goldDk);
    } else {
      dot(g, c - 5, c - 4, 1.0, '#1E4D4A'); dot(g, c + 4, c - 6, 1.0, '#1E4D4A');
      px(g, c + 1, c + 5, '#5A4224'); px(g, c - 6, c + 3, '#5A4224');
    }
  }

  function drawVfxStrong(g, f) {
    var s = VFX_SIZE.strong, c = s / 2, i;
    if (f === 0) {
      // 밝은 금빛 8각 버스트
      star(g, c, c, 4, 22, 4.4, -Math.PI / 2, C.gold);
      star(g, c, c, 4, 13, 3.4, -Math.PI / 4, C.goldHi);
      star(g, c, c, 4, 8, 2.6, 0, C.white);
      px(g, c, c, C.white);
    } else if (f === 1) {
      // 민트·골드 꽃잎 버스트 + 코어
      for (i = 0; i < 4; i++) {
        var a = Math.PI / 4 + i * Math.PI / 2;
        var ex = c + Math.cos(a) * 16, ey = c + Math.sin(a) * 16;
        line(g, c + Math.cos(a) * 5, c + Math.sin(a) * 5, ex, ey, C.mint, 2);
        dot(g, ex - 0.5, ey - 0.5, 2.2, C.gold);
      }
      for (i = 0; i < 4; i++) { var a2 = i * Math.PI / 2; line(g, c + Math.cos(a2) * 4, c + Math.sin(a2) * 4, c + Math.cos(a2) * 12, c + Math.sin(a2) * 12, C.goldHi, 1); }
      dot(g, c - 0.5, c - 0.5, 3.2, C.white);
    } else if (f === 2) {
      // 골드 외곽 링 + 대각 꽃잎
      annulus(g, c, c, 16.6, 18.6, C.gold);
      annulus(g, c, c, 18.6, 19.4, '#8C561B');
      for (i = 0; i < 4; i++) {
        var a3 = Math.PI / 4 + i * Math.PI / 2;
        dot(g, c + Math.cos(a3) * 23 - 0.5, c + Math.sin(a3) * 23 - 0.5, 3.0, C.goldHi);
        dot(g, c + Math.cos(a3) * 23 - 0.5, c + Math.sin(a3) * 23 - 0.5, 1.2, C.white);
      }
      annulus(g, c, c, 11.4, 12.2, C.mint);
    } else if (f === 3) {
      // 다이아 파편 (8방향 흩어짐)
      for (i = 0; i < 8; i++) {
        var a4 = i * Math.PI / 4 + 0.2;
        var r4 = 18 + (i % 2) * 5;
        dot(g, c + Math.cos(a4) * r4, c + Math.sin(a4) * r4, 1.6, i % 2 ? C.gold : C.mint);
      }
      annulus(g, c, c, 22.4, 23.2, '#5A4224');
    } else {
      for (i = 0; i < 6; i++) { var a5 = i * Math.PI / 3 + 0.5; dot(g, c + Math.cos(a5) * 26, c + Math.sin(a5) * 26, 1.0, '#6B5426'); }
      dot(g, c + 2, c + 3, 1.2, '#1E4D4A');
    }
  }

  function drawVfxBumper(g, f) {
    var s = VFX_SIZE.bumper, c = s / 2, i;
    if (f === 0) {
      star(g, c, c, 5, 10.5, 4.4, -Math.PI / 2, '#15473C');
      annulus(g, c, c, 25.4, 27.0, '#15473C');
    } else if (f === 1) {
      star(g, c, c, 5, 11.5, 4.8, -Math.PI / 2, C.mint);
      star(g, c, c, 5, 7.2, 3.0, -Math.PI / 2, C.mintHi);
      annulus(g, c, c, 25.4, 26.6, C.mint);
      annulus(g, c, c, 28.4, 29.2, C.mintHi);
    } else if (f === 2) {
      star(g, c, c, 5, 12, 5.0, -Math.PI / 2, C.gold);
      star(g, c, c, 5, 7.6, 3.0, -Math.PI / 2, C.white);
      annulus(g, c, c, 24.4, 25.4, C.gold);
      annulus(g, c, c, 27.4, 28.2, C.goldHi);
      annulus(g, c, c, 30.2, 30.8, C.gold);
    } else if (f === 3) {
      annulus(g, c, c, 26.2, 28.4, C.teal);
      annulus(g, c, c, 28.4, 29.2, '#15473C');
      star(g, c, c, 5, 8.4, 3.4, -Math.PI / 2, C.teal);
    } else {
      star(g, c - 8, c - 6, 4, 4.2, 1.6, 0, C.mintHi);
      star(g, c + 9, c + 5, 4, 3.6, 1.4, 0.4, C.mint);
    }
  }

  /* 콤보 발동 — F2 에 ×N 문자를 굽는다 (기존 팝업 텍스트와 같은 자리·중복은 기존 팝업이 담당) */
  function drawVfxCombo(g, f, count) {
    var s = VFX_SIZE.combo, c = s / 2, i;
    if (f === 0) {
      for (i = 0; i < 5; i++) dot(g, c - 8 + i * 4, c + 16 - i * 4.4, 1.3, i % 2 ? C.goldHi : C.gold);
      plus(g, c, c + 20, 1, C.goldHi, C.white);
    } else if (f === 1) {
      // v1.8.0: ×N 문자 베이킹 제거 — 팝업(drawHitPopup)의 COMBO ×N 텍스트와 겹쳐 '× ×3' 이중 표기가 되던 문제 수정
      for (i = 0; i < 4; i++) { var a = Math.PI / 4 + i * Math.PI / 2; plus(g, c + Math.cos(a) * 24, c + Math.sin(a) * 24, 1, i % 2 ? C.mint : C.gold); }
      for (i = 0; i < 8; i++) { var a1 = i * Math.PI / 4 + 0.39; star(g, c + Math.cos(a1) * 15, c + Math.sin(a1) * 15, 4, 3.2, 1.2, 0, i % 2 ? C.goldHi : C.mint); }
    } else if (f === 2) {
      for (i = 0; i < 8; i++) { var a2 = i * Math.PI / 4; star(g, c + Math.cos(a2) * 21, c + Math.sin(a2) * 21, 4, 4.0 + (i % 2), 1.5, 0, i % 2 ? C.mint : C.gold); }
    } else if (f === 3) {
      star(g, c, c, 8, 28, 10, 0, C.gold);
      star(g, c, c, 8, 17, 6, Math.PI / 8, C.goldHi);
      star(g, c, c, 8, 8, 3, 0, C.white);
    } else {
      for (i = 0; i < 12; i++) {
        var a3 = i * Math.PI / 6 + 0.3, r3 = 14 + (i % 3) * 8;
        dot(g, c + Math.cos(a3) * r3, c + Math.sin(a3) * r3, 1.0, i % 3 === 0 ? C.mint : (i % 3 === 1 ? C.gold : C.goldHi));
      }
    }
  }

  /* 별빛 공 궤적 점 — 6×6, 프레임이 갈수록 작고 민트 쪽으로 */
  function drawVfxTrail(g, f) {
    var c = 3;
    if (f === 0) { disc(g, c, c, 2.6, C.goldHi); disc(g, c, c, 1.4, C.white); }
    else if (f === 1) { disc(g, c, c, 2.2, C.gold); disc(g, c, c, 1.1, C.goldHi); }
    else if (f === 2) { disc(g, c, c, 1.8, '#C9A96E'); px(g, c, c, C.goldHi); }
    else if (f === 3) { disc(g, c, c, 1.4, C.mint); px(g, c, c, C.mintHi); }
    else { px(g, c, c, '#1F6E6A'); px(g, c - 1, c, '#15473C'); }
  }

  function drawVfxMultiball(g, f) {
    var s = VFX_SIZE.multiball, c = s / 2, i;
    var dirs = [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6];      // 위 · 오른아래 · 왼아래 3갈래
    var cols = [C.goldHi, C.mint, C.amber];
    if (f === 0) {
      annulus(g, c, c, 6.4, 9.4, C.gold);
      annulus(g, c, c, 9.4, 10.4, C.goldDk);
      dot(g, c - 0.5, c - 0.5, 4.6, C.white);
    } else if (f === 1) {
      for (i = 0; i < 3; i++) {
        var a = dirs[i];
        line(g, c + Math.cos(a) * 4, c + Math.sin(a) * 4, c + Math.cos(a) * 17, c + Math.sin(a) * 17, cols[i], 2);
        dot(g, c + Math.cos(a) * 17 - 0.5, c + Math.sin(a) * 17 - 0.5, 2.4, C.white);
      }
      annulus(g, c, c, 11.4, 12.4, C.gold);
      dot(g, c - 0.5, c - 0.5, 3.0, C.white);
    } else if (f === 2) {
      for (i = 0; i < 3; i++) {
        var a2 = dirs[i];
        for (var k = 6; k <= 14; k += 3) px(g, Math.round(c + Math.cos(a2) * (21 + k)), Math.round(c + Math.sin(a2) * (21 + k)), cols[i]);
        dot(g, c + Math.cos(a2) * 21 - 0.5, c + Math.sin(a2) * 21 - 0.5, 3.4, cols[i]);
        dot(g, c + Math.cos(a2) * 21 - 0.5, c + Math.sin(a2) * 21 - 0.5, 1.6, C.white);
      }
      annulus(g, c, c, 15.4, 16.2, C.goldDk);
    } else if (f === 3) {
      for (i = 0; i < 3; i++) {
        var a3 = dirs[i];
        dot(g, c + Math.cos(a3) * 31 - 0.5, c + Math.sin(a3) * 31 - 0.5, 2.6, cols[i]);
        px(g, Math.round(c + Math.cos(a3) * 36), Math.round(c + Math.sin(a3) * 36), cols[i]);
        px(g, Math.round(c + Math.cos(a3) * 39), Math.round(c + Math.sin(a3) * 39), cols[i]);
      }
      annulus(g, c, c, 22.4, 23.0, '#3A2A0C');
    } else {
      for (i = 0; i < 6; i++) {
        var a4 = dirs[i % 3] + (i >= 3 ? 0.28 : -0.28);
        dot(g, c + Math.cos(a4) * (38 + (i >= 3 ? 3 : 0)), c + Math.sin(a4) * (38 + (i >= 3 ? 3 : 0)), 1.2, i % 2 ? '#3A2A0C' : cols[i % 3]);
      }
    }
  }

  function getVfx(type, frame, count) {
    frame = Math.max(0, Math.min(VFX_FRAMES - 1, frame | 0));
    if (type === 'trail') return sprite('vfx_trail_' + frame, 6, 6, function (g) { drawVfxTrail(g, frame); });
    if (type === 'combo') {
      var n = Math.max(2, Math.min(99, count | 0 || 2));
      var key = 'vfx_combo_' + frame + (frame === 1 ? '_' + n : '');
      var s = VFX_SIZE.combo;
      return sprite(key, s, s, function (g) { drawVfxCombo(g, frame, n); });
    }
    var sz = VFX_SIZE[type] || 44;
    return sprite('vfx_' + type + '_' + frame, sz, sz, function (g) {
      if (type === 'normal') drawVfxNormal(g, frame);
      else if (type === 'strong') drawVfxStrong(g, frame);
      else if (type === 'bumper') drawVfxBumper(g, frame);
      else if (type === 'multiball') drawVfxMultiball(g, frame);
    });
  }

  /* 부팅 시 1회 VFX 예열 (PNG 시설 11종은 preload 가 비동기 로드) */
  function warm() {
    getBall();
    getVfx('trail', 0, 0);
    for (var i = 0; i < VFX_TYPES.length; i++) {
      if (VFX_TYPES[i] === 'combo') {
        for (var f = 0; f < VFX_FRAMES; f++) {
          if (f === 1) { for (var n = 2; n <= 12; n++) getVfx('combo', f, n); }
          else getVfx('combo', f, 2);
        }
      } else {
        for (var f2 = 0; f2 < VFX_FRAMES; f2++) getVfx(VFX_TYPES[i], f2, 2);
      }
    }
    return bakeCount;
  }

  root.PinballStarfallSprites = {
    COLORS: C,
    ASSET_NAMES: ASSET_NAMES,
    preload: preload, ready: ready, assetState: assetState,
    BUMPER_RING_WORLD: BUMPER_RING_WORLD, BUMPER_R: BUMPER_R,
    BUMPER_W: BUMPER_W, BUMPER_AX: BUMPER_AX, BUMPER_AY: BUMPER_AY,
    TARGET_K: TARGET_K, TARGET_W: TARGET_W, TARGET_H: TARGET_H,
    TARGET_AX: TARGET_AX, TARGET_AY: TARGET_AY, TARGET_PEDESTAL_DY: TARGET_PEDESTAL_DY,
    SLING_K: SLING_K, SLING_W: SLING_W, SLING_H: SLING_H,
    SLING_AX: SLING_AX, SLING_AY: SLING_AY, SLING_ANCHOR: SLING_ANCHOR,
    FLIP_W: FLIP_W, FLIP_H: FLIP_H, FLIP_PIVOT_X: FLIP_PIVOT_X, FLIP_PIVOT_Y: FLIP_PIVOT_Y,
    FLIP_TIP_PX: FLIP_TIP_PX, FLIP_LEN: FLIP_LEN, FLIP_R: FLIP_R,
    BALL_SIZE: BALL_SIZE, BALL_C: BALL_C,
    CRESCENT_WORLD: CRESCENT_WORLD,
    VFX_TYPES: VFX_TYPES, VFX_FRAMES: VFX_FRAMES, VFX_SIZE: VFX_SIZE,
    getBumper: getBumper, getTarget: getTarget, getSling: getSling, getFlipper: getFlipper,
    getBall: getBall, getCrescent: getCrescent, getVfx: getVfx,
    warm: warm,
    bakeCount: function () { return bakeCount; },
    cacheSize: function () { return Object.keys(cache).length; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
