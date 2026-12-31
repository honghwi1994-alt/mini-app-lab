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

  var SPRITE_MAPS = {
    BUD_S1_CLOSED: { rows: BUD_S1_CLOSED, palette: 'dormant' },
    FLOWER_S2_HALF: { rows: FLOWER_S2_HALF, palette: 'living' },
    FLOWER_S3_FULL: { rows: FLOWER_S3_FULL, palette: 'living' },
    LEAF_L: { rows: LEAF_L, palette: 'living' },
    LEAF_L_DORMANT: { rows: LEAF_L, palette: 'dormant' }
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
  var STAGE_ART = {
    /* Stage 1 · 잠든 정원 — 마른 올리브 덩굴 가지 + 닫힌 봉오리 몇 개만 절제해서 */
    1: {
      vines: [
        { pts: [[9, 66], [10, 58], [9, 49], [12, 41], [18, 35], [26, 30], [35, 26]], thick: false },
        { pts: [[11, 52], [16, 47], [21, 43]], thick: false },
        { pts: [[26, 30], [30, 34]], thick: false },
        /* v1.7.0 좌우 외곽 여백(황동 외곽 레일 바깥) — 마른 덩굴 몇 줄기 (잠든 정원) */
        { pts: [[-4, 388], [-6, 344], [-3, 300], [-6, 256], [-3, 212], [-5, 170], [-3, 128], [-5, 88], [-3, 50], [-4, 24]], thick: false },
        { pts: [[-5, 150], [-9, 132], [-12, 118]], thick: false },
        { pts: [[-4, 340], [-9, 322], [-12, 308]], thick: false }
      ],
      sprites: [
        { map: 'LEAF_L_DORMANT', x: 13, y: 51, flip: true },
        { map: 'LEAF_L_DORMANT', x: 20, y: 40, flip: false },
        { map: 'BUD_S1_CLOSED', x: 11, y: 58, flip: false },
        { map: 'BUD_S1_CLOSED', x: 14, y: 46, flip: false },
        { map: 'BUD_S1_CLOSED', x: 30, y: 25, flip: true },
        { map: 'LEAF_L_DORMANT', x: -7, y: 330, flip: true },
        { map: 'LEAF_L_DORMANT', x: -7, y: 240, flip: false },
        { map: 'LEAF_L_DORMANT', x: -7, y: 150, flip: true },
        { map: 'LEAF_L_DORMANT', x: -7, y: 80, flip: false },
        { map: 'BUD_S1_CLOSED', x: -6, y: 300, flip: false },
        { map: 'BUD_S1_CLOSED', x: -6, y: 200, flip: true },
        { map: 'BUD_S1_CLOSED', x: -6, y: 110, flip: false },
        { map: 'BUD_S1_CLOSED', x: -6, y: 44, flip: true }
      ],
      sparks: [
        [18, 30, 'M', false],
        [-3, 260, 'M', false],
        [-2, 96, 'M', false]
      ]
    },
    /* Stage 2 · 깨어나는 정원 — 살아있는 에메랄드 덩굴 + 잎 + 반개화 흰 달꽃 + 민트 이슬 */
    2: {
      vines: [
        { pts: [[9, 65], [10, 59], [9, 50], [12, 42], [18, 35], [27, 30], [38, 25], [48, 22]], thick: false },
        { pts: [[10, 56], [16, 50], [22, 45]], thick: false },
        { pts: [[12, 42], [9, 32]], thick: false },
        /* v1.7.0 좌우 외곽 여백 — 살아있는 에메랄드 덩굴 + 잎 + 반개화 달꽃 */
        { pts: [[-5, 390], [-8, 352], [-4, 312], [-8, 272], [-4, 232], [-7, 192], [-4, 152], [-7, 112], [-4, 74], [-6, 40], [-4, 22]], thick: false },
        { pts: [[-6, 300], [-11, 282], [-14, 266]], thick: false },
        { pts: [[-5, 210], [-10, 194], [-13, 178]], thick: false },
        { pts: [[-6, 120], [-11, 104], [-14, 90]], thick: false },
        { pts: [[-5, 60], [-10, 46], [-13, 34]], thick: false }
      ],
      sprites: [
        { map: 'LEAF_L', x: 13, y: 55, flip: true },
        { map: 'LEAF_L', x: 16, y: 45, flip: false },
        { map: 'LEAF_L', x: 27, y: 29, flip: true },
        { map: 'LEAF_L', x: 40, y: 21, flip: false },
        { map: 'FLOWER_S2_HALF', x: 14, y: 47, flip: false },
        { map: 'FLOWER_S2_HALF', x: 33, y: 27, flip: true },
        { map: 'LEAF_L', x: -7, y: 356, flip: true },
        { map: 'LEAF_L', x: -7, y: 294, flip: false },
        { map: 'LEAF_L', x: -7, y: 230, flip: true },
        { map: 'LEAF_L', x: -7, y: 168, flip: false },
        { map: 'LEAF_L', x: -7, y: 104, flip: true },
        { map: 'LEAF_L', x: -7, y: 44, flip: false },
        { map: 'FLOWER_S2_HALF', x: -11, y: 272, flip: false },
        { map: 'FLOWER_S2_HALF', x: -11, y: 186, flip: true },
        { map: 'FLOWER_S2_HALF', x: -11, y: 98, flip: false },
        { map: 'FLOWER_S2_HALF', x: -11, y: 34, flip: true }
      ],
      sparks: [
        [15, 55, 'M', false],
        [22, 38, 'M', false],
        [36, 22, 'M', false],
        [46, 19, 'M', false],
        [11, 38, 'M', false],
        [-3, 330, 'M', false],
        [-2, 250, 'M', false],
        [-4, 150, 'M', false],
        [-2, 70, 'M', false]
      ]
    },
    /* Stage 3 · 별빛 정원 — 굵은 덩굴이 외곽을 타고 오르고 금빛 별꽃 만개 + 풍성한 별가루 */
    3: {
      vines: [
        { pts: [[10, 61], [10, 54], [10, 48], [12, 42], [20, 36], [30, 30], [42, 24], [54, 20]], thick: true },
        { pts: [[9, 54], [15, 49], [21, 44]], thick: false },
        { pts: [[12, 42], [9, 34]], thick: false },
        { pts: [[30, 30], [36, 33]], thick: false },
        /* v1.7.0 좌우 외곽 여백 — 굵은 덩굴 + 금빛 별꽃 만개 + 풍성한 별가루 */
        { pts: [[-6, 392], [-9, 350], [-4, 306], [-9, 262], [-4, 218], [-8, 174], [-4, 132], [-8, 90], [-4, 50], [-6, 22]], thick: true },
        { pts: [[-7, 318], [-12, 300], [-15, 284]], thick: false },
        { pts: [[-6, 232], [-11, 216], [-14, 200]], thick: false },
        { pts: [[-7, 146], [-12, 130], [-15, 116]], thick: false },
        { pts: [[-6, 66], [-11, 52], [-14, 40]], thick: false }
      ],
      sprites: [
        { map: 'FLOWER_S3_FULL', x: 17, y: 38, flip: false },
        { map: 'FLOWER_S3_FULL', x: 34, y: 26, flip: true },
        { map: 'FLOWER_S2_HALF', x: 13, y: 51, flip: false },
        { map: 'FLOWER_S2_HALF', x: 48, y: 23, flip: true },
        { map: 'LEAF_L', x: 13, y: 54, flip: true },
        { map: 'LEAF_L', x: 25, y: 30, flip: false },
        { map: 'LEAF_L', x: 44, y: 20, flip: false },
        { map: 'LEAF_L', x: -7, y: 360, flip: true },
        { map: 'LEAF_L', x: -7, y: 296, flip: false },
        { map: 'LEAF_L', x: -7, y: 252, flip: true },
        { map: 'LEAF_L', x: -7, y: 170, flip: false },
        { map: 'LEAF_L', x: -7, y: 108, flip: true },
        { map: 'LEAF_L', x: -7, y: 46, flip: false },
        { map: 'FLOWER_S3_FULL', x: -13, y: 260, flip: false },
        { map: 'FLOWER_S3_FULL', x: -13, y: 160, flip: true },
        { map: 'FLOWER_S3_FULL', x: -13, y: 62, flip: false },
        { map: 'FLOWER_S2_HALF', x: -11, y: 330, flip: true },
        { map: 'FLOWER_S2_HALF', x: -11, y: 208, flip: false },
        { map: 'FLOWER_S2_HALF', x: -11, y: 114, flip: true }
      ],
      sparks: [
        [14, 22, 'L', true],
        [26, 22, 'W', true],
        [52, 17, 'L', false],
        [10, 30, 'L', false],
        [40, 18, 'W', false],
        [59, 18, 'M', false],
        [-3, 330, 'L', true],
        [-2, 240, 'W', true],
        [-4, 140, 'L', false],
        [-2, 70, 'W', true],
        [-3, 28, 'M', false],
        [-8, 380, 'L', false]
      ]
    }
  };

  function palOf(key) {
    return key === 'dormant' ? PALETTE_DORMANT : PALETTE_LIVING;
  }

  function artFor(stage) {
    return STAGE_ART[stage] || STAGE_ART[1];
  }

  /* 5-1. 스테이지 장식을 bgCtx 에 그린다 (bgCanvas 캐시 생성 때 1회만 호출) */
  function renderStageBotanicals(bgCtx, stage, scale) {
    var s = scale || 2;
    var st = (stage === 2 || stage === 3) ? stage : 1;
    var art = artFor(st);
    var i;
    bgCtx.imageSmoothingEnabled = false;

    var palLiving = PALETTE_LIVING, palDormant = PALETTE_DORMANT;
    var palVine = st === 1 ? palDormant : palLiving;

    // 스프라이트 베이킹 (한 번 구워 캐시 — 스테이지 간 재사용)
    var sprites = {};
    for (i = 0; i < art.sprites.length; i++) {
      var sp = art.sprites[i];
      var def = SPRITE_MAPS[sp.map];
      if (!def) continue;
      if (!sprites[sp.map]) sprites[sp.map] = bakeSprite(sp.map, def.rows, palOf(def.palette));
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
    renderStageBotanicals: renderStageBotanicals,
    getArt: getArt,
    spriteCache: spriteCache,
    bakeCount: function () { return bakeCount; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
