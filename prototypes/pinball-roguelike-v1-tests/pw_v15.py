# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.5 — Playwright 390×844 검수 (10종 통합 패치 · 스크린샷 5종 + 실측)"""
import json, os, re
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.5"
os.makedirs(OUT, exist_ok=True)
logs, errs = [], []
rep = {"shots": [], "checks": {}}
V14_SCALE = 0.7056
V14_TABLE_W = 400 * V14_SCALE   # v1.4: 월드 400 전체를 390 폭 안에 맞춤


def snap(pg, name, note, clip=None):
    path = f"{OUT}/{name}"
    if clip:
        pg.screenshot(path=path, clip=clip)
    else:
        pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name)
    return path


def layout(pg):
    return pg.evaluate("""() => {
      const ids = ['hud','stage','bottomHud'];
      const r = {}; ids.forEach(id => { const b = document.getElementById(id).getBoundingClientRect(); r[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom), Math.round(b.height)]; });
      const overlaps = [];
      for (let i = 0; i < ids.length - 1; i++) { const a = r[ids[i]], c = r[ids[i+1]]; if (a[3] > c[1] + 0.5) overlaps.push(ids[i] + '>' + ids[i+1]); }
      const v = PinballApp.renderer.view;
      const no = document.getElementById('nextObj').getBoundingClientRect();
      const sr = document.getElementById('scoreRow').getBoundingClientRect();
      const ec = document.getElementById('effectChips').getBoundingClientRect();
      const cpu = document.getElementById('perfHud').getBoundingClientRect();
      return { rects: r, overlaps,
        bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        view: { w: v.w, h: v.h, dpr: v.dpr, scale: +v.scale.toFixed(4), ox: Math.round(v.ox * 10) / 10, oy: Math.round(v.oy * 10) / 10 },
        canvas: [document.getElementById('cv').width, document.getElementById('cv').height],
        windowDpr: window.devicePixelRatio,
        tableWpx: +(372 * v.scale).toFixed(1),
        tableHpx: +(766 * v.scale).toFixed(1),
        hudBlock: [Math.round(no.left), Math.round(no.top), Math.round(no.right), Math.round(no.bottom)],
        scoreBottom: Math.round(sr.bottom), chipsTop: Math.round(ec.top),
        nextObjOverlap: (no.top < sr.bottom - 0.5) || (no.bottom > ec.top + 0.5),
        perfRect: [Math.round(cpu.left), Math.round(cpu.top), Math.round(cpu.right), Math.round(cpu.bottom)],
        perfPE: getComputedStyle(document.getElementById('perfHud')).pointerEvents,
        hasControls: !!document.getElementById('controls'), hasBtnPlunger: !!document.getElementById('btnPlunger'),
        overflowEls: [...document.querySelectorAll('#hud *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible').length };
    }""")


def world_clip(lay, wx0, wy0, wx1, wy1):
    v = lay["view"]; r = lay["rects"]["stage"]
    sx, sy = r[0], r[1]
    x0 = sx + v["ox"] + wx0 * v["scale"]; y0 = sy + v["oy"] + wy0 * v["scale"]
    x1 = sx + v["ox"] + wx1 * v["scale"]; y1 = sy + v["oy"] + wy1 * v["scale"]
    return {"x": max(0, x0), "y": max(0, y0), "width": min(390 - max(0, x0), x1 - max(0, x0)), "height": min(844 - max(0, y0), y1 - max(0, y0))}


