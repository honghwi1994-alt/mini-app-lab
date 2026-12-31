# 🕹️ 핀볼 로그라이크 — STARFALL GARDEN v2.0 리포트 (드라이브 19파일 풀아트 + 경로 지도 · 상점 · 이벤트 · 보스전)

- **대상**: 미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400` · 제목 **`STARFALL GARDEN v2.0`** · 소스 `mini-apps/pinball-roguelike/` (프로토타입 사본 `prototypes/pinball-roguelike-v1/`)
- **원본**: 구글 드라이브 `1He1gyMTQucYgA4y2xFKh5qvUV1x_Cb47` 19파일 (`starfall_garden_ui_ux.md` + PNG 18장, 합 40.85MB) → `downloads/starfall-kit/` 보관
- **배포 md5**: `eaba12b4c164917fa9348519c8110477` (index.html, `mini-app pull` 일치)
- **산출물**: 앱 49파일 / 3.72MB (한도 80파일 · 30.7MB) · 스크린샷 9장 `tmp/starfall-v20/` · 테스트 `prototypes/pinball-roguelike-v1-tests/{pw_v20.py,sim120_v2.py,test_flow.js,results_pw_v20.json,sim120_v2_result.json}`

---

## 1. 에셋 다운로드 · 전처리 · 용량 최적화

| 원본 (downloads/starfall-kit/) | 크기 | 전처리 | 배포 파일 | 크기 |
|---|---:|---|---|---:|
| stage1.png.png | 5.09MB | 상단 HUD 크롭·워터마크·정지 플리퍼 날 제거 → 600×1200 256색 PNG | `bg_stage1.png` | 421KB |
| stage2.png | 5.95MB | 〃 | `bg_stage2.png` | 370KB |
| stage3.png | 6.24MB | 〃 | `bg_stage3.png` | 417KB |
| boss-battle.png | 1.92MB | 상단 HUD(0..199)·ACTIVE CHALLENGE(1212..1344) 크롭 → 600×1200 · 하단 충전색(39,51,66)→아레나 남색(16,25,37) | `bg_boss.png` | 166KB |
| title-bg.png | 1.73MB | 우하단 Gemini 스파클 제거(버튼 테두리 행은 좌측 클린 구간 복제) → 600×1067 JPG q86 | `s_title.jpg` | 130KB |
| phase-map-bg.png | 1.60MB | 스파클 제거 → 600×1067 | `s_map.jpg` | 117KB |
| shop-bg.png | 1.70MB | 〃 | `s_shop.jpg` | 131KB |
| event-bg.png | 1.69MB | 〃 | `s_event.jpg` | 143KB |
| stage-clear.png | 1.66MB | 〃 | `s_clear.jpg` | 127KB |
| ball-star.png | 1.48MB | 워터마크·미세 파편 제거 → 64×64 정사각 | `art_ball.png` | 7KB |
| flipper-left.png | 1.33MB | 워터마크 제거 → 폭 256 정규화 (피벗 31.92/36.86 · 팁 255.33/40.68 실측) | `art_flipper.png` | 30KB |
| bumper-lv1-3.png (1728×576) | 1.60MB | 3프레임 576셀 분리 · 프레임 워터마크 제거 · 128² | `art_bumper_lv1~3.png` | 25/28/30KB |
| target-lv1-3.png | 1.34MB | 〃 | `art_target_lv1~3.png` | 17/24/24KB |
| slingshot-lv1-3.png | 1.56MB | 〃 (144²) | `art_sling_lv1~3.png` | 20/26/39KB |
| vfx-bumper-hit.png (2048×512) | 1.13MB | 4프레임 512셀 분리 · 프레임 워터마크 제거 · 128² | `art_vfx_bumper_0~3.png` | 20/15/9/2KB |
| vfx-explosion-ring.png | 1.43MB | 〃 | `art_vfx_explosion_0~3.png` | 20/22/13/3KB |
| vfx-chaos-reactor.png | 1.59MB | 〃 | `art_vfx_chaos_0~3.png` | 31/28/31/8KB |
| trigger-loops-sheet.png | 1.78MB | (기존 `starfall-miniloop17.png` HD 미니루프 그대로 사용) | `starfall-miniloop17.png` | 494KB |

- **총 용량**: 원본 40.85MB → 배포 아트/배경 **2.97MB**(23장 스프라이트 553KB + 배경 4장 1.37MB + 메뉴 5장 648KB) + 기존 미니루프 494KB · 앱 전체(JS 포함) **3.72MB**
- **워터마크**: 스프라이트 시트 프레임별 제거(1728×576 시트 → 셀 로컬 1584..1631/432..479, 2048×512 → 1904..1951/368..415, 공 880..927, 플리퍼 1264..1311) · 메뉴 5장 스파클(612..659 × 1198..1250) 행 보간 복원. 남은 픽셀 0 확인(검수 맵)
- **삭제**: 구 `sf_*.png` 10장 · `starfallSprites.js` · `starfallBotanical.js` (절차 스프라이트 → PNG 풀아트 교체)

---

## 2. `v2data.js` — 데이터 테이블 (제안 수치 · 한 파일에서 튜닝)

| 항목 | 값 |
|---|---|
| 경로 확률 | 일반 44 / 정예 20 / 상점 16 / 이벤트 20 · 상점·이벤트·정예 **최소 1회 보장**, 상점·이벤트 상한 2, 한 줄 같은 종류 2개 금지, 1구간 전투 1칸 보장 (5000회 생성 검증: 위반 0) |
| Phase 구성 | 3 Phase × 6구간 (1~5 선택 + 6 보스 고정) · 잠든 정원 / 깨어나는 정원 / 별빛 정원 |
| Phase 목표점수 | 일반 6,000 / 9,000 / 13,000 · 정예 9,000 / 13,000 / 18,000 |
| 보스 HP | `60 + 40×(phase−1)` → 60 / 100 / 140 · 직접 −10 · 가상 −2 · L27 프리즘 −2 |
| 재화(별씨앗) | 일반 +2 · 정예 +4 · 보스 +4 · N08 +1 · 이벤트 보상 (최대 999) |
| 공 | 기본 3 · 상점 공+1 6 · 이벤트 ±1 (범위 2..6) |
| 상점 | 카드 슬롯 2 (등급가 NORMAL 5 · SPECIAL 7 · RARE 10 · LEGEND 14) · 공 +1 6 · 시설 랜덤 Lv+1 8 · 리롤 3 (+2/회 · 최대 2회) |
| 시설 강화 | 범퍼/타깃/슬링 `facilityGrowth` Lv.1~3 (기존 10/25 · 7/15 물리 누적 문턱에 맞춰 hits 동기화) |
| 이벤트 6종 | 별꽃의 샘 · 잊힌 정원사 · 달빛 거래 · 금빛 가지 · 고대의 씨앗 · 유성우의 밤 — 선택지 2~3개 (재화 ±, 공 ±1, 시설 +1Lv, 카드 normal/rare, 50% 도박) |
| 등급별 재발동 | Normal 6s · Special 8s · Rare 10s · Legend 12s (기존 `effects.GRADE_COOLDOWN` 동일 값) |

---

## 3. 구현 (v1.9.0 배관 위에 v2.0 흐름)

- **흐름**: `title → map → (normal/elite) playing → clear → reward(3택1) → map` · `shop → map` · `event → (reward) → map` · `6구간 boss → clear(BOSS CLEAR) → 다음 Phase / victory` · 볼 소진 `gameover`. 지도 진입 때마다 `localStorage` 자동 저장 + 최고 기록.
- **화면별 파일**: `v2data.js`(데이터) · `starfallArt.js`(23장 PNG 로더) · `game.js`(상태 머신 · 세이브) · `ui.js`(장면 5종 + HUD + 카드/일시정지/종료) · `render.js`(아트 드로잉 · 보스 뷰 크롭) · `index.html`(장면 CSS · 16-bit 골드 베벨 버튼)
- **플레이 화면**: `bgCanvas` 1회 베이킹에 `bg_stage1~3`/`bg_boss` 직접 출력(플레이 중 재구축 0) · 회전 `art_flipper`(우측 상하 반전 · 피벗→팁 = `f.len+8` world) · `art_ball`(r=10 → 26 world, 별가루 꼬리) · 시설 성장 Lv.2~3 은 PNG 프레임 교체(중심·반지름 고정) · VFX 3시트(범퍼 충격파 / 폭발 링 / 카오스 리액터: L26·L27·R20·S13·콤보·멀티볼) · 2줄 `#hud` · `#chCard` ACTIVE CHALLENGE 그대로
- **보스전**: `STAGE_TABLES[4]` 실측(경계 73점 · 여분 벽 36점 · 범퍼 A/B/C r30 · 타깃 1/2/3 r17 · 보스 약점 (199.7,300.3) r20 · 슬링 · 플리퍼(135/256.7, 669) · 레인 · 킥백 · 센서 · drainY 735) · 스테이지별 뷰 크롭(일반 4..800 / 보스 65..775, 진입 시 1회) · HUD HP 바 + 약점 펄스 링(아트 조준선 위에 발광만 겹침)
- **유지 규칙**: 17종 트리거/이펙트 · 가상 타격 `depth≤3` · 실제 플리퍼 반사 기준 판정 · `#perfHud` 기본 OFF · `MAX_DPR=1.5` · `imageSmoothingEnabled=false`(+`image-rendering:pixelated`) · `bench.js` 무수정 동작 · `overscroll-behavior:none` / `overflow-x:clip` · HD 미니루프
- **구조 변경(호환)**: `game.js` `startRun` 은 새 런 + 첫 일반전 직행(bench.js 호환) · `collision.stageIdxOf('boss')=4` · `rewards.js` 에 `rare` 모드(72/28) 추가

