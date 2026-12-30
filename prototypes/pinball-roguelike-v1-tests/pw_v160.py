# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.6.0 — Playwright 헤드리스 실측 (390×844 + 390×712, 스크린샷 0장)
   · 콘솔/페이지 에러 0 · 가로 넘침 0
   · #perfHud d1.0 표시 · renderer.view.dpr 1.0 · 메인 캔버스 픽셀폭 = CSS폭 × 1.0 (devicePixelRatio 2여도 상한 1.0)
   · 플레이 하단 ACTIVE CHALLENGE 잘림 0 · 결과/런 요약 버튼 화면 안 수치 검증
   · 17종 카드 '트리거'/'이펙트' 라벨 33개 전부 lineCount === 1
   · minicards 17종 전부 drawEffect 에러 0 + 시점별 실제 픽셀 변화 확인 (인라인 픽셀 판독 — 스크린샷 저장 없음)
   · GAME 1 결과 → 이펙트 카드 선택 → 곧바로 GAME 2 (rewardFacility 화면 없음)
   · 시설 자동 성장 bloomUp: 범퍼 10회 → Lv.2 · bloomFlash>0 · 'BLOOM UP!' 팝업
   · 일시정지 화면 '시설 성장' 요약 (별꽃 범퍼/달빛 열매/탄성 덩굴) · 시설 캔버스 없음
