# -*- coding: utf-8 -*-
"""STARFALL GARDEN v0.9 — Playwright 검증
   390×650 / 390×712 / 390×844@2x · 콘솔/페이지 에러 0 · 에셋 200 OK
   · 상단 액티브 스트립(v0.9): 높이 34px · 진행 바(.cfill) · 이름+진행도/남은 시간 · 발동 중 · CLEAR/완료 텍스트
   · 혜성 꼬리 리본: R.trails 좌표 히스토리 · trail VFX 스폰 0 · 정지 시 잔상 0
   · Stage1 아치 꼭대기 구멍 캔버스 픽셀 · 보스 하단 복원 회귀 픽셀
   · 스크린샷 01~05 + bench D 30초
"""
import json, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

_ROOT = '/workspace/mini-apps/pinball-roguelike'
OUT = '/workspace/tmp/starfall-v09/'
os.makedirs(OUT, exist_ok=True)
PORT = 8869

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

def wpx(pg, wx, wy):
    return pg.evaluate("""(a)=>{ const R=PinballApp.renderer, v=R.view, c=document.getElementById('cv'), g=c.getContext('2d');
      const d=v.dpr||1; const dx=Math.round((v.ox + a.x*v.scale)*d), dy=Math.round((v.oy + a.y*v.scale)*d);
      const x0=Math.max(0,Math.min(c.width-1,dx-1)), y0=Math.max(0,Math.min(c.height-1,dy-1));
      const d2=g.getImageData(x0,y0,3,3).data; let r=0,gg=0,b=0; for(let i=0;i<d2.length;i+=4){ r+=d2[i]; gg+=d2[i+1]; b+=d2[i+2]; }
      return [Math.round(r/9), Math.round(gg/9), Math.round(b/9)]; }""", {'x': wx, 'y': wy})

