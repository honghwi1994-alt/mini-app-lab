# STARFALL GARDEN v2.1.7 — 신규 6종×5프레임 VFX · 칩 팝업 일시정지 · 보스 레일/SAVE! · 보스 HUD 1줄 · 게이트 경사 통일 · 플리퍼 잔상 제거

- 날짜: 2027-01-01
- 앱: `0c654c5f-6796-46e3-89fc-91e4f32a9400` (라이브 배포 완료, 제목 `STARFALL GARDEN v2.1.7`)
- 기준: v2.1.6 (`index.html` md5 `40aef8f080b7a50ab4a52cc5ecb4afbb`, GitHub 코드 `7e7482f` · 리포트 `9b76b68`)
- 결과물: **v2.1.7** `index.html` md5 **`4aac4b3dd12f8745cd697ac2ea737ef5`** (62,853 B) · 폴더 **66파일 2,416,770 B** (배포 63파일 + 페이지 1 + 문서 2 · `README.md`/`BACKLOG.md` 는 배포 시 형식 제외)
- 검증: quickjs `gate_v217.py` **67/67 PASS** · Playwright `pw_v217.py` **33/33 PASS**(390×650·712·844@2x, 콘솔/페이지 에러 0, 에셋 200 OK, 아트 41/41) · bench D 30초 **R p95 0.4ms / max 0.8ms · P p95 0.1 / max 0.2 · U p95 0.1 / max 0.2ms · over20ms 0** · 스크린샷 6장 `tmp/starfall-v217/01~06`
- 불변 확인: `MAX_DPR = 1.5` · `imageSmoothingEnabled = false` · `shadowBlur` 코드 0 · `phase1/` diff 0줄 · `effects.js`/`synergy.js`/`rewards.js`/`v2data.js`/`minicards.js` md5 동일(무수정) · 17종 효과 테이블·판정 로직 무수정

---

## 1. 수정 파일 · 핵심 변경점

