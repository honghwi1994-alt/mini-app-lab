# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.4 단위·회귀 검증 (quickjs)
  A1 N04 스테이지당 최대 1회 제한 · spent 상태 · 스테이지 리셋
  A3 정예 기믹 안내(상수/문구/ELITE_SEQ seq 태그)
  A4 일반전 오른쪽 아웃레인 닫힘(16.0) · 정예 22.0 개방 · 보스 개방
  B2 범퍼 반경/세로 높이 축소 · 플리퍼 캐치 +2(정예/보스)
  B1/B4 정적 규칙: shadowBlur 0 · ☠ 0 · 금지 문구 0 · MAX_DPR 1.5 · arc 링 제거 · dotburst 제한
  ACTIVE CHALLENGE CSS(펄스/핍/CLEAR/blur 금지)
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
        print('  FAIL', name, json.dumps(detail, ensure_ascii=False)[:500] if detail is not None else '')

JS = r'''
(function(){
  var P=PinballPhysics, C=PinballCollision, E=PinballEffects, G=PinballGame, D=PinballV2Data;
  var out={};
  // ---- A1 N04 stage limit ----
  var run=G.createRun(101); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal');
  E.addEffect(run.effects,'N04'); E.resetForGame(run);
  var t0=run.time, flips=[];
  function flip(side, bid, dt){ run.time=t0+dt; E.onRealHit(run,{type:'flipper',side:side,active:true,ballId:bid}); }
  flip('L',7,0.10); flip('R',7,0.25);
  var fired1=run.effectTotals.N04||0, shield1=run.effects.buf.n04Shield, used1=run.effects.buf.n04Used;
  // after 6s cooldown, repeat L/R many times — must not refire in same stage
  for (var k=0;k<5;k++){ flip('L',8+k,k*9+0.1); flip('R',8+k,k*9+0.3); }
  var fired2=run.effectTotals.N04||0;
  var beforeSave=fired2;
  var stWhile=JSON.stringify(E.getStatus(run)[0]);
  var save=E.consumeDrainSave(run,{x:100});
  var shieldAfter=run.effects.buf.n04Shield, usedAfter=run.effects.buf.n04Used;
  var statusAfter=E.getStatus(run)[0];
  var hudItem=E.getChallengeHudList(run).items[0];
  var objTxt=E.getObjective(run).text;
  flip('L',30,60); flip('R',30,60.2);
  var fired3=run.effectTotals.N04||0;   // save(1) + fire(1) = 2 이어야 (재발동 0)
  // reset next stage -> available again
  E.resetForGame(run);
  var usedReset=run.effects.buf.n04Used, shieldReset=run.effects.buf.n04Shield;
  flip('L',40,70.1); flip('R',40,70.25);
  var firedNext=run.effectTotals.N04||0;
  out.n04={fired1:fired1, shield1:shield1, used1:used1, fired2:fired2, beforeSave:beforeSave, fired3:fired3, save:save,
    shieldAfter:shieldAfter, usedAfter:usedAfter, statusWhile:stWhile, statusAfter:statusAfter,
    hudState:hudItem?hudItem.state:null, hudCount:hudItem?hudItem.countText:null, objTxt:objTxt,
    usedReset:usedReset, shieldReset:shieldReset, firedNext:firedNext};

  // S16 still allowed + priority preserved
  var r2=G.createRun(102); G.beginRun(r2); r2.phaseNo=1; G.startNode(r2,'normal');
  E.addEffect(r2.effects,'N04'); E.addEffect(r2.effects,'S16'); E.resetForGame(r2);
  r2.time=0.1; E.onRealHit(r2,{type:'flipper',side:'L',active:true,ballId:1}); r2.time=0.2; E.onRealHit(r2,{type:'flipper',side:'R',active:true,ballId:1});
  var s16first=E.consumeDrainSave(r2,{x:50}); var n04second=E.consumeDrainSave(r2,{x:50});
  out.s16={first:s16first, second:n04second};

  // ---- A4 outlane gap / drop ----
  out.gaps={}; out.drop={};
  var WALL={1:352.0,2:355.3,3:353.3};
  for (var st=1; st<=3; st++){
    var wn=P.createWorld({stage:st,kind:'normal',kickback:true});
    var we=P.createWorld({stage:st,kind:'elite',kickback:true});
    function rp(w){ var p=null; for(var i=0;i<w.table.posts.length;i++){ if(!p||w.table.posts[i].x>p.x) p=w.table.posts[i]; } return p; }
    var pn=rp(wn), pe=rp(we), wall=WALL[st]*P.STAGE_TABLES[st].sx;
    out.gaps[st]={normal:+(wall-(pn.x+pn.r)).toFixed(2), elite:+(wall-(pe.x+pe.r)).toFixed(2), kindN:wn.table.kind, kindE:we.table.kind};
    // drop through gap: ball centered in gap, from post.y-40 with vy=300
    var res={normalPass:0, elitePass:0, trials:12};
    for (var tr=0; tr<12; tr++){
      for (var mi=0; mi<2; mi++){
        var w = mi===0 ? P.createWorld({stage:st,kind:'normal',kickback:true}) : P.createWorld({stage:st,kind:'elite',kickback:true});
        var post=rp(w); var wl=WALL[st]*P.STAGE_TABLES[st].sx;
        var gx=(post.x+post.r+wl)/2;
        P.clearBalls(w); var b=P.spawnBall(w, gx, post.y-12, 0, 160);
        var passed=false;
        for (var i2=0;i2<150;i2++){ P.step(w,1/60); if(!b.alive) break; if (b.y>post.y+28 && b.x>post.x-4) { passed=true; break; } }
        if (mi===0 && passed) res.normalPass++;
        if (mi===1 && passed) res.elitePass++;
      }
    }
    out.drop[st]=res;
  }

  // ---- B2 geometry ----
  out.geo={};
  for (var st2=1; st2<=4; st2++){
    var kind = st2===4 ? 'boss' : 'normal';
    var w2=P.createWorld({stage:st2,kind:kind,kickback:true});
    var tt=w2.table.targets.filter(function(x){return (x.kind||'target')==='target';});
    var gaps=[]; for(var gi=1;gi<tt.length;gi++) gaps.push(+(tt[gi].x-tt[gi-1].x-2*tt[gi].r).toFixed(1));
    out.geo[st2]={br:w2.table.bumpers.map(function(b){return b.r;}), by:w2.table.bumpers.map(function(b){return b.y;}),
      tx:tt.map(function(x){return +x.x.toFixed(1);}), ty:tt.map(function(x){return x.y;}), gaps:gaps,
      flips:w2.flippers.map(function(f){return +f.len.toFixed(2);})};
  }
  var we1=P.createWorld({stage:1,kind:'elite',kickback:true}), wn1=P.createWorld({stage:1,kind:'normal',kickback:true});
  out.flipCatch={nR:wn1.flippers[1].len, eR:we1.flippers[1].len,
    bR:P.createWorld({stage:4,kind:'boss',kickback:true}).flippers[1].len,
    bRn:P.createWorld({stage:4,kind:'normal',kickback:true}).flippers[1].len};

  // ---- A3 elite objective seq ----
  var r3=G.createRun(103); G.beginRun(r3); r3.phaseNo=1; G.startNode(r3,'elite');
  var o=E.getObjective(r3); var tseq=[]; for (var tk in o.targets.targets){ tseq.push({k:tk, mode:o.targets.targets[tk].mode, num:o.targets.targets[tk].num, seq:!!o.targets.targets[tk].seq}); }
  out.eliteObj={id:o.id, name:o.name, text:o.text, targets:tseq, seqNext:r3.seqNext};
  out.tune={armor:C.TUNE.eliteArmorDestroy, step:C.TUNE.eliteSeqStep, complete:C.TUNE.eliteSeqComplete};
  return JSON.stringify(out);
})()
'''
r = json.loads(ctx.eval(JS))
n04 = r['n04']
chk('A1 N04: 같은 공 좌→우 첫 발동 1회 · n04Shield/n04Used true', n04['fired1'] == 1 and n04['shield1'] is True and n04['used1'] is True, n04)
chk('A1 N04: 쿨다운 지난 뒤 반복해도 스테이지 내 재발동 0 (1회 고정)', n04['fired2'] == 1, n04)
chk('A1 N04: 구제 소비 → shield false · used true(재충전 불가) · 상태 spent/사용 완료', n04['save'] == 'N04' and n04['shieldAfter'] is False and n04['usedAfter'] is True and n04['statusAfter'].get('state') == 'spent' and '사용' in n04['statusAfter'].get('text','') and n04['hudState'] == 'spent' and n04['hudCount'] == '사용 완료', n04)
chk('A1 N04: 대표 목표 문구 사용 완료 · 구제 후 반복에도 재발동 0(발동1+구제1=2)', '사용 완료' in n04['objTxt'] and n04['fired3'] == 2 and n04['beforeSave'] == 1, n04)
chk('A1 N04: 다음 스테이지 resetForGame → n04Used false/충전 해제 → 다시 1회 발동 가능(누적 3)', n04['usedReset'] is False and n04['shieldReset'] is False and n04['firedNext'] == 3, n04)
chk('A1 S16 우선순위 유지(S16 → N04 순차 소비)', r['s16']['first'] == 'S16' and r['s16']['second'] == 'N04', r['s16'])

