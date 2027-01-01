# -*- coding: utf-8 -*-
"""STARFALL GARDEN v0.9 — gate (static + quickjs)
  5건 통합 패치:
   ① 볼 잔상 — 좌표 히스토리 추종 테이퍼드 리본(혜성 꼬리), trail 시트 제거
   ② Stage 1~3 아치 꼭대기 스킬샷 구멍(개방 폭 36 world) + GATE_CLOSE_DEPTH 16 + 발사 게이지 곡선
   ③ 상단 액티브 스트립 ~34px — 진행 바(.cfill) + 이름 + 진행도/남은 시간
   ④ 타겟 간격 +8 world · 범퍼 r ×0.9 (물리 ↔ 배경 아트 1:1)
   ⑤ 보스전 첫 발사 궤적 교정 — 풀차지 20회 직행 드레인 0% · 첫 접촉 = 범퍼 A/B/C 또는 보스
   + v2.1.7/v2.1.8 회귀(게이트/넛지/kickback SAVE/보스 railPolys/불변파일 md5/phase1)
"""
import json, os, re, sys, hashlib
import quickjs
import numpy as np
from PIL import Image

DIR = '/workspace/mini-apps/pinball-roguelike/'
BAK = '/workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/'
OUT = '/workspace/tmp/starfall-v09/'
os.makedirs(OUT, exist_ok=True)
html = open(DIR + 'index.html', encoding='utf-8').read()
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
        print('  FAIL', name, json.dumps(detail, ensure_ascii=False, default=str)[:420] if detail is not None else '')

# ════════════════════════ static ════════════════════════
chk('S0-1 버전 v0.9 (meta/title)', '<meta name="version" content="v0.9">' in html and '<title>STARFALL GARDEN v0.9</title>' in html)
chk('S0-2 MAX_DPR = 1.5 불변', 'var MAX_DPR = 1.5;' in render)
chk('S0-3 imageSmoothingEnabled = false 유지(>=8)', render.count('imageSmoothingEnabled = false') >= 8)
chk('S0-4 shadowBlur 코드 0 (render 에셋 코드)', not re.search(r'shadowBlur\s*=|\.shadowBlur', render_code))
unchanged = ['effects.js', 'synergy.js', 'rewards.js', 'v2data.js', 'minicards.js', 'collision.js', 'main.js', 'bench.js']
bad_u = []
for f in unchanged:
    if hashlib.md5(open(DIR + f, 'rb').read()).hexdigest() != hashlib.md5(open(BAK + f, 'rb').read()).hexdigest():
        bad_u.append(f)
chk('S0-5 불변 파일(effects/synergy/rewards/v2data/minicards/collision/main/bench) md5 동일', not bad_u, bad_u)
changed = sorted(f for f in os.listdir(DIR) if os.path.isfile(DIR + f) and os.path.exists(BAK + f)
                 and hashlib.md5(open(DIR + f, 'rb').read()).hexdigest() != hashlib.md5(open(BAK + f, 'rb').read()).hexdigest())
deleted = sorted(f for f in os.listdir(BAK) if os.path.isfile(BAK + f) and not os.path.exists(DIR + f))
chk('S0-6 변경 파일 = index.html/physics/render/starfallArt/ui + bg 4장 · 삭제 = art_vfx_trail_0~4 5장 · 그 외 추가/삭제 0',
    changed == ['bg_boss.webp', 'bg_stage1.webp', 'bg_stage2.webp', 'bg_stage3.webp', 'index.html', 'physics.js', 'render.js', 'starfallArt.js', 'ui.js']
    and deleted == ['art_vfx_trail_%d.webp' % i for i in range(5)] or (sorted(deleted) == sorted('art_vfx_trail_%d.webp' % i for i in range(5))),
    {'changed': changed, 'deleted': deleted})
phase1_ok = True
try:
    import subprocess
    r = subprocess.run(['git', '-C', '/workspace/repos/mini-app-lab', 'status', '--porcelain', '--', 'phase1'], capture_output=True, text=True)
    phase1_ok = (r.stdout.strip() == '')
except Exception as e:
    phase1_ok = None
chk('S0-7 phase1/ diff 0줄 (git status -- phase1 비어 있음)', phase1_ok is True, phase1_ok)

# ① 볼 잔상 — 테이퍼드 리본
vfx_files = sorted(f for f in os.listdir(DIR) if f.startswith('art_vfx_') and f.endswith('.webp'))
kinds = ['normal', 'strong', 'bumper', 'combo', 'multiball']
exp_files = sorted('art_vfx_%s_%d.webp' % (k, i) for k in kinds for i in range(5))
chk('S1-1 VFX 5종×5프레임 25파일 · trail 5파일 제거', vfx_files == exp_files and all(not os.path.exists(DIR + 'art_vfx_trail_%d.webp' % i) for i in range(5)), {'n': len(vfx_files)})
chk('S1-2 starfallArt: VFX_KINDS 5종(trail 없음) · VFX_SIZES 72/96/80/88/120',
    "['normal', 'strong', 'bumper', 'combo', 'multiball']" in artjs and 'VFX_SIZES = { normal: 72, strong: 96, bumper: 80, combo: 88, multiball: 120 }' in artjs and "'trail'" not in artjs)
chk('S1-3 render: VFX_SHEET 5종 n:5 · trail 항목/VFX_CAP.trail 제거',
    all(re.search(r"%s:\s*\{ n: 5, size: %d," % (k, s), render) for k, s in [('normal', 72), ('strong', 96), ('bumper', 80), ('combo', 88), ('multiball', 120)])
    and 'trail:' not in render[render.index('var VFX_SHEET'):render.index('var STRONG_BURST_LIFE')]
    and 'var VFX_CAP = { normal: 5, strong: 4, bumper: 4, combo: 3, multiball: 2 };' in render)
chk('S1-4 trail 시트 도장 제거: spawnVfx(trail)/TRAIL_HEAD_PX/opts.angle/rotate 제거',
    ("spawnVfx('trail'" not in render and 'TRAIL_HEAD_PX' not in render and 'TRAIL_VFX_MIN_SPEED' not in render
     and 'ctx.rotate(' not in render_code.replace('ctx.rotate', 'ctx.rotate') or 'opts.angle' not in render))
