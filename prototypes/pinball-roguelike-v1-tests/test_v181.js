/* ============================================================================
 * 핀볼 로그라이크 v1.8.1 — 렌더링·UI 레이아웃 4파트 + 밀도/필리그리/HUD 압축 자동 검증 (Node v22, DOM 없음)
 *   1. HUD 2줄 압축: #objRow = 목표 라벨 + 진행바 + 우측 [현재]/[목표] 점수 블록(우측 정렬·12px 대칭 패딩·box-sizing)
 *   2. 외곽 덩굴·꽃: 외곽 프레임 마스크(evenodd clip) 안쪽 코너 완충 영역 전용 · 화면 밖/사각 절단 0 · 필리그리 라인 · LEAF_S
 *      · GAME 3 체커보드 디더 제거 → 부드러운 타원 그라데이션 · 별자리 동심원 궤도선
 *   3. 오브젝트: 스프라이트 시각 스케일(+8/+6/+8%) · 3칸 레벨 슬롯 핍(lv1=1·lv2=2·lv3=3) · 라벨 밀착 · 플리퍼 원형 링 제거 ·
 *      하단 기둥 → 드레인 바 연결 · 발사 게이트 트림/래치 정렬
 *   4. COMBO ×N (제로패딩·자간 제거) · 카드 아트 슬롯 130×84 / miniCv 127×81 · 카드 텍스트 keep-all
 * ============================================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { P, C, E, S, R, G, DIR } = require('./load.js');

const OUT_DIR = '/workspace/tmp/pinball-v1.8.1';
try { fs.mkdirSync(OUT_DIR, { recursive: true }); } catch (e) { /* noop */ }
const read = (f) => fs.readFileSync(DIR + f, 'utf8');
const htmlSrc = read('index.html');
const renderSrc = read('render.js');
const botSrc = read('starfallBotanical.js');
const miniSrc = read('minicards.js');
const readmeSrc = read('README.md');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const out = { checks: [], sections: {} };
let fails = 0;
function check(name, cond, detail) {
  out.checks.push({ name, pass: !!cond, detail: detail === undefined ? null : detail });
  if (!cond) { fails++; console.log('  ✗ FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 700)); }
  return !!cond;
}

/* ── 0. 버전 ── */
check('0. 버전 v1.8.1: title · meta · ovVer · README 제목',
  /<title>핀볼 로그라이크 v1\.8\.1<\/title>/.test(htmlSrc) && /<meta name="version" content="v1\.8\.1">/.test(htmlSrc) &&
  /<div class="ovVer">v1\.8\.1<\/div>/.test(htmlSrc) && /^# .*v1\.8\.1/.test(readmeSrc), null);

/* ── 1. HUD 2줄 압축 ───────────────────────────────────────────────────── */
(function () {
  const iRow = htmlSrc.indexOf('<div id="objRow">');
  const iWrap = htmlSrc.indexOf('<div id="objWrap">', iRow);
  const iScore = htmlSrc.indexOf('<div id="scoreRow">', iRow);
  const iRowEnd = htmlSrc.indexOf('</header>', iRow);
  const sec = {
    inside: iRow > 0 && iWrap > iRow && iScore > iWrap && iScore < iRowEnd,
    singleScore: (htmlSrc.match(/id="scoreVal"/g) || []).length === 1 && (htmlSrc.match(/id="scoreRow"/g) || []).length === 1,
    order: iWrap < htmlSrc.indexOf('</div>', iScore) && htmlSrc.indexOf('id="objText"', iRow) < htmlSrc.indexOf('id="scoreRow"', iRow),
    rightAlign: /#scoreRow \{[^}]*justify-content: flex-end/.test(htmlSrc) && /#scoreRow \{[^}]*white-space: nowrap/.test(htmlSrc),
    objRow: /#objRow \{[^}]*display: flex[^}]*height: 24px/.test(htmlSrc),
    padSym: /#hud \{[^}]*box-sizing: border-box[^}]*padding: 2px 12px 1px/.test(htmlSrc),
    scoreVal24: /#scoreVal \{[^}]*font-size: 24px/.test(htmlSrc),
    chip18: /#effectChips \{[^}]*height: 18px/.test(htmlSrc),
    hrow24: /\.hrow \{[^}]*height: 24px/.test(htmlSrc),
    // 2줄: hrow + objRow (+ effectChips) — 독립 scoreRow 줄 제거
    twoLine: !/<div id="scoreRow">[\s\S]{0,200}전에/.test(htmlSrc) && /<header id="hud">[\s\S]*class="hrow"[\s\S]*id="objRow"[\s\S]*id="effectChips"[\s\S]*<\/header>/.test(htmlSrc)
  };
  check('1. HUD 2줄 압축: #objRow 안에 목표 라벨·진행바·#scoreRow([현재]/[목표]) · 우측 정렬(nowrap) · #hud box-sizing+12px 대칭 패딩 · scoreVal 24px · chips 18px',
    Object.values(sec).every(Boolean), sec);
})();

/* ── 2. 외곽 덩굴·꽃 마스크 · 필리그리 · 배경 ──────────────────────────── */
(function () {
  const sec = {};
  const sb = { document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }, console };
  sb.globalThis = sb; vm.createContext(sb);
  vm.runInContext(botSrc, sb, { filename: 'starfallBotanical.js' });
  vm.runInContext(read('physics.js'), sb, { filename: 'physics.js' });
  const SB = sb.StarfallBotanical;

  sec.leafS = !!SB.SPRITE_MAPS.LEAF_S && SB.SPRITE_MAPS.LEAF_S.rows.length === 5 && SB.SPRITE_MAPS.LEAF_S.rows[0].length === 7 && !!SB.SPRITE_MAPS.LEAF_S_DORMANT;
  sec.filigree = typeof SB.drawPixelFiligree === 'function' && [1, 2, 3].every(st => Array.isArray(SB.STAGE_ART[st].filigree) && SB.STAGE_ART[st].filigree.length > 0);
  sec.mask = /bgCtx\.clip\('evenodd'\)/.test(botSrc) && /bgCtx\.rect\(8, 36, 384, 756\)/.test(botSrc) && /bgCtx\.lineTo\(200 - 186 \* Math\.cos\(at\), 190 - 150 \* Math\.sin\(at\)\)/.test(botSrc);
  sec.noSideVines = [1, 2, 3].every(st => SB.STAGE_ART[st].vines.every(v => v.pts.every(p => p[0] >= 9 && p[0] <= 60)));

  // 픽셀 마스크: 외곽 프레임(월드 18..382 × 38..) 안쪽 · 아치 바깥 · 좌우 기둥 열(월드 x<0)에 픽셀 0
  function makeBgCtx() {
    let tf = { sx: 1, sy: 1, tx: 0, ty: 0 }; const stack = []; const rects = []; const points = [];
    const api = {
      _rects: rects, _points: points, imageSmoothingEnabled: true, fillStyle: '#000',
      save() { stack.push({ ...tf }); }, restore() { tf = stack.pop() || tf; },
      translate(x, y) { tf.tx += tf.sx * x; tf.ty += tf.sy * y; }, scale(x, y) { tf.sx *= x; tf.sy *= y; }, setTransform() {},
      beginPath() {}, rect() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {},
      fillRect(x, y, w, h) { const x0 = tf.tx + tf.sx * x, y0 = tf.ty + tf.sy * y, x1 = tf.tx + tf.sx * (x + w), y1 = tf.ty + tf.sy * (y + h); rects.push({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }); },
      drawImage(img, dx, dy, dw, dh) { const kw = dw / img.width, kh = dh / img.height; for (const p of (img._pixels || [])) for (const cx of [p.x, p.x + 1]) for (const cy of [p.y, p.y + 1]) points.push([tf.tx + tf.sx * (dx + cx * kw), tf.ty + tf.sy * (dy + cy * kh)]); }
    };
    return api;
  }
  function makeMockCanvas() {
    const cv = { width: 0, height: 0, _pixels: [] };
    let ctx = null;
    cv.getContext = () => {
      if (ctx) return ctx;
      ctx = { imageSmoothingEnabled: true, fillStyle: '#000', fillRect(x, y, w, h) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) cv._pixels.push({ x: x + i, y: y + j }); }, fillText() {}, save() {}, restore() {}, translate() {}, scale() {} };
      return ctx;
    };
    return cv;
  }
  const sb2 = { document: { createElement: () => makeMockCanvas() }, console };
  sb2.globalThis = sb2; vm.createContext(sb2);
  vm.runInContext(botSrc, sb2, { filename: 'starfallBotanical.js' });
  vm.runInContext(read('physics.js'), sb2, { filename: 'physics.js' });
  const SB2 = sb2.StarfallBotanical;
  const world = sb2.PinballPhysics.createWorld({});
  const segs = world.table.segments;
  function archY(x) { const t = (x - 200) / 186; return Math.abs(t) >= 1 ? 190 : 190 - 150 * Math.sqrt(1 - t * t); }
  function dSeg(px, py, s) { const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy; let t = L2 > 1e-9 ? ((px - s.ax) * dx + (py - s.ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (s.ax + dx * t), py - (s.ay + dy * t)); }
  const stats = {}; let outsideFrame = 0, insidePlay = 0, minClear = Infinity, nearEdge = 0;
  for (const stage of [1, 2, 3]) {
    const c = makeBgCtx();
    SB2.renderStageBotanicals(c, stage, 2);
    const samples = [];
    for (const r of c._rects) { const nx = Math.max(1, Math.round(r.w) + 1), ny = Math.max(1, Math.round(r.h) + 1); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) samples.push([r.x + r.w * i / (nx - 1 || 1), r.y + r.h * j / (ny - 1 || 1)]); }
    for (const p of c._points) samples.push(p);
    let bad = 0, inPl = 0, edge = 0;
    for (const [px, py] of samples) {
      if (px < 18 || px > 382 || py < 38) { bad++; }                        // 프레임 완충 밖(화면 밖 절단 방지)
      if (px > 16 && px < 384 && py > archY(px) && py < 790) inPl++;        // 플레이필드 침범
      for (const s of segs) { const cl = dSeg(px, py, s) - s.r; if (cl < minClear) minClear = cl; }
    }
    stats['s' + stage] = { rects: c._rects.length, pts: c._points.length, outsideFrame: bad, insidePlay: inPl };
    outsideFrame += bad; insidePlay += inPl;
  }
  sec.maskStats = stats;
  sec.minClear = +minClear.toFixed(2);
  check('2a. 3스테이지 장식 전 픽셀: 프레임 완충(월드 18..382 × ≥38) 안쪽 · 플레이필드 침범 0px · 모든 픽셀이 벽 표면에서 ≥2px 바깥',
    outsideFrame === 0 && insidePlay === 0 && minClear >= 2, sec.maskStats);
  out.sections.botanical = sec;
  check('2b. starfallBotanical: LEAF_S(7×5) 추가 · 필리그리 3스테이지 배치 · evenodd 외곽 마스크 코드 · 좌우 기둥 열(그리드 x<9) 바인 0',
    sec.leafS && sec.filigree && sec.mask && sec.noSideVines, sec);

  const bg = {
    noDither: !/for \(var gy = 36; gy <= 150; gy \+= step\)/.test(renderSrc) && !/\(gy \/ step \| 0\)\) & 1/.test(renderSrc),
    smoothAurora: /function drawAuroraDither\(bgC2, stage, st\)[\s\S]{0,600}bgC2\.ellipse\(200, 74, 172 \* f, 60 \* f/.test(renderSrc) && /var layers = 24;/.test(renderSrc),
    rings: /function drawConstellation\(bgC2, stage, st\)[\s\S]{0,2600}var ringA = stage === 3 \? 0\.20/.test(renderSrc) && /var ringCol = stage === 3 \? '255,226,150'/.test(renderSrc),
    laneKept: /stage === 3[\s\S]{0,200}fillRect\(346, 292, 38, 466\)/.test(renderSrc)
  };
  check('2c. 배경: GAME 3 체커보드 디더 제거(뢰프 0) → 부드러운 타원 24겹 그라데이션 · 별자리 동심원 궤도선(스테이지별 0.135/0.165/0.20) · 레인 황금빛 유지',
    Object.values(bg).every(Boolean), bg);
})();