---

## 4. 검증

### 4-1. 물리 안전 시뮬레이션 (quickjs · `sim120_v2.py` · 120런 = Stage 1/2/3/Boss × 30)

| 스테이지 | 끼임 | NaN | OOB(터널링) | 최대 겹침 | 드레인 | 클리어/소진/시간초과 | 보스 피격 | 트리거 발동 횟수(N08/R21/S11/R19/L27) |
|---|---:|---:|---:|---:|---:|---|---:|---|
| Stage 1 (잠든 정원) | 0 | 0 | 0 | 0.05 | 39 | 17 / 4 / 9 | – | 2 / 0 / 4 / 3 / 2 |
| Stage 2 (깨어나는 정원) | 0 | 0 | 0 | 0.45 | 8 | 6 / 0 / 24 | – | 1 / 1 / 1 / 1 / 0 |
| Stage 3 (별빛 정원) | 0 | 0 | 0 | 0.06 | 3 | 3 / 0 / 27 | 5 | 0 / 1 / 1 / 0 / 1 |
| Boss (보스 아레나) | 0 | 0 | 0 | 0 | 98 | 2 / 26 / 2 | **18/30** | 1 / 1 / 1 / 3 / 0 |

→ **끼임 0 · 터널링 0 · NaN 0** · `N08 · R21 · S11 · R19 · L27` 전부 120런 안에서 발동 · 보스 HP 60/100/140 순환 30런 중 18런에서 약점 피격 확인.