| 파일 | 핵심 변경 |
|---|---|
| `art_vfx_*.webp` | **구 12장 삭제**(explosion/chaos/bumper 0~3, 110,356 B) → **신규 6종 × 5프레임 30장**(254,104 B · 72/96/80/88/160/120 world · WebP q88). 원본 셀 경계에 잘렸던 7프레임(strong f2 · bumper f3 · combo f1·f5 · multiball f3·f4·f5)은 잘린 변 가장자리 알파 페이드(깊이 12~26 source px, smoothstep)로 자연 마감 |
| `starfallArt.js` | `VFX_N 4→5` · `VFX_KINDS = ['normal','strong','bumper','combo','trail','multiball']` · `VFX_SIZES {72,96,80,88,160,120}` 로더(파일명 `art_vfx_<kind>_<0..4>.webp`) · 총 로드 41장(공·플리퍼·시설 9 + VFX 30) |
| `render.js` | ① **`VFX_SHEET` 6종 스펙**(n 5 · size · growFrom→growTo · alpha · fadeAt 0.55~0.62) + **`drawVfxSheet`** 5프레임 `f=vk*(N−1)` smoothstep 크로스페이드 + ease-out 팽창 + 후반 페이드아웃 · `trail` 은 `opts.angle` 로 진행 방향 회전하고 프레임별 공 코어(`TRAIL_HEAD_PX [-107.3,-59.2,-3,51.8,77.6]` px)를 앵커에 맞춤 · `VFX_CAP` 종류별 동시 재생 상한 · **트리거 6종**: `normal` 타깃 실타격(72·0.30s) · `strong` 슬링 실타격(96)·보스 약점(96)·장갑/연쇄 폭발·L27/R20/S13 · `bumper` 범퍼 실타격(80·0.38s) · `combo` ×3↑ 팝업·×5/×10 마일스톤·L26(88) · `trail` 공 속도 ≥560 world/s 에서 0.085s 간격(160·0.20s) · `multiball` 발동(120·0.55s, 보스는 상단 띠 300) · `spawnDotBurst` → `strong` 래퍼(0.34s) + 잔여 스파크 5개 유지 ② **플리퍼 잔상 게이트**: `case 'flipper'` 는 `f.fxHit` 일 때만 `flipperFlash` ③ **궤적 속도 게이트**: 별빛 점 꼬리 240 world/s 미만은 기록 즉시 삭제, `trail` VFX 560 미만 0 ④ **가로 충전 바 삭제**(`floorY−8` 트랙·채움 fillRect 제거, `laneW`/`charge` 제거) ⑤ **하단 경계 페이드**: 캔버스 월드 `crop.y1−30 world → #05080F` 그라데이션 + 712·844 처럼 스테이지가 아트보다 긴 화면은 아트 아래 여백까지 `#05080F` 로 이어 마감 |
| `physics.js` | ① **`STAGE_TABLES[4].railPolys`**: `bg_boss.webp`(675×1200 · 1.5 px/world) 실측을 400-basis(×sx 1.125)로 넣은 좌/우 2개 폴리곤(보스 inlane 세그먼트 74개) — 좌 [57.2,540]…[121.3,669.5] · 우 [320.6,540]…[268,669] (우측 굽힘은 슬링 지지변과의 쐐기 끼임 제거를 위해 입구를 4 world 넓게 조정) ② **게이트 경사 통일(본 판 왼쪽 낮음)**: Stage 2 `[[357.7,209.0],[385.0,202.0]]`(기존 205/202) · Stage 3 `[[358.7,186.0],[383.0,178.0]]`(기존 186/199.3 역경사) · Stage 1 `[[356,207],[385,199]]`·보스 `[[351.5,289],[377,281]]` 유지 → 4스테이지 모두 `ay > by` ③ **`g.open = true` 강제 재개방 삭제** → `GATE_POCKET_STUCK_T` 경과 시 `pocketBall.vx = −380 · vy = −820`(vx<0 · vy<=0) 넛지 + `gate{phase:'nudge', pocketNudge:true, open:false}` 이벤트(레인은 열지 않음) |
| `collision.js` | `FLIPPER_FX_MIN_POWER = 170` · `isFlipperFxHit(ev) = ev.rising && ev.power >= 170` · `onFlipper` flash 에 `rising/active/power/fxHit` 기록(물리 반발·콤보 초기화·`onRealHit(active)` 로직 불변) · 상수·함수 export |
| `main.js` | `onChipPop(open)` 핸들러 + `chipPause`/`pausedByChip` 상태 · 프레임 루프 `!chipPause` · `isPaused()` 에 포함 · `isChipPaused/isPausedByChip` 노출 · `onChipPop(false)` 는 `pausedByChip && !manualPause && !paused && !codexPause` 일 때만 재개 · `playSounds` flipper 사운드는 `f.fxHit` 일 때만 |
| `ui.js` | `showChipDetail()`: **새로 열릴 때만**(`!wasOpen`) `onChipPop(true)` + `#chipPopNow` 에 `⏸ 일시정지 중 — 닫으면 계속` · `hideChipDetail()`: **열려 있던 때만** `onChipPop(false)` · `openCodex()` 는 `hideChipDetail()` → `onCodex(true)` 순서 유지 · `updateHud()`: `#scoreRow` 재배치(insertBefore) 제거, 항상 `objRow` 안 · `#hud[data-boss]` 속성만 갱신 |
| `index.html` | 버전/타이틀 `v2.1.7` · 보스 HUD 1줄 CSS(`#hud[data-boss="1"] #objWrap flex 1 1 auto · #objText 10px · #scoreVal 20px · #scoreGoal display:none` · `#hud > #scoreRow` 규칙 삭제) · `#chipPopNow`/`.cpPauseIc` CSS · `#chipPop` 안에 `#chipPopNow` 추가 |
| `README.md` / `BACKLOG.md` | README 제목·v2.1.7 요약·`현재 v2.1.7 도 1.5` · BACKLOG §27 |
| 변경 없음 | `effects.js`·`synergy.js`·`rewards.js`·`v2data.js`·`minicards.js`·배경 4종·`s_*` 5종·`bench.js`·기존 아트 11종 |

---

## 2. 요구사항 반영 확인

