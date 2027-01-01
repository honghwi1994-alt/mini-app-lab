# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1 물리 안전 시뮬 (quickjs)
   · Stage 1/2/3/Boss × N런: 끼임/NaN/OOB/겹침/드레인(좌/우)/우측 직행 드레인/클리어
   · 약한 톡 발사 N회: 게이트 위 정체 0
   · 왼쪽 아웃레인 별가루 +1 래치: outlaneL 진입 공당 지급 ≤1, 오른쪽 지급 0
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
  for(var si=0; si<stages.length; si++){
    var st=stages[si];
    var stats={runs:N,stuck:0,nan:0,oob:0,ovMax:0,drains:0,drainL:0,drainR:0,directR:0,flipR:0,clears:0,fails:0,timeouts:0,outlaneL:0,stardust:0,stardustDup:0,stardustRight:0,trig:{}};
    for(var ri=0; ri<N; ri++){
      var rng=R.makeRng(700000+st*1000+ri*17);
      var run=G.createRun(4000+ri);
      G.beginRun(run);
      if (st>=4) { run.phaseNo = 1 + (ri % 3); G.startNode(run,'boss'); }
      else { run.phaseNo = st; G.startNode(run,'normal'); }
      var picks=[ids[Math.floor(rng()*ids.length)], ids[Math.floor(rng()*ids.length)]];
      for (var pi=0; pi<picks.length; pi++) E.addEffect(run.effects, picks[pi]);
      E.resetForGame(run);
      var w=run.world;
      var b=w.balls[0]; if(!b) continue;
      b.vy=-(950+rng()*1150); b.vx=(rng()*2-1)*6; w.everLaunched=true;
      var hold={L:0,R:0}, cool={L:0,R:0}, stillT=0, wasNaN=false, lastX=b.x, lastY=b.y, launchCd=0;
      var cx=(w.flippers[0].px+w.flippers[1].px)/2;
      var lastFlip={}, lastHit=null, dustSeen={}, dustBallIds={};
      var steps=0, drainLog=[];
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
        var fl0=run.flashes.length;
        G.stepRun(run);
        for(var fi=fl0; fi<run.flashes.length; fi++){
          var fk=run.flashes[fi];
          if(fk.kind==='flipper'){ var lh=w.stats.lastFlipperHit; if(lh&&lh.ballId!=null) lastFlip[lh.ballId]=run.time; }
          if(fk.kind==='drain'){
            var bx=fk.x!=null?fk.x:0, ls=lastFlip[fk.ballId];
            var isR = bx > 200 * (w.table.sx || 1);   // v2.1.1: 월드 가로 배율 보정(원 중심 경계 = 200*sx)
            drainLog.push({x:bx, right:isR, direct: isR && !(ls!=null && run.time-ls<1.2), t:run.time});
          }
        }
        // stardust latch checks (if run has any stardust counters)
        if (run.starDustBalls) { for (var did in run.starDustBalls) { var cnt=run.starDustBalls[did]; if(!dustBallIds[did]) dustBallIds[did]=cnt; if(cnt>1) stats.stardustDup++; } }
        for(var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if(!isFinite(bq.x)||!isFinite(bq.y)||!isFinite(bq.vx)||!isFinite(bq.vy)) wasNaN=true; }
        if(i%6===0){ var ov=P.measureMaxOverlap(w); if(ov>stats.ovMax) stats.ovMax=ov; }
        var b0=w.balls[0];
        if(b0){
          var lane=b0.x>w.table.lane.dividerX&&b0.y>w.table.lane.restY-40;
          var sp=Math.hypot(b0.vx,b0.vy)+Math.hypot(b0.x-lastX,b0.y-lastY)*60;
          if(!lane&&sp<22) stillT+=P.DT; else stillT=0;
          if(stillT>4){ stats.stuck++; stillT=0; }
          lastX=b0.x; lastY=b0.y;
        }
      }
      stats.drains+=w.stats.drains; stats.oob+=w.stats.outOfBounds;
      if(wasNaN) stats.nan++;
      if(run.phase==='clear') stats.clears++; else if(run.phase==='gameover') stats.fails++; else stats.timeouts++;
      for(var di=0; di<drainLog.length; di++){ var dl=drainLog[di]; if(dl.right){stats.drainR++; if(dl.direct) stats.directR++; else stats.flipR++;} else stats.drainL++; }
      if (run.kickbackStats) stats.outlaneL += run.kickbackStats.outlaneEntries||0;
      if (run.starDustTotal != null) stats.stardust += run.starDustTotal;
      if (run.rightDustGiven != null) stats.stardustRight += run.rightDustGiven;
    }
    stats.ovMax=+stats.ovMax.toFixed(2);
    stats.directRrate = stats.drains ? +(stats.directR/stats.drains).toFixed(3) : 0;
    stats.rightRate = stats.drains ? +(stats.drainR/stats.drains).toFixed(3) : 0;
    out[st]=stats;
  }
  return JSON.stringify(out);
})
'''

WEAK = r'''
(function(opts){
  var P=PinballPhysics, G=PinballGame;
  var N=opts.n||30, out={};
  for (var st=1; st<=4; st++){
    var res={runs:N, stuckOnGate:0, returnsToLane:0, entersField:0, nan:0, oob:0, samples:[]};
    for (var ri=0; ri<N; ri++){
      var run=G.createRun(9000+ri); G.beginRun(run);
      if (st>=4) { run.phaseNo = 1+(ri%3); G.startNode(run,'boss'); } else { run.phaseNo=st; G.startNode(run,'normal'); }
      var w=run.world; var ln=w.table.lane, g=w.table.gate;
      // 톡 발사: 임계점 못 넘는 약한 파워 (300~800)
      var power = 300 + (ri % 10) * 55;
      P.firePlunger(w, power); w.everLaunched=true;
      var stuckT=0, maxStuckT=0, t=0, returned=false;
      for (var i=0; i<Math.ceil(6/P.DT) && run.phase==='playing'; i++){
        G.stepRun(run); t+=P.DT;
        var b=w.balls[0]; if(!b) break;
        if (t<0.4) continue;
        var inLane = b.x>ln.dividerX && b.y>ln.restY-40;
        var inGateZone = (!inLane) && b.x>ln.dividerX-32 && b.x<ln.dividerX+8 && b.y<g.ay+24 && b.y>g.by-26;
        var sp=Math.hypot(b.vx,b.vy);
        if (inGateZone && sp<60){ stuckT+=P.DT; if(stuckT>maxStuckT) maxStuckT=stuckT; } else if(!inGateZone) stuckT=0;
        if (inLane && t>1.2 && sp<60) returned=true;
      }
      if (maxStuckT>0.8) { res.stuckOnGate++; if(res.samples.length<4) res.samples.push({ri:ri,power:power,maxStuckT:+maxStuckT.toFixed(2)}); }
      if (returned) res.returnsToLane++;
      var w2=run.world;
      if (w2) { res.oob += w2.stats.outOfBounds; }
      var b2=w2&&w2.balls[0]; if(b2 && (!isFinite(b2.x)||!isFinite(b2.y))) res.nan++;
    }
    out[st]=res;
  }
  return JSON.stringify(out);
})
'''

t0=time.time()
r1=ctx.eval('('+SIM+')({n:%d, stages:%s})' % (int(sys.argv[1]) if len(sys.argv)>1 else 30, sys.argv[2] if len(sys.argv)>2 else '[1,2,3,4]'))
r2=ctx.eval('('+WEAK+')({n:%d})' % (int(sys.argv[3]) if len(sys.argv)>3 else 30))
tag = sys.argv[4] if len(sys.argv)>4 else 'run'
open('/workspace/tmp/starfall-v212/work/sim_v212_%s.json'%tag,'w').write(json.dumps({'runs':json.loads(r1),'weak':json.loads(r2)},ensure_ascii=False,indent=1))
print('RUNS', r1); print('WEAK', r2); print('elapsed %.1fs'%(time.time()-t0))
