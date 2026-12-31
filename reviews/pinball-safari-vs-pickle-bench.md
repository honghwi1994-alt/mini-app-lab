# 핀볼 로그라이크 — Safari vs Pickle 프레임 벤치마크 비교 리포트

- 대상: `🕹️ 핀볼 로그라이크` v1.6.0 (`0c654c5f-6796-46e3-89fc-91e4f32a9400`, `prototypes/pinball-roguelike-v1/`)
- 측정도구: `bench.js` (앱 내장 프레임 벤치마크 — ⏸ → `성능 벤치마크 열기`, 또는 `?bench=A|B|C|D`)
- 사용자 실측 기기: iPhone (`393×852`, `dprDevice 3 → dprApplied 1.5`, 각 조건 30초 · 예열 3초 제외)
- 이 리포트는 사용자가 실제 iPhone의 **Pickle WKWebView**와 **Safari**에서 각 5조건(A·B·C·D·D+DOM)을 30초씩 총 10회 측정한 원본과, 그 데이터로 찾은 **우리 코드 안의 작은 원인 2개**의 진단·수정·재검증 결과를 담는다.

---

## 1. 사용자 실측 원본 (10회 · 각 30초 · 150초 합산)

### 1-1. Pickle WKWebView

| 조건 | Hz | min | p50 | p95 | p99 | max | >20ms | >33ms | >50ms | P p95/max | R p95/max | U p95/max | restarts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A 빈 화면 | 59.7 | 2 | 17 | 17 | 19 | **51** | 13 | 4 | 1 | — | — | — | — |
| B 최소 Canvas | 59.9 | 14 | 17 | 17 | 17 | **41** | 2 | 1 | 0 | — | 1 / 1 | — | — |
| C 이펙트 OFF | 60.0 | 15 | 17 | 17 | 17 | 18 | 0 | 0 | 0 | 1 / 2 | 1 / 1 | 0 / 1 | 0 |
| D 전체 ON (DOM OFF) | 60.0 | 16 | 17 | 17 | 17 | 18 | 0 | 0 | 0 | 1 / 4 | **1 / 10** | 1 / 1 | 1 |
| D + DOM 250ms ON | 60.0 | 9 | 17 | 17 | 17 | **32** | 3 | 0 | 0 | 1 / 2 | **1 / 10** | 1 / 1 | 0 |

**Pickle 150초 합산**: `>20ms` 18회 (0.20%) · `>33ms` 5회 (0.06%) · `>50ms` 1회 (최악 51ms)

### 1-2. Safari

| 조건 | Hz | min | p50 | p95 | p99 | max | >20ms | >33ms | >50ms | P p95/max | R p95/max | U p95/max | restarts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A 빈 화면 | 60.0 | 8 | 17 | 17 | 17 | 25 | 1 | 0 | 0 | — | — | — | — |
| B 최소 Canvas | 60.0 | 16 | 17 | 17 | 17 | 17 | 0 | 0 | 0 | — | 1 / 1 | — | — |
| C 이펙트 OFF | 60.0 | 16 | 17 | 17 | 17 | 17 | 0 | 0 | 0 | 1 / 3 | 1 / 2 | 0 / 0 | 0 |
| D 전체 ON (DOM OFF) | 59.9 | 16 | 17 | 17 | 17 | **38** | 5 | 1 | 0 | 1 / 2 | 1 / 2 | 0 / 1 | 0 |
| D + DOM 250ms ON | 60.0 | 5 | 17 | 17 | 17 | 28 | 1 | 0 | 0 | 1 / 2 | **1 / 19** | 0 / 1 | 0 |

**Safari 150초 합산**: `>20ms` 7회 (0.08%) · `>33ms` 1회 (0.01%) · `>50ms` 0회 (최악 38ms)

- Safari D의 `>33ms` 1회(`t=14.1`, 38ms)는 `P 0 · R 1 · U 0` — JS 쪽 작업 시간 없이 프레임 간격만 벌어졌다.
- `P` = 물리 스텝 + `renderer.sync()` + 사운드, `R` = `renderer.draw()`, `U` = `UI.update()` (아래 2-4에서 경계 실측 확인).

---

## 2. 진단

### 2-1. 120Hz 가설은 기각

Safari·Pickle 모두 **평균 rAF Hz가 59.7~60.0**, P50/P95/P99가 `17ms`로 같다. ProMotion 120Hz vs 60Hz 캡 차이가 아니다.

### 2-2. 큰 부분: WebKit/WKWebView 자체의 간헐 스파이크 (우리 코드 밖)

