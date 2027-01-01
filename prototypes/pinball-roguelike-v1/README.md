# 핀볼 로그라이크 — STARFALL GARDEN 별빛 정원 · v2.1.8 (보스전 하단 원본 복원 — 드레인 아치 · V 브라스 레일 · 하단 꽃 · 플런저 스프링 받침대 · 하단 페이드 5 world)
> **v2.1.8 변경 요약 (보스전 배경 `bg_boss.webp` 하단 원본 복원 · 하단 페이드 최소화)** — ① **`bg_boss.webp` 하단 복원**: 원본 `downloads/starfall-kit/boss-battle.png`(756×1344)에서 **드레인 아치(상단 반원 반지름 45.5px · 중심 (371,1248.4)) · 좌/우 대각 브라스 V 레일이 수직으로 꺾여 내려오는 기둥(폭 10px) · 하단 꽃 장식 · 오른쪽 플런저 스프링 받침대**까지 그대로 살리고, 목업 `ACTIVE CHALLENGE` 박스가 덮고 있던 자리(x 0~660, 탭 1211행 / 본 박스 1239행 아래)만 주변 밤하늘 바닥 톤과 브라스 단면 프로파일로 이어 합성. ② **1:1 비율 유지**: 675×1200(0.5625, 원본 756/1344 와 동일) WebP q89 · **125,126 B**(구 v2.1.7 90,206 B, +34,920 · 675×1200 WebP q89) · 구본을 600→675 로 늘리며 생긴 흐릿함 제거(원본 756→675 단일 LANCZOS 리샘플). ③ **함께 고친 구 v2.1.7 잔결함**: ㉠ v2.1.7 플리퍼 지우기 박스가 대각 브라스 레일 모서리(px 203~231 · 430~466, y 1060~1076)를 함께 깎아 내던 것 복구 ㉡ 플리퍼 제거를 세로 보간 스미지 → 깨끗한 보드 바닥색(26,38,55)으로(게임 스프라이트가 그림) ㉢ 청록 꽃 위 반투명 회색 다이아 아티팩트 제거 + 가려진 꽃잎 아래쪽 복원 ㉣ 목업 박스가 오른쪽 레인 왼쪽 레일(657~660)을 덮고 그림자로 눌렀던 구간(1240~1290행)을 레일 단면 프로파일로 복원. ④ **하단 페이드 최소화**(`render.js`): 보스 뷰(크롭 775)는 **맨 끝 5 world** 만 `#05080F` 로 얇게 덮고(기존 30 world → 드레인 아치·스프링 받침대 가리지 않음), 일반 뷰는 기존 30 world 유지. 712·844 처럼 화면이 아트(월드 800)보다 긴 경우 아트는 월드 800까지 그대로 보이고 그 아래 여백만 `#05080F`. ⑤ 불변: `STAGE_TABLES[4]` 물리 좌표·`railPolys`·`kickback`·범퍼/타깃/플리퍼/보스 약점/HUD/1~3스테이지/효과 17종·`MAX_DPR=1.5`·`imageSmoothingEnabled=false`·`shadowBlur 0`·`physics.js`/`collision.js`/`main.js`/`ui.js`/`effects.js`/`synergy.js`/`rewards.js`/`v2data.js`/`minicards.js` md5 동일.
> **검증**: quickjs `gate_v218.py` **57/57 PASS** (v2.1.7 정적 불변 + bg 픽셀: 터널·수직 밴드·아치 립·스프링 받침대·잘림 영역 표준편차·구 대비 정렬 시프트 (0,0)·플리퍼/다이아 제거 + 보스 kickback 30/30) · `pw_v218.py` **29/29 PASS** (390×650·712·844@2x · 콘솔/페이지 에러 0 · 에셋 200 OK · 보스 하단 캔버스 픽셀 · bench D 30초 R p95 0.4 / max 0.6ms · over20ms 0) · 스크린샷 `tmp/starfall-v218/01-boss-battle-650.png` · `02-boss-battle-844.png` · `03-boss-compare-orig.png`.
> **상세**: `reviews/pinball-roguelike-v2-1-8-report.md`
> **v2.1.7 변경 요약 (6종 VFX 시트 · 칩 팝업 일시정지 · 보스 레일/SAVE! · 보스 HUD 1줄 · 게이지 단일화 · 게이트 경사 · 플리퍼 잔상)** — ① **신규 VFX 6종 × 5프레임 스프라이트 시트**: `art_vfx_{normal,strong,bumper,combo,trail,multiball}_0~4.webp` 30장(254,104 B · 구 explosion/chaos/bumper 12장 110,356 B 교체) · `starfallArt.js` `VFX_N=5`·`VFX_KINDS` 6종·`VFX_SIZES`(72/96/80/88/160/120 world) · 공용 `drawVfxSheet`가 5프레임 `f=vk*(N−1)` smoothstep 크로스페이드 + ease-out 팽창 + 후반 페이드아웃(`fadeAt` 0.55~0.62) · 트리거: `normal` 일반 충돌(타깃 실타격) · `strong` 강한 충돌(슬링·보스 약점·연쇄/시설 폭발·L27/R20/S13) · `bumper` 범퍼 활성화(실타격) · `combo` 콤보 발동(×3 이상 팝업·×5/×10 마일스톤) · `trail` 별빛 공 궤적(속도 ≥560 world/s · 진행 방향 회전·프레임별 공머리 앵커) · `multiball` 멀티볼 발동 · 종류별 동시 재생 상한(`VFX_CAP`) · 원본 셀 경계에 잘렸던 7프레임(strong f2 · bumper f3 · combo f1·f5 · multiball f3·f4·f5)은 가장자리 알파 페이드로 자연 마감. ② **칩 팝업 열면 자동 일시정지**: `showChipDetail()` → `onChipPop(true)` · `hideChipDetail()` → 열려 있던 경우만 `onChipPop(false)` · `chipPause`/`pausedByChip` 분리로 **수동 일시정지(⏸) 중 팝업을 열었다 닫아도 강제 재개 0** · 팝업→도감 전환 시 `codexPause`만 유지(상태 잔류 0) · 팝업 하단에 `⏸ 일시정지 중 — 닫으면 계속` 표시. ③ **보스전 좌/우 인레인·아웃레인 분리 레일 물리 벽**: `bg_boss.webp`(675×1200 · 1.5 px/world) 실측 그대로 `STAGE_TABLES[4].railPolys` 좌/우 2개 폴리곤(74 inlane 세그먼트, sx 1.125 적용) — 우측 레일 굽힘은 슬링 지지변과의 쐐기 끼임을 막도록 입구를 4 world 넓혀 조정 · 보스 `kickback`(cx 47.25 · cy 612 · triggerY 590 · xMax 60.75 · startX 83.25 · startY 556 · vx 191.25 · speed 1150)이 왼쪽 아웃레인 채널 전체를 커버 · **30회 투입(채널 10지점 × 속도 3종) → SAVE! 30/30(100%) · 메인 필드 진입 30/30 · 끼임 0**. ④ **보스전 HUD HP+점수 1줄 압축 + 하단 페이드**: `#scoreRow` 재배치 제거 → 보스전도 일반전과 같은 **3줄·70px**(`HP 50 / 60` + 바 + `615` 한 줄) · 하단 경계는 캔버스 월드 그라데이션(위 30 world → `#05080F`)으로 마감, 712·844처럼 스테이지가 아트보다 긴 화면은 아트 아래 여백까지 `#05080F`로 이어 마감(650·712·844 확인). ⑤ **발사 게이지 단일화**: `render.js` v1.9.0 가로 충전 바(레인 바닥 `floorY−8` 트랙·채움) 삭제 → `drawLaneLaunch` 세로 게이지 1개만 유지(차징 draw 호출 계측: 가로 바 0회 · 세로 게이지 정상). ⑥ **원웨이 게이트 경사 본 판(왼쪽) 방향 통일 + 강제 개방 제거**: Stage 2 `[[357.7,209],[385,202]]` · Stage 3 `[[358.7,186],[383,178]]`(역경사 수정) · Stage 1·보스 기존 유지 — 4스테이지 모두 왼쪽이 낮음 · `updateLaneGate`의 `g.open = true` 강제 재개방 삭제 → 닫힌 게이트 위 정체 시 **레인을 열지 않고 `vx −380 · vy −820`(vx<0 · vy<=0) 넛지**로 본 판 탈출 · **4스테이지 × 30발 = 120런: 재개방 0 · 강제 개방 0 · 레인 재진입 0 · 게이트 위 정체 0** · 닫힌 게이트 위 정지 공 32케이스 넛지 탈출 32/32. ⑦ **플리퍼 잔상 제거**: 플리퍼 히트 잔상(발광 아웃라인·사운드)은 `collision.isFlipperFxHit` = **실제 스윙 상승 중(`rising`) + 상대 법선 속도 `power >= 170`** 일 때만(`fxHit`) · 정지/비활성(올려 둔 비상승) 플리퍼 단순·저속 접촉은 `fxHit 0` → `flipperFlash` 0 · 사운드 0 · 별빛 꼬리 점/트레일 VFX는 속도 게이트(점 240·VFX 560 world/s)로 저속 접촉에서 0 · 실제 스윙 강타(최대 power 807)에서는 정상 연출 유지. ⑧ 정적 불변: `MAX_DPR=1.5` · `imageSmoothingEnabled=false` · `shadowBlur` 0 · `effects.js`/`synergy.js`/`rewards.js`/`v2data.js`/`minicards.js` 무수정.
> **검증**: quickjs `gate_v217.py` **67/67 PASS** (보스 SAVE 30/30 · 넛지 32/32 · 게이트 120런 재진입/정체 0 · 플리퍼 저속 fxHit 0/스윙 유지 · 60판 시뮬 stuck/NaN/OOB 0 · 보스 봇 6판 끼임 0) · `pw_v217.py` **33/33 PASS** (390×650·712·844@2x · 콘솔 에러 0 · 에셋 200 OK · 아트 41/41 · bench D 30초 R p95 0.4 / max 0.8ms · over20ms 0) · 스크린샷 6장 `tmp/starfall-v217/01~06`.
> **상세**: `reviews/pinball-roguelike-v2-1-7-report.md`

> **v2.1.6 변경 요약 (통합 마감 · 상단 스트립 · 차단 구조물 · 발사 편향 · VFX 보간)** — ① **상단 1줄 통합 스트립(28px) + 하단 ACTIVE CHALLENGE 바 완전 삭제**: `#bottomHud`/`#chCard`/`#bottomRow`/`#mchip` DOM·CSS 전부 제거, 점수 바 바로 아래 `#effectChips`(height 28 · `pointer-events:none`) 안에 `#chipsRow`(최대 2개 상세 칩: 등급 색 점 7px + 2자 약칭 11px + 진행/상태 10px 모노 · 나머지 `+N`) + `#btnCodex`(`도감` 24px · `pointer-events:auto`). 보유 0개면 빈 칩 없이 `보유 조합 없음`(정예는 `장갑 2타 +600 · 순차 1→2→3 +1,000`) + 도감 버튼만. 3상태 유지: 진행 전진 민트 1px 펄스(`chMintPulse 240ms`) · 달성 직전 코너 핍 5×5(`chPip 260ms steps(2)`) · CLEAR 골드 플래시(`chGoldPulse 260ms`). 칩 탭 → `#chipPop`이 HUD 하단+5px(스트립 바로 아래)에 열려 플리퍼 미침범·플리퍼 오발동 0(`pointerdown` stopPropagation). `#app` 하단 `env(safe-area-inset-bottom)` 패딩, 캔버스 뷰·스케일 재계산(390×650/712/844에서 아치·SAVE!·플리퍼 겹침 0). ② **보스전 팝업/타이틀 분리**: `-10 HP`는 보스 위 고정열(기본 y=보스 림−20=260.3 · 최대 3개 · **22 world 간격** · 타이틀 명판 아래끝 190과 분리되는 안전선 y≥214), 점수 팝업(`COMBO ×N`/`+점수`)은 보스 좌/우 바깥 `x=보스±(r+66)`·`y=보스중심−40`(260) 고정 + 같은 쪽 기존 팝업은 다음 프레임 즉시 소멸 → WEAKPOINT(약점, y 322~349) 라벨·타이틀과 겹침 0·중복 0. ③ **간격·롤오버·도감**: 범퍼/타깃 라벨(림+8.6 world)·LV 배지 간격 헬퍼(`bumperBadgeDy`/`targetBadgeDy`, 스테이지별 픽셀 플레이트 실측값 사용)로 ≥2 CSS px 여유 · 상단 아치 롤오버 아이콘 2개 유지(+40점·`vx ±55` 유도 불변) · `#codexBody` `padding-bottom: calc(44px + env(safe-area-inset-bottom))` → 마지막 카드 `범위 [table]` 행 잘림 0. ④ **`길게 눌러 발사` 안내 이동 + 픽셀 화살표**: 타깃·슬링·배지를 피해 오른쪽 발사 레인 옆(분리벽 −4px 우측 정렬, 9.5px 필)으로 배치, 슬링과 겹치면 슬링 윗선 −6px로 상향(보스 등) · 레인 안 스프링 게이지 오른쪽(`dividerX+11`)에 공을 가리키는 골드/시안 픽셀 화살표(↘ 7×7 도트) 추가 · `R.lastLaneHint`로 기하 검증. ⑤ **일반전 우측 아웃레인 보이는 차단 구조물**: `kind==='normal'`(보스 제외)일 때만 `bgCanvas`에 황동/브라스 픽셀아트 바리케이드(3 이빨 · 4 슬랫 · 골드 빔 · 리벳 4 · 민트 램프)를 `rightOutlaneGap 16.0`과 정확히 일치하게 베이킹(`drawRightOutlaneGate`, `R.lastOutlaneGate`) · `tableLayoutSig`에 `kind` 포함 → 정예(22.0)·일반 전환 즉시 재구축 · 정예/보스는 구조물 없음(열림 유지). ⑥ **첫 발사 궤도 랜덤 편향**: `firePlunger` vy에 ±6%(`LAUNCH_VY_JITTER`, 하한 `MIN_LAUNCH_SPEED=1300` — 약한 톡도 아치 상단 도달·조기 폐쇄 0) · 원웨이 게이트 통과 직후(닫힘 순간) `vx ±40~80` 랜덤 편향(`GATE_EXIT_VX_MIN/MAX`). 덤으로 발사 편향 후 드러난 **영구 벽 끼임 포켓 2곳** 제거(Stage 3 좌측 아치 데드엔드 채널 입구 가로벽 · Stage 2 좌측 윙 패널 끝 틈 21.1→31.5) + 스톨 넛지 3단 에스컬레이션(재끼임 0.55배 간격 · 3단계는 중앙·아래로 강제 탈출) → 상단 아치·벽 끼임 0(60회 발사 ×4스테이지 실측). ⑦ **멀티볼 보충**: `activateMultiball` `wasActive` 분기에서도 `balls.length < min(cap, target)`이면 부족분만 `spawnExtraBall`(S11 2공 → R19 3공 = 정확히 +1, `multiballSupplement` flash `spawned:1`) · 이미 캡이면 기존대로 공 0 + `+300` + 시간 연장(`multiballExtend`) · 최대 공 3 캡·재분열 방지 유지. ⑧ **4프레임 VFX 매끄러운 보간**: `DOTBURST_LIFE 0.36→0.24s` · 공용 `drawVfxSheet` 헬퍼로 `ART.VFX_N` 프레임 시트 전부(`explosion`: `art_vfx_explosion_0~3` · `chaos`: `art_vfx_chaos_0~3`)를 `f=vk*(N−1)` 인접 프레임 `smoothstep` 크로스페이드 + ease-out 팽창(explosion 0.85→1.22 · chaos 0.90→1.15) + 후반(vk>0.55) 알파 1→0 감쇠 · dotburst 잔여 골드/오렌지 도트 스파크 5개(72° 결정적 분산) 동기화 · `MAX_DPR=1.5`·`imageSmoothingEnabled=false`·`shadowBlur 0` 유지. ⑨ 정예 기믹 기여 계측(`run.eliteGimmick`) 추가.
> **검증**: quickjs `gate_v216.py` **74/74 PASS** (발사 분산 20회×4 · 조기 폐쇄 0 · 끼임 0 · S11→R19 2→3 보충 캡 3 · 롤오버 2개 · 아웃레인 틈 normal 0/8 · elite 8/8) · `pw_v216.py` **112/112 PASS** (390×650·712·844@2x · 콘솔 에러 0 · 에셋 200 OK · bench D 30초 R p95 0.4ms / max 0.6ms · over20ms 0) · Phase 1~3 일반/정예 각 10판(60판) 시뮬 · 스크린샷 7장 `tmp/starfall-v216/01~07`.
> **상세**: `reviews/pinball-roguelike-v2-1-6-report.md`

