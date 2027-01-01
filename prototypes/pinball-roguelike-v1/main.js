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
    var enabled = true;
    try { enabled = root.localStorage.getItem('pinball_sound') !== '0'; } catch (e) { enabled = true; }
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
      if (!enabled) return false;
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
        case 'kickback': tone(196, 0.12, 'square', 0.1, 392, 0); tone(523, 0.1, 'triangle', 0.08, 0, 0.06); tone(784, 0.1, 'triangle', 0.08, 0, 0.14); tone(1047, 0.22, 'triangle', 0.09, 0, 0.22); break;
        case 'return': tone(660, 0.06, 'sine', 0.05, 880, 0); tone(990, 0.09, 'sine', 0.05, 0, 0.05); break;
        case 'safety': tone(520, 0.06, 'triangle', 0.06, 780); break;
        case 'bloom': tone(523, 0.09, 'sine', 0.06, 659, 0); tone(784, 0.14, 'sine', 0.07, 1047, 0.08); break;
        case 'launch': tone(200, 0.18, 'triangle', 0.07, 720); break;
        case 'click': tone(620, 0.04, 'square', 0.03); break;
        case 'buy': tone(660, 0.07, 'triangle', 0.06, 880); tone(990, 0.1, 'triangle', 0.06, 0, 0.06); break;
        case 'win': tone(523, 0.12, 'triangle', 0.07, 0, 0); tone(659, 0.12, 'triangle', 0.07, 0, 0.1); tone(784, 0.12, 'triangle', 0.07, 0, 0.2); tone(1047, 0.3, 'triangle', 0.07, 0, 0.3); break;
        case 'lose': tone(330, 0.2, 'sawtooth', 0.07, 220, 0); tone(220, 0.35, 'sawtooth', 0.07, 110, 0.18); break;
        default: break;
      }
      return true;
    }
    function setEnabled(v) {
      enabled = !!v;
      try { root.localStorage.setItem('pinball_sound', enabled ? '1' : '0'); } catch (e) { /* noop */ }
      if (!enabled && ctx && ctx.state === 'running' && ctx.suspend) { try { ctx.suspend(); } catch (e) { /* noop */ } }
      if (enabled && ctx && ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) { /* noop */ } }
      return enabled;
    }
    return {
      unlock: unlock, play: play,
      setEnabled: setEnabled,
      isEnabled: function () { return enabled; },
      state: function () { return { ok: ok, created: !!ctx, state: ctx ? ctx.state : 'none', enabled: enabled }; },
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
    plunger.down = false; plunger.charge = 0; plunger.pointerId = null; plunger.keyHeld = false; plunger.touch = false;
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

  /* v1.5: 발사 레인 직접 발사 — 공이 발사 레인에 대기 중일 때만 우측 레인 근처 터치를 발사 입력으로 인식 */
  function screenToWorld(clientX, clientY) {
    var v = renderer.view, r = stageEl.getBoundingClientRect();
    return { x: (clientX - r.left - v.ox) / v.scale, y: (clientY - r.top - v.oy) / v.scale };
  }
  function isLaneTouch(ev) {
    var w = run.world;
    if (!w || !P.getLaneBall(w)) return false;
    var p = screenToWorld(ev.clientX, ev.clientY);
    return p.x >= 330 && p.y >= 610;
  }
  var plunger = { down: false, charge: 0, pointerId: null, keyHeld: false, touch: false };
  function firePlungerFromCharge() {
    var power = 850 + plunger.charge * 1250;
    var chargeUsed = plunger.charge;
    plunger.down = false; plunger.pointerId = null; plunger.keyHeld = false; plunger.touch = false; plunger.charge = 0;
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

  // 화면 어디든(좌/우 절반) 터치 = 그쪽 플리퍼. 단, 발사 레인에 공이 있을 때 우측 레인 영역은 길게 눌러 발사.
  appEl.addEventListener('pointerdown', function (ev) {
    if (run.phase !== 'playing' || manualPause || codexPause) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    if (isLaneTouch(ev)) {
      plunger.down = true; plunger.charge = 0.05; plunger.pointerId = ev.pointerId; plunger.keyHeld = false; plunger.touch = true;
      try { appEl.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      return;
    }
    var side = sideFromClientX(ev.clientX);
    var w = run.world;
    var seqBefore = (w && w.flipperSeq) ? (w.flipperSeq[side] || 0) : 0;
    press(side, 'p' + ev.pointerId);
    var seqAfter = (w && w.flipperSeq) ? (w.flipperSeq[side] || 0) : 0;
    if (root.PinballTelemetry) root.PinballTelemetry.touch(run, side, seqBefore, seqAfter, w && w.flipperSeq ? { L: w.flipperSeq.L, R: w.flipperSeq.R } : null);
    try { appEl.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
  }, { passive: false });

  // pointerup / pointercancel / lostpointercapture / 화면 밖 종료 / blur → 입력 고착 방지 (플리퍼 해제 + 발사 떼기)
  function upAnywhere(ev) {
    releasePointer('p' + ev.pointerId);
    plungerReleasePointer(ev);
  }
  appEl.addEventListener('pointerup', upAnywhere);
  appEl.addEventListener('pointercancel', upAnywhere);
  appEl.addEventListener('lostpointercapture', upAnywhere);
  root.addEventListener('pointerup', upAnywhere);
  root.addEventListener('pointercancel', upAnywhere);
  // v1.5: 포인터 캡처 중에는 setPointerCapture 가 만든 pointerleave 를 무시 (발사/플리퍼가 즉시 풀리는 것 방지)
  document.addEventListener('pointerleave', function (ev) {
    try { if (appEl.hasPointerCapture && appEl.hasPointerCapture(ev.pointerId)) return; } catch (e) { /* noop */ }
    upAnywhere(ev);
  }, true);
  appEl.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  /* ── v1.3 PC 키보드: 플레이(←/→ 플리퍼 · Space 차지샷) + 오버레이 전환 + 보상 카드 선택 ── */
  function isSpaceKey(ev) { return ev.key === ' ' || ev.key === 'Spacebar' || ev.code === 'Space'; }
  function isEnterKey(ev) { return ev.key === 'Enter'; }
  function dropFocus() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* noop */ }
  }
  function overlayActionKey() {
    if (run.phase === 'title') { UI.handlers.onStart(); return true; }
    if (run.phase === 'clear') { UI.handlers.onClearNext(); return true; }
    if (run.phase === 'gameover' || run.phase === 'victory') { UI.handlers.onEndRetry(); return true; }
    return false;
  }

  root.addEventListener('keydown', function (ev) {
    var phase = run.phase;

    // 0) v0.9.2 도감·제작정보가 열려 있으면 먼저 닫기만 허용 (타이틀에서 Space 로 게임이 시작되지 않게)
    if (UI.isCodexOpen && UI.isCodexOpen()) {
      if (ev.key === 'Escape') { ev.preventDefault(); if (!ev.repeat) UI.closeCodex(); }
      return;
    }
    if (UI.isCreditsOpen && UI.isCreditsOpen()) {
      if (ev.key === 'Escape' || isSpaceKey(ev) || isEnterKey(ev)) { ev.preventDefault(); if (!ev.repeat) UI.closeCredits(); }
      return;
    }

    // 0) v1.5.1 일시정지 오버레이: Esc / P 로 계속하기 (다른 입력은 차단)
    if (manualPause) {
      if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
        ev.preventDefault();
        if (!ev.repeat) resumeGame();
      }
      return;
    }

    // 1) 오버레이 화면 전환: Space / Enter → 시작 · 다음 · 새 게임 (repeat 무시, 누름 상태가 게임으로 새지 않게 가드)
    if (phase === 'title' || phase === 'clear' || phase === 'gameover' || phase === 'victory') {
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

    // 2) 보상 조합 카드 선택: 1·2·3 즉시 선택 / ←→ 포커스 이동 / Space·Enter 확정
    if (phase === 'reward') {
      if (isSpaceKey(ev) || isEnterKey(ev)) {
        ev.preventDefault();
        if (ev.repeat) return;
        var fid = UI.getRewardFocusId();
        if (fid) {
          UI.handlers.onChooseEffect(fid);
        }
        resetPlunger();
        dropFocus();
        return;
      }
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (!ev.repeat) UI.moveRewardFocus(-1);
        return;
      }
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (!ev.repeat) UI.moveRewardFocus(1);
        return;
      }
      if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
        if (ev.repeat) return;
        var idx = (ev.key.charCodeAt(0) - 49);
        var cid = UI.getRewardIdAt(idx);
        if (cid) {
          ev.preventDefault();
          UI.handlers.onChooseEffect(cid);
          resetPlunger();
          dropFocus();
        }
      }
      return;
    }

    if (phase !== 'playing') return;

    // 2.5) v1.5.1 PC 일시정지: P / Esc
    if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
      ev.preventDefault();
      if (!ev.repeat) pauseGame();
      return;
    }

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

  /* ── UI 핸들러 (v2.0: 타이틀 → 경로 지도 → 노드 → 클리어/보상 → …) ── */
  function startNodeType(type) {
    resetPlunger();
    G.startNode(run, type);
    renderer.reset();
  }
  UI.init({
    onPause: function () { pauseGame(); },
    onResume: function () { resumeGame(); },
    onToggleSound: function () { return toggleSound(); },
    onTogglePerf: function () { return togglePerfHud(); },
    /* 타이틀 */
    onStart: function () {
      AudioFx.unlock(); AudioFx.play('click');
      resetPlunger();
      G.beginRun(run, seedNow());
      renderer.reset();
    },
    onContinue: function () {
      AudioFx.unlock(); AudioFx.play('click');
      var s = G.loadSave();
      if (!s) { UI.refreshTitle(); return; }
      resetPlunger();
      G.restoreRun(run, s);
      renderer.reset();
    },
    /* 경로 지도 */
    onPickNode: function (row, col) {
      AudioFx.unlock(); AudioFx.play('click');
      var t = G.routeRowType(run, row, col);
      startNodeType(t);
    },
    onPickBoss: function () {
      AudioFx.unlock(); AudioFx.play('bossHit');
      startNodeType('boss');
    },
    /* 상점 */
    onShopBuy: function (slot) {
      var r = G.buyShopSlot(run, slot);
      if (r && r.ok) AudioFx.play('buy'); else AudioFx.play('click');
    },
    onShopReroll: function () {
      var r = G.rerollShop(run);
      AudioFx.play(r && r.ok ? 'effect' : 'click');
    },
    onShopLeave: function () {
      AudioFx.play('click');
      if (G.leaveShop(run)) { G.saveRun(run); renderer.reset(); }
    },
    /* 이벤트 */
    onEventChoose: function (idx) {
      AudioFx.unlock();
      if (G.chooseEvent(run, idx)) AudioFx.play('effect');
    },
    onEventContinue: function () {
      AudioFx.play('click');
      if (G.finishEvent(run)) { G.saveRun(run); renderer.reset(); }
    },
    /* 클리어 */
    onClearNext: function () {
      AudioFx.play('click');
      resetPlunger();
      G.advanceFromClear(run);
      if (run.phase === 'map') G.saveRun(run);
      if (run.phase === 'victory') AudioFx.play('win');
    },
    /* 카드 선택 */
    onChooseReward: function (id) {
      resetPlunger();
      if (G.chooseReward(run, id)) {
        AudioFx.play('click');
        renderer.reset();
        if (run.phase === 'map') G.saveRun(run);
      }
    },
    /* 종료 화면 */
    onEndTitle: function () {
      AudioFx.play('click');
      resetPlunger();
      run = G.newRun(seedNow());
      renderer.reset();
    },
    onEndRetry: function () {
      AudioFx.play('click');
      resetPlunger();
      G.beginRun(run, seedNow());
      renderer.reset();
    },
    /* v2.1.5 조합 도감: 열려 있는 동안 게임을 멈추고 입력을 해제한다 */
    onCodex: function (open) {
      codexPause = !!open;
      releaseAll();
      if (!open) { last = 0; acc = 0; }
    },
    /* v2.1.7 칩 상세 팝업: 열면 자동 일시정지 · 닫으면 (내가 멈춘 경우에만) 재개.
     *  · 이미 수동 일시정지(⏸) 상태였다면 pausedByChip = false → 닫아도 강제 재개하지 않는다.
     *  · 팝업에서 도감으로 넘어가는 경우: hideChipDetail → onChipPop(false) 로 복원된 뒤
     *    바로 onCodex(true) 가 codexPause 를 세우므로 상태가 꼬이지 않는다. */
    onChipPop: function (open) {
      if (open) {
        chipPause = true;
        pausedByChip = !manualPause && !paused;
        releaseAll();
      } else {
        chipPause = false;
        if (pausedByChip) {
          pausedByChip = false;
          if (!manualPause && !paused && !codexPause) { last = 0; acc = 0; releaseAll(); }
        }
      }
    }
  });

  /* ── 배경 전환 일시정지 + v1.5.1 수동 일시정지(⏸ · P · Esc) + v2.1.7 칩 팝업 일시정지 ──────── */
  var paused = false;
  var manualPause = false;
  var codexPause = false;
  var chipPause = false;
  var pausedByChip = false;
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

  function toggleSound() {
    var on = AudioFx.setEnabled(!AudioFx.isEnabled());
    if (UI.setSoundState) UI.setSoundState(on);
    return on;
  }
  function pauseGame() {
    if (run.phase !== 'playing' || manualPause) return false;
    manualPause = true;
    releaseAll();
    AudioFx.play('click');
    UI.showPause(run);
    return true;
  }
  function resumeGame() {
    if (!manualPause) return false;
    manualPause = false;
    UI.hidePause();
    last = 0; acc = 0;              // dt 스파이크 가드
    releaseAll();
    return true;
  }

  /* ── 사운드 매핑 ────────────────────────────────────────────────── */
  function playSounds(flashes) {
    var n = 0;
    for (var i = 0; i < flashes.length && n < 5; i++) {
      var f = flashes[i], name = null;
      if (f.kind === 'bumper' && !f.virtual) name = 'bumper';
      else if (f.kind === 'target' && !f.virtual) name = 'target';
      else if (f.kind === 'sling') name = 'sling';
      else if (f.kind === 'flipper') { if (f.fxHit) name = 'flipper'; }   // v2.1.7: 실제 스윙 타격만 소리
      else if (f.kind === 'launch') name = 'launch';
      else if (f.kind === 'drain') name = 'drain';
      else if (f.kind === 'armorBreak') name = 'armorBreak';
      else if (f.kind === 'armorDestroy') name = 'armorDestroy';
      else if (f.kind === 'multiballSpawn' || f.kind === 'multiball' || f.kind === 'multiballSupplement' || f.kind === 'multiballExtend') name = 'multiball';
      else if (f.kind === 'effect') name = 'effect';
      else if (f.kind === 'synergy') name = 'synergy';
      else if (f.kind === 'comboMilestone') name = 'combo';
      else if (f.kind === 'bossHit') name = 'bossHit';
      else if (f.kind === 'save') name = 'save';
      else if (f.kind === 'kickbackSave') name = 'kickback';
      else if (f.kind === 'inlaneReturn') name = 'return';
      else if (f.kind === 'safetyHit') name = 'safety';
      else if (f.kind === 'bloomUp') name = 'bloom';
      if (name) { AudioFx.play(name); n++; }
    }
  }

  /* ── v1.5 초소형 실시간 ms 계측기 ────────────────────────────────────────── *
   *  표시: P물리 / R렌더 / UUI ms + M(최근 2초 창 최대 프레임 간격) + FPS + dpr
   *  · v1.6.x: 기본 OFF — 일시정지 화면의 '성능 수치: OFF/ON' 토글(#btnPerfToggle)로만 켠다.
   *    꺼져 있으면 display:none + perfTick 즉시 반환(누적·할당·DOM 갱신 0, 프레임 루프에서 perfNow 호출도 0).
   *    토글은 현재 세션에만 적용 (앱을 다시 열면 항상 OFF 로 시작).
   *  · 200~300ms 간격으로만 DOM 텍스트 갱신 (계측기 자체가 렉을 만들지 않게)
   *  · M > 20ms 노랑, > 33ms 빨강 */
  var SHOW_PERF_HUD = false;             // 기본값 OFF (토글로 켜는 값이 perfOn)
  var perfOn = false;
  var perfEl = document.getElementById('perfHud');
  var perf = { P: 0, R: 0, U: 0, Pmax: 0, Rmax: 0, Umax: 0, M: 0, fps: 0, writes: 0, updates: 0, lastUpd: -1e9, intervals: [], samples: [], _start: 0 };
  var perfNow = function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };
  function setPerfHud(on) {
    perfOn = !!on;
    if (perfEl) {
      perfEl.style.display = perfOn ? '' : 'none';
      perfEl.setAttribute('aria-hidden', perfOn ? 'false' : 'true');
    }
    // 꺼질 때는 누적 버퍼까지 비워 완전 정지 (켤 때는 새 측정창으로 시작)
    perf.intervals.length = 0; perf.samples.length = 0; perf._start = 0; perf.lastUpd = -1e9;
    if (!perfOn && perfEl) perfEl.textContent = '';
    if (UI && UI.setPerfState) UI.setPerfState(perfOn);
    return perfOn;
  }
  function togglePerfHud() { return setPerfHud(!perfOn); }
  function perfTick(now, pMs, rMs, uMs) {
    if (!perfOn || !perfEl) return;
    if (!perf._start) perf._start = now;
    var it = perf.intervals;
    it.push({ t: now, ms: it.length ? now - it[it.length - 1].t : 16.7 });
    while (it.length && now - it[0].t > 2000) it.shift();
    var m = 0;
    for (var i = 0; i < it.length; i++) if (it[i].ms > m) m = it[i].ms;
    var frames = 0;
    for (i = 0; i < it.length; i++) if (it[i].t > now - 1000) frames++;
    // v1.5.1: 최근 2초 창 P/R/U 최대값 (iOS 단발 스파이크가 JS 안인지 바깥인지 판별용)
    var sm = perf.samples;
    sm.push({ t: now, p: pMs, r: rMs, u: uMs });
    while (sm.length && now - sm[0].t > 2000) sm.shift();
    var pmax = 0, rmax = 0, umax = 0;
    for (i = 0; i < sm.length; i++) {
      if (sm[i].p > pmax) pmax = sm[i].p;
      if (sm[i].r > rmax) rmax = sm[i].r;
      if (sm[i].u > umax) umax = sm[i].u;
    }
    perf.P = Math.round(pMs * 100) / 100; perf.R = Math.round(rMs * 100) / 100; perf.U = Math.round(uMs * 100) / 100;
    perf.Pmax = Math.round(pmax * 100) / 100; perf.Rmax = Math.round(rmax * 100) / 100; perf.Umax = Math.round(umax * 100) / 100;
    perf.M = Math.round(m * 10) / 10; perf.fps = frames;
    if (now - perf.lastUpd >= 250) {
      perf.lastUpd = now;
      perf.updates++;
      var dpr = renderer.view ? renderer.view.dpr : 1;
      // v1.6.0: dpr 은 소수 한 자리 고정 표시 ('d1.0') — MAX_DPR 1.0 실기 렉 비교 확인용
      var txt = 'P' + pMs.toFixed(1) + '(' + pmax.toFixed(1) + ') R' + rMs.toFixed(1) + '(' + rmax.toFixed(1) + ') U' + uMs.toFixed(1) + '(' + umax.toFixed(1) + ') M' + Math.round(m) + ' ' + frames + 'fps d' + Number(dpr).toFixed(1);
      if (perfEl.textContent !== txt) { perfEl.textContent = txt; perf.writes++; }
      var lvl = m > 33 ? 'bad' : (m > 20 ? 'warn' : 'ok');
      if (perfEl.getAttribute('data-lvl') !== lvl) perfEl.setAttribute('data-lvl', lvl);
    }
  }
  root.PinballPerf = {
    SHOW_PERF_HUD: SHOW_PERF_HUD,
    intervalMs: 250, maxWindowMs: 2000, warnMs: 20, badMs: 33,
    element: perfEl,
    isOn: function () { return perfOn; },
    setOn: function (v) { return setPerfHud(!!v); },
    toggle: function () { return togglePerfHud(); },
    stats: function () {
      return { SHOW_PERF_HUD: SHOW_PERF_HUD, on: perfOn, P: perf.P, R: perf.R, U: perf.U, Pmax: perf.Pmax, Rmax: perf.Rmax, Umax: perf.Umax, M: perf.M, fps: perf.fps, writes: perf.writes, updates: perf.updates, text: perfEl ? perfEl.textContent : '' };
    },
    disable: function () { if (perfEl) perfEl.style.display = 'none'; }
  };
  setPerfHud(perfOn);    // 부팅 시 초기 상태 적용 (기본 OFF → display:none)

  /* ── 메인 루프 (고정 1/60s · dt 클램프 · 최대 4스텝) ────────────── */
  var last = 0, acc = 0;
  function frame(now) {
    root.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = (now - last) / 1000;
    last = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;

    var pOn = perfOn;
    var tP0 = pOn ? perfNow() : 0;
    if (!paused && !manualPause && !codexPause && !chipPause) {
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
      if (stepped || run.flashes.length) {
        playSounds(run.flashes);
        renderer.sync(run, Math.min(dt, 0.05));
      }
    }
    var tP1 = pOn ? perfNow() : 0;
    renderer.draw(run, { plungerCharge: plunger.charge });
    var tR1 = pOn ? perfNow() : 0;
    UI.setPlungerCharge(plunger.down ? plunger.charge : 0);
    UI.update(run);
    if (pOn) {
      var tU1 = perfNow();
      perfTick(now, tP1 - tP0, tR1 - tP1, tU1 - tR1);
    }
  }

  /* 테스트/디버그용 핸들 (Playwright 실측에서 사용) */
  root.PinballApp = {
    getRun: function () { return run; },
    getPlunger: function () { return { down: plunger.down, charge: plunger.charge, keyHeld: !!plunger.keyHeld, touch: !!plunger.touch }; },
    keys: { down: keyDown },
    pause: pauseGame,
    resume: resumeGame,
    isPaused: function () { return manualPause || paused || codexPause || chipPause; },
    isCodexPaused: function () { return !!codexPause; },
    isManualPaused: function () { return manualPause; },
    isChipPaused: function () { return !!chipPause; },
    isPausedByChip: function () { return !!pausedByChip; },
    toggleSound: toggleSound,
    setSound: function (on) { var v = AudioFx.setEnabled(!!on); if (UI.setSoundState) UI.setSoundState(v); return v; },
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
      setBossHp: function (n) { run.bossHp = n; },
      startNode: function (type) { startNodeType(type); return run.phase; },
      setCurrency: function (n) { run.currency = n; }
    }
  };

  renderer.reset();
  root.requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
