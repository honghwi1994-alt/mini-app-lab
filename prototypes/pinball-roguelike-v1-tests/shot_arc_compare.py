# -*- coding: utf-8 -*-
"""06-skillshot-arc-compare.png — Stage 1 약/스킬샷/강/풀 발사 궤적 오버레이 (bg_stage1.webp 위)"""
import json, quickjs, numpy as np
from PIL import Image
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Ellipse

DIR = '/workspace/mini-apps/pinball-roguelike/'
ctx = quickjs.Context()
for f in ['v2data.js', 'physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js']:
    ctx.eval(open(DIR + f, encoding='utf-8').read())

TRAJ = r'''
(function(cfg){
  var P=PinballPhysics, G=PinballGame, out={};
  var _seed=1; Math.random=function(){ _seed=(_seed*1664525+1013904223)>>>0; return _seed/4294967296; };
  _seed=cfg.seed>>>0;
  var run=G.createRun(cfg.seed); G.beginRun(run); run.phaseNo=1; G.startNode(run,'normal');
  var w=run.world, t=run.world.table; G.launch(run, cfg.power);
  var pts=[], crown=false, top=false, first=null, drain=false, tsec=0, hit=[];
  pts.push([w.balls[0].x, w.balls[0].y]);
  for (var s=0; s<Math.ceil(cfg.dur/P.DT); s++){
    G.stepRun(run); tsec+=P.DT;
    for (var i=0;i<run.flashes.length;i++){
      var f=run.flashes[i];
      if (f.kind==='bumper') hit.push('B'+'ABC'[f.idx||0]);
      if (f.kind==='target') hit.push('T');
      if (f.kind==='rollover') hit.push('R');
      if (f.kind==='drain') drain=true;
      if (!first && (f.kind==='bumper'||f.kind==='target'||f.kind==='sling'||f.kind==='flipper'||f.kind==='bossHit')) first=f.kind;
    }
    run.flashes.length=0; run.banners.length=0; run.popups.length=0;
    var b=w.balls[0]; if(!b) break;
    if (s%2===0) pts.push([+b.x.toFixed(1), +b.y.toFixed(1)]);
    if (Math.abs(b.x-t.archHole.cx)<=14 && b.y<44) top=true;
    if (!crown && !first && top && Math.abs(b.x-t.archHole.cx)<=12 && b.y>=55 && b.y<=130 && b.vy>0){ crown=true; hit.push('HOLE@'+tsec.toFixed(2)); }
    if (drain || tsec>=cfg.dur) break;
  }
  out = {pts: pts, crown: crown, drain: drain, tsec: +tsec.toFixed(2), hit: hit, cx: t.archHole.cx};
  return JSON.stringify(out);
})(CFG)
'''
SEED = 1000
runs = [('약 0.20 · 파워 1100 → 아치 상단 미달, 레인 귀환', 1100, '#C9D6E3'), ('중 0.33 · 파워 1262 → 구멍 낙하 → 범퍼 C·B', 1262, '#3FE0C5'),
        ('강(풀차지) 1.00 · 파워 2100 → 외곽 아치 한 바퀴 → 좌측 드레인', 2100, '#FF7A9A')]
data = {}
for label, power, col in runs:
    cfg = {'seed': SEED, 'power': power, 'dur': 2.6}
    r = json.loads(ctx.eval(TRAJ.replace('CFG', json.dumps(cfg))))
    data[power] = r
    print(power, 'crown', r['crown'], 'drain', r['drain'], 't', r['tsec'], 'hits', r['hit'][:6])

bg = np.asarray(Image.open(DIR + 'bg_stage1.webp').convert('RGB'))
H, W = bg.shape[:2]
ww = 474.1236
fig, ax = plt.subplots(figsize=(W / 100.0, H / 100.0), dpi=200)
ax.imshow(bg, extent=[0, ww, 800, 0], interpolation='nearest')
ax.set_xlim(0, ww); ax.set_ylim(800, 0)
ax.set_facecolor('#0b1220')
for (label, power, col), ls in zip(runs, ['-', '-', '-']):
    r = data[power]
    pts = np.array(r['pts'])
    lw = 3.2 if power == 1262 else 2.2
    ax.plot(pts[:, 0], pts[:, 1], ls, color=col, lw=lw, alpha=0.95, label=label, solid_capstyle='round')
    ax.plot(pts[-1, 0], pts[-1, 1], 'o', color=col, ms=7, mec='#0b1220', mew=1.2)
cx = data[1262]['cx']
ax.add_patch(Ellipse((cx, 53), 36, 26, fill=False, ec='#ffffff', lw=1.8, ls=':'))
import matplotlib.patheffects as pe
_ol = [pe.withStroke(linewidth=2.6, foreground='#0b1220')]
ax.annotate('스킬샷 구멍 36 world\n(아치 꼭대기 상시 개방)', xy=(cx - 18, 47), xytext=(18, 96),
            color='#ffffff', fontsize=10.5, family='Noto Sans CJK KR', va='center', path_effects=_ol,
            arrowprops=dict(arrowstyle='-|>', color='#ffffff', lw=1.6, shrinkA=4, shrinkB=4))
ax.annotate('', xy=(cx + 6, 168), xytext=(cx + 2, 70), arrowprops=dict(arrowstyle='-|>', color='#3FE0C5', lw=1.6, ls='--'))
ax.text(cx + 14, 148, '구멍으로 낙하 → 범퍼 C · B', color='#BFF7EC', fontsize=9.5, family='Noto Sans CJK KR', va='center', path_effects=_ol)
ax.text(10, 18, '참고: 중강 0.50(파워 1475)도 외곽 아치를 돌아 좌측으로 드레인', color='#C9D6E3', fontsize=8.5, family='Noto Sans CJK KR', va='center', path_effects=_ol)
leg = ax.legend(loc='lower right', bbox_to_anchor=(0.992, 0.012), fontsize=9.5, framealpha=0.86, facecolor='#0b1220', edgecolor='#c9a96e',
                labelcolor='#F5EBD6', prop={'family': 'Noto Sans CJK KR', 'size': 9.5})
fig.suptitle('STARFALL GARDEN v0.9 · Stage 1 발사 궤적 비교 (같은 시드 · 같은 게이지 조건)', color='#F5EBD6', fontsize=11, family='Noto Sans CJK KR', y=0.985)
ax.set_xticks([]); ax.set_yticks([])
for sp in ax.spines.values(): sp.set_color('#c9a96e')
plt.subplots_adjust(left=0.01, right=0.99, top=0.95, bottom=0.03)
out = '/workspace/tmp/starfall-v09/06-skillshot-arc-compare.png'
plt.savefig(out, dpi=200, facecolor='#0b1220')
print('saved', out)
json.dump({str(k): {'crown': v['crown'], 'drain': v['drain'], 'tsec': v['tsec'], 'hits': v['hit'][:8], 'npts': len(v['pts'])} for k, v in data.items()},
          open('/workspace/tmp/starfall-v09/arc_compare.json', 'w'), ensure_ascii=False, indent=1)
