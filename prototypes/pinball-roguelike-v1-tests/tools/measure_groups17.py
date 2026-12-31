#!/usr/bin/env python3
"""교정된 HD 미니루프 시트에서 17칸 전부의 (트리거 그룹 / 화살표 / 이펙트 그룹) bbox 자동 검출."""
from PIL import Image
import numpy as np, json
from scipy import ndimage as ndi
SP = '/workspace/tmp/starfall-v3-preview/sprites'
IM = Image.open('/workspace/mini-apps/pinball-roguelike/starfall-miniloop17.png').convert('RGB')
CELL = json.load(open(f'{SP}/meta_miniloop_hd.json'))

def detect(cid):
    x, y, w, h = CELL[cid]['cell2x']
    c = np.array(IM.crop((x, y, x + w, y + h))).astype(int)
    q = (c // 8).reshape(-1, 3)
    vals, counts = np.unique(q, axis=0, return_counts=True)
    mode = vals[np.argmax(counts)] * 8 + 4
    diff = np.abs(c - mode).max(2)
    fg = diff > 46
    # 셀 테두리(프레임) 영역 제거: 행/열 프로파일에서 '거의 가득 찬' 라인은 테두리
    lbl, n = ndi.label(fg, structure=np.ones((3, 3)))
    comps = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lbl == i)
        bw, bh = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
        if len(xs) < 6: continue
        if bw > 0.55 * w: continue
        if xs.min() <= 3 or xs.max() >= w - 4 or ys.min() <= 3 or ys.max() >= h - 4: continue
        comps.append((int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max()), int(len(xs))))
    comps.sort()
    clusters = []
    for x0, x1, y0, y1, a in comps:
        if clusters and x0 <= clusters[-1]['x1'] + 6:
            cl = clusters[-1]; cl['x1'] = max(cl['x1'], x1); cl['y0'] = min(cl['y0'], y0); cl['y1'] = max(cl['y1'], y1); cl['parts'] += 1
        else:
            clusters.append({'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1, 'parts': 1})
    return {'cell': [x, y, w, h], 'bg': [int(v) for v in mode], 'clusters': clusters}

if __name__ == '__main__':
    out = {}
    for cid in CELL:
        d = detect(cid)
        out[cid] = d
        print(cid, d['cell'][2:], [(k['x0'], k['x1'], k['y0'], k['y1']) for k in d['clusters']])
    json.dump(out, open('/workspace/tmp/starfall-v4/miniloop_groups17.json', 'w'), indent=1)
