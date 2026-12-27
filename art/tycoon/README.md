# 타이쿤 도트 에셋 (v0.1 초안)

- 팔레트: `palette/palette.json` (20색, GPT Vintage American Diner v1.1)
- 규격: `../STYLE-tycoon.md` — 타일 32×16, 2방향, 발 위치 = 바닥 아래 꼭짓점
- 종류별 폴더: `tiles/`, `furniture/`, `characters/`, `icons/` — 각 폴더에 manifest.json과 preview.png
- 생성기: `tools/gen.py`, 전체 출력: `tools/build.py`. 실행: `python3 tools/build.py` (ROOT 경로는 실행 환경에 맞게 조정).

## 팔레트 v1.1 변경
20색 제한은 유지하면서 세 가지 슬롯을 교체했다.
- `#D56A5C` → 블루그레이 `#527C91`: 유니폼·의상 색상 확보
- `#E8C36D` → 세이지 `#C5D4D0`: 창문·유리의 밝은 면 확보
- `#A9A69A` → 중간 그림자 `#76594D`: 목재·가구 명암 보강

역할 재배치:
- 직원 셔츠: 블루그레이 / 앞치마: 딥 그린
- 손님 셔츠: 체리 레드·딥 그린·머스터드
- 유리: 세이지 / 크림 장식: 크림
- 금속: 크림 하이라이트와 짙은 그림자 조합

기존 PNG는 이전 팔레트 인덱스이므로 새 팔레트와 혼용하지 않는다. 반드시 `python3 tools/build.py`로 PNG·미리보기·manifest를 재생성한 뒤 검수한다.

## 상태
- 생성 스크립트의 팔레트·역할 정의 업데이트 완료.
- PNG 재생성 및 10×8 매장 조립 검수는 아직 미실행.
