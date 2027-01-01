# -*- coding: utf-8 -*-
"""STARFALL GARDEN v0.9 — 배경 재출력 (Stage 1~3): 타겟 간격 +8 world 확대 · 범퍼 10% 축소 · Stage1 아치 꼭대기 스킬샷 구멍.
- v2.1.5 파이프라인(prep_bg_v215.py) 그대로: 워터마크/플리퍼 날 제거 → 타겟·범퍼 재배치(v213 모델 채움) → SAVE 배지 이동 → 진짜 비율 리샘플.
- v0.9 변경:
  1) 타겟 1·2·3 x 간격 +8 world (TARGETS_NEW_X · physics.js v0.9 와 동일).
  2) 범퍼 A/B/C 스프라이트 0.9배 축소 (물리 r 24.8/25.7/30.1 과 1:1).
  3) Stage 1 안쪽 아치 꼭대기 중앙(월드 x = worldW/2 = 237.06, 폭 36 world)에 상시 개방 스킬샷 구멍을 뚫는다(밴드 y 41~67 지움).
- 출력: /workspace/tmp/starfall-v09/work/bgout/bg_stage{1,2,3}.webp + report json
"""
import os, sys, json
import numpy as np
from PIL import Image
import cv2

SRC = '/workspace/downloads/starfall-kit/'
OUT = '/workspace/tmp/starfall-v09/work/bgout/'
WORK = '/workspace/tmp/starfall-v09/work/prep/'
os.makedirs(OUT, exist_ok=True)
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
# v0.9 타겟 x — v2.1.8 대비 간격 +8 world (physics.js TARGETS_NEW_X 와 동일)
TARGET_NEW_X = {
    1: [144.5, 222.5, 300.5],
    2: [169.0, 253.0, 337.0],
    3: [127.0, 225.0, 323.0],
    4: [146.7, 224.7, 302.7],
}
TARGET_NEW_Y = {1: 481.0, 2: 481.0, 3: 465.5, 4: 512.0}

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
    1: [(138.1, 318.0), (306.9, 318.0), (222.5, 364.4)],
    2: [(163.0, 306.7), (343.4, 306.7), (253.2, 352.9)],
    3: [(137.0, 294.0), (313.0, 294.0), (225.0, 339.6)],
}
BUMPER_SCALE = {1: 24.8 / 30.0, 2: 25.7 / 31.0, 3: 30.1 / 36.0}   # v0.9: 범퍼 외곽 시각 크기 추가 10% 축소 (물리 r 24.8/25.7/30.1 과 1:1)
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


# ═══════════════════════════════════════════════════════════════════════════
# v2.1.3: 한 번에 재배치 (타깃·범퍼 원본 자리 합산 마스크 → 배경 모델로 채움 → 새 좌표 합성)
#  · Stage 2: 넓어진 마스크(1.95r) + 국소 3차 다항식 채움 → 옛 원형 음영 제거
#  · Stage 3: 전체 4차 다항식 베이스 + 별자리 링(각도별 진폭) 재구성 → 링 선 연속 복원
# ═══════════════════════════════════════════════════════════════════════════
CIRC_V213 = {1: 1.46, 2: 1.95, 3: 1.55}
DOWN_V213 = {1: 1.72, 2: 2.35, 3: 1.82}
RING_CENTER_WORLD = (233.0, 221.0)   # stage3 별자리 동심원 중심 (world, ww 469.19)


def bumper_region_v213(shape, cx, cy, rw, st):
    H, W = shape
    yy, xx = np.mgrid[0:H, 0:W]
    circ = CIRC_V213[st]
    down = DOWN_V213[st]
    rx = (xx - cx) / (circ * rw)
    ry = (yy - cy) / (circ * rw)
    c = (rx * rx + ry * ry) <= 1.0
    d = ((np.abs(xx - cx) <= circ * 0.82 * rw) & (yy >= cy) & (yy <= cy + down * rw))
    return c | d


def _poly_terms(X, Y, deg):
    T = [np.ones_like(X, dtype=np.float64)]
    for d in range(1, deg + 1):
        for k in range(d + 1):
            T.append(X ** (d - k) * Y ** k)
    return np.stack(T, axis=1)


