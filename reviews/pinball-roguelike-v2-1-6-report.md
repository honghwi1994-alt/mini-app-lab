# STARFALL GARDEN v2.1.6 — 상단 1줄 통합 스트립 · 하단 바 제거 · 보스 팝업 분리 · 우측 차단 구조물 · 발사 궤도 분산 · 멀티볼 보충 · 4프레임 VFX 크로스페이드

- 날짜: 2027-01-01
- 앱: `0c654c5f-6796-46e3-89fc-91e4f32a9400` (라이브 배포 완료, 제목 `STARFALL GARDEN v2.1.6`)
- 기준: v2.1.5 (`index.html` md5 `e55fad5bd121fb2499282e08e0154d6f`, GitHub 코드 `8ca9d7f` · 리포트 `82f0300`)
- 결과물: **v2.1.6** `index.html` md5 **`40aef8f080b7a50ab4a52cc5ecb4afbb`** (62,270 B) · 폴더 **48파일 2,245,235 B** (배포 45파일 + 페이지 1 + 문서 2 · `README.md`/`BACKLOG.md` 는 배포 시 형식 제외)
- 검증: quickjs `gate_v216.py` **74/74 PASS** · Playwright `pw_v216.py` **112/112 PASS**(390×650·712·844@2x, 콘솔/페이지 에러 0, 에셋 200 OK) · bench D 30초 **R p95 0.4ms / max 0.6ms · P p95 0.2 / max 0.2 · U p95 0.1 / max 0.2ms · over20ms 0** · Phase1~3 일반/정예 각 10판(60판) 시뮬 **stuck/NaN/OOB 0 · maxBalls ≤3** · 스크린샷 7장 `tmp/starfall-v216/01~07`
- 불변 확인: `MAX_DPR = 1.5` · `imageSmoothingEnabled = false` · `shadowBlur` 코드 0 · `phase1/` diff 0줄 · `effects.js` 17종 단일 테이블·핵심 판정 로직 무수정(무변경 파일: `effects.js`·`synergy.js`·`rewards.js`·`v2data.js`·`minicards.js`·`starfallArt.js`·아트 23종·`s_*` 5종)

---

## 1. 수정 파일 · 핵심 변경점

