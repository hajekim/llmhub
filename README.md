# LLMHub

LLM API 가격을 비교하고 모델별 엔드포인트·리전·단가 카드를 확인하는 정적 웹사이트입니다.

**https://llm.haje.dev**

---

## 주요 기능

### 1. 비용 계산기 (`/`)
- 입력·출력 토큰(Per Request x Volume / Raw Total), Prompt Cache Hit Rate(0-90%), Batch API(-50%) 기준 비용 시뮬레이션
- 워크로드 프리셋(Chat QA / RAG / Code Agent / Long Doc), 최대 4개 모델 상단 Pin 비교, Markdown 표 복사(Copy MD), URL 상태 공유(Share URL)
- Long Context 구간 자동 판별 및 수동 전환(Gemini >200K, GPT >272K)
- Zero-CDN 경량 HTML 누적 바 차트(Linear / Log)

### 2. 전체 가격표 (`/pricing/`)
- Anthropic · OpenAI · Google · xAI 활성 모델 전체 목록 및 Input · Output · Cache Read · Blended(3:1) 단가($/MTok)
- Input vs Output SVG 산점도(Log / Linear, 4x 기준선, 키보드·클릭 포커스로 테이블 행 이동)
- Shutdown 예정 모델 배지 및 30일 이내 종료 임박 경고 배너(이미 종료되거나 Deprecated된 모델은 자동 숨김)

### 3. 오픈 모델 CSP 비교 (`/open-models/`)
- AWS Bedrock · GCP Model Garden · Azure AI Foundry 서버리스 엔드포인트 3사 비교 매트릭스
- Blended(3:1) / Input / Output 기준별 최저가 CSP 강조 및 절감률(`-XX%`) 표기
- 오픈 모델 데이터 기준일 별도 표기 및 30일 초과 시 시점 차이 경고

### 4. 모델 카드 (`/models/[id]/`)
- 44개 활성 직접 API 모델 각각의 정적 상세 페이지
- 모델 요약·모달리티·컨텍스트·Knowledge Cutoff, Short/Long 단가표, 공식 API Model ID·엔드포인트·원클릭 cURL/Python 스니펫(복사 지원)
- 모델별 공식 문서·공식 리전 정책 링크 및 유사 단가 대안 모델 탐색

---

## 기술 스택

- **프레임워크**: Astro 7 (정적 빌드) · Preact Islands (`client:load`) · TypeScript · Zod
- **스타일**: Tailwind CSS v4 · `haje.dev` Tactical Earth Triad 테마(Light/Dark, Google Sans Code 셀프호스팅 + Pretendard 로컬 우선 시스템 한글 폰트)
- **차트**: 외부 CDN 없는 경량 내장 컴포넌트(`SvgBarChart` HTML 바 차트, `SvgScatterPlot` SVG 산점도)
- **데이터 파이프라인**: Python (`scripts/scrape_prices.py`, `scripts/lifecycle.py`, `scripts/update_open_models.py`, `scripts/validate_data.py`) + GitHub Actions 주간 PR 자동화 (공식 라이프사이클·Deprecation 자동 추적: Google `model-versions`, OpenAI `deprecations`, Anthropic `model-deprecations`)
- **배포**: GitHub Pages (`llm.haje.dev`)

---

## 가격 출처

| 프로바이더 | 출처 |
|-----------|------|
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing |
| OpenAI | https://developers.openai.com/api/docs/pricing |
| Google (Gemini) | https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing |
| xAI | https://docs.x.ai/developers/models |
| AWS Bedrock | https://aws.amazon.com/bedrock/pricing/ |
| GCP Model Garden | https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing |
| Azure AI Foundry | https://azure.microsoft.com/en-us/pricing/details/ai-foundry-models/deepseek/#pricing |

---

## 로컬 개발 및 검증

Node.js `>=22.23.4`과 Python 3.12 이상이 필요합니다.

```bash
# 의존성 설치 및 개발 서버
npm ci
npm run dev

# 타입 체크 + 정적 빌드 (dist/)
npm run build

# 단위 테스트 (Node test runner)
npm test

# Python 스크래퍼·라이프사이클·오픈 모델 갱신 테스트 및 스키마 검증
pytest scripts/test_scraper.py scripts/test_open_models.py scripts/test_lifecycle.py -v
python3 scripts/validate_data.py
```

---

## 문서

- [시스템 스펙 (SPEC.md)](docs/SPEC.md): 라우트·런타임 경계, `prices.json` / `open-models.json` 스키마 불변식, 프로바이더별 ID·공식 문서 URL·비용 계산 규칙, 주간 자동화 파이프라인 및 검증 게이트
- [엔지니어링 백로그 (BACKLOG.md)](docs/BACKLOG.md): 3개 이상 모듈에 걸치는 대형 변경용 경량 Epic-Story-Task 백로그

---

## 라이선스

[MIT](LICENSE)