### 4-2. Playwright `pw_v20.py` — **54/54 통과** (390×844@2x · 390×712)

- 전 화면 순회(타이틀 → 지도 → 전투 → 클리어 → 카드 선택 → 상점 → 이벤트 → 보스 → 다음 Phase): 콘솔 error **0** · 페이지 에러 **0** · 요청 47개 전부 **200 OK** (아트 23 + 배경 4 + 메뉴 5 + JS/HTML)
- 장면(타이틀·지도·상점·이벤트·클리어) 클리핑 0 · 가로 넘침 0 (두 해상도)
- `bgRebuilds` **플레이 중 0** · `MAX_DPR 1.5` · `imageSmoothingEnabled=false` · `perfHud` 기본 OFF
- 지도: 노드 12 · 선택지 2 · 상점/이벤트 최소 1회(실제 경로 확인) · 연결선 캔버스 렌더
- 상점: 슬롯 4 · 카드 구매(재화 차감 · 이펙트 +1) · 리롤(비용 3→5)
- 이벤트: 선택지 2~3 · 선택 → 결과 문구 · 계속 → 지도
- 보스: `gameIndex 4` · 뷰 크롭 y0 65 · HP 60→30(약점 직접 타격 3회) · BOSS CLEAR → 다음 Phase
- 클리어: 도넛 그래프 렌더(픽셀 300+) · 6칸 스탯 · 카드 정확히 3장

