# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.6 — Playwright 검증
   390×650 / 390×712 / 390×844@2x · 콘솔/페이지 에러 0 · 에셋 200 OK
   · 상단 통합 스트립(빈 상태/칩/+N/도감)·pointer-events 분리·하단 바 제거
   · 칩 상태 3종(민트 펄스·urgent 코너 핍·CLEAR 골드)·상세 팝업(스트립 바로 아래)
   · 도감 스크롤 끝 [table] 잘림 0
   · 보스 타이틀↔-10 HP 분리·WEAKPOINT↔COMBO 비중첩·중복 0
   · 우측 차단 구조물 normal(픽셀 밝음/게이트 있음) vs elite(없음/어두움)
   · 힌트·화살표 위치(타깃·슬링·배지 비겹침) · LV 배지 간격
   · VFX 크로스페이드(explosion·chaos blended) · bench D 30초
"""
import json, os, threading, http.server, functools, time
from playwright.sync_api import sync_playwright

_ROOT = '/workspace/mini-apps/pinball-roguelike'
OUT = '/workspace/tmp/starfall-v216/'
os.makedirs(OUT, exist_ok=True)
PORT = 8835

class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html' % PORT

rep = {'checks': [], 'shots': [], 'viewports': {}, 'bench': {}}
fails = []
def chk(name, cond, detail=None):
    rep['checks'].append({'name': name, 'pass': bool(cond), 'detail': detail})
    if not cond:
        fails.append(name)
        print('  ✗ FAIL', name, json.dumps(detail, ensure_ascii=False)[:420] if detail is not None else '')

def shot(pg, name):
    path = OUT + name
    pg.screenshot(path=path)
    rep['shots'].append(path)
    print('  shot', name)

def start_node(pg, phaseNo, kind):
    pg.evaluate("""(a)=>{ const r=PinballApp.getRun(); r.phaseNo=a.phaseNo; r.phaseNo=a.phaseNo; PinballApp.dev.startNode(a.kind);
      if (a.kind==='boss'){ r.bossMaxHp=9999; r.bossHp=9999; } }""", {'phaseNo': phaseNo, 'kind': kind})
    pg.wait_for_timeout(420)

def geom_all(pg):
    return pg.evaluate("""()=>{ const R=PinballApp.renderer, r=PinballApp.getRun(), v=R.view, st=document.getElementById('stage').getBoundingClientRect();
      const t=r.world.table, h=R.lastLaneHint, g=R.lastOutlaneGate, s=v.scale;
      return { stage:t.stage, kind:r.stageKind, s:s, dividerX:t.dividerX, ww:t.worldW, worldH:800,
        stageRect:{t:st.top,b:st.bottom,l:st.left,r:st.right,w:st.width,h:st.height}, ox:v.ox, oy:v.oy,
        hint:h, gate:g, gap:t.rightOutlaneGap,
        targets:t.targets.map(x=>({id:x.id,x:x.x,y:x.y,r:x.r,kind:x.kind||'target'})),
        slings:t.slings.map(x=>({id:x.id,ax:x.ax,ay:x.ay,bx:x.bx,by:x.by})),
        flippers:r.world.flippers.map(f=>({side:f.side,px:f.px,py:f.py,len:f.len,rest:f.rest,r:f.r})),
        bumpers:t.bumpers.map(b=>({id:b.id,x:b.x,y:b.y,r:b.r})),
        rollovers:t.rollovers.map(x=>({x:x.x,y:x.y})),
        halfH:R.lvBadgeHalfH(s),
        tbadges: t.targets.map(x=>{ const dy=R.targetBadgeDy(t.stage,x.r,s); const bhw=12.84/s, bhh=R.lvBadgeHalfH(s); const by=x.y+dy; return {id:x.id, x0:x.x-bhw, x1:x.x+bhw, y0:by-bhh, y1:by+bhh}; }),
        bsp: t.bumpers.map(b=>{ const top=b.y+b.r, labY=top+8.6, o={id:b.id}; const dy=R.bumperBadgeDy(t.stage,b.r,s); const bt=b.y+dy-R.lvBadgeHalfH(s); if(t.stage===1||t.stage===3){ o.gapRim=+(((labY-5.4)-top)*s).toFixed(2); o.gap= +((bt-(labY+5.4))*s).toFixed(2); } else if(t.stage===2){ o.gap=+((bt-(top+26.8))*s).toFixed(2); } else { o.gap=+((bt-(top+4.7))*s).toFixed(2); } return o; }),
        tsp: t.targets.filter(x=>(x.kind||'target')!=='boss').map(x=>{ const top=x.y+x.r, labY=top+8.6, o={id:x.id}; const dy=R.targetBadgeDy(t.stage,x.r,s); const bt=x.y+dy-R.lvBadgeHalfH(s); if(t.stage===1||t.stage===3){ o.gapRim=+(((labY-5.4)-top)*s).toFixed(2); o.gap=+((bt-(labY+5.4))*s).toFixed(2); } else if(t.stage===2){ o.gap=+((bt-(top+11.5))*s).toFixed(2); } else { o.gap=+((bt-(top+12.0))*s).toFixed(2); } return o; }) }; }""")

def rect_circle_hit(rx0, ry0, rx1, ry1, cx, cy, cr):
    nx = max(rx0, min(cx, rx1)); ny = max(ry0, min(cy, ry1))
    return (nx-cx)**2 + (ny-cy)**2 < cr*cr - 1e-6

def rect_rect_hit(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1):
    return not (ax1 <= bx0 or bx1 <= ax0 or ay1 <= by0 or by1 <= ay0)

def check_hint(g, tag=''):
    h = g['hint']
    chk('H%s-0 힌트·레인 상태' % tag, h is not None, g.get('gate'))
    if not h:
        return
    hx0, hy0, hx1, hy1 = h['x'], h['y'], h['x'] + h['w'], h['y'] + h['h']
    s = g['s']
    # 타깃(본체·배지)과 비겹침
    hit_t = []
    for t in g['targets']:
        if t['kind'] == 'boss':
            continue
        if rect_circle_hit(hx0, hy0, hx1, hy1, t['x'], t['y'], t['r'] + 1):
            hit_t.append(t['id'] + ':body')
        for bd in g['tbadges']:
            if bd['id'] == t['id'] and rect_rect_hit(hx0, hy0, hx1, hy1, bd['x0'], bd['y0'], bd['x1'], bd['y1']):
                hit_t.append(t['id'] + ':badge')
    chk('H%s-1 힌트가 타깃·배지를 가리지 않음' % tag, len(hit_t) == 0, {'hint': [round(hx0,1), round(hy0,1), round(hx1,1), round(hy1,1)], 'hit': hit_t})
    # 슬링과 비겹침 (세그먼트 샘플)
    hit_s = []
    for sl in g['slings']:
        for k in range(11):
            ux = sl['ax'] + (sl['bx'] - sl['ax']) * k / 10.0
            uy = sl['ay'] + (sl['by'] - sl['ay']) * k / 10.0
            if rect_circle_hit(hx0, hy0, hx1, hy1, ux, uy, 5.0):
                hit_s.append(sl['id'])
                break
    chk('H%s-2 힌트가 슬링샷과 겹치지 않음' % tag, len(hit_s) == 0, {'hit': hit_s, 'hint': [round(hx0,1), round(hy0,1), round(hx1,1), round(hy1,1)]})
    # 레인 옆(분리벽 안쪽·필드 안)
    chk('H%s-3 힌트가 오른쪽 레인 옆(분리벽 왼쪽·필드 안)' % tag, hx1 <= g['dividerX'] - 0.5 and hx0 >= 6 and hx1 <= g['ww'] - 2, {'hx0': round(hx0,1), 'hx1': round(hx1,1), 'dividerX': round(g['dividerX'],1)})
    # 픽셀 화살표: 레인 안·게이지 오른쪽·공 위
    ar = h['arrow']; ball = h['ball']; ax0, ay0, ax1, ay1 = ar['x'], ar['y'], ar['x'] + ar['w'], ar['y'] + ar['h']
    inLane = ax0 > g['dividerX'] + 9.2 and ax1 < g['ww']
    aboveBall = ay1 < ball['y'] - 10
    chk('H%s-4 픽셀 화살표 ↘ 레인 안·게이지 오른쪽·공 위' % tag, inLane and aboveBall, {'arrow': [round(ax0,1), round(ay0,1), round(ax1,1), round(ay1,1)], 'ball': [round(ball['x'],1), round(ball['y'],1)], 'dividerX': round(g['dividerX'],1)})

def check_lv_spacing(g, tag=''):
    stg = g['stage']
    ob = g['bsp']; ot = g['tsp']
    okb = all(all((v.get(k, 9) >= 2.0) for k in ('gapRim', 'gap')) for v in ob)
    okt = all(all((v.get(k, 9) >= 2.0) for k in ('gapRim', 'gap')) for v in ot)
    nm = ('림·라벨·배지' if stg in (1, 3) else '픽셀 플레이트·배지')
    chk('L%s-1 범퍼 %s 간격 ≥2 CSS px' % (tag, nm), okb, ob)
    chk('L%s-2 타깃 %s 간격 ≥2 CSS px' % (tag, nm), okt, ot)

def est_scene(pg, scene_id, btns):
    return pg.evaluate("""(arg)=>{ const sc=document.getElementById(arg.scene); if(!sc||sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
      const vw=innerWidth, vh=innerHeight, bad=[];
      sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice').forEach(el=>{ const r=el.getBoundingClientRect(); if(r.width===0&&r.height===0) return; if(r.left<-3||r.right>vw+3||r.top<-2||r.bottom>vh+2) bad.push({cls:String(el.className).slice(0,24), l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom)}); });
      (arg.btns||[]).forEach(id=>{ const e=document.getElementById(id); if(!e) return; const r=e.getBoundingClientRect(); if(r.width===0&&r.height===0) return; if(r.bottom>vh-1||r.top<0||r.height<20||r.width<20) bad.push({btn:id,t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)}); });
      return {ok:bad.length===0, bad:bad.slice(0,5), vw, vh}; }""", {'scene': scene_id, 'btns': btns})

with sync_playwright() as p:
    browser = p.chromium.launch()
    # ═══════════════ 390×650 — 전체 기능 + 필수 스샷 ═══════════════
    ctx = browser.new_context(viewport={'width': 390, 'height': 650}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []; res200 = {}; resbad = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    def on_resp(resp):
        u = resp.url
        if u.startswith(URL.rsplit('/', 1)[0]):
            name = u.rsplit('/', 1)[1].split('?')[0]
            res200[name] = resp.status
            if resp.status != 200:
                resbad.append([name, resp.status])
    pg.on('response', on_resp)
    pg.goto(URL, wait_until='load')
    pg.wait_for_timeout(1400)
    chk('P0-1 에셋 전부 200 OK (>=40개)', len(res200) >= 40 and len(resbad) == 0, {'n': len(res200), 'bad': resbad})
    # 타이틀
    chk('P0-2 타이틀 화면 fit', est_scene(pg, 'scTitle', ['btnPlay', 'btnContinue', 'btnRecords'])['ok'], est_scene(pg, 'scTitle', ['btnPlay', 'btnContinue', 'btnRecords']))
    pg.click('#btnPlay')
    pg.wait_for_timeout(400)
    vp = {}
    rep['viewports']['650'] = vp
    # 지도 화면
    chk('P0-3 경로 지도 fit·가로 넘침 0', est_scene(pg, 'scMap', ['btnContinue'])['ok'] and not pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'))
    start_node(pg, 1, 'normal')
    pg.wait_for_timeout(400)
    # ── 화면 기하: HUD·스트립·하단 바 제거·플리퍼 ──
    dom = pg.evaluate("""()=>{ const hud=document.getElementById('hud').getBoundingClientRect(), st=document.getElementById('stage').getBoundingClientRect();
      const strip=document.getElementById('effectChips'), row=document.getElementById('chipsRow'), bx=document.getElementById('btnCodex');
      const chips=[...row.querySelectorAll('.chip')];
      const R=PinballApp.renderer, r=PinballApp.getRun(), v=R.view;
      const fl=r.world.flippers.map(f=>({yMax: st.top + v.oy + (f.py + Math.sin(f.rest)*f.len + f.r)*v.scale}));
      return { bottomHud: !!document.getElementById('bottomHud'), bottomRow: !!document.getElementById('bottomRow'), chCard: !!document.getElementById('chCard'),
        hud:{t:hud.top,b:hud.bottom,h:hud.height}, stage:{t:st.top,b:st.bottom,h:st.height},
        stripH: strip.getBoundingClientRect().height, stripPe:getComputedStyle(strip).pointerEvents, rowPe:getComputedStyle(row).pointerEvents,
        codexPe:getComputedStyle(bx).pointerEvents, codexRect:bx.getBoundingClientRect().toJSON(),
        chipCount: chips.length, rowText: row.innerText, chipEmpty: !!row.querySelector('.chipEmpty'),
        flipMaxY: Math.max(fl[0].yMax, fl[1].yMax), innerH: innerHeight,
        safePadB: getComputedStyle(document.getElementById('app')).paddingBottom,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
    }""")
    chk('P1-1 하단 바(#bottomHud/#chCard/#bottomRow) DOM 완전 제거', not dom['bottomHud'] and not dom['bottomRow'] and not dom['chCard'])
    chk('P1-2 스트립 높이 ~28px', 26 <= dom['stripH'] <= 30, dom['stripH'])
    chk('P1-3 pointer-events: 래퍼 none / 칩 행 none / 도감 auto', dom['stripPe'] == 'none' and dom['rowPe'] == 'none' and dom['codexPe'] == 'auto', dom)
    chk('P1-4 보유 0개: 빈 칩 없음 + 보유 조합 없음 문구 + 도감 버튼', dom['chipCount'] == 0 and dom['chipEmpty'] and '보유 조합 없음' in dom['rowText'] and dom['codexRect']['width'] > 30, {'chipCount': dom['chipCount'], 'rowText': dom['rowText']})
    chk('P1-5 HUD 아래에서 스테이지 시작(아치·배지 가림 0)', dom['stage']['t'] >= dom['hud']['b'] - 0.5, {'hudB': dom['hud']['b'], 'stageT': dom['stage']['t']})
    chk('P1-6 플리퍼가 화면 안(하단 바 제거 후 안전 여백)', dom['flipMaxY'] <= dom['innerH'] - 2 and dom['safePadB'] == '0px', {'flipMaxY': dom['flipMaxY'], 'innerH': dom['innerH']})
    chk('P1-7 가로 넘침 0', not dom['overflowX'])
    vp['dom'] = dom
    # ── 스테이지 1 지오메트리(힌트/배지/배리어) ──
    g1 = geom_all(pg)
    check_hint(g1, 'S1')
    check_lv_spacing(g1, 'S1')
    chk('P1-8 일반전 우측 차단 게이트 존재(gap 16.0)', g1['gate'] is not None and g1['gap'] == 16.0 and abs(g1['gate']['gap'] - 16.0) < 0.01, g1['gate'])
    chk('P1-9 롤오버 게이트 2개 유지', len(g1['rollovers']) == 2, g1['rollovers'])
    # 배경 픽셀: 일반전 게이트 영역이 황동색(밝음)
    px_norm = pg.evaluate("""()=>{ const R=PinballApp.renderer, g=R.lastOutlaneGate, v=R.view, dpr=v.dpr, c=R.bgCanvas, ctx=c.getContext('2d');
      const wx=g.x+g.w/2, wy=g.y+g.h/2; const px=Math.round((wx*v.scale+v.ox)*dpr), py=Math.round((wy*v.scale+v.oy)*dpr);
      const d=ctx.getImageData(px-2, py-2, 5, 5).data; let r=0,gg=0,b=0; for(let i=0;i<d.length;i+=4){ r+=d[i]; gg+=d[i+1]; b+=d[i+2]; } const n=25; return {r:Math.round(r/n), g:Math.round(gg/n), b:Math.round(b/n), lum:Math.round(0.3*r/n+0.59*gg/n+0.11*b/n), px:px, py:py}; }""")
    vp['gatePxNormal'] = px_norm
    shot(pg, '01-stage1-normal-650.png')
    # ── 칩 활성 상태(+N·2자 약칭·진행) ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); ['N01','S13','N05'].forEach(id=>PinballEffects.addEffect(r.effects,id)); PinballEffects.resetForGame(r); }""")
    pg.wait_for_timeout(250)
    # 진행 상태 만들기: N01 2회 범퍼, S13 서로 다른 범퍼 2개
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), E=PinballEffects; const bs=r.world.table.bumpers;
      E.onRealHit(r,{type:'bumper', idx:0, id:bs[0].id}); E.onRealHit(r,{type:'bumper', idx:1, id:bs[1].id});
      r.time += 0.1; }""")
    pg.wait_for_timeout(260)
    chips = pg.evaluate("""()=>[...document.querySelectorAll('#chipsRow .chip')].map(c=>({id:c.dataset.id, state:c.dataset.state, grade:c.dataset.grade, short:c.querySelector('.cshort').textContent, prog:c.querySelector('.cprog').textContent, pe:getComputedStyle(c).pointerEvents, r:c.getBoundingClientRect().toJSON()}))
      .concat([{more:(document.querySelector('#chipsRow .chipMore')||{}).textContent||null}])""")
    rowtxt = pg.evaluate("document.getElementById('chipsRow').innerText")
    chk('P2-1 칩 최대 2개 상세 + 나머지 +N', len([c for c in chips if 'id' in c]) == 2 and any(c.get('more') == '+1' for c in chips), chips)
    chk('P2-2 칩: 등급 dot·2자 약칭(별꽃/파동)·진행(2/3)', chips[0].get('short') == '별꽃' and chips[1].get('short') == '파동' and chips[0].get('prog') == '2/3' and chips[1].get('prog') == '2/3', chips[:2])
    chk('P2-3 칩 pointer-events auto', all(c.get('pe') == 'auto' for c in chips if 'id' in c))
    chk('P2-4 민트 펄스 로그(전진 시)', len(pg.evaluate('PinballUI.getChPulseLog()')) > 0, pg.evaluate('PinballUI.getChPulseLog().length'))
    shot(pg, '02-stage1-chips-active-650.png')
    # VFX 크로스페이드 육안 확인용: 진행률이 다른 도트 폭발 3개를 필드 중앙에 띄워 캡처 (0.03/0.09/0.15s → f0↔f1 · f1↔f2 · f2↔f3)
    pg.evaluate("""()=>{ const R=PinballApp.renderer, r=PinballApp.getRun();
      R.vfx.push({type:'dotburst', x:150, y:330, count:86, age:0, life:0.24, layerBoss:false, frame:0, acc:0, seed:0.4});
      R.vfx.push({type:'dotburst', x:235, y:330, count:86, age:0, life:0.24, layerBoss:false, frame:0, acc:0, seed:1.7});
      R.vfx.push({type:'dotburst', x:320, y:330, count:86, age:0, life:0.24, layerBoss:false, frame:0, acc:0, seed:3.1});
      R.vfxDrawStats={calls:0,blended:0,kinds:{}}; }""")
    pg.wait_for_timeout(10)
    pg.evaluate("""()=>{ const R=PinballApp.renderer, v=R.vfx; if(v.length>=3){ v[v.length-3].age=0.02; v[v.length-2].age=0.08; v[v.length-1].age=0.145; } R.draw(PinballApp.getRun(), {plungerCharge:0}); }""")
    shot(pg, '07-vfx-crossfade-650.png')
    pg.evaluate("()=>{ PinballApp.renderer.vfx.length=0; }")
    # ── 칩 탭 → 상세 팝업(스트립 바로 아래·플리퍼 비겹침) ──
    seqBefore = pg.evaluate('PinballApp.getRun().world.flipperSeq')
    pg.click('#chipsRow .chip')
    pg.wait_for_timeout(220)
    pop = pg.evaluate("""()=>{ const p=document.getElementById('chipPop'), pr=p.getBoundingClientRect(), sr=document.getElementById('effectChips').getBoundingClientRect(), hud=document.getElementById('hud').getBoundingClientRect();
      const R=PinballApp.renderer, r=PinballApp.getRun(), v=R.view, st=document.getElementById('stage').getBoundingClientRect();
      const flipTop = Math.min(...r.world.flippers.map(f=> st.top + v.oy + (f.py + Math.sin(f.rest)*f.len)*v.scale));
      return {hidden:p.classList.contains('hidden'), top:pr.top, bottom:pr.bottom, left:pr.left, right:pr.right, stripBottom:sr.bottom, hudBottom:hud.bottom, flipTop:flipTop, txt:p.innerText, flipSeq:r.world.flipperSeq}; }""")
    chk('P3-1 칩 탭 → 상세 팝업 열림(조건/효과/범위 포함)', (not pop['hidden']) and all(k in pop['txt'] for k in ['조건', '효과', '범위', '현재']), pop['txt'][:120])
    chk('P3-2 팝업이 스트립 바로 아래(top≈hud하단+5)', abs(pop['top'] - (pop['hudBottom'] + 5)) <= 2 and pop['top'] >= pop['stripBottom'], {'popTop': pop['top'], 'hudB': pop['hudBottom'], 'stripB': pop['stripBottom']})
    chk('P3-3 팝업이 플리퍼를 침범하지 않음', pop['bottom'] < pop['flipTop'] - 20 and pop['bottom'] - pop['top'] < 200, {'popB': pop['bottom'], 'flipTop': pop['flipTop']})
    chk('P3-4 칩 탭이 플리퍼를 발동시키지 않음', pop['flipSeq'] == seqBefore, {'before': seqBefore, 'after': pop['flipSeq']})
    shot(pg, '06-chip-detail-650.png')
    pg.click('#chipPopClose'); pg.wait_for_timeout(150)
    chk('P3-5 ✕ 닫기', pg.evaluate("document.getElementById('chipPop').classList.contains('hidden')"))
    # ── urgent(달성 직전) 상태: S13 2/3 에서 시간 소진 임박 ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(); const list=PinballEffects.getChallengeHudList(r); const items=(list&&list.items)||[]; const it=items.find(x=>x.id==='S13');
      const tl = (it && it.timeLeft != null) ? it.timeLeft : 4; r.time += Math.max(0, tl - 1.2); }""")
    pg.wait_for_timeout(250)
    urg = pg.evaluate("""()=>{ const c=document.querySelector('#chipsRow .chip[data-id="S13"]'); if(!c) return null; const cs=getComputedStyle(c,'::before');
      return {state:c.dataset.state, prog:c.querySelector('.cprog').textContent, pipContent:cs.content, pipAnim:cs.animationName, pipW:cs.width, hasAfter:getComputedStyle(c,'::after').content}; }""")
    chk('P4-1 달성 직전(urgent): 코너 핍 5×5 점멸 CSS', urg and urg['state'] == 'urgent' and urg['pipContent'] not in ('none', '') and 'chPip' in urg['pipAnim'] and urg['pipW'] == '5px', urg)
    # ── CLEAR: S13 3번째 다른 범퍼 → 발동 → clear 상태 + 골드 펄스 ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), E=PinballEffects; E.onRealHit(r,{type:'bumper', idx:2, id:r.world.table.bumpers[2].id}); }""")
    pg.wait_for_timeout(120)
    clr = pg.evaluate("""()=>{ const c=document.querySelector('#chipsRow .chip[data-id="S13"]'); const log=PinballUI.getChPulseLog();
      return {state:c?c.dataset.state:null, prog:c?c.querySelector('.cprog').textContent:null, lastClear:log.filter(x=>x.kind==='clear').length, lastMint:log.filter(x=>x.kind==='mint').length }; }""")
    chk('P4-2 CLEAR: 골드 플래시(chPulseClear 로그·data-state=clear)', clr['state'] == 'clear' and clr['prog'] == 'CLEAR' and clr['lastClear'] >= 1, clr)
    # ── 도감: 스크롤 끝 [table] 잘림 0 ──
    pg.click('#btnCodex'); pg.wait_for_timeout(450)
    cd = pg.evaluate("""()=>{ const b=document.getElementById('codexBody'); b.scrollTop=b.scrollHeight; const items=[...b.querySelectorAll('.cxItem')]; const last=items[items.length-1];
      const lr=last.getBoundingClientRect(), br=b.getBoundingClientRect(); const rows=[...last.querySelectorAll('.cxRow')].map(x=>({t:x.innerText, b:Math.round(x.getBoundingClientRect().bottom)}));
      return {n:items.length, scrollTop:b.scrollTop, scrollH:b.scrollHeight, clientH:b.clientHeight, padB:getComputedStyle(b).paddingBottom, lastBottom:lr.bottom, bodyBottom:br.bottom, lastId:last.dataset.id, lastRow:rows[rows.length-1], atBottom:b.scrollTop+b.clientHeight>=b.scrollHeight-2, paused:PinballApp.isPaused(), miniActive:document.querySelectorAll('#codexBody canvas.miniCv').length}; }""")
    chk('P5-1 도감 17종 + 하단까지 스크롤', cd['n'] == 17 and cd['atBottom'] and cd['scrollTop'] > 0, cd)
    chk('P5-2 마지막 카드 범위([table]/[ball/table]) 행이 스크롤 컨테이너 안에 온전히 보임', ('[table]' in cd['lastRow']['t'] or '[ball/table]' in cd['lastRow']['t']) and cd['lastRow']['b'] <= cd['bodyBottom'] - 10, {'lastId': cd['lastId'], 'rowB': cd['lastRow']['b'], 'bodyB': cd['bodyBottom'], 'row': cd['lastRow']['t']})
    chk('P5-3 스크롤 padding-bottom ≥ 36px+safe', cd['padB'] in ('44px', 'calc(44px + env(safe-area-inset-bottom))') or int(cd['padB'].replace('px', '')) >= 36, cd['padB'])
    chk('P5-4 도감 열림 동안 일시정지', cd['paused'])
    shot(pg, '05-codex-bottom-650.png')
    pg.click('#btnCodexClose'); pg.wait_for_timeout(220)
    chk('P5-5 도감 닫으면 재개', not pg.evaluate('PinballApp.isPaused()'))
    # ── 엘리트: 우측 아웃레인 열림(차단 없음) ──
    pg.evaluate("()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); PinballEffects.resetForGame(r); }")
    start_node(pg, 1, 'elite')
    pg.wait_for_timeout(4600)
    ge = geom_all(pg)
    chk('P6-1 정예전: 차단 게이트 없음(gap 22.0)', ge['gate'] is None and ge['gap'] == 22.0, {'gate': ge['gate'], 'gap': ge['gap']})
    px_elite = pg.evaluate("""()=>{ const R=PinballApp.renderer, r=PinballApp.getRun(), t=r.world.table, v=R.view, dpr=v.dpr, c=R.bgCanvas, ctx=c.getContext('2d');
      let post=null; for (const p of t.posts) if (p.x>t.worldW/2) post=p;
      const wx = post.x + post.r + t.rightOutlaneGap/2, wy = post.y; const px=Math.round((wx*v.scale+v.ox)*dpr), py=Math.round((wy*v.scale+v.oy)*dpr);
      const d=ctx.getImageData(px-2, py-2, 5, 5).data; let rr=0,gg=0,b=0; for(let i=0;i<d.length;i+=4){ rr+=d[i]; gg+=d[i+1]; b+=d[i+2]; } const n=25; return {r:Math.round(rr/n), g:Math.round(gg/n), b:Math.round(b/n), lum:Math.round(0.3*rr/n+0.59*gg/n+0.11*b/n)}; }""")
    vp['gatePxElite'] = px_elite
    chk('P6-2 픽셀: 일반전 게이트 황동 밝음 vs 정예전 어두움', px_norm['lum'] >= px_elite['lum'] + 35, {'normal': px_norm, 'elite': px_elite})
    check_hint(ge, 'E1')
    check_lv_spacing(ge, 'E1')
    shot(pg, '03-stage1-elite-650.png')
    # ── 정예 → 일반 복귀 시 bgCanvas 즉시 재구축(차단 다시 생김) ──
    reb0 = pg.evaluate('PinballApp.renderer.bgRebuilds')
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    gback = geom_all(pg)
    chk('P6-3 elite→normal 전환 시 차단 게이트 즉시 복원(bgLayoutSig kind)', gback['gate'] is not None and pg.evaluate('PinballApp.renderer.bgRebuilds') > reb0, {'gate': gback['gate'], 'reb0': reb0, 'reb1': pg.evaluate('PinballApp.renderer.bgRebuilds')})
    # ── 스테이지 2·3 일반/정예: 힌트·배지 간격 ──
    for ph in (2, 3):
        start_node(pg, ph, 'normal'); pg.wait_for_timeout(300)
        gp = geom_all(pg)
        check_hint(gp, 'S%d' % ph); check_lv_spacing(gp, 'S%d' % ph)
        chk('P7-%d S%d 일반전 차단 게이트 있음' % (ph, ph), gp['gate'] is not None)
    # ── 보스전: 타이틀↔-10 HP 분리·WEAKPOINT↔COMBO 비중첩·중복 0 ──
    pg.evaluate("()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); PinballEffects.resetForGame(r); }")
    start_node(pg, 1, 'boss')
    pg.wait_for_timeout(500)
    gb = geom_all(pg)
    chk('P8-1 보스전 차단 게이트 없음', gb['gate'] is None, gb['gate'])
    check_hint(gb, 'B1')
    check_lv_spacing(gb, 'B1')
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), C=PinballCollision; const ts=r.world.table.targets; let bi=ts.length-1;
      C.damageBoss(r,10,false); C.damageBoss(r,10,false); C.damageBoss(r,10,false); C.damageBoss(r,10,false);
      for (let i=0;i<5;i++){ C.hitTarget(r, bi, {x:ts[bi].x, y:ts[bi].y, power:1, ballId: r.world.balls[0] && r.world.balls[0].id}); }
      PinballApp.renderer.sync(r, 0.016);
      // VFX 크로스페이드 프레임도 함께 확인용으로 하나 띄운다 (age 0.085 = 0.24*0.354 → f=1.06, f0=1↔f1=2 블렌드)
      const R=PinballApp.renderer; R.vfxDrawStats={calls:0,blended:0,kinds:{}};
      R.spawnDotBurst(ts[bi].x, ts[bi].y, 86, true); R.vfx[R.vfx.length-1].age = 0.115;
    }""")
    pg.wait_for_timeout(40)
    boss = pg.evaluate("""()=>{ const R=PinballApp.renderer; const bd=R.popups.filter(p=>p.kind==='bossDamage'); const hits=R.popups.filter(p=>p.kind==='hit'&&p.bossTarget);
      const alive = R.popups.filter(p=>p.age < p.life);
      return { bd: bd.map(p=>({x:+p.x.toFixed(1), y:+p.y.toFixed(1), age:+p.age.toFixed(2), life:+p.life.toFixed(2)})), hits: hits.map(p=>({x:+p.x.toFixed(1), y:+p.y.toFixed(1), side:p.bossSide, combo:p.combo, total:p.total, age:+p.age.toFixed(2), life:+p.life.toFixed(2)})),
        aliveHitsPerSide: alive.filter(p=>p.kind==='hit'&&p.bossTarget).reduce((a,p)=>{ const k=p.bossSide>0?'R':'L'; a[k]=(a[k]||0)+1; return a; },{}),
        vfxStats: R.vfxDrawStats, vfxLife: (R.vfx[0]||{}).life }; }""")
    rep['boss'] = boss
    # 타이틀 명판 world rect: 별빛 정원 심장 / STARFALL HEART = y 162..190, x 168..282
    okTitle = all((p['y'] - 10 - 8) > 190 for p in boss['bd'])
    chk('P8-2 -10 HP 팝업(최대 3개)이 타이틀 명판(y 162~190)과 절대 겹치지 않음', len(boss['bd']) == 3 and okTitle and min(p['y'] for p in boss['bd']) >= 214, boss['bd'])
    ys = sorted(p['y'] for p in boss['bd'])
    chk('P8-3 HP 팝업 22px 간격·최상단/최하단 y 216.3/238.3/260.3', len(ys) == 3 and abs(ys[0]-216.3) < 0.2 and abs(ys[1]-238.3) < 0.2 and abs(ys[2]-260.3) < 0.2, ys)
    # WEAKPOINT world rect: x 186..264, y 322..350
    okWeak = all(not (p['y'] + 40 > 322 and p['x'] + 40 > 186 and p['x'] - 40 < 264) for p in boss['hits'] + boss['bd'])
    chk('P8-4 COMBO/×N/+300·HP 팝업이 WEAKPOINT(약점) 라벨 영역(y≥322)을 침범하지 않음', okWeak and max(p['y'] for p in boss['hits']) <= 262, {'hits': boss['hits'], 'bd': boss['bd']})
    chk('P8-5 좌/우 COMBO 팝업 한 쪽에 1개만(동시 표시 중복·겹침 0)', all(v <= 1 for v in boss['aliveHitsPerSide'].values()) and ('R' in boss['aliveHitsPerSide']) and ('L' in boss['aliveHitsPerSide']), boss['aliveHitsPerSide'])
    chk('P8-6 점수 팝업 x = 보스 ± (r+66) 좌/우 분리', all(abs(abs(p['x'] - 224.7) - 86) < 3 for p in boss['hits']), [p['x'] for p in boss['hits']])
    shot(pg, '04-boss-battle-popups.png')
    # ── VFX 크로스페이드: explosion·chaos 공용 헬퍼 ──
    vfx = pg.evaluate("""()=>{ const R=PinballApp.renderer, r=PinballApp.getRun(); R.vfx.length=0; R.vfxDrawStats={calls:0,blended:0,kinds:{}};
      const ts=r.world.table.targets; R.vfx.push({type:'dotburst', x:ts[0].x, y:ts[0].y, count:86, age:0, life:0.24, layerBoss:true, frame:0, acc:0, seed:1.0});
      R.vfx.push({type:'chaos', x:224, y:200, count:0, age:0, life:0.5, layerBoss:true});
      const snaps=[];
      for (const a of [0.01,0.055,0.10,0.155,0.21,0.235]) { R.vfx[0].age=a; R.vfx[1].age=a/0.24*0.5; R.draw(r,{plungerCharge:0}); snaps.push({a:a, calls:R.vfxDrawStats.calls, blended:R.vfxDrawStats.blended, kinds:Object.assign({},R.vfxDrawStats.kinds)}); }
      R.vfx.length=0; return snaps; }""")
    rep['vfx'] = vfx
    lastv = vfx[-1]
    chk('P9-1 explosion·chaos 둘 다 공용 크로스페이드 헬퍼로 그려짐', lastv['kinds'].get('explosion', 0) >= 6 and lastv['kinds'].get('chaos', 0) >= 6, lastv)
    chk('P9-2 연속 보간 블렌드(중간 프레임마다 두 장 겹침) 발생', lastv['blended'] >= 8, lastv)
    chk('P9-3 DOTBURST_LIFE 0.24s', boss['vfxLife'] == 0.24 or pg.evaluate("PinballApp.renderer.spawnDotBurst && (()=>{const R=PinballApp.renderer; R.spawnDotBurst(200,200,80,false); const l=R.vfx[R.vfx.length-1].life; R.vfx.pop(); return l;})()") == 0.24, boss['vfxLife'])
    # ── 정리: 콘솔 에러 0 ──
    chk('P10-1 390×650 콘솔/페이지 에러 0', len(errs) == 0, errs[:5])
    pg.close(); ctx.close()

    # ═══════════════ 390×712 · 390×844 (fit·스트립·회귀) ═══════════════
    for VH in (712, 844):
        tag = str(VH)
        ctx = browser.new_context(viewport={'width': 390, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); errs2 = []
        pg.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
        pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1300)
        pg.click('#btnPlay'); pg.wait_for_timeout(350)
        start_node(pg, 1, 'normal'); pg.wait_for_timeout(350)
        d2 = pg.evaluate("""()=>{ const hud=document.getElementById('hud').getBoundingClientRect(), st=document.getElementById('stage').getBoundingClientRect();
          const strip=document.getElementById('effectChips').getBoundingClientRect(), R=PinballApp.renderer, r=PinballApp.getRun(), v=R.view;
          const fl=r.world.flippers.map(f=> st.top + v.oy + (f.py + Math.sin(f.rest)*f.len + f.r)*v.scale);
          const archTop = st.top + v.oy + (40-0)*v.scale;
          return { bim: !!document.getElementById('bottomHud'), hudB:hud.bottom, stageT:st.top, stageB:st.bottom, stripH:strip.height, stageH:st.height,
            flipMaxY:Math.max(...fl), archTop:archTop, innerH:innerHeight, overflowX: document.documentElement.scrollWidth>innerWidth+1 }; }""")
        g2 = geom_all(pg)
        rep['viewports'][tag] = {'dom': d2, 'hint': g2['hint'], 'gate': g2['gate']}
        chk('V%s-1 하단 바 제거·HUD 아래 스테이지·아치/플리퍼 안전' % tag, (not d2['bim']) and d2['stageT'] >= d2['hudB'] - 0.5 and d2['flipMaxY'] <= d2['innerH'] - 2 and d2['archTop'] > d2['stageT'] + 4, d2)
        chk('V%s-2 가로 넘침 0·스트립 28px' % tag, not d2['overflowX'] and 26 <= d2['stripH'] <= 30, d2)
        chk('V%s-3 힌트/게이트/롤오버' % tag, g2['hint'] is not None and g2['gate'] is not None and len(g2['rollovers']) == 2, {'gate': g2['gate']})
        check_hint(g2, 'V' + tag)
        # 도감 하단 스크롤
        pg.click('#btnCodex'); pg.wait_for_timeout(450)
        cd2 = pg.evaluate("""()=>{ const b=document.getElementById('codexBody'); b.scrollTop=b.scrollHeight; const items=[...b.querySelectorAll('.cxItem')]; const last=items[items.length-1];
          const lr=last.getBoundingClientRect(), br=b.getBoundingClientRect(); const row=last.querySelectorAll('.cxRow'); const rr=row[row.length-1].getBoundingClientRect();
          return {lastId:last.dataset.id, rowTxt:row[row.length-1].innerText, rowB:rr.bottom, bodyB:br.bottom, ok: rr.bottom <= br.bottom - 8 && b.scrollTop+b.clientHeight>=b.scrollHeight-2}; }""")
        chk('V%s-4 도감 하단 [table] 잘림 0' % tag, cd2['ok'] and ('table' in cd2['rowTxt']), cd2)
        pg.click('#btnCodexClose'); pg.wait_for_timeout(150)
        # 보스 힌트·팝업 분리 간단 확인
        start_node(pg, 1, 'boss'); pg.wait_for_timeout(300)
        gb2 = geom_all(pg)
        check_hint(gb2, 'VB' + tag)
        chk('V%s-5 콘솔/페이지 에러 0' % tag, len(errs2) == 0, errs2[:5])
        pg.close(); ctx.close()

    # ═══════════════ bench D 30초 (390×844@2x) ═══════════════
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs3 = []
    pg.on('console', lambda m: errs3.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs3.append('pageerror: ' + str(e)))
    pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1200)
    pg.click('#btnPlay'); pg.wait_for_timeout(250)
    pg.evaluate("()=>{ PinballBench.run({cond:'D', durationSec:30, warmupMs:3000, dom250:false, sound:false}).then(()=>{},()=>{}); }")
    t0 = time.time()
    pg.wait_for_function("()=>{ const s=PinballBench.getState(); const r=PinballBench.getLastResult(); return s.phase!=='running' && r && r.cond==='D' && r.durationSec===30; }", timeout=70000)
    bench = pg.evaluate("()=>PinballBench.getLastResult()")
    rep['bench'] = {k: bench.get(k) for k in ['cond', 'condName', 'samples', 'avgRafHz', 'durationSec', 'warmupSec', 'intervalMs', 'over', 'pruMs', 'sim']}
    print('bench', json.dumps(rep['bench'], ensure_ascii=False)[:500])
    chk('B1-1 bench D 30초 완료·샘플>0', bench and bench['samples'] > 100 and bench['durationSec'] == 30, bench.get('samples'))
    chk('B1-2 over20ms 0건', bench['over']['gt20']['n'] == 0, bench['over'])
    chk('B1-3 렌더 R p95/max 기록', bench['pruMs']['R'] is not None and bench['pruMs']['R']['p95'] is not None, bench['pruMs'])
    chk('B1-4 bench 중 에러 0', len(errs3) == 0, errs3[:5])
    pg.close(); ctx.close()
    browser.close()

srv.shutdown()
nfail = len(fails)
res = {'summary': '%d/%d PASS' % (len(rep['checks']) - nfail, len(rep['checks'])), 'fails': fails, 'checks': rep['checks'], 'viewports': rep['viewports'], 'bench': rep['bench'], 'boss': rep.get('boss'), 'vfx': rep.get('vfx'), 'shots': rep['shots']}
json.dump(res, open(OUT + 'results_pw_v216.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('PW', res['summary'])
print('FAILS', fails)
