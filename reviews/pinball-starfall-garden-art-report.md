# 핀볼 로그라이크 STARFALL GARDEN 아트 풀세트 (v1.6.x art pass) — 구현·검증 리포트

작성일: 2026-12-31
대상: `prototypes/pinball-roguelike-v1/` (미니앱 `0c654c5f-6796-46e3-89fc-91e4f32a9400`, 로컬 `mini-apps/pinball-roguelike/`)
기준 코드: `861a932`(perf HUD 기본 OFF · glyph 예열) · 참고 시안 `downloads/starfall-refs/ref1~ref8.png` · 사용자 제공 `MINI_LOOP_SPECS` / `starfallBotanical.js` 원문
`prototypes/pinball-roguelike/phase1/` 무수정 · `store-draft` 무수정 · **Playwright 스크린샷 촬영·저장 0장**(DOM·수치·픽셀 버퍼만)
무수정 고정: `physics.js` · `collision.js` · `effects.js` · `synergy.js` · `rewards.js` · `game.js` · `bench.js` · `main.js` (git diff 0줄)

> 버전 문자열은 `v1.6.0` 유지(기존 v1.6.0 회귀 테스트의 title/meta/ovVer 기대값 보존). 화면·즉시 반영 항목은 v1.6.x 아트 패스다.

---

## 결론

| 검증 | 결과 |
|---|---|
| Node 회귀 (v1.2·v1.3·v1.5.1·v1.5.2·v1.6.0·3게임·stage1·v11logic) | **486 checks / 0 fail** (기존 8개 파일 전부 그대로 green) |
| Node 신규 `test_v170.js` (아트 4파트) | **25 checks / 0 fail** |
| Playwright 신규 `pw_v170.py` (390×844 · 390×712) | **46 assertions / 0 fail** · 콘솔 error **0** · 페이지 error **0** · 가로 넘침 **0** · 스크린샷 **0장** |
| starfallBotanical 3스테이지 픽셀 침범 | 플레이 영역(아치 레일·벽·발사 레인) 안 **0 px** · 가시 crop(14..386 × 34..800) 밖 **0 px** · 벽 표면에서 최소 **2.16 pc 세계픽셀** 바깥 |
| `bgCanvas` 재구축 | 플레이 중 **0회** · GAME 1→2 **+1** · GAME 2→3 **+1** (스테이지마다 정확히 1회) · 부팅 후 2회(초기 크기 확정) |
| VFX | 6종 × F1~F5 전부 베이킹 · bench **C(이펙트 OFF) 4초: R.vfx 최대 0 · 파티클 0 · 링 0 · 팝업 0** · bench **D 30초: VFX 관측 110/600 폴, 최대 동시 9개** · **`D` 30초 프로파일 R max 0.8ms** (P max 0.5 · U max 0.3 · 표본 1,801 · 평균 60.0 rAF/s · 16.8ms 초과 0) |
| minicards B안 | 17종 p=0.62 **전부 고유 픽셀 버퍼(17/17)** · 시점별 해시 **≥5단계** · 1프레임 픽셀 **최소 5,104px**(128×40 정수 2배) · S16 `AUTO` · N08/S14 진행률 핍 |
| 카드 라벨 | 17종 카드 **33/33 `lineCount === 1`** (트리거 16 + 이펙트 17 · 폭 38px) · 카드 미니 캔버스 슬롯 **92×72 CSS / 138×108 백킹** |
| `#perfHud` / dpr | 기본 **OFF**(`display:none`) · `MAX_DPR 1.5` · `renderer.view.dpr 1.5` · 캔버스 픽셀 = CSS×1.5 (390×844 `585×1001`, 390×712 `585×803`) |
| 배포 | `mini-app update` → `updated`(페이지 + 13 .js) · `mini-app pull` `index.html` md5 `2e8289d558eee0de3ad1f1b1ea900840` 일치 |
| GitHub | `origin/main` push · **`5668bfe1e9cd78d0b8ebb8bbff1085e3bf79aa27`** (`861a932..5668bfe`) |