> **v2.1.5 변경 요약 (하단 마이크로 바 · 기물 간격 · 정예 목표 상향 · 17종 단일 조합 정합 · LV.1/2/3 배지)** — ① **하단 액티브 바 리디자인**: 두꺼운 `ACTIVE CHALLENGE` 박스(59px) 제거 → 플리퍼 아래 어두운 여백에 **반투명(`pointer-events:none`) 얇은 2줄(23px)** 오버레이(좌/우 플리퍼 터치 영역 미침범 — 칩·도감 아래 22px 줄만 탭 가능) · 아랫줄 **마이크로 조합 칩 2개(등급 색 점 + 2자 약칭: 별꽃·달빛·날개·가호·콤보·정적·수집·쌍둥·파동·받침·꽃잎·표식·삼중·폭풍·잭팟·순환·개화) + `도감` 버튼** · 칩 탭 → **상세 팝업**(이름·등급·조건·효과·범위·규칙·현재 상태) · 3상태 피드백 유지(`chMintPulse 240ms` · `chPip 5×5 260ms steps(2)` + 주황·골드 바 · `chGoldPulse 260ms → #C9A96E`, 반투명 배치에 맞춰 배경 플래시 알파만 소폭 하향, 1px 테두리·5×5 핍 대비 유지) · **달성 직전·CLEAR 전이에서 해당 마이크로 칩 색 점 1회 연동 점멸**(`mdotBlink`/`mdotClear`, 전이당 1회) · **`도감` 오버레이**: 17종 전부(조건·효과·범위·규칙 + miniCv 92×72 loop), 열림 동안 게임 일시정지. ② **기물 간격**: 범퍼 A·B·C 클러스터 전체 상향(s1 y 318/318/364.4 · s2 306.7/306.7/352.9 · s3 294/294/339.6) + 타깃 미세 하향(481/481/465.5) → **C↔T2 세로 간격 43.5→75.5 / 50.1→82.1 / 44.4→71.4**(boss 37.7 무수정) · `bg_stage1~3.webp` 원본 1:1 비율(오차 ≤0.00019)로 스프라이트 재합성, `bg_boss` 무수정 · 일반전 우측 아웃레인 닫힘 16.0 / 정예 22.0 유지 · **보스전 팝업 분리**: HP 피해 `-10 HP`는 보스 위 고정열(연타 시 24px 위로 스택), 점수 `+300`은 타깃 바깥 좌/우 번갈아(`x = 보스.x ± (r+66)`) → 다단 타격에서도 겹침 0. ③ **정예전 역전 해소**: 보너스(장갑 +600 · 순차 +400/완성 +1,000) 유지, **정예 목표만 상향(P1 7,500→9,000 · P2 11,000→17,000 · P3 18,000→20,000)** → 30런 시뮬 클리어 elite ≤ normal(25≤29 · 15≤16 · 3≤3) · **가상/추가 타격(S13·R20·L26·L27)은 도전 조건 카운터 0**(`onRealHit` 이전 return, 실측 호출 1회) · 연쇄 깊이 **`depth <= 3`** 강제(`chainDepthMax 3`) · **멀티볼 활성 중 재분열 금지 + 최대 공 캡 3**(재발동은 공 추가 없이 `+300`·시간 연장) · **판정 범위 명시** `[ball]` 공별 / `[table]` 테이블 / `[stage]` 스테이지 · **보스 환산**: 점수형 효과(효과+시너지 600점 = HP −1, `(환산)` 팝업) · 연쇄·추가 타격 보스 가상 피격 내부 쿨다운 0.4s + 1.5초 창 상한 3회. ④ **17종 단일 조합 정합**: 17종 `trigger`/`effect`/`scope`/`rule`/`short` 를 `effects.js` 한 테이블에서 관리하고 카드·상점·보상·일시정지·도감·칩 상세가 모두 같은 문자열을 렌더(불일치 0) — N08 `(순서 무관)` · N04 `수동 조건 달성형 · 스테이지당 1회` vs S16 `자동 발동 · 스테이지당 1회` · S11 `활성 중 재발동은 +300·시간 연장 · 최대 공 3개` · S13 `좁은 청록` vs R20 `넓은 주황` · R19 `순수 3분열` vs L27 `3분열+프리즘 빔` · L26 `방사형 전격` · `가상 타격 미반영` 표기 · `minicards.js` 17종 미니루프 라벨/동작 동기화(순서 무관·L→R 수동/SAVE 1회·재발동 +300·좁게 2/넓게·3분열 +30%·방사형 ×1.5·3분열+HP -2). ⑤ **시설 레벨 표시 교체**: 범퍼·타깃 아래 3칸 핍 제거 → **하단 림 밀착 `LV.1`/`LV.2`/`LV.3` 배지**(Lv.1 슬레이트 `#8FA3B6` · Lv.2 민트 `#3FE0C5` · Lv.3 골드 `#F3C052`, 정수 기기 픽셀 스냅, `shadowBlur` 0, `imageSmoothingEnabled=false`) · 레벨이 오르는 순간에만 황금 플래시 + **`LV UP!` 단발 팝업 0.7초**(기존 `BLOOM UP!` 대체, 중복 0). ⑥ `README.md` `MAX_DPR = 1.5` 최신화(구 1.0 문구 정리).
> **검증**: quickjs `gate_v215.py` **51/51 PASS** · 30런 시뮬(normal 29/16/3 · elite 25/15/3 · boss 3/30, stuck/NaN/OOB 0 · chain≤1(≤3 상한) · balls≤3 · 보스 HP 환산 71회) · Playwright `pw_v215.py` **115/115 PASS**(390×650·712·844@2x · 콘솔 에러 0 · 에셋 200 OK · bench D 30초 R p95 0.4ms / max 0.7ms · over20ms 0) · 배경 비율 오차 0.00016~0.00019 · 스크린샷 9장 `tmp/starfall-v215/`.
> **상세**: `reviews/pinball-roguelike-v2-1-5-report.md`

> **v2.1.4 변경 요약 (§24 통합 패치 + UI/VFX·기물 밸런스)** — ① **§24 확정 4건**: `N04 뿌리의 가호` **스테이지당 최대 1회** 제한(`n04Used` → `spent` 표시, 다음 스테이지 리셋 · `S16` 우선순위 불변) · **4프레임 도트 폭발 VFX 스탬프**(투명 `art_vfx_explosion_0~3.webp` 128×128, `imageSmoothingEnabled=false`, **보스 약점·강한 충돌·연쇄 폭발 한정**, 빨간 원 점멸·매끈한 `arc()` 링 제거) · **정예전 기믹 안내**(진입 2.8초 캔버스 배지 `장갑 2타 파괴 +600 · 순차 1→2→3 +1,000` + 상단 1줄 힌트 + 1번 링 옆 `순차` 태그, `ELITE_SEQ`·장갑 기믹·상수 600/400/1000 유지) · **일반전 오른쪽 아웃레인 닫기**(오른쪽 분리 기둥 틈 16.0 < 공 지름 20, 정예 22.0 개방·보스 유지). ② **기물 밸런스·시야**: Stage 1~3 범퍼 반경·외곽 시각 5~10% 미세 축소(s1 27.6 · s2 28.5 · s3 33.5, C 버퍼 축소로 삼각형 높이 −3.4~−4.2 world, 배경 스프라이트 동일 비율 재합성, `bg_boss` 무수정) · 타깃 라벨 +7.0/핍 +17.0 밀착 · 일반전(정예·보스) 오른쪽 플리퍼 캐치 +2. ③ **경로 지도·카드 디테일**: 지나간 경로선 어둡게 / 현재 분기선만 민트(보스 분기 골드) 강조 · 완료 노드 채도 `.45` · 상단 바 좌우 9px + 하단 경계선을 카드 그리드 폭에 정렬 · 비교 카드 `목표 1줄 + 설명 1줄`·CTA 26px 고정(이벤트 중복 문구 제거) · 카드 선택 강조 브라스 2px + 민트 인디케이터, LEGEND 테두리 브라스 통일. ④ **ACTIVE CHALLENGE 3상태 피드백**: 평상시 저대비 · 카운트 전진 민트 1px 펄스(240ms·쿨다운) · 달성 직전 코너 핍 점멸(260ms) · CLEAR 골드 플래시 260ms → 차분한 완료(블러 box-shadow 0) · 문구 `산 물건은 즉시 적용` / `조합 카드` 전수 유지(`즉사 적용`·`이펙트 카드`·`shadowBlur`·`☠` 0).
> **검증**: quickjs `gate_v214.py` 38/38 PASS · 120런+정예 시뮬(끼임·NaN·OOB 0, 일반전 우측 아웃레인 직접 드레인 0) · 타겟 직선 통과 100% · `rollover_v213.py`/`dust_latch_v212.py` PASS · Playwright `pw_v214.py` 155/155 PASS(390×650·712·844, 콘솔 에러 0, 에셋 200 OK) · bench D 30초 R p95 0.4ms/max 4ms·over20ms 0.
> **상세**: `reviews/pinball-roguelike-v2-1-4-report.md`