### [1] 신규 6종 × 5프레임 VFX 스프라이트 시트 교체
- 소스 `tmp/vfx-sheet-preview/frames/` 30장을 그대로 편입(투명 WebP · 검은 테두리 0 · 십자·워터마크 제거 상태). 잘린 7프레임만 알파 페이드 후 WebP q88 재저장 → 30장 **254,104 B**.
- `starfallArt.js` `VFX_N=5`·6종·크기(캔버스×0.5 world: 144→72 · 192→96 · 160→80 · 176→88 · 320→160 · 240→120) · `render.js` 공용 `drawVfxSheet` 가 `f=vk*(N−1)` → `smoothstep(t)=t²(3−2t)` 로 인접 프레임 두 장을 겹쳐 그리고(현재 `alpha(1−s)` + 다음 `alpha·s`), ease-out 팽창 `g0+(g1−g0)(1−(1−vk)^2.2)`, `fadeAt` 이후 `alpha 1→0` 감쇠, `imageSmoothingEnabled=false`·`shadowBlur 0` 유지.
- 트리거(실플레이 검증):
  - **normal** 타깃 실타격 72 world/0.30s · **strong** 슬링 실타격 96/0.32s + 보스 약점 96/0.34s + 장갑·연쇄·시설 폭발·L27/R20/S13 · **bumper** 범퍼 실타격 80/0.38s · **combo** ×3↑ 콤보 팝업 및 ×5/×10 마일스톤 88~104/0.34~0.44s + L26 · **trail** 공 속도 ≥560 world/s 0.085s 간격 160 world/0.20s(진행 방향 회전·공머리 앵커) · **multiball** 멀티볼 발동 120/0.55s.
  - 보스전(6구간)은 기존 전용 레이어 규칙 유지: 상단 띠(범퍼 윗선−2 위)에 `strong`(약점)·`combo`(보스 점수 팝업)·`trail`(상단 통과분)만 그리고, 범퍼/타깃/슬링 아래쪽 VFX 는 일반 레이어와 동일하게 보스에서는 숨김.
- 검증(PW P1-5~7): forced flash + 빠른 공에서 `vfxDrawStats.kinds {bumper:102, normal:72, strong:40, multiball:66, trail:72, combo:10}` · `blended 306` · 05 합성 프레임에서 6종 각 22회 draw/블렌드. 01·03(보스)·02 스크린샷에서도 신규 시트 확인.
- 잘린 7프레임 처리: strong f2(위 16·아래 12) · bumper f3(아래 16) · combo f1(아래 22) · combo f5(아래 26) · multiball f3(위 22) · multiball f4(위 18·아래 22) · multiball f5(위 20·아래 20·오른 16) — content 경계 기준 smoothstep 알파 페이드로 하드 컷 제거(전/후 비교 `tmp/starfall-v217/vfx_clip_faded.png`).

### [2] 칩 팝업 열면 자동 일시정지 / 닫으면 재개
- `showChipDetail()` 이 팝업을 새로 열 때 `UI.handlers.onChipPop(true)` → main: `chipPause=true`, `pausedByChip = !manualPause && !paused`, 입력 해제. 프레임 루프가 `!chipPause` 로 멈춰 `run.time` 이 동결.
- `hideChipDetail()` 은 팝업이 실제로 열려 있던 경우에만 `onChipPop(false)` → `chipPause=false`, **`pausedByChip===true` 일 때만** 재개(`last=0; acc=0`, `releaseAll`).
- 수동 일시정지(⏸) 중 팝업을 열었다 닫으면 `pausedByChip=false` 이므로 **강제 재개하지 않는다**(manualPause 유지). 팝업에서 도감으로 넘어가면 `hideChipDetail()` 이 칩 상태를 정리한 뒤 `onCodex(true)` 가 `codexPause` 를 세우고, 도감을 닫으면 `codexPause=false` 로 재개된다.
- 검증(PW P2-1~4): 열림 → `paused/chip/byChip true` · 500ms 후 `run.time` 동일(2.2167→2.2167) · 닫힘 → `paused false`·시간 진행(2.2167→…) · 수동 일시정지 중 `byChip false`·닫아도 `manual true` 유지 · 팝업→도감 `codex true/chip false/byChip false`·도감 닫힘 → 재개. 팝업 하단 `⏸ 일시정지 중 — 닫으면 계속` 표시(02 스크린샷).