| 파일 | 핵심 변경 |
|---|---|
| `index.html` | 버전/타이틀 `v2.1.6` · **하단 바(`#bottomHud`·`#chCard`·`#bottomRow`·`#mchip*`·`ACTIVE CHALLENGE`) CSS·DOM 전부 삭제** · 점수 바 바로 아래 **상단 1줄 통합 스트립 `#effectChips`(height 28px · `pointer-events:none`)** = `#chipsRow`(flex · height 24 · overflow hidden · `pointer-events:none`) + `#btnCodex.mcodex`(24px · `pointer-events:auto`) · `.chip`(height 24 · `pointer-events:auto` · `.mdot` 등급 색 점 7px · `.cshort` 2자 약칭 11px · `.cprog` 진행/상태 10px JetBrains Mono) · `.chipMore`(`+N`) · `.chipEmpty`/`.chipEmpty.eliteHint` · 3상태 CSS `chMintPulse .24s`(mint 1px inset) · `[data-state="urgent"]::before/::after` 5×5 코너 핍 `chPip .26s steps(2)` · `[data-state="clear"]` + `chGoldPulse .26s` · `#chipPop` 상단 기준(`top:76px` → JS가 HUD 하단+5px로 보정) · `#app { padding-bottom: env(safe-area-inset-bottom) }` · `#codexBody { padding-bottom: calc(44px + env(safe-area-inset-bottom)) }` |
| `ui.js` | `updateChallenge(run)` 재작성: `E.getChallengeHudList` → 최대 2개 상세 칩(`buildChipEl`: `.mdot/.cshort/.cprog`, `data-idx/data-id`, `pointerdown` stopPropagation, click → 상세 팝업 토글) + 나머지 `+N`(`.chipMore`) · **보유 0개: 빈 칩 없이 `보유 조합 없음`(정예는 `장갑 2타 +600 · 순차 1→2→3 +1,000`) + `도감`만** · `chipProgText`(CLEAR / `x.xs` / `lit/len` / `count/target` / 발동 / 완료 / 대기 / 진행 / `0/1`) · 상태 전이 감지 → `pulseChItem(idx,'mint'|'clear')`(`U.getChPulseLog()` 검증 로그) · `showChipDetail/hideChipDetail`(팝업 top = HUD 하단 + 5px) · 스테이지 전환 시 팝업 자동 닫힘 · `U.init` mchip 바인딩 제거, `#btnCodex` 유지 |
| `render.js` | ① **힌트 필 이동**: 타깃 LV 배지 아래끝·배지 오른쪽끝·슬링 세그먼트와의 충돌을 계산해 분리벽 −4px 우측 정렬(9.5px 필 · pad 4.5), 슬링과 겹치면 슬링 윗선 −6px로 상향(보스) · 레인 안 스프링 게이지 오른쪽(`dividerX+11`)에 **픽셀 화살표 ↘**(7×7 도트 아웃라인 + `#7dd3fc` 2패스) → `R.lastLaneHint = {x,y,w,h,arrow:{x,y,w,h},ball,dividerX,stage}` · ② **우측 차단 구조물 `drawRightOutlaneGate`**: `table.kind==='normal' && stage!==4`일 때만 `bgCanvas` 베이킹 — 기둥 오른쪽부터 외벽까지(`rightOutlaneGap` 정확히 사용) 황동 바리케이드(외곽 `#060B13` · 이빨 3 · 바디 `#B9975C/#FFE9B8/#8F6D38/#5E4620` · 다크 슬랫 4 · 골드 락 빔 · 리벳 4 · 민트 램프) → `R.lastOutlaneGate` · `tableLayoutSig`에 `'|k' + (tbl.kind||'normal')` 포함(elite↔normal 즉시 재베이킹) · ③ **LABEL·LV 배지 간격**: `LV_FS_CSS=8.2`, `lvBadgeHalfH(s)`, `bumperBadgeDy(stg,r,s)` / `targetBadgeDy(stg,r,s)`(s1/s3 = `r+14.0+2.6/s+halfH`, s2 버퍼 `r+38.0`/타깃 `r+26.5`, boss `r+27`/`r+22`) · 라벨 `림+8.6` 유지 · ④ **보스 팝업**: `bossTarget` 점수 팝업 `y = clamp(232..300)`(=260.3) · `x = clamp(보스±86)` + 같은 쪽 기존 팝업 `life = min(life, age+0.008)` 즉시 소멸 · `bossDamage`는 `bdSeq` 기준 재배열 **최대 3개 · 22 world 간격 · `y ≥ 214`** · ⑤ **VFX 공용 헬퍼 `drawVfxSheet(kind,x,y,size,vk,{growFrom,growTo,alpha})`**: `f = vk×(N−1)` → `f0=floor, f1=min(f0+1,N−1), t=smoothstep(f−f0)` · 현재 `alpha×(1−t)` + 다음 `alpha×t` 겹침 · ease-out 팽창 `g0+(g1−g0)(1−(1−vk)^2.2)` · `vk>0.55`에서 `alpha 1→0` · `imageSmoothingEnabled=false` · 통계 `R.vfxDrawStats{calls,blended,kinds}` · `DOTBURST_LIFE 0.24` · dotburst 잔여 스파크 5개(72° 결정적 분산 · `#F3C052`/`#FF8A3D` · `vk>0.28`부터 바깥 확산) · `R.bumperBadgeDy/targetBadgeDy/lvBadgeHalfH` 검증용 노출 · `warmGlyphs` 힌트 9.5px 갱신 |
| `physics.js` | ① **발사 편향**: `MIN_LAUNCH_SPEED = 1300` · `LAUNCH_VY_JITTER = 0.06` · `GATE_EXIT_VX_MIN/MAX = 40/80` · `firePlunger`: `v = clamp(v×(1+(rand×2−1)×0.06), MIN_LAUNCH_SPEED, MAX_SPEED)` · `updateLaneGate` 닫힘 분기에서 `b.vx += ±(40..80)`(속도 상한 클램프, 이벤트에 `bias` 기록) · ② **벽 끼임 포켓 제거 `patchPockets()`**(`_applyArtScale` 직전): Stage 3 좌측 아치 외벽↔첫 안내 레일 상단 사이 데드엔드 채널(폭 25.8 · 공 지름 20) 입구를 가로벽 `[[84.0,69.3],[100.6,88.2]]`으로 차단 · Stage 2 좌측 윙 패널 끝 ↔ 외벽 틈을 21.1→31.5로 확장(윙 끝 3점 `x 35.3/32.5/32.0 → 44.5/41.0/40.2`) · ③ **스톨 넛지 3단 에스컬레이션**: 재끼임 간격 `STALL_TIME×0.55`, 1단 `(90,−160)` · 2단 `(200,−300)` · 3단 `(420,+160)` 중앙 방향 강제 탈출 · `freeT>1.2s`에만 단계 리셋 · `nudge` 이벤트에 `level` · ④ 롤오버 `+40점`·`vx ±55` 유도·아웃레인 틈(16.0/22.0)·게이트 조기 폐쇄 규칙(`x<dx−28`) 불변 |
| `collision.js` | ① `activateMultiball`: `wasActive` 분기에서 `mb.target` 상향 후 `while (balls.length < min(cap, target))` 부족분만 `spawnExtraBall`(최대 4회 가드) → `spawned>0`이면 `multiballSupplement{target,spawned}` 플래시(점수 보너스 없음), `spawned===0`이면 기존대로 `TUNE.multiballRecompense(+300)` + `multiballExtend` · ② 보스 팝업 기준점: `hitTarget` boss `y = t.y − 40` · `damageBoss` `topY = bt.y − bt.r − 20` · ③ 정예 기믹 계측 `run.eliteGimmick{armorBreaks,armorDestroys,armorBonus,seqSteps,seqCompletes,seqBonus}` |
| `game.js` | `startNode`에서 `run.eliteGimmick` 초기화 |
| `main.js` | `playSounds`: `multiballSupplement`·`multiballExtend` → `'multiball'` 사운드 매핑 |
| `bench.js` | 벤치 CSS `body.bench-b #hud, body.bench-b #bottomHud` → `body.bench-b #hud`(삭제된 id 정리) |
| `README.md` / `BACKLOG.md` | README 제목·v2.1.6 요약·검증 갱신(`현재 v2.1.6 도 1.5`) · BACKLOG §26 추가 |
| 변경 없음 | `effects.js`·`synergy.js`·`rewards.js`·`v2data.js`·`minicards.js`·`starfallArt.js`·아트 23종·`s_*` 5종 |

