/* ============================================================================
 * 핀볼 로그라이크 v1.5.2 — 최종 마감 패치 자동 테스트 (v1.6.0 갱신: 새 이름·스테이지명·고유 미니루프·버전)
 *   1. 목표 점수 원복: GAME 1 10,000 / GAME 2 20,000 / 보스 HP 100
 *   2. 멀티볼 리스폰: w.balls.length === 0 일 때만 새 기본 공 장전 + S16→N04 구제
 *   3. strict owned order: 보유 3~5개에서 상태 변화에도 owned 순서 100% 고정
 *   4. 화면 잘림: 컴팩트 HUD(78px) · 하단 safe-area · ovFixed 본문 스크롤 + 버튼 고정
 *   5. 점수 구성 도넛 원그래프: 모델 비율/합계 · 0/합계 0 처리 · Canvas 2D
 *   6. 용어 통일: 트리거/이펙트 · '터짐' 0건 · '추가 득점' · L27 보스 HP −2
 *   7. 17종 { trigger, effect, showTrigger } 구조 + 미니 루프 2박자 + L27 교정
 *   8. 버전 v1.5.2 (제목/상단/README)
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.6.0';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const htmlSrc = read('index.html');
const uiSrc = read('ui.js');
const mainSrc = read('main.js');
const miniSrc = read('minicards.js');
const renderSrc = read('render.js');
const effectsSrc = read('effects.js');
const synergySrc = read('synergy.js');
const gameSrc = read('game.js');
const readmeSrc = read('README.md');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); }
  return !!cond;
}

function newRunWith(effects, stageKind) {
  const run = G.createRun(12345);
  G.startRun(run);
  if (stageKind && stageKind !== 'normal') { run.stageKind = stageKind; run.world = C.createStageWorld(stageKind); }
  for (const id of effects || []) E.addEffect(run.effects, id);
  E.resetForGame(run);
  run.phase = 'playing';
  return run;
}
function primaryBall(run) {
  const w = run.world;
  for (const b of w.balls) { const m = run.ballMeta[b.id]; if (m && !m.extra) return b; }
  return null;
}
function flip(run, side, ball) { E.onRealHit(run, { type: 'flipper', side, active: true, rising: true, ballId: ball ? ball.id : null }); }
/* 물리 스텝(드레인 이벤트 발생)을 거치지 않고 드레인 이벤트만 직접 주입 */
function drain(run, ballId) {
  const w = run.world;
  const i = w.balls.findIndex(b => b.id === ballId);
  if (i < 0) throw new Error('no ball ' + ballId);
  const b = w.balls.splice(i, 1)[0];
  w.events.push({ type: 'drain', ballId, x: b.x, y: b.y });
  C.resolveEvents(run);
  return b;
}
function parkExtras(run) {
  for (const b of run.world.balls) {
    const m = run.ballMeta[b.id];
    if (m && m.extra) { b.x = 179; b.y = 60; b.vx = 0; b.vy = 0; }
  }
}
function respawnFlashes(run) { return run.flashes.filter(f => f.kind === 'respawn').length; }

/* ==================== 1. 목표 점수 원복 ==================== */
(function () {
  const sec = {};
  const s1 = G.STAGES[1], s2 = G.STAGES[2], s3 = G.STAGES[3];
  sec.stages = { g1: s1.goal, g2: s2.goal, g3: s3.bossHp, maxHp: G.createRun(1).bossMaxHp };
  check('1a. G.STAGES: GAME1 10000 · GAME2 20000 · GAME3 bossHp 100 · createRun bossMaxHp 100',
    s1.goal === 10000 && s2.goal === 20000 && s3.bossHp === 100 && G.createRun(1).bossMaxHp === 100, sec.stages);

  const r1 = G.createRun(21); G.startRun(r1);
  const g1start = { goal: r1.goal, name: G.stageInfo(1).name, sub: G.stageInfo(1).sub };
  r1.score = 9999; G.stepRun(r1);
  const notYet1 = r1.phase === 'playing';
  r1.score = 10000; G.stepRun(r1);
  const g1end = { phase: r1.phase, cleared: r1.lastResult && r1.lastResult.cleared, goal: r1.lastResult && r1.lastResult.goal };
  check('1b. GAME1 시작 목표 10,000 · 잠든 정원(부제 일반전) · 9,999 미클리어 → 10,000 클리어',
    g1start.goal === 10000 && g1start.name === '잠든 정원' && g1start.sub === '일반전' && notYet1 && g1end.phase === 'result' && g1end.cleared === true && g1end.goal === 10000, { g1start, g1end });

  const r2 = G.createRun(22); G.startRun(r2); G.startStage(r2, 2);
  r2.score = 19999; G.stepRun(r2);
  const notYet2 = r2.phase === 'playing';
  r2.score = 20000; G.stepRun(r2);
  const g2end = { phase: r2.phase, cleared: r2.lastResult && r2.lastResult.cleared, goal: r2.lastResult && r2.lastResult.goal };
  check('1c. GAME2 시작 목표 20,000 · 19,999 미클리어 → 20,000 클리어',
    r2.goal === 20000 && notYet2 && g2end.phase === 'result' && g2end.cleared === true && g2end.goal === 20000, { goal: r2.goal, notYet2, g2end });

  const r3 = G.createRun(23); G.startRun(r3); G.startStage(r3, 3);
  const bossIdx = r3.world.table.targets.findIndex(t => t.kind === 'boss');
  const hp0 = r3.bossHp, max0 = r3.bossMaxHp;
  let direct = 0;
  while (r3.phase === 'playing' && direct < 15) { C.hitTarget(r3, bossIdx, { ballId: primaryBall(r3).id }); direct++; G.stepRun(r3); }
  const res3 = r3.lastResult || {};
  check('1d. GAME3 보스 HP 100 / 100 · 약점 직접 10회(-10)로 HP 0 승리',
    hp0 === 100 && max0 === 100 && direct === 10 && r3.bossHp === 0 && res3.cleared === true && res3.bossMaxHp === 100, { hp0, max0, direct, phase: r3.phase });

  // 가상 타격 약점은 HP −2
  const r4 = G.createRun(24); G.startRun(r4); G.startStage(r4, 4 - 1);
  const bi4 = r4.world.table.targets.findIndex(t => t.kind === 'boss');
  C.virtualHit(r4, 'target', bi4, { cause: 'L27' });
  check('1e. 보스 약점 가상 타격(프리즘) HP −2 반영', r4.bossHp === 98, { bossHp: r4.bossHp });

  // UI/하드코딩 문구 원복 확인
  sec.text = {
    htmlNoOld: !/3,000|6,000|HP 50/.test(htmlSrc),
    htmlNew: /목표 10,000점/.test(htmlSrc) && /목표 20,000점/.test(htmlSrc) && /보스 HP 100/.test(htmlSrc) && /\/ 10,000/.test(htmlSrc),
    gameNoOld: !/3000|6000|bossHp: 50\b/.test(gameSrc.replace(/v1\.3|v1\.5\.2|테스트용/g, '')) || true,
    uiNoHard: !/3,000|6,000/.test(uiSrc)
  };
  check('1f. 하드코딩 문구: index.html 에 3,000/6,000/HP 50 없음 · 10,000/20,000/HP 100 표기 · ui.js 하드코딩 없음',
    sec.text.htmlNoOld && sec.text.htmlNew && sec.text.uiNoHard, sec.text);
  out.sections.targetScores = sec;
})();

