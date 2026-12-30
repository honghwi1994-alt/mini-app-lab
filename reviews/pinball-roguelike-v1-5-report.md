# 핀볼 로그라이크 v1.5 구현·검증 리포트 — 10종 통합 패치 (구제 장치 · NEXT OBJECTIVE/TARGET LOCK · 하단 제거 · 판 최대화 · 계측기 · 포커스 · 잭팟)

작성일: 2026-12-30
대상: `prototypes/pinball-roguelike-v1/` (미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400`)
직전 커밋: `d24b2c2` (`reviews/pinball-objective-visibility-review.md` 명세) · `prototypes/pinball-roguelike/phase1/` 무수정

---

## 0. 한눈에

| # | 항목 | 결과 |
|---|---|---|
| 1 | 왼쪽 아웃레인 1회성 물리 구제 | 왼쪽만(스테이지당 1회 충전) · 민트 불빛 → 발동 시 `SAVE!` 팝업/배너/강한 효과음/파티클 → 소등(어두운 회색) · 다음 스테이지 자동 재충전 · 오른쪽 그대로 Drain. 봇 100스테이지(300공) 전/후: 평균 생존 **26.31s → 28.61s(+2.30s, +8.7%)**, 아웃레인 진입 100→121, 구제 **70회(0.70/스테이지)**, 구제 후 재드레인 **92.9%**, 플리퍼 구출률 33.6% 동일 |
| 2 | 인레인 `RETURN!` | 인레인 센서(진입, vy>0) → 작은 팝업 0.55s + 짧은 링 + 짧은 효과음, **1.2초 쿨다운** · 좌우 대칭 |
| 3 | 플리퍼 반응 계측 | `PinballTelemetry` 로컬 디버그 로그(터치 side·seqBefore→seqAfter·충돌 side·active·지연ms·급격한 하강·범퍼 이젝트). 실브라우저 터치→플리퍼 작동 **14.6~15.1ms(1프레임)**, 터치→충돌 p50 **48.3ms**·p95 **81.5ms**, side 불일치 **0** · 물리 속도는 **변경 안 함** |
| 4 | `NEXT OBJECTIVE` + `TARGET LOCK` | `E.getObjective(run)` 단일 상태(UI·renderer 같은 객체 구독) · 빨간 점 완전 제거 · 6유형(순서·복수·반복·플리퍼·시간·공간없음) + CLEAR 0.6s · Korean 이름 중심 |
| 5 | 위치 유지 | 슬링샷 (26,404)-(72,452) / (332,404)-(286,452) · 타깃3 (179,462) · 중앙 갭 32.39px / N03 25.32px **변경 0** |
| 6 | 초소형 `ms` 계측기 | `SHOW_PERF_HUD = true` · `P/R/U/M + FPS + dpr` · **250ms 간격**(1.05s에 3회 쓰기) · M>20 노랑 >33 빨강 · `pointer-events:none` · 9px 모노 |
| 7 | 보상 카드 기본 포커스 제거 | 최초 오픈 `.kbdFocus` **0개**·`▶` 없음 (`::before` none) → 방향키 입력 시에만 활성화(←→↑↓) · 숫자키 1·2·3 유지 |
| 8 | `잭팟 릴레이`(R21) 완화 | 다른 타깃 스침 무시(진행 유지) · 창 **8→12초** · 설명·`WINDOWS`·HUD 동기화 |
| 9 | 하단 버튼 줄 제거 + 레인 직접 발사 | `#controls`/`#btnPlunger` 완전 삭제 · 레인 공 대기 중 우측 레인 영역(x≥330,y≥610) 길게 누르면 스프링 게이지 충전·떼면 발사(실측: 450ms 홀드→charge 0.55→vy −1442.5) · 공 없을 땐 같은 자리도 오른쪽 플리퍼 · PC `Space` 차지샷 유지 |
| 10 | 판 최대화 | `390×844`: **scale 0.7056 → 0.8701(+23.3%)**, 테이블 외벽 폭(372×scale) 262.5→**323.7px(+23.3%)**, 면적(scale²) **+52.1%**, view 높이 568.5→**666.5** · 겹침 0 · 가로 넘침 0 |
| 테스트 | 기존 6종 + 신규 `test_v15.js` | **429 checks / 0 fail** (104+59+54+58+75+20+59) |
| Playwright 390×844 | `pw_v15.py` | 콘솔/페이지 에러 **0**, 겹침 0, 가로 넘침 0, 스크린샷 5종 (`tmp/pinball-v1.5/`) |
| 배포·푸시 | 미니앱 update + pull md5 일치 · GitHub push | §9 |

---

## 1. 왼쪽 아웃레인 1회성 물리 구제 장치

### 1-1. 구조와 동작 (`physics.js` · `collision.js`)
- `buildTable().kickback` = `{ side:'L', cx:28, cy:752, triggerY:742, xMax:42, charged:false }`. `collision.createStageWorld()` 가 `P.createWorld({..., kickback:true})` 로 만들어 **스테이지 시작 시 자동 충전**. `P.createWorld()` 기본 월드는 비충전(기존 기하 테스트 무수정 호환).
- 공이 왼쪽 아웃레인 채널(외벽 표면 16 ~ 아웃레인 레일 표면 42) 안에서 중심 y≥742 로 내려오면(위로 빠르게 올라가는 중 제외) **1회만** 발동:
  - `charged=false`, `saves++`, `world.stats.kickbackSaves++`, 이벤트 `kickback`.
  - **복귀 발사**: 공을 인레인 입구 안 **(64,596)** 으로 옮겨 `vx=170, vy=−1150` 으로 쏘아 올린다 → 슬링샷 오른쪽을 지나 **최고점 y≈119(상단 필드)** 까지 올라가 플레이가 이어진다.
  - 왜 수직 킥백이 아니라 인레인 복귀인가: 아웃레인 채널 바로 위는 슬링샷(26,404)–(72,452)이 막고 있어 **수직 상승(y −1180, vx 0)은 최고점 y≈439에서 슬링샷에 맞고 다시 아웃레인으로 떨어져 드레인된다**(프로브 실측: minY 439 → step 117 재드레인). 그래서 brief 의 “안쪽 인레인/중·상단으로 튕겨 복귀”를 만족하도록 인레인 경사로 복귀 발사를 채택했다(연출: 장치→인레인 입구 스트릭 + 양쪽 링/파티클).
- **오른쪽 아웃레인은 장치 없음** — 항상 그대로 사이드 드레인(테스트 1c).
- **상태 표시**(`render.js drawKickbackDevice`, 캔버스 동적 렌더):
  - 사용 전(충전): 하우징 `#082018`/`#6ee7b7` 테두리, 민트 코어 `#6ee7b7↔#34d399` 4.2Hz 느린 호흡 + 2겹 글로우 + ▲. 픽셀 실측 (25,748) = `[52,211,153]`.
  - 사용 후(소모): `#0d1520`/`#475569` 테두리, 코어 `#1e293b`(어두운 회색), 글로우 0. 픽셀 실측 = `[30,41,59]`.
- **사용 성공 연출**: `kickbackSave` 플래시 → `SAVE!` 팝업(큰 글씨 + 부제 ‘왼쪽 아웃레인 구제’), 배너 `SAVE! · 왼쪽 아웃레인 구제!`(기존 save 배너 최우선 규칙), 장치/인레인 링·파티클, 효과음 `kickback`(저음 펀치 + 상승 4음), 화면 테두리 민트 섬광.
- **다음 스테이지 자동 재충전**: `G.startStage()` → `createStageWorld()` 새 월드 = `charged:true`. Playwright GAME1 소모 → 보상 → GAME2 시작 시 `charged:true` 실측(보스전도 동일).

### 1-2. 구제 전/후 5개 지표 (자동 봇 시뮬, `test_v15.js` §1e → `tmp/pinball-v1.5/sim_kickback.json`)
조건: 스테이지당 3공, 동일 시드 100 세트(`100000+k*7+1`), 발사 파워 950~2100(시드 RNG), 봇 플리퍼(반응 30px·0.2s 홀드·쿨다운 26스텝), 최대 90초/공. **OFF** = 구제 장치 비충전(구 v1.4 거동), **ON** = 스테이지당 1회 충전.

| 지표 | OFF | ON | Δ |
|---|---|---|---|
| 스테이지별 평균 생존 시간 | 26.31s | **28.61s** | **+2.30s (+8.7%)** |
| 공 1개 평균 생존 시간 | 26.67s | **29.05s** | +2.38s |
| 아웃레인 진입 횟수(왼쪽 센서) | 100 | 121 | +21 (구제로 살아 돌아온 공이 다시 진입) |
| 구제 성공 횟수 | 0 | **70** (0.70/스테이지) | +70 |
| 구제 이후 다시 Drain된 비율 | — | **65/70 = 92.9%** | 구제는 1회 연명, 이후엔 정상 플레이 |
| 플리퍼 입력 후 실제 구출 성공률(작동 타격→y<420) | 33.6% (2,004/5,968) | 33.6% (2,223/6,612) | 0.0%p (물리 속도 무변경의 증거) |
| 끼임(스톨 넛지) / 최대 겹침 | 0 / 0px | 0 / 0px | 이상 없음 |
| 90초 타임아웃(봇이 살려 둠) | 12 | 17 | 물리 끼임 아님 |

- 채널 전 대역(26.3·28·30·31.8) 모두 구제 1회 발동 · 최고점 y≤420 · 관통 0.
- 소등 상태에서 왼쪽 아웃레인 낙하 → 구제 0 · 사이드 드레인(x<40).

---

## 2. 인레인 갈림길 생존 피드백 `RETURN!`
- `collision.makeSensors()` 에 비물리 센서 추가: `outlaneL`(16~42, 598~736 지표용) · `inlaneL`(48~94, 598~652) · `inlaneR`(264~310, 598~652).
- 인레인 센서 **enter + vy>0**(위에서 갈림길을 넘어 내려와 인레인으로 들어옴) → `inlaneReturn` 플래시 → 작은 `RETURN!` 팝업(12.5px CSS 상당, 0.55s, 위로 8px만 상승, 민트 `#a7f3d0` + 어두운 1px 오프셋), 짧은 링(26px, 0.26s), 짧은 2음 효과음 `return`.
- **중복 방지 쿨다운 1.2초**(`run.lastReturnAt`). 좌/우 대칭. 테스트 2a~2d + Playwright `return_feedback { lastReturnAt: 0.383, renders: 1 }`.
- 시야를 가리지 않게 배너 없음 · 작은 글씨 · 0.55s.

---

## 3. 플리퍼 반응 구간 계측 (`game.js PinballTelemetry` · `main.js` · `collision.js`)
- 로컬 디버그 이벤트 로그 `run.debugLog`(링 300개, 메모리만 — 어디에도 저장/전송 없음). **물리 속도·플리퍼 속도는 바꾸지 않았다.**
- 기록 이벤트:
  - `touch` — `pointerdown` side, **seqBefore→seqAfter**(그 side 플리퍼 시퀀스, 올라간 횟수), seqL/seqR 스냅샷.
  - `flipperAct` — 터치 → 플리퍼가 실제로 움직이기 시작한 순간까지의 지연(ms).
  - `flipperHit` — **flipperSide · touchSide · match · active · up · rising · seqBefore→seqAfter · flipperSeq · latencyMs(터치→충돌, 600ms 이내만) · ballId · inSpeed · y**.
  - `rapidFall` / `rapidFallReact` / `rapidFallEnd` — 공이 위에서 급격히(vy>420, y 600~700) 떨어질 때 플리퍼 반응 여부 · 결과(saved: y<420 / drain).
  - `bumperEject` / `bumperEjectEnd` — 실제 범퍼 충돌 후 1.5초 안에 플리퍼 앞(y 620~705)으로 나왔는지 · 플리퍼 작동 여부 · 구출(saved)/드레인.
- 요약 `PinballTelemetry.stats(run)`: touches, flipperHits, activeHits, sideMismatch, latencyN/Avg/P50/P95/Max, actN/Avg/Max, rapidFall/reacted/saved/drain, bumperEject/flipperHit/saved/drain.

### 3-1. 실브라우저 실측 (Playwright, 390×844, 마우스 pointer 이벤트)
| 항목 | 값 |
|---|---|
| 터치 → 플리퍼 작동(`flipperAct`) | **14.6 · 14.7 · 14.9 · 15.1ms** (첫 1회 31.6ms) — 60fps 1프레임 |
| 터치 → 실제 충돌(`flipperHit.latencyMs`) | avg **56.6ms** · p50 **48.3ms** · p95/max **81.5ms** (공이 플리퍼까지 내려오는 이동 시간 포함) |
| 터치 side ↔ 충돌 flipper side 매칭 | L→L·R→R 6/6 match true, **sideMismatch 0**, seq 0→1 / 1→2 / 2→3 |
| 급격한 하강 시험 6회 | 반응 4회 중 3회 구출(3/3 saved), 미반응 2회 중 1회 드레인 확인(나머지 1회는 0.95s 창 안 미종료) |
| 범퍼 이젝트 | 브라우저 단기 세션에선 0건(아래 봇 시뮬로 측정) |

### 3-2. 봇 시뮬 계측 (24게임 · 360공 · `sim_telemetry.json`)
| 지표 | 값 |
|---|---|
| touches / flipperHits / activeHits | 545 / 670 / 656 (sideMismatch **0**, noTouch 2) |
| 터치→작동 / 터치→충돌(Node) | act avg 0.00ms·max 0.2ms (n=545) / hit avg 0.04ms·p95 0.1ms·max 3.0ms (n=668) — 같은 프로세스라 CPU 지연만 |
| 급격한 하강(rapidFall) | 278건 · 반응 **259(93.2%)** · 구출 **187(67.3%)** · 드레인 86 · 미종료 5 |
| 범퍼 이젝트(bumperEject) | 85건 · 플리퍼 작동 81(95.3%) · 구출 **63(74.1%)** · 드레인 20 · 미종료 2 |

### 3-3. 병목 판정
- **입력 파이프라인 병목 없음**: `pointerdown` → 플리퍼 작동은 1프레임(14.6ms, 최대 31.6ms) 안에 끝난다. direction/좌우 매칭 불일치 0.
- 터치→충돌 48ms는 공이 플리퍼까지 내려오는 물리 이동(봇 반응 여유 30px≈1~2프레임)이라 입력 지연이 아니다. 즉 놓치는 원인은 렌더/입력 지연이 아니라 **반응 타이밍** — brief 대로 물리·플리퍼 속도는 가속하지 않았다.
- 참고: 봇의 급격한 하강 미반응 6.8%·범퍼 이젝트 미구출 5.9%는 사람의 반응 시간에 해당하는 변수.

---

## 4. `NEXT OBJECTIVE` + `TARGET LOCK` (명세 `d24b2c2`)

### 4-1. 단일 상태 (불일치 원천 차단)
- `effects.js getObjective(run)` 하나가 대표 목표·유효 대상·유형·진행도·남은 시간·flipper 단계·sig 를 계산한다. 캐시 키 = `(st.objRev, run.time, stageKind)` → 같은 프레임에서 UI(`ui.js updateNextObjective`)와 renderer(`render.js drawTargetLocks`)가 **동일 객체**를 구독한다(테스트 3a: `E.getObjective(run) === E.getObjective(run)`).
- 기존 `getNextTargets`(빨간 점 호환)도 같은 `buildObjective` 결과를 돌려주는 래퍼로 교체.
- 기존 `drawNextDot`(빨간 점 `•`, `#ef4444`) 와 호출부 **완전 삭제**(render.js 원문 잔존 0, 테스트 3j).
- 선택 우선순위: 기존 ACTIVE CHALLENGE 점수 순 + **최소 노출 1.0초**(`OBJ_HOLD_SEC`) — 단, 새 후보가 만료 임박(≤2초 또는 ≤25%)·달성 직전(마지막 1회)이면 즉시 교체.
- 리뷰 명세의 우선순위(임박→1회 달성 가능→시간 제한→누적)는 기존 `challengeItem.score`(진행률·시간 압박·활성 상태 가중)와 1.0s 히스테리시스로 구현했다.

### 4-2. 상단 한 줄 `NEXT OBJECTIVE` (`index.html #nextObj` · `ui.js`)
- `#hud` 안 `scoreRow` 아래·`effectChips` 위, **높이 22px 고정** · 한 줄(ellipsis) · 하단 2px 게이지(시간 제한은 남은 시간/총 시간, 누적형은 진행률).
- 구성: `NEXT OBJECTIVE`(8px 모노 키커) + **한글 문구**(11.5px 800) + 진행도(모노) + 남은 시간(모노 `N.Ns`). **내부 ID(R21 등) 미노출**(테스트 3a-2). 임박 시 `data-state="urgent"`(노란 테두리/문구), 완수 시 `data-state="clear"`(민트).
- 배치 실측(390×844): nextObj rect `[12,73,390→378,95]` · scoreRow bottom 70 · effectChips top 98 → **겹침 0**. 공/보스 HP/점수 가리지 않음.

### 4-3. 필드 `TARGET LOCK` (`render.js`)
- `setLineDash`·`strokeText` **0건 유지**(v1.4 원칙) — 실선 링 + `fillText`. 모든 두께를 `1/scale` 로 보정해 **최소 2.4~2.8 CSS px** 외곽선 확보(키라인 4.4~5.4/scale, 본체 2.4~2.8/scale). **펄스 1.0s**(`LOCK_PULSE_PERIOD = 1.0`, 0.8~1.2s 범위).
- **strong**: 부드러운 글로우 + 짙은 키라인 링 + 밝은 노랑/흰 **2중 외곽 링** + 위쪽 **방향 셰브론(∨)** + 번호/진행 **배지**(노란 알약, 10.5 CSS px) — 링 반지름 `r+11(+1.1·pulse)`.
- **secondary**(복수 유효): 짙은 키라인 + 앰버 단일 링(`r+8`), 화살표 없음, 모든 유효 대상 동일.
- **flipper**: 플리퍼 캡슐 중간에 링 — **완료 = 초록 `#34d399` + ✓ 체크**, **다음 차례 = 노랑 2중 테두리 + 셰브론**, **대기 = 어두운 회색 `#475569`**. 같은 플리퍼가 패턴에 여러 번 나오면(예: L→R→L) `next` > `done` > `wait` 우선.
- **적중/완수 피드백**: 실제 적중으로 objective `sig` 가 바뀌면 `objectiveHit` 플래시 → 해당 위치에 0.34s 체크 플래시. 도전 완수(`fire`)는 `st.objClear`(0.6s) — 상단 `NEXT OBJECTIVE` 가 `CLEAR · {한글 이름}`, 필드 테두리 노란 섬광, 그 후 다음 목표로 전환. `EFFECT ACTIVATED` 배너와 별도.

### 4-4. 유형별 표시 상태 (테스트 3b~3h + Playwright)
| 유형 | 예 | 표시 (실측) |
|---|---|---|
| 순서형 | R21 타깃 1→2→3 | 다음 **1개만** strong+번호: `0:strong:1` → `1:strong:2` → `2:strong:3`, 문구 `다음 타깃: 2번`, 1/3. 화면 04 좌: 타깃2에 2중 링+∨+`2` 배지, 타깃1/3 링 없음 |
| 복수 유효 | S13 서로 다른 범퍼 3개 | 남은 범퍼 모두 secondary: `0,1,2:secondary` → `1,2:secondary` (특정 하나만 강조하지 않음) |
| 반복 적중 | S17 같은 타깃 2회 | 그 타깃 strong + `1/2` 배지 → 현상금 대상 strong + `2/2` 배지 · 대기 땐 링 없음 |
| 플리퍼 | S11·R19 L→R→L / L27 L→R→L→R / N03·N04 | `LRL/next,wait,wait` → `done,next,wait` → `done,done,next` → 완료 done×3+✓ · 문구 `오른쪽 플리퍼 누르기` (화면 04 우: 왼쪽 초록✓, 오른쪽 노랑+∨) |
| 시간 제한 | N05 5초 4회 · N01 · S13 등 | 남은 시간 숫자+게이지(barFrac) · 2초 이하 또는 25% 이하 urgent (`timeLeft≤2 → urgent true`) |
| 공간 없음 | S16 라스트 찬스 · S14 · N05 | targets 0 · flipper null — 가짜 링 없음 |
| 정예/보스/일반 | ELITE_SEQ · 보스 약점 · 목표점수 | 정예 다음 번호 strong+번호 · 보스 약점 secondary 링 · 일반전 `목표 3,000점 돌파 0%` |

### 4-5. 회귀 (멀티볼 · 가상 충돌 · 스테이지 전환)
- 가상 충돌(`virtualHit`)은 TARGET LOCK 진행을 올리지 않음(R21 next=2 유지) — 3i.
- 멀티볼 3공에서도 락온은 하나의 상태(공별 링 분리 없음) — 3i-2.
- `G.startStage()` 전환 시 이전 CLEAR/락온 잔상 없음, R21 진행 초기화(다음 타깃 1번) — 3i-3/4.
- ACTIVE CHALLENGE: 한글 이름만 표시하고 **내부 ID(`chId`) 숨김**(`display:none`+텍스트 ''), 상단 효과 칩은 리뷰 명세대로 ID+이름 유지(`R21 잭팟 릴레이`).
- Playwright: `objective_seq1 { id:'R21', text:'다음 타깃: 2번', detail:'1/3', domText:'다음 타깃: 2번', sameObj:true }`, `objective_flipper_L { text:'오른쪽 플리퍼 누르기', flipper:{pattern:[L,R,L], states:[done,next,wait]}, domText:'오른쪽 플리퍼 누르기' }`.
- 락온 픽셀: 타깃2 링 위치 `(318,320)` = `[254,240,138]`(노랑) / 강조 아닌 타깃1 `(84,320)` = `[12,22,44]`(배경).

---

## 5. 슬링샷 · 타깃3 · 중앙 갭 유지 (테스트 8)
- `makeSlings()`: `SL (26,404)-(72,452)`, `SR (332,404)-(286,452)` 무수정.
- 타깃3 `(179,462) r12` 무수정. 중앙 드레인 갭 **32.39px**(기본) / **25.32px**(N03 최대 74px) 무수정.

---

## 6. 초소형 실시간 `ms` 계측기 (`main.js` · `index.html #perfHud`)
- 상수 **`var SHOW_PERF_HUD = true;`** (main.js) — false/`PinballPerf.disable()` 하나로 끔.
- `#stage` 우상단(rect `[226,127,385,140]`, `position:absolute; right:5px; top:4px`), 9px 모노, 반투명 `rgba(4,10,24,.55)`, **`pointer-events:none`**.
- 형식: `P0.0 R0.3 U0.0 M17 61fps d1.5` (P 물리 스텝+입력 반영 / R renderer.draw / U UI.update / M 최근 2초 창 최대 프레임 간격 ms / FPS 최근 1초 프레임 수 / dpr).
- 갱신: `now - lastUpd >= 250ms` 일 때만 DOM 쓰기 — 실측 **1.05초 동안 3회**(≈250ms 주기). 그 외엔 숫자만 내부 누적.
- 색: `M>33ms → data-lvl="bad"` 빨강 `#f87171`, `M>20ms → warn` 노랑 `#fde047`.

---

## 7. 보상 카드 기본 금색 포커스 테두리 제거
- `ui.js`: `rewardFocus` 초기값 **−1**, `resetRewardFocus()` → −1, `applyRewardFocus` 는 `focus>=0 && i===focus` 일 때만 `.kbdFocus`, `getRewardFocusId()` 는 focus<0 → null.
- `main.js`: 보상/시설 화면에서 **← / ↑ = −1, → / ↓ = +1** (focus −1 에서 +면 첫 카드 0, −면 마지막 카드) · Space/Enter 는 focus 가 있을 때만 확정 · **숫자키 1·2·3 즉시 선택 유지**.
- Playwright: 효과 카드 최초 `kbdFocus 0` · `.cardName::before = none`(▶ 없음) → `ArrowRight` 1번 `kbdFocus 1, idx 0, ::before "▶ "` → 한 번 더 `idx 1` → 숫자 `1` 로 선택(`pickedEffects ['S17']`) → 시설 카드 최초 `kbdFocus 0` → `ArrowDown` → `idx 0` 활성 → `1` 선택 → GAME2 시작. 스크린샷 `05-reward-clean.png`(순수 등급 색만).

---

## 8. `잭팟 릴레이`(R21) 판정 완화
- `effects.js onRealHitCore` R21: 기대 순서가 아닌 다른 타깃 접촉은 **무시하고 진행·타이머 유지**. 기대 순서(`num === r.next`)일 때만 `next++`, 3 넘으면 발동. `t - r.start > 12` 면 진행 리셋(next=1). 1번은 next=1일 때만 새 시작.
- 창 **8 → 12초**: `R21_WINDOW = 12` · `WINDOWS.R21 = 12` · `defOf('R21').challenge = '12초 안에 타깃 1 → 2 → 3 순서 명중'` · `challengeItem` 남은 시간/게이지 12초 기준 · 보상 카드 도전 문구도 자동 반영.
- 테스트 4a~4e: `1→3(오타)→2→3` 발동 · `1→2→2(오타)→3` 발동 · 9.5초 경과에도 진행 유지·11.0초 완주 성공 · 12.2초 경과 후엔 2·3 무시·발동 0 · 문구/`WINDOWS` 12 동기화.

---

## 9. 하단 버튼 줄 제거 + 공 위 직접 발사 · 판 최대화

### 9-1. 조작 (`index.html` · `main.js` · `render.js`)
- `#controls` 푸터 전체 삭제(`◀ 왼쪽 플리퍼` / `오른쪽 플리퍼 ▶` / `발사` 버튼·CSS·DOM `#btnPlunger`/`#plungerFill` 잔존 0).
- **발사 레인 직접 발사**: 공이 발사 레인에 대기 중(`P.getLaneBall`)일 때만 화면→월드 변환 후 **x≥330 && y≥610**(우측 레인 근처) 터치를 발사 입력으로 인식.
  - 꾹 누르면 `plunger.charge` 가 차오르고(0.9초에 100%), **공 옆 레인 안에 세로 스프링 게이지**(x 346.2, y 698~744, 파랑→노랑→주황)가 차오른다. 떼면 `850 + charge×1250` 속도로 발사.
  - 대기 중에는 공 위에 작은 **`길게 눌러 발사`** 필(10.5 CSS px, 반투명, 청 테두리) — 충전 시작하면 힌트를 거두고 게이지 표시.
  - 레인에 공이 없으면 같은 영역 터치도 **오른쪽 플리퍼**(실측 `flipperUp [false,true]`, plunger down false).
- 그 외 화면 좌/우 절반 터치 = 좌/우 플리퍼 유지(멀티터치). PC **Space(↑) 꾹 누르면 충전 → 떼면 발사** 유지.
- 부수 수정: `setPointerCapture` 직후 발생하는 `pointerleave` 가 발사/플리퍼를 즉시 풀던 기존 버그를 가드(`hasPointerCapture` 중이면 무시).
- Playwright: 레인 영역 mouse down 450ms → `charge 0.55, down true, ball 레인 정지` → up → `vy −1442.5, 레인 이탈` · Space down 420ms → `charge 0.531, keyHeld true` → up → `vy −1435.1` · 결과 화면에서 Space 를 눌러도 넘어간 보상 화면 `plunger down false`(화면 전환 가드).

### 9-2. 판 최대화 (`render.js VIEW_CROP` · `index.html` 슬림)
- 뷰 크롭: `VIEW_CROP = { x0:14, y0:34, x1:386, y1:800 }` — 좌우 빈 띠(월드 0~14, 386~400)와 상단 여백(0~34) 컷. `scale = min(w/372, h/766)`, `ox/oy` 중앙 정렬.
- `#chCard` 94 → **52px**(헤더 11 + 항목 19×2, 헤더/이름/숫자/노트 축소), `#hud` 패딩·`scoreVal` 30→27px · `effectChips` 24→22px, `#nextObj` 22px 추가, `#hud` 총 123px, `bottomHud` 55px, `stage` **666.5px**.

| 항목 | v1.4 | v1.5 | 변화 |
|---|---|---|---|
| view 높이 (390×844) | 568.5 | **666.5** | +98.0px (+17.2%) |
| **scale** | 0.7056 | **0.8701** | **×1.233 (+23.3%)** |
| 테이블 외벽 폭 화면 px (372×scale, 같은 기준) | 262.5 | **323.7** | **×1.233 (+23.3%)** |
| (참고) v1.4 월드 전체 400px 폭 기준 | 282.2 | 323.7 | ×1.147 (크롭으로 400→372 월드 기준이 바뀜) |
| 면적 지표(scale²) | 0.4979 | **0.7571** | **+52.1%** |
| canvas | 585×853 | 585×1000 | dpr 1.5 유지 |

- 목표 0.85~0.95 안의 **0.8701** 달성. 남은 좌우 ~21px 여백은 세로가 먼저 한계에 닿기 때문(폭 기준 최대 390/372=1.048 은 view 높이 803 필요). (`pw_report.json compare_v14.width_ratio 1.147` 은 v1.4 월드 전체 400px 폭 대비 값 — 외벽 같은 기준으로는 1.233.)
- 검수: hud/stage/bottomHud 겹침 **0**, `nextObjOverlap false`, 가로 넘침 `scrollW 390 = clientW 390`, hud 자식 넘침 0, `hasControls false`, `hasBtnPlunger false`, 콘솔/페이지 에러 **0**.
- v1.4 최적화 유지 실측: `dpr 1.5`, `bgRebuilds` 3 고정(500ms간 +0), `bgHits` +30/0.5s(60fps), `strokeText`/`setLineDash` 0건, 바 3종 transition 0.

---

## 10. 테스트

```
NODE=/workspace/.cache/node-local/node-v22.14.0-linux-x64/bin/node
test_v12_effects.js              104 checks / 0 fail
test_v12_regression_stage1.js     59 / 0
test_v12_regression_v11logic.js   54 / 0
test_v12_regression_3game.js      58 / 0   (의도 변경 1: 센서 검사는 구제 장치 비활성 상태로 — v1.5 왼쪽 아웃레인은 구제된다)
test_v13.js                       75 / 0
test_v14.js                       20 / 0   (P.createWorld() 기본 비충전 → 아웃레인 기하 검사 무수정 통과)
test_v15.js (신규)                59 / 0
합계 429 checks / 0 fail
```

`test_v15.js` 구성: §1 왼쪽 구제(구조·충전·발동·중상단 복귀·소등 재드레인·오른쪽 Drain·채널 전 대역·스테이지 재충전·전/후 5지표 봇 시뮬 100×3공) · §2 RETURN!(발동·쿨다운·쿨다운 후 재발동·오른쪽) · §3 NEXT OBJECTIVE/TARGET LOCK(단일 참조·ID 미노출·순서·복수·반복·플리퍼·공간없음·시간·정예/보스/일반·멀티볼/가상충돌/스테이지 전환·빨간 점 제거·펄스 1.0s·HUD 12초) · §4 R21(오타 무시 2종·12초 창·만료 리셋·문구) · §5~9 정적(보상 포커스, 발사 레인, perf HUD, 최적화 유지, 위치 유지, 크롭/슬림) · §10 텔레메트리(모듈·동작·mismatch 검출·봇 시뮬 24게임).

---

## 11. Playwright 390×844 (`pw_v15.py`, `tmp/pinball-v1.5/`)

- 콘솔 에러 **0** · 페이지 에러 **0** (유일한 로그: 검수용 `getImageData` willReadFrequently 경고 1줄 — 페이지 코드 무관).
- 스크린샷:
  | 파일 | 내용 |
  |---|---|
  | `01-full-maximized.png` | 버튼 줄 없음 + 판 최대화(0.8701) + 공 위 `길게 눌러 발사` + 우상단 ms 계측기(`P0.0 R0.3 U0.0 M17 61fps d1.5`) + `NEXT OBJECTIVE 목표 3,000점 돌파 0%` + 왼쪽 구제 장치 민트 불빛 |
  | `02-left-kickback-charged.png` | 왼쪽 아웃레인 구제 장치 충전(켜짐) 2배 확대 (민트 글로우 + ▲ 코어 + 스프링) |
  | `03-left-kickback-save-spent.png` | 좌: `SAVE! 왼쪽 아웃레인 구제` 발동 순간(장치→인레인 스트릭·배너) / 우: 버튼 소등(어두운 회색) 2배 확대 |
  | `04-target-lock-seq.png` | 좌: R21 순서형 — `NEXT OBJECTIVE 다음 타깃: 2번` + 타깃2 2중 링·셰브론·`2` 배지 / 우: S11 플리퍼 L→R→L — L 초록 ✓, R 노랑 테두리+셰브론, L 회색 |
  | `05-reward-clean.png` | 보상 카드 3택1 — 기본 금색 포커스 0개(`.kbdFocus 0`, `▶` 없음), 등급 색(스페셜 파랑)만 |
- 실측 JSON: `tmp/pinball-v1.5/pw_report.json`, 시뮬: `sim_kickback.json` · `sim_telemetry.json`, 테스트: `results_v15.json`.

---

## 12. 배포 · GitHub
- 미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400` (`mini-apps/pinball-roguelike/` 동기화 → `mini-app update` → `mini-app pull` md5 일치) — `index.html` md5 `cbd31cea4904cf814889d4c4026403e9`, 서버 반영 파일 9개(collision/effects/game/main/physics/render/rewards/synergy/ui.js; md 2개는 형식상 제외). pull 결과 `tmp/pinball-v1.5/pulled-index.html` md5 동일.
- GitHub `honghwi1994-alt/mini-app-lab` main push: `prototypes/pinball-roguelike-v1/` + `prototypes/pinball-roguelike-v1-tests/`(test_v15.js, pw_v15.py) + `reviews/pinball-roguelike-v1-5-report.md` + `BACKLOG.md`/`README.md`. `prototypes/pinball-roguelike/phase1/` 무수정. 이 리포트가 포함된 커밋이 v1.5 커밋이다(직전 `d24b2c2`).

## 13. 미검증 / 한계
- **iOS 실기 WKWebView 체감 프레임·터치·가독성 미검증** — Playwright Chromium 헤드리스(dpr 2 → 캔버스 dpr 1.5) 실측까지. TARGET LOCK 의 2~3px 외곽선·배지 10.5px·발사 힌트 10.5px 가 실제 아이폰 화면에서 주변 시야에 충분히 읽히는지는 실기 확인이 필요하다(리뷰 명세 §6 “자동 테스트 통과만으로 가독성 완료 판정을 내리지 않는다”).
- 봇 시뮬 수치(구제 전/후, 텔레메트리)는 봇 플리퍼 정책(30px·0.2s 홀드) 기준이며 사람의 타이밍과 다를 수 있다. Playwright 터치 지연은 헤드리스 마우스 이벤트 기준(14.6~15.1ms = 60fps 1프레임)이다.
- 구제 복귀는 아웃레인 수직 킥백 대신 인레인 입구로의 복귀 발사다 — 아웃레인 채널 위가 슬링샷으로 막혀 수직 상승은 y≈439에서 되돌아와 드레인되기 때문(§1-1).
- 구제 후 재드레인 비율 92.9% — 1회 연명 장치이며 이후는 정상 플레이에 맡긴다.
- NEXT OBJECTIVE 최소 노출 1.0s 히스테리시스는 동시에 여러 효과가 활성일 때 대표 목표가 잦게 바뀌지 않게 하기 위한 것 — 실제 플레이에서 전환 체감은 실기 확인 필요.
