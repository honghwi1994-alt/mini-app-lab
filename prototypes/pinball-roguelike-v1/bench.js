/* ============================================================================
 * bench.js — 프레임 벤치마크 (Safari vs Pickle 프레임 간격 비교용 최소 계측 모듈)
 * ----------------------------------------------------------------------------
 *  · 물리·게임플레이·렌더 로직 파일(physics/collision/effects/synergy/rewards/
 *    game/render/minicards/main)은 일절 수정하지 않는다. 이 파일은 계측만 한다.
 *  · 진입
 *      1) ⏸ 일시정지 → '성능 벤치마크 열기' 버튼 (index.html #btnBench)
 *      2) URL 직접 진입: ?bench=A|B|C|D  (&dur=10|30  &dom=0|1  &auto=1)
 *  · 조건
 *      A 빈 화면          : rAF 루프만 (캔버스 숨김 · HUD DOM 갱신 OFF)
 *      B 최소 Canvas      : 같은 크기·같은 dpr 캔버스에 원 1개만 매 프레임 이동
 *      C 게임 이펙트 OFF  : 실제 physics.js + game.js 자동 플레이 + renderer.draw
 *                           (파티클·팝업·플래시·trails·사운드·HUD DOM 갱신 OFF)
 *      D 전체 게임 ON     : C + renderer.sync(파티클·팝업·플래시) + UI.update(HUD DOM) + 사운드
 *      (별도 토글) 250ms DOM 텍스트 갱신 ON/OFF — #perfHud 와 같은 반투명 오버레이
 *  · 측정: 예열 3초 자동 제외 → 10초/30초 고정 구간.
 *      측정 중에는 배열 shift()·집계·결과 DOM 갱신 0회. 일반 배열에 push 만 하고
 *      종료 후 1회 집계한다.
 *  · 게임 메인 rAF 루프는 벤치가 열려 있는 동안 게이트로 멈춰 두고(부하 0),
 *    닫으면 그대로 재개한다. 벤치가 닫혀 있을 때 이 모듈은 rAF·타이머 0이다.
 * ========================================================================== */