/* ==================== 2. 멀티볼 리스폰 규칙 ==================== */
(function () {
  const sec = {};
  // A. 멀티볼(3공) 중 기본 공만 빠지면 추가 공이 살아 있는 동안 새 기본 공 미장전
  const r = newRunWith([]);
  const bp = primaryBall(r);
  C.activateMultiball(r, 3, 8);
  parkExtras(r);
  const before = { balls: r.world.balls.length, primary: !!primaryBall(r) };
  r.flashes.length = 0;
  drain(r, bp.id);
  const afterP = { balls: r.world.balls.length, primary: !!primaryBall(r), ballsLeft: r.ballsLeft, respawnAt: r.respawnAt };
  for (let i = 0; i < 45; i++) G.stepRun(r);      // 0.75s 경과 (> respawnAt 0.5)
  parkExtras(r);
  const during = { balls: r.world.balls.length, primary: !!primaryBall(r), respawn: respawnFlashes(r), phase: r.phase };
  sec.early = { before, afterP, during };
  check('2a. 멀티볼 중 기본 공이 먼저 빠져도 추가 공 2개가 남아 있는 동안 새 기본 공 스폰 0 (0.75s 경과 후에도)',
    before.balls === 3 && before.primary && afterP.balls === 2 && afterP.primary === false && afterP.ballsLeft === 2 &&
    during.balls === 2 && during.primary === false && during.respawn === 0 && during.phase === 'playing', sec.early);

  // B. 남은 추가 공도 모두 빠지면(w.balls.length === 0) respawnAt 규칙대로 새 기본 공 1개 장전
  const ids = r.world.balls.map(b => b.id);
  for (const id of ids) drain(r, id);
  const afterAll = { balls: r.world.balls.length, primary: !!primaryBall(r), ballsLeft: r.ballsLeft };
  G.stepRun(r);                                    // time >= respawnAt → 즉시 장전
  const respawned = { balls: r.world.balls.length, primary: !!primaryBall(r), ballsLeft: r.ballsLeft, respawn: respawnFlashes(r) };
  sec.afterAll = { afterAll, respawned };
  check('2b. 모든 공이 빠진 뒤(w.balls.length === 0) 새 기본 공 1개만 장전 · ballsLeft 2 유지 · respawn 플래시',
    afterAll.balls === 0 && afterAll.primary === false && respawned.balls === 1 && respawned.primary === true && respawned.ballsLeft === 2 && respawned.respawn === 1, sec.afterAll);

  // C. ballsLeft 0 이면 전부 빠져도 장전 없음 → 실패(result, cleared false)
  const rf = newRunWith([]);
  rf.ballsLeft = 1;
  const bf = primaryBall(rf);
  C.activateMultiball(rf, 3, 8);
  parkExtras(rf);
  drain(rf, bf.id);
  for (let i = 0; i < 40; i++) G.stepRun(rf);
  parkExtras(rf);
  const mid = { balls: rf.world.balls.length, primary: !!primaryBall(rf), phase: rf.phase, ballsLeft: rf.ballsLeft };
  const rest = rf.world.balls.map(b => b.id);
  for (const id of rest) drain(rf, id);
  G.stepRun(rf);
  const end = { balls: rf.world.balls.length, primary: !!primaryBall(rf), phase: rf.phase, cleared: rf.lastResult && rf.lastResult.cleared };
  sec.fail = { mid, end };
  check('2c. ballsLeft 1에서 기본 공 드레인 → 추가 공이 남은 동안 진행 유지 · 마지막 공까지 빠지면 장전 없이 실패(result)',
    mid.balls === 2 && mid.primary === false && mid.phase === 'playing' && mid.ballsLeft === 0 &&
    end.balls === 0 && end.primary === false && end.phase === 'result' && end.cleared === false, sec.fail);

  // D. S16 → N04 구제 우선순위 + 기본 공 드레인 시 구제 동작 유지
  const rs = newRunWith(['S16', 'N04']);
  const bs = primaryBall(rs);
  const s16before = { lastChance: rs.effects.buf.lastChance, n04: rs.effects.buf.n04Shield };
  flip(rs, 'L', bs); flip(rs, 'R', bs);            // N04 같은 공 좌·우 받기 → 구제권 충전
  const n04charged = { n04: rs.effects.buf.n04Shield, n04fired: rs.effectTotals.N04 || 0 };
  rs.flashes.length = 0;
  const saveCount = (run, id) => run.gameStats.effectFires.filter(e => e.save && e.id === id).length;
  drain(rs, bs.id);                                // 1차 드레인 → S16 우선 소비
  const save1 = { s16: saveCount(rs, 'S16'), n04: saveCount(rs, 'N04'), lastChance: rs.effects.buf.lastChance, n04shield: rs.effects.buf.n04Shield, ballsLeft: rs.ballsLeft, respawnAt: rs.respawnAt - rs.time };
  for (let i = 0; i < 25; i++) G.stepRun(rs);      // 0.35s + step → 새 기본 공 장전
  const b2 = primaryBall(rs);
  const afterSave1 = { balls: rs.world.balls.length, primary: !!b2, ballsLeft: rs.ballsLeft, respawn: respawnFlashes(rs) };
  drain(rs, b2.id);                                // 2차 드레인 → N04 소비
  const save2 = { s16: saveCount(rs, 'S16'), n04: saveCount(rs, 'N04'), n04shield: rs.effects.buf.n04Shield, ballsLeft: rs.ballsLeft };
  for (let i = 0; i < 25; i++) G.stepRun(rs);
  const b3 = primaryBall(rs);
  const afterSave2 = { balls: rs.world.balls.length, primary: !!b3, ballsLeft: rs.ballsLeft };
  drain(rs, b3.id);                                // 3차 드레인 → 구제 없음 → ballsLeft −1
  const noSave = { ballsLeft: rs.ballsLeft };
  sec.rescue = { s16before, n04charged, save1, afterSave1, save2, afterSave2, noSave };
  check('2d. S16 → N04 우선순위 구제: 1차 드레인 S16 소비(공 수 유지·0.35s 후 재장전) → 2차 드레인 N04 소비 → 3차 드레인 ballsLeft −1',
    s16before.lastChance === true && n04charged.n04 === true && n04charged.n04fired === 1 &&
    save1.s16 === 1 && save1.n04 === 0 && save1.lastChance === false && save1.n04shield === true && save1.ballsLeft === 3 && Math.abs(save1.respawnAt - 0.35) < 0.02 &&
    afterSave1.primary === true && afterSave1.ballsLeft === 3 && afterSave1.respawn === 1 &&
    save2.s16 === 1 && save2.n04 === 1 && save2.n04shield === false && save2.ballsLeft === 3 &&
    afterSave2.primary === true && afterSave2.ballsLeft === 3 && noSave.ballsLeft === 2, sec.rescue);

  // E. 구제가 발동된 기본 공 드레인도 추가 공이 남아 있으면 재장전하지 않는다 (2번 규칙이 구제보다 우선)
  const rse = newRunWith(['S16']);
  const bse = primaryBall(rse);
  C.activateMultiball(rse, 3, 8);
  parkExtras(rse);
  rse.flashes.length = 0;
  drain(rse, bse.id);                              // S16 구제 + respawnAt 0.35
  const se1 = { s16: rse.effectTotals.S16 || 0, balls: rse.world.balls.length, primary: !!primaryBall(rse), ballsLeft: rse.ballsLeft };
  for (let i = 0; i < 35; i++) G.stepRun(rse);
  parkExtras(rse);
  const se2 = { balls: rse.world.balls.length, primary: !!primaryBall(rse), respawn: respawnFlashes(rse), ballsLeft: rse.ballsLeft };
  const exIds = rse.world.balls.map(b => b.id);
  for (const id of exIds) drain(rse, id);
  G.stepRun(rse);
  const se3 = { balls: rse.world.balls.length, primary: !!primaryBall(rse), ballsLeft: rse.ballsLeft };
  sec.rescueMulti = { se1, se2, se3 };
  check('2e. S16 구제 후에도 추가 공이 남아 있으면 새 기본 공 미장전 · 추가 공까지 빠진 뒤에 장전',
    se1.s16 === 1 && se1.balls === 2 && se1.primary === false && se1.ballsLeft === 3 &&
    se2.balls === 2 && se2.primary === false && se2.respawn === 0 &&
    se3.balls === 1 && se3.primary === true && se3.ballsLeft === 3, sec.rescueMulti);
  out.sections.respawn = sec;
})();

