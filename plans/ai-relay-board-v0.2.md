# AI 릴레이 보드 (가제) — 확정 기획 v0.2

> **상태:** 확정 (옵션 **B** — 수동 체크 + 원할 때만 `상태 점검`)
> **기준 문서:** v0.1 초안 `plans/ai-relay-board.md` · 리뷰 `reviews/ai-relay-board-gpt-review.md` · `reviews/ai-relay-board-claude-review.md`
> **고정 레포:** `honghwi1994-alt/mini-app-lab` (브랜치 `main`)

피클 ↔ GPT ↔ Claude 3자 AI 릴레이의 **차례·복붙 지시문·리뷰 요약**을 한 화면에서 관리하는 초경량 관제 보드.
안건의 진행 단계는 **사용자가 직접 체크**하고, 요약은 **`상태 점검`을 누를 때만** 피클이 짧게 갱신한다.

## 1. 확정 스펙 요약 (v0.1 → v0.2)

| 항목 | 확정 |
|---|---|
| 진행 방식 | **B안**: 단계는 수동 체크 + 원할 때만 `상태 점검` 버튼 |
| 타임라인 | **`GPT → Claude → 내 결정`** 3단계 (순서 변경·생략 허용) |
| 합의 요약 | 별도 단계 아님 — **`내 결정` 카드에 포함** |
| 최신성 기준 | **`plans/{slug}.md` 파일의 마지막 커밋 SHA** |
| 상태 값 | `대기` / `완료` / `재검토 필요` |
| 요약 카드 순서 | **`내가 정할 것` → `합의` → `이견`** (+ 각 GitHub 원문 링크) |
| 레포 설정 | 개인용 MVP 동안 `honghwi1994-alt/mini-app-lab` (`main`) 고정 |
| 자동 폴링 | **없음** (사용자가 누를 때만 `prompt:` 전송) |

## 2. 화면 구성

### 2.1 안건 목록 (홈)

- 상단 고정 탭: `진행 중 (n)` / `완료 (n)` + 우측 `+ 새 안건` 버튼
- 안건 카드: 제목 · 단계 요약(`GPT ✓ · Claude ✓ · 결정 대기`) · 기획안 SHA(`cc193ff`)
- 예시
  - 진행 중: `AI 릴레이 보드` — `GPT ✓ · Claude ✓ · 결정 대기` — `cc193ff`
  - 완료(테스트): `미니 오토체스 (테스트)` — `GPT ✓ · Claude ✓ · 합의 완료` — `a8bf1f0`

### 2.2 안건 상세

1. **헤더:** `AI 릴레이 보드` + 우측 조용한 `mini-app-lab` 칩 + `↻ 상태 점검` 버튼
2. **안건 제목 줄:** 제목 + 상태 배지(`진행 중 · 2/3`) + 기획안 SHA(`cc193ff`)
3. **3단계 스텝퍼:** `✅ GPT → ✅ Claude → ● 내 결정`
   - "순서 변경·생략 가능" 작은 힌트 표시
4. **다음 할 일 강조 카드:** 현재 차례 한 줄 안내 + 크고 선명한 **`원탭 복사`** 버튼
   - `GPT용 / Claude용 / 피클 점검용` 탭 전환
5. **요약 카드:** `내가 정할 것`(맨 위 강조 박스) → `합의` → `이견` → 하단 `GitHub 원문 ↗` 링크

### 2.3 새 안건

- `+ 새 안건` → **제목** + **한 줄 아이디어** 입력 → `초안 올리기 →`
- 짧은 `prompt:` 전송 → 피클이 `plans/{slug}.md` v0.1 초안을 만들어 커밋·push → 보드에 등록

## 3. 3단계 타임라인과 상태 판정

- 단계: `GPT`(리뷰) → `Claude`(리뷰) → `내 결정`(합의 요약 포함)
- **순서 변경·생략 허용:** 어느 단계든 사용자가 직접 체크/해제할 수 있고, `GPT`나 `Claude`를 건너뛰고 `내 결정`으로 갈 수 있다.
- 단계별 상태:
  - `대기` — 리뷰 파일이 없거나 아직 확인 전
  - `완료` — 리뷰 파일의 `reviewed_commit` == 기획안 최신 커밋 SHA (또는 사용자가 직접 체크)
  - `재검토 필요` — 리뷰 파일은 있으나 `reviewed_commit`이 기획안 최신 커밋 SHA와 다름(오래됨)
- `내 결정` 단계는 사용자가 체크하면 완료, 아니면 대기.
- 상태 배지 `진행 중 · n/3`: 완료된 단계 수 / 3.

