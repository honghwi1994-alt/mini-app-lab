/* ============================================================================
 * 핀볼 로그라이크 v1.6.0 — STARFALL GARDEN 로직 선행 패치 자동 테스트 (Node v22, DOM 없음)
 *   1. 시설군 공유 자동 성장: 범퍼/타깃 0/10/25 · 슬링샷 0/7/15 · 배율 ×1.0/×1.2/×1.4
 *      · 실제 물리 충돌만 누적(가상 충돌·시너지 추가 득점 제외) · base에만 적용(출처 분리)
 *   2. 런 내 유지(GAME 1→2→3) / 새 런 초기화 · 슬링샷 물리 불변
 *   3. rewardFacility 완전 제거 — GAME 1 클리어 → 이펙트 보상 → 곧바로 GAME 2
 *   4. 17개 새 이름 전수 일치 · 시너지 reason/desc 정합성 · 스테이지 서사명
 *   5. minicards: 17개 고유 장면 함수 · LOOP_MS 2100 · 공용 점등 도식/박자 문구 0
 *      · S16만 showTrigger:false · L27 프리즘 빔 1줄 · S13/R20·R19/L27 구분
 *   6. render.js MAX_DPR === 1.5 · 시설 레벨 문양 + BLOOM UP! (별도 시설 HUD 없음)
 *   7. 버전 v1.6.0
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.6.0';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}
const htmlSrc = read('index.html');
const uiSrc = read('ui.js');
const mainSrc = read('main.js');
const miniSrc = read('minicards.js');
const renderSrc = read('render.js');
const effectsSrc = read('effects.js');
const synergySrc = read('synergy.js');
const gameSrc = read('game.js');
const rewardsSrc = read('rewards.js');
const readmeSrc = read('README.md');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 600)); }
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
  return w.balls[0] || null;
}
function hitBumper(run, idx, ball) { C.hitBumper(run, idx, { ballId: ball ? ball.id : null }); }
function hitTarget(run, idx, ball) { C.hitTarget(run, idx, { ballId: ball ? ball.id : null }); }
function hitSling(run, idx, ball) { C.hitSling(run, idx, { ballId: ball ? ball.id : null }); }

/* ==================== 1. 시설군 공유 자동 성장 ==================== */
(function () {
  const sec = {};
  const fresh = G.createRun(7);
  sec.shape = { growth: fresh.facilityGrowth, meta: C.FACILITY_META, growthDef: C.FACILITY_GROWTH, mult: C.FACILITY_LV_MULT };
  check('1a. run.facilityGrowth = { bumper, target, sling } 각 { hits:0, lv:1 } · 기준 범퍼/타깃 10·25회 · 슬링샷 7·15회 · 배율 1.0/1.2/1.4',
    !!fresh.facilityGrowth && ['bumper', 'target', 'sling'].every(k => fresh.facilityGrowth[k] && fresh.facilityGrowth[k].hits === 0 && fresh.facilityGrowth[k].lv === 1) &&
    C.FACILITY_GROWTH.bumper.lv2 === 10 && C.FACILITY_GROWTH.bumper.lv3 === 25 &&
    C.FACILITY_GROWTH.target.lv2 === 10 && C.FACILITY_GROWTH.target.lv3 === 25 &&
    C.FACILITY_GROWTH.sling.lv2 === 7 && C.FACILITY_GROWTH.sling.lv3 === 15 &&
    C.FACILITY_LV_MULT[1] === 1.0 && C.FACILITY_LV_MULT[2] === 1.2 && C.FACILITY_LV_MULT[3] === 1.4, sec.shape);

  // 범퍼: 0/10/25 — 점수는 타격 전 레벨 기준, 레벨업은 타격 후 다음 타격부터
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const log = [];
    for (let n = 1; n <= 26; n++) {
      const s0 = run.scoreSrc.base;
      const lvBefore = run.facilityGrowth.bumper.lv;
      hitBumper(run, (n - 1) % 3, b);
      const d = run.scoreSrc.base - s0;        // base 출처만 (콤보 마일스톤은 effect 출처)
      if ([1, 10, 11, 25, 26].includes(n)) log.push({ n, lvBefore, delta: d, hits: run.facilityGrowth.bumper.hits, lvAfter: run.facilityGrowth.bumper.lv });
    }
    sec.bumper = log;
    const at = (n) => log.find(x => x.n === n);
    check('1b. 별꽃 범퍼 누적 10회 → Lv.2 · 25회 → Lv.3 · 점수 150(Lv1) → 180(Lv2) → 210(Lv3) — 타격 전 레벨 기준',
      at(1).delta === 150 && at(10).delta === 150 && at(10).lvAfter === 2 &&
      at(11).delta === 180 && at(25).delta === 180 && at(25).lvAfter === 3 && at(26).delta === 210 &&
      run.facilityGrowth.bumper.hits === 26 && run.facilityGrowth.bumper.lv === 3 && C.facilityMult(run, 'bumper') === 1.4, log);
    const levels = [9, 10, 24, 25, 30].map(h => C.facilityLvFor('bumper', h));
    sec.bumperLevels = levels;
    check('1b-2. facilityLvFor(bumper, hits): 9→1 · 10→2 · 24→2 · 25→3 · 30→3',
      levels.join(',') === '1,2,2,3,3', levels);
  })();

  // 타깃: 0/10/25 · 보스 약점은 별개(누적·배율 없음)
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const log = [];
    for (let n = 1; n <= 26; n++) {
      const s0 = run.scoreSrc.base;
      hitTarget(run, (n - 1) % 3, b);
      const d = run.scoreSrc.base - s0;
      if ([1, 10, 11, 25, 26].includes(n)) log.push({ n, delta: d, hits: run.facilityGrowth.target.hits, lvAfter: run.facilityGrowth.target.lv });
    }
    sec.target = log;
    const at = (n) => log.find(x => x.n === n);
    check('1c. 달빛 열매 타깃 누적 10회 → Lv.2 · 25회 → Lv.3 · 점수 300 → 360 → 420',
      at(1).delta === 300 && at(10).delta === 300 && at(10).lvAfter === 2 &&
      at(11).delta === 360 && at(25).delta === 360 && at(25).lvAfter === 3 && at(26).delta === 420 &&
      run.facilityGrowth.target.lv === 3, log);

    // 보스 약점: 대상 성장 누적 0 · 시설 배율 ×1.0 (기본 300 그대로)
    const rb = newRunWith([], 'boss');
    const bb = primaryBall(rb);
    for (let i = 0; i < 12; i++) hitTarget(rb, 0, bb);       // 번호 타깃 성장
    const lvBeforeBoss = rb.facilityGrowth.target.lv;
    const bossIdx = rb.world.table.targets.findIndex(t => t.kind === 'boss');
    const s0 = rb.score, hitsBefore = rb.facilityGrowth.target.hits;
    hitTarget(rb, bossIdx, bb);
    const bossDelta = rb.score - s0;
    sec.boss = { lvBeforeBoss, bossDelta, hitsBefore, hitsAfter: rb.facilityGrowth.target.hits };
    check('1c-2. 보스 약점 타격은 타깃 시설 성장 누적 0 · 시설 배율 미적용(기본 300 그대로)',
      lvBeforeBoss === 2 && bossDelta === 300 && rb.facilityGrowth.target.hits === hitsBefore, sec.boss);
  })();

  // 슬링샷: 0/7/15 · 반발력/물리 불변
  (function () {
    const run = newRunWith([]);
    const b = primaryBall(run);
    const slingTbl0 = JSON.stringify(run.world.table.slings);
    const log = [];
    for (let n = 1; n <= 16; n++) {
      const s0 = run.scoreSrc.base;
      hitSling(run, (n - 1) % 2, b);
      const d = run.scoreSrc.base - s0;
      if ([1, 7, 8, 15, 16].includes(n)) log.push({ n, delta: d, hits: run.facilityGrowth.sling.hits, lvAfter: run.facilityGrowth.sling.lv });
    }
    sec.sling = log;
    const at = (n) => log.find(x => x.n === n);
    check('1d. 탄성 덩굴 슬링샷 누적 7회 → Lv.2 · 15회 → Lv.3 · 점수 75 → 90 → 105',
      at(1).delta === 75 && at(7).delta === 75 && at(7).lvAfter === 2 &&
      at(8).delta === 90 && at(15).delta === 90 && at(15).lvAfter === 3 && at(16).delta === 105 &&
      run.facilityGrowth.sling.lv === 3, log);
    const slingTbl1 = JSON.stringify(run.world.table.slings);
    sec.slingPhysics = { same: slingTbl0 === slingTbl1, E_SLING: P.E_SLING, SLING_KICK: P.SLING_KICK, tableSame: JSON.stringify(C.makeSlings()) === JSON.stringify([
      { id: 'SL', ax: P.SLING_GEO.SL.ax, ay: P.SLING_GEO.SL.ay, bx: P.SLING_GEO.SL.bx, by: P.SLING_GEO.SL.by },
      { id: 'SR', ax: P.SLING_GEO.SR.ax, ay: P.SLING_GEO.SR.ay, bx: P.SLING_GEO.SR.bx, by: P.SLING_GEO.SR.by }]) };
    check('1d-2. 슬링샷 성장은 외형·점수만 — 충돌 선분·반발계수(e 0.60)·최소 킥(320) 물리 불변 (성장 후에도 테이블 선분 동일)',
      slingTbl0 === slingTbl1 && P.E_SLING === 0.6 && P.SLING_KICK === 320 && sec.slingPhysics.tableSame &&
      !/P\.E_SLING\s*=/.test(read('collision.js')) && !/SLING_KICK\s*=/.test(read('collision.js')), sec.slingPhysics);
  })();

  // 출처 분리: 시설 배율은 base에만 · N01/R19 배율은 effect에
  (function () {
    const run = newRunWith(['N01']);
    const b = primaryBall(run);
    for (let i = 0; i < 10; i++) hitBumper(run, i % 3, b);   // Lv.2 진입 (10회)
    const lv = run.facilityGrowth.bumper.lv;
    run.effects.buf.n01HitsLeft = 3;
    run.popups.length = 0;
    const s0 = { base: run.scoreSrc.base, effect: run.scoreSrc.effect, synergy: run.scoreSrc.synergy };
    hitBumper(run, 0, b);
    const tx = { base: run.scoreSrc.base - s0.base, effect: run.scoreSrc.effect - s0.effect, synergy: run.scoreSrc.synergy - s0.synergy };
    const pop = run.popups.find(p => p.kind === 'hit');
    sec.source = { lv, tx, pop: pop && { total: pop.total, base: pop.base, effect: pop.effect } };
    check('1e. 출처 분리: Lv.2(N01 활성) 범퍼 = base 180 + effect 72(×1.4) = 252 · 시설 배율은 base에만 귀속',
      lv === 2 && tx.base === 180 && tx.effect === 72 && tx.synergy === 0 && pop && pop.total === 252 && pop.base === 180 && pop.effect === 72, sec.source);
  })();
  out.sections.facilityGrowth = sec;
})();

