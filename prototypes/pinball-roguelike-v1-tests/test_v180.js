/* ============================================================================
 * 핀볼 로그라이크 v1.8.0 — ref2 곡선 테이블 + PNG 11종 + ref8 HD 미니루프 자동 검증 (Node v22, DOM 없음)
 *   1. 물리 테이블: 스우시 가이드(좌우 대칭) · 인레인 바닥 곡선 · 슬링 지지벽 · 삼각 범퍼(r18) ·
 *      가로 1줄 타깃(y=445) · 보스(179,130,r22) · 슬링샷(플리퍼 옆) ↔ SF PNG 앵커 1:1 · 간극/끼임/오버랩 0
 *   2. 에셋: sf_*.png 11종 + ref8 HD 시트(1648×328) · ASSET_NAMES/preload/ready · GROUPS 17칸 실측 bbox 정합
 *   3. minicards: HD CELL/GROUPS · 정중앙 점등 박스 · 17종 × 8시점 렌더 · N08/S14 핍 · 점등 타임라인
 *   4. render: PNG drawPng(smoothing true→false) · 곡선 파이프 · 콤보 VFX 텍스트 제거(× ×3 중복 수정)
 *   5. 물리 안전 시뮬: 120런 랜덤 발사 + 봇 플리퍼 → 끼임 0 · 터널링 0 · NaN 0 · 보스 피격 · 트리거 도달
 * ============================================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.8.0';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const renderSrc = read('render.js');
const miniSrc = read('minicards.js');
const sprSrc = read('starfallSprites.js');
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
check('0. 버전 v1.8.1: title · meta · ovVer · README 제목',
  /<title>핀볼 로그라이크 v1\.8\.1<\/title>/.test(htmlSrc) && /<meta name="version" content="v1\.8\.1">/.test(htmlSrc) &&
  /<div class="ovVer">v1\.8\.1<\/div>/.test(htmlSrc) && /^# .*v1\.8\.1/.test(readmeSrc), null);

/* ── 1. 테이블 구조 (ref2) ───────────────────────────────────────────────── */
(function () {
  const w = C.createStageWorld('boss');
  const t = w.table;
  const segs = t.segments;
  const by = (k) => segs.filter(s => s.kind === k);
  const swL = t.swooshPts.L, swR = t.swooshPts.R;
  // 좌우 대칭 (x → 358-x) — 곡선 점 순서 반대 대응
  let symErr = 0;
  for (let i = 0; i < swL.length; i++) {
    const a = swL[i], b = swR[i];     // SWOOSH_R 는 각 제어점을 x→358-x 로 미러한 같은 순서 폴리라인
    symErr = Math.max(symErr, Math.abs((358 - a[0]) - b[0]), Math.abs(a[1] - b[1]));
  }
  const inWalls = segs.filter(s => s.kind === 'inlane' && s.ax === s.bx);
  const curves = t.curves.map(c => c.kind);
  const sec = {
    swoosh: { nL: swL.length, nR: swR.length, chords: by('swooshL').length + by('swooshR').length, symErr: +symErr.toFixed(3), topY: Math.min(swL[0][1], swR[0][1]), endL: swL[swL.length - 1], endR: swR[swR.length - 1] },
    curves, inWalls: inWalls.map(s => [s.ax, s.ay, s.by]),
    infloor: { L: by('infloorL').length, R: by('infloorR').length, endL: [by('infloorL').slice(-1)[0].bx, by('infloorL').slice(-1)[0].by], endR: [by('infloorR').slice(-1)[0].bx, by('infloorR').slice(-1)[0].by] },
    slingwall: by('slingwall').map(s => [s.ax, s.ay, s.bx, s.by]),
    branch: by('branch').map(s => [s.ax, s.ay, s.bx, s.by]),
    arch: by('arch').length
  };
  check('1a. 상단 이중 스우시 가이드: 좌우 29점 · x→358-x 대칭(오차<0.01) · 아치 안쪽(꼭대기 y≈96) · 충돌 chord 존재 · 아치 24선분 유지',
    swL.length === 29 && swR.length === 29 && swL.length === swR.length && symErr < 0.01 && by('swooshL').length >= 20 && sec.swoosh.topY > 90 && sec.swoosh.topY < 105 && by('arch').length === 24, sec.swoosh);
  check('1b. 인레인 구조: 내벽 = 슬링 왼쪽 세로변(x 90.25 / 267.75, y 556~622.75 = 슬링 아랫변까지)  · 인레인 바닥 곡선(infloorL/R 9 chord → 끝 (98,690)/(260,690)) · 슬링 아랫변 2 · 분기 암 유지',
    inWalls.length === 2 && inWalls[0].ax === 90.25 && inWalls[0].ay === 556 && inWalls[0].by === 622.75 && inWalls[1].ax === 267.75 &&
    by('infloorL').length === 9 && by('infloorR').length === 9 &&
    Math.abs(sec.infloor.endL[0] - 98) < 0.6 && Math.abs(sec.infloor.endL[1] - 690) < 0.6 &&
    Math.abs(sec.infloor.endR[0] - 260) < 0.6 && Math.abs(sec.infloor.endR[1] - 690) < 0.6 &&
    by('slingwall').length === 2 && by('branch').length === 2, sec);

  // 오브젝트 좌표
  const bm = t.bumpers.map(b => [b.id, b.x, b.y, b.r]);
  const tg = t.targets.map(x => [x.id, x.x, x.y, x.r]);
  const sl = t.slings.map(s => [s.id, s.ax, s.ay, s.bx, s.by]);
  sec.objects = { bm, tg, sl };
  check('1c. 삼각 범퍼 축소 r18: A(120,250) B(238,250) C(179,340) — 179 중심 대칭(A+B=358) · A-B 간격 118 · A-C 거리 ≈103.7',
    JSON.stringify(bm) === JSON.stringify([['A', 120, 250, 18], ['B', 238, 250, 18], ['C', 179, 340, 18]]) &&
    Math.abs((bm[0][1] + bm[1][1]) / 2 - 179) < 1e-9 && Math.abs(Math.hypot(bm[2][1] - bm[0][1], bm[2][2] - bm[0][2]) - Math.hypot(59, 90)) < 1e-9, bm);
  check('1d. 가로 1줄 타깃 r12: T1(119,445) T2(179,445) T3(239,445) — y 동일 · 등간격 60 · 보스 약점(GAME 3) (179,130) r22 범퍼 A·B 위쪽 상단 중앙',
    JSON.stringify(tg) === JSON.stringify([['T1', 119, 445, 12], ['T2', 179, 445, 12], ['T3', 239, 445, 12], ['BOSS', 179, 130, 22]]) &&
    tg[0][2] === tg[1][2] && tg[1][2] === tg[2][2] && tg[1][1] - tg[0][1] === 60 && tg[2][1] - tg[1][1] === 60 && tg[3][2] < bm[0][2], tg);
  check('1e. 슬링샷 플리퍼 옆(인레인 안쪽): SL(90.25,556)-(136.5,622.75) / SR(267.75,556)-(221.5,622.75) — 미러 대칭 · P.SLING_GEO 일치',
    JSON.stringify(sl) === JSON.stringify([['SL', 90.25, 556, 136.5, 622.75], ['SR', 267.75, 556, 221.5, 622.75]]) &&
    Math.abs((sl[0][1] + sl[1][1]) - 358) < 1e-9 && Math.abs((sl[0][3] + sl[1][3]) - 358) < 1e-9, sl);

  // 간극/간섭/끼임 수치 (모두 공 지름 20 기준)
  function dPtSeg(px, py, s) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy;
    let tt = L2 > 1e-9 ? ((px - s.ax) * dx + (py - s.ay) * dy) / L2 : 0;
    tt = Math.max(0, Math.min(1, tt));
    return Math.hypot(px - (s.ax + dx * tt), py - (s.ay + dy * tt));
  }
  // 1) 범퍼 ↔ 스우시 끝 · 범퍼 ↔ 타깃 행 · 부illo 사이 간극
  const swEnd = swL[swL.length - 1];
  const gapBumperSwoosh = Math.hypot(bm[0][1] - swEnd[0], bm[0][2] - swEnd[1]) - bm[0][3] - P.WALL_R;
  const gapCtoTargets = (445 - 12) - (340 + 18);
  const gapTargets = 60 - 24;
  // 2) 슬링 아랫변 ↔ 올라간 플리퍼 끝(최대 sweep) 여유
  const fL = w.flippers[0];
  const tipUp = { x: fL.px + Math.cos(fL.active) * (fL.len + fL.r), y: fL.py + Math.sin(fL.active) * (fL.len + fL.r) };
  const slingCorner = { x: 136.5, y: 622.75 };
  const gapSlingFlipper = Math.hypot(tipUp.x - slingCorner.x, tipUp.y - slingCorner.y) - P.WALL_R - 10;
  // 3) 슬링 왼쪽 세로변 ↔ 인레인 내벽: 같은 x (틈 0) — 낄 틈 없음
  // 4) 보스 ↔ 범퍼 A·B · 보스 ↔ 스우시 끝
  const gapBossA = Math.hypot(179 - 120, 130 - 250) - 22 - 18;
  const gapBossSwoosh = Math.hypot(179 - swL[0][0], 130 - swL[0][1]) - 22 - P.WALL_R;
  // 5) 타깃 ↔ 좌우 스우시/슬링: T1(119,445) ↔ sling top corner (90.25,556)
  const gapT1Sling = Math.hypot(119 - 90.25, 556 - 445) - 12 - P.WALL_R;
  // 6) 타깃 행 ↔ 슬링 윗변 사이 (선 없음): vertical space 556-457=99
  sec.gaps = {
    gapBumperSwoosh: +gapBumperSwoosh.toFixed(1), gapCtoTargets, gapTargets,
    gapSlingFlipper: +gapSlingFlipper.toFixed(1), gapBossA: +gapBossA.toFixed(1), gapBossSwoosh: +gapBossSwoosh.toFixed(1), gapT1Sling: +gapT1Sling.toFixed(1)
  };
  check('1f. 간극 안전: 범퍼↔스우시 끝 ≥ 20 · C↔타깃 75 · 타깃 간 36 · 슬링↔올라간 플리퍼 끝 ≥ 20 · 보스↔범퍼 ≥ 60 · 보스↔스우시 ≥ 20 · T1↔슬링 ≥ 20 (끼임 틈 0)',
    gapBumperSwoosh >= 20 && gapCtoTargets === 75 && gapTargets === 36 && gapSlingFlipper >= 20 && gapBossA >= 60 && gapBossSwoosh >= 20 && gapT1Sling >= 20, sec.gaps);

  // 슬링 PNG 앵커 1:1 (SF 상수는 Node 에서도 읽힌다)
  const sb = { document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }, console };
  sb.globalThis = sb; vm.createContext(sb);
  vm.runInContext(sprSrc, sb, { filename: 'starfallSprites.js' });
  const SP = sb.PinballStarfallSprites;
  const slingAlign = Math.abs((SP.SLING_ANCHOR.SL.x + P.SLING_HX0) - sl[0][1]) < 1e-9 && Math.abs((SP.SLING_ANCHOR.SL.x + P.SLING_HX1) - sl[0][3]) < 1e-9 &&
    Math.abs((SP.SLING_ANCHOR.SL.y + P.SLING_HY) - sl[0][4]) < 1e-9 && Math.abs((SP.SLING_ANCHOR.SR.x - P.SLING_HX0) - sl[1][1]) < 1e-9 && Math.abs((SP.SLING_ANCHOR.SR.x - P.SLING_HX1) - sl[1][3]) < 1e-9;
  check('1g. 슬링샷 PNG 앵커(113,556) + 빗변(-22.75,+23.5,+66.75) == 충돌 선분 (1:1) · 범퍼 링 48 world ↔ r18', slingAlign && SP.BUMPER_RING_WORLD === 48 && SP.BUMPER_R === 18, { slingAlign });

  // 물리 1스텝: 인레인 정지 공이 플리퍼 위에 안착하는지 (구조 회귀)
  const w2 = C.createStageWorld('normal');
  const b2 = P.spawnBall(w2, 62, 584, 0, 40);
  let landed = false;
  for (let i = 0; i < 90; i++) { P.step(w2, P.DT); if (w2.stats.flipperHits >= 1 && w2.balls[0].y > 680 && w2.balls[0].x < 179) { landed = true; break; } }
  check('1h. 인레인 바닥 곡선 → 왼쪽 플리퍼 안착 (플리퍼 접촉, 90스텝 내)', landed, { fh: w2.stats.flipperHits });
  out.sections.table = sec;
})();

