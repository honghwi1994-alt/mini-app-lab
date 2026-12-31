/* ============================================================================
 * starfallBotanical.js — STARFALL GARDEN 3스테이지 정원 픽셀 장식 (외부 PNG 없음)
 * ----------------------------------------------------------------------------
 *  · 문자열 픽셀맵 스프라이트 4종(닫힌 봉오리 · 반개화 흰 달꽃 · 만개 금빛 별꽃 · 잎사귀)을
 *    오프스크린 캔버스에 1회 굽고(bakeSprite), 정수 그리드에 도장처럼 찍는다(stampSprite).
 *  · 덩굴 줄기는 정수 브레젠험(samplePolyline)으로 샘플링해 3패스(외곽선 → 본체 → 좌상단 하이라이트)로
 *    그린다(drawPixelVine). 별가루/이슬은 1px~십자 픽셀(drawPixelSpark).
 *  · 좌표계: 200×400 가상 도트 그리드 (scale=2 → 400×800 월드). bgCtx 는 월드 변환이 걸린 상태.
 *  · 배치 원칙: 모든 픽셀은 상단 아치 레일(타원 중심 200,190 · rx 186 · ry 150)의 **바깥쪽(위) 여백**
 *    에만 둔다 → 공이 움직이는 플레이 영역 침범 0px (tests/test_v170.js 가 전 픽셀 거리 검증).
 *  · renderStageBotanicals(bgCtx, stage, scale) 는 bgCanvas 를 다시 그릴 때(스테이지 전환·resize)
 *    딱 1회만 호출한다 — 매 프레임 호출 금지.
 *  · 전역: window.StarfallBotanical = { renderStageBotanicals, ... } (IIFE · 기존 앱 규칙)
 * ========================================================================== */
