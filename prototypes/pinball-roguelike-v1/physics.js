/* ============================================================================
 * physics.js — 핀볼 물리 엔진 (순수 JS · DOM 의존 없음)
 * ----------------------------------------------------------------------------
 *  · 좌표계: 400 x 800 고정 월드 (y 아래쪽 증가) — v1.3: 700→800 세로 확장
 *  · 충돌체: 선분(벽·아치·가이드·레인 분리벽), 원(범퍼), 캡슐(회전 플리퍼), 원(공)
 *  · Fixed Timestep 1/60s 누적기 + 서브스텝 8회
 *    → 서브스텝당 이동량이 공 반지름의 0.4배를 넘으면 서브스텝을 2배씩 늘려
 *      최대 32회까지 분할 (고속 공 터널링 방지 · CCD) — v1.3: 64→32 스파이크 상한
 *  · 회전 플리퍼: 접촉점의 회전 선속도 v = ω × r 를 접촉 법선 성분에 실제 반영
 *      → 피벗에서 먼 끝부분(|r| 큼)일수록 접선 속도 |ω|·r 이 커져 강하게 튕김
 *
 * ── pinball-roguelike-v1 최소 확장 (기존 물리·상수·검증 동작 유지) ──────────
 *  1. targets   : 실제 공과 충돌하는 원형 타깃(kind 'target' | 'boss'). 범퍼처럼
 *                 법선 반사 + 최소 킥. boss 약점 타깃도 같은 시스템 재사용.
 *  2. slings    : kind 'sling' 선분. 일반 벽보다 강한 반발(e) + 최소 킥.
 *  3. contacts  : 페어(공 id + 대상)별 contact-active 추적. 한 번 닿은 상태에서
 *                 매 프레임 중복 이벤트를 내지 않고, 분리되면 contactExit +
 *                 짧은 재무장(cooldown) 뒤에만 다시 이벤트를 낸다.
 *  4. ballId 보완: 공-공 이벤트(ballId, ballIdB), nudge(ballId).
 *  5. flipperPower: 런타임 플리퍼 파워 배율(전역 world.flipperPower × 개별 f.power).
 *  6. sensors   : 물리 반응 없는 사각 센서 영역. 진입/이탈만 sensor 이벤트로 알림
 *                 (드레인 위험 구역 = kind 'drainDanger').
 *  ※ 자기장(force)·텔레포트는 이번 3게임에 쓰지 않으므로 넣지 않았다.
 *
 * ── v1.1 물리 구조 (플리퍼·레인·게이트) ──────────────────────────────────
 *  7. 중앙 드레인 갭: 플리퍼 rest 상태에서 캡슐 표면 간격 32.4px (26~38px 목표).
 *     피벗 x=93 / 265 (x=179 중심 대칭), FLIP_LEN 70, rest 28°/152°.
 *  8. 아웃레인 / 인레인: 좌우 대칭 가이드 레일. (v1.3: 하단 구조물 +100, 아웃레인 레일 44→40·314→318, 인레인 입구 74→78·284→280)
 *     아웃레인 = 외벽(14)과 아웃레인 레일(40) 사이 → 통과 폭 22px, 아래로 드레인.
 *     인레인   = 아웃레인 레일(40)과 인레인 입구(78,590) 사이(중심선 38px) → 플리퍼 복귀.
 *  9. 플리퍼 이벤트에 up / rising / active 추가 — 실제로 플레이어가 작동한 타격만
 *     도전 순서 카운트에 인정하기 위한 판정용(물리 반발 자체는 동일).
 * 10. 발사 레인 원웨이 게이트: 새 공 스폰 시 openLaneGate(), 공이 레인을 빠져나가
 *     메인 필드로 나가면 자동 폐쇄(역진입 차단). 게이트는 kind 'gate' 선분.
 * ========================================================================== */
