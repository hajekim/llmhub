# LLMHub

LLM API 가격을 한눈에 비교하는 정적 웹사이트입니다.

**🔗 https://hajekim.github.io/llmhub/**

---

## 기능

### 가격 계산기
- 입력/출력 토큰 수(Per Request × Volume / Raw Total), Prompt Cache Hit Rate(0–90%), Batch API(-50%)를 반영해 모델별 실제 비용 계산
- 총 비용·입력·출력·모델명 기준 컬럼 정렬 및 Input/Output 누적 바 차트(Linear/Log) 시각화
- 워크로드 프리셋(Chat QA / RAG / Code Agent / Long Doc), 최대 4개 모델 Pin 고정 비교, Markdown 표 복사(Copy MD)
- 프로바이더/패밀리 필터 및 3개 탭 전체 URL 상태 공유(Share)
- Long Context 토글 및 자동 판별 (Gemini >200K, GPT >272K)
- 종료(Shutdown) 및 Deprecated 모델 자동 숨김
- OpenRouter Chat 버튼으로 바로 대화 시작

### 가격표
- 프로바이더별 활성 모델 전체 목록 및 입출력·Cache Read·Blended(3:1) 단가 ($/MTok)
- Input vs Output 산점도(Log/Linear, 4× 기준선, 클릭 시 테이블 행 이동)
- Long Context 구간 요금 일괄 전환 및 30일 이내 Shutdown 임박 경고 배너
- 최신 버전 모델이 상단에 정렬

### 오픈 모델 (CSP 비교)
- AWS Bedrock · GCP Model Garden · Azure AI Foundry 서버리스 엔드포인트 3사 비교 매트릭스
- Blended(3:1) / Input / Output 기준별 최저가 CSP 강조 및 절감률(`-XX%`) 표기
- 오픈 모델 데이터 기준일 별도 표기 및 Stale(30일 초과) 경고 배지

---

## 다루는 모델

### 직접 API

| 프로바이더 | 모델 계열 |
|-----------|---------|
| Anthropic | Claude Haiku 5.5 · Sonnet 4.6–5.6 · Opus 4.6–5.6 · Fable 5.x · Mythos 5.x |
| OpenAI | GPT-6 Luna · GPT-6.1 Terra · GPT-6.2 Sol · GPT-6.3 Astra (외 구세대 일부) |
| Google | Gemini 3.1–3.8 Flash / Pro · Gemini 4 Neon / Hydrogen / Carbon / Argon · Helium · Titanium |
| xAI | Grok 4.3 · 4.20 · 4.20 Multi-Agent |

### 오픈 모델 (AWS Bedrock / GCP Model Garden / Azure AI Foundry)

| 패밀리 | 모델 |
|-------|------|
| Meta (Llama) | Llama 3.3 70B · Llama 4 Scout 17B · Llama 4 Maverick 17B |
| Mistral AI | Mistral Small 3.1 · Mistral Medium 3 · Ministral 3B/8B/14B · Magistral Small 1.2 · Codestral 2 · Devstral 2 135B |
| DeepSeek | DeepSeek V3.1 · V3.2 · R1 |
| Qwen (Alibaba) | Qwen3 32B · 80B · 235B · Coder 30B · Coder 480B |
| Google (Gemma) | Gemma 3 4B/12B/27B · Gemma 4 26B |
| xAI (Grok) | Grok 4.20 · Grok 4.1 Fast |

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

AWS 가격은 **US East (N. Virginia)** 기준. DeepSeek V3.2는 해당 리전 미제공으로 AP·EU 기준 표기.
Azure 가격은 **Global** 기준.

---

## 기술 스택

- **프론트엔드**: HTML · CSS · Vanilla JS
- **차트**: [Chart.js](https://www.chartjs.org/)
- **스타일**: 커스텀 CSS (Light/Dark) · Google Fonts (Inter, JetBrains Mono)
- **배포**: GitHub Pages
- **가격 업데이트**: GitHub Actions (월간 자동화)

---

## 로컬 실행

별도 빌드 없이 정적 파일 서버로 실행합니다.

```bash
# Python
python3 -m http.server 8000

# Node.js
npx serve .
```

브라우저에서 `http://localhost:8000` 접속.

---

## 라이선스

[MIT](LICENSE)
