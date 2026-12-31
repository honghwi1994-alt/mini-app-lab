# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.1 — Playwright 검증 (390×650 피클 크롬 모의 / 390×712 / 390×844@2x)
   v2.1.0 스위트 + v2.1.1 신규: 원본 비율(contain·왜곡 0·거울 여백 제거 #0C1522·1px 금선) · 범퍼 원형 비율 실측 ·
   타겟 간격(clear gap ≥ 24) · 상점 미니루프 contain(object-fit·캔버스 비율) · 4장 스샷 · bench D 30초 R max
"""
import json, os, threading, http.server, functools
from playwright.sync_api import sync_playwright
_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8822), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8822/index.html"
OUT = "/workspace/tmp/starfall-v211"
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
    ww: +v.ww.toFixed(2),
    view: { scale: +v.scale.toFixed(4), ww: +v.ww.toFixed(2), crop: [+v.crop.x0.toFixed(1), +v.crop.y0.toFixed(1), +v.crop.x1.toFixed(1), +v.crop.y1.toFixed(1)],
            stage: { w: Math.round(st.width), h: Math.round(st.height), top: Math.round(st.top) } },
    table: r.world ? { worldW: +(r.world.table.worldW||0).toFixed(2), sx: r.world.table.sx || 1,
             targets: r.world.table.targets.filter(t => (t.kind||'target') === 'target').map(t => ({ n: t.num, x: +t.x.toFixed(1), y: t.y, r: t.r })) } : null,
    canvasRatio: +((c.width / Math.max(1, st.width)) / (c.height / Math.max(1, st.height))).toFixed(4),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    cur: r.currency, owned: r.effects.owned.length, starDust: r.starDust || 0 }; }"""

FIT_JS = """(arg) => {
  const sc = document.getElementById(arg.scene); if (!sc || sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
  const vw = window.innerWidth, vh = window.innerHeight; const bad = [];
  const box = sc.querySelector('.sceneBox'); const br = box.getBoundingClientRect();
  if (br.top < -1 || br.bottom > vh + 1 || br.left < -1 || br.right > vw + 1) bad.push({box:[Math.round(br.left), Math.round(br.top), Math.round(br.right), Math.round(br.bottom)]});
  sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    if (r.left < -3 || r.right > vw + 3 || r.top < -2 || r.bottom > vh + 2) bad.push({cls: el.className.slice(0,30), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom)});
  });
  const btns = {};
  (arg.btns || []).forEach(id => { const e = document.getElementById(id); if (!e) return; const r = e.getBoundingClientRect(); btns[id] = {b: Math.round(r.bottom), t: Math.round(r.top), h: Math.round(r.height)}; if (r.bottom > vh - 1 || r.top < 0 || r.height < 20) bad.push({btn:id, t:Math.round(r.top), b:Math.round(r.bottom)}); });
  return {ok: bad.length === 0, bad: bad.slice(0, 6), vw, vh, btns}; }"""

# v2.1.1 뷰/배경 검증: contain 왜곡 0 · 거울 여백 없음(#0C1522) · 월드 경계 프레임선 · 범퍼 원형 비율 · 타겟 간격
VIEW_JS = """() => { const R = PinballApp.renderer, v = R.view, run = PinballApp.getRun(), w = run.world, tbl = w.table;
  const st = document.getElementById('stage').getBoundingClientRect();
  const bc = R.bgCanvas, bctx = bc.getContext('2d');
  const dpr = v.dpr, sc = v.scale, ww = v.ww;
  const range = (R._viewRange === 'boss') ? [65, 775] : [4, 800];
  const ch = range[1] - range[0];
  const expScale = Math.min(st.height / ch, st.width / ww);
  // 월드→bgCanvas 픽셀 좌표
  function toPx(wx, wy) { return [Math.round((wx * sc + v.ox) * dpr), Math.round(((wy - v.crop.y0) * sc) * dpr)]; }
  // 1) 레터박스 색: 월드 바깥(캔버스 가장자리)과 월드 안쪽 배경색 비교
  const px = (x, y) => Array.from(bctx.getImageData(Math.max(0,Math.min(bc.width-1,x)), Math.max(0,Math.min(bc.height-1,y)), 1, 1).data);
  const worldX0 = v.crop.x0 < 0 ? toPx(0, 100)[0] : null;     // 월드 왼쪽 경계 px
  const worldX1 = v.crop.x1 > ww ? toPx(ww, 100)[0] : null;   // 월드 오른쪽 경계 px
  const out = { ww: +ww.toFixed(2), scaleExp: +expScale.toFixed(4), scale: +sc.toFixed(4),
                crop: [+v.crop.x0.toFixed(1), +v.crop.y0.toFixed(1), +v.crop.x1.toFixed(1), +v.crop.y1.toFixed(1)],
                stage: {w: Math.round(st.width), h: Math.round(st.height)}, bgSize: [bc.width, bc.height] };
  // 레터박스 픽셀 (월드 밖 영역 안쪽 깊숙이)
  const LB = [12, 21, 34];
  let lbChecks = [], lbOk = true;
  if (worldX0 !== null) { for (const y of [40, 120, 200, 300]) { const p = px(6, Math.round(y * dpr / 2)); lbChecks.push(p); if (Math.abs(p[0]-12)>1 || Math.abs(p[1]-21)>1 || Math.abs(p[2]-34)>1) lbOk = false; } }
  if (worldX1 !== null) { for (const y of [40, 120, 200, 300]) { const p = px(bc.width - 7, Math.round(y * dpr / 2)); lbChecks.push(p); if (Math.abs(p[0]-12)>1 || Math.abs(p[1]-21)>1 || Math.abs(p[2]-34)>1) lbOk = false; } }
  const bgImg = R.bgImgs[(R.stage || 1) - 1];
  out.imgNat = bgImg ? [bgImg.naturalWidth, bgImg.naturalHeight] : null;
  out.imgRatio = bgImg ? +(bgImg.naturalWidth / bgImg.naturalHeight).toFixed(5) : 0;
  out.worldRatio = +(ww / 800).toFixed(5);
  out.ratioDiff = +(Math.abs(out.imgRatio - ww / 800)).toFixed(5);
  out.letterboxSide = (worldX0 !== null) || (worldX1 !== null);
  out.lbOk = lbOk; out.lbSample = lbChecks.slice(0, 4);
  // 거울 여백 제거 확인: 월드 왼쪽 경계 바로 밖 8px 열이 레터박스 단색인지 (거울이면 밝은 아트 조각이 나온다)
  if (worldX0 !== null) {
    let bright = 0, n = 0;
    for (let y = 20; y < bc.height - 20; y += 7) { const p = px(worldX0 - 4, y); n++; if (p[0] > 60 || p[1] > 60 || p[2] > 60) bright++; }
    out.leftStripBright = { bright, n };
  }
  if (worldX1 !== null) {
    let bright = 0, n = 0;
    for (let y = 20; y < bc.height - 20; y += 7) { const p = px(worldX1 + 4, y); n++; if (p[0] > 60 || p[1] > 60 || p[2] > 60) bright++; }
    out.rightStripBright = { bright, n };
  }
  // 2) 범퍼 원형 비율 — bgCanvas 방사형(ray) 실측: 가로(좌우 평균) ÷ 세로(위쪽 평균)
  //    아래쪽은 핍·라벨이 있어 제외. v2.1.0(가로 압축 bg) ≈0.82~0.88 → v2.1.1 ≈1.00.
  out.bumpers = [];
  function Lw(wx, wy) {
    const x = Math.round((wx * sc + v.ox) * dpr), y = Math.round(((wy - v.crop.y0) * sc) * dpr);
    if (x < 0 || y < 0 || x >= bc.width || y >= bc.height) return 0;
    const d = bctx.getImageData(x, y, 1, 1).data; return 0.3*d[0] + 0.59*d[1] + 0.11*d[2];
  }
  for (const b of tbl.bumpers) {
    const rays = {};
    for (let a = 0; a < 360; a += 5) {
      let last = 0;
      for (let t = 0; t < b.r * 1.8; t += 0.25) {
        if (Lw(b.x + Math.cos(a*Math.PI/180) * t, b.y + Math.sin(a*Math.PI/180) * t) > 70) last = t;
      }
      rays[a] = last;
    }
    const avg = (list) => list.reduce((s, a) => s + rays[a], 0) / list.length;
    const rR = avg([345,350,355,0,5,10,15]), rL = avg([165,170,175,180,185,190,195]), rU = avg([255,260,265,270,275,280,285]);
    out.bumpers.push({ id: b.id, rR: +rR.toFixed(1), rL: +rL.toFixed(1), rU: +rU.toFixed(1), ratio: +((rR + rL) / (2 * rU)).toFixed(3), r: b.r });
  }
  // 3) 타겟 간격(월드) — clear gap = spacing - 2r
  var tg = tbl.targets.filter(t => (t.kind||'target') === 'target');
  out.targetGaps = [];
  for (var i = 1; i < tg.length; i++) out.targetGaps.push({ i: i-1, spacing: +(tg[i].x - tg[i-1].x).toFixed(1), gap: +(tg[i].x - tg[i-1].x - 2*tg[i].r).toFixed(1) });
  out.ballR = PinballPhysics.BALL_R;
  // 4) 월드 경계 1px 금선 존재 확인 (월드 왼쪽 경계 열 부근에 금색 픽셀)
  if (worldX0 !== null) {
    let gold = 0;
    for (let y = 30; y < bc.height - 30; y += 5) { for (let dx = -1; dx <= 1; dx++) { const p = px(worldX0 + dx, y); if (p[0] > 140 && p[1] > 110 && p[2] < 160 && (p[0] - p[2]) > 30) { gold++; break; } } }
    out.frameGoldLeft = gold;
  }
  if (worldX1 !== null) {
    let gold = 0;
    for (let y = 30; y < bc.height - 30; y += 5) { for (let dx = -1; dx <= 1; dx++) { const p = px(worldX1 + dx, y); if (p[0] > 140 && p[1] > 110 && p[2] < 160 && (p[0] - p[2]) > 30) { gold++; break; } } }
    out.frameGoldRight = gold;
  }
  return out; }"""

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
        if r.url.startswith("http://127.0.0.1:8822/") and not u.startswith("favicon"): nets[u] = r.status
    pg.on("response", on_resp)
    pg.on("requestfailed", lambda r: errs.append("requestfailed: " + r.url))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(1300)
    st = pg.evaluate(STATE_JS); vp["boot"] = st
    chk(f"{tag}-A1. 부팅: phase title · 아트 23/23 · 배경 4장 · 에러 0", st["phase"] == "title" and st["art"]["loaded"] == 23 and st["art"]["total"] == 23 and all(st["bgImgs"]), {"phase": st["phase"], "art": st["art"], "bg": st["bgImgs"]})
    fit = pg.evaluate(FIT_JS, {"scene": "scTitle", "btns": ["btnPlay", "btnContinue", "btnRecords"]}); vp["fitTitle"] = fit
    chk(f"{tag}-A2. 타이틀: contain fit · 하단 버튼 잘림 0 · 가로 넘침 0", fit["ok"] and not st["overflowX"], fit)
    if shots: pg.screenshot(path=OUT + f"/_title_{tag}.png")

    pg.click("#btnPlay"); wait_phase(pg, "map")
    st = pg.evaluate(STATE_JS); vp["map0"] = st
    fit = pg.evaluate(FIT_JS, {"scene": "scMap", "btns": []}); vp["fitMap"] = fit
    chk(f"{tag}-B1. 경로 지도: contain fit · 400×800 전체 가시 · 하단 선택지 잘림 0", fit["ok"] and not st["overflowX"], fit)
    flat = pg.evaluate("() => PinballApp.getRun().route.rows.map(r => r.map(c => c.type)).flat()")
    term = pg.evaluate("() => ({ noEff: document.getElementById('scMap').textContent.indexOf('이펙트') < 0, desc: PinballV2Data.NODE_META.normal.desc })")
    chk(f"{tag}-B2. 지도: 상점/이벤트 최소 1회 · 화면 '이펙트' 0건 · 일반 게임 desc '조합 카드'",
        "shop" in flat and "event" in flat and term["noEff"] and "조합 카드" in term["desc"], {"flat": flat, "term": term})
    if shots and VH >= 712: pg.screenshot(path=OUT + f"/_map_{tag}.png")

    sel = pick_on_map(pg, ["normal", "elite", "event", "shop"])
    if sel["type"] in ("normal", "elite", "event", "shop"):
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballApp.dev.startNode('normal'); }")
        wait_phase(pg, "playing")
        pg.wait_for_timeout(200)
        st = pg.evaluate(STATE_JS); vp["play1"] = st
        chk(f"{tag}-C1. 첫판(stage1 normal): 조합 0 · MAX_DPR 1.5 · pixelated · perfHud OFF · canvas 비율 1.00",
            st["owned"] == 0 and st["stageKind"] == "normal" and st["gameIndex"] == 1 and st["maxDpr"] == 1.5 and st["smoothing"] is False and st["css"] in ("pixelated", "crisp-edges") and st["perfOn"] is False and abs(st["canvasRatio"] - 1.0) < 0.002, {"owned": st["owned"], "kind": st["stageKind"], "css": st["css"], "ratio": st["canvasRatio"]})
        # v2.1.1 뷰/배경/원형/간격 실측
        vj = pg.evaluate(VIEW_JS); vp["viewCheck"] = vj
        chk(f"{tag}-C1a. contain 등비(왜곡 0): scale = min(h/ch, w/ww) · bg 이미지 비율 = 월드 비율(오차≤0.002) · ww={st['ww']}",
            abs(vj["scale"] - vj["scaleExp"]) <= 0.0006 and abs(vj["ww"] - st["table"]["worldW"]) < 0.05 and vj["ratioDiff"] <= 0.002,
            {"scale": vj["scale"], "scaleExp": vj["scaleExp"], "img": vj["imgNat"], "imgRatio": vj["imgRatio"], "worldRatio": vj["worldRatio"], "ratioDiff": vj["ratioDiff"], "ww": vj["ww"]})
        lb_ok = vj["lbOk"]
        strip_ok = True
        for key in ("leftStripBright", "rightStripBright"):
            if key in vj: strip_ok = strip_ok and (vj[key]["bright"] == 0)
        chk(f"{tag}-C1b. 레터박스 단색 #0C1522 · 거울 여백 0 (월드 밖 밝은 아트 픽셀 0) · 1px 금 프레임선",
            lb_ok and strip_ok and (vj.get("frameGoldLeft", 1) > 0) and (vj.get("frameGoldRight", 1) > 0),
            {"lbOk": lb_ok, "lbSample": vj["lbSample"], "left": vj.get("leftStripBright"), "right": vj.get("rightStripBright"), "goldL": vj.get("frameGoldLeft"), "goldR": vj.get("frameGoldRight"), "crop": vj["crop"]})
        chk(f"{tag}-C1c. 범퍼 A/B/C 방사형 원형 비율 1.00 (±0.14, v2.1.0 0.82~0.88 → 복원)",
            all(abs(x["ratio"] - 1.0) <= 0.14 for x in vj["bumpers"]), vj["bumpers"])
        gaps = vj["targetGaps"]; need = 2 * vj["ballR"] + 4
        chk(f"{tag}-C1d. 타겟 1↔2·2↔3 clear gap ≥ {need} world (2·BALL_R+4)",
            all(g["gap"] >= need for g in gaps), {"gaps": gaps, "targets": st["table"]["targets"]})
        rst = pg.evaluate("""() => { const r = PinballApp.getRun(), o = PinballEffects.getObjective(r), b = r.effects.buf;
            return { n02Ready: !!b.n02Ready, bounty: b.bountyTargetId, lockB: Object.keys(o.targets.bumpers).length, lockT: Object.keys(o.targets.targets).length,
                     targetFlash: Object.keys(PinballApp.renderer.targetFlash||{}).length, everLaunched: !!r.world.everLaunched, laneBall: !!PinballPhysics.getLaneBall(r.world) }; }""")
        vp["firstRunState"] = rst
        chk(f"{tag}-C2. 첫판: n02Ready false · bounty null · TARGET LOCK 0 · 미발사(힌트 표시 조건)", (not rst["n02Ready"]) and rst["bounty"] is None and rst["lockB"] == 0 and rst["lockT"] == 0 and rst["laneBall"] and not rst["everLaunched"], rst)
        chk(f"{tag}-C3. 플레이 진입 시 상단 배너 잔상 0", pg.evaluate("() => !document.getElementById('banner').classList.contains('show')"))
        if shots and VH == 650:
            pg.wait_for_timeout(150)
            pg.screenshot(path=OUT + "/01-stage1-ios-650.png"); rep["shots"].append("01-stage1-ios-650.png")
            hint_before = pg.evaluate("() => { const w = PinballApp.getRun().world; return !w.everLaunched; }")
            pg.evaluate("() => { PinballApp.modules.G.launch(PinballApp.getRun(), 900); }")
            pg.wait_for_timeout(120)
            hint_after = pg.evaluate("() => !!PinballApp.getRun().world.everLaunched")
            chk("650-C4. '길게 눌러 발사' 힌트: 첫 발사 전 true → 발사 후 숨김(everLaunched)", hint_before and hint_after, {"before": hint_before, "after": hint_after})
            # v2.1.1: 1↔2 틈으로 직선 공이 지나가는 장면 (스샷 보조)
            pg.evaluate("() => { const r = PinballApp.getRun(); const t = r.world.table.targets; PinballApp.dev.placeBall((t[0].x + t[1].x) / 2, t[0].y + 4, 0, 420); }")
            pg.wait_for_timeout(60)
        if shots and VH == 844:
            pg.wait_for_timeout(150)
            pg.screenshot(path=OUT + "/02-stage1-844.png"); rep["shots"].append("02-stage1-844.png")
        circ = vj["bumpers"]
        ring = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
            const t = w.table.targets.find(t => t.kind === 'target');
            const res = { flashBefore: Object.keys(R.targetFlash||{}).length };
            PinballApp.dev.placeBall(t.x, t.y - t.r - 3, 0, 200); return res; }""")
        pg.wait_for_timeout(70)
        pg.evaluate("() => { const t = PinballApp.getRun().world.table.targets[0]; PinballApp.dev.placeBall(t.x - 70, 300, 0, 0); }")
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
        pg.wait_for_timeout(400)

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
    pg.click("#rewardEffectBody .card"); wait_phase(pg, "map")
    st = pg.evaluate(STATE_JS); vp["map1"] = st
    chk(f"{tag}-E2. 카드 선택 → 지도 · seg 1 · 보유 6", st["seg"] == 1 and st["owned"] == 6, {"seg": st["seg"], "owned": st["owned"]})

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
                vj = pg.evaluate(VIEW_JS); vp["bossView"] = vj
                chk(f"{tag}-F0. 보스전 비율/여백: contain 등비 · bg 비율=월드 비율 · 레터박스 #0C1522 · 거울 0",
                    abs(vj["scale"] - vj["scaleExp"]) <= 0.0006 and vj["ratioDiff"] <= 0.002 and vj["lbOk"] and (vj.get("leftStripBright", {"bright": 0})["bright"] == 0) and (vj.get("rightStripBright", {"bright": 0})["bright"] == 0),
                    {"scale": vj["scale"], "scaleExp": vj["scaleExp"], "ratioDiff": vj["ratioDiff"], "img": vj["imgNat"], "lbOk": vj["lbOk"], "lb": vj["lbSample"], "bumpers": vj["bumpers"], "gaps": vj["targetGaps"]})
                bh = pg.evaluate("""() => { const hp = document.getElementById('objRow').getBoundingClientRect(), sr = document.getElementById('scoreRow').getBoundingClientRect();
                    const hs = document.getElementById('hud'); return { scoreInHud: sr.top >= hp.bottom - 1, hpB: Math.round(hp.bottom), srT: Math.round(sr.top), srInHud: document.getElementById('scoreRow').parentNode.id, bossAttr: hs.getAttribute('data-boss') }; }""")
                vp["bossHud"] = bh
                chk(f"{tag}-F1. 보스전: 게임인덱스 4 · boss 뷰 · HP 바 줄과 점수 줄 분리(#hud)", st["gameIndex"] == 4 and st["viewRange"] == "boss" and bh["scoreInHud"] and bh["bossAttr"] == "1", {"st": st["gameIndex"], "bh": bh})
                hp0 = st["bossHp"]
                pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 70, 0, -700); }"); pg.wait_for_timeout(900)
                hp1 = pg.evaluate("() => PinballApp.getRun().bossHp")
                chk(f"{tag}-F2. 보스 약점 타격 → HP 감소", hp1 < hp0, {"hp0": hp0, "hp1": hp1})
                if shots and VH == 844:
                    pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 40, 0, -560); }"); pg.wait_for_timeout(110)
                    pg.screenshot(path=OUT + "/03-boss-battle.png"); rep["shots"].append("03-boss-battle.png")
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
            pg.evaluate("() => PinballApp.dev.setCurrency(40)"); pg.wait_for_timeout(260)
            fit = pg.evaluate(FIT_JS, {"scene": "scShop", "btns": ["shopLeave"]}); vp["fitShop"] = fit
            note = pg.evaluate("() => document.getElementById('shopNote').textContent")
            slots = pg.evaluate("""() => { const s = Array.from(document.querySelectorAll('.shopSlot')).map(e => { const r = e.getBoundingClientRect(); return {t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height)}; });
                const lv = document.getElementById('shopLeave').getBoundingClientRect();
                return { s, leaveTop: Math.round(lv.top), gap: Math.round(lv.top - Math.max.apply(null, s.map(x => x.b))) }; }""")
            thumb = pg.evaluate("""() => { const cvs = Array.from(document.querySelectorAll('.shopSlot .sArt canvas.miniCv'));
                const a = cvs.map(cv => { const r = cv.getBoundingClientRect(); const cs = getComputedStyle(cv);
                  return { cw: cv.width, ch: cv.height, cssW: Math.round(r.width), cssH: Math.round(r.height), cssAspect: +(r.width/r.height).toFixed(3), pxAspect: +(cv.width/cv.height).toFixed(3), fit: cs.objectFit, oy: cs.objectPosition }; });
                return { n: a.length, a }; }""")
            vp["shop"] = {"fit": fit, "note": note, "slots": slots, "thumb": thumb}
            th_ok = thumb["n"] >= 2 and all(t["fit"] == "contain" and abs(t["pxAspect"] - t["cssAspect"]) / t["cssAspect"] <= 0.03 for t in thumb["a"])
            chk(f"{tag}-G1. 상점: 2×2 4장 압축(h≤180) · 버튼과 겹침 0 · '산 물건은 즉시 적용' · 하단 패딩 잘림 0",
                fit["ok"] and note == "산 물건은 즉시 적용" and len(slots["s"]) == 4 and max(x["h"] for x in slots["s"]) <= 180 and slots["gap"] >= 20, {"fit": fit, "note": note, "slots": slots})
            chk(f"{tag}-G1b. 상점 미니루프 썸네일 contain (object-fit contain · 캔버스 픽셀 비율 = CSS 박스 비율, 세로 찌그러짐 0)",
                th_ok, thumb)
            before = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length})")
            pg.click('#shopSlots [data-buy="0"]'); pg.wait_for_timeout(260)
            mid = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length})")
            chk(f"{tag}-G2. 상점 구매 동작", mid["owned"] == before["owned"] + 1 and mid["cur"] < before["cur"], {"b": before, "m": mid})
            if shots and VH == 650:
                pg.wait_for_timeout(250); pg.screenshot(path=OUT + "/04-shop-compact.png"); rep["shots"].append("04-shop-compact.png")
            pg.click("#shopLeave"); wait_phase(pg, "map"); continue
        if ph == "event":
            seen["event"] = True
            fit = pg.evaluate(FIT_JS, {"scene": "scEvent", "btns": []}); vp["fitEvent"] = fit
            ev = pg.evaluate("""() => { const sub = document.getElementById('evSub').textContent; const art = document.getElementById('evArt');
                return { id: PinballApp.getRun().event.id, sub, hasIcon: !!art.querySelector('.evIcon'), name: (art.querySelector('.evName')||{}).textContent, en: (art.querySelector('.evEn')||{}).textContent }; }""")
            vp["event"] = {"fit": fit, "ev": ev}
            chk(f"{tag}-H1. 이벤트: 상단 표기 'PHASE n · k / 6' · 꽃 아이콘 제거 · 명판 겹침 0 · fit",
                fit["ok"] and ev["sub"].count("+1") == 0 and ev["hasIcon"] is False and ("/ 6" in ev["sub"]), {"fit": fit, "ev": ev})
            pg.click('#evChoices [data-choice="0"]'); pg.wait_for_timeout(380)
            if pg.evaluate("() => PinballApp.getRun().phase") == "reward":
                pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(380)
            pg.click("#btnEvContinue"); wait_phase(pg, "map"); continue
        break
    chk(f"{tag}-I1. 전 화면 순회: 상점·이벤트·보스 방문", all(seen.values()), seen)

    if shots and VH == 844:
        pg.evaluate("""() => { const r = PinballApp.getRun(); r.phaseNo = 2; r.seg = 2; r.currency = 17; r.route = PinballV2Data.generateRoute(r.rng, 2); r.phase = 'map'; }""")
        pg.wait_for_timeout(350); pg.screenshot(path=OUT + "/_map2_844.png")
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(420)
        st2 = pg.evaluate(STATE_JS); vp["stage2"] = st2
        vj2 = pg.evaluate(VIEW_JS); vp["stage2View"] = vj2
        chk(f"{tag}-I2. 스테이지2: worldW {st2['table']['worldW']} · contain · bg 비율=월드 비율 · 범퍼 원형(±0.14) · 타겟 gap≥24",
            abs(vj2["scale"] - vj2["scaleExp"]) <= 0.0006 and vj2["ratioDiff"] <= 0.002 and all(abs(x["ratio"] - 1.0) <= 0.14 for x in vj2["bumpers"]) and all(g["gap"] >= 2*vj2["ballR"]+4 for g in vj2["targetGaps"]),
            {"scale": vj2["scale"], "scaleExp": vj2["scaleExp"], "ratioDiff": vj2["ratioDiff"], "img": vj2["imgNat"], "bumpers": vj2["bumpers"], "gaps": vj2["targetGaps"]})
        pg.screenshot(path=OUT + "/_stage2_844.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 3; PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(420)
        st3 = pg.evaluate(STATE_JS); vp["stage3"] = st3
        vj3 = pg.evaluate(VIEW_JS); vp["stage3View"] = vj3
        chk(f"{tag}-I3. 스테이지3: worldW {st3['table']['worldW']} · contain · bg 비율=월드 비율 · 범퍼 원형(±0.14) · 타겟 gap≥24",
            abs(vj3["scale"] - vj3["scaleExp"]) <= 0.0006 and vj3["ratioDiff"] <= 0.002 and all(abs(x["ratio"] - 1.0) <= 0.14 for x in vj3["bumpers"]) and all(g["gap"] >= 2*vj3["ballR"]+4 for g in vj3["targetGaps"]),
            {"scale": vj3["scale"], "scaleExp": vj3["scaleExp"], "ratioDiff": vj3["ratioDiff"], "img": vj3["imgNat"], "bumpers": vj3["bumpers"], "gaps": vj3["targetGaps"]})
        pg.screenshot(path=OUT + "/_stage3_844.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phase = 'map'; }"); pg.wait_for_timeout(120)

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
with open(OUT + "/results_pw_v211.json", "w") as f: json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v211 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", rep["shots"])
