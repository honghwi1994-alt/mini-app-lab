/* ============================================================================
 * minicards.js — v1.6.0 STARFALL GARDEN 보상/일시정지 카드용 미니 캔버스 애니메이션
 * ----------------------------------------------------------------------------
 *  · 이펙트 17종: 92×72px Canvas 2D, 2.1초 루프 (LOOP_MS = 2100 · 외부 이미지/영상 없음)
 *  · 공용 점등 도식 도우미 폐지 —
 *    17개 ID 각각 고유한 실제 핀볼 장면(공 이동 + 범퍼/타깃/슬링샷 충돌 + 실제 회전 플리퍼).
 *  · 각 장면은 효과별 스토리보드에 따라 '조건 행동 → 발동 결과'를 한 루프 안에 직접 연출한다.
 *  · S16 마지막 꽃잎만 showTrigger:false (자동 충전 → Drain 구제 SAVE! → 꺼짐 유지 · 트리거 없음)
 *  · dpr 상한 1.5 · 화면(보상/일시정지)이 닫히면 stopAll() 로 rAF 루프 즉시 정지
 * ========================================================================== */
(function (root) {
  'use strict';

  var MAX_DPR = 1.5;
  var LOOP_MS = 2100;
  var W = 92, H = 72;

  /* ── 작은 그리기 도우미 ─────────────────────────────────────────── */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function clear(ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#050b16';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56,189,248,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }
  function glow(ctx, x, y, r, color, alpha) {
    if (alpha <= 0) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  /* 은백색 별빛 구슬 — 모든 장면에서 같은 실루엣 */
  function ball(ctx, x, y, r, col) {
    ctx.beginPath(); ctx.arc(x, y, r + 2.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56,189,248,0.18)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col || '#f8fafc'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(186,230,253,0.95)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  function bumper(ctx, x, y, r, flash, col, id) {
    col = col || '#f472b6';
    glow(ctx, x, y, r + 10, col, 0.16 + 0.55 * flash);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.3 ? 'rgba(254,240,138,0.92)' : '#3b1240'; ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = flash > 0.3 ? '#fef9c3' : col; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - 3), 0, Math.PI * 2);
    ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    if (id) {
      ctx.fillStyle = flash > 0.3 ? '#3b1240' : '#fbcfe8';
      ctx.font = '900 6px "JetBrains Mono", ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(id, x, y + 0.4);
    }
  }
  /* 숫자 판넬 타깃 (rect) — opt: { boss, cyan, gold, dim } */
  function target(ctx, x, y, w, h, num, flash, opt) {
    opt = opt || {};
    var isBoss = !!opt.boss;
    if (opt.dim) ctx.globalAlpha = 0.32;
    var stroke = isBoss ? '#f87171' : (opt.cyan ? '#67e8f9' : (opt.gold ? '#fbbf24' : '#c084fc'));
    var fill = isBoss ? '#450a0a' : (opt.cyan ? '#0b3a4a' : (opt.gold ? '#3b2a08' : '#2a1145'));
    if (flash > 0.3) { fill = isBoss ? '#fca5a5' : '#fef08a'; stroke = '#fef9c3'; }
    glow(ctx, x, y, 12, isBoss ? 'rgba(248,113,113,0.6)' : (opt.gold ? 'rgba(251,191,36,0.6)' : (opt.cyan ? 'rgba(103,232,249,0.6)' : 'rgba(192,132,252,0.6)')), 0.14 + 0.5 * flash);
    rr(ctx, x - w / 2, y - h / 2, w, h, 3);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = stroke; ctx.stroke();
    if (num != null) {
      ctx.fillStyle = flash > 0.3 ? '#2a1145' : (isBoss ? '#fecaca' : (opt.gold ? '#fef3c7' : (opt.cyan ? '#cffafe' : '#f5d0fe')));
      ctx.font = '900 8px "JetBrains Mono", ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(num), x, y + 0.5);
    }
    if (opt.dim) ctx.globalAlpha = 1;
  }
  /* 보스 약점 (빨간 원형 코어) */
  function bossWeak(ctx, x, y, r, flash) {
    glow(ctx, x, y, r + 9, 'rgba(248,113,113,0.85)', 0.2 + 0.6 * flash);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.3 ? '#fecaca' : '#450a0a'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = flash > 0.3 ? '#ffffff' : '#f87171'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r * 0.38), 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.3 ? '#ffffff' : '#ef4444'; ctx.fill();
  }
  /* 슬링샷 — 경사 막대 */
  function sling(ctx, ax, ay, bx, by, flash, col) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = flash > 0.25 ? 'rgba(254,215,170,0.9)' : 'rgba(251,146,60,0.32)';
    ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = flash > 0.25 ? '#fff7ed' : (col || '#fb923c');
    ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  /* 실제 회전 플리퍼 (피벗 + 각도 + 길이) */
  function flipper(ctx, px, py, ang, len, active, ext) {
    var ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(4,8,16,0.95)'; ctx.lineWidth = 8.4;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = active ? '#ecfccb' : (ext ? '#67e8f9' : '#34d399');
    ctx.lineWidth = 5.2;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    if (ext) {
      ctx.strokeStyle = 'rgba(253,224,71,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#052e1e'; ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = active ? '#fde047' : '#6ee7b7'; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#fef9c3' : '#a7f3d0'; ctx.fill();
  }
  /* 작은 손가락 터치 표식 (플리퍼 회전이 중심) */
  function touchDot(ctx, x, y, a) {
    if (a <= 0.05) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd3fc'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#e0f2fe'; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function sparkLine(ctx, x0, y0, x1, y1, color, alpha, seed) {
    if (alpha <= 0) return;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0);
    var n = 4, dx = x1 - x0, dy = y1 - y0, nx = -dy, ny = dx, len = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= len; ny /= len;
    for (var i = 1; i < n; i++) {
      var k = i / n, j = ((i + (seed || 0)) % 2 ? 1 : -1) * 3;
      ctx.lineTo(x0 + dx * k + nx * j, y0 + dy * k + ny * j);
    }
    ctx.lineTo(x1, y1); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  /* L27 프리즘 빔 — 무지개 빛줄기 '한 줄' */
  function prismBeam(ctx, x0, y0, x1, y1, alpha) {
    if (alpha <= 0) return;
    var a = Math.max(0, Math.min(1, alpha)).toFixed(3);
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(248,113,113,' + a + ')');
    g.addColorStop(0.2, 'rgba(251,191,36,' + a + ')');
    g.addColorStop(0.4, 'rgba(74,222,128,' + a + ')');
    g.addColorStop(0.6, 'rgba(103,232,249,' + a + ')');
    g.addColorStop(0.8, 'rgba(129,140,248,' + a + ')');
    g.addColorStop(1, 'rgba(192,132,252,' + a + ')');
    ctx.strokeStyle = g; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (Math.max(0, Math.min(1, alpha)) * 0.85).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  function plusMark(ctx, x, y, a, col) {
    if (a <= 0.05) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.strokeStyle = col || '#fde047'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2.6, y); ctx.lineTo(x + 2.6, y);
    ctx.moveTo(x, y - 2.6); ctx.lineTo(x, y + 2.6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function label(ctx, txt, x, y, col, size) {
    ctx.fillStyle = col || '#fde047';
    ctx.font = '900 ' + (size || 9) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, x, y);
  }
  function pulse(p, t0, width) {
    var d = p - t0;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    var v = Math.abs(d) / (width || 0.08);
    return Math.max(0, 1 - v);
  }
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }
  /* 곡선 이동: (x0,y0)→(x1,y1), bulge>0 이면 위쪽으로 휘는 포물선 */
  function fly(p, x0, y0, x1, y1, t0, t1, bulge) {
    var k = seg(p, t0, t1);
    return { x: lerp(x0, x1, k), y: lerp(y0, y1, k) - (bulge || 0) * Math.sin(k * Math.PI), k: k };
  }
  /* 경유점 목록을 따라 이동 */
  function polyAt(p, pts, bulge) {
    if (p <= pts[0].t) return { x: pts[0].x, y: pts[0].y };
    for (var i = 1; i < pts.length; i++) {
      if (p <= pts[i].t) {
        var span = (pts[i].t - pts[i - 1].t) || 1e-4;
        var k = clamp01((p - pts[i - 1].t) / span);
        return {
          x: lerp(pts[i - 1].x, pts[i].x, k),
          y: lerp(pts[i - 1].y, pts[i].y, k) - (bulge || 8) * Math.sin(k * Math.PI)
        };
      }
    }
    var last = pts[pts.length - 1];
    return { x: last.x, y: last.y };
  }

  /* ── v1.5.2 호환: effects.js 정의를 그대로 구독하는 카드 메타 ──────── */
  var LOOPS = (function () {
    var out = {}, E = root.PinballEffects, list = (E && E.EFFECTS) ? E.EFFECTS : [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      out[d.id] = { trigger: d.trigger, effect: d.effect, showTrigger: !!d.showTrigger };
    }
    return out;
  })();

  /* ============================================================================
   * v1.6.0 SCENES — 17개 ID 각각 고유 함수 (효과별 실제 핀볼 장면)
   *  · 각 함수는 p(0..1) 한 루프 전체를 직접 연출한다.
   *  · S16 만 트리거 장면 없이(자동 충전 → 구제 → 꺼짐 유지) 전체 루프를 이펙트로 쓴다.
   *  · 공용 그룹 점등 도식 없음 — 장면 구성·공 이동·충돌 순서가 효과마다 다르다.
   * ========================================================================== */
  var SCENES = {

    /* N01 별꽃 리듬 — 공이 범퍼 A→B→C 연속 실제 타격 → 골드 활성 + 3번 타격마다 +40% */
    N01: function (ctx, p) {
      var bx = [18, 46, 76], by = [24, 14, 26];
      var tHit = [0.08, 0.20, 0.32];
      var fx = [0.60, 0.74, 0.88];
      var active = p >= 0.46;
      for (var i = 0; i < 3; i++) {
        var pf = Math.max(pulse(p, tHit[i], 0.06), active ? pulse(p, fx[i], 0.06) : 0);
        bumper(ctx, bx[i], by[i], 8, pf, active ? '#fbbf24' : '#f472b6', 'ABC'.charAt(i));
        if (active) {
          var fadeOut = p > 0.93 ? (p - 0.93) / 0.07 : 0;
          ctx.beginPath(); ctx.arc(bx[i], by[i], 11, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(253,224,71,' + (0.85 * (1 - fadeOut)).toFixed(3) + ')';
          ctx.lineWidth = 1.5; ctx.stroke();
        }
      }
      var pos;
      if (p < 0.46) {
        pos = polyAt(p, [{ t: 0, x: 46, y: 58 }, { t: 0.08, x: bx[0], y: by[0] + 9 }, { t: 0.20, x: bx[1], y: by[1] + 9 }, { t: 0.32, x: bx[2], y: by[2] + 9 }, { t: 0.46, x: 48, y: 52 }], 14);
      } else {
        pos = polyAt(p, [{ t: 0.46, x: 48, y: 52 }, { t: 0.60, x: bx[0], y: by[0] + 9 }, { t: 0.74, x: bx[1], y: by[1] + 9 }, { t: 0.88, x: bx[2], y: by[2] + 9 }, { t: 1, x: 48, y: 52 }], 13);
      }
      ball(ctx, pos.x, pos.y, 4);
      if (active) {
        for (var j = 0; j < 3; j++) {
          var a = pulse(p, fx[j], 0.10);
          if (a > 0.12) label(ctx, '+40%', bx[j] + (j === 2 ? -11 : 12), by[j] + 13, '#fde047', 7);
        }
      }
    },

    /* N02 달빛 예열 — 서로 다른 타깃 1 → 2 실제 타격 → 다음 타깃 3 에 조준 표식 → +300 */
    N02: function (ctx, p) {
      var tx = [16, 42, 68], ty = 20;
      var fxBeat = p >= 0.44;
      var lit1 = p >= 0.10 ? (fxBeat ? 0.45 : 0.72) : 0;
      var lit2 = p >= 0.26 ? (fxBeat ? 0.45 : 0.72) : 0;
      var hit3 = pulse(p, 0.80, 0.06);
      target(ctx, tx[0], ty, 20, 16, 1, Math.max(lit1, pulse(p, 0.10, 0.07)));
      target(ctx, tx[1], ty, 20, 16, 2, Math.max(lit2, pulse(p, 0.26, 0.07)));
      target(ctx, tx[2], ty, 20, 16, 3, hit3);
      if (fxBeat && p < 0.84) {
        // 다음 타깃 3 에만 골드 조준 표식
        var rp = 0.5 + 0.5 * Math.sin(p * 95);
        ctx.beginPath(); ctx.arc(tx[2], ty, 13 + rp, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,224,71,' + (0.55 + 0.35 * rp).toFixed(3) + ')';
        ctx.lineWidth = 1.6; ctx.stroke();
        label(ctx, '▼', tx[2], ty - 14, '#fde047', 6.5);
      }
      var pos;
      if (p < 0.10) pos = fly(p, 46, 54, tx[0], ty + 11, 0, 0.10, 0);
      else if (p < 0.26) pos = fly(p, tx[0], ty + 11, tx[1], ty + 11, 0.10, 0.26, 15);
      else if (p < 0.44) pos = fly(p, tx[1], ty + 11, 46, 48, 0.26, 0.44, 0);
      else if (p < 0.80) pos = fly(p, 46, 48, tx[2], ty + 11, 0.44, 0.80, 0);
      else pos = fly(p, tx[2], ty + 11, 46, 54, 0.80, 1, 0);
      ball(ctx, pos.x, pos.y, 4);
      if (p >= 0.81) label(ctx, '+300', 46, 50, '#fde047', 12);
    },

    /* N03 꽃잎 날개 — 왼쪽 → 오른쪽 플리퍼 실제 작동 → 양쪽 플리퍼가 길어지며 6초 유지 뒤 복귀 */
    N03: function (ctx, p) {
      var lp = 13, rp = 79, py = 52;
      if (p < 0.46) {
        var aL = pulse(p, 0.13, 0.085), aR = pulse(p, 0.31, 0.085);
        var lUp = aL > 0.15, rUp = aR > 0.15;
        touchDot(ctx, lp + 15, py + 11, aL);
        touchDot(ctx, rp - 15, py + 11, aR);
        flipper(ctx, lp, py, lUp ? -0.55 : 0.42, 16, lUp, false);
        flipper(ctx, rp, py, rUp ? Math.PI + 0.55 : Math.PI - 0.42, 16, rUp, false);
        ball(ctx, 46, 12 + 6 * Math.sin(p * 48), 3.8);
      } else {
        var q = (p - 0.46) / 0.54;
        var grow = q < 0.18 ? seg(q, 0, 0.18) : (q < 0.84 ? 1 : 1 - seg(q, 0.84, 1));
        var len = 16 + 11 * grow;
        flipper(ctx, lp, py, 0.42, len, false, grow > 0.45);
        flipper(ctx, rp, py, Math.PI - 0.42, len, false, grow > 0.45);
        if (grow > 0.4) {
          label(ctx, '6s', 46, 10, '#7dd3fc', 8);
          ctx.fillStyle = 'rgba(125,211,252,0.22)'; ctx.fillRect(26, 17, 40, 3);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(26, 17, 40 * Math.max(0, 1 - q), 3);
        }
        var bp;
        if (q < 0.42) bp = fly(q, 46, 26, 28, 44, 0, 0.42, 0);
        else bp = fly(q, 28, 44, 46, 24, 0.42, 0.92, -18);
        ball(ctx, bp.x, bp.y, 4);
      }
    },

    /* N04 뿌리의 가호 — 같은 공 1개가 왼쪽 → 오른쪽 플리퍼에 차례로 맞음 → Drain 1번 구제 */
    N04: function (ctx, p) {
      var lp = 12, rp = 80, py = 50;
      if (p < 0.5) {
        var q = p / 0.5;
        var lUp = q > 0.16 && q < 0.34, rUp = q > 0.62 && q < 0.82;
        flipper(ctx, lp, py, lUp ? -0.55 : 0.42, 17, lUp, false);
        flipper(ctx, rp, py, rUp ? Math.PI + 0.55 : Math.PI - 0.42, 17, rUp, false);
        // 같은 공 하나의 연속 궤적: 왼쪽 플리퍼 → 위 → 오른쪽 플리퍼
        ctx.strokeStyle = 'rgba(248,250,252,0.38)'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(40, 8); ctx.lineTo(24, 42); ctx.lineTo(40, 14); ctx.lineTo(68, 42);
        var tr = seg(q, 0.5, 1);
        if (q > 0.5) ctx.lineTo(lerp(68, 54, Math.min(1, tr / 0.6)), lerp(42, 20, Math.min(1, tr / 0.6)));
        ctx.stroke();
        var pos;
        if (q < 0.5) {
          var k1 = seg(q, 0.02, 0.5);
          if (k1 < 0.55) { var u = k1 / 0.55; pos = { x: lerp(40, 24, u), y: lerp(8, 42, u) }; }
          else { var v = (k1 - 0.55) / 0.45; pos = { x: lerp(24, 40, v), y: lerp(42, 14, v) }; }
        } else {
          var k2 = seg(q, 0.5, 1);
          if (k2 < 0.55) { var u2 = k2 / 0.55; pos = { x: lerp(40, 68, u2), y: lerp(14, 42, u2) }; }
          else { var v2 = (k2 - 0.55) / 0.45; pos = { x: lerp(68, 54, v2), y: lerp(42, 20, v2) }; }
        }
        ball(ctx, pos.x, pos.y, 4.2);
      } else {
        var q2 = (p - 0.5) / 0.5;
        var devOn = q2 < 0.74;                    // SAVE! 뒤 장치는 어두운 상태 유지
        flipper(ctx, lp, py, 0.42, 17, false, false);
        flipper(ctx, rp, py, Math.PI - 0.42, 17, false, false);
        // 아래 Drain 구멍
        ctx.fillStyle = 'rgba(248,113,113,0.22)'; ctx.fillRect(32, 65, 28, 4);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(32, 65); ctx.lineTo(60, 65); ctx.stroke();
        // 뿌리 구조 구제 장치 (반원) — 켜지면 민트 빛
        if (devOn) glow(ctx, 46, 60, 20, 'rgba(110,231,183,0.9)', 0.35);
        ctx.beginPath(); ctx.arc(46, 64, 15, Math.PI, Math.PI * 2);
        ctx.strokeStyle = devOn ? '#6ee7b7' : '#475569'; ctx.lineWidth = 2.4; ctx.stroke();
        var pos2;
        if (q2 < 0.36) pos2 = fly(q2, 46, 14, 46, 62, 0, 0.36, 0);
        else if (q2 < 0.78) pos2 = fly(q2, 46, 62, 46, 12, 0.36, 0.78, -8);
        else pos2 = fly(q2, 46, 12, 46, 20, 0.78, 1, 0);
        ball(ctx, pos2.x, pos2.y, 4.2);
        if (q2 >= 0.36 && q2 < 0.86) label(ctx, 'SAVE!', 46, 32, '#6ee7b7', 11);
        if (devOn && q2 >= 0.36) {
          ctx.beginPath(); ctx.arc(46, 62, 15 + 2.5 * pulse(q2, 0.38, 0.12), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(167,243,208,0.75)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
      }
    },

    /* N05 꽃잎 콤보 — 범퍼 → 타깃 → 슬링샷 → 타깃 4번 실제 충돌 → 바로 +500 */
    N05: function (ctx, p) {
      var tHit = [0.08, 0.18, 0.28, 0.38];
      var fxBeat = p >= 0.5;
      bumper(ctx, 14, 18, 7, pulse(p, tHit[0], 0.06), '#f472b6', '');
      target(ctx, 40, 26, 18, 14, 2, pulse(p, tHit[1], 0.06));
      sling(ctx, 56, 36, 74, 44, pulse(p, tHit[2], 0.06));
      target(ctx, 66, 15, 18, 14, 1, pulse(p, tHit[3], 0.06));
      var pos;
      if (p < 0.08) pos = fly(p, 44, 54, 14, 25, 0, 0.08, 0);
      else if (p < 0.18) pos = fly(p, 14, 25, 40, 33, 0.08, 0.18, 8);
      else if (p < 0.28) pos = fly(p, 40, 33, 65, 40, 0.18, 0.28, 6);
      else if (p < 0.38) pos = fly(p, 65, 40, 66, 22, 0.28, 0.38, -6);
      else pos = fly(p, 66, 22, 46, 44, 0.38, 0.5, 0);
      ball(ctx, pos.x, pos.y, 4);
      if (fxBeat) {
        // 네 번째 충돌 직후 중앙에 큰 +500 + 골드 픽셀 스파크
        var k = seg(p, 0.5, 0.82);
        var sc = 1 + 0.35 * Math.exp(-(p - 0.5) * 26);
        ctx.save();
        ctx.translate(46, 40); ctx.scale(sc, sc);
        label(ctx, '+500', 0, 0, '#fde047', 15);
        ctx.restore();
        for (var i = 0; i < 8; i++) {
          var ang = i * Math.PI / 4 + 0.3;
          var rad = 8 + 24 * k;
          var aa = Math.max(0, 1 - k);
          if (aa <= 0) continue;
          ctx.globalAlpha = aa; ctx.fillStyle = i % 2 ? '#fde047' : '#fef9c3';
          ctx.fillRect(46 + Math.cos(ang) * rad - 1.4, 40 + Math.sin(ang) * rad - 1.4, 2.8, 2.8);
          ctx.globalAlpha = 1;
        }
      }
    },

    /* N06 달빛 정적 — 서로 다른 장치 3개(범퍼·타깃·슬링샷) 적중 → 4초간 공이 천천히(잔상) */
    N06: function (ctx, p) {
      var tHit = [0.08, 0.20, 0.32];
      if (p >= 0.5) {
        ctx.fillStyle = 'rgba(56,189,248,0.10)'; ctx.fillRect(4, 4, 84, 60);
        ctx.strokeStyle = 'rgba(125,211,252,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, 83, 59);
      }
      bumper(ctx, 14, 18, 7, pulse(p, tHit[0], 0.06), '#f472b6', '');
      target(ctx, 40, 20, 18, 14, 3, pulse(p, tHit[1], 0.06));
      sling(ctx, 62, 40, 82, 48, pulse(p, tHit[2], 0.06));
      if (p < 0.5) {
        var pos = polyAt(p, [{ t: 0, x: 44, y: 54 }, { t: 0.08, x: 14, y: 25 }, { t: 0.20, x: 40, y: 27 }, { t: 0.32, x: 70, y: 40 }, { t: 0.50, x: 46, y: 46 }], 11);
        ball(ctx, pos.x, pos.y, 4);
      } else {
        // 공은 계속 움직이되 느리게 + 긴 잔상 (장치는 정상 그대로)
        var q = (p - 0.5) / 0.5;
        function orb(pp) { return { x: 46 + 22 * Math.sin(pp * Math.PI * 2), y: 34 + 11 * Math.sin(pp * Math.PI * 4 + 0.5) }; }
        for (var g = 4; g >= 1; g--) {
          var gp = orb(Math.max(0, q - g * 0.06));
          glow(ctx, gp.x, gp.y, 9, 'rgba(125,211,252,0.85)', 0.12 * (5 - g));
          ctx.beginPath(); ctx.arc(gp.x, gp.y, 3.4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(186,230,253,' + (0.10 * (5 - g)).toFixed(3) + ')'; ctx.fill();
        }
        var cp = orb(q);
        ball(ctx, cp.x, cp.y, 4.2);
        label(ctx, 'SLOW 4s', 46, 66, '#7dd3fc', 8);
      }
    },

    /* N08 별씨앗 수집 — 타깃 1·2·3을 순서 무관(3→1→2)으로 모두 적중 → 게임 종료 보너스 재화 +1 */
    N08: function (ctx, p) {
      var tx = [16, 46, 76], ty = 20;
      // 적중 순서: 타깃 3(0.08) → 타깃 1(0.22) → 타깃 2(0.36) — 순서 조건 없음(화살표 없음)
      var done = [p >= 0.22, p >= 0.36, p >= 0.08];
      var tIdx = [0.22, 0.36, 0.08];
      var fxBeat = p >= 0.5;
      for (var i = 0; i < 3; i++) {
        var base = done[i] ? (fxBeat ? 0.42 : 0.68) : 0;
        var pf = Math.max(base, p >= tIdx[i] && p < tIdx[i] + 0.07 ? 1 - (p - tIdx[i]) / 0.07 : 0);
        target(ctx, tx[i], ty, 20, 16, i + 1, pf);
      }
      if (p >= 0.42 && p < 0.5) {
        // 세 판넬이 동시에 짧게 빛남 (모두 모임)
        var a = 1 - Math.abs(p - 0.46) / 0.04;
        ctx.strokeStyle = 'rgba(253,224,71,' + Math.max(0, a * 0.8).toFixed(3) + ')'; ctx.lineWidth = 2;
        ctx.strokeRect(4, 10, 84, 22);
      }
      var pos;
      if (p < 0.08) pos = fly(p, 46, 54, 76, 29, 0, 0.08, 0);
      else if (p < 0.22) pos = fly(p, 76, 29, 16, 29, 0.08, 0.22, 10);
      else if (p < 0.36) pos = fly(p, 16, 29, 46, 29, 0.22, 0.36, 8);
      else pos = fly(p, 46, 29, 46, 46, 0.36, 0.5, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (fxBeat) {
        // 게임 종료 결과 패널 + 체커 깃발 → 코인이 보너스 칸으로 들어가 +1
        var q = (p - 0.5) / 0.5;
        rr(ctx, 28, 36, 36, 16, 4);
        ctx.fillStyle = '#0c1a30'; ctx.fill();
        ctx.lineWidth = 1.4; ctx.strokeStyle = '#7dd3fc'; ctx.stroke();
        // 체커 깃발
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(33, 40, 1.4, 9);
        for (var cx2 = 0; cx2 < 2; cx2++) for (var cy2 = 0; cy2 < 2; cy2++) {
          ctx.fillStyle = (cx2 + cy2) % 2 ? '#fde047' : '#f8fafc';
          ctx.fillRect(34.4 + cx2 * 3, 40 + cy2 * 3, 3, 3);
        }
        // 코인: 위에서 보너스 칸(우측)으로 낙하
        var cq = seg(q, 0.1, 0.6);
        var coinY = lerp(24, 44, cq);
        if (q < 0.7) {
          ctx.beginPath(); ctx.arc(54, coinY, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24'; ctx.fill();
          ctx.lineWidth = 1.2; ctx.strokeStyle = '#fef9c3'; ctx.stroke();
          label(ctx, '★', 54, coinY + 0.4, '#2b1a04', 5.5);
        }
        if (q >= 0.55) label(ctx, '+1', 54, 44, '#fde047', 10);
      }
    },

    /* S11 쌍둥이 별씨앗 — 왼 → 오른쪽 → 왼쪽 플리퍼 실제 작동 → 공 1개가 캡슐을 지나 정확히 2개로 분열 */
    S11: function (ctx, p) {
      var lp = 12, rp = 80, py = 52;
      if (p < 0.46) {
        var aL1 = pulse(p, 0.09, 0.075), aR = pulse(p, 0.21, 0.075), aL2 = pulse(p, 0.33, 0.075);
        touchDot(ctx, lp + 15, py + 11, aL1);
        touchDot(ctx, rp - 15, py + 11, aR);
        touchDot(ctx, lp + 15, py + 11, aL2);
        flipper(ctx, lp, py, aL1 > 0.15 || aL2 > 0.15 ? -0.55 : 0.42, 16, aL1 > 0.15 || aL2 > 0.15, false);
        flipper(ctx, rp, py, aR > 0.15 ? Math.PI + 0.55 : Math.PI - 0.42, 16, aR > 0.15, false);
      } else {
        var q = (p - 0.46) / 0.54;
        flipper(ctx, lp, py, 0.42, 16, false, false);
        flipper(ctx, rp, py, Math.PI - 0.42, 16, false, false);
        // 에너지 캡슐 (마젠타/시안 고리)
        var cg = pulse(q, 0.3, 0.14);
        glow(ctx, 46, 34, 18, 'rgba(240,171,252,0.9)', 0.22 + 0.55 * cg);
        ctx.lineWidth = 2; ctx.strokeStyle = '#f0abfc';
        ctx.beginPath(); ctx.arc(46, 34, 13, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
        ctx.strokeStyle = '#67e8f9';
        ctx.beginPath(); ctx.arc(46, 34, 13, Math.PI - Math.PI * 0.42, Math.PI + Math.PI * 0.42); ctx.stroke();
        if (q < 0.3) {
          var a = fly(q, 8, 34, 46, 34, 0, 0.3, 0);
          ball(ctx, a.x, a.y, 4.6);
        } else {
          var k = seg(q, 0.3, 0.9);
          ctx.strokeStyle = 'rgba(248,250,252,0.4)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(46, 34); ctx.lineTo(lerp(46, 74, k), lerp(34, 18, k)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(46, 34); ctx.lineTo(lerp(46, 74, k), lerp(34, 50, k)); ctx.stroke();
          ball(ctx, lerp(46, 74, k), lerp(34, 18, k), 4.4);
          ball(ctx, lerp(46, 74, k), lerp(34, 50, k), 4.4, '#bae6fd');
          label(ctx, '×2', 46, 58, '#7dd3fc', 10);
          label(ctx, '6s', 12, 12, '#f0abfc', 8);
        }
      }
    },

    /* S13 꽃가루 파동 — 범퍼 A·B·C 적중 → 다음 범퍼 B 타격 시 인접 범퍼 2개로 좁은 청록 충격파 */
    S13: function (ctx, p) {
      var A = { x: 16, y: 34 }, B = { x: 46, y: 14 }, C = { x: 76, y: 34 };
      var tHit = [0.08, 0.18, 0.28];
      var fxHitB = 0.60;
      var fA = Math.max(pulse(p, tHit[0], 0.06), pulse(p, fxHitB + 0.08, 0.07));
      var fB = Math.max(pulse(p, tHit[1], 0.06), pulse(p, fxHitB, 0.06));
      var fC = Math.max(pulse(p, tHit[2], 0.06), pulse(p, fxHitB + 0.08, 0.07));
      bumper(ctx, A.x, A.y, 8, fA, '#2dd4bf', 'A');
      bumper(ctx, B.x, B.y, 8, fB, '#2dd4bf', 'B');
      bumper(ctx, C.x, C.y, 8, fC, '#2dd4bf', 'C');
      var pos;
      if (p < 0.46) {
        pos = polyAt(p, [{ t: 0, x: 46, y: 56 }, { t: 0.08, x: A.x, y: A.y + 9 }, { t: 0.18, x: B.x, y: B.y + 9 }, { t: 0.28, x: C.x, y: C.y + 9 }, { t: 0.46, x: 62, y: 54 }], 12);
      } else if (p < fxHitB) {
        pos = fly(p, 62, 54, B.x, B.y + 9, 0.46, fxHitB, 6);
      } else {
        pos = fly(p, B.x, B.y + 9, 46, 46, fxHitB, 0.9, 0);
      }
      ball(ctx, pos.x, pos.y, 4);
      if (p >= fxHitB && p < 0.86) {
        // 인접 범퍼 2개로만 뻗는 좁은 청록 충격파 (한 줄씩)
        var w1 = Math.sin(seg(p, fxHitB, fxHitB + 0.14) * Math.PI);
        var w2 = Math.sin(seg(p, fxHitB + 0.06, fxHitB + 0.2) * Math.PI);
        sparkLine(ctx, B.x, B.y + 6, A.x, A.y - 6, '#2dd4bf', w1, 1);
        sparkLine(ctx, B.x, B.y + 6, C.x, C.y - 6, '#2dd4bf', w2, 2);
        plusMark(ctx, A.x, A.y - 14, w1, '#5eead4');
        plusMark(ctx, C.x, C.y - 14, w2, '#5eead4');
      }
    },

    /* S14 수호 꽃받침 — 범퍼·타깃·막대 5번 실제 타격 → 아래 구멍 앞 안전 범퍼 솟아오름 (30초 타이머) */
    S14: function (ctx, p) {
      var tHit = [0.05, 0.12, 0.19, 0.26, 0.33];
      bumper(ctx, 14, 16, 7, pulse(p, tHit[0], 0.05), '#f472b6', '');
      sling(ctx, 24, 42, 40, 48, pulse(p, tHit[1], 0.05));
      target(ctx, 46, 18, 18, 14, 1, pulse(p, tHit[2], 0.05));
      bumper(ctx, 78, 16, 7, pulse(p, tHit[3], 0.05), '#f472b6', '');
      target(ctx, 72, 44, 18, 14, 3, pulse(p, tHit[4], 0.05));
      // 다섯 번째 타격마다 작은 + 표시로 "무엇을 완료했는지" 화면에 남김
      for (var i = 0; i < 5; i++) {
        var tt = tHit[i];
        if (p >= tt) plusMark(ctx, [14, 32, 46, 78, 72][i] + (i === 3 ? 0 : 0), [10, 38, 11, 10, 37][i], 1 - seg(p, tt, tt + 0.12), '#fde68a');
      }
      // 아래 구멍(Drain)
      ctx.fillStyle = 'rgba(248,113,113,0.22)'; ctx.fillRect(30, 65, 32, 5);
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(30, 65); ctx.lineTo(62, 65); ctx.stroke();
      if (p < 0.46) {
        var pos = polyAt(p, [{ t: 0, x: 46, y: 52 }, { t: 0.05, x: 14, y: 23 }, { t: 0.12, x: 32, y: 44 }, { t: 0.19, x: 46, y: 25 }, { t: 0.26, x: 78, y: 23 }, { t: 0.33, x: 72, y: 37 }, { t: 0.46, x: 46, y: 30 }], 6);
        ball(ctx, pos.x, pos.y, 3.8);
      } else {
        var q = (p - 0.46) / 0.54;
        var sp = seg(q, 0.06, 0.28);            // 안전 범퍼가 바닥에서 솟아남
        var hit = pulse(q, 0.48, 0.08);
        if (sp > 0) {
          var r = 8 * sp;
          glow(ctx, 46, 57, 18, 'rgba(110,231,183,0.9)', 0.2 + 0.55 * hit);
          ctx.beginPath(); ctx.arc(46, 57, r, 0, Math.PI * 2);
          ctx.fillStyle = hit > 0.3 ? '#a7f3d0' : '#0f3b2e'; ctx.fill();
          ctx.lineWidth = 1.8; ctx.strokeStyle = '#6ee7b7'; ctx.stroke();
          if (sp > 0.7) label(ctx, '▲', 46, 57.5, '#a7f3d0', 7);
        }
        var bp;
        if (q < 0.48) bp = fly(q, 46, 24, 46, 50, 0, 0.48, 0);
        else bp = fly(q, 46, 50, 50, 10, 0.48, 0.86, -6);
        ball(ctx, bp.x, bp.y, 4.2);
        if (sp > 0.6) label(ctx, '30s', 46, 67, '#6ee7b7', 7);
      }
    },

    /* S16 마지막 꽃잎 (showTrigger:false) — 자동 충전 골드 표시등 → 첫 Drain 구제 SAVE! → 꺼짐 유지 */
    S16: function (ctx, p) {
      var lampOn = p < 0.55;
      var fl = pulse(p, 0.42, 0.1);
      // 아래 구멍(Drain)
      ctx.fillStyle = 'rgba(248,113,113,0.24)'; ctx.fillRect(30, 64, 32, 5);
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(30, 64); ctx.lineTo(62, 64); ctx.stroke();
      // 비상 구제 장치 + 골드 표시등 (자동 충전 = 켜짐 → 사용 후 꺼짐 유지)
      rr(ctx, 33, 58, 26, 10, 4);
      ctx.fillStyle = lampOn ? '#3b2a08' : '#0d1520'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = lampOn ? '#fde047' : '#475569'; ctx.stroke();
      if (lampOn) {
        var lp2 = 0.6 + 0.4 * Math.sin(p * 80);
        glow(ctx, 46, 62, 16, 'rgba(253,224,71,0.9)', 0.25 + 0.4 * lp2);
        ctx.beginPath(); ctx.arc(46, 62, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047'; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = '#fef9c3'; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(46, 62, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b'; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = '#475569'; ctx.stroke();
      }
      // 공: 처음 한 번 Drain → 장치가 열리고 위로 밀어 올림
      if (p < 0.42) {
        var a = fly(p, 46, 6, 46, 58, 0, 0.42, 0);
        ball(ctx, a.x, a.y, 4.2, '#fef9c3');
      } else if (p < 0.86) {
        var b = fly(p, 46, 58, 48, 10, 0.42, 0.82, -6);
        ball(ctx, b.x, b.y, 4.2, '#fef9c3');
        if (p >= 0.42 && p < 0.68) label(ctx, 'SAVE!', 46, 30, '#fde047', 12);
        ctx.beginPath(); ctx.arc(46, 60, 14 + 6 * seg(p, 0.42, 0.6), Math.PI, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,224,71,' + (0.85 * Math.max(0, 1 - seg(p, 0.46, 0.7))).toFixed(3) + ')';
        ctx.lineWidth = 2; ctx.stroke();
      }
      if (!lampOn) label(ctx, '1회', 72, 63, '#64748b', 7);   // 꺼진 상태 = 1회 소진
    },

    /* S17 황금 열매 표식 — 같은 타깃 2를 두 번 실제 타격 → 그 타깃에 현상금 표식 → 다음 적중 +1,200 */
    S17: function (ctx, p) {
      var tx = [16, 46, 76], ty = 22;
      var fxBeat = p >= 0.46;
      target(ctx, tx[0], ty, 18, 15, 1, 0, { dim: true });
      target(ctx, tx[2], ty, 18, 15, 3, 0, { dim: true });
      var badgeOn = p >= 0.48 && p < 0.86;
      var hit2a = pulse(p, 0.10, 0.06), hit2b = pulse(p, 0.30, 0.06), hit2c = pulse(p, 0.80, 0.07);
      target(ctx, tx[1], ty, 22, 17, 2, Math.max(hit2a, hit2b, hit2c, badgeOn ? 0.36 : 0), { gold: badgeOn });
      if (badgeOn) {
        // 골드 현상금 배지 — 같은 타깃 2 위에만 붙는다
        var bob = 1.2 * Math.sin(p * 70);
        ctx.beginPath();
        ctx.moveTo(46, 8 + bob); ctx.lineTo(50.5, 10.5 + bob); ctx.lineTo(46, 14 + bob); ctx.lineTo(41.5, 10.5 + bob);
        ctx.closePath();
        ctx.fillStyle = '#fde047'; ctx.fill();
        ctx.lineWidth = 1.1; ctx.strokeStyle = '#92400e'; ctx.stroke();
      }
      var pos;
      if (p < 0.10) pos = fly(p, 30, 52, 46, 34, 0, 0.10, 0);
      else if (p < 0.20) pos = fly(p, 46, 34, 68, 36, 0.10, 0.20, 7);
      else if (p < 0.30) pos = fly(p, 68, 36, 46, 34, 0.20, 0.30, -5);
      else if (p < 0.46) pos = fly(p, 46, 34, 34, 50, 0.30, 0.46, 0);
      else if (p < 0.80) pos = fly(p, 34, 50, 46, 34, 0.46, 0.80, -6);
      else pos = fly(p, 46, 34, 46, 54, 0.80, 1, 0);
      ball(ctx, pos.x, pos.y, 4);
      if (p >= 0.80) label(ctx, '+1,200', 46, 54, '#fde047', 9);
    },

    /* R19 삼중 별씨앗 — 좌→우→좌 플리퍼 → 타깃 명중 → 공 3개 분열 + 모든 충돌 +30% */
    R19: function (ctx, p) {
      var lp = 12, rp = 80, py = 52;
      var tgt = { x: 46, y: 22 };
      if (p < 0.46) {
        var aL1 = pulse(p, 0.075, 0.065), aR = pulse(p, 0.175, 0.065), aL2 = pulse(p, 0.275, 0.065);
        touchDot(ctx, lp + 15, py + 11, aL1);
        touchDot(ctx, rp - 15, py + 11, aR);
        touchDot(ctx, lp + 15, py + 11, aL2);
        flipper(ctx, lp, py, aL1 > 0.15 || aL2 > 0.15 ? -0.55 : 0.42, 16, aL1 > 0.15 || aL2 > 0.15, false);
        flipper(ctx, rp, py, aR > 0.15 ? Math.PI + 0.55 : Math.PI - 0.42, 16, aR > 0.15, false);
        // 플리퍼 입력 뒤 공 하나가 타깃 판넬을 실제로 맞힘 (단계 구분)
        var hitT = pulse(p, 0.41, 0.05);
        target(ctx, tgt.x, tgt.y, 20, 16, 1, hitT, { cyan: true });
        ball(ctx, 46, lerp(4, 34, seg(p, 0.32, 0.41)), 4);
      } else {
        var q = (p - 0.46) / 0.54;
        flipper(ctx, lp, py, 0.42, 16, false, false);
        flipper(ctx, rp, py, Math.PI - 0.42, 16, false, false);
        var hB = pulse(q, 0.52, 0.07), hT = pulse(q, 0.62, 0.07), hS = pulse(q, 0.72, 0.07);
        bumper(ctx, 14, 20, 7, hB, '#c084fc', '');
        target(ctx, tgt.x, tgt.y, 20, 16, 1, hT, { cyan: true });
        sling(ctx, 66, 42, 84, 50, hS);
        if (q < 0.08) {
          ball(ctx, 46, 42, 4.6);
        } else {
          var k = seg(q, 0.08, 0.55);
          ball(ctx, lerp(46, 14, k), lerp(42, 29, k), 4.2);
          ball(ctx, lerp(46, 46, k), lerp(42, 33, k), 4.2, '#d8b4fe');
          ball(ctx, lerp(46, 74, k), lerp(42, 44, k), 4.2, '#f5d0fe');
          if (q < 0.56) { ctx.beginPath(); ctx.arc(46, 42, 14, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(192,132,252,0.8)'; ctx.lineWidth = 1.6; ctx.stroke(); }
        }
        var b1 = pulse(q, 0.52, 0.12), b2 = pulse(q, 0.62, 0.12), b3 = pulse(q, 0.72, 0.12);
        if (b1 > 0.12) label(ctx, '+30%', 25, 11, '#fde047', 7);
        if (b2 > 0.12) label(ctx, '+30%', 67, 11, '#fde047', 7);
        if (b3 > 0.12) label(ctx, '+30%', 68, 36, '#fde047', 7);
        label(ctx, '×3', 14, 58, '#d8b4fe', 9);
        label(ctx, '8s', 80, 60, '#d8b4fe', 7.5);
      }
    },

    /* R20 꽃가루 폭풍 — 범퍼 A·B·C 빠른 적중 → 다음 범퍼 타격 시 다른 범퍼 + 옆 타깃까지 넓은 주황 폭발 */
    R20: function (ctx, p) {
      var A = { x: 14, y: 16 }, B = { x: 46, y: 13 }, C = { x: 78, y: 16 };
      var T1 = { x: 22, y: 42 }, T2 = { x: 70, y: 42 };
      var fxHit = 0.56;
      var blast = p >= fxHit;
      var k = seg(p, fxHit, 0.86);
      if (blast && k > 0) {
        // 넓은 주황 폭발 파동 — 필드 전체로 퍼진다
        var rr2 = 6 + 46 * k;
        var aa = Math.max(0, 1 - k);
        glow(ctx, B.x, B.y + 6, rr2 + 10, 'rgba(251,146,60,0.9)', aa * 0.55);
        ctx.beginPath(); ctx.arc(B.x, B.y + 6, rr2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,186,116,' + (aa * 0.95).toFixed(3) + ')'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath(); ctx.arc(B.x, B.y + 6, rr2 * 0.62, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,224,71,' + (aa * 0.8).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      var fH = pulse(p, 0.05, 0.045), fB2 = pulse(p, 0.11, 0.045), fC = pulse(p, 0.17, 0.045);
      bumper(ctx, A.x, A.y, 7, Math.max(fH, blast ? pulse(p, 0.64, 0.07) : 0), '#fbbf24', 'A');
      bumper(ctx, B.x, B.y, 8, Math.max(fB2, pulse(p, fxHit, 0.06)), '#fbbf24', 'B');
      bumper(ctx, C.x, C.y, 7, Math.max(fC, blast ? pulse(p, 0.64, 0.07) : 0), '#fbbf24', 'C');
      target(ctx, T1.x, T1.y, 18, 14, 1, blast ? pulse(p, 0.64, 0.07) : 0, { gold: true });
      target(ctx, T2.x, T2.y, 18, 14, 2, blast ? pulse(p, 0.64, 0.07) : 0, { gold: true });
      var pos;
      if (p < fxHit) {
        pos = polyAt(p, [{ t: 0, x: 46, y: 54 }, { t: 0.05, x: A.x, y: A.y + 8 }, { t: 0.11, x: B.x, y: B.y + 9 }, { t: 0.17, x: C.x, y: C.y + 8 }, { t: 0.44, x: 58, y: 54 }, { t: fxHit, x: B.x, y: B.y + 10 }], 10);
      } else {
        pos = fly(p, B.x, B.y + 10, 46, 46, fxHit, 0.9, 0);
      }
      ball(ctx, pos.x, pos.y, 4);
      if (blast && p < 0.84) {
        var ln = Math.sin(seg(p, fxHit + 0.04, 0.74) * Math.PI);
        sparkLine(ctx, B.x, B.y + 8, A.x, A.y + 6, '#fb923c', ln, 1);
        sparkLine(ctx, B.x, B.y + 8, C.x, C.y + 6, '#fb923c', ln, 2);
        sparkLine(ctx, B.x, B.y + 8, T1.x, T1.y - 7, '#fbbf24', ln * 0.9, 3);
        sparkLine(ctx, B.x, B.y + 8, T2.x, T2.y - 7, '#fbbf24', ln * 0.9, 4);
        plusMark(ctx, A.x, A.y - 12, ln, '#fdba74');
        plusMark(ctx, C.x, C.y - 12, ln, '#fdba74');
        plusMark(ctx, T1.x, T1.y - 12, ln, '#fde047');
        plusMark(ctx, T2.x, T2.y - 12, ln, '#fde047');
      }
    },

    /* R21 별열매 잭팟 — 타깃 1 → 2 → 3 순서 적중 → 슬롯머신 잭팟 +2,500 → 타깃 골드 ×3 (6초) */
    R21: function (ctx, p) {
      var tx = [16, 46, 76], ty = 20;
      var tHit = [0.07, 0.19, 0.31];
      var fxBeat = p >= 0.46;
      var lit = [p >= tHit[0], p >= tHit[1], p >= tHit[2]];
      var jackpot = pulse(p, 0.52, 0.08);
      var goldMode = p >= 0.68;
      for (var i = 0; i < 3; i++) {
        var pf = Math.max(lit[i] ? (fxBeat ? (goldMode ? 0.5 : 0.6) : 0.7) : 0, pulse(p, tHit[i], 0.06), jackpot);
        target(ctx, tx[i], ty, 20, 16, i + 1, pf, { gold: goldMode });
        if (goldMode) {
          ctx.beginPath(); ctx.arc(tx[i], ty, 12.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251,191,36,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
        }
      }
      // 다음 목표 타깃에만 짧은 시안 강조
      var nextIdx = p < tHit[1] ? 1 : (p < tHit[2] ? 2 : -1);
      if (nextIdx >= 0 && p >= 0.04) {
        var np = 0.5 + 0.5 * Math.sin(p * 100);
        ctx.beginPath(); ctx.arc(tx[nextIdx], ty, 13 + np, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(103,232,249,' + (0.55 + 0.35 * np).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      var pos;
      if (p < 0.07) pos = fly(p, 46, 52, tx[0], ty + 11, 0, 0.07, 0);
      else if (p < 0.19) pos = fly(p, tx[0], ty + 11, tx[1], ty + 11, 0.07, 0.19, 9);
      else if (p < 0.31) pos = fly(p, tx[1], ty + 11, tx[2], ty + 11, 0.19, 0.31, 9);
      else if (p < 0.46) pos = fly(p, tx[2], ty + 11, 46, 44, 0.31, 0.46, 0);
      else if (p < 0.86) pos = fly(p, 46, 44, tx[2], ty + 11, 0.46, 0.86, -5);
      else pos = fly(p, tx[2], ty + 11, 46, 52, 0.86, 1, 0);
      ball(ctx, pos.x, pos.y, 4);
      if (fxBeat && p < 0.7) {
        label(ctx, 'JACKPOT', 46, 40, '#fde68a', 8);
        label(ctx, '+2,500', 46, 50, '#fde047', 11.5);
      }
      if (p >= 0.84) label(ctx, '×3 · 6s', 46, 50, '#fde047', 9);
    },

    /* L26 별빛 순환 — 다른 범퍼 2 + 다른 타깃 2 적중 → 중앙 리액터 보라 활성 · 실제 타격마다 가장 가까운 장치 1개 추가 발동 + ×1.5 */
    L26: function (ctx, p) {
      var A = { x: 14, y: 16 }, B = { x: 76, y: 16 }, T1 = { x: 20, y: 42 }, T2 = { x: 64, y: 42 };
      var tHit = [0.06, 0.14, 0.24, 0.34];
      var fxBeat = p >= 0.46;
      var reactorOn = p >= 0.48;
      if (reactorOn) {
        // 중앙 리액터 보라 활성
        var rp = 0.5 + 0.5 * Math.sin(p * 80);
        glow(ctx, 46, 30, 16, 'rgba(240,171,252,0.9)', 0.25 + 0.3 * rp);
        ctx.beginPath(); ctx.arc(46, 30, 6 + rp, 0, Math.PI * 2);
        ctx.fillStyle = '#581c87'; ctx.fill();
        ctx.lineWidth = 1.8; ctx.strokeStyle = '#f0abfc'; ctx.stroke();
      }
      var hitA2 = fxBeat ? pulse(p, 0.62, 0.06) : 0;
      var hitT2b = fxBeat ? pulse(p, 0.82, 0.06) : 0;
      bumper(ctx, A.x, A.y, 7, Math.max(pulse(p, tHit[0], 0.05), hitA2), '#f0abfc', '');
      bumper(ctx, B.x, B.y, 7, Math.max(pulse(p, tHit[1], 0.05), fxBeat ? pulse(p, 0.66, 0.08) : 0), '#f0abfc', '');
      target(ctx, T1.x, T1.y, 18, 14, 1, Math.max(pulse(p, tHit[2], 0.05), fxBeat ? pulse(p, 0.66, 0.08) : 0));
      target(ctx, T2.x, T2.y, 18, 14, 2, Math.max(pulse(p, tHit[3], 0.05), hitT2b));
      var pos;
      if (p < 0.46) {
        pos = polyAt(p, [{ t: 0, x: 46, y: 54 }, { t: 0.06, x: A.x, y: A.y + 8 }, { t: 0.14, x: B.x, y: B.y + 8 }, { t: 0.24, x: T1.x, y: T1.y - 8 }, { t: 0.34, x: T2.x, y: T2.y - 8 }, { t: 0.46, x: 46, y: 32 }], 9);
      } else if (p < 0.82) {
        pos = polyAt(p, [{ t: 0.46, x: 46, y: 32 }, { t: 0.62, x: A.x, y: A.y + 8 }, { t: 0.82, x: T2.x, y: T2.y - 8 }], 14);
      } else {
        pos = fly(p, T2.x, T2.y - 8, 46, 52, 0.82, 1, 0);
      }
      ball(ctx, pos.x, pos.y, 4);
      if (fxBeat) {
        // 한 번의 실제 충돌마다 가장 가까운 다른 장치 '한 곳'으로만 보라 연결선
        var l1 = Math.sin(seg(p, 0.62, 0.80) * Math.PI);
        var l2 = Math.sin(seg(p, 0.82, 0.98) * Math.PI);
        sparkLine(ctx, A.x, A.y + 6, T1.x, T1.y - 7, '#c084fc', l1, 1);     // A(14,16) 최근접 = 타깃 1(20,42)
        sparkLine(ctx, T2.x, T2.y - 7, B.x, B.y + 6, '#c084fc', l2, 2);     // T2(64,42) 최근접 = 범퍼 B(76,16)
        plusMark(ctx, T1.x, T1.y - 13, l1, '#e9d5ff');
        plusMark(ctx, B.x, B.y - 13, l2, '#e9d5ff');
        if (l1 > 0.12) label(ctx, '×1.5', 25, 29, '#f0abfc', 7);
        if (l2 > 0.12) label(ctx, '×1.5', 62, 27, '#f0abfc', 7);
        label(ctx, '×1.5', 46, 62, '#f0abfc', 8);
      }
    },

    /* L27 프리즘 개화 — L→R→L→R 플리퍼 → 타깃 명중 → 공 3개 분열 + 장치 타격마다 가장 가까운 타깃 1개로 무지개 빔 1줄 (보스 약점이면 HP −2) */
    L27: function (ctx, p) {
      var lp = 12, rp = 80, py = 52;
      var T1 = { x: 46, y: 18 };                 // 일반 타깃 1
      var BOSS = { x: 44, y: 40 };               // 보스 약점 (빨간 원형)
      var A = { x: 14, y: 42 };                  // 범퍼 A
      if (p < 0.46) {
        var a1 = pulse(p, 0.055, 0.05), a2 = pulse(p, 0.135, 0.05), a3 = pulse(p, 0.215, 0.05), a4 = pulse(p, 0.295, 0.05);
        touchDot(ctx, lp + 15, py + 11, Math.max(a1, a3));
        touchDot(ctx, rp - 15, py + 11, Math.max(a2, a4));
        flipper(ctx, lp, py, a1 > 0.15 || a3 > 0.15 ? -0.55 : 0.42, 15, a1 > 0.15 || a3 > 0.15, false);
        flipper(ctx, rp, py, a2 > 0.15 || a4 > 0.15 ? Math.PI + 0.55 : Math.PI - 0.42, 15, a2 > 0.15 || a4 > 0.15, false);
        target(ctx, T1.x, T1.y, 20, 15, 1, pulse(p, 0.41, 0.05));
        bossWeak(ctx, BOSS.x, BOSS.y, 7, 0);
        ball(ctx, 46, lerp(2, 30, seg(p, 0.32, 0.41)), 4);
      } else {
        var q = (p - 0.46) / 0.54;
        flipper(ctx, lp, py, 0.42, 15, false, false);
        flipper(ctx, rp, py, Math.PI - 0.42, 15, false, false);
        var hitA = pulse(q, 0.30, 0.07);         // 장치(범퍼 A) 실제 타격
        var hitBoss = pulse(q, 0.38, 0.14);
        bumper(ctx, A.x, A.y, 8, hitA, '#fbbf24', '');
        target(ctx, T1.x, T1.y, 20, 15, 1, 0, { dim: p < 0.9 });
        bossWeak(ctx, BOSS.x, BOSS.y, 7, hitBoss);
        if (q < 0.08) {
          ball(ctx, 46, 42, 4.4);
        } else {
          var k = seg(q, 0.08, 0.34);
          ball(ctx, lerp(46, A.x + 4, k), lerp(42, A.y - 3, k), 4.2);
          ball(ctx, lerp(46, 76, k), lerp(42, 30, k), 4.2, '#f0abfc');
          ball(ctx, lerp(46, 76, k), lerp(42, 52, k), 4.2, '#67e8f9');
          if (q < 0.34) { ctx.beginPath(); ctx.arc(46, 42, 13, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(253,224,71,0.8)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        }
        // 장치 타격 → 가장 가까운 타깃 1개(보스 약점)로만 무지개 빔 한 줄
        if (q >= 0.30 && q < 0.9) {
          var alpha = Math.min(1, seg(q, 0.30, 0.36)) * Math.max(0, 1 - seg(q, 0.74, 0.9));
          prismBeam(ctx, A.x + 6, A.y - 3, BOSS.x - 6, BOSS.y, alpha);
        }
        if (q >= 0.38) label(ctx, 'HP −2', BOSS.x, BOSS.y + 16, '#fca5a5', 8);
        label(ctx, '×3', 14, 58, '#fde047', 9);
      }
    }
  };

  /* ── 프레임 진입점: 각 장면 함수로 위임 (장면마다 초기화·연출을 직접 관리) ── */
  function drawEffect(ctx, id, p) {
    p = p == null ? 0 : p;
    p = p - Math.floor(p);
    clear(ctx);
    var fn = SCENES[id];
    if (fn) fn(ctx, p);
    else label(ctx, '?', 46, 36, '#94a3b8', 14);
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
      it.ctx.setTransform(it.dpr, 0, 0, it.dpr, 0, 0);
      drawEffect(it.ctx, it.id, phase);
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
      pr.ctx.setTransform(pr.dpr, 0, 0, pr.dpr, 0, 0);
      drawEffect(pr.ctx, entry.id, 0);
    }
    if (items.length && !rafId && root.requestAnimationFrame) rafId = root.requestAnimationFrame(tick);
    return items.length;
  }

  root.PinballMiniCards = {
    MAX_DPR: MAX_DPR,
    LOOP_MS: LOOP_MS,
    W: W,
    H: H,
    LOOPS: LOOPS,
    SCENES: SCENES,
    drawEffect: drawEffect,
    start: start,
    stopAll: stopAll,
    activeCount: function () { return items.length; },
    isRunning: function () { return !!rafId; },
    getDpr: getDpr
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
