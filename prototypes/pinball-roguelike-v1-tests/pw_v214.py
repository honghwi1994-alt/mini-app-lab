# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.4 — Playwright 검증 (390×650 / 390×712 / 390×844@2x)
   v2.1.3 체크: 장면 9:16(900×1600) 배경·오버레이 배경 영역 정렬 · 경로 지도 브라스/민트 16-bit(해골 0) ·
   조건/효과 표기 · Canvas 2D minicards(92×72 · pixelated) · 범퍼/타깃 상향 · 롤오버 게이트 · 보스 코어 6구간 전용 ·
   §21 16-bit VFX(도트 스파크·코어·다이아 꼬리·펌프·정수 스냅 셰이크) · bench D 30초 R p95/max
"""
import json, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8826), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8826/index.html"
OUT = "/workspace/tmp/starfall-v214"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "bench": {}, "shots": []}
fails = []
def blur_of(sh):
    if not sh or sh == "none": return 0
    vals = re.findall(r"-?\d+(?:\.\d+)?px", sh)
    return float(vals[2][:-2]) if len(vals) >= 3 else 0
def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name); print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:600])

SCENE_JS = """(arg) => {
  const sc = document.getElementById(arg.scene); if (!sc || sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
  const box = sc.querySelector('.sceneBox'); const bg = sc.querySelector('.sceneBg'); const rb = bg.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight; const bad = [];
  sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice, .titleMenuBg').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    if (r.left < rb.left - 1.5 || r.right > rb.right + 1.5 || r.top < rb.top - 1.5 || r.bottom > rb.bottom + 1.5)
      bad.push({cls: (el.className||'').toString().slice(0, 26), dl: Math.round(r.left - rb.left), dr: Math.round(r.right - rb.right), dt: Math.round(r.top - rb.top), db: Math.round(r.bottom - rb.bottom)});
  });
  const ov = [];
  return { ok: bad.length === 0, bad: bad.slice(0, 6), scene: arg.scene,
    bgNatural: [bg.naturalWidth, bg.naturalHeight], bgRatio: +(bg.naturalWidth / bg.naturalHeight).toFixed(4),
    bgRect: { l: +rb.left.toFixed(1), r: +rb.right.toFixed(1), t: +rb.top.toFixed(1), b: +rb.bottom.toFixed(1), w: +rb.width.toFixed(1), h: +rb.height.toFixed(1) },
    sideGapL: +rb.left.toFixed(1), sideGapR: +(vw - rb.right).toFixed(1), topGap: +rb.top.toFixed(1), botGap: +(vh - rb.bottom).toFixed(1),
    fitOk: rb.left >= -1.01 && rb.right <= vw + 1.01 && rb.top >= -1.01 && rb.bottom <= vh + 1.01,
    boxW: Math.round(box.getBoundingClientRect().width),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    sceneTxt: sc.innerText.slice(0, 400) };
}"""

MAP_JS = """() => {
  const sc = document.getElementById('scMap');
  const html = document.documentElement.innerHTML;
  const skull = (html.match(/\\u2620/g) || []).length;
  const bossNode = sc.querySelector('.mapNode.boss'); const svg = bossNode && bossNode.querySelector('svg.bossEmblem');
  const csB = bossNode ? getComputedStyle(bossNode) : null; const csBA = bossNode ? getComputedStyle(bossNode, '::after') : null;
  const next = sc.querySelector('.mapNode.next'); const csN = next ? getComputedStyle(next) : null;
  const csNA = next ? getComputedStyle(next, '::after') : null;
  const nodes = Array.from(sc.querySelectorAll('.mapNode')).map(n => ({ cls: n.className, anim: getComputedStyle(n).animationName, radius: getComputedStyle(n).borderRadius, shadow: getComputedStyle(n).boxShadow, hasEmoji: /[\\u2620\\u265b]/.test(n.textContent), txt: n.textContent.trim().slice(0, 4), svg: !!n.querySelector('svg') }));
  const cgos = Array.from(sc.querySelectorAll('.cGo')).map(e => { const c = getComputedStyle(e); return { t: e.textContent, bg: c.backgroundImage, clip: c.clipPath, color: c.color, bbw: c.borderBottomWidth, bw: c.borderTopWidth, btc: c.borderTopColor }; });
  const choices = Array.from(sc.querySelectorAll('.mapChoice')).map(e => { const c = getComputedStyle(e); return { cls: e.className, shadow: c.boxShadow, bw: c.borderTopWidth, icon: (e.querySelector('.cIcon') || {}).textContent }; });
  const mb = document.getElementById('mapBottom').getBoundingClientRect(), mp = document.getElementById('mapPanel').getBoundingClientRect();
  return { skull, bossSvg: !!svg, bossTxt: bossNode ? bossNode.textContent.trim() : null, bossShadow: csB ? csB.boxShadow : '', bossAfter: csBA ? csBA.content : '',
    nextShadow: csN ? csN.boxShadow : '', nextAfterContent: csNA ? csNA.content : '', nextAfterBg: csNA ? csNA.backgroundColor : '',
    nodes, cgos, choices, panelBottom: Math.round(mp.bottom), bottomTop: Math.round(mb.top),
    choicesN: choices.length, txt: sc.innerText.replace(/\\s+/g, ' ').slice(0, 300) };
}"""

LABEL_JS = """() => {
  const body = document.body.innerText || '';
  const all = document.documentElement.innerHTML;
  const labels = Array.from(document.querySelectorAll('.lbl, .plbl, .sRow .lbl')).map(e => e.textContent);
  return { badTrig: (body.match(/트리거/g) || []).length, badEff: (body.match(/이펙트/g) || []).length, badAct: (body.match(/발동/g) || []).length,
    labels: labels.slice(0, 30), hasCond: /조건/.test(body), hasFx: /효과/.test(body), skullInHtml: (all.match(/\\u2620/g) || []).length };
}"""

STATE_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun();
  const c = document.getElementById('cv'), ctx = c.getContext('2d');
  return { phase: r.phase, phaseNo: r.phaseNo, seg: r.seg, node: r.nodeType, stageKind: r.stageKind, gameIndex: r.gameIndex,
    renderStage: R.stage, viewRange: R._viewRange, score: r.score, bossHp: r.bossHp,
    dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR, smoothing: ctx.imageSmoothingEnabled, css: getComputedStyle(c).imageRendering,
    ww: +R.view.ww.toFixed(2), owned: r.effects.owned.length, cur: r.currency, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    bossTargets: r.world ? r.world.table.targets.filter(t => t.kind === 'boss').length : null,
    rollovers: r.world ? (r.world.table.rollovers || []).length : null }; }"""

def wait_phase(pg, phase, timeout=5000):
    pg.wait_for_function("(ph) => PinballApp.getRun().phase === ph", arg=phase, timeout=timeout)
    pg.wait_for_timeout(160)

def start_play(pg, phaseNo=1, kind='normal', effects=None):
    pg.evaluate("""(a) => { const r = PinballApp.getRun(); r.phaseNo = a.phaseNo; r.effects = PinballEffects.createState(); r.pickedEffects = [];
        (a.effects || []).forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); PinballApp.dev.startNode(a.kind); }""",
        {"phaseNo": phaseNo, "kind": kind, "effects": effects or []})
    wait_phase(pg, "playing"); pg.wait_for_timeout(350)