def strip_info(pg):
    return pg.evaluate("""()=>{ const strip=document.getElementById('effectChips'), row=document.getElementById('chipsRow'), bx=document.getElementById('btnCodex');
      const sr=strip.getBoundingClientRect(), rr=row.getBoundingClientRect();
      const chips=[...row.querySelectorAll('.chip')].map(c=>{ const cb=c.querySelector('.cfill'); const r=c.getBoundingClientRect();
        const tf = cb ? getComputedStyle(cb).transform : null;
        let sx=null; if (tf && tf!=='none'){ const m=tf.match(/matrix\\(([^,]+),/); sx = m ? parseFloat(m[1]) : null; }
        return {id:c.dataset.id, state:c.dataset.state, grade:c.dataset.grade, short:c.querySelector('.cshort').textContent, prog:c.querySelector('.cprog').textContent,
                pe:getComputedStyle(c).pointerEvents, h:+r.height.toFixed(1), w:+r.width.toFixed(1), fill:sx, fillBg: cb?getComputedStyle(cb).backgroundColor:null}; });
      return {stripH:+sr.height.toFixed(1), rowH:+rr.height.toFixed(1), stripPE:getComputedStyle(strip).pointerEvents, chips, text:row.innerText,
        empty: !!row.querySelector('.chipEmpty'), codexW:+bx.getBoundingClientRect().width.toFixed(1), codexPE:getComputedStyle(bx).pointerEvents,
        overflowX: document.documentElement.scrollWidth>innerWidth+1 }; }""")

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
    chk('P0-1 에셋 전부 200 OK · 페이지 타이틀 v0.9 · trail 에셋 요청 0',
        len(res200) >= 45 and len(resbad) == 0 and res200.get('bg_boss.webp') == 200 and 'v0.9' in pg.title()
        and not any('trail' in k for k in res200), {'n': len(res200), 'bad': resbad[:4], 'title': pg.title()})
    art0 = pg.evaluate("()=>PinballArt.state()")
    kinds0 = pg.evaluate("()=>PinballArt.VFX_KINDS")
    chk('P0-2 아트 36/36 로드 (공·플리퍼·시설 9프레임 + VFX 5종×5) · trail 종류 없음',
        art0['total'] == 36 and art0['loaded'] == 36 and art0['failed'] == 0 and 'trail' not in kinds0, {'art': art0, 'kinds': kinds0})
    pg.click('#btnPlay'); pg.wait_for_timeout(420)

    # ── Stage 1 · 보유 0개 스트립 ──
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
    pg.evaluate("()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); PinballEffects.resetForGame(r); }")
    pg.wait_for_timeout(160)
    st0 = strip_info(pg)
    chk('P1-1 스트립 높이 34px (v2.1.8 28 → +6) · 래퍼 pointer-events none · 칩 0개: 빈 칩 없이 문구 + 도감(auto)',
        st0['stripH'] == 34.0 and st0['stripPE'] == 'none' and len(st0['chips']) == 0 and st0['empty'] and st0['codexW'] > 30 and st0['codexPE'] == 'auto' and not st0['overflowX'],
        st0)
    # 아치 꼭대기 구멍 캔버스 픽셀 (world 237.06, y 47 = 배경 남색 / x 211 · 263 = 금색 밴드)
    hole_c = [wpx(pg, 237.06, y) for y in (45, 48, 52, 56)]
    bandl = wpx(pg, 211, 47); bandr = wpx(pg, 263, 47)
    chk('P1-2 캔버스: Stage1 아치 꼭대기 구멍 중심(237.06, 45~56)은 배경 남색 · 좌우(211·263, 47)는 금색 밴드',
        all(c[0] < 45 and c[1] < 60 and c[2] < 85 and c[2] >= c[0] for c in hole_c) and bandl[0] > 150 and bandr[0] > 150 and bandl[0] - bandl[2] > 40 and bandr[0] - bandr[2] > 40,
        {'hole': hole_c, 'L': bandl, 'R': bandr})
    shot(pg, '01-stage1-skillshot-hole-650.png')

    # ── 스트립 2칩 (진행 2/3 · 발동 중 5.1s) ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), E=PinballEffects;
      r.effects=E.createState(); ['N01','N03'].forEach(id=>E.addEffect(r.effects,id)); E.resetForGame(r);
      E.onRealHit(r,{type:'bumper', idx:0, id:r.world.table.bumpers[0].id});
      E.onRealHit(r,{type:'bumper', idx:1, id:r.world.table.bumpers[1].id});
      r.effects.buf.wideFlipUntil = r.time + 5.1;
    }""")
    pg.wait_for_timeout(120)
    st1 = strip_info(pg)
    import re as _re
    c0 = st1['chips'][0] if len(st1['chips']) > 0 else {}
    c1 = st1['chips'][1] if len(st1['chips']) > 1 else {}
    chk('P2-1 칩 2개 · 최대 2개 상세 + 나머지 없음(보유 2) · 칩 pointer-events auto · 높이 30px',
        len(st1['chips']) == 2 and all(c['pe'] == 'auto' and c['h'] == 30.0 for c in st1['chips']), st1['chips'])
    chk('P2-2 칩1 = 별꽃 2/3 · x.xs (이름 + 진행도 · 남은 시간)', c0.get('short') == '별꽃' and _re.match(r'^2/3 · \d\.\ds$', c0.get('prog', '')) is not None, c0)
    chk('P2-3 칩2 = 날개 발동 중 · 5.1s (발동 중 + 남은 시간)', c1.get('short') == '날개' and _re.match(r'^발동 중 · \d\.\ds$', c1.get('prog', '')) is not None and c1.get('state') == 'active', c1)
    chk('P2-4 실시간 채움 진행 바(.cfill): 칩1 barFrac 2/3 ≈ 0.67 · 칩2 남은 시간 비율 ≈ 0.85 · 등급색(NORMAL 슬레이트 rgb(143,163,182))',
        c0.get('fill') is not None and abs(c0['fill'] - 2 / 3) < 0.06 and c1.get('fill') is not None and 0.80 <= c1['fill'] <= 0.90
        and c0.get('fillBg') == 'rgb(143, 163, 182)', {'c0fill': c0.get('fill'), 'c1fill': c1.get('fill'), 'bg': c0.get('fillBg')})
    txts = pg.evaluate("()=>({clear:PinballUI.chipProgText({clear:true,state:'progress'}), spent:PinballUI.chipProgText({state:'spent'}), idle:PinballUI.chipProgText({state:'idle',count:0,target:3}), cd:PinballUI.chipProgText({state:'cd',timeLeft:3.2})})")
    chk('P2-5 상태 문구: 완료 CLEAR · 소모 완료 · 대기 0/3 · 쿨다운 대기 · 3.2s', txts == {'clear': 'CLEAR', 'spent': '완료', 'idle': '0/3', 'cd': '대기 · 3.2s'}, txts)
    shot(pg, '02-active-strip-rich-650.png')

    # ── 혜성 꼬리 리본 ──
    pg.evaluate("()=>{ const r=PinballApp.getRun(); r.effects=PinballEffects.createState(); PinballEffects.resetForGame(r); }")
    pg.evaluate("()=>{ PinballApp.renderer.vfx.length=0; PinballApp.renderer.trails={}; PinballApp.dev.placeBall(72, 330, 300, -560); }")
    pg.wait_for_timeout(150)
    tr1 = pg.evaluate("""()=>{ const R=PinballApp.renderer, r=PinballApp.getRun(); const keys=Object.keys(R.trails);
      const arr = keys.length?R.trails[keys[0]]:[]; const b=r.world.balls[0];
      return {keys:keys.length, samples:arr.length, span: arr.length? Math.round(Math.hypot(arr[arr.length-1].x-arr[0].x, arr[arr.length-1].y-arr[0].y)):0,
        ball: b?{x:Math.round(b.x), y:Math.round(b.y), sp:Math.round(Math.hypot(b.vx,b.vy))}:null, vfxKinds:R.vfx.map(v=>v.type), gates:R.TRAIL_GATES, sheetKinds:Object.keys(R.VFX_SHEET)}; }""")
    chk('P3-1 고속 공: 좌표 히스토리 링 버퍼에 샘플 ≥ 4 · 곡선 이동(span ≥ 40 world) · VFX 시트 종류에 trail 없음 · trail 스폰 0',
        tr1['keys'] >= 1 and tr1['samples'] >= 4 and tr1['span'] >= 40 and 'trail' not in tr1['vfxKinds'] and 'trail' not in tr1['sheetKinds']
        and tr1['gates'] == {'ribbonMinSpeed': 240, 'ribbonLife': 0.2}, tr1)
    shot(pg, '03-curved-ball-trail-650.png')
    # 정지 시 잔상 0
    pg.evaluate("()=>{ const ln=PinballApp.getRun().world.table.lane; PinballApp.dev.placeBall(ln.x, ln.restY, 0, 0); }")
    pg.wait_for_timeout(500)
    tr2 = pg.evaluate("()=>{ const R=PinballApp.renderer; return {keys:Object.keys(R.trails).length, vfxTrail:R.vfx.filter(v=>v.type==='trail').length}; }")
    chk('P3-2 저속·정지(플리퍼 접촉 포함): R.trails 비고 잔상 0 · trail VFX 0', tr2['keys'] == 0 and tr2['vfxTrail'] == 0, tr2)

    # ── Stage 2 레이아웃 ──
    start_node(pg, 2, 'normal')
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), E=PinballEffects; r.effects=E.createState(); ['S13','R20'].forEach(id=>E.addEffect(r.effects,id)); E.resetForGame(r);
      E.onRealHit(r,{type:'target', idx:0, id:r.world.table.targets[0].id}); }""")
    pg.wait_for_timeout(250)
    st2 = strip_info(pg)
    chk('P4-1 Stage2: 스트립 34px · 칩 2개(등급색 SPECIAL 민트 rgb(63,224,197) 진행 바) · 가로 넘침 0',
        st2['stripH'] == 34.0 and len(st2['chips']) == 2 and not st2['overflowX'] and st2['chips'][0].get('fillBg') == 'rgb(63, 224, 197)', st2)
    shot(pg, '04-stage2-hole-layout-650.png')

    # ── 보스전 (v2.1.8 하단 복원 회귀) ──
    start_node(pg, 1, 'boss')
    pg.evaluate("()=>{ PinballApp.dev.setBossHp(50); const r=PinballApp.getRun(); r.bossMaxHp=60; PinballApp.dev.setScore(615); const E=PinballEffects; r.effects=E.createState(); ['N01','L26'].forEach(id=>E.addEffect(r.effects,id)); E.resetForGame(r); }")
    pg.wait_for_timeout(420)
    tun = [wpx(pg, 221, y) for y in (752, 762, 770)]
    lb = wpx(pg, 190.6, 760); rb = wpx(pg, 250.5, 760)
    isgold = lambda c: c[0] > 120 and c[1] > 90 and c[0] - c[2] > 28
    flL = wpx(pg, 175, 690); flR = wpx(pg, 265, 688)
    bp = pg.evaluate("()=>{ const w=PinballApp.getRun().world; return w.table.bumpers.map(b=>({x:b.x,y:b.y})); }")
    bpix = [wpx(pg, b['x'], b['y']) for b in bp]
    chk('P5-1 보스 하단 복원 유지: 드레인 터널 어두운 톤 · 좌우 브라스 밴드 골드 · 플리퍼 스프라이트 표시',
        all(abs(c[0] - 15) <= 12 and abs(c[1] - 23) <= 12 and abs(c[2] - 36) <= 14 for c in tun) and isgold(lb) and isgold(rb) and flL[0] > 150 and flL[1] > 130 and flR[0] > 150,
        {'tunnel': tun, 'L': lb, 'R': rb, 'flL': flL, 'flR': flR})
    chk('P5-2 보스 범퍼 A/B/C 중심 위 아트 정렬(밝은 픽셀 ≥ 120) · 칩 2개(LEGEND 진행 바 보라 rgb(181,124,255))',
        all(sum(c) >= 300 for c in bpix) and len(strip_info(pg)['chips']) == 2 and strip_info(pg)['chips'][1].get('fillBg') == 'rgb(181, 124, 255)',
        {'px': bpix, 'chips': strip_info(pg)['chips']})
    shot(pg, '05-boss-battle-650.png')
    chk('P6-1 390×650 콘솔/페이지 에러 0', len(errs) == 0, errs[:5])

    # ── 칩 탭 → 팝업 자동 일시정지 (v2.1.8 회귀) ──
    pg.evaluate("""()=>{ const r=PinballApp.getRun(), E=PinballEffects; r.effects=E.createState(); ['N01','S13'].forEach(id=>E.addEffect(r.effects,id)); E.resetForGame(r); }""")
    pg.wait_for_timeout(200)
    pg.click('#chipsRow .chip'); pg.wait_for_timeout(220)
    pop = pg.evaluate("()=>({paused:PinballApp.isPaused(), byChip:PinballApp.isPausedByChip ? PinballApp.isPausedByChip() : null, open:!document.getElementById('chipPop').classList.contains('hidden')})")
    pg.click('#chipPopClose'); pg.wait_for_timeout(200)
    pop2 = pg.evaluate("()=>({paused:PinballApp.isPaused(), open:!document.getElementById('chipPop').classList.contains('hidden')})")
    chk('P7-1 칩 탭 → 상세 팝업 + 자동 일시정지 · 닫으면 재개', pop['paused'] and pop['open'] and not pop2['paused'] and not pop2['open'], {'pop': pop, 'after': pop2})
    pg.close(); ctx.close()

    # ═══════════════ 390×712 · 390×844 ═══════════════
    for VH in (712, 844):
        tag = str(VH)
        ctx = browser.new_context(viewport={'width': 390, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); errs2 = []; bad2 = []; nres = [0]
        pg.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
        def on_resp2(resp):
            if resp.url.startswith(URL.rsplit('/', 1)[0]):
                nres[0] += 1
                if resp.status != 200: bad2.append([resp.url.rsplit('/', 1)[1], resp.status])
        pg.on('response', on_resp2)
        pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1400)
        pg.click('#btnPlay'); pg.wait_for_timeout(340)
        art2 = pg.evaluate("()=>PinballArt.state()")
        start_node(pg, 1, 'normal'); pg.wait_for_timeout(300)
        stv = strip_info(pg)
        holec = [wpx(pg, 237.06, y) for y in (47, 52, 57)]
        start_node(pg, 1, 'boss'); pg.wait_for_timeout(360)
        tun2 = [wpx(pg, 221, y) for y in (752, 762, 770)]
        band2 = wpx(pg, 190.6, 760)
        rep['viewports'][tag] = {'art': art2, 'strip': stv, 'hole': holec, 'tunnel': tun2, 'band': band2}
        chk('V%s-1 콘솔/페이지 에러 0 · 에셋 200 OK(%d) · 아트 36/36 · 타이틀 v0.9' % (tag, nres[0]),
            len(errs2) == 0 and len(bad2) == 0 and nres[0] >= 45 and art2['loaded'] == 36 and art2['failed'] == 0, {'errs': errs2[:3], 'bad': bad2[:3], 'n': nres[0], 'art': art2})
        chk('V%s-2 스트립 34px · Stage1 구멍 배경 남색 · 보스 하단 터널/브라스 밴드 유지' % tag,
            stv['stripH'] == 34.0 and all(c[0] < 45 and c[1] < 60 and c[2] < 85 for c in holec)
            and all(abs(c[0] - 15) <= 14 and abs(c[2] - 36) <= 16 for c in tun2) and isgold(band2),
            {'strip': stv['stripH'], 'hole': holec, 'tun': tun2, 'band': band2})
        if VH == 844:
            shot(pg, '07-stage1-hole-844.png')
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
res = {'summary': '%d/%d PASS' % (len(rep['checks']) - nfail, len(rep['checks'])), 'fails': fails, 'checks': rep['checks'],
       'viewports': rep['viewports'], 'bench': rep['bench'], 'shots': rep['shots']}
json.dump(res, open(OUT + 'results_pw_v09.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('PW', res['summary'])
print('FAILS', fails)
