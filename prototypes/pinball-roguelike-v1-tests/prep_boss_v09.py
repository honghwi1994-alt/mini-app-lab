# -*- coding: utf-8 -*-
"""STARFALL GARDEN v0.9 — bg_boss 재출력 (v2.1.8 원본 복원본 기반)
 · 기준: tmp/starfall-v218/work/bg_boss_orig_v218.png (756×1344 · v2.1.8 하단 복원·플리퍼 제거·다이아 제거 완료 상태)
 · v0.9 변경:
   1) 타겟 1·2·3 (연꽃 + 번호 인장) 을 물리 v0.9 좌표 [146.7, 224.7, 302.7] world 로 이동
      (v2.1.8 배경에는 타겟이 소스 원래 자리 173.8/224.7/275.3 world 에 박혀 있어 물리와 어긋나 있었다 → 함께 교정)
   2) 범퍼 A·B·C 스프라이트를 중심 기준 0.9배 축소 (물리 r 30→27 과 1:1)
 · 출력: tmp/starfall-v09/work/bgout/bg_boss.webp (675×1200 WebP q89) + report json
"""
import os, json
import numpy as np
from PIL import Image
import cv2

SRC_ORIG = '/workspace/tmp/starfall-v218/work/bg_boss_orig_v218.png'
OUT = '/workspace/tmp/starfall-v09/work/bgout/'
WORK = '/workspace/tmp/starfall-v09/work/prep/'
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

U4 = 1344 / 800.0                 # src px / world (756×1344, world 450×800)
BOSS_WW = 450.0
TARGET_NEW_X = [146.7, 224.7, 302.7]
TARGET_NEW_Y = 512.0
TGT_BBOX = [(253, 331, 822, 917), (339, 416, 822, 917), (425, 502, 822, 917)]
BUMPER_CENTERS = [(144.3375, 377.3), (304.5375, 377.7), (224.6625, 427.3)]   # world (physics v0.9)
BUMPER_R = 30.0                   # v2.1.8 물리 r (배경 아트 기준)
BUMPER_SCALE = 0.9                # v0.9: 30 → 27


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


def _terms(X, Y, deg):
    T = [np.ones_like(X, dtype=np.float64)]
    for d in range(1, deg + 1):
        for j in range(d + 1):
            T.append((X ** (d - j)) * (Y ** j))
    return np.stack(T, axis=-1)


def poly_bg_fill(img, hole_union, seed=7, ring_dilate=26, deg=2, noise_sd=0.9):
    """hole_union(불리언) 자리를 주변 고리 픽셀의 2차 다항식 배경면으로 채운다(별·먼지 제외 로버스트 2회 피팅).
       반환: (filled uint8, bg_est float32 — hole 밖은 img 그대로)"""
    H, W = img.shape[:2]
    ys, xs = np.nonzero(hole_union)
    y0, y1 = max(0, ys.min() - ring_dilate - 6), min(H, ys.max() + ring_dilate + 7)
    x0, x1 = max(0, xs.min() - ring_dilate - 6), min(W, xs.max() + ring_dilate + 7)
    hs = hole_union[y0:y1, x0:x1]
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ring_dilate * 2 + 1, ring_dilate * 2 + 1))
    ring = cv2.dilate(hs.astype(np.uint8), k).astype(bool) & ~hs
    yy, xx = np.mgrid[y0:y1, x0:x1]
    X = (xx - xx.mean()) / max(1.0, (x1 - x0) / 2.0)
    Y = (yy - yy.mean()) / max(1.0, (y1 - y0) / 2.0)
    T = _terms(X, Y, deg)
    out = img.astype(np.float32).copy()
    bg = img.astype(np.float32).copy()
    rng = np.random.default_rng(seed)
    for c in range(3):
        tr = T[ring]; vr = img[y0:y1, x0:x1, c][ring].astype(np.float64)
        coef, *_ = np.linalg.lstsq(tr, vr, rcond=None)
        err = np.abs(vr - tr @ coef)
        keep = err <= np.percentile(err, 80)
        coef, *_ = np.linalg.lstsq(tr[keep], vr[keep], rcond=None)
        pred = (T @ coef).astype(np.float32)
        bg[y0:y1, x0:x1, c][hs] = pred[hs]
        out[y0:y1, x0:x1, c][hs] = pred[hs] + rng.normal(0, noise_sd, size=int(hs.sum())).astype(np.float32)
    return np.clip(out, 0, 255).round().astype(np.uint8), bg


def move_targets(a, log):
    a = a.copy(); H, W = a.shape[:2]
    a0 = a.copy()
    masks = [sprite_mask_from_bbox(a0, bb) for bb in TGT_BBOX]
    # 1) 세 타겟 자리를 한 번에: 배경면(2차 다항식)으로 채움
    union = np.zeros((H, W), bool)
    for i, (X0, Y0, mask) in enumerate(masks):
        m8 = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=3).astype(bool)
        union[Y0:Y0 + m8.shape[0], X0:X0 + m8.shape[1]] |= m8
    a, _bg = poly_bg_fill(a0, union, seed=11, ring_dilate=26, deg=2, noise_sd=0.9)
    info = []
    for i, bb in enumerate(TGT_BBOX):
        X0, Y0, mask = masks[i]
        ys, xs = np.nonzero(mask)
        cur_cx = X0 + (xs.min() + xs.max()) / 2.0
        cur_cy = Y0 + (ys.min() + ys.max()) / 2.0
        new_cx = TARGET_NEW_X[i] * U4
        new_cy = TARGET_NEW_Y * U4
        dx = new_cx - cur_cx
        dy = 0.0                       # 보스 타겟 y 는 그대로(512)
        # 스프라이트 패치 (알파 = 마스크 0.8px 가우시안 페더)
        patch = np.zeros((mask.shape[0], mask.shape[1], 4), np.uint8)
        patch[..., :3] = a0[Y0:Y0 + mask.shape[0], X0:X0 + mask.shape[1]]
        al0 = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.8)
        al0 = np.clip(al0 * 1.25, 0, 1)
        patch[..., 3] = (al0 * 255).astype(np.uint8)
        nx, ny = int(round(dx)), int(round(dy))
        X1, Y1 = X0 + nx, Y0 + ny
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
                     'dx_src': nx, 'cur_world_x': round((cur_cx) / U4, 2), 'new_world_x': TARGET_NEW_X[i],
                     'shift_world': round(dx / U4, 2)})
    log.append({'boss_targets': info})
    return a


