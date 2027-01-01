# STARFALL GARDEN v2.1.4 — §24 확정 4건 + UI·기물 밸런스·경로 지도·VFX·ACTIVE CHALLENGE 3상태 피드백

- 날짜: 2027-01-01
- 앱: `0c654c5f-6796-46e3-89fc-91e4f32a9400` (라이브 배포 완료, 제목 `STARFALL GARDEN v2.1.4`)
- 기준: v2.1.3 (`index.html` md5 `b699929a30f6597fa86ebe79c436a4c6`, GitHub `bb05a01`)
- 결과물: **v2.1.4** `index.html` md5 **`c218ff24cb6b5c038efe640549bd6967`** · 폴더 48파일 **2,202,627 B (2.101 MiB)** · 앱 폴더 총 48파일(정적 배포 45파일 + 페이지 1 + 문서 2)
- GitHub: `repos/mini-app-lab` 코드·테스트 커밋 **`f94ab19`** (본 리포트 커밋은 그다음)
- 검증: `gate_v214.py` **38/38 PASS** · `pw_v214.py` **155/155 PASS** · 120런+정예 시뮬 **stuck/NaN/OOB 0** · 타겟 직선 통과 **100%** · `rollover_v213.py` PASS · `dust_latch_v212.py` PASS · bench D 30초 **R p95 0.4ms / max 4ms · over20ms 0**

---

## 1. 수정 파일 · 핵심 변경점