> **v2.1.3 변경 요약 (통합 패치 6종 + 6구간 보스 코어 · 롤오버 게이트 · 16-bit VFX 리워크)** — ① **Stage 1~3 기물 중간 높이 상향(−45 world)**: 범퍼 s1 342/391.8 · s2 330.7/380.5 · s3 316/365.8, 타깃 s1·2 473 · s3 460.5 (보스전 밀도·삼각형 간격·clearGap 43/41/48 유지, 배경 스프라이트 1:1 이동 + Stage2 옛 원형 음영·Stage3 별자리 링 끊김 inpaint 복원, `bg_boss` 무수정) ② **우측 아웃레인 틈 23.0 world(22~24) 재개방** (분리 기둥 r/x 조정만 — 타깃~플리퍼 사이 새 충돌체 0, 좌측 SAVE! 유지) ③ **장면 배경 5종 9:16 복원**: `s_title/map/shop/event/clear.webp` 450×900(0.50) → **900×1600 (0.5625) q90**, 장면 월드 450×800, 타이틀·맵·상점·이벤트·클리어 오버레이를 배경 표시 영역 안에 정렬(좌우 검은 여백·버튼 삐져나옴 0) ④ **경로 지도 브라스·민트 16-bit 톤**: 해골(☠) 문자 전면 제거 → 보스 노드 이중 링(#E85D75/#F3C052)+별꽃 엠블럼, `▸ 출발` 수직 베벨 버튼(#C9A96E→#8F6D38), 노드 상태별 링(#4B3D24/#8F6D38/#3FE0C5)+코너 다이아몬드 (로직·경로 데이터 무수정) ⑤ **조합 카드 표기 `조건` / `효과` 통일** (보상·일시정지·상점·하단 카드·클리어 통계, 트리거/이펙트/발동 0건) ⑥ **`minicards.js` Canvas 2D 17종 전면 교체** (2.1초 루프 · 92×72 · `image-rendering:pixelated` · contain · `starfall-miniloop17.webp` 참조 0 확인 후 삭제 −61KB) + 6구간 보스전에서만 보스 코어(약점) 노출·보스 VFX 전용 레이어/y 오프셋 분리 · Stage1~3 상단 리턴 레인 **롤오버 게이트 2개**(통과 +40점·점등 램프·중앙 방향 가벼운 유도, 물리 충돌체 0) · **§21 16-bit VFX**: 피격 시 원형 링 대신 오프스크린 캐시 사각 도트 스파크·꽃잎 6개 + 1프레임 중심 코어(3층 상한 FIFO·위쪽 팬 방출), 펌프 1.0→1.07→1.0, 정수 픽셀 스냅 셰이크 1~2px·150~250ms(쿨다운 120ms·상한 2px), 공 꼬리 3~5개 다이아 도트(아이보리→민트).
> **검증**: quickjs 120런 전/후 비교(30×4 · 끼임 0·NaN 0·OOB 0 · 약한 톡 게이트 정체 0) · 타겟 직선 통과 100%(8 gap) · `rollover_v213.py` PASS(게이트 24회 전부 1히트·램프 1.0·중앙 유도 · 상단 끼임 0) · 게이트 회귀·별가루 래치 PASS · Playwright `pw_v213.py` **110/110**(390×650·712·844@2x · 콘솔 에러 0 · 에셋 200 OK · bench D 30초 R p95 0.4 / max 0.9ms) · 스샷 8장 `tmp/starfall-v213/01~08`
> **상세**: `reviews/pinball-roguelike-v2-1-3-report.md`

> **v2.1.2 변경 요약 (여백·보스배치·VFX·난이도 완화 + 핍 선명도)**> **v2.1.2 변경 요약 (여백·보스배치·VFX·난이도 완화 + 핍 선명도)** — ① **피클 앱(390×650) 슬림 마감**: HUD(72.5→56px)·하단 ACTIVE CHALLENGE(78→59px 카드)를 슬림화해 가운데 캔버스 **488→530px(+42px)**, scale 0.6131→0.6658. 남은 좌우 여백(월드 밖)은 단색 `#0C1522` 박스 대신 스테이지 배경 가장자리 실측 톤(edge) → 화면 가장자리(outer)로 이어지는 밤하늘 그라데이션 + 은은한 별빛(결정적 난수)을 `bgCanvas` 1회 베이킹(프레임 비용 0), 1px 금선은 alpha 0.42로 은은하게. ② **일반전(Stage 1~3) 기물을 보스전 밀도로**: 범퍼 A/B/C 를 '낮고 촘촘한 삼각형'으로(반폭 = 0.178·worldW, A/B→C 간격 49.8, C→타깃 rim 간격 37.7) — s1 A/B y 310→387·C 406→437, s2 283→376/380→426, s3 300→361/381→411. 타깃 1·2·3 행은 슬링샷 위로 소폭 내리고(s1 505.8→518 spacing 58→70 → clear gap 43, s2 508→518, s3 493.5→505.5). 배경 스프라이트도 같은 좌표로 이동(push-pull 배경 채움 + 원본 자리 inpaint, stage3 는 별가루 보강) → 물리·그림 1:1. ③ **VFX**: 범퍼·타깃 피격을 2단 펄스로 — ① 중심 고휘도 하이라이트(0~0.08s) ② 스프라이트 바깥(1.28r~1.78r)에서 번지는 얇은 링(0.08~0.28s), 상시 링 0. 공 궤적은 시간 타임스탬프 기반 dt 알파 잔상(점묘 + 3단계 유령 원, 수명 0.18s, 프레임레이트 독립). 연쇄 펄스는 3층 FIFO 제한(보스 펄스 유지). ④ **난이도 완화**: 우측 아웃레인 분리 기둥 확대·이동(s1 3.5→8.0·x+1.4 / s2 4.5→10.0·x+2.6 / s3 3.5→8.0·x+1.4 world-old)으로 벽 쪽 직행 틈 폐쇄, 우측 플리퍼 캐치 +2(우 플리퍼 길이가 런타임 길이 보정에 덮이던 문제 수정: `baseLen` 보존), 반발·킥 소폭 완화(E_BUMPER 0.98→0.93·KICK 420→390, E_TARGET 0.52→0.47·132, E_SLING 0.58→0.55·280) + 연속 히트 속도 상한(0.40s 창·1050), 중력 950→890(**−6.32%**), Phase 1~2 목표 점수 P1 6000→5000·9000→7500 / P2 9000→7500·13000→11000(P3 유지), Phase 1~2 왼쪽 아웃레인 구제(SAVE!) 여유 확대(s1 triggerY 690→676·xMax 42→44, s2 640→628·39→41). ⑤ **레벨 핍 선명도**: 4.4→5.5 world(+1.1) · 간격 8.4 · 기기 픽셀 정수 스냅 · 칸마다 짙은 받침(#04080F)+1px 외곽, 채운 칸 고휘도 단색+상단 1px 흰 하이라이트, 빈 칸 차콜(#2B3A4E)+회청 1px 외곽선. ⑥ **상점 하단 마감**: 고정 블랙 마스크 위에 그라데이션 푸터(`#shopFoot`)를 얹어 `나가기 → 경로 지도` 가 검은 바닥에 떠 보이지 않게.

> **v2.1.1 변경 요약 (원본 비율 1:1 복원 · 타겟 사이 통과 간격 · 난이도 점검)** — ① **좌우 짜부 원인 제거**: v1.9~v2.1 배경은 소스 crop(9:16 계열)을 600×1200(0.5)로 강제 리샘플해 표가 가로로 11~27% 눌려 있었다. 이제 소스 crop 진짜 비율 그대로 다시 내보냈다 — `bg_stage1` 711×1200(0.59265) · `bg_stage2` 760×1200(0.63351) · `bg_stage3` 704×1200(0.58648) · `bg_boss` 675×1200(0.56250), 비율 오차 ≤0.0002 · 월드도 스테이지별 `worldW = 400×sx`(474.12/506.81/469.19/450.0)로 넓혀 물리 좌표(벽·레일·범퍼·타겟·슬링·플리퍼 각/길이·레인·게이트·보스 약점)를 전부 같은 sx로 변환 → 배경/물리 1:1 정렬. ② **거울 여백 제거**: 좌우에 배경 가장자리를 거울 복사하던 여백을 지우고 `#0C1522` 단색 레터박스 + 월드 경계 1px 금선. 범퍼 A/B/C 방사형 실측 0.98~1.03(v2.1.0 0.82~0.88 = 15% 눌림). ③ **타겟 1·2·3 사이로 공 통과**: 스프라이트를 배경에서 떼어 새 x로 옮기고(원본 자리 inpaint) 간격 확대 — s1 58.0(clear gap 31.0) · s2 76.0(41.0) · s3 90.0(48.0) · 보스 70.0(36.0), 전부 `2×BALL_R+4=24` 이상. 직선 공 통과율 100%(v2.1.0 0%, 틈 폭 −1.5~−9.0). ④ **상점 미니루프 썸네일**: 캔버스 내부 픽셀을 CSS 박스 비율×dpr로 맞추고 `object-fit: contain` → 세로 찌그러짐 0. ⑤ **난이도 재실측**(120런+약한 발사 30×4): 끼임 0·NaN 0·OOB 0·약한 발사 게이트 정체 0·별가루 중복 0/우측 0 · 클리어 s1 26→22·s2 14→7·s3 3→4·보스 0→2(v2.1.0 대비, 자동 시뮬 기준 — 수치는 리포트 표 참조).
> **검증**: quickjs 120런(Stage1~4 ×30: 끼임 0·NaN 0·OOB 0·ovMax≤2.11) + 약한 톡 30×4(게이트 정체 0·30/30 복귀) + 게이트 회귀(228발/스테이지 조기폐쇄 0·정체 0·회복 20/20) + 별가루 래치(중복 0·우측 0) + 타겟 틈 통과 테스트(틈 안 100%·틈 밖 100% 충돌) · Playwright `pw_v211.py` 88/88(390×650·712·844@2x · 에셋 47개 200 OK · bg 이미지 비율=월드 비율 오차 ≤0.0002 · 레터박스/거울 0 · bench D 30초 R max 1.3ms) · 스샷 4장 `tmp/starfall-v211/`.
> **상세**: `reviews/pinball-roguelike-v2-1-1-report.md`

> **v2.1.0 변경 요약 (7파트 실기 마감 · §16 버그/경량화)** — ① **피클 크롬 대응 contain 스케일**: 400×800 월드를 피클 상·하단 크롬 제외 가용 높이 안에 통째로 fit(390×650·712·844 전부 하단 버튼 잘림 0), 좌우 여백은 배경 가장자리 거울(좌 26·우 13 world) + 프레임 색 + 1px 금 핀스트라이프 ② **에셋 WebP 경량화**: 폴더 3.72MB → **1.46MB**(이미지 2.93MB → 0.84MB, 배경 q80·메뉴 q79(450×900 1:2 크롭)·스프라이트 q85·미니루프 q86), 256색 띠 제거 · `bg_boss` 에 박혀 있던 정지 플리퍼 제거 · stage1 `SAVE!` 배지를 레일 안쪽 여백으로 이동 ③ **실기 마감**: 플리퍼 아트 머리를 황동 레일 끝단에 맞물림(스테이지별 후퇴 9.5/7.5/10.5/0 · 캡슐 팁 유지), 레벨 핍 4.4px 고대비, 점수/콤보 팝업 위로 오프셋, 상단 칩 3개+N·ACTIVE CHALLENGE 2행+`+N개 진행 중`, 상점 2×2 카드 176px 압축 + 하단 마스크, 보스 HUD HP줄/점수줄 분리 + 약점 마커 최상위 레이어 + HP 팝업 오른쪽 스택 ④ **버그 수정**: 첫판 타깃 노란 원 원인 = `targetFlash` 링(stroke) → 링 제거·내부 글로우만(N02·S17 가드 추가), 발사 게이트 조기 폐쇄 → `x < dividerX-28` 에서만 닫힘 + 게이트 위 정체 0.35s 강제 개방, 일반전 보스 토스트/HP 피해 차단, 이벤트 `PHASE n · k / 6` 오타·꽃 아이콘 겹침 제거, `산 물건은 즉시 적용`, `이펙트 카드`→`조합 카드` 전수 ⑤ **VFX/난이도**: VFX 4프레임 dt 누적 고정 간격 + 궤적 알파 잔상 2단계·링 잔상 1단계, 우측 아웃레인 분리 기둥 미세 조정(우측 직행 드레인 23%→17%), 우 플리퍼 +2 캐치, 반발·쿨다운 소폭 완화 ⑥ **[7] 왼쪽 아웃레인 별가루 +1 래치**(`ballId` 래치 · 공당 1회 · 오른쪽 0 · 구제→드레인 순서 고정).
> **검증**: quickjs 120런(Stage1~4 ×30: 끼임 0·NaN 0·OOB 0·약한 톡 발사 30×4 게이트 정체 0·별가루 중복 0·우측 0) · 게이트 회귀(조기폐쇄 93→0/228, 정체 회복 0→20/20) · Playwright `pw_v21.py` 71/71(390×650·712·844@2x · 에셋 47개 200 OK · 범퍼 픽셀 bbox 1.00 · 첫판 노란 원 0 · bench D 30초 R max 0.6ms) · 스샷 6장 `tmp/starfall-v21/`.
> **상세**: `reviews/pinball-roguelike-v2-1-0-report.md`

> **v2.0 변경 요약 (드라이브 19파일 풀아트 + 3 Phase × 6구간 로그라이트 런)** — ① 드라이브 폴더 `1He1gyMTQucYgA4y2xFKh5qvUV1x_Cb47` 19파일(UI/UX 문서 + PNG 18장) 전량 반영. 배경 10장 전처리(Gemini 다이아 워터마크 제거 · 상단 HUD 크롭 · 256색) → `s_title/s_map/s_shop/s_event/s_clear.jpg`(600×1067 · 117~143KB) + `bg_stage1~3.png`(370~421KB) + 보스 아레나 실측 `bg_boss.png`(600×1200 · 166KB) ② 오브젝트/VFX 시트 18프레임 추출(프레임별 투명 PNG · `imageSmoothingEnabled=false`) → `art_ball` · `art_flipper`(피벗 31.92/36.86 · 팁 255.33,40.68) · `art_bumper_lv1~3` · `art_target_lv1~3` · `art_sling_lv1~3` · `art_vfx_{bumper,explosion,chaos}_0~3` (`starfallArt.js` 로더 · 23장 비동기 프리로드) ③ **`v2data.js` 데이터 테이블 분리** — 경로 확률(일반44/정예20/상점16/이벤트20 · 상점·이벤트·정예 최소1 보장 · 상한 2 · 1구간 전투 1칸) · Phase 목표점수(일반 6/9/13k · 정예 9/13/18k) · 상점 가격(카드 5/7/10/14 · 공+1 6 · 시설+1Lv 8 · 리롤 3+2n) · 이벤트 6종(별꽃의 샘 · 잊힌 정원사 · 달빛 거래 · 금빛 가지 · 고대의 씨앗 · 유성우의 밤) 선택지 17개 · 보스 HP `60+40×(phase−1)` · 등급별 재발동 대기(6/8/10/12s) ④ **화면 흐름**: 타이틀(`PLAY` · 이어하기 · 기록) → Phase 경로 지도(5행×2갈래 + 보스 = 12노드 · 클리어/현재/선택 가능 점등 · 하단 큰 선택 카드) → 일반/정예(stage1~3 배경 + v1.9.0 픽셀 정밀 히트박스 · Lv.2~3 PNG 프레임 교체 · 3종 VFX 시트) → 클리어(stage-clear.png · 도넛 점수 구성 · 6칸 스탯) → 이펙트 카드 3택1 → 상점(shop-bg.png · 카드2 + 공+1 + 시설 Lv+1 + 리롤) → 이벤트(event-bg.png · 선택지 2~3개 · 결과 카드) → 6구간 보스전(boss-battle.png 실측 테이블 = `STAGE_TABLES[4]` · HP 바 · 약점 직접 −10 / 가상 −2 / L27 프리즘 −2) → 다음 Phase / `victory` / `gameover` ⑤ **`game.js` v2 상태 머신**(title→map→playing→clear→reward→map · shop/event · gameover/victory · 지도에서 자동 저장 · localStorage 세이브/이어하기·최고 기록) ⑥ 보스 아레나 뷰 크롭 65..775(스테이지 진입 시 1회) · `collision.stageIdxOf('boss')=4` ⑦ 기존 규칙 유지: 17종 트리거/이펙트 · 가상 타격 depth≤3 · 실제 플리퍼 반사 판정 · `#perfHud` 기본 OFF · `MAX_DPR=1.5` · `imageSmoothingEnabled=false` · `bench.js` · `bgRebuilds` 플레이 중 0 · 2줄 `#hud` · `#chCard` ACTIVE CHALLENGE · `starfall-miniloop17.png` HD 미니루프 ⑧ 삭제: `sf_*.png` 10장 · `starfallSprites.js` · `starfallBotanical.js`.
> **검증**: quickjs 120런(Stage 1/2/3/Boss × 30: 끼임 0 · 터널링 0 · NaN 0 · ovMax 0.45 · 보스 피격 18/30 · N08/R21/S11/R19/L27 전부 발동) · Playwright `pw_v20.py` 54/54(390×844@2x · 390×712 · 에셋 47개 200 OK · bgRebuilds 0 · bench D 30초 R p95 0.3ms / max 0.4ms) · 스샷 6장+ `tmp/starfall-v20/` · 배포 md5 `eaba12b4c164917fa9348519c8110477`.
> **상세**: `reviews/pinball-roguelike-v2-0-report.md`

> (v1.9.0 이하 이력)> **v1.9.0 변경 요약 (첨부 3스테이지 PNG 배경 직접 출력 + 히트박스 정밀 정렬)** — ① 사용자 첨부 완성 픽셀아트 3장을 Python/PIL 로 전처리(상단 빈 HUD 박스 크롭 · 우하단 Gemini 다이아 워터마크 제거 · 정지 플리퍼 날 마스킹 · 600×1200 LANCZOS 리샘플 · 256색 양자화) → `bg_stage1~3.png`(312/312/391KB) ② `bgCanvas` 1회 베이킹에 배경 PNG를 `drawImage(img,0,0,400,800)` 로 통째로 출력(플레이 중 재구축 0 · `imageSmoothingEnabled=false` · CSS `pixelated`) — 기존 코드 배경(동심원·별자리·체커보드·빛무리·황동 레일·아치·스우시·플리퍼 기둥·슬링/타깃/범퍼 스프라이트·덩굴·초승달) **전부 OFF** ③ 실시간 투명 레이어만 유지: 별빛 공·트레일, 회전 플리퍼 2개(실측 피벗·31.2°/148.8°·길이 47/42/46 world), 범퍼/타깃/슬링 피격 발광·VFX·히트 링·스파크·팝업·`COMBO ×5`·보스 `약점` 마커(별빛 정원 상단 별 (200.5,203))·`SAVE!` 초승달 발광/어둠 오버레이·정예 장갑/해제 표시·N02 링·현상금 핀·레벨 핍·A/B/C·1/2/3 미세 라벨(STAGE 2 는 PNG 명판이 있어 생략) ④ `physics.js` 에 `STAGE_TABLES`(3스테이지 실측) 추가: 공기 경계 폴리곤(외벽·아치·오비트 코너·레인·드레인 V·윙패널, seg.r=0 = 표면 일치) · 섬 벽(스우시 아일랜드·윙 포켓) · 인레인 레일 폴리곤 · 슬링 빗변/지지변 · 범퍼 r30/31/36 · 타깃 r13.5/17.5/21 · 보스 r24 · 플리퍼 피벗·휴지각·길이 · 레인 디바이더/벽/바닥/게이트/발사구 · 킥백 초승달·트리거·복귀 좌표 · 센서(위험/아웃레인/인레인) · 세이프티 기본 위치. 게이트 닫힘 규칙 = `x < dividerX - BALL_R`(오비트 통과 중 열림 유지) ⑤ 17종 효과·도전·가상 타격/연쇄 상한·`ACTIVE CHALLENGE`·ref5 보상/결과/일시정지·ref8 HD 미니루프·`MAX_DPR 1.5`·`#perfHud` 기본 OFF·`bench.js` 전부 유지.
> **검증**: Node `test_v190.js`(120런 물리 시뮬 40×3: 끼임 0·터널링 0·NaN 0·GAME3 보스 피격·N08/R21/S11/R19/L27 발동) · Playwright `pw_v190.py` 23/23(390×844·712, bg PNG 3장 200 OK, bgRebuilds 플레이 중 0, bench D 30초 R max) · 스샷 5장 `tmp/starfall-v6/`.
> **상세**: `reviews/pinball-roguelike-v1-9-0-report.md`
> **v1.8.1 변경 요약 (렌더링·UI 레이아웃 4파트 + 밀도/필리그리/HUD 압축)** — ① **상단 HUD 2줄 압축**(90.5→73px): 1줄 `GAME·타이틀·남은 공·⏸`, 2줄 `목표 라벨 + 진행바 + 우측 [현재]/[목표] 점수 블록`(우측 정렬·좌우 12px 대칭 패딩 고정, 390×712·844 모두 가로 넘침 0) → 플레이필드 +15.5px 확보(`scale 844 0.8783→0.9013` · `712 0.7046→0.7276`) ② **외곽 덩굴·꽃 클리핑**: 좌우 기둥 열 덩굴 제거, 상단 코너 완충 영역에만 배치 + `bgCanvas` 외곽 프레임 마스크(프레임 사각 − 아치 돔 플레이필드, evenodd clip) 안쪽 제한 → 화면 밖/사각 절단 0 · **GAME 3 체커보드 디더 제거 → 부드러운 타원 겹침 그라데이션**, 아치~범퍼 사이 얇은 별자리 동심원 궤도선 4겹(보스 약점 시인성 유지) · 코너에 얇은 금색 필리그리 라인 + 작은 잎(`LEAF_S`) 포인트 ③ **오브젝트 밀착**: 범퍼·타깃 라벨/3칸 레벨 슬롯 핍(`lv1=1·lv2=2·lv3=3` 점등)을 본체 하단 림에 밀착, N04 플리퍼 원형/이중 링 제거(작은 ∨ 셰브론·✓만), 슬링·가이드 하단 기둥을 드레인 바까지 연결, 발사 게이트를 분리벽 힌지→우측 벽 래치에 맞춰 정렬 ④ **콤보 팝업** `COMBO ×5`(제로패딩·벌어진 자간 제거, `+점수` 줄 분리), 이펙트 선택 화면은 실제 흐름에서 **정확히 3장** · 미니루프 썸네일 슬롯 127×81(`cArt 130×84`, `overflow:hidden`) · 카드 텍스트 `word-break: keep-all` 로 테두리 안 줄바꿈 ⑤ **시각 스케일 +6~8%**(범퍼 +8% · 타깃 +6% · 슬링 +8% — 앵커 중심 스케일, 물리 좌표·히트박스·반경·17종 로직 불변).
> **검증**: Node 15파일(신규 `test_v181.js`) 실패 0 · Playwright `pw_v180.py`(갱신) 통과 · `physics.js`/`collision.js`/`effects.js`/`synergy.js` diff **0줄** · bench D 30초 R max 아래 리포트.
> **상세**: `reviews/pinball-roguelike-v1-8-1-report.md`
> **v1.8.0 변경 요약 (ref2 곡선 구조 + ref1/ref3 PNG 11종 + ref8 HD 미니루프)** — ① 테이블 재구성: 상단 이중 황동 스우시 가이드 레일(곡선), 삼각 범퍼 A·B·C 축소(r18 · 시각 링 48 world), 가로 1줄 타깃 1·2·3(y=445), 보스 약점(GAME 3) 상단 중앙(179,130), 슬링샷을 플리퍼 바로 위 옆쪽(인레인 안쪽)으로 이동, 인레인 바닥 곡선 → 플리퍼 피벗 연결 ② `sf_bumper/target/sling_lv1~3 · sf_flipper · sf_save_moon` 투명 PNG 11종(375.2KB · 2× 오버샘플 LANCZOS) 비동기 프리로드 + `drawImage` 렌더(레벨 자동 성장 연동) ③ `starfall-miniloop17.png`를 ref8 2× HD(1648×328 · 495.0KB)로 교체 + 우상단 체크 제거 · N08 과녁 3개·`+1` · N04 `L → R Flip` · S16 `AUTO` 배지 직접 픽셀 교정 ④ 17칸 전부 실측 bbox(`GROUPS`) 기반 정중앙 점등 박스 ⑤ 콤보 VFX 프레임의 `×N` 문자 제거(팝업과 겹쳐 `× ×3` 이중 표기 수정).
> **검증**: Node 14파일(신규 `test_v180.js` 포함) 실패 0 · Playwright `pw_v180.py` 전부 통과 · bench D 30초 R max 수치 아래 리포트.
> **상세**: `reviews/pinball-roguelike-v1-8-0-report.md`
> **v1.7.0 변경 요약 (본판 시안 전면 리워크 + ref8 PNG 미니루프 + 게임 카드/결과 화면)** — ① 판 최대화 2차: 세로 크롭 `34..794` + 가로 동적 크롭 → 390×844 `scale 0.8783` / 390×712 `0.7046`, 좌우 검은 레터박스 0(바깥 여백은 황동 파이프·덩굴·꽃으로 채움) ② 슬링샷 **삼각 황동 리벳 프레임**(ref3 · 내부 청록 패널 + 레벨별 덩굴)으로 치명적 버그(본체 미표시) 수정, 위치 `(26,404)-(72,452)`/`(332,404)-(286,452)` 고정 ③ 타깃 Option B(ref1): 황동 받침대 + 금빛 봉오리 → 잎·꽃잎 → 별빛 열매, 번호는 받침대 아래 ④ 범퍼 별꽃 유지 + `A/B/C` 명판을 링 아래로 분리 ⑤ 황동 파이프 레일(아치 단일 경로) · 플리퍼 피벗 일체형 보스 · `SAVE!` 초승달만 ⑥ `starfall-miniloop17.png`(824×164 · 42,986 B) — ref8 17칸 crop + N08 `+1` · S16 `AUTO` · N04 `L → R Flip` 교정 + 2.1초 점등 오버레이 ⑦ 보상 선택·결과·런 요약·일시정지 목록을 ref5 `TRIGGER SELECTION / GAME OVER & RESULTS` 게임 UI로 재디자인 ⑧ 물리·로직 8개 파일(`physics/collision/effects/synergy/rewards/game/bench/main`) 무수정.
> **검증**: Node 13파일 신규 실패 0(기준선 `stage1` 7·`v11_logic` 9 그대로) · Playwright `pw_v180.py` 50/50 · bench D 30초 R max 0.6ms · bench C VFX 0.
> **상세**: `reviews/pinball-roguelike-v1-7-0-report.md`


기존 검증 엔진 [`prototypes/pinball-physics-lab/physics.js`](../pinball-physics-lab/physics.js)를 최소 확장해
**일반전(10,000점) → 정예전(20,000점) → 보스전(HP 100)** 3게임을 연속으로 플레이하는 프로토타입. (v1.3: 테스트용 목표 하향 → v1.5.2: 목표 원복 · v1.4: iOS 렉 최적화·아웃레인 Y-분기 · v1.5: 10종 통합 패치 · v1.5.1: 15종 UI·시각·연출 패치 · v1.5.2: 최종 마감 패치)
Pickle 정적 미니앱(다중 파일 폴더 업로드)으로 배포된다. 빌드 도구 없음, 외부 라이브러리 0, 100% 클라이언트 실행.

> **v1.6.0 변경 요약 (STARFALL GARDEN 로직 선행 패치)** — ① **Canvas dpr 상한 `MAX_DPR = 1.0`** (render.js 상수 하나로 관리 · 같은 날 19:24 실기 피드백으로 **`MAX_DPR = 1.5` 로 원복** — 현재 v2.1.8 도 1.5, 구 1.0 문구는 역사 기록). ② **시설군 공유 자동 성장** `run.facilityGrowth = { bumper, target, sling }` — 범퍼 A·B·C(별꽃)·타깃 1·2·3(달빛 열매)은 누적 **0/10/25회**, 슬링샷 좌·우(탄성 덩굴)는 누적 **0/7/15회** → Lv.1/2/3, 점수 배율 **×1.0/×1.2/×1.4**(기본 점수 base에만 적용 · 기존 트리거·이펙트·시너지 배율과 분리). **실제 물리 충돌만** 누적(가상 충돌·시너지 추가 득점 제외), 런(GAME 1→2→3) 내내 유지·런 종료/새 게임 시 초기화, 슬링샷 반발력·물리 불변. ③ **선택형 시설 보상(rewardFacility: 강화 범퍼 / 타깃 부스터 +30%) 전면 제거** — GAME 1 클리어 → 이펙트 카드 3택1 → **곧바로 GAME 2**. 별도 시설 HUD 없이 시설 자체에 레벨 문양(pips 1~3개) + 색 단계, 레벨업 순간 시설군 전체 짧은 섬광 + 작은 **`BLOOM UP!`**, 일시정지 화면에 시설 성장 레벨 요약. ④ **효과 이름 17종 STARFALL GARDEN 이름 적용**(ID N01~L27 유지, 과거 버전 요약의 옛 이름은 역사 기록으로 남김) · **스테이지 서사명** GAME 1 **잠든 정원** · GAME 2 **달빛 정원** · GAME 3 **별빛 정원**(부제 일반전/정예전/보스전 병기). ⑤ **`minicards.js` 17종 고유 핀볼 미니루프 전면 교체** — `LOOP_MS = 2100`(~2.1초), 공용 점등 도식(`TRIG_GROUP`/`FLIP_SEQ`/`HIT_COUNT`) 폐지, 17개 ID 각각 고유 함수(`SCENES`)로 공 이동+실제 장치 충돌+회전 플리퍼 연출. S16 마지막 꽃잎만 `showTrigger:false`, N08은 순서 무관+종료 코인 `+1`, N04는 동일 공 1개의 연속 궤적, S13(좁은 청록 범퍼 2) vs R20(넓은 주황 범퍼+타깃), R19(공 3개+`+30%`) vs L27(공 3개+최근접 타깃 1개 무지개 빔 1줄·보스 약점 `HP −2`). ⑥ 테스트 `test_v160.js` + `pw_v160.py`(390×844·390×712, 스크린샷 0장) · 버전 `v1.6.0`.
> **상세**: `reviews/pinball-roguelike-v1-6-0-report.md`

> **v1.6.x STARFALL GARDEN 아트 풀세트 (art pass · 로직·물리·좌표 무수정)** — ① **`starfallBotanical.js` 신규**(전역 `StarfallBotanical`, IIFE): 팔레트 `PALETTE_LIVING`/`PALETTE_DORMANT`, 픽셀맵 4종(닫힌 봉오리 9×10 · 반개화 흰 달꽃 15×13 · 만개 금빛 별꽃 19×19 · 잎 11×7), `bakeSprite`(오프스크린 1회) · `stampSprite` · `samplePolyline`(정수 브레젠험) · `drawPixelVine`(3패스) · `drawPixelSpark`. **모든 장식 픽셀은 상단 아치 레일 바깥(위쪽) 코너 여백에만** 배치해 플레이 영역 침범 **0px**(3스테이지 픽셀 거리 검증 · 벽 표면에서 ≥2px 바깥 · 가시 crop 14..386×34..800 밖 0). ② **3스테이지 각성 배경**(`bgCanvas` 안에 1회 베이킹): Stage 1 잠든 정원(#0A121D·절제된 별자리 동심원·마른 올리브 덩굴/봉오리) → Stage 2 깨어나는 정원(상단 청록 오로라 픽셀 디더·활성 별점·에메랄드 덩굴·흰 달꽃) → Stage 3 별빛 정원(황금 별빛 디더·별가루·발사 레인 황금빛·굵은 덩굴·금빛 별꽃). `bgCanvas` 캐시 키 = **기하 서명 + stage(1|2|3)** → 스테이지 전환/resize 때만 1회 재구축(플레이 중 0회 · 390×844 실측 GAME 1→2 `bgRebuilds +1`, 2→3 `+1`, 플레이 중 `+0`). ③ **`starfallSprites.js` 신규**(전역 `PinballStarfallSprites`): 시설 9종 사전 캐시 스탬프(별꽃 범퍼·달빛 열매 타깃·탄성 덩굴 슬링샷 Lv.1~3 · 외곽·충돌 반경 고정), 별의 꽃잎 플리퍼(회전 스탬프), 별빛 공(은백 코어+금테), SAVE! 달빛 초승달(활성 민트/화이트·소등 회색) + **VFX 6종 × F1~F5**(일반 충돌·강한 충돌·범퍼 활성화·콤보 발동 `×N`·별빛 공 궤적 점묘 꼬리·멀티볼 발동). VFX 는 `R.vfx` 에 `sync()` 에서만 스폰 → bench `C`(이펙트 OFF) 에서 0, `D` 에서 재생. ④ **UI 스킨**: 팔레트 통일(#0A121D/#C9A96E/#F3C052/#3FE0C5/#F5EBD6), 4등급 카드 프레임 재정의(Normal 민트·실버 / Special 에메랄드 / Rare 골드 / Legend 퍼플+골드 코너 반짝임), 세그먼트 게이지 바(`.barOuter::after` 눈금), `#chCard` 상태(IDLE/PROGRESS/ACTIVE/DONE=cd·spent) 테두리·명암. ⑤ **`minicards.js` B안 교체**: 사용자 제공 `MINI_LOOP_SPECS` 64×20 2칸 도식(좌 26 트리거 / 중앙 12 화살표(`⇒` R21) / 우 26 이펙트) · 17종 고유 픽셀 아이콘 · 2.1초 점등(0~0.7 트리거 → 0.7~1.1 화살표 → 1.1~1.85 이펙트 → 휴지) · S16 은 체크 대신 **AUTO 배지**(showTrigger:false 유지), N08/S14 누적형은 **진행률 핍**, 수치는 effects.js 기준(N08 `+1` 재화). ⑥ `MAX_DPR = 1.5` 유지 · 모든 캔버스 `imageSmoothingEnabled=false` + CSS `image-rendering: pixelated` · `shadowBlur` 0 · 실시간 그라디언트 0(보스 비네트도 1회 캐시) · `warmGlyphs()` 유지. ⑦ HUD 줄 높이 고정(`.hrow{height:24px}`, 보스 HP 바 8px+링)으로 phase/스테이지 전환 시 stage 높이 널뛰기 제거. ⑧ 테스트 `test_v170.js` + `pw_v170.py`, `test_v151`/`test_v152`/`test_v160` 새 팔레트·B안 기대값으로 갱신.
> **상세**: `reviews/pinball-starfall-garden-art-report.md`

> **v1.1 변경 요약** — ① 물리 구조: 중앙 드레인 갭(캡슐 표면 32.4px), 좌우 아웃레인/인레인 레일, 플리퍼 순서 도전은 실제 작동 타격만 인정, 발사 레인 원웨이 게이트, 좌우 절반 터치 조작(발사 버튼만 별도).
> ② 콤보(공별 독립, 충돌 순간 큰 `COMBO ×N` 팝업), 점수 출처(base/effect/synergy) 단일 팝업, 하단 `ACTIVE CHALLENGE` HUD(고정 `CURRENT COMBO` 표시 없음 — 콤보는 충돌 순간 팝업만), 다음 목표 빨간 점(`•`).
> 상세: [`reviews/pinball-roguelike-v1-1-implementation-report.md`](../../reviews/pinball-roguelike-v1-1-implementation-report.md)

> **v1.2 변경 요약 (라이트 유저 효과 6종 통합)** — 신규 5종(`N02` 타깃 워밍업 · `N04` 더블 디펜스 · `N06` 슬로우 필드 · `S14` 세이프티 범퍼 · `S16` 라스트 찬스) + `N03` 전면 변경(`좌우 리듬` → **와이드 플리퍼**, 점수 보너스 제거).
> 플리퍼 동적 길이(`FLIP_LEN` 70 → 최대 `74`, 중앙 드레인 갭 32.4px → 최소 25.32px 유지), 세이프티 범퍼 물리체(하단 179,668 r12 · 위쪽 반사), 슬로우 필드(공 물리 시간 배율 0.85, 4초), 드레인 1회 구제(`S16` 우선 → `N04`), `ACTIVE CHALLENGE` 상세 최대 2개 + `+ N개 진행 중` 축약. 시너지 `N03+R19` 제거(5종 유지).
> 상세: [`reviews/pinball-roguelike-light-6effects-implementation-report.md`](../../reviews/pinball-roguelike-light-6effects-implementation-report.md)

> **v1.5.2 변경 요약 (최종 마감 패치 8종)** — ① 목표 점수 원복: GAME 1 **10,000** · GAME 2 **20,000** · 보스 **HP 100**. ② 멀티볼 리스폰: 추가 공이 남아 있으면 새 기본 공 미장전 — **`world.balls.length === 0`**일 때만 `ballsLeft·respawnAt` 규칙대로 장전(S16→N04 구제 회귀 유지). ③ 효과/도전 HUD **strict owned order**: 보유 수(1~17)와 무관하게 상단 칩·`ACTIVE CHALLENGE` 앞 2칸을 `effects.owned` 획득순으로 100% 고정(상태 변화는 행 내부 색·게이지로만). ④ 실기 잘림 수정: 상·하단 HUD 컴팩트(`#hud` 106→~90px · `#chCard` 86→**78px** · 하단 safe-area+6px), 결과/런 요약은 본문만 스크롤(`ovFixed .ovBody`) + **하단 버튼 고정** → 390×712(헤더 98 + 홈 바 34 제외)에서도 끝줄·버튼 안 잘림. ⑤ 점수 구성 **도넛 원그래프**(순수 Canvas 2D) + 항목별 수치·합계 병기, 항목 0/합계 0 안전. ⑥ 용어 통일: 카드 라벨 **`트리거 / 이펙트`**(고정 폭 38px + nowrap · 390px 17종 전부 1줄) · 모호한 "터짐" → **`추가 득점`** · L27 `보스 약점이면 HP −2`. ⑦ 17종 전부 **`{ trigger, effect, showTrigger }`** 구조 통일 · 미니 루프 **트리거→이펙트 2박자**(`TRIGGER_BEAT 0.38`, S16 자동 발동형은 트리거 숨김·이펙트만) · L27 미니 캔버스 교정(공 3개 → 장치 타격 → 가장 가까운 타깃 **1개**로 꽃 한 줄). ⑧ 버전 `v1.5.2`(title·meta·시작 화면·README) + `test_v152.js` 43 checks · `pw_v152.py` 390×844/390×712 실측.
> **상세**: `reviews/pinball-roguelike-v1-5-2-wrapup-report.md`

> **v1.5.1 변경 요약 (15종 UI·시각·연출 패치)** — ① 계측기 `P/R/U(max)` 최근 2초 최대값(250ms 갱신 유지). ② `ACTIVE CHALLENGE` 52→**86px** 확대 + `urgent`(≤2s/≤25% 노랑·주황) · `CLEAR`(초록 플래시) 이전. ③ 효과 칩 내부 코드 제거(한글 이름+등급 점). ④ 보조 플리퍼 목표 **연한 노란 링**(`E.getFlipperHints`). ⑤ 쉬운 한글 설명 전면 정리(`가상 충돌`·`점수 오브젝트`·`드레인`·`시설 A/B` 0건). ⑥⑦ `minicards.js` — 효과 17종 92×72 미니 캔버스 **1.5초 루프**(dpr 1.5 상한 · 닫힘 시 rAF 정지) + 시설 2종 전→후 비교. ⑧ 보스 HP 상단 바 통합(`#bossRow` 삭제 · 빨간 `HP 40 / 50`). ⑨ `NEXT OBJECTIVE` 줄 삭제(TARGET LOCK 단일 상태 유지). ⑩ 우상단 `⏸` + 일시정지 오버레이(보유 효과/시설/`소리 ON·OFF`/계속하기 · PC `P`/`Esc`). ⑪ N03·N04 순서 무관 동적 `L / R` → `L✓ → R`. ⑫ ACTIVE CHALLENGE 순서 고정(1~2개 owned 고정 · 3개+ 진행 우선·쿨다운 뒤). ⑬ `FLIP_UP_ANG_SPEED` 14→**19 rad/s**(스윙 72→53ms). ⑭ 실제 시너지 `🔗 시너지` 배지 + 쉬운 이유 1줄. ⑮ 4등급 시각 차이 극대화(스페셜 스카이 틴트 / 레어 `◆ 레어`+퍼플 그라데이션 / 레전드 `★ 레전드`+황금 글로우+쉬머) · PC 기본 포커스 −1 유지.
> 상세: [`reviews/pinball-roguelike-v1-5-1-report.md`](../../reviews/pinball-roguelike-v1-5-1-report.md)

> **v1.5 변경 요약 (10종 통합 패치)** — ① **왼쪽 아웃레인 1회성 물리 구제**: 스테이지당 1회 충전(민트 불빛) → 발동 시 `SAVE!` 팝업/배너/효과음 + 인레인 입구(64,596)로 복귀 발사(vx170, vy−1150) → 소등(어두운 회색) · 다음 스테이지 재충전 · 오른쪽은 그대로 Drain. ② 인레인 생존 피드백 `RETURN!`(1.2s 쿨다운). ③ `PinballTelemetry` 플리퍼 반응 로컬 로그(터치 side·seq·지연ms·급격한 하강·범퍼 이젝트). ④ **`NEXT OBJECTIVE` 한 줄 + 필드 `TARGET LOCK`**(`E.getObjective` 단일 상태 · 빨간 점 완전 대체 · 6유형 · CLEAR 0.6s). ⑤ 하단 버튼 줄 제거 + 공 위 `길게 눌러 발사`/레인 영역(x≥330,y≥610) 직접 차지 발사. ⑥ **판 최대화**: `VIEW_CROP(14..386, 34..800)` + `ACTIVE CHALLENGE` 52px 슬림 → 390×844 scale **0.7056 → 0.8701 (+23.3%)**, 면적 +52.1%. ⑦ 초소형 `ms` 계측기(`SHOW_PERF_HUD = true`, 250ms 갱신). ⑧ 보상 카드 기본 금색 포커스 제거(`focusIdx = -1`, 방향키 ←→↑↓ 시에만). ⑨ `잭팟 릴레이`(R21) 판정 완화(다른 타깃 스침 무시, 8→12초). ⑩ 슬링샷·타깃3·중앙 갭 무변경.
> 상세: [`reviews/pinball-roguelike-v1-5-report.md`](../../reviews/pinball-roguelike-v1-5-report.md)

> **v1.4 변경 요약 (iOS 렉 최적화 3종 + 아웃레인 Y-분기 + 슬링샷 A/B)** — ① `render.js`: 윤곽선 텍스트(`strokeText`)·점선(`setLineDash`) 전면 제거(어두운 1px 오프셋 `fillText`·얇은 실선 대체), 정적 레이어 오프스크린 캔버스 `bgCanvas` 캐시(리사이즈/테이블 변경 시에만 재구축, 매 프레임 `drawImage` 1회, `bgRebuilds`/`bgHits` 카운터), `dpr` 상한 2→**1.5**. ② `index.html`: `objBar`/`chBar`/`bossBar` CSS `transition` 제거. ③ 옆 아웃레인 **좌우 대칭 Y-분기**: 분리 레일 44/314 · 원형 분기 포스트 PL(44,590) r5 / PR(314,590) r5 (`table.posts`, `collidePosts`) · 깔때기 분기 암 (38,558)→(44,590) `kind 'branch'` → 1,000구 낙하 **아웃레인 23.8% : 인레인 76.2%**(유효 구간 26~78, v1.3 동일 기준 27.0%). ④ 슬링샷 위치 A/B(base/-20/-30, 각 200회): 명백 개선 없음 → **기존 y=404~452 유지**.
> 상세: [`reviews/pinball-roguelike-v1-4-report.md`](../../reviews/pinball-roguelike-v1-4-report.md)

> **v1.3 변경 요약 (8종 통합 패치)** — ① 게임판 400×800 세로 확장(+100px, 하단 구조물만 이동 · 상단 오브젝트 고정), 중앙 드레인 갭 32.39px/25.32px 유지. ② 아웃레인 레일 44→40 / 314→318, 인레인 입구 74→78 → 아웃레인 통과 폭 22px : 인레인 입구 38px. ③ 목표 `%` 바 0% 고정 버그 수정. ④ iPhone WebView 최적화(진행 바 `transform:scaleX/scaleY` + DOM 값 비교, `MAX_SUBSTEPS` 64→32·프레임당 3스텝 상한, Web Audio 40ms 간격·동시 6발음 상한, 파티클 320→120·`ctx.font` 캐시). ⑤ `S14` 세이프티 범퍼 30초 한시 유지 + 5회 재달성 시 재생성. ⑥ 콤보 마일스톤 즉시 보너스(×5 +300 / ×10 +700, `effectBonus`·단일 팝업 `✦`). ⑦ 테스트용 목표 하향(3,000 / 6,000 / 보스 HP 50). ⑧ PC 키보드 풀 지원(←/→, Space 차지샷, 오버레이 Space/Enter, 보상 카드 1·2·3 + ←→ + Space/Enter) + 상단 효과 칩 간결화(ID+이름, 3개 초과 가로 스크롤, 발동 칩 펄스) + 멀티볼 팝업 스태거 오프셋·과밀 조기 페이드.

## 파일 구성

| 파일 | 역할 |
|---|---|
| `physics.js` | 기존 검증 엔진 + 확장(타깃·슬링샷·접촉 추적·센서·플리퍼 파워·ballId·v1.1 레일/게이트/플리퍼 active 판정·v1.2 동적 플리퍼 길이/세이프티 범퍼/슬로우 필드 시간 배율·v1.3 400×800 세계·MAX_SUBSTEPS 32·removeSafetyBumper·v1.4 Y-분기 `table.posts`/`collidePosts`·분기 암 `branch`·v1.5 왼쪽 아웃레인 구제 장치 `table.kickback`(트리거 y≥742·인레인 복귀 발사)·플리퍼 seq·센서 side/vy·`measureMaxOverlap` 포스트 포함) |
| `collision.js` | 단계별 테이블 구성, 물리 이벤트 → 점수 출처(base/effect/synergy) 거래·콤보·보스 피해/가상 충돌 처리, 멀티볼 스폰 · v1.5 `kickback`/`outlane`/`inlane` 센서 처리·`kickbackSave`/`inlaneReturn` 플래시·`kickbackStats` 지표·텔레메트리 훅 · **v1.6.0 시설군 공유 자동 성장** `FACILITY_GROWTH`·`FACILITY_LV_MULT`(×1.0/1.2/1.4)·`FACILITY_META`·`growFacility`·`facilityMult`·`facilityLvFor`·`nextThreshold`·`blankFacilityGrowth` · `bloomUp` 플래시 (선택형 시설 보상 `FACILITY_MULT` 1.3 제거) |
| `effects.js` | 이펙트 17종 정의(**v1.5.2 `{ trigger, effect, showTrigger }` · v1.6.0 STARFALL GARDEN 이름 17종: 별꽃 리듬·달빛 예열·꽃잎 날개·뿌리의 가호·꽃잎 콤보·달빛 정적·별씨앗 수집·쌍둥이 별씨앗·꽃가루 파동·수호 꽃받침·마지막 꽃잎·황금 열매 표식·삼중 별씨앗·꽃가루 폭풍·별열매 잭팟·별빛 순환·프리즘 개화**)·트리거 트래커·자동 발동·버프/쿨다운·생존 구제 소비·HUD 상태(ACTIVE CHALLENGE 상위 2개 + 축약) · v1.5 **`getObjective` + TARGET LOCK 단일 상태**(6유형·CLEAR 0.6s·최소 노출 1.0s)·R21 12초/오타 무시 · v1.5.1 쉬운 한글 문구 17종·`getFlipperHints`·N03/N04 동적 `L / R`(both)·urgent/clear 플래그 · **v1.5.2 strict owned order**(모든 보유 수 `effects.owned` 획득순 고정 · 상태별 재정렬 제거) · "추가 득점" 문구 |
| `synergy.js` | 시너지 5종 정의와 발동 기록 (v1.2: N03+R19 제거 / v1.5.1 `recommendFor(run, candidateId)` · 양방향 `reason` 쉬운 이유 1줄) |
| `rewards.js` | 효과 보상 3택1(등급 확률), 시드 RNG · **v1.6.0: 선택형 시설 보상(강화 범퍼/타깃 부스터 2택1) 제거** — 시설은 실제 적중으로 자동 성장 |
| `game.js` | 3게임 상태 머신(phase), 공 수·드레인·재스폰·단계 종료·보상 전환 (DOM 비의존) · v1.5 `PinballTelemetry`(플리퍼 반응 로컬 로그)·`kickbackStats` · **v1.6.0: 스테이지 서사명(잠든/달빛/별빛 정원 + sub 일반전/정예전/보스전) · `run.facilityGrowth` 초기화/런 내 유지 · `rewardFacility` 단계·`chooseFacility` 제거 — 이펙트 선택 후 곧바로 다음 스테이지** |
| `render.js` | Canvas 2D 렌더링(네온 테이블·범퍼·타깃·보스 약점·파티클·팝업·타격 연출 / v1.3: 파티클 상한 120·`ctx.font` 캐시·멀티볼 팝업 스태거 / v1.4: `strokeText`·`setLineDash` 0건·`fillTextCrisp`·정적 레이어 `bgCanvas` 캐시·분기 포스트/암 정적 렌더 / v1.5: `VIEW_CROP` 판 최대화·`TARGET LOCK`(2중 링·셰브론·배지·플리퍼 완료/다음/대기)·구제 장치 불빛·`SAVE!`/`RETURN!`·발사 힌트/게이지 / v1.5.1 `drawFlipperHint` 보조 플리퍼 연한 노란 링 / v2.1.5: **`MAX_DPR = 1.5`** · 시설 레벨 **`LV.1/2/3` 배지**(`drawLvBadge`, 구 `drawLvPips` 제거) · 레벨업 시설군 황금 섬광 + **`LV UP!` 0.7초 팝업**(구 `BLOOM UP!`) · 보스 HP 팝업 보스 위 스택 / 점수 팝업 좌우 바깥 · `run.facilities` 제거) |
| `starfallBotanical.js` | **v1.6.x 신규** — STARFALL GARDEN 덩굴·꽃 픽셀 장식(팔레트 2종 · 픽셀맵 4종 · 오프스크린 베이킹 · 정수 브레젠험 덩굴 · 3스테이지 각성 배치 · 아치 바깥 여백 전용) |
| `starfallSprites.js` | **v1.6.x 신규** — 오프스크린 사전 캐시 스프라이트: 시설 9종(범퍼/타깃/슬링샷 Lv.1~3) + 플리퍼·공·초승달 + VFX 6종×F1~F5 + `warm()` 예열 |
| `ui.js` | DOM HUD·오버레이(시작/결과/이펙트 보상/일시정지/요약)·이펙트 칩·배너 · **v1.6.0: 시설 보상 화면 제거 · 일시정지 `시설 성장` 레벨 요약(별꽃 범퍼/달빛 열매/탄성 덩굴 Lv·×배율·다음 기준) · HUD `gameName` 서사명+부제 표시** (v1.3: 목표 % 바 수정·transform 진행 바·칩 간결화+발동 펄스 / v1.5: 보상 카드 `focusIdx -1` 기본·방향키 시에만 활성 / v1.5.1: NEXT OBJECTIVE·BOSS 별도줄 제거·칩 코드 제거·CH 86px+urgent/CLEAR·시너지 배지·4등급 뱃지·미니 캔버스 배선·`showPause/hidePause`·결과/요약 내부 ID 제거 · **v1.5.2 `트리거/이펙트` 라벨 + showTrigger 행 숨김 · 점수 구성 도넛(`pieHtml`/`pieModel`/`drawPieCanvas`/`drawScorePies`)**) |
| `main.js` | 부팅, 멀티터치 + PC 키보드 입력, 고정 1/60s 루프(프레임당 최대 3스텝), Web Audio 효과음(40ms 간격·동시 6발음), 백그라운드 일시정지 · v1.5 레인 직접 발사(차지/발사)·`kickback`/`return` 효과음·`SHOW_PERF_HUD` ms 계측기·터치 seq 로그 · v1.5.1 `Pmax/Rmax/Umax`(2초 창)·`⏸`/`P`/`Esc` 수동 일시정지(`manualPause`·dt 가드)·`소리 ON/OFF`(`pinball_sound`) |
| `minicards.js` | **v1.5.1 신설** — 보상/일시정지 미니 캔버스: 이펙트 17종 92×72 루프(`drawEffect`) · dpr 1.5 상한 · `start/stopAll` rAF 수명주기 · v1.5.2 `LOOPS` 17종 `{trigger,effect,showTrigger}` · **v1.6.0: `LOOP_MS = 2100`(~2.1초) · 공용 점등 도식 전면 폐지 · `SCENES` 17개 ID 각각 고유 함수(공 이동+범퍼/타깃/슬링샷 실제 충돌+회전 플리퍼) · S16만 트리거 없음(`showTrigger:false` → 자동 충전 → SAVE! → 꺼짐 유지) · N08 순서 무관+종료 코인 +1 · N04 동일 공 연속 궤적 · S13 좁은 청록 vs R20 넓은 주황(범퍼+타깃) · R19 공 3개+`+30%` vs L27 공 3개+최근접 타깃 1개 무지개 빔 1줄(`HP −2`) · 시설 비교 캔버스(`drawFacility`) 제거** |
| `index.html` | 마크업 + CSS (v1.6.0: 버전 v1.6.0 · `#screenRewardFacility` 삭제 · 시작 화면 잠든/달빛/별빛 정원 서사 + 시설 자동 성장 규칙 · iOS 스크롤 멈춤 방지 규칙 포함 / v1.4: 진행 바 CSS `transition` 제거 / v1.5: 하단 `#controls` 삭제·`#perfHud` / v1.5.1 `#nextObj`·`#bossRow` 삭제 · `#chCard` 86px+urgent/CLEAR · `#btnPause`·`#screenPause` · 4등급 카드 CSS+`legendShimmer` · `.miniCv` 92×72 / **v1.5.2 컴팩트 HUD·#chCard 78px·하단 safe-area+6px·`.overlay.ovFixed .ovBody` 버튼 고정·`.pieBox/.pieCv` 도넛·`.cardRow .lbl` 38px nowrap·목표 10,000/20,000/HP 100·v1.5.2 표기**) |

로드 순서: `physics.js → collision.js → effects.js → synergy.js → rewards.js → game.js → render.js → minicards.js → ui.js → main.js` (classic `<script>`, 전역 `Pinball*` 네임스페이스).

## 게임 규칙 요약

### 공통
- 기본 공 3개(`ballsLeft`). 기본 공(primary) 드레인 시 남은 공 −1, 0개이고 필드에 공이 없으면 실패.
- **멀티볼 추가 공(extra)은 독립 드레인** — 드레인해도 남은 공을 깎지 않는다. 동시 공 최대 3개.
- 멀티볼 타이머가 끝나도 살아 있는 공을 지우지 않는다(타이머만 만료).
- 플리퍼 좌/우 독립 멀티터치 — **화면 왼쪽 절반 터치 = 왼쪽 플리퍼 / 오른쪽 절반 터치 = 오른쪽 플리퍼**, 별도 **발사 버튼**만 유지(누르고 있으면 충전, 떼면 발사). 하단 HUD/상단 HUD는 `pointer-events:none`으로 터치를 막지 않는다.
- **PC 키보드(v1.3)**: 플레이 중 `←`/`→`(A/D) 좌우 플리퍼, `Space`(또는 ↑) 꾹 누르면 발사 차지(`plunger.down=true`, `repeat` 무시)·떼면 그 차지량만큼 차지샷(`850 + charge×1250`). 오버레이(시작/결과/요약) `Space`/`Enter` → 시작·다음·새 게임. 보상·시설 카드 `1·2·3` 즉시 선택 / `←→` 포커스 이동 / `Space`·`Enter` 확정. 오버레이에서 누른 `Space` 의 누름 상태는 phase 전환 시 `resetPlunger()` 로 차단되어 다음 게임 발사로 새지 않는다. `blur`/`visibilitychange` 에서 입력·플런저 해제.
- `pointerup`·`pointercancel`·`lostpointercapture`·화면 밖 종료(`pointerleave`)·`blur`·`visibilitychange`에서 입력 해제(고착 방지).
- 효과는 도전 조건을 실제 물리 충돌로 달성하면 **자동 발동**(수동 버튼 없음). 등급별 재발동 대기: 노멀 6 / 스페셜 8 / 레어 10 / 레전드 12초.

### v1.1 물리 구조
- **중앙 드레인 갭**: 플리퍼 피벗 x=93 / 265(x=179 중심 대칭), `FLIP_LEN=70`, rest 28°/152°, `FLIP_R=8` → rest 끝단 캡슐 표면 간격 **32.4px**(목표 26~38px, 공 지름 20). 작동(`up=true`) 시 끝단이 위로 쓸어올려 공을 세이브한다.
- **아웃레인 / 인레인 (v1.4: 좌우 대칭 Y-분기)**: 아웃레인 = 왼쪽 외벽(14)~분리 레일(44, 590~750) / 오른쪽 레일(314)~분리벽(344) → 통과 폭 **26px**(포스트 옆 23px, 공 지름 20px) → 그대로 드레인. 분리 레일 상단에 **원형 분기 포스트** PL(44,590) r5 / PR(314,590) r5 와, 포스트에서 위-바깥으로 뻗은 **깔때기 분기 암** (38,558)→(44,590) / (320,558)→(314,590) r1.5. 암 윗끝 표면(x=36.5) 왼쪽으로 떨어지면 외벽과의 20.5px 틈으로 **아웃레인**, 오른쪽은 암을 타고 포스트를 넘어 **인레인**(포스트~입구 가이드(78,590)-(90,636), 중심선 34px) → 바닥 레일(46,656)-(98,690) → 플리퍼 베이스로 복귀. (v1.3: 레일 40/318, 입구 78, 통과 폭 22px)
- **플리퍼 순서 조건은 실제 작동 타격만**: 물리 반발은 그대로이고, 플리퍼 이벤트에 `up/rising/active`를 실어 `f.up === true`인 타격만 N03·S11·R19·L27 순서 카운트에 인정한다. 정지 플리퍼에 부딪힌 것은 물리·이펙트 플래시만 일어나고 카운트 0.
- **발사 레인 원웨이 게이트**: 새 기본 공 스폰 시 `openLaneGate()`로 열리고, 발사한 공이 레인을 빠져나가 메인 필드로 나가면 자동 폐쇄(경사 게이트가 역진입 공을 필드로 되튕김). 다음 기본 공 스폰에서만 재개방.

### v1.1 콤보 · 점수 출처 · HUD
- **콤보(`COMBO`)**: 범퍼·타깃(보스 약점 포함)·슬링샷의 **실제 물리 충돌**만 +1, **공별 독립**(ballId). 해당 공이 플리퍼에 접촉하면 그 공만 초기화, 드레인 시 종료. 벽·가상 충돌은 증가 없음, 접촉 재무장(0.12s)으로 중복 0. 표시값 = 최근 유효 충돌 공 → 없으면 남은 공 중 최고값 → 없으면 0(내부 규칙, 하단 고정 표시는 없음).
- **콤보 마일스톤 즉시 보너스 (v1.3)**: 같은 체인(공별 콤보)에서 **`×5` 달성 시 즉시 `+300`**, **`×10` 달성 시 즉시 `+700`** — `effectBonus` 로 집계되어 그 충돌의 단일 팝업에 합산(`✦`)되고, 같은 체인에서 각 1회만 지급된다. 플리퍼 접촉으로 콤보가 초기화되면 새 체인에서 다시 획득한다. 가상 충돌은 콤보·마일스톤에 관여하지 않는다.
- **콤보 팝업**: 유효 충돌마다 큰 `COMBO ×N`(23~27px 펀치 스케일) + 그 아래 작은 총점 1줄. ×5/×10은 확대·파티클·링·전용 효과음. 같은 공의 직전 팝업은 빠르게 페이드아웃시켜 교체, **가까운 팝업은 방사/스태거 오프셋(0,0 → ±42,-42 → ±42,-84 → … → 그리드 나선 탐색)** 으로 겹침 0, hit 팝업 최대 5개(초과분은 조기 페이드아웃/만료).
- **점수 출처**: `baseScore`(기본 × 시설 강화 + 단계 규칙 보너스: 정예 장갑 파괴 +600·순차 +400/+1000) / `effectBonus`(N01·R19·R21·L26 배수, S17 현상금, N02 다음 타깃 +300, N05·R21 즉시 점수 — N03은 점수 보너스 없음) / `synergyBonus`(시너지 5종). 합 = 최종 점수(기존 총점 밸런스 동일). 충돌 1회에 총점 팝업 **1개**: 흰 `+N`(기본만) / 금 `+N ✦`(이펙트) / 보라 `+N ✧`(시너지) / `+N ✦ ✧`(둘 다). 보스 약점은 총점 팝업(위, 위로 이동)과 `-10 HP` 팝업(약점 아래, 아래로 이동)의 방향·좌표를 분리했다. 결과 화면에 게임별·런 전체 점수 구성 내역을 보여준다.
- **하단 HUD (`ACTIVE CHALLENGE`)**: 플리퍼 조작 영역 바로 위, **고정 높이 78px(v1.5.2 컴팩트 · 하단 home bar safe-area + 6px 여유)**. **모든 보유 수에서 `effects.owned` 획득순 strict 고정**(v1.5.2 — 진행/발동/CLEAR/쿨다운으로 자리 재정렬 없음, 새 이펙트는 맨 뒤). 시간 임박(≤2s/게이지 ≤25%)은 노랑/주황, 달성 순간 `CLEAR ✓` 초록 플래시. v1.2부터 우선순위 상위 **최대 2개**를 이름·진행/목표(`2 / 3 HIT`)·남은 시간(`2.4s`)·진행 바·순서 점등(`L → R → L`, `1 → 2 → 3`)으로 상세 표시하고 나머지는 **`+ N개 진행 중`**으로 축약한다. **고정 `CURRENT COMBO` 표시는 없다**(조향 지시 — 콤보는 충돌 순간 팝업만).
- **다음 목표 빨간 점(`•`)**: 현재 도전 조건의 다음 대상 오브젝트 바로 아래에만 작은 빨간 점. 시설 강화 외형·정예 장갑 방패/균열과 표식 언어를 분리했고, 정예전에서는 효과 목표가 없을 때 순차 타깃 규칙의 다음 번호 타깃에 점을 찍는다.

### GAME 1 · 잠든 정원 (일반전)
- 목표 **10,000점**, 공 3개. 기본 범퍼 A/B/C(별꽃) 3개 + 타깃 1/2/3(달빛 열매) 3개 + 슬링샷 좌/우(탄성 덩굴) 2개.
- 클리어 → **이펙트 카드 3택1** (노멀 55% · 스페셜 30% · 레어 13% · 레전드 2%, 칸마다 / 중복·보유 제외) → **곧바로 GAME 2 자동 진입** (v1.6.0: 선택형 시설 보상 단계 없음).

### 시설군 공유 자동 성장 (v1.6.0)
- `run.facilityGrowth = { bumper: { hits, lv }, target: { hits, lv }, sling: { hits, lv } }` — 같은 종류 시설은 **레벨 하나를 공유**한다. 어느 시설을 맞히든 시설군 누적 횟수가 오르고, 레벨업하면 필드의 같은 종류 시설이 모두 함께 성장한다.
- **별꽃 범퍼(A·B·C)**: 누적 **0 / 10 / 25회** → Lv.1 / Lv.2 / Lv.3
- **달빛 열매(타깃 1·2·3)**: 누적 **0 / 10 / 25회** → Lv.1 / Lv.2 / Lv.3 (보스 약점은 별개 — 성장 누적·배율 없음)
- **탄성 덩굴(슬링샷 좌·우)**: 누적 **0 / 7 / 15회** → Lv.1 / Lv.2 / Lv.3
- **점수 배율**: Lv.1 **×1.0** / Lv.2 **×1.2** / Lv.3 **×1.4** — 오브젝트 기본 점수(base)에만 곱한다. N01·R19·R21·L26·시너지 등 기존 트리거·이펙트·시너지 배율과 분리 집계.
- **실제 물리 충돌(!virtual)만 누적** — 가상 충돌(S13·R20·L26·L27 연쇄 등)과 시너지 추가 득점은 경험치에서 제외.
- **런 진행 중(GAME 1 → 2 → 3) 유지**, 런 종료·새 게임 시 초기화. 슬링샷은 외형·점수만 성장(반발력·물리 속도 불변).
- 레벨 표시는 별도 HUD 없이 **시설 자체의 작은 점 1~3개**(색 단계: Lv.1→Lv.2 청록/민트→Lv.3 금빛)로만. 레벨업 순간 해당 시설군 전체가 짧게 빛나고 작은 **`BLOOM UP!`** 피드백(큰 배너 없음). 일시정지 화면에서 시설 성장 요약을 확인한다.

### GAME 2 · 달빛 정원 (정예전)
- 목표 **20,000점**, 공 3개. 전용 규칙 2개:
  1. **장갑 범퍼** — 1타: 장갑 해제(청록 방패 테두리 → 금빛 균열 + `장갑 해제!`), 2타: 파괴 보너스 **+600** 후 재장갑(명확한 2타 루프).
  2. **순차 타깃** — 타깃 1→2→3 순서 적중 시 단계마다 **+400**(3단계 완성 시 추가 **+1,000**). 순서가 어긋나면 1로 초기화.
- 클리어 → **이펙트 카드 3택1** (레어 80% · 레전드 20%, 칸마다 / 레어 이상 보장) → 보스전 자동 진입.

### GAME 3 · 별빛 정원 (보스전)
- **보스 HP 100**, 공 3개, **v1.5.1: 별도 BOSS HP 줄을 없애고 맨 위 진행 바 자리에 빨간 `HP 90 / 100` 바로 통합**.
- 빨간 **약점 타깃**(kind `boss`, 179,150 r24) 실제 충돌 = **HP −10** + 강한 타격 연출(붉은 비네트·화면 흔들림·파티클·링·배너·팝업).
- **가상 타격**이 약점을 맞히면 **HP −2**(직접 타격의 20%). 가상 연쇄 깊이 상한 1로 무한 연쇄 불가.
- HP 0 = 승리, 공 0 = 패배 → 전체 런 요약 + 새 게임 버튼.

### 점수표 (기본값)
| 대상 | 기본 점수 | 배수 (v1.6.0 시설 성장 배율은 기본 점수 base에만 적용) |
|---|---:|---|
| 범퍼 | 150 | **시설 성장 Lv.1 ×1.0 · Lv.2 ×1.2 · Lv.3 ×1.4** · N01 버프 ×1.4 · R19 ×1.3 · L26 ×1.5 |
| 타깃(1·2·3) | 300 | **시설 성장 Lv.1 ×1.0 · Lv.2 ×1.2 · Lv.3 ×1.4** · R21 ×3 · R19 ×1.3 · L26 ×1.5 (보스 약점은 시설 배율 ×1.0) |
| 슬링샷 | 75 | **시설 성장 Lv.1 ×1.0 · Lv.2 ×1.2 · Lv.3 ×1.4** · R19 ×1.3 · L26 ×1.5 |

예: 기본 점수 기준 범퍼 150→180→210, 타깃 300→360→420, 슬링샷 75→90→105.

## 효과 17종 요약

| ID | 등급 | 이름 | 도전 조건 | 발동 효과 |
|---|---|---|---|---|
| N01 | 노멀 | **별꽃 리듬** | 5초 안에 범퍼 3회 | 다음 범퍼 3회 점수 +40% |
| N02 | 노멀 | **달빛 예열** | 7초 안에 서로 다른 타깃 2개 | 다음 타깃 적중 +300 (`effectBonus`) |
| N03 | 노멀 | **꽃잎 날개** | 좌·우 플리퍼 각각 실제 사용 (5초 안, 순서 무관) | 6초간 좌우 플리퍼 길이 70→74 (점수 보너스 없음) |
| N04 | 노멀 | **뿌리의 가호** | 8초 안에 같은 공으로 좌·우 플리퍼 각각 받아내기 (`f.up===true`) | 드레인 1회 구제 충전 (1회 소비) |
| N05 | 노멀 | **꽃잎 콤보** | 5초 안에 점수 오브젝트 4회 | 즉시 +500 |
| N06 | 노멀 | **달빛 정적** | 5초 안에 서로 다른 점수 오브젝트 3개 | 4초간 공 속도 15% 감소 (시간 배율 0.85) |
| N08 | 노멀 | **별씨앗 수집** | 한 게임에 서로 다른 타깃 3개 | 게임 종료 시 재화 +1 |
| S11 | 스페셜 | **쌍둥이 별씨앗** | 좌→우→좌 플리퍼 (7초) | 6초간 공 2개 멀티볼 |
| S13 | 스페셜 | **꽃가루 파동** | 6초 안에 서로 다른 범퍼 3개 | 다음 범퍼 충돌 시 인접 범퍼 2개 가상 충돌 |
| S14 | 스페셜 | **수호 꽃받침** | 한 스테이지에서 점수 오브젝트 5회 실제 타격 | 하단 위험 구역 (179, 768) 안전 범퍼 **30초간** 생성 (위로 반사 · 중복 없음 · 소멸 후 5회 다시 달성 시 재생성 · 마지막 5초 깜빡임) |
| S16 | 스페셜 | **마지막 꽃잎** | 스테이지 시작 시 자동 충전 | 이번 스테이지 첫 기본 공 드레인 1회 자동 구제 (재충전 불가) |
| S17 | 스페셜 | **황금 열매 표식** | 7초 안에 같은 타깃 2회 | 그 타깃 다음 적중 +1,200 |
| R19 | 레어 | **삼중 별씨앗** | 좌→우→좌 후 7초 안에 타깃 | 8초간 공 3개 + 모든 충돌 +30% |
| R20 | 레어 | **꽃가루 폭풍** | 4초 안에 서로 다른 범퍼 3개 | 다음 범퍼 충돌 시 다른 범퍼 + 인접 타깃 가상 충돌 |
| R21 | 레어 | **별열매 잭팟** | 12초 안에 타깃 1→2→3 (다른 타깃 스침 무시) | 즉시 +2,500 + 6초간 타깃 3배 |
| L26 | 레전드 | **별빛 순환** | 8초 안에 서로 다른 범퍼 2 + 타깃 2 | 8초간 실제 점수 오브젝트 충돌마다 가장 가까운 점수 오브젝트 가상 충돌 + 점수 1.5배 |
| L27 | 레전드 | **프리즘 개화** | 좌→우→좌→우 후 8초 안에 타깃 | 8초간 공 3개 + 충돌마다 가장 가까운 타깃 가상 충돌 |

**생존 구제 규칙 (v1.2)** — 구제는 **기본 공(primary) 드레인 시점에만** 1회 소비한다(추가 공 extra 드레인은 소비하지 않음). 동시 보유 시 **`S16` 라스트 찬스 우선 소비 → `N04` 더블 디펜스 보존** → 둘 다 소진되면 일반 드레인. 구제되면 남은 공 수를 유지하고 0.35초 뒤 발사 레인에 기본 공이 재스폰된다.

**가상 충돌 원칙** — `virtual: true`로 구분. 점수·타깃 보상(S17 현상금, R21 3배, N02 대기 보너스)·시너지 보너스·보스 피해는 처리하지만 **도전 카운터는 올리지 않고**, 가상 충돌이 다른 가상 충돌을 다시 일으키지 않는다(`virtualDepth` 상한 1).

## 시너지 5종 (v1.2: `N03+R19` 제거)

| 조합 | 이름 | 추가 효과 |
|---|---|---|
| N01 + S13 | 충격파 과충전 | 충격파 가상 범퍼 타격에도 +40% |
| S13 + R20 | 연쇄 확산 | 연쇄 폭발 가상 충돌 범위 확대(다른 범퍼 2 + 가까운 타깃 2) |
| S11 + R19 | 분열 연쇄 | 멀티볼 상태에서 R19 발동 시 +1,000 |
| S17 + R21 | 현상금 잭팟 | 잭팟(타깃 3배) 중 현상금 타깃 적중 시 +1,000 |
| R19 + L27 | 프리즘 오버드라이브 | 프리즘 멀티볼의 타깃 추가 적중마다 +200 |

## physics.js 최소 확장 (기존 물리 유지)

기존 고정 `1/60s` · 자동 서브스텝(8→**32**, v1.3 상한 다듬기) · 회전 플리퍼 `ω×r` · 범퍼 반발 · 드레인은 그대로이고,
원본 검증 테스트(`tmp/pinball-physics-lab/physics_test.js`) 9개 항목 결과가 확장 전과 **동일**하다(타이밍 제외 바이트 동일).
추가분:

1. **타깃(`table.targets`)**: 실제 공과 충돌하는 원형 타깃(`id`, `kind:'target'|'boss'`, 반발 e=0.55 + 최소 킥 170). `target` 이벤트 `{idx,id,kind,power,ballId}`.
2. **슬링샷(`table.slings`)**: `kind:'sling'` 선분(반발 e=0.60 + 최소 킥 320, 범퍼와 같은 방식). `sling` 이벤트 `{idx,id,...}`.
3. **접촉 추적(`contacts`/`rearm`)**: 페어(공 id + 대상)별 contact-active. 한 번 닿은 동안 중복 이벤트 없음, 분리 시 `contactExit` 발행 후 0.12초 재무장 뒤에만 재집계.
4. **ballId 보완**: 공-공 이벤트 `{ballId, ballIdB}`, `nudge`에 `ballId`.
5. **`flipperPower`**: `setFlipperPower(world, side, mult)` / `world.flipperPower` — 각속도(ω)에 곱해짐. 1.2배 → 타격 후 속도 실측 1.185배.
6. **센서(`table.sensors`)**: 비물리 사각 영역, `sensor` 이벤트 `{sensorId, kind, phase:'enter'|'exit', ballId}`. 드레인 위험 구역 `drainDanger`(v1.3: y 745–790)에 사용.
7. **`measureMaxOverlap`**에 타깃 포함.

### v1.2 물리 확장
8. **동적 플리퍼 길이**: `setFlipperLength(world, len)` (70~`FLIP_LEN_MAX`=74, `FLIP_LEN_RATE` 40px/s로 보간). 충돌(`collideFlippers`·`measureMaxOverlap`)과 렌더(`render.js`)가 모두 `f.len`을 읽는다. `drainGapForLen(len)`·`measureDrainGap(world)` — 70일 때 32.4px, 74일 때 25.32px(공 지름 20px 통과, 여유 5.32px).
9. **세이프티 범퍼**: `addSafetyBumper(world, x, y, r)` → `table.safety` 1개(중복 방지), `removeSafetyBumper(world)`(v1.3 30초 만료 소멸). `collideSafety` — e=0.9 · kick 380 · **위쪽 반사 보장**(vy ≤ −320, 수직 반사 시 좌우 편향) · `safety` 이벤트(점수·콤보·도전 카운터 없음) · 접촉 재무장 0.12s.
10. **슬로우 필드 시간 배율**: `setBallTimeScale(world, target)` (0.5~1). `world.ballTimeScale`이 `ballTimeScaleTarget`으로 `ballTimeScaleRamp`(1.0/s, 0.15 변화 ≈ 0.15s)만큼 보간된다. 공 적분·중력만 `h × ballTimeScale`로 느려지고 속도 벡터는 그대로 → 종료 시 속도 급변 없음. 플리퍼 접촉 표면 속도는 배율로 환산해 실제 상대속도 유지. 필드 전체 공(멀티볼 포함)에 동일 적용·중첩 없음.

**미포함(억지로 흉내 내지 않음)**: 자기장(force 훅)·텔레포트·리턴 레일·스피너 — 후속.

### v1.4 변경
14. **Y-분기 구조**: `OUTLANE_RAIL_X` 40→**44**(우측 314), `BRANCH_POST_Y` 590 · `BRANCH_POST_R` 5 · `BRANCH_ARM_TX` 38 · `BRANCH_ARM_TY` 558 · `BRANCH_ARM_R` 1.5 · `BRANCH_POST_E` 0.50. `buildTable()` 이 `table.posts = [{PL, PR}]` 와 `kind:'branch'` 선분 2개를 만든다. `collidePosts`(원형 반사, 점수·이벤트 없음)가 매 서브스텝 `collideSegments` 다음에 실행, `measureMaxOverlap` 에 포스트 포함.
15. **iOS 렌더 최적화**: 정적 레이어 `bgCanvas`(그라디언트·도트 그리드·벽·아치·레일·분기 포스트/암) → `ensureStaticLayer` 가 뷰 크기·테이블 변경 시에만 재구축(`bgRebuilds`), 매 프레임 `drawImage` 1회(`bgHits`). `fillTextCrisp`(어두운 1px 오프셋 fillText)로 윤곽선 텍스트 대체, 점선은 실선·알파로. `dpr` 상한 1.5.
16. **슬링샷**: `collision.js makeSlings()` 좌표 유지(y 404~452) — A/B 결과 참조.

### v1.3 변경
11. **세계 크기**: `WORLD_H` 700→800, `DRAIN_Y` 790, `DRAIN_OUT` 860, `FLIP_DEFS.py` 700, `laneRestY` 748, 발사 레인 바닥 y 760. 상단 오브젝트(범퍼·타깃·슬링·게이트)는 좌표 불변 → 타깃 3(462+12)↔플리퍼(700) 공백 **226px**.
12. **아웃레인/인레인**: `OUTLANE_RAIL_X` 40(우측 318), 인레인 입구 78/280 — 통과 폭 22px(중심 대역 26~28), 인레인 입구 중심선 38px. `measureDrainGap` 32.39px(70) / 25.32px(74) 불변.
13. **서브스텝 상한** `MAX_SUBSTEPS` 64→32 (최고 속도 2200에서 필요분 16의 2배 여유 — 터널링 0 유지).

## 로컬 실행

`index.html`을 브라우저에서 열면 된다(상대 경로 스크립트).

## 테스트 하네스 (워크스페이스 `tmp/pinball-v1.3/`·`tmp/pinball-v1.2-effects/`, 저장소 `prototypes/pinball-roguelike-v1-tests/`)

```bash
NODE=/workspace/.cache/node-local/node-v22.14.0-linux-x64/bin/node
# v1.6.0: test_v160.js (시설 자동 성장·rewardFacility 제거·새 이름 17종·스테이지명·minicards 고유 장면·MAX_DPR 1.0) + pw_v160.py (390×844·390×712 · 스크린샷 0장 · tmp/pinball-v1.6.0/)
$NODE prototypes/pinball-roguelike-v1-tests/test_v160.js
LD_LIBRARY_PATH=/workspace/.cache/chromelibs/usr/lib/x86_64-linux-gnu:/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v160.py
# v1.5.2: 43 checks (목표 원복 10,000/20,000/HP 100 · 멀티볼 리스폰 규칙+S16→N04 구제 · strict owned order 3~5개 · 잘림 방지 컴팩트/ovFixed · 도넛 원그래프 0/합계 · 트리거/이펙트+추가 득점 · 17종 {trigger,effect,showTrigger}+2박자 미니 루프+L27 교정 · 버전)
$NODE prototypes/pinball-roguelike-v1-tests/test_v152.js
LD_LIBRARY_PATH=/workspace/.cache/chromelibs/usr/lib/x86_64-linux-gnu:/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v152.py   # Playwright 390×844 + 390×712 실측 (스크린샷 없음 · tmp/pinball-v1.5.2/)
# v1.5.1: 52 checks (계측기 max · CH 확대/urgent·CLEAR · 칩 코드 0 · 보조 플리퍼 힌트 · 한글화 · 미니 캔버스 17종+시설 · 보스 HP 통합 · NEXT OBJECTIVE 삭제 · 일시정지 · 동적 L/R · CH 순서 고정 · 플리퍼 19rad/s · 시너지 배지 · 4등급)
$NODE prototypes/pinball-roguelike-v1-tests/test_v151.js
LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v151.py   # Playwright 390×844 실측 + 스크린샷 (tmp/pinball-v1.5.1/)
# v1.5: 59 checks (구제 장치+5지표·RETURN!·NEXT OBJECTIVE/TARGET LOCK 6유형·R21·포커스·레인 발사·perf HUD·텔레메트리)
$NODE prototypes/pinball-roguelike-v1-tests/test_v15.js
LD_LIBRARY_PATH=/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/lib/x86_64-linux-gnu \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v15.py   # Playwright 390×844 실측 + 스크린샷 (tmp/pinball-v1.5/)
# v1.4: 20 checks (strokeText/setLineDash 0·bgCanvas·dpr 1.5·바 transition 0·Y-분기 1,000구 낙하·슬링샷 A/B)
$NODE prototypes/pinball-roguelike-v1-tests/test_v14.js
# v1.3 8종 통합 패치: 75 checks (v1.4 기하 기대값 갱신: 레일 44/314·포스트·분기 암 포함)
$NODE prototypes/pinball-roguelike-v1-tests/test_v13.js
# 슬링샷 위치 A/B 재실행 (N 조건당 발사 수, 기본 240)
N=200 $NODE prototypes/pinball-roguelike-v1-tests/ab_slingshot_v14.js
# v1.2 회귀 (v1.3 좌표·목표·마일스톤에 맞춰 갱신): 104 + 59 + 54 + 58 checks
$NODE prototypes/pinball-roguelike-v1-tests/test_v12_effects.js
$NODE prototypes/pinball-roguelike-v1-tests/test_v12_regression_stage1.js
$NODE prototypes/pinball-roguelike-v1-tests/test_v12_regression_v11logic.js
$NODE prototypes/pinball-roguelike-v1-tests/test_v12_regression_3game.js
LD_LIBRARY_PATH=/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v14.py   # Playwright 390×844 실측 + 스크린샷 (tmp/pinball-v1.4/)
LD_LIBRARY_PATH=/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/lib/x86_64-linux-gnu \
  python3 prototypes/pinball-roguelike-v1-tests/pw_v13.py   # (v1.3 기준 스크린샷 — 기하 갱신 전 기록)
```
# v1.2 라이트 유저 효과 6종 (필수 15항목 + HUD): 104 checks
$NODE tmp/pinball-v1.2-effects/test_v12_effects.js
# v1.1 회귀 — N03 와이드 플리퍼 전환에 맞춰 갱신한 사본 3종: 59 + 54 + 58 checks
$NODE tmp/pinball-v1.2-effects/regression_stage1.js      # 물리 구조 59
$NODE tmp/pinball-v1.2-effects/regression_v11logic.js    # 콤보·점수 출처·HUD·빨간 점·배너·불변식 54
$NODE tmp/pinball-v1.2-effects/regression_3game.js       # 효과 17·시너지 5·확률·가상 연쇄·멀티볼 58
LD_LIBRARY_PATH=/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu \
  python3 tmp/pinball-v1.2-effects/pw_v12.py             # Playwright 390×844 실측 + 스크린샷
```
※ 저장소 `pinball-roguelike-v1-tests/`의 v1.1 원본(`test_stage1.js`·`test_v11_logic.js`)은 N03 구 동작(+500·N03+R19)을 전제하므로 v1.2에서는 위 `test_v12_regression_*` 사본을 기준으로 한다.

## 알려진 한계 (후속)

- v1.6.0: iOS 실기 WKWebView 에서 `dpr 1.0` 체감 렉 비교·미니루프 가독성은 아직 — 390×844/390×712 Chromium 헤드리스 실측까지다(스크린샷 0장 · `boundingBox()`·`lineCount`·픽셀 변화 수치). `MAX_DPR` 상수 하나(render.js)만 바꾸면 1.25/1.5 로 즉시 복귀한다. 시설 성장 수치는 우선 실험값(범퍼/타깃 10·25회, 슬링샷 7·15회 · ×1.0/1.2/1.4)이며 3게임 실플레이 도달률 측정 후 조정 대상이다.
- v1.5.2: iOS 실기 WKWebView 재검증은 아직 — 390×844/390×712 Chromium 헤드리스에서 `boundingBox()`·`lineCount` 실측까지다(Pickle 헤더 98 + 홈 바 34 제외 가용 높이 712 모의 · 실제 `env(safe-area-inset-bottom)` 값은 미검증). 도넛 차트·2박자 미니 루프는 재생/일시정지 화면에서만 렌더한다.
- v1.5.1: iOS 실기 WKWebView 미검증 — 미니 캔버스 17종 루프(보상/일시정지 화면에서만 rAF · 닫힘 시 `stopAll`), 86px ACTIVE CHALLENGE·92×72 미니 캔버스 내부 글자 가독성, `legendShimmer` 발열/배터리, `소리 OFF` 실제 무음 체감, 19 rad/s 플리퍼 손맛은 Chromium 헤드리스(봇 3시드)까지다.
- v1.5.1: `소리 ON/OFF` 는 `localStorage pinball_sound` 로 저장된다(미니앱 공유 값 — 같은 사용자의 다른 기기에서도 동일).
- v1.5: iOS 실기 WKWebView 체감 프레임·터치·가독성 미검증 — TARGET LOCK 2~3px 외곽선·배지 10.5px·발사 힌트는 Chromium 헤드리스까지다.
- v1.5: 구제 복귀는 인레인 입구(64,596)로의 복귀 발사다(아웃레인 채널 위가 슬링샷으로 막혀 수직 킥백은 y≈439에서 되돌아와 드레인). 봇 100스테이지 기준 평균 생존 26.31→28.61s(+8.7%), 구제 0.70회/스테이지, 구제 후 재드레인 92.9%.
- v1.5: 플리퍼 반응 계측은 로컬 메모리 로그(300개 링)만 — 저장·전송 없음. 실브라우저 터치→플리퍼 작동 14.6~15.1ms(1프레임), 터치→충돌 p50 48.3ms(공 이동 포함). 물리 속도는 바꾸지 않았다.
- v1.5: 판 최대화로 남은 좌우 ~21px 여백은 세로가 먼저 한계(폭 기준 최대 scale 1.048 은 view 높이 803 필요)라서 남는다 — 월드 빈 띠(x 0~14, 386~400, y 0~34)는 크롭됐다.

- 보스 약점 직접 타격 빈도: 자동 플레이 기준 90초당 4~5회. v1.1에서 중앙 드레인 갭이 뚫려 자동 플레이 봇은 보스전에서 더 자주 드레인된다(봇 기준 3게임 중 보스 클리어 실패 사례 있음 — 실제 사람 조작과 다름, 밸런스 수치는 변경하지 않음).
- iOS 실기(WebView 터치·오디오·FPS)는 Playwright Chromium 헤드리스로만 검증했다.
- 이번 3게임에는 시설 10종 중 2종(강화 범퍼·타깃 부스터)만 사용했고, 자기장·텔레포트 등은 포함하지 않았다.
- v1.2: 와이드 플리퍼 확장 폭은 중앙 드레인 갭 안전 여백(최대 74 → 갭 25.32px, 공 지름 20px)으로 제한된다(+4px). 캡슐 반지름(8) 때문에 끝단 4px 연장의 실제 접촉 면적 차이는 미세하고, 시각적으로는 금빛 확장·끝단 캡으로 구분한다. 갭을 더 줄이려면 공 지름 여유를 별도 합의해야 한다.
- v1.2: 세이프티 범퍼(179,668 r12)와 플리퍼 스윕의 최소 표면 간격은 19.15px(공 지름 20px보다 작아 그 틈에 공이 끼지 않음, 겹침 0). 바닥 중앙을 지키고 좌우 가장자리로는 드레인이 열려 있다.
- v1.2: 생존 구제(라스트 찬스·더블 디펜스)는 드레인된 공을 되살리지 않고 발사 레인에 새 기본 공을 재스폰한다(0.35초 뒤).
- v1.3: 아웃레인 통과 폭을 22px로 줄이면 충돌 반지름(벽 2 + 레일 2 + 공 10) 때문에 레일 중심 x=36(중심선 22px)이면 공 지름 20px가 물리적으로 못 들어간다 → **x=40(통과 폭 22px, 중심선 26px)** 으로 확정했고, 인레인 입구를 78(중심선 38px)로 넓혔다. 정적 중심선 비율 26:38 = 41:59.
- v1.3: 균일 낙하 실측(외벽~인레인 입구 구간) 아웃레인 40.3% : 인레인 59.7% (v1.2 46.7 : 53.3). 레일 상단 캡에 맞은 공이 왼쪽으로 튕겨 아웃레인으로 갈 수 있어 정적 비율보다 아웃레인이 다소 높게 잡힌다 — 추가 완화가 필요하면 레일 상단 베벨/킥백(후속 검토).
- v1.4: 옆 아웃레인 비율은 유효 진입 구간(공 중심 26~78) 기준 아웃레인 23.8% : 인레인 76.2% (v1.3 동일 기준 27.0%). v1.3 문헌 값 그대로의 17~78 기준(외벽 안쪽 스폰 9지점 포함)은 35.0% (v1.3 37.8%) — 20px 공과 벽 사이 최소 20px 틈 때문에 분기점을 x≈36~38 왼쪽으로 더 옮길 수 없다.
- v1.4: 슬링샷 상향(-20/-30px)은 봇 실험에서 명백한 개선이 없어 기존 y=404~452 유지(리포트 §3).
- v1.4: iOS 실기 WKWebView 체감 프레임·터치는 여전히 미검증 — dpr 1.5·bgCanvas 캐시·전환 제거는 Chromium 헤드리스 실측까지다.
- v1.3: 세이프티 범퍼 30초 만료는 `collision.syncFieldEffects` 가 매 스텝 확인하고 `physics.removeSafetyBumper` 로 제거한다. 30초 만료 시점에는 재발동 대기(8초)가 이미 지나 있어 5회 재달성 즉시 재생성된다(구현상 불가피하게 조기 만료된 경우에만 쿨다운이 남는다).
