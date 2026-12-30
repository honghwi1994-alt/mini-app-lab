/* ============================================================================
 * main.js — 부팅 · 입력(멀티터치) · 고정 스텝 루프 · Web Audio · 백그라운드 일시정지
 * ----------------------------------------------------------------------------
 *  · 물리/게임 로직은 전부 클라이언트에서 실행 (백엔드·폴링 없음).
 *  · 백그라운드(visibilitychange hidden) 시 자동 일시정지 + 입력 해제,
 *    복귀 시 last=0/acc=0 으로 dt 스파이크를 버린다.
 *  · 오디오는 시작 버튼 터치에서 AudioContext 활성화. 실패해도 게임은 정상.
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;
  var G = root.PinballGame;
  var E = root.PinballEffects;
  var C = root.PinballCollision;
  var S = root.PinballSynergy;
  var R = root.PinballRewards;
  var UI = root.PinballUI;

  /* ── Web Audio 효과음 ───────────────────────────────────────────── */
  var AudioFx = (function () {
    var ctx = null, ok = true, lastPlay = {};
    function unlock() {
      try {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) { ok = false; return; }
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      } catch (e) { ok = false; }
    }
    function tone(freq, dur, type, vol, endFreq, delay) {
      if (!ok || !ctx) return;
      try {
        var t0 = ctx.currentTime + (delay || 0);
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(freq, t0);
        if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
        g.gain.setValueAtTime(Math.max(0.0002, vol || 0.05), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + dur + 0.02);
      } catch (e) { /* 오디오 실패는 무시 */ }
    }
    function play(name) {
      if (!ok || !ctx) return;
      var now = (root.performance && performance.now) ? performance.now() : Date.now();
      if (lastPlay[name] && now - lastPlay[name] < 28) return;   // 같은 소리 연타 제한
      lastPlay[name] = now;
      switch (name) {
        case 'flipper': tone(180, 0.05, 'square', 0.04, 280); break;
        case 'bumper': tone(520, 0.08, 'triangle', 0.07, 800); break;
        case 'target': tone(880, 0.1, 'sine', 0.07, 1320); break;
        case 'sling': tone(300, 0.07, 'square', 0.05, 440); break;
        case 'bossHit': tone(130, 0.26, 'sawtooth', 0.11, 45); tone(70, 0.3, 'square', 0.07, 38); break;
        case 'armorBreak': tone(760, 0.1, 'triangle', 0.07, 320); break;
        case 'armorDestroy': tone(240, 0.2, 'square', 0.08, 80); break;
        case 'multiball': tone(523, 0.09, 'triangle', 0.06, 0, 0); tone(659, 0.09, 'triangle', 0.06, 0, 0.07); tone(784, 0.12, 'triangle', 0.06, 0, 0.14); break;
        case 'effect': tone(660, 0.09, 'triangle', 0.06, 0, 0); tone(880, 0.09, 'triangle', 0.06, 0, 0.07); tone(1100, 0.14, 'triangle', 0.06, 0, 0.14); break;
        case 'synergy': tone(880, 0.08, 'sine', 0.07, 0, 0); tone(1100, 0.08, 'sine', 0.07, 0, 0.06); tone(1320, 0.16, 'sine', 0.07, 0, 0.12); break;
        case 'drain': tone(220, 0.3, 'sawtooth', 0.08, 65); break;
        case 'launch': tone(200, 0.18, 'triangle', 0.07, 720); break;
        case 'click': tone(620, 0.04, 'square', 0.03); break;
        case 'win': tone(523, 0.12, 'triangle', 0.07, 0, 0); tone(659, 0.12, 'triangle', 0.07, 0, 0.1); tone(784, 0.12, 'triangle', 0.07, 0, 0.2); tone(1047, 0.3, 'triangle', 0.07, 0, 0.3); break;
        case 'lose': tone(330, 0.2, 'sawtooth', 0.07, 220, 0); tone(220, 0.35, 'sawtooth', 0.07, 110, 0.18); break;
        default: break;
      }
    }
    return { unlock: unlock, play: play, state: function () { return { ok: ok, created: !!ctx, state: ctx ? ctx.state : 'none' }; } };
  })();

  /* ── 부팅 ───────────────────────────────────────────────────────── */
  var canvas = document.getElementById('cv');
  var stageEl = document.getElementById('stage');
  var renderer = root.PinballRender.create(canvas, stageEl);
  renderer.resize();
  if (root.ResizeObserver) new root.ResizeObserver(function () { renderer.resize(); }).observe(stageEl);
  root.addEventListener('resize', function () { renderer.resize(); });

  function seedNow() { return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0; }
  var run = G.newRun(seedNow());

  /* ── 입력 ───────────────────────────────────────────────────────── */
  var sidePointers = { L: {}, R: {} };
  var keyDown = { L: false, R: false };
  function refreshSide(side) {
    var active = Object.keys(sidePointers[side]).length > 0 || keyDown[side];
    G.setFlipper(run, side, active);
    var btn = document.getElementById(side === 'L' ? 'btnL' : 'btnR');
    btn.classList.toggle('down', active);
  }
  function press(side, id) {
    if (!sidePointers[side][id]) { sidePointers[side][id] = true; AudioFx.play('flipper'); }
    refreshSide(side);
  }
  function release(side, id) {
    if (sidePointers[side][id]) { delete sidePointers[side][id]; refreshSide(side); }
  }
  function releaseAll() {
    sidePointers.L = {}; sidePointers.R = {};
    keyDown.L = false; keyDown.R = false;
    refreshSide('L'); refreshSide('R');
    plunger.down = false; plunger.charge = 0; plunger.pointerId = null;
    UI.setPlungerCharge(0);
  }

  function bindFlipperBtn(btnId, side) {
    var btn = document.getElementById(btnId);
    btn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      try { btn.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      press(side, 'p' + ev.pointerId);
    });
    var up = function (ev) { release(side, 'p' + ev.pointerId); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
  }
  bindFlipperBtn('btnL', 'L');
  bindFlipperBtn('btnR', 'R');

  // 캔버스 좌/우 절반 탭으로도 플리퍼 (큰 엄지 영역)
  canvas.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    var rect = canvas.getBoundingClientRect();
    var side = (ev.clientX - rect.left) < rect.width / 2 ? 'L' : 'R';
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    press(side, 'c' + ev.pointerId);
  });
  var canvasUp = function (ev) {
    release('L', 'c' + ev.pointerId);
    release('R', 'c' + ev.pointerId);
  };
  canvas.addEventListener('pointerup', canvasUp);
  canvas.addEventListener('pointercancel', canvasUp);
  canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  // 발사 버튼: 누르고 있으면 충전, 떼면 발사
  var plunger = { down: false, charge: 0, pointerId: null };
  var btnPlunger = document.getElementById('btnPlunger');
  btnPlunger.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    try { btnPlunger.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    plunger.down = true; plunger.charge = 0.05; plunger.pointerId = ev.pointerId;
  });
  function plungerRelease(ev) {
    if (!plunger.down) return;
    if (ev && plunger.pointerId != null && ev.pointerId !== plunger.pointerId) return;
    var power = 850 + plunger.charge * 1250;
    plunger.down = false; plunger.pointerId = null; plunger.charge = 0;
    UI.setPlungerCharge(0);
    if (run.phase === 'playing') G.launch(run, power);
  }
  btnPlunger.addEventListener('pointerup', plungerRelease);
  btnPlunger.addEventListener('pointercancel', plungerRelease);
  btnPlunger.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  root.addEventListener('keydown', function (ev) {
    if (run.phase !== 'playing') return;
    if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') { keyDown.L = true; refreshSide('L'); ev.preventDefault(); }
    else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') { keyDown.R = true; refreshSide('R'); ev.preventDefault(); }
    else if ((ev.key === ' ' || ev.key === 'ArrowUp') && !ev.repeat) { G.launch(run, 1150); ev.preventDefault(); }
  });
  root.addEventListener('keyup', function (ev) {
    if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') { keyDown.L = false; refreshSide('L'); }
    else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') { keyDown.R = false; refreshSide('R'); }
  });

  /* ── UI 핸들러 ──────────────────────────────────────────────────── */
  UI.init({
    onStart: function () {
      AudioFx.unlock(); AudioFx.play('click');
      G.startRun(run);
      renderer.reset();
    },
    onAdvance: function () {
      AudioFx.play('click');
      G.advance(run);
      if (run.phase === 'summary') AudioFx.play(run.victory ? 'win' : 'lose');
    },
    onChooseEffect: function (id) {
      if (G.chooseEffect(run, id)) { AudioFx.play('click'); renderer.reset(); }
    },
    onChooseFacility: function (id) {
      if (G.chooseFacility(run, id)) { AudioFx.play('click'); renderer.reset(); }
    },
    onNewGame: function () {
      AudioFx.play('click');
      run = G.newRun(seedNow());
      G.startRun(run);
      renderer.reset();
    }
  });

  /* ── 배경 전환 일시정지 ─────────────────────────────────────────── */
  var paused = false;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      paused = true;
      releaseAll();
      UI.setPaused(true);
    } else {
      paused = false;
      last = 0; acc = 0;
      UI.setPaused(false);
    }
  });
  root.addEventListener('blur', function () { releaseAll(); });

  /* ── 사운드 매핑 ────────────────────────────────────────────────── */
  function playSounds(flashes) {
    var n = 0;
    for (var i = 0; i < flashes.length && n < 5; i++) {
      var f = flashes[i], name = null;
      if (f.kind === 'bumper' && !f.virtual) name = 'bumper';
      else if (f.kind === 'target' && !f.virtual) name = 'target';
      else if (f.kind === 'sling') name = 'sling';
      else if (f.kind === 'flipper') name = 'flipper';
      else if (f.kind === 'launch') name = 'launch';
      else if (f.kind === 'drain') name = 'drain';
      else if (f.kind === 'armorBreak') name = 'armorBreak';
      else if (f.kind === 'armorDestroy') name = 'armorDestroy';
      else if (f.kind === 'multiballSpawn' || f.kind === 'multiball') name = 'multiball';
      else if (f.kind === 'effect') name = 'effect';
      else if (f.kind === 'synergy') name = 'synergy';
      else if (f.kind === 'bossHit') name = 'bossHit';
      if (name) { AudioFx.play(name); n++; }
    }
  }

  /* ── 메인 루프 (고정 1/60s · dt 클램프 · 최대 4스텝) ────────────── */
  var last = 0, acc = 0;
  function frame(now) {
    root.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;

    if (!paused) {
      acc += dt;
      var guard = 0;
      var stepped = false;
      while (acc >= P.DT && guard < 4) {
        G.stepRun(run);
        acc -= P.DT; guard++; stepped = true;
      }
      if (acc > P.DT * 3) acc = 0;
      if (plunger.down) plunger.charge = Math.min(1, plunger.charge + dt / 0.9);
      UI.setPlungerCharge(plunger.down ? plunger.charge : 0);
      if (stepped || run.flashes.length) {
        playSounds(run.flashes);
        renderer.sync(run, Math.min(dt, 0.05));
      }
    }
    renderer.draw(run, { plungerCharge: plunger.charge });
    UI.update(run);
  }

  /* 테스트/디버그용 핸들 (Playwright 실측에서 사용) */
  root.PinballApp = {
    getRun: function () { return run; },
    modules: { P: P, C: C, E: E, S: S, R: R, G: G },
    audio: AudioFx,
    renderer: renderer,
    dev: {
      placeBall: function (x, y, vx, vy) {
        var w = run.world; if (!w) return null;
        var b = null;
        for (var i = 0; i < w.balls.length; i++) {
          var m = run.ballMeta[w.balls[i].id];
          if (m && !m.extra) { b = w.balls[i]; break; }
        }
        if (!b) b = w.balls[0];
        if (!b) return null;
        b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0; b.still = 0;
        w.contacts = {}; w.rearm = {}; w.sensorState = {};
        return b;
      },
      forceClear: function () {
        if (run.phase !== 'playing') return false;
        if (run.stageKind === 'boss') run.bossHp = 0; else run.score = run.goal;
        return true;
      },
      setScore: function (n) { run.score = n; },
      setBossHp: function (n) { run.bossHp = n; }
    }
  };

  renderer.reset();
  root.requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
