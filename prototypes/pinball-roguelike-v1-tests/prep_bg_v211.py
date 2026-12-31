# -*- coding: utf-8 -*-
"""STARFALL GARDEN v2.1.1 — 배경 원본 비율 복원(진짜 crop 비율), 타겟 스프라이트 이동, SAVE 배지 이동, 보스 정지 플리퍼 제거.
- 소스: downloads/starfall-kit/{stage1.png.png, stage2.png, stage3.png, boss-battle.png}
- v1.9/v2.0 파이프라인(prep_bg.py / prep_boss.py)의 클린 단계(워터마크 제거·플리퍼 날 제거)를 1512/756 원본 좌표에서 그대로 재사용.
- 변경점(v2.1.1):
  1) 리샘플을 600x1200(0.5) 강제 → crop 원본 비율 그대로(높이 1200, 폭 = round(1200*crop_w/crop_h)).
  2) 타겟(1·2·3, 보스 포함) 스프라이트를 새 x 월드 좌표로 이동(원본 자리 inpaint).
  3) stage1 SAVE! 배지 원본 위치에서 떼어 내부 여백으로 0.8배 이동(v2.1과 같은 처리, 원본 좌표 기준).
  4) boss-battle.png 박힌 정지 플리퍼 제거(v2.1과 같은 처리, 원본 좌표 기준).
- 출력: mini-apps/pinball-roguelike/bg_stage{1,2,3}.webp, bg_boss.webp + report json
"""
import os, sys, json
import numpy as np
from PIL import Image
import cv2

SRC = '/workspace/downloads/starfall-kit/'
OUT = '/workspace/mini-apps/pinball-roguelike/'
WORK = '/workspace/tmp/starfall-v211/work/'
os.makedirs(WORK, exist_ok=True)

K = 1512.0 / 1152.0
STAGES = (1, 2, 3)

# v1.9/v2.0 prep_bg.py 상수 (1152 좌표계) — 1512 로 K 배
SRC_FILE = {1: ('stage1.png.png', 123), 2: ('stage2.png', 220), 3: ('stage3.png', 166)}
WALL = {1: (45.0, 1106.0), 2: (37.5, 1114.5), 3: (63.5, 1090.0)}
BLADES = {
    1: [(328, 1860, 468, 1946), (595, 1860, 736, 1946)],
    2: [(387, 1874, 515, 1949), (636, 1874, 765, 1946)],
    3: [(339, 1838, 471, 1919), (601, 1838, 733, 1918)],
}
WM_BOX = {1: (1905, 2010, 1005, 1125), 2: (1928, 1994, 1022, 1114), 3: (1905, 2010, 1005, 1125)}


def crop_window(st):
    """1512 원본 좌표의 crop 창 (prep_bg.py resample_window 와 동일)."""
    wl, wr = WALL[st]
    sx_scale = 372.0 / (wr - wl)              # world(400 기준) / src(1152) px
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
# 원본(1512)에서 측정한 각 타겟 스프라이트 bbox (v2.1.1 실측) — [x0,x1,y0,y1]
TGT_SRC_BBOX = {
    1: [(495, 612, 1703, 1858), (651, 768, 1703, 1858), (807, 924, 1703, 1858)],
    2: [(480, 640, 1747, 1936), (676, 836, 1752, 1938), (872, 1031, 1747, 1938)],
    3: [(400, 619, 1660, 1874), (617, 836, 1660, 1874), (834, 1053, 1660, 1874)],
    4: [(253, 331, 822, 917), (339, 416, 822, 917), (425, 502, 822, 917)],
}
# 새 타겟 중심 x (v2.1.1 월드 좌표 — 확정값; physics.js TARGETS_NEW_X 와 동일하게 유지)
TARGET_NEW_X = {
    1: [164.5, 222.5, 280.5],
    2: [177.0, 253.0, 329.0],
    3: [135.0, 225.0, 315.0],
    4: [154.7, 224.7, 294.7],
}


