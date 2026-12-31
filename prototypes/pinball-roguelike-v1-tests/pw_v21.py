# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.0 — Playwright 검증 (390×650 피클 크롬 모의 / 390×712 / 390×844@2x)
   · 전 화면 순회 · 에셋 200 OK · 콘솔/페이지 에러 0 · 하단 버튼 잘림 0 · sceneBox contain fit
   · 범퍼 원형 비율 1.00 실측 · 첫판 타깃 노란 원 0 · 상단 칩 3+N · ACTIVE CHALLENGE 2+N · 보스 HUD 줄 분리
   · bench D 30초 R max
"""
import json, os, threading, http.server, functools
from playwright.sync_api import sync_playwright
_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8821), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8821/index.html"
OUT = "/workspace/tmp/starfall-v21"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "bench": {}, "shots": []}
fails = []
def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name); print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:500])

STATE_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun();
  const c = document.getElementById('cv'), ctx = c.getContext('2d'), st = document.getElementById('stage').getBoundingClientRect();
  const v = R.view;
  return { phase: r.phase, phaseNo: r.phaseNo, seg: r.seg, node: r.nodeType, gameIndex: r.gameIndex, stageKind: r.stageKind,
    renderStage: R.stage, viewRange: R._viewRange, bgRebuilds: R.bgRebuilds, score: r.score, goal: r.goal, bossHp: r.bossHp,
    dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR, smoothing: ctx.imageSmoothingEnabled, css: getComputedStyle(c).imageRendering,
    perfOn: PinballPerf.isOn(), perfDisplay: getComputedStyle(document.getElementById('perfHud')).display,
    art: PinballArt.state(), bgImgs: [0,1,2,3].map(i => !!R.bgImgs[i]),
    view: { scale: +v.scale.toFixed(4), crop: [+v.crop.x0.toFixed(1), +v.crop.y0.toFixed(1), +v.crop.x1.toFixed(1), +v.crop.y1.toFixed(1)],
            stage: { w: Math.round(st.width), h: Math.round(st.height) } },
    canvasRatio: +((c.width / Math.max(1, st.width)) / (c.height / Math.max(1, st.height))).toFixed(4),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    cur: r.currency, owned: r.effects.owned.length, starDust: r.starDust || 0 }; }"""

# 하단 버튼/장면박스가 화면(가용 높이) 안에 있는지
FIT_JS = """(arg) => {
  const sc = document.getElementById(arg.scene); if (!sc || sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
  const vw = window.innerWidth, vh = window.innerHeight; const bad = [];
  const box = sc.querySelector('.sceneBox'); const br = box.getBoundingClientRect();
  if (br.top < -1 || br.bottom > vh + 1 || br.left < -1 || br.right > vw + 1) bad.push({box:[Math.round(br.left),Math.round(br.top),Math.round(br.right),Math.round(br.bottom)]});
  sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    if (r.left < -3 || r.right > vw + 3 || r.top < -2 || r.bottom > vh + 2) bad.push({cls: el.className.slice(0,30), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom)});
  });
  const btns = {};
  (arg.btns || []).forEach(id => { const e = document.getElementById(id); if (!e) return; const r = e.getBoundingClientRect(); btns[id] = {b: Math.round(r.bottom), t: Math.round(r.top), h: Math.round(r.height)}; if (r.bottom > vh - 1 || r.top < 0 || r.height < 20) bad.push({btn:id, t:Math.round(r.top), b:Math.round(r.bottom)}); });
  return {ok: bad.length === 0, bad: bad.slice(0, 6), vw, vh, btns}; }"""

def wait_phase(pg, phase, timeout=4000):
    pg.wait_for_function("(ph) => PinballApp.getRun().phase === ph", arg=phase, timeout=timeout)
    pg.wait_for_timeout(140)

def map_choices(pg):
    return pg.evaluate("""() => { const r = PinballApp.getRun();
      return Array.from(document.querySelectorAll('#mapChoices [data-pick]')).map(e => {
        const k = e.getAttribute('data-pick');
        if (k === 'boss') return {pick: k, type: 'boss'};
        const p = k.split('-').map(Number);
        return {pick: k, type: r.route.rows[p[0]-1][p[1]].type};
      }); }""")

