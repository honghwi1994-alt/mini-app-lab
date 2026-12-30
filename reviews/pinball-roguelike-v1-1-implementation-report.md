# 핀볼 로그라이크 v1.1 (물리·콤보·HUD) 구현 보고서

- 작성일: 2026-12-30
- 대상: `prototypes/pinball-roguelike-v1/` → 라이브 미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400` (`mini-apps/pinball-roguelike/`)
- 기준 문서: `reviews/pinball-roguelike-v1-combo-score-hud-spec.md`, `prototypes/pinball-roguelike-v1/BACKLOG.md`, `reviews/pinball-roguelike-v1-gpt-review.md`
- 사용자 조향 반영: **하단 고정 `CURRENT COMBO` 표시 제거 — 하단 HUD에는 `ACTIVE CHALLENGE`만. 콤보는 충돌 순간 대형 팝업으로만 표시** (콤보 계산 규칙·점수·효과 조건·다른 HUD 배치는 변경 없음)

## 1. 커밋 · 배포

| 항목 | 값 |
|---|---|
| 커밋 #1 (1단계 물리) | `270906ed08dec46faf726c3c90eb8b1de724f80e` — `feat(pinball-v1.1): central drain gap, outlanes/inlanes, active flip gate, one-way lane, touch zones` |
| 커밋 #2 (2~6단계 + 문서·테스트) | 이 보고서가 포함된 커밋 — `feat(pinball-v1.1): combo popups, score sources, ACTIVE CHALLENGE HUD, target dots` |
| 배포 | `mini-app update 0c654c5f-… --file mini-apps/pinball-roguelike/index.html` → `ok: updated` (페이지 + 동반 JS 9개: collision·effects·game·main·physics·render·rewards·synergy·ui). `BACKLOG.md`·`README.md`는 형식 제한으로 미포함(페이지가 참조하지 않음) |
| 배포 페이지 해시 | `sha256 6c6eb8a0401c9691af81e36db5ee364754c407454777ac7c940bb5a9eb3623a7` — `mini-app pull` 재수거 파일과 로컬 `index.html`·저장소 파일 3자 일치 |
| 배포 전 페이지 해시 | `8dac5f775edcc7adc650101b8fadf4ad608981e512ec002e30a7415a424d5c5a` (v1) |

## 2. 변경 파일 목록 (v1 → v1.1)

| 파일 | 변경 내용 |
|---|---|
| `physics.js` | `FLIP_DEFS` 피벗 93/265, 아웃레인/인레인 레일 6개 선분 교체, 원웨이 게이트(`table.gate`, `openLaneGate/isLaneGateOpen/updateLaneGate`), 플리퍼 `rising` 및 이벤트 `up/rising/active`, `measureMaxOverlap` 게이트 반영 |
| `collision.js` | 점수 거래(tx) 스택으로 `baseScore/effectBonus/synergyBonus` 집계·단일 팝업(`kind:'hit'`), 콤보(공별 독립) `registerComboHit/resetComboForBall/getDisplayCombo`, 보스 HP 팝업을 약점 아래로 분리(`kind:'bossDamage'`), 정보 팝업(`kind:'info'`), 배너 중복 방지 `pushBanner`, `gate` 플래시 |
| `effects.js` | 정지 플리퍼 카운트 차단(`hit.active !== true`), `EFFECT ACTIVATED`/`SYNERGY` 배너(kicker), `getChallengeHud()`(ACTIVE CHALLENGE), `getNextTargets()`(다음 목표 오브젝트), `getStatus()` 활성 상태 우선 |
| `synergy.js` | 시너지 점수를 현재 거래의 `synergyBonus`로 합산(별도 팝업 제거), `SYNERGY` 배너 |
| `game.js` | `combo/comboLastBallId/scoreSrc/runScoreSrc/bannerSeen` 상태 추가·스테이지 초기화, `finishStage` 결과에 `scoreSrc`, `spawnPrimary`에서 게이트 개방 |
| `render.js` | 대형 `COMBO ×N` + 작은 총점 + `✦`/`✧` 표식 팝업(펀치 스케일), ×5/×7 파티클·링, 팝업 대체·오프셋·경계 보정·최대 6개, 보스 HP 팝업 아래 방향, 아웃레인/인레인/게이트 렌더, 다음 목표 빨간 점(`•`) |
| `ui.js` | 하단 `ACTIVE CHALLENGE` 카드 갱신(순서 점등·시간·게이지), 배너 큐 우선순위(보스>시너지>효과)·중복 방지·kicker 렌더, 결과/요약 점수 구성 내역 |
| `main.js` | 화면 좌/우 절반 터치 = 플리퍼(멀티터치), 발사 버튼 분리, `pointerup/pointercancel/lostpointercapture/pointerleave/blur/visibilitychange/phase 전환` 입력 해제, 콤보 마일스톤 효과음 |
| `index.html` | 좌우 버튼 제거·터치 가이드+발사 버튼만, 하단 `ACTIVE CHALLENGE` 카드 마크업/CSS, 배너 kicker CSS, 시작 화면 안내 갱신(**`CURRENT COMBO` 요소 없음**) |
| `README.md`, `BACKLOG.md` | v1.1 내용 반영, 완료/남은 항목 정리 |
| `prototypes/pinball-roguelike-v1-tests/` | v1.1 자동 테스트 하네스(저장소 보관용: `load.js`, `test_stage1.js`, `test_v11_logic.js`, `pw_v11.py`) — 미니앱 폴더 밖이라 배포에 포함되지 않음 |

## 3. 물리 구조 변경 (1단계)

| 항목 | v1 | v1.1 |
|---|---|---|
| 플리퍼 피벗 | x=116 / 242 | **x=93 / 265** (x=179 중심 대칭) |
| rest 끝단 캡슐 표면 간격 | **−13.6px(겹침)** | **+32.39px** (목표 26~38px, 공 지름 20) |
| rest 끝단 좌표 | (177.8, 632.9)/(180.2, 632.9) | (154.81, 632.86)/(203.19, 632.86) |
| `FLIP_LEN`/`FLIP_R`/rest/active | 70 / 8 / 28°·152° / −30°·210° | 동일 (밸런스·타격감 유지) |
| 아웃레인 | 없음 | 왼쪽 외벽(14)–레일(44, y500–650) / 오른쪽 분리벽(344)–레일(314, y500–650) → 바닥 드레인 |
| 인레인 | 구 guide(58,470)-(108,580) | 입구 가이드 (74,490)-(86,536) + 바닥 레일 (46,556)-(98,590) 및 좌우 대칭 → 플리퍼 베이스로 복귀 |
| 플리퍼 이벤트 | `{side, power, …}` | `+ up, rising, active` 추가. 물리 반발은 그대로, `active = f.up`인 타격만 N03·S11·R19·L27 순서 카운트에 인정 (`rising`은 상승 중 판정 기록) |
| 발사 레인 | 상단 열림(역진입 가능) | 원웨이 게이트 `table.gate` (344,300)-(386,288) 경사 선분. 열림 = 충돌체 아님. 새 기본 공 스폰 시 `openLaneGate()`, 레인 공이 y<280(또는 분리벽 왼쪽)으로 나가면 자동 폐쇄, 역진입 공은 필드로 되튕김 |
| 조작 UI | 하단 `LEFT` / `발사` / `RIGHT` 큰 버튼 + 캔버스 절반 탭 | **화면 좌/우 절반 어디든 터치 = 해당 플리퍼**(멀티터치, HUD는 `pointer-events:none`으로 통과) + **별도 발사 버튼**만 유지. 하단 카드(57px)+조작부(66px)로 표 축소 최소화 (390×844에서 viewScale 0.954 → 0.864) |

검증 실측(자동, Node):
- 중앙 직진 드레인 x=179/176/182 → 플리퍼 접촉 0회로 드레인.
- 세이브: x=170(좌)/188(우) 공이 y≥606에서 플리퍼 작동 → `active` 이벤트 발생, vy 최저 −830 → 위로 튕겨 45스텝(0.75s) 이상 생존.
- 아웃레인: x=28/26/330/332 → 플리퍼 접촉 0, x 20~46 / 312~344 구간으로 드레인.
- 인레인: x=62/68/296/290(y=484) → 인레인 바닥 레일을 타고 플리퍼 접촉(3회) 후 플리퍼 작동 시 위로 발사(minVy −873).
- 정지 플리퍼: 물리 `flipper` 이벤트는 나지만 N03/S11/R19/L27 각각 seq 0 유지, 작동(up=true) 타격은 seq 1로 진행. N03 L(작동)→R(정지)=미완성→R(작동)=완성, S11은 정지 R을 끼우면 발동 안 함.
- 게이트: 발사(1150) → 스텝 22 폐쇄, 스텝 37 필드 진입(x<344), 이후 레인 내부 재진입 0스텝, 게이트 `open/close` 플래시 확인. 닫힌 게이트 위(x=365,y=220)에서 아래로 재진입 시도 → 레인 진입 false, 필드(x≈167)로 드레인. 기본 공 드레인 후 재스폰 → 게이트 재개방 → 2차 발사도 필드 진입·폐쇄 확인.

## 4. 콤보 · 점수 출처 (2단계)

### 콤보 (`COMBO`, `RALLY` 미사용)
- 범퍼·타깃(보스 약점 포함)·슬링샷의 **실제 물리 충돌만** +1. 벽·플리퍼·가상 충돌·센서는 증가 없음.
- **공별 독립**(`run.combo[ballId]`). 해당 공이 플리퍼에 접촉(`flipper` 이벤트)하면 그 공만 초기화, 드레인 시 그 공 체인 종료. `comboLastBallId` = 최근 유효 충돌 공, 표시값 `getDisplayCombo()` = 최근 공 체인 → 없으면 남은 공 중 최고 → 없으면 0(내부 규칙·테스트 대상, **하단 고정 표시는 없음**).
- 중복 방지: 엔진 `beginContact` 재무장(0.12s)에 따름 — 범퍼에 붙어 지속 접촉 40스텝에도 1회만.
- 마일스톤: ×5, ×7에서 확대(×1.18~1.4 추가)·파티클(15/24개)·링·전용 효과음(`combo`).

### 점수 출처 귀속 규칙 (문서화)
- `baseScore` = 오브젝트 기본 점수 × **시설 강화 배수**(강화 범퍼/타깃 부스터 ×1.3, 영구 강화이므로 기본 귀속) + **단계 규칙 보너스**(정예 장갑 파괴 +600, 정예 순차 +400/+1,000).
- `effectBonus` = N01(+40%)·R19(+30%)·R21 타깃 3배·L26(×1.5) 배수분, S17 현상금 +1,200, N03 대기 +500, N05 즉시 +500, R21 즉시 +2,500.
- `synergyBonus` = 시너지 6종 점수(N01+S13 배수분, N03+R19 +300, S11+R19 +1,000, S17+R21 +1,000, R19+L27 +200).
- 합산 `total = base + effect + synergy` = v1과 동일한 총점(예: N01 버프 범퍼 210 = 150+60, R19+N01+S13 382 = 150+123+109). `run.scoreSrc`(게임별)·`run.runScoreSrc`(런) 항상 `run.score`와 일치(자동 플레이 3판 전 스텝 검증).
- **충돌 1회 = 팝업 1개**: `txBegin → addScore… → txEnd`에서 `kind:'hit'` 팝업 1개만 생성. 원형 표시: 기본만 흰 `+N`, 이펙트 금 `+N ✦`, 시너지 보라 `+N ✧`, 둘 다 `+N ✦ ✧`. 가상 충돌은 별도 거래로 각자 1개(콤보 0). 장갑 해제/순차 단계 같은 안내는 `kind:'info'`(점수 팝업 아님).
- 보스전: 총점·콤보 팝업은 약점 위 고정 좌표(y=110)에서 위로, `-10 HP`(+가상 `-2 HP (가상)`)는 약점 아래(y=192)에서 아래로 이동 — 실제 재현 좌표 간격 82px, 바운딩 박스 겹침 false. 보스 HP 바는 상단 HUD 유지.
- 결과 화면에 게임별 `기본 점수 / ✦ 이펙트 보너스 / ✧ 시너지 보너스` 내역, 런 요약에 런 전체 내역 표시.

## 5. HUD · 시각 정리 (3~6단계)

### 3영역 분리 (390×844 실측)
- 상단 `#hud` 0–107px: 스테이지·남은 공·목표 게이지·점수·**보스 HP 바**·효과 칩(2개 이하).
- 중앙 `#stage` 107–715px(캔버스 609px, viewScale 0.8636): 테이블·공·플리퍼·범퍼/타깃/슬링샷·**다음 목표 빨간 점(•)**·팝업.
- 하단 `#bottomHud` 715–778px(카드 370×57): **`ACTIVE CHALLENGE`만**. `#controls` 778–844px: 터치 가이드 + 발사 버튼(92×54).
- DOM 겹침 0(`overlaps: []`), 가로 넘침 0, 하단 카드 위를 터치해도 좌/우 플리퍼 작동(터치 통과 확인).

