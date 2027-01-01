# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.5 물리 안전 시뮬 (quickjs)
   · normal/elite 스테이지별 × N런: 끼임/NaN/OOB/겹침/드레인(좌/우)/우측 직행 드레인/클리어
   · 약한 톡 발사 N회: 게이트 위 정체 0
   · usage: python3 sim_v215.py [n] [label] [mode]   mode=all|normal|elite|boss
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
  var N=opts.n||30;
  var jobs=opts.jobs||[];   // [{st:1..4, kind:'normal'|'elite'|'boss'}]
  var out={};
  for(var ji=0; ji<jobs.length; ji++){
    var job=jobs[ji], st=job.st, kind=job.kind;
    var key=kind+st;
    var stats={runs:N,kind:kind,stage:st,stuck:0,nan:0,oob:0,ovMax:0,drains:0,drainL:0,drainR:0,directR:0,flipR:0,clears:0,fails:0,timeouts:0,outlaneL:0,stardust:0,stardustDup:0,stardustRight:0};
    for(var ri=0; ri<N; ri++){
      var rng=R.makeRng(700000+st*1000+ri*17+(kind==='elite'?500:0));
      var run=G.createRun(4000+ri);
      G.beginRun(run);
      if (kind==='boss') { run.phaseNo = 1 + (ri % 3); G.startNode(run,'boss'); }
      else { run.phaseNo = st; G.startNode(run,kind); }
      var picks=[ids[Math.floor(rng()*ids.length)], ids[Math.floor(rng()*ids.length)]];
      for (var pi=0; pi<picks.length; pi++) E.addEffect(run.effects, picks[pi]);
      E.resetForGame(run);
      var w=run.world;
      var b=w.balls[0]; if(!b) continue;
      b.vy=-(950+rng()*1150); b.vx=(rng()*2-1)*6; w.everLaunched=true;
      var hold={L:0,R:0}, cool={L:0,R:0}, stillT=0, wasNaN=false, lastX=b.x, lastY=b.y, launchCd=0;
      var cx=(w.flippers[0].px+w.flippers[1].px)/2;
      var lastFlip={}, dustBallIds={};
      var steps=0, drainLog=[];
      for(var i=0;i<60*50 && run.phase==='playing';i++){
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
            var isR = bx > 200 * (w.table.sx || 1);
            drainLog.push({x:bx, right:isR, direct: isR && !(ls!=null && run.time-ls<1.2), t:run.time});
          }
        }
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
      stats.maxChain=Math.max(stats.maxChain||0, run.maxChainDepth||0);
      stats.maxBalls=Math.max(stats.maxBalls||0, run.maxBallsSeen||0);
      stats.hpConv=(stats.hpConv||0)+(run.bossHpConverted||0);
      stats.vSupp=(stats.vSupp||0)+(run.bossVHitSuppressed||0)+(run.suppressedVirtual||0);
      stats.mbAct=(stats.mbAct||0)+(run.multiballActivations||0);
      if(wasNaN) stats.nan++;
      if(run.phase==='clear') stats.clears++; else if(run.phase==='gameover') stats.fails++; else stats.timeouts++;
      for(var di=0; di<drainLog.length; di++){ var dl=drainLog[di]; if(dl.right){stats.drainR++; if(dl.direct) stats.directR++; else stats.flipR++;} else stats.drainL++; }
    }
    stats.ovMax=+stats.ovMax.toFixed(2);
    stats.maxChain=stats.maxChain||0; stats.maxBalls=stats.maxBalls||0; stats.hpConv=stats.hpConv||0; stats.vSupp=stats.vSupp||0; stats.mbAct=stats.mbAct||0;
    stats.directRrate = stats.drains ? +(stats.directR/stats.drains).toFixed(3) : 0;
    stats.rightRate = stats.drains ? +(stats.drainR/stats.drains).toFixed(3) : 0;
    out[key]=stats;
  }
  return JSON.stringify(out);
})
'''

n = int(sys.argv[1]) if len(sys.argv) > 1 else 30
label = sys.argv[2] if len(sys.argv) > 2 else 'run'
mode = sys.argv[3] if len(sys.argv) > 3 else 'all'
if mode == 'normal':
    jobs = [{'st':1,'kind':'normal'},{'st':2,'kind':'normal'},{'st':3,'kind':'normal'},{'st':4,'kind':'boss'}]
elif mode == 'elite':
    jobs = [{'st':1,'kind':'elite'},{'st':2,'kind':'elite'},{'st':3,'kind':'elite'}]
elif mode == 'boss':
    jobs = [{'st':4,'kind':'boss'}]
else:
    jobs = [{'st':1,'kind':'normal'},{'st':2,'kind':'normal'},{'st':3,'kind':'normal'},
            {'st':1,'kind':'elite'},{'st':2,'kind':'elite'},{'st':3,'kind':'elite'},
            {'st':4,'kind':'boss'}]
t0 = time.time()
r1 = ctx.eval('(' + SIM + ')({n:%d, jobs:%s})' % (n, json.dumps(jobs)))
res = json.loads(r1)
open('/workspace/tmp/starfall-v215/work/sim_%s.json' % label, 'w').write(json.dumps(res, ensure_ascii=False, indent=1))
for k, v in res.items():
    print('%-8s clear %2d/%d  fail %d  timeout %d  drains %3d (L%d/R%d) directR %d (%.1f%%)  stuck %d nan %d oob %d ov %.2f  chain<=%d balls<=%d hpConv %d vSupp %d mb %d' % (
        k, v['clears'], v['runs'], v['fails'], v['timeouts'], v['drains'], v['drainL'], v['drainR'], v['directR'], 100*v['directR']/max(1,v['drains']), v['stuck'], v['nan'], v['oob'], v['ovMax'], v['maxChain'], v['maxBalls'], v['hpConv'], v['vSupp'], v['mbAct']))
print('elapsed %.1fs' % (time.time() - t0))
