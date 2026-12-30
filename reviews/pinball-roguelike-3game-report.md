# 핀볼 로그라이크 3게임 연속 플레이 프로토타입 — 구현·검증 리포트

> 작성일: 2026-12-30
> 구현 위치: [`prototypes/pinball-roguelike-v1/`](../prototypes/pinball-roguelike-v1/) (Claude `pinball-roguelike/phase1/`와 분리된 새 폴더)
> Pickle 미니앱: `0c654c5f-6796-46e3-89fc-91e4f32a9400` (제목 **핀볼 로그라이크**, 아이콘 🕹️, 소스 `mini-apps/pinball-roguelike/index.html` + 동반 JS 9개)
> display.url: `pickle://mini-app?id=0c654c5f-6796-46e3-89fc-91e4f32a9400`
> 커밋: `c1698a8` (본 리포트와 프로토타입) — https://github.com/honghwi1994-alt/mini-app-lab/tree/main/prototypes/pinball-roguelike-v1

## 0. 결론 요약

- 기존 검증 엔진 `prototypes/pinball-physics-lab/physics.js`를 **교체하지 않고 최소 확장**해(원본 검증 테스트 9항목이 타이밍 제외 **바이트 동일**로 재현됨) 일반전(10,000점) → 효과 3택1 → 시설 2택1 → 정예전(20,000점, 장갑 범퍼·순차 타깃) → 정예 보상(Rare 80/Legend 20) → 보스전(HP 100→0) 3게임 연속 플레이를 구현했다.
- 효과 12종·시너지 6종·가상 충돌 무한 연쇄 차단·확률 분포·멀티볼·전체 흐름을 Node 헤드리스 테스트 58개로 검증해 **58/58 통과**. 실물리 자동 플레이 5판 모두 3게임 클리어.
- Playwright Chromium 390×844 실측: 콘솔 로그 0건·페이지 에러 0건·`scrollWidth == clientWidth == 390`·rAF 60.3fps·멀티터치 양 플리퍼 동시 상승 확인. 스크린샷 13장 저장.
- 미포함은 자기장(force 훅)·텔레포트·와이드 플리퍼·리턴 레일·스피너 등 이번 3게임 범위 밖 기능이며, iOS 실기(WebView) 검증은 하지 못했다(Playwright Chromium 헤드리스만).

---

## 1. 구현 기능

### 파일 구조 (classic `<script>` · 빌드 도구 없음 · 외부 라이브러리 0 · 100% 클라이언트)

| 파일 | 줄 | sha256(앞 16) | 역할 |
|---|---:|---|---|
| `physics.js` | 825 | `73372d29cf33e265` | 기존 엔진 + 최소 확장 |
| `collision.js` | 520 | `07ec61d5ee98abeb` | 단계별 테이블, 실제/가상 충돌 판정, 점수·보스 피해, 멀티볼 스폰 |
| `effects.js` | 512 | `b950e83f1c0b70b6` | 효과 12종 정의·도전 트래커·자동 발동·버프·쿨다운·HUD 상태 |
| `synergy.js` | 92 | `f7200221dfbf5078` | 시너지 6종 정의·발동 기록 |
| `rewards.js` | 115 | `099fe7fc7abc6a2b` | 보상 3택1 확률·시설 2택1·시드 RNG |
| `game.js` | 258 | `37717825750c5ffa` | 3게임 상태 머신(phase)·공 수·드레인·재스폰·단계 종료·보상 전환 (DOM 비의존) |
| `render.js` | 643 | `1df9354a6e37e6c0` | Canvas 2D 네온 테이블·파티클·팝업·보스 타격 연출 |
| `ui.js` | 346 | `5e90426320354e25` | HUD·오버레이(시작/결과/보상/시설/요약)·효과 칩·배너 |
| `main.js` | 297 | `39ba8cdc380ed535` | 부팅·멀티터치 입력·고정 1/60s 루프·Web Audio·백그라운드 일시정지 |
| `index.html` | 330 | `8dac5f775edcc7ad` | 마크업·CSS(iOS 스크롤 멈춤 방지 포함) |
| `README.md` | 121 | `8fe5a1d6ca9bdfa1` | 규칙·구조·테스트 안내 |

Pickle 미니앱은 `mini-apps/pinball-roguelike/` 폴더(같은 10개 파일)를 `mini-app create`로 업로드했다. 결과의 `files`: `collision.js, effects.js, game.js, main.js, physics.js, render.js, rewards.js, synergy.js, ui.js` 9개 동반. `mini-app pull`로 받은 페이지(18 KB)의 sha256이 업로드 원본과 일치(`8dac5f77…`)함을 확인했다.

### 게임 흐름 (`game.js` phase: `intro → playing → result → rewardEffect → rewardFacility → playing … → summary`)

