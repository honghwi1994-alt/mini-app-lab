/* ============================================================================
 * main.js — 부팅 · 입력(멀티터치 + PC 키보드) · 고정 스텝 루프 · Web Audio · 백그라운드 일시정지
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
    /* v1.3: 같은 종류 최소 간격 40ms + 동시 발음 상한(220ms 창에 6개) — 연쇄 충돌 시 iOS 오디오 스레드 보호 */
    var MIN_GAP_MS = 40, MAX_VOICES = 6, VOICE_WINDOW_MS = 220;
    var voices = [], st = { played: 0, skippedGap: 0, skippedCap: 0 };
    function nowMs() { return (root.performance && performance.now) ? performance.now() : Date.now(); }
    function play(name) {
      if (!ok || !ctx) return false;
      var now = nowMs();
      while (voices.length && now - voices[0] > VOICE_WINDOW_MS) voices.shift();
      if (lastPlay[name] && now - lastPlay[name] < MIN_GAP_MS) { st.skippedGap++; return false; }
      if (voices.length >= MAX_VOICES) { st.skippedCap++; return false; }
      lastPlay[name] = now;
      voices.push(now);
      st.played++;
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
        case 'combo': tone(784, 0.07, 'triangle', 0.07, 988, 0); tone(1047, 0.07, 'triangle', 0.07, 1319, 0.06); tone(1568, 0.16, 'triangle', 0.08, 0, 0.12); break;
        case 'drain': tone(220, 0.3, 'sawtooth', 0.08, 65); break;
        case 'save': tone(440, 0.1, 'triangle', 0.07, 0, 0); tone(660, 0.1, 'triangle', 0.07, 0, 0.08); tone(880, 0.18, 'triangle', 0.08, 0, 0.16); break;
        case 'safety': tone(520, 0.06, 'triangle', 0.06, 780); break;
        case 'launch': tone(200, 0.18, 'triangle', 0.07, 720); break;
        case 'click': tone(620, 0.04, 'square', 0.03); break;
        case 'win': tone(523, 0.12, 'triangle', 0.07, 0, 0); tone(659, 0.12, 'triangle', 0.07, 0, 0.1); tone(784, 0.12, 'triangle', 0.07, 0, 0.2); tone(1047, 0.3, 'triangle', 0.07, 0, 0.3); break;
        case 'lose': tone(330, 0.2, 'sawtooth', 0.07, 220, 0); tone(220, 0.35, 'sawtooth', 0.07, 110, 0.18); break;
        default: break;
      }
      return true;
    }
    return {
      unlock: unlock, play: play,
      state: function () { return { ok: ok, created: !!ctx, state: ctx ? ctx.state : 'none' }; },
      stats: function () { return { played: st.played, skippedGap: st.skippedGap, skippedCap: st.skippedCap, voices: voices.length }; },
      config: { minGapMs: MIN_GAP_MS, maxVoices: MAX_VOICES, voiceWindowMs: VOICE_WINDOW_MS },
      reset: function () { lastPlay = {}; voices = []; st.played = 0; st.skippedGap = 0; st.skippedCap = 0; }
    };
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

  /* ── 입력 (v1.1: 화면 좌/우 절반 터치 = 플리퍼, 별도 발사 버튼만 유지) ── */
  var appEl = document.getElementById('app');
  var pointerSide = {};            // pointerId('p'+id) → 'L' | 'R' (활성 포인터만)
  var keyDown = { L: false, R: false };

  function syncSide(side) {
    var active = keyDown[side];
    for (var pid in pointerSide) {
      if (pointerSide[pid] === side) { active = true; break; }
    }
    G.setFlipper(run, side, active);
  }
  function press(side, id) {
    if (pointerSide[id] !== side) { pointerSide[id] = side; AudioFx.play('flipper'); }
    syncSide(side);
  }
  function releasePointer(id) {
    var side = pointerSide[id];
    if (side == null) return;
    delete pointerSide[id];
    syncSide(side);
  }
  function anyPointerDown() {
    for (var k in pointerSide) { if (Object.prototype.hasOwnProperty.call(pointerSide, k)) return true; }
    return false;
  }
  function resetPlunger() {
    plunger.down = false; plunger.charge = 0; plunger.pointerId = null; plunger.keyHeld = false;
    UI.setPlungerCharge(0);
  }
  function releaseAll() {
    pointerSide = {};
    keyDown.L = false; keyDown.R = false;
    syncSide('L'); syncSide('R');
    resetPlunger();
  }

  function sideFromClientX(clientX) {
    var rect = appEl.getBoundingClientRect();
    return (clientX - rect.left) < rect.width / 2 ? 'L' : 'R';
  }

  // 화면 어디든(좌/우 절반) 터치 = 그쪽 플리퍼. HUD 밴드는 pointer-events:none 이라 막지 않는다.
  appEl.addEventListener('pointerdown', function (ev) {
    if (run.phase !== 'playing') return;
    var t = ev.target;
    if (t && t.closest && t.closest('#btnPlunger')) return;   // 발사 버튼은 플리퍼 입력과 분리
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    var side = sideFromClientX(ev.clientX);
    press(side, 'p' + ev.pointerId);
    try { appEl.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
  }, { passive: false });

  // pointerup / pointercancel / lostpointercapture / 화면 밖 종료 / blur → 입력 고착 방지
  function upAnywhere(ev) { releasePointer('p' + ev.pointerId); }
  appEl.addEventListener('pointerup', upAnywhere);
  appEl.addEventListener('pointercancel', upAnywhere);
  appEl.addEventListener('lostpointercapture', upAnywhere);
  root.addEventListener('pointerup', upAnywhere);
  root.addEventListener('pointercancel', upAnywhere);
  document.addEventListener('pointerleave', upAnywhere, true);
  appEl.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  // 발사 버튼: 누르고 있으면 충전, 떼면 발사 (플리퍼 터치 영역과 분리된 유일한 버튼)
  var plunger = { down: false, charge: 0, pointerId: null, keyHeld: false };
  var btnPlunger = document.getElementById('btnPlunger');
  btnPlunger.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    try { btnPlunger.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    plunger.down = true; plunger.charge = 0.05; plunger.pointerId = ev.pointerId; plunger.keyHeld = false;
  });
  function firePlungerFromCharge() {
    var power = 850 + plunger.charge * 1250;
    var chargeUsed = plunger.charge;
    plunger.down = false; plunger.pointerId = null; plunger.keyHeld = false; plunger.charge = 0;
    UI.setPlungerCharge(0);
    if (run.phase === 'playing') {
      G.launch(run, power);
      return { power: power, charge: chargeUsed };
    }
    return null;
  }
  function plungerReleasePointer(ev) {
    if (!plunger.down || plunger.pointerId == null) return;
    if (ev && ev.pointerId != null && ev.pointerId !== plunger.pointerId) return;
    firePlungerFromCharge();
  }
  btnPlunger.addEventListener('pointerup', plungerReleasePointer);
  btnPlunger.addEventListener('pointercancel', plungerReleasePointer);
  btnPlunger.addEventListener('lostpointercapture', plungerReleasePointer);
  btnPlunger.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  /* ── v1.3 PC 키보드: 플레이(←/→ 플리퍼 · Space 차지샷) + 오버레이 전환 + 보상 카드 선택 ── */
  function isSpaceKey(ev) { return ev.key === ' ' || ev.key === 'Spacebar' || ev.code === 'Space'; }
  function isEnterKey(ev) { return ev.key === 'Enter'; }
  function dropFocus() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* noop */ }
  }
  function overlayActionKey() {
    if (run.phase === 'intro') { UI.handlers.onStart(); return true; }
    if (run.phase === 'result') { UI.handlers.onAdvance(); return true; }
    if (run.phase === 'summary') { UI.handlers.onNewGame(); return true; }
    return false;
  }

  root.addEventListener('keydown', function (ev) {
    var phase = run.phase;

    // 1) 오버레이 화면 전환: Space / Enter → 시작 · 다음 · 새 게임 (repeat 무시, 누름 상태가 게임으로 새지 않게 가드)
    if (phase === 'intro' || phase === 'result' || phase === 'summary') {
      if (isSpaceKey(ev) || isEnterKey(ev)) {
        ev.preventDefault();
        if (ev.repeat) return;
        resetPlunger();                  // 키 전환 가드: 눌린 상태·차지량이 다음 게임 발사로 이어지지 않는다
        overlayActionKey();
        resetPlunger();
        dropFocus();
      }
      return;
    }

    // 2) 보상·시설 카드 선택: 1·2·3 즉시 선택 / ←→ 포커스 이동 / Space·Enter 확정
    if (phase === 'rewardEffect' || phase === 'rewardFacility') {
      if (isSpaceKey(ev) || isEnterKey(ev)) {
        ev.preventDefault();
        if (ev.repeat) return;
        var fid = UI.getRewardFocusId();
        if (fid) {
          if (phase === 'rewardEffect') UI.handlers.onChooseEffect(fid); else UI.handlers.onChooseFacility(fid);
        }
        resetPlunger();
        dropFocus();
        return;
      }
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        if (!ev.repeat) UI.moveRewardFocus(ev.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
        if (ev.repeat) return;
        var idx = (ev.key.charCodeAt(0) - 49);
        var cid = UI.getRewardIdAt(idx);
        if (cid) {
          ev.preventDefault();
          if (phase === 'rewardEffect') UI.handlers.onChooseEffect(cid); else UI.handlers.onChooseFacility(cid);
          resetPlunger();
          dropFocus();
        }
      }
      return;
    }

    if (phase !== 'playing') return;

    // 3) 플레이 중
    if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') { keyDown.L = true; syncSide('L'); ev.preventDefault(); }
    else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') { keyDown.R = true; syncSide('R'); ev.preventDefault(); }
    else if (isSpaceKey(ev) || ev.key === 'ArrowUp') {
      ev.preventDefault();               // 페이지 스크롤 방지
      if (ev.repeat) return;             // 키 반복(auto-repeat)은 차지 재시작 아님
      if (!plunger.down) {               // 꾹 누르면 터치 발사 버튼과 동일하게 차지 시작
        plunger.down = true; plunger.charge = 0.05; plunger.keyHeld = true; plunger.pointerId = null;
      }
    }
  });

  root.addEventListener('keyup', function (ev) {
    if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') { keyDown.L = false; syncSide('L'); return; }
    if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') { keyDown.R = false; syncSide('R'); return; }
    if (isSpaceKey(ev) || ev.key === 'ArrowUp') {
      if (run.phase === 'playing' && plunger.down && plunger.keyHeld) {
        ev.preventDefault();
        firePlungerFromCharge();         // 떼는 순간 그 차지량만큼 차지샷 발사
      } else if (run.phase !== 'playing' && (isSpaceKey(ev) || isEnterKey(ev))) {
        ev.preventDefault();             // 오버레이에서 누른 Space 의 keyup — 게임으로 새지 않는다
      }
    }
  });

  /* ── UI 핸들러 ──────────────────────────────────────────────────── */
  UI.init({
    onStart: function () {
      AudioFx.unlock(); AudioFx.play('click');
      resetPlunger();
      G.startRun(run);
      renderer.reset();
    },
    onAdvance: function () {
      AudioFx.play('click');
      resetPlunger();
      G.advance(run);
      if (run.phase === 'summary') AudioFx.play(run.victory ? 'win' : 'lose');
    },
    onChooseEffect: function (id) {
      resetPlunger();
      if (G.chooseEffect(run, id)) { AudioFx.play('click'); renderer.reset(); }
    },
    onChooseFacility: function (id) {
      resetPlunger();
      if (G.chooseFacility(run, id)) { AudioFx.play('click'); renderer.reset(); }
    },
    onNewGame: function () {
      AudioFx.play('click');
      resetPlunger();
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
      else if (f.kind === 'comboMilestone') name = 'combo';
      else if (f.kind === 'bossHit') name = 'bossHit';
      else if (f.kind === 'save') name = 'save';
      else if (f.kind === 'safetyHit') name = 'safety';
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
      // 게임이 끝나 에어리어 밖으로 전환되면(결과 화면 등) 눌린 입력을 모두 해제
      if (run.phase !== 'playing' && (anyPointerDown() || keyDown.L || keyDown.R || plunger.down)) releaseAll();
      acc += dt;
      var guard = 0;
      var stepped = false;
      // v1.3: 프레임당 최대 3스텝(0.05s 클램프와 동일) · 남은 누적은 최대 1스텝만 이월 (따라잡기 폭주 방지)
      while (acc >= P.DT && guard < 3) {
        G.stepRun(run);
        acc -= P.DT; guard++; stepped = true;
      }
      if (acc > P.DT) acc = P.DT;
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
    getPlunger: function () { return { down: plunger.down, charge: plunger.charge, keyHeld: !!plunger.keyHeld }; },
    keys: { down: keyDown },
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
