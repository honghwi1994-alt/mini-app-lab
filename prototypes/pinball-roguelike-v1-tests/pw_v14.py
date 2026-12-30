# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.4 — Playwright 390×844 검수 (iOS 렉 최적화 실측 · 아웃레인 Y-분기 · 스크린샷 4종)"""
import json, os
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.4"
os.makedirs(OUT, exist_ok=True)
logs, errs = [], []
rep = {"shots": [], "checks": {}}


def snap(pg, name, note, clip=None):
    path = f"{OUT}/{name}"
    if clip:
        pg.screenshot(path=path, clip=clip)
    else:
        pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name, note)


def layout(pg):
    return pg.evaluate("""() => {
      const ids = ['hud','stage','bottomHud','controls'];
      const r = {}; ids.forEach(id => { const b = document.getElementById(id).getBoundingClientRect(); r[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; });
      const overlaps = [];
      for (let i = 0; i < ids.length - 1; i++) { const a = r[ids[i]], c = r[ids[i+1]]; if (a[3] > c[1] + 0.5) overlaps.push(ids[i] + '>' + ids[i+1]); }
      const v = PinballApp.renderer.view;
      return { rects: r, overlaps,
               bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
               bodyScrollW: document.documentElement.scrollWidth, bodyClientW: document.documentElement.clientWidth,
               view: { w: v.w, h: v.h, dpr: v.dpr, scale: +v.scale.toFixed(4), ox: Math.round(v.ox * 10) / 10, oy: Math.round(v.oy * 10) / 10 },
               canvas: [document.getElementById('cv').width, document.getElementById('cv').height],
               windowDpr: window.devicePixelRatio };
    }""")


