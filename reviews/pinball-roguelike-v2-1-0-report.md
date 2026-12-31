# 🕹️ 핀볼 로그라이크 — STARFALL GARDEN v2.1.0 리포트 (7파트 실기 마감 · 버그 수정 · WebP 경량화)

- 대상: `🕹️ 핀볼 로그라이크` (`0c654c5f-6796-46e3-89fc-91e4f32a9400`, `mini-apps/pinball-roguelike/`)
- 기준선: v2.0 (`338a021`, 배포 md5 `eaba12b4c164917fa9348519c8110477`, 49파일 / 3.72MB)
- 결과물: **STARFALL GARDEN v2.1.0** — 배포 md5 `fbdf28c3574173845e2b05ec6ece4dbb` (pull 재확인 일치), 49파일 / **1.44MB** (업로드 47파일 1.33MB)
- 커밋: 이 리포트를 포함한 `repos/mini-app-lab` origin/main 커밋 (최종 보고의 커밋 SHA)
- 스샷 6장: `tmp/starfall-v21/01-stage1-ios-650.png`, `02-shop-compact.png`, `03-phase-map.png`, `04-event-clean.png`, `05-boss-battle.png`, `06-reward-3cards.png` (전부 직접 눈 검수)
- 테스트: `prototypes/pinball-roguelike-v1-tests/{pw_v21.py, sim_v21.py, gate_v21.py, results_pw_v21.json, sim_v21_before.json, sim_v21_final.json, gate_v21_result.txt}`

---

## 1. 용량 (WebP 경량화)

| 구분 | v2.0 | v2.1.0 | 비고 |
|---|---|---|---|
| 폴더 합계 | 3.72 MB (49파일) | **1.44 MB** (1,514,227 B · 49파일) | md 2개 120KB 포함 |
| 업로드분(html+js+webp) | 3.60 MB (47파일) | **1.33 MB** (1,394,190 B · 47파일) | `mini-app update` 가 보내는 47파일 |
| 이미지 | 2.93 MB (33개 PNG/JPG) | **0.81 MB** (33개 WebP, 849,158 B) | −72% |
| html + js | 0.67 MB | 0.52 MB | `ui.js` 정리·주석 |
| 파일 형식 | png/jpg | **webp 33** (스킬 허용 목록: css·gif·jpg·js·m4a·mp3·png·svg·ttf·**webp**·woff) | 80/5120KB 제한 내 |

- 변환 품질: 배경 4장(q80, 600×1200 유지) · 메뉴 5장(q79, 원본 600×1067 → 중앙 533×1067 크롭 후 450×900 = 정확히 **1:2**, 세로 왜곡 0) · 오브젝트/VFX 23장(q85, RGBA exact) · `starfall-miniloop17`(q86) · `art_ball` 2.6KB.
- 256색 양자화 띠 제거(트루컬러 WebP) — 하늘 그라데이션·오로라 띠 사라짐.
- **`starfall-miniloop17.webp` 한글 라벨 교정**(PIL 오프라인 편집, Galmuri11 18px): `3 Bumpers→범퍼 3회`, `2 Targets→타겟 2회`, `L+R Flippers→좌+우`, `6s Wide→6초 확장`, `L→R Flip→좌→우`, `SAVE!→구출 1회`, `4 Hits→4회 타격`, `3 Devices→장치 3개`, `SLOW 4s→4초 감속`, `1,2,3 Any→타겟 3종`, `L-R-L→좌-우-좌`, `2 BALLS→공 2개`, `ABC Targets→범퍼 3종`, `MINT SHOCK→충격파`, `5 Hits→5회 타격`, `GUARD→수호 30초`, `AUTO→자동`, `AUTO SAVE!→자동 구출`, `2x Target→타겟 2회`, `LRL + Target→좌우좌+타겟`, `3 BALLS +30%→공3개 +30%`, `ABC 4s→범퍼 3종`, `AMBER BLAST→연쇄 폭발`, `1→2→3 Target→1→2→3 타겟`, `+2500 x3→+2500 ×3`, `2B + 2T→범퍼2+타겟2`, `1.5x REACTOR→×1.5 순환`, `LRLR + Target→좌우좌우+타겟`, `3 BALLS PRISM HP-2→공3개 HP-2` (17/17칸, 숫자·기호는 유지).
- **`bg_boss`**: 아트에 박혀 있던 정지 플리퍼 2개 제거(행별 배경색 메디안으로 리페인트) → 회전 플리퍼와 이중상 제거.
- **`bg_stage1`**: `SAVE!` 초승달 배지를 좌측 아웃레인 브라스 레일 안쪽 여백(world 18.0..40.7 × 684.7..713.3, 중심 29.4/698.9)으로 이동·기존 자리 리페인트.

