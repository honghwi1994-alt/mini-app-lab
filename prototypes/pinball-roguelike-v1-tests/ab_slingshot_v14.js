/* ============================================================================
 * v1.4 슬링샷 위치 단독 A/B 실험 (reviews/pinball-slingshot-position-review.md)
 *   조건: base (y=404~452)  vs  up20 (-20px)  vs  up30 (-30px)
 *   고정: 타깃 3(y=462), 플리퍼(y=700), 슬링 각도·반발·크기, 중앙 드레인 갭,
 *         공 속도(발사 파워 시드 세트 동일), v1.4 아웃레인 Y-분기 구조(3조건 공통)
 *   로컬 Node 스크립트 · 조건당 N회 발사 (동일 시드) · 봇 플리퍼 정책 3조건 동일
 * ── 지표 정의
 *   · 하단 체류(stay): 공이 y=360 아래로 내려온 순간부터 배수(드레인) 또는 y<360 복귀까지 1회
 *   · 전체 배수율      : 하단 진입 중 배수로 끝난 비율
 *   · 슬링샷 접촉 후 배수율 : 그 하단 체류 중 슬링샷에 1회 이상 닿은 경우 중 배수로 끝난 비율
 *   · 슬링샷 접촉 후 중·상단 복귀율 : 위 경우 중 y<360(중앙 범퍼 라인)까지 복귀한 비율
 *   · 슬링샷 미접촉 하단 위험 구역 진입률 : 슬링샷에 전혀 닿지 않은 하단 체류 중 y≥745 도달 비율
 *   · 발사→배수 평균 생존 시간, 좌우 슬링샷 접촉 수/편향, 플리퍼 작동 타격/세이브율
 * ========================================================================== */
const fs=require('fs'),path=require('path'),vm=require('vm');
const path_=require('path');
const DIR=process.env.PB_DIR||path_.resolve(__dirname,'../pinball-roguelike-v1');
['physics.js','collision.js','effects.js','synergy.js','rewards.js','game.js'].forEach(f=>vm.runInThisContext(fs.readFileSync(path.join(DIR,f),'utf8'),{filename:f}));
const P=globalThis.PinballPhysics, C=globalThis.PinballCollision;
const N = +(process.env.N||240), MAXSTEPS = 60*90;
const UPPER_Y = 360;        // 중·상단 복귀 기준 (중앙 범퍼 C 라인 — 슬링샷보다 위)
const LOWER_Y = 360;        // 하단 체류 시작 기준 (이 아래로 내려온 뒤 배수/복귀까지 1회 체류)
const DANGER_Y = 745;       // 하단 위험 구역 (drainDanger 센서 y)

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeSlings(dy){
  return C.makeSlings().map(x=>({id:x.id,ax:x.ax,ay:x.ay+dy,bx:x.bx,by:x.by+dy}));
}
function runOne(seed, dy){
  const rng=mulberry32(seed);
  const power=950+rng()*1150;            // 발사 파워 950..2100 (시드 동일 → 3조건 동일)
  const jitter=(rng()*2-1)*5;
  const w=P.createWorld({bumpers:C.makeBumpers(),targets:C.makeTargets(false),slings:makeSlings(dy),sensors:C.makeSensors()});
  const b=P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
  let hold={L:0,R:0}, cool={L:0,R:0};
  let stays=[];            // 하단 체류 기록
  let cur=null;
  let flips=0, activeHits=0, passiveHits=0, saves=0, pendingSave=false;
  let drainStep=-1, drainX=null, ovMax=0;
  let slingL=0, slingR=0;
  let inLower=false, wasBelowUpper=false;
  for(let i=0;i<MAXSTEPS;i++){
    if(i===1){ b.vy=-power; b.vx=jitter; b.still=0; w.events.length=0; continue; }
    if(!b.alive || !w.balls.length) break;
    for (const side of ['L','R']){
      const f=w.flippers[side==='L'?0:1];
      if (hold[side]>0){ hold[side]--; if(hold[side]===0) P.setFlipper(w,side,false); }
      if (cool[side]>0) cool[side]--;
      if (hold[side]===0 && cool[side]===0){
        const onSide = side==='L' ? b.x < 179 : b.x > 179;
        if (onSide && b.vy > 0 && b.y > 640 && b.y < 715){
          const tx=f.px+Math.cos(f.rest)*f.len, ty=f.py+Math.sin(f.rest)*f.len;
          const cp=P.closestOnSegment(b.x,b.y,f.px,f.py,tx,ty);
          const d=Math.hypot(b.x-cp.x,b.y-cp.y);
          if (d < P.BALL_R + f.r + 30){
            P.setFlipper(w,side,true); hold[side]=12; cool[side]=26; flips++;
          }
        }
      }
    }
    P.step(w,P.DT);
    if(i%6===0){ const ov=P.measureMaxOverlap(w); if(ov>ovMax) ovMax=ov; }
    let drainEv=null;
    for(const ev of w.events){
      if (ev.type==='sling'){ if(ev.idx===0) slingL++; else slingR++; if(cur){ if(ev.idx===0) cur.slingL++; else cur.slingR++; } }
      else if (ev.type==='flipper'){ if(ev.up && ev.active){ activeHits++; pendingSave=true; if(cur) cur.activeHits++; } else passiveHits++; }
      else if (ev.type==='drain'){ drainEv=ev; drainStep=i; drainX=ev.x; }
    }
    w.events.length=0;
    // 하단 진입/복귀 상태
    if(!inLower && b.vy>0 && b.y>=LOWER_Y){ inLower=true; cur={slingL:0,slingR:0,activeHits:0,danger:false,startStep:i}; }
    if(inLower && cur && b.y>=DANGER_Y) cur.danger=true;
    if(inLower && cur && b.y<UPPER_Y){ cur.outcome='return'; cur.endStep=i; stays.push(cur); cur=null; inLower=false; }
    if(drainEv){ if(inLower && cur){ cur.outcome='drain'; cur.endStep=i; stays.push(cur); cur=null; inLower=false; } break; }
    // 플리퍼 세이브: 작동 타격 후 y<460 도달
    if(pendingSave && b.y<UPPER_Y){ saves++; pendingSave=false; }
    if(b.y>UPPER_Y && pendingSave && b.vy>0) { /* 계속 하강 */ }
  }
  // 미종료 체류(시간 초과)는 제외하고 집계
  if(cur) { cur.outcome='timeout'; cur.endStep=MAXSTEPS; stays.push(cur); cur=null; }
  const drained = drainStep>=0;
  return { seed, power:+power.toFixed(1), drained, drainX: drainX!=null?+drainX.toFixed(1):null,
    survival:+((drained?drainStep:MAXSTEPS)*P.DT).toFixed(2), stays, slingL, slingR, slingHits:slingL+slingR,
    flips, activeHits, passiveHits, saves, ovMax:+ovMax.toFixed(3) };
}

