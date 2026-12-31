# 핀볼 로그라이크 v1.7.0 — 본판 시안 전면 리워크 + ref8 PNG 미니루프 + 게임 카드/결과 화면

대상: `🕹️ 핀볼 로그라이크` (`0c654c5f-6796-46e3-89fc-91e4f32a9400`, `mini-apps/pinball-roguelike/`)
기준 시안: `downloads/starfall-refs/ref1.png` · `ref3.png` · `ref5.png` · `ref8.png`, `attachments/2026-12-31/photo-71318dd8523144aab43e96b3ff6fd5ec.jpg`

## 0. 무수정 제약

`physics.js` · `collision.js` · `effects.js` · `synergy.js` · `rewards.js` · `game.js` · `bench.js` · `main.js` **0줄 수정**.
(`git diff --stat` 상 변경 파일: `index.html`, `render.js`, `starfallSprites.js`, `starfallBotanical.js`, `minicards.js`, `ui.js` + 신규 `starfall-miniloop17.png`)
`MAX_DPR = 1.5` · `imageSmoothingEnabled = false` · `image-rendering: pixelated` · `shadowBlur` 0 · `#perfHud` 기본 OFF · `bgCanvas` 스테이지별 1회 캐시 유지. `phase1/` 무수정.

## 1. 본판 리워크 (`starfallSprites.js` · `render.js` · `starfallBotanical.js` · `index.html`)

### 1-1. 판 최대화 2차 — 좌우 검은 레터박스 제거
- `VIEW_TOP = 34`, `VIEW_BOTTOM = 794` 로 세로 크롭을 아치 꼭대기(40)~드레인(790)에 딱 맞춤.
- 가로 크롭은 stage 비율에서 동적으로 계산: `scale = Math.min(h / ch, w / 404)`, `cw = w / scale`, `crop.x0 = 200 - cw/2`.
  - 390×844: `scale 0.8783`, 가시 월드 x `-22 .. 422` (폭 444 world → 검은 여백 0)
  - 390×712: `scale 0.7046`, 가시 월드 x `-76.7 .. 476.7`
- 배경(bgCanvas)은 보이는 world 범위 전체를 채우고, 테이블 바깥 여백은 황동 파이프·덩굴·꽃·별가루로 채운다.

### 1-2. 슬링샷(좌/우) — 치명적 버그 수정 + ref3 삼각 황동 리벳 프레임
- 원인: 기존 `drawSling` 이 충돌 선분 위에 얇은 대각선 막대(halfW 3.2px)만 그리고 레벨 핍 1점을 `snx*9` 바깥에 띄워 그려 "막대기 + 떠 있는 주황 점"으로 보였다.
- 수정: 충돌 선분 `(26,404)-(72,452)` / `(332,404)-(286,452)` 를 빗변으로 하는 **직각 삼각 프레임**을 그린다.
  - 3겹 베벨(어두운 외곽 9px → 황동 7px → 밝은 면), 리벳 3개(모서리), 어두운 청록 내부 패널(베벨 안쪽 삼각형).
  - 레벨 성장: Lv.1 얇은 줄기 → Lv.2 풍성한 잎 4장 → Lv.3 꽃·봉오리 2개 + 타격면 민트/골드 하이라이트. 덩굴·잎·꽃은 패널 삼각형 안쪽 판정(`inPanel`)으로 프레임 밖으로 나가지 않게 가둠.
  - 레벨 핍(1~3칸)은 스프라이트 하단에 포함 → render.js 의 별도 점 표시 제거.
  - 우측 슬링은 완전 좌우 반전.

### 1-3. 타깃 `1·2·3` — Option B (ref1)
- `TARGET_W/H = 46×58` · `TARGET_AX/AY = 23/24` · 충돌 반경 r=12 그대로.
- 황동 받침대(saucer + 발 + 리벳 2) 위에 둥근 봉오리 실루엣:
  - Lv.1 닫힌 금빛 씨앗/봉오리(5단 명암 + 껍질 문양 + 작은 잔잎) → Lv.2 민트·그린 잎 4장 + 꽃잎 개방 → Lv.3 별빛 열매 + 십자 반짝임 5곳.
