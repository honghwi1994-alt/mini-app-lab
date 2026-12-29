/* ============================================================================
 * physics.js — 핀볼 물리 엔진 (순수 JS · DOM 의존 없음)
 * ----------------------------------------------------------------------------
 *  · 좌표계: 400 x 700 고정 월드 (y 아래쪽 증가)
 *  · 충돌체: 선분(벽·아치·가이드·레인 분리벽), 원(범퍼), 캡슐(회전 플리퍼), 원(공)
 *  · Fixed Timestep 1/60s 누적기 + 서브스텝 8회
 *    → 서브스텝당 이동량이 공 반지름의 0.4배를 넘으면 서브스텝을 2배씩 늘려
 *      최대 64회까지 분할 (고속 공 터널링 방지 · CCD)
 *  · 회전 플리퍼: 접촉점의 회전 선속도 v = ω × r 를 접촉 법선 성분에 실제 반영
 *      → 피벗에서 먼 끝부분(|r| 큼)일수록 접선 속도 |ω|·r 이 커져 강하게 튕김
 * ========================================================================== */
(function (root) {
  'use strict';

  /* ---- 상수 -------------------------------------------------------------- */
  var WORLD_W = 400, WORLD_H = 700;
  var DT = 1 / 60;                 // 고정 시간 간격 (s)
  var BASE_SUBSTEPS = 8;           // 기본 서브스텝 8회
  var MAX_SUBSTEPS = 64;           // CCD 추가 분할 상한
  var CCD_DISP_FACTOR = 0.4;       // 서브스텝당 허용 이동량 = BALL_R * 0.4 (4.0 u)
  var BALL_R = 10;
  var WALL_R = 2;                  // 선분 벽 충돌 반지름 (화면 선 두께 4 = 2*WALL_R)
  var FLIP_R = 8;                  // 플리퍼 캡슐 반지름 (화면 두께 16 = 2*FLIP_R)
  var GRAVITY = 950;               // 월드 단위/s^2
  var MAX_SPEED = 2200;            // 공 최대 속도 상한
  var STALL_SPEED = 16;            // 이 속도 미만이
  var STALL_TIME = 1.5;            // 1.5초 지속되면 저속 끼임 탈출 넛지
  var DRAIN_Y = 690;               // 이 y 아래로 가면 드레인
  var DRAIN_OUT = 760;             // 완전 이탈 안전 컷

  var FLIP_LEN = 70;               // 플리퍼 피벗→끝 길이
  var FLIP_UP_ANG_SPEED = 14;      // rad/s — 올릴 때 각속도
  var FLIP_DOWN_ANG_SPEED = 8.5;   // rad/s — 복귀 각속도

  var E_WALL = 0.55;
  var E_ARCH = 0.50;
  var E_GUIDE = 0.50;
  var E_FLIPPER = 0.35;
  var E_BUMPER = 0.98;
  var BUMPER_KICK = 440;           // 범퍼 최소 반발 속도 (접선 법선 방향)
  var E_BALL = 0.95;
  var IMPACT_MIN = 25;             // 접촉 법선 상대속도가 이보다 클 때만 '충돌'로 집계 (정지 접촉 제외)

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

    // 좌·우 외벽
    seg(14, 190, 14, 660, 'wall', E_WALL);
    seg(386, 190, 386, 660, 'wall', E_WALL);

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
    seg(344, 300, 344, 650, 'divider', E_WALL);
    seg(344, 660, 386, 660, 'laneFloor', E_WALL);

    // 인레인 / 아웃레인 가이드 (x=179 중심 대칭)
    seg(58, 470, 108, 580, 'guide', E_GUIDE);
    seg(300, 470, 250, 580, 'guide', E_GUIDE);

    // 원형 범퍼 3개 (좌상 A / 우상 B / 중앙 C)
    var bumpers = [
      { id: 'A', x: 110, y: 255, r: 22, e: E_BUMPER, kick: BUMPER_KICK },
      { id: 'B', x: 248, y: 255, r: 22, e: E_BUMPER, kick: BUMPER_KICK },
      { id: 'C', x: 179, y: 360, r: 22, e: E_BUMPER, kick: BUMPER_KICK }
    ];

    return {
      segments: segments,
      archPts: archPts,
      bumpers: bumpers,
      laneX: 365,
      laneRestY: 660 - WALL_R - BALL_R,  // 648
      drainY: DRAIN_Y
    };
  }

  var FLIP_DEFS = [
    { side: 'L', px: 116, py: 600, rest: deg(28),  active: deg(-30) },
    { side: 'R', px: 242, py: 600, rest: deg(152), active: deg(210) }
  ];

  /* ---- 월드 생성 --------------------------------------------------------- */
  function createWorld() {
    var table = buildTable();
    var flippers = [];
    for (var i = 0; i < FLIP_DEFS.length; i++) {
      var d = FLIP_DEFS[i];
      flippers.push({
        side: d.side, px: d.px, py: d.py,
        len: FLIP_LEN, r: FLIP_R,
        rest: d.rest, active: d.active,
        angle: d.rest, angVel: 0, up: false,
        hitCount: 0
      });
    }
    return {
      table: table,
      flippers: flippers,
      balls: [],
      events: [],
      time: 0,
      nextBallId: 0,
      stats: {
        wallHits: 0, archHits: 0, ballHits: 0, bumperHits: 0, flipperHits: 0,
        steps: 0, substeps: 0, lastSubsteps: 0,
        speedClamps: 0, nudges: 0, drains: 0, outOfBounds: 0,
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
  }

  function resetStats(world) {
    var s = world.stats;
    s.wallHits = 0; s.archHits = 0; s.ballHits = 0; s.bumperHits = 0; s.flipperHits = 0;
    s.speedClamps = 0; s.nudges = 0; s.drains = 0; s.outOfBounds = 0;
    s.lastFlipperHit = null;
    for (var i = 0; i < world.flippers.length; i++) world.flippers[i].hitCount = 0;
  }

  function setFlipper(world, side, up) {
    for (var i = 0; i < world.flippers.length; i++) {
      if (world.flippers[i].side === side) world.flippers[i].up = !!up;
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
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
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
        if (-vn > IMPACT_MIN) {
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
        world.events.push({
          type: 'bumper', idx: i,
          x: b.x + nx * b.r, y: b.y + ny * b.r,
          nx: nx, ny: ny, power: -vn, ballId: ball.id,
          inVx: inVx, inVy: inVy, outVx: ball.vx, outVy: ball.vy
        });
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
      var rx = cp.x - f.px, ry = cp.y - f.py;
      var vsx = -f.angVel * ry;
      var vsy = f.angVel * rx;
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
            power: -vn, ballId: ball.id
          };
          world.stats.lastFlipperHit = ev;
          world.events.push(ev);
        }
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
              nx: nx, ny: ny, power: -vn
            });
          }
        }
      }
    }
  }

  /* ---- 서브스텝 ---------------------------------------------------------- */
  function updateFlippers(world, h) {
    var fs = world.flippers;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var target = f.up ? f.active : f.rest;
      var diff = target - f.angle;
      var maxStep = (f.up ? FLIP_UP_ANG_SPEED : FLIP_DOWN_ANG_SPEED) * h;
      var prev = f.angle;
      if (Math.abs(diff) <= maxStep) f.angle = target;
      else f.angle += (diff > 0 ? 1 : -1) * maxStep;
      f.angVel = (f.angle - prev) / h;
    }
  }

  function substep(world, h) {
    updateFlippers(world, h);

    var bs = world.balls;
    var i, b;

    // 1) 적분 (세미임플리시트 오일러)
    for (i = 0; i < bs.length; i++) {
      b = bs[i];
      b.vy += GRAVITY * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
    }

    // 2) 공 충돌
    for (i = 0; i < bs.length; i++) {
      b = bs[i];
      collideSegments(world, b);
      collideBumpers(world, b);
      collideFlippers(world, b);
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
      var inLane = b.x > 350 && b.y > 600;
      if (!inLane && sp < STALL_SPEED) {
        b.still += h;
        if (b.still >= STALL_TIME) {
          var dir = (b.id % 2 === 0) ? 1 : -1;
          b.vx += 90 * dir;
          b.vy -= 160;
          b.still = 0;
          world.stats.nudges++;
          world.events.push({ type: 'nudge', x: b.x, y: b.y });
        }
      } else if (sp >= STALL_SPEED) {
        b.still = 0;
      }

      // 드레인
      if (b.y > DRAIN_Y) {
        b.alive = false;
        world.stats.drains++;
        world.events.push({ type: 'drain', x: b.x, y: b.y, ballId: b.id });
      } else if (b.y > DRAIN_OUT) {
        b.alive = false;
      }
    }

    // 4) 죽은 공 제거
    for (i = bs.length - 1; i >= 0; i--) {
      if (!bs[i].alive) bs.splice(i, 1);
    }
  }

  /* ---- 고정 시간 간격 1스텝 --------------------------------------------- */
  function step(world, dt) {
    if (!dt) dt = DT;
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
      if (bs[i].x > 350 && bs[i].y > 615) return bs[i];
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
      var bm = world.table.bumpers;
      for (j = 0; j < bm.length; j++) {
        var bb = bm[j];
        var d2 = Math.sqrt((b.x - bb.x) * (b.x - bb.x) + (b.y - bb.y) * (b.y - bb.y));
        var pen2 = b.r + bb.r - d2;
        if (pen2 > maxPen) maxPen = pen2;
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
    createWorld: createWorld,
    step: step,
    spawnBall: spawnBall,
    clearBalls: clearBalls,
    resetStats: resetStats,
    setFlipper: setFlipper,
    firePlunger: firePlunger,
    getLaneBall: getLaneBall,
    closestOnSegment: closestOnSegment,
    computeSubsteps: computeSubsteps,
    measureMaxOverlap: measureMaxOverlap
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
