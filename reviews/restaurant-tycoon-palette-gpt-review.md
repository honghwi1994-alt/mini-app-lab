# GPT 팔레트 리뷰 — Vintage American Diner 26 v1.2

## 결정
20색 제한을 해제하고 26색으로 확장한다. 목적은 색상 수 자체가 아니라 금속·유리·앞치마·음식·그림자·캐릭터 의상을 명확히 구분하는 것이다.

## 새로 추가한 6색
| 이름 | HEX | 역할 |
|---|---|---|
| metal_gray | #A9A69A | 냉장고·오븐·금속 설비 |
| coral_orange | #D56A5C | 주황 음식·소스 |
| mustard_light | #E8C36D | 감자튀김·밝은 음식·손님 의상 |
| apron_ivory | #D9C8AA | 직원 앞치마 |
| skin_shadow | #C58F78 | 얼굴·피부 음영 |
| teal | #648C87 | 손님 의상 보조색 |

## 기존 색 조정
- shadow_mid: #76594D → #60443D. wood_mid #8B6550와 명도·색상 간격을 넓힌다.
- 기존 블루그레이·세이지·체리 레드·딥 그린·머스터드는 유지한다.

## 핵심 역할
- 금속: #A9A69A
- 유리: #C5D4D0
- 직원 셔츠: #527C91
- 직원 앞치마: #D9C8AA
- 손님 의상: #B7473D, #526B50, #E8C36D, #648C87
- 음식 오렌지: #D56A5C
- 중간 그림자: #60443D

## 전체 팔레트
| # | 이름 | HEX |
|---:|---|---|
| 0 | ink | #332923 |
| 1 | shadow | #493329 |
| 2 | wood_dark | #6B4A3A |
| 3 | wood_mid | #8B6550 |
| 4 | wood_light | #B58A68 |
| 5 | wall_shade | #C8B69A |
| 6 | wall | #E8D7B5 |
| 7 | floor_a | #D9C6A1 |
| 8 | floor_b | #B8A185 |
| 9 | cream | #F5EBDD |
| 10 | red_dark | #873B35 |
| 11 | red | #B7473D |
| 12 | blue_gray | #527C91 |
| 13 | mustard_dark | #A87932 |
| 14 | mustard | #D5A447 |
| 15 | glass_sage | #C5D4D0 |
| 16 | green_dark | #394B38 |
| 17 | green | #526B50 |
| 18 | shadow_mid | #60443D |
| 19 | skin | #E5C8B3 |
| 20 | metal_gray | #A9A69A |
| 21 | coral_orange | #D56A5C |
| 22 | mustard_light | #E8C36D |
| 23 | apron_ivory | #D9C8AA |
| 24 | skin_shadow | #C58F78 |
| 25 | teal | #648C87 |

## 구현·검수
palette.json, gen.py, build.py, 스타일 가이드와 인계 문서를 동일한 26색 기준으로 갱신한다. PNG 재생성과 10×8 매장 조립 검수는 실제 실행 후 별도 완료 처리한다.