- `1 / 2 / 3` 숫자는 받침대 아래(`tg.y + 27.5`), 레벨 핍은 그 아래(`tg.y + 36.5`) → 열매를 가리지 않는다.

### 1-4. 범퍼 `A·B·C` — 별꽃 유지 + 이름표 분리
- 별꽃 코어 디자인 유지(사용자 호평) · `BUMPER_SIZE 60`(중심 30) · 충돌 반경 r=22 그대로.
- 두툼한 황동 링(19.6~24.6) + 리벳 4개 + 링 위 5칸 게이지 아크.
- `A / B / C`(균열 시 `!`)는 링 바깥 아래 **황동 명판**(`bmp.y + 38`), 레벨 핍은 명판 아래(`+49.5`)로 분리 → 별꽃이 온전히 보이고 정예 장갑(방패/균열) 표시도 유지.

### 1-5. 황동 파이프 레일 · 플리퍼 · SAVE! 초승달
- 모든 벽·가이드·분리벽 선분을 `drawBrassPipe`(외곽선 → 황동 몸통 → 아래쪽 그림자 밴드 → 위쪽 하이라이트 밴드, 둥근 캡)로 교체.
- 상단 아치 24선분은 `archPts` 단일 경로로 그려 이음매 구슬 제거.
- 인레인 하단 레일 끝~플리퍼 피벗 사이에 `drawBrassBoss` 이음 보스, Y-분기 포스트도 같은 황동 보스로 통일.
- 하단 드레인 바(`y 791.5`) 추가.
- 플리퍼: `FLIP_W/H = 96×24 · PIVOT 12,12 · LEN 70 · R 8`(충돌 불변, 보이는 반지름 9.6) — 황동 몸통 5단 음영 + 1px 외곽 + 꽃잎 음각 + 둥근 피벗 리벳 + 끝단 캡. render.js `fk = (f.len + 20) / (FLIP_LEN + 20)`.
- 공: `BALL_SIZE 30 / BALL_C 15` (보이는 반지름 13 · 충돌 10 불변).
- `SAVE!` 장치: 네모 민트 하우징·스프링 코일 제거 → 22px 민트 초승달(글로우 2겹) + 작은 `SAVE!` 라벨, 소등 시 어두운 회색.

### 1-6. 외곽 덩굴·꽃 (`starfallBotanical.js`)
- 상단 코너 외에 **좌우 외곽 여백**(world x ≤ 2 / ≥ 398, 가시 크롭 안)에 스테이지별 덩굴 추가:
  - 1 잠든 정원: 마른 덩굴 3줄기 + 봉오리 4 · 잎 4
  - 2 깨어나는 정원: 에메랄드 덩굴 5줄기 + 잎 6 + 반개화 달꽃 4
  - 3 별빛 정원: 굵은 덩굴 + 잎 6 + 금빛 별꽃 3 + 달꽃 3 + 별가루
- 플레이 영역(아치 안쪽·벽 안쪽) 침범 0px (test_v170 `1e` 통과 · 아치/벽 표면에서 ≥2px).

## 2. 미니루프 17종 — `ref8` PNG 스프라이트 시트 + 2.1초 점등

### 2-1. 시트
- 파일: `mini-apps/pinball-roguelike/starfall-miniloop17.png` · **824×164 · 42,986 B (≈42 KB)** · 96색 팔레트 PNG.
- `ref8.png`(2688×1512)에서 17칸의 중앙 도식 박스만 정밀 crop(3px 아트 그리드를 1/3 BOX 다운샘플 → 네이티브 픽셀).
  - 제외: 바깥 카드 테두리 · 카드 제목 · 우상단 체크(✓) · 맨 아래 중복 캡션.
  - rare/legend 는 체크 아이콘이 도식 박스 모서리에 걸쳐 있어, 왼쪽 위 모서리를 좌우 반전 복사해 덮음.
