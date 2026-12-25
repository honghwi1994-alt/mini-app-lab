# 관계 메모리 — 사하로프 에디션 3화면 시안

- 레퍼런스: Andrei Sakharov Digital Library (갤러리 화이트 `#FAF9F5`, 좌측 세로 마진 선, 대형 세리프 소개문, 원형 4개 색인, 얇은 가로 카테고리 필터, 2열 아카이브 그리드)
- 사진 없는 대체 장치 3가지: 타이포그래피(이름·날짜), 대화 원문 인용, 인물별 뮤트 포인트 컬러(브릭 `#9E4434` · 슬레이트 `#365573` · 세이지 `#446350`)

## 시안 파일
- `reviews/sakharov-mockup/01-sakharov-home.png` — 홈 (아카이브 라이브러리)
- `reviews/sakharov-mockup/02-sakharov-person.png` — 인물 상세 (에디토리얼 아티클 뷰)
- `reviews/sakharov-mockup/03-sakharov-review.png` — 기억 검수 (아카이브 감정 카드)
- `reviews/sakharov-mockup/strip-sakharov.png` — 3장 나란히 비교 시트

## 실제 앱 반영 시 함께 묶을 확정 사항
- `.zip` 통째 업로드 지원 (카톡 1MB+ 분할 zip 자동 해제)
- `firstChatDate` 원본 첫 줄 날짜 저장 + `N년 M개월째` 표시 (압축 전 원본 기준)
- 카드 날짜 강조 + 경과 표시(`4개월 전`) / 가로 타임라인은 인물 상세 상단에만
- 기기 내 강한 단서 필터(토큰 0)로 긴 대화 압축 후 분석