---

## 1. 구현 요약 (4파트)

### Part 1. `starfallBotanical.js` 신규 + 3스테이지 각성 배경 — ✅
- 전역 `window.StarfallBotanical`(IIFE · 기존 앱 규칙 · ES module 아님). `<script>` 순서: `starfallBotanical.js → starfallSprites.js → render.js → minicards.js → ui.js → main.js → bench.js`.
- 팔레트 `PALETTE_LIVING`(에메랄드·민트 덩굴, 반개화 흰 달꽃, 만개 금빛 별꽃, 이슬 `#A8FFF0`) / `PALETTE_DORMANT`(마른 올리브·닫힌 봉오리). 픽셀맵 4종: `BUD_S1_CLOSED` 9×10 · `FLOWER_S2_HALF` 15×13 · `FLOWER_S3_FULL` 19×19 · `LEAF_L` 11×7(우향 `flipX`).
- `bakeSprite()` 오프스크린 1회 캐시 · `stampSprite()` 정수 그리드 · `samplePolyline()`(정수 브레젠험, 대각 1칸) · `drawPixelVine()`(3패스: 외곽선 → 본체 → 좌상단 하이라이트) · `drawPixelSpark()`.
- **좌표**: 200×400 도트 그리드(scale 2 → 400×800 월드). 모든 장식은 **상단 아치 레일(타원 200,190 · rx186 · ry150) 바깥(위쪽) 코너 여백**에만 배치. 시각 crop(VIEW_CROP 14..386 × 34..800) 밖으로 나가지 않는다(발사 레인은 아치 안쪽이라 여백 없음 → 레인 바깥은 crop 밖, 그래서 레인·플레이 필드 침범 0).
  - 검증(충실한 픽셀 마스크: `fillRect` 월드 사각형 + 스프라이트 **불투명 픽셀만** `drawImage` 변환): 3스테이지 모두 `insidePlay 0`, `crop 밖 0`, 벽 표면 최소 거리 `2.36 / 2.16 / 2.24` 월드 px (테스트 기준 ≥2px, 공 몸통은 벽 표면에서만 접촉하므로 장식과는 ≥2px 이격).
- `buildStaticLayer(world, stage)` 안에서만 `renderStageBotanical(bgCtx, stage, 2)` **1회** 호출(소스에 호출 지점 1곳 · `buildStaticLayer` 내부).
- **`bgCanvas` 캐시 키 = 기하 서명 + stage(1|2|3)**: `stage = run.gameIndex`. `ensureStaticLayer(world, stage)` 가 `bgSig` 와 `bgStage` 둘 다 비교 → 스테이지 전환 시 1회, resize 시 1회, 플레이 중 0회. `resize()` 의 예열 빌드도 `R.stage` 사용.
- **3스테이지 각성 배경(1회 베이킹)**:
  - Stage 1 잠든 정원: `#0A121D` 남색 방사 그라디언트 + 절제된 별자리 동심원(96·142·190·240) + 황동 레일 3패스(후광→본체→밝은 심) + 마른 덩굴·닫힌 봉오리.
  - Stage 2 깨어나는 정원: 상단 청록 오로라 **픽셀 디더**(4px 체커, 위쪽 밀도↑) + 활성 별자리 점(민트) + 에메랄드 덩굴·잎 + 반개화 흰 달꽃 + 민트 이슬.
  - Stage 3 별빛 정원: 상단 황금 별빛 디더 + 별가루↑ + **발사 레인 은은한 황금빛**(x346..384) + 굵은 덩굴·금빛 별꽃 2개/변 + 흰 달꽃·별가루.
- 배경 요소 수치(테스트): 장식 픽셀 수 s1 1,904 → s2 3,632 → s3 7,000 (스테이지마다 증가).