def sprite_mask_from_bbox(a, bbox, pad=3):
    """bbox 안에서 로컬 배경(테두리 링 메디안)과 다른 픽셀 = 스프라이트로 판정."""
    x0, x1, y0, y1 = bbox
    X0, X1 = max(0, x0 - pad), min(a.shape[1], x1 + pad + 1)
    Y0, Y1 = max(0, y0 - pad), min(a.shape[0], y1 + pad + 1)
    sub = a[Y0:Y1, X0:X1].astype(np.float32)
    ring = np.concatenate([sub[0], sub[-1], sub[:, 0], sub[:, -1]], axis=0)
    bgc = np.median(ring, axis=0)
    dist = np.sqrt(((sub - bgc) ** 2).sum(axis=2))
    m = dist > 26
    m8 = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # 작은 잡티 제거: 연결 컴포넌트 중 스프라이트(가장 큰 것 + 12% 이상 크기)만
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
    # 배경 호(arc)·별 조각 제거: 밝은 코어(스프라이트 본체) 6px 이내 픽셀만 남긴다
    core = (dist > 70).astype(np.uint8)
    core = cv2.dilate(core, np.ones((5, 5), np.uint8), iterations=2)
    keep = keep & core
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # 내부 구멍 채우기(어두운 외곽선 내부)
    ff = keep.copy()
    h, w = ff.shape
    mask2 = np.zeros((h + 2, w + 2), np.uint8)
    inv = (1 - ff).astype(np.uint8)
    cv2.floodFill(inv, mask2, (0, 0), 0)
    filled = keep | inv
    return X0, Y0, filled.astype(bool)



def mirror_fill(a, mask, blocked=None):
    """구멍(mask)을 같은 행 좌우의 '유효 배경'(blocked 아님)을 거울 반사해 채운다 — 별·성운·호 텍스처 보존 (stage3)."""
    out = a.copy()
    H, W = mask.shape
    blk = mask.copy() if blocked is None else (mask | blocked)
    for y in range(H):
        row = mask[y]; brow = blk[y]
        x = 0
        while x < W:
            if not row[x]:
                x += 1
                continue
            l = x
            while x < W and row[x]:
                x += 1
            r = x - 1
            w = r - l + 1
            # 좌/우 유효 배경 런 길이
            lw = 0
            while l - 1 - lw >= 0 and not brow[l - 1 - lw]:
                lw += 1
            rw = 0
            while r + 1 + rw < W and not brow[r + 1 + rw]:
                rw += 1
            for i in range(w):
                xx = l + i
                if lw >= w:
                    out[y, xx] = a[y, l - 1 - i]
                elif rw >= w:
                    out[y, xx] = a[y, r + 1 + (w - 1 - i)]
                elif i < lw:
                    out[y, xx] = a[y, l - 1 - i]
                elif (w - 1 - i) < rw:
                    out[y, xx] = a[y, r + 1 + (w - 1 - i)]
                elif lw > 0:
                    out[y, xx] = a[y, l - 1 - (i % lw)]
                elif rw > 0:
                    out[y, xx] = a[y, r + 1 + ((w - 1 - i) % rw)]
    return out


def move_targets(a, st, u, crop_x0, log):
    """타겟 스프라이트를 새 월드 x 로 이동. a: 원본 배열(수정). u: src px / world unit."""
    a = a.copy()
    H, W = a.shape[:2]
    info = []
    # 다른 타겟 스프라이트 픽셀은 거울 소스로 쓰지 않는다(반사 복제 방지)
    all_masks = [sprite_mask_from_bbox(a, bb) for bb in TGT_SRC_BBOX[st]]
    blocked_all = np.zeros((H, W), bool)
    for (X0m, Y0m, mm) in all_masks:
        blocked_all[Y0m:Y0m + mm.shape[0], X0m:X0m + mm.shape[1]] |= mm
    for i, bb in enumerate(TGT_SRC_BBOX[st]):
        x0, x1, y0, y1 = bb
        X0, Y0, mask = all_masks[i]
        cur_cx = (X0 + (x0 - X0) + X0 + (x1 - X0)) / 2.0 if False else (x0 + x1) / 2.0
        # 실제 마스크 무게중심이 아니라 bbox 중심을 그림 기준으로 유지? → 마스크 bbox 중심 사용
        ys, xs = np.nonzero(mask)
        cur_cx = X0 + (xs.min() + xs.max()) / 2.0
        new_cx = crop_x0 + TARGET_NEW_X[st][i] * u
        dx = new_cx - cur_cx
        # 1) 스프라이트 RGBA 패치
        patch = np.zeros((mask.shape[0], mask.shape[1], 4), np.uint8)
        patch[..., :3] = a[Y0:Y0 + mask.shape[0], X0:X0 + mask.shape[1]]
        patch[..., 3] = mask.astype(np.uint8) * 255
        # 2) 원본 자리 inpaint (마스크 2px 확장)
        mask8 = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
        full = np.zeros((H, W), bool)
        full[Y0:Y0 + mask8.shape[0], X0:X0 + mask8.shape[1]] = mask8.astype(bool)
        a = cv2.inpaint(a, full.astype(np.uint8), 4, cv2.INPAINT_TELEA)
        # 3) 새 위치에 붙이기 (y 그대로, x만 dx 이동; 화면 밖이면 클립)
        nx = int(round(dx))
        X1 = X0 + nx
        tx0, tx1 = max(0, X1), min(W, X1 + patch.shape[1])
        sx0_, sx1_ = tx0 - X1, tx1 - X1
        if tx1 > tx0:
            pa = patch[:, sx0_:sx1_]
            al = pa[..., 3:4].astype(np.float32) / 255.0
            dst = a[Y0:Y0 + al.shape[0], tx0:tx1].astype(np.float32)
            a[Y0:Y0 + al.shape[0], tx0:tx1] = (dst * (1 - al) + pa[..., :3].astype(np.float32) * al).round().astype(np.uint8)
        info.append({'i': i, 'cur_cx_src': round(float(cur_cx), 1), 'new_cx_src': round(float(new_cx), 1),
                     'dx_src': nx, 'cur_world': round((cur_cx - crop_x0) / u, 2),
                     'new_world': round(TARGET_NEW_X[st][i], 2), 'patch_w': int(xs.max() - xs.min() + 1),
                     'patch_h': int(ys.max() - ys.min() + 1)})
    log.append({'stage': st, 'targets': info})
    return a


