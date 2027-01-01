# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.7 — Playwright 검증
   390×650 / 390×712 / 390×844@2x · 콘솔/페이지 에러 0 · 에셋 200 OK
   · 신규 VFX 6종×5프레임 로드(41/41)·트리거·크로스페이드·trail 게이트
   · 칩 팝업 자동 일시정지(닫으면 재개·수동 일시정지 보존·도감 전환)
   · 보스 HUD HP+점수 1줄 압축(일반전과 같은 70px·3줄) + 하단 경계 페이드 픽셀
   · 보스전 왼쪽 아웃레인 SAVE! 실발동 + 레일 물리 세그먼트
   · 발사 가로 충전 바 제거(차징 중 픽셀 diff 0) · 세로 게이지 유지(diff > 0)
   · 플리퍼 저속/비활성 접촉 잔상 0 (flipperFlash·trail·vfx) · 실제 스윙 유지
   · bench D 30초
"""
import json, os, threading, http.server, functools, time
from playwright.sync_api import sync_playwright

_ROOT = '/workspace/mini-apps/pinball-roguelike'
OUT = '/workspace/tmp/starfall-v217/'
os.makedirs(OUT, exist_ok=True)
PORT = 8845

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
        print('  ✗ FAIL', name, json.dumps(detail, ensure_ascii=False)[:500] if detail is not None else '')

def shot(pg, name):
    path = OUT + name
    pg.screenshot(path=path)
    rep['shots'].append(path)
    print('  shot', name)

def start_node(pg, phaseNo, kind):
    pg.evaluate("""(a)=>{ const r=PinballApp.getRun(); r.phaseNo=a.phaseNo; PinballApp.dev.startNode(a.kind); }""", {'phaseNo': phaseNo, 'kind': kind})
    pg.wait_for_timeout(420)

def hud_info(pg):
    return pg.evaluate("""()=>{ const hud=document.getElementById('hud'), hr=hud.getBoundingClientRect();
      const st=document.getElementById('stage').getBoundingClientRect();
      const rows=[...hud.children].map(c=>({id:c.id||c.className, t:+c.getBoundingClientRect().top.toFixed(1), b:+c.getBoundingClientRect().bottom.toFixed(1), h:+c.getBoundingClientRect().height.toFixed(1)}));
      const sr=document.getElementById('scoreRow'), or_=document.getElementById('objRow'), sv=document.getElementById('scoreVal').getBoundingClientRect(), ot=document.getElementById('objText').getBoundingClientRect();
      const strip=document.getElementById('effectChips').getBoundingClientRect();
      return { hud:{t:+hr.top.toFixed(1),b:+hr.bottom.toFixed(1),h:+hr.height.toFixed(1)}, stage:{t:+st.top.toFixed(1),b:+st.bottom.toFixed(1),h:+st.height.toFixed(1)},
        rows, bossAttr: hud.getAttribute('data-boss'), srParent: sr.parentElement.id, srInObjRow: or_.contains(sr),
        objRow:{t:+or_.getBoundingClientRect().top.toFixed(1), b:+or_.getBoundingClientRect().bottom.toFixed(1), h:+or_.getBoundingClientRect().height.toFixed(1)},
        sr:{t:+sr.getBoundingClientRect().top.toFixed(1), b:+sr.getBoundingClientRect().bottom.toFixed(1)},
        scoreTxt: document.getElementById('scoreVal').textContent, objTxt: document.getElementById('objText').textContent,
        scoreValC: +sv.top.toFixed(1)+(sv.height/2), objTextC: +ot.top.toFixed(1)+(ot.height/2),
        stripH:+strip.height.toFixed(1), overflowX: document.documentElement.scrollWidth>innerWidth+1 }; }""")

def canvas_px(pg, x0, y0, x1, y1):
    """월드 좌표 사각형의 캔버스 픽셀을 device 픽셀 배열로 반환"""
    return pg.evaluate("""(a)=>{ const R=PinballApp.renderer, v=R.view, c=document.getElementById('cv'), g=c.getContext('2d');
      const d=v.dpr||1;
      const dx0=Math.max(0,Math.floor((v.ox + a.x0*v.scale)*d)), dx1=Math.min(c.width, Math.ceil((v.ox + a.x1*v.scale)*d));
      const dy0=Math.max(0,Math.floor((v.oy + a.y0*v.scale)*d)), dy1=Math.min(c.height, Math.ceil((v.oy + a.y1*v.scale)*d));
      const w=Math.max(1,dx1-dx0), h=Math.max(1,dy1-dy0);
      const img=g.getImageData(dx0,dy0,w,h).data; return {w:w,h:h,dpr:d,data:Array.from(img)}; }""", {'x0': x0, 'y0': y0, 'x1': x1, 'y1': y1})

def diff_px(a, b):
    n = 0
    for i in range(0, min(len(a['data']), len(b['data'])), 4):
        if abs(a['data'][i]-b['data'][i]) + abs(a['data'][i+1]-b['data'][i+1]) + abs(a['data'][i+2]-b['data'][i+2]) > 24:
            n += 1
    return n

def bottom_fade(pg):
    """캔버스 최하단 행 색이 #05080F(5,8,15)에 근접하는지 + 그보다 위 행은 더 밝은지"""
    return pg.evaluate("""()=>{ const R=PinballApp.renderer, v=R.view, c=document.getElementById('cv'), g=c.getContext('2d');
      const cx=Math.floor(c.width/2);
      function rowAvg(y){ const d=g.getImageData(cx-30, Math.max(0,Math.min(c.height-1,y)), 60, 1).data; let r=0,gg=0,b=0; for(let i=0;i<d.length;i+=4){ r+=d[i]; gg+=d[i+1]; b+=d[i+2]; } const n=d.length/4; return [Math.round(r/n), Math.round(gg/n), Math.round(b/n)]; }
      const h=c.height;
      const vb=(v.crop && v.crop.y1) ? v.crop.y1 : 800; const d=v.dpr||1;
      const yBoard=Math.round((v.oy + (vb-60)*v.scale)*d);
      return { bottom: rowAvg(h-2), up6: rowAvg(h-8), up18: rowAvg(h-22), up40: rowAvg(h-48), up80: rowAvg(h-90), board: rowAvg(yBoard), h:h, crop:v.crop ? [v.crop.y0, v.crop.y1] : null }; }""")