def _feather(maskb, sigma, gain=1.25, erode=1):
    a = cv2.erode(maskb.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=erode).astype(np.float32)
    return np.clip(cv2.GaussianBlur(a, (0, 0), sigma) * gain, 0, 1)


def fill_stage2(a, maskb, x0, y0, u, boundary_src, st, centers, rw):
    """로컬 3차 다항식(주변 고리 픽셀)으로 범퍼/타깃 자리를 채운다 — 옅은 원형 음영 제거."""
    H, W = a.shape[:2]
    inside = np.zeros((H, W), np.uint8)
    cv2.fillPoly(inside, [boundary_src.astype(np.int32)], 1)
    inside = inside.astype(bool)
    lum = a.mean(axis=2)
    valid = inside & (~maskb) & (lum < 95)
    out = a.astype(np.float32).copy()
    holes = [maskb]
    covered = np.zeros((H, W), bool)
    for cx, cy in centers:
        R = 2.3 * rw
        xa, xb = int(max(0, cx - R)), int(min(W, cx + R + 1))
        ya, yb = int(max(0, cy - R)), int(min(H, cy + R + 1))
        yy, xx = np.mgrid[ya:yb, xa:xb]
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        ring = valid[ya:yb, xa:xb] & (d > 1.98 * rw) & (d < 2.35 * rw)
        ry, rx = np.nonzero(ring)
        if len(rx) < 50:
            continue
        X = (rx - (cx - xa)) / R; Y = (ry - (cy - ya)) / R
        A = _poly_terms(X, Y, 3)
        V = a[ya + ry, xa + rx].astype(np.float64)
        coef, _, _, _ = np.linalg.lstsq(A, V, rcond=None)
        res = np.abs(A @ coef - V).max(axis=1)
        keep = res < np.percentile(res, 80)
        coef, _, _, _ = np.linalg.lstsq(A[keep], V[keep], rcond=None)
        hy, hx = np.nonzero(holes[0][ya:yb, xa:xb])
        Xm = (hx - (cx - xa)) / R; Ym = (hy - (cy - ya)) / R
        pred = _poly_terms(Xm, Ym, 3) @ coef
        out[ya + hy, xa + hx] = pred
        covered[ya:yb, xa:xb] |= holes[0][ya:yb, xa:xb]
    # 남은 구멍(타깃 자리) — 연결 요소별 국소 3차 다항식
    rem = (maskb & (~covered)).astype(np.uint8)
    if rem.sum() > 0:
        ncc, lab, stats, _ = cv2.connectedComponentsWithStats(rem, connectivity=8)
        for ci in range(1, ncc):
            xa = int(stats[ci, cv2.CC_STAT_LEFT]); ya = int(stats[ci, cv2.CC_STAT_TOP])
            w_ = int(stats[ci, cv2.CC_STAT_WIDTH]); h_ = int(stats[ci, cv2.CC_STAT_HEIGHT])
            ccx_ = xa + w_ / 2.0; ccy_ = ya + h_ / 2.0
            R = max(w_, h_) * 1.6 + 20
            x0_, x1_ = int(max(0, ccx_ - R)), int(min(W, ccx_ + R + 1))
            y0_, y1_ = int(max(0, ccy_ - R)), int(min(H, ccy_ + R + 1))
            yy, xx = np.mgrid[y0_:y1_, x0_:x1_]
            d = np.sqrt((xx - ccx_) ** 2 + (yy - ccy_) ** 2)
            ring = valid[y0_:y1_, x0_:x1_] & (d > max(w_, h_) * 0.72 + 8) & (d < R * 0.98)
            ry, rx = np.nonzero(ring)
            if len(rx) < 40:
                continue
            X = (rx - (ccx_ - x0_)) / R; Y = (ry - (ccy_ - y0_)) / R
            A = _poly_terms(X, Y, 3)
            V = a[y0_ + ry, x0_ + rx].astype(np.float64)
            coef2, _, _, _ = np.linalg.lstsq(A, V, rcond=None)
            res2 = np.abs(A @ coef2 - V).max(axis=1)
            keep2 = res2 < np.percentile(res2, 80)
            coef2, _, _, _ = np.linalg.lstsq(A[keep2], V[keep2], rcond=None)
            comp = (lab[y0_:y1_, x0_:x1_] == ci)
            hy, hx = np.nonzero(comp)
            Xm = (hx - (ccx_ - x0_)) / R; Ym = (hy - (ccy_ - y0_)) / R
            out[y0_ + hy, x0_ + hx] = _poly_terms(Xm, Ym, 3) @ coef2
    alpha = _feather(maskb, 2.2, 1.3, 1)
    res = a.astype(np.float32) * (1 - alpha[..., None]) + out * alpha[..., None]
    res = np.clip(res, 0, 255).round().astype(np.uint8)
    return res