### [3] 보스전 좌/우 인레인·아웃레인 분리 레일(`railPolys`) + 왼쪽 `SAVE!` 판정
- `bg_boss.webp` 675×1200(1.5 px/world)을 색 분할·컨투어 실측해 좌/우 레일 어셈블리 외곽을 폴리곤으로 옮기고 400-basis(÷1.125)로 `STAGE_TABLES[4].railPolys` 에 추가 — 보스 inlane 세그먼트 **74개**(S1 24 · S2 30 · S3 33).
- 우측 레일 굽힘(≈x 300~365 world)이 슬링 지지변 모서리 `(336.4,598)` 과 21 world 틈으로 좁아져 공이 V자로 끼던 문제를 스윕 실측으로 발견 → 우측 박판 굽힘 구간을 4 world 바깥으로 넓혀 입구 23~25 world 확보(같은 스윕 재실행에서 정체 0).
- `kickback` 스케일 실측: `cx 47.25 · cy 612 · moon(47.25,612) · triggerY 590 · xMax 60.75 · startX 83.25 · startY 556 · vx 191.25 · speed 1150`. 채널의 공 중심 가능 범위는 `[벽 27.2+r10=37.2, 레일 63.3−r10=53.3]` → `xMax 60.75` 로 전체 커버, `triggerY 590` 은 채널 바닥 굽음(≈640)·레일 상단(536) 안쪽. 발사점 (83.25,556)은 레일(69)과 슬링(97.3) 사이 인레인 → 상승해 레일 상단(536) 위로 필드 진입.
- 검증(gate C3·C4, PW P3-1·P3-2):
  - **왼쪽 아웃레인 투입 30회**(채널 10지점 x 37.6~53.0 × 입사 속도 120/400/900): `kickbackSave` 플래시 **30/30**, `SAVE!` 배너 **30/30**, 구제 후 메인 필드(y≤420) 도달 **30/30**, 끼임 0 · OOB 0 · NaN 0.
  - 레일 반사 4/4(좌·우 캡 + 좌·우 박판 모두 공을 받아냄) · 보스 스윕 35~385(10 간격 36회) 정체(>1.5s) **0** · 4초 내 전부 드레인/이동.
  - 보스 봇 6판(40초 상한): **끼임 0 · NaN 0 · OOB 0 · kickback SAVE 6/6**(maxSlow 0.17s).
  - PW 04: 보스전에서 왼쪽 아웃레인에 공 투입 → `kickbackStats.saves=1` · `save` 팝업 `SAVE!` · 공 y 485.9(vy −1094) → y 379.9 상승 확인(스크린샷 `04-boss-kickback-save.png`).

### [4] 보스전 HUD `HP + 점수` 1줄 압축 + 하단 경계 마감
- `ui.js` 의 `#scoreRow` 재배치 제거 → `#scoreRow` 는 항상 `#objRow` 안. `index.html` 에서 `#hud > #scoreRow` 별도 줄 규칙과 `#objWrap flex:1 1 100%` 를 제거하고 보스 전용 `#objText 10px · #scoreVal 20px · gap 6px · #scoreGoal 숨김` 으로 압축.
- 실측(650/712/844): 일반전·보스전 모두 HUD **3줄·70px**(hrow 19 + objRow 20 + effectChips 28 + 패딩). 보스전 `HP 50 / 60` + 바(scaleX 0.833) + `615` 가 `objRow` 안 같은 줄(세로 중심 차 ≤3px, 실측 0). 스크린샷 `03-boss-battle-650.png`.
- 하단 경계: 캔버스 마지막 30 world(보스 뷰 745~775 · 일반 770~800)를 `#05080F` 로 페이드하고, 712·844 처럼 스테이지가 월드보다 긴 화면은 아트 하단(800/775) 아래 빈 여백까지 `#05080F` 로 이어 마감. 3뷰포트 모두 캔버스 최하단 행 **rgb(5,8,15)**, 그 위(아트 하단−60 world)는 보드 톤으로 밝음(PW P1-2·P4-3·V712-2·V844-2).

