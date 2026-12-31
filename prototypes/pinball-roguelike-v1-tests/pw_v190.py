# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.9.0 — 첨부 3스테이지 배경 PNG 직접 출력 + 실시간 레이어 + 스샷 5장 + bench D (Playwright 실측)
   · 390×844 @2x (스샷 5장: /workspace/tmp/starfall-v6/) · 390×712 (레이아웃/에러 검증)
   · 콘솔/페이지 에러 0 · bg_stage1~3.png 3장 HTTP 200 · bgRebuilds 플레이 중 0
   · imageSmoothingEnabled=false · image-rendering: pixelated · MAX_DPR 1.5 · #perfHud 기본 OFF
   · bench D(전체 ON) 30초 R max 실측
"""
import json, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright

_ROOT = "/workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1"
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8796), functools.partial(_Quiet, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8796/index.html"
OUT = "/workspace/tmp/starfall-v6"
MY = "/workspace/tmp/pinball-v1.9.0"
os.makedirs(OUT, exist_ok=True); os.makedirs(MY, exist_ok=True)
rep = {"viewports": {}, "checks": [], "bench": {}, "shots": []}
fails = []
def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name); print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:500])

def wait_phase(pg, phase, timeout=3000):
    pg.wait_for_function("(ph) => PinballApp.getRun().phase === ph", arg=phase, timeout=timeout)
    pg.wait_for_timeout(120)

def next_game(pg):
    pg.evaluate("() => PinballApp.dev.forceClear()")
    wait_phase(pg, "result")
    pg.evaluate("() => PinballUI.handlers.onAdvance()")
    wait_phase(pg, "rewardEffect")
    pg.wait_for_timeout(250)
    pg.click("#rewardEffectBody .card")
    pg.wait_for_timeout(500)
    wait_phase(pg, "playing")

STATE_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun(), P = PinballApp.modules.P;
  const c = document.getElementById('cv'), ctx = c.getContext('2d'), st = document.getElementById('stage').getBoundingClientRect();
  const v = R.view;
  return { phase: r.phase, gameIndex: r.gameIndex, stageKind: r.stageKind, renderStage: R.stage, bgRebuilds: R.bgRebuilds,
    score: r.score, dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR,
    smoothing: ctx.imageSmoothingEnabled, css: getComputedStyle(c).imageRendering,
    cvPx: [c.width, c.height], cvCss: [Math.round(st.width), Math.round(st.height)],
    perfOn: PinballPerf.isOn(), perfDisplay: getComputedStyle(document.getElementById('perfHud')).display,
    view: { scale: +v.scale.toFixed(4), crop: [ +v.crop.x0.toFixed(1), +v.crop.y0.toFixed(1), +v.crop.x1.toFixed(1), +v.crop.y1.toFixed(1) ] },
    overlapX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    balls: r.world ? r.world.balls.map(b => ({ x: +b.x.toFixed(1), y: +b.y.toFixed(1), vx: +b.vx.toFixed(0), vy: +b.vy.toFixed(0) })) : [],
    bgImgs: (function(){ const o = PinballApp.renderer; return null; })() };
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for VH in (844, 712):
        tag = str(VH)
        vp = {}; rep["viewports"][tag] = vp
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        logs, errs = [], []
        nets = {}
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        def _on_resp(resp):
            u = resp.url.rsplit("/", 1)[-1]
            if u.endswith(".png") or "/api/" in u:
                try: nets[u] = {"status": resp.status, "len": len(resp.body()) if resp.ok else 0}
                except Exception: nets[u] = {"status": resp.status, "len": -1}
        pg.on("response", _on_resp)
        vp["nets"] = nets

        # ── A. 부팅 ─────────────────────────────────────────
        pg.goto(URL, wait_until="load")
        pg.wait_for_timeout(500)
        pg.wait_for_function("() => PinballStarfallSprites.ready()", timeout=8000)
        pg.wait_for_timeout(600)
        st0 = pg.evaluate(STATE_JS)
        vp["boot"] = st0
        chk(f"{tag}-A1. 부팅 콘솔/페이지 에러 0", len(errs) == 0 and not [l for l in logs if l.startswith("error")], {"errs": errs[:3], "logs": logs[:5]})
        chk(f"{tag}-A2. #perfHud 기본 OFF · MAX_DPR 1.5 · dpr 1.5 · imageSmoothingEnabled false · pixelated",
            st0["perfOn"] is False and st0["perfDisplay"] == "none" and st0["maxDpr"] == 1.5 and st0["dpr"] == 1.5 and st0["smoothing"] is False and "pixelated" in st0["css"],
            {"perfOn": st0["perfOn"], "dpr": st0["dpr"], "smoothing": st0["smoothing"], "css": st0["css"]})
        chk(f"{tag}-A3. 캔버스 픽셀 = CSS×1.5", abs(st0["cvPx"][0] - st0["cvCss"][0] * 1.5) <= 2 and abs(st0["cvPx"][1] - st0["cvCss"][1] * 1.5) <= 2,
            {"px": st0["cvPx"], "css": st0["cvCss"]})
        chk(f"{tag}-A4. bg_stage1~3.png 3장 전부 HTTP 200 로드", all(nets.get(f"bg_stage{i}.png", {}).get("status") == 200 for i in (1, 2, 3)),
            {k: v for k, v in nets.items() if k.startswith("bg_")})

        pg.click("#btnStart")
        pg.wait_for_timeout(700)
        s1 = pg.evaluate(STATE_JS)
        vp["play1"] = s1
        chk(f"{tag}-B1. GAME1 진입 · renderStage 1 · phase playing · 가로 넘침 0",
            s1["phase"] == "playing" and s1["gameIndex"] == 1 and s1["renderStage"] == 1 and not s1["overlapX"], s1)
        chk(f"{tag}-B2. v1.9.0 VIEW 크롭: 상단 4 · 하단 800 (배경 PNG 전체 출력) · scale={s1['view']['scale']}",
            abs(s1["view"]["crop"][1] - 4) < 0.01 and abs(s1["view"]["crop"][3] - 800) < 0.01, s1["view"])
        rb0 = s1["bgRebuilds"]
        pg.wait_for_timeout(900)
        s1b = pg.evaluate(STATE_JS)
        chk(f"{tag}-B3. 플레이 중 bgCanvas 재구축 0회 (0.9초 대기 bgRebuilds 불변 {rb0}→{s1b['bgRebuilds']})", s1b["bgRebuilds"] == rb0, {"a": rb0, "b": s1b["bgRebuilds"]})
        bgctx_px_js = """() => { const R = PinballApp.renderer; const bc = PinballApp.renderer.bgCanvas; const c2 = bc.getContext('2d'); const d = c2.getImageData(Math.floor(bc.width/2), Math.floor(bc.height/2), 1, 1).data;
            return { w: bc.width, h: bc.height, cx: Array.from(d) }; }"""
        bc = pg.evaluate(bgctx_px_js)
        vp["bgcanvas"] = bc
        chk(f"{tag}-B4. bgCanvas 베이킹 실제 픽셀 존재(중앙 알파>0·비검정)", len(bc["cx"]) == 4 and bc["cx"][3] > 0 and sum(bc["cx"][:3]) > 12, bc)

        if VH == 844:
            # ── S1. 01-stage1-game1.png — 자연 발사 → 필드 비행 중 ──
            pg.evaluate("() => { const r = PinballApp.getRun(), b = r.world.balls[0]; b.vy = -1650; b.vx = 0; }")
            pg.wait_for_function("() => { const r = PinballApp.getRun(); const b = r.world.balls[0]; return b && b.x < 330 && b.y > 180 && b.y < 640; }", timeout=3000)
            pg.screenshot(path=OUT + "/01-stage1-game1.png")
            rep["shots"].append({"file": "01-stage1-game1.png", "state": pg.evaluate(STATE_JS)})

            # ── S4. 04-flippers-up.png — 양쪽 플리퍼 UP (정지 플리퍼 잔재 0) ──
            pg.wait_for_timeout(250)
            pg.evaluate("() => { const P = PinballApp.modules.P, w = PinballApp.getRun().world; P.setFlipper(w, 'L', true); P.setFlipper(w, 'R', true); }")
            pg.wait_for_timeout(220)
            pg.screenshot(path=OUT + "/04-flippers-up.png")
            up = pg.evaluate("""() => { const w = PinballApp.getRun().world; return w.flippers.map(f => ({ side: f.side, up: f.up, ang: +(f.angle*180/Math.PI).toFixed(1), rest: +(f.rest*180/Math.PI).toFixed(1) })); }""")
            rep["shots"].append({"file": "04-flippers-up.png", "flippers": up})
            chk("844-S4. 04-flippers-up: 양쪽 플리퍼 UP 상태 (angle ≠ rest, up true)", all(f["up"] and abs(f["ang"] - f["rest"]) > 30 for f in up), up)
            pg.evaluate("() => { const P = PinballApp.modules.P, w = PinballApp.getRun().world; P.setFlipper(w, 'L', false); P.setFlipper(w, 'R', false); }")
            pg.wait_for_timeout(400)

            # ── S5. 05-vfx-combo.png — 타격 VFX + COMBO ×5 + 점수 팝업 ──
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun();
              const pb = r.world.balls[0]; const id = pb ? pb.id : 1;
              if (pb) { pb.x = 180; pb.y = 300; pb.vx = 60; pb.vy = -260; }
              C.hitBumper(r, 0, { ballId: id }); }""")
            pg.wait_for_timeout(90)
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun(); const pb = r.world.balls[0]; const id = pb ? pb.id : 1; C.hitBumper(r, 1, { ballId: id }); }""")
            pg.wait_for_timeout(90)
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun(); const pb = r.world.balls[0]; const id = pb ? pb.id : 1; C.hitTarget(r, 1, { ballId: id }); }""")
            pg.wait_for_timeout(90)
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun(); const pb = r.world.balls[0]; const id = pb ? pb.id : 1; C.hitBumper(r, 2, { ballId: id }); }""")
            pg.wait_for_timeout(90)
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun(); const pb = r.world.balls[0]; const id = pb ? pb.id : 1; C.hitBumper(r, 0, { ballId: id }); }""")
            pg.wait_for_timeout(110)
            pg.screenshot(path=OUT + "/05-vfx-combo.png")
            vf = pg.evaluate("() => { const R = PinballApp.renderer, r = PinballApp.getRun(); return { vfx: R.vfx.length, particles: R.particles.length, popups: R.popups.map(p => p.text || p.t), combo: r.combo, score: r.score }; }")
            rep["shots"].append({"file": "05-vfx-combo.png", "vfx": vf})

            # ── S2. 02-stage2-game2.png — GAME2 (달빛 정원 · elite) ──
            next_game(pg)
            s2 = pg.evaluate(STATE_JS)
            vp["game2"] = s2
            chk("844-C1. GAME2 진입: gameIndex 2 · stageKind elite · renderStage 2 · bgRebuilds 스테이지당 1회만 증가",
                s2["gameIndex"] == 2 and s2["stageKind"] == "elite" and s2["renderStage"] == 2 and s2["bgRebuilds"] <= rb0 + 2,
                {"g": s2["gameIndex"], "kind": s2["stageKind"], "rs": s2["renderStage"], "rb": s2["bgRebuilds"]})
            pg.evaluate("""() => { const A = PinballApp, C = A.modules.C, r = A.getRun();
              A.dev.placeBall(196, 420, 40, -140);
              const pb = r.world.balls[0]; C.hitBumper(r, 0, { ballId: pb.id }); }""")
            pg.wait_for_timeout(120)
            pg.screenshot(path=OUT + "/02-stage2-game2.png")
            rep["shots"].append({"file": "02-stage2-game2.png", "state": pg.evaluate(STATE_JS)})
            rb2 = pg.evaluate("() => PinballApp.renderer.bgRebuilds")
            pg.wait_for_timeout(500)
            chk("844-C2. GAME2 플레이 중 bgCanvas 재구축 0", pg.evaluate("() => PinballApp.renderer.bgRebuilds") == rb2, {"a": rb2})

            # ── S3. 03-stage3-boss.png — GAME3 (별빛 정원 · boss) ──
            next_game(pg)
            s3 = pg.evaluate(STATE_JS)
            vp["game3"] = s3
            chk("844-D1. GAME3 진입: gameIndex 3 · stageKind boss · renderStage 3 · 보스 약점 타깃 존재",
                s3["gameIndex"] == 3 and s3["stageKind"] == "boss" and s3["renderStage"] == 3 and
                pg.evaluate("() => PinballApp.getRun().world.table.targets.some(t => t.kind === 'boss')"),
                {"g": s3["gameIndex"], "kind": s3["stageKind"], "rs": s3["renderStage"]})
            pg.evaluate("""() => { const A = PinballApp; A.dev.placeBall(160, 170, 90, 110); }""")
            pg.wait_for_timeout(180)
            pg.screenshot(path=OUT + "/03-stage3-boss.png")
            rep["shots"].append({"file": "03-stage3-boss.png", "state": pg.evaluate(STATE_JS)})

            # ── bench D 30초 ────────────────────────────────
            d_res = pg.evaluate("""() => new Promise(resolve => {
              PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
                resolve({ cond: res.cond, samples: res.samples, measuredSec: res.measuredSec, avgRafHz: res.avgRafHz,
                  interval: res.intervalMs, pru: res.pruMs, over: res.over, sim: res.sim });
              });
            })""")
            vp["benchD"] = d_res; rep["bench"]["D30"] = d_res
            rmax = d_res["pru"]["R"]["max"] if d_res.get("pru") and d_res["pru"].get("R") else None
            chk("844-G1. bench D(전체 ON) 30초: 표본 ≥ 900 · R max 수치 기록", d_res["samples"] >= 900 and rmax is not None,
                {"samples": d_res["samples"], "avgHz": d_res["avgRafHz"], "R": d_res["pru"]["R"], "P": d_res["pru"]["P"], "over": d_res["over"]})
            pg.evaluate("() => PinballBench.close()")
            pg.wait_for_timeout(200)

        pngs = {u: nets[u] for u in nets if u.startswith("bg_stage")}
        chk(f"{tag}-H1. bg PNG 3장 200 · 전 세션 콘솔 error 0 · 페이지 에러 0",
            len(pngs) == 3 and all(v["status"] == 200 for v in pngs.values()) and len(errs) == 0 and not [l for l in logs if l.startswith("error")],
            {"pngs": pngs, "errs": errs[:3]})
        vp["smoothingEnd"] = pg.evaluate("() => document.getElementById('cv').getContext('2d').imageSmoothingEnabled")
        ctx.close()
    b.close()

rep["fails"] = fails
with open(MY + "/results_pw_v190.json", "w") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v190 assertions:", len(rep["checks"]), "fails:", len(fails))
print("shots:", [s["file"] for s in rep["shots"]])
_srv.shutdown()
if fails:
    print("FAILED:", fails)
