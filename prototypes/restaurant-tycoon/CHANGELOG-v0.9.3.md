# 망한 가게 살리기: 타이쿤 — v0.9.3

(2026-12-28) 주방 어색한 빗자루 4장 삭제 · 튜토리얼 미세 위치 2건 · 무손실 용량 다이어트.

- 배포 페이지: `782,341 B` · sha256 `53c3181c186f51d8ff2ede003043db326bb4671569411d68fef7ed67eb91b4e1`
- 26색 감사: `CLEAN: True` (`css/hex/rgba/png outside 0`)
- Playwright 전수 검증: **220 / 220 PASS · FAIL 0** (390×844 + 1280×800, 콘솔·페이지 에러 0)

## 주방 빗자루 삭제 (4장 전부)
- **깔끔한 주방 `kitchen_day` / `kitchen_night`**: 냉장고 왼쪽 앞 허공에 뜬 것처럼 서 있던 **노란 빗자루(그림자·손잡이 포함 266px) 삭제**. `diorama-v070/_src/gen_diorama11.py`의 `k_equip`에서 `mop` 항목만 빼고 같은 원본 소스로 재생성 → 변경 픽셀은 `(232,156)~(246,192)` 빗자루 영역 266px뿐, 바닥 체크 타일 패턴까지 원형 그대로 복원(그 외 픽셀 diff 0).
- **0단계 망한 주방 `kitchen_rundown_day` / `kitchen_rundown_night`**:
  - 오른쪽 벽 위로 삐져나와 떠 있던 **큰 빗자루 삭제** — `draw_broom` 제거, 벽·선반·타일 원형 복원 (`(279,104)~(297,162)`, 324px day / 323px night).
  - 냉장고 왼쪽 앞의 **노란 빗자루도 동일 삭제** (`(232,156)~(246,192)`, 266px) — 빗자루 없는 새 `kitchen_day/night` 위에 같은 오버레이를 재합성.
  - 종이박스·삐뚤어진 메모/영수증·마스킹테이프·우유 크레이트·양념통·쟁반·행주·조리도구 꽂이·바닥 잔금 3개·낡은 매트는 그대로 유지 (빗자루 두 영역 밖 diff 0).
- 아트 원본 `art/tycoon/kitchen/`: `kitchen_day.png` `kitchen_night.png` 신규 + `kitchen_rundown_day/night.png` 갱신.
- 4× 확대 확인 컷: `tmp/restaurant-tycoon/v093/zoom_right_clean.png` · `zoom_right_rundown.png` (night: `zoom_right_clean_night.png` · `zoom_right_rundown_night.png`).

## 튜토리얼 미세 위치 2건
- **`3/6` `집중할 사업 방향`**: 스포트라이트 구멍(`#popBody [data-targ-row="1"]`) 왼쪽에 **6px 여유**를 줘(링 테두리 3px + inset 그림자 2px를 상쇄) `집` 글자 왼쪽 1~2px 클리핑 제거. 링 x `34 → 28`, 오른쪽 끝·3개 방향 버튼 포함 범위는 그대로.
- **`6/6` 닫기(`×`) 스포트라이트 말풍선**: 메뉴 상세 제목 줄(`#menuDetail .m-head`)을 가리지 않도록, 제목 줄이 화면에 보이면 말풍선을 **그 아래 8px부터** 배치(`by = max(기존, m-head.bottom + 8)`). 검증(390×844): 말풍선 top `222` vs 제목 줄 bottom `214` — `새우 크로켓버거` 제목·NEW 배지 온전히 보임. 제목이 스크롤로 위로 사라진 상태에선 기존 위치 유지.

## 무손실 용량 다이어트 (`987,372 B → 782,341 B`, −205,031 B / −20.77%)

| 구간 | v0.9.2 | v0.9.3 | 증감 |
|---|---:|---:|---:|
| **총 용량** | **987,372** | **782,341** | **−205,031 (−20.77%)** |
| `ASSET_B64` (20키, 24→20) | 288,169 | 149,321 | −138,848 |
| `FAC_B64` (9키) | 32,569 | 11,845 | −20,724 |
| `SPR_B64` (15키) | 22,554 | 8,982 | −13,572 |
| `CUT_B64` (1키) | 8,940 | 3,060 | −5,880 |
| `ICON_B64` (12키) | 15,487 | 6,771 | −8,716 |
| CSS `<style>` | 135,632 | 126,642 | −8,990 |
| JS 코드 (내장 PNG 제외) | 476,377 | 468,076 | −8,301 |
| head/body/tail | 7,639 | 7,639 | 0 |
| 내장 PNG 원본 합 (57장) | 274,936 | 134,184 | −140,752 (−51.2%) |