## 2. 단계별 변경 파일과 확인 포인트

### 단계 1 — `[1~4]` UI / 피클 크롬 대응 / 보스 레이어 / 오타·용어 + `BACKLOG §16`
변경: `index.html`, `render.js`, `ui.js`, `physics.js`(킥백 달 좌표), `starfallArt.js`, `minicards.js`, `v2data.js`, 에셋 33개(webp) + 구 png/jpg 33개 삭제, `README.md`/`BACKLOG.md`.

- **[1] 피클 크롬 contain 스케일** — `ui.js fitScenes`: `s = min(w/400, (h−safeTop−safeBottom)/800)` · `translate(-50%, Y) scale(s)` (`env(safe-area-inset-*)` 를 1px 프로브로 실측). 씬(타이틀·지도·상점·이벤트·클리어) 400×800 월드 전체가 가용 높이 안에 통째로 들어온다. 390×650/712/844 전부 하단 버튼 잘림 0(자동 검증).
- **캔버스/월드** — 월드 400×800 기준·`MAX_DPR = 1.5` 유지(캔버스 버퍼 = stage CSS 크기 × min(DPR,1.5), `ctx.scale` 로 400×800 월드 매핑). `R.resize` 마다 `ctx.imageSmoothingEnabled=false` + `canvas.style.imageRendering='pixelated'` + `bgCtx.imageSmoothingEnabled=false` 재적용. `computeView` 도 `scale=min(h/ch, w/400)` **contain** 으로 전환 — 좌우 여백은 배경 PNG 가장자리 거울(좌 26·우 13 world) + 짙은 프레임 + 1px 금 핀스트라이프.
- **배경 비율 1:1 복원** — `bg_stage1~3/bg_boss`(600×1200) → `drawImage(img,0,0,400,800)` 정확히 1:2. 범퍼 픽셀 bbox 실측 **A/B/C = 1.000 / (0.984~1.000) / 1.000** (650·712·844 전부 ±0.02). 메뉴 5장은 PNG 자체를 450×900(0.5)으로 크롭해 `.sceneBg 400×800` 에 왜곡 0.
- **하단 안전 패딩** — `#screenReward`, `#screenEnd` 에 `calc(env(safe-area-inset-bottom)+26px)`, `#bottomHud` +10px, 지도/상점/이벤트/클리어는 contain-fitting 으로 전체 노출.
- **상점 2×2 압축** — `slotPos [24,180]/[206,180]/[24,362]/[206,362]`, `.shopSlot` 170×176(구 242), 썸네일 156×50(canvas 128×46), 설명 9.5px 2줄 제한, 카드 하단 아래 `#shopMask`(top 542) 로 배경 아트의 옛 상품 그림 가림, `#shopLeave` top 648 → 카드 끝(538)과 간격 110px. 판매된 슬롯은 불투명 패널 유지(구 opacity 로 배경 비침).
- **[2] 테이블/오버레이** — `SAVE!` 배지 아트 이동(위) · `drawLaneLaunch` 힌트 `!w.everLaunched && chg<=0.001` 일 때만(`firePlunger` 가 `world.everLaunched=true`), 첫 발사 즉시 소멸 · **플리퍼 피벗**: `FLIP_ART_GAP {1:9.5, 2:7.5, 3:10.5, 4:0}` — `art_flipper` 머리 원을 레일 끝단에 후퇴·확대(`wpp=(len+8+gap)/TIP`)해 캡슐 팁은 그대로, 머리는 황동 피벗/레일 끝에 맞물림 · **레벨 핍** 4.4px·간격 6.8·#03060E 외곽·흰 하이라이트, Lv.1~3 색 강화(`#f472b6/#67e8f9/#fde047`), 라벨/핍 위치를 스테이지별 본체 림 밀착(비도색: 범퍼 r+5.5/r+15.5, 타깃 r+10.5/r+19.5 · 도색(stage2·boss): 명판 아래 25~33/14~25.5) · **팝업** hit 팝업 `y−30` 위로, 보스 HP 피해는 약점 **오른쪽 옆**(`t.x+t.r+46, t.y+2`) + 연속 타격 시 18px 세로 스택, `COMBO` 라벨은 combo≥2 일 때만 · **상단 칩** 최대 3개 + `.chipMore '+N'`(overflow hidden) · **ACTIVE CHALLENGE** 2행 + `+N개 진행 중`(공백 제거), 0개 문구 `보유 조합 없음` + `클리어 후 조합 카드를 선택하면 조건·효과가 여기 표시된다`.
- **첫판 노란 원 규명·차단** — 원인은 **`targetFlash` 피격 링(`stroke`)**: `n02Ready` 는 `ownedSet.N02` 없으면 false, `bountyTargetId` 는 null 임을 실측(테스트 C2). 링을 지우고 몸통 안쪽 글로우(반경 r+2+3·tf, 알파 ≤0.34)만 남김 + `n02Ready`/`S17` 소유 가드 추가. 첫판 targetFlash 중 r+7.5~10.5 고리 밴드 **평균 휘도 34~44**(기준 <110), 밝은 픽셀 4~8/270 = 파티클뿐.
- **발사 게이트 (`physics.js updateLaneGate`)** — 폐쇄 조건 `b.x < dx − BALL_R` → **`b.x < dx − GATE_CLOSE_DEPTH(28)`**, 닫힌 게이트 윗면(`x∈(dx−28, laneWall+4)`, `y∈(gTop−26, gTop−1)`)에 공이 0.35s 이상 느리게(140 미만) 머물면 **강제 개방**(`g.pocketSince`). 회귀: 스윕 228회에서 조기폐쇄 v2.0 **93 → 0**, 게이트 위 걸침 회복 v2.0 **0/20 → 20/20**(4스테이지 전부).
- **[3] 보스 레이어** — HUD: 보스전이면 `#scoreRow` 를 `#hud` 의 HP 바 줄 아래로 옮겨 HP 줄/점수 줄 분리(`#hud[data-boss=1]`, 실측 hp bottom 51~52 ≤ score top 53~54), 일반전이면 원위치 · VFX 블록을 공·팝업 앞으로 이동 + 보스 약점 마커를 **VFX·팝업 뒤 최상위 레이어**로 분리(`stg===4` targets 루프에서 skip → 뒤에서 펄스 링) · 보스 HP·비네트·토스트는 `run.stageKind==='boss'` 에서만(`damageBoss` 가드, `bossFight` 플래그) + 플레이 진입 시 배너 큐/타이머/표시 초기화 → 일반전 `약점 직접 타격` 토스트 0(stage2 실기 스샷 확인).
- **이벤트** — `run.seg + '+1 / '` 문자열 결합 버그 → `(run.seg + 1) + ' / '` (`PHASE 1 · 2 / 6 · 이벤트`) · 모든 이벤트가 같은 명판(`evPlate`: 한글 이름 + 영문 소제) 레이아웃, 꽃 아이콘 제거·겹침 0.
- **카드·버튼 마감** — `.panel/.card/.shopSlot` 단색 패널(`#0C1522`/`#132234`/등급 4색) + 1px `#C9A96E`/`#3FE0C5` 테두리, 그라데이션·글로우·Legend shimmer·코너장식 제거 · `.btn16/.bigBtn` 단색+1px 테두리+하단 3px 음영, `#app` 전역 `tabular-nums`.
- **보상 카드 3장** — `.cMain { align-self:center; justify-content:center; gap:2px }`, `.cSelect margin-top:4px` → 텍스트 블록 세로 중앙(실측 delta 0px), 미니루프 썸네일 한글/기호 라벨.
- **[4] 용어** — `산 물건은 즉시 적용` (이미 적용 확인·스샷 02), `이펙트 카드/보너스/발동/선택` → `조합 카드/보너스/발동/선택` (ui.js 12곳 · v2data.js 이벤트 4곳 · game.js 1곳 · index.html 5곳; 화면 `이펙트` 0건 자동검증).

