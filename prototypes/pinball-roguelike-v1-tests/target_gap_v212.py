# -*- coding: utf-8 -*-
"""v2.1.1 타겟 간격 물리 통과 테스트 — 1↔2 / 2↔3 틈으로 직선 공이 실제로 지나가는지 (quickjs + physics.js).
   · offset: 틈 중심에서 좌우 world 단위 오프셋, speed: 아래로 주는 초기 vy (0=중력 낙하)
   · 각 stage 1..4, gap 2개 × offset 9개 × speed 4개 = 72발/스테이지 (총 288발)
   · 통과 판정: 공이 타겟 행을 지나는 동안 target 충돌 이벤트 0 + y 가 타겟 행 아래 도달
"""
import quickjs, json

DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js']:
    ctx.eval(open(DIR + f).read())

JS = r'''
(function(){
  var P = PinballPhysics, BR = P.BALL_R, DT = P.DT;
  var OFFS = [-8,-6,-4,-3,-2,-1,0,1,2,3,4,6,8];
  var SPEEDS = [0, 150, 300, 500, 800];
  var out = {};
  [1,2,3,4].forEach(function(st){
    var w = P.createWorld({ stage: st, kickback: true });
    var ts = w.table.targets.filter(function(t){ return (t.kind || 'target') === 'target'; });
    var res = { stage: st, worldW: +w.table.worldW.toFixed(2), ball_r: BR, targets: [], gaps: [] };
    ts.forEach(function(t){ res.targets.push({ num: t.num, id: t.id, x: +t.x.toFixed(1), y: t.y, r: t.r }); });
    for (var gi = 0; gi < ts.length - 1; gi++) {
      var a = ts[gi], b = ts[gi+1];
      var spacing = b.x - a.x, clearGap = spacing - 2 * a.r;
      var gcx = (a.x + b.x) / 2, gy = a.y;
      var corridor = clearGap - 2 * BR;             // 오프셋 절댓값이 이 반폭 안이면 물리적으로 통과 가능
      var g = { gap: (gi+1) + '<->' + (gi+2), spacing: +spacing.toFixed(2), clearGap: +clearGap.toFixed(2),
                corridorWidth: +corridor.toFixed(2), pass: 0, total: 0, hits: 0, byOffset: {},
                inPass: 0, inTotal: 0, outHit: 0, outTotal: 0 };
      for (var oi = 0; oi < OFFS.length; oi++) {
        var off = OFFS[oi]; g.byOffset[off] = { pass: 0, total: 0 };
        for (var si = 0; si < SPEEDS.length; si++) {
          var sp = SPEEDS[si];
          var w2 = P.createWorld({ stage: st, kickback: true });
          P.clearBalls(w2);
          var ball = P.spawnBall(w2, gcx + off, gy - 46, 0, sp);
          var hit = false, crossed = false;
          for (var i = 0; i < Math.ceil(2.5 / DT); i++) {
            P.step(w2, DT);
            for (var e = 0; e < w2.events.length; e++) {
              var ev = w2.events[e];
              if (ev.type === 'target' && ev.idx <= gi + 1) hit = true;
            }
            w2.events.length = 0;
            if (!ball.alive) break;
            if (ball.y > gy + a.r + BR + 6) { crossed = true; break; }
          }
          g.total++; g.byOffset[off].total++;
          var passed = crossed && !hit;
          if (passed) { g.pass++; g.byOffset[off].pass++; } else g.hits++;
          var inside = Math.abs(off) <= corridor / 2 - 0.5;
          if (inside) { g.inTotal++; if (passed) g.inPass++; }
          else { g.outTotal++; if (!passed) g.outHit++; }
        }
      }
      g.rate = +(g.pass / g.total).toFixed(3);
      g.inRate = g.inTotal ? +(g.inPass / g.inTotal).toFixed(3) : null;
      g.outHitRate = g.outTotal ? +(g.outHit / g.outTotal).toFixed(3) : null;
      res.gaps.push(g);
    }
    out[st] = res;
  });
  return JSON.stringify(out);
})()
'''
res = json.loads(ctx.eval(JS))
open('/workspace/tmp/starfall-v212/work/target_gap_result.json', 'w').write(json.dumps(res, ensure_ascii=False, indent=1))
for st in ['1', '2', '3', '4']:
    r = res[st]
    print('=== stage', st, 'worldW', r['worldW'], 'BALL_R', r['ball_r'], 'targets', [(t['x'], t['r']) for t in r['targets']])
    for g in r['gaps']:
        print('  gap', g['gap'], 'spacing', g['spacing'], 'clearGap', g['clearGap'], 'corridorWidth', g['corridorWidth'],
              'inside-pass %d/%d (%.1f%%)' % (g['inPass'], g['inTotal'], 100 * g['inRate']),
              'outside-hit %d/%d' % (g['outHit'], g['outTotal']))
        print('   byOffset:', {k: '%d/%d' % (v['pass'], v['total']) for k, v in g['byOffset'].items()})
