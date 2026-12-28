#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
망한 가게 살리기: 타이쿤 v0.9.5 (커밋 e0845ef) — 5년(60일) 밸런스 시뮬레이터 (Python 포팅)

대상 원본: prototypes/restaurant-tycoon/index.html  (APP_VERSION '0.9.5', 821,175 B, sha256 f2e4f430…)
  · 시설 9종(3·3·3) FACILITY_DEFS / 효과 전부 / 유지비
  · OPEN_MIN=600, CLOSE_MIN=1260, 0.4분 tick (테스트 훅 updateSim(0.4)과 동일)
  · JS 의 rnd() (xorshift-mulberry32) 와 hashRnd() 를 그대로 포팅 → 같은 시드·같은 행동이면
    실엔진과 같은 하루 결과가 나온다(검증: validate_v090.py).
  · 메뉴 25종, 직원(3 + 특별 6), 주요 손님 18명, 위기 5종, 채용 3채널, 지점 2·3호점,
    구제 대출 ₩200,000, 등급 4단계 + 1층 자리 3→4→5, 인테리어 변신(이미지 15+ & 시설 2+).

실행: python3 sim_v090.py --runs 200 --out sim_v090_results.json
"""
import argparse
import json
import math
import os
import sys
import time
from collections import OrderedDict

# ============================================================================
#  상수 (index.html v0.9.0 그대로)
# ============================================================================
APP_VERSION = '0.9.5'
END_DAY = 60
OPEN_MIN, CLOSE_MIN, GPM, DAYS_PER_SEASON, MAX_LOG = 600, 1260, 6, 3, 140
SEASONS = ['봄', '여름', '가을', '겨울']
SEASON_RATE = [0.0, 0.10, 0.05, -0.08]
ROLE_KEYS = ['kitchen', 'hall', 'register']
BRANCH_KEYS = ['F', 'L', 'P']

SHOP_TIERS = [
    dict(tier=1, label='1층', floors=1, staffCap={'kitchen': 1, 'hall': 1, 'register': 1, 'research': 1},
         staffTotal=4, floorCap=3, researchCap=1, reserveCap=3, reserveWage=5000, maxStaff=7,
         hallQueue=2, outQueue=6, maxCustomers=16, seats=8, rent=12000, wage=15000),
    dict(tier=2, label='1층 확장', floors=1, staffCap={'kitchen': 2, 'hall': 1, 'register': 1, 'research': 1},
         staffTotal=5, floorCap=4, researchCap=1, reserveCap=3, reserveWage=5000, maxStaff=8,
         hallQueue=2, outQueue=6, maxCustomers=16, seats=8, rent=12000, wage=15000),
    dict(tier=3, label='1층 대확장', floors=1, staffCap={'kitchen': 2, 'hall': 2, 'register': 1, 'research': 1},
         staffTotal=6, floorCap=5, researchCap=1, reserveCap=3, reserveWage=5000, maxStaff=9,
         hallQueue=2, outQueue=6, maxCustomers=18, seats=8, rent=12000, wage=15000),
]

REP_GRADES = [
    dict(grade=0, badge='망한 가게'),
    dict(grade=1, badge='평범한 가게'),
    dict(grade=2, badge='동네 맛집'),
    dict(grade=3, badge='줄 서는 명소'),
    dict(grade=4, badge='전설의 가게'),
]
REP_GATE = [dict(day=2, score=22), dict(day=5, score=46), dict(day=9, score=68), dict(day=30, score=90)]

# ---- 메뉴 25종 = 스타터 1 + 일반 18(3갈래×2단×3) + 특별 레시피 6 ----
STARTER_DEFS = [
    dict(id='basic', name='기본 버거', kind='burger', attr='F', tier=0, starter=True, base=3500, cost=1100, cookTime=12, pop=30, quality=50),
]
MENU_DEFS = [
    # F 기본
    dict(id='bulgogi', name='불고기버거', kind='burger', attr='F', tier=1, base=4800, cost=1600, cookTime=13, pop=20, quality=50),
    dict(id='cheese', name='치즈버거', kind='burger', attr='F', tier=1, base=4500, cost=1500, cookTime=13, pop=22, quality=50),
    dict(id='fries', name='감자튀김', kind='side', attr='F', tier=1, base=2000, cost=600, cookTime=8, pop=26, quality=50),
    # F 고급
    dict(id='double', name='더블버거', kind='burger', attr='F', tier=2, base=6500, cost=2600, cookTime=17, pop=12, quality=50),
    dict(id='chicken', name='치킨버거', kind='burger', attr='F', tier=2, base=5200, cost=1900, cookTime=14, pop=16, quality=50),
    dict(id='cola', name='콜라', kind='drink', attr='F', tier=2, base=1500, cost=350, cookTime=2, pop=24, quality=50),
    # L 기본
    dict(id='mackerel', name='고등어 버거', kind='burger', attr='L', tier=1, base=5500, cost=2000, cookTime=15, pop=14, quality=50),
    dict(id='barley', name='새우 크로켓버거', kind='burger', attr='L', tier=1, base=5200, cost=1800, cookTime=15, pop=12, quality=50),
    dict(id='plum', name='매실 에이드', kind='drink', attr='L', tier=1, base=2200, cost=500, cookTime=3, pop=20, quality=50),
    # L 고급
    dict(id='macktartar', name='구운 고등어 타르타르버거', kind='burger', attr='L', tier=2, base=5800, cost=2100, cookTime=16, pop=10, quality=50),
    dict(id='mackcroq', name='문어 카츠버거', kind='burger', attr='L', tier=2, base=6000, cost=2200, cookTime=16, pop=9, quality=50),
    dict(id='perilla', name='들깨 감자튀김', kind='side', attr='L', tier=2, base=2500, cost=750, cookTime=8, pop=18, quality=50),
    # P 기본
    dict(id='brie', name='아보카도 버거', kind='burger', attr='P', tier=1, base=7500, cost=3000, cookTime=20, pop=8, quality=50),
    dict(id='truffle', name='트러플 버거', kind='burger', attr='P', tier=1, base=8500, cost=3400, cookTime=22, pop=6, quality=60),
    dict(id='lemonade', name='수제 레몬에이드', kind='drink', attr='P', tier=1, base=2800, cost=650, cookTime=4, pop=16, quality=50),
    # P 고급
    dict(id='steak', name='숯불 스테이크버거', kind='burger', attr='P', tier=2, base=9800, cost=4050, cookTime=24, pop=5, quality=50),
    dict(id='trufflefries', name='트러플 감자튀김', kind='side', attr='P', tier=2, base=3500, cost=1200, cookTime=10, pop=12, quality=50),
    dict(id='wagyu', name='와규 스테이크버거', kind='burger', attr='P', tier=2, base=11000, cost=4700, cookTime=26, pop=4, quality=55),
]
HIDDEN_DEFS = [
    dict(id='sig_doyun', name='도윤의 직화버거', kind='burger', attr='F', tier=0, hidden=True, owner='s1', base=7000, cost=2200, cookTime=13, pop=8, quality=62),
    dict(id='sig_haeun', name='하은의 치킨텐더버거', kind='burger', attr='F', tier=0, hidden=True, owner='s4', base=6800, cost=2300, cookTime=14, pop=8, quality=62),
    dict(id='sig_seoyeon', name='서연의 곤드레 크림버거', kind='burger', attr='L', tier=0, hidden=True, owner='s2', base=6400, cost=2100, cookTime=16, pop=9, quality=62),
    dict(id='sig_siu', name='시우의 표고 크림버거', kind='burger', attr='L', tier=0, hidden=True, owner='s5', base=6600, cost=2200, cookTime=16, pop=9, quality=62),
    dict(id='sig_junho', name='준호의 캐비어 크림버거', kind='burger', attr='P', tier=0, hidden=True, owner='s3', base=11500, cost=4500, cookTime=22, pop=5, quality=68),
    dict(id='sig_yerin', name='예린의 랍스터 버터버거', kind='burger', attr='P', tier=0, hidden=True, owner='s6', base=12000, cost=4800, cookTime=24, pop=4, quality=68),
]
ALL_MENU_DEFS = STARTER_DEFS + MENU_DEFS + HIDDEN_DEFS
MENU_DEF_BY_ID = {d['id']: d for d in ALL_MENU_DEFS}
DEV_INIT_OWNED = ['basic']

# ---- 시설 9종 (3·3·3) : index.html FACILITY_DEFS 그대로 ----
FAC_SLOTS = ['kitchen', 'service', 'seat', 'sign']
FACILITY_DEFS = {
    'assembly': dict(id='assembly', slot='kitchen', no='01', name='조립 라인', branch='F',
                     levels=[dict(cost=120000, maint=700), dict(cost=210000, maint=1100), dict(cost=330000, maint=1600)],
                     vals=[0.10, 0.16, 0.22]),
    'stove': dict(id='stove', slot='kitchen', no='02', name='정밀 스토브', branch='P',
                  levels=[dict(cost=160000, maint=900), dict(cost=280000, maint=1500), dict(cost=430000, maint=2200)],
                  vals=[5, 10, 15], vals2=[0.15, 0.30, 0.45], vals3=[0.02, 0.03, 0.04]),
    'coastal': dict(id='coastal', slot='kitchen', no='03', name='해안 조리대', branch='L',
                    levels=[dict(cost=110000, maint=600), dict(cost=190000, maint=1000), dict(cost=300000, maint=1500)],
                    vals=[4, 8, 12], vals2=[0.05, 0.10, 0.15]),
    'kiosk': dict(id='kiosk', slot='service', no='04', name='셀프 키오스크', branch='F',
                  levels=[dict(cost=130000, maint=700), dict(cost=230000, maint=1200), dict(cost=360000, maint=1800)],
                  vals=[0.10, 0.18, 0.25]),
    'desk': dict(id='desk', slot='service', no='05', name='전담 서비스 데스크', branch='P',
                 levels=[dict(cost=140000, maint=800), dict(cost=240000, maint=1300), dict(cost=370000, maint=1900)],
                 vals=[4, 8, 12], vals2=[0.15, 0.25, 0.35]),
    'booth': dict(id='booth', slot='seat', no='06', name='프리미엄 부스', branch='P',
                  levels=[dict(cost=170000, maint=1000), dict(cost=300000, maint=1700), dict(cost=460000, maint=2500)],
                  vals=[5, 10, 15]),
    'brandsign': dict(id='brandsign', slot='sign', no='07', name='브랜드 간판', branch='F', grantRep='F',
                      levels=[dict(cost=130000, maint=500), dict(cost=220000, maint=900), dict(cost=340000, maint=1400)],
                      vals=[4, 8, 12], vals2=[0.20, 0.35, 0.50]),
    'mackerel': dict(id='mackerel', slot='sign', no='08', name='황금 고등어 간판', branch='L', grantRep='L',
                     levels=[dict(cost=120000, maint=500), dict(cost=210000, maint=900), dict(cost=320000, maint=1400)],
                     vals=[4, 8, 12], vals2=[0.20, 0.35, 0.50], vals3=[0.20, 0.35, 0.50]),
    'pinboard': dict(id='pinboard', slot='service', no='09', name='단골 사진·메모 게시판', branch='L',
                     levels=[dict(cost=120000, maint=600), dict(cost=210000, maint=1000), dict(cost=330000, maint=1500)],
                     vals=[0.06, 0, 0], vals2=[0, 0.08, 0], vals3=[0, 0, 0.25], vals4=[0, 0, 0.35]),
}

# ---- 탐험/투자 비용 (v0.7.0 조합 B 반영분 그대로) ----
DEVELOP_COST = 15000
FUSION_COST = 12000
DIRECT_COST = 90000
RECIPE_BASE = 15000
RECIPE_GAIN = 12
RESCUE_AMOUNT = 200000
BRANCH_COSTS = [500000, 1600000]
BRANCH_MIN_MENUS = [3, 5]
BRANCH_FROM_DAY = [24, 60]
BRANCH_MGMT_FEE = 50000
BRANCH_MGR_WAGE = 18000
BRANCH_RESERVE = 100000

SEVERANCE_BASE, SEVERANCE_TENURE_STEP, SEVERANCE_TENURE_GAIN = 30000, 5, 10000
SEVERANCE_STAT_BASE, SEVERANCE_STAT_STEP, SEVERANCE_STAT_GAIN, SEVERANCE_CAP = 1600, 200, 5000, 300000
TENURE_DAYS_PER_STEP, TENURE_MAX_STEPS = 3, 3
TENURE_STAT_GAIN, STAT_CAP = 20, 1000

# ---- 직원 ----
STAFF_DEFS = [
    dict(id='s1', name='김도윤', role='kitchen', attr='F', sig=None, prof={'kitchen': 12},
         stats=dict(stamina=400, speed=450, sense=350, charm=300), apt=dict(kitchen=0.62, hall=0.38, register=0.34)),
    dict(id='s2', name='이서연', role='hall', attr='L', sig=None, prof={'hall': 10},
         stats=dict(stamina=450, speed=400, sense=400, charm=520), apt=dict(kitchen=0.36, hall=0.65, register=0.42)),
    dict(id='s3', name='박준호', role='register', attr='P', sig=None, prof={'register': 10},
         stats=dict(stamina=350, speed=400, sense=550, charm=350), apt=dict(kitchen=0.32, hall=0.40, register=0.48)),
]
STARTER_SIG = {'s1': 'sig_doyun', 's2': 'sig_seoyeon', 's3': 'sig_junho'}
SPECIAL_HIRES = [
    dict(id='s4', name='최하은', role='kitchen', attr='F', sig='sig_haeun', channel='friend', grade=2, prof={'kitchen': 8},
         stats=dict(stamina=300, speed=280, sense=260, charm=220), apt=dict(kitchen=0.72, hall=0.45, register=0.40)),
    dict(id='s5', name='정시우', role='hall', attr='L', sig='sig_siu', channel='job', grade=2, prof={'hall': 8},
         stats=dict(stamina=360, speed=300, sense=420, charm=450), apt=dict(kitchen=0.42, hall=0.78, register=0.50)),
    dict(id='s6', name='강예린', role='register', attr='P', sig='sig_yerin', channel='headhunt', grade=3, prof={'register': 8},
         stats=dict(stamina=420, speed=450, sense=560, charm=450), apt=dict(kitchen=0.38, hall=0.52, register=0.80)),
    dict(id='s7', name='한도윤', role='kitchen', attr='F', sig='sig_doyun', channel='friend', grade=2, prof={'kitchen': 8},
         stats=dict(stamina=320, speed=300, sense=280, charm=240), apt=dict(kitchen=0.74, hall=0.44, register=0.40)),
    dict(id='s8', name='송서연', role='hall', attr='L', sig='sig_seoyeon', channel='job', grade=2, prof={'hall': 8},
         stats=dict(stamina=350, speed=300, sense=420, charm=440), apt=dict(kitchen=0.42, hall=0.76, register=0.50)),
    dict(id='s9', name='임준호', role='register', attr='P', sig='sig_junho', channel='headhunt', grade=3, prof={'register': 8},
         stats=dict(stamina=400, speed=430, sense=540, charm=430), apt=dict(kitchen=0.38, hall=0.50, register=0.82)),
]
HIRE_CHANNELS = [
    dict(id='friend', name='지인 소개', cost=20000, p3=0.05, p2=0.35, pSpecial=0.15, statMin=150, statMax=350),
    dict(id='job', name='구직 사이트', cost=55000, p3=0.20, p2=0.55, pSpecial=0.25, statMin=250, statMax=480),
    dict(id='headhunt', name='전문가 헤드헌팅', cost=120000, p3=0.50, p2=0.50, guarantee2=True, pSpecial=0.40, statMin=380, statMax=600),
]
HIRE_BATCH = 3
APPLICANT_NAMES = ['강하늘', '서지우', '임태현', '오세린', '조민재', '윤가은', '장도윤', '신유나', '권현우',
                   '홍채원', '배시우', '문하은', '노지호', '송아린', '구건우', '진수빈', '유하람', '백소은']

# ---- 주요 손님 18명 (r1~r6 초반, r7~r18 후반 게이트) ----
REGULAR_DEFS = [
    dict(id='r1', name='김춘자', fav='basic', time='morning', early=0),
    dict(id='r2', name='이만수', fav='cheese', time='noon', early=1),
    dict(id='r3', name='정다은', fav='mackerel', time='afternoon', early=2),
    dict(id='r4', name='최영철', fav='barley', time='evening', early=3),
    dict(id='r5', name='한소리', fav='brie', time='evening', early=4),
    dict(id='r6', name='윤보라', fav='truffle', time='noon', early=5),
    dict(id='r7', name='김민수', fav='fries', time='noon'),
    dict(id='r8', name='박지영', fav='plum', time='afternoon'),
    dict(id='r9', name='이정훈', fav='lemonade', time='afternoon'),
    dict(id='r10', name='최수빈', fav='double', time='evening'),
    dict(id='r11', name='정하늘', fav='macktartar', time='morning'),
    dict(id='r12', name='강지우', fav='steak', time='evening'),
    dict(id='r13', name='조은비', fav='chicken', time='afternoon'),
    dict(id='r14', name='윤서준', fav='mackcroq', time='noon'),
    dict(id='r15', name='장예린', fav='trufflefries', time='afternoon'),
    dict(id='r16', name='임도현', fav='cola', time='noon'),
    dict(id='r17', name='한유진', fav='perilla', time='evening'),
    dict(id='r18', name='오지훈', fav='wagyu', time='evening'),
]
POT_FIRST_DAYS = [1, 2, 3, 4, 5, 7]
POT_CYCLE = 4
POT_VISIT_PROB = 0.72
POT_BUY_BASE = 0.78
POT_CONV_SAT = 60
POT_SLOW_VISITS = 5
POT_HINT2_PROB = 0.50
POT_LAPSE_NO_WISH = 0.02
POT_LAPSE_ON_MENU = 0.0005
POT_LEFT_SEC = 0.5
TIME_WINDOWS = {'morning': (630, 686), 'noon': (712, 790), 'afternoon': (830, 940), 'evening': (1040, 1172)}

# ---- 위기 5종 ----
CRISIS_DEFS = [
    dict(id='ingredient', name='재료값 폭등', choices=[
        dict(key='F', cost=60000, rep=4, effects=[]),
        dict(key='L', cost=0, rep=4, effects=[dict(kind='costMult', value=1.12, days=3)]),
        dict(key='P', cost=0, rep=4, effects=[dict(kind='priceMult', value=1.08, days=5), dict(kind='satMod', value=-2, days=5)]),
    ]),
    dict(id='competitor', name='옆 가게 신규 오픈', choices=[
        dict(key='F', cost=40000, rep=4, effects=[dict(kind='priceMult', value=0.90, days=5)]),
        dict(key='L', cost=30000, rep=4, effects=[dict(kind='inflowMult', value=0.85, days=4)]),
        dict(key='P', cost=25000, rep=4, effects=[dict(kind='inflowMult', value=0.80, days=5), dict(kind='satMod', value=3, days=5)]),
        dict(key='free', axis=None, rep=0, cost=0, effects=[dict(kind='inflowMult', value=0.80, days=5), dict(kind='satMod', value=-3, days=5)]),
    ]),
    dict(id='hygiene', name='위생 점검·악성 리뷰', choices=[
        dict(key='F', cost=50000, rep=4, effects=[]),
        dict(key='L', cost=30000, rep=4, effects=[dict(kind='satMod', value=-3, days=2)]),
        dict(key='P', cost=40000, rep=10, effects=[dict(kind='satMod', value=3, days=3), dict(kind='inflowMult', value=0.50, days=1)]),
        dict(key='free', axis=None, rep=0, cost=0, effects=[dict(kind='inflowMult', value=0.80, days=5), dict(kind='satMod', value=-3, days=5)]),
    ]),
    dict(id='staff', name='핵심 직원 결원', choices=[
        dict(key='F', cost=45000, rep=4, effects=[]),
        dict(key='L', cost=0, rep=4, effects=[dict(kind='absentRandom', days=1)]),
        dict(key='P', cost=0, rep=4, effects=[dict(kind='throughput', value=0.85, days=2), dict(kind='satMod', value=3, days=2)]),
    ]),
    dict(id='weather', name='장마 (비수기)', choices=[
        dict(key='F', cost=0, rep=4, effects=[dict(kind='priceMult', value=0.90, days=5), dict(kind='inflowMult', value=0.90, days=5)]),
        dict(key='L', cost=0, rep=4, effects=[dict(kind='inflowMult', value=0.80, days=5), dict(kind='regVisitBoost', value=0.25, days=5), dict(kind='regLapseCut', value=0.50, days=5)]),
        dict(key='P', cost=0, rep=4, effects=[dict(kind='inflowMult', value=0.75, days=5), dict(kind='priceMult', value=1.15, days=5), dict(kind='satMod', value=3, days=5), dict(kind='freeDev', days=1)]),
    ]),
]

# ---- 좌표 (SPOT · 좌석 · 스테이션) ----
TABLE_SPOTS = [dict(x=2.05, y=2.95, kind='round'), dict(x=4.40, y=7.10, kind='round'),
               dict(x=5.75, y=4.55, kind='square'), dict(x=8.65, y=4.95, kind='square')]   # v0.9.1 D 테이블
SEAT_OFF_ROUND, SEAT_OFF_SQUARE = 0.68, 0.64
SPOT = dict(
    doorOut=dict(x=-0.42, y=4.83), mat=dict(x=0.95, y=4.83), hub=dict(x=1.45, y=4.85),
    regBehind=dict(x=3.72, y=0.50), **{'pass': dict(x=5.55, y=2.10)},
    kitchenIdle=dict(x=2.35, y=1.92), kitchenPass=dict(x=1.25, y=2.60),
    hallIdle=dict(x=3.55, y=2.95),
    waitSpots=[dict(x=3.30, y=3.65), dict(x=3.30, y=4.25), dict(x=3.85, y=2.75), dict(x=6.25, y=3.30)],
)
EX_QUEUE = [dict(x=3.85, y=1.20), dict(x=5.00, y=1.20), dict(x=6.15, y=1.20),
            dict(x=7.30, y=1.20), dict(x=8.45, y=1.20), dict(x=9.60, y=1.20)]   # v0.9.1 1.15칸 간격
KITCHEN_STATIONS = [dict(x=2.35, y=1.92), dict(x=3.55, y=1.92), dict(x=4.15, y=1.92),
                    dict(x=5.10, y=1.90), dict(x=1.25, y=2.60)]
KITCHEN_COOK_STATIONS = [dict(x=4.15, y=1.92), dict(x=3.00, y=1.92), dict(x=1.25, y=2.60)]

M32 = 0xFFFFFFFF


def clamp(v, a, b):
    return a if v < a else (b if v > b else v)


def mround(x):
    """JS Math.round — .5는 +∞ 쪽으로 (Python round 는 banker's rounding 이라 다름)."""
    return math.floor(x + 0.5)


def imul_u(a, b):
    return ((a & M32) * (b & M32)) & M32


class Rng:
    """index.html 의 rnd(): RNG_N=(RNG_N+1)|0; t=(SEED^imul(RNG_N,0x9E3779B1))>>>0; ..."""
    __slots__ = ('seed', 'n')

    def __init__(self, seed):
        self.seed = seed & M32
        self.n = 0

    def rnd(self):
        self.n = (self.n + 1) & M32
        t = (self.seed ^ imul_u(self.n, 0x9E3779B1)) & M32
        t = imul_u(t ^ (t >> 15), (t | 1) & M32)
        t = (t ^ ((t + imul_u(t ^ (t >> 7), (t | 61) & M32)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296.0

    def range(self, a, b):
        return a + (b - a) * self.rnd()

    def pick(self, arr):
        return arr[math.floor(self.rnd() * len(arr)) % len(arr)]


def hash_rnd(seed):
    t = ((seed & M32) + 0x9E3779B9) & M32
    t = imul_u(t ^ (t >> 16), 0x85ebca6b)
    t = imul_u(t ^ (t >> 13), 0xc2b2ae35)
    t = t ^ (t >> 16)
    return (t & M32) / 4294967296.0


def pick_from(arr, v):
    return arr[math.floor(v * len(arr)) % len(arr)]


# ============================================================================
#  자료 구조
# ============================================================================
class Menu:
    __slots__ = ('id', 'name', 'kind', 'attr', 'tier', 'hidden', 'starter', 'owner', 'base', 'price', 'cost',
                 'cookTime', 'pop', 'quality', 'sold', 'revenue', 'inv', 'unlocked', 'active', 'stars', 'dupes',
                 'total', 'sat', 'satN')

    def __init__(self, d, unlocked=False):
        self.id = d['id']; self.name = d['name']; self.kind = d['kind']; self.attr = d.get('attr', 'F')
        self.tier = d.get('tier', 0); self.hidden = bool(d.get('hidden')); self.starter = bool(d.get('starter'))
        self.owner = d.get('owner')
        self.base = d['base']; self.price = d['base']; self.cost = d['cost']
        self.cookTime = d['cookTime']; self.pop = float(d['pop']); self.quality = float(d['quality'])
        self.sold = 0; self.revenue = 0.0; self.inv = 0
        self.unlocked = unlocked; self.active = True
        self.stars = 1; self.dupes = 0; self.total = 1 if unlocked else 0
        self.sat = 55; self.satN = 0


class Staff:
    __slots__ = ('id', 'name', 'role', 'attr', 'sig', 'stats', 'apt', 'prof', 'assignedFloor',
                 'tenureDays', 'workCount', 'tenureSteps', 'rndDays', 'today', 'growProg', 'growSeq', 'clues')

    def __init__(self, d, assignedFloor=1):
        self.id = d['id']; self.name = d['name']; self.role = d.get('role', 'hall'); self.attr = d.get('attr', 'F')
        self.sig = d.get('sig')
        self.stats = dict(d['stats']); self.apt = dict(d['apt'])
        self.prof = {'kitchen': 10.0, 'hall': 10.0, 'register': 10.0}
        if d.get('prof'):
            self.prof.update({k: float(v) for k, v in d['prof'].items()})
        self.assignedFloor = assignedFloor
        self.tenureDays = 0; self.workCount = 0; self.tenureSteps = 0; self.rndDays = 0
        self.today = dict(cook=0, serve=0, order=0, clean=0)
        self.growProg = {}; self.growSeq = 0
        self.clues = {'kitchen': 0.0, 'hall': 0.0, 'register': 0.0}


class Pot:
    __slots__ = ('i', 'id', 'met', 'discoveredDay', 'visits', 'servedVisits', 'convVisits', 'nonwishVisits',
                 'converted', 'convKind', 'convDay', 'lastVisitDay', 'left', 'purchases', 'sat', 'satN',
                 'favOffSince', 'favRecoverDay', 'recovSatDay', 'bonusVisitDay', 'lapses')

    def __init__(self, i):
        self.i = i; self.id = 'r%d' % (i + 1)
        self.met = False; self.discoveredDay = None
        self.visits = 0; self.servedVisits = 0; self.convVisits = 0; self.nonwishVisits = 0
        self.converted = False; self.convKind = None; self.convDay = None
        self.lastVisitDay = None; self.left = False
        self.purchases = 0; self.sat = 55; self.satN = 0
        self.favOffSince = None; self.favRecoverDay = None; self.recovSatDay = None; self.bonusVisitDay = None
        self.lapses = 0


class Seat:
    __slots__ = ('idx', 'tableIdx', 'side', 'x', 'y', 'custId', 'dirty')

    def __init__(self, idx, tableIdx, side, x, y):
        self.idx = idx; self.tableIdx = tableIdx; self.side = side; self.x = x; self.y = y
        self.custId = None; self.dirty = False


class Customer:
    __slots__ = ('id', 'kind', 'regId', 'potIdx', 'wishId', 'state', 'timer', 'seat', 'queueIdx',
                 'items', 'total', 'cost', 'ticket', 'wait', 'patience', 'eatT', 'sat', 'kitchenBonus',
                 'serviceBonus', 'favMatch', 'mainId', 'paid', 'dead', 'outIdx', 'majorEntered', 'wishServed',
                 'wishTapBonus', 'x', 'y', 'tx', 'ty', 'exX', 'exY', 'extLeave', 'path', 'doorKicked',
                 'foodReady', 'bubble', 'bubbleT', 'tip', 'tipGiven')

    def __init__(self, cid, kind, regId=None, potIdx=None, wishId=None, x=0.0, y=0.0):
        self.id = cid; self.kind = kind; self.regId = regId; self.potIdx = potIdx; self.wishId = wishId
        self.state = 'outQueue'; self.timer = 0.0; self.seat = None; self.queueIdx = -1
        self.items = []; self.total = 0; self.cost = 0; self.ticket = None
        self.wait = 0.0; self.patience = 0.0
        self.eatT = 0.0; self.sat = 0; self.kitchenBonus = 0.0; self.serviceBonus = 0.0
        self.favMatch = False; self.mainId = None; self.paid = False; self.dead = False
        self.outIdx = -1; self.majorEntered = False; self.wishServed = False; self.wishTapBonus = False
        self.x = x; self.y = y; self.tx = 0.0; self.ty = 0.0
        self.exX = 0.0; self.exY = 0.0; self.extLeave = False; self.path = []
        self.doorKicked = False; self.foodReady = False
        self.bubble = None; self.bubbleT = 0.0; self.tip = 0; self.tipGiven = False


class Ticket:
    __slots__ = ('id', 'custId', 'items', 'total', 'cost', 'mainId', 'cookTime', 'cookLeft', 'state',
                 'chefId', 'hallId', 'kitchenBonus')

    def __init__(self, tid, custId, order):
        self.id = tid; self.custId = custId
        self.items = order['items']; self.total = order['total']; self.cost = order['cost']
        self.mainId = order['mainId']; self.cookTime = order['cookTime']; self.cookLeft = order['cookTime']
        self.state = 'queued'; self.chefId = None; self.hallId = None; self.kitchenBonus = 0.0


class Actor:
    __slots__ = ('x', 'y', 'tx', 'ty', 'state', 'job', 'carry', 'sm', 'kdrop')

    def __init__(self, x, y):
        self.x = x; self.y = y; self.tx = x; self.ty = y; self.state = 'idle'; self.job = None
        self.carry = False; self.sm = None; self.kdrop = None


class Job:
    __slots__ = ('type', 'ticket', 'seat', 'phase', 'timer', 'station')

    def __init__(self, type_, ticket=None, seat=None, phase=None, station=0):
        self.type = type_; self.ticket = ticket; self.seat = seat; self.phase = phase; self.timer = 0.0
        self.station = station


# ============================================================================
#  시뮬레이터 (Sim) — index.html 의 S / RT / 함수들을 그대로 옮김
# ============================================================================
class Sim:
    rep_check_every = 1   # JS 는 매 tick checkRepChange() — 기본 1로 일치 (성능 실험 시 상향)

    def __init__(self, seed):
        self.seed = seed & M32
        self.rng = Rng(self.seed)
        # ---- meta ----
        self.day = 1; self.clock = float(OPEN_MIN); self.cash = 420000.0
        self.hireDay = 0; self.hireSeq = 0; self.shopTier = 1
        self.today = None
        self.cumul = dict(revenue=0.0, served=0, visits=0, regularVisits=0, days=0, bestDay=0.0, profit=0.0,
                          satSum=0.0, satN=0, satAvg=58.0, recentSat=58.0)
        self.cumul_recentSat = 58.0
        self.rep = {'F': 0.0, 'L': 0.0, 'P': 0.0}
        self.repKey = None; self.repGrade = 0
        self.devDay = 0; self.rdStaffId = None; self.rdTarget = None; self.freeDevDay = 0
        self.dupeStreak = 0
        self.branches = []
        self.rescueUsed = False; self.graceUntil = 0
        self.effects = []
        self.crisis = None; self.crisisNextDay = 12; self.crisisHistory = []
        self.ending = None; self.endingShown = False
        self.peakRegulars = 0; self.prevMissRate = 0.0; self.servedTotal = 0; self.missedTotal = 0
        self.theme = '0'; self.facilities = {}; self.facImage = dict(key=None, val=0)
        self.stoveFrac = 0.0; self.nextDevBonus = 0.0
        self.tutDone = False; self.tutStep = 1; self.tutNewMenuId = None; self.tutHireId = None
        self.lastSummary = None
        # ---- menus / staff / regulars ----
        self.menu = [Menu(d, d['id'] in DEV_INIT_OWNED) for d in ALL_MENU_DEFS]
        self.menu_by_id = {m.id: m for m in self.menu}
        self.staff = [Staff(d) for d in STAFF_DEFS]
        pick_starter = math.floor(hash_rnd(self.seed) * 3) % 3
        self.staff[pick_starter].sig = STARTER_SIG[self.staff[pick_starter].id]
        self.pots = [Pot(i) for i in range(18)]
        self.crowd = dict(visits=0, todayVisits=0, avgSat=60.0, satSum=0.0, satN=0, highSat=0, revisitRate=0)
        # ---- runtime ----
        self.customers = []; self.queue = []; self.outQueue = []; self.tickets = []
        self.seats = []
        for ti, t in enumerate(TABLE_SPOTS):
            off = SEAT_OFF_ROUND if t['kind'] == 'round' else SEAT_OFF_SQUARE
            for si, sgn in enumerate((-1, 1)):
                self.seats.append(Seat(ti * 2 + si, ti, sgn, t['x'], t['y'] + sgn * off))
        self.actors = {}
        self.regBusy = None; self.custSeq = 0; self.ticketSeq = 0; self.kitchenCookSeq = 0
        self.fx_sizzle = 0.0
        self.wishBubbles = []   # dict(custId, menuId)
        # ---- metrics for report ----
        self.daily = []
        self.events = []        # dict(day, kind, ...) — 시설 구매, 변신, 파산, 구제, 지점 등
        # initRuntime(): 직원 3명의 walkT·phase 용 rnd() 6회 소비 (실엔진과 rnd 소비 순서 일치)
        for _st in self.staff:
            self.rng.rnd(); self.rng.rnd()
        self.facSpend = 0.0
        self.facSpendBy = {}
        self.transformDay = None
        self.stuck_day = None
        self.given_cost = 0.0
        self._closed_flag = 0
        self.bankruptDay = None
        self.rescueDay = None
        self.endingKind = None
        self.endingKindDetail = None
        self.lastDayMetrics = None
        self.preFacBranch = None
        self.exchangeCount = 0
        self.exchangeMenus = []
        self.fuseCount = 0
        self.fuseSpend = 0.0
        self.crisisFreeCount = 0
        self.crisisCount = 0
        self.crisisChoiceLog = []
        self.pinConvCount = 0
        self.pinTipTotal = 0.0
        self.transformCause = None

    # ------------------------------------------------------------------ helpers
    def fac_state(self, slot):
        return self.facilities.get(slot)

    def fac_lv_of(self, slot, fid):
        f = self.facilities.get(slot)
        return f['lv'] if (f and f['id'] == fid) else 0

    def fac_installed_count(self):
        return sum(1 for s in FAC_SLOTS if self.facilities.get(s))

    def fac_maint_total(self):
        t = 0
        for s in FAC_SLOTS:
            f = self.facilities.get(s)
            if f:
                t += FACILITY_DEFS[f['id']]['levels'][f['lv'] - 1]['maint']
        return t

    def fac_sign_defense(self):
        best = 0.0
        for fid in ('brandsign', 'mackerel'):
            lv = self.fac_lv_of('sign', fid)
            if lv:
                best = max(best, FACILITY_DEFS[fid]['vals2'][lv - 1])
        return best

    def fac_mackerel_lapse_cut(self):
        lv = self.fac_lv_of('sign', 'mackerel')
        return FACILITY_DEFS['mackerel']['vals3'][lv - 1] if lv else 0.0

    def fac_pin_lv(self):
        return self.fac_lv_of('service', 'pinboard') or 0

    def fac_pin_visit_boost(self):
        return FACILITY_DEFS['pinboard']['vals'][0] if self.fac_pin_lv() >= 1 else 0.0

    def fac_pin_tip_bonus(self):
        return FACILITY_DEFS['pinboard']['vals2'][1] if self.fac_pin_lv() >= 2 else 0.0

    def fac_pin_conv_bonus(self):
        return FACILITY_DEFS['pinboard']['vals3'][2] if self.fac_pin_lv() >= 3 else 0.0

    def fac_pinboard_cut(self):
        return FACILITY_DEFS['pinboard']['vals4'][2] if self.fac_pin_lv() >= 3 else 0.0

    def tier_def(self):
        t = self.shopTier if self.shopTier else 1
        return SHOP_TIERS[clamp(t, 1, len(SHOP_TIERS)) - 1]

    def tier_for_grade(self, g):
        return 3 if (g or 0) >= 4 else (2 if (g or 0) >= 3 else 1)

    def apply_tier_unlock(self):
        want = self.tier_for_grade(self.repGrade or 0)
        cur = self.shopTier or 1
        if want > cur:
            self.shopTier = want
            self.events.append(dict(day=self.day, kind='tier', tier=want))
            return True
        return False

    def is_rd(self, st):
        return bool(st and self.rdStaffId and self.rdStaffId == st.id)

    def on_floor(self, st):
        return bool(st and st.assignedFloor != 0 and not self.is_rd(st))

    def assigned_staff(self):
        return [s for s in self.staff if self.on_floor(s)]

    def reserve_staff(self):
        return [s for s in self.staff if s.assignedFloor == 0 and not self.is_rd(s)]

    def reserve_cap_of(self):
        return self.tier_def()['reserveCap']

    def staff_cap_total(self):
        t = self.tier_def()
        return t['staffTotal'] + self.reserve_cap_of()

    def reserve_wage_per(self):
        return self.tier_def()['reserveWage']

    def is_absent(self, st):
        for e in self.effects:
            if e.get('kind') == 'absent' and e.get('staffId') == st.id and e.get('untilDay', 0) >= self.day:
                return True
        return False

    def is_working(self, st):
        return self.on_floor(st) and not self.is_absent(st)

    def rd_staff(self):
        if not self.rdStaffId:
            return None
        for s in self.staff:
            if s.id == self.rdStaffId:
                return s
        return None

    def wage_of(self, st):
        td = self.tier_def(); rd = self.rd_staff()
        if rd and st.id == rd.id:
            return td['wage']
        if self.on_floor(st):
            return td['wage']
        return self.reserve_wage_per()

    def staff_by_id(self, sid):
        for s in self.staff:
            if s.id == sid:
                return s
        return None

    def active_regulars(self):
        return sum(1 for p in self.pots if p.converted)

    # ------------------------------------------------------------------ stats helpers
    def sv(self, st, key):
        return (st.stats.get(key, 0) or 0) / 100.0

    def gain_stat(self, st, key, amt):
        before = st.stats.get(key, 0) or 0
        after = clamp(mround(before + amt), 1, STAT_CAP)
        d = after - before
        if d <= 0:
            return 0
        st.stats[key] = after
        return d

    def grow_task_stat(self, st, role):
        key = 'speed' if role == 'kitchen' else ('charm' if role == 'hall' else 'sense')
        st.growProg[key] = st.growProg.get(key, 0) + 1
        need_role = 3 + (st.growSeq % 3)
        if st.growProg[key] >= need_role:
            st.growProg[key] = 0
            st.growSeq += 1
            self.gain_stat(st, key, 2 + (st.growSeq % 4))
        st.growProg['stamina'] = st.growProg.get('stamina', 0) + 1
        need_sta = 4 + (st.growSeq % 2)
        if st.growProg['stamina'] >= need_sta:
            st.growProg['stamina'] = 0
            st.growSeq += 1
            self.gain_stat(st, 'stamina', 2 + (st.growSeq % 3))

    def award_task(self, st, role):
        apt = st.apt[role]
        st.workCount += 1
        self.grow_task_stat(st, role)
        before = st.prof[role]
        pg = (0.52 if role == 'kitchen' else (0.46 if role == 'hall' else 0.44)) * (0.42 + apt * 0.78) \
             * (1 + (self.sv(st, 'stamina') - 5) * 0.02) * (1 + min(0.12, (st.tenureDays or 0) * 0.01))
        st.prof[role] = min(100.0, before + pg)
        st.clues[role] = min(100.0, st.clues.get(role, 0) + (1.7 if pg > 1.55 else 1.15))

    def stamina_speed_mult(self, st):
        if self.clock < 1020:
            return 1.0
        s = clamp(st.stats.get('stamina', 0) or 0, 0, STAT_CAP)
        if s <= 300:
            return 0.92
        if s < 600:
            return 1 - 0.08 * (600 - s) / 300.0
        if s >= 800:
            return 1 + 0.04 * (s - 800) / 200.0
        return 1.0

    # ------------------------------------------------------------------ menu formulas
    def eff_quality_raw(self, m):
        s = max(1, m.stars or 1)
        q = m.quality + 4 * (s - 1)
        if m.attr == 'P':
            stLv = self.fac_lv_of('kitchen', 'stove')
            if stLv:
                q += FACILITY_DEFS['stove']['vals'][stLv - 1]
        return q

    def eff_quality(self, m):
        return min(100.0, self.eff_quality_raw(m))

    def quality_excess(self, m):
        # v0.9.1 정밀 스토브: P 메뉴 품질 100 초과분 1당 만족도 +0.4 · 객단가 +₩100
        return max(0.0, self.eff_quality_raw(m) - 100.0) if m.attr == 'P' else 0.0

    def star_weight_mult(self, m):
        s = max(1, m.stars or 1)
        return 1 + 0.20 * (s - 1) if s > 1 else 1.0

    def price_mult_now(self):
        m = 1.0
        for e in self.effects:
            if e['kind'] == 'priceMult' and e['untilDay'] >= self.day:
                m *= e['value']
        return m

    def cost_mult_now(self):
        m = 1.0
        for e in self.effects:
            if e['kind'] == 'costMult' and e['untilDay'] >= self.day:
                m *= e['value']
        return m

    def inflow_mult_now(self):
        m = 1.0
        for e in self.effects:
            if e['kind'] == 'inflowMult' and e['untilDay'] >= self.day:
                m *= e['value']
        return m

    def sat_mod_now(self):
        s = 0.0
        for e in self.effects:
            if e['kind'] == 'satMod' and e['untilDay'] >= self.day:
                s += e['value']
        return s

    def throughput_mult(self):
        m = 1.0
        for e in self.effects:
            if e['kind'] == 'throughput' and e['untilDay'] >= self.day:
                m *= e['value']
        return m

    def reg_visit_mult_now(self):
        m = 1.0
        for e in self.effects:
            if e['kind'] == 'regVisitBoost' and e['untilDay'] >= self.day:
                m += (e.get('value') or 0)
        return m

    def reg_lapse_cut_now(self):
        m = 0.0
        for e in self.effects:
            if e['kind'] == 'regLapseCut' and e['untilDay'] >= self.day:
                m = max(m, e.get('value') or 0)
        return m

    def eff_price(self, m):
        return mround(m.price * self.price_mult_now())

    def f_bulk_disc(self):
        nF = sum(1 for m in self.menu if m.unlocked and m.attr == 'F')
        return 1 - 0.03 * min(5, max(0, nF - 1))

    def eff_cost(self, m):
        c = m.cost
        if m.attr == 'F':
            c = m.cost * self.f_bulk_disc()
        elif m.attr == 'L':
            c = m.cost * (1 - 0.12 * (self.rep.get('L', 0) or 0) / 100.0)
            coLv = self.fac_lv_of('kitchen', 'coastal')
            if coLv:
                c *= (1 - FACILITY_DEFS['coastal']['vals2'][coLv - 1])
        return mround(c * self.cost_mult_now())

    def eff_cook(self, m):
        t = m.cookTime * 0.85 if m.attr == 'F' else m.cookTime
        asLv = self.fac_lv_of('kitchen', 'assembly')
        if asLv and m.attr == 'F':
            t *= (1 - FACILITY_DEFS['assembly']['vals'][asLv - 1])
        stLv = self.fac_lv_of('kitchen', 'stove')
        if stLv:
            t *= (1 + FACILITY_DEFS['stove']['vals3'][stLv - 1])
        return mround(t * 10) / 10.0

    def price_ratio(self, m):
        fair = m.base * (0.85 + 0.3 * self.eff_quality(m) / 100.0)
        return self.eff_price(m) / fair

    def price_band_of(self, m):
        r = self.price_ratio(m)
        return 'value' if r <= 0.95 else ('fair' if r <= 1.05 else ('premium' if r <= 1.20 else 'over'))

    def price_sat_mod(self, m):
        r = self.price_ratio(m)
        if r <= 0.95:
            return 2.0
        if r <= 1.05:
            return 0.0
        if r <= 1.06:
            return -2 * (r - 1.05) / 0.01
        if r <= 1.20:
            return -(2 + 6 * (r - 1.06) / 0.14)
        return clamp(-8 - 30 * (r - 1.20), -18, -8)

    def price_demand(self, m):
        r = self.price_ratio(m)
        if r <= 0.95:
            d = 1 - r
            return clamp(1 + 1.2 * d - 0.5 * d * d, 0.3, 1.3)
        if r <= 0.96:
            return 1.05875 * (0.96 - r) / 0.01 + 1.0 * (r - 0.95) / 0.01
        if r <= 1.05:
            return 1.0
        if r <= 1.06:
            return 1.0 - 0.12 * (r - 1.05) / 0.01
        repP = clamp((self.rep.get('P', 0) or 0) / 100.0, 0, 1)
        pen = (0.12 + 0.13 * (r - 1.06) / 0.14) if r <= 1.20 else (0.25 + 0.90 * (r - 1.20))
        return clamp(1 - pen * (1 - 0.50 * repP), 0.30, 1.0)

    def avg_demand(self):
        ms = [m for m in self.menu if m.unlocked and m.active is not False]
        num = den = 0.0
        for m in ms:
            w = m.pop + 8.0
            num += self.price_demand(m) * w
            den += w
        return num / den if den else 1.0

    def owned_active(self):
        return [m for m in self.menu if m.unlocked and m.active is not False]

    def owned_kind(self, kind):
        return [m for m in self.menu if m.unlocked and m.active is not False and m.kind == kind]

    def unlocked_menus(self):
        return [m for m in self.menu if m.unlocked]

    def avg_quality(self):
        um = self.unlocked_menus()
        if not um:
            return 0.0
        return sum(self.eff_quality(m) for m in um) / len(um)

    def avg_pop(self):
        um = self.unlocked_menus()
        if not um:
            return 0.0
        return sum(m.pop for m in um) / len(um)

    def recent_sat(self):
        return self.cumul.get('recentSat', 58.0) if self.cumul.get('recentSat') is not None else 58.0

    # ------------------------------------------------------------------ regular gate (v0.8.0)
    def reg_gate_info(self, i):
        defn = REGULAR_DEFS[i]
        repF = self.rep.get('F', 0); repL = self.rep.get('L', 0); repP = self.rep.get('P', 0)

        def ownedA(a):
            return sum(1 for m in self.menu if m.unlocked and not m.hidden and m.attr == a)

        def ownedT2(a):
            return sum(1 for m in self.menu if m.unlocked and m.attr == a and m.tier == 2)

        regs = self.active_regulars()
        sat = mround(self.recent_sat())
        q = mround(self.avg_quality())
        spend = mround((self.cumul['revenue'] / self.cumul['served'] if self.cumul['served'] else 0) / 100.0) * 100
        br = len(self.branches)
        C = []
        rid = defn['id']
        if rid == 'r7':
            C.append(ownedA('F') >= 2); C.append(repF >= 12)
        elif rid == 'r8':
            C.append(ownedA('L') >= 2); C.append(sat >= 58)
        elif rid == 'r9':
            C.append(ownedA('P') >= 2); C.append(repP >= 12)
        elif rid == 'r10':
            C.append(ownedT2('F') >= 1); C.append(repF >= 24)
        elif rid == 'r11':
            C.append(ownedT2('L') >= 1); C.append(regs >= 3)
        elif rid == 'r12':
            C.append(ownedT2('P') >= 1); C.append(spend >= 6500)
        elif rid == 'r13':
            C.append(ownedA('F') >= 5); C.append(repF >= 36)
        elif rid == 'r14':
            C.append(regs >= 6); C.append(repL >= 36)
        elif rid == 'r15':
            C.append(repP >= 36); C.append(q >= 60)
        elif rid == 'r16':
            C.append(br >= 1); C.append(repF >= 48)
        elif rid == 'r17':
            C.append(regs >= 9); C.append(sat >= 62)
        elif rid == 'r18':
            C.append(ownedT2('P') >= 2); C.append(repP >= 48)
        else:
            C.append(True)
        return all(C)

    # ------------------------------------------------------------------ staff factors
    def kitchen_factor(self, st):
        return clamp(0.80 + st.prof['kitchen'] / 100.0 * 0.45 + (self.sv(st, 'speed') - 5) * 0.04
                     + (st.apt['kitchen'] - 0.5) * 0.10 + (self.sv(st, 'stamina') - 5) * 0.01, 0.5, 1.7) * self.throughput_mult()

    def kitchen_bonus(self, st):
        return clamp(2 + st.prof['kitchen'] / 100.0 * 11 + (st.apt['kitchen'] - 0.5) * 2.5, 0, 16)

    def hall_bonus(self, st):
        return clamp(4 + st.prof['hall'] / 100.0 * 9 + (self.sv(st, 'charm') - 4) * 0.55 + (st.apt['hall'] - 0.5) * 2.5, 1, 19)

    def reg_speed_factor(self):
        r = None
        for s in self.assigned_staff():
            if s.role == 'register' and not self.is_absent(s):
                r = s; break
        if r is None:
            return 0.45
        return clamp(0.62 + r.prof['register'] / 100.0 * 0.46 + (self.sv(r, 'sense') - 5) * 0.04
                     + (r.apt['register'] - 0.5) * 0.08, 0.4, 1.45)

    def hall_rate_of(self, st):
        if st is None:
            return -0.07
        return (st.prof['hall'] / 100.0) * 0.10 + (self.sv(st, 'charm') - 4) * 0.012 + (st.apt['hall'] - 0.5) * 0.02

    def hall_staff_for(self):
        for s in self.assigned_staff():
            if s.role == 'hall' and not self.is_absent(s):
                return s
        return None

    def reg_staff(self):
        for s in self.assigned_staff():
            if s.role == 'register' and not self.is_absent(s):
                return s
        return None

    def kitchen_staff_for(self):
        for s in self.assigned_staff():
            if s.role == 'kitchen' and not self.is_absent(s):
                return s
        return None

    def default_spot_for(self, st):
        if st.role == 'register':
            return SPOT['regBehind']
        if st.role == 'kitchen':
            idx = self.assigned_staff()
            k = [s for s in idx if s.role == 'kitchen']
            kidx = max(0, k.index(st)) if st in k else 0
            return KITCHEN_STATIONS[kidx % len(KITCHEN_STATIONS)]
        idx = [s for s in self.assigned_staff() if s.role == 'hall']
        hidx = max(0, idx.index(st)) if st in idx else 0
        return dict(x=SPOT['hallIdle']['x'], y=SPOT['hallIdle']['y'] + hidx * 0.35)

    # ------------------------------------------------------------------ runtime reset
    def reset_day_runtime(self):
        self.customers = []; self.queue = []; self.outQueue = []; self.tickets = []
        self.regBusy = None
        self.wishBubbles = []
        for s in self.seats:
            s.custId = None; s.dirty = False
        for st in self.staff:
            a = self.actors.get(st.id)
            if a is not None:
                a.job = None; a.state = 'idle'; a.carry = False; a.kdrop = None
        for st in self.staff:
            a = self.actors.get(st.id)
            if a is None:
                h = self.default_spot_for(st)
                a = Actor(h['x'], h['y']); self.actors[st.id] = a
            h = self.default_spot_for(st)
            a.x = h['x']; a.y = h['y']; a.tx = h['x']; a.ty = h['y']
            a.state = 'idle' if self.is_working(st) else 'rest'; a.job = None; a.carry = False; a.kdrop = None

    # ------------------------------------------------------------------ identity/reputation
    def rep_factors(self):
        C = self.crowd
        maxRep = max(self.rep.get('F', 0), self.rep.get('L', 0), self.rep.get('P', 0))
        return [
            (16, clamp((self.recent_sat() - 50) / 32.0, 0, 1)),
            (20, clamp(maxRep / 70.0, 0, 1)),
            (13, clamp((self.cumul.get('bestDay', 0) or 0) / 200000.0, 0, 1)),
            (13, clamp((self.cumul.get('regularVisits', 0) or 0) / 14.0, 0, 1)),
            (10, clamp((self.cumul.get('served', 0) or 0) / 150.0, 0, 1)),
            (9, clamp((self.avg_pop() - 24) / 55.0, 0, 1)),
            (10, clamp((C.get('revisitRate', 0) or 0) / 70.0, 0, 1)),
            (9, clamp((self.cumul.get('days', 0) or 0) / 7.0, 0, 1)),
        ]

    def rep_score_of(self):
        return sum(w * v for w, v in self.rep_factors())

    def identity(self):
        C = self.crowd
        rSat = self.recent_sat()
        regShare = (self.cumul['regularVisits'] / self.cumul['visits']) if self.cumul['visits'] else 0.0
        F = self.rep.get('F', 0); L = self.rep.get('L', 0); P = self.rep.get('P', 0)
        local = clamp(mround(0.36 * clamp(regShare / 0.30, 0, 1) * 100 + 0.34 * clamp((rSat - 52) / 30.0, 0, 1) * 100
                             + 0.30 * clamp(C['revisitRate'] / 65.0, 0, 1) * 100), 0, 100)
        um = self.unlocked_menus()
        if um:
            avgR = sum(self.price_ratio(m) for m in um) / len(um)
            avgQ = sum(self.eff_quality(m) for m in um) / len(um)
            maxPop = max(m.pop for m in um)
        else:
            avgR = 0; avgQ = 0; maxPop = 0
        premium = clamp(mround(0.40 * clamp((avgR - 0.95) * 200, 0, 100) + 0.35 * clamp((avgQ - 45) / 55.0, 0, 1) * 100
                               + 0.25 * clamp((maxPop - 20) / 70.0, 0, 1) * 100), 0, 100)
        lastServed = self.yesterday_served if hasattr(self, 'yesterday_served') else self.today['served']
        volume = clamp(mround(0.45 * clamp(self.cumul['bestDay'] / 260000.0, 0, 1) * 100
                              + 0.20 * clamp((len(self.assigned_staff()) - 3) / 2.0, 0, 1) * 100
                              + 0.35 * clamp(lastServed / 50.0, 0, 1) * 100), 0, 100)
        return dict(local=local, premium=premium, volume=volume, F=mround(F), L=mround(L), P=mround(P),
                    score=self.rep_score_of())

    def rep_from_identity(self, ident):
        day = self.day
        sc = ident['score'] if ident.get('score') is not None else max(ident.get('local', 0), ident.get('premium', 0), ident.get('volume', 0))
        arr = sorted([('local', ident.get('local', 0)), ('premium', ident.get('premium', 0)), ('volume', ident.get('volume', 0))],
                     key=lambda x: -x[1])
        top = arr[0][0]
        grade = 0
        for g in range(1, len(REP_GATE) + 1):
            if day >= REP_GATE[g - 1]['day'] and sc >= REP_GATE[g - 1]['score']:
                grade = g
        prevG = self.repGrade
        if prevG is not None and prevG > grade:
            hold = 0
            for g in range(1, prevG + 1):
                thr = 14 if g == 1 else (REP_GATE[g - 1]['score'] - 6)
                if day >= REP_GATE[g - 1]['day'] and sc >= thr:
                    hold = g
            grade = max(grade, hold)
        # v0.9.1: 최소 개발·시설 투자 1회 이상 없이는 2등급 이상 불가
        if grade >= 2:
            _inv = bool(any(m.unlocked and m.id != 'basic' for m in self.menu)
                        or self.facilities or self.branches)
            if not _inv:
                grade = 1
        return dict(key='g%d' % grade, axis=top, grade=grade, badge=REP_GRADES[grade]['badge'],
                    score=mround(sc), F=ident.get('F', 0), L=ident.get('L', 0), P=ident.get('P', 0))

    def reputation(self):
        return self.rep_from_identity(self.identity())

    def check_rep_change(self):
        if self.repKey is None:
            return
        rep = self.reputation()
        if rep['key'] != self.repKey:
            self.repKey = rep['key']
        if self.repGrade != rep['grade']:
            self.repGrade = rep['grade']
        self.apply_tier_unlock()
        self.update_theme()

    def update_theme(self):
        cur = self.theme or '0'
        nxt = cur
        facN = self.fac_installed_count()
        facOk = facN >= 1          # v0.9.5: 변신 조건 완화 — 시설 1개 이상
        grade = self.repGrade or 0
        if cur == '0':
            best = 'F'; bv = -1
            for k in BRANCH_KEYS:
                v = self.rep.get(k, 0) or 0
                if v > bv:
                    bv = v; best = k
            cause = None
            if bv >= 15 and facOk:
                nxt = best; cause = 'image15_fac1'
            elif grade >= 2 and bv >= 10:
                nxt = best; cause = 'grade2_image10'
            if nxt != cur and self.transformCause is None:
                self.transformCause = cause
        else:
            other = None; ov = -1
            for k in BRANCH_KEYS:
                if k == cur:
                    continue
                v = self.rep.get(k, 0) or 0
                if v > ov:
                    ov = v; other = k
            if other and facOk and ov >= 15 and ov >= (self.rep.get(cur, 0) or 0) + 4:
                nxt = other
        if nxt == cur:
            return None
        self.theme = nxt
        if self.transformDay is None and nxt != '0':
            self.transformDay = self.day
        self.events.append(dict(day=self.day, kind='theme', frm=cur, to=nxt, clock=self.clock))
        return dict(frm=cur, to=nxt)


# ============================================================================
#  서비스 루프 (index.html updateCustomers / updateStaffActors 그대로)
# ============================================================================
def season_info(day):
    d = (day - 1) % (DAYS_PER_SEASON * 4)
    season = d // DAYS_PER_SEASON
    y = (day - 1) // (DAYS_PER_SEASON * 4) + 1
    dis = d % DAYS_PER_SEASON + 1
    return dict(season=season, dayInSeason=dis, year=y, seasonName=SEASONS[season], label='%d년차 %s' % (y, SEASONS[season]))


def _add(sim_a, sim_b):
    return dict(x=sim_a['x'] + sim_b, y=sim_a['y'])


class _SimService:
    """Sim 에 섞어 넣는 서비스 루프 메서드들 (가독성 위해 별도 클래스 본문 → Sim 에 바인딩)."""
    pass


def _sim_move_to(self, a, t, speed, gdt):
    if a is not None and getattr(a, 'sm', None) is not None:
        speed *= a.sm
    dx = t['x'] - a.x; dy = t['y'] - a.y
    d = math.hypot(dx, dy)
    if d < 0.03:
        a.x = t['x']; a.y = t['y']
        return True
    step = min(d, speed * gdt)
    a.x += dx / d * step; a.y += dy / d * step
    return False


def _sim_move_ex(self, c, t, speed, gdt):
    dx = t['x'] - c.exX; dy = t['y'] - c.exY
    d = math.hypot(dx, dy)
    if d < 0.03:
        c.exX = t['x']; c.exY = t['y']
        return True
    step = min(d, speed * gdt)
    c.exX += dx / d * step; c.exY += dy / d * step
    return False


def _sim_spawn_customer(self, kind, regId=None, potIdx=None):
    self.custSeq += 1
    cid = self.custSeq
    wishId = None
    if kind in ('regular', 'potential'):
        defn = REGULAR_DEFS[potIdx]
        wishId = defn['fav']
    else:
        self.rng.rnd()                    # 이름 pick(CUSTOMER_NAMES)
        for _ in range(5):                # makeLook(): skin·hair·hairStyle·jacket·pants
            self.rng.rnd()
    x = SPOT['doorOut']['x'] + (self.rng.rnd() - 0.5) * 0.5
    c = Customer(cid, kind, regId, potIdx, wishId, x, SPOT['doorOut']['y'])
    c.tx = SPOT['mat']['x']; c.ty = SPOT['mat']['y']
    c.exX = 10.10 + (self.rng.rnd() - 0.5) * 0.35   # EX_SPAWN.x=10.10, EX_SPAWN.y=4.60
    c.exY = 4.60
    c.wait = 0.0
    c.patience = 165.0 if kind in ('regular', 'potential') else 92 + self.rng.rnd() * 52
    self.rng.rnd(); self.rng.rnd()   # walkT rnd()*5, phase rnd()*6.28 (화면용 — rnd 소비 순서 보존)
    c.outIdx = len(self.outQueue)
    self.outQueue.append(c)
    self.customers.append(c)
    return c


def _sim_weighted_main(self):
    burgers = self.owned_kind('burger')
    fb = self.today.get('favBonus') or {}
    rep = self.rep
    ws = []
    tw = 0.0
    for m in burgers:
        w = (m.pop + 8.0) * self.sold_factor(m) * self.price_demand(m) * self.star_weight_mult(m)
        w *= (1 + (fb.get(m.id, 0) or 0))
        if not m.hidden:
            w *= (1 + (rep.get(m.attr, 0) or 0) / 100.0)
        tw += w
        ws.append((m, w))
    if not ws:
        ab = self.owned_kind('burger')
        return ab[0] if ab else self.menu[0]
    r = self.rng.rnd() * tw
    for m, w in ws:
        r -= w
        if r <= 0:
            return m
    return ws[-1][0]


def _sim_sold_factor(self, m):
    return 1 + min(0.20, max(0, m.sold or 0) / 2000.0)


def _sim_weighted_pick_menus(self, lst):
    if not lst:
        return None
    ws = []; tw = 0.0
    for m in lst:
        w = (m.pop + 8.0) * self.sold_factor(m) * self.price_demand(m) * self.star_weight_mult(m)
        tw += w; ws.append((m, w))
    r = self.rng.rnd() * tw
    for m, w in ws:
        r -= w
        if r <= 0:
            return m
    return ws[-1][0]


def _sim_pick_order(self, c):
    items = []
    info = season_info(self.day)
    burgers = self.owned_kind('burger'); sides = self.owned_kind('side'); drinks = self.owned_kind('drink')
    favMatch = False; main = None
    if c.potIdx is not None and c.wishId:
        wm = self.menu_by_id.get(c.wishId)
        if wm and wm.unlocked and wm.active is not False:
            main = wm; favMatch = True
    if main is None:
        main = self.weighted_main()
    items.append(main)
    if favMatch and main.kind == 'burger':
        pDrink = 0.70 if main.attr == 'P' else 0.62
        pSide = 0.55 if main.attr == 'P' else 0.50
        if drinks and self.rng.rnd() < pDrink:
            items.append(self.weighted_pick_menus(drinks))
        if sides and self.rng.rnd() < pSide:
            items.append(self.weighted_pick_menus(sides))
    elif favMatch and main.kind == 'side':
        b = self.weighted_main()
        if b:
            items.insert(0, b)
        if drinks and self.rng.rnd() < 0.70:
            items.append(self.weighted_pick_menus(drinks))
    elif favMatch and main.kind == 'drink':
        b = self.weighted_main()
        if b:
            items.insert(0, b)
        if sides and self.rng.rnd() < 0.50:
            items.append(self.weighted_pick_menus(sides))
    else:
        if sides:
            fm = self.menu_by_id.get('fries')
            sp = fm if (fm and fm.unlocked and fm.active is not False) else self.weighted_pick_menus(sides)
            pSide2 = clamp(0.26 + sp.pop / 230.0 + min(0.10, (main.sold or 0) / 1000.0), 0, 0.85) * self.price_demand(sp)
            if self.rng.rnd() < pSide2:
                items.append(sp)
        if drinks:
            cm = self.menu_by_id.get('cola')
            dp = cm if (cm and cm.unlocked and cm.active is not False) else self.weighted_pick_menus(drinks)
            sb = 0.12 if info['season'] == 1 else (-0.08 if info['season'] == 3 else 0.0)
            pDrink2 = clamp(0.32 + dp.pop / 230.0 + sb, 0, 0.92) * self.price_demand(dp)
            if self.rng.rnd() < pDrink2:
                items.append(dp)
    det = []; total = 0; cost = 0; ct = 0.0
    for m in items:
        pr = self.eff_price(m) + mround(self.quality_excess(m) * 100)
        det.append(dict(id=m.id, price=pr, r=self.price_ratio(m)))
        total += pr; cost += self.eff_cost(m)
        ct += self.eff_cook(m) if m.kind == 'burger' else (5 if m.kind == 'side' else 1)
    main_item = None
    for it in det:
        mm = self.menu_by_id[it['id']]
        if mm.kind == 'burger':
            main_item = it; break
    if main_item is None:
        main_item = det[0]
    return dict(items=det, total=total, cost=cost, mainId=main_item['id'], cookTime=max(6, ct), favMatch=favMatch)


def _sim_create_ticket(self, c, order):
    self.ticketSeq += 1
    t = Ticket(self.ticketSeq, c.id, order)
    self.tickets.append(t)
    c.ticket = t; c.items = order['items']; c.total = order['total']; c.cost = order['cost']
    c.favMatch = order['favMatch']; c.mainId = order['mainId']
    self.today['orders'] += 1
    return t


def _sim_cancel_ticket(self, t):
    if t is None or t.state in ('cancelled', 'done'):
        return
    t.state = 'cancelled'
    if t.chefId:
        a = self.actors.get(t.chefId)
        if a and a.job and a.job.ticket is t:
            a.job = None; a.state = 'idle'
    if t.hallId:
        a = self.actors.get(t.hallId)
        if a and a.job and a.job.ticket is t:
            a.job = None; a.state = 'idle'; a.carry = False


def _sim_queue_slot(i):
    k = clamp(int(i), 0, 1)
    return dict(x=5.05 - k * 0.60, y=1.98)


def _sim_join_queue(self, c):
    c.state = 'queue'; c.queueIdx = len(self.queue); self.queue.append(c)


def _sim_promote_queue(self):
    lim = self.tier_def().get('hallQueue') or 3
    transit = sum(1 for c in self.customers if c.state == 'enter')
    while len(self.queue) + transit < lim and self.outQueue:
        c = self.outQueue.pop(0)
        for i, o in enumerate(self.outQueue):
            o.outIdx = i
        c.outIdx = -1; c.extLeave = False
        c.state = 'enter'
        c.x = SPOT['doorOut']['x'] + (self.rng.rnd() - 0.5) * 0.2
        c.y = SPOT['doorOut']['y']; c.tx = SPOT['mat']['x']; c.ty = SPOT['mat']['y']
        transit += 1


def _sim_try_seat(self, c):
    if c.seat is not None:
        return True
    best = None; bs = 1e18
    for s in self.seats:
        if s.custId is not None:
            continue
        tblOther = sum(1 for o in self.seats if o.tableIdx == s.tableIdx and o.custId is not None)
        sc = tblOther * 3 + (1.5 if s.dirty else 0) + self.rng.rnd() * 0.4
        if sc < bs:
            bs = sc; best = s
    if best is None:
        return False
    best.custId = c.id; c.seat = best
    return True


def _sim_free_wait_spot(self):
    for w in SPOT['waitSpots']:
        if not any(c.state == 'waitSpot' and abs(c.tx - w['x']) < 0.05 and abs(c.ty - w['y']) < 0.05 for c in self.customers):
            return w
    return dict(x=1.15, y=5.0)


def _sim_start_ordering(self, c):
    self.regBusy = c.id
    c.state = 'ordering'; c.timer = 0.0
    kLv = self.fac_lv_of('service', 'kiosk')
    kMult = (1 - FACILITY_DEFS['kiosk']['vals'][kLv - 1]) if kLv else 1.0
    c.timer = (8.5 / max(0.35, self.reg_speed_factor())) * kMult
    c.bubble = None; c.bubbleT = 0.0


def _sim_finish_ordering(self, c):
    reg = self.reg_staff()
    self.regBusy = None
    order = self.pick_order(c)
    self.create_ticket(c, order)
    if c in self.queue:
        self.queue.remove(c)
    if self.try_seat(c):
        c.state = 'toSeat'; c.tx = c.seat.x; c.ty = c.seat.y
    else:
        w = self.free_wait_spot(); c.tx = w['x']; c.ty = w['y']; c.state = 'waitSpot'
    self.promote_queue()
    if reg:
        reg.today['order'] += 1
        self.award_task(reg, 'register')


def _sim_start_eating(self, c):
    c.state = 'eating'
    bLv = self.fac_lv_of('seat', 'booth')
    c.eatT = 24 * (1.04 if bLv else 1.0)
    c.bubble = None; c.bubbleT = 0.0


def _sim_arrive_seat(self, c):
    if c.foodReady:
        self.start_eating(c)
    else:
        c.state = 'waiting'


def _sim_auto_order_regular(self, c):
    if not c.majorEntered:
        c.majorEntered = True
        self.on_major_inside(c)
    order = self.pick_order(c)
    self.create_ticket(c, order)
    if self.try_seat(c):
        c.state = 'toSeat'; c.tx = c.seat.x; c.ty = c.seat.y
    else:
        w = self.free_wait_spot(); c.tx = w['x']; c.ty = w['y']; c.state = 'waitSpot'
    self.promote_queue()


def _sim_start_leave(self, c):
    path = []
    if c.x > 2.2 or c.y > 2.4:
        path.append(dict(x=SPOT['hub']['x'], y=SPOT['hub']['y']))
    path.append(dict(x=SPOT['mat']['x'], y=SPOT['mat']['y']))
    path.append(dict(x=SPOT['doorOut']['x'], y=SPOT['doorOut']['y']))
    c.path = path; c.doorKicked = False


def _sim_touch_major_miss(self, c):
    if c.potIdx is None:
        return
    pot = self.pots[c.potIdx]
    if pot is None or pot.left:
        return
    if not pot.met:
        pot.met = True; pot.discoveredDay = self.day
    if pot.lastVisitDay is None or self.day > pot.lastVisitDay:
        pot.lastVisitDay = self.day


def _sim_walkout(self, c):
    T = self.today
    T['miss'] += 1
    if c in self.queue:
        self.queue.remove(c)
    if c in self.outQueue:
        self.outQueue.remove(c)
        for i, o in enumerate(self.outQueue):
            o.outIdx = i
        c.extLeave = True
        c.x = SPOT['doorOut']['x'] - 1.5
    if self.regBusy == c.id:
        self.regBusy = None
    if c.ticket is not None:
        self.cancel_ticket(c.ticket)
    if c.seat is not None and c.seat.custId == c.id:
        c.seat.custId = None
    c.ticket = None; c.seat = None
    self.touch_major_miss(c)
    c.state = 'leaveAngry'; c.bubble = 'angry'; c.bubbleT = 1e9
    if not c.extLeave:
        self.start_leave(c)
    self.promote_queue()


def _sim_update_leaving(self, c, gdt):
    spd = 1.05 if c.state == 'leaveAngry' else 0.95
    if c.extLeave:
        if self.move_ex(c, dict(x=10.10 + 0.6, y=4.60), spd, gdt):
            c.dead = True
        return
    if c.path:
        t = c.path[0]
        if self.move_to(c, t, spd, gdt):
            c.path.pop(0)
        if c.x < SPOT['doorOut']['x'] + 0.35 and not c.doorKicked:
            c.doorKicked = True
    else:
        c.dead = True


def _sim_update_customers(self, gdt):
    custs = self.customers
    i = len(custs) - 1
    while i >= 0:
        c = custs[i]
        if c.state in ('queue', 'ordering', 'toSeat', 'waiting', 'waitSpot', 'outQueue'):
            mult = 0.8 if c.state == 'outQueue' else (1.35 if (c.state == 'queue' and len(self.queue) > (self.tier_def().get('hallQueue') or 3)) else 1.0)
            c.wait += gdt * mult
            if c.wait > c.patience:
                self.walkout(c)
                i -= 1
                continue
        if (not c.majorEntered) and c.state == 'queue' and c.potIdx is not None:
            c.majorEntered = True
            self.on_major_inside(c)
        st = c.state
        if st == 'outQueue':
            slot = EX_QUEUE[clamp(c.outIdx, 0, len(EX_QUEUE) - 1)]
            self.move_ex(c, slot, 1.0, gdt)
        elif st == 'enter':
            if self.move_to(c, SPOT['mat'], 0.85, gdt):
                if c.kind == 'regular':
                    self.auto_order_regular(c)
                else:
                    self.join_queue(c)
        elif st == 'queue':
            try:
                idx = self.queue.index(c)
            except ValueError:
                self.join_queue(c); idx = len(self.queue) - 1
            c.queueIdx = idx
            slot = _sim_queue_slot(idx)
            arrived = self.move_to(c, slot, 0.85, gdt)
            if arrived and idx == 0 and self.regBusy is None:
                self.start_ordering(c)
        elif st == 'ordering':
            c.timer -= gdt
            if c.timer <= 0:
                self.finish_ordering(c)
        elif st == 'toSeat':
            if self.move_to(c, dict(x=c.seat.x, y=c.seat.y), 0.9, gdt):
                self.arrive_seat(c)
        elif st == 'waiting':
            pass
        elif st == 'waitSpot':
            if self.try_seat(c):
                c.state = 'toSeat'; c.tx = c.seat.x; c.ty = c.seat.y
        elif st == 'eating':
            c.eatT -= gdt
            if c.eatT <= 0:
                self.finish_meal(c)
        elif st == 'paying':
            c.timer -= gdt
            if c.timer <= 0:
                c.state = 'leaving'; self.start_leave(c)
        elif st in ('leaving', 'leaveAngry'):
            self.update_leaving(c, gdt)
        if c.dead:
            custs.pop(i)
        i -= 1
    self.promote_queue()


def _sim_record_sale(self, m, sat, c, isFav):
    m.sold += 1
    m.revenue += self.eff_price(m)
    m.sat = mround(m.sat * 0.8 + sat * 0.2); m.satN += 1
    satF = 1.25 if sat >= 70 else (0.75 if sat >= 55 else 0.15)
    popGain = 0.5 * satF * (1 - m.pop / 135.0)
    if isFav and sat >= 65:
        popGain += 0.55
    m.pop = clamp(m.pop + popGain, 0, 100)


def _sim_update_peak_regulars(self):
    cur = self.active_regulars()
    if cur > (self.peakRegulars or 0):
        self.peakRegulars = cur


def _sim_on_converted_regular(self, pot, defn):
    pot.converted = True
    self.update_peak_regulars()


def _sim_update_major_after_serve(self, c, sat):
    pot = self.pots[c.potIdx]; defn = REGULAR_DEFS[c.potIdx]
    if pot is None or pot.left:
        return
    firstTime = not pot.met
    if firstTime:
        pot.met = True
        pot.discoveredDay = self.day
    pot.visits += 1; pot.servedVisits += 1; pot.satN += 1
    pot.sat = mround((sat if pot.sat is None else pot.sat) * 0.7 + sat * 0.3)
    if not pot.converted:
        # v0.9.1 게시판 Lv3: 신규 단골 전환 확률 +25% (미보유 메뉴여도 확률적으로 전환)
        pinConv = self.fac_pin_conv_bonus()
        pinRoll = (pinConv > 0 and (self.rng.rnd() < pinConv)) if (not c.favMatch) else False
        if (c.favMatch or pinRoll) and sat >= POT_CONV_SAT:
            pot.convVisits += 1
            if pot.convVisits >= 1:
                pot.convKind = 'wish' if c.favMatch else 'pin'
                if pot.convKind == 'pin':
                    self.pinConvCount += 1
                pot.convDay = self.day; pot.purchases = 0
                self.on_converted_regular(pot, defn)
        else:
            pot.nonwishVisits += 1
            if pot.nonwishVisits >= POT_SLOW_VISITS:
                pot.convKind = 'slow'; pot.convDay = self.day; pot.purchases = 0
                self.on_converted_regular(pot, defn)
    else:
        pot.purchases += 1
    pot.lastVisitDay = self.day
    self.update_peak_regulars()


def _sim_major_pot_of(self, c):
    if c is None or c.potIdx is None:
        return None
    p = self.pots[c.potIdx]
    return p if (p and not p.left) else None


def _sim_on_major_inside(self, c):
    if c.potIdx is None:
        return
    pot = self.major_pot_of(c)
    if pot is None:
        return
    # v0.9.5: 첫 방문은 '첫 방문 · 터치!' 인사 먼저 → 인사 뒤에만 힌트·희망 메뉴 말풍선
    if not pot.met:
        return
    # v0.7.2: 힌트 말풍선은 탭 기록 방식 — 시뮬은 탭하지 않으므로 clue1Day 는 None 유지.
    #  → `else if (!pot.clue2Day && (pot.hint2Pending || rnd()<0.5))` 분기는 실행되지 않음(실엔진과 동일 rnd 소비).
    wm = self.menu_by_id.get(c.wishId) if c.wishId else None
    if wm and wm.unlocked and wm.active is not False:
        if not any(b['custId'] == c.id for b in self.wishBubbles):
            self.wishBubbles.append(dict(custId=c.id, menuId=wm.id))


def _sim_serve_wish_direct(self, c):
    """희망 메뉴 말풍선 직접 서빙 (플레이어가 말풍선을 즉시 탭)."""
    if c is None or c.wishServed or c.potIdx is None:
        return False
    _pot = self.pots[c.potIdx]
    if _pot is not None and not _pot.met:
        return False   # v0.9.5: 첫 방문 인사 전에는 희망 메뉴 대접 불가
    if c.state not in ('queue', 'ordering', 'toSeat', 'waitSpot', 'waiting'):
        return False
    wm = self.menu_by_id.get(c.wishId) if c.wishId else None
    if not wm or not wm.unlocked or wm.active is False:
        return False
    c.wishServed = True; c.wishTapBonus = True
    T = self.today
    if self.regBusy == c.id:
        self.regBusy = None
    if c in self.queue:
        self.queue.remove(c)
    hadTicket = bool(c.ticket and c.ticket.state not in ('cancelled', 'done'))
    if c.ticket is not None:
        self.cancel_ticket(c.ticket); c.ticket = None
    order = self.pick_order(c)
    c.items = order['items']; c.total = order['total']; c.cost = order['cost']; c.mainId = order['mainId']
    c.favMatch = True; c.foodReady = True
    c.serviceBonus = max(c.serviceBonus or 0, 8)
    if not hadTicket:
        T['orders'] += 1
    if c.kind == 'regular' and not c.tipGiven:
        tip = mround(c.total * 0.05)
        c.tip = (c.tip or 0) + tip; c.tipGiven = True
    hs = self.hall_staff_for()
    if hs:
        hs.today['serve'] += 1
        self.award_task(hs, 'hall')
    st0 = c.state
    if st0 == 'waiting' and c.seat is not None:
        self.start_eating(c)
    elif c.seat is not None and st0 in ('toSeat', 'waitSpot'):
        c.state = 'toSeat'; c.tx = c.seat.x; c.ty = c.seat.y
    elif self.try_seat(c):
        c.state = 'toSeat'; c.tx = c.seat.x; c.ty = c.seat.y
    else:
        w = self.free_wait_spot(); c.tx = w['x']; c.ty = w['y']; c.state = 'waitSpot'
    c.bubble = 'happy'; c.bubbleT = 2.8
    for _k in range(6):        # 반짝이 파티클 6개 × rnd 6회 (x·y·vx·vy·life·size) — 실엔진 rnd 소비 순서 보존
        for _j in range(6):
            self.rng.rnd()
    self.promote_queue()
    return True


def _sim_finish_meal(self, c):
    T = self.today
    mainMenu = self.menu_by_id.get(c.mainId) or self.menu[0]
    wait = c.wait
    waitMod = 2 if wait <= 32 else (0 if wait <= 50 else (-6 if wait <= 72 else -12))
    priceMod = self.price_sat_mod(mainMenu)
    cleanMod = -5 if (c.seat is not None and c.seat.dirty) else 0
    favMod = (6 if c.favMatch else -5) if c.potIdx is not None else 0
    wishSvc = 6 if c.wishTapBonus else 0
    hallSvc = c.serviceBonus or 2
    rv = self.rep.get(mainMenu.attr, 0) or 0
    repBonus = (1 if rv >= 60 else 0) + (1 if rv >= 85 else 0)
    noise = (self.rng.rnd() - 0.5) * 6
    sat = 22 + self.eff_quality(mainMenu) * 0.45 + c.kitchenBonus + hallSvc + waitMod + priceMod + cleanMod + favMod + repBonus + wishSvc + noise
    if mainMenu.attr == 'L':
        sat += 4
        if c.potIdx is not None and c.favMatch:
            sat += 2
    if mainMenu.attr == 'P':
        sat += clamp((self.eff_quality(mainMenu) - 50) * 0.35, 0, 12)
        ks = self.kitchen_staff_for()
        sat += clamp(((ks.prof['kitchen'] if ks else 0) - 30) / 10.0, 0, 5)
    coLv = self.fac_lv_of('kitchen', 'coastal')
    if coLv and mainMenu.attr == 'L':
        sat += FACILITY_DEFS['coastal']['vals'][coLv - 1]
    if mainMenu.attr == 'P':
        dLv = self.fac_lv_of('service', 'desk')
        if dLv:
            sat += FACILITY_DEFS['desk']['vals'][dLv - 1]
        bLv = self.fac_lv_of('seat', 'booth')
        if bLv:
            sat += FACILITY_DEFS['booth']['vals'][bLv - 1]
        if self.fac_lv_of('service', 'kiosk'):
            sat -= 2
    # v0.9.1 정밀 스토브: 품질 100 초과분 1당 만족도 +0.4
    qex = self.quality_excess(mainMenu)
    if qex > 0:
        sat += qex * 0.4
    if c.potIdx is not None:
        _p = self.pots[c.potIdx]
        if _p is not None and _p.recovSatDay == self.day:
            sat += 6; _p.recovSatDay = None
    sat += self.sat_mod_now()
    sat = clamp(mround(sat), 5, 99)
    c.sat = sat
    for it in c.items:
        m = self.menu_by_id.get(it['id'])
        if not m:
            continue
        itemSat = clamp(sat + (0 if m.id == mainMenu.id else 2), 5, 99)
        self.record_sale(m, itemSat, c, c.potIdx is not None and c.favMatch and c.wishId == m.id)
    if sat >= 55 and not mainMenu.hidden:
        gain = 0.08 * (sat - 55) / 10.0
        self.rep[mainMenu.attr] = min(100.0, (self.rep.get(mainMenu.attr, 0) or 0) + gain)
    # v0.9.1 게시판 Lv2: 단골 방문 팁 +8% (v0.9.4: 합산 팁 1줄)
    tb = self.fac_pin_tip_bonus()
    if tb > 0 and c.potIdx is not None:
        _p = self.pots[c.potIdx]
        if _p and _p.converted:
            t2 = mround(c.total * tb)
            if t2 > 0:
                c.tip = (c.tip or 0) + t2
                self.pinTipTotal += t2
    _tip = c.tip or 0
    if _tip:
        T['tip'] = (T.get('tip') or 0) + _tip
    self.cash += c.total + _tip
    T['revenue'] += c.total + _tip
    T['served'] += 1; T['satSum'] += sat; T['satN'] += 1
    T['satAvg'] = mround(T['satSum'] / T['satN']) if T['satN'] else 0
    T['ingredients'] += c.cost
    if c.potIdx is not None:
        T['servedReg'] += 1
        self.cumul['regularVisits'] += 1
        T['potSat'][c.potIdx] = sat
        self.update_major_after_serve(c, sat)
    C = self.crowd
    C['visits'] += 1; C['todayVisits'] += 1; C['satSum'] += sat; C['satN'] += 1
    C['avgSat'] = mround(C['avgSat'] * 0.8 + sat * 0.2)
    if sat >= 65:
        C['highSat'] += 1
    C['revisitRate'] = mround(C['highSat'] / max(1, C['visits']) * 100)
    self.cumul['revenue'] += c.total + _tip
    self.cumul['served'] += 1; self.cumul['visits'] += 1
    self.cumul['satSum'] += sat; self.cumul['satN'] += 1
    self.cumul['satAvg'] = mround(self.cumul['satSum'] / self.cumul['satN']) if self.cumul['satN'] else 0
    self.cumul['recentSat'] = (self.cumul['recentSat'] if self.cumul.get('recentSat') is not None else 55) * 0.86 + sat * 0.14
    if c.seat is not None:
        c.seat.custId = None; c.seat.dirty = True; c.seat = None
    c.ticket = None
    c.state = 'paying'; c.timer = 2.2; c.paid = True


def _sim_finish_cook(self, st, a, t):
    t.state = 'ready'
    t.kitchenBonus = self.kitchen_bonus(st)
    for x in self.customers:
        if x.id == t.custId:
            x.kitchenBonus = t.kitchenBonus
            break
    st.today['cook'] += 1
    self.award_task(st, 'kitchen')
    a.job = None; a.state = 'idle'


def _sim_update_staff_actors(self, gdt):
    assigned = self.assigned_staff()
    for st in self.staff:
        a = self.actors.get(st.id)
        if a is None:
            continue
        if not self.is_working(st):
            a.state = 'rest'; a.job = None; a.carry = False; a.sm = None; a.kdrop = None
            continue
        a.sm = self.stamina_speed_mult(st)
        if st.role == 'register':
            self.move_to(a, SPOT['regBehind'], 0.9, gdt)
            a.state = 'work' if self.regBusy is not None else 'idle'
            continue
        if st.role == 'kitchen':
            jb = a.job
            if jb is not None and (jb.type != 'cook' or jb.ticket is None or jb.ticket.state != 'cooking' or jb.ticket.chefId != st.id):
                a.job = None; a.state = 'idle'
            klist = [s for s in assigned if s.role == 'kitchen']
            kidx = max(0, klist.index(st)) if st in klist else 0
            home = KITCHEN_STATIONS[kidx % len(KITCHEN_STATIONS)]
            if a.job is None and a.kdrop is not None:
                if self.move_to(a, a.kdrop, 1.15, gdt):
                    a.kdrop = None; a.state = 'idle'
                else:
                    a.state = 'move'
            if a.job is None and a.kdrop is None:
                tq = None
                for tk in self.tickets:
                    if tk.state == 'queued':
                        tq = tk; break
                if tq is not None:
                    tq.state = 'cooking'; tq.chefId = st.id
                    self.kitchenCookSeq += 1
                    seq = self.kitchenCookSeq
                    pos = KITCHEN_COOK_STATIONS[seq % len(KITCHEN_COOK_STATIONS)]
                    a.job = Job('cook', ticket=tq, station=seq % len(KITCHEN_COOK_STATIONS))
                    a.tx = pos['x']; a.ty = pos['y']; a.state = 'move'
                elif self.move_to(a, home, 0.85, gdt):
                    a.state = 'idle'
            if a.job is not None:
                t = a.job.ticket
                if a.state == 'move':
                    if self.move_to(a, dict(x=a.tx, y=a.ty), 1.0, gdt):
                        a.state = 'work'
                if a.state == 'work':
                    if t.state != 'cooking':
                        a.job = None; a.state = 'idle'
                    else:
                        t.cookLeft -= gdt * self.kitchen_factor(st) * (1.0 if a.sm is None else a.sm)
                        # emitSteamFor(): 조리 중 2.2분마다 증기 파티클 1개 → rnd 6회 소비 (실엔진과 rnd 순서 일치)
                        self.fx_sizzle += gdt
                        if self.fx_sizzle > 2.2:
                            self.fx_sizzle = 0.0
                            for _k in range(6):
                                self.rng.rnd()
                        if t.cookLeft <= 0:
                            self.finish_cook(st, a, t)
                            a.kdrop = dict(x=SPOT['kitchenPass']['x'], y=SPOT['kitchenPass']['y'])
                            a.state = 'move'
            continue
        if st.role == 'hall':
            jb = a.job
            if jb is not None:
                if jb.type == 'serve' and (jb.ticket is None or jb.ticket.state == 'cancelled'):
                    a.job = None; a.state = 'idle'; a.carry = False
                elif jb.type == 'clean' and (jb.seat is None or not jb.seat.dirty):
                    a.job = None; a.state = 'idle'
            if a.job is None:
                tq = None
                for tk in self.tickets:
                    if tk.state == 'ready' and not tk.hallId:
                        tq = tk; break
                if tq is not None:
                    tq.hallId = st.id; tq.state = 'serving'
                    a.job = Job('serve', ticket=tq, phase='toPass')
                    a.carry = False
                    a.tx = SPOT['pass']['x']; a.ty = SPOT['pass']['y']; a.state = 'move'
                else:
                    dirty = None
                    for s in self.seats:
                        if s.dirty and s.custId is None:
                            dirty = s; break
                    if dirty is not None:
                        a.job = Job('clean', seat=dirty, phase='toTable')
                        a.tx = dirty.x + 0.32; a.ty = dirty.y + 0.44; a.state = 'move'
                    else:
                        hlist = [s for s in assigned if s.role == 'hall']
                        hidx = max(0, hlist.index(st)) if st in hlist else 0
                        home = dict(x=SPOT['hallIdle']['x'], y=SPOT['hallIdle']['y'] + hidx * 0.35)
                        if self.move_to(a, home, 0.85, gdt):
                            a.state = 'idle'
            if a.job is not None:
                j = a.job
                if j.type == 'serve':
                    t = j.ticket
                    c = None
                    for x in self.customers:
                        if x.id == t.custId:
                            c = x; break
                    if (not c) or c.state in ('leaveAngry', 'leaving', 'paying'):
                        self.cancel_ticket(t); a.job = None; a.carry = False; a.state = 'idle'
                    elif j.phase == 'toPass':
                        if self.move_to(a, dict(x=a.tx, y=a.ty), 1.05 * self.throughput_mult(), gdt):
                            j.phase = 'pick'; j.timer = 0.8 / self.throughput_mult(); a.state = 'work'
                    elif j.phase == 'pick':
                        j.timer -= gdt
                        if j.timer <= 0:
                            a.carry = True; j.phase = 'toCust'
                            if c.seat is not None:
                                a.tx = c.seat.x + 0.42; a.ty = c.seat.y + 0.32
                            else:
                                a.tx = c.tx - 0.28; a.ty = c.ty + 0.38
                            a.state = 'move'
                    elif j.phase == 'toCust':
                        if self.move_to(a, dict(x=a.tx, y=a.ty), 1.05 * self.throughput_mult(), gdt):
                            j.phase = 'give'; j.timer = 1.0 / self.throughput_mult(); a.state = 'work'
                    elif j.phase == 'give':
                        j.timer -= gdt
                        if j.timer <= 0:
                            t.state = 'done'; c.foodReady = True; c.serviceBonus = self.hall_bonus(st)
                            if c.state == 'waiting':
                                self.start_eating(c)
                            st.today['serve'] += 1
                            self.award_task(st, 'hall')
                            a.carry = False; a.job = None; a.state = 'idle'
                elif j.type == 'clean':
                    if j.phase == 'toTable':
                        if self.move_to(a, dict(x=a.tx, y=a.ty), 1.05 * self.throughput_mult(), gdt):
                            j.phase = 'wipe'; j.timer = 1.2 / self.throughput_mult(); a.state = 'work'
                    else:
                        j.timer -= gdt
                        if j.timer <= 0:
                            j.seat.dirty = False
                            st.today['clean'] += 1
                            self.award_task(st, 'hall')
                            a.job = None; a.state = 'idle'


# Sim 클래스에 서비스 메서드 부착
for _name, _fn in list(globals().items()):
    if _name.startswith('_sim_'):
        setattr(Sim, _name[5:], _fn)


# ============================================================================
#  개발 · 투자 · 채용 · 지점 · 위기 · 시설
# ============================================================================
def _sim_bang_tut_step(self):
    if (not self.tutDone) and self.day == 1 and (self.tutStep or 0) >= 1:
        return self.tutStep or 0
    return 0


def _sim_owned_normal_count(self):
    return sum(1 for m in self.menu if m.unlocked and not m.hidden)


def _sim_dev_cost_for(self, n):
    return 15000 if n <= 4 else (20000 if n <= 9 else (25000 if n <= 14 else 30000))


def _sim_dev_base_success(self, n):
    return 0.75 if n <= 4 else (0.65 if n <= 9 else (0.55 if n <= 14 else 0.45))


def _sim_branch_tier_menus(self, attr, tier):
    return [d for d in MENU_DEFS if d['attr'] == attr and d['tier'] == tier]


def _sim_branch_tier2_open(self, attr):
    t1 = [d for d in MENU_DEFS if d['attr'] == attr and d['tier'] == 1]
    return len(t1) > 0 and all(self.menu_by_id[d['id']].unlocked for d in t1)


def _sim_available_unowned_menus(self):
    out = []
    for d in MENU_DEFS:
        m = self.menu_by_id[d['id']]
        if m.unlocked:
            continue
        if d['tier'] == 2 and not self.branch_tier2_open(d['attr']):
            continue
        out.append(d)
    return out


def _sim_dev_rates(self):
    rd = self.rd_staff()
    sense = rd.stats['sense'] if rd else 0
    senseV = sense / 100.0
    ownN = self.owned_normal_count()
    base = self.dev_base_success(ownN)
    cost = self.dev_cost_for(ownN)
    senseBonus = (sense / 1000.0) * 0.15 if rd else 0.0
    success = min(0.90, base + senseBonus) if rd else max(0.30, base * 0.70)
    tgt = self.rdTarget if rd else None
    bp = {'F': 100.0 / 3, 'L': 100.0 / 3, 'P': 100.0 / 3}
    if rd and tgt:
        p = min(45, 33.3 + (sense / 1000.0) * 12)
        bp[tgt] = p
        rest = (100 - p) / 2.0
        for k in BRANCH_KEYS:
            if k != tgt:
                bp[k] = rest
    pTier2 = min(40, 30 + (sense / 1000.0) * 10) if rd else 30
    unownedN = len(self.available_unowned_menus())
    dupeStreak = self.dupeStreak or 0
    ceilingReady = dupeStreak >= 2 and unownedN > 0
    hiddenBoost = min(0.95, 0.035 + 0.006 * senseV + 0.010 * max(0, (rd.rndDays or 0) - 7)) if rd else 0.0
    return dict(hasRd=bool(rd), rd=rd, sense=sense, success=success, base=base, ownN=ownN, cost=cost,
                senseBonus=senseBonus, pTier2=pTier2, bp=bp, tgt=tgt, unownedN=unownedN, dupeStreak=dupeStreak,
                ceilingReady=ceilingReady, hiddenBoost=hiddenBoost)


def _sim_develop_menu(self):
    """developMenu(opts) — 하루 1회 메뉴 개발. 반환: dict(ok, ...)."""
    M = self
    if M.devDay == M.day:
        return dict(ok=False, reason='done')
    tutFree = (M.bang_tut_step() == 3) and (not M.tutDone)
    free = (M.freeDevDay == M.day) or tutFree
    rates0 = M.dev_rates()
    cost = 0 if free else rates0['cost']
    if M.cash < cost:
        return dict(ok=False, reason='cash')
    M.devDay = M.day
    if free:
        M.freeDevDay = 0
    M.cash -= cost
    rates = M.dev_rates()
    T = M.today
    if rates['hasRd'] and rates['rd']:
        M.gain_stat(rates['rd'], 'sense', 4)
    # 특별 레시피 발견 (메뉴 개발 버튼에서만)
    if (not tutFree) and rates['hasRd'] and rates['rd'] and rates['rd'].sig:
        sm = M.menu_by_id.get(rates['rd'].sig)
        if sm is not None and not sm.unlocked:
            pSig = min(0.95, rates['hiddenBoost'] or 0)
            if M.rng.rnd() < pSig:
                st = rates['rd']
                hd = MENU_DEF_BY_ID[sm.id]
                sm.unlocked = True; sm.stars = 1; sm.dupes = 0; sm.total = 1
                sm.quality = min(90, (hd.get('quality') or 50) + mround((st.stats.get('sense') or 0) / 100.0))
                sm.pop = hd.get('pop') or 4
                M.nextDevBonus = 0
                M.events.append(dict(day=M.day, kind='dev', menu=sm.id, special=True, cost=cost))
                return dict(ok=True, special=True, isNew=True, menu=sm.id, name=sm.name, attr=hd.get('attr', sm.attr),
                            tier=0, hidden=True, quality=mround(M.eff_quality(sm)), pop=mround(sm.pop),
                            price=M.eff_price(sm), cost=cost, free=free)
    nextBonus = M.nextDevBonus or 0
    bonus = (T.get('devBonus') or 0) + nextBonus
    pSucc = 1.0 if tutFree else min(0.90, rates['success'] + bonus)
    roll = 0.0 if tutFree else M.rng.rnd()
    if roll >= pSucc:
        progress = False
        M.nextDevBonus = 0
        if (not tutFree) and M.rng.rnd() < 0.45:
            progress = True
            M.nextDevBonus = 0.05
        M.events.append(dict(day=M.day, kind='devfail', progress=progress, cost=cost, pSucc=pSucc))
        return dict(ok=False, reason='fail', progress=progress, pSucc=pSucc, roll=roll, free=free, cost=cost)
    M.nextDevBonus = 0
    openUnowned = M.available_unowned_menus()
    ceiling = (M.dupeStreak or 0) >= 2 and len(openUnowned) > 0
    attr = BRANCH_KEYS[2]; tier = 1; defn = None
    if ceiling:
        availAttrs = [k for k in BRANCH_KEYS if any(d['attr'] == k for d in openUnowned)]
        tw = sum(rates['bp'][k] for k in availAttrs)
        rr = M.rng.rnd() * tw
        acc = 0.0
        attr = availAttrs[-1]
        for k in availAttrs:
            acc += rates['bp'][k]
            if rr < acc:
                attr = k; break
        u1 = [d for d in openUnowned if d['attr'] == attr and d['tier'] == 1]
        u2 = [d for d in openUnowned if d['attr'] == attr and d['tier'] == 2]
        if u1 and u2:
            tier = 2 if (M.rng.rnd() * 100 < rates['pTier2']) else 1
        elif u2:
            tier = 2
        else:
            tier = 1
        poolC = [d for d in openUnowned if d['attr'] == attr and d['tier'] == tier]
        defn = poolC[math.floor(M.rng.rnd() * len(poolC)) % len(poolC)]
    else:
        rr = M.rng.rnd() * 100
        acc = 0.0
        attr = BRANCH_KEYS[2]
        for k in BRANCH_KEYS:
            acc += rates['bp'][k]
            if rr < acc:
                attr = k; break
        open2 = M.branch_tier2_open(attr)
        tier = 2 if (open2 and M.rng.rnd() * 100 < rates['pTier2']) else 1
        pool = M.branch_tier_menus(attr, tier)
        defn = pool[math.floor(M.rng.rnd() * len(pool)) % len(pool)]
    m = M.menu_by_id[defn['id']]
    if tutFree and m is not None and m.unlocked:
        alt = [d for d in M.available_unowned_menus() if d['tier'] == 1]
        if alt:
            defn = alt[math.floor(M.rng.rnd() * len(alt)) % len(alt)]
            m = M.menu_by_id[defn['id']]
    if not m.unlocked:
        m.unlocked = True; m.stars = 1; m.dupes = 0; m.total = 1
        qb = mround(0.5 * (rates['sense'] / 100.0)) if rates['hasRd'] else 0
        m.quality = min(100, defn['quality'] + qb)
        m.pop = defn['pop']
        M.dupeStreak = 0
        # 고급(2단) 메뉴 해금 체크 (연출용)
        opened = [k for k in BRANCH_KEYS if M.branch_tier2_open(k)]
        if tutFree:
            M.tutNewMenuId = m.id
            M.tutStep = 4
        M.events.append(dict(day=M.day, kind='dev', menu=m.id, new=True, attr=attr, tier=tier, cost=cost, free=free, tutorial=tutFree))
        return dict(ok=True, isNew=True, menu=m.id, name=m.name, attr=attr, tier=tier, quality=mround(M.eff_quality(m)),
                    pop=mround(m.pop), price=M.eff_price(m), cost=cost, free=free, ceiling=ceiling, qb=qb)
    else:
        m.dupes += 1; m.total = (m.total or 1) + 1
        M.dupeStreak = (M.dupeStreak or 0) + 1
        M.events.append(dict(day=M.day, kind='dev', menu=m.id, new=False, attr=attr, tier=tier, cost=cost, free=free, dupes=m.dupes))
        return dict(ok=True, isNew=False, menu=m.id, name=m.name, attr=attr, tier=tier, dupes=m.dupes, total=m.total,
                    stars=m.stars, cost=cost, free=free, ceiling=ceiling)


def _sim_recipe_cost(self, m):
    return mround(RECIPE_BASE * (1 + 0.6 * m.inv))


def _sim_invest_recipe(self, mid):
    m = self.menu_by_id.get(mid)
    if not m or not m.unlocked or m.quality >= 100:
        return False
    c = self.recipe_cost(m)
    if self.cash < c:
        return False
    self.cash -= c
    m.inv += 1
    m.quality = min(100, m.quality + RECIPE_GAIN)
    self.events.append(dict(day=self.day, kind='recipe', menu=mid, cost=c, quality=m.quality))
    return True


def _sim_next_star_need(self, m):
    if m.stars >= 3:
        return 0
    if m.stars == 2:
        return max(0, 3 - (m.dupes or 0))
    return max(0, 1 - (m.dupes or 0))


def _sim_can_fuse(self, m):
    if not m or not m.unlocked or m.stars >= 3:
        return False
    return self.next_star_need(m) == 0


def _sim_fuse_menu(self, mid):
    m = self.menu_by_id.get(mid)
    if not m or not m.unlocked:
        return False
    if m.stars >= 3:
        return False
    if not self.can_fuse(m):
        return False
    if self.cash < FUSION_COST:
        return False
    self.cash -= FUSION_COST
    if m.stars == 2:
        m.dupes -= 3; m.stars = 3
    else:
        m.dupes -= 1; m.stars = 2
    m.total = (5 if m.stars >= 3 else (2 if m.stars >= 2 else 1)) + m.dupes
    self.events.append(dict(day=self.day, kind='fuse', menu=mid, cost=FUSION_COST, stars=m.stars))
    return True


def _sim_card_count(self):
    return sum((m.dupes or 0) for m in self.menu if m.unlocked and (m.dupes or 0) > 0)


def _sim_card_pickables(self):
    # v0.9.5: 미보유 기본(1단) 메뉴만 교환 대상
    return [d['id'] for d in MENU_DEFS if d['tier'] == 1 and not self.menu_by_id[d['id']].unlocked]


def _sim_exchange_cards(self, mid):
    """메뉴 카드 3장 → 원하는 미보유 기본 메뉴 1개 교환 (v0.9.5 #22)."""
    m = self.menu_by_id.get(mid)
    d0 = MENU_DEF_BY_ID.get(mid)
    if not d0 or not m or m.unlocked or d0.get('tier') != 1:
        return False
    if self.card_count() < 3:
        return False
    left = 3
    pool = sorted([x for x in self.menu if x.unlocked and (x.dupes or 0) > 0], key=lambda x: -(x.dupes or 0))
    for x in pool:
        if left <= 0:
            break
        take = min(left, x.dupes or 0)
        x.dupes = (x.dupes or 0) - take
        left -= take
        x.total = (5 if x.stars >= 3 else (2 if x.stars >= 2 else 1)) + (x.dupes or 0)
    rates = self.dev_rates()
    qb = mround(0.5 * (rates['sense'] / 100.0)) if rates['hasRd'] else 0
    m.unlocked = True; m.stars = 1; m.dupes = 0; m.total = 1
    m.quality = min(100, d0['quality'] + qb); m.pop = d0['pop']
    self.exchangeCount += 1
    self.exchangeMenus.append(mid)
    self.events.append(dict(day=self.day, kind='exchange', menu=mid, qb=qb))
    return True


def _sim_direct_strengthen(self, mid):
    m = self.menu_by_id.get(mid)
    if not m or not m.unlocked:
        return False
    if m.stars >= 3:
        return False
    if self.cash < DIRECT_COST:
        return False
    self.cash -= DIRECT_COST
    m.stars += 1
    m.total = (5 if m.stars >= 3 else (2 if m.stars >= 2 else 1)) + m.dupes
    self.events.append(dict(day=self.day, kind='direct', menu=mid, cost=DIRECT_COST, stars=m.stars))
    return True


def _sim_buy_facility(self, slot, fid):
    d = FACILITY_DEFS.get(fid)
    if not d or d['slot'] != slot:
        return False
    cur = self.facilities.get(slot)
    upg = bool(cur and cur['id'] == fid)
    if upg and cur['lv'] >= 3:
        return False
    cost = d['levels'][cur['lv'] - 1 + 1 - 1 + 0]['cost'] if False else (d['levels'][cur['lv']]['cost'] if upg else d['levels'][0]['cost'])
    if self.cash < cost:
        return False
    nextLv = cur['lv'] + 1 if upg else 1
    self.cash -= cost
    self.facilities[slot] = dict(id=fid, lv=nextLv)
    if (not self.preFacBranch) and d.get('branch'):
        self.preFacBranch = d['branch']   # v0.9.1: 첫 전용 시설 → 외관 작은 변화 선행
    if d.get('grantRep'):
        prev = self.facImage or dict(key=None, val=0)
        if prev.get('key') and prev.get('val'):
            self.rep[prev['key']] = clamp(self.rep.get(prev['key'], 0) - prev['val'], 0, 100)
        nv = d['vals'][nextLv - 1]
        self.rep[d['grantRep']] = clamp(self.rep.get(d['grantRep'], 0) + nv, 0, 100)
        self.facImage = dict(key=d['grantRep'], val=nv)
    self.facSpend += cost
    self.facSpendBy[fid] = self.facSpendBy.get(fid, 0) + cost
    self.events.append(dict(day=self.day, kind='facility', id=fid, lv=nextLv, cost=cost, slot=slot))
    self.check_rep_change()
    return True


def _sim_fac_next_cost(self, slot, fid, maxlv=3):
    d = FACILITY_DEFS.get(fid)
    if not d or d['slot'] != slot:
        return None
    cur = self.facilities.get(slot)
    if cur and cur['id'] == fid:
        if cur['lv'] >= maxlv:
            return None
        return d['levels'][cur['lv']]['cost']
    return d['levels'][0]['cost']


# ---- 채용 ----
def _sim_special_taken(self):
    return {s.sig for s in self.staff if s.sig}


def _sim_applicants_for_channel(self, ch_id, day, salt=0):
    ch = None; ci = 0
    for i, c in enumerate(HIRE_CHANNELS):
        if c['id'] == ch_id:
            ch = c; ci = i; break
    if ch is None:
        return []
    used = {s.name for s in self.staff}
    taken = self.special_taken()
    base = (day * 7919 + ci * 104729 + salt * 15485863 + 17) & M32

    def r(k):
        return hash_rnd((base + k * 2654435761) & M32)

    spPool = [x for x in SPECIAL_HIRES if x['channel'] == ch['id'] and x['sig'] not in taken and x['name'] not in used]
    sp = spPool[math.floor(r(57) * len(spPool)) % len(spPool)] if spPool else None
    hitSpecial = bool(sp and r(58) < (ch.get('pSpecial') or 0.25))
    spSlot = (math.floor(r(59) * HIRE_BATCH) % HIRE_BATCH) if hitSpecial else -1
    out = []
    for k in range(HIRE_BATCH):
        K = k * 100
        if hitSpecial and k == spSlot:
            cand = dict(channel=ch['id'], name=sp['name'], role=sp['role'], attr=sp['attr'], sig=sp['sig'],
                        apt=dict(sp['apt']), stats=dict(sp['stats']),
                        stars={r: star_of(sp['apt'].get(r, 0)) for r in ROLE_KEYS}, special=True,
                        best=sp['role'])
            used.add(cand['name']); out.append(cand); continue
        name = pick_unused_name(r(1 + K), used)
        rr = r(3 + K)
        grade = 3 if rr < ch['p3'] else (2 if rr < ch['p3'] + ch['p2'] else 1)
        if ch.get('guarantee2') and grade < 2:
            grade = 2
        best = ROLE_KEYS[math.floor(r(4 + K) * 3) % 3]
        apt = {}
        for ri, role in enumerate(ROLE_KEYS):
            if role == best:
                if grade == 3:
                    apt[role] = 0.89 + r(5 + K) * 0.09
                elif grade == 2:
                    apt[role] = 0.64 + r(6 + K) * 0.17
                else:
                    apt[role] = 0.40 + r(7 + K) * 0.15
            else:
                apt[role] = 0.30 + r(8 + ri + K) * 0.23
                if grade == 3 and r(20 + ri + K) < 0.25:
                    apt[role] = 0.64 + r(30 + ri + K) * 0.15
        chRange = [mround(ch['statMin'] + r(40 + i + K) * (ch['statMax'] - ch['statMin'])) for i in range(4)]
        stats = dict(stamina=chRange[0], speed=chRange[1], sense=chRange[2], charm=chRange[3])
        cand = dict(channel=ch['id'], name=name, role=best, best=best,
                    attr=('F' if best == 'kitchen' else ('L' if best == 'hall' else 'P')),
                    sig=None, apt=apt, stats=stats,
                    stars={r: star_of(apt.get(r, 0)) for r in ROLE_KEYS}, special=False)
        used.add(cand['name']); out.append(cand)
    return out


def star_of(apt):
    return 3 if apt >= 0.88 else (2 if apt >= 0.60 else 1)


def pick_unused_name(r1, used):
    n = len(APPLICANT_NAMES)
    start = math.floor(r1 * n) % n
    for k in range(n):
        nm = APPLICANT_NAMES[(start + k) % n]
        if nm not in used:
            return nm
    return '지원자' + str(math.floor(r1 * 9000) + 1000)


def _sim_role_vacancy(self):
    cap = self.tier_def()['staffCap']
    for r in ROLE_KEYS:
        n = sum(1 for s in self.assigned_staff() if s.role == r)
        if n < (cap.get(r) or 1):
            return r
    return None


def _sim_duty_of(self, st):
    if self.is_rd(st):
        return 'research'
    if st.assignedFloor == 0:
        return 'reserve'
    return st.role


def _sim_cancel_staff_job(self, st):
    a = self.actors.get(st.id)
    if a is None or a.job is None:
        return
    j = a.job
    if j.type == 'cook' and j.ticket is not None and j.ticket.state == 'cooking':
        j.ticket.state = 'queued'; j.ticket.chefId = None; j.ticket.cookLeft = j.ticket.cookTime
    elif j.type == 'serve' and j.ticket is not None:
        j.ticket.state = 'ready'; j.ticket.hallId = None
    a.job = None; a.carry = False


def _sim_to_reserve(self, sid):
    st = self.staff_by_id(sid)
    if st is None:
        return False
    if st.assignedFloor == 0 and not self.is_rd(st):
        return False
    if (not self.is_rd(st)) and len(self.reserve_staff()) >= self.reserve_cap_of():
        return False
    if self.is_rd(st):
        if len(self.reserve_staff()) >= self.reserve_cap_of():
            return False
        self.rdStaffId = None
    self.cancel_staff_job(st)
    st.assignedFloor = 0
    a = self.actors.get(st.id)
    if a:
        a.job = None; a.carry = False; a.state = 'rest'
    return True


def _sim_set_duty(self, sid, duty):
    st = self.staff_by_id(sid)
    if st is None:
        return False
    t = self.tier_def()
    if duty == 'reserve':
        return self.to_reserve(sid)
    if duty == 'research':
        if self.is_rd(st):
            return self.to_reserve(sid)
        prev = self.rd_staff()
        if prev and prev.id != st.id:
            if len([x for x in self.reserve_staff() if x.id != st.id]) >= self.reserve_cap_of():
                return False
            self.cancel_staff_job(prev); prev.assignedFloor = 0
        self.cancel_staff_job(st)
        st.assignedFloor = 1
        self.rdStaffId = st.id
        a = self.actors.get(st.id)
        if a:
            a.job = None; a.carry = False; a.state = 'rest'
        if self.bang_tut_step() == 2:
            self.tutStep = 3
            self.freeDevDay = self.day
        return True
    if duty not in ROLE_KEYS:
        return False
    cur = self.duty_of(st)
    if cur == duty:
        return self.to_reserve(sid)
    cap = (t['staffCap'] or {}).get(duty, 1)
    same = [s for s in self.assigned_staff() if s.role == duty and s.id != st.id]
    out = None
    if len(same) >= cap:
        if len([x for x in self.reserve_staff() if x.id != st.id]) >= self.reserve_cap_of():
            return False
        out = same[-1]
        self.cancel_staff_job(out); out.assignedFloor = 0
    if self.is_rd(st):
        self.rdStaffId = None
    self.cancel_staff_job(st)
    st.role = duty
    st.assignedFloor = 1
    h = self.default_spot_for(st)
    a = self.actors.get(st.id)
    if a is None:
        self.actors[st.id] = Actor(h['x'], h['y'])
    else:
        a.x = h['x']; a.y = h['y']; a.tx = h['x']; a.ty = h['y']
        a.state = 'idle'; a.job = None; a.carry = False; a.kdrop = None
    return True


def _sim_hire_candidate(self, ch_id, idx, batch=None):
    cr = None
    for c in HIRE_CHANNELS:
        if c['id'] == ch_id:
            cr = c; break
    if cr is None:
        return False
    if self.hireDay == self.day:
        return False
    capTotal = self.staff_cap_total()
    if len(self.staff) >= capTotal:
        return False
    tutHire = self.bang_tut_step() == 1
    hireCost = 0 if tutHire else cr['cost']
    if self.cash < hireCost:
        return False
    if batch is None:
        batch = self.applicants_for_channel(ch_id, self.day, 0)
    if idx >= len(batch):
        return False
    cand = batch[idx]
    role = self.role_vacancy()
    toResearch = (not tutHire) and (not role) and (self.rd_staff() is None)
    isReserve = (not role) and (not toResearch)
    if isReserve and len(self.reserve_staff()) >= self.reserve_cap_of():
        return False
    hireRole = role or cand.get('best') or 'hall'
    self.cash -= hireCost
    self.hireDay = self.day
    self.hireSeq = (self.hireSeq or 0) + 1
    prof = None
    if cand.get('sig') and cand.get('role') == hireRole:
        sp = [x for x in SPECIAL_HIRES if x['sig'] == cand['sig']]
        if sp:
            prof = sp[0].get('prof')
    d = dict(id='h%d' % self.hireSeq, name=cand['name'], role=hireRole, attr=cand['attr'], sig=cand.get('sig'),
             stats=cand['stats'], apt=cand['apt'])
    if prof:
        d['prof'] = prof
    st = Staff(d, assignedFloor=0 if isReserve else 1)
    self.staff.append(st)
    if toResearch:
        self.rdStaffId = st.id
    h = self.default_spot_for(st)
    a = Actor(h['x'], h['y'])
    a.state = 'rest' if (isReserve or toResearch) else 'idle'
    self.actors[st.id] = a
    if tutHire:
        self.tutHireId = st.id
        self.tutStep = 2
    self.events.append(dict(day=self.day, kind='hire', id=st.id, name=st.name, channel=ch_id, cost=hireCost,
                            role=hireRole, research=toResearch, reserve=isReserve, sig=cand.get('sig')))
    return True


# ---- 지점 ----
def _sim_branch_unit(self):
    fb = [m for m in self.menu if m.unlocked and m.attr == 'F' and m.kind == 'burger']
    if not fb:
        return None
    f = [m for m in self.menu if m.unlocked and m.attr == 'F']

    def wavg(items, key):
        if not items:
            return 0.0
        tot = sum(m.pop + 8.0 for m in items)
        return sum((m.pop + 8.0) * (self.eff_price(m) if key == 'price' else self.eff_cost(m)) for m in items) / tot

    burgers = [m for m in f if m.kind == 'burger']
    sides = [m for m in f if m.kind == 'side']
    drinks = [m for m in f if m.kind == 'drink']
    price = wavg(burgers, 'price') + 0.50 * wavg(sides, 'price') + 0.62 * wavg(drinks, 'price')
    cost = wavg(burgers, 'cost') + 0.50 * wavg(sides, 'cost') + 0.62 * wavg(drinks, 'cost')
    return dict(price=price, cost=cost)


def _sim_branch_daily_profit(self):
    if not self.branches:
        return 0
    u = self.branch_unit()
    if u is None:
        return 0
    total = 0.0
    for br in self.branches:
        base = 20 if br['index'] == 0 else 18
        served = base * (0.85 + 0.30 * ((self.rep.get('F', 0) or 0) / 100.0))
        total += served * (u['price'] - u['cost']) - BRANCH_MGMT_FEE - BRANCH_MGR_WAGE
    return mround(total)


def _sim_branch_eligible(self, idx):
    if any(b['index'] == idx for b in self.branches):
        return dict(ok=False, owned=True, index=idx)
    nF = sum(1 for m in self.menu if m.unlocked and m.attr == 'F')
    hasFB = any(m.unlocked and m.attr == 'F' and m.kind == 'burger' for m in self.menu)
    reasons = []
    if self.day < BRANCH_FROM_DAY[idx]:
        reasons.append('day')
    if (not hasFB) or nF < BRANCH_MIN_MENUS[idx]:
        reasons.append('menus')
    need = BRANCH_COSTS[idx] + BRANCH_RESERVE
    if (self.cash or 0) < need:
        reasons.append('cash')
    return dict(ok=len(reasons) == 0, owned=False, index=idx, reasons=reasons, cost=BRANCH_COSTS[idx], need=need)


def _sim_open_branch(self, idx):
    e = self.branch_eligible(idx)
    if not e['ok']:
        return False
    self.cash -= BRANCH_COSTS[idx]
    self.branches.append(dict(index=idx, day=self.day, openCost=BRANCH_COSTS[idx]))
    self.events.append(dict(day=self.day, kind='branch', index=idx, cost=BRANCH_COSTS[idx]))
    return True


# ---- 위기 ----
def _sim_crisis_def(self):
    if not self.crisis:
        return None
    for c in CRISIS_DEFS:
        if c['id'] == self.crisis['id']:
            return c
    return None


def _sim_schedule_crisis_for_day(self):
    if (not self.crisis) and self.day >= self.crisisNextDay - 3 and self.day < self.crisisNextDay:
        recent = self.crisisHistory[-2:]
        pool = [c for c in CRISIS_DEFS if c['id'] not in recent]
        defn = pool[math.floor(self.rng.rnd() * len(pool)) % len(pool)] if pool else CRISIS_DEFS[0]
        self.crisis = dict(id=defn['id'], noticeDay=self.day, eventDay=self.crisisNextDay, resolved=False)
        self.events.append(dict(day=self.day, kind='crisis_notice', id=defn['id'], eventDay=self.crisisNextDay))
    if self.crisis and not self.crisis['resolved'] and self.day >= self.crisis['eventDay']:
        self.today['crisisDue'] = True


def _sim_crisis_choice_allowed(self, defn, ch):
    # v0.9.1 가드레일: 현금이 모자라도 가장 저렴한 해법(모든 위기 ₩0 대처)은 항상 선택 가능
    if self.cash >= ch['cost']:
        return True
    minC = min(c['cost'] for c in defn['choices'])
    return ch['cost'] == minC


def _sim_choose_crisis(self, key):
    if not self.crisis or self.crisis['resolved']:
        return False
    defn = self.crisis_def()
    if defn is None:
        return False
    ch = None
    for c in defn['choices']:
        if c['key'] == key:
            ch = c; break
    if ch is None:
        return False
    if not self.crisis_choice_allowed(defn, ch):
        return False
    self.cash -= ch['cost']
    axis = ch['axis'] if 'axis' in ch else ch['key']
    if axis:
        self.rep[axis] = min(100, (self.rep.get(axis) or 0) + (ch.get('rep') or 4))
    self.crisisCount += 1
    if ch['cost'] == 0:
        self.crisisFreeCount += 1
    self.crisisChoiceLog.append(dict(day=self.day, crisis=defn['id'], key=key, cost=ch['cost']))
    compDef = self.fac_sign_defense() if defn['id'] == 'competitor' else 0.0
    deskLv = self.fac_lv_of('service', 'desk')
    deskDef = FACILITY_DEFS['desk']['vals2'][deskLv - 1] if (defn['id'] == 'staff' and deskLv) else 0.0
    effs = []
    for e0 in (ch.get('effects') or []):
        e = dict(e0)
        if compDef > 0 and e['kind'] in ('priceMult', 'inflowMult') and e['value'] < 1:
            e['value'] = 1 - (1 - e['value']) * (1 - compDef)
        if deskDef > 0 and e['kind'] == 'throughput' and e['value'] < 1:
            e['value'] = 1 - (1 - e['value']) * (1 - deskDef)
        if deskDef > 0 and e['kind'] == 'satMod' and e['value'] < 0:
            e['value'] = e['value'] * (1 - deskDef)
        untilDay = self.day + (e.get('days') or 1) - 1
        if e['kind'] == 'freeDev':
            self.freeDevDay = self.day
            self.today['devBonus'] = (self.today.get('devBonus') or 0) + 0.10
            effs.append('freeDev')
            continue
        if e['kind'] == 'absentRandom':
            if deskDef > 0 and self.rng.rnd() < deskDef:
                effs.append('desk_blocked')
                continue
            pool = [s for s in self.staff if self.on_floor(s) and not self.is_absent(s)]
            if pool:
                victim = pool[math.floor(self.rng.rnd() * len(pool)) % len(pool)]
                self.effects.append(dict(kind='absent', staffId=victim.id, untilDay=untilDay, label=defn['id']))
                va = self.actors.get(victim.id)
                if va:
                    va.job = None; va.carry = False; va.state = 'rest'
                effs.append('absent:' + victim.id)
            continue
        self.effects.append(dict(kind=e['kind'], value=e['value'], untilDay=untilDay, label=defn['id']))
        if e['kind'] == 'inflowMult' and untilDay >= self.day:
            T = self.today
            if T.get('genDue') and T.get('genSpawned', 0) < len(T['genDue']):
                remain = T['genDue'][T['genSpawned']:]
                keep = max(0, mround(len(remain) * e['value']))
                T['genDue'] = T['genDue'][:T['genSpawned']] + remain[:keep]
        effs.append(e['kind'])
    self.crisis['resolved'] = True
    self.crisis['choice'] = key
    self.crisisHistory.append(self.crisis['id'])
    self.crisis = None
    self.crisisNextDay = self.day + 14 + math.floor(self.rng.rnd() * 5)
    self.events.append(dict(day=self.day, kind='crisis_choice', id=defn['id'], key=key, cost=ch['cost'],
                            rep=(ch.get('axis') if 'axis' in ch else ch['key']) and (ch.get('rep') or 4),
                            free=(ch['cost'] == 0)))
    return True


def _sim_classify_idle_ending(self):
    final = sum(1 for p in self.pots if p.converted)
    peak = self.peakRegulars or final
    if peak >= 10 and final <= peak - 3:
        return 'old_spot'
    if final <= 3:
        return 'decline'
    return 'stagnant'


# Sim 에 부착
for _name, _fn in list(globals().items()):
    if _name.startswith('_sim_') and _name not in ('_sim_move_to',):
        if not hasattr(Sim, _name[5:]):
            setattr(Sim, _name[5:], _fn)


# ============================================================================
#  하루 사이클 (startDay / updateSim / closeDay)
# ============================================================================
def fresh_today():
    return dict(revenue=0.0, served=0, miss=0, orders=0, satSum=0.0, satN=0, satAvg=0, ingredients=0.0,
                menuSold={}, menuRevenue={}, servedReg=0, highlights=[], regDue=[], genDue=[], genSpawned=0,
                regSpawned=0, favBonus={}, potSat={}, formula=None, warns={}, crisisDue=False, devBonus=0.0,
                growth={}, tip=0, missRecovered=0)


def _sim_pot_time_for(self, i):
    slots = ['morning', 'noon', 'afternoon', 'evening']
    w = TIME_WINDOWS[slots[i % 4]]
    return clamp(mround(self.rng.range(w[0], w[1])), 612, 1222)


def _sim_menu_bug_grace_days(self, pot, defn):
    wm = self.menu_by_id.get(defn['fav'])
    if wm and wm.unlocked and wm.active is not False:
        return 0
    since = pot.favOffSince if pot.favOffSince is not None else self.day
    return max(1, self.day - since + 1)


def _sim_start_day(self):
    T = fresh_today()
    self.today = T
    self.clock = float(OPEN_MIN)
    for st in self.staff:
        st.today = dict(cook=0, serve=0, order=0, clean=0)
    self.crowd['todayVisits'] = 0
    self.effects = [e for e in self.effects if e['untilDay'] >= self.day]
    self.reset_day_runtime()
    info = season_info(self.day)
    rd = self.rd_staff()
    if rd:
        rd.rndDays += 1
        self.gain_stat(rd, 'sense', 10 + math.floor(self.rng.rnd() * 9))
    self.schedule_crisis_for_day()
    # ---- 주요 손님 18명 배정 ----
    pBuyBase = clamp(0.78 + (self.recent_sat() - 60) * 0.006 - (0.20 if (self.prevMissRate or 0) > 0.15 else 0), 0.35, 0.95)
    lrep = (self.rep.get('L', 0) or 0) / 100.0
    for i in range(18):
        pot = self.pots[i]; defn = REGULAR_DEFS[i]
        if pot.left:
            continue
        due = False; kind = None
        if not pot.met:
            if i < 6:
                due = (POT_FIRST_DAYS[i] == self.day)
            else:
                due = self.reg_gate_info(i)
            if due:
                kind = 'potential'
        elif not pot.converted:
            due = (pot.lastVisitDay is not None) and ((self.day - pot.lastVisitDay) >= POT_CYCLE)
            if due:
                kind = 'potential'
        else:
            wm = self.menu_by_id.get(defn['fav'])
            wa = wm.attr if wm else 'F'
            favOn = bool(wm and wm.unlocked and wm.active is not False)
            if (not favOn) and pot.favOffSince is None:
                pot.favOffSince = self.day
            # v0.9.1: 기본 0.72 · L 이미지는 곱연산(최대 ×1.30) · 게시판 Lv1 +6% · 상한 0.97
            pVisit = min(0.97, POT_VISIT_PROB * (1 + (0.30 * lrep if wa == 'L' else 0)))
            if self.fac_pin_lv() >= 1:
                pVisit = min(0.97, pVisit * (1 + self.fac_pin_visit_boost()))
            pVisit = min(0.97, pVisit * self.reg_visit_mult_now())
            if not favOn:
                offD = self.menu_bug_grace_days(pot, defn)
                pVisit *= 0.50 if offD <= 7 else 0.30
                if offD >= 8 and (self.day % 2 == 0):
                    pot.sat = max(30, (pot.sat or 55) - 2)
            if pot.bonusVisitDay == self.day:
                kind = 'regular'; due = True
            elif self.rng.rnd() < pVisit:
                pBuy = clamp(pBuyBase + (0.06 * lrep if wa == 'L' else 0), 0.35, 0.95)
                if self.rng.rnd() < pBuy:
                    kind = 'regular'; due = True
        if due and kind:
            _at = self.pot_time_for(i)
            if self.day == 1 and i == 0 and kind == 'potential':
                _at = 603 + math.floor(self.rng.rnd() * 3)   # v0.9.2: 1일차 첫 단골 10:03~10:05
            T['regDue'].append(dict(potIdx=i, regId=defn['id'], at=_at, spawned=False, kind=kind))
    T['regDue'].sort(key=lambda d: d['at'])
    for i in range(18):
        if self.pots[i].converted:
            w = REGULAR_DEFS[i]['fav']
            T['favBonus'][w] = T['favBonus'].get(w, 0) + 0.05
    # ---- 일반 유입: 55% 상시 ----
    rSat = self.recent_sat()
    hall = self.hall_staff_for()
    hallRate = self.hall_rate_of(hall)
    seasonRate = SEASON_RATE[info['season']]
    aDem = self.avg_demand()
    priceRate = clamp((aDem - 1) * 0.35, -0.25, 0.12)
    satRate = clamp((rSat - 60) / 100.0, -0.30, 0.35)
    sigMenus = min(4, sum(1 for m in self.menu if m.unlocked and m.pop >= 60))
    inflowMult = self.inflow_mult_now()
    # v0.9.1 F 이미지 → 일반 손님 유입 최대 +20% · 가성비(≤0.95) F 메뉴 비율만큼 추가 +15%
    frep = (self.rep.get('F', 0) or 0) / 100.0
    fMenus = [m for m in self.menu if m.unlocked and m.active is not False and m.attr == 'F']
    fValueShare = (sum(1 for m in fMenus if self.price_ratio(m) <= 0.95) / len(fMenus)) if fMenus else 0.0
    fRate = 0.20 * frep; fValueRate = 0.15 * fValueShare
    custRate = satRate + hallRate + seasonRate + priceRate + 0.20 * lrep + fRate + fValueRate
    h = 0.07 - 0.035 * lrep
    genBase = (16 + sigMenus * 2) * 0.55 * inflowMult
    genPlanned = max(1, mround(genBase * (1 + custRate) * (1 + (self.rng.rnd() * 2 - 1) * h)))
    T['formula'] = dict(custBase=16, custFixed=0, custRate=custRate, custPlanned=genPlanned + len(T['regDue']),
                        parts=dict(satRate=satRate, hallRate=hallRate, seasonRate=seasonRate, priceRate=priceRate,
                                   lrep=lrep, sigMenus=sigMenus, inflowMult=inflowMult, genBase=genBase,
                                   genPlanned=genPlanned, regs=len(T['regDue']), fRate=fRate, fValueRate=fValueRate))
    genN = max(0, genPlanned)
    times = []
    for _ in range(genN):
        r = self.rng.rnd()
        if r < 0.26:
            t = self.rng.range(700, 820)
        elif r < 0.50:
            t = self.rng.range(1040, 1195)
        else:
            t = self.rng.range(610, 1186)
        times.append(mround(clamp(t, 608, 1186)))
    times.sort()
    if times and times[0] > 612:
        times[0] = 605 + math.floor(self.rng.rnd() * 8)
        times.sort()
    if self.day == 1 and times and times[0] > 603:
        times[0] = 602 + math.floor(self.rng.rnd() * 2)   # v0.9.2: 1일차 첫 손님 10:02~10:03
        times.sort()
    T['genDue'] = times


def _sim_update_sim(self, gdt):
    self.clock += gdt
    T = self.today
    while T['genSpawned'] < len(T['genDue']) and self.clock >= T['genDue'][T['genSpawned']]:
        T['genSpawned'] += 1
        if len(self.customers) >= (self.tier_def().get('maxCustomers') or 16):
            T['miss'] += 1
            continue
        self.spawn_customer('general')
    for d in T['regDue']:
        if not d['spawned'] and self.clock >= d['at']:
            d['spawned'] = True
            self.spawn_customer(d['kind'], d['regId'], d['potIdx'])
    self.update_staff_actors(gdt)
    self.update_customers(gdt)
    for i in range(len(self.tickets) - 1, -1, -1):
        t = self.tickets[i]
        if t.state in ('cancelled', 'done'):
            self.tickets.pop(i)
    self._rep_tick_acc = getattr(self, '_rep_tick_acc', 0) + 1
    if self._rep_tick_acc >= self.rep_check_every:
        self._rep_tick_acc = 0
        self.check_rep_change()
    if self.clock >= CLOSE_MIN:
        self.clock = float(CLOSE_MIN)
        self.close_day()


def _sim_close_day(self):
    T = self.today; info = season_info(self.day)
    self._closed_flag = self.day
    leftOver = sum(1 for c in self.customers if not c.paid and c.state != 'leaveAngry')
    if leftOver > 0:
        T['miss'] += leftOver
        for c in self.customers:
            if not c.paid and c.state != 'leaveAngry':
                self.touch_major_miss(c)
    self.customers = []; self.queue = []; self.tickets = []; self.outQueue = []
    self.regBusy = None; self.wishBubbles = []
    for s in self.seats:
        s.custId = None; s.dirty = False
    for st in self.staff:
        a = self.actors.get(st.id)
        if a:
            a.job = None; a.state = 'idle'; a.carry = False; a.kdrop = None
    td = self.tier_def(); rd = self.rd_staff()
    wage = 0.0; wageFloor = 0.0; wageRes = 0.0; wageRd = 0.0
    for st in self.staff:
        if rd and st.id == rd.id:
            wage += td['wage']; wageRd += td['wage']
        elif self.on_floor(st):
            wage += td['wage']; wageFloor += td['wage']
        else:
            wage += self.reserve_wage_per(); wageRes += self.reserve_wage_per()
    rent = 0 if self.day <= 7 else td['rent']
    maint = self.fac_maint_total()
    cost = mround(T['ingredients']); revenue = T['revenue']
    branchProfit = self.branch_daily_profit()
    profit = mround(revenue - cost - wage - rent - maint + branchProfit)
    self.cash -= (cost + wage + rent + maint)
    self.cash += branchProfit
    missRecovered = 0
    stLv = self.fac_lv_of('kitchen', 'stove')
    if stLv and T['miss'] > 0:
        cap = FACILITY_DEFS['stove']['vals2'][stLv - 1]
        acc = (self.stoveFrac or 0) + cap
        rec = min(T['miss'], math.floor(acc))
        self.stoveFrac = mround((acc - rec) * 100) / 100.0
        if rec > 0:
            T['miss'] -= rec; missRecovered += rec
    served = T['served']; missed = T['miss']
    avgSpend = mround(revenue / served) if served else 0
    avgSat = mround(T['satSum'] / T['satN']) if T['satN'] else self.cumul['satAvg']
    # ---- 근속 성장 ----
    for st in self.staff:
        if not self.on_floor(st):
            continue
        worked = (st.today['cook'] + st.today['serve'] + st.today['order'] + st.today['clean']) > 0
        if not worked:
            continue
        st.tenureDays += 1
        steps = st.tenureDays // TENURE_DAYS_PER_STEP
        if steps > st.tenureSteps and st.tenureSteps < TENURE_MAX_STEPS:
            st.tenureSteps += 1
            key = 'speed' if st.role == 'kitchen' else ('charm' if st.role == 'hall' else 'sense')
            if st.stats[key] < STAT_CAP:
                st.stats[key] = min(STAT_CAP, mround(st.stats[key] + TENURE_STAT_GAIN))
    # ---- 단골 이탈 ----
    lrep = (self.rep.get('L', 0) or 0) / 100.0
    lapsesToday = 0
    mackerelCut = self.fac_mackerel_lapse_cut()
    pinCut = self.fac_pinboard_cut()
    wLapseCut = self.reg_lapse_cut_now()
    for i in range(18):
        pot = self.pots[i]
        if not pot.converted:
            continue
        defn = REGULAR_DEFS[i]
        wm = self.menu_by_id.get(defn['fav'])
        on = bool(wm and wm.unlocked and wm.active is not False)
        if on:
            if pot.favOffSince is not None:
                pot.favOffSince = None
            hz = POT_LAPSE_ON_MENU
        else:
            if pot.favOffSince is None:
                pot.favOffSince = self.day
            offDays = self.menu_bug_grace_days(pot, defn)
            hz = 0 if offDays <= 7 else POT_LAPSE_NO_WISH * min(3, (offDays - 7) / 2.5) * (1 - POT_LEFT_SEC * lrep)
        if hz > 0:
            hz *= (1 - mackerelCut) * (1 - pinCut) * (1 - wLapseCut)
        ps = T['potSat'].get(i)
        if ps is not None and ps < 55:
            hz *= 2
        if self.rng.rnd() < hz:
            pot.converted = False; pot.left = True; pot.lapses += 1
            pot.convDay = None; pot.convKind = None
            pot.visits = 0; pot.nonwishVisits = 0; pot.convVisits = 0
            lapsesToday += 1
    self.update_peak_regulars()
    rescue = False; ending = None
    if self.cash < 0:
        if not self.rescueUsed:
            self.rescueUsed = True; self.graceUntil = self.day + 7; self.cash += RESCUE_AMOUNT; rescue = True
            self.rescueDay = self.day
            self.events.append(dict(day=self.day, kind='rescue', amount=RESCUE_AMOUNT))
        else:
            self.ending = dict(kind='bankrupt', day=self.day, final=self.active_regulars(), peak=self.peakRegulars)
            self.endingKind = 'bankrupt'
            self.bankruptDay = self.day
            self.events.append(dict(day=self.day, kind='bankrupt'))
    if (not self.ending) and self.day >= END_DAY:
        # v0.9.1: 5년(60일) 엔딩 — 테마가 있으면 업태별 해피엔딩 3종, 없으면 정체/옛 명소/쇠퇴
        _th = self.theme or '0'
        kind = ('franchise' if _th == 'F' else ('local' if _th == 'L' else ('premium' if _th == 'P' else self.classify_idle_ending())))
        self.ending = dict(kind=kind, day=self.day, final=self.active_regulars(), peak=self.peakRegulars, theme=_th)
        self.endingKind = kind
    # ---- 누적 ----
    self.cumul['days'] += 1
    self.cumul['profit'] += profit
    if revenue > self.cumul['bestDay']:
        self.cumul['bestDay'] = revenue
    self.prevMissRate = missed / max(1, served + missed)
    self.servedTotal += served; self.missedTotal += missed
    ident2 = self.identity(); rep2 = self.rep_from_identity(ident2)
    prevGrade = self.repGrade
    if rep2['key'] != self.repKey:
        self.repKey = rep2['key']
    self.repGrade = rep2['grade']
    if rep2['grade'] > prevGrade:
        self.events.append(dict(day=self.day, kind='grade', grade=rep2['grade']))
    self.apply_tier_unlock()
    self.yesterday_served = served
    # ---- 지표 기록 ----
    facSnap = {s: dict(self.facilities[s]) for s in self.facilities}
    self.daily.append(dict(
        day=self.day, revenue=revenue, cost=cost, wage=wage, rent=rent, maint=maint, branchProfit=branchProfit,
        profit=profit, cash=self.cash, served=served, missed=missed, missRecovered=missRecovered,
        avgSpend=avgSpend, avgSat=avgSat, satN=T['satN'], tip=T['tip'], orders=T['orders'],
        regVisits=T['servedReg'], lapses=lapsesToday, regs=self.active_regulars(), peakRegs=self.peakRegulars,
        repF=self.rep.get('F', 0), repL=self.rep.get('L', 0), repP=self.rep.get('P', 0),
        repGrade=rep2['grade'], shopTier=self.shopTier, theme=self.theme,
        menus=sum(1 for m in self.menu if m.unlocked), tier2={'F': self.branch_tier2_open('F'), 'L': self.branch_tier2_open('L'), 'P': self.branch_tier2_open('P')},
        fac=facSnap, rescue=rescue, ending=(ending['kind'] if ending else None),
        q=sum(self.eff_quality(m) for m in self.unlocked_menus()) / max(1, len(self.unlocked_menus())),
    ))


for _name, _fn in list(globals().items()):
    if _name.startswith('_sim_') and not hasattr(Sim, _name[5:]):
        setattr(Sim, _name[5:], _fn)


# ============================================================================
#  봇 정책 (정석 적극 플레이) — 모든 active 팔에 동일 규칙, 업태/시설만 다름
# ============================================================================
INVEST_FROM_DAY = 8
INVEST_RESERVE = 120000
FAC_BUFFER = 80000
FAC_START_DAY = 16
HIRE_RESERVE = 80000
DEV_GUARD = 50000
CHANNEL_ORDER = [('headhunt', 120000), ('job', 55000), ('friend', 20000)]

ARMS = OrderedDict([
    ('idle', dict(active=False, branch=None, facilities=(), tap=False,
                  desc='방치 — 개발 0 · 시설 0 · 채용 0 · 말풍선 탭 없음')),
    ('active_no_fac', dict(active=True, branch=None, facilities=(), tap=True,
                           desc='적극 플레이(갈래 미지정 균형) · 시설 0 대조군')),
    ('active_F', dict(active=True, branch='F', facilities=(('assembly', 3), ('kiosk', 3), ('brandsign', 3)), tap=True,
                      desc='프랜차이즈 플레이 + F 3종(조립 라인·셀프 키오스크·브랜드 간판) Lv3')),
    ('active_L', dict(active=True, branch='L', facilities=(('coastal', 3), ('pinboard', 3), ('mackerel', 3)), tap=True,
                      desc='동네 맛집 플레이 + L 3종(해안 조리대·09 게시판·황금 고등어 간판) Lv3')),
    ('active_P', dict(active=True, branch='P', facilities=(('stove', 3), ('desk', 3), ('booth', 3)), tap=True,
                      desc='고급 레스토랑 플레이 + P 3종(정밀 스토브·전담 서비스 데스크·프리미엄 부스) Lv3')),
    # ---- 보조 팔 (질문 1·2 정밀 판정용) ----
    ('active_F_no_fac', dict(active=True, branch='F', facilities=(), tap=True, desc='F 플레이 · 시설 0 (시설 기여 분리용)')),
    ('active_L_no_fac', dict(active=True, branch='L', facilities=(), tap=True, desc='L 플레이 · 시설 0 (시설 기여 분리용)')),
    ('active_P_no_fac', dict(active=True, branch='P', facilities=(), tap=True, desc='P 플레이 · 시설 0 (시설 기여 분리용)')),
    ('active_L_no_pin', dict(active=True, branch='L', facilities=(('coastal', 3), ('mackerel', 3)), tap=True,
                             desc='L 플레이 + 해안 조리대·고등어 간판 Lv3 · 09 게시판 없음')),
    ('active_L_pin1', dict(active=True, branch='L', facilities=(('coastal', 3), ('mackerel', 3), ('pinboard', 1)), tap=True,
                           desc='L 플레이 + 09 게시판 Lv1 (나머지 L 2종 Lv3)')),
    ('active_L_pin2', dict(active=True, branch='L', facilities=(('coastal', 3), ('mackerel', 3), ('pinboard', 2)), tap=True,
                           desc='L 플레이 + 09 게시판 Lv2 (나머지 L 2종 Lv3)')),
    # ---- 풀강(Lv3) 기준 비교 팔: 1일차부터 전용 시설 3종 Lv3 완비 (취득비 0, 유지비 정상 부과) ----
    ('given_F', dict(active=True, branch='F', facilities=(), tap=True,
                     given_facs=(('assembly', 3), ('kiosk', 3), ('brandsign', 3)),
                     desc='F 플레이 · F 3종 Lv3 완비 가정 (취득비 면제·유지비 부과)')),
    ('given_L', dict(active=True, branch='L', facilities=(), tap=True,
                     given_facs=(('coastal', 3), ('pinboard', 3), ('mackerel', 3)),
                     desc='L 플레이 · L 3종 Lv3 완비 가정 (취득비 면제·유지비 부과)')),
    ('given_P', dict(active=True, branch='P', facilities=(), tap=True,
                     given_facs=(('stove', 3), ('desk', 3), ('booth', 3)),
                     desc='P 플레이 · P 3종 Lv3 완비 가정 (취득비 면제·유지비 부과)')),
    ('given_no_fac', dict(active=True, branch=None, facilities=(), tap=True,
                          desc='균형 플레이 · 시설 0 (풀강 비교용 대조군)')),
    # ---- 09 게시판 효용 (L 고정 조건): 해안 조리대 Lv3 + 고등어 간판 Lv3 + 게시판 없음/Lv1/Lv2 (Lv3=given_L) ----
    ('pin_given_0', dict(active=True, branch='L', facilities=(), tap=True,
                         given_facs=(('coastal', 3), ('mackerel', 3)),
                         desc='L 플레이 · 해안 조리대 Lv3 + 고등어 간판 Lv3 · 09 게시판 없음')),
    ('pin_given_1', dict(active=True, branch='L', facilities=(), tap=True,
                         given_facs=(('coastal', 3), ('mackerel', 3), ('pinboard', 1)),
                         desc='L 플레이 · 해안 조리대 Lv3 + 고등어 간판 Lv3 + 09 게시판 Lv1')),
    ('pin_given_2', dict(active=True, branch='L', facilities=(), tap=True,
                         given_facs=(('coastal', 3), ('mackerel', 3), ('pinboard', 2)),
                         desc='L 플레이 · 해안 조리대 Lv3 + 고등어 간판 Lv3 + 09 게시판 Lv2')),
])


def grant_facilities_lv3(sim, facs):
    """풀강(Lv3) 가정: 시설을 1일차부터 지정 레벨로 설치(취득비 미차감, 유지비는 매일 부과).
    간판(07/08)의 이미지 1회 부여(rep +12, facImage)는 실제 구매와 동일하게 반영."""
    for fid, lv in facs:
        d = FACILITY_DEFS[fid]
        sim.facilities[d['slot']] = dict(id=fid, lv=lv)
        sim.given_cost += sum(l['cost'] for l in d['levels'][:lv])
        if d.get('grantRep'):
            nv = d['vals'][lv - 1]
            sim.rep[d['grantRep']] = clamp(sim.rep.get(d['grantRep'], 0) + nv, 0, 100)
            sim.facImage = dict(key=d['grantRep'], val=nv)


def bot_tap_wish_bubbles(sim, arm):
    """active 플레이의 화면 탭: ① 첫 방문 배지('첫 방문 · 터치!') → 인사
    ② 희망 메뉴 말풍선 → serveWishDirect (직접 서빙 +5% 팁). v0.9.5는 인사 전 대접 불가."""
    if not arm['tap']:
        return
    # ① 첫 방문 인사 배지 탭 (탭 숏컷: 인사 직후 허용 상태면 희망 메뉴 말풍선도 바로 띄움)
    for c in sim.customers:
        if c.kind != 'potential' or c.potIdx is None:
            continue
        pot = sim.pots[c.potIdx]
        if pot is None or pot.left or pot.met:
            continue
        if c.state in ('outQueue', 'leaving', 'leaveAngry') or c.extLeave:
            continue
        if c.state == 'enter' and c.x < 0.02:
            continue
        pot.met = True; pot.discoveredDay = sim.day
        if c.state in ('queue', 'ordering', 'toSeat', 'waitSpot', 'waiting'):
            wm = sim.menu_by_id.get(c.wishId) if c.wishId else None
            if wm and wm.unlocked and wm.active is not False and not any(b['custId'] == c.id for b in sim.wishBubbles):
                sim.wishBubbles.append(dict(custId=c.id, menuId=wm.id))
    # ② 희망 메뉴 말풍선 직접 서빙
    if not sim.wishBubbles:
        return
    for b in list(sim.wishBubbles):
        c = None
        for x in sim.customers:
            if x.id == b['custId']:
                c = x; break
        sim.wishBubbles.remove(b)
        if c is not None:
            sim.serve_wish_direct(c)


def _bot_cheapest_choice(sim, defn):
    aff = [c for c in defn['choices'] if sim.cash >= c['cost']]
    pool = aff if aff else defn['choices']
    return min(pool, key=lambda c: (c['cost'], 'FLP'.index(c['key']) if c['key'] in 'FLP' else 9))


def crisis_reserve(sim):
    """위기 예고(발생 3일 전)를 본 뒤에는 최소 선택지 비용 + 1.5만을 남겨 둔다 — 비활성 소프트락 회피."""
    if sim.crisis and not sim.crisis.get('resolved'):
        defn = sim.crisis_def()
        if defn:
            return min(c['cost'] for c in defn['choices']) + 15000
    return 0


ROLE_KEYS_BRANCH_ORDER = BRANCH_KEYS


def bot_crisis(sim, arm):
    """위기 선택 — 업태 해법이 (비용+1만) 여유 안이면 업태 해법, 아니면 감당 가능한 최저 비용.
    어떤 선택지도 감당 못 하면 None → 소프트락(진행 불가)으로 기록."""
    if not (sim.today.get('crisisDue') and sim.crisis and not sim.crisis['resolved']):
        return None
    defn = sim.crisis_def()
    if defn is None:
        return None
    ch = None
    if arm['branch']:
        for c in defn['choices']:
            if c['key'] == arm['branch'] and sim.cash >= c['cost'] + 10000:
                ch = c; break
    if ch is None:
        minC = min(c['cost'] for c in defn['choices'])
        aff = [c for c in defn['choices'] if sim.cash >= c['cost'] or c['cost'] == minC]
        if aff:
            ch = min(aff, key=lambda c: (c['cost'], 'FLP'.index(c['key']) if c['key'] in 'FLP' else 9))
    if ch is None:
        return None
    if sim.choose_crisis(ch['key']):
        return ch['key']
    return None


def bot_pick_applicant(sim, batch, role):
    best_i = 0; best_key = None
    for i, c in enumerate(batch):
        key = (c['apt'].get(role, 0), sum(c['stats'].values()))
        if best_key is None or key > best_key:
            best_key = key; best_i = i
    return best_i


def next_facility_goal(sim, arm):
    """남은 시설 계획 중 가장 싼 '다음 레벨' 비용 + FAC_BUFFER (없으면 0)."""
    g = None
    for fid, maxlv in arm['facilities']:
        d = FACILITY_DEFS[fid]
        c = sim.fac_next_cost(d['slot'], fid, maxlv)
        if c is None:
            continue
        if g is None or c + FAC_BUFFER < g:
            g = c + FAC_BUFFER
    return 0 if g is None else g


def bot_buy_facilities(sim, arm):
    acts = []
    if sim.day < FAC_START_DAY:
        return acts
    while True:
        best = None
        for fid, maxlv in arm['facilities']:
            d = FACILITY_DEFS[fid]
            c = sim.fac_next_cost(d['slot'], fid, maxlv)
            if c is None:
                continue
            if sim.cash >= c + max(FAC_BUFFER, crisis_reserve(sim)):
                if best is None or c < best[0]:
                    best = (c, d['slot'], fid)
        if best is None:
            return acts
        if not sim.buy_facility(best[1], best[2]):
            return acts
        acts.append(('facility', best[1], best[2]))


def bot_invest(sim, arm):
    acts = []
    if sim.day < INVEST_FROM_DAY:
        return acts
    branch = arm['branch']

    def allowed(m):
        return (branch is None) or (m.attr == branch)

    goal = next_facility_goal(sim, arm)
    reserve = max(INVEST_RESERVE, goal)
    owned = [m for m in sim.menu if m.unlocked and m.active is not False and allowed(m)]
    # 1) 중복 합성 (가장 싼 별 업)
    while True:
        cands = [m for m in owned if sim.can_fuse(m)]
        if not cands:
            break
        cands.sort(key=lambda m: (m.stars, m.base), reverse=True)
        if sim.cash - FUSION_COST < reserve:
            break
        if not sim.fuse_menu(cands[0].id):
            break
        acts.append(('fuse', cands[0].id))
    # 2) 레시피 투자 (주력 top3 메뉴)
    top3 = sorted(owned, key=lambda m: (m.pop, m.base), reverse=True)[:3]
    while True:
        cands = [m for m in top3 if m.quality < 100]
        if not cands:
            break
        cands.sort(key=lambda m: (m.pop, -m.quality), reverse=True)
        m = cands[0]
        c = sim.recipe_cost(m)
        if sim.cash - c < reserve:
            break
        if not sim.invest_recipe(m.id):
            break
        acts.append(('recipe', m.id))
    # 3) 직접 강화 (top3, 별<3)
    while True:
        cands = [m for m in top3 if m.stars < 3]
        if not cands:
            break
        cands.sort(key=lambda m: (m.stars, m.base), reverse=True)
        if sim.cash - DIRECT_COST < reserve:
            break
        if not sim.direct_strengthen(cands[0].id):
            break
        acts.append(('direct', cands[0].id))
    return acts


def bot_exchange_cards(sim, arm):
    """v0.9.5 메뉴 카드 교환 — 중복 카드 3장이 모이면 그 팔의 미보유 기본(1단) 메뉴 1개와 교환.
    교환이 불가능하면(3장 미만·대상 갈래 기본 메뉴 완보유) 카드를 합성 재료로 남겨 둔다."""
    acts = []
    if sim.card_count() < 3:
        return acts
    picks = sim.card_pickables()
    target = arm['branch'] or sim.rdTarget
    if target:
        picks = [mid for mid in picks if MENU_DEF_BY_ID[mid].get('attr') == target]
    if not picks:
        return acts
    picks.sort(key=lambda mid: (MENU_DEF_BY_ID[mid]['base'], MENU_DEF_BY_ID[mid]['pop']), reverse=True)
    mid = picks[0]
    if sim.exchange_cards(mid):
        acts.append(('exchange', mid))
    return acts


def bot_morning(sim, arm):
    """하루 시작(문 열기 전) 행동 — index.html 의 함수들을 플레이어 입력 순서대로 호출.
    sim.bot_actions 에 실행한 입력 기록을 남긴다(실엔진 교차검증용)."""
    acts = []
    sim.bot_actions = acts
    if not arm['active']:
        # 방치도 위기 모달은 지나가야 하므로 최저 비용 선택지만 고름
        if sim.today.get('crisisDue') and sim.crisis and not sim.crisis['resolved']:
            defn = sim.crisis_def()
            ch = _bot_cheapest_choice(sim, defn)
            if sim.choose_crisis(ch['key']):
                acts.append(('crisis', ch['key']))
            else:
                sim.stuck_day = sim.day
        return acts
    # 1) 위기 대응
    ck = bot_crisis(sim, arm)
    if ck:
        acts.append(('crisis', ck))
    elif sim.today.get('crisisDue') and sim.crisis and not sim.crisis['resolved']:
        # 어떤 해법도 감당 불가 → 실엔진은 선택지 전부 비활성 + 닫기 없음(소프트락)
        sim.stuck_day = sim.day
        return acts
    # 2) 튜토리얼(D1): 무료 지인 채용 → 연구 담당 지정 → 무료 개발(성공 확정)
    if sim.bang_tut_step() == 1:
        batch = sim.applicants_for_channel('friend', sim.day, 0)
        idx = max(range(len(batch)), key=lambda i: (batch[i]['stats']['sense'], sum(batch[i]['stats'].values())))
        if sim.hire_candidate('friend', idx, batch):
            acts.append(('hire', 'friend', idx))
    if sim.bang_tut_step() == 2 and sim.tutHireId:
        if sim.set_duty(sim.tutHireId, 'research'):
            acts.append(('setDuty', sim.tutHireId, 'research'))
    if arm['branch'] and sim.rd_staff() is not None and sim.rdTarget != arm['branch']:
        sim.rdTarget = arm['branch']
        acts.append(('rdTarget', arm['branch']))
    # 3) 채용 (빈 1층 자리가 열렸을 때만 — 예비 채용 없음)
    if sim.hireDay != sim.day:
        vac = sim.role_vacancy()
        if vac and len(sim.staff) < sim.staff_cap_total():
            ch = None
            for ch_id, ch_cost in CHANNEL_ORDER:
                if sim.cash >= ch_cost + HIRE_RESERVE:
                    ch = ch_id; break
            if ch:
                batch = sim.applicants_for_channel(ch, sim.day, 0)
                idx = bot_pick_applicant(sim, batch, vac)
                if sim.hire_candidate(ch, idx, batch):
                    acts.append(('hire', ch, idx))
    # 4) 메뉴 개발 (하루 1회)
    if sim.devDay != sim.day:
        rates = sim.dev_rates()
        tutFree = sim.bang_tut_step() == 3 and not sim.tutDone
        free = (sim.freeDevDay == sim.day) or tutFree
        cost = 0 if free else rates['cost']
        if sim.cash >= cost + max(DEV_GUARD, crisis_reserve(sim)):
            res = sim.develop_menu()
            acts.append(('develop',))
    # 4.5) 메뉴 카드 교환 (중복 3장 → 미보유 기본 메뉴 1개, v0.9.5)
    acts.extend(bot_exchange_cards(sim, arm))
    # 5) 시설 구매/업그레이드
    acts.extend(bot_buy_facilities(sim, arm))
    # 6) 프랜차이즈 지점
    if arm['branch'] == 'F':
        for idx in (0, 1):
            if sim.branch_eligible(idx)['ok']:
                if sim.open_branch(idx):
                    acts.append(('branch', idx))
    # 7) 투자 (합성 → 레시피 → 직접 강화)
    acts.extend(bot_invest(sim, arm))
    return acts


# ============================================================================
#  1런 실행 + 지표
# ============================================================================
def run_one(args):
    seed, arm_name, days, rep_every = args
    arm = ARMS[arm_name]
    sim = Sim(seed)
    sim.rep_check_every = rep_every
    if arm.get('given_facs'):
        grant_facilities_lv3(sim, arm['given_facs'])
    for day in range(1, days + 1):
        sim.day = day
        sim.start_day()
        bot_morning(sim, arm)
        if sim.stuck_day == sim.day:
            # 위기 선택지 전부 비활성(현금 < 최소 비용) → 실엔진은 그날을 시작할 수 없다
            sim.endingKind = 'stuck'
            break
        g = 0
        while not (sim.clock >= CLOSE_MIN and sim._closed_flag == sim.day) and g < 4000:
            sim.update_sim(0.4)
            bot_tap_wish_bubbles(sim, arm)
            g += 1
            if sim.ending is not None:
                break
        if sim.ending is not None:
            break
    return extract_run(sim, arm_name, days)


def _sim_today_closed(self):
    return self.clock >= CLOSE_MIN and self.today is not None and self._closed_flag == self.day


def extract_run(sim, arm_name, days):
    dl = sim.daily
    nd = len(dl)
    n_served = sum(d['served'] for d in dl)
    rev = sum(d['revenue'] for d in dl)
    prof = sum(d['profit'] for d in dl)
    satN = sum(d['satN'] for d in dl)
    sat_sum = sum(d['avgSat'] * d['satN'] for d in dl)
    # 시설 완성일 (계획된 시설이 모두 목표 레벨 도달한 첫 날)
    arm = ARMS[arm_name]
    fac_done_day = None
    if arm['facilities']:
        for d in dl:
            fac = d['fac']
            ok = True
            for fid, maxlv in arm['facilities']:
                slot = FACILITY_DEFS[fid]['slot']
                f = fac.get(slot)
                if (not f) or f['id'] != fid or f['lv'] < maxlv:
                    ok = False; break
            if ok:
                fac_done_day = d['day']; break
    first30 = dl[:30]
    exch = [e for e in sim.events if e['kind'] == 'exchange']
    fuses = [e for e in sim.events if e['kind'] == 'fuse']
    recipes = [e for e in sim.events if e['kind'] == 'recipe']
    directs = [e for e in sim.events if e['kind'] == 'direct']
    crisis_choices = [e for e in sim.events if e['kind'] == 'crisis_choice']
    branch_days = sorted(b['day'] for b in sim.branches)
    return dict(
        arm=arm_name, seed=sim.seed, days_completed=nd,
        bankrupt=(sim.endingKind == 'bankrupt'), bankrupt_day=sim.bankruptDay,
        stuck=(sim.endingKind == 'stuck'), stuck_day=sim.stuck_day,
        ending=sim.endingKind, happy_ending=(sim.endingKind in ('franchise', 'local', 'premium')),
        rescue_used=bool(sim.rescueUsed), rescue_day=sim.rescueDay,
        final_cash=sim.cash, cum_revenue=sim.cumul['revenue'], cum_profit=sim.cumul['profit'],
        avg_profit_per_day=(prof / nd) if nd else 0,
        cum_cost=sum(d['cost'] for d in dl), cum_wage=sum(d['wage'] for d in dl), cum_rent=sum(d['rent'] for d in dl),
        cum_maint=sum(d['maint'] for d in dl), cum_branch=sum(d['branchProfit'] for d in dl),
        cum_tip=sum(d['tip'] for d in dl),
        served=n_served, missed=sum(d['missed'] for d in dl), miss_recovered=sum(d['missRecovered'] for d in dl),
        avg_spend=(rev / n_served) if n_served else 0,
        avg_sat=(sat_sum / satN) if satN else 0,
        avg_sat_daily=(sum(d['avgSat'] for d in dl if d['satN']) / max(1, sum(1 for d in dl if d['satN']))),
        missed_per_day=(sum(d['missed'] for d in dl) / nd) if nd else 0,
        served_per_day=(n_served / nd) if nd else 0,
        regulars_final=sim.active_regulars(), regulars_peak=sim.peakRegulars,
        regular_visits=sim.cumul['regularVisits'], lapses=sum(d['lapses'] for d in dl),
        grade=sim.repGrade, repF=sim.rep.get('F', 0), repL=sim.rep.get('L', 0), repP=sim.rep.get('P', 0),
        theme=sim.theme, transform_day=sim.transformDay, transform_cause=sim.transformCause,
        menus=sum(1 for m in sim.menu if m.unlocked), hidden_menus=sum(1 for m in sim.menu if m.unlocked and m.hidden),
        fac_spend=sim.facSpend, fac_given_cost=sim.given_cost, fac_done_day=fac_done_day,
        fac_final={s: dict(sim.facilities[s]) for s in sim.facilities},
        pinboard_lv=sim.fac_pin_lv(), pin_conv=sim.pinConvCount, pin_tip=sim.pinTipTotal,
        branch_n=len(sim.branches), branch_open_days=branch_days,
        branch2_day=(branch_days[0] if len(branch_days) >= 1 else None),
        branch3_day=(branch_days[1] if len(branch_days) >= 2 else None),
        shop_tier=sim.shopTier, staff_n=len(sim.staff),
        dev_ok=sum(1 for e in sim.events if e['kind'] == 'dev'), dev_fail=sum(1 for e in sim.events if e['kind'] == 'devfail'),
        exchange_n=len(exch), exchange_menus=[e['menu'] for e in exch],
        fuse_n=len(fuses), fuse_spend=sum(e.get('cost', 0) for e in fuses),
        recipe_n=len(recipes), recipe_spend=sum(e.get('cost', 0) for e in recipes),
        direct_n=len(directs), direct_spend=sum(e.get('cost', 0) for e in directs),
        crisis_choices=crisis_choices, crisis_n=len(crisis_choices),
        crisis_zero_n=sum(1 for e in crisis_choices if e.get('cost', 0) == 0),
        crisis_zero_ok=(any(e.get('cost', 0) == 0 for e in crisis_choices) and sim.endingKind != 'bankrupt'),
        # 30일(1년차) 시점 지표
        d30_cash=(first30[-1]['cash'] if len(first30) == 30 else None),
        d30_profit=sum(d['profit'] for d in first30),
        d30_revenue=sum(d['revenue'] for d in first30),
        d30_survived=(nd >= 30 and not (sim.bankruptDay is not None and sim.bankruptDay <= 30)
                      and not (sim.stuck_day is not None and sim.stuck_day <= 30)),
        bank_by_30=(sim.bankruptDay is not None and sim.bankruptDay <= 30),
        rescue_by_30=(sim.rescueDay is not None and sim.rescueDay <= 30),
        theme_by_30=any(d['theme'] != '0' for d in first30),
        # 마지막 10일 평균 일 이익
        last10_profit=sum(d['profit'] for d in dl[-10:]) / max(1, len(dl[-10:])),
        daily=[(d['day'], round(d['revenue'], 1), round(d['profit'], 1), round(d['cash'], 1), d['served'], d['missed'],
                d['avgSat'], round(d['avgSpend'], 1), d['regs'], d['repGrade'], d['theme'],
                d['repF'], d['repL'], d['repP'], d['lapses']) for d in dl],
        events=[e for e in sim.events if e['kind'] in ('theme', 'tier', 'rescue', 'bankrupt', 'grade', 'branch', 'exchange')],
    )