for st in ('1', '2', '3'):
    g = r['gaps'][st]; d = r['drop'][st]
    chk(f'A4 stage{st}: 일반전 right gap 16.0(<20 닫힘) · 정예전 22.0 개방', abs(g['normal'] - 16.0) <= 0.05 and abs(g['elite'] - 22.0) <= 0.05 and g['kindN'] == 'normal' and g['kindE'] == 'elite', g)
    chk(f'A4 stage{st}: 공 낙하 — 일반전 통과 0/12 · 정예전 통과 ≥10/12', d['normalPass'] == 0 and d['elitePass'] >= 10, d)

geo = r['geo']
chk('B2 Stage1: 범퍼 r 27.6(−8%) · y 342/342/388.4(세로 46.4) · 타깃 clearGap 43/43 유지', geo['1']['br'] == [27.6, 27.6, 27.6] and geo['1']['by'] == [342.0, 342.0, 388.4] and geo['1']['gaps'] == [43.0, 43.0], geo['1'])
chk('B2 Stage2: 범퍼 r 28.5(−8.1%) · y 330.7/330.7/376.9(세로 46.2) · clearGap 41/41 유지', geo['2']['br'] == [28.5, 28.5, 28.5] and geo['2']['by'] == [330.7, 330.7, 376.9] and geo['2']['gaps'] == [41.0, 41.0], geo['2'])
chk('B2 Stage3: 범퍼 r 33.5(−6.9%) · y 316/316/361.6(세로 45.6) · clearGap 48/48 유지', geo['3']['br'] == [33.5, 33.5, 33.5] and geo['3']['by'] == [316.0, 316.0, 361.6] and geo['3']['gaps'] == [48.0, 48.0], geo['3'])
chk('B2 Boss(4): 범퍼 r 30 · y 377.3/377.7/427.3 · clearGap 36 유지(무수정)', geo['4']['br'] == [30, 30, 30] and geo['4']['by'] == [377.3, 377.7, 427.3] and geo['4']['gaps'] == [36.0, 36.0], geo['4'])
fc = r['flipCatch']
chk('B2 정예/보스 오른쪽 플리퍼 캐치 +2 (일반 대비)', abs(fc['eR'] - fc['nR'] - 2.0) < 0.01 and abs(fc['bR'] - fc['bRn'] - 2.0) < 0.01, fc)