- **공통**: 기본 공 3개. 기본 공(primary) 드레인 시 남은 공 −1, 남은 공 0 + 필드에 공 없음 → 해당 게임 실패. **멀티볼 추가 공(extra)은 독립 드레인**(드레인해도 남은 공을 깎지 않음), 동시 공 최대 3개, 기존 공·오브젝트와 6px 이상 여유 있는 후보 지점에만 스폰, **타이머 종료 시 살아 있는 공 삭제 없음**. 플런저 발사(누르고 있으면 충전 0→1, 떼면 `850 + charge×1250` u/s).
- **GAME 1 일반전**: 목표 10,000점. 범퍼 A/B/C 3 + 타깃 1/2/3 3 + 슬링샷 좌/우 2. 클리어 → 결과 화면 → **효과 카드 3택1**(일반 확률: 노멀 55 / 스페셜 30 / 레어 13 / 레전드 2, 중복·보유 제외) → **시설 2택1**(A 강화 범퍼: 범퍼 점수 +30% + 금빛 강화 테두리 / B 타깃 부스터: 타깃 기본 점수 +30% + 이중 링·점수 반영) → 정예전 자동 진입.
- **GAME 2 정예전**: 목표 20,000점. ① **장갑 범퍼** — 1타 = 장갑 해제(청록 방패 점선 링 + 방패 문양 → 금빛 균열·맥동·`!`·`장갑 해제!`), 2타 = **파괴 보너스 +600** 후 재장갑(2타 루프). ② **순차 타깃** — 1→2→3 순서 적중 시 단계당 +400, 3단계 완성 시 추가 +1,000, 순서가 어긋나면 초기화. 클리어 → **효과 카드 3택1**(레어 80 / 레전드 20, 칸마다·레어 이상 보장, 중복·보유 제외) → 보스전 자동 진입.
- **GAME 3 보스전**: **보스 HP 100**, 별도 BOSS HP 바. 빨간 **약점 타깃**(kind `boss`, 179,150 r24) 실제 충돌 = **HP −10** + 강한 타격 연출(붉은 비네트·화면 흔들림·파티클·링·배너 "약점 직접 타격 -10"·팝업). **가상 타격이 약점을 맞히면 HP −2**(직접의 20%)로 환산. HP 0 = 승리, 공 0 = 패배 → 결과 → **전체 런 요약**(게임별 점수·클리어·남은 공·보스 HP, 총점, 획득 효과, 시너지 총 발동, 시설) + **새 게임** 버튼.
- **결과 화면(각 게임 종료 후)**: 획득 점수 · 남은 공 · 클리어 여부 · 플레이 시간 · (보스전) 보스 HP · 보너스 재화 · **발동한 효과 목록(효과별 ×횟수)** · **시너지 발동 횟수(합계·시너지별)** · 보유 효과.
- **효과 12종**(도전 조건 ≠ 효과, 자동 발동, 수동 버튼 없음): N01 범퍼 리듬 / N03 좌우 리듬 / N05 콤보 체인지 / N08 타깃 수집가 / S11 분열 캡슐 / S13 충격파 코일 / S17 현상금 타깃 / R19 트리플 멀티볼 / R20 연쇄 폭발 / R21 잭팟 릴레이 / L26 카오스 리액터 / L27 프리즘 멀티볼. 등급별 재발동 대기 6/8/10/12초. 도전 조건은 **실제 물리 충돌 이벤트로만** 카운트(플리퍼는 버튼 입력이 아니라 실제 플리퍼 충돌 이벤트 `-vn > IMPACT_MIN=25`).
- **가상 충돌**: 내부 플래그 `virtual: true`. 점수·타깃 보상(S17 현상금, R21 3배, N03 대기 보너스)·시너지 보너스·보스 피해는 처리하지만 **도전 카운터는 올리지 않고**, 가상 충돌이 다른 가상 충돌을 다시 일으키지 않는다(`virtualDepth` 상한 1 — 초과 시 `suppressedVirtual` 카운트만).
- **시너지 6종**: N01+S13(충격파 가상 범퍼에도 +40%) / S13+R20(연쇄 폭발 범위 확대: 다른 범퍼 2 + 가까운 타깃 2) / N03+R19(멀티볼 중 타깃 적중 +300) / S11+R19(멀티볼 중 R19 발동 +1,000) / S17+R21(잭팟 중 현상금 적중 +1,000) / R19+L27(프리즘 가상 타깃 적중마다 +200).
- **UI/UX**: 세로형 아케이드 핀볼 머신(어두운 배경 + 네온). 상단 HUD(게임 번호·종류 / 목표 진행 바·보스 HP 바 / 점수 / 남은 공 3점 / 보유 효과 칩 10Hz 진행 표시) · 하단 양손 엄지용 큰 좌/우 플리퍼 버튼(pointer 다중 추적 멀티터치, 캔버스 좌/우 절반 탭도 가능) + 발사 버튼(충전 바). 범퍼·타깃·슬링 파티클, 점수 팝업(겹치면 위로 쌓임), 멀티볼 스폰 링·버스트, 효과·시너지 배너(상단 오버레이, 공·플리퍼 안 가림), 보스 타격 붉은 비네트·흔들림.
- **iOS 스크롤 방지·수명주기**: `html, body { overflow-x: clip; overscroll-behavior: none; }`, 오버레이 `overscroll-behavior: contain; touch-action: pan-y;`, 조작부 `touch-action: none; user-select: none; -webkit-user-select: none;`, `env(safe-area-inset-*)` 패딩, `visibilitychange` hidden 시 자동 일시정지 + 입력 해제, 복귀 시 `last=0/acc=0`으로 dt 스파이크 폐기, rAF 누적기 고정 `1/60s` 스텝·최대 4스텝·dt 0.05s 클램프. Web Audio 효과음은 시작 버튼 터치에서 `AudioContext` 활성화, 실패해도 게임 정상.