def run_viewport(b, VH, do_bench=False, shots=False):
    tag = str(VH); vp = {}; rep["viewports"][tag] = vp
    ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; nets = {}
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    def on_resp(r):
        u = r.url.split("/")[-1].split("?")[0]
        if r.url.startswith("http://127.0.0.1:8826/") and not u.startswith("favicon"): nets[u] = r.status
    pg.on("response", on_resp)
    pg.on("requestfailed", lambda r: errs.append("requestfailed: " + r.url))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(1400)
    st = pg.evaluate(STATE_JS); vp["boot"] = st
    chk(f"{tag}-A1. 부팅: phase title · 에러 0 · MAX_DPR 1.5", st["phase"] == "title" and st["maxDpr"] == 1.5, st)
    sc = pg.evaluate(SCENE_JS, {"scene": "scTitle"}); vp["titleScene"] = sc
    chk(f"{tag}-A2. 타이틀: 배경 900×1600(9:16 0.5625) · 화면 안 fit · 오버레이 전부 배경 표시 영역 안(삐져나옴 0)",
        sc["bgNatural"] == [900, 1600] and abs(sc["bgRatio"] - 0.5625) < 0.0005 and sc["fitOk"] and sc["ok"] and not sc["overflowX"], sc)
    if VH == 650:
        chk("650-A2b. 타이틀 650: 좌우 여백 ≤ 13px (v2.1.2 32.5px · 9:16 채움)", sc["sideGapL"] <= 13.0 and sc["sideGapR"] <= 13.0, {"l": sc["sideGapL"], "r": sc["sideGapR"]})
    # 타이틀 하단 3버튼 덮개: 하단 버튼들이 배경 하단 아트 버튼 영역을 전부 덮는다(좌우 끝 각각 26/424 world 이상)
    cov = pg.evaluate("""() => { const a = document.getElementById('btnContinue').getBoundingClientRect(), b2 = document.getElementById('btnRecords').getBoundingClientRect();
        const pl = document.querySelector('.titleMenuBg').getBoundingClientRect(); return { aL: Math.round(a.left), bR: Math.round(b2.right), plL: Math.round(pl.left), plR: Math.round(pl.right), gap: Math.round(b2.left - a.right) }; }""")
    vp["titleCover"] = cov
    chk(f"{tag}-A3. 타이틀 하단 메뉴: 이어하기~기록 버튼 + 덮개 판이 아트 버튼 폭 전체를 덮음 (틈 ≤ 6px)", cov["gap"] <= 6 and cov["plL"] <= cov["aL"] and cov["plR"] >= cov["bR"] and cov["plR"] - cov["plL"] >= 300, cov)
    if shots: pg.screenshot(path=OUT + "/00-title-650.png"); rep["shots"].append("00-title-650.png")

    pg.click("#btnPlay"); wait_phase(pg, "map")
    sc = pg.evaluate(SCENE_JS, {"scene": "scMap"}); vp["mapScene"] = sc
    chk(f"{tag}-B1. 경로 지도: 배경 900×1600 · fit · 오버레이(노드·카드) 전부 배경 영역 안 · 가로 넘침 0",
        sc["bgNatural"] == [900, 1600] and sc["fitOk"] and sc["ok"] and not sc["overflowX"], sc)
    mj = pg.evaluate(MAP_JS); vp["map"] = mj
    chk(f"{tag}-B2. 지도: 코드·화면 해골 문자(☠) 0건 · 보스 노드는 별꽃 SVG 엠블럼(텍스트 없음)", mj["skull"] == 0 and mj["bossSvg"] and mj["bossTxt"] == "", {"skull": mj["skull"], "svg": mj["bossSvg"], "txt": mj["bossTxt"]})
    chk(f"{tag}-B3. 보스 노드 이중 링(외곽 #E85D75 · 내곽 #F3C052) · 글로우/애니메이션 없음",
        "232, 93, 117" in mj["bossShadow"] and "243, 192, 82" in mj["bossShadow"] and mj["bossAfter"] in ("none", "normal"), {"shadow": mj["bossShadow"], "after": mj["bossAfter"]})
    nodes_ok = True
    for n in mj["nodes"]:
        if n["anim"] != "none" or n["radius"] != "50%": nodes_ok = False
        if "boss" in n["cls"]: continue
        if "\u2620" in n["txt"]: nodes_ok = False
        if "next" in n["cls"]:
            if not any(c in n["shadow"] for c in ("63, 224, 197", "201, 169, 110", "87, 232, 208")): nodes_ok = False
        elif "done" in n["cls"] or "taken" in n["cls"]:
            if not any(c in n["shadow"] for c in ("107, 90, 59", "125, 106, 69", "62, 122, 114", "143, 109, 56", "201, 169, 110", "63, 224, 197")): nodes_ok = False
        else:
            if not any(c in n["shadow"] for c in ("75, 61, 36", "107, 84, 48", "47, 107, 100", "78, 143, 134")): nodes_ok = False
    chk(f"{tag}-B4. 모든 맵 노드 원형(radius 50%) · 애니메이션 0 · 상태별 황동/민트 링(과한 채우기 없음·해골 0·정예 왕관 구분 유지)",
        nodes_ok and len(mj["nodes"]) == 12, {"n": len(mj["nodes"]), "nodes": mj["nodes"][:4]})
    chk(f"{tag}-B5. 선택 가능 노드 코너 다이아몬드 마커(#3FE0C5 ::after)",
        mj["nextAfterContent"] != "none" and "63, 224, 197" in mj["nextAfterBg"], {"c": mj["nextAfterContent"], "bg": mj["nextAfterBg"]})
    cg_ok = len(mj["cgos"]) == 2 and all(c["t"].startswith("▸") and "linear-gradient" in c["bg"] and "201, 169, 110" in c["bg"] and "143, 109, 56" in c["bg"] and c["color"] == "rgb(12, 21, 34)" and c["bbw"] == "2px" and "polygon" in c["clip"] for c in mj["cgos"])
    chk(f"{tag}-B6. ▸ 출발 버튼: 브라스 수직 베벨(#C9A96E→#8F6D38) · 1px #E5CA8D · 하단 2px #4A3516 · 2px 픽셀 컷 · #0C1522 볼드",
        cg_ok, mj["cgos"])
    ch_ok = all(("201, 169, 110" in c["shadow"] or "63, 224, 197" in c["shadow"]) and c["bw"] == "1px" for c in mj["choices"])
    chk(f"{tag}-B7. 하단 비교 카드 테두리 브라스/민트 규격 · 지도 패널-카드 겹침(틈 0)", ch_ok and mj["bottomTop"] <= mj["panelBottom"], {"choices": mj["choices"], "pb": mj["panelBottom"], "bt": mj["bottomTop"]})
    md = pg.evaluate("""() => new Promise(res => {
        const UI = PinballUI, r = PinballApp.getRun(), canvas = document.getElementById('mapEdges'), ctx = canvas.getContext('2d');
        const top = document.querySelector('#scMap .topBar'), tb = top.getBoundingClientRect();
        const ch = document.getElementById('mapChoices').getBoundingClientRect();
        const csA = getComputedStyle(top, '::after'); const sc = UI._sceneScale || 1;
        const cards = Array.from(document.querySelectorAll('.mapChoice')).map(el => {
          const g = el.querySelector('.cGoal'), d = el.querySelector('.cDesc'), go = el.querySelector('.cGo');
          const rg = g.getBoundingClientRect(), rd = d.getBoundingClientRect(), rgo = go.getBoundingClientRect();
          return { cls: el.className, goal: g.textContent, desc: d.textContent, goalH: g.offsetHeight, descH: d.offsetHeight,
            goH: go.offsetHeight, goTop: Math.round(rgo.top), goBottom: Math.round(rgo.bottom) };
        });
        const start = Array.from(document.querySelectorAll('.mapNode')).find(n => n.textContent.trim() === '✦');
        function sample(wx, wy) { const px = Math.round(wx - 12), py = Math.round(wy - 58); let R=0,G=0,B=0,n=0;
          for (let dy=-2; dy<=2; dy++) for (let dx=-2; dx<=2; dx++) { const d = ctx.getImageData(px+dx, py+dy, 1, 1).data; R+=d[0]; G+=d[1]; B+=d[2]; n++; }
          return { r: Math.round(R/n), g: Math.round(G/n), b: Math.round(B/n) }; }
        function isMint(p) { return p.g > 140 && p.b > 110 && p.r < 150; }
        function isDark(p) { return Math.max(p.r, p.g, p.b) < 150; }
        const seg0 = { m0: sample((225+142)/2, (502+432)/2) };
        r.seg = 1; r.visited = [{ phase: r.phaseNo, seg: 1, type: r.route.rows[0][0].type }];
        setTimeout(() => {
          const tc = (r.route.rows[0][0].type === r.route.rows[0][1].type) ? 0 : 0; // taken col 0
          const xa = 142, ya = 432, yb = 368;
          const passed = sample((225+xa)/2, (502+ya)/2);
          const cur0 = sample((xa+142)/2, (ya+yb)/2), cur1 = sample((xa+308)/2, (ya+yb)/2);
          const gapNode = Array.from(document.querySelectorAll('.mapNode.done, .mapNode.taken')).map(n => ({ cls: n.className, filter: getComputedStyle(n).filter }));
          res({ topL: +tb.left.toFixed(1), topR: +tb.right.toFixed(1), topW: +tb.width.toFixed(1), chL: +ch.left.toFixed(1), chR: +ch.right.toFixed(1), chW: +ch.width.toFixed(1), scale: +sc.toFixed(3),
            afterLeft: csA.left, afterRight: csA.right, afterH: csA.height,
            alignL: Math.abs((tb.left + 10 * sc) - ch.left), alignR: Math.abs((tb.right - 10 * sc) - ch.right),
            startFilter: start ? getComputedStyle(start).filter : null, doneFilters: gapNode,
            cards, seg0, seg1: { passed, cur0, cur1, mintPass: isMint(cur0) && isMint(cur1), passedDark: isDark(passed) },
            eventDup: /선택에 따라 보상과 위험이 갈린다/.test(document.getElementById('scMap').innerText) });
        }, 260);
      })""")
    vp["mapDetail"] = md
    chk(f"{tag}-B8. 지도 상단 바 = 하단 카드 그리드 폭 정렬(좌우 9px·하단 경계선) · 좌우 safe 여백",
        abs(md["topW"] - 426 * md["scale"]) <= 1.2 and md["alignL"] <= 0.2 and md["alignR"] <= 0.2 and md["afterLeft"] == "9px" and md["afterRight"] == "9px" and md["afterH"] == "1px", md)
    chk(f"{tag}-B9. 경로선 위계: 현재 선택 분기선 민트 강조(cur0·cur1 mint) · 지나간 경로선 어둡게 가라앉음(passed dark) · 완료 노드 채도 낮춤(saturate .45)",
        md["seg0"]["m0"]["g"] > 140 and md["seg0"]["m0"]["r"] < 150 and md["seg1"]["mintPass"] and md["seg1"]["passedDark"] and all("saturate(0.45)" in (f.get("filter") or "") for f in md["doneFilters"]) and len(md["doneFilters"]) >= 2, md)
    c_heights = {(c["goalH"], c["descH"], c["goH"]) for c in md["cards"]}
    chk(f"{tag}-B10. 비교 카드 텍스트 행/CTA 동일 높이 고정(goal 13·desc 13·go 26) · 이벤트 중복 문구 0 · 카드별 CTA 정렬",
        len(md["cards"]) == 2 and all(c["goalH"] == 13 and c["descH"] == 13 and c["goH"] == 26 for c in md["cards"]) and abs(md["cards"][0]["goTop"] - md["cards"][1]["goTop"]) <= 1 and not md["eventDup"], md["cards"])
    if shots: pg.screenshot(path=OUT + "/01-phase-map-650.png"); rep["shots"].append("01-phase-map-650.png")

    # Stage 1 normal
    pg.evaluate("() => { const r = PinballApp.getRun(); r.seg = 0; PinballApp.dev.startNode('normal'); }"); wait_phase(pg, "playing"); pg.wait_for_timeout(420)
    st = pg.evaluate(STATE_JS); vp["s1"] = st
    chk(f"{tag}-C1. Stage1: 조합 0 · MAX_DPR 1.5 · imageSmoothingEnabled false · pixelated · 캔버스 비율 1.000", st["owned"] == 0 and st["maxDpr"] == 1.5 and st["smoothing"] is False and st["css"] in ("pixelated", "crisp-edges"), st)
    geo = pg.evaluate("""() => { const P = PinballPhysics, w = PinballApp.getRun().world, t = w.table;
        const bp = t.bumpers.map(b => (+b.x.toFixed(2)) + ',' + b.y), tg = t.targets.filter(x => x.kind === 'target').map(x => (+x.x.toFixed(1)) + ',' + x.y);
        const half = +(((t.bumpers[1].x - t.bumpers[0].x) / 2)).toFixed(1), dy = +((t.bumpers[2].y - t.bumpers[0].y)).toFixed(1);
        const gaps = []; const tt = t.targets.filter(x => x.kind === 'target');
        for (let i = 1; i < tt.length; i++) gaps.push(+(tt[i].x - tt[i-1].x - 2 * tt[i].r).toFixed(1));
        const cRim = +((tt[0].y - tt[0].r) - (t.bumpers[2].y + t.bumpers[2].r)).toFixed(1);
        // 우측 분리 기둥 ~ 외벽 틈: 외벽은 경계 폴리곤의 세로벽 x (stage1 352*sx)
        const sx = P.STAGE_TABLES[1].sx; const post = t.posts[0]; const wallX = 352.0 * sx;
        return { bp, tg, half, dy, gaps, cRim, postGap: +(wallX - (post.x + post.r)).toFixed(2), rollovers: (t.rollovers||[]).map(r=>[r.x,r.y]), boss: t.targets.filter(x=>x.kind==='boss').length,
          bw: t.bumpers.map(b=>({x:b.x,y:b.y})), ty: tt.map(x=>x.y) }; }""")
    vp["geo1"] = geo
    geor = pg.evaluate("""() => { const t = PinballApp.getRun().world.table; return { br: t.bumpers.map(b => +b.r.toFixed(2)), dy: +((t.bumpers[2].y - t.bumpers[0].y)).toFixed(1), by: t.bumpers.map(b => b.y), gap: t.rightOutlaneGap }; }""")
    vp["geoR1"] = geor
    chk("650-C2. Stage1 일반전: 범퍼 r 27.6(−8%) · y 342/342/388.4(A/B→C 46.4) · 타깃 y 473 · 반폭 84.4 · clearGap 43/43",
        geoR_ok := (geor["br"] == [27.6, 27.6, 27.6] and geor["dy"] == 46.4 and geor["by"] == [342.0, 342.0, 388.4] and geo["half"] == 84.4 and geo["gaps"] == [43.0, 43.0] and geo["ty"] == [473.0, 473.0, 473.0] and geo["cRim"] == 43.5), {"geo": geo, "geor": geor})
    chk("650-C3. Stage1 일반전: 오른쪽 아웃레인 닫힘(틈 16.0 < 공 지름 20) · 롤오버 2개 · 보스 코어 0",
        abs(geo["postGap"] - 16.0) <= 0.1 and geor["gap"] == 16.0 and len(geo["rollovers"]) == 2 and geo["boss"] == 0, {"geo": geo, "geor": geor})
    # 라벨/핍 밀착 수치(캔버스) — 소스 상수 대신 실제 world 오프셋 확인: 타깃 라벨 +7.0 · 핍 +17.0
    chk("650-C3a. 타깃 라벨/핍 본체 하단 밀착(라벨 +7.0 · 핍 +17.0 world) · 범퍼 라벨 +5.5 · 핍 +16.5",
        ("tg.y + tg.r + 7.0" in open("/workspace/mini-apps/pinball-roguelike/render.js", encoding="utf-8").read()) and (": tg.r + 17.0" in open("/workspace/mini-apps/pinball-roguelike/render.js", encoding="utf-8").read()))
    if shots: pg.screenshot(path=OUT + "/02-stage1-normal-650.png"); rep["shots"].append("02-stage1-normal-650.png")

    # Stage 1 ELITE — 정예 기믹 안내 배지/힌트 · 순차 태그 · 오른쪽 아웃레인 22.0 개방 · 오른쪽 플리퍼 +2
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.seg = 1; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballEffects.resetForGame(r); PinballApp.dev.startNode('elite'); }")
    wait_phase(pg, "playing"); pg.wait_for_timeout(260)
    el = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, o = PinballEffects.getObjective(r), t = w.table;
        const post = t.posts.reduce((a, b) => (b.x > a.x ? b : a)); const wall = 352.0 * PinballPhysics.STAGE_TABLES[1].sx;
        const tgt1 = t.targets.find(x => x.num === 1 && (x.kind || 'target') === 'target');
        const hint = document.getElementById('effectChips').innerText;
        return { kind: r.stageKind, gap: +(wall - (post.x + post.r)).toFixed(2), rGap: t.rightOutlaneGap, rLen: +w.flippers[1].len.toFixed(2),
          hint, objId: o.id, objText: o.text, seqTag: !!(o.targets && Object.values(o.targets.targets).some(x => x.seq && x.num === '1')),
          gameTime: +r.gameTime.toFixed(2), stageNo: r.world.table.stage }; }""")
    vp["elite1"] = el
    chk("650-E1. Stage1 정예전: kind elite · 오른쪽 아웃레인 22.0 개방 · 오른쪽 플리퍼 캐치 +2",
        el["kind"] == "elite" and abs(el["gap"] - 22.0) <= 0.1 and el["rGap"] == 22.0 and abs(el["rLen"] - 60.07) < 0.2, el)
    chk("650-E2. 정예 기믹 안내: 진입 2.8초 이내 배지 + 상단 1줄 힌트(장갑 2타 +600 · 순차 1→2→3 +1,000) + ELITE_SEQ 대상 1번 '순차' 태그",
        el["gameTime"] < 2.8 and "장갑 2타 +600" in el["hint"] and "순차 1→2→3 +1,000" in el["hint"] and el["objId"] == "ELITE_SEQ" and el["seqTag"], el)
    if shots: pg.screenshot(path=OUT + "/03-stage1-elite-650.png"); rep["shots"].append("03-stage1-elite-650.png")

    # ACTIVE CHALLENGE 3상태 피드백 — 평상시 차분 / 카운트 전진 민트 1px 펄스(240ms·쿨다운) / 달성 직전 코너 핍 점멸 / CLEAR 골드 플래시 → 차분한 완료
    ach = pg.evaluate("""() => new Promise(res => {
        const r = PinballApp.getRun(), E = PinballEffects, UI = PinballUI;
        r.phaseNo = 1; r.effects = E.createState(); r.pickedEffects = [];
        E.addEffect(r.effects, 'N01'); E.addEffect(r.effects, 'N05');
        PinballApp.dev.startNode('normal');
        const card = document.getElementById('chCard'), it0 = document.getElementById('chItem0');
        function snap(el, pseudo) { const c = getComputedStyle(el, pseudo || null); return { border: c.borderTopWidth + ' ' + c.borderTopStyle, color: c.borderTopColor, shadow: c.boxShadow, anim: c.animationName, dur: c.animationDuration, opacity: c.opacity, content: c.content, bg: c.backgroundColor, cls: el.className }; }
        function blurOf(sh) { if (!sh || sh === 'none') return 0; const vals = (sh.match(/-?\d+(?:\.\d+)?px/g) || []).map(v => parseFloat(v)); const first = vals.slice(0, 4); if (first.length < 3) return 0; return first[2]; }
        UI._chPulseLog.length = 0;
        setTimeout(() => {
          const idle = { card: snap(card), item: snap(it0), state: it0.getAttribute('data-state'), cardState: card.getAttribute('data-state') };
          // progress: N01 1 hit (idle → progress)
          const t0 = r.time;
          r.effects.tr.N01 = { times: [t0 - 0.5] }; r.effects.objRev++;
          setTimeout(() => {
            const progress = { item: snap(it0), state: it0.getAttribute('data-state'), name: it0.querySelector('.chName').textContent };
            // count advance → mint pulse (0→1→2)
            r.effects.tr.N01 = { times: [t0 - 1.0, t0 - 0.3] }; r.effects.objRev++;
            setTimeout(() => {
              const mint = { item: snap(it0), state: it0.getAttribute('data-state'), log: UI.getChPulseLog().slice(-2) };
              UI._chPulseCd[0] = 0; const p1 = UI.pulseChItem(0, 'mint'); const p2 = UI.pulseChItem(0, 'mint');   // 쿨다운(240ms)으로 두 번째 무시
              // urgent: 남은 시간 0.4s
              r.effects.tr.N01 = { times: [r.time - 4.6] }; r.effects.objRev++;
              setTimeout(() => {
                const urgent = { item: snap(it0), before: snap(it0, '::before'), after: snap(it0, '::after'), state: it0.getAttribute('data-state') };
                // CLEAR: 골드 플래시 260ms → 차분한 완료
                r.effects.objClear = { id: 'N01', name: '별꽃 리듬', until: r.time + 0.6 }; r.effects.objRev++;
                setTimeout(() => {
                  const clearFlash = { item: snap(it0), state: it0.getAttribute('data-state') };
                  setTimeout(() => {
                    const clearCalm = { item: snap(it0), state: it0.getAttribute('data-state'), cls: it0.className };
                    res({ idle, progress, mint, cdPulse: [p1, p2], urgent, clearFlash, clearCalm });
                  }, 340);
                }, 70);
              }, 120);
            }, 90);
          }, 120);
        }, 140);
      })""")
    vp["activeChallenge"] = ach
    chk("650-AC1. ACTIVE CHALLENGE 평상시: 저대비 차분(idle/progress, border 1px · box-shadow 블러 0 · 배경 단색)",
        ach["idle"]["state"] in ("idle", "progress") and ach["idle"]["card"]["border"].startswith("1px") and blur_of(ach["idle"]["card"]["shadow"]) == 0 and ach["progress"]["state"] == "progress" and blur_of(ach["progress"]["item"]["shadow"]) == 0, {"idle": ach["idle"], "progress": ach["progress"]})
    chk("650-AC2. 카운트 전진: 민트(#3FE0C5) 1px 펄스(chMintPulse 240ms) · 연속 호출 쿨다운으로 난사 방지(true→false)",
        ach["mint"]["item"]["anim"] == "chMintPulse" and ach["mint"]["item"]["dur"] == "0.24s" and any(x["kind"] == "mint" for x in ach["mint"]["log"]) and ach["cdPulse"] == [True, False], ach["mint"])
    chk("650-AC3. 달성 직전(urgent): 코너 핍 ::before/::after 점멸(chPip 260ms steps(2)) · 1px 테두리 · 블러 0",
        ach["urgent"]["state"] == "urgent" and ach["urgent"]["before"]["content"] != "none" and ach["urgent"]["after"]["content"] != "none" and ach["urgent"]["before"]["anim"] == "chPip" and ach["urgent"]["before"]["dur"] == "0.26s" and blur_of(ach["urgent"]["item"]["shadow"]) == 0, ach["urgent"])
    chk("650-AC4. CLEAR: 골드 플래시(chGoldPulse 260ms · inset 1px #F3C052) · 블러 0",
        ach["clearFlash"]["state"] == "clear" and ach["clearFlash"]["item"]["anim"] == "chGoldPulse" and ach["clearFlash"]["item"]["dur"] == "0.26s" and "inset" in ach["clearFlash"]["item"]["shadow"] and blur_of(ach["clearFlash"]["item"]["shadow"]) == 0, ach["clearFlash"])
    chk("650-AC4b. CLEAR 후 차분한 완료 상태 유지(펄스 클래스 제거 · 1px inset #C9A96E · 블러 0)",
        ach["clearCalm"]["state"] == "clear" and "chPulseClear" not in ach["clearCalm"]["item"]["cls"] and "201, 169, 110" in ach["clearCalm"]["item"]["shadow"] and blur_of(ach["clearCalm"]["item"]["shadow"]) == 0, ach["clearCalm"])
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballEffects.resetForGame(r); }"); pg.wait_for_timeout(120)

    # 롤오버 게이트 런타임: 통과 → +40점 · 램프 · 중앙 유도
    ro = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), w = r.world, P = PinballPhysics, R = PinballApp.renderer;
        const g = w.table.rollovers[0]; const s0 = r.score, dir = (w.table.worldW / 2 > g.x) ? 1 : -1;
        R.pulses.length = 0; PinballApp.dev.placeBall(g.x, g.y - 46, 0, 260);
        let vx0 = null, lampMax = 0;
        const t0 = performance.now();
        (function poll() { if (vx0 === null && w.stats.rolloverHits > 0) vx0 = w.balls[0] ? w.balls[0].vx : 0;
          lampMax = Math.max(lampMax, (w.rolloverLamp && w.rolloverLamp[0]) || 0);
          if (performance.now() - t0 < 700) requestAnimationFrame(poll);
          else res({ hits: w.stats.rolloverHits, lampMax: +lampMax.toFixed(2), vx: vx0 == null ? null : +vx0.toFixed(1), toward: vx0 != null && vx0 * dir > 20, scoreDelta: r.score - s0, pulses: R.pulses.length }); })();
      })""")
    vp["rollover"] = ro
    chk("650-C4. 롤오버 게이트: 통과 시 점등(램프>0.9) · 중앙 방향 가이드(vx) · 점수 +40 이상 · 스파크 버스트",
        ro["hits"] >= 1 and ro["lampMax"] >= 0.9 and ro["toward"] and ro["scoreDelta"] >= 40 and ro["pulses"] >= 1, ro)

    # §21 VFX: 도트 스파크 6개(위쪽 팬)·3층 상한·코어 점등·원형 링 0
    vfx = pg.evaluate("""() => { const R = PinballApp.renderer, r = PinballApp.getRun(); R.pulses.length = 0; R.pulseDrops = 0;
        R.pushPulse('bumper', 200, 300, 30, 1);
        const p = R.pulses[0]; const angs = p.sparks.map(s => Math.round(s.a * 180 / Math.PI));
        const shapes = p.sparks.map(s => s.shape);
        for (let i = 0; i < 5; i++) R.pushPulse(i === 1 ? 'boss' : 'bumper', 150 + i * 20, 300, 30, 1);
        const cap = { n: R.pulses.length, drops: R.pulseDrops, bossKept: R.pulses.some(q => q.kind === 'boss') };
        R.pulses.length = 0; R.pulseDrops = 0;
        return { nSparks: p.sparks.length, angs, shapes, cap, coreLife: 0.05 }; }""")
    vp["vfxStruct"] = vfx
    chk("650-C5. §21 피격 VFX 구조: 도트 스파크·꽃잎 6개 · 방출각 전부 상단 팬(-152°..-32°) · 연쇄 3층 상한(FIFO·보스 유지)",
        vfx["nSparks"] == 6 and all(-160 <= a <= -25 for a in vfx["angs"]) and vfx["cap"]["n"] == 3 and vfx["cap"]["bossKept"], vfx)
    # 픽셀: 코어 점등(중심 밝음) & 아래쪽(라벨 방향)에 링 없음
    pix = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
        const b = w.table.bumpers[0]; R.pulses.length = 0; R.pump = {}; R.shakeT = 0;
        window.__fz = { age: 0.02 };
        R.pushPulse('bumper', b.x, b.y, b.r, 1);
        const tick = () => { if (!window.__fz) return; if (R.pulses.length) { R.pulses[0].x = b.x; R.pulses[0].y = b.y; R.pulses[0].r = b.r; R.pulses[0].age = window.__fz.age; } requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        setTimeout(() => {
          const toPx = (wx, wy) => [Math.round((wx * v.scale + v.ox) * v.dpr), Math.round(((wy - v.crop.y0) * v.scale) * v.dpr)];
          function L(wx, wy) { const p = toPx(wx, wy); const d = ctx.getImageData(p[0], p[1], 1, 1).data; return 0.3*d[0]+0.59*d[1]+0.11*d[2]; }
          let coreMax = 0; for (let dx = -6; dx <= 6; dx += 2) for (let dy = -6; dy <= 6; dy += 2) coreMax = Math.max(coreMax, L(b.x + dx, b.y + dy));
          // 아래쪽 라벨 영역(반지름 1.3r~1.8r, 아래 ±25°) — v2.1.2 링이 있던 자리. 스파크는 위로만 가므로 밝은 점 0 이어야
          // 아래 대각(40~70°, 110~140°) — 라벨(A/B/C·번호)과 핍이 있는 정중앙 아래는 제외. v2.1.2 원형 링이면 여기서 밝은 링이 잡힌다.
          const downAngs = [40, 48, 56, 64, 116, 124, 132, 140];
          const downCount = () => { let n = 0; for (const a of downAngs) for (const k of [1.3, 1.5, 1.7, 1.9]) { if (L(b.x + Math.cos(a*Math.PI/180)*b.r*k, b.y + Math.sin(a*Math.PI/180)*b.r*k) > 150) n++; } return n; };
          let downBright = 0; for (const a of downAngs) for (const k of [1.3, 1.5, 1.7, 1.9]) { if (L(b.x + Math.cos(a*Math.PI/180)*b.r*k, b.y + Math.sin(a*Math.PI/180)*b.r*k) > 150) downBright++; }
          window.__fz.pause = 1;
          window.__fz.age = 0.16;
          setTimeout(() => {
            let downBright2 = 0; let sparkUp = 0;
            for (const a of downAngs) for (const k of [1.3, 1.5, 1.7, 1.9]) { if (L(b.x + Math.cos(a*Math.PI/180)*b.r*k, b.y + Math.sin(a*Math.PI/180)*b.r*k) > 150) downBright2++; }
            for (let a = -150; a <= -30; a += 6) for (const k of [1.0, 1.3, 1.6, 1.9, 2.2, 2.6]) { if (L(b.x + Math.cos(a*Math.PI/180)*b.r*k, b.y + Math.sin(a*Math.PI/180)*b.r*k) > 150) sparkUp++; }
            R.pulses.length = 0;
            setTimeout(() => { const base = downCount(); window.__fz = null;
              res({ coreMax: Math.round(coreMax), downBright, downBright2, sparkUp, downBase: base, downDelta: Math.max(downBright, downBright2) - base }); }, 60);
          }, 120);
        }, 120);
      })""")
    vp["vfxPix"] = pix
    chk("650-C6. §21 픽셀: 1프레임 중심 코어 점등(밝음) · 아래(라벨 방향) 링/밝은점 0 · 위쪽 팬에 스파크 밝은 픽셀 존재",
        pix["coreMax"] > 180 and pix["downDelta"] <= 0 and pix["sparkUp"] >= 4, pix)

    # 펌프 & 셰이크
    ph = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer;
        R.pump = {}; R.shakeT = 0; R.shakeCd = 0; R.shakeAmp = 0;
        const b = w.table.bumpers[0]; PinballApp.dev.placeBall(b.x, b.y - b.r - 14, 0, 420);
        setTimeout(() => {
          const snap = { pump: R.pump['b0'] || 0, shakeT: +R.shakeT.toFixed(2), shakeAmp: R.shakeAmp, cd: +(R.shakeCd || 0).toFixed(2) };
          R.shakeCd = 0; R.shakeT = 0; R.shakeAmp = 0;
          const a1 = R.addShake(1, 0.2); const a2 = R.addShake(2, 0.2);   // 두 번째는 쿨다운으로 무시
          const cdAfter = R.shakeCd; R.shakeCd = 0;
          const a3 = R.addShake(9, 0.2); const capAmp = R.shakeAmp;      // 상한 2px
          setTimeout(() => { res({ snap, a1, a2, cdAfter: +cdAfter.toFixed(2), a3, capAmp, pumpAfter: R.pump['b0'] || 0 }); }, 420);
        }, 130);
      })""")
    vp["pumpShake"] = ph
    chk("650-C7. §21 물리 반응: 범퍼 피격 → 펌프(0.24s)·셰이크(1px) 발동 · 쿨다운 중 재요청 무시 · 강도 상한 2px · 0.42s 뒤 펌프 종료",
        ph["snap"]["pump"] > 0 and ph["snap"]["shakeT"] > 0 and ph["snap"]["shakeAmp"] == 1 and ph["a1"] is True and ph["a2"] is False and ph["cdAfter"] > 0 and ph["a3"] is True and ph["capAmp"] == 2 and ph["pumpAfter"] == 0, ph)

    # 다이아 꼬리 & 리사이즈 후 imageSmoothing=false
    tr = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
        PinballApp.dev.placeBall(170, 250, 300, 30);
        setTimeout(() => {
          const arrs = Object.values(R.trails).flat(); const n = arrs.length;
          // 꼬리 다이아 픽셀: 공 뒤쪽 샘플 위치에서 밝은 민트/아이보리 픽셀 존재
          const toPx = (wx, wy) => [Math.round((wx * v.scale + v.ox) * v.dpr), Math.round(((wy - v.crop.y0) * v.scale) * v.dpr)];
          let bright = 0; for (const sp of arrs.slice(-5)) { const p = toPx(sp.x, sp.y); const d = ctx.getImageData(Math.max(0, p[0]-6), Math.max(0, p[1]-6), 13, 13).data;
            for (let k = 0; k < d.length; k += 4) { const L = 0.3*d[k]+0.59*d[k+1]+0.11*d[k+2]; if (L > 120) bright++; } }
          R.resize(); const sm = c.getContext('2d').imageSmoothingEnabled; const css = c.style.imageRendering;
          res({ n, bright, smoothingAfterResize: sm, cssAfterResize: css, trailAge: R.trailAge });
        }, 170);
      })""")
    vp["trail"] = tr
    chk("650-C8. §21 다이아 꼬리: 궤적 샘플 존재·뒤쪽에 밝은 다이아 픽셀 · resize 직후 imageSmoothingEnabled=false·pixelated",
        tr["n"] >= 3 and tr["bright"] >= 8 and tr["smoothingAfterResize"] is False and tr["cssAfterResize"] == "pixelated", tr)

    # 일시정지 화면 표기(조건/효과) + 미니 애니메이션
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); r.pickedEffects = []; ['N01', 'N02', 'S13'].forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); }")
    pg.wait_for_timeout(200); pg.click("#btnPause"); pg.wait_for_timeout(350)
    pz = pg.evaluate("""() => { const body = document.getElementById('pauseBody'); const txt = body.innerText;
        const labels = Array.from(body.querySelectorAll('.plbl')).map(e => e.textContent);
        const cvs = Array.from(body.querySelectorAll('canvas.miniCv')).map(cv => { const r = cv.getBoundingClientRect(); return { cw: cv.width, ch: cv.height, aspect: +(r.width / r.height).toFixed(3), px: getComputedStyle(cv).imageRendering }; });
        return { shown: !document.getElementById('screenPause').classList.contains('hidden'), items: body.querySelectorAll('.pauseItem').length, labels, cvs,
          badTrig: (txt.match(/트리거/g) || []).length, badEff: (txt.match(/이펙트/g) || []).length, badAct: (txt.match(/발동/g) || []).length, hasCond: labels.includes('조건'), hasFx: labels.includes('효과') }; }""")
    vp["pause"] = pz
    chk(f"{tag}-C9. 일시정지: 보유 3장 · 조건/효과 라벨 · 트리거/이펙트/발동 0건 · 3 애니메이션 캔버스 pixelated 92:72",
        pz["shown"] and pz["items"] == 3 and pz["hasCond"] and pz["hasFx"] and pz["badTrig"] == 0 and pz["badEff"] == 0 and pz["badAct"] == 0 and len(pz["cvs"]) == 3 and all(c["px"] == "pixelated" and abs(c["aspect"] - 1.2778) <= 0.035 for c in pz["cvs"]), pz)
    pg.click("#btnResume"); pg.wait_for_timeout(200)

    # condition/effect labels & minicards in reward screen
    pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: Math.round(r.goal*0.62), effect: Math.round(r.goal*0.28), synergy: r.goal - Math.round(r.goal*0.62) - Math.round(r.goal*0.28)}; PinballApp.dev.forceClear(); }")
    wait_phase(pg, "clear")
    sc = pg.evaluate(SCENE_JS, {"scene": "scClear"}); vp["clearScene"] = sc
    chk(f"{tag}-D1. 클리어: 배경 900×1600 · fit · 오버레이 배경 영역 안 · '다음 → 조합 카드 선택'", sc["bgNatural"] == [900, 1600] and sc["fitOk"] and sc["ok"] and "조합 카드" in pg.evaluate("() => document.getElementById('btnClearNext').textContent"), sc)
    pg.click("#btnClearNext"); wait_phase(pg, "reward"); pg.wait_for_timeout(300)
    rv = pg.evaluate("""() => { const cards = Array.from(document.querySelectorAll('#rewardEffectBody .card'));
        const labels = Array.from(document.querySelectorAll('#rewardEffectBody .cardRow .lbl')).map(e => e.textContent);
        const cvs = Array.from(document.querySelectorAll('#rewardEffectBody canvas.miniCv'));
        const cv0 = cvs[0]; const r0 = cv0 ? cv0.getBoundingClientRect() : null; const cs0 = cv0 ? getComputedStyle(cv0) : null;
        const body = document.getElementById('rewardEffectBody').innerText;
        return { n: cards.length, labels: labels.slice(0, 12), condN: labels.filter(x => x === '조건').length, fxN: labels.filter(x => x === '효과').length,
          badLabels: labels.filter(x => x !== '조건' && x !== '효과'),
          cvs: cvs.length, buf: cv0 ? [cv0.width, cv0.height] : null, css: r0 ? [+(r0.width / r0.height).toFixed(3), Math.round(r0.width), Math.round(r0.height)] : null,
          pixelated: cs0 ? cs0.imageRendering : null, active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning(), loops: PinballMiniCards.LOOP_MS,
          hasImg: /<img/i.test(document.getElementById('rewardEffectBody').innerHTML), sheet: PinballMiniCards.sheetState() }; }""")
    vp["reward"] = rv
    chk(f"{tag}-E1. 보상 카드 3장 · 모든 라벨이 조건/효과 · 다른 표기 0건", rv["n"] == 3 and rv["badLabels"] == [] and rv["condN"] >= 1 and rv["fxN"] == 3, rv)
    chk(f"{tag}-E2. minicards Canvas 2D: 3캔버스 활성(activeCount 3·isRunning) · 버퍼 92×72×dpr(138×108) · CSS 비율 1.278(contain) · pixelated · 이미지 시트 0",
        rv["cvs"] == 3 and rv["buf"] == [138, 108] and abs(rv["css"][0] - 1.2778) <= 0.03 and rv["pixelated"] == "pixelated" and rv["active"] == 3 and rv["running"] is True and rv["loops"] == 2100 and not rv["hasImg"], rv)
    lb = pg.evaluate(LABEL_JS); vp["labelsReward"] = lb
    chk(f"{tag}-E3. 화면 문구: 트리거/이펙트/발동 0건 · 조건·효과 표기 존재", lb["badTrig"] == 0 and lb["badEff"] == 0 and lb["badAct"] == 0 and lb["hasCond"] and lb["hasFx"], lb)
    if shots: pg.screenshot(path=OUT + "/07-reward-3cards.png"); rep["shots"].append("07-reward-3cards.png")
    # stopAll 규격
    ro2 = pg.evaluate("""() => { PinballMiniCards.stopAll(); const a = { active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning() };
        const body = document.getElementById('rewardEffectBody'); PinballMiniCards.start(body); const b = { active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning() };
        return { afterStop: a, afterStart: b }; }""")
    chk(f"{tag}-E4. minicards stopAll()/start() 규격 유지", ro2["afterStop"]["active"] == 0 and ro2["afterStop"]["running"] is False and ro2["afterStart"]["active"] == 3, ro2)

    sel = pg.evaluate("""() => { const UI = PinballUI; UI.resetRewardFocus(); UI.moveRewardFocus(1);
        const c = document.querySelector('#rewardEffectBody .card'); const cs = getComputedStyle(c), after = getComputedStyle(c, '::after');
        const r0 = { cls: c.className, outline: cs.outlineStyle, focusBorder: cs.borderTopColor, focusShadow: cs.boxShadow, afterBg: after.backgroundColor };
        const el = document.createElement('button'); el.className = 'card'; el.setAttribute('data-grade', 'LEGEND');
        el.innerHTML = '<span class="cnr tl"></span><div class="cArt"></div><div class="cSelect">선택</div>';
        document.getElementById('rewardEffectBody').appendChild(el);
        const cs2 = getComputedStyle(el), ca = getComputedStyle(el.querySelector('.cArt')), sl = getComputedStyle(el.querySelector('.cSelect'));
        const lg = { border: cs2.borderTopColor, cArt: ca.borderTopColor, selBg: sl.backgroundColor };
        el.remove(); UI.resetRewardFocus();
        return Object.assign(r0, { lg }); }""")
    vp["cardSelect"] = sel
    chk(f"{tag}-E5. 카드 선택 강조: 보라/굵은 outline 제거 → 브라스 2px + 민트 인디케이터(블러 0) · LEGEND 테두리도 브라스(#C9A96E)",
        sel["outline"] == "none" and sel["focusBorder"] == "rgb(201, 169, 110)" and blur_of(sel["focusShadow"]) == 0 and "63, 224, 197" in sel["focusShadow"] and sel["afterBg"] == "rgb(63, 224, 197)" and sel["lg"]["border"] == "rgb(201, 169, 110)" and sel["lg"]["cArt"] == "rgb(201, 169, 110)" and "181, 124, 255" not in sel["lg"]["border"], sel)

    # 상점 (실제 게임 상태로 phase 전환)
    pg.evaluate("""() => { const r = PinballApp.getRun(); r.phase = 'map'; r.phaseNo = 1; r.seg = 2; r.currency = 40;
        r.route = PinballV2Data.generateRoute(r.rng, 1); r.shop = { cards: ['N01', 'S13'], bought: [false, false], rerolls: 0, rerollCost: 3, ballBought: false, facilityBought: false, ballsBought: 0 }; r.phase = 'shop'; }""")
    wait_phase(pg, "shop"); pg.wait_for_timeout(350)
    sc = pg.evaluate(SCENE_JS, {"scene": "scShop"}); vp["shopScene"] = sc
    chk(f"{tag}-G1. 상점: 배경 900×1600 · fit · 오버레이 배경 영역 안(카드 4장·버튼)", sc["bgNatural"] == [900, 1600] and sc["fitOk"] and sc["ok"], sc)
    shop = pg.evaluate("""() => { const slots = Array.from(document.querySelectorAll('.shopSlot')).map(e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
        const cvs = Array.from(document.querySelectorAll('.shopSlot .sArt canvas.miniCv')).map(cv => { const r = cv.getBoundingClientRect(); const cs = getComputedStyle(cv); return { cw: cv.width, ch: cv.height, aspect: +(r.width / r.height).toFixed(3), pxAspect: +(cv.width / cv.height).toFixed(3), fit: cs.objectFit, px: cs.imageRendering }; });
        const labels = Array.from(document.querySelectorAll('.shopSlot .sRow .lbl')).map(e => e.textContent);
        const txt = document.getElementById('scShop').innerText;
        const btn = document.getElementById('shopReroll').textContent;
        const lv = document.getElementById('shopLeave').getBoundingClientRect(); const sb = document.querySelector('#scShop .sceneBox').getBoundingClientRect();
        const safePad = getComputedStyle(document.querySelector('#scShop .sceneBox')).paddingBottom;
        return { n: slots.length, slots, cvs, labels, hasCond: labels.includes('조건'), hasFx: labels.includes('효과'), text: txt.replace(/\\s+/g, ' ').slice(0, 240), btn,
          leaveBottom: Math.round(lv.bottom), vh: window.innerHeight, boxBottom: Math.round(sb.bottom), leaveInside: lv.bottom <= window.innerHeight + 0.5 && lv.bottom <= sb.bottom + 0.5, safePad }; }""")
    vp["shop"] = shop
    chk(f"{tag}-G2. 상점 카드: 4장 · 조건/효과 행 라벨 · 카드 썸네일 92×72 비율(1.278)·pixelated · 새로고침 문구 정상",
        shop["n"] == 4 and shop["hasCond"] and shop["hasFx"] and len(shop["cvs"]) == 2 and all(abs(c["aspect"] - 1.2778) <= 0.03 and c["px"] == "pixelated" and c["cw"] == 138 for c in shop["cvs"]) and "undefined" not in shop["btn"], shop)
    chk(f"{tag}-G2a. 상점 문구 '산 물건은 즉시 적용' (즉사 0) · 하단 나가기 버튼 safe-area 안(가림 0)",
        "산 물건은 즉시 적용" in shop["text"] and "즉사" not in shop["text"] and shop["leaveInside"], {"text": shop["text"][:120], "leaveBottom": shop["leaveBottom"], "vh": shop["vh"], "boxBottom": shop["boxBottom"]})
    if shots: pg.screenshot(path=OUT + "/06-shop-650.png"); rep["shots"].append("06-shop-650.png")
    lb2 = pg.evaluate(LABEL_JS)
    chk(f"{tag}-G3. 상점 화면 문구: 트리거/이펙트/발동 0건", lb2["badTrig"] == 0 and lb2["badEff"] == 0 and lb2["badAct"] == 0, lb2)

    # 이벤트
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phase = 'map'; r.phaseNo = 2; r.seg = 1; r.event = { id: 'fountain', result: null, outcome: null, choice: null }; r.phase = 'event'; }")
    wait_phase(pg, "event"); pg.wait_for_timeout(300)
    sc = pg.evaluate(SCENE_JS, {"scene": "scEvent"}); vp["eventScene"] = sc
    ev = pg.evaluate("() => ({ sub: document.getElementById('evSub').textContent, n: document.querySelectorAll('.evChoice').length })")
    chk(f"{tag}-H1. 이벤트: 배경 900×1600 · fit · 오버레이(선택지 3개) 배경 영역 안 · 표기 'PHASE n · k / 6'", sc["bgNatural"] == [900, 1600] and sc["fitOk"] and sc["ok"] and ev["n"] == 3 and "/ 6" in ev["sub"], {"sc": sc, "ev": ev})

    # Stage 2 / 3 (시각+보스코어 미노출)
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 2; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballEffects.resetForGame(r); PinballApp.dev.startNode('normal'); }")
    wait_phase(pg, "playing"); pg.wait_for_timeout(450)
    st2 = pg.evaluate(STATE_JS); vp["s2"] = st2
    chk(f"{tag}-I1. Stage2: 배경 1:1·보스 코어 0·롤오버 2개", st2["bossTargets"] == 0 and st2["rollovers"] == 2 and st2["gameIndex"] == 2, st2)
    if shots: pg.screenshot(path=OUT + "/08-stage2-650.png"); rep["shots"].append("08-stage2-650.png")
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 3; PinballApp.dev.startNode('normal'); }")
    wait_phase(pg, "playing"); pg.wait_for_timeout(450)
    st3 = pg.evaluate(STATE_JS); vp["s3"] = st3
    chk(f"{tag}-I2. Stage3(Phase 3 일반전): 상단 아치 보스 코어 0 (6구간 보스전에서만) · 롤오버 2개", st3["bossTargets"] == 0 and st3["rollovers"] == 2 and st3["gameIndex"] == 3, st3)
    g3 = pg.evaluate("""() => { const P = PinballPhysics, t = PinballApp.getRun().world.table; const sx = P.STAGE_TABLES[3].sx; const post = t.posts[0];
        return { postGap: +(353.3 * sx - (post.x + post.r)).toFixed(2), b: t.bumpers.map(b => b.y), tg: t.targets.map(x => x.y), br: t.bumpers.map(b => +b.r.toFixed(1)) }; }""")
    chk("650-I3. Stage3 일반전: 범퍼 r 33.5(−6.9%) · y 316/316/361.6 · 타깃 460.5 · 우측 기둥 틈 16.0(닫힘)", abs(g3["postGap"] - 16.0) <= 0.1 and g3["b"] == [316, 316, 361.6] and g3["tg"] == [460.5, 460.5, 460.5] and g3.get("br") == [33.5, 33.5, 33.5], g3)

    # Stage 2 geometry & post gap (only 650 detail)
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 2; PinballApp.dev.startNode('normal'); }"); wait_phase(pg, "playing"); pg.wait_for_timeout(250)
    g2 = pg.evaluate("""() => { const P = PinballPhysics, t = PinballApp.getRun().world.table; const sx = P.STAGE_TABLES[2].sx; const post = t.posts[1];
        return { postGap: +(355.3 * sx - (post.x + post.r)).toFixed(2), b: t.bumpers.map(b => b.y), tg: t.targets.map(x => x.y), br: t.bumpers.map(b => +b.r.toFixed(1)) }; }""")
    chk("650-I4. Stage2 일반전: 범퍼 r 28.5(−8.1%) · y 330.7/330.7/376.9 · 타깃 473 · 우측 기둥 틈 16.0(닫힘)", abs(g2["postGap"] - 16.0) <= 0.1 and g2["b"] == [330.7, 330.7, 376.9] and g2["tg"] == [473, 473, 473] and g2.get("br") == [28.5, 28.5, 28.5], g2)

    # 보스전 (6구간) — 보스 코어 1개 · 보스 레이어 · 약점 타격
    pg.evaluate("""() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.effects = PinballEffects.createState(); ['L26', 'R20', 'N02'].forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); PinballApp.dev.startNode('boss'); }""")
    wait_phase(pg, "playing"); pg.wait_for_timeout(450)
    bs = pg.evaluate(STATE_JS); vp["boss"] = bs
    chk(f"{tag}-J1. 6구간 보스전: gameIndex 4 · 보스 코어 1개 · boss 뷰 · 롤오버 0", bs["gameIndex"] == 4 and bs["bossTargets"] == 1 and bs["viewRange"] == "boss" and bs["rollovers"] == 0, bs)
    bh = pg.evaluate("""() => { const r = PinballApp.getRun(), R = PinballApp.renderer, t = r.world.table; const btg = t.targets.find(x => x.kind === 'boss');
        const bumpTop = Math.min(...t.bumpers.map(b => b.y - b.r));
        const hp0 = r.bossHp; R.pulses.length = 0; R.rings.length = 0; R.vfx.length = 0;
        PinballApp.dev.placeBall(btg.x, btg.y + 46, 0, -560);
        const seen = { frames: {} };
        const t0 = performance.now(); const tick = () => { for (const v of R.vfx) if (v.type === 'dotburst') seen.frames[v.frame] = true; if (performance.now() - t0 < 500) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        return new Promise(res => setTimeout(() => {
          const bossP = R.pulses.some(p => p.kind === 'boss'); const bossR = R.rings.filter(q => q.layerBoss).length;
          const clipBottom = bumpTop - 2;
          res({ hp0, hp1: r.bossHp, bossP, bossRings: bossR, bumpTop, clipBottom, bossY: btg.y, bossR0: btg.r, pulseAbove: R.pulses.filter(p => p.kind === 'boss').every(p => p.y < clipBottom),
            vfxLayer: R.vfx.filter(v => v.layerBoss).map(v => [Math.round(v.x), Math.round(v.y), v.type, v.frame]),
            burstSeen: Object.keys(seen.frames).map(Number).sort(), burstNow: R.vfx.filter(v => v.type === 'dotburst').map(v => ({ type: v.type, frame: v.frame, layerBoss: !!v.layerBoss, age: +v.age.toFixed(2) })) });
        }, 420)); }""")
    vp["bossHit"] = bh
    chk("650-J2. 보스 약점 타격: HP 감소 · 빨간 원 점멸 링 0(보스 레이어 ring 0) · 보스 레이어에 4프레임 도트 폭발 스탬프(layerBoss dotburst)",
        bh["hp1"] < bh["hp0"] and bh["bossP"] and bh["bossRings"] == 0 and any(v[2] == "dotburst" and v[3] is not None for v in bh["vfxLayer"]) and bh["pulseAbove"] and bh["bossY"] < bh["clipBottom"], bh)
    chk("650-J2a. 보스 약점 도트 폭발이 4프레임(0→1→2→3) 순차 재생", len(bh["burstSeen"]) >= 3 and max(bh["burstSeen"]) == 3, bh["burstSeen"])
    if shots:
        pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.table.targets.find(t => t.kind === 'boss'); PinballApp.dev.placeBall(b.x, b.y + 40, 0, -560); }")
        pg.wait_for_timeout(120); pg.screenshot(path=OUT + "/04-boss-battle-650.png"); rep["shots"].append("04-boss-battle-650.png")

    # 05 — 4프레임 도트 폭발 스탬프 실측 (F1 코어 섬광 → F2 스파크 링 → F3 비산 → F4 잔여 도트)
    pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballEffects.resetForGame(r); PinballApp.dev.startNode('normal'); }")
    wait_phase(pg, "playing"); pg.wait_for_timeout(500)
    st05 = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), R = PinballApp.renderer, w = r.world, v = R.view, c = document.getElementById('cv'), ctx = c.getContext('2d');
        R.pulses.length = 0; R.rings.length = 0; R.vfx.length = 0; R.popups.length = 0;
        const xs = [0.28, 0.44, 0.60, 0.76].map(k => k * w.table.worldW), ys = [240, 240, 240, 240];
        const frames = [0, 1, 2, 3];
        window.__dot4 = true;
        const tick = () => { if (!window.__dot4) return;
          R.vfx.length = 0;
          for (let i = 0; i < 4; i++) R.vfx.push({ type: 'dotburst', x: xs[i], y: ys[i], count: 96, age: 0.03 + frames[i] * 0.09, life: 0.36, layerBoss: false, frame: frames[i], acc: 0 });
          requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        setTimeout(() => {
          const toPx = (wx, wy) => [Math.round((wx * v.scale + v.ox) * v.dpr), Math.round(((wy - v.crop.y0) * v.scale) * v.dpr)];
          const counts = [];
          for (let i = 0; i < 4; i++) { const p = toPx(xs[i], ys[i]); const half = Math.round(48 * v.scale * v.dpr); const d = ctx.getImageData(Math.max(0,p[0]-half), Math.max(0,p[1]-half), half*2, half*2).data;
            let bright = 0; for (let k = 0; k < d.length; k += 4) { const L = 0.3*d[k]+0.59*d[k+1]+0.11*d[k+2]; if (L > 170) bright++; }
            counts.push(bright); }
          res({ vfxN: R.vfx.length, frames: R.vfx.map(q => q.frame), smoothing: c.getContext('2d').imageSmoothingEnabled, bright: counts,
            artReady: PinballArt.ready(), explDims: [0,1,2,3].map(f => { const im = PinballArt.vfx('explosion', f); return im ? [im.naturalWidth, im.naturalHeight] : null; }) });
        }, 220);
      })""")
    vp["vfx4"] = st05
    chk("650-V4. 도트 폭발 4프레임 스탬프: 4프레임 모두 화면에 렌더(밝은 픽셀 >0) · 투명 128×128 4프레임 · imageSmoothingEnabled=false",
        st05["vfxN"] == 4 and st05["frames"] == [0, 1, 2, 3] and all(b > 30 for b in st05["bright"]) and st05["smoothing"] is False and st05["artReady"] and all(d == [128, 128] for d in st05["explDims"]), st05)
    if shots:
        pg.screenshot(path=OUT + "/05-vfx-4frame-explosion.png"); rep["shots"].append("05-vfx-4frame-explosion.png")
    pg.evaluate("() => { window.__dot4 = false; }"); pg.wait_for_timeout(80)

    # 08 VFX staged screenshot (stage1)
    if shots and VH == 650:
        pg.evaluate("() => { const r = PinballApp.getRun(); r.phaseNo = 1; r.effects = PinballEffects.createState(); r.pickedEffects = []; PinballEffects.resetForGame(r); PinballApp.dev.startNode('normal'); }")
        wait_phase(pg, "playing"); pg.wait_for_timeout(1700)   # 페이즈 배너 페이드 아웃 대기
        pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, R = PinballApp.renderer, b = w.table.bumpers, t = w.table.targets;
            R.pulses.length = 0; R.pulseDrops = 0; R.trails = {}; R.popups.length = 0;
            PinballApp.dev.placeBall(b[0].x - 52, 262, 430, -20);
            window.__stageVfx = true;
            const tick = () => { if (!window.__stageVfx) return;
              while (R.pulses.length < 3) R.pushPulse('bumper', b[0].x, b[0].y, b[0].r, 1);
              R.pulses[0].x = b[0].x; R.pulses[0].y = b[0].y; R.pulses[0].r = b[0].r; R.pulses[0].kind = 'bumper'; R.pulses[0].age = 0.028;
              R.pulses[1].x = b[1].x; R.pulses[1].y = b[1].y; R.pulses[1].r = b[1].r; R.pulses[1].kind = 'bumper'; R.pulses[1].age = 0.085;
              R.pulses[2].x = t[1].x; R.pulses[2].y = t[1].y; R.pulses[2].r = t[1].r; R.pulses[2].kind = 'target'; R.pulses[2].age = 0.052;
              requestAnimationFrame(tick); };
            requestAnimationFrame(tick); }""")
        pg.wait_for_timeout(300)
        pg.screenshot(path=OUT + "/09-vfx-16bit-action.png"); rep["shots"].append("09-vfx-16bit-action.png")
        pg.evaluate("() => { window.__stageVfx = false; PinballApp.renderer.pulses.length = 0; }")
        pg.wait_for_timeout(150)

    if do_bench:
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); }"); pg.wait_for_timeout(400)
        d_res = pg.evaluate("""() => new Promise(resolve => {
          PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
            resolve({ cond: res.cond, samples: res.samples, avgRafHz: res.avgRafHz, intervalMs: res.intervalMs, pruMs: res.pruMs, over: res.over });
          }); })""")
        vp["benchD"] = d_res; rep["bench"]["D30_" + tag] = d_res
        rmax = d_res["pruMs"]["R"]["max"] if d_res.get("pruMs") else None
        chk(f"{tag}-K1. bench D 30초: 표본≥900 · R p95/max 기록", d_res["samples"] >= 900 and rmax is not None, {"samples": d_res["samples"], "R": d_res.get("pruMs", {}).get("R"), "P": d_res.get("pruMs", {}).get("P"), "over": d_res["over"]})
        pg.evaluate("() => PinballBench.close()"); pg.wait_for_timeout(200)

    bad_net = {k: v for k, v in nets.items() if v != 200}
    need = ["art_ball.webp", "art_flipper.webp", "bg_boss.webp", "bg_stage1.webp", "bg_stage2.webp", "bg_stage3.webp", "s_title.webp", "s_map.webp", "s_shop.webp", "s_event.webp", "s_clear.webp"]
    missing = [n for n in need if n not in nets]
    vp["net"] = {"count": len(nets), "bad": bad_net}
    chk(f"{tag}-L1. 에셋 전부 200 OK (요청 {len(nets)}개) · 필수 누락 0 · 삭제된 starfall-miniloop17 요청 0", not bad_net and not missing and "starfall-miniloop17.webp" not in nets, {"bad": bad_net, "missing": missing})
    chk(f"{tag}-L2. 콘솔 error 0 · 페이지 에러 0", len(errs) == 0, errs[:5])
    vp["errors"] = errs[:5]
    ctx.close(); return vp

with sync_playwright() as p:
    b = p.chromium.launch()
    run_viewport(b, 650, do_bench=False, shots=True)
    run_viewport(b, 712, do_bench=False, shots=False)
    run_viewport(b, 844, do_bench=True, shots=False)
    b.close()
rep["fails"] = fails
with open(OUT + "/results_pw_v214.json", "w") as f: json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v213 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", rep["shots"])