(function (root) {
  'use strict';

  /* ---- 상수 -------------------------------------------------------------- */
  var WORLD_W = 400, WORLD_H = 800;
  var DT = 1 / 60;                 // 고정 시간 간격 (s)
  var BASE_SUBSTEPS = 8;           // 기본 서브스텝 8회
  var MAX_SUBSTEPS = 32;           // CCD 추가 분할 상한 (v1.3: 64→32 — MAX_SPEED에서 필요분 16의 2배 안전 여유)
  var CCD_DISP_FACTOR = 0.4;       // 서브스텝당 허용 이동량 = BALL_R * 0.4 (4.0 u)
  var BALL_R = 10;
  var WALL_R = 2;                  // 선분 벽 충돌 반지름 (화면 선 두께 4 = 2*WALL_R)
  var FLIP_R = 8;                  // 플리퍼 캡슐 반지름 (화면 두께 16 = 2*FLIP_R)
  var GRAVITY = 950;               // 월드 단위/s^2
  var MAX_SPEED = 2200;            // 공 최대 속도 상한
  var STALL_SPEED = 16;            // 이 속도 미만이
  var STALL_TIME = 1.5;            // 1.5초 지속되면 저속 끼임 탈출 넛지
  var DRAIN_Y = 790;               // 이 y 아래로 가면 드레인 (v1.3: 690→790)
  var DRAIN_OUT = 860;             // 완전 이탈 안전 컷

  var FLIP_LEN = 70;               // 플리퍼 피벗→끝 기본 길이
  var FLIP_LEN_MAX = 74;           // v1.2 와이드 플리퍼 최대 길이 (rest 캡슐 표면 갭 25.3px > 공 지름 20px)
  var FLIP_LEN_RATE = 40;          // v1.2 플리퍼 길이 확장·복원 속도 (px/s — 4px ≈ 0.1s)
  var FLIP_UP_ANG_SPEED = 19;      // rad/s — 올릴 때 각속도 (v1.5.1: 14→19, 58° 풀 스윙 72ms→~53ms)
  var FLIP_DOWN_ANG_SPEED = 8.5;   // rad/s — 복귀 각속도

  /* v1.8.0 ref2 곡선 테이블 — 슬링샷 삼각형(플리퍼 바로 위 옆쪽 · 인레인 안쪽) */
  var SLING_ANCHOR_X = 113, SLING_ANCHOR_Y = 556;   // 좌 슬링 PNG 앵커 top-center (우측 = 358-113 = 245)
  var SLING_HX0 = -22.75, SLING_HX1 = 23.5, SLING_HY = 66.75;   // 앵커 기준 빗변: 좌상(-22.75,0) → 우하(+23.5,66.75)
  var SLING_GEO = {
    SL: { ax: SLING_ANCHOR_X + SLING_HX0, ay: SLING_ANCHOR_Y, bx: SLING_ANCHOR_X + SLING_HX1, by: SLING_ANCHOR_Y + SLING_HY },
    SR: { ax: 358 - (SLING_ANCHOR_X + SLING_HX0), ay: SLING_ANCHOR_Y, bx: 358 - (SLING_ANCHOR_X + SLING_HX1), by: SLING_ANCHOR_Y + SLING_HY }
  };
  /* 상단 이중 황동 가이드 레일(스우시) — 아치 안쪽을 감싸는 곡선 가이드 (좌우 대칭, x→358-x) */
  var SWOOSH_L_CTRL = [[122, 96], [102, 104], [84, 119], [70, 141], [61, 169], [59, 199], [64, 229], [72, 252]];
  var SWOOSH_R_CTRL = SWOOSH_L_CTRL.map(function (p) { return [358 - p[0], p[1]]; });
  /* 인레인 바닥 곡선 (아웃레인 레일 x=44 → 플리퍼 피벗 앞 (98,690)) */
  var INFLOOR_L_CTRL = [[44, 648], [60, 664], [78, 679], [98, 690]];
  var INFLOOR_R_CTRL = INFLOOR_L_CTRL.map(function (p) { return [358 - p[0], p[1]]; });

  /* Catmull-Rom 샘플링 → 촘촘한 곡선 폴리라인 (충돌 chord + 렌더 곡선 공용) */
  function smoothPts(ctrl, perSeg) {
    var out = [], n = ctrl.length, i, k;
    function P(i2) {
      if (i2 < 0) return [2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1]];
      if (i2 >= n) return [2 * ctrl[n - 1][0] - ctrl[n - 2][0], 2 * ctrl[n - 1][1] - ctrl[n - 2][1]];
      return ctrl[i2];
    }
    for (i = 0; i < n - 1; i++) {
      var p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (k = 0; k < perSeg; k++) {
        var t = k / perSeg, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
      }
    }
    var last = ctrl[n - 1];
    out.push([last[0], last[1]]);
    return out;
  }

  /* v1.1 레인/게이트 상수 */
  var PLAY_CENTER_X = 179;         // 플레이 필드 중심 (좌벽 14 · 레인 분리벽 344)
  var OUTLANE_RAIL_X = 44;         // 왼쪽 아웃레인/인레인 분리 레일 x (우측 358-44=314) — v1.4: 40→44 (Y-분기 포스트·암 수용)
  /* v1.4 옆 아웃레인 Y-분기: 레일 상단 둥근 분기 포스트(원형 충돌체) + 인레인 입구 깔때기 암 */
  var BRANCH_POST_Y = 590;         // 분기 포스트 중심 y (레일 상단)
  var BRANCH_POST_R = 5;           // 분기 포스트 반지름 — 아웃레인 통과 폭 23px(벽 16 ~ 포스트 표면 39) 확보
  var BRANCH_ARM_TX = 38;          // 분기 암(깔때기) 윗끝 x — 이 왼쪽으로 떨어지면 아웃레인, 오른쪽은 암을 타고 인레인
  var BRANCH_ARM_TY = 558;         // 분기 암 윗끝 y
  var BRANCH_ARM_R = 1.5;          // 분기 암 선분 반지름 — 윗끝 표면 x=36.5 (외벽 표면 16과 사이 20.5px > 공 20px, 끼임 0)
  var BRANCH_POST_E = 0.50;        // 분기 포스트·암 반발계수 (가이드 레일과 동일)
  var DIVIDER_X = 344;             // 발사 레인 분리벽 x
  var GATE_Y0 = 300, GATE_Y1 = 288; // 게이트 왼쪽(분리벽 상단) / 오른쪽 끝 y — 오른쪽이 살짝 높다
  var GATE_CLEAR_Y = 280;          // 레인 공이 이 y 위로 완전히 벗어나면 게이트 폐쇄
  var LANE_ARM_Y = 302;            // 레인 안(분리벽 상단 아래) 공만 원웨이 판정 대상으로 무장

  /* v1.5 왼쪽 아웃레인 1회성 물리 구제 장치 (스테이지당 1회 충전 · 오른쪽 아웃레인은 없음)
   *  · 왼쪽 아웃레인 채널(외벽 표면 16 ~ 아웃레인 레일 표면 42) 하단 y>=742 로 공이 내려오면
   *    충전 상태일 때 1회만 안쪽 인레인 입구(64,596)로 순간 복귀 발사해 중·상단 필드로 튕겨 올린다.
   *    (아웃레인 채널 위쪽은 슬링샷이 막고 있어 수직 상승으로는 필드로 나올 수 없다 — 인레인 경사로 복귀)
   *    소모 후에는 아무 반응 없이 드레인. */
  var KICKBACK_CX = 28;            // 장치 중심 x (아웃레인 채널 중심)
  var KICKBACK_TRIGGER_Y = 742;    // 공 중심이 이 y 아래 + 채널 안이면 발동
  var KICKBACK_X_MAX = 42;         // 이 x 왼쪽 = 아웃레인 채널 (레일 표면)
  var KICKBACK_START_X = 64;       // 복귀 발사 위치 (인레인 입구 안)
  var KICKBACK_START_Y = 596;
  var KICKBACK_VX = 170;           // 안쪽(오른쪽)으로 빠져 슬링샷 오른쪽을 지나 중·상단으로
  var KICKBACK_SPEED = 1150;       // 위로 튕기는 속도

  var E_WALL = 0.55;
  var E_ARCH = 0.50;
  var E_GUIDE = 0.50;
  var E_FLIPPER = 0.35;
  var E_BUMPER = 0.98;
  var BUMPER_KICK = 440;           // 범퍼 최소 반발 속도 (접선 법선 방향)
  var E_BALL = 0.95;
  var IMPACT_MIN = 25;             // 접촉 법선 상대속도가 이보다 클 때만 '충돌'로 집계 (정지 접촉 제외)

  /* ---- v1 확장 상수 ------------------------------------------------------ */
  var E_TARGET = 0.55;             // 타깃 반발계수
  var TARGET_KICK = 170;           // 타깃 최소 반발 속도 (법선 방향)
  var E_SLING = 0.60;              // 슬링샷 반발계수 (벽 0.55보다 강함)
  var SLING_KICK = 320;            // 슬링샷 최소 반발 속도
  var CONTACT_COOLDOWN = 0.12;     // 접촉 종료 후 같은 페어 재집계까지의 재무장 시간 (s)

  function deg(d) { return d * Math.PI / 180; }

  /* ---- 테이블 형상 ------------------------------------------------------- */
  function buildTable() {
    var segments = [];
    var archPts = [];

    function seg(ax, ay, bx, by, kind, e, r) {
      segments.push({
        ax: ax, ay: ay, bx: bx, by: by,
        kind: kind,
        e: (e == null ? E_WALL : e),
        r: (r == null ? WALL_R : r)
      });
    }

    // 좌·우 외벽 (v1.3: 하단 660→760)
    seg(14, 190, 14, 760, 'wall', E_WALL);
    seg(386, 190, 386, 760, 'wall', E_WALL);

    // 상단 곡선 아치 레일 (타원: 중심 200,190 / rx 186 / ry 150) — 24개 선분
    var ARCH_N = 24;
    var prev = null;
    for (var i = 0; i <= ARCH_N; i++) {
      var t = Math.PI * i / ARCH_N;
      var x = 200 - 186 * Math.cos(t);
      var y = 190 - 150 * Math.sin(t);
      archPts.push({ x: x, y: y });
      if (prev) seg(prev.x, prev.y, x, y, 'arch', E_ARCH);
      prev = { x: x, y: y };
    }

    // 우측 발사 레인: 분리벽 + 레인 바닥
    seg(344, 300, 344, 750, 'divider', E_WALL);
    seg(344, 760, 386, 760, 'laneFloor', E_WALL);

    // v1.8.0 ref2 곡선 레인 구조 (x=179 중심 대칭) — v1.4 Y-분기 골격 유지 + 곡선 파이프
    //     · 분리 레일 x=44(우측 314), 상단 분기 포스트(44,590)·분기 암(38,558)-(44,590) 유지.
    //     · 아웃레인: 외벽(14) ~ 레일(44) 사이 채널 → 아래로 드레인.
    //     · 인레인: 레일(44) ~ 슬링샷 왼쪽 세로변(90.25) 사이 → 인레인 바닥 곡선 → 플리퍼 피벗 앞(98,690) 복귀.
    //       (v1.7 의 직선 가이드 (78,590)-(90,636) 은 슬링 프레임 왼쪽 세로변으로 대체 — ref2 '인레인→플리퍼 피벗' 연결)
    var curves = [];
    function addCurve(ctrl, kind, e, r, perSeg) {
      var pts = smoothPts(ctrl, perSeg || 3);
      for (var ci = 1; ci < pts.length; ci++) {
        seg(pts[ci - 1][0], pts[ci - 1][1], pts[ci][0], pts[ci][1], kind, e, r);
      }
      curves.push({ kind: kind, pts: pts });
      return pts;
    }
    seg(OUTLANE_RAIL_X, BRANCH_POST_Y, OUTLANE_RAIL_X, 750, 'outlane', E_GUIDE);
    seg(BRANCH_ARM_TX, BRANCH_ARM_TY, OUTLANE_RAIL_X, BRANCH_POST_Y, 'branch', E_GUIDE, BRANCH_ARM_R);
    seg(358 - OUTLANE_RAIL_X, BRANCH_POST_Y, 358 - OUTLANE_RAIL_X, 750, 'outlane', E_GUIDE);
    seg(358 - BRANCH_ARM_TX, BRANCH_ARM_TY, 358 - OUTLANE_RAIL_X, BRANCH_POST_Y, 'branch', E_GUIDE, BRANCH_ARM_R);
    // 슬링 지지벽: 왼쪽 세로변(+ 인레인 내벽 연장) / 아랫변 (빗변은 collision.js slings 의 live 슬링샷)
    var slLx = SLING_ANCHOR_X + SLING_HX0, slRx = 358 - slLx;
    seg(slLx, SLING_ANCHOR_Y, slLx, SLING_ANCHOR_Y + SLING_HY, 'inlane', E_GUIDE);
    seg(slRx, SLING_ANCHOR_Y, slRx, SLING_ANCHOR_Y + SLING_HY, 'inlane', E_GUIDE);
    seg(slLx, SLING_ANCHOR_Y + SLING_HY, SLING_ANCHOR_X + SLING_HX1, SLING_ANCHOR_Y + SLING_HY, 'slingwall', E_GUIDE);
    seg(slRx, SLING_ANCHOR_Y + SLING_HY, 358 - (SLING_ANCHOR_X + SLING_HX1), SLING_ANCHOR_Y + SLING_HY, 'slingwall', E_GUIDE);
    // 인레인 바닥 곡선 → 플리퍼 피벗 앞
    addCurve(INFLOOR_L_CTRL, 'infloorL', E_GUIDE, WALL_R, 3);
    addCurve(INFLOOR_R_CTRL, 'infloorR', E_GUIDE, WALL_R, 3);
    // 상단 이중 황동 가이드 레일(아치 안쪽 스우시) — 곡선 가이드 (공 반사 있음)
    addCurve(SWOOSH_L_CTRL, 'swooshL', E_GUIDE, WALL_R, 4);
    addCurve(SWOOSH_R_CTRL, 'swooshR', E_GUIDE, WALL_R, 4);

    // v1.4 분기 포스트 (좌우 대칭 원형 충돌체 — 아웃레인/인레인 경계 레일 상단)
    var posts = [
      { id: 'PL', x: OUTLANE_RAIL_X, y: BRANCH_POST_Y, r: BRANCH_POST_R, e: BRANCH_POST_E },
      { id: 'PR', x: 358 - OUTLANE_RAIL_X, y: BRANCH_POST_Y, r: BRANCH_POST_R, e: BRANCH_POST_E }
    ];

    // v1.1 발사 레인 원웨이 게이트 (분리벽 상단 → 오른쪽 벽, 살짝 경사)
    //   open=true 이면 없는 충돌체(발사 통과), 폐쇄되면 메인 필드에서 레인으로 내려오는 공을 막는다.
    //   segments 배열에는 넣지 않고 table.gate 로 따로 둔다(열릴 때 세그먼트 순회에 끼지 않도록).
    var gateSeg = {
      ax: DIVIDER_X, ay: GATE_Y0, bx: 386, by: GATE_Y1,
      kind: 'gate', e: E_WALL, r: WALL_R, open: true
    };

    // v1.8.0 ref2 삼각 범퍼 3개 (상단 A·B / 중앙 C) — 축소 r=18 (시각 링 48 world)
    var bumpers = [
      { id: 'A', x: 120, y: 250, r: 18, e: E_BUMPER, kick: BUMPER_KICK },
      { id: 'B', x: 238, y: 250, r: 18, e: E_BUMPER, kick: BUMPER_KICK },
      { id: 'C', x: 179, y: 340, r: 18, e: E_BUMPER, kick: BUMPER_KICK }
    ];

    return {
      segments: segments,
      archPts: archPts,
      curves: curves,           // v1.8.0: 렌더용 매끈 곡선 폴리라인 (swooshL/R · infloorL/R)
      swooshPts: { L: curves[curves.length - 2].pts, R: curves[curves.length - 1].pts },
      bumpers: bumpers,
      posts: posts,             // v1.4 Y-분기 포스트 (정지 원형 충돌체 · 점수 없음)
      targets: [],
      slings: [],
      sensors: [],
      safety: null,             // v1.2 세이프티 범퍼 (addSafetyBumper 시 생성)
      // v1.5 왼쪽 아웃레인 1회성 구제 장치 — createWorld({kickback:true}) 로 만든 스테이지 월드에서만 충전된다
      kickback: { side: 'L', cx: KICKBACK_CX, cy: 752, triggerY: KICKBACK_TRIGGER_Y, xMax: KICKBACK_X_MAX, charged: false, saves: 0 },
      laneX: 365,
      laneRestY: 760 - WALL_R - BALL_R,  // 748 (v1.3: 648→748)
      drainY: DRAIN_Y,
      gate: gateSeg
    };
  }

  // v1.1: 피벗 93 / 265 → rest 끝단 중심 x = 154.8 / 203.2 (중심 179 대칭)
  //       캡슐 표면 간 간격 = (203.2 - 154.8) - 2*FLIP_R = 32.4px (목표 26~38px)
  var FLIP_DEFS = [
    { side: 'L', px: 93,  py: 700, rest: deg(28),  active: deg(-30) },
    { side: 'R', px: 265, py: 700, rest: deg(152), active: deg(210) }
  ];

  /* ---- 월드 생성 --------------------------------------------------------- */
  /* opts (선택): { bumpers, targets, slings, sensors } — 단계별 테이블 구성 */
  function createWorld(opts) {
    var table = buildTable();
    if (opts) {
      if (opts.bumpers) table.bumpers = opts.bumpers;
      if (opts.targets) table.targets = opts.targets;
      if (opts.sensors) table.sensors = opts.sensors;
      if (opts.kickback) table.kickback.charged = true;      // v1.5: 스테이지 월드 → 왼쪽 구제 장치 충전 상태로 시작
      if (opts.slings) {
        table.slings = opts.slings;
        for (var si = 0; si < opts.slings.length; si++) {
          var sl = opts.slings[si];
          // 슬링샷은 기존 선분 충돌체의 확장 (kind:'sling').
          table.segments.push({
            ax: sl.ax, ay: sl.ay, bx: sl.bx, by: sl.by,
            kind: 'sling', id: sl.id, slidx: si,
            e: (sl.e == null ? E_SLING : sl.e),
            r: (sl.r == null ? WALL_R : sl.r),
            kick: (sl.kick == null ? SLING_KICK : sl.kick)
          });
        }
      }
    }
    var flippers = [];
    for (var i = 0; i < FLIP_DEFS.length; i++) {
      var d = FLIP_DEFS[i];
      flippers.push({
        side: d.side, px: d.px, py: d.py,
        len: FLIP_LEN, r: FLIP_R,
        rest: d.rest, active: d.active,
        angle: d.rest, angVel: 0, up: false, rising: false,
        power: 1,
        seq: 0,                  // v1.5: 이 플리퍼가 실제로 올라간 횟수 (좌우 매칭 계측용)
        hitCount: 0
      });
    }
    return {
      table: table,
      flippers: flippers,
      flipperSeq: { L: 0, R: 0 },   // v1.5: 좌/우 플리퍼 입력 시퀀스(세로 증가) — 터치 side ↔ 충돌 flipper side 매칭 확인
      balls: [],
      events: [],
      time: 0,
      nextBallId: 0,
      flipperPower: 1,          // 전역 런타임 플리퍼 파워 배율
      flipperLenTarget: FLIP_LEN, // v1.2 와이드 플리퍼: 목표 길이 (FLIP_LEN~FLIP_LEN_MAX, f.len 이 서서히 따라간다)
      ballTimeScale: 1,         // v1.2 슬로우 필드: 공 물리 시간 배율 (1=정상, 0.85=15% 감속)
      ballTimeScaleTarget: 1,
      ballTimeScaleRamp: 1.0,   // 배율 변화 속도 (/s — 0.15 변화 ≈ 0.15s)
      contacts: {},             // 활성 접촉: key → { kind, idx, objId, ballId, serial }
      rearm: {},                // 재무장 시각: key → world.time
      sensorState: {},          // 센서 내부 상태: ballId|sensorId → true
      substepSerial: 0,
      stats: {
        wallHits: 0, archHits: 0, ballHits: 0, bumperHits: 0, flipperHits: 0,
        targetHits: 0, slingHits: 0, suppressedHits: 0, sensorEnters: 0,
        steps: 0, substeps: 0, lastSubsteps: 0,
        speedClamps: 0, nudges: 0, drains: 0, outOfBounds: 0,
        safetyHits: 0, kickbackSaves: 0,
        lastFlipperHit: null
      }
    };
  }

  /* ---- 공 생성/제거 ------------------------------------------------------ */
  function spawnBall(world, x, y, vx, vy) {
    var b = {
      id: ++world.nextBallId,
      x: x, y: y,
      vx: (vx || 0), vy: (vy || 0),
      r: BALL_R,
      alive: true,
      still: 0
    };
    world.balls.push(b);
    return b;
  }

  function clearBalls(world) {
    world.balls.length = 0;
    world.events.length = 0;
    world.contacts = {};
    world.rearm = {};
    world.sensorState = {};
  }

  function resetStats(world) {
    var s = world.stats;
    s.wallHits = 0; s.archHits = 0; s.ballHits = 0; s.bumperHits = 0; s.flipperHits = 0;
    s.targetHits = 0; s.slingHits = 0; s.suppressedHits = 0; s.sensorEnters = 0;
    s.speedClamps = 0; s.nudges = 0; s.drains = 0; s.outOfBounds = 0;
    s.safetyHits = 0; s.kickbackSaves = 0;
    s.lastFlipperHit = null;
    for (var i = 0; i < world.flippers.length; i++) world.flippers[i].hitCount = 0;
  }

  function setFlipper(world, side, up) {
    for (var i = 0; i < world.flippers.length; i++) {
      if (world.flippers[i].side === side) {
        var f = world.flippers[i], on = !!up;
        if (on && !f.up) {
          if (!world.flipperSeq) world.flipperSeq = { L: 0, R: 0 };
          world.flipperSeq[side] = (world.flipperSeq[side] || 0) + 1;
          f.seq = world.flipperSeq[side];
        }
        f.up = on;
      }
    }
  }

  /* ---- v1.1 발사 레인 원웨이 게이트 ------------------------------------- */
  /* 새 기본 공이 발사 위치에 스폰될 때만 호출 — 게이트를 다시 연다. */
  function openLaneGate(world) {
    var g = world.table.gate;
    if (!g) return;
    if (!g.open) {
      g.open = true;
      world.events.push({ type: 'gate', open: true, phase: 'open' });
    }
  }

  function isLaneGateOpen(world) {
    return !!(world.table.gate && world.table.gate.open);
  }

  /* 레인을 빠져나온 공이 있으면 게이트 폐쇄 (매 서브스텝 후처리에서 호출) */
  function updateLaneGate(world) {
    var g = world.table.gate;
    if (!g) return;
    var bs = world.balls;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (g.open) {
        if (b.x > DIVIDER_X && b.y > LANE_ARM_Y) {
          b.laneArmed = true;                       // 레인 안에서 발사 대기/상승 중
        } else if (b.laneArmed && ((b.x > DIVIDER_X && b.y < GATE_CLEAR_Y) ||
                                   (b.x < DIVIDER_X - BALL_R && b.y < GATE_Y0 + 12))) {
          g.open = false;                           // 메인 필드로 진입 → 역진입 차단
          b.laneArmed = false;
          world.events.push({ type: 'gate', open: false, phase: 'close', ballId: b.id });
        }
      } else if (b.laneArmed) {
        b.laneArmed = false;
      }
    }
  }

  /* ---- v1.2 와이드 플리퍼: 동적 길이 -------------------------------------- */
  /* 목표 길이를 정하면 updateFlippers 가 f.len 을 FLIP_LEN_RATE 로 서서히 맞춘다.
   * 충돌(collideFlippers · measureMaxOverlap)과 렌더(render.js)가 모두 f.len 을 읽는다. */
  function setFlipperLength(world, len) {
    var v = Number(len);
    if (!isFinite(v)) v = FLIP_LEN;
    if (v < FLIP_LEN) v = FLIP_LEN;
    if (v > FLIP_LEN_MAX) v = FLIP_LEN_MAX;
    world.flipperLenTarget = v;
  }

  /* rest 자세에서 좌우 플리퍼 캡슐 표면 사이 중앙 드레인 갭(px) */
  function drainGapForLen(len) {
    var l = FLIP_DEFS[0], r = FLIP_DEFS[1];
    var lx = l.px + Math.cos(l.rest) * len;
    var rx = r.px + Math.cos(r.rest) * len;
    return (rx - lx) - 2 * FLIP_R;
  }

  function measureDrainGap(world) {
    var fs = world.flippers;
    var lx = fs[0].px + Math.cos(fs[0].rest) * fs[0].len;
    var rx = fs[1].px + Math.cos(fs[1].rest) * fs[1].len;
    return (rx - lx) - 2 * FLIP_R;
  }

  /* ---- v1.2 슬로우 필드: 공 물리 시간 배율 -------------------------------- */
  function setBallTimeScale(world, target) {
    var v = Number(target);
    if (!isFinite(v)) v = 1;
    if (v < 0.5) v = 0.5;
    if (v > 1) v = 1;
    world.ballTimeScaleTarget = v;
  }

  /* ---- v1.2 세이프티 범퍼 (하단 위험 구역 안전 범퍼) ---------------------- */
  function addSafetyBumper(world, x, y, r) {
    if (world.table.safety) return world.table.safety;   // 중복·중첩 방지: 1개만
    var s = {
      x: (x == null ? 179 : x), y: (y == null ? 768 : y), r: (r == null ? 12 : r),
      e: 0.9, kick: 380
    };
    world.table.safety = s;
    return s;
  }

  /* v1.3: 세이프티 범퍼 제거 (30초 만료) — 중복·중첩 방지 상태를 해제한다 */
  function removeSafetyBumper(world) {
    if (!world || !world.table || !world.table.safety) return false;
    world.table.safety = null;
    return true;
  }

  /* 런타임 플리퍼 파워 배율. side 를 주면 그 플리퍼만, null 이면 전역. */
  function setFlipperPower(world, side, mult) {
    var m = (mult == null || !isFinite(mult) || mult <= 0) ? 1 : mult;
    if (side == null) { world.flipperPower = m; return; }
    for (var i = 0; i < world.flippers.length; i++) {
      if (world.flippers[i].side === side) world.flippers[i].power = m;
    }
  }

  /* ---- 접촉(contact) 추적 ------------------------------------------------ */
  function contactKey(ball, kind, objId) { return ball.id + '|' + kind + '|' + objId; }

  /* 새 접촉이면 true(이벤트 발행). 지속 접촉이거나 재무장(cooldown) 전이면 false. */
  function beginContact(world, ball, kind, idx, objId) {
    var key = contactKey(ball, kind, objId);
    var active = world.contacts[key];
    if (!active) {
      world.contacts[key] = { kind: kind, idx: idx, objId: objId, ballId: ball.id, serial: world.substepSerial };
      if (world.time >= (world.rearm[key] || 0)) return true;
      world.stats.suppressedHits++;
      return false;
    }
    active.serial = world.substepSerial;
    return false;
  }

  function ballById(world, id) {
    var bs = world.balls;
    for (var i = 0; i < bs.length; i++) if (bs[i].id === id) return bs[i];
    return null;
  }

  function stillOverlapping(world, ball, c) {
    var i;
    if (c.kind === 'bumper') {
      var b = world.table.bumpers[c.idx];
      if (!b) return false;
      var dx = ball.x - b.x, dy = ball.y - b.y, rr = ball.r + b.r + 1.5;
      return dx * dx + dy * dy < rr * rr;
    }
    if (c.kind === 'target') {
      var t = world.table.targets[c.idx];
      if (!t) return false;
      var tx = ball.x - t.x, ty = ball.y - t.y, tr = ball.r + t.r + 1.5;
      return tx * tx + ty * ty < tr * tr;
    }
    if (c.kind === 'sling') {
      var segs = world.table.segments;
      for (i = 0; i < segs.length; i++) {
        var s = segs[i];
        if (s.kind !== 'sling' || s.slidx !== c.idx) continue;
        var cp = closestOnSegment(ball.x, ball.y, s.ax, s.ay, s.bx, s.by);
        var sx = ball.x - cp.x, sy = ball.y - cp.y, sr = ball.r + s.r + 1.5;
        return sx * sx + sy * sy < sr * sr;
      }
    }
    if (c.kind === 'safety') {
      var sb = world.table.safety;
      if (!sb) return false;
      var bx2 = ball.x - sb.x, by2 = ball.y - sb.y, br2 = ball.r + sb.r + 1.5;
      return bx2 * bx2 + by2 * by2 < br2 * br2;
    }
    return false;
  }

  /* 매 서브스텝 끝: 떨어진 접촉은 contactExit 를 내고 재무장 시각을 기록 */
  function updateContacts(world) {
    var contacts = world.contacts;
    for (var key in contacts) {
      if (!Object.prototype.hasOwnProperty.call(contacts, key)) continue;
      var c = contacts[key];
      var ball = ballById(world, c.ballId);
      var still = false;
      if (ball) {
        if (c.serial === world.substepSerial) still = true;
        else still = stillOverlapping(world, ball, c);
      }
      if (!still) {
        delete contacts[key];
        world.rearm[key] = world.time + CONTACT_COOLDOWN;
        world.events.push({
          type: 'contactExit', contactKind: c.kind, idx: c.idx, objId: c.objId, ballId: c.ballId
        });
      }
    }
  }

  /* ---- 센서(비물리 사각 영역) ------------------------------------------- */
  function updateSensors(world, ball) {
    var sns = world.table.sensors;
    if (!sns || !sns.length) return;
    for (var i = 0; i < sns.length; i++) {
      var sn = sns[i];
      var key = ball.id + '|' + sn.id;
      var inside = ball.x >= sn.x && ball.x <= sn.x + sn.w && ball.y >= sn.y && ball.y <= sn.y + sn.h;
      var was = !!world.sensorState[key];
      if (inside && !was) {
        world.sensorState[key] = true;
        world.stats.sensorEnters++;
        world.events.push({ type: 'sensor', sensorId: sn.id, kind: sn.kind, side: sn.side || null, phase: 'enter', ballId: ball.id, x: ball.x, y: ball.y, vy: ball.vy });
      } else if (!inside && was) {
        world.sensorState[key] = false;
        world.events.push({ type: 'sensor', sensorId: sn.id, kind: sn.kind, side: sn.side || null, phase: 'exit', ballId: ball.id, x: ball.x, y: ball.y, vy: ball.vy });
      }
    }
  }

  function clearBallSensors(world, ballId) {
    var pre = ballId + '|';
    for (var key in world.sensorState) {
      if (key.indexOf(pre) === 0) delete world.sensorState[key];
    }
  }

  /* ---- 기하 헬퍼 --------------------------------------------------------- */
  function closestOnSegment(px, py, ax, ay, bx, by) {
    var abx = bx - ax, aby = by - ay;
    var l2 = abx * abx + aby * aby;
    var t = l2 > 1e-12 ? ((px - ax) * abx + (py - ay) * aby) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return { x: ax + abx * t, y: ay + aby * t, t: t };
  }

  /* 서브스텝 수 계산 (고속 공일수록 세분화 = CCD) */
  function computeSubsteps(maxSpeed, dt) {
    var n = BASE_SUBSTEPS;
    var limit = BALL_R * CCD_DISP_FACTOR;
    while (n < MAX_SUBSTEPS && maxSpeed * dt / n > limit) n *= 2;
    return n;
  }

  /* ---- 충돌: 공 vs 선분(벽·아치·가이드·분리벽) --------------------------- */
  function collideSegments(world, ball) {
    var segs = world.table.segments;
    var gate = world.table.gate;
    var total = segs.length + (gate && !gate.open ? 1 : 0);
    for (var i = 0; i < total; i++) {
      var s = i < segs.length ? segs[i] : gate;
      var cp = closestOnSegment(ball.x, ball.y, s.ax, s.ay, s.bx, s.by);
      var dx = ball.x - cp.x, dy = ball.y - cp.y;
      var rr = ball.r + s.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;

      var d = Math.sqrt(d2);
      var nx, ny;
      if (d > 1e-6) {
        nx = dx / d; ny = dy / d;
      } else {
        var abx = s.bx - s.ax, aby = s.by - s.ay;
        var l = Math.sqrt(abx * abx + aby * aby) || 1;
        nx = -aby / l; ny = abx / l;
      }
      var pen = rr - d;
      ball.x += nx * pen;
      ball.y += ny * pen;

      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        var j = -(1 + s.e) * vn;
        ball.vx += j * nx;
        ball.vy += j * ny;
        if (s.kind === 'sling') {
          // 슬링샷: 강한 반발 + 최소 킥 (범퍼와 같은 방식의 법선 킥)
          var svn2 = ball.vx * nx + ball.vy * ny;
          if (svn2 < s.kick) {
            var sadd = s.kick - svn2;
            ball.vx += sadd * nx;
            ball.vy += sadd * ny;
          }
          world.stats.slingHits++;
          if (beginContact(world, ball, 'sling', s.slidx, s.id)) {
            world.events.push({
              type: 'sling', idx: s.slidx, id: s.id,
              x: cp.x, y: cp.y, nx: nx, ny: ny,
              power: -vn, ballId: ball.id
            });
          }
        } else if (-vn > IMPACT_MIN) {
          world.stats.wallHits++;
          if (s.kind === 'arch') world.stats.archHits++;
          if (-vn > 60) {
            world.events.push({
              type: 'wall', kind: s.kind,
              x: cp.x, y: cp.y, nx: nx, ny: ny,
              power: -vn, ballId: ball.id
            });
          }
        }
      }
    }
  }

  /* ---- v1.4 충돌: 공 vs 분기 포스트 (정지 원형 충돌체 · 점수/이벤트 없음) ---------- */
  function collidePosts(world, ball) {
    var ps = world.table.posts;
    if (!ps || !ps.length) return;
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var dx = ball.x - p.x, dy = ball.y - p.y;
      var rr = ball.r + p.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      var d = Math.sqrt(d2);
      if (d < 1e-6) { d = 1e-6; dx = 0; dy = -1; }
      var nx = dx / d, ny = dy / d;
      var pen = rr - d;
      ball.x += nx * pen;
      ball.y += ny * pen;
      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= (1 + p.e) * vn * nx;
        ball.vy -= (1 + p.e) * vn * ny;
        world.stats.wallHits++;
      }
    }
  }

  /* ---- 충돌: 공 vs 원형 범퍼 -------------------------------------------- */
  function collideBumpers(world, ball) {
    var bs = world.table.bumpers;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      var dx = ball.x - b.x, dy = ball.y - b.y;
      var rr = ball.r + b.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;

      var d = Math.sqrt(d2);
      if (d < 1e-6) { d = 1e-6; dx = 0; dy = -1; }
      var nx = dx / d, ny = dy / d;
      var pen = rr - d;
      ball.x += nx * pen;
      ball.y += ny * pen;

      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        var inVx = ball.vx, inVy = ball.vy;
        // 법선 방향 반사 + 반발
        ball.vx -= (1 + b.e) * vn * nx;
        ball.vy -= (1 + b.e) * vn * ny;
        // 범퍼 고유 강한 킥 (법선 방향 최소 속도 보장)
        var vn2 = ball.vx * nx + ball.vy * ny;
        if (vn2 < b.kick) {
          var add = b.kick - vn2;
          ball.vx += add * nx;
          ball.vy += add * ny;
        }
        world.stats.bumperHits++;
        if (beginContact(world, ball, 'bumper', i, b.id)) {
          world.events.push({
            type: 'bumper', idx: i, id: b.id,
            x: b.x + nx * b.r, y: b.y + ny * b.r,
            nx: nx, ny: ny, power: -vn, ballId: ball.id,
            inVx: inVx, inVy: inVy, outVx: ball.vx, outVy: ball.vy
          });
        }
      }
    }
  }

  /* ---- 충돌: 공 vs 원형 타깃 (일반 타깃 / 보스 약점) -------------------- */
  function collideTargets(world, ball) {
    var ts = world.table.targets;
    if (!ts || !ts.length) return;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (t.disabled) continue;
      var dx = ball.x - t.x, dy = ball.y - t.y;
      var rr = ball.r + t.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;

      var d = Math.sqrt(d2);
      if (d < 1e-6) { d = 1e-6; dx = 0; dy = -1; }
      var nx = dx / d, ny = dy / d;
      var pen = rr - d;
      ball.x += nx * pen;
      ball.y += ny * pen;

      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= (1 + t.e) * vn * nx;
        ball.vy -= (1 + t.e) * vn * ny;
        var vn2 = ball.vx * nx + ball.vy * ny;
        if (vn2 < t.kick) {
          var add = t.kick - vn2;
          ball.vx += add * nx;
          ball.vy += add * ny;
        }
        world.stats.targetHits++;
        if (beginContact(world, ball, 'target', i, t.id)) {
          world.events.push({
            type: 'target', idx: i, id: t.id, kind: t.kind || 'target',
            x: t.x + nx * t.r, y: t.y + ny * t.r,
            nx: nx, ny: ny, power: -vn, ballId: ball.id
          });
        }
      }
    }
  }

  /* ---- 충돌: 공 vs 회전 캡슐 플리퍼 ------------------------------------- */
  function collideFlippers(world, ball) {
    var fs = world.flippers;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var tx = f.px + Math.cos(f.angle) * f.len;
      var ty = f.py + Math.sin(f.angle) * f.len;
      var cp = closestOnSegment(ball.x, ball.y, f.px, f.py, tx, ty);
      var dx = ball.x - cp.x, dy = ball.y - cp.y;
      var rr = ball.r + f.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;

      var d = Math.sqrt(d2);
      var nx, ny;
      if (d > 1e-6) {
        nx = dx / d; ny = dy / d;
      } else {
        // 중심이 캡슐 축 위에 정확히 겹친 경우: 플리퍼 윗면 방향으로 밀어냄
        nx = Math.sin(f.angle); ny = -Math.cos(f.angle);
        var side = (ball.x - f.px) * nx + (ball.y - f.py) * ny;
        if (side < 0) { nx = -nx; ny = -ny; }
      }
      var pen = rr - d;
      ball.x += nx * pen;
      ball.y += ny * pen;

      // 접촉점의 강체 회전 속도: v = ω × r  (화면 좌표: y 아래로 증가)
      // v1.2 슬로우 필드: 공 물리 시간(ballTimeScale) 기준으로 환산해 실제 상대속도 유지
      var tScaleF = (world.ballTimeScale == null) ? 1 : world.ballTimeScale;
      var rx = cp.x - f.px, ry = cp.y - f.py;
      var vsx = -f.angVel * ry / tScaleF;
      var vsy = f.angVel * rx / tScaleF;
      // 상대 속도 = 공 속도 - 접촉점 표면 속도
      var rvx = ball.vx - vsx, rvy = ball.vy - vsy;
      var vn = rvx * nx + rvy * ny;

      if (vn < 0) {
        var inSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        var inVx = ball.vx, inVy = ball.vy;
        var j = -(1 + E_FLIPPER) * vn;
        ball.vx += j * nx;
        ball.vy += j * ny;

        if (-vn > IMPACT_MIN) {
          var rDist = Math.sqrt(rx * rx + ry * ry);
          var surf = Math.abs(f.angVel) * rDist;   // 접촉점 접선 속도 |ω|·r
          var outSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
          var outAngle = Math.atan2(ball.vy, ball.vx) * 180 / Math.PI;

          world.stats.flipperHits++;
          f.hitCount++;
          var ev = {
            type: 'flipper', side: f.side,
            r: rDist, surf: surf,
            inSpeed: inSpeed, outSpeed: outSpeed, outAngle: outAngle,
            inVx: inVx, inVy: inVy, vx: ball.vx, vy: ball.vy,
            x: cp.x, y: cp.y, nx: nx, ny: ny,
            power: -vn, ballId: ball.id,
            // v1.1: 플레이어가 실제로 작동시킨 타격 판정용 (물리 반발은 기존 그대로)
            up: !!f.up, rising: !!f.rising, active: !!f.up,
            flipperSeq: f.seq || 0
          };
          world.stats.lastFlipperHit = ev;
          world.events.push(ev);
        }
      }
    }
  }

  /* ---- v1.2 충돌: 공 vs 세이프티 범퍼 (위쪽 반사) ----------------------- */
  function collideSafety(world, ball) {
    var s = world.table.safety;
    if (!s) return;
    var dx = ball.x - s.x, dy = ball.y - s.y;
    var rr = ball.r + s.r;
    var d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    var d = Math.sqrt(d2);
    if (d < 1e-6) { d = 1e-6; dx = 0; dy = -1; }
    var nx = dx / d, ny = dy / d;
    var pen = rr - d;
    ball.x += nx * pen;
    ball.y += ny * pen;
    var vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + s.e) * vn * nx;
      ball.vy -= (1 + s.e) * vn * ny;
      var vn2 = ball.vx * nx + ball.vy * ny;
      if (vn2 < s.kick) {
        var add = s.kick - vn2;
        ball.vx += add * nx;
        ball.vy += add * ny;
      }
      // 위쪽 반사 보장: 아래로 향하는 성분이 남지 않게
      if (ball.vy > -320) ball.vy = -320;
      // 정중앙 수직 반사로 제자리 튕김 고착을 막기 위해 좌우로 살짝 편향
      if (Math.abs(ball.vx) < 60) ball.vx += (ball.id % 2 === 0 ? 1 : -1) * 95;
      world.stats.safetyHits++;
      if (beginContact(world, ball, 'safety', 0, 'SAFE')) {
        world.events.push({
          type: 'safety', x: s.x + nx * s.r, y: s.y + ny * s.r,
          nx: nx, ny: ny, power: -vn, ballId: ball.id
        });
      }
    }
  }

  /* ---- 충돌: 공 vs 공 (등질량) ------------------------------------------ */
  function collideBalls(world) {
    var bs = world.balls;
    for (var i = 0; i < bs.length; i++) {
      for (var j = i + 1; j < bs.length; j++) {
        var a = bs[i], b = bs[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var rr = a.r + b.r;
        var d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;

        var d = Math.sqrt(d2);
        var nx, ny;
        if (d > 1e-6) { nx = dx / d; ny = dy / d; }
        else { nx = 1; ny = 0; d = 0; }
        var pen = (rr - d) * 0.5;
        a.x -= nx * pen; a.y -= ny * pen;
        b.x += nx * pen; b.y += ny * pen;

        var vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          var jimp = -(1 + E_BALL) * vn * 0.5;
          a.vx -= jimp * nx; a.vy -= jimp * ny;
          b.vx += jimp * nx; b.vy += jimp * ny;
          if (-vn > IMPACT_MIN) {
            world.stats.ballHits++;
            world.events.push({
              type: 'ball', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
              nx: nx, ny: ny, power: -vn, ballId: a.id, ballIdB: b.id
            });
          }
        }
      }
    }
  }

  /* ---- v1.5 왼쪽 아웃레인 1회성 물리 구제 장치 --------------------------- */
  /* 공이 왼쪽 아웃레인 하단(채널 안, y>=triggerY)에 닿으면 충전 상태일 때 1회만 위로 강하게 발사한다. */
  function checkKickback(world, b) {
    var kb = world.table.kickback;
    if (!kb || !kb.charged) return;
    if (b.x > kb.xMax || b.y < kb.triggerY) return;
    if (b.vy < -120) return;                       // 이미 위로 빠르게 올라가는 중이면 제외
    kb.charged = false;
    kb.saves++;
    b.x = KICKBACK_START_X; b.y = KICKBACK_START_Y;
    b.vx = KICKBACK_VX;
    b.vy = -KICKBACK_SPEED;
    b.still = 0;
    world.stats.kickbackSaves++;
    world.events.push({ type: 'kickback', x: kb.cx, y: kb.cy, fromX: kb.cx, fromY: kb.cy, toX: b.x, toY: b.y, ballId: b.id, power: KICKBACK_SPEED });
  }

  /* ---- 서브스텝 ---------------------------------------------------------- */
  function updateFlippers(world, h) {
    var fs = world.flippers;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var target = f.up ? f.active : f.rest;
      var diff = target - f.angle;
      var pw = (f.power == null ? 1 : f.power) * (world.flipperPower == null ? 1 : world.flipperPower);
      var maxStep = (f.up ? FLIP_UP_ANG_SPEED : FLIP_DOWN_ANG_SPEED) * pw * h;
      var prev = f.angle;
      if (Math.abs(diff) <= maxStep) f.angle = target;
      else f.angle += (diff > 0 ? 1 : -1) * maxStep;
      f.angVel = (f.angle - prev) / h;
      // 상승 중(작동 방향으로 실제 회전 중) 여부 — 정지 상태 플리퍼와 구분
      f.rising = !!f.up && (f.angle !== f.active) &&
                 ((f.active - f.rest) * f.angVel > 0);
      // v1.2 동적 길이: 목표 길이로 서서히 확장/복원 (f.len 을 충돌·렌더가 함께 읽는다)
      var lenT = (world.flipperLenTarget == null) ? FLIP_LEN : world.flipperLenTarget;
      if (f.len !== lenT) {
        var dl = FLIP_LEN_RATE * h;
        if (Math.abs(lenT - f.len) <= dl) f.len = lenT;
        else f.len += (lenT > f.len ? dl : -dl);
      }
    }
  }

  function substep(world, h) {
    world.substepSerial++;
    updateFlippers(world, h);

    // v1.2 슬로우 필드: 공 물리 시간만 배율만큼 느리게 (속도 벡터는 그대로 → 종료 시 급변 없음)
    var tScale = (world.ballTimeScale == null) ? 1 : world.ballTimeScale;
    var bh = h * tScale;

    var bs = world.balls;
    var i, b;

    // 1) 적분 (세미임플리시트 오일러)
    for (i = 0; i < bs.length; i++) {
      b = bs[i];
      b.vy += GRAVITY * bh;
      b.x += b.vx * bh;
      b.y += b.vy * bh;
    }

    // 2) 공 충돌
    for (i = 0; i < bs.length; i++) {
      b = bs[i];
      collideSegments(world, b);
      collidePosts(world, b);
      collideBumpers(world, b);
      collideTargets(world, b);
      collideFlippers(world, b);
      collideSafety(world, b);
    }
    if (bs.length > 1) collideBalls(world);

    // 3) 후처리: 경계 안전, 속도 상한, 저속 정체 탈출, 드레인
    for (i = 0; i < bs.length; i++) {
      b = bs[i];

      // 월드 밖 이탈 안전장치 (정상적으론 벽이 막아 0건이어야 함)
      if (b.x < b.r || b.x > WORLD_W - b.r || b.y < b.r) {
        world.stats.outOfBounds++;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.5; }
        if (b.x > WORLD_W - b.r) { b.x = WORLD_W - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.5; }
      }

      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > MAX_SPEED) {
        var k = MAX_SPEED / sp;
        b.vx *= k; b.vy *= k;
        sp = MAX_SPEED;
        world.stats.speedClamps++;
      }

      // 저속 정체(끼임) 탈출: 레인 안 정지 상태는 제외
      var inLane = b.x > 350 && b.y > 700;
      if (!inLane && sp < STALL_SPEED) {
        b.still += h;
        if (b.still >= STALL_TIME) {
          var dir = (b.id % 2 === 0) ? 1 : -1;
          b.vx += 90 * dir;
          b.vy -= 160;
          b.still = 0;
          world.stats.nudges++;
          world.events.push({ type: 'nudge', x: b.x, y: b.y, ballId: b.id });
        }
      } else if (sp >= STALL_SPEED) {
        b.still = 0;
      }

      // 센서(비물리) 진입/이탈
      updateSensors(world, b);

      // v1.5 왼쪽 아웃레인 1회성 구제 장치 (드레인 판정 전에 발동)
      checkKickback(world, b);

      // 드레인
      if (b.y > DRAIN_Y) {
        b.alive = false;
        world.stats.drains++;
        world.events.push({ type: 'drain', x: b.x, y: b.y, ballId: b.id });
      } else if (b.y > DRAIN_OUT) {
        b.alive = false;
      }
    }

    // 3b) 발사 레인 원웨이 게이트: 레인을 빠져나간 공이 있으면 폐쇄
    updateLaneGate(world);

    // 4) 접촉 종료 판정 (이번 서브스텝에 닿지 않은 활성 접촉)
    updateContacts(world);

    // 5) 죽은 공 제거
    for (i = bs.length - 1; i >= 0; i--) {
      if (!bs[i].alive) {
        clearBallSensors(world, bs[i].id);
        bs.splice(i, 1);
      }
    }
  }

  /* ---- 고정 시간 간격 1스텝 --------------------------------------------- */
  function step(world, dt) {
    if (!dt) dt = DT;
    // v1.2 슬로우 필드 배율을 목표값으로 부드럽게 이동 (한 스텝에 1.0/ramp 초)
    var tsT = (world.ballTimeScaleTarget == null) ? 1 : world.ballTimeScaleTarget;
    var tsC = (world.ballTimeScale == null) ? 1 : world.ballTimeScale;
    if (tsC !== tsT) {
      var amt = (world.ballTimeScaleRamp || 1) * dt;
      if (Math.abs(tsT - tsC) <= amt) tsC = tsT;
      else tsC += (tsT > tsC ? 1 : -1) * amt;
      world.ballTimeScale = tsC;
    }
    var maxSp = 0, bs = world.balls, i;
    for (i = 0; i < bs.length; i++) {
      var sp = Math.sqrt(bs[i].vx * bs[i].vx + bs[i].vy * bs[i].vy);
      if (sp > maxSp) maxSp = sp;
    }
    var nSub = computeSubsteps(maxSp, dt);
    var h = dt / nSub;
    for (var s = 0; s < nSub; s++) substep(world, h);

    world.time += dt;
    world.stats.steps++;
    world.stats.substeps += nSub;
    world.stats.lastSubsteps = nSub;
  }

  /* ---- 레인/플런저 ------------------------------------------------------- */
  function getLaneBall(world) {
    var bs = world.balls;
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].x > 350 && bs[i].y > 715) return bs[i];
    }
    return null;
  }

  function firePlunger(world, speed) {
    var b = getLaneBall(world);
    if (!b) return null;
    var v = Math.max(300, Math.min(MAX_SPEED, speed || 1150));
    b.vx = (Math.random() * 2 - 1) * 6;   // 매 발사마다 미세한 좌우 편차
    b.vy = -v;
    b.still = 0;
    world.events.push({ type: 'launch', x: b.x, y: b.y, power: v, ballId: b.id });
    return b;
  }

  /* ---- 테스트용: 현재 충돌체와의 최대 겹침(관통 깊이) 측정 -------------- */
  function measureMaxOverlap(world) {
    var maxPen = 0, bs = world.balls, i, j;
    for (i = 0; i < bs.length; i++) {
      var b = bs[i];
      var segs = world.table.segments;
      for (j = 0; j < segs.length; j++) {
        var s = segs[j];
        var cp = closestOnSegment(b.x, b.y, s.ax, s.ay, s.bx, s.by);
        var d = Math.sqrt((b.x - cp.x) * (b.x - cp.x) + (b.y - cp.y) * (b.y - cp.y));
        var pen = b.r + s.r - d;
        if (pen > maxPen) maxPen = pen;
      }
      var gseg = world.table.gate;
      if (gseg && !gseg.open) {
        var gcp = closestOnSegment(b.x, b.y, gseg.ax, gseg.ay, gseg.bx, gseg.by);
        var gd = Math.sqrt((b.x - gcp.x) * (b.x - gcp.x) + (b.y - gcp.y) * (b.y - gcp.y));
        var gpen = b.r + gseg.r - gd;
        if (gpen > maxPen) maxPen = gpen;
      }
      var bm = world.table.bumpers;
      for (j = 0; j < bm.length; j++) {
        var bb = bm[j];
        var d2 = Math.sqrt((b.x - bb.x) * (b.x - bb.x) + (b.y - bb.y) * (b.y - bb.y));
        var pen2 = b.r + bb.r - d2;
        if (pen2 > maxPen) maxPen = pen2;
      }
      var pst = world.table.posts || [];
      for (j = 0; j < pst.length; j++) {
        var dpx = Math.sqrt((b.x - pst[j].x) * (b.x - pst[j].x) + (b.y - pst[j].y) * (b.y - pst[j].y));
        var penP = b.r + pst[j].r - dpx;
        if (penP > maxPen) maxPen = penP;
      }
      var fs = world.flippers;
      for (j = 0; j < fs.length; j++) {
        var f = fs[j];
        var tx = f.px + Math.cos(f.angle) * f.len;
        var ty = f.py + Math.sin(f.angle) * f.len;
        var cp2 = closestOnSegment(b.x, b.y, f.px, f.py, tx, ty);
        var d3 = Math.sqrt((b.x - cp2.x) * (b.x - cp2.x) + (b.y - cp2.y) * (b.y - cp2.y));
        var pen3 = b.r + f.r - d3;
        if (pen3 > maxPen) maxPen = pen3;
      }
      var tg = world.table.targets || [];
      for (j = 0; j < tg.length; j++) {
        if (tg[j].disabled) continue;
        var d4 = Math.sqrt((b.x - tg[j].x) * (b.x - tg[j].x) + (b.y - tg[j].y) * (b.y - tg[j].y));
        var pen4t = b.r + tg[j].r - d4;
        if (pen4t > maxPen) maxPen = pen4t;
      }
      var sf = world.table.safety;
      if (sf) {
        var d5 = Math.sqrt((b.x - sf.x) * (b.x - sf.x) + (b.y - sf.y) * (b.y - sf.y));
        var pen5 = b.r + sf.r - d5;
        if (pen5 > maxPen) maxPen = pen5;
      }
    }
    for (i = 0; i < bs.length; i++) {
      for (j = i + 1; j < bs.length; j++) {
        var dd = Math.sqrt((bs[i].x - bs[j].x) * (bs[i].x - bs[j].x) + (bs[i].y - bs[j].y) * (bs[i].y - bs[j].y));
        var pen4 = bs[i].r + bs[j].r - dd;
        if (pen4 > maxPen) maxPen = pen4;
      }
    }
    return maxPen;
  }

  /* ---- 공개 API ---------------------------------------------------------- */
  root.PinballPhysics = {
    DT: DT,
    BASE_SUBSTEPS: BASE_SUBSTEPS,
    MAX_SUBSTEPS: MAX_SUBSTEPS,
    CCD_DISP_FACTOR: CCD_DISP_FACTOR,
    BALL_R: BALL_R,
    WALL_R: WALL_R,
    FLIP_R: FLIP_R,
    FLIP_LEN: FLIP_LEN,
    FLIP_LEN_MAX: FLIP_LEN_MAX,
    FLIP_LEN_RATE: FLIP_LEN_RATE,
    FLIP_UP_ANG_SPEED: FLIP_UP_ANG_SPEED,
    FLIP_DOWN_ANG_SPEED: FLIP_DOWN_ANG_SPEED,
    GRAVITY: GRAVITY,
    MAX_SPEED: MAX_SPEED,
    STALL_SPEED: STALL_SPEED,
    STALL_TIME: STALL_TIME,
    DRAIN_Y: DRAIN_Y,
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    E_WALL: E_WALL,
    E_FLIPPER: E_FLIPPER,
    E_BUMPER: E_BUMPER,
    E_BALL: E_BALL,
    IMPACT_MIN: IMPACT_MIN,
    BUMPER_KICK: BUMPER_KICK,
    E_TARGET: E_TARGET,
    TARGET_KICK: TARGET_KICK,
    E_SLING: E_SLING,
    SLING_KICK: SLING_KICK,
    CONTACT_COOLDOWN: CONTACT_COOLDOWN,
    createWorld: createWorld,
    step: step,
    spawnBall: spawnBall,
    clearBalls: clearBalls,
    resetStats: resetStats,
    setFlipper: setFlipper,
    setFlipperPower: setFlipperPower,
    setFlipperLength: setFlipperLength,
    drainGapForLen: drainGapForLen,
    measureDrainGap: measureDrainGap,
    setBallTimeScale: setBallTimeScale,
    addSafetyBumper: addSafetyBumper,
    removeSafetyBumper: removeSafetyBumper,
    OUTLANE_RAIL_X: OUTLANE_RAIL_X,
    SLING_GEO: SLING_GEO, SLING_ANCHOR_X: SLING_ANCHOR_X, SLING_ANCHOR_Y: SLING_ANCHOR_Y,
    SLING_HX0: SLING_HX0, SLING_HX1: SLING_HX1, SLING_HY: SLING_HY,
    SWOOSH_L_CTRL: SWOOSH_L_CTRL, SWOOSH_R_CTRL: SWOOSH_R_CTRL,
    INFLOOR_L_CTRL: INFLOOR_L_CTRL, INFLOOR_R_CTRL: INFLOOR_R_CTRL,
    BRANCH_POST_Y: BRANCH_POST_Y,
    BRANCH_POST_R: BRANCH_POST_R,
    BRANCH_ARM_TX: BRANCH_ARM_TX,
    BRANCH_ARM_TY: BRANCH_ARM_TY,
    BRANCH_ARM_R: BRANCH_ARM_R,
    KICKBACK_CX: KICKBACK_CX,
    KICKBACK_TRIGGER_Y: KICKBACK_TRIGGER_Y,
    KICKBACK_X_MAX: KICKBACK_X_MAX,
    KICKBACK_START_X: KICKBACK_START_X,
    KICKBACK_START_Y: KICKBACK_START_Y,
    KICKBACK_VX: KICKBACK_VX,
    KICKBACK_SPEED: KICKBACK_SPEED,
    openLaneGate: openLaneGate,
    isLaneGateOpen: isLaneGateOpen,
    firePlunger: firePlunger,
    getLaneBall: getLaneBall,
    PLAY_CENTER_X: PLAY_CENTER_X,
    DIVIDER_X: DIVIDER_X,
    GATE_CLEAR_Y: GATE_CLEAR_Y,
    closestOnSegment: closestOnSegment,
    computeSubsteps: computeSubsteps,
    measureMaxOverlap: measureMaxOverlap
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