/* ── 3. 오브젝트 스케일·핍·플리퍼·레일 ─────────────────────────────────── */
(function () {
  const s = strip(renderSrc);
  const sec = {
    vis: /var VIS_BUMPER = 1\.08, VIS_TARGET = 1\.06, VIS_SLING = 1\.08;/.test(renderSrc),
    bumperScale: /bSpr\.ax \* VIS_BUMPER/.test(renderSrc) && /bSpr\.w \* VIS_BUMPER, bSpr\.h \* VIS_BUMPER/.test(renderSrc),
    targetScale: /tSpr\.ax \* VIS_TARGET/.test(renderSrc) && /tSpr\.w \* VIS_TARGET, tSpr\.h \* VIS_TARGET/.test(renderSrc),
    slingScale: /slSp\.ax \* VIS_SLING/.test(renderSrc) && /slSp\.w \* VIS_SLING, slSp\.h \* VIS_SLING/.test(renderSrc) && /translate\(slSp\.sx \* 2, 0\); ctx\.scale\(-1, 1\)/.test(renderSrc),
    pips3: /function drawLvPips\(cx, cy, lv, color, spacing, size\) \{[\s\S]{0,700}for \(var i = 0; i < 3; i\+\+\)/.test(renderSrc) && /if \(i < n\) \{/.test(renderSrc) && /else \{\s*ctx\.fillStyle = 'rgba\(110,128,148,0\.30\)';/.test(renderSrc),
    pipCalls: /drawLvPips\(bmp\.x, labY \+ 10\.5, blv, lngColor\(blv, 'bumper'\), 5\.6, 2\.8\)/.test(renderSrc) && /drawLvPips\(tg\.x, tg\.y \+ 48\.6, tlv, lngColor\(tlv, 'target'\), 5\.4, 2\.8\)/.test(renderSrc),
    labelTight: /var labY = bmp\.y \+ 37\.5;/.test(renderSrc) && /fillTextCrisp\(String\(tg\.num\), tg\.x, tg\.y \+ 40,/.test(renderSrc),
    flipperClean: (() => {
      const a = s.indexOf('function drawFlipperLock(run, fl)');
      const b = s.indexOf('function drawFlipperHint(run, side)');
      const c = s.indexOf('function drawTargetLocks(run, obj)');
      const lock = s.slice(a, b), hint = s.slice(b, c);
      return !/ctx\.arc\(/.test(lock.slice(lock.indexOf('var state = bySide[side];'))) && /if \(state === 'next'\) \{\s*drawLockChevron/.test(lock) &&
        /else if \(state === 'done'\) \{\s*drawCheckMark/.test(lock) && !/ctx\.arc\(/.test(hint) && /moveTo\(mx - cw2, ay - ch2\)/.test(hint);
    })(),
    baseConnectors: /drawBrassPipe\(bgCtx, 14, 755, 14, 791\.5, pipeHalf\('wall'\)/.test(renderSrc) && /drawBrassPipe\(bgCtx, 44, 746, 44, 791\.5/.test(renderSrc) && /drawBrassPipe\(bgCtx, 314, 746, 314, 791\.5/.test(renderSrc) && /drawBrassPipe\(bgCtx, 344, 746, 344, 791\.5/.test(renderSrc) && /drawBrassPipe\(bgCtx, 386, 755, 386, 791\.5/.test(renderSrc),
    gateTrim: /var gAng = Math\.atan2\(gateSeg\.by - gateSeg\.ay, gateSeg\.bx - gateSeg\.ax\);/.test(renderSrc) && /var gx1 = gateSeg\.bx - Math\.cos\(gAng\) \* 6\.2/.test(renderSrc) && /rrPath\(gateSeg\.bx - 9\.6, gateSeg\.by - 3\.4/.test(renderSrc),
    physicsUntouched: /var VIS_BUMPER/.test(renderSrc) && !/VIS_BUMPER/.test(read('physics.js')) && !/VIS_BUMPER/.test(read('collision.js'))
  };
  check('3a. 시각 스케일(범퍼 +8% · 타깃 +6% · 슬링 +8%, 앵커 중심) · 3칸 레벨 슬롯 핍(lv1=1·lv2=2·lv3=3) · 라벨/번호 밀착(범퍼 labY +37.5 · 타깃 +40/+48.6)',
    sec.vis && sec.bumperScale && sec.targetScale && sec.slingScale && sec.pips3 && sec.pipCalls && sec.labelTight && sec.physicsUntouched, sec);
  check('3b. 플리퍼: 원형/이중 링 제거(작은 ∨ 셰브론·✓만) · 하단 기둥 5곳 드레인 바 연결 · 발사 게이트 트림+래치 정렬',
    sec.flipperClean && sec.baseConnectors && sec.gateTrim, sec);
  out.sections.objects = sec;
  // Level pip 동기화: facility lv1/2/3 → 3슬롯 점등 수 = lv (소스 규칙 검증)
  check('3c. 핍 동기화 규칙: drawLvPips(cx, cy, lv) → n = clamp(lv,1,3), 슬롯 i<n 만 점등(색+하이라이트), 나머지 어두운 슬롯 — lv1=1·lv2=2·lv3=3',
    /var n = Math\.max\(1, Math\.min\(3, lv \|\| 1\)\);/.test(renderSrc) && /var blv = facilityLevel\(run, 'bumper'\)/.test(renderSrc) && /var tlv = facilityLevel\(run, 'target'\)/.test(renderSrc), null);
})();

/* ── 4. 콤보 팝업 · 카드 화면 ──────────────────────────────────────────── */
(function () {
  const sec = {
    combo: /var label = '×' \+ pp\.combo;/.test(renderSrc) && /ctx\.fillText\('COMBO', 0, pp\.milestone \? -25 : -20\);/.test(renderSrc) &&
      !/C O M B O/.test(renderSrc) && !/pp\.combo < 10 \? '0' : ''/.test(renderSrc),
    totalLine: /drawTotalLine\(pp, cx, cy \+ Math\.max\(24, halfLabel \+ 14\), 12\);/.test(renderSrc),
    cArt: /\.card \.cArt \{[^}]*width: 130px; height: 84px/.test(htmlSrc) && /\.miniCv \{[^}]*width: 127px; height: 81px/.test(htmlSrc) && /\.card \.cArt \{[^}]*overflow: hidden/.test(htmlSrc),
    cMain: /\.card \.cMain \{[^}]*overflow: hidden/.test(htmlSrc) && /\.cRows \{[^}]*overflow: hidden/.test(htmlSrc),
    keepAll: /\.cardRow \{[^}]*word-break: keep-all/.test(htmlSrc) && /\.cardRow \{[^}]*overflow: hidden/.test(htmlSrc),
    threeCards: /function rollEffectCards\([\s\S]{0,1400}for \(var slot = 0; slot < 3; slot\+\+\)/.test(read('rewards.js')) && /run\.rewardChoices = root\.PinballRewards\.rollEffectCards/.test(read('game.js')),
    sheetRatio: (() => { const M = miniSrc.match(/var SHEET_W = (\d+), SHEET_H = (\d+);/); const cells = [...miniSrc.matchAll(/\[(\d+), (\d+), (\d+), (\d+)\]/g)].slice(0, 17).map(m => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
      // 셀이 시트 경계 안 (x+w ≤ SHEET_W, y+h ≤ SHEET_H)
      return M && cells.length === 17 && cells.every(c => c[0] >= 0 && c[1] >= 0 && c[0] + c[2] <= Number(M[1]) && c[1] + c[3] <= Number(M[2])); })()
  };
  check('4. COMBO ×N(제로패딩·자간 제거, "COMBO" + "×N") · 총점 줄 분리 유지 · 카드 아트 130×84(내부 127×81) overflow hidden · cMain/cRows/cardRow overflow hidden+keep-all · 보상 3택1 · 미니루프 셀 시트 경계 안',
    Object.values(sec).every(Boolean), sec);
  out.sections.cards = sec;
})();

out.fails = fails;
fs.writeFileSync(OUT_DIR + '/results_v181.json', JSON.stringify(out, null, 1));
console.log('v1.8.1 checks:', out.checks.length, 'fails:', fails);
process.exit(fails ? 1 : 0);