def pick_on_map(pg, types):
    ch = map_choices(pg); sel = None
    for t in types:
        for c in ch:
            if c["type"] == t: sel = c; break
        if sel: break
    if not sel: sel = ch[0]
    pg.click('#mapChoices [data-pick="%s"]' % sel["pick"]); pg.wait_for_timeout(260)
    return sel

def run_viewport(b, VH, do_bench=False, shots=False):
    tag = str(VH); vp = {}; rep["viewports"][tag] = vp
    ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []; nets = {}
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    def on_resp(r):
        u = r.url.split("/")[-1].split("?")[0]
        if r.url.startswith("http://127.0.0.1:8821/") and not u.startswith("favicon"): nets[u] = r.status
    pg.on("response", on_resp)
    pg.on("requestfailed", lambda r: errs.append("requestfailed: " + r.url))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(1300)
    st = pg.evaluate(STATE_JS); vp["boot"] = st
    chk(f"{tag}-A1. 부팅: phase title · 아트 23/23 · 배경 4장 · 에러 0", st["phase"] == "title" and st["art"]["loaded"] == 23 and st["art"]["total"] == 23 and all(st["bgImgs"]), {"phase": st["phase"], "art": st["art"], "bg": st["bgImgs"]})
    fit = pg.evaluate(FIT_JS, {"scene": "scTitle", "btns": ["btnPlay", "btnContinue", "btnRecords"]}); vp["fitTitle"] = fit
    chk(f"{tag}-A2. 타이틀: contain fit · 하단 버튼 잘림 0 · 가로 넘침 0", fit["ok"] and not st["overflowX"], fit)
    if shots: pg.screenshot(path=OUT + f"/_title_{tag}.png")

    # PLAY → 지도
    pg.click("#btnPlay"); wait_phase(pg, "map")
    st = pg.evaluate(STATE_JS); vp["map0"] = st
    fit = pg.evaluate(FIT_JS, {"scene": "scMap", "btns": []}); vp["fitMap"] = fit
    chk(f"{tag}-B1. 경로 지도: contain fit · 400×800 전체 가시 · 하단 선택지 잘림 0", fit["ok"] and not st["overflowX"], fit)
    flat = pg.evaluate("() => PinballApp.getRun().route.rows.map(r => r.map(c => c.type)).flat()")
    term = pg.evaluate("() => ({ noEff: document.getElementById('scMap').textContent.indexOf('이펙트') < 0, desc: PinballV2Data.NODE_META.normal.desc })")
    chk(f"{tag}-B2. 지도: 상점/이벤트 최소 1회 · 화면 '이펙트' 0건 · 일반 게임 desc '조합 카드'",
        "shop" in flat and "event" in flat and term["noEff"] and "조합 카드" in term["desc"], {"flat": flat, "term": term})
    if shots and VH >= 712: pg.screenshot(path=OUT + f"/_map_{tag}.png")

    # 구간 1: 첫 일반전 (이펙트 0) — 라우트 첫 줄이 정예뿐일 수 있으므로 'normal · effects 0' 을 강제해 첫판 조건을 만든다
    sel = pick_on_map(pg, ["normal", "elite", "event", "shop"])
    if sel["type"] in ("normal", "elite", "event", "shop"):
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballApp.dev.startNode('normal'); }")
        wait_phase(pg, "playing")
        pg.wait_for_timeout(200)
        st = pg.evaluate(STATE_JS); vp["play1"] = st
        chk(f"{tag}-C1. 첫판(stage1 normal): 조합 0 · MAX_DPR 1.5 · pixelated · perfHud OFF · canvas 비율 1.00",
            st["owned"] == 0 and st["stageKind"] == "normal" and st["gameIndex"] == 1 and st["maxDpr"] == 1.5 and st["smoothing"] is False and st["css"] in ("pixelated", "crisp-edges") and st["perfOn"] is False and abs(st["canvasRatio"] - 1.0) < 0.002, {"owned": st["owned"], "kind": st["stageKind"], "css": st["css"], "ratio": st["canvasRatio"]})
        # 첫판 노란 원 원인 상태 + 힌트 표시(발사 전)
        rst = pg.evaluate("""() => { const r = PinballApp.getRun(), o = PinballEffects.getObjective(r), b = r.effects.buf;
            return { n02Ready: !!b.n02Ready, bounty: b.bountyTargetId, lockB: Object.keys(o.targets.bumpers).length, lockT: Object.keys(o.targets.targets).length,
                     targetFlash: Object.keys(PinballApp.renderer.targetFlash||{}).length, everLaunched: !!r.world.everLaunched, laneBall: !!PinballPhysics.getLaneBall(r.world) }; }""")
        vp["firstRunState"] = rst
        chk(f"{tag}-C2. 첫판: n02Ready false · bounty null · TARGET LOCK 0 · 미발사(힌트 표시 조건)", (not rst["n02Ready"]) and rst["bounty"] is None and rst["lockB"] == 0 and rst["lockT"] == 0 and rst["laneBall"] and not rst["everLaunched"], rst)
        # 타이틀→플레이 전환 직후 이전 배너 잔상 0
        chk(f"{tag}-C3. 플레이 진입 시 상단 배너 잔상 0", pg.evaluate("() => !document.getElementById('banner').classList.contains('show')"))
        if shots and VH == 650:
            pg.wait_for_timeout(150)
            pg.screenshot(path=OUT + "/01-stage1-ios-650.png"); rep["shots"].append("01-stage1-ios-650.png")
            # 힌트 표시 확인: lane 공이 있고 everLaunched 전 → drawLaneLaunch 가 힌트 필을 그린다. 발사 후엔 false.
            hint_before = pg.evaluate("() => { const w = PinballApp.getRun().world; return !w.everLaunched; }")
            pg.evaluate("() => { PinballApp.modules.G.launch(PinballApp.getRun(), 900); }")
            pg.wait_for_timeout(120)
            hint_after = pg.evaluate("() => !!PinballApp.getRun().world.everLaunched")
            chk("650-C4. '길게 눌러 발사' 힌트: 첫 발사 전 true → 발사 후 숨김(everLaunched)", hint_before and hint_after, {"before": hint_before, "after": hint_after})
        # 범퍼 원형 비율 실측 (bgCanvas 픽셀 bbox) + 첫판 타깃 노란 원 0
        circ = pg.evaluate("""() => { const R = PinballApp.renderer, run = PinballApp.getRun(), w = run.world, v = R.view;
            const bc = R.bgCanvas, bctx = bc.getContext('2d'); const out = [];
            for (const b of w.table.bumpers) {
              const dpr = v.dpr, sc = v.scale;
              const cx = Math.round((b.x * sc + v.ox) * dpr), cy = Math.round(((b.y - v.crop.y0) * sc) * dpr);
              const RR = Math.round((b.r + 12) * sc * dpr); const x0 = Math.max(0, cx - RR), y0 = Math.max(0, cy - RR);
              const W = 2 * RR; const img = bctx.getImageData(x0, y0, W, W).data;
              let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9;
              for (let y=0;y<W;y++) for (let x=0;x<W;x++) { const i=(y*W+x)*4; const L=0.3*img[i]+0.59*img[i+1]+0.11*img[i+2];
                const dx=(x0+x)/dpr-(b.x*sc+v.ox), dy=(y0+y)/dpr-((b.y-v.crop.y0)*sc); const dd=Math.sqrt(dx*dx+dy*dy)/sc;
                if (dd <= b.r + 3 && L > 70) { if(x<minx)minx=x; if(x>maxx)maxx=x; if(y<miny)miny=y; if(y>maxy)maxy=y; } }
              out.push({id:b.id, w:maxx-minx+1, h:maxy-miny+1, ratio:+((maxx-minx+1)/(maxy-miny+1)).toFixed(3)}); }
            return out; }""")
        vp["bumperCircle"] = circ
        chk(f"{tag}-C5. 범퍼 A·B·C 픽셀 bbox 정원 비율 1.00 (±0.02)", all(abs(x["ratio"] - 1.0) <= 0.02 for x in circ), circ)
        # 첫판 타깃 노란 원 0: 타깃 2에 공을 부딪혀 targetFlash 가 켜진 직후에도 반지름 r+6..r+10 고리 밴드에 노란 링(stroke) 없음
        ring = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
            const t = w.table.targets.find(t => t.kind === 'target');
            const res = { flashBefore: Object.keys(R.targetFlash||{}).length };
            PinballApp.dev.placeBall(t.x, t.y - t.r - 3, 0, 200); return res; }""")
        pg.wait_for_timeout(70)
        pg.evaluate("() => PinballApp.dev.placeBall(70, 300, 0, 0)")   # 공을 타깃 밴드 밖으로 치워 플래시만 측정
        pg.wait_for_timeout(20)
        ring2 = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
            const t = w.table.targets.find(t => t.kind === 'target');
            const dpr = v.dpr, sc = v.scale;
            const cx = (t.x * sc + v.ox) * dpr, cy = ((t.y - v.crop.y0) * sc) * dpr;
            let maxL = 0, nBright = 0, nPed = 0, sumL = 0;
            for (let a = 0; a < 360; a += 4) { for (const dr of [1.5, 3.0, 4.5]) {
              const rad = (t.r + 6 + dr) * sc * dpr; const x = Math.round(cx + Math.cos(a*Math.PI/180)*rad), y = Math.round(cy + Math.sin(a*Math.PI/180)*rad);
              const d = ctx.getImageData(x, y, 1, 1).data; const L = 0.3*d[0]+0.59*d[1]+0.11*d[2];
              if (L > maxL) maxL = L; if (L > 170) nBright++; nPed++; sumL += L; } }
            return { flash: Object.keys(R.targetFlash||{}).map(k => +(+R.targetFlash[k]).toFixed(2)), maxL: Math.round(maxL), avgL: Math.round(sumL / nPed), nBright, nPed }; }""")
        vp["targetRing"] = ring2
        chk(f"{tag}-C6. 첫판 타깃 노란 원 0 (targetFlash 중 r+7.5~10.5 고리 밴드 평균휘도<110 · 밝은 픽셀≤15/270 = 파티클뿐)", ring2["avgL"] < 110 and ring2["nBright"] <= 15, ring2)
        # 상단 칩 3 + "+N" / ACTIVE CHALLENGE 2 + "+N개 진행 중"
        chip = pg.evaluate("""() => { const r = PinballApp.getRun();
            ['N01','N02','N03','N04','N05'].forEach(id => PinballEffects.addEffect(r.effects, id));
            PinballEffects.resetForGame(r); return r.effects.owned.length; }""")
        pg.wait_for_timeout(320)
        chipt = pg.evaluate("""() => { const box = document.getElementById('effectChips');
            const chips = box.querySelectorAll('.chip').length; const more = box.querySelector('.chipMore');
            const ox = box.scrollWidth > box.clientWidth + 1;
            return { chips, more: more ? more.textContent : null, overflow: ox, owned: PinballApp.getRun().effects.owned.length }; }""")
        vp["chips"] = chipt
        chk(f"{tag}-C7. 상단 보유 칩 최대 3개 + '+N' 축약 · 가로 스크롤/잘림 없음", chipt["chips"] == 3 and chipt["more"] == "+2" and not chipt["overflow"], chipt)
        ch = pg.evaluate("""() => { const c = document.getElementById('chCard'); const rows = [document.getElementById('chItem0'), document.getElementById('chItemB')];
            return { more: document.getElementById('chMore').textContent, vis: rows.map(e => e.style.visibility), state: c.getAttribute('data-state') }; }""")
        vp["challenge"] = ch
        chk(f"{tag}-C8. ACTIVE CHALLENGE: 상세 2행 + 우측 상단 '+3개 진행 중' 배지", ch["more"] == "+3개 진행 중" and ch["vis"][0] == "visible" and ch["vis"][1] == "visible", ch)
        pg.wait_for_timeout(700)
        if shots and VH == 844:
            pg.evaluate("() => PinballApp.dev.placeBall(214, 286, -70, 300)"); pg.wait_for_timeout(140)
            pg.screenshot(path=OUT + f"/_play_multi_{tag}.png")

    # 클리어 → 보상
    pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: Math.round(r.goal*0.62), effect: Math.round(r.goal*0.28), synergy: r.goal - Math.round(r.goal*0.62) - Math.round(r.goal*0.28)}; PinballApp.dev.forceClear(); }")
    wait_phase(pg, "clear")
    fit = pg.evaluate(FIT_JS, {"scene": "scClear", "btns": ["btnClearNext"]}); vp["fitClear"] = fit
    chk(f"{tag}-D1. 클리어: contain fit · 하단 '다음 → 조합 카드 선택' 잘림 0", fit["ok"] and "조합 카드" in pg.evaluate("() => document.getElementById('btnClearNext').textContent"), fit)
    pg.click("#btnClearNext"); wait_phase(pg, "reward")
    rv = pg.evaluate("""() => { const cards = Array.from(document.querySelectorAll('#rewardEffectBody .card'));
        const main = cards[0] && cards[0].querySelector('.cMain');
        const cm = main ? main.getBoundingClientRect() : null, cr = cards[0] ? cards[0].getBoundingClientRect() : null;
        const cvs = document.querySelectorAll('#rewardEffectBody canvas.miniCv').length;
        const title = document.getElementById('rewardEffectTitle').textContent;
        let imgOk = 0; try { imgOk = PinballMiniCards.sheetState(); } catch (e) {}
        return { n: cards.length, title, cvs, sheet: imgOk,
          centerDelta: (cm && cr) ? Math.round(((cm.top + cm.bottom)/2) - ((cr.top + cr.bottom)/2)) : null,
          lastBottom: cards.length ? Math.round(cards[cards.length-1].getBoundingClientRect().bottom) : null,
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }; }""")
    vp["reward"] = rv
    chk(f"{tag}-E1. 조합 카드 3장 · 세로 중앙 정렬(±6px) · 제목에 '이펙트' 없음 · 시트 ready · 가로 넘침 0",
        rv["n"] == 3 and rv["cvs"] == 3 and abs(rv["centerDelta"]) <= 6 and ("이펙트" not in rv["title"]) and rv["sheet"] == "ready" and not rv["overflowX"], rv)
    if shots and VH == 844:
        pg.wait_for_timeout(350); pg.screenshot(path=OUT + "/06-reward-3cards.png"); rep["shots"].append("06-reward-3cards.png")
    pg.click("#rewardEffectBody .card"); wait_phase(pg, "map")
    st = pg.evaluate(STATE_JS); vp["map1"] = st
    chk(f"{tag}-E2. 카드 선택 → 지도 · seg 1 · 보유 6", st["seg"] == 1 and st["owned"] == 6, {"seg": st["seg"], "owned": st["owned"]})

    # 루프: 상점/이벤트/보스
    seen = {"shop": False, "event": False, "boss": False}
    guard = 0
    while guard < 24 and not all(seen.values()):
        guard += 1
        ph = pg.evaluate("() => PinballApp.getRun().phase")
        if ph == "map":
            st = pg.evaluate(STATE_JS)
            if st["seg"] >= 5: pg.click('#mapChoices [data-pick="boss"]'); wait_phase(pg, "playing")
            else:
                want = []
                if not seen["shop"]: want.append("shop")
                if not seen["event"]: want.append("event")
                want += ["elite", "normal"]
                pick_on_map(pg, want)
            continue
        if ph == "playing":
            st = pg.evaluate(STATE_JS)
            if st["stageKind"] == "boss" and not seen["boss"]:
                seen["boss"] = True; vp["boss"] = st
                bh = pg.evaluate("""() => { const hp = document.getElementById('objRow').getBoundingClientRect(), sr = document.getElementById('scoreRow').getBoundingClientRect();
                    const hs = document.getElementById('hud'); return { scoreInHud: sr.top >= hp.bottom - 1, hpB: Math.round(hp.bottom), srT: Math.round(sr.top), srInHud: document.getElementById('scoreRow').parentNode.id, bossAttr: hs.getAttribute('data-boss') }; }""")
                vp["bossHud"] = bh
                chk(f"{tag}-F1. 보스전: 게임인덱스 4 · boss 뷰 · HP 바 줄과 점수 줄 분리(#hud)", st["gameIndex"] == 4 and st["viewRange"] == "boss" and bh["scoreInHud"] and bh["bossAttr"] == "1", {"st": st["gameIndex"], "bh": bh})
                hp0 = st["bossHp"]
                pg.evaluate("() => { PinballApp.dev.placeBall(199.7, 360, 0, -700); }"); pg.wait_for_timeout(900)
                hp1 = pg.evaluate("() => PinballApp.getRun().bossHp")
                chk(f"{tag}-F2. 보스 약점 타격 → HP 감소", hp1 < hp0, {"hp0": hp0, "hp1": hp1})
                if shots and VH == 844:
                    pg.evaluate("() => { PinballApp.dev.placeBall(199.7, 330, 0, -560); }"); pg.wait_for_timeout(110)
                    pg.screenshot(path=OUT + "/05-boss-battle.png"); rep["shots"].append("05-boss-battle.png")
                pg.evaluate("() => PinballApp.dev.forceClear()"); wait_phase(pg, "clear")
                pg.click("#btnClearNext"); pg.wait_for_timeout(320)
                stn = pg.evaluate(STATE_JS)
                exp = "map" if stn["phaseNo"] == 2 else "victory"
                chk(f"{tag}-F3. 보스 클리어 → 다음 Phase 지도(또는 승리)", stn["phase"] == exp, {"phase": stn["phase"], "phaseNo": stn["phaseNo"]})
                continue
            pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: r.goal, effect: 0, synergy: 0}; PinballApp.dev.forceClear(); }")
            wait_phase(pg, "clear"); pg.click("#btnClearNext"); wait_phase(pg, "reward"); pg.click("#rewardEffectBody .card"); wait_phase(pg, "map"); continue
        if ph == "clear": pg.click("#btnClearNext"); pg.wait_for_timeout(300); continue
        if ph == "reward": pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(300); continue
        if ph == "shop":
            seen["shop"] = True
            pg.evaluate("() => PinballApp.dev.setCurrency(40)"); pg.wait_for_timeout(200)
            fit = pg.evaluate(FIT_JS, {"scene": "scShop", "btns": ["shopLeave"]}); vp["fitShop"] = fit
            note = pg.evaluate("() => document.getElementById('shopNote').textContent")
            slots = pg.evaluate("""() => { const s = Array.from(document.querySelectorAll('.shopSlot')).map(e => { const r = e.getBoundingClientRect(); return {t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height)}; });
                const lv = document.getElementById('shopLeave').getBoundingClientRect();
                return { s, leaveTop: Math.round(lv.top), gap: Math.round(lv.top - Math.max.apply(null, s.map(x => x.b))) }; }""")
            vp["shop"] = {"fit": fit, "note": note, "slots": slots}
            chk(f"{tag}-G1. 상점: 2×2 4장 압축(h≤180) · 버튼과 겹침 0 · '산 물건은 즉시 적용' · 하단 패딩 잘림 0",
                fit["ok"] and note == "산 물건은 즉시 적용" and len(slots["s"]) == 4 and max(x["h"] for x in slots["s"]) <= 180 and slots["gap"] >= 20, {"fit": fit, "note": note, "slots": slots})
            before = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length})")
            pg.click('#shopSlots [data-buy="0"]'); pg.wait_for_timeout(260)
            mid = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length})")
            chk(f"{tag}-G2. 상점 구매 동작", mid["owned"] == before["owned"] + 1 and mid["cur"] < before["cur"], {"b": before, "m": mid})
            if shots and VH == 650:
                pg.wait_for_timeout(250); pg.screenshot(path=OUT + "/02-shop-compact.png"); rep["shots"].append("02-shop-compact.png")
            pg.click("#shopLeave"); wait_phase(pg, "map"); continue
        if ph == "event":
            seen["event"] = True
            fit = pg.evaluate(FIT_JS, {"scene": "scEvent", "btns": []}); vp["fitEvent"] = fit
            ev = pg.evaluate("""() => { const sub = document.getElementById('evSub').textContent; const art = document.getElementById('evArt');
                return { id: PinballApp.getRun().event.id, sub, hasIcon: !!art.querySelector('.evIcon'), name: (art.querySelector('.evName')||{}).textContent, en: (art.querySelector('.evEn')||{}).textContent }; }""")
            vp["event"] = {"fit": fit, "ev": ev}
            chk(f"{tag}-H1. 이벤트: 상단 표기 'PHASE n · k / 6' · 꽃 아이콘 제거 · 명판 겹침 0 · fit",
                fit["ok"] and ev["sub"].count("+1") == 0 and ev["hasIcon"] is False and ("/ 6" in ev["sub"]), {"fit": fit, "ev": ev})
            if shots and VH == 844:
                pg.wait_for_timeout(200); pg.screenshot(path=OUT + "/04-event-clean.png"); rep["shots"].append("04-event-clean.png")
            pg.click('#evChoices [data-choice="0"]'); pg.wait_for_timeout(380)
            if pg.evaluate("() => PinballApp.getRun().phase") == "reward":
                pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(380)
            pg.click("#btnEvContinue"); wait_phase(pg, "map"); continue
        break
    chk(f"{tag}-I1. 전 화면 순회: 상점·이벤트·보스 방문", all(seen.values()), seen)

    if shots and VH == 844:
        pg.evaluate("""() => { const r = PinballApp.getRun(); r.phaseNo = 2; r.seg = 2; r.currency = 17; r.route = PinballV2Data.generateRoute(r.rng, 2); r.phase = 'map'; }""")
        pg.wait_for_timeout(350); pg.screenshot(path=OUT + "/03-phase-map.png"); rep["shots"].append("03-phase-map.png")
        # stage2 (painted labels) play shot
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); PinballApp.dev.placeBall(214, 286, -70, 300); }"); pg.wait_for_timeout(420)
        pg.screenshot(path=OUT + "/_stage2_play.png"); rep["shots"].append("_stage2_play.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phase = 'map'; }"); pg.wait_for_timeout(100)

    if do_bench:
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(400)
        d_res = pg.evaluate("""() => new Promise(resolve => {
          PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
            resolve({ cond: res.cond, samples: res.samples, avgRafHz: res.avgRafHz, intervalMs: res.intervalMs, pruMs: res.pruMs, over: res.over });
          }); })""")
        vp["benchD"] = d_res; rep["bench"]["D30_" + tag] = d_res
        rmax = d_res["pruMs"]["R"]["max"] if d_res.get("pruMs") else None
        chk(f"{tag}-K1. bench D 30초: 표본≥900 · R max 기록", d_res["samples"] >= 900 and rmax is not None, {"samples": d_res["samples"], "R": d_res.get("pruMs", {}).get("R"), "P": d_res.get("pruMs", {}).get("P"), "over": d_res["over"]})
        pg.evaluate("() => PinballBench.close()"); pg.wait_for_timeout(200)

    bad_net = {k: v for k, v in nets.items() if v != 200}
    need = ["art_ball.webp", "art_flipper.webp", "bg_boss.webp", "bg_stage1.webp", "s_title.webp", "s_event.webp", "s_shop.webp", "starfall-miniloop17.webp"]
    missing = [n for n in need if n not in nets]
    vp["net"] = {"count": len(nets), "bad": bad_net}
    chk(f"{tag}-L1. 에셋 전부 200 OK (요청 {len(nets)}개, webp) · 필수 누락 0", not bad_net and not missing, {"bad": bad_net, "missing": missing})
    chk(f"{tag}-L2. 콘솔 error 0 · 페이지 에러 0", len(errs) == 0, errs[:5])
    vp["errors"] = errs[:5]
    ctx.close()
    return vp

with sync_playwright() as p:
    b = p.chromium.launch()
    run_viewport(b, 650, do_bench=False, shots=True)
    run_viewport(b, 712, do_bench=False, shots=False)
    run_viewport(b, 844, do_bench=True, shots=True)
    b.close()
rep["fails"] = fails
with open(OUT + "/results_pw_v21.json", "w") as f: json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v21 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", rep["shots"])