### 단계 2 — `[5~6]` VFX 프레임 페이싱 & 난이도 / 우측 아웃레인 유출 조절
변경: `render.js`(sync VFX frame, VFX 레이어 이동, 트레일/링 잔상), `physics.js`(분리 기둥·플리퍼 길이·반발/쿨다운).

- **VFX 고정 간격**: `R.sync` 에서 `vfx.acc += dt; while(acc ≥ life/4 && frame<3){acc−=life/4; frame++}` — 표시가 `vf2.frame` 사용(4프레임, dt 누적 고정 간격). 도트 추가 0.
- **알파 잔상**: 궤적 직전 위치 2단계 반투명 원(0.22·금 / 0.13·민트), 링은 0.86r·0.30α 잔상 1단계 추가.
- **우측 배수 완화**: 스테이지1 우측 인/아웃레인 분리 기둥 신설(328.5,575.0,r3.5 → 327.0,576.0,3.5 로 미세 조정 · 기둥-디바이더 틈 29.4→24.2), 스테이지3 기둥(328.5,563.0,r3.5 · 틈 29→24.3), 스테이지2 기둥은 원 유지, 우 플리퍼 캐치 +2 world(len 47→49 · 42→44 · 46→48 · 47→49), `E_TARGET 0.55→0.52`·`TARGET_KICK 170→150`·`E_SLING 0.60→0.58`·`SLING_KICK 320→300`·`BUMPER_KICK 440→420`·`CONTACT_COOLDOWN 0.12→0.16`. 공 낙하(`GRAVITY 950`)는 불변.