(function (root) {
  'use strict';

  /* 1. 공통 및 스테이지별 팔레트 ('.' 은 투명) */
  var PALETTE_LIVING = {
    O: '#091018',   // 1px 흑요석 외곽선
    // 살아있는 에메랄드-민트 덩굴·잎 (Stage 2, 3)
    v: '#15473C',   // 잎맥·짙은 그림자
    g: '#247A5E',   // 잎·줄기 기본색
    e: '#3EB88A',   // 민트 하이라이트
    t: '#8CF0CE',   // 잎 끝 밝은 반사
    // 반개화 흰 달꽃 (Stage 2)
    c: '#8F9E96',   // 꽃잎 접힌 그림자
    s: '#C8CFC4',   // 크림 섀도우
    w: '#ECEEE2',   // 따뜻한 흰 꽃잎
    W: '#FFFDF5',   // 순백 하이라이트 / 별빛 코어
    y: '#F2C15A',   // 살짝 보이는 금빛 수술
    // 만개 금빛 별꽃 (Stage 3)
    b: '#8C561B',   // 깊은 앰버 그림자 / 코어 대비 링
    a: '#C88D2E',   // 앤티크 골드 중간 톤
    G: '#F3C052',   // 밝은 금빛 꽃잎
    L: '#FFE89E',   // 연레몬 골드 하이라이트
    // 별가루·이슬 점
    M: '#A8FFF0'
  };

  /* 같은 잎 스프라이트를 1스테이지용 마른 덩굴로 재활용하는 팔레트 스왑 */
  var PALETTE_DORMANT = {
    O: '#091018',
    v: '#29261D',
    g: '#4B4834',
    e: '#696649',
    t: '#868260',
    d: '#3A3528',
    m: '#5B593E',
    l: '#7B7952',
    s: '#9AA08E'    // 닫힌 봉오리 끝단
  };

  /* 2. 핸드픽셀 스프라이트 맵 */
  // Stage 1: 닫힌 잠든 봉오리 (9x10)
  var BUD_S1_CLOSED = [
    '....O....',
    '...OsO...',
    '..OlsdO..',
    '.OlmsmdO.',
    '.OlmmdmO.',
    '.OdmddmO.',
    '..OmdmO..',
    '..OdmdO..',
    '...OdO...',
    '....O....'
  ];

  // Stage 2: 반개화 컵형 흰 달꽃 (15x13)
  var FLOWER_S2_HALF = [
    '......OOO......',
    '..OO.OWWWO.OO..',
    '.OWwOOWWWOOwsO.',
    '.OWwwcWyWcwssO.',
    '.OWwscyyycswsO.',
    '.OwscWWWWWcswO.',
    '..OsccwwwccsO..',
    '..OegcssscgeO..',
    '..OeggegeggvO..',
    '...OvgeeggvO...',
    '....OvgegvO....',
    '.....OvgvO.....',
    '......OOO......'
  ];

  // Stage 3: 만개 금빛 별꽃 (19x19)
  var FLOWER_S3_FULL = [
    '........OOO........',
    '.......OLWLO.......',
    '..OO...OLGLO...OO..',
    '.OLGO..OGGGO..OGaO.',
    '.OGGGO.OaGaO.OaGaO.',
    '..OaGbaGGaGGabGbO..',
    '...ObaGaaLaaGabO...',
    '.OOOOaGGbWbGGaOOOO.',
    'OLGGaaGbLWLbGaaGabO',
    'OWLGaaLWWWWWLaaGabO',
    'OLGaabGbLWLbGbaabbO',
    '.OOOObaabWbaabOOOO.',
    '...ObaaaabaaaabO...',
    '..OaGbbaabaabbGbO..',
    '.OaGaO.OaaaO.ObabO.',
    '.OaaO..OGabO..ObaO.',
    '..OO...OaGbO...OO..',
    '.......OabbO.......',
    '........OOO........'
  ];

  // 공용 잎사귀 (좌향 11x7, 우향은 flipX 로 좌우 반전)
  var LEAF_L = [
    '..OOOOO....',
    '.OetegggO..',
    'OteevegggO.',
    'OeggvggggOO',
    '.OggggggvO.',
    '..OOvvgOO..',
    '....OOO....'
  ];

  // v1.8.1 작은 잎 포인트 (7x5) — 코너 완충 영역의 얇은 금색 필리그리 곁에 놓는 아주 작은 잎
  var LEAF_S = [
    '..OOO..',
    '.OegO..',
    'OevgOO.',
    'OeggvO.',
    '..OOO..'
  ];

  var SPRITE_MAPS = {
    BUD_S1_CLOSED: { rows: BUD_S1_CLOSED, palette: 'dormant' },
    FLOWER_S2_HALF: { rows: FLOWER_S2_HALF, palette: 'living' },
    FLOWER_S3_FULL: { rows: FLOWER_S3_FULL, palette: 'living' },
    LEAF_L: { rows: LEAF_L, palette: 'living' },
    LEAF_L_DORMANT: { rows: LEAF_L, palette: 'dormant' },
    LEAF_S: { rows: LEAF_S, palette: 'living' },
    LEAF_S_DORMANT: { rows: LEAF_S, palette: 'dormant' }
  };

  /* 3. 픽셀맵 → 오프스크린 캔버스 1회 베이킹 */
  var spriteCache = {};
  var bakeCount = 0;

  function makeCanvas(w, h) {
    if (typeof document !== 'undefined' && document.createElement) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      return c;
    }
    return null;
  }

  function bakeSprite(key, rows, palette) {
    if (spriteCache[key]) return spriteCache[key];
    var h = rows.length, w = rows[0].length;
    var c = makeCanvas(w, h);
    if (!c) return null;
    var g = c.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    for (var y = 0; y < h; y++) {
      var row = rows[y];
      for (var x = 0; x < w; x++) {
        var ch = row.charAt(x);
        if (ch === '.' || !palette[ch]) continue;
        g.fillStyle = palette[ch];
        g.fillRect(x, y, 1, 1);
      }
    }
    spriteCache[key] = c;
    bakeCount++;
    return c;
  }

  /* 정수 그리드에 맞춰 찍기 (scale 2 = 200×400 그리드 → 400×800 월드) */
  function stampSprite(ctx, sprite, cx, cy, scale, flipX, flipY) {
    if (!sprite) return;
    var s = scale || 2;
    var w = sprite.width, h = sprite.height;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(cx) * s, Math.round(cy) * s);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.drawImage(sprite, -Math.floor(w / 2) * s, -Math.floor(h / 2) * s, w * s, h * s);
    ctx.restore();
  }

  /* 4. 정수 브레젠험 덩굴 줄기 (안티앨리어싱 0, 1px 외곽선 자동) */
  function samplePolyline(waypoints) {
    var pts = [];
    for (var i = 0; i < waypoints.length - 1; i++) {
      var x0 = Math.round(waypoints[i][0]), y0 = Math.round(waypoints[i][1]);
      var x1 = Math.round(waypoints[i + 1][0]), y1 = Math.round(waypoints[i + 1][1]);
      var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      var err = dx - dy;
      var guard = 0;
      while (guard++ < 4096) {
        pts.push([x0, y0]);
        if (x0 === x1 && y0 === y1) break;
        var e2 = err * 2;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    }
    return pts;
  }

  function drawPixelVine(ctx, waypoints, palette, scale, thick) {
    var s = scale || 2;
    var pts = samplePolyline(waypoints);
    var core = thick ? 2 : 1;
    var border = core + 2;
    var i, p;
    // Pass 1: 외곽선 전체 먼저 칠하기 (앞뒤 겹침 깨짐 방지)
    ctx.fillStyle = palette.O;
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      ctx.fillRect((p[0] - 1) * s, (p[1] - 1) * s, border * s, border * s);
    }
    // Pass 2: 줄기 본체 색
    ctx.fillStyle = palette.g;
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      ctx.fillRect(p[0] * s, p[1] * s, core * s, core * s);
    }
    // Pass 3: 좌상단 광원 하이라이트
    ctx.fillStyle = palette.e;
    for (i = 0; i < pts.length; i += 2) {
      p = pts[i];
      ctx.fillRect(p[0] * s, p[1] * s, s, s);
    }
  }

  /* 별가루/이슬 1px~십자 픽셀 반짝임 */
  function drawPixelSpark(ctx, gx, gy, color, scale, big) {
    var s = scale || 2;
    ctx.fillStyle = color;
    ctx.fillRect(gx * s, gy * s, s, s);
    if (big) {
      ctx.fillRect((gx - 1) * s, gy * s, s, s);
      ctx.fillRect((gx + 1) * s, gy * s, s, s);
      ctx.fillRect(gx * s, (gy - 1) * s, s, s);
      ctx.fillRect(gx * s, (gy + 1) * s, s, s);
    }
  }

  /* 5. 스테이지별 배치표 — 200×400 그리드 (왼쪽 절반만 적고 오른쪽은 x' = 200 - x 로 자동 대칭)
   *    모든 항목은 상단 아치 레일 바깥(위쪽) 코너 여백에만 둔다.
   *      vines : { pts: [[x,y]...], thick: bool }
   *      sprites: { map: 'BUD_S1_CLOSED' | 'FLOWER_S2_HALF' | 'FLOWER_S3_FULL' | 'LEAF_L' | 'LEAF_L_DORMANT', x, y, flip: bool }
   *      sparks : [gx, gy, paletteKey, big] */
  /* v1.8.1: 외곽 덩굴·꽃은 상단 코너(아치 바깥 · 황동 프레임 안쪽) 완충 영역에만 배치한다.
   *  좌측 절반만 적으면 오른쪽은 x' = 200 - x 로 자동 대칭. 좌우 기둥 열(월드 x<0) 덩굴은 화면 밖으로
   *  삐져나오거나 사각으로 잘리던 원인이라 제거. 모든 점은 x≥11·y≤arch-6 (그리드) 안. */
  var FIL_PTS = [[11, 59], [15, 54], [20, 47], [27, 40], [34, 34], [42, 29], [48, 26], [54, 23], [60, 21]];
  var FIL2_PTS = [[14, 50], [19, 45], [25, 41], [32, 37]];
  var STAGE_ART = {
    /* Stage 1 · 잠든 정원 — 마른 올리브 덩굴 가지 + 닫힌 봉오리 + 얇은 금색 필리그리 */
    1: {
      vines: [
        { pts: [[13, 55], [16, 50], [20, 45], [25, 40], [31, 34], [38, 28], [45, 24]], thick: false }
      ],
      sprites: [
        { map: 'BUD_S1_CLOSED', x: 22, y: 34, flip: false },
        { map: 'BUD_S1_CLOSED', x: 33, y: 27, flip: true },
        { map: 'LEAF_L_DORMANT', x: 30, y: 30, flip: true },
        { map: 'LEAF_S_DORMANT', x: 43, y: 24, flip: false },
        { map: 'LEAF_S_DORMANT', x: 15, y: 50, flip: true }
      ],
      sparks: [
        [36, 25, 'M', false],
        [50, 21, 'M', false]
      ],
      filigree: [
        { pts: FIL_PTS, col: 'brass' }
      ]
    },
    /* Stage 2 · 깨어나는 정원 — 살아있는 에메랄드 덩굴 + 반개화 흰 달꽃 + 민트 이슬 + 이중 필리그리 */
    2: {
      vines: [
        { pts: [[12, 53], [15, 48], [19, 43], [24, 38], [30, 33], [37, 28], [45, 23]], thick: false },
        { pts: [[14, 46], [19, 42], [24, 39]], thick: false }
      ],
      sprites: [
        { map: 'FLOWER_S2_HALF', x: 26, y: 34, flip: false },
        { map: 'FLOWER_S2_HALF', x: 39, y: 27, flip: true },
        { map: 'FLOWER_S2_HALF', x: 18, y: 42, flip: true },
        { map: 'LEAF_L', x: 30, y: 30, flip: true },
        { map: 'LEAF_S', x: 47, y: 23, flip: false },
        { map: 'LEAF_S', x: 15, y: 50, flip: true }
      ],
      sparks: [
        [16, 44, 'M', false],
        [22, 38, 'M', false],
        [34, 26, 'M', false],
        [50, 21, 'M', false],
        [11, 52, 'M', false]
      ],
      filigree: [
        { pts: FIL_PTS, col: 'brass' },
        { pts: FIL2_PTS, col: 'mint' }
      ]
    },
    /* Stage 3 · 별빛 정원 — 굵은 덩굴 + 금빛 별꽃 만개 + 풍성한 별가루 + 이중 금색 필리그리 */
    3: {
      vines: [
        { pts: [[12, 51], [16, 46], [20, 41], [25, 36], [30, 32], [35, 28], [40, 25]], thick: true },
        { pts: [[13, 55], [16, 50], [20, 45], [25, 40], [31, 34], [38, 28], [45, 24]], thick: false }
      ],
      sprites: [
        { map: 'FLOWER_S3_FULL', x: 24, y: 29, flip: false },
        { map: 'FLOWER_S2_HALF', x: 35, y: 27, flip: true },
        { map: 'FLOWER_S2_HALF', x: 18, y: 42, flip: false },
        { map: 'LEAF_L', x: 32, y: 33, flip: false },
        { map: 'LEAF_S', x: 46, y: 25, flip: true },
        { map: 'LEAF_S', x: 15, y: 39, flip: false }
      ],
      sparks: [
        [14, 23, 'L', true],
        [28, 22, 'W', true],
        [44, 20, 'L', false],
        [56, 19, 'M', false],
        [11, 44, 'L', false],
        [21, 25, 'W', false]
      ],
      filigree: [
        { pts: FIL_PTS, col: 'gold' },
        { pts: FIL2_PTS, col: 'gold' }
      ]
    }
  };

  function palOf(key) {
    return key === 'dormant' ? PALETTE_DORMANT : PALETTE_LIVING;
  }

  function artFor(stage) {
    return STAGE_ART[stage] || STAGE_ART[1];
  }

  /* 5-0. v1.8.1 얇은 필리그리 라인 (1 그리드 px = 2 world) — 아치 레일 바로 바깥 완충 영역의 장식 */
  function drawPixelFiligree(ctx, pts, colors, scale) {
    var s = scale || 2;
    var cells = samplePolyline(pts);
    for (var i = 0; i < cells.length; i++) {
      var p = cells[i];
      ctx.fillStyle = colors[i % colors.length === 0 ? 0 : 1];
      ctx.fillRect(p[0] * s, p[1] * s, s, s);
    }
  }
  var FILIGREE_COLORS = {
    brass: ['#C9A96E', '#F3C052'],
    gold: ['#F3C052', '#FFE89E'],
    mint: ['#2E9E99', '#8CF0CE']
  };

  /* 5-1. 스테이지 장식을 bgCtx 에 그린다 (bgCanvas 캐시 생성 때 1회만 호출)
   *  v1.8.1: 플레이필드 외곽 프레임 마스크(프레임 사각형에서 아치·외벽 안쪽 플레이필드를 evenodd 로 잘라낸 링) 안쪽에만 그린다.
   *  → 화면 좌우 끝·상단 밖으로 삐져나가거나 사각으로 잘리는 잔재 0. */
  function renderStageBotanicals(bgCtx, stage, scale) {
    var s = scale || 2;
    var st = (stage === 2 || stage === 3) ? stage : 1;
    var art = artFor(st);
    var i;
    bgCtx.imageSmoothingEnabled = false;

    var palLiving = PALETTE_LIVING, palDormant = PALETTE_DORMANT;
    var palVine = st === 1 ? palDormant : palLiving;

    // 외곽 마스크: 월드 8..392 × 36..792 프레임 안쪽 & 플레이필드(아치 돔 + 외벽 안쪽) 바깥 링만 허용
    var masked = !!(bgCtx.beginPath && bgCtx.rect && bgCtx.clip && bgCtx.moveTo && bgCtx.lineTo);
    if (masked) {
      bgCtx.save();
      bgCtx.beginPath();
      bgCtx.rect(8, 36, 384, 756);
      bgCtx.moveTo(14, 790); bgCtx.lineTo(386, 790); bgCtx.lineTo(386, 190);
      for (var ai = 24; ai >= 0; ai--) {
        var at = Math.PI * ai / 24;
        bgCtx.lineTo(200 - 186 * Math.cos(at), 190 - 150 * Math.sin(at));
      }
      bgCtx.lineTo(14, 190); bgCtx.closePath();
      bgCtx.clip('evenodd');
    }

    // 스프라이트 베이킹 (한 번 구워 캐시 — 스테이지 간 재사용)
    var sprites = {};
    for (i = 0; i < art.sprites.length; i++) {
      var sp = art.sprites[i];
      var def = SPRITE_MAPS[sp.map];
      if (!def) continue;
      if (!sprites[sp.map]) sprites[sp.map] = bakeSprite(sp.map, def.rows, palOf(def.palette));
    }

    // 필리그리 라인 (가장 아래 레이어 — 덩굴·꽃이 그 위에 얹힌다)
    if (art.filigree) {
      for (i = 0; i < art.filigree.length; i++) {
        var fl2 = art.filigree[i];
        var fc = FILIGREE_COLORS[fl2.col] || FILIGREE_COLORS.brass;
        drawPixelFiligree(bgCtx, fl2.pts, fc, s);
        var fmir = [];
        for (var fk = 0; fk < fl2.pts.length; fk++) fmir.push([200 - fl2.pts[fk][0], fl2.pts[fk][1]]);
        drawPixelFiligree(bgCtx, fmir, fc, s);
      }
    }

    // 덩굴 줄기 (좌 → 우 대칭)
    for (i = 0; i < art.vines.length; i++) {
      var v = art.vines[i];
      drawPixelVine(bgCtx, v.pts, palVine, s, v.thick);
      var mir = [];
      for (var k = 0; k < v.pts.length; k++) mir.push([200 - v.pts[k][0], v.pts[k][1]]);
      drawPixelVine(bgCtx, mir, palVine, s, v.thick);
    }

    // 잎·꽃·봉오리 (도장 찍기 — 좌 → 우 대칭, 오른쪽은 좌우 반전)
    for (i = 0; i < art.sprites.length; i++) {
      var sp2 = art.sprites[i];
      var spr = sprites[sp2.map];
      if (!spr) continue;
      stampSprite(bgCtx, spr, sp2.x, sp2.y, s, sp2.flip, false);
      stampSprite(bgCtx, spr, 200 - sp2.x, sp2.y, s, !sp2.flip, false);
    }

    // 별가루·이슬 (좌 → 우 대칭)
    for (i = 0; i < art.sparks.length; i++) {
      var sk = art.sparks[i];
      var col = palLiving[sk[2]] || palLiving.M;
      drawPixelSpark(bgCtx, sk[0], sk[1], col, s, !!sk[3]);
      drawPixelSpark(bgCtx, 200 - sk[0], sk[1], col, s, !!sk[3]);
    }

    if (masked) bgCtx.restore();
  }

  /* 5-2. 검증용 메타 (테스트가 실제 좌표를 검사할 수 있게 노출) */
  function getArt(stage) { return artFor(stage); }

  root.StarfallBotanical = {
    PALETTE_LIVING: PALETTE_LIVING,
    PALETTE_DORMANT: PALETTE_DORMANT,
    SPRITE_MAPS: SPRITE_MAPS,
    STAGE_ART: STAGE_ART,
    GRID_W: 200, GRID_H: 400,
    ARCH: { cx: 200, cy: 190, rx: 186, ry: 150 },
    bakeSprite: bakeSprite,
    stampSprite: stampSprite,
    samplePolyline: samplePolyline,
    drawPixelVine: drawPixelVine,
    drawPixelSpark: drawPixelSpark,
    drawPixelFiligree: drawPixelFiligree,
    renderStageBotanicals: renderStageBotanicals,
    getArt: getArt,
    spriteCache: spriteCache,
    bakeCount: function () { return bakeCount; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
