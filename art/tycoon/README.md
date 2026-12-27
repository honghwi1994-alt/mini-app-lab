# 타이쿤 도트 에셋 (v0.1 초안)

- 팔레트: `palette/palette.json` (20색, GPT 빈티지 아메리칸 다이너 팔레트 v1.0)
- 규격: `STYLE-tycoon.md`(상위 `art/STYLE-tycoon.md`) — 타일 32×16, 2방향, 발 위치 = 바닥 아래 꼭짓점
- 종류별 폴더: `tiles/`, `furniture/`, `characters/`, `icons/` — 각 폴더에 `manifest.json`(파일, 크기, 차지 칸, 발 위치, 프레임)과 `preview.png`
- 생성기: `tools/gen.py`(그리기 함수·팔레트 빌드), `tools/build.py`(전체 출력). 실행: `python3 tools/build.py` (경로는 `/home/claude/push/art/tycoon` 기준이므로 필요 시 `ROOT` 수정)

## 팔레트 교체
- 기존 롤그라이트 기반 40색 팔레트는 사용하지 않는다.
- 실제 에셋 재생성은 tools/build.py를 실행해 20색 팔레트 기준으로 수행한다.
- 기존 PNG는 이전 팔레트 인덱스를 사용하므로 재생성 전까지 새 팔레트와 혼용하지 않는다.

## 상태
- 완료(초안): 타일 4, 가구 5, 캐릭터 26, 아이콘 5
- 한계: 캐릭터 얼굴이 단순하고 옷 디테일이 적다. 가구는 상자형 기본형이다. 검수·개선이 필요하다.
- 다음 작업자: `manifest.json`의 `notes`와 `preview.png`를 보고 개선하거나, 메뉴·설비·손님 추가를 이어서 만든다. 새 색은 팔레트 밖에 만들지 않는다.
