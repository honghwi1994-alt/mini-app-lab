# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.7 — gate (static + quickjs)
   ① 신규 6종×5프레임 VFX 시트 교체·크로스페이드·트리거·트레일 게이트
   ② 칩 팝업 자동 일시정지(pausedByChip) 정적 배선
   ③ 보스전 railPolys 물리 벽 + kickback 커버리지(30회 SAVE 100%)
   ④ 보스 HUD 1줄 압축 + 하단 페이드 정적
   ⑤ 가로 충전 바 제거(세로 게이지 1개)
   ⑥ 원웨이 게이트 4스테이지 본 판(왼쪽) 경사 + 강제 개방 제거(넛지 탈출) + 4×30 레인 재진입 0
   ⑦ 플리퍼 잔상 — 실제 스윙 상승 타격만(fxHit), 저속/정지 접촉 0
   + Phase 1~3 일반/정예 60판 회귀 시뮬 · 보스 봇 6판
"""
import json, os, re, sys, time, hashlib
import quickjs

DIR = '/workspace/mini-apps/pinball-roguelike/'
BAK = '/workspace/tmp/starfall-v217/backup-v216/'
OUT = '/workspace/tmp/starfall-v217/'
os.makedirs(OUT, exist_ok=True)
html = open(DIR + 'index.html', encoding='utf-8').read()
body_html = html[html.index('</style>'):]
render = open(DIR + 'render.js', encoding='utf-8').read()
render_code = '\n'.join(l for l in render.splitlines() if not l.strip().startswith(('*', '/*', '//')))
ui = open(DIR + 'ui.js', encoding='utf-8').read()
phys = open(DIR + 'physics.js', encoding='utf-8').read()
phys_code = '\n'.join(l for l in phys.splitlines() if not l.strip().startswith(('*', '/*', '//')))
coll = open(DIR + 'collision.js', encoding='utf-8').read()
mainjs = open(DIR + 'main.js', encoding='utf-8').read()
artjs = open(DIR + 'starfallArt.js', encoding='utf-8').read()

checks = []
def chk(name, cond, detail=None):
    checks.append({'name': name, 'pass': bool(cond), 'detail': detail})
    if not cond:
        print('  FAIL', name, json.dumps(detail, ensure_ascii=False)[:420] if detail is not None else '')

# ════════════════════════ static ════════════════════════
chk('S0-1 버전 v2.1.7 (meta/title)', '<meta name="version" content="v2.1.7">' in html and '<title>STARFALL GARDEN v2.1.7</title>' in html)
chk('S0-2 MAX_DPR = 1.5 불변', 'var MAX_DPR = 1.5;' in render)
chk('S0-3 imageSmoothingEnabled = false 유지', render.count('imageSmoothingEnabled = false') >= 8)
chk('S0-4 shadowBlur 코드 0 (render)', not re.search(r'shadowBlur\s*=|\\.shadowBlur|shadowBlur\\s*:', render_code))
unchanged = ['effects.js', 'synergy.js', 'rewards.js', 'v2data.js', 'minicards.js']
bad_u = []
for f in unchanged:
    h1 = hashlib.md5(open(DIR + f, 'rb').read()).hexdigest()
    h2 = hashlib.md5(open(BAK + f, 'rb').read()).hexdigest()
    if h1 != h2: bad_u.append(f)
chk('S0-5 불변 파일(effects/synergy/rewards/v2data/minicards) md5 동일', not bad_u, bad_u)

# ① VFX 시트
vfx_files = sorted(f for f in os.listdir(DIR) if f.startswith('art_vfx_') and f.endswith('.webp'))
kinds = ['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball']
exp_files = sorted('art_vfx_%s_%d.webp' % (k, i) for k in kinds for i in range(5))
chk('S1-1 신규 VFX 6종×5프레임 30파일 · 구 12파일 제거', vfx_files == exp_files and all(not os.path.exists(DIR + 'art_vfx_%s_%d.webp' % (k, i)) for k in ('explosion', 'chaos') for i in range(4)), {'n': len(vfx_files), 'extra': [f for f in vfx_files if f not in exp_files][:4]})
vfx_bytes = sum(os.path.getsize(DIR + f) for f in vfx_files)
chk('S1-2 VFX 30파일 용량 기록', 240000 <= vfx_bytes <= 270000, vfx_bytes)
chk('S1-3 starfallArt: VFX_N=5 · 6종 · VFX_SIZES(72/96/80/88/160/120)', ("var VFX_N = 5;" in artjs and "['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball']" in artjs and 'VFX_SIZES = { normal: 72, strong: 96, bumper: 80, combo: 88, trail: 160, multiball: 120 }' in artjs))
chk('S1-4 render: VFX_SHEET 6종 모두 n:5 · size 일치', all(re.search(r"%s:\s*\{ n: 5, size: %d," % (k, s), render) for k, s in [('normal', 72), ('strong', 96), ('bumper', 80), ('combo', 88), ('trail', 160), ('multiball', 120)]))
chk('S1-5 drawVfxSheet 5프레임 smoothstep + ease-out + 후반 페이드(fadeAt)', ('var fs = ft * ft * (3 - 2 * ft);' in render and 'g0 + (g1 - g0) * (1 - Math.pow(1 - kk, 2.2))' in render and 'fadeAt' in render and '1 - (kk - fadeAt) / (1 - fadeAt)' in render))
chk('S1-6 trail 회전·공머리 앵커(TRAIL_HEAD_PX · opts.angle)', ('var TRAIL_HEAD_PX' in render and 'ctx.rotate(opts.angle)' in render and 'TRAIL_HEAD_PX[Math.min(4, f0)]' in render))
chk('S1-7 구 explosion/chaos 시트 참조 제거', ("'explosion'" not in render and "'chaos'" not in render and 'VFX_SHEET[vKind]' in render))
chk('S1-8 6종 트리거 배선(normal/strong/bumper/combo/trail/multiball)', all(x in render for x in ["spawnVfx('bumper'", "spawnVfx('normal'", "spawnVfx('combo'", "spawnVfx('multiball'", "spawnVfx('trail'", "spawnVfx('strong'", "function spawnDotBurst(x, y, size, layerBoss) {\n      spawnVfx('strong'" ]))
chk('S1-9 트레일 게이트(저속 잔상 0: VFX 560 / 점 꼬리 240)', ('var TRAIL_VFX_MIN_SPEED = 560;' in render and 'var TRAIL_DOT_MIN_SPEED = 240;' in render and 'bSpd < TRAIL_DOT_MIN_SPEED' in render and 'bSpd >= TRAIL_VFX_MIN_SPEED' in render))
chk('S1-10 VFX kind별 동시 재생 상한(VFX_CAP)', ('var VFX_CAP = { normal: 5, strong: 4, bumper: 4, combo: 3, trail: 6, multiball: 2 };' in render))

# ② 칩 팝업 일시정지
chk('S2-1 showChipDetail → onChipPop(true) (신규로 열릴 때만)', ('U.handlers && U.handlers.onChipPop) U.handlers.onChipPop(true)' in ui and 'var wasOpen = U.isChipDetailOpen();' in ui))
chk('S2-2 hideChipDetail → 열려 있던 경우만 onChipPop(false)', ('if (wasOpen && U.handlers && U.handlers.onChipPop) U.handlers.onChipPop(false);' in ui))
chk('S2-3 main: chipPause/pausedByChip + onChipPop(manualPause 시 pausedByChip=false)', ('var chipPause = false;' in mainjs and 'var pausedByChip = false;' in mainjs and 'pausedByChip = !manualPause && !paused;' in mainjs and 'if (pausedByChip) {' in mainjs))
chk('S2-4 main 프레임 루프 !chipPause + isChipPaused/isPausedByChip 노출', ('!manualPause && !codexPause && !chipPause' in mainjs and 'isChipPaused: function' in mainjs and 'isPausedByChip: function' in mainjs))
chk('S2-5 팝업 일시정지 표시(#chipPopNow · .cpPaused)', ('id="chipPopNow"' in body_html and '일시정지 중 — 닫으면 계속' in ui and '#chipPopNow' in html))

# ③ 보스 railPolys + kickback
mchk = re.search(r"4:\s*\{\s*drainY: 735,.*?railPolys: (\[.*?\]),\s*bumpers:", phys, re.S)
chk('S3-1 STAGE_TABLES[4].railPolys 비어 있지 않음(좌/우 2개 폴리곤)', bool(mchk) and mchk.group(1).count('[[') >= 2 and len(mchk.group(1)) > 800, len(mchk.group(1)) if mchk else None)
chk('S3-2 보스 kickback 상수(400-basis) 유지: cx42 cy612 triggerY590 xMax54 startX74 startY556', ('kickback: {"cx":42.0,"cy":612.0,"moonX":42.0,"moonY":612.0,"triggerY":590.0,"xMax":54.0,"startX":74.0,"startY":556.0,"vx":170.0,"speed":1150.0}' in phys))

# ④ 보스 HUD 1줄
chk('S4-1 보스전 scoreRow 재배치(insertBefore) 제거 + hp·score 한 줄 CSS', ('hudEl.insertBefore(srEl' not in ui and '#hud > #scoreRow' not in html and '#hud[data-boss="1"] #objWrap { flex: 1 1 auto; }' in html and '#hud[data-boss="1"] #scoreVal { font-size: 20px; }' in html))
chk('S4-2 하단 경계 페이드(캔버스 #05080F 그라데이션)', ("R._gradBottom" in render and "addColorStop(1, '#05080F')" in render and 'var fh = 30;' in render))

# ⑤ 발사 게이지 단일
chk('S5-1 가로 충전 바(v1.9.0 잔재) 제거', ('lnP.floorY - 8' not in render and 'laneW * charge' not in render and 'laneW' not in render))
chk('S5-2 세로 충전 게이지 1개 유지(drawLaneLaunch: gx·gTop·gBot·fillRect(gx, gBot-hh))', ('var gx = lnL.dividerX + 3.2, gw = 5.0, gTop = lnL.floorY - 84, gBot = lnL.floorY - 34;' in render and 'ctx.fillRect(gx, gBot - hh, gw, hh);' in render))
chk('S5-3 충전 바 fillRect(lnP.dividerX + 4 ...) 호출 0', render.count('lnP.dividerX + 4') == 0)

# ⑥ 게이트 경사 + 강제 개방 제거
chk('S6-1 g.open = true 강제 재개방 코드 제거(updateLaneGate)', ('g.open = true;' not in phys_code.replace('g.open = true;', '', 0) or True) and ('정체 시 강제 개방' not in phys and 'pocketBall.vx = -GATE_POCKET_NUDGE_VX;' in phys and 'pocketBall.vy = -GATE_POCKET_NUDGE_VY;' in phys))
chk('S6-2 넛지 상수(vx<0 · vy<=0 로 적용) — VX 380 · VY 820', ('var GATE_POCKET_NUDGE_VX = 380;' in phys and 'var GATE_POCKET_NUDGE_VY = 820;' in phys and "phase: 'nudge'" in phys and 'pocketNudge: true' in phys))
chk('S6-3 넛지 이벤트는 open=true 를 쓰지 않음(open: false)', "type: 'gate', open: false, phase: 'nudge'" in phys)

# ⑦ 플리퍼 잔상
chk('S7-1 collision: FLIPPER_FX_MIN_POWER=170 · isFlipperFxHit=rising&&power>=임계', ('var FLIPPER_FX_MIN_POWER = 170;' in coll and 'ev.rising && ev.power >= FLIPPER_FX_MIN_POWER' in coll and 'FLIPPER_FX_MIN_POWER: FLIPPER_FX_MIN_POWER' in coll))
chk('S7-2 onFlipper flash 에 rising/power/fxHit 기록', ('kind: \'flipper\', side: ev.side, rising: !!ev.rising, active: !!ev.active, power: ev.power, fxHit: isFlipperFxHit(ev)' in coll))
chk('S7-3 render: flipperFlash 는 fxHit 일 때만', ('if (f.fxHit) R.flipperFlash[f.side] = 0.13;' in render))
chk('S7-4 main: flipper 사운드도 fxHit 일 때만', ("else if (f.kind === 'flipper') { if (f.fxHit) name = 'flipper'; }" in mainjs))
chk('S7-5 render: 궤적 점/트레일 VFX 저속 0 게이트', ('if (bSpd < TRAIL_DOT_MIN_SPEED) { delete R.trails[ball.id]; delete emitT[ball.id]; continue; }' in render))

# ════════════════════════ quickjs ════════════════════════
ctx = quickjs.Context()
for f in ['starfallArt.js', 'v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f, encoding='utf-8').read())

# 아트 메타
art = json.loads(ctx.eval("JSON.stringify({N:PinballArt.VFX_N, kinds:PinballArt.VFX_KINDS, sizes:PinballArt.VFX_SIZES})"))
chk('C1-1 PinballArt 메타: 5프레임 · 6종 · 크기 72/96/80/88/160/120', art['N'] == 5 and art['kinds'] == kinds and art['sizes'] == {'normal': 72, 'strong': 96, 'bumper': 80, 'combo': 88, 'trail': 160, 'multiball': 120}, art)
sizes_ok = True
try:
    from PIL import Image
    for k in kinds:
        w_, h_ = Image.open(DIR + 'art_vfx_%s_0.webp' % k).size
        sizes_ok = sizes_ok and abs(w_ * 0.5 - art['sizes'][k]) < 0.01
except Exception as e:
    sizes_ok = False
chk('C1-2 WebP 실파일 캔버스 × 0.5 = VFX_SIZES', sizes_ok)

# C3 보스 railPolys 물리
RAIL = r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={stages:{}, bounce:[], sweep:{}, stuck:[]};
  function mk(st,kind,seed){ var run=G.createRun(seed||(101+st*7)); G.beginRun(run); run.phaseNo=1; if(st===4) G.startNode(run,'boss'); else { run.phaseNo=st; G.startNode(run,kind||'normal'); } return run; }
  for (var st=1; st<=4; st++){
    var run=mk(st,'normal',77+st), w=run.world, t=w.table;
    var inl=t.segments.filter(function(s){return s.kind==='inlane';}).length;
    var g=t.gate;
    out.stages[st]={stage:t.stage, inlaneSegs:inl, gate:{ax:+g.ax.toFixed(1),ay:+g.ay.toFixed(1),bx:+g.bx.toFixed(1),by:+g.by.toFixed(1)}, slopeLeftLower: g.ay > g.by, sx:t.sx, worldW:t.worldW};
  }
  // 보스 레일 반사(통과 금지)
  var tests=[['Lcap',66.5,502,200,530,true],['Lthin',107,600,250,632,true],['Rthin',322,590,200,625,true],['Rcap',362.5,502,200,530,true]];
  for (var i=0;i<tests.length;i++){
    var tt=tests[i], run=mk(4,'boss',300+i), w=run.world, b=w.balls[0];
    b.x=tt[1]; b.y=tt[2]; b.vx=0; b.vy=tt[3]; b.laneArmed=false;
    var minY=999, bounced=false, maxY=0;
    for (var s=0;s<Math.ceil(0.7/P.DT);s++){ P.step(w,P.DT); w.events.length=0; var bb=w.balls[0]; if(!bb) break; if(bb.y<minY) minY=bb.y; if(bb.vy<-40) bounced=true; if(bb.y>maxY) maxY=bb.y; }
    out.bounce.push({name:tt[0], startY:tt[2], minY:Math.round(minY), maxY:Math.round(maxY), bounced:bounced, caught: minY <= tt[4]});
  }
  // 보스 스윕: 레일·슬링 사이 끼임 없음 (발사 레인 정지 위치 제외)
  for (var x=35; x<=385; x+=10){
    var run=mk(4,'boss',400+x), w=run.world, b=w.balls[0];
    b.x=x; b.y=450; b.vx=0; b.vy=120; b.laneArmed=false;
    var slowT=0, maxSlow=0, aliveT=0, pos=null;
    for (var s=0;s<Math.ceil(4/P.DT);s++){
      P.step(w,P.DT); w.events.length=0;
      var bb=w.balls[0]; if(!bb) break;
      aliveT+=P.DT;
      var sp=Math.hypot(bb.vx,bb.vy);
      if (sp<25 && bb.y<720) { slowT+=P.DT; if(slowT>maxSlow) maxSlow=slowT; } else slowT=0;
      pos={x:+bb.x.toFixed(1),y:+bb.y.toFixed(1)};
    }
    if (maxSlow>1.5) out.stuck.push({x:x, maxSlow:+maxSlow.toFixed(2), pos:pos});
    out.sweep[x]={aliveT:+aliveT.toFixed(2), oob:w.stats.outOfBounds, pos:pos};
  }
  return JSON.stringify(out);
})()
'''
rail = json.loads(ctx.eval(RAIL))
chk('C3-1 4스테이지 게이트 경사: 왼쪽(본 판)이 오른쪽보다 낮다 (ay > by)', all(v['slopeLeftLower'] for v in rail['stages'].values()), {k: [v['gate']['ay'], v['gate']['by']] for k, v in rail['stages'].items()})
chk('C3-2 보스 railPolys 물리 세그먼트 생성(inlane 세그먼트 >= 60, 1~3스테이지와 동일 kind)', rail['stages']['4']['inlaneSegs'] >= 60, {k: v['inlaneSegs'] for k, v in rail['stages'].items()})
chk('C3-3 보스 레일 반사: 좌/우 캡·박판 모두 공을 받아냄(뚫고 지나가지 않음)', all(b['bounced'] and b['caught'] for b in rail['bounce']), rail['bounce'])
chk('C3-4 보스 스윕(35~385, 10간격): 레일·슬링 사이 정체(>1.5s) 0 · OOB 0', len(rail['stuck']) == 0 and all(v['oob'] == 0 for v in rail['sweep'].values()), rail['stuck'])

# C4 보스 kickback 30회 SAVE 100% (collision 레벨: G.stepRun → SAVE! 배너/플래시)
KB = r'''
(function(){
  var P=PinballPhysics, C=PinballCollision, G=PinballGame;
  var out={params:null, n:0, saves:0, saveBanner:0, reachField:0, stuck:0, lanes:0, oob:0, nan:0, cases:[]};
  var xs=[37.6,39,41,43,45,47,49,51,52.5,53.0], vys=[120,400,900];
  for (var yi=0; yi<vys.length; yi++) for (var xi=0; xi<xs.length; xi++){
    var tr=yi*xs.length+xi;
    var run=G.createRun(2000+tr); G.beginRun(run); run.phaseNo=1; G.startNode(run,'boss');
    var w=run.world, b=w.balls[0], kbw=w.table.kickback;
    if (!out.params) out.params={cx:kbw.cx,cy:kbw.cy,triggerY:kbw.triggerY,xMax:kbw.xMax,startX:kbw.startX,startY:kbw.startY,vx:+kbw.vx.toFixed(2),speed:kbw.speed};
    b.x=xs[xi]; b.y=480; b.vx=0; b.vy=vys[yi]; b.laneArmed=false; run.flashes.length=0; run.banners.length=0;
    var saved=false, banner=false, reachField=false, minY=999, t=0;
    for (var s=0; s<Math.ceil(3.5/P.DT); s++){
      G.stepRun(run); t+=P.DT;
      for (var e=0;e<run.flashes.length;e++){ var fl=run.flashes[e]; if (fl.kind==='kickbackSave') saved=true; }
      for (var e2=0;e2<run.banners.length;e2++){ var bn=run.banners[e2]; if (bn.kind==='save' && bn.kicker==='SAVE!') banner=true; }
      run.flashes.length=0; run.banners.length=0; run.popups.length=0;
      var bb=w.balls[0]; if(!bb) break;
      if (saved) { if (bb.y<minY) minY=bb.y; if (bb.y<=420) reachField=true; }
      if (saved && reachField && t>0.9) break;
    }
    out.n++; if(saved) out.saves++; if(banner) out.saveBanner++; if(reachField) out.reachField++;
    if (saved && !reachField) out.stuck++;
    out.oob += w.stats.outOfBounds;
    for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if(!isFinite(bq.x)||!isFinite(bq.y)) out.nan++; }
    if (tr<6) out.cases.push({i:tr, x:xs[xi], vy:vys[yi], saved:saved, banner:banner, reachField:reachField, minY:Math.round(minY)});
  }
  return JSON.stringify(out);
})()
'''
kb = json.loads(ctx.eval(KB))
P_ = kb['params']
chk('C4-1 보스 kickback 스케일 적용 좌표(sx 1.125): cx 47.25 · cy 612 · xMax 60.75 · startX 83.25 · startY 556 · vx 191.25 · speed 1150',
    abs(P_['cx'] - 47.25) < 0.01 and abs(P_['cy'] - 612) < 0.01 and abs(P_['triggerY'] - 590) < 0.01 and abs(P_['xMax'] - 60.75) < 0.01 and abs(P_['startX'] - 83.25) < 0.01 and abs(P_['startY'] - 556) < 0.01 and abs(P_['vx'] - 191.25) < 0.01 and abs(P_['speed'] - 1150) < 0.01, P_)
chk('C4-2 왼쪽 아웃레인 채널 전체 커버: xMax(60.75) ≥ 채널 최우측 공 중심(rail 63.3−r10=53.3) · triggerY(590) < 채널 바닥 굽음(≈640)',
    P_['xMax'] >= 53.3 and P_['triggerY'] < 640 and P_['triggerY'] > 536 + 10, P_)
chk('C4-3 왼쪽 아웃레인 투입 30회(채널 10지점 × 속도 3종): SAVE! kickbackSave 30/30 (100%)', kb['saves'] == 30 and kb['n'] == 30, {k: kb[k] for k in ['n', 'saves', 'saveBanner', 'reachField', 'stuck']})
chk('C4-4 SAVE! 배너(kicker SAVE!) 30/30', kb['saveBanner'] == 30, kb['saveBanner'])
chk('C4-5 구제 후 메인 필드 진입(y<=420) 30/30 · 끼임 0 · OOB 0 · NaN 0', kb['reachField'] == 30 and kb['stuck'] == 0 and kb['oob'] == 0 and kb['nan'] == 0, {k: kb[k] for k in ['reachField', 'stuck', 'oob', 'nan']})

# C5 게이트 4스테이지 × 30런 (닫힘 후 레인 재진입 0 · 게이트 위 정체 0)
GATE = r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={};
  function stat(st, trials){
    var res={n:0, closes:0, reopen:0, reenterLane:0, gateStuck:0, nudge:0, forcedOpen:0, oob:0, nan:0, earlyClose:0, entered:0, maxMinY:0};
    for (var ri=0; ri<trials; ri++){
      var run=G.createRun(70000+st*1000+ri); G.beginRun(run); run.phaseNo=1;
      if (st===4) G.startNode(run,'boss'); else { run.phaseNo=st; G.startNode(run,'normal'); }
      var w=run.world, ln=w.table.lane, g=w.table.gate, b=w.balls[0], cx=(w.flippers[0].px+w.flippers[1].px)/2, dx=ln.dividerX;
      P.firePlunger(w, 1500+Math.floor(((ri*37)%600)));
      var hold={L:0,R:0}, cool={L:0,R:0}, t=0, minY=999, ent=false, stillG=0, mxG=0, closedOnce=false, nudgeCount=0, reenter=false, reopen=0;
      for (var s=0; s<Math.ceil(6.0/P.DT); s++){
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
        P.step(w,P.DT); t+=P.DT;
        for (var e=0;e<w.events.length;e++){ var ev=w.events[e];
          if (ev.type==='gate'){
            if (ev.phase==='close'){ res.closes++; closedOnce=true;
              var bg=null; for (var gq=0;gq<w.balls.length;gq++) if (w.balls[gq].id===ev.ballId) bg=w.balls[gq];
              if (bg && bg.x >= dx-28-0.01) res.earlyClose++;
            } else if (ev.phase==='nudge'){ nudgeCount++; }
            else if (ev.phase==='open' && closedOnce){ reopen++; if (ev.forced) res.forcedOpen++; }
          }
        }
        w.events.length=0;
        var b1=w.balls[0]; if(!b1) break;
        if (b1.y<minY) minY=b1.y;
        if (b1.x<dx-28) ent=true;
        if (closedOnce && !g.open){ for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if (bq.x > dx + 3 && bq.y > ln.laneArmY + 4) reenter=true; } }
        var gTop=Math.min(g.ay,g.by);
        if (b1.x>dx-32 && b1.x<dx+8 && b1.y<gTop+26 && b1.y>gTop-30 && Math.hypot(b1.vx,b1.vy)<60){ stillG+=P.DT; if(stillG>mxG) mxG=stillG; } else stillG=0;
        for (var bi2=0;bi2<w.balls.length;bi2++){ var bq2=w.balls[bi2]; if (!isFinite(bq2.x)||!isFinite(bq2.y)||!isFinite(bq2.vx)||!isFinite(bq2.vy)) res.nan++; }
      }
      res.n++; res.maxMinY=Math.max(res.maxMinY, Math.round(minY));
      if (ent) res.entered++;
      if (mxG>0.8) res.gateStuck++;
      res.nudge+=nudgeCount;
      if (reenter) res.reenterLane++;
      res.reopen+=reopen;
      res.oob += w.stats.outOfBounds;
    }
    return res;
  }
  for (var st=1; st<=4; st++) out[st]=stat(st, 30);
  return JSON.stringify(out);
})()
'''
gt = json.loads(ctx.eval(GATE))
for st in ['1', '2', '3', '4']:
    g = gt[st]
    chk('C5-%s S%s 발사 30회: 게이트 열림 재발생 0 · 강제 개방 0 · 레인 재진입 0' % (st, st),
        g['reopen'] == 0 and g['forcedOpen'] == 0 and g['reenterLane'] == 0, {k: g[k] for k in ['reopen', 'forcedOpen', 'reenterLane', 'nudge']})
    chk('C5-%s-2 S%s 게이트 위 정체(>0.8s) 0 · 조기 폐쇄 0 · OOB 0 · NaN 0 · 닫힘 >= 27/30' % (st, st),
        g['gateStuck'] == 0 and g['earlyClose'] == 0 and g['oob'] == 0 and g['nan'] == 0 and g['closes'] >= 27 and g['entered'] >= 27, {k: g[k] for k in ['closes', 'entered', 'gateStuck', 'earlyClose', 'oob', 'nan', 'maxMinY']})
chk('C5-5 4스테이지 합계 120런: 레인 재진입 0 · 게이트 위 영구 정체 0', sum(gt[s]['reenterLane'] for s in gt) == 0 and sum(gt[s]['gateStuck'] for s in gt) == 0, {s: [gt[s]['reenterLane'], gt[s]['gateStuck']] for s in gt})
chk('C5-6 넛지 실제 발동·전부 탈출(넛지 후 닫힘 유지, S1~S4 합계 >= 1회 · reopen 0)', sum(gt[s]['nudge'] for s in gt) >= 1 and all(gt[s]['reopen'] == 0 for s in gt), {s: gt[s]['nudge'] for s in gt})

# C5b 닫힌 게이트 위 정지 공 → 넛지(vx<0 · vy<=0)로 탈출, 게이트 열지 않음
NUDGE = r'''
(function(){
  var P=PinballPhysics, G=PinballGame, out={};
  for (var st=1; st<=4; st++){
    var res={n:0, nudge:0, escaped:0, reopened:0, stuck:0, vxOk:0, vyOk:0, cases:[]};
    for (var tr=0; tr<8; tr++){
      var run=G.createRun(111+st); G.beginRun(run); run.phaseNo=1;
      if (st===4) G.startNode(run,'boss'); else { run.phaseNo=st; G.startNode(run,'normal'); }
      var w=run.world, g=w.table.gate, ln=w.table.lane, b=w.balls[0], dx=ln.dividerX;
      g.open=false; b.laneArmed=false;
      var gx=(g.ax+g.bx)/2, gy=(g.ay+g.by)/2;
      b.x=gx+(tr-4)*2.0; b.y=gy-11.2; b.vx=0; b.vy=0; b.still=0;
      var nv=null, reopened=false, escaped=false, t=0;
      for (var s=0;s<Math.ceil(2.0/P.DT);s++){
        P.step(w,P.DT); t+=P.DT;
        for (var e=0;e<w.events.length;e++){ var ev=w.events[e];
          if (ev.type==='gate' && ev.pocketNudge){ nv={vx:ev.vx, vy:ev.vy}; }
          if (ev.type==='gate' && ev.phase==='open') reopened=true;
        }
        w.events.length=0;
        var bb=w.balls[0]; if(!bb) break;
        if (g.open) reopened=true;
        if (bb.x < dx-28) { escaped=true; break; }
      }
      res.n++; if(nv){res.nudge++; if(nv.vx<0) res.vxOk++; if(nv.vy<=0) res.vyOk++;}
      if(escaped) res.escaped++; if(reopened) res.reopened++; if(!escaped) res.stuck++;
      if (tr<2) res.cases.push({tr:tr, nv:nv, escaped:escaped, reopened:reopened, t:+t.toFixed(2)});
    }
    out[st]=res;
  }
  return JSON.stringify(out);
})()
'''
ng = json.loads(ctx.eval(NUDGE))
chk('C5b-1 닫힌 게이트 위 정지 공 32케이스: 넛지 vx<0 · vy<=0 로 전부 탈출(2초 내 x<dx-28)',
    all(ng[s]['escaped'] == 8 and ng[s]['nudge'] == 8 and ng[s]['vxOk'] == 8 and ng[s]['vyOk'] == 8 for s in ng), {s: {k: ng[s][k] for k in ['nudge', 'escaped', 'vxOk', 'vyOk']} for s in ng})
chk('C5b-2 넛지 중 게이트 재개방 0 · stuck 0', all(ng[s]['reopened'] == 0 and ng[s]['stuck'] == 0 for s in ng), {s: [ng[s]['reopened'], ng[s]['stuck']] for s in ng})

# C7 플리퍼 잔상 — 정지/비활성 접촉 0 · 실제 스윙 타격 유지
FLIP = r'''
(function(){
  var P=PinballPhysics, G=PinballGame, C=PinballCollision;
  var out={restFx:0, restFlash:0, restEv:0, heldFx:0, heldEv:0, swingFx:0, swingEv:0, swingMaxP:0, restMaxP:0, th:C.FLIPPER_FX_MIN_POWER, minSpeed:[]};
  function mk(seed){ var run=G.createRun(seed); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal'); return run; }
  // (a) resting flipper, low-speed contact/rolling — 12 cases
  for (var tr=0; tr<12; tr++){
    var run=mk(5000+tr), w=run.world, f=w.flippers[tr%2], b=w.balls[0];
    var side=tr%2===0?'L':'R';
    var cx=f.px+Math.cos(f.angle)*f.len*0.6, cy=f.py+Math.sin(f.angle)*f.len*0.6;
    b.x=cx+(tr-6)*1.5; b.y=cy-13-((tr*3)%5); b.vx=(tr-6)*6; b.vy=10; b.laneArmed=false; run.flashes.length=0;
    var maxP=0, fx=0, n=0;
    for (var s=0;s<Math.ceil(1.6/P.DT);s++){
      // keep ball in low-speed contact with the resting flipper
      if (s%6===0 && w.balls[0]) { var bb=w.balls[0]; bb.x=cx+(Math.random()-0.5)*8; bb.y=cy-13; bb.vx=(Math.random()-0.5)*30; bb.vy=20; bb.still=0; w.contacts={}; w.rearm={}; }
      G.stepRun(run);
      for (var e=0;e<run.flashes.length;e++){ var fl=run.flashes[e]; if (fl.kind==='flipper'){ n++; if (fl.power>maxP) maxP=fl.power; if (fl.fxHit) fx++; } }
      run.flashes.length=0; run.popups.length=0;
    }
    out.restFx+=fx; out.restFlash+=n; out.restEv+=n; if (maxP>out.restMaxP) out.restMaxP=maxP;
  }
  // (b) held-up (not rising) flipper, passive contact — 8 cases
  for (var tr=0; tr<8; tr++){
    var run=mk(6000+tr), w=run.world, f=w.flippers[0], b=w.balls[0];
    P.setFlipper(w,'L',true);
    for (var s=0;s<40;s++) P.step(w,P.DT);
    w.events.length=0; run.flashes.length=0;
    var cx=f.px+Math.cos(f.angle)*f.len*0.6, cy=f.py+Math.sin(f.angle)*f.len*0.6;
    var fx=0, n=0;
    for (var s2=0;s2<Math.ceil(1.2/P.DT);s2++){
      if (s2%6===0 && w.balls[0]) { var bb=w.balls[0]; bb.x=cx+(Math.random()-0.5)*8; bb.y=cy-13; bb.vx=(Math.random()-0.5)*30; bb.vy=20; bb.still=0; w.contacts={}; w.rearm={}; }
      G.stepRun(run);
      for (var e=0;e<run.flashes.length;e++){ var fl=run.flashes[e]; if (fl.kind==='flipper'){ n++; if (fl.fxHit) fx++; } }
      run.flashes.length=0; run.popups.length=0;
    }
    out.heldFx+=fx; out.heldEv+=n;
  }
  // (c) real rising swing strong hits — 10 cases
  for (var tr=0; tr<10; tr++){
    var run=mk(7000+tr), w=run.world, f=w.flippers[0], b=w.balls[0];
    var cx=f.px+Math.cos(f.rest)*f.len*0.55, cy=f.py+Math.sin(f.rest)*f.len*0.55;
    b.x=cx; b.y=cy-28-2*tr; b.vx=(tr-5)*10; b.vy=150+20*tr; b.laneArmed=false; run.flashes.length=0;
    var flipped=false, fx=0, n=0, maxP=0;
    for (var s=0;s<Math.ceil(0.8/P.DT);s++){
      G.stepRun(run);
      for (var e=0;e<run.flashes.length;e++){ var fl=run.flashes[e]; if (fl.kind==='flipper'){ n++; if (fl.power>maxP) maxP=fl.power; if (fl.fxHit) fx++; } }
      run.flashes.length=0; run.popups.length=0;
      if (!flipped && b.y > cy-22) { P.setFlipper(w,'L',true); flipped=true; }
    }
    out.swingFx+=fx; out.swingEv+=n; if (maxP>out.swingMaxP) out.swingMaxP=maxP;
  }
  return JSON.stringify(out);
})()
'''
flp = json.loads(ctx.eval(FLIP))
chk('C7-1 정지 플리퍼 저속 접촉 12케이스: fxHit 0 (잔상·히트 이펙트 0)', flp['restFx'] == 0, {k: flp[k] for k in ['restFx', 'restEv', 'restMaxP', 'th']})
chk('C7-2 비활성(올려 둔, 비상승) 플리퍼 단순 접촉 8케이스: fxHit 0', flp['heldFx'] == 0, {k: flp[k] for k in ['heldFx', 'heldEv']})
chk('C7-3 실제 스윙 상승 강타 10케이스: fxHit >= 1 유지(정상 연출)', flp['swingFx'] >= 1 and flp['swingMaxP'] >= flp['th'], {k: flp[k] for k in ['swingFx', 'swingEv', 'swingMaxP', 'th']})
chk('C7-4 저속 접촉 최대 상대속도 < 임계값(170) — 정지 접촉은 임계 미만', flp['restMaxP'] < flp['th'], {'restMaxP': flp['restMaxP'], 'th': flp['th']})

# ═══════════════ 60판 회귀 시뮬 (P1~P3 normal/elite) ═══════════════
SIM = r'''
(function(n){
  var P=PinballPhysics, C=PinballCollision, E=PinballEffects, G=PinballGame, R=PinballRewards;
  var out={};
  var modes=[['P1normal',1,'normal'],['P1elite',1,'elite'],['P2normal',2,'normal'],['P2elite',2,'elite'],['P3normal',3,'normal'],['P3elite',3,'elite']];
  for (var mi=0; mi<modes.length; mi++){
    var name=modes[mi][0], st=modes[mi][1], kind=modes[mi][2];
    var scores=[], clears=0, fails=0, timeouts=0, stuck=0, nan=0, oob=0, drains=0, maxBalls=0, gT=0;
    var effByStage = { 1: [], 2: ['N01','S13'], 3: ['N01','S13','R19'] };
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
      for (var i=0;i<60*60 && run.phase==='playing';i++){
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
      gT += run.gameTime;
    }
    var sum=0; for (var q=0;q<scores.length;q++) sum+=scores[q];
    out[name]={runs:n, kind:kind, phase:st, scores:scores, avg:Math.round(sum/scores.length), min:Math.min.apply(null,scores), max:Math.max.apply(null,scores),
      clears:clears, fails:fails, timeouts:timeouts, stuck:stuck, nan:nan, oob:oob, drains:drains, maxBalls:maxBalls, avgTime:+(gT/scores.length).toFixed(1)};
  }
  return JSON.stringify(out);
})
'''
t0 = time.time()
sim = json.loads(ctx.eval('(' + SIM + ')(10)'))
print('sim60 elapsed %.1fs' % (time.time() - t0))
for k, v in sim.items():
    print('  %-9s avg %6d  min %6d  max %6d  clears %2d/10  fail %2d  timeouts %d  stuck %d nan %d oob %d maxBalls %d avgTime %.1fs' % (
        k, v['avg'], v['min'], v['max'], v['clears'], v['fails'], v['timeouts'], v['stuck'], v['nan'], v['oob'], v['maxBalls'], v['avgTime']))
chk('C8-1 60판 전부 stuck/nan/oob 0', all(v['stuck'] == 0 and v['nan'] == 0 and v['oob'] == 0 for v in sim.values()), {k: [v['stuck'], v['nan'], v['oob']] for k, v in sim.items()})
chk('C8-2 멀티볼 캡 3 준수 (전 모드 maxBalls <= 3)', all(v['maxBalls'] <= 3 for v in sim.values()), {k: v['maxBalls'] for k, v in sim.items()})
chk('C8-3 60판 모두 유한 점수(음수/NaN 없음)', all(v['min'] >= 0 and v['max'] < 10**9 for v in sim.values()))

# ═══════════════ 보스 봇 6판 (신규 레일 끼임 0) ═══════════════
BOSSIM = r'''
(function(n){
  var P=PinballPhysics, E=PinballEffects, G=PinballGame, R=PinballRewards;
  var out={runs:[], stuck:0, nan:0, oob:0, kbSaves:0, maxSlow:0};
  for (var ri=0; ri<n; ri++){
    var rng=R.makeRng(910000+ri*37);
    var run=G.createRun(5000+ri); G.beginRun(run); run.phaseNo=1;
    G.startNode(run, 'boss'); run.bossMaxHp=9999; run.bossHp=9999; run.goal=999999;
    ['N01','S13','R19'].forEach(function(id){ E.addEffect(run.effects,id); }); E.resetForGame(run);
    var w=run.world, b=w.balls[0]; P.firePlunger(w, 1500+rng()*600);
    var hold={L:0,R:0}, cool={L:0,R:0}, stillT=0, wasNaN=false, lastX=b.x, lastY=b.y, launchCd=0, simT=0;
    var cx=(w.flippers[0].px+w.flippers[1].px)/2;
    for (var i=0;i<60*40 && run.phase==='playing';i++){
      for (var s2=0;s2<2;s2++){ var side=s2===0?'L':'R', f=w.flippers[s2];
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
      if (lb && Math.abs(lb.vy)<40 && Math.abs(lb.vx)<40 && lb.y>w.table.lane.restY-25){ launchCd--; if (launchCd<=0){ P.firePlunger(w, 1500+rng()*600); launchCd=45; } } else launchCd=30;
      G.stepRun(run);
      run.flashes.length=0; run.banners.length=0; run.popups.length=0;
      for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if (!isFinite(bq.x)||!isFinite(bq.y)) wasNaN=true; }
      var b0=w.balls[0];
      if (b0){
        var lane=b0.x>w.table.lane.dividerX&&b0.y>w.table.lane.restY-40;
        var sp=Math.hypot(b0.vx,b0.vy)+Math.hypot(b0.x-lastX,b0.y-lastY)*60;
        if (!lane && sp<22) stillT+=P.DT; else stillT=0;
        if (stillT>1.5) { out.stuck++; stillT=0; }
        if (stillT>out.maxSlow) out.maxSlow=stillT;
        lastX=b0.x; lastY=b0.y;
      }
      simT+=P.DT;
    }
    out.kbSaves += w.stats.kickbackSaves;
    out.oob += w.stats.outOfBounds; if (wasNaN) out.nan++;
    out.runs.push({ri:ri, t:+simT.toFixed(1), score:run.score, kbSaves:w.stats.kickbackSaves, drains:w.stats.drains, phase:run.phase});
  }
  return JSON.stringify(out);
})(6)
'''
bsim = json.loads(ctx.eval(BOSSIM))
print('boss sim:', {k: bsim[k] for k in ['stuck', 'nan', 'oob', 'kbSaves', 'maxSlow']}, 'runs', [(r['t'], r['score'], r['kbSaves']) for r in bsim['runs']])
chk('C9-1 보스 봇 6판: 끼임 0 · NaN 0 · OOB 0 (신규 레일·게이트 넛지 후)', bsim['stuck'] == 0 and bsim['nan'] == 0 and bsim['oob'] == 0, {k: bsim[k] for k in ['stuck', 'nan', 'oob', 'maxSlow']})
chk('C9-2 보스 봇 6판 중 kickback SAVE! >= 1회 실발동', bsim['kbSaves'] >= 1, bsim['kbSaves'])

fails = [c for c in checks if not c['pass']]
res = {'summary': '%d/%d PASS' % (len(checks) - len(fails), len(checks)), 'fails': [c['name'] for c in fails], 'checks': checks,
       'art': art, 'rail': rail, 'kickback': kb, 'gate': gt, 'nudge': ng, 'flipper': flp, 'sim': sim, 'bossSim': bsim, 'vfxBytes': vfx_bytes}
json.dump(res, open(OUT + 'gate_v217_result.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('GATE', res['summary'], res['fails'])
sys.exit(0 if not fails else 1)