### Part 2. 오브젝트 Lv.1~3 성장 9종 사전 캐시 스탬프 — ✅ (`starfallSprites.js`)
- 이미지 crop 0 — 전부 픽셀 연산으로 오프스크린 1회 베이킹(`warm()` 62개 캐시).
- **범퍼 별꽃**(56×56 · 중심 28 · 반경 22 고정): 브론즈/골드 링 + 좌상단 하이라이트/우하단 그림자 + 안쪽 홈 + **하단 게이지 아크 5칸**(Lv.1 2칸 / Lv.2 3칸 / Lv.3 5칸) + 받침대. Lv.1 닫힌 청록 봉오리(8각 별꽃) → Lv.2 반개화 8겹꽃 + 골드 5각 별 코어 → Lv.3 이중 겹꽃 + 금빛 끝단 + 비충돌 바깥 반짝임 4곳. 타격 `lit` 변형 별도.
- **타깃 달빛 열매**(34×40 · 기준점 17,18 · 반경 12 고정): 황동 받침대 + 물방울 몸통. Lv.1 닫힌 금빛 씨앗(껍질 세로 문양) → Lv.2 민트/그린 잎 확장 + 꽃잎 개방 + 크림 코어 → Lv.3 빛나는 금빛 별빛 열매 + 십자 반짝임 3곳 + 잎 받침. 번호 1·2·3 은 스프라이트 위에 어두운 1px 그림자 + 크림 글자로 유지.
- **슬링샷 탄성 덩굴**(좌·우 각 74×76 · 충돌 선분 (26,404)-(72,452) / (332,404)-(286,452) 고정): 리벳 3개 박힌 황동 프레임 + 플레이필드 쪽 하이라이트 + 바깥쪽 덩굴(사인 요동) + 레벨별 잎 개수(9/7간격) → Lv.3 꽃·봉오리 2곳 + 타격면 민트/골드 강조선. 좌우 반전은 각각 별도 베이킹.
- **플리퍼 별의 꽃잎**(90×18 · 피벗 9,9 · 길이 70 · 반지름 8 고정): 황금/황동 캡슐 + 꽃잎 각인(중앙 잎줄기·잎맥) + 피벗 리벳. `f.angle` 회전 `drawImage`, `f.len` 변화(70→74)는 비율 스케일 — 히트박스/각도 로직 무변경.
- **별빛 공**(26×26): 금빛 테두리 + 은백색 코어 + 하이라이트. 추가 공(멀티볼)은 민트 식별 링.
- **SAVE! 구제 장치**: 왼쪽 아웃레인 하우징 위 **달빛 초승달**(18×18) — 활성 민트/화이트(맥동 alpha), 사용 후 어두운 회색 소등. 하우징도 황동 테두리·민트 코어로 정리.

### Part 3. VFX 6종 × F1~F5 사전 캐시 렌더러 — ✅
- 시트 crop 0 · 투명 배경 · `shadowBlur` 0 · 그라디언트 0 · 1px 외곽선/점묘 파편/2~3단 명암만.
- 6종: `normal`(44×44: 십자 스파크 → 민트 링+금 점 → 점선 링 → 확산 → 파편), `strong`(60×60: 8각 금 버스트 → 민트/골드 꽃잎 → 골드 링+대각 꽃잎 → 다이아 파편 → 잔광), `bumper`(64×64: 어두운 청록 별 링 → 밝은 민트 별+2중 링 → 금빛 별+3중 링 → 청록 냉각 링 → 작은 별 2개), `combo`(68×68: 상승 금빛 반짝임 → **`×N`** 화이트/골드 문자(카운트별 2~12 사전 베이킹) + 민트 스파크 → 별 링 → 대형 골드 버스트 → 별가루), `trail`(6×6 ×5단계: 골드→민트 점묘 점), `multiball`(92×92: 응축 골드 코어 링 → 3갈래(화이트골드·민트·앰버) 분열 → 짧은 궤적 → 확산 → 소멸).
- `render.js` 통합: `R.vfx` 배열 + `spawnVfx()` — 호출 지점은 전부 `R.sync()` 안(플래시 `bumper`·`target`·`sling`·`bossHit`·`armorBreak/Destroy`·`comboMilestone`·`multiball(Spawn)`·팝업 `hit` combo≥3(×5/×10 중복 제외)). 짧은 수명(0.20~0.50s) + `globalAlpha` 감쇠.
- **별빛 공 궤적**: `R.trails`(sync 에서만 기록)를 따라 공 뒤로 골드→민트 점묘 꼬리. 공 몸통 반경+4 안쪽 점은 그리지 않음(중심 가림 0).
- `bench.js` `C` 는 `renderer.sync` 를 부르지 않는다 → `R.vfx` 가 빈 채로 유지(실측 max 0, 파티클/링/팝업 0). `D` 에서만 재생.
- 보스 타격 붉은 비네트는 그라디언트를 1회 캐시(`gradVignette`) 후 `globalAlpha` 만 변경. `render.js` 내 `createRadialGradient` 는 2곳(둘 다 1회 캐시).