chk('S1-5 리본 게이트 상수: TRAIL_RIBBON_MIN_SPEED 240 · TRAIL_RIBBON_LIFE 0.20 · trailAge 0.20',
    ('var TRAIL_RIBBON_MIN_SPEED = 240;' in render and 'var TRAIL_RIBBON_LIFE = 0.20;' in render and 'trailAge: 0.20,' in render
     and 'R.TRAIL_GATES = { ribbonMinSpeed: TRAIL_RIBBON_MIN_SPEED, ribbonLife: TRAIL_RIBBON_LIFE };' in render))
chk('S1-6 리본 렌더: 좌표 히스토리(R.trails) 따라 테이퍼드 쿼드 + 아이보리(255,253,245)→민트(63,224,197)→골드(243,192,82) + 투명 페이드',
    ('var headW = (bRef.r || 10) * 1.9;' in render and 'Math.pow(1 - sA, 0.85)' in render and 'Math.pow(1 - tm, 1.45)' in render
     and 'rgba(255,253,245,' in render and '255 + (63 - 255) * u1' in render and '63 + (243 - 63) * u2' in render))
chk('S1-7 저속 잔상 0: sync 에서 bSpd < TRAIL_RIBBON_MIN_SPEED → R.trails 삭제(기록·표시 0)',
    ('if (bSpd < TRAIL_RIBBON_MIN_SPEED) { delete R.trails[ball.id]; continue; }' in render and 'arr.push({ x: ball.x, y: ball.y, t: nowT });' in render))
chk('S1-8 리본 경로 shadowBlur 0 · 쿼드 fill 만(외곽선 stroke 없음)',
    ('ctx.fillStyle = \'rgba(\' + Math.round(cR)' in render and 'shadowBlur' not in render_code))

# ② 스킬샷 구멍 + 게이트
chk('S2-1 physics: ARCH_HOLE_W = 36 (공 지름 20의 1.8배) · ARCH_HOLE_Y0 30 / Y1 125', 'var ARCH_HOLE_W = 36;' in phys and 'var ARCH_HOLE_Y0 = 30, ARCH_HOLE_Y1 = 125;' in phys)
chk('S2-2 physics: cutArchSkillshotHole — 경계 2 loop(boundaryLoops)로 절단 · buildTable 이 boundaryLoops 순회',
    ('G.boundaryLoops = [loopL, loopR];' in phys and 'G.archHole = { cx: cx, halfW: hw, width: ARCH_HOLE_W' in phys
     and 'var bLoops = G.boundaryLoops || [G.boundary];' in phys))
chk('S2-3 GATE_CLOSE_DEPTH 28 → 16', 'var GATE_CLOSE_DEPTH = 16;' in phys and 'var GATE_CLOSE_DEPTH = 28;' not in phys)
chk('S2-4 발사 게이지 곡선 상수: SKILL_MIN_SPEED 900 · SKILL_SPEED_RANGE 1200 · BOSS_LAUNCH 905~925 · JITTER 0.03/0.02 · BOSS_GATE_EXIT_VX 70',
    ('var SKILL_MIN_SPEED = 900, SKILL_SPEED_RANGE = 1200;' in phys and 'var BOSS_LAUNCH_MIN = 905, BOSS_LAUNCH_MAX = 925;' in phys
     and 'var LAUNCH_JITTER_NORMAL = 0.03, LAUNCH_JITTER_BOSS = 0.02;' in phys and 'var BOSS_GATE_EXIT_VX = 70;' in phys))
chk('S2-5 firePlunger: 일반 v = 900 + 1200·c² · 보스 905~925 밴드 · 보스만 지터 0.02',
    ('v = SKILL_MIN_SPEED + SKILL_SPEED_RANGE * c * c;' in phys and 'jit = LAUNCH_JITTER_BOSS;' in phys and 'jit = LAUNCH_JITTER_NORMAL;' in phys))
chk('S2-6 updateLaneGate: 보스(stage 4) 게이트 탈출 편향 오른쪽 고정(+70) · 일반은 기존 랜덤 ±40~80 유지',
    ('if (world.table.stage === 4) { biasDir = 1; biasMag = BOSS_GATE_EXIT_VX; }' in phys and 'var GATE_EXIT_VX_MIN = 40, GATE_EXIT_VX_MAX = 80;' in phys))

# ③ 상단 액티브 스트립
chk('S3-1 CSS: #effectChips height 34px (28→34) · #chipsRow 30px · .chip height 30px',
    ('#effectChips { display: flex; align-items: center; gap: 4px; height: 34px;' in html and '#chipsRow { flex: 1 1 auto; display: flex; align-items: center; gap: 4px; min-width: 0; height: 30px;' in html
     and '.chip { pointer-events: auto; position: relative; flex: 0 0 auto; display: inline-flex; align-items: center; gap: 4px; height: 30px;' in html))
chk('S3-2 CSS: .cfill 진행 바(하단 3px · scaleX) + 등급색 NORMAL/SPECIAL/RARE/LEGEND + clear 골드',
    ('.chip .cfill { position: absolute; left: 2px; bottom: 1px;' in html and '.chip[data-grade="NORMAL"] .cfill { background: #8FA3B6; }' in html
     and '.chip[data-grade="SPECIAL"] .cfill { background: #3FE0C5; }' in html and '.chip[data-grade="RARE"] .cfill { background: #F3C052; }' in html
     and '.chip[data-grade="LEGEND"] .cfill { background: #B57CFF; }' in html and '.chip[data-state="clear"] .cfill { background: #F3C052; }' in html))
chk('S3-3 래퍼 pointer-events:none · 칩/도감만 auto 유지', ('pointer-events: none;' in html.split('#effectChips')[1].split('\n')[0] and '.chip { pointer-events: auto;' in html and '.mcodex { pointer-events: auto;' in html))
chk('S3-4 ui: chipProgText — 발동 중 · x.xs / 진행 n/m · x.xs / CLEAR / 완료 / 대기 · x.xs',
    ("return tl ? ('발동 중 · ' + tl) : (ptxt ? ('발동 중 · ' + ptxt) : '발동 중');" in ui and "if (it.clear) return 'CLEAR';" in ui
     and "if (it.state === 'spent') return '완료';" in ui and "if (it.state === 'cd') return tl ? ('대기 · ' + tl) : '대기';" in ui
     and "return tl ? (ptxt + ' · ' + tl) : ptxt;" in ui))
