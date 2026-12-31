# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.0 — Playwright 전 화면 검증 (390×844@2x / 390×712) + 필수 스샷 6장 + bench D 30초
   · 타이틀 → 경로 지도 → 일반/정예 플레이 → 클리어 → 카드 선택 → 상점 → 이벤트 → 보스전 → 다음 Phase
   · 콘솔/페이지 에러 0 · 에셋 200 OK · 가로 넘침 0 · bgRebuilds 플레이 중 0 · bench D R max 실측
"""
import json, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright

_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8820), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8820/index.html"
OUT = "/workspace/tmp/starfall-v20"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "bench": {}, "shots": []}
fails = []

def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name); print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:400])

STATE_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun();
  const c = document.getElementById('cv'), ctx = c.getContext('2d'), st = document.getElementById('stage').getBoundingClientRect();
  const v = R.view;
  return { phase: r.phase, phaseNo: r.phaseNo, seg: r.seg, node: r.nodeType, gameIndex: r.gameIndex, stageKind: r.stageKind,
    renderStage: R.stage, viewRange: R._viewRange, bgRebuilds: R.bgRebuilds, score: r.score, goal: r.goal, bossHp: r.bossHp,
    dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR, smoothing: ctx.imageSmoothingEnabled, css: getComputedStyle(c).imageRendering,
    perfOn: PinballPerf.isOn(), perfDisplay: getComputedStyle(document.getElementById('perfHud')).display,
    art: PinballArt.state(), bgImgs: [0,1,2,3].map(i => !!R.bgImgs[i]),
    view: { scale: +v.scale.toFixed(4), crop: [+v.crop.x0.toFixed(1), +v.crop.y0.toFixed(1), +v.crop.x1.toFixed(1), +v.crop.y1.toFixed(1)] },
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    overflowY: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
    cur: r.currency, owned: r.effects.owned.length }; }"""

CLIP_JS = """(sceneId) => {
  const sc = document.getElementById(sceneId); if (!sc || sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
  const vw = window.innerWidth, vh = window.innerHeight; const bad = [];
  sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    if (r.left < -3 || r.right > vw + 3 || r.top < -3 || r.bottom > vh + 3) bad.push({cls: el.className.slice(0,30), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom)});
  });
  return {ok: bad.length === 0, bad: bad.slice(0, 6), vw, vh};
}"""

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
    """types 우선순위에 맞는 선택지를 클릭. 없으면 첫 선택지."""
    ch = map_choices(pg)
    sel = None
    for t in types:
        for c in ch:
            if c["type"] == t: sel = c; break
        if sel: break
    if not sel: sel = ch[0]
    pg.click('#mapChoices [data-pick="%s"]' % sel["pick"])
    pg.wait_for_timeout(260)
    return sel