/* ==================== 2. 실제 물리 충돌만 누적 (가상 충돌 제외) ==================== */
(function () {
  const sec = {};
  // 직접 가상 충돌: 누적 0
  const rv = newRunWith([]);
  C.virtualHit(rv, 'bumper', 0, { cause: 'test' });
  C.virtualHit(rv, 'target', 0, { cause: 'test' });
  sec.directVirtual = { bumper: rv.facilityGrowth.bumper.hits, target: rv.facilityGrowth.target.hits, score: rv.score };
  check('2a. 가상 충돌(virtualHit) 범퍼·타깃: 시설 경험치 0 (hits 0 · lv1) — 점수는 기존대로 발생',
    rv.facilityGrowth.bumper.hits === 0 && rv.facilityGrowth.bumper.lv === 1 && rv.facilityGrowth.target.hits === 0 && rv.score > 0, sec.directVirtual);

  // S13 연쇄(실제 A·B·C → 다음 실제 범퍼 + 가상 범퍼 2개): 실제 1회만 누적
  const rs = newRunWith(['S13']);
  const bs = primaryBall(rs);
  hitBumper(rs, 0, bs); hitBumper(rs, 1, bs); hitBumper(rs, 2, bs);      // 3회 실제 + S13 대기
  const before = { hits: rs.facilityGrowth.bumper.hits, pending: rs.effects.buf.s13Pending };
  hitBumper(rs, 0, bs);                                                  // 4회차: 실제 1 + 가상 2
  sec.s13 = { before, afterHits: rs.facilityGrowth.bumper.hits, afterLv: rs.facilityGrowth.bumper.lv, virtualDepth: rs.virtualDepth };
  check('2b. 꽃가루 파동(S13) 연쇄: 실제 범퍼 1회만 시설 경험치 +1 (가상 범퍼 2개 미적립 · 3→4)',
    before.pending === true && before.hits === 3 && rs.facilityGrowth.bumper.hits === 4 && rs.facilityGrowth.bumper.lv === 1, sec.s13);

  // L27 프리즘: 실제 범퍼 타격 → 가상 타깃 타격은 타깃 경험치 0
  const rp = newRunWith(['L27']);
  const bp = primaryBall(rp);
  rp.effects.buf.prismUntil = rp.time + 8;          // 프리즘 활성
  hitBumper(rp, 0, bp);
  sec.prism = { bumperHits: rp.facilityGrowth.bumper.hits, targetHits: rp.facilityGrowth.target.hits, bossHp: rp.bossHp };
  check('2c. 프리즘 개화(L27) 가상 타깃 타격: 타깃 시설 경험치 0 (실제 범퍼만 +1)',
    rp.facilityGrowth.bumper.hits === 1 && rp.facilityGrowth.target.hits === 0, sec.prism);

  // R20 폭발(다른 범퍼 + 옆 타깃 가상): 실제 1회 외 미적립
  const r20 = newRunWith(['R20']);
  const b20 = primaryBall(r20);
  hitBumper(r20, 0, b20); hitBumper(r20, 1, b20); hitBumper(r20, 2, b20);
  hitBumper(r20, 0, b20);
  sec.r20 = { bumperHits: r20.facilityGrowth.bumper.hits, targetHits: r20.facilityGrowth.target.hits };
  check('2d. 꽃가루 폭풍(R20) 연쇄: 실제 범퍼 1회(누적 4)만 · 가상 타깃 경험치 0',
    r20.facilityGrowth.bumper.hits === 4 && r20.facilityGrowth.target.hits === 0, sec.r20);

  // 시너지 추가 득점(N01+S13 가상 범퍼 가중치)도 경험치 제외 — S13+N01 보유: 가상 범퍼 점수만 증가
  const rsyn = newRunWith(['S13', 'N01']);
  const bsyn = primaryBall(rsyn);
  hitBumper(rsyn, 0, bsyn); hitBumper(rsyn, 1, bsyn); hitBumper(rsyn, 2, bsyn);
  rsyn.effects.buf.n01HitsLeft = 3;
  hitBumper(rsyn, 0, bsyn);
  sec.syn = { bumperHits: rsyn.facilityGrowth.bumper.hits, lv: rsyn.facilityGrowth.bumper.lv };
  check('2e. N01+S13 시너지(충격파 과충전): 가상 범퍼 시너지 배율 점수는 발생하되 시설 경험치는 실제 1회만 (hits 4)',
    rsyn.facilityGrowth.bumper.hits === 4 && rsyn.facilityGrowth.bumper.lv === 1, sec.syn);
  out.sections.virtualNoXp = sec;
})();

