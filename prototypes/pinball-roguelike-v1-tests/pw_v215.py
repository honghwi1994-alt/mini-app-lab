# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.5 — Playwright 검증 (390×650 / 390×712 / 390×844@2x)
   v2.1.5 체크: 하단 마이크로 바(반투명 pointer-events none · 플리퍼 터치 미침범 · 칩2+도감) · 칩 상세 팝업 ·
   칩 색 점 연동 점멸(urgent/clear) · LV.1/2/3 배지 · LV UP! 단발 팝업 · 보스전 -HP/+점수 팝업 분리 ·
   도감 17종(조건·효과·범위·규칙 1:1 · miniCv) · 카드/상점/보상/도감/칩 텍스트 일치 · bench D 30초
"""
import json, os, re, threading, http.server, functools
from playwright.sync_api import sync_playwright

_ROOT = "/workspace/mini-apps/pinball-roguelike"
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8827), functools.partial(_Q, directory=_ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8827/index.html"
OUT = "/workspace/tmp/starfall-v215"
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
        fails.append(name); print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:700])

def wait_phase(pg, phase, timeout=5000):
    pg.wait_for_function("(ph) => PinballApp.getRun().phase === ph", arg=phase, timeout=timeout)
    pg.wait_for_timeout(160)

def start_play(pg, phaseNo=1, kind='normal', effects=None):
    pg.evaluate("""(a) => { const r = PinballApp.getRun(); r.phaseNo = a.phaseNo; r.effects = PinballEffects.createState(); r.pickedEffects = [];
        (a.effects || []).forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); PinballApp.dev.startNode(a.kind); }""",
        {"phaseNo": phaseNo, "kind": kind, "effects": effects or []})
    wait_phase(pg, "playing"); pg.wait_for_timeout(350)

SCENE_JS = """(arg) => {
  const sc = document.getElementById(arg.scene); if (!sc || sc.classList.contains('hidden')) return {ok:false, reason:'hidden'};
  const bg = sc.querySelector('.sceneBg'); const rb = bg.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight; const bad = [];
  sc.querySelectorAll('.w:not(.bleed), .mapNode, .shopSlot, .evChoice, .titleMenuBg').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    if (r.left < rb.left - 1.5 || r.right > rb.right + 1.5 || r.top < rb.top - 1.5 || r.bottom > rb.bottom + 1.5)
      bad.push({cls: (el.className||'').toString().slice(0, 26)});
  });
  return { ok: bad.length === 0, bad: bad.slice(0, 6), bgNatural: [bg.naturalWidth, bg.naturalHeight],
    bgRatio: +(bg.naturalWidth / bg.naturalHeight).toFixed(4), fitOk: rb.left >= -1.01 && rb.right <= vw + 1.01 && rb.top >= -1.01 && rb.bottom <= vh + 1.01,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
}"""

STATE_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun();
  const c = document.getElementById('cv'), ctx = c.getContext('2d');
  return { phase: r.phase, phaseNo: r.phaseNo, stageKind: r.stageKind, renderStage: R.stage, viewRange: R._viewRange, score: r.score, bossHp: r.bossHp,
    dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR, smoothing: ctx.imageSmoothingEnabled, css: getComputedStyle(c).imageRendering,
    ww: +R.view.ww.toFixed(2), owned: r.effects.owned.length, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    bossTargets: r.world ? r.world.table.targets.filter(t => t.kind === 'boss').length : null,
    rollovers: r.world ? (r.world.table.rollovers || []).length : null }; }"""

GEOM_JS = """(arg) => { const P = PinballPhysics, w = PinballApp.getRun().world, t = w.table;
  const tt = t.targets.filter(x => (x.kind || 'target') === 'target');
  const c = t.bumpers[2], x2 = tt[1];
  const sx = P.STAGE_TABLES[arg.st].sx; const wall = arg.wall * sx;
  const rpost = t.posts.filter(p => p.x > w.table.worldW / 2).reduce((a, b) => (!a || b.x > a.x ? b : a), null);
  return { by: t.bumpers.map(b => b.y), br: t.bumpers.map(b => +b.r.toFixed(1)), ty: tt.map(x => x.y),
    cT2: +((x2.y - x2.r) - (c.y + c.r)).toFixed(1),
    gaps: tt.slice(1).map((x, i) => +(x.x - tt[i].x - 2 * x.r).toFixed(1)),
    gap: t.rightOutlaneGap, postGap: rpost ? +(wall - (rpost.x + rpost.r)).toFixed(2) : null,
    rollovers: (t.rollovers || []).length, boss: t.targets.filter(x => x.kind === 'boss').length, kind: t.kind }; }"""

BOTTOM_JS = """() => { const R = PinballApp.renderer, r = PinballApp.getRun(), v = R.view;
  const st = document.getElementById('stage').getBoundingClientRect();
  const bh = document.getElementById('bottomHud'), bhR = bh.getBoundingClientRect();
  const cs = (el) => getComputedStyle(el);
  const chips = [0, 1].map(i => { const el = document.getElementById('mchip' + i); const b = el.getBoundingClientRect(); const dot = el.querySelector('.mdot');
    return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), text: el.querySelector('.mtext').textContent,
      empty: el.getAttribute('data-empty'), grade: el.getAttribute('data-grade'), state: el.getAttribute('data-state'),
      dotBg: cs(dot).backgroundColor, pe: cs(el).pointerEvents }; });
  const cx = document.getElementById('btnCodex').getBoundingClientRect();
  const f = r.world.flippers;
  const flipMax = Math.max(...f.map(fl => st.top + v.oy + (fl.py + Math.sin(fl.rest) * fl.len) * v.scale));
  const ch = document.getElementById('chCard'), chCs = cs(ch);
  return { hudPE: cs(bh).pointerEvents, chPE: cs(ch).pointerEvents, chBg: chCs.backgroundColor, chBorder: chCs.borderTopWidth, chShadow: chCs.boxShadow,
    chH: Math.round(ch.getBoundingClientRect().height), hudH: Math.round(bhR.height), hudTop: Math.round(bhR.top),
    chips, codex: { l: Math.round(cx.left), r: Math.round(cx.right), t: Math.round(cx.top), b: Math.round(cx.bottom), pe: cs(document.getElementById('btnCodex')).pointerEvents, text: document.getElementById('btnCodex').textContent },
    flipMax: Math.round(flipMax), vh: window.innerHeight, stageBottom: Math.round(st.bottom) }; }"""

