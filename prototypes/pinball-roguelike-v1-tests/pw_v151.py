# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.5.1 — Playwright 390×844 검수 (15종 UI·시각·연출 패치 · 스크린샷 6종 + 실측)"""
import json, os, re
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.5.1"
os.makedirs(OUT, exist_ok=True)
logs, errs = [], []
rep = {"shots": [], "checks": {}}
fails = []


def snap(pg, name, note, clip=None):
    path = f"{OUT}/{name}"
    if clip:
        pg.screenshot(path=path, clip=clip)
    else:
        pg.screenshot(path=path)
    rep["shots"].append({"file": path, "note": note})
    print("shot", name)
    return path


def chk(name, cond, detail=None):
    rep["checks"].setdefault("assertions", []).append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name)
        print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:300])


def layout(pg):
    return pg.evaluate("""() => {
      const ids = ['hud','stage','bottomHud'];
      const r = {}; ids.forEach(id => { const b = document.getElementById(id).getBoundingClientRect(); r[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom), Math.round(b.height)]; });
      const overlaps = [];
      for (let i = 0; i < ids.length - 1; i++) { const a = r[ids[i]], c = r[ids[i+1]]; if (a[3] > c[1] + 0.5) overlaps.push(ids[i] + '>' + ids[i+1]); }
      const v = PinballApp.renderer.view;
      const card = document.getElementById('chCard');
      const cr = card.getBoundingClientRect();
      const items = [...card.querySelectorAll('.chItem')].filter(e => getComputedStyle(e).visibility !== 'hidden');
      const itemsInfo = items.map(e => { const b = e.getBoundingClientRect(); return { id: e.id, top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), state: e.getAttribute('data-state') }; });
      const bp = document.getElementById('btnPause');
      const bpr = bp.getBoundingClientRect();
      const perf = document.getElementById('perfHud');
      const chips = [...document.querySelectorAll('#effectChips .chip')].map(c => c.textContent);
      const itemsClipped = itemsInfo.some(it => it.bottom > Math.round(cr.bottom) - 1);
      return { rects: r, overlaps,
        bodyOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        view: { w: v.w, h: v.h, dpr: v.dpr, scale: +v.scale.toFixed(4) },
        chCard: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), h: Math.round(cr.height), scrollH: card.scrollHeight, clientH: card.clientHeight, items: itemsInfo, itemsClipped },
        chFonts: { name: getComputedStyle(document.querySelector('.chName')).fontSize, time: getComputedStyle(document.querySelector('.chTime')).fontSize, barH: getComputedStyle(document.querySelector('.chBarOuter')).height },
        btnPause: { visible: bpr.width > 0 && bpr.height > 0, rect: [Math.round(bpr.left), Math.round(bpr.top), Math.round(bpr.right), Math.round(bpr.bottom)], display: getComputedStyle(bp).display },
        perf: { text: perf.textContent, rect: (() => { const b = perf.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; })(), pe: getComputedStyle(perf).pointerEvents },
        chips,
        hasNextObj: !!document.getElementById('nextObj'),
        hasBossRow: !!document.getElementById('bossRow'),
        chCardState: card.getAttribute('data-state') };
    }""")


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

    # ════════════════ A. 01-play-clean: 플레이 화면 (v1.5.1 기본 상태) ════════════════
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(400)
    pg.click("#btnStart"); pg.wait_for_timeout(2600)
    lay0 = layout(pg)
    rep["checks"]["layout_playing"] = lay0
    chk("01-a. NEXT OBJECTIVE(#nextObj) 삭제 · BOSS 별도줄 없음", not lay0["hasNextObj"] and not lay0["hasBossRow"], lay0["hasNextObj"])
    chk("01-b. 겹침 0 · 가로 넘침 0", len(lay0["overlaps"]) == 0 and not lay0["bodyOverflowX"], lay0["overlaps"])
    chk("01-c. ACTIVE CHALLENGE #chCard ~86px (80~88)", 80 <= lay0["chCard"]["h"] <= 88, lay0["chCard"]["h"])
    chk("01-d. ⏸ 버튼 표시(우상단 · 플레이 중)", lay0["btnPause"]["visible"] and lay0["btnPause"]["display"] != "none" and lay0["btnPause"]["rect"][2] > 340 and lay0["btnPause"]["rect"][1] < 120, lay0["btnPause"])
    chk("01-e. perfHud 형식 P/R/U(max) M fps dpr", re.match(r"^P\d+\.\d\(\d+\.\d\) R\d+\.\d\(\d+\.\d\) U\d+\.\d\(\d+\.\d\) M\d+ \d+fps d1\.5$", lay0["perf"]["text"]) is not None, lay0["perf"]["text"])

    # Pmax/Rmax/Umax 갱신 주기 실측 (250ms 간격 유지)
    p0 = pg.evaluate("() => ({ s: PinballPerf.stats(), t: performance.now() })")
    pg.wait_for_timeout(1050)
    p1 = pg.evaluate("() => ({ s: PinballPerf.stats(), t: performance.now() })")
    rep["checks"]["perf_hud"] = {"text": p1["s"]["text"], "writes_in_1050ms": p1["s"]["writes"] - p0["s"]["writes"], "Pmax": p1["s"]["Pmax"], "Rmax": p1["s"]["Rmax"], "Umax": p1["s"]["Umax"]}
    chk("01-f. perfHud 250ms 간격 갱신(1.05s 에 2~6회) · stats 에 Pmax/Rmax/Umax 존재",
        2 <= (p1["s"]["writes"] - p0["s"]["writes"]) <= 6 and all(k in p1["s"] for k in ("Pmax", "Rmax", "Umax")), rep["checks"]["perf_hud"])

    # 보조 플리퍼 힌트 픽셀 비교를 위한 기준 픽셀 (효과 없음 상태)
    fl0 = pg.evaluate("() => { const f = PinballApp.getRun().world.flippers[0]; const s = PinballApp.renderer.view.scale; const rad = Math.max(15, 15 / s); const mx = f.px + Math.cos(f.angle) * f.len * 0.55, my = f.py + Math.sin(f.angle) * f.len * 0.55; return { mx, my, rad }; }")
    hint_pt = [fl0["mx"], fl0["my"] - fl0["rad"] - 1]
    px_before = pixel(pg, hint_pt[0], hint_pt[1])

    # S11 + N01 보유 → N01 발동(대표 목표 비-플리퍼) · S11 0/3 이면 왼쪽 플리퍼 연한 노란 링
    pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E, C = PinballApp.modules.C;
      E.addEffect(r.effects, 'S11'); E.addEffect(r.effects, 'N01'); E.resetForGame(r);
      let pb = null; for (const x of r.world.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) pb = x; } if (!pb) pb = r.world.balls[0];
      C.hitBumper(r, 0, { ballId: pb.id }); C.hitBumper(r, 1, { ballId: pb.id }); C.hitBumper(r, 2, { ballId: pb.id }); }""")
    pg.wait_for_timeout(1650)  # CLEAR 0.6s + EFFECT ACTIVATED 배너 1.15s 경과 → N01 active objective (비-플리퍼), perfHud 가림 없음
    lay1 = layout(pg)
    ob1 = pg.evaluate("() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; const o = E.getObjective(r); return { id: o.id, type: o.type, clear: o.clear, hints: E.getFlipperHints(r), text: o.text }; }")
    px_after = pixel(pg, hint_pt[0], hint_pt[1])
    rep["checks"]["secondary_hint"] = {"obj": ob1, "pt": hint_pt, "before": px_before, "after": px_after}
    chk("01-g. 대표 목표가 N01(비-플리퍼)일 때 S11 다음 플리퍼 L 보조 힌트 · 왼쪽 플리퍼 링 픽셀 노랑 변화",
        ob1["id"] == "N01" and ob1["type"] != "flipper" and ob1["hints"]["L"] and not ob1["hints"]["R"] and (px_after[0] - px_after[2]) > (px_before[0] - px_before[2]) + 15, rep["checks"]["secondary_hint"])
    chk("01-h. ACTIVE CHALLENGE 2개 아이템 잘림 0 (itemsClipped false · scrollH<=clientH)",
        len(lay1["chCard"]["items"]) == 2 and not lay1["chCard"]["itemsClipped"] and lay1["chCard"]["scrollH"] <= lay1["chCard"]["clientH"] + 1, lay1["chCard"])
    chk("01-i. 효과 칩 코드명 0 (한글 이름만)",
        len(lay1["chips"]) == 2 and all(not re.search(r"[NRSL]\d\d", c) for c in lay1["chips"]) and any("분열 캡슐" in c for c in lay1["chips"]) and any("범퍼 리듬" in c for c in lay1["chips"]), lay1["chips"])
    chk("01-j. 확대 글씨/게이지 (name 13.5px · time 12px · bar 5px)",
        lay1["chFonts"]["name"] == "13.5px" and lay1["chFonts"]["time"] == "12px" and lay1["chFonts"]["barH"] == "5px", lay1["chFonts"])
    snap(pg, "01-play-clean.png", "플레이 화면 — NEXT OBJECTIVE 제거 · 커진 ACTIVE CHALLENGE(86px, 2개) · 칩 코드명 0 · Pmax/Rmax/Umax · ⏸ 버튼 · 왼쪽 플리퍼 보조 연한 노란 링(S11)")

    # ════════════════ B. 02-boss-hp-merged: 보스전 상단 HP 통합 ════════════════
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(350)
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    pg.evaluate("""() => { const r = PinballApp.getRun(), G = PinballApp.modules.G, E = PinballApp.modules.E;
      G.startStage(r, 3); E.addEffect(r.effects, 'S11'); E.addEffect(r.effects, 'N01'); E.resetForGame(r); r.bossHp = 40; }""")
    pg.wait_for_timeout(350)
    boss = pg.evaluate("""() => { const r = PinballApp.getRun(); const ow = document.getElementById('objWrap'); const ob = document.getElementById('objBar');
      const card = document.getElementById('chCard'); const cr = card.getBoundingClientRect();
      const items = [...card.querySelectorAll('.chItem')].filter(e => getComputedStyle(e).visibility !== 'hidden').map(e => { const b = e.getBoundingClientRect(); return { bottom: Math.round(b.bottom), h: Math.round(b.height), state: e.getAttribute('data-state') }; });
      return { phase: r.phase, stageKind: r.stageKind, bossHp: r.bossHp,
        hasBossRow: !!document.getElementById('bossRow'), bossAttr: ow.getAttribute('data-boss'),
        objText: document.getElementById('objText').textContent, scoreGoal: document.getElementById('scoreGoal').textContent,
        objBarBg: getComputedStyle(ob).backgroundImage, objBarTransform: ob.style.transform,
        objTextColor: getComputedStyle(document.getElementById('objText')).color,
        chCard: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), h: Math.round(cr.height), items, scrollH: card.scrollHeight, clientH: card.clientHeight },
        hpTextsInHud: [...document.querySelectorAll('#hud *')].filter(e => e.children.length === 0 && /HP|BOSS/.test(e.textContent)).map(e => e.textContent.trim()) }; }""")
    rep["checks"]["boss_merged"] = boss
    chk("02-a. 보스전: 별도 BOSS HP 줄 없음 · 상단 #objWrap[data-boss=1] 빨간 HP 바 · 'HP 40 / 50'",
        boss["stageKind"] == "boss" and not boss["hasBossRow"] and boss["bossAttr"] == "1" and boss["objText"] == "HP 40 / 50" and "239, 68, 68" in boss["objBarBg"], boss)
    chk("02-b. HP 바 40/50 = scaleX(0.8) · 중복 HP 표시 0 (objText 1개만)", abs(float(re.search(r"scaleX\(([\d.]+)\)", boss["objBarTransform"]).group(1)) - 0.8) < 0.01 and len(boss["hpTextsInHud"]) == 1, boss["hpTextsInHud"])
    chk("02-c. ACTIVE CHALLENGE 2개 잘림 0", len(boss["chCard"]["items"]) == 2 and all(it["bottom"] <= boss["chCard"]["bottom"] - 1 for it in boss["chCard"]["items"]) and boss["chCard"]["scrollH"] <= boss["chCard"]["clientH"] + 1, boss["chCard"])
    snap(pg, "02-boss-hp-merged.png", "GAME 3 보스전 — 별도 BOSS HP 줄 제거 · 맨 위 빨간 HP 바 통합(HP 40 / 50) · ACTIVE CHALLENGE 2개 잘림 0")

    # ════════════════ C. 03-reward-grades-synergy / 04-facility-compare / 05-pause-overlay ════════════════
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(350)
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    pg.evaluate("() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; r.goal = 500; E.addEffect(r.effects, 'S13'); E.addEffect(r.effects, 'S11'); E.resetForGame(r); PinballApp.dev.forceClear(); }")
    pg.wait_for_timeout(250)
    # 결과 → 보상 (효과 후보를 고정: SPECIAL/RARE/LEGEND 3등급)
    pg.evaluate("() => { PinballApp.getRun().rewardChoices = ['S14','R20','L26']; }")
    pg.click("#btnResultNext"); pg.wait_for_timeout(350)
    rwA = pg.evaluate(r"""() => { const r = PinballApp.getRun(); const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      const M = PinballMiniCards;
      const st = document.querySelector('style').textContent;
      var declared = { normal: /\.card\[data-grade="NORMAL"\] \{ border: 1\.5px solid #64748b/.test(st), special: /\.card\[data-grade="SPECIAL"\] \{ border: 2px solid #38bdf8/.test(st), rare: /\.card\[data-grade="RARE"\] \{ border: 2\.5px solid #a855f7/.test(st), legend: /\.card\[data-grade="LEGEND"\] \{ border: 3px solid #fbbf24/.test(st) };
      return { phase: r.phase, choices: r.rewardChoices, n: cards.length, kbd: cards.filter(c => c.classList.contains('kbdFocus')).length, declared: declared,
        cards: cards.map(c => { const cs = getComputedStyle(c); const cv = c.querySelector('canvas.miniCv'); const bd = c.querySelector('.gradeBadge');
          return { id: c.getAttribute('data-id'), grade: c.getAttribute('data-grade'), borderW: cs.borderTopWidth, borderColor: cs.borderTopColor, bg: cs.backgroundImage, anim: cs.animationName,
            badge: bd ? bd.textContent : null, badgeBg: bd ? getComputedStyle(bd).backgroundImage : null,
            canvas: cv ? { w: cv.width, h: cv.height, cssW: getComputedStyle(cv).width, cssH: getComputedStyle(cv).height } : null,
            synergy: c.querySelector('.synergyBadge') ? c.querySelector('.synergyBadge').textContent : null,
            reason: c.querySelector('.synergyReason') ? c.querySelector('.synergyReason').textContent : null,
            synColor: c.querySelector('.synergyBadge') ? getComputedStyle(c.querySelector('.synergyBadge')).color : null }; }),
        mini: { active: M.activeCount(), running: M.isRunning(), maxDpr: M.MAX_DPR, loopMs: M.LOOP_MS } }; }""")
    rep["checks"]["reward_grades_A"] = rwA
    byA = {c["id"]: c for c in rwA["cards"]}
    chk("03-a. 보상 카드 3장 · 기본 포커스 0 (.kbdFocus 0)", rwA["n"] == 3 and rwA["kbd"] == 0, rwA["kbd"])
    chk("03-b. 등급 뱃지 ◆ 레어 / ★ 레전드 · 스페셜", byA["R20"]["badge"] == "◆ 레어" and byA["L26"]["badge"] == "★ 레전드", [byA["R20"]["badge"], byA["L26"]["badge"], byA["S14"]["badge"]])
    chk("03-c. 등급 테두리: 스페셜 2px 스카이 · 레어 2.5px 보라 · 레전드 3px 황금 + 쉬머(legendShimmer)",
        rwA["declared"]["special"] and rwA["declared"]["rare"] and rwA["declared"]["legend"] and
        byA["S14"]["borderColor"] == "rgb(56, 189, 248)" and byA["R20"]["borderColor"] == "rgb(168, 85, 247)" and
        byA["L26"]["borderColor"] == "rgb(251, 191, 36)" and byA["L26"]["anim"] == "legendShimmer" and byA["S14"]["anim"] == "none",
        {"declared": rwA["declared"], **{k: {"w": v["borderW"], "c": v["borderColor"], "anim": v["anim"]} for k, v in byA.items()}})
    chk("03-d. 🔗 시너지 배지 + 쉬운 이유 1줄 (R20 + 보유 S13 → 연쇄 확산)", byA["R20"]["synergy"] == "🔗 시너지 · 연쇄 확산" and byA["R20"]["reason"] == "충격파 코일과 짝 — 터질 때 옆 범퍼 2 + 타깃 2까지 확대!" and byA["R20"]["synColor"] == "rgb(153, 246, 228)", {k: [v["synergy"], v["reason"], v["synColor"]] for k, v in byA.items()})
    chk("03-e. 카드마다 오른쪽 미니 캔버스 92×72 CSS · 내부 138×108 (dpr 1.5 상한) · 1.5초 루프 구동",
        all(c["canvas"] and c["canvas"]["cssW"] == "92px" and c["canvas"]["cssH"] == "72px" and c["canvas"]["w"] == 138 and c["canvas"]["h"] == 108 for c in rwA["cards"]) and rwA["mini"]["active"] == 3 and rwA["mini"]["running"] and rwA["mini"]["maxDpr"] == 1.5 and rwA["mini"]["loopMs"] == 1500, rwA["mini"])
    # 미니 캔버스 애니메이션 실제 변화 확인 (0.35초 뒤 픽셀 합 변화)
    s0 = pg.evaluate("() => { const cv = document.querySelector('#rewardEffectBody canvas.miniCv'); const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i+1] * 3 + d[i+2] * 7; return s; }")
    pg.wait_for_timeout(360)
    s1 = pg.evaluate("() => { const cv = document.querySelector('#rewardEffectBody canvas.miniCv'); const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i+1] * 3 + d[i+2] * 7; return s; }")
    chk("03-f. 미니 캔버스가 시간에 따라 변한다 (1.5초 루프 애니메이션)", s0 != s1, {"s0": s0, "s1": s1})
    snap(pg, "_grades_SRL.png", "보상 카드 3장 (SPECIAL/RARE/LEGEND) — 미니 캔버스 루프 + 시너지 배지")
    # NORMAL 포함 3장으로 다시 렌더 (NORMAL vs LEGEND 차이 · 시너지 카드 포함)
    pg.evaluate("() => { PinballApp.getRun().rewardChoices = ['R20','L26','N01']; PinballUI.lastPhaseKey = ''; }")
    pg.wait_for_timeout(300)
    rwB = pg.evaluate(r"""() => { const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
      const st = document.querySelector('style').textContent;
      var declared = { normal: /\.card\[data-grade="NORMAL"\] \{ border: 1\.5px solid #64748b/.test(st), special: /\.card\[data-grade="SPECIAL"\] \{ border: 2px solid #38bdf8/.test(st), rare: /\.card\[data-grade="RARE"\] \{ border: 2\.5px solid #a855f7/.test(st), legend: /\.card\[data-grade="LEGEND"\] \{ border: 3px solid #fbbf24/.test(st) };
      return { kbd: cards.filter(c => c.classList.contains('kbdFocus')).length, active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning(), declared: declared,
        cards: cards.map(c => { const cs = getComputedStyle(c); const bd = c.querySelector('.gradeBadge');
          return { id: c.getAttribute('data-id'), grade: c.getAttribute('data-grade'), borderW: cs.borderTopWidth, borderColor: cs.borderTopColor, bg: cs.backgroundImage, anim: cs.animationName, badge: bd ? bd.textContent : null,
            badgeBg: bd ? getComputedStyle(bd).backgroundImage : null, synergy: c.querySelector('.synergyBadge') ? c.querySelector('.synergyBadge').textContent : null, reason: c.querySelector('.synergyReason') ? c.querySelector('.synergyReason').textContent : null }; }) }; }""")
    rep["checks"]["reward_grades_B"] = rwB
    byB = {c["id"]: c for c in rwB["cards"]}
    chk("03-g. NORMAL 1.5px 차분한 회색 · RARE 2.5px 보라 그라데이션 · LEGEND 3px 황금 글로우 + 쉬머",
        rwB["declared"]["normal"] and rwB["declared"]["rare"] and rwB["declared"]["legend"] and
        byB["N01"]["borderColor"] == "rgb(100, 116, 139)" and byB["N01"]["anim"] == "none" and
        "135deg" in byB["R20"]["bg"] and byB["R20"]["borderColor"] == "rgb(168, 85, 247)" and
        byB["L26"]["anim"] == "legendShimmer" and "120deg" in byB["L26"]["bg"] and byB["L26"]["borderColor"] == "rgb(251, 191, 36)",
        {"declared": rwB["declared"], **{k: {"c": v["borderColor"], "anim": v["anim"], "bg": v["bg"][:60]} for k, v in byB.items()}})
    chk("03-h. NORMAL 뱃지 '노멀' · 닫힘 없이 다시 렌더 시 포커스 0 · 미니 루프 3개 유지", byB["N01"]["badge"] == "노멀" and rwB["kbd"] == 0 and rwB["active"] == 3 and rwB["running"], [byB["N01"]["badge"], rwB["kbd"]])
    snap(pg, "03-reward-grades-synergy.png", "보상 카드 3장 — 등급별 시각 차이(NORMAL/RARE/LEGEND) · 🔗 시너지 배지+이유 · 오른쪽 미니 캔버스 1.5초 루프 · 기본 포커스 0")
    # 방향키 → 금색 포커스 활성화 (시너지 색과 분리 확인)
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(100)
    fo = pg.evaluate("""() => { const cards = [...document.querySelectorAll('#rewardEffectBody .card')]; const i = cards.findIndex(c => c.classList.contains('kbdFocus'));
      const cs = i >= 0 ? getComputedStyle(cards[i]) : null; const syn = cards.find(c => c.querySelector('.synergyBadge'));
      return { idx: i, kbd: cards.filter(c => c.classList.contains('kbdFocus')).length, outline: cs ? cs.outlineColor : null, synColor: syn ? getComputedStyle(syn.querySelector('.synergyBadge')).color : null }; }""")
    rep["checks"]["focus_after_arrow"] = fo
    chk("03-i. ArrowRight 후에만 .kbdFocus 1개(첫 카드) · 금색(#fde047) 포커스 ≠ 민트 시너지 색", fo["idx"] == 0 and fo["kbd"] == 1 and fo["outline"] == "rgb(253, 224, 71)" and fo["synColor"] == "rgb(153, 246, 228)", fo)

    # 카드 1 (R20) 선택 → 시설 강화
    pg.keyboard.press("1"); pg.wait_for_timeout(300)
    fac = pg.evaluate("""() => { const r = PinballApp.getRun(); const cards = [...document.querySelectorAll('#rewardFacilityBody .card')];
      return { phase: r.phase, owned: r.effects.owned.slice(), n: cards.length, kbd: cards.filter(c => c.classList.contains('kbdFocus')).length,
        active: PinballMiniCards.activeCount(), running: PinballMiniCards.isRunning(),
        cards: cards.map(c => { const cv = c.querySelector('canvas.miniCv'); let nonBg = 0;
          if (cv) { const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < d.length; i += 16) { if (d[i] > 40 || d[i+1] > 40 || d[i+2] > 40) nonBg++; } }
          return { id: c.getAttribute('data-id'), name: c.querySelector('.cardName').textContent, desc: c.querySelector('.cardRow span:last-child').textContent,
            badge: c.querySelector('.gradeBadge').textContent, hasCanvas: !!cv, cvW: cv && cv.width, cvH: cv && cv.height, nonBg, cardIdText: !!c.querySelector('.cardId') }; }) }; }""")
    rep["checks"]["facility"] = fac
    chk("04-a. 시설 강화 2장: 강화 범퍼/타깃 부스터 · 쉬운 설명(큰 원 범퍼 A·B·C / 숫자 타깃 1·2·3 +30%) · A/B 코드 없음",
        fac["phase"] == "rewardFacility" and fac["n"] == 2 and fac["cards"][0]["name"] == "강화 범퍼" and fac["cards"][1]["name"] == "타깃 부스터" and
        "모든 큰 원 범퍼(A·B·C) 점수 +30%" in fac["cards"][0]["desc"] and "모든 숫자 타깃(1·2·3) 점수 +30%" in fac["cards"][1]["desc"] and
        all(not c["cardIdText"] for c in fac["cards"]) and fac["kbd"] == 0, fac)
    chk("04-b. 두 카드 모두 전→후 비교 미니 캔버스(138×108) · 그림이 비어 있지 않음",
        all(c["hasCanvas"] and c["cvW"] == 138 and c["cvH"] == 108 and c["nonBg"] > 30 for c in fac["cards"]) and fac["active"] == 2, fac["cards"])
    snap(pg, "04-facility-compare.png", "시설 강화 카드 2장 — 쉬운 설명 · 오른쪽 전 → 후 미니 캔버스 비교(강화 범퍼 금빛 테두리 / 타깃 부스터 시안 테두리 +30%)")

    # 시설 1 선택(강화 범퍼) → GAME 2 플레이 → 일시정지 오버레이
    pg.keyboard.press("1"); pg.wait_for_timeout(400)
    g2 = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, gameIndex: r.gameIndex, owned: r.effects.owned.slice(), fac: Object.assign({}, r.facilities), miniActive: PinballMiniCards.activeCount(), miniRunning: PinballMiniCards.isRunning() }; }")
    rep["checks"]["stage2_after_facility"] = g2
    chk("05-0. 시설 선택 → GAME 2 시작 · 보상 화면 미니 루프 정지(active 0 · running false)", g2["phase"] == "playing" and g2["gameIndex"] == 2 and g2["fac"]["bumper"] and g2["miniActive"] == 0 and not g2["miniRunning"], g2)

    pg.click("#btnPause"); pg.wait_for_timeout(200)
    tA = pg.evaluate("() => PinballApp.getRun().time"); pg.wait_for_timeout(350); tB = pg.evaluate("() => PinballApp.getRun().time")
    pause = pg.evaluate("""() => { const sp = document.getElementById('screenPause'); const r = PinballApp.getRun();
      return { manual: PinballApp.isManualPaused(), hidden: sp.classList.contains('hidden'), visible: getComputedStyle(sp).display !== 'none',
        effects: document.querySelectorAll('#pauseBody canvas[data-kind="effect"]').length, fac: document.querySelectorAll('#pauseBody canvas[data-kind="facility"]').length,
        miniActive: PinballMiniCards.activeCount(), miniRunning: PinballMiniCards.isRunning(),
        btnSound: document.getElementById('btnSound').textContent, soundOn: PinballApp.audio.isEnabled(),
        flippersUp: r.world.flippers.map(f => f.up), items: [...document.querySelectorAll('#pauseBody .pName')].map(e => e.textContent) }; }""")
    pause["timeFrozen"] = (tB == tA)
    rep["checks"]["pause_overlay"] = pause
    chk("05-a. ⏸ 클릭 즉시 일시정지(시간 정지 · 플리퍼 해제) + 오버레이 열림",
        pause["manual"] and pause["visible"] and not pause["hidden"] and pause["timeFrozen"] and not any(pause["flippersUp"]), pause)
    chk("05-b. 오버레이: 보유 효과 3 미니 캔버스 1.5초 루프 + 시설 강화 1 비교 캔버스 · 미니 루프 4개 구동",
        pause["effects"] == 3 and pause["fac"] == 1 and pause["miniActive"] == 4 and pause["miniRunning"], pause)
    chk("05-c. 소리 토글 초기 '소리 ON'", pause["btnSound"] == "소리 ON" and pause["soundOn"] is True, pause["btnSound"])
    snap(pg, "05-pause-overlay.png", "일시정지 오버레이 — 보유 효과 미니 캔버스 1.5초 루프 + 시설 강화 전→후 비교 + 소리 ON/OFF + 계속하기")
    # 소리 OFF → ON
    pg.click("#btnSound"); pg.wait_for_timeout(120)
    so = pg.evaluate("() => ({ text: document.getElementById('btnSound').textContent, on: PinballApp.audio.isEnabled(), ls: localStorage.getItem('pinball_sound'), playRet: PinballApp.audio.play('bumper') })")
    pg.click("#btnSound"); pg.wait_for_timeout(120)
    so2 = pg.evaluate("() => ({ text: document.getElementById('btnSound').textContent, on: PinballApp.audio.isEnabled(), ls: localStorage.getItem('pinball_sound') })")
    rep["checks"]["sound_toggle"] = {"off": so, "on": so2}
    chk("05-d. 소리 OFF: 버튼 문구 · AudioFx 차단(play false) · localStorage '0' → 다시 ON '1'",
        so["text"] == "소리 OFF" and so["on"] is False and so["ls"] == "0" and so["playRet"] is False and so2["text"] == "소리 ON" and so2["on"] is True and so2["ls"] == "1", rep["checks"]["sound_toggle"])
    # 계속하기 → 해제 + 미니 루프 정지 + 시간 재진행 (dt 스파이크 없음)
    pg.click("#btnResume"); pg.wait_for_timeout(80)
    tC = pg.evaluate("() => ({ t: PinballApp.getRun().time, manual: PinballApp.isManualPaused() })")
    pg.wait_for_timeout(300)
    tD = pg.evaluate("() => ({ t: PinballApp.getRun().time, manual: PinballApp.isManualPaused(), hidden: document.getElementById('screenPause').classList.contains('hidden'), miniActive: PinballMiniCards.activeCount(), miniRunning: PinballMiniCards.isRunning() })")
    rep["checks"]["resume"] = {"first": tC, "after300": tD, "dt": round(tD["t"] - tC["t"], 3)}
    chk("05-e. 계속하기: 일시정지 해제 · 오버레이 닫힘 · 미니 루프 정지(0 · false) · dt 스파이크 없이 재진행",
        not tD["manual"] and tD["hidden"] and tD["miniActive"] == 0 and not tD["miniRunning"] and 0.15 < (tD["t"] - tC["t"]) < 0.45, rep["checks"]["resume"])
    # PC P / Esc
    pg.keyboard.press("p"); pg.wait_for_timeout(120)
    kp = pg.evaluate("() => ({ manual: PinballApp.isManualPaused(), visible: !document.getElementById('screenPause').classList.contains('hidden') })")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(120)
    ke = pg.evaluate("() => ({ manual: PinballApp.isManualPaused(), hidden: document.getElementById('screenPause').classList.contains('hidden'), miniActive: PinballMiniCards.activeCount() })")
    rep["checks"]["pause_keys"] = {"p": kp, "esc": ke}
    chk("05-f. PC P → 일시정지 오버레이 · Esc → 계속하기(루프 정지)", kp["manual"] and kp["visible"] and not ke["manual"] and ke["hidden"] and ke["miniActive"] == 0, rep["checks"]["pause_keys"])

    # ════════════════ D. 06-n04-dynamic-lr: 더블 디펜스 0/2 L/R → L 친 후 L✓ → R ════════════════
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(350)
    pg.click("#btnStart"); pg.wait_for_timeout(300)
    pg.evaluate("() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; E.addEffect(r.effects, 'N04'); E.resetForGame(r); }")
    pg.wait_for_timeout(250)
    n0 = pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; const o = E.getObjective(r), h = E.getChallengeHud(r);
      const it = document.getElementById('chItem0'); const seq = document.getElementById('chSeq').innerHTML;
      return { countText: h.countText, stepClasses: [...document.querySelectorAll('#chSeq .step')].map(s => s.className + ':' + s.textContent), arrow: document.querySelector('#chSeq .arrow') && document.querySelector('#chSeq .arrow').textContent,
        detail: o.detail, states: o.flipper && o.flipper.states, hints: E.getFlipperHints(r), itemState: it.getAttribute('data-state') }; }""")
    rep["checks"]["n04_before"] = n0
    chk("06-a. 더블 디펜스 0/2: 배지 L / R · 양쪽 both 단계 · 필드 양쪽 next · 힌트 L·R",
        n0["countText"] == "L / R" and n0["stepClasses"] == ["step both:L", "step both:R"] and n0["arrow"] == "/" and n0["detail"] == "L / R" and n0["states"] == ["next", "next"] and n0["hints"]["L"] and n0["hints"]["R"], n0)
    snap(pg, "_n04_before.png", "더블 디펜스 0/2 — L / R 양쪽 노란 다음 링")
    pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; let pb = null; for (const x of r.world.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) pb = x; } if (!pb) pb = r.world.balls[0];
      E.onRealHit(r, { type: 'flipper', side: 'L', active: true, rising: true, ballId: pb.id }); }""")
    pg.wait_for_timeout(250)
    n1 = pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; const o = E.getObjective(r), h = E.getChallengeHud(r);
      return { state: h.state, countText: h.countText, stepClasses: [...document.querySelectorAll('#chSeq .step')].map(s => s.className + ':' + s.textContent), arrow: document.querySelector('#chSeq .arrow') && document.querySelector('#chSeq .arrow').textContent,
        detail: o.detail, states: o.flipper && o.flipper.states, hints: E.getFlipperHints(r), timeLeft: h.timeLeft != null ? +h.timeLeft.toFixed(1) : null }; }""")
    rep["checks"]["n04_after"] = n1
    chk("06-b. L 친 후: L✓(done 초록) → R(next 노랑) · 필드 done,next · 남은 쪽 R 힌트만",
        n1["state"] == "progress" and n1["stepClasses"] == ["step done:L✓", "step next:R"] and n1["arrow"] == "→" and n1["detail"] == "1/2" and n1["states"] == ["done", "next"] and n1["hints"]["R"] and not n1["hints"]["L"], n1)
    snap(pg, "_n04_after.png", "더블 디펜스 L 친 후 — L✓ → R")
    # 합성 06-n04-dynamic-lr.png
    from PIL import Image, ImageDraw
    imA = Image.open(OUT + "/_n04_before.png"); imB = Image.open(OUT + "/_n04_after.png")
    # chCard 확대 크롭 (실제 DOM rect 기반)
    layN = layout(pg)
    cr = layN["chCard"]
    clip_after = {"x": 0, "y": max(0, cr["top"] - 4), "width": 390, "height": min(844 - max(0, cr["top"] - 4), cr["h"] + 8)}
    pg.screenshot(path=OUT + "/_n04_after_card.png", clip=clip_after)
    pg.evaluate("""() => { const r = PinballApp.getRun(), E = PinballApp.modules.E; r.effects.tr.N04 = { byBall: {} }; if (r.effects.buf) r.effects.buf.n04Shield = false; r.effects.objClear = null; r.effects.objRev = (r.effects.objRev||0)+1; r._objCache = null; }""")
    pg.wait_for_timeout(180)
    pg.screenshot(path=OUT + "/_n04_before_card.png", clip=clip_after)
    cA = Image.open(OUT + "/_n04_before_card.png"); cB = Image.open(OUT + "/_n04_after_card.png")
    sc = 0.62
    a2 = imA.resize((int(imA.width * sc), int(imA.height * sc)), Image.LANCZOS)
    b2 = imB.resize((int(imB.width * sc), int(imB.height * sc)), Image.LANCZOS)
    colW = a2.width
    cA2 = cA.resize((colW, int(cA.height * colW / cA.width)), Image.LANCZOS)
    cB2 = cB.resize((colW, int(cB.height * colW / cB.width)), Image.LANCZOS)
    cardH = max(cA2.height, cB2.height)
    comp = Image.new("RGB", (colW * 2 + 18, 26 + a2.height + 12 + cardH + 12), (4, 6, 13))
    comp.paste(a2, (0, 26)); comp.paste(b2, (colW + 18, 26))
    comp.paste(cA2, (0, 26 + a2.height + 12)); comp.paste(cB2, (colW + 18, 26 + a2.height + 12))
    dr = ImageDraw.Draw(comp)
    dr.text((8, 7), "N04 DOUBLE DEFENSE  0/2  ->  badge L / R  (both flippers next · faint yellow rings)", fill=(253, 224, 71))
    dr.text((a2.width + 26, 7), "after hitting L :  L✓ (green done) -> R (yellow next) · only R flipper lit", fill=(110, 231, 183))
    dr.text((8, 26 + a2.height + 1), "chCard 86px zoom — before : L / R  both next", fill=(186, 230, 253))
    dr.text((colW + 26, 26 + a2.height + 1), "chCard zoom — after : L✓ -> R  next", fill=(186, 230, 253))
    comp.save(OUT + "/06-n04-dynamic-lr.png")
    rep["shots"].append({"file": OUT + "/06-n04-dynamic-lr.png", "note": "더블 디펜스 0/2 L / R (양쪽 링) → L 친 후 L✓ → R (동적 전환) · chCard 확대 포함"})
    print("shot 06-n04-dynamic-lr.png")

    # ════════════════ E. 최종 레이아웃 · 콘솔 정리 ════════════════
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(300)
    pg.click("#btnStart"); pg.wait_for_timeout(1200)
    layF = layout(pg)
    rep["checks"]["final_layout"] = layF
    chk("F-a. 최종 390×844: 겹침 0 · 가로 넘침 0", len(layF["overlaps"]) == 0 and not layF["bodyOverflowX"])
    chk("F-b. 콘솔/페이지 에러 0", len(errs) == 0 and len([x for x in logs if x.startswith("error")]) == 0, {"errs": errs[:5], "errLogs": [x for x in logs if x.startswith("error")][:5]})

    rep["console_logs"] = logs[:40]
    rep["page_errors"] = errs[:20]
    rep["fail_count"] = len(fails)
    rep["fails"] = fails
    with open(OUT + "/pw_report.json", "w", encoding="utf-8") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    for f_ in ("_n04_before.png", "_n04_after.png", "_n04_before_card.png", "_n04_after_card.png", "_grades_SRL.png"):
        try: os.remove(OUT + "/" + f_)
        except OSError: pass
    print(json.dumps({"assertions": len(rep["checks"]["assertions"]), "fails": fails, "page_errors": errs[:3], "console_errors": len([x for x in logs if x.startswith("error")])}, ensure_ascii=False))
    b.close()

raise SystemExit(1 if fails else 0)