def fill_stage3(a, maskb, x0, y0, u, boundary_src):
    """전체 4차 다항식 베이스 + 별자리 동심원 링(반지름별 원형 프로파일 · 각도별 진폭) 재구성."""
    H, W = a.shape[:2]
    inside = np.zeros((H, W), np.uint8)
    cv2.fillPoly(inside, [boundary_src.astype(np.int32)], 1)
    inside = inside.astype(bool)
    lum = a.mean(axis=2)
    valid = inside & (~maskb)
    cx, cy = W / 2.0, H / 2.0
    sc = max(W, H) / 2.0
    # 1) 베이스 다항식 (어두운 배경 픽셀만)
    ys, xs = np.nonzero(valid & (lum < 62))
    idx = np.random.RandomState(1).choice(len(xs), min(400000, len(xs)), replace=False)
    A = _poly_terms((xs[idx] - cx) / sc, (ys[idx] - cy) / sc, 4)
    V = a[ys[idx], xs[idx]].astype(np.float64)
    coef, _, _, _ = np.linalg.lstsq(A, V, rcond=None)
    res = np.abs(A @ coef - V).max(axis=1)
    keep = res < np.percentile(res, 70)
    coef, _, _, _ = np.linalg.lstsq(A[keep], V[keep], rcond=None)
    # 2) 링 프로파일 (베이스 잔차)
    ccx = x0 + RING_CENTER_WORLD[0] * u
    ccy = y0 + RING_CENTER_WORLD[1] * u
    ys, xs = np.nonzero(valid)
    i2 = np.random.RandomState(2).choice(len(xs), min(1200000, len(xs)), replace=False)
    ys = ys[i2]; xs = xs[i2]
    ok = a[ys, xs].mean(axis=1) < 175
    ys = ys[ok]; xs = xs[ok]
    base = _poly_terms((xs - cx) / sc, (ys - cy) / sc, 4) @ coef
    resid = a[ys, xs].astype(np.float32) - base.astype(np.float32)
    rw = np.sqrt((xs - ccx) ** 2 + (ys - ccy) ** 2) / u
    ang = np.degrees(np.arctan2(ys - ccy, xs - ccx))
    ring_defs = [(79.5, 0.9, 0.75), (110.0, 1.0, 1.0), (178.5, 1.3, 1.1), (291.7, 1.5, 0.9)]
    AB = 5.0
    nA = int(360 / AB)
    ring_data = []
    for R0, bw, sig in ring_defs:
        sel = np.abs(rw - R0) <= bw
        if sel.sum() < 50:
            ring_data.append(None); continue
        ab = np.floor((ang[sel] + 180) / AB).astype(int) % nA
        Vr = resid[sel]
        amp = np.zeros((nA, 3), np.float32); has = np.zeros(nA, bool)
        for b in range(nA):
            seg = Vr[ab == b]
            if len(seg) >= 6:
                amp[b] = np.median(seg, axis=0); has[b] = True
        if has.sum() < 4:
            ring_data.append(None); continue
        idxs = np.arange(nA)
        for c in range(3):
            amp[:, c] = np.interp(idxs, np.r_[idxs[has] - nA, idxs[has], idxs[has] + nA],
                                  np.r_[amp[has, c], amp[has, c], amp[has, c]])
        ring_data.append((R0, sig, amp))
    # 3) 구멍 채움
    hy, hx = np.nonzero(maskb)
    baseH = np.zeros((len(hx), 3), np.float32)
    for s in range(0, len(hx), 200000):
        baseH[s:s + 200000] = _poly_terms((hx[s:s + 200000] - cx) / sc, (hy[s:s + 200000] - cy) / sc, 4) @ coef
    hr = np.sqrt((hx - ccx) ** 2 + (hy - ccy) ** 2) / u
    hang = np.degrees(np.arctan2(hy - ccy, hx - ccx))
    add = np.zeros((len(hx), 3), np.float32)
    for rd in ring_data:
        if rd is None:
            continue
        R0, sig, amp = rd
        dr = hr - R0
        shape = np.exp(-0.5 * (dr / sig) ** 2)
        if R0 == 79.5:
            offs = np.array([-0.8, -0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8, 1.0])
            vals = np.array([0.21, 0.53, 0.90, 1.0, 1.0, 0.99, 0.99, 0.59, 0.29, 0.0])
            shape = np.interp(dr, offs, vals, left=0.0, right=0.0)
        afrac = ((hang + 180) / AB) - 0.5
        i0 = np.floor(afrac).astype(int) % nA; i1 = (i0 + 1) % nA
        k = afrac - np.floor(afrac)
        Amp = amp[i0] * (1 - k[:, None]) + amp[i1] * k[:, None]
        add += Amp * shape[:, None]
    out = a.astype(np.float32).copy()
    out[hy, hx] = np.clip(baseH + add, 0, 255)
    alpha = _feather(maskb, 1.8, 1.25, 1)
    res = a.astype(np.float32) * (1 - alpha[..., None]) + out * alpha[..., None]
    return np.clip(res, 0, 255).round().astype(np.uint8)


