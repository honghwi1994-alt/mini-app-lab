/* ============================================================================
 * starfallSprites.js — STARFALL GARDEN 오프스크린 사전 캐시 스프라이트 (16비트 픽셀)
 * ----------------------------------------------------------------------------
 *  · 이미지 파일·crop 없음: 모든 그림을 픽셀 연산으로 오프스크린 캔버스에 1회 굽는다.
 *  · Part 2 — 시설 9종: 별꽃 범퍼 Lv.1~3 · 달빛 열매 타깃 Lv.1~3 · 탄성 덩굴 슬링샷 Lv.1~3(좌·우)
 *             + 별의 꽃잎 플리퍼 · 별빛 공 · SAVE! 초승달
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
   * Part 2 — 시설 9종 + 플리퍼 · 공 · 초승달
   * ══════════════════════════════════════════════════════════════════ */

  /* ── 별꽃 범퍼 (STAR BLOOM) 56×56 · 중심 (28,28) · 충돌 반경 r=22 고정 ── */
  var BUMPER_SIZE = 56, BUMPER_C = 28, BUMPER_R = 22;

  function drawBumper(g, lv, lit) {
    var cx = BUMPER_C, cy = BUMPER_C, i;
    var ringBase = lit ? C.goldHi : '#8A6A3A';
    var ringHi = lit ? C.white : C.brassHi;
    var ringDk = lit ? C.gold : C.brassDk;

    // 1px 흑요석 외곽 → 브라스 외곽 링
    disc(g, cx, cy, BUMPER_R + 1.6, C.out);
    disc(g, cx, cy, BUMPER_R + 0.4, ringBase);
    // 좌상단 하이라이트 / 우하단 그림자 (브라스 링)
    for (var y = 0; y < BUMPER_SIZE; y++) {
      for (var x = 0; x < BUMPER_SIZE; x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > BUMPER_R - 3.4 && d <= BUMPER_R + 0.4) {
          var t = dx + dy;
          if (t < -10) px(g, x, y, ringHi);
          else if (t > 12) px(g, x, y, ringDk);
        }
      }
    }
    // 안쪽 홈 + 꽃밭 배경
    annulus(g, cx, cy, BUMPER_R - 4.6, BUMPER_R - 3.2, C.out);
    disc(g, cx, cy, BUMPER_R - 4.4, lv >= 3 ? '#103540' : (lv === 2 ? '#0E2E38' : '#0B2530'));
    annulus(g, cx, cy, BUMPER_R - 6.2, BUMPER_R - 5.0, lit ? C.mintHi : C.mintDk);

    // 하단 게이지 아크 — 세그먼트 5칸 (레벨에 따라 점등)
    var segN = 5, litN = lv === 3 ? 5 : (lv === 2 ? 3 : 2);
    var a0 = Math.PI * 0.22, a1 = Math.PI * 0.78;
    for (i = 0; i < segN; i++) {
      var sa = a0 + (a1 - a0) * (i / segN) + 0.035;
      var ea = a0 + (a1 - a0) * ((i + 1) / segN) - 0.035;
      var on = i < litN;
      annulusArc(g, cx, cy, BUMPER_R + 2.0, BUMPER_R + 4.6, sa, ea, C.out);
      annulusArc(g, cx, cy, BUMPER_R + 2.3, BUMPER_R + 4.0, sa, ea, on ? (lv >= 3 ? C.gold : C.mint) : '#1B2B33');
      if (on) annulusArc(g, cx, cy, BUMPER_R + 3.4, BUMPER_R + 4.0, sa, ea, lv >= 3 ? C.goldHi : C.mintHi);
    }
    // 받침대 (하단 황동 판)
    rect(g, cx - 8, cy + BUMPER_R + 3, 16, 4, C.out);
    rect(g, cx - 7, cy + BUMPER_R + 3, 14, 2, C.bronze);
    rect(g, cx - 6, cy + BUMPER_R + 3, 6, 1, C.brassHi);

    // ── 내부 별꽃 ──
    if (lv <= 1) {
      // Lv.1 닫힌 청록/민트 별꽃 봉오리
      star(g, cx, cy, 8, 16.0, 5.6, 0.0, C.out);
      star(g, cx, cy, 8, 14.6, 4.6, 0.0, '#1E6B72');
      star(g, cx, cy, 8, 10.6, 3.6, 0.4, C.tealMd);
      star(g, cx, cy, 8, 6.8, 2.4, 0.0, C.tealLt);
      disc(g, cx, cy, 3.6, lit ? C.white : '#B9FFF0');
      disc(g, cx, cy, 1.8, C.white);
    } else if (lv === 2) {
      // Lv.2 반개화 + 밝은 5각 별 코어
      star(g, cx, cy, 8, 16.4, 5.4, Math.PI / 8, C.out);
      star(g, cx, cy, 8, 15.0, 4.6, Math.PI / 8, '#247A80');
      star(g, cx, cy, 8, 12.6, 4.0, Math.PI / 8, C.tealLt);
      star(g, cx, cy, 8, 9.4, 3.0, 0.0, '#8CF0CE');
      star(g, cx, cy, 5, 7.6, 3.2, -Math.PI / 2, C.gold);
      star(g, cx, cy, 5, 6.2, 2.6, -Math.PI / 2, lit ? C.white : C.cream);
      disc(g, cx, cy, 1.9, C.white);
    } else {
      // Lv.3 이중 겹꽃 만개 + 금빛 끝단 + 코어 별
      star(g, cx, cy, 8, 16.8, 5.2, Math.PI / 8, C.out);
      star(g, cx, cy, 8, 15.4, 4.4, Math.PI / 8, C.gold);
      star(g, cx, cy, 8, 12.6, 3.8, Math.PI / 8, C.tealMd);
      star(g, cx, cy, 8, 11.4, 3.2, 0.0, '#8CF0CE');
      star(g, cx, cy, 8, 9.0, 2.6, Math.PI / 8, C.mintHi);
      star(g, cx, cy, 5, 8.4, 3.6, -Math.PI / 2, C.goldHi);
      star(g, cx, cy, 5, 6.0, 2.4, -Math.PI / 2, lit ? C.white : C.gold);
      disc(g, cx, cy, 2.2, C.white);
      // 비충돌 바깥 반짝임 4곳 (r 25~27 — 공 반지름과 무관한 장식)
      plus(g, cx - 24, cy - 22, 1, C.gold, C.goldHi);
      plus(g, cx + 24, cy - 21, 1, C.gold, C.goldHi);
      plus(g, cx - 22, cy + 23, 1, C.brass, C.brassHi);
      plus(g, cx + 23, cy + 22, 1, C.gold, C.goldHi);
    }
    if (lit) {
      // 타격 순간: 꽃잎 밝아짐 + 링 하이라이트
      annulus(g, cx, cy, BUMPER_R - 1.4, BUMPER_R + 1.2, C.white);
      star(g, cx, cy, 8, 13.6, 4.2, 0.0, C.white);
      disc(g, cx, cy, 3.0, C.white);
    }
  }

  function getBumper(lv, lit) {
    lv = lv >= 3 ? 3 : (lv === 2 ? 2 : 1);
    return sprite('bumper_' + lv + (lit ? '_lit' : ''), BUMPER_SIZE, BUMPER_SIZE, function (g) { drawBumper(g, lv, !!lit); });
  }

  /* ── 달빛 열매 타깃 (MOON FRUIT) 34×40 · 열매 중심 (17,18) · 충돌 반경 r=12 고정 ── */
  var TARGET_W = 34, TARGET_H = 40, TARGET_AX = 17, TARGET_AY = 18;

  function teardropPts(cx, cy, r) {
    // 위로 뾰족한 물방울: 끝 (cx, cy-r-6) → 원형 몸통 r
    var pts = [[cx, cy - r - 6.5]];
    var i;
    for (i = 0; i <= 20; i++) {
      var a = -Math.PI * 0.36 + (Math.PI * 0.72) * (i / 20);      // 위쪽 어깨
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r - 1]);
    }
    pts.push([cx + r * 0.95, cy + r - 1]);
    for (i = 0; i <= 16; i++) {
      var b = Math.PI * 0.14 + Math.PI * 0.72 * (i / 16);         // 아래 둥근 부분
      pts.push([cx + Math.cos(b) * r * 0.95, cy + Math.sin(b) * r * 0.9 + 1]);
    }
    pts.push([cx - r * 0.95, cy + r - 1]);
    var out = [];
    // 좌우 대칭 순서 정리: 오른쪽 위 → 오른쪽 아래 → 왼쪽 아래 → 왼쪽 위
    for (i = 0; i < pts.length; i++) out.push(pts[i]);
    return out;
  }

  function drawTarget(g, lv, lit) {
    var cx = TARGET_AX, cy = TARGET_AY, i;
    // 황동 받침대
    rect(g, cx - 11, cy + 15, 22, 3, C.out);
    rect(g, cx - 9, cy + 13, 18, 3, C.bronze);
    rect(g, cx - 9, cy + 13, 18, 1, C.brassHi);
    rect(g, cx - 6, cy + 16, 12, 4, C.out);
    rect(g, cx - 5, cy + 16, 10, 3, C.brassDk);
    rect(g, cx - 4, cy + 16, 4, 1, C.brass);

    // 몸통 (물방울) 외곽
    var pts0 = teardropPts(cx, cy, 12.6);
    poly(g, pts0, C.out);
    var pts1 = teardropPts(cx, cy, 11.6);

    if (lv <= 1) {
      // Lv.1 닫힌 금빛 씨앗/봉오리
      poly(g, pts1, '#8C6B2E');
      poly(g, teardropPts(cx, cy, 9.6), '#C89B45');
      poly(g, teardropPts(cx, cy, 6.6), '#E6BE62');
      // 세로 껍질 문양
      line(g, cx, cy - 13, cx, cy + 9, '#8C6B2E', 1);
      line(g, cx - 4, cy - 4, cx - 1, cy - 10, '#F3D58A', 1);
      line(g, cx + 4, cy - 2, cx + 1, cy - 8, '#8C6B2E', 1);
      disc(g, cx, cy + 1, 2.2, '#8C6B2E');
    } else if (lv === 2) {
      // Lv.2 민트/그린 잎 확장 + 꽃잎 개방
      poly(g, pts1, '#1F6E48');
      poly(g, teardropPts(cx, cy, 9.4), '#2E9A63');
      poly(g, teardropPts(cx, cy, 6.8), C.gold);
      poly(g, teardropPts(cx, cy, 4.2), C.cream);
      // 좌우 잎 (아래쪽으로 퍼지는 잎)
      poly(g, [[cx - 2, cy + 9], [cx - 13, cy + 7], [cx - 15, cy + 13], [cx - 6, cy + 14]], C.out);
      poly(g, [[cx - 4, cy + 9], [cx - 12, cy + 8], [cx - 13, cy + 12], [cx - 6, cy + 12]], '#2E9A63');
      poly(g, [[cx + 2, cy + 9], [cx + 13, cy + 7], [cx + 15, cy + 13], [cx + 6, cy + 14]], C.out);
      poly(g, [[cx + 4, cy + 9], [cx + 12, cy + 8], [cx + 13, cy + 12], [cx + 6, cy + 12]], '#2E9A63');
      line(g, cx - 10, cy + 10, cx - 5, cy + 10, C.mintHi, 1);
      line(g, cx + 10, cy + 10, cx + 5, cy + 10, C.mintHi, 1);
      disc(g, cx, cy + 1, 2.4, C.goldHi);
      px(g, cx, cy, C.white);
    } else {
      // Lv.3 빛나는 금빛 별빛 열매 + 작은 십자 반짝임
      poly(g, pts1, C.goldDk);
      poly(g, teardropPts(cx, cy, 10.2), C.gold);
      poly(g, teardropPts(cx, cy, 7.4), C.goldHi);
      poly(g, teardropPts(cx, cy, 4.4), C.white);
      // 민트 잎 받침
      poly(g, [[cx - 2, cy + 8], [cx - 14, cy + 6], [cx - 15, cy + 13], [cx - 6, cy + 15]], C.out);
      poly(g, [[cx - 4, cy + 9], [cx - 12, cy + 7], [cx - 13, cy + 12], [cx - 6, cy + 13]], C.teal);
      poly(g, [[cx + 2, cy + 8], [cx + 14, cy + 6], [cx + 15, cy + 13], [cx + 6, cy + 15]], C.out);
      poly(g, [[cx + 4, cy + 9], [cx + 12, cy + 7], [cx + 13, cy + 12], [cx + 6, cy + 13]], C.teal);
      line(g, cx - 10, cy + 9, cx - 5, cy + 10, C.mintHi, 1);
      line(g, cx + 10, cy + 9, cx + 5, cy + 10, C.mintHi, 1);
      // 작은 십자 반짝임 (열매 위 좌우 + 내부)
      plus(g, cx - 11, cy - 9, 1, C.goldHi, C.white);
      plus(g, cx + 12, cy - 6, 1, C.goldHi, C.white);
      plus(g, cx, cy - 15, 1, C.cream, C.white);
      disc(g, cx, cy, 2.4, C.white);
    }
    if (lit) {
      poly(g, teardropPts(cx, cy, 11.6), C.white);
      poly(g, teardropPts(cx, cy, 7.6), C.goldHi);
      disc(g, cx, cy, 3.0, C.white);
    }
  }

  function getTarget(lv, lit) {
    lv = lv >= 3 ? 3 : (lv === 2 ? 2 : 1);
    return sprite('target_' + lv + (lit ? '_lit' : ''), TARGET_W, TARGET_H, function (g) { drawTarget(g, lv, !!lit); });
  }

  /* ── 탄성 덩굴 슬링샷 (SPRING VINE) — 충돌 선분 (26,404)-(72,452) / (332,404)-(286,452) 고정 ── */
  var SLING_DEF = {
    SL: { ax: 26, ay: 404, bx: 72, by: 452 },
    SR: { ax: 332, ay: 404, bx: 286, by: 452 }
  };
  var SLING_PAD = 14;

  function drawSling(g, side, lv, ox, oy, w, h) {
    var d = SLING_DEF[side];
    var x0 = d.ax - ox, y0 = d.ay - oy, x1 = d.bx - ox, y1 = d.by - oy;
    var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / L, uy = dy / L;
    var nx = uy, ny = -ux;            // 공이 맞는 안쪽(플레이필드) 법선
    var halfW = 3.2 + (lv >= 2 ? 0.6 : 0) + (lv >= 3 ? 0.6 : 0);   // 프레임 반폭(월드 px)
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var px0 = x + 0.5 - x0, py0 = y + 0.5 - y0;
        var t = px0 * ux + py0 * uy;
        if (t < -2 || t > L + 2) continue;
        var s = px0 * nx + py0 * ny;              // + = 플레이필드(안쪽) 쪽
        var a = Math.abs(s);
        var endDist = Math.min(t < 0 ? -t : (t > L ? t - L : 0), 99);
        if (a <= halfW + 1.2) px(g, x, y, C.out);                                  // 1px 외곽선
        if (a <= halfW) {
          if (s > 0) {
            // 안쪽(타격면): 황동 하이라이트
            px(g, x, y, a > halfW - 1.1 ? (lv >= 3 ? C.mintHi : C.goldHi) : (lv >= 3 ? C.gold : C.bronze));
          } else {
            // 바깥쪽: 어두운 황동
            px(g, x, y, a > halfW - 1.0 ? C.brassDk : '#5A4224');
          }
        }
      }
    }
    // 리벳 (양 끝 + 가운데)
    function rivet(t) {
      var rx = x0 + ux * t, ry = y0 + uy * t;
      disc(g, rx, ry, 1.9, C.out);
      disc(g, rx, ry, 1.3, C.brass);
      px(g, Math.round(rx) - 1, Math.round(ry) - 1, C.brassHi);
    }
    rivet(2.5); rivet(L - 2.5); rivet(L * 0.5);

    // 내부 덩굴(줄기) — 프레임 바깥쪽 어두운 홈 안을 타고 흐른다
    var steps = Math.ceil(L);
    for (var i = 2; i < steps - 1; i++) {
      var tt = i;
      var sway = Math.sin(tt * 0.26 + (side === 'SL' ? 0 : 1.3)) * (lv >= 3 ? 1.5 : 1.1);
      var bx = x0 + ux * tt - nx * (halfW + 1.6 + sway);
      var by = y0 + uy * tt - ny * (halfW + 1.6 + sway);
      px(g, Math.round(bx), Math.round(by), C.out);
      px(g, Math.round(bx), Math.round(by) - 1, lv >= 2 ? C.teal : (lv === 1 ? '#3B5A3A' : C.teal));
      if (lv >= 2) px(g, Math.round(bx), Math.round(by), lv >= 3 ? C.tealLt : C.teal);
      // 잎 (레벨에 따라 개수 증가)
      var leafEvery = lv === 1 ? 16 : (lv === 2 ? 9 : 7);
      if (i % leafEvery === 4) {
        var lx = Math.round(bx), ly = Math.round(by);
        rect(g, lx - 2, ly - 1, 4, 2, C.out);
        rect(g, lx - 1, ly - 1, 3, 1, lv === 1 ? '#5B6B45' : (lv === 2 ? C.teal : C.mint));
        px(g, lx + 1, ly - 1, lv === 1 ? '#868260' : C.mintHi);
      }
    }
    // Lv.3: 꽃·봉오리 맺힘 + 타격면 민트/골드 강조
    if (lv >= 3) {
      var spots = [L * 0.28, L * 0.7];
      for (var si = 0; si < spots.length; si++) {
        var fx = x0 + ux * spots[si] - nx * (halfW + 2.4), fy = y0 + uy * spots[si] - ny * (halfW + 2.4);
        disc(g, fx, fy, 2.6, C.out);
        disc(g, fx, fy, 1.9, C.gold);
        disc(g, fx, fy, 1.0, C.goldHi);
      }
      // 안쪽 타격면 전체 민트 강조선
      for (var j = 1; j < steps - 1; j++) {
        var ex = x0 + ux * j + nx * (halfW - 0.6), ey = y0 + uy * j + ny * (halfW - 0.6);
        px(g, Math.round(ex), Math.round(ey), (j % 3 === 0) ? C.goldHi : C.mintHi);
      }
    } else if (lv === 2) {
      // Lv.2: 안쪽 타격면 밝은 황동 강조
      for (var j2 = 2; j2 < steps - 2; j2 += 2) {
        var ex2 = x0 + ux * j2 + nx * (halfW - 0.6), ey2 = y0 + uy * j2 + ny * (halfW - 0.6);
        px(g, Math.round(ex2), Math.round(ey2), C.brass);
      }
    }
  }

  function getSling(side, lv) {
    lv = lv >= 3 ? 3 : (lv === 2 ? 2 : 1);
    var d = SLING_DEF[side];
    var minX = Math.min(d.ax, d.bx) - SLING_PAD, minY = Math.min(d.ay, d.by) - SLING_PAD;
    var maxX = Math.max(d.ax, d.bx) + SLING_PAD, maxY = Math.max(d.ay, d.by) + SLING_PAD;
    var w = maxX - minX, h = maxY - minY;
    var cv = sprite('sling_' + side + '_' + lv, w, h, function (g) { drawSling(g, side, lv, minX, minY, w, h); });
    return { canvas: cv, x: minX, y: minY, w: w, h: h };
  }

  /* ── 별의 꽃잎 플리퍼 (STAR PETALS) — 길이 70 · 반지름 8 · 피벗 기준 90×18 ── */
  var FLIP_W = 90, FLIP_H = 18, FLIP_PIVOT_X = 9, FLIP_PIVOT_Y = 9, FLIP_LEN = 70, FLIP_R = 8;

  function drawFlipper(g) {
    var x, y;
    // 외곽 캡슐 (피벗 9,9 → 끝 79,9, r 8)
    for (y = 0; y < FLIP_H; y++) {
      for (x = 0; x < FLIP_W; x++) {
        var px0 = x + 0.5, py0 = y + 0.5;
        var tt = Math.max(0, Math.min(FLIP_LEN, px0 - FLIP_PIVOT_X));
        var ddx = px0 - (FLIP_PIVOT_X + tt), ddy = py0 - FLIP_PIVOT_Y;
        var d = Math.sqrt(ddx * ddx + ddy * ddy);
        if (d <= FLIP_R + 1.1) px(g, x, y, C.out);
        if (d <= FLIP_R) {
          var shade = Math.max(-1, Math.min(1, ddy / FLIP_R));
          var col = shade < -0.45 ? C.goldHi : (shade < 0.05 ? C.gold : (shade < 0.5 ? '#C88D2E' : C.goldDk));
          px(g, x, y, col);
        }
      }
    }
    // 꽃잎 각인 (중앙 잎줄기 + 잎맥)
    var vein = C.goldHi;
    line(g, FLIP_PIVOT_X + 14, FLIP_PIVOT_Y, FLIP_PIVOT_X + 58, FLIP_PIVOT_Y, '#C88D2E', 1);
    line(g, FLIP_PIVOT_X + 20, FLIP_PIVOT_Y - 3, FLIP_PIVOT_X + 40, FLIP_PIVOT_Y - 1, vein, 1);
    line(g, FLIP_PIVOT_X + 20, FLIP_PIVOT_Y + 3, FLIP_PIVOT_X + 40, FLIP_PIVOT_Y + 1, '#C88D2E', 1);
    line(g, FLIP_PIVOT_X + 42, FLIP_PIVOT_Y - 3, FLIP_PIVOT_X + 58, FLIP_PIVOT_Y - 1, vein, 1);
    line(g, FLIP_PIVOT_X + 42, FLIP_PIVOT_Y + 3, FLIP_PIVOT_X + 58, FLIP_PIVOT_Y + 1, '#C88D2E', 1);
    // 피벗 원 + 리벳
    disc(g, FLIP_PIVOT_X, FLIP_PIVOT_Y, 4.6, C.out);
    disc(g, FLIP_PIVOT_X, FLIP_PIVOT_Y, 3.6, C.brass);
    disc(g, FLIP_PIVOT_X, FLIP_PIVOT_Y, 1.6, C.white);
    // 끝단 캡
    disc(g, FLIP_PIVOT_X + FLIP_LEN, FLIP_PIVOT_Y, 3.0, C.cream);
    disc(g, FLIP_PIVOT_X + FLIP_LEN, FLIP_PIVOT_Y, 1.4, C.white);
  }
  function getFlipper() { return sprite('flipper', FLIP_W, FLIP_H, drawFlipper); }

  /* ── 별빛 공 — 26×26 · 중심 (13,13) · 반지름 10 ── */
  var BALL_SIZE = 26, BALL_C = 13;
  function drawBall(g) {
    disc(g, BALL_C, BALL_C, 12.4, '#3A2A0C');       // 금빛 테두리 외곽(어두운 황동)
    disc(g, BALL_C, BALL_C, 11.6, C.gold);
    disc(g, BALL_C, BALL_C, 10.6, C.goldHi);
    disc(g, BALL_C, BALL_C, 9.6, '#F8FAFC');         // 은백색 코어
    disc(g, BALL_C, BALL_C + 1.2, 7.4, '#E8E2D2');   // 아래쪽 은은한 크림 음영
    disc(g, BALL_C - 3.2, BALL_C - 3.4, 3.4, '#FFFFFF');
    px(g, BALL_C - 4, BALL_C - 4, '#FFFFFF');
    px(g, BALL_C + 4, BALL_C + 5, C.goldHi);
  }
  function getBall() { return sprite('ball', BALL_SIZE, BALL_SIZE, drawBall); }

  /* ── SAVE! 초승달 아이콘 (18×18) — 활성 민트/화이트 · 소등 어두운 회색 ── */
  var CRESCENT_SIZE = 18, CRESCENT_C = 9;
  function drawCrescent(g, on) {
    var body = on ? C.mint : '#33414D';
    var core = on ? C.white : '#4A5B68';
    disc(g, CRESCENT_C, CRESCENT_C, 8.4, C.out);
    disc(g, CRESCENT_C, CRESCENT_C, 7.4, body);
    if (on) disc(g, CRESCENT_C - 1.4, CRESCENT_C - 1.6, 4.6, C.mintHi);
    disc(g, CRESCENT_C + 3.6, CRESCENT_C - 1.6, 6.6, '#0A121D');   // 파인 부분 → 초승달
    // 작은 별가루
    if (on) { px(g, CRESCENT_C + 4, CRESCENT_C + 2, core); px(g, CRESCENT_C + 5, CRESCENT_C + 2, C.mintHi); }
  }
  function getCrescent(on) { return sprite('crescent_' + (on ? 'on' : 'off'), CRESCENT_SIZE, CRESCENT_SIZE, function (g) { drawCrescent(g, on); }); }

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
      var txt = '×' + count;
      g.font = '900 22px "JetBrains Mono", ui-monospace, Menlo, monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = C.goldDk; g.fillText(txt, c + 1.4, c + 1.4);
      g.fillStyle = C.white; g.fillText(txt, c, c);
      for (i = 0; i < 4; i++) { var a = Math.PI / 4 + i * Math.PI / 2; plus(g, c + Math.cos(a) * 24, c + Math.sin(a) * 24, 1, i % 2 ? C.mint : C.gold); }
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

  /* 부팅 시 1회 전체 예열 — 첫 타격 프레임에 굽느라 튀는 것 방지 */
  function warm() {
    var i, lv;
    for (lv = 1; lv <= 3; lv++) {
      getBumper(lv, false); getBumper(lv, true);
      getTarget(lv, false); getTarget(lv, true);
      getSling('SL', lv); getSling('SR', lv);
    }
    getFlipper(); getBall(); getCrescent(true); getCrescent(false);
    for (i = 0; i < VFX_TYPES.length; i++) {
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
    BUMPER_SIZE: BUMPER_SIZE, BUMPER_C: BUMPER_C, BUMPER_R: BUMPER_R,
    TARGET_W: TARGET_W, TARGET_H: TARGET_H, TARGET_AX: TARGET_AX, TARGET_AY: TARGET_AY,
    SLING_DEF: SLING_DEF, SLING_PAD: SLING_PAD,
    FLIP_W: FLIP_W, FLIP_H: FLIP_H, FLIP_PIVOT_X: FLIP_PIVOT_X, FLIP_PIVOT_Y: FLIP_PIVOT_Y, FLIP_LEN: FLIP_LEN, FLIP_R: FLIP_R,
    BALL_SIZE: BALL_SIZE, BALL_C: BALL_C,
    CRESCENT_SIZE: CRESCENT_SIZE, CRESCENT_C: CRESCENT_C,
    VFX_TYPES: VFX_TYPES, VFX_FRAMES: VFX_FRAMES, VFX_SIZE: VFX_SIZE,
    getBumper: getBumper, getTarget: getTarget, getSling: getSling, getFlipper: getFlipper,
    getBall: getBall, getCrescent: getCrescent, getVfx: getVfx,
    warm: warm,
    bakeCount: function () { return bakeCount; },
    cacheSize: function () { return Object.keys(cache).length; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
