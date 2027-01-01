(function (root) {
  'use strict';

  var MAX_DPR = 1.5;
  var LOOP_MS = 2100;
  var W = 92, H = 72;

  var PAL = {
    bg: '#0C1522',
    panel: '#132234',
    rimDark: '#4B3D24',
    brass: '#C9A96E',
    gold: '#F3C052',
    mint: '#3FE0C5',
    ivory: '#FFFDF5',
    slate: '#6E7E94',
    violet: '#B57CFF',
    amber: '#FF8A3D',
    coral: '#E85D75'
  };

  function clear(ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = PAL.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = PAL.rimDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    ctx.strokeStyle = 'rgba(201,169,110,0.45)';
    ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
  }

  function ringPulse(ctx, x, y, r, color, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(Math.round(x), Math.round(y), r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function ball(ctx, x, y, r, trailPts) {
    if (trailPts && trailPts.length) {
      for (var i = 0; i < trailPts.length; i++) {
        var t = trailPts[i];
        var a = (i + 1) / (trailPts.length + 1) * 0.35;
        ctx.fillStyle = 'rgba(255,253,245,' + a.toFixed(3) + ')';
        ctx.fillRect(Math.round(t.x - 1.5), Math.round(t.y - 1.5), 3, 3);
      }
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = PAL.ivory;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = PAL.brass;
    ctx.stroke();
  }

  function bumper(ctx, x, y, r, flash, col, id) {
    var active = flash > 0.25;
    ringPulse(ctx, x, y, r + 3 + flash * 3, col || PAL.mint, flash * 0.7);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = active ? PAL.gold : PAL.panel;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = active ? PAL.ivory : PAL.brass;
    ctx.stroke();
    if (id) {
      ctx.fillStyle = active ? PAL.bg : (col || PAL.mint);
      ctx.font = '700 6px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(id, x, y + 0.5);
    }
  }

  function target(ctx, x, y, w, h, num, flash, opt) {
    opt = opt || {};
    ctx.save();
    if (opt.dim) ctx.globalAlpha = 0.35;
    var hit = flash > 0.25;
    ctx.fillStyle = hit ? PAL.gold : (opt.boss ? '#3B1219' : PAL.panel);
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = opt.boss ? PAL.coral : (opt.gold || hit ? PAL.gold : PAL.brass);
    ctx.strokeRect(Math.round(x - w / 2) + 0.5, Math.round(y - h / 2) + 0.5, w - 1, h - 1);
    if (num != null) {
      ctx.fillStyle = hit ? PAL.bg : PAL.ivory;
      ctx.font = '700 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), x, y + 0.5);
    }
    ctx.restore();
  }

  function sling(ctx, ax, ay, bx, by, flash) {
    ctx.strokeStyle = flash > 0.25 ? PAL.gold : PAL.brass;
    ctx.lineWidth = 3;
    ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = PAL.mint;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax, ay - 2); ctx.lineTo(bx, by - 2); ctx.stroke();
  }

  function flipper(ctx, px, py, ang, len, active, ext) {
    var ex = px + Math.cos(ang) * len;
    var ey = py + Math.sin(ang) * len;
    ctx.lineCap = 'round';
    ctx.strokeStyle = PAL.rimDark; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = active ? PAL.gold : (ext ? PAL.mint : PAL.ivory);
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = PAL.brass;
    ctx.beginPath(); ctx.arc(px, py, 2.3, 0, Math.PI * 2); ctx.fill();
  }

  function tag(ctx, txt, x, y, col, size) {
    ctx.fillStyle = 'rgba(12,21,34,0.86)';
    var w = txt.length * (size || 7) * 0.62 + 6;
    ctx.fillRect(x - w / 2, y - (size || 7) * 0.65, w, (size || 7) + 2);
    ctx.fillStyle = col || PAL.gold;
    ctx.font = '700 ' + (size || 7) + 'px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, x, y);
  }

  function pulse(p, t0, w) {
    var d = Math.abs(p - t0);
    if (d > 0.5) d = 1 - d;
    return Math.max(0, 1 - d / (w || 0.07));
  }
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }
  function seg(p, a, b) { return Math.max(0, Math.min(1, (p - a) / (b - a))); }
  function fly(p, x0, y0, x1, y1, t0, t1, bulge) {
    var k = seg(p, t0, t1);
    return { x: lerp(x0, x1, k), y: lerp(y0, y1, k) - (bulge || 0) * Math.sin(k * Math.PI) };
  }

  var SCENES = {
    N01: function (ctx, p) {
      var pts = [[18, 25], [46, 15], [74, 25]];
      var hits = [0.10, 0.22, 0.34], fx = [0.58, 0.72, 0.86], on = p >= 0.46;
      for (var i = 0; i < 3; i++) {
        bumper(ctx, pts[i][0], pts[i][1], 7.5, Math.max(pulse(p, hits[i], 0.06), on ? pulse(p, fx[i], 0.06) : 0), on ? PAL.gold : PAL.mint, 'ABC'.charAt(i));
      }
      var pos = p < 0.10 ? fly(p, 46, 56, 18, 32, 0, 0.10, 6)
        : p < 0.22 ? fly(p, 18, 32, 46, 22, 0.10, 0.22, 6)
        : p < 0.34 ? fly(p, 46, 22, 74, 32, 0.22, 0.34, 6)
        : p < 0.58 ? fly(p, 74, 32, 18, 32, 0.34, 0.58, 12)
        : p < 0.72 ? fly(p, 18, 32, 46, 22, 0.58, 0.72, 6)
        : fly(p, 46, 22, 46, 54, 0.72, 1, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (on && p > 0.56) tag(ctx, '+40%', 46, 48, PAL.gold, 7);
    },
    N02: function (ctx, p) {
      var tx = [18, 46, 74];
      target(ctx, tx[0], 22, 20, 15, 1, pulse(p, 0.12, 0.07));
      target(ctx, tx[1], 22, 20, 15, 2, pulse(p, 0.28, 0.07));
      target(ctx, tx[2], 22, 20, 15, 3, pulse(p, 0.78, 0.07), { gold: p >= 0.46 });
      if (p >= 0.46 && p < 0.80) ringPulse(ctx, tx[2], 22, 12, PAL.gold, 0.8);
      var pos = p < 0.12 ? fly(p, 30, 54, tx[0], 30, 0, 0.12, 4)
        : p < 0.28 ? fly(p, tx[0], 30, tx[1], 30, 0.12, 0.28, 8)
        : p < 0.78 ? fly(p, tx[1], 30, tx[2], 30, 0.28, 0.78, 14)
        : fly(p, tx[2], 30, 46, 56, 0.78, 1, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (p >= 0.78) tag(ctx, '+300', 46, 48, PAL.gold, 8);
    },
    N03: function (ctx, p) {
      var ext = p >= 0.46 ? Math.sin(seg(p, 0.46, 1) * Math.PI) * 10 : 0;
      var lUp = pulse(p, 0.14, 0.08) > 0.2, rUp = pulse(p, 0.30, 0.08) > 0.2;
      flipper(ctx, 14, 52, lUp ? -0.55 : 0.4, 15 + ext, lUp, ext > 2);
      flipper(ctx, 78, 52, rUp ? Math.PI + 0.55 : Math.PI - 0.4, 15 + ext, rUp, ext > 2);
      var pos = fly(p, 46, 16, 46, 46, 0, 1, 4);
      ball(ctx, pos.x, pos.y, 3.8);
      if (ext > 2) tag(ctx, '6s', 46, 16, PAL.mint, 7);
    },
    N04: function (ctx, p) {
      /* v2.1.5: 수동 조건(같은 공으로 좌→우 플리퍼 받기) → 스테이지당 1회 자동 구제 (S16 자동 구제와 구분) */
      var lUp = p > 0.10 && p < 0.22, rUp = p > 0.28 && p < 0.40;
      flipper(ctx, 14, 50, lUp ? -0.55 : 0.4, 16, lUp, false);
      flipper(ctx, 78, 50, rUp ? Math.PI + 0.55 : Math.PI - 0.4, 16, rUp, false);
      var saved = p >= 0.58;
      ringPulse(ctx, 46, 64, 14, PAL.mint, saved ? 0.8 : 0.25);
      var pos = p < 0.22 ? fly(p, 26, 22, 24, 48, 0, 0.22, 0)
        : p < 0.40 ? fly(p, 24, 48, 68, 48, 0.22, 0.40, -14)
        : p < 0.62 ? fly(p, 68, 48, 46, 64, 0.40, 0.62, 0)
        : fly(p, 46, 64, 46, 18, 0.62, 1, -8);
      ball(ctx, pos.x, pos.y, 3.8);
      if (!saved) tag(ctx, 'L→R 수동', 46, 20, PAL.mint, 6.5);
      else if (p < 0.90) tag(ctx, 'SAVE 1회', 46, 32, PAL.mint, 7.5);
    },
    N05: function (ctx, p) {
      bumper(ctx, 16, 20, 6.5, pulse(p, 0.08, 0.06), PAL.mint, '');
      target(ctx, 44, 24, 18, 13, 2, pulse(p, 0.19, 0.06));
      sling(ctx, 56, 38, 76, 46, pulse(p, 0.30, 0.06));
      target(ctx, 70, 18, 18, 13, 1, pulse(p, 0.40, 0.06));
      var pos = p < 0.40 ? fly(p, 22, 54, 70, 26, 0, 0.40, 10) : fly(p, 70, 26, 46, 52, 0.40, 1, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (p >= 0.46) {
        ringPulse(ctx, 46, 42, 6 + seg(p, 0.46, 0.85) * 18, PAL.gold, 1 - seg(p, 0.46, 0.85));
        tag(ctx, '+500', 46, 44, PAL.gold, 8);
      }
    },
    N06: function (ctx, p) {
      var slow = p >= 0.48;
      bumper(ctx, 16, 20, 6.5, pulse(p, 0.10, 0.06), PAL.mint, '');
      target(ctx, 44, 20, 18, 13, 3, pulse(p, 0.22, 0.06));
      sling(ctx, 60, 40, 80, 48, pulse(p, 0.34, 0.06));
      var bp = slow ? { x: 46 + Math.sin(p * 12) * 20, y: 40 + Math.cos(p * 8) * 9 } : fly(p, 26, 52, 70, 44, 0, 0.48, 12);
      var tr = slow ? [{ x: bp.x - 6, y: bp.y }, { x: bp.x - 12, y: bp.y }] : null;
      ball(ctx, bp.x, bp.y, 3.8, tr);
      if (slow) tag(ctx, 'SLOW 4s', 46, 62, PAL.mint, 7);
    },
    N08: function (ctx, p) {
      /* v2.1.5: 타깃 1·2·3 순서 무관 — 3→1→2 순으로 맞혀도 성립 */
      var tx = [18, 46, 74], done = p >= 0.52;
      target(ctx, tx[0], 22, 20, 15, 1, Math.max(pulse(p, 0.24, 0.07), done ? 0.5 : 0), { gold: done });
      target(ctx, tx[1], 22, 20, 15, 2, Math.max(pulse(p, 0.38, 0.07), done ? 0.5 : 0), { gold: done });
      target(ctx, tx[2], 22, 20, 15, 3, Math.max(pulse(p, 0.10, 0.07), done ? 0.5 : 0), { gold: done });
      var pos = p < 0.10 ? fly(p, 46, 54, tx[2], 30, 0, 0.10, 0)
        : p < 0.24 ? fly(p, tx[2], 30, tx[0], 30, 0.10, 0.24, 8)
        : p < 0.38 ? fly(p, tx[0], 30, tx[1], 30, 0.24, 0.38, 6)
        : fly(p, tx[1], 30, 46, 52, 0.38, 1, 0);
      ball(ctx, pos.x, pos.y, 3.6);
      if (done) tag(ctx, '보상 +1', 46, 52, PAL.gold, 7);
      else tag(ctx, '순서 무관', 46, 52, PAL.mint, 7);
    },
    S11: function (ctx, p) {
      /* v2.1.5: L→R→L → 6초 공 2개 멀티볼 · 활성 중 재발동은 공 추가 없이 +300·시간 연장 */
      flipper(ctx, 14, 54, pulse(p, 0.12, 0.07) > 0.2 ? -0.55 : 0.4, 15, false, false);
      flipper(ctx, 78, 54, pulse(p, 0.24, 0.07) > 0.2 ? Math.PI + 0.55 : Math.PI - 0.4, 15, false, false);
      ringPulse(ctx, 46, 32, 10, PAL.mint, p >= 0.46 ? 0.8 : 0.3);
      if (p < 0.46) {
        var a = fly(p, 12, 32, 46, 32, 0, 0.46, 0);
        ball(ctx, a.x, a.y, 4);
        tag(ctx, 'L→R→L', 46, 62, PAL.mint, 6.5);
      } else {
        var k = seg(p, 0.46, 0.94);
        ball(ctx, lerp(46, 78, k), lerp(32, 18, k), 3.8);
        ball(ctx, lerp(46, 78, k), lerp(32, 48, k), 3.8);
        if (k >= 0.72) tag(ctx, '재발동 +300', 46, 62, PAL.gold, 6.5);
        else tag(ctx, 'x2 6s', 46, 62, PAL.mint, 7);
      }
    },
    S13: function (ctx, p) {
      /* v2.1.5: 좁은 청록 충격파 — 다음 범퍼 타격 시 옆 범퍼 2개만 (가상 타격 · 조건 미반영) */
      var A = [18, 32], B = [46, 16], C = [74, 32], trig = p >= 0.56;
      bumper(ctx, A[0], A[1], 7, Math.max(pulse(p, 0.10, 0.06), trig ? pulse(p, 0.64, 0.08) : 0), PAL.mint, 'A');
      bumper(ctx, B[0], B[1], 7.5, Math.max(pulse(p, 0.22, 0.06), pulse(p, 0.56, 0.07)), PAL.mint, 'B');
      bumper(ctx, C[0], C[1], 7, Math.max(pulse(p, 0.34, 0.06), trig ? pulse(p, 0.64, 0.08) : 0), PAL.mint, 'C');
      var pos = p < 0.56 ? fly(p, 46, 56, B[0], B[1] + 8, 0, 0.56, 8) : fly(p, B[0], B[1] + 8, 46, 56, 0.56, 1, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (trig && p < 0.86) {
        ctx.strokeStyle = PAL.mint; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(A[0], A[1]); ctx.moveTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.stroke();
        tag(ctx, '좁게 2', 46, 44, PAL.mint, 6.5);
      } else if (!trig) tag(ctx, 'A·B·C', 46, 44, PAL.mint, 6.5);
    },
    S14: function (ctx, p) {
      bumper(ctx, 16, 18, 6.5, pulse(p, 0.08, 0.05), PAL.mint, '');
      target(ctx, 46, 18, 18, 13, 1, pulse(p, 0.20, 0.05));
      sling(ctx, 60, 34, 78, 42, pulse(p, 0.32, 0.05));
      var shieldOn = p >= 0.48;
      if (shieldOn) bumper(ctx, 46, 58, 7.5, pulse(p, 0.66, 0.08), PAL.mint, 'G');
      var pos = p < 0.66 ? fly(p, 46, 26, 46, 50, 0, 0.66, 0) : fly(p, 46, 50, 46, 16, 0.66, 1, -6);
      ball(ctx, pos.x, pos.y, 3.8);
      if (shieldOn) tag(ctx, '30s', 74, 62, PAL.mint, 7);
    },
    S16: function (ctx, p) {
      var charged = p < 0.54;
      bumper(ctx, 46, 60, 6.5, charged ? 0.6 : 0, charged ? PAL.gold : PAL.slate, '');
      var pos = p < 0.44 ? fly(p, 46, 10, 46, 56, 0, 0.44, 0) : fly(p, 46, 56, 46, 12, 0.44, 0.92, -6);
      ball(ctx, pos.x, pos.y, 3.8);
      tag(ctx, charged ? 'SAVE!' : 'USED', 46, 34, charged ? PAL.gold : PAL.slate, 7);
    },
    S17: function (ctx, p) {
      target(ctx, 18, 24, 18, 14, 1, 0, { dim: true });
      var marked = p >= 0.46 && p < 0.84;
      target(ctx, 46, 24, 21, 16, 2, Math.max(pulse(p, 0.14, 0.06), pulse(p, 0.34, 0.06), pulse(p, 0.80, 0.07)), { gold: marked });
      target(ctx, 74, 24, 18, 14, 3, 0, { dim: true });
      if (marked) tag(ctx, 'BOUNTY', 46, 10, PAL.gold, 6.5);
      var pos = p < 0.34 ? fly(p, 28, 54, 46, 32, 0, 0.34, 8) : fly(p, 46, 32, 46, 54, 0.34, 1, 0);
      ball(ctx, pos.x, pos.y, 3.8);
      if (p >= 0.80) tag(ctx, '+1200', 46, 50, PAL.gold, 7);
    },
    R19: function (ctx, p) {
      /* v2.1.5: 순수 3분열 멀티볼 + 점수 +30% (프리즘 빔 없음 — L27과 구분) */
      target(ctx, 46, 18, 20, 14, 1, pulse(p, 0.38, 0.07), { gold: p >= 0.46 });
      if (p < 0.46) {
        ball(ctx, 46, lerp(54, 26, seg(p, 0, 0.46)), 3.8);
        tag(ctx, 'L→R→L', 46, 62, PAL.gold, 6.5);
      } else {
        var k = seg(p, 0.46, 0.92);
        ball(ctx, lerp(46, 18, k), lerp(26, 50, k), 3.6);
        ball(ctx, lerp(46, 46, k), lerp(26, 54, k), 3.6);
        ball(ctx, lerp(46, 74, k), lerp(26, 50, k), 3.6);
        tag(ctx, '3분열 +30%', 46, 38, PAL.gold, 6.5);
      }
    },
    R20: function (ctx, p) {
      /* v2.1.5: 넓은 주황 폭발 링 — 다른 범퍼 + 옆 타깃까지 (S13 좁은 청록과 범위·색 구분) */
      var A = [18, 22], B = [46, 18], C = [74, 22], blast = p >= 0.56;
      bumper(ctx, A[0], A[1], 7, blast ? 0.8 : 0, PAL.amber, 'A');
      bumper(ctx, B[0], B[1], 7.5, Math.max(pulse(p, 0.24, 0.06), blast ? 0.9 : 0), PAL.amber, 'B');
      bumper(ctx, C[0], C[1], 7, blast ? 0.8 : 0, PAL.amber, 'C');
      target(ctx, 26, 46, 20, 13, 1, blast ? 0.7 : 0, { gold: blast });
      target(ctx, 66, 46, 20, 13, 2, blast ? 0.7 : 0, { gold: blast });
      if (blast) {
        ringPulse(ctx, 46, 24, 10 + seg(p, 0.56, 0.95) * 34, PAL.amber, 1 - seg(p, 0.56, 0.95));
        tag(ctx, '넓게', 46, 62, PAL.amber, 7);
      } else tag(ctx, 'A·B·C', 46, 62, PAL.amber, 6.5);
      ball(ctx, 46, 58, 3.6);
    },
    R21: function (ctx, p) {
      var tx = [18, 46, 74], done = p >= 0.50;
      for (var i = 0; i < 3; i++) target(ctx, tx[i], 22, 20, 15, i + 1, pulse(p, 0.14 + i * 0.12, 0.06), { gold: done });
      ctx.strokeStyle = PAL.gold; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(28, 22); ctx.lineTo(36, 22); ctx.moveTo(56, 22); ctx.lineTo(64, 22); ctx.stroke();
      var pos = fly(p, 18, 30, 74, 30, 0, 0.45, 6);
      ball(ctx, pos.x, pos.y, 3.8);
      if (done) tag(ctx, '+2500 x3', 46, 50, PAL.gold, 7);
    },
    L26: function (ctx, p) {
      /* v2.1.5: 방사형 보라 전격 다단 연쇄 (+1.5배) */
      var on = p >= 0.48;
      var nodes = [[18, 20], [74, 20], [46, 36], [26, 52], [66, 52]];
      bumper(ctx, 18, 20, 6.5, pulse(p, 0.12, 0.06), PAL.violet, 'A');
      bumper(ctx, 74, 20, 6.5, pulse(p, 0.24, 0.06), PAL.violet, 'B');
      bumper(ctx, 46, 36, 7, on ? pulse(p, 0.72, 0.10) : 0, PAL.violet, 'R');
      target(ctx, 26, 52, 18, 12, 1, pulse(p, 0.34, 0.06));
      target(ctx, 66, 52, 18, 12, 2, pulse(p, 0.44, 0.06));
      if (on) {
        var k = seg(p, 0.48, 0.86);
        ctx.strokeStyle = PAL.violet; ctx.lineWidth = 1.4;
        for (var i = 0; i < 4; i++) {
          var nd = nodes[i], jx = (i % 2 ? 2.2 : -2.2);
          ctx.beginPath(); ctx.moveTo(46, 36);
          ctx.lineTo((46 + nd[0]) / 2 + jx, (36 + nd[1]) / 2 - jx);
          ctx.lineTo(nd[0], nd[1]); ctx.stroke();
        }
        ringPulse(ctx, 46, 36, 6 + k * 20, PAL.violet, 1 - k * 0.7);
        tag(ctx, '방사형 ×1.5', 46, 63, PAL.violet, 6.5);
      } else tag(ctx, 'B2·T2', 46, 63, PAL.violet, 6.5);
      ball(ctx, 46, 14, 3.6);
    },
    L27: function (ctx, p) {
      /* v2.1.5: 3분열 멀티볼 + 프리즘 빔 추가 타격 (보스 약점이면 HP −2) */
      target(ctx, 46, 16, 22, 13, 1, pulse(p, 0.36, 0.07), { boss: true });
      bumper(ctx, 20, 40, 7, pulse(p, 0.64, 0.08), PAL.gold, 'A');
      if (p >= 0.30) {
        var k = seg(p, 0.30, 0.80);
        ball(ctx, lerp(46, 14, k), lerp(54, 42, k), 3.4);
        ball(ctx, 46, lerp(54, 56, k), 3.4);
        ball(ctx, lerp(46, 78, k), lerp(54, 42, k), 3.4);
        tag(ctx, '3분열', 46, 66, PAL.mint, 6.5);
      } else {
        ball(ctx, 46, 56, 3.8);
        tag(ctx, 'L→R→L→R', 46, 66, PAL.gold, 6);
      }
      if (p >= 0.56) {
        var g = ctx.createLinearGradient(20, 40, 46, 16);
        g.addColorStop(0, PAL.coral); g.addColorStop(0.5, PAL.gold); g.addColorStop(1, PAL.mint);
        ctx.strokeStyle = g; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(20, 40); ctx.lineTo(46, 16); ctx.stroke();
        tag(ctx, 'HP -2', 72, 36, PAL.coral, 7);
      }
    }
  };

  var items = [], rafId = 0;
  function getDpr() { return Math.min((root.devicePixelRatio || 1), MAX_DPR); }
  function prepare(cv) {
    var dpr = getDpr(), pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    var ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    return { ctx: ctx, dpr: dpr };
  }
  function drawEffect(ctx, id, p) {
    p = p - Math.floor(p || 0);
    ctx.imageSmoothingEnabled = false;
    clear(ctx);
    var fn = SCENES[id];
    if (fn) fn(ctx, p);
  }
  function tick(ts) {
    rafId = 0;
    if (!items.length) return;
    var phase = ((ts || 0) % LOOP_MS) / LOOP_MS;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (!it.cv || !it.cv.isConnected) { items.splice(i, 1); continue; }
      it.ctx.setTransform(it.dpr, 0, 0, it.dpr, 0, 0);
      drawEffect(it.ctx, it.id, phase);
    }
    if (items.length) rafId = root.requestAnimationFrame(tick);
  }
  function stopAll() {
    items.length = 0;
    if (rafId && root.cancelAnimationFrame) root.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function start(container) {
    stopAll();
    if (!container || !container.querySelectorAll) return 0;
    var cvs = container.querySelectorAll('canvas.miniCv');
    for (var i = 0; i < cvs.length; i++) {
      var pr = prepare(cvs[i]);
      if (!pr) continue;
      var entry = { cv: cvs[i], ctx: pr.ctx, dpr: pr.dpr, id: cvs[i].getAttribute('data-id') || '' };
      items.push(entry);
      pr.ctx.setTransform(pr.dpr, 0, 0, pr.dpr, 0, 0);
      drawEffect(pr.ctx, entry.id, 0);
    }
    if (items.length) rafId = root.requestAnimationFrame(tick);
    return items.length;
  }

  /* v2.1.3 호환 래퍼 — 기존 ui.js/bench.js/검증 스크립트가 쓰던 얇은 메서드만 유지.
   *  · start/stopAll 은 위 Canvas 2D 17종 애니메이션(2.1초 루프) 그대로.
   *  · drawOnCanvas(ctx, cv, id, phase, state) → drawEffect(ctx, id, phase) 위임(구 시그니처 호환). */
  function drawOnCanvas(ctx, cv, id, phase, state) { drawEffect(ctx, id, phase || 0); }
  function sheetState() { return 0; }      // 스프라이트 시트 제거(miniloop17.webp 삭제) — 사용 안 함
  function layoutFor() { return { x: 0, y: 0, w: W, h: H }; }
  root.PinballMiniCards = {
    MAX_DPR: MAX_DPR, LOOP_MS: LOOP_MS, W: W, H: H, ASPECT: W / H,
    SCENES: SCENES, drawEffect: drawEffect, start: start, stopAll: stopAll,
    drawOnCanvas: drawOnCanvas, activeCount: function () { return items.length; },
    isRunning: function () { return !!rafId; }, getDpr: getDpr,
    sheetState: sheetState, layoutFor: layoutFor
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);