# 타이쿤 도트 에셋 (v0.1 초안)

- 팔레트: `palette/palette.json` (26색, GPT Vintage American Diner v1.2)
- 규격: `../STYLE-tycoon.md` — 타일 32×16, 2방향, 발 위치 = 바닥 아래 꼭짓점
- 종류별 폴더: `tiles/`, `furniture/`, `characters/`, `icons/` — 각 폴더에 manifest.json과 preview.png
- 생성기: `tools/gen.py`, 전체 출력: `tools/build.py`. 실행: `python3 tools/build.py` (ROOT 경로는 실행 환경에 맞게 조정).

## 팔레트 v1.2
20색 제한을 해제하고 재질·캐릭터 구분을 위해 26색으로 확장했다.
- 금속 회색 #A9A69A 복구
- 코랄 오렌지 #D56A5C 복구
- 밝은 머스터드 #E8C36D 복구
- 아이보리 앞치마 #D9C8AA 추가
- 피부 음영 #C58F78 추가
- 청록 의상색 #648C87 추가
- 중간 그림자는 #60443D로 조정해 중간 목재 #8B6550와 간격을 확보

직원은 블루그레이 셔츠와 아이보리 앞치마, 손님은 레드·그린·밝은 머스터드 계열로 구분한다. 금속·유리·음식의 역할색을 서로 혼동하지 않도록 유지한다.

팔레트 변경 후 반드시 `python3 tools/build.py`로 PNG·미리보기·manifest를 재생성하고 10×8 매장 조립 샘플을 검수한다.