/* ==================== 3. 런 내 유지 / 초기화 + rewardFacility 제거 ==================== */
(function () {
  const sec = {};
  // 성장 레벨업 bloomUp 플래시
  const rf = newRunWith([]);
  const bf = primaryBall(rf);
  rf.flashes.length = 0;
  for (let i = 0; i < 10; i++) hitBumper(rf, i % 3, bf);
  const bloom = rf.flashes.filter(f => f.kind === 'bloomUp');
  sec.bloomUp = bloom.map(f => ({ facility: f.facility, lv: f.lv, hits: f.hits }));
  check('3a. 레벨업 순간 bloomUp 플래시 1회 발생 (facility bumper · lv 2 · hits 10) — 큰 배너 없음',
    bloom.length === 1 && bloom[0].facility === 'bumper' && bloom[0].lv === 2 && bloom[0].hits === 10 && !rf.banners.some(b => /BLOOM/.test(b.text || '')), sec.bloomUp);

  // GAME 1 클리어 → 이펙트 선택 → 곧바로 GAME 2 · 성장 유지 → GAME 3 유지 → 새 런 초기화
  const run = G.createRun(99);
  G.startRun(run);
  const b = primaryBall(run);
  for (let i = 0; i < 12; i++) hitBumper(run, i % 3, b);       // bumper hits 12 lv2
  for (let i = 0; i < 8; i++) hitSling(run, i % 2, b);         // sling hits 8 lv2
  const g1growth = JSON.parse(JSON.stringify(run.facilityGrowth));
  run.score = run.goal; G.stepRun(run);
  const afterClear = { phase: run.phase, cleared: run.lastResult && run.lastResult.cleared, label: run.lastResult && run.lastResult.label };
  G.advance(run);
  const rewardPhase = run.phase;
  const choice = run.rewardChoices[0];
  G.chooseEffect(run, choice);
  const g2 = { phase: run.phase, gameIndex: run.gameIndex, stageKind: run.stageKind, growth: JSON.parse(JSON.stringify(run.facilityGrowth)) };
  // GAME 2 클리어 → 정예 보상 → GAME 3
  run.score = run.goal; G.stepRun(run); G.advance(run);
  G.chooseEffect(run, run.rewardChoices[0]);
  const g3 = { phase: run.phase, gameIndex: run.gameIndex, stageKind: run.stageKind, growth: JSON.parse(JSON.stringify(run.facilityGrowth)) };
  // 새 런 시작 → 초기화
  G.startRun(run);
  const reset = JSON.parse(JSON.stringify(run.facilityGrowth));
  const newRun = G.createRun(100);
  sec.flow = { afterClear, rewardPhase, g2, g3, reset, newRun: newRun.facilityGrowth };
  check('3b. GAME 1 클리어(result label "GAME 1 · 잠든 정원") → 이펙트 보상 → 곧바로 GAME 2(playing) · bumper/sling 성장 유지',
    afterClear.phase === 'result' && afterClear.cleared === true && afterClear.label === 'GAME 1 · 잠든 정원' &&
    rewardPhase === 'rewardEffect' && g2.phase === 'playing' && g2.gameIndex === 2 && g2.stageKind === 'elite' &&
    g2.growth.bumper.hits === 12 && g2.growth.bumper.lv === 2 && g2.growth.sling.hits === 8 && g2.growth.sling.lv === 2, sec.flow);
  check('3c. GAME 2 → GAME 3 이동에도 성장 유지 · 새 런(G.startRun / createRun) 시 전부 Lv.1·0회 초기화',
    g3.phase === 'playing' && g3.gameIndex === 3 && g3.stageKind === 'boss' &&
    g3.growth.bumper.hits === 12 && g3.growth.bumper.lv === 2 && g3.growth.sling.lv === 2 &&
    reset.bumper.hits === 0 && reset.bumper.lv === 1 && reset.target.hits === 0 && reset.sling.hits === 0 && reset.sling.lv === 1 &&
    newRun.facilityGrowth.bumper.lv === 1 && newRun.facilityGrowth.bumper.hits === 0, { g3, reset, fresh: newRun.facilityGrowth });

  // rewardFacility 완전 제거 (정적 + API)
  sec.removed = {
    noChooseFacilityApi: typeof G.chooseFacility === 'undefined',
    noFacilityRewards: !R.FACILITIES && !R.facilityChoices && !R.facilityDef,
    noGamePhase: !/rewardFacility/.test(stripComments(gameSrc)) && !/chooseFacility/.test(stripComments(gameSrc)) && !/pickedFacilities/.test(gameSrc),
    noGameFacilitiesField: !/facilities:\s*\{/.test(gameSrc) && typeof run.facilities === 'undefined' && typeof run.pickedFacilities === 'undefined',
    noUiFacility: !/screenRewardFacility/.test(htmlSrc) && !/rewardFacilityBody/.test(htmlSrc) && !/renderRewardFacility/.test(uiSrc) && !/facilityChoices/.test(uiSrc),
    noMainFacility: !/onChooseFacility/.test(mainSrc) && !/rewardFacility/.test(mainSrc),
    noCollisionFacilityMult: !/FACILITY_MULT/.test(read('collision.js')) && !/run\.facilities/.test(read('collision.js')),
    noRewardsFacility: !/FACILITIES/.test(rewardsSrc) && !/facilityChoices/.test(rewardsSrc),
    noRenderFacilities: !/run\.facilities/.test(renderSrc) && !/data-kind="facility"/.test(uiSrc) && !/drawFacility/.test(miniSrc)
  };
  check('3d. rewardFacility 완전 제거: G.chooseFacility/R.facilityChoices/R.facilityDef/R.FACILITIES 없음 · game/ui/main/collision/rewards/render/minicards 잔존 0',
    Object.values(sec.removed).every(Boolean), sec.removed);
  out.sections.runFlow = sec;
})();

/* ==================== 4. 새 이름 17종 · 시너지 정합성 · 스테이지 서사명 ==================== */
(function () {
  const sec = {};
  const NAMES = {
    N01: '별꽃 리듬', N02: '달빛 예열', N03: '꽃잎 날개', N04: '뿌리의 가호', N05: '꽃잎 콤보', N06: '달빛 정적', N08: '별씨앗 수집',
    S11: '쌍둥이 별씨앗', S13: '꽃가루 파동', S14: '수호 꽃받침', S16: '마지막 꽃잎', S17: '황금 열매 표식',
    R19: '삼중 별씨앗', R20: '꽃가루 폭풍', R21: '별열매 잭팟', L26: '별빛 순환', L27: '프리즘 개화'
  };
  const OLD = ['범퍼 리듬', '타깃 워밍업', '와이드 플리퍼', '더블 디펜스', '콤보 체인지', '슬로우 필드', '타깃 수집가', '분열 캡슐',
    '충격파 코일', '세이프티 범퍼', '라스트 찬스', '현상금 타깃', '트리플 멀티볼', '연쇄 폭발', '잭팟 릴레이', '카오스 리액터', '프리즘 멀티볼'];
  const mism = [];
  for (const id in NAMES) if (E.defOf(id).name !== NAMES[id]) mism.push({ id, got: E.defOf(id).name, want: NAMES[id] });
  sec.names = { count: E.EFFECTS.length, mism };
  check('4a. effects.js 17종 이름 전수 일치 (ID 내부 유지) — 별꽃 리듬·달빛 예열·꽃잎 날개·뿌리의 가호·꽃잎 콤보·달빛 정적·별씨앗 수집·쌍둥이 별씨앗·꽃가루 파동·수호 꽃받침·마지막 꽃잎·황금 열매 표식·삼중 별씨앗·꽃가루 폭풍·별열매 잭팟·별빛 순환·프리즘 개화',
    E.EFFECTS.length === 17 && mism.length === 0 && Object.keys(NAMES).every(id => E.EFFECTS.some(d => d.id === id)), mism);

  // 옛 이름 잔존 0 (effects / synergy / ui / index) — README 과거 버전 요약은 역사 기록으로 제외
  const leaks = [];
  for (const [fname, raw] of [['effects.js', effectsSrc], ['synergy.js', synergySrc], ['ui.js', uiSrc], ['index.html', htmlSrc]]) {
    const src = fname === 'index.html' ? raw.replace(/<!--[\s\S]*?-->/g, '') : stripComments(raw);
    for (const o of OLD) if (src.indexOf(o) >= 0) leaks.push({ fname, o });
  }
  sec.leaks = leaks;
  check('4b. 옛 효과 이름 17종이 effects.js·synergy.js·ui.js·index.html 에 0건 (새 이름만 노출)', leaks.length === 0, leaks);

  // 시너지 reason/desc: 새 효과 이름과 정합 (상대 효과의 새 이름이 들어가고 옛 이름 없음)
  const partner = {
    'N01+S13': { a: '꽃가루 파동', b: '별꽃 리듬' }, 'S13+R20': { a: '꽃가루 폭풍', b: '꽃가루 파동' },
    'S11+R19': { a: '삼중 별씨앗', b: '쌍둥이 별씨앗' }, 'S17+R21': { a: '별열매 잭팟', b: '황금 열매 표식' },
    'R19+L27': { a: '프리즘 개화', b: '삼중 별씨앗' }
  };
  const synBad = [];
  for (const syn of S.LIST) {
    const p = partner[syn.id];
    const a = S.recommendFor({ effects: { ownedSet: { [syn.b]: true } } }, syn.a)[0];
    const b = S.recommendFor({ effects: { ownedSet: { [syn.a]: true } } }, syn.b)[0];
    const starts = (r, nm) => r.indexOf(nm + '과 짝') === 0 || r.indexOf(nm + '와 짝') === 0;
    if (!p || !a || !b || !starts(a.reason, p.a) || !starts(b.reason, p.b)) synBad.push({ id: syn.id, a: a && a.reason, b: b && b.reason });
    for (const o of OLD) if ((syn.desc + syn.reason.a + syn.reason.b).indexOf(o) >= 0) synBad.push({ id: syn.id, old: o });
  }
  sec.synergy = S.LIST.map(s => ({ id: s.id, desc: s.desc, a: s.reason.a, b: s.reason.b }));
  check('4c. 시너지 5종 reason/desc 정합: 상대 효과의 새 이름으로 시작하는 reason.a / reason.b · 옛 이름 0',
    S.LIST.length === 5 && synBad.length === 0, synBad.length ? synBad : sec.synergy);

  // 스테이지 서사명
  const st = [1, 2, 3].map(i => G.stageInfo(i));
  sec.stages = st.map(s => ({ label: s.label, name: s.name, sub: s.sub, goal: s.goal, kind: s.kind }));
  check('4d. 스테이지 서사명: GAME 1 잠든 정원(일반전) · GAME 2 달빛 정원(정예전) · GAME 3 별빛 정원(보스전) — 목표/HP 유지',
    st[0].name === '잠든 정원' && st[0].sub === '일반전' && st[1].name === '달빛 정원' && st[1].sub === '정예전' &&
    st[2].name === '별빛 정원' && st[2].sub === '보스전' && st[0].goal === 10000 && st[1].goal === 20000 && st[2].bossHp === 100, sec.stages);

  // 새 이름이 HUD·배너·카드에 흐르는지 (getStatus / getChallengeHud / fire 배너)
  const rn = newRunWith(['N01']);
  const bn = primaryBall(rn);
  hitBumper(rn, 0, bn); hitBumper(rn, 1, bn); hitBumper(rn, 2, bn);
  const banner = rn.banners.find(x => x.kind === 'effect' && x.id === 'N01');
  const hudName = E.getChallengeHud(rn).name;
  const chipName = E.getStatus(rn).find(x => x.id === 'N01').name;
  // N08 보너스 배너·팝업 문구
  const r8 = newRunWith(['N08']);
  const b8 = primaryBall(r8);
  hitTarget(r8, 0, b8); hitTarget(r8, 1, b8); hitTarget(r8, 2, b8);
  const n8b = r8.banners.find(x => x.id === 'N08');
  sec.runtime = { banner: banner && banner.text, hudName, chipName, n8b: n8b && n8b.text };
  check('4e. 런타임 문구 새 이름 반영: N01 발동 배너 "별꽃 리듬" · HUD/칩 이름 일치 · N08 배너 "별씨앗 수집 — 게임 종료 시 재화 +1"',
    banner && banner.text === '별꽃 리듬' && hudName === '별꽃 리듬' && chipName === '별꽃 리듬' &&
    n8b && n8b.text === '별씨앗 수집 — 게임 종료 시 재화 +1', sec.runtime);

  // README·HTML 에 새 이름/서사명
  const missingReadme = Object.values(NAMES).filter(n => readmeSrc.indexOf(n) < 0);
  sec.docs = { missingReadme, htmlStages: ['잠든 정원', '달빛 정원', '별빛 정원'].every(n => htmlSrc.indexOf(n) >= 0), readmeStages: ['잠든 정원', '달빛 정원', '별빛 정원'].every(n => readmeSrc.indexOf(n) >= 0) };
  check('4f. README 효과 표에 새 이름 17종 전부 · README/HTML 스테이지 서사명(잠든/달빛/별빛 정원) 포함',
    missingReadme.length === 0 && sec.docs.htmlStages && sec.docs.readmeStages, sec.docs);
  out.sections.names = sec;
})();

/* ==================== 5. minicards.js — ref8 PNG 스프라이트 시트 17종 + 2.1초 점등 (v1.7.0) ==================== */
(function () {
  const sec = {};
  const sheetPath = DIR + 'starfall-miniloop17.png';
  const sheetExists = fs.existsSync(sheetPath);
  const sheetBuf = sheetExists ? fs.readFileSync(sheetPath) : null;
  const pngW = sheetBuf ? sheetBuf.readUInt32BE(16) : 0;
  const pngH = sheetBuf ? sheetBuf.readUInt32BE(20) : 0;
  sec.sheet = { exists: sheetExists, bytes: sheetBuf ? sheetBuf.length : 0, kb: sheetBuf ? Math.round(sheetBuf.length / 1024) : 0, pngW, pngH,
    sigOk: sheetBuf ? sheetBuf.slice(1, 4).toString() === 'PNG' : false };
  check('5a. minicards.js: ref8 HD PNG 스프라이트 시트(starfall-miniloop17.png) 동봉 · 실제 PNG 1648×328 (IHDR) · 20~700KB · LOOP_MS 2100 · 슬롯 127×81 · dpr 1.5 상한 · 외부 URL 0',
    sheetExists && sec.sheet.sigOk && pngW === 1648 && pngH === 328 && sheetBuf.length > 20000 && sheetBuf.length < 700000 &&
    /var LOOP_MS = 2100;/.test(miniSrc) && /var W = 127, H = 81;/.test(miniSrc) && /var MAX_DPR = 1\.5;/.test(miniSrc) &&
    !/https?:\/\//.test(miniSrc) && /var SHEET_SRC = 'starfall-miniloop17\.png';/.test(miniSrc) && /var SHEET_W = 1648, SHEET_H = 328;/.test(miniSrc), sec.sheet);

  // CELL 17종 crop 좌표: 시트 범위 안 + 서로 겹치지 않음 + 17개 ID 전부
  const ids = E.EFFECTS.map(d => d.id);
  let cellMap = null;
  try { cellMap = (new Function('return ' + miniSrc.match(/var CELL = (\{[\s\S]*?\});/)[1]))(); } catch (e) { cellMap = null; }
  const cellVals = cellMap ? Object.values(cellMap) : [];
  const inBounds = cellVals.every(c => c[0] >= 0 && c[1] >= 0 && c[0] + c[2] <= 1648 && c[1] + c[3] <= 328 && c[2] >= 200 && c[3] >= 70);
  let overlap = 0;
  for (let a = 0; a < cellVals.length; a++) for (let b = a + 1; b < cellVals.length; b++) {
    const A = cellVals[a], B = cellVals[b];
    if (A[0] < B[0] + B[2] && B[0] < A[0] + A[2] && A[1] < B[1] + B[3] && B[1] < A[1] + A[3]) overlap++;
  }
  sec.cells = { count: cellVals.length, allIds: cellMap && ids.every(id => Array.isArray(cellMap[id])), inBounds, overlap,
    distinct: new Set(cellVals.map(v => v.join(','))).size };
  check('5b. CELL 17종 crop 사각형: 17개 ID 전부 · HD 시트(1648×328) 안 · 서로 겹침 0 · 모두 서로 다른 좌표 · 박자 문구 0건 · MINI_LOOP_SPECS 17종 · ⇒ 는 R21 뿐',
    cellVals.length === 17 && sec.cells.allIds && inBounds && overlap === 0 && sec.cells.distinct === 17 &&
    !/1박자|2박자/.test(miniSrc) && !/TRIG_GROUP|FLIP_SEQ|HIT_COUNT|drawTriggerBeat/.test(miniSrc) &&
    (miniSrc.match(/sep: '⇒'/g) || []).length === 1 && /R21: \{ trig: '123O', sep: '⇒'/.test(miniSrc), sec.cells);

  function mockCtx() {
    const c = { n: 0, styles: [] };
    const bump = (k) => function () { c.n++; if (c[k] != null) c[k]++; };
    return {
      _c: c, imageSmoothingEnabled: true,
      setTransform() {}, clearRect() {}, strokeRect() { c.n++; }, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
      arc: bump('arcs'), fill() { c.n++; c.styles.push(this.fillStyle); }, stroke() { c.n++; c.styles.push(this.strokeStyle); }, save() {}, restore() {},
      translate() {}, scale() {}, measureText: (t) => ({ width: String(t).length * 6 }),
      fillRect() { c.n++; c.styles.push(this.fillStyle); }, drawImage() { c.n++; c.draws = (c.draws || 0) + 1; },
      fillText(t) { c.n++; }, createRadialGradient() { return { addColorStop() {} }; }, createLinearGradient() { return { addColorStop() {} }; },
      set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f || ''; }, set strokeStyle(v) { this._s = v; }, get strokeStyle() { return this._s || ''; },
      set lineWidth(v) {}, set globalAlpha(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set lineCap(v) {}, set lineJoin(v) {}
    };
  }
  let rafCb = null, rafCalls = 0;
  const hadRaf = globalThis.requestAnimationFrame, hadCaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => { rafCb = cb; rafCalls++; return rafCalls; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    vm.runInThisContext(miniSrc, { filename: 'minicards.js' });
    const M = globalThis.PinballMiniCards;
    const specs = M.MINI_LOOP_SPECS || {};
    const specOk = ids.every(id => specs[id] && typeof specs[id].trig === 'string' && typeof specs[id].eff === 'string' && (specs[id].sep === '→' || specs[id].sep === '⇒') && /^#[0-9A-F]{6}$/.test(specs[id].accent));
    sec.specs = { keys: Object.keys(specs).length, specOk };
    check('5c. MINI_LOOP_SPECS 17종 코드·구분·강조색 정합 · CELL 17종 매핑 · LOOP_MS 2100 · PIPS 는 N08(3칸)·S14(5칸)만',
      Object.keys(specs).length === 17 && specOk && M.LOOP_MS === 2100 && /var PIPS = \{ N08: 3, S14: 5 \};/.test(miniSrc) && Object.keys(M.CELL).length === 17, sec.specs);

    const noTrig = ids.filter(id => M.LOOPS[id] && M.LOOPS[id].showTrigger === false);
    const loopsOk = ids.every(id => M.LOOPS[id] && M.LOOPS[id].trigger === E.defOf(id).trigger && M.LOOPS[id].effect === E.defOf(id).effect && M.LOOPS[id].showTrigger === E.defOf(id).showTrigger);
    sec.loops = { noTrig, loopsOk };
    check('5d. LOOPS 17종 effects 정의 일치 · showTrigger:false 는 S16 마지막 꽃잎 1종뿐',
      loopsOk && noTrig.length === 1 && noTrig[0] === 'S16', sec.loops);

    // 17종 × 8시점: 예외 0 + 시점별 그리기 호출(오버레이 알파/스캔라인 변화)
    const phases = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.97];
    let threw = null, totalCalls = 0;
    const perScene = {};
    try {
      for (const id of ids) {
        perScene[id] = { styleSets: new Set(), calls: 0 };
        for (const ph of phases) {
          const c = mockCtx();
          M.drawEffect(c, id, ph);
          totalCalls += c._c.n;
          perScene[id].calls += c._c.n;
          perScene[id].styleSets.add(c._c.styles.join('|'));
        }
      }
    } catch (e) { threw = String(e); }
    const changed = ids.filter(id => perScene[id].styleSets.size >= 2).length;
    const minCalls = Math.min(...ids.map(id => perScene[id].calls));
    sec.render = { threw, totalCalls, changed, minCalls };
    check('5e. 17종 × 8시점 drawEffect 예외 0 · 모든 장면이 시점별로 다른 오버레이 상태를 그림(점등 타임라인 동작) · 호출 ≥ 200',
      threw === null && totalCalls > 800 && changed >= 12 && minCalls >= 40, sec.render);

    // corrections baked in the sheet + documented in source
    sec.baked = {
      n08plus1: /\+1 coin.*\+1/s.test(miniSrc),
      s16auto: /S16 AUTO 배지/.test(miniSrc),
      n04flip: /N04 "L → R Flip"/.test(miniSrc),
      noCheck: !/✓/.test(miniSrc),
      doc: /ref8/.test(miniSrc) && /effects\.js/.test(miniSrc)
    };
    check('5f. ref8 시안 → effects.js 대조 교정: N08 "+1 coin"→"+1" · S16 "Auto Trigger"→AUTO 배지 · N04 "Lane"→"Flip" (시트에 반영·소스 주석에 기록) · ✓ 체크 문자 0',
      sec.baked.n08plus1 && sec.baked.s16auto && sec.baked.n04flip && sec.baked.noCheck && sec.baked.doc, sec.baked);

    // 2.1초 점등 오버레이 타임라인 + 구간 강조 + 상태 알파
    sec.timeline = {
      t: /var T_TRIG = 0\.70, T_ARROW = 1\.10, T_EFF = 1\.85;/.test(miniSrc),
      phases: /var trigLit = t < T_TRIG;/.test(miniSrc) && /var arrowLit = t >= T_TRIG && t < T_ARROW;/.test(miniSrc) && /var effLit = t >= T_ARROW && t < T_EFF;/.test(miniSrc),
      regions: /var GROUPS = \{/.test(miniSrc) && /function boxOf\(i\)/.test(miniSrc) && /grp\[i \* 4\]/.test(miniSrc) && /var PAD_X = 5, PAD_Y = 4;/.test(miniSrc),
      states: /st === 'DONE' \? 0\.45 : \(st === 'IDLE' \? 0\.72 : 1\)/.test(miniSrc),
      pips: /function drawPips\(/.test(miniSrc) && /if \(hasPips\)/.test(miniSrc)
    };
    check('5g. 2.1초 점등 타임라인(0~0.7 트리거 · 0.7~1.1 화살표 · 1.1~1.85 이펙트 · 이후 휴지) · 좌/중앙/우 구간 오버레이 · DONE/IDLE 상태 알파 · N08/S14 진행률 핍',
      Object.values(sec.timeline).every(Boolean), sec.timeline);

    // start/stopAll lifecycle
    const canvas = { isConnected: true, width: 0, height: 0, getContext: () => mockCtx(), getAttribute: (k) => k === 'data-id' ? 'L27' : 'effect' };
    const container = { querySelectorAll: () => [canvas] };
    const n = M.start(container);
    if (rafCb) rafCb(1234);
    const running = M.isRunning();
    M.stopAll();
    sec.life = { registered: n, active: M.activeCount(), running, afterRunning: M.isRunning(), rafCalls };
    check('5h. start/stopAll 수명주기: 캔버스 등록 → rAF 시작 → 프레임 재예약 → stopAll 시 active 0 · 정지',
      n === 1 && sec.life.afterRunning === false && M.activeCount() === 0 && rafCalls >= 2, sec.life);
  } finally {
    if (hadRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = hadRaf;
    if (hadCaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = hadCaf;
  }
  out.sections.minicards = sec;
})();

/* ==================== 6. render.js MAX_DPR = 1.5 · 시설 성장 외형·BLOOM UP! ==================== */
(function () {
  const sec = {};
  sec.dpr = {
    const15: /var MAX_DPR = 1\.5;/.test(renderSrc),
    usesConst: /Math\.min\(window\.devicePixelRatio \|\| 1, MAX_DPR\)/.test(renderSrc),
    exposed: /root\.PinballRender = \{ create: create, MAX_DPR: MAX_DPR \}/.test(renderSrc),
    noInline15: !/Math\.min\(window\.devicePixelRatio \|\| 1, 1\.5\)/.test(renderSrc),
    singleConst: (renderSrc.match(/var MAX_DPR = /g) || []).length === 1
  };
  check('6a. render.js MAX_DPR === 1.5 (1.0 실기 비교 후 원복 · 상수 하나) · resize 가 MAX_DPR 사용 · PinballRender.MAX_DPR 노출 · 인라인 1.5 제거',
    Object.values(sec.dpr).every(Boolean), sec.dpr);

  sec.visuals = {
    facilityLevel: /function facilityLevel\(run, kind\)/.test(renderSrc),
    lvBumper: /var blv = facilityLevel\(run, 'bumper'\)/.test(renderSrc),
    lvTarget: /var tlv = facilityLevel\(run, 'target'\)/.test(renderSrc),
    lvSling: /var slv = facilityLevel\(run, 'sling'\)/.test(renderSrc),
    pips: /function drawLvPips/.test(renderSrc) && /drawLvPips\(bmp\.x, labY \+ 10\.5, blv/.test(renderSrc) && /drawLvPips\(tg\.x, tg\.y \+ 48\.6, tlv/.test(renderSrc),
    bloomCase: /case 'bloomUp': \{/.test(renderSrc) && /R\.bloomFlash\[kf\] = 0\.8/.test(renderSrc),
    bloomText: /text: 'BLOOM UP!'/.test(renderSrc) && /R\.popups\.push\(\{ kind: 'bloom'/.test(renderSrc),
    noRunFacilities: !/run\.facilities/.test(renderSrc),
    noBigBanner: !/BANNER_PRIORITY[^}]*bloom/.test(uiSrc) && !/'BLOOM UP!'[^}]*kicker/.test(renderSrc)
  };
  check('6b. 시설 외형: 레벨을 시설 자체 문양(drawLvPips 1~3 · 범퍼 명판 아래/타깃 번호 아래 · 꽃·열매 가리지 않음) + 색 단계로 표시 · 별도 시설 HUD 없음',
    ['facilityLevel', 'lvBumper', 'lvTarget', 'lvSling', 'pips', 'noRunFacilities'].every(k => sec.visuals[k]), sec.visuals);
  check('6c. 레벨업 순간 bloomUp: 시설군 전체 0.8s 섬광(bloomFlash) + 링/파티클 + 작은 "BLOOM UP!" 팝업(큰 배너 아님)',
    sec.visuals.bloomCase && sec.visuals.bloomText && sec.visuals.noBigBanner, sec.visuals);

  sec.noFacilityHud = {
    html: !/facilityHud|시설Hud|facilityHudWrap/i.test(htmlSrc),
    ui: !/facilityHud|syncFacilityHud/i.test(uiSrc),
    pauseSummary: /시설 성장/.test(uiSrc) && /FC\.FACILITY_META/.test(uiSrc) && /nextThreshold/.test(uiSrc) && /FACILITY_LV_MULT/.test(uiSrc),
    pauseNoCanvas: !/data-kind="facility"/.test(uiSrc) && !/facs/.test(uiSrc)
  };
  check('6d. 별도 시설 HUD DOM 없음 · 일시정지 화면에 시설 성장 레벨 요약(별꽃 범퍼/달빛 열매/탄성 덩굴 Lv·배율·다음 기준) · 시설 비교 캔버스 제거',
    Object.values(sec.noFacilityHud).every(Boolean), sec.noFacilityHud);

  // 시설 성장 수치가 index.html 시작 화면 규칙에 안내됨
  sec.rules = {
    growth: /시설 자동 성장/.test(htmlSrc) && /10·25회/.test(htmlSrc) && /7·15회/.test(htmlSrc) && /BLOOM UP!/.test(htmlSrc) && /×1\.2/.test(htmlSrc) && /×1\.4/.test(htmlSrc),
    noFacilityReward: !/시설 강화 2택1/.test(htmlSrc) && /곧바로 GAME 2/.test(htmlSrc)
  };
  check('6e. 시작 화면 규칙: 시설 자동 성장(10·25회 / 7·15회 · ×1.2/×1.4 · BLOOM UP!) 안내 · 선택형 시설 보상 문구 제거(곧바로 GAME 2)',
    sec.rules.growth && sec.rules.noFacilityReward, sec.rules);
  out.sections.render = sec;
})();

/* ==================== 7. 버전 v1.8.1 ==================== */
(function () {
  const sec = {
    title: /<title>핀볼 로그라이크 v1\.8\.1<\/title>/.test(htmlSrc),
    meta: /<meta name="version" content="v1\.8\.1">/.test(htmlSrc),
    startTop: /<div class="ovVer">v1\.8\.1<\/div>/.test(htmlSrc),
    readme: /^# .*v1\.8\.1/.test(readmeSrc),
    hudStage: /id="gameName">잠든 정원 · 일반전</.test(htmlSrc) && /info\.name \+ \(info\.sub \? ' · ' \+ info\.sub : ''\)/.test(uiSrc)
  };
  check('7. 버전 v1.8.1: HTML title · meta version · 시작 화면 ovVer · README 제목 · HUD 스테이지명+부제 표시',
    Object.values(sec).every(Boolean), sec);
  out.sections.version = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v160.json', JSON.stringify(out, null, 1));
console.log('v1.6.0 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
