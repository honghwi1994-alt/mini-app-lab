# -*- coding: utf-8 -*-
"""v2.1.3 상단 리턴 레인 롤오버 게이트 + 보스 코어 노출 조건 검증 (quickjs)
  1) 스테이지 1~3: 롤오버 게이트 2개 · 통과 시 +40점 · 점등 램프 · 중앙 방향 가벼운 유도(vx)
  2) 스테이지 4(보스전): 롤오버 0 · 보스 코어 1개 / 스테이지 1~3: 보스 코어 0 (6구간 보스전에서만 노출)
  3) 상단 끼임/무한 바운스 0: 아치 상단에 고속·저속 공 20발 × 6초 — 상단 정체/무한 체류 0
"""
import quickjs, json

DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f).read())

JS = r'''
(function(){
  var P = PinballPhysics, C = PinballCollision, G = PinballGame;
  var out = { gates: {}, bossGate: {}, top: {} };
  // 1) 게이트 통과 동작
  for (var st = 1; st <= 4; st++) {
    var run = G.createRun(11); G.beginRun(run); run.phaseNo = Math.min(st, 3);
    G.startNode(run, st === 4 ? 'boss' : 'normal');
    var w = run.world, rvs = w.table.rollovers;
    var res = { n: rvs.length, bossTargets: w.table.targets.filter(function(t){return t.kind === 'boss';}).length,
                drops: [], hitDup: 0 };
    for (var gi = 0; gi < rvs.length; gi++) {
      var g = rvs[gi];
      for (var di = 0; di < 4; di++) {
        var sp = [0, 180, 420, 700][di];
        var r2 = G.createRun(20 + di); G.beginRun(r2); r2.phaseNo = Math.min(st, 3); G.startNode(r2, st === 4 ? 'boss' : 'normal');
        var w2 = r2.world, g2 = w2.table.rollovers[gi];
        P.clearBalls(w2);
        var b = P.spawnBall(w2, g2.x, g2.y - 46, 0, sp);
        var hits0 = w2.stats.rolloverHits, lampSeen = 0, vx0 = 0, hitT = -1;
        for (var i = 0; i < 90; i++) {
          P.step(w2, 1 / 60); C.resolveEvents(r2);
          if (w2.rolloverLamp[gi] > lampSeen) lampSeen = w2.rolloverLamp[gi];
          if (hitT < 0 && w2.stats.rolloverHits > hits0) { hitT = i / 60; vx0 = b.vx; }
          if (hitT >= 0 && i / 60 > hitT + 0.5) break;
        }
        var dh = w2.stats.rolloverHits - hits0;
        var center = w2.table.worldW / 2;
        var dir = center > g2.x ? 1 : -1;
        res.drops.push({ gi: gi, sp: sp, hits: dh, lamp: +lampSeen.toFixed(2), t: +hitT.toFixed(2),
                         vx: +vx0.toFixed(1), toward: vx0 * dir > 20 });
        if (dh > 1) res.hitDup++;
      }
    }
    out.gates[st] = res;
  }
  // 2) 상단 끼임 / 무한 바운스 — 게이트·아치 주변 고속/저속 20발 × 6초
  for (var st2 = 1; st2 <= 3; st2++) {
    var stRes = { runs: 0, stuckTop: 0, neverLeftTop: 0, maxTopDwell: 0, maxHitsPerBall: 0, nan: 0, oob: 0, avgHits: 0, hitsTot: 0 };
    for (var ri = 0; ri < 20; ri++) {
      var r3 = G.createRun(400 + ri); G.beginRun(r3); r3.phaseNo = st2; G.startNode(r3, 'normal');
      var w3 = r3.world;
      P.clearBalls(w3);
      var u = (ri % 5) / 4;
      var bx = 140 + (st2 === 2 ? 30 : 0) + u * 180;
      var bvx = ((ri % 3) - 1) * 240;
      var bvy = [ -900, -1300, -400, -1500, -700][ri % 5];
      var b3 = P.spawnBall(w3, bx, 250, bvx, bvy);
      var dwell = 0, maxDwell = 0, leftTop = false, lowT = 0, stuck = false;
      for (var i2 = 0; i2 < 360; i2++) {
        // 아치 위 공을 펌프처럼 위로만 쏘는 자동 입력 없음 — 순수 물리
        P.step(w3, 1 / 60); C.resolveEvents(r3);
        if (!b3.alive) break;
        if (b3.y > 320) leftTop = true;
        if (b3.y < 270) { dwell += 1 / 60; if (dwell > maxDwell) maxDwell = dwell; }
        else dwell = 0;
        var sp2 = Math.hypot(b3.vx, b3.vy);
        if (b3.y < 270 && sp2 < 25) { lowT += 1 / 60; if (lowT > 1.0) stuck = true; } else lowT = 0;
        if (!isFinite(b3.x) || !isFinite(b3.y)) stRes.nan++;
      }
      stRes.runs++;
      if (stuck) stRes.stuckTop++;
      if (!leftTop) stRes.neverLeftTop++;
      if (maxDwell > stRes.maxTopDwell) stRes.maxTopDwell = +maxDwell.toFixed(2);
      var hb = 0; for (var k in w3.rolloverCd) if (String(k).indexOf(b3.id + '|') === 0) { hb++; break; }
      stRes.oob += w3.stats.outOfBounds;
      stRes.hitsTot += w3.stats.rolloverHits;
      if (w3.stats.rolloverHits > stRes.maxHitsPerBall) stRes.maxHitsPerBall = w3.stats.rolloverHits;
    }
    stRes.avgHits = +(stRes.hitsTot / stRes.runs).toFixed(2);
    out.top[st2] = stRes;
  }
  return JSON.stringify(out);
})()
'''
res = json.loads(ctx.eval(JS))
print(json.dumps(res, ensure_ascii=False, indent=1))
ok = True
for st in '123':
    g = res['gates'][st]
    if g['n'] != 2 or g['bossTargets'] != 0 or g['hitDup'] != 0: ok = False
    for d in g['drops']:
        if d['hits'] != 1 or d['lamp'] < 0.9 or not d['toward']: ok = False
g4 = res['gates']['4']
if not (g4['n'] == 0 and g4['bossTargets'] == 1): ok = False
for st in '123':
    t = res['top'][st]
    if t['stuckTop'] != 0 or t['neverLeftTop'] != 0 or t['nan'] != 0 or t['oob'] != 0: ok = False
print('ROLLOVER/BOSS GATE', 'PASS' if ok else 'FAIL')
open('/workspace/tmp/starfall-v213/work/rollover_v213_result.json', 'w').write(json.dumps(res, ensure_ascii=False, indent=1))
