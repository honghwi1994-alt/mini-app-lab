# 타이쿤 도트 생성기 — 40색 공용 팔레트(롤그라이트 v0.7 실내 팔레트에서 추출)
import json, os, math
from PIL import Image, ImageDraw
ROOT = '/home/claude/push/art/tycoon'
SRC = '/home/claude/push/prototypes/restaurant-roguelike/art-gpt/interior-day.png'
os.makedirs(ROOT, exist_ok=True)

src = Image.open(SRC)
raw = src.getpalette()[:40*3]
SRC_PAL = [tuple(raw[i:i+3]) for i in range(0, 120, 3)]

ROLE_TARGET = {
 'ink':'2A1F1A','wood_dark':'6B4A2F','wood_mid':'A87846','wood_light':'D9A866',
 'wall':'EADBC0','wall_shade':'C8B69A','floor_a':'D8C7A6','floor_b':'B8A185',
 'metal_light':'C6C2C2','metal_dark':'6F6F72','glass':'93DDE2','glass_dark':'5A9FA8',
 'plant':'85B25F','plant_dark':'4F7A3A','food_red':'B24F40','food_orange':'EF9256',
 'food_yellow':'F9C070','skin':'E5C8B3','shirt_blue':'3F6FB0','shirt_red':'B24F40',
 'apron':'F9EAC7','hair':'3A2A22','cream':'FDE2AF','fx':'FBB34C','white':'FFFFFF',
 'bun':'C78355','patty':'86574F','cola':'2A1F1A','fries':'F9C070'}

def _dist(a, b): return sum((x-y)**2 for x, y in zip(a, b)) ** 0.5

def build_palette():
    # 1) 원본 40색에서 거의 같은 색(거리 < 14)을 합친다 → 빈 자리 확보
    keep = []
    for c in SRC_PAL:
        if all(_dist(c, k) >= 14 for k in keep): keep.append(c)
    removed = [c for c in SRC_PAL if c not in keep]
    # 2) 역할 목표색 중 기존 팔레트와 떨어진(거리 >= 30) 색만, 중복 없이 추가
    pal = list(keep)
    added = []
    for role, hx in ROLE_TARGET.items():
        t = tuple(int(hx[i:i+2], 16) for i in (0, 2, 4))
        if len(pal) >= 40: break
        if all(_dist(t, k) >= 12 for k in pal):
            pal.append(t); added.append(role)
    # 3) 남은 자리는 제거됐던 원본 색으로 채운다(중복 없이)
    for c in removed:
        if len(pal) >= 40: break
        if all(_dist(c, k) >= 6 for k in pal): pal.append(c)
    while len(pal) < 40: pal.append((128, 128, 128))
    return pal[:40], added, len(removed)

PAL, _ADDED, _REMOVED = build_palette()
HEX = ['%02X%02X%02X' % c for c in PAL]

def snap(hexv):
    t = tuple(int(hexv[i:i+2], 16) for i in (0, 2, 4))
    return min(range(40), key=lambda i: _dist(PAL[i], t))
ROLE = {k: snap(v) for k, v in ROLE_TARGET.items()}
INK = ROLE['ink']
TRANSP = 255


def new(w, h, bg=TRANSP):
    im = Image.new('P', (w, h), bg)
    im.info['transparency'] = TRANSP
    pal = []
    for c in PAL: pal += list(c)
    pal += [0,0,0]*(256-40)
    im.putpalette(pal)
    return im

def save(im, rel, key=None):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, transparency=TRANSP)
    return p