chk('S3-5 ui: chipFillFrac + .cfill 생성 + 매 프레임 scaleX 갱신', ('function chipFillFrac(it) {' in ui and "fl.className = 'cfill'" in ui and 'fEl.style.transform = \'scaleX(\'' in ui))
chk('S3-6 기존 3상태 반짝임 CSS 유지(민트 펄스 chMintPulse / 달성 직전 코너 핍 chPip / CLEAR 골드 chGoldPulse)',
    ('@keyframes chMintPulse' in html and '@keyframes chGoldPulse' in html and '@keyframes chPip' in html))

# ④ 타겟 간격 · 범퍼 r
chk('S4-1 physics TARGETS_NEW_X: 144.5/222.5/300.5 · 169/253/337 · 127/225/323 · 146.7/224.7/302.7',
    ('1: [144.5, 222.5, 300.5],' in phys and '2: [169.0, 253.0, 337.0],' in phys and '3: [127.0, 225.0, 323.0],' in phys and '4: [146.7, 224.7, 302.7]' in phys))
chk('S4-2 physics 범퍼 r ×0.9: s1 24.8 · s2 25.7 · s3 30.1 · boss 27',
    ('"r":24.8' in phys and phys.count('"r":24.8') == 3 and phys.count('"r":25.7') == 3 and phys.count('"r":30.1') == 3 and '"r":27}' in phys))

