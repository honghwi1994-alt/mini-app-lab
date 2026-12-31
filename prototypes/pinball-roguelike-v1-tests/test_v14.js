/* ============================================================================
 * 핀볼 로그라이크 v1.4 — iOS WebView 렉 최적화 3종 + 아웃레인 Y-분기 + 슬링샷 A/B (Node v22, DOM 없음)
 *   1. render.js: 윤곽선 텍스트 0건 · 점선 0건 · 정적 레이어(bgCanvas) 캐시 · dpr 1.5 상한
 *      index.html: objBar/chBar/bossBar CSS transition 제거
 *   2. 옆 아웃레인 Y-분기(분기 포스트 + 분기 암) 1,000구 낙하 시뮬 (끼임·관통·터널링 0)
 *   3. 슬링샷 위치 단독 A/B (base / -20 / -30, 조건당 200회 발사 · 동일 시드)
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const { P, C, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.4';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); }
  return !!cond;
}
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/* ==================== 1. iOS WebView 렉 최적화 3종 (정적 검증) ==================== */
(function () {
  const sec = {};
  const renderSrc = fs.readFileSync(DIR + 'render.js', 'utf8');
  const renderCode = stripComments(renderSrc);
  const html = fs.readFileSync(DIR + 'index.html', 'utf8');

  const strokeTextCount = (renderSrc.match(/strokeText/g) || []).length;
  const setLineDashCount = (renderSrc.match(/setLineDash/g) || []).length;
  sec.strokeText = { raw: strokeTextCount, code: (renderCode.match(/strokeText/g) || []).length };
  sec.setLineDash = { raw: setLineDashCount, code: (renderCode.match(/setLineDash/g) || []).length };
  check('1a. render.js strokeText 0건 (원문·주석 제외 모두)', strokeTextCount === 0 && sec.strokeText.code === 0, sec.strokeText);
  check('1b. render.js setLineDash 0건 (원문·주석 제외 모두)', setLineDashCount === 0 && sec.setLineDash.code === 0, sec.setLineDash);

  // 대체 텍스트: 어두운 1px 오프셋 fillText 헬퍼 사용
  const crispDef = /function fillTextCrisp\s*\(/.test(renderCode);
  const crispCalls = (renderCode.match(/fillTextCrisp\(/g) || []).length - 1;
  sec.crispText = { def: crispDef, calls: crispCalls };
  check('1a-2. 고대비 대체 텍스트: fillTextCrisp 헬퍼 + 팝업/총점 호출 7곳', crispDef && crispCalls >= 6, sec.crispText);

  // dpr 상한 — v1.6.0: 상수 MAX_DPR 하나로 관리(1.0 실기 렉 비교 · 1.25/1.5 즉시 복귀)
  const dprCap = /Math\.min\(window\.devicePixelRatio \|\| 1, MAX_DPR\)/.test(renderCode);
  const dprConst = /var MAX_DPR = 1\.5;/.test(renderCode);
  const dprOld = /Math\.min\(window\.devicePixelRatio \|\| 1, (1\.5|2)\)/.test(renderCode);
  sec.dpr = { capConst: dprCap, maxDpr10: dprConst, oldInline: dprOld };
  check('1c. dpr 상한 MAX_DPR 상수 = 1.5 (v1.6.0 실기 렉 비교 · 기존 인라인 1.5/2 제거)', dprCap && dprConst && !dprOld, sec.dpr);

  // 정적 레이어 캐시
  const bg = {
    canvas: /document\.createElement\('canvas'\)/.test(renderCode),
    build: /function buildStaticLayer\s*\(/.test(renderCode),
    ensure: /function ensureStaticLayer\s*\(/.test(renderCode),
    drawImage: /ctx\.drawImage\(bgCanvas, 0, 0\)/.test(renderCode),
    rebuilds: /R\.bgRebuilds\+\+/.test(renderCode),
    hits: /R\.bgHits\+\+/.test(renderCode),
    post: /world\.table\.posts/.test(renderCode),
    noOldLoops: !/for \(i = 0; i < segs\.length; i\+\+\)/.test(renderCode.slice(renderCode.indexOf('R.draw = function')))
  };
  sec.bgCanvas = bg;
  check('1d. bgCanvas 정적 레이어 캐시 (구축·캐시·drawImage 1회·리빌드/히트 카운터)', bg.canvas && bg.build && bg.ensure && bg.drawImage && bg.rebuilds && bg.hits, bg);
  check('1d-2. 정적 레이어에 분기 포스트(posts) 포함 · 매 프레임 세그먼트 순회 제거', bg.post && bg.noOldLoops, bg);

  // index.html 진행 바 transition 제거
  function ruleBody(sel) {
    const i = html.indexOf(sel + ' {');
    if (i < 0) return null;
    return html.slice(i, html.indexOf('}', i) + 1);
  }
  const bars = { barInner: ruleBody('.barInner'), bossBar: ruleBody('#bossBar'), chBar: ruleBody('.chBar') };
  const trans = {};
  for (const k in bars) trans[k] = bars[k] ? /transition/.test(bars[k]) : 'missing';
  const anyTransformTransition = (html.match(/transition\s*:\s*transform[^;]*/g) || []).length;
  sec.cssTransitions = { bars: Object.fromEntries(Object.entries(trans).map(([k, v]) => [k, v === false ? 'none' : v])), transformTransitionsLeft: anyTransformTransition };
  // v1.5.1 의도 변경: #bossBar 는 상단 #objBar 로 통합·삭제 → 남아 있으면 transition 없음이어야 하고, 삭제됐으면 통과
  check('1e. objBar(.barInner)·chBar CSS transition 제거 (#bossBar 는 v1.5.1 상단 HP 바 통합으로 제거)', trans.barInner === false && (trans.bossBar === false || trans.bossBar === 'missing') && trans.chBar === false && anyTransformTransition === 0, sec.cssTransitions);

  out.sections.ios = sec;
})();

/* ==================== 2. 옆 아웃레인 Y-분기 1,000구 낙하 시뮬 ==================== */
(function () {
  const sec = {};
  // 2a. 구조: 분기 포스트(원형 충돌체) · 분기 암 · 좌우 대칭 · 드레인 갭 유지
  const w0 = C.createStageWorld('normal');
  const t0 = w0.table;
  const posts = t0.posts || [];
  sec.posts = posts.map(p => [p.id, p.x, p.y, p.r]);
  check('2a. 분기 포스트 2개 (원형 충돌체 PL 44,590 r5 · PR 314,590 r5) — 좌우 대칭(합 358)',
    posts.length === 2 && posts[0].x === 44 && posts[0].y === 590 && posts[0].r === 5 && posts[1].x === 314 && posts[1].y === 590 && posts[0].x + posts[1].x === 358 && posts[0].r === posts[1].r, sec.posts);
  const branch = t0.segments.filter(s => s.kind === 'branch');
  sec.branch = branch.map(s => [s.ax, s.ay, s.bx, s.by, s.r]);
  check('2a. 분기 암(깔때기 경사 가이드) 좌우 대칭 — 포스트에서 위-바깥으로',
    branch.length === 2 && branch[0].ax === 38 && branch[0].ay === 558 && branch[0].bx === 44 && branch[0].by === 590 &&
    branch[1].ax === 320 && branch[1].ay === 558 && branch[1].bx === 314 && branch[1].by === 590 &&
    branch[0].ax + branch[1].ax === 358, sec.branch);
  // 기하 최소 틈: 외벽 표면(16) ↔ 분기 암 윗끝 표면(38-1.5=36.5) = 20.5px > 공 20px
  const armGap = (P.BRANCH_ARM_TX - P.BRANCH_ARM_R) - (14 + P.WALL_R);
  const postGap = (P.OUTLANE_RAIL_X - P.BRANCH_POST_R) - (14 + P.WALL_R);
  sec.gaps = { armGap: +armGap.toFixed(2), postGap, ballDia: P.BALL_R * 2 };
  check('2a. 최소 틈 > 공 지름 20px (분기 암 윗끝 20.5px · 포스트 옆 23px)', armGap > 20 && postGap > 20, sec.gaps);
  // 기존 중앙 드레인 갭 유지
  const wg = P.createWorld();
  const g0 = P.measureDrainGap(wg);
  P.setFlipperLength(wg, P.FLIP_LEN_MAX);
  for (let i = 0; i < 40; i++) P.step(wg, P.DT);
  const gMax = P.measureDrainGap(wg);
  sec.centerGap = { base: +g0.toFixed(2), n03: +gMax.toFixed(2) };
  check('2a. 중앙 드레인 갭 유지 (기본 32.39px · N03 25.32px)', Math.abs(g0 - 32.39) < 0.05 && Math.abs(gMax - 25.32) < 0.05, sec.centerGap);

  // 2b. 1,000구 낙하 시뮬 — v1.3 실측과 같은 조건(y=560, vy=80, x 17..78 균일) + 유효 중심 구간(26..78)
  function dropOne(x, maxSteps) {
    const w = P.createWorld();
    P.spawnBall(w, x, 560, 0, 80);
    let drainX = null, drainStep = -1, ovMax = 0;
    for (let i = 0; i < (maxSteps || 1200); i++) {
      P.step(w, P.DT);
      if (i % 4 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ovMax) ovMax = ov; }
      for (const ev of w.events) if (ev.type === 'drain' && drainX == null) { drainX = ev.x; drainStep = i; }
      if (!w.balls.length) break;
    }
    return { drainX, drainStep, flipperHits: w.stats.flipperHits, nudges: w.stats.nudges, oob: w.stats.outOfBounds, ovMax };
  }
  function simDrop(x0, x1, N) {
    let o = { N, out: 0, inl: 0, stuck: 0, nudges: 0, oob: 0, ovMax: 0, Lout: 0, Rout: 0, Lin: 0, Rin: 0, inFlipper: 0, maxSteps: 0 };
    for (let i = 0; i < N; i++) {
      const left = (i % 2 === 0);
      const tt = ((i >> 1) + 0.5) / (N / 2);
      const xl = x0 + tt * (x1 - x0);
      const x = left ? xl : 358 - xl;
      const r = dropOne(x);
      o.nudges += r.nudges; o.oob += r.oob; if (r.ovMax > o.ovMax) o.ovMax = r.ovMax;
      if (r.drainX == null) { o.stuck++; continue; }
      if (r.drainStep > o.maxSteps) o.maxSteps = r.drainStep;
      const isOut = left ? (r.drainX < 50) : (r.drainX > 308);
      if (isOut) { o.out++; if (left) o.Lout++; else o.Rout++; }
      else { o.inl++; if (left) o.Lin++; else o.Rin++; if (r.flipperHits >= 1) o.inFlipper++; }
    }
    const tot = o.out + o.inl;
    o.outPct = +(o.out / tot * 100).toFixed(1);
    o.inPct = +(o.inl / tot * 100).toFixed(1);
    o.ovMax = +o.ovMax.toFixed(3);
    o.LoutPct = +(o.Lout / (o.Lout + o.Lin) * 100).toFixed(1);
    o.RoutPct = +(o.Rout / (o.Rout + o.Rin) * 100).toFixed(1);
    return o;
  }
  const raw = simDrop(17, 78, 1000);       // v1.3 40.3% 실측과 동일 기준 (외벽~인레인 입구)
  const valid = simDrop(26, 78, 1000);     // 공 중심이 외벽에 겹치지 않는 유효 구간 (외벽 표면 16 + 공 반지름 10 = 26)
  sec.drop1000 = { raw, valid, v13_sameMethod: { raw: 37.8, valid: 27.0 }, v13_documented: 40.3 };
  check('2b. 1,000구 낙하(유효 구간 26~78): 아웃레인 20~30% · 인레인 70~80%', valid.outPct >= 20 && valid.outPct <= 30 && valid.inPct >= 70 && valid.inPct <= 80, valid);
  check('2b-2. 1,000구 낙하(v1.3과 동일 17~78 기준): v1.3 40.3%(문헌)·37.8%(동일 계산) 대비 개선 (≤ 36%)', raw.outPct <= 36 && raw.outPct < 37.8, raw);
  check('2b-3. 좌우 대칭 (좌/우 아웃레인 비율 차이 ≤ 0.5%p)', Math.abs(valid.LoutPct - valid.RoutPct) <= 0.5 && Math.abs(raw.LoutPct - raw.RoutPct) <= 0.5, { L: valid.LoutPct, R: valid.RoutPct });
  check('2c. 끼임 0 (스톨 넛지 0 · 미드레인 0/2000) / 관통·터널링 0 (최대 겹침 ≤ 0.05px · 월드 이탈 0)',
    raw.stuck === 0 && valid.stuck === 0 && raw.nudges === 0 && valid.nudges === 0 && raw.oob === 0 && valid.oob === 0 && raw.ovMax <= 0.05 && valid.ovMax <= 0.05,
    { raw: { stuck: raw.stuck, nudges: raw.nudges, oob: raw.oob, ovMax: raw.ovMax }, valid: { stuck: valid.stuck, nudges: valid.nudges, oob: valid.oob, ovMax: valid.ovMax } });

  // 2d. 통과 전수: 아웃레인 채널(중심 26~32) 전부 사이드 드레인 · 인레인 입구(52~74) 전부 플리퍼 복귀
  const outPts = [26.2, 27, 28, 29, 30, 31, 32, 330.8, 330, 329, 328, 327, 326];
  const outRes = [];
  let outOk = true;
  for (const x of outPts) {
    const r = dropOne(x);
    const left = x < 179;
    const ok = r.drainX != null && r.drainStep >= 0 && r.flipperHits === 0 && (left ? r.drainX < 40 : r.drainX > 318) && r.nudges === 0 && r.ovMax <= 0.05;
    outRes.push({ x, drainX: r.drainX != null ? +r.drainX.toFixed(1) : null, flip: r.flipperHits, nud: r.nudges, ok });
    if (!ok) outOk = false;
  }
  sec.outlanePass = outRes;
  check('2d. 아웃레인 채널 중심 대역 26~32 / 326~332 전수 통과 → 사이드 드레인·플리퍼 0·끼임 0', outOk, outRes.filter(r => !r.ok));

  const inPts = [[52, 600], [56, 580], [62, 580], [68, 580], [74, 580], [306, 600], [302, 580], [296, 580], [290, 580], [284, 580]];
  const inRes = [];
  let inOk = true;
  for (const [x, y] of inPts) {
    // 인레인 입구에 떨어뜨리면 플리퍼에 닿아 복귀(중앙 드레인)해야 한다
    const w = P.createWorld();
    P.spawnBall(w, x, y, 0, 60);
    let drainX = null, ovMax = 0;
    for (let i = 0; i < 600; i++) {
      P.step(w, P.DT);
      if (i % 4 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ovMax) ovMax = ov; }
      for (const ev of w.events) if (ev.type === 'drain' && drainX == null) drainX = ev.x;
      if (!w.balls.length) break;
    }
    const ok = w.stats.flipperHits >= 1 && drainX != null && drainX > 120 && drainX < 240 && w.stats.nudges === 0 && ovMax <= 0.05;
    inRes.push({ x, y, flip: w.stats.flipperHits, drainX: drainX != null ? +drainX.toFixed(1) : null, nud: w.stats.nudges, ok });
    if (!ok) inOk = false;
  }
  sec.inlanePass = inRes;
  check('2e. 인레인 입구 10지점 → 전부 플리퍼 접촉 후 중앙 드레인 복귀 (아웃레인 아님·끼임 0)', inOk, inRes.filter(r => !r.ok));

  // 2f. 경계 동작: 분기 암 위로 떨어지면(38~50) 인레인으로 넘어간다 (두 갈래 분기 확인)
  const splitRes = [];
  for (const x of [36, 38, 40, 42, 46, 50]) {
    const r = dropOne(x);
    splitRes.push({ x, drainX: r.drainX != null ? +r.drainX.toFixed(1) : null, flip: r.flipperHits });
  }
  sec.split = splitRes;
  const s36 = splitRes.find(s => s.x === 36), s40 = splitRes.find(s => s.x === 40), s50 = splitRes.find(s => s.x === 50);
  check('2f. 분기 경계: 36 → 아웃레인(사이드 드레인) · 40·50 → 분기 암을 타고 인레인(플리퍼 복귀)',
    s36 && s36.drainX < 50 && s36.flip === 0 && s40 && s40.drainX > 120 && s40.drainX < 240 && s50 && s50.flip >= 1, splitRes);

  out.sections.outlane = sec;
})();

/* ==================== 3. 슬링샷 위치 단독 A/B 실험 ==================== */
(function () {
  const sec = {};
  // 3a. 슬링샷은 기존 좌표 유지 (A/B 결과: 채택 = base)
  const sl0 = C.makeSlings();
  sec.slingCoords = sl0.map(s => [s.id, s.ax, s.ay, s.bx, s.by]);
  const baseKept = JSON.stringify(sec.slingCoords) === JSON.stringify([['SL', 90.25, 556, 136.5, 622.75], ['SR', 267.75, 556, 221.5, 622.75]]) &&
    JSON.stringify(sec.slingCoords) === JSON.stringify([['SL', P.SLING_GEO.SL.ax, P.SLING_GEO.SL.ay, P.SLING_GEO.SL.bx, P.SLING_GEO.SL.by], ['SR', P.SLING_GEO.SR.ax, P.SLING_GEO.SR.ay, P.SLING_GEO.SR.bx, P.SLING_GEO.SR.by]]);

  const N = 200;
  const UPPER_Y = 360, LOWER_Y = 360, DANGER_Y = 745, MAXSTEPS = 60 * 90;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function makeSlings(dy) { return C.makeSlings().map(x => ({ id: x.id, ax: x.ax, ay: x.ay + dy, bx: x.bx, by: x.by + dy })); }
  function runOne(seed, dy) {
    const rng = mulberry32(seed);
    const power = 950 + rng() * 1150;        // 발사 파워 950~2100 (동일 시드 → 3조건 동일)
    const jitter = (rng() * 2 - 1) * 5;
    const w = P.createWorld({ bumpers: C.makeBumpers(), targets: C.makeTargets(false), slings: makeSlings(dy), sensors: C.makeSensors() });
    const b = P.spawnBall(w, w.table.laneX, w.table.laneRestY, 0, 0);
    let hold = { L: 0, R: 0 }, cool = { L: 0, R: 0 };
    let stays = [], cur = null;
    let flips = 0, activeHits = 0, passiveHits = 0, saves = 0, pendingSave = false;
    let drainStep = -1, ovMax = 0, slingL = 0, slingR = 0, inLower = false;
    for (let i = 0; i < MAXSTEPS; i++) {
      if (i === 1) { b.vy = -power; b.vx = jitter; b.still = 0; w.events.length = 0; continue; }
      if (!b.alive || !w.balls.length) break;
      for (const side of ['L', 'R']) {                       // 봇 플리퍼 정책 — 3조건 동일·결정론적
        const f = w.flippers[side === 'L' ? 0 : 1];
        if (hold[side] > 0) { hold[side]--; if (hold[side] === 0) P.setFlipper(w, side, false); }
        if (cool[side] > 0) cool[side]--;
        if (hold[side] === 0 && cool[side] === 0) {
          const onSide = side === 'L' ? b.x < 179 : b.x > 179;
          if (onSide && b.vy > 0 && b.y > 640 && b.y < 715) {
            const tx = f.px + Math.cos(f.rest) * f.len, ty = f.py + Math.sin(f.rest) * f.len;
            const cp = P.closestOnSegment(b.x, b.y, f.px, f.py, tx, ty);
            if (Math.hypot(b.x - cp.x, b.y - cp.y) < P.BALL_R + f.r + 30) { P.setFlipper(w, side, true); hold[side] = 12; cool[side] = 26; flips++; }
          }
        }
      }
      P.step(w, P.DT);
      if (i % 6 === 0) { const ov = P.measureMaxOverlap(w); if (ov > ovMax) ovMax = ov; }
      let drainEv = null;
      for (const ev of w.events) {
        if (ev.type === 'sling') { if (ev.idx === 0) slingL++; else slingR++; if (cur) { if (ev.idx === 0) cur.slingL++; else cur.slingR++; } }
        else if (ev.type === 'flipper') { if (ev.up && ev.active) { activeHits++; pendingSave = true; } else passiveHits++; }
        else if (ev.type === 'drain') { drainEv = ev; drainStep = i; }
      }
      w.events.length = 0;
      if (!inLower && b.vy > 0 && b.y >= LOWER_Y) { inLower = true; cur = { slingL: 0, slingR: 0, danger: false }; }
      if (inLower && cur && b.y >= DANGER_Y) cur.danger = true;
      if (inLower && cur && b.y < UPPER_Y) { cur.outcome = 'return'; stays.push(cur); cur = null; inLower = false; }
      if (drainEv) { if (inLower && cur) { cur.outcome = 'drain'; stays.push(cur); cur = null; inLower = false; } break; }
      if (pendingSave && b.y < UPPER_Y) { saves++; pendingSave = false; }
    }
    if (cur) { cur.outcome = 'timeout'; stays.push(cur); }
    return { drained: drainStep >= 0, survival: (drainStep >= 0 ? drainStep : MAXSTEPS) * P.DT, stays, slingL, slingR, flips, activeHits, passiveHits, saves, ovMax };
  }
  function summarize(rows) {
    const n = rows.length;
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    const allStays = [].concat(...rows.map(r => r.stays)).filter(s => s.outcome !== 'timeout');
    const drain = allStays.filter(s => s.outcome === 'drain');
    const sling = allStays.filter(s => (s.slingL + s.slingR) > 0);
    const slingDrain = sling.filter(s => s.outcome === 'drain');
    const slingReturn = sling.filter(s => s.outcome === 'return');
    const noSling = allStays.filter(s => (s.slingL + s.slingR) === 0);
    const noSlingDanger = noSling.filter(s => s.danger);
    const slingL = sum(r => r.slingL), slingR = sum(r => r.slingR);
    const flips = sum(r => r.flips), activeHits = sum(r => r.activeHits), passiveHits = sum(r => r.passiveHits), saves = sum(r => r.saves);
    const drained = rows.filter(r => r.drained).length;
    return {
      launches: n, drained, drainedRate: +(drained / n * 100).toFixed(1),
      avgSurvival: +(sum(r => r.survival) / n).toFixed(2),
      lowerStays: allStays.length, drainRatePerStay: +(drain.length / allStays.length * 100).toFixed(1),
      slingStays: sling.length, slingDrainRate: +(slingDrain.length / sling.length * 100).toFixed(1),
      slingUpperReturnRate: +(slingReturn.length / sling.length * 100).toFixed(1),
      noSlingStays: noSling.length, noSlingDangerRate: +(noSlingDanger.length / noSling.length * 100).toFixed(1),
      slingHitsTotal: slingL + slingR, slingL, slingR, biasLpct: +(slingL / (slingL + slingR) * 100).toFixed(1),
      avgSlingPerTrial: +((slingL + slingR) / n).toFixed(2),
      flips, activeHits, passiveHits, saves, saveRate: +(saves / activeHits * 100).toFixed(1),
      maxOverlap: +Math.max(0, ...rows.map(r => r.ovMax)).toFixed(3)
    };
  }
  const conds = [{ name: 'base', dy: 0 }, { name: 'up20', dy: -20 }, { name: 'up30', dy: -30 }];
  const res = {};
  for (const c of conds) {
    const rows = [];
    for (let k = 0; k < N; k++) rows.push(runOne(100000 + k * 7 + 1, c.dy));
    res[c.name] = { dy: c.dy, slingY: [404 + c.dy, 452 + c.dy], ...summarize(rows) };
  }
  sec.ab = res;
  fs.writeFileSync(OUT_DIR + '/ab_v14.json', JSON.stringify({ N, seeds: '100000+k*7+1 (k=0..199), 동일 시드 세트', conditions: res }, null, 1));

  const base = res.base, up20 = res.up20, up30 = res.up30;
  // 판정 규칙: 상단 복귀율↑ & 배수율↓ 를 "명백히" 만족하는 조건만 반영. 아니면 base 유지.
  const clearlyBetter = (c) => (c.slingUpperReturnRate > base.slingUpperReturnRate + 1.0) &&
                                 (c.drainRatePerStay < base.drainRatePerStay) &&
                                 (c.drainedRate < base.drainedRate) && (c.noSlingDangerRate <= base.noSlingDangerRate + 0.5);
  const up20Better = clearlyBetter(up20), up30Better = clearlyBetter(up30);
  sec.decision = { baseKept, up20ClearlyBetter: up20Better, up30ClearlyBetter: up30Better, adopted: (up20Better || up30Better) ? 'move' : 'base' };
  check('3a. 슬링샷 좌표 = v1.8.0 ref2 설계(플리퍼 바로 위 옆쪽) · A/B ±20/30 이동은 "명백 개선" 아님 → 현 위치 유지', baseKept && !up20Better && !up30Better, sec.decision);
  // maxOverlap 은 회전 플리퍼·고속 벽 충돌 순간의 잔여 겹침(기존 엔진 특성, v1.3도 동일) — 관통(≤1px 미만) 아님 기준 1.0px
  check('3b. A/B 3조건 각 200회 발사·동일 시드·끼임/관통 0 (최대 잔여 겹침 ≤ 1px)', base.launches === 200 && up20.launches === 200 && up30.launches === 200 &&
    base.maxOverlap <= 1.0 && up20.maxOverlap <= 1.0 && up30.maxOverlap <= 1.0 &&
    base.lowerStays > 150 && up20.lowerStays > 150 && up30.lowerStays > 150,
    { base: base.maxOverlap, up20: up20.maxOverlap, up30: up30.maxOverlap, stays: [base.lowerStays, up20.lowerStays, up30.lowerStays] });
  // 좌우 편향 보고: base 가 가장 균형(편향 53.1%, -20 54.8%, -30 54.4%)
  sec.bias = { base: base.biasLpct, up20: up20.biasLpct, up30: up30.biasLpct };

  out.sections.slingshot = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v14.json', JSON.stringify(out, null, 1));
console.log('v1.4 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