### [5] 발사 게이지 중복 제거
- `render.js` 의 v1.9.0 가로 충전 바(`lnP.dividerX+4, lnP.floorY−8, laneW, 4.5` 트랙 + `laneW*charge` 채움) 삭제. `drawLaneLaunch` 의 세로 게이지(`gx=dividerX+3.2 · gw 5.0 · gTop floorY−84 · gBot floorY−34 · fillRect(gx, gBot−hh, gw, hh)`)만 유지.
- 검증: 차징 중 `fillRect` 호출 계측(PW P5-1/2) — 가로 바 트랙/채움 **0회**, 세로 게이지 **19회**(charge 0.51) · 스크린샷 `01-stage1-normal-650.png`(차징 상태, 세로 게이지만 표시).

### [6] 원웨이 게이트 경사 본 판(왼쪽) 방향 통일 + 강제 재개방 제거
- 4스테이지 게이트 최종(스케일 후): S1 (422.0,207)→(456.3,199) · S2 (453.2,209)→(487.8,202) · S3 (420.7,186)→(449.2,178) · Boss (395.4,289)→(424.1,281) — 모두 **왼쪽(본 판)이 낮음**(`ay > by`).
- `updateLaneGate` 에서 닫힌 게이트 위 정체 시 `g.open = true` 를 삭제, `vx = −380 · vy = −820` 넛지로 교체(레인은 열지 않음). 넛지 속도는 아치 채널을 타고 본 판으로 넘어갈 만큼(≈0.12s 내 `x < dx−28` 탈출) 실측으로 정함(초기 −320/−240 은 아치에 튕겨 되돌아와 32/32 실패 → −380/−820 으로 32/32 성공).
- 검증(gate C5·C5b):
  - **4스테이지 × 30발 = 120런**: 게이트 닫힘 30/30/30/30 · 열림 재발생 **0** · 강제 개방 **0** · 닫힘 후 레인 재진입 **0** · 게이트 위 정체(>0.8s) **0** · 조기 폐쇄 0 · OOB 0 · NaN 0 · 넛지 발동 6회(전부 탈출, `maxMinY` 23/30/69/161 < 170).
  - **닫힌 게이트 위 정지 공 32케이스**(4스테이지 × 8위치): 0.35s 후 넛지 `vx −380(<0) · vy −820(≤0)` **32/32** · 게이트 재개방 **0** · 2초 내 탈출 **32/32**.
  - 정적: `updateLaneGate` 안에 `g.open = true` 없음, 넛지 이벤트 `open:false`.

### [7] 플리퍼에 공이 닿기만 해도 생기는 잔상 수정
- 원인: `collision.onFlipper` 가 플리퍼 접촉(`−vn > IMPACT_MIN 25`)마다 `flipper` flash 를 넣고 render 가 **0.13s 백색 발광 아웃라인(`flipperFlash`)** 을 그렸으며 main 이 `flipper` 사운드를 냈다 — 정지/올려 둔 플리퍼에 공이 닿기만 해도 잔상처럼 번쩍였다. 별빛 꼬리 점(240 world/s)·새 trail VFX(560)도 저속에서 남았다.
- 수정: `collision.isFlipperFxHit = ev.rising && ev.power >= FLIPPER_FX_MIN_POWER(170)` → flash 에 `fxHit` 기록 · render `if (f.fxHit) R.flipperFlash[...]` · main 사운드 `if (f.fxHit)` · 궤적 점/트레일 VFX 는 속도 게이트(240/560 world/s)로 저속에서 0.
- 검증(gate C7 · PW P7-1~3):
  - 정지 플리퍼 저속/롤링 접촉 12케이스: `fxHit 0` (최대 상대속도 26.3 < 170) · PW 1.3s 샘플러 `flipperFlash 0 · trail 점 0 · trail VFX 0 · fxHit 0` → `06-flipper-contact-no-trail.png`.
  - 올려 둔(비상승) 플리퍼 단순 접촉 8케이스: `fxHit 0` · PW `flipperFlash 0 · trail 0 · fxHit 0`.
  - 실제 스윙 상승 강타 10케이스: `fxHit 17회` · 최대 power **806.9 ≥ 170** · PW 스윙 `flipperFlash 0.113 > 0` + `trail VFX`·점 꼬리 정상.

---

## 3. 시뮬레이션 · 회귀 요약 (gate_v217_result.json)

- **60판 회귀**(Phase 1~3 일반/정예 각 10판 · 동일 봇 · 최대 60초):

