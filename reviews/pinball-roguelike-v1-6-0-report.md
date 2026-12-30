# 핀볼 로그라이크 v1.6.0 STARFALL GARDEN 로직 선행 패치 — 구현·검증 리포트

작성일: 2026-12-30
대상: `prototypes/pinball-roguelike-v1/` (미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400`, 로컬 `mini-apps/pinball-roguelike/`)
기준: `reviews/pinball-starfall-garden-design.md`(커밋 `063694c`) + `reviews/pinball-roguelike-mini-loop-visual-spec.md`(커밋 `6f61e02`) · 기준 코드 `7c5baad` (v1.5.2)
`prototypes/pinball-roguelike/phase1/` 무수정 · **Playwright 스크린샷 촬영·저장·열람 0장**(사용자 지시 `[#70065]`, 수치/DOM/픽셀 판독만).
유지: 물리 규칙·필드 좌표·충돌체 크기·플리퍼 `19 rad/s`·왼쪽 아웃레인 1회 구제·목표(`10,000 / 20,000 / HP 100`)·strict owned order·멀티볼 리스폰(`balls.length === 0`)·`트리거/이펙트` 라벨.

---

## 결론

확정 5항목을 모두 구현·검증·배포·GitHub push 했다.

| 검증 | 결과 |
|---|---|
| Node 단위/회귀 테스트 (v1.2~v1.6.0, 10개 파일) | **565 checks / 0 fail** (기존 9개 523 + 신규 `test_v160.js` **42**) |
| Playwright 헤드리스 (390×844 · 390×712) | **54 assertions / 0 fail** · 콘솔 error **0** · 페이지 에러 **0** · 가로 넘침 **0** · 스크린샷 **0장** |
| `#perfHud` | 390×844 `… 58fps d1.0` · 390×712 `… 46fps d1.0` · `renderer.view.dpr 1.0` · 메인 캔버스 `390×668`(844) / `390×536`(712) px = CSS px × 1.0 |
| 카드 라벨 | 17종 카드 **33/33 라벨 `lineCount === 1`** (트리거 16 + 이펙트 17 · 폭 38px · nowrap · 넘침 0 · S16 트리거 행 숨김) |
| minicards 17종 | 전부 `drawEffect` 에러 0 · 시점별 실제 캔버스 픽셀 변화 **최소 722 px**(0.12→0.62) / **최소 265 px**(0.62→0.9) · 비배경 최소 1,658 px · `LOOP_MS 2100` · `SCENES 17` |
| 배포 | `mini-app update` 완료 · `mini-app pull` md5 일치 |
| GitHub | `origin/main` push · `git ls-remote` 확인 |

---

## 1. 변경 요약 (5항목 체크)

### ① `dpr = 1.0` 실기 렉 비교 실험 — ✅
- `render.js`: `var MAX_DPR = 1.0;` 상수 하나로 관리(1.25/1.5 즉시 복귀) · `R.resize` 가 `Math.min(window.devicePixelRatio || 1, MAX_DPR)` 사용 · `PinballRender.MAX_DPR` 노출 · 인라인 1.5 제거.
- `main.js` `#perfHud`: dpr 을 소수 한 자리 고정으로 표시(`d1.0`).
- 실측: `devicePixelRatio 2` 컨텍스트에서도 `renderer.view.dpr 1.0`, 메인 캔버스 픽셀폭 = CSS폭(390) × 1.0 — 기존 1.5 상한 대비 픽셀 수 약 56% 절감.

### ② 시설군 공유 자동 성장 + 선택형 시설 보상 제거 — ✅
- **선택형 시설 보상 전면 제거**: `game.js` `rewardFacility` 단계·`chooseFacility`·`pickedFacilities`·`run.facilities`, `rewards.js` `FACILITIES`/`facilityChoices`/`facilityDef`, `collision.js` `FACILITY_MULT(1.3)`, `ui.js` `renderRewardFacility`·`#screenRewardFacility`, `main.js` `onChooseFacility`, `minicards.js` `drawFacility` 모두 삭제.
  - 흐름: GAME 1 클리어(result) → 이펙트 카드 3택1(`rewardEffect`) → **곧바로 GAME 2(playing, elite)**. 실측: 카드 선택 직후 `phase playing · gameIndex 2 · stageKind elite` · `#screenRewardFacility` DOM 없음 · `G.chooseFacility undefined`.
- **`run.facilityGrowth = { bumper:{hits,lv}, target:{hits,lv}, sling:{hits,lv} }`** (`collision.js` `FACILITY_GROWTH`·`FACILITY_LV_MULT`·`FACILITY_META`·`growFacility`·`facilityMult`·`facilityLvFor`·`nextThreshold`·`blankFacilityGrowth`):

| 시설군 | 외형 | Lv.1 | Lv.2 | Lv.3 | 배율 |
|---|---|---|---:|---:|---|
| 별꽃 범퍼 A·B·C | 원형 범퍼 | 0회 | 누적 10회 | 누적 25회 | ×1.0 / ×1.2 / ×1.4 |
| 달빛 열매 타깃 1·2·3 | 숫자 판넬 | 0회 | 누적 10회 | 누적 25회 | ×1.0 / ×1.2 / ×1.4 |
| 탄성 덩굴 슬링샷 좌·우 | 경사 막대 | 0회 | 누적 7회 | 누적 15회 | ×1.0 / ×1.2 / ×1.4 |

  - **점수 적용**: 기본 점수(base)에만 곱한다 — `base = round(기본 × 시설 배율)` 후 기존 effect/synergy 배율은 그대로 분리 집계. 실측: Lv.2 + N01 활성 범퍼 = base 180 + effect 72(×1.4) = 252. 기본 점수 기준 범퍼 150→180→210 · 타깃 300→360→420 · 슬링샷 75→90→105. 보스 약점은 별개(시설 누적 0 · 배율 ×1.0 · 기본 300 그대로).
  - **실제 물리 충돌만 누적**: `virtualHit`·S13/R20 연쇄 가상 타격·L27 프리즘 가상 타깃·N01+S13 시너지 가상 범퍼 모두 시설 경험치 0 (실측 hits 변동 없음). 타격 전 레벨로 점수 계산 → 레벨업은 타격 후 다음 타격부터(10회째 150 → 11회째 180).
  - **런 내 유지/초기화**: GAME 1→2→3 동안 hits/lv 유지(실측 bumper hits 12·lv2 → GAME2 → GAME3 유지) · `G.startRun`/`createRun`(새 게임) 시 전부 Lv.1·0회. 슬링샷은 외형·점수만 성장(충돌 선분·`E_SLING 0.60`·`SLING_KICK 320` 불변).
  - **레벨 표시(별도 시설 HUD 없음)**: 시설 자체에 작은 사각 문양 1~3개(`drawLvPips` — 범퍼는 글자 아래 하단, 타깃은 패널 아래쪽으로 숫자 1·2·3과 TARGET LOCK 링을 가리지 않음) + 색 단계(Lv.1 분홍/보라 → Lv.2 청록/민트 → Lv.3 금빛) + 외곽 링/덩굴 색 변화.
  - **레벨업 순간**: `bloomUp` 플래시 → 해당 시설군 전체 0.8s 섬광(`bloomFlash`) + 링·파티클 + 작은 **`BLOOM UP!`** 팝업(큰 배너 아님 · 배너 큐 미사용). 실측: 범퍼 10회째 `bloomUp{bumper, lv2, hits10}` · 렌더러 `bloomFlash.bumper 0.67~0.68 > 0` · 팝업 `['BLOOM UP!']`.
  - **일시정지 요약**: `⏸` 화면 `시설 성장` 3행 — 예: `별꽃 범퍼 A·B·C · Lv.3 ×1.4 · 최고 Lv.3`, `탄성 덩굴 슬링샷 좌·우 · Lv.1 ×1.0 · 0/7회 → Lv.2`. 시설 비교 캔버스 0 · 효과 미니 캔버스 3개.

### ③ STARFALL GARDEN 17개 새 이름 + 스테이지 서사명 — ✅
- `effects.js` `name` 17종 전수 교체(ID N01~L27 내부 유지): `N01` 별꽃 리듬 · `N02` 달빛 예열 · `N03` 꽃잎 날개 · `N04` 뿌리의 가호 · `N05` 꽃잎 콤보 · `N06` 달빛 정적 · `N08` 별씨앗 수집 · `S11` 쌍둥이 별씨앗 · `S13` 꽃가루 파동 · `S14` 수호 꽃받침 · `S16` 마지막 꽃잎 · `S17` 황금 열매 표식 · `R19` 삼중 별씨앗 · `R20` 꽃가루 폭풍 · `R21` 별열매 잭팟 · `L26` 별빛 순환 · `L27` 프리즘 개화.
- `synergy.js` `reason`/`desc` 5종 모두 새 이름으로 정합(예: `S13+R20` → "꽃가루 파동과 짝 — 추가 득점이 옆 범퍼 2 + 타깃 2까지 확대!") · `effects.js` N05/N08/구제 팝업·배너 문구도 새 이름 사용 · 옛 이름 17종은 `effects.js`·`synergy.js`·`ui.js`·`index.html` 코드/문구에 0건(README 과거 버전 요약은 역사 기록으로 유지).
- 스테이지: `GAME 1 잠든 정원(일반전)` · `GAME 2 달빛 정원(정예전)` · `GAME 3 별빛 정원(보스전)` — `game.js STAGES.name/sub`, HUD `#gameName` = `이름 · 부제`(실측 390px `GAME 1 잠든 정원 · 일반전`, GAME 2 `달빛 정원 · 정예전`) · 결과 라벨 `GAME 1 · 잠든 정원 — 클리어!`.
- UI 라벨 **`트리거 / 이펙트`** 와 쉬운 한국어 trigger/effect 설명은 그대로 유지.

### ④ `minicards.js` 17종 고유 핀볼 미니루프 전면 교체 (~2.1초) — ✅
- `LOOP_MS = 2100` · 92×72 · dpr 1.5 · 외부 이미지/영상 0 · `stopAll()` 수명주기 유지.
- `TRIG_GROUP` / `FLIP_SEQ` / `HIT_COUNT` / `drawTriggerBeat` **완전 삭제**(소스 0건) · `"1박자"`/`"2박자"` 문자열 0건 · 4개 동그라미/원형 게이지 없음.
- `SCENES` 17개 ID 각각 **고유 함수**(중복 함수 0 · 본문 17개 서로 다름) — 공 이동 + 범퍼/타깃/슬링샷 실제 충돌 + 회전 플리퍼:

| ID | 장면 핵심 |
|---|---|
| N01 별꽃 리듬 | 공이 범퍼 A→B→C 연속 타격 → 골드 활성 링 + 3번 타격마다 `+40%` |
| N02 달빛 예열 | 타깃 1→2 서로 다른 두 판넬 타격 → 타깃 3에만 골드 조준 ▼ → `+300` |
| N03 꽃잎 날개 | 좌→우 플리퍼 실제 회전(터치 점) → 양쪽 플리퍼 길어짐 + `6s` 타이머 바 |
| N04 뿌리의 가호 | **동일 공 1개** 연속 궤적(왼쪽→오른쪽 플리퍼) → Drain에서 뿌리 장치 `SAVE!` → 꺼짐 |
| N05 꽃잎 콤보 | 범퍼→타깃→슬링샷→타깃 4번 실제 충돌 → 중앙 `+500` + 골드 스파크 |
| N06 달빛 정적 | 범퍼·타깃·슬링샷 3곳 타격 → 청록 필드에서 긴 잔상으로 천천히 `SLOW 4s` |
| N08 별씨앗 수집 | 타깃 3→1→2 (순서 무관 · 화살표 0) 모두 적중 → 세 판넬 동시 섬광 → 결과 패널·체커 깃발·코인 보너스 칸 → `+1` |
| S11 쌍둥이 별씨앗 | 좌→우→좌 플리퍼 회전 → 마젠타/시안 캡슐 통과해 정확히 2개 분열 · `×2` `6s` |
| S13 꽃가루 파동 | 범퍼 A·B·C 타격 → 다음 범퍼 타격 시 **좁은 청록** 충격파가 인접 범퍼 2개로만 · 타깃 없음 |
| S14 수호 꽃받침 | 범퍼·타깃·막대 5번 타격(+) → 아래 구멍 앞 초록 안전 범퍼 솟아오름 → 공 반사 · `30s` |
| S16 마지막 꽃잎 | (`showTrigger:false`) 자동 충전 골드 표시등 → 첫 Drain `SAVE!` → 표시등 꺼짐 유지 · `1회` |
| S17 황금 열매 표식 | 타깃 2만 두 번 타격(1·3은 흐림) → 타깃 2에만 골드 현상금 배지 → 다시 타격 `+1,200` |
| R19 삼중 별씨앗 | L→R→L 플리퍼 → 타깃 명중 → 공 3개 분열 → 세 충돌에 각각 `+30%` · `×3` `8s` |
| R20 꽃가루 폭풍 | A·B·C 빠른 타격 → 다음 범퍼 타격 시 **넓은 주황** 파동이 다른 범퍼 + 옆 타깃 1·2까지 동시 점등 |
| R21 별열매 잭팟 | 타깃 1→2→3 순서(다음 목표에만 시안 강조) → 슬롯머신 `JACKPOT +2,500` → 골드 판넬 `×3 · 6s` |
| L26 별빛 순환 | 다른 범퍼 2 + 타깃 2 → 중앙 보라 리액터 활성 → 실제 타격마다 가장 가까운 다른 장치 1곳에만 보라 연결선 · `×1.5` |
| L27 프리즘 개화 | L→R→L→R 플리퍼 → 타깃 명중 → 공 3개 분열 → 장치 타격 시 가장 가까운 타깃 1개(보스 약점)로만 **무지개 프리즘 빔 정확히 1줄** · `HP −2` |

- 실측(Playwright 실제 Canvas 픽셀 판독, 캔버스 138×108 = 92×72 × dpr 1.5): 17종 전부 예외 0 · 0.12→0.62 시점 픽셀 차이 **최소 722 px** · 0.62→0.9 **최소 265 px** · 비배경 **최소 1,658 px**.

### ⑤ 테스트 · 배포 · GitHub push — ✅
- 버전 **v1.6.0**: `<title>`, `meta version`, 시작 화면 `ovVer`, README 제목 일치.
- 기존 회귀 갱신(의도 손상 없음): `test_v12_effects`(N03 새 이름) · `test_v12_regression_3game`(GAME1→이펙트→GAME2 직행 + 시설 성장 유지·Lv.3 210/810) · `test_v12_regression_v11logic`(별꽃 리듬 배너) · `test_v14`/`test_v15`(MAX_DPR 1.0 · 새 이름 CLEAR/현황) · `test_v151`(시설 성장 메타·새 시너지 이유·고유 미니루프·일시정지 요약) · `test_v152`(서사명·SCENES/LOOP_MS 2100·L27 프리즘 빔 1줄·버전).
- 신규 `test_v160.js` **42 checks**: 시설 기준/배율/출처 분리 · 가상 충돌 경험치 0(S13·L27·R20·N01+S13) · 런 내 유지/초기화 · `rewardFacility` 완전 제거 · 새 이름 17종/시너지 정합/서사명 · minicards 17 고유 함수/2.1초/금지 문자열 0/S16·N08·N04·S13·R20·R19·L27 규칙 · `MAX_DPR 1.0` · 시설 문양·BLOOM UP! · 버전.
- 신규 `pw_v160.py` **54 assertions** (390×844 · 390×712): **스크린샷 0장**.

| 항목 | 390×844 | 390×712 |
|---|---:|---:|
| `#perfHud` | `P0.1(12.2) R0.5(10.2) U0.0(4.5) M67 58fps d1.0` | `P0.1(1.2) R0.2(2.9) U0.1(0.5) M27 46fps d1.0` |
| `renderer.view.dpr` / 캔버스 px | `1.0` / `390×668` (=CSS) | `1.0` / `390×536` (=CSS) |
| 상단 HUD 높이 / `#chCard` | 90px / 78px (scrollH 76 ≤ clientH 76) | 90px / 78px |
| 카드 하단 여유 | 6px (bottom 838) | 6px (bottom 706) |
| 결과 버튼 (`다음: 이펙트 카드 선택`) | top 790 · bottom 836 · h 46 · gap 8 · 본문 스크롤 0 | top 658 · bottom 704 · gap 8 · 스크롤 0 |
| 런 요약 버튼 (`새 게임`) | top 790 · bottom 836 · gap 8 · 스크롤 0 | top 658 · bottom 704 · gap 8 · 스크롤 0 |
| 카드 라벨 | 33/33 `lineCount 1` · 폭 38px · 넘침 0 · S16 `['이펙트']` | 동일 |
| minicards 픽셀 변화 최소 | diffAB 722 / diffBC 265 / 비배경 1,658 | 동일 |
| 시설 성장 실측 | 범퍼 9회 Lv.1 → 10회 Lv.2 · bloomFlash 0.67>0 · `BLOOM UP!` | bloomFlash 0.68>0 |

---

## 2. 파일 변경

- 코드: `collision.js` · `effects.js` · `synergy.js` · `rewards.js` · `game.js` · `render.js` · `minicards.js` · `ui.js` · `main.js` · `index.html` · `README.md`
- 테스트: `prototypes/pinball-roguelike-v1-tests/test_v160.js`(신규) · `pw_v160.py`(신규) · 기존 9개 파일 갱신
- 문서: `reviews/pinball-roguelike-v1-6-0-report.md`(이 파일)
- 무수정: `prototypes/pinball-roguelike/phase1/` · `physics.js`(물리 규칙·좌표·충돌체·플리퍼 19 rad/s 변경 없음)

## 3. 남은 확인 사항

- **iOS 실기 WKWebView**: `MAX_DPR 1.0` 체감 렉/발열/해상도(배지·숫자 가독성)와 ~2.1초 미니루프 가독성은 아직 헤드리스 Chromium 측정까지다. `render.js` `var MAX_DPR = 1.0;` 한 줄만 1.25/1.5 로 바꾸면 즉시 복귀한다.
- **시설 성장 수치**(범퍼/타깃 10·25회 · 슬링샷 7·15회 · ×1.0/1.2/1.4)는 우선 실험값 — 3게임 실플레이 도달률(Lv.3 도달 비율, 슬링샷 적중 빈도) 측정 후 조정 대상이다.
- `minicards.js` 17종 장면의 작은 라벨(`+40%`, `SLOW 4s`, `JACKPOT`, `HP −2` 등) 가독성은 390px 실제 픽셀 판독(변화량·비배경 픽셀)으로 확인했고, 시각적 의미 검수는 리뷰 문서 §5 체크리스트 기준 정적·픽셀 검증까지다.
