#!/usr/bin/env python3
"""ref8 HD 미니루프 시트(1648×328) 직접 픽셀 교정 → mini-app 배포용:
   1) 17칸 전부 우상단 체크 배지 제거 (좌상단 코너 미러 복사)
   2) N08: 왼쪽 별 3개 → 타깃(과녁) 아이콘 3개 (R21 과녁 재사용) / "+1 coin" → "+1"
   3) N04: "L → R Lane" → "L → R Flip" (N03 "Flippers" 에서 Flip 글리프)
   4) S16: "Auto Trigger" → AUTO 배지 (S13/S14 대문자 글리프)
"""
from PIL import Image
import numpy as np, json, os

SP = '/workspace/tmp/starfall-v3-preview/sprites'
OUT = '/workspace/mini-apps/pinball-roguelike'
CELL = json.load(open(f'{SP}/meta_miniloop_hd.json'))
src = Image.open(f'{SP}/starfall-miniloop17-hd.png').convert('RGB')
A = np.array(src).astype(np.float32)
H, W = A.shape[:2]
assert (W, H) == (1648, 328), (W, H)

def cell_box(cid):
    x, y, w, h = CELL[cid]['cell2x']
    return x, y, w, h

def sub(cid):
    x, y, w, h = cell_box(cid)
    return A[y:y+h, x:x+w]