def move_save_badge_stage1(a, crop_x0, crop_y0, u, log):
    """stage1 SAVE! 배지: 원본에서 떼어 내부 여백(world x 29.4→*SX, y 698.9)으로 0.8배 이동."""
    A = a.copy(); H, W = A.shape[:2]
    # 배지 대략 영역: world old x 18..52, y 672..728 → src
    # 원본 crop 기준 world old -> src: src = crop_x0 + old*1.18531? no: src = crop_x0 + old_x*(crop_w/400)
    ow = (crop_x0 + 18 * (1 / (1 / 1)))  # placeholder
    # 직접 px: stage1 crop_x0=6.65, src/world_old = crop_w/400 ≈ 3.7435 ; crop_y0=161.44, src/world_old=3.1582
    sx_old = u * 1.1853093   # src px per old world unit (x)
    sy = u                     # src px per world y unit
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
    # 원본 자리 inpaint
    full = np.zeros((H, W), np.uint8)
    mfull = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
    full[Y0:Y0 + mfull.shape[0], X0:X0 + mfull.shape[1]] = mfull
    A = cv2.inpaint(A, full, 4, cv2.INPAINT_TELEA)
    # 새 위치: world new (kickback moonX=29.4*SX, moonY=698.9). v2.1 은 600px 공간에서 0.8배 후 중심 정렬.
    #   v2.1: bg600 tight bbox 중심 (43.95,1048.05) → old world (29.3, 698.7). 새 월드 x = 29.3*1.18531.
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
    """v2.1 boss 정지 플리퍼 제거(box 안 밝은 픽셀 → 세로 보간). 좌표는 old world."""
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
    """box(src 좌표) 그대로 잘라 out_h 높이, 폭 = round(out_h * crop_w/crop_h) 로 LANCZOS 리샘플."""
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
    report = {'stages': {}, 'target_moves': []}
    for st in STAGES:
        fn, y0_1152 = SRC_FILE[st]
        im = Image.open(SRC + fn).convert('RGB')
        a = np.asarray(im).astype(np.uint8).copy()
        a, wi = remove_watermark(a, st)
        a, br = remove_blades(a, st)
        x0, y0, x1, y1 = crop_window(st)
        cw, ch = x1 - x0, y1 - y0
        ratio = cw / ch
        u = ch / 800.0                       # src px / world unit (uniform)
        a = move_targets(a, st, u, x0, report['target_moves'])
        if st == 1:
            a = move_save_badge_stage1(a, x0, y0, u, report['target_moves'])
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

    # ── boss ─────────────────────────────────────────────────────────────
    bsrc = Image.open(SRC + 'boss-battle.png').convert('RGB')
    b = np.asarray(bsrc).astype(np.uint8).copy()
    b = fill_strip(b, 0, 200, 204, 11)
    b = fill_strip(b, 1212, b.shape[0], 1210, 17)
    # 정지 플리퍼 제거: old world box × (756/400, 1344/800)
    b, n1 = erase_bright_box(b, 121, 191, 644, 718, 756 / 400.0, 1344 / 800.0)
    b, n2 = erase_bright_box(b, 207, 277, 644, 718, 756 / 400.0, 1344 / 800.0)
    u4 = 1344 / 800.0
    b = move_targets(b, 4, u4, 0.0, report['target_moves'])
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
    json.dump(report, open(WORK + 'prep_bg_v211_report.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(report['target_moves'], ensure_ascii=False, indent=1)[:4000])


if __name__ == '__main__':
    main()