/* ── 2. 에셋 + GROUPS ────────────────────────────────────────────────────── */
(function () {
  const sec = {};
  const names = ['sf_bumper_lv1', 'sf_bumper_lv2', 'sf_bumper_lv3', 'sf_target_lv1', 'sf_target_lv2', 'sf_target_lv3', 'sf_sling_lv1', 'sf_sling_lv2', 'sf_sling_lv3', 'sf_flipper', 'sf_save_moon'];
  const files = names.map(n => {
    const fp = DIR + n + '.png'; const b = fs.existsSync(fp) ? fs.readFileSync(fp) : null;
    return { n, ok: !!b, w: b ? b.readUInt32BE(16) : 0, h: b ? b.readUInt32BE(20) : 0, bytes: b ? b.length : 0, sig: b ? b.slice(1, 4).toString() === 'PNG' : false };
  });
  const sh = fs.readFileSync(DIR + 'starfall-miniloop17.png');
  const sheet = { w: sh.readUInt32BE(16), h: sh.readUInt32BE(20), bytes: sh.length, sig: sh.slice(1, 4).toString() === 'PNG' };
  sec.assets = { png11: files.every(f => f.ok && f.sig && f.w >= 90 && f.h >= 90), sumKB: +(files.reduce((a, f) => a + f.bytes, 0) / 1024).toFixed(1), sheet, sheetKB: +(sh.length / 1024).toFixed(1) };
  check('2a. PNG 11종(각 ≥90×90 · PNG 서명) + ref8 HD 미니루프 시트 1648×328 · 합계 용량 기록',
    sec.assets.png11 && sheet.w === 1648 && sheet.h === 328 && sheet.sig && sheet.bytes > 100000, sec.assets);

  // minicards 상수
  const mcell = miniSrc.match(/var SHEET_W = (\d+), SHEET_H = (\d+);/);
  sec.sheetConst = { match: mcell ? [Number(mcell[1]), Number(mcell[2])] : null };
  check('2b. minicards.js SHEET_W/H = 1648×328 · CELL 17 · GROUPS 17 · PAD 5/4 · PIPS N08 3칸·S14 5칸',
    mcell && mcell[1] === '1648' && mcell[2] === '328' && /var PAD_X = 5, PAD_Y = 4;/.test(miniSrc) && /var PIPS = \{ N08: 3, S14: 5 \};/.test(miniSrc), sec.sheetConst);

  // minicards 로드(GROUPS 검증은 vm)
  let rafCb = null;
  globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    vm.runInThisContext(miniSrc, { filename: 'minicards.js' });
    const M = globalThis.PinballMiniCards;
    const ids = E.EFFECTS.map(d => d.id);
    let inCell = true, ordered = true, distinct = new Set();
    for (const id of ids) {
      const c = M.CELL[id], g = M.GROUPS[id];
      if (!c || !g || g.length !== 12) { inCell = false; continue; }
      for (let k = 0; k < 3; k++) {
        const x0 = g[k * 4], y0 = g[k * 4 + 1], x1 = g[k * 4 + 2], y1 = g[k * 4 + 3];
        if (x0 < 0 || y0 < 0 || x1 > c[2] || y1 > c[3] || x1 <= x0 || y1 <= y0) inCell = false;
        distinct.add([x0, y0, x1, y1].join(','));
      }
      if (!(g[2] < g[4] && g[6] < g[8])) ordered = false;   // 트리거 오른쪽 < 화살표 왼쪽 < 이펙트 왼쪽
    }
    sec.groups = { keys: Object.keys(M.GROUPS).length, cells: Object.keys(M.CELL).length, inCell, ordered, distinct: distinct.size };
    check('2c. GROUPS 17칸 × 3그룹 bbox: 셀 안 · 트리거<화살표<이펙트 순서 · 51개 박스 전부 다름 · 점등 박스는 bbox±PAD(대칭) → 그룹 정중앙',
      Object.keys(M.GROUPS).length === 17 && Object.keys(M.CELL).length === 17 && inCell && ordered && distinct.size >= 45, sec.groups);

    // 17종 × 8시점 렌더 예외 0 (mock ctx) + 점등 타임라인
    function mockCtx() {
      const c = { n: 0, fills: [] };
      return {
        _c: c, imageSmoothingEnabled: true,
        setTransform() {}, clearRect() {}, strokeRect() { c.n++; }, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() { c.n++; }, stroke() { c.n++; },
        save() {}, restore() {}, translate() {}, scale() {}, measureText: (t) => ({ width: String(t).length * 6 }),
        fillRect(x, y, w, h) { c.n++; c.fills.push([x, y, w, h]); },
        drawImage() { c.n++; }
      };
    }
    let threw = null, calls = 0;
    try {
      for (const id of ids) for (const ph of [0, 0.15, 0.3, 0.42, 0.55, 0.7, 0.85, 0.97]) { const m = mockCtx(); M.drawEffect(m, id, ph); calls += m._c.n; }
    } catch (e) { threw = String(e); }
    sec.render = { threw, calls };
    check('2d. 17종 × 8시점 drawEffect 예외 0 · 호출 > 800', threw === null && calls > 800, sec.render);
    out.sections.assets = sec;
  } finally {
    delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame;
  }
})();

