# -*- coding: utf-8 -*-
"""핀볼 로그라이크 v1.5.2 — Playwright 헤드리스 실측 (390×844 + 390×712, 스크린샷 없음)
   · 콘솔/페이지 에러 0 · 가로 넘침 0
   · boundingBox() 기반 플레이 하단 ACTIVE CHALLENGE 잘림 0 (마지막 행 '다음 차례: 타깃 2' 포함)
   · 결과/런 요약: 도넛 원그래프 + 하단 버튼(boundingBox) 화면 안 · 본문 스크롤 0
   · 17종 카드 '트리거'/'이펙트' 라벨 lineCount === 1 전수 (Range.getClientRects)
   · 보유 4개 상태 변화 후 칩·ACTIVE CHALLENGE 순서 고정(owned) · more 표기
   · L27 미니 캔버스 교정(트리거 박자/이펙트 박자 실제 픽셀 렌더)
"""
import json, os, re
from playwright.sync_api import sync_playwright

URL = "file:///workspace/repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html"
OUT = "/workspace/tmp/pinball-v1.5.2"
os.makedirs(OUT, exist_ok=True)
rep = {"viewports": {}, "checks": [], "console": {}, "pageerrors": {}}
fails = []


def chk(name, cond, detail=None):
    rep["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        fails.append(name)
        print("  ✗ FAIL", name, json.dumps(detail, ensure_ascii=False)[:400])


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
    fonts: { name: getComputedStyle(document.querySelector('.chName')).fontSize, time: getComputedStyle(document.querySelector('.chTime')).fontSize, bar: getComputedStyle(document.querySelector('.chBarOuter')).height }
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
      text: c.textContent, trigRows: c.querySelectorAll('.trigRow').length, fxRows: c.querySelectorAll('.fxRow').length,
      canvas: !!c.querySelector('canvas.miniCv') };
  });
  return { count: cards.length, cards: out, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
}"""

SCREEN_JS = """() => {
  const q = id => { const el = document.getElementById(id); if (!el) return null; const b = el.getBoundingClientRect();
    return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right), visible: b.width > 0 && b.height > 0 && getComputedStyle(el).display !== 'none'}; };
  const bodyId = arguments0;
  return null;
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
      let pix = null;
      if (cv) {
        const g = cv.getContext('2d'); const W = cv.width, H = cv.height;
        const d = g.getImageData(0, 0, W, H).data;
        let base = 0, eff = 0, syn = 0, track = 0, total = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gg = d[i+1], b = d[i+2], a = d[i+3];
          if (a < 100) continue;
          total++;
          if (Math.abs(r-56) < 30 && Math.abs(gg-189) < 30 && Math.abs(b-248) < 30) base++;
          else if (Math.abs(r-251) < 30 && Math.abs(gg-191) < 30 && Math.abs(b-36) < 35) eff++;
          else if (Math.abs(r-45) < 30 && Math.abs(gg-212) < 30 && Math.abs(b-191) < 30) syn++;
          else if (Math.abs(r-148) < 45 && Math.abs(gg-163) < 45 && Math.abs(b-184) < 45) track++;
        }
        pix = { w: W, h: H, total, base, eff, syn, track };
      }
      return {
        vh: window.innerHeight, vw: window.innerWidth,
        scroll: { scrollH: document.querySelector('.ovFixed:not(.hidden) > .ovBody') ? document.querySelector('.ovFixed:not(.hidden) > .ovBody').scrollHeight : null, clientH: document.querySelector('.ovFixed:not(.hidden) > .ovBody') ? document.querySelector('.ovFixed:not(.hidden) > .ovBody').clientHeight : null },
        body: q(bodyId), btn: { top: Math.round(bb.top), bottom: Math.round(bb.bottom), h: Math.round(bb.height), text: btn.textContent },
        btnGap: Math.round(window.innerHeight - bb.bottom),
        pieCv: cvb ? { top: Math.round(cvb.top), bottom: Math.round(cvb.bottom), w: Math.round(cvb.width), h: Math.round(cvb.height) } : null,
        vals, legend, pix,
        runner: document.getElementById('resultSub') ? document.getElementById('resultSub').textContent : '',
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
        vp = {"playing": None, "result": None, "summary": None, "cards": None, "order": None, "l27": None}
        rep["viewports"][tag] = vp
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))

        # ── A. 플레이 화면 (ACTIVE CHALLENGE 잘림 검사) ──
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
        chk(f"{tag}-A5. 상단 HUD 컴팩트 (~90px 이하) · #chCard 78px · 하단 여유 ≥ 4px",
            lay["hud"]["h"] <= 94 and lay["chCard"]["h"] == 78 and lay["chBottomGap"] >= 4, {"hudH": lay["hud"]["h"], "chH": lay["chCard"]["h"], "gap": lay["chBottomGap"]})

        # ── B. 보유 4개 순서 고정 (05) ──
        order = pg.evaluate("""() => {
          const r = PinballApp.getRun(), E = PinballApp.modules.E, C = PinballApp.modules.C;
          E.addEffect(r.effects, 'N01'); E.addEffect(r.effects, 'S13'); E.resetForGame(r);
          return r.effects.owned.slice();
        }""")
        pg.wait_for_timeout(350)
        snap1 = pg.evaluate(LAYOUT_PLAY_JS)
        # 상태 변화: 타깃 1·2·3 + 범퍼 A·B·C (N05/S13/N01 progress·발동)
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
        chk(f"{tag}-B1. 보유 4개 [R21, N05, N01, S13]: 상태 변화 후에도 칩 순서 고정 (한글 이름 순서 동일)",
            order == ["R21", "N05", "N01", "S13"] and len(snap1["chips"]) == 4 and snap1["chips"] == snap2["chips"] == snap3["chips"],
            {"owned": order, "chips1": snap1["chips"], "chips2": snap2["chips"], "chips3": snap3["chips"]})
        chk(f"{tag}-B2. ACTIVE CHALLENGE 앞 2행 = owned[0..1] 고정 · more '+ 2개 진행 중' 유지",
            len(snap1["items"]) == 2 and [it["name"] for it in snap1["items"]] == [it["name"] for it in snap2["items"]] == [it["name"] for it in snap3["items"]]
            and [it["name"] for it in snap1["items"]] == ["잭팟 릴레이", "콤보 체인지"] and snap1["more"] == "+ 2개 진행 중" and snap2["more"] == "+ 2개 진행 중",
            {"names1": [it["name"] for it in snap1["items"]], "names2": [it["name"] for it in snap2["items"]], "names3": [it["name"] for it in snap3["items"]], "more": snap1["more"]})
        vp["order"] = {"owned": order, "chips": [snap1["chips"], snap2["chips"], snap3["chips"]], "items": [[it["name"] for it in snap1["items"]], [it["name"] for it in snap2["items"]], [it["name"] for it in snap3["items"]]], "more": [snap1["more"], snap2["more"], snap3["more"]]}

        # ── C. 17종 카드 라벨 lineCount 검사 ──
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
        vp["cards"].update({
            "totalLabels": len(allLabels), "trigCount": sum(1 for l in allLabels if l["text"] == "트리거"), "fxCount": sum(1 for l in allLabels if l["text"] == "이펙트"),
            "badLine": badLine, "badText": badText, "badOverflow": badOverflow,
            "labelWidths": sorted(set(l["w"] for l in allLabels)), "lineCounts": sorted(set(l["lineCount"] for l in allLabels)),
            "s16": {"labels": [l["text"] for l in s16["labels"]], "trigRows": s16["trigRows"], "fxRows": s16["fxRows"]},
            "l27Text": l27c["text"][:240]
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
        noTteojim = all(not re.search(r"터짐|터지|터질|터진|터뜨", c["text"]) for c in cards["cards"])
        chk(f"{tag}-C4. 17종 카드 문구 '터짐' 표현 0 · L27 카드 '추가 득점' + '보스 약점이면 HP −2'",
            noTteojim and "추가 득점" in l27c["text"] and "HP −2" in l27c["text"], {"l27": l27c["text"][:200]})
        # L27 미니 캔버스 실제 픽셀 렌더 (트리거 박자 → 이펙트 박자)
        l27pix = pg.evaluate("""() => {
          const cv = document.querySelector('#rewardEffectBody .card[data-id="L27"] canvas.miniCv');
          const M = PinballMiniCards; M.stopAll();
          const ctx = cv.getContext('2d');
          const count = () => { const W = cv.width, H = cv.height; const d = ctx.getImageData(0, 0, W, H).data; let n = 0, yellow = 0;
            for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i+1], b = d[i+2], a = d[i+3];
              if (a < 40) continue; if (r > 40 || g > 40 || b > 40) n++;
              if (r > 200 && g > 170 && b < 120) yellow++; }
            return { n, yellow }; };
          M.drawTriggerBeat(ctx, 'L27', 0.5); const trig = count();
          M.drawEffect(ctx, 'L27', 0.65); const fx = count();
          M.drawEffect(ctx, 'L27', 0.85); const fx2 = count();
          return { trig, fx, fx2, loop: M.LOOPS.L27, dpr: M.getDpr(), cv: [cv.width, cv.height] };
        }""")
        vp["l27"] = l27pix
        chk(f"{tag}-C5. L27 미니 캔버스: 트리거 박자·이펙트 박자 모두 픽셀 렌더(n>150) · 이펙트 박자(p=0.85)에 노란 꽃 연결선 픽셀(yellow>0) · LOOPS.L27 showTrigger true",
            l27pix["trig"]["n"] > 150 and l27pix["fx"]["n"] > 150 and l27pix["fx2"]["yellow"] > 0 and l27pix["loop"]["showTrigger"] is True and l27pix["loop"]["trigger"] and l27pix["loop"]["effect"],
            l27pix)
        chk(f"{tag}-C6. 카드 화면 가로 넘침 0", not cards["overflowX"], {"scrollW": cards.get("scrollW"), "overflowX": cards["overflowX"]})

        end_errs = list(errs); end_logs = list(logs)
        rep["console"][f"pageA_{tag}"] = end_logs; rep["pageerrors"][f"pageA_{tag}"] = end_errs
        chk(f"{tag}-C7. 페이지 A 콘솔 error 0 · 페이지 에러 0", len(end_errs) == 0 and len([l for l in end_logs if l.startswith('error')]) == 0, {"errs": end_errs, "logs": end_logs})
        ctx.close()

        # ── D. 결과 화면 (클리어) — 도넛 + 버튼 잘림 ──
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
        pg.click("#btnStart"); pg.wait_for_timeout(250)
        score_setup(pg, 90)
        pg.wait_for_timeout(400)
        state = pg.evaluate("() => { const r = PinballApp.getRun(); return { phase: r.phase, score: r.score, src: r.lastResult && r.lastResult.scoreSrc, cleared: r.lastResult && r.lastResult.cleared }; }")
        res_lay = screen_layout(pg, "resultBody", "btnResultNext")
        vp["result"] = {"state": state, **res_lay}
        summ = res_lay["vals"] or [0, 0, 0]
        chk(f"{tag}-D1. GAME1 클리어 → 결과 화면(result) · base/effect/synergy 3원천 모두 > 0",
            state["phase"] == "result" and state["cleared"] is True and summ[0] > 0 and summ[1] > 0 and summ[2] > 0, state)
        chk(f"{tag}-D2. 점수 구성 도넛: 3색(base/effect/synergy) 픽셀 모두 존재 · 96×96 CSS 캔버스",
            res_lay["pix"] and res_lay["pix"]["base"] > 100 and res_lay["pix"]["eff"] > 30 and res_lay["pix"]["syn"] > 10 and res_lay["pieCv"]["w"] == 96 and res_lay["pieCv"]["h"] == 96,
            {"pix": res_lay["pix"], "pieCv": res_lay["pieCv"]})
        total_from_legend = res_lay["legend"][-1] if res_lay["legend"] else ""
        want_total = "{:,}".format(sum(summ))
        chk(f"{tag}-D3. 원그래프 합계 = base+effect+synergy = 획득 점수 · 범례에 항목별 수치+합계 병기",
            sum(summ) == state["score"] and total_from_legend == "합계" + want_total and len(res_lay["legend"]) == 4, {"sum": sum(summ), "score": state["score"], "legend": res_lay["legend"]})
        chk(f"{tag}-D4. 결과 화면 본문 스크롤 0 (scrollH<=clientH) · 하단 버튼('다음: 이펙트 카드 선택') 화면 안 (bottom<=H-4, gap>=4, 높이>=44)",
            res_lay["scroll"]["scrollH"] <= res_lay["scroll"]["clientH"] + 1 and res_lay["btn"]["bottom"] <= VH - 4 and res_lay["btnGap"] >= 4 and res_lay["btn"]["h"] >= 44 and res_lay["btn"]["top"] >= 0 and res_lay["btn"]["text"] in ("런 요약 보기", "다음: 이펙트 카드 선택"),
            {"scroll": res_lay["scroll"], "btn": res_lay["btn"], "gap": res_lay["btnGap"]})
        chk(f"{tag}-D5. 도넛 캔버스 화면 안 · 가로 넘침 0",
            res_lay["pieCv"]["top"] >= 0 and res_lay["pieCv"]["bottom"] <= VH and not res_lay["overflowX"], {"pieCv": res_lay["pieCv"], "overflowX": res_lay["overflowX"]})
        chk(f"{tag}-D6. 페이지 B 콘솔/페이지 에러 0", len(errs) == 0 and len([l for l in logs if l.startswith('error')]) == 0, {"errs": errs, "logs": logs})
        rep["console"][f"pageB_{tag}"] = logs; rep["pageerrors"][f"pageB_{tag}"] = errs
        ctx.close()

        # ── E. 런 요약 화면 (실패 경로 → 요약) — 도넛 + 새 게임 버튼 ──
        ctx = b.new_context(viewport={"width": 390, "height": VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); logs, errs = [], []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until="load"); pg.wait_for_timeout(250)
        pg.click("#btnStart"); pg.wait_for_timeout(250)
        score_setup(pg, 22)      # 10,000 미만 점수로 base/effect/synergy 생성
        pg.evaluate("""() => { const r = PinballApp.getRun(); r.world.balls.length = 0; r.ballsLeft = 0; }""")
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
        chk(f"{tag}-E2. 런 요약 도넛: 3색 픽셀 존재 · 합계 = base+effect+synergy = 총점 · 범례 4행",
            sum_lay["pix"] and sum_lay["pix"]["base"] > 100 and sum_lay["pix"]["eff"] > 20 and sum_lay["pix"]["syn"] > 8 and
            sum(sv) == sstate["total"] and sum_lay["legend"][-1] == "합계" + "{:,}".format(sum(sv)) and len(sum_lay["legend"]) == 4,
            {"pix": sum_lay["pix"], "legend": sum_lay["legend"], "vals": sv, "total": sstate["total"]})
        chk(f"{tag}-E3. 런 요약 본문 스크롤 0 (scrollH<=clientH) · '새 게임' 버튼 화면 안 (bottom<=H-4, gap>=4, 높이>=44)",
            sum_lay["scroll"]["scrollH"] <= sum_lay["scroll"]["clientH"] + 1 and sum_lay["btn"]["bottom"] <= VH - 4 and sum_lay["btnGap"] >= 4 and sum_lay["btn"]["h"] >= 44 and sum_lay["btn"]["top"] >= 0 and sum_lay["btn"]["text"] == "새 게임",
            {"scroll": sum_lay["scroll"], "btn": sum_lay["btn"], "gap": sum_lay["btnGap"]})
        chk(f"{tag}-E4. 런 요약 도넛 캔버스 화면 안 · 가로 넘침 0 · 콘솔/페이지 에러 0",
            sum_lay["pieCv"]["top"] >= 0 and sum_lay["pieCv"]["bottom"] <= VH and not sum_lay["overflowX"] and len(errs) == 0 and len([l for l in logs if l.startswith('error')]) == 0,
            {"pieCv": sum_lay["pieCv"], "overflowX": sum_lay["overflowX"], "errs": errs})
        rep["console"][f"pageC_{tag}"] = logs; rep["pageerrors"][f"pageC_{tag}"] = errs
        ctx.close()

    b.close()

rep["fails"] = fails
rep["total"] = len(rep["checks"])
rep["failed"] = len(fails)
with open(OUT + "/pw_report.json", "w", encoding="utf-8") as f:
    json.dump(rep, f, ensure_ascii=False, indent=1)
print("v1.5.2 Playwright assertions:", rep["total"], "fail:", rep["failed"])
if fails:
    print("FAILED:", fails)