# ── 1) 우상단 체크 배지 제거 (17칸) : 상단 보더 밴드는 클린 x(24..66) 에서 복사, 아래는 배경색 ──
for cid in CELL:
    x, y, w, h = cell_box(cid)
    c = A[y:y+h, x:x+w].copy()
    q = (c.astype(int) // 8).reshape(-1, 3)
    vals, cnts = np.unique(q, axis=0, return_counts=True)
    bg = vals[np.argmax(cnts)] * 8 + 4.0
    # 상단 보더 밴드 두께 (클린 스트립 rows 0..12, cols 24..66)
    strip = c[:13, 24:66]
    dvd = np.abs(strip - bg).max(2).mean(1)
    D = 0
    for r in range(13):
        if dvd[r] > 12: D = r
    # 배지 영역 x [w-46, w), y [0, 16) 재구성
    rng = np.random.default_rng(100 + w)
    for yy in range(0, 16):
        for xx in range(w - 46, w):
            if yy <= D:
                sx = 24 + ((xx - (w - 46)) % 42)
                c[yy, xx] = c[yy, sx]
            else:
                c[yy, xx] = np.clip(bg + rng.normal(0, 1.3), 0, 255)
    # 우상단 모서리 둥글기 복원: 좌상단 15×16 블록을 좌우 반전해 덮는다
    corner = c[0:16, 0:15][:, ::-1].copy()
    c[0:16, w-15:w] = corner
    A[y:y+h, x:x+w] = c

# ── helpers ────────────────────────────────────────────────────────────
def bg_of(cid, pts):
    """pts: [(x,y)...] 셀 로컬 배경 표본 평균"""
    c = sub(cid)
    px = np.array([c[y, x] for x, y in pts], np.float32)
    return np.median(px, axis=0)

def extract_alpha(cid, x0, y0, x1, y1, bg, lo=14.0, hi=150.0):
    """셀 로컬 영역 → (rgb, alpha)  bg 와의 거리로 알파 추출"""
    c = sub(cid)[y0:y1, x0:x1].copy()
    d = np.abs(c - bg).max(2)
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    return c, a

def paste_alpha(dst_cid, x, y, rgb, alpha, tint=None):
    c = sub(dst_cid)
    h, w = alpha.shape
    reg = c[y:y+h, x:x+w]
    a = alpha[..., None]
    col = rgb if tint is None else np.broadcast_to(np.array(tint, np.float32), rgb.shape)
    c[y:y+h, x:x+w] = reg * (1 - a) + col * a
    return c

def put_cell(cid, c):
    x, y, w, h = cell_box(cid)
    A[y:y+h, x:x+w] = c

def fill_rect(cid, x0, y0, x1, y1, color):
    c = sub(cid)
    c[y0:y1, x0:x1] = color
    put_cell(cid, c)

def fill_rect_noise(cid, x0, y0, x1, y1, src_x, src_y, seed=3):
    """같은 셀의 깨끗한 배경 블록을 복사해 채운다 (그라디언트·노이즈 유지)"""
    c = sub(cid)
    bh, bw = y1 - y0, x1 - x0
    block = c[src_y:src_y+bh, src_x:src_x+bw].copy()
    c[y0:y1, x0:x1] = block
    put_cell(cid, c)

# ── 2) N08 ──────────────────────────────────────────────────────────────
# 2-a. 왼쪽 별 3개(셀 로컬 x 10..86, y 14..42) 제거 → 주변 배경 복사
fill_rect_noise('N08', 8, 12, 90, 43, 95, 12)      # 우측 빈 배경( x 95..177, y 12..43 ) — 단 화살표 있음!
# (화살표 x ~95..122) → 실제 안전한 배경원: y 12..43 에서 화살표는 y 28..47 이라 위험. 아래에서 다시 안전 영역으로 덮는다
c = sub('N08')
# 안전한 빈 배경 영역: 로컬 x 125..205, y 10..42 위쪽은 코인 아이콘(148..180). x 186..205, y 12..44 는 비어 있음(폭 19)
bgcol = np.median(c[12:44, 188:204].reshape(-1, 3), axis=0)
# 별 영역을 단색 배경 + 미세 노이즈로 채움
rng = np.random.default_rng(11)
h, w = 43 - 12, 90 - 8
noise = rng.normal(0, 1.5, size=(h, w, 1)).astype(np.float32)
c[12:43, 8:90] = np.clip(bgcol[None, None, :] + noise, 0, 255)
put_cell('N08', c)

# 2-b. R21 과녁 3개 → N08 별 자리 중심(원래 별 중심 21.5, 47.5, 72.5 / y 중심 28.5)
r21 = sub('R21')
bg_r21 = np.median(r21[10:16, 160:240].reshape(-1, 3), axis=0)     # R21 상단 빈 배경
tiles = [(51, 17, 80, 46), (86, 17, 115, 46), (120, 17, 149, 46)]  # 29×29 ×3
for i, (tx0, ty0, tx1, ty1) in enumerate(tiles):
    rgb, al = extract_alpha('R21', tx0, ty0, tx1, ty1, bg_r21, lo=16, hi=120)
    # 25×25 로 리샘플
    ic = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    ia = Image.fromarray(np.clip(al * 255, 0, 255).astype(np.uint8))
    ic = ic.resize((25, 25), Image.LANCZOS); ia = ia.resize((25, 25), Image.LANCZOS)
    rgb2 = np.array(ic).astype(np.float32); al2 = np.array(ia).astype(np.float32) / 255.0
    # 별 원래 중심: 21.5, 47.5, 72.5 (y 28.5) → 25px 타일 좌상단 = 중심 - 12.5
    dst_x = int(round([21.5, 47.5, 72.5][i] - 12.5))
    dst_y = int(round(28.5 - 12.5))
    cc = paste_alpha('N08', dst_x, dst_y, rgb2, al2)
    put_cell('N08', cc)

# 2-c. "+1 coin" → "+1" : coin 제거 후 +1 을 코인 아이콘(중심 164) 아래 중앙으로 이동
c = sub('N08')
bg_n08 = np.median(c[46:64, 100:128].reshape(-1, 3), axis=0)      # 캡션 사이 빈 배경
# +1 글리프 (137..152, 47..62) 과 coin (157..190, 47..62) 를 알파로 추출
rgb_p1, al_p1 = extract_alpha('N08', 136, 46, 153, 64, bg_n08, lo=18, hi=110)
# 영역 지우기 (x 131..196, y 45..65)
c = sub('N08')
rng2 = np.random.default_rng(5)
noise2 = rng2.normal(0, 1.4, size=(20, 66, 1)).astype(np.float32)
c[45:65, 131:197] = np.clip(bg_n08[None, None, :] + noise2, 0, 255)
put_cell('N08', c)
# "+1" 을 중심 164 에 맞춰 붙임: 폭 17 → x = 164-8.5 = 155.5 → 156
paste_alpha('N08', 156, 46, rgb_p1, al_p1)
put_cell('N08', sub('N08'))

# ── 3) N04: "Lane" → "Flip" ─────────────────────────────────────────────
n04 = sub('N04'); n03 = sub('N03')
bg_n04 = np.median(n04[48:62, 100:128].reshape(-1, 3), axis=0)
bg_n03 = np.median(n03[48:62, 100:128].reshape(-1, 3), axis=0)
# Flip 글리프 = N03 x 38..64, y 47..66 (F l i p) — p 의 아래쪽(descender) 포함
rgb_f, al_f = extract_alpha('N03', 38, 47, 65, 67, bg_n03, lo=16, hi=120)
# N04 의 "Lane" (x 56..92, y 43..64) 지우기
c = sub('N04')
rng3 = np.random.default_rng(7)
noise3 = rng3.normal(0, 1.4, size=(22, 38, 1)).astype(np.float32)
c[43:65, 56:94] = np.clip(bg_n04[None, None, :] + noise3, 0, 255)
put_cell('N04', c)
# N04 캡션 y 는 N03 보다 4px 위 (44..61 vs 48..65) → y = 47-4 = 43
paste_alpha('N04', 56, 43, rgb_f, al_f)
put_cell('N04', sub('N04'))

# ── 4) S16: "Auto Trigger" → AUTO 배지 ────────────────────────────────
c = sub('S16')
bg_s16 = np.median(c[52:70, 140:200].reshape(-1, 3), axis=0)
# 캡션 지우기 (x 32..140, y 44..72)
rng4 = np.random.default_rng(9)
noise4 = rng4.normal(0, 1.4, size=(28, 108, 1)).astype(np.float32)
c[44:72, 32:140] = np.clip(bg_s16[None, None, :] + noise4, 0, 255)
put_cell('S16', c)

# 글리프 추출: S13 'MINT' T (227..236), S13 'SHOCK' O (262..272), S14 'GUARD' A (236..246), U (226..235)
def glyph(cid, x0, x1, y0=48, y1=66):
    c = sub(cid)
    q = (c.astype(int) // 8).reshape(-1, 3)
    vals, cnts = np.unique(q, axis=0, return_counts=True)
    bg = vals[np.argmax(cnts)] * 8 + 4.0
    rgb, al = extract_alpha(cid, x0, y0, x1, y1, bg, lo=10, hi=70)
    return rgb, al

gA = glyph('S14', 235, 247)   # A : 12px
gU = glyph('S14', 225, 236)   # U : 11px
gT = glyph('S13', 226, 237)   # T : 11px
gO = glyph('S13', 261, 273)   # O : 12px
# 배지 프레임: 캡션 자리 (x 34..124, y 46..68) 안에 둥근 사각 금테
s16 = sub('S16')
bx0, by0, bx1, by1 = 36, 46, 126, 69
gold = np.array([217, 178, 106], np.float32); gold_hi = np.array([255, 232, 158], np.float32)
dark = np.array([8, 16, 24], np.float32)
def put_px(c, x, y, col):
    if 0 <= x < c.shape[1] and 0 <= y < c.shape[0]:
        c[y, x] = col
# 배지 채우기(어두운 내부) + 2px 금테 + 1px 외곽선
for yy in range(by0, by1 + 1):
    for xx in range(bx0, bx1 + 1):
        # 모서리 둥글게
        dx = min(xx - bx0, bx1 - xx); dy = min(yy - by0, by1 - yy)
        if dx + dy < 4: continue
        edge = (dx <= 1 or dy <= 1)
        outer = (dx <= 2 and dy <= 2 and (dx == 0 or dy == 0)) or dx == 0 or dy == 0
        if dx == 0 or dy == 0:
            c[yy, xx] = dark
        elif dx <= 2 or dy <= 2:
            c[yy, xx] = gold_hi if (dy <= 1 and dx > 6) else gold
        else:
            c[yy, xx] = np.clip(bg_s16 * 0.55 + np.array([2, 6, 8]), 0, 255)
put_cell('S16', c)
# AUTO 글리프 합성 (총 폭 계산: A 12 + U 11 + T 11 + O 12 + 간격 3*3 = 55)
# 글리프 색을 S16 'SAVE!' 금빛 색으로 통일 (S13 MINT 글리프의 청록 혼입 방지)
s16c = sub('S16'); cap = s16c[49:63, 219:257]
m = cap.max(2) > 150
s16_gold = np.median(cap[m].reshape(-1, 3), axis=0).astype(np.float32)
glyphs = [(gA, 12), (gU, 11), (gT, 11), (gO, 12)]
total = sum(w for _, w in glyphs) + 3 * 3
gx = 81 - total // 2
for (rgb, al), gw in glyphs:
    tinted = np.broadcast_to(s16_gold, rgb.shape)
    # 알파 테두리(안티에일리어싱)는 원본 밝기 비율 유지
    col = np.broadcast_to(np.array([240, 208, 134], np.float32), rgb.shape)
    paste_alpha('S16', gx, 50, col, al)
    gx += gw + 3
put_cell('S16', sub('S16'))

# ── 저장 ────────────────────────────────────────────────────────────────
out = Image.fromarray(np.clip(A, 0, 255).round().astype(np.uint8), 'RGB')
dst = f'{OUT}/starfall-miniloop17.png'
out.save(dst, optimize=True)
print('saved', dst, os.path.getsize(dst), 'bytes', out.size)
