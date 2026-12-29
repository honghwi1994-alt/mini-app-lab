// 실행: node tests/run-tests.js  (DOM 없이 게임 로직을 검사한다. 물리·렌더는 브라우저에서 따로 확인)
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*)<\/script>/)[1];
const noop = () => {};
const ctx = new Proxy({}, {get:(t,k)=> (k in t ? t[k] : (/^(save|restore|translate|fillRect|strokeRect|beginPath|moveTo|lineTo|stroke|fill|arc|setLineDash|fillText)$/.test(k) ? noop : undefined)), set:(t,k,v)=>{t[k]=v;return true;}});
const els = {};
function el(id){ if(!els[id]) els[id]={id,style:{},innerHTML:'',addEventListener:noop,getBoundingClientRect:()=>({left:0,top:0,width:360,height:640}),getContext:()=>ctx,querySelectorAll:()=>[],dataset:{}}; return els[id]; }
global.document = {getElementById: el};
global.window = {addEventListener: noop};
global.performance = {now: () => 0};
global.requestAnimationFrame = noop;
eval(code);
const P = window.__pinball;
let fail = 0;
function check(name, cond){ console.log((cond?'PASS':'FAIL'), name); if(!cond) fail++; }

// 1) 효과 A: 지정 범퍼 3연속 → 발동, 연속이 끊기면 리셋
P.startStage(); P.equip='A'; P.resetMetrics(); P.S.bumperIdx=0;
const ba={id:'a1',x:0,y:0,vx:0,vy:0,r:6,tag:'play',inPlay:true};
for(let i=0;i<3;i++) P.onBumper(ba,P.BUMPERS[0]);
check('A: 3연속 명중 시 효과 발동', P.S.effActive==='A' && P.MET.effTrig===1);
P.startStage(); P.equip='A'; P.resetMetrics(); P.S.bumperIdx=0;
P.onBumper(ba,P.BUMPERS[0]); P.onBumper(ba,P.BUMPERS[1]); P.onBumper(ba,P.BUMPERS[0]);
check('A: 다른 범퍼가 끼면 연속 리셋', P.S.effActive===null && P.S.chA.hits===1);

// 2) 효과 B: 왼→오→왼 (플리퍼가 실제로 올라갈 때만) → 멀티볼
P.startStage(); P.equip='B'; P.resetMetrics();
const bb={id:'b1',x:100,y:500,vx:0,vy:0,r:6,tag:'play',inPlay:true}; P.S.balls=[bb];
P.onFlipperContact(bb,'L',true); P.onFlipperContact(bb,'R',true); P.onFlipperContact(bb,'L',true);
check('B: 왼→오→왼 실제 접촉으로 멀티볼 3개', P.S.multi && P.S.balls.length===3);
P.startStage(); P.equip='B'; P.resetMetrics(); P.S.balls=[bb];
P.onFlipperContact(bb,'L',false); P.onFlipperContact(bb,'R',false); P.onFlipperContact(bb,'L',false);
check('B: 플리퍼가 올라가지 않은 접촉은 집계 안 함', !P.S.multi);

// 3) 효과 C: 오→왼→오 후 6초 내 타깃 → 쉴드 + 500점
P.startStage(); P.equip='C'; P.resetMetrics(); const bc={id:'c1',x:150,y:300,vx:0,vy:0,r:6,tag:'play',inPlay:true}; P.S.balls=[bc];
P.onFlipperContact(bc,'R',true); P.onFlipperContact(bc,'L',true); P.onFlipperContact(bc,'R',true);
const s0=P.S.score; P.onTarget(bc,P.TARGETS[0]);
check('C: 타깃 명중 시 쉴드 획득 + 500점', P.S.shield===1 && P.S.score-s0===800);

// 4) 장착하지 않은 효과는 발동하지 않고 도전 성공만 기록
P.startStage(); P.equip=null; P.resetMetrics(); P.S.bumperIdx=0;
const bu={id:'u1',x:0,y:0,vx:0,vy:0,r:6,tag:'play',inPlay:true}; P.S.balls=[bu];
for(let i=0;i<3;i++) P.onBumper(bu,P.BUMPERS[0]);
check('미장착: 발동 0, 도전 성공은 기록', P.MET.effTrig===0 && P.MET.chSuccess===1);

// 5) 시뮬레이션: 단순 봇으로 한 판을 끝까지 돌려도 예외가 없고 끝난다
let finished = 0, throws = 0;
for (let rep=0; rep<6; rep++){
  try {
    P.resetMetrics(); P.startStage(); P.equip=['A','B','C',null][rep%4];
    const hold={L:0,R:0};
    for(let i=0;i<60000;i++){
      const s=P.S; if(s.state==='over'||s.state==='clear') { finished++; break; }
      if(s.state==='ready' || i%400===0) P.launch();
      const b=s.balls.filter(x=>x.inPlay&&!x.dead).sort((a,c)=>c.y-a.y)[0];
      for(const side of ['L','R']){ if(hold[side]>0){ hold[side]--; if(hold[side]===0) P.setFlip(side,false);} }
      if(b && b.y>470 && Math.random()<0.5){ const side=b.x<205?'L':'R'; if(hold[side]===0){ P.setFlip(side,true); hold[side]=10; } }
      P.tick();
    }
  } catch(e){ throws++; console.log(e); }
}
check('봇 시뮬 6판 모두 예외 없이 종료', throws===0 && finished===6);
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail?1:0);
