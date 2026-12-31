(function(){
  var D=PinballV2Data, G=PinballGame, E=PinballEffects, R=PinballRewards, C=PinballCollision;
  var out={};
  // 1) route generation 2000 routes
  var bad={shop:0,event:0,elite:0,same:0,row0:0,total:0,types:{}};
  for (var t=0;t<2000;t++){
    var rng=R.makeRng(1000+t);
    var rt=D.generateRoute(rng, 1+t%3);
    bad.total++;
    if (D.countType(rt.rows,'shop')<1) bad.shop++;
    if (D.countType(rt.rows,'event')<1) bad.event++;
    if (D.countType(rt.rows,'elite')<1) bad.elite++;
    if (D.countType(rt.rows,'shop')>D.ROUTE.maxShopPerPhase) bad.shop+=1000;
    if (D.countType(rt.rows,'event')>D.ROUTE.maxEventPerPhase) bad.event+=1000;
    for (var r=0;r<5;r++){ if(rt.rows[r][0].type===rt.rows[r][1].type) bad.same++;
      for(var c=0;c<2;c++){ bad.types[rt.rows[r][c].type]=(bad.types[rt.rows[r][c].type]||0)+1; } }
    if (!['normal','elite'].includes(rt.rows[0][0].type) && !['normal','elite'].includes(rt.rows[0][1].type)) bad.row0++;
  }
  out.route=bad;

  // 2) full run walk-through with forced clears
  var run=G.newRun(777); G.beginRun(run);
  var log=[]; var guard=0;
  while (run.phase!=='victory' && guard++<200) {
    if (run.phase==='map') {
      if (run.seg<5) {
        var row=run.seg+1; var tp=G.routeRowType(run,row,0);
        G.startNode(run,tp);
      } else { G.startNode(run,'boss'); }
      log.push('map p'+run.phaseNo+' seg'+run.seg+' -> '+(run.nodeType)+' phase='+run.phase);
      continue;
    }
    if (run.phase==='playing') {
      // simulate: run a few steps to make sure world exists
      G.stepRun(run);
      // then force clear
      if (run.stageKind==='boss') run.bossHp=0; else run.score=run.goal;
      G.stepRun(run);
      log.push('  played '+run.stageKind+' -> phase '+run.phase+' score '+run.lastResult.score);
      continue;
    }
    if (run.phase==='clear') { G.advanceFromClear(run); log.push('  clear -> '+run.phase); continue; }
    if (run.phase==='reward') { G.chooseReward(run, run.rewardChoices[0]); log.push('  reward -> '+run.phase+' owned '+run.effects.owned.length); continue; }
    if (run.phase==='shop') {
      // buy what we can
      for (var s=0;s<4;s++) G.buyShopSlot(run,s);
      G.rerollShop(run);
      G.leaveShop(run); log.push('  shop -> '+run.phase+' cur '+run.currency); continue;
    }
    if (run.phase==='event') {
      G.chooseEvent(run,0); log.push('  event choose -> '+run.phase);
      if (run.phase==='reward') { G.chooseReward(run, run.rewardChoices[0]); log.push('    event card -> '+run.phase); }
      if (run.phase==='event') { G.finishEvent(run); log.push('  event finish -> '+run.phase); }
      continue;
    }
    log.push('UNEXPECTED phase '+run.phase); break;
  }
  out.walk={final:run.phase, phaseNo:run.phaseNo, seg:run.seg, currency:run.currency, owned:run.effects.owned.length, totalScore:run.totalScore, visited:run.visited.length, guard:guard, log:log.slice(0,80)};
  // 3) shop math
  var r2=G.newRun(9); G.beginRun(r2); r2.currency=30; G.startNode(r2,'shop');
  var shopLog=[]; shopLog.push(G.buyShopSlot(r2,0)); shopLog.push(G.buyShopSlot(r2,0)); shopLog.push(G.buyShopSlot(r2,1)); shopLog.push(G.buyShopSlot(r2,2)); shopLog.push(G.buyShopSlot(r2,3)); shopLog.push(G.rerollShop(r2)); shopLog.push(G.buyShopSlot(r2,0));
  out.shop={currency:r2.currency, balls:r2.ballsBonus, fg:r2.facilityGrowth, owned:r2.effects.owned.length, shopLog:shopLog};
  // 4) event actions
  var evRes=[];
  for (var ei=0; ei<D.EVENTS.length; ei++) {
    var ev=D.EVENTS[ei];
    for (var ci=0; ci<ev.choices.length; ci++) {
      var r3=G.newRun(100+ei*10+ci); G.beginRun(r3); r3.currency=10; G.startNode(r3,'event');
      r3.event.id=ev.id; r3.seenEvents={};
      var ok=G.chooseEvent(r3,ci);
      var rec={ev:ev.id,c:ci,ok:ok,phase:r3.phase,cur:r3.currency,ball:r3.ballsBonus,fgLv:[r3.facilityGrowth.bumper.lv,r3.facilityGrowth.target.lv,r3.facilityGrowth.sling.lv],res:(r3.event&&r3.event.result||'').slice(0,60), owned:r3.effects.owned.length};
      if (r3.phase==='reward') { G.chooseReward(r3, r3.rewardChoices[0]); rec.afterCard=r3.phase; rec.owned2=r3.effects.owned.length; G.finishEvent(r3); rec.afterFinish=r3.phase; }
      evRes.push(rec);
    }
  }
  out.events=evRes;
  // 5) boss hp + balls math
  out.boss=[1,2,3].map(function(p){return D.bossHpFor(p);});
  out.balls={base:G.ballsForRun(G.newRun(1))};
  return JSON.stringify(out);
})()
