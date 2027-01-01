/* ============================================================================
 * render.js — Canvas 2D 렌더링 + 연출 (파티클 · 플래시 · 점수 팝업 · 보스 타격)
 * ----------------------------------------------------------------------------
 *  · 월드 좌표 400x800 을 stage 영역에 맞춰 스케일(레터박스) — v1.3: 700→800 세로 확장 반영.
 *  · game.js 의 run.flashes / run.popups 를 소비해 연출 상태로 바꾼다.
 *  · 장갑 범퍼: 장갑 상태 = 청록 방패 테두리 / 균열 상태 = 금빛 균열 + 맥동.
 *  · v1.3: 파티클 상한 320→120, ctx.font 동일 문자열 캐싱(setFont), 멀티볼 팝업 스태거 오프셋·과밀 시 조기 페이드.
 *  · v1.4: iOS WKWebView 최적화 — 윤곽선 텍스트/점선 전면 제거(어두운 1px 오프셋 텍스트·실선 대체),
 *          정적 레이어(bgCanvas) 오프스크린 캐시 + dpr 1.5 상한, Y-분기 포스트·분기 가이드 정적 렌더.
 *  · v1.6.0 STARFALL GARDEN:
 *      - Canvas dpr 상한 MAX_DPR = 1.5 (1.0 실기 렉 비교 후 원복 — 상수 하나로 관리)
 *      - 시설군 공유 성장 레벨을 v2.1.5: 기물 림 하단 밀착 LV.1/2/3 배지(슬레이트·민트·골드) (별도 시설 HUD 없음)
 *      - 레벨업 순간 시설군 전체 짧은 섬광 + 작은 'LV UP! (0.7s)' 팝업 (큰 배너 금지)
 *  · v1.6.x STARFALL GARDEN 아트 풀세트 (art pass — 물리·좌표·충돌체·로직 무수정):
 *      - 배경(bgCanvas) 캐시 키 = 기하 서명 + stage(1|2|3) → 스테이지 전환/resize 때만 1회 재구축
 *      - 3스테이지 각성 배경(잠든 / 깨어나는 / 별빛 정원) + starfallBotanical.js 덩굴·꽃 (아치 바깥 여백)
 *      - 시설·플리퍼·공·초승달 = starfallSprites.js 오프스크린 사전 캐시 스탬프(레벨 9종 성장)
 *      - VFX 6종 × F1~F5 사전 캐시 프레임 (R.vfx · sync 에서만 스폰 → bench C(이펙트 OFF)에서 0)
 *      - 모든 캔버스 imageSmoothingEnabled = false · 캔버스 그림자 효과 0 · 실시간 그라디언트 0
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.PinballPhysics;
  var W = P.WORLD_W, H = P.WORLD_H;
  /* v1.7.0 판 최대화(2차): 세로 크롭을 아치 꼭대기(40)~드레인(790)에 딱 맞춰 scale 을 최대로 올리고,
   *  가로는 stage 비율에 맞춰 동적으로 넓힌다 → 390×844 / 390×712 모두 좌우 검은 레터박스 0.
   *  테이블 바깥 여백은 황동 외곽 레일·덩굴·꽃(botanical)으로 채운다. */
  /* v1.9.0: 첨부 배경 PNG(bg_stage1~3.png)가 world 0..800 전체에 매핑되므로 크롭 상단을 최소화한다 */
  var VIEW_TOP = 4, VIEW_BOTTOM = 800;
  /* v1.9.0: 배경 PNG 바깥(월드 밖 여백) 프레임 색 — 각 PNG 가장자리 남색과 동일 계열 */
  var STAGE_FRAME_BG = { 1: '#121e2e', 2: '#182535', 3: '#192840', 4: '#0f1c2b' };
  /* v2.1.2: 좌우 여백 밤하늘 그라데이션 팔레트 — 배경 webp 가장자리 실측 톤(edge)을 월드 경계에 그대로 잇고
   *  화면 가장자리(outer)로 갈수록 어두워진다. bgCanvas 1회 베이킹이라 프레임 비용은 0. */
  var SIDE_PAL = {
    1: { edge: '#1e2e3b', mid: '#132230', outer: '#091320' },
    2: { edge: '#1e3444', mid: '#122634', outer: '#08161f' },
    3: { edge: '#0e1824', mid: '#0a121c', outer: '#050b13' },
    4: { edge: '#1a2436', mid: '#111a2a', outer: '#080f1a' }
  };
  /* v1.6.0: Canvas 렌더 dpr 상한 — 실기 렉 비교 실험용 1.0 에서 1.5 로 원복. 상수 하나로 관리 */
  var MAX_DPR = 1.5;
  /* v1.8.1 시각 스프라이트 확대(중앙 밀도·존재감) — 물리 좌표·반지름·히트박스는 그대로,
   *  앵커(중심) 기준으로 그림만 소폭 키운다 (범퍼 +8% / 타깃 +6% / 슬링 +8%). 레일·인레인 침범 없음. */
  var VIS_BUMPER = 1.08, VIS_TARGET = 1.06, VIS_SLING = 1.08;
  /* v2.1: art_flipper 머리 원을 황동 레일 끝단에 "딱 맞물리게" 하는 스테이지별 후퇴량(world).
   *  레일 끝은 스테이지 1~3 에서 피벗보다 12~16 뒤에 있어 머리를 그만큼 뒤로 옮겨 겹치고,
   *  날 끝은 물리 캡슐 끝(f.px + u·(len+8)) 그대로 유지하도록 같은 비율로 확대해 그린다.
   *  보스(4)는 보스 배경의 황동 힌지가 피벗 자체에 있어 후퇴 0. */
  var FLIP_ART_GAP = { 1: 9.5, 2: 7.5, 3: 10.5, 4: 0 };

  function facilityLevel(run, kind) {
    return (run && run.facilityGrowth && run.facilityGrowth[kind] && run.facilityGrowth[kind].lv) || 1;
  }

  /* v2.1.6 기물 라벨 ↔ LV 배지 ↔ 본체 림 간격 (2~3 CSS px 여유) 공용 계산
   *  · 직접 그리는 라벨(스테이지 1·3): 글자 중심 = 림 + 8.6 world(반높이 5.4 → 라벨 아래끝 = 림 + 14.0)
   *  · LV 배지: 폰트 8.2 CSS px 고정 → 반높이 = (8.2/s)*1.26/2 · 라벨 아래끝 + 2.6 CSS + 반높이
   *  · 배경에 라벨이 이미 그려진 스테이지(2 · 보스 4)는 실측 플레이트 아래끝 기준 */
  var LV_FS_CSS = 8.2;
  function lvBadgeHalfH(s) { return (LV_FS_CSS / (s || 1)) * 1.26 / 2; }
  function bumperBadgeDy(stg, r, s) {
    if (stg === 2) return r + 38.0;
    if (stg === 4) return r + 27.0;
    return r + 14.0 + (2.6 / (s || 1)) + lvBadgeHalfH(s);
  }
  function targetBadgeDy(stg, r, s) {
    if (stg === 2) return r + 26.5;
    if (stg === 4) return r + 22.0;
    return r + 14.0 + (2.6 / (s || 1)) + lvBadgeHalfH(s);
  }

  /* ══════════════════════════════════════════════════════════════════
   * v1.7.0 황동 파이프 레일 도우미 (ref3) — 정적 레이어(bgCanvas) 안에서만 1회 사용
   * ══════════════════════════════════════════════════════════════════ */
  var PIPE_PAL = {
    arch:  { body: '#C9A96E', hi: '#FFE9B8', dk: '#6E5228', out: '#091018', glow: 'rgba(201,169,110,0.20)' },
    wall:  { body: '#B9975C', hi: '#F6DFA8', dk: '#5E4620', out: '#091018', glow: 'rgba(201,169,110,0.16)' },
    divider: { body: '#A8895A', hi: '#E8CF9C', dk: '#56421F', out: '#091018', glow: 'rgba(160,130,80,0.16)' },
    laneFloor: { body: '#A8895A', hi: '#E8CF9C', dk: '#56421F', out: '#091018', glow: 'rgba(160,130,80,0.16)' },
    inlane: { body: '#B9975C', hi: '#8CF0CE', dk: '#5E4620', out: '#091018', glow: 'rgba(63,224,197,0.12)' },
    branch: { body: '#B9975C', hi: '#8CF0CE', dk: '#5E4620', out: '#091018', glow: 'rgba(63,224,197,0.12)' },
    outlane: { body: '#A8895A', hi: '#E8CF9C', dk: '#5A4224', out: '#091018', glow: 'rgba(201,169,110,0.14)' },
    frame: { body: '#C9A96E', hi: '#FFE9B8', dk: '#6E5228', out: '#091018', glow: 'rgba(201,169,110,0.18)' }
  };
  function pipeHalf(kind) {
    if (kind === 'arch') return 4.6;
    if (kind === 'wall') return 4.2;
    if (kind === 'divider' || kind === 'laneFloor') return 3.8;
    if (kind === 'inlane') return 3.6;
    if (kind === 'branch') return 3.0;
    if (kind === 'outlane') return 3.4;
    return 3.4;
  }
  function pipePal(kind) { return PIPE_PAL[kind] || PIPE_PAL.outlane; }
  function drawBrassPipe(bg, ax, ay, bx, by, hw, pal) {
    bg.lineCap = 'round';
    // 1) 어두운 외곽선
    bg.strokeStyle = pal.out; bg.lineWidth = hw * 2 + 2.4;
    bg.beginPath(); bg.moveTo(ax, ay); bg.lineTo(bx, by); bg.stroke();
    // 2) 황동 몸통
    bg.strokeStyle = pal.body; bg.lineWidth = hw * 2;
    bg.beginPath(); bg.moveTo(ax, ay); bg.lineTo(bx, by); bg.stroke();
    // 3) 아래·오른쪽 그림자 밴드
    bg.strokeStyle = pal.dk; bg.lineWidth = hw * 1.05;
    bg.beginPath(); bg.moveTo(ax + hw * 0.52, ay + hw * 0.52); bg.lineTo(bx + hw * 0.52, by + hw * 0.52); bg.stroke();
    // 4) 위·왼쪽 하이라이트 밴드
    bg.strokeStyle = pal.hi; bg.lineWidth = hw * 0.72;
    bg.beginPath(); bg.moveTo(ax - hw * 0.48, ay - hw * 0.48); bg.lineTo(bx - hw * 0.48, by - hw * 0.48); bg.stroke();
  }
  function strokeCurve(bg, pts, col, width, dy) {
    bg.strokeStyle = col; bg.lineWidth = width;
    bg.beginPath();
    bg.moveTo(pts[0][0], pts[0][1] + (dy || 0));
    for (var i = 1; i < pts.length; i++) bg.lineTo(pts[i][0], pts[i][1] + (dy || 0));
    bg.stroke();
  }
  /* v1.8.0 ref2: 곡선 황동 파이프 (스우시 가이드 · 인레인 바닥) — 정적 레이어에서 1회 */
  function drawCurvePipe(bg, pts, hw, pal) {
    bg.lineCap = 'round'; bg.lineJoin = 'round';
    strokeCurve(bg, pts, pal.glow, hw * 2 + 9, 0);
    strokeCurve(bg, pts, pal.out, hw * 2 + 2.4, 0);
    strokeCurve(bg, pts, pal.body, hw * 2, 0);
    strokeCurve(bg, pts, pal.dk, hw * 1.05, hw * 0.52);
    strokeCurve(bg, pts, pal.hi, hw * 0.72, -hw * 0.46);
  }
  function isCurveSeg(kind) {
    return kind === 'swooshL' || kind === 'swooshR' || kind === 'infloorL' || kind === 'infloorR' || kind === 'slingwall';
  }
  function drawBrassBoss(bg, x, y, r) {
    bg.beginPath(); bg.arc(x, y, r + 1.6, 0, Math.PI * 2);
    bg.fillStyle = '#091018'; bg.fill();
    bg.beginPath(); bg.arc(x, y, r, 0, Math.PI * 2);
    bg.fillStyle = '#B9975C'; bg.fill();
    bg.beginPath(); bg.arc(x, y, r * 0.72, 0, Math.PI * 2);
    bg.fillStyle = '#E8CF9C'; bg.fill();
    bg.beginPath(); bg.arc(x, y, r * 0.36, 0, Math.PI * 2);
    bg.fillStyle = '#FFFDF5'; bg.fill();
  }

  function create(canvas, stageEl) {
    var ctx = canvas.getContext('2d');
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* noop */ }
    /* v1.3: 같은 font 문자열은 다시 대입하지 않는다 (iOS WebView 상태 변경 비용 절감) */
    var lastFont = '';
    function setFont(f) {
      if (f !== lastFont) { ctx.font = f; lastFont = f; R.fontWrites++; }
    }
    /* v1.4: 정적 레이어 오프스크린 캔버스 — 배경 그라디언트·도트 그리드·외벽/아치/분리벽/레일·분기 포스트·분기 가이드는
       리사이즈/테이블 변경 시 1번만 그리고, 매 프레임 drawImage 1회로 복사한다 (iPhone CoreGraphics 병목 절감) */
    var bgCanvas = (typeof document !== 'undefined' && document.createElement) ? document.createElement('canvas') : null;
    var bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
    var bgW = -1, bgH = -1, bgDpr = -1, bgTable = null, bgSig = '', bgStage = 0;
    var bgLayoutTbl = null, bgLayoutCount = '', bgLayoutSig = '';
    var bgImgTag = 0;
    var bgViewTag = '';
    /* v1.9.0: 첨부 3스테이지 배경 PNG 직접 출력 — 부팅 시 비동기 프리로드, 로드 완료 시 정적 레이어 1회 재구축 */
    var BG_SRC = ['bg_stage1.webp', 'bg_stage2.webp', 'bg_stage3.webp', 'bg_boss.webp'];
    var bgImgs = [null, null, null, null], bgLoadStarted = false;
    function preloadBg() {
      if (bgLoadStarted || typeof root.Image === 'undefined') return;
      bgLoadStarted = true;
      for (var bi = 0; bi < 4; bi++) {
        (function (bi2) {
          var im = new root.Image();
          im.onload = function () { bgImgs[bi2] = im; bgW = -1; bgH = -1; bgDpr = -1; };   // 다음 프레임 재구축
          im.onerror = function () { /* 로드 실패 시 배경 프레임 색만 남는다 */ };
          im.src = BG_SRC[bi2];
        })(bi);
      }
    }
    /* v1.6.x 아트: 오프스크린 사전 캐시 스프라이트(VFX 포함) — 매 프레임 굽지 않는다 */
    var ART = root.PinballArt || null;      // v2.0: 드라이브 풀아트 PNG (공·플리퍼·시설 9프레임·VFX 12프레임)
    var SF = null, SB = null;
    var gradVignette = null;

    /* v1.6.x: 글리프 예열 — 팝업·연출 문자가 처음 그려질 때만 튀던 텍스트 래스터라이즈 비용을
     *  부팅 시 offscreen 캔버스로 한 번 그려 미리 데운다 (D 조건 R max 10~19ms 원인 제거 · 화면 변화 0).
     *  폰트 크기 문자열은 실제 draw() 가 쓰는 식과 글자 하나까지 같게 맞춘다. */
    var warmCanvas = null, warmCtx = null, warmKey = '';
    function warmGlyphs() {
      if (typeof document === 'undefined' || !document.createElement) return;
      var s = R.view.scale || 1;
      var key = s.toFixed(4);
      if (key === warmKey) return;
      warmKey = key;
      if (!warmCanvas) {
        warmCanvas = document.createElement('canvas');
        warmCanvas.width = 480; warmCanvas.height = 96;
        warmCtx = warmCanvas.getContext ? warmCanvas.getContext('2d') : null;
      }
      var c = warmCtx;
      if (!c) return;
      var JBM = '"JetBrains Mono", ui-monospace, Menlo, monospace';
      var PRE = 'Pretendard, -apple-system, sans-serif';
      function w(font, txt) { c.font = font; c.fillText(txt, 4, 60); }
      // 상시 표시 문자 (범퍼·타깃 번호, 힌트, 잠금 배지)
      w('700 12px ' + JBM, 'ABC!');
      w('800 13px ' + JBM, '123');
      w('800 9px ' + PRE, '약점');
      w('900 6.5px ' + PRE, '▲');
      w('800 10px ' + JBM, '▲');
      w('900 7px ' + PRE, 'S');
      w('800 ' + (9.5 / s).toFixed(2) + 'px ' + PRE, '길게 눌러 발사');
      w('900 ' + (10.5 / s).toFixed(2) + 'px ' + JBM, '0123');
      w('900 9px ' + JBM, 'S L O W');
      w('800 7px ' + JBM, '−15%');
      // 팝업·연출 문자 (이펙트 ON 경로에서만 처음 등장)
      w('900 9.5px ' + JBM, 'COMBO');
      w('900 23px ' + JBM, '× 0123456789');
      w('900 27px ' + JBM, '× 0123456789');
      w('800 11px ' + PRE, '+0123456789 ✦ ✧');
      w('800 12px ' + PRE, '+0123456789 ✦ ✧');
      w('800 12.5px ' + PRE, '+0123456789 ✦ ✧ 장갑 해제! 장갑 파괴! 순차 완성! 순차 단계!');
      w('900 15px ' + PRE, '-10 HP (가상)');
      w('900 13px ' + PRE, '-10 HP (환산)');
      w('800 12px ' + PRE, '-2 HP (가상) (환산)');
      w('800 11px ' + PRE, '정예전 기믹 · 장갑 2타 파괴 +600 · 순차 1→2→3 +1,000');
      w('800 10px ' + PRE, '순차');
      w('900 26px ' + PRE, 'SAVE! 구제!');
      w('800 12px ' + PRE, '왼쪽 아웃레인 구제');
      w('900 ' + (11 / s).toFixed(2) + 'px ' + PRE, 'LV UP!');
      w('900 ' + (8.2 / s).toFixed(2) + 'px ' + JBM, 'LV.1 LV.2 LV.3');
      w('900 ' + (12.5 / s).toFixed(2) + 'px ' + PRE, 'RETURN!');
      // 구제 팝업 부제 = 보유 효과 이름 (17종) — 한 문자열씩 그려 캔버스 밖으로 잘려 미예열되는 글자가 없게
      var EF = root.PinballEffects;
      if (EF && EF.EFFECTS) {
        for (var i = 0; i < EF.EFFECTS.length; i++) {
          var nm = EF.EFFECTS[i] && EF.EFFECTS[i].name;
          if (nm) w('800 12px ' + PRE, nm);
        }
      }
    }

    /* v1.8.0: PNG 스프라이트(부드러운 픽셀아트) — 그릴 때만 smoothing true → 즉시 false 복귀 */
    function drawPng(img, dx, dy, dw, dh) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.imageSmoothingEnabled = false;
    }

    /* v1.4: 윤곽선 텍스트 대체 — 어두운 1px 오프셋 fillText 1회 + 본문 fillText (고대비 유지) */
    function fillTextCrisp(txt, x, y, color, off) {
      var d = (off == null ? 1.2 : off);
      ctx.fillStyle = 'rgba(4,6,13,0.88)';
      ctx.fillText(txt, x + d, y + d);
      ctx.fillStyle = color;
      ctx.fillText(txt, x, y);
    }

    var R = {
      canvas: canvas, ctx: ctx, stageEl: stageEl,
      view: { w: 0, h: 0, dpr: 1, scale: 1, ox: 0, oy: 0 },
      particles: [],
      trails: {},
      bumperFlash: {},
      targetFlash: {},
      slingFlash: {},
      armorFlash: {},
      flipperFlash: { L: 0, R: 0 },
      laneFlash: 0,
      bossFlash: 0,
      bossShake: 0,
      effectFlash: 0,
      effectColor: '#7dd3fc',
      safetyFlash: 0,
      saveFlash: 0,
      saveColor: '#6ee7b7',
      wideFlash: 0,
      slowFlash: 0,
      comboMilestone: 0,
      comboMilestoneTimer: 0,
      bloomFlash: { bumper: 0, target: 0, sling: 0 },
      objChecks: [],
      clearFlash: 0,
      kickStreak: null,
      popups: [],
      rings: [],
      pulses: [],          // v2.1.3 §21: 16-bit 피격 버스트(오프스크린 도트 스파크·꽃잎 6 + 1프레임 코어) · 최대 3층
      pulseDrops: 0,       // v2.1.2: 연쇄 과다 겹침으로 컷된 펄스 수(검증용)
      trailAge: 0.20,      // v0.9: 혜성 꼬리 리본 수명(s)
      pump: {},            // v2.1.3 §21: 범퍼/타깃 펌프(1.0→1.07→1.0) 남은 시간 키→초
      shakeT: 0, shakeDur: 0.2, shakeAmp: 0, shakeCd: 0,   // v2.1.3 §21: 정수 픽셀 스냅 셰이크(1~2px · 150~250ms · 상한/쿨다운)
      gradBg: null, gradDrain: null,
      lastTime: 0,
      fontWrites: 0,
      particleCap: 120,
      bgHits: 0,          // v1.4: 정적 레이어 캐시 히트 수 (프레임당 drawImage 1회)
      bgRebuilds: 0,      // v1.4: 정적 레이어 재구축 횟수 (리사이즈/테이블·스테이지 변경 시에만 증가)
      stage: 1,           // v1.6.x: 현재 스테이지(1|2|3) — bgCanvas 캐시 키의 일부
      vfx: [],            // v1.6.x: 사전 캐시 VFX 재생 목록 (sync 에서만 스폰 · bench C 에서는 0)
      spritesWarmed: false
    };

    /* v2.0: 스테이지별 뷰 크롭 — 일반/정예는 world 4..800, 보스 아레나(boss-battle.png)는 65..775 로
     *  보스 플레이필드(아치 118 ~ 드레인 722)를 화면 중앙에 맞춘다. 스테이지가 바뀌면 그 때 1회만 재구축. */
    var VIEW_RANGES = { normal: [VIEW_TOP, VIEW_BOTTOM], boss: [65, 775] };
    R._vw = 0; R._vh = 0; R._viewRange = 'normal'; R._viewStage = 1;
    /* v2.1.1: 스테이지별 월드 폭 = 400*sx (원본 crop 비율 복원). 배경 webp 도 같은 비율(ww:800) */
    function viewWorldW() {
      if (P && P.stageWorldWidth) return P.stageWorldWidth(R._viewStage || 1);
      return W;
    }
    function computeView() {
      var w = R._vw, h = R._vh;
      if (!w || !h) return;
      var rng = VIEW_RANGES[R._viewRange] || VIEW_RANGES.normal;
      var top = rng[0], bottom = rng[1];
      var dpr = R.view.dpr || 1;
      var ch = bottom - top;
      var ww = viewWorldW();
      // v2.1.1: contain 스케일 — 진짜 비율의 월드(ww×800)가 가용 stage 영역 안에 등비로 들어온다 (왜곡 0)
      var scale = Math.min(h / ch, w / ww);
      var cw = w / scale;
      var crop = { x0: ww / 2 - cw / 2, y0: top, x1: ww / 2 + cw / 2, y1: bottom };
      R.view = { w: w, h: h, dpr: dpr, scale: scale, ox: -crop.x0 * scale, oy: -crop.y0 * scale, crop: crop, ww: ww };
    }
    R.setViewRange = function (name, stage) {
      name = (name === 'boss') ? 'boss' : 'normal';
      var st = (stage === 2 || stage === 3 || stage === 4) ? stage : 1;
      if (R._viewRange === name && R._viewStage === st) return false;
      R._viewRange = name; R._viewStage = st;
      computeView();
      bgW = -1; bgH = -1; bgDpr = -1;
      return true;
    };

    R.resize = function () {
      var rect = stageEl.getBoundingClientRect();
      var w = Math.max(1, rect.width), h = Math.max(1, rect.height);
      var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);   // v1.6.0: MAX_DPR = 1.5 (1.0 실기 비교 후 원복)
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      lastFont = '';                       // 캔버스 크기 변경은 ctx 상태를 초기화한다
      R._vw = w; R._vh = h;
      R.view.dpr = dpr;
      computeView();
      bgW = -1; bgH = -1; bgDpr = -1;                    // v1.4: 리사이즈 → 정적 레이어 다음 프레임 1회 재구축
      ctx.imageSmoothingEnabled = false;                 // v1.6.x: 픽셀 아트 — 안티앨리어싱 끔 (캔버스 크기 변경이 상태를 초기화하므로 매 resize 마다)
      canvas.style.imageRendering = 'pixelated';         // v2.1: 리사이즈 직후 CSS 픽셀 보간 재적용
      if (bgCtx) bgCtx.imageSmoothingEnabled = false;
      // v2.0: 풀아트 PNG(공·플리퍼·시설·VFX) 비동기 프리로드 — 로드 완료 시 다음 프레임에 자동 반영
      if (ART && ART.preload) { try { ART.preload(); } catch (e) { /* noop */ } }
      preloadBg();                                       // 배경 PNG 4장(스테이지1~3 + 보스) 프리로드
      warmGlyphs();                                      // v1.6.x: 새 scale 의 폰트 크기까지 글리프 예열
      // v1.6.x: 첫 테이블의 정적 레이어(배경·벽)도 여기서 미리 구축 — 게임 시작 첫 프레임의 draw 스파이크 제거
      if (root.PinballCollision && root.PinballCollision.createStageWorld) {
        try { ensureStaticLayer(root.PinballCollision.createStageWorld('normal'), R.stage || 1); } catch (e) { /* noop */ }
      }
    };

    /* v1.6.x: VFX 스폰 — sync(이펙트 ON 경로)에서만 호출된다. bench C(이펙트 OFF)는 sync 를 부르지 않으므로 0
     *  v2.1.7: kind별 동시 재생 상한(VFX_CAP) — 같은 종류가 과밀하면 가장 오래된 것부터 교체 */
    var VFX_CAP = { normal: 5, strong: 4, bumper: 4, combo: 3, multiball: 2 };
    function spawnVfx(type, x, y, count, life, layerBoss, opts) {
      var cap = VFX_CAP[type] || 12;
      var same = 0, oldest = -1;
      for (var vi = 0; vi < R.vfx.length; vi++) {
        if (R.vfx[vi].type === type) { same++; if (oldest < 0) oldest = vi; }
      }
      if (same >= cap && oldest >= 0) R.vfx.splice(oldest, 1);
      if (R.vfx.length >= 24) R.vfx.shift();
      var o = { type: type, x: x, y: y, count: count || 0, age: 0, life: life || 0.3, layerBoss: !!layerBoss };
      if (opts) { for (var ok in opts) o[ok] = opts[ok]; }
      R.vfx.push(o);
    }

    R.burst = function (x, y, n, colors, spMin, spMax, life) {
      var CAP = R.particleCap || 120;      // v1.3: 320→120 (iOS WebView 파티클 부담 절감)
      if (R.particles.length >= CAP) return;
      for (var i = 0; i < n; i++) {
        if (R.particles.length >= CAP) break;
        var a = Math.random() * Math.PI * 2;
        var sp = spMin + Math.random() * (spMax - spMin);
        R.particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: life * (0.6 + Math.random() * 0.6), max: life,
          size: 2 + Math.random() * 2.6,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    };

    R.ring = function (x, y, maxR, color, life, layerBoss) {
      R.rings.push({ x: x, y: y, r: 4, maxR: maxR, life: life, max: life, color: color, layerBoss: !!layerBoss });
    };

    /* v2.1.3 §21: 물리 반응 — 정수 픽셀 스냅 셰이크 (1~2 CSS px · 150~250ms 감쇠 · 상한 2px · 쿨다운 120ms) */
    function addShake(amp, dur) {
      if (R.shakeCd > 0) return false;          // 멀티볼·연쇄 과도 떨림 방지
      R.shakeCd = 0.12;
      amp = Math.max(0, Math.min(2, Math.round(amp || 1)));
      if (amp <= 0) return false;
      R.shakeAmp = Math.max(R.shakeT > 0 ? R.shakeAmp : 0, amp);
      R.shakeDur = Math.min(0.25, Math.max(0.15, dur || 0.2));
      R.shakeT = R.shakeDur;
      return true;
    }
    R.addShake = addShake;

    /* v2.1.7: VFX 5프레임 스프라이트 시트 스펙 — kind별 기본 월드 크기(캔버스 × 0.5 world)
     *  normal 일반 충돌(144px→72) · strong 강한 충돌(192→96) · bumper 범퍼 활성화(160→80)
     *  combo 콤보 발동(176→88) · multiball 멀티볼 발동(240→120)
     *  (v0.9: trail 시트 제거 — 볼 잔상은 좌표 히스토리 추종 테이퍼드 리본으로 대체) */
    var VFX_SHEET = {
      normal:    { n: 5, size: 72,  growFrom: 1.00, growTo: 1.14, alpha: 0.95, fadeAt: 0.60 },
      strong:    { n: 5, size: 96,  growFrom: 0.92, growTo: 1.08, alpha: 0.98, fadeAt: 0.55 },
      bumper:    { n: 5, size: 80,  growFrom: 1.00, growTo: 1.14, alpha: 0.98, fadeAt: 0.58 },
      combo:     { n: 5, size: 88,  growFrom: 1.00, growTo: 1.14, alpha: 0.98, fadeAt: 0.62 },
      multiball: { n: 5, size: 120, growFrom: 1.00, growTo: 1.14, alpha: 0.98, fadeAt: 0.60 }
    };
    var STRONG_BURST_LIFE = 0.34;     // v2.1.7: 강한 충돌(5프레임) 재생 시간 — 프레임당 ~0.068s
    function spawnDotBurst(x, y, size, layerBoss) {
      spawnVfx('strong', x, y, size || 96, STRONG_BURST_LIFE, layerBoss, { seed: Math.random() * 6.283185 });
    }
    R.spawnDotBurst = spawnDotBurst;
    R.VFX_SHEET = VFX_SHEET;
    /* v0.9 혜성 꼬리 리본 — 각 공의 최근 실제 (x,y) 좌표 히스토리(링 버퍼)를 따라가는 테이퍼드 리본.
     *  · 머리(공 쪽) 굵고 밝은 아이보리 → 중간 민트 → 꼬리 끝 골드·투명으로 가늘어짐
     *  · 일정 속도(TRAIL_RIBBON_MIN_SPEED) 이상일 때만 기록·표시 → 저속·플리퍼 정지 접촉 잔상 0
     *  · 쿼드 fill 만 사용 · shadowBlur 0 */
    var TRAIL_RIBBON_MIN_SPEED = 240;   // world/s — 이 미만이면 히스토리 삭제(리본 0)
    var TRAIL_RIBBON_LIFE = 0.20;       // s — 리본 꼬리 수명
    R.TRAIL_GATES = { ribbonMinSpeed: TRAIL_RIBBON_MIN_SPEED, ribbonLife: TRAIL_RIBBON_LIFE };
    /* v2.1.3 §21: 16-bit 충돌 VFX — 사각 도트 스파크·꽃잎 6개 + 1프레임 중심 코어 점등.
     *  · 최대 3버스트(FIFO, 보스는 유지 우선) · 방출은 위쪽 팬(−152°..−32°)만 → 아래의 범퍼 A/B/C 라벨·타깃 번호와 겹침 0
     *  · 스파크 타일은 1회만 오프스크린 캔버스에 픽셀 단위로 캐시(drawImage · imageSmoothingEnabled=false) — 캔버스 그림자 효과 0 */
    var PULSE_LAYERS = 3, PULSE_MLIFE = 0.26, PULSE_CORE = 0.05;
    var SPARK_TILE = 8;
    var sparkAtlas = null;
    var SPARK_COLORS = ['#FFFDF5', '#F3C052', '#3FE0C5', '#FF8C78'];
    var SPARK_SHAPES = [
      [[3, 3, 2, 2]],                                                       // 0 dot (2×2 사각 도트)
      [[3, 1, 2, 2], [2, 2, 4, 2], [1, 3, 6, 2], [2, 4, 4, 2], [3, 5, 2, 2]], // 1 petal (사각 꽃잎 다이아)
      [[3, 1, 2, 2], [2, 2, 4, 4], [1, 3, 6, 2], [3, 5, 2, 2]],             // 2 diamond
      [[3, 0, 2, 8], [2, 1, 4, 6], [1, 2, 6, 4], [0, 3, 8, 2], [2, 2, 4, 4], [3, 3, 2, 2]] // 3 core (1프레임 중심 점등)
    ];
    function ensureSparkAtlas() {
      if (sparkAtlas || typeof document === 'undefined' || !document.createElement) return sparkAtlas;
      var cv = document.createElement('canvas');
      cv.width = SPARK_TILE * SPARK_COLORS.length; cv.height = SPARK_TILE * SPARK_SHAPES.length;
      var g = cv.getContext('2d'); if (!g) return null;
      for (var c = 0; c < SPARK_COLORS.length; c++) {
        for (var sh = 0; sh < SPARK_SHAPES.length; sh++) {
          g.fillStyle = SPARK_COLORS[c];
          var rects = SPARK_SHAPES[sh];
          for (var r = 0; r < rects.length; r++) g.fillRect(c * SPARK_TILE + rects[r][0], sh * SPARK_TILE + rects[r][1], rects[r][2], rects[r][3]);
        }
      }
      sparkAtlas = cv; return cv;
    }
    function drawSparkTile(c2, shapeIdx, colorIdx, cx, cy, size) {
      var at = ensureSparkAtlas(); if (!at) return;
      c2.drawImage(at, colorIdx * SPARK_TILE, shapeIdx * SPARK_TILE, SPARK_TILE, SPARK_TILE,
        cx - size / 2, cy - size / 2, size, size);
    }
    function pushPulse(kind, x, y, r, power) {
      if (R.pulses.length >= PULSE_LAYERS) {
        var drop = 0;
        if (kind !== 'boss') { for (var q = 0; q < R.pulses.length; q++) { if (R.pulses[q].kind !== 'boss') { drop = q; break; } } }
        R.pulses.splice(drop, 1); R.pulseDrops++;
      }
      // 위쪽 팬 방향 6개 — 바깥으로 빠르게 나갔다 감속
      var angs = [-152, -124, -90, -62, -32, -108];
      var colsByKind = {
        bumper: [1, 0, 2, 1, 2, 0], target: [1, 0, 1, 0, 1, 2],
        boss: [3, 3, 0, 3, 3, 3], rollover: [2, 0, 2, 0, 2, 0]
      };
      var cols = colsByKind[kind] || colsByKind.bumper;
      var sparks = [];
      for (var i = 0; i < angs.length; i++) {
        sparks.push({
          a: angs[i] * Math.PI / 180,
          d0: r * 0.86, v: r * (1.5 + (i % 3) * 0.46),
          size: i % 3 === 0 ? 9 : (i % 3 === 1 ? 8 : 6),
          shape: i % 3 === 0 ? 1 : (i % 3 === 1 ? 2 : 0),
          col: cols[i], delay: 0.012 * i
        });
      }
      R.pulses.push({ kind: kind, x: x, y: y, r: r, power: power || 1, age: 0, sparks: sparks });
    }
    R.pushPulse = pushPulse;
    function drawPulseBurst(pu, c2) {
      var age = pu.age;
      if (age < PULSE_CORE) {          // 1프레임 중심 코어 점등 (원형 아님 — 사각 도트 다이아)
        var ck = 1 - age / PULSE_CORE;
        var csz = Math.max(7, Math.round(pu.r * 0.66));
        var cc = pu.kind === 'boss' ? 3 : (pu.kind === 'rollover' ? 2 : 1);
        c2.globalAlpha = 0.95 * ck;
        drawSparkTile(c2, 3, pu.kind === 'boss' ? 3 : 0, pu.x, pu.y, csz);
        c2.globalAlpha = 0.80 * ck;
        drawSparkTile(c2, 2, cc, pu.x, pu.y, Math.round(csz * 1.6));
      }
      for (var s = 0; s < pu.sparks.length; s++) {
        var sp = pu.sparks[s];
        var t = age - sp.delay; if (t < 0) continue;
        var k = t / (PULSE_MLIFE - sp.delay); if (k >= 1) continue;
        var d = sp.d0 + sp.v * (1 - Math.pow(1 - k, 2));
        var px = pu.x + Math.cos(sp.a) * d, py = pu.y + Math.sin(sp.a) * d;
        c2.globalAlpha = Math.max(0, 1 - k * k);
        drawSparkTile(c2, sp.shape, sp.col, px, py, Math.max(2, Math.round(sp.size * (1 - k * 0.5))));
      }
      c2.globalAlpha = 1;
    }

    /* v1.6.0 시설군 좌표 목록 / 중심 — LV UP!·섬광 연출용 (시설 외형·물리와 무관한 연출 전용) */
    function facilityGroupPoints(run, kind) {
      var out = [], tbl = run && run.world && run.world.table;
      if (!tbl) return out;
      var i;
      if (kind === 'bumper') { for (i = 0; i < tbl.bumpers.length; i++) out.push({ x: tbl.bumpers[i].x, y: tbl.bumpers[i].y }); }
      else if (kind === 'target') { for (i = 0; i < tbl.targets.length; i++) if ((tbl.targets[i].kind || 'target') !== 'boss') out.push({ x: tbl.targets[i].x, y: tbl.targets[i].y }); }
      else if (kind === 'sling') { for (i = 0; i < tbl.slings.length; i++) out.push({ x: (tbl.slings[i].ax + tbl.slings[i].bx) / 2, y: (tbl.slings[i].ay + tbl.slings[i].by) / 2 }); }
      return out;
    }
    function groupCenter(pts) {
      if (!pts.length) return { x: 179, y: 300 };
      var sx = 0, sy = 0;
      for (var i = 0; i < pts.length; i++) { sx += pts[i].x; sy += pts[i].y; }
      return { x: sx / pts.length, y: sy / pts.length };
    }

    /* run.flashes / run.popups 소비 + 타이머 감소 */
    R.sync = function (run, dt) {
      R.lastTime = run.time;
      // v2.1: VFX 재생 시간 진행 — dt 누적 기반 고정 프레임 간격(프레임당 life/4 초)으로 끊김 없이 순서대로
      var VFX_N_SYNC = (ART && ART.VFX_N) ? ART.VFX_N : 4;
      for (var vf = R.vfx.length - 1; vf >= 0; vf--) {
        var vfx = R.vfx[vf];
        vfx.age += dt;
        if (vfx.frame == null) { vfx.frame = 0; vfx.acc = 0; }
        var vStepT = vfx.life / VFX_N_SYNC;
        vfx.acc += dt;
        while (vfx.acc >= vStepT && vfx.frame < VFX_N_SYNC - 1) { vfx.acc -= vStepT; vfx.frame++; }
        if (vfx.age >= vfx.life) R.vfx.splice(vf, 1);
      }
      var tabS = run && run.world && run.world.table;
      var CXs = tabS ? (tabS.worldW || 400) / 2 : 179;
      var sxs = tabS ? (tabS.sx || 1) : 1;
      var wwS = (tabS && tabS.worldW) ? tabS.worldW : W;   // v2.1.6: 보스전(450) 포함 월드 폭 기준 클램프
      var fl = run.flashes;
      for (var i = 0; i < fl.length; i++) {
        var f = fl[i];
        var b, t;
        switch (f.kind) {
          case 'bumper':
            b = run.world.table.bumpers[f.idx];
            R.bumperFlash[f.idx] = 0.22;
            if (b) {
              // v2.1.3 §21: 도트 스파크·꽃잎 버스트 + 1~2단 펌프(스프라이트 1.07배) + 1px 셰이크
              pushPulse('bumper', b.x, b.y, b.r, 1);
              if (!f.virtual) {
                R.pump['b' + f.idx] = 0.24;
                addShake(1, 0.18);
                spawnVfx('bumper', b.x, b.y, 80, 0.38, false);
              }
            }
            break;
          case 'target':
            t = run.world.table.targets[f.idx];
            R.targetFlash[f.idx] = 0.26;
            if (t) {
              pushPulse('target', t.x, t.y, t.r, 1);
              if (!f.virtual) {
                R.pump['t' + f.idx] = 0.24;
                addShake(1, 0.16);
                spawnVfx('normal', t.x, t.y, 72, 0.30, false);
              }
            }
            break;
          case 'bossHit':
            t = run.world.table.targets[f.idx];
            R.targetFlash[f.idx] = 0.4;
            R.bossFlash = Math.max(R.bossFlash, 0.45);
            R.bossShake = Math.max(R.bossShake, f.virtual ? 0.12 : 0.32);
            if (t) {
              // v2.1.4: 빨간 원 점멸 링 제거 → 4프레임 도트 폭발 스탬프(보스 약점) + 도트 스파크
              spawnDotBurst(t.x, t.y, 96, true);
              pushPulse('boss', t.x, t.y, t.r, 1.4);
              if (!f.virtual) addShake(2, 0.22);
            }
            break;
          case 'rollover':
            pushPulse('rollover', f.x, f.y, 13, 1);
            break;
          case 'bossDamage':
            R.bossFlash = Math.max(R.bossFlash, 0.4);
            R.bossShake = Math.max(R.bossShake, f.virtual ? 0.1 : 0.3);
            break;
          case 'shieldUp':
            if (!R.gimmickFx) R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 };
            R.gimmickFx.shieldUp = 0.75;
            break;
          case 'shieldBlock':
            if (!R.gimmickFx) R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 };
            R.gimmickFx.block = 0.34;
            addShake(1, 0.14);
            break;
          case 'shieldBreak':
            if (!R.gimmickFx) R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 };
            R.gimmickFx.break = 0.85;
            R.bossFlash = Math.max(R.bossFlash, 0.3);
            if (run.world && run.world.table && run.world.table.targets) {
              for (var sb2 = 0; sb2 < run.world.table.targets.length; sb2++) {
                var sbt = run.world.table.targets[sb2];
                if (sbt.kind === 'boss') { R.burst(sbt.x, sbt.y, 18, ['#F3C052', '#FFE89E', '#3FE0C5', '#FFFDF5'], 110, 360, 0.6); spawnDotBurst(sbt.x, sbt.y, 96); break; }
              }
            }
            break;
          case 'weakMove':
            if (!R.gimmickFx) R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 };
            R.gimmickFx.move = 0.55;
            break;
          case 'sling':
            R.slingFlash[f.idx] = 0.2;
            var s = run.world.table.slings[f.idx];
            if (s) {
              R.burst((s.ax + s.bx) / 2, (s.ay + s.by) / 2, 7, ['#FFE89E', '#C9A96E', '#3FE0C5'], 90, 260, 0.38);
              spawnVfx('strong', (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 96, 0.32, false);
            }
            break;
          case 'flipper':
            /* v2.1.7: 실제 스윙 상승 중 강타(fxHit)에만 발광 — 정지/비활성 플리퍼 단순 접촉 잔상 0 */
            if (f.fxHit) R.flipperFlash[f.side] = 0.13;
            break;
          case 'armorBreak':
            b = run.world.table.bumpers[f.idx];
            R.armorFlash[f.idx] = 0.4;
            if (b) {
              R.burst(b.x, b.y, 12, ['#3FE0C5', '#8CF0CE', '#E0FFF8'], 90, 300, 0.55);
              spawnDotBurst(b.x, b.y, 74);
            }
            break;
          case 'armorDestroy':
            b = run.world.table.bumpers[f.idx];
            R.armorFlash[f.idx] = 0.45;
            if (b) {
              R.burst(b.x, b.y, 18, ['#F3C052', '#FFE89E', '#FF8A3D', '#FFFFFF'], 120, 380, 0.6);
              spawnDotBurst(b.x, b.y, 86);
            }
            break;
          case 'shockwave':
            b = run.world.table.bumpers[f.idx];
            if (b) { spawnDotBurst(b.x, b.y, 92); R.burst(b.x, b.y, 12, ['#D9B8FF', '#F3C052', '#FFFDF5'], 120, 360, 0.5); }
            break;
          case 'chainblast':
            b = run.world.table.bumpers[f.idx];
            if (b) { spawnDotBurst(b.x, b.y, 96); R.burst(b.x, b.y, 14, ['#FF8A3D', '#F3C052', '#FFFDF5'], 120, 380, 0.55); }
            break;
          case 'effect':
            R.effectFlash = 0.6;
            R.effectColor = '#7dd3fc';
            /* v2.1.3: 폭발/카오스 VFX 를 범퍼 행 위쪽 띠로 제한 — 보스전(6구간)은 전용 레이어(범퍼 아래)로 분리 */
            (function () {
              var bumpTop = 999;
              if (tabS && tabS.bumpers) for (var bt = 0; bt < tabS.bumpers.length; bt++) bumpTop = Math.min(bumpTop, tabS.bumpers[bt].y - tabS.bumpers[bt].r);
              var safeY = Math.max(150, bumpTop - 44);
              var bossArena = !!(tabS && tabS.stage === 4);
              if (f.id === 'L26') { R.effectColor = '#B57CFF'; spawnVfx('combo', CXs, Math.min(316, safeY), 96, 0.5, bossArena); }
              else if (f.id === 'L27') { R.effectColor = '#B57CFF'; spawnDotBurst(CXs, Math.min(300, safeY), 104, bossArena); }
              else if (f.id === 'R20' || f.id === 'S13') { R.effectColor = '#FF8A3D'; spawnDotBurst(CXs, Math.min(372, safeY), 96, bossArena); }
            })();
            break;
          case 'synergy':
            R.effectFlash = 0.6;
            R.effectColor = '#a5f3fc';
            break;
          case 'multiballSpawn':
            R.ring(f.x, f.y, 36, '#3FE0C5', 0.4);
            R.burst(f.x, f.y, 10, ['#3FE0C5', '#A8FFF0', '#FFFFFF'], 80, 230, 0.45);
            break;
          case 'multiball':
            R.ring(CXs, 330, 150, '#3FE0C5', 0.5);
            /* v2.1.7: 멀티볼 발동 시트 — 일반/정예는 필드 중앙 하단(640), 보스전은 상단 띠(300 · 전용 레이어) */
            spawnVfx('multiball', CXs, (tabS && tabS.stage === 4) ? 300 : 640, 120, 0.55, !!(tabS && tabS.stage === 4));
            break;
          case 'launch':
            R.laneFlash = 0.2;
            break;
          case 'drain':
            if (f.x != null) R.burst(f.x, 788, 12, ['#f87171', '#fca5a5', '#7f1d1d'], 80, 230, 0.5);
            break;
          case 'bountyClaim':
            t = run.world.table.targets[f.idx];
            if (t) R.burst(t.x, t.y, 14, ['#fde68a', '#fbbf24', '#fff7cc'], 100, 300, 0.55);
            break;
          case 'respawn':
            R.ring(run.world.table.laneX, run.world.table.laneRestY, 22, '#7dd3fc', 0.3);
            break;
          case 'comboMilestone':
            // v1.3: ×5(+300) / ×10(+700) 콤보 마일스톤 — ×10은 더 강한 파티클·도트 폭발 스탬프
            R.burst(f.x, f.y, f.count >= 10 ? 24 : 15, ['#F3C052', '#FF8A3D', '#FFFDF5', '#3FE0C5'], 140, 440, 0.65);
            R.ring(f.x, f.y, f.count >= 10 ? 96 : 66, f.count >= 10 ? '#F3C052' : '#FFE89E', 0.45);
            R.comboMilestone = f.count >= 10 ? 2 : 1;
            spawnVfx('combo', f.x, f.y, f.count >= 10 ? 104 : 88, 0.44, false);
            if (f.count >= 10) spawnVfx('strong', f.x, f.y, 96, 0.34, false);
            break;
          case 'safetyExpire':
            R.ring(f.x != null ? f.x : CXs, f.y != null ? f.y : 768, 60, '#6ee7b7', 0.4);
            R.burst(f.x != null ? f.x : CXs, f.y != null ? f.y : 768, 8, ['#6ee7b7', '#a7f3d0'], 60, 180, 0.4);
            break;
          case 'safetySpawn':
            R.ring(f.x, f.y, 78, '#6ee7b7', 0.55);
            R.ring(f.x, f.y, 46, '#a7f3d0', 0.4);
            R.burst(f.x, f.y, 16, ['#6ee7b7', '#a7f3d0', '#ffffff'], 90, 300, 0.55);
            break;
          case 'safetyHit':
            R.safetyFlash = 0.3;
            R.burst(f.x, f.y, 14, ['#6ee7b7', '#a7f3d0', '#ecfdf5'], 120, 360, 0.5);
            R.ring(f.x, f.y, 54, '#6ee7b7', 0.35);
            break;
          case 'save':
            R.saveFlash = 0.7;
            R.saveColor = f.source === 'S16' ? '#fde68a' : '#6ee7b7';
            R.ring(f.x != null ? f.x : CXs, 784, 150, R.saveColor, 0.55);
            R.ring(f.x != null ? f.x : CXs, 700, 110, R.saveColor, 0.45);
            R.burst(f.x != null ? f.x : CXs, 784, 26, [R.saveColor, '#ffffff', '#bae6fd'], 120, 420, 0.7);
            break;
          case 'starDust':
            // v2.1 [7] 왼쪽 아웃레인 별가루 +1 — 작은 금빛 반짝임 + 짧은 안내
            R.burst(f.x != null ? f.x : 34 * sxs, f.y != null ? f.y : 610, 7, ['#FFE89E', '#FFD36B', '#FFFDF5'], 40, 130, 0.40);
            R.popups.push({ kind: 'info', x: 78 * sxs, y: 596, text: '별가루 +1', color: '#FFE89E', age: 0, life: 0.9 });
            break;
          case 'wideFlip':
            R.wideFlash = 0.6;
            for (var wi = 0; wi < run.world.flippers.length; wi++) {
              var wf = run.world.flippers[wi];
              R.ring(wf.px + Math.cos(wf.angle) * wf.len, wf.py + Math.sin(wf.angle) * wf.len, 46, '#fde047', 0.4);
            }
            break;
          case 'slowField':
            R.slowFlash = 0.6;
            R.ring(CXs, 420, 190, '#7dd3fc', 0.55);
            break;
          case 'n04Ready':
            R.ring(CXs, 610, 70, '#6ee7b7', 0.45);
            break;
          case 'n02Bonus':
            t = run.world.table.targets[f.idx];
            if (t) {
              R.burst(t.x, t.y, 12, ['#fde68a', '#fbbf24', '#fff7cc'], 100, 300, 0.5);
              R.ring(t.x, t.y, 46, '#fde047', 0.35);
            }
            break;
          case 'kickbackSave':
            // v1.5 왼쪽 아웃레인 1회성 구제: 장치에서 인레인 입구로 튕겨 나가는 강한 연출 + SAVE!
            R.saveFlash = 0.7;
            R.saveColor = '#6ee7b7';
            R.kickStreak = { fromX: f.fromX != null ? f.fromX : 28 * sxs, fromY: f.fromY != null ? f.fromY : 748, toX: f.toX != null ? f.toX : 64 * sxs, toY: f.toY != null ? f.toY : 596, life: 0.36, max: 0.36 };
            R.ring(f.fromX != null ? f.fromX : 28 * sxs, f.fromY != null ? f.fromY : 752, 92, '#6ee7b7', 0.5);
            R.ring(f.fromX != null ? f.fromX : 28 * sxs, f.fromY != null ? f.fromY : 752, 54, '#a7f3d0', 0.4);
            R.burst(f.fromX != null ? f.fromX : 28, f.fromY != null ? f.fromY : 748, 22, ['#6ee7b7', '#a7f3d0', '#ffffff', '#bae6fd'], 120, 420, 0.65);
            R.ring(f.toX != null ? f.toX : 64, f.toY != null ? f.toY : 596, 46, '#fde047', 0.4);
            R.burst(f.toX != null ? f.toX : 64, f.toY != null ? f.toY : 596, 14, ['#fde047', '#fef9c3', '#ffffff'], 90, 300, 0.5);
            R.popups.push({ kind: 'save', x: 92, y: 692, text: 'SAVE!', sub: '왼쪽 아웃레인 구제', color: '#6ee7b7', age: 0, life: 1.05 });
            break;
          case 'inlaneReturn':
            // v1.5 인레인 갈림길 생존 피드백 RETURN! — 작고 짧게
            R.ring(f.x, f.y, 26, '#6ee7b7', 0.26);
            R.popups.push({ kind: 'return', x: f.side === 'L' ? f.x + 16 : f.x - 16, y: f.y - 14, text: 'RETURN!', color: '#a7f3d0', age: 0, life: 0.55 });
            break;
          case 'objectiveHit':
            // v1.5 TARGET LOCK 진행 피드백: 적중 순간 짧은 체크 플래시 + 즉시 진행도 갱신
            if (f.x != null) R.objChecks.push({ x: f.x, y: f.y, age: 0, life: 0.34, color: '#fef08a' });
            break;
          case 'objectiveClear':
            // v1.5 도전 완수: 짧은 CLEAR/READY (0.6s) — EFFECT ACTIVATED 배너와 분리
            R.clearFlash = 0.6;
            break;
          case 'bloomUp': {
            // v2.1.5 시설군 레벨업(레벨이 오르는 순간에만): 짧은 황금 플래시 + 'LV UP!' 단발 팝업 0.7초 (큰 배너 없음)
            var kf = f.facility;
            if (R.bloomFlash[kf] != null) R.bloomFlash[kf] = 0.8;
            var grp = facilityGroupPoints(run, kf);
            for (var gi = 0; gi < grp.length; gi++) {
              R.ring(grp[gi].x, grp[gi].y, 64, '#fde68a', 0.5);
              R.burst(grp[gi].x, grp[gi].y, 10, ['#fef08a', '#fde047', '#fbcfe8', '#a7f3d0'], 100, 300, 0.55);
            }
            var gc = groupCenter(grp);
            var boy = kf === 'bumper' ? -34 : (kf === 'target' ? 42 : 58);
            R.popups.push({ kind: 'bloom', x: gc.x, y: gc.y + boy, text: 'LV UP!', lv: f.lv, facility: kf, color: '#F3C052', age: 0, life: 0.7 });
            break;
          }
          default: break;
        }
      }
      fl.length = 0;

      var ps = run.popups;
      for (var k = 0; k < ps.length; k++) {
        var src = ps[k];
        var kind = src.kind || 'info';
        var np = {
          kind: kind, x: src.x, y: src.y, text: src.text, color: src.color, sub: src.sub, source: src.source,
          total: src.total, base: src.base, effect: src.effect, synergy: src.synergy,
          hasEffect: !!src.hasEffect, hasSynergy: !!src.hasSynergy,
          combo: src.combo || 0, milestone: src.milestone || 0, virtual: !!src.virtual,
          ballId: (src.ballId == null ? null : src.ballId), age: 0,
          life: kind === 'hit' ? 1.0 : 1.15
        };
        /* v2.1: 점수·콤보 팝업은 오브젝트 본체를 가리지 않게 위/바깥으로 올려 그린다 */
        if (kind === 'hit' && !src.bossTarget) { np.y = (np.y || 0) - 30; }
        if (kind === 'hit' && src.bossTarget) {
          // v2.1.6 보스전: 점수 팝업은 보스 좌/우 바깥 고정(x=보스±86) · y=보스중심−40(260) — 타이틀(아래끝 190)·WEAKPOINT(위끝 322) 모두 비껴간다
          np.bossTarget = true; np.bossSide = src.bossSide || 0;
          np.x = Math.max(70, Math.min(wwS - 70, np.x));
          np.y = Math.max(232, Math.min(300, np.y));
          // 같은 쪽에 이미 살아 있는 보스 점수 팝업은 즉시 페이드아웃 → COMBO/×N/+300 중복·겹침 0
          for (var qbt = R.popups.length - 1; qbt >= 0; qbt--) {
            var obt = R.popups[qbt];
            if (obt.kind === 'hit' && obt.bossTarget && obt.bossSide === np.bossSide && obt.age < 0.55) {
              obt.life = Math.min(obt.life, obt.age + 0.008);   // 다음 프레임에 즉시 소멸 — 같은 쪽 COMBO/×N/+300 겹침 0
              obt.quickFade = true;
            }
          }
        } else if (kind === 'hit') {
          // 같은 공의 직전 팝업은 빠르게 페이드아웃시켜 교체 (연속 타격 시 팝업 누적 방지)
          for (var q = R.popups.length - 1; q >= 0; q--) {
            var op = R.popups[q];
            if (op.kind === 'hit' && np.ballId != null && op.ballId === np.ballId && op.age < 0.55) {
              op.life = Math.min(op.life, op.age / 0.68 + 0.10);
              op.quickFade = true;
            }
          }
          // v1.3 멀티볼 팝업 겹침 방지: 같은 구역에 최근 팝업이 있으면 방사/스태거 오프셋 후보 중
          //      충돌 없는 자리를 고른다 (0,0 → 좌우 번갈아 위로 쌓기 → 아래쪽 대각).
          var baseX = Math.max(58, Math.min(W - 58, np.x));
          var baseY = Math.max(84, Math.min(H - 96, np.y));
          var STAGGER = [[0, 0], [42, -42], [-42, -42], [42, -84], [-42, -84], [0, -80], [66, -58], [-66, -58]];
          function clashAt(ox, oy) {
            ox = Math.max(58, Math.min(W - 58, ox));
            oy = Math.max(84, Math.min(H - 96, oy));
            for (var q2 = R.popups.length - 1; q2 >= 0; q2--) {
              var o2 = R.popups[q2];
              if (o2.age >= 0.7) continue;
              // v1.8.1: hit 팝업은 'COMBO' + '×N' + 총점 3줄 — 실제 글자 상자로 판정
              var hw = o2.kind === 'hit' ? 70 : 60, hh = o2.kind === 'hit' ? 58 : 40;
              if (Math.abs(o2.x - ox) < hw && Math.abs(o2.y - oy) < hh) return true;
            }
            return false;
          }
          var pick = null;
          for (var si = 0; si < STAGGER.length && !pick; si++) {
            var ox = baseX + STAGGER[si][0], oy = baseY + STAGGER[si][1];
            if (!clashAt(ox, oy)) pick = { x: ox, y: oy, idx: si };
          }
          // 후보가 모두 겹치면(과밀) 위쪽 그리드로 나선 탐색 — 어느 자리도 겹치지 않게
          for (var ring = 0; ring < 4 && !pick; ring++) {
            for (var gy2 = 1; gy2 <= 4 && !pick; gy2++) {
              for (var gx2 = -2; gx2 <= 2 && !pick; gx2++) {
                var fx = baseX + gx2 * 60, fy = baseY - gy2 * 46 - ring * 190;
                if (fy < 84) continue;
                if (!clashAt(fx, fy)) pick = { x: fx, y: fy, idx: -1 };
              }
            }
          }
          if (!pick) pick = { x: baseX, y: 90, idx: -1 };
          np.x = Math.max(58, Math.min(W - 58, pick.x));
          np.y = Math.max(84, Math.min(H - 96, pick.y));
          np.staggerIdx = pick.idx;
          // v2.1.7 콤보 발동 VFX(combo 시트) — ×3 이상 연쇄 타격 팝업 자리. ×5/×10 마일스톤은 comboMilestone 플래시에서 스폰(중복 방지)
          if (np.combo >= 3 && np.combo !== 5 && np.combo !== 10) spawnVfx('combo', np.x, np.y, 88, 0.34, !!np.bossTarget);
        } else if (kind === 'bossDamage') {
          /* v2.1.6: HP 피해 팝업은 '보스 위' 고정열 — 기본 y(260)는 collision 이 보스 림 위 20으로 주며,
           *  아래 재배열 패스가 최대 3개 · 20px 간격 · 타이틀 안전선(214)을 강제한다 (점수 팝업은 좌/우 바깥). */
          np.x = Math.max(56, Math.min(wwS - 56, np.x));
          np.baseX = np.x; np.baseY = np.y;
          R._bdSeq = (R._bdSeq || 0) + 1; np.bdSeq = R._bdSeq;
        } else {
          // info 텍스트도 이전 info 팝업과 가깝지 않게 한 번만 비켜 준다
          for (var q3 = R.popups.length - 1; q3 >= 0; q3--) {
            var o3 = R.popups[q3];
            if (o3.kind === 'info' && o3.age < 0.5 && Math.abs(o3.x - np.x) < 46 && Math.abs(o3.y - np.y) < 18) np.y -= 20;
          }
        }
        R.popups.push(np);
      }
      ps.length = 0;
      /* v2.1.6 보스 -10 HP 팝업 재배열 — 최대 3개(초과 시 가장 오래된 것 제거) · 오래된 것=아래, 새것=위 20px 간격 · y>=214(타이틀 명판 아래끝 190) 유지 */
      (function () {
        var bd = [];
        for (var i3 = 0; i3 < R.popups.length; i3++) if (R.popups[i3].kind === 'bossDamage') bd.push(R.popups[i3]);
        if (!bd.length) return;
        bd.sort(function (a, b) { return (a.bdSeq || 0) - (b.bdSeq || 0); });
        while (bd.length > 3) { var oldP = bd.shift(); var oi = R.popups.indexOf(oldP); if (oi >= 0) R.popups.splice(oi, 1); }
        for (var i4 = 0; i4 < bd.length; i4++) {
          var by4 = (bd[i4].baseY != null) ? bd[i4].baseY : 260;
          bd[i4].y = Math.max(214, by4 - i4 * 22);   // 22 world(≈17 CSS) 간격 — 15px 폰트가 서로 닿지 않게
          var bx4 = (bd[i4].baseX != null) ? bd[i4].baseX : bd[i4].x;
          bd[i4].x = bx4 + ((i4 % 2) ? 2 : -2);
        }
      })();
      // v1.3 동시 과밀 처리: hit 팝업 최대 5개 — 초과분(가장 오래된 것)은 조기 페이드아웃/만료, 전체 14개
      (function () {
        var hits = [];
        for (var i2 = 0; i2 < R.popups.length; i2++) if (R.popups[i2].kind === 'hit') hits.push(i2);
        var excess = hits.length - 5;
        for (var e = 0; e < excess; e++) {
          var idx = hits[e], hp = R.popups[idx];
          if (!hp) continue;
          if (hp.age < 0.12) {
            R.popups.splice(idx, 1);
            for (var j2 = 0; j2 < hits.length; j2++) if (hits[j2] > idx) hits[j2]--;
          } else {
            hp.life = Math.min(hp.life, hp.age / 0.68 + 0.16);
            hp.quickFade = true;
          }
        }
        if (R.popups.length > 14) R.popups.splice(0, R.popups.length - 14);
      })();

      // 타이머
      var dec = function (obj) { for (var key in obj) { if (obj[key] > 0) obj[key] = Math.max(0, obj[key] - dt); } };
      dec(R.bumperFlash); dec(R.targetFlash); dec(R.slingFlash); dec(R.armorFlash); dec(R.bloomFlash);
      R.flipperFlash.L = Math.max(0, R.flipperFlash.L - dt);
      R.flipperFlash.R = Math.max(0, R.flipperFlash.R - dt);
      R.laneFlash = Math.max(0, R.laneFlash - dt);
      R.bossFlash = Math.max(0, R.bossFlash - dt);
      R.bossShake = Math.max(0, R.bossShake - dt);
      R.effectFlash = Math.max(0, R.effectFlash - dt);
      R.safetyFlash = Math.max(0, R.safetyFlash - dt);
      R.saveFlash = Math.max(0, R.saveFlash - dt);
      R.wideFlash = Math.max(0, R.wideFlash - dt);
      R.slowFlash = Math.max(0, R.slowFlash - dt);
      R.clearFlash = Math.max(0, R.clearFlash - dt);
      if (R.gimmickFx) { for (var gk in R.gimmickFx) { if (R.gimmickFx[gk] > 0) R.gimmickFx[gk] = Math.max(0, R.gimmickFx[gk] - dt); } }
      // v2.1.3 §21: 펌프 타이머 · 셰이크 타이머/쿨다운
      for (var pk in R.pump) { R.pump[pk] -= dt; if (R.pump[pk] <= 0) delete R.pump[pk]; }
      if (R.shakeCd > 0) R.shakeCd = Math.max(0, R.shakeCd - dt);
      if (R.shakeT > 0) { R.shakeT = Math.max(0, R.shakeT - dt); if (R.shakeT === 0) R.shakeAmp = 0; }
      if (R.kickStreak) { R.kickStreak.life -= dt; if (R.kickStreak.life <= 0) R.kickStreak = null; }
      for (var oi = R.objChecks.length - 1; oi >= 0; oi--) {
        R.objChecks[oi].age += dt;
        if (R.objChecks[oi].age > R.objChecks[oi].life) R.objChecks.splice(oi, 1);
      }

      // 파티클
      for (var p = R.particles.length - 1; p >= 0; p--) {
        var pt = R.particles[p];
        pt.life -= dt;
        if (pt.life <= 0) { R.particles.splice(p, 1); continue; }
        pt.vy += 420 * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      }
      // 링
      for (var r = R.rings.length - 1; r >= 0; r--) {
        var rg = R.rings[r];
        rg.life -= dt;
        if (rg.life <= 0) { R.rings.splice(r, 1); continue; }
        var kk = 1 - rg.life / rg.max;
        rg.r = 4 + (rg.maxR - 4) * kk;
      }
      // 팝업
      for (var u = R.popups.length - 1; u >= 0; u--) {
        R.popups[u].age += dt;
        if (R.popups[u].age > (R.popups[u].life || 1.15)) R.popups.splice(u, 1);
      }
      if (R.comboMilestone > 0) { R.comboMilestoneTimer = (R.comboMilestoneTimer || 0) + dt; if (R.comboMilestoneTimer > 0.5) { R.comboMilestone = 0; R.comboMilestoneTimer = 0; } }
      // v2.1.2 피격 펄스 나이 진행 · 최대 3층
      for (var pu = R.pulses.length - 1; pu >= 0; pu--) {
        R.pulses[pu].age += dt;
        if (R.pulses[pu].age >= PULSE_MLIFE) R.pulses.splice(pu, 1);
      }
      // v0.9 혜성 꼬리 리본 — 각 공의 최근 실제 (x, y) 좌표 히스토리(링 버퍼). 매 프레임 샘플을 쌓고 수명 지난 것부터 버린다.
      //   일정 속도 미만(저속 굴림·플리퍼 정지 접촉)이면 히스토리를 지워 리본 잔상 0. (구 trail 시트 스폰 제거)
      if (run.world) {
        var seen = {}, bs = run.world.balls, nowT = run.time;
        for (var bi = 0; bi < bs.length; bi++) {
          var ball = bs[bi];
          seen[ball.id] = true;
          var bSpd = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
          if (bSpd < TRAIL_RIBBON_MIN_SPEED) { delete R.trails[ball.id]; continue; }
          var arr = R.trails[ball.id] || (R.trails[ball.id] = []);
          var lp = arr[arr.length - 1];
          if (!lp || ((lp.x - ball.x) * (lp.x - ball.x) + (lp.y - ball.y) * (lp.y - ball.y)) > 0.09 || (nowT - lp.t) > 0.0085) {
            arr.push({ x: ball.x, y: ball.y, t: nowT });
          }
          while (arr.length && (nowT - arr[0].t) > R.trailAge) arr.shift();
          if (arr.length > 40) arr.shift();
        }
        for (var tid in R.trails) if (!seen[tid]) delete R.trails[tid];
      } else {
        R.trails = {};
      }
    };

    R.reset = function () {
      R.particles.length = 0; R.trails = {}; R.popups.length = 0; R.rings.length = 0; R.vfx.length = 0; R.pulses.length = 0;
      R.pump = {}; R.shakeT = 0; R.shakeAmp = 0; R.shakeCd = 0;
      R.bumperFlash = {}; R.targetFlash = {}; R.slingFlash = {}; R.armorFlash = {};
      R.flipperFlash.L = 0; R.flipperFlash.R = 0; R.laneFlash = 0;
      R.bossFlash = 0; R.bossShake = 0; R.effectFlash = 0;
      R.safetyFlash = 0; R.saveFlash = 0; R.wideFlash = 0; R.slowFlash = 0;
      R.comboMilestone = 0; R.comboMilestoneTimer = 0;
      R.pump = {}; R.shakeT = 0; R.shakeAmp = 0; R.shakeCd = 0;
      R.bloomFlash = { bumper: 0, target: 0, sling: 0 };
      R.objChecks.length = 0; R.clearFlash = 0; R.kickStreak = null;
      R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 };
      R.lastLaneHint = null; R._bdSeq = 0;
      R._gradBottom = null; R._gradBottomY = null;
      R.vfxDrawStats = { calls: 0, blended: 0, kinds: {}, last: null };
    };

    /* ---- v1.5 공통 헬퍼 (둥근 사각형 · 체크 표시) ------------------------- */
    function rrPath(x, y, w, h, r) {
      var rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.arc(x + w - rad, y + rad, rad, -Math.PI / 2, 0);
      ctx.lineTo(x + w, y + h - rad);
      ctx.arc(x + w - rad, y + h - rad, rad, 0, Math.PI / 2);
      ctx.lineTo(x + rad, y + h);
      ctx.arc(x + rad, y + h - rad, rad, Math.PI / 2, Math.PI);
      ctx.lineTo(x, y + rad);
      ctx.arc(x + rad, y + rad, rad, Math.PI, Math.PI * 1.5);
      ctx.closePath();
    }

    function drawCheckMark(cx, cy, size, color, keyW) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.55, cy + size * 0.05);
      ctx.lineTo(cx - size * 0.12, cy + size * 0.46);
      ctx.lineTo(cx + size * 0.62, cy - size * 0.48);
      ctx.lineWidth = (keyW || 4.2) / (R.view.scale || 1);
      ctx.strokeStyle = 'rgba(4,8,16,0.9)';
      ctx.stroke();
      ctx.lineWidth = 2.3 / (R.view.scale || 1);
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    /* v2.1.5: 기물 하단 림 밀착 LV 배지 — 3칸 핍 제거.
     *   · Lv.1 슬레이트(#8FA3B6) · Lv.2 민트(#3FE0C5) · Lv.3 골드(#F3C052)
     *   · 정수 기기 픽셀 스냅 · fillRect/fillText만 · 그림자 블러 0 · imageSmoothingEnabled=false 유지 */
    var LV_BADGE_COL = { 1: '#8FA3B6', 2: '#3FE0C5', 3: '#F3C052' };
    function lvBadgeColor(lv) { return LV_BADGE_COL[lv] || LV_BADGE_COL[1]; }
    function drawLvBadge(cx, cy, lv, kind) {
      var n = Math.max(1, Math.min(3, lv || 1));
      var col = lvBadgeColor(n);
      var px = 1 / ((R.view.scale || 1) * (R.view.dpr || 1));   // 1 기기 픽셀 (월드 단위)
      var txt = 'LV.' + n;
      var fs = 8.2 / (R.view.scale || 1);                      // CSS 8.2px 고정
      setFont('900 ' + fs.toFixed(2) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
      var tw = ctx.measureText(txt).width;
      var padX = Math.max(2 * px, Math.round(3 / (R.view.scale || 1) / px) * px);
      var bw = Math.ceil((tw + padX * 2) / px) * px;
      var bh = Math.ceil((fs * 1.26) / px) * px;
      var bx = Math.round((cx - bw / 2) / px) * px;
      var by = Math.round((cy - bh / 2) / px) * px;
      // 바깥 1px 어두운 받침 (림·라벨과 분리)
      ctx.fillStyle = '#04080F';
      ctx.fillRect(bx - px, by - px, bw + 2 * px, bh + 2 * px);
      // 배지 몸통 + 1px 레벨 색 테두리 (Lv.1 은 차분한 슬레이트 면)
      ctx.fillStyle = n === 1 ? 'rgba(20,32,46,0.96)' : '#0C1522';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw, px);                 // 상
      ctx.fillRect(bx, by + bh - px, bw, px);       // 하
      ctx.fillRect(bx, by, px, bh);                 // 좌
      ctx.fillRect(bx + bw - px, by, px, bh);       // 우
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(txt, bx + bw / 2, by + bh / 2 + px);
    }

    /* ---- v1.5 TARGET LOCK: 2중 외곽 링 + 방향 화살표/셰브론 + 번호/진행 배지 ---- *
     *  · 점선·윤곽선 텍스트 금지 (v1.4 최적화 원칙 유지) — 실선 링과 fillText 만 사용
     *  · 외곽선 최소 2~3 CSS px: 모든 두께를 1/scale 로 보정
     *  · 0.8~1.2s 느린 펄스 (1.0s 주기) — 빠른 점멸 없음                     */
    var LOCK_PULSE_PERIOD = 1.0;
    function lockPulse(time) {
      return 0.5 + 0.5 * Math.sin(time * Math.PI * 2 / LOCK_PULSE_PERIOD);
    }

    function drawLockBadge(cx, cy, text, pulse, sub) {
      var s = R.view.scale || 1;
      var fpx = 10.5 / s;                      // CSS 10.5px 고정
      setFont('900 ' + fpx.toFixed(2) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
      var tw = ctx.measureText(text).width;
      var bw = Math.max(14 / s, tw + 7 / s), bh = 13.5 / s;
      var bx = cx - bw / 2, by = cy - bh / 2;
      if (sub) {
        // v2.1.4: 정예 순차 타깃 — 번호 배지 옆 짧은 '순차' 태그 (브라스 프레임 · 픽셀 크기)
        var sfpx = 8.5 / s;
        setFont('800 ' + sfpx.toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
        var sw = ctx.measureText(sub).width + 8 / s, sh = 12 / s;
        var sx0 = bx - 3 / s - sw, sy0 = cy - sh / 2;
        rrPath(sx0 - 1.2 / s, sy0 - 1.2 / s, sw + 2.4 / s, sh + 2.4 / s, 3 / s);
        ctx.fillStyle = 'rgba(4,8,16,0.92)'; ctx.fill();
        rrPath(sx0, sy0, sw, sh, 2 / s);
        ctx.fillStyle = '#0C1522'; ctx.fill();
        ctx.strokeStyle = '#C9A96E'; ctx.lineWidth = 1 / s; ctx.stroke();
        ctx.fillStyle = '#FFE89E';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(sub, sx0 + sw / 2, cy + 0.4 / s);
        setFont('900 ' + fpx.toFixed(2) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
      }
      rrPath(bx - 1.4 / s, by - 1.4 / s, bw + 2.8 / s, bh + 2.8 / s, bh);
      ctx.fillStyle = 'rgba(4,8,16,0.92)'; ctx.fill();
      rrPath(bx, by, bw, bh, bh / 2);
      ctx.fillStyle = pulse > 0.5 ? '#fde047' : '#facc15'; ctx.fill();
      ctx.fillStyle = '#1c1300';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 0.4 / s);
    }

    function drawLockChevron(cx, cy, time, color, ringR) {
      var s = R.view.scale || 1;
      var bob = 1.6 * Math.sin(time * Math.PI * 2 / LOCK_PULSE_PERIOD);
      var ay = cy - ringR - 9 / s + bob;
      var cw2 = 5.6 / s, ch2 = 5 / s;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - cw2, ay - ch2); ctx.lineTo(cx, ay); ctx.lineTo(cx + cw2, ay - ch2);
      ctx.lineWidth = 4.8 / s; ctx.strokeStyle = 'rgba(4,8,16,0.92)'; ctx.stroke();
      ctx.lineWidth = 2.5 / s; ctx.strokeStyle = color; ctx.stroke();
    }

    function drawLockRing(cx, cy, r, tgt, time) {
      var s = R.view.scale || 1;
      var pul = lockPulse(time);
      if (tgt.mode === 'strong') {
        var rr = r + 11 + 1.1 * pul;
        // 부드러운 글로우 (가산 느낌의 반투명 원)
        ctx.beginPath(); ctx.arc(cx, cy, rr + 4.5 / s, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(253,224,71,' + (0.09 + 0.07 * pul).toFixed(3) + ')';
        ctx.fill();
        // 2중 외곽 링: 짙은 키라인 → 밝은 노랑 본체 → 흰 안쪽 링
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.lineWidth = 5.4 / s; ctx.strokeStyle = 'rgba(4,8,16,0.9)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.lineWidth = 2.8 / s; ctx.strokeStyle = pul > 0.5 ? '#fef08a' : '#fde047'; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, rr - 4.4 / s, 0, Math.PI * 2);
        ctx.lineWidth = 1.7 / s; ctx.strokeStyle = 'rgba(255,255,255,' + (0.72 + 0.24 * pul).toFixed(3) + ')'; ctx.stroke();
        drawLockChevron(cx, cy, time, '#fde047', rr);
        // 번호/진행 배지 (링 오른쪽 위) — 정예 순차 타깃은 옆에 '순차' 태그
        var badge = tgt.badge || (tgt.num != null ? String(tgt.num) : null);
        if (badge) drawLockBadge(cx + rr * 0.78, cy - rr * 0.78, badge, pul, tgt.seq ? '순차' : null);
      } else {
        // 복수 유효 대상: 남은 유효 대상 모두 동일한 보조 링 (단일 링 + 짙은 키라인, 화살표 없음)
        var rr2 = r + 8 + 0.7 * pul;
        ctx.beginPath(); ctx.arc(cx, cy, rr2, 0, Math.PI * 2);
        ctx.lineWidth = 4.4 / s; ctx.strokeStyle = 'rgba(4,8,16,0.86)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, rr2, 0, Math.PI * 2);
        ctx.lineWidth = 2.4 / s; ctx.strokeStyle = 'rgba(253,224,71,' + (0.76 + 0.22 * pul).toFixed(3) + ')'; ctx.stroke();
        if (tgt.badge) drawLockBadge(cx + rr2 * 0.78, cy - rr2 * 0.78, tgt.badge, pul, tgt.seq ? '순차' : null);
      }
    }

    /* 플리퍼 TARGET LOCK: 완료(차분한 초록+✓) vs 다음 차례(선명한 노랑 테두리) vs 대기(어두운 회색) */
    function drawFlipperLock(run, fl) {
      if (!fl || !fl.pattern || !fl.states) return;
      var s = R.view.scale || 1;
      var bySide = {};
      for (var i = 0; i < fl.pattern.length; i++) {
        var sd = fl.pattern[i], val = fl.states[i];
        if (bySide[sd] == null) bySide[sd] = val;
        else if (val === 'next') bySide[sd] = 'next';
        else if (val === 'done' && bySide[sd] === 'wait') bySide[sd] = 'done';
      }
      var pul = lockPulse(run.time);
      for (var side in bySide) {
        if (!Object.prototype.hasOwnProperty.call(bySide, side)) continue;
        var f = run.world.flippers[side === 'L' ? 0 : 1];
        if (!f) continue;
        var mx = f.px + Math.cos(f.angle) * f.len * 0.55;
        var my = f.py + Math.sin(f.angle) * f.len * 0.55;
        var rad = Math.max(15, 15 / s);
        var state = bySide[side];
        /* v1.8.1: 플리퍼 실루엣(꽃잎)을 가리는 과도한 원형/이중 링 장식 제거 —
         *  다음 차례는 작은 상단 ∨ 셰브론만, 완료는 작은 ✓ 만 남긴다. */
        if (state === 'next') {
          drawLockChevron(mx, my, run.time, '#fde047', rad);
        } else if (state === 'done') {
          drawCheckMark(mx, my, 9 / s, '#6ee7b7', 4.0);
        }
      }
    }

    /* v1.5.1 보조 플리퍼 목표: 플리퍼 조건 효과가 요구하는 다음 플리퍼에 작은 ∨ 셰브론만 (v1.8.1 — 원형 링 제거, 꽃잎 실루엣 유지) */
    function drawFlipperHint(run, side) {
      var f = run.world.flippers[side === 'L' ? 0 : 1];
      if (!f) return;
      var s = R.view.scale || 1;
      var mx = f.px + Math.cos(f.angle) * f.len * 0.55;
      var my = f.py + Math.sin(f.angle) * f.len * 0.55;
      var rad = Math.max(15, 15 / s);
      var bob = 1.4 * Math.sin(run.time * Math.PI * 2 / LOCK_PULSE_PERIOD);
      var ay = my - rad - 9 / s + bob;
      var cw2 = 4.6 / s, ch2 = 4.2 / s;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(mx - cw2, ay - ch2); ctx.lineTo(mx, ay); ctx.lineTo(mx + cw2, ay - ch2);
      ctx.lineWidth = 4.2 / s; ctx.strokeStyle = 'rgba(4,8,16,0.88)'; ctx.stroke();
      ctx.lineWidth = 2.0 / s; ctx.strokeStyle = 'rgba(253,224,71,0.78)'; ctx.stroke();
    }

    function drawTargetLocks(run, obj) {
      if (!obj || !run.world) return;
      var w = run.world, i;
      if (obj.targets && obj.targets.bumpers) {
        var bs = w.table.bumpers || [];
        for (i = 0; i < bs.length; i++) {
          var bT = obj.targets.bumpers[i];
          if (bT) drawLockRing(bs[i].x, bs[i].y, bs[i].r, bT, run.time);
        }
      }
      if (obj.targets && obj.targets.targets) {
        var ts = w.table.targets || [];
        for (i = 0; i < ts.length; i++) {
          var tT = obj.targets.targets[i];
          if (tT) drawLockRing(ts[i].x, ts[i].y, ts[i].r, tT, run.time);
        }
      }
      if (obj.flipper) drawFlipperLock(run, obj.flipper);
      // v1.5.1: 대표 목표가 플리퍼가 아니거나 다른 쪽일 때 — 보유한 플리퍼 조건 효과의 다음 플리퍼에 연한 노란 링
      if (root.PinballEffects && root.PinballEffects.getFlipperHints) {
        var hints = root.PinballEffects.getFlipperHints(run);
        var covered = {};
        if (obj.flipper && obj.flipper.pattern) {
          for (var fp = 0; fp < obj.flipper.pattern.length; fp++) covered[obj.flipper.pattern[fp]] = true;
        }
        for (var hs in hints) {
          if (Object.prototype.hasOwnProperty.call(hints, hs) && hints[hs] && !covered[hs]) drawFlipperHint(run, hs);
        }
      }
    }

    /* ---- v1.9.0 왼쪽 아웃레인 1회성 구제 장치 — PNG 초승달 위 발광/어두움 오버레이만 ----
     *  배경 PNG 에 초승달+SAVE! 가 이미 그려져 있으므로: 충전 = 민트 은은한 발광, 소모 = 어두운 오버레이. */
    function drawKickbackDevice(run) {
      var w = run.world, kb = w && w.table.kickback;
      if (!kb) return;
      var on = !!kb.charged;
      var cx = (kb.moonX != null) ? kb.moonX : kb.cx + 1;
      var cy = (kb.moonY != null) ? kb.moonY : 737;
      var pul = 0.5 + 0.5 * Math.sin(run.time * 4.2);
      if (on) {
        ctx.beginPath(); ctx.arc(cx, cy, 12 + 1.8 * pul, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(63,224,197,' + (0.09 + 0.08 * pul).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath(); ctx.arc(cx, cy, 8.2 + 1.0 * pul, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(140,240,206,' + (0.14 + 0.11 * pul).toFixed(3) + ')';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(168,255,240,' + (0.32 + 0.24 * pul).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cx, cy, 10.2, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,8,16,0.55)';
        ctx.fill();
      }
    }

    /* ---- v1.6 발사 레인 직접 발사: 스프링 게이지 + v2.1.6 오른쪽 레인 옆 '길게 눌러 발사' 힌트 + 픽셀 화살표 ---- */
    function drawLaneLaunch(run, opts) {
      var w = run.world;
      if (!w) return;
      var ball = P.getLaneBall ? P.getLaneBall(w) : null;
      if (!ball) { R.lastLaneHint = null; return; }
      var s = R.view.scale || 1;
      var chg = Math.max(0, Math.min(1, opts.plungerCharge || 0));
      var lnL = w.table.lane;
      // 스프링 게이지 (공 왼쪽 레인 안) — 스테이지 레인 실측 기준
      var gx = lnL.dividerX + 3.2, gw = 5.0, gTop = lnL.floorY - 84, gBot = lnL.floorY - 34;
      ctx.fillStyle = 'rgba(8,16,30,0.88)';
      ctx.fillRect(gx - 0.9, gTop - 0.9, gw + 1.8, (gBot - gTop) + 1.8);
      ctx.strokeStyle = 'rgba(125,211,252,0.6)'; ctx.lineWidth = 0.9;
      ctx.strokeRect(gx - 0.9, gTop - 0.9, gw + 1.8, (gBot - gTop) + 1.8);
      if (chg > 0.001) {
        var hh = (gBot - gTop) * chg;
        ctx.fillStyle = chg > 0.75 ? '#f97316' : (chg > 0.4 ? '#fde047' : '#38bdf8');
        ctx.fillRect(gx, gBot - hh, gw, hh);
      }
      // 힌트 필 (대기 중일 때만 · 첫 발사 전까지) — v2.1.6: 타깃/슬링을 가리지 않고 오른쪽 발사 레인 옆에 배치
      if (chg <= 0.001 && !w.everLaunched) {
        var txt = '길게 눌러 발사';
        var fpx = 9.5 / s;
        setFont('800 ' + fpx.toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var tw = ctx.measureText(txt).width;
        var ph = 18 / s, padX = 4.5 / s;
        var bw = tw + padX * 2;
        var wwH = w.table.worldW || 400;
        var stgL = w.table.stage || 1;
        var tgs = w.table.targets || [];
        // 타깃 LV 배지 아래끝 / 배지 오른쪽끝 계산
        var maxTB = 0, maxTR = 0, ti, tgL;
        var bHalfW = (2.4 * (8.2 / s) + 6 / s) / 2;       // LV 배지 반폭(world) ≈ (텍스트 2.4em + 패딩 6px CSS)
        for (ti = 0; ti < tgs.length; ti++) {
          tgL = tgs[ti];
          if (tgL.kind === 'boss' || tgL.disabled) continue;
          var bot = tgL.y + targetBadgeDy(stgL, tgL.r, s) + lvBadgeHalfH(s);
          if (bot > maxTB) maxTB = bot;
          if (tgL.x + bHalfW > maxTR) maxTR = tgL.x + bHalfW;
        }
        // 레인 분리벽 옆에 바짝 붙여 배치 — 타깃 배지 오른쪽을 넘지 않게, 분리벽은 넘지 않게
        var bx = lnL.dividerX - 4 - bw;
        var minBx = maxTR + (2 / s);
        if (bx < minBx) bx = minBx;
        if (bx + bw > lnL.dividerX - 1) bx = lnL.dividerX - 1 - bw;
        if (bx < 6) bx = 6;
        // 오른쪽 슬링과 겹치는지 판정 (세그먼트 위 점 샘플 → 사각형 근접)
        var sls2 = w.table.slings || [];
        function pillHitsSling(px0, py0) {
          for (var sk = 0; sk < sls2.length; sk++) {
            var sg = sls2[sk];
            var pts2 = [[sg.ax, sg.ay], [sg.bx, sg.by]];
            for (var q = 0; q < pts2.length; q++) {
              for (var tt = 0; tt <= 10; tt++) {
                var ux = pts2[0][0] + (pts2[1][0] - pts2[0][0]) * (tt / 10);
                var uy = pts2[0][1] + (pts2[1][1] - pts2[0][1]) * (tt / 10);
                if (ux > px0 - 5 && ux < px0 + bw + 5 && uy > py0 - 5 && uy < py0 + ph + 5) return true;
              }
            }
          }
          return false;
        }
        var topW = maxTB + (2 / s);
        if (pillHitsSling(bx, topW)) {
          // 밴드가 좁으면(보스 등) 슬링 윗선 위로 올려 배치 — 타깃 배지 위·본체 옆 여유 공간
          var sTopY = 999;
          for (var si2 = 0; si2 < sls2.length; si2++) {
            var sga = sls2[si2];
            if (Math.max(sga.ax, sga.bx) < bx - 5) continue;
            sTopY = Math.min(sTopY, sga.ay, sga.by);
          }
          var upTop = sTopY - (6 / s) - ph;   // 슬링 윗선과 6 CSS px 여유
          if (upTop > 80) topW = upTop;
        }
        /* v0.9.2: 필이 번호 타깃(원 + LV 배지)에 닿지 않게 — 가로로 겹치는 타깃이 있으면 그 타깃 위로 올려 ≥6 CSS px 여유 */
        var gapT = 6 / s;
        var liftTop = null;
        for (ti = 0; ti < tgs.length; ti++) {
          var tg3 = tgs[ti];
          if (tg3.kind === 'boss' || tg3.disabled) continue;
          var halfExt = Math.max(tg3.r, bHalfW) + (3 / s);
          if (tg3.x + halfExt <= bx || tg3.x - halfExt >= bx + bw) continue;
          var tTop3 = tg3.y - tg3.r;
          var tBot3 = tg3.y + targetBadgeDy(stgL, tg3.r, s) + lvBadgeHalfH(s);
          if (topW < tBot3 + gapT && topW + ph > tTop3 - gapT) {
            var cand3 = tTop3 - gapT - ph;
            if (liftTop === null || cand3 < liftTop) liftTop = cand3;
          }
        }
        if (liftTop !== null && liftTop > 80) topW = liftTop;
        rrPath(bx, topW, bw, ph, ph / 2);
        ctx.fillStyle = 'rgba(4,10,24,0.90)'; ctx.fill();
        ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.3 / s; ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(txt, bx + bw / 2, topW + ph / 2 + 0.5 / s);
        // 공을 가리키는 작은 픽셀 화살표(↘) — 레인 안, 힌트 오른쪽 아래 → 공 쪽
        var arU = 1.2 / s;
        var arX = lnL.dividerX + 11, arY = topW + ph + (3 / s);   // 스프링 게이지(dividerX+3.2~9.1) 오른쪽 — 레인 안에서 공을 가리킴
        var arrowRows = ['XX.....', '.XX....', '..XX..X', '...XX.X', '....XXX', '.....XX', '...XXXX'];
        for (var pass = 0; pass < 2; pass++) {
          ctx.fillStyle = pass === 0 ? 'rgba(4,8,16,0.92)' : '#7dd3fc';
          var off = pass === 0 ? (1 / (s * (R.view.dpr || 1))) : 0;
          for (var ry = 0; ry < arrowRows.length; ry++) {
            var row = arrowRows[ry];
            for (var cx2 = 0; cx2 < row.length; cx2++) {
              if (row.charAt(cx2) !== 'X') continue;
              ctx.fillRect(arX + cx2 * arU - off, arY + ry * arU - off, arU + 2 * off, arU + 2 * off);
            }
          }
        }
        R.lastLaneHint = { x: bx, y: topW, w: bw, h: ph, arrow: { x: arX, y: arY, w: 7 * arU, h: 7 * arU }, ball: { x: ball.x, y: ball.y }, dividerX: lnL.dividerX, stage: stgL };
      } else {
        R.lastLaneHint = null;
      }
    }

    /* v1.1 총점 한 줄: 색 + 출처 표식(✦ 이펙트 / ✧ 시너지) */
    function drawTotalLine(pp, cx, cy, size) {
      var txt = '+' + pp.total;
      var col = '#f8fafc';
      if (pp.hasEffect && !pp.hasSynergy) col = '#fde047';
      else if (!pp.hasEffect && pp.hasSynergy) col = '#c4b5fd';
      var fs = size || 12;
      var font = '800 ' + fs + 'px Pretendard, -apple-system, sans-serif';
      setFont(font);
      var marks = [];
      if (pp.hasEffect) marks.push({ t: '✦', c: '#fbbf24' });
      if (pp.hasSynergy) marks.push({ t: '✧', c: '#c084fc' });
      var wt = ctx.measureText(txt).width, gap = 3, wm = [], total = wt;
      for (var m = 0; m < marks.length; m++) {
        var w2 = ctx.measureText(marks[m].t).width;
        wm.push(w2); total += gap + w2;
      }
      var x0 = cx - total / 2;
      ctx.textAlign = 'left';
      fillTextCrisp(txt, x0, cy, col, 1.2);
      var x = x0 + wt;
      for (var k = 0; k < marks.length; k++) {
        x += gap;
        fillTextCrisp(marks[k].t, x, cy, marks[k].c, 1.1);
        x += wm[k];
      }
      ctx.textAlign = 'center';
    }

    /* v1.1 충돌 피드백: 큰 COMBO ×N(주인공) + 작은 총점 + 출처 표식 */
    function drawHitPopup(pp) {
      var age = pp.age;
      var rise = 20 * Math.min(1, age * 3.2);
      var cx = pp.x, cy = pp.y - rise;
      if (pp.combo > 1) {
        var punch = 1 + 0.55 * Math.exp(-age * 16);              // 확대 → 복귀 펀치
        if (pp.milestone) punch *= 1.18 + 0.22 * Math.exp(-age * 6);
        var fontSize = pp.milestone ? 27 : 23;
        var colCombo = pp.milestone === 7 ? '#fde047' : (pp.milestone ? '#fdba74' : '#f8fafc');
        var label = '×' + pp.combo;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(punch, punch);
        setFont('900 9.5px "JetBrains Mono", ui-monospace, Menlo, monospace');
        ctx.fillStyle = 'rgba(125,211,252,0.95)';
        ctx.fillText('COMBO', 0, pp.milestone ? -25 : -20);
        setFont('900 ' + fontSize + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
        fillTextCrisp(label, 0, 0, colCombo, 1.4);
        ctx.restore();
        // v1.8.0: 큰 ×N 글자(펀치 확대 포함)의 실제 아래끝 + 14px 아래에 총점 줄 — 어떤 콤보에서도 겹침 0
        var halfLabel = (fontSize * punch) / 2;
        drawTotalLine(pp, cx, cy + Math.max(24, halfLabel + 14), 12);
      } else {
        // 가상 타격 등 콤보 없는 충돌: 총점·표식만
        drawTotalLine(pp, cx, cy, pp.virtual ? 11 : 12.5);
      }
    }

    /* ---- v1.6.x 3스테이지 각성 배경 + 황동 레일 (bgCanvas 안에 1회 베이킹) ---- */
    function staticSegStyle(kind) {
      // [넓은 은은한 후광, 본체, 1px 밝은 심] — STARFALL GARDEN 황동 팔레트
      if (kind === 'arch') return ['rgba(201,169,110,0.20)', '#D9B978', '#FFE9B8'];
      if (kind === 'wall') return ['rgba(201,169,110,0.16)', '#C9A96E', '#EFD8A2'];
      if (kind === 'divider' || kind === 'laneFloor') return ['rgba(160,130,80,0.16)', '#A8895A', '#D9BE86'];
      if (kind === 'inlane') return ['rgba(63,224,197,0.10)', '#3E8F84', '#8CF0CE'];
      if (kind === 'branch') return ['rgba(63,224,197,0.10)', '#4A9F92', '#8CF0CE'];
      if (kind === 'outlane') return ['rgba(201,169,110,0.14)', '#8E7448', '#C9A96E'];
      return ['rgba(201,169,110,0.14)', '#A8895A', '#D9BE86'];
    }

    /* 스테이지 각성 단계: 1 잠든 정원 / 2 깨어나는 정원 / 3 별빛 정원 */
    var STAGE_BG = {
      1: { hi: '#0C1626', mid: '#0A121D', lo: '#05080F', dust: 70, ringA: 0.10, dustCol: '#36475A', active: 0, aura: null },
      2: { hi: '#0E2030', mid: '#0A1826', lo: '#05080F', dust: 110, ringA: 0.15, dustCol: '#3F7C78', active: 14, aura: '#3FE0C5' },
      3: { hi: '#13243C', mid: '#0C1A2C', lo: '#06090F', dust: 150, ringA: 0.18, dustCol: '#9A8448', active: 26, aura: '#F3C052' }
    };

    function archYAt(x) {
      var tt = (x - 200) / 186;
      if (tt <= -1 || tt >= 1) return 190;
      return 190 - 150 * Math.sqrt(1 - tt * tt);
    }

    /* 별자리 동심원(점묘) + 별가루 — 스테이지가 깨어날수록 활성 별점이 늘어난다 */
    function drawConstellation(bgC2, stage, st) {
      var cx = 179, cy = 318;
      var radii = [96, 142, 190, 240];
      var seed = 20261231;
      function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
      var ri, k;
      for (ri = 0; ri < radii.length; ri++) {
        var rr = radii[ri];
        var n = Math.floor(rr * 0.42);
        for (k = 0; k < n; k++) {
          var a = (k / n) * Math.PI * 2 + ri * 0.37;
          var px2 = cx + Math.cos(a) * rr, py2 = cy + Math.sin(a) * rr;
          if (py2 < archYAt(px2) + 6 || px2 < 20 || px2 > 380 || py2 > 780) continue;
          var isNode = k % 11 === 0;
          var isActive = isNode && ((ri * 7 + k) % 13) < st.active;
          var col = isActive ? (stage === 3 ? '#FFE89E' : '#8CF0CE') : (isNode ? st.dustCol : 'rgba(140,175,200,0.44)');
          bgC2.fillStyle = col;
          var sz = isActive ? 2.4 : (isNode ? 2 : 1.4);
          bgC2.fillRect(Math.round(px2) - sz / 2, Math.round(py2) - sz / 2, sz, sz);
          if (isActive) {
            bgC2.fillStyle = 'rgba(255,255,255,0.35)';
            bgC2.fillRect(Math.round(px2) - 3.4, Math.round(py2) - 0.5, 6.8, 1);
            bgC2.fillRect(Math.round(px2) - 0.5, Math.round(py2) - 3.4, 1, 6.8);
          }
        }
      }
      /* v1.8.1: 얇은 동심원 궤도 가이드 라인 — 아치~범퍼 사이 빈 공간을 별자리 궤도처럼 채운다.
       *  플레이필드 안쪽(아치 아래·벽 안쪽)으로만 그리고, 보스 약점(179,130) 시인성을 해치지 않을 만큼 은은하게. */
      var ringA = stage === 3 ? 0.20 : (stage === 2 ? 0.165 : 0.135);
      var ringCol = stage === 3 ? '255,226,150' : (stage === 2 ? '150,235,220' : '150,190,215');
      bgC2.save();
      bgC2.lineWidth = 1.1; bgC2.lineJoin = 'round';
      for (ri = 0; ri < radii.length; ri++) {
        var rrR = radii[ri];
        bgC2.strokeStyle = 'rgba(' + ringCol + ',' + (ringA * (ri === 1 ? 1.12 : 1)).toFixed(3) + ')';
        bgC2.beginPath();
        var pen = false;
        for (var a2 = 0; a2 < 360; a2 += 1.5) {
          var ang = a2 * Math.PI / 180;
          var qx = cx + Math.cos(ang) * rrR, qy = cy + Math.sin(ang) * rrR;
          if (qx < 24 || qx > 374 || qy < archYAt(qx) + 8 || qy > 776) { pen = false; continue; }
          if (!pen) { bgC2.moveTo(qx, qy); pen = true; } else bgC2.lineTo(qx, qy);
        }
        bgC2.stroke();
      }
      bgC2.restore();
      // 별가루 (필드 안 + 좌우 여백 정적 도트 — 결정적 난수)
      var vx0 = R.view.crop ? R.view.crop.x0 : 0, vx1 = R.view.crop ? R.view.crop.x1 : 400;
      for (var d = 0; d < st.dust; d++) {
        var dx = vx0 + 2 + rnd() * (vx1 - vx0 - 4), dy = 40 + rnd() * 748;
        if (dx > 16 && dx < 384 && dy < archYAt(dx) + 8) continue;
        if (dx > 14 && dx < 386 && dy > 190) continue;      // 테이블 내부엔 별가루 금지(레일 위 노이즈 방지)
        bgC2.fillStyle = d % 7 === 0 ? (stage === 3 ? 'rgba(255,232,158,0.55)' : 'rgba(168,255,240,0.45)') : 'rgba(90,120,150,0.30)';
        var s2 = d % 7 === 0 ? 2 : 1.2;
        bgC2.fillRect(Math.round(dx), Math.round(dy), s2, s2);
      }
      // 좌우 여백 별가루 (같은 결정적 난수 흐름 — 여백에도 별빛이 깔린다)
      for (var d2 = 0; d2 < 26; d2++) {
        var side = d2 % 2 === 0 ? -1 : 1;
        var sxp = 200 + side * (186 + rnd() * 80), syp = 46 + rnd() * 740;
        if (sxp < vx0 + 2 || sxp > vx1 - 2) continue;
        bgC2.fillStyle = d2 % 5 === 0 ? (stage === 3 ? 'rgba(255,232,158,0.5)' : 'rgba(168,255,240,0.4)') : 'rgba(90,120,150,0.26)';
        var s3 = d2 % 5 === 0 ? 2 : 1.2;
        bgC2.fillRect(Math.round(sxp), Math.round(syp), s3, s3);
      }
    }

    /* 상단 오로라(청록) / 별빛(황금) 은은한 빛무리 — v1.8.1: 거친 체커보드 디더 제거 → 부드러운 타원 겹침 그라데이션 (bgCanvas 1회 베이킹, 매 프레임 그라데이션 0) */
    function drawAuroraDither(bgC2, stage, st) {
      if (!st.aura) return;
      var col = stage === 3 ? '243,192,82' : '63,224,197';
      var layers = 24;
      var baseA = stage === 3 ? 0.0085 : 0.0072;
      for (var k = layers; k >= 1; k--) {
        var f = k / layers;
        bgC2.beginPath();
        bgC2.ellipse(200, 74, 172 * f, 60 * f, 0, 0, Math.PI * 2);
        bgC2.fillStyle = 'rgba(' + col + ',' + baseA + ')';
        bgC2.fill();
      }
      if (stage === 3) {
        // 발사 레인 은은한 황금빛
        bgC2.fillStyle = 'rgba(243,192,82,0.055)';
        bgC2.fillRect(346, 292, 38, 466);
        bgC2.fillStyle = 'rgba(243,192,82,0.10)';
        bgC2.fillRect(346, 292, 2.4, 466);
      }
    }

    /* v0.9.2: 보스전 황동 러버 포스트 — 픽셀 원판(아래 그늘 · 위 하이라이트 · 고무 심). 정적 레이어 1회 베이킹 */
    function drawBossPost(c2, x, y, r) {
      var cx = Math.round(x), cy = Math.round(y), lim = Math.ceil(r + 2);
      var dx, dy, d;
      // 바닥 그림자
      for (dy = -lim; dy <= lim; dy++) {
        for (dx = -lim; dx <= lim; dx++) {
          d = Math.sqrt(dx * dx + dy * dy);
          if (d <= r + 1.6) { c2.fillStyle = 'rgba(3,6,12,0.85)'; c2.fillRect(cx + dx, cy + dy + 1.6, 1.2, 1.2); }
        }
      }
      // 황동 몸통 (광택은 위쪽 1~2px만 — 다른 황동 아트와 같은 톤)
      for (dy = -lim; dy <= lim; dy++) {
        for (dx = -lim; dx <= lim; dx++) {
          d = Math.sqrt(dx * dx + dy * dy);
          if (d > r + 0.35) continue;
          var col;
          if (d > r - 1.0) col = (dy > 0.5 ? '#5E4620' : ((dx + dy) < -1 ? '#FFE9B8' : '#B9975C'));
          else if ((dx + dy) > r * 0.55) col = '#8F6D38';
          else if ((dx + dy) < -r * 0.5) col = '#FFE9B8';
          else col = '#C9A96E';
          c2.fillStyle = col;
          c2.fillRect(cx + dx, cy + dy, 1.05, 1.05);
        }
      }
      // 고무 심 (짙은 민트)
      var cr = Math.max(1.4, r * 0.42);
      for (dy = -lim; dy <= lim; dy++) {
        for (dx = -lim; dx <= lim; dx++) {
          if (dx * dx + dy * dy <= cr * cr) {
            c2.fillStyle = ((dx + dy) <= 0) ? '#3FE0C5' : '#1E8F84';
            c2.fillRect(cx + dx, cy + dy, 1.05, 1.05);
          }
        }
      }
    }

    function buildStaticLayer(world, stage) {
      var st1 = (stage === 2 || stage === 3 || stage === 4) ? stage : 1;
      if (!bgCtx) return;
      var v = R.view;
      bgCanvas.width = Math.round(v.w * v.dpr);
      bgCanvas.height = Math.round(v.h * v.dpr);
      bgCtx.setTransform(1, 0, 0, 1, 0, 0);
      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
      bgCtx.setTransform(v.dpr * v.scale, 0, 0, v.dpr * v.scale, v.dpr * v.ox, v.dpr * v.oy);
      bgCtx.imageSmoothingEnabled = false;
      // v2.1.1: 배경 webp 는 소스 crop 의 진짜 비율(월드 ww:800) 그대로 — 월드 (0,0)-(ww,800) 에 1:1 출력.
      // v2.1.2: 좌우 좁은 여백은 단색 박스 대신 '배경 밤하늘 톤과 이어지는 그라데이션 + 은은한 별빛' (여기서 1회 베이킹 → 프레임 비용 0).
      var wwB = (world && world.table && world.table.worldW) || viewWorldW();
      var img = bgImgs[st1 - 1];
      bgCtx.setTransform(v.dpr * v.scale, 0, 0, v.dpr * v.scale, v.dpr * v.ox, v.dpr * v.oy);
      bgCtx.imageSmoothingEnabled = false;
      var c0 = v.crop ? v.crop.x0 : 0, c1 = v.crop ? v.crop.x1 : wwB;
      var cy0 = v.crop ? v.crop.y0 : 0, cy1 = v.crop ? v.crop.y1 : H;
      // 1) 전체를 어두운 밤하늘 톤으로 (월드 밖이 남는 경우 대비)
      bgCtx.fillStyle = SIDE_PAL[st1].outer;
      bgCtx.fillRect(c0, cy0, c1 - c0, cy1 - cy0);
      // 2) 좌우 여백 가로 그라데이션: 화면 가장자리(어두움) → 월드 경계(배경 가장자리 톤)
      if (c0 < 0) {
        var gl = bgCtx.createLinearGradient(c0, 0, 0, 0);
        gl.addColorStop(0, SIDE_PAL[st1].outer); gl.addColorStop(0.55, SIDE_PAL[st1].mid); gl.addColorStop(1, SIDE_PAL[st1].edge);
        bgCtx.fillStyle = gl; bgCtx.fillRect(c0, cy0, -c0, cy1 - cy0);
      }
      if (c1 > wwB) {
        var gr = bgCtx.createLinearGradient(wwB, 0, c1, 0);
        gr.addColorStop(0, SIDE_PAL[st1].edge); gr.addColorStop(0.45, SIDE_PAL[st1].mid); gr.addColorStop(1, SIDE_PAL[st1].outer);
        bgCtx.fillStyle = gr; bgCtx.fillRect(wwB, cy0, c1 - wwB, cy1 - cy0);
      }
      // 3) 좌우 여백 별빛 — 결정적 난수, 1~2px 점 + 아주 드문 십자 반짝임
      (function () {
        var seed = 20270101 + st1 * 977;
        function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
        var sides = [];
        if (c0 < -0.5) sides.push([c0 + 0.6, -0.6]);
        if (c1 > wwB + 0.5) sides.push([wwB + 0.6, c1 - 0.6]);
        var pxs = 1 / ((v.scale || 1) * (v.dpr || 1));    // 1 기기 픽셀(월드)
        for (var si = 0; si < sides.length; si++) {
          var xa = sides[si][0], xb = sides[si][1];
          if (xb - xa < 1.5) continue;
          var n = Math.round((xb - xa) * (cy1 - cy0) / 55);
          for (var k = 0; k < n; k++) {
            var sx = xa + rnd() * (xb - xa), sy = cy0 + 4 + rnd() * (cy1 - cy0 - 8);
            var t = rnd();
            var col = st1 === 2 ? (t < 0.35 ? 'rgba(168,255,240,' : 'rgba(150,190,220,') : (t < 0.3 ? 'rgba(255,232,158,' : 'rgba(150,190,220,');
            var al = 0.14 + rnd() * 0.34;
            var sz2 = (rnd() < 0.22 ? 2 : 1) * pxs;
            sx = Math.round(sx / pxs) * pxs; sy = Math.round(sy / pxs) * pxs;
            bgCtx.fillStyle = col + al.toFixed(3) + ')';
            bgCtx.fillRect(sx, sy, sz2, sz2);
            if (rnd() < 0.06) {          // 은은한 십자 별
              var arm = 2.4 * pxs;
              bgCtx.fillStyle = col + (al * 0.7).toFixed(3) + ')';
              bgCtx.fillRect(sx - arm, sy + pxs * 0.5, arm * 2 + pxs, pxs);
              bgCtx.fillRect(sx + pxs * 0.5, sy - arm, pxs, arm * 2 + pxs);
            }
          }
        }
      })();
      // 4) 월드 배경 1:1 출력 + 은은한 1px 금선 프레임
      if (img && img.complete !== false && img.width) {
        bgCtx.drawImage(img, 0, 0, wwB, H);
        var fpx = 1 / (v.scale * v.dpr);
        bgCtx.strokeStyle = 'rgba(201,169,110,0.42)';
        bgCtx.lineWidth = fpx;
        bgCtx.strokeRect(0, 0, wwB, H);
      }
      /* v0.9.2: 보스전 왼쪽 아웃레인 입구 황동 러버 포스트 — 물리 STAGE_TABLES[4].posts 와 1:1 (정적 레이어 1회 베이킹) */
      if (st1 === 4 && world && world.table && world.table.posts) {
        for (var bps = 0; bps < world.table.posts.length; bps++) {
          var bpo = world.table.posts[bps];
          drawBossPost(bgCtx, bpo.x, bpo.y, bpo.r);
        }
      }
      // v2.1.3: 상단 리턴 레인 롤오버 게이트 픽셀 아치 (정적 1회 베이킹 · 점등 렌즈는 R.draw)
      if (world && world.table && world.table.rollovers) {
        for (var rvi = 0; rvi < world.table.rollovers.length; rvi++) drawRolloverArch(bgCtx, world.table.rollovers[rvi]);
      }
      // v2.1.6: 일반전만 — 우측 아웃레인 입구 황동 차단 게이트 (elite 22.0 개방 시 없음)
      R.lastOutlaneGate = null;
      if (world && world.table && world.table.kind === 'normal' && st1 !== 4) {
        drawRightOutlaneGate(bgCtx, world.table);
      }
    }

    /* v1.6.x: 정적 레이어 서명은 테이블 '객체'가 아니라 그려지는 기하(세그먼트·포스트 좌표) 기준.
     *  GAME 1→2→3 · 재시작마다 새 table 객체가 만들어지지만 도형은 같으므로, 서명이 같고 스테이지도 같으면
     *  offscreen 레이어를 다시 그리지 않는다. 스테이지(1|2|3)가 바뀔 때만 딱 1회 재구축(각성 배경·던굴). */
    function tableLayoutSig(tbl) {
      if (!tbl) return '0';
      var segs = tbl.segments || [], posts = tbl.posts || [];
      var count = segs.length + ':' + posts.length;
      if (bgLayoutTbl === tbl && bgLayoutCount === count) return bgLayoutSig;
      var s = count + '|k' + (tbl.kind || 'normal'), i;   // v2.1.6: normal/elite 전환 시 즉시 재구축
      for (i = 0; i < segs.length; i++) {
        var sg = segs[i];
        if (sg.kind === 'sling' || sg.kind === 'gate') continue;      // 정적 레이어에 그리지 않는 세그먼트
        s += '|' + sg.kind + ',' + Math.round(sg.ax * 100) + ',' + Math.round(sg.ay * 100) + ',' + Math.round(sg.bx * 100) + ',' + Math.round(sg.by * 100) + ',' + Math.round(sg.r * 100);
      }
      for (i = 0; i < posts.length; i++) s += '|p' + Math.round(posts[i].x * 100) + ',' + Math.round(posts[i].y * 100) + ',' + Math.round(posts[i].r * 100);
      var rvs = tbl.rollovers || [];
      for (i = 0; i < rvs.length; i++) s += '|rv' + Math.round(rvs[i].x * 100) + ',' + Math.round(rvs[i].y * 100) + ',' + Math.round(rvs[i].r * 100);
      bgLayoutTbl = tbl; bgLayoutCount = count; bgLayoutSig = s;
      return s;
    }

    function ensureStaticLayer(world, stage) {
      var tbl = world ? world.table : null;
      var st = (stage === 2 || stage === 3 || stage === 4) ? stage : 1;
      if (R.setViewRange) R.setViewRange(st === 4 ? 'boss' : 'normal', st);
      var v = R.view;
      var sameSize = bgCtx && bgW === v.w && bgH === v.h && bgDpr === v.dpr && bgImgTag === ((bgImgs[st - 1] ? 1 : 0)) && bgViewTag === R._viewRange;
      if (!tbl) {
        // 테이블 없는 화면(메뉴 오버레이)은 캔버스 전체를 덮는다 → 지금 레이어를 그대로 둠(게임 시작 재구축 0)
        if (sameSize) return;
        bgW = v.w; bgH = v.h; bgDpr = v.dpr; bgTable = null; bgSig = '0'; bgStage = st;
        bgImgTag = (bgImgs[st - 1] ? 1 : 0);
        bgViewTag = R._viewRange;
        buildStaticLayer(null, st);
        R.bgRebuilds++;
        return;
      }
      var sig = tableLayoutSig(tbl);
      if (sameSize && bgSig === sig && bgStage === st) { bgTable = tbl; return; }     // 같은 도형 + 같은 스테이지 → 레이어 재사용
      bgW = v.w; bgH = v.h; bgDpr = v.dpr; bgTable = tbl; bgSig = sig; bgStage = st;
      bgImgTag = (bgImgs[st - 1] ? 1 : 0);
      bgViewTag = R._viewRange;
      buildStaticLayer(world, st);
      R.bgRebuilds++;
    }


    /* v2.1.3 §21: 펌프 — 배경 캔버스에서 오브젝트 주변 원형을 1.07배로 살짝 당겨 그림 (1.0→1.07→1.0) */
    function drawPumpCrop(wx, wy, clipR, sc) {
      if (!bgCanvas || !R.view || !R.view.dpr) return;
      var v = R.view;
      var sx0 = ((wx - clipR) * v.scale + v.ox) * v.dpr, sy0 = ((wy - clipR) * v.scale + v.oy) * v.dpr;
      var sw = (2 * clipR) * v.scale * v.dpr;
      if (sw < 2) return;
      ctx.save();
      ctx.beginPath(); ctx.arc(wx, wy, clipR, 0, Math.PI * 2); ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bgCanvas, sx0, sy0, sw, sw, wx - clipR * sc, wy - clipR * sc, 2 * clipR * sc, 2 * clipR * sc);
      ctx.restore();
    }

    function pixDiamond(c2, x, y, r, color) {
      var q = Math.max(1, Math.round(r * 0.36));
      c2.fillStyle = color;
      c2.fillRect(x - q, y - 3 * q, 2 * q, 6 * q);
      c2.fillRect(x - 2 * q, y - 2 * q, 4 * q, 4 * q);
      c2.fillRect(x - 3 * q, y - q, 6 * q, 2 * q);
    }

    /* v2.1.3: 상단 리턴 레인 롤오버 게이트 — 황동/민트 픽셀 아치 (정적 레이어 1회 베이킹) */
    function drawRolloverArch(c2, g) {
      var cx = Math.round(g.x), cy = Math.round(g.y);
      c2.fillStyle = 'rgba(4,8,16,0.72)';
      c2.fillRect(cx - 23, cy + 5, 46, 4);
      c2.fillStyle = '#C9A96E';
      c2.fillRect(cx - 14, cy - 19, 28, 4);
      c2.fillRect(cx - 19, cy - 15, 8, 4);
      c2.fillRect(cx + 11, cy - 15, 8, 4);
      c2.fillRect(cx - 22, cy - 11, 5, 16);
      c2.fillRect(cx + 17, cy - 11, 5, 16);
      c2.fillStyle = '#8F6D38';
      c2.fillRect(cx - 14, cy - 15, 28, 2);
      c2.fillRect(cx - 22, cy + 3, 5, 2);
      c2.fillRect(cx + 17, cy + 3, 5, 2);
      c2.fillStyle = '#3FE0C5';
      c2.fillRect(cx - 13, cy - 19, 26, 1.4);
      c2.fillRect(cx - 17, cy - 11, 1.4, 13);
      c2.fillRect(cx + 15.6, cy - 11, 1.4, 13);
      c2.fillStyle = '#060B13';
      c2.fillRect(cx - 23, cy - 12, 1, 18);
      c2.fillRect(cx + 22, cy - 12, 1, 18);
      c2.fillStyle = '#C9A96E';
      c2.fillRect(cx - 7, cy - 10, 2, 2);
      c2.fillRect(cx + 5, cy - 10, 2, 2);
    }

    /* v2.1.6: 일반전(우측 아웃레인 닫힘 16.0) 전용 — 실제 눈에 보이는 황동 차단 바리케이드/게이트.
     *  · 분리 기둥 표면(post.x−post.r−2) ~ 외벽 표면(post.x+post.r+gap) 사이를 정확히 메운다 (물리 봉쇄 틈과 일치)
     *  · 황동 몸통 + 상단 톱니 3 + 세로 슬랫 4 + 가로 잠금 빔 + 리벳 + 민트 닫힘 램프 · 정적 레이어 1회 베이킹
     *  · kind === 'elite' (22.0 개방) / 보스(포스트 없음) 에서는 그리지 않는다 */
    function drawRightOutlaneGate(c2, tbl) {
      if (!tbl) return;
      var gap = tbl.rightOutlaneGap;
      if (gap == null) return;
      var posts = tbl.posts || [], wwG = tbl.worldW || 400, post = null, i;
      for (i = 0; i < posts.length; i++) if (posts[i].x > wwG / 2) post = posts[i];
      if (!post) return;
      var p0 = post.x - post.r, p1 = post.x + post.r;
      var wallX = p1 + gap;                       // 외벽 표면 = 물리 틈 16.0 끝
      var cy = post.y;
      var gx0 = p0 - 2, gw = wallX - gx0;
      var rimX = post.x, top = cy - 11;
      // 어두운 외곽
      c2.fillStyle = '#060B13'; c2.fillRect(gx0 - 1.5, top - 5, gw + 3, 32);
      // 상단 톱니 3개 (차단 게이트 표식)
      var teeth = [gx0 + 3, rimX - 2.2, rimX + 8];
      for (i = 0; i < teeth.length; i++) {
        var tx = teeth[i], th = (i === 1) ? 6 : 4;
        c2.fillStyle = '#C9A96E'; c2.fillRect(tx, top - th, 4.6, th + 1);
        c2.fillStyle = '#FFE9B8'; c2.fillRect(tx, top - th, 4.6, 1.5);
      }
      // 황동 게이트 몸통 (베벨)
      c2.fillStyle = '#B9975C'; c2.fillRect(gx0, top, gw, 24);
      c2.fillStyle = '#FFE9B8'; c2.fillRect(gx0, top, gw, 2.2);
      c2.fillStyle = '#8F6D38'; c2.fillRect(gx0, top + 17, gw, 5);
      c2.fillStyle = '#5E4620'; c2.fillRect(gx0, top + 22, gw, 2);
      // 세로 슬랫(닫힘 격자)
      c2.fillStyle = '#3B2C14';
      for (i = 0; i < 4; i++) c2.fillRect(gx0 + 6 + i * 6.5, top + 4, 2.2, 14);
      // 가로 잠금 빔 (골드)
      c2.fillStyle = '#F3C052'; c2.fillRect(gx0 + 1.5, top + 9, gw - 3, 2.6);
      c2.fillStyle = '#FFE89E'; c2.fillRect(gx0 + 1.5, top + 9, gw - 3, 1);
      // 리벳 4 + 민트 닫힘 램프
      c2.fillStyle = '#FFFDF5';
      c2.fillRect(gx0 + 2.5, top + 3, 1.8, 1.8); c2.fillRect(wallX - 4.5, top + 3, 1.8, 1.8);
      c2.fillRect(gx0 + 2.5, top + 14.5, 1.8, 1.8); c2.fillRect(wallX - 4.5, top + 14.5, 1.8, 1.8);
      c2.fillStyle = '#3FE0C5'; c2.fillRect(rimX - 1.5, top + 13, 3, 3);
      c2.fillStyle = '#A8FFF0'; c2.fillRect(rimX - 1.5, top + 13, 3, 1.2);
      R.lastOutlaneGate = { x: gx0, y: top - 6, w: gw, h: 29, wallX: wallX, postX: post.x, gap: gap };
    }

    /* v2.1.4: VFX 레이어 — 픽셀 도트 링 · 4프레임 도트 폭발 스탬프 · 도트 스파크.
     *  · 매끈한 arc() 링 제거 → 원주를 사각 도트로 찍은 링(1~2px 정수 스냅). 보스전(6구간)은 layerBoss 항목만 먼저(범퍼 위쪽 띠 클립) 그린다. */
    var RING_DOTS = 20;
    function drawDotRing(rg, rgA) {
      var r = Math.max(4, rg.r);
      var n = RING_DOTS;
      var sz = Math.max(1.5, Math.round(r * 0.10));
      for (var k = 0; k < n; k++) {
        var a = k * Math.PI * 2 / n;
        var px = Math.round(rg.x + Math.cos(a) * r / sz) * sz;
        var py = Math.round(rg.y + Math.sin(a) * r / sz) * sz;
        ctx.fillStyle = rg.color;
        ctx.globalAlpha = Math.max(0, Math.min(1, rgA * (k % 2 === 0 ? 0.85 : 0.55)));
        ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      // 안쪽 1도트 링 (얇은 잔광)
      var sz2 = Math.max(1, Math.round(sz * 0.6));
      for (var k2 = 0; k2 < n; k2 += 2) {
        var a2 = k2 * Math.PI * 2 / n + Math.PI / n;
        var qx = Math.round((rg.x + Math.cos(a2) * r * 0.82) / sz2) * sz2;
        var qy = Math.round((rg.y + Math.sin(a2) * r * 0.82) / sz2) * sz2;
        ctx.globalAlpha = Math.max(0, Math.min(1, rgA * 0.45));
        ctx.fillRect(qx - sz2 / 2, qy - sz2 / 2, sz2, sz2);
      }
    }
    /* v2.1.7 공용 VFX 프레임시트 크로스페이드 헬퍼 — 5종 × 5프레임 시트 전부에 적용
     *  (normal·strong·bumper·combo·multiball — render.js 가 프레임 시트로 그리는 모든 VFX)
     *  · f = vk*(N-1) → f0=floor(f), f1=min(f0+1, N-1), t=f-f0, s=smoothstep(t)
     *  · 현재 프레임 alpha*(1-s) + 다음 프레임 alpha*s 겹침 (계단 전환 제거)
     *  · ease-out 미세 팽창 growFrom→growTo · 후반(fadeAt 이후) alpha 1→0 감쇠
     *  · v0.9: trail(회전 스탬프) 제거 — 시트는 5종 모두 중심 고정 stamp
     *  · drawImage 만 · imageSmoothingEnabled=false · shadowBlur 0 (iOS WebView 최적화 불변) */
    function drawVfxSheet(kind, x, y, size, vk, opts) {
      opts = opts || {};
      var spec = VFX_SHEET[kind] || VFX_SHEET.normal;
      var N = (ART && ART.VFX_N) ? ART.VFX_N : 5;
      var kk = Math.max(0, Math.min(0.9999, vk));
      var pos = Math.max(0, Math.min(N - 1, kk * (N - 1)));
      var f0 = Math.floor(pos), f1 = Math.min(N - 1, f0 + 1), ft = pos - f0;
      var fs = ft * ft * (3 - 2 * ft);
      var g0 = (opts.growFrom != null) ? opts.growFrom : spec.growFrom;
      var g1 = (opts.growTo != null) ? opts.growTo : spec.growTo;
      var sz = size * (g0 + (g1 - g0) * (1 - Math.pow(1 - kk, 2.2)));
      var fadeAt = (opts.fadeAt != null) ? opts.fadeAt : spec.fadeAt;
      var fade = kk <= fadeAt ? 1 : Math.max(0, 1 - (kk - fadeAt) / (1 - fadeAt));
      var baseA = (opts.alpha != null ? opts.alpha : spec.alpha) * fade;
      var a0 = (1 - fs) * baseA, a1 = fs * baseA;
      var im0 = ART.vfx(kind, f0), im1 = ART.vfx(kind, f1);
      ctx.imageSmoothingEnabled = false;
      var dx = Math.round(x - sz / 2), dy = Math.round(y - sz / 2);
      if (im0 && a0 > 0.004) { ctx.globalAlpha = Math.max(0, Math.min(1, a0)); ctx.drawImage(im0, dx, dy, sz, sz); }
      if (im1 && a1 > 0.004) { ctx.globalAlpha = Math.max(0, Math.min(1, a1)); ctx.drawImage(im1, dx, dy, sz, sz); }
      ctx.globalAlpha = 1;
      // 검증용 카운터 (렌더 결과에는 영향 없음 · 정수 증가만)
      var st2 = R.vfxDrawStats || (R.vfxDrawStats = { calls: 0, blended: 0, kinds: {}, last: null });
      st2.calls++; st2.kinds[kind] = (st2.kinds[kind] || 0) + 1;
      if (im0 && im1 && a0 > 0.004 && a1 > 0.004 && f1 > f0) st2.blended++;
      st2.last = { kind: kind, size: sz, fade: fade, frame: pos, f0: f0, f1: f1, a0: a0, a1: a1 };
      return st2.last;
    }

    function drawFxLayer(onlyBossLayer, skipBossLayer) {
      var i;
      ctx.imageSmoothingEnabled = false;
      // 링 — 사각 도트 링
      for (i = 0; i < R.rings.length; i++) {
        var rg = R.rings[i];
        if (onlyBossLayer && !rg.layerBoss) continue;
        if (skipBossLayer && rg.layerBoss) continue;
        var rgA = Math.max(0, rg.life / rg.max);
        drawDotRing(rg, rgA);
      }
      ctx.globalAlpha = 1;
      // VFX 시트 — 5종 × 5프레임(normal·strong·bumper·combo·multiball) 공용 크로스페이드
      if (ART && R.vfx.length) {
        for (i = 0; i < R.vfx.length; i++) {
          var vf2 = R.vfx[i];
          if (onlyBossLayer && !vf2.layerBoss) continue;
          if (skipBossLayer && vf2.layerBoss) continue;
          var vKind = (vf2.type === 'dotburst') ? 'strong' : vf2.type;
          if (!VFX_SHEET[vKind]) continue;
          var vSpec = VFX_SHEET[vKind];
          var vk = Math.max(0, Math.min(0.9999, vf2.age / vf2.life));
          var vRes = drawVfxSheet(vKind, vf2.x, vf2.y, vf2.count || vSpec.size, vk, null);
          if (vKind === 'strong') {
            /* 강한 충돌(strong) — 잔여 골드/오렌지 도트 스파크 5개 동기화 (마지막 프레임이 허무하게 꺼지지 않게) */
            var sizeN = (vf2.count || 96);
            var vFade = vRes.fade;
            var nSp = 5, seedSp = vf2.seed || 0;
            for (var sp2 = 0; sp2 < nSp; sp2++) {
              var tSp = Math.max(0, Math.min(1, (vk - 0.28) / 0.72));
              if (tSp <= 0) continue;
              var angS = sp2 * 1.2566 + seedSp;                 // 72° 간격 결정적 분산
              var distS = sizeN * (0.20 + 0.42 * (1 - Math.pow(1 - tSp, 2)));
              var spxS = Math.round(vf2.x + Math.cos(angS) * distS);
              var spyS = Math.round(vf2.y + Math.sin(angS) * distS * 0.86 + 9 * tSp * tSp * (sizeN / 84));
              var ssS = Math.max(2, Math.round(3.2 - 1.8 * tSp));
              ctx.globalAlpha = Math.max(0, Math.min(1, (1 - tSp) * vFade * 0.95));
              ctx.fillStyle = (sp2 % 2 === 0) ? '#F3C052' : '#FF8A3D';
              ctx.fillRect(spxS - ssS / 2, spyS - ssS / 2, ssS, ssS);
            }
            ctx.globalAlpha = 1;
          }
        }
        ctx.globalAlpha = 1;
      }
      // 피격 도트 스파크·꽃잎 버스트 (보스 종류는 보스 레이어)
      ctx.imageSmoothingEnabled = false;
      for (i = 0; i < R.pulses.length; i++) {
        var pu = R.pulses[i];
        var isBossP = pu.kind === 'boss';
        if (onlyBossLayer && !isBossP) continue;
        if (skipBossLayer && isBossP) continue;
        drawPulseBurst(pu, ctx);
      }
      ctx.globalAlpha = 1;
    }

    /* ---- 그리기 ---------------------------------------------------------- */
    R.draw = function (run, opts) {
      opts = opts || {};
      var v = R.view, i;
      var shakeY = 0, shakeX = 0;
      if (R.bossShake > 0) {
        shakeX = (Math.random() * 2 - 1) * 5 * R.bossShake;
        shakeY = (Math.random() * 2 - 1) * 5 * R.bossShake;
      }
      // v2.1.3 §21: 정수 CSS px 스냅 셰이크 (1~2px · 150~250ms 감쇠) — 기기 픽셀로 반올림해 흔들림 없이 또렷하게
      var shDX = 0, shDY = 0;
      if (R.shakeT > 0 && R.shakeAmp > 0) {
        var sstep = Math.ceil(R.shakeT * 60);
        var ssgn = (sstep % 2 === 0) ? 1 : -1;
        var samt = Math.max(1, Math.round(R.shakeAmp * (R.shakeT / R.shakeDur)));
        if (R.shakeAmp >= 2) { shDX = ssgn * samt; shDY = -ssgn * Math.max(1, samt - 1); }
        else { shDY = ssgn * samt; }
        shDX = Math.round(shDX * v.dpr); shDY = Math.round(shDY * v.dpr);
      }
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;                 // v1.6.x: 픽셀 아트 — 안티앨리어싱 끔
      ctx.fillStyle = '#0A1220';                         // v2.1.2: 여백 그라데이션의 바깥 톤 (bgCanvas 가 전체를 덮는다)
      ctx.fillRect(0, 0, v.w, v.h);
      var wwD = (run && run.world && run.world.table && run.world.table.worldW) || v.ww || W;
      var CXd = wwD / 2;
      var sxD = wwD / W;

      // v1.4: 정적 레이어(bgCanvas) 1회 복사 — 배경·그리드·벽·아치·레일·분기 포스트/가이드
      var world = run ? run.world : null;
      var stage = (run && run.gameIndex) ? run.gameIndex : 1;     // v1.6.x: 1 잠든 / 2 깨어나는 / 3 별빛 정원
      R.stage = stage;
      ensureStaticLayer(world, stage);
      if (bgCtx) {
        if (shakeX || shakeY) ctx.setTransform(1, 0, 0, 1, Math.round(shakeX * v.scale * v.dpr) + shDX, Math.round(shakeY * v.scale * v.dpr) + shDY);
        else ctx.setTransform(1, 0, 0, 1, shDX, shDY);
        ctx.drawImage(bgCanvas, 0, 0);
        R.bgHits++;
      }
      ctx.setTransform(v.dpr * v.scale, 0, 0, v.dpr * v.scale, v.dpr * (v.ox + shakeX) + shDX, v.dpr * (v.oy + shakeY) + shDY);

      if (!R.gradDrain) {
        R.gradDrain = ctx.createLinearGradient(0, 740, 0, 800);
        R.gradDrain.addColorStop(0, 'rgba(248,113,113,0)');
        R.gradDrain.addColorStop(1, 'rgba(248,113,113,0.30)');
      }

      // 드레인 위험 구역 (센서 감지 시 더 붉게) — v1.9.0: 스테이지 드레인 센서 rect 사용
      var danger = run && run.dangerBalls && Object.keys(run.dangerBalls).length > 0;
      var dz = { x: 20, y: 736, w: 330, h: 64 };
      if (world && world.table.sensors) {
        for (var dzi = 0; dzi < world.table.sensors.length; dzi++) {
          if (world.table.sensors[dzi].kind === 'drainDanger') { dz = world.table.sensors[dzi]; break; }
        }
      }
      ctx.globalAlpha = danger ? 0.55 + 0.35 * Math.abs(Math.sin(run.time * 9)) : 0.45;
      ctx.fillStyle = R.gradDrain;
      ctx.fillRect(dz.x, dz.y, dz.w, dz.h);
      ctx.globalAlpha = 1;
      if (danger) {
        ctx.strokeStyle = 'rgba(248,113,113,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(dz.x, dz.y); ctx.lineTo(dz.x + dz.w, dz.y); ctx.stroke();
      }

      if (!world) {
        // 테이블 없는 화면(시작/요약)은 배경만
        return;
      }
      var obj = (root.PinballEffects && root.PinballEffects.getObjective) ? root.PinballEffects.getObjective(run) : null;
      var eBuf = run.effects ? run.effects.buf : null;
      var wideActive = !!(eBuf && run.time < eBuf.wideFlipUntil);
      var slowActive = !!(eBuf && run.time < eBuf.slowUntil);
      var n02Ready = !!(eBuf && eBuf.n02Ready);
      var lastChanceOn = !!(eBuf && eBuf.lastChance && run.effects.ownedSet && run.effects.ownedSet.S16);
      var n04On = !!(eBuf && eBuf.n04Shield && run.effects.ownedSet && run.effects.ownedSet.N04);
      var safetyOn = world.table.safety;

      // v2.1.4: 정예전 기믹 안내 배지 — 진입 2.8초 동안만 (캔버스 높이를 깎지 않는 필드 위 오버레이)
      if (run.stageKind === 'elite' && run.gameTime < 2.8) {
        var ehT = run.gameTime;
        var ehA = ehT < 0.22 ? ehT / 0.22 : (ehT > 2.3 ? Math.max(0, (2.8 - ehT) / 0.5) : 1);
        var ehS = R.view.scale || 1;
        var ehL1 = '정예전 기믹';
        var ehL2 = '장갑 2타 파괴 +600 · 순차 1→2→3 +1,000';
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ehA));
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        setFont('900 ' + (9.5 / ehS).toFixed(2) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
        var ehW1 = ctx.measureText(ehL1).width;
        setFont('800 ' + (11.5 / ehS).toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
        var ehW2 = ctx.measureText(ehL2).width;
        var ehW = Math.min(wwD - 24, Math.max(ehW1, ehW2) + 28 / ehS);
        var ehH = 38 / ehS, ehX = CXd - ehW / 2, ehY = 64;
        rrPath(ehX, ehY, ehW, ehH, 5 / ehS);
        ctx.fillStyle = 'rgba(8,16,30,0.90)'; ctx.fill();
        ctx.strokeStyle = '#C9A96E'; ctx.lineWidth = 1.2 / ehS; ctx.stroke();
        // 민트 코너 1px 픽셀
        var ecp = Math.max(2, 2.4 / ehS);
        ctx.fillStyle = '#3FE0C5';
        ctx.fillRect(ehX + 3 / ehS, ehY + 3 / ehS, ecp, ecp);
        ctx.fillRect(ehX + ehW - 3 / ehS - ecp, ehY + ehH - 3 / ehS - ecp, ecp, ecp);
        setFont('900 ' + (9.5 / ehS).toFixed(2) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace');
        ctx.fillStyle = '#C9A96E';
        ctx.fillText(ehL1, CXd, ehY + 11.5 / ehS);
        setFont('800 ' + (11 / ehS).toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
        ctx.fillStyle = '#F5EBD6';
        ctx.fillText(ehL2, CXd, ehY + 26 / ehS);
        ctx.restore();
        lastFont = '';
      }

      // v1.2 슬로우 필드: 옅은 청록 틴트 + 천천히 내려가는 스캔라인 (과하지 않게)
      if (slowActive) {
        var saAlpha = 0.05 + 0.02 * Math.sin(run.time * 5);
        ctx.fillStyle = 'rgba(56,189,248,' + saAlpha.toFixed(3) + ')';
        ctx.fillRect(18 * sxD, 22, 358 * sxD, 770);
        ctx.strokeStyle = 'rgba(125,211,252,0.22)'; ctx.lineWidth = 1.4;
        ctx.strokeRect(20 * sxD, 24, 354 * sxD, 766);
        var slShift = (run.time * 46) % 60;
        ctx.strokeStyle = 'rgba(186,230,253,0.11)'; ctx.lineWidth = 2;
        for (var sline = 0; sline < 12; sline++) {
          var syLine = 40 + ((sline * 60 + slShift) % 740);
          ctx.beginPath(); ctx.moveTo(24 * sxD, syLine); ctx.lineTo(376 * sxD, syLine); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(186,230,253,0.9)';
        setFont('900 9px "JetBrains Mono", ui-monospace, Menlo, monospace');
        ctx.fillText('S L O W', CXd, 92);
        setFont('800 7px "JetBrains Mono", ui-monospace, Menlo, monospace');
        ctx.fillText('−15%', CXd, 102);
      }

      ctx.lineCap = 'round';
      // 발사 레인 원웨이 게이트: 닫혔을 때만 그린다 (열림 = 없는 충돌체)
      var gateSeg = world.table.gate;
      if (gateSeg && !gateSeg.open) {
        /* v1.8.1: 게이트 각도는 충돌 선분(분리벽 상단 → 우측 벽) 그대로 따르되, 양 끝을 레일 안쪽 표면에 맞춰
         *  트림 — 우측 벽 파이프 위로 노란 플랩이 삐져나오던 어긋남 제거 + 힌지/래치 캡으로 고정. */
        var gAng = Math.atan2(gateSeg.by - gateSeg.ay, gateSeg.bx - gateSeg.ax);
        var gx0 = gateSeg.ax + Math.cos(gAng) * 3.4, gy0 = gateSeg.ay + Math.sin(gAng) * 3.4;
        var gx1 = gateSeg.bx - Math.cos(gAng) * 6.2, gy1 = gateSeg.by - Math.sin(gAng) * 6.2;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4,8,16,0.92)';
        ctx.lineWidth = gateSeg.r * 2 + 3.0;
        ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy1); ctx.stroke();
        ctx.strokeStyle = 'rgba(251,191,36,0.22)';
        ctx.lineWidth = gateSeg.r * 2 + 7.5;
        ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy1); ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = gateSeg.r * 2;
        ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy1); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,238,170,0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(gx0, gy0 - 1.2); ctx.lineTo(gx1, gy1 - 1.2); ctx.stroke();
        // 힌지(분리벽 상단) 황동 캡
        ctx.beginPath();
        ctx.arc(gateSeg.ax, gateSeg.ay, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = '#78350f'; ctx.fill();
        ctx.lineWidth = 1.6; ctx.strokeStyle = '#fde68a'; ctx.stroke();
        // 래치(우측 벽 안쪽) 황동 받침 — 플랩 끝을 벽에 고정
        ctx.fillStyle = '#78350f';
        rrPath(gateSeg.bx - 9.6, gateSeg.by - 3.4, 4.4, 6.8, 1.6); ctx.fill();
        ctx.lineWidth = 1.3; ctx.strokeStyle = '#fde68a'; ctx.stroke();
      }
      // (v1.4) 벽·아치·가이드·레일·분기 포스트는 정적 레이어(bgCanvas)에 캐시됨

      // v1.5 왼쪽 아웃레인 1회성 구제 장치 — v1.9.0: PNG 초승달 위치에 발광/어두움 오버레이만
      drawKickbackDevice(run);

      // v2.1.3: 상단 리턴 레인 롤오버 게이트 점등 센서 (Stage 1~3) — 아치는 배경 캐시, 렌즈만 동적
      (function () {
        var rvs = (world.table.rollovers || []);
        for (var rvi2 = 0; rvi2 < rvs.length; rvi2++) {
          var rg = rvs[rvi2], lamp = (world.rolloverLamp && world.rolloverLamp[rvi2]) || 0;
          var lx = Math.round(rg.x), ly = Math.round(rg.y);
          ctx.fillStyle = '#060B13'; ctx.fillRect(lx - 8, ly - 3, 16, 8);
          pixDiamond(ctx, lx, ly, 6, lamp > 0 ? (lamp > 0.72 ? '#3FE0C5' : '#2A9F8C') : '#1B2A3A');
          if (lamp > 0) {
            pixDiamond(ctx, lx, ly, 3, lamp > 0.72 ? '#FFFDF5' : '#A8FFF0');
            if (lamp > 0.86) {
              ctx.fillStyle = '#FFFDF5';
              ctx.fillRect(lx - 1, ly - 11, 2, 4); ctx.fillRect(lx - 1, ly + 7, 2, 4);
              ctx.fillRect(lx - 11, ly - 1, 4, 2); ctx.fillRect(lx + 7, ly - 1, 4, 2);
            }
          }
        }
      })();

      /* ══ v1.9.0: 슬링샷·범퍼·타깃 그림은 배경 PNG 에 이미 있다 → 실시간 투명 레이어(피격 발광·상태 표시)만 ══ */
      var stg = world.table.stage || 1;
      var paintedLabels = (stg === 2 || stg === 4);   // STAGE 2·보스 PNG 에 A/B/C · 1/2/3 명판이 이미 그려져 있음
      var sls = world.table.slings;
      var slb = R.bloomFlash.sling > 0 ? R.bloomFlash.sling / 0.8 : 0;
      for (i = 0; i < sls.length; i++) {
        var sl = sls[i];
        var slf = Math.max(0, Math.min(1, (R.slingFlash[i] || 0) / 0.2));
        if (slb > 0) {
          ctx.strokeStyle = 'rgba(255,232,158,' + (0.50 * slb).toFixed(3) + ')';
          ctx.lineWidth = P.WALL_R * 2 + 16 + (1 - slb) * 10;
          ctx.beginPath(); ctx.moveTo(sl.ax, sl.ay); ctx.lineTo(sl.bx, sl.by); ctx.stroke();
        }
        if (slf > 0) {
          ctx.strokeStyle = 'rgba(255,247,225,' + (0.22 + 0.5 * slf).toFixed(3) + ')';
          ctx.lineWidth = P.WALL_R * 2 + 4 + slf * 5;
          ctx.beginPath(); ctx.moveTo(sl.ax, sl.ay); ctx.lineTo(sl.bx, sl.by); ctx.stroke();
        }
      }

      // ── 범퍼: 피격 발광 · 정예 장갑 표시 · 명판(A/B/C)·레벨 핍 ──
      var bs = world.table.bumpers;
      var elite = run.stageKind === 'elite';
      /* v2.1.3: 보스전(6구간) 전용 VFX 레이어 — 범퍼 위쪽 띠(y < 범퍼 윗선 − 2)로 클립해 범퍼 A/B/C 와 겹침 0.
       *  약점 마커는 맨 위 레이어(그대로), 폭발·링·보스 스파크는 이 레이어에서만 그린다. */
      var isBossArena = (stg === 4);
      if (isBossArena) {
        var bTopClip = 999;
        for (i = 0; i < bs.length; i++) bTopClip = Math.min(bTopClip, bs[i].y - bs[i].r);
        ctx.save();
        ctx.beginPath(); ctx.rect(-200, 0, wwD + 400, Math.max(0, bTopClip - 2)); ctx.clip();
        ctx.imageSmoothingEnabled = false;
        drawFxLayer(true, false);
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var blv = facilityLevel(run, 'bumper');
      for (i = 0; i < bs.length; i++) {
        var bmp = bs[i];
        var bPump = R.pump['b' + i];
        if (bPump > 0) {
          var bpk = 1 - bPump / 0.24;
          var bsc = 1 + 0.07 * (bpk < 0.35 ? bpk / 0.35 : Math.max(0, 1 - (bpk - 0.35) / 0.65));
          drawPumpCrop(bmp.x, bmp.y, bmp.r * 1.08, bsc);
        }
        var fl = Math.max(0, Math.min(1, (R.bumperFlash[i] || 0) / 0.22));
        var armored = elite && run.armor[i] === 0;
        var cracked = elite && run.armor[i] === 1;
        var pulse = 0.5 + 0.5 * Math.sin(run.time * 7 + i);
        var bbf = R.bloomFlash.bumper > 0 ? R.bloomFlash.bumper / 0.8 : 0;
        if (bbf > 0) {
          ctx.beginPath();
          ctx.arc(bmp.x, bmp.y, bmp.r + 10 + (1 - bbf) * 16, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(243,192,82,' + (0.40 * bbf).toFixed(3) + ')';
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(255,232,158,' + (0.9 * bbf).toFixed(3) + ')';
          ctx.stroke();
        }
        if (armored) {
          ctx.beginPath(); ctx.arc(bmp.x, bmp.y, bmp.r + 3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(125,211,252,0.9)';
          ctx.lineWidth = 2.8;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(bmp.x, bmp.y - bmp.r - 15);
          ctx.lineTo(bmp.x + 6, bmp.y - bmp.r - 11);
          ctx.lineTo(bmp.x + 6, bmp.y - bmp.r - 4);
          ctx.lineTo(bmp.x, bmp.y - bmp.r);
          ctx.lineTo(bmp.x - 6, bmp.y - bmp.r - 4);
          ctx.lineTo(bmp.x - 6, bmp.y - bmp.r - 11);
          ctx.closePath();
          ctx.fillStyle = 'rgba(56,189,248,0.9)';
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (cracked) {
          ctx.beginPath(); ctx.arc(bmp.x, bmp.y, bmp.r + 3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251,191,36,' + (0.45 + 0.45 * pulse).toFixed(3) + ')';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        // v2.0: 시설 성장 — Lv.2~3 이면 해당 PNG 프레임(꽃 개화·별 폭발)을 충돌체 중심에 stamp (물리 반지름 고정)
        var bLvImg = (ART && blv >= 2) ? ART.bumper(blv) : null;
        if (bLvImg) {
          var bLvS = bmp.r * 2.42;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(bLvImg, bmp.x - bLvS / 2, bmp.y - bLvS / 2, bLvS, bLvS);
          ctx.imageSmoothingEnabled = false;
        }
        var bLabY = bmp.y + bmp.r + 8.6;                 // v2.1.6: 본체 림과 2~3 CSS px 여유
        if (!paintedLabels) {
          setFont('800 10.5px "JetBrains Mono", ui-monospace, Menlo, monospace');
          fillTextCrisp(cracked ? '!' : bmp.id, bmp.x, bLabY, cracked ? '#FFE89E' : (armored ? '#8CF0CE' : '#FFFDF5'), 1.0);
        }
        var bBadgeDy = bumperBadgeDy(stg, bmp.r, R.view.scale || 1);
        drawLvBadge(bmp.x, bmp.y + bBadgeDy, blv, 'bumper');
      }

      // ── 타깃: 피격 발광 · N02 링 · 현상금 · 번호/핍 · 보스 약점 마커 ──
      var ts = world.table.targets;
      for (i = 0; i < ts.length; i++) {
        var tg = ts[i];
        var tf = Math.max(0, Math.min(1, (R.targetFlash[i] || 0) / 0.26));
        var isBoss = tg.kind === 'boss';
        var tlv = facilityLevel(run, 'target');
        var tbf = R.bloomFlash.target > 0 ? R.bloomFlash.target / 0.8 : 0;
        var tPump = R.pump['t' + i];
        if (tPump > 0 && !isBoss) {
          var tpk = 1 - tPump / 0.24;
          var tsc = 1 + 0.07 * (tpk < 0.35 ? tpk / 0.35 : Math.max(0, 1 - (tpk - 0.35) / 0.65));
          drawPumpCrop(tg.x, tg.y, tg.r * 1.45, tsc);
        }
        if (isBoss) {
          /* v2.1.4: 보스 약점 마커는 가장 위 레이어(픽셀 코너 브래킷)에서만 그린다 — 매끈한 원형 링/빨간 점멸 없음 */
          continue;
        }

        /* v2.1: 첫판(이펙트 0개) 타깃 노란 원 버그 — 원인은 피격 순간의 targetFlash 링(stroke)이었다.
         *  n02Ready 는 N02 보유 시에만, bountyTargetId 는 S17 보유 시에만 켜지므로 0개 첫판엔 false/null (실측 확인).
         *  링 대신 몸통 안쪽 부드러운 글로우만 깔아 타깃 위에 둘레 원이 그려지지 않게 한다. */
        if (tbf > 0) {
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r + 10 + (1 - tbf) * 16, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(243,192,82,' + (0.42 * tbf).toFixed(3) + ')';
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(255,232,158,' + (0.9 * tbf).toFixed(3) + ')';
          ctx.stroke();
        }
        if (n02Ready && run.effects.ownedSet && run.effects.ownedSet.N02) {
          var npulse = 0.55 + 0.45 * Math.sin(run.time * 8);
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r + 8 + 1.5 * npulse, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(243,192,82,' + (0.45 + 0.4 * npulse).toFixed(3) + ')';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        var tLvImg = (ART && tlv >= 2) ? ART.target(tlv) : null;
        if (tLvImg) {
          var tLvS = tg.r * 2.75;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tLvImg, tg.x - tLvS / 2, tg.y - tLvS / 2 + tg.r * 0.35, tLvS, tLvS);
          ctx.imageSmoothingEnabled = false;
        }
        if (!paintedLabels) {
          var tLabY = tg.y + tg.r + 8.6;                 // v2.1.6: 본체 림과 2~3 CSS px 여유
          setFont('800 11.5px "JetBrains Mono", ui-monospace, Menlo, monospace');
          fillTextCrisp(String(tg.num), tg.x, tLabY, tf > 0 ? '#FFE89E' : '#FFFDF5', 1.0);
        }
        var tBadgeDy = targetBadgeDy(stg, tg.r, R.view.scale || 1);
        drawLvBadge(tg.x, tg.y + tBadgeDy, tlv, 'target');

        if (run.effects && run.effects.ownedSet && run.effects.ownedSet.S17 && run.effects.buf.bountyTargetId === tg.id) {
          var bob = Math.sin(run.time * 8) * 2;
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(tg.x, tg.y - tg.r - 16 + bob);
          ctx.lineTo(tg.x + 5, tg.y - tg.r - 10 + bob);
          ctx.lineTo(tg.x, tg.y - tg.r - 4 + bob);
          ctx.lineTo(tg.x - 5, tg.y - tg.r - 10 + bob);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
      }

      // ── v2.1.3 §21: 피격 도트 스파크·꽃잎 버스트(최대 3층) — 보스전은 보스 전용 레이어에서 이미 그림 ──
      if (!isBossArena) drawFxLayer(false, false);

      // ── 플리퍼 (v1.2: N03 와이드 플리퍼 — f.len 그대로 그려 충돌체와 동기화) ──
      var fs = world.flippers;
      for (i = 0; i < fs.length; i++) {
        var f = fs[i];
        var tx = f.px + Math.cos(f.angle) * f.len;
        var ty = f.py + Math.sin(f.angle) * f.len;
        var ffl = Math.max(0, Math.min(1, R.flipperFlash[f.side] / 0.13));
        ctx.lineCap = 'round';
        if (wideActive) {
          var wp = 0.6 + 0.4 * Math.sin(run.time * 9 + (f.side === 'L' ? 0 : 1.4));
          // 확장 글로우
          ctx.strokeStyle = 'rgba(253,224,71,' + (0.26 + 0.16 * wp).toFixed(3) + ')';
          ctx.lineWidth = f.r * 2 + 12 + 3 * wp;
          ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
          // 확장분 외곽선 (기본 길이 70 이후 구간 강조)
          var bx0 = f.px + Math.cos(f.angle) * 70, by0 = f.py + Math.sin(f.angle) * 70;
          ctx.strokeStyle = 'rgba(254,240,138,' + (0.5 + 0.3 * wp).toFixed(3) + ')';
          ctx.lineWidth = f.r * 2 + 5;
          ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(tx, ty); ctx.stroke();
        }
        // v2.0 풀아트 플리퍼 — 드라이브 flipper-left.png (피벗→팁 = f.len + FLIP_R world · 우측은 상하 반전)
        var fImg = ART ? ART.flipper() : null;
        if (fImg) {
          var FM = ART.FLIPPER;
          var fGap = (FLIP_ART_GAP[stg] != null) ? FLIP_ART_GAP[stg] : 9;
          var wpp = (f.len + 8 + fGap) / ART.FLIPPER_TIP_LEN;
          var fhx = f.px - Math.cos(f.angle) * fGap, fhy = f.py - Math.sin(f.angle) * fGap;
          ctx.save();
          ctx.translate(fhx, fhy);
          ctx.rotate(f.angle - ART.FLIPPER_BASE_ANG);
          if (f.side === 'R') ctx.scale(1, -1);
          ctx.scale(wpp, wpp);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(fImg, -FM.pivotX, -FM.pivotY, FM.w, FM.h);
          ctx.imageSmoothingEnabled = false;
          ctx.restore();
          if (ffl > 0) {
            ctx.strokeStyle = 'rgba(255,251,225,' + (0.2 + 0.45 * ffl).toFixed(3) + ')';
            ctx.lineWidth = f.r * 2 + 3;
            ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
          }
        } else {
          ctx.strokeStyle = ffl > 0 ? 'rgba(236,252,203,' + (0.3 + 0.3 * ffl).toFixed(3) + ')' : (wideActive ? 'rgba(253,224,71,0.30)' : 'rgba(201,169,110,0.22)');
          ctx.lineWidth = f.r * 2 + 8 + ffl * 4;
          ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
          ctx.strokeStyle = ffl > 0 ? '#ecfccb' : (wideActive ? '#fde047' : '#C9A96E');
          ctx.lineWidth = f.r * 2;
          ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
        }
        if (wideActive) {
          // 끝단 캡 + 확장 방향 표시
          ctx.beginPath(); ctx.arc(tx, ty, f.r * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = '#fef9c3'; ctx.fill();
          ctx.lineWidth = 1.4; ctx.strokeStyle = '#b45309'; ctx.stroke();
        }
      }

      // ── v1.2 세이프티 범퍼 (하단 위험 구역 · 위로 반사) ──
      if (safetyOn) {
        // v1.3: 30초 한시 유지 — 마지막 5초는 4Hz 깜빡임으로 종료 임박 표시
        var sLeft = (eBuf && eBuf.safetyUntil) ? (eBuf.safetyUntil - run.time) : 999;
        var blinkLast = (root.PinballCollision && root.PinballCollision.TUNE) ? (root.PinballCollision.TUNE.safetyBlinkLast || 5) : 5;
        var blinkOff = sLeft <= blinkLast && (Math.floor(run.time * 8) % 2 === 1);
        if (!blinkOff) {
        var sfA = Math.max(0, Math.min(1, R.safetyFlash / 0.3));
        var sfP = 0.5 + 0.5 * Math.sin(run.time * 6);
        ctx.beginPath();
        ctx.arc(safetyOn.x, safetyOn.y, safetyOn.r + 6 + sfA * 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(110,231,183,' + (0.14 + 0.10 * sfP + 0.30 * sfA).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(safetyOn.x, safetyOn.y, safetyOn.r, 0, Math.PI * 2);
        ctx.fillStyle = sfA > 0 ? 'rgba(209,250,229,' + (0.55 + 0.4 * sfA).toFixed(3) + ')' : '#064e3b';
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = sfA > 0 ? '#ffffff' : '#6ee7b7';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(safetyOn.x, safetyOn.y, safetyOn.r - 4.5, 0, Math.PI * 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(167,243,208,0.9)';
        ctx.stroke();
        ctx.fillStyle = sfA > 0 ? '#064e3b' : '#a7f3d0';
        setFont('800 10px "JetBrains Mono", ui-monospace, Menlo, monospace');
        ctx.fillText('▲', safetyOn.x, safetyOn.y + 0.5);
        }
      }

      // ── v1.2 생존 구제 충전 배지 (라스트 찬스 금색 · 더블 디펜스 청록) ──
      function drawSaveBadge(bx, by, col, on) {
        var bp = on ? (0.7 + 0.3 * Math.sin(run.time * 6)) : 0.18;
        ctx.globalAlpha = bp;
        ctx.beginPath();
        ctx.moveTo(bx, by - 7.5); ctx.lineTo(bx + 5.5, by - 5); ctx.lineTo(bx + 5.5, by + 0.5);
        ctx.lineTo(bx, by + 6.5); ctx.lineTo(bx - 5.5, by + 0.5); ctx.lineTo(bx - 5.5, by - 5); ctx.closePath();
        ctx.fillStyle = on ? col : '#334155';
        ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(4,6,13,0.9)'; ctx.stroke();
        if (on) {
          ctx.fillStyle = '#04111f';
          setFont('900 7px Pretendard, -apple-system, sans-serif');
          ctx.fillText('S', bx, by - 0.5);
        }
        ctx.globalAlpha = 1;
      }
      if (lastChanceOn || n04On || (run.effects.ownedSet && (run.effects.ownedSet.S16 || run.effects.ownedSet.N04))) {
        drawSaveBadge(152 * sxD, 786, '#fde047', lastChanceOn);
        drawSaveBadge(218 * sxD, 786, '#6ee7b7', n04On);
      }

      // ── v1.5 TARGET LOCK (getObjective 단일 상태 구독) + 발사 힌트/게이지 ──
      drawTargetLocks(run, obj);
      drawLaneLaunch(run, opts);

      // v2.1.7: 가로 충전 바(v1.9.0 잔재) 제거 — 세로 충전 게이지(drawLaneLaunch) 1개 단일 유지
      var lnP = world.table.lane;
      if (R.laneFlash > 0) {
        ctx.fillStyle = 'rgba(125,211,252,' + ((R.laneFlash / 0.2) * 0.3).toFixed(3) + ')';
        ctx.fillRect(lnP.dividerX + 1, lnP.floorY - 48, lnP.wallX - lnP.dividerX + 1, 46);
      }

      // v0.9 볼 잔상 — 공의 실제 좌표 히스토리(링 버퍼)를 따라가는 테이퍼드 리본(혜성 꼬리).
      //   머리(공 쪽)는 굵고 밝은 아이보리 → 중간 민트 → 꼬리 끝은 골드로 옅어지며 투명하게 가늘어진다.
      //   쿼드 세그먼트 fill 만 사용(곡선 추종) · shadowBlur 0 · 저속(R.trails 없음)에서는 그리는 것 0.
      if (run) {
        var nowT2 = run.time, TL = R.trailAge || 0.20;
        for (var tid in R.trails) {
          var arr = R.trails[tid];
          if (!arr || arr.length < 2) continue;
          var bAll = world.balls || [], bRef = null, bi2;
          for (bi2 = 0; bi2 < bAll.length; bi2++) if (String(bAll[bi2].id) === String(tid)) { bRef = bAll[bi2]; break; }
          if (!bRef) continue;
          /* 최신(머리=공 중심) → 과거 순서. 공 중심과 겹치는 샘플은 생략 */
          var rpts = [{ x: bRef.x, y: bRef.y, age: 0 }];
          for (var k2 = arr.length - 1; k2 >= 0; k2--) {
            var sp2 = arr[k2];
            var sAge = nowT2 - sp2.t;
            if (sAge < 0) sAge = 0;
            if (sAge >= TL) continue;
            var ddx = sp2.x - bRef.x, ddy = sp2.y - bRef.y;
            if (ddx * ddx + ddy * ddy < 1.44) continue;
            rpts.push({ x: sp2.x, y: sp2.y, age: sAge });
          }
          if (rpts.length < 2) continue;
          var headW = (bRef.r || 10) * 1.9;                 // 머리 폭(월드) — 공 지름의 1.9배에서 꼬리 끝 0으로
          for (var q2 = 0; q2 < rpts.length - 1; q2++) {
            var pA = rpts[q2], pB = rpts[q2 + 1];
            var sdx = pB.x - pA.x, sdy = pB.y - pA.y;
            var segLen = Math.sqrt(sdx * sdx + sdy * sdy);
            if (segLen < 0.01) continue;
            var ux = sdx / segLen, uy = sdy / segLen;
            var nx = -uy, ny = ux;
            var sA = Math.min(1, pA.age / TL), sB = Math.min(1, pB.age / TL);
            var wA = headW * Math.pow(1 - sA, 0.85), wB = headW * Math.pow(1 - sB, 0.85);
            var tm = (sA + sB) * 0.5;
            var alpha = Math.pow(1 - tm, 1.45) * 0.95;        // 꼬리 끝으로 갈수록 투명
            if (alpha < 0.012) continue;
            var cR, cG, cB;
            if (tm < 0.4) { var u1 = tm / 0.4; cR = 255 + (63 - 255) * u1; cG = 253 + (224 - 253) * u1; cB = 245 + (197 - 245) * u1; }
            else { var u2 = Math.min(1, (tm - 0.4) / 0.45); cR = 63 + (243 - 63) * u2; cG = 224 + (192 - 224) * u2; cB = 197 + (82 - 197) * u2; }
            /* 인접 쿼드가 살짝 겹치도록 진행 방향으로 0.35 world 씩 연장 (이음매 0) */
            var ax2 = pA.x - ux * 0.35, ay2 = pA.y - uy * 0.35, bx2 = pB.x + ux * 0.35, by2 = pB.y + uy * 0.35;
            ctx.beginPath();
            ctx.moveTo(ax2 + nx * wA * 0.5, ay2 + ny * wA * 0.5);
            ctx.lineTo(bx2 + nx * wB * 0.5, by2 + ny * wB * 0.5);
            ctx.lineTo(bx2 - nx * wB * 0.5, by2 - ny * wB * 0.5);
            ctx.lineTo(ax2 - nx * wA * 0.5, ay2 - ny * wA * 0.5);
            ctx.closePath();
            ctx.fillStyle = 'rgba(' + Math.round(cR) + ',' + Math.round(cG) + ',' + Math.round(cB) + ',' + alpha.toFixed(3) + ')';
            ctx.fill();
            /* 머리 하이라이트 — 앞쪽 40% 구간에 밝은 아이보리 코어(폭 42%)를 한 겹 더 */
            if (tm < 0.4) {
              var cwA = wA * 0.42, cwB = wB * 0.42;
              ctx.beginPath();
              ctx.moveTo(ax2 + nx * cwA * 0.5, ay2 + ny * cwA * 0.5);
              ctx.lineTo(bx2 + nx * cwB * 0.5, by2 + ny * cwB * 0.5);
              ctx.lineTo(bx2 - nx * cwB * 0.5, by2 - ny * cwB * 0.5);
              ctx.lineTo(ax2 - nx * cwA * 0.5, ay2 - ny * cwA * 0.5);
              ctx.closePath();
              ctx.fillStyle = 'rgba(255,253,245,' + (alpha * 0.9).toFixed(3) + ')';
              ctx.fill();
            }
          }
        }
      }
      ctx.globalAlpha = 1;

      // v1.5 구제 발사 궤적 스트릭 (장치 → 인레인 입구)
      if (R.kickStreak) {
        var ks = R.kickStreak, ka = Math.max(0, ks.life / ks.max);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(110,231,183,' + (ka * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 5.5 * ka + 1.5;
        ctx.beginPath(); ctx.moveTo(ks.fromX, ks.fromY); ctx.lineTo(ks.toX, ks.toY); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (ka * 0.8).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ks.fromX, ks.fromY); ctx.lineTo(ks.toX, ks.toY); ctx.stroke();
      }

      // 파티클
      for (i = 0; i < R.particles.length; i++) {
        var pt = R.particles[i];
        ctx.globalAlpha = Math.max(0, pt.life / pt.max);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // v2.1.3: 링·VFX 시트는 drawFxLayer 로 이동
      // v0.9.2: 보스전에서도 일반 범퍼·타깃·슬링·강한 충돌·콤보 VFX(6종×5프레임 최신 시트, 크로스페이드)를 클립 없이 그린다 — 보스 코어/약점 전용 VFX만 위쪽 띠(클립) 레이어.
      drawFxLayer(false, true);
      ctx.imageSmoothingEnabled = false;

      // 별빛 공 — 은백색 코어 + 금빛 테두리 (v1.6.x 사전 캐시 스탬프 · 추가 공은 민트 식별 링)
      var balls = world.balls;
      for (i = 0; i < balls.length; i++) {
        var ball = balls[i];
        if (ball.extra) {
          ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r + 4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(63,224,197,0.18)'; ctx.fill();
        }
        var bImg = ART ? ART.ball() : null;
        if (bImg) {
          var bSize = ball.r * 2.6;                 // 별 구슬 트레일 공 (r=10 → 26 world)
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(bImg, ball.x - bSize / 2, ball.y - bSize / 2, bSize, bSize);
          ctx.imageSmoothingEnabled = false;
          if (ball.extra) {
            ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r + 1.4, 0, Math.PI * 2);
            ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(63,224,197,0.9)'; ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
          ctx.fillStyle = '#F8FAFC'; ctx.fill();
          ctx.lineWidth = 1.5; ctx.strokeStyle = '#F3C052'; ctx.stroke();
        }
      }

      // 팝업 (v1.1: 큰 COMBO + 작은 총점 1개 / 보스 HP 피해는 아래 방향)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (i = 0; i < R.popups.length; i++) {
        var pp = R.popups[i];
        var life = pp.life || 1.15;
        var ageN = pp.age / life;
        var alpha = ageN < 0.68 ? 1 : Math.max(0, 1 - (ageN - 0.68) / 0.32);
        ctx.globalAlpha = alpha;
        if (pp.kind === 'hit') {
          drawHitPopup(pp);
        } else if (pp.kind === 'save') {
          // v1.2 생존 구제 성공 순간: 큰 '구제!' + 효과명
          var saveUp = 12 * Math.min(1, pp.age * 4);
          var saveScale = 1 + 0.55 * Math.exp(-pp.age * 10);
          ctx.save();
          ctx.translate(pp.x, pp.y - saveUp);
          ctx.scale(saveScale, saveScale);
          setFont('900 26px Pretendard, -apple-system, sans-serif');
          fillTextCrisp(pp.text, 0, 0, pp.color || '#6ee7b7', 1.8);
          if (pp.sub) {
            setFont('800 12px Pretendard, -apple-system, sans-serif');
            fillTextCrisp(pp.sub, 0, 19, '#f8fafc', 1.2);
          }
          ctx.restore();
          lastFont = '';             // restore 로 ctx.font 복원 — 캐시 무효화
        } else if (pp.kind === 'bloom') {
          // v1.6.0 시설 레벨업 작은 피드백 (큰 배너 금지 — 작고 짧게)
          var blRise = 9 * Math.min(1, pp.age * 4);
          setFont('900 ' + (11 / (R.view.scale || 1)).toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
          fillTextCrisp(pp.text, pp.x, pp.y - blRise, pp.color || '#fde68a', 1.1 / (R.view.scale || 1));
        } else if (pp.kind === 'return') {
          // v1.5 인레인 RETURN! — 작고 짧은 생존 피드백 (시야를 가리지 않게)
          var retRise = 8 * Math.min(1, pp.age * 4);
          setFont('900 ' + (12.5 / (R.view.scale || 1)).toFixed(2) + 'px Pretendard, -apple-system, sans-serif');
          fillTextCrisp(pp.text, pp.x, pp.y - retRise, pp.color || '#a7f3d0', 1.1 / (R.view.scale || 1));
        } else if (pp.kind === 'bossDamage') {
          // v2.1.5 HP 피해 팝업: 보스 위에서 위로 살짝 떠오르며 사라짐 (점수 팝업은 좌/우 바깥)
          var upD = 10 * Math.min(1, pp.age * 2.2);
          setFont((pp.virtual ? '800 12px' : (pp.convert ? '800 13px' : '900 15px')) + ' Pretendard, -apple-system, sans-serif');
          fillTextCrisp(pp.text, pp.x, pp.y - upD, pp.color || '#f87171', 1.4);
        } else {
          // info 텍스트(장갑 해제·순차 단계 등 — 점수 팝업 아님)
          var rise = 24 * Math.min(1, ageN * 1.4);
          setFont((pp.big ? '900 22px' : '800 12.5px') + ' Pretendard, -apple-system, sans-serif');
          fillTextCrisp(pp.text, pp.x, pp.y - rise, pp.color || '#fde047', pp.big ? 1.9 : 1.2);
        }
      }
      ctx.globalAlpha = 1;

      // v1.5 TARGET LOCK 적중 체크 플래시 (적중 순간 짧게)
      for (i = 0; i < R.objChecks.length; i++) {
        var oc = R.objChecks[i];
        var oa = Math.max(0, 1 - oc.age / oc.life);
        ctx.globalAlpha = oa;
        drawCheckMark(oc.x, oc.y - 10 * Math.min(1, oc.age * 4), 12 / (R.view.scale || 1), oc.color, 5.0);
      }
      ctx.globalAlpha = 1;

      // v2.1: 보스 약점 마커 — 폭발 VFX·공·콤보 팝업보다 위(가장 앞) 레이어. 약점을 정면으로 가리지 않는다.
      if (stg === 4) {
        for (i = 0; i < ts.length; i++) {
          var btg = ts[i];
          if (btg.kind !== 'boss') continue;
          var btf = Math.max(0, Math.min(1, (R.targetFlash[i] || 0) / 0.26));
          // v2.1.4: 빨간 원 점멸 제거 → 황동/민트 픽셀 코너 브래킷 (정적 · fillRect만 · 사각 모서리)
          var bR = Math.round(btg.r + 7), bLen = 9, bT = 2.4;
          var bX = Math.round(btg.x), bY = Math.round(btg.y);
          var bCol = btf > 0 ? '#FFFDF5' : '#F3C052';
          var sgn = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
          for (var bi2 = 0; bi2 < 4; bi2++) {
            var sx2 = sgn[bi2][0], sy2 = sgn[bi2][1];
            var hx = sx2 < 0 ? bX - bR : bX + bR - bLen;
            var vy = sy2 < 0 ? bY - bR : bY + bR - bLen;
            ctx.fillStyle = 'rgba(4,8,16,0.82)';
            ctx.fillRect(hx - 0.6, (sy2 < 0 ? bY - bR : bY + bR) - bT / 2 - 0.6, bLen + 1.2, bT + 1.2);
            ctx.fillRect((sx2 < 0 ? bX - bR : bX + bR) - bT / 2 - 0.6, vy - 0.6, bT + 1.2, bLen + 1.2);
            ctx.fillStyle = bCol;
            ctx.fillRect(hx, (sy2 < 0 ? bY - bR : bY + bR) - bT / 2, bLen, bT);
            ctx.fillRect((sx2 < 0 ? bX - bR : bX + bR) - bT / 2, vy, bT, bLen);
          }
          // 면 중앙 민트 픽셀 핍 (4방향 · 정적)
          ctx.fillStyle = '#3FE0C5';
          ctx.fillRect(bX - 1.5, bY - bR - 1.5, 3, 3);
          ctx.fillRect(bX - 1.5, bY + bR - 1.5, 3, 3);
          ctx.fillRect(bX - bR - 1.5, bY - 1.5, 3, 3);
          ctx.fillRect(bX + bR - 1.5, bY - 1.5, 3, 3);
        }
      }

      /* ── v0.9.2 보스 기믹(Phase 2·3): 보호막 링 · 진행 핍 · 약점 노출 / 이동 연출 ── */
      if (stg === 4 && run.bossGimmick) {
        var giR = run.bossGimmick;
        var btR = null;
        for (i = 0; i < ts.length; i++) { if (ts[i].kind === 'boss') { btR = ts[i]; break; } }
        if (btR) {
          var gfx = R.gimmickFx || (R.gimmickFx = { shieldUp: 0, block: 0, break: 0, move: 0 });
          var gx = btR.x, gy = btR.y, gr = btR.r;
          var exposedR = giR.exposedUntil > run.time;
          /* 보호막: 청록/황동 픽셀 점 링 (피격 차단 순간 살짝 바깥으로 튕김) */
          if (giR.shield) {
            var puS = 0.74 + 0.26 * Math.sin(run.time * 6.4);
            var ringRs = gr + 12 + (gfx.block > 0 ? 4 * (gfx.block / 0.34) : 0);
            var ndS = 28;
            for (var diS = 0; diS < ndS; diS++) {
              var anS = (diS / ndS) * Math.PI * 2;
              var sxS = Math.round(gx + Math.cos(anS) * ringRs), syS = Math.round(gy + Math.sin(anS) * ringRs);
              var sdS = (diS % 2 === 0) ? 3 : 2;
              ctx.fillStyle = (gfx.block > 0) ? 'rgba(224,255,248,0.95)' : ((diS % 2 === 0) ? 'rgba(63,224,197,' + puS.toFixed(3) + ')' : 'rgba(201,169,110,' + (puS * 0.92).toFixed(3) + ')');
              ctx.fillRect(sxS - sdS / 2, syS - sdS / 2, sdS, sdS);
            }
          }
          /* 연출 링: 보호막 전개 / 약점 이동 / 보호막 파괴 */
          if (gfx.shieldUp > 0) {
            var kU = 1 - gfx.shieldUp / 0.75;
            var rU = gr + 4 + kU * 42;
            ctx.strokeStyle = 'rgba(63,224,197,' + (0.85 * (1 - kU)).toFixed(3) + ')';
            ctx.lineWidth = 2.4;
            ctx.strokeRect(Math.round(gx - rU), Math.round(gy - rU), Math.round(rU * 2), Math.round(rU * 2));
          }
          if (gfx.break > 0) {
            var kB = 1 - gfx.break / 0.85;
            var rB = gr + 6 + kB * 52;
            ctx.strokeStyle = 'rgba(243,192,82,' + (0.9 * (1 - kB)).toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.strokeRect(Math.round(gx - rB), Math.round(gy - rB), Math.round(rB * 2), Math.round(rB * 2));
          }
          if (gfx.move > 0) {
            var kM = 1 - gfx.move / 0.55;
            var rM = gr + 8 + kM * 26;
            ctx.strokeStyle = 'rgba(243,192,82,' + (0.8 * (1 - kM)).toFixed(3) + ')';
            ctx.lineWidth = 2.0;
            ctx.strokeRect(Math.round(gx - rM), Math.round(gy - rM), Math.round(rM * 2), Math.round(rM * 2));
          }
          /* 상태 배지 — 범퍼 LV 배지 아래 · 타깃 위 빈 띠 (y = gy + 163 ≈ 463 world) · 약점 노출 중이면 골드 카운트다운 */
          var tagY = gy + 163;
          if (exposedR) {
            var leftSec = Math.max(0, giR.exposedUntil - run.time);
            var tagW = 138, tagH = 16;
            ctx.fillStyle = 'rgba(20,14,4,0.86)'; ctx.fillRect(gx - tagW / 2, tagY - tagH / 2, tagW, tagH);
            ctx.strokeStyle = 'rgba(243,192,82,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(gx - tagW / 2 + 0.5, tagY - tagH / 2 + 0.5, tagW - 1, tagH - 1);
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            setFont('900 9px Pretendard, -apple-system, sans-serif');
            ctx.fillStyle = '#FFE89E';
            ctx.fillText('약점 노출 ×1.5 · ' + leftSec.toFixed(1) + 's', gx, tagY + 0.4);
          } else if (giR.shield) {
            var twS = 154, thS = 15;
            ctx.fillStyle = 'rgba(6,14,24,0.88)'; ctx.fillRect(gx - twS / 2, tagY - thS / 2, twS, thS);
            ctx.strokeStyle = 'rgba(63,224,197,0.8)'; ctx.lineWidth = 1; ctx.strokeRect(gx - twS / 2 + 0.5, tagY - thS / 2 + 0.5, twS - 1, thS - 1);
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            setFont('800 8px Pretendard, -apple-system, sans-serif');
            ctx.fillStyle = '#9FE8D9';
            ctx.fillText('타깃 1·2·3', gx - 72, tagY + 0.4);
            var doneS = Math.max(0, Math.min(3, giR.seqNext - 1));
            for (var ps1 = 0; ps1 < 3; ps1++) {
              ctx.fillStyle = ps1 < doneS ? '#3FE0C5' : 'rgba(159,176,192,0.32)';
              ctx.fillRect(gx - 16 + ps1 * 7, tagY - 2.5, 5, 5);
            }
            ctx.fillStyle = '#FFE89E';
            ctx.fillText('범퍼 A·B·C', gx + 7, tagY + 0.4);
            for (var ps2 = 0; ps2 < 3; ps2++) {
              ctx.fillStyle = (giR.bumperMask & (1 << ps2)) ? '#F3C052' : 'rgba(159,176,192,0.32)';
              ctx.fillRect(gx + 49 + ps2 * 7, tagY - 2.5, 5, 5);
            }
            ctx.textAlign = 'center';
          }
        }
      }

      // 보스 타격 붉은 비네트 (그라디언트는 1회 베이킹 캐시 · globalAlpha 로 강도만 바꾼다)
      if (R.bossFlash > 0) {
        if (!gradVignette) {
          gradVignette = ctx.createRadialGradient(CXd, 420, 180, CXd, 420, 470);
          gradVignette.addColorStop(0, 'rgba(248,113,113,0)');
          gradVignette.addColorStop(1, 'rgba(248,113,113,1)');
        }
        ctx.globalAlpha = Math.min(0.5, R.bossFlash * 0.9);
        ctx.fillStyle = gradVignette;
        ctx.fillRect(0, 0, wwD, H);
        ctx.globalAlpha = 1;
      }
      // 효과 발동 섬광 테두리
      if (R.effectFlash > 0) {
        ctx.strokeStyle = R.effectColor;
        ctx.globalAlpha = (R.effectFlash / 0.6) * 0.7;
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, wwD - 6, H - 6);
        ctx.globalAlpha = 1;
      }
      // v1.2 생존 구제 성공 테두리 섬광
      if (R.saveFlash > 0) {
        ctx.strokeStyle = R.saveColor;
        ctx.globalAlpha = (R.saveFlash / 0.7) * 0.85;
        ctx.lineWidth = 8;
        ctx.strokeRect(3, 3, wwD - 6, H - 6);
        ctx.globalAlpha = 1;
      }
      // v1.5 도전 완수 CLEAR 순간 테두리 섬광 (EFFECT ACTIVATED 배너와 분리)
      if (R.clearFlash > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.globalAlpha = (R.clearFlash / 0.6) * 0.55;
        ctx.lineWidth = 4;
        ctx.strokeRect(3, 3, wwD - 6, H - 6);
        ctx.globalAlpha = 1;
      }
      /* v2.1.7: 하단 경계 마감 — 보드/배경이 화면 아래에서 뚝 끊기지 않게 밤하늘 톤(#05080F)으로 자연 페이드.
       * v2.1.8: 보스전 배경 하단 원본 복원(드레인 아치·스프링 받침대)에 맞춰, 보스 뷰는 맨 끝 5 world 얇은 경계만
       *         덮고 화면 아래 여백·아트 밖(월드 800 아래)은 #05080F 로 이어 마감한다. 일반 뷰는 기존 30 world 유지. */
      (function () {
        var vv = R.view || {};
        var cr = vv.crop || { x0: 0, x1: wwD, y0: 0, y1: H };
        var vb = cr.y1 || H;                                   // 뷰 크롭 하단 (일반 800 · 보스 775)
        var vsb = (vv.scale ? (cr.y0 || 0) + (vv.h || 0) / vv.scale : vb);   // 캔버스 화면 최하단의 월드 y
        var artBot = H;                                        // 배경 아트가 끝나는 월드 y (800)
        var fadeEnd = Math.min(vsb, artBot);                   // 화면에서 아트가 끝나는 지점
        var fh = (vb < artBot - 0.5) ? 5 : 30;                 // 보스 뷰(크롭 775) = 맨 끝 5 world · 일반 = 30 world
        var gkey = fadeEnd * 100 + fh;
        if (!R._gradBottom || R._gradBottomKey !== gkey) {
          R._gradBottom = ctx.createLinearGradient(0, fadeEnd - fh, 0, fadeEnd);
          R._gradBottom.addColorStop(0, 'rgba(5,8,15,0)');
          if (fh < 10) {
            R._gradBottom.addColorStop(0.55, 'rgba(5,8,15,0.42)');
          } else {
            R._gradBottom.addColorStop(0.55, 'rgba(5,8,15,0.62)');
          }
          R._gradBottom.addColorStop(1, '#05080F');
          R._gradBottomKey = gkey; R._gradBottomY = fadeEnd;
        }
        ctx.fillStyle = R._gradBottom;
        ctx.fillRect(cr.x0 - 2, fadeEnd - fh, (cr.x1 - cr.x0) + 4, fh + 2);
        // v2.1.7: 712·844 처럼 스테이지가 아트 보다 긴 화면 — 아트 아래 빈 여백도 같은 밤하늘 톤으로 이어 마감
        if (vsb > fadeEnd + 0.5) {
          ctx.fillStyle = '#05080F';
          ctx.fillRect(cr.x0 - 2, fadeEnd, (cr.x1 - cr.x0) + 4, (vsb - fadeEnd) + 4);
        }
      })();
    };

    R.bgCanvas = bgCanvas;      // v1.9.0: 검증용 참조(베이킹 픽셀 확인)
    R.lvBadgeColor = lvBadgeColor; R.LV_BADGE_COL = LV_BADGE_COL;   // v2.1.5: LV 배지 색 검증용
    R.bumperBadgeDy = bumperBadgeDy; R.targetBadgeDy = targetBadgeDy; R.lvBadgeHalfH = lvBadgeHalfH;   // v2.1.6: 라벨·배지 간격 검증용
    R.bgImgs = bgImgs;
    return R;
  }

  root.PinballRender = { create: create, MAX_DPR: MAX_DPR };

})(typeof globalThis !== 'undefined' ? globalThis : this);
