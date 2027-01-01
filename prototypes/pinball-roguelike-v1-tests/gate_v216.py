# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.6 — gate (static + quickjs)
   · 상단 통합 스트립·빈 칩 숨김·pointer-events 분리·보스 -10 HP/타이틀 비중첩·우측 차단 구조물(normal/elite)
   · 발사 궤도 분산(20회×4스테이지)·발사 게이트 조기 폐쇄 0·S11→R19 공 2→3 보충(캡 3) · VFX 크로스페이드
   · Phase 1~3 일반/정예 각 10판(60판) 시뮬 요약
"""
import json, os, re, sys, time
import quickjs

DIR = '/workspace/mini-apps/pinball-roguelike/'
OUT = '/workspace/tmp/starfall-v216/'
os.makedirs(OUT, exist_ok=True)
html = open(DIR + 'index.html', encoding='utf-8').read()
body_html = html[html.index('</style>'):]
render = open(DIR + 'render.js', encoding='utf-8').read()
render_code = '\n'.join(l for l in render.splitlines() if not l.strip().startswith(('*', '/*', '//')))
ui = open(DIR + 'ui.js', encoding='utf-8').read()
phys = open(DIR + 'physics.js', encoding='utf-8').read()
coll = open(DIR + 'collision.js', encoding='utf-8').read()

checks = []
def chk(name, cond, detail=None):
    checks.append({'name': name, 'pass': bool(cond), 'detail': detail})
    if not cond:
        print('  FAIL', name, json.dumps(detail, ensure_ascii=False)[:420] if detail is not None else '')

# ───────────────────────── static: index.html ─────────────────────────
chk('S1-1 bottomHud/chCard/bottomRow/mchip 완전 제거', all(x not in html for x in ['id="bottomHud"', 'id="chCard"', 'id="bottomRow"', 'mchip', 'ACTIVE CHALLENGE']))
chk('S1-2 통합 스트립 DOM (#effectChips > #chipsRow + #btnCodex)',
    ('id="effectChips"' in body_html and 'id="chipsRow"' in body_html and 'id="btnCodex"' in body_html and body_html.index('id="effectChips"') < body_html.index('id="btnCodex"') < body_html.index('</header>')))
m = re.search(r'#effectChips \{[^}]*\}', html)
chk('S1-3 스트립 높이 ~28px', bool(m) and 'height: 28px' in m.group(0), m.group(0)[:160] if m else None)
chk('S1-4 스트립 래퍼 pointer-events:none', bool(m) and 'pointer-events: none' in m.group(0))
m = re.search(r'#chipsRow \{[^}]*\}', html)
chk('S1-5 칩 행 pointer-events:none', bool(m) and 'pointer-events: none' in m.group(0))
m = re.search(r'\n  \.chip \{[^}]*\}', html)
chk('S1-6 칩 pointer-events:auto', bool(m) and 'pointer-events: auto' in m.group(0))
m = re.search(r'\.mcodex \{[^}]*\}', html)
chk('S1-7 도감 버튼 pointer-events:auto', bool(m) and 'pointer-events: auto' in m.group(0))
chk('S1-8 #app 하단 safe-area 패딩', bool(re.search(r'#app \{[^}]*padding-bottom: env\(safe-area-inset-bottom\)', html, re.S)))
m = re.search(r'#chipPop \{[^}]*\}', html)
chk('S1-9 #chipPop 상단 기준 배치(top, bottomHud calc 제거)', bool(m) and 'top: 76px' in m.group(0) and 'bottom: calc(48px' not in html)
chk('S1-10 JS가 HUD 하단 기준으로 pop.style.top 설정', 'pop.style.top' in ui and 'hr.bottom - ar.top' in ui)
m = re.search(r'#codexBody \{[^}]*\}', html)
chk('S3-3 도감 스크롤 padding-bottom >= calc(36px + safe)', bool(m) and 'padding-bottom: calc(44px + env(safe-area-inset-bottom))' in m.group(0), m.group(0)[-120:] if m else None)
chk('S1-11 3상태 CSS(민트 펄스·코너 핍·골드 플래시)', all(x in html for x in ['chMintPulse', 'chGoldPulse', 'chPip', '.chip[data-state="urgent"]::before']))
chk('S1-12 빈 상태: 빈 칩(● -) 없이 문구만 + 도감', ('chipEmpty' in ui and '보유 조합 없음' in ui and "● -" not in body_html and 'mchip' not in body_html and "row.innerHTML = emptyHtml" in ui))
chk('S1-13 버전 v2.1.6', '<meta name="version" content="v2.1.6">' in html and '<title>STARFALL GARDEN v2.1.6</title>' in html)
chk('S1-14 shadowBlur 0 (render 코드)', not re.search(r'shadowBlur\s*=|\.shadowBlur|shadowBlur\s*:', render_code))
chk('S0-1 MAX_DPR = 1.5 불변', 'var MAX_DPR = 1.5;' in render)
chk('S0-2 imageSmoothingEnabled = false 유지', render.count('imageSmoothingEnabled = false') >= 8)

# ───────────────────────── static: render.js ─────────────────────────
chk('S5-1 우측 차단 게이트 함수 + normal 전용 호출', ('function drawRightOutlaneGate' in render and "world.table.kind === 'normal' && st1 !== 4" in render))
chk('S5-2 bgLayoutSig에 kind 포함', "'|k' + (tbl.kind || 'normal')" in render)
chk('S5-3 차단 게이트에 gap 사용', 'var wallX = p1 + gap;' in render and 'R.lastOutlaneGate' in render)
chk('S2-1 보스 HP 팝업 타이틀 안전선(214) + 최대 3 + 22px 스택', ('Math.max(214, by4 - i4 * 22)' in render and 'while (bd.length > 3)' in render))
chk('S2-2 보스 점수 팝업 좌/우 바깥 + 같은 쪽 중복 페이드', ('obt.kind === \'hit\' && obt.bossTarget && obt.bossSide === np.bossSide' in render and 'Math.max(232, Math.min(300, np.y))' in render))
chk('S2-3 보스 HP 기본 y = 보스 림 위 20 (collision)', 'bt.y - bt.r - 20' in coll)
chk('S2-4 보스 점수 기본 y = 보스 중심 - 40 (collision)', 'y: isBoss ? (t.y - 40)' in coll)
chk('S4-1 힌트 픽셀 화살표(↘) + lastLaneHint', ('arrowRows' in render and 'R.lastLaneHint' in render and '384 - bw' not in render))
chk('S3-1 라벨-배지 간격 헬퍼(bumperBadgeDy/targetBadgeDy, 림 +8.6)', ('function bumperBadgeDy' in render and 'function targetBadgeDy' in render and 'bmp.r + 8.6' in render and 'tg.r + 8.6' in render))
chk('S3-2 롤오버 2개 유지(삭제/숨김 없음)', ('function drawRolloverArch' in render and 'ROLLOVER_GUIDE_VX = 55' in phys and 'drawRolloverArch(bgCtx' in render))
chk('S6-1 DOTBURST_LIFE 0.24', 'DOTBURST_LIFE = 0.24' in render)
chk('S6-2 공용 크로스페이드 헬퍼(explosion·chaos 공통)', ('function drawVfxSheet' in render and "drawVfxSheet('explosion'" in render and "drawVfxSheet('chaos'" in render and 'ft * ft * (3 - 2 * ft)' in render))
chk('S6-3 ease-out 팽창 0.85→1.22 + chaos 0.90→1.15 + 후반 페이드(0.55)', ('growFrom: 0.85, growTo: 1.22' in render and 'growFrom: 0.90, growTo: 1.15' in render and 'kk <= 0.55' in render))
chk('S6-4 잔여 스파크 5개 동기화', ('var nSp = 5' in render and '#F3C052' in render and '#FF8A3D' in render))
chk('S6-5 VFX_N 시트 전부 헬퍼 적용(헬퍼 안 ART.vfx 2회 외 직접 호출 0)', render.count('ART.vfx(') == 2 and 'ART.vfx(kind, f0), im1 = ART.vfx(kind, f1)' in render)

# ───────────────────────── quickjs 로드 ─────────────────────────
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f, encoding='utf-8').read())

# C. 멀티볼 보충 / 캡
MB = r'''
(function(){
  var P=PinballPhysics, C=PinballCollision, G=PinballGame;
  var out={};
  function mk(){ var run=G.createRun(101); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal'); return run; }
  var r=mk(); C.activateMultiball(r,2,6,'S11'); var b1=r.world.balls.length;
  var sc0=r.score, fl0=r.flashes.length;
  C.activateMultiball(r,3,8,'R19'); var b2=r.world.balls.length;
  var fl=r.flashes.slice(fl0).filter(function(f){return f.kind==='multiballSupplement'||f.kind==='multiballExtend';});
  out.s11_to_r19={afterS11:b1, afterR19:b2, target:r.effects.buf.multiBall.target, flash:fl[fl.length-1]||null, scoreDelta:r.score-sc0, maxBalls:r.maxBallsSeen};
  r.time += 1.0;
  var until0=r.effects.buf.multiBall.until, sc1=r.score;
  C.activateMultiball(r,3,8,'L27'); var b3=r.world.balls.length;
  var fl3=r.flashes[r.flashes.length-1];
  out.at_cap={ballsAfter:b3, scoreDelta:r.score-sc1, untilExtended:+(r.effects.buf.multiBall.until-until0).toFixed(2), flashKind:fl3&&fl3.kind, spawned:fl3&&fl3.spawned, maxBalls:r.maxBallsSeen};
  var r2=mk(); C.activateMultiball(r2,3,8,'R19'); out.fresh_r19={balls:r2.world.balls.length, maxBalls:r2.maxBallsSeen};
  var r3=mk(); C.activateMultiball(r3,2,6,'S11'); out.fresh_s11={balls:r3.world.balls.length};
  var r4=mk(); var over=0, peak=0;
  for(var i=0;i<20;i++){ C.activateMultiball(r4, 5, 8, i%2?'R19':'L27'); if(r4.world.balls.length>3) over++; peak=Math.max(peak,r4.world.balls.length); }
  out.cap={over:over, peak:peak, maxBalls:r4.maxBallsSeen, finalBalls:r4.world.balls.length};
  var r5=mk(); C.activateMultiball(r5,2,6,'S11'); C.activateMultiball(r5,3,8,'R19'); var a5=r5.world.balls.length;
  C.activateMultiball(r5,3,8,'L27'); out.recheck={after:a5, after2:r5.world.balls.length, maxBalls:r5.maxBallsSeen};
  return JSON.stringify(out);
})()
'''
mb = json.loads(ctx.eval(MB))
chk('C7-1 S11 2공 → R19 3공 보충: 2→3 정확히 +1', mb['s11_to_r19']['afterS11'] == 2 and mb['s11_to_r19']['afterR19'] == 3 and mb['s11_to_r19']['target'] == 3 and mb['s11_to_r19']['flash'] and mb['s11_to_r19']['flash'].get('spawned') == 1 and mb['s11_to_r19']['scoreDelta'] == 0, mb['s11_to_r19'])
chk('C7-2 이미 3공이면 공 추가 0 + +300 + 시간 연장', mb['at_cap']['ballsAfter'] == 3 and mb['at_cap']['scoreDelta'] == 300 and mb['at_cap']['untilExtended'] >= 0.999 and mb['at_cap']['flashKind'] == 'multiballExtend' and mb['at_cap']['spawned'] == 0, mb['at_cap'])
chk('C7-3 새 R19=3공 / S11=2공', mb['fresh_r19']['balls'] == 3 and mb['fresh_s11']['balls'] == 2, mb)
chk('C7-4 캡 3 준수(20회 반복·cap 초과 요청)', mb['cap']['over'] == 0 and mb['cap']['peak'] == 3 and mb['cap']['finalBalls'] == 3 and mb['cap']['maxBalls'] <= 3, mb['cap'])
chk('C7-5 재발동 체인에서도 3공 유지', mb['recheck']['after'] == 3 and mb['recheck']['after2'] == 3 and mb['recheck']['maxBalls'] <= 3, mb['recheck'])

# D. 발사 편차 · 궤도 분산 · 게이트 · 끼임 · 롤오버 · 아웃레인 틈
LAUNCH = r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={jitter:{}, full:{}, weak:{}, firstHit:{}, trap:{}, rollover:{}, gap:{}};
  function fireV(speed){ var run=G.createRun(55); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal'); var w=run.world; var b=w.balls[0]; b.x=w.table.laneX; b.y=w.table.laneRestY; P.firePlunger(w,speed); return -b.vy; }
  function stat(a){ var mn=1e9,mx=0,s=0; for(var k=0;k<a.length;k++){mn=Math.min(mn,a[k]);mx=Math.max(mx,a[k]);s+=a[k];} return {min:+mn.toFixed(2),max:+mx.toFixed(2),avg:+(s/a.length).toFixed(2)}; }
  var full=[], weak=[];
  for(var i=0;i<60;i++) full.push(fireV(2100));
  for(var j=0;j<20;j++) weak.push(fireV(300));
  out.jitter={full:stat(full), weak:stat(weak), minLaunch:P.MIN_LAUNCH_SPEED, vyJitter:P.LAUNCH_VY_JITTER};
  out.jitter.spreadRatio=+((stat(full).max-stat(full).min)/2100).toFixed(4);
  out.jitter.fullAboveMin=full.every(function(v){return v>=P.MIN_LAUNCH_SPEED-0.01;});
  out.jitter.weakClamped=weak.every(function(v){return v>=P.MIN_LAUNCH_SPEED-0.01;});

  function runLaunch(st, power, trials, mode){
    // mode: 'full' (physics only, 4s) | 'bot' (flipper bot, first bumper/target hit) | 'trap' (12s, permanent trap check)
    var res={n:0,maxMinY:0,entered:0,earlyClose:0,closes:0,gateStuck:0,oob:0,nan:0,biasMin:null,biasMax:null,xs:[],kinds:{},noHit:0,trap:0};
    for (var ri=0; ri<trials; ri++){
      var run=G.createRun(50000+st*1000+ri+ (power===300?7000:0) + (mode==='trap'?9000:0)); G.beginRun(run);
      if (st>=4){ run.phaseNo=1; G.startNode(run,'boss'); } else { run.phaseNo=st; G.startNode(run,'normal'); }
      var w=run.world, ln=w.table.lane, g=w.table.gate, b=w.balls[0], cx=(w.flippers[0].px+w.flippers[1].px)/2;
      var dx=ln.dividerX;
      P.firePlunger(w, power);
      var hold={L:0,R:0}, cool={L:0,R:0}, fx=null, fk=null, t=0, minY=999, ent=false, stillG=0, mxG=0, pos4=null;
      var TMAX = mode==='bot' ? 8 : (mode==='trap' ? 12 : 4);
      for (var s=0; s<Math.ceil(TMAX/P.DT); s++){
        if (mode==='bot'){
          for (var q=0;q<2;q++){ var side=q===0?'L':'R', f=w.flippers[q];
            if (hold[side]>0){ hold[side]--; if(hold[side]===0) P.setFlipper(w,side,false); }
            if (cool[side]>0) cool[side]--;
            var bb4=w.balls[0];
            if (bb4 && hold[side]===0 && cool[side]===0){
              var onSide = side==='L'? bb4.x<cx : bb4.x>cx;
              if (onSide && bb4.vy>0 && bb4.y>f.py-95 && bb4.y<f.py+2){
                var tx=f.px+Math.cos(f.rest)*f.len, ty=f.py+Math.sin(f.rest)*f.len;
                var cp=P.closestOnSegment(bb4.x,bb4.y,f.px,f.py,tx,ty);
                if (Math.hypot(bb4.x-cp.x,bb4.y-cp.y)<P.BALL_R+f.r+26){ P.setFlipper(w,side,true); hold[side]=11; cool[side]=20; }
              }
            }
          }
          var lb=P.getLaneBall(w);
          if (lb && Math.abs(lb.vy)<40 && Math.abs(lb.vx)<40 && lb.y>w.table.lane.restY-25) P.firePlunger(w, 1500);
        }
        P.step(w,P.DT); t+=P.DT;
        for (var e=0;e<w.events.length;e++){ var ev=w.events[e];
          if (ev.type==='gate' && ev.phase==='close'){
            res.closes++;
            var bg=null; for (var gq=0;gq<w.balls.length;gq++) if (w.balls[gq].id===ev.ballId) bg=w.balls[gq];
            if (bg && bg.x >= dx-28-0.01) res.earlyClose++;
            if (ev.bias!=null){ res.biasMin = res.biasMin==null?ev.bias:Math.min(res.biasMin,ev.bias); res.biasMax = res.biasMax==null?ev.bias:Math.max(res.biasMax,ev.bias); }
          }
          if (mode==='bot' && (ev.type==='bumper'||ev.type==='target') && fx===null){ fk=ev.type; fx=ev.x; }
        }
        w.events.length=0;
        var b1=w.balls[0]; if(!b1) break;
        if (b1.y<minY) minY=b1.y;
        if (b1.x<dx-28) ent=true;
        if (b1.x>dx-32 && b1.x<dx+8 && b1.y<g.ay+24 && b1.y>g.by-26 && Math.hypot(b1.vx,b1.vy)<60){ stillG+=P.DT; if(stillG>mxG) mxG=stillG; } else stillG=0;
        for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if (!isFinite(bq.x)||!isFinite(bq.y)||!isFinite(bq.vx)||!isFinite(bq.vy)) res.nan++; }
        if (t>=4 && !pos4) pos4={x:b1.x,y:b1.y};
      }
      res.n++; res.maxMinY=Math.max(res.maxMinY, Math.round(minY));
      if (ent) res.entered++;
      if (mxG>0.8) res.gateStuck++;
      res.oob += w.stats.outOfBounds;
      if (mode==='bot'){
        if (fx!=null){ res.xs.push(+fx.toFixed(1)); res.kinds[fk]=(res.kinds[fk]||0)+1; } else res.noHit++;
      }
      if (mode==='trap' && w.balls[0] && pos4){
        var bl=w.balls[0];
        var inLane = bl.x > dx && bl.y > ln.restY - 70;
        var d4 = Math.hypot(bl.x-pos4.x, bl.y-pos4.y);
        if (!inLane && d4 < 40) res.trap++;
      }
    }
    if (res.xs.length){
      var mean=res.xs.reduce(function(a,c){return a+c;},0)/res.xs.length;
      res.mean=+mean.toFixed(1);
      res.std=+Math.sqrt(res.xs.reduce(function(a,c){return a+(c-mean)*(c-mean);},0)/res.xs.length).toFixed(1);
      res.xmin=Math.min.apply(null,res.xs); res.xmax=Math.max.apply(null,res.xs);
    }
    res.biasMin = res.biasMin==null?null:+res.biasMin.toFixed(1);
    res.biasMax = res.biasMax==null?null:+res.biasMax.toFixed(1);
    return res;
  }
  for (var st=1; st<=4; st++){
    out.full[st]=runLaunch(st, 2100, 20, 'full');
    out.weak[st]=runLaunch(st, 300, 20, 'full');
    out.firstHit[st]=runLaunch(st, 2100, 30, 'bot');
    out.trap[st]=runLaunch(st, 2100, 20, 'trap');
  }
  // 롤오버 2개 유지 + +40점 + vx ±55
  for (var st3=1; st3<=4; st3++){
    var run3=G.createRun(3000+st3); G.beginRun(run3);
    if (st3>=4){ run3.phaseNo=1; G.startNode(run3,'boss'); } else { run3.phaseNo=st3; G.startNode(run3,'normal'); }
    var w3=run3.world, rv=w3.table.rollovers;
    var rr={count:rv.length};
    if (rv.length){
      var b5=w3.balls[0], g0=rv[0], cx3=w3.table.worldW/2, dir = cx3>g0.x?1:-1;
      b5.x=g0.x; b5.y=g0.y-2; b5.vx=0; b5.vy=300; b5.laneArmed=false;
      P.step(w3, P.DT);
      var evr=null; for (var e3=0;e3<w3.events.length;e3++) if (w3.events[e3].type==='rollover') evr=w3.events[e3];
      rr.event=!!evr; rr.vxAfter=evr?+evr.vx.toFixed(1):null; rr.expectVx=dir*55;
      run3.score=0; PinballCollision.resolveEvents(run3); rr.scoreDelta=run3.score;
    }
    out.rollover[st3]=rr;
  }
  // 우측 아웃레인 틈: 기둥 바로 위에서 수직 낙하 (normal 16.0 닫힘 / elite 22.0 개방)
  for (var st4=1; st4<=3; st4++){
    var row={};
    ['normal','elite'].forEach(function(kind){
      var pass=0, gapV=null, postX=null;
      for (var tr=0; tr<8; tr++){
        var run4=G.createRun(4000+st4*10+tr); G.beginRun(run4); run4.phaseNo=st4; G.startNode(run4, kind);
        var w4=run4.world, post=null; for (var pi=0;pi<w4.table.posts.length;pi++) if (w4.table.posts[pi].x > w4.table.worldW/2) post=w4.table.posts[pi];
        gapV=w4.table.rightOutlaneGap; postX=post?+post.x.toFixed(2):null;
        var b6=w4.balls[0];
        b6.x = post.x + post.r + gapV/2 + (tr%2?0.6:-0.6); b6.y = post.y - 8; b6.vx=0; b6.vy=300; b6.laneArmed=false;
        var passed=false;
        var midX = post.x + post.r + gapV/2;
        for (var s4=0; s4<Math.ceil(2.2/P.DT); s4++){ P.step(w4, P.DT); w4.events.length=0; var b7=w4.balls[0]; if(!b7) break; if (b7.y > post.y + 70 && b7.x > midX - 12) passed=true; }
        if (passed) pass++;
      }
      row[kind]={pass:pass, gap:gapV, postX:postX};
    });
    out.gap[st4]=row;
  }
  return JSON.stringify(out);
})()
'''
la = json.loads(ctx.eval(LAUNCH))
print('jitter', la['jitter'])
chk('C6-1 vy 랜덤 편차 ±6% 범위(풀차지) & MIN 이상', la['jitter']['fullAboveMin'] and 0.05 <= la['jitter']['spreadRatio'] <= 0.13 and la['jitter']['minLaunch'] == 1300, la['jitter'])
chk('C6-2 약한 발사도 MIN_LAUNCH_SPEED(1300) 이상 보장', la['jitter']['weakClamped'] and la['jitter']['weak']['min'] >= 1300, la['jitter']['weak'])
for st in ['1', '2', '3', '4']:
    f = la['full'][st]; w = la['weak'][st]; fh = la['firstHit'][st]; tp = la['trap'][st]
    chk('C6-3 S%s 풀차지 20회: 아치 상단 도달(maxMinY<170) · 게이트 조기 폐쇄 0 · 정체 0 · OOB/NaN 0' % st,
        f['maxMinY'] < 170 and f['entered'] >= 16 and f['earlyClose'] == 0 and f['gateStuck'] == 0 and f['oob'] == 0 and f['nan'] == 0, f)
    chk('C6-4 S%s 게이트 통과 직후 vx 편향 ±40~80' % st, f['biasMin'] is not None and f['biasMax'] is not None and min(abs(f['biasMin']), abs(f['biasMax'])) >= 39.9 and max(abs(f['biasMin']), abs(f['biasMax'])) <= 80.1 and f['closes'] >= 16, {'biasMin': f['biasMin'], 'biasMax': f['biasMax'], 'closes': f['closes']})
    chk('C6-5 S%s 약한 발사(300→1300) 20회: 조기 폐쇄 0 · 정체 0 · 아치 도달(maxMinY<170)' % st,
        w['earlyClose'] == 0 and w['gateStuck'] == 0 and w['maxMinY'] < 170, w)
    chk('C6-6 S%s 첫 bumper/target 충돌 위치 x 분산 (봇 30회: n>=18, std>=12, 범위>=45)' % st,
        fh['n'] >= 18 and fh.get('std', 0) >= 12 and (fh.get('xmax', 0) - fh.get('xmin', 0)) >= 45 and fh['nan'] == 0 and fh['oob'] == 0, fh)
    chk('C6-7 S%s 상단 아치·벽 영구 끼임 0 (12초 발사 20회)' % st, tp['trap'] == 0 and tp['nan'] == 0 and tp['oob'] == 0, tp)
for st in ['1', '2', '3', '4']:
    ro = la['rollover'][st]
    if st == '4':
        chk('C3-2 S4 롤오버 없음(보스)', ro['count'] == 0, ro)
    else:
        chk('C3-1 S%s 롤오버 2개 유지 + 통과 +40점 + vx ±55 유도' % st, ro['count'] == 2 and ro.get('event') and ro.get('scoreDelta') == 40 and abs(ro.get('vxAfter') - ro.get('expectVx', ro.get('vxAfter'))) < 0.2, ro)
for st in ['1', '2', '3']:
    g = la['gap'][st]
    chk('C5-1 S%s 우측 아웃레인 normal 16.0 닫힘(기둥·외벽 통과 0/8)' % st, g['normal']['gap'] == 16.0 and g['normal']['pass'] == 0, g['normal'])
    chk('C5-2 S%s 우측 아웃레인 elite 22.0 개방(통과 >=5/8)' % st, g['elite']['gap'] == 22.0 and g['elite']['pass'] >= 5, g['elite'])

# E. 보스 팝업 좌표 (collision 레벨)
BOSS = r'''
(function(){
  var G=PinballGame, C=PinballCollision;
  var run=G.createRun(77); G.beginRun(run); run.phaseNo=1; G.startNode(run,'boss'); run.bossMaxHp=9999; run.bossHp=9999;
  var ts=run.world.table.targets, bi=ts.length-1, bt=ts[bi];
  var out={bossX:+bt.x.toFixed(1), bossY:bt.y, bossR:bt.r};
  for (var i=0;i<5;i++) C.damageBoss(run, 10, false);
  var bd=run.popups.filter(function(p){return p.kind==='bossDamage';});
  out.bdCount=bd.length; out.bdY=bd.map(function(p){return +p.y.toFixed(1);}); out.bdX=bd.map(function(p){return +p.x.toFixed(1);});
  run.popups.length=0;
  for (var j=0;j<4;j++){ run.score=0; C.hitTarget(run, bi, {x:bt.x, y:bt.y, power:1, ballId: 1}); }
  var hits=run.popups.filter(function(p){return p.kind==='hit'&&p.bossTarget;});
  out.hitCount=hits.length; out.hitX=hits.map(function(p){return +p.x.toFixed(1);}); out.hitY=hits.map(function(p){return +p.y.toFixed(1);});
  out.sides=hits.map(function(p){return p.bossSide;});
  return JSON.stringify(out);
})()
'''
bs = json.loads(ctx.eval(BOSS))
chk('C2-1 보스 HP 팝업 기본 y = 보스 상단 위 20 (타이틀 아래끝 190과 분리)', all(abs(y - (bs['bossY'] - bs['bossR'] - 20)) < 0.2 for y in bs['bdY']) and min(bs['bdY']) > 190 + 20, bs)
chk('C2-2 보스 점수 팝업 좌/우 번갈아 + y=보스중심-40 + WEAKPOINT(322) 위', bs['hitCount'] >= 2 and abs(bs['hitY'][0] - (bs['bossY'] - 40)) < 0.2 and bs['sides'][0] != bs['sides'][1] and max(bs['hitY']) < 322 - 30, bs)

# ───────────────────────── 시뮬레이션 10판 × 6 (P1~P3 normal/elite) ─────────────────────────
SIM = r'''
(function(n){
  var P=PinballPhysics, C=PinballCollision, E=PinballEffects, G=PinballGame, R=PinballRewards;
  var ids=E.EFFECTS.map(function(d){return d.id;});
  var out={};
  var modes=[['P1normal',1,'normal'],['P1elite',1,'elite'],['P2normal',2,'normal'],['P2elite',2,'elite'],['P3normal',3,'normal'],['P3elite',3,'elite']];
  for (var mi=0; mi<modes.length; mi++){
    var name=modes[mi][0], st=modes[mi][1], kind=modes[mi][2];
    var scores=[], clears=0, fails=0, timeouts=0, stuck=0, nan=0, oob=0, drains=0, maxBalls=0;
    var gArmorD=0, gArmorB=0, gSeqS=0, gSeqC=0, gSeqB=0, gT=0;
    var effByStage = { 1: [], 2: ['N01','S13'], 3: ['N01','S13','R19'] };   // 일반/정예 동일 조건(Phase 진행에 따른 보유 효과 수)
    var effList = effByStage[st] || [];
    for (var ri=0; ri<n; ri++){
      var rng=R.makeRng(810000+st*1000+ri*17+(kind==='elite'?5000:0));
      var run=G.createRun(5000+ri); G.beginRun(run); run.phaseNo=st;
      G.startNode(run, kind);
      if (effList.length){ for (var pi=0; pi<effList.length; pi++) E.addEffect(run.effects, effList[pi]); E.resetForGame(run); }
      var w=run.world, b=w.balls[0]; if(!b) continue;
      P.firePlunger(w, 1500 + rng()*600);
      var hold={L:0,R:0}, cool={L:0,R:0}, stillT=0, wasNaN=false, lastX=b.x, lastY=b.y, launchCd=0;
      var cx=(w.flippers[0].px+w.flippers[1].px)/2;
      var MAX=60*60;
      for (var i=0;i<MAX && run.phase==='playing';i++){
        for (var s2=0;s2<2;s2++){
          var side=s2===0?'L':'R', f=w.flippers[s2];
          if (hold[side]>0){ hold[side]--; if (hold[side]===0) P.setFlipper(w, side, false); }
          if (cool[side]>0) cool[side]--;
          var bb=w.balls[0];
          if (bb && hold[side]===0 && cool[side]===0){
            var onSide = side==='L' ? bb.x<cx : bb.x>cx;
            if (onSide && bb.vy>0 && bb.y>f.py-95 && bb.y<f.py+2){
              var tx=f.px+Math.cos(f.rest)*f.len, ty=f.py+Math.sin(f.rest)*f.len;
              var cp=P.closestOnSegment(bb.x,bb.y,f.px,f.py,tx,ty);
              if (Math.hypot(bb.x-cp.x,bb.y-cp.y)<P.BALL_R+f.r+26){ P.setFlipper(w,side,true); hold[side]=11; cool[side]=20; }
            }
          }
        }
        var lb=P.getLaneBall(w);
        if (lb && Math.abs(lb.vy)<40 && Math.abs(lb.vx)<40 && lb.y>w.table.lane.restY-25){
          launchCd--;
          if (launchCd<=0){ P.firePlunger(w, 1500+rng()*600); launchCd=45; }
        } else launchCd=30;
        G.stepRun(run);
        for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if (!isFinite(bq.x)||!isFinite(bq.y)||!isFinite(bq.vx)||!isFinite(bq.vy)) wasNaN=true; }
        var b0=w.balls[0];
        if (b0){
          var lane=b0.x>w.table.lane.dividerX&&b0.y>w.table.lane.restY-40;
          var sp=Math.hypot(b0.vx,b0.vy)+Math.hypot(b0.x-lastX,b0.y-lastY)*60;
          if (!lane && sp<22) stillT+=P.DT; else stillT=0;
          if (stillT>4){ stuck++; stillT=0; }
          lastX=b0.x; lastY=b0.y;
        }
        if (w.balls.length>maxBalls) maxBalls=w.balls.length;
      }
      scores.push(run.score);
      if (run.phase==='clear') clears++; else if (run.phase==='gameover') fails++; else timeouts++;
      drains += w.stats.drains; oob += w.stats.outOfBounds;
      if (wasNaN) nan++;
      if (run.eliteGimmick){
        gArmorD += run.eliteGimmick.armorDestroys; gArmorB += run.eliteGimmick.armorBonus;
        gSeqS += run.eliteGimmick.seqSteps; gSeqC += run.eliteGimmick.seqCompletes; gSeqB += run.eliteGimmick.seqBonus;
      }
      gT += run.gameTime;
    }
    var sum=0; for (var q=0;q<scores.length;q++) sum+=scores[q];
    out[name]={runs:n, kind:kind, phase:st, scores:scores, avg:Math.round(sum/scores.length), min:Math.min.apply(null,scores), max:Math.max.apply(null,scores),
      clears:clears, fails:fails, timeouts:timeouts, stuck:stuck, nan:nan, oob:oob, drains:drains, maxBalls:maxBalls, avgTime:+(gT/scores.length).toFixed(1),
      gimmick: kind==='elite' ? { armorDestroys:gArmorD, armorBonus:gArmorB, seqSteps:gSeqS, seqCompletes:gSeqC, seqBonus:gSeqB,
        armorAvgPerRun:+(gArmorB/n).toFixed(1), seqAvgPerRun:+(gSeqB/n).toFixed(1), totalAvgPerRun:+((gArmorB+gSeqB)/n).toFixed(1) } : null};
  }
  return JSON.stringify(out);
})
'''
t0 = time.time()
sim = json.loads(ctx.eval('(' + SIM + ')(10)'))
print('sim elapsed %.1fs' % (time.time() - t0))
for k, v in sim.items():
    print('  %-9s avg %6d  min %6d  max %6d  clears %2d/10  fail %2d  timeouts %d  stuck %d nan %d oob %d maxBalls %d avgTime %.1fs' % (
        k, v['avg'], v['min'], v['max'], v['clears'], v['fails'], v['timeouts'], v['stuck'], v['nan'], v['oob'], v['maxBalls'], v['avgTime']),
        ('gimmick armorAvg %.1f seqAvg %.1f total %.1f' % (v['gimmick']['armorAvgPerRun'], v['gimmick']['seqAvgPerRun'], v['gimmick']['totalAvgPerRun'])) if v['gimmick'] else '')
chk('C8-1 60판 전부 stuck/nan/oob 0', all(v['stuck'] == 0 and v['nan'] == 0 and v['oob'] == 0 for v in sim.values()), {k: [v['stuck'], v['nan'], v['oob']] for k, v in sim.items()})
chk('C8-2 멀티볼 캡 3 준수 (전 모드 maxBalls <= 3)', all(v['maxBalls'] <= 3 for v in sim.values()), {k: v['maxBalls'] for k, v in sim.items()})
chk('C8-3 60판 모두 유한 점수(음수/NaN 없음)', all(v['min'] >= 0 and v['max'] < 10**9 for v in sim.values()))

fails = [c for c in checks if not c['pass']]
res = {'summary': '%d/%d PASS' % (len(checks) - len(fails), len(checks)), 'fails': [c['name'] for c in fails], 'checks': checks,
       'multiball': mb, 'launch': la, 'boss': bs, 'sim': sim}
json.dump(res, open(OUT + 'gate_v216_result.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('GATE', res['summary'], res['fails'])
sys.exit(0 if not fails else 1)