아무것도 그리지 않는 **A(빈 화면)**에서도 Pickle은 30초에 `51ms` 1회·`>33ms` 4회·`>20ms` 13회가 튀었고, Safari D의 38ms 스파이크는 `P0·R1·U0`이었다. 150초 합산으로 Pickle이 `>20ms` 2.6배, `>33ms` 5배. → 피클 앱 iOS WKWebView 컨테이너/VSync 쪽의 간헐 스파이크가 바탕에 있고, 이번 수정으로 없어지는 것은 아니다.

### 2-3. 작은 부분 ①: 우상단 `#perfHud` 250ms DOM 갱신이 기본 ON

- `main.js`의 `SHOW_PERF_HUD = true`라 평소 게임 중에도 0.25초마다 `<canvas>` 위 반투명 DOM의 `textContent`와 `data-lvl`을 바꿨고, `perfTick`이 2초 창 배열(`intervals`·`samples`)을 매 프레임 채웠다.
- 실측에서 `250ms DOM 갱신 ON`을 켜자 Pickle `max 18 → 32ms`(`min 9ms`), Safari도 `min 5ms`·`R max 19ms`로 흔들림이 늘었다.
- (벤치의 `250ms DOM` 토글은 `#perfHud`가 아니라 벤치 전용 칩 `#benchChip`을 갱신하는 쪽이다. 일반 플레이에서는 `#perfHud`가 그 일을 하고 있었다.)

### 2-4. 작은 부분 ②: 조건 `D`에서만 `R max`가 `1~2ms → 10~19ms`로 튀는 원인 — **두 갈래**

`C`는 `run.flashes/popups`를 비우고 `renderer.sync()`를 아예 호출하지 않아, `draw()`가 그리는 이펙트(팝업·파티클·링·궤적·플래시)가 **0**이다. `D`에서만 `draw()` 안에 이펙트가 그려진다. `bench.js`의 계측 경계는 이미 `R = t2−t1 = renderer.draw()` 전용이고, `renderer.sync()`·`playSounds()`는 `t0..t1`(P 구간) 안에 들어가 있다(아래 실측으로 확인).

`render.js` 계측 카피(구간별 `performance.now()` — 임시, 저장소에는 미포함)로 Chromium에서 30초/60초 `D`를 프로파일링한 결과, `R` 스파이크의 실체는 두 개의 **1회성 비용**이었다.

1. **스테이지 전환·재시작 첫 프레임의 `bgCanvas`(정적 레이어) 재구축 — `draw()` 안에서 일어남**
   - `G.startRun()`/`startStage()`는 매번 새 `world/table` 객체를 만드는데, `ensureStaticLayer()`가 `bgTable === tbl`(객체 동일성)로 비교해 매번 `buildStaticLayer()`를 다시 실행했다.
   - 정적 레이어(배경 그라디언트·도트 그리드·벽/아치/레일·분기 포스트)는 **normal/elite/boss 3종 테이블에서 세그먼트 38개·포스트 2개가 완전히 동일**(md5 동일)한데도 다시 그렸다.
   - 프로파일 근거(Chromium, 수정 전 60초 D): 재시작 직후 `t=47.42` 프레임에서 `bg` 구간 **2.6ms**(전체 `R 2.8`), 부팅 첫 구축은 4.6ms(그 프레임 total 10.2ms). `bgBuilds`가 재시작마다 1씩 증가. iOS WKWebView에서는 이 구축 비용이 수 배 커져 **Pickle D 재시작 1회 조건의 `R max 10ms`**에 해당한다.
2. **팝업 글자의 첫 래스터라이즈(글리프 캐시 미스)**
   - `D`에서 처음 뜨는 팝업(`COMBO ×NN` 900 23/27px, `+점수 ✦✧` 800 11/12/12.5px, `BLOOM UP!`·`RETURN!`·`SAVE!`·`구제!`·`장갑 해제!` 등)은 그 폰트·크기의 첫 `fillText`라 글리프/폰트 생성 비용을 그 프레임 한 번에 낸다.
   - 프로파일 근거(Chromium, 수정 전 60초 D): `popups` 구간은 평균 **0.028ms**인데 최대 **2.4~2.8ms**(첫 `hit` 팝업이 뜬 `t≈1.2~26s` 프레임) — 평균의 약 100배. 첫 `COMBO`/`+점수` 프레임 하나에서만 튀고 이후 같은 종류는 0.1ms 이하. `C`는 팝업을 아예 안 그리므로 이 비용이 0이다.
   - Safari `D+DOM`은 `restarts 0`인데도 `R max 19ms`였다는 점이 이 갈래의 근거다(재시작 없이도 발생). Pickle `D+DOM`도 `restarts 0`에서 `R max 10ms`.