def pixel(pg, wx, wy):
    return pg.evaluate("""([wx, wy]) => { const v = PinballApp.renderer.view; const cv = document.getElementById('cv'), g = cv.getContext('2d');
      const sx = Math.round((v.ox + wx * v.scale) * v.dpr), sy = Math.round((v.oy + wy * v.scale) * v.dpr);
      const d = g.getImageData(sx, sy, 1, 1).data; return [d[0], d[1], d[2]]; }""", [wx, wy])


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(450)

    # ── A. 시작 → 390×844 레이아웃 · 판 최대화 실측 ──────────────────────
    pg.click("#btnStart"); pg.wait_for_timeout(2600)   # perf HUD 2초 창이 안정될 때까지
    lay = layout(pg)
    scale = lay["view"]["scale"]
    lay["compare_v14"] = {"v14_scale": V14_SCALE, "v15_scale": scale, "scale_ratio": round(scale / V14_SCALE, 3),
                          "area_ratio": round((scale / V14_SCALE) ** 2, 3), "width_ratio": round(lay["tableWpx"] / V14_TABLE_W, 3),
                          "v14_view_h": 568.5, "v15_view_h": lay["view"]["h"]}
    rep["checks"]["layout_playing"] = lay
    print("layout", lay["view"], lay["compare_v14"])
    rep["checks"]["nextObj_dom"] = pg.evaluate("() => ({ text: document.getElementById('noText').textContent, detail: document.getElementById('noDetail').textContent, time: document.getElementById('noTime').textContent, state: document.getElementById('nextObj').getAttribute('data-state') })")

    # perf HUD: 형식 · 갱신 주기 실측 · pointer-events none
    p0 = pg.evaluate("() => ({ s: PinballPerf.stats(), t: performance.now() })")
    pg.wait_for_timeout(1050)
    p1 = pg.evaluate("() => ({ s: PinballPerf.stats(), t: performance.now() })")
    perf_text = p1["s"]["text"]
    writes_delta = p1["s"]["writes"] - p0["s"]["writes"]
    rep["checks"]["perf_hud"] = {"text": perf_text, "writes_in_1050ms": writes_delta, "intervalMs": pg.evaluate("() => PinballPerf.intervalMs"),
                                 "maxWindowMs": pg.evaluate("() => PinballPerf.maxWindowMs"), "pe": lay["perfPE"], "perfEl": p1["s"]}
    print("perf", perf_text, "writes/1.05s", writes_delta)

    # 발사 레인: 공 위 힌트 · 게이트/Lane-cam
    lane = pg.evaluate("""() => { const r = PinballApp.getRun(), b = r.world.balls[0], w = r.world;
      return { laneBall: !!PinballApp.modules.P.getLaneBall(w), ball: b && [Math.round(b.x), Math.round(b.y)], charged: w.table.kickback.charged,
        nextObjText: document.getElementById('noText').textContent }; }""")
    rep["checks"]["lane_wait"] = lane
    snap(pg, "01-full-maximized.png", "v1.5 전체 — 하단 버튼 줄 없음 · 판 최대화(scale %.4f) · 공 위 '길게 눌러 발사' 힌트 · 우상단 ms 계측기 · NEXT OBJECTIVE" % scale)

    # ── B. 왼쪽 구제 장치: 충전(켜짐) 확대 컷 ─────────────────────────────
    clipKb = world_clip(lay, 8, 676, 104, 772)
    snap(pg, "_kb_on.png", "왼쪽 아웃레인 구제 장치 충전", clip=clipKb)
    px_on = pixel(pg, 25, 748)
    rep["checks"]["kickback_charged_pixel"] = px_on

    # ── C. 발사 레인 직접 터치 차지/발사 ─────────────────────────────────
    # 스테이지/점수 유지 위해 오른쪽 레인 영역(월드 x>=330,y>=610) 클릭 좌표 계산
    r = lay["rects"]["stage"]; v = lay["view"]
    def w2c(wx, wy):
        return [r[0] + v["ox"] + wx * scale, r[1] + v["oy"] + wy * scale]
    lx, ly = w2c(362, 700)
    pg.mouse.move(lx, ly); pg.mouse.down()
    pg.wait_for_timeout(450)
    mid = pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.balls[0]; return { plunger: PinballApp.getPlunger(), ball: b && [Math.round(b.x), Math.round(b.y)], ballVy: b && +b.vy.toFixed(1), lane: !!PinballApp.modules.P.getLaneBall(r.world) }; }")
    pg.mouse.up(); pg.wait_for_timeout(90)
    after = pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.balls[0]; return { plunger: PinballApp.getPlunger(), ball: b && [Math.round(b.x), Math.round(b.y)], ballVy: b && +b.vy.toFixed(1), lane: !!PinballApp.modules.P.getLaneBall(r.world), flipperUp: r.world.flippers.map(f => f.up), launches: r.world.events.filter(e => e.type === 'launch').length }; }")
    rep["checks"]["lane_touch_launch"] = {"during": mid, "after": after}
    print("lane touch", mid, after)

    # 발사 직후: 레인 공 없음 → 같은 우하단 터치는 오른쪽 플리퍼로 (발사 아님)
    pg.wait_for_timeout(250)
    pg.mouse.move(lx, ly); pg.mouse.down(); pg.wait_for_timeout(60)
    fl = pg.evaluate("() => ({ flipperUp: PinballApp.getRun().world.flippers.map(f => f.up), plunger: PinballApp.getPlunger() })")
    pg.mouse.up()
    rep["checks"]["lane_region_after_launch_is_flipper"] = fl

    # ── D. PC Space 차지샷 (새 공 대기까지 대기 후) ────────────────────────
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(300)
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    pg.keyboard.down("Space"); pg.wait_for_timeout(420)
    sp_mid = pg.evaluate("() => PinballApp.getPlunger()")
    pg.keyboard.up("Space"); pg.wait_for_timeout(80)
    sp_after = pg.evaluate("() => { const b = PinballApp.getRun().world.balls[0]; return { plunger: PinballApp.getPlunger(), vy: b && +b.vy.toFixed(1) }; }")
    rep["checks"]["pc_space_charge"] = {"during": sp_mid, "after": sp_after}
    # 화면 전환 가드: 결과 화면에서 Space 누른 채 넘어가도 plunger 가 새지 않는다
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(200)
    pg.keyboard.down("Space"); pg.wait_for_timeout(120); pg.keyboard.up("Space"); pg.wait_for_timeout(200)
    guard = pg.evaluate("() => ({ phase: PinballApp.getRun().phase, plunger: PinballApp.getPlunger() })")
    rep["checks"]["phase_guard"] = guard
    print("space", sp_mid, sp_after, "guard", guard)

    # ── E. 보상 카드: 기본 포커스 0개 · 방향키 시에만 활성화 · 숫자키 ─────
    pg.keyboard.press("Space"); pg.wait_for_timeout(260)   # 결과 → 보상(효과 카드)
    rw0 = pg.evaluate("""() => { const r = PinballApp.getRun(); const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      const before = cards.map(c => getComputedStyle(c.querySelector('.cardName'), '::before').content);
      return { phase: r.phase, n: cards.length, kbd: cards.filter(c => c.classList.contains('kbdFocus')).length, ids: cards.map(c => c.getAttribute('data-id')),
        beforeContent: before, info: PinballApp.modules.E ? null : null }; }""")
    rw0["focusInfo"] = pg.evaluate("() => PinballApp.renderer && null")
    snap(pg, "05-reward-clean.png", "보상 카드 3택1 — 기본 금색 포커스 테두리 0개(.kbdFocus 0, ▶ 없음) · 순수 등급 색만")
    rep["checks"]["reward_initial"] = rw0
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(80)
    rw1 = pg.evaluate("""() => { const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      const i = cards.findIndex(c => c.classList.contains('kbdFocus')); const probe = document.querySelector('#rewardEffectBody .cardName');
      return { kbd: cards.filter(c => c.classList.contains('kbdFocus')).length, idx: i, content: getComputedStyle(cards[i] ? cards[i].querySelector('.cardName') : probe, '::before').content }; }""")
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(80)
    rw2 = pg.evaluate("""() => { const cards = [...document.querySelectorAll('#rewardEffectBody .card')]; return { idx: cards.findIndex(c => c.classList.contains('kbdFocus')), kbd: cards.filter(c => c.classList.contains('kbdFocus')).length }; }""")
    rep["checks"]["reward_after_arrows"] = {"afterRight1": rw1, "afterRight2": rw2}
    print("reward", rw0[:4] if isinstance(rw0, list) else rw0, rw1, rw2)
    pg.keyboard.press("1"); pg.wait_for_timeout(200)
    fac = pg.evaluate("""() => { const r = PinballApp.getRun(); const cards = [...document.querySelectorAll('#rewardFacilityBody .card')];
      return { phase: r.phase, picked: r.pickedEffects.slice(), n: cards.length, kbd: cards.filter(c => c.classList.contains('kbdFocus')).length }; }""")
    rep["checks"]["facility_initial"] = fac
    pg.keyboard.press("ArrowDown"); pg.wait_for_timeout(80)
    rw3 = pg.evaluate("""() => { const cards = [...document.querySelectorAll('#rewardFacilityBody .card')]; return { idx: cards.findIndex(c => c.classList.contains('kbdFocus')), kbd: cards.filter(c => c.classList.contains('kbdFocus')).length }; }""")
    rep["checks"]["facility_after_arrowdown"] = rw3
    pg.keyboard.press("1"); pg.wait_for_timeout(300)   # 시설 1번 선택 → GAME2
    g2 = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, kind: r.stageKind, charged: r.world.table.kickback.charged, scale: +PinballApp.renderer.view.scale.toFixed(4) }; }")
    rep["checks"]["stage2"] = g2

    # ── F. 왼쪽 구제 발동(SAVE!) + 소등 확대 컷 ────────────────────────────
    pg.evaluate("() => PinballApp.getRun().goal = 1e9")
    pg.evaluate("() => { const r = PinballApp.getRun(); const b = r.world.balls[0]; const w = r.world; b.x = 28; b.y = 700; b.vx = 0; b.vy = 220; b.still = 0; w.contacts = {}; w.rearm = {}; w.sensorState = {}; r.popups.length = 0; PinballApp.renderer.popups.length = 0; }")
    # SAVE! 순간을 잡기 위해 짧게 폴링
    got_save = False
    for _ in range(40):
        pg.wait_for_timeout(25)
        st = pg.evaluate("() => { const r = PinballApp.getRun(); return { saves: r.kickbackStats.saves, charged: r.world.table.kickback.charged, popups: PinballApp.renderer.popups.filter(p => p.kind === 'save').length, banners: r.banners.length, flash: PinballApp.renderer.saveFlash }; }")
        if st["saves"] >= 1 and st["flash"] > 0.25:
            got_save = True
            break
    pg.screenshot(path=OUT + "/_save_moment.png")
    rep["shots"].append({"file": OUT + "/_save_moment.png", "note": "SAVE! 발동 순간"})
    st_after = pg.evaluate("() => { const r = PinballApp.getRun(); return { saves: r.kickbackStats.saves, charged: r.world.table.kickback.charged, outlane: r.kickbackStats.outlaneEntries, ball: r.world.balls[0] && [Math.round(r.world.balls[0].x), Math.round(r.world.balls[0].y)], bannerText: document.getElementById('banner').textContent }; }")
    rep["checks"]["kickback_save"] = {"gotSaveFlash": got_save, "after": st_after}
    print("save", got_save, st_after)
    pg.wait_for_timeout(1100)
    lay2 = layout(pg)
    clipSpent = world_clip(lay2, 8, 676, 104, 772)
    snap(pg, "_kb_spent.png", "소등 상태 확대", clip=clipSpent)
    px_off = pixel(pg, 25, 748)
    rep["checks"]["kickback_spent_pixel"] = px_off

    # 02-left-kickback-charged.png (2배 확대 라벨) & 03-left-kickback-save-spent.png (발동 순간 + 소등 확대 합성)
    from PIL import Image, ImageDraw
    def up(path, sc=2):
        im = Image.open(path); return im.resize((im.width * sc, im.height * sc), Image.LANCZOS)
    a = up(OUT + "/_kb_on.png"); bimg = up(OUT + "/_kb_spent.png")
    comb = Image.new("RGB", (a.width, a.height + 24), (4, 6, 13)); comb.paste(a, (0, 24))
    dr = ImageDraw.Draw(comb); dr.text((6, 6), "v1.5 LEFT outlane kickback — CHARGED (mint light ON, 1 charge / stage)", fill=(209, 250, 229))
    comb.save(OUT + "/02-left-kickback-charged.png")
    rep["shots"].append({"file": OUT + "/02-left-kickback-charged.png", "note": "왼쪽 아웃레인 구제 장치 켜짐(충전) 2배 확대"})
    # 03: SAVE! 발동 순간(좌) + 소등 확대(우)
    sv = Image.open(OUT + "/_save_moment_full.png")
    vv = lay["view"]; rr = lay["rects"]["stage"]
    k = 2  # device_scale_factor
    cx0 = (rr[0] + vv["ox"] + 6 * vv["scale"]) * k; cy0 = (rr[1] + vv["oy"] + 520 * vv["scale"]) * k
    cx1 = (rr[0] + vv["ox"] + 330 * vv["scale"]) * k; cy1 = (rr[1] + vv["oy"] + 796 * vv["scale"]) * k
    svc = sv.crop((int(cx0), int(cy0), int(cx1), int(cy1)))
    target_h = bimg.height
    svc2 = svc.resize((int(svc.width * target_h / svc.height), target_h), Image.LANCZOS)
    comb2 = Image.new("RGB", (svc2.width + bimg.width + 16, target_h + 24), (4, 6, 13))
    comb2.paste(svc2, (0, 24)); comb2.paste(bimg, (svc2.width + 16, 24))
    dr2 = ImageDraw.Draw(comb2)
    dr2.text((6, 6), "LEFT outlane SAVE! moment (left) -> device SPENT / dark gray (right, 2x zoom)", fill=(209, 250, 229))
    comb2.save(OUT + "/03-left-kickback-save-spent.png")
    rep["shots"].append({"file": OUT + "/03-left-kickback-save-spent.png", "note": "SAVE! 발동 순간(좌) + 꺼짐/비활성(어두운 회색) 장치 2배 확대(우)"})
    # SAVE! 순간 풀 화면도 별도 보관
    sv.save(OUT + "/_save_moment_full.png")

    # ── G. NEXT OBJECTIVE + TARGET LOCK: R21 순서형 + S11 플리퍼 L→R→L ────
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(300)
    pg.click("#btnStart"); pg.wait_for_timeout(250)
    pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E, C = PinballApp.modules.C; r.goal = 1e9;
      E.addEffect(r.effects, 'R21'); E.resetForGame(r); r.world.table.kickback.charged = true;
      const b = r.world.balls[0]; const pb = (() => { for (const x of r.world.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) return x; } return b; })();
      C.hitTarget(r, 0, { ballId: pb.id }); }""")
    pg.wait_for_timeout(120)
    seq1 = pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; const o = E.getObjective(r);
      return { id: o.id, type: o.type, text: o.text, detail: o.detail, targets: Object.keys(o.targets.targets), modes: Object.values(o.targets.targets).map(t => t.mode + ':' + (t.num || '')),
        domText: document.getElementById('noText').textContent, domDetail: document.getElementById('noDetail').textContent,
        clear: o.clear, sameObj: E.getObjective(r) === o }; }""")
    rep["checks"]["objective_seq1"] = seq1
    # TARGET LOCK 픽셀: 타깃 2 (296,320) 링 위치(반지름 12+11=23 → 319,320) 노란색 확인
    px_t2_ring = [pixel(pg, 296 + 22, 320), pixel(pg, 296, 320 - 22)]
    px_t1_ring = pixel(pg, 62 + 22, 320)     # 타깃 1 은 이제 강조 아님 (옛 락온 없음)
    rep["checks"]["target_lock_pixels"] = {"t2_ring": px_t2_ring, "t1_ring": px_t1_ring}
    pg.wait_for_timeout(650)  # CLEAR 0.6s 이후
    snap(pg, "_lock_r21.png", "R21 다음 타깃 2번 TARGET LOCK")
    # 같은 판에 S11 (L→R→L) 진행 상태 스크린샷: R21 소유 상태에서 R21 을 해제하지 않고는 상단이 하나만 보여야 하므로, 새 런에서 S11 단독
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
    pg.click("#btnStart"); pg.wait_for_timeout(250)
    pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; r.goal = 1e9; E.addEffect(r.effects, 'S11'); E.resetForGame(r);
      E.onRealHit(r, { type: 'flipper', side: 'L', active: true, rising: true, ballId: r.world.balls[0].id }); }""")
    pg.wait_for_timeout(150)
    fl1 = pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; const o = E.getObjective(r);
      return { id: o.id, type: o.type, text: o.text, flipper: o.flipper, domText: document.getElementById('noText').textContent, detail: o.detail }; }""")
    rep["checks"]["objective_flipper_L"] = fl1
    snap(pg, "_lock_s11.png", "S11 L→R→L 진행: L 완료(초록+✓) · R 다음(노랑 테두리+화살표) · L 대기(회색)")
    # 합성: 04-target-lock-seq.png (위 R21 순서형 / 아래 S11 플리퍼)
    im1 = Image.open(OUT + "/_lock_r21.png"); im2 = Image.open(OUT + "/_lock_s11.png")
    w4 = 390 * 2
    comb3 = Image.new("RGB", (w4 * 2 + 12, 844 * 2 + 30), (4, 6, 13))
    comb3.paste(im1.resize((w4, 1688), Image.LANCZOS), (0, 30)); comb3.paste(im2.resize((w4, 1688), Image.LANCZOS), (w4 + 12, 30))
    dr3 = ImageDraw.Draw(comb3)
    dr3.text((8, 8), "R21 seq: NEXT OBJECTIVE '다음 타깃: 2번' + TARGET LOCK (2-ring·chevron·badge 2)", fill=(254, 240, 138))
    dr3.text((w4 + 20, 8), "S11 flipper L→R→L: done(green+✓) · next(yellow border) · wait(gray)", fill=(254, 240, 138))
    comb3.save(OUT + "/04-target-lock-seq.png")
    rep["shots"].append({"file": OUT + "/04-target-lock-seq.png", "note": "NEXT OBJECTIVE + TARGET LOCK 순서형(R21) + 플리퍼 L→R→L 완료/다음/대기 구분(S11)"})

    # ── H. RETURN! 피드백 · 텔레메트리(터치→플리퍼 지연 실측) ─────────────
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
    pg.click("#btnStart"); pg.wait_for_timeout(250)
    pg.evaluate("""() => { const r = PinballApp.getRun(); r.goal = 1e9; const w = r.world; const b = w.balls[0];
      b.x = 62; b.y = 580; b.vx = 0; b.vy = 120; b.still = 0; w.contacts = {}; w.rearm = {}; w.sensorState = {}; r.lastReturnAt = null; }""")
    pg.wait_for_timeout(120)
    ret = pg.evaluate("() => { const r = PinballApp.getRun(); return { lastReturnAt: r.lastReturnAt, renders: PinballApp.renderer.popups.filter(p => p.kind === 'return').length }; }")
    rep["checks"]["return_feedback"] = ret
    # 텔레메트리: 왼쪽/오른쪽 플리퍼 앞으로 공을 떨어뜨리고 실제 마우스 터치 → 로그 확인
    layT = layout(pg); rT = layT["rects"]["stage"]; vT = layT["view"]
    def w2cT(wx, wy): return [rT[0] + vT["ox"] + wx * vT["scale"], rT[1] + vT["oy"] + wy * vT["scale"]]
    def tele_shot(side, bx, by, cx, cy):
        pg.evaluate("""([bx, by]) => { const r = PinballApp.getRun(); r.goal = 1e9; const w = r.world; let b = null; for (const x of w.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) b = x; } if (!b) b = w.balls[0];
          b.x = bx; b.y = by; b.vx = 0; b.vy = 360; b.still = 0; w.contacts = {}; w.rearm = {}; w.sensorState = {}; }""", [bx, by])
        pg.wait_for_timeout(60)
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.wait_for_timeout(90); pg.mouse.up()
        pg.wait_for_timeout(140)
        return pg.evaluate("""() => { const r = PinballApp.getRun(); const L = r.debugLog;
          return { touch: L.filter(e => e.type === 'touch').slice(-1)[0], hits: L.filter(e => e.type === 'flipperHit').slice(-3),
            rapid: L.filter(e => e.type === 'rapidFall' || e.type === 'rapidFallEnd').slice(-4), stats: PinballApp.modules.G && null }; }""")
    lc = w2cT(90, 600); rc = w2cT(270, 600)
    tL = tele_shot('L', 120, 600, lc[0], lc[1])
    tR = tele_shot('R', 240, 600, rc[0], rc[1])
    def rapid_trial(side, react):
        bx = 118 if side == 'L' else 240
        pg.evaluate("""([bx]) => { const r = PinballApp.getRun(); r.goal = 1e9; const w = r.world; let b = null; for (const x of w.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) b = x; } if (!b) b = w.balls[0];
          b.x = bx; b.y = 636; b.vx = 0; b.vy = 450; b.still = 0; w.contacts = {}; w.rearm = {}; w.sensorState = {}; r.flipMon.rapidFall = {}; r.flipMon.bumperEject = {}; }""", [bx])
        if react:
            pg.wait_for_timeout(24)
            c = lc if side == 'L' else rc
            pg.mouse.move(c[0], c[1]); pg.mouse.down(); pg.wait_for_timeout(110); pg.mouse.up()
        pg.wait_for_timeout(950)
        return pg.evaluate("""() => { const r = PinballApp.getRun(); const L = r.debugLog;
          return { touch: L.filter(e => e.type === 'touch').slice(-1)[0] || null, act: L.filter(e => e.type === 'flipperAct').slice(-1)[0] || null,
            hit: L.filter(e => e.type === 'flipperHit').slice(-1)[0] || null,
            rapid: L.filter(e => e.type === 'rapidFall' || e.type === 'rapidFallReact' || e.type === 'rapidFallEnd').slice(-3) }; }""")
    trials = []
    for sd in ('L', 'R', 'L', 'R'):
        trials.append({"side": sd, "react": True, "log": rapid_trial(sd, True)})
    for sd in ('L', 'R'):
        trials.append({"side": sd, "react": False, "log": rapid_trial(sd, False)})
    pg.wait_for_timeout(800)
    tstats = pg.evaluate("() => PinballTelemetry.stats(PinballApp.getRun())")
    rep["checks"]["telemetry"] = {"firstLeft": tL, "firstRight": tR, "trials": trials, "stats": tstats}
    print("telemetry stats", {k: tstats.get(k) for k in ["touches","flipperHits","activeHits","sideMismatch","latencyN","latencyAvg","latencyP50","latencyP95","latencyMax","actN","actAvg","actMax","rapidFall","rapidReacted","rapidSaved","rapidDrain","bumperEject","bumperEjectSaved"]})
    print("act latencies", [t["log"]["act"]["latencyMs"] if t["log"].get("act") else None for t in trials])

    # ── I. v1.4 최적화 유지 실측 (bgCanvas / dpr) ─────────────────────────
    bg = pg.evaluate("() => { const R = PinballApp.renderer; return { dpr: R.view.dpr, bgRebuilds: R.bgRebuilds, bgHits: R.bgHits, canvas: [document.getElementById('cv').width, document.getElementById('cv').height] }; }")
    pg.wait_for_timeout(500)
    bg2 = pg.evaluate("() => ({ bgRebuilds: PinballApp.renderer.bgRebuilds, bgHits: PinballApp.renderer.bgHits })")
    rep["checks"]["bg_cache"] = {"a": bg, "b": bg2}

    # 최종 레이아웃/에러
    rep["checks"]["final_layout"] = layout(pg)
    rep["console_logs"] = logs[:40]
    rep["page_errors"] = errs[:20]
    rep["console_error_count"] = len([x for x in logs if x.startswith("error")]) + len(errs)
    for f in ("_kb_on.png", "_kb_spent.png", "_save_moment.png", "_save_zoom.png", "_lock_r21.png", "_lock_s11.png"):
        try: os.remove(OUT + "/" + f)
        except OSError: pass
    with open(OUT + "/pw_report.json", "w") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({"console_errors": rep["console_error_count"], "page_errors": errs[:5], "logs": logs[:5]}, ensure_ascii=False))
    b.close()