### 4-3. bench D (전체 ON) 30초 · 390×844 (Chromium headless · dpr 1.5)

- 표본 **1,801** · 평균 rAF **60Hz** · interval p95 16.7ms
- **R(렌더) p95 0.3ms · max 0.4ms** · P(물리) max 0.3ms · U(DOM HUD) max 0.2ms · >20ms 스파이크 0건

### 4-4. 필수 스크린샷 6장 (`tmp/starfall-v20/`) — 자체 검수 완료

| 파일 | 내용 |
|---|---|
| `01-title.png` | 타이틀 (s_title.jpg · 최고 기록·소리 상단 바 · PLAY 16-bit 골드 버튼 · 이어하기/기록) |
| `02-phase-map.png` | Phase 1 경로 지도 (1구간 클리어 후: 클리어 ✓·선택 가능 2노드 점등·하단 선택 카드) |
| `03-gameplay-stage2.png` | Phase 2 일반전 (bg_stage2 + art_ball 꼬리 + 회전 플리퍼 + Lv.2 시설 PNG + 6칩 + COMBO/점수 팝업 + ACTIVE CHALLENGE 2건) |
| `04-shop-event.png` (+`04b-event.png`, `04c-event-result.png`) | 상점 4슬롯(카드 미니루프·공 회복·시설 강화·리롤) / 이벤트(별꽃의 샘 일러스트 + 선택지 3) / 이벤트 결과 |
| `05-boss-battle.png` | 6구간 보스전 (bg_boss · HP 20/60 바 · 약점 펄스 링 · VFX 폭발 · HP 표시) |
| `06-clear-reward.png` (+`06a-stage-clear.png`) | 이펙트 3택1(HD 미니루프 · 등급 프레임) / 클리어 화면(도넛 점수 구성 · 6칸 스탯) |

- 검수 중 수정: 타이틀 버튼 사이 배경 잔재(버튼 폭 확장) · 지도 노드 겹침(46px·간격 59) · 패널 반투명 고스트(불투명 패널 + 마스크 3종) · 390×712 하단 크롭 대응(모든 조작 요소 y≤724 world) · 이벤트 선택지 트레이 배경 · 보스 약점 마커 이중 표기 제거 · 상점 상단 크롭(HUD 고스트) · `bg_boss.png` 하단 충전색 보정

---

## 5. 배포 · GitHub

- `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400 --file mini-apps/pinball-roguelike/index.html` → **updated** · 46파일 업로드 · 제목 `STARFALL GARDEN v2.0`
  - 경고 2건: ① 삭제한 구 13파일(`sf_*.png`·`starfallSprites.js`·`starfallBotanical.js`) 미포함(의도) ② `navigator.clipboard`(bench 결과 복사 버튼 · v1.9.0 부터 존재) — 게임 동작 무관
- `mini-app pull` → `pulled_index.html` md5 `eaba12b4c164917fa9348519c8110477` = 로컬 `index.html` **일치**
- GitHub `repos/mini-app-lab` `origin/main` 푸시 **완료**: 커밋 `338a021` (v2.0 코드·아트·테스트·리포트) — `prototypes/pinball-roguelike-v1/` 동기화 + `prototypes/pinball-roguelike-v1-tests/` 신규 5파일(`pw_v20.py` · `sim120_v2.py` · `test_flow.js` · `results_pw_v20.json` · `sim120_v2_result.json`) + `reviews/pinball-roguelike-v2-0-report.md` · **`prototypes/pinball-roguelike/phase1/` diff 0줄**