---

## 2. 사용 엔진 기능 (기존 `physics.js` 검증 동작 그대로)

`prototypes/pinball-physics-lab/physics.js`의 다음 기능을 수정 없이 그대로 사용(원본 검증 테스트 9항목 결과 동일):

- 월드 400×700 고정 좌표계, 고정 스텝 `DT=1/60s`, 누적기 루프
- 자동 서브스텝 CCD: 서브스텝당 이동 > `BALL_R×0.4`(4 u)이면 8→16→…→64 분할
- 회전 캡슐 플리퍼와 `v = ω × r` 접촉 표면 속도 반영(타점별 위력 차 4.60배), `setFlipper`
- 원형 범퍼 3개(A 110,255 · B 248,255 · C 179,360, r22, e 0.98, kick 440) 법선 반사
- 선분 벽·타원 아치(24분할)·가이드·레인 분리벽·레인 바닥
- 공 생성/제거(`spawnBall`, `clearBalls`), 공별 고유 id, 공-공 등질량 충돌(e 0.95)
- 드레인(y > 690) 이벤트·`ballId`, 플런저 발사(`firePlunger`, `getLaneBall`)
- 속도 상한 2200, 저속 끼임 넛지(16 u/s × 1.5s), 경계 안전장치, `measureMaxOverlap`

---

## 3. `physics.js` 변경점 (기존 코드에 손댄 부분)

기존 함수·상수·좌표·형상은 그대로 두고 다음만 최소 수정:

| 위치 | 변경 |
|---|---|
| 헤더 주석 | v1 확장 범위 명시 |
| 상수 | `E_TARGET=0.55`, `TARGET_KICK=170`, `E_SLING=0.60`, `SLING_KICK=320`, `CONTACT_COOLDOWN=0.12` 추가 |
| `buildTable()` | 반환에 빈 `targets/slings/sensors` 배열 추가 |
| `createWorld(opts)` | 선택 인자 `{bumpers, targets, slings, sensors}`로 단계별 테이블 구성. 슬링샷은 `table.segments`에 `kind:'sling', id, slidx, kick` 선분으로 push. 월드에 `flipperPower`, `contacts`, `rearm`, `sensorState`, `substepSerial`, `stats.{targetHits,slingHits,suppressedHits,sensorEnters}` 추가 |
| `clearBalls` / `resetStats` | 접촉·센서·신규 카운터 초기화 추가 |
| `collideSegments` | `kind==='sling'`이면 강한 반발+법선 최소 킥 후 `sling` 이벤트(접촉 추적 경유). 일반 벽 로직은 동일 |
| `collideBumpers` | 이벤트 발행만 `beginContact` 게이트로 감쌈(지속 접촉 중복 이벤트 차단). 물리 반발·킥·`stats.bumperHits`는 동일 |
| `collideBalls` / 넛지 | 이벤트에 `ballId`(a.id)/`ballIdB`, 넛지에 `ballId` 추가 |
| `updateFlippers` | `maxStep`에 `f.power × world.flipperPower` 배율(기본 1 → 기존과 동일) |
| `substep` | `substepSerial++`, `collideTargets` 호출 추가, 센서 판정(`updateSensors`) · 접촉 종료 판정(`updateContacts`) · 죽은 공 센서 정리 추가 |
| `measureMaxOverlap` | 타깃 겹침 측정 추가 |
| 공개 API | `setFlipperPower`, `E_TARGET/TARGET_KICK/E_SLING/SLING_KICK/CONTACT_COOLDOWN` 추가 |