### 단계 3 — `[7]` 왼쪽 아웃레인 별가루 +1 래치
변경: `collision.js`, `game.js`, `render.js`.

- `grantLeftOutlaneDust(run, ev)` (collision.js): `ev.kind==='outlane' && phase==='enter' && ev.side==='L'` 에서만 호출, `run.dustLatch[ballId]` 로 **공당 1회** 잠금, `run.starDust·starDustTotal·starDustBalls` + `PinballGame.addCurrency(run,1)`(별씨앗 +1), 금빛 파티클 + `별가루 +1` 팝업. **오른쪽 아웃레인은 센서·호출 경로 없음**(`side!=='L'` 가드).
- **순서 고정**: 물리 `checkKickback`(구제) → 드레인 판정보다 먼저 → 센서 enter(별가루 락) → `onDrain`(메타 정리 → 재드레인 통계 → 콤보 종료 → 생존 구제 소비 → 드레인 확정)을 주석과 코드로 한 곳에 고정. `onDrain` 에서 별가루 재지급 없음.
- `game.js`: `starDust, starDustTotal, starDustBalls, dustLatch, rightDustGiven` 상태 필드 · `beginRun`/`startNode`(월드마다 ballId 재시작) 초기화.

## 3. 물리 안전 시뮬레이션 (quickjs)

### 본 시뮬 30런 × 4스테이지 (각 50초 cap, 무작위 조합 2종, 자동 플리퍼)
| 스테이지 | drains 전→후 | 우측 드레인 전→후 | 우측 직행(전→후) | 직행률 전→후 | 우측비율 전→후 | 클리어 전→후 | outlaneL | 별가루 | 중복 | 우측지급 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 39 → 41 | 15 → **12** | 9 → **7** | 0.231 → **0.171** | 0.385 → **0.293** | 17 → 26 | 10 | 9 | **0** | **0** |
| 2 | 8 → 11 | 6 → **3** | 6 → **3** | 0.750 → **0.273** | 0.750 → **0.273** | 6 → 14 | 3 | 3 | **0** | **0** |
| 3 | 3 → 4 | 1 → 1 | 0 → 1 | 0 → 0.25 | 0.333 → 0.25 | 3 → 3 | 6 | 4 | **0** | **0** |
| 4(보스) | 98 → 111 | 38 → 43 | 1 → 4 | 0.010 → 0.036 | 0.388 → 0.387 | 2 → 0 | 66 | 58 | **0** | **0** |

- 전 스테이지 **끼임 0 · 터널링(OOB) 0 · NaN 0 · ovMax 최대 2.12**(stage3 일시)· 전체 120런.
- 별가루는 outlaneL 보다 작거나 같음(구제로 같은 공이 재진입한 경우 래치가 막음) → **중복 지급 0, 오른쪽 지급 0**.
- 약한 톡 발사 30회 × 4스테이지(파워 300~795): **게이트 위 정체 0 · 30/30 레인 복귀**.
- 게이트 회귀(`gate_v21.py`, 파워 780~1150 × 3회 × 4스테이지 = 228발): 조기 폐쇄(base 93 → v2.1 **0**), 게이트 윗면 걸침 회복(base 0/20 → **20/20**), 정체 0.
- (참고) 우측 직행 감소폭 1·2스테이지 −26~−64%, 보스 −0.026pt(이미 좌우 대칭 아레나), 3스테이지 표본 4건 미세 변동.

## 4. Playwright 검증 — `pw_v21.py` **71/71 통과** (`results_pw_v21.json`)