---

## 2. 요구사항 반영 확인

### [1] 상단 1줄 통합 스트립(~28px) + 하단 ACTIVE CHALLENGE 바 삭제
- `#bottomHud`/`#chCard`/`#bottomRow`/`#mchip` **DOM·CSS 완전 제거**(gate S1-1 · PW P1-1).
- 390×650 실측: HUD **70px**(1줄 20 + 목표줄 20 + 스트립 28 + 보더) · 스테이지 top **70** = HUD bottom(70) → 아치·배지 가림 0 · 플리퍼 최대 y **623.8 < 650** · 가로 넘침 0. 390×712: HUD 70 · stage 642 · archTop 99.0 · flipMax 683.0 < 712. 390×844: stage 774 · archTop 99.6 · flipMax 695.2 < 844.
- **스트립 구성**: `[● 별꽃 2/3] [● 파동 2/3] [+1] … [도감]`(스크린샷 `02-stage1-chips-active-650.png`) · 보유 0개: 빈 칩 없이 **`보유 조합 없음` + `도감`만**(`01-stage1-normal-650.png`) · 정예 보유 0개: `장갑 2타 +600 · 순차 1→2→3 +1,000` 1줄(`03-stage1-elite-650.png`).
- **pointer-events**: `#effectChips` none · `#chipsRow` none · `.chip` auto · `.mcodex` auto (PW P1-3/2-3) · 칩 `pointerdown` stopPropagation → 플리퍼 오발동 0(PW P3-4).
- **3상태**: 진행 전진 → `data-state=progress` + `chMintPulse 240ms` 로그 mint(PW P2-4) · 달성 직전(S13 timeLeft 1.2s) → `data-state=urgent` · `::before/::after` content `''` · `chPip 260ms steps(2)` · 5px(PW P4-1) · CLEAR → `data-state=clear` · `prog=CLEAR` · `chGoldPulse` 로그 clear ≥1(PW P4-2). `shadowBlur` 0.
- **칩 상세 팝업**: 스트립 바로 아래 `top = hud.bottom + 5`(실측 75px) · 폭 화면−16 · 하단 203 < 플리퍼 상단(≈573) → 아치·플리퍼 최소 침범 · `조건/효과/범위/현재` 모두 노출 · ✕ 닫기(`06-chip-detail-650.png` · PW P3-1~5).
- `#app { padding-bottom: env(safe-area-inset-bottom) }` · 캔버스 뷰는 남은 높이 전체(70→650 등)로 자동 재계산.