| 파일 | 핵심 변경 |
|---|---|
| `effects.js` | **N04 뿌리의 가호 스테이지당 최대 1회**: `buf.n04Used` 추가 · `fire()`에서 `n04Used=true` · 같은 공 좌→우 발동 조건에 `!n04Used` · 구제 소비 후 `state='spent'`/`text='이번 판 사용됨'` · `challengeItem` `'사용 완료'`(bar 0, score −0.5) · `objectiveFor` → `'뿌리의 가호 사용 완료'` · `getFlipperHints` spent 시 힌트 중단 · `consumeDrainSave`에서 `objRev++`(소비 즉시 상태 갱신). `resetForGame()`(=createBuf)으로 다음 스테이지에 `n04Used=false` 리셋. **S16 등 다른 효과 밸런스 무수정** · `eliteObjective` 타깃에 `seq:true`(순차 태그용) · `objectiveSig`에 seq 구분 · N04 문구 `이번 판 1번, 공 빠짐 살려 줌 (스테이지당 1회)` |
| `physics.js` | **Stage 1~3 범퍼 5~10% 미세 축소(물리+시각 동일 비율)**: r s1 `30→27.6(−8.0%)`, s2 `31→28.5(−8.1%)`, s3 `36→33.5(−6.9%)`, C y `391.8→388.4` / `380.5→376.9` / `365.8→361.6`(삼각형 높이 49.8/49.8/49.8→**46.4/46.2/45.6 world**). 보스전(4) 범퍼·배치 무수정. **오른쪽 아웃레인 틈 조건부**: `buildTable(stage, kind)` · 오른쪽 post를 `rightWallW − gap − pr`로 배치, 일반전 `gap=16.0`(< 공 지름 20 → 통과 불가), 정예전 `22.0`(개방), 보스전 post 없음(기존 개방). `createWorld({stage,kind})` · `table.kind`, `table.rightOutlaneGap` 노출 · 정예·보스 오른쪽 플리퍼 길이 **+2 world**(캐치 여유). 타깃 좌표·clearGap(43/41/48/36)·중력·반발 감각 불변 |
| `collision.js` | `createStageWorld(kindOrStage, kind)` — `kind`를 `createWorld`로 전달(기존 호환 유지) |
| `game.js` | 스테이지 시작 시 `createStageWorld(stIdx, type)`로 kind 전달 · 주석 `이펙트 카드`→`조합 카드` 3곳 |
| `render.js` | **4프레임 도트 폭발 스탬프**: `spawnDotBurst(x,y,size,layerBoss)` — 투명 `art_vfx_explosion_0~3.webp`(128×128, 흰 배경 없음)을 `imageSmoothingEnabled=false`로, `life 0.36s`(0.09s/프레임), 동시 최대 6개 FIFO. **스폰 제한**: 보스 약점(`bossHit`, `layerBoss`), 장갑 1타/파괴(`armorBreak`/`armorDestroy`), 연쇄 폭발(`shockwave`/`chainblast`, 효과 `L27`/`R20`/`S13`), 콤보 마일스톤(×5/×10). 일반 범퍼(`bumper`)·일반 타깃(`target`)·슬링·멀티볼·약한 콤보에는 스폰 0(`spawnVfx('explosion')` 0). **매끈한 `arc()` 링 제거** → `drawDotRing` 사각 도트 링(1~2px 정수 스냅). **빨간 원 점멸 링 제거**(`#F87171` ring 0). 보스 약점 마커를 arc 원 → **브라스/골드 픽셀 코너 브래킷 + 민트 핍**(정적, 피격 시 `#FFFDF5`)으로 교체. **정예전 기믹 안내 배지**: `stageKind==='elite' && gameTime < 2.8s`일 때 필드 상단 오버레이(캔버스 높이 미차감) `정예전 기믹` / `장갑 2타 파괴 +600 · 순차 1→2→3 +1,000`(fade in 0.22s/out 2.3~2.8s) · 타깃 1번 링 옆 `순차` 태그(`drawLockBadge` 확장) · 타깃 라벨 `+7.0`·핍 `+17.0`(기존 +10.5/+21.5) 밀착 · Stage2 painted 범퍼 핍 `+30.5`(축소 반영) · 주석 `이펙트 카드`→`조합 카드` · 캔버스 그림자 효과 0(`shadowBlur` 0) |
| `ui.js` | **정예 힌트 상단 1줄**: `syncChips(st, run)` — elite && 보유 조합 0이면 `보유 조합 없음` 자리에 `장갑 2타 +600 · 순차 1→2→3 +1,000`(`.eliteHint`) 표시(일반전 문구는 유지). **ACTIVE CHALLENGE 3상태 피드백**: 아이템 전이 감지(스테이지 키로 리셋) · 카운트/순차 진행 증가 → `pulseChItem('mint')`(240ms 쿨다운, 민트 1px 펄스) · `clear` 진입 → `pulseChItem('clear')`(골드 1px 플래시 260ms) 후 차분한 완료 상태 · 타이머는 민트↔클리어 전환 시 이전 클래스 정리 · `getChPulseLog()` 테스트 노출. **경로 지도**: `drawMapEdges` 재작성(로직·경로 데이터 불변) — 지나간 경로선 어둡게 dashed(`rgba(84,100,122,.38)`), **현재 선택 가능한 분기선만** 민트(`rgba(63,224,197,.90)` 2.4px, 보스 분기 골드), 미도달 faint; `pt()`에서 `MAP_PANEL_X` 보정(선-노드 중심 정확 정렬). 비교 카드 `목표 1줄+설명 1줄` 고정(normal/elite/shop/event), 이벤트 중복 문구 제거(설명 `카드 · 별씨앗 · 시설 · 공`). 문구 `산 물건은 즉시 적용`/`조합 카드` 유지 |
| `index.html` | `<meta name="version" content="v2.1.4">`, `<title>STARFALL GARDEN v2.1.4</title>` · **ACTIVE CHALLENGE CSS 재설계**: 블러 box-shadow 0 · 평상시 저대비(`#0A121D` · border 1px rgba(201,169,110,.22~.26) · opacity .86) · progress/active 1px 테두리만 · `urgent` 1px inset + 코너 핍 `::before/::after` 5px `chPip .26s steps(2,end) infinite` · `.chPulseMint` 240ms(inset 1px #3FE0C5) · `.chPulseClear` 260ms(골드 플래시) → `[data-state="clear"]` 1px inset #C9A96E 차분 완료 · `.eliteHint` 스타일 · **경로 지도 CSS**: topBar `left:12px; width:426px; padding:0 9px` + `::after` 하단 경계선 `left/right:9px`(하단 카드 그리드 408px와 정렬) · 완료/지나간 노드 `filter:saturate(.45)` 저채도 · `.cGoal`/`.cDesc` 13px 1줄 고정(word-break 정상) · `.card.kbdFocus` 브라스 2px + 민트 인디케이터(블러 0, outline 제거) · `[data-grade="LEGEND"]` 테두리 `#B57CFF`→`#C9A96E`(cArt·cSelect 포함) · `.pauseItem[data-grade="LEGEND"]` 정리 |
| `main.js` / `v2data.js` | 주석 `이펙트 카드`→`조합 카드` 각 1곳(코드·경로 데이터 무변경) |
| `bg_stage1~3.webp` | `prep_bg_v214.py`로 범퍼 스프라이트를 새 중심 기준 **0.92 / 0.9194 / 0.9306배** 축소 재합성(새 C y 반영). 크기·비율 유지: 711×1200(오차 0.00015) / 760×1200(0.00018) / 704×1200(0.00019) · 파일 크기 70,586 / 108,360 / 135,902 B. `bg_boss.webp` **무수정** md5 `26b0e282458f3fbbbdf88a6db11439bf` |
| `README.md` / `BACKLOG.md` | README v2.1.4 요약·검증·상세 링크 갱신 · **BACKLOG §24 확정 4건 + 밸런스 메모 [x] 처리**, 반영 결과 1줄 추가 |
| 변경 없음 | `rewards.js`·`synergy.js`·`starfallArt.js`·`minicards.js`·`bench.js`·아트 23종·`s_*` 5종 — diff 0 (`minicards.js` 92×72/2.1s/PAL/`imageSmoothingEnabled=false`/`stopAll()` 기준 일치 확인) |

---

## 2. §24 확정 4건 · B 4파트 · ACTIVE CHALLENGE 반영 확인

- **A1 N04 스테이지당 1회**: 첫 발동 → `n04Shield=true, n04Used=true` · 쿨다운(6초) 지난 뒤 반복해도 같은 스테이지 재발동 0 · 구제 소비 → `shield=false, used=true`, `getStatus` `spent/이번 판 사용됨`, HUD `spent/사용 완료`, 대표 목표 `뿌리의 가호 사용 완료` · 반복 플레이에도 재발동 0 · `resetForGame()` 후 다음 스테이지 1회 재충전 확인 · **S16 우선순위 유지**(S16→N04 순차 소비).
- **A2 4프레임 도트 폭발**: `05-vfx-4frame-explosion.png` 실측 — 4프레임 모두 렌더(밝은 픽셀 2,474 / 961 / 136 / 78), 128×128 4장 투명, `imageSmoothingEnabled=false`. 보스 약점 타격 시 `layerBoss dotburst` 생성·프레임 0→1→2→3 재생, 보스 레이어 ring 0.
- **A3 정예 기믹 안내**: 진입 2.8초 캔버스 배지 + 상단 1줄 힌트(보유 0일 때) + 1번 링 옆 `순차` 태그. `ELITE_SEQ`·장갑/순차 기믹 유지, 상수 `eliteArmorDestroy 600 / eliteSeqStep 400 / eliteSeqComplete 1000` 불변.
- **A4 일반전 오른쪽 드레인 닫기**: 분리 기둥 틈 `16.0` normal / `22.0` elite (stage1~3 모두), 공 낙하 시험 — 일반전 통과 **0/12** ×3스테이지, 정예전 통과 **12/12** ×3스테이지. 정예·보스 개방 유지.
- **B1 뷰포트·문구**: 400×800×min(DPR,1.5) contain 유지, 상점/지도/보상/이벤트 sceneBox 안에 버튼·카드 전부(가로 넘침 0, 상점 하단 버튼 viewport/sceneBox 안) · `산 물건은 즉시 적용`/`조합 카드` 확인, 금지 문구 `즉사 적용`·`이펙트 카드` 0 · `SAVE!`·`길게 눌러 발사`·`+N`·ACTIVE CHALLENGE 최대 2행 유지.
- **B2 기물**: 위 physics 표 참조. 타겟 라벨/핍 밀착(소스 상수 + 픽셀 검증), 보스 코어·약점 y 300.3 < 범퍼 윗선 345.3 유지, 보스 레이어 분리 유지.
- **B3 경로 지도**: 완료 노드 `saturate(0.45)` · 현재 분기선만 민트/보스 골드, 지나간 선 어두움(캔버스 픽셀 실측 통과: seg0 민트 → seg1 passed dark + cur0/cur1 mint) · 상단 바 정렬 오차 0.00px(650/712/844) · 비교 카드 높이 13/13/26 고정·CTA y 동일 · 이벤트 중복 문구 0 · 카드 선택 `outline:none`, 브라스 `rgb(201,169,110)` 2px + 민트 `rgb(63,224,197)` 인디케이터(블러 0) · LEGEND 테두리/아트/선택 버튼 모두 브라스.
- **B4 VFX·잔상·minicards**: 매끈한 arc 링 0, 빨간 원 점멸 0, 꼬리 다이아 3~5개 유지, 펌프/셰이크(1~2px, 쿨다운·상한 2px) 유지, `shadowBlur` 0건, `MAX_DPR=1.5`, resize 직후 `imageSmoothingEnabled=false`·`pixelated` 확인.
- **ACTIVE CHALLENGE 상태 피드백**: 평상시 차분(블러 0) · 카운트 전진 `chMintPulse 0.24s`·쿨다운(true→false) · urgent 코너 핍 `chPip 0.26s steps(2)` · CLEAR `chGoldPulse 0.26s` → 클래스 제거 후 1px inset `#C9A96E` 차분 완료 · 모든 상태 계산 box-shadow blur 0.

---

## 3. 검증 결과

### 3.1 quickjs · Node · 회귀
- `gate_v214.py` **38/38 PASS** — N04 5항목, 일반/정예 아웃레인 틈+낙하, 정예 목표/상수, Stage1~3·보스 지오메트리, 플리퍼 +2, 정적 규칙(`shadowBlur` 0/`☠` 0/금지 문구 0/`MAX_DPR 1.5`/`imageSmoothingEnabled=false`/arc 링 제거/빨간 링 제거/dotburst 스폰 제한/도트 폭발 4프레임/안내 문구/라벨·핍 밀착/ACTIVE CHALLENGE CSS 5종/지도 CSS/카드 CSS/LEGEND).
- `rollover_v213.py` **PASS** (게이트 24회 1히트·램프 1.0·중앙 유도, 상단 끄임 0, hitDup 0). ※ Stage3 범퍼 r을 33.0으로 줄이면 상단 구석 정체 1건·hitDup 1건이 재현되어 **r 33.5(−6.9%)** 로 확정(5~10% 범위 내).
- `dust_latch_v212.py` **PASS**.
- `target_gap_v212.py`(v214 출력) — 타겟 직선 통과 **100%**: s1 65/65×2, s2 65/65×2, s3 65/65×2, 보스 55/55×2 (clearGap 43/41/48/36 유지).
- `node --check` 전체 JS 통과.

### 3.2 120런 + 정예 물리 시뮬 (30런/스테이지, quickjs)

**일반전 + 보스 (before = v2.1.3, after = v2.1.4)**

| 스테이지 | clear/30 | fails | timeouts | drains (L/R) | directR (%) | 비고 |
|---|---|---|---|---|---|---|
| s1 normal | 27 → **27** | 3 → 1 | 0 → 2 | 41(25/13) → **30(23/2)** | 7 (17.1%) → **0 (0.0%)** | 우측 아웃레인 폐쇄 |
| s2 normal | 17 → **16** | 3 → 2 | 10 → 12 | 28(14/10) → **27(14/8)** | 2 (7.1%) → **3 (11.1%)** | directR 3건 x≈258~266, 중심 253.4 = **센터 드레인 우측**(우측 벽 450.2 아님) |
| s3 normal | 5 → **5** | 0 → 0 | 25 → 25 | 4(1/1) → **4(4/0)** | 1 (25%) → **0 (0.0%)** | 우측 아웃레인 폐쇄 |
| boss (6구간) | 3 → **3** | 27 → 27 | 0 → 0 | 103(56/35) → **101(52/42)** | 6 (5.8%) → **9 (8.9%)** | directR 9건 전부 x≈249(중심 225) = **센터 우측**, 우측 아웃레인 직접 0 |

**정예전 (before = v2.1.3, after = v2.1.4)**

| 스테이지 | clear/30 | fails | timeouts | drains (L/R) | directR (%) | 비고 |
|---|---|---|---|---|---|---|
| elite1 | 28 → **28** | 2 → 1 | 0 → 1 | 30(21/6) → **36(21/11)** | 4 (13.3%) → **7 (19.4%)** | x 268~274(중심 237) = 센터 우측 |
| elite2 | 13 → **16** | 3 → 1 | 14 → 13 | 34(20/11) → **33(21/8)** | 4 (11.8%) → **5 (15.2%)** | x 300~302(중심 253) = 센터 우측 |
| elite3 | 3 → **6** | 0 → 0 | 27 → 24 | 7(3/2) → **7(2/4)** | 2 (28.6%) → **1 (14.3%)** | x 245.7(중심 234.6) = 센터 우측 |

- **전 스테이지 stuck 0 · NaN 0 · OOB 0** (ovMax 0~2.11 동일 수준).
- **우측 아웃레인 직접 드레인 0** — 기존 `directR` 정의(우측 절반 드레인 & 최근 1.2초 플리퍼 무접촉)는 센터 드레인 우측으로 떨어지는 케이스를 포함하므로, 드레인 x를 기록해 확인: after 전 케이스가 세계 중앙 +5~50px(벽까지 120px 이상 여유)이고, 일반전은 틈 16.0(<공 지름 20)으로 물리적 통과 불가. before 진단(별도 `sim_v214_directR_x_*.json`)에서도 elite1/boss directR x는 동일하게 269~273 / 249로 아웃레인 성분 0(보스는 post 없음). 즉 **정예·보스 아웃레인 개방은 유지**, 일반전만 닫힘. `directR%` 소폭 변동은 센터 우측 낙하·표본 30런 변동(버퍼 축소·플리퍼 +2로 궤적 변화).
- 산출물: `sim_v214_before_normal.json`, `sim_v214_after_normal.json`, `sim_v214_before_elite.json`, `sim_v214_after_elite.json`, `sim_v214_directR_x_after.json`, `sim_v214_directR_x_normal2.json`.

### 3.3 Playwright `pw_v214.py` (390×650 · 390×712 · 390×844@2x) **155/155 PASS**
- 콘솔/페이지 에러 **0** · 에셋 요청 46건 전부 **200 OK** · 3 뷰포트 모두 scene fit/오버레이 경계/문구/미니카드/pause/상점/이벤트 확인.
- 신규 확인: 지도 상단 바 정렬·경계선·완료 노드·경로선 위계 픽셀·비교 카드 13/13/26·이벤트 문구 · Stage1/2/3 일반전 지오메트리·아웃레인 16.0 · Stage1 정예전(개방 22.0·플리퍼 +2·힌트·ELITE_SEQ seq) · 보스 약점 dotburst 4프레임·ring 0 · 4프레임 스탬프 픽셀 · ACTIVE CHALLENGE 5항목 · 카드 선택 강조/LEGEND 브라스 · 상점 `산 물건은 즉시 적용`·하단 버튼 safe-area.

### 3.4 bench D 30초 (844@2x)
- 표본 1,801 · 평균 rAF 60Hz · 프레임 간격 p95 16.8ms / max 16.8ms
- **R p95 0.4ms / max 4.0ms** · P p95 0.2 / max 0.4ms · U p95 0.1 / max 0.2ms
- **over20ms 0건 (0%)** · over33ms 0 · over50ms 0

### 3.5 배경 비율 · md5
| 파일 | 크기 | 비율 오차 | 파일 크기(v2.1.3→v2.1.4) |
|---|---|---|---|
| bg_stage1.webp | 711×1200 | 0.00015 | 72,152 → **70,586 B** (−1,566) |
| bg_stage2.webp | 760×1200 | 0.00018 | 110,514 → **108,360 B** (−2,154) |
| bg_stage3.webp | 704×1200 | 0.00019 | 139,812 → **135,902 B** (−3,910) |
| bg_boss.webp | 675×1200 | 무수정 | 90,206 B (md5 `26b0e282458f3fbbbdf88a6db11439bf` 동일) |

### 3.6 라이브 배포 · GitHub
- `mini-app update 0c654c5f-6796-46e3-89fc-91e4f32a9400 --file mini-apps/pinball-roguelike/index.html --seen pDGVMX2…` → `ok updated`, 제목 `STARFALL GARDEN v2.1.4`, 페이지+폴더 45파일 업로드, 저장값 2개 유지.
- `mini-app pull ... --out tmp/starfall-v214/pulled-index.html` md5 **`c218ff24cb6b5c038efe640549bd6967`** = 로컬 `index.html` md5 일치(60,143 B).
- GitHub `repos/mini-app-lab` `origin/main`: 코드·테스트 `f94ab19` + 리포트 커밋(본 파일). `prototypes/pinball-roguelike-v1/` = 앱 폴더와 **diff 0**. `phase1/` 디렉터리·파일 변경 **0줄**(저장소에 `phase1/` 경로 없음, 어떤 파일도 해당 경로로 수정·추가 없음).
- `BACKLOG.md` §24 5개 항목 `[x]` + 반영 결과 1줄.
- 테스트 산출물: `prototypes/pinball-roguelike-v1-tests/{gate_v214.py, gate_v214_result.json, pw_v214.py, results_pw_v214.json, prep_bg_v214.py, prep_bg_v214_report.json, sim_v214.py, sim_v214_before_normal.json, sim_v214_after_normal.json, sim_v214_before_elite.json, sim_v214_after_elite.json, sim_v214_directR_x_after.json, sim_v214_directR_x_normal2.json}`.

---

## 4. 전체 폴더 용량 · 파일 수 (v2.1.3 → v2.1.4)

| 구분 | v2.1.3 | v2.1.4 | 증감 |
|---|---|---|---|
| 파일 수 | 48 (배포 45 + 페이지 1 + 문서 2) | **48** | 0 (추가/삭제 0) |
| 전체 용량 | **2,186,628 B (2.085 MiB ≈ 2.09MB)** | **2,202,627 B (2.101 MiB ≈ 2.10MB)** | **+15,999 B (+0.73%)** |
| 코드 9파일 | index.html 58,498 · ui 54,202 · render 119,846 · physics 81,052 · effects 73,325 · collision 42,347 · game 33,624 · main 29,607 · v2data 15,138 | index 60,143 · ui 58,459 · render 123,799 · physics 82,495 · effects 74,454 · collision 42,574 · game 33,618 · main 29,604 · v2data 15,135 | **+16,698 B** (index +1,645 · ui +4,257 · render +3,953 · physics +1,443 · effects +1,129 · collision +227 · game −6 · main −3 · v2data −3) |
| 배경 에셋 3장 | bg1 72,152 · bg2 110,514 · bg3 139,812 | **70,586 · 108,360 · 135,902** | **−7,630 B** |
| 문서 2파일 | BACKLOG 66,959 · README 70,872 | **69,189 · 73,293** | **+4,651 B** (BACKLOG +2,230 · README +2,421) |
| 신규 에셋 | — | **0 B / 0장** | 4프레임 도트 폭발은 기존 투명 `art_vfx_explosion_0~3.webp` 4장(각 128×128) 재사용 |

- 참고: 저장소 HEAD의 v2.1.3 문서 기준 합계는 2,192,964 B(배포 시점 문서보다 BACKLOG §24·README가 6,336 B 많음) → 그 기준 증감은 +9,663 B. 배포 시점 기준 v2.1.3(2,186,628 B) 대비 **+15,999 B**.
- 라이브 업로드 파일(문서 2종 제외 46개) 합계 = 2,202,627 − 69,189 − 73,293 = **2,060,145 B**.

---

## 5. 스크린샷 (`tmp/starfall-v214/`, 390×650@2x, 전부 직접 확인)
1. `tmp/starfall-v214/01-phase-map-650.png` — 완료(`✓`) 노드 저채도·지나간 선 어둡게·현재 분기선 민트·상단 바/경계선 카드 폭 정렬·비교 카드 1+1줄 고정
2. `tmp/starfall-v214/02-stage1-normal-650.png` — 일반전 범퍼 축소(r 27.6 · C y 388.4)·라벨/핍 밀착·오른쪽 아웃레인 닫힘
3. `tmp/starfall-v214/03-stage1-elite-650.png` — 정예전 진입 배지(`정예전 기믹 / 장갑 2타 파괴 +600 · 순차 1→2→3 +1,000`) + 상단 1줄 힌트 + `순차 1` 태그
4. `tmp/starfall-v214/04-boss-battle-650.png` — 6구간 보스 코어·약점·도트 폭발 스탬프, 빨간 원 점멸 없음
5. `tmp/starfall-v214/05-vfx-4frame-explosion.png` — 4프레임 도트 폭발 스탬프 실측(코어 섬광 → 스파크 링 → 비산 → 잔여 도트)
6. `tmp/starfall-v214/06-shop-650.png` — 하단 버튼 safe-area 안·`산 물건은 즉시 적용`·`조합 카드`
- 추가 확인용: `00-title-650.png`, `07-reward-3cards.png`, `08-stage2-650.png`, `09-vfx-16bit-action.png`

## 6. 알려 둘 것 · 남음
- **우측 directR 지표**: 일반전 우측 아웃레인은 물리적으로 닫았고(틈 16.0, 낙하 0/12) 우측 아웃레인 직접 드레인은 전 모드 0. 기존 `directR` 수치는 센터 드레인 우측 낙하를 포함하므로 s2 11.1%·정예 14~19%·보스 8.9%로 보이지만, 드레인 x 실측상 전부 중앙 +5~50px(벽 아님). 지표를 "아웃레인 직접"으로 분리 표기하려면 시뮬에 센서/플래그 추가가 다음 작업.
- **Stage3 범퍼 r**: 33.0으로 하면 `rollover_v213.py` 상단 구석 정체가 1건 생겨 r 33.5(−6.9%)로 조정(지시 5~10% 내). 시각 배경도 같은 비율(0.9306) 재합성.
- **정예/보스 우측 플리퍼 +2**: 캐치 여유 보정으로 적용. `directR`(센터 우측 포함) 수치는 표본 변동으로 소폭 늘었으나 아웃레인 직접은 0 유지. 실기 체감에서 부족하면 +3~4 또는 정예 틈 21.0으로 추가 조정 여지.
- §24 "추후 일괄 밸런스 메모"(정예 순차 +400×2+1,000 + 장갑 +600 = 과도 보상)는 **손대지 않고** 체크만 완료 — 별도 확정 필요.
- `shadowBlur`·`이펙트 카드`·`즉사 적용`·`☠` 0건 유지. `README.md`·`BACKLOG.md`는 앱 폴더에 있으나 정적 업로드 대상(45파일)에는 포함되지 않음(문서 2종 제외).