- 뷰포트: `390×650`(피클 크롬 모의) · `390×712` · `390×844 @2x`. 세 뷰포트 모두:
  - 콘솔 error 0 · pageerror 0 · requestfailed 0 · **에셋 요청 47개 전부 200 OK**(webp 포함 필수 8종 확인).
  - 타이틀·지도·클리어·상점·이벤트: `sceneBox` 가 화면 안(contain fit) · 하단 버튼 잘림 0 · 가로 스크롤 0.
  - 첫판(stage1 normal·조합 0): `MAX_DPR 1.5` · `imageSmoothingEnabled false` · `image-rendering: pixelated` · perfHud OFF · canvas 비율 1.0000 · `n02Ready=false, bountyTargetId=null, TARGET LOCK 0`.
  - **범퍼 원형 비율**: A/B/C bbox = 650 `1.000/0.984/1.000` · 712 `0.986/0.986/1.000` · 844 `1.000/1.000/1.000`.
  - **첫판 타깃 노란 원 0**: targetFlash(0.16~0.19) 중 r+7.5~10.5 밴드 avgL 34~44, 밝은픽셀 4~8/270.
  - 상단 칩 3개+`+2`(보유 5) · ACTIVE CHALLENGE 2행+`+3개 진행 중` · 가로 넘침 0.
  - 보상: 카드 3장 · 세로 중앙 delta 0px · 미니루프 시트 ready · 제목에 `이펙트` 없음.
  - 상점: 슬롯 4장 h=176 · `나가기`와 간격 ≥20px · `산 물건은 즉시 적용` · 구매 시 조합 +1·재화 감소.
  - 이벤트: `PHASE n · k / 6` · `evIcon` 없음 · 명판(name/en) 표시.
  - 보스: `gameIndex 4` · viewRange `boss` · HP 줄/점수 줄 분리(`#scoreRow` 가 `#hud` 자식) · 약점 타격 HP 감소.
- **bench D 30초 (390×844@2x)**: 표본 1801(60Hz) · interval p50/p95 16.7ms · **P p95 0.2ms** · **R p95 0.4ms / max 0.6ms** · U p95 0.1ms · 20/33/50ms 초과 0 (v2.0 R max 0.4ms).

## 5. 스샷 6장 (직접 눈 검수)
| 파일 | 확인한 것 |
|---|---|
| `tmp/starfall-v21/01-stage1-ios-650.png` | 390×650 contain(좌우 프레임 여백), 정원 범퍼 A/B/C·1× 핍, 플리퍼 머리-레일 맞물림, `SAVE!` 레일 안쪽 여백, `길게 눌러 발사` 힌트, 첫판 노란 원 없음, 하단 ACTIVE CHALLENGE 문구 |
| `tmp/starfall-v21/02-shop-compact.png` | 2×2 카드 4장(h176)·썸네일 압축 + `나가기 → 경로 지도` 한 화면, `산 물건은 즉시 적용`, 판매 카드 불투명, 하단 안전 마스크 |
| `tmp/starfall-v21/03-phase-map.png` | contain + 하단 안전 여백, `조합 카드` 용어, 단색 패널+1px 금 테두리, 구간/진행 점등 |
| `tmp/starfall-v21/04-event-clean.png` | `PHASE 1 · 2 / 6 · 이벤트`, 꽃 아이콘·영문 겹침 없음(명판), 단색 선택지 |
| `tmp/starfall-v21/05-boss-battle.png` | HP 줄/점수 줄 분리, 약점 마커가 폭발 VFX 앞, HP 팝업 약점 오른쪽 스택, 콤보 팝업 위 분리, 칩 3+`+6`, 챌린지 2행+`+7개 진행 중` |
| `tmp/starfall-v21/06-reward-3cards.png` | 3장 · 한글/기호 썸네일 · 텍스트 세로 중앙 · 단색/1px/등급색 · `✦ 조합 카드 선택 ✦` |

## 6. 배포 · 동기화
- `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400 --file mini-apps/pinball-roguelike/index.html --seen pDGVMX2eWRuOJ_JHk8yqUABurGntRdUpWvh6YjzAFpLk` → `updated`, 제목 `STARFALL GARDEN v2.1.0`, 46 파일(md 2개 제외) 업로드, 저장 값 유지, view-only 링크 유지.
- `mini-app pull … --out tmp/starfall-v21/pulled_index.html` → md5 `fbdf28c3574173845e2b05ec6ece4dbb` = 로컬 `index.html` **일치**.
- `repos/mini-app-lab`: `prototypes/pinball-roguelike-v1/` 를 v2.1.0 폴더와 동일하게 동기화(png/jpg 33개 삭제 · webp 33개 추가), 테스트 7파일 추가, `reviews/pinball-roguelike-v2-1-0-report.md` 추가, `phase1/` diff 0.