### [2] 보스전 팝업/타이틀 분리
| 팝업 | 기준 | 실측(PW P8) |
|---|---|---|
| `-10 HP` | 보스 위 고정열 · `collision.damageBoss` y = `보스.y − r − 20` = **260.3** · 렌더 재배열 **최대 3개 · 22 world 간격 · `y ≥ 214`** | `[216.3, 238.3, 260.3]` · 상단 팝업 상승 후 중심 206.3 → 글자 위끝 ≈196.8 > 타이틀 명판 아래끝 **190**(겹침 0) |
| `COMBO ×N` / `+점수` | 보스 좌/우 바깥 `x = 보스.x ± (r+66)` = **138.7 / 310.7** · `y = 보스.y − 40` = **260.3** · 같은 쪽 기존 팝업은 다음 프레임 즉시 소멸 | 좌 1 · 우 1 동시 표시(`aliveHitsPerSide {L:1,R:1}`) · WEAKPOINT 라벨(y 322~349)과 세로 50+ world 분리 · 중복 0 |
- quickjs(C2-1/2): `damageBoss` 5회 모두 y=260.3 · `hitTarget` 4회 `x=310.7/138.7/310.7/138.7`, `y=260.3`, 좌우 번갈아.
- 스크린샷 `04-boss-battle-popups.png`(부록 `07-vfx-crossfade-650.png`에 도트 폭발 진행 3단 육안 확인).

### [3] 일반전 기물 배지 간격 · 롤오버 유지 · 도감 스크롤 하단 여백
- **간격**(world, CSS 환산 ≥2px): s1/s3 = 림 위 라벨 `림+8.6` → 라벨 위끝 여유 `(8.6−5.4)×s` ≈ **2.2~2.3 CSS px** · 라벨 아래끝→LV 배지 위끝 `(배지dy−halfH)−(림+14.0)` ≈ **≥2.0 CSS px** · s2 = 픽셀 플레이트 아래끝(범퍼 `r+26.8`, 타깃 `r+11.5`) → 배지 위끝 **≥2.0 CSS px** · boss = 베이스 아래끝(범퍼 `r+4.7`, 타깃 `r+12.0`) → 배지 위끝 **≥2.0 CSS px**. PW `L*-1/2` 전 스테이지·전 정예·보스 PASS.
- **롤오버 2개 유지**: `table.rollovers` s1~s3 각 2개(s4 0) · 통과 시 `rollover` 이벤트 `vx = +55`(중앙 방향) · `resolveEvents` 점수 **+40**(quickjs C3-1/2). 삭제/숨김 0.
- **도감 스크롤**: `#codexBody { padding-bottom: calc(44px + env(safe-area-inset-bottom)) }` · 끝까지 스크롤 후 마지막 카드 `L27 프리즘 개화`의 `범위 공별+테이블 [ball/table]` 행 하단이 컨테이너 하단보다 43px 위(650) / 712·844도 PASS · `atBottom true`(`05-codex-bottom-650.png` · PW P5-1~5 · V712-4 · V844-4).

### [4] `길게 눌러 발사` 이동 + 픽셀 화살표
- 배치: 분리벽 −4px 우측 정렬(9.5px 필 · pad 4.5) · 타깃 LV 배지 아래끝 +2px 밴드 · 타깃 **본체·배지**와 rect-circle/rect-rect 충돌 0 · **슬링 세그먼트**와 거리 5 미만 접촉 0(보스는 슬링 윗선 −6px 상향 배치) · 라벨 `hx1 ≤ dividerX − 0.5`. 4스테이지 일반·정예·보스·3뷰포트 모두 PASS(PW H*·VB*).
- 픽셀 화살표 ↘: 레인 안(`dividerX+11` 시작 · 스프링 게이지 `dividerX+3.2~9.1` 오른쪽) · 공 위(`ay1 < ball.y − 10`) · 7×7 도트(아웃라인+시안 2패스) — 4스테이지·3뷰포트 PASS.