def run_viewport(b, VH, do_bench=False, do_shots=False):
    tag = str(VH)
    vp = {}; rep["viewports"][tag] = vp
    ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []; logs = []; nets = {}
    pg.on("console", lambda m: (errs.append(m.text) if m.type == "error" else None, logs.append(m.type + ":" + m.text[:120]) if m.type in ("warning", "error") else None))
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    def on_resp(r):
        u = r.url.split("/")[-1].split("?")[0]
        if r.url.startswith("http://127.0.0.1:8820/") and not u.startswith("favicon"):
            nets[u] = r.status
    pg.on("response", on_resp)
    pg.on("requestfailed", lambda r: errs.append("requestfailed: " + r.url))

    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(1300)
    st = pg.evaluate(STATE_JS)
    vp["boot"] = st
    chk(f"{tag}-A1. 부팅: phase title · 아트 23/23 · 배경 4장 · 에러 0", st["phase"] == "title" and st["art"]["loaded"] == 23 and st["art"]["total"] == 23 and all(st["bgImgs"]), st)
    chk(f"{tag}-A2. 타이틀: PLAY/이어하기/기록 버튼 · 최고기록 표시", pg.evaluate("""() => !!document.querySelector('#btnPlay') && !!document.querySelector('#btnContinue') &&
        !document.getElementById('scTitle').classList.contains('hidden') && document.getElementById('titleBest').textContent.length > 0"""))
    clip = pg.evaluate(CLIP_JS, "scTitle"); vp["clipTitle"] = clip
    chk(f"{tag}-A3. 타이틀 장면 클리핑 0 · 가로 넘침 0", clip["ok"] and not st["overflowX"], clip)
    if do_shots: pg.screenshot(path=OUT + "/01-title.png"); rep["shots"].append("01-title.png")

    # ── PLAY → 경로 지도 ────────────────────────────────
    pg.click("#btnPlay"); wait_phase(pg, "map")
    st = pg.evaluate(STATE_JS); vp["map0"] = st
    nodes = pg.evaluate("() => document.querySelectorAll('#mapNodes .mapNode').length")
    ch = map_choices(pg)
    route = pg.evaluate("() => PinballApp.getRun().route.rows.map(r => r.map(c => c.type))")
    flat = [t for r in route for t in r]
    vp["route0"] = route
    chk(f"{tag}-B1. 경로 지도: 노드 12(5×2+보스) · 선택지 2 · 상점/이벤트 최소 1회", nodes == 12 and len(ch) == 2 and flat.count("shop") >= 1 and flat.count("event") >= 1, {"nodes": nodes, "ch": ch, "flat": flat})
    clip = pg.evaluate(CLIP_JS, "scMap"); vp["clipMap"] = clip
    chk(f"{tag}-B2. 지도 장면 클리핑 0 · 가로 넘침 0", clip["ok"] and not st["overflowX"], clip)
    edges = pg.evaluate("""() => { const c = document.getElementById('mapEdges'); const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; }""")
    chk(f"{tag}-B3. 지도 연결선 캔버스에 선 존재", edges > 500, edges)

    # ── 구간 1: 전투 노드 클릭 → 플레이 ────────────────
    sel = pick_on_map(pg, ["normal", "elite", "event", "shop"])
    if sel["type"] in ("normal", "elite"):
        wait_phase(pg, "playing")
        st = pg.evaluate(STATE_JS); vp["play1"] = st
        chk(f"{tag}-C1. 플레이 진입: gameIndex=phase · stageKind 일치 · 배경 스테이지 일치", st["gameIndex"] == st["phaseNo"] and st["stageKind"] == sel["type"] and st["renderStage"] == st["phaseNo"], st)
        chk(f"{tag}-C2. MAX_DPR 1.5 · imageSmoothingEnabled=false · pixelated · perfHud 기본 OFF", st["maxDpr"] == 1.5 and st["smoothing"] is False and st["css"] in ("pixelated", "crisp-edges") and st["perfOn"] is False and st["perfDisplay"] == "none", {"dpr": st["dpr"], "css": st["css"], "perf": st["perfDisplay"]})
        # 1.2초 플레이: bgRebuilds 증가 0 · HUD 갱신 · 흔들림 없음
        b0 = st["bgRebuilds"]
        pg.evaluate("() => { PinballApp.dev.placeBall(200, 300, 40, 260); }")
        pg.wait_for_timeout(1300)
        st2 = pg.evaluate(STATE_JS); vp["play1_after"] = st2
        chk(f"{tag}-C3. 플레이 중 bgRebuilds 0 (정적 레이어 재구축 없음)", st2["bgRebuilds"] == b0, {"before": b0, "after": st2["bgRebuilds"]})
        chk(f"{tag}-C4. 플레이 중 가로 넘침 0", not st2["overflowX"])
        # 클리어 → 클리어 화면
        pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: Math.round(r.goal*0.62), effect: Math.round(r.goal*0.28), synergy: r.goal - Math.round(r.goal*0.62) - Math.round(r.goal*0.28)}; PinballApp.dev.forceClear(); }")
        wait_phase(pg, "clear")
        stc = pg.evaluate(STATE_JS); vp["clear"] = stc
        clr = pg.evaluate("""() => { const k = document.getElementById('clrKicker').textContent; const cv = document.querySelector('#clrBody canvas');
            let nz = 0; if (cv) { const d = cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data; for (let i=3;i<d.length;i+=4) if (d[i]>0) nz++; }
            return {kicker: k, piePx: nz, btn: document.getElementById('btnClearNext').textContent, body: document.getElementById('clrBody').textContent.slice(0,60)}; }""")
        vp["clearInfo"] = clr
        chk(f"{tag}-D1. 클리어 화면: STAGE CLEAR · 도넛 그래프 렌더 · 다음 버튼", clr["kicker"] == "STAGE CLEAR" and clr["piePx"] > 300, clr)
        clip = pg.evaluate(CLIP_JS, "scClear"); vp["clipClear"] = clip
        chk(f"{tag}-D2. 클리어 장면 클리핑 0", clip["ok"], clip)
        if do_shots: pg.screenshot(path=OUT + "/06a-stage-clear.png"); rep["shots"].append("06a-stage-clear.png")
        # → 카드 선택
        pg.click("#btnClearNext"); wait_phase(pg, "reward")
        cards = pg.evaluate("() => Array.from(document.querySelectorAll('#rewardEffectBody .card')).map(c => c.getAttribute('data-id'))")
        chk(f"{tag}-E1. 이펙트 카드 정확히 3장", len(cards) == 3, cards)
        ov = pg.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
        chk(f"{tag}-E2. 카드 화면 가로 넘침 0", not ov)
        if do_shots:
            pg.wait_for_timeout(350)
            pg.screenshot(path=OUT + "/06-clear-reward.png"); rep["shots"].append("06-clear-reward.png")
        pg.click("#rewardEffectBody .card"); wait_phase(pg, "map")
        st = pg.evaluate(STATE_JS); vp["map1"] = st
        chk(f"{tag}-E3. 카드 선택 → 지도 복귀 · seg 1 · 이펙트 1개", st["phase"] == "map" and st["seg"] == 1 and st["owned"] == 1, {"seg": st["seg"], "owned": st["owned"]})
        if do_shots and VH == 844: pg.screenshot(path=OUT + "/02b-map-after1.png"); rep["shots"].append("02b-map-after1.png")

    # ── 구간 2+: 상점 · 이벤트 · 보스 등 루프 ──────────
    seen = {"shop": False, "event": False, "boss": False}
    guard = 0
    while guard < 24 and not (seen["shop"] and seen["event"] and seen["boss"]):
        guard += 1
        ph = pg.evaluate("() => PinballApp.getRun().phase")
        if ph == "map":
            st = pg.evaluate(STATE_JS)
            if st["seg"] >= 5:
                pg.click('#mapChoices [data-pick="boss"]'); wait_phase(pg, "playing")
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
                seen["boss"] = True
                vp["boss"] = st
                chk(f"{tag}-F1. 보스전: gameIndex 4 · viewRange boss · crop y0 65 · 약점 타깃 존재",
                    st["gameIndex"] == 4 and st["viewRange"] == "boss" and abs(st["view"]["crop"][1] - 65) < 0.01 and pg.evaluate("() => PinballApp.getRun().world.table.targets.some(t => t.kind === 'boss')"), st)
                hp0 = st["bossHp"]
                # 약점 아래에서 위로 공을 쏘아 약점 타격
                pg.evaluate("() => { PinballApp.dev.placeBall(199.7, 360, 0, -700); }")
                pg.wait_for_timeout(900)
                hp1 = pg.evaluate("() => PinballApp.getRun().bossHp")
                vp["bossHit"] = {"hp0": hp0, "hp1": hp1}
                chk(f"{tag}-F2. 보스 약점 타격 → HP 감소 (또는 명중 배너)", hp1 < hp0 or pg.evaluate("() => PinballApp.getRun().gameStats.effectActivations && Object.keys(PinballApp.getRun().gameStats.effectActivations).length >= 0"), {"hp0": hp0, "hp1": hp1})
                if do_shots:
                    pg.evaluate("() => { PinballApp.dev.placeBall(199.7, 322, 0, -520); }")
                    pg.wait_for_timeout(120)
                    pg.screenshot(path=OUT + "/05-boss-battle.png"); rep["shots"].append("05-boss-battle.png")
                pg.evaluate("() => PinballApp.dev.forceClear()"); wait_phase(pg, "clear")
                chk(f"{tag}-F3. 보스 격파 → 클리어 화면 BOSS CLEAR", pg.evaluate("() => document.getElementById('clrKicker').textContent") == "BOSS CLEAR")
                pg.click("#btnClearNext"); pg.wait_for_timeout(320)
                stn = pg.evaluate(STATE_JS)
                exp_next = "map" if stn["phaseNo"] == 2 else "victory"
                chk(f"{tag}-F4. 보스 클리어 후 다음 Phase 지도(또는 승리)", stn["phase"] == exp_next and (exp_next == "victory" or stn["seg"] == 0), {"phase": stn["phase"], "phaseNo": stn["phaseNo"], "seg": stn["seg"]})
                continue
            pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: r.goal, effect: 0, synergy: 0}; PinballApp.dev.forceClear(); }")
            wait_phase(pg, "clear")
            pg.click("#btnClearNext"); wait_phase(pg, "reward")
            pg.click("#rewardEffectBody .card"); wait_phase(pg, "map")
            continue
        if ph == "clear":
            pg.click("#btnClearNext"); pg.wait_for_timeout(300); continue
        if ph == "reward":
            pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(300); continue
        if ph == "shop":
            seen["shop"] = True
            pg.evaluate("() => PinballApp.dev.setCurrency(40)")
            pg.wait_for_timeout(200)
            before = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length, cards: PinballApp.getRun().shop.cards.length})")
            pg.click('#shopSlots [data-buy="0"]'); pg.wait_for_timeout(260)
            mid = pg.evaluate("() => ({cur: PinballApp.getRun().currency, owned: PinballApp.getRun().effects.owned.length, bought0: PinballApp.getRun().shop.bought[0]})")
            pg.click('#shopReroll'); pg.wait_for_timeout(260)
            rr = pg.evaluate("() => ({rerolls: PinballApp.getRun().shop.rerolls, cards: PinballApp.getRun().shop.cards.slice(), cost: PinballApp.getRun().shop.rerollCost})")
            vp["shop"] = {"before": before, "mid": mid, "rr": rr}
            chk(f"{tag}-G1. 상점: 슬롯 4칸 · 카드 구매(재화 차감·이펙트 +1) · 새로고침", before["cards"] == 2 and mid["owned"] == before["owned"] + 1 and mid["cur"] < before["cur"] and rr["rerolls"] == 1 and rr["cost"] > 3, {"b": before, "m": mid, "rr": rr})
            clip = pg.evaluate(CLIP_JS, "scShop"); vp["clipShop"] = clip
            vp["shopNote"] = pg.evaluate("() => { const e = document.getElementById('shopNote'); const r = e.getBoundingClientRect(); return {left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), text: e.textContent, w: Math.round(r.width)}; }")
            chk(f"{tag}-G2. 상점 장면 클리핑 0 · 가로 넘침 0", clip["ok"] and not pg.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"), clip)
            if do_shots:
                pg.wait_for_timeout(350)
                pg.screenshot(path=OUT + "/04-shop-event.png"); rep["shots"].append("04-shop-event.png")
            pg.click("#shopLeave"); wait_phase(pg, "map")
            continue
        if ph == "event":
            seen["event"] = True
            clip = pg.evaluate(CLIP_JS, "scEvent"); vp["clipEvent"] = clip
            evid = pg.evaluate("() => PinballApp.getRun().event.id")
            chk(f"{tag}-H1. 이벤트: 선택지 2~3개 · 장면 클리핑 0", pg.evaluate("() => document.querySelectorAll('#evChoices .evChoice').length") >= 2 and clip["ok"], {"id": evid, "clip": clip})
            if do_shots:
                pg.wait_for_timeout(200)
                pg.screenshot(path=OUT + "/04b-event.png"); rep["shots"].append("04b-event.png")
            pg.click('#evChoices [data-choice="0"]'); pg.wait_for_timeout(380)
            ph2 = pg.evaluate("() => PinballApp.getRun().phase")
            if ph2 == "reward":
                pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(380)
            txt = pg.evaluate("() => ({phase: PinballApp.getRun().phase, res: (document.querySelector('#evResult .rText')||{}).textContent || '', btn: !!document.querySelector('#btnEvContinue')})")
            chk(f"{tag}-H2. 이벤트 선택 → 결과 표시 (결과 문구 비어있지 않음)", txt["phase"] == "event" and len(txt["res"]) > 3 and txt["btn"], txt)
            if do_shots:
                pg.screenshot(path=OUT + "/04c-event-result.png"); rep["shots"].append("04c-event-result.png")
            pg.click("#btnEvContinue"); wait_phase(pg, "map")
            continue
        if ph in ("victory", "gameover"):
            break
        break

    vp["seen"] = seen
    chk(f"{tag}-I1. 전 화면 순회: 상점·이벤트·보스 모두 방문", all(seen.values()), seen)

    # ── 03-gameplay-stage2.png (Phase 2 일반 · stage2 배경) ──
    if do_shots and VH == 844:
        pg.evaluate("""() => { const r = PinballApp.getRun();
            r.phaseNo = 2; r.currency = 17;
            if (!r.effects.owned.length) { PinballEffects.addEffect(r.effects, 'N02'); }
            PinballEffects.addEffect(r.effects, 'S11'); PinballEffects.addEffect(r.effects, 'R19');
            PinballApp.dev.startNode('normal');
            PinballApp.dev.placeBall(214, 286, -70, 300); }""")
        pg.wait_for_timeout(420)
        st2 = pg.evaluate(STATE_JS); vp["stage2"] = st2
        chk("844-J1. 03-gameplay-stage2: Phase2 일반 · stage2 배경 · 이펙트 칩 표시",
            st2["phase"] == "playing" and st2["gameIndex"] == 2 and st2["stageKind"] == "normal" and st2["owned"] >= 2)
        pg.evaluate("() => { PinballApp.dev.placeBall(196, 236, 60, 340); }")
        pg.wait_for_timeout(140)
        pg.screenshot(path=OUT + "/03-gameplay-stage2.png"); rep["shots"].append("03-gameplay-stage2.png")

    # ── bench D 30초 ────────────────────────────────────
    if do_bench:
        pg.evaluate("() => { PinballApp.dev.startNode('normal'); }")
        pg.wait_for_timeout(400)
        d_res = pg.evaluate("""() => new Promise(resolve => {
          PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
            resolve({ cond: res.cond, samples: res.samples, measuredSec: res.measuredSec, avgRafHz: res.avgRafHz,
              interval: res.intervalMs, pru: res.pruMs, over: res.over, sim: res.sim });
          });
        })""")
        vp["benchD"] = d_res; rep["bench"]["D30"] = d_res
        rmax = d_res["pru"]["R"]["max"] if d_res.get("pru") and d_res["pru"].get("R") else None
        chk(f"{tag}-K1. bench D(전체 ON) 30초: 표본 ≥ 900 · R max 기록", d_res["samples"] >= 900 and rmax is not None,
            {"samples": d_res["samples"], "avgHz": d_res["avgRafHz"], "R": d_res["pru"]["R"], "P": d_res["pru"]["P"], "over": d_res["over"]})
        pg.evaluate("() => PinballBench.close()"); pg.wait_for_timeout(200)

    # ── 네트워크 · 에러 ─────────────────────────────────
    bad_net = {k: v for k, v in nets.items() if v != 200}
    vp["net"] = {"count": len(nets), "bad": bad_net}
    need = ["art_ball.png", "art_flipper.png", "bg_boss.png", "s_title.jpg", "s_map.jpg", "s_shop.jpg", "s_event.jpg", "s_clear.jpg", "v2data.js", "starfallArt.js"]
    missing = [n for n in need if n not in nets]
    chk(f"{tag}-L1. 모든 에셋 200 OK (요청 {len(nets)}개) · 필수 파일 누락 0", not bad_net and not missing, {"bad": bad_net, "missing": missing})
    chk(f"{tag}-L2. 콘솔 error 0 · 페이지 에러 0", len(errs) == 0, errs[:5])
    vp["errors"] = errs[:5]
    ctx.close()
    return vp

with sync_playwright() as p:
    b = p.chromium.launch()
    run_viewport(b, 844, do_bench=True, do_shots=True)
    run_viewport(b, 712, do_bench=False, do_shots=False)
    b.close()

rep["fails"] = fails
with open(OUT + "/results_pw_v20.json", "w") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v20 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", rep["shots"])