def install_sampler(pg):
    pg.evaluate("""()=>{ window.__samp={flMax:0, trailMax:0, trailKeysMax:0, vfx:{}, flashFx:0, flashAll:0, running:false, frames:0};
      window.__startSamp=()=>{ const S=window.__samp; S.flMax=0; S.trailMax=0; S.trailKeysMax=0; S.vfx={}; S.flashFx=0; S.flashAll=0; S.frames=0; S.running=true;
        const step=()=>{ if(!S.running) return; const R=PinballApp.renderer, r=PinballApp.getRun();
          const fl=Math.max(R.flipperFlash.L, R.flipperFlash.R); if (fl>S.flMax) S.flMax=fl;
          let tn=0, tk=0; for (const k in R.trails){ tk++; tn+=R.trails[k].length; } if(tn>S.trailMax) S.trailMax=tn; if(tk>S.trailKeysMax) S.trailKeysMax=tk;
          R.vfx.forEach(v=>S.vfx[v.type]=(S.vfx[v.type]||0)+1);
          r.flashes.forEach(f=>{ if(f.kind==='flipper'){ S.flashAll++; if(f.fxHit) S.flashFx++; } });
          S.frames++; requestAnimationFrame(step); };
        requestAnimationFrame(step); };
      window.__stopSamp=()=>{ window.__samp.running=false; return JSON.parse(JSON.stringify(window.__samp)); };
    }""")