### Part 4. UI 스킨 + 미니루프 B안 — ✅
- **팔레트 통일**: 배경 `#0A121D`, 황동 `#C9A96E`, 골드 `#F3C052`, 민트 `#3FE0C5`, 크림 `#F5EBD6`.
- **4등급 카드 프레임 재정의**: NORMAL 1.5px `#9FB0C0`(민트/실버) · SPECIAL 2px `#3FE0C5`(에메랄드 틴트+뱃지) · RARE 2.5px `#F3C052`(골드 그라데이션+◆ 레어) · LEGEND 3px `#B57CFF`(퍼플 그라데이션+쉬머+**골드 코너 반짝임** `legendCorner`, ★ 레전드). `kbdFocus` 금색 `#F3C052`.
- **세그먼트 게이지 바**: `.barOuter::after`·`.chBarOuter::after` 에 `repeating-linear-gradient` 눈금 오버레이(채움 `scaleX` 와 무관하게 균일). 목표 바 민트→골드, 보스 HP 바 빨간 그라데이션 유지.
- **`#chCard` 상태별 테두리·명암**: `idle`(황동 0.30·opacity .9) / `progress`(민트 테두리+틴트 배경) / `active`(골드 테두리+따뜻한 배경) / `cd`·`spent` = DONE(어둡게·opacity .6/.5). 실측(844): idle `rgba(201,169,110,.3)` · progress `rgba(63,224,197,.6)` · active `rgba(243,192,82,.8)`.
- **`minicards.js` B안 교체**: `MINI_LOOP_SPECS`(사용자 제공, 17종) 그대로 — 64×20 논리 그리드 좌 26px 트리거(`TRIG_BOX 2,3,24,14`) / 중앙 12px 화살표(`⇒` 는 R21 하나) / 우 26px 이펙트(`EFF_BOX 38,3,24,14`). 카드 썸네일 슬롯(92×72 CSS) 안에 **정수 픽셀 배율** `px = floor(min(cw/64, ch/20))` → dpr1.5(138×108)에서 **px=2 (128×40) 가운데 정렬**. 3×5 픽셀 폰트로 `+40%`, `+300`, `6S`, `×1`, `+1`, `30S`, `+1200`, `2500`, `×1.5`, `HP-2`, `AUTO` 등 표기.
  - 17종 고유 픽셀 아이콘: 범퍼 원 3개(N01·S13·R20), 타깃 2개(N02), 플리퍼 L/R(N03·N04·S11·R19·L27), 4·5타 핍/스파크(N05·S14), 장치 3개+시계(N06), 순서 무관 타깃 3+코인+(+pips)(N08), 잭팟 타깃 1→2→3+골드 별(R21), 방패+30S(S14), 초승달 1회(S16·N04), 현상금 +1200(S17), 3볼+30%(R19), 3볼+프리즘 1줄+HP-2(L27), 퍼플 리액터 ×1.5(L26), 좁은 민트 파동(S13) vs 넓은 앰버 폭발(R20).
  - **사용자 미세 수정점**: `S16` 트리거 슬롯은 체크 대신 **`AUTO` 배지**(`showTrigger:false` 유지) · `N08`/`S14` 누적형은 **진행률 핍(`iconPip`)만** 사용(체크 아이콘 소스 0) · 수치는 `effects.js` 기준(N08 `게임이 끝나면 보너스 재화 +1` → `+1`, 타깃 3개 순서 무관 `var order = [1,0,2]`, 트리거에 화살표 없음).
  - **2.1초 타임라인**: `T_TRIG 0.70` · `T_ARROW 1.10` · `T_EFF 1.85` / `LOOP_MS 2100` (0~0.7s 트리거 점등 → 0.7~1.1s 화살표 → 1.1~1.85s 이펙트 발동 → 1.85~2.1s 휴지). 상태 `IDLE 0.7 / PROGRESS·ACTIVE 1 / DONE 0.45` 알파 + 테두리 색(ACTIVE 골드·PROGRESS 민트·DONE 어두움), `canvas[data-state]` 로 주입.
  - 화면 내 `1박자`/`2박자` 문자열 **0건**(소스·DOM).