| 모드 | 평균 | 최저 | 최고 | 클리어 | 실패 | 타임아웃 | stuck/NaN/OOB | maxBalls | avgTime |
|---|---|---|---|---|---|---|---|---|---|
| P1 일반 | 3,795 | 1,575 | 5,340 | 6/10 | 4 | 0 | 0/0/0 | 1 | 22.1s |
| P1 정예 | 8,396 | 375 | 9,590 | 9/10 | 1 | 0 | 0/0/0 | 1 | 24.3s |
| P2 일반 | 6,945 | 1,950 | 7,893 | 7/10 | 0 | 3 | 0/0/0 | 1 | 34.5s |
| P2 정예 | 15,813 | 10,625 | 18,695 | 7/10 | 2 | 1 | 0/0/0 | 1 | 32.9s |
| P3 일반 | 13,089 | 12,295 | 13,295 | 9/10 | 1 | 0 | 0/0/0 | 3 | 33.5s |
| P3 정예 | 20,311 | 20,051 | 20,765 | 10/10 | 0 | 0 | 0/0/0 | 3 | 31.8s |

  - 60판 전부 **stuck/NaN/OOB 0 · maxBalls ≤3 · 유한 점수**. (발사 vy 편향이 `Math.random` 기반이라 판별 점수·클리어 수는 실행마다 소폭 변동 — v2.1.6과 같은 봇·같은 조건이며, 사전 2회 실행에서도 60판 stuck/NaN/OOB 0.)
- **보스 레일 스윕**(35~385, 10 간격): 정체 0 · OOB 0.
- **보스 봇 6판**: stuck 0 · NaN 0 · OOB 0 · kickback SAVE 6/6 · maxSlow 0.17s.
- **Playwright bench D 30초**(390×844@2x): 표본 1,801 · rAF 60Hz · 간격 min 16.5 / p50 16.7 / p95 16.7 / max 16.8ms · **over20ms 0** · P p95 0.1/max 0.2 · **R p95 0.4 / max 0.8ms** · U p95 0.1/max 0.2ms.

## 4. 검증 요약

### quickjs `gate_v217.py` — 67/67 PASS
- 정적 33: 버전·불변(`MAX_DPR 1.5`·`imageSmoothingEnabled=false`·`shadowBlur 0`·무변경 5파일 md5) · VFX 30파일/6종 스펙/5프레임 크로스페이드/트레일 회전·속도 게이트/트리거 6종/`VFX_CAP` · 칩 팝업 콜백·상태·표시 · 보스 railPolys·kickback 상수 · HUD 1줄 CSS·하단 페이드 · 가로 충전 바 제거·세로 게이지 · 게이트 경사·넛지 상수·강제 개방 제거 · 플리퍼 `fxHit` 배선.
- 로직 34: 아트 메타(5프레임·6종·크기·WebP 캔버스×0.5) · 4스테이지 게이트 경사 · 보스 레일 세그먼트/반사/스윕 · kickback 30회(SAVE/배너/필드/끼임) · 게이트 120런 + 넛지 32케이스 · 플리퍼 접촉 30케이스 · 60판 시뮬 · 보스 봇 6판.

### Playwright `pw_v217.py` — 33/33 PASS (390×650 · 390×712 · 390×844@2x)
- 에셋 64요청 전부 200 OK(신규 VFX 30장 포함, 구 explosion/chaos 요청 0) · 아트 41/41 · 콘솔/페이지 에러 0.
- HUD(일반/보스 3줄·70px·scoreRow objRow) · 하단 페이드 픽셀 3뷰포트 · 차징 draw 계측 · 칩 일시정지 4케이스 · 플리퍼 접촉/스윙 · VFX 6종 drawStats · 6종 합성 프레임 · 보스 rail/kickback · bench D.
- **스크린샷 6장** (`tmp/starfall-v217/`):
  1. `01-stage1-normal-650.png` — 390×650 일반전 차징 상태: 세로 게이지만(가로 바 없음), HUD 3줄
  2. `02-chip-paused-650.png` — 칩 상세 팝업 + `⏸ 일시정지 중 — 닫으면 계속`(게임 정지)
  3. `03-boss-battle-650.png` — 보스전 `HP 50 / 60 [바] 615` 1줄 + 하단 페이드 + 좌/우 분리 레일
  4. `04-boss-kickback-save.png` — 보스전 왼쪽 아웃레인 `SAVE!` 배너·팝업·스트릭·상승하는 공
  5. `05-vfx-6types-sheet.png` — 인게임 신규 6종 VFX 합성(combo ×3 · trail · bumper · normal · strong · multiball)
  6. `06-flipper-contact-no-trail.png` — 정지 플리퍼 위 저속 접촉: 발광·꼬리·VFX 0

