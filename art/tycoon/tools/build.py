exec(open('/home/claude/gen/gen.py', encoding='utf-8').read())
import json, os, shutil
def night(c):
    # 저녁 치환: 남색 쪽으로 기울이고 밝기를 낮춘다(런타임에 같은 식으로 계산 가능)
    NAVY = (27, 33, 64)
    return tuple(int(c[i]*0.55 + NAVY[i]*0.45) for i in range(3))

# ---- palette.json (kind: palette) ----
os.makedirs(os.path.join(ROOT, 'palette'), exist_ok=True)
pj = {
 'name': 'tycoon-40', 'size': 40,
 'source': 'prototypes/restaurant-roguelike/art-gpt/interior-day.png (40색, 원본 인덱스 순서)',
 'modification': f'원본에서 거의 같은 색 {_REMOVED}개를 합치고, 역할 색 {len(_ADDED)}개를 빈자리에 추가 (잉크·짙은 나무·흰색·벽/바닥 구분)',
 'colors': [{'i': i, 'hex': HEX[i]} for i in range(40)],
 'roles': {k: {'index': v, 'hex': HEX[v]} for k, v in ROLE.items()},
 'role_aliases_note': '일부 역할은 같은 색을 공유한다(예: shirt_red=food_red, hair=cola=ink 계열). 새 역할을 만들기 전 기존 색을 재사용한다.',
 'night': {'rule': 'night = round(c*0.55 + NAVY*0.45), NAVY=(27,33,64). 런타임 치환 또는 저녁 PNG 생성 시 동일 식 사용.', 'colors': ['%02X%02X%02X' % night(c) for c in PAL]},
 'transparent_index': 255,
}
open(os.path.join(ROOT, 'palette', 'palette.json'), 'w', encoding='utf-8').write(json.dumps(pj, ensure_ascii=False, indent=2))
pal_png = new(40*8, 8)
d = ImageDraw.Draw(pal_png)
for i in range(40): d.rectangle([i*8, 0, i*8+7, 7], fill=i)
pal_png.save(os.path.join(ROOT, 'palette', 'palette-strip.png'))
open(os.path.join(ROOT, 'palette', 'manifest.json'), 'w', encoding='utf-8').write(json.dumps({'kind':'palette','status':'done','files':['palette.json','palette-strip.png']}, ensure_ascii=False, indent=2))

# ---- tiles ----
tile_items = [('floor_a', tiles['floor_a']), ('floor_b', tiles['floor_b']), ('wall_a', tiles['wall_a']), ('wall_b', tiles['wall_b'])]
ents = []
for name, im in tile_items:
    save(im, f'tiles/{name}.png')
    ents.append({'file': f'tiles/{name}.png', 'size': list(im.size), 'footprint': [1,1] if name.startswith('floor') else [1,0], 'anchor': [im.size[0]//2, im.size[1]-1] if name.startswith('floor') else [16,24], 'frames': 1, 'note': '바닥은 마름모 32×16, 벽은 32×24(마름모 위 벽면)'})
write_manifest('tiles', ents, '낮 기준. 저녁은 palette.night 치환. floor_a/floor_b는 체크 패턴, wall_b는 창문 포함.')
preview('tiles', tile_items, scale=8, cols=4)

# ---- furniture ----
furn_items = []; ents = []
for name, spec in FURN.items():
    im, ground = iso_obj(spec['w'], spec['h'], spec['height'], spec['top'], spec['left'], spec['right'], name)
    save(im, f'furniture/{name}.png')
    furn_items.append((name, im))
    ents.append({'file': f'furniture/{name}.png', 'size': list(im.size), 'footprint': [spec['w'], spec['h']], 'anchor': [ground[0], ground[1]], 'frames': 1, 'note': f"차지 {spec['w']}x{spec['h']}칸, 높이 {spec['height']}px"})
write_manifest('furniture', ents, '2:1 등각. 발 위치는 바닥 마름모 아래 꼭짓점(anchor). 높이 8px 단위가 아니라 칸 수와 독립적으로 높이를 둔다.')
preview('furniture', furn_items, scale=6, cols=5)

# ---- characters (2방향, 정지/걷기1/걷기2, 직원 쟁반 포즈) ----
ch_items = []; ents = []
people = {
 'staff':       dict(shirt=ROLE['shirt_blue'], apron=True),
 'customer_a':  dict(shirt=ROLE['shirt_red']),
 'customer_b':  dict(shirt=ROLE['glass_dark']),
 'customer_c':  dict(shirt=ROLE['food_yellow']),
}
for pname, opt in people.items():
    for frame in ['stand', 'walk1', 'walk2']:
        base = person(opt['shirt'], apron=opt.get('apron', False), frame=frame)
        for dname, img in [('R', base), ('L', flip(base))]:
            fn = f'characters/{pname}_{frame}_{dname}.png'
            save(img, fn)
            ch_items.append((f'{pname}_{frame}_{dname}', img))
            ents.append({'file': fn, 'size': list(img.size), 'frames': 1, 'anchor': [8, 31], 'direction': dname, 'frame': frame, 'note': 'L은 R의 좌우 반전(2방향 규칙)'})
# 직원 쟁반 포즈
tray = person(ROLE['shirt_blue'], apron=True, tray=True, frame='walk1')
for dname, img in [('R', tray), ('L', flip(tray))]:
    fn = f'characters/staff_tray_{dname}.png'
    save(img, fn); ch_items.append((f'staff_tray_{dname}', img))
    ents.append({'file': fn, 'size': list(img.size), 'frames': 1, 'anchor': [8, 31], 'direction': dname, 'frame': 'tray', 'note': '쟁반 서빙 포즈'})
write_manifest('characters', ents, '16×32, 2방향(R 원본, L 반전), 정지/걷기1/걷기2. 발 위치 (8,31). 직원 쟁반 포즈 포함. 얼굴 디테일은 최소.')
preview('characters', ch_items, scale=6, cols=8)

# ---- icons ----
ic_items = [('burger', icon_burger()), ('fries', icon_fries()), ('cola', icon_cola()), ('bubble_order', icon_bubble()), ('heart', icon_heart())]
ents = []
for name, im in ic_items:
    save(im, f'icons/{name}.png')
    ents.append({'file': f'icons/{name}.png', 'size': list(im.size), 'frames': 1, 'anchor': [16, 16], 'note': '정면 32×32 아이콘(메뉴·말풍선·이펙트)'})
write_manifest('icons', ents, '32×32 정면 아이콘. 맵 위 말풍선과 메뉴 UI에 사용. 정수 배율 확대만.')
preview('icons', ic_items, scale=6, cols=5)
print('built', len(tile_items), len(furn_items), len(ch_items), len(ic_items))