### ACTIVE CHALLENGE
- 보유 효과 도전 조건 중 "지금 진행 중이거나 달성에 가장 가까운" 1개를 노출(점수 = 활성/대기 + 진행 비율 + 시간 압박; 쿨다운 중이라도 살아 있는 발동 효과가 있으면 그 상태를 우선 표시).
- 표시: 조건명·ID, 진행/목표(`2 / 3 HIT`, `1 / 3 TARGET`, `2 / 3 FLIP`, `0 / 2 HIT`…), 남은 시간(`2.4s`, 시간 기반만), 진행 게이지(진행 비율 또는 남은 시간), 순서형은 `L → R → L`·`1 → 2 → 3` 칩 점등(완료=노랑, 다음=파랑 테두리), 짧은 안내 문구.
- 12종 조건 모두 구현(N01·N03·N05·N08·S11·S13·S17·R19·R20·R21·L26·L27). 예: R21 1타 후 `잭팟 릴레이 R21 | 1 / 3 TARGET | 7.7s | 1→2→3 (1 점등, 2 다음) | 다음 차례: 타깃 2`, 게이지 33%.

### CURRENT COMBO 고정 표시 제거 (조향 지시)
- v1.1 UI 명세의 하단 `CURRENT COMBO` 카드/숫자를 **넣지 않았다**. DOM에 `CURRENT COMBO` 문구·`#comboVal` 요소 없음(Playwright 검사 `no_current_combo: true`).
- 일반 콤보 수치는 하단에 상시 표시하지 않으며, 도전 조건 자체가 횟수를 요구하는 경우(N01·N05 등)만 `ACTIVE CHALLENGE` 안에 `2 / 4 HIT` + 남은 시간으로 표시한다.