### [5] 일반전 우측 드레인 — 보이는 황동 차단 구조물
- `kind==='normal'`(보스 제외)만 `bgCanvas`에 베이킹: 기둥 오른쪽 면(`post.x+post.r−2`)~외벽(`post.x+post.r+gap`) · `rightOutlaneGap = 16.0` world와 정확히 일치(quickjs C5-1: `gap==16.0`, 기둥·외벽 틈 통과 **0/8**) · 정예 22.0 개방 **8/8** · 보스 게이트 없음.
- **배경 픽셀 실측**(PW P6-2 · 390×650@2x): 일반전 게이트 중앙 `rgb(196,164,96)` **lum 166** vs 정예전 같은 위치 `rgb(19,32,46)` **lum 30** → +136(황동 구조물이 실제로 그려짐).
- **전환 즉시 갱신**(PW P6-3): `elite → normal` 전환 시 `R.lastOutlaneGate` 복원 · `bgRebuilds` 증가 · `tableLayoutSig`에 `kind` 포함(정적 S5-2).
- 정예(`03-stage1-elite-650.png`) 우측 드레인 열림(구조물 0) · 일반(`01-stage1-normal-650.png`) 황동 바리케이드(이빨 3·슬랫 4·골드 빔·리벳 4·민트 램프) 가시.

### [6] 첫 발사 드롭 궤도 랜덤 편향
- `firePlunger` vy ±6%: 풀차지 2100 ×60회 → 1974.8~2200(**±5.4% 실측 분포**, avg 2094.7) · 모두 `MIN_LAUNCH_SPEED(1300)` 이상 · 약한 입력 300 ×20회 → 전부 **1300**(하한 클램프).
- 게이트 통과 직후 `vx ±40~80`: s1 −71.2~+79.1 · s2 −76.6~+73.8 · s3 −77.9~+79.8 · s4 −75.3~+75.9.
- **20회 발사 실측(스테이지별, quickjs)**: 풀차지 아치 상단 도달 최고 y(`maxMinY`) 23 / 32 / 157 / 140 (<170) · 필드 진입 20/20·20/20·17/20·20/20 · **게이트 조기 폐쇄 0 · 게이트 정체 0 · OOB 0 · NaN 0** · 약한 발사(300→1300) 20회도 조기 폐쇄 0 · 정체 0 · maxMinY 27/33/159/143 · 진입 20/16/16/20.
- **첫 bumper/target 충돌 위치 x 분산(봇 30회, 충돌점 x)**:
| 스테이지 | n(30) | min~max | 평균 | 표준편차 | 종류 |
|---|---|---|---|---|---|
| Stage 1 | 16 (3판 노히트) | 146.7~319.2 (범위 172.5) | 233.4 | **55.0** | bumper 7 · target 9 |
| Stage 2 | 30 | 134.5~342.3 (범위 207.8) | 174.5 | **40.3** | bumper 4 · target 26 |
| Stage 3 | 28 (2판 노히트) | 127.2~345.2 (범위 218.0) | 258.1 | **76.0** | bumper 22 · target 6 |
| Boss | 27 (3판 노히트) | 114.9~311.5 (범위 196.6) | 192.8 | **74.8** | bumper 18 · target 9 |
(Stage 2는 아치 아래 타깃 1이 낙하 경로에 넓게(r 17.5) 있어 30판 중 26판이 타깃에 먼저 닿고 충돌점도 왼쪽 가장자리(160~161)에 몰리는 경향이지만, 나머지가 134.5·192.9·225.5·342.3 등으로 흩어져 범위 207.8. 노히트는 8초 내 bumper/target 미타격(드레인·레인 복귀) 수.)

