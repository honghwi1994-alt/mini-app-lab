/* ============================================================================
 * minicards.js — v1.5.2 보상/일시정지 카드용 미니 캔버스 애니메이션
 * ----------------------------------------------------------------------------
 *  · 이펙트 17종: 92×72px Canvas 2D, 1.5초 루프 (외부 이미지/영상 없음)
 *  · 17종 전부 { trigger, effect, showTrigger } 트리거 → 이펙트 2박자 구조(LOOPS)
 *      - showTrigger:true  → 1박자 트리거 연출(TRIGGER_BEAT) → 2박자 이펙트 연출
 *      - showTrigger:false → 자동/단순 발동형: 트리거 숨기고 이펙트만 연출
 *  · 시설 강화 2종: '전 → 후' 비교 정적 그림
 *  · dpr 상한 1.5 · 화면(보상/일시정지)이 닫히면 stopAll() 로 rAF 루프 즉시 정지
 * ========================================================================== */
(function (root) {
  'use strict';

  var MAX_DPR = 1.5;
  var LOOP_MS = 1500;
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
  function ball(ctx, x, y, r, col) {
    ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56,189,248,0.20)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col || '#f8fafc'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(186,230,253,0.95)'; ctx.stroke();
  }
  function bumper(ctx, x, y, r, flash, col) {
    col = col || '#f472b6';
    glow(ctx, x, y, r + 12, 'rgba(244,114,182,0.55)', 0.25 + 0.6 * flash);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.3 ? 'rgba(254,240,138,0.85)' : '#3b1240'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = flash > 0.3 ? '#fef9c3' : col; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r - 3.5, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
  }
  function target(ctx, x, y, w, h, num, flash, kind) {
    var isBoss = kind === 'boss';
    var stroke = isBoss ? '#f87171' : '#c084fc';
    var fill = isBoss ? '#450a0a' : '#2a1145';
    if (flash > 0.3) { fill = '#fef08a'; stroke = '#fef9c3'; }
    glow(ctx, x, y, 14, isBoss ? 'rgba(248,113,113,0.6)' : 'rgba(192,132,252,0.6)', 0.18 + 0.55 * flash);
    rr(ctx, x - w / 2, y - h / 2, w, h, 4);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = stroke; ctx.stroke();
    if (num != null) {
      ctx.fillStyle = flash > 0.3 ? '#2a1145' : '#f5d0fe';
      ctx.font = '900 8px "JetBrains Mono", ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(num), x, y + 0.5);
    }
  }
  function sparkLine(ctx, x0, y0, x1, y1, color, alpha, seed) {
    if (alpha <= 0) return;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0);
    var n = 4, dx = x1 - x0, dy = y1 - y0, nx = -dy, ny = dx, len = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= len; ny /= len;
    for (var i = 1; i < n; i++) {
      var k = i / n, j = ((i + (seed || 0)) % 2 ? 1 : -1) * 3.2;
      ctx.lineTo(x0 + dx * k + nx * j, y0 + dy * k + ny * j);
    }
    ctx.lineTo(x1, y1); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function label(ctx, txt, x, y, col, size) {
    ctx.fillStyle = col || '#fde047';
    ctx.font = '900 ' + (size || 10) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, x, y);
  }
  function pulse(phase, t0, width) {
    var d = phase - t0;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    var v = Math.abs(d) / (width || 0.08);
    return Math.max(0, 1 - v);
  }
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }

  /* ── v1.5.2 17종 트리거 → 이펙트 2박자 데이터 구조 ─────────────────── *
   *  effects.js EFFECTS 정의(trigger/effect/showTrigger)를 그대로 구독해
   *  17종 전부 같은 { trigger, effect, showTrigger } 형태로 통일한다. */
  var LOOPS = (function () {
    var out = {}, E = root.PinballEffects, list = (E && E.EFFECTS) ? E.EFFECTS : [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      out[d.id] = { trigger: d.trigger, effect: d.effect, showTrigger: !!d.showTrigger };
    }
    return out;
  })();
  var TRIGGER_BEAT = 0.38;                // 1.5초 루프 중 트리거 연출 구간 비율
  var TRIG_GROUP = {
    N01: 'bumper', S13: 'bumper', R20: 'bumper',
    L26: 'mix',
    N02: 'target', N08: 'target', S17: 'target', R21: 'target',
    N03: 'flip', N04: 'flip', S11: 'flip', R19: 'flip', L27: 'flip',
    N05: 'hit', N06: 'hit', S14: 'hit'
  };
  var FLIP_SEQ = { N03: 'LR', N04: 'LR', S11: 'LRL', R19: 'LRL', L27: 'LRLR' };
  var HIT_COUNT = { N05: 4, N06: 3, S14: 5 };

  /* 1박자: 트리거(플레이어가 달성해야 하는 조건)를 아이콘 점등으로 보여 준다. */
  function drawTriggerBeat(ctx, id, q) {
    clear(ctx);
    q = clamp01(q);
    var grp = TRIG_GROUP[id] || 'hit';
    var i, lit;
    if (grp === 'flip') {
      var seq = FLIP_SEQ[id] || 'LR';
      var idx = Math.min(seq.length - 1, Math.floor(q * seq.length));
      var act = seq.charAt(idx);
      for (i = 0; i < 2; i++) {
        var side = i === 0 ? 'L' : 'R';
        var on = side === act;
        var ox = side === 'L' ? 16 : 76, oy = 54;
        var ang = side === 'L' ? -0.55 : Math.PI + 0.55;
        if (on) glow(ctx, ox + Math.cos(ang) * 12, oy + Math.sin(ang) * 12, 16, 'rgba(253,224,71,0.9)', 0.5);
        ctx.lineCap = 'round';
        ctx.strokeStyle = on ? '#fde047' : 'rgba(148,163,184,0.55)'; ctx.lineWidth = on ? 6 : 4.5;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang) * 20, oy + Math.sin(ang) * 20); ctx.stroke();
        ctx.beginPath(); ctx.arc(ox, oy, 3.5, 0, Math.PI * 2); ctx.fillStyle = on ? '#fef08a' : '#64748b'; ctx.fill();
      }
      ball(ctx, 46, 22 + 6 * Math.sin(q * Math.PI * 2), 3.6);
      label(ctx, '트리거', 46, 66, '#7dd3fc', 8);
      return;
    }
    if (grp === 'bumper') {
      var bx = [22, 46, 70], by = [28, 20, 28];
      var stepB = Math.min(2, Math.floor(q * 3));
      for (i = 0; i < 3; i++) bumper(ctx, bx[i], by[i], 8, i <= stepB ? 0.9 : 0, i === stepB ? '#fbbf24' : '#f472b6');
      label(ctx, '트리거', 46, 64, '#7dd3fc', 8);
      return;
    }
    if (grp === 'target') {
      var tx = [20, 46, 72];
      var stepT = Math.min(2, Math.floor(q * 3));
      for (i = 0; i < 3; i++) target(ctx, tx[i], 24, 20, 16, i + 1, i <= stepT ? 0.9 : 0);
      label(ctx, '트리거', 46, 64, '#7dd3fc', 8);
      return;
    }
    if (grp === 'mix') {
      var stepM = Math.min(3, Math.floor(q * 4));
      bumper(ctx, 20, 26, 8, stepM === 0 ? 0.9 : 0);
      target(ctx, 46, 22, 18, 14, null, stepM === 1 ? 0.9 : 0);
      bumper(ctx, 72, 26, 8, stepM === 2 ? 0.9 : 0);
      target(ctx, 46, 46, 18, 14, null, stepM === 3 ? 0.9 : 0);
      label(ctx, '트리거', 46, 66, '#7dd3fc', 8);
      return;
    }
    // hit: 범퍼·타깃·막대를 정해진 횟수만큼 차례로 맞힌다
    var need = HIT_COUNT[id] || 3;
    var stepH = Math.min(need - 1, Math.floor(q * need));
    for (i = 0; i < need; i++) {
      var hx = need === 5 ? 12 + i * 17 : (need === 4 ? 16 + i * 20 : 18 + i * 28);
      lit = i <= stepH;
      ctx.beginPath(); ctx.arc(hx, 30, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#fde047' : '#1e293b'; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = lit ? '#fef9c3' : '#64748b'; ctx.stroke();
    }
    label(ctx, '트리거', 46, 64, '#7dd3fc', 8);
  }

  /* ── 이펙트 17종 프레임 ─────────────────────────────────────────── */
  /* v1.5.2: 2박자 래퍼 — showTrigger:true 는 트리거 연출(TRIGGER_BEAT) 후 이펙트 연출,
   *  showTrigger:false(S16 라스트 찬스)는 트리거 없이 이펙트만 전체 루프에 보여 준다. */
  function drawEffect(ctx, id, p) {
    p = p == null ? 0 : p;
    p = p - Math.floor(p);
    var lp = LOOPS[id];
    if (lp && lp.showTrigger) {
      if (p < TRIGGER_BEAT) { drawTriggerBeat(ctx, id, p / TRIGGER_BEAT); return; }
      p = (p - TRIGGER_BEAT) / (1 - TRIGGER_BEAT);
    }
    drawEffectFrame(ctx, id, p);
  }
  function drawEffectFrame(ctx, id, p) {
    clear(ctx);
    switch (id) {
      case 'N01': {   // 범퍼 리듬: 범퍼 3개를 리듬 있게 연속 타격 → +40%
        var bx = [22, 50, 72], by = [24, 14, 30], ts = [0.08, 0.34, 0.60];
        for (var i = 0; i < 3; i++) bumper(ctx, bx[i], by[i], 8, pulse(p, ts[i], 0.09));
        var h = p < 0.08 ? lerp(40, bk(bx[0]), p / 0.08) : 0;
        var px = 44, py = 52;
        if (p >= 0.08 && p < 0.34) { var k1 = seg(p, 0.08, 0.34); px = lerp(bx[0], bx[1], k1); py = lerp(by[0], by[1], k1) + 30 * Math.sin(k1 * Math.PI); }
        else if (p >= 0.34 && p < 0.60) { var k2 = seg(p, 0.34, 0.60); px = lerp(bx[1], bx[2], k2); py = lerp(by[1], by[2], k2) + 28 * Math.sin(k2 * Math.PI); }
        else if (p >= 0.60) { var k3 = seg(p, 0.60, 0.9); px = lerp(bx[2], 46, k3); py = lerp(by[2], 54, k3); }
        ball(ctx, px, py, 4.5);
        if (p > 0.64) label(ctx, '+40%', 46, 54, '#fde047', 11);
        break;
      }
      case 'N02': {   // 타깃 워밍업: 타깃 2개를 차례로 맞히고 +300
        var f1 = pulse(p, 0.16, 0.09), f2 = pulse(p, 0.5, 0.09);
        target(ctx, 26, 22, 22, 16, 1, f1); target(ctx, 64, 22, 22, 16, 2, f2);
        var x2, y2;
        if (p < 0.16) { var a1 = seg(p, 0.02, 0.16); x2 = lerp(46, 26, a1); y2 = lerp(52, 24, a1); }
        else if (p < 0.5) { var a2 = seg(p, 0.16, 0.5); x2 = lerp(26, 64, a2); y2 = 24 + 26 * Math.sin(a2 * Math.PI); }
        else { var a3 = seg(p, 0.5, 0.9); x2 = lerp(64, 46, a3); y2 = lerp(24, 54, a3); }
        ball(ctx, x2, y2, 4.2);
        if (p > 0.56) label(ctx, '+300', 46, 58, '#fde047', 11);
        break;
      }
      case 'N03': {   // 와이드 플리퍼: 플리퍼가 길어짐
        var grow = p < 0.18 ? 0 : (p < 0.42 ? seg(p, 0.18, 0.42) : (p < 0.86 ? 1 : 1 - seg(p, 0.86, 1)));
        var len = 22 + 18 * grow;
        var ang = -0.35 - (p > 0.55 && p < 0.8 ? Math.sin(seg(p, 0.55, 0.8) * Math.PI) * 0.55 : 0);
        var ox = 12, oy = 58;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4,8,16,0.9)'; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang) * len, oy + Math.sin(ang) * len); ctx.stroke();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 6.5;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang) * len, oy + Math.sin(ang) * len); ctx.stroke();
        ctx.beginPath(); ctx.arc(ox, oy, 4, 0, Math.PI * 2); ctx.fillStyle = '#fef08a'; ctx.fill();
        if (grow > 0.5) {
          ctx.strokeStyle = 'rgba(253,224,71,0.55)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(ox, oy, len + 3, ang - 0.5, ang + 0.5); ctx.stroke();
        }
        if (p > 0.45 && p < 0.8) label(ctx, '↔', 52, 14, '#fef08a', 12);
        break;
      }
      case 'N04': {   // 더블 디펜스: 공 빠짐 → 1번 살려 냄 (초록 반사)
        var dn = seg(p, 0.02, 0.42), up = seg(p, 0.42, 0.9);
        var y4 = p < 0.42 ? lerp(8, 60, dn) : lerp(60, 16, up);
        var x4 = 46 + (p >= 0.42 ? 10 * Math.sin(up * Math.PI) : 0);
        // 아래 구멍
        ctx.fillStyle = 'rgba(248,113,113,0.25)'; ctx.fillRect(28, 64, 36, 5);
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(28, 64); ctx.lineTo(64, 64); ctx.stroke();
        var fl = pulse(p, 0.44, 0.1);
        glow(ctx, 46, 62, 20, 'rgba(110,231,183,0.9)', 0.25 + 0.6 * fl);
        ctx.beginPath(); ctx.arc(46, 62, 16 + 4 * fl, Math.PI, Math.PI * 2);
        ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 2.4; ctx.stroke();
        ball(ctx, x4, y4, 4.4);
        if (p > 0.5) label(ctx, '1회', 46, 66, '#6ee7b7', 8);
        break;
      }
      case 'N05': {   // 콤보 체인지: 4번 맞히면 바로 +500
        var ts5 = [0.06, 0.20, 0.34, 0.48], xs5 = [16, 36, 56, 76], ys5 = [26, 20, 20, 26];
        for (var j = 0; j < 4; j++) {
          var f = pulse(p, ts5[j], 0.07);
          ctx.beginPath(); ctx.arc(xs5[j], ys5[j], 7, 0, Math.PI * 2);
          ctx.fillStyle = f > 0.3 ? '#fde047' : '#1e293b'; ctx.fill();
          ctx.lineWidth = 1.6; ctx.strokeStyle = f > 0.3 ? '#fef9c3' : '#64748b'; ctx.stroke();
        }
        var bxp = 10, byp = 48;
        if (p < 0.48) {
          var j2 = Math.min(3, Math.floor(p / 0.14)), kk = (p % 0.14) / 0.14;
          bxp = lerp(j2 === 0 ? 8 : xs5[j2 - 1], xs5[j2], kk);
          byp = lerp(j2 === 0 ? 44 : ys5[j2 - 1], ys5[j2], kk) + 16 * Math.sin(kk * Math.PI);
        } else { var k5 = seg(p, 0.48, 0.8); bxp = lerp(76, 46, k5); byp = lerp(26, 50, k5); }
        ball(ctx, bxp, byp, 4);
        if (p > 0.52) label(ctx, '+500', 46, 48, '#fde047', 13);
        break;
      }
      case 'N06': {   // 슬로우 필드: 공이 천천히 + 잔상
        ctx.fillStyle = 'rgba(56,189,248,0.10)'; ctx.fillRect(4, 4, 84, 64);
        ctx.strokeStyle = 'rgba(125,211,252,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(4, 4, 84, 64);
        var xx = 46 + 24 * Math.sin(p * Math.PI * 2);
        var yy = 36 + 10 * Math.sin(p * Math.PI * 4 + 0.6);
        for (var g = 3; g >= 1; g--) {
          var pp = p - g * 0.035;
          var gx = 46 + 24 * Math.sin(pp * Math.PI * 2), gy = 36 + 10 * Math.sin(pp * Math.PI * 4 + 0.6);
          glow(ctx, gx, gy, 9, 'rgba(125,211,252,0.8)', 0.10 * (4 - g));
        }
        ball(ctx, xx, yy, 4.4);
        label(ctx, '−15%', 46, 62, '#7dd3fc', 9);
        break;
      }
      case 'N08': {   // 타깃 수집가: 타깃 1·2·3 모두 맞히면 재화 +1
        var ts8 = [0.06, 0.22, 0.38];
        target(ctx, 20, 24, 20, 16, 1, pulse(p, ts8[0], 0.08));
        target(ctx, 46, 24, 20, 16, 2, pulse(p, ts8[1], 0.08));
        target(ctx, 72, 24, 20, 16, 3, pulse(p, ts8[2], 0.08));
        var x8, y8;
        if (p < 0.38) { var i8 = Math.min(2, Math.floor(p / 0.16)), k8 = (p % 0.16) / 0.16; x8 = lerp(i8 === 0 ? 46 : [20, 46][i8 - 1], [20, 46, 72][i8], k8); y8 = lerp(52, 28, Math.abs(Math.sin(k8 * Math.PI)) + 0.2) ; y8 = 52 - 24 * Math.sin(k8 * Math.PI); }
        else { var k9 = seg(p, 0.38, 0.8); x8 = lerp(72, 46, k9); y8 = lerp(24, 52, k9); }
        ball(ctx, x8, y8, 4);
        if (p > 0.55) {
          ctx.beginPath(); ctx.arc(46, 50, 9, 0, Math.PI * 2); ctx.fillStyle = '#fbbf24'; ctx.fill();
          ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 1.4; ctx.stroke();
          label(ctx, '+1', 46, 50.5, '#2b1a04', 8);
        }
        break;
      }
      case 'S11': {   // 분열 캡슐: 공 1개 → 2개
        var sp = seg(p, 0.28, 0.7);
        if (p < 0.28) ball(ctx, 46, 40, 5, '#f8fafc');
        else {
          var a11 = sp;
          ball(ctx, lerp(46, 24, a11), lerp(40, 20, a11), 4.6, '#f8fafc');
          ball(ctx, lerp(46, 68, a11), lerp(40, 52, a11), 4.6, '#bae6fd');
          glow(ctx, 46, 40, 18, 'rgba(125,211,252,0.9)', pulse(p, 0.28, 0.12) * 0.8);
        }
        label(ctx, '×2', 46, 64, '#7dd3fc', 9);
        break;
      }
      case 'S13': {   // 충격파 코일: 범퍼 → 옆 범퍼 2개 번개
        var h1 = pulse(p, 0.14, 0.09);
        var e1 = pulse(p, 0.30, 0.12), e2 = pulse(p, 0.40, 0.12);
        var la = p > 0.16 && p < 0.5 ? 1 : 0;
        sparkLine(ctx, 26, 42, 62, 20, '#67e8f9', la, 1);
        sparkLine(ctx, 26, 42, 66, 52, '#67e8f9', p > 0.24 && p < 0.56 ? 1 : 0, 2);
        bumper(ctx, 26, 42, 10, h1);
        bumper(ctx, 66, 18, 9, e1, '#f472b6');
        bumper(ctx, 70, 52, 9, e2, '#f472b6');
        ball(ctx, lerp(8, 20, seg(p, 0, 0.14)), lerp(58, 46, seg(p, 0, 0.14)), 4);
        break;
      }
      case 'S14': {   // 세이프티 범퍼: 아래 구멍 앞 안전 범퍼 등장
        var sp14 = seg(p, 0.12, 0.34);
        var hit14 = pulse(p, 0.54, 0.09);
        ctx.fillStyle = 'rgba(248,113,113,0.22)'; ctx.fillRect(34, 64, 24, 5);
        if (sp14 > 0) {
          var r14 = 11 * sp14;
          glow(ctx, 46, 58, 20, 'rgba(110,231,183,0.9)', 0.2 + 0.6 * hit14);
          ctx.beginPath(); ctx.arc(46, 58, r14, 0, Math.PI * 2);
          ctx.fillStyle = hit14 > 0.3 ? '#a7f3d0' : '#0f3b2e'; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = '#6ee7b7'; ctx.stroke();
          if (sp14 > 0.7) label(ctx, '▲', 46, 58.5, '#a7f3d0', 8);
        }
        var y14 = p < 0.54 ? lerp(8, 44, seg(p, 0, 0.54)) : lerp(48, 14, seg(p, 0.56, 0.95));
        ball(ctx, 46, y14, 4.4);
        break;
      }
      case 'S16': {   // 라스트 찬스: 첫 번째 공 빠짐 1번 자동 구출 (금빛)
        var yy16 = p < 0.44 ? lerp(8, 60, seg(p, 0.02, 0.44)) : lerp(60, 12, seg(p, 0.46, 0.9));
        var fl16 = pulse(p, 0.46, 0.1);
        ctx.fillStyle = 'rgba(248,113,113,0.25)'; ctx.fillRect(30, 65, 32, 4);
        glow(ctx, 46, 62, 20, 'rgba(253,224,71,0.9)', 0.25 + 0.65 * fl16);
        ctx.beginPath(); ctx.arc(46, 62, 15 + 3 * fl16, Math.PI, Math.PI * 2);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6; ctx.stroke();
        ball(ctx, 46, yy16, 4.4, '#fef9c3');
        if (p > 0.5) label(ctx, '1회', 46, 68, '#fde047', 7.5);
        break;
      }
      case 'S17': {   // 현상금 타깃: 타깃에 현상금 → +1,200
        var fl17 = pulse(p, 0.34, 0.09);
        glow(ctx, 46, 32, 22, 'rgba(253,224,71,0.8)', 0.18 + 0.5 * fl17);
        rr(ctx, 32, 20, 28, 24, 5);
        ctx.fillStyle = fl17 > 0.3 ? '#fef08a' : '#3b2a08'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
        label(ctx, '₩', 46, 32.5, fl17 > 0.3 ? '#2b1a04' : '#fde68a', 13);
        var x17 = p < 0.34 ? lerp(10, 40, seg(p, 0.05, 0.34)) : lerp(52, 46, seg(p, 0.34, 0.7));
        var y17 = p < 0.34 ? lerp(58, 44, seg(p, 0.05, 0.34)) : lerp(44, 54, seg(p, 0.34, 0.7));
        ball(ctx, x17, y17, 4);
        if (p > 0.42) label(ctx, '+1,200', 46, 58, '#fde047', 10);
        break;
      }
      case 'R19': {   // 트리플 멀티볼: 공 1개 → 3개 + +30%
        var sp19 = seg(p, 0.22, 0.66);
        if (p < 0.22) ball(ctx, 46, 42, 5);
        else {
          glow(ctx, 46, 42, 20, 'rgba(192,132,252,0.9)', pulse(p, 0.22, 0.12) * 0.85);
          ball(ctx, lerp(46, 20, sp19), lerp(42, 22, sp19), 4.4);
          ball(ctx, lerp(46, 46, sp19), lerp(42, 14, sp19), 4.4, '#d8b4fe');
          ball(ctx, lerp(46, 72, sp19), lerp(42, 46, sp19), 4.4, '#f5d0fe');
        }
        label(ctx, '×3 · +30%', 46, 63, '#d8b4fe', 9);
        break;
      }
      case 'R20': {   // 연쇄 폭발: 범퍼 → 다른 범퍼 → 옆 타깃 연쇄
        var h20 = pulse(p, 0.10, 0.08), e20a = pulse(p, 0.32, 0.1), e20b = pulse(p, 0.52, 0.1);
        sparkLine(ctx, 22, 42, 58, 20, '#fbbf24', p > 0.12 && p < 0.44 ? 1 : 0, 1);
        sparkLine(ctx, 58, 20, 76, 50, '#fbbf24', p > 0.32 && p < 0.64 ? 1 : 0, 2);
        bumper(ctx, 22, 42, 9, h20);
        bumper(ctx, 58, 20, 8, e20a);
        target(ctx, 76, 52, 18, 14, null, e20b);
        ball(ctx, lerp(6, 16, seg(p, 0, 0.1)), lerp(58, 46, seg(p, 0, 0.1)), 3.8);
        break;
      }
      case 'R21': {   // 잭팟 릴레이: 타깃 1→2→3 → 타깃 ×3
        var ts21 = [0.08, 0.28, 0.48];
        for (var q = 0; q < 3; q++) {
          target(ctx, 18 + q * 28, 26, 22, 18, q + 1, pulse(p, ts21[q], 0.09));
          if (q < 2 && p > ts21[q] + 0.05 && p < ts21[q + 1]) label(ctx, '→', 32 + q * 28, 26, '#fde68a', 9);
        }
        if (p > 0.58) {
          glow(ctx, 46, 52, 22, 'rgba(251,191,36,0.95)', 0.35 + 0.35 * Math.sin(p * 20));
          label(ctx, '×3', 46, 52, '#fde047', 15);
        }
        break;
      }
      case 'L26': {   // 카오스 리액터: 칠 때마다 가까운 장치 추가 발동 + ×1.5
        var hc = pulse(p, 0.12, 0.08), xa = pulse(p, 0.28, 0.1), xb = pulse(p, 0.42, 0.1), xc = pulse(p, 0.56, 0.1);
        sparkLine(ctx, 30, 44, 14, 22, '#f0abfc', p > 0.14 && p < 0.38 ? 1 : 0, 1);
        sparkLine(ctx, 30, 44, 56, 16, '#f0abfc', p > 0.26 && p < 0.5 ? 1 : 0, 2);
        sparkLine(ctx, 30, 44, 76, 44, '#f0abfc', p > 0.4 && p < 0.66 ? 1 : 0, 3);
        bumper(ctx, 30, 44, 9, hc);
        target(ctx, 12, 18, 14, 12, null, xa);
        bumper(ctx, 58, 14, 7, xb);
        target(ctx, 78, 44, 14, 12, null, xc);
        if (p > 0.5) label(ctx, '×1.5', 46, 62, '#f0abfc', 12);
        break;
      }
      case 'L27': {   // 프리즘 멀티볼: 공 3개로 늘어나고, 공이 장치를 치면 가장 가까운 타깃 1개로 불꽃이 이어져 추가 득점
        var cols = ['#f8fafc', '#f0abfc', '#67e8f9'];
        // 장치(범퍼) 하나를 칠 때마다 가장 가까운 타깃 '하나'만 추가 득점으로 연결된다 (줄 1개)
        var hitK = pulse(p, 0.42, 0.1), tgtK = pulse(p, 0.58, 0.16);
        bumper(ctx, 24, 52, 8, hitK, '#fbbf24');
        target(ctx, 50, 16, 20, 14, null, tgtK);
        // 불꽃 연결선: 3줄 동시 레이저가 아니라, 장치 → 가장 가까운 타깃 1개로만 이어지는 한 줄
        sparkLine(ctx, 28, 44, 46, 22, '#fde047', p > 0.44 && p < 0.82 ? 1 : 0, 1);
        var sp27 = seg(p, 0.1, 0.32);
        if (p < 0.1) {
          ball(ctx, 50, 40, 4.4, cols[0]);
        } else {
          // 공 1개 → 3개로 분열
          ball(ctx, lerp(50, 24, sp27), lerp(40, 52, sp27), 4.2, cols[0]);
          ball(ctx, lerp(50, 68, sp27), lerp(40, 44, sp27), 4.2, cols[1]);
          ball(ctx, lerp(50, 78, sp27), lerp(40, 20, sp27), 4.2, cols[2]);
        }
        if (p > 0.6) label(ctx, '+', 62, 44, '#fde047', 14);
        break;
      }
      default: {
        label(ctx, '?', 46, 36, '#94a3b8', 14);
        break;
      }
    }
  }
  function bk(x) { return x; }

  /* ── 시설 강화 2종: 전 → 후 비교 ────────────────────────────────── */
  function drawFacility(ctx, id, p) {
    clear(ctx);
    ctx.strokeStyle = 'rgba(148,163,184,0.55)'; ctx.fillStyle = 'rgba(148,163,184,0.55)';
    ctx.font = '900 9px Pretendard, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (id === 'bumper') {
      // 전: 기본 분홍 범퍼
      bumper(ctx, 20, 30, 12, 0);
      label(ctx, 'A', 20, 30.5, '#fbcfe8', 9);
      // 화살표
      ctx.fillStyle = '#94a3b8'; ctx.font = '900 13px Pretendard, -apple-system, sans-serif';
      ctx.fillText('→', 46, 30);
      // 후: 금빛 테두리 범퍼
      glow(ctx, 70, 30, 22, 'rgba(251,191,36,0.85)', 0.35 + 0.2 * Math.sin((p || 0) * Math.PI * 2));
      ctx.beginPath(); ctx.arc(70, 30, 16, 0, Math.PI * 2);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.2; ctx.stroke();
      bumper(ctx, 70, 30, 12, 0, '#fbbf24');
      label(ctx, 'A', 70, 30.5, '#fef3c7', 9);
      label(ctx, '+30%', 46, 58, '#fde047', 11);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 7.5px Pretendard, -apple-system, sans-serif';
      ctx.fillText('큰 원 범퍼 A·B·C 점수', 46, 66);
    } else {
      // 전: 기본 보라 타깃
      target(ctx, 20, 30, 20, 18, 1, 0);
      ctx.fillStyle = '#94a3b8'; ctx.font = '900 13px Pretendard, -apple-system, sans-serif';
      ctx.fillText('→', 46, 30);
      // 후: 시안 부스터 테두리 타깃
      glow(ctx, 70, 30, 22, 'rgba(34,211,238,0.85)', 0.35 + 0.2 * Math.sin((p || 0) * Math.PI * 2));
      rr(ctx, 57, 18, 26, 24, 6);
      ctx.fillStyle = '#0b3a4a'; ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#22d3ee'; ctx.stroke();
      rr(ctx, 60, 21, 20, 18, 4);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(165,243,252,0.8)'; ctx.stroke();
      label(ctx, '1', 70, 30.5, '#cffafe', 9);
      label(ctx, '+30%', 46, 58, '#67e8f9', 11);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 7.5px Pretendard, -apple-system, sans-serif';
      ctx.fillText('숫자 타깃 1·2·3 점수', 46, 66);
    }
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
      if (it.kind === 'facility') drawFacility(it.ctx, it.id, phase);
      else drawEffect(it.ctx, it.id, phase);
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
      var entry = { cv: cv, ctx: pr.ctx, dpr: pr.dpr, kind: cv.getAttribute('data-kind') || 'effect', id: cv.getAttribute('data-id') || '' };
      items.push(entry);
      pr.ctx.setTransform(pr.dpr, 0, 0, pr.dpr, 0, 0);
      if (entry.kind === 'facility') drawFacility(pr.ctx, entry.id, 0);
      else drawEffect(pr.ctx, entry.id, 0);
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
    TRIGGER_BEAT: TRIGGER_BEAT,
    drawTriggerBeat: drawTriggerBeat,
    drawEffect: drawEffect,
    drawFacility: drawFacility,
    start: start,
    stopAll: stopAll,
    activeCount: function () { return items.length; },
    isRunning: function () { return !!rafId; },
    getDpr: getDpr
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
