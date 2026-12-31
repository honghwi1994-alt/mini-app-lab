# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.0 물리 안전 시뮬 — Stage 1 / 2 / 3 / Boss(4) × 30런 = 120런 (quickjs)
   검사: 끼임(stuck 0) · 터널링(oob 0) · NaN 0 · 겹침 max · 보스 피격 · N08/R21/S11/R19/L27 발동
"""
import quickjs, sys, json, time

DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f).read())

SIM = r'''
(function(opts){
  var P=PinballPhysics, C=PinballCollision, E=PinballEffects, G=PinballGame, D=PinballV2Data, R=PinballRewards;
  var ids=E.EFFECTS.map(function(d){return d.id;});
  var N=opts.n||30, MAX=60*50, stages=opts.stages||[1,2,3,4];
  var out={};
  var trigKeys=['N08','R21','S11','R19','L27'];
  for(var si=0; si<stages.length; si++){
    var st=stages[si];
    var stats={runs:N,stuck:0,nan:0,oob:0,ovMax:0,drains:0,steps:0,bossHit:0,clears:0,fails:0,timeouts:0,trig:{},fired:{},stuckAt:[]};
    for(var k=0;k<trigKeys.length;k++) stats.trig[trigKeys[k]]=0;
    for(var ri=0; ri<N; ri++){
      var rng=R.makeRng(700000+st*1000+ri*17);
      var run=G.createRun(4000+ri);
      G.beginRun(run);
      if (st>=4) {
        run.phaseNo = 1 + (ri % 3);           // 보스 HP 60 / 100 / 140 순환
        G.startNode(run,'boss');
      } else {
        run.phaseNo = st;
        G.startNode(run,'normal');
      }
      // 보유 이펙트 2장 (무작위) — 트리거 발동 확인용
      var picks=[ids[Math.floor(rng()*ids.length)], ids[Math.floor(rng()*ids.length)]];
      for (var pi=0; pi<picks.length; pi++) E.addEffect(run.effects, picks[pi]);
      E.resetForGame(run);
      var w=run.world;
      var b=w.balls[0]; if(!b) continue;
      b.vy=-(950+rng()*1150); b.vx=(rng()*2-1)*6;
      var hold={L:0,R:0}, cool={L:0,R:0}, stillT=0, wasNaN=false, runBoss=false, lastX=b.x, lastY=b.y, launchCd=0;
      var cx=(w.flippers[0].px+w.flippers[1].px)/2;
      var steps=0;
      for(var i=0;i<MAX && run.phase==='playing';i++){
        steps++;
        for(var s2=0;s2<2;s2++){
          var side=s2===0?'L':'R';
          var f=w.flippers[s2];
          if(hold[side]>0){hold[side]--; if(hold[side]===0) P.setFlipper(w,side,false);}
          if(cool[side]>0) cool[side]--;
          var bb=w.balls[0];
          if(bb&&hold[side]===0&&cool[side]===0){
            var onSide= side==='L' ? bb.x<cx : bb.x>cx;
            if(onSide&&bb.vy>0&&bb.y>f.py-95&&bb.y<f.py+2){
              var tx=f.px+Math.cos(f.rest)*f.len, ty=f.py+Math.sin(f.rest)*f.len;
              var cp=P.closestOnSegment(bb.x,bb.y,f.px,f.py,tx,ty);
              if(Math.hypot(bb.x-cp.x,bb.y-cp.y)<P.BALL_R+f.r+26){ P.setFlipper(w,side,true); hold[side]=11; cool[side]=20; }
            }
          }
        }
        var lb=P.getLaneBall(w);
        if(lb && Math.abs(lb.vy)<40 && Math.abs(lb.vx)<40 && lb.y>w.table.lane.restY-25){
          launchCd--;
          if(launchCd<=0){ lb.vy=-(950+rng()*1150); lb.vx=(rng()*2-1)*6; launchCd=45; }
        } else launchCd=30;
        G.stepRun(run);
        for(var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if(!isFinite(bq.x)||!isFinite(bq.y)||!isFinite(bq.vx)||!isFinite(bq.vy)) wasNaN=true; }
        var fls=run.flashes; for(var fi=0;fi<fls.length;fi++) if(fls[fi].kind==='bossHit') runBoss=true; fls.length=0;
        if(i%6===0){ var ov=P.measureMaxOverlap(w); if(ov>stats.ovMax) stats.ovMax=ov; }
        var b0=w.balls[0];
        if(b0){
          var lane=b0.x>w.table.lane.dividerX&&b0.y>w.table.lane.restY-40;
          var sp=Math.hypot(b0.vx,b0.vy)+Math.hypot(b0.x-lastX,b0.y-lastY)*60;
          if(!lane&&sp<22) stillT+=P.DT; else stillT=0;
          if(stillT>4){ stats.stuck++; stillT=0; if(stats.stuckAt.length<5) stats.stuckAt.push([ri, +b0.x.toFixed(1), +b0.y.toFixed(1)]); }
          lastX=b0.x; lastY=b0.y;
        }
      }
      stats.steps+=steps;
      stats.drains+=w.stats.drains; stats.oob+=w.stats.outOfBounds;
      if(wasNaN) stats.nan++;
      if(runBoss) stats.bossHit++;
      if(run.phase==='clear'){ stats.clears++; }
      else if (run.phase==='gameover'){ stats.fails++; }
      else { stats.timeouts++; }
      for(var tk=0;tk<trigKeys.length;tk++) if((run.effectTotals[trigKeys[tk]]||0)>0) stats.trig[trigKeys[tk]]++;
      for(var di2=0;di2<ids.length;di2++) if((run.effectTotals[ids[di2]]||0)>0) stats.fired[ids[di2]]=(stats.fired[ids[di2]]||0)+1;
    }
    stats.ovMax=+stats.ovMax.toFixed(2);
    out[st]=stats;
  }
  return JSON.stringify(out);
})
'''

t0 = time.time()
res = ctx.eval('(' + SIM + ')({n:%d, stages:%s})' % (int(sys.argv[1]) if len(sys.argv) > 1 else 30, sys.argv[2] if len(sys.argv) > 2 else '[1,2,3,4]'))
print(res)
print('elapsed %.1fs' % (time.time() - t0))
open('/workspace/tmp/starfall-v20/sim120_v2_result.json', 'w').write(res)
