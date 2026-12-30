# 핀볼 로그라이크 v1.5.1 구현·검증 리포트 — 15종 UI·시각·연출 패치

작성일: 2026-12-30
대상: `prototypes/pinball-roguelike-v1/` (미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400`)
직전 커밋: `2c26844` (v1.5) · `prototypes/pinball-roguelike/phase1/` 무수정

---

## 0. 한눈에

| # | 항목 | 결과 |
|---|---|---|
| 1 | 계측기 `Pmax/Rmax/Umax` (최근 2초 최대치) | `P0.1(0.3) R0.2(0.7) U0.0(0.2) M17 60fps d1.5` 형식 · 2초 표본 창 최대값 · 250ms DOM 갱신 유지(1.05초에 4회 쓰기 실측) · `PinballPerf.stats()` 에 Pmax/Rmax/Umax |
| 2 | `ACTIVE CHALLENGE` 확대 + `urgent`/`CLEAR` 이전 | `#chCard` 52→**86px**(2개 잘림 0: item 30px×2 + 헤더 13px) · 이름 13.5px·시간 12px·바 5px·seq 배지 11px · `urgent`(남은 시간 ≤2s 또는 게이지 ≤25% → 노랑/주황) · 달성 시 `CLEAR ✓` 초록 플래시 0.6s |
| 3 | 상단 효과 칩 코드명 제거 | `R20`·`L27` 등 내부 ID 완전 삭제 → 한글 이름 + 등급 `.cdot` 점/테두리 색(스페셜 스카이 · 레어 보라 · 레전드 황금) |
| 4 | 보조 플리퍼 목표 연한 노란 링 | `E.getFlipperHints(run)` 신설 · 대표 목표가 비-플리퍼여도 보유 플리퍼 효과(S11·R19·L27·N03·N04)의 다음 플리퍼에 **연한 노란 단일 링**(alpha 0.36~0.50 · 화살표 없음) · 대표 플리퍼가 덮은 쪽은 생략. 실측 픽셀 before `[8,15,32]` → after `[120,111,49]` |
| 5 | 쉬운 한글 설명 전면 정리 | 개발자 용어(`가상 충돌`·`점수 오브젝트`·`드레인`·`시설 A/B ·`·`스테이지`) **0건** · 17종 + 시설 2종 지정 문구 일치 · HUD note·대표 목표 문구까지 누수 0 (테스트 5a~5d) |
| 6 | 효과 보상 카드 17종 미니 캔버스 1.5초 루프 | `minicards.js` 신설 · 92×72px CSS · dpr 상한 **1.5**(내부 138×108) · 17종 각각 `case` 구현 · 외부 이미지/영상 0 · `stopAll()` 로 rAF 취소 · 화면 전환·닫힘 시 정지 실측(active 0 · running false) |
| 7 | 시설 강화 2종 `전 → 후` 비교 캔버스 | 강화 범퍼(분홍 → 금빛 테두리 +30%) · 타깃 부스터(보라 → 시안 부스터 +30%) · 카드 오른쪽 92×72 캔버스 |
| 8 | 보스전 `BOSS HP` 상단 바 통합 | 별도 `#bossRow`/`#bossBar`/`#bossHpText` 완전 삭제 → `#objWrap[data-boss="1"]` 빨간 HP 바(`linear-gradient(90deg,#ef4444,#f97316)`) + `HP 40 / 50`(scaleX 0.8) · HUD 내 HP 문구 1개만 |
| 9 | 상단 `NEXT OBJECTIVE` 줄 삭제 | `#nextObj` 마크업·CSS·`updateNextObjective` 제거 · 필드 `TARGET LOCK`·보조 플리퍼 링은 `E.getObjective` 단일 상태 유지 |
| 10 | 우상단 `⏸` 버튼 + 일시정지 오버레이 | `#btnPause`(플레이 중 표시, 우상단 [349,2,379,32]) · PC `P`/`Esc` · 누르면 즉시 입력 해제 + 시간 정지(350ms 동안 run.time 불변) · 보유 효과/시설 강화 미니 캔버스 1.5초 루프(3+1개 구동) · `소리 ON/OFF`(`localStorage pinball_sound`, AudioFx 차단 · play false) · `계속하기` → 해제 + dt 스파이크 가드(`last=0; acc=0`) + 루프 정지(active 0) |
| 11 | `더블 디펜스`·`와이드 플리퍼` 순서 무관 동적 표시 | 0/2 배지 **`L / R`** + 양쪽 `step both` + 필드 양쪽 next 링 + 양쪽 힌트 · L 먼저 → `L✓`(초록 done) `→` `R`(노랑 next) · R 먼저 → `R✓ → L` · 남은 쪽만 링/힌트 |
| 12 | `ACTIVE CHALLENGE` 순서 고정 규칙 | 1~2개: owned 순서 고정(N01 이 active 가 되어도 안 바뀜, 테스트 12a) · 3개 이상: 진행/발동/clear 우선 앞 2칸, 같은 상태끼리 owned 순서 고정, 쿨다운 뒤로(12b~12d) |
| 13 | 플리퍼 상승 속도 상향 | `FLIP_UP_ANG_SPEED` **14 → 19 rad/s** · 58° 풀 스윙 72.3→**53.3ms** · 실측 4스텝(66.7ms) 내 최대 각도 도달(old 5스텝) · 물리 회귀(봇 3시드 900스텝 NaN 0 · 발사 vy<0 · 플리퍼 작동) 통과 |
| 14 | 보상 카드 실제 시너지 `🔗 시너지` 추천 | `S.recommendFor(run, candidateId)` — 실제 5종 양방향 매칭 · 민트/시안 배지(`#2dd4bf`/`#99f6e4`) + 이유 1줄(`#a5f3fc`) · 예: `충격파 코일과 짝 — 터질 때 옆 범퍼 2 + 타깃 2까지 확대!` · 금색 포커스(`#fde047`)와 색 분리 |
| 15 | 4등급 시각 차이 극대화 | 노멀 1.5px 회색+기본 배경 / 스페셜 2px 스카이+블루 틴트+광택 뱃지 / 레어 2.5px 보라+퍼플 그라데이션+`◆ 레어`+글로우 / 레전드 3px 황금 글로우+골드/앰버 그라데이션+`★ 레전드`+`legendShimmer` 2.4s · PC 기본 포커스 `rewardFocus=-1` 유지(.kbdFocus 0 → ArrowRight 후 idx0 금색) |
| 테스트 | 신규 `test_v151.js` + 전체 회귀 | **481 checks / 0 fail** (104+59+54+58+75+20+59+**52**) |
| Playwright 390×844 | `pw_v151.py` | **35 assertions / 0 fail** · 콘솔 에러 0 · 페이지 에러 0 · 겹침 0 · 가로 넘침 0 · 스크린샷 6종(`/workspace/tmp/pinball-v1.5.1/`) |
| 배포 · GitHub | 미니앱 update → pull md5 일치 · main push | index.html md5 **`518393461120e19002265500179acc6d`** (로컬·repo·pull 3자 일치) |

---

## 1. 계측기 `Pmax / Rmax / Umax` (`main.js`)
- `perf.samples` 에 매 프레임 `{ t, p, r, u }` 를 쌓고 `now - samples[0].t > 2000` 인 표본을 버린 뒤 각 최대값을 계산. `perf.Pmax/Rmax/Umax` · `PinballPerf.stats()` 에 노출.
- 표시 형식: `P{P}({Pmax}) R{R}({Rmax}) U{U}({Umax}) M{m} {fps}fps d{dpr}` — 예 `P0.1(1.6) R0.2(2.4) U0.0(0.7) M17 60fps d1.5`. `now - perf.lastUpd >= 250` 게이트 유지(Playwright 1.05초 동안 writes 4회).
- 목적: 아이폰 실측 `M69 60fps d1.5` 같은 단발 스파이크가 JS(P/R/U) 안인지 WKWebView·오디오·GPU 바깥인지 판별 (Pmax/Rmax/Umax 가 모두 작은데 M 만 크면 JS 밖).

## 2. `ACTIVE CHALLENGE` 확대 + `urgent`/`CLEAR` 이전 (`effects.js` · `ui.js` · `index.html`)
- `#chCard` **86px**(80~88 범위) · 헤더 13px + 항목 30px×2 + gap 2px + 패딩 8px = 84px 내용(86px 안, scrollH 84 ≤ clientH 84 · itemsClipped false).
- 확대: `.chName` 11.5→13.5px · `.chTime` 10→12px · `.chCount` 9.5→11.5px · seq `.step` 9→11px(min-width 19px) · `.chBarOuter` 3→5px · `.chNote` 8→10.5px.
- `challengeItem()` 반환에 `urgent` · `clear` 플래그 추가:
  - `urgent = state==='progress' && timeLeft>0 && (timeLeft ≤ 2 || timeLeft ≤ 0.25×timeTotal || (0 < barFrac ≤ 0.25))` → `data-state="urgent"`(노랑 배경/테두리 · 시간 주황 `#fb923c` · 바 노랑→주황).
  - `clear = st.objClear && objClear.id===id && t < objClear.until` → `data-state="clear"`, 카운트 문구 `CLEAR ✓`, 초록 플래시 `@keyframes chClear` 0.6s.
- 기존 `timeLeft`(`11.2s → 0.0s`) 카운트다운과 `chBar/chBarB` `scaleX` 게이지 유지.

## 3. 효과 칩 코드명 제거 (`ui.js` · `index.html`)
- `syncChips`: `.cid`(ID 텍스트) 삭제 → `.cdot`(6px 점) + `.cname`(한글 이름). `data-grade` 로 점/테두리 색만 유지. 발동 펄스(`chipFire`)·`data-state` 흐림 유지.
- 실측 칩 텍스트: `분열 캡슐`, `범퍼 리듬` (내부 코드 0).

## 4. 보조 플리퍼 목표 연한 노란 링 (`effects.js` · `render.js`)
- `E.getFlipperHints(run)` → `{ L, R }`. 쿨다운 아닌 보유 효과 중: `S11`/`R19`/`L27` 은 시퀀스 다음 플리퍼(awaitUntil 타깃 대기·버프 활성 중엔 없음), `N03`/`N04` 는 순서 무관(미타격이면 양쪽, 한쪽 완료면 반대쪽).
- `render.drawFlipperHint` — 플리퍼 중점 반지름 `max(15,15/s)+0.8·pulse` 단일 링, 채움 alpha 0.045~0.075·선 alpha 0.36~0.50, **화살표 없음**. `drawTargetLocks` 말미에서 대표 `obj.flipper.pattern` 이 덮은 쪽을 제외하고 호출.
- 대표 목표가 플리퍼면 기존 2중 링 + 셰브론(s/heavy)이 그대로 보인다.

## 5. 쉬운 한글 설명 전면 정리 (`effects.js` · `rewards.js` · `ui.js`)
- 17종 `challenge`/`effect` 지정 문구 그대로 반영:

| ID | 이름 | 도전 | 효과 |
|---|---|---|---|
| N01 | 범퍼 리듬 | 5초 안에 범퍼 3번 치기 | 다음 범퍼 3번 치는 동안 점수 +40% |
| N02 | 타깃 워밍업 | 7초 안에 다른 타깃 2개 맞히기 | 다음 타깃 맞히면 +300 |
| N03 | 와이드 플리퍼 | 5초 안에 왼쪽·오른쪽 플리퍼 한 번씩 누르기 | 6초 동안 플리퍼가 길어짐 |
| N04 | 더블 디펜스 | 8초 안에 같은 공으로 왼쪽·오른쪽 플리퍼 둘 다 받기 | 공 빠져도 1번 살려 줌 |
| N05 | 콤보 체인지 | 5초 안에 범퍼·타깃·막대 4번 맞히기 | 바로 +500 |
| N06 | 슬로우 필드 | 5초 안에 서로 다른 장치 3개 맞히기 | 4초간 공이 조금 천천히 움직임 |
| N08 | 타깃 수집가 | 한 게임 안에 타깃 1·2·3 모두 맞히기 | 게임이 끝나면 보너스 재화 +1 |
| S11 | 분열 캡슐 | 7초 안에 왼쪽 → 오른쪽 → 왼쪽 플리퍼 누르기 | 6초간 공 2개로 늘어남 |
| S13 | 충격파 코일 | 6초 안에 범퍼 A·B·C 모두 맞히기 | 다음에 범퍼 치면 옆 범퍼 2개도 같이 터짐 |
| S14 | 세이프티 범퍼 | 한 판에서 범퍼·타깃·막대 5번 맞히기 | 아래 구멍 앞에 안전 범퍼 30초 생성 (끝나면 5회 다시 치면 재생성) |
| S16 | 라스트 찬스 | 판을 시작하면 자동으로 켜짐 | 이번 판 첫 번째 공 빠짐 1번 자동 구출 |
| S17 | 현상금 타깃 | 7초 안에 같은 타깃 2번 맞히기 | 그 타깃에 현상금 — 다음에 맞히면 +1,200 |
| R19 | 트리플 멀티볼 | 7초 안에 왼쪽 → 오른쪽 → 왼쪽 플리퍼, 이어서 7초 안에 타깃 맞히기 | 8초간 공 3개 + 모든 점수 +30% |
| R20 | 연쇄 폭발 | 4초 안에 범퍼 A·B·C 모두 맞히기 | 다음에 범퍼 치면 다른 범퍼 + 옆 타깃도 같이 터짐 |
| R21 | 잭팟 릴레이 | 12초 안에 타깃 1 → 2 → 3 순서로 맞히기 | 바로 +2,500, 6초간 타깃 점수 3배 |
| L26 | 카오스 리액터 | 8초 안에 다른 범퍼 2개 + 다른 타깃 2개 맞히기 | 8초간 칠 때마다 가까운 장치 1개 추가 발동 + 점수 1.5배 |
| L27 | 프리즘 멀티볼 | 8초 안에 왼쪽 → 오른쪽 → 왼쪽 → 오른쪽 플리퍼, 이어서 8초 안에 타깃 맞히기 | 8초간 공 3개 + 칠 때마다 가까운 타깃도 같이 터짐 |

- 시설: `강화 범퍼` — `모든 큰 원 범퍼(A·B·C) 점수 +30% — 범퍼에 금빛 테두리가 생김` / `타깃 부스터` — `모든 숫자 타깃(1·2·3) 점수 +30% — 타깃에 시안 테두리가 생김`. UI의 `시설 A/B` 카드 코드 제거.
- `challengeItem` note·`getObjective` 문구도 같은 톤으로 교체(`드레인`→`공 빠짐`, `점수 오브젝트`→`범퍼·타깃·막대`, `가상 충돌`→`같이 터짐`, `스테이지`→`판`). 결과/요약 화면의 내부 코드 ID(`R21` 등)·시너지 ID 표기도 제거(한글 이름만).
- `HIT`/`FLIP`/`TARGET` 등 기존 카운트 토큰은 회귀 호환을 위해 유지(N03·N04 만 `L / R`).

## 6. 미니 캔버스 17종 (`minicards.js` 신설)
- `drawEffect(ctx, id, phase)` — 92×72 논리 좌표, `phase = (now % 1500) / 1500`. 17종 각각 핵심 동작:
  - N01 범퍼 3개 리듬 타격+`+40%` · N02 타깃 2개→`+300` · N03 플리퍼 길어짐+`↔` · N04 아래 구멍 앞 초록 반사 `1회` · N05 4연속→`+500` · N06 슬로우 필드 잔상+`−15%` · N08 타깃 1·2·3→`+1` 동전 · S11 1→2 분열 `×2` · S13 범퍼→옆 범퍼 2개 번개 · S14 안전 범퍼 등장+반사 · S16 금빛 구출 `1회` · S17 현상금 `₩`→`+1,200` · R19 1→3 분열 `×3 · +30%` · R20 범퍼→범퍼→옆 타깃 연쇄 · R21 타깃 1→2→3→`×3` · L26 추가 발동 3곳+`×1.5` · L27 공 3개+프리즘 빔.
- `MAX_DPR = 1.5` (`Math.min(devicePixelRatio, 1.5)`, 138×108 backing) · `LOOP_MS = 1500` · `start(container)` 이 `canvas.miniCv` 수집 → `requestAnimationFrame` 루프 · `stopAll()` 이 `cancelAnimationFrame` + 목록 비움.
- 배선: `renderRewardEffect`/`renderRewardFacility` 가 innerHTML 후 `PinballMiniCards.start(...)` · `U.update` phase 변경 시 `stopAll()` · `U.hidePause` 에서 `stopAll()`. 실측: 보상 화면 active 3 running true, 시설 선택 직후(playing) active 0 running false, 일시정지 active 4 running true, 계속하기 후 active 0 running false.
- 단위 테스트(모의 2D ctx): 17종×5시점 + 시설 2종 예외 0, draw call > 500, start→재예약→stopAll 취소 카운트 확인.

## 7. 시설 강화 비교 캔버스 (`minicards.js drawFacility`)
- `bumper`: 분홍 범퍼 A →(→) 금빛 외곽 16px 링+금빛 테두리 범퍼 A · `+30%` · `큰 원 범퍼 A·B·C 점수`.
- `target`: 보라 타깃 1 → 시안 부스터 이중 테두리 타깃 1 · `+30%` · `숫자 타깃 1·2·3 점수`.
- 카드 마크업은 왼쪽 설명(`.cardText`) + 오른쪽 `canvas.miniCv`(92×72) 가로 배치, 세로 3장/2장 레이아웃 유지.

## 8. 보스 HP 상단 바 통합 (`index.html` · `ui.js`)
- `#bossRow` 마크업·CSS·`bossBar`/`bossHpText` 갱신 코드 삭제. `updateHud` 는 `objWrap[data-boss]` 를 매 프레임 설정하고 보스전이면 `objBar` scaleX=`bossHp/bossMaxHp`, `objText='HP 40 / 50'`, `scoreGoal=''`.
- CSS `#objWrap[data-boss="1"]` — `.barOuter` 11px 진한 빨강 배경/테두리 · `#objBar` 빨강→주황 그라데이션 · `#objText` `#fecaca` 12px.
- 실측: `bossRow === null` · `data-boss="1"` · `HP 40 / 50` · `linear-gradient(90deg, rgb(239,68,68), rgb(249,115,22))` · `scaleX(0.8)` · HUD 내 HP/BOSS 문구 1개.

## 9. `NEXT OBJECTIVE` 줄 삭제
- `#nextObj` / `#noText/#noDetail/#noTime/#noBar` / CSS 블록 / `ui.js updateNextObjective`·`noEls` 전부 제거. 시작 화면 규칙 설명도 새 HUD 에 맞게 수정.
- 필드 `TARGET LOCK`(`drawTargetLocks`)·보조 플리퍼 힌트는 `E.getObjective(run)` 단일 상태 그대로. `E.getObjective` 는 `getNextTargets` 호환과 함께 유지.

## 10. 일시정지 (`⏸` · `P` / `Esc`) + 오버레이 (`main.js` · `ui.js` · `index.html`)
- `#btnPause` — HUD 첫 줄 오른쪽, `#app[data-phase="playing"]` 일 때만 표시(30×30 · pointerdown stopPropagation 으로 플리퍼/발사에 안 샘). PC `P`/`Esc` 는 phase 'playing' 에서 `pauseGame()`, 오버레이 중엔 `resumeGame()`.
- `pauseGame()`: `manualPause=true` · `releaseAll()`(플리퍼·발사 해제) · `UI.showPause(run)`. 프레임 루프 `if (!paused && !manualPause)` 로 스텝 중단 → run.time 정지(350ms 불변 실측). `pointerdown` 가드 `|| manualPause`.
- 오버레이 `#screenPause`: 보유 효과(개수) — 미니 캔버스 1.5초 루프 + 이름/등급/쉬운 효과 설명 · 시설 강화 — 전→후 비교 캔버스 + 설명 · `소리 ON/OFF` · `계속하기`.
- 소리: `AudioFx` `enabled`(초기값 `localStorage pinball_sound !== '0'`) · `play()` 첫 줄 `if (!enabled) return false;` · `setEnabled()` 가 `ctx.suspend()/resume()` + localStorage 저장. 실측 OFF: 문구 `소리 OFF` · `isEnabled false` · `ls '0'` · `play('bumper') === false` → ON 복귀.
- `resumeGame()`: `manualPause=false` · `UI.hidePause()`(오버레이 숨김 + `PinballMiniCards.stopAll()` + `pauseBody` 비움) · `last=0; acc=0`(dt 스파이크 가드) · `releaseAll()`. 실측 계속하기 후 300ms 동안 run.time +0.300s 급등 없음 · 루프 정지.

## 11. `더블 디펜스` · `와이드 플리퍼` 동적 L/R (`effects.js` · `ui.js`)
- `challengeItem` 0/2: `countText='L / R'`, `seq = { kind:'flipper', pattern:['L','R'], lit:0, both:true }` → `seqHtml` 이 `step both` 로 `L / R` 표시.
- `objectiveFor` 0/2: `setFlip(o, ['L','R'], ['next','next'], …)`, `detail='L / R'` → 필드 양쪽 노란 next 링.
- 한쪽 완료 후: 패턴 `[완료, 남은]`, states `['done','next']` → 초록 `L✓`(또는 `R✓`) → 노랑 다음 쪽. `getFlipperHints` 도 남은 쪽만.
- 실측: 0/2 `L / R` (`step both:L`,`step both:R`, arrow `/`, states `next,next`) → L 후 `L 받기 완료 · R 대기` (`step done:L✓`, `step next:R`, arrow `→`, states `done,next`, 힌트 R 만).

## 12. `ACTIVE CHALLENGE` 순서 고정 (`effects.js getChallengeHudList`)
- 보유 1~2개: 정렬 없이 `owned` 순서 그대로(점수 정렬 폐기).
- 보유 3개 이상: `hudRank` — clear/active/progress **0**, idle/spent 1, cd 2 → rank 오름차순, 동률은 `owned` 인덱스 고정. 앞 2칸 상세, 나머지 `+ N개 진행 중`.
- 대표 목표(`getObjective`)의 점수 기반 선택은 목적이 달라 변경하지 않았다.

## 13. 플리퍼 상승 속도 (`physics.js`)
- `FLIP_UP_ANG_SPEED = 19` rad/s (복귀 8.5 유지). rest 28°→active −30° = 58°(1.0123 rad): 이론 72.3→**53.3ms**, 실측 4스텝(66.7ms)에 최대 각도 도달(old 5스텝).
- 기존 물리·터널링·회귀 테스트 전부 무수정 통과(특히 test_v15 텔레메트리 봇 12트라이얼 포함) · 신규 봇 3시드 900스텝 NaN 0 · 발사 vy<0 · 플리퍼 각도 이동 >0.9rad.

## 14. 시너지 추천 (`synergy.js` · `ui.js`)
- 각 시너지에 `reason: { a, b }`(후보가 a일 때/b일 때 문구, 상대 효과 이름이 앞에 옴) 추가 · `recommendFor(run, candidateId)` 가 보유 효과와 짝이 맞는 새 시너지만 반환(이미 보유·무관하면 0).
- `renderRewardEffect` 카드 상단(`cardTop` 아래) `.synergyRow`: `🔗 시너지 · {이름}` + 이유 1줄. 배지 `#2dd4bf` 테두리·`#99f6e4` 글자, 이유 `#a5f3fc` — `.kbdFocus` 금색 `#fde047` outline 과 분리.
- 문구 예: 연쇄 확산 ← `충격파 코일과 짝 — 터질 때 옆 범퍼 2 + 타깃 2까지 확대!` / 충격파 과충전 ← `충격파 코일과 짝 — 충격파로 터지는 범퍼도 점수 +40%!` 등 5종 × 양방향.

## 15. 4등급 시각 차이 (`index.html` · `ui.js`)
- 노멀 `1.5px solid #64748b` + 기본 다크 그라데이션 + 뱃지 `노멀`
- 스페셜 `2px solid #38bdf8` + 블루 틴트(`#0d2542→#08192e`) + 광택 뱃지(그라데이션+inset 하이라이트)
- 레어 `2.5px solid #a855f7` + 퍼플 그라데이션(135deg) + inset 글로우 + 뱃지 `◆ 레어`
- 레전드 `3px solid #fbbf24` + 골드/앰버 그라데이션(120deg, 220% 크기) + 바깥 글로우 + 뱃지 `★ 레전드` + `legendShimmer 2.4s linear infinite`(빛 흘러감)
- 기본 포커스 OFF: `rewardFocus = -1`, `.kbdFocus` 0 → 방향키 입력 후에만 idx0. 보상 카드 열림/재렌더 때마다 `resetRewardFocus` 가 −1 로 초기화(실측 0 → ArrowRight 후 1개).

---

## 16. 테스트 결과

### 전체 회귀 (합계 **481 / 0**)
| 파일 | checks | fail | 비고 |
|---|---:|---:|---|
| `test_v12_effects.js` | 104 | 0 | 의도 변경 1 (N03 0/2 표기) |
| `test_v12_regression_stage1.js` | 59 | 0 | 무수정 |
| `test_v12_regression_v11logic.js` | 54 | 0 | 무수정 |
| `test_v12_regression_3game.js` | 58 | 0 | 무수정 |
| `test_v13.js` | 75 | 0 | 의도 변경 1 (S14 HUD 문구) |
| `test_v14.js` | 20 | 0 | 의도 변경 1 (#bossBar 삭제) |
| `test_v15.js` | 59 | 0 | 의도 변경 3 (phaseGuard 정규식 · perf 형식 · 정적 레이아웃) |
| `test_v151.js` **신규** | 52 | 0 | 15종 전 항목 |

### v1.5.1 에서 새 기준으로 바꾼 기존 테스트 (이유)
1. `test_v15.js` §9 — `#chCard height 52px` + `#nextObj height 22px` → **`#chCard height 86px` + `#nextObj` 삭제 확인**. v1.5.1 항목 2·9 의 직접 결과.
2. `test_v15.js` §6b `phaseGuard` — 포인터 가드 정규식을 `if (run.phase !== 'playing' || manualPause) return;` 도 허용. 일시정지 중 플리퍼/발사 입력 차단(항목 10) 추가 때문.
3. `test_v15.js` §7a `fmt` — 계측기 형식이 `P0.0(0.0) R0.0(0.0) U0.0(0.0) M…` 로 바뀐 것 반영(항목 1).
4. `test_v12_effects.js` [9] N03 HUD — 0/2 표기를 `'0 / 2 FLIP'` → **`'L / R'` + `seq.both === true`**. 항목 11(순서 무관 동적 표시).
5. `test_v13.js` §4 — S14 소멸 후 칩 문구 `'오브젝트 0/5'` → **`'장치 0/5'`**. 항목 5(개발자 용어 제거).
6. `test_v14.js` §1e — `#bossBar` 가 상단 `#objBar` 로 통합·삭제되어(`missing`) transition 검사 통과로 처리. 항목 8.
- `FLIP_UP_ANG_SPEED=14` 를 직접 단언하는 테스트는 없었고, **물리·터널링·봇 회귀는 무수정으로 전부 통과**했다(항목 13).

### `test_v151.js` 커버 범위 (52 checks)
1 계측기 정적/계약(2) · 2 CH 카드 urgent/CLEAR/HTML(5) · 3 칩 코드 제거/등급색(2) · 4 보조 힌트 로직 5상태+renderer(8) · 5 한글화 금지어 0/지정 문구/HUD 누수/토큰(4) · 6·7 미니 캔버스 구조·17종 렌더·rAF 수명주기·배선(5) · 8·9·10 보스 통합/nextObj 삭제/일시정지·소리·계속하기·dt 가드(5) · 11 N03·N04 동적 L/R 7상태(7) · 12 순서 고정 4케이스(4) · 13 속도·스텝·봇(3) · 14 시너지 5종 양방향·예시 문구·UI 색(4) · 15 4등급 CSS/뱃지/포커스 OFF(3).

---

## 17. Playwright 390×844 (`pw_v151.py`, `/workspace/tmp/pinball-v1.5.1/`)
- **35 assertions / 0 fail** · 콘솔 에러 **0** · 페이지 에러 **0** (로그는 검수용 `getImageData` willReadFrequently 경고 2줄뿐 — 페이지 코드 무관).
- 레이아웃(플레이): 겹침 0 · 가로 넘침 0(scrollW=clientW=390) · `#chCard` h=86(scrollH 84 = clientH 84) · itemsClipped false · `#btnPause` [349,2,379,32] · perfHud [148,110,385,123] `pointer-events:none`.
- perfHud 실측: `P0.1(0.3) R0.2(0.7) U0.0(0.2) M17 60fps d1.5` · 1.05초에 4회 쓰기(≈250ms) · `Pmax/Rmax/Umax` 노출.
- 보조 플리퍼 힌트(01): 대표 목표 `N01`(type multi, clear false) · hints `{L:true,R:false}` · 왼쪽 플리퍼 힌트 링 픽셀 `[8,15,32]` → `[120,111,49]`.
- 보스(02): `bossRow null` · `data-boss="1"` · `HP 40 / 50` · 빨간 그라데이션 · scaleX 0.8 · HP 문구 1개 · CH 2개 잘림 0.
- 보상(03): SPECIAL/RARE/LEGEND(첫 렌더) → NORMAL/RARE/LEGEND(재렌더) · 뱃지 `◆ 레어`·`★ 레전드`·`노멀` · border 색 rgb(56,189,248)/rgb(168,85,247)/rgb(251,191,36)/rgb(100,116,139) · 레전드 `animationName: legendShimmer` · 미니 캔버스 CSS 92×72·내부 138×108(dpr 1.5 상한) · 3개 구동 · 0.36초 뒤 픽셀 합 변화(애니메이션 확인) · 시너지 배지 `🔗 시너지 · 연쇄 확산`+지정 이유 · 시너지 색 `rgb(153,246,228)` vs 포커스 outline `rgb(253,224,71)` · 기본 `.kbdFocus` 0 → ArrowRight idx0.
- 시설(04): `강화 범퍼`/`타깃 부스터` · 쉬운 설명 · 카드 코드 없음 · 캔버스 138×108 두 장 모두 비어있지 않음(비배경 픽셀 > 30).
- 일시정지(05): manual true · 시간 정지 · 효과 3 + 시설 1 캔버스 · 미니 4개 구동 · `소리 ON`→OFF(play false·ls '0')→ON('1') · 계속하기 후 300ms dt 0.300s · 루프 정지 · PC `p`/`Esc` 동작.
- N04(06): 0/2 `L / R` → L 후 `L✓ → R` (위 실측).
- 스크린샷:

| 파일 | 내용 |
|---|---|
| `01-play-clean.png` | 플레이: NEXT OBJECTIVE 없음 · 86px ACTIVE CHALLENGE 2개 · 칩 `분열 캡슐`/`범퍼 리듬`(코드 0) · `P0.1(1.6) R0.2(2.4) U0.0(0.7) M17 60fps d1.5` · 우상단 ⏸ · 왼쪽 플리퍼 연한 노란 보조 링 |
| `02-boss-hp-merged.png` | GAME 3: 맨 위 빨간 `HP 40 / 50` 바 통합 · 별도 BOSS HP 줄 없음 · CH 2개 잘림 0 |
| `03-reward-grades-synergy.png` | 보상 3장(NORMAL/RARE/LEGEND): 등급별 테두리·배경·뱃지 차이 · `🔗 시너지 · 연쇄 확산`+이유 · 오른쪽 92×72 미니 캔버스 루프 · 기본 포커스 0 |
| `04-facility-compare.png` | 시설 강화 2종: 쉬운 설명 + 오른쪽 전→후 비교 캔버스(+30%) |
| `05-pause-overlay.png` | 일시정지: 보유 효과 3종 미니 루프 + 시설 강화 1종 비교 + `소리 ON`/`계속하기` |
| `06-n04-dynamic-lr.png` | 더블 디펜스 0/2 `L / R`(양쪽 링) → L 후 `L✓ → R` · chCard 확대 크롭 포함(좌/우) |

- 실측 JSON: `/workspace/tmp/pinball-v1.5.1/pw_report.json` · 단위 결과 `results_v151.json` · pull 사본 `pulled-index.html`.

---

## 18. 배포 · GitHub
- 미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400` — `repos/.../pinball-roguelike-v1/` → `mini-apps/pinball-roguelike/` 동기화 → `mini-app update --file …/index.html --seen …` 결과 `ok/updated` (페이지 + 10개 파일: physics·collision·effects·synergy·rewards·game·render·**minicards**·ui·main.js) → `mini-app pull` md5 **`518393461120e19002265500179acc6d`** 로 로컬·repo·pull 3자 일치.
- GitHub `honghwi1994-alt/mini-app-lab` main: `prototypes/pinball-roguelike-v1/`(코드+`minicards.js`+README/BACKLOG) · `prototypes/pinball-roguelike-v1-tests/`(`test_v151.js`, `pw_v151.py`, 기존 테스트 기준 갱신) · `reviews/pinball-roguelike-v1-5-1-report.md`. `prototypes/pinball-roguelike/phase1/` 무수정. 이 리포트가 포함된 커밋이 v1.5.1 커밋이다(직전 `2c26844`).

## 19. 미검증 / 한계
- **iOS 실기 WKWebView 미검증** — Playwright Chromium 헤드리스(dpr 2 → 캔버스 dpr 1.5) 까지다. 다음 항목은 실기 확인 필요:
  - 보상/일시정지 화면의 미니 캔버스 17종 + 시설 2종이 아이폰에서 60fps 를 유지하는지(정적으로는 보상/일시정지 화면에서만 rAF 가 돌고 `stopAll()` 로 취소됨을 확인). 보상 카드 3장 + 미니 3개는 가볍지만, 일시정지에서 보유 효과가 많을 때(예: 10개 이상) 루프 수가 늘어남 — 실기에서 확인 필요.
  - 86px ACTIVE CHALLENGE(이름 13.5px·시간 12px·배지 11px)와 92×72 미니 캔버스 내부 7~10px 텍스트의 실기 가독성.
  - 2.5px/3px 테두리·`legendShimmer`(배경 위치 애니메이션)의 iOS 발열/배터리 영향(보상 화면에만 표시).
  - `소리 OFF` 토글의 실제 무음 체감(AudioContext suspend + play 차단 · localStorage `pinball_sound` 는 미니앱 공유 값으로 저장됨 — 다른 기기에서도 같은 설정).
  - 일시정지 중 시간 정지·복귀 시 dt 스파이크 가드는 헤드리스 실측 기준.
- 19 rad/s 플리퍼 상승은 물리 테스트·봇 3시드로만 확인했다 — 사람의 손맛/체감 타이밍은 실기 확인 필요(이론 72→53ms).
- 봇 시뮬은 단순 플리퍼 정책(근처에서 4스텝 홀드) 기준이며, 기존 v1.5 텔레메트리 봇 12트라이얼 회귀는 무수정 통과했다.