- `mini-app update` 폴더 첨부로 함께 배포됨(로컬 PNG 1장 · 외부 URL 0).

### 2-2. `effects.js` 대조 교정 (시트에 직접 반영)
| 항목 | 시안(ref8) | 실제 effects.js | 처리 |
|---|---|---|---|
| `N08 별씨앗 수집` | `+1 coin` | "게임이 끝나면 보너스 재화 +1" | `coin` 덮어쓰고 **`+1`** 로 교정 · 하단 진행률 핍 3칸 유지 |
| `S16 마지막 꽃잎` | `Auto Trigger` | `showTrigger:false` 자동 충전 | **AUTO 배지**(금 테두리)로 교체 |
| `N04 뿌리의 가호` | `L → R Lane` | 왼쪽·오른쪽 플리퍼 둘 다 받기 | **`L → R Flip`** 으로 교정 |
| `S14 수호 꽃받침` | 5 Hits ★★★★★ → GUARD | 5번 맞히기 → 안전 범퍼 30초 | 체크 없이 **진행률 핍 5칸** |
- 나머지 14종의 수치·문구(`+40% x3`, `+300`, `6s Wide`, `+500`, `SLOW 4s`, `2 BALLS`, `MINT SHOCK`, `+1200`, `3 BALLS +30%`, `AMBER BLAST`, `+2500 x3`, `1.5x REACTOR`, `3 BALLS PRISM HP-2`)는 effects.js 와 일치 확인.

### 2-3. 2.1초 점등 오버레이 (`minicards.js` 전면 개편)
- 슬롯 `.miniCv` CSS **127×81** · 내부 191×122 (@dpr 1.5) · `imageSmoothingEnabled=false`.
- 시트 셀을 비율 유지 최대 스케일로 중앙 배치 후, 그 위에 얇게:
  - `0~0.7s` 좌측 트리거 구간(1.5%~38.5%) 민트/골드 강조 + 좌→우 스캔 라인
  - `0.7~1.1s` 중앙 화살표 구간(40%~58%) 번쩍
  - `1.1~1.85s` 우측 이펙트 구간(61.5%~98.5%) 강조 + 반짝임 2점
  - `1.85~2.1s` 휴지
- `N08`(3칸) · `S14`(5칸) 진행률 핍은 캔버스 하단에 그림.
- `start/stopAll` rAF 수명주기 유지.

## 3. 보상 선택 · 결과 · 런 요약 · 일시정지 (ref5 게임 UI)

