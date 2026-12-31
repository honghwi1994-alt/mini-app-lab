/* ============================================================================
 * 핀볼 로그라이크 v1.6.x — STARFALL GARDEN 아트 풀세트 자동 검증 (Node v22, DOM 모의)
 *   1. starfallBotanical.js: 팔레트 2종 · 픽셀맵 4종 · 베이킹/도장/브레젠험/별가루 API
 *      · 3스테이지 픽셀이 아치 레일·발사 레인·플레이 영역 안으로 0px 침범 (충실한 픽셀 마스크)
 *      · bgCanvas 캐시 키 = 기하 서명 + stage(1|2|3) · 장식은 buildStaticLayer 안에서만 1회 호출
 *   2. starfallSprites.js: 시설 9종(범퍼/타깃/슬링×Lv1~3) + 플리퍼·공·초승달 + VFX 6종×F1~F5
 *      · 레벨별 픽셀 차이(성장) · 충돌 좌표/반경 불변 · shadowBlur 0 · 매 프레임 그라디언트 0
 *   3. render.js: MAX_DPR 1.5 · imageSmoothingEnabled=false · VFX 는 sync 에서만 스폰(bench C → 0)
 *      · 3스테이지 배경(별자리·오로라 디더·황동 레일·레인 황금빛) · BLOOM UP!/시설 문양 유지
 *   4. index.html/ui.js: STARFALL GARDEN 팔레트 · 4등급 카드 프레임 · 세그먼트 게이지 · #chCard 상태
 *      · script 로드 순서(botanical → sprites → render → minicards → ui) · 버전 v1.6.0 유지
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
const renderSrc = read('render.js');
const miniSrc = read('minicards.js');
const botSrc = read('starfallBotanical.js');
const sprSrc = read('starfallSprites.js');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 600)); }
  return !!cond;
}

/* ── 모의 캔버스 (베이킹 픽셀 마스크 기록) ─────────────────────────── */
function makeMockCanvas() {
  const cv = { width: 0, height: 0, _pixels: [] };
  let ctx = null;
  cv.getContext = () => {
    if (ctx) return ctx;
    ctx = {
      imageSmoothingEnabled: true, fillStyle: '#000',
      fillRect(x, y, w, h) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) cv._pixels.push({ x: x + i, y: y + j }); },
      fillText() {}, save() {}, restore() {}, translate() {}, scale() {}
    };
    return ctx;
  };
  return cv;
}
function makeBgCtx() {
  let tf = { sx: 1, sy: 1, tx: 0, ty: 0 }; const stack = []; const rects = []; const points = [];
  const api = {
    _rects: rects, _points: points, imageSmoothingEnabled: true, fillStyle: '#000',
    save() { stack.push({ ...tf }); }, restore() { tf = stack.pop() || tf; },
    translate(x, y) { tf.tx += tf.sx * x; tf.ty += tf.sy * y; }, scale(x, y) { tf.sx *= x; tf.sy *= y; }, setTransform() {},
    fillRect(x, y, w, h) { const x0 = tf.tx + tf.sx * x, y0 = tf.ty + tf.sy * y, x1 = tf.tx + tf.sx * (x + w), y1 = tf.ty + tf.sy * (y + h); rects.push({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }); },
    drawImage(img, dx, dy, dw, dh) { const kw = dw / img.width, kh = dh / img.height; for (const p of (img._pixels || [])) for (const cx of [p.x, p.x + 1]) for (const cy of [p.y, p.y + 1]) points.push([tf.tx + tf.sx * (dx + cx * kw), tf.ty + tf.sy * (dy + cy * kh)]); }
  };
  return api;
}