eo = r['eliteObj']
chk('A3 정예 목표 ELITE_SEQ · 다음 타깃 1번에 seq 태그 true', eo['id'] == 'ELITE_SEQ' and any(t['seq'] and t['num'] == '1' for t in eo['targets']), eo)
chk('A3 기믹 보너스 상수: 장갑 파괴 +600 · 순차 단계 +400 · 완성 +1,000', r['tune'] == {'armor': 600, 'step': 400, 'complete': 1000}, r['tune'])

# ---- static source checks ----
files = [f for f in os.listdir(DIR) if f.endswith('.js') or f == 'index.html']
src = {f: open(DIR + f, encoding='utf-8').read() for f in files}
allsrc = '\n'.join(src.values())
chk('B4 shadowBlur 0건 (전체 소스)', all('shadowBlur' not in s for s in src.values()), [f for f, s in src.items() if 'shadowBlur' in s])
chk('지도 해골(☠) 0건', all('\u2620' not in s for s in src.values()))
chk('금지 문구 0건: 산 물건은 즉사 적용 · 이펙트 카드', '즉사 적용' not in allsrc and '이펙트 카드' not in allsrc)
chk('문구 확인: 산 물건은 즉시 적용 · 조합 카드', '산 물건은 즉시 적용' in src['ui.js'] and '조합 카드' in src['ui.js'])
chk('MAX_DPR 1.5 (render.js·minicards.js) · imageSmoothingEnabled=false (minicards)',
    re.search(r'var MAX_DPR = 1\.5', src['render.js']) is not None and re.search(r'var MAX_DPR = 1\.5', src['minicards.js']) is not None and 'ctx.imageSmoothingEnabled = false' in src['minicards.js'])
