/* Headless physics verification for pinball-physics-lab (runs in quickjs via Python). */
(function () {
  'use strict';
  var P = globalThis.PinballPhysics;
  var R = {};
  function rnd(x, n) { var k = Math.pow(10, n == null ? 2 : n); return Math.round(x * k) / k; }
  function finite(world) {
    for (var i = 0; i < world.balls.length; i++) {
      var b = world.balls[i];
      if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.vx) || !isFinite(b.vy)) return false;
    }
    return true;
  }
  function speed(b) { return Math.sqrt(b.vx * b.vx + b.vy * b.vy); }
  function runSteps(world, n, perStep) {
    for (var i = 0; i < n; i++) {
      P.step(world, P.DT);
      if (perStep) perStep(i);
    }
  }

  /* ---------- 1. 기본 낙하 ---------- */
  (function () {
    var w = P.createWorld();
    var b = P.spawnBall(w, 60, 110, 0, 0);
    var maxOverlap = 0, minY = 999, maxY = 0, maxSpeed = 0, allFinite = true;
    var samples = [];
    var drainStep = -1;
    var lastDrains = 0;
    runSteps(w, 420, function (i) {
      if (!finite(w)) allFinite = false;
      var ov = P.measureMaxOverlap(w);
      if (ov > maxOverlap) maxOverlap = ov;
      if (w.balls.length) {
        var bb = w.balls[0];
        if (bb.y < minY) minY = bb.y;
        if (bb.y > maxY) maxY = bb.y;
        var sp = speed(bb);
        if (sp > maxSpeed) maxSpeed = sp;
        if (i === 60 || i === 120 || i === 180 || i === 240) {
          samples.push({ t: rnd((i + 1) / 60, 2), x: rnd(bb.x, 1), y: rnd(bb.y, 1), v: rnd(sp, 1) });
        }
      }
      if (w.stats.drains > lastDrains) { lastDrains = w.stats.drains; drainStep = i; }
    });
    R.basicDrop = {
      wallHits: w.stats.wallHits,
      archHits: w.stats.archHits,
      flipperHits: w.stats.flipperHits,
      bumperHits: w.stats.bumperHits,
      drains: w.stats.drains,
      drainTimeSec: drainStep >= 0 ? rnd((drainStep + 1) / 60, 2) : null,
      outOfBounds: w.stats.outOfBounds,
      maxOverlapPx: rnd(maxOverlap, 2),
      maxSpeed: rnd(maxSpeed, 1),
      minY: rnd(minY, 1), maxY: rnd(maxY, 1),
      allFinite: allFinite,
      samples: samples
    };
  })();

  /* ---------- 2. 범퍼 반발 (비중심 충돌 법선 반사) ---------- */
  (function () {
    var w = P.createWorld();
    var b = P.spawnBall(w, 200, 500, 0, -560);
    var firstBumper = null, maxOverlap = 0, allFinite = true;
    var prevEvents = 0;
    var minDistAfter = 999, afterHit = false;
    runSteps(w, 240, function (i) {
      if (!finite(w)) allFinite = false;
      var ov = P.measureMaxOverlap(w);
      if (ov > maxOverlap) maxOverlap = ov;
      for (var k = prevEvents; k < w.events.length; k++) {
        var ev = w.events[k];
        if (ev.type === 'bumper' && !firstBumper) {
          firstBumper = {
            idx: ev.idx, t: rnd((i + 1) / 60, 3),
            power: rnd(ev.power, 1),
            nx: ev.nx, ny: ev.ny,
            inVx: ev.inVx, inVy: ev.inVy,
            outVx: ev.outVx, outVy: ev.outVy
          };
          afterHit = true;
        }
      }
      prevEvents = w.events.length;
      if (afterHit && w.balls.length) {
        var bb = w.balls[0];
        var d = Math.sqrt((bb.x - 179) * (bb.x - 179) + (bb.y - 360) * (bb.y - 360));
        if (d < minDistAfter) minDistAfter = d;
      }
    });
    var analytic = null;
    if (firstBumper) {
      var n = { x: firstBumper.nx, y: firstBumper.ny };
      var v = { x: firstBumper.inVx, y: firstBumper.inVy };
      var inSp = Math.sqrt(v.x * v.x + v.y * v.y);
      var vn = v.x * n.x + v.y * n.y;
      // 순수 법선 반사 (e=1) 후, 범퍼 킥(법선 최소 속도 440)만큼 법선 성분 보정
      var rvx = v.x - 2 * vn * n.x, rvy = v.y - 2 * vn * n.y;
      var rvn = rvx * n.x + rvy * n.y;
      var expVx = rvx, expVy = rvy;
      if (rvn < P.BUMPER_KICK) {
        expVx += (P.BUMPER_KICK - rvn) * n.x;
        expVy += (P.BUMPER_KICK - rvn) * n.y;
      }
      var outSp = Math.sqrt(firstBumper.outVx * firstBumper.outVx + firstBumper.outVy * firstBumper.outVy);
      analytic = {
        inSpeed: rnd(inSp, 1),
        inAngleDeg: rnd(Math.atan2(v.y, v.x) * 180 / Math.PI, 2),
        normalAngleDeg: rnd(Math.atan2(n.y, n.x) * 180 / Math.PI, 2),
        pureReflectAngleDeg: rnd(Math.atan2(rvy, rvx) * 180 / Math.PI, 2),
        expectedOutAngleDeg: rnd(Math.atan2(expVy, expVx) * 180 / Math.PI, 2),
        expectedOutSpeed: rnd(Math.sqrt(expVx * expVx + expVy * expVy), 1),
        actualOutSpeed: rnd(outSp, 1),
        actualOutAngleDeg: rnd(Math.atan2(firstBumper.outVy, firstBumper.outVx) * 180 / Math.PI, 2),
        angleErrorDeg: rnd(Math.abs(Math.atan2(expVy, expVx) - Math.atan2(firstBumper.outVy, firstBumper.outVx)) * 180 / Math.PI, 2),
        speedError: rnd(Math.abs(Math.sqrt(expVx * expVx + expVy * expVy) - outSp), 2)
      };
      firstBumper.inVx = rnd(firstBumper.inVx, 1); firstBumper.inVy = rnd(firstBumper.inVy, 1);
      firstBumper.outVx = rnd(firstBumper.outVx, 1); firstBumper.outVy = rnd(firstBumper.outVy, 1);
      firstBumper.nx = rnd(firstBumper.nx, 4); firstBumper.ny = rnd(firstBumper.ny, 4);
    }
    R.bumper = {
      firstHit: firstBumper,
      analytic: analytic,
      bumperHits: w.stats.bumperHits,
      minDistAfterHit: rnd(minDistAfter, 1),
      stuckInside: minDistAfter < 22 ? true : false,
      maxOverlapPx: rnd(maxOverlap, 2),
      outOfBounds: w.stats.outOfBounds,
      allFinite: allFinite
    };
  })();

  /* ---------- 3. 플리퍼 타격: 끝 / 중간 / 안쪽 ---------- */
  (function () {
    var out = [];
    var cases = [
      { name: 'inner(안쪽)', r: 12 },
      { name: 'mid(중간)', r: 35 },
      { name: 'tip(끝)', r: 66 }
    ];
    for (var c = 0; c < cases.length; c++) {
      var w = P.createWorld();
      var f = w.flippers[0]; // left
      var th = f.rest;
      var cxp = f.px + Math.cos(th) * cases[c].r;
      var cyp = f.py + Math.sin(th) * cases[c].r;
      var nx = Math.sin(th), ny = -Math.cos(th); // upper face normal
      var bx = cxp + nx * (P.FLIP_R + P.BALL_R + 0.5);
      var by = cyp + ny * (P.FLIP_R + P.BALL_R + 0.5);
      var b = P.spawnBall(w, bx, by, 0, 120);
      P.setFlipper(w, 'L', true);
      var hit = null;
      var maxSpeedAfter = 0, allFinite = true;
      runSteps(w, 36, function (i) {
        if (!finite(w)) allFinite = false;
        if (!hit) {
          for (var k = 0; k < w.events.length; k++) {
            if (w.events[k].type === 'flipper') { hit = w.events[k]; break; }
          }
        }
        if (hit && w.balls.length && i < 20) {
          var sp = speed(w.balls[0]);
          if (sp > maxSpeedAfter) maxSpeedAfter = sp;
        }
      });
      var after = w.balls.length ? w.balls[0] : null;
      out.push({
        name: cases[c].name,
        targetR: cases[c].r,
        hitAtR: hit ? rnd(hit.r, 1) : null,
        contactSurfaceSpeed: hit ? rnd(hit.surf, 1) : null,
        inSpeed: hit ? rnd(hit.inSpeed, 1) : null,
        outSpeed: hit ? rnd(hit.outSpeed, 1) : null,
        outVx: hit ? rnd(hit.vx, 1) : null,
        outVy: hit ? rnd(hit.vy, 1) : null,
        outAngleDeg: hit ? rnd(hit.outAngle, 1) : null,
        peakSpeedWithin20Steps: rnd(maxSpeedAfter, 1),
        finalSpeed: after ? rnd(speed(after), 1) : null,
        finalY: after ? rnd(after.y, 1) : null,
        hits: w.stats.flipperHits,
        allFinite: allFinite
      });
    }
    R.flipper = out;
  })();

  /* ---------- 4. 고속 충돌 터널링 ---------- */
  (function () {
    var w = P.createWorld();
    var b = P.spawnBall(w, 365, 648, 0, -2100);
    var segs = w.table.segments;
    function ccw(a, b, c) { return (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x); }
    function intersects(p1, p2, q1, q2) {
      var d1 = ccw(p1, p2, q1), d2 = ccw(p1, p2, q2), d3 = ccw(q1, q2, p1), d4 = ccw(q1, q2, p2);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    }
    var tunnels = 0, maxOverlap = 0, allFinite = true, maxSpeed = 0, minY = 999;
    var prev = { x: 365, y: 648 };
    var prevEventCount = 0;
    var firstStepSubsteps = null;
    var trace = [];
    var steps = 300; // 5 s
    for (var i = 0; i < steps; i++) {
      var beforeX = w.balls.length ? w.balls[0].x : prev.x;
      var beforeY = w.balls.length ? w.balls[0].y : prev.y;
      P.step(w, P.DT);
      if (i === 0) firstStepSubsteps = w.stats.lastSubsteps;
      if (!finite(w)) allFinite = false;
      var ov = P.measureMaxOverlap(w);
      if (ov > maxOverlap) maxOverlap = ov;
      var newEvents = w.events.slice(prevEventCount);
      if (w.balls.length) {
        var bb = w.balls[0];
        var sp = speed(bb);
        if (sp > maxSpeed) maxSpeed = sp;
        if (bb.y < minY) minY = bb.y;
        // crossed any wall segment between frame snapshots?
        for (var s = 0; s < segs.length; s++) {
          var seg = segs[s];
          if (intersects({ x: beforeX, y: beforeY }, { x: bb.x, y: bb.y },
                         { x: seg.ax, y: seg.ay }, { x: seg.bx, y: seg.by })) {
            // 교차 지점 근처에서 같은 스텝에 벽 충돌이 처리되었는지 확인
            var ix = null, iy = null;
            var p1 = { x: beforeX, y: beforeY }, p2 = { x: bb.x, y: bb.y };
            var q1 = { x: seg.ax, y: seg.ay }, q2 = { x: seg.bx, y: seg.by };
            var d1x = p2.x - p1.x, d1y = p2.y - p1.y, d2x = q2.x - q1.x, d2y = q2.y - q1.y;
            var den = d1x * d2y - d1y * d2x;
            if (Math.abs(den) > 1e-9) {
              var tt = ((q1.x - p1.x) * d2y - (q1.y - p1.y) * d2x) / den;
              ix = p1.x + d1x * tt; iy = p1.y + d1y * tt;
            }
            var resolved = false;
            for (var e = 0; e < newEvents.length; e++) {
              if (newEvents[e].type === 'wall' && ix != null) {
                var ddx = newEvents[e].x - ix, ddy = newEvents[e].y - iy;
                if (Math.sqrt(ddx * ddx + ddy * ddy) < 26) { resolved = true; break; }
              }
            }
            if (!resolved) tunnels++;
            break;
          }
        }
        if (i % 30 === 0 || i === steps - 1) {
          trace.push({ t: rnd((i + 1) / 60, 2), x: rnd(bb.x, 1), y: rnd(bb.y, 1), v: rnd(sp, 1) });
        }
      } else {
        if (i % 30 === 0) trace.push({ t: rnd((i + 1) / 60, 2), drained: true });
      }
      prevEventCount = w.events.length;
    }
    R.highSpeed = {
      initialSpeed: 2100,
      firstStepSubsteps: firstStepSubsteps,
      maxSpeedReached: rnd(maxSpeed, 1),
      maxSpeedCap: P.MAX_SPEED,
      wallHits: w.stats.wallHits,
      archHits: w.stats.archHits,
      bumperHits: w.stats.bumperHits,
      flipperHits: w.stats.flipperHits,
      drains: w.stats.drains,
      outOfBounds: w.stats.outOfBounds,
      tunnelsDetected: tunnels,
      maxOverlapPx: rnd(maxOverlap, 2),
      minY: rnd(minY, 1),
      allFinite: allFinite,
      trace: trace
    };
  })();

  /* ---------- 5. 연속 충돌 (범퍼 여러 개 연속) ---------- */
  (function () {
    var w = P.createWorld();
    // launch from upper-left, carom through bumpers
    var b = P.spawnBall(w, 130, 190, 40, 460);   // v1.8.0 곡선 테이블(범퍼 r18·좌표 이동)에 맞춘 연속 범퍼 진입 궤적
    var seq = [], prevEventCount = 0, maxOverlap = 0, allFinite = true, minSpeedSeen = 999;
    runSteps(w, 480, function (i) {
      if (!finite(w)) allFinite = false;
      var ov = P.measureMaxOverlap(w);
      if (ov > maxOverlap) maxOverlap = ov;
      for (var k = prevEventCount; k < w.events.length; k++) {
        var ev = w.events[k];
        if (ev.type === 'bumper') {
          seq.push({ t: rnd((i + 1) / 60, 2), bumper: w.table.bumpers[ev.idx].id, power: rnd(ev.power, 1) });
        }
      }
      prevEventCount = w.events.length;
      if (w.balls.length) {
        var sp = speed(w.balls[0]);
        if (sp < minSpeedSeen) minSpeedSeen = sp;
      }
    });
    var distinct = {};
    for (var s = 0; s < seq.length; s++) distinct[seq[s].bumper] = true;
    R.consecutive = {
      spawn: { x: 130, y: 190, vx: 40, vy: 460 },
      bumperSequence: seq,
      totalBumperHits: seq.length,
      distinctBumpers: Object.keys(distinct).length,
      wallHits: w.stats.wallHits,
      flipperHits: w.stats.flipperHits,
      drains: w.stats.drains,
      nudges: w.stats.nudges,
      maxOverlapPx: rnd(maxOverlap, 2),
      outOfBounds: w.stats.outOfBounds,
      allFinite: allFinite,
      ballsRemaining: w.balls.length
    };
  })();

  /* ---------- 6. 멀티볼 3개 안정성 + 연산 시간 ---------- */
  (function () {
    var w = P.createWorld();
    P.spawnBall(w, 110, 150, 220, 60);
    P.spawnBall(w, 180, 130, 20, 260);
    P.spawnBall(w, 250, 160, -220, 40);
    var maxOverlap = 0, allFinite = true, maxSpeed = 0;
    var t0 = Date.now();
    var steps = 600; // 10 s
    for (var i = 0; i < steps; i++) {
      P.step(w, P.DT);
      if (!finite(w)) allFinite = false;
      if (i % 10 === 0) {
        var ov = P.measureMaxOverlap(w);
        if (ov > maxOverlap) maxOverlap = ov;
      }
      if (w.balls.length) {
        for (var j = 0; j < w.balls.length; j++) {
          var sp = speed(w.balls[j]);
          if (sp > maxSpeed) maxSpeed = sp;
        }
      }
    }
    var elapsedMs = Date.now() - t0;
    R.multiBall = {
      stepsRun: steps,
      simulatedSeconds: 10,
      substepsTotal: w.stats.substeps,
      elapsedMsQuickjs: elapsedMs,
      msPerFixedStep: rnd(elapsedMs / steps, 3),
      msPerSimulatedSecond: rnd(elapsedMs / 10, 2),
      ballHits: w.stats.ballHits,
      bumperHits: w.stats.bumperHits,
      wallHits: w.stats.wallHits,
      flipperHits: w.stats.flipperHits,
      drains: w.stats.drains,
      ballsRemaining: w.balls.length,
      maxOverlapPx: rnd(maxOverlap, 2),
      maxSpeed: rnd(maxSpeed, 1),
      outOfBounds: w.stats.outOfBounds,
      allFinite: allFinite
    };
  })();

  /* ---------- 7. 공-공 충돌 ---------- */
  (function () {
    var w = P.createWorld();
    // place in free space (above bumper C, away from walls) moving toward each other
    var a = P.spawnBall(w, 140, 430, 320, 0);
    var b = P.spawnBall(w, 218, 430, -320, 0);
    var before = { ax: a.vx, bx: b.vx };
    var hit = null, vxA = null, vxB = null;
    var maxOverlap = 0;
    runSteps(w, 12, function (i) {
      var ov = P.measureMaxOverlap(w);
      if (ov > maxOverlap) maxOverlap = ov;
      for (var k = 0; k < w.events.length; k++) {
        if (w.events[k].type === 'ball' && !hit) {
          hit = { t: rnd((i + 1) / 60, 3), power: rnd(w.events[k].power, 1) };
          vxA = rnd(w.balls[0].vx, 1);
          vxB = rnd(w.balls[1].vx, 1);
        }
      }
    });
    R.ballBall = {
      beforeVx: before,
      hit: hit,
      afterVxA: vxA,
      afterVxB: vxB,
      expectedVxAfter: rnd(-320 * P.E_BALL, 1),
      ballHits: w.stats.ballHits,
      maxOverlapPx: rnd(maxOverlap, 2)
    };
  })();

  /* ---------- 8. 속도 상·하한 및 끼임(스턱) 탈출 ---------- */
  (function () {
    // (a) 최대 속도 상한
    var w1 = P.createWorld();
    var b1 = P.spawnBall(w1, 179, 430, 4000, 0);
    runSteps(w1, 1);
    var afterClamp = w1.balls.length ? speed(w1.balls[0]) : 0;

    // (b) 저속 정체 탈출: 플리퍼 사이 V자 홈에 공을 정지 상태로 놓음
    var w2 = P.createWorld();
    var b2 = P.spawnBall(w2, 179, 600, 0, 0);
    var nudgeAt = null, speedAt1s = null, speedAt2s = null;
    runSteps(w2, 300, function (i) {
      if (i === 59 && w2.balls.length) speedAt1s = rnd(speed(w2.balls[0]), 2);
      if (i === 119 && w2.balls.length) speedAt2s = rnd(speed(w2.balls[0]), 2);
      if (nudgeAt == null && w2.stats.nudges > 0) nudgeAt = rnd((i + 1) / 60, 2);
    });
    R.speedLimits = {
      clampInputSpeed: 4000,
      clampAfter1Step: rnd(afterClamp, 1),
      maxSpeedCap: P.MAX_SPEED,
      clamps: w1.stats.speedClamps,
      stallSpeedAt1s: speedAt1s,
      stallSpeedAt2s: speedAt2s,
      nudgeFirstAtSec: nudgeAt,
      nudges: w2.stats.nudges,
      stallFinalSpeed: w2.balls.length ? rnd(speed(w2.balls[0]), 1) : null,
      stallFinalPos: w2.balls.length ? { x: rnd(w2.balls[0].x, 1), y: rnd(w2.balls[0].y, 1) } : null
    };
  })();

  globalThis.__RESULTS = JSON.stringify(R);
})();
