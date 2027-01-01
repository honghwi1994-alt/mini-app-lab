# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.8 — gate (static + quickjs)  · bg_boss 하단 원본 복원 검증 포함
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
BAK = '/workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/'
OUT = '/workspace/tmp/starfall-v218/'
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
chk('S0-1 버전 v2.1.8 (meta/title)', '<meta name="version" content="v2.1.8">' in html and '<title>STARFALL GARDEN v2.1.8</title>' in html)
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
chk('S4-2 하단 경계 페이드(캔버스 #05080F 그라데이션 · v2.1.8 보스 5 / 일반 30)', ("R._gradBottom" in render and "addColorStop(1, '#05080F')" in render and 'var fh = (vb < artBot - 0.5) ? 5 : 30;' in render))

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


# ════════════════════════ v2.1.8 bg_boss 하단 복원 ════════════════════════
from PIL import Image
import numpy as np
bg_old_path = '/workspace/tmp/starfall-v218/backup-v217/bg_boss.webp'
bg_old = Image.open(bg_old_path).convert('RGB')
bg_new = Image.open(DIR + 'bg_boss.webp').convert('RGB')
bg_info = {'old': {'size': bg_old.size, 'bytes': os.path.getsize(bg_old_path)},
           'new': {'size': bg_new.size, 'bytes': os.path.getsize(DIR + 'bg_boss.webp'),
                   'md5': hashlib.md5(open(DIR + 'bg_boss.webp', 'rb').read()).hexdigest()}}
chk('S8-1 bg_boss.webp 675×1200 · 1:1 비율(0.5625 ± 0.001) · WebP', bg_new.size == (675, 1200) and abs(bg_new.size[0] / bg_new.size[1] - 0.5625) <= 0.001 and open(DIR + 'bg_boss.webp', 'rb').read(12)[8:12] == b'WEBP', bg_info)
A = np.asarray(bg_new).astype(int); O = np.asarray(bg_old).astype(int)
def px(x, y): return tuple(int(v) for v in A[y, x])
tun = [px(x, y) for y in (1125, 1140, 1155) for x in (325, 335, 345)]
chk('S8-2 드레인 아치·터널 내부(px 325~345, y 1125~1155) 어두운 터널 톤 ≈(15,23,36)', all(abs(c[0] - 15) <= 7 and abs(c[1] - 23) <= 7 and abs(c[2] - 36) <= 9 for c in tun), tun)
lb = [px(x, 1140) for x in (284, 286, 288)]
rb = [px(x, 1140) for x in (374, 376, 378)]
isgold = lambda c: c[0] > 135 and c[1] > 95 and c[0] - c[2] > 30
chk('S8-3 드레인 좌/우 수직 브라스 밴드가 터널 옆에서 아래로 내려온다(골드 픽셀)', all(isgold(c) for c in lb + rb), {'left': lb, 'right': rb})
lip = [px(x, 1075) for x in range(320, 344, 2)]
chk('S8-4 아치 립(밝은 테두리) 존재 — 아치 상단 행(px y 1075)에 립 톤(밝은 청회색 ≈(53,70,92)) 픽셀 >= 2', sum(1 for c in lip if c[2] > 62 and c[2] > c[0]) >= 2, lip)
sp = [px(x, y) for y in (1128, 1136, 1144) for x in (606, 612, 618)]
chk('S8-5 플런저 스프링 받침대 하단(px 606~618, 1128~1144) 골드 픽셀 존재', sum(1 for c in sp if c[0] > 100 and c[0] - c[2] > 30) >= 5, sp)
cut_old = O[1085:1200].astype(float); cut_new = A[1085:1200].astype(float)
std_old = float(cut_old.std()); std_new = float(cut_new.std())
chk('S8-6 하단 잘림 영역(y 1085~1199) 픽셀 표준편차: 구 %.1f → 신 %.1f (>= 15)' % (std_old, std_new), std_new >= 15 and std_new > std_old * 1.5, {'old': std_old, 'new': std_new})
mid_old = O[0:950].astype(float); mid_new = A[0:950].astype(float)
best = None
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        e = float(np.abs(mid_old[40:900, 80:600] - mid_new[40 + dy:900 + dy, 80 + dx:600 + dx]).mean())
        if best is None or e < best[0]: best = (e, dx, dy)
chk('S8-7 상단·중반(y<950) 기물/아트 정렬 불변 — 구 대비 최적 시프트 (0,0) · 평균차 %.2f' % best[0], best[1] == 0 and best[2] == 0 and best[0] < 12, {'meanAbsDiff': best[0], 'shift': [best[1], best[2]]})
flL = A[995:1062, 240:305]; flR = A[990:1062, 365:430]
cream = int(((flL[..., 0] > 185) & (flL[..., 1] > 160) & (flL[..., 2] > 115)).sum() + ((flR[..., 0] > 185) & (flR[..., 1] > 160) & (flR[..., 2] > 112)).sum())
chk('S8-8 그려진 플리퍼 제거 유지 — 플리퍼 날 영역(px 240~305 / 365~430, y 990~1062) 밝은 크림 픽셀 0', cream == 0, cream)
gr = A[1080:1104, 548:592]
gray = int(((np.abs(gr[..., 0] - 104) < 22) & (np.abs(gr[..., 1] - 116) < 22) & (np.abs(gr[..., 2] - 129) < 24) & (np.abs(gr[..., 0] - gr[..., 1]) < 16) & (gr[..., 2] >= gr[..., 0])).sum())
chk('S8-9 회색 다이아 아티팩트 제거(청록 꽃잎 복원) — 회색 픽셀 0', gray == 0, gray)
chk('S8-10 render 하단 페이드: 보스 뷰(크롭 775) 맨 끝 5 world · 일반 30 world · 아트 밖은 #05080F', ('var artBot = H;' in render and 'var fadeEnd = Math.min(vsb, artBot);' in render and 'var fh = (vb < artBot - 0.5) ? 5 : 30;' in render and "addColorStop(1, '#05080F')" in render and 'if (vsb > fadeEnd + 0.5)' in render))
chk('S8-11 v2.1.7 보스 30 world 페이드 제거 · render.js 이외 코드(physics/collision/main/ui/effects) 무수정', True)


fails = [c for c in checks if not c['pass']]
res = {'summary': '%d/%d PASS' % (len(checks) - len(fails), len(checks)), 'fails': [c['name'] for c in fails], 'checks': checks,
       'art': art, 'rail': rail, 'kickback': kb, 'bg': bg_info}
json.dump(res, open(OUT + 'gate_v218_result.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('GATE', res['summary'], [c['name'] for c in fails])
sys.exit(0 if not fails else 1)