### 다음 목표 빨간 점(•)
- 현재 `ACTIVE CHALLENGE`의 다음 대상 오브젝트 바로 아래(r+9)에 작은 빨간 점(지름 ~6px, 약한 맥동). 시설 강화(금빛 점선 테두리)·정예 장갑(청록 방패/균열)·현상금(노란 마름모)과 표식 언어 분리. 미래 궤적 예측 없음.
- 규칙: N01 범퍼 전체 / N03·R19·L27 순서 완료 후 타깃 전체 / N08 아직 안 친 타깃 / S13·R20 아직 안 친 범퍼→달성 후 범퍼 전체 / S17 2타째·현상금 타깃 / R21 다음 번호 타깃 / L26 남은 범퍼·타깃 / N05·S11·L27 순서 중 없음. 효과 목표가 없으면 **정예전 순차 타깃 규칙**의 다음 번호 타깃. 보스 약점은 점 대상에서 제외(약점 표시가 이미 있음).

### 이펙트·시너지 발동 연출
- 점수 보너스는 총점 옆 `✦`/`✧` 표식만. 실제 발동 순간에만 `EFFECT ACTIVATED / 효과명`, `SYNERGY / 시너지명` 배너(2줄 kicker) — 보스 타격 배너와 함께 우선순위(보스>시너지>효과)로 한 건씩, 같은 배너 0.3~0.6s 중복 차단, 큐 최대 3.

