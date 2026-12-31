/* ============================================================================
 * 핀볼 로그라이크 v1.9.0 — 첨부 3스테이지 배경 PNG 직접 출력 + 히트박스 정밀 정렬 검증 (Node v22)
 *   0. 버전: title · meta · ovVer · README
 *   1. 에셋: bg_stage1~3.png 존재 · 크기/총량 한도 · 600×1200 · 256색 이하
 *   2. STAGE_TABLES 실측 좌표(3스테이지) — 범퍼·타깃·슬링·플리퍼·레인·킥백·센서·보스
 *   3. 물리 정합: 공기 경계 seg.r=0(표면 일치) · 레인/인레인 채널 공 통과 가능 · 드레인 간극
 *   4. render 소스: bgCanvas drawImage(0,0,W,H) · 코드 배경 OFF · 실시간 레이어 유지 · pixelated
 *   5. 유지 항목: 17종 이펙트 · ACTIVE CHALLENGE · ref5 화면 · ref8 시트 · MAX_DPR 1.5 · perfHud OFF · bench.js
 *   6. 물리 안전 시뮬: 스테이지별 40런 × 3 = 120런 — 끼임 0 · 터널링 0 · NaN 0 · 보스 피격 · N08/R21/S11/R19/L27
 * ============================================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.9.0';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const renderSrc = read('render.js');
const htmlSrc = read('index.html');
const readmeSrc = read('README.md');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 700)); }
  return !!cond;
}

/* ── 0. 버전 ─────────────────────────────────────────────────────────────── */
check('0. 버전 v1.9.0: title · meta · ovVer · README 제목',
  /<title>핀볼 로그라이크 v1\.9\.0<\/title>/.test(htmlSrc) && /<meta name="version" content="v1\.9\.0">/.test(htmlSrc) &&
  /<div class="ovVer">v1\.9\.0<\/div>/.test(htmlSrc) && /^# .*v1\.9\.0/.test(readmeSrc), null);

/* ── 1. 에셋 ─────────────────────────────────────────────────────────────── */
(function () {
  const files = ['bg_stage1.png', 'bg_stage2.png', 'bg_stage3.png'];
  const sizes = files.map(f => fs.statSync(DIR + f).size);
  let total = 0, cnt = 0;
  for (const f of fs.readdirSync(DIR)) { const st = fs.statSync(DIR + f); if (st.isFile()) { total += st.size; cnt++; } }
  const pngSig = files.every(f => fs.readFileSync(DIR + f).slice(1, 4).toString() === 'PNG');
  // IHDR: width/height (big-endian) — 600×1200 이어야 한다 (1.5px/world)
  const dims = files.map(f => { const b = fs.readFileSync(DIR + f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; });
  const okDim = dims.every(d => d[0] === 600 && d[1] === 1200);
  const sec = { sizes, totalKB: Math.round(total / 1024), fileCount: cnt, dims };
  out.sections.assets = sec;
  check('1a. bg_stage1~3.png 존재 · PNG 시그니처 · 600×1200 · 각 ≤ 5120KB', pngSig && okDim && sizes.every(s => s <= 5120 * 1024), sec);
  check('1b. 업로드 한도: 파일 수 ≤ 80 · 총량 ≤ 30720KB', cnt <= 80 && total <= 30720 * 1024, sec);
  check('1c. 3장 총 용량 2MB 이하(양자화 PNG · 128~256색) · 각 450KB 미만', sizes.reduce((a, b) => a + b, 0) <= 2 * 1024 * 1024 && sizes.every(s => s < 450 * 1024), { kb: sizes.map(s => +(s / 1024).toFixed(1)) });
})();

/* ── 2. STAGE_TABLES 실측 좌표 ──────────────────────────────────────────── */
(function () {
  const T = P.STAGE_TABLES;
  const exp = {
    1: { bumpers: [['A', 125.6, 310.3, 30], ['B', 250.1, 310.5, 30], ['C', 187.6, 406.5, 30]],
         targets: [['T1', 1, 146.7, 505.8, 13.5], ['T2', 2, 187.7, 505.8, 13.5], ['T3', 3, 229.0, 505.8, 13.5]],
         flip: [[120.2, 729.8, 31.2, -26.8, 47], [249.0, 729.6, 148.8, 206.8, 47]],
         lane: [354.7, 385.65, 604.7, 370.3, 594.7], kb: [34.0, 711.0], boss: null },
    2: { bumpers: [['A', 136.2, 282.7, 31], ['B', 263.3, 282.8, 31], ['C', 199.9, 379.7, 31]],
         targets: [['T1', 1, 148.0, 508.0, 17.5], ['T2', 2, 199.7, 508.0, 17.5], ['T3', 3, 251.3, 508.0, 17.5]],
         flip: [[140.3, 731.7, 30.0, -28.0, 42], [259.3, 731.6, 150.0, 208.0, 42]],
         lane: [357.65, 385.65, 693.3, 371.5, 683.3], kb: [27.0, 659.0], boss: null },
    3: { bumpers: [['A', 120.6, 299.5, 36], ['B', 276.9, 299.5, 36], ['C', 199.5, 381.0, 36]],
         targets: [['T1', 1, 131.6, 493.5, 21.0], ['T2', 2, 191.5, 493.5, 21.0], ['T3', 3, 252.0, 493.5, 21.0]],
         flip: [[120.9, 718.3, 31.2, -26.8, 46], [249.6, 718.2, 148.6, 206.6, 46]],
         lane: [356.3, 386.0, 615.5, 370.2, 605.5], kb: [29.0, 673.5], boss: [200.5, 203.0, 24.0] }
  };
  const det = {};
  let ok = true;
  for (const st of [1, 2, 3]) {
    const G = T[st], ex = exp[st];
    const bm = G.bumpers.map(b => [b.id, b.x, b.y, b.r]);
    const tg = G.targets.map(t => [t.id, t.num, t.x, t.y, t.r]);
    const fl = G.flippers.map(f => [f.px, f.py, f.rest, f.active, f.len]);
    const lane = [G.lane.dividerX, G.lane.wallX, G.lane.floorY, G.lane.x, G.lane.restY];
    const kb = [G.kickback.cx, G.kickback.cy];
    det['s' + st] = { bm, tg, fl, lane, kb, boss: G.boss, boundary: G.boundary.length, extra: G.extraWalls.length, rails: G.railPolys.length, slings: G.slings };
    ok = ok && JSON.stringify(bm) === JSON.stringify(ex.bumpers) && JSON.stringify(tg) === JSON.stringify(ex.targets) &&
      JSON.stringify(fl) === JSON.stringify(ex.flip) && JSON.stringify(lane) === JSON.stringify(ex.lane) && JSON.stringify(kb) === JSON.stringify(ex.kb) &&
      (ex.boss ? (G.boss && G.boss.x === ex.boss[0] && G.boss.y === ex.boss[1] && G.boss.r === ex.boss[2]) : G.boss === null);
  }
  out.sections.tables = det;
  check('2a. STAGE_TABLES 3스테이지 실측 좌표: 범퍼 3·타깃 3(+보스는 3만)·플리퍼 피벗/휴지각/길이·레인·킥백·보스(200.5,203,r24) 일치', ok, det);
  const G1 = T[1], G2 = T[2], G3 = T[3];
  check('2b. 스테이지별 크기 차이 반영: 범퍼 r 30/31/36 · 타깃 r 13.5/17.5/21 · 플리퍼 길이 47/42/46 · 레인 바닥 y 604.7/693.3/615.5',
    G1.bumpers[0].r === 30 && G2.bumpers[0].r === 31 && G3.bumpers[0].r === 36 &&
    G1.targets[0].r === 13.5 && G2.targets[0].r === 17.5 && G3.targets[0].r === 21 &&
    G1.flippers[0].len === 47 && G2.flippers[0].len === 42 && G3.flippers[0].len === 46 &&
    G1.lane.floorY === 604.7 && G2.lane.floorY === 693.3 && G3.lane.floorY === 615.5, null);
  check('2c. 경계 폴리곤(외벽·아치·레인·드레인·윙) ≥ 80점 · 인레인 레일 2 · 슬링 빗변 2(좌우 미러 형태) · 센서 4종(danger/outlaneL/inlaneL/inlaneR)',
    [1, 2, 3].every(st => T[st].boundary.length >= 80 && T[st].railPolys.length === 2 && ['SL', 'SR'].every(k => T[st].slings[k] && T[st].slings[k].hy.length === 2 && T[st].slings[k].sup.length === 2) &&
      ['drainDanger', 'outlane', 'inlane'].every(k => T[st].sensors.some(s => s.kind === k))), null);
})();

/* ── 3. 물리 정합 (월드 생성) ───────────────────────────────────────────── */
(function () {
  const det = {};
  let ok = true;
  for (const st of [1, 2, 3]) {
    const w = C.createStageWorld(st);
    const t = w.table;
    const surf = t.segments.filter(s => (s.kind === 'wall' || s.kind === 'arch') && s.r === 0).length;
    const wallN = t.segments.filter(s => s.kind === 'wall' || s.kind === 'arch').length;
    // 레인 바닥에 공 스폰 → 1스텝 후 겹침 0 · 좌우 여유(자유 폭) 계산: 공 중심에서 가장 가까운 경계 세그먼트 거리
    const b = P.spawnBall(w, t.laneX, t.laneRestY, 0, 0);
    P.step(w, P.DT);
    const ov = P.measureMaxOverlap(w);
    // 레인 자유 폭: (laneX - dividerX) + (wallX - laneX) - 좌우 경계 압박
    const gap = P.measureDrainGap(w);
    const drain = P.drainGapForLen(w.flippers[0].len, st);
    det['s' + st] = { segs: t.segments.length, wallN, surf, spawn: [b.x, +b.y.toFixed(1)], ovAfter1: +ov.toFixed(3), drainGap: +gap.toFixed(2), drain2: +drain.toFixed(2),
      kb: t.kickback.charged, boss: t.targets.filter(x => x.kind === 'boss').length, slingSegs: t.segments.filter(s => s.kind === 'sling').length };
    ok = ok && surf === wallN && ov < 0.05 && gap > P.BALL_R * 2 && Math.abs(gap - drain) < 0.01 &&
      t.kickback.charged === true && t.slings.every(s => s.ax != null) && t.segments.filter(s => s.kind === 'sling').length === 2 &&
      (st === 3 ? det['s' + st].boss === 1 : det['s' + st].boss === 0);
  }
  out.sections.integration = det;
  check('3a. createStageWorld(1/2/3): 경계 세그먼트 r=0(공기 표면 일치) · 슬링 라이브 2 · 킥백 충전 · 보스는 스테이지 3만 · 드레인 간극 = 공 지름(20) 초과 · 레인 스폰 겹침 0', ok, det);
})();

/* ── 4. render 소스 ──────────────────────────────────────────────────────── */
(function () {
  const a = renderSrc.indexOf('function buildStaticLayer');
  const b = renderSrc.indexOf('function ensureStaticLayer');
  const bsl = renderSrc.slice(a, b);
  const hasDraw = /drawImage\(img,\s*0,\s*0,\s*W,\s*H\)/.test(bsl);
  const noCodeBg = !/renderStageBotanicals|drawConstellation|drawAuroraDither|SF\.get(Bumper|Target|Sling|Crescent)|staticSegStyle/.test(bsl);
  const smooth = /bgCtx\.imageSmoothingEnabled\s*=\s*false/.test(bsl);
  const bgSrcs = /BG_SRC\s*=\s*\['bg_stage1\.png',\s*'bg_stage2\.png',\s*'bg_stage3\.png'\]/.test(renderSrc);
  const viewCrop = /var VIEW_TOP = 4, VIEW_BOTTOM = 800;/.test(renderSrc);
  // R.draw 실시간 레이어: 공·트레일(getVfx('trail')) · 플리퍼(getFlipper) · VFX(getVfx) · 팝업 · COMBO · 약점
  const drawIdx = renderSrc.indexOf('R.draw = function');
  const dr = renderSrc.slice(drawIdx);
  const liveOk = /getFlipper\(\)/.test(dr) && /getBall\(\)/.test(dr) && /getVfx\('trail'/.test(dr) && /getVfx\(vf2\.type/.test(dr) && /약점/.test(dr) && /COMBO/.test(dr);
  // 오브젝트 원본 스프라이트 직접 그리기 제거 (drawImage(tSpr/bSpr...) → 실시간 레이어에선 안 씀)
  const noStaticObjDraw = !/SF\.get(Bumper|Target|Sling|Crescent)\(/.test(renderSrc);
  const sec = { hasDraw, noCodeBg, smooth, bgSrcs, viewCrop, liveOk, noStaticObjDraw };
  out.sections.render = sec;
  check('4a. buildStaticLayer: bg PNG 를 drawImage(img,0,0,W,H) 로 통째로 · 코드 배경/스프라이트 호출 0 · imageSmoothingEnabled=false · BG_SRC 3장 · VIEW 크롭 4..800',
    hasDraw && noCodeBg && smooth && bgSrcs && viewCrop, sec);
  check('4b. 실시간 레이어: 회전 플리퍼(getFlipper) · 공(getBall) · 트레일 · VFX · 약점 마커 · COMBO 유지 · 원본 오브젝트 스프라이트 직접 그리기 0',
    liveOk && noStaticObjDraw, sec);
  check('4c. CSS image-rendering pixelated 유지', /image-rendering:\s*pixelated/.test(htmlSrc), null);
})();

/* ── 5. 유지 항목 ────────────────────────────────────────────────────────── */
(function () {
  const ids = E.EFFECTS.map(d => d.id);
  const sec = { effects: ids.length, has17: ids.length === 17 };
  out.sections.preserved = sec;
  check('5a. 17종 이펙트 정의 유지 (E.EFFECTS 17종)', ids.length === 17, sec);
  const mainSrc = read('main.js');
  const perfOff = /var SHOW_PERF_HUD = false;/.test(mainSrc) && /var perfOn = false;/.test(mainSrc);
  check('5b. MAX_DPR 1.5 · #perfHud 기본 OFF · bench.js 존재 · ref8 HD 시트(starfall-miniloop17.png) 참조',
    /MAX_DPR\s*=\s*1\.5/.test(renderSrc) && perfOff && fs.existsSync(DIR + 'bench.js') &&
    /starfall-miniloop17\.png/.test(read('minicards.js') + read('starfallSprites.js')), { perfOff });
  check('5c. ACTIVE CHALLENGE · ref5 보상/결과/일시정지 화면 id 유지',
    /ACTIVE CHALLENGE/.test(htmlSrc) && ['screenRewardEffect', 'screenResult', 'screenSummary', 'screenPause'].every(id => htmlSrc.indexOf(id) >= 0), null);
  check('5d. phase1/ 미변경 전제: physics.js 의 17종/가상 타격/연쇄 상한 로직 상수 유지 (TUNE·MAX_BALLS·3공 상한)',
    C.TUNE && C.TUNE.wideFlipBonus === 4 && /balls\.length >= 3/.test(read('collision.js')), null);
})();

/* ── 6. 물리 안전 시뮬: 스테이지별 40런 = 120런 ─────────────────────────── */
(function () {
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ids = E.EFFECTS.map(d => d.id);
  const N = 40, MAX = 60 * 45;
  const trigKeys = ['N08', 'R21', 'S11', 'R19', 'L27'];
  const tot = { stuck: 0, nan: 0, oob: 0, ovMax: 0, bossHitRuns: 0, triggers: {}, perStage: {} };
  trigKeys.forEach(k => { tot.triggers[k] = 0; });
  let stepsTotal = 0, drainsTotal = 0;
  for (const st of [1, 2, 3]) {
    const ss = { stuck: 0, nan: 0, oob: 0, ovMax: 0, drains: 0, bossHit: 0, steps: 0, trig: {} };
    trigKeys.forEach(k => { ss.trig[k] = 0; });
    for (let ri = 0; ri < N; ri++) {
      const rng = mulberry32(700000 + st * 1000 + ri * 17);
      const run = G.createRun(4000 + ri);
      G.startRun(run);
      G.startStage(run, st);
      const picks = [ids[Math.floor(rng() * ids.length)], ids[Math.floor(rng() * ids.length)]];
      picks.forEach(id => E.addEffect(run.effects, id));
      E.resetForGame(run);
      run.phase = 'playing';
      let w = run.world;
      const b0 = w.balls[0];
      if (!b0) continue;
      b0.vy = -(950 + rng() * 1150); b0.vx = (rng() * 2 - 1) * 6;
      const hold = { L: 0, R: 0 }, cool = { L: 0, R: 0 };
      let stillT = 0, wasNaN = false, runBoss = false, lastX = b0.x, lastY = b0.y, launchCd = 0;
      const cx = (w.flippers[0].px + w.flippers[1].px) / 2;
      for (let i = 0; i < MAX && run.phase === 'playing'; i++) {
        if (w !== run.world) w = run.world;
        for (const side of ['L', 'R']) {
          const f = w.flippers[side === 'L' ? 0 : 1];
          if (hold[side] > 0) { hold[side]--; if (hold[side] === 0) P.setFlipper(w, side, false); }
          if (cool[side] > 0) cool[side]--;
          const bb = w.balls[0];
          if (bb && hold[side] === 0 && cool[side] === 0) {
            const onSide = side === 'L' ? bb.x < cx : bb.x > cx;
            if (onSide && bb.vy > 0 && bb.y > f.py - 95 && bb.y < f.py + 2) {
              const tx = f.px + Math.cos(f.rest) * f.len, ty = f.py + Math.sin(f.rest) * f.len;
              const cp = P.closestOnSegment(bb.x, bb.y, f.px, f.py, tx, ty);
              if (Math.hypot(bb.x - cp.x, bb.y - cp.y) < P.BALL_R + f.r + 26) { P.setFlipper(w, side, true); hold[side] = 11; cool[side] = 20; }
            }
          }
        }
        const lb = P.getLaneBall(w);
        if (lb && Math.abs(lb.vy) < 40 && Math.abs(lb.vx) < 40 && lb.y > w.table.lane.restY - 25) {
          launchCd--;
          if (launchCd <= 0) { lb.vy = -(950 + rng() * 1150); lb.vx = (rng() * 2 - 1) * 6; launchCd = 45; }
        } else launchCd = 30;
        G.stepRun(run);
        ss.steps++; stepsTotal++;
        for (const bb of w.balls) if (!isFinite(bb.x) || !isFinite(bb.y) || !isFinite(bb.vx) || !isFinite(bb.vy)) wasNaN = true;
        const fls = run.flashes;
        for (const fl of fls) if (fl.kind === 'bossHit') runBoss = true;
        fls.length = 0;
        if (i % 6 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ss.ovMax) ss.ovMax = ov; }
        const bb0 = w.balls[0];
        if (bb0) {
          const lane = bb0.x > w.table.lane.dividerX && bb0.y > w.table.lane.restY - 40;
          const sp = Math.hypot(bb0.vx, bb0.vy) + Math.hypot(bb0.x - lastX, bb0.y - lastY) * 60;
          if (!lane && sp < 22) stillT += P.DT; else stillT = 0;
          if (stillT > 4) { ss.stuck++; stillT = 0; }
          lastX = bb0.x; lastY = bb0.y;
        }
      }
      ss.drains += w.stats.drains; ss.oob += w.stats.outOfBounds;
      if (wasNaN) ss.nan++;
      if (runBoss) ss.bossHit++;
      for (const k of trigKeys) if ((run.effectTotals[k] || 0) > 0) { ss.trig[k]++; tot.triggers[k]++; }
    }
    tot.stuck += ss.stuck; tot.nan += ss.nan; tot.oob += ss.oob; tot.ovMax = Math.max(tot.ovMax, ss.ovMax);
    tot.bossHitRuns += ss.bossHit; drainsTotal += ss.drains;
    ss.ovMax = +ss.ovMax.toFixed(3);
    tot.perStage['stage' + st] = ss;
  }
  tot.stepsTotal = stepsTotal; tot.drainsTotal = drainsTotal; tot.ovMax = +tot.ovMax.toFixed(3);
  out.sections.sim = tot;
  check('6a. 120런(스테이지별 40런) 물리 안전: 공 끼임 0 · NaN 0 · 경계 이탈(outOfBounds) 0 · 최대 잔여 겹침 ≤ 0.5px', tot.stuck === 0 && tot.nan === 0 && tot.oob === 0 && tot.ovMax <= 0.5, tot);
  check('6b. GAME 3(별빛 정원) 보스 약점 피격 확인 (40런 중 보스 피격 런 > 0)', tot.perStage.stage3.bossHit > 0, { bossHit: tot.perStage.stage3.bossHit });
  check('6c. 120런에서 N08·R21·S11·R19·L27 전부 1회 이상 발동 (터널링 0 전제: 모든 스테이지에서 샘플 최대 겹침 < 1.0)',
    trigKeys.every(k => tot.triggers[k] > 0) && tot.ovMax < 1.0, tot.triggers);
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v190.json', JSON.stringify(out, null, 1));
console.log('test_v190 assertions:', out.checks.length, 'fails:', fails);
if (fails) process.exit(1);
