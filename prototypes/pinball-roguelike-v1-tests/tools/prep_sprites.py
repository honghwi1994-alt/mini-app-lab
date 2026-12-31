#!/usr/bin/env python3
"""ref1/ref3 투명 PNG 11종 → 390px 레티나(@dpr1.5, world≈1.32 canvas px) 2× 오버샘플로 LANCZOS 리샘플 후
   mini-apps/pinball-roguelike/ 루트에 저장 (flat: mini-app 폴더 업로드 안전)."""
from PIL import Image
import os
SP = '/workspace/tmp/starfall-v3-preview/sprites'
OUT = '/workspace/mini-apps/pinball-roguelike'
PX_W = 2.6   # output px per world unit

jobs = {}
# bumper: 캔버스 320×320, 링 지름 252px = 48 world
k_b = 48.0 / 252.0
sz = round(320 * k_b * PX_W)
jobs['bumper'] = ([f'bumper_lv{i}' for i in (1, 2, 3)], (sz, sz))
# target: 캔버스 240×240, 0.2694 world/px (v1.7/mockup 기준)
k_t = 0.2694
sz_t = round(240 * k_t * PX_W)
jobs['target'] = ([f'target_lv{i}' for i in (1, 2, 3)], (sz_t, sz_t))
# sling: 220×300, 0.25 world/px
jobs['sling'] = ([f'sling_lv{i}' for i in (1, 2, 3)], (round(220 * 0.25 * PX_W), round(300 * 0.25 * PX_W)))
# flipper: 264×120, pivot→tip 187px = 78 world
k_f = 78.0 / 187.0
jobs['flipper'] = (['flipper'], (round(264 * k_f * PX_W), round(120 * k_f * PX_W)))
# save moon: 128×128 캔버스 → 36 world
jobs['moon'] = (['save_moon'], (round(36 * PX_W), round(36 * PX_W)))

total = 0
mapping = {}
for kind, (names, size) in jobs.items():
    for n in names:
        im = Image.open(f'{SP}/{n}.png').convert('RGBA')
        out = im.resize(size, Image.LANCZOS)
        dst = f'{OUT}/sf_{n}.png'
        out.save(dst, optimize=True)
        b = os.path.getsize(dst)
        total += b
        mapping[f'sf_{n}'] = {'src': n, 'size': size, 'bytes': b}
        print(f'sf_{n}.png {size} {b/1024:.1f}KB')
print('11종 total KB', round(total/1024, 1))
# HD 미니루프 시트 용량
sh = f'{OUT}/starfall-miniloop17.png'
print('HD sheet', os.path.getsize(sh), 'bytes', round(os.path.getsize(sh)/1024,1), 'KB')
print('ALL total KB', round((total + os.path.getsize(sh))/1024, 1))