| 단계 | 산출물 | 판정 |
|---|---|---|
| GPT | `reviews/{slug}-gpt-review.md` | `reviewed_commit` == `plans/{slug}.md` 마지막 커밋 SHA → `완료`, 다르면 `재검토 필요`, 파일 없으면 `대기` |
| Claude | `reviews/{slug}-claude-review.md` | 같음 |
| 내 결정 | 사용자 체크 (+ 합의 요약) | 수동 |

## 4. 원탭 복사 지시문

복사 버튼은 현재 차례에 맞는 문구를 클립보드에 담는다. 공통 포함 항목:

- 대상 안건 **slug**
- 읽을 파일 **raw URL** (`https://raw.githubusercontent.com/honghwi1994-alt/mini-app-lab/main/...`)
- 저장할 파일 **경로**
- **YAML frontmatter** (`reviewed_commit`에 기획안 최신 SHA 기록)
- **필수 섹션 6개**: `총평` / `항목별 검토` / `문제점 및 위험` / `구체적인 개선 제안` / `우선순위별 수정 권고` / `다음 AI가 확인할 질문`

### 4.1 GPT용 — "커밋·push해 줘"

```text
[AI 릴레이 보드] {slug} GPT 리뷰 차례야.
honghwi1994-alt/mini-app-lab 의 plans/{slug}.md 를 읽고 리뷰해 줘.
raw URL: https://raw.githubusercontent.com/honghwi1994-alt/mini-app-lab/main/plans/{slug}.md (커밋 {plan_sha})

저장할 파일: reviews/{slug}-gpt-review.md — 만들고 커밋·push 해 줘.
파일 맨 위 frontmatter:
---
project: {slug}
reviewer: GPT
reviewed_plan: plans/{slug}.md
reviewed_commit: {plan_sha}
---

필수 섹션 6개:
## 총평
## 항목별 검토
## 문제점 및 위험
## 구체적인 개선 제안
## 우선순위별 수정 권고
## 다음 AI가 확인할 질문
```

### 4.2 Claude용 — "리뷰 파일 만들어 줘 (가능하면 push)"

```text
[AI 릴레이 보드] {slug} Claude 리뷰 차례야.
honghwi1994-alt/mini-app-lab 의 plans/{slug}.md 를 읽고 리뷰해 줘.
raw URL: https://raw.githubusercontent.com/honghwi1994-alt/mini-app-lab/main/plans/{slug}.md (커밋 {plan_sha})

저장할 파일: reviews/{slug}-claude-review.md — 리뷰 파일을 만들어 줘 (가능하면 push).
파일 맨 위 frontmatter:
---
project: {slug}
reviewer: Claude
reviewed_plan: plans/{slug}.md
reviewed_commit: {plan_sha}
---

필수 섹션 6개:
## 총평
## 항목별 검토
## 문제점 및 위험
## 구체적인 개선 제안
## 우선순위별 수정 권고
## 다음 AI가 확인할 질문
```

### 4.3 피클 점검용 — `상태 점검`

```text
[AI 릴레이 보드] {slug} 상태 점검해 줘. 지난 확인 커밋 {last_checked_sha} 이후 plans/{slug}.md·reviews/{slug}-*.md 에 바뀐 게 있으면 3~5줄 요약만, 없으면 "변경 없음" 한 줄만.
```

빈 값(`{plan_sha}`, `{last_checked_sha}`)은 현재 state의 값으로 채워 넣는다. 토큰·비밀값은 어느 문구에도 넣지 않는다.

## 5. `상태 점검` (토큰 최소화 핵심)

- **자동 폴링 없음.** 앱이 열려 있을 때 GitHub를 조회하지 않는다.
- 사용자가 `↻ 상태 점검`을 누르면 앱은 **짧은 `prompt:` 링크**로 피클에게 점검만 요청한다. (안건 slug + 지난 확인 커밋 SHA만 담는다)
- 피클이 확인하는 것:
  1. `plans/{slug}.md` **마지막 커밋 SHA** (`git log -1 --format=%h -- plans/{slug}.md`)
  2. 리뷰 파일 존재 여부와 frontmatter의 `reviewed_commit`
- **변경 없음** — 기획안 마지막 커밋 SHA == `last_checked_sha`이고 새 리뷰 파일이 없으면 → `"변경 없음"` 한 줄로 즉시 종료. 요약·상태는 그대로.
- **변경 있음** — 그때만 상태(`대기`/`완료`/`재검토 필요`)와 **3~5줄 요약**(`내가 정할 것` / `합의` / `이견`)을 갱신해 `state`에 쓴다.
- 긴 리뷰 원문은 앱에 넣지 않고 **GitHub 원문 링크**로 연다.