추가로 `renderer.sync()`/`sound`가 `R`에 섞였는지 확인:
- `bench.js` 소스: `playSounds()`·`renderer.sync()` → `var t1 = perfNow();` → `renderer.draw()` → `var t2 = perfNow();` — `R = t2−t1`은 `draw()` 전용.
- 실측(Playwright, `D` 0.9초): `renderer.sync`에 인위적으로 **4ms 버쥬웨이트**를 주입 → **P max 4.1ms, R max 0.3ms, U max 0.1ms**. sync 비용은 P에만 들어가고 R은 영향받지 않음을 확인.

---

## 3. 적용한 수정 (v1.6.0 코드 · 물리·게임플레이·밸런스·비주얼 무수정 · `MAX_DPR = 1.5` 유지)

| 파일 | 변경 |
| --- | --- |
| `main.js` | `SHOW_PERF_HUD = false`, `perfOn = false` 로 **계측기 기본 OFF**. 꺼져 있으면 `perfTick` 즉시 반환(누적·할당 0) + 프레임 루프에서 `perfNow()` 호출도 생략. `setPerfHud(on)`/`togglePerfHud()` 추가, `PinballPerf.isOn/setOn/toggle`·`stats().on` 노출. 토글은 세션 한정(다시 열면 항상 OFF). |
| `index.html` | `#perfHud`에 인라인 `style="display:none"` 초기 숨김. 일시정지 화면(`#screenPause`) `#btnBench` 바로 위에 작은 토글 `#btnPerfToggle`(라벨 `성능 수치: OFF/ON`, 40px 높이 · 데이터 `on` 속성에 따라 색) 추가. |
| `ui.js` | `#btnPerfToggle` 클릭 → `handlers.onTogglePerf()`, `U.setPerfState(on)`(라벨·`aria-pressed`·`data-on`), `showPause()`에서 현재 상태 반영. |
| `render.js` | ① 정적 레이어 캐시를 **테이블 객체 동일성 → 그려지는 기하 서명**(비-sling/gate 세그먼트 kind·좌표·r + 포스트 좌표·r)으로 변경. 같은 서명이면 새 테이블이어도 재구축 0. ② 테이블 없는 화면(시작/요약, 오버레이가 캔버스 전체를 덮음)에서는 기존 레이어를 유지해 게임 시작 때 재구축 0. ③ `resize()`에서 첫 테이블(normal) 정적 레이어를 미리 구축해 게임 시작 첫 프레임의 draw 스파이크 제거. ④ `warmGlyphs()` — 팝업·연출·상시 문자를 실제 draw()와 같은 폰트 문자열로 offscreen 캔버스에 부팅 시 1회 그려 글리프 캐시 예열(scale 변경 시 재예열). |
| `test_v15.js` | 7a 검사를 '기본 OFF + `#btnPerfToggle` 토글' 현실에 맞게 최소 갱신(그 외 테스트 무수정). |

`bench.js`의 벤치 실행 중 `#perfHud` 강제 숨김(`body.bench-run #perfHud { display:none !important }`)은 그대로 유지 — 토글이 ON이어도 벤치 중에는 숨고, 닫으면 돌아온다.

---

## 4. 수정 후 실측 (Playwright/Chromium · 393×852 3x · iOS 실기 아님)

### 4-1. 프로파일 전/후 (같은 계측 카피, `D` 60초 · `dom250:false` · `sound:true`)

| | 수정 전 | 수정 후 |
| --- | --- | --- |
| `R p95 / max` | 0.4 / **3.1ms** | 0.4 / **1.1ms** |
| `popups` 구간 최대(첫 팝업 글자) | **2.7ms** (평균 0.03ms) | **0.3ms** |
| `draw` 안 `bg` 최대 | **15.0ms**(부팅 첫 구축) · 재시작 후 재구축 2.6ms | **0.9ms**(게임 플레이 중 재구축 0) |
| `bgBuilds` 횟수 | 4 (재시작마다 +1) | 2 (부팅 시에만) |
| 글리프 예열 비용 | — | 부팅 시 8.2ms(1회 · 프레임 밖) |
| `restarts` | 1 | 1 |

30초 `D` 재실측(수정 후): `R p95 0.4~0.5 / max 0.6~0.9ms`, `P max 0.5~0.6ms`, `U max 0.2ms`, rAF `60Hz`(max 16.8ms).