**바뀌지 않은 것(회귀 확인)**: 원본 `tmp/pinball-physics-lab/physics_test.js`를 확장 엔진에 그대로 돌려 9항목 결과를 기존 `results.json`과 비교 → 타이밍 필드 제외 **JSON 바이트 동일**(`tmp/pinball-3game/cmp.js` → `identical: true`). 예: 플리퍼 끝 1,298.6 u/s, 범퍼 반사 483.4 u/s·각도 오차 0.00°, 2,100 u/s 터널링 0건, 멀티볼 3공 관통 0.01 px.

---

## 4. 추가 엔진 기능

1. **타깃 충돌체 (`table.targets`)** — 실제 공과 충돌하는 원형 타깃. 필드 `id`, `num`, `kind:'target'|'boss'`, `r`, `e`, `kick`, `disabled`. 범퍼와 같은 법선 반사 + 최소 킥. 이벤트 `target {idx,id,kind,x,y,nx,ny,power,ballId}`. **보스 약점도 같은 타깃 시스템**(kind `boss`)을 재사용.
2. **슬링샷 (`table.slings`)** — `kind:'sling'` 선분(좌 SL (26,404)-(72,452) / 우 SR (332,404)-(286,452)). 이벤트 `sling {idx,id,...}`. 실측: 입사 500 u/s → 반사 후 법선 속도 315 u/s(스텝 내 잔여 서브스텝 중력 감안 시 킥 320 도달).
3. **지속 접촉 중복 방지 (`contacts` / `rearm`)** — 페어(공 id + 대상 id)별 contact-active 추적. 접촉 중에는 이벤트 1회만(`beginContact`), 떨어지면 `contactExit` 이벤트 후 0.12초 재무장 동안 같은 페어 재집계 억제(`suppressedHits`). 실측: 범퍼에 60스텝 지속 밀착 → `bumper` 이벤트 1회, 분리 직후(쿨다운 내) 재접촉 → 이벤트 0회·억제 1회.
4. **ballId 보완** — 공-공 `{ballId, ballIdB}`, nudge `{ballId}`.
5. **런타임 플리퍼 파워 배율** — `setFlipperPower(world, side, mult)`, `world.flipperPower`, `f.power`. 실측 1.0 → 825.6 u/s, 1.2 → 978.6 u/s(비 1.185).
6. **센서 (`table.sensors`) + 드레인 위험 구역** — 물리 반응 없는 사각 센서. `sensor {sensorId, kind, phase:'enter'|'exit', ballId}`. `drainDanger`(x 14–344, y 645–690)에서 사용, 화면은 공이 들어가면 위험 구역을 붉게 맥동 표시. 실측: 낙하 공 1회 진입 → enter 1 / exit 1.
7. **범퍼 flash 배열 동적화** — 렌더의 `bumperFlash/targetFlash/slingFlash/armorFlash`를 인덱스 키 객체로 바꿔 범퍼·타깃 수가 늘어도 그대로 동작.
8. **`measureMaxOverlap`에 타깃 포함** — 스폰·재생성 겹침 검증에 사용.

---

## 5. 미구현 및 이유

| 항목 | 상태 | 이유 |
|---|---|---|
| 자기장(지속 force 훅, S16 등) | 미포함 | 이번 3게임 효과 12종에 없다. `substep` 적분부에 외력 훅을 억지로 넣지 않고 "이번 3게임 미포함/후속"으로 기록 |
| 텔레포트 게이트 | 미포함 | 〃 (센서는 추가했으므로 후속에서 위치·속도 이전만 얹으면 됨) |
| 와이드 플리퍼·리턴 레일·스피너·추가 범퍼 시설 | 미포함 | 이번 3게임 시설은 강화 범퍼·타깃 부스터 2종만 사용 |
| 효과 30종/시설 10종/경로 미니맵/5스테이지 | 미포함 | 브리프 범위가 효과 12종·시너지 6종·3게임 |
| 도전 조건 30종 중 나머지 18종(쉴드·세이브 계열 등) | 미포함 | 〃 |
| iOS 실기(Pickle WebView) 터치·오디오·FPS | 미검증 | 이 환경에서 실행 가능한 브라우저는 Playwright Chromium 헤드리스뿐(아래 7장) |
| `phase1/` | 건드리지 않음 | 사용자가 무시하기로 한 폴더 — 참조·수정·삭제 없음 |

---

## 6. 테스트 결과

### 6-1. 로직·물리 자동 테스트 (Node v22, DOM 없음) — 58 checks / 58 pass

