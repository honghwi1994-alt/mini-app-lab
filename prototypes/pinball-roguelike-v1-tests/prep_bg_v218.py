# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.8 — bg_boss 재합성 (원본 756×1344 → 675×1200)
 · 상단 목업 HUD(0..199행) 제거 (v2.0 boss_clean 그대로)
 · 하단 목업 ACTIVE CHALLENGE 박스(탭 1211 / 주 박스 1240, x 0..662) 제거 후
   원본의 드레인 아치·브라스 V 레일·스프링 받침대를 이어서 복원
 · 그려진 플리퍼 2개 제거(클린 플로어)
 · 청록 꽃 위 회색 다이아 아티팩트 제거
"""
import sys, math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = '/workspace/downloads/starfall-kit/boss-battle.png'
CLEAN = '/workspace/tmp/starfall-v20/debug/boss_clean.png'
OUT_ORIG = '/workspace/tmp/starfall-v218/work/bg_boss_orig_v218.png'
OUT_675 = '/workspace/tmp/starfall-v218/work/bg_boss_675_v218.png'
OUT_WEBP = '/workspace/tmp/starfall-v218/work/bg_boss_v218.webp'

orig = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
clean = np.asarray(Image.open(CLEAN).convert('RGB')).astype(np.float32)
H, W = orig.shape[:2]
assert (W, H) == (756, 1344)
A = orig.copy()
A[:200] = clean[:200]          # 상단 HUD 제거 (v2.0 과 동일한 하늘 톤 + 별)

# ───────────────────────── 기하 상수 (원본 756×1344 실측) ─────────────────────────
CXT, CYT, RT = 371.0, 1248.4, 45.5      # 드레인 아치 원(위쪽 반원) + 아래 수직 벽
BAND_HW = 10.0                          # 대각 브라스 밴드 가로 반폭(외곽 다크 라인 포함)
def xcL(y): return 251.45 + 1.7094 * (y - 1206.0)   # 좌 대각 밴드 중심
def xcR(y): return 486.89 - 1.6107 * (y - 1206.0)   # 우 대각 밴드 중심
VL_OUT, VL_IN = 315.4, 325.5            # 좌 수직 밴드 (아치 접선)
VR_IN, VR_OUT = 416.5, 426.6            # 우 수직 밴드
FLOOR = np.array([26.0, 38.5, 55.5], dtype=np.float32)
TUNNEL = np.array([15.0, 23.0, 36.0], dtype=np.float32)
LIP_A = np.array([35.0, 53.0, 73.0], dtype=np.float32)
LIP_B = np.array([53.0, 71.0, 92.0], dtype=np.float32)
LIP_C = np.array([45.0, 64.0, 81.0], dtype=np.float32)
OUT_TOP = np.array([39.0, 54.0, 72.0], dtype=np.float32)
OUT_BOT = np.array([33.0, 46.5, 63.5], dtype=np.float32)

def yb_bound(x):
    v = np.where(x <= 260, 1211.0, np.where(x >= 287, 1239.0, 1211.0 + (x - 260.0) * 28.0 / 27.0))
    return v

# x별 상단 경계 색(원본 견본) — 세로 줄무늬 없게 x 방향으로 매끄럽게
def build_top_profile():
    xs = np.arange(W, dtype=np.float32)
    b = yb_bound(xs)
    prof = np.empty((W, 3), dtype=np.float32)
    for c in range(3):
        cols = [orig[np.clip((b - d).astype(int), 0, H - 1), np.arange(W), c] for d in (3, 4, 5, 6)]
        prof[:, c] = np.median(np.stack(cols, axis=0), axis=0)
    ok = ((prof[:, 0] >= 30) & (prof[:, 0] <= 47) & (prof[:, 1] >= 44) & (prof[:, 1] <= 64)
          & (prof[:, 2] >= 60) & (prof[:, 2] <= 86) & (prof[:, 2] - prof[:, 0] >= 14))
    # x 범위 밖(보드 내부 등)은 이웃한 바깥 배경 열의 값으로 채워 연속 보간
    idx = np.where(ok)[0]
    out = np.empty((W, 3), dtype=np.float32)
    for c in range(3):
        fi = np.interp(xs, idx, prof[idx, c])
        fi = ndi.median_filter(fi, size=25, mode='nearest')
        fi = ndi.gaussian_filter(fi, sigma=7.0, mode='nearest')
        out[:, c] = fi
    return out
TOP_PROF = build_top_profile()

# ── 브라스 밴드 단면 프로파일 (원본 실측) ──
def bilin(img, x, y):
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return (img[y0, x0] * ((1 - fx) * (1 - fy)) + img[y0, x0 + 1] * (fx * (1 - fy))
            + img[y0 + 1, x0] * ((1 - fx) * fy) + img[y0 + 1, x0 + 1] * (fx * fy))

KS = np.arange(-11.0, 11.01, 0.25)
def profile(rows, xcf):
    acc = np.zeros((len(KS), 3)); n = 0
    for y in rows:
        xc = xcf(y)
        acc += bilin(orig, xc + KS, np.full_like(KS, float(y))); n += 1
    return acc / n
PL = profile(range(1184, 1208), xcL)
PR = profile(range(1184, 1236), xcR)
def prof_col(P, k):
    out = np.empty(k.shape + (3,), dtype=np.float32)
    for c in range(3):
        out[..., c] = np.interp(k, KS, P[:, c])
    return out

# ── 바깥 배경: 경계 위 원본 색에서 아래 기준색으로 수직 블렌드 ──
def outer_color(x, y):
    b = yb_bound(x)
    xi = np.clip(x.astype(int), 0, W - 1)
    top = TOP_PROF[xi]
    t = np.clip((y - b) / 70.0, 0.0, 1.0)
    t = t * t * (3 - 2 * t)
    return top * (1 - t[..., None]) + OUT_BOT * t[..., None]

# ───────────────────────── 하단 합성 (4x 슈퍼샘플) ─────────────────────────
SS = 4
X0, X1, Y0, Y1 = 0, 664, 1204, 1344
w, h = X1 - X0, Y1 - Y0
ys = (np.arange(Y0 * SS, Y1 * SS) + 0.5) / SS
xs = (np.arange(X0 * SS, X1 * SS) + 0.5) / SS
X, Y = np.meshgrid(xs, ys)          # (h*SS, w*SS)

# 터널 SDF (음수 = 내부)
d_tun = np.where(Y <= CYT, np.hypot(X - CXT, Y - CYT) - RT, np.abs(X - CXT) - RT)
in_tun = d_tun <= 0
# 밴드
upper = Y <= CYT
kL_d = (X - xcL(Y)) / BAND_HW * 10.0
kL_v = -10.0 + 20.0 * (X - VL_OUT) / (VL_IN - VL_OUT)
kL = np.where(upper, kL_d, kL_v)
inBL = np.where(upper, np.abs(X - xcL(Y)) <= BAND_HW, (X >= VL_OUT) & (X <= VL_IN))
kR_d = (X - xcR(Y)) / BAND_HW * 10.0
kR_v = 10.0 - 20.0 * (X - VR_IN) / (VR_OUT - VR_IN)
kR = np.where(upper, kR_d, kR_v)
inBR = np.where(upper, np.abs(X - xcR(Y)) <= BAND_HW, (X >= VR_IN) & (X <= VR_OUT))
# 보드(플로어) 내부 경계 = 밴드 외곽
left_edge = np.where(upper, xcL(Y) - BAND_HW, VL_OUT)
right_edge = np.where(upper, xcR(Y) + BAND_HW, VR_OUT)
inBoard = (X >= left_edge) & (X <= right_edge)

col = outer_color(X, Y)
floor_m = inBoard & ~inBL & ~inBR & ~in_tun
col[floor_m] = FLOOR
mBL = inBL & ~in_tun
col[mBL] = prof_col(PL, kL[mBL])
mBR = inBR & ~in_tun
col[mBR] = prof_col(PR, kR[mBR])
# 터널 립 + 내부
t = -d_tun            # 0(외곽 경계) .. 3(립 안쪽)
lip1 = in_tun & (t < 1.0)
lip2 = in_tun & (t >= 1.0) & (t < 2.0)
lip3 = in_tun & (t >= 2.0) & (t < 3.0)
inner = in_tun & (t >= 3.0)
col[lip1] = LIP_A
col[lip2] = LIP_B
col[lip3] = LIP_C
col[inner] = TUNNEL

# 4x → 1x 박스 다운샘플
synth = col.reshape(h, SS, w, SS, 3).mean(axis=(1, 3))

# ───────────────────────── 마스크 & 합성 ─────────────────────────
yy, xx = np.mgrid[0:H, 0:W]
yb = yb_bound(xx.astype(np.float32))
mask_bottom = (xx <= 660) & (yy >= yb)
sub = A[Y0:Y1, X0:X1]
m = mask_bottom[Y0:Y1, X0:X1]
sub[m] = synth[m]
A[Y0:Y1, X0:X1] = sub

# ───────────────────────── 우측 레인 왼쪽 레일 복원 ─────────────────────────
# 목업 박스 오른쪽 테두리·모서리 장식이 레일 왼쪽(657..660)을 덮고 그림자로 가렸던 구간(1240..1290)을
# 같은 레일 윗단(1230행) 단면 프로파일로 그대로 이어 그린다.
RAIL_PROF = orig[1230, 654:671].copy()          # x 654..670
for y in range(1239, 1292):
    if y <= 1288:
        t = 1.0
    elif y == 1289:
        t = 0.9
    elif y == 1290:
        t = 0.55
    else:
        t = 0.16
    A[y, 654:671] = A[y, 654:671] * (1 - t) + RAIL_PROF * t

# ───────────────────────── 그려진 플리퍼 제거 ─────────────────────────
spr = Image.open('/workspace/mini-apps/pinball-roguelike/art_flipper.webp').convert('RGBA')
al = np.array(spr)[..., 3].astype(np.float32) / 255.0
PIV = (31.92, 36.86); TIP = (255.33, 40.68)
TIPLEN = math.hypot(TIP[0] - PIV[0], TIP[1] - PIV[1]); BASE = math.atan2(TIP[1] - PIV[1], TIP[0] - PIV[0])
FLIPS = {'L': dict(px=151.875, py=669.3, ln=51.39, ang=0.4888667234836117),
         'R': dict(px=288.7875, py=669.7, ln=56.64, ang=2.647839008200598)}
S675 = W / 675.0
PPW = 1.5 * S675
sil = np.zeros((H, W), bool)
for side, f in FLIPS.items():
    wpp = (f['ln'] + 8) / TIPLEN
    ang = f['ang'] - BASE
    wx = xx / PPW - f['px']; wy = yy / PPW - f['py']
    ca, sa = math.cos(-ang), math.sin(-ang)
    rx = wx * ca - wy * sa; ry = wx * sa + wy * ca
    if side == 'R':
        ry = -ry
    u = rx / wpp + PIV[0]; v = ry / wpp + PIV[1]
    ui = np.clip(np.round(u).astype(int), 0, spr.width - 1); vi = np.clip(np.round(v).astype(int), 0, spr.height - 1)
    inside = (u >= 0) & (u < spr.width) & (v >= 0) & (v < spr.height)
    a = np.where(inside, al[vi, ui], 0.0)
    sil |= (a > 0.05)
sd = ndi.binary_dilation(sil, iterations=10)
nonfloor = np.abs(A - FLOOR).sum(axis=2) > 16
fmask = sd & nonfloor
fmask[:900] = False
# 부드러운 경계: 마스크 1px 팽창 후 가중 합성 (가장자리 AA)
wgt = ndi.gaussian_filter(ndi.binary_dilation(fmask, iterations=1).astype(np.float32), 0.7)
wgt = np.clip(wgt * 1.6, 0, 1)
A = A * (1 - wgt[..., None]) + FLOOR * wgt[..., None]

# ───────────────────────── 회색 다이아 아티팩트 제거 (청록 꽃잎 복원) ─────────────────────────
# 원본 청록 꽃 아래 오른쪽의 불투명 회색 다이아(≈ (104,116,130), x 612..659, y 1220..1245)
r0, g0, b0 = orig[..., 0], orig[..., 1], orig[..., 2]
graym = ((np.abs(r0 - 104) < 30) & (np.abs(g0 - 116) < 30) & (np.abs(b0 - 129) < 34)
         & (np.abs(r0 - g0) < 20) & (b0 > r0 + 4))
gm0 = graym & (xx >= 610) & (xx <= 661) & (yy >= 1220) & (yy <= 1245)
gm = ndi.binary_dilation(ndi.binary_closing(gm0, iterations=2), iterations=2)
gm = gm & (xx >= 606) & (xx <= 662) & (yy >= 1220) & (yy <= 1250)
# 회색에 섞여 눌린 꽃잎(어둡게 탁한 청록)도 같이 걷어낸다 — 아래꽃잎(<=628)과 겹치지 않는 x>=630 구간만
dimteal = (g0 > r0 + 12) & (g0 > 120)
gm |= dimteal & (yy >= 1219) & (yy <= 1245) & (xx >= 630) & (xx <= 660)
gm &= ~((g0 > r0 + 30) & (g0 > 226))

bgfill = outer_color(xx.astype(np.float32), yy.astype(np.float32))
rest = np.zeros_like(A)
rest[:] = bgfill
PCX = 638.0
teal = (g0 > r0 + 25) & (g0 > 110)
petal_lo = np.zeros((H, W), bool)
for y in range(1219, 1233):
    t = (y - 1219.0) / 13.0
    wdt = max(0.0, math.cos(min(1.0, t) * math.pi / 2)) ** 0.5
    ym = int(round(1218 - (y - 1220) * 0.62))   # 밝은 꽃잎 행(1218→1211)을 아래로 늘려 사용
    half = 11.2 * wdt
    for x in range(624, 656):
        if abs(x - PCX) <= half and 0 <= ym < H:
            xs = PCX + (x - PCX) / max(wdt, 0.15) * 0.92
            xi = int(round(min(652, max(626, xs))))
            colp = None
            for d in range(0, 16):
                for xcand in (xi + d, xi - d):
                    if 624 <= xcand <= 654 and teal[ym, xcand]:
                        colp = orig[ym, xcand]; break
                if colp is not None:
                    break
            if colp is not None:
                rest[y, x] = colp
                petal_lo[y, x] = True
petal_lo = ndi.binary_closing(petal_lo, iterations=1) & (yy >= 1220)
petal_lo = ndi.binary_fill_holes(petal_lo)
# 꽃잎 아래 테두리(어두운 청록) 1px — 아래쪽 경계에만
edge = ndi.binary_dilation(petal_lo, iterations=1) & ~petal_lo & gm & (yy >= 1224)
rest[edge] = np.array([52, 112, 104], dtype=np.float32)
wgd = gm.astype(np.float32)[..., None]
A = A * (1 - wgd) + rest * wgd

A = np.clip(A, 0, 255)
out = Image.fromarray(A.astype(np.uint8))
import os
os.makedirs('/workspace/tmp/starfall-v218/work', exist_ok=True)
out.save(OUT_ORIG)
# 675×1200 (비율 0.5625 = 1:1 원본 비율 유지)
o675 = out.resize((675, 1200), Image.LANCZOS)
o675.save(OUT_675)
o675.save(OUT_WEBP, 'WEBP', quality=89, method=6)
print('saved', OUT_WEBP, os.path.getsize(OUT_WEBP))