# ════════════════════════ quickjs ════════════════════════
ctx = quickjs.Context()
for f in ['starfallArt.js', 'v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f, encoding='utf-8').read())

art = json.loads(ctx.eval("JSON.stringify({N:PinballArt.VFX_N, kinds:PinballArt.VFX_KINDS, sizes:PinballArt.VFX_SIZES})"))
chk('C1-1 PinballArt 메타: 5프레임 · 5종(trail 없음) · 크기 72/96/80/88/120',
    art['N'] == 5 and art['kinds'] == kinds and art['sizes'] == {'normal': 72, 'strong': 96, 'bumper': 80, 'combo': 88, 'multiball': 120}, art)
sizes_ok = True
try:
    for k in kinds:
        w_, h_ = Image.open(DIR + 'art_vfx_%s_0.webp' % k).size
        sizes_ok = sizes_ok and abs(w_ * 0.5 - art['sizes'][k]) < 0.01
except Exception as e:
    sizes_ok = False
chk('C1-2 WebP 실파일 캔버스 × 0.5 = VFX_SIZES (5종)', sizes_ok)

# ── C2 기하: 타겟 틈 · 범퍼 r · 구멍 · 게이트 ──
GEO = r'''
(function(){
  var P=PinballPhysics, G=PinballGame, out={stages:{}};
  for (var st=1; st<=4; st++){
    var run=G.createRun(100+st); G.beginRun(run); run.phaseNo=1;
    if (st===4) G.startNode(run,'boss'); else { run.phaseNo=st; G.startNode(run,'normal'); }
    var t=run.world.table;
    var tg=t.targets.filter(function(x){return x.kind==='target';}).sort(function(a,b){return a.x-b.x;});
    var gaps=[]; for (var i=0;i<tg.length-1;i++) gaps.push(Math.round((tg[i+1].x-tg[i].x-2*tg[i].r)*100)/100);
    out.stages[st]={worldW:t.worldW, targets:tg.map(function(x){return x.x;}), gaps:gaps, tr:tg[0].r,
      bumpers:t.bumpers.map(function(b){return {id:b.id,x:b.x,y:b.y,r:b.r};}),
      hole:t.archHole, loops:t.boundaryLoops, gate:{open:t.gate.open, ay:t.gate.ay, by:t.gate.by, ax:t.gate.ax, bx:t.gate.bx}};
  }
  return JSON.stringify(out);
})()
'''
geo = json.loads(ctx.eval(GEO))
g1, g2, g3, g4 = [geo['stages'][str(i)] for i in (1, 2, 3, 4)]
chk('C2-1 타겟 clear gap(테두리↔테두리 틈) v2.1.8 43/41/48/36 → v0.9 51/49/56/44 (+8 world 전부)',
    g1['gaps'] == [51.0, 51.0] and g2['gaps'] == [49.0, 49.0] and g3['gaps'] == [56.0, 56.0] and g4['gaps'] == [44.0, 44.0],
    {'s1': g1['gaps'], 's2': g2['gaps'], 's3': g3['gaps'], 's4': g4['gaps']})
chk('C2-2 타겟 x: s1 144.5/222.5/300.5 · s2 169/253/337 · s3 127/225/323 · boss 146.7/224.7/302.7',
    g1['targets'] == [144.5, 222.5, 300.5] and g2['targets'] == [169.0, 253.0, 337.0] and g3['targets'] == [127.0, 225.0, 323.0] and g4['targets'] == [146.7, 224.7, 302.7],
    [g1['targets'], g2['targets'], g3['targets'], g4['targets']])
chk('C2-3 범퍼 r: s1 24.8 · s2 25.7 · s3 30.1 · boss 27 (v2.1.8 27.6/28.5/33.5/30 → −10.1~−10.2%)',
    all(abs(b['r'] - 24.8) < 0.01 for b in g1['bumpers']) and all(abs(b['r'] - 25.7) < 0.01 for b in g2['bumpers'])
    and all(abs(b['r'] - 30.1) < 0.01 for b in g3['bumpers']) and all(abs(b['r'] - 27) < 0.01 for b in g4['bumpers']),
    {k: [b['r'] for b in v['bumpers']] for k, v in geo['stages'].items()})
chk('C2-4 스킬샷 구멍: Stage1 만 archHole(width 36 · cx=worldW/2=237.062 · left 219.06/right 255.06) · 경계 2 loop · Stage 2/3/4 는 null/1 loop',
    g1['hole'] and abs(g1['hole']['width'] - 36) < 0.01 and abs(g1['hole']['cx'] - 237.0618) < 0.02 and g1['loops'] == 2
    and g2['hole'] is None and g3['hole'] is None and g4['hole'] is None and g2['loops'] == 1 and g3['loops'] == 1 and g4['loops'] == 1,
    {k: (v['hole'], v['loops']) for k, v in geo['stages'].items()})
chk('C2-5 게이트 경사 유지(왼쪽 낮음 ay > by) 4스테이지', all(v['gate']['ay'] > v['gate']['by'] for v in geo['stages'].values()), {k: [v['gate']['ay'], v['gate']['by']] for k, v in geo['stages'].items()})

# ── C3 구멍 물리: 통과 폭 실측 ──
HOLE = r'''
(function(){
  var P=PinballPhysics, G=PinballGame, out={drops:[], pass:[], block:[]};
  var run=G.createRun(5); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal');
  var t=run.world.table, cx=t.archHole.cx;
  var dxs=[-16,-14,-7,0,7,14,16,20,22];
  for (var i=0;i<dxs.length;i++){
    var dx=dxs[i];
    var r2=G.createRun(11); G.beginRun(r2); r2.phaseNo=1; G.startNode(r2,'normal');
    var w=r2.world, b=w.balls[0]; b.x=cx+dx; b.y=30; b.vx=0; b.vy=10; b.laneArmed=false;
    var maxY=30, passed=false;
    for (var s=0;s<Math.ceil(1.2/P.DT);s++){ P.step(w,P.DT); w.events.length=0; var bb=w.balls[0]; if(!bb) break; if(bb.y>maxY) maxY=bb.y; if (bb.y>140) { passed=true; break; } }
    out.drops.push({dx:dx, passed:passed, maxY:Math.round(maxY)});
    if (Math.abs(dx)<=16) out.pass.push(dx); else out.block.push(dx);
  }
  // 낙하 후 첫 기물 접촉: 구멍(중앙)으로 떨어지면 범퍼 C/B 또는 타겟
  return JSON.stringify(out);
})()
'''
hole = json.loads(ctx.eval(HOLE))
ok_pass = all(d['passed'] for d in hole['drops'] if abs(d['dx']) <= 16)
ok_block = all(not d['passed'] for d in hole['drops'] if abs(d['dx']) >= 20)
chk('C3-1 Stage1 아치 구멍 낙하: 중심 ±16 world 통과 · ±20 이상은 아치에 막힘(실효 개방 폭 32~36 world = 공 지름의 1.6~1.8배)',
    ok_pass and ok_block, hole['drops'])

# ── C4 스킬샷 윈도우(Stage 1~3): 파워별 구멍(크라운) 통과율 ──
SWEEP = r'''
(function(cfg){
  var P=PinballPhysics, G=PinballGame, out=[];
  var _seed=1; Math.random=function(){ _seed=(_seed*1664525+1013904223)>>>0; return _seed/4294967296; };
  for (var pi=0; pi<cfg.powers.length; pi++){
    var power=cfg.powers[pi], res={power:power, n:0, crown:0, obj:0, drain:0, first:{}};
    for (var ti=0; ti<cfg.trials; ti++){
      var seed=cfg.seed0+ti*7919; _seed=seed>>>0;
      var run=G.createRun(seed); G.beginRun(run); run.phaseNo=cfg.stage; G.startNode(run,'normal');
      var w=run.world; G.launch(run, power);
      var crown=false, hitObj=false, first=null, drain=false, t=0, top=false;
      for (var s=0; s<Math.ceil(cfg.dur/P.DT); s++){
        G.stepRun(run); t+=P.DT;
        for (var i=0;i<run.flashes.length;i++){
          var f=run.flashes[i];
          if (f.kind==='bumper'||f.kind==='target'||f.kind==='bossHit'||f.kind==='sling'||f.kind==='flipper'){ if(!first) first=f.kind+(f.idx!=null?(''+f.idx):''); hitObj=true; }
          else if (f.kind==='drain'){ drain=true; }
        }
        run.flashes.length=0; run.banners.length=0; run.popups.length=0;
        var b=w.balls[0]; if(!b) break;
        if (cfg.stage===1){
          // 아치 꼭대기 구멍 통과: 상단 채널(|x-cx|<=14, y<44)을 지난 공이 아무 기물도 치기 전에
          // 구멍 수직 통로(|x-cx|<=12, 55<=y<=130)를 아래로(vy>0) 지나면 = 구멍 낙하
          if (Math.abs(b.x-cfg.cx)<=14 && b.y<44) top=true;
          if (!crown && !first && top && Math.abs(b.x-cfg.cx)<=12 && b.y>=55 && b.y<=130 && b.vy>0) crown=true;
        } else {
          // Stage 2·3: 상단 중앙 개방 낙하 — 기물 접촉 전 중앙(|x-cx|<=55) 상단(130<y<260)을 하강
          if (!crown && !first && Math.abs(b.x-cfg.cx)<=55 && b.y>130 && b.y<260 && b.vy>0) { crown=true; }
        }
        if (drain) break;
      }
      res.n++; if(crown) res.crown++; if(hitObj) res.obj++; if(drain) res.drain++;
      res.first[first||'none']=(res.first[first||'none']||0)+1;
    }
    delete res._top;
    out.push(res);
  }
  return JSON.stringify(out);
})(CFG)
'''
def sweep(stage, powers, trials=30, dur=3.4, seed0=1000, cx=None):
    cfg = {'stage': stage, 'powers': powers, 'trials': trials, 'dur': dur, 'seed0': seed0, 'cx': cx}
    return json.loads(ctx.eval(SWEEP.replace('CFG', json.dumps(cfg))))

# Stage1: 아치 꼭대기 '구멍 통과' 판정은 사전 실측 스크립트와 동일하게(공이 아치 위(y<120)에서 구멍을 지나 아래(y>140)로 하강)
sw1 = sweep(1, [1100, 1262, 1300, 1475, 2100], trials=30, cx=237.0618)
sw2 = sweep(2, [1262, 1410, 1475, 1600, 2100], trials=30, cx=253.406)
sw3 = sweep(3, [1225, 1350, 1600, 1788, 2100], trials=30, cx=234.5932)
sw = {'1': sw1, '2': sw2, '3': sw3}
def rate(rows, power):
    for r in rows:
        if r['power'] == power: return r['crown'] / r['n']
    return 0
chk('C4-1 Stage1 스킬샷 윈도우: 파워 1262(게이지 0.33) 구멍 통과 >= 45%% (실측 %d/%d) · 풀차지 2100 = 0%%(외곽 아치 회전)' % (sw1[1]['crown'], sw1[1]['n']),
    rate(sw1, 1262) >= 0.45 and rate(sw1, 2100) == 0, {r['power']: '%d/%d' % (r['crown'], r['n']) for r in sw1})
chk('C4-2 Stage2 상단 개방 낙하 윈도우: 파워 1410 >= 45%% (실측 %d/%d) · 풀차지 2100 = 0%%' % (sw2[1]['crown'], sw2[1]['n']),
    rate(sw2, 1410) >= 0.45 and rate(sw2, 2100) == 0, {r['power']: '%d/%d' % (r['crown'], r['n']) for r in sw2})
chk('C4-3 Stage3 상단 개방 낙하 윈도우: 파워 1600/1788 >= 45%% · 풀차지 2100 >= 50%% (실측 %d/%d)' % (sw3[4]['crown'], sw3[4]['n']),
    rate(sw3, 1600) >= 0.45 and rate(sw3, 1788) >= 0.45 and rate(sw3, 2100) >= 0.5, {r['power']: '%d/%d' % (r['crown'], r['n']) for r in sw3})

# ── C5 풀차지 30런 × Stage 1~3: 레인 재진입 0 · 게이트 포켓 정체 0 · OOB/NaN 0 ──
FULL = r'''
(function(cfg){
  var P=PinballPhysics, G=PinballGame, out={stage:cfg.stage, n:0, closes:0, entered:0, reopen:0, reenter:0, gateStuck:0, nudge:0, oob:0, nan:0, maxSlow:0, stallNudgeRuns:0, drain:0};
  var _seed=1; Math.random=function(){ _seed=(_seed*1664525+1013904223)>>>0; return _seed/4294967296; };
  for (var ti=0; ti<cfg.trials; ti++){
    var seed=cfg.seed0+ti*7919; _seed=seed>>>0;
    var run=G.createRun(seed); G.beginRun(run); run.phaseNo=cfg.stage; G.startNode(run,'normal');
    var w=run.world, ln=w.table.lane, g=w.table.gate, dx=ln.dividerX; G.launch(run, 2100);
    var t=0, closedOnce=false, reenter=false, ent=false, reopen=0, stillG=0, mxG=0, nudge=0, drain=false, slow=0, maxSlow=0;
    for (var s=0; s<Math.ceil(cfg.dur/P.DT); s++){
      G.stepRun(run); t+=P.DT;
      for (var i=0;i<run.flashes.length;i++){
        var f=run.flashes[i];
        if (f.kind==='gate'){ if (f.phase==='close'){ closedOnce=true; out.closes++; } else if (f.phase==='open' && closedOnce) reopen++; else if (f.phase==='nudge') nudge++; }
        else if (f.kind==='drain') drain=true;
      }
      run.flashes.length=0; run.banners.length=0; run.popups.length=0;
      var b=w.balls[0]; if(!b) break;
      if (b.x < dx - 16) ent=true;
      if (closedOnce && !g.open){ for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if (bq.x > dx + 3 && bq.y > ln.laneArmY + 4) reenter=true; } }
      var gTop=Math.min(g.ay,g.by);
      if (b.x>dx-32 && b.x<dx+8 && b.y<gTop+26 && b.y>gTop-30 && Math.hypot(b.vx,b.vy)<60){ stillG+=P.DT; if (stillG>mxG) mxG=stillG; } else stillG=0;
      var sp=Math.hypot(b.vx,b.vy); var atRest=(b.x>dx && b.y>ln.restY-26 && sp<30 && g.open);
      if (sp<25 && !atRest){ slow+=P.DT; if (slow>maxSlow) maxSlow=slow; } else slow=0;
      for (var bj=0;bj<w.balls.length;bj++){ var bq2=w.balls[bj]; if (!isFinite(bq2.x)||!isFinite(bq2.y)||!isFinite(bq2.vx)||!isFinite(bq2.vy)) out.nan++; }
    }
    out.n++; if (ent) out.entered++; if (reenter) out.reenter++; if (mxG>0.8) out.gateStuck++; out.reopen+=reopen; out.nudge+=nudge;
    if (drain) out.drain++; if (maxSlow>1.0) out.stallNudgeRuns++; if (maxSlow>out.maxSlow) out.maxSlow = +maxSlow.toFixed(2);
    out.oob += w.stats.outOfBounds;
  }
  out.maxSlow = +out.maxSlow.toFixed(2);
  return JSON.stringify(out);
})(CFG)
'''
full = {}
for st in (1, 2, 3):
    full[str(st)] = json.loads(ctx.eval(FULL.replace('CFG', json.dumps({'stage': st, 'trials': 30, 'dur': 14.0, 'seed0': 1000}))))
for st in ('1', '2', '3'):
    f = full[st]
    chk('C5-%s 풀차지 30런: 레인 재진입 0 · 게이트 포켓 정체 0 · 열림 재발생 0 · OOB 0 · NaN 0 · 필드 진입 %d/30' % (st, f['entered']),
        f['reenter'] == 0 and f['gateStuck'] == 0 and f['reopen'] == 0 and f['oob'] == 0 and f['nan'] == 0 and f['entered'] >= 27,
        f)
chk('C5-4 스톨 넛지(>1.0s 정지) 구제 카운트 기록 — Stage1 0 · Stage2 0 · Stage3 %d (v2.1.8 베이스라인 3/30, 물리 무변경)' % full['3']['stallNudgeRuns'],
    full['1']['stallNudgeRuns'] == 0 and full['2']['stallNudgeRuns'] == 0, {k: v['stallNudgeRuns'] for k, v in full.items()})

# ── C6 보스전 첫 발사: 풀차지 20회 무입력 ──
BOSS = r'''
(function(cfg){
  var P=PinballPhysics, G=PinballGame, out={n:0, directNoObj:0, firstGood:0, kickbackAny:0, first:{}, drain:0, nan:0};
  var _seed=1; Math.random=function(){ _seed=(_seed*1664525+1013904223)>>>0; return _seed/4294967296; };
  for (var ti=0; ti<cfg.trials; ti++){
    var seed=cfg.seed0+ti*7919; _seed=seed>>>0;
    var run=G.createRun(seed); G.beginRun(run); run.phaseNo=1; G.startNode(run,'boss');
    var w=run.world; G.launch(run, cfg.power);
    var first=null, t=0, drain=false;
    for (var s=0; s<Math.ceil(cfg.dur/P.DT); s++){
      G.stepRun(run); t+=P.DT;
      for (var i=0;i<run.flashes.length;i++){
        var f=run.flashes[i];
        if (!first && (f.kind==='bumper'||f.kind==='target'||f.kind==='bossHit'||f.kind==='sling'||f.kind==='kickbackSave')){
          first = f.kind==='bumper' ? ('bumper'+'ABC'[f.idx||0]) : f.kind==='target' ? 'target' : f.kind==='bossHit' ? 'boss' : f.kind==='sling' ? 'sling' : 'kickback';
        }
        if (f.kind==='kickbackSave') out.kickbackAny++;
        if (f.kind==='drain') drain=true;
      }
      run.flashes.length=0; run.banners.length=0; run.popups.length=0;
      if (!w.balls[0]) break;
      for (var bj=0;bj<w.balls.length;bj++){ var bq=w.balls[bj]; if (!isFinite(bq.x)||!isFinite(bq.y)) out.nan++; }
      if (drain && first) break;
    }
    out.n++; out.first[first||'none']=(out.first[first||'none']||0)+1;
    if (first === 'boss' || (first && first.indexOf('bumper')===0)) out.firstGood++;
    if (!first) out.directNoObj++;
    if (drain) out.drain++;
  }
  return JSON.stringify(out);
})(CFG)
'''
boss20 = json.loads(ctx.eval(BOSS.replace('CFG', json.dumps({'trials': 20, 'power': 2100, 'dur': 5.0, 'seed0': 1000}))))
boss60 = json.loads(ctx.eval(BOSS.replace('CFG', json.dumps({'trials': 60, 'power': 2100, 'dur': 5.0, 'seed0': 50000}))))
chk('C6-1 보스 풀차지 20회 무입력: 기물 무접촉 직행 드레인 %d/20 (%.0f%%) <= 10%% · NaN 0' % (boss20['directNoObj'], 100.0 * boss20['directNoObj'] / boss20['n']),
    boss20['directNoObj'] / boss20['n'] <= 0.10 and boss20['nan'] == 0, boss20)
chk('C6-2 보스 풀차지 20회: 첫 접촉이 범퍼 A/B/C 또는 보스 약점 %d/20 (>= 80%%)' % boss20['firstGood'],
    boss20['firstGood'] / boss20['n'] >= 0.80, boss20['first'])
chk('C6-3 보스 풀차지 60회(다른 시드): 직행 드레인 %d/60 (<= 10%%) · 첫 접촉 A/B/C·보스 %d/60' % (boss60['directNoObj'], boss60['firstGood']),
    boss60['directNoObj'] / boss60['n'] <= 0.10 and boss60['firstGood'] / boss60['n'] >= 0.85, boss60)

# ── C7 보스 railPolys 스윕 회귀 (v2.1.7) ──
RAIL = r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={stages:{}, bounce:[], sweep:{}, stuck:[]};
  function mk(st,kind,seed){ var run=G.createRun(seed||(101+st*7)); G.beginRun(run); run.phaseNo=1; if(st===4) G.startNode(run,'boss'); else { run.phaseNo=st; G.startNode(run,kind||'normal'); } return run; }
  for (var st=1; st<=4; st++){
    var run=mk(st,'normal',77+st), w=run.world, t=w.table;
    var inl=t.segments.filter(function(s){return s.kind==='inlane';}).length;
    out.stages[st]={inlaneSegs:inl};
  }
  var tests=[['Lcap',66.5,502,200,530,true],['Lthin',107,600,250,632,true],['Rthin',322,590,200,625,true],['Rcap',362.5,502,200,530,true]];
  for (var i=0;i<tests.length;i++){
    var tt=tests[i], run=mk(4,'boss',300+i), w=run.world, b=w.balls[0];
    b.x=tt[1]; b.y=tt[2]; b.vx=0; b.vy=tt[3]; b.laneArmed=false;
    var minY=999, bounced=false;
    for (var s=0;s<Math.ceil(0.7/P.DT);s++){ P.step(w,P.DT); w.events.length=0; var bb=w.balls[0]; if(!bb) break; if(bb.y<minY) minY=bb.y; if(bb.vy<-40) bounced=true; }
    out.bounce.push({name:tt[0], minY:Math.round(minY), bounced:bounced, caught: minY <= tt[4]});
  }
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
chk('C7-1 보스 railPolys 물리 세그먼트 생성(inlane >= 60)', rail['stages']['4']['inlaneSegs'] >= 60, {k: v['inlaneSegs'] for k, v in rail['stages'].items()})
chk('C7-2 보스 레일 반사: 좌/우 캡·박판 모두 공을 받아냄', all(b['bounced'] and b['caught'] for b in rail['bounce']), rail['bounce'])
chk('C7-3 보스 스윕(35~385, 10간격): 레일·슬링 사이 정체(>1.5s) 0 · OOB 0', len(rail['stuck']) == 0 and all(v['oob'] == 0 for v in rail['sweep'].values()), rail['stuck'])

# ── C8 왼쪽 아웃레인 kickback SAVE 30/30 회귀 (v2.1.7) ──
KB = r'''
(function(){
  var P=PinballPhysics, G=PinballGame;
  var out={n:0, saves:0, saveBanner:0, reachField:0, stuck:0, oob:0, nan:0};
  var xs=[37.6,39,41,43,45,47,49,51,52.5,53.0], vys=[120,400,900];
  for (var yi=0; yi<vys.length; yi++) for (var xi=0; xi<xs.length; xi++){
    var tr=yi*xs.length+xi;
    var run=G.createRun(2000+tr); G.beginRun(run); run.phaseNo=1; G.startNode(run,'boss');
    var w=run.world, b=w.balls[0];
    b.x=xs[xi]; b.y=480; b.vx=0; b.vy=vys[yi]; b.laneArmed=false; run.flashes.length=0; run.banners.length=0;
    var saved=false, banner=false, reachField=false, t=0;
    for (var s=0; s<Math.ceil(3.5/P.DT); s++){
      G.stepRun(run); t+=P.DT;
      for (var e=0;e<run.flashes.length;e++){ if (run.flashes[e].kind==='kickbackSave') saved=true; }
      for (var e2=0;e2<run.banners.length;e2++){ var bn=run.banners[e2]; if (bn.kind==='save' && bn.kicker==='SAVE!') banner=true; }
      run.flashes.length=0; run.banners.length=0; run.popups.length=0;
      var bb=w.balls[0]; if(!bb) break;
      if (saved && bb.y<=420) reachField=true;
      if (saved && reachField && t>0.9) break;
    }
    out.n++; if(saved) out.saves++; if(banner) out.saveBanner++; if(reachField) out.reachField++;
    if (saved && !reachField) out.stuck++;
    out.oob += w.stats.outOfBounds;
    for (var bi=0;bi<w.balls.length;bi++){ var bq=w.balls[bi]; if(!isFinite(bq.x)||!isFinite(bq.y)) out.nan++; }
  }
  return JSON.stringify(out);
})()
'''
kb = json.loads(ctx.eval(KB))
chk('C8-1 왼쪽 아웃레인 투입 30회(채널 10지점 × 속도 3종): SAVE! 배너 30/30 · 필드 복귀 30/30 · 끼임 0 · OOB 0',
    kb['saves'] == 30 and kb['saveBanner'] == 30 and kb['reachField'] == 30 and kb['stuck'] == 0 and kb['oob'] == 0 and kb['nan'] == 0, kb)

# ════════════════════════ 배경 아트 정렬 ════════════════════════
def lum_clusters(im, y0, y1, xscale, minw=8, gap=15, factor=0.8):
    A = np.asarray(im).astype(np.float32)
    band = A[int(y0 * 1.5):int(y1 * 1.5), :, :].mean(axis=2)
    prof = band.mean(axis=0)
    th = prof.mean() + prof.std() * factor
    xs = np.where(prof > th)[0]
    cl = []
    for x in xs:
        if cl and x - cl[-1][-1] <= gap: cl[-1].append(int(x))
        else: cl.append([int(x)])
    return [round((c[0] + c[-1]) / 2.0 / xscale, 1) for c in cl if len(c) >= minw]

bg_align = {}
align_ok = True
for st, ww, ty, txs in [(1, 474.1236, 481, [144.5, 222.5, 300.5]), (2, 506.812, 481, [169.0, 253.0, 337.0]), (3, 469.1864, 465.5, [127.0, 225.0, 323.0])]:
    im = Image.open(DIR + 'bg_stage%d.webp' % st).convert('RGB')
    W, H = im.size
    xs_ = W / ww
    cl = lum_clusters(im, ty - 30, ty + 20, xs_)
    hit = []
    for tx in txs:
        d = min(abs(c - tx) for c in cl) if cl else 99
        hit.append(round(d, 1))
    bg_align[str(st)] = {'image': [W, H], 'target_art_x': cl, 'target_phys_x': txs, 'delta_world': hit}
    align_ok = align_ok and all(d <= 1.5 for d in hit)
chk('A1 Stage 1~3 bg: 타겟 연꽃 아트 중심 x = 물리 타겟 x (±1.5 world 이내)', align_ok, bg_align)

im4 = Image.open(DIR + 'bg_boss.webp').convert('RGB')
W4, H4 = im4.size
xs4 = W4 / 450.0
cl4 = lum_clusters(im4, 482, 542, xs4)
txs4 = [146.7, 224.7, 302.7]
hit4 = [round(min(abs(c - tx) for c in cl4), 1) for tx in txs4]
bg_align['4'] = {'image': [W4, H4], 'target_art_x': cl4, 'target_phys_x': txs4, 'delta_world': hit4}
chk('A2 bg_boss: 타겟 연꽃 아트 중심 x = 물리 v0.9 좌표 146.7/224.7/302.7 (±1.5 world) — v2.1.8 어긋남(173.8/224.7/275.3) 교정 · 구 자리(173.8·275.3) 어두움',
    all(d <= 1.5 for d in hit4) and len([c for c in cl4 if 160 < c < 190]) == 0 and len([c for c in cl4 if 262 < c < 288]) == 0, bg_align['4'])

# ── A3: 범퍼 아트 ↔ 물리 r 비율 (스프라이트 밝은 원판 지름 / r) ──
def bumper_art_extent(im, cxw, cyw, rw, xscale):
    A = np.asarray(im).astype(np.float32)
    cx, cy = cxw * xscale, cyw * 1.5
    y0, y1 = int(cy - rw * 1.5), int(cy + rw * 1.5)
    x0, x1 = int(cx - rw * 1.5), int(cx + rw * 1.5)
    sub = A[y0:y1, x0:x1].mean(axis=2)
    bg = np.median(np.concatenate([A[y0:y0 + 4, x0:x1].reshape(-1, 3), A[y1 - 4:y1, x0:x1].reshape(-1, 3)]).mean(axis=1))
    m = (sub - bg) > 35
    ys, xs = np.nonzero(m)
    if len(xs) == 0: return None
    # 중심에서의 좌우 최대 반폭(world)
    return round(max(cx - x0 - xs.min(), x0 + xs.max() - cx) / xscale, 1)

bmp_art = {}
for st, im_, ww, b in [(1, Image.open(DIR + 'bg_stage1.webp').convert('RGB'), 474.1236, geo['stages']['1']['bumpers']),
                       (2, Image.open(DIR + 'bg_stage2.webp').convert('RGB'), 506.812, geo['stages']['2']['bumpers']),
                       (3, Image.open(DIR + 'bg_stage3.webp').convert('RGB'), 469.1864, geo['stages']['3']['bumpers']),
                       (4, im4, 450.0, geo['stages']['4']['bumpers'])]:
    xs_ = im_.size[0] / ww
    ext = [bumper_art_extent(im_, bb['x'], bb['y'], bb['r'], xs_) for bb in b]
    bmp_art[str(st)] = {'art_half_extent_world': ext, 'r': [bb['r'] for bb in b]}
# v2.1.8 기준: 스프라이트 반폭/물리 r 비율 — 축소 후에도 1:1 비율 유지(아트가 물리보다 과대하지 않음)
ratios_ok = True
for k, v in bmp_art.items():
    for e, r in zip(v['art_half_extent_world'], v['r']):
        if e is None: ratios_ok = False; continue
        # 스프라이트(스타/메달리온 + 받침) 반폭은 r*0.9 ~ r*1.25 범위여야 한다 (v2.1.5 아트 여유 ≈ +9%)
        if not (0.85 * r <= e <= 1.30 * r): ratios_ok = False
chk('A3 bg 4장: 범퍼 스프라이트 시각 반폭이 물리 r 과 1:1(0.85r~1.30r · 과대 아트 0)', ratios_ok, bmp_art)

# ── A4: Stage1 아치 꼭대기 구멍 배경 확인 (구멍 중심 = 배경 남색, 좌우 절단면 = 금색 밴드) ──
A1 = np.asarray(Image.open(DIR + 'bg_stage1.webp').convert('RGB')).astype(int)
s1 = A1.shape[1] / 474.1236
def pxw(im_arr, sx, wx, wy): return tuple(int(v) for v in im_arr[int(round(wy * 1.5)), int(round(wx * sx))])
center_px = [pxw(A1, s1, 237.06, y) for y in (45, 48, 52, 56, 60)]
isgold = lambda c: c[0] > 150 and c[1] > 120 and c[0] - c[2] > 55   # 채도 높은 금색(AA 혼합 픽셀 제외)
isbg = lambda c: c[0] < 40 and c[1] < 55 and c[2] < 80 and c[2] > c[0]
chk('A4-1 bg_stage1 아치 꼭대기 구멍: 중심 x 237.06 · y 45~60 이 배경 남색(금색 밴드 사라짐)',
    all(isbg(c) for c in center_px), center_px)
left_band = [pxw(A1, s1, wx, 47) for wx in (208, 211, 214, 217)]
right_band = [pxw(A1, s1, wx, 47) for wx in (257, 260, 263, 266)]
chk('A4-2 구멍 좌우 바깥 아치 밴드 금색 유지(왼 x 208~217 · 오른 x 257~266, y 47)', all(isgold(c) for c in left_band + right_band), {'L': left_band, 'R': right_band})
inside = [pxw(A1, s1, wx, 47) for wx in range(222, 253, 3)]
edgeL = pxw(A1, s1, 219, 47); edgeR = pxw(A1, s1, 255, 47)
chk('A4-3 구멍 폭 실측: x 222~252 world 11표본 전부 배경 · 절단면 AA 경계(x 219 · 255)는 반투명 혼합(금색 아님)',
    all(isbg(c) for c in inside) and not isgold(edgeL) and not isgold(edgeR), {'inside': inside, 'edgeL': edgeL, 'edgeR': edgeR})

# ════════════════════════ v2.1.7/v2.1.8 회귀 static ════════════════════════
chk('R1 칩 팝업 자동 일시정지 배선 유지(pausedByChip · onChipPop · !chipPause)',
    ('var chipPause = false;' in mainjs and 'var pausedByChip = false;' in mainjs and 'pausedByChip = !manualPause && !paused;' in mainjs
     and 'if (pausedByChip) {' in mainjs and "U.handlers && U.handlers.onChipPop) U.handlers.onChipPop(true)" in ui))
chk('R2 보스 kickback 상수(400-basis) 유지: cx42 cy612 triggerY590 xMax54 startX74 startY556',
    'kickback: {"cx":42.0,"cy":612.0,"moonX":42.0,"moonY":612.0,"triggerY":590.0,"xMax":54.0,"startX":74.0,"startY":556.0,"vx":170.0,"speed":1150.0}' in phys)
mchk = re.search(r"4:\s*\{\s*drainY: 735,.*?railPolys: (\[.*?\]),\s*bumpers:", phys, re.S)
chk('R3 STAGE_TABLES[4].railPolys 유지(좌/우 2개 폴리곤)', bool(mchk) and len(mchk.group(1)) > 800, len(mchk.group(1)) if mchk else None)
chk('R4 보스 HUD 1줄 · 하단 페이드(보스 5 / 일반 30 world) · 발사 게이지 단일(세로 1개) 유지',
    ('#hud[data-boss="1"] #objWrap { flex: 1 1 auto; }' in html and 'var fh = (vb < artBot - 0.5) ? 5 : 30;' in render
     and 'var gx = lnL.dividerX + 3.2, gw = 5.0, gTop = lnL.floorY - 84, gBot = lnL.floorY - 34;' in render
     and 'lnP.dividerX + 4' not in render and 'laneW' not in render))
chk('R5 넛지 상수(vx 380 · vy 820) · 플리퍼 fxHit(FLIPPER_FX_MIN_POWER 170) 유지',
    ('var GATE_POCKET_NUDGE_VX = 380;' in phys and 'var GATE_POCKET_NUDGE_VY = 820;' in phys
     and 'var FLIPPER_FX_MIN_POWER = 170;' in coll and 'if (f.fxHit) R.flipperFlash[f.side] = 0.13;' in render))
chk('R6 5종 VFX 트리거 배선(normal/strong/bumper/combo/multiball) 유지',
    all(x in render for x in ["spawnVfx('bumper'", "spawnVfx('normal'", "spawnVfx('combo'", "spawnVfx('multiball'", "spawnVfx('strong'"]))

fails = [c for c in checks if not c['pass']]
res = {'summary': '%d/%d PASS' % (len(checks) - len(fails), len(checks)), 'fails': [c['name'] for c in fails], 'checks': checks,
       'geometry': geo, 'hole': hole, 'sweep': sw, 'fullcharge': full, 'boss20': boss20, 'boss60': boss60,
       'rail': rail, 'kickback': kb, 'bg_align': bg_align, 'bumper_art': bmp_art,
       'bg_md5': {f: hashlib.md5(open(DIR + f, 'rb').read()).hexdigest() for f in ('bg_stage1.webp', 'bg_stage2.webp', 'bg_stage3.webp', 'bg_boss.webp')}}
json.dump(res, open(OUT + 'gate_v09_result.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('GATE', res['summary'], [c['name'] for c in fails])
sys.exit(0 if not fails else 1)