function summarize(rows){
  const n=rows.length;
  const sum=(f)=>rows.reduce((a,r)=>a+f(r),0);
  const allStays=[].concat(...rows.map(r=>r.stays)).filter(s=>s.outcome!=='timeout');
  const drainedStays=allStays.filter(s=>s.outcome==='drain');
  const slingStays=allStays.filter(s=>(s.slingL+s.slingR)>0);
  const slingDrain=slingStays.filter(s=>s.outcome==='drain');
  const slingReturn=slingStays.filter(s=>s.outcome==='return');
  const noSling=allStays.filter(s=>(s.slingL+s.slingR)===0);
  const noSlingDanger=noSling.filter(s=>s.danger);
  const slingL=sum(r=>r.slingL), slingR=sum(r=>r.slingR);
  const flips=sum(r=>r.flips), activeHits=sum(r=>r.activeHits), passiveHits=sum(r=>r.passiveHits), saves=sum(r=>r.saves);
  const drained=rows.filter(r=>r.drained).length;
  const surv=rows.map(r=>r.survival);
  surv.sort((a,b)=>a-b);
  return {
    launches:n, drained, drainedRate:+(drained/n*100).toFixed(1),
    avgSurvival:+(sum(r=>r.survival)/n).toFixed(2), medianSurvival:+surv[Math.floor(n/2)].toFixed(2),
    lowerStays: allStays.length,
    drainRatePerStay: allStays.length? +(drainedStays.length/allStays.length*100).toFixed(1):null,
    slingStays: slingStays.length, slingDrainRate: slingStays.length? +(slingDrain.length/slingStays.length*100).toFixed(1):null,
    slingUpperReturnRate: slingStays.length? +(slingReturn.length/slingStays.length*100).toFixed(1):null,
    noSlingStays: noSling.length, noSlingDangerRate: noSling.length? +(noSlingDanger.length/noSling.length*100).toFixed(1):null,
    slingHitsTotal: slingL+slingR, slingL, slingR, biasLpct: (slingL+slingR)? +(slingL/(slingL+slingR)*100).toFixed(1):null,
    avgSlingPerTrial:+((slingL+slingR)/n).toFixed(2),
    flips, activeHits, passiveHits, saves, saveRate: activeHits? +(saves/activeHits*100).toFixed(1):null,
    maxOverlap: Math.max(0,...rows.map(r=>r.ovMax)),
  };
}

const conditions = [{name:'base', dy:0}, {name:'up20', dy:-20}, {name:'up30', dy:-30}];
const res={N, seeds:'same seed set across conditions', conditions:[]};
for (const c of conditions){
  const rows=[];
  for (let k=0;k<N;k++){ const seed=100000+k*7+1; rows.push(runOne(seed, c.dy)); }
  res.conditions.push({name:c.name, dy:c.dy, slingY:[404+c.dy, 452+c.dy], ...summarize(rows)});
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
