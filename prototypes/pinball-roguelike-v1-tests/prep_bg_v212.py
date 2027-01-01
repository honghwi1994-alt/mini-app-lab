# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.2 — 배경 재출력: 일반전(Stage 1~3) 범퍼·타깃을 보스전 밀도로 정렬.
- 소스: downloads/starfall-kit/{stage1.png.png, stage2.png, stage3.png, boss-battle.png}
- v2.1.1 파이프라인(prep_bg_v211.py) 그대로: 워터마크/플리퍼 날 제거 → 타겟 이동 → SAVE 배지 이동 → 진짜 비율 리샘플.
- v2.1.2 변경:
  1) Stage 1~3 범퍼 A/B/C 스프라이트를 원본 자리에서 떼어(배경 delta 추출 + TELEA inpaint) 새 좌표로 이동.
  2) Stage 1~3 타겟 1/2/3 을 새 (x, y) 로 이동 (y 도 아래로 소폭).
  3) 보스(4) 배경은 변경 없음(v2.1.1 결과와 동일).
- 출력: mini-apps/pinball-roguelike/bg_stage{1,2,3}.webp, bg_boss.webp + report json
"""
import os, sys, json
import numpy as np
from PIL import Image
import cv2

SRC = '/workspace/downloads/starfall-kit/'
OUT = '/workspace/mini-apps/pinball-roguelike/'
WORK = '/workspace/tmp/starfall-v212/work/'
os.makedirs(WORK, exist_ok=True)

K = 1512.0 / 1152.0
STAGES = (1, 2, 3)

SRC_FILE = {1: ('stage1.png.png', 123), 2: ('stage2.png', 220), 3: ('stage3.png', 166)}
WALL = {1: (45.0, 1106.0), 2: (37.5, 1114.5), 3: (63.5, 1090.0)}
BLADES = {
    1: [(328, 1860, 468, 1946), (595, 1860, 736, 1946)],
    2: [(387, 1874, 515, 1949), (636, 1874, 765, 1946)],
    3: [(339, 1838, 471, 1919), (601, 1838, 733, 1918)],
}
WM_BOX = {1: (1905, 2010, 1005, 1125), 2: (1928, 1994, 1022, 1114), 3: (1905, 2010, 1005, 1125)}


def crop_window(st):
    wl, wr = WALL[st]
    sx_scale = 372.0 / (wr - wl)
    sx0 = wl - 14.0 / sx_scale
    sx1 = sx0 + 400.0 / sx_scale
    sy0, sy1 = float(SRC_FILE[st][1]), 2048.0
    return sx0 * K, sy0 * K, sx1 * K, sy1 * K


def remove_watermark(a, stage):
    a = a.copy()
    info = {}
    y0, y1, x0, x1 = [int(round(v * K)) for v in WM_BOX[stage]]
    if stage == 2:
        per = int(round(20 * K))
        base = int(round(1880 * K))
        clean_top = base - per * 2
        for y in range(y0, y1):
            src_y = clean_top + ((y - clean_top) % per)
            a[y, x0:x1] = a[src_y, x0:x1]
        info['method'] = 'spring-period-tile rows %d..%d cols %d..%d' % (y0, y1, x0, x1)
    else:
        box = a[y0:y1, x0:x1]
        mx = box.max(axis=2); mn = box.min(axis=2); mean = box.mean(axis=2)
        m = ((mx - mn) < 48) & (mean > 72)
        m = cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=3).astype(bool)
        ring = cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=10).astype(bool) & ~m
        bgc = np.median(box[ring], axis=0)
        for i in range(box.shape[0]):
            rowmask = ~m[i]
            rc = np.median(box[i][rowmask], axis=0) if rowmask.sum() >= 4 else bgc
            box[i][m[i]] = rc
        a[y0:y1, x0:x1] = box
        info['method'] = 'flat-bg fill mask px=%d' % int(m.sum())
    return a, info


def remove_blades(a, stage):
    a = a.copy()
    BG = {1: np.array([18, 30, 46]), 2: np.array([24, 37, 53]), 3: np.array([25, 40, 64])}[stage]
    report = []
    for k, (x0, y0, x1, y1) in enumerate(BLADES[stage]):
        x0, y0, x1, y1 = [int(round(v * K)) for v in (x0, y0, x1, y1)]
        pad = int(round(100 * K))
        mx0, my0, mx1, my1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
        sub = a[my0:my1, mx0:mx1].astype(int)
        diff = np.abs(sub - BG).sum(axis=2)
        notbg = diff > 22
        cream = (sub[:, :, 0] > 185) & (sub[:, :, 1] > 175) & (sub[:, :, 2] > 130)
        n, lab = cv2.connectedComponents(cream.astype(np.uint8), connectivity=8)
        sizes = [(int((lab == i).sum()), i) for i in range(1, n)]
        raw = lab == (max(sizes)[1] if sizes else 0)
        core = cv2.morphologyEx(raw.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)).astype(bool)
        holes = core & ~raw
        hn, hl = cv2.connectedComponents(holes.astype(np.uint8), connectivity=8)
        hs = [(int((hl == i).sum()), i) for i in range(1, hn)]
        hs.sort(reverse=True)
        if hn and hs and hs[0][0] >= 20 * K * K:
            hbig = hl == hs[0][1]
            hy, hx = np.nonzero(hbig)
            pvx, pvy = float(hx.mean()), float(hy.mean())
        else:
            cy0, cx0 = np.nonzero(core)
            pvx, pvy = float(cx0.mean()), float(cy0.mean())
        cy0, cx0 = np.nonzero(core)
        vx, vy = float(cx0.mean()) - pvx, float(cy0.mean()) - pvy
        vl = (vx * vx + vy * vy) ** 0.5 or 1.0
        vx, vy = vx / vl, vy / vl
        st_el = np.ones((3, 3), np.uint8)
        op = cv2.morphologyEx(notbg.astype(np.uint8), cv2.MORPH_OPEN, st_el, iterations=2).astype(bool)
        n2, l2 = cv2.connectedComponents(op.astype(np.uint8), connectivity=8)
        ids = set(np.unique(l2[core])) - {0}
        comp = np.zeros_like(notbg)
        for i in ids:
            comp |= (l2 == i)
        comp = cv2.dilate(comp.astype(np.uint8), st_el, iterations=3).astype(bool) & notbg
        comp = cv2.morphologyEx(comp.astype(np.uint8), cv2.MORPH_CLOSE, st_el).astype(bool)
        dist = cv2.distanceTransform((~core).astype(np.uint8), cv2.DIST_L2, 5)
        yy, xx = np.mgrid[0:sub.shape[0], 0:sub.shape[1]]
        rx, ry = xx - pvx, yy - pvy
        along = rx * vx + ry * vy
        pdist = np.sqrt(rx * rx + ry * ry)
        guard = (along < -3 * K) & (pdist > 32 * K)
        mask = comp & (dist <= 46 * K) & ~guard
        mask = (mask | (core & (pdist <= 32 * K)))
        mask = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, st_el).astype(bool) & ~guard
        mask = cv2.dilate(mask.astype(np.uint8), st_el, iterations=2).astype(bool) & ~guard
        sub[mask] = BG
        a[my0:my1, mx0:mx1] = sub.astype(np.uint8)
        report.append({'blade': k, 'pivot_src': [round(pvx + mx0, 1), round(pvy + my0, 1)], 'mask_px': int(mask.sum())})
    return a, report


# ── 타겟 스프라이트 이동 ────────────────────────────────────────────────
TGT_SRC_BBOX = {
    1: [(495, 612, 1703, 1858), (651, 768, 1703, 1858), (807, 924, 1703, 1858)],
    2: [(480, 640, 1747, 1936), (676, 836, 1752, 1938), (872, 1031, 1747, 1938)],
    3: [(400, 619, 1660, 1874), (617, 836, 1660, 1874), (834, 1053, 1660, 1874)],
    4: [(253, 331, 822, 917), (339, 416, 822, 917), (425, 502, 822, 917)],
}
# v2.1.2 월드 좌표 (physics.js TARGETS_NEW_X / TARGETS_NEW_Y 와 동일하게 유지)
TARGET_NEW_X = {
    1: [152.5, 222.5, 292.5],
    2: [177.0, 253.0, 329.0],
    3: [135.0, 225.0, 315.0],
    4: [154.7, 224.7, 294.7],
}
TARGET_NEW_Y = {1: 518.0, 2: 518.0, 3: 505.5, 4: 512.0}

# v2.1.1(현재 배포 배경)의 범퍼·타깃 월드 좌표 (참조용, 원본 위치 계산에 사용)
CUR_TARGET_Y = {1: 505.8, 2: 508.0, 3: 493.5, 4: 512.0}
CUR_TARGET_X = {1: [164.5, 222.5, 280.5], 2: [177.0, 253.0, 329.0], 3: [135.0, 225.0, 315.0], 4: [154.7, 224.7, 294.7]}
# v2.1.1 원본(현재) 범퍼 중심(월드)
BUMPER_OLD = {
    1: [(148.88, 310.3), (296.45, 310.5), (222.36, 406.5)],
    2: [(172.57, 282.7), (333.61, 282.8), (253.28, 379.7)],
    3: [(141.47, 299.5), (324.79, 299.5), (234.00, 381.0)],
}
# v2.1.2 새 범퍼 중심(월드) — 보스전 밀도(반폭 0.178·ww, A/B→C 간격 49.8, C rim→타깃 rim 37.7/44)
BUMPER_NEW = {
    1: [(138.1, 387.0), (306.9, 387.0), (222.5, 436.8)],
    2: [(163.0, 375.7), (343.4, 375.7), (253.2, 425.5)],
    3: [(137.0, 361.0), (313.0, 361.0), (225.0, 410.8)],
}
BUMPER_R = {1: 30.0, 2: 31.0, 3: 36.0}
# 스프라이트 추출 반경 계수 (r 기준): 위/옆 = up, 아래(받침·명판 포함) = down
BMP_R_CIRC = {1: 1.46, 2: 1.62, 3: 1.50}
BMP_R_DOWN = {1: 1.72, 2: 2.12, 3: 1.75}


def sprite_mask_from_bbox(a, bbox, pad=3):
    x0, x1, y0, y1 = bbox
    X0, X1 = max(0, x0 - pad), min(a.shape[1], x1 + pad + 1)
    Y0, Y1 = max(0, y0 - pad), min(a.shape[0], y1 + pad + 1)
    sub = a[Y0:Y1, X0:X1].astype(np.float32)
    ring = np.concatenate([sub[0], sub[-1], sub[:, 0], sub[:, -1]], axis=0)
    bgc = np.median(ring, axis=0)
    dist = np.sqrt(((sub - bgc) ** 2).sum(axis=2))
    m = dist > 26
    m8 = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab = cv2.connectedComponents(m8, connectivity=8)
    keep = np.zeros_like(m8)
    sizes = [(int((lab == i).sum()), i) for i in range(1, n)]
    sizes.sort(reverse=True)
    if sizes:
        top = sizes[0][0]
        for s, i in sizes:
            if s >= max(24, top * 0.10):
                keep[lab == i] = 1
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    core = (dist > 70).astype(np.uint8)
    core = cv2.dilate(core, np.ones((5, 5), np.uint8), iterations=2)
    keep = keep & core
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    ff = keep.copy()
    h, w = ff.shape
    mask2 = np.zeros((h + 2, w + 2), np.uint8)
    inv = (1 - ff).astype(np.uint8)
    cv2.floodFill(inv, mask2, (0, 0), 0)
    filled = keep | inv
    return X0, Y0, filled.astype(bool)


def move_targets(a, st, u, crop_x0, crop_y0, log):
    """타겟 스프라이트를 새 (x, y) 로 이동. a: 원본 배열(수정). u: src px / world unit."""
    a = a.copy()
    H, W = a.shape[:2]
    info = []
    all_masks = [sprite_mask_from_bbox(a, bb) for bb in TGT_SRC_BBOX[st]]
    dy_target = TARGET_NEW_Y.get(st)
    for i, bb in enumerate(TGT_SRC_BBOX[st]):
        x0, x1, y0, y1 = bb
        X0, Y0, mask = all_masks[i]
        ys, xs = np.nonzero(mask)
        cur_cx = X0 + (xs.min() + xs.max()) / 2.0
        cur_cy = Y0 + (ys.min() + ys.max()) / 2.0
        new_cx = crop_x0 + TARGET_NEW_X[st][i] * u
        new_cy = crop_y0 + (dy_target if dy_target is not None else CUR_TARGET_Y[st]) * u
        dx = new_cx - cur_cx
        dy = new_cy - cur_cy
        if st == 4: dy = 0          # 보스 배경은 v2.1.1 그대로 (타겟 y 이동 없음)
        patch = np.zeros((mask.shape[0], mask.shape[1], 4), np.uint8)
        patch[..., :3] = a[Y0:Y0 + mask.shape[0], X0:X0 + mask.shape[1]]
        patch[..., 3] = mask.astype(np.uint8) * 255
        mask8 = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
        full = np.zeros((H, W), bool)
        full[Y0:Y0 + mask8.shape[0], X0:X0 + mask8.shape[1]] = mask8.astype(bool)
        a = cv2.inpaint(a, full.astype(np.uint8), 4, cv2.INPAINT_TELEA)
        nx = int(round(dx)); ny = int(round(dy))
        X1 = X0 + nx; Y1 = Y0 + ny
        tx0, tx1 = max(0, X1), min(W, X1 + patch.shape[1])
        ty0, ty1 = max(0, Y1), min(H, Y1 + patch.shape[0])
        sx0_, sx1_ = tx0 - X1, tx1 - X1
        sy0_, sy1_ = ty0 - Y1, ty1 - Y1
        if tx1 > tx0 and ty1 > ty0:
            pa = patch[sy0_:sy1_, sx0_:sx1_]
            al = pa[..., 3:4].astype(np.float32) / 255.0
            dst = a[ty0:ty1, tx0:tx1].astype(np.float32)
            a[ty0:ty1, tx0:tx1] = (dst * (1 - al) + pa[..., :3].astype(np.float32) * al).round().astype(np.uint8)
        info.append({'i': i, 'cur_cx_src': round(float(cur_cx), 1), 'new_cx_src': round(float(new_cx), 1),
                     'cur_cy_src': round(float(cur_cy), 1), 'new_cy_src': round(float(new_cy), 1),
                     'dx_src': nx, 'dy_src': ny,
                     'cur_world': [round((cur_cx - crop_x0) / u, 2), round((cur_cy - crop_y0) / u, 2)],
                     'new_world': [round(TARGET_NEW_X[st][i], 2), round((dy_target if dy_target is not None else CUR_TARGET_Y[st]), 2)],
                     'patch_w': int(xs.max() - xs.min() + 1), 'patch_h': int(ys.max() - ys.min() + 1)})
    log.append({'stage': st, 'targets': info})
    return a


def move_save_badge_stage1(a, crop_x0, crop_y0, u, log):
    A = a.copy(); H, W = A.shape[:2]
    sx_old = u * 1.1853093
    sy = u
    X0 = int(crop_x0 + 10 * sx_old); X1 = int(crop_x0 + 62 * sx_old)
    Y0 = int(crop_y0 + 660 * sy); Y1 = int(crop_y0 + 748 * sy)
    sub = A[Y0:Y1, X0:X1].astype(int)
    r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
    mint = (g > r + 12) & (g > 70) & (b > 60)
    m8 = cv2.morphologyEx(mint.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab = cv2.connectedComponents(m8, connectivity=8)
    keep = np.zeros_like(m8)
    sizes = [(int((lab == i).sum()), i) for i in range(1, n)]
    sizes.sort(reverse=True)
    if sizes:
        top = sizes[0][0]
        for s, i in sizes:
            if s >= max(12, top * 0.08):
                keep[lab == i] = 1
    mask = cv2.dilate(keep, np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    ys, xs = np.nonzero(mask)
    bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
    patch = np.zeros((by1 - by0 + 1, bx1 - bx0 + 1, 4), np.uint8)
    patch[..., :3] = A[Y0 + by0:Y0 + by1 + 1, X0 + bx0:X0 + bx1 + 1]
    patch[..., 3] = mask[by0:by1 + 1, bx0:bx1 + 1].astype(np.uint8) * 255
    full = np.zeros((H, W), np.uint8)
    mfull = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
    full[Y0:Y0 + mfull.shape[0], X0:X0 + mfull.shape[1]] = mfull
    A = cv2.inpaint(A, full, 4, cv2.INPAINT_TELEA)
    new_wx = 29.3 * 1.1853093
    new_wy = 698.7
    cx = crop_x0 + new_wx * u
    cy = crop_y0 + new_wy * u
    sp = Image.fromarray(patch, 'RGBA')
    nw = max(1, int(round(sp.width * 0.8))); nh = max(1, int(round(sp.height * 0.8)))
    sp = sp.resize((nw, nh), Image.NEAREST)
    px = int(round(cx - nw / 2.0)); py = int(round(cy - nh / 2.0))
    dst = Image.fromarray(A)
    dst.paste(sp, (px, py), sp)
    log.append({'stage': 1, 'save_badge': {'old_bbox_src': [X0 + int(bx0), Y0 + int(by0), X0 + int(bx1), Y0 + int(by1)],
                                            'new_bbox_src': [px, py, px + nw, py + nh],
                                            'new_world': [round(new_wx, 2), new_wy]}})
    return np.array(dst)


# ── v2.1.2 범퍼 스프라이트 이동 ──────────────────────────────────────────

def polar_ring_detail(bg, a0, hole_mask, cx, cy, boundary_w, crop_x0, crop_y0, u, r_max_px):
    """v2.1.2 stage3 전용: 동심원 별자리 링 텍스처 복원.
    링 중심(cx,cy) 기준 반지름 r 별로 '유효 각도(밭 안·구멍 밖)' 픽셀의 중앙값 색을 모아
    반지름 방향 고주파 디테일(링 선)만 뽑아 smooth fill 위에 더한다."""
    H, W = bg.shape[:2]
    # 필드 내부 마스크 (physics boundary 폴리곤)
    poly = np.array([[crop_x0 + p[0] * u, crop_y0 + p[1] * u] for p in boundary_w], np.float32)
    inside = np.zeros((H, W), np.uint8)
    cv2.fillPoly(inside, [poly.astype(np.int32)], 1)
    hole_d = cv2.dilate(hole_mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=3).astype(bool)
    valid = (inside.astype(bool)) & (~hole_d)
    yy, xx = np.mgrid[0:H, 0:W]
    rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    # 반지름 bin 별 중앙값
    rmax = int(np.ceil(r_max_px)) + 2
    prof = np.zeros((rmax, 3), np.float32); has = np.zeros(rmax, bool)
    for rb in range(0, rmax):
        sel = valid & (rr >= rb - 0.5) & (rr < rb + 0.5)
        if sel.sum() >= 20:
            prof[rb] = np.median(bg[sel], axis=0); has[rb] = True
    # 없는 bin 은 이웃 보간
    idx = np.arange(rmax)
    for c in range(3):
        prof[:, c] = np.interp(idx, idx[has], prof[has, c])
    # 고주파 디테일 = prof − 가우시안 스무딩(반지름 방향)
    k = np.exp(-0.5 * (np.arange(-12, 13) / 3.0) ** 2); k /= k.sum()
    sm = np.stack([np.convolve(np.pad(prof[:, c], 12, mode='edge'), k, mode='valid') for c in range(3)], axis=1)
    det = prof - sm
    return det, rr

def apply_polar_detail(a, mask, det, rr):
    ys, xs = np.nonzero(mask)
    rb = np.clip(np.round(rr[ys, xs]).astype(int), 0, len(det) - 1)
    a[ys, xs] = np.clip(a[ys, xs].astype(np.float32) + det[rb], 0, 255).round().astype(np.uint8)
    return a



def plane_fix_fill(a_fill, a0, mask, cx, cy, rw, k_region):
    """구멍 채움을 주변 고리 픽셀의 1차 평면(그라데이션)에 맞춘다 — 큰 구멍의 어두운 얼룩 보정."""
    H, W = a_fill.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / rw
    ann = (d > k_region + 0.06) & (d < k_region + 0.5) & (~mask)
    # 밝은 아트(벽·꽃·별) 제외
    lum = a0.mean(axis=2)
    ann &= lum < 80
    ys, xs = np.nonzero(ann)
    if len(xs) < 200:
        return a_fill
    A = np.stack([np.ones(len(xs)), xs.astype(np.float32), ys.astype(np.float32)], axis=1)
    coef = np.linalg.lstsq(A, a0[ys, xs].astype(np.float32), rcond=None)[0]  # 3x3
    my, mx = np.nonzero(mask)
    Pm = np.stack([np.ones(len(mx)), mx.astype(np.float32), my.astype(np.float32)], axis=1) @ coef
    cur = a_fill[my, mx].astype(np.float32)
    # 평면 + 현재 채움의 잔차 35% 유지
    out = Pm + (cur - cur.mean(axis=0)) * 0.12
    a_fill[my, mx] = np.clip(out, 0, 255).round().astype(np.uint8)
    return a_fill



def sprinkle_stars(a, mask, seed, per_px=1400):
    """inpaint 한 빈 구멍에 은은한 별가루를 결정적으로 뿌려 '빈 어두운 얼룩' 느낌을 줄인다."""
    rng = np.random.RandomState(seed)
    ys, xs = np.nonzero(mask)
    if len(xs) == 0: return a
    n = max(2, len(xs) // per_px)
    H, W = a.shape[:2]
    for _ in range(n):
        k = rng.randint(0, len(xs))
        y, x = int(ys[k]), int(xs[k])
        if not mask[max(0, y-1):y+2, max(0, x-1):x+2].all(): continue
        c = rng.rand()
        col = (255, 232, 158) if c < 0.45 else ((168, 255, 240) if c < 0.75 else (230, 236, 245))
        br = 0.45 + 0.45 * rng.rand()
        a[y, x] = np.clip(np.array(col, np.float32) * br, 0, 255).astype(np.uint8)
        if rng.rand() < 0.35:
            a[y, min(W-1, x+1)] = np.clip(np.array(col, np.float32) * br * 0.55, 0, 255).astype(np.uint8)
    return a


def push_pull_fill(a, mask):
    """push-pull(피라미드 가중 보간) 배경 채움 — 큰 구멍도 부드러운 그라데이션으로 메운다 (TELEA 줄무늬 없음)."""
    img = a.astype(np.float32)
    Wt = np.where(mask, 0.0, 1.0).astype(np.float32)
    C = img * Wt[..., None]
    pyr = []
    while min(Wt.shape) > 2:
        pyr.append((C, Wt))
        nh = max(1, (C.shape[0] + 1) // 2); nw = max(1, (C.shape[1] + 1) // 2)
        C = cv2.resize(C, (nw, nh), interpolation=cv2.INTER_AREA)
        Wt = cv2.resize(Wt, (nw, nh), interpolation=cv2.INTER_AREA)
    out = C / np.maximum(Wt, 1e-6)[..., None]
    for (C_, W_) in reversed(pyr):
        up = cv2.resize(out, (C_.shape[1], C_.shape[0]), interpolation=cv2.INTER_LINEAR)
        out = C_ + (1.0 - W_)[..., None] * up
    res = img.copy()
    res[mask] = out[mask]
    return np.clip(res, 0, 255)


def bumper_region(shape, cx, cy, rw, stage):
    """범퍼 추출/이동 허용 영역(불리언 마스크) — 원(위/옆) + 아래(받침·명판) 포함, 이웃 범퍼 제외."""
    H, W = shape
    yy, xx = np.mgrid[0:H, 0:W]
    rx = (xx - cx) / (BMP_R_CIRC[stage] * rw)
    ry = (yy - cy) / (BMP_R_CIRC[stage] * rw)
    circ = (rx * rx + ry * ry) <= 1.0
    down = ((np.abs(xx - cx) <= BMP_R_CIRC[stage] * 0.80 * rw) & (yy >= cy) & (yy <= cy + BMP_R_DOWN[stage] * rw))
    return circ | down


def move_bumpers(a, st, u, crop_x0, crop_y0, log):
    """v2.1.2: 범퍼 스프라이트(받침·명판 포함)를 원본 자리에서 떼어 새 좌표로.
    방식: 허용 영역 안에서 로컬 배경과 다른 픽셀 = 스프라이트 → 전체 원본 자리 inpaint(TELEA) →
          delta(=원본 − inpainted배경) 를 새 위치 배경에 더한다(그라데이션 변화 자동 보정, 경계 페더)."""
    a0 = a.copy()
    H, W = a0.shape[:2]
    rw = BUMPER_R[st] * u
    info = []
    orig_centers = [(crop_x0 + p[0] * u, crop_y0 + p[1] * u) for p in BUMPER_OLD[st]]
    new_centers = [(crop_x0 + p[0] * u, crop_y0 + p[1] * u) for p in BUMPER_NEW[st]]
    # 1) 각 범퍼 마스크 = 허용 영역 전체(원 + 받침/명판 줄기). 원본 자리와 추출 델타를 같은 영역으로 잡아
    #    글로우·그림자 잔상이 남지 않게 한다.
    masks = []
    feats = []
    yy, xx = np.mgrid[0:H, 0:W]
    for i, (cx, cy) in enumerate(orig_centers):
        filled = bumper_region((H, W), cx, cy, rw, st)
        masks.append(filled)
        ys, xs = np.nonzero(filled)
        feats.append({'bbox_src': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
                      'px': int(filled.sum()), 'center_src': [round(cx, 1), round(cy, 1)]})
    # 2) 전체 원본 자리 inpaint (마스크 2px 확장)
    full = np.zeros((H, W), np.uint8)
    for m in masks:
        full |= cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
    bg = push_pull_fill(a0, full.astype(bool))
    if st == 3 and os.path.exists(WORK + 'st3_boundary.json'):
        bj = json.load(open(WORK + 'st3_boundary.json'))
        # 동심원 중심: 별빛 정원 별 중심(월드 140.0, 206.7) — 배경 아트 실측
        ccx, ccy = crop_x0 + 140.0 * u, crop_y0 + 206.7 * u
        hole_all = full.astype(bool)
        ys, xs = np.nonzero(hole_all)
        rmax = float(np.sqrt((xs - ccx) ** 2 + (ys - ccy) ** 2).max())
        det, rr = polar_ring_detail(bg, a0, hole_all, ccx, ccy, bj['b'], crop_x0, crop_y0, u, rmax)
        bg = apply_polar_detail(bg, hole_all, det, rr)
    if st in (2, 3):
        for i, (cx, cy) in enumerate(orig_centers):
            bg = plane_fix_fill(bg, a0, masks[i], cx, cy, rw, BMP_R_CIRC[st])
        bg = sprinkle_stars(bg, hole_all, 7000 + st * 31, 1300 if st == 3 else 1800)
        bg = sprinkle_stars(bg, hole_all, 9000 + st * 17, 900 if st == 3 else 1200)
        bg = np.clip(cv2.GaussianBlur(bg.astype(np.float32), (0, 0), 0.35), 0, 255).round().astype(np.uint8)
    # 3) delta = 원본 − inpainted 배경
    delta = a0.astype(np.float32) - bg.astype(np.float32)
    # 4) 새 위치로 합성: 새 위치의 배경(bg) + delta × alpha(페더)
    out = bg.astype(np.float32).copy()
    for i in range(3):
        cx, cy = orig_centers[i]
        nx, ny = new_centers[i]
        dx = int(round(nx - cx)); dy = int(round(ny - cy))
        # 알파: 마스크 1, 마스크 바깥 8px 페더 (스프라이트 외곽 halo 포함)
        alpha = cv2.GaussianBlur(masks[i].astype(np.float32), (0, 0), 5.0)
        alpha = np.clip(alpha * 1.12, 0, 1)
        # 원본 좌표에서 새 좌표로 shift
        ys, xs = np.nonzero(alpha > 0.004)
        y0, y1 = max(0, ys.min() + dy), min(H, ys.max() + dy + 1)
        x0, x1 = max(0, xs.min() + dx), min(W, xs.max() + dx + 1)
        sy0, sy1 = y0 - dy, y1 - dy
        sx0_, sx1_ = x0 - dx, x1 - dx
        al = alpha[sy0:sy1, sx0_:sx1_][..., None]
        dl = delta[sy0:sy1, sx0_:sx1_]
        dst = out[y0:y1, x0:x1]
        out[y0:y1, x0:x1] = dst * (1 - al) + (dst + dl) * al
        feats[i].update({'new_center_src': [round(nx, 1), round(ny, 1)], 'shift_src': [dx, dy],
                         'shift_world': [round(BUMPER_NEW[st][i][0] - BUMPER_OLD[st][i][0], 2),
                                         round(BUMPER_NEW[st][i][1] - BUMPER_OLD[st][i][1], 2)]})
    out = np.clip(out, 0, 255).round().astype(np.uint8)
    log.append({'stage': st, 'bumpers': feats})
    return out


def fill_strip(a, y0, y1, sample_row, seed):
    base = np.median(a[sample_row, 30:726], axis=0).astype(np.uint8)
    for y in range(y0, y1):
        a[y, :, :3] = base
    rng = np.random.RandomState(seed)
    n = max(6, (y1 - y0) * 756 // 5200)
    for _ in range(n):
        yy = rng.randint(y0 + 2, y1 - 2)
        xx = rng.randint(6, 750)
        c = rng.choice([0, 1, 2])
        col = [(46, 62, 88), (70, 86, 110), (120, 132, 150)][c]
        a[yy, xx, :3] = col
        if rng.rand() < 0.35:
            a[yy, xx + 1, :3] = tuple(int(v * 0.8) for v in col)
    return a


def erase_bright_box(a, wx0, wx1, wy0, wy1, sx, sy, thr=62, info=None):
    x0, x1 = int(wx0 * sx), int(wx1 * sx)
    y0, y1 = int(wy0 * sy), int(wy1 * sy)
    sub = a[y0:y1, x0:x1].astype(int)
    lum = sub.sum(axis=2) / 3.0
    m = (lum > thr).astype(np.uint8)
    m = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=1)
    full = np.zeros(a.shape[:2], np.uint8)
    full[y0:y1, x0:x1] = m
    a = cv2.inpaint(a, full, 4, cv2.INPAINT_TELEA)
    return a, int(m.sum())


def resample_true_aspect(a, box, out_h, pad_edge=False):
    x0, y0, x1, y1 = box
    cw, ch = x1 - x0, y1 - y0
    ratio = cw / ch
    out_w = int(round(out_h * ratio))
    if pad_edge:
        padL = int(np.ceil(max(0, -x0))) + 2
        padR = int(np.ceil(max(0, x1 - a.shape[1]))) + 2
        ap = np.pad(a, ((0, 0), (padL, padR), (0, 0)), mode='edge')
        im = Image.fromarray(ap)
        b = (x0 + padL, y0, x1 + padL, y1)
    else:
        im = Image.fromarray(a)
        b = (x0, y0, x1, y1)
    out = im.resize((out_w, out_h), Image.LANCZOS, box=b)
    return out, out_w, out_h, ratio


def main():
    only = [int(x) for x in sys.argv[1:]] if len(sys.argv) > 1 else list(STAGES) + [4]
    rpath = WORK + 'prep_bg_v212_report.json'
    report = json.load(open(rpath)) if os.path.exists(rpath) else {'stages': {}, 'moves': []}
    report['moves'] = []
    for st in STAGES:
        if st not in only: continue
        fn, y0_1152 = SRC_FILE[st]
        im = Image.open(SRC + fn).convert('RGB')
        a = np.asarray(im).astype(np.uint8).copy()
        a, wi = remove_watermark(a, st)
        a, br = remove_blades(a, st)
        x0, y0, x1, y1 = crop_window(st)
        cw, ch = x1 - x0, y1 - y0
        ratio = cw / ch
        u = ch / 800.0
        a = move_targets(a, st, u, x0, y0, report['moves'])
        a = move_bumpers(a, st, u, x0, y0, report['moves'])
        if st == 1:
            a = move_save_badge_stage1(a, x0, y0, u, report['moves'])
        Image.fromarray(a).save(WORK + 'bg_src_stage%d.png' % st)
        out, ow, oh, ratio = resample_true_aspect(a, (x0, y0, x1, y1), 1200, pad_edge=(x0 < 0 or x1 > a.shape[1]))
        p = OUT + 'bg_stage%d.webp' % st
        out.save(p, 'WEBP', quality=82, method=6)
        report['stages'][st] = {
            'src': fn, 'src_size': [im.width, im.height], 'crop_box_src': [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)],
            'crop_w': round(cw, 2), 'crop_h': round(ch, 2), 'crop_ratio': round(ratio, 5),
            'out_size': [ow, oh], 'out_ratio': round(ow / oh, 5),
            'ratio_err': round(abs(ow / oh - ratio), 6), 'sx': round(ratio / 0.5, 5),
            'webp_kb': round(os.path.getsize(p) / 1024.0, 1), 'watermark': wi['method'],
            'blades': [b['pivot_src'] for b in br]
        }
        print(st, report['stages'][st])

    if 4 in only:
        bsrc = Image.open(SRC + 'boss-battle.png').convert('RGB')
        b = np.asarray(bsrc).astype(np.uint8).copy()
        b = fill_strip(b, 0, 200, 204, 11)
        b = fill_strip(b, 1212, b.shape[0], 1210, 17)
        b, n1 = erase_bright_box(b, 121, 191, 644, 718, 756 / 400.0, 1344 / 800.0)
        b, n2 = erase_bright_box(b, 207, 277, 644, 718, 756 / 400.0, 1344 / 800.0)
        u4 = 1344 / 800.0
        b = move_targets(b, 4, u4, 0.0, 0.0, report['moves'])
        Image.fromarray(b).save(WORK + 'bg_src_boss.png')
        out, ow, oh, ratio = resample_true_aspect(b, (0, 0, 756, 1344), 1200)
        p = OUT + 'bg_boss.webp'
        out.save(p, 'WEBP', quality=82, method=6)
        report['stages'][4] = {
            'src': 'boss-battle.png', 'src_size': [756, 1344], 'crop_box_src': [0, 0, 756, 1344],
            'crop_w': 756, 'crop_h': 1344, 'crop_ratio': round(756 / 1344, 5),
            'out_size': [ow, oh], 'out_ratio': round(ow / oh, 5), 'ratio_err': round(abs(ow / oh - 756 / 1344), 6),
            'sx': 1.125, 'webp_kb': round(os.path.getsize(p) / 1024.0, 1), 'flipper_erased_px': [n1, n2]
        }
        print(4, report['stages'][4])
    json.dump(report, open(rpath, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(report['moves'], ensure_ascii=False, indent=1)[:5000])


if __name__ == '__main__':
    main()
