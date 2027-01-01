# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.8 — Playwright 검증
   390×650 / 390×712 / 390×844@2x · 콘솔/페이지 에러 0 · 에셋 200 OK
   · 보스전 하단 원본 복원(드레인 아치·수직 브라스 밴드·스프링 받침대) 캔버스 픽셀 확인
   · 하단 페이드가 맨 끝 5 world 만 덮는지 (650) · 아트(월드 800)까지 보이는지 (712·844)
   · HUD 3줄 70px · 일반전 하단 페이드(30 world) 회귀 없음
   · 스크린샷 01-boss-battle-650.png · 02-boss-battle-844.png
   · bench D 30초
"""
import json, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

_ROOT = '/workspace/mini-apps/pinball-roguelike'
OUT = '/workspace/tmp/starfall-v218/'
os.makedirs(OUT, exist_ok=True)
PORT = 8864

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

def wpx(pg, wx, wy):
    """월드 좌표 (wx, wy) 한 점의 캔버스 픽셀 rgb (device px 평균 3x3)"""
    return pg.evaluate("""(a)=>{ const R=PinballApp.renderer, v=R.view, c=document.getElementById('cv'), g=c.getContext('2d');
      const d=v.dpr||1; const dx=Math.round((v.ox + a.x*v.scale)*d), dy=Math.round((v.oy + a.y*v.scale)*d);
      const x0=Math.max(0,Math.min(c.width-1,dx-1)), y0=Math.max(0,Math.min(c.height-1,dy-1));
      const d2=g.getImageData(x0,y0,3,3).data; let r=0,gg=0,b=0; for(let i=0;i<d2.length;i+=4){ r+=d2[i]; gg+=d2[i+1]; b+=d2[i+2]; }
      return [Math.round(r/9), Math.round(gg/9), Math.round(b/9)]; }""", {'x': wx, 'y': wy})

def bottom_rows(pg):
    """캔버스 최하단 행·그 위 행들 색 (중앙 60px 평균)"""
    return pg.evaluate("""()=>{ const R=PinballApp.renderer, v=R.view, c=document.getElementById('cv'), g=c.getContext('2d');
      const cx=Math.floor(c.width/2);
      function rowAvg(y){ const d=g.getImageData(cx-30, Math.max(0,Math.min(c.height-1,y)), 60, 1).data; let r=0,gg=0,b=0; for(let i=0;i<d.length;i+=4){ r+=d[i]; gg+=d[i+1]; b+=d[i+2]; } const n=d.length/4; return [Math.round(r/n), Math.round(gg/n), Math.round(b/n)]; }
      const h=c.height;
      return { bottom: rowAvg(h-1), up3: rowAvg(h-4), up6: rowAvg(h-7), up10: rowAvg(h-11), up16: rowAvg(h-17), up30: rowAvg(h-31), up60: rowAvg(h-61), h:h }; }""")

def view_info(pg):
    return pg.evaluate("""()=>{ const v=PinballApp.renderer.view; return {scale:v.scale, dpr:v.dpr, ox:v.ox, oy:v.oy, crop:v.crop, ww:v.ww}; }""")

def isgold(c): return c[0] > 120 and c[1] > 90 and c[0] - c[2] > 28 and c[0] > c[2] + 25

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
    chk('P0-1 에셋 전부 200 OK (bg_boss.webp 포함) · 페이지 타이틀 v2.1.8',
        len(res200) >= 60 and len(resbad) == 0 and res200.get('bg_boss.webp') == 200 and 'v2.1.8' in pg.title(),
        {'n': len(res200), 'bad': resbad[:4], 'title': pg.title(), 'bg': res200.get('bg_boss.webp')})
    art0 = pg.evaluate("()=>PinballArt.state()")
    chk('P0-2 아트 41/41 로드', art0['total'] == 41 and art0['loaded'] == 41 and art0['failed'] == 0, art0)
    pg.click('#btnPlay'); pg.wait_for_timeout(420)

    # ── 일반전 회귀 (하단 페이드 30 world 유지) ──
    start_node(pg, 1, 'normal'); pg.wait_for_timeout(360)
    hN = hud_info(pg); brN = bottom_rows(pg)
    chk('P1-1 일반전 HUD 3줄 · 70px · 가로 넘침 0', len(hN['rows']) == 3 and 68 <= hN['hud']['h'] <= 72 and hN['srParent'] == 'objRow' and not hN['overflowX'], hN['hud'])
    chk('P1-2 일반전 하단 경계: 최하단 #05080F · 위(60px)는 보드 톤으로 밝음(30 world 페이드 유지)',
        all(abs(v - e) <= 10 for v, e in zip(brN['bottom'], (5, 8, 15))) and sum(brN['up60']) > sum(brN['bottom']) + 20, brN)

    # ── 보스전 ──
    start_node(pg, 1, 'boss'); pg.wait_for_timeout(420)
    pg.evaluate("()=>{ PinballApp.dev.setBossHp(50); const r=PinballApp.getRun(); r.bossMaxHp=60; PinballApp.dev.setScore(615); }")
    pg.wait_for_timeout(420)
    v650 = view_info(pg)
    hB = hud_info(pg); brB = bottom_rows(pg)
    chk('P2-1 보스전 HUD 일반전과 같은 3줄·70px · HP 50 / 60 · 615 한 줄',
        len(hB['rows']) == 3 and abs(hB['hud']['h'] - hN['hud']['h']) <= 1.0 and hB['srParent'] == 'objRow' and abs(hB['scoreValC'] - hB['objTextC']) <= 3.0 and hB['objTxt'] == 'HP 50 / 60' and hB['scoreTxt'] == '615', hB['hud'])
    chk('P2-2 보스 뷰 650: 월드 65..775 노출(크롭 775) · 아트 1.5 px/world', abs(v650['crop']['y1'] - 775) < 0.01 and abs(v650['ww'] - 450) < 0.01, v650)
    # 하단 복원 아트 캔버스 픽셀
    tun = [wpx(pg, 221, y) for y in (752, 762, 770)]
    chk('P2-3 드레인 터널(월드 x 221, y 752~770) 어두운 터널 톤 ≈(15,23,36)', all(abs(c[0] - 15) <= 10 and abs(c[1] - 23) <= 10 and abs(c[2] - 36) <= 12 for c in tun), tun)
    lb = wpx(pg, 190.6, 760); rb = wpx(pg, 250.5, 760)
    chk('P2-4 드레인 좌/우 수직 브라스 밴드(월드 x 190.6 / 250.5, y 760) 골드', isgold(lb) and isgold(rb), {'left': lb, 'right': rb})
    lip = wpx(pg, 221, 717)
    chk('P2-5 드레인 아치 립(월드 x 221, y 717) 밝은 청회색 테두리', lip[2] > 55 and lip[2] > lip[0] and lip[1] > 45, lip)
    sp = [wpx(pg, x, y) for (x, y) in ((403, 752), (409, 752), (409, 760), (403, 760))]
    chk('P2-6 플런저 스프링 받침대(월드 x 403~409, y 752~760) 골드 픽셀 >= 2', sum(1 for c in sp if c[0] > 90 and c[0] - c[2] > 25) >= 2, sp)
    # 하단 페이드 — 맨 끝 5 world 만
    chk('P2-7 보스 650 하단 페이드: 최하단 ≈#05080F · 그 위(17px↑ = 월드 ~761)는 어두운 터널 톤 그대로(페이드 미적용)',
        all(abs(v - e) <= 12 for v, e in zip(brB['bottom'], (5, 8, 15))) and sum(brB['up16']) > sum(brB['bottom']) + 25, brB)
    chk('P2-8 보스 650 최하단이 30 world 페이드가 아님 — 월드 745(캔버스 바닥−30px) 부근이 검지 않다', sum(brB['up30']) > 80, {'up30': brB['up30'], 'bottom': brB['bottom']})
    # 플리퍼 스프라이트가 지워진 자리를 덮고 그려진다 (날 중앙이 크림색)
    flL = wpx(pg, 175, 690); flR = wpx(pg, 265, 688)
    chk('P2-9 플리퍼 스프라이트 정상 표시(왼/오른 날 크림색)', flL[0] > 150 and flL[1] > 130 and flL[0] >= flL[2] and flR[0] > 150 and flR[1] > 130, {'L': flL, 'R': flR})
    # 물리 기물 정렬: 범퍼 A/B/C 중심의 배경 메달리온이 물리 좌표와 일치(밝은 링/골드)
    bp = pg.evaluate("()=>{ const w=PinballApp.getRun().world; return w.table.bumpers.map(b=>({x:b.x,y:b.y})); }")
    bpix = [wpx(pg, b['x'], b['y']) for b in bp]
    chk('P2-10 범퍼 A/B/C 물리 좌표 위에 배경 메달리온 위성 아트 정렬(밝은 픽셀 ≥ 120)', all(sum(c) >= 300 for c in bpix), {'pos': bp, 'px': bpix})
    shot(pg, '01-boss-battle-650.png')
    chk('P10-1 390×650 콘솔/페이지 에러 0', len(errs) == 0, errs[:5])
    pg.close(); ctx.close()

    # ═══════════════ 390×712 · 390×844 (보스 하단 아트가 월드 800까지 보이고 그 아래 #05080F) ═══════════════
    for VH in (712, 844):
        tag = str(VH)
        ctx = browser.new_context(viewport={'width': 390, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); errs2 = []
        pg.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
        pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1400)
        pg.click('#btnPlay'); pg.wait_for_timeout(320)
        start_node(pg, 1, 'normal'); pg.wait_for_timeout(340)
        brN2 = bottom_rows(pg); hN2 = hud_info(pg)
        start_node(pg, 1, 'boss'); pg.wait_for_timeout(400)
        pg.evaluate("()=>{ PinballApp.dev.setBossHp(50); const r=PinballApp.getRun(); r.bossMaxHp=60; PinballApp.dev.setScore(615); }")
        pg.wait_for_timeout(420)
        v2 = view_info(pg); brB2 = bottom_rows(pg); hB2 = hud_info(pg)
        a795 = wpx(pg, 221, 795)      # 아트 맨 아래 근처 터널
        a830 = wpx(pg, 221, 804)      # 아트 밖 여백(월드 800 아래)
        a790band = wpx(pg, 190.6, 790)
        rep['viewports'][tag] = {'view': v2, 'fadeN': brN2, 'fadeB': brB2, 'tunnel795': a795, 'below830': a830, 'band790': a790band}
        chk('V%s-1 일반/보스 HUD 3줄·동일 높이 · 가로 넘침 0' % tag,
            len(hN2['rows']) == 3 and len(hB2['rows']) == 3 and abs(hN2['hud']['h'] - hB2['hud']['h']) <= 1.0 and not hN2['overflowX'] and not hB2['overflowX'], {'N': hN2['hud'], 'B': hB2['hud']})
        chk('V%s-2 보스 하단: 아트가 월드 800까지 보인다 — (221,795) 터널 톤 · (190.6,790) 브라스 밴드' % tag,
            abs(a795[0] - 15) <= 14 and abs(a795[2] - 36) <= 16 and isgold(a790band), {'tun795': a795, 'band790': a790band})
        chk('V%s-3 보스 하단 여백(월드 804)은 #05080F · 캔버스 최하단 #05080F' % tag,
            all(abs(v - e) <= 8 for v, e in zip(a830, (5, 8, 15))) and all(abs(v - e) <= 10 for v, e in zip(brB2['bottom'], (5, 8, 15))), {'below': a830, 'bottom': brB2['bottom']})
        chk('V%s-4 일반전 하단 경계 #05080F 유지' % tag, all(abs(v - e) <= 10 for v, e in zip(brN2['bottom'], (5, 8, 15))), brN2['bottom'])
        chk('V%s-5 콘솔/페이지 에러 0' % tag, len(errs2) == 0, errs2[:3])
        if VH == 844:
            shot(pg, '02-boss-battle-844.png')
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
json.dump(res, open(OUT + 'results_pw_v218.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('PW', res['summary'])
print('FAILS', fails)
