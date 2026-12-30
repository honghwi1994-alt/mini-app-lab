# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.3 — Playwright 390×844 검수 (스크린샷 + 키보드/UI/성능 실측)"""
import json
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.3"
logs, errs = [], []
rep = {"shots": [], "checks": {}}


def rnd(x, n):
    return round(x, n)


def snap(pg, name, note):
    path = f"{OUT}/{name}"
    pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name, note)


def load_only(pg):
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(350)


def fresh(pg, goal_high=False):
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(350)
    pg.click("#btnStart")
    pg.wait_for_timeout(250)
    if goal_high:
        pg.evaluate("() => { PinballApp.getRun().goal = 1e9; }")


def add_fx(pg, ids):
    pg.evaluate("(ids) => { const r = PinballApp.getRun(); ids.forEach(id => PinballApp.modules.E.addEffect(r.effects, id)); }", ids)
    pg.wait_for_timeout(140)


def place(pg, x, y, vx, vy):
    pg.evaluate("([x,y,vx,vy]) => PinballApp.dev.placeBall(x,y,vx,vy)", [x, y, vx, vy])


def hit_obj(pg, kind, idx, wait=120):
    pg.evaluate("""([kind, idx]) => {
      const r = PinballApp.getRun(), w = r.world;
      let x, y, vx, vy;
      if (kind === 'bumper') { const b = w.table.bumpers[idx]; x = b.x; y = b.y - b.r - 15; vx = 0; vy = 800; }
      else if (kind === 'target') { const t = w.table.targets[idx]; x = t.x; y = t.y - t.r - 15; vx = 0; vy = 800; }
      else { const s = w.table.slings[idx]; const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
        let dx = s.bx - s.ax, dy = s.by - s.ay; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
        let nx = dy, ny = -dx; if (nx < 0) { nx = -nx; ny = -ny; }
        x = mx + nx * 16; y = my + ny * 16; vx = -nx * 600; vy = -ny * 600; }
      PinballApp.dev.placeBall(x, y, vx, vy);
    }""", [kind, idx])
    pg.wait_for_timeout(wait)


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
               view: { w: v.w, h: v.h, scale: +v.scale.toFixed(4), ox: Math.round(v.ox * 10) / 10, oy: Math.round(v.oy * 10) / 10 },
               world: [PinballApp.modules.P.WORLD_W, PinballApp.modules.P.WORLD_H],
               canvas: [document.getElementById('cv').width, document.getElementById('cv').height] };
    }""")


def chips_state(pg):
    return pg.evaluate("""() => {
      const box = document.getElementById('effectChips');
      const chips = [...box.querySelectorAll('.chip')];
      const br = box.getBoundingClientRect();
      return {
        count: chips.length,
        texts: chips.map(c => c.innerText.replace(/\\s+/g, ' ').trim()),
        spans: chips.map(c => c.querySelectorAll(':scope > span').length),
        truncated: chips.filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.getAttribute('data-id')),
        states: chips.map(c => c.getAttribute('data-id') + ':' + c.getAttribute('data-state')),
        rects: chips.map(c => { const b = c.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; }),
        boxRect: [Math.round(br.left), Math.round(br.top), Math.round(br.right), Math.round(br.bottom)],
        scrollW: box.scrollWidth, clientW: box.clientWidth,
        overflowX: getComputedStyle(box).overflowX, webkitOverflowScrolling: getComputedStyle(box).webkitOverflowScrolling,
        boxH: Math.round(br.height),
        cssHasWebkitScroll: [...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => r.cssText && r.cssText.indexOf('-webkit-overflow-scrolling: touch') >= 0); } catch (e) { return false; } }),
        bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      };
    }""")


def popups_state(pg):
    return pg.evaluate("""() => {
      const ps = PinballApp.renderer.popups.filter(p => p.kind === 'hit');
      return ps.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), total: p.total, combo: p.combo, milestone: p.milestone, effect: p.effect, virtual: p.virtual, age: +p.age.toFixed(2), life: +p.life.toFixed(2), quickFade: !!p.quickFade, staggerIdx: p.staggerIdx }));
    }""")


def min_sep(ps):
    worst = None
    for i in range(len(ps)):
        for j in range(i + 1, len(ps)):
            a, b = ps[i], ps[j]
            clash = abs(a["x"] - b["x"]) < 60 and abs(a["y"] - b["y"]) < 40
            if clash:
                worst = (a, b)
    return worst


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(450)

    # ── A. 시작 화면 ────────────────────────────────────────────────
    rep["checks"]["start_layout"] = layout(pg)
    rep["checks"]["start_text"] = pg.evaluate("""() => document.getElementById('screenStart').innerText.replace(/\\s+/g, ' ')""")
    txt = rep["checks"]["start_text"]
    rep["checks"]["start_text_ok"] = all(k in txt for k in ["3,000점", "6,000점", "HP 50", "PC 키보드", "×5 달성 시 즉시 +300", "×10 달성 시 즉시 +700", "1·2·3"])
    snap(pg, "01-start.png", "시작 화면 — 목표 3,000/6,000·보스 HP 50 + PC 키보드 안내")

    # ── B. 플레이: 400×800 테이블 + 목표 % 바 채움 (버그 수정 확인) ──
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    pg.evaluate("() => PinballApp.dev.setScore(1260)")
    pg.wait_for_timeout(220)
    bar = pg.evaluate("""() => { const b = document.getElementById('objBar'); const cs = getComputedStyle(b);
      return { objText: document.getElementById('objText').textContent, scoreGoal: document.getElementById('scoreGoal').textContent,
               scoreVal: document.getElementById('scoreVal').textContent, transform: b.style.transform, computed: cs.transform, width: b.getBoundingClientRect().width, outerW: b.parentElement.getBoundingClientRect().width }; }""")
    rep["checks"]["objbar_1260"] = bar
    pg.evaluate("() => PinballApp.dev.setScore(1500)")
    pg.wait_for_timeout(200)
    bar2 = pg.evaluate("""() => ({ objText: document.getElementById('objText').textContent, transform: document.getElementById('objBar').style.transform })""")
    rep["checks"]["objbar_1500"] = bar2
    pg.evaluate("() => PinballApp.dev.setScore(1260)")
    pg.wait_for_timeout(200)
    rep["checks"]["playing_layout"] = layout(pg)
    snap(pg, "02-tall-table-playing.png", "400×800 세로 확장 테이블 · 목표 % 바 42% 채워짐 (목표 3,000점 · 42%)")

    # ── C. 상단 칩: 간결(4개) + 발동 펄스 + 잘림 0 + 6개 가로 스크롤 ──
    fresh(pg, goal_high=True)
    add_fx(pg, ["N01", "N05", "S17", "S16"])
    pg.wait_for_timeout(300)
    ch4 = chips_state(pg)
    rep["checks"]["chips4"] = ch4
    pg.evaluate("() => { PinballApp.getRun().popups.length = 0; }")
    # N01 발동 (5초 안 범퍼 3회)
    hit_obj(pg, "bumper", 0, 90); hit_obj(pg, "bumper", 1, 90); hit_obj(pg, "bumper", 2, 150)
    pulse = pg.evaluate("""() => {
      const el = document.querySelector('.chip[data-id="N01"]');
      const st = PinballApp.modules.E.getStatus(PinballApp.getRun()).find(s => s.id === 'N01');
      return { fired: PinballApp.getRun().effectTotals.N01 || 0, state: el && el.getAttribute('data-state'), firing: el && el.classList.contains('firing'),
               animations: el && el.getAnimations ? el.getAnimations().length : -1, animName: el && el.getAnimations && el.getAnimations()[0] ? (el.getAnimations()[0].animationName || 'waapi') : null,
               statusText: st && st.text, chipText: el && el.innerText.replace(/\\s+/g, ' ').trim(), transforms: el ? [...el.getAnimations()].length : 0 };
    }""")
    rep["checks"]["chip4_pulse"] = pulse
    ch4b = chips_state(pg)
    rep["checks"]["chips4_after_fire"] = ch4b
    snap(pg, "03-chips-compact-4.png", "상단 칩 4개 간결 표시 (ID+이름만) · N01 발동 칩 펄스 강조 · 잘림 0")

    # 6개 보유 시 가로 스크롤 (압축·잘림 없음)
    add_fx(pg, ["S14", "R19"])
    pg.wait_for_timeout(260)
    ch6 = chips_state(pg)
    scroll_ok = pg.evaluate("""() => { const box = document.getElementById('effectChips'); box.scrollLeft = 9999; return { scrollLeft: box.scrollLeft, max: box.scrollWidth - box.clientWidth }; }""")
    ch6["scroll"] = scroll_ok
    rep["checks"]["chips6"] = ch6
    rep["checks"]["chips6_layout"] = layout(pg)

    # ── D. 멀티볼 팝업 스태거 오프셋 + 과밀 조기 페이드 ──────────────
    fresh(pg, goal_high=True)
    pg.evaluate("""() => { const r = PinballApp.getRun(); PinballApp.modules.C.activateMultiball(r, 3, 8); }""")
    pg.wait_for_timeout(80)
    pg.evaluate("""() => {
      const r = PinballApp.getRun(), w = r.world, bs = w.balls;
      r.popups.length = 0; PinballApp.renderer.popups.length = 0;
      // 3공이 중앙 범퍼 C(179,360) 주변에 거의 동시에 충돌하도록 배치
      const spots = [[179, 318, 0, 900], [146, 326, 330, 520], [212, 326, -330, 520]];
      for (let i = 0; i < bs.length && i < 3; i++) { const s = spots[i]; bs[i].x = s[0]; bs[i].y = s[1]; bs[i].vx = s[2]; bs[i].vy = s[3]; bs[i].still = 0; }
      w.contacts = {}; w.rearm = {}; w.sensorState = {};
    }""")
    pg.wait_for_timeout(130)
    ps = popups_state(pg)
    clash = min_sep(ps)
    rep["checks"]["multiball_popups"] = {"popups": ps, "clash": clash, "staggered": [p for p in ps if p.get("staggerIdx", 0) > 0]}
    snap(pg, "04-multiball-stagger.png", "멀티볼 3공 연속 충돌 — 팝업 방사/스태거 오프셋 분리 (겹침 0)")

    # 과밀: 같은 좌표에 7개 동시 생성 → 오래된 것 조기 제거, 5개 초과 시 빠른 페이드
    crowd1 = pg.evaluate("""() => {
      const r = PinballApp.getRun();
      r.popups.length = 0; PinballApp.renderer.popups.length = 0;
      for (let i = 0; i < 7; i++) r.popups.push({ kind: 'hit', x: 179, y: 360, total: 150 + i, base: 150, effect: 0, synergy: 0, combo: i + 1, milestone: 0, virtual: false, ballId: 1000 + i, t: r.time });
      return true;
    }""")
    pg.wait_for_timeout(90)
    ps7 = popups_state(pg)
    rep["checks"]["crowd_same_frame"] = {"count": len(ps7), "popups": ps7, "clash": min_sep(ps7)}
    # 시간차 과밀: 5개 → 350ms 뒤 2개 추가 → 오래된 2개 quickFade
    pg.evaluate("""() => {
      const r = PinballApp.getRun();
      r.popups.length = 0; PinballApp.renderer.popups.length = 0;
      for (let i = 0; i < 5; i++) r.popups.push({ kind: 'hit', x: 60 + i * 70, y: 220, total: 150, base: 150, effect: 0, synergy: 0, combo: 1, milestone: 0, virtual: false, ballId: 2000 + i, t: r.time });
    }""")
    pg.wait_for_timeout(360)
    pg.evaluate("""() => {
      const r = PinballApp.getRun();
      for (let i = 0; i < 2; i++) r.popups.push({ kind: 'hit', x: 120 + i * 140, y: 300, total: 150, base: 150, effect: 0, synergy: 0, combo: 1, milestone: 0, virtual: false, ballId: 3000 + i, t: r.time });
    }""")
    pg.wait_for_timeout(80)
    ps9 = popups_state(pg)
    qf = [x for x in ps9 if x["quickFade"]]
    rep["checks"]["crowd_over_time"] = {"count": len(ps9), "quickFade": len(qf), "ages": [x["age"] for x in ps9], "lifes": [x["life"] for x in ps9]}
    pg.wait_for_timeout(420)
    ps10 = popups_state(pg)
    rep["checks"]["crowd_after_fade"] = {"count": len(ps10), "ages": [x["age"] for x in ps10]}

    # ── E. 세이프티 범퍼 30초 타이머 ────────────────────────────────
    fresh(pg, goal_high=True)
    add_fx(pg, ["S14"])
    for k, i in [("bumper", 0), ("target", 0), ("sling", 0), ("bumper", 1), ("bumper", 2)]:
        hit_obj(pg, k, i, 120)
    pg.wait_for_timeout(180)
    s14 = pg.evaluate("""() => { const r = PinballApp.getRun(), w = r.world; const s = w.table.safety;
      const st = PinballApp.modules.E.getStatus(r).find(x => x.id === 'S14');
      const ch = PinballApp.modules.E.getChallengeHudList(r).items[0];
      return { fired: r.effectTotals.S14 || 0, safety: s ? { x: s.x, y: s.y, r: s.r } : null,
               until: s ? +(r.effects.buf.safetyUntil - r.time).toFixed(2) : null, flag: r.effects.buf.safetyBumperSpawned,
               status: st && { state: st.state, text: st.text }, challenge: ch && { id: ch.id, state: ch.state, countText: ch.countText, timeLeft: ch.timeLeft != null ? +ch.timeLeft.toFixed(1) : null, note: ch.note },
               chName: document.getElementById('chName').textContent, chCount: document.getElementById('chCount').textContent, chTime: document.getElementById('chTime').textContent };
    }""")
    rep["checks"]["safety_spawn"] = s14
    snap(pg, "05-safety-timer.png", "세이프티 범퍼 (179,768) · HUD '안전 범퍼 30s' 남은 유지 시간·게이지")

    # 종료 임박 5초 깜빡임: canvas 픽셀 샘플로 on/off 확인
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects.buf.safetyUntil = r.time + 4.0; }")
    samples = []
    for i in range(14):
        samples.append(pg.evaluate("""() => {
          const r = PinballApp.getRun();
          const cv = document.getElementById('cv'), g = cv.getContext('2d'), v = PinballApp.renderer.view;
          const sx = Math.round((v.ox + 179 * v.scale) * v.dpr), sy = Math.round((v.oy + 768 * v.scale) * v.dpr);
          const d = g.getImageData(sx, sy, 1, 1).data;
          return { lum: d[0] + d[1] + d[2], left: +(r.effects.buf.safetyUntil - r.time).toFixed(2) };
        }"""))
        pg.wait_for_timeout(45)
    lums = [s["lum"] for s in samples]
    hi = sum(1 for x in lums if x > 250)
    lo = sum(1 for x in lums if x <= 250)
    rep["checks"]["safety_blink"] = {"lums": lums, "onFrames": hi, "offFrames": lo, "left": samples[-1]["left"]}
    snap(pg, "05b-safety-blink.png", "세이프티 범퍼 종료 임박(마지막 5초) 깜빡임")
    # 만료
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects.buf.safetyUntil = r.time + 0.05; }")
    pg.wait_for_timeout(260)
    expired = pg.evaluate("""() => { const r = PinballApp.getRun(); const st = PinballApp.modules.E.getStatus(r).find(x => x.id === 'S14');
      return { safety: !!r.world.table.safety, flag: r.effects.buf.safetyBumperSpawned, status: st && st.text }; }""")
    rep["checks"]["safety_expired"] = expired

    # ── F. 콤보 마일스톤 ×5 +300 / ×10 +700 ─────────────────────────
    fresh(pg, goal_high=True)
    pg.evaluate("() => { PinballApp.getRun().popups.length = 0; PinballApp.renderer.popups.length = 0; }")
    for i in range(5):
        hit_obj(pg, "bumper", i % 3, 95)
    pg.wait_for_timeout(40)
    m5 = pg.evaluate("""() => { const r = PinballApp.getRun(); const ps = PinballApp.renderer.popups.filter(p => p.kind === 'hit' && !p.virtual);
      const last = ps[ps.length - 1];
      return { combo: last && last.combo, milestone: last && last.milestone, total: last && last.total, base: last && last.base, effect: last && last.effect, hasEffect: last && last.hasEffect,
               scoreSrc: r.scoreSrc, score: r.score, popups: ps.map(p => ({ c: p.combo, m: p.milestone, t: p.total, e: p.effect, age: +p.age.toFixed(2) })),
               flash: PinballApp.renderer.comboMilestone }; }""")
    rep["checks"]["combo_x5"] = m5
    snap(pg, "06-combo-milestone.png", "콤보 ×5 달성 즉시 +300 — ×05 팝업 + +450 ✦ (기본 150 + 마일스톤 300)")
    for i in range(5, 10):
        hit_obj(pg, "bumper", i % 3, 95)
    pg.wait_for_timeout(40)
    m10 = pg.evaluate("""() => { const r = PinballApp.getRun(); const ps = PinballApp.renderer.popups.filter(p => p.kind === 'hit' && !p.virtual);
      const last = ps[ps.length - 1];
      return { combo: last && last.combo, milestone: last && last.milestone, total: last && last.total, base: last && last.base, effect: last && last.effect,
               scoreSrc: r.scoreSrc, score: r.score, popups: ps.map(p => ({ c: p.combo, m: p.milestone, t: p.total, e: p.effect, age: +p.age.toFixed(2) })) }; }""")
    rep["checks"]["combo_x10"] = m10
    snap(pg, "06b-combo-x10.png", "콤보 ×10 달성 즉시 +700 — ×10 팝업 + +850 ✦")

    # ── G. PC 키보드: 플레이 중 차지샷 · 오버레이 전환 가드 · 보상 카드 ──
    # G1. intro 에서 Space(down 유지) → playing 진입, 떼기 전까지 plunger 로 새지 않음
    load_only(pg)
    tgt_before = pg.evaluate("() => document.activeElement && document.activeElement.id")
    pg.keyboard.down("Space")
    pg.wait_for_timeout(120)
    g1 = pg.evaluate("""() => { const r = PinballApp.getRun(), p = PinballApp.getPlunger(); const b = r.world.balls[0];
      return { phase: r.phase, plunger: p, ballVy: b && +b.vy.toFixed(1), ballY: b && +b.y.toFixed(1), focused: document.activeElement && document.activeElement.id }; }""")
    pg.evaluate("""() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: true, bubbles: true, cancelable: true })); }""")
    pg.wait_for_timeout(320)
    g1b = pg.evaluate("""() => { const r = PinballApp.getRun(), p = PinballApp.getPlunger(); const b = r.world.balls[0];
      return { phase: r.phase, plunger: p, ballVy: b && +b.vy.toFixed(1), ballY: b && +b.y.toFixed(1), fill: document.getElementById('plungerFill').style.transform }; }""")
    pg.keyboard.up("Space")
    pg.wait_for_timeout(260)
    g1c = pg.evaluate("""() => { const r = PinballApp.getRun(), p = PinballApp.getPlunger(); const b = r.world.balls[0];
      return { phase: r.phase, plunger: p, ballVy: b && +b.vy.toFixed(1), ballY: b && +b.y.toFixed(1) }; }""")
    rep["checks"]["kb_intro_space_guard"] = {"focusBefore": tgt_before, "afterDown": g1, "stillHeldAfterRepeat": g1b, "afterUp": g1c}

    # G2. 플레이 중 Space 꾹 → 차지 증가 → 떼면 차지샷 발사
    pg.evaluate("""() => { const G = PinballApp.modules.G; if (!G.__origLaunch) { G.__origLaunch = G.launch; G.launch = function (run, power) { window.__lastLaunchPower = power; return G.__origLaunch(run, power); }; } window.__lastLaunchPower = null; }""")
    pg.keyboard.down("Space")
    pg.wait_for_timeout(500)
    chargeAt = pg.evaluate("""() => ({ p: PinballApp.getPlunger(), fill: document.getElementById('plungerFill').style.transform, downCls: document.getElementById('btnPlunger').classList.contains('down') })""")
    # repeat keydown 무시 확인 (차지가 0.05로 리셋되지 않음)
    pg.evaluate("""() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: true, bubbles: true, cancelable: true })); }""")
    pg.wait_for_timeout(40)
    beforeUp = pg.evaluate("""() => ({ p: PinballApp.getPlunger(), fill: document.getElementById('plungerFill').style.transform })""")
    pg.keyboard.up("Space")
    pg.wait_for_timeout(40)
    shot = pg.evaluate("""() => { const r = PinballApp.getRun(); const b = r.world.balls[0]; return { power: window.__lastLaunchPower, vy: b && +b.vy.toFixed(1), y: b && +b.y.toFixed(1), p: PinballApp.getPlunger(), fill: document.getElementById('plungerFill').style.transform }; }""")
    rep["checks"]["kb_space_charge_shot"] = {"chargeAt": chargeAt, "beforeUp": beforeUp, "afterRelease": shot,
                                             "expectedPower": rnd(850 + beforeUp["p"]["charge"] * 1250, 1), "chargeAtRelease": rnd(beforeUp["p"]["charge"], 3)}
    pg.wait_for_timeout(400)

    # G3. ←/→ 플리퍼 · blur 해제 · preventDefault
    pg.keyboard.down("ArrowLeft"); pg.wait_for_timeout(80)
    fl1 = pg.evaluate("() => ({ up: PinballApp.getRun().world.flippers.map(f => f.up), left: PinballApp.keys.down.L, right: PinballApp.keys.down.R })")
    pg.keyboard.up("ArrowLeft"); pg.wait_for_timeout(120)
    fl2 = pg.evaluate("() => ({ up: PinballApp.getRun().world.flippers.map(f => f.up) })")
    pg.keyboard.down("ArrowRight"); pg.wait_for_timeout(80)
    fl3 = pg.evaluate("() => ({ up: PinballApp.getRun().world.flippers.map(f => f.up), left: PinballApp.keys.down.L, right: PinballApp.keys.down.R, rvx: PinballApp.getRun().world.flippers[1].rising })")
    # blur → 입력 해제
    pg.evaluate("() => window.dispatchEvent(new Event('blur'))"); pg.wait_for_timeout(80)
    fl4 = pg.evaluate("() => ({ up: PinballApp.getRun().world.flippers.map(f => f.up), keys: { L: PinballApp.keys.down.L, R: PinballApp.keys.down.R }, plunger: PinballApp.getPlunger() })")
    pg.keyboard.up("ArrowRight")
    pd = pg.evaluate("""() => { const ev = new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }); window.dispatchEvent(ev); const r1 = ev.defaultPrevented;
      const ev2 = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }); window.dispatchEvent(ev2); return { arrowPrevented: r1, spacePrevented: ev2.defaultPrevented }; }""")
    pg.keyboard.up("ArrowLeft"); pg.keyboard.up("Space")
    pg.wait_for_timeout(150)
    rep["checks"]["kb_flippers"] = {"leftDown": fl1, "leftUp": fl2, "rightDown": fl3, "afterBlur": fl4, "preventDefault": pd}

    # G4. 결과 → Space → 보상 카드(포커스 강조 / ←→ / Space·Enter / 숫자키) → 시설 → 다음 게임
    fresh(pg)
    pg.evaluate("() => PinballApp.dev.forceClear()")
    pg.wait_for_timeout(300)
    res1 = pg.evaluate("""() => ({ phase: PinballApp.getRun().phase, title: document.getElementById('resultTitle').textContent,
      body: document.getElementById('resultBody').innerText.slice(0, 120) })""")
    pg.keyboard.press("Space")
    pg.wait_for_timeout(250)
    rew = pg.evaluate("""() => { const r = PinballApp.getRun(); const info = PinballUI.getRewardFocusInfo();
      const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      const p0 = er => cards[er] ? getComputedStyle(cards[er]) : null;
      return { phase: r.phase, choices: r.rewardChoices.slice(), focus: info, cards: cards.map(c => c.getAttribute('data-id')),
               card0Outline: p0(0) ? p0(0).outlineColor + ' / ' + p0(0).outlineWidth : null,
               kbdClass: cards.map(c => c.classList.contains('kbdFocus')) }; }""")
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(120)
    rew2 = pg.evaluate("""() => { const info = PinballUI.getRewardFocusInfo(); const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      return { focus: info, kbdClass: cards.map(c => c.classList.contains('kbdFocus')), activeId: info.id }; }""")
    snap(pg, "07-reward-kbd-focus.png", "보상 카드 키보드 포커스 강조 — ←/→ 로 2번째 카드 포커스(금색 테두리·▶)")
    pg.keyboard.press("ArrowLeft"); pg.wait_for_timeout(100)
    rew3 = pg.evaluate("() => PinballUI.getRewardFocusInfo()")
    picked0 = rew["choices"][0]
    pg.keyboard.press("Space"); pg.wait_for_timeout(260)
    fac = pg.evaluate("""() => { const r = PinballApp.getRun(); const info = PinballUI.getRewardFocusInfo();
      return { phase: r.phase, picked: r.pickedEffects.slice(), focus: info, cards: [...document.querySelectorAll('#rewardFacilityBody .card')].map(c => c.getAttribute('data-id')), kbdClass: [...document.querySelectorAll('#rewardFacilityBody .card')].map(c => c.classList.contains('kbdFocus')) }; }""")
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(100)
    fac2 = pg.evaluate("() => PinballUI.getRewardFocusInfo()")
    pg.keyboard.press("Enter"); pg.wait_for_timeout(350)
    fac3 = pg.evaluate("""() => { const r = PinballApp.getRun();
      return { phase: r.phase, gameIndex: r.gameIndex, stageKind: r.stageKind, facilities: r.facilities, pickedFacilities: r.pickedFacilities.slice(),
               plunger: PinballApp.getPlunger(), ballVy: r.world.balls[0] && +r.world.balls[0].vy.toFixed(1), ballAtLane: r.world.balls[0] && Math.abs(r.world.balls[0].y - r.world.table.laneRestY) < 2,
               scoreGoal: document.getElementById('scoreGoal').textContent, goal: r.goal }; }""")
    rep["checks"]["kb_reward_flow"] = {"result": res1, "rewardEffect": rew, "afterRight": rew2, "afterLeft": rew3, "picked0": picked0, "facility": fac, "afterRightFac": fac2, "afterEnterFac": fac3}
    pg.wait_for_timeout(400)
    fac4 = pg.evaluate("""() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, plunger: PinballApp.getPlunger(), ballVy: r.world.balls[0] && +r.world.balls[0].vy.toFixed(1), ballY: r.world.balls[0] && +r.world.balls[0].y.toFixed(1), laneRestY: r.world.table.laneRestY }; }""")
    rep["checks"]["kb_reward_no_leak"] = fac4

    # G5. 숫자키 즉시 선택 (효과 2 → 시설 2)
    fresh(pg)
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(280)
    pg.keyboard.press("Enter"); pg.wait_for_timeout(250)
    ch = pg.evaluate("() => PinballApp.getRun().rewardChoices.slice()")
    pg.keyboard.press("2"); pg.wait_for_timeout(250)
    nk1 = pg.evaluate("() => ({ phase: PinballApp.getRun().phase, picked: PinballApp.getRun().pickedEffects.slice() })")
    pg.keyboard.press("2"); pg.wait_for_timeout(300)
    nk2 = pg.evaluate("""() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, facilities: r.facilities, pickedFacilities: r.pickedFacilities.slice(), plunger: PinballApp.getPlunger(), ballVy: r.world.balls[0] && +r.world.balls[0].vy.toFixed(1) }; }""")
    rep["checks"]["kb_digit_select"] = {"choices": ch, "afterEffect2": nk1, "afterFacility2": nk2}

    # G6. 요약 화면 → Space → 새 게임
    fresh(pg)
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(260)
    pg.keyboard.press("Space"); pg.wait_for_timeout(220)      # rewardEffect
    pg.keyboard.press("1"); pg.wait_for_timeout(220)          # rewardFacility
    pg.keyboard.press("1"); pg.wait_for_timeout(260)          # GAME 2
    pg.evaluate("() => { const r = PinballApp.getRun(); r.goal = 1; }")   # GAME2 즉시 클리어용 아님(확인용): 아래에서 forceClear 사용
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(240)   # GAME 2 result
    pg.keyboard.press("Space"); pg.wait_for_timeout(220)      # elite rewardEffect (정예 보상)
    pg.keyboard.press("1"); pg.wait_for_timeout(300)          # → GAME 3 boss
    g3 = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, stageKind: r.stageKind, bossHp: r.bossHp, bossMaxHp: r.bossMaxHp, plunger: PinballApp.getPlunger() }; }")
    pg.evaluate("() => PinballApp.dev.forceClear()"); pg.wait_for_timeout(260)   # 보스 격파 → result
    pg.keyboard.press("Space"); pg.wait_for_timeout(240)      # result → summary
    summ = pg.evaluate("() => ({ phase: PinballApp.getRun().phase, title: document.getElementById('summaryTitle').textContent, victory: PinballApp.getRun().victory })")
    pg.keyboard.press("Space"); pg.wait_for_timeout(300)      # summary → 새 게임 (Space)
    newg = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, plunger: PinballApp.getPlunger(), ballVy: r.world.balls[0] && +r.world.balls[0].vy.toFixed(1) }; }")
    rep["checks"]["kb_overlay_flow"] = {"bossStart": g3, "summary": summ, "afterSummarySpace": newg}

    # ── H. 성능 항목: 오디오 쓰로틀 · 파티클 상한 · font 캐시 · DOM 쓰기 ──
    fresh(pg, goal_high=True)
    audio_same = pg.evaluate("""() => { const a = PinballApp.audio; a.reset(); let played = 0;
      for (let i = 0; i < 30; i++) if (a.play('bumper')) played++;
      return { played, stats: a.stats(), config: a.config, state: a.state() }; }""")
    audio_many = pg.evaluate("""() => { const a = PinballApp.audio; a.reset(); const names = ['flipper','bumper','target','sling','bossHit','armorBreak','armorDestroy','multiball','effect','synergy','combo','drain','save','safety','launch','click','win','lose'];
      let played = 0; for (const n of names) if (a.play(n)) played++;
      return { tried: names.length, played, stats: a.stats(), voices: PinballApp.audio.stats().voices }; }""")
    rep["checks"]["audio_throttle"] = {"sameKind": audio_same, "allKinds": audio_many}

    part = pg.evaluate("""() => { const R = PinballApp.renderer; R.particles.length = 0;
      for (let i = 0; i < 40; i++) R.burst(179, 360, 20, ['#fff'], 100, 300, 1);
      return { count: R.particles.length, cap: R.particleCap }; }""")
    rep["checks"]["particle_cap"] = part

    fw0 = pg.evaluate("() => PinballApp.renderer.fontWrites")
    pg.wait_for_timeout(1000)
    fw1 = pg.evaluate("() => PinballApp.renderer.fontWrites")
    rep["checks"]["font_cache"] = {"writesDuring1s": fw1 - fw0, "total": fw1}

    # DOM 쓰기: 값이 같으면 0회
    pg.wait_for_timeout(120)
    dom = pg.evaluate("""() => { const U = PinballUI; const d0 = U.dbg.domWrites;
      U.setPlungerCharge(0.3); const d1 = U.dbg.domWrites;
      U.setPlungerCharge(0.3); const d2 = U.dbg.domWrites;
      U.setPlungerCharge(0.6); const d3 = U.dbg.domWrites;
      U.setPlungerCharge(0.6); const d4 = U.dbg.domWrites;
      return { d1: d1 - d0, d2: d2 - d1, d3: d3 - d2, d4: d4 - d3 }; }""")
    pg.wait_for_timeout(150)
    idle = pg.evaluate("""() => { window.__dw0 = PinballUI.dbg.domWrites; return window.__dw0; }""")
    pg.wait_for_timeout(800)
    idle2 = pg.evaluate("() => PinballUI.dbg.domWrites")
    rep["checks"]["dom_write_dedupe"] = {"plungerFixed": dom, "idleWrites800ms": idle2 - idle}

    # 최종 레이아웃/오버플로 (최신 화면 기준)
    rep["checks"]["final_layout"] = layout(pg)

    rep["console_logs"] = logs[:40]
    rep["page_errors"] = errs[:20]
    rep["console_error_count"] = len([x for x in logs if x.startswith("error")]) + len(errs)
    with open(OUT + "/pw_report.json", "w") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("shots", "checks")}, ensure_ascii=False))
    print("checks keys:", list(rep["checks"].keys()))
    b.close()