하네스: `tmp/pinball-3game/load.js`(모듈 로드) + `test_logic.js`. 결과 원본: `tmp/pinball-3game/results_logic.json`.
효과 테스트는 **실제 물리 공**을 대상 바로 위에 놓고 스텝을 돌려(예: 범퍼 위 4px에서 vy 800) 실제 `bumper/target/sling/flipper` 이벤트가 발생하게 한 뒤, 점수 변화량·버프 상태·발동 횟수를 측정했다.

#### 효과 12종 개별 검증 표

| ID | 이름 | 도전 조건 (테스트에서 실제로 수행) | 발동 확인 | 실측 상태 변화 | 결과 |
|---|---|---|---|---|---|
| N01 | 범퍼 리듬 | 범퍼 A→B→A 3회 (5초 내) | `effectTotals.N01=1`, `n01HitsLeft=3` | 이후 범퍼 4회 점수 델타 **210/210/210/150** (150×1.4 → 소진 후 150) | PASS |
| N03 | 좌우 리듬 | 실제 L→R 플리퍼 타격 → 타깃1 적중 | `n03Ready=true` → 소비 | 타깃 점수 델타 **800** (300+500) | PASS |
| N05 | 콤보 체인지 | 범퍼·타깃·슬링·범퍼 4회 (5초 내) | `effectTotals.N05=1` | 4번째 충돌 델타 **650** (150+500) | PASS |
| N08 | 타깃 수집가 | 한 게임에 타깃 1·2·3 적중 | `n08Earned=true` | 게임 종료(목표 도달) → `currency=1`, `activations.N08=1` | PASS |
| S11 | 분열 캡슐 | 실제 L→R→L 플리퍼 타격 (7초 내) | `effectTotals.S11=1` | 공 **2개** (`balls=2`, `mb.target=2`, `until=t+6`). 타이머 만료(`time+7`) 후 스텝에도 공 2개 유지(삭제 없음), `isMultiballActive=false` | PASS |
| S13 | 충격파 코일 | 범퍼 A·B·C 3종 (6초 내) | `s13Pending=true` | 다음 범퍼 A 실제 충돌 델타 **450** (A 150 + 가상 B 150 + 가상 C 150), 가상 2회, 도전 트래커 0(쿨다운 중 + 가상 미집계) | PASS |
| S17 | 현상금 타깃 | 같은 타깃 T1 2회 (7초 내) | `bountyTargetId='T1'` | 다음 T1 적중 델타 **1500** (300+1200), 현상금 소비 | PASS |
| R19 | 트리플 멀티볼 | L→R→L 후 타깃1 적중 | `effectTotals.R19=1`, `awaitUntil` 확인 | 공 **3개**, 다음 범퍼 델타 **195** (150×1.3). R19 발동 타깃 자체는 발동 전 배수라 300 | PASS |
| R20 | 연쇄 폭발 | 범퍼 A·B·C 3종 (4초 내) | `r20Pending=true` | 다음 범퍼 A 델타 **600** (A 150 + 가상 C 150 + 가까운 타깃 T1 300) | PASS |
| R21 | 잭팟 릴레이 | 타깃 1→2→3 (8초 내) | 2회째 발동 0, 3회째 발동 1 | 3회 누적 **3400** (300×3+2500), 이후 타깃 델타 **900** (300×3) | PASS |
| L26 | 카오스 리액터 | 범퍼 A·B + 타깃 1·2 (8초 내) | 3회째까지 발동 0, 4회째 발동 1 | 다음 범퍼 C 델타 **675** (150×1.5=225 + 가상 최근접 T3 300×1.5=450), 차단 0 | PASS |
| L27 | 프리즘 멀티볼 | L→R→L→R 후 타깃1 적중 | `effectTotals.L27=1`, `awaitUntil` 확인 | 공 **3개**, 다음 범퍼 A 델타 **450** (150 + 가상 최근접 타깃 T1 300) | PASS |

#### 시너지 6종 개별 검증 표

| 조합 | 테스트 | 실측 | 결과 |
|---|---|---|---|
| N01+S13 | N01·S13 보유, 3범퍼→N01/S13 동시 발동→다음 범퍼 A | 시너지 2회(가상 B·C 각 294 = 150×1.4×1.4), 델타 **798** (210+294+294) | PASS |
| S13+R20 | S13·R20 보유, 3범퍼→둘 다 대기→다음 범퍼 A | 시너지 1회, 델타 **1350** (실제 150 + S13 가상 B·C 300 + R20 확대: 범퍼 B·C 300 + 타깃 2개 600) | PASS |
| N03+R19 | N03·R19 보유, L→R→L→타깃1(R19 발동)→타깃2 | 시너지 1회, 타깃2 델타 **690** (390 + 300), `multiballActive=true` | PASS |
| S11+R19 | S11 발동(멀티볼 2) → R19 시퀀스 → 타깃1 | 시너지 1회, 델타 **1300** (300+1000), 공 3개 | PASS |
| S17+R21 | R21 발동(타깃 3배) → T1 2회(S17 발동) → T1 | 시너지 1회, 델타 **3100** (900+1200+1000) | PASS |
| R19+L27 | R19를 쿨다운으로 막고 L27만 발동 → 범퍼 A | 시너지 1회, 델타 **650** (150+300+200) | PASS |

