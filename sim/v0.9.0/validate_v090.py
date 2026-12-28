#!/usr/bin/env python3
"""v0.9.0 Python 포팅 ↔ 실엔진(index.html) 교차검증 — 같은 입력을 양쪽에 넣고 하루 결과를 비교."""
import sys, json
sys.path.insert(0, '/workspace/tmp/restaurant-tycoon')
from harness import start_server
from playwright.sync_api import sync_playwright
import sim_v090 as s

ARM_NAME = sys.argv[1] if len(sys.argv) > 1 else 'active_F'
NDAYS = int(sys.argv[2]) if len(sys.argv) > 2 else 15
s.FAC_BUFFER = 40000; s.FAC_START_DAY = 8
TAP = (len(sys.argv) > 3 and sys.argv[3] == 'tap')
arm = dict(s.ARMS[ARM_NAME]); arm['tap'] = TAP
SEED = 20261227
sim = s.Sim(SEED); sim.rep_check_every = 1

JS_APPLY = """(acts)=>{
  for (const a of acts){
    const k=a[0];
    if(k==='crisis') __rt.game.chooseCrisis(a[1]);
    else if(k==='hire'){ __rt.game.openHireChannel(a[1]); __rt.game.hireCandidate(a[1], a[2]); }
    else if(k==='setDuty') __rt.game.setDuty(a[1], a[2]);
    else if(k==='rdTarget') __rt.game.setRdTarget(a[1]);
    else if(k==='develop') __rt.game.develop();
    else if(k==='facility'){ __rt.game.buyFacility(a[1], a[2]); __rt.game.setZone('hall'); }
    else if(k==='branch') __rt.game.openBranch(a[1]);
    else if(k==='fuse') __rt.game.fuse(a[1]);
    else if(k==='recipe') __rt.game.investRecipe(a[1]);
    else if(k==='direct') __rt.game.direct(a[1]);
  }
}"""
JS_RUNDAY = """async (tap)=>{
  const mods=[]; let guard=0; const taps=[];
  while(guard<5000){
    __rt.game.tick(1); guard++;
    let u=__rt.ui();
    if(u.modal==='receipt' || u.modal==='ending') break;
    if(u.modal){ mods.push(u.modal); __rt.game.closeModal(); continue; }
    if(tap && u.wishBubbles && u.wishBubbles.length){
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const u2=__rt.ui();
      for(const b of (u2.wishBubbles||[])){ taps.push(b.custId); __rt.game.tapBubble('wish', b.custId); }
    }
  }
  const s=__rt.game.state().meta.lastSummary;
  return {mods, taps, sum:{day:s.day, revenue:s.revenue, cost:s.cost, wage:s.wage, rent:s.rent, maint:s.maint, profit:s.profit, cash:s.cashAfter, served:s.served, missed:s.missed, avgSat:s.avgSat, avgSpend:s.avgSpend, orders:s.orders, tip:s.tip, branchProfit:s.branchProfit}, modal:__rt.ui().modal};
}"""

srv, URL = start_server()
mism = 0
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width':390,'height':844}); page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL, wait_until='load'); page.wait_for_timeout(500)
    if TAP:
        page.evaluate("localStorage.clear();")
        page.reload(wait_until='load'); page.wait_for_timeout(600)
        page.click('#ttNew'); page.wait_for_timeout(1300)
        page.evaluate("__rt.game.closePopup(); __rt.game.pause();")
        print('title-flow state: day', page.evaluate("__rt.ui().day"), 'tut', page.evaluate("__rt.ui().tut"))
    else:
        page.evaluate("localStorage.clear(); __rt.game.reset(); __rt.game.pause();")
    for day in range(1, NDAYS + 1):
        sim.day = day
        sim.start_day()
        acts = s.bot_morning(sim, arm)
        page.evaluate(JS_APPLY, [list(a) for a in acts])
        g = 0
        while not (sim.clock >= s.CLOSE_MIN and sim._closed_flag == sim.day) and g < 4000:
            sim.update_sim(0.4); g += 1
            if TAP:
                s.bot_tap_wish_bubbles(sim, arm)
            if sim.ending is not None:
                break
        res = page.evaluate(JS_RUNDAY, TAP)
        js = res['sum']; py = sim.daily[-1]
        diffs = {}
        for k in ['revenue','cost','wage','rent','maint','profit','cash','served','missed','avgSat','avgSpend','orders','tip','branchProfit']:
            if abs(py[k] - js[k]) > 1e-6:
                diffs[k] = (py[k], js[k])
        print(day, 'acts', len(acts), ('mods:'+','.join(res['mods']) if res['mods'] else ''), ('taps:%d' % len(res.get('taps', []))), 'OK' if not diffs else ('DIFF ' + str(diffs)))
        if diffs:
            mism += 1
            print('   acts were:', acts[:40])
            break
        if sim.ending is not None:
            print('  ending', sim.ending); break
        page.evaluate("__rt.game.nextDay(); __rt.game.pause();")
        for _ in range(6):
            m = page.evaluate("__rt.ui().modal")
            if not m or m == 'crisis':
                break
            page.evaluate("__rt.game.closeModal();")
    print('mismatches:', mism, 'pageerrors', errs[:3])
    b.close()