def relayout_stage(a, st, u, crop_x0, crop_y0, log, boundary_src):
    """v2.1.3: 타깃·범퍼를 새 좌표(중간 높이)로 한 번에 재배치."""
    H, W = a.shape[:2]
    a0 = a.copy()
    # 타깃 마스크/패치 원본에서 추출
    tmasks = [sprite_mask_from_bbox(a0, bb) for bb in TGT_SRC_BBOX[st]]
    full = np.zeros((H, W), np.uint8)
    for (X0, Y0, m) in tmasks:
        mm = np.zeros((H, W), np.uint8)
        mm[Y0:Y0 + m.shape[0], X0:X0 + m.shape[1]] = cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=3)
        full |= mm
    rw = BUMPER_R[st] * u
    centers = [(crop_x0 + p[0] * u, crop_y0 + p[1] * u) for p in BUMPER_OLD[st]]
    masks = [bumper_region_v213((H, W), cx, cy, rw, st) for cx, cy in centers]
    for m in masks:
        full |= cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
    hole = full.astype(bool)
    # 1) 배경 채움
    if st == 1:
        bg = push_pull_fill(a0, hole)
        bg = sprinkle_stars(bg, hole, 7000 + st * 31, 2200)
        bg = sprinkle_stars(bg, hole, 9000 + st * 17, 1600)
    elif st == 2:
        bg = fill_stage2(a0, hole, crop_x0, crop_y0, u, boundary_src, st, centers, rw)
        bg = sprinkle_stars(bg, hole, 7000 + st * 31, 1500)
        bg = sprinkle_stars(bg, hole, 9000 + st * 17, 1000)
    else:
        bg = fill_stage3(a0, hole, crop_x0, crop_y0, u, boundary_src)
        bg = sprinkle_stars(bg, hole, 7000 + st * 31, 3200)
        bg = sprinkle_stars(bg, hole, 9000 + st * 17, 2000)
    # 2) 타깃을 새 좌표로 합성
    out = bg.astype(np.float32).copy()
    tinfo = []
    for i, bb in enumerate(TGT_SRC_BBOX[st]):
        X0, Y0, mask = tmasks[i]
        ys, xs = np.nonzero(mask)
        cur_cx = X0 + (xs.min() + xs.max()) / 2.0
        cur_cy = Y0 + (ys.min() + ys.max()) / 2.0
        new_cx = crop_x0 + TARGET_NEW_X[st][i] * u
        new_cy = crop_y0 + TARGET_NEW_Y[st] * u
        dx = int(round(new_cx - cur_cx)); dy = int(round(new_cy - cur_cy))
        X1 = X0 + dx; Y1 = Y0 + dy
        ph, pw = mask.shape
        tx0, tx1 = max(0, X1), min(W, X1 + pw); ty0, ty1 = max(0, Y1), min(H, Y1 + ph)
        sx0_, sx1_ = tx0 - X1, tx1 - X1; sy0_, sy1_ = ty0 - Y1, ty1 - Y1
        if tx1 > tx0 and ty1 > ty0:
            al = mask[sy0_:sy1_, sx0_:sx1_].astype(np.float32)[..., None]
            src = a0[Y0 + sy0_:Y0 + sy1_, X0 + sx0_:X0 + sx1_].astype(np.float32)
            out[ty0:ty1, tx0:tx1] = out[ty0:ty1, tx0:tx1] * (1 - al) + src * al
        tinfo.append({'i': i, 'new_world': [TARGET_NEW_X[st][i], TARGET_NEW_Y[st]], 'shift_src': [dx, dy]})
    # 3) 범퍼: delta = 원본 − 배경 → 새 좌표에 더하기 (v2.1.4: 중심 기준 0.92배로 미세 축소)
    delta = a0.astype(np.float32) - bg.astype(np.float32)
    binfo = []
    for i in range(3):
        cx, cy = centers[i]
        nx = crop_x0 + BUMPER_NEW[st][i][0] * u
        ny = crop_y0 + BUMPER_NEW[st][i][1] * u
        alpha = cv2.GaussianBlur(masks[i].astype(np.float32), (0, 0), 5.0)
        alpha = np.clip(alpha * 1.12, 0, 1)
        sig = delta * alpha[..., None]
        ys, xs = np.nonzero(alpha > 0.004)
        R = int(np.ceil(max(cx - xs.min(), xs.max() - cx, cy - ys.min(), ys.max() - cy))) + 3
        ix, iy = int(round(cx)), int(round(cy))
        xa, xb = max(0, ix - R), min(W, ix + R + 1)
        ya, yb = max(0, iy - R), min(H, iy + R + 1)
        patch = sig[ya:yb, xa:xb]
        k = BUMPER_SCALE[st]
        new_w = max(1, int(round(patch.shape[1] * k))); new_h = max(1, int(round(patch.shape[0] * k)))
        patch_s = cv2.resize(patch, (new_w, new_h), interpolation=cv2.INTER_AREA)
        jx = int(round(nx)) - new_w // 2; jy = int(round(ny)) - new_h // 2
        tx0, tx1 = max(0, jx), min(W, jx + new_w); ty0, ty1 = max(0, jy), min(H, jy + new_h)
        if tx1 > tx0 and ty1 > ty0:
            ps = patch_s[ty0 - jy:ty1 - jy, tx0 - jx:tx1 - jx]
            out[ty0:ty1, tx0:tx1] = out[ty0:ty1, tx0:tx1] + ps
        binfo.append({'i': i, 'old_world': BUMPER_OLD[st][i], 'new_world': BUMPER_NEW[st][i],
                      'scale': k,
                      'shift_world': [round(BUMPER_NEW[st][i][0] - BUMPER_OLD[st][i][0], 2), round(BUMPER_NEW[st][i][1] - BUMPER_OLD[st][i][1], 2)]})
    res = np.clip(out, 0, 255).round().astype(np.uint8)
    log.append({'stage': st, 'targets': tinfo, 'bumpers': binfo})
    return res