## 6. 데이터 구조 (`state` 제안)

안건 하나당 키 하나(`issue:{slug}`) — JSON:

```json
{
  "slug": "ai-relay-board",
  "title": "AI 릴레이 보드",
  "tab": "active",
  "plan_path": "plans/ai-relay-board.md",
  "plan_commit": "cc193ff",
  "last_checked_sha": "cc193ff",
  "steps": { "gpt": "done", "claude": "done", "decide": "wait" },
  "reviewed_commit": { "gpt": "cc193ff", "claude": "cc193ff" },
  "summary": {
    "decide": [
      "시안 선택 — 클린 라이트 / 다크 콘솔 / 목록·새 안건",
      "첫 버전 범위 — 3개 화면 한 번에 갈지"
    ],
    "agree": [
      "진행 추천 — 핵심은 정확한 원탭 복사 지시문",
      "요약 카드 순서: 내가 정할 것 → 합의 → 이견"
    ],
    "disagree": [
      "Claude: MVP에서 동기화 제외 / GPT: 기획안 SHA 추적 P0 → B안으로 절충"
    ]
  },
  "links": {
    "plan": "https://github.com/honghwi1994-alt/mini-app-lab/blob/main/plans/ai-relay-board.md",
    "gpt": "https://github.com/honghwi1994-alt/mini-app-lab/blob/main/reviews/ai-relay-board-gpt-review.md",
    "claude": "https://github.com/honghwi1994-alt/mini-app-lab/blob/main/reviews/ai-relay-board-claude-review.md"
  },
  "updated_at": "2026-12-24"
}
```

- `issues:index` — 목록 순서/탭 (`[{"slug":"ai-relay-board","tab":"active"},{"slug":"auto-chess","tab":"done"}]`)
- 화면 상태(선택 탭, 복사 대상 탭)는 `sessionStorage`.

## 7. 새 안건 추가

1. `+ 새 안건` → **제목** + **한 줄 아이디어** 입력
2. `초안 올리기 →` → 짧은 `prompt:` 전송:
   `[AI 릴레이 보드] 새 안건 "{제목}" 초안 올려 줘: plans/{slug}.md · {한 줄 아이디어}`
3. 피클이 `plans/{slug}.md` v0.1 초안을 만들어 커밋·push하고 `issue:{slug}`를 등록
4. slug는 제목에서 영문 소문자·하이픈으로 자동 생성, 필요하면 사용자가 수정

## 8. 보안·제약

- **개인정보·토큰·비밀번호·비밀값을 `state`·파일·복사 문구 어디에도 저장/노출하지 않는다.**
- 레포에는 공개돼도 되는 기획·리뷰 문서만 담는다 (`mini-app-lab` 규칙 그대로).
- 순수 정적 HTML/JS/CSS. 앱에서 외부 GitHub API 직접 호출 안 함 (`prompt:` → `state` 구조).
- iOS WKWebView: `overflow-x: clip; overscroll-behavior: none;`, 하단 `env(safe-area-inset-bottom)`.
- 390×844 세로 한 화면 기준, 가로 스크롤 0. 개인용으로만 쓰고 스토어 배포는 하지 않는다.

## 9. 검수 기준

- [ ] 목록에서 `진행 중` / `완료(테스트)` 안건이 구분된다
- [ ] 상세에서 3단계 스텝퍼 · 다음 할 일 · 원탭 복사(GPT/Claude/피클)가 보인다
- [ ] GPT용·Claude용 복사 문구에 slug · raw URL · 저장 경로 · YAML frontmatter · 필수 섹션 6개가 모두 있다
- [ ] `상태 점검`은 누를 때만 `prompt:`를 보내고, 변경 없으면 한 줄로 끝난다
- [ ] 요약 카드 순서가 `내가 정할 것 → 합의 → 이견`이고 각 GitHub 원문 링크가 있다
- [ ] `재검토 필요`가 기획안 SHA와 리뷰의 `reviewed_commit`이 다를 때 표시된다
- [ ] 넘침·잘림·가로 스크롤 0

## 10. 이번 단계 범위 밖

- 자동 폴링·주기 동기화·GitHub API 직접 호출
- 레포 URL/브랜치 설정 화면 (개인 MVP 동안 고정)
- 스토어 등록·공개 배포
- 리뷰 원문 전체 표시