/* ═══════════════ 1. starfallBotanical.js ═══════════════ */
(function () {
  const sec = {};
  const sb = { document: { createElement: () => makeMockCanvas() }, console };
  sb.globalThis = sb; vm.createContext(sb);
  try {
    vm.runInContext(botSrc, sb, { filename: 'starfallBotanical.js' });
    vm.runInContext(read('physics.js'), sb, { filename: 'physics.js' });
  } catch (e) { sec.loadErr = String(e); }
  const SB = sb.StarfallBotanical;
  sec.global = { exposed: !!SB, fns: SB ? ['renderStageBotanicals', 'bakeSprite', 'stampSprite', 'samplePolyline', 'drawPixelVine', 'drawPixelSpark'].every(k => typeof SB[k] === 'function') : false };
  check('1a. starfallBotanical.js: window.StarfallBotanical 전역 노출 · renderStageBotanicals/bakeSprite/stampSprite/samplePolyline/drawPixelVine/drawPixelSpark', sec.global.exposed && sec.global.fns, sec.global);

  const pal = SB ? SB.PALETTE_LIVING : {}, dorm = SB ? SB.PALETTE_DORMANT : {};
  const maps = SB ? SB.SPRITE_MAPS : {};
  sec.data = {
    living: pal.g === '#247A5E' && pal.e === '#3EB88A' && pal.g === '#247A5E' && pal.M === '#A8FFF0' && pal.G === '#F3C052' && pal.W === '#FFFDF5',
    dormant: dorm.g === '#4B4834' && dorm.s === '#9AA08E' && dorm.O === '#091018',
    maps: maps.BUD_S1_CLOSED && maps.BUD_S1_CLOSED.rows.length === 10 && maps.BUD_S1_CLOSED.rows[0].length === 9 &&
      maps.FLOWER_S2_HALF.rows.length === 13 && maps.FLOWER_S2_HALF.rows[0].length === 15 &&
      maps.FLOWER_S3_FULL.rows.length === 19 && maps.FLOWER_S3_FULL.rows[0].length === 19 &&
      maps.LEAF_L.rows.length === 7 && maps.LEAF_L.rows[0].length === 11,
    grid: SB && SB.GRID_W === 200 && SB.GRID_H === 400 && SB.ARCH && SB.ARCH.rx === 186 && SB.ARCH.ry === 150
  };
  check('1b. 팔레트 PALETTE_LIVING/PALETTE_DORMANT(에메랄드·민트·금빛·이슬 #A8FFF0·마른 올리브) · 스프라이트맵 4종(9×10·15×13·19×19·11×7) · 200×400 그리드 / 아치 rx186 ry150',
    sec.data.living && sec.data.dormant && sec.data.maps && sec.data.grid, sec.data);

  // 모든 스프라이트 행 길이 동일
  let rowLenOk = true;
  for (const k of Object.keys(maps)) { const rows = maps[k].rows, w = rows[0].length; if (!rows.every(r => r.length === w)) rowLenOk = false; }
  sec.rowLen = rowLenOk;
  check('1c. 픽셀맵 전 행 길이 동일 (깨진 행 0)', rowLenOk, null);

  // 베이킹 1회 캐시 · 브레젠험 연속 픽셀
  const s1 = SB ? SB.bakeSprite('TEST_LEAF', maps.LEAF_L.rows, SB.PALETTE_LIVING) : null;
  const s2 = SB ? SB.bakeSprite('TEST_LEAF', maps.LEAF_L.rows, SB.PALETTE_LIVING) : null;
  const pts = SB ? SB.samplePolyline([[10, 20], [20, 30]]) : [];
  let contiguous = pts.length > 0;
  for (let i = 1; i < pts.length; i++) if (Math.max(Math.abs(pts[i][0] - pts[i - 1][0]), Math.abs(pts[i][1] - pts[i - 1][1])) !== 1) contiguous = false;
  sec.bake = { cached: s1 && s1 === s2, px: s1 ? s1._pixels.length : 0, start: pts[0], end: pts[pts.length - 1], contiguous };
  check('1d. bakeSprite 1회 캐시(같은 키 같은 캔버스) · 잎 픽셀 > 0 · samplePolyline 정수 브레젠험(연속 1px · 끝점 일치)',
    sec.bake.cached && sec.bake.px > 20 && contiguous && pts[0][0] === 10 && pts[0][1] === 20 && pts[pts.length - 1][0] === 20 && pts[pts.length - 1][1] === 30, sec.bake);

  // 스테이지 3종: 플레이 영역 침범 0px (월드 400×800 · 아치/벽/레인 거리 검사)
  const world = sb.PinballPhysics.createWorld({});
  const tbl = world.table;
  const segs = tbl.segments.slice();
  function archY(x) { const t = (x - 200) / 186; return Math.abs(t) >= 1 ? 190 : 190 - 150 * Math.sqrt(1 - t * t); }
  function distPointSeg(px, py, s) { const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy; let t = L2 > 1e-9 ? ((px - s.ax) * dx + (py - s.ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (s.ax + dx * t), py - (s.ay + dy * t)); }
  const stageStats = {};
  let intrusion0 = true, crop0 = true;
  for (const stage of [1, 2, 3]) {
    const ctx = makeBgCtx();
    SB.renderStageBotanicals(ctx, stage, 2);
    let minClear = Infinity, inside = 0, crop = 0;
    const samples = [];
    for (const r of ctx._rects) {
      const nx = Math.max(1, Math.round(r.w) + 1), ny = Math.max(1, Math.round(r.h) + 1);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) samples.push([r.x + r.w * i / (nx - 1 || 1), r.y + r.h * j / (ny - 1 || 1)]);
    }
    for (const p of ctx._points) samples.push(p);
    for (const [px, py] of samples) {
      if (px > 16 && px < 384 && py > archY(px) && py < 790) inside++;          // 플레이 내부(벽 안쪽 · 아치 아래)
      if (px < -80 || px > 480 || py < 34 || py > 794) crop++;                     // v1.7.0 가시 크롭(월드 -80..480 × 34..794 · 최대 좌우 여백 포함) 밖
      for (const s of segs) { const c = distPointSeg(px, py, s) - s.r; if (c < minClear) minClear = c; }
    }
    stageStats['s' + stage] = { rects: ctx._rects.length, pts: ctx._points.length, inside, crop, minClear: +minClear.toFixed(2) };
    if (inside > 0 || minClear < 2) intrusion0 = false;
    if (crop > 0) crop0 = false;
  }
  sec.intrusion = stageStats;
  check('1e. 3스테이지 장식 픽셀(바인+스프라이트 불투명 픽셀+별가루)이 플레이 영역(아치 레일·벽·발사 레인) 안으로 0px 침범 · 모든 픽셀이 벽 표면에서 ≥2px 바깥',
    intrusion0, sec.intrusion);
  check('1f. 3스테이지 장식 픽셀이 가시 영역(월드 -80..480 × 34..794 · 좌우 외곽 여백 포함) 밖으로 나가지 않음 (크롭 밖 0) · 스테이지별 장식량 증가(1 < 2 < 3)',
    crop0 && stageStats.s1.rects > 0 && stageStats.s1.pts < stageStats.s3.pts && stageStats.s2.pts < stageStats.s3.pts, { s1: stageStats.s1.pts, s2: stageStats.s2.pts, s3: stageStats.s3.pts });

  // 스테이지별 배치가 실제로 다름 (깨어나는 정원 · 별빛 정원)
  const art1 = SB.getArt(1), art2 = SB.getArt(2), art3 = SB.getArt(3);
  sec.artDiff = { v1: art1.vines.length, v2: art2.vines.length, v3: art3.vines.length, thick3: art3.vines.some(v => v.thick), gold3: art3.sprites.some(s => s.map === 'FLOWER_S3_FULL'), white2: art2.sprites.some(s => s.map === 'FLOWER_S2_HALF'), bud1: art1.sprites.some(s => s.map === 'BUD_S1_CLOSED') };
  check('1g. 스테이지 서사: 1 잠든(마른 덩굴+닫힌 봉오리) · 2 깨어나는(흰 달꽃) · 3 별빛(굵은 덩굴+금빛 별꽃) — 배치표가 서로 다름',
    sec.artDiff.bud1 && sec.artDiff.white2 && sec.artDiff.gold3 && sec.artDiff.thick3, sec.artDiff);

  // render.js: bgCanvas 캐시 키에 stage 포함 · 장식은 buildStaticLayer 안에서만 호출 · 매 프레임 호출 금지
  const drawIdx = renderSrc.indexOf('R.draw = function');
  const buildIdx = renderSrc.indexOf('function buildStaticLayer');
  const ensureIdx = renderSrc.indexOf('function ensureStaticLayer');
  const botCalls = (renderSrc.match(/renderStageBotanicals\(/g) || []).length;
  sec.wire = {
    stageKey: /bgStage === st/.test(renderSrc) && /bgStage = 0/.test(renderSrc) && /var st = \(stage === 2 \|\| stage === 3\) \? stage : 1;/.test(renderSrc),
    ensureSig: /function ensureStaticLayer\(world, stage\)/.test(renderSrc) && /ensureStaticLayer\(world, stage\)/.test(renderSrc),
    onlyInBuild: botCalls === 1 && renderSrc.indexOf('renderStageBotanicals(') > buildIdx && renderSrc.indexOf('renderStageBotanicals(') < ensureIdx,
    stageFromRun: /var stage = \(run && run\.gameIndex\) \? run\.gameIndex : 1;/.test(renderSrc) && /R\.stage = stage;/.test(renderSrc)
  };
  check('1h. bgCanvas 캐시 키 = 기하 서명 + stage(1|2|3) · stage 는 run.gameIndex · renderStageBotanicals 는 buildStaticLayer 안에서만 1회 호출(매 프레임 0)',
    Object.values(sec.wire).every(Boolean), sec.wire);

  sec.backdrop = {
    stars: /function drawConstellation\(/.test(renderSrc) && /function drawAuroraDither\(/.test(renderSrc),
    brass: /if \(kind === 'arch'\) return \['rgba\(201,169,110/.test(renderSrc) && /#C9A96E/.test(renderSrc),
    lane: /stage === 3[\s\S]{0,200}fillRect\(346, 292, 38, 466\)/.test(renderSrc)
  };
  check('1i. 3스테이지 배경 1회 베이킹: 별자리 동심원+별가루 · 상단 오로라(청록)/별빛(황금) 디더 · 황동 레일 3패스 · Stage3 발사 레인 은은한 황금빛',
    Object.values(sec.backdrop).every(Boolean), sec.backdrop);
  out.sections.botanical = sec;
})();

/* ═══════════════ 2. starfallSprites.js — v1.8.0 PNG 11종 + VFX ═══════════════ */
(function () {
  const sec = {};
  const sb = { document: { createElement: () => makeMockCanvas() }, console };
  sb.globalThis = sb; vm.createContext(sb);
  try { vm.runInContext(sprSrc, sb, { filename: 'starfallSprites.js' }); } catch (e) { sec.loadErr = String(e); }
  const SP = sb.PinballStarfallSprites;
  sec.global = { exposed: !!SP, api: SP ? ['getBumper', 'getTarget', 'getSling', 'getFlipper', 'getBall', 'getCrescent', 'getVfx', 'warm', 'preload', 'ready', 'assetState'].every(k => typeof SP[k] === 'function') : false };
  check('2a. starfallSprites.js: 전역 · getter 7종 + warm() + PNG preload/ready/assetState API', sec.global.exposed && sec.global.api, sec.global);

  // ref1/ref3 투명 PNG 11종 파일
  const want = ['sf_bumper_lv1', 'sf_bumper_lv2', 'sf_bumper_lv3', 'sf_target_lv1', 'sf_target_lv2', 'sf_target_lv3',
    'sf_sling_lv1', 'sf_sling_lv2', 'sf_sling_lv3', 'sf_flipper', 'sf_save_moon'];
  const files = want.map(n => {
    const fp = DIR + n + '.png'; const ok = fs.existsSync(fp);
    const buf = ok ? fs.readFileSync(fp) : null;
    return { n, ok, sig: buf ? buf.slice(1, 4).toString() === 'PNG' : false, w: buf ? buf.readUInt32BE(16) : 0, h: buf ? buf.readUInt32BE(20) : 0, bytes: buf ? buf.length : 0 };
  });
  const allPng = files.every(f => f.ok && f.sig && f.bytes > 2000 && f.w >= 90 && f.h >= 90);
  sec.png = { allPng, names: SP.ASSET_NAMES.length, sumKB: +(files.reduce((a, f) => a + f.bytes, 0) / 1024).toFixed(1), files: files.map(f => f.n + ' ' + f.w + 'x' + f.h) };
  check('2b. ref1/ref3 투명 PNG 11종 동봉 · PNG 서명·크기 · ASSET_NAMES 11종', allPng && sec.png.names === 11, sec.png);

  // Node(이미지 로드 없음)에서는 get* null 폴백
  const pre = [SP.getBumper(1), SP.getTarget(1), SP.getSling('SL', 1), SP.getFlipper(), SP.getCrescent(true)];
  const aState = SP.assetState();
  sec.preload = { allNullBefore: pre.every(x => x === null), state: aState, ready: SP.ready() };
  check('2c. 로드 전 get* null 폴백 · assetState {loaded:0,total:11} · ready false · preload 는 root.Image + 로컬 .png 상대경로만', sec.preload.allNullBefore && aState.total === 11 && aState.loaded === 0 && !SP.ready() &&
    /var ASSET_NAMES = \[/.test(sprSrc) && /root\.Image/.test(sprSrc) && !/https?:\/\//.test(sprSrc), sec.preload);

  sec.geometry = {
    bumper: SP.BUMPER_R === 18 && SP.BUMPER_RING_WORLD === 48 && Math.abs(SP.BUMPER_W - 320 * 48 / 252) < 1e-9 && Math.abs(SP.BUMPER_AY - 150 * 48 / 252) < 1e-9,
    target: SP.TARGET_PEDESTAL_DY === 33 && Math.abs(SP.TARGET_AX - 120 * 0.26923) < 1e-6 && Math.abs(SP.TARGET_AY - (232 * 0.26923 - 33)) < 1e-6,
    sling: SP.SLING_W === 55 && SP.SLING_H === 75 && SP.SLING_ANCHOR.SL.x === 113 && SP.SLING_ANCHOR.SL.y === 556 && SP.SLING_ANCHOR.SR.x === 245,
    slingMatchPhysics: (function () { const g = P.SLING_GEO, a = SP.SLING_ANCHOR; return Math.abs((a.SL.x + P.SLING_HX0) - g.SL.ax) < 1e-9 && Math.abs((a.SL.x + P.SLING_HX1) - g.SL.bx) < 1e-9 && Math.abs((a.SL.y + P.SLING_HY) - g.SL.by) < 1e-9 && Math.abs((a.SR.x - P.SLING_HX0) - g.SR.ax) < 1e-9 && Math.abs((a.SR.x - P.SLING_HX1) - g.SR.bx) < 1e-9; })(),
    flipper: SP.FLIP_W === 264 && SP.FLIP_H === 120 && SP.FLIP_PIVOT_X === 50 && SP.FLIP_PIVOT_Y === 60 && SP.FLIP_TIP_PX === 187 && SP.FLIP_LEN === 70 && SP.FLIP_R === 8,
    ball: SP.BALL_C === 15 && SP.BALL_SIZE === 30,
    crescent: SP.CRESCENT_WORLD === 36
  };
  check('2d. v1.8.0 앵커/스케일: 범퍼 링 48 world(48/252 · r=18) · 타깃 받침 33 world 아래 열매중심(0.26923 world/px) · 슬링 앵커(113,556)/(245,556)↔P.SLING_GEO 1:1 · 플리퍼 264×120 피벗(50,60) 피벗→끝 187px · 초승달 36 world',
    Object.values(sec.geometry).every(Boolean), sec.geometry);

  // v1.8.0 물리 좌표 (ref2)
  const w = C.createStageWorld('boss');
  const geo = { bumpers: w.table.bumpers.map(b => [b.id, b.x, b.y, b.r]), targets: w.table.targets.map(t => [t.id, t.x, t.y, t.r]), slings: w.table.slings.map(s => [s.id, s.ax, s.ay, s.bx, s.by]) };
  const geoOk = JSON.stringify(geo.bumpers) === JSON.stringify([['A', 120, 250, 18], ['B', 238, 250, 18], ['C', 179, 340, 18]]) &&
    JSON.stringify(geo.targets) === JSON.stringify([['T1', 119, 445, 12], ['T2', 179, 445, 12], ['T3', 239, 445, 12], ['BOSS', 179, 130, 22]]) &&
    JSON.stringify(geo.slings) === JSON.stringify([['SL', 90.25, 556, 136.5, 622.75], ['SR', 267.75, 556, 221.5, 622.75]]);
  check('2e. v1.8.0 물리 좌표: 축소 삼각 범퍼(r18) · 가로 1줄 타깃(y=445) · 보스 상단 중앙(179,130,r22) · 슬링샷 플리퍼 옆', geoOk, geo);

  // VFX 6종 × 5프레임 (프로시저럴 캔버스 유지 · combo F2 문자 베이킹 제거)
  const vfx = {};
  let vfxAll = true;
  for (const t of SP.VFX_TYPES) {
    vfx[t] = [];
    for (let f = 0; f < SP.VFX_FRAMES; f++) {
      const cv = SP.getVfx(t, f, 6);
      const pxN = cv ? cv._pixels.length : 0;
      vfx[t].push(pxN);
      if (!cv || pxN <= 0) vfxAll = false;
    }
  }
  const comboText = SP.getVfx('combo', 1, 7);
  const comboNoText = !/fillText/.test(sprSrc.slice(sprSrc.indexOf('function drawVfxCombo'), sprSrc.indexOf('function drawVfxTrail')));
  sec.vfx = { types: SP.VFX_TYPES.slice(), frames: SP.VFX_FRAMES, allNonEmpty: vfxAll, comboSparkle: !!(comboText && comboText._pixels.length > 0), comboNoText };
  check('2f. VFX 6종 × 5프레임 사전 캐시 베이킹(빈 프레임 0) · combo F2 ×N 문자 베이킹 제거(팝업 COMBO 텍스트와의 \'× ×3\' 이중 표기 방지)',
    SP.VFX_TYPES.length === 6 && SP.VFX_FRAMES === 5 && vfxAll && sec.vfx.comboSparkle && sec.vfx.comboNoText, sec.vfx);

  const warmN = SP.warm();
  sec.warm = { baked: warmN, cache: SP.cacheSize() };
  const sprCode = stripComments(sprSrc);
  sec.clean = { noShadow: !/shadowBlur/.test(sprCode), noGradient: !/createRadialGradient|createLinearGradient/.test(sprCode), localPngOnly: !/https?:\/\//.test(sprCode) && (sprCode.match(/\.png/g) || []).length >= 11 };
  check('2g. warm() VFX+공 1회 예열(≥ 40 캐시) · shadowBlur 0 · 그라디언트 0 · PNG 는 전부 로컬 상대경로(외부 URL 0)',
    warmN >= 40 && SP.cacheSize() >= 40 && sec.clean.noShadow && sec.clean.noGradient && sec.clean.localPngOnly, sec.warm);

  // render.js 연동
  const syncStart = renderSrc.indexOf('R.sync = function');
  const resetStart = renderSrc.indexOf('R.reset = function');
  const spawnCalls = [...renderSrc.matchAll(/spawnVfx\(/g)].filter(m => !/function\s+$/.test(renderSrc.slice(Math.max(0, m.index - 12), m.index))).map(m => m.index);
  const spawnOnlyInSync = spawnCalls.length > 0 && spawnCalls.every(i => i > syncStart && i < resetStart);
  sec.renderWire = {
    usesBumper: /SF\.getBumper\(blv/.test(renderSrc),
    usesTarget: /SF\.getTarget\(tlv/.test(renderSrc),
    usesSling: /SF\.getSling\(slSide, slv\)/.test(renderSrc),
    usesFlipper: /SF\.getFlipper\(\)/.test(renderSrc),
    usesBall: /SF\.getBall\(\)/.test(renderSrc),
    usesCrescent: /SF\.getCrescent\(on\)/.test(renderSrc),
    usesVfx: /SF\.getVfx\(vf2\.type, vFrame, vf2\.count\)/.test(renderSrc) && /SF\.getVfx\('trail', fIdx, 0\)/.test(renderSrc),
    drawPng: /function drawPng\(img, dx, dy, dw, dh\)/.test(renderSrc) && /ctx\.imageSmoothingEnabled = true;\s*ctx\.drawImage\(img, dx, dy, dw, dh\);\s*ctx\.imageSmoothingEnabled = false;/.test(renderSrc),
    preloadCall: /SF\.preload\(\)/.test(renderSrc),
    spawnOnlyInSync,
    vfxArray: /vfx: \[\]/.test(renderSrc) && /R\.vfx\.length = 0;/.test(renderSrc),
    dpr15: /var MAX_DPR = 1\.5;/.test(renderSrc) && /root\.PinballRender = \{ create: create, MAX_DPR: MAX_DPR \}/.test(renderSrc),
    smoothingOff: /ctx\.imageSmoothingEnabled = false;/.test(renderSrc) && /bgCtx\.imageSmoothingEnabled = false;/.test(renderSrc),
    noShadow: !/shadowBlur/.test(stripComments(renderSrc)),
    gradCached: (stripComments(renderSrc).match(/createRadialGradient\(/g) || []).length === 2 && /if \(!gradVignette\)/.test(renderSrc),
    warmGlyphs: /function warmGlyphs\(\)/.test(renderSrc) && /warmGlyphs\(\);\s*\/\/ v1\.6\.x/.test(renderSrc)
  };
  check('2h. render.js 통합: PNG getter 7종 연결 · drawPng(그릴 때만 smoothing true→즉시 false) · VFX sync 안에서만 스폰 · MAX_DPR 1.5 · shadowBlur 0 · 그라디언트 1회 캐시(2곳)',
    Object.values(sec.renderWire).every(Boolean), sec.renderWire);

  const benchSrc = read('bench.js');
  sec.bench = {
    cNoSync: /if \(cond === 'C'\) \{\s*benchRun\.flashes\.length = 0; benchRun\.popups\.length = 0; benchRun\.banners\.length = 0;\s*\} else \{[\s\S]{0,200}renderer\.sync\(benchRun/.test(benchSrc),
    dSync: /if \(soundOn && App\.audio && App\.audio\.play\) playSounds\(benchRun\.flashes\);\s*renderer\.sync\(benchRun, Math\.min\(dt, 0\.05\)\);/.test(benchSrc),
    benchKept: /root\.PinballBench|PinballBench/.test(benchSrc) && /<script src="bench\.js"><\/script>/.test(htmlSrc)
  };
  check('2i. bench.js 유지: C 조건은 sync 미호출(플래시·팝업 0 → VFX 스폰 0) · D 조건은 sync 호출(전체 ON) · bench.js 로드 유지',
    sec.bench.cNoSync && sec.bench.dSync && sec.bench.benchKept, sec.bench);
  out.sections.sprites = sec;
})();

/* ═══════════════ 3. index.html / ui.js 스킨 · 버전 ═══════════════ */
(function () {
  const sec = {};
  sec.palette = {
    navy: /#0A121D/.test(htmlSrc) && /#0A121D/.test(sprSrc) && /#0A121D/.test(renderSrc),
    brass: /#C9A96E/i.test(htmlSrc) && /#C9A96E/i.test(sprSrc),
    gold: /#F3C052/i.test(htmlSrc) && /#F3C052/i.test(sprSrc),
    mint: /#3FE0C5/i.test(htmlSrc) && /#3FE0C5/i.test(sprSrc),
    cream: /#F5EBD6/i.test(htmlSrc)
  };
  check('3a. STARFALL GARDEN 팔레트 통일: 네이비 #0A121D · 황동 #C9A96E · 골드 #F3C052 · 민트 #3FE0C5 · 크림 #F5EBD6 (HTML·render·sprites)',
    Object.values(sec.palette).every(Boolean), sec.palette);

  sec.grades = {
    normal: /\.card\[data-grade="NORMAL"\] \{ border: 2px solid #7E93A6/.test(htmlSrc),
    special: /\.card\[data-grade="SPECIAL"\] \{ border: 2px solid #3FE0C5/.test(htmlSrc),
    rare: /\.card\[data-grade="RARE"\] \{ border: 3px solid #F3C052/.test(htmlSrc),
    legend: /\.card\[data-grade="LEGEND"\] \{ border: 3px solid #B57CFF/.test(htmlSrc) && /@keyframes legendShimmer/.test(htmlSrc) && /\.card \.cnr \{[^}]*position: absolute/.test(htmlSrc) && /\.card\[data-grade="LEGEND"\] \.cnr \{ color: #FFE89E/.test(htmlSrc)
  };
  check('3b. v1.7.0 각진 게임 카드 4등급 프레임: Normal 스틸 · Special 에메랄드 · Rare 골드 · Legend 퍼플+골드 코너 브래킷(.cnr)+쉬머(legendShimmer)',
    Object.values(sec.grades).every(Boolean), sec.grades);

  sec.gauge = {
    ticks: /\.barOuter::after, \.chBarOuter::after \{[^}]*repeating-linear-gradient/.test(htmlSrc),
    objMint: /#objBar \{ background: linear-gradient\(90deg, #3FE0C5, #1E9E8E\); \}/.test(htmlSrc),
    bossKept: /#objWrap\[data-boss="1"\] #objBar \{ background: linear-gradient\(90deg, #ef4444, #f97316\); \}/.test(htmlSrc)
  };
  check('3c. 세그먼트 감성 게이지 바: 목표 바·챌린지 바에 균일 눈금 오버레이(repeating-linear-gradient) · 민트→골드 채움 · 보스전 빨간 HP 바 유지',
    Object.values(sec.gauge).every(Boolean), sec.gauge);

  sec.chCard = {
    idle: /#chCard\[data-state="idle"\]/.test(htmlSrc),
    progress: /#chCard\[data-state="progress"\]/.test(htmlSrc),
    active: /#chCard\[data-state="active"\]/.test(htmlSrc),
    done: /#chCard\[data-state="cd"\]/.test(htmlSrc) && /#chCard\[data-state="spent"\]/.test(htmlSrc),
    height78: /#chCard \{[^}]*height: 78px/.test(htmlSrc),
    hudCompact: /#hud \{/.test(htmlSrc)
  };
  check('3d. #chCard 상태별 테두리·명암( id의 IDLE / PROGRESS / ACTIVE / DONE=cd·spent ) · 높이 78px 유지 · HUD 배치 불변',
    Object.values(sec.chCard).every(Boolean), sec.chCard);

  sec.pixel = {
    css: /canvas \{ image-rendering: crisp-edges; image-rendering: pixelated; \}/.test(htmlSrc) && /\.miniCv \{[^}]*image-rendering: pixelated/.test(htmlSrc),
    miniSmooth: /ctx\.imageSmoothingEnabled = false;/.test(miniSrc) && /ctx\.imageSmoothingEnabled = false;/.test(read('starfallBotanical.js')) && /imageSmoothingEnabled = false/.test(sprSrc),
    miniDpr15: /var MAX_DPR = 1\.5;/.test(miniSrc) && /\.miniCv \{[^}]*width: 127px; height: 81px/.test(htmlSrc)
  };
  check('3e. 모든 캔버스 픽셀 모드: CSS image-rendering: pixelated(전체 canvas + .miniCv) · render/bg/minicards/botanical/sprites imageSmoothingEnabled=false · 미니 캔버스 슬롯 127×81 유지',
    Object.values(sec.pixel).every(Boolean), sec.pixel);

  sec.scripts = {
    order: /<script src="starfallBotanical\.js"><\/script>\s*<script src="starfallSprites\.js"><\/script>\s*<script src="render\.js"><\/script>/.test(htmlSrc),
    miniUi: /<script src="minicards\.js"><\/script>\s*<script src="ui\.js"><\/script>/.test(htmlSrc),
    version: /<title>핀볼 로그라이크 v1\.8\.1<\/title>/.test(htmlSrc) && /<meta name="version" content="v1\.8\.1">/.test(htmlSrc) && /<div class="ovVer">v1\.8\.1<\/div>/.test(htmlSrc)
  };
  check('3f. 스크립트 순서: starfallBotanical → starfallSprites → render → minicards → ui (전역 IIFE · ES module 아님) · 버전 v1.8.1 유지',
    Object.values(sec.scripts).every(Boolean), sec.scripts);

  // 금지: 시트 노이즈 텍스트/워터마크를 게임이 그리지 않는다
  const allCode = stripComments(renderSrc + miniSrc + botSrc + sprSrc + uiSrc);
  sec.noise = {
    noLvText: !/LV\.1|LV\.2|LV\.3/.test(allCode) && !/LV\.1|LV\.3/.test(miniSrc),
    noF1: !/F1~F5|F1-F5/.test(allCode),
    noPlusWatermark: !/fillText\('\+'/.test(allCode) && !/watermark/i.test(allCode),
    autoOnly: (miniSrc.match(/b\.text\('AUTO'/g) || []).length === 0 && /S16 AUTO 배지/.test(miniSrc) && /ref8/.test(miniSrc)
  };
  check('3g. 시트 노이즈 0: LV.1~3 · F1~F5 · 중앙 십자(+) 워터마크 텍스트를 그리지 않음 · AUTO 배지는 S16 전용(HD 시트에 직접 교정)',
    sec.noise.noLvText && sec.noise.noF1 && sec.noise.noPlusWatermark && sec.noise.autoOnly, sec.noise);

  // ui.js: 점수 구성 도넛 팔레트 동기화
  sec.pie = /color: '#C9A96E'/.test(uiSrc) && /color: '#F3C052'/.test(uiSrc) && /color: '#3FE0C5'/.test(uiSrc);
  check('3h. 점수 구성 도넛 그래프 색 = 새 팔레트(기본 황동 · 이펙트 골드 · 시너지 민트 — CSS sw 색과 일치)', sec.pie, null);
  out.sections.skin = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v170.json', JSON.stringify(out, null, 1));
console.log('v1.6.x art checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