## 5. 용량 전/후

| 구분 | v2.1.6 | v2.1.7 | 증감 |
|---|---|---|---|
| 폴더 파일 수 | 48 | **66** | +18 |
| 폴더 전체 | 2,254,611 B | **2,416,770 B** | +162,159 B |
| VFX 에셋 | 12파일 110,356 B | **30파일 254,104 B** | +143,748 B |
| 코드(index·render·physics·collision·ui·main·starfallArt) | 380,570 B | 390,620 B | +10,050 B |
| 문서(README·BACKLOG) | 158,729 B | 167,090 B | +8,361 B |

## 6. 배포 · GitHub
- `mini-app list` seen `pDGVMX2eWRuOJ_JHk8yqUAM34dLmYMkrzrzJvt1xLYL4` → `mini-app update 0c654c5f-… --file mini-apps/pinball-roguelike/index.html --seen …` → `updated` · 제목 **`STARFALL GARDEN v2.1.7`** · 63파일 전송(`README`/`BACKLOG` 는 형식 제외) · 저장 값 2개 유지 · 경고 `files_missing` 은 삭제된 구 explosion/chaos 8장(이제 참조 없음).
- `mini-app pull … --out tmp/starfall-v217/pulled-index.html` md5 **`4aac4b3dd12f8745cd697ac2ea737ef5`** = 로컬 `index.html` md5 3자 일치.
- GitHub `repos/mini-app-lab` `origin/main`: 코드+리포트 커밋 **`__CODE_SHA__`** — `prototypes/pinball-roguelike-v1/` (수정 11 + 삭제 8 + 추가 23) + `prototypes/pinball-roguelike-v1-tests/{gate_v217.py, gate_v217_result.json, pw_v217.py, results_pw_v217.json}` + `reviews/pinball-roguelike-v2-1-7-report.md` · `phase1/` diff 0줄 · 이 문서의 커밋 SHA 기록 커밋이 직후 이어진다.

## 7. 알려진 한계 · 남은 주의사항
- iOS 실기 WKWebView 체감(발열·렌더 스파이크)은 이번에도 Chromium 헤드리스 실측까지이며, `env(safe-area-inset-*)` 실제 값은 0px 기준으로 검증했다.
- 보스전은 기존 설계대로 VFX 전용 레이어가 **범퍼 윗선 위 띠로 클립**된다 — 보스전에서 범퍼·타깃·슬링 주변의 `bumper`/`normal`/`strong`(슬링) 시트는 그려지지 않고, `strong`(약점)·`combo`(점수 팝업)·`trail`(상단 통과분)만 보인다. 보스에서도 범퍼 활성화 연출을 보이려면 전용 레이어 클립 규칙을 완화해야 한다(이번 범위 밖).
- 우측 보스 레일 굽힘 물리면은 슬링 지지변과의 쐐기 끼임을 막기 위해 아트보다 최대 4 world(≈3 CSS px) 바깥으로 넓혔다 — 그 부위에서 공이 아트 레일 안쪽을 살짝 걸치는 모습이 매우 드물게 보일 수 있다.
- Stage 3 발사는 약한 풀차지(1500)에서 아치 벽에 맞고 레인으로 되돌아오는 경우가 ≈3%(v2.1.6 기준 2/60 동일) — 게이트가 열린 채 자동 재발사되며 v2.1.7 변경과 무관한 기존 거동이다.
- 발사 `vy` 편향이 `Math.random` 기반이라 60판 시뮬의 클리어 수·평균 점수는 실행마다 변동한다(stuck/NaN/OOB·캡은 모든 실행에서 0).
- `05-vfx-6types-sheet.png` 는 실제 게임 캔버스에서 6종 VFX 를 같은 프레임에 중간 진행 상태로 고정해 합성한 검증용 컷이다(게임 코드·에셋은 그대로).
