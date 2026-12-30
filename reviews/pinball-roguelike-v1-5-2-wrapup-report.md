# 핀볼 로그라이크 v1.5.2 최종 마감 패치 — 구현·검증 리포트

작성일: 2026-12-30
대상: `prototypes/pinball-roguelike-v1/` (미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400`, 로컬 `mini-apps/pinball-roguelike/`)
기준: `reviews/pinball-prototype-wrap-up-v1-5-1.md` + `BACKLOG.md` §13~14 · 기준 커밋 `ae447e3` (코드 `26ff41f` v1.5.1)
`prototypes/pinball-roguelike/phase1/` 무수정 · 신규 기능/물리/배치/플리퍼 19 rad/s/왼쪽 아웃레인 1회 구제 유지.

---

## 결론

확정 8항목을 **하나도 빠짐없이** 구현·검증·배포·GitHub push 했다. 프로토타입은 기능 동결 상태이며, 이번 패치에서 규칙(멀티볼 리스폰·owned 순서)·레이아웃(실기 잘림)·피드백(도넛 원그래프)·표현(트리거/이펙트·추가 득점·L27 미니 루프)만 정리했다.

| 검증 | 결과 |
|---|---|
| 단위/회귀 테스트 (v1.2~v1.5.2, 9개 파일) | **524 checks / 0 fail** (기존 481 + 신규 `test_v152.js` **43**) |
| Playwright 헤드리스 (390×844 · 390×712) | **50 assertions / 0 fail** · 콘솔 error **0** · 페이지 에러 **0** · 가로 넘침 **0** |
| 배포 | `mini-app update` 완료 · `mini-app pull` md5 **`16850e30b6c6e1baaee5b2f7c5ac52ee`** 3자 일치 |
| 스크린샷 | 사용자 지시 `[#70065]`("스샷은 내가 찍어달라고 할 때만")로 **촬영·파일 저장·이미지 열람 모두 생략** — 아래 `boundingBox()`·`lineCount` 실측 수치로 대체 |

---

## 1. 변경 요약 (8항목 체크)

### ① 목표 점수 원복 — ✅
- `game.js` `STAGES`: GAME 1 `3000 → 10000`, GAME 2 `6000 → 20000`, GAME 3 `bossHp 50 → 100` · `createRun().bossMaxHp 50 → 100` (v1.5.2 주석).
- `index.html`: 시작 규칙(`목표 10,000점` · `목표 20,000점` · `보스 HP 100`, `HP −10 (가상 타격 HP −2)`), 초기 HUD `목표 10,000점` / `/ 10,000`.
- 하드코딩 잔존 0 (`3,000`/`6,000`/`HP 50` grep 0건 · `ui.js` 하드코딩 0).
- 테스트: 9,999 미클리어 → 10,000 클리어 / 19,999 → 20,000 / 보스 약점 직접 10회(−10)로 HP 0 승리 / 가상 타격 HP −2(98).

### ② 멀티볼 리스폰 규칙 (P0) — ✅
- `game.js stepRun`: `!primaryAlive(run)` → **`w.balls.length === 0`**.
  ```js
  if (w.balls.length === 0 && run.ballsLeft > 0 && run.time >= run.respawnAt) spawnPrimary(run);
  ```
- 회귀 실측 (`test_v152.js` 2a~2e):
  - 3공 멀티볼 중 기본 공 드레인 → `balls 3→2`, `primaryAlive false`, `ballsLeft 2`. **0.75s 경과(respawnAt 0.5 초과) 후에도** 새 기본 공 0 · respawn 플래시 0.
  - 남은 추가 공 2개까지 드레인(`balls.length 0`) → 다음 스텝에 새 기본 공 **1개**만 장전(`balls 1`, primary true, `ballsLeft 2`, respawn 1).
  - `ballsLeft 1`에서 기본 공 드레인 → 추가 공이 남은 동안 `playing` 유지 → 마지막 공 드레인 시 장전 없이 `result`(cleared false).
  - **S16 → N04 우선순위**: 1차 드레인 S16 소비(`lastChance false`, `n04Shield true`, ballsLeft 3 유지, 0.35s 후 재장전) → 2차 드레인 N04 소비 → 3차 드레인 `ballsLeft 2`.
  - S16 구제 후에도 추가 공이 남아 있으면 재장전 0 → 전부 빠진 뒤 장전 (규칙 2가 구제보다 우선).

### ③ 효과/도전 HUD 순서 완전 고정 — strict owned order (P0) — ✅
- `effects.js getChallengeHudList`: 3개 이상에서 쓰던 `hudRank` 상태별 정렬 삭제 → **보유 수와 무관하게 `effects.owned` 앞 2개**를 그대로 노출, 나머지는 `more`.
- 상단 칩 `getStatus` 도 `owned` 순회 그대로. 새 이펙트는 `addEffect` → `owned.push`(맨 뒤). 상태는 행 내부 색·게이지·카운트·타이머로만.
- `TARGET LOCK` 대표 목표 선택 로직(`buildObjective` 점수 정렬)은 별도 기능으로 **미변경**.
- 실측: 보유 3·4·5개 각각 상태 변화(progress/active/쿨다운) 5스냅샷 전부 `items === owned[0..1]` · `getStatus === owned` · `more === N−2`. 새 이펙트 L27·S14 추가 시 `owned` 맨 뒤, 앞 2칸 불변.
- Playwright(4개 보유 `[R21, N05, N01, S13]`): 타깃 1·2·3 + 범퍼 A·B·C 타격 전/후/쿨다운 3스냅샷 — 칩 순서 `[잭팟 릴레이, 콤보 체인지, 범퍼 리듬, 충격파 코일]` 동일, ACTIVE CHALLENGE 앞 2행 `[잭팟 릴레이, 콤보 체인지]` 동일, `+ 2개 진행 중` 유지.

### ④ 실기 화면 잘림 — Pickle 헤더 + iOS safe-area 포함 (P0) — ✅
- 상단 HUD: `#hud` padding `4/3 → 2/1`, gap `3→2`, `#btnPause` 30→28px, `.barOuter` 9→8px, `#scoreVal` 27→24px, `#scoreGoal` 13→12px, `#effectChips` 22→20px, `.chip` 20→18px → **HUD 106px → 90px**.
- 하단 HUD: `#chCard` **86 → 78px** (`padding 2px 10px`, 내용 12+2+28+2+28=72 + 패딩 4 = 76 = clientH 76), `.chItem` 30→28, `.chRow` 17→16, `.chHead` 13→12, `.chName` 12.5px · `.chTime` 11px · `.chBarOuter` 4px · `.chNote` 10px. `#bottomHud` padding-bottom **`calc(6px + env(safe-area-inset-bottom))`**.
- 결과/런 요약: `#screenResult`·`#screenSummary` 에 `.ovFixed` — 본문(`#resultBody`/`#summaryBody.ovBody`)만 세로 스크롤(`overscroll-behavior: contain`) + `.bigBtn` 은 `flex: 0 0 auto` 로 하단 고정(`margin-bottom: calc(env(safe-area-inset-bottom) + 8px)`, min-height 46px). 제목 26→22px, sub 13.5→12px, `.bigBtn` 56→48px, `.statGrid` 3열·패딩 6px, `.listBox` 11.5px.
- `html, body { overflow: hidden; overflow-x: clip; overscroll-behavior: none; }` · `#app { overscroll-behavior: none; }` · `.overlay { overscroll-behavior: contain; }` 유지.

### ⑤ 점수 구성 도넛/파이 차트 (P1) — ✅
- `ui.js`: `pieModel(src)`(실제 수치 → 비율 구간 0..1) · `drawPieCanvas(cv, model)`(순수 Canvas 2D 도넛: 트랙 링 + 항목별 `arc`, 중앙 합계) · `pieHtml(title, src)` · `drawScorePies(container)`. **외부 라이브러리 0 · SVG 미사용**.
- 결과(`점수 구성`)와 런 요약(`점수 구성 (런 전체)`) 모두 `.pieBox`(96×96 `<canvas class="pieCv">` + 범례) — 기본 `#38bdf8` / ✦ 이펙트 `#fbbf24` / ✧ 시너지 `#2dd4bf`, 각 항목 수치 + **합계** 행.
- 경계: 항목 0 → 구간 없음(합계 100%가 다른 항목에) · **전체 합계 0** → 트랙 링만 + 중앙 `0` · 단일 항목 100% → 정확히 2π 한 바퀴 · 누락/음수/비수치 → 0 처리(NaN 없음) · 캔버스/2D 컨텍스트 없으면 예외 없이 `false`.

### ⑥ 용어 통일 & 1줄 검증 (P1) — ✅
- 카드 라벨 **`도전 / 효과` → `트리거 / 이펙트`**: `ui.js`(보상 카드 `cardRow trigRow`/`fxRow`, 제목 `이펙트 카드 선택`, 결과 `발동한 이펙트`/`보유 이펙트`, 요약 `획득한 이펙트`, 일시정지 `보유 이펙트`, 칩 빈 문구, ACTIVE CHALLENGE 안내) + `index.html`(`>도전<`/`>효과<` 라벨 0건).
- CSS `.cardRow .lbl { flex: 0 0 auto; width: 38px; white-space: nowrap; }`.
- **390px 실측**: 17종 카드(모두 렌더) × 라벨 **33개**(트리거 16 + 이펙트 17) — `Range.getClientRects().length === 1` 전수, 폭 전부 38px, `scrollWidth === clientWidth`(넘침 0), `whiteSpace nowrap` (390×844·390×712 동일, 위반 0).
- 모호한 **"터짐"** 전수 제거(effects.js 6곳 · minicards.js 1곳 · synergy.js 4곳):

| 이펙트 | 변경 후 문구 |
|---|---|
| S13 충격파 코일 | 다음에 범퍼 치면 옆 범퍼 2개도 **추가 득점** |
| R20 연쇄 폭발 | 다음에 범퍼 치면 다른 범퍼 + 옆 타깃도 **추가 득점** |
| L27 프리즘 멀티볼 | 8초간 공 3개 + 아무 장치나 칠 때마다 가까운 타깃 1개 **추가 득점** (보스 약점이면 **HP −2**) |

  - HUD `note` 3곳 동일 문구, 시너지 추천 이유(`추가 득점이 옆 범퍼 2 + 타깃 2까지 확대!`)·설명도 정리. `터짐/터지/터질/터진/터뜨` 코드·HTML grep **0건**.

### ⑦ `프리즘 멀티볼`(L27) 미니 캔버스 교정 + 17종 내부 구조 통일 (P1) — ✅
- **L27 미니 루프 교정**: 3공 각각 레이저 3줄(기존 `sparkLine` 3개) → 공 1개가 3개로 분열 → 공이 장치(범퍼) 하나를 치고 → **가장 가까운 타깃 1개**로만 꽃 연결 **한 줄**(`sparkLine` **1개**), 타깃 1개만 점등, `+` 추가 득점 표시. `case 'L27'` 블록 내 `sparkLine` 호출 1 · `target` 호출 1 (정적 실측).
- **17종 데이터 구조**: `effects.js` `EFFECTS` 17종 전부 `{ trigger, effect, showTrigger }` (`challenge` 필드 제거). `minicards.js` `LOOPS` 17종이 같은 3키(`trigger/effect/showTrigger`)로 미러링(정의 일치).
- **노출 규칙**: 도전 달성형 `showTrigger: true` **16종** → 카드에 `트리거` + `이펙트` 2행 + 미니 루프 2박자(`TRIGGER_BEAT = 0.38`: 0~0.38 트리거 연출 → 0.38~1 이펙트 연출). 자동 발동형 `showTrigger: false` **S16 라스트 찬스 1종**("판을 시작하면 자동으로 켜짐") → 카드 트리거 행 숨기고 `이펙트`만, 미니 루프도 트리거 연출 없이 이펙트만.
- Playwright 실측: S16 카드 라벨 `["이펙트"]`·`trigRows 0`·`fxRows 1`, 나머지 16종 `trigRows 1`·`fxRows 1`. L27 미니 캔버스 픽셀: 트리거 박자 p=0.5(q) 비배경 1,872px·노랑 249px, 이펙트 박자 p=0.65 2,630px, p=0.85 2,780px·노랑(꽃 연결선) 310px, dpr 1.5 · 캔버스 138×108.
- 시설 강화 `강화 범퍼` / `타깃 부스터` 전→후 비교 미니 캔버스(`drawFacility`) 유지 · 시설 카드 라벨도 `이펙트`로 통일.

### ⑧ 버전·검증·배포·GitHub push — ✅
- 버전 `v1.5.2`: `<title>핀볼 로그라이크 v1.5.2</title>` · `<meta name="version" content="v1.5.2">` · 시작 화면 상단 `.ovVer v1.5.2` · `README.md` 제목 `(v1.5.2)` · `BACKLOG.md` §15.
  - 참고: 미니앱 `update` 후 탭/카드 제목도 `<title>` 값 `핀볼 로그라이크 v1.5.2` 로 갱신됨(아이콘 🕹️ 유지).
- 배포: `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400` → `mini-app pull` md5 3자 일치 `16850e30b6c6e1baaee5b2f7c5ac52ee`.
- GitHub: `prototypes/pinball-roguelike-v1/` 동기화 + `prototypes/pinball-roguelike-v1-tests/`(`test_v152.js` · `pw_v152.py` · 기존 테스트 기대값 갱신) + 이 리포트 + README/BACKLOG → `origin/main` push.

---

## 2. 자동 테스트

### 2.1 전체 결과 (Node v22.14.0, `load.js` 로드)

| 테스트 파일 | checks | fail |
|---|---:|---:|
| `test_v12_effects.js` | 104 | 0 |
| `test_v12_regression_stage1.js` | 59 | 0 |
| `test_v12_regression_v11logic.js` | 54 | 0 |
| `test_v12_regression_3game.js` | 58 | 0 |
| `test_v13.js` | 75 | 0 |
| `test_v14.js` | 20 | 0 |
| `test_v15.js` | 59 | 0 |
| `test_v151.js` | 52 | 0 |
| **`test_v152.js` (신규)** | **43** | **0** |
| **합계** | **524** | **0** |

> v1.1 원본 `test_stage1.js`·`test_v11_logic.js` 는 v1.2에서 `test_v12_regression_*` 사본으로 대체된 구 테스트(기존에도 미실행). 그대로 둠.

### 2.2 신규 `test_v152.js` 43 checks 구성
1. 목표 점수 원복 (6): STAGES 10000/20000/100 · bossMaxHp 100 · 경계 9,999/10,000 · 19,999/20,000 · 보스 직접 10회 · 가상 HP −2 · 하드코딩 문구.
2. 멀티볼 리스폰 (5): 3공 중 기본 공 드레인 후 0.75s 미장전 · 전 공 소멸 후 1개 장전 · ballsLeft 1 실패 경로 · S16→N04 구제 우선순위+공 수 유지 · 구제 후에도 추가 공 남으면 미장전.
3. strict owned order (4): 보유 3·4·5개 × 상태 5스냅샷 전부 owned 고정 · getStatus 순서 · 새 이펙트 맨 뒤 추가 · hudRank/sort 제거 정적.
4. 잘림 방지 정적 (3): 컴팩트 HUD/chCard 78px/safe-area · ovFixed·ovBody·버튼 고정 · iOS 스크롤 규칙 유지.
5. 도넛 원그래프 (11): API 노출 · 비율 모델(0.60/0.25/0.15 연속) · 항목 0 · 합계 0/누락/음수 · 단일 100% · Canvas 드로잉(3항목 4 arc·중앙 "10,000" / 합계 0 트랙만·"0" / 단일 2π) · 컨텍스트 없음 · 결과·요약 배선·CSS·외부 라이브러리 0.
6. 용어·문구 (6): `터짐` family 0 · S13/R20/L27 문구 · HUD note · 라벨/게이트/보상·일시정지·칩 문구 · 라벨 CSS(38px+nowrap) · 카드 렌더 정적.
7. 구조·미니 루프 (8): 17종 `{trigger,effect,showTrigger}` · showTrigger false=S16 1종 · LOOPS 17종 3키 일치 · 17종×8시점 드로잉 · 2박자(트리거 라벨 p=0.1 only, S16 0) · 래퍼 정적 · L27 sparkLine 1줄/타깃 1개.
8. 버전 (1): title·meta·시작 상단·README 제목.

### 2.3 기존 테스트 기대값 갱신 (의도 검증 유지 · 무력화 0)
| 파일 | 변경 | 이유 |
|---|---|---|
| `test_v13.js` §6 | 목표 3,000/6,000/50 → **10,000/20,000/100** · 경계값 9,999/19,999 · 보스 직접 10회(−10) | 항목 1 목표 원복 |
| `test_v12_regression_3game.js` | G1 ≥10,000 · G2 ≥20,000 · 보스 HP 100/100 | 항목 1 |
| `test_v12_regression_v11logic.js` B7 | hpBefore 100→90 · 가상 88 | 항목 1 |
| `test_v15.js` | `목표 3,000점`→`10,000점` 정규식 · `def.challenge`→`def.trigger` · `#chCard 86px`→`78px` | 항목 1·6·7·4 |
| `test_v151.js` §5 | `d.challenge`→`d.trigger` · R20/S13/L27 지정 문구(추가 득점·HP −2) | 항목 6 |
| `test_v151.js` §14b | 시너지 이유 `터질 때`→`추가 득점이 …` | 항목 6 |
| `test_v151.js` §2d | `#chCard 78px` · `.chName 12.5px`·`.chTime 11px`·`.chBarOuter 4px` | 항목 4 컴팩트 |
| `test_v151.js` §12 | 3개+ "진행 우선 정렬" 기대 → **strict owned order**(N05 쿨다운이어도 `[N01, N05]` 유지 · 5개 보유 · 새 이펙트 맨 뒤) | 항목 3 (v1.5.1 부분 규칙을 v1.5.2 규칙으로 대체) |

---

## 3. Playwright 헤드리스 실측 (`pw_v152.py`, 스크린샷 없음)

`tmp/pinball-v1.5.2/pw_report.json` · **50 assertions / 0 fail** (390×844 25 + 390×712 25).
콘솔 error **0** · 페이지 에러 **0** · 가로 넘침 **0** (모든 화면; 유일한 console 출력은 테스트가 L27 캔버스 픽셀을 읽기 위한 `getImageData` 반복 경고 1건, 앱 무관).

### 3.1 플레이 화면 — 하단 ACTIVE CHALLENGE 잘림 (2행 = R21 '다음 차례: 타깃 2' + N05)

| 항목 | 390×844 | 390×712 (Pickle 헤더 98 + 홈 바 34 제외 가용 높이) |
|---|---|---|
| `#hud` 높이 | **90px** (0~90) | **90px** (0~90) |
| `#stage` 높이 | 668px (90~758) | 536px (90~626) |
| `#chCard` | 78px (top 760 · bottom **838**) | 78px (top 628 · bottom **706**) |
| 카드 하단 여유 (`vh − chCard.bottom`) | **6px** | **6px** |
| `scrollHeight / clientHeight` | **76 / 76** (넘침 0) | **76 / 76** (넘침 0) |
| 행 0 (잭팟 릴레이 · note `다음 차례: 타깃 2`) | y 777~805 (카드 bottom 838) | y 645~673 (카드 bottom 706) |
| 행 1 (콤보 체인지) | y 807~835 | y 675~703 |
| 잘림(`itemsClipped`) | **false** | **false** |
| 겹침(hud/stage/bottomHud) · 가로 넘침 | 0 · 0 | 0 · 0 |

### 3.2 결과 화면 · 런 요약 — 도넛 원그래프 + 버튼

| 항목 | 결과(클리어) 390×844 | 결과(클리어) 390×712 | 실패 결과(→런 요약) 712 | 런 요약 390×844 | 런 요약 390×712 |
|---|---|---|---|---|---|
| 점수 구성 (base/effect/synergy) | 13,800 / 1,300 / 168 | 동일 | 3,600 / 1,300 / 168 | 3,600 / 1,300 / 168 | 동일 |
| 범례 (항목+합계) | `기본 점수 13,800` · `✦ 이펙트 보너스 +1,300` · `✧ 시너지 보너스 +168` · **`합계 15,268`** | 동일 | `합계 5,068` | `합계 5,068` (총점 5,068 일치) | 동일 |
| 도넛 캔버스 (CSS) | 96×96 · y 199~295 | y 199~295 | y 199~295 | y 146~242 | y 146~242 |
| 도넛 3색 픽셀 (base/effect/synergy) | 10,972 / 1,027 / 129 | 동일 | 8,651 / 3,105 / 398 | 8,651 / 3,105 / 398 | 동일 |
| 버튼 문구 | `다음: 이펙트 카드 선택` | 동일 | **`런 요약 보기`** | **`새 게임`** | 동일 |
| 버튼 box (top~bottom, 높이) | 790~836 (46px) · 여유 **8px** | 658~704 (46px) · 여유 **8px** | 658~704 · 여유 8px | 790~836 · 여유 8px | 658~704 · 여유 8px |
| 본문 scrollH / clientH | **720 / 720** (스크롤 0) | **588 / 588** (스크롤 0) | 588 / 588 | **720 / 720** | **588 / 588** |
| 가로 넘침 | 0 | 0 | 0 | 0 | 0 |

### 3.3 17종 카드 라벨 실측 (390×844 · 390×712 동일)

| 항목 | 실측 |
|---|---|
| 렌더 카드 수 | **17** (전 17종 전수) |
| 라벨 총 수 | **33** = 트리거 **16** + 이펙트 **17** |
| `lineCount === 1` 비율 | **33 / 33 (100%)** · `lineCounts = [1]` · 위반 0 |
| 라벨 폭 | 전부 **38px** (`labelWidths = [38]`) · `scrollWidth = clientWidth` (넘침 0) |
| `white-space` | 전부 `nowrap` |
| S16(자동 발동형) | 라벨 `["이펙트"]` · `trigRows 0` · `fxRows 1` |
| 나머지 16종 | `trigRows 1` · `fxRows 1` (트리거→이펙트 2행) |
| 카드 문구 | `터짐/터지/터질/터진/터뜨` **0건** · L27 카드 `추가 득점` + `보스 약점이면 HP −2` 확인 |

### 3.4 보유 4개 순서 고정 · L27 미니 캔버스 픽셀
- 보유 `[R21, N05, N01, S13]` — 타깃 1·2·3 + 범퍼 A·B·C 실제 타격 전/후/후속 타격 3스냅샷: 칩 순서 3회 모두 `[잭팟 릴레이, 콤보 체인지, 범퍼 리듬, 충격파 코일]`, ACTIVE CHALLENGE 앞 2행 3회 모두 `[잭팟 릴레이, 콤보 체인지]`, `more` 3회 모두 `+ 2개 진행 중`.
- L27 캔버스(138×108, dpr 1.5): 트리거 박자(q=0.5) 비배경 1,872px · 노랑 249px / 이펙트 박자 p=0.65 2,630px / p=0.85 2,780px · 노랑 꽃 연결선 310px. `LOOPS.L27 = { trigger, effect, showTrigger: true }`.

### 3.5 스크린샷 (계획 6장 → 촬영·저장 생략)
사용자 지시 `[#70065]` 에 따라 아래 6개 파일명의 PNG 는 **생성하지 않았다**. 대응 검증은 위 3.1~3.4 실측으로 대체:
1. `01-play-712` → §3.1 (390×712 하단 HUD 잘림 0)
2. `02-result-pie-712` → §3.2 결과 712 도넛 3색 픽셀 + 버튼 여유 8px
3. `03-summary-pie-712` → §3.2 런 요약 712 도넛 + `새 게임` 여유 8px
4. `04-reward-cards-labels` → §3.3 33/33 lineCount 1 · L27 문구
5. `05-owned-order-3plus` → §3.4 (4개 보유 3스냅샷)
6. `06-l27-prism-minicard` → §3.4 / §1⑦ L27 픽셀 + sparkLine 1줄 정적

---

## 4. 배포 · 저장소

- `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400 --file mini-apps/pinball-roguelike/index.html` 완료. 폴더 파일 10개 JS 전송, README/BACKLOG `.md`는 미니앱 폴더 형식상 제외 경고(정상 · 페이지가 참조하지 않음).
- `mini-app pull` → `tmp/pinball-v1.5.2/pulled-index.html` md5 **`16850e30b6c6e1baaee5b2f7c5ac52ee`** = `mini-apps/pinball-roguelike/index.html` = `repos/mini-app-lab/prototypes/pinball-roguelike-v1/index.html`.
- 산출물:
  - 코드: `prototypes/pinball-roguelike-v1/{index.html,game.js,effects.js,minicards.js,ui.js,synergy.js}` (+ README/BACKLOG)
  - 테스트: `prototypes/pinball-roguelike-v1-tests/{test_v152.js,pw_v152.py}` + 기존 테스트 기대값 갱신
  - 결과 JSON: `/workspace/tmp/pinball-v1.5.2/results_v152.json` · `pw_report.json` · `pulled-index.html`
- GitHub: `honghwi1994-alt/mini-app-lab` `origin/main` push (커밋 SHA는 최종 보고 참조).
- `prototypes/pinball-roguelike/phase1/` 무변경.

## 5. 미검증 / 남은 것
- **iOS 실기 WKWebView 최종 확인은 미검증** — 390×844·390×712 Chromium 헤드리스 `boundingBox()`·`lineCount` 실측까지다. Pickle 헤더 98px·홈 바 34px 은 가용 높이 712 모의로 반영했고 실제 `env(safe-area-inset-bottom)` 값은 실기에서 확인 필요.
- 도넛 차트·2박자 미니 루프는 결과/런 요약/보상/일시정지 화면에서만 렌더(플레이 중 rAF 0 유지).
- 밸런스 수치는 이번 패치에서 변경하지 않음 — 목표 점수 원복(10,000/20,000/HP 100)에 따른 실기 체감 난이도는 플레이 후 판단 필요.