def world_clip(lay, wx0, wy0, wx1, wy1):
    v = lay["view"]
    r = lay["rects"]["stage"]
    sx, sy = r[0], r[1]
    x0 = sx + v["ox"] + wx0 * v["scale"]; y0 = sy + v["oy"] + wy0 * v["scale"]
    x1 = sx + v["ox"] + wx1 * v["scale"]; y1 = sy + v["oy"] + wy1 * v["scale"]
    return {"x": max(0, x0), "y": max(0, y0), "width": min(390 - max(0, x0), x1 - max(0, x0)), "height": min(844 - max(0, y0), y1 - max(0, y0))}


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(450)
    pre = pg.evaluate("() => ({ phase: PinballApp.getRun().phase, bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits })")
    rep["checks"]["intro_bg"] = pre

    # ── A. dpr 1.5 상한 · bgCanvas 캐시 실측 ───────────────────────────
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    a0 = pg.evaluate("""() => { const R = PinballApp.renderer, v = R.view; return { dpr: v.dpr, windowDpr: window.devicePixelRatio,
      canvas: [document.getElementById('cv').width, document.getElementById('cv').height], w: v.w, h: v.h,
      bgRebuilds: R.bgRebuilds, bgHits: R.bgHits, hasBgCanvas: !!document.querySelector('canvas') }; }""")
    pg.wait_for_timeout(1000)
    a1 = pg.evaluate("() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits })")
    pg.evaluate("() => PinballApp.renderer.resize()"); pg.wait_for_timeout(150)
    a2 = pg.evaluate("() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits })")
    rep["checks"]["dpr_bgcache"] = {"start": a0, "after1s": a1, "afterResize": a2}
    print("dpr/bgcache", rep["checks"]["dpr_bgcache"])

    # 분기 포스트 픽셀 확인 (월드 44,590 / 314,590) — bgCanvas 캐시에 실제로 그려졌는지
    postpx = pg.evaluate("""() => { const v = PinballApp.renderer.view; const cv = document.getElementById('cv'), g = cv.getContext('2d');
      const out = {};
      for (const [name, wx, wy] of [['PL', 44, 590], ['PR', 314, 590], ['bgEmpty', 179, 120]]) {
        const sx = Math.round((v.ox + wx * v.scale) * v.dpr), sy = Math.round((v.oy + wy * v.scale) * v.dpr);
        const d = g.getImageData(sx, sy, 1, 1).data; out[name] = [d[0], d[1], d[2]];
      }
      return out; }""")
    rep["checks"]["post_pixels"] = postpx
    print("postpx", postpx)

    # CSS transition 제거 (계산 스타일)
    css = pg.evaluate("""() => { const o = getComputedStyle(document.getElementById('objBar'));
      const c = getComputedStyle(document.getElementById('chBar'));
      const bb = getComputedStyle(document.getElementById('bossBar'));
      return { objBar: o.transitionDuration, chBar: c.transitionDuration, bossBar: bb.transitionDuration }; }""")
    rep["checks"]["bar_transitions"] = css
    print("css", css)

    rep["checks"]["layout_playing"] = layout(pg)
    snap(pg, "01-full-table.png", "v1.4 전체 400×800 판 — 분기 포스트·분기 가이드·정적 레이어 캐시 렌더")

    # ── B. 좌/우 아웃레인·인레인 2갈래 분기 확대 컷 ─────────────────────
    lay = layout(pg)
    # 공이 화면 밖에서 방해하지 않게 레인에 정지시켜 둔다 (game start 직후 이미 레인 하단)
    clipL = world_clip(lay, 6, 540, 116, 762)
    clipR = world_clip(lay, 242, 540, 352, 762)
    snap(pg, "_zoom_left.png", "좌측 분기 확대", clip=clipL)
    snap(pg, "_zoom_right.png", "우측 분기 확대", clip=clipR)
    # 좌/우 확대 컷을 한 장으로 (2배 확대 · 라벨)
    from PIL import Image, ImageDraw
    il = Image.open(OUT + "/_zoom_left.png"); ir = Image.open(OUT + "/_zoom_right.png")
    sc = 2
    il = il.resize((il.width * sc, il.height * sc), Image.LANCZOS); ir = ir.resize((ir.width * sc, ir.height * sc), Image.LANCZOS)
    gap = 16
    comb = Image.new("RGB", (il.width + ir.width + gap, max(il.height, ir.height) + 26), (4, 6, 13))
    comb.paste(il, (0, 26)); comb.paste(ir, (il.width + gap, 26))
    dr = ImageDraw.Draw(comb)
    dr.text((6, 6), "LEFT outlane | inlane fork (post 44,590 + arm 38,558->44,590)", fill=(224, 242, 254))
    dr.text((il.width + gap + 6, 6), "RIGHT outlane | inlane fork (post 314,590 + arm 320,558->314,590)", fill=(224, 242, 254))
    comb.save(OUT + "/02-outlane-split-zoom.png")
    rep["shots"].append({"file": OUT + "/02-outlane-split-zoom.png", "note": "좌/우 아웃레인·인레인 Y-분기 확대 컷 2배 (분기 포스트 + 분기 가이드 + 인레인 입구 가이드)"})
    for f in ("_zoom_left.png", "_zoom_right.png"):
        try: os.remove(OUT + "/" + f)
        except OSError: pass
    rep["checks"]["zoom_clips"] = {"left": clipL, "right": clipR}

    # ── C. 멀티볼 팝업(텍스트 가독성 — 윤곽선 텍스트 제거 후) ──────────
    pg.evaluate("() => { PinballApp.getRun().goal = 1e9; }")
    pg.evaluate("() => { const r = PinballApp.getRun(); PinballApp.modules.C.activateMultiball(r, 3, 8); }")
    pg.wait_for_timeout(80)
    pg.evaluate("""() => {
      const r = PinballApp.getRun(), w = r.world, bs = w.balls;
      r.popups.length = 0; PinballApp.renderer.popups.length = 0;
      const spots = [[179, 318, 0, 900], [146, 326, 330, 520], [212, 326, -330, 520]];
      for (let i = 0; i < bs.length && i < 3; i++) { const s = spots[i]; bs[i].x = s[0]; bs[i].y = s[1]; bs[i].vx = s[2]; bs[i].vy = s[3]; bs[i].still = 0; }
      w.contacts = {}; w.rearm = {}; w.sensorState = {};
    }""")
    pg.wait_for_timeout(160)
    ps = pg.evaluate("() => PinballApp.renderer.popups.filter(p => p.kind === 'hit').map(p => ({ x: Math.round(p.x), y: Math.round(p.y), total: p.total, combo: p.combo, milestone: p.milestone, age: +p.age.toFixed(2) }))")
    rep["checks"]["multiball_popups"] = ps
    print("popups", len(ps), ps[:4])
    snap(pg, "03-multiball-no-stroketext.png", "멀티볼 3공 연속 충돌 — 윤곽선 텍스트 제거(fillText 1px 오프셋) 후 COMBO·총점 가독성")

    # ── D. 보상 카드 화면 ────────────────────────────────────────────────
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(300)
    pg.click("#btnStart"); pg.wait_for_timeout(250)
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(300)
    res = pg.evaluate("() => ({ phase: PinballApp.getRun().phase, title: document.getElementById('resultTitle').textContent })")
    pg.keyboard.press("Space"); pg.wait_for_timeout(300)
    cards = pg.evaluate("""() => { const r = PinballApp.getRun(); return { phase: r.phase, choices: r.rewardChoices && r.rewardChoices.slice(), n: document.querySelectorAll('#rewardEffectBody .card').length }; }""")
    rep["checks"]["reward_cards"] = {"result": res, "cards": cards}
    print("reward", rep["checks"]["reward_cards"])
    snap(pg, "04-reward-cards.png", "보상 카드 3택1 화면")

    # 새 스테이지(forceClear→보상→다음 게임)에서 bgCanvas 리빌드 확인
    before = pg.evaluate("() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits })")
    pg.keyboard.press("1"); pg.wait_for_timeout(250)      # 효과 선택 → 시설 강화
    pg.keyboard.press("1"); pg.wait_for_timeout(400)      # 시설 선택 → GAME 2 시작
    a3 = pg.evaluate("() => { const r = PinballApp.getRun(), R = PinballApp.renderer; return { gameIndex: r.gameIndex, kind: r.stageKind, bgRebuilds: R.bgRebuilds, bgHits: R.bgHits }; }")
    rep["checks"]["stage_change_before"] = before
    rep["checks"]["after_stage_change"] = a3
    print("stage", a3)

    rep["checks"]["final_layout"] = layout(pg)
    rep["console_logs"] = logs[:40]
    rep["page_errors"] = errs[:20]
    rep["console_error_count"] = len([x for x in logs if x.startswith("error")]) + len(errs)
    with open(OUT + "/pw_report.json", "w") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({"console_errors": rep["console_error_count"], "page_errors": errs[:5], "logs": logs[:6]}, ensure_ascii=False))
    b.close()