## 6. 테스트 결과 — 자동(Node) vs 브라우저(Playwright) 구분

### 6.1 자동 테스트 (Node v22.14.0, DOM 없음) — 171/171 통과
| 스위트 | 경로 | 결과 |
|---|---|---|
| v1.1 1단계 물리 (`test_stage1.js`) | `tmp/pinball-v1.1/test_stage1.js` (저장소 `prototypes/pinball-roguelike-v1-tests/`) | **59 / 59 PASS** — 갭 32.39px·대칭, 중앙 드레인 3점, 좌우 세이브, 아웃레인 4·인레인 4·인레인 후 작동 플립 발사, 정지 플리퍼 4효과 + N03/S11 흐름, 게이트 발사/차단/재개방, 기존 물리 회귀 9항목 불변식 |
| v1.1 2~6단계 로직 (`test_v11_logic.js`) | 〃 | **54 / 54 PASS** — 콤보 8항목(증가 순서·벽 유지·플리퍼 초기화·드레인 종료·멀티볼 독립/표시·가상 제외·중복 0·×5/×7), 점수 출처(기본/이펙트/시너지만/둘 다/N05/S17/보스 분리/엘리트 장갑·순차/결과 데이터), ACTIVE CHALLENGE 8항목, 빨간 점 8항목, 발동 배너 4항목, 자동 플레이 불변식(`score == base+effect+synergy` 위반 0, hit 팝업 합=총점 위반 0, 실충돌 combo>0·가상 combo=0 위반 0) |
| 기존 3게임 로직 회귀 (`test_logic.js`) | `tmp/pinball-3game/test_logic.js` (v1 하네스 그대로) | **58 / 58 PASS** — 효과 12종·시너지 6종 점수 델타가 v1과 동일(210/800/650/800/1500/300·195/195/600/3400/675/450, 시너지 798/1350/690/1300/3100/650), 확률 분포, 가상 연쇄 차단, 멀티볼 독립 드레인 |

