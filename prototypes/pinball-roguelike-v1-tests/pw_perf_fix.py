# -*- coding: utf-8 -*-
"""핀볼 로그라이크 — #perfHud 기본 OFF·일시정지 토글 + 렌더 스파이크 수정 Playwright 검증 (390×844, 스크린샷 0장)"""
import json, os, sys
from playwright.sync_api import sync_playwright

URL = "file:///workspace/mini-apps/pinball-roguelike/index.html"
OUT = "/workspace/tmp/pinball-fix"
rep = {"checks": [], "runs": {}, "console": [], "pageerrors": []}
fails = []


def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name)
        print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:600])


def attach(page):
    page.on("console", lambda m: rep["console"].append({"type": m.type, "text": m.text}) if m.type == "error" else None)
    page.on("pageerror", lambda e: rep["pageerrors"].append(str(e)))


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page = ctx.new_page()
    attach(page)
    page.goto(URL)
    page.wait_for_timeout(600)

    # ── 1) 부팅: #perfHud 기본 OFF ──
    boot = page.evaluate("""() => {
      const el = document.getElementById('perfHud');
      const cs = getComputedStyle(el);
      return { perf: PinballPerf.isOn(), stats: PinballPerf.stats(), display: cs.display, inline: el.style.display,
        text: el.textContent, aria: el.getAttribute('aria-hidden'), hasToggle: !!document.getElementById('btnPerfToggle'),
        toggleText: document.getElementById('btnPerfToggle').textContent.trim(), title: document.title };
    }""")
    chk("부팅: #perfHud 기본 OFF (isOn=false · display:none · textContent 빈 값)",
        boot["perf"] is False and boot["display"] == "none" and boot["text"] == "" and boot["stats"]["updates"] == 0, boot)
    chk("부팅: 일시정지 토글 버튼 존재 · 기본 라벨 '성능 수치: OFF' · aria-hidden true",
        boot["hasToggle"] and boot["toggleText"] == "성능 수치: OFF" and boot["aria"] == "true", boot)
    chk("부팅: 버전 표기 v1.6.0 유지", boot["title"].endswith("v1.6.0"), boot["title"])

    # ── 2) 플레이 중 기본 OFF: 250ms 갱신 0회 (DOM/누적 완전 정지) ──
    page.click("#btnStart")
    page.wait_for_timeout(900)
    idle = page.evaluate("""() => {
      const s1 = PinballPerf.stats();
      return new Promise(res => setTimeout(() => {
        const el = document.getElementById('perfHud');
        const s2 = PinballPerf.stats();
        res({ s1, s2, display: getComputedStyle(el).display, text: el.textContent, phase: PinballApp.getRun().phase, bgHits: PinballApp.renderer.bgHits });
      }, 800));
    }""")
    chk("플레이 중 OFF: 0.8초 동안 updates/writes 증가 0 · display:none 유지 · 타이머 누적 0",
        idle["s2"]["updates"] == 0 and idle["s2"]["writes"] == 0 and idle["s2"]["updates"] == idle["s1"]["updates"] and idle["display"] == "none" and idle["text"] == "",
        {"s1": idle["s1"], "s2": idle["s2"], "display": idle["display"]})
    chk("플레이 중: 메인 루프 정상 가동", idle["phase"] == "playing", idle["phase"])

    # ── 3) ⏸ → 성능 수치 토글 ON/OFF ──
    page.click("#btnPause")
    page.wait_for_timeout(300)
    pause = page.evaluate("""() => {
      const sp = document.getElementById('screenPause');
      const t = document.getElementById('btnPerfToggle');
      const b = document.getElementById('btnBench');
      const tr = t.getBoundingClientRect(), br = b.getBoundingClientRect();
      return { visible: !sp.classList.contains('hidden'), text: t.textContent.trim(), inPause: sp.contains(t),
        tH: Math.round(tr.height), tW: Math.round(tr.width), bH: Math.round(br.height),
        tBottom: Math.round(tr.bottom), bBottom: Math.round(br.bottom), vh: window.innerHeight,
        scrollH: sp.scrollHeight, clientH: sp.clientHeight, paused: PinballApp.isManualPaused() };
    }""")
    chk("⏸: 토글 버튼이 일시정지 오버레이 안 · 라벨 '성능 수치: OFF' · 터치 높이 ≥ 40",
        pause["visible"] and pause["inPause"] and pause["text"] == "성능 수치: OFF" and pause["tH"] >= 40, pause)
    chk("⏸: 토글·벤치 버튼이 390×844 화면 안(스크롤 필요해도 overlay 스크롤로 접근 가능)",
        pause["tBottom"] <= pause["scrollH"] + 1 and pause["bBottom"] <= pause["scrollH"] + 1, pause)

    page.click("#btnPerfToggle")
    page.wait_for_timeout(900)
    on = page.evaluate("""() => {
      const el = document.getElementById('perfHud');
      const s = PinballPerf.stats();
      return { on: PinballPerf.isOn(), label: document.getElementById('btnPerfToggle').textContent.trim(),
        aria: document.getElementById('btnPerfToggle').getAttribute('aria-pressed'),
        display: getComputedStyle(el).display, text: el.textContent, stats: s, hudAria: el.getAttribute('aria-hidden') };
    }""")
    chk("토글 ON: 라벨 '성능 수치: ON' · 계측기 표시 · 250ms 갱신 시작(updates>0) · d1.5 표시",
        on["on"] is True and on["label"] == "성능 수치: ON" and on["aria"] == "true" and on["display"] != "none"
        and on["stats"]["updates"] > 0 and on["text"].endswith("d1.5") and "P" in on["text"] and "M" in on["text"], on)
    chk("토글 ON: aria-hidden 해제", on["hudAria"] == "false", on["hudAria"])

    page.click("#btnPerfToggle")
    page.wait_for_timeout(500)
    off1 = page.evaluate("() => ({ on: PinballPerf.isOn(), label: document.getElementById('btnPerfToggle').textContent.trim(), text: document.getElementById('perfHud').textContent, display: getComputedStyle(document.getElementById('perfHud')).display, s: PinballPerf.stats() })")
    page.wait_for_timeout(800)
    off2 = page.evaluate("() => PinballPerf.stats()")
    chk("토글 OFF: 라벨 '성능 수치: OFF' · display:none · 텍스트 비움 · 이후 updates 증가 0",
        off1["on"] is False and off1["label"] == "성능 수치: OFF" and off1["display"] == "none" and off1["text"] == ""
        and off2["updates"] == off1["s"]["updates"], {"off1": off1, "off2": off2})

    # ── 4) 일시정지 → 성능 벤치마크 열기: A/B/C/D 정상 동작 ──
    page.click("#btnBench")
    page.wait_for_timeout(300)
    op = page.evaluate("() => ({ open: PinballBench.isOpen(), sec: !document.getElementById('screenBench').classList.contains('hidden') })")
    chk("벤치 열기: 오버레이 표시", op["open"] and op["sec"], op)

    # bench.js 정적 정합성: R 은 draw만, sync/sound 는 t1 이전(P 구간)
    bench_src = open("/workspace/mini-apps/pinball-roguelike/bench.js", encoding="utf-8").read()
    i_sync = bench_src.find("renderer.sync(benchRun, Math.min(dt, 0.05));")
    i_t1 = bench_src.find("var t1 = perfNow();")
    i_draw = bench_src.find("renderer.draw(benchRun, { plungerCharge: 0 });")
    i_t2 = bench_src.find("var t2 = perfNow();")
    i_snd = bench_src.find("playSounds(benchRun.flashes)")
    chk("bench.js: sync·사운드는 t1 이전(P 구간) · draw 는 t1..t2(R 구간) — R 은 렌더 전용",
        0 < i_snd < i_sync < i_t1 < i_draw < i_t2, {"sound": i_snd, "sync": i_sync, "t1": i_t1, "draw": i_draw, "t2": i_t2})

    # draw 래퍼로 R 구간이 실제 draw 시간과 일치하는지 실측 (D 1.5초)
    page.evaluate("""() => {
      const R = PinballApp.renderer;
      window.__wrap = { drawMax: 0, drawN: 0, syncMax: 0, syncN: 0 };
      const od = R.draw.bind(R), os = R.sync.bind(R);
      R.draw = function (run, o) { const a = performance.now(); const v = od(run, o); const d = performance.now() - a; if (d > window.__wrap.drawMax) window.__wrap.drawMax = d; window.__wrap.drawN++; return v; };
      R.sync = function (run, dt) { const a = performance.now(); const v = os(run, dt); const d = performance.now() - a; if (d > window.__wrap.syncMax) window.__wrap.syncMax = d; window.__wrap.syncN++; return v; };
    }""")
    runs = {}
    for cond in ["A", "B", "C", "D"]:
        res = page.evaluate("""async (c) => {
          window.__wrap.drawMax = 0; window.__wrap.drawN = 0; window.__wrap.syncMax = 0; window.__wrap.syncN = 0;
          const r = await PinballBench.run({ cond: c, durationMs: 1200, warmupMs: 300, dom250: true, sound: false });
          return { r, wrap: Object.assign({}, window.__wrap) };
        }""", cond)
        r = res["r"]
        runs[cond] = r
        rep["runs"][cond] = r
        chk(f"벤치 {cond}: 결과·통계 유효 (samples>30 · p50≈16~17ms)",
            r and r["cond"] == cond and r["samples"] > 30 and 12 <= r["intervalMs"]["p50"] <= 22, r and r["intervalMs"])
        if cond in ("C", "D"):
            chk(f"벤치 {cond}: P/R/U 측정 · draw 호출 수 ≈ 샘플",
                r["pruMs"]["R"]["p95"] is not None and res["wrap"]["drawN"] > 30 and abs(res["wrap"]["drawN"] - r["samples"]) < 30,
                {"pru": r["pruMs"], "wrap": res["wrap"], "samples": r["samples"]})
        if cond == "D":
            chk("벤치 D: 실측 draw 호출 수 ≈ 샘플 · draw 래퍼 최대 ≥ 보고 R 최대(래퍼 오버헤드 포함)",
                res["wrap"]["drawMax"] + 0.3 >= r["pruMs"]["R"]["max"] and res["wrap"]["syncN"] > 0,
                {"wrapDrawMax": round(res["wrap"]["drawMax"], 2), "reportedRMax": r["pruMs"]["R"]["max"], "wrapSyncMax": round(res["wrap"]["syncMax"], 2)})

    # ── 4b) bench 경계 증명: sync 를 인위적으로 4ms 느리게 만들어도 R 에는 안 들어가고 P 에만 들어간다 ──
    page.click("#btnBenchAgain")
    page.wait_for_timeout(80)
    slow = page.evaluate("""async () => {
      const R = PinballApp.renderer, orig = R.sync;
      R.sync = function (run, dt) { const t0 = performance.now(); const v = orig(run, dt); while (performance.now() - t0 < 4) {} return v; };
      let r;
      try { r = await PinballBench.run({ cond: 'D', durationMs: 900, warmupMs: 250, dom250: false, sound: false }); }
      finally { R.sync = orig; }
      return { P: r.pruMs.P, R: r.pruMs.R, U: r.pruMs.U, samples: r.samples };
    }""")
    chk("bench 경계: sync 에 4ms 지연 주입 → P max ≥ 4ms 로 튐 · R max 는 영향 없음(< 2.5ms) — sync·사운드는 P, R 은 draw 전용",
        slow["P"]["max"] >= 4 and slow["R"]["max"] < 2.5, slow)
    rep["runs"]["D_sync4ms"] = slow

    # 벤치 동안 #perfHud 강제 숨김 (토글 ON 상태여도)
    page.click("#btnBenchAgain")
    page.wait_for_timeout(80)
    page.evaluate("() => PinballPerf.setOn(true)")
    page.evaluate("() => { window.__br = PinballBench.run({cond: 'D', durationMs: 700, warmupMs: 150, dom250: false, sound: false}); }")
    page.wait_for_timeout(400)
    mid = page.evaluate("""() => ({ disp: getComputedStyle(document.getElementById('perfHud')).display, body: document.body.className, run: PinballBench.isRunning() })""")
    page.wait_for_function("() => PinballBench.isLastDone !== undefined ? PinballBench.isLastDone() : PinballBench.getState().phase === 'done'", timeout=10000)
    page.wait_for_timeout(200)
    after = page.evaluate("() => ({ disp: getComputedStyle(document.getElementById('perfHud')).display, on: PinballPerf.isOn(), body: document.body.className })")
    chk("벤치 실행 중: 토글 ON 이어도 #perfHud 강제 숨김(bench-run CSS) · 종료 후 복귀",
        mid["disp"] == "none" and "bench-run" in mid["body"] and after["on"] is True and after["disp"] != "none" and "bench-run" not in after["body"],
        {"mid": mid, "after": after})
    page.evaluate("() => { PinballPerf.setOn(false); }")

    # ── 5) 렌더 스파이크 수정: bgCanvas 재구축 0 (스테이지 전환·재시작) ──
    page.click("#btnBenchClose")
    page.wait_for_timeout(300)
    page.click("#btnResume")
    page.wait_for_timeout(400)
    st0 = page.evaluate("""() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits, gameIndex: PinballApp.getRun().gameIndex, dpr: PinballApp.renderer.view.dpr, kind: PinballApp.getRun().stageKind })""")
    # 같은 HUD 높이(플레이 중)에서 새 테이블 객체가 생겨도 정적 레이어 재구축 0 — 재시작(normal)·GAME 2(elite)·다시 normal
    s2 = page.evaluate("""() => { const A = PinballApp; A.modules.G.startRun(A.getRun()); return { kind: A.getRun().stageKind }; }""")
    page.wait_for_timeout(350)
    s3 = page.evaluate("""() => { const A = PinballApp; A.modules.G.startStage(A.getRun(), 2); return { kind: A.getRun().stageKind }; }""")
    page.wait_for_timeout(350)
    s4 = page.evaluate("""() => { const A = PinballApp; A.modules.G.startRun(A.getRun()); return { kind: A.getRun().stageKind }; }""")
    page.wait_for_timeout(350)
    s5 = page.evaluate("""() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits, kind: PinballApp.getRun().stageKind, h: document.getElementById('stage').getBoundingClientRect().height })""")
    chk("플레이 중 새 테이블 (normal 재시작→elite→normal): 같은 도형·같은 크기면 bgCanvas 재구축 0 (bgRebuilds 그대로 · bgHits 증가)",
        s2["kind"] == "normal" and s3["kind"] == "elite" and s4["kind"] == "normal" and s5["kind"] == "normal"
        and s5["bgRebuilds"] == st0["bgRebuilds"] and s5["bgHits"] > st0["bgHits"] and abs(s5["h"] - 667.53) < 1.5,
        {"st0": st0, "s2": s2, "s3": s3, "s4": s4, "s5": s5})

    # 실제 스테이지 전환 흐름(결과→보상→GAME 2)도 정상 동작 (phase 전환 시 6px 레이아웃 리사이즈 → 정상 재구축)
    flow = page.evaluate("""() => {
      const A = PinballApp, UI = PinballUI;
      A.dev.forceClear();
      return new Promise(res => setTimeout(() => {
        const ph1 = A.getRun().phase;
        UI.handlers.onAdvance();
        const ph2 = A.getRun().phase;
        const choices = A.getRun().rewardChoices || [];
        UI.handlers.onChooseEffect(choices[0]);
        setTimeout(() => {
          const r = A.getRun(), R = A.renderer;
          res({ ph1, ph2, gameIndex: r.gameIndex, kind: r.stageKind, phase: r.phase, bgHits: R.bgHits, dpr: R.view.dpr });
        }, 500);
      }, 300));
    }""")
    chk("스테이지 전환 흐름(클리어→보상→GAME 2): phase·gameIndex 정상 · 렌더 계속(bgHits 증가)",
        flow["ph1"] == "result" and flow["ph2"] == "rewardEffect" and flow["gameIndex"] == 2 and flow["phase"] == "playing" and flow["bgHits"] > s5["bgHits"], flow)

    # 리사이즈하면 재구축은 정상 동작 (캐시 무효화 경로 보존)
    rs = page.evaluate("""() => { const A = PinballApp, R = A.renderer; const b0 = R.bgRebuilds; R.resize(); return { before: b0, after: R.bgRebuilds, dpr: R.view.dpr }; }""")
    chk("resize(): 정적 레이어 재구축 경로 정상 (bgRebuilds +1)", rs["after"] == rs["before"] + 1, rs)

    # ── 6) 레이아웃/에러 ──
    lay = page.evaluate("""() => ({ overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })""")
    chk("가로 넘침 0", not lay["overflowX"], lay)
    chk("콘솔 error 0", len(rep["console"]) == 0, rep["console"][:5])
    chk("pageerror 0", len(rep["pageerrors"]) == 0, rep["pageerrors"][:5])

    # ── 7) 토글은 세션 한정: ON 인 채로 새로 열어도 항상 OFF 로 시작 (기본값 OFF) ──
    page.evaluate("() => PinballPerf.setOn(true)")
    page.wait_for_timeout(200)
    page2 = ctx.new_page()
    attach(page2)
    page2.goto(URL)
    page2.wait_for_timeout(500)
    re1 = page2.evaluate("() => ({ on: PinballPerf.isOn(), disp: getComputedStyle(document.getElementById('perfHud')).display, updates: PinballPerf.stats().updates })")
    page2.reload()
    page2.wait_for_timeout(500)
    re2 = page2.evaluate("() => ({ on: PinballPerf.isOn(), disp: getComputedStyle(document.getElementById('perfHud')).display, updates: PinballPerf.stats().updates })")
    chk("세션 한정 토글: 다른 페이지·다시 열기 모두 기본 OFF (display:none·updates 0)",
        re1["on"] is False and re1["disp"] == "none" and re1["updates"] == 0 and re2["on"] is False and re2["disp"] == "none" and re2["updates"] == 0, {"re1": re1, "re2": re2})

    browser.close()

rep["fails"] = fails
with open(os.path.join(OUT, "pw_fix_report.json"), "w", encoding="utf-8") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("\nTOTAL", len(rep["checks"]), "FAILS", len(fails))
if fails:
    print("FAILED:", fails)
    sys.exit(1)
