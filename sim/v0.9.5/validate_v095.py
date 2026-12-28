#!/usr/bin/env python3
"""v0.9.5 Python 포팅 ↔ 실엔진(index.html) 교차검증 — 같은 입력을 양쪽에 넣고 하루 결과를 비교.

사용: python3 validate_v095.py [arm] [days] [tap] [exchange]
  - 실행 환경: /workspace/tmp/restaurant-tycoon/harness.py 와 playwright 브라우저가 있는 곳.
  - 엔진(읽기 전용): /workspace/mini-apps/restaurant-tycoon/index.html (v0.9.5)
"""
import sys, json
sys.path.insert(0, '/workspace/tmp/restaurant-tycoon')
sys.path.insert(0, '/workspace/repos/mini-app-lab/sim/v0.9.5')
from harness import start_server
from playwright.sync_api import sync_playwright
import sim_v095 as s

ARM_NAME = sys.argv[1] if len(sys.argv) > 1 else 'active_F'
NDAYS = int(sys.argv[2]) if len(sys.argv) > 2 else 15
s.FAC_BUFFER = 40000; s.FAC_START_DAY = 8
TAP = (len(sys.argv) > 3 and sys.argv[3] == 'tap')
EXCH = (len(sys.argv) > 4 and sys.argv[4] == 'exchange')
arm = dict(s.ARMS[ARM_NAME]); arm['tap'] = TAP
SEED = 20261227
sim = s.Sim(SEED); sim.rep_check_every = 1
if EXCH:
    sim.menu_by_id['basic'].dupes = 3   # 교환 경로 검증용 중복 카드 3장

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
    else if(k==='exchange') __rt.game.exchangeCards(a[1]);
  }
}"""

JS_RUNDAY = """async (tap)=>{
  const mods=[]; let guard=0; const taps=[]; const greets=[];
  while(guard<5000){
    __rt.game.tick(1); guard++;
    let u=__rt.ui();
    if(u.modal==='receipt' || u.modal==='ending' || u.modal==='rescueGrace') break;
    if(u.modal){ mods.push(u.modal); __rt.game.closeModal(); continue; }
    if(tap){
      const pre=__rt.ui();
      const pendGreet=(pre.actors||[]).some(a=>a.kind==='potential' && a.potMet===false && a.state!=='outQueue' && a.state!=='leaving' && a.state!=='leaveAngry' && !a.extLeave && !(a.state==='enter'&&a.x<0.02));
      const pendWish=(pre.wishBubbles||[]).length>0;
      if(pendGreet||pendWish) await new Promise(r=>setTimeout(r,70));
      let u2=__rt.ui();
      const cv=document.getElementById('diner');
      const tapAt=(x,y)=>{ const o={clientX:x, clientY:y, bubbles:true, cancelable:true, pointerId:77, pointerType:'mouse', button:0, isPrimary:true}; cv.dispatchEvent(new PointerEvent('pointerdown',o)); cv.dispatchEvent(new PointerEvent('pointerup',o)); };
      for(const g of (u2.greetHits||[])){
        tapAt((g.x0+g.x1)/2, (g.y0+g.y1)/2);
        if(__rt.ui().modal==='firstVisit') greets.push(g.custId);
        let mm=__rt.ui().modal;
        if(mm && mm!=='receipt' && mm!=='ending' && mm!=='rescueGrace') __rt.game.closeModal();
      }
      u2=__rt.ui();
      for(const b of (u2.wishBubbles||[])){
        if(__rt.game.tapBubble('wish', b.custId)) taps.push(b.custId);
      }
      let mm=__rt.ui().modal;
      if(mm && mm!=='receipt' && mm!=='ending' && mm!=='rescueGrace') __rt.game.closeModal();
    }
  }
  const st=__rt.game.state(); const sm=st.meta.lastSummary;
  return {mods, taps, greets, sum:{day:sm.day, revenue:sm.revenue, cost:sm.cost, wage:sm.wage, rent:sm.rent, maint:sm.maint, profit:sm.profit, cash:sm.cashAfter, served:sm.served, missed:sm.missed, avgSat:sm.avgSat, avgSpend:sm.avgSpend, orders:sm.orders, tip:sm.tip, branchProfit:sm.branchProfit, satSum:st.meta.today.satSum, satN:st.meta.today.satN, rngN:st.meta.rngN}, modal:__rt.ui().modal};
}"""

srv, URL = start_server()
mism = 0
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width':390,'height':844}); page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL, wait_until='load'); page.wait_for_timeout(500)
    print('engine version', page.evaluate("__rt.version"))
    page.evaluate("()=>localStorage.clear()")
    page.click('#ttNew'); page.wait_for_timeout(1000)
    page.evaluate("(sd)=>{ __rt.game.reset(sd); __rt.game.pause(); }", SEED)
    if EXCH:
        page.evaluate("()=>__rt.game.setDupes('basic',3)")
        st = page.evaluate("()=>__rt.game.state().meta.cash")
        page.evaluate("(d)=>__rt.game.addCash(d)", sim.cash - st)
    page.wait_for_timeout(300)
    for day in range(1, NDAYS + 1):
        sim.day = day
        sim.start_day()
        acts = s.bot_morning(sim, arm)
        page.evaluate(JS_APPLY, [list(a) for a in acts])
        for _ in range(12):
            m = page.evaluate("()=>__rt.ui().modal")
            if not m or m in ('receipt','ending','rescueGrace'): break
            page.evaluate("()=>__rt.game.closeModal()")
        if day == 1:
            # 튜토리얼 스포트라이트가 캔버스 탭을 막으므로, 봇이 튜토리얼 경제 행동을 마친 뒤 스킵
            page.evaluate("()=>__rt.game.tutorialSkip()")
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
        print(day, 'acts', len(acts), ('mods:'+','.join(res['mods']) if res['mods'] else ''), ('greets:%d' % len(res.get('greets',[]))), ('taps:%d' % len(res.get('taps', []))), 'OK' if not diffs else ('DIFF ' + str(diffs)))
        if diffs:
            mism += 1
            print('   acts were:', acts[:40])
            print('   py daily', {k:py[k] for k in ['revenue','cost','wage','rent','maint','profit','cash','served','missed','avgSat','avgSpend','orders','tip','branchProfit']}, 'pySat', sim.today['satSum'], sim.today['satN'], 'pyRngN', sim.rng.n)
            print('   js sum   ', js)
            break
        if sim.ending is not None:
            print('  ending', sim.ending); break
        page.evaluate("()=>{ __rt.game.nextDay(); __rt.game.pause(); }")
        for _ in range(12):
            m = page.evaluate("()=>__rt.ui().modal")
            if not m or m in ('crisis',): break
            if m == 'rescueGrace': break
            page.evaluate("()=>__rt.game.closeModal()")
    print('mismatches:', mism, 'pageerrors', errs[:3])
    b.close()
