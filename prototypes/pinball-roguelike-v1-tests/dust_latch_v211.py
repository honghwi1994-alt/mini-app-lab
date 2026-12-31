# -*- coding: utf-8 -*-
"""v2.1.1 왼쪽 아웃레인 별가루 +1 래치 직접 검증 (quickjs)
   - 같은 공이 왼쪽 아웃레인 enter 를 여러 번 지나도 지급 1회 (중복 0)
   - 오른쪽 아웃레인 enter 에는 지급 0
   - 공이 바뀌면(ballId 다름) 1회 더 지급
"""
import quickjs, json
DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f).read())
JS = r'''
(function(){
  var C = PinballCollision, G = PinballGame, out = {};
  for (var st = 1; st <= 4; st++) {
    var run = G.createRun(777 + st); G.beginRun(run);
    if (st >= 4) { run.phaseNo = 1; G.startNode(run, 'boss'); } else { run.phaseNo = st; G.startNode(run, 'normal'); }
    var w = run.world;
    function fire(side, ballId, times) {
      for (var i = 0; i < times; i++) {
        w.events.push({ type: 'sensor', sensorId: 'outlaneL', kind: 'outlane', side: side, phase: 'enter', ballId: ballId, x: 20, y: 610, vy: 200 });
        C.resolveEvents(run);
      }
    }
    var b0 = (run.starDustTotal || 0), c0 = run.currency;
    fire('L', 1, 4);            // 같은 공 4회 → 1회만
    var afterL4 = run.starDustTotal || 0;
    fire('R', 2, 4);            // 오른쪽 4회 → 0회
    var afterR = run.starDustTotal || 0;
    fire('L', 3, 1);            // 다른 공 1회 → 1회 더
    var afterL3 = run.starDustTotal || 0;
    out[st] = { dup: (afterL4 - b0) - 1, rightGiven: afterR - afterL4, newBallGiven: afterL3 - afterR,
                total: afterL3, currencyGain: run.currency - c0, latchKeys: Object.keys(run.dustLatch || {}).length };
  }
  return JSON.stringify(out);
})()
'''
res = json.loads(ctx.eval(JS))
print(json.dumps(res, ensure_ascii=False, indent=1))
open('/workspace/tmp/starfall-v211/work/dust_latch_result.json', 'w').write(json.dumps(res, ensure_ascii=False, indent=1))
ok = all(v['dup'] == 0 and v['rightGiven'] == 0 and v['newBallGiven'] == 1 for v in res.values())
print('DUST LATCH', 'PASS' if ok else 'FAIL')