- **미사용 구버전 배경 4키 제거**: `hall_day` · `hall_night` · `exterior_day` · `exterior_night` (코드 참조 0회 grep 확인, `ASSET_B64` 24→20키). `drawBase` 폴백 `zoneImg[zone+'_day']`는 이제 없는 키라 실제 테마 기본 맵(`hall_rd_day` / `ext_rd_day` / `kitchen_day`, night도 동일)으로 교체.
- **57장 전부 무손실 인덱스 팔레트 PNG로 재압축**: 정확한 RGBA 팔레트(최대 28색, 투명 픽셀 RGB까지 보존 → PLTE+tRNS) + bit depth 자동(≤16색 4bit 등) + Pillow optimize + **zopfli PNG**.
  - 리압축 후 디코딩 RGBA 바이트 **전 픽셀 완전 동일** 검증(변경 PNG 53장 + 새 주방 4장 = 57장), IHDR color type 전부 3(indexed).
  - 새 주방 4장도 같은 파이프라인: `kitchen_day` 4,982 B · `kitchen_night` 4,982 B · `kitchen_rundown_day` 5,844 B · `kitchen_rundown_night` 5,843 B.
- **미사용 레거시 CSS 94개 규칙 제거 (−8,990 B)**: 코드 어디에도 없는 클래스 65종(동적 조합 `pb-*`·`pr-*`·`rg-*`·`rep-2/3`·`k-*` 등은 코드 검사로 제외) — `hud-day/cash/guests`·`vsep`·`hire-*`·`st-dot`·`xp-*`·`rp`·`tier-label`·`tut-tipbox`·`gc-glow/info/new/qmark/sp/grey/must`·`receipt-sheet/actions`·`menu-lock`·`crisis-name` 등.
- **미사용 JS 헬퍼 18개(3,748 B) + 미사용 const 8개(562 B) 제거**: 참조 0회인 `facAnyLv` `facDefOf` `facCostFor` `hexMix` `wordOfMouthValue` `actorOf` `pushHint` `regTimeFor` `identityLine` `identityNote` `starStr` `lightParams` `setPaused` `menuIconName` `menuLockRow` `crisisCardHtml` `fPct` `gcWrap` · `EXPANSION_SLOTS` `G_BULB` `G_SPARK` `HIRE_POOL` `IPAL_STAR` `ORDER_LINES` `SEAT_OFF` `ZONE_LABEL`.
- **중복 장식 구분선 주석 68줄 제거 (−4,391 B)**: `// ============…` 한 줄짜리 구분선만 제거, 섹션 제목 주석은 유지. 난독화·과격한 minify 없음(가독성 유지).

## 검증 · 산출물
- 26색 감사: `tmp/restaurant-tycoon/v093/audit_v092.py`(동일 스크립트) `--html .../index-v093.html` → `audit-v093.json` · `CLEAN: True`
- Playwright: `tmp/restaurant-tycoon/v093/verify_v093.py` · `verify_v093.log` · `verify_v093_result.json` (**220 PASS / 0 FAIL**, 에러 0)
  - v0.9.2 스위트 207개 + v0.9.3 신규 13개(버전·3/6 여유 패딩 2·6/6 말풍선 2·다이어트 8): 페이지 <800KB · 구키 제거 · 폴백 교체 · 57장 전부 indexed · 무손실 픽셀 동일 · 주방 4장 생성 아트와 픽셀 동일 · 빗자루 bbox 노란 픽셀 0 · 브라우저 57장 로드.
  - v0.9.2의 `gacha cutin` data URL 길이 하한(>5000)은 무손실 리압축으로 8,940→3,060이 된 것에 맞춰 >2000으로 조정(이미지 144×48·`쾅!` 동일).
- 빌드: `tmp/restaurant-tycoon/v093/build_v093.py` (v0.9.2 라이브 백업 `index-v092-backup.html` 위에 적용) · `diet_report.json`
- 주방 생성: `tmp/restaurant-tycoon/v093/clean_src/gen_diorama11.py`(`mop` 제거판 → `clean_out/`) · `gen_kitchen_v093.py`(`draw_broom` 제거판 → `kitchen_out/`)
- 핵심 스크린샷 (`tmp/restaurant-tycoon/v093/`): `08-tutorial-3-spotlight.png` · `08c-tutorial-3-zoom.png` · `19-tutorial-6-close.png` · `40-kitchen-rundown-day.png` · `41-kitchen-rundown-night.png` · `42-kitchen-theme-F-clean.png` · `42b-kitchen-theme-L-clean.png` · `zoom_right_clean.png` · `zoom_right_rundown.png` · `before_after_kitchen_day_2x.png` · `before_after_kitchen_rundown_day_2x.png`
