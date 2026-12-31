# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.6.x — STARFALL GARDEN 아트 풀세트 Playwright 헤드리스 실측
   (390×844 · 390×712 / 스크린샷 0장 — DOM·수치·픽셀 버퍼만)
   · 콘솔/페이지 에러 0 · 가로 넘침 0 · HUD/하단 잘림 0
   · #perfHud 기본 OFF · MAX_DPR 1.5 · imageSmoothingEnabled=false · image-rendering: pixelated
   · bgCanvas: 플레이 중 재구축 0회 · 스테이지 전환(GAME1→2→3)마다 1회씩만 재구축 (bgRebuilds)
   · VFX: bench C(이펙트 OFF) 에서 R.vfx·파티클·링·팝업 0 / 플레이 중 bumper·normal VFX 재생
   · bench D 30초 프로파일 R max · C 4초 프로파일
   · minicards B안: 17종 픽셀 버퍼 고유 · 시점별 변화 · 33/33 라벨 1줄 · 카드/오버레이 레이아웃
   · #chCard 상태별 테두리 색(IDLE/PROGRESS/ACTIVE/DONE) · 박자/시트 워터마크 텍스트 0
"""
import json, os, re
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.6.0"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "bench": {}}
fails = []


def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name)
        print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:600])


BOOT_JS = """() => {
  const R = PinballApp.renderer;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const perf = document.getElementById('perfHud');
  const st = document.getElementById('stage').getBoundingClientRect();
  const SP = window.PinballStarfallSprites;
  return {
    perfOn: PinballPerf.isOn(), perfDisplay: getComputedStyle(perf).display, perfText: perf.textContent,
    dpr: R.view.dpr, maxDpr: PinballRender.MAX_DPR,
    cvPx: [cv.width, cv.height], cvCss: [Math.round(st.width), Math.round(st.height)],
    smoothing: ctx.imageSmoothingEnabled, cssRendering: getComputedStyle(cv).imageRendering,
    botanical: !!window.StarfallBotanical, sprites: !!SP,
    baked: SP ? SP.bakeCount() : -1, cache: SP ? SP.cacheSize() : -1,
    vfxTypes: SP ? SP.VFX_TYPES.length : 0,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    bodyText: document.body.innerText
  };
}"""

PLAY_JS = """() => {
  const q = id => { const b = document.getElementById(id).getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width)}; };
  const card = document.getElementById('chCard');
  const cr = card.getBoundingClientRect();
  const R = PinballApp.renderer;
  const r = PinballApp.getRun();
  const bodyText = document.body.innerText;
  const st = document.getElementById('stage').getBoundingClientRect();
  return {
    vh: window.innerHeight, vw: window.innerWidth,
    hud: q('hud'), stage: q('stage'), bottomHud: q('bottomHud'),
    chCard: {h: Math.round(cr.height), bottom: Math.round(cr.bottom), scrollH: card.scrollHeight, clientH: card.clientHeight, state: card.getAttribute('data-state')},
    chBottomGap: Math.round(window.innerHeight - cr.bottom),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    phase: document.getElementById('app').getAttribute('data-phase'),
    gameIndex: r.gameIndex, stageKind: r.stageKind, renderStage: R.stage,
    bgRebuilds: R.bgRebuilds,
    cvSmoothing: document.getElementById('cv').getContext('2d').imageSmoothingEnabled,
    canvasCss: [Math.round(st.width), Math.round(st.height)], canvasPx: [document.getElementById('cv').width, document.getElementById('cv').height],
    beatText: bodyText.indexOf('1박자') >= 0 || bodyText.indexOf('2박자') >= 0,
    lvText: /LV\\.\\d/.test(bodyText), fText: /F1~F5|F1-F5/.test(bodyText)
  };
}"""

HIT_VFX_JS = """() => {
  const r = PinballApp.getRun(), C = PinballApp.modules.C, R = PinballApp.renderer;
  let pb = null; for (const b of r.world.balls) { const m = r.ballMeta[b.id]; if (m && !m.extra) pb = b; }
  C.hitBumper(r, 0, { ballId: pb.id });
  C.hitBumper(r, 1, { ballId: pb.id });
  C.hitTarget(r, 0, { ballId: pb.id });
  return true;
}"""

VFX_NOW_JS = """() => { const R = PinballApp.renderer; return { vfx: R.vfx.length, types: R.vfx.map(v => v.type), particles: R.particles.length, rings: R.rings.length, popups: R.popups.length }; }"""

CARDS_JS = """() => {
  const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
  const out = cards.map(c => {
    const labels = [...c.querySelectorAll('.cardRow .lbl')].map(l => {
      const rg = document.createRange(); rg.selectNodeContents(l);
      const rects = [...rg.getClientRects()];
      return { text: l.textContent, lineCount: rects.length, h: Math.round(l.getBoundingClientRect().height), w: Math.round(l.getBoundingClientRect().width) };
    });
    const cv = c.querySelector('canvas.miniCv');
    const cb = cv ? cv.getBoundingClientRect() : null;
    return { id: c.getAttribute('data-id'), labels, canvas: cb ? [Math.round(cb.width), Math.round(cb.height)] : null, tk: cv ? [cv.width, cv.height] : null };
  });
  return { count: cards.length, cards: out, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    screen: [...document.querySelectorAll('.overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id) };
}"""

MINI_PIX_JS = """() => {
  const M = PinballMiniCards; M.stopAll();
  const ids = ['N01','N02','N03','N04','N05','N06','N08','S11','S13','S14','S16','S17','R19','R20','R21','L26','L27'];
  const out = {};
  const cv = document.createElement('canvas'); cv.width = 138; cv.height = 108;
  const ctx = cv.getContext('2d');
  const hash = () => { const d = ctx.getImageData(0, 0, 138, 108).data; let h = 2166136261 >>> 0; for (let i = 0; i < d.length; i += 4) { h ^= (d[i] + d[i+1]*3 + d[i+2]*7 + d[i+3]*11); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const countPx = () => { const d = ctx.getImageData(0, 0, 138, 108).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i+3] > 0) n++; return n; };
  for (const id of ids) {
    const hs = [];
    let err = null;
    try {
      for (const p of [0, 0.12, 0.33, 0.45, 0.62, 0.75, 0.9, 0.98]) { M.drawEffect(ctx, id, p); hs.push(hash()); }
      out[id] = { err: null, uniq: new Set(hs).size, px: countPx() };
    } catch (e) { out[id] = { err: String(e) }; }
  }
  // 17종 p=0.62 고유 버퍼
  const eff = {};
  for (const id of ids) { M.drawEffect(ctx, id, 0.62); eff[id] = hash(); }
  // 상태별 (ACTIVE vs DONE) 알파 차이
  M.drawEffect(ctx, 'N01', 0.62, 'ACTIVE'); const hA = hash();
  M.drawEffect(ctx, 'N01', 0.62, 'DONE'); const hD = hash();
  M.drawEffect(ctx, 'N01', 0.62, 'IDLE'); const hI = hash();
  return { out, uniqEff: new Set(Object.values(eff)).size, states: { active: hA, done: hD, idle: hI },
    loopMs: M.LOOP_MS, specKeys: Object.keys(M.MINI_LOOP_SPECS || {}).length, gw: M.GW, gh: M.GH,
    specS16: M.MINI_LOOP_SPECS.S16, specR21: M.MINI_LOOP_SPECS.R21 };
}"""


def wait_phase(pg, phase, timeout=3000):
    pg.wait_for_function("(ph) => PinballApp.getRun().phase === ph", arg=phase, timeout=timeout)
    pg.wait_for_timeout(120)


def goto_next_game(pg):
    """현재 게임 클리어 → 결과 → 다음 → 보상 카드 1장 선택 → 다음 게임 시작"""
    pg.evaluate("() => PinballApp.dev.forceClear()")
    wait_phase(pg, "result")
    pg.evaluate("() => PinballUI.handlers.onAdvance()")
    wait_phase(pg, "rewardEffect")
    first_id = pg.evaluate("() => document.querySelector('#rewardEffectBody .card').getAttribute('data-id')")
    pg.click("#rewardEffectBody .card")
    pg.wait_for_timeout(450)
    return first_id


with sync_playwright() as p:
    b = p.chromium.launch()
    for VH in (844, 712):
        tag = str(VH)
        vp = {}
        rep["viewports"][tag] = vp
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))

        # ── A. 부팅 ─────────────────────────────────────────────
        pg.goto(URL, wait_until="load")
        pg.wait_for_timeout(400)
        boot = pg.evaluate(BOOT_JS)
        vp["boot"] = boot
        chk(f"{tag}-A1. 부팅 콘솔/페이지 에러 0", len(errs) == 0 and not [l for l in logs if l.startswith("error")], {"errs": errs, "logs": logs[:5]})
        chk(f"{tag}-A2. #perfHud 기본 OFF (isOn false · display none · text 빈값)",
            boot["perfOn"] is False and boot["perfDisplay"] == "none" and boot["perfText"] == "", {"perfOn": boot["perfOn"], "display": boot["perfDisplay"], "text": boot["perfText"]})
        chk(f"{tag}-A3. MAX_DPR 1.5 · renderer.view.dpr 1.5 · 메인 캔버스 픽셀 = CSS×1.5 (devicePixelRatio 2 → 상한 1.5)",
            boot["dpr"] == 1.5 and boot["maxDpr"] == 1.5 and abs(boot["cvPx"][0] - boot["cvCss"][0] * 1.5) <= 2 and abs(boot["cvPx"][1] - boot["cvCss"][1] * 1.5) <= 2,
            {"dpr": boot["dpr"], "cvPx": boot["cvPx"], "cvCss": boot["cvCss"]})
        chk(f"{tag}-A4. 모든 캔버스 픽셀 모드: ctx.imageSmoothingEnabled false · CSS image-rendering pixelated",
            boot["smoothing"] is False and "pixelated" in boot["cssRendering"], {"smoothing": boot["smoothing"], "css": boot["cssRendering"]})
        chk(f"{tag}-A5. StarfallBotanical · PinballStarfallSprites 로드 · 사전 캐시 스프라이트 ≥ 40개 (warm) · VFX 타입 6",
            boot["botanical"] and boot["sprites"] and boot["baked"] >= 40 and boot["cache"] >= 40 and boot["vfxTypes"] == 6,
            {"baked": boot["baked"], "cache": boot["cache"], "vfx": boot["vfxTypes"]})
        chk(f"{tag}-A6. 시작 화면 가로 넘침 0 · 시트 워터마크/박자 문구 0", not boot["overflowX"] and "LV." not in boot["bodyText"].replace("Lv.", "") and "1박자" not in boot["bodyText"] and "2박자" not in boot["bodyText"], None)

        # ── B. 플레이: 레이아웃 · bgRebuilds ────────────────────
        pg.click("#btnStart")
        pg.wait_for_timeout(500)
        pl = pg.evaluate(PLAY_JS)
        vp["play1"] = pl
        chk(f"{tag}-B1. 플레이 레이아웃: HUD ≤ stage ≤ bottomHud · 가로 넘침 0 · #chCard 78px · 하단 여유 ≥ 4",
            pl["hud"]["bottom"] <= pl["stage"]["top"] and pl["stage"]["bottom"] <= pl["bottomHud"]["top"] and not pl["overflowX"] and pl["chCard"]["h"] == 78 and pl["chBottomGap"] >= 4,
            {"hud": pl["hud"], "stage": pl["stage"], "bottom": pl["bottomHud"], "ch": pl["chCard"], "gap": pl["chBottomGap"]})
        chk(f"{tag}-B2. GAME 1 잠든 정원 진입 · renderer.stage 1 · dpr 1.5 유지 · imageSmoothingEnabled false",
            pl["phase"] == "playing" and pl["gameIndex"] == 1 and pl["renderStage"] == 1 and pl["cvSmoothing"] is False and abs(pl["canvasPx"][0] - pl["canvasCss"][0] * 1.5) <= 2,
            {"gameIndex": pl["gameIndex"], "stage": pl["renderStage"], "px": pl["canvasPx"], "css": pl["canvasCss"]})
        b0 = pl["bgRebuilds"]
        pg.wait_for_timeout(800)
        pl2 = pg.evaluate(PLAY_JS)
        chk(f"{tag}-B3. 플레이 중 bgCanvas 재구축 0회 (0.8초 대기 bgRebuilds 변화 없음)",
            pl2["bgRebuilds"] == b0, {"before": b0, "after": pl2["bgRebuilds"]})

        # ── C. VFX 재생 (플레이 중 실제 타격 → sync 스폰) ──────
        pg.evaluate(HIT_VFX_JS)
        pg.wait_for_timeout(70)
        vf1 = pg.evaluate(VFX_NOW_JS)
        pg.wait_for_timeout(900)
        vf2 = pg.evaluate(VFX_NOW_JS)
        vp["vfx"] = {"alive": vf1, "after": vf2}
        chk(f"{tag}-C1. 실제 타격 후 VFX 스폰(범퍼 활성화·일반 충돌) · 0.9초 뒤 소멸(잔류 0)",
            vf1["vfx"] > 0 and "bumper" in vf1["types"] and vf1["particles"] > 0 and vf2["vfx"] == 0,
            {"alive": vf1, "after": vf2})

        # ── D. 스테이지 전환: bgCanvas 1회 재구축 ──────────────
        pg.evaluate("() => PinballApp.dev.forceClear()")
        wait_phase(pg, "result")
        pg.evaluate("() => PinballUI.handlers.onAdvance()")
        wait_phase(pg, "rewardEffect")
        cards = pg.evaluate(CARDS_JS)
        vp["cards3"] = {"count": cards["count"], "overflowX": cards["overflowX"]}
        chk(f"{tag}-D0. 보상 화면: 카드 3장 · 가로 넘침 0 · 화면 전환 정상",
            cards["count"] == 3 and not cards["overflowX"] and cards["screen"] == ["screenRewardEffect"], {"count": cards["count"], "screen": cards["screen"]})

        # 17종 전체 카드 렌더 → 라벨 33개 lineCount 검사
        pg.evaluate("""() => {
          const r = PinballApp.getRun(), E = PinballApp.modules.E;
          r.phase = 'rewardEffect'; r.rewardMode = 'normal'; r.rewardChoices = E.EFFECTS.map(d => d.id);
          PinballUI.lastPhaseKey = '';
        }""")
        pg.wait_for_timeout(350)
        cards = pg.evaluate(CARDS_JS)
        vp["cards"] = cards
        labels = [l for c in cards["cards"] for l in c["labels"]]
        chk(f"{tag}-D1. 보상 카드 17종 전체 렌더 · 라벨 33개(트리거 16 + 이펙트 17) 전부 lineCount === 1 · 폭 38px · 가로 넘침 0",
            cards["count"] == 17 and len(labels) == 33 and all(l["lineCount"] == 1 for l in labels) and all(l["w"] == 38 for l in labels) and not cards["overflowX"],
            {"count": cards["count"], "labels": len(labels), "bad": [l for l in labels if l["lineCount"] != 1][:4], "widths": sorted(set(l["w"] for l in labels))})
        chk(f"{tag}-D2. 카드 미니 캔버스 슬롯 92×72 CSS · 내부 138×108 (dpr 1.5)",
            all(c["canvas"] == [92, 72] for c in cards["cards"]) and all(c["tk"] == [138, 108] for c in cards["cards"]),
            {"canvas": cards["cards"][0]["canvas"], "tk": cards["cards"][0]["tk"]})

        # minicards B안 실측 (실제 Canvas 픽셀 버퍼)
        mini = pg.evaluate(MINI_PIX_JS)
        vp["mini"] = mini
        ids = list(mini["out"].keys())
        errs0 = [i for i in ids if mini["out"][i]["err"]]
        uniq_ok = all(mini["out"][i]["uniq"] >= 4 for i in ids)
        chk(f"{tag}-D3. minicards B안: 17종 drawEffect 에러 0 · 시점별 픽셀 변화(해시 ≥4단계) · p=0.62 17종 전부 고유 버퍼",
            len(errs0) == 0 and uniq_ok and mini["uniqEff"] == 17,
            {"errs": errs0, "uniqEff": mini["uniqEff"], "minUniq": min(mini["out"][i]["uniq"] for i in ids)})
        chk(f"{tag}-D4. 64×20 논리 그리드 · MINI_LOOP_SPECS 17종 · S16 trig AUTO · R21 sep ⇒ · 상태(ACTIVE≠DONE≠IDLE) 버퍼 차이",
            mini["gw"] == 64 and mini["gh"] == 20 and mini["specKeys"] == 17 and mini["specS16"]["trig"] == "AUTO" and mini["specR21"]["sep"] == "⇒" and
            len({mini["states"]["active"], mini["states"]["done"], mini["states"]["idle"]}) == 3,
            {"gw": mini["gw"], "specKeys": mini["specKeys"], "s16": mini["specS16"], "r21sep": mini["specR21"]["sep"], "states": mini["states"]})

        # 카드 선택 → GAME 2 (17종 목록에서 고른 첫 카드)
        pg.click("#rewardEffectBody .card")
        pg.wait_for_timeout(500)
        g2 = pg.evaluate(PLAY_JS)
        vp["game2"] = g2
        chk(f"{tag}-D5. GAME 1→2 전환: stage 2 · bgCanvas 정확히 1회만 재구축(bgRebuilds = b0+1) · 재진입 대기 후 추가 0",
            g2["gameIndex"] == 2 and g2["renderStage"] == 2 and g2["bgRebuilds"] == b0 + 1, {"b0": b0, "now": g2["bgRebuilds"], "stage": g2["renderStage"]})
        pg.wait_for_timeout(600)
        g2b = pg.evaluate(PLAY_JS)
        chk(f"{tag}-D6. GAME 2 플레이 중 bgCanvas 재구축 0회", g2b["bgRebuilds"] == b0 + 1, {"before": g2["bgRebuilds"], "after": g2b["bgRebuilds"]})

        # GAME 2 → GAME 3 (보스)
        goto_next_game(pg)
        g3 = pg.evaluate(PLAY_JS)
        vp["game3"] = g3
        chk(f"{tag}-D7. GAME 2→3 전환: stage 3(보스) · bgCanvas 재구축 b0+2 (스테이지마다 딱 1회)",
            g3["gameIndex"] == 3 and g3["renderStage"] == 3 and g3["bgRebuilds"] == b0 + 2, {"b0": b0, "now": g3["bgRebuilds"], "stage": g3["renderStage"]})
        pg.wait_for_timeout(500)
        g3b = pg.evaluate(PLAY_JS)
        chk(f"{tag}-D8. GAME 3 플레이 중 bgCanvas 재구축 0회 · #chCard 상태/레이아웃 유지 · 콘솔/페이지 에러 0",
            g3b["bgRebuilds"] == b0 + 2 and g3b["chCard"]["h"] == 78 and not g3b["overflowX"] and len(errs) == 0 and not [l for l in logs if l.startswith("error")],
            {"bg": g3b["bgRebuilds"], "errs": errs})

        # ── E. #chCard 상태 CSS (IDLE/PROGRESS/ACTIVE/DONE) ────
        states = pg.evaluate("""() => {
          const c = document.getElementById('chCard');
          const orig = c.getAttribute('data-state');
          const out = {};
          for (const s of ['idle', 'progress', 'active', 'cd', 'spent']) {
            c.setAttribute('data-state', s);
            const cs = getComputedStyle(c);
            out[s] = { border: cs.borderTopColor, bg: cs.backgroundImage.slice(0, 60), opacity: cs.opacity };
          }
          c.setAttribute('data-state', orig);
          return out;
        }""")
        vp["chStates"] = states
        chk(f"{tag}-E1. #chCard 상태별 테두리·명암 차이 (IDLE/PROGRESS/ACTIVE/DONE=cd·spent 고유 스타일)",
            len({states[s]["border"] for s in states}) >= 3 and states["active"]["border"] != states["idle"]["border"] and states["progress"]["border"] != states["active"]["border"] and float(states["cd"]["opacity"]) < 1,
            states)

        # ── F. bench C (이펙트 OFF) — VFX 0 ────────────────────
        if VH == 844:
            c_res = pg.evaluate("""() => new Promise(resolve => {
              const R = PinballApp.renderer;
              let maxV = 0, maxP = 0, maxRing = 0, maxPop = 0, samples = 0;
              const iv = setInterval(() => {
                samples++;
                if (R.vfx.length > maxV) maxV = R.vfx.length;
                if (R.particles.length > maxP) maxP = R.particles.length;
                if (R.rings.length > maxRing) maxRing = R.rings.length;
                if (R.popups.length > maxPop) maxPop = R.popups.length;
              }, 25);
              PinballBench.run({ cond: 'C', durationSec: 4, warmupMs: 500, dom250: false, sound: false }).then(res => {
                clearInterval(iv);
                resolve({ maxV, maxP, maxRing, maxPop, samples,
                  res: { cond: res.cond, samples: res.samples, measuredSec: res.measuredSec, avgRafHz: res.avgRafHz, interval: res.intervalMs, pru: res.pruMs, over: res.over } });
              });
            })""")
            vp["benchC"] = c_res
            chk("844-F1. bench C(이펙트 OFF) 4초: R.vfx 최대 0 · 파티클 0 · 링 0 · 팝업 0 (sync 미호출 → VFX 스폰 0)",
                c_res["maxV"] == 0 and c_res["maxP"] == 0 and c_res["maxRing"] == 0 and c_res["maxPop"] == 0 and c_res["res"]["samples"] > 60,
                {"maxV": c_res["maxV"], "maxP": c_res["maxP"], "samples": c_res["res"]["samples"]})

            # ── G. bench D (전체 ON) 30초 프로파일 ─────────────
            d_res = pg.evaluate("""() => new Promise(resolve => {
              const R = PinballApp.renderer;
              let maxV = 0, vfxSeen = 0;
              const iv = setInterval(() => { if (R.vfx.length > maxV) maxV = R.vfx.length; if (R.vfx.length) vfxSeen++; }, 50);
              PinballBench.run({ cond: 'D', durationSec: 30, warmupMs: 3000, dom250: false, sound: false }).then(res => {
                clearInterval(iv);
                resolve({ maxV, vfxSeen, res: { cond: res.cond, samples: res.samples, measuredSec: res.measuredSec, avgRafHz: res.avgRafHz,
                  interval: res.intervalMs, pru: res.pruMs, over: res.over, sim: res.sim, spikes: res.spikes } });
              });
            })""")
            vp["benchD"] = d_res
            rep["bench"]["D30"] = d_res
            rmax = d_res["res"]["pru"]["R"]["max"] if d_res["res"]["pru"]["R"] else None
            chk("844-G1. bench D(전체 ON) 30초: VFX 재생 확인(vfx 관측 > 0) · 표본 ≥ 900 · R max 수치 기록",
                d_res["vfxSeen"] > 0 and d_res["res"]["samples"] >= 900 and rmax is not None,
                {"vfxSeen": d_res["vfxSeen"], "maxV": d_res["maxV"], "samples": d_res["res"]["samples"], "avgHz": d_res["res"]["avgRafHz"], "R": d_res["res"]["pru"]["R"], "P": d_res["res"]["pru"]["P"], "interval": d_res["res"]["interval"]})

            pg.evaluate("() => PinballBench.close()")
            pg.wait_for_timeout(200)

        # ── H. 마무리: 오버레이 스크롤/버튼 잘림 없음 (런 요약) ─
        pg.evaluate("() => PinballApp.dev.forceClear()")
        pg.wait_for_timeout(200)
        wait_phase(pg, "result")
        pg.evaluate("() => PinballUI.handlers.onAdvance()")
        wait_phase(pg, "summary")
        summ = pg.evaluate("""() => {
          const btn = document.getElementById('btnNewGame').getBoundingClientRect();
          const body = document.querySelector('#screenSummary .ovBody');
          return { vh: window.innerHeight, btn: { top: Math.round(btn.top), bottom: Math.round(btn.bottom), h: Math.round(btn.height) },
            gap: Math.round(window.innerHeight - btn.bottom), scroll: [body.scrollHeight, body.clientHeight],
            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            screen: [...document.querySelectorAll('.overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id) };
        }""")
        vp["summary"] = summ
        chk(f"{tag}-H1. 런 요약 화면: '새 게임' 버튼 화면 안 · 높이 ≥44 · 하단 여유 ≥ 4 · 가로 넘침 0",
            summ["screen"] == ["screenSummary"] and summ["btn"]["bottom"] <= VH - 4 and summ["btn"]["h"] >= 44 and summ["gap"] >= 4 and not summ["overflowX"],
            summ)
        chk(f"{tag}-H2. 전체 세션 콘솔 error 0 · 페이지 에러 0",
            len(errs) == 0 and not [l for l in logs if l.startswith("error")], {"errs": errs, "errs2": [l for l in logs if l.startswith("error")][:5]})
        ctx.close()

    b.close()

rep["fails"] = fails
with open(OUT + "/results_pw_v170.json", "w") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("pw_v170 assertions:", len(rep["checks"]), "fails:", len(fails))
if fails:
    print("FAILED:", fails)
