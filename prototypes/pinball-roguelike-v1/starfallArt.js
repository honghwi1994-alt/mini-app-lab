/* ============================================================================
 * starfallArt.js — STARFALL GARDEN v2.0 풀아트 PNG 로더 (공 · 플리퍼 · 시설 9프레임 · VFX 12프레임)
 * ----------------------------------------------------------------------------
 *  · 드라이브 원본(starfall-kit)에서 프레임별 투명 PNG 로 추출한 파일을 그대로 로드한다:
 *      art_ball.png / art_flipper.png
 *      art_bumper_lv1~3.png · art_target_lv1~3.png · art_sling_lv1~3.png
 *      art_vfx_bumper_0~3.png · art_vfx_explosion_0~3.png · art_vfx_chaos_0~3.png
 *  · 그림은 render.js 가 물리 좌표(중심 고정)에 그대로 stamp — 충돌체 중심·반지름은 물리가 기준.
 *  · flipper 메타: art_flipper.png 는 256px 폭으로 정규화된 좌향(→) 플리퍼.
 *      피벗(pivotX,pivotY) → 팁(tipX,tipY) 거리를 world (f.len + FLIP_R) 로 매핑한다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var FILES = {
    ball: 'art_ball.webp',
    flipper: 'art_flipper.webp'
  };
  var LEVELS = [1, 2, 3];
  var VFX_N = 4;
  var VFX_KINDS = ['bumper', 'explosion', 'chaos'];

  var IMG = {};           // key → Image
  var loaded = 0, failed = 0, total = 0, started = false, cbs = [];

  function listAll() {
    var out = [];
    for (var k in FILES) out.push([k, FILES[k]]);
    for (var i = 0; i < LEVELS.length; i++) {
      out.push(['bumper' + LEVELS[i], 'art_bumper_lv' + LEVELS[i] + '.webp']);
      out.push(['target' + LEVELS[i], 'art_target_lv' + LEVELS[i] + '.webp']);
      out.push(['sling' + LEVELS[i], 'art_sling_lv' + LEVELS[i] + '.webp']);
    }
    for (var v = 0; v < VFX_KINDS.length; v++) {
      for (var f = 0; f < VFX_N; f++) out.push(['vfx_' + VFX_KINDS[v] + '_' + f, 'art_vfx_' + VFX_KINDS[v] + '_' + f + '.webp']);
    }
    return out;
  }

  function preload(cb) {
    if (started) { if (cb && loaded === total) cb(); return; }
    started = true;
    if (typeof root.Image === 'undefined') return;
    var list = listAll();
    total = list.length;
    for (var i = 0; i < list.length; i++) {
      (function (key, file) {
        var im = new root.Image();
        im.onload = function () {
          IMG[key] = im; loaded++;
          if (loaded + failed === total) { for (var c = 0; c < cbs.length; c++) cbs[c](); cbs = []; if (cb) cb(); }
        };
        im.onerror = function () {
          failed++;
          if (loaded + failed === total) { for (var c = 0; c < cbs.length; c++) cbs[c](); cbs = []; if (cb) cb(); }
        };
        im.src = file;
      })(list[i][0], list[i][1]);
    }
  }
  function onReady(fn) { if (loaded + failed === total && total > 0) fn(); else cbs.push(fn); }
  function ready() { return total > 0 && loaded === total; }
  function state() { return { total: total, loaded: loaded, failed: failed }; }

  function img(key) { var im = IMG[key]; return (im && im.complete !== false && im.width) ? im : null; }

  /* art_flipper.png 메타 (prep_sprites.py 실측 · 256px 폭 정규화) */
  var FLIPPER = { w: 256, h: 81, pivotX: 31.92, pivotY: 36.86, tipX: 255.33, tipY: 40.68 };
  var TIP_LEN = Math.sqrt(Math.pow(FLIPPER.tipX - FLIPPER.pivotX, 2) + Math.pow(FLIPPER.tipY - FLIPPER.pivotY, 2));
  var BASE_ANG = Math.atan2(FLIPPER.tipY - FLIPPER.pivotY, FLIPPER.tipX - FLIPPER.pivotX);

  root.PinballArt = {
    preload: preload, onReady: onReady, ready: ready, state: state,
    ball: function () { return img('ball'); },
    flipper: function () { return img('flipper'); },
    bumper: function (lv) { return img('bumper' + Math.max(1, Math.min(3, lv || 1))); },
    target: function (lv) { return img('target' + Math.max(1, Math.min(3, lv || 1))); },
    sling: function (lv) { return img('sling' + Math.max(1, Math.min(3, lv || 1))); },
    vfx: function (kind, frame) { return img('vfx_' + kind + '_' + Math.max(0, Math.min(VFX_N - 1, frame | 0))); },
    VFX_N: VFX_N,
    FLIPPER: FLIPPER,
    FLIPPER_TIP_LEN: TIP_LEN,
    FLIPPER_BASE_ANG: BASE_ANG
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