### 4-2. Node 회귀 테스트 (수정 전 = 기준선, 신규 실패 0)

| 테스트 | 기준선 | 수정 후 |
| --- | --- | --- |
| `test_v12_effects` | 104 / 0 fail | 104 / **0 fail** |
| `test_v12_regression_3game` | 57 / 0 fail | 57 / **0 fail** |
| `test_v12_regression_stage1` | 59 / 0 fail | 59 / **0 fail** |
| `test_v12_regression_v11logic` | 54 / 0 fail | 54 / **0 fail** |
| `test_v13` | 75 / 0 fail | 75 / **0 fail** |
| `test_v151` | 52 / 0 fail | 52 / **0 fail** |
| `test_v152` | 43 / 0 fail | 43 / **0 fail** |
| `test_v160` | 42 / 0 fail | 42 / **0 fail** |
| `test_stage1` · `test_v11_logic` · `test_v14` · `test_v15` | 7 · 9 · 1 · 1 fail (기존 구버전 기대값: MAX_DPR 1.0 등) | 7 · 9 · 1 · 1 fail (**동일** — 신규 실패 0) |

### 4-3. Playwright 검증 (390×844 · 스크린샷 0장 · 콘솔/페이지 에러 0 → **28/28 PASS**)

- 부팅 기본 OFF: `PinballPerf.isOn() === false`, `#perfHud` `display:none`, `textContent === ''`, 토글 라벨 `성능 수치: OFF`.
- 플레이 중 OFF: 0.8초간 `updates`/`writes` 증가 **0**.
- ⏸ → `#btnPerfToggle` ON: 라벨 `성능 수치: ON`, 계측기 표시, 250ms 갱신 시작(`updates>0`), `d1.5` 표시. 다시 OFF: `display:none`·텍스트 비움·이후 `updates` 증가 0.
- 토글 버튼 40px 높이, 일시정지 오버레이 안(390×844에서 스크롤 없이 화면 안), 벤치 버튼은 44px 유지.
- 벤치 A/B/C/D: 결과·통계 유효, `D`에서 draw 호출 수 ≈ 샘플.
- 벤치 경계 실측: `renderer.sync` 4ms 지연 주입 → `P max 4.1ms`, `R max 0.3ms` (R은 draw 전용).
- 벤치 실행 중 토글 ON이어도 `#perfHud` 강제 숨김(`bench-run`), 종료 후 복귀.
- 정적 레이어: 플레이 중 `startRun`(재시작)·`startStage(2)`(elite)로 새 테이블 객체가 생겨도 `bgRebuilds` 변화 0 (`bgHits` 증가). `resize()` 시에는 정상 재구축(+1).
- 가로 넘침 0, 콘솔 error 0, pageerror 0. 새로 열면 항상 기본 OFF(세션 한정 토글).
- 기존 `bench.js` UI Playwright(`pw_bench.py`)도 **61/61 PASS** 유지.

---

## 5. 미검증 사항 · 다음 확인

- **iPhone 실기 재측정 필요**: 위 수치는 데스크톱 Chromium 프로파일링 결과다. iOS WKWebView CoreGraphics에서 글리프 예열(부팅 1회)과 정적 레이어 재구축 제거가 실제 `R max`를 1~2ms로 되돌리는지는 실기에서 확인해야 한다. 부팅 시 글리프 예열 비용(iOS 추정 수십 ms)은 시작 화면 단계의 1회성 비용으로, 플레이 중 프레임에는 들어가지 않는다.
- **남아 있는 것**: 빈 화면 A에서도 튀던 Pickle WKWebView 자체의 간헐 스파이크(40~50ms)는 앱 컨테이너 쪽 문제로 이번 범위 밖.
- 스테이지 전환(`playing ↔ result/reward`) 시 HUD 높이가 1~6px 달라져 캔버스가 리사이즈되고 정적 레이어가 한 번 재구축되는 경로는 레이아웃상 정상 동작이라 그대로 뒀다(플레이 중 연속 프레임에는 영향 없음).

### 재측정할 때 확인할 2줄

1. 앱을 새로 열어 **평소 플레이** → 우상단 숫자 계측기가 **안 보여야** 정상(보이면 ⏸ → `성능 수치: OFF` 확인).
2. ⏸ → `성능 벤치마크 열기` → `D` 30초(소리 ON) 한 번 돌려 **`R max`가 1~2ms로 돌아왔는지**, `D + DOM ON`의 `>20ms`가 줄었는지 확인 (글리프 예열·정적 레이어 재구축 제거가 iOS에서 먹히는지).