# ═══════════════════════════════════════════════════════════════════════════
# v0.9 Stage 1 스킬샷 구멍 — 안쪽 아치 꼭대기 상시 개방
#   · 물리: physics.js cutArchSkillshotHole() 이 아치 경계를 x = cx ± 18 (36 world) 에서 자른다.
#   · 배경: 같은 자리(월드 y 41~67)의 아치 밴드(상단 립 + 갈색 옆면 + 아래 그림자)를 지우고
#     위(밴드 위 배경)·아래(밴드 아래 배경)를 세로 보간한 밤하늘 톤으로 채운다.
# ═══════════════════════════════════════════════════════════════════════════
ARCH_HOLE_CX = 237.0618     # worldW/2 (stage1 worldW 474.1236)
ARCH_HOLE_W = 36.0          # = physics.js ARCH_HOLE_W (공 지름 20의 1.8배)
ARCH_HOLE_Y0, ARCH_HOLE_Y1 = 41.0, 67.0

def cut_arch_hole(a, crop_x0, crop_y0, u):
    A = a.astype(np.float32).copy()
    H, W = A.shape[:2]
    xL = crop_x0 + (ARCH_HOLE_CX - ARCH_HOLE_W / 2.0) * u
    xR = crop_x0 + (ARCH_HOLE_CX + ARCH_HOLE_W / 2.0) * u
    ix0, ix1 = int(round(xL)), int(round(xR))
    iy0, iy1 = int(round(crop_y0 + ARCH_HOLE_Y0 * u)), int(round(crop_y0 + ARCH_HOLE_Y1 * u))
    w = ix1 - ix0 + 1; h = iy1 - iy0 + 1
    # 위/아래 순수 배경 참조 (밴드 밖): 위 30~40 world, 아래 68~78 world
    top = np.median(A[int(crop_y0 + 30 * u):int(crop_y0 + 40 * u), ix0:ix1 + 1], axis=0)
    bot = np.median(A[int(crop_y0 + 68 * u):int(crop_y0 + 78 * u), ix0:ix1 + 1], axis=0)
    ker = np.ones(13, np.float32) / 13.0
    for c in range(3):
        top[:, c] = np.convolve(np.pad(top[:, c], 6, mode='edge'), ker, mode='valid')
        bot[:, c] = np.convolve(np.pad(bot[:, c], 6, mode='edge'), ker, mode='valid')
    rng = np.random.default_rng(20270109)
    ty = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    fill = top[None, :, :] * (1 - ty) + bot[None, :, :] * ty
    fill = fill + rng.normal(0, 1.0, size=(h, w, 1)).astype(np.float32)
    # 문턱 근처(위 10 world: 41~51)에 아주 옅은 아래 그림자 톤을 섞어 밴드가 있던 깊이감만 남긴다
    sh = np.clip(1.0 - (np.arange(h, dtype=np.float32)[:, None] / (h * 1.0)), 0, 1) ** 2 * 0.35
    fill = fill * (1 - sh[..., None]) + np.array([12.0, 20.0, 32.0], np.float32)[None, None, :] * sh[..., None]
    # 경계 페더 2px(좌우·상하) — 밴드 절단면을 부드럽게
    wx = np.minimum(np.arange(w), np.arange(w)[::-1]).astype(np.float32)
    wy = np.minimum(np.arange(h), np.arange(h)[::-1]).astype(np.float32)
    wa = np.clip(wx / 2.0, 0, 1)[None, :] * np.clip(wy / 2.0, 0, 1)[:, None]
    A[iy0:iy1 + 1, ix0:ix1 + 1] = A[iy0:iy1 + 1, ix0:ix1 + 1] * (1 - wa[..., None]) + np.clip(fill, 0, 255) * wa[..., None]
    info = {'hole_world_x': [round(ARCH_HOLE_CX - ARCH_HOLE_W / 2, 2), round(ARCH_HOLE_CX + ARCH_HOLE_W / 2, 2)],
            'hole_world_y': [ARCH_HOLE_Y0, ARCH_HOLE_Y1], 'src_px_box': [ix0, iy0, ix1, iy1], 'width_world': ARCH_HOLE_W}
    return np.clip(A, 0, 255).round().astype(np.uint8), info


def main():
    only = [int(x) for x in sys.argv[1:]] if len(sys.argv) > 1 else list(STAGES) + [4]
    rpath = WORK + 'prep_bg_v09_report.json'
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
        bj = json.load(open('/workspace/tmp/starfall-v213/work/boundary_v213.json'))
        boundary_src = np.array([[x0 + p[0] * u, y0 + p[1] * u] for p in bj[str(st)]], np.float32)
        a = relayout_stage(a, st, u, x0, y0, report['moves'], boundary_src)
        if st == 1:
            a = move_save_badge_stage1(a, x0, y0, u, report['moves'])
            a, hole_info = cut_arch_hole(a, x0, y0, u)
            report['moves'].append({'stage': 1, 'arch_hole': hole_info})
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