### [6-보강] 발사 편향 후 드러난 영구 벽 끼임 포켓 제거 (v2.1.5 이전부터 존재)
- **원인 실측**: 편향 없는 v2.1.5 기준 첫 발사 40회 중 Stage 3 **25회**가 좌측 아치 안쪽 데드엔드 채널(폭 25.8, 공 지름 20)에 영구 갇힘(30초간 넛지 14회에도 탈출 0) · Stage 2 **5회**가 좌측 윙 패널 끝↔외벽 틈(21.1)에 낌. 같은 봇의 중간 시뮬에서 P3 일반 타임아웃 8/10의 주 원인이었다.
- **수정**: Stage 3 채널 입구 가로벽(`[[84.0,69.3],[100.6,88.2]]`) · Stage 2 윙 끝 틈 21.1→31.5(아트는 그대로, 물리면만 조정) · 스톨 넛지 3단 에스컬레이션(final `vx=420·vy=+160` 중앙·아래).
- **결과**: 60회 ×4스테이지(12초) 영구 끼임 **0** · 20회 ×4스테이지 trap **0** · v2.1.5 대비 P3 normal 클리어 **3/10 → 9/10**, 타임아웃 8→0.

### [7] 멀티볼 S11(2공) → R19/L27(목표 3공) 공 1개 보충
| 케이스 | 결과 |
|---|---|
| S11 발동 → 2공 · R19 재발동 | **3공** · `target 3` · flash `multiballSupplement{target:3, spawned:1}` · 점수 변화 **0** |
| 이미 3공(캡) 상태에서 재발동 | 공 **3 유지(추가 0)** · **+300** · 시간 연장 +(duration, 실측 +1.0s) · flash `multiballExtend{spawned:0}` |
| 새 R19 발동 | 3공 · 새 S11 발동 2공 |
| cap 초과 요청(5) 20회 반복 | 초과 0 · peak 3 · final 3 · `maxBallsSeen` 3 |
| S11→R19→L27 체인 | 3 · 3 · maxBalls 3 |
- 60판 시뮬 `maxBalls` ≤ 3 · `S11+R19` 시너지 등 기존 로직 불변.

### [8] Phase 1~3 일반 vs 정예 각 10판 시뮬 (총 60판 · quickjs `gate_v216_result.json`)
- 조건: 동일 봇(플리퍼 캐치·자동 재발사 1500~2100) · Phase별 동일 보유 효과(P1 없음 · P2 `N01,S13` · P3 `N01,S13,R19`) · 목표 일반 5,000/7,500/13,000 vs 정예 9,000/17,000/20,000 · 최대 60초.

| 모드 | 평균 | 최저 | 최고 | 클리어 | 실패 | 타임아웃 | stuck/NaN/OOB | avgTime |
|---|---|---|---|---|---|---|---|---|
| P1 일반 | 4,218 | 1,125 | 5,655 | 7/10 | 3 | 0 | 0/0/0 | 24.6s |
| P1 정예 | 7,654 | 2,425 | 9,345 | 5/10 | 5 | 0 | 0/0/0 | 24.9s |
| P2 일반 | 5,534 | 1,350 | 7,783 | 4/10 | 5 | 1 | 0/0/0 | 24.6s |
| P2 정예 | 14,976 | 7,468 | 18,695 | 5/10 | 2 | 3 | 0/0/0 | 38.3s |
| P3 일반 | 12,899 | 10,145 | 13,488 | 9/10 | 1 | 0 | 0/0/0 | 34.3s |
| P3 정예 | 20,462 | 20,053 | 21,678 | 10/10 | 0 | 0 | 0/0/0 | 36.8s |

- **정예 기믹 평균 기여(1판당)**: P1 장갑 **780**(파괴 13회·7,800점 → 1.94회/판 → 1.94×600? 실측 13×600=7,800/10=780) · 순차 **1,940**(단계 41·완성 3 → 19,400점/10) · 합 **2,720** — P2 장갑 **1,560**(26회) · 순차 **4,720**(단계 78·완성 16) · 합 **6,280** — P3 장갑 **3,480**(58회) · 순차 **4,300**(단계 80·완성 11) · 합 **7,780**.
- 해석: 정예는 목표가 높아 판이 길어져 평균 점수는 일반보다 크지만 클리어 수는 P1 5≤7, P2·P3는 정예가 1판씩 많음(5 vs 4 · 10 vs 9) — 표본 10판 변동과 기믹 보너스(1판당 2,720~7,780점)의 보조 영향. P2/P3 일반 타임아웃은 남아 있으나 포켓 제거 전 같은 봇 중간 측정의 P3 일반 타임아웃 8/10·클리어 2/10 → 이번 0/10·9/10으로 개선됐다.