#### 가상 충돌 무한 연쇄 차단

- 12종 전부 보유 + `s13Pending`·`r20Pending`·chaos·prism 동시 활성(최악 조건)에서 실제 범퍼 1회 충돌 → **가상 타격 8회(상한)**, 팝업 10, 점수 델타 3,305, `virtualDepth=0`, `suppressedVirtual=0`.
- 도전 카운터 미증가 확인: `tr.N01.times=1`(실제 1회만), `tr.S13.list=1`… 가상 타격 후 `tr.S17.lastId=null`(현상금 미생성).
- 같은 최악 조건으로 실제 충돌 60회 연속 → 회당 가상 최대 **8회**, 총 480회, 오류 0, 재귀 깊이 0, 소요 2ms.

#### 전체 흐름 (일반 → 보상 → 정예 → 보상 → 보스 → 요약), seed 7

| 단계 | 실측 |
|---|---|
| GAME 1 | 범퍼 67회로 10,050점 → `phase=result`, `cleared=true`, 보상 카드 `['N01','R21','N05']`(3장·중복 없음·normal 모드) |
| 보상 | `advance → rewardEffect` → `chooseEffect('N01') → rewardFacility`(시설 2택1) → `chooseFacility('bumper') → playing` |
| GAME 2 | `gameIndex=2, stageKind=elite, ballsLeft=3, armor=[0,0,0]`, `facilities.bumper=true` |
| 장갑 범퍼 | 1타: 델타 **195**(150×1.3)·`armor[0]=1`(장갑 해제) / 2타: 델타 **795**(195+600)·`armor[0]=0`(재장갑) |
| 순차 타깃 | T2 먼저(어긋남) → `seqNext` 초기화, T1 → 2, T2 → 3, T3 → 완성 후 1 |
| GAME 2 클리어 | 33회 타격으로 20,059점 → `result`, `mode=elite`, 카드 `['R19','R21','R20']`(전부 RARE/Legend·보유 제외) |
| GAME 3 | `stageKind=boss, bossHp=100`, targets 4번째 `kind='boss'` |
| 약점 타격 | 실제 충돌 HP 100→**90**, 가상 타격 HP 90→**88**(-2) |
| 승리 | HP 0 → `result cleared=true` → `advance → summary, victory=true, gameLog=3건, totalScore=33,409, currency=0` |
| 실패 경로 | 새 런에서 공 3개 강제 드레인 → `result cleared=false, ballsLeft=0` → `summary, victory=false` |

#### 확률 분포 샘플링

| 표본 | 노멀 | 스페셜 | 레어 | 레전드 |
|---|---:|---:|---:|---:|
| 일반 `pickGrade` 200,000회 | 55.03% | 29.96% | 13.00% | 2.00% |
| 일반 `rollEffectCards` 1번 칸 100,000회 | 54.67% | 30.23% | 13.06% | 2.04% |
| 정예 `pickGrade` 100,000회 | – | – | 79.80% | 20.20% |
| 정예 `rollEffectCards` 1번 칸 60,000회 | – | – | 80.18% | 19.82% |

- 불변식 3,000회 무작위(보유 0~9개): 중복 제시 0, 보유 카드 제시 0, 정예 카드는 RARE/LEGEND만, 카드 수 = min(3, 해당 등급 풀의 미보유 수) — 전부 통과.

#### 멀티볼 3개 성능·드레인 독립

- 12종 전부 보유 상태에서 `activateMultiball(3, 8)` → 즉시 공 3개(추가 공 2, 겹침 0). 600스텝(10초) 동안 `maxAlive=3`, 최대 관통 **0.14 px**, NaN 0, **0.026~0.029 ms/스텝**(Node v22, 서버 CPU — 60fps 예산 16.7ms 대비 무시 가능).
- 드레인 독립: S11 멀티볼 2공 상태에서 **추가 공** 드레인 → 공 2→1, `ballsLeft` 3 유지. **기본 공** 드레인 → `ballsLeft` 3→2.

#### 실물리 자동 플레이 5판 (실제 물리 + 실제 상태 머신, `tmp/pinball-3game/test_autoplay.js`)