def shrink_bumpers(a, log):
    """v215 relayout 의 범퍼 delta 기법: 원본 자리 inpaint → delta*feather 를 0.9배로 줄여 같은 중심에 합성."""
    a0 = a.copy(); a = a.copy(); H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    masks = []
    rw = BUMPER_R * U4
    for (wx, wy) in BUMPER_CENTERS:
        cx, cy = wx * U4, wy * U4
        rx = (xx - cx) / (1.22 * rw); ry = (yy - cy) / (1.22 * rw)
        c = (rx * rx + ry * ry) <= 1.0
        d = ((np.abs(xx - cx) <= 0.86 * rw) & (yy >= cy - 4) & (yy <= cy + 1.66 * rw))
        m = c | d
        m = cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2).astype(bool)
        masks.append(m)
    # 1) 세 범퍼 자리 각각: 주변 고리 픽셀의 2차 다항식 배경면으로 채움 (다른 범퍼 마스크는 제외)
    bg = a0.astype(np.float32).copy()
    allhole = np.zeros((H, W), bool)
    for m in masks: allhole |= m
    for i, m in enumerate(masks):
        # 다른 범퍼들이 만든 구멍은 고리 표본에서 제외하기 위해: 이번 마스크 + 링 반경만큼 떨어진 곳 중 다른 마스크는 제외
        mi = m.copy()
        filled_i, bgi = poly_bg_fill(a0, mi, seed=21 + i, ring_dilate=24, deg=2, noise_sd=0.8)
        sel = m
        bg[sel] = bgi[sel]
    delta = a0.astype(np.float32) - bg
    out = bg.copy()
    info = []
    for i, (wx, wy) in enumerate(BUMPER_CENTERS):
        cx, cy = wx * U4, wy * U4
        m = masks[i]
        alpha = cv2.GaussianBlur(cv2.erode(m.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(np.float32), (0, 0), 2.2)
        alpha = np.clip(alpha * 1.15, 0, 1)
        sig = delta * alpha[..., None]
        ys, xs = np.nonzero(alpha > 0.004)
        R = int(np.ceil(max(cx - xs.min(), xs.max() - cx, cy - ys.min(), ys.max() - cy))) + 3
        ix, iy = int(round(cx)), int(round(cy))
        xa, xb = max(0, ix - R), min(W, ix + R + 1)
        ya, yb = max(0, iy - R), min(H, iy + R + 1)
        patch = sig[ya:yb, xa:xb]
        k = BUMPER_SCALE
        nw = max(1, int(round(patch.shape[1] * k))); nh = max(1, int(round(patch.shape[0] * k)))
        ps = cv2.resize(patch, (nw, nh), interpolation=cv2.INTER_AREA)
        # 원 중심(ix,iy) 이 새 패치에서도 같은 상대 위치에 오도록 배치
        offx = ix - xa; offy = iy - ya
        jx = int(round(ix - offx * k)); jy = int(round(iy - offy * k))
        tx0, tx1 = max(0, jx), min(W, jx + nw); ty0, ty1 = max(0, jy), min(H, jy + nh)
        if tx1 > tx0 and ty1 > ty0:
            psc = ps[ty0 - jy:ty1 - jy, tx0 - jx:tx1 - jx]
            out[ty0:ty1, tx0:tx1] = out[ty0:ty1, tx0:tx1] + psc
        info.append({'i': i, 'center_world': [wx, wy], 'center_px': [round(cx, 1), round(cy, 1)], 'scale': k,
                     'r_world': [BUMPER_R, BUMPER_R * k]})
    log.append({'boss_bumpers': info})
    return np.clip(out, 0, 255).round().astype(np.uint8)


def main():
    im = Image.open(SRC_ORIG).convert('RGB')
    a = np.asarray(im).astype(np.uint8).copy()
    assert a.shape[:2] == (1344, 756), a.shape
    log = []
    a = move_targets(a, log)
    a = shrink_bumpers(a, log)
    Image.fromarray(a).save(WORK + 'bg_boss_orig_v09.png')
    out = Image.fromarray(a).resize((675, 1200), Image.LANCZOS)
    p = OUT + 'bg_boss.webp'
    out.save(p, 'WEBP', quality=89, method=6)
    rep = {'stages': {4: {'src_size': [756, 1344], 'out_size': [675, 1200], 'webp_kb': round(os.path.getsize(p) / 1024.0, 1)}}, 'moves': log}
    json.dump(rep, open(WORK + 'prep_boss_v09_report.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(rep, ensure_ascii=False)[:1500])


if __name__ == '__main__':
    main()