(function (root) {
  'use strict';
  if (root.PinballBench || !root.PinballApp) return;

  var doc = root.document;
  var P = root.PinballPhysics;
  var G = root.PinballGame;
  var UI = root.PinballUI;
  var App = root.PinballApp;
  var renderer = App.renderer;

  var nativeRAF = root.requestAnimationFrame.bind(root);
  var perfNow = function () {
    return (root.performance && root.performance.now) ? root.performance.now() : Date.now();
  };

  /* ── 메인 rAF 게이트 ─────────────────────────────────────────────────────
   * main.js 의 frame() 은 매 프레임 root.requestAnimationFrame(frame) 을 다시 건다.
   * 이 래퍼는 그 콜백(gameFrameCb)만 잡아서, gate 가 켜져 있는 동안 재등록을 삼킨다.
   * 벤치는 nativeRAF 를 직접 써서 영향받지 않는다. */
  var gameFrameCb = null;
  var gate = false;
  root.requestAnimationFrame = function (cb) {
    if (!gameFrameCb && cb && cb.name === 'frame') gameFrameCb = cb;
    if (gate && cb === gameFrameCb) return 0;   // 메인 루프 재등록 삼킴
    return nativeRAF(cb);
  };

  /* ── 상태 ─────────────────────────────────────────────────────────────── */
  var CONDS = {
    A: { name: '빈 화면', sub: 'rAF 루프만', short: '빈 화면' },
    B: { name: '최소 Canvas', sub: '원 1개만 이동', short: '최소 Canvas' },
    C: { name: '게임 이펙트 OFF', sub: '실제 물리·렌더', short: '이펙트 OFF' },
    D: { name: '전체 게임 ON', sub: '이펙트·HUD·사운드', short: '전체 ON' }
  };
  var WARMUP_MS = 3000;
  var BENCH_SEED = 20261231;
  var state = {
    open: false,
    phase: 'idle',          // idle | running | done
    cond: 'D',
    durSec: 30,
    dom250: false,
    sound: true,
    token: 0
  };
  var lastResult = null;
  var busy = null;          // 진행 중 측정의 내부 핸들
  var el = {};              // DOM 참조

  /* ── DOM · CSS 주입 ────────────────────────────────────────────────────── */
  var CSS = [
    '#screenBench { z-index: 60; }',
    '#screenBench.hidden { display: none; }',
    '#benchChip { position: fixed; right: 5px; top: calc(env(safe-area-inset-top) + 4px); z-index: 70;',
    '  pointer-events: none; padding: 1px 4px; border-radius: 5px; background: rgba(4,10,24,.55);',
    "  font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; font-size: 9px; line-height: 1.25;",
    '  color: #94a3b8; letter-spacing: -.2px; white-space: pre; font-variant-numeric: tabular-nums; }',
    '#benchChip.hidden { display: none; }',
    'body.bench-run #app > .overlay { display: none !important; }',
    'body.bench-run #perfHud, body.bench-run #btnPause, body.bench-run #pausedNote { display: none !important; }',
    'body.bench-run:not(.bench-d) #banner { display: none !important; }',
    'body.bench-run #screenBench { display: none !important; }',
    'body.bench-a #app { visibility: hidden !important; }',
    'body.bench-b #hud, body.bench-b #bottomHud { visibility: hidden !important; }',
    '#btnBench { margin-top: 8px; width: 100%; min-height: 44px; border-radius: 13px;',
    '  border: 1px dashed rgba(125,211,252,.5); background: rgba(10,20,38,.7); color: #7dd3fc;',
    '  font-size: 13px; font-weight: 800; letter-spacing: .2px; touch-action: manipulation; }',
    '#btnBench:active { transform: scale(.98); filter: brightness(1.2); }',
    '#screenBench .bnHead { flex: 0 0 auto; }',
    '#screenBench code { font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: #bae6fd; }',
    '.bnConds { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-bottom: 2px; }',
    '.bnCond { display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 7px 9px; text-align: left;',
    '  border-radius: 12px; border: 1.5px solid rgba(148,163,184,.35); background: rgba(10,20,38,.85); color: #cbd5e1;',
    '  touch-action: manipulation; }',
    '.bnCond b { flex: 0 0 auto; width: 26px; height: 26px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;',
    '  font-family: ui-monospace, Menlo, monospace; font-size: 14px; font-weight: 900; background: rgba(148,163,184,.2); color: #e2e8f0; }',
    '.bnCond span { display: flex; flex-direction: column; min-width: 0; font-size: 12.5px; font-weight: 800; line-height: 1.25; color: #f1f5f9; }',
    '.bnCond small { font-size: 10.5px; font-weight: 700; color: #94a3b8; }',
    '.bnCond.sel { border-color: #fde047; background: rgba(253,224,71,.10); box-shadow: 0 0 12px rgba(253,224,71,.25); }',
    '.bnCond.sel b { background: #fde047; color: #2b1a04; }',
    '.bnSeg { display: flex; gap: 6px; margin-bottom: 2px; }',
    '.bnSeg button { flex: 1 1 0; min-height: 44px; border-radius: 11px; border: 1.5px solid rgba(148,163,184,.35);',
    '  background: rgba(10,20,38,.85); color: #cbd5e1; font-size: 13px; font-weight: 800; touch-action: manipulation; }',
    '.bnSeg button.sel { border-color: #7dd3fc; background: rgba(56,189,248,.16); color: #e0f2fe; }',
    '.bnNote { margin: 10px 0 2px; font-size: 11px; line-height: 1.45; color: #94a3b8; font-weight: 600; }',
    '.bnWarn { margin: 4px 0 6px; font-size: 11px; font-weight: 800; color: #fbbf24; }',
    '.bnBig { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }',
    '.bnBig > div { padding: 7px 10px; border-radius: 10px; background: rgba(10,20,38,.85); border: 1px solid rgba(56,189,248,.3); min-width: 0; }',
    '.bnBig span { display: block; font-size: 10px; font-weight: 700; color: #94a3b8; }',
    '.bnBig b { font-family: ui-monospace, Menlo, monospace; font-size: 19px; font-weight: 800; color: #f8fafc; font-variant-numeric: tabular-nums; }',
    '.bnGrid { display: grid; gap: 5px; margin-bottom: 2px; }',
    '.bnGrid.five { grid-template-columns: repeat(5, 1fr); }',
    '.bnGrid.three { grid-template-columns: repeat(3, 1fr); }',
    '.bnGrid > div { padding: 5px 4px; border-radius: 9px; background: rgba(10,20,38,.85); border: 1px solid rgba(148,163,184,.22); min-width: 0; text-align: center; }',
    '.bnGrid span { display: block; font-size: 9.5px; font-weight: 700; color: #94a3b8; white-space: nowrap; }',
    '.bnGrid b { display: block; font-family: ui-monospace, Menlo, monospace; font-size: 12px; font-weight: 800; color: #f8fafc; font-variant-numeric: tabular-nums; white-space: nowrap; }',
    '.bnSpike { display: flex; align-items: baseline; gap: 7px; padding: 4px 0; border-bottom: 1px dashed rgba(148,163,184,.18); font-family: ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }',
    '.bnSpike:last-child { border-bottom: none; }',
    '.bnSpike b { width: 58px; font-size: 11.5px; color: #f87171; font-weight: 800; }',
    '.bnSpike span { width: 62px; font-size: 11.5px; color: #f8fafc; font-weight: 800; }',
    '.bnSpike small { font-size: 10.5px; color: #94a3b8; white-space: nowrap; }',
    '#benchOut { width: 100%; min-height: 120px; margin: 4px 0 2px; padding: 8px 9px; border-radius: 10px;',
    '  border: 1px solid rgba(148,163,184,.3); background: rgba(4,10,24,.85); color: #cbd5e1;',
    "  font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; font-size: 10.5px; line-height: 1.4;",
    '  resize: vertical; user-select: text; -webkit-user-select: text; touch-action: auto; }',
    '.bnBtns { display: flex; gap: 8px; }',
    '.bnBtns .bigBtn { flex: 1 1 0; min-height: 46px; font-size: 15px; }',
    '#benchCopyMsg.ok { color: #6ee7b7; }',
    '#benchCopyMsg.fail { color: #fca5a5; }',
    '.bnMsg { font-size: 12px; font-weight: 700; color: #fbbf24; margin: 6px 0; min-height: 1em; }'
  ].join('\n');

  function buildUI() {
    var st = doc.createElement('style');
    st.id = 'benchStyle';
    st.textContent = CSS;
    doc.head.appendChild(st);

    var chip = doc.createElement('div');
    chip.id = 'benchChip';
    chip.className = 'hidden';
    chip.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(chip);

    var sec = doc.createElement('section');
    sec.id = 'screenBench';
    sec.className = 'overlay hidden';
    sec.setAttribute('aria-label', '프레임 벤치마크');
    sec.innerHTML =
      '<div class="bnHead">' +
        '<span class="ovVer">FRAME BENCH</span>' +
        '<h2 class="ovTitle">프레임 벤치마크</h2>' +
        '<p class="ovSub">Safari vs Pickle 프레임 간격 비교 — 게임 로직은 그대로 두고 계측만 한다.</p>' +
      '</div>' +
      '<div id="benchSetup">' +
        '<div class="ovSection">측정 조건</div>' +
        '<div class="bnConds" id="benchConds">' +
          '<button type="button" class="bnCond" data-cond="A"><b>A</b><span>빈 화면<small>rAF 루프만</small></span></button>' +
          '<button type="button" class="bnCond" data-cond="B"><b>B</b><span>최소 Canvas<small>원 1개만 이동</small></span></button>' +
          '<button type="button" class="bnCond" data-cond="C"><b>C</b><span>게임 이펙트 OFF<small>실제 물리·렌더</small></span></button>' +
          '<button type="button" class="bnCond" data-cond="D"><b>D</b><span>전체 게임 ON<small>이펙트·HUD·사운드</small></span></button>' +
        '</div>' +
        '<div class="ovSection">측정 시간 (예열 3초 자동 제외)</div>' +
        '<div class="bnSeg" id="benchDur">' +
          '<button type="button" data-dur="10">10초</button>' +
          '<button type="button" data-dur="30">30초</button>' +
        '</div>' +
        '<div class="ovSection">250ms DOM 텍스트 갱신 (perfHud 와 같은 오버레이)</div>' +
        '<div class="bnSeg" id="benchDom">' +
          '<button type="button" data-dom="0">OFF</button>' +
          '<button type="button" data-dom="1">ON</button>' +
        '</div>' +
        '<div class="ovSection">소리 (D 조건)</div>' +
        '<div class="bnSeg" id="benchSound">' +
          '<button type="button" data-snd="0">OFF</button>' +
          '<button type="button" data-snd="1">ON</button>' +
        '</div>' +
        '<p class="bnNote">C·D 는 실제 physics.js + game.js 로 게임을 자동으로 굴리며 측정한다(자동 발사·자동 플리퍼). ' +
          '측정 중에는 배열 <code>shift()</code>·집계·결과 DOM 갱신을 하지 않고, 끝난 뒤 한 번에 계산한다. ' +
          'A·B·C 는 <code>#perfHud</code> 같은 250ms DOM 텍스트 갱신이 OFF 다.</p>' +
        '<div class="bnMsg" id="benchMsg"></div>' +
        '<button type="button" id="btnBenchStart" class="bigBtn gold">측정 시작</button>' +
      '</div>' +
      '<div id="benchResult" class="hidden">' +
        '<div class="ovSection">환경</div>' +
        '<div id="benchEnv" class="listBox"></div>' +
        '<div id="benchSummary"></div>' +
        '<div class="ovSection">&gt;33ms 스파이크 상위 최대 8개</div>' +
        '<div id="benchSpikes" class="listBox"></div>' +
        '<div class="ovSection">복사용 결과 — <span id="benchCopyMsg">아래 텍스트 = 복사 버튼과 동일</span></div>' +
        '<textarea id="benchOut" readonly spellcheck="false" aria-label="벤치마크 결과 텍스트"></textarea>' +
        '<button type="button" id="btnBenchCopy" class="bigBtn">결과 복사</button>' +
        '<div class="bnBtns">' +
          '<button type="button" id="btnBenchAgain" class="bigBtn ghost">다시 측정</button>' +
          '<button type="button" id="btnBenchClose" class="bigBtn ghost">닫기</button>' +
        '</div>' +
      '</div>';
    doc.body.appendChild(sec);

    var id = function (i) { return doc.getElementById(i); };
    el = {
      style: st, chip: chip, sec: sec,
      setup: id('benchSetup'), result: id('benchResult'), msg: id('benchMsg'),
      conds: id('benchConds'), dur: id('benchDur'), dom: id('benchDom'), sound: id('benchSound'),
      start: id('btnBenchStart'), env: id('benchEnv'), summary: id('benchSummary'), spikes: id('benchSpikes'),
      out: id('benchOut'), copy: id('btnBenchCopy'), again: id('btnBenchAgain'), close: id('btnBenchClose'),
      copyMsg: id('benchCopyMsg')
    };

    el.conds.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.bnCond') : null;
      if (!b) return;
      state.cond = b.getAttribute('data-cond');
      syncSetup();
    });
    el.dur.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      state.durSec = Number(b.getAttribute('data-dur')) === 10 ? 10 : 30;
      syncSetup();
    });
    el.dom.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      state.dom250 = b.getAttribute('data-dom') === '1';
      syncSetup();
    });
    el.sound.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      state.sound = b.getAttribute('data-snd') === '1';
      syncSetup();
    });
    el.start.addEventListener('click', function () {
      if (state.phase === 'running') return;
      if (root.PinballApp && App.audio && App.audio.unlock) { try { App.audio.unlock(); } catch (e) { /* noop */ } }
      startRun({}).then(function () {}, function () {});
    });
    el.copy.addEventListener('click', copyResult);
    el.again.addEventListener('click', function () {
      el.result.classList.add('hidden');
      el.setup.classList.remove('hidden');
      state.phase = 'idle';
    });
    el.close.addEventListener('click', function () { close(); });

    var bpb = doc.getElementById('btnBench');
    if (bpb) {
      bpb.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      bpb.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (App.audio && App.audio.unlock) { try { App.audio.unlock(); } catch (e) { /* noop */ } }
        open();
      });
    }

    /* 벤치가 열려 있는 동안 게임 키보드 단축키(P/Space/←→/1·2·3)가 게임으로 새지 않게 캡처 단계에서 막는다 */
    root.addEventListener('keydown', function (ev) {
      if (!state.open) return;
      if (ev.key === 'Escape' && state.phase !== 'running') { ev.preventDefault(); ev.stopPropagation(); close(); return; }
      ev.stopPropagation();
    }, true);
    root.addEventListener('keyup', function (ev) {
      if (state.open) ev.stopPropagation();
    }, true);

    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden && state.phase === 'running') {
        try { cancelRun('화면이 가려져 측정이 중단됐다 — 다시 측정해 주세요.'); } catch (e) { /* noop */ }
      }
    });
  }

  function syncSetup() {
    var cs = el.conds.querySelectorAll('.bnCond');
    for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('sel', cs[i].getAttribute('data-cond') === state.cond);
    var ds = el.dur.querySelectorAll('button');
    for (i = 0; i < ds.length; i++) ds[i].classList.toggle('sel', Number(ds[i].getAttribute('data-dur')) === state.durSec);
    var os = el.dom.querySelectorAll('button');
    for (i = 0; i < os.length; i++) os[i].classList.toggle('sel', (os[i].getAttribute('data-dom') === '1') === state.dom250);
    var ss = el.sound.querySelectorAll('button');
    for (i = 0; i < ss.length; i++) ss[i].classList.toggle('sel', (ss[i].getAttribute('data-snd') === '1') === state.sound);
  }

  /* ── 열기 / 닫기 ───────────────────────────────────────────────────────── */
  function open(presetCond) {
    if (state.open) return;
    if (presetCond && CONDS[presetCond]) state.cond = presetCond;
    try { state.sound = !!(App.audio && App.audio.isEnabled && App.audio.isEnabled()); } catch (e) { state.sound = true; }
    state.open = true;
    state.phase = 'idle';
    el.msg.textContent = '';
    el.setup.classList.remove('hidden');
    el.result.classList.add('hidden');
    syncSetup();
    doc.body.classList.add('bench-open');
    el.sec.classList.remove('hidden');
    /* 아래 게임은 완전히 멈춰 둔다 (미니 카드 rAF 포함) */
    if (root.PinballMiniCards) { try { root.PinballMiniCards.stopAll(); } catch (e) { /* noop */ } }
    gate = true;
  }

  function close() {
    if (!state.open) return;
    if (state.phase === 'running') { try { cancelRun(null); } catch (e) { /* noop */ } }
    state.open = false;
    state.phase = 'idle';
    el.sec.classList.add('hidden');
    el.chip.classList.add('hidden');
    doc.body.classList.remove('bench-open', 'bench-run', 'bench-a', 'bench-b', 'bench-c', 'bench-d');
    gate = false;
    /* 일시정지 화면이 떠 있었다면 미니 카드 루프를 다시 살린다 */
    var sp = doc.getElementById('screenPause');
    if (sp && !sp.classList.contains('hidden') && root.PinballMiniCards) {
      try { root.PinballMiniCards.start(doc.getElementById('pauseBody')); } catch (e) { /* noop */ }
    }
    /* 라이브 런 HUD·화면 상태를 되돌린다 (D 가 UI 캐시를 바꿔 놨을 수 있음) */
    try { var live = App.getRun(); if (live && UI.update) UI.update(live); } catch (e) { /* noop */ }
    if (gameFrameCb) { var f = gameFrameCb; nativeRAF(f); }
  }

  /* ── 자동 플레이(실제 게임 상태 유지) ──────────────────────────────────── */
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
      else if (f.kind === 'kickbackSave') name = 'kickback';
      else if (f.kind === 'inlaneReturn') name = 'return';
      else if (f.kind === 'safetyHit') name = 'safety';
      else if (f.kind === 'bloomUp') name = 'bloom';
      if (name) { App.audio.play(name); n++; }
    }
  }

  function resetAuto(loop) {
    loop.flipHold.L = 0; loop.flipHold.R = 0;
    loop.flipUp.L = false; loop.flipUp.R = false;
    loop.flipTimer = 0; loop.flipSide = 'R';
    loop.stepAcc = 0;
  }

  /* 고정 1/60s 스텝 직전에 자동 입력 — 발사 + 볼 근처/주기 플리퍼 */
  function autoInput(run, loop) {
    var w = run.world;
    if (!w) return;
    var lb = P.getLaneBall(w);
    if (lb && Math.abs(lb.vy) < 25 && lb.y > 735) {
      var power = 1500 + (loop.sim.launches % 3) * 250;
      G.launch(run, power);
      loop.sim.launches++;
    }
    var wantL = false, wantR = false, bs = w.balls;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (b.y > 585 && b.y < 735 && b.vy > 40) {
        if (b.x < 200) wantL = true; else wantR = true;
      }
    }
    loop.flipTimer -= P.DT;
    if (loop.flipTimer <= 0) {
      loop.flipTimer = 1.1;
      loop.flipSide = loop.flipSide === 'L' ? 'R' : 'L';
      if (loop.flipSide === 'L') wantL = true; else wantR = true;
    }
    var sides = ['L', 'R'];
    for (var s = 0; s < 2; s++) {
      var side = sides[s];
      var want = side === 'L' ? wantL : wantR;
      if (want) loop.flipHold[side] = 0.12;
      else if (loop.flipHold[side] > 0) loop.flipHold[side] -= P.DT;
      var up = loop.flipHold[side] > 0;
      if (loop.flipUp[side] !== up) {
        G.setFlipper(run, side, up);
        loop.flipUp[side] = up;
        if (up) loop.sim.flips++;
      }
    }
  }

  /* ── 조건별 프레임 작업 ────────────────────────────────────────────────── */
  var miniCtx = null;
  function drawMiniCircle(now) {
    var cv = doc.getElementById('cv');
    if (!cv) return;
    if (!miniCtx || miniCtx.canvas !== cv) miniCtx = cv.getContext('2d');
    var ctx = miniCtx;
    if (!ctx) return;
    var w = cv.width, h = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var t = (now || 0) / 1000;
    var r = Math.max(8, Math.min(w, h) * 0.06);
    var x = w / 2 + Math.cos(t * 2.1) * (w * 0.3);
    var y = h / 2 + Math.sin(t * 1.7) * (h * 0.3);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
  }

  function startRun(opts) {
    opts = opts || {};
    if (state.phase === 'running') return Promise.reject(new Error('bench already running'));
    if (!state.open) open(opts.cond);
    var cond = CONDS[opts.cond] ? opts.cond : state.cond;
    var durSec = opts.durationSec != null ? opts.durationSec : state.durSec;
    var warmMs = opts.warmupMs != null ? opts.warmupMs : (opts.warmupSec != null ? opts.warmupSec * 1000 : WARMUP_MS);
    var durMs = opts.durationMs != null ? opts.durationMs : durSec * 1000;
    var dom250 = opts.dom250 != null ? !!opts.dom250 : state.dom250;
    var soundOn = opts.sound != null ? !!opts.sound : state.sound;

    state.phase = 'running';
    state.token++;
    var token = state.token;

    /* 오디오: D 에서만 벤치 소리 설정을 잠시 적용하고 끝나면 되돌린다 */
    var soundPrev = null;
    if (cond === 'D' && App.audio && App.audio.setEnabled && App.audio.isEnabled() !== soundOn) {
      soundPrev = App.audio.isEnabled();
      App.audio.setEnabled(soundOn);
      if (UI.setSoundState) UI.setSoundState(soundOn);
    }

    var benchRun = null;
    if (cond === 'C' || cond === 'D') {
      benchRun = G.newRun(BENCH_SEED);
      G.startRun(benchRun);
      try { renderer.reset(); } catch (e) { /* noop */ }
    }

    var loop = {
      cond: cond, dom250: dom250, soundOn: soundOn, soundPrev: soundPrev,
      warmMs: warmMs, durMs: durMs, durSec: durSec,
      run: benchRun,
      startTs: 0, rec: false, recStart: 0, prevTs: 0, lastTs: 0, recLastTs: 0,
      chipNext: 0, recN: 0,
      iv: [], t: [], p: [], r: [], u: [],
      stepAcc: 0, flipHold: { L: 0, R: 0 }, flipUp: { L: false, R: false }, flipTimer: 0, flipSide: 'R',
      sim: { steps: 0, launches: 0, flips: 0, restarts: 0, score: 0 },
      hand: null
    };

    /* 화면: 벤치 오버레이 숨기고, 조건별 클래스 + 칩 */
    el.sec.classList.add('hidden');
    el.chip.classList.remove('hidden');
    el.chip.textContent = 'BENCH ' + cond + ' · ' + durSec + 's' + (dom250 ? '' : ' · DOM OFF');
    doc.body.classList.remove('bench-a', 'bench-b', 'bench-c', 'bench-d', 'bench-run');
    doc.body.classList.add('bench-run', 'bench-' + cond.toLowerCase());
    void el.sec.offsetWidth;

    if (cond === 'B') {
      var cv = doc.getElementById('cv');
      if (cv) { miniCtx = cv.getContext('2d'); }
    }

    var p = new Promise(function (resolve, reject) {
      loop.hand = { resolve: resolve, reject: reject };
    });

    busy = loop;

    /* 메인 루프가 최소 1프레임 더 돌아 게이트에 걸리고 화면 클래스가 적용될 때까지 2프레임 기다린다 */
    var waits = 0;
    function kick() {
      if (waits++ < 2) { nativeRAF(kick); return; }
      if (state.token !== token) return;
      loop.startTs = 0;
      nativeRAF(tick);
    }
    nativeRAF(kick);
    return p;

    function finishRun() {
      var rec = loop;
      if (cond === 'C' || cond === 'D') {
        rec.sim.score = benchRun ? benchRun.score : 0;
      }
      /* 오디오 설정 되돌림 */
      if (rec.soundPrev !== null && App.audio && App.audio.setEnabled) {
        App.audio.setEnabled(rec.soundPrev);
        if (UI.setSoundState) UI.setSoundState(rec.soundPrev);
      }
      doc.body.classList.remove('bench-run', 'bench-a', 'bench-b', 'bench-c', 'bench-d');
      el.chip.classList.add('hidden');
      var result = aggregate(rec);
      lastResult = result;
      state.phase = 'done';
      state.token++;              // 이 tick 에서 예약한 다음 nativeRAF 를 무효화
      busy = null;
      showResult(result);
      el.sec.classList.remove('hidden');
      rec.hand.resolve(result);
    }

    function tick(ts) {
      if (state.token !== token) return;
      nativeRAF(tick);
      if (!loop.startTs) loop.startTs = ts;
      if (!loop.rec && ts - loop.startTs >= loop.warmMs) { loop.rec = true; loop.recStart = ts; }
      if (loop.rec && ts - loop.recStart >= loop.durMs) { finishRun(); return; }

      var dt = loop.lastTs ? (ts - loop.lastTs) / 1000 : 0;
      if (dt < 0) dt = 0;
      if (dt > 0.05) dt = 0.05;

      var t0 = perfNow();
      if (cond === 'C' || cond === 'D') {
        loop.stepAcc += dt;
        var guard = 0;
        while (loop.stepAcc >= P.DT && guard < 3) {
          autoInput(benchRun, loop);
          G.stepRun(benchRun);
          loop.sim.steps++;
          loop.stepAcc -= P.DT; guard++;
          if (benchRun.phase !== 'playing') {
            /* 스테이지가 끝나면 새 게임으로 바로 이어서 30초 내내 실제 게임 상태를 유지한다 */
            G.startRun(benchRun);
            loop.sim.restarts++;
            resetAuto(loop);
            try { renderer.reset(); } catch (e) { /* noop */ }
          }
        }
        if (loop.stepAcc > P.DT) loop.stepAcc = P.DT;
        if (cond === 'C') {
          benchRun.flashes.length = 0; benchRun.popups.length = 0; benchRun.banners.length = 0;
        } else {
          if (soundOn && App.audio && App.audio.play) playSounds(benchRun.flashes);
          renderer.sync(benchRun, Math.min(dt, 0.05));
        }
      }
      var t1 = perfNow();

      if (cond === 'B') drawMiniCircle(ts);
      else if (cond === 'C' || cond === 'D') renderer.draw(benchRun, { plungerCharge: 0 });
      var t2 = perfNow();

      if (cond === 'D') {
        UI.setPlungerCharge(0);
        UI.update(benchRun);
      }
      if (dom250 && ts >= loop.chipNext) {
        loop.chipNext = ts + 250;
        var el2 = Math.max(0, (ts - loop.startTs) / 1000);
        el.chip.textContent = 'BENCH ' + cond + ' ' + el2.toFixed(1) + 's/' + durSec + 's';
      }
      var t3 = perfNow();

      if (loop.rec) {
        loop.iv.push(ts - loop.prevTs);
        loop.t.push((ts - loop.recStart) / 1000);
        loop.p.push(t1 - t0);
        loop.r.push(t2 - t1);
        loop.u.push(t3 - t2);
        loop.recN++;
        loop.recLastTs = ts;
      }
      loop.prevTs = ts;
      loop.lastTs = ts;
    }
  }

  function cancelRun(msg) {
    if (!busy) return;
    var rec = busy;
    busy = null;
    state.token++;
    state.phase = 'idle';
    if (rec.soundPrev !== null && App.audio && App.audio.setEnabled) {
      App.audio.setEnabled(rec.soundPrev);
      if (UI.setSoundState) UI.setSoundState(rec.soundPrev);
    }
    doc.body.classList.remove('bench-run', 'bench-a', 'bench-b', 'bench-c', 'bench-d');
    el.chip.classList.add('hidden');
    el.setup.classList.remove('hidden');
    el.result.classList.add('hidden');
    el.sec.classList.remove('hidden');
    if (msg) el.msg.textContent = msg;
    if (rec.hand) rec.hand.resolve(null);
  }

  /* ── 통계 ──────────────────────────────────────────────────────────────── */
  function r1(v) { return v == null ? null : Math.round(v * 10) / 10; }
  function r2(v) { return v == null ? null : Math.round(v * 100) / 100; }

  function pctOf(sorted, p) {
    var n = sorted.length;
    if (!n) return null;
    var k = Math.min(n - 1, Math.max(0, Math.ceil(n * p) - 1));
    return sorted[k];
  }

  function statBlock(arr, cond) {
    if (cond === 'A') return { p95: null, max: null };
    if (cond === 'B') return null; // R 만 따로
    var n = arr.length;
    if (!n) return { p95: null, max: null };
    var s = arr.slice().sort(function (a, b) { return a - b; });
    return { p95: r2(pctOf(s, 0.95)), max: r2(s[n - 1]) };
  }

  function uaKind() {
    var ua = (root.navigator && root.navigator.userAgent) || '';
    if (/CriOS|FxiOS|EdgiOS|OPiOS|SamsungBrowser/.test(ua)) return '기타';
    if (/AppleWebKit/.test(ua) && /Safari\//.test(ua) && !/Android/.test(ua)) return 'Safari';
    if (/AppleWebKit/.test(ua) && !/Safari\//.test(ua)) return 'WKWebView';
    return '기타';
  }

  function isoLocal(d) {
    function p2(x) { return (x < 10 ? '0' : '') + x; }
    var off = -d.getTimezoneOffset();
    var sg = off >= 0 ? '+' : '-';
    var ao = Math.abs(off);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' +
      p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) +
      sg + p2(Math.floor(ao / 60)) + ':' + p2(ao % 60);
  }

  function aggregate(loop) {
    var cond = loop.cond;
    var iv = loop.iv, n = iv.length;
    var sorted = iv.slice().sort(function (a, b) { return a - b; });
    var mn = n ? sorted[0] : null, mx = n ? sorted[n - 1] : null;
    var gt20 = 0, gt33 = 0, gt50 = 0, sum = 0;
    for (var i = 0; i < n; i++) {
      var v = iv[i];
      sum += v;
      if (v > 20) gt20++;
      if (v > 33) gt33++;
      if (v > 50) gt50++;
    }
    var spanMs = (n > 0) ? Math.max(1, loop.recLastTs - loop.recStart) : 1;
    var spanSec = spanMs / 1000;
    var avgHz = n / spanSec;

    /* P/R/U */
    var P_ = null, R_ = null, U_ = null;
    if (cond === 'C' || cond === 'D') {
      P_ = statBlock(loop.p, cond);
      R_ = statBlock(loop.r, cond);
      U_ = statBlock(loop.u, cond);
    } else if (cond === 'B') {
      var sr = loop.r.slice().sort(function (a, b) { return a - b; });
      R_ = { p95: r2(pctOf(sr, 0.95)), max: r2(sr[sr.length - 1]) };
    }

    /* 스파이크: >33ms 상위 최대 8개 (정렬 + slice 는 집계 시점 1회) */
    var spikes = [];
    for (i = 0; i < n; i++) {
      if (iv[i] > 33) {
        spikes.push({
          i: i,
          t: r2(loop.t[i]),
          ms: r1(iv[i]),
          P: (cond === 'C' || cond === 'D') ? r2(loop.p[i]) : null,
          R: (cond === 'B' || cond === 'C' || cond === 'D') ? r2(loop.r[i]) : null,
          U: (cond === 'C' || cond === 'D') ? r2(loop.u[i]) : null
        });
      }
    }
    spikes.sort(function (a, b) { return b.ms - a.ms; });
    spikes = spikes.slice(0, 8).map(function (s) {
      return { t: s.t, ms: s.ms, P: s.P, R: s.R, U: s.U };
    });

    var pct1 = function (c) { return n ? Math.round(c / n * 1000) / 10 : 0; };

    var res = {
      bench: 'pinball-frame-bench-v1',
      when: isoLocal(new Date()),
      ua: uaKind(),
      screen: (root.screen ? root.screen.width + 'x' + root.screen.height : 'n/a'),
      viewport: root.innerWidth + 'x' + root.innerHeight,
      dprDevice: root.devicePixelRatio || 1,
      dprApplied: renderer.view ? renderer.view.dpr : null,
      cond: cond,
      condName: CONDS[cond].name,
      dom250: loop.dom250,
      sound: cond === 'D' ? loop.soundOn : null,
      durationSec: Math.round(loop.durSec * 10) / 10,
      warmupSec: Math.round(loop.warmMs / 100) / 10,
      samples: n,
      measuredSec: r1(spanSec),
      avgRafHz: r1(avgHz),
      note: '※ rAF 콜백 기준 (실제 화면 출력 FPS와 다를 수 있음)',
      intervalMs: {
        min: r1(mn),
        p50: r1(pctOf(sorted, 0.5)),
        p95: r1(pctOf(sorted, 0.95)),
        p99: r1(pctOf(sorted, 0.99)),
        max: r1(mx)
      },
      over: {
        gt20: { n: gt20, pct: pct1(gt20) },
        gt33: { n: gt33, pct: pct1(gt33) },
        gt50: { n: gt50, pct: pct1(gt50) }
      },
      pruMs: { P: P_, R: R_, U: U_ },
      spikes: spikes,
      sim: (cond === 'C' || cond === 'D') ? {
        steps: loop.sim.steps, launches: loop.sim.launches, flips: loop.sim.flips,
        restarts: loop.sim.restarts, score: loop.sim.score
      } : null
    };
    return res;
  }

  /* ── 결과 표시 · 복사 ──────────────────────────────────────────────────── */
  function fnum(v) { return v == null ? '—' : String(v); }
  function pctStr(p) { return (p == null ? '—' : p + '%'); }

  function showResult(res) {
    el.setup.classList.add('hidden');
    el.result.classList.remove('hidden');
    el.copyMsg.textContent = '아래 텍스트 = 복사 버튼과 동일';
    el.copyMsg.className = '';

    var row = function (k, v) { return '<div class="row"><span>' + k + '</span><b>' + v + '</b></div>'; };
    var env = '';
    env += row('UA', res.ua) + row('screen', res.screen) + row('viewport', res.viewport);
    env += row('DPR', res.dprDevice + ' → 적용 ' + fnum(res.dprApplied));
    env += row('조건', res.cond + ' · ' + res.condName);
    env += row('250ms DOM 갱신', res.dom250 ? 'ON' : 'OFF');
    env += row('소리', res.cond === 'D' ? (res.sound ? 'ON' : 'OFF') : '—');
    env += row('측정', res.durationSec + '초 (예열 ' + res.warmupSec + '초 제외)');
    if (res.sim) env += row('자동 플레이', '스텝 ' + res.sim.steps + ' · 발사 ' + res.sim.launches + ' · 플리퍼 ' + res.sim.flips + ' · 재시작 ' + res.sim.restarts);
    el.env.innerHTML = env;

    var cell = function (k, v) { return '<div><span>' + k + '</span><b>' + v + '</b></div>'; };
    var iv = res.intervalMs, ov = res.over, pr = res.pruMs;
    var h = '<div class="bnBig">' +
      '<div><span>샘플 수</span><b>' + res.samples + '</b></div>' +
      '<div><span>평균 rAF Hz</span><b>' + fnum(res.avgRafHz) + '</b></div></div>';
    h += '<p class="bnWarn">' + res.note + '</p>';
    h += '<div class="ovSection">RAF 간격 (ms)</div><div class="bnGrid five">' +
      cell('Min', fnum(iv.min)) + cell('P50', fnum(iv.p50)) + cell('P95', fnum(iv.p95)) + cell('P99', fnum(iv.p99)) + cell('Max', fnum(iv.max)) + '</div>';
    h += '<div class="ovSection">간격 초과</div><div class="bnGrid three">' +
      cell('&gt;20ms', ov.gt20.n + ' (' + pctStr(ov.gt20.pct) + ')') +
      cell('&gt;33ms', ov.gt33.n + ' (' + pctStr(ov.gt33.pct) + ')') +
      cell('&gt;50ms', ov.gt50.n + ' (' + pctStr(ov.gt50.pct) + ')') + '</div>';
    var pruRow = function (name, blk) {
      if (!blk) return '<div class="row"><span>' + name + '</span><b class="none">N/A</b></div>';
      return '<div class="row"><span>' + name + '</span><b>P95 ' + fnum(blk.p95) + ' · Max ' + fnum(blk.max) + '</b></div>';
    };
    h += '<div class="ovSection">동기 JS 시간 P95 / Max (ms)</div><div class="listBox">' +
      pruRow('P 물리·스텝', pr.P) + pruRow('R 렌더', pr.R) + pruRow('U UI·DOM', pr.U) + '</div>';
    el.summary.innerHTML = h;

    if (!res.spikes.length) {
      el.spikes.innerHTML = '<div class="none">33ms 초과 스파이크 없음</div>';
    } else {
      var sh = '';
      for (var i = 0; i < res.spikes.length; i++) {
        var s = res.spikes[i];
        sh += '<div class="bnSpike"><b>+' + s.t.toFixed(2) + 's</b><span>' + s.ms.toFixed(1) + 'ms</span><small>P ' +
          fnum(s.P) + ' · R ' + fnum(s.R) + ' · U ' + fnum(s.U) + '</small></div>';
      }
      el.spikes.innerHTML = sh;
    }
    el.out.value = JSON.stringify(res, null, 1);
  }

  function fallbackCopy() {
    try {
      el.out.focus();
      el.out.select();
      el.out.setSelectionRange(0, el.out.value.length);
      var ok = doc.execCommand && doc.execCommand('copy');
      return !!ok;
    } catch (e) { return false; }
  }

  function copyResult() {
    var text = el.out.value;
    var done = function (ok) {
      el.copyMsg.textContent = ok ? '복사됨 ✓ 채팅에 붙여넣어 주세요' : '복사 실패 — 아래 텍스트를 길게 눌러 전체 선택해 복사';
      el.copyMsg.className = ok ? 'ok' : 'fail';
    };
    /* 1) 먼저 사용자 탭 제스처 안에서 동기 폴백: textarea 전체 선택 + execCommand('copy').
     *    (iPhone Pickle WebView 는 navigator.clipboard 호출을 거절하고, 제스처가 끝난 뒤의
     *     비동기 복사도 막힌다. 실패해도 전체 선택은 남아 있어 길게 눌러 복사할 수 있다.) */
    if (fallbackCopy()) { done(true); return; }
    /* 2) 동기 폴백이 안 되면 Clipboard API (Safari https 보기 전용 링크 등) */
    try {
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
        return;
      }
    } catch (e) { /* noop */ }
    done(false);
  }

  /* ── 부팅 · URL 파라미터 ───────────────────────────────────────────────── */
  buildUI();

  try {
    var qs = new URLSearchParams(root.location.search || '');
    var bc = (qs.get('bench') || '').toUpperCase();
    if (CONDS[bc]) {
      var durQ = Number(qs.get('dur'));
      if (durQ === 10 || durQ === 30) state.durSec = durQ;
      var domQ = qs.get('dom');
      if (domQ === '1' || domQ === '0') state.dom250 = domQ === '1';
      open(bc);
      if (qs.get('auto') === '1') {
        setTimeout(function () { if (state.open && state.phase === 'idle') startRun({}); }, 60);
      }
    }
  } catch (e) { /* noop */ }

  root.PinballBench = {
    version: 'bench-1',
    CONDS: CONDS,
    open: open,
    close: close,
    run: function (opts) { return startRun(opts || {}); },
    cancel: cancelRun,
    isOpen: function () { return state.open; },
    isRunning: function () { return state.phase === 'running'; },
    getState: function () {
      return { open: state.open, phase: state.phase, cond: state.cond, durSec: state.durSec, dom250: state.dom250, sound: state.sound };
    },
    getLastResult: function () { return lastResult; },
    getOutText: function () { return el.out ? el.out.value : ''; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