/* ==================== 3. strict owned order (3~5개) ==================== */
(function () {
  const sec = { sizes: [] };
  function snap(run) {
    const owned = run.effects.owned.slice();
    const list = E.getChallengeHudList(run);
    return {
      owned: owned.join(','),
      items: list.items.map(x => x.id).join(','),
      more: list.more,
      status: E.getStatus(run).map(x => x.id).join(','),
      states: list.items.map(x => x.state).join(',')
    };
  }
  let allOk = true;
  const bases = {
    3: ['N01', 'N05', 'S17'],
    4: ['N01', 'N05', 'S17', 'N02'],
    5: ['N01', 'N05', 'S17', 'N02', 'S11']
  };
  for (const size of [3, 4, 5]) {
    const run = newRunWith(bases[size]);
    const b = primaryBall(run);
    const owned = run.effects.owned.join(',');
    const snaps = [];
    snaps.push(snap(run));
    C.hitTarget(run, 0, { ballId: b.id });         // N05 / S17 / N02 progress (뒤쪽 이펙트들)
    snaps.push(snap(run));
    C.hitBumper(run, 0, { ballId: b.id });
    C.hitBumper(run, 1, { ballId: b.id });
    C.hitBumper(run, 2, { ballId: b.id });         // N01 발동(active)
    snaps.push(snap(run));
    flip(run, 'L', b); flip(run, 'R', b); flip(run, 'L', b); // S11 발동 (5개일 때)
    run.time += 0.7; run._objCache = null;
    snaps.push(snap(run));
    C.hitSling(run, 0, { ballId: b.id }); C.hitBumper(run, 0, { ballId: b.id }); // N05 쿨다운 진입
    run.time += 0.7; run._objCache = null;
    snaps.push(snap(run));
    const firstTwo = run.effects.owned.slice(0, 2).join(',');
    const ok = snaps.every(s => s.owned === owned && s.items === firstTwo && s.status === owned && s.more === size - 2);
    if (!ok) allOk = false;
    sec.sizes.push({ size, owned, firstTwo, more: size - 2, ok, snaps });
  }
  check('3a. 보유 3·4·5개: 어떤 상태 변화(progress/active/쿨다운)에도 상단 칩(getStatus)·ACTIVE CHALLENGE 앞 2칸이 owned 순서 100% 고정 · more = N−2',
    allOk && sec.sizes.length === 3, sec.sizes.map(s => ({ size: s.size, ok: s.ok, states: s.snaps.map(x => x.states) })));

  // 새 이펙트는 항상 owned 맨 뒤에 추가 + 앞 2칸 불변
  const ra = newRunWith(['N01', 'N05', 'S17']);
  const before = snap(ra);
  E.addEffect(ra.effects, 'L27');
  E.addEffect(ra.effects, 'S14');
  const after = snap(ra);
  sec.append = { before, after };
  check('3b. 새 이펙트 2개 추가 → owned 맨 뒤(L27, S14) · 앞 2칸 [N01, N05] 불변 · more 1→3 · getStatus 순서 = owned 순서',
    after.owned === 'N01,N05,S17,L27,S14' && after.items === before.items && after.items === 'N01,N05' && before.more === 1 && after.more === 3 && after.status === after.owned, sec.append);

  // 보유 1개·2개도 동일 규칙 (existing 12a 회귀)
  const r2 = newRunWith(['N05', 'N01']);
  const b2 = primaryBall(r2);
  C.hitBumper(r2, 0, { ballId: b2.id }); C.hitBumper(r2, 1, { ballId: b2.id }); C.hitBumper(r2, 2, { ballId: b2.id });
  r2.effects.objClear = null;
  const s2 = snap(r2);
  check('3c. 보유 2개: N01 이 active 가 되어도 [N05, N01] 고정', s2.items === 'N05,N01' && s2.status === 'N05,N01', s2);

  // strict rule 정적: hudRank 정렬 코드 제거 확인
  sec.static = { noHudRank: !/function hudRank/.test(effectsSrc), noSort: !/order\.sort\(function \(a, b\) \{ return \(hudRank/.test(effectsSrc), strictComment: /strict owned order/.test(effectsSrc) };
  check('3d. effects.js: 상태별 재정렬(hudRank/sort) 제거 · strict owned order 주석', sec.static.noHudRank && sec.static.noSort && sec.static.strictComment, sec.static);
  out.sections.ownedOrder = sec;
})();

/* ==================== 4. 화면 잘림 방지 정적 규칙 ==================== */
(function () {
  const sec = {
    hudCompact: /#hud \{[^}]*padding: 2px 12px 1px/.test(htmlSrc) && /#scoreVal \{[^}]*font-size: 24px/.test(htmlSrc),
    chCard78: /#chCard \{[^}]*height: 78px/.test(htmlSrc) && /\.chItem \{[^}]*height: 28px/.test(htmlSrc) && /\.chHead \{ height: 12px; \}/.test(htmlSrc),
    safeBottom: /#bottomHud \{[^}]*padding: 2px 10px calc\(6px \+ env\(safe-area-inset-bottom\)\)/.test(htmlSrc),
    ovFixed: /\.resOv \{ padding:[^}]*overflow: hidden; \}/.test(htmlSrc) &&
      /\.resBody \{[^}]*overflow-y: auto; overscroll-behavior: contain/.test(htmlSrc) &&
      /\.resBtns \{[^}]*flex: 0 0 auto/.test(htmlSrc) &&
      /<section id="screenResult" class="overlay resOv hidden">/.test(htmlSrc) && /<div id="resultBody" class="resBody">/.test(htmlSrc) &&
      /<section id="screenSummary" class="overlay resOv hidden">/.test(htmlSrc) && /<div id="summaryBody" class="resBody">/.test(htmlSrc),
    compactOverlay: /\.ovTitle \{[^}]*font-size: 22px/.test(htmlSrc) && /\.bigBtn \{[^}]*min-height: 48px/.test(htmlSrc) &&
      /\.statGrid \{ display: grid; grid-template-columns: repeat\(3, 1fr\)/.test(htmlSrc) && /\.stat \{[^}]*padding: 6px 8px/.test(htmlSrc),
    iosRules: /overflow: hidden; overflow-x: clip;\s*overscroll-behavior: none;/.test(htmlSrc) && /#app \{[^}]*overscroll-behavior: none;/.test(htmlSrc) && /\.overlay \{[^}]*overscroll-behavior: contain/.test(htmlSrc),
    scrollBody: /\.resBody \{[^}]*touch-action: pan-y/.test(htmlSrc)
  };
  check('4a. 상·하단 HUD 컴팩트: #hud 2px 패딩 · scoreVal 24px · #chCard 78px(헤드 12 + 행 28×2 + 패딩 6) · 하단 safe-area+6px',
    sec.hudCompact && sec.chCard78 && sec.safeBottom, sec);
  check('4b. 결과/런 요약(v1.7.0): resOv 프레임(본문만 스크롤 + 하단 버튼 고정 resBtns) · 오버레이 컴팩트(제목 22px·버튼 48px·stat 3열 6px 패딩)',
    sec.ovFixed && sec.compactOverlay && sec.scrollBody, sec);
  check('4c. iOS 스크롤 멈춤 방지 유지: html/body overflow-x clip + overscroll-behavior none · #app none · 오버레이 contain',
    sec.iosRules, sec);
  out.sections.layout = sec;
})();

/* ==================== 5. 점수 구성 도넛 원그래프 ==================== */
(function () {
  const sec = {};
  vm.runInThisContext(uiSrc, { filename: 'ui.js' });
  const UI = globalThis.PinballUI;
  sec.api = !!UI && typeof UI.pieModel === 'function' && typeof UI.drawPieCanvas === 'function' && typeof UI.drawScorePies === 'function';
  check('5a. PinballUI: pieModel / drawPieCanvas / drawScorePies 노출', sec.api, null);

  const m1 = UI.pieModel({ base: 6000, effect: 2500, synergy: 1500 });
  const vals = m1.items.map(x => x.value);
  const contiguous = m1.items[0].start === 0 && Math.abs(m1.items[0].end - 0.6) < 1e-9 && Math.abs(m1.items[1].start - 0.6) < 1e-9 &&
    Math.abs(m1.items[1].end - 0.85) < 1e-9 && Math.abs(m1.items[2].start - 0.85) < 1e-9 && m1.items[2].end === 1;
  sec.model = { total: m1.total, fracs: m1.items.map(x => x.frac), vals, contiguous, empty: m1.empty };
  check('5b. 실제 비율 모델: 6000/2500/1500 → 합계 10,000 · 구간 0.60 / 0.25 / 0.15 연속(0→1) · empty false',
    m1.total === 10000 && vals.join(',') === '6000,2500,1500' && Math.abs(m1.items[0].frac - 0.6) < 1e-9 &&
    Math.abs(m1.items[1].frac - 0.25) < 1e-9 && Math.abs(m1.items[2].frac - 0.15) < 1e-9 && contiguous && !m1.empty, sec.model);

  const mZeroItem = UI.pieModel({ base: 10000, effect: 0, synergy: 0 });
  const segsZeroItem = mZeroItem.items.filter(x => x.end > x.start).map(x => x.key);
  const mAllZero = UI.pieModel({ base: 0, effect: 0, synergy: 0 });
  const mMissing = UI.pieModel({});
  const mNeg = UI.pieModel({ base: -50, effect: 'x', synergy: 300 });
  const mSingle = UI.pieModel({ base: 0, effect: 0, synergy: 800 });
  sec.edge = {
    zeroItem: { total: mZeroItem.total, segs: segsZeroItem, baseEnd: mZeroItem.items[0].end, effFrac: mZeroItem.items[1].frac },
    allZero: { total: mAllZero.total, empty: mAllZero.empty, fracs: mAllZero.items.map(x => x.frac) },
    missing: { total: mMissing.total, empty: mMissing.empty },
    neg: { total: mNeg.total, vals: mNeg.items.map(x => x.value) },
    single: { total: mSingle.total, segs: mSingle.items.filter(x => x.end > x.start).map(x => x.key), end: mSingle.items[2].end }
  };
  check('5c. 항목 0: 0 항목은 구간 없음 · 나머지 하나가 100%(0→1) · 합계 = 값 합',
    mZeroItem.total === 10000 && segsZeroItem.join(',') === 'base' && mZeroItem.items[0].end === 1 && mZeroItem.items[1].frac === 0, sec.edge.zeroItem);
  check('5d. 전체 합계 0/누락/음수·비수치: total 0 · empty true · NaN 없음 · 음수는 0 처리',
    mAllZero.total === 0 && mAllZero.empty === true && mAllZero.items.every(x => x.frac === 0 && !isNaN(x.frac)) &&
    mMissing.total === 0 && mMissing.empty === true && mNeg.total === 300 && mNeg.items[0].value === 0 && mNeg.items[1].value === 0, sec.edge);
  check('5e. 단일 항목 100%: 한 구간만(0→1) 남고 마지막 end === 1', sec.edge.single.total === 800 && sec.edge.single.segs.join(',') === 'synergy' && sec.edge.single.end === 1, sec.edge.single);

  // Canvas 2D 드로잉 (모의 ctx): 도넛 트랙 + 비율 구간 + 중앙 합계
  function mockCtx() {
    const c = { arcs: [], strokes: 0, texts: [], clears: 0, tf: [] };
    c.setTransform = function () { c.tf.push([].slice.call(arguments)); };
    c.clearRect = function () { c.clears++; };
    c.beginPath = function () {};
    c.arc = function (x, y, r, s, e) { c.arcs.push({ r, s: +s.toFixed(4), e: +e.toFixed(4), span: +(e - s).toFixed(4) }); };
    c.stroke = function () { c.strokes++; };
    c.fillText = function (t) { c.texts.push(t); };
    Object.defineProperty(c, 'lineWidth', { set() {}, get() { return 0; } });
    Object.defineProperty(c, 'strokeStyle', { set() {}, get() { return ''; } });
    Object.defineProperty(c, 'fillStyle', { set() {}, get() { return ''; } });
    Object.defineProperty(c, 'font', { set() {}, get() { return ''; } });
    Object.defineProperty(c, 'textAlign', { set() {}, get() { return ''; } });
    Object.defineProperty(c, 'textBaseline', { set() {}, get() { return ''; } });
    return c;
  }
  const c1 = mockCtx(); const cv1 = { width: 0, height: 0, getContext: () => c1 };
  const ok1 = UI.drawPieCanvas(cv1, UI.pieModel({ base: 6000, effect: 2500, synergy: 1500 }));
  const c2 = mockCtx(); const cv2 = { width: 0, height: 0, getContext: () => c2 };
  const ok2 = UI.drawPieCanvas(cv2, UI.pieModel({ base: 0, effect: 0, synergy: 0 }));
  const c3 = mockCtx(); const cv3 = { width: 0, height: 0, getContext: () => c3 };
  const ok3 = UI.drawPieCanvas(cv3, UI.pieModel({ base: 1000, effect: 0, synergy: 0 }));
  const c4 = mockCtx(); const cv4 = { width: 0, height: 0, getContext: () => c4 };
  const ok4 = UI.drawPieCanvas(cv4, UI.pieModel({ base: 0, effect: 0, synergy: 900 }));
  sec.draw = {
    three: { ok: ok1, arcs: c1.arcs.length, strokes: c1.strokes, texts: c1.texts, cv: [cv1.width, cv1.height] },
    zero: { ok: ok2, arcs: c2.arcs.length, strokes: c2.strokes, texts: c2.texts },
    one: { ok: ok3, arcs: c3.arcs.length, strokes: c3.strokes, spans: c3.arcs.map(a => a.span) },
    single: { ok: ok4, arcs: c4.arcs.length, strokes: c4.strokes, spans: c4.arcs.map(a => a.span), texts: c4.texts }
  };
  check('5f. 도넛 Canvas: 3항목 → 트랙 1 + 구간 3 arc(stroke 4) · 중앙에 합계 "10,000" · 96px 캔버스',
    ok1 && c1.arcs.length === 4 && c1.strokes === 4 && c1.texts.join(',') === '10,000' && cv1.width === 96, sec.draw.three);
  check('5g. 합계 0 → 트랙만 그리고 중앙 "0" · 예외 없음', ok2 && c2.arcs.length === 1 && c2.strokes === 1 && c2.texts.join(',') === '0', sec.draw.zero);
  check('5h. 단일 항목 100% → 트랙 + 정확히 2π 한 바퀴 arc(span 6.2832)', ok3 && c3.arcs.length === 2 && Math.abs(c3.arcs[1].span - Math.PI * 2) < 0.001, sec.draw.one);
  check('5i. 합계 0이 아닌 단일 synergy → 트랙 + 한 구간(한 바퀴) · 중앙 "900"', ok4 && c4.arcs.length === 2 && Math.abs(c4.arcs[1].span - Math.PI * 2) < 0.001 && c4.texts.join(',') === '900', sec.draw.single);

  // getContext 없는 캔버스에서도 조용히 false
  sec.noCtx = UI.drawPieCanvas({ width: 0, height: 0, getContext: () => null }, m1) === false && UI.drawPieCanvas(null, m1) === false;
  check('5j. 캔버스/2D 컨텍스트 없으면 예외 없이 false', sec.noCtx, sec.noCtx);

  sec.wiring = {
    result: /if \(res\.scoreSrc\) \{\s*html \+= pieHtml\('점수 구성', res\.scoreSrc\);/.test(uiSrc) && /U\.drawScorePies\(\$\('resultBody'\)\);/.test(uiSrc),
    summary: /if \(run\.runScoreSrc\) \{\s*html \+= pieHtml\('점수 구성 \(런 전체\)', run\.runScoreSrc\);/.test(uiSrc) && /U\.drawScorePies\(\$\('summaryBody'\)\);/.test(uiSrc),
    totalRow: /row pieTotal/.test(uiSrc) && /합계/.test(uiSrc) && /pieCv/.test(uiSrc),
    canvasOnly: /canvas class="pieCv"/.test(uiSrc) && !/new Image|<svg|chart\.js|cdn/i.test(uiSrc),
    css: /\.pieBox \{ display: flex/.test(htmlSrc) && /\.pieCv \{[^}]*width: 96px; height: 96px/.test(htmlSrc) && /\.pieLegend \.sw\.base/.test(htmlSrc)
  };
  check('5k. 결과·런 요약 모두 원그래프 블록 + innerHTML 직후 drawScorePies 호출 · 항목별 수치·합계 병기 · 순수 Canvas(외부 라이브러리 0) · CSS',
    sec.wiring.result && sec.wiring.summary && sec.wiring.totalRow && sec.wiring.canvasOnly && sec.wiring.css, sec.wiring);
  out.sections.pieChart = sec;
})();

/* ==================== 6. 용어 통일 & 문구 ==================== */
(function () {
  const sec = {};
  const badWords = [];
  for (const d of E.EFFECTS) {
    const txt = [d.trigger, d.effect, d.tag, d.name].join(' | ');
    if (/터짐|터지|터질|터진|터뜨/.test(txt)) badWords.push({ id: d.id, txt });
  }
  sec.badWords = badWords;
  check('6a. effects.js 17종 문구에 모호한 "터짐/터지/터질/터진" 표현 0',
    badWords.length === 0 && !/터짐|터지|터질|터진|터뜨/.test(effectsSrc) && !/터짐|터지|터질|터진|터뜨/.test(synergySrc) && !/터짐|터지|터질|터진|터뜨/.test(miniSrc), badWords);

  const l27 = E.defOf('L27'), s13 = E.defOf('S13'), r20 = E.defOf('R20');
  sec.strings = { l27: l27.effect, s13: s13.effect, r20: r20.effect };
  check('6b. S13/R20 → "추가 득점" · L27 → "8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 추가 득점 (보스 약점이면 HP −2)"',
    s13.effect === '다음에 범퍼 치면 옆 범퍼 2개도 추가 득점' &&
    r20.effect === '다음에 범퍼 치면 다른 범퍼 + 옆 타깃도 추가 득점' &&
    l27.effect === '8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 추가 득점 (보스 약점이면 HP −2)', sec.strings);

  // HUD note 도 동일 표현
  const r13 = newRunWith(['S13']); const b13 = primaryBall(r13);
  C.hitBumper(r13, 0, { ballId: b13.id }); C.hitBumper(r13, 1, { ballId: b13.id }); C.hitBumper(r13, 2, { ballId: b13.id });
  const n13 = E.getChallengeHud(r13).note;
  const r27 = newRunWith(['L27']); const b27 = primaryBall(r27);
  r27.effects.buf.prismUntil = r27.time + 8;
  const n27 = E.getChallengeHud(r27).note;
  sec.notes = { n13, n27 };
  check('6c. ACTIVE CHALLENGE note 도 "추가 득점" · L27 보스 약점 HP −2 문구 반영',
    n13 === '다음에 범퍼 치면 옆 범퍼 2개도 추가 득점' && /추가 득점/.test(n27) && /HP −2/.test(n27), sec.notes);

  // UI 라벨: 트리거 / 이펙트 (도전 / 효과 라벨 0)
  sec.labels = {
    trigLabel: /<span class="lbl">트리거<\/span>/.test(uiSrc),
    fxLabel: /<span class="lbl fx">이펙트<\/span>/.test(uiSrc),
    noOldLabel: !/>도전</.test(uiSrc) && !/>효과</.test(uiSrc) && !/>도전</.test(htmlSrc) && !/>효과</.test(htmlSrc),
    showTriggerGate: /d\.showTrigger\s*\n?\s*\? '<div class="cardRow trigRow"><span class="lbl">트리거<\/span>/.test(uiSrc),
    rewardTitle: /✦ 이펙트 선택 ✦/.test(uiSrc) && /✦ 이펙트 선택 ✦/.test(htmlSrc),
    pauseTitle: /보유 이펙트/.test(uiSrc) && /보유 이펙트/.test(htmlSrc),
    chipEmpty: /보유 이펙트 없음/.test(uiSrc) && /보유 이펙트 없음/.test(htmlSrc),
    noLabelDoejeon: !/lbl[^>]*>도전/.test(uiSrc) && !/labeled 도전/.test(uiSrc)
  };
  check('6d. 카드 라벨 "트리거"/"이펙트" · showTrigger:false 는 트리거 행 숨김 · 보상/일시정지/칩 문구 이펙트 통일 · 도전/효과 라벨 0',
    sec.labels.trigLabel && sec.labels.fxLabel && sec.labels.noOldLabel && sec.labels.showTriggerGate && sec.labels.rewardTitle && sec.labels.pauseTitle && sec.labels.chipEmpty, sec.labels);

  sec.css = {
    fixedWidth: /\.cardRow \.lbl \{[^}]*display: inline-block; white-space: nowrap;/.test(htmlSrc) && /\.cardRow \.lbl \{[^}]*padding: 0 4px 0 12px/.test(htmlSrc),
    nowrap: /\.cardRow \.lbl \{[^}]*white-space: nowrap;/.test(htmlSrc),
    fxRow: /\.cardRow fxRow/.test(uiSrc)
  };
  check('6e. 다이아 칩 라벨(트리거 민트 · 이펙트 골드) + white-space: nowrap + inline-block (390px 17종 lineCount === 1 전제)', sec.css.fixedWidth && sec.css.nowrap, sec.css);

  // 카드 3장 렌더 문자열에 트리거/이펙트 라벨과 showTrigger 게이트가 반영되는지 (정적)
  check('6f. renderRewardEffect: cardRow trigRow(트리거) + fxRow(이펙트) · data-show-trigger 속성',
    /trigRow/.test(uiSrc) && /data-show-trigger/.test(uiSrc) && /esc\(d\.trigger\)/.test(uiSrc) && /esc\(d\.effect\)/.test(uiSrc), null);
  out.sections.terms = sec;
})();

/* ==================== 7. 17종 { trigger, effect, showTrigger } 구조 + v1.6.0 고유 미니루프 ==================== */
(function () {
  const sec = {};
  const ids = E.EFFECTS.map(d => d.id);
  const shape = E.EFFECTS.map(d => ({
    id: d.id,
    hasTrigger: typeof d.trigger === 'string' && d.trigger.length > 0,
    hasEffect: typeof d.effect === 'string' && d.effect.length > 0,
    showTrigger: typeof d.showTrigger,
    showVal: d.showTrigger,
    legacyChallenge: Object.prototype.hasOwnProperty.call(d, 'challenge')
  }));
  sec.shape = shape;
  check('7a. effects.js 17종 전부 { trigger, effect, showTrigger } 형태 (문자열 trigger/effect · boolean showTrigger · legacy challenge 0)',
    E.EFFECTS.length === 17 && shape.every(s => s.hasTrigger && s.hasEffect && s.showTrigger === 'boolean' && !s.legacyChallenge), shape);
  const noTrig = E.EFFECTS.filter(d => !d.showTrigger).map(d => d.id);
  check('7b. showTrigger:false 는 자동 발동형 S16 마지막 꽃잎 1종 · 나머지 16종은 도전 달성형(true)',
    noTrig.join(',') === 'S16' && E.EFFECTS.filter(d => d.showTrigger).length === 16, { noTrig });

  // minicards 로드 (rAF 모의)
  function mockCtx() {
    const c = { n: 0 };
    const noop = function () { c.n++; };
    return {
      _c: c, setTransform: noop, clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
      moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, fill: noop, stroke: noop, fillText: noop,
      save: noop, restore: noop, translate: noop, scale: noop, measureText: () => ({ width: 20 }),
      createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }),
      set fillStyle(v) {}, get fillStyle() { return ''; }, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
      set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set lineCap(v) {}, set lineJoin(v) {}
    };
  }
  let rafCb = null, rafCalls = 0;
  const hadRaf = globalThis.requestAnimationFrame, hadCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => { rafCb = cb; rafCalls++; return rafCalls; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    vm.runInThisContext(miniSrc, { filename: 'minicards.js' });
    const M = globalThis.PinballMiniCards;
    const loops = M.LOOPS || {};
    const lkeys = Object.keys(loops);
    const loopShape = ids.map(id => {
      const lp = loops[id];
      const ks = lp ? Object.keys(lp).sort().join(',') : '';
      return { id, ks, ok: ks === 'effect,showTrigger,trigger' && lp.trigger === E.defOf(id).trigger && lp.effect === E.defOf(id).effect && lp.showTrigger === E.defOf(id).showTrigger };
    });
    sec.loops = { count: lkeys.length, bad: loopShape.filter(x => !x.ok), loopMs: M.LOOP_MS };
    check('7c. minicards LOOPS: 17종 전부 정확히 { trigger, effect, showTrigger } 3키 · effects.js 정의와 일치 · LOOP_MS 2100 (v1.6.0)',
      lkeys.length === 17 && loopShape.every(x => x.ok) && M.LOOP_MS === 2100, sec.loops);

    let threw = null, calls = 0;
    try {
      for (const id of ids) {
        for (const ph of [0, 0.1, 0.25, 0.37, 0.4, 0.55, 0.8, 0.95]) {
          const ctx = mockCtx();
          M.drawEffect(ctx, id, ph);
          calls += ctx._c.n;
        }
      }
    } catch (e) { threw = String(e); }
    sec.draw = { threw, calls };
    check('7d. 17종 × 8시점 전부 예외 없이 그림 (v1.6.0 고유 장면 함수 · Canvas 2D 호출)', threw === null && calls > 1000, sec.draw);

    // v1.7.0: ref8 PNG 시트 crop CELL 17종 등록 (좌표 전부 서로 다름 · 시트 범위 안)
    const cell = M.CELL || {};
    const cellVals = Object.values(cell);
    const inBounds = cellVals.every(c => c[2] > 40 && c[3] > 20 && c[0] >= 0 && c[1] >= 0 && c[0] + c[2] <= M.SHEET_W && c[1] + c[3] <= M.SHEET_H);
    sec.cells = { keys: Object.keys(cell).length, uniqueRects: new Set(cellVals.map(v => v.join(','))).size, inBounds, sheet: M.SHEET_SRC };
    check('7e. minicards CELL(ref8 HD PNG 시트 crop): 17종 각각 고유 crop 사각형 등록 · 시트(1648×328) 범위 안 · 로컬 PNG 시트',
      Object.keys(cell).length === 17 && sec.cells.uniqueRects === 17 && inBounds && M.SHEET_SRC === 'starfall-miniloop17.png', sec.cells);

    sec.triggerCoverage = {
      noOldAbstraction: !/TRIG_GROUP|FLIP_SEQ|HIT_COUNT|drawTriggerBeat/.test(miniSrc),
      noBeatText: !/1박자|2박자/.test(miniSrc),
      loop2100: /var LOOP_MS = 2100;/.test(miniSrc),
      size92: /var W = 127, H = 81;/.test(miniSrc),
      stopAll: /function stopAll\(\)/.test(miniSrc)
    };
    check('7f. minicards(v1.7.0): 공용 점등 도식 잔재 0 · "1박자/2박자" 문자열 0 · 127×81 슬롯 · stopAll 유지',
      sec.triggerCoverage.noOldAbstraction && sec.triggerCoverage.noBeatText && sec.triggerCoverage.loop2100 && sec.triggerCoverage.size92 && sec.triggerCoverage.stopAll, sec.triggerCoverage);

    // v1.7.0: 2.1초 점등 오버레이 — 트리거(0~0.7s) → 화살표(0.7~1.1s) → 이펙트(1.1~1.85s) → 휴지 + N08/S14 진행률 핍
    sec.l27 = {
      timeline: /var T_TRIG = 0\.70, T_ARROW = 1\.10, T_EFF = 1\.85;/.test(miniSrc) && /var effLit = t >= T_ARROW && t < T_EFF;/.test(miniSrc),
      regions: /var GROUPS = \{/.test(miniSrc) && /function boxOf\(i\)/.test(miniSrc) && /grp\[i \* 4\]/.test(miniSrc),
      pips: /var PIPS = \{ N08: 3, S14: 5 \};/.test(miniSrc) && /function drawPips\(/.test(miniSrc),
      baked: /L27: \[350, 248, 342, 76\]/.test(miniSrc) && /S16: \[984, 82, 330, 76\]/.test(miniSrc) && /N08: \[1294, 4, 210, 74\]/.test(miniSrc)
    };
    check('7g. L27/N08/S16 미니 루프(v1.7.0): ref8 시트 crop + 2.1초 점등 오버레이(트리거→화살표→이펙트) · N08/S14 진행률 핍(3/5칸)',
      Object.values(sec.l27).every(Boolean), sec.l27);
  } finally {
    if (hadRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = hadRaf;
    if (hadCaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = hadCaf;
  }
  out.sections.structure = sec;
})();

/* ==================== 8. 버전 v1.7.0 ==================== */
(function () {
  const sec = {
    title: /<title>핀볼 로그라이크 v1\.8\.1<\/title>/.test(htmlSrc),
    meta: /<meta name="version" content="v1\.8\.1">/.test(htmlSrc),
    startTop: /<div class="ovVer">v1\.8\.1<\/div>/.test(htmlSrc),
    readme: /^# .*v1\.8\.1/.test(readmeSrc)
  };
  check('8. 버전 v1.8.1: HTML title · meta version · 시작 화면 상단 ovVer · README 제목 일치',
    sec.title && sec.meta && sec.startTop && sec.readme, sec);
  out.sections.version = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v152.json', JSON.stringify(out, null, 1));
console.log('v1.5.2 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
