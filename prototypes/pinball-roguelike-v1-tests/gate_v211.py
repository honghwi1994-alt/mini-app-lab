import quickjs, time
DIR='/workspace/mini-apps/pinball-roguelike/'
def load(physics_path):
    ctx=quickjs.Context()
    ctx.eval(open(DIR+'v2data.js').read())
    ctx.eval(open(physics_path).read())
    for f in ['collision.js','effects.js','synergy.js','rewards.js','game.js']: ctx.eval(open(DIR+f).read())
    return ctx
JS_UNIT=r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={};
  for (var st=1; st<=4; st++){
    var r={earlyCloseUnit:0, pocketOpened:0, pocketRuns:20};
    // a) 옛 임계점(dx-18)에서 게이트가 조기 폐쇄되는지
    var run=G.createRun(11); G.beginRun(run);
    if (st>=4){ run.phaseNo=1; G.startNode(run,'boss'); } else { run.phaseNo=st; G.startNode(run,'normal'); }
    var w=run.world, ln=w.table.lane, g=w.table.gate, b=w.balls[0];
    b.x=ln.x; b.y=ln.laneArmY+8; b.vx=0; b.vy=-100; G.stepRun(run);
    b.x=ln.dividerX-18; b.y=g.ay+4; b.vx=-30; b.vy=0;
    for (var i=0;i<10;i++) G.stepRun(run);
    r.earlyCloseUnit = g.open ? 0 : 1;
    // b) 게이트 위에 걸친 공: 닫힌 게이트 왼쪽 끝 위에 놓고 0.35초 뒤 강제 개방되는지
    for (var k=0;k<r.pocketRuns;k++){
      var run2=G.createRun(200+k); G.beginRun(run2);
      if (st>=4){ run2.phaseNo=1; G.startNode(run2,'boss'); } else { run2.phaseNo=st; G.startNode(run2,'normal'); }
      var w2=run2.world, g2=w2.table.gate, ln2=w2.table.lane, b2=w2.balls[0];
      g2.open=false;
      b2.x=ln2.dividerX+6; b2.y=Math.min(g2.ay,g2.by)-8; b2.vx=0; b2.vy=0; b2.still=0;   // 닫힌 게이트 위(레인 쪽)에 걸친 공
      var opened=false, ok=false;
      for (var j=0;j<120 && run2.phase==='playing'; j++){
        G.stepRun(run2);
        if (g2.open) opened=true;
        if (opened && P.getLaneBall(w2)) { ok=true; break; }     // 강제 개방 후 레인 바닥으로 돌아와 재발사 가능
      }
      if (ok) r.pocketOpened++;
    }
    out[st]=r;
  }
  return JSON.stringify(out);
})()
'''
JS_SWEEP=r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={};
  for (var st=1; st<=4; st++){
    var r={runs:0, earlyClose:0, gateStuck:0, returned:0, intoField:0, oob:0};
    for (var p=780; p<=1150; p+=20){
      for (var rep=0; rep<3; rep++){
        r.runs++;
        var run=G.createRun(9000+st*77+rep); G.beginRun(run);
        if (st>=4){ run.phaseNo=1; G.startNode(run,'boss'); } else { run.phaseNo=st; G.startNode(run,'normal'); }
        var w=run.world, ln=w.table.lane, g=w.table.gate;
        P.firePlunger(w, p); var b0=w.balls[0]; b0.vx=(rep-1)*5; w.everLaunched=true;
        var stuckT=0, maxT=0, t=0, early=0, prevOpen=true;
        for (var i=0;i<Math.ceil(8/P.DT) && run.phase==='playing'; i++){
          G.stepRun(run); t+=P.DT;
          var b=w.balls[0]; if(!b) break;
          if (prevOpen && !g.open) { if (b.x > ln.dividerX - 28) early=1; }
          prevOpen = g.open;
          var inLane = b.x>ln.dividerX && b.y>ln.restY-40;
          var zone = (!inLane) && b.x>ln.dividerX-32 && b.x<ln.dividerX+8 && b.y<g.ay+24 && b.y>g.by-26;
          var sp=Math.hypot(b.vx,b.vy);
          if (zone && sp<70 && !g.open){ stuckT+=P.DT; if(stuckT>maxT) maxT=stuckT; } else if(!zone || g.open) stuckT=0;
          if (inLane && t>2 && sp<60) break;
        }
        if (early) r.earlyClose++;
        if (maxT>0.7) r.gateStuck++;
        var w2=run.world; if(w2) r.oob+=w2.stats.outOfBounds;
        var b2=w2&&w2.balls[0]; var inLane2=b2&&(b2.x>ln.dividerX&&b2.y>ln.restY-40);
        if (b2 && !inLane2) r.intoField++; else if (b2) r.returned++;
      }
    }
    out[st]=r;
  }
  return JSON.stringify(out);
})()
'''
t0=time.time()
for label,pp in [('v2.0_base','/workspace/tmp/starfall-v211/base-app/physics.js'),('v2.1_fixed','/workspace/mini-apps/pinball-roguelike/physics.js')]:
    ctx=load(pp); print('==',label); print(' unit', ctx.eval(JS_UNIT)); print(' sweep', ctx.eval(JS_SWEEP))
print('elapsed', round(time.time()-t0,1))