---

## 3. 추가 지시 — 4프레임 VFX 매끄러운 보간 (`#73285`/`#73290`/`#73303`)
- **`DOTBURST_LIFE 0.36 → 0.24s`**(프레임당 ≈0.06s) · `spawnDotBurst` `seed` 난수 추가.
- **공용 크로스페이드 헬퍼 `drawVfxSheet(kind,x,y,size,vk,{growFrom,growTo,alpha})`** 를 `ART.VFX_N` 다중 프레임 시트 전부에 적용:
  - `f = vk×(N−1)` → `f0=floor`, `f1=min(f0+1,N−1)`, `t = f−f0`, `s=smoothstep(t)=t²(3−2t)`
  - 현재 프레임 `alpha×(1−s)` + 다음 프레임 `alpha×s` 겹침
  - ease-out 팽창 `g0+(g1−g0)×(1−(1−vk)^2.2)` — explosion **0.85→1.22** · chaos **0.90→1.15**
  - 후반 `vk>0.55`에서 `alpha 1.0→0.0` 감쇠
  - `imageSmoothingEnabled=false` · `drawImage/fillRect` 만 · `shadowBlur` 0
- **실제 적용된 VFX 시트 종류(render.js가 프레임 시트로 그리는 모든 VFX)**:
  1. `explosion` — `art_vfx_explosion_0~3.webp` (`dotburst`: 보스 약점·강한 충돌·연쇄 폭발·시설 레벨업 등) + 잔여 골드/오렌지 스파크 5개 동기화(72° 결정적 분산 · `vk>0.28`부터 확산 · 크기 3.2→1.4 world · `vFade` 연동)
  2. `chaos` — `art_vfx_chaos_0~3.webp` (L26 카오스 리액터)
  - (`art_vfx_bumper_0~3.webp` 는 `starfallArt.js` 로더에 남아 있으나 v2.1.6 현재 render.js가 그리는 프레임 시트 경로 없음 — `ART.vfx(` 직접 호출은 헬퍼 안 `f0·f1` 2회뿐)
- 검증: PW P9(`vfxDrawStats.kinds {explosion:6, chaos:6}` · `blended 10/12` — 후반 페이드 끝 2프레임 제외 전부 블렌드 · `vfxLife 0.24`) · 보스 04 캡처에서 폭발 프레임(링) + 팝업 공존 확인 · `07-vfx-crossfade-650.png`에 진행 3단(0.03/0.09/0.155s) 동시 노출 · bench D 성능 영향 없음(`R p95 0.4 / max 0.6~1.1ms · over20ms 0`).

---

## 4. 검증 요약

### quickjs `gate_v216.py` — 74/74 PASS
- 정적 S: 스트립 DOM/28px/pointer-events/빈 상태/3상태 CSS/`#chipPop` 상단 기준/safe-area/도감 padding · `shadowBlur` 코드 0 · `MAX_DPR=1.5` · `imageSmoothingEnabled=false` · 차단 게이트 normal 전용·`\|k` 서명 · 보스 214/3/22 · VFX 헬퍼·`DOTBURST_LIFE 0.24`·스파크 · 롤오버 2개.
- 로직 C: 멀티볼 보충·캡(5) · 발사 편향·약한 발사·아치 도달·궤도 분산(4스테이지 ×30봇)·영구 끼임 0(4×20)·롤오버 +40/±55 · 아웃레인 틈 normal 0/8·elite 8/8 · 보스 팝업 좌표 · 60판 시뮬.

### Playwright `pw_v216.py` — 112/112 PASS (390×650 · 390×712 · 390×844 · dpr 2)
- 에셋 전부 200 OK(>=40개) · 콘솔/페이지 에러 **0** · 타이틀·지도 fit · 가로 넘침 0 · 하단 바 없음 · 스트립 실측 · 칩 3상태·상세 팝업·도감 끝 `[table]` 잘림 0 · 일반/정예 픽셀 비교(lum 166 vs 30) · elite→normal 즉시 복원 · 힌트/화살표/배지 간격 4스테이지 · 보스 팝업 6종 검사 · VFX 블렌드.
- **bench D 30초**(390×844@2x): 표본 1,801 · rAF 60Hz · 간격 min 16.5 / p50 16.7 / p95 16.8 / max 16.8ms · **over20ms 0** · P p95 0.2 / max 0.2ms · **R p95 0.4 / max 0.6ms** · U p95 0.1 / max 0.2ms.
  - ※ 전체 스위트 첫 실행에서 1프레임 33.4ms(2×vsync) 스파이크 1건이 환경 요인으로 1회 발생, bench 단독 2회 재실행 + 최종 스위트 실행 모두 0건.