chk('B4 VFX: arc() 링 스트로크 제거 — drawFxLayer 에 ctx.arc/stroke 링 없음', ('drawDotRing' in src['render.js']) and ('ctx.arc(rg.x' not in src['render.js']))
chk('B4 VFX: 빨간 원 점멸 링(#F87171 ring) 제거 · 보스 마커 arc 제거', "#F87171" not in src['render.js'] and "rgba(252,165,165" not in src['render.js'] and "layerBoss는" not in src['render.js'])
_r = src['render.js']; _bumpBlock = _r[_r.index("case 'bumper':"):_r.index("case 'bossHit':")]; _tgtBlock = _r[_r.index("case 'target':"):_r.index("case 'bossHit':")]
chk('B4 4프레임 도트 폭발: dotburst 스폰 제한(보스·장갑·연쇄·효과·콤보) · 일반 범퍼/타깃 피격 스폰 0',
    _r.count('spawnDotBurst(') == 9 and 'spawnDotBurst(' not in _bumpBlock and 'spawnDotBurst(' not in _tgtBlock and "spawnVfx('explosion'" not in _r)
chk('B4 도트 폭발 렌더 imageSmoothingEnabled=false · 4프레임 life 0.36s(0.09s/프레임)', 'DOTBURST_N = 4, DOTBURST_LIFE = 0.36' in src['render.js'] and 'imageSmoothingEnabled = false;\n          ctx.drawImage(vImg' in src['render.js'])
chk('A3 안내 문구 소스: 장갑 2타 파괴 +600 · 순차 1→2→3 +1,000 · 순차 태그',
    '장갑 2타 파괴 +600' in src['render.js'] and '순차 1→2→3 +1,000' in src['render.js'] and "tgt.seq ? '순차'" in src['render.js'] and '장갑 2타 +600' in src['ui.js'])
chk('B2 라벨/핍 밀착: 타깃 라벨 +7.0 · 핍 +17.0 (기존 +10.5 / +21.5)',
    'tg.y + tg.r + 7.0' in src['render.js'] and ': tg.r + 17.0' in src['render.js'])