기존 물리 회귀 세부(원본 `tmp/pinball-physics-lab/physics_test.js` 재실행, 불변식만 판정): basicDrop 유한·관통 0·이탈 0, 범퍼 해석 반사 각도오차 <0.01°, 플리퍼 끝>중간>안쪽, 고속 CCD `substeps 16→ tunnels 0·관통 0`, 공-공 −304/+304, 속도 클램프 2200, 스털 넛지(평평한 테스트 발판에서 1.5s 뒤 발동). 지오메트리 변경으로 수치 일부는 달라짐(예: 중앙 갭으로 멀티볼 10초 테스트의 공이 드레인).

### 6.2 브라우저 테스트 (Playwright Chromium, 390×844, `has_touch`, CDP 터치) — 통과
스크립트 `tmp/pinball-v1.1/pw_v11.py`, 원시 결과 `tmp/pinball-v1.1/pw_report.json`
- 콘솔/페이지 에러 **0** (`logs: []`, `errs: []`).
- 레이아웃: 상·하 영역 겹침 0, `bodyOverflowX false`, 시작/결과/요약 스크롤 정상.
- 터치: 좌+우 동시 터치 멀티터치 → 둘 다 up, 터치 종료 → 해제, 하단 HUD 카드 위 터치도 플리퍼 통과, `pointercancel`·`blur`로 즉시 해제(고착 0), 발사 버튼 누르는 동안 플리퍼 미작동.
- 발사 → 게이트 폐쇄(`gate:false`) → 필드 진입, Game 1 스크린샷에서 아웃레인/인레인 레일·터치 가이드·ACTIVE CHALLENGE 카드 확인.
- 콤보: 4연속 범퍼 적중 중 renderer 팝업 `combo 4→…`(스크린샷 `03-combo-x04.png`는 ×04 순간), 하단 HUD에 CURRENT COMBO 고정 숫자 없음.
- 빨간 점: R21 획득 직후 타깃 1(인덱스 0)에 점 → 타깃 1 적중 후 타깃 2(인덱스 1)로 이동, HUD `1 / 3 TARGET · 7.7s · 1→2→3(1 점등) · 게이지 33%`.
- 멀티볼: 공 3개, 공별 콤보 분리(`{1:9, 3:1}` → 추가 공 적중 후 `{1:9, 2:1, 3:1}`, 표시값 1=최근 공), 팝업 다중 표시.
- EFFECT ACTIVATED 배너(`EFFECT ACTIVATED 범퍼 리듬`) 표시.
- 정예전: 장갑 범퍼 1타 `armor [1,0,0]`(균열) → 2타 `armor [0,0,0]`(파괴·재장갑), 2타 후 점수 990 = 1타 195(150×1.3 강화 범퍼) + 2타 795(195+600).
- 보스전: 보스 HP 바 상단 HUD 안(`inHud true`), 직접 타격 후 `bossHp 90`, 히트 팝업 박스 y 72–140 / HP 팝업 박스 y 181–203 → **겹침 false**.
- 결과 화면 `점수 구성`(기본 3,225 / ✦ +60 / ✧ +0) 표시.

## 7. 기존 기능 영향

