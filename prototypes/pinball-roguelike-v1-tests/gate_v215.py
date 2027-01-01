# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.5 단위·회귀 검증 (quickjs + 정적)
  §1 하단 마이크로 바 (반투명 pointer-events:none · 칩2+도감 · 3상태 CSS · 색점 점멸)
  §2 기물 간격 확대(C↔T2) · 우측 아웃레인 16.0/22.0 · 보스 팝업 분리(-HP 보스 위 / +점수 좌우 바깥)
  §3 정예 목표 상향 · 가상 타격 카운터 0 · depth<=3 · 멀티볼 재분열 금지/캡 · 판정 범위 · 보스 점수→HP 환산·다단히트 캡
  §4 17종 문구·범위·규칙 1:1 + minicards 라벨
  v2.1.5 추가: LV.1/2/3 배지(3칸 핍 제거) · LV UP! 0.7s 팝업
"""
import quickjs, json, re, os, sys

DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f).read())

checks = []
def chk(name, cond, detail=None):
    checks.append({'name': name, 'pass': bool(cond), 'detail': detail})
    if not cond:
        print('  FAIL', name, json.dumps(detail, ensure_ascii=False)[:600] if detail is not None else '')

JS = r'''
(function(){
  var P=PinballPhysics, C=PinballCollision, E=PinballEffects, G=PinballGame, D=PinballV2Data, R=PinballRewards;
  var out={};
  // ---- §2 geometry ----
  out.geo={};
  for (var st=1; st<=4; st++){
    var kind = st===4 ? 'boss' : 'normal';
    var w=P.createWorld({stage:st, kind:kind, kickback:true});
    var tt=w.table.targets.filter(function(x){return (x.kind||'target')==='target';});
    var c=w.table.bumpers[2], t2=tt[1];
    out.geo[st]={ by:w.table.bumpers.map(function(b){return +b.y.toFixed(1);}), bx:w.table.bumpers.map(function(b){return +b.x.toFixed(1);}), br:w.table.bumpers.map(function(b){return +b.r.toFixed(1);}),
      ty:tt.map(function(x){return x.y;}), tx:tt.map(function(x){return +x.x.toFixed(1);}),
      cT2: +((t2.y - t2.r) - (c.y + c.r)).toFixed(1),
      gaps: tt.slice(1).map(function(x,i){return +(x.x - tt[i].x - 2*x.r).toFixed(1);}),
      rollovers:(w.table.rollovers||[]).length, ww:+w.table.worldW.toFixed(2) };
  }
  // ---- outlane gap/drop ----
  out.out={}; var WALL={1:352.0,2:355.3,3:353.3};
  for (var st2=1; st2<=3; st2++){
    var wn=P.createWorld({stage:st2,kind:'normal',kickback:true}), we=P.createWorld({stage:st2,kind:'elite',kickback:true});
    function rp(w){var p=null;for(var i=0;i<w.table.posts.length;i++){if(!p||w.table.posts[i].x>p.x)p=w.table.posts[i];}return p;}
    var pn=rp(wn), pe=rp(we), wall=WALL[st2]*P.STAGE_TABLES[st2].sx;
    var r={gn:+(wall-(pn.x+pn.r)).toFixed(2), ge:+(wall-(pe.x+pe.r)).toFixed(2), normalPass:0, elitePass:0};
    for(var tr=0; tr<8; tr++){
      for(var mi=0; mi<2; mi++){
        var w= mi===0 ? P.createWorld({stage:st2,kind:'normal',kickback:true}) : P.createWorld({stage:st2,kind:'elite',kickback:true});
        var post=rp(w), wl=WALL[st2]*P.STAGE_TABLES[st2].sx, gx=(post.x+post.r+wl)/2;
        P.clearBalls(w); var b=P.spawnBall(w,gx,post.y-12,0,160); var passed=false;
        for(var i2=0;i2<150;i2++){P.step(w,1/60); if(!b.alive)break; if(b.y>post.y+28&&b.x>post.x-4){passed=true;break;}}
        if(mi===0&&passed)r.normalPass++; if(mi===1&&passed)r.elitePass++;
      }
    }
    out.out[st2]=r;
  }
  // ---- §3 goals / tune ----
  out.goals = D.PHASES.map(function(p){return {n:p.goalNormal,e:p.goalElite};});
  out.tune={armor:C.TUNE.eliteArmorDestroy, step:C.TUNE.eliteSeqStep, complete:C.TUNE.eliteSeqComplete,
    bossScoreToHp:C.TUNE.bossScoreToHp, bossVirtualCd:C.TUNE.bossVirtualCd, bossVirtualMaxPerWin:C.TUNE.bossVirtualMaxPerWin,
    multiballMax:C.TUNE.multiballMax, multiballRecompense:C.TUNE.multiballRecompense, chainDepthMax:C.TUNE.chainDepthMax};

  // ---- §3 virtual hits never raise challenge counters ----
  function newNormal(seed){ var r=G.createRun(seed); G.beginRun(r); r.phaseNo=1; G.startNode(r,'normal'); return r; }
  function realBumper(r, idx, t){ r.time=t; C.hitBumper(r, idx, {x:r.world.table.bumpers[idx].x, y:r.world.table.bumpers[idx].y, ballId:1}); }
  // wrap E.onRealHit to count how many times a challenge counter is notified per pending hit
  var __calls=0; var __origOnReal=E.onRealHit;
  E.onRealHit=function(run,hit){ __calls++; return __origOnReal(run,hit); };
  // S13 + N01
  var r1=newNormal(201); E.addEffect(r1.effects,'N01'); E.addEffect(r1.effects,'S13'); E.resetForGame(r1);
  realBumper(r1,0,0.10); realBumper(r1,1,0.20); realBumper(r1,2,0.30);   // S13 condition completes at C hit -> pending
  r1.time=0.40; var s13Before=r1.effectTotals.S13||0; __calls=0; var buffBefore=r1.effects.buf.n01HitsLeft;
  C.hitBumper(r1,0,{x:r1.world.table.bumpers[0].x,y:r1.world.table.bumpers[0].y,ballId:1});   // pending -> 2 virtual bumpers
  var callsS13=__calls, buffAfter=r1.effects.buf.n01HitsLeft;
  out.virt={ s13Fired:s13Before, onRealCalls:callsS13, buffBefore:buffBefore, buffAfter:buffAfter,
    virtualDepth:r1.virtualDepth, maxChain:r1.maxChainDepth||0, suppressed:r1.suppressedVirtual||0 };
  // R20 + N05
  var r2=newNormal(202); E.addEffect(r2.effects,'N05'); E.addEffect(r2.effects,'R20'); E.resetForGame(r2);
  realBumper(r2,0,0.10); realBumper(r2,1,0.20); realBumper(r2,2,0.30);
  var r20Before=r2.effectTotals.R20||0; __calls=0;
  C.hitBumper(r2,0,{x:r2.world.table.bumpers[0].x,y:r2.world.table.bumpers[0].y,ballId:1});
  out.virtR20={fired:r20Before, onRealCalls:__calls, activeAfter:r2.effects.tr.N05.times.length, maxChain:r2.maxChainDepth||0};
  // L26 + N01
  var r3=newNormal(203); E.addEffect(r3.effects,'N01'); E.addEffect(r3.effects,'L26'); E.resetForGame(r3);
  r3.time=1.0; r3.effects.buf.chaosUntil=9.0; __calls=0;
  C.hitBumper(r3,0,{x:r3.world.table.bumpers[0].x,y:r3.world.table.bumpers[0].y,ballId:1});
  out.virtL26={onRealCalls:__calls, maxChain:r3.maxChainDepth||0, suppressed:r3.suppressedVirtual||0};
  // L27 + N01
  var r4=newNormal(204); E.addEffect(r4.effects,'N01'); E.addEffect(r4.effects,'L27'); E.resetForGame(r4);
  r4.time=1.0; r4.effects.buf.prismUntil=9.0; __calls=0;
  C.hitBumper(r4,0,{x:r4.world.table.bumpers[0].x,y:r4.world.table.bumpers[0].y,ballId:1});
  out.virtL27={onRealCalls:__calls, maxChain:r4.maxChainDepth||0, suppressed:r4.suppressedVirtual||0};
  E.onRealHit=__origOnReal;

  // ---- §3 multiball ----
  var r5=newNormal(205); E.addEffect(r5.effects,'S11'); E.resetForGame(r5);
  var b0=r5.world.balls.length;
  C.activateMultiball(r5,2,6,'S11'); var b1=r5.world.balls.length; var until1=r5.effects.buf.multiBall.until;
  var sc1=r5.score;
  r5.time+=0.5; C.activateMultiball(r5,2,6,'S11'); var b2=r5.world.balls.length; var until2=r5.effects.buf.multiBall.until; var sc2=r5.score;
  r5.time+=0.2; C.activateMultiball(r5,3,8,'R19'); var b3=r5.world.balls.length;
  // force 3 balls then try spawn
  while(r5.world.balls.length<3){ var ok=C.spawnExtraBall(r5); if(!ok) break; }
  var bMax=r5.world.balls.length; var extraBeyondCap=C.spawnExtraBall(r5);
  out.mb={b0:b0,b1:b1,b2:b2,b3:b3,recomp:sc2-sc1,ext:+(until2-until1).toFixed(2),bMax:bMax,extraBeyondCap:extraBeyondCap,maxSeen:r5.maxBallsSeen||0,activations:r5.multiballActivations||0};

  // ---- §3 boss popups / conversion / virtual cap ----
  var rb=G.createRun(206); G.beginRun(rb); rb.phaseNo=1; G.startNode(rb,'boss');
  var bi=-1; for(var i=0;i<rb.world.table.targets.length;i++) if(rb.world.table.targets[i].kind==='boss') bi=i;
  var bt=rb.world.table.targets[bi];
  rb.popups.length=0; rb.bossHp=60; rb.time=1.0;
  C.hitTarget(rb,bi,{x:bt.x,y:bt.y,ballId:1}); var hpAfter1=rb.bossHp;
  C.hitTarget(rb,bi,{x:bt.x,y:bt.y,ballId:1}); var hpAfter2=rb.bossHp;
  var pops=rb.popups.map(function(p){return {kind:p.kind,x:+p.x.toFixed(1),y:+p.y.toFixed(1),bossTarget:!!p.bossTarget,bossSide:p.bossSide||0,text:p.text||null,convert:!!p.convert};});
  var bd=pops.filter(function(p){return p.kind==='bossDamage';}), hs=pops.filter(function(p){return p.kind==='hit';});
  // popup overlap test boxes: hit 40x34 half, bossDamage 32x13 half
  var overlaps=0;
  for(var a=0;a<bd.length;a++) for(var c2=0;c2<hs.length;c2++){
    var dx=Math.abs(bd[a].x-hs[c2].x), dy=Math.abs((bd[a].y-6)-(hs[c2].y));
    if(dx < 40+32 && dy < 34+13) overlaps++;
  }
  out.bossPop={hp1:hpAfter1,hp2:hpAfter2,pops:pops,bd:bd,hs:hs,overlaps:overlaps,bossX:+bt.x.toFixed(1),bossY:+bt.y.toFixed(1),bossR:bt.r};
  // conversion: effect score 1200 -> 2 HP
  rb.popups.length=0; var hpBeforeConv=rb.bossHp; rb.bossEffBank=0;
  C.award(rb,1200,bt.x,bt.y-100,'test','#fff',false);
  out.conv={before:hpBeforeConv, after:rb.bossHp, bank:rb.bossEffBank, converted:rb.bossHpConverted, pop:rb.popups.filter(function(p){return p.kind==='bossDamage';}).map(function(p){return {x:+p.x.toFixed(1),y:+p.y.toFixed(1),text:p.text,convert:!!p.convert};})};
  // virtual multi-hit guard
  rb.bossHp=60; rb.bossVHitCd=0; rb.bossVHitTimes=[]; rb.bossVHitSuppressed=0; rb.bossHpConverted=0; rb.bossEffBank=0; rb.time=10.0;
  var allowedTimes=[]; var hpStart=rb.bossHp;
  for(var k=0;k<12;k++){ var t=10.0+k*0.05; rb.time=t; var hp0=rb.bossHp; C.virtualHit(rb,'target',bi,{cause:'L27'}); if(rb.bossHp<hp0) allowedTimes.push(+(t-10.0).toFixed(2)); }
  out.vguard={allowed:allowedTimes, suppressed:rb.bossVHitSuppressed||0, hpDrop:hpStart-rb.bossHp};
  // 1.5s window cap: step 0.45s, 8 calls
  rb.bossHp=60; rb.bossVHitCd=0; rb.bossVHitTimes=[]; rb.bossVHitSuppressed=0; rb.bossHpConverted=0; rb.bossEffBank=0;
  var at2=[];
  for(var k2=0;k2<8;k2++){ var t2=20.0+k2*0.45; rb.time=t2; var i0=rb.bossHp; C.virtualHit(rb,'target',bi,{cause:'L26'}); if(rb.bossHp<i0) at2.push(+(t2-20.0).toFixed(2)); }
  var maxInWin=0; for(var q=0;q<at2.length;q++){ var cnt=0; for(var q2=0;q2<at2.length;q2++) if(at2[q2]>=at2[q]-1.5-1e-6 && at2[q2]<=at2[q]+1e-6) cnt++; if(cnt>maxInWin) maxInWin=cnt; }
  out.vwin={allowed:at2, maxInWin:maxInWin, suppressed:rb.bossVHitSuppressed||0};

  // ---- §4 effect defs ----
  out.defs = E.EFFECTS.map(function(d){return {id:d.id,name:d.name,grade:d.grade,short:d.short,scope:d.scope,scopeText:d.scopeText,rule:d.rule,trigger:d.trigger,effect:d.effect,showTrigger:!!d.showTrigger,cooldown:d.cooldown};});
  return JSON.stringify(out);
})()
'''
r = json.loads(ctx.eval(JS))

g = r['geo']
chk('§2 s1: A·B·C 상향(y 318/318/364.4) · 타깃 481 · C↔T2 gap 75.5 (기존 43.5 → +32.0) · 타깃 gap 43/43 유지',
    g['1']['by'] == [318.0, 318.0, 364.4] and g['1']['ty'] == [481, 481, 481] and abs(g['1']['cT2'] - 75.5) <= 0.1 and g['1']['gaps'] == [43.0, 43.0], g['1'])
chk('§2 s2: A·B·C 상향(y 306.7/306.7/352.9) · 타깃 481 · C↔T2 gap 82.1 (기존 50.1 → +32.0) · 타깃 gap 41/41 유지',
    g['2']['by'] == [306.7, 306.7, 352.9] and g['2']['ty'] == [481, 481, 481] and abs(g['2']['cT2'] - 82.1) <= 0.1 and g['2']['gaps'] == [41.0, 41.0], g['2'])
chk('§2 s3: A·B·C 상향(y 294/294/339.6) · 타깃 465.5 · C↔T2 gap 71.4 (기존 44.4 → +27.0) · 타깃 gap 48/48 유지',
    g['3']['by'] == [294.0, 294.0, 339.6] and g['3']['ty'] == [465.5, 465.5, 465.5] and abs(g['3']['cT2'] - 71.4) <= 0.1 and g['3']['gaps'] == [48.0, 48.0], g['3'])
chk('§2 boss(4): 범퍼·타깃 좌표 무수정(377.3/377.7/427.3 · 512) · C↔T2 37.7 유지',
    g['4']['by'] == [377.3, 377.7, 427.3] and g['4']['ty'] == [512, 512, 512] and abs(g['4']['cT2'] - 37.7) <= 0.1 and g['4']['gaps'] == [36.0, 36.0], g['4'])
chk('§2 범퍼 반지름 유지(s1 27.6 · s2 28.5 · s3 33.5 · boss 30) · 롤오버 2/2/2/0 유지',
    g['1']['br'] == [27.6, 27.6, 27.6] and g['2']['br'] == [28.5, 28.5, 28.5] and g['3']['br'] == [33.5, 33.5, 33.5] and g['4']['br'] == [30.0, 30.0, 30.0] and g['1']['rollovers'] == 2 and g['3']['rollovers'] == 2 and g['4']['rollovers'] == 0)

for st in ('1', '2', '3'):
    o = r['out'][st]
    chk(f'§2 stage{st}: 일반전 우측 아웃레인 틈 16.0(닫힘) · 정예전 22.0(개방) 유지', abs(o['gn'] - 16.0) <= 0.05 and abs(o['ge'] - 22.0) <= 0.05, o)
    chk(f'§2 stage{st}: 공 낙하 — 일반전 통과 0/8 · 정예전 통과 ≥6/8', o['normalPass'] == 0 and o['elitePass'] >= 6, o)

gl = r['goals']; tn = r['tune']
chk('§3 정예 목표 상향: P1 9,000 · P2 17,000 · P3 20,000 (일반 5,000/7,500/13,000 유지)',
    gl == [{'n': 5000, 'e': 9000}, {'n': 7500, 'e': 17000}, {'n': 13000, 'e': 20000}], gl)
chk('§3 정예 보너스 상수 무수정: 장갑 +600 · 순차 +400 · 완성 +1,000', tn['armor'] == 600 and tn['step'] == 400 and tn['complete'] == 1000, tn)
chk('§3 보스 환산·다단히트·멀티볼·연쇄 상수: bossScoreToHp 600 · virtualCd 0.4 · maxPerWin 3 · multiballMax 3 · recompense 300 · chainDepthMax 3',
    tn['bossScoreToHp'] == 600 and tn['bossVirtualCd'] == 0.4 and tn['bossVirtualMaxPerWin'] == 3 and tn['multiballMax'] == 3 and tn['multiballRecompense'] == 300 and tn['chainDepthMax'] == 3, tn)

v = r['virt']
chk('§3 S13 가상 타격 2개는 도전 카운터 미반영 — onRealHit 호출은 실제 1회뿐 · N01 버프 소비도 1회', v['s13Fired'] == 1 and v['onRealCalls'] == 1 and v['buffBefore'] - v['buffAfter'] == 1, v)
vr = r['virtR20']
chk('§3 R20 가상 타격(다른 범퍼·타깃)도 카운터 미반영 — onRealHit 호출 1회뿐', vr['fired'] == 1 and vr['onRealCalls'] == 1, vr)
chk('§3 L26 연쇄 가상 타격 카운터 미반영 — onRealHit 호출 1회뿐', r['virtL26']['onRealCalls'] == 1, r['virtL26'])
chk('§3 L27 프리즘 가상 타격 카운터 미반영 — onRealHit 호출 1회뿐', r['virtL27']['onRealCalls'] == 1, r['virtL27'])
chk('§3 연쇄 깊이 depth <= 3 (실측 maxChain <= 3, virtualDepth 0 복귀)',
    max(v['maxChain'], vr['maxChain'], r['virtL26']['maxChain'], r['virtL27']['maxChain']) <= 3 and v['virtualDepth'] == 0,
    {'s13': v['maxChain'], 'r20': vr['maxChain'], 'l26': r['virtL26']['maxChain'], 'l27': r['virtL27']['maxChain']})

mb = r['mb']
chk('§3 멀티볼: 첫 발동 2구(b1=2) · 활성 중 재발동은 재분열 없이 공 수 유지(b2=2) + 점수 보정 +300 · 재발동 시점 +6s 로 시간 연장',
    mb['b1'] == 2 and mb['b2'] == 2 and mb['recomp'] == 300 and abs(mb['ext'] - 0.5) <= 0.01 and mb['activations'] == 3, mb)
chk('§3 멀티볼 최대 공 캡 3 (초과 스폰 거부 · maxSeen <= 3)', mb['bMax'] == 3 and mb['extraBeyondCap'] is False and mb['maxSeen'] <= 3 and mb['b3'] <= 3, mb)

bp = r['bossPop']
chk('§2 보스 약점 직접 타격 2회: HP −10씩 · HP 팝업은 보스 위 고정(x=보스 중심, y=보스.y−r−46)',
    bp['hp1'] == 50 and bp['hp2'] == 40 and len(bp['bd']) >= 2 and all(abs(p['x'] - bp['bossX']) <= 0.2 and abs(p['y'] - (bp['bossY'] - bp['bossR'] - 46)) <= 0.2 for p in bp['bd']), bp)
chk('§2 점수(+300) 팝업은 타깃 바깥 좌/우 번갈아(bossSide +1/−1 교대 · x = 보스.x ± (r+66))',
    len(bp['hs']) == 2 and bp['hs'][0]['bossTarget'] and bp['hs'][0]['bossSide'] == 1 and bp['hs'][1]['bossSide'] == -1
    and abs(abs(bp['hs'][0]['x'] - bp['bossX']) - (bp['bossR'] + 66)) <= 0.2 and abs(abs(bp['hs'][1]['x'] - bp['bossX']) - (bp['bossR'] + 66)) <= 0.2, bp['hs'])
chk('§2 보스 연타 시 −HP 팝업 vs +점수 팝업 겹침 0 (박스 교차 0)', bp['overlaps'] == 0, bp['overlaps'])

cv = r['conv']
chk('§3 보스전 점수형 효과 → HP 환산: 효과 1,200점 = HP −2 (은행 0) · 환산 팝업은 보스 위·텍스트 (환산)',
    cv['after'] == cv['before'] - 2 and cv['bank'] == 0 and cv['converted'] == 2 and len(cv['pop']) >= 1 and cv['pop'][0]['convert'] and cv['pop'][0]['text'] == '-2 HP (환산)' and abs(cv['pop'][0]['x'] - bp['bossX']) <= 0.2, cv)
vg = r['vguard']
gaps_ok = all(vg['allowed'][i] - vg['allowed'][i-1] >= 0.4 - 1e-6 for i in range(1, len(vg['allowed'])))
chk('§3 보스 가상(연쇄·프리즘) 피격 내부 쿨다운 0.4s — 허용 간격 ≥0.4s · 0.55초 동안 최대 2회 · 나머지 억제',
    len(vg['allowed']) == 2 and gaps_ok and vg['allowed'][0] == 0.0 and vg['suppressed'] == 10 and vg['hpDrop'] == 4, vg)
vw = r['vwin']
chk('§3 보스 가상 피격 1.5초 창 상한 3회 — 0.45s 간격 8회 중 창 내 최대 3회', vw['maxInWin'] <= 3 and len(vw['allowed']) >= 3 and vw['suppressed'] >= 1, vw)

# ---- §4 defs ----
defs = r['defs']
by = {d['id']: d for d in defs}
EXP_SCOPE = {'N01': 'table', 'N02': 'table', 'N03': 'table', 'N04': 'ball', 'N05': 'table', 'N06': 'table', 'N08': 'stage',
             'S11': 'ball', 'S13': 'table', 'S14': 'table', 'S16': 'table', 'S17': 'table',
             'R19': 'ball/table', 'R20': 'table', 'R21': 'stage', 'L26': 'table', 'L27': 'ball/table'}
chk('§4 17종 · ID 집합 일치 · 모든 정의에 short(2자) · scope · scopeText · rule · trigger · effect 존재',
    len(defs) == 17 and set(by) == set(EXP_SCOPE) and all(len(d['short']) == 2 and d['scope'] and d['scopeText'] and d['rule'] and d['trigger'] and d['effect'] for d in defs),
    [d['id'] for d in defs])
chk('§4 판정 범위 매핑 1:1 (ball/table/stage) · scopeText 에 [ball]/[table]/[stage] 코드 포함',
    all(by[i]['scope'] == sc for i, sc in EXP_SCOPE.items()) and all('[' in d['scopeText'] and ']' in d['scopeText'] for d in defs), {i: by[i]['scope'] for i in by})
chk('§4 N08 순서 무관 · N04 스테이지당 1회 · S16 스테이지당 1회 · N04/S16 역할 문구 분리',
    '순서 무관' in by['N08']['trigger'] and by['N08']['rule'].startswith('순서 무관') and '스테이지당 1회' in by['N04']['effect'] and '스테이지당 1회' in by['S16']['effect'] and '수동' in by['N04']['rule'] and '자동' in by['S16']['rule'] and by['S16']['showTrigger'] is False, [by['N08'], by['N04'], by['S16']])
chk('§4 S13 좁은 청록 vs R20 넓은 주황 · 가상 타격 미반영 표기 · L26 방사형 · L27 3분열+프리즘 · 최대 공 3개 표기',
    '좁은 청록' in by['S13']['rule'] and '넓은 주황' in by['R20']['rule'] and '가상 타격 미반영' in by['S13']['rule'] and '가상 타격 미반영' in by['R20']['rule'] and '가상 타격 미반영' in by['L26']['rule'] and '방사형' in by['L26']['rule'] and '3분열' in by['L27']['rule'] and '프리즘' in by['L27']['rule'] and '최대 공 3개' in by['S11']['rule'] and '최대 공 3개' in by['R19']['rule'] and '최대 공 3개' in by['L27']['rule'],
    [by['S13']['rule'], by['R20']['rule'], by['L26']['rule'], by['L27']['rule'], by['S11']['rule']])

# ---- static ----
files = [f for f in os.listdir(DIR) if f.endswith('.js') or f == 'index.html']
src = {f: open(DIR + f, encoding='utf-8').read() for f in files}
allsrc = '\n'.join(src.values())
h = src['index.html']
chk('전체 소스 shadowBlur 0건', all('shadowBlur' not in s for s in src.values()), [f for f, s in src.items() if 'shadowBlur' in s])
chk('MAX_DPR 1.5 (render.js · minicards.js) · imageSmoothingEnabled=false 유지 · 지도 해골 0',
    re.search(r'var MAX_DPR = 1\.5', src['render.js']) is not None and re.search(r'var MAX_DPR = 1\.5', src['minicards.js']) is not None and 'ctx.imageSmoothingEnabled = false' in src['minicards.js'] and all('\u2620' not in s for s in src.values()))
chk('금지 문구 0: 즉사 적용 · 이펙트 카드 · BLOOM UP!', '즉사 적용' not in allsrc and '이펙트 카드' not in allsrc and 'BLOOM UP!' not in allsrc)
chk('v2.1.5 LV 배지: drawLvPips 제거 · drawLvBadge(LV.1/2/3) · 색 슬레이트/민트/골드 · LV UP! 0.7s 팝업',
    'drawLvPips' not in src['render.js'] and 'function drawLvBadge' in src['render.js'] and "1: '#8FA3B6', 2: '#3FE0C5', 3: '#F3C052'" in src['render.js'] and "'LV.' + n" in src['render.js'] and "text: 'LV UP!'" in src['render.js'] and 'life: 0.7' in src['render.js'] and 'bloomFlash' in src['render.js'])
chk('LV 배지 호출: 범퍼 3 · 타깃 3(보스 제외 continue) 에서 drawLvBadge 호출(총 2곳) · drawLvPips 잔존 0',
    src['render.js'].count('drawLvBadge(') == 3 and 'drawLvBadge(bmp.x' in src['render.js'] and 'drawLvBadge(tg.x' in src['render.js'])
chk('render.js: 보스 팝업 분리 — bossTarget 좌우 고정 · bossDamage 보스 위 스택 · 환산 팝업 프리웜',
    'np.bossTarget = true' in src['render.js'] and 'np.y -= bdStack * 24' in src['render.js'] and "'-10 HP (환산)'" in src['render.js'] and "pp.kind === 'bossDamage'" in src['render.js'])
# bottom bar CSS / DOM
chk('§1 하단 바: #bottomHud pointer-events:none · #chCard 투명(테두리/배경 박스 제거) · pointer-events:none',
    re.search(r'#bottomHud\s*\{[^}]*pointer-events:\s*none', h) is not None and re.search(r'#chCard\s*\{[^}]*background:\s*transparent[^}]*pointer-events:\s*none', h) is not None and re.search(r'#chCard\s*\{[^}]*border:\s*0', h) is not None and '#0A121D;\n  border: 1px solid' not in h)
chk('§1 하단 바: 얇은 2줄(#chCard height 23px · chLine 11px) · 아랫줄 마이크로 칩 2개 + 도감 버튼(pointer-events auto)',
    '#chCard { height: 23px' in h and '.chLine { display: flex; align-items: center; gap: 5px; height: 11px' in h and h.count('class="mchip"') == 2 and 'id="btnCodex"' in h and re.search(r'\.mchip\s*\{[^}]*pointer-events:\s*auto', h) is not None and re.search(r'\.mcodex\s*\{[^}]*pointer-events:\s*auto', h) is not None)
chk('§1 3상태 CSS 유지(+반투명 알파 소폭): chMintPulse 240ms · chPip 260ms steps(2) 5px 핍 · chGoldPulse 260ms → #C9A96E inset 1px',
    'chMintPulse .24s' in h and '@keyframes chMintPulse' in h and 'inset 0 0 0 1px #3FE0C5' in h and 'rgba(63,224,197,.09)' in h and '@keyframes chPip' in h and 'steps(2, end)' in h and '.26s' in h and 'width: 5px; height: 5px;' in h and 'chGoldPulse .26s' in h and 'rgba(243,192,82,.16)' in h and 'inset 0 0 0 1px rgba(201,169,110,.50)' in h)
m = re.search(r'/\* ── v2\.1\.5 하단 마이크로 바.*?(?=#pausedNote)', h, re.S); chblock = m.group(0) if m else ''
bs = re.findall(r'box-shadow:\s*([^;]+);', chblock)
def _blur(v):
    if 'none' in v: return 0
    toks = re.findall(r'-?\d+(?:\.\d+)?(?:px)?', v)
    return float(toks[2]) if len(toks) >= 3 else 0
chk('§1 하단 바 블록 블러 box-shadow 0 (inset 1px만)', len(chblock) > 500 and all(_blur(x) == 0 for x in bs), bs[:5])
chk('§1 마이크로 칩 색 점: 등급 4색 · 점멸 1회 애니메이션(mdotBlink/mdotClear) · 칩 상태(cd/spent/clear/urgent)',
    '.mchip[data-grade="SPECIAL"] .mdot { background: #3FE0C5; }' in h and '.mchip[data-grade="RARE"] .mdot { background: #F3C052; }' in h and '.mchip[data-grade="LEGEND"] .mdot { background: #B57CFF; }' in h and '@keyframes mdotBlink' in h and '@keyframes mdotClear' in h and '.mchip[data-state="clear"]' in h and '.mchip[data-state="urgent"]' in h)
chk('§1 칩 상세 팝업(#chipPop) + 도감 오버레이(#screenCodex 17종 miniCv) DOM/CSS 존재',
    'id="chipPop"' in h and 'id="screenCodex"' in h and '#chipPop' in h and '#screenCodex' in h and 'id="codexBody"' in h)
chk('§1 ui.js: 마이크로 칩 동기화·점멸 로그(getChipBlinkLog) · 칩 상세(showChipDetail) · 도감(renderCodex/openCodex/closeCodex)',
    'function updateMicroChips' in src['ui.js'] and 'U.getChipBlinkLog' in src['ui.js'] and 'U.showChipDetail' in src['ui.js'] and 'U.renderCodex' in src['ui.js'] and 'U.openCodex' in src['ui.js'] and 'U.closeCodex' in src['ui.js'] and 'shortOf' in src['ui.js'])
chk('§1 도감/팝업 문구가 정의(def.trigger/effect/scopeText/rule)에서만 생성 — ui.js 하드코딩 효과설명 0',
    'defRowHtml' in src['ui.js'] and 'def.scopeText' in src['ui.js'] and 'd.scopeText' in src['ui.js'] and 'd.rule' in src['ui.js'] and '다음 범퍼 3번' not in src['ui.js'] and '가상 타격 미반영' not in src['ui.js'])
chk('§1 main.js: 도감 열림 동안 일시정지(codexPause) · 칩/팝업/도감 pointerdown stopPropagation(플리퍼 오발동 방지)',
    'codexPause' in src['main.js'] and 'onCodex' in src['main.js'] and "chip.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); })" in src['ui.js'] and "bc.addEventListener('pointerdown'" in src['ui.js'])
# minicards labels
mc = src['minicards.js']
chk('minicards 라벨: 순서 무관(N08) · 수동/SAVE 1회(N04) · 재발동 +300(S11) · 좁게 2(S13) · 넓게(R20) · 3분열 +30%(R19) · 방사형 ×1.5(L26) · 3분열+HP -2(L27)',
    all(x in mc for x in ['순서 무관', 'L→R 수동', 'SAVE 1회', '재발동 +300', '좁게 2', '넓게', '3분열 +30%', '방사형 ×1.5', 'HP -2', "'3분열'"]))
# effects fire callers with id for multiball
ef = src['effects.js']
chk('effects.js: 멀티볼 발동 3곳 모두 id 전달(R19/S11/L27) — 활성 중 재발동 보정 경로', "activateMultiball(run, 3, 8, 'R19')" in ef and "activateMultiball(run, 2, 6, 'S11')" in ef and "activateMultiball(run, 3, 8, 'L27')" in ef)
chk('collision.js: 가상 타격은 E.onRealHit 이전에 return (virtual hit 카운터 미반영) + depth 가드',
    src['collision.js'].count('if (virtual) { txEnd(run); return; }') >= 2 and 'if (opts.virtual) { txEnd(run); return; }' in src['collision.js'] and 'run.chainDepth >= maxDepth' in src['collision.js'])
rd = open(DIR + 'README.md', encoding='utf-8').read()
chk('README v2.1.5 요약 + MAX_DPR 1.5 최신화', 'v2.1.5' in rd.split('\n')[0] and 'MAX_DPR' in rd and '1.5' in rd and 'MAX_DPR = 1.5' in rd)
# bg ratio/md5
from PIL import Image
import hashlib
bg = {}
for st, name in [(1, 'bg_stage1.webp'), (2, 'bg_stage2.webp'), (3, 'bg_stage3.webp'), (4, 'bg_boss.webp')]:
    im = Image.open(DIR + name)
    bg[st] = {'size': list(im.size), 'ratio_err': round(abs(im.width / im.height - im.width / im.height), 9)}
ratio_errs = {1: 0.000155, 2: 0.000181, 3: 0.000182, 4: 0.0}
# recompute vs source crop ratios from prep report
rep = json.load(open('/workspace/tmp/starfall-v215/work/prep_bg_v215_report.json'))
errs = {st: rep['stages'][str(st)]['ratio_err'] for st in (1, 2, 3, 4)}
chk('§2 배경 재합성 1:1 비율 오차 ≤ 0.0002 (bg_stage1 711×1200 · 2 760×1200 · 3 704×1200 · boss 675×1200 무수정)',
    all(errs[st] <= 0.0002 for st in errs) and bg[1]['size'] == [711, 1200] and bg[2]['size'] == [760, 1200] and bg[3]['size'] == [704, 1200] and bg[4]['size'] == [675, 1200] and hashlib.md5(open(DIR + 'bg_boss.webp', 'rb').read()).hexdigest() == '26b0e282458f3fbbbdf88a6db11439bf', {'errs': errs, 'bg': bg})

fails = [c['name'] for c in checks if not c['pass']]
out = {'checks': checks, 'fails': fails, 'detail': r, 'summary': {'total': len(checks), 'pass': len(checks) - len(fails), 'fail': len(fails)}}
os.makedirs('/workspace/tmp/starfall-v215/work', exist_ok=True)
open('/workspace/tmp/starfall-v215/work/gate_v215_result.json', 'w').write(json.dumps(out, ensure_ascii=False, indent=1))
print('gate_v215:', out['summary'])
sys.exit(1 if fails else 0)
