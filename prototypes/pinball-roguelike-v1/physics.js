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
  var DRAIN_Y = 786;               // 이 y 아래로 가면 드레인 (v1.3: 690→790)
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
  var BUMPER_KICK = 420;           // v2.1: 440→420 — 연속 튕김 자살골 완화 (기본 반발 감각 유지)
  var E_BALL = 0.95;
  var IMPACT_MIN = 25;             // 접촉 법선 상대속도가 이보다 클 때만 '충돌'로 집계 (정지 접촉 제외)

  /* ---- v1 확장 상수 ------------------------------------------------------ */
  var E_TARGET = 0.52;             // v2.1: 0.55→0.52 타깃 반발계수 (연속 튕김 완화)
  var TARGET_KICK = 150;           // v2.1: 170→150 타깃 최소 반발 속도
  var E_SLING = 0.58;              // v2.1: 0.60→0.58 슬링샷 반발계수
  var SLING_KICK = 300;            // v2.1: 320→300 슬링샷 최소 반발 속도
  var CONTACT_COOLDOWN = 0.16;     // v2.1: 0.12→0.16 — 같은 페어 연속 재타격 완화

  /* ══════════════════════════════════════════════════════════════════════
   * v1.9.0 스테이지별 실측 테이블 — bg_stage1~3.png(600×1200 → 400×800) 픽셀 측정.
   *   boundary: 플레이필드 공기 경계 폐곡선(외벽·아치·레인·드레인·윙패널 포함)
   *   extraWalls: 섬 구조물(스우시 아일랜드·윙 포켓) / railPolys: 인레인 레일
   *   slings: {hy: 빗변(라이브 슬링), sup: 정적 지지변} · lane: 플런저 레인 실측
   * ══════════════════════════════════════════════════════════════════════ */
  var STAGE_TABLES = {
  1: {
      boundary: [[177.3,10.7],[156.7,14.7],[126.0,26.7],[100.7,42.0],[81.3,58.0],[60.0,82.0],[42.0,111.3],[24.0,158.7],[19.3,179.3],[16.7,211.3],[18.0,358.7],[28.0,401.3],[63.3,488.7],[62.3,494.4],[60.7,500.7],[32.0,525.3],[19.3,550.0],[16.7,563.3],[16.0,713.3],[130.7,799.3],[238.0,799.3],[352.0,713.3],[352.0,563.3],[348.0,546.7],[339.3,529.3],[328.0,516.7],[311.3,504.7],[307.6,496.6],[305.3,488.7],[339.3,404.0],[345.3,384.0],[350.0,349.3],[352.0,346.7],[352.0,206.7],[344.7,166.0],[332.0,134.0],[316.7,110.0],[314.0,110.0],[322.7,140.7],[322.7,175.3],[312.7,206.0],[296.0,230.0],[292.7,226.0],[308.7,202.0],[314.7,186.0],[318.0,168.7],[316.0,134.0],[310.7,115.3],[304.0,101.3],[288.7,81.3],[269.3,68.0],[251.3,59.3],[214.0,50.0],[186.0,50.0],[159.3,55.3],[124.7,71.3],[106.0,86.7],[90.7,111.3],[82.7,141.3],[82.7,176.0],[90.0,200.0],[107.3,226.0],[104.0,230.0],[90.0,212.0],[78.0,181.3],[76.0,150.0],[80.0,124.7],[84.7,111.3],[81.3,112.0],[68.0,133.3],[55.3,165.3],[48.7,197.3],[46.7,286.0],[44.5,283.0],[43.1,279.4],[42.0,276.0],[42.0,207.3],[45.3,182.0],[54.0,152.0],[62.7,132.0],[86.7,96.7],[104.7,78.7],[124.7,64.0],[144.7,54.0],[164.0,47.3],[185.3,44.0],[214.0,44.0],[236.7,47.3],[252.0,52.7],[272.7,62.7],[290.7,75.3],[307.3,90.7],[324.7,111.3],[341.3,140.7],[348.0,158.7],[354.0,182.0],[357.3,206.7],[359.3,606.7],[362.0,604.7],[382.7,606.0],[382.7,198.7],[374.7,154.0],[361.3,118.0],[340.0,82.7],[316.0,56.0],[284.0,32.0],[242.7,14.7],[222.7,10.7]],
      extraWalls: [],
      railPolys: [[[46.3,577.6],[50.0,579.3],[50.0,648.7],[56.7,665.3],[62.7,672.0],[114.7,711.3],[109.3,716.7],[104.0,727.3],[56.0,692.0],[45.3,676.7],[43.3,669.3],[43.3,579.3]],[[322.3,577.5],[325.3,579.3],[325.3,668.7],[323.3,677.3],[312.7,692.0],[264.7,727.3],[262.0,720.0],[254.0,711.3],[306.0,672.0],[314.7,660.0],[318.7,649.3],[318.7,578.7]]],
      bumpers: [{"id":"A","x":125.6,"y":310.3,"r":30},{"id":"B","x":250.1,"y":310.5,"r":30},{"id":"C","x":187.6,"y":406.5,"r":30}],
      targets: [{"id":"T1","num":1,"x":146.7,"y":505.8,"r":13.5},{"id":"T2","num":2,"x":187.7,"y":505.8,"r":13.5},{"id":"T3","num":3,"x":229.0,"y":505.8,"r":13.5}],
      boss: null,
      slings: {"SL":{"hy":[[83,561],[122,661]],"sup":[[[75.3,569],[75.3,637]],[[75.3,637],[115,666]]]},"SR":{"hy":[[283,561],[247,659]],"sup":[[[293.3,568],[293.3,637]],[[293.3,637],[254,666]]]}},
      posts: [[327.0,576.0,3.5]],
      flippers: [{"side":"L","px":120.2,"py":729.8,"rest":31.2,"active":-26.8,"len":47},{"side":"R","px":249.0,"py":729.6,"rest":148.8,"active":206.8,"len":49}],
      lane: {"dividerX":354.7,"wallX":385.65,"dividerTopY":214,"floorY":604.7,"x":370.3,"restY":594.7,"gate":[[356.0,207.0],[385.0,199.0]],"gateClearY":191.0,"laneArmY":209.0},
      kickback: {"cx":29.5,"cy":699.0,"moonX":29.4,"moonY":698.9,"triggerY":690.0,"xMax":42.0,"startX":63.0,"startY":600.0,"vx":170.0,"speed":1150.0},
      sensors: [{"id":"danger","kind":"drainDanger","x":24,"y":726,"w":322,"h":70},{"id":"outlaneL","kind":"outlane","side":"L","x":18,"y":598,"w":22,"h":90},{"id":"inlaneL","kind":"inlane","side":"L","x":52,"y":598,"w":22,"h":44},{"id":"inlaneR","kind":"inlane","side":"R","x":296,"y":598,"w":22,"h":44}],
      safety: {"x":184.0,"y":763.0,"r":12.0}
    },
  2: {
      boundary: [[182.7,14.0],[160.7,17.3],[127.3,29.3],[104.7,42.7],[79.3,64.0],[62.7,83.3],[46.0,109.3],[37.3,126.7],[30.0,149.3],[27.3,151.3],[25.3,165.3],[23.7,168.4],[22.4,171.1],[20.7,173.3],[17.3,193.3],[18.0,213.3],[16.0,216.7],[16.0,264.7],[19.3,294.7],[23.3,308.0],[20.6,308.8],[18.1,308.1],[15.3,306.7],[15.3,492.7],[17.6,495.1],[17.6,497.0],[15.3,498.0],[15.3,533.3],[18.0,533.3],[24.0,521.3],[25.9,527.7],[24.8,533.5],[22.0,538.1],[19.2,541.7],[17.6,545.5],[17.3,550.0],[15.3,684.7],[36.0,701.3],[39.3,701.3],[39.3,575.3],[46.7,551.3],[58.0,538.0],[59.1,540.9],[59.6,544.4],[60.0,548.7],[49.3,562.0],[48.7,564.0],[47.5,566.9],[46.2,570.3],[44.7,573.3],[44.7,707.3],[162.7,799.3],[237.3,799.3],[355.3,706.7],[355.3,550.0],[350.0,543.3],[344.0,528.7],[348.2,526.2],[352.0,526.7],[355.3,528.7],[354.0,312.0],[346.0,341.3],[343.7,341.3],[341.3,340.0],[346.7,325.3],[347.4,320.6],[348.7,317.3],[350.0,302.7],[352.0,301.3],[355.3,268.7],[353.3,200.0],[349.3,180.0],[346.0,178.7],[342.7,165.3],[332.0,141.3],[311.3,110.7],[284.7,86.0],[285.3,80.8],[286.7,76.7],[300.0,86.0],[311.3,97.3],[332.7,126.0],[350.7,166.0],[359.3,204.7],[361.3,693.3],[383.3,692.7],[383.3,202.7],[381.3,201.3],[381.3,185.3],[377.3,166.0],[375.4,163.7],[374.2,160.7],[373.4,157.5],[372.4,154.8],[370.7,152.7],[357.3,116.7],[340.0,88.0],[314.0,58.0],[286.7,37.3],[258.0,23.3],[218.7,14.0]],
      extraWalls: [[[307.8,410.0],[311.6,410.0],[316.0,414.0],[316.0,477.3],[312.0,481.4],[308.0,481.3],[304.0,477.3],[304.0,414.0]],[[43.3,366.7],[62.0,406.7],[62.7,436.0],[66.4,433.1],[69.2,428.8],[71.3,428.0],[70.7,446.0],[67.3,447.5],[65.2,446.7],[64.3,445.2],[62.7,444.7],[62.7,456.0],[67.9,456.7],[71.3,458.7],[71.3,474.0],[68.1,475.2],[64.3,477.5],[62.0,483.5],[61.0,489.7],[61.3,494.0],[35.3,518.0],[32.5,512.7],[32.0,508.7],[58.0,484.0],[58.0,410.0],[40.0,370.7]],[[339.3,351.4],[342.0,352.7],[324.7,401.3],[324.7,487.3],[346.0,514.7],[340.7,522.0],[321.3,498.7],[321.7,492.8],[320.0,487.3],[320.0,400.7],[335.3,355.3]],[[263.3,102.0],[277.3,110.7],[296.7,130.0],[312.0,154.0],[319.3,171.3],[326.0,194.7],[328.7,218.7],[328.7,246.7],[326.7,261.3],[324.7,262.7],[322.0,274.7],[319.8,271.4],[319.4,267.7],[320.7,265.3],[323.3,218.7],[320.7,206.7],[320.8,197.8],[319.3,191.6],[317.5,187.5],[316.5,184.0],[314.0,180.7],[306.0,160.0],[293.3,140.0],[277.3,123.3],[260.7,111.3],[261.3,105.7]],[[136.0,102.0],[138.0,105.7],[138.7,111.3],[110.7,134.7],[94.7,158.0],[84.7,182.7],[82.2,186.0],[80.5,191.2],[79.0,197.7],[77.8,204.7],[76.0,209.3],[76.0,239.3],[80.7,271.3],[77.5,272.9],[75.7,270.8],[74.8,266.6],[72.7,261.3],[70.7,246.7],[70.7,218.7],[74.0,191.3],[80.0,171.3],[89.3,150.7],[104.7,128.0],[124.7,108.7]],[[111.4,78.5],[114.7,80.3],[115.3,86.0],[96.0,102.0],[76.7,126.0],[60.7,156.0],[54.7,174.0],[50.7,176.0],[45.3,202.7],[44.0,249.3],[52.0,292.7],[57.3,303.3],[58.5,308.5],[60.7,315.0],[60.8,321.0],[58.7,324.0],[50.0,306.7],[51.3,304.3],[50.5,301.5],[48.8,298.2],[49.3,294.0],[43.3,283.3],[44.7,278.0],[40.0,263.3],[39.3,214.7],[43.3,186.0],[53.3,153.3],[71.3,118.0],[87.3,98.0],[104.7,81.3]]],
      railPolys: [[[69.0,590.3],[72.0,590.7],[72.0,652.7],[76.0,666.0],[131.3,711.3],[131.2,720.5],[129.5,727.5],[128.0,732.4],[124.8,734.8],[119.3,734.7],[76.7,701.3],[68.7,692.0],[69.0,688.0],[67.3,684.0],[66.7,592.0]],[[330.0,589.4],[332.7,590.7],[332.7,682.7],[330.5,688.2],[330.7,692.7],[278.7,735.3],[274.2,734.7],[271.5,731.6],[270.2,727.2],[268.4,720.5],[268.0,711.3],[316.7,673.3],[324.7,664.7],[327.3,656.7],[327.3,590.7]]],
      bumpers: [{"id":"A","x":136.2,"y":282.7,"r":31},{"id":"B","x":263.3,"y":282.8,"r":31},{"id":"C","x":199.9,"y":379.7,"r":31}],
      targets: [{"id":"T1","num":1,"x":148.0,"y":508.0,"r":17.5},{"id":"T2","num":2,"x":199.7,"y":508.0,"r":17.5},{"id":"T3","num":3,"x":251.3,"y":508.0,"r":17.5}],
      boss: null,
      slings: {"SL":{"hy":[[103,566],[137,662]],"sup":[[[94.5,573],[96,652]],[[96,652],[132,678]]]},"SR":{"hy":[[296,566],[263,660]],"sup":[[[304,571],[303.5,653]],[[303.5,653],[268,678]]]}},
      posts: [[69.5,575.5,4.5],[330.0,575.5,4.5]],
      flippers: [{"side":"L","px":140.3,"py":731.7,"rest":30.0,"active":-28.0,"len":42},{"side":"R","px":259.3,"py":731.6,"rest":150.0,"active":208.0,"len":44}],
      lane: {"dividerX":357.65,"wallX":385.65,"dividerTopY":206,"floorY":693.3,"x":371.5,"restY":683.3,"gate":[[357.7,205.0],[385.0,202.0]],"gateClearY":193.0,"laneArmY":208.0},
      kickback: {"cx":27.0,"cy":659.0,"moonX":26.3,"moonY":658.8,"triggerY":640.0,"xMax":39.0,"startX":82.5,"startY":610.0,"vx":170.0,"speed":1150.0},
      sensors: [{"id":"danger","kind":"drainDanger","x":24,"y":720,"w":322,"h":72},{"id":"outlaneL","kind":"outlane","side":"L","x":17,"y":576,"w":22,"h":110},{"id":"inlaneL","kind":"inlane","side":"L","x":72,"y":590,"w":20,"h":55},{"id":"inlaneR","kind":"inlane","side":"R","x":308,"y":590,"w":20,"h":55}],
      safety: {"x":200.0,"y":762.0,"r":12.0}
    },
  3: {
      boundary: [[179.3,26.7],[159.3,30.0],[127.3,40.0],[84.0,69.3],[68.7,84.7],[51.3,106.7],[35.3,138.0],[32.5,140.0],[30.6,142.7],[28.6,146.6],[27.0,151.6],[25.5,156.2],[23.3,159.3],[16.0,198.7],[16.0,245.3],[20.6,244.8],[23.8,241.9],[26.5,236.9],[30.0,231.9],[34.0,228.0],[38.0,224.7],[38.0,203.3],[46.7,164.0],[58.7,136.0],[71.3,116.0],[94.7,90.7],[100.6,88.2],[104.0,88.5],[105.0,91.1],[105.0,94.7],[104.7,98.7],[81.3,121.3],[69.3,138.7],[58.0,164.0],[54.7,166.2],[53.2,169.3],[53.0,173.6],[52.1,178.4],[50.5,182.7],[48.5,186.4],[45.3,190.0],[45.3,222.7],[55.3,212.7],[60.5,211.6],[66.0,211.3],[67.3,192.0],[74.0,167.3],[92.0,132.7],[112.0,110.0],[122.0,102.7],[126.0,102.0],[126.0,115.3],[116.0,123.3],[98.7,142.7],[86.7,162.7],[80.7,180.7],[77.5,184.7],[76.2,189.4],[76.3,193.5],[75.2,196.8],[72.0,200.0],[72.0,225.3],[60.7,230.0],[57.8,231.6],[54.5,232.4],[52.0,233.6],[50.7,236.0],[40.7,244.7],[36.8,249.6],[31.4,253.8],[26.4,257.2],[22.9,259.9],[20.6,260.8],[18.4,259.9],[16.0,258.7],[16.0,360.0],[20.1,360.2],[24.0,360.7],[27.4,361.4],[30.0,363.2],[32.0,366.9],[33.1,371.9],[32.4,376.4],[29.3,378.6],[24.9,377.1],[20.6,373.2],[16.0,369.3],[16.0,418.7],[17.8,421.1],[19.0,423.8],[19.5,426.9],[18.6,430.0],[16.0,432.7],[16.0,461.3],[18.2,459.8],[20.4,456.9],[22.5,452.2],[23.4,446.9],[23.5,442.0],[24.2,437.0],[25.7,432.4],[27.8,430.2],[30.5,430.6],[33.6,431.9],[36.8,433.5],[39.6,436.0],[41.6,439.1],[43.3,442.0],[40.7,454.0],[44.0,461.3],[35.3,470.7],[34.0,475.3],[46.0,475.3],[50.0,479.2],[52.0,484.0],[51.5,488.9],[50.0,492.7],[42.0,483.3],[37.8,488.0],[37.1,492.1],[40.0,496.0],[51.3,495.3],[51.8,498.5],[52.5,501.6],[53.3,504.7],[30.7,524.7],[21.3,541.3],[19.0,542.3],[17.6,544.2],[16.0,546.7],[16.0,688.0],[160.7,799.3],[213.3,799.3],[228.7,787.3],[234.0,779.3],[258.7,763.3],[353.3,689.3],[353.3,542.0],[348.7,542.0],[340.7,526.7],[318.0,506.7],[317.8,502.6],[318.0,499.3],[317.6,496.3],[316.0,493.3],[316.7,476.0],[322.5,474.0],[328.0,473.3],[331.4,471.0],[331.7,465.2],[331.0,458.5],[331.9,453.0],[334.6,449.4],[338.0,447.3],[335.3,464.7],[339.3,464.1],[343.3,460.7],[353.3,456.0],[350.0,452.4],[346.1,451.2],[342.0,451.3],[349.3,437.3],[353.3,436.0],[353.3,424.0],[349.8,427.3],[347.3,430.8],[344.6,433.5],[340.9,435.4],[336.7,436.3],[332.5,435.6],[328.8,434.0],[326.2,431.1],[324.6,426.6],[324.0,421.6],[325.0,416.5],[327.3,412.1],[330.4,409.2],[333.9,407.5],[337.8,407.2],[342.1,408.5],[346.0,411.3],[349.4,415.0],[353.3,418.7],[353.3,200.0],[349.3,179.3],[346.8,175.7],[345.7,171.8],[344.3,167.5],[341.9,163.0],[339.3,158.0],[324.0,130.0],[308.0,110.7],[292.7,96.7],[293.6,92.2],[294.6,88.3],[296.0,85.3],[314.7,100.7],[336.7,130.0],[348.7,157.3],[355.3,184.0],[358.7,186.0],[360.0,614.0],[382.0,612.7],[382.0,199.3],[378.7,171.3],[376.3,168.0],[376.0,164.7],[373.3,151.3],[368.0,149.3],[364.7,138.0],[343.3,101.3],[314.7,69.3],[272.7,40.7],[251.3,33.3],[219.3,26.7]],
      extraWalls: [[[273.3,101.3],[286.7,110.0],[300.7,124.7],[320.0,155.3],[330.0,185.3],[332.7,211.3],[338.7,211.9],[344.7,214.7],[342.7,232.7],[340.2,232.3],[338.0,230.0],[326.7,225.3],[326.7,200.0],[322.6,196.7],[322.0,193.8],[323.0,189.8],[321.9,184.2],[318.0,180.7],[312.0,162.7],[300.0,142.7],[289.3,130.0],[272.7,115.3]]],
      railPolys: [[[45.2,564.0],[48.7,564.7],[50.0,646.0],[54.0,654.7],[64.0,665.3],[76.7,672.0],[86.0,680.7],[113.3,698.7],[103.3,714.0],[105.2,719.0],[103.3,722.0],[98.7,722.0],[54.0,689.3],[44.7,677.3],[47.3,674.7],[42.7,664.0],[42.7,564.7]],[[324.8,564.0],[327.3,564.7],[327.3,664.0],[325.3,670.6],[324.5,676.8],[322.0,684.0],[272.7,720.7],[267.2,722.3],[264.5,721.0],[264.7,717.4],[266.7,714.0],[257.3,699.3],[312.7,659.3],[316.2,651.9],[320.0,646.7],[321.3,564.7]]],
      bumpers: [{"id":"A","x":120.6,"y":299.5,"r":36},{"id":"B","x":276.9,"y":299.5,"r":36},{"id":"C","x":199.5,"y":381.0,"r":36}],
      targets: [{"id":"T1","num":1,"x":131.6,"y":493.5,"r":21.0},{"id":"T2","num":2,"x":191.5,"y":493.5,"r":21.0},{"id":"T3","num":3,"x":252.0,"y":493.5,"r":21.0}],
      boss: {"x":200.5,"y":203.0,"r":24.0},
      slings: {"SL":{"hy":[[81,559],[122,652]],"sup":[[[73.3,565],[74.7,641]],[[74.7,641],[118,669]]]},"SR":{"hy":[[285,559],[247,652]],"sup":[[[293.5,560],[296,638.7]],[[296,638.7],[251.3,670.7]]]}},
      posts: [[328.5,563.0,3.5]],
      flippers: [{"side":"L","px":120.9,"py":718.3,"rest":31.2,"active":-26.8,"len":46},{"side":"R","px":249.6,"py":718.2,"rest":148.6,"active":206.6,"len":48}],
      lane: {"dividerX":356.3,"wallX":386.0,"dividerTopY":188,"floorY":615.5,"x":370.2,"restY":605.5,"gate":[[358.7,186.0],[385.0,199.3]],"gateClearY":176.0,"laneArmY":189.0},
      kickback: {"cx":29.0,"cy":673.5,"moonX":28.4,"moonY":673.6,"triggerY":650.0,"xMax":42.0,"startX":61.0,"startY":600.0,"vx":170.0,"speed":1150.0},
      sensors: [{"id":"danger","kind":"drainDanger","x":22,"y":724,"w":322,"h":72},{"id":"outlaneL","kind":"outlane","side":"L","x":16,"y":576,"w":26,"h":100},{"id":"inlaneL","kind":"inlane","side":"L","x":49,"y":576,"w":22,"h":55},{"id":"inlaneR","kind":"inlane","side":"R","x":298,"y":576,"w":22,"h":55}],
      safety: {"x":188.0,"y":762.0,"r":12.0}
    },
    4: {
      drainY: 735,
      boundary: [[24.0,292],[24.0,280],[25.3,270],[28.5,260],[31.3,250],[33.3,240],[36.7,230],[41.3,220],[46.0,210],[52.7,200],[58.7,190],[66.7,180],[76.0,170],[85.3,160],[100.7,150],[118.0,140],[124.0,135],[135.3,130],[155.0,124.5],[176.0,120.5],[200.0,119.3],[200.0,119.3],[224.0,120.5],[245.0,124.5],[264.7,130],[276.0,135],[282.0,140],[299.3,150],[314.7,160],[324.0,170],[333.3,180],[341.3,190],[347.3,200],[354.0,210],[358.7,220],[363.3,230],[366.7,240],[368.7,250],[371.5,260],[374.7,270],[376.0,280],[377.0,292.0],[377.0,594.0],[351.0,594.0],[351.0,290.0],[352.5,279.5],[350.4,269.4],[348.7,259.0],[344.3,248.8],[341.6,238.8],[336.7,228.4],[331.0,218.1],[323.5,207.6],[311.5,197.6],[304.9,188.0],[300.0,187.1],[299.1,192.0],[306.5,202.4],[318.5,212.4],[325.0,221.9],[330.5,231.6],[335.0,241.2],[337.7,251.2],[341.9,261.0],[343.6,270.6],[345.5,280.5],[346.1,290.2],[346.0,290.0],[346.0,659.5],[259.0,720.0],[200.0,763.0],[141.0,720.0],[24.2,640.0]],
      extraWalls: [[[101.6,192.3],[92.6,202.3],[83.7,212.2],[76.4,222.0],[70.6,231.7],[65.7,241.5],[61.3,251.2],[58.4,261.0],[55.4,270.8],[53.8,280.4],[53.1,290.1],[53.1,299.8],[54.5,309.4],[56.4,319.3],[58.4,329.3],[60.3,338.9],[65.0,348.8],[67.7,359.1],[60.9,360.9],[58.4,351.2],[53.7,341.1],[51.6,330.7],[49.6,320.7],[47.5,310.6],[46.1,300.2],[46.1,289.9],[46.8,279.6],[48.6,269.2],[51.6,259.0],[54.7,248.8],[59.3,238.5],[64.4,228.3],[70.6,218.0],[78.3,207.8],[87.4,197.7],[96.4,187.7]]],
      railPolys: [],
      bumpers: [{"id":"A","x":128.3,"y":377.3,"r":30},{"id":"B","x":270.7,"y":377.7,"r":30},{"id":"C","x":199.7,"y":427.3,"r":30}],
      targets: [{"id":"T1","num":1,"x":154.7,"y":512.0,"r":17},{"id":"T2","num":2,"x":199.7,"y":512.0,"r":17},{"id":"T3","num":3,"x":244.7,"y":512.0,"r":17}],
      boss: {"x":199.7,"y":300.3,"r":20},
      slings: {"SL":{"hy":[[97,530],[129,617]],"sup":[[[86.5,540],[86.5,598]],[[86.5,598],[126,617]]]},"SR":{"hy":[[290,530],[258,617]],"sup":[[[299.0,540],[299.0,598]],[[299.0,598],[261,617]]]}},
      posts: [],
      flippers: [{"side":"L","px":135.0,"py":669.3,"rest":30.9,"active":-27.1,"len":47},{"side":"R","px":256.7,"py":669.7,"rest":148.8,"active":206.8,"len":49}],
      lane: {"dividerX":351.0,"wallX":377.0,"dividerTopY":290,"floorY":594.0,"x":364.0,"restY":584.0,"gate":[[351.5,289.0],[377.0,281.0]],"gateClearY":270.0,"laneArmY":287.0},
      kickback: {"cx":42.0,"cy":612.0,"moonX":42.0,"moonY":612.0,"triggerY":590.0,"xMax":54.0,"startX":74.0,"startY":556.0,"vx":170.0,"speed":1150.0},
      sensors: [{"id":"danger","kind":"drainDanger","x":26,"y":655,"w":318,"h":66},{"id":"outlaneL","kind":"outlane","side":"L","x":25,"y":530,"w":24,"h":100},{"id":"inlaneL","kind":"inlane","side":"L","x":54,"y":540,"w":26,"h":60},{"id":"inlaneR","kind":"inlane","side":"R","x":300,"y":540,"w":26,"h":60}],
      safety: {"x":200.0,"y":706.0,"r":12.0}
    }
  };
  /* ══════════════════════════════════════════════════════════════════════
   * v2.1.1 원본 비율 복원 + 타겟 간격 확대
   *  · 위 STAGE_TABLES 좌표는 600×1200(0.5) 로 가로가 눌린 배경에서 실측한 값이다.
   *  · 이제 배경을 소스 crop 진짜 비율(crop_w/crop_h)로 되돌렸으므로, 물리도 같은 비율이 되도록
   *    모든 x, 그리고 비원형(플리퍼)의 각·길이를 스테이지별 sx = crop_ratio/0.5 배 한다.
   *    (y 와 반지름·캡슐 두께는 그대로 — 세로 스케일은 변하지 않는다)
   *  · WORLD 폭은 400*sx (s1 474.12 / s2 506.81 / s3 469.19 / boss 450.0), 높이는 800 그대로.
   *  · 타겟 1·2·3 은 공이 사이로 실제로 지나갈 수 있게 간격을 넓혀 새 x 로 확정
   *    (clear gap = spacing - 2*r ≥ 2*BALL_R+4 = 24 world). 배경 스프라이트 이동값과 동일.
   * ══════════════════════════════════════════════════════════════════════ */
  var ART_SCALE = { 1: 1.185309, 2: 1.267030, 3: 1.172966, 4: 1.125000 };
  var TARGETS_NEW_X = {
    1: [164.5, 222.5, 280.5],   // 간격 58.0 · r 13.5 → clear gap 31.0
    2: [177.0, 253.0, 329.0],   // 간격 76.0 · r 17.5 → clear gap 41.0
    3: [135.0, 225.0, 315.0],   // 간격 90.0 · r 21.0 → clear gap 48.0
    4: [154.7, 224.7, 294.7]    // 보스 간격 70.0 · r 17.0 → clear gap 36.0
  };
  function _txPoly(poly, sx) { for (var i = 0; i < poly.length; i++) poly[i] = [poly[i][0] * sx, poly[i][1]]; }
  function _applyArtScale() {
    var keys = [1, 2, 3, 4];
    for (var ki = 0; ki < keys.length; ki++) {
      var st = keys[ki], sx = ART_SCALE[st], G = STAGE_TABLES[st];
      G.sx = sx; G.worldW = WORLD_W * sx;
      _txPoly(G.boundary, sx);
      for (var a = 0; a < G.extraWalls.length; a++) _txPoly(G.extraWalls[a], sx);
      for (var b = 0; b < G.railPolys.length; b++) _txPoly(G.railPolys[b], sx);
      for (var bm = 0; bm < G.bumpers.length; bm++) G.bumpers[bm].x *= sx;
      for (var tg = 0; tg < G.targets.length; tg++) G.targets[tg].x *= sx;
      if (G.boss) G.boss.x *= sx;
      for (var ps = 0; ps < G.posts.length; ps++) G.posts[ps][0] *= sx;
      var sk = ['SL', 'SR'];
      for (var s = 0; s < sk.length; s++) {
        var sg = G.slings[sk[s]]; if (!sg) continue;
        _txPoly(sg.hy, sx);
        for (var u2 = 0; u2 < sg.sup.length; u2++) _txPoly(sg.sup[u2], sx);
      }
      var ln = G.lane;
      ln.dividerX *= sx; ln.wallX *= sx; ln.x *= sx;
      ln.gate = [[ln.gate[0][0] * sx, ln.gate[0][1]], [ln.gate[1][0] * sx, ln.gate[1][1]]];
      var kb = G.kickback;
      kb.cx *= sx; kb.moonX *= sx; kb.xMax *= sx; kb.startX *= sx; kb.vx *= sx;
      for (var sn = 0; sn < G.sensors.length; sn++) { G.sensors[sn].x *= sx; G.sensors[sn].w *= sx; }
      if (G.safety) G.safety.x *= sx;
      for (var fl = 0; fl < G.flippers.length; fl++) {
        var f = G.flippers[fl];
        f.px *= sx;
        var r0 = f.rest * Math.PI / 180, a0 = f.active * Math.PI / 180;
        var rvx = Math.cos(r0) * f.len * sx, rvy = Math.sin(r0) * f.len;
        var avx = Math.cos(a0) * f.len * sx, avy = Math.sin(a0) * f.len;
        var newLen = Math.sqrt(rvx * rvx + rvy * rvy);
        var newRest = Math.atan2(rvy, rvx) * 180 / Math.PI;
        var newActive = Math.atan2(avy, avx) * 180 / Math.PI;
        if (f.active > 180 && newActive < 0) newActive += 360;
        if (f.active < 0 && newActive > 180) newActive -= 360;
        f.len = Math.round(newLen * 100) / 100;
        f.rest = Math.round(newRest * 100) / 100;
        f.active = Math.round(newActive * 100) / 100;
      }
      var nx = TARGETS_NEW_X[st];
      if (nx && G.targets.length === nx.length) for (var t2 = 0; t2 < nx.length; t2++) G.targets[t2].x = nx[t2];
    }
  }
  _applyArtScale();

  function stageGeom(stage) { return STAGE_TABLES[(stage === 2 || stage === 3 || stage === 4) ? stage : 1]; }
  function stageWorldWidth(stage) { var st = (stage === 2 || stage === 3 || stage === 4) ? stage : 1; return STAGE_TABLES[st].worldW || WORLD_W; }

  function deg(d) { return d * Math.PI / 180; }

  /* ---- 테이블 형상 (v1.9.0: 스테이지 실측 테이블) --------------------------- */
  function buildTable(stage) {
    var stg = (stage === 2 || stage === 3 || stage === 4) ? stage : 1;
    var G = STAGE_TABLES[stg];
    var segments = [];
    function seg(ax, ay, bx, by, kind, e, r) {
      segments.push({
        ax: ax, ay: ay, bx: bx, by: by,
        kind: kind,
        e: (e == null ? E_WALL : e),
        r: (r == null ? WALL_R : r)
      });
    }
    var i, j;
    // 1) 플레이필드 경계 폐곡선 — 외벽·아치·스우시·레인/디바이더·드레인 V·윙패널 전부
    var bd = G.boundary;
    for (i = 0; i < bd.length; i++) {
      var p0 = bd[i], p1 = bd[(i + 1) % bd.length];
      var mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
      var isArch = my < 236 && mx < G.lane.dividerX + 2;
      // 폴리곤 = 공기 경계(표면) 자체 → seg.r = 0 (공 반지름만큼만 띄운다 = PNG 벽면과 정확히 일치)
      seg(p0[0], p0[1], p1[0], p1[1], isArch ? 'arch' : 'wall', isArch ? E_ARCH : E_WALL, 0);
    }
    // 2) 섬 구조물 벽 (스우시 아일랜드·윙 포켓 등)
    for (i = 0; i < G.extraWalls.length; i++) {
      var ew = G.extraWalls[i];
      for (j = 0; j < ew.length; j++) {
        var q0 = ew[j], q1 = ew[(j + 1) % ew.length];
        seg(q0[0], q0[1], q1[0], q1[1], 'outlane', E_GUIDE, 0);
      }
    }
    // 3) 인레인 레일 폴리곤
    for (i = 0; i < G.railPolys.length; i++) {
      var rp = G.railPolys[i];
      for (j = 0; j < rp.length; j++) {
        var r0 = rp[j], r1 = rp[(j + 1) % rp.length];
        seg(r0[0], r0[1], r1[0], r1[1], 'inlane', E_GUIDE, 0.5);
      }
    }
    // 4) 슬링 정적 지지변 (빗변은 createWorld 에서 라이브 슬링 세그먼트로)
    var slings = [];
    var sids = ['SL', 'SR'];
    for (i = 0; i < sids.length; i++) {
      var sg = G.slings[sids[i]];
      if (!sg) continue;
      for (j = 0; j < sg.sup.length; j++) {
        var sp = sg.sup[j];
        seg(sp[0][0], sp[0][1], sp[1][0], sp[1][1], 'slingwall', E_GUIDE, 1);
      }
      slings.push({ id: sids[i], ax: sg.hy[0][0], ay: sg.hy[0][1], bx: sg.hy[1][0], by: sg.hy[1][1] });
    }
    // 5) 포스트 (작은 원형 충돌체)
    var posts = [];
    for (i = 0; i < G.posts.length; i++) {
      posts.push({ id: 'P' + i, x: G.posts[i][0], y: G.posts[i][1], r: G.posts[i][2], e: 0.5 });
    }
    // 6) 범퍼 · 타깃(+보스 약점)
    var bumpers = [];
    for (i = 0; i < G.bumpers.length; i++) {
      var bb = G.bumpers[i];
      bumpers.push({ id: bb.id, x: bb.x, y: bb.y, r: bb.r, e: E_BUMPER, kick: BUMPER_KICK });
    }
    var targets = [];
    for (i = 0; i < G.targets.length; i++) {
      var tg = G.targets[i];
      targets.push({ id: tg.id, num: tg.num, x: tg.x, y: tg.y, r: tg.r, kind: 'target', e: E_TARGET, kick: TARGET_KICK });
    }
    if (G.boss) targets.push({ id: 'BOSS', num: 0, x: G.boss.x, y: G.boss.y, r: G.boss.r, kind: 'boss', e: E_TARGET, kick: TARGET_KICK });
    var gateSeg = {
      ax: G.lane.gate[0][0], ay: G.lane.gate[0][1], bx: G.lane.gate[1][0], by: G.lane.gate[1][1],
      kind: 'gate', e: E_WALL, r: WALL_R, open: true
    };
    var kb = G.kickback;
    return {
      stage: stg,
      worldW: G.worldW || WORLD_W,
      sx: G.sx || 1,
      segments: segments,
      archPts: [],
      curves: [],
      swooshPts: { L: [], R: [] },
      bumpers: bumpers,
      posts: posts,
      targets: targets,
      slings: slings,
      sensors: G.sensors,
      safety: null,
      safetyDefault: G.safety,
      kickback: {
        side: 'L', cx: kb.cx, cy: kb.cy, triggerY: kb.triggerY, xMax: kb.xMax,
        startX: kb.startX, startY: kb.startY, vx: kb.vx, speed: kb.speed,
        moonX: kb.moonX, moonY: kb.moonY, charged: false, saves: 0
      },
      lane: G.lane,
      laneX: G.lane.x,
      laneRestY: G.lane.restY,
      dividerX: G.lane.dividerX,
      drainY: (G.drainY != null ? G.drainY : DRAIN_Y),
      gate: gateSeg,
      flipperDefs: G.flippers
    };
  }

  /* v1.9.0 레거시 상수 (테스트/호환 export 전용 — 실제 물리는 STAGE_TABLES) */
  var FLIP_DEFS = [
    { side: 'L', px: 120.2, py: 729.8, rest: deg(31.2), active: deg(-26.8) },
    { side: 'R', px: 249.0, py: 729.6, rest: deg(148.8), active: deg(206.8) }
  ];

  /* ---- 월드 생성 --------------------------------------------------------- */
  /* opts (선택): { stage, bumpers, targets, slings, sensors, kickback } */
  function createWorld(opts) {
    opts = opts || {};
    var stage = (opts.stage === 2 || opts.stage === 3 || opts.stage === 4) ? opts.stage : 1;
    var table = buildTable(stage);
    if (opts.bumpers) table.bumpers = opts.bumpers;
    if (opts.targets) table.targets = opts.targets;
    if (opts.sensors) table.sensors = opts.sensors;
    if (opts.kickback) table.kickback.charged = true;      // v1.5: 스테이지 월드 → 왼쪽 구제 장치 충전 상태로 시작
    if (opts.slings) table.slings = opts.slings;
    // 라이브 슬링 세그먼트 (table.slings 로부터 항상 생성)
    for (var si = 0; si < table.slings.length; si++) {
      var sl = table.slings[si];
      table.segments.push({
        ax: sl.ax, ay: sl.ay, bx: sl.bx, by: sl.by,
        kind: 'sling', id: sl.id, slidx: si,
        e: (sl.e == null ? E_SLING : sl.e),
        r: (sl.r == null ? 1 : sl.r),
        kick: (sl.kick == null ? SLING_KICK : sl.kick)
      });
    }
    var flippers = [];
    var defs = table.flipperDefs;
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      flippers.push({
        side: d.side, px: d.px, py: d.py,
        len: d.len, r: FLIP_R,
        rest: deg(d.rest), active: deg(d.active),
        angle: deg(d.rest), angVel: 0, up: false, rising: false,
        power: 1,
        seq: 0,                  // v1.5: 이 플리퍼가 실제로 올라간 횟수 (좌우 매칭 계측용)
        hitCount: 0
      });
    }
    var lenBase = defs[0].len;
    return {
      table: table,
      stage: stage,
      flippers: flippers,
      flipLenBase: lenBase,
      flipLenMax: lenBase + 4,
      flipperSeq: { L: 0, R: 0 },   // v1.5: 좌/우 플리퍼 입력 시퀀스(세로 증가) — 터치 side ↔ 충돌 flipper side 매칭 확인
      balls: [],
      events: [],
      time: 0,
      nextBallId: 0,
      flipperPower: 1,          // 전역 런타임 플리퍼 파워 배율
      flipperLenTarget: lenBase, // v1.2 와이드 플리퍼: 목표 길이 (base~base+4, f.len 이 서서히 따라간다)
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

  /* 레인을 빠져나온 공이 있으면 게이트 폐쇄 (매 서브스텝 후처리에서 호출)
   *  v2.1 발사 게이트 조기 폐쇄 멈춤 버그 수정:
   *   · 톡 눌러 임계점을 못 넘긴 공이 b.x < dx - BALL_R 만 살짝 지나도 닫혀 게이트 끝/분리벽 위에 갇히던 문제 →
   *     메인 필드로 완전히 진입(b.x < dx - GATE_CLOSE_DEPTH = 28)했을 때만 폐쇄.
   *   · 게이트가 닫힌 채 공이 게이트 주머니(분리벽 왼쪽·게이트 높이)에서 느린 속도로 맴돌면 강제 개방해 레인/필드로 흘려보낸다. */
  var GATE_CLOSE_DEPTH = 28;
  var GATE_POCKET_STUCK_T = 0.35;
  function updateLaneGate(world) {
    var g = world.table.gate;
    if (!g) return;
    var ln = world.table.lane;
    var dx = ln.dividerX;
    var bs = world.balls;
    var i;
    for (i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (g.open) {
        if (b.x > dx && b.y > ln.laneArmY) {
          b.laneArmed = true;                       // 레인 안에서 발사 대기/상승 중
        } else if (b.laneArmed && (b.x < dx - GATE_CLOSE_DEPTH)) {
          g.open = false;                           // v2.1: 메인 필드로 완전 진입 후에만 닫는다
          b.laneArmed = false;
          world.events.push({ type: 'gate', open: false, phase: 'close', ballId: b.id });
        }
      } else if (b.laneArmed) {
        b.laneArmed = false;
      }
    }
    if (!g.open) {
      var pocketBall = null;
      var gTop = Math.min(g.ay, g.by);
      for (i = 0; i < bs.length; i++) {
        var b2 = bs[i];
        /* 닫힌 게이트 윗면(분리벽 왼쪽 ~ 레인 벽 사이)에 걸쳐 느리게 멈춘 공 = 게이트 위 정체 */
        var inPocket = b2.x > dx - GATE_CLOSE_DEPTH && b2.x < ln.wallX + 4 && b2.y > gTop - 26 && b2.y < gTop - 1;
        var sp2 = Math.abs(b2.vx) + Math.abs(b2.vy);
        if (inPocket && sp2 < 140) { pocketBall = b2; break; }
      }
      if (pocketBall) {
        if (!(g.pocketSince >= 0)) g.pocketSince = world.time;
        if (world.time - g.pocketSince >= GATE_POCKET_STUCK_T) {
          g.open = true;                            // v2.1: 정체 시 강제 개방 — 공이 레인/필드로 빠진다
          g.pocketSince = -1;
          pocketBall.laneArmed = false;
          world.events.push({ type: 'gate', open: true, phase: 'open', ballId: pocketBall.id, forced: true });
        }
      } else {
        g.pocketSince = -1;
      }
    } else {
      g.pocketSince = -1;
    }
  }

  /* ---- v1.2 와이드 플리퍼: 동적 길이 -------------------------------------- */
  /* 목표 길이를 정하면 updateFlippers 가 f.len 을 FLIP_LEN_RATE 로 서서히 맞춘다.
   * 충돌(collideFlippers · measureMaxOverlap)과 렌더(render.js)가 모두 f.len 을 읽는다. */
  function setFlipperLength(world, len) {
    var v = Number(len);
    var lo = (world && world.flipLenBase) || FLIP_LEN;
    var hi = (world && world.flipLenMax) || FLIP_LEN_MAX;
    if (!isFinite(v)) v = lo;
    if (v < lo) v = lo;
    if (v > hi) v = hi;
    world.flipperLenTarget = v;
  }

  /* rest 자세에서 좌우 플리퍼 캡슐 표면 사이 중앙 드레인 갭(px) */
  function drainGapForLen(len, stage) {
    var defs = stageGeom(stage).flippers;
    var l = defs[0], r = defs[1];
    var lx = l.px + Math.cos(l.rest * Math.PI / 180) * len;
    var rx = r.px + Math.cos(r.rest * Math.PI / 180) * len;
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
    b.x = kb.startX; b.y = kb.startY;
    b.vx = kb.vx;
    b.vy = -(kb.speed || KICKBACK_SPEED);
    b.still = 0;
    world.stats.kickbackSaves++;
    world.events.push({ type: 'kickback', x: kb.cx, y: kb.cy, fromX: kb.cx, fromY: kb.cy, toX: b.x, toY: b.y, ballId: b.id, power: (kb.speed || KICKBACK_SPEED) });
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
      var lenT = (world.flipperLenTarget == null) ? ((world.flipLenBase == null) ? FLIP_LEN : world.flipLenBase) : world.flipperLenTarget;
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
      var wwB = (world.table && world.table.worldW) || WORLD_W;
      if (b.x < b.r || b.x > wwB - b.r || b.y < b.r) {
        world.stats.outOfBounds++;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.5; }
        if (b.x > wwB - b.r) { b.x = wwB - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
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
      var laneL = world.table.lane;
      var inLane = b.x > laneL.dividerX && b.y > laneL.restY - 48;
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
      var drainYv = (world.table && world.table.drainY != null) ? world.table.drainY : DRAIN_Y;
      if (b.y > drainYv) {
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
    var ln = world.table.lane;
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].x > ln.dividerX && bs[i].y > ln.restY - 40) return bs[i];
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
    world.everLaunched = true;            // v2.1: 발사 힌트는 첫 발사 전부터만 표시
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
    ART_SCALE: ART_SCALE,
    TARGETS_NEW_X: TARGETS_NEW_X,
    stageWorldWidth: stageWorldWidth,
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
    STAGE_TABLES: STAGE_TABLES,
    stageGeom: stageGeom,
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
    GATE_CLOSE_DEPTH: GATE_CLOSE_DEPTH,
    closestOnSegment: closestOnSegment,
    computeSubsteps: computeSubsteps,
    measureMaxOverlap: measureMaxOverlap,
    FLIP_DEFS: FLIP_DEFS
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