- `ui.js`: 점수 구성 도넛 색을 새 팔레트로 동기화(기본 황동 `#C9A96E` · 이펙트 골드 `#F3C052` · 시너지 민트 `#3FE0C5`).
- **HUD 널뛰기 방지(2곳 미세 조정, 시각·크기 유지)**: `.hrow { height: 24px }`(⏸ 버튼 유무로 6px 차이 → 재생 중 값으로 고정), 보스 HP 바 `.barOuter` 10px→8px + `box-shadow` 링, 보스 `#objText` 12px→11px/900 — phase·스테이지 전환 때 `#stage` 높이가 1~6px 달라져 `bgCanvas` 가 resize 로 재구축되던 것 제거. 결과: `#hud` 90.47px(전 phase 동일) · `#chCard` 78px 그대로.

---

## 2. 파일 변경 · md5

신규: `prototypes/pinball-roguelike-v1/starfallBotanical.js` · `starfallSprites.js`
수정: `render.js` · `minicards.js` · `ui.js` · `index.html` · `README.md`
테스트: `test_v170.js`(신규) · `pw_v170.py`(신규) · `test_v151.js`/`test_v152.js`/`test_v160.js`(새 팔레트·B안 기대값으로 갱신)

| 파일 | md5 | 비고 |
|---|---|---|
| `starfallBotanical.js` | `241fc913618495e7248e42690d33d7ec` | 신규 |
| `starfallSprites.js` | `b15d320db3c77d27f7e666335fcf41cf` | 신규 |
| `render.js` | `84667fd6580029331d6bcc3d2245191e` | 수정 |
| `minicards.js` | `80e4fca1dc90f767795735941c0b17f5` | 전면 교체(B안) |
| `ui.js` | `a592530ebf56b16b07ba269a3445cfa0` | 수정 |
| `index.html` | `2e8289d558eee0de3ad1f1b1ea900840` | 수정 |
| `README.md` | `844a2e80e87883d722e3ec7ec28ea1f6` | 수정 |
| `physics.js` | `22747a85e1b0f58b2455fbcdbc33b681` | **무수정** |
| `collision.js` | `c0550988e02206325fc9feacec5617c4` | **무수정** |
| `effects.js` | `fba7ac680cf116ea37a70142c22d6bdb` | **무수정** |
| `synergy.js` | `9804c30b3d97fb14cfc1c4fb993dd8be` | **무수정** |
| `rewards.js` | `8a913c9a9e77444320b6c2c7675782c6` | **무수정** |
| `game.js` | `8caae984e5418c50e8134882142e7888` | **무수정** |
| `bench.js` | `205c812862fd83792f24190e7265fa07` | **무수정** |
| `main.js` | `714c394e8f1d452917830261821a5d54` | **무수정** |