with sync_playwright() as p:
    browser = p.chromium.launch()

    # ═══════════════════════════ 390×650 ═══════════════════════════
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
            if resp.status != 200: resbad.append([name, resp.status])
    pg.on('response', on_resp)
    pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1700)
    vfx_req = [n for n in res200 if n.startswith('art_vfx_')]
    chk('P0-1 에셋 전부 200 OK · 신규 VFX 30장 모두 요청/200 · 구 explosion/chaos 요청 0',
        len(res200) >= 60 and len(resbad) == 0 and len(vfx_req) == 30 and not any(('explosion' in n or 'chaos' in n) for n in res200),
        {'n': len(res200), 'vfx': len(vfx_req), 'bad': resbad[:4]})
    art0 = pg.evaluate("()=>PinballArt.state()")
    chk('P0-2 아트 41/41 로드(공·플리퍼·시설 9 + VFX 30)', art0['total'] == 41 and art0['loaded'] == 41 and art0['failed'] == 0, art0)
    pg.click('#btnPlay'); pg.wait_for_timeout(400)
    install_sampler(pg)
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(350)

    # ── 기본 HUD·기하 ──
    hN = hud_info(pg)
    chk('P1-1 일반전 HUD 3줄 · 70px · scoreRow 는 objRow 안', len(hN['rows']) == 3 and 68 <= hN['hud']['h'] <= 72 and hN['srParent'] == 'objRow' and hN['srInObjRow'] and abs(hN['stripH'] - 28) < 0.6 and not hN['overflowX'], hN)
    bfN = bottom_fade(pg)
    chk('P1-2 일반전 하단 캔버스 경계가 #05080F 페이드로 마감(최하단 행 ≈ 5,8,15)', all(abs(v - e) <= 10 for v, e in zip(bfN['bottom'], (5, 8, 15))) and sum(bfN['board']) > sum(bfN['bottom']) + 20, bfN)

    # ── ⑤ 발사 게이지 단일화(차징 픽셀) ──
    lane = pg.evaluate("()=>{ const t=PinballApp.getRun().world.table; return {dx:t.lane.dividerX, wx:t.lane.wallX, floorY:t.lane.floorY, restY:t.lane.restY, laneX:t.lane.x}; }")
    # 가로 충전 바가 있던 띠 — 세로 게이지(x dx+3.2~8.2)와 공(레인 중앙·r10)을 피한 오른쪽 구간만 비교
    band = {'x0': lane['laneX']+12.5, 'x1': lane['wx']-2, 'y0': lane['floorY']-8.6, 'y1': lane['floorY']-3.2}
    gauge = {'x0': lane['dx']+3.2, 'x1': lane['dx']+8.4, 'y0': lane['floorY']-84, 'y1': lane['floorY']-34}
    # draw 호출 계측: 차징 중 fillRect 호출을 기록해 가로 충전 바 0 · 세로 게이지 1개 확인
    pg.evaluate("""()=>{ const c=document.getElementById('cv'), g=c.getContext('2d'); if (!g.__origFill) { g.__origFill=g.fillRect; g.fillRect=function(x,y,w,h){ if (window.__frOn) window.__fr.push({x:x,y:y,w:w,h:h,fill:String(this.fillStyle)}); return g.__origFill.call(this,x,y,w,h); }; }
      window.__fr=[]; window.__frOn=false; }""")
    pg.keyboard.down('Space'); pg.wait_for_timeout(250)
    pg.evaluate("()=>{ window.__fr=[]; window.__frOn=true; }")
    pg.wait_for_timeout(160)
    pl = pg.evaluate("()=>PinballApp.getPlunger()")
    shot(pg, '01-stage1-normal-650.png')
    fr = pg.evaluate("()=>{ window.__frOn=false; return window.__fr.slice(); }")
    laneW = lane['wx'] - lane['dx'] - 6
    h_track = [f for f in fr if abs(f['x'] - (lane['dx']+4)) < 0.6 and abs(f['y'] - (lane['floorY']-8)) < 0.6 and abs(f['w'] - laneW) < 0.8 and abs(f['h'] - 4.5) < 0.3]
    h_fill = [f for f in fr if abs(f['x'] - (lane['dx']+4)) < 0.6 and abs(f['y'] - (lane['floorY']-8)) < 0.6 and abs(f['h'] - 4.5) < 0.3 and f['w'] < laneW - 1]
    v_fill = [f for f in fr if abs(f['x'] - (lane['dx']+3.2)) < 0.6 and abs(f['w'] - 5.0) < 0.4 and f['y'] > lane['floorY']-86 and f['y'] + f['h'] <= lane['floorY']-33 and f['h'] > 1]
    chk('P5-1 차징 중(charge>=0.2) 가로 충전 바(v1.9.0 잔재) fillRect 호출 0 — 트랙/충전 채움 모두',
        pl['down'] and pl['charge'] >= 0.2 and len(h_track) == 0 and len(h_fill) == 0, {'charge': round(pl['charge'], 2), 'track': h_track[:2], 'fill': h_fill[:2], 'draws': len(fr)})
    chk('P5-2 세로 충전 게이지(drawLaneLaunch) fillRect 호출 >= 1 — 단일 게이지 유지', len(v_fill) >= 1, {'vGaugeDraws': len(v_fill), 'draws': len(fr)})
    pg.keyboard.up('Space'); pg.wait_for_timeout(250)
    chk('P5-3 Space 떼면 발사(차지샷)', pg.evaluate("()=>{ const w=PinballApp.getRun().world; const b=w.balls[0]; return !b || b.y < w.table.lane.restY-30 || !w.table.gate.open; }"))

    # ── ② 칩 팝업 자동 일시정지 ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); ['N01','S13','N05'].forEach(id=>PinballEffects.addEffect(r.effects,id)); PinballEffects.resetForGame(r); }""")
    pg.wait_for_timeout(500)
    pg.click('#chipsRow .chip'); pg.wait_for_timeout(160)
    s1 = pg.evaluate("""()=>({open:PinballUI.isChipDetailOpen(), paused:PinballApp.isPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip(), manual:PinballApp.isManualPaused(), t:PinballApp.getRun().time, txt:document.getElementById('chipPopNow').innerText, popVisible:!document.getElementById('chipPop').classList.contains('hidden')})""")
    pg.wait_for_timeout(520)
    s2 = pg.evaluate("()=>({t:PinballApp.getRun().time, paused:PinballApp.isPaused()})")
    shot(pg, '02-chip-paused-650.png')
    chk('P2-1 칩 팝업 열면 자동 일시정지(chipPause·pausedByChip·게임 시간 정지)', s1['popVisible'] and s1['paused'] and s1['chip'] and s1['byChip'] and not s1['manual'] and abs(s2['t'] - s1['t']) < 0.001 and '일시정지' in s1['txt'], {'open': s1, 'after500ms': s2})
    pg.click('#chipPopClose'); pg.wait_for_timeout(380)
    s3 = pg.evaluate("()=>({open:PinballUI.isChipDetailOpen(), paused:PinballApp.isPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip(), t:PinballApp.getRun().time})")
    chk('P2-2 칩 팝업 닫으면 재개(시간 진행)', s3['open'] is False and not s3['paused'] and not s3['chip'] and not s3['byChip'] and s3['t'] > s2['t'], s3)
    # 수동 일시정지 상태에서 팝업 열고 닫기 → 강제 재개 금지
    pg.evaluate("()=>PinballApp.pause()"); pg.wait_for_timeout(120)
    pg.evaluate("()=>{ document.querySelector('#chipsRow .chip').click(); }"); pg.wait_for_timeout(140)
    s4 = pg.evaluate("()=>({manual:PinballApp.isManualPaused(), paused:PinballApp.isPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip()})")
    pg.evaluate("()=>PinballUI.hideChipDetail()"); pg.wait_for_timeout(160)
    s5 = pg.evaluate("()=>({manual:PinballApp.isManualPaused(), paused:PinballApp.isPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip()})")
    chk('P2-3 수동 일시정지 중 팝업: byChip=false · 닫아도 수동 일시정지 유지(강제 재개 0)', s4['manual'] and s4['chip'] and not s4['byChip'] and s5['manual'] and s5['paused'] and not s5['chip'] and not s5['byChip'], {'open': s4, 'closed': s5})
    pg.evaluate("()=>PinballApp.resume()"); pg.wait_for_timeout(120)
    # 팝업 → 도감 전환
    pg.click('#chipsRow .chip'); pg.wait_for_timeout(140)
    pg.evaluate("()=>PinballUI.openCodex()"); pg.wait_for_timeout(220)
    s6 = pg.evaluate("()=>({codex:PinballApp.isCodexPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip(), paused:PinballApp.isPaused(), pop:PinballUI.isChipDetailOpen(), t:PinballApp.getRun().time})")
    pg.wait_for_timeout(350)
    s6b = pg.evaluate("()=>PinballApp.getRun().time")
    pg.evaluate("()=>PinballUI.closeCodex()"); pg.wait_for_timeout(380)
    s7 = pg.evaluate("()=>({codex:PinballApp.isCodexPaused(), chip:PinballApp.isChipPaused(), byChip:PinballApp.isPausedByChip(), paused:PinballApp.isPaused(), t:PinballApp.getRun().time})")
    chk('P2-4 팝업→도감 전환: codexPause 만 유지(칩 상태 잔류 0) · 도감 닫으면 재개', s6['codex'] and not s6['chip'] and not s6['byChip'] and not s6['pop'] and abs(s6b - s6['t']) < 0.001 and (not s7['codex']) and (not s7['paused']) and s7['t'] > s6b, {'codexOpen': s6, 'codexClosed': s7})

    # ── ⑦ 플리퍼 잔상 0 (정지·비활성 접촉) + 실제 스윙 유지 ──
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; R.trails={}; R.vfx.length=0;
      window.__startSamp(); window.__hold=setInterval(()=>{ const b=w.balls[0]; if(!b) return;
        const f=w.flippers[0]; const tx=f.px+Math.cos(f.angle)*f.len*0.6, ty=f.py+Math.sin(f.angle)*f.len*0.6;
        b.x=tx+(Math.random()-0.5)*8; b.y=ty-13; b.vx=(Math.random()-0.5)*30; b.vy=20; b.still=0; }, 60); }""")
    pg.wait_for_timeout(1300)
    c1 = pg.evaluate("()=>window.__stopSamp()")
    shot(pg, '06-flipper-contact-no-trail.png')
    pg.evaluate("()=>clearInterval(window.__hold)")
    chk('P7-1 정지 플리퍼 저속/단순 접촉: flipperFlash 0 · trail 점 0 · trail VFX 0 · fxHit 0',
        c1['flMax'] == 0 and c1['trailMax'] == 0 and c1['trailKeysMax'] == 0 and c1['vfx'].get('trail', 0) == 0 and c1['flashFx'] == 0, {k: c1[k] for k in ['flMax', 'trailMax', 'trailKeysMax', 'vfx', 'flashFx']})
    # 비활성(올려 둔, 비상승) 플리퍼 접촉
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    pg.evaluate("()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; R.trails={}; R.vfx.length=0; window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'})); }")
    pg.wait_for_timeout(220)
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; window.__startSamp(); window.__hold=setInterval(()=>{ const b=w.balls[0]; if(!b) return;
        const f=w.flippers[0]; const tx=f.px+Math.cos(f.angle)*f.len*0.6, ty=f.py+Math.sin(f.angle)*f.len*0.6;
        b.x=tx+(Math.random()-0.5)*8; b.y=ty-13; b.vx=(Math.random()-0.5)*30; b.vy=20; b.still=0; }, 60); }""")
    pg.wait_for_timeout(1200)
    c2 = pg.evaluate("()=>{ clearInterval(window.__hold); window.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowLeft'})); return window.__stopSamp(); }")
    chk('P7-2 비활성(올려 둔·비상승) 플리퍼 단순 접촉: 잔상/히트 이펙트 0', c2['flMax'] == 0 and c2['trailMax'] == 0 and c2['flashFx'] == 0, {k: c2[k] for k in ['flMax', 'trailMax', 'vfx', 'flashFx']})
    pg.wait_for_timeout(350)
    # 실제 스윙 상승 강타
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; R.trails={}; R.vfx.length=0; R.flipperFlash.L=0; R.flipperFlash.R=0;
        const f=w.flippers[0]; const tx=f.px+Math.cos(f.rest)*f.len*0.55, ty=f.py+Math.sin(f.rest)*f.len*0.55;
        PinballApp.dev.placeBall(tx, ty-26, 0, 150); window.__startSamp(); }""")
    pg.wait_for_timeout(55)
    pg.keyboard.down('ArrowLeft'); pg.wait_for_timeout(450); pg.keyboard.up('ArrowLeft')
    c3 = pg.evaluate("()=>window.__stopSamp()")
    chk('P7-3 실제 스윙 상승 강타: flipperFlash > 0 + 빠른 공 trail VFX/점 꼬리 유지', c3['flMax'] > 0.01 and (c3['vfx'].get('trail', 0) > 0 or c3['trailMax'] > 0), {k: c3[k] for k in ['flMax', 'trailMax', 'vfx', 'frames']})

    # ── ① VFX 6종 트리거·크로스페이드 ──
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; R.trails={}; R.vfx.length=0; R.vfxDrawStats={calls:0,blended:0,kinds:{},last:null};
        const cx=w.table.worldW/2, b=w.balls[0]; b.x=cx; b.y=430; b.vx=0; b.vy=-900; b.laneArmed=false;
        r.flashes.push({kind:'bumper', idx:1, virtual:false, t:r.time});
        r.flashes.push({kind:'target', idx:1, virtual:false, t:r.time});
        r.flashes.push({kind:'sling', idx:1, t:r.time});
        r.flashes.push({kind:'multiball', target:3, t:r.time});
      }""")
    pg.wait_for_timeout(650)
    v1 = pg.evaluate("()=>({stats:PinballApp.renderer.vfxDrawStats, sheet:Object.keys(PinballApp.renderer.VFX_SHEET||{}), gates:PinballApp.renderer.TRAIL_GATES})")
    ks = v1['stats']['kinds']
    chk('P1-5 인게임 6종 VFX 모두 실제 그려짐(bumper/normal/strong/combo/trail/multiball)', all(ks.get(k, 0) >= 2 for k in ['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball']), ks)
    chk('P1-6 5프레임 smoothstep 크로스페이드: blended > 0 · VFX_SHEET 6종', v1['stats']['blended'] >= 20 and sorted(v1['sheet']) == sorted(['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball']), {'blended': v1['stats']['blended'], 'last': v1['stats'].get('last')})
    # 05 인게임 6종 합성 프레임: 6종을 각각 다른 위치에 중간 프레임으로 고정해 한 화면에 표시
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(320)
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer; const t=w.table, cx=t.worldW/2;
        R.vfx.length=0; R.vfxDrawStats={calls:0,blended:0,kinds:{},last:null}; R.popups.length=0; R.rings.length=0; R.pulses.length=0; R.particles.length=0;
        const sf=t.slings[0];
        const list=[
          ['normal', t.targets[0].x, t.targets[0].y, 72],
          ['strong', (sf.ax+sf.bx)/2, (sf.ay+sf.by)/2, 96],
          ['bumper', t.bumpers[1].x, t.bumpers[1].y, 80],
          ['combo', cx, 210, 88],
          ['trail', t.worldW - 118, 238, 160],
          ['multiball', cx, 630, 120]
        ];
        list.forEach((a,i)=>{ const o={type:a[0], x:a[1], y:a[2], count:a[3], age:1000*0.42, life:1000, layerBoss:false, seed:1.2*i};
          if (a[0]==='trail') o.angle=-0.42; R.vfx.push(o); });
      }""")
    pg.wait_for_timeout(90)
    shot(pg, '05-vfx-6types-sheet.png')
    v2 = pg.evaluate("()=>PinballApp.renderer.vfxDrawStats")
    chk('P1-7 6종 합성 프레임(05) 렌더: drawStats 6종 모두 + blended > 0', all(v2['kinds'].get(k, 0) >= 1 for k in ['normal', 'strong', 'bumper', 'combo', 'trail', 'multiball']) and v2['blended'] > 0, v2['kinds'])

    # ── ③④ 보스전: HUD 1줄 · 하단 페이드 · 레일 · SAVE! ──
    start_node(pg, 1, 'boss'); pg.wait_for_timeout(400)
    pg.evaluate("()=>{ PinballApp.dev.setBossHp(50); const r=PinballApp.getRun(); r.bossMaxHp=60; PinballApp.dev.setScore(615); }")
    pg.wait_for_timeout(380)
    hB = hud_info(pg)
    chk('P4-1 보스전 HUD 도 일반전과 같은 3줄·높이(70px) — HP+점수 1줄 압축(scoreRow 가 objRow 안)',
        len(hB['rows']) == 3 and abs(hB['hud']['h'] - hN['hud']['h']) <= 1.0 and hB['srParent'] == 'objRow' and hB['srInObjRow'] and abs(hB['sr']['t'] - hB['objRow']['t']) <= 2.0 and hB['bossAttr'] == '1', {'normalH': hN['hud'], 'boss': hB})
    chk('P4-2 보스전 HP 수치·점수가 같은 줄(세로 중심 차 <= 3px) · 텍스트 HP 50 / 60 · 615 · 바 83%',
        abs(hB['scoreValC'] - hB['objTextC']) <= 3.0 and hB['objTxt'] == 'HP 50 / 60' and hB['scoreTxt'] == '615' and pg.evaluate("()=>{ const b=document.getElementById('objBar'); const m=getComputedStyle(b).transform; const sx=m.startsWith('matrix')?parseFloat(m.split('(')[1].split(',')[0]):1; return Math.abs(sx-50/60)<0.02; }"),
        {'scoreValC': hB['scoreValC'], 'objTextC': hB['objTextC'], 'objTxt': hB['objTxt'], 'scoreTxt': hB['scoreTxt']})
    bfB = bottom_fade(pg)
    chk('P4-3 보스전 하단 경계 페이드: 캔버스 최하단 ≈ #05080F · 위쪽은 보드 톤으로 밝아짐', all(abs(v - e) <= 10 for v, e in zip(bfB['bottom'], (5, 8, 15))) and sum(bfB['board']) > sum(bfB['bottom']) + 20, bfB)
    shot(pg, '03-boss-battle-650.png')
    rails = pg.evaluate("""()=>{ const t=PinballApp.getRun().world.table; const inl=t.segments.filter(s=>s.kind==='inlane').length;
      const src=PinballPhysics.STAGE_TABLES[4].railPolys; const g=t.gate;
      return {inlaneSegs:inl, railPolys: src?src.length:0, gate:[+g.ax.toFixed(1),+g.ay.toFixed(1),+g.bx.toFixed(1),+g.by.toFixed(1)], slope:g.ay>g.by, kb:t.kickback}; }""")
    chk('P3-1 보스전 railPolys 물리 세그먼트(>=60) · 게이트 좌하 경사 · kickback 스케일 좌표', rails['inlaneSegs'] >= 60 and rails['railPolys'] == 2 and rails['slope'] and abs(rails['kb']['startX'] - 83.25) < 0.01, rails)
    # SAVE! 실발동
    pg.evaluate("()=>{ const r=PinballApp.getRun(); r.kickbackStats={outlaneEntries:0,saves:0,savedBalls:{},redrainAfterSave:0}; PinballApp.dev.placeBall(45, 480, 0, 400); }")
    pg.wait_for_function("()=>{ const r=PinballApp.getRun(); return r.kickbackStats && r.kickbackStats.saves >= 1; }", timeout=4000)
    pg.wait_for_timeout(60)
    kb1 = pg.evaluate("""()=>{ const r=PinballApp.getRun(), w=r.world, R=PinballApp.renderer, b=w.balls[0];
      const pop=(R.popups||[]).map(p=>({kind:p.kind,text:p.text,sub:p.sub}));
      const fl=r.flashes.filter(f=>f.kind==='kickbackSave').length; const bn=r.banners.map(x=>({kind:x.kind,kicker:x.kicker}));
      return {saves:r.kickbackStats.saves, popups:pop, flashes:fl, banners:bn, ball:b?{x:+b.x.toFixed(1),y:+b.y.toFixed(1),vy:+b.vy.toFixed(0)}:null}; }""")
    shot(pg, '04-boss-kickback-save.png')
    pg.wait_for_function("()=>{ const b=PinballApp.getRun().world.balls[0]; return b ? b.y <= 430 : true; }", timeout=2500)
    kb2 = pg.evaluate("()=>{ const b=PinballApp.getRun().world.balls[0]; return b?{x:+b.x.toFixed(1),y:+b.y.toFixed(1)}:null; }")
    chk('P3-2 보스전 왼쪽 아웃레인 투입 → SAVE! 발동(saves=1 · SAVE! 팝업/배너) · 공이 메인 필드(y<=430)로 깨끗하게 상승',
        kb1['saves'] == 1 and any(pp.get('kind') == 'save' and 'SAVE!' in (pp.get('text') or '') for pp in kb1['popups']) and (kb2 is None or kb2['y'] <= 430.5), {'atSave': kb1, 'after': kb2})

    # ── 에러 0 ──
    chk('P10-1 390×650 콘솔/페이지 에러 0', len(errs) == 0, errs[:5])
    pg.close(); ctx.close()

    # ═══════════════ 390×712 · 390×844 (HUD 1줄 · 하단 페이드 · 회귀) ═══════════════
    for VH in (712, 844):
        tag = str(VH)
        ctx = browser.new_context(viewport={'width': 390, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); errs2 = []
        pg.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
        pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1400)
        pg.click('#btnPlay'); pg.wait_for_timeout(320)
        start_node(pg, 1, 'normal'); pg.wait_for_timeout(350)
        hN2 = hud_info(pg); bfN2 = bottom_fade(pg)
        g2 = pg.evaluate("()=>({hint: !!PinballApp.renderer.lastLaneHint, stage:PinballApp.renderer.stage, art:PinballArt.state()})")
        start_node(pg, 1, 'boss'); pg.wait_for_timeout(380)
        hB2 = hud_info(pg); bfB2 = bottom_fade(pg)
        vp = {'normal': hN2, 'boss': hB2, 'fadeN': bfN2, 'fadeB': bfB2}
        rep['viewports'][tag] = vp
        chk('V%s-1 일반/보스 HUD 모두 3줄·동일 높이 · scoreRow objRow 안 · 가로 넘침 0' % tag,
            len(hN2['rows']) == 3 and len(hB2['rows']) == 3 and abs(hN2['hud']['h'] - hB2['hud']['h']) <= 1.0 and hB2['srParent'] == 'objRow' and hB2['srInObjRow'] and not hN2['overflowX'] and not hB2['overflowX'] and hN2['bossAttr'] == '0' and hB2['bossAttr'] == '1', {'normal': hN2['hud'], 'boss': hB2['hud'], 'rowsB': hB2['rows']})
        chk('V%s-2 일반/보스 하단 캔버스 경계 #05080F 페이드' % tag,
            all(abs(v - e) <= 10 for v, e in zip(bfN2['bottom'], (5, 8, 15))) and all(abs(v - e) <= 10 for v, e in zip(bfB2['bottom'], (5, 8, 15))) and sum(bfB2['board']) > sum(bfB2['bottom']) + 20, {'N': bfN2['bottom'], 'B': bfB2['bottom']})
        chk('V%s-3 아트 41/41 · 레인 힌트 · 콘솔 에러 0' % tag, g2['art']['loaded'] == 41 and g2['hint'] and len(errs2) == 0, {'art': g2['art'], 'hint': g2['hint'], 'errs': errs2[:3]})
        pg.close(); ctx.close()

    # ═══════════════ bench D 30초 (390×844@2x) ═══════════════
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs3 = []
    pg.on('console', lambda m: errs3.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs3.append('pageerror: ' + str(e)))
    pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1200)
    pg.click('#btnPlay'); pg.wait_for_timeout(250)
    pg.evaluate("()=>{ PinballBench.run({cond:'D', durationSec:30, warmupMs:3000, dom250:false, sound:false}).then(()=>{},()=>{}); }")
    pg.wait_for_function("()=>{ const s=PinballBench.getState(); const r=PinballBench.getLastResult(); return s.phase!=='running' && r && r.cond==='D' && r.durationSec===30; }", timeout=70000)
    bench = pg.evaluate("()=>PinballBench.getLastResult()")
    rep['bench'] = {k: bench.get(k) for k in ['cond', 'condName', 'samples', 'avgRafHz', 'durationSec', 'warmupSec', 'intervalMs', 'over', 'pruMs', 'sim']}
    print('bench', json.dumps(rep['bench'], ensure_ascii=False)[:520])
    chk('B1-1 bench D 30초 완료·샘플>0', bench and bench['samples'] > 100 and bench['durationSec'] == 30, bench.get('samples'))
    chk('B1-2 over20ms 0건', bench['over']['gt20']['n'] == 0, bench['over'])
    chk('B1-3 렌더 R p95/max 기록', bench['pruMs']['R'] is not None and bench['pruMs']['R']['p95'] is not None, bench['pruMs'])
    chk('B1-4 bench 중 에러 0', len(errs3) == 0, errs3[:5])
    pg.close(); ctx.close()
    browser.close()

srv.shutdown()
nfail = len(fails)
res = {'summary': '%d/%d PASS' % (len(rep['checks']) - nfail, len(rep['checks'])), 'fails': fails, 'checks': rep['checks'], 'viewports': rep['viewports'], 'bench': rep['bench'], 'shots': rep['shots']}
json.dump(res, open(OUT + 'results_pw_v217.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('PW', res['summary'])
print('FAILS', fails)