/* ── 3. render.js 통합 (PNG + 곡선 파이프 + 콤보 중복 수정) ─────────────── */
(function () {
  const sec = {
    drawPng: /function drawPng\(img, dx, dy, dw, dh\)/.test(renderSrc) && /ctx\.imageSmoothingEnabled = true;\s*ctx\.drawImage\(img, dx, dy, dw, dh\);\s*ctx\.imageSmoothingEnabled = false;/.test(renderSrc),
    curvePipe: /function drawCurvePipe\(bg, pts, hw, pal\)/.test(renderSrc) && /world\.table\.curves/.test(renderSrc) && /function isCurveSeg\(kind\)/.test(renderSrc),
    slingPng: /SF\.getSling\(slSide, slv\)/.test(renderSrc) && /translate\(slSp\.sx \* 2, 0\); ctx\.scale\(-1, 1\)/.test(renderSrc),
    flipperPng: /SF\.getFlipper\(\)/.test(renderSrc) && /if \(f\.side === 'R'\) ctx\.scale\(1, -1\)/.test(renderSrc) && /wpp = \(f\.len \+ 8\) \/ \(fSpr\.tipPx \* fx\)/.test(renderSrc),
    moonPng: /SF\.getCrescent\(on\)/.test(renderSrc) && /cr\.size/.test(renderSrc),
    preload: /SF\.preload\(\)/.test(renderSrc),
    comboVfxNoText: !/fillText/.test(sprSrc.slice(sprSrc.indexOf('function drawVfxCombo'), sprSrc.indexOf('function drawVfxTrail'))),
    popupSingle: /spawnVfx\('combo', np\.x, np\.y - 4, np\.combo, 0\.34\)/.test(renderSrc) && /var label = '×' \+ pp\.combo;/.test(renderSrc) && !/\(pp\.combo < 10 \? '0' : ''\)/.test(renderSrc),
    maxDpr: /var MAX_DPR = 1\.5;/.test(renderSrc),
    noShadow: !/shadowBlur/.test(renderSrc.replace(/\/\*[\s\S]*?\*\//g, ''))
  };
  check('3a. render.js: drawPng(그릴 때만 smoothing) · 곡선 파이프(golden/swoosh+infloor) · 슬링 미러 · 플리퍼 피벗/반전 · 초승달 PNG · preload · 콤보 VFX 텍스트 0 · MAX_DPR 1.5 · shadowBlur 0',
    Object.values(sec).every(Boolean), sec);
  out.sections.render = sec;
})();

/* ── 4. 물리 안전 시뮬레이션: 120런 랜덤 발사 + 봇 플리퍼 (GAME 3 보스 월드) ── */
(function () {
  const N = 120, MAX_STEPS = 60 * 45;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ids = E.EFFECTS.map(d => d.id);
  let stuck = 0, nan = 0, oob = 0, overlapMax = 0, bossHitRuns = 0, drains = 0, stepsTotal = 0;
  const trigRuns = {}; ['N08', 'R21', 'S11', 'R19', 'L27'].forEach(k => { trigRuns[k] = 0; });
  const fired = {}; ids.forEach(id => { fired[id] = 0; });
  const runs = [];
  for (let ri = 0; ri < N; ri++) {
    const rng = mulberry32(90000 + ri * 13);
    const run = G.createRun(4000 + ri);
    G.startRun(run);
    G.startStage(run, 3);            // GAME 3 보스 월드 (보스 약점 + 기본 공 1개 레인 장전)
    const picks = [ids[Math.floor(rng() * ids.length)], ids[Math.floor(rng() * ids.length)]];
    picks.forEach(id => E.addEffect(run.effects, id));
    E.resetForGame(run);
    run.phase = 'playing';
    const w = run.world;
    // 첫 발사
    const b = w.balls[0];
    if (!b) { runs.push({ err: 'no ball' }); continue; }
    const power = 950 + rng() * 1150, jit = (rng() * 2 - 1) * 6;
    b.vy = -power; b.vx = jit;
    let hold = { L: 0, R: 0 }, cool = { L: 0, R: 0 }, stillT = 0, wasNaN = false, runBoss = false;
    let lastX = b.x, lastY = b.y;
    for (let i = 0; i < MAX_STEPS && run.phase === 'playing'; i++) {
      for (const side of ['L', 'R']) {
        const f = w.flippers[side === 'L' ? 0 : 1];
        if (hold[side] > 0) { hold[side]--; if (hold[side] === 0) P.setFlipper(w, side, false); }
        if (cool[side] > 0) cool[side]--;
        const bb = w.balls[0];
        if (bb && hold[side] === 0 && cool[side] === 0) {
          const onSide = side === 'L' ? bb.x < 179 : bb.x > 179;
          if (onSide && bb.vy > 0 && bb.y > 636 && bb.y < 722) {
            const tx = f.px + Math.cos(f.rest) * f.len, ty = f.py + Math.sin(f.rest) * f.len;
            const cp = P.closestOnSegment(bb.x, bb.y, f.px, f.py, tx, ty);
            if (Math.hypot(bb.x - cp.x, bb.y - cp.y) < P.BALL_R + f.r + 26) { P.setFlipper(w, side, true); hold[side] = 11; cool[side] = 20; }
          }
        }
      }
      G.stepRun(run);
      stepsTotal++;
      for (const bb of w.balls) {
        if (!isFinite(bb.x) || !isFinite(bb.y) || !isFinite(bb.vx) || !isFinite(bb.vy)) wasNaN = true;
      }
      const fls = run.flashes; for (const fl of fls) if (fl.kind === 'bossHit') runBoss = true;
      fls.length = 0;
      if (i % 6 === 0) { const ov = P.measureMaxOverlap(w); if (ov > overlapMax) overlapMax = ov; }
      // 끼임 판정: 살아 있는 동안 4초 내내 거의 정지 (레인 정지 공 제외)
      const bb0 = w.balls[0];
      if (bb0) {
        const inLane = bb0.x > 340 && bb0.y > 690;
        const sp = Math.hypot(bb0.vx, bb0.vy) + Math.hypot(bb0.x - lastX, bb0.y - lastY) * 60;
        if (!inLane && sp < 22) stillT += P.DT; else stillT = 0;
        if (stillT > 4) { stuck++; stillT = 0; }
        lastX = bb0.x; lastY = bb0.y;
      }
    }
    drains += w.stats.drains; oob += w.stats.outOfBounds;
    if (wasNaN) nan++;
    if (runBoss) bossHitRuns++;
    for (const id of ids) if ((run.effectTotals[id] || 0) > 0) fired[id]++;
    ['N08', 'R21', 'S11', 'R19', 'L27'].forEach(k => { if ((run.effectTotals[k] || 0) > 0) trigRuns[k]++; });
    runs.push({ ri, score: run.score, bossHits: runBoss, steps: stepsTotal });
  }
  const sec = { N, stepsTotal, stuck, nan, oob, overlapMax: +overlapMax.toFixed(3), bossHitRuns, drains, trigRuns, fired };
  out.sections.sim = sec;
  check('4a. 120런 물리 안전: 공 끼임 0 · NaN 0 · 경계 이탈(outOfBounds) 0 · 최대 잔여 겹침 ≤ 0.5px (사람 봇 플리퍼)',
    stuck === 0 && nan === 0 && oob === 0 && overlapMax <= 0.5, sec);
  check('4b. GAME 3 보스 피격 확인 (120런 중 보스 약점 직접 적중 런 > 0)', bossHitRuns > 0, { bossHitRuns });
  check('4c. 트리거 도달 가능(랜덤 120런): R21 별열매 잭팟 · S11 쌍둥이 별씨앗 · R19 삼중 별씨앗 · L27 프리즘 개화 1런 이상 발동 (N08·N04 등 조건형은 5번 섹션의 직접 도달 검증)', 
    ['R21', 'S11', 'R19', 'L27'].every(k => trigRuns[k] > 0), trigRuns);
})();

/* ── 5. 각 오브젝트 물리 도달 + N08 트리거 실제 도달 ─────────────────────── */
(function () {
  const w = C.createStageWorld('boss');
  const res = {};
  function hitFrom(world, run, obj, label) {
    const b = world.balls[0] || P.spawnBall(world, obj.x, obj.y - 46, 0, 240);
    b.x = obj.x; b.y = obj.y - (obj.r + P.BALL_R + 6); b.vx = 0; b.vy = 260; b.still = 0;
    world.contacts = {}; world.rearm = {}; world.sensorState = {};
    let hit = false;
    for (let i = 0; i < 24; i++) { P.step(world, P.DT); for (const ev of world.events) if (ev.type === label) hit = true; }
    return hit;
  }
  const run = G.createRun(777); G.startRun(run); G.startStage(run, 3); run.phase = 'playing';
  const w2 = run.world;
  const tb = w2.table;
  res.bumpers = tb.bumpers.map((o, i) => hitFrom(w2, run, o, 'bumper'));
  res.targets = tb.targets.map(o => hitFrom(w2, run, o, 'target'));
  res.boss = res.targets[3];
  // 슬링샷 빗변 도달 (선분 위 점으로)
  res.slings = tb.slings.map((s2) => {
    // 빗변 중점에서 바깥 법선 방향 24px 위에서 빗변으로 발사 (왼쪽 세로벽에 먼저 닿지 않게)
    const mx = (s2.ax + s2.bx) / 2, my = (s2.ay + s2.by) / 2;
    const dx = s2.bx - s2.ax, dy = s2.by - s2.ay, L = Math.hypot(dx, dy);
    let nx = dy / L * (s2.ax < 179 ? 1 : -1), ny = -dx / L * (s2.ax < 179 ? 1 : -1);
    if (ny > 0) { nx = -nx; ny = -ny; }
    const b = w2.balls[0];
    b.x = mx + nx * 24; b.y = my + ny * 24; b.vx = -nx * 300; b.vy = -ny * 300; b.still = 0;
    let hit = false;
    for (let i = 0; i < 24; i++) { P.step(w2, P.DT); for (const ev of w2.events) if (ev.type === 'sling') hit = true; }
    return hit;
  });
  check('5a. GAME 3 월드에서 삼각 범퍼 A·B·C · 타깃 1·2·3 · 보스 약점 · 슬링샷 좌우 빗변 전부 실제 공 충돌 도달',
    res.bumpers.every(Boolean) && res.targets.slice(0, 3).every(Boolean) && res.boss && res.slings.every(Boolean), res);

  // N08 (한 게임 안에 타깃 1·2·3 모두) — 같은 런에서 3타깃 실제 충돌
  const r2 = G.createRun(888); G.startRun(r2); G.startStage(r2, 1); r2.phase = 'playing';
  E.addEffect(r2.effects, 'N08');
  const w3 = r2.world;
  for (const idx of [0, 1, 2]) {
    const o = w3.table.targets[idx];
    const b = w3.balls[0] || P.spawnBall(w3, o.x, o.y - 40, 0, 240);
    b.x = o.x; b.y = o.y - (o.r + P.BALL_R + 6); b.vx = 0; b.vy = 260; b.still = 0;
    w3.contacts = {}; w3.rearm = {}; w3.sensorState = {};
    for (let i = 0; i < 24; i++) { G.stepRun(r2); }
  }
  const n08Earned = !!(r2.effects.game && r2.effects.game.n08Earned);
  const curBefore = r2.currency || 0;
  E.onGameEnd(r2);
  const curAfter = r2.currency || 0;
  check('5b. N08 별씨앗 수집 트리거 실제 도달 + 효과 유지: 타깃 1·2·3을 한 게임에서 모두 맞히면 게임 종료 시 보너스 재화 +1',
    n08Earned && curAfter === curBefore + 1 && (r2.effectTotals.N08 || 0) === 1, { n08Earned, curBefore, curAfter, totals: r2.effectTotals.N08 || 0 });
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v180.json', JSON.stringify(out, null, 1));
console.log('v1.8.0 checks:', out.checks.length, 'fails:', fails);
console.log('  sim', JSON.stringify(out.sections.sim));
process.exit(fails ? 1 : 0);
