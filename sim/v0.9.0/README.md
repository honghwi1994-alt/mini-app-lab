# v0.9.0 밸런스 시뮬레이션 (5년 · 18 전략 팔 × 200런)

v0.9.1 밸런스 조정의 근거가 된 v0.9.0 시뮬 코드·결과를 재현용으로 보관한다. (v0.9.1에서는 새 시뮬레이션을 돌리지 않고 이 결과 수치만 반영했다.)

## 파일
- `sim_v090.py` — v0.9.0 게임 로직(규칙)의 파이썬 이식 시뮬레이터 (전략 팔 `ARMS` 포함)
- `validate_v090.py` — 이식 로직 검증 스크립트
- `run_v090_sim.py` — 실행기 (전략 팔 × 200런, 시드 `900000`~`900199`, 하루 60일, 25일마다 이미지 점검)
- `sim_v090_summary.json` — 팔별 요약 통계
- `sim_v090_results.json` — 런별 원자료 (약 26 MB)

## 재현 방법
- 환경: **Python 3.12.16** (표준 라이브러리만 사용, 외부 패키지 없음).
- 로직 교차검증 (`validate_v090.py`): 파이썬 이식과 실제 엔진(`index.html`)에 같은 입력을 넣어 하루 결과를 비교하는 Playwright 스크립트 — `/workspace/tmp/restaurant-tycoon/harness.py`와 `playwright`가 있는 작업 환경에서만 돈다 (`python3 validate_v090.py [arm] [days] [tap]`). 단독 실행용이 아니므로 단순 로직 확인은 `sim_v090.py`의 `Sim`을 직접 호출하면 된다.
- 전체 실행 (기본값 `--runs 200 --arms <전체>` · 시드 `SEED0 = 900000`, 시드 `900000..900199` · `DAYS = 60` · `REP_EVERY = 25`):
  ```bash
  python3 run_v090_sim.py --out sim_v090_results.json
  ```
  결과 경로 기본값은 원본 작업 환경 기준(`/workspace/tmp/restaurant-tycoon/sim_v090_results.json`)이므로 `--out`으로 로컬 경로를 지정하거나 스크립트의 `OUT` 상수를 바꿔 실행한다. `--resume`으로 중단 지점부터 이어 돌릴 수 있고, `--arms`로 일부 전략 팔만 지정할 수 있다.
