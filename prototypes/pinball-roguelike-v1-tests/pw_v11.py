import os, json
from playwright.sync_api import sync_playwright

import os
URL = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "pinball-roguelike-v1", "index.html"))
OUT = os.environ.get("PINBALL_V11_OUT", "/workspace/tmp/pinball-v1.1")
logs, errs = [], []
rep = {"shots": [], "checks": {}}

def snap(pg, name, note):
    path = f"{OUT}/{name}"
    pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name, note)

def flippers(pg):
    return pg.evaluate("() => { const w = PinballApp.getRun().world; return {L: w.flippers[0].up, R: w.flippers[1].up}; }")

def hit_bumper(pg, idx, wait_ms=120):
    pg.evaluate("""(idx) => { const r = PinballApp.getRun(); const b = r.world.table.bumpers[idx];
        PinballApp.dev.placeBall(b.x, b.y - b.r - 10 - 5, 0, 800); }""", idx)
    pg.wait_for_timeout(wait_ms)

def hit_target(pg, idx, wait_ms=120):
    pg.evaluate("""(idx) => { const r = PinballApp.getRun(); const t = r.world.table.targets[idx];
        PinballApp.dev.placeBall(t.x, t.y - t.r - 10 - 5, 0, 800); }""", idx)
    pg.wait_for_timeout(wait_ms)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(450)

    rep["checks"]["start_scroll"] = pg.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth, document.documentElement.scrollHeight, document.documentElement.clientHeight]")
    snap(pg, "01-start.png", "시작 화면 (v1.1 — 좌우 절반 터치 안내)")

    pg.click("#btnStart"); pg.wait_for_timeout(350)
    rep["checks"]["phase_after_start"] = pg.evaluate("() => PinballApp.getRun().phase")

    # ── 레이아웃: 3영역 분리(상단 HUD / 무대 / 하단 HUD / 조작) 겹침 0 ──
    layout = pg.evaluate("""() => {
      const ids = ['hud','stage','bottomHud','controls'];
      const r = {}; ids.forEach(id => { const b = document.getElementById(id).getBoundingClientRect(); r[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; });
      const overlaps = [];
      for (let i = 0; i < ids.length - 1; i++) { const a = r[ids[i]], c = r[ids[i+1]]; if (a[3] > c[1] + 0.5) overlaps.push(ids[i] + '>' + ids[i+1]); }
      const card = document.getElementById('chCard');
      const stage = document.getElementById('stage').getBoundingClientRect();
      return { rects: r, overlaps, chCard: [Math.round(card.getBoundingClientRect().width), Math.round(card.getBoundingClientRect().height)],
               chOverflowX: card.scrollWidth > card.clientWidth + 1,
               viewScale: PinballApp.renderer.view.scale, viewOy: PinballApp.renderer.view.oy,
               canvas: [Math.round(stage.width), Math.round(stage.height)],
               bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    }""")
    rep["checks"]["layout"] = layout

    # 하단 HUD에는 CURRENT COMBO 상시 표시가 없어야 한다
    hudtext = pg.evaluate("() => document.getElementById('app').innerText")
    rep["checks"]["no_current_combo"] = ("CURRENT COMBO" not in hudtext) and pg.evaluate("() => !document.getElementById('comboVal')")
    rep["checks"]["active_challenge_kicker"] = "ACTIVE CHALLENGE" in hudtext
    rep["checks"]["no_flip_buttons"] = pg.evaluate("() => !document.getElementById('btnL') && !document.getElementById('btnR') && !!document.getElementById('btnPlunger')")

    # ── 터치: 화면 좌/우 절반 (하단 HUD 카드 위 터치도 통과해야 함) ──
    cdp = ctx.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [
        {"x": 80, "y": 420, "id": 1, "radiusX": 8, "radiusY": 8},
        {"x": 310, "y": 420, "id": 2, "radiusX": 8, "radiusY": 8}]})
    pg.wait_for_timeout(70)
    rep["checks"]["multitouch_both_up"] = flippers(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(120)
    rep["checks"]["touch_end_release"] = flippers(pg)

    # 하단 HUD 카드(터치 영역 아님) 위에서 터치 → 그래도 플리퍼 작동해야 한다 (pointer-events:none)
    card = pg.evaluate("""() => { const b = document.getElementById('chCard').getBoundingClientRect(); return [b.left + b.width*0.25, b.top + b.height/2, b.left + b.width*0.75, b.top + b.height/2]; }""")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [
        {"x": card[0], "y": card[1], "id": 5, "radiusX": 8, "radiusY": 8},
        {"x": card[2], "y": card[3], "id": 6, "radiusX": 8, "radiusY": 8}]})
    pg.wait_for_timeout(70)
    rep["checks"]["touch_through_bottom_hud"] = flippers(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(100)

    # pointercancel 고착 방지 (실제 pointerId로)
    pg.evaluate("""() => { window.__pid = null; document.getElementById('app').addEventListener('pointerdown', e => { window.__pid = e.pointerId; }); }""")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 70, "y": 500, "id": 7, "radiusX": 8, "radiusY": 8}]})
    pg.wait_for_timeout(70)
    pid = pg.evaluate("() => window.__pid")
    pg.evaluate("""(pid) => { document.getElementById('app').dispatchEvent(new PointerEvent('pointercancel', {pointerId: pid, bubbles: true, pointerType: 'touch'})); }""", pid)
    pg.wait_for_timeout(60)
    rep["checks"]["pointercancel_release"] = flippers(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(60)

    # blur 고착 방지
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 320, "y": 500, "id": 8, "radiusX": 8, "radiusY": 8}]})
    pg.wait_for_timeout(70)
    up_before_blur = flippers(pg)
    pg.evaluate("() => window.dispatchEvent(new Event('blur'))")
    pg.wait_for_timeout(60)
    rep["checks"]["blur_release"] = {"before": up_before_blur, "after": flippers(pg)}
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(80)

    # ── 발사 버튼 (플리퍼 터치와 분리) → 발사 → 게이트 닫힘 ──
    box = pg.locator("#btnPlunger").bounding_box()
    pg.mouse.move(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
    pg.mouse.down(); pg.wait_for_timeout(450)
    rep["checks"]["plunger_no_flipper"] = flippers(pg)
    pg.mouse.up(); pg.wait_for_timeout(950)
    rep["checks"]["after_launch"] = pg.evaluate("""() => { const r = PinballApp.getRun(); const bb = r.world.balls[0];
        return { gate: r.world.table.gate.open, ball: bb ? [Math.round(bb.x), Math.round(bb.y)] : null, score: r.score }; }""")
    pg.wait_for_timeout(500)
    snap(pg, "02-game1-playing.png", "Game 1 플레이 — 좌우 절반 터치(가이드)·아웃레인/인레인 레일·하단 ACTIVE CHALLENGE HUD")

    # ── 콤보 ×04 대형 팝업 ──
    # 먼저 공을 안정적으로 범퍼에 4회 연속 적중
    pg.evaluate("() => { const r = PinballApp.getRun(); r.popups.length = 0; }")
    for idx in [0, 1, 2, 0]:
        hit_bumper(pg, idx, 100)
    combo_state = pg.evaluate("""() => { const r = PinballApp.getRun();
        const hp = r.popups.filter(p => p.kind === 'hit');
        const last = hp[hp.length - 1];
        return { combo: last ? last.combo : null, total: last ? last.total : null, hasEffect: last ? last.hasEffect : null,
                 scoreSrc: r.scoreSrc, score: r.score,
                 renderPopups: PinballApp.renderer.popups.filter(p => p.kind === 'hit').map(p => ({combo: p.combo, total: p.total, age: Math.round(p.age*100)/100, x: Math.round(p.x), y: Math.round(p.y)})) }; }""")
    rep["checks"]["combo_x04"] = combo_state
    snap(pg, "03-combo-x04.png", "충돌 순간 대형 COMBO ×04 팝업 + 작은 총점 (하단 HUD에 CURRENT COMBO 고정 표시 없음)")

    # ── 목표 빨간 점(•) + ACTIVE CHALLENGE(진행/목표/남은 시간/순서) ──
    pg.evaluate("() => { const r = PinballApp.getRun(); PinballApp.modules.E.addEffect(r.effects, 'R21'); }")
    pg.wait_for_timeout(150)
    dot0 = pg.evaluate("() => PinballApp.modules.E.getNextTargets(PinballApp.getRun())")
    snap(pg, "04a-target-dot-1.png", "R21 잭팟 릴레이 — 다음 목표 타깃 1 아래 빨간 점(•) · 하단 ACTIVE CHALLENGE 0/3 TARGET")
    hit_target(pg, 0, 160)
    pg.wait_for_timeout(120)
    dot1 = pg.evaluate("""() => { const r = PinballApp.getRun(); const h = PinballApp.modules.E.getChallengeHud(r);
        return { dots: PinballApp.modules.E.getNextTargets(r), hud: { id: h.id, state: h.state, countText: h.countText, timeLeft: Math.round(h.timeLeft*10)/10, seq: h.seq },
                 dom: { name: document.getElementById('chName').textContent, count: document.getElementById('chCount').textContent,
                        time: document.getElementById('chTime').textContent, seq: document.getElementById('chSeq').innerText.replace(/\\s+/g,' '),
                        bar: document.getElementById('chBar').style.width, cardState: document.getElementById('chCard').getAttribute('data-state'),
                        note: document.getElementById('chNote').textContent } }; }""")
    rep["checks"]["target_dot"] = {"before": {"targets": list(dot0["targets"].keys()) if isinstance(dot0.get("targets"), dict) else dot0.get("targets"), "source": dot0.get("source")}, "after": dot1}
    snap(pg, "04-target-dot.png", "타깃 1 적중 후 — 빨간 점이 타깃 2로 이동 · ACTIVE CHALLENGE 1/3 TARGET + 남은 시간 + 1→2→3 점등")

    # ── 멀티볼 ──
    pg.evaluate("""() => { const r = PinballApp.getRun(); const C = PinballApp.modules.C;
        C.activateMultiball(r, 3, 8); }""")
    pg.wait_for_timeout(280)
    mb = pg.evaluate("""() => { const r = PinballApp.getRun();
        return { balls: r.world.balls.length, extra: r.world.balls.filter(b => (r.ballMeta[b.id]||{}).extra).length,
                 combos: Object.assign({}, r.combo) }; }""")
    rep["checks"]["multiball"] = mb
    # 멀티볼 상태에서 추가 적중 → 공별 콤보 독립 확인
    pg.evaluate("""() => { const r = PinballApp.getRun(); const w = r.world;
        // 추가 공 하나를 범퍼 A 위로
        const ex = w.balls.find(b => (r.ballMeta[b.id]||{}).extra);
        if (ex) { const b = w.table.bumpers[1]; ex.x = b.x; ex.y = b.y - b.r - 10 - 5; ex.vx = 0; ex.vy = 800; ex.still = 0; w.contacts = {}; w.rearm = {}; } }""")
    pg.wait_for_timeout(140)
    mb2 = pg.evaluate("""() => { const r = PinballApp.getRun();
        return { balls: r.world.balls.length, combos: Object.assign({}, r.combo), display: PinballApp.modules.C.getDisplayCombo(r),
                 hits: r.popups.filter(p => p.kind === 'hit').slice(-3).map(p => ({combo: p.combo, virtual: p.virtual, ballId: p.ballId, total: p.total})) }; }""")
    rep["checks"]["multiball_combo"] = mb2
    snap(pg, "07-multiball.png", "멀티볼 — 공별 콤보 독립, 팝업 겹침 오프셋 (하단 HUD는 ACTIVE CHALLENGE만)")

    # ── 효과 발동 배너 (EFFECT ACTIVATED) ──
    pg.evaluate("() => { const r = PinballApp.getRun(); const E = PinballApp.modules.E; E.addEffect(r.effects, 'N01'); r.effects.cd = {}; }")
    pg.wait_for_timeout(60)
    for idx in [0, 1, 2]:
        hit_bumper(pg, idx, 130)
    pg.wait_for_timeout(120)
    banner = pg.evaluate("""() => { const el = document.getElementById('banner');
        return { text: el.innerText.replace(/\\s+/g,' '), kind: el.getAttribute('data-kind'), show: el.classList.contains('show') }; }""")
    rep["checks"]["effect_banner"] = banner
    snap(pg, "08-effect-activated.png", "효과 발동 순간 EFFECT ACTIVATED 배너 (점수 보너스 ✦ 표식과 역할 구분)")

    # ── Game 1 클리어 → 결과(점수 구성) → 보상 → 시설 → Game 2 정예전 ──
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(300)
    snap(pg, "09-result-score-src.png", "Game 1 결과 — 점수 구성(기본/✦ 이펙트/✧ 시너지) 분리 내역")
    rep["checks"]["result_score_src"] = pg.evaluate("() => PinballApp.getRun().lastResult.scoreSrc")
    pg.click("#btnResultNext"); pg.wait_for_timeout(300)
    pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(300)
    pg.click("#rewardFacilityBody .card"); pg.wait_for_timeout(400)
    rep["checks"]["g2_start"] = pg.evaluate("() => { const r = PinballApp.getRun(); return { gameIndex: r.gameIndex, stageKind: r.stageKind, owned: r.effects.owned.slice(), armor: r.armor.slice() }; }")
    pg.wait_for_timeout(250)
    # 정예전 장갑 범퍼: 1타 장갑 해제
    hit_bumper(pg, 0, 170)
    rep["checks"]["elite_armor_break"] = pg.evaluate("() => { const r = PinballApp.getRun(); return { armor: r.armor.slice(), combo: Object.assign({}, r.combo) }; }")
    snap(pg, "05-elite-armor-break.png", "정예전 — 장갑 범퍼 1타: 방패 해제(청록→균열), 다음 목표 빨간 점")
    hit_bumper(pg, 0, 170)
    rep["checks"]["elite_armor_destroy"] = pg.evaluate("() => { const r = PinballApp.getRun(); return { armor: r.armor.slice(), score: r.score, popups: r.popups.filter(p => p.kind === 'hit').map(p => ({total: p.total, base: p.base, effect: p.effect})) }; }")
    snap(pg, "05b-elite-armor-destroy.png", "정예전 — 장갑 범퍼 2타 파괴(+600) 후 재장갑")

    # ── Game 2 클리어 → 결과 → 효과 선택 → Game 3 보스전 ──
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(300)
    pg.click("#btnResultNext"); pg.wait_for_timeout(300)
    pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(350)
    rep["checks"]["g3_start"] = pg.evaluate("() => { const r = PinballApp.getRun(); return { gameIndex: r.gameIndex, stageKind: r.stageKind, bossHp: r.bossHp, owned: r.effects.owned.slice() }; }")
    pg.wait_for_timeout(250)
    # 보스 HP 바 상단 유지 확인
    rep["checks"]["boss_row_top"] = pg.evaluate("""() => { const b = document.getElementById('bossRow'); const st = document.getElementById('hud').getBoundingClientRect(); const br = b.getBoundingClientRect();
        return { show: b.classList.contains('show'), inHud: br.top >= st.top - 1 && br.bottom <= st.bottom + 1, text: document.getElementById('bossHpText').textContent }; }""")
    # 보스 약점 타격: 총점 팝업(위) + -10 HP 팝업(아래)
    pg.evaluate("() => { const r = PinballApp.getRun(); r.popups.length = 0; }")
    hit_target(pg, 3, 140)
    boss_pop = pg.evaluate("""() => { const r = PinballApp.getRun();
        const hp = r.popups.filter(p => p.kind === 'hit'); const dm = r.popups.filter(p => p.kind === 'bossDamage');
        const rp = PinballApp.renderer.popups;
        const rh = rp.filter(p => p.kind === 'hit')[0]; const rd = rp.filter(p => p.kind === 'bossDamage')[0];
        // 대략적 박스: hit 팝업은 y 중심에 위 -36 / 아래 +30, bossDamage는 중심 y±11
        const hitBox = rh ? [rh.x - 40, rh.y - 38, rh.x + 40, rh.y + 30] : null;
        const dmgBox = rd ? [rd.x - 30, rd.y - 11, rd.x + 30, rd.y + 11] : null;
        const overlap = (hitBox && dmgBox) ? !(hitBox[2] < dmgBox[0] || dmgBox[2] < hitBox[0] || hitBox[3] < dmgBox[1] || dmgBox[3] < hitBox[1]) : null;
        return { bossHp: r.bossHp, score: r.score,
                 hit: hp[0] ? { total: hp[0].total, combo: hp[0].combo, y: hp[0].y, x: hp[0].x } : null,
                 dmg: dm[0] ? { text: dm[0].text, y: dm[0].y, x: dm[0].x } : null,
                 hitBox, dmgBox, overlap,
                 hpBarText: document.getElementById('bossHpText').textContent }; }""")
    rep["checks"]["boss_separated"] = boss_pop
    snap(pg, "06-boss-hit.png", "보스전 약점 직접 타격 — 위쪽 총점 + COMBO 팝업 / 아래쪽 -10 HP 팝업 방향 분리 · 보스 HP 바 상단")

    # 요약 화면까지 (보스 처치)
    pg.evaluate("() => { const r = PinballApp.getRun(); r.bossHp = 0; }")
    pg.wait_for_timeout(300)
    snap(pg, "10-boss-result.png", "보스전 승리 결과 화면")
    pg.click("#btnResultNext"); pg.wait_for_timeout(300)
    snap(pg, "11-summary.png", "런 요약 (점수 구성 런 전체 포함)")

    rep["logs"] = logs[:30]
    rep["errs"] = errs[:30]
    rep["errors_count"] = len(logs) + len(errs)
    with open(OUT + "/pw_report.json", "w") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("shots", "checks")}, ensure_ascii=False))
    b.close()
