# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.2 — Playwright 검증 (390×650 피클 크롬 모의 / 390×712 / 390×844@2x)
   v2.1.0 스위트 + v2.1.1 신규: 원본 비율(contain·왜곡 0·거울 여백 제거 #0C1522·1px 금선) · 범퍼 원형 비율 실측 ·
   타겟 간격(clear gap ≥ 24) · 상점 미니루프 contain(object-fit·캔버스 비율) · 4장 스샷 · bench D 30초 R max
"""
import json, os, threading, http.server, functools
from playwright.sync_api import sync_playwright
_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8824), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8824/index.html"
OUT = "/workspace/tmp/starfall-v212"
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
  // v2.1.2: 좌우 여백 = 배경 밤하늘 톤 그라데이션 + 은은한 별빛 (v2.1.1 단색 #0C1522 박스 대체)
  const lum8 = p => 0.3*p[0] + 0.59*p[1] + 0.11*p[2];
  function sampleStrip(xEdge, dir) {
    // xEdge: 월드 경계 px, dir -1 = 왼쪽 여백(경계→0), +1 = 오른쪽 여백(경계→canvas 끝)
    const xa = Math.max(0, Math.min(bc.width - 1, xEdge + dir * 2));
    const xb = dir < 0 ? 0 : bc.width - 1;
    const width = Math.abs(xb - xa);
    if (width < 6) return null;
    const rows = [Math.round(bc.height*0.12), Math.round(bc.height*0.35), Math.round(bc.height*0.6), Math.round(bc.height*0.85)];
    const inner = [], outer = [];
    let star = 0, n = 0, maxL = 0, sum = 0;
    for (const y of rows) {
      inner.push(lum8(px(xa, y))); outer.push(lum8(px(xb, y)));
      for (let x = Math.min(xa, xb) + 1; x < Math.max(xa, xb); x++) { const p = px(x, y); const l = lum8(p); n++; sum += l; if (l > 70) star++; if (l > maxL) maxL = l; }
    }
    const avg = a => a.reduce((s2, v) => s2 + v, 0) / a.length;
    return { widthPx: width, innerL: +avg(inner).toFixed(1), outerL: +avg(outer).toFixed(1), meanL: +(sum / Math.max(1, n)).toFixed(1), star, n, maxL: +maxL.toFixed(0) };
  }
  if (worldX0 !== null) out.leftStrip = sampleStrip(worldX0, -1);
  if (worldX1 !== null) out.rightStrip = sampleStrip(worldX1, +1);
  const bgImg = R.bgImgs[(R.stage || 1) - 1];
  out.imgNat = bgImg ? [bgImg.naturalWidth, bgImg.naturalHeight] : null;
  out.imgRatio = bgImg ? +(bgImg.naturalWidth / bgImg.naturalHeight).toFixed(5) : 0;
  out.worldRatio = +(ww / 800).toFixed(5);
  out.ratioDiff = +(Math.abs(out.imgRatio - ww / 800)).toFixed(5);
  out.letterboxSide = (worldX0 !== null) || (worldX1 !== null);
  out.lbOk = true; out.lbSample = [out.leftStrip, out.rightStrip].filter(Boolean);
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
    for (let y = 30; y < bc.height - 30; y += 5) { for (let dx = -1; dx <= 1; dx++) { const p = px(worldX0 + dx, y); if (p[0] >= 68 && (p[0] - p[2]) >= 10) { gold++; break; } } }
    out.frameGoldLeft = gold;
  }
  if (worldX1 !== null) {
    let gold = 0;
    for (let y = 30; y < bc.height - 30; y += 5) { for (let dx = -1; dx <= 1; dx++) { const p = px(worldX1 + dx, y); if (p[0] >= 68 && (p[0] - p[2]) >= 10) { gold++; break; } } }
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
        if r.url.startswith("http://127.0.0.1:8824/") and not u.startswith("favicon"): nets[u] = r.status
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
        # v2.1.2: 좌우 여백 = 밤하늘 그라데이션 + 은은한 별빛 (단색 박스 아님) · 거울 아트 0 · 금선 프레임
        strips = [vj.get("leftStrip"), vj.get("rightStrip")]
        strips = [x for x in strips if x]
        grad_ok = all((stp["outerL"] < stp["innerL"]) and stp["innerL"] <= 70 and stp["outerL"] >= 3 for stp in strips)
        star_ok = (len(strips) == 0) or (all(stp["star"] >= (2 if stp["widthPx"] >= 40 else 0) and stp["star"] <= stp["n"] * 0.32 and stp["maxL"] <= 175 for stp in strips) and sum(stp["star"] for stp in strips) >= 2)
        chk(f"{tag}-C1b. 좌우 여백 그라데이션(가장자리 어두움 < 월드 경계 밝음) + 별빛 산포(거울 아트 0) · 1px 금선",
            grad_ok and star_ok and ((vj.get("frameGoldLeft", 1) > 0 and vj.get("frameGoldRight", 1) > 0) if strips else True),
            {"strips": strips, "goldL": vj.get("frameGoldLeft"), "goldR": vj.get("frameGoldRight"), "crop": vj["crop"]})
        chk(f"{tag}-C1c. 범퍼 A/B/C 방사형 원형 비율 1.00 (±0.14, v2.1.0 0.82~0.88 → 복원)",
            all(abs(x["ratio"] - 1.0) <= 0.14 for x in vj["bumpers"]), vj["bumpers"])
        gaps = vj["targetGaps"]; need = 2 * vj["ballR"] + 4
        chk(f"{tag}-C1d. 타겟 1↔2·2↔3 clear gap ≥ {need} world (2·BALL_R+4)",
            all(g["gap"] >= need for g in gaps), {"gaps": gaps, "targets": st["table"]["targets"]})
        # v2.1.2 레이아웃: HUD·하단 카드 슬림화 → 가운데 캔버스 +35~50px
        lay = pg.evaluate("""() => { const hud = document.getElementById('hud').getBoundingClientRect(), bh = document.getElementById('bottomHud').getBoundingClientRect();
            const st2 = document.getElementById('stage').getBoundingClientRect(), cc = document.getElementById('chCard');
            const pause = document.getElementById('btnPause').getBoundingClientRect();
            return { hudH: Math.round(hud.height), botH: Math.round(bh.height), stageH: Math.round(st2.height), stageW: Math.round(st2.width),
                     chScroll: cc.scrollHeight, chClient: cc.clientHeight, pauseH: Math.round(pause.height), pauseW: Math.round(pause.width),
                     chipsH: Math.round(document.getElementById('effectChips').getBoundingClientRect().height) }; }""")
        vp["layout"] = lay
        stage_gain_ok = (523 <= lay["stageH"] <= 548) if VH == 650 else (lay["stageH"] >= VH - 128)
        chk(f"{tag}-C1e. 슬림 레이아웃: 가운데 캔버스 {lay['stageH']}px (650: v2.1.1 488 → +35~50) · HUD {lay['hudH']} · 하단 {lay['botH']} · 카드 내용 잘림 0",
            stage_gain_ok and lay["hudH"] <= 58 and lay["botH"] <= 66 and lay["chScroll"] <= lay["chClient"] + 1 and lay["pauseW"] >= 24 and lay["pauseH"] >= 24 and lay["chipsH"] >= 12,
            lay)
        # v2.1.2: 일반전 기물 좌표 = 배경 스프라이트와 1:1 (보스전 밀도 정렬값)
        pos = pg.evaluate("""() => { const P = PinballPhysics, t = PinballApp.getRun().world.table;
            const bp = t.bumpers.map(b => [b.x, b.y]), tg = t.targets.filter(x => x.kind === 'target').map(x => [x.x, x.y]);
            const near = (a, b) => Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05;
            return { bumpers: bp, targets: tg, okB: bp.every((b, i) => near(b, P.BUMPERS_NEW_XY[1][i])), okT: tg.every((x, i) => Math.abs(x[0] - P.TARGETS_NEW_X[1][i]) < 0.05 && Math.abs(x[1] - P.TARGETS_NEW_Y[1]) < 0.05),
                     halfSpan: +(((bp[1][0] - bp[0][0]) / 2)).toFixed(1), dyAB_C: +((bp[2][1] - bp[0][1])).toFixed(1) }; }""")
        vp["positions"] = pos
        chk(f"{tag}-C1f. Stage1 범퍼·타겟 좌표 = v2.1.2 확정값(배경 1:1) · 반폭 {pos['halfSpan']} · A/B→C {pos['dyAB_C']} (보스 밀도 정렬)",
            pos["okB"] and pos["okT"] and 80 <= pos["halfSpan"] <= 92 and 45 <= pos["dyAB_C"] <= 55, pos)
        # v2.1.2: 레벨 핍 — Lv.1/2/3 구분 (채운 칸 고휘도 vs 빈 칸 차콜 대비)
        pips = pg.evaluate("""() => new Promise(res => {
            const r = PinballApp.getRun(), R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
            const b = r.world.table.bumpers[0]; const bPipDy = b.r + 16.5, sp = 8.4;
            function sample(lv) {
              r.facilityGrowth.bumper.lv = lv;
              return new Promise(res2 => requestAnimationFrame(() => requestAnimationFrame(() => {
                const out = [];
                for (let i = 0; i < 3; i++) {
                  const wx = b.x + (i - 1) * sp, wy = b.y + bPipDy;
                  const cx = Math.round((wx * v.scale + v.ox) * v.dpr), cyy = Math.round(((wy - v.crop.y0) * v.scale) * v.dpr);
                  const d = ctx.getImageData(cx - 3, cyy - 3, 7, 7).data;
                  let bright = 0, minL = 999, maxL = 0;
                  for (let k = 0; k < 49; k++) { const L = 0.3*d[k*4]+0.59*d[k*4+1]+0.11*d[k*4+2]; if (L > 150) bright++; if (L < minL) minL = L; if (L > maxL) maxL = L; }
                  out.push({ bright, minL: Math.round(minL), maxL: Math.round(maxL) });
                }
                res2(out);
              })));
            }
            (async () => {
              const l1 = await sample(1), l2 = await sample(2), l3 = await sample(3); r.facilityGrowth.bumper.lv = 1;
              res({ l1, l2, l3 });
            })();
        })""")
        vp["pips"] = pips
        l1 = pips["l1"]; l2 = pips["l2"]; l3 = pips["l3"]
        chk(f"{tag}-C1g. 레벨 핍 Lv.1/2/3 구분: 7x7 창 밝은 픽셀(휘도>150) 수 Lv.1=[채움,0,0] · Lv.2=[채움,채움,0] · Lv.3=[채움×3] · 받침 어두움(min≤25) 존재",
            l1[0]["bright"] >= 3 and l1[1]["bright"] == 0 and l1[2]["bright"] == 0 and l2[1]["bright"] >= 3 and l2[2]["bright"] == 0 and l3[2]["bright"] >= 3 and l1[0]["minL"] <= 25 and l1[1]["minL"] <= 25,
            pips)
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
            # v2.1.2 VFX: 2단 펄스(하이라이트 0~0.08s → 링 0.08~0.28s) · dt 궤적 잔상 · 연쇄 3층 제한
            pulse = pg.evaluate("""() => new Promise(res => {
                const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer;
                const b = w.table.bumpers[0]; R.pulses.length = 0; R.pulseDrops = 0;
                PinballApp.dev.placeBall(b.x - 2, b.y - b.r - 9, 20, 430);
                const out = { samples: [], hlSeen: false, ringSeen: false, kinds: {} };
                const t0 = performance.now();
                function tick() {
                  const el = performance.now() - t0;
                  for (const p of R.pulses) { out.kinds[p.kind] = true; if (p.age <= 0.08) out.hlSeen = true; if (p.age > 0.08 && p.age < 0.28) out.ringSeen = true; }
                  if (el < 520) requestAnimationFrame(tick);
                  else { out.leftAfter = R.pulses.length; res(out); }
                }
                requestAnimationFrame(tick);
              })""")
            vp["pulse"] = pulse
            chk("650-C9. 피격 2단 펄스: 하이라이트(≤0.08s) → 링(0.08~0.28s) 단계 모두 관측 · 0.52s 뒤 소멸",
                pulse["hlSeen"] and pulse["ringSeen"] and pulse["leftAfter"] == 0 and pulse.get("kinds", {}).get("bumper") is True, pulse)
            cap = pg.evaluate("""() => { const R = PinballApp.renderer; R.pulses.length = 0; R.pulseDrops = 0;
                for (let i = 0; i < 6; i++) R.pushPulse(i === 2 ? 'boss' : 'bumper', 150 + i * 20, 300, 30, 1);
                const r1 = { n: R.pulses.length, drops: R.pulseDrops, kinds: R.pulses.map(p => p.kind) };
                R.pulses.length = 0; R.pulseDrops = 0; return r1; }""")
            vp["pulseCap"] = cap
            chk("650-C10. 연쇄 펄스 3층 제한(FIFO) — 6연속 push → 3층 유지 · 초과 3컷 · 보스 펄스 유지",
                cap["n"] == 3 and cap["drops"] == 3 and ("boss" in cap["kinds"]), cap)
            trail = pg.evaluate("""() => new Promise(res => {
                const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer;
                PinballApp.dev.placeBall(150, 250, 280, 40);
                setTimeout(() => {
                  const arrs = Object.values(R.trails); const now = r.time;
                  let n = 0, maxAge = 0, hasT = true, minAge = 9;
                  for (const a of arrs) for (const sp of a) { n++; if (typeof sp.t !== 'number') hasT = false; const ag = now - sp.t; maxAge = Math.max(maxAge, ag); minAge = Math.min(minAge, ag); }
                  res({ arrays: arrs.length, n, hasT, maxAge: +maxAge.toFixed(3), minAge: +minAge.toFixed(3), trailAge: R.trailAge });
                }, 150);
              })""")
            vp["trail"] = trail
            chk("650-C11. 공 궤적 dt 기반 알파 잔상: 시간 타임스탬프 기록 · 최대 나이 ≤ trailAge(0.18s) · 샘플≥3",
                trail["hasT"] and trail["n"] >= 3 and trail["maxAge"] <= trail["trailAge"] + 0.03, trail)
            # 스샷 02: 2단 펄스 + 별빛 꼬리 + 연쇄 장면 — 실제 렌더 경로(pulses/trails)를 rAF 동안 고정해 한 프레임에 담는다
            pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer;
                R.pulses.length = 0; R.pulseDrops = 0; R.trails = {}; R.popups.length = 0;
                const b = w.table.bumpers, t = w.table.targets;
                window.__stageVfx = true;
                PinballApp.dev.placeBall(120, 300, 470, 90);
                const tick = () => {
                  if (!window.__stageVfx) return;
                  while (R.pulses.length < 3) R.pushPulse('bumper', b[0].x, b[0].y, b[0].r, 1);
                  R.pulses.length = 3;
                  R.pulses[0].kind = 'bumper'; R.pulses[0].x = b[0].x; R.pulses[0].y = b[0].y; R.pulses[0].r = b[0].r; R.pulses[0].age = 0.15;
                  R.pulses[1].kind = 'bumper'; R.pulses[1].x = b[2].x; R.pulses[1].y = b[2].y; R.pulses[1].r = b[2].r; R.pulses[1].age = 0.0;
                  R.pulses[2].kind = 'target'; R.pulses[2].x = t[1].x; R.pulses[2].y = t[1].y; R.pulses[2].r = t[1].r; R.pulses[2].age = 0.03;
                  requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick); }""")
            pg.wait_for_timeout(120)
            pg.screenshot(path=OUT + "/02-stage1-vfx-action.png"); rep["shots"].append("02-stage1-vfx-action.png")
            pg.evaluate("() => { window.__stageVfx = false; PinballApp.renderer.pulses.length = 0; }")
            pg.wait_for_timeout(200)
        if shots and VH == 844:
            pg.wait_for_timeout(150)
            pg.screenshot(path=OUT + "/_stage1-844.png"); rep["shots"].append("_stage1-844.png")
        circ = vj["bumpers"]
        # v2.1.2 C6: 타깃 '대기' 상태에 노란 링 0 — 타격 순간에만 2단 펄스(0.28s)가 떴다 사라진다
        RINGJS = """(tag2) => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
            const t = w.table.targets.find(t => t.kind === 'target');
            const dpr = v.dpr, sc = v.scale;
            const cx = (t.x * sc + v.ox) * dpr, cy = ((t.y - v.crop.y0) * sc) * dpr;
            let maxL = 0, nBright = 0, nPed = 0, sumL = 0;
            for (let a = 0; a < 360; a += 4) { for (const dr of [1.5, 3.0, 4.5]) {
              const rad = (t.r + 6 + dr) * sc * dpr; const x = Math.round(cx + Math.cos(a*Math.PI/180)*rad), y = Math.round(cy + Math.sin(a*Math.PI/180)*rad);
              const d = ctx.getImageData(x, y, 1, 1).data; const L = 0.3*d[0]+0.59*d[1]+0.11*d[2];
              if (L > maxL) maxL = L; if (L > 170) nBright++; nPed++; sumL += L; } }
            return { flash: Object.keys(R.targetFlash||{}).map(k => +(+R.targetFlash[k]).toFixed(2)), pulses: R.pulses.length, maxL: Math.round(maxL), avgL: Math.round(sumL / nPed), nBright, nPed }; }"""
        ring_idle = pg.evaluate(RINGJS, "idle")
        ring = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer;
            const t = w.table.targets.find(t => t.kind === 'target');
            const res = { flashBefore: Object.keys(R.targetFlash||{}).length };
            PinballApp.dev.placeBall(t.x, t.y - t.r - 3, 0, 200); return res; }""")
        pg.wait_for_timeout(70)
        ring_hit = pg.evaluate(RINGJS, "hit")
        pg.evaluate("() => { const t = PinballApp.getRun().world.table.targets[0]; PinballApp.dev.placeBall(t.x - 70, 300, 0, 0); }")
        pg.wait_for_timeout(420)
        ring2 = pg.evaluate(RINGJS, "after")
        vp["targetRing"] = {"idle": ring_idle, "hit": ring_hit, "after": ring2}
        chk(f"{tag}-C6. 첫판 타깃 대기 상태 노란 원 0 (히트 전 밴드 평균휘도<110·밝은 픽셀≤15) · 히트 순간 펄스 떴다가 0.42s 뒤 다시 0",
            ring_idle["avgL"] < 110 and ring_idle["nBright"] <= 15 and ring_hit["pulses"] >= 1 and ring2["pulses"] == 0 and ring2["avgL"] < 110 and ring2["nBright"] <= 15,
            {"idle": ring_idle, "hit": ring_hit, "after": ring2})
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
                bstrips = [x for x in [vj.get("leftStrip"), vj.get("rightStrip")] if x]
                chk(f"{tag}-F0. 보스전 비율/여백: contain 등비 · bg 비율=월드 비율 · 여백 그라데이션+별빛(거울 아트 0)",
                    abs(vj["scale"] - vj["scaleExp"]) <= 0.0006 and vj["ratioDiff"] <= 0.002 and all(s2["outerL"] < s2["innerL"] and s2["maxL"] <= 130 for s2 in bstrips),
                    {"scale": vj["scale"], "scaleExp": vj["scaleExp"], "ratioDiff": vj["ratioDiff"], "img": vj["imgNat"], "lbOk": vj["lbOk"], "lb": vj["lbSample"], "bumpers": vj["bumpers"], "gaps": vj["targetGaps"]})
                bh = pg.evaluate("""() => { const hp = document.getElementById('objRow').getBoundingClientRect(), sr = document.getElementById('scoreRow').getBoundingClientRect();
                    const hs = document.getElementById('hud'); return { scoreInHud: sr.top >= hp.bottom - 1, hpB: Math.round(hp.bottom), srT: Math.round(sr.top), srInHud: document.getElementById('scoreRow').parentNode.id, bossAttr: hs.getAttribute('data-boss') }; }""")
                vp["bossHud"] = bh
                chk(f"{tag}-F1. 보스전: 게임인덱스 4 · boss 뷰 · HP 바 줄과 점수 줄 분리(#hud)", st["gameIndex"] == 4 and st["viewRange"] == "boss" and bh["scoreInHud"] and bh["bossAttr"] == "1", {"st": st["gameIndex"], "bh": bh})
                hp0 = st["bossHp"]
                pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 70, 0, -700); }"); pg.wait_for_timeout(900)
                hp1 = pg.evaluate("() => PinballApp.getRun().bossHp")
                chk(f"{tag}-F2. 보스 약점 타격 → HP 감소", hp1 < hp0, {"hp0": hp0, "hp1": hp1})
                if shots and VH == 650:
                    pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 40, 0, -560); }"); pg.wait_for_timeout(110)
                    pg.screenshot(path=OUT + "/03-boss-battle.png"); rep["shots"].append("03-boss-battle.png")
                if shots and VH == 844:
                    pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 40, 0, -560); }"); pg.wait_for_timeout(110)
                    pg.screenshot(path=OUT + "/_boss_844.png"); rep["shots"].append("_boss_844.png")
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
                pg.wait_for_timeout(250); pg.screenshot(path=OUT + "/05-shop-compact.png"); rep["shots"].append("05-shop-compact.png")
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

    if shots and VH == 650:
        pg.evaluate("""() => { const r = PinballApp.getRun(); r.phaseNo = 2; r.seg = 2; r.currency = 17; r.route = PinballV2Data.generateRoute(r.rng, 2); r.phase = 'map'; }""")
        pg.wait_for_timeout(350); pg.screenshot(path=OUT + "/_map2_650.png")
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(500)
        vj2b = pg.evaluate(VIEW_JS); vp["stage2View650"] = vj2b
        chk("650-I2b. 스테이지2(650): contain 등비 · bg 비율 오차≤0.002 · 범퍼 원형(±0.14) · 타겟 gap≥24 · 여백 그라데이션",
            abs(vj2b["scale"] - vj2b["scaleExp"]) <= 0.0006 and vj2b["ratioDiff"] <= 0.002 and all(abs(x["ratio"] - 1.0) <= 0.14 for x in vj2b["bumpers"]) and all(g["gap"] >= 2*vj2b["ballR"]+4 for g in vj2b["targetGaps"]) and all((x["outerL"] < x["innerL"]) for x in [vj2b.get("leftStrip"), vj2b.get("rightStrip")] if x),
            {"scale": vj2b["scale"], "ratioDiff": vj2b["ratioDiff"], "bumpers": vj2b["bumpers"], "gaps": vj2b["targetGaps"], "strips": [vj2b.get("leftStrip"), vj2b.get("rightStrip")]})
        pg.screenshot(path=OUT + "/04-stage2-ios-650.png"); rep["shots"].append("04-stage2-ios-650.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 3; PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(500)
        pg.screenshot(path=OUT + "/_stage3-650.png"); rep["shots"].append("_stage3-650.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phase = 'map'; }"); pg.wait_for_timeout(120)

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
with open(OUT + "/results_pw_v212.json", "w") as f: json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v212 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", rep["shots"])