- 효과 12종·시너지 6종·보상 구조(일반 55/30/13/2, 정예 80/20, 시설 2종)·게임 진행(G1 10k → G2 20k → G3 HP 100)·점수표·쿨다운: **변경 없음** (기존 58체크 회귀 PASS, 점수 델타 동일).
- 플리퍼 물리(길이·각도·각속도·반발·파워)·범퍼·타깃·슬링샷 물리·접촉 재무장·센서·가상 연쇄 깊이 1: **변경 없음**.
- 변경된 체감: ① 중앙으로 공이 빠질 수 있게 되고(세이브는 플리퍼 작동으로) ② 아웃레인 드레인이 생기며 ③ 정지 플리퍼에 부딪힌 것은 순서 도전 카운트에 안 들어가고 ④ 발사 후 레인 재진입이 막히고 ⑤ 점수 팝업이 충돌당 1개로 정리됐다.
- 자동 플레이(봇) 3판: G1·G2는 클리어, 보스전은 3판 모두 실패(60~96초). v1에서는 겹친 플리퍼가 중앙 드레인을 막아 봇이 거의 죽지 않았으나 이제 드레인이 뚫려 봇이 자주 잃는다. 보스 밸런스 수치는 지시대로 건드리지 않았고, 사람 조작 기준 재확인이 필요하다.

## 8. 미해결 문제 / 남은 검증

- **iOS 실기 Pickle WebView**: 위 브라우저 검증은 Chromium 헤드리스(390×844)만이다. 실기 미검증.
- 보스전 길이·약점 직접 타격 빈도(봇 기준 3~4분, 사람 기준 미측정) — 밸런스 후속.
- 효과 칩이 3개 이상(테스트에서 인위적으로 4개 보유)일 때 상단 칩 줄 오른쪽이 잘림 — 정상 진행은 최대 2개라 문제없음.
- 와이드 플리퍼 시설(갭 축소 연계)은 시설 2종 고정이라 미구현.
- 멀티볼에서 서로 다른 공이 동시에 다른 오브젝트에 맞을 때 팝업이 근접하면 위로 오프셋하는 수준(완전 비겹침 보장은 아님) — 실제 플레이 확인 필요.

## 9. iOS WebView 추가 검증 항목 (실기에서 확인할 것)

1. 화면 좌/우 절반 멀티터치(양손 엄지)에서 양쪽 플리퍼 동시 상승·개별 해제, 하단 카드·상단 칩 위 터치 통과.
2. 전화 수신/앱 전환/홈 인디케이터 스와이프 후 복귀 시 플리퍼·발사 버튼 입력 고착 없음(pointercancel/lostpointercapture/visibilitychange).
3. 발사 버튼 길게 눌러 충전 후 발사·게이트 폐쇄·재발사(다음 공) 동작.
4. `✦`(U+2726)·`✧`(U+2727) 글리프가 iOS 시스템 폰트로 표시되는지(누락 시 대체 필요).
5. Safari/WebView에서 `ctx.measureText`/`strokeText` 기반 팝업·펀치 애니메이션 프레임(60fps 유지), `overscroll`/스크롤 멈춤 없음.
6. Web Audio: 콤보 마일스톤·발동·시너지 효과음이 첫 터치 후 재생되는지(무음 모드 포함).

## 10. 핵심 스크린샷 (`tmp/pinball-v1.1/`, 390×844, dpr 2)

| 파일 | 내용 |
|---|---|
| `01-start.png` | 시작 화면(좌우 절반 터치·COMBO·ACTIVE CHALLENGE·빨간 점 안내) |
| `02-game1-playing.png` | Game 1 플레이 — 아웃레인/인레인 레일, 하단 ACTIVE CHALLENGE(보유 효과 없음), 터치 가이드+발사 버튼 |
| `03-combo-x04.png` | **대형 `COMBO ×04` 팝업 + 작은 `+150`** (하단에 CURRENT COMBO 고정 숫자 없음) |
| `04a-target-dot-1.png` / `04-target-dot.png` | **목표 빨간 점(•)** 타깃 1 → 타깃 2 이동, `ACTIVE CHALLENGE 1/3 TARGET · 7.7s · 1→2→3` |
| `05-elite-armor-break.png` / `05b-elite-armor-destroy.png` | 정예 장갑 범퍼 방패/균열, 빨간 점, `장갑 해제!` |
| `06-boss-hit.png` | 보스전 — 위 `COMBO ×01 +300` / 아래 `-10 HP` 분리, 보스 HP 바 상단 |
| `07-multiball.png` | 멀티볼 3공, 공별 콤보 팝업 |
| `08-effect-activated.png` | `EFFECT ACTIVATED · 범퍼 리듬` 배너 + `+210 ✦` |
| `09-result-score-src.png` / `10-boss-result.png` / `11-summary.png` | 결과 점수 구성(기본/✦/✧) · 보스 결과 · 런 요약 |
| `pw_report.json`, `results_stage1.json`, `results_v11_logic.json` | 브라우저/자동 테스트 원시 결과 |