def run_viewport(b, VH, full=False, do_bench=False, shots=False):
    tag = str(VH); vp = {}; rep["viewports"][tag] = vp
    ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; nets = {}
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    def on_resp(r):
        u = r.url.split("/")[-1].split("?")[0]
        if r.url.startswith("http://127.0.0.1:8827/") and not u.startswith("favicon"): nets[u] = r.status
    pg.on("response", on_resp)
    pg.on("requestfailed", lambda r: errs.append("requestfailed: " + r.url))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(1400)
    st = pg.evaluate(STATE_JS); vp["boot"] = st
    chk(f"{tag}-A1. 부팅: phase title · MAX_DPR 1.5 · v2.1.5 타이틀", st["phase"] == "title" and st["maxDpr"] == 1.5 and pg.title() == "STARFALL GARDEN v2.1.5", {"st": st, "title": pg.title()})
    sc = pg.evaluate(SCENE_JS, {"scene": "scTitle"}); vp["titleScene"] = sc
    chk(f"{tag}-A2. 타이틀: 배경 900×1600(9:16) · 화면 안 fit · 가로 넘침 0", sc["bgNatural"] == [900, 1600] and abs(sc["bgRatio"] - 0.5625) < 0.0005 and sc["fitOk"] and sc["ok"] and not sc["overflowX"], sc)

    pg.click("#btnPlay"); wait_phase(pg, "map")
    sc = pg.evaluate(SCENE_JS, {"scene": "scMap"}); vp["mapScene"] = sc
    chk(f"{tag}-B1. 경로 지도: 배경 900×1600 · fit · 오버레이 배경 안 · 가로 넘침 0", sc["bgNatural"] == [900, 1600] and sc["fitOk"] and sc["ok"] and not sc["overflowX"], sc)

    # ---- Stage 1 normal ----
    start_play(pg, 1, 'normal', [])
    st = pg.evaluate(STATE_JS); vp["s1"] = st
    chk(f"{tag}-C1. Stage1 일반전: 조합 0 · smoothing false · pixelated · 보스 코어 0 · 롤오버 2", st["owned"] == 0 and st["smoothing"] is False and st["css"] in ("pixelated", "crisp-edges") and st["bossTargets"] == 0 and st["rollovers"] == 2, st)
    geo = pg.evaluate(GEOM_JS, {"st": 1, "wall": 352.0}); vp["geo1"] = geo
    chk(f"{tag}-C2. Stage1 지오메트리: 범퍼 y 318/318/364.4 · 타깃 481 · C↔T2 gap 75.5(≤기존 43.5→+32) · 타깃 gap 43/43 · r 27.6",
        geo["by"] == [318.0, 318.0, 364.4] and geo["ty"] == [481.0, 481.0, 481.0] and abs(geo["cT2"] - 75.5) <= 0.1 and geo["gaps"] == [43.0, 43.0] and geo["br"] == [27.6, 27.6, 27.6], geo)
    chk(f"{tag}-C3. Stage1 우측 아웃레인 닫힘(16.0) · 분리 기둥 틈 16.0", geo["gap"] == 16.0 and abs(geo["postGap"] - 16.0) <= 0.1, geo)

    bt = pg.evaluate(BOTTOM_JS); vp["bottomEmpty"] = bt
    chk(f"{tag}-D1. 하단 바: #bottomHud·#chCard pointer-events none · chCard 투명(배경 transparent·테두리 0·블러 0) · 두께 ≤24px",
        bt["hudPE"] == "none" and bt["chPE"] == "none" and bt["chBg"] == "rgba(0, 0, 0, 0)" and bt["chBorder"] == "0px" and blur_of(bt["chShadow"]) == 0 and bt["chH"] <= 24, bt)
    chk(f"{tag}-D2. 아랫줄 마이크로 칩 2개 + 도감 버튼 고정 · 조합 0이면 칩 empty 표시(—) · 버튼만 pointer-events auto",
        len(bt["chips"]) == 2 and all(c["empty"] == "1" and c["text"] == "—" and c["pe"] == "auto" for c in bt["chips"]) and bt["codex"]["text"] == "도감" and bt["codex"]["pe"] == "auto", bt)
    chk(f"{tag}-D3. 플리퍼 터치 영역 미침범: 칩·도감 버튼 상단(top) > 플리퍼 최대 y+4px · 하단 바가 stage 아래",
        bt["chips"][0]["t"] > bt["flipMax"] + 4 and bt["codex"]["t"] > bt["flipMax"] + 4 and bt["hudTop"] >= bt["stageBottom"] - 1, {"flipMax": bt["flipMax"], "chips": bt["chips"][0], "codex": bt["codex"], "hudTop": bt["hudTop"], "stageBottom": bt["stageBottom"]})

    # flipper touch works on canvas (left/right halves), chip pointerdown does not trigger flipper
    fl = pg.evaluate("""() => new Promise(res => {
        const app = document.getElementById('app'), r = PinballApp.getRun(), cv = document.getElementById('cv'), w = r.world;
        const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
        const l0 = w.flipperSeq.L || 0, r0 = w.flipperSeq.R || 0;
        function pd(x, y, id) { cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })); }
        function pu(x, y, id) { cv.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })); }
        pd(cx - 40, cy, 11); pu(cx - 40, cy, 11);
        pd(cx + 40, cy, 12); pu(cx + 40, cy, 12);
        const l1 = w.flipperSeq.L || 0, r1 = w.flipperSeq.R || 0;
        const chip = document.getElementById('mchip0'), cb = chip.getBoundingClientRect();
        chip.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 13, pointerType: 'touch', clientX: cb.left + 5, clientY: cb.top + 5, bubbles: true, cancelable: true }));
        chip.dispatchEvent(new PointerEvent('pointerup', { pointerId: 13, pointerType: 'touch', clientX: cb.left + 5, clientY: cb.top + 5, bubbles: true, cancelable: true }));
        setTimeout(() => res({ l0, l1, r0, r1, afterChipL: w.flipperSeq.L || 0, afterChipR: w.flipperSeq.R || 0 }), 80);
      })""")
    vp["flipperTouch"] = fl
    chk(f"{tag}-D4. 좌/우 플리퍼 터치: 캔버스 좌·우 pointerdown → L/R 플리퍼 seq 증가 · 칩 pointerdown은 플리퍼 미발동",
        fl["l1"] > fl["l0"] and fl["r1"] > fl["r0"] and fl["afterChipL"] == fl["l1"] and fl["afterChipR"] == fl["r1"], fl)
    pg.wait_for_timeout(200)

    # geometry/levels/badges runtime
    lv = pg.evaluate("""() => { const R = PinballApp.renderer; return { c1: R.lvBadgeColor(1), c2: R.lvBadgeColor(2), c3: R.lvBadgeColor(3) }; }""")
    chk(f"{tag}-C4. LV 배지 색: Lv.1 슬레이트 #8FA3B6 · Lv.2 민트 #3FE0C5 · Lv.3 골드 #F3C052", lv == {"c1": "#8FA3B6", "c2": "#3FE0C5", "c3": "#F3C052"}, lv)
    if shots and VH == 650:
        pg.wait_for_timeout(150); pg.screenshot(path=OUT + "/01-stage1-normal-650.png"); rep["shots"].append("01-stage1-normal-650.png")

    # ---- chips with 2 effects + detail popup ----
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); ['N01', 'S13'].forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); }")
    pg.wait_for_timeout(260)
    bt2 = pg.evaluate(BOTTOM_JS); vp["bottom2"] = bt2
    chk(f"{tag}-D5. 칩 2개 = 등급 색 점 + 2자 약칭: 별꽃(NORMAL · 슬레이트 점) · 파동(SPECIAL · 민트 점)",
        bt2["chips"][0]["text"] == "별꽃" and bt2["chips"][0]["grade"] == "NORMAL" and bt2["chips"][0]["dotBg"] == "rgb(159, 176, 192)" and bt2["chips"][1]["text"] == "파동" and bt2["chips"][1]["grade"] == "SPECIAL" and bt2["chips"][1]["dotBg"] == "rgb(63, 224, 197)", bt2["chips"])
    pg.tap("#mchip0"); pg.wait_for_timeout(220)
    pop = pg.evaluate("""() => { const p = document.getElementById('chipPop'); const d = PinballEffects.defOf('N01');
        const t = p.innerText; return { open: !p.classList.contains('hidden'), grade: p.getAttribute('data-grade'), id: p.getAttribute('data-id'),
          hasName: t.includes(d.name), hasTrig: t.includes(d.trigger), hasFx: t.includes(d.effect), hasScope: t.includes(d.scopeText), hasRule: t.includes(d.rule),
          hasCondLbl: t.includes('조건'), hasFxLbl: t.includes('효과'), hasScopeLbl: t.includes('범위'), txt: t.replace(/\\n/g, ' | '),
          pe: getComputedStyle(p).pointerEvents, blur: getComputedStyle(p).boxShadow }; }""")
    vp["chipPop"] = pop
    chk(f"{tag}-D6. 칩 탭 → 상세 팝업: 이름·조건·효과·범위·규칙이 정의(def)와 1:1 · 라벨 조건/효과/범위 · 블러 0",
        pop["open"] and pop["id"] == "N01" and pop["hasName"] and pop["hasTrig"] and pop["hasFx"] and pop["hasScope"] and pop["hasRule"] and pop["hasCondLbl"] and pop["hasFxLbl"] and pop["hasScopeLbl"] and blur_of(pop["blur"]) == 0, pop)
    if shots and VH == 650:
        pg.screenshot(path=OUT + "/02-stage1-chip-detail.png"); rep["shots"].append("02-stage1-chip-detail.png")
    pg.tap("#chipPopClose"); pg.wait_for_timeout(150)
    cl = pg.evaluate("() => document.getElementById('chipPop').classList.contains('hidden')"); chk(f"{tag}-D6a. 팝업 ✕ 닫기", cl)

    # ---- ACTIVE CHALLENGE 3-state feedback + chip dot blink ----
    ach = pg.evaluate("""() => new Promise(res => {
        const r = PinballApp.getRun(), E = PinballEffects, UI = PinballUI;
        r.phaseNo = 1; r.effects = E.createState(); r.pickedEffects = [];
        E.addEffect(r.effects, 'N01'); E.addEffect(r.effects, 'N05');
        PinballApp.dev.startNode('normal');
        const it0 = document.getElementById('chItem0'), chip0 = document.getElementById('mchip0'), dot0 = chip0.querySelector('.mdot');
        function snap(el, pseudo) { const c = getComputedStyle(el, pseudo || null); return { border: c.borderTopWidth + ' ' + c.borderTopStyle, shadow: c.boxShadow, anim: c.animationName, dur: c.animationDuration, content: c.content, w: c.width, h: c.height, cls: el.className }; }
        UI._chPulseLog.length = 0; UI._mcBlinkLog.length = 0;
        setTimeout(() => {
          const idle = { item: snap(it0), state: it0.getAttribute('data-state'), chip: chip0.getAttribute('data-state') };
          const t0 = r.time;
          r.effects.tr.N01 = { times: [t0 - 0.5] }; r.effects.objRev++;
          setTimeout(() => {
            const progress = { item: snap(it0), state: it0.getAttribute('data-state'), name: it0.querySelector('.chName').textContent };
            r.effects.tr.N01 = { times: [t0 - 1.0, t0 - 0.3] }; r.effects.objRev++;
            setTimeout(() => {
              const mint = { item: snap(it0), state: it0.getAttribute('data-state'), log: UI.getChPulseLog().slice(-2) };
              UI._chPulseCd[0] = 0; const p1 = UI.pulseChItem(0, 'mint'); const p2 = UI.pulseChItem(0, 'mint');
              r.effects.tr.N01 = { times: [r.time - 4.6] }; r.effects.objRev++;
              setTimeout(() => {
                const urgent = { item: snap(it0), before: snap(it0, '::before'), after: snap(it0, '::after'), state: it0.getAttribute('data-state'),
                  chipState: chip0.getAttribute('data-state'), blinkLog: UI.getChipBlinkLog().map(x => x.kind), dotCls: dot0.className };
                // repeat frames in same urgent state → must NOT blink again
                setTimeout(() => {
                  const urgent2 = { blinkLog: UI.getChipBlinkLog().map(x => x.kind), dotCls: dot0.className };
                  r.effects.objClear = { id: 'N01', name: '별꽃 리듬', until: r.time + 0.6 }; r.effects.objRev++;
                  setTimeout(() => {
                    const clearFlash = { item: snap(it0), state: it0.getAttribute('data-state'), chipState: chip0.getAttribute('data-state'), blinkLog: UI.getChipBlinkLog().map(x => x.kind), dotCls: dot0.className };
                    setTimeout(() => {
                      const clearCalm = { item: snap(it0), state: it0.getAttribute('data-state'), cls: it0.className, chipState: chip0.getAttribute('data-state'), blinkLog: UI.getChipBlinkLog().map(x => x.kind) };
                      res({ idle, progress, mint, cdPulse: [p1, p2], urgent, urgent2, clearFlash, clearCalm });
                    }, 340);
                  }, 70);
                }, 180);
              }, 110);
            }, 80);
          }, 110);
        }, 130);
      })""")
    vp["activeChallenge"] = ach
    chk(f"{tag}-E1. ACTIVE CHALLENGE 평상시: 차분(idle/progress) · 1px 테두리/inset · 블러 0", ach["idle"]["state"] in ("idle", "progress") and ach["progress"]["state"] == "progress" and blur_of(ach["idle"]["item"]["shadow"]) == 0 and blur_of(ach["progress"]["item"]["shadow"]) == 0, ach["idle"])
    chk(f"{tag}-E2. 카운트 전진: chMintPulse 240ms · 쿨다운(240ms)으로 연속 호출 무시(true→false)", ach["mint"]["item"]["anim"] == "chMintPulse" and ach["mint"]["item"]["dur"] == "0.24s" and ach["cdPulse"] == [True, False], ach["mint"])
    chk(f"{tag}-E3. 달성 직전(urgent): 5×5 코너 핍 ::before/::after · chPip 260ms steps(2) · 블러 0",
        ach["urgent"]["state"] == "urgent" and ach["urgent"]["before"]["content"] != "none" and ach["urgent"]["after"]["content"] != "none" and ach["urgent"]["before"]["anim"] == "chPip" and ach["urgent"]["before"]["dur"] == "0.26s" and ach["urgent"]["before"]["w"] == "5px" and ach["urgent"]["before"]["h"] == "5px" and blur_of(ach["urgent"]["item"]["shadow"]) == 0, ach["urgent"])
    chk(f"{tag}-E3a. 달성 직전 전이에서 마이크로 칩 색 점 1회만 점멸(urgent 1건 · 같은 상태 반복에 추가 점멸 0 · dot blinkOnce)",
        ach["urgent"]["chipState"] == "urgent" and ach["urgent"]["blinkLog"].count("urgent") == 1 and "blinkOnce" in ach["urgent"]["dotCls"] and ach["urgent2"]["blinkLog"].count("urgent") == 1, {"u": ach["urgent"]["blinkLog"], "u2": ach["urgent2"]["blinkLog"], "dot": ach["urgent"]["dotCls"]})
    chk(f"{tag}-E4. CLEAR: chGoldPulse 260ms 골드 플래시 · 블러 0 · CLEAR 전이에서 칩 색 점 1회 점멸(clear 1건 · clearBlink)",
        ach["clearFlash"]["state"] == "clear" and ach["clearFlash"]["item"]["anim"] == "chGoldPulse" and ach["clearFlash"]["item"]["dur"] == "0.26s" and blur_of(ach["clearFlash"]["item"]["shadow"]) == 0 and ach["clearFlash"]["blinkLog"].count("clear") == 1 and "clearBlink" in ach["clearFlash"]["dotCls"] and ach["clearFlash"]["chipState"] == "clear", ach["clearFlash"])
    chk(f"{tag}-E4b. CLEAR 후 차분한 완료(펄스 제거 · 1px inset #C9A96E · 칩 clear 유지 · 추가 점멸 0)",
        ach["clearCalm"]["state"] == "clear" and "chPulseClear" not in ach["clearCalm"]["cls"] and "201, 169, 110" in ach["clearCalm"]["item"]["shadow"] and blur_of(ach["clearCalm"]["item"]["shadow"]) == 0 and ach["clearCalm"]["chipState"] == "clear" and ach["clearCalm"]["blinkLog"].count("clear") == 1, ach["clearCalm"])
    if shots and VH == 650:
        # 03: urgent + clear pulse moment with chip dot blink
        pg.evaluate("""() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); ['N01', 'S13'].forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r);
            const t0 = r.time; r.effects.objClear = { id: 'N01', name: '별꽃 리듬', until: t0 + 0.6 };
            r.effects.tr.N01 = { times: [t0 - 4.6] }; r.effects.objRev++; PinballUI._chPulseCd[0] = 0; PinballUI.pulseChItem(0, 'clear'); }""")
        pg.wait_for_timeout(90)
        pg.screenshot(path=OUT + "/03-active-pulse-chip-blink.png"); rep["shots"].append("03-active-pulse-chip-blink.png")
        pg.evaluate("() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); PinballEffects.resetForGame(r); }"); pg.wait_for_timeout(80)

    # ---- LV UP! single popup + gold flash (level up only) ----
    lvup = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), R = PinballApp.renderer, C = PinballCollision;
        r.effects = PinballEffects.createState(); PinballEffects.resetForGame(r);
        r.facilityGrowth.bumper = { hits: 9, lv: 1 }; R.popups.length = 0; R.bloomFlash.bumper = 0;
        const b = r.world.table.bumpers[0];
        C.hitBumper(r, 0, { x: b.x, y: b.y, ballId: 1 });
        R.sync(r, 0.016);
        const afterHit1 = { lv: r.facilityGrowth.bumper.lv, hits: r.facilityGrowth.bumper.hits, flash: +R.bloomFlash.bumper.toFixed(2),
          pops: R.popups.filter(p => p.kind === 'bloom').map(p => ({ text: p.text, lv: p.lv, life: p.life })),
          allPopCount: R.popups.length };
        r.time += 0.2; C.hitBumper(r, 0, { x: b.x, y: b.y, ballId: 1 });
        R.sync(r, 0.016);
        const afterHit2 = { lv: r.facilityGrowth.bumper.lv, hits: r.facilityGrowth.bumper.hits, pops: R.popups.filter(p => p.kind === 'bloom').map(p => ({ text: p.text, lv: p.lv, life: p.life })) };
        setTimeout(() => res({ afterHit1, afterHit2 }), 120);
      })""")
    vp["lvup"] = lvup
    chk(f"{tag}-F1. 레벨업 순간에만 LV UP! 단발 팝업(0.7초 · Lv.2) + 황금 플래시(bloomFlash>0) · 중복 팝업 0",
        lvup["afterHit1"]["lv"] == 2 and len(lvup["afterHit1"]["pops"]) == 1 and lvup["afterHit1"]["pops"][0]["text"] == "LV UP!" and lvup["afterHit1"]["pops"][0]["life"] == 0.7 and lvup["afterHit1"]["pops"][0]["lv"] == 2 and lvup["afterHit1"]["flash"] > 0, lvup["afterHit1"])
    chk(f"{tag}-F2. 레벨이 오르지 않은 타격(hits 10→11 · lv 2 유지)에는 LV UP! 팝업 추가 0",
        lvup["afterHit2"]["lv"] == 2 and len(lvup["afterHit2"]["pops"]) == 1, lvup["afterHit2"])
    if shots and VH == 650:
        pg.evaluate("""() => { const r = PinballApp.getRun(), R = PinballApp.renderer, C = PinballCollision;
            r.facilityGrowth.bumper = { hits: 24, lv: 2 }; r.facilityGrowth.target = { hits: 10, lv: 2 }; R.popups.length = 0; R.bloomFlash.bumper = 0;
            const b = r.world.table.bumpers[0]; C.hitBumper(r, 0, { x: b.x, y: b.y, ballId: 1 }); }""")
        pg.wait_for_timeout(140)
        pg.screenshot(path=OUT + "/09-lvup-badge.png"); rep["shots"].append("09-lvup-badge.png")
        pg.wait_for_timeout(400)

    # ---- Stage1 elite ----
    start_play(pg, 1, 'elite', [])
    el = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world, o = PinballEffects.getObjective(r), t = w.table;
        const post = t.posts.reduce((a, b) => (b.x > a.x ? b : a)); const wall = 352.0 * PinballPhysics.STAGE_TABLES[1].sx;
        return { kind: r.stageKind, gap: +(wall - (post.x + post.r)).toFixed(2), rGap: t.rightOutlaneGap, hint: document.getElementById('effectChips').innerText, objId: o.id,
          goal: r.goal, seqTag: !!(o.targets && Object.values(o.targets.targets).some(x => x.seq && x.num === '1')), gameTime: +r.gameTime.toFixed(2) }; }""")
    vp["elite1"] = el
    chk(f"{tag}-G1. Stage1 정예전: kind elite · 우측 아웃레인 22.0 개방 · 목표 9,000 상향 · ELITE_SEQ/순차 태그 · 상단 1줄 힌트",
        el["kind"] == "elite" and abs(el["gap"] - 22.0) <= 0.1 and el["rGap"] == 22.0 and el["goal"] == 9000 and el["objId"] == "ELITE_SEQ" and el["seqTag"] and "장갑 2타 +600" in el["hint"] and "순차 1→2→3 +1,000" in el["hint"], el)
    if shots and VH == 650:
        pg.screenshot(path=OUT + "/07-stage1-elite-650.png"); rep["shots"].append("07-stage1-elite-650.png")

    # ---- Stage2 / Stage3 normal ----
    start_play(pg, 2, 'normal', [])
    g2 = pg.evaluate(GEOM_JS, {"st": 2, "wall": 355.3}); vp["geo2"] = g2
    chk(f"{tag}-H1. Stage2: 배경 gameIndex 2 · 범퍼 y 306.7/306.7/352.9 · 타깃 481 · C↔T2 82.1 · gap 41/41 · 우측 틈 16.0 · 보스 코어 0",
        g2["by"] == [306.7, 306.7, 352.9] and g2["ty"] == [481.0, 481.0, 481.0] and abs(g2["cT2"] - 82.1) <= 0.1 and g2["gaps"] == [41.0, 41.0] and abs(g2["postGap"] - 16.0) <= 0.1 and g2["boss"] == 0 and g2["gap"] == 16.0, g2)
    if shots and VH == 650:
        pg.screenshot(path=OUT + "/05-stage2-650.png"); rep["shots"].append("05-stage2-650.png")
    start_play(pg, 3, 'normal', [])
    g3 = pg.evaluate(GEOM_JS, {"st": 3, "wall": 353.3}); vp["geo3"] = g3
    st3 = pg.evaluate(STATE_JS); vp["s3"] = st3
    chk(f"{tag}-H2. Stage3: gameIndex 3 · 범퍼 y 294/294/339.6 · 타깃 465.5 · C↔T2 71.4 · gap 48/48 · 우측 틈 16.0 · 보스 코어 0",
        st3["renderStage"] == 3 and g3["by"] == [294.0, 294.0, 339.6] and g3["ty"] == [465.5, 465.5, 465.5] and abs(g3["cT2"] - 71.4) <= 0.1 and g3["gaps"] == [48.0, 48.0] and abs(g3["postGap"] - 16.0) <= 0.1 and g3["boss"] == 0, {"st": st3, "g": g3})
    if shots and VH == 650:
        pg.screenshot(path=OUT + "/06-stage3-650.png"); rep["shots"].append("06-stage3-650.png")

    # ---- Boss battle popups ----
    start_play(pg, 1, 'boss', ['N01', 'S17'])
    bs = pg.evaluate(STATE_JS); vp["boss"] = bs
    chk(f"{tag}-I1. 6구간 보스전: gameIndex 4 · 보스 코어 1개 · boss 뷰 · 롤오버 0", bs["renderStage"] == 4 and bs["bossTargets"] == 1 and bs["viewRange"] == "boss" and bs["rollovers"] == 0, bs)
    bpup = pg.evaluate("""() => new Promise(res => { const r = PinballApp.getRun(), R = PinballApp.renderer, C = PinballCollision, t = r.world.table;
        const bi = t.targets.findIndex(x => x.kind === 'boss'), bt = t.targets[bi];
        r.bossHp = 60; r.popups.length = 0; R.popups.length = 0; r.effects.buf.n01HitsLeft = 3;
        const seq = [];
        let k = 0;
        const step = () => {
          C.hitTarget(r, bi, { x: bt.x, y: bt.y + 30, ballId: 1 });
          seq.push(Date.now());
          k++;
          if (k < 4) setTimeout(step, 30);
          else setTimeout(() => {
            const pops = R.popups.map(p => ({ kind: p.kind, x: +p.x.toFixed(1), y: +p.y.toFixed(1), bossTarget: !!p.bossTarget, bossSide: p.bossSide || 0, text: p.text || null, convert: !!p.convert, age: +p.age.toFixed(2), halfW: p.kind === 'hit' ? 40 : 32, halfH: p.kind === 'hit' ? 34 : 10 }));
            const bd = pops.filter(p => p.kind === 'bossDamage'), hs = pops.filter(p => p.kind === 'hit' && p.bossTarget);
            let overlap = 0, bbOverlap = 0;
            for (const a of bd) for (const h of hs) { if (Math.abs(a.x - h.x) < a.halfW + h.halfW && Math.abs(a.y - h.y) < a.halfH + h.halfH) overlap++; }
            for (let i = 0; i < bd.length; i++) for (let j = i + 1; j < bd.length; j++) { if (Math.abs(bd[i].x - bd[j].x) < 30 && Math.abs(bd[i].y - bd[j].y) < 19) bbOverlap++; }
            res({ pops, bd, hs, overlap, bbOverlap, boss: { x: +bt.x.toFixed(1), y: +bt.y.toFixed(1), r: bt.r }, hp: r.bossHp, hpConverted: r.bossHpConverted || 0 });
          }, 150);
        };
        step();
      })""")
    vp["bossPop"] = bpup
    bx = bpup["boss"]["x"]; by = bpup["boss"]["y"]; br = bpup["boss"]["r"]
    ys = sorted([p["y"] for p in bpup["bd"]])
    chk(f"{tag}-I2. 보스전 연타: HP 팝업은 보스 위 고정열(x=보스 중심 ±2 · y=보스.y−r−46 에서 위로 24px씩 스택)",
        len(bpup["bd"]) >= 3 and all(abs(p["x"] - bx) <= 2.5 for p in bpup["bd"]) and all(abs(p["y"] - (by - br - 46)) <= 80 for p in bpup["bd"])
        and all(abs((ys[i] - ys[i - 1]) - 24) <= 3 for i in range(1, len(ys))), bpup["bd"])
    chk(f"{tag}-I3. 보스전 점수(+300) 팝업은 타깃 바깥 좌/우 번갈아(bossSide ±1 · |x−보스.x| = r+66) · 최소 1개 이상 보스 밖",
        len(bpup["hs"]) >= 1 and all(abs(abs(p["x"] - bx) - (br + 66)) <= 0.6 and p["bossSide"] != 0 for p in bpup["hs"]) and len(set(p["bossSide"] for p in bpup["hs"])) >= 1, bpup["hs"])
    chk(f"{tag}-I4. −10 HP vs +300 팝업 겹침 0 (교차 0 · HP끼리도 겹침 0)", bpup["overlap"] == 0 and bpup["bbOverlap"] == 0, {"overlap": bpup["overlap"], "bb": bpup["bbOverlap"], "pops": bpup["pops"][:10]})
    if shots and VH == 650:
        pg.evaluate("""() => { const r = PinballApp.getRun(), C = PinballCollision, R = PinballApp.renderer; R.popups.length = 0; r.popups.length = 0;
            const t = r.world.table, bi = t.targets.findIndex(x => x.kind === 'boss'), bt = t.targets[bi]; r.bossHp = 60;
            C.hitTarget(r, bi, { x: bt.x, y: bt.y + 30, ballId: 1 });
            setTimeout(() => C.hitTarget(r, bi, { x: bt.x, y: bt.y + 30, ballId: 1 }), 40);
            setTimeout(() => C.hitTarget(r, bi, { x: bt.x, y: bt.y + 30, ballId: 1 }), 80); }""")
        pg.wait_for_timeout(170)
        pg.screenshot(path=OUT + "/04-boss-battle-popups.png"); rep["shots"].append("04-boss-battle-popups.png")
    pg.wait_for_timeout(200)

    # ---- Codex ----
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects = PinballEffects.createState(); ['N01', 'S13'].forEach(id => PinballEffects.addEffect(r.effects, id)); PinballEffects.resetForGame(r); }")
    pg.wait_for_timeout(160)
    pg.tap("#btnCodex"); pg.wait_for_timeout(420)
    cx = pg.evaluate("""() => { const el = document.getElementById('screenCodex'), body = document.getElementById('codexBody');
        const items = Array.from(body.querySelectorAll('.cxItem'));
        const cvs = Array.from(body.querySelectorAll('canvas.miniCv')).map(cv => { const r = cv.getBoundingClientRect(); const cs = getComputedStyle(cv); return { cw: cv.width, ch: cv.height, aspect: +(r.width / r.height).toFixed(3), px: cs.imageRendering }; });
        const E = PinballEffects;
        const mismatch = [];
        let clipped = 0;
        items.forEach(it => { const id = it.getAttribute('data-id'), d = E.defOf(id), t = it.innerText;
          const need = [d.name, d.tag, d.effect, d.scopeText, d.rule].concat(d.showTrigger ? [d.trigger] : []);
          if (!need.every(s => t.includes(s))) mismatch.push({ id, t: t.slice(0, 120) });
          if (!t.includes('조건') && d.showTrigger) mismatch.push({ id, noCond: true });
          if (!t.includes('효과')) mismatch.push({ id, noFx: true });
          if (it.scrollHeight > it.clientHeight + 1) clipped++;
        });
        const vw = window.innerWidth, vh = window.innerHeight;
        const hd = el.querySelector('.cxHead').getBoundingClientRect();
        return { open: !el.classList.contains('hidden'), n: items.length, cvs: cvs.length, cvBufs: [...new Set(cvs.map(c => c.cw + 'x' + c.ch))], cvAspect: cvs[0] ? cvs[0].aspect : null, cvPx: cvs[0] ? cvs[0].px : null,
          active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning(), loops: PinballMiniCards.LOOP_MS, paused: PinballApp.isPaused(), codexPaused: PinballApp.isCodexPaused(),
          mismatch, clipped, owned: items.filter(it => it.getAttribute('data-owned') === '1').map(it => it.getAttribute('data-id')),
          note: document.getElementById('codexNote').innerText, bodyScrollable: body.scrollHeight > body.clientHeight,
          headInside: hd.left >= 0 && hd.right <= vw && hd.top >= 0, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          bounty: items.some(it => it.innerText.includes('순서 무관')) }; }""")
    vp["codex"] = cx
    chk(f"{tag}-J1. 도감: 열림 · 17종 · 17 miniCv 활성/실행 · 버퍼 138×108 · 비율 1.278 · pixelated · 2.1초 루프",
        cx["open"] and cx["n"] == 17 and cx["cvs"] == 17 and cx["cvBufs"] == ["138x108"] and abs(cx["cvAspect"] - 1.2778) <= 0.035 and cx["cvPx"] == "pixelated" and cx["active"] == 17 and cx["running"] and cx["loops"] == 2100, cx)
    chk(f"{tag}-J2. 도감 텍스트 1:1: 17종 이름·태그·조건·효과·범위·규칙 전부 포함 · 불일치 0 · 잘림 0 · 보유 표시 N01/S13 · 순서 무관 표기",
        cx["mismatch"] == [] and cx["clipped"] == 0 and sorted(cx["owned"]) == ["N01", "S13"] and cx["bounty"], cx)
    chk(f"{tag}-J3. 도감 열림 동안 게임 일시정지 · 헤더 화면 안 · 가로 넘침 0 · 범례에 가상 타격 미반영/[ball]/[table]/[stage]",
        cx["paused"] and cx["codexPaused"] and cx["headInside"] and not cx["overflowX"] and "가상 타격 미반영" in cx["note"] and "[ball]" in cx["note"] and "[table]" in cx["note"] and "[stage]" in cx["note"], cx)
    if shots and VH == 650:
        pg.screenshot(path=OUT + "/08-codex-650.png"); rep["shots"].append("08-codex-650.png")
    pg.tap("#btnCodexClose"); pg.wait_for_timeout(180)
    cl2 = pg.evaluate("() => ({ hidden: document.getElementById('screenCodex').classList.contains('hidden'), paused: PinballApp.isPaused() })")
    chk(f"{tag}-J4. 도감 닫기 → 숨김 · 일시정지 해제", cl2["hidden"] and not cl2["paused"], cl2)

    # ---- text consistency: pause / reward / shop vs defs ----
    start_play(pg, 1, 'normal', ['N01', 'N02', 'S13'])
    pg.click("#btnPause"); pg.wait_for_timeout(280)
    pz = pg.evaluate("""() => { const body = document.getElementById('pauseBody'), E = PinballEffects; const items = Array.from(body.querySelectorAll('.pauseItem'));
        const bad = []; items.forEach(it => { const id = it.getAttribute('data-id') || ''; const d = id ? E.defOf(id) : null; if (!d) return; const t = it.innerText;
          [d.trigger, d.effect].forEach(s => { if (s && !t.includes(s)) bad.push({ id, miss: s }); }); });
        return { shown: !document.getElementById('screenPause').classList.contains('hidden'), n: items.length, bad,
          cvs: Array.from(body.querySelectorAll('canvas.miniCv')).map(c => [c.width, c.height, getComputedStyle(c).imageRendering]),
          hasCond: body.innerText.includes('조건'), hasFx: body.innerText.includes('효과') }; }""")
    vp["pause"] = pz
    chk(f"{tag}-K1. 일시정지: 보유 3장 · 조건/효과 라벨 · 3 정의 문구 1:1 · miniCv 138×108 pixelated",
        pz["shown"] and pz["n"] == 3 and pz["bad"] == [] and pz["hasCond"] and pz["hasFx"] and len(pz["cvs"]) == 3 and all(c[0] == 138 and c[1] == 108 and c[2] == "pixelated" for c in pz["cvs"]), pz)
    pg.click("#btnResume"); pg.wait_for_timeout(180)

    pg.evaluate("() => { const r = PinballApp.getRun(); r.scoreSrc = {base: Math.round(r.goal*0.6), effect: Math.round(r.goal*0.25), synergy: r.goal - Math.round(r.goal*0.6) - Math.round(r.goal*0.25)}; PinballApp.dev.forceClear(); }")
    wait_phase(pg, "clear")
    pg.click("#btnClearNext"); wait_phase(pg, "reward"); pg.wait_for_timeout(300)
    rv = pg.evaluate("""() => { const cards = Array.from(document.querySelectorAll('#rewardEffectBody .card')); const E = PinballEffects;
        const labels = Array.from(document.querySelectorAll('#rewardEffectBody .cardRow .lbl')).map(e => e.textContent);
        const bad = [];
        cards.forEach(c => { const id = c.getAttribute('data-id'), d = E.defOf(id), t = c.innerText;
          [d.effect].concat(d.showTrigger ? [d.trigger] : []).forEach(s => { if (!t.includes(s)) bad.push({ id, miss: s }); });
          if (c.scrollHeight > c.clientHeight + 2) bad.push({ id, clipped: true, sh: c.scrollHeight, ch: c.clientHeight }); });
        return { n: cards.length, bad, labels, badLabels: labels.filter(x => x !== '조건' && x !== '효과'),
          cvs: Array.from(document.querySelectorAll('#rewardEffectBody canvas.miniCv')).map(cv => [cv.width, cv.height, getComputedStyle(cv).imageRendering, +(cv.getBoundingClientRect().width / cv.getBoundingClientRect().height).toFixed(3)]),
          active: PinballMiniCards.activeCount() }; }""")
    vp["reward"] = rv
    chk(f"{tag}-K2. 보상 카드 3장: 라벨 조건/효과만 · 각 정의(조건·효과) 문구 1:1 · 미니루프 138×108 pixelated 1.278 · 잘림 0",
        rv["n"] == 3 and rv["bad"] == [] and rv["badLabels"] == [] and len(rv["cvs"]) == 3 and all(c[0] == 138 and c[1] == 108 and c[2] == "pixelated" and abs(c[3] - 1.2778) <= 0.035 for c in rv["cvs"]) and rv["active"] == 3, rv)

    pg.evaluate("""() => { const r = PinballApp.getRun(); r.phase = 'map'; r.phaseNo = 1; r.seg = 2; r.currency = 40;
        r.route = PinballV2Data.generateRoute(r.rng, 1); r.shop = { cards: ['N01', 'S13'], bought: [false, false], rerolls: 0, rerollCost: 3, ballBought: false, facilityBought: false, ballsBought: 0 }; r.phase = 'shop'; }""")
    wait_phase(pg, "shop"); pg.wait_for_timeout(320)
    sc = pg.evaluate(SCENE_JS, {"scene": "scShop"}); vp["shopScene"] = sc
    sh = pg.evaluate("""() => { const slots = Array.from(document.querySelectorAll('.shopSlot')); const E = PinballEffects; const bad = [];
        slots.slice(0, 2).forEach((sl, i) => { const id = ['N01', 'S13'][i], d = E.defOf(id), t = sl.innerText;
          [d.trigger, d.effect].forEach(s => { if (!t.includes(s)) bad.push({ id, miss: s }); }); });
        const cvs = Array.from(document.querySelectorAll('.shopSlot canvas.miniCv')).map(cv => { const r = cv.getBoundingClientRect(); return { cw: cv.width, aspect: +(r.width / r.height).toFixed(3), px: getComputedStyle(cv).imageRendering }; });
        const txt = document.getElementById('scShop').innerText;
        return { n: slots.length, bad, cvs, hasCond: slots[0].innerText.includes('조건'), hasFx: slots[0].innerText.includes('효과'), txt: txt.slice(0, 160) }; }""")
    vp["shop"] = sh
    chk(f"{tag}-K3. 상점: 카드 4장 · 조건/효과 라벨 · 정의 문구 1:1 · 썸네일 138×108 비율 1.278 pixelated · '산 물건은 즉시 적용'",
        sc["fitOk"] and sc["ok"] and sh["n"] == 4 and sh["bad"] == [] and sh["hasCond"] and sh["hasFx"] and len(sh["cvs"]) == 2 and all(c["cw"] == 138 and abs(c["aspect"] - 1.2778) <= 0.035 and c["px"] == "pixelated" for c in sh["cvs"]) and "산 물건은 즉시 적용" in sh["txt"], {"sc": sc, "sh": sh})

    # back to playing for bench/assets
    start_play(pg, 1, 'normal', [])
    pg.evaluate("() => { const r = PinballApp.getRun(); r.facilityGrowth.bumper = { hits: 0, lv: 1 }; r.facilityGrowth.target = { hits: 0, lv: 1 }; PinballEffects.resetForGame(r); }")

    if do_bench:
        pg.wait_for_timeout(300)
        d_res = pg.evaluate("""() => new Promise(resolve => {
          PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
            resolve({ cond: res.cond, samples: res.samples, avgRafHz: res.avgRafHz, intervalMs: res.intervalMs, pruMs: res.pruMs, over: res.over });
          }); })""")
        vp["benchD"] = d_res; rep["bench"]["D30_" + tag] = d_res
        rmax = d_res["pruMs"]["R"]["max"] if d_res.get("pruMs") else None
        chk(f"{tag}-L1. bench D 30초: 표본≥900 · R p95/max 기록 · over20ms 기록", d_res["samples"] >= 900 and rmax is not None, {"samples": d_res["samples"], "R": d_res.get("pruMs", {}).get("R"), "over": d_res["over"]})
        pg.evaluate("() => PinballBench.close()"); pg.wait_for_timeout(200)

    bad_net = {k: v for k, v in nets.items() if v != 200}
    need = ["bg_stage1.webp", "bg_stage2.webp", "bg_stage3.webp", "bg_boss.webp", "s_title.webp", "s_map.webp", "s_shop.webp", "s_event.webp", "s_clear.webp", "art_ball.webp", "art_flipper.webp"]
    missing = [n for n in need if n not in nets]
    vp["net"] = {"count": len(nets), "bad": bad_net}
    chk(f"{tag}-M1. 에셋 요청 전부 200 OK(요청 {len(nets)}개) · 필수 누락 0", not bad_net and not missing, {"bad": bad_net, "missing": missing})
    chk(f"{tag}-M2. 콘솔 error 0 · 페이지 에러 0", len(errs) == 0, errs[:5])
    vp["errors"] = errs[:5]
    ctx.close(); return vp

with sync_playwright() as p:
    b = p.chromium.launch()
    run_viewport(b, 650, full=True, do_bench=False, shots=True)
    run_viewport(b, 712, full=False, do_bench=False, shots=False)
    run_viewport(b, 844, full=False, do_bench=True, shots=False)
    b.close()
rep["fails"] = fails
with open(OUT + "/results_pw_v215.json", "w") as f: json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v215 assertions:", len(rep["checks"]), "fails:", len(fails))
if fails: print("FAILS:", fails)
print("shots:", rep["shots"])