| seed | G1 (일반 10k) | G2 (정예 20k) | G3 (보스 HP 100) | 승리 |
|---|---|---|---|---|
| 11 | 42.0초 10,200 (N05 5회) | 34.7초 20,595 | 219.7초 (N05 24·R20 2) | ✔ |
| 22 | 30.6초 10,275 | 41.9초 20,270 | 107.1초 (S11 6·R21 4) | ✔ |
| 33 | 36.5초 10,275 | 34.0초 20,425 (S17 2) | 294.2초 (S17 22·R20 6) | ✔ |
| 44 | 32.4초 10,275 | 26.6초 20,115 (S11 2) | 210.0초 (S11 9·R20 5) | ✔ |
| 55 | 42.0초 10,275 | 50.5초 20,260 (N08 1) | 93.9초 (R19 5·N08 1) | ✔ |

(봇은 플리퍼 존에 공이 들어오면 7스텝 플릭하고 레인 공을 자동 발사하는 근사-완벽 봇이라 드레인이 거의 없다. 목표 점수 10k/20k가 실제 물리로 도달 가능함을 확인하는 용도.)

#### 물리 확장 검증 (같은 하네스)

| 항목 | 실측 | 결과 |
|---|---|---|
| 타깃 실제 충돌 | 타깃 1·2 적중, 타깃당 300점 | PASS |
| 슬링샷 | 이벤트 `id='SL'`, 스텝 후 법선 속도 315 u/s (킥 320, 잔여 서브스텝 중력분) | PASS |
| 지속 접촉 중복 방지 | 60스텝 밀착 → bumper 이벤트 1회, `contactExit` 22회, 쿨다운 내 재접촉 → 이벤트 0·억제 1 | PASS |
| 플리퍼 파워 1.2배 | 825.6 → 978.6 u/s (×1.185) | PASS |
| 드레인 위험 센서 | enter 1 / exit 1 | PASS |
| 공-공 이벤트 ballId | `ballId=1, ballIdB=2` | PASS |
| 600스텝 최대 관통(타깃 포함) | 0 px | PASS |
| 기존 물리 회귀(원본 physics_test 9항목) | 기존 `results.json`과 타이밍 제외 바이트 동일 | PASS |

### 6-2. 알려진 테스트상의 단순화

- 헤드리스 효과 테스트는 공을 대상 바로 옆에 놓아 **실제 물리 충돌**을 일으키는 방식이라, 실플레이의 랜덤 궤적 전체를 재현하지는 않는다(궤적·발사·드레인은 자동 플레이 5판이 담당).
- Playwright의 상태 전환(클리어·보스 HP)은 `PinballApp.dev.forceClear()` 등 테스트 핸들로 단축했다. 실제 클리어·보스 처치는 헤드리스 흐름 테스트와 자동 플레이 5판에서 검증했다.

---

## 7. WebView 확인 결과 (Playwright Chromium 헤드리스 · 390×844)

실행: `LD_LIBRARY_PATH=/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu python3 tmp/pinball-3game/shots.py`
(viewport 390×844, deviceScaleFactor 2, is_mobile, has_touch). 원본: `tmp/pinball-3game/pw_report.json`

| 확인 | 결과 |
|---|---|
| 콘솔 로그 / 페이지 에러 | **0건 / 0건** |
| 가로 스크롤 | `scrollWidth 390 == clientWidth 390`, `scrollHeight 844 == clientHeight 844` |
| 레이아웃 | HUD 107px · 무대 390×632 · 하단 조작부 나머지, 캔버스 780×1263(DPR 2) |
| rAF FPS (1.5초 측정) | **60.3 fps** |
| 시작 버튼 터치 | `intro → playing` |
| 멀티터치 | 좌·우 플리퍼 버튼에 PointerEvent 동시 `pointerdown` → `world.flippers[0].up=true, [1].up=true` 동시 상승 확인 |
| 발사 버튼 | 누르고 0.55초 충전 후 해제 → 공이 레인에서 발사되어 필드로 진입, 1.05초에 점수 375(타깃1 +300, 슬링샷 +75), 벽 20·아치 19·타깃 1·슬링 1회 충돌 |
| Web Audio | 시작 버튼 클릭에서 AudioContext 생성, `state: "running"` |
| 백그라운드 일시정지 | 코드 경로 확인(`visibilitychange` hidden → `paused=true` + 입력 해제 + "일시정지됨" 표시, 복귀 시 `last=0/acc=0`) — 헤드리스에서 페이지 숨김 전환의 실기 오디오·터치 동작은 **미검증** |
| 미니앱 배포본 폴더 | `file://…/mini-apps/pinball-roguelike/index.html`로 같은 프로브 재실행 → 동일 결과(에러 0), `mini-app pull` 페이지 sha256 = 원본 `8dac5f77…` |
| iOS 실기(Pickle WebView) | **미검증** — 이 환경에는 Playwright Chromium 헤드리스만 있다 |

