import json
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.2-effects"
logs, errs = [], []
rep = {"shots": [], "checks": {}}


def snap(pg, name, note):
    path = f"{OUT}/{name}"
    pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name, note)


def fresh(pg):
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(350)
    pg.click("#btnStart")
    pg.wait_for_timeout(250)


def add_fx(pg, ids):
    pg.evaluate("(ids) => { const r = PinballApp.getRun(); ids.forEach(id => PinballApp.modules.E.addEffect(r.effects, id)); }", ids)
    pg.wait_for_timeout(120)


def place(pg, x, y, vx, vy):
    pg.evaluate("([x,y,vx,vy]) => PinballApp.dev.placeBall(x,y,vx,vy)", [x, y, vx, vy])


def hit_obj(pg, kind, idx, wait=150):
    pg.evaluate("""([kind, idx]) => {
      const r = PinballApp.getRun(); const w = r.world;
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


def flip_use(pg, side, wait=170):
    pg.evaluate("""(side) => {
      const r = PinballApp.getRun(); const w = r.world; const P = PinballApp.modules.P;
      const f = w.flippers[side === 'L' ? 0 : 1]; const d = 42;
      const px = f.px + Math.cos(f.rest) * d, py = f.py + Math.sin(f.rest) * d;
      let nx = Math.sin(f.rest), ny = -Math.cos(f.rest); if (ny > 0) { nx = -nx; ny = -ny; }
      PinballApp.dev.placeBall(px + nx * (f.r + 11), py + ny * (f.r + 11), -nx * 20, -ny * 20 + 240);
      P.setFlipper(w, side, true);
    }""", side)
    pg.wait_for_timeout(wait)
    pg.evaluate("""(side) => {
      const r = PinballApp.getRun(); const w = r.world; const P = PinballApp.modules.P;
      P.setFlipper(w, side, false);
      // 공을 레인에 정지시켜 다음 조작 전까지 안전하게
      const b = w.balls.find(x => (r.ballMeta[x.id] || {}).extra === false) || w.balls[0];
      if (b) { b.x = w.table.laneX; b.y = w.table.laneRestY; b.vx = 0; b.vy = 0; b.still = 0; }
      w.contacts = {}; w.rearm = {}; w.sensorState = {};
    }""", side)
    pg.wait_for_timeout(260)   # 플리퍼 복귀 대기


def hud_state(pg):
    return pg.evaluate("""() => {
      const q = id => document.getElementById(id);
      const card = q('chCard'); const r = card.getBoundingClientRect();
      const it = id => { const e = q(id); return { vis: getComputedStyle(e).visibility, rect: (() => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; })() }; };
      const kids = ['chName','chId','chCount','chSeq','chTime','chNameB','chIdB','chCountB','chSeqB','chTimeB'];
      const overflow = [];
      const item0 = q('chItem0').getBoundingClientRect(), itemB = q('chItemB').getBoundingClientRect();
      for (const k of kids) { const e = q(k); if (getComputedStyle(e.parentElement).visibility === 'hidden') continue; if (e.scrollWidth > e.clientWidth + 1) overflow.push(k); const b = e.getBoundingClientRect(); const ir = k.endsWith('B') ? itemB : item0; if (b.right > ir.right + 0.5 || b.left < ir.left - 0.5) overflow.push(k + ':out'); }
      return {
        cardH: Math.round(r.height), cardState: card.getAttribute('data-state'),
        item0Vis: getComputedStyle(q('chItem0')).visibility, itemBVis: getComputedStyle(q('chItemB')).visibility,
        name0: q('chName').textContent, id0: q('chId').textContent, count0: q('chCount').textContent, time0: q('chTime').textContent, seq0: q('chSeq').innerText.replace(/\\s+/g,' '), note0: q('chNote').textContent,
        nameB: q('chNameB').textContent, idB: q('chIdB').textContent, countB: q('chCountB').textContent, timeB: q('chTimeB').textContent, noteB: q('chNoteB').textContent,
        more: q('chMore').textContent, overflow,
        itemOverlap: itemB.top < item0.bottom - 0.5,
        cardScrollX: card.scrollWidth > card.clientWidth + 1, cardScrollY: card.scrollHeight > card.clientHeight + 1
      };
    }""")


def layout(pg):
    return pg.evaluate("""() => {
      const ids = ['hud','stage','bottomHud','controls'];
      const r = {}; ids.forEach(id => { const b = document.getElementById(id).getBoundingClientRect(); r[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; });
      const overlaps = [];
      for (let i = 0; i < ids.length - 1; i++) { const a = r[ids[i]], c = r[ids[i+1]]; if (a[3] > c[1] + 0.5) overlaps.push(ids[i] + '>' + ids[i+1]); }
      const sc = document.getElementById('chCard').getBoundingClientRect();
      return { rects: r, overlaps, chCard: [Math.round(sc.width), Math.round(sc.height)],
               bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
               bodyScrollH: document.documentElement.scrollHeight, bodyClientH: document.documentElement.clientHeight,
               viewScale: PinballApp.renderer.view.scale };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(450)

    rep["checks"]["start"] = layout(pg)
    snap(pg, "01-start.png", "시작 화면 (v1.2 — 라이트 유저 효과 6종 반영)")

    # ── A. HUD: 상세 최대 2개 + '+N개 진행 중' 축약, 고정 높이 ──
    pg.click("#btnStart"); pg.wait_for_timeout(250)
    h_none = hud_state(pg)
    add_fx(pg, ['N01', 'N05', 'S17', '16'.replace('16', 'S16')])
    h4 = hud_state(pg)
    hit_obj(pg, 'bumper', 0, 160)        # N01 1/3, N05 1/4 → 진행 중 2개 상세 + 나머지 2개 축약
    pg.wait_for_timeout(120)
    h4b = hud_state(pg)
    rep["checks"]["hud_fixed_height"] = {"none": h_none["cardH"], "four": h4["cardH"], "progress": h4b["cardH"]}
    rep["checks"]["hud_list"] = {"none": h_none, "four": h4, "progress": h4b}
    rep["checks"]["hud_layout"] = layout(pg)
    snap(pg, "02-hud-2items-more.png", "하단 ACTIVE CHALLENGE — 상세 최대 2개(N01·N05 진행) + '+ 2개 진행 중' 축약 · 고정 높이")

    # ── B. N03 와이드 플리퍼 ──
    fresh(pg)
    add_fx(pg, ['N03'])
    flip_use(pg, 'L')
    h_n03p = hud_state(pg)
    flip_use(pg, 'R')
    pg.wait_for_timeout(320)
    n03 = pg.evaluate("""() => { const r = PinballApp.getRun(); const w = r.world; const P = PinballApp.modules.P;
      return { fired: r.effectTotals.N03 || 0, lenL: w.flippers[0].len, lenR: w.flippers[1].len, target: w.flipperLenTarget,
               gap: +P.measureDrainGap(w).toFixed(2), wideLeft: +(r.effects.buf.wideFlipUntil - r.time).toFixed(2),
               flipperUp: [w.flippers[0].up, w.flippers[1].up], score: r.score, scoreSrc: r.scoreSrc }; }""")
    h_n03a = hud_state(pg)
    rep["checks"]["n03_wide"] = {"progressHud": h_n03p, "activeHud": h_n03a, "state": n03}
    snap(pg, "03-n03-wide-flipper.png", "N03 와이드 플리퍼 발동 — 플리퍼 길이 70→74 확장(금빛), HUD '플리퍼 확장 중' 6초 카운트다운")
    # 만료 → 복원
    pg.evaluate("() => { const r = PinballApp.getRun(); r.effects.buf.wideFlipUntil = r.time + 0.05; }")
    pg.wait_for_timeout(600)
    n03r = pg.evaluate("""() => { const r = PinballApp.getRun(); const w = r.world; const P = PinballApp.modules.P;
      return { lenL: w.flippers[0].len, target: w.flipperLenTarget, gap: +P.measureDrainGap(w).toFixed(2) }; }""")
    rep["checks"]["n03_restored"] = n03r
    snap(pg, "04-n03-restored.png", "N03 6초 종료 후 — 플리퍼 길이 70 · 중앙 드레인 갭 32.4px 복원")

    # ── C. 세이프티 범퍼 (S14) ──
    fresh(pg)
    add_fx(pg, ['S14'])
    for k, i in [('bumper', 0), ('target', 0), ('sling', 0), ('bumper', 1), ('bumper', 2)]:
        hit_obj(pg, k, i, 150)
    pg.wait_for_timeout(200)
    s14 = pg.evaluate("""() => { const r = PinballApp.getRun(); const w = r.world; const P = PinballApp.modules.P;
      const s = w.table.safety; return { fired: r.effectTotals.S14 || 0, safety: s ? { x: s.x, y: s.y, r: s.r } : null,
        gap: s ? +P.measureDrainGap(w).toFixed(2) : null, bumpers: w.table.bumpers.length }; }""")
    rep["checks"]["safety_spawn"] = s14
    h_s14 = hud_state(pg)
    rep["checks"]["safety_hud"] = h_s14
    snap(pg, "05-safety-bumper.png", "세이프티 범퍼 생성 — 하단 위험 구역(179,668) 안전 범퍼 + HUD '안전 범퍼 배치됨'")
    # 안전 범퍼에 공 낙하 → 위로 반사
    place(pg, 179, 634, 0, 420)
    pg.wait_for_timeout(110)
    bounce = pg.evaluate("""() => { const r = PinballApp.getRun(); const b = r.world.balls.find(x => (r.ballMeta[x.id]||{}).extra === false) || r.world.balls[0];
      return { safetyHits: r.world.stats.safetyHits, vy: b ? +b.vy.toFixed(1) : null, y: b ? +b.y.toFixed(1) : null, score: r.score }; }""")
    rep["checks"]["safety_bounce"] = bounce
    snap(pg, "06-safety-bounce.png", "세이프티 범퍼 반사 — 공이 맞으면 위쪽으로 튕겨 올라감 (점수·콤보 없음)")

    # ── D. 생존 구제 (라스트 찬스 S16) — 단독 깨끗한 화면 ──
    fresh(pg)
    add_fx(pg, ['S16'])
    armed = pg.evaluate("() => { const r = PinballApp.getRun(); return { lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield }; }")
    snap(pg, "07a-save-armed.png", "생존 구제 충전 — 라스트 찬스(S16) 대기, 하단 구제 배지 + HUD")
    place(pg, 179, 640, 0, 420)
    pg.wait_for_timeout(140)
    save1 = pg.evaluate("""() => { const r = PinballApp.getRun();
      return { armed: null, ballsLeft: r.ballsLeft, lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield,
               banner: document.getElementById('banner').innerText.replace(/\\s+/g,' '), bannerShow: document.getElementById('banner').classList.contains('show'),
               bannerKind: document.getElementById('banner').getAttribute('data-kind'), popups: PinballApp.renderer.popups.filter(p => p.kind === 'save').map(p => p.text + '/' + (p.sub || '')) }; }""")
    save1["armed"] = armed
    rep["checks"]["save_last_chance"] = save1
    snap(pg, "07-save-last-chance.png", "생존 구제 — 라스트 찬스(S16) 구제, '구제!' 팝업 + SAVED 배너")
    pg.wait_for_timeout(700)   # 재스폰 대기
    place(pg, 179, 640, 0, 420)
    pg.wait_for_timeout(140)
    thirdShot = pg.evaluate("() => { const r = PinballApp.getRun(); return { ballsLeft: r.ballsLeft, lastChance: r.effects.buf.lastChance }; }")
    rep["checks"]["s16_no_recharge"] = thirdShot
    snap(pg, "07c-s16-spent-drain.png", "라스트 찬스 사용 후 같은 스테이지 두 번째 드레인 — 구제·재충전 없음 (남은 공 −1)")

    # ── D2. N04 + S16 동시 보유 — 우선순위(S16 → N04) ──
    fresh(pg)
    add_fx(pg, ['S16', 'N04'])
    flip_use(pg, 'L'); flip_use(pg, 'R')       # N04 구제권 충전
    pg.wait_for_timeout(1300)                  # EFFECT ACTIVATED 배너 종료 대기
    armed2 = pg.evaluate("() => { const r = PinballApp.getRun(); return { lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield }; }")
    place(pg, 179, 640, 0, 420)
    pg.wait_for_timeout(130)
    saveA = pg.evaluate("""() => { const r = PinballApp.getRun();
      return { ballsLeft: r.ballsLeft, lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield,
               banner: document.getElementById('banner').innerText.replace(/\\s+/g,' '), bannerKind: document.getElementById('banner').getAttribute('data-kind'),
               popups: PinballApp.renderer.popups.filter(p => p.kind === 'save').map(p => p.text + '/' + (p.sub || '')) }; }""")
    saveA["armed"] = armed2
    rep["checks"]["save_priority_first"] = saveA
    snap(pg, "07d-save-priority-s16.png", "N04+S16 동시 보유 — 첫 드레인은 라스트 찬스 우선 소비(S16 사용 완료 · N04 구제권 보존)")
    pg.wait_for_timeout(1400)
    place(pg, 179, 640, 0, 420)
    pg.wait_for_timeout(130)
    saveB = pg.evaluate("""() => { const r = PinballApp.getRun();
      return { ballsLeft: r.ballsLeft, lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield,
               banner: document.getElementById('banner').innerText.replace(/\\s+/g,' '), bannerKind: document.getElementById('banner').getAttribute('data-kind'),
               popups: PinballApp.renderer.popups.filter(p => p.kind === 'save').map(p => p.text + '/' + (p.sub || '')) }; }""")
    rep["checks"]["save_priority_second"] = saveB
    snap(pg, "07b-save-n04.png", "두 번째 드레인 — 더블 디펜스(N04) 구제 소비, 이후 구제권 없음")
    pg.wait_for_timeout(700)
    place(pg, 179, 640, 0, 420)
    pg.wait_for_timeout(140)
    third = pg.evaluate("() => { const r = PinballApp.getRun(); return { ballsLeft: r.ballsLeft, lastChance: r.effects.buf.lastChance, n04: r.effects.buf.n04Shield }; }")
    rep["checks"]["third_drain_no_save"] = third

    # ── E. 슬로우 필드 (N06) ──
    fresh(pg)
    add_fx(pg, ['N06'])
    for k, i in [('bumper', 0), ('target', 0), ('sling', 0)]:
        hit_obj(pg, k, i, 150)
    pg.wait_for_timeout(320)
    n06 = pg.evaluate("""() => { const r = PinballApp.getRun(); const w = r.world;
      return { fired: r.effectTotals.N06 || 0, scale: +w.ballTimeScale.toFixed(3), target: w.ballTimeScaleTarget,
               slowLeft: +(r.effects.buf.slowUntil - r.time).toFixed(2) }; }""")
    h_n06 = hud_state(pg)
    rep["checks"]["slow_field"] = {"state": n06, "hud": h_n06}
    snap(pg, "08-slow-field.png", "슬로우 필드 발동 — 4초간 공 속도 15% 감소(청록 틴트·SLOW 표시), HUD '공 속도 −15%'")

    # ── F. N02 타깃 워밍업 ──
    fresh(pg)
    add_fx(pg, ['N02'])
    hit_obj(pg, 'target', 0, 150)
    hit_obj(pg, 'target', 1, 150)
    pg.wait_for_timeout(120)
    n02ready = hud_state(pg)
    snap(pg, "09a-n02-ready.png", "N02 타깃 워밍업 — 서로 다른 타깃 2개 명중 후 '타깃 명중 대기' +300, 타깃 금빛 링")
    pg.evaluate("() => { const r = PinballApp.getRun(); r.popups.length = 0; PinballApp.renderer.popups.length = 0; }")
    hit_obj(pg, 'target', 2, 55)
    n02 = pg.evaluate("""() => { const r = PinballApp.getRun(); const hp = PinballApp.renderer.popups.filter(x => x.kind === 'hit'); const p = hp.find(x => x.hasEffect) || hp[hp.length - 1];
      return { ready: r.effects.buf.n02Ready, popup: p ? { total: p.total, base: p.base, effect: p.effect, hasEffect: p.hasEffect } : null, allPopups: hp.map(x => x.total), scoreSrc: r.scoreSrc }; }""")
    rep["checks"]["n02_bonus"] = {"readyHud": n02ready, "after": n02}
    snap(pg, "09-n02-bonus.png", "N02 다음 타깃 적중 — +600(기본 300 + ✦ 이펙트 300) 단일 팝업")

    # ── G. 결과 화면 (효과 이름·점수 구성 반영) ──
    pg.evaluate("() => PinballApp.dev.forceClear()")
    pg.wait_for_timeout(300)
    res = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, title: document.getElementById('resultTitle').textContent, hasN02: document.getElementById('resultBody').innerText.includes('타깃 워밍업') }; }")
    rep["checks"]["result"] = res
    snap(pg, "10-result.png", "GAME 1 결과 — 효과 발동 내역·점수 구성(기본/✦ 이펙트/✧ 시너지)")

    rep["console_logs"] = logs[:40]
    rep["page_errors"] = errs[:20]
    rep["console_error_count"] = len([x for x in logs if x.startswith("error")]) + len(errs)
    with open(OUT + "/pw_report.json", "w") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("shots", "checks")}, ensure_ascii=False))
    print("checks keys:", list(rep["checks"].keys()))
    b.close()