### 3-1. 보상 선택 (`#screenRewardEffect` = 3. TRIGGER SELECTION)
- 중앙 정렬 골드 헤더: 황동 구분선 + `◆` + `✦ 이펙트 선택 ✦`, 부제 `3장 중 1장 선택`, 확률은 맨 아래 작은 1줄(`55% / 30% / 13% / 2%`, 정예 `레어 80% / 레전드 20%`).
- 카드: 알약 배지·둥근 14px 카드 폐기 → **각진(3px) 이중 프레임 + 코너 브래킷(.cnr)**.
  - 등급: NORMAL 2px 스틸(#7E93A6) / SPECIAL 2px 에메랄드(#3FE0C5) / RARE 3px 골드(#F3C052) / LEGEND 3px 퍼플(#B57CFF)+금 코너 브래킷+쉬머.
  - 좌측 장식 프레임(`.cArt`, 130×72) 안에 ref8 스프라이트 도식, 우측에 볼드 이름 + 우상단 **각진 등급 태그**(`NORMAL`/`SPECIAL`/`RARE`/`LEGEND`) + 태그·재발동 대기 1줄 + 트리거/이펙트(작은 다이아 칩 라벨, `white-space: nowrap`) + 하단 꽉 찬 선택 버튼(`✦ 선택 ✦`, SPECIAL 은 민트).
  - 시너지 추천은 컴팩트한 황금 별 태그 1줄(`.cSyn`, 말줄임).
- 390×844 · 390×712 모두 3장이 스크롤 없이 한 화면(`bodyScroll == clientHeight`), 17종 전체 렌더 시 라벨 33개 전부 `lineCount === 1`.
- L26/L27 레전드 좌하단 장식과 `cardFoot` 텍스트 겹침 **0px** (17종 전수 측정).

### 3-2. 결과/런 요약 (`#screenResult` / `#screenSummary` = 5. GAME OVER & RESULTS)
- 모서리 브래킷 황동 액자(`.resFrame`) + `STAGE CLEAR` / `GAME OVER` / `RUN CLEAR` 킥커 + 중앙 타이틀 + `FINAL SCORE` 큰 골드 숫자 + 1줄 통계(`최고 콤보` · `도달 스테이지` · `남은 공`/`보너스 재화`).
- 보유 효과·발동 이펙트 목록은 `✦` 불릿 리스트(`.resList`), 기존 Canvas 도넛 점수 그래프 유지.
- 하단 나란히: 민트 **다시 도전**(`btnResultRetry`/`btnNewGame`) + 골드 **계속**(`btnResultNext`) / **로비로**(`btnSummaryLobby`, 페이지 리로드).
- 최고 콤보는 `ui.js` 가 `run.combo` 를 읽어 런별 WeakMap 으로 기록(게임 로직 무수정).

### 3-3. 일시정지 보유 이펙트
- 새 게임 카드 축소판(`.pauseItem`, 등급 프레임 공유 + `.pArt` 130px + 각진 등급 태그)으로 갱신.

## 4. 검증

### Node (13개 파일, `prototypes/pinball-roguelike-v1-tests/`)
- `test_v12_effects` 104/104 · `v12_regression_*` 0 fail · `test_v13` 75/75 · `test_v14` 20/20 · `test_v15` 59/59 · `test_v151` 52/52 · `test_v152` 43/43 · `test_v160` 37/37 · `test_v170` 25/25.
- 기준선(변경 전)부터 실패하던 `test_stage1` 7건 · `test_v11_logic` 9건은 그대로(신규 실패 0).
- v1.6.0 시절 테스트의 디자인 고정값(카드 CSS·스프라이트 박스·minicards 픽셀 아이콘 등)은 v1.7.0 설계에 맞게 갱신.

### Playwright (`pw_v180.py`, 390×844 & 390×712 @2x, 로컬 HTTP 서빙)
- **50/50 통과 · 콘솔/페이지 에러 0 · 가로 넘침 0**
- 보상 화면 3장 스크롤 0 (`scroll 755/755` @844, `623/623` @712), 17종 라벨 33개 lineCount 1, 미니 캔버스 슬롯 127×81 / 내부 191×122, 카드 반지름 3px, 등급 태그 각짐(1px), 선택 버튼 26px, `.cnr`×`cardFoot` 겹침 0.
- `minicards`: 시트 `ready`, 17종 × 8시점 오버레이 상이, p=0.62 17종 고유 버퍼, 최소 픽셀 7,503.
- `bgRebuilds`: 플레이 중 0 · 스테이지 전환마다 정확히 1회(2→3→4).
- bench C(이펙트 OFF) 4초: `R.vfx` 0 · 파티클 0 · 링 0 · 팝업 0 (표본 241).
- **bench D(전체 ON) 30초: 표본 1,801 · 60Hz · R p95 0.4ms / max 0.6ms · P max 0.7ms · U max 0.2ms · VFX 관측 114회.**
- 런 요약 화면: 민트 `다시 도전` + 골드 `로비로` 나란히(각 46px) 화면 안, 하단 여유 16px.

### 스크린샷 (390×844 @2x, `tmp/starfall-v2/`)
`01-game1-full.png` · `02-lower-zoom.png` · `03-reward-cards.png` · `04a-miniloop-17-sheet.png` · `04b-miniloop-17-sheet.png` · `05-vfx-action.png` · `06-result-screen.png` · `07-pause-effects.png`