---

## 3. 검증 상세

### Node (v22, DOM 모의)
- 기존 8파일: `test_v12_effects` 104 · `test_v13` 75 · `test_v151` 52 · `test_v152` 43 · `test_v160` 42 · `regression_3game` 57 · `regression_stage1` 59 · `regression_v11logic` 54 = **486 / 0 fail**.
  - `test_v151` 15a/15b·14d·2d·6a: 새 팔레트(#3FE0C5/#A8FFF0/#F3C052/#9FB0C0)와 B안 SCENES 구조로 기대값 갱신.
  - `test_v152` 7e/7g: SCENES = `{trig, eff}` 17쌍 고유 함수 · L27 = 공 3 + `prismLine(b,40,15,60,15)` 1줄 + `HP-2` + 4플리퍼.
  - `test_v160` 5b~5l: B안 기대값(2칸 도식·MINI_LOOP_SPECS·S16 AUTO·N08/S14 핍·N08 순서 무관+`+1`·S13/R20·R19/L27·2.1초 타임라인 상수·상태 4종).
- 신규 `test_v170.js` **25 checks**: 1a~1i(botanical: 전역·팔레트·맵·캐시·브레젠험·**침범 0px/크롭 0**·3스테이지 서사·bg 캐시 키 stage·배경 베이킹) · 2a~2h(sprites: 전역·시설 9종 레벨별 픽셀 차이·기준점·**물리 좌표·반경 불변**·VFX 6×5·warm 62개·render 통합·bench C/D) · 3a~3h(팔레트·4등급·게이지·chCard 상태·pixelated·스크립트 순서·시트 노이즈 0·도넛 색).
- (참고) 오래된 파일 `test_v14` 1 fail·`test_v15` 1 fail·`test_v11_logic` 9 fail·`test_stage1` 7 fail 은 작업 전 기준선과 **동일한 기존 실패**(MAX_DPR 1.0 시절 기대값 등) — 신규 실패 0.

### Playwright (`pw_v170.py`, 390×844 · 390×712, `device_scale_factor 2`)

| 항목 | 390×844 | 390×712 |
|---|---:|---:|
| `renderer.view.dpr` / 캔버스 px | `1.5` / `585×1001` (= CSS 390×668 ×1.5) | `1.5` / `585×803` (= CSS 390×536 ×1.5) |
| `#perfHud` | 기본 OFF(display none · text `''`) · 일시정지 토글 ON 시 `… d1.5` | 동일 |
| `ctx.imageSmoothingEnabled` / CSS | `false` / `image-rendering: pixelated` | 동일 |
| 사전 캐시 스프라이트 | `bakeCount 62 · cache 62` · VFX 타입 6 | 동일 |
| HUD 레이아웃 | `#hud 90.47` · `#chCard 78` · 하단 여유 ≥4 · 가로 넘침 0 | 동일 |
| `bgRebuilds` | 부팅 2 → GAME 1 플레이 중 **+0** → GAME 2 **+1** → 플레이 중 +0 → GAME 3 **+1** → 플레이 중 +0 | 동일 |
| VFX 재생 | 타격 직후 `R.vfx > 0`(bumper·normal) · 0.9초 뒤 0 | 동일 |
| 카드 라벨 | 17종 33 라벨 `lineCount 1` · 폭 38px · 미니 캔버스 92×72 / 138×108 | 동일 |
| minicards | 17종 p=0.62 고유 17/17 · 해시 ≥5단계 · 최소 픽셀 5,104 · 상태 3종 버퍼 차이 | 동일 |
| `#chCard` 상태 | idle/progress/active/cd/spent 고유 테두리·명암(실측 색 표) | 동일 |
| bench C 4초 | `R.vfx max 0 · 파티클 0 · 링 0 · 팝업 0` · 표본 241 · 60.3 rAF/s · R max 0.4ms | — |
| **bench D 30초** | **R max 0.8ms (p95 0.4)** · P max 0.5 · U max 0.3 · 표본 1,801 · 60.0 rAF/s · 간격 p50/p95 16.7 · >16.8ms 0건 · **VFX 관측 110폴 / 동시 최대 9** | — |
| 콘솔 error / 페이지 error / 스크린샷 | 0 / 0 / **0장** | 0 / 0 / **0장** |

---

## 4. 배포 · GitHub

- `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400 --file mini-apps/pinball-roguelike/index.html --seen pDGVMX2eWRuOJ_JHk8yqUAHlYCnGzSUMhhkjteBF8h90` → `code: updated` · 페이지 + **13개 .js**(`bench, collision, effects, game, main, minicards, physics, render, rewards, starfallBotanical, starfallSprites, synergy, ui`) 업로드 · 저장 바이트 = 업로드 바이트(서버 검증). 폴더의 md 2개(`README.md`, `BACKLOG.md`)는 형식 제한으로 제외(정상) · 기존 경고 `clipboard_blocked`(bench.js 복사 버튼)는 이전부터 있던 것.
- `mini-app pull … --out tmp/starfall/pulled/index.html` → `index.html` md5 **`2e8289d558eee0de3ad1f1b1ea900840`** = 로컬과 바이트 일치. (pull 은 페이지 1개만 내려받는다 — .js 는 update 결과의 서버 바이트 검증으로 확인.)
- GitHub: `origin/main` **`5668bfe1e9cd78d0b8ebb8bbff1085e3bf79aa27`** (`861a932..5668bfe`, `pinball: STARFALL GARDEN art pass …`). `prototypes/pinball-roguelike-v1/` 동기화 + `prototypes/pinball-roguelike-v1-tests/`(test_v151/v152/v160 갱신, test_v170·pw_v170 신규) + 이 리포트. `phase1/` diff **0줄**, `store-draft` 무수정. (추적 전부터 있던 미추적 결과 JSON 2개 `results_stage1.json`·`results_v11_logic.json` 은 커밋하지 않음.)

## 5. 미검증 · 남은 확인

- **iOS 실기(iPhone WKWebView) 색감·체감·프레임 미검증** — 검증은 Node + 헤드리스 Chromium(390×844/390×712) 수치·픽셀 버퍼까지다. 실제 iPhone 에서 ① 3스테이지 배경의 밝기/대비(특히 Stage 3 황금 디더·별가루가 공·타깃을 가리지 않는지) ② 새 픽셀 스프라이트(범퍼 56×56, 타깃 34×40)의 390px 가독성(번호 A/B/C·1/2/3, BLOOM UP!) ③ VFX 연타 시 번쩍임 강도 ④ WebView 컨테이너 렉(기존 확정 이슈)은 실기 확인이 필요하다.
- `MINI_LOOP_SPECS` 코드(trig/eff 약어)는 아이콘·수치 텍스트로 풀어 그렸다 — 64×20 안에서 17종이 실제 화면(390px)에서 구별되는지의 시각 검수는 수치·픽셀 해시 검증까지다(스크린샷 0장 지시 준수).
- `starfallBotanical` 장식은 아치 바깥 상단 코너 2곳에만 들어간다(가시 crop 14..386×34..800 에는 옆·아래 여백이 없고 발사 레인 바깥은 crop 밖). "외곽 프레임 전체를 감싸는" 시안(ref3)보다 면적이 작으니 실기에서 장식량이 부족하면 `STAGE_ART` 좌표표만 늘리면 된다(같은 침범 검사로 재검증 가능).
- 사용자 확인 포인트 2줄:
  1. 3스테이지 배경 각성(잠든/깨어나는/별빛 정원)의 밝기·장식량이 실기에서 의도대로 보이는지.
  2. 미니루프 B안(64×20 2칸 도식 + 2.1초 점등)이 카드·일시정지에서 읽히는지, VFX 연타 시 눈부심이 과하지 않은지.
