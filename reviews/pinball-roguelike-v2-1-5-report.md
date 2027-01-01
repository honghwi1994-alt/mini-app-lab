# STARFALL GARDEN v2.1.5 — 하단 마이크로 바·칩 상세 팝업·도감 · 기물 간격 · LV.1/2/3 배지 · 17종 단일 조합 정합

- 날짜: 2027-01-01
- 앱: `0c654c5f-6796-46e3-89fc-91e4f32a9400` (라이브 배포 완료, 제목 `STARFALL GARDEN v2.1.5`)
- 기준: v2.1.4 (`index.html` md5 `c218ff24cb6b5c038efe640549bd6967`, GitHub `5171caa`)
- 결과물: **v2.1.5** `index.html` md5 **`e55fad5bd121fb2499282e08e0154d6f`** · 폴더 48파일 **2,238,786 B (2.135 MiB)** (배포 45파일 + 페이지 1 + 문서 2)
- 검증: `gate_v215.py` **51/51 PASS** · `pw_v215.py` **115/115 PASS**(390×650·712·844@2x, 콘솔 에러 0, 에셋 200 OK) · 30런×7 시뮬 **stuck/NaN/OOB 0 · elite ≤ normal** · bench D 30초 **R p95 0.4ms / max 0.7ms · over20ms 0** · `bg_stage1~3` 비율 오차 0.00016~0.00019, `bg_boss` 무수정

---

## 1. 수정 파일 · 핵심 변경점