- **스크린샷 7장** (`tmp/starfall-v216/`):
  1. `01-stage1-normal-650.png` — 상단 스트립 빈 상태(빈 칩 없음), 우측 드레인 황동 차단 구조물, `길게 눌러 발사` + ↘ 화살표, LV.1 배지 간격, 롤오버 2개
  2. `02-stage1-chips-active-650.png` — `[● 별꽃 2/3] [● 파동 2/3] [+1] [도감]` + 하단 바 없음
  3. `03-stage1-elite-650.png` — 정예 우측 드레인 열림(구조물 없음) + 정예 안내 1줄
  4. `04-boss-battle-popups.png` — 타이틀↔`-10 HP` 분리 · WEAKPOINT↔좌/우 `COMBO ×N/+점수` 비중첩
  5. `05-codex-bottom-650.png` — 도감 끝까지 스크롤, 마지막 카드 `범위 [ball/table]` 안 잘림
  6. `06-chip-detail-650.png` — 칩 탭 상세 팝업(스트립 바로 아래 · 플리퍼 비침범)
  7. `07-vfx-crossfade-650.png` — 도트 폭발 3단 진행(프레임 전환·팽창·잔여 스파크) 육안 확인용

---

## 5. 배포 · GitHub
- `mini-app list` seen `pDGVMX2eWRuOJ_JHk8yqUACAa6-QQlkHrm6Ol54f_Yaw` → `mini-app update 0c654c5f-… --file mini-apps/pinball-roguelike/index.html --seen …` → `updated` · 제목 `STARFALL GARDEN v2.1.6` · 45파일 전송(README/BACKLOG는 형식 제외) · 저장 값 2개 유지 · CLI가 업로드 바이트 일치 확인.
- `mini-app pull … --out tmp/starfall-v216/pulled-index.html` md5 **`40aef8f080b7a50ab4a52cc5ecb4afbb`** = 로컬 `index.html` md5 3자 일치.
- GitHub `repos/mini-app-lab` `origin/main`: 코드+리포트 커밋 **`7e7482f`** — `prototypes/pinball-roguelike-v1/` 10파일 수정 + `prototypes/pinball-roguelike-v1-tests/{gate_v216.py, gate_v216_result.json, pw_v216.py, results_pw_v216.json}` 추가 + `reviews/pinball-roguelike-v2-1-6-report.md` · `phase1/` diff 0줄 · 이 문서의 커밋 SHA 기록 커밋이 직후 이어진다.

## 6. 알려진 한계 · 잔여
- iOS 실기 WKWebView 체감(스크롤 멈춤·터치·발열)은 이번에도 Chromium 헤드리스 실측까지다 · `env(safe-area-inset-*)` 실제 값 미검증(0px 기준).
- Stage 2는 첫 충돌이 타깃 1 왼쪽 가장자리에 몰리는 경향(std 40.3 · 30회 중 26회 target) — 아치 낙하 경로 위 넓은 타깃(r 17.5) 때문이며 편향 범위(±40~80) 안에서 더 흩으려면 게이트 편향을 키워야 한다.
- Stage 3 보스/일반 아치 데드엔드 채널은 물리 가로벽으로 막았다 — 배경 아트에는 채널이 그대로 보이므로 그 부위에 공이 닿으면 보이지 않는 벽에 튕기는 느낌이 아주 드물게 날 수 있다(채널 진입 자체가 불가).
- 정예 기믹 보너스로 정예 클리어가 일반보다 높게 나온 Phase가 10판 표본에서 P2·P3 각 1건(5>4, 10>9) — 목표 점수 재조정은 후속 밸런스 검토 대상.
- `04-boss-battle-popups.png`의 WEAKPOINT 라벨은 배경 아트에 그려져 있고, 약점 적중 도트 폭발이 그 위를 잠깐 덮는다(전투 연출상 정상 · 팝업 겹침과 무관).