"""
import json, os, re
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.6.0"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "console": {}, "pageerrors": {}}
fails = []


def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name)
        print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:500])


LAYOUT_PLAY_JS = """() => {
  const q = id => { const b = document.getElementById(id).getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width)}; };
  const card = document.getElementById('chCard');
  const cr = card.getBoundingClientRect();
  const items = [...card.querySelectorAll('.chItem')].filter(e => getComputedStyle(e).visibility !== 'hidden');
  const itemsInfo = items.map(e => { const b = e.getBoundingClientRect();
    const note = e.querySelector('.chNote'); const nb = note.getBoundingClientRect();
    return { id: e.id, top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), state: e.getAttribute('data-state'),
      name: e.querySelector('.chName').textContent, note: note.textContent, noteBottom: Math.round(nb.bottom), count: e.querySelector('.chCount').textContent }; });
  const chips = [...document.querySelectorAll('#effectChips .chip')].map(c => c.textContent);
  const vh = window.innerHeight, vw = window.innerWidth;
  const btnPause = document.getElementById('btnPause').getBoundingClientRect();
  const cv = document.getElementById('cv');
  const st = document.getElementById('stage').getBoundingClientRect();
  const R = PinballApp.renderer;
  return {
    vh, vw, hud: q('hud'), stage: q('stage'), bottomHud: q('bottomHud'),
    chCard: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), h: Math.round(cr.height), scrollH: card.scrollHeight, clientH: card.clientHeight },
    chBottomGap: Math.round(vh - cr.bottom),
    items: itemsInfo,
    itemsClipped: itemsInfo.some(it => it.bottom > Math.round(cr.bottom) - 1 || it.noteBottom > Math.round(cr.bottom) - 1),
    more: document.getElementById('chMore').textContent,
    chips,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    btnPause: { w: Math.round(btnPause.width), h: Math.round(btnPause.height) },
    phase: document.getElementById('app').getAttribute('data-phase'),
    perfHud: document.getElementById('perfHud').textContent,
    dpr: R.view.dpr, cvPx: [cv.width, cv.height], cvCss: [Math.round(st.width), Math.round(st.height)],
    gameTag: document.getElementById('gameNo').textContent + ' ' + document.getElementById('gameName').textContent,
    bloomFlash: { ...R.bloomFlash },
    bloomPopups: R.popups.filter(p => p.kind === 'bloom').map(p => p.text),
    growth: PinballApp.getRun().facilityGrowth ? JSON.parse(JSON.stringify(PinballApp.getRun().facilityGrowth)) : null
  };
}"""

CARDS_JS = """() => {
  const cards = [...document.querySelectorAll('#rewardEffectBody .card')];
  const out = cards.map(c => {
    const labels = [...c.querySelectorAll('.cardRow .lbl')].map(l => {
      const r = document.createRange(); r.selectNodeContents(l);
      const rects = [...r.getClientRects()];
      const cs = getComputedStyle(l);
      const b = l.getBoundingClientRect();
      return { text: l.textContent, lineCount: rects.length, h: Math.round(b.height), w: Math.round(b.width),
        scrollW: l.scrollWidth, clientW: l.clientWidth, whiteSpace: cs.whiteSpace, fontSize: cs.fontSize };
    });
    return { id: c.getAttribute('data-id'), showTrigger: c.getAttribute('data-show-trigger'), labels,
      text: c.textContent, name: c.querySelector('.cardName').textContent, trigRows: c.querySelectorAll('.trigRow').length, fxRows: c.querySelectorAll('.fxRow').length,
      canvas: !!c.querySelector('canvas.miniCv') };
  });
  return { count: cards.length, cards: out, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
}"""

MINICARDS_PIX_JS = """() => {
  const M = PinballMiniCards; M.stopAll();
  const ids = [...document.querySelectorAll('#rewardEffectBody .card')].map(c => c.getAttribute('data-id'));
  const out = {};
  for (const id of ids) {
    const cv = document.querySelector('#rewardEffectBody .card[data-id="' + id + '"] canvas.miniCv');
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    try {
      const snap = () => Array.from(ctx.getImageData(0, 0, W, H).data);
      M.drawEffect(ctx, id, 0.12); const a = snap();
      M.drawEffect(ctx, id, 0.62); const b = snap();
      M.drawEffect(ctx, id, 0.9); const c = snap();
      let diffAB = 0, diffBC = 0, nonBgA = 0, nonBgB = 0;
      for (let i = 0; i < a.length; i += 4) {
        const da = Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]);
        const db = Math.abs(b[i]-c[i]) + Math.abs(b[i+1]-c[i+1]) + Math.abs(b[i+2]-c[i+2]);
        if (da > 24) diffAB++;
        if (db > 24) diffBC++;
        if (a[i]+a[i+1]+a[i+2] > 60) nonBgA++;
        if (b[i]+b[i+1]+b[i+2] > 60) nonBgB++;
      }
      out[id] = { err: null, diffAB, diffBC, nonBgA, nonBgB, w: W, h: H };
    } catch (e) { out[id] = { err: String(e) }; }
  }
  return { ids, out, loopMs: M.LOOP_MS, maxDpr: M.MAX_DPR, scenes: Object.keys(M.SCENES || {}).length };
}"""


def screen_layout(pg, body_id, btn_id):
    return pg.evaluate(
        """([bodyId, btnId]) => {
      const q = id => { const el = document.getElementById(id); const b = el.getBoundingClientRect();
        return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right)}; };
      const body = document.getElementById(bodyId);
      const btn = document.getElementById(btnId);
      const bb = btn.getBoundingClientRect();
      const cv = body.querySelector('canvas.pieCv');
      const cvb = cv ? cv.getBoundingClientRect() : null;
      const legend = cv ? [...cv.parentNode.querySelectorAll('.pieLegend .row')].map(r => r.textContent) : [];
      const vals = cv ? [cv.getAttribute('data-base'), cv.getAttribute('data-effect'), cv.getAttribute('data-synergy')].map(Number) : null;
      const sc = document.querySelector('.ovFixed:not(.hidden) > .ovBody');
      return {
        vh: window.innerHeight, vw: window.innerWidth,
        scroll: sc ? { scrollH: sc.scrollHeight, clientH: sc.clientHeight } : { scrollH: 0, clientH: 0 },
        body: q(bodyId), btn: { top: Math.round(bb.top), bottom: Math.round(bb.bottom), h: Math.round(bb.height), text: btn.textContent },
        btnGap: Math.round(window.innerHeight - bb.bottom),
        pieCv: cvb ? { top: Math.round(cvb.top), bottom: Math.round(cvb.bottom), w: Math.round(cvb.width), h: Math.round(cvb.height) } : null,
        vals, legend,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        screen: [...document.querySelectorAll('.overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id)
      };
    }""", [body_id, btn_id])


def play_setup(pg):
    """시작 → R21/N05 보유 → 타깃 1 적중(R21 다음 차례: 타깃 2 진행)"""
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(300)
    pg.click("#btnStart")
    pg.wait_for_timeout(300)
    pg.evaluate("""() => {
      const r = PinballApp.getRun(), E = PinballApp.modules.E, C = PinballApp.modules.C;
      E.addEffect(r.effects, 'R21'); E.addEffect(r.effects, 'N05'); E.resetForGame(r);
      let pb = null; for (const b of r.world.balls) { const m = r.ballMeta[b.id]; if (m && !m.extra) pb = b; }
      const idx1 = r.world.table.targets.findIndex(t => (t.kind || 'target') !== 'boss' && t.num === 1);
      C.hitTarget(r, idx1, { ballId: pb.id });
    }""")
    pg.wait_for_timeout(350)


def score_setup(pg, hits=90):
    """N01 + S13 보유 → 범퍼 90회 실제 타격으로 base/effect/synergy 3원천 모두 생성"""
    pg.evaluate("""(hits) => {
      const r = PinballApp.getRun(), E = PinballApp.modules.E, C = PinballApp.modules.C;
      E.addEffect(r.effects, 'N01'); E.addEffect(r.effects, 'S13'); E.resetForGame(r);
      let pb = null; for (const b of r.world.balls) { const m = r.ballMeta[b.id]; if (m && !m.extra) pb = b; }
      for (let i = 0; i < hits; i++) { C.hitBumper(r, i % 3, { ballId: pb.id }); }
      return { score: r.score, src: r.scoreSrc };
    }""", hits)


with sync_playwright() as p:
    b = p.chromium.launch()

    for VH in (844, 712):
        tag = str(VH)
        vp = {"playing": None, "result": None, "summary": None, "cards": None, "order": None, "mini": None, "growth": None, "pause": None, "flow": None}
        rep["viewports"][tag] = vp
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))

        # ── A. 플레이 화면 (ACTIVE CHALLENGE 잘림 검사 · dpr 1.0) ──
        play_setup(pg)
        lay = pg.evaluate(LAYOUT_PLAY_JS)
        vp["playing"] = lay
        chk(f"{tag}-A1. 콘솔/페이지 에러 0 (플레이)", len(errs) == 0 and len([l for l in logs if l.startswith('error')]) == 0, {"errs": errs, "logs": logs})
        chk(f"{tag}-A2. 겹침 0 · 가로 넘침 0 (플레이)", lay["hud"]["bottom"] <= lay["stage"]["top"] and lay["stage"]["bottom"] <= lay["bottomHud"]["top"] and not lay["overflowX"], {"hud": lay["hud"], "stage": lay["stage"], "bottom": lay["bottomHud"], "overflowX": lay["overflowX"]})
        chk(f"{tag}-A3. 하단 ACTIVE CHALLENGE 2행 모두 카드·화면 안 (잘림 0 · itemsClipped false · scrollH<=clientH)",
            len(lay["items"]) == 2 and not lay["itemsClipped"] and lay["chCard"]["scrollH"] <= lay["chCard"]["clientH"] + 1 and lay["chCard"]["bottom"] <= VH - 4,
            {"chCard": lay["chCard"], "items": lay["items"], "chBottomGap": lay["chBottomGap"]})
        note2 = lay["items"][0]["note"] if lay["items"] else ""
        chk(f"{tag}-A4. 마지막 행 '다음 차례: 타깃 2' 문구 노출 + 행 bottom < 카드 bottom",
            note2 == "다음 차례: 타깃 2" and lay["items"][0]["bottom"] <= lay["chCard"]["bottom"] - 2 and lay["items"][0]["noteBottom"] <= lay["chCard"]["bottom"] - 1,
            {"note": note2, "item0": lay["items"][0], "chCard": lay["chCard"]})
        chk(f"{tag}-A5. 상단 HUD 컴팩트 (~94px 이하) · #chCard 78px · 하단 여유 ≥ 4px",
            lay["hud"]["h"] <= 94 and lay["chCard"]["h"] == 78 and lay["chBottomGap"] >= 4, {"hudH": lay["hud"]["h"], "chH": lay["chCard"]["h"], "gap": lay["chBottomGap"]})
        chk(f"{tag}-A6. #perfHud 우측 끝 'd1.0' 표시 · renderer.view.dpr 1.0 · 메인 캔버스 픽셀폭 = CSS폭×1.0 (devicePixelRatio 2 상한 1.0)",
            lay["perfHud"].endswith("d1.0") and lay["dpr"] == 1.0 and lay["cvPx"][0] == lay["cvCss"][0] and abs(lay["cvPx"][1] - lay["cvCss"][1]) <= 1,
            {"perfHud": lay["perfHud"], "dpr": lay["dpr"], "cvPx": lay["cvPx"], "cvCss": lay["cvCss"]})
        chk(f"{tag}-A7. HUD 스테이지 표시 'GAME 1 잠든 정원 · 일반전'",
            lay["gameTag"] == "GAME 1 잠든 정원 · 일반전", {"gameTag": lay["gameTag"]})

        # ── B. 보유 4개 순서 고정 ──
        order = pg.evaluate("""() => {
          const r = PinballApp.getRun(), E = PinballApp.modules.E;
          E.addEffect(r.effects, 'N01'); E.addEffect(r.effects, 'S13'); E.resetForGame(r);
          return r.effects.owned.slice();
        }""")
        pg.wait_for_timeout(350)
        snap1 = pg.evaluate(LAYOUT_PLAY_JS)
        pg.evaluate("""() => {
          const r = PinballApp.getRun(), C = PinballApp.modules.C;
          let pb = null; for (const b of r.world.balls) { const m = r.ballMeta[b.id]; if (m && !m.extra) pb = b; }
          const ti = r.world.table.targets;
          for (let i = 0; i < ti.length && i < 3; i++) C.hitTarget(r, i, { ballId: pb.id });
          C.hitBumper(r, 0, { ballId: pb.id }); C.hitBumper(r, 1, { ballId: pb.id }); C.hitBumper(r, 2, { ballId: pb.id });
        }""")
        pg.wait_for_timeout(450)
        snap2 = pg.evaluate(LAYOUT_PLAY_JS)
        pg.evaluate("""() => {
          const r = PinballApp.getRun(), C = PinballApp.modules.C;
          let pb = null; for (const b of r.world.balls) { const m = r.ballMeta[b.id]; if (m && !m.extra) pb = b; }
          C.hitBumper(r, 0, { ballId: pb.id });
        }""")
        pg.wait_for_timeout(350)
        snap3 = pg.evaluate(LAYOUT_PLAY_JS)
        vp["order"] = {"owned": order, "chips": [snap1["chips"], snap2["chips"], snap3["chips"]],
                       "items": [[it["name"] for it in snap1["items"]], [it["name"] for it in snap2["items"]], [it["name"] for it in snap3["items"]]],
                       "more": [snap1["more"], snap2["more"], snap3["more"]]}
        chk(f"{tag}-B1. 보유 4개 [R21, N05, N01, S13]: 상태 변화 후에도 칩 순서 고정 (새 이름 순서 동일)",
            order == ["R21", "N05", "N01", "S13"] and len(snap1["chips"]) == 4 and snap1["chips"] == snap2["chips"] == snap3["chips"],
            {"owned": order, "chips1": snap1["chips"], "chips2": snap2["chips"], "chips3": snap3["chips"]})
        chk(f"{tag}-B2. ACTIVE CHALLENGE 앞 2행 = owned[0..1] 고정 [별열매 잭팟, 꽃잎 콤보] · more '+ 2개 진행 중' 유지",
            len(snap1["items"]) == 2 and [it["name"] for it in snap1["items"]] == [it["name"] for it in snap2["items"]] == [it["name"] for it in snap3["items"]]
            and [it["name"] for it in snap1["items"]] == ["별열매 잭팟", "꽃잎 콤보"] and snap1["more"] == "+ 2개 진행 중" and snap2["more"] == "+ 2개 진행 중",
            {"names1": [it["name"] for it in snap1["items"]], "names2": [it["name"] for it in snap2["items"]], "names3": [it["name"] for it in snap3["items"]], "more": snap1["more"]})
        chk(f"{tag}-B3. 새 이름 칩: [별열매 잭팟, 꽃잎 콤보, 별꽃 리듬, 꽃가루 파동] (옛 이름 0)",
            snap1["chips"] == ["별열매 잭팟", "꽃잎 콤보", "별꽃 리듬", "꽃가루 파동"], {"chips": snap1["chips"]})

        # ── B2. 시설 자동 성장 실측: 범퍼 10회 → Lv.2 · bloomUp 플래시 · BLOOM UP! 팝업 ──
        growth = pg.evaluate("""() => {
          const r = PinballApp.getRun(), C = PinballApp.modules.C;
          const b = r.facilityGrowth;
          const g0 = JSON.parse(JSON.stringify(b));
          // 새 런 상태로 초기화 후 10회
          PinballApp.modules.G.startRun(r); r.effects.owned = []; r.effects.ownedSet = {}; r.effects.buf = {}; PinballApp.modules.E.resetForGame(r);
          let pb = null; for (const x of r.world.balls) { const m = r.ballMeta[x.id]; if (m && !m.extra) pb = x; }
          // resetForGame 이 buf 를 새로 만들었으므로 안전
          for (let i = 0; i < 9; i++) C.hitBumper(r, i % 3, { ballId: pb.id });
          const before = JSON.parse(JSON.stringify(r.facilityGrowth));
          C.hitBumper(r, 0, { ballId: pb.id });
          const after = JSON.parse(JSON.stringify(r.facilityGrowth));
          return { g0, before, after, flashes: r.flashes.filter(f => f.kind === 'bloomUp').map(f => ({ facility: f.facility, lv: f.lv, hits: f.hits })) };
        }""")
        pg.wait_for_timeout(120)
        lay2 = pg.evaluate(LAYOUT_PLAY_JS)
        growth_live = {"eval": growth, "flash": lay2["bloomFlash"], "popups": lay2["bloomPopups"], "growth": lay2["growth"]}
        vp["growth"] = growth_live
        chk(f"{tag}-B4. 시설 자동 성장: 범퍼 9회 Lv.1 → 10회째 Lv.2 · bloomUp 플래시(범퍼·lv2·hits10) · 렌더러 bloomFlash.bumper>0 · 'BLOOM UP!' 팝업",
            growth["before"]["bumper"]["hits"] == 9 and growth["before"]["bumper"]["lv"] == 1 and growth["after"]["bumper"]["hits"] == 10 and growth["after"]["bumper"]["lv"] == 2 and
            len(growth["flashes"]) == 1 and growth["flashes"][0]["facility"] == "bumper" and growth["flashes"][0]["lv"] == 2 and
            lay2["bloomFlash"]["bumper"] > 0 and "BLOOM UP!" in lay2["bloomPopups"], growth_live)

        # ── C. 17종 카드 라벨 lineCount 검사 + 미니 캔버스 17종 픽셀 ──
        pg.evaluate("""() => {
          const r = PinballApp.getRun(), E = PinballApp.modules.E;
          r.phase = 'rewardEffect'; r.rewardMode = 'normal'; r.rewardChoices = E.EFFECTS.map(d => d.id);
        }""")
        pg.wait_for_timeout(300)
        cards = pg.evaluate(CARDS_JS)
        vp["cards"] = {"count": cards["count"], "overflowX": cards["overflowX"]}
        allLabels = [l for c in cards["cards"] for l in c["labels"]]
        badLine = [{"id": c["id"], "labels": c["labels"]} for c in cards["cards"] if any(l["lineCount"] != 1 for l in c["labels"])]
        badText = [l for l in allLabels if l["text"] not in ("트리거", "이펙트")]
        badOverflow = [{"id": c["id"], "l": l} for c in cards["cards"] for l in c["labels"] if l["scrollW"] > l["clientW"] + 1 or l["whiteSpace"] != "nowrap"]
        s16 = [c for c in cards["cards"] if c["id"] == "S16"][0]
        l27c = [c for c in cards["cards"] if c["id"] == "L27"][0]
        names_now = {c["id"]: c["name"] for c in cards["cards"]}
        vp["cards"].update({
            "totalLabels": len(allLabels), "trigCount": sum(1 for l in allLabels if l["text"] == "트리거"), "fxCount": sum(1 for l in allLabels if l["text"] == "이펙트"),
            "badLine": badLine, "badText": badText, "badOverflow": badOverflow,
            "labelWidths": sorted(set(l["w"] for l in allLabels)), "lineCounts": sorted(set(l["lineCount"] for l in allLabels)),
            "s16": {"labels": [l["text"] for l in s16["labels"]], "trigRows": s16["trigRows"], "fxRows": s16["fxRows"]},
            "names": names_now, "l27Text": l27c["text"][:240]
        })
        chk(f"{tag}-C1. 17종 카드 렌더 · 라벨 총 33개(트리거 16 + 이펙트 17) · 전부 lineCount === 1",
            cards["count"] == 17 and len(allLabels) == 33 and sum(1 for l in allLabels if l["text"] == "트리거") == 16 and sum(1 for l in allLabels if l["text"] == "이펙트") == 17 and len(badLine) == 0,
            {"count": cards["count"], "totalLabels": len(allLabels), "badLine": badLine, "lineCounts": sorted(set(l["lineCount"] for l in allLabels))})
        chk(f"{tag}-C2. 라벨 문구 '트리거'/'이펙트'만 · nowrap · 고정 폭 38px · 텍스트 넘침 0",
            len(badText) == 0 and len(badOverflow) == 0 and sorted(set(l["w"] for l in allLabels)) == [38], {"badText": badText[:2], "badOverflow": badOverflow[:2], "widths": sorted(set(l["w"] for l in allLabels))})
        nonConform = [{"id": c["id"], "trig": c["trigRows"], "fx": c["fxRows"], "labels": [l["text"] for l in c["labels"]]} for c in cards["cards"]
                      if not (c["trigRows"] == (0 if c["id"] == "S16" else 1) and c["fxRows"] == 1)]
        chk(f"{tag}-C3. S16(자동 발동형, showTrigger:false)는 트리거 행 숨김 · 이펙트만 / 나머지 16종은 트리거+이펙트 2행",
            [l["text"] for l in s16["labels"]] == ["이펙트"] and s16["trigRows"] == 0 and s16["fxRows"] == 1 and len(nonConform) == 0,
            {"s16": vp["cards"]["s16"], "nonConform": nonConform})
        want_names = {"N01": "별꽃 리듬", "N02": "달빛 예열", "N03": "꽃잎 날개", "N04": "뿌리의 가호", "N05": "꽃잎 콤보", "N06": "달빛 정적", "N08": "별씨앗 수집",
                      "S11": "쌍둥이 별씨앗", "S13": "꽃가루 파동", "S14": "수호 꽃받침", "S16": "마지막 꽃잎", "S17": "황금 열매 표식",
                      "R19": "삼중 별씨앗", "R20": "꽃가루 폭풍", "R21": "별열매 잭팟", "L26": "별빛 순환", "L27": "프리즘 개화"}
        noTteojim = all(not re.search(r"터짐|터지|터질|터진|터뜨", c["text"]) for c in cards["cards"])
        chk(f"{tag}-C4. 17종 카드 이름 전부 새 STARFALL GARDEN 이름 · '터짐' 0 · L27 '추가 득점' + '보스 약점이면 HP −2'",
            names_now == want_names and noTteojim and "추가 득점" in l27c["text"] and "HP −2" in l27c["text"], {"names": names_now})

        mini = pg.evaluate(MINICARDS_PIX_JS)
        vp["mini"] = mini
        badMini = {k: v for k, v in mini["out"].items() if v.get("err") or v.get("diffAB", 0) < 20 or v.get("diffBC", 0) < 10 or v.get("nonBgA", 0) < 150 or v.get("nonBgB", 0) < 150}
        chk(f"{tag}-C5. minicards 17종 전부 drawEffect 에러 0 · 실제 캔버스 픽셀 변화(0.12→0.62→0.9) · LOOP_MS 2100 · SCENES 17 · 캔버스 138×108(dpr 1.5)",
            len(mini["ids"]) == 17 and len(badMini) == 0 and mini["loopMs"] == 2100 and mini["scenes"] == 17 and
            all(v["w"] == 138 and v["h"] == 108 for v in mini["out"].values() if not v.get("err")),
            {"bad": badMini, "loopMs": mini["loopMs"], "scenes": mini["scenes"]})
        chk(f"{tag}-C6. 카드 화면 가로 넘침 0", not cards["overflowX"], {"overflowX": cards["overflowX"]})

        end_errs = list(errs); end_logs = list(logs)
        rep["console"][f"pageA_{tag}"] = end_logs; rep["pageerrors"][f"pageA_{tag}"] = end_errs
        chk(f"{tag}-C7. 페이지 A 콘솔 error 0 · 페이지 에러 0", len(end_errs) == 0 and len([l for l in end_logs if l.startswith('error')]) == 0, {"errs": end_errs, "logs": end_logs})
        ctx.close()

        # ── D. 결과 화면(클리어) → 이펙트 카드 선택 → 곧바로 GAME 2 (rewardFacility 없음) + 일시정지 시설 성장 요약 ──
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
        pg.click("#btnStart"); pg.wait_for_timeout(250)
        score_setup(pg, 90)
        pg.wait_for_timeout(400)
        state = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, score: r.score, src: r.lastResult && r.lastResult.scoreSrc, cleared: r.lastResult && r.lastResult.cleared, label: r.lastResult && r.lastResult.label, growth: JSON.parse(JSON.stringify(r.facilityGrowth)) }; }")
        res_lay = screen_layout(pg, "resultBody", "btnResultNext")
        vp["result"] = {"state": state, **res_lay}
        summ = res_lay["vals"] or [0, 0, 0]
        chk(f"{tag}-D1. GAME1 클리어 → 결과 화면(result) · 제목 'GAME 1 · 잠든 정원 — 클리어!' · base/effect/synergy 3원천 > 0 · bumper Lv.3",
            state["phase"] == "result" and state["cleared"] is True and state["label"] == "GAME 1 · 잠든 정원" and summ[0] > 0 and summ[1] > 0 and summ[2] > 0 and state["growth"]["bumper"]["lv"] == 3,
            state)
        chk(f"{tag}-D2. 결과 화면 본문 스크롤 0 · 하단 버튼('다음: 이펙트 카드 선택') 화면 안 (bottom<=H-4, gap>=4, 높이>=44)",
            res_lay["scroll"]["scrollH"] <= res_lay["scroll"]["clientH"] + 1 and res_lay["btn"]["bottom"] <= VH - 4 and res_lay["btnGap"] >= 4 and res_lay["btn"]["h"] >= 44 and res_lay["btn"]["top"] >= 0 and res_lay["btn"]["text"] == "다음: 이펙트 카드 선택",
            {"scroll": res_lay["scroll"], "btn": res_lay["btn"], "gap": res_lay["btnGap"]})
        chk(f"{tag}-D3. 도넛 캔버스 화면 안 · 합계 = base+effect+synergy = 획득 점수 · 가로 넘침 0",
            res_lay["pieCv"]["top"] >= 0 and res_lay["pieCv"]["bottom"] <= VH and not res_lay["overflowX"] and sum(summ) == state["score"] and res_lay["legend"][-1] == "합계" + "{:,}".format(sum(summ)),
            {"pieCv": res_lay["pieCv"], "legend": res_lay["legend"], "sum": sum(summ), "score": state["score"]})

        # 결과 → 이펙트 보상 → 첫 카드 선택 → 곧바로 GAME 2 (시설 보상 화면 없음)
        pg.click("#btnResultNext"); pg.wait_for_timeout(300)
        rew = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, screen: [...document.querySelectorAll('.overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id), cards: document.querySelectorAll('#rewardEffectBody .card').length, facilityScreenExists: !!document.getElementById('screenRewardFacility') }; }")
        pg.click("#rewardEffectBody .card"); pg.wait_for_timeout(450)
        flow = pg.evaluate("""() => { const r = PinballApp.getRun(); const lay = {
            phase: r.phase, gameIndex: r.gameIndex, stageKind: r.stageKind, owned: r.effects.owned.slice(),
            growth: JSON.parse(JSON.stringify(r.facilityGrowth)),
            screen: [...document.querySelectorAll('.overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id),
            hasChooseFacility: typeof PinballApp.modules.G.chooseFacility !== 'undefined',
            gameTag: document.getElementById('gameNo').textContent + ' ' + document.getElementById('gameName').textContent,
            chips: [...document.querySelectorAll('#effectChips .chip')].map(c => c.textContent)
          }; return lay; }""")
        vp["flow"] = {"reward": rew, "after": flow}
        chk(f"{tag}-D4. 결과 → '다음: 이펙트 카드 선택' → 이펙트 3장 → 첫 카드 선택 → 곧바로 GAME 2 달빛 정원(playing) · 시설 보상 화면 DOM/단계 없음 · 성장 유지(Lv.3)",
            rew["phase"] == "rewardEffect" and rew["cards"] == 3 and rew["facilityScreenExists"] is False and
            flow["phase"] == "playing" and flow["gameIndex"] == 2 and flow["stageKind"] == "elite" and flow["hasChooseFacility"] is False and
            flow["gameTag"] == "GAME 2 달빛 정원 · 정예전" and flow["growth"]["bumper"]["lv"] == 3 and flow["owned"][:2] == ["N01", "S13"] and len(flow["owned"]) == 3,
            vp["flow"])

        # 일시정지: 시설 성장 요약 (별꽃 범퍼/달빛 열매/탄성 덩굴) · 시설 캔버스 없음
        pg.evaluate("() => PinballApp.pause()")
        pg.wait_for_timeout(250)
        pause = pg.evaluate("""() => {
          const body = document.getElementById('pauseBody');
          const rows = [...body.querySelectorAll('.listBox .row')].map(r => r.textContent);
          const facCv = body.querySelectorAll('canvas[data-kind=\"facility\"]').length;
          const effCv = body.querySelectorAll('canvas[data-kind=\"effect\"]').length;
          return { visible: !document.getElementById('screenPause').classList.contains('hidden'), text: body.textContent.slice(0, 260), rows, facCv, effCv, hasSection: /시설 성장/.test(body.textContent) };
        }""")
        vp["pause"] = pause
        chk(f"{tag}-D5. 일시정지 '시설 성장' 요약: 별꽃 범퍼·달빛 열매·탄성 덩굴 3행(Lv·×배율·다음 기준) · 효과 미니 캔버스 3개 · 시설 캔버스 0",
            pause["visible"] and pause["hasSection"] and len(pause["rows"]) == 3 and
            all(any(n in r for r in pause["rows"]) for n in ("별꽃 범퍼", "달빛 열매", "탄성 덩굴")) and
            any("Lv.3 ×1.4" in r for r in pause["rows"]) and any("7/15회" in r or "0/7회" in r for r in pause["rows"] if "탄성" in r) and
            pause["effCv"] == 3 and pause["facCv"] == 0, pause)
        pg.evaluate("() => PinballApp.resume()")
        pg.wait_for_timeout(150)
        chk(f"{tag}-D6. 페이지 B 콘솔/페이지 에러 0", len(errs) == 0 and len([l for l in logs if l.startswith('error')]) == 0, {"errs": errs, "logs": logs})
        rep["console"][f"pageB_{tag}"] = logs; rep["pageerrors"][f"pageB_{tag}"] = errs
        ctx.close()

        # ── E. 런 요약 화면 (실패 경로 → 요약) ──
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
        pg.click("#btnStart"); pg.wait_for_timeout(250)
        score_setup(pg, 22)
        pg.evaluate("() => { const r = PinballApp.getRun(); r.world.balls.length = 0; r.ballsLeft = 0; }")
        pg.wait_for_timeout(350)
        mid = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, cleared: r.lastResult && r.lastResult.cleared, score: r.score }; }")
        fail_res_lay = screen_layout(pg, "resultBody", "btnResultNext")
        vp["failResult"] = fail_res_lay
        chk(f"{tag}-E0. 실패 결과 화면: 버튼 '런 요약 보기' 화면 안 (bottom<=H-4, gap>=4) · 본문 스크롤 0",
            fail_res_lay["btn"]["text"] == "런 요약 보기" and fail_res_lay["btn"]["bottom"] <= VH - 4 and fail_res_lay["btnGap"] >= 4 and fail_res_lay["scroll"]["scrollH"] <= fail_res_lay["scroll"]["clientH"] + 1,
            {"btn": fail_res_lay["btn"], "gap": fail_res_lay["btnGap"], "scroll": fail_res_lay["scroll"]})
        pg.click("#btnResultNext")
        pg.wait_for_timeout(350)
        sum_lay = screen_layout(pg, "summaryBody", "btnNewGame")
        sstate = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, victory: r.victory, total: r.totalScore, runSrc: r.runScoreSrc, games: r.gameLog.length }; }")
        vp["summary"] = {"state": sstate, "mid": mid, **sum_lay}
        sv = sum_lay["vals"] or [0, 0, 0]
        chk(f"{tag}-E1. 실패 → 결과 → '런 요약 보기' → 런 요약(summary) · runScoreSrc 3원천 > 0",
            mid["phase"] == "result" and mid["cleared"] is False and sstate["phase"] == "summary" and sstate["victory"] is False and sv[0] > 0 and sv[1] > 0 and sv[2] > 0, {"mid": mid, "sstate": sstate})
        chk(f"{tag}-E2. 런 요약 본문 스크롤 0 · '새 게임' 버튼 화면 안 (bottom<=H-4, gap>=4, 높이>=44) · 가로 넘침 0 · 에러 0",
            sum_lay["scroll"]["scrollH"] <= sum_lay["scroll"]["clientH"] + 1 and sum_lay["btn"]["bottom"] <= VH - 4 and sum_lay["btnGap"] >= 4 and sum_lay["btn"]["h"] >= 44 and
            sum_lay["btn"]["text"] == "새 게임" and not sum_lay["overflowX"] and len(errs) == 0 and len([l for l in logs if l.startswith('error')]) == 0,
            {"scroll": sum_lay["scroll"], "btn": sum_lay["btn"], "gap": sum_lay["btnGap"], "errs": errs})
        rep["console"][f"pageC_{tag}"] = logs; rep["pageerrors"][f"pageC_{tag}"] = errs
        ctx.close()

    b.close()

rep["fails"] = fails
rep["total"] = len(rep["checks"])
rep["failed"] = len(fails)
with open(OUT + "/pw_report.json", "w", encoding="utf-8") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("v1.6.0 Playwright assertions:", rep["total"], "fail:", rep["failed"])
if fails:
    print("FAILED:", fails)