| 파일 | 핵심 변경 |
|---|---|
| `index.html` | `v2.1.5` · **하단 ACTIVE CHALLENGE 박스 제거 → 얇은 2줄(23px) 반투명 바**(`#bottomHud`·`#chCard` `pointer-events:none` · `background: transparent` · border 0 · box-shadow none) + 아랫줄 `#bottomRow`(22px) **마이크로 칩 `#mchip0/1`(등급 색 점 `.mdot` + 2자 `.mtext`) + `#btnCodex` 도감**(탭 요소만 `pointer-events:auto`) · 3상태 CSS 유지(`chMintPulse .24s` inset 1px #3FE0C5, 배경 알파 .12→.09 · `chPip .26s steps(2)` 5×5 코너 핍 `#F3C052` + 주황·골드 바 · `chGoldPulse .26s` 배경 알파 .22→.16 → `#C9A96E` inset 1px · `clear` 상태 유지) · **칩 색 점 1회 점멸** `mdotBlink`/`mdotClear` · **`#chipPop` 상세 팝업**(조건/효과/범위/규칙/현재 상태) · **`#screenCodex` 조합 도감**(17종 그룹 NORMAL/SPECIAL/RARE/LEGEND · 92×72 miniCv · 조건/효과/범위/규칙 · 보유 배지 · 상단 범례에 `가상 타격 미반영`·`[ball]/[table]/[stage]`) |
| `ui.js` | `updateChallenge` — 2줄 압축 레이아웃(빈 상태 문구 1줄) · `updateMicroChips(items)`(등급 색 점·2자 약칭, 상태 cd/spent/urgent/clear, **전이당 1회** 색 점 점멸 + `getChipBlinkLog()`) · `showChipDetail/hideChipDetail`(현재 상태·카운트·타이머 포함) · `renderCodex/openCodex/closeCodex`(17종 miniCv `PinballMiniCards.start`) · `defRowHtml`·도감 모두 `def.trigger/effect/scopeText/rule` 에서만 생성 · 칩/팝업/도감 `pointerdown stopPropagation`(플리퍼 오발동 방지) |
| `main.js` | `codexPause` — 도감 열림 동안 게임 정지(`isPaused()`·`isCodexPaused()` 노출) + 입력 해제, 닫으면 `last=0/acc=0` · pointerdown 가드에 `codexPause` |
| `effects.js` | **17종 단일 테이블**: 각 정의에 `short`(2자 약칭)·`scope`·`scopeText`·`rule` 추가, `trigger/effect` 문구 정합(N08 `(순서 무관)` · S16 `스테이지당 1회` · S14 등) · `SCOPE_TEXT`/`scopeTextOf`/`shortOf` 노출 · 멀티볼 발동 3곳 `activateMultiball(run, n, d, 'R19'/'S11'/'L27')` id 전달 |
| `collision.js` | **§3 안전장치**: `TUNE.bossScoreToHp 600`·`bossVirtualCd 0.4`·`bossVirtualMaxPerWin 3`·`bossVirtualWin 1.5`·`multiballMax 3`·`multiballRecompense 300`·`chainDepthMax 3` · `tx`에 `bossTarget/bossSide` · **보스 팝업 분리**(`hitTarget`: 점수 팝업 `x = 보스.x ± (r+66)`, `bossSide` 좌우 번갈아 · `damageBoss`: HP 팝업 `x=보스.x · y=보스.y−r−46` 고정열) · **`convertBossEffectScore`**(보스전 효과+시너지 600점 = HP −1, `(환산)` 팝업, 무은행 잔액 `bossEffBank`) · **`bossVirtualAllowed`**(연쇄·프리즘 보스 가상 피격 0.4s 쿨다운 + 1.5s 창 3회 상한, 억제 카운트 `bossVHitSuppressed`) · **`activateMultiball`**(활성 중 재발동 시 재분열 금지 — 공 추가 없이 `+300`·시간 연장 · 새 발동도 캡 3 · `maxBallsSeen`/`multiballActivations` 기록) · `virtualHit` `chainDepth` 상한 3 강제 + `maxChainDepth` 기록 |
| `game.js` | `startNode`에서 `chainDepth/maxChainDepth/suppressedVirtual/bossEffBank/bossHpConverted/bossVHitCd/bossVHitTimes/bossVHitSuppressed/bossHitFlip/multiballActivations/maxBallsSeen` 초기화 |
| `physics.js` | **§2 간격**: `BUMPERS_NEW_XY` s1 `(138.1,318)/(306.9,318)/(222.5,364.4)` · s2 `(163,306.7)/(343.4,306.7)/(253.2,352.9)` · s3 `(137,294)/(313,294)/(225,339.6)` (클러스터 전체 −24/−24/−22) · `TARGETS_NEW_Y` 481/481/465.5 (보스 512 유지) · 반지름·x·보스전·우측 아웃레인 틈(일반 16.0/정예 22.0) 불변 |
| `render.js` | **LV.1/2/3 배지**: `drawLvPips`·`lngColor` 제거 → `drawLvBadge(cx,cy,lv,kind)`(Lv.1 `#8FA3B6` 슬레이트 · Lv.2 `#3FE0C5` 민트 · Lv.3 `#F3C052` 골드 · 정수 기기 픽셀 스냅 · fillRect/fillText만 · `imageSmoothingEnabled=false` 유지 · `shadowBlur` 0) 범퍼 3개·타깃 3개 하단 림 밀착 · **`LV UP!` 단발 팝업**(`kind:'bloom'`, text `LV UP!`, life `0.7`, color `#F3C052`, 레벨업 `bloomUp` 플래시에서만 1회, 기존 `BLOOM UP!` 제거) · **보스 팝업**: `bossTarget` hit 팝업은 좌우 고정(스태거 제외), `bossDamage`는 보스 위 고정열에 24px 위로 스택, 위로 떠오르는 애니메이션 · 프리웜 `LV UP!`·`LV.1 LV.2 LV.3`·`-10 HP (환산)` |
| `minicards.js` | **변경된 미니루프/라벨 동기화**(아래 §3 목록) — N04·N08·S11·S13·R19·R20·L26·L27 장면 라벨/동작 갱신 |
| `v2data.js` | **정예 목표 상향**: `goalElite` P1 `7,500→9,000` · P2 `11,000→17,000` · P3 `18,000→20,000` (일반 5,000/7,500/13,000 유지) |
| `bg_stage1~3.webp` | `prep_bg_v215.py`로 스프라이트 재합성(범퍼 새 y·타깃 481/465.5) · 크기·비율 유지: 711×1200(0.00016) / 760×1200(0.00018) / 704×1200(0.00018) · 70,352 / 107,900 / 137,072 B. `bg_boss.webp` **무수정**(md5 `26b0e282458f3fbbbdf88a6db11439bf`) |
| `README.md` / `BACKLOG.md` | README v2.1.5 요약·검증 갱신 + **`MAX_DPR = 1.5` 최신화**(v1.6.0 구 1.0 문구에 원복 경위 명시 · render.js 행 갱신) · BACKLOG §25 추가 |
| 변경 없음 | `rewards.js`·`synergy.js`·`starfallArt.js`·`bench.js`·아트 23종·`s_*` 5종 |

---

## 2. 요구사항 반영 확인

### [1] 하단 액티브 바 리디자인
- 두꺼운 `ACTIVE CHALLENGE` 박스 제거 → `#bottomHud` 높이 **47px**(`#chCard` 23px 2줄 + `#bottomRow` 22px + safe-area) · 반투명 그라데이션 · `#bottomHud`/`#chCard` **`pointer-events: none`** · 탭 가능한 칩 2개·`도감` 버튼만 `pointer-events: auto`.
- 좌/우 플리퍼 터치 침범 0: 플리퍼 최대 화면 y(571) < 칩·도감 상단(628) — 실측 `top > flipMax + 4` (650/712/844 전부) · 캔버스 좌/우 pointerdown → L/R 플리퍼 seq 증가, 칩 pointerdown → 플리퍼 발동 0.
- 아랫줄 **마이크로 칩 2개**(등급 색 점 + 2자 약칭) + **도감** 버튼 고정 · 칩 탭 → **상세 팝업** 오픈(이름·등급·조건·효과·범위 `[ball]/[table]/[stage]`·규칙·현재 상태) · ✕/재탭 닫기.
- 3상태 피드백 유지: 평상시 저대비 · 카운트 전진 `chMintPulse 240ms`(쿨다운 240ms) · 달성 직전 `chPip 260ms steps(2)` 5×5 핍 + 주황·골드 바 · CLEAR `chGoldPulse 260ms` → 차분한 `#C9A96E` inset 1px. 반투명 배치에 맞춰 **배경 플래시 알파만 소폭 하향**, 1px 테두리·5×5 핍 대비 유지.
- **달성 직전·CLEAR 전이에서 해당 칩 색 점 1회 연동 점멸**(`mdotBlink`/`mdotClear`, 전이당 1회 — 같은 상태 반복에 추가 점멸 0).

### [2] 기물 간격 & 보스전 팝업 분리
| 스테이지 | 범퍼 A/B/C y | 타깃 y | C↔T2 rim-to-rim (전 → 후) | 타깃 clearGap |
|---|---|---|---|---|
| s1 | 342/342/388.4 → **318/318/364.4** | 473 → **481** | 43.5 → **75.5 (+32.0)** | 43/43 유지 |
| s2 | 330.7/330.7/376.9 → **306.7/306.7/352.9** | 473 → **481** | 50.1 → **82.1 (+32.0)** | 41/41 유지 |
| s3 | 316/316/361.6 → **294/294/339.6** | 460.5 → **465.5** | 44.4 → **71.4 (+27.0)** | 48/48 유지 |
| boss | 무수정(377.3/377.7/427.3) | 512 | 37.7 유지 | 36/36 유지 |
- `bg_stage1~3.webp` 스프라이트 재합성(비율 오차 ≤0.00019), `bg_boss.webp` 무수정 · 일반전 우측 아웃레인 닫힘 16.0(<20, 공 낙하 통과 0/8) · 정예 22.0 개방(통과 ≥6/8) 유지.
- **보스전 팝업 분리**: HP 피해 팝업 `-10 HP`는 **보스 위 고정열**(`x=보스.x`, `y=보스.y−r−46`부터 24px 위로 스택 · 위로 살짝 상승) · 점수 `+300` 팝업은 **타깃 바깥 좌/우 번갈아**(`x=보스.x ± (r+66)`, `bossSide` +1/−1) · 렌더 팝업 박스 교차 **0**(HP끼리·HP↔점수 모두).

### [3] 정예전 역전 & 전역 판정 안전장치
- 정예 보너스 상수 유지(장갑 +600 · 순차 +400×3 · 완성 +1,000) · `goalElite` 상향 9,000 / 17,000 / 20,000 → 30런 시뮬 클리어 **normal 29/16/3 vs elite 25/15/3 (elite ≤ normal)** · boss 3/30.
- 가상/추가 타격(S13·R20·L26·L27) **조건 카운터 0**: `virtualHit`→`hitBumper/hitTarget(virtual)`가 `E.onRealHit` 이전에 return — 실측 보류 발동 1회당 `onRealHit` 호출 정확히 1회(실제 타격분) · N01 버프 소비도 1회 · `chainDepthMax 3` 강제(실측 maxChain 1 ≤ 3, 시뮬 전 스테이지 ≤1) · `suppressedVirtual` 기록.
- **멀티볼**: 활성 중 재발동은 재분열 금지(공 수 유지 2→2) + `+300` 보정 + 재발동 시점 +6s 연장 · 동시 최대 공 캡 3(초과 스폰 거부, 시뮬 maxBalls 3).
- **판정 범위 명시**: 17종 `scope` — `[ball]` N04·S11 / `[table]` N01·N02·N03·N05·N06·S13·S14·S16·S17·R20·L26 / `[stage]` N08·R21 / `[ball/table]` R19·L27.
- **보스 환산**: 점수형 효과(효과+시너지 600점 = HP −1 · `(환산)` 팝업 · 시뮬 boss hpConv 71회) · 연쇄·추가 타격 보스 가상 피격 내부 쿨다운 0.4s + 1.5초 창 3회 상한(0.05s 간격 12회 중 2회만 허용, 10회 억제; 0.45s 간격 8회 중 창 내 최대 3회).

### [4] 17종 단일 조합 밸런스·문구 (effects.js 단일 테이블)
- N01·N02·N03·N04·N05·N06·N08·S11·S13·S14·S16·S17·R19·R20·R21·L26·L27 — 기존 조건/효과 수식·수치는 유지하고 **정합 문구·범위·규칙**을 명시. `S11/R19/L27` 활성 중 재발동 보상, `S13` 좁은 청록 vs `R20` 넓은 주황, `R19` 순수 3분열 vs `L27` 3분열+프리즘 빔, `L26` 방사형 전격, `N08` 순서 무관, `N04` 수동 조건 달성형/스테이지당 1회 vs `S16` 자동 발동/스테이지당 1회.
- **모든 표면 1:1**: 카드·상점·보상·일시정지·도감·칩 상세 팝업이 `def.trigger / def.effect / scopeTextOf(def) / def.rule` 만 렌더 — ui.js 하드코딩 효과설명 0 · PW에서 각 표면 innerText가 정의 문자열을 포함하는지 검사(불일치 0).

### [5] 잔여 정리
- `README.md` `MAX_DPR = 1.5` 최신화(구 1.0 문구 정리, render.js 행 갱신). `contact@pickle.com` 초안·핀볼 스토어 아이콘은 건드리지 않음.

### 추가 지시 `#73008` — minicards·설명 1:1
- 미니루프/라벨 변경 목록:
  - `N08`: 3→1→2 순서(순서 무관) 유지 + 라벨 `순서 무관` → 완료 시 `보상 +1`
  - `N04`: `L→R 수동` → `SAVE 1회` (수동 조건 달성형·스테이지당 1회)
  - `S11`: `L→R→L` → `x2 6s` → 후반 `재발동 +300` (공 추가 대신 보정)
  - `S13`: `A·B·C` → `좁게 2` (청록, 옆 범퍼 2개만)
  - `R20`: `A·B·C` → `넓게` (주황 폭발 링 + 타깃)
  - `R19`: `L→R→L` → `3분열 +30%` (프리즘 빔 없음)
  - `L26`: `B2·T2` → `방사형 ×1.5` (보라 전격 4방향 방사)
  - `L27`: `L→R→L→R` → `3분열` + 프리즘 빔 `HP -2` (3구 표현 추가)
- 도감·상점·보상·카드·일시정지·칩 상세 팝업의 조건/효과/범위/규칙 문구가 `effects.js` 정의와 1:1(불일치 0) · PW `K1~K3`·`J2`·`D6` 통과.

### 추가 지시 `#73049` — LV.1/2/3 배지 · LV UP!
- 범퍼·타깃 아래 **3칸 핍 제거**(`drawLvPips` 삭제) → 하단 림 밀착 **`LV.1`/`LV.2`/`LV.3` 배지**: Lv.1 슬레이트 `#8FA3B6` · Lv.2 민트 `#3FE0C5` · Lv.3 골드 `#F3C052` · 정수 기기 픽셀 스냅 · `shadowBlur` 0 · `imageSmoothingEnabled=false` 유지 · 라벨/기물과 겹침 없이 배치(PW·스샷 확인).
- 레벨이 오르는 순간에만 **황금 플래시**(`bloomFlash`) + **`LV UP!` 단발 팝업 0.7초**(`kind:'bloom'`, `lv` 포함) — 기존 `BLOOM UP!` 대체, 중복 0 · 레벨이 오르지 않은 타격에는 팝업 추가 0. 스샷 `09-lvup-badge.png`.

---

## 3. 검증 결과

### 3.1 `gate_v215.py` **51/51 PASS** (quickjs + 정적)
- §2 지오메트리 4스테이지·아웃레인 틈/낙하(일반 통과 0/8 · 정예 ≥6/8) · 배경 비율 오차/`bg_boss` md5.
- §3 정예 목표·보너스 상수·안전장치 상수 · 가상 타격 카운터 미반영(onRealHit 1회) · depth ≤3 · 멀티볼 재분열 금지/캡/보정 · 보스 팝업 좌표/교차 0 · 보스 환산 1,200점=HP −2 · 가상 피격 쿨다운/창 상한.
- §4 17종 ID/약칭/범위 매핑/규칙 문구 · §1 CSS·DOM·JS 정적(LV 배지 포함) · README.

### 3.2 30런 × 7 물리 시뮬 (quickjs, `sim_v215.py`)

| 모드 | clear/30 | fails | timeouts | drains(L/R) | directR | maxChain | maxBalls | hpConv | stuck/NaN/OOB |
|---|---|---|---|---|---|---|---|---|---|
| normal1 | **29** | 0 | 1 | 38(25/13→23/15) | 2 | ≤1 | 3 | 0 | 0/0/0 |
| normal2 | **16** | 2 | 12 | 26 | 1 | ≤1 | 3 | 0 | 0/0/0 |
| normal3 | **3** | 0 | 27 | 8 | 0 | ≤1 | 3 | 0 | 0/0/0 |
| elite1 | **25** | 3 | 2 | 42 | 8 | ≤1 | 3 | 0 | 0/0/0 |
| elite2 | **15** | 1 | 14 | 35 | 8 | ≤1 | 3 | 0 | 0/0/0 |
| elite3 | **3** | 0 | 27 | 7 | 3 | ≤1 | 3 | 0 | 0/0/0 |
| boss(6구간) | **3** | 27 | 0 | 101(52/42 → 52/49) | 9 | ≤1 | 3 | **71** | 0/0/0 |

- **elite ≤ normal**: 25≤29 · 15≤16 · 3≤3 (역전 해소) · stuck/NaN/OOB 전 스테이지 0 · 최대 겹침 ovMax 0.00~0.80 · 멀티볼 활성 18/5/1/5/6/2/6회 · 보스 HP 환산 71회 발생해도 boss clear 3/30 유지(v2.1.4와 동일).

### 3.3 `pw_v215.py` **115/115 PASS** (390×650 · 390×712 · 390×844@2x)
- 콘솔/페이지 에러 **0** · 에셋 200 OK · 타이틀·지도·상점·보상·일시정지·도감 fit/가로 넘침 0.
- 하단 바: pointer-events none · 투명/테두리 0/블러 0 · 두께 23px · 칩 2+도감 · 플리퍼 터치 미침범(실측) · 캔버스 좌/우 터치로 L/R 플리퍼 동작·칩 터치는 미발동.
- 칩: 등급 색 점(슬레이트/민트) + 2자 약칭(별꽃/파동) · 탭 상세 팝업 1:1 · ACTIVE CHALLENGE 3상태 + **칩 색 점 1회 점멸**(urgent/clear 각 1건, 반복 0).
- LV 배지 색 3종 · **LV UP! 0.7초 단발 팝업 + 황금 플래시** · 비레벨업 타격 팝업 0.
- Stage1/2/3/elite 지오메트리(gap 75.5/82.1/71.4 · 43/41/48 · 16.0/22.0 · 롤오버 2 · 보스 코어 0) · 보스전 HP/점수 팝업 분리·교차 0.
- 도감: 17종 · 17 miniCv(138×108 · 1.278 · pixelated · 2.1s · active 17) · 17종 텍스트 1:1 · 잘림 0 · 열림 동안 일시정지 · 닫으면 해제.
- 일시정지·보상·상점: 조건/효과 라벨·정의 문구 1:1·썸네일 규격.

### 3.4 bench D 30초 (844@2x)
- 표본 1,801 · rAF 60Hz · 간격 p95 16.8 / max 16.8ms
- **R p95 0.4ms / max 0.7ms** · P p95 0.2 / max 0.2 · U p95 0.1 / max 0.2
- **over20ms 0건** · over33 0 · over50 0

### 3.5 라이브 배포 · GitHub
- `mini-app update 0c654c5f-… --file mini-apps/pinball-roguelike/index.html --seen pDGVMX2…RDQ` → `ok updated`, 제목 `STARFALL GARDEN v2.1.5`, 페이지+폴더 45파일, 저장값 2개 유지.
- `mini-app pull … --out tmp/starfall-v215/pulled-index.html` md5 **`e55fad5bd121fb2499282e08e0154d6f`** = 로컬 `index.html` md5 일치(68,251 B).
- GitHub `repos/mini-app-lab` `origin/main`: 코드·테스트·리포트 커밋 **`8ca9d7f`** (`5171caa..8ca9d7f`). `prototypes/pinball-roguelike-v1/` = 앱 폴더 diff 0. `phase1/` 변경 0 · 변경 파일 전부 `prototypes/pinball-roguelike-v1*/` 하위.

---

## 4. 전체 폴더 용량 · 파일 수 (v2.1.4 → v2.1.5)

| 구분 | v2.1.4 | v2.1.5 | 증감 |
|---|---|---|---|
| 파일 수 | 48 | **48** | 0 |
| 전체 용량 | 2,202,627 B | **2,238,786 B (2.135 MiB)** | **+36,159 B (+1.64%)** |
| 코드 10파일 | index 60,143 · ui 58,459 · render 123,799 · physics 82,495 · effects 74,454 · collision 42,574 · game 33,618 · main 29,604 · v2data 15,135 · minicards 17,853 | index 68,251 · ui 67,514 · render 124,087 · physics 82,773 · effects 77,495 · collision 47,560 · game 33,895 · main 29,951 · v2data 15,351 · minicards 20,069 | **+36,712 B** (index +8,108 · ui +9,055 · render +288 · physics +278 · effects +3,041 · collision +4,986 · game +277 · main +347 · v2data +216 · minicards +2,216) |
| 배경 3장 | 70,586 · 108,360 · 135,902 | **70,352 · 107,900 · 137,072** | +476 B |
| 문서 2파일 | BACKLOG 69,189 · README 73,293 | **71,454 · 77,899** | +6,871 B |
| 신규 에셋 | — | 0장 | 0 B |

- 라이브 업로드 파일(문서 2종 제외) 합계 = 2,238,786 − 71,454 − 77,899 = **2,089,433 B**.

---

## 5. 스크린샷 (`tmp/starfall-v215/`, 390×650@2x)
1. `01-stage1-normal-650.png` — 얇은 2줄 하단 바(빈 상태) · 마이크로 칩 2(—) + 도감 · LV.1 배지
2. `02-stage1-chip-detail.png` — 칩 탭 상세 팝업(별꽃 리듬 · 조건/효과/범위 [table]/규칙/현재 상태)
3. `03-active-pulse-chip-blink.png` — CLEAR 골드 플래시 + 칩 `별꽃` clear 강조·색 점 점멸
4. `04-boss-battle-popups.png` — 보스 위 `-10 HP` 스택 vs 좌/우 바깥 `+300` COMBO 팝업 · LV.3/LV.2 배지
5. `05-stage2-650.png` — Stage2 간격 확대(범퍼 306.7/C 352.9 · 타깃 481 · LV.1)
6. `06-stage3-650.png` — Stage3 간격 확대(294/339.6 · 타깃 465.5)
7. `07-stage1-elite-650.png` — 정예전(기믹 배지·힌트·순차 태그·우측 아웃레인 개방)
8. `08-codex-650.png` — 조합 도감 17종(그룹·miniCv·조건/효과/범위/규칙·범례)
9. `09-lvup-badge.png` — 레벨업 순간 `LV UP!` 골드 팝업 + LV.3(골드)·LV.2(민트) 배지

## 6. 알려 둘 것 · 남음
- 보스 `-10 HP` 팝업 고정열(보스 위)은 연타로 4개 이상 쌓이면 보스 이름 명판 부근까지 올라간다 — 점수 팝업(좌/우 바깥)과는 겹치지 않지만 명판과 일부 겹칠 수 있음(추가 여백이 필요하면 시작 y 를 −8 조정).
- 보스전 점수형 효과 HP 환산(600점=1)으로 시뮬에서 71회 환산이 발생했으나 boss 클리어는 3/30 그대로 — 실기 체감은 별도 확인 필요.
- `S16` 은 brief 표기 `[table]` 를 따랐으나 실제 코드상 스테이지당 1회(판 전체) 자동 구제 — 규칙 문구에 스테이지당 1회를 명시해 두었다.
- `contact@pickle.com` WebView 렉 제보 초안·핀볼 스토어 아이콘 재드로우는 그대로 보류.