# ACTIVE CHALLENGE CSS
h = src['index.html']
def rule(sel):
    m = re.search(re.escape(sel) + r'\s*\{([^}]*)\}', h)
    return m.group(1) if m else ''
ch_card = rule('#chCard')
ch_states = [rule('#chCard[data-state="%s"]' % st) for st in ('idle', 'progress', 'active', 'cd', 'spent')]
blur_ok = ('box-shadow: none' in ch_card) and all('box-shadow' not in s for s in ch_states)
chk('ACTIVE CHALLENGE 평상시: #chCard/상태 규칙 box-shadow 없음(블러 0) · 1px 테두리', blur_ok and 'border: 1px solid' in ch_card, ch_states)
chk('ACTIVE CHALLENGE 카운트 전진: chPulseMint 240ms · inset 0 0 0 1px #3FE0C5 (블러 0)',
    '.chItem.chPulseMint' in h and '@keyframes chMintPulse' in h and 'inset 0 0 0 1px #3FE0C5' in h and '.24s' in h)
chk('ACTIVE CHALLENGE 달성 직전: urgent 코너 핍 ::before/::after · chPip 260ms steps(2) (opacity만)',
    '.chItem[data-state="urgent"]::before' in h and '@keyframes chPip' in h and '.26s' in h and 'steps(2, end)' in h)
chk('ACTIVE CHALLENGE CLEAR: chPulseClear 260ms 골드 플래시 → 차분한 완료(1px inset #C9A96E)',
    '.chItem.chPulseClear' in h and '@keyframes chGoldPulse' in h and 'inset 0 0 0 1px rgba(201,169,110,.50)' in h and 'rgba(243,192,82,.22)' in h)
# no blur box-shadow in ch block
m = re.search(r'/\* ── 하단 HUD: ACTIVE CHALLENGE.*?(?=#pausedNote)', h, re.S)
chblock = m.group(0) if m else ''
_bs = re.findall(r'box-shadow:\s*([^;]+);', chblock)
def _blurOf(v):
    if 'none' in v: return 0
    toks = re.findall(r'-?\d+(?:\.\d+)?(?:px)?', v)
    return float(toks[2]) if len(toks) >= 3 else 0
chk('ACTIVE CHALLENGE 블록에 블러 box-shadow 0 (모든 px 3번째 blur=0 · none)', all(_blurOf(v) == 0 for v in _bs), _bs[:4])
# map / card css
chk('지도: 완료 노드 채도 낮춤 filter saturate(.45) · 상단 바 left 12/width 426/경계선 9px 정렬',
    'filter: saturate(.45)' in h and '#scMap .topBar { left: 12px; top: 8px; width: 426px' in h and '#scMap .topBar::after { content: \'\'; position: absolute; left: 9px; right: 9px;')
chk('카드 선택 강조: kbdFocus 보라/굵은 outline 제거 → 브라스 2px + 민트 인디케이터(블러 0)',
    '.card.kbdFocus { outline: none;' in h and 'inset 0 0 0 2px #C9A96E, inset 0 0 0 3px rgba(63,224,197,.85)' in h)
chk('LEGEND 카드 테두리 보라(#B57CFF) 제거 → 브라스 #C9A96E',
    '.card[data-grade="LEGEND"] { border: 1px solid #C9A96E;' in h and '.card[data-grade="LEGEND"] .cArt { border-color: #C9A96E; }' in h)

fails = [c['name'] for c in checks if not c['pass']]
out = {'checks': checks, 'fails': fails, 'detail': r,
       'summary': {'total': len(checks), 'pass': len(checks) - len(fails), 'fail': len(fails)}}
open('/workspace/tmp/starfall-v214/work/gate_v214_result.json', 'w').write(json.dumps(out, ensure_ascii=False, indent=1))
print('gate_v214:', out['summary'])
sys.exit(1 if fails else 0)