### 스크린샷 (`/workspace/tmp/pinball-3game/`)

| 파일 | 내용 |
|---|---|
| `01-start.png` | 시작 화면 (제목·3게임 규칙·게임 시작 버튼) |
| `02-game1-playing.png` | Game 1 일반전 플레이 중 — 공·궤적·플리퍼·범퍼 A/B/C·타깃 1/2/3·슬링샷·HUD·`+300`/`+75` 팝업 (375점) |
| `03-result-game1.png` | Game 1 결과 화면 (점수·남은 공·클리어 여부·발동 효과·시너지 횟수·보유 효과) |
| `03-reward-effects.png` | **보상 선택 — 효과 카드 3장** (등급 배지·도전/효과·확률 안내) |
| `03b-reward-facility.png` | **보상 선택 — 시설 강화 2장** (강화 범퍼 / 타깃 부스터) |
| `04-elite-armor-break.png` | **Game 2 정예전 — 장갑 범퍼 1타**: A 장갑 해제(금빛 균열·`!`·`장갑 해제!`), B·C 청록 방패 링 유지, 강화 범퍼 금빛 테두리 |
| `04b-elite-armor-destroy.png` | 장갑 범퍼 2타 — `장갑 파괴 +600`, 재장갑 |
| `04c-elite-seq-targets.png` | 순차 타깃 1→2 적중 — `순차 단계 +400` 팝업 |
| `04d-result-game2.png` | Game 2 결과 화면 |
| `04e-reward-elite.png` | 정예 보상 — 레어 80 / 레전드 20 카드 3장 |
| `05-boss-hit.png` | **Game 3 보스전** — BOSS HP 바 90/100, 약점 타깃 타격(`-10 HP`, 붉은 비네트, 배너 `약점 직접 타격 -10`, 300점) |
| `06-boss-result.png` | 보스전 승리 결과 화면 |
| `06b-summary.png` | 전체 런 요약 (게임별 기록·총점·획득 효과·시너지 총 발동·시설·새 게임 버튼) |

---

## 8. 알려진 버그·후속 개선

- **버그(발견된 것 없음)**: 위 테스트·Playwright 흐름에서 오류·NaN·겹침 폭발·중복 카운트는 확인되지 않았다. `suppressedVirtual`·`suppressedHits` 모두 0 또는 의도된 값.
- **보스 밸런스(관찰)**: 약점 직접 타격 빈도가 봇 기준 90초당 4~5회(위치·크기 후보 7가지 모두 3~5회). HP −10씩이므로 가상 피해(L27/R20/R21의 약점 가상 타격 −2)가 없으면 3~4분이 걸린다. HP/피해량은 브리프 고정값이라 그대로 두었고, 후속에서 약점 크기·가상 피해 환산 비율·HP를 조정하거나 약점을 2개로 늘리는 방안을 제안한다.
- **가상 피해 환산값(-2 HP)**: 기획서 14-14 "보스 HP와 피해 산식"이 미확정 항목이라 직접 −10의 20%로 정했다(코드 `collision.js TUNE.bossVirtualDamage`). 확정되면 한 곳만 바꾸면 된다.
- **보상 카드 풀**: 정예 보상은 RARE/LEGEND에서만 뽑으므로, 이미 3개 이상 보유하면 카드가 3장 미만(또는 0장)이 된다(현재 3게임 구성에서는 최대 보유 2개라 발생하지 않음).
- **후속 엔진 확장**: 자기장 force 훅(적분부), 텔레포트 게이트(센서는 이미 있음), 와이드 플리퍼·리턴 레일·스피너·추가 범퍼 시설, 나머지 효과 18종·시설 8종·경로 미니맵·5스테이지.
- **실기 확인 필요**: iOS Pickle WebView에서 멀티터치 플리퍼, Web Audio 첫 터치 활성화, 백그라운드 복귀 후 재개, 실제 FPS(특히 L26/L27 + 멀티볼 3공 동시).

---

## 부록: 재현 명령

```bash
NODE=/workspace/.cache/node-local/node-v22.14.0-linux-x64/bin/node
$NODE tmp/pinball-3game/base_phys_test.js                        # 기존 물리 재현
$NODE tmp/pinball-3game/cmp.js                                   # 기존 결과와 바이트 비교(identical: true)
$NODE tmp/pinball-3game/test_logic.js                            # 58 checks / 58 pass
$NODE tmp/pinball-3game/test_autoplay.js                         # 5판 자동 플레이
LD_LIBRARY_PATH=/workspace/.cache/libroot/usr/lib/x86_64-linux-gnu:/workspace/.browser-libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu \
  python3 tmp/pinball-3game/shots.py                             # Playwright 390×844 + 스크린샷 13장
```
