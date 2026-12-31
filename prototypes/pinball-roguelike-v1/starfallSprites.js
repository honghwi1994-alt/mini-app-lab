/* ============================================================================
 * starfallSprites.js — STARFALL GARDEN 오프스크린 사전 캐시 스프라이트 (16비트 픽셀)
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
   * Part 2 — 시설 9종 + 플리퍼 · 공 · 초승달 (v1.7.0 전면 리워크 · ref1/ref3 스타일)
   *   물리 좌표·충돌 반경은 그대로(render.js 가 물리 좌표 사용) — 그림만 더 통통하고 입체적으로.
   * ══════════════════════════════════════════════════════════════════ */

  /* ── 별꽃 범퍼 (STAR BLOOM) 60×60 · 중심 (30,30) · 충돌 반경 r=22 고정 ──
   *   ref1/ref3: 두툼한 황동 링 + 리벳 + 안쪽 별꽃(사용자 호평 그대로 유지·확대) */
  var BUMPER_SIZE = 60, BUMPER_C = 30, BUMPER_R = 22;
  var BUMPER_RING_OUT = 24.6, BUMPER_RING_IN = 19.6;

  function drawBumper(g, lv, lit) {
    var cx = BUMPER_C, cy = BUMPER_C, i;
    var ringBase = lit ? C.goldHi : '#B48F52';
    var ringHi = lit ? C.white : '#FFE9B8';
    var ringDk = lit ? C.gold : '#6E5228';

    // 1) 바깥 1px 흑요석 외곽
    disc(g, cx, cy, BUMPER_RING_OUT + 1.1, C.out);
    // 2) 황동 링 몸통
    disc(g, cx, cy, BUMPER_RING_OUT, ringBase);
    // 좌상단 하이라이트 / 우하단 그림자 밴드 (입체 베벨)
    for (var y = 0; y < BUMPER_SIZE; y++) {
      for (var x = 0; x < BUMPER_SIZE; x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > BUMPER_RING_IN && d <= BUMPER_RING_OUT) {
          var t = dx + dy;
          if (t < -13) px(g, x, y, ringHi);
          else if (t > 15) px(g, x, y, ringDk);
        }
      }
    }
    // 3) 안쪽 홈 + 꽃밭 배경
    annulus(g, cx, cy, BUMPER_RING_IN - 1.2, BUMPER_RING_IN, C.out);
    disc(g, cx, cy, BUMPER_RING_IN - 0.9, lv >= 3 ? '#103540' : (lv === 2 ? '#0E2E38' : '#0B2530'));
    annulus(g, cx, cy, BUMPER_RING_IN - 3.2, BUMPER_RING_IN - 2.0, lit ? C.mintHi : C.mintDk);

    // 4) 하단 게이지 아크 — 링 위 세그먼트 5칸 (레벨에 따라 점등)
    var segN = 5, litN = lv === 3 ? 5 : (lv === 2 ? 3 : 2);
    var a0 = Math.PI * 0.20, a1 = Math.PI * 0.80;
    for (i = 0; i < segN; i++) {
      var sa = a0 + (a1 - a0) * (i / segN) + 0.045;
      var ea = a0 + (a1 - a0) * ((i + 1) / segN) - 0.045;
      var on = i < litN;
      annulusArc(g, cx, cy, BUMPER_RING_IN + 0.8, BUMPER_RING_OUT + 0.2, sa, ea, C.out);
      annulusArc(g, cx, cy, BUMPER_RING_IN + 1.1, BUMPER_RING_OUT - 0.4, sa, ea, on ? (lv >= 3 ? C.gold : C.mint) : '#2A3A44');
      if (on) annulusArc(g, cx, cy, BUMPER_RING_OUT - 1.0, BUMPER_RING_OUT - 0.4, sa, ea, lv >= 3 ? C.goldHi : C.mintHi);
    }

    // 5) 링 위 리벳 4곳 (상·좌·우·하단 위)
    var rivets = [[cx, cy - 22.4], [cx - 22.4, cy], [cx + 22.4, cy], [cx, cy + 22.4]];
    for (i = 0; i < rivets.length; i++) {
      disc(g, rivets[i][0], rivets[i][1], 1.9, C.out);
      disc(g, rivets[i][0], rivets[i][1], 1.3, lit ? C.white : C.brassHi);
      px(g, Math.round(rivets[i][0]) - 1, Math.round(rivets[i][1]) - 1, C.white);
    }

    // ── 6) 내부 별꽃 (사용자 호평 디자인 유지 — 링 크기에 맞춰 확대) ──
    if (lv <= 1) {
      // Lv.1 닫힌 청록/민트 별꽃 봉오리
      star(g, cx, cy, 8, 16.6, 5.8, 0.0, C.out);
      star(g, cx, cy, 8, 15.0, 4.8, 0.0, '#1E6B72');
      star(g, cx, cy, 8, 10.8, 3.7, 0.4, C.tealMd);
      star(g, cx, cy, 8, 7.0, 2.5, 0.0, C.tealLt);
      disc(g, cx, cy, 3.7, lit ? C.white : '#B9FFF0');
      disc(g, cx, cy, 1.9, C.white);
    } else if (lv === 2) {
      // Lv.2 반개화 + 밝은 5각 별 코어
      star(g, cx, cy, 8, 17.0, 5.6, Math.PI / 8, C.out);
      star(g, cx, cy, 8, 15.4, 4.8, Math.PI / 8, '#247A80');
      star(g, cx, cy, 8, 12.8, 4.1, Math.PI / 8, C.tealLt);
      star(g, cx, cy, 8, 9.6, 3.1, 0.0, '#8CF0CE');
      star(g, cx, cy, 5, 7.8, 3.3, -Math.PI / 2, C.gold);
      star(g, cx, cy, 5, 6.4, 2.7, -Math.PI / 2, lit ? C.white : C.cream);
      disc(g, cx, cy, 2.0, C.white);
    } else {
      // Lv.3 이중 겹꽃 만개 + 금빛 끝단 + 코어 별
      star(g, cx, cy, 8, 17.4, 5.4, Math.PI / 8, C.out);
      star(g, cx, cy, 8, 15.8, 4.6, Math.PI / 8, C.gold);
      star(g, cx, cy, 8, 13.0, 3.9, Math.PI / 8, C.tealMd);
      star(g, cx, cy, 8, 11.6, 3.3, 0.0, '#8CF0CE');
      star(g, cx, cy, 8, 9.2, 2.7, Math.PI / 8, C.mintHi);
      star(g, cx, cy, 5, 8.6, 3.7, -Math.PI / 2, C.goldHi);
      star(g, cx, cy, 5, 6.2, 2.5, -Math.PI / 2, lit ? C.white : C.gold);
      disc(g, cx, cy, 2.3, C.white);
      // 비충돌 바깥 반짝임 4곳 (r 26~28 — 공 반지름과 무관한 장식)
      plus(g, cx - 26, cy - 24, 1, C.gold, C.goldHi);
      plus(g, cx + 26, cy - 23, 1, C.gold, C.goldHi);
      plus(g, cx - 24, cy + 25, 1, C.brass, C.brassHi);
      plus(g, cx + 25, cy + 24, 1, C.gold, C.goldHi);
    }
    if (lit) {
      annulus(g, cx, cy, BUMPER_RING_IN - 0.6, BUMPER_RING_OUT + 0.6, C.white);
      star(g, cx, cy, 8, 13.8, 4.4, 0.0, C.white);
      disc(g, cx, cy, 3.1, C.white);
    }
  }

  function getBumper(lv, lit) {
    lv = lv >= 3 ? 3 : (lv === 2 ? 2 : 1);
    return sprite('bumper_' + lv + (lit ? '_lit' : ''), BUMPER_SIZE, BUMPER_SIZE, function (g) { drawBumper(g, lv, !!lit); });
  }

  /* ── 달빛 열매 타깃 (MOON FRUIT) 46×58 · 열매 중심 (23,24) · 충돌 반경 r=12 고정 ──
   *   Option B (ref1): 황동 받침대 + 둥글고 풍성한 픽셀 도트 실루엣
   *     Lv.1 닫힌 금빛 씨앗/봉오리 → Lv.2 민트·그린 잎 확장 + 꽃잎 개방 → Lv.3 빛나는 별빛 열매 + 십자 반짝임 */
  var TARGET_W = 46, TARGET_H = 58, TARGET_AX = 23, TARGET_AY = 24;

  /* 위로 살짝 뾰족한 둥근 열매 실루엣 (픽셀 중심 판정 폴리곤) */
  function budPts(cx, cy, r, tipH) {
    var pts = [[cx, cy - tipH]];
    var i, N = 26;
    for (i = 0; i <= N; i++) {
      var a = -Math.PI * 0.5 + 0.62 + (Math.PI * 2 - 1.24) * (i / N);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  }
  function bud(g, cx, cy, r, tipH, col) { poly(g, budPts(cx, cy, r, tipH), col); }

  /* 작은 잎 (베지어 없이 삼각+사각 혼합 픽셀 잎) — dir: -1 왼쪽 / +1 오른쪽 */
  function leafPx(g, bx, by, dir, len, th, col, colHi, colOut) {
    var i;
    for (i = 0; i <= len; i++) {
      var k = i / len;
      var x = bx + dir * i;
      var y = by - Math.round(Math.sin(k * Math.PI) * th);
      var hh = Math.max(1, Math.round((1 - k * 0.75) * th));
      if (colOut) rect(g, x, y - hh - 1, 1, hh * 2 + 2, colOut);
    }
    for (i = 0; i <= len; i++) {
      var k2 = i / len;
      var x2 = bx + dir * i;
      var y2 = by - Math.round(Math.sin(k2 * Math.PI) * th);
      var hh2 = Math.max(1, Math.round((1 - k2 * 0.75) * th));
      rect(g, x2, y2 - hh2, 1, hh2 * 2, col);
      if (colHi && i % 2 === 0) rect(g, x2, y2 - hh2, 1, 1, colHi);
    }
  }

  function drawTarget(g, lv, lit) {
    var cx = TARGET_AX, cy = TARGET_AY, i;

    // ── 1) 황동 받침대 (saucer + 발) ──
    rect(g, cx - 14, cy + 12, 28, 1, C.out);
    rect(g, cx - 13, cy + 13, 26, 1, C.brassHi);
    rect(g, cx - 13, cy + 14, 26, 2, C.brass);
    rect(g, cx - 12, cy + 16, 24, 1, C.brassDk);
    rect(g, cx - 11, cy + 17, 22, 1, C.out);
    rect(g, cx - 9, cy + 17, 18, 2, C.bronze);
    rect(g, cx - 7, cy + 17, 7, 1, C.brassHi);
    rect(g, cx - 8, cy + 19, 16, 1, C.out);
    rect(g, cx - 5, cy + 19, 10, 1, C.brassDk);
    // 받침대 리벳 2
    rect(g, cx - 11, cy + 14, 2, 2, C.out); rect(g, cx - 11, cy + 14, 1, 1, C.brassHi);
    rect(g, cx + 9, cy + 14, 2, 2, C.out); rect(g, cx + 10, cy + 14, 1, 1, C.brassHi);

    if (lv <= 1) {
      // ── Lv.1 닫힌 금빛 씨앗/봉오리 ──
      bud(g, cx, cy + 1.5, 13.4, 18.6, C.out);
      bud(g, cx, cy + 1.5, 12.4, 17.2, '#8C6B2E');
      bud(g, cx, cy + 1.5, 11.0, 15.0, '#C89B45');
      bud(g, cx, cy + 1.5, 8.2, 11.4, '#E6BE62');
      bud(g, cx, cy + 1.0, 4.8, 7.6, '#F6D98C');
      // 껍질 문양
      line(g, cx, cy - 11, cx, cy + 9, '#8C6B2E', 1);
      line(g, cx - 5, cy + 1, cx - 2, cy - 6, '#F3D58A', 1);
      line(g, cx + 5, cy + 2, cx + 2, cy - 5, '#8C6B2E', 1);
      px(g, cx - 3, cy - 3, C.white);
      // 바닥 잔잎 (작게)
      leafPx(g, cx - 3, cy + 10, -1, 6, 2, '#2E8F63', '#8CF0CE', C.out);
      leafPx(g, cx + 3, cy + 10, 1, 6, 2, '#2E8F63', '#8CF0CE', C.out);
    } else if (lv === 2) {
      // ── Lv.2 민트/그린 잎 확장 + 꽃잎 개방 ──
      // 잎 4장 (뒤쪽 → 앞쪽)
      leafPx(g, cx - 4, cy + 9, -1, 13, 4, '#1F7A55', '#8CF0CE', C.out);
      leafPx(g, cx + 4, cy + 9, 1, 13, 4, '#1F7A55', '#8CF0CE', C.out);
      leafPx(g, cx - 3, cy + 12, -1, 10, 3, '#2E9A63', '#A8FFF0', C.out);
      leafPx(g, cx + 3, cy + 12, 1, 10, 3, '#2E9A63', '#A8FFF0', C.out);
      // 열린 꽃잎 (금빛 + 크림)
      bud(g, cx, cy + 0.5, 11.6, 15.4, C.out);
      bud(g, cx, cy + 0.5, 10.6, 13.8, '#B58432');
      bud(g, cx, cy + 1.5, 8.8, 11.0, C.gold);
      bud(g, cx, cy + 2.0, 6.4, 8.0, C.goldHi);
      bud(g, cx, cy + 2.0, 3.6, 4.6, C.cream);
      // 꽃잎 갈라짐 문양
      line(g, cx - 6, cy - 4, cx - 1, cy + 6, '#B58432', 1);
      line(g, cx + 6, cy - 4, cx + 1, cy + 6, '#B58432', 1);
      disc(g, cx, cy + 2, 2.2, C.goldHi);
      px(g, cx, cy + 1, C.white);
    } else {
      // ── Lv.3 빛나는 별빛 열매 + 작은 십자 반짝임 ──
      leafPx(g, cx - 4, cy + 8, -1, 14, 4, '#1E8A6B', '#8CF0CE', C.out);
      leafPx(g, cx + 4, cy + 8, 1, 14, 4, '#1E8A6B', '#8CF0CE', C.out);
      leafPx(g, cx - 3, cy + 12, -1, 11, 3, C.teal, '#A8FFF0', C.out);
      leafPx(g, cx + 3, cy + 12, 1, 11, 3, C.teal, '#A8FFF0', C.out);
      bud(g, cx, cy + 0.5, 12.6, 16.4, C.out);
      bud(g, cx, cy + 0.5, 11.6, 14.8, C.goldDk);
      bud(g, cx, cy + 0.5, 10.6, 13.0, C.gold);
      bud(g, cx, cy + 1.0, 8.2, 9.8, C.goldHi);
      bud(g, cx, cy + 1.5, 5.2, 6.4, C.white);
      disc(g, cx, cy + 1.5, 2.6, C.white);
      // 별빛 반짝임 (열매 위 + 좌우)
      plus(g, cx - 14, cy - 8, 1, C.goldHi, C.white);
      plus(g, cx + 14, cy - 4, 1, C.goldHi, C.white);
      plus(g, cx, cy - 20, 1, C.cream, C.white);
      plus(g, cx - 17, cy + 4, 1, C.mintHi, C.white);
      plus(g, cx + 17, cy + 8, 1, C.mintHi, C.white);
    }
    if (lit) {
      bud(g, cx, cy + 0.5, 12.0, 16.0, C.white);
      bud(g, cx, cy + 1.0, 8.2, 11.0, C.goldHi);
      disc(g, cx, cy + 1.5, 3.2, C.white);
      plus(g, cx, cy - 21, 1, C.white, C.white);
      plus(g, cx - 16, cy - 10, 1, C.white, C.white);
      plus(g, cx + 16, cy - 6, 1, C.white, C.white);
    }
  }

  function getTarget(lv, lit) {
    lv = lv >= 3 ? 3 : (lv === 2 ? 2 : 1);
    return sprite('target_' + lv + (lit ? '_lit' : ''), TARGET_W, TARGET_H, function (g) { drawTarget(g, lv, !!lit); });
  }

  /* ── 탄성 덩굴 슬링샷 (SPRING VINE) — 충돌 선분 (26,404)-(72,452) / (332,404)-(286,452) 고정 ──
   *   v1.7.0: ref3 그대로의 삼각 황동 리벳 프레임(리벳 3개 + 두툼한 베벨 + 어두운 청록 내부 + 레벨별 덩굴) */
  var SLING_DEF = {
    SL: { ax: 26, ay: 404, bx: 72, by: 452 },
    SR: { ax: 332, ay: 404, bx: 286, by: 452 }
  };
  var SLING_PAD = 12;

  function pxLine(g, x0, y0, x1, y1, col) {
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    var err = dx - dy, guard = 0;
    while (guard++ < 512) {
      px(g, Math.round(x0), Math.round(y0), col);
      if (Math.round(x0) === Math.round(x1) && Math.round(y0) === Math.round(y1)) break;
      var e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }

  function drawSling(g, side, lv, ox, oy, w, h) {
    var d = SLING_DEF[side];
    // 월드 → 스프라이트 로컬 좌표
    var Tx = d.ax - ox, Ty = d.ay - oy;        // 위 꼭짓점 (충돌 선분 시작)
    var Bx = d.bx - ox, By = d.by - oy;        // 아래-안쪽 꼭짓점 (충돌 선분 끝)
    var Cx = d.ax - ox, Cy = d.by - oy;        // 직각 꼭짓점 (ax, by)
    var dx = Bx - Tx, dy = By - Ty;
    var L = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / L, uy = dy / L;
    // 내부(삼각형 안쪽) 방향 법선
    var Mx = (Tx + Bx) / 2, My = (Ty + By) / 2;
    var ix = Cx - Mx, iy = Cy - My;
    var il = Math.sqrt(ix * ix + iy * iy) || 1;
    ix /= il; iy /= il;
    var ex = -ix, ey = -iy;                    // 바깥(필드 타격면) 방향
    var sxDir = Bx > Tx ? 1 : -1;              // 왼쪽 슬링 +1 / 오른쪽 슬링 -1
    var i;

    // 1) 어두운 외곽 + 황동 베벨 프레임 (세 변을 두꺼운 선으로)
    line(g, Tx, Ty, Bx, By, C.out, 9);
    line(g, Tx, Ty, Cx, Cy, C.out, 8);
    line(g, Cx, Cy, Bx, By, C.out, 8);
    line(g, Tx, Ty, Bx, By, '#C9A96E', 7);
    line(g, Tx, Ty, Cx, Cy, '#B08A4E', 6);
    line(g, Cx, Cy, Bx, By, '#8C6B36', 6);
    // 좌/우 세로변 밝은 면 (베벨 하이라이트)
    line(g, Tx + sxDir, Ty + 1, Cx - sxDir * 0, Cy - 1, '#EFD8A2', 2);
    // 아래변 윗면 하이라이트
    line(g, Cx + sxDir * 1, Cy - 1, Bx - sxDir, By - 1, '#E6CA90', 2);
    // 빗변(타격면) 하이라이트: 바깥쪽 면 밝게
    line(g, Tx + ex * 1.4, Ty + ey * 1.4, Bx + ex * 1.4, By + ey * 1.4, lv >= 3 ? C.mintHi : '#FFE9B8', 2);
    // 빗변 안쪽 그림자 홈
    line(g, Tx + ix * 3.4, Ty + iy * 3.4, Bx + ix * 3.4, By + iy * 3.4, '#6E5228', 2);

    // 2) 어두운 청록 내부 패널 (베벨 안쪽 삼각형)
    var k = 5.0;
    var ax2 = Tx + ix * k, ay2 = Ty + iy * k;      // shifted T
    var bx2 = Bx + ix * k, by2 = By + iy * k;      // shifted B
    // 빗변 평행선 (ax2,ay2)-(bx2,by2) 과 x = Tx + sx*k 의 교점
    var vx = Tx + sxDir * k;
    var t1 = (dx !== 0) ? (vx - ax2) / (bx2 - ax2) : 0;
    var P1y = ay2 + (by2 - ay2) * t1;
    // y = Cy - k 와의 교점
    var hy = Cy - k;
    var t2 = (by2 !== ay2) ? (hy - ay2) / (by2 - ay2) : 0;
    var P2x = ax2 + (bx2 - ax2) * t2;
    poly(g, [[vx, P1y], [P2x, hy], [vx, hy]], lv >= 3 ? '#0E3A3C' : '#0C2C30');
    // 패널 삼각형 안쪽 판정 (덩굴·잎·꽃이 프레임 밖으로 삐져나가지 않게)
    var PA = [vx, P1y], PB = [P2x, hy], PC = [vx, hy];
    function inPanel(x, y) {
      function sgn(ax, ay, bx, by, cx, cy) { return (ax - cx) * (by - cy) - (bx - cx) * (ay - cy); }
      var d1 = sgn(x, y, PA[0], PA[1], PB[0], PB[1]);
      var d2 = sgn(x, y, PB[0], PB[1], PC[0], PC[1]);
      var d3 = sgn(x, y, PC[0], PC[1], PA[0], PA[1]);
      var neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
      var pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
      return !(neg && pos);
    }
    // 패널 안쪽 베벨 (빗변 쪽 밝은 선 + 아래/세로 어두운 선)
    pxLine(g, vx, P1y, P2x, hy, lv >= 3 ? '#3FA79A' : '#2C6668');
    pxLine(g, vx + sxDir, P1y + 1, vx + sxDir, hy, '#081F22');
    pxLine(g, vx, hy + 1, P2x, hy + 1, '#081F22');

    // 3) 리벳 3개 (모서리)
    function rivet(rx, ry, big) {
      disc(g, rx, ry, big ? 2.6 : 2.3, C.out);
      disc(g, rx, ry, big ? 1.9 : 1.6, lv >= 3 ? C.gold : C.brass);
      px(g, Math.round(rx) - 1, Math.round(ry) - 1, C.brassHi);
      px(g, Math.round(rx), Math.round(ry) - 1, C.white);
    }
    rivet(Tx, Ty, true); rivet(Cx, Cy, true); rivet(Bx, By, true);

    // 4) 내부 덩굴 (레벨별 성장): Lv.1 얇은 줄기 → Lv.2 풍성한 잎 → Lv.3 꽃·봉오리
    var PcX = (vx + P2x + vx) / 3, PcY = (P1y + hy + hy) / 3;
    var ddx = PcX - Cx, ddy = PcY - Cy;
    var dl = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
    var dux = ddx / dl, duy = ddy / dl;
    var pxp = -duy, pyp = dux;             // 줄기 수직 방향
    var stemLen = dl * (lv >= 3 ? 1.02 : 0.92);
    var stemT = lv === 1 ? 5 : (lv === 2 ? 7 : 9);
    var swayA = lv === 1 ? 1.4 : (lv === 2 ? 2.2 : 2.6);
    var stemCol = lv === 1 ? '#5C9B74' : (lv === 2 ? '#2E9A63' : '#3FE0C5');
    var stemHi = lv === 1 ? '#9AD9A0' : (lv === 2 ? '#8CF0CE' : '#A8FFF0');
    for (i = 2; i <= stemLen; i += 1) {
      var kk = i / stemLen;
      var sw = Math.sin(kk * Math.PI * (lv >= 3 ? 2.2 : 1.5)) * swayA * (1 - kk * 0.35);
      var x = Math.round(Cx + dux * i + pxp * sw);
      var y = Math.round(Cy + duy * i + pyp * sw);
      if (!inPanel(x, y)) continue;
      px(g, x, y - 1, C.out); px(g, x, y + 1, C.out); px(g, x - 1, y, C.out); px(g, x + 1, y, C.out);
    }
    for (i = 2; i <= stemLen; i += 1) {
      var kk2 = i / stemLen;
      var sw2 = Math.sin(kk2 * Math.PI * (lv >= 3 ? 2.2 : 1.5)) * swayA * (1 - kk2 * 0.35);
      var x2 = Math.round(Cx + dux * i + pxp * sw2);
      var y2 = Math.round(Cy + duy * i + pyp * sw2);
      if (!inPanel(x2, y2)) continue;
      if (lv === 1) { px(g, x2, y2, stemCol); if (i % 3 === 0) px(g, x2, y2 - 1, stemHi); }
      else { rect(g, x2 - 1, y2 - 1, 2, 2, stemCol); px(g, x2 - 1, y2 - 1, stemHi); }
    }
    // 잎 (레벨에 따라 2 → 4 → 6장)
    var leafN = lv === 1 ? 2 : (lv === 2 ? 4 : 6);
    for (i = 0; i < leafN; i++) {
      var lk = 0.28 + 0.62 * (i / Math.max(1, leafN - 1));
      var li = lk * stemLen;
      var lsw = Math.sin(lk * Math.PI * (lv >= 3 ? 2.2 : 1.5)) * swayA * (1 - lk * 0.35);
      var lx = Math.round(Cx + dux * li + pxp * lsw);
      var ly = Math.round(Cy + duy * li + pyp * lsw);
      var lsgn = (i % 2 === 0) ? 1 : -1;
      var ll = lv === 1 ? 3 : (lv === 2 ? 4 : 5);
      if (!inPanel(lx, ly)) continue;
      for (var j = 1; j <= ll; j++) {
        var lxx = Math.round(lx + pxp * lsgn * j + dux * j * 0.5);
        var lyy = Math.round(ly + pyp * lsgn * j + duy * j * 0.5);
        if (!inPanel(lxx, lyy)) break;
        px(g, lxx, lyy - 1, C.out); px(g, lxx, lyy + 1, C.out);
        px(g, lxx - 1, lyy, C.out); px(g, lxx + 1, lyy, C.out);
      }
      for (var j2 = 1; j2 <= ll; j2++) {
        var lx2 = Math.round(lx + pxp * lsgn * j2 + dux * j2 * 0.5);
        var ly2 = Math.round(ly + pyp * lsgn * j2 + duy * j2 * 0.5);
        if (!inPanel(lx2, ly2)) break;
        px(g, lx2, ly2, lv === 1 ? '#5B7A4A' : (lv === 2 ? C.teal : C.mint));
        if (j2 === 1) px(g, lx2, ly2 - 1, lv === 1 ? '#868260' : C.mintHi);
      }
    }
    // Lv.3 꽃·봉오리 2개 + 타격면 민트/골드 하이라이트 강조
    if (lv >= 3) {
      var spots = [0.32, 0.72];
      for (var si = 0; si < spots.length; si++) {
        var fk = spots[si] * stemLen;
        var fsw = Math.sin(spots[si] * Math.PI * 2.2) * swayA * (1 - spots[si] * 0.35);
        var fx = Math.round(Cx + dux * fk + pxp * fsw);
        var fy = Math.round(Cy + duy * fk + pyp * fsw);
        disc(g, fx, fy, 2.8, C.out);
        disc(g, fx, fy, 2.0, C.gold);
        disc(g, fx, fy, 1.0, C.goldHi);
        px(g, fx - 1, fy - 2, C.white);
      }
      // 빗변 타격면 점선 민트/골드 강조 (바깥 면)
      for (var t = 4; t < L - 2; t += 2) {
        var hx = Tx + ux * t + ex * 2.6, hy2 = Ty + uy * t + ey * 2.6;
        px(g, Math.round(hx), Math.round(hy2), (t % 4 === 0) ? C.mintHi : C.goldHi);
      }
    } else if (lv === 2) {
      for (var t2 = 5; t2 < L - 2; t2 += 4) {
        var hx2 = Tx + ux * t2 + ex * 2.4, hy3 = Ty + uy * t2 + ey * 2.4;
        px(g, Math.round(hx2), Math.round(hy3), C.brassHi);
      }
    }

    // 5) 레벨 핍 (아래변 바깥쪽 · 1~3칸)
    var pipCol = lv >= 3 ? '#fde047' : (lv === 2 ? '#86efac' : '#fdba74');
    var pmx = Math.round((Tx + Bx) / 2);
    var pmy = Math.round(Cy) + 5;
    for (i = 0; i < lv; i++) {
      var ppx = pmx - (lv - 1) * 2.5 + i * 5;
      rect(g, ppx - 2, pmy - 2, 4, 4, 'rgba(4,6,13,0.85)');
      rect(g, ppx - 1, pmy - 1, 3, 3, pipCol);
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

  /* ── 별의 꽃잎 플리퍼 (STAR PETALS) — 길이 70 · 반지름 8 · 피벗 기준 96×24 ──
   *   v1.7.0 ref3: 입체 황동/골드 몸통 + 둥근 피벗 리벳 + 중앙 꽃잎 음각 + 1px 어두운 외곽선 */
  var FLIP_W = 96, FLIP_H = 24, FLIP_PIVOT_X = 12, FLIP_PIVOT_Y = 12, FLIP_LEN = 70, FLIP_R = 8;
  var FLIP_VIS_R = 9.6;

  function drawFlipper(g) {
    var x, y;
    for (y = 0; y < FLIP_H; y++) {
      for (x = 0; x < FLIP_W; x++) {
        var px0 = x + 0.5, py0 = y + 0.5;
        var tt = Math.max(0, Math.min(FLIP_LEN, px0 - FLIP_PIVOT_X));
        var ddx = px0 - (FLIP_PIVOT_X + tt), ddy = py0 - FLIP_PIVOT_Y;
        var d = Math.sqrt(ddx * ddx + ddy * ddy);
        if (d <= FLIP_VIS_R + 1.1) px(g, x, y, C.out);
        if (d <= FLIP_VIS_R) {
          var shade = Math.max(-1, Math.min(1, ddy / FLIP_VIS_R));
          var col = shade < -0.55 ? '#FFF0C0' : (shade < -0.1 ? C.goldHi : (shade < 0.28 ? C.gold : (shade < 0.62 ? '#C88D2E' : C.goldDk)));
          px(g, x, y, col);
        }
      }
    }
    // 꽃잎 음각 (중앙 잎줄기 + 잎맥 + 골드 테두리)
    var P = FLIP_PIVOT_X, Q = FLIP_PIVOT_Y;
    line(g, P + 15, Q, P + 62, Q, '#B07C22', 1);
    line(g, P + 18, Q - 4, P + 40, Q - 1, '#8C6218', 1);
    line(g, P + 18, Q + 4, P + 40, Q + 1, '#8C6218', 1);
    line(g, P + 42, Q - 4, P + 62, Q - 1, '#8C6218', 1);
    line(g, P + 42, Q + 4, P + 62, Q + 1, '#8C6218', 1);
    line(g, P + 22, Q - 2, P + 36, Q - 1, '#FFE89E', 1);
    line(g, P + 46, Q + 2, P + 58, Q + 1, '#FFE89E', 1);
    // 피벗 원 + 리벳 (둥근 황동 보스)
    disc(g, P, Q, 6.4, C.out);
    disc(g, P, Q, 5.4, '#B48F52');
    disc(g, P, Q, 4.4, C.brassHi);
    disc(g, P, Q, 2.2, C.white);
    px(g, P - 3, Q - 3, C.white);
    // 끝단 캡
    disc(g, P + FLIP_LEN, Q, 4.2, C.out);
    disc(g, P + FLIP_LEN, Q, 3.2, C.cream);
    disc(g, P + FLIP_LEN, Q, 1.5, C.white);
    // 상단 1px 하이라이트 스트립
    for (x = P + 6; x < P + FLIP_LEN - 2; x++) px(g, x, Q - 6, '#FFF6D8');
  }
  function getFlipper() { return sprite('flipper', FLIP_W, FLIP_H, drawFlipper); }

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

  /* ── SAVE! 초승달 아이콘 (26×26) — 활성 민트/화이트 · 소등 어두운 회색/황동 ── */
  var CRESCENT_SIZE = 26, CRESCENT_C = 13;
  function drawCrescent(g, on) {
    var body = on ? C.mint : '#33414D';
    var core = on ? C.white : '#4A5B68';
    disc(g, CRESCENT_C, CRESCENT_C, 12.2, C.out);
    disc(g, CRESCENT_C, CRESCENT_C, 11.0, body);
    if (on) {
      disc(g, CRESCENT_C - 1.6, CRESCENT_C - 2.0, 7.4, '#8CF0CE');
      disc(g, CRESCENT_C - 2.6, CRESCENT_C - 3.2, 4.2, C.mintHi);
    }
    disc(g, CRESCENT_C + 5.0, CRESCENT_C - 2.4, 9.4, on ? '#0A121D' : '#0B131C');   // 파인 부분 → 초승달
    if (on) {
      px(g, CRESCENT_C + 6, CRESCENT_C + 3, core);
      px(g, CRESCENT_C + 7, CRESCENT_C + 4, C.mintHi);
      plus(g, CRESCENT_C + 8, CRESCENT_C - 1, 1, C.mintHi, C.white);
    } else {
      px(g, CRESCENT_C - 6, CRESCENT_C + 2, '#4A5B68');
    }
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