def diamond(d, cx, cy, w, h, idx):
    # 등각 마름모: 중심 (cx,cy), 가로 w, 세로 h
    d.polygon([(cx, cy-h//2), (cx+w//2, cy), (cx, cy+h//2), (cx-w//2, cy)], fill=idx)

def outline_diamond(d, cx, cy, w, h):
    d.line([(cx, cy-h//2), (cx+w//2, cy), (cx, cy+h//2), (cx-w//2, cy), (cx, cy-h//2)], fill=ROLE['ink'])

# ---------- 1. 타일 (32x16 마름모) ----------
def tile(kind):
    im = new(32, 16)
    d = ImageDraw.Draw(im)
    base = ROLE['floor_a'] if kind == 'floor_a' else ROLE['floor_b'] if kind == 'floor_b' else ROLE['wall']
    diamond(d, 16, 8, 32, 16, base)
    outline_diamond(d, 16, 8, 32, 16)
    if kind.startswith('floor'):
        d.line([(16, 8), (24, 4)], fill=ROLE['wall_shade'])  # 타일 줄눈 힌트
    return im

tiles = {'floor_a': tile('floor_a'), 'floor_b': tile('floor_b')}
# 벽 타일: 32x24 (마름모 아래 벽 높이 8px)
def wall_tile(variant):
    im = new(32, 24)
    d = ImageDraw.Draw(im)
    d.polygon([(0, 8), (16, 16), (16, 24), (0, 16)], fill=ROLE['wall_shade'])
    d.polygon([(16, 16), (32, 8), (32, 16), (16, 24)], fill=ROLE['wall'])
    d.polygon([(0, 8), (16, 0), (32, 8), (16, 16)], fill=ROLE['cream'])
    d.line([(0, 8), (16, 16), (32, 8)], fill=ROLE['ink'])
    if variant == 2:
        d.rectangle([12, 18, 19, 22], fill=ROLE['glass'], outline=ROLE['ink'])
    return im
tiles['wall_a'] = wall_tile(1)
tiles['wall_b'] = wall_tile(2)

def sheet(items, cell_w, cell_h, cols):
    rows = math.ceil(len(items)/cols)
    s = new(cols*cell_w, rows*cell_h)
    for i, (name, im) in enumerate(items):
        s.paste(im, ((i % cols)*cell_w, (i//cols)*cell_h), im.convert('RGBA') if False else None)
    return s

# ---------- 2. 가구·설비 (차지 칸 수 w×h + 높이 height) ----------
def iso_obj(w, h, height, top, left, right, kind):
    W = (w+h)*16
    H = (w+h)*8 + height
    im = new(W, H)
    d = ImageDraw.Draw(im)
    P0 = (h*16, 0)
    R = (P0[0]+w*16, P0[1]+w*8)
    B = (P0[0]+w*16-h*16, P0[1]+(w+h)*8)
    L = (P0[0]-h*16, P0[1]+h*8)
    F = lambda p: (p[0], p[1]+height)   # 바닥(발 높이)
    T = lambda p: (p[0], p[1])          # 윗면(높이만큼 위)
    d.polygon([F(L), F(B), T(B), T(L)], fill=left)
    d.polygon([F(B), F(R), T(R), T(B)], fill=right)
    d.polygon([T(P0), T(R), T(B), T(L)], fill=top)
    for a_, b_ in [(T(P0),T(R)),(T(R),T(B)),(T(B),T(L)),(T(L),T(P0))]:
        d.line([a_,b_], fill=ROLE['ink'])
    for p in (L, B, R):
        d.line([T(p), F(p)], fill=ROLE['ink'])
    d.line([F(L), F(B), F(R)], fill=ROLE['ink'])
    # 세부 묘사
    cx = (T(L)[0]+T(R)[0])//2
    if kind == 'oven':
        d.rectangle([cx-4, T(P0)[1]+6, cx+4, T(P0)[1]+12], fill=ROLE['ink'])
        d.rectangle([cx-3, T(P0)[1]+7, cx+3, T(P0)[1]+9], fill=ROLE['food_orange'])
    if kind == 'fridge':
        d.line([(cx, T(P0)[1]+2), (cx, F(B)[1]-2)], fill=ROLE['ink'])
        d.point([(cx-3, T(P0)[1]+8), (cx+3, T(P0)[1]+8)], fill=ROLE['metal_light'])
    if kind == 'table':
        d.rectangle([cx-2, T(P0)[1]+4, cx+1, T(P0)[1]+6], fill=ROLE['food_yellow'])
    if kind == 'counter':
        d.line([T(L), T(B)], fill=ROLE['wood_light'])
    if kind == 'register':
        d.rectangle([cx-3, T(P0)[1]+3, cx+2, T(P0)[1]+6], fill=ROLE['glass'])
    ground = F(B)   # 발 위치: 바닥 아래 꼭짓점
    return im, ground

FURN = {
 'table':    dict(w=1, h=1, height=10, top=ROLE['wood_light'], left=ROLE['wood_mid'], right=ROLE['wood_dark']),
 'counter':  dict(w=2, h=1, height=14, top=ROLE['wood_light'], left=ROLE['wood_mid'], right=ROLE['wood_dark']),
 'oven':     dict(w=1, h=1, height=18, top=ROLE['metal_light'], left=ROLE['metal_dark'], right=ROLE['metal_dark']),
 'fridge':   dict(w=1, h=2, height=28, top=ROLE['metal_light'], left=ROLE['metal_dark'], right=ROLE['metal_dark']),
 'register': dict(w=1, h=1, height=12, top=ROLE['metal_light'], left=ROLE['wood_mid'], right=ROLE['wood_dark']),
}

# ---------- 3. 캐릭터 (2방향 R, L은 좌우 반전 / 정지·걷기1·걷기2) ----------
def person(shirt, apron=False, tray=False, frame='stand'):
    im = new(16, 32)
    d = ImageDraw.Draw(im)
    # 머리
    d.ellipse([4, 2, 11, 9], fill=ROLE['skin'], outline=ROLE['ink'])
    d.rectangle([4, 2, 11, 4], fill=ROLE['hair'])           # 머리카락
    d.point([(9, 6)], fill=ROLE['ink'])                     # 눈 (오른쪽 바라봄)
    # 몸통
    d.rectangle([4, 10, 11, 20], fill=shirt, outline=ROLE['ink'])
    if apron:
        d.rectangle([5, 14, 10, 20], fill=ROLE['apron'])
    # 팔
    d.line([(11, 12), (13, 16)], fill=ROLE['ink'])
    if tray:
        d.rectangle([12, 13, 15, 15], fill=ROLE['metal_light'], outline=ROLE['ink'])
        d.line([(13, 16), (13, 20)], fill=ROLE['ink'])
    else:
        d.line([(4, 12), (3, 17)], fill=ROLE['ink'])
    # 다리 (프레임별)
    if frame == 'stand':
        L1, L2 = (5, 21, 7, 30), (9, 21, 11, 30)
    elif frame == 'walk1':
        L1, L2 = (4, 21, 6, 30), (10, 21, 12, 29)
    else:
        L1, L2 = (6, 21, 8, 29), (8, 21, 10, 30)
    for x0, y0, x1, y1 in (L1, L2):
        d.rectangle([x0, y0, x1, y1], fill=ROLE['wood_dark'])
    return im

def flip(im):
    return im.transpose(Image.FLIP_LEFT_RIGHT)

# ---------- 4. 아이콘 (32x32 정면, 음식·이펙트) ----------
def icon_burger():
    im = new(32, 32); d = ImageDraw.Draw(im)
    d.pieslice([6, 6, 26, 20], 180, 360, fill=ROLE['bun'], outline=ROLE['ink'])
    d.rectangle([6, 14, 26, 16], fill=ROLE['plant'])
    d.rectangle([6, 17, 26, 20], fill=ROLE['patty'], outline=ROLE['ink'])
    d.rectangle([6, 21, 26, 23], fill=ROLE['bun'], outline=ROLE['ink'])
    return im
def icon_fries():
    im = new(32, 32); d = ImageDraw.Draw(im)
    for x in range(10, 24, 3):
        d.line([(x, 6), (x-1, 15)], fill=ROLE['fries'])
    d.polygon([(8, 14), (24, 14), (22, 28), (10, 28)], fill=ROLE['food_red'], outline=ROLE['ink'])
    return im
def icon_cola():
    im = new(32, 32); d = ImageDraw.Draw(im)
    d.rectangle([9, 8, 23, 28], fill=ROLE['cola'], outline=ROLE['ink'])
    d.rectangle([9, 8, 23, 11], fill=ROLE['white'])
    d.line([(16, 4), (19, 8)], fill=ROLE['ink'])
    return im
def icon_bubble():
    im = new(32, 32); d = ImageDraw.Draw(im)
    d.rounded_rectangle([4, 6, 28, 22], radius=4, fill=ROLE['white'], outline=ROLE['ink'])
    d.polygon([(12, 22), (16, 28), (18, 22)], fill=ROLE['white'], outline=ROLE['ink'])
    d.rectangle([9, 11, 23, 13], fill=ROLE['food_orange'])
    return im
def icon_heart():
    im = new(32, 32); d = ImageDraw.Draw(im)
    d.ellipse([7, 8, 15, 16], fill=ROLE['food_red']); d.ellipse([17, 8, 25, 16], fill=ROLE['food_red'])
    d.polygon([(7, 13), (25, 13), (16, 26)], fill=ROLE['food_red'])
    return im

# ---------- 5. 출력 ----------
import json as _json
def write_manifest(kind, entries, notes):
    p = os.path.join(ROOT, kind, 'manifest.json')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    doc = {'kind': kind, 'palette': 'palette.json', 'status': 'done', 'notes': notes, 'items': entries}
    open(p, 'w', encoding='utf-8').write(_json.dumps(doc, ensure_ascii=False, indent=2))

def preview(kind, images, scale=6, cols=8):
    cell = max(max(im.size) for _, im in images) + 6
    rows = (len(images)+cols-1)//cols
    s = Image.new('RGB', (cols*cell*scale, rows*cell*scale), tuple(PAL[ROLE['wall']]))
    for i, (_, im) in enumerate(images):
        rgb = im.convert('RGBA').resize((im.size[0]*scale, im.size[1]*scale), Image.NEAREST)
        s.paste(rgb, ((i%cols)*cell*scale+3*scale, (i//cols)*cell*scale+3*scale), rgb)
    s.save(os.path.join(ROOT, kind, 'preview.png'))
