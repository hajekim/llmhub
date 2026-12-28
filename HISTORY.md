# LLMHub 가격 수집 이력

자동화된 월간 스크래핑 실행 결과를 기록합니다.  
잘못 수집된 데이터 발견 시 각 항목의 롤백 명령어를 사용하세요.

---

## 2026-12-29 (화) 08:43 KST

**실행 상태:** 성공  
**이전 커밋:** `8cbcd16` — 롤백: `git checkout 8cbcd16 -- prices.json`  
**수집 현황:** Anthropic 23개 · OpenAI 4개 · Google 18개 · xAI 6개 (총 64개)  
**가격 변동:** 5건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Gemini 2.5 Flash Lite | 상태 | — | shutdown_date 2026-10-16→2026-10-20 | — |
| Gemini 2.5 Flash | 상태 | — | shutdown_date 2026-10-16→2026-10-20 | — |
| Gemini 2.5 Pro | 상태 | — | shutdown_date 2026-10-16→2026-10-20 | — |
| Claude Sonnet 4.5 | 상태 | — | shutdown_date 2026-09-29→2026-11-30 | — |
| Claude Opus 4.5 | 상태 | — | shutdown_date 2026-11-24→2027-01-22 | — |

---

## 2026-12-25 (금) 17:51 KST

**실행 상태:** 성공  
**이전 커밋:** `63e2695` — 롤백: `git checkout 63e2695 -- prices.json`  
**수집 현황:** Anthropic 23개 · OpenAI 4개 · Google 18개 · xAI 6개 (총 64개)  
**가격 변동:** 10건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| GPT-6.3 Astra | Long | — | $16.00/$60.00 | — |
| GPT-6.2 Sol | Long | — | $4.00/$15.00 | — |
| GPT-6.1 Terra | Long | — | $2.00/$7.50 | — |
| GPT-6 Luna | Long | — | $0.20/$0.75 | — |
| Grok 4.7 | 신규 | — | $2.000 / $6.000 | — |
| Grok 4.6 | 신규 | — | $2.000 / $6.000 | — |
| Grok 4.5 | 신규 | — | $2.000 / $6.000 | — |
| Grok 4.3 | 캐시 | $0.000 | $0.200 | — |
| Grok 4.20 Multi-Agent | 캐시 | $0.000 | $0.200 | — |
| Grok 4.20 | 캐시 | $0.000 | $0.200 | — |

---

## 2026-12-25 (금) 15:42 KST

**실행 상태:** 성공  
**이전 커밋:** `aeede72` — 롤백: `git checkout aeede72 -- prices.json`  
**수집 현황:** Anthropic 23개 · OpenAI 4개 · Google 18개 (총 61개)  
**가격 변동:** 56건

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Fable 5.1 | $10.000 | $50.000 |  |
| Anthropic | Claude Fable 5.2 | $8.000 | $40.000 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 | deprecated |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 | deprecated |
| Anthropic | Claude Haiku 5.5 | $0.100 | $0.500 |  |
| Anthropic | Claude Mythos 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.1 | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.2 | $8.000 | $40.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 | deprecated |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5.5 | $4.000 | $20.000 |  |
| Anthropic | Claude Opus 5.6 | $4.000 | $20.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $10.000 |  |
| Anthropic | Claude Sonnet 5.5 | $2.000 | $10.000 |  |
| Anthropic | Claude Sonnet 5.6 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 | deprecated |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 | deprecated |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 | deprecated |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 | deprecated |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 | deprecated |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $0.750 | $3.750 |  |
| Google | Gemini 3.7 Flash | $0.750 | $3.750 |  |
| Google | Gemini 3.8 Flash | $0.750 | $3.750 |  |
| Google | Gemini 4 Argon | $4.000 | $20.000 |  |
| Google | Gemini 4 Carbon | $4.000 | $20.000 |  |
| Google | Gemini 4 Hydrogen | $1.500 | $7.500 |  |
| Google | Gemini 4 Neon | $3.000 | $15.000 |  |
| Google | Gemini Helium | $1.500 | $7.500 |  |
| Google | Gemini Titanium | $6.000 | $30.000 |  |
| OpenAI | GPT-5.4 | $2.500 | $15.000 | deprecated |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $5.000 | $30.000 | deprecated |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-6 Luna | $0.100 | $0.500 |  |
| OpenAI | GPT-6.1 Terra | $1.000 | $5.000 |  |
| OpenAI | GPT-6.2 Sol | $2.000 | $10.000 |  |
| OpenAI | GPT-6.3 Astra | $8.000 | $40.000 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 | deprecated |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-12-25 (금) 15:08 KST

**실행 상태:** 성공  
**이전 커밋:** `4da3491` — 롤백: `git checkout 4da3491 -- prices.json`  
**수집 현황:** Anthropic 23개 · OpenAI 4개 · Google 18개 (총 61개)  
**가격 변동:** 28건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Fable 5.2 | 신규 | — | $8.000 / $40.000 | — |
| Claude Opus 5.6 | 신규 | — | $4.000 / $20.000 | — |
| Claude Sonnet 5.6 | 신규 | — | $2.000 / $10.000 | — |
| Claude Haiku 5.5 | 신규 | — | $0.100 / $0.500 | — |
| Claude Mythos 5.2 | 신규 | — | $8.000 / $40.000 | — |
| Claude Fable 5.1 | 신규 | — | $10.000 / $50.000 | — |
| Claude Mythos 5.1 | 신규 | — | $10.000 / $50.000 | — |
| Claude Fable 5 | 신규 | — | $10.000 / $50.000 | — |
| Claude Mythos 5 | 신규 | — | $10.000 / $50.000 | — |
| Claude Opus 5.5 | 신규 | — | $4.000 / $20.000 | — |
| Claude Opus 5 | 신규 | — | $5.000 / $25.000 | — |
| Claude Opus 4.8 | 신규 | — | $5.000 / $25.000 | — |
| Claude Sonnet 5.5 | 신규 | — | $2.000 / $10.000 | — |
| Claude Sonnet 5 | 신규 | — | $2.000 / $10.000 | — |
| GPT-6.3 Astra | 신규 | — | $8.000 / $40.000 | — |
| GPT-6.2 Sol | 신규 | — | $2.000 / $10.000 | — |
| GPT-6.1 Terra | 신규 | — | $1.000 / $5.000 | — |
| GPT-6 Luna | 신규 | — | $0.100 / $0.500 | — |
| Gemini 4 Neon | 신규 | — | $3.000 / $15.000 | — |
| Gemini 4 Hydrogen | 신규 | — | $1.500 / $7.500 | — |
| Gemini Helium | 신규 | — | $1.500 / $7.500 | — |
| Gemini 4 Carbon | 신규 | — | $4.000 / $20.000 | — |
| Gemini 4 Argon | 신규 | — | $4.000 / $20.000 | — |
| Gemini Titanium | 신규 | — | $6.000 / $30.000 | — |
| Gemini 3.8 Flash | 신규 | — | $0.750 / $3.750 | — |
| Gemini 3.7 Flash | 신규 | — | $0.750 / $3.750 | — |
| Gemini 3.6 Flash | 신규 | — | $0.750 / $3.750 | — |
| Gemini 3.5 Flash Lite | 신규 | — | $0.300 / $2.500 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Fable 5.1 | $10.000 | $50.000 |  |
| Anthropic | Claude Fable 5.2 | $8.000 | $40.000 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Haiku 5.5 | $0.100 | $0.500 |  |
| Anthropic | Claude Mythos 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.1 | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.2 | $8.000 | $40.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 |  |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5.5 | $4.000 | $20.000 |  |
| Anthropic | Claude Opus 5.6 | $4.000 | $20.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $10.000 |  |
| Anthropic | Claude Sonnet 5.5 | $2.000 | $10.000 |  |
| Anthropic | Claude Sonnet 5.6 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $0.750 | $3.750 |  |
| Google | Gemini 3.7 Flash | $0.750 | $3.750 |  |
| Google | Gemini 3.8 Flash | $0.750 | $3.750 |  |
| Google | Gemini 4 Argon | $4.000 | $20.000 |  |
| Google | Gemini 4 Carbon | $4.000 | $20.000 |  |
| Google | Gemini 4 Hydrogen | $1.500 | $7.500 |  |
| Google | Gemini 4 Neon | $3.000 | $15.000 |  |
| Google | Gemini Helium | $1.500 | $7.500 |  |
| Google | Gemini Titanium | $6.000 | $30.000 |  |
| OpenAI | GPT-5.4 | $5.000 | $22.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $10.000 | $45.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-6 Luna | $0.100 | $0.500 |  |
| OpenAI | GPT-6.1 Terra | $1.000 | $5.000 |  |
| OpenAI | GPT-6.2 Sol | $2.000 | $10.000 |  |
| OpenAI | GPT-6.3 Astra | $8.000 | $40.000 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-12-02 (수) 02:01 KST

**실행 상태:** 성공  
**이전 커밋:** `96c96654f5f65c8fb17682959a7d74ba01d06cc4` — 롤백: `git checkout 96c96654f5f65c8fb17682959a7d74ba01d06cc4 -- prices.json`  
**수집 현황:** Anthropic 25개 · OpenAI 7개 · Google 0개 (총 71개)  
**가격 변동:** 10건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Fable 5.2For demanding reasoning and long-horizon agentic work | 신규 | — | $8.000 / $0.200 | — |
| Claude Mythos 5.2 | 신규 | — | $8.000 / $0.200 | — |
| Claude Fable 5.1 | 신규 | — | $10.000 / $0.250 | — |
| Claude Fable 5.2 | 신규 | — | $16.000 / $80.000 | — |
| Claude Mythos 5.2 | 입력 | $8.000 | $16.000 | ↑100.0% |
| Claude Mythos 5.2 | 출력 | $0.200 | $80.000 | ↑39900.0% |
| GPT-6.2 Astra | 신규 | — | $0.400 / $10.000 | — |
| GPT-6.2 Sol | 신규 | — | $0.100 / $2.500 | — |
| GPT-6.1 Terra | 입력 | $0.050 | $0.025 | ↓50.0% |
| GPT-6.1 Terra | 출력 | $1.250 | $0.625 | ↓50.0% |
| gpt-6-luna | 입력 | $0.010 | $0.005 | ↓50.0% |
| gpt-6-luna | 출력 | $0.125 | $0.062 | ↓50.0% |
| GPT-6.2 Sol Healthcare | 신규 | — | $2.500 / $5.000 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | $0.50/ MTokfor prompts over 100,000 tokens | $2.500 | $0.050 |  |
| Anthropic | Claude Fable 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Fable 5.1 | $10.000 | $0.250 |  |
| Anthropic | Claude Fable 5.1For demanding reasoning and long-horizon agentic work | $10.000 | $0.250 |  |
| Anthropic | Claude Fable 5.2 | $16.000 | $80.000 |  |
| Anthropic | Claude Fable 5.2For demanding reasoning and long-horizon agentic work | $8.000 | $0.200 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $0.080 |  |
| Anthropic | Claude Haiku 4.5 | $1.000 | $0.100 |  |
| Anthropic | Claude Haiku 4.5The fastest model with near-frontier intelligence | $1.000 | $0.100 |  |
| Anthropic | Claude Haiku 5.5For high-volume, latency-sensitive tasks such as classification, extraction, and routing | $0.100 | $0.010 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.1 | $10.000 | $0.250 |  |
| Anthropic | Claude Mythos 5.2 | $16.000 | $80.000 |  |
| Anthropic | Claude Mythos 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.1 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 / Claude Opus 4.8 | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 5.5 | $8.000 | $40.000 |  |
| Anthropic | Claude Opus 5.5For long-running agentic coding and knowledge work | $4.000 | $0.200 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $0.200 |  |
| Anthropic | Claude Sonnet 5.5The best combination of speed and intelligence | $2.000 | $0.100 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash-Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $1.500 | $7.500 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $15.000 | $0.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $30.000 | $1.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.6 Cyber | $1.250 | $15.625 |  |
| OpenAI | GPT-5.6 Luna | $1.200 | $0.040 |  |
| OpenAI | GPT-5.6 Sol | $0.400 | $5.000 |  |
| OpenAI | GPT-5.6 Terra | $12.000 | $0.400 |  |
| OpenAI | GPT-6.1 Sol | $0.100 | $2.500 |  |
| OpenAI | GPT-6.1 Terra | $0.025 | $0.625 |  |
| OpenAI | GPT-6.2 Astra | $0.400 | $10.000 |  |
| OpenAI | GPT-6.2 Sol | $0.100 | $2.500 |  |
| OpenAI | GPT-6.2 Sol Healthcare | $2.500 | $5.000 |  |
| OpenAI | gpt-6-astra | $1.000 | $12.500 |  |
| OpenAI | gpt-6-astra-law | $10.000 | $50.000 |  |
| OpenAI | gpt-6-luna | $0.005 | $0.062 |  |
| OpenAI | gpt-6-rosalind | $1.500 | $18.750 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-11-01 (일) 16:09 KST

**실행 상태:** 성공  
**이전 커밋:** `61fcdaa93a969baecabfa22394265b96c175420e` — 롤백: `git checkout 61fcdaa93a969baecabfa22394265b96c175420e -- prices.json`  
**수집 현황:** Anthropic 23개 · OpenAI 8개 · Google 0개 (총 64개)  
**가격 변동:** 12건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Sonnet 5.5The best combination of speed and intelligence | 출력 | $0.200 | $0.100 | ↓50.0% |
| Claude Haiku 5.5For high-volume, latency-sensitive tasks such as classification, extraction, and routing | 신규 | — | $0.100 / $0.010 | — |
| $0.50/ MTokfor prompts over 100,000 tokens | 신규 | — | $2.500 / $0.050 | — |
| Claude Haiku 4.5 | 출력 | $5.000 | $0.100 | ↓98.0% |
| gpt-6-astra | 입력 | $50.000 | $1.000 | ↓98.0% |
| gpt-6-astra | 출력 | $2.000 | $12.500 | ↑525.0% |
| GPT-6.1 Sol | 입력 | $10.000 | $0.100 | ↓99.0% |
| GPT-6.1 Sol | 출력 | $0.200 | $2.500 | ↑1150.0% |
| GPT-6.1 Terra | 신규 | — | $0.050 / $1.250 | — |
| gpt-6-luna | 입력 | $0.500 | $0.010 | ↓98.0% |
| gpt-6-luna | 출력 | $0.020 | $0.125 | ↑525.0% |
| GPT-5.6 Sol | 입력 | $20.000 | $0.400 | ↓98.0% |
| GPT-5.6 Sol | 출력 | $0.800 | $5.000 | ↑525.0% |
| GPT-5.6 Cyber | 입력 | $12.500 | $1.250 | ↓90.0% |
| gpt-6-rosalind | 신규 | — | $1.500 / $18.750 | — |
| gpt-6-astra-law | 신규 | — | $10.000 / $50.000 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | $0.50/ MTokfor prompts over 100,000 tokens | $2.500 | $0.050 |  |
| Anthropic | Claude Fable 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Fable 5.1For demanding reasoning and long-horizon agentic work | $10.000 | $0.250 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $0.080 |  |
| Anthropic | Claude Haiku 4.5 | $1.000 | $0.100 |  |
| Anthropic | Claude Haiku 4.5The fastest model with near-frontier intelligence | $1.000 | $0.100 |  |
| Anthropic | Claude Haiku 5.5For high-volume, latency-sensitive tasks such as classification, extraction, and routing | $0.100 | $0.010 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.1 | $10.000 | $0.250 |  |
| Anthropic | Claude Mythos 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.1 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 / Claude Opus 4.8 | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 5.5 | $8.000 | $40.000 |  |
| Anthropic | Claude Opus 5.5For long-running agentic coding and knowledge work | $4.000 | $0.200 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $0.200 |  |
| Anthropic | Claude Sonnet 5.5The best combination of speed and intelligence | $2.000 | $0.100 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash-Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $1.500 | $7.500 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $15.000 | $0.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $30.000 | $1.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.6 Cyber | $1.250 | $15.625 |  |
| OpenAI | GPT-5.6 Luna | $1.200 | $0.040 |  |
| OpenAI | GPT-5.6 Sol | $0.400 | $5.000 |  |
| OpenAI | GPT-5.6 Terra | $12.000 | $0.400 |  |
| OpenAI | GPT-6.1 Sol | $0.100 | $2.500 |  |
| OpenAI | GPT-6.1 Terra | $0.050 | $1.250 |  |
| OpenAI | gpt-6-astra | $1.000 | $12.500 |  |
| OpenAI | gpt-6-astra-law | $10.000 | $50.000 |  |
| OpenAI | gpt-6-luna | $0.010 | $0.125 |  |
| OpenAI | gpt-6-rosalind | $1.500 | $18.750 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-10-01 (목) 15:53 KST

**실행 상태:** 성공  
**이전 커밋:** `57e518dd255681c20013bdeaae539bcd2205cc25` — 롤백: `git checkout 57e518dd255681c20013bdeaae539bcd2205cc25 -- prices.json`  
**수집 현황:** Anthropic 21개 · OpenAI 5개 · Google 0개 (총 59개)  
**가격 변동:** 23건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Fable 5.1For demanding reasoning and long-horizon agentic work | 신규 | — | $10.000 / $0.250 | — |
| Claude Opus 5.5For long-running agentic coding and knowledge work | 신규 | — | $4.000 / $0.200 | — |
| Claude Sonnet 5.5The best combination of speed and intelligence | 신규 | — | $2.000 / $0.200 | — |
| Claude Haiku 4.5The fastest model with near-frontier intelligence | 신규 | — | $1.000 / $0.100 | — |
| Claude Mythos 5.1 | 신규 | — | $10.000 / $0.250 | — |
| Claude Fable 5 | 출력 | $50.000 | $1.000 | ↓98.0% |
| Claude Mythos 5 | 신규 | — | $10.000 / $1.000 | — |
| Claude Opus 5 | 출력 | $25.000 | $0.500 | ↓98.0% |
| Claude Opus 4.8 | 출력 | $25.000 | $0.500 | ↓98.0% |
| Claude Opus 4.7 | 출력 | $25.000 | $0.500 | ↓98.0% |
| Claude Opus 4.6 | 출력 | $25.000 | $0.500 | ↓98.0% |
| Claude Opus 4.5 | 출력 | $25.000 | $0.500 | ↓98.0% |
| Claude Opus 4.1 | 출력 | $75.000 | $1.500 | ↓98.0% |
| Claude Opus 4 | 출력 | $75.000 | $1.500 | ↓98.0% |
| Claude Sonnet 5 | 출력 | $10.000 | $0.200 | ↓98.0% |
| Claude Sonnet 4.6 | 출력 | $15.000 | $0.300 | ↓98.0% |
| Claude Sonnet 4.5 | 출력 | $15.000 | $0.300 | ↓98.0% |
| Claude Sonnet 4 | 출력 | $15.000 | $0.300 | ↓98.0% |
| Claude Haiku 3.5 | 출력 | $4.000 | $0.080 | ↓98.0% |
| Claude Opus 5.5 | 신규 | — | $8.000 / $40.000 | — |
| gpt-6-astra | 신규 | — | $50.000 / $2.000 | — |
| GPT-6.1 Sol | 신규 | — | $10.000 / $0.200 | — |
| gpt-6-luna | 신규 | — | $0.500 / $0.020 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Fable 5.1For demanding reasoning and long-horizon agentic work | $10.000 | $0.250 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $0.080 |  |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Haiku 4.5The fastest model with near-frontier intelligence | $1.000 | $0.100 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Mythos 5.1 | $10.000 | $0.250 |  |
| Anthropic | Claude Mythos 5 | $10.000 | $1.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.1 | $15.000 | $1.500 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 | $5.000 | $0.500 |  |
| Anthropic | Claude Opus 5 / Claude Opus 4.8 | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 5.5 | $8.000 | $40.000 |  |
| Anthropic | Claude Opus 5.5For long-running agentic coding and knowledge work | $4.000 | $0.200 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $0.300 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $0.200 |  |
| Anthropic | Claude Sonnet 5.5The best combination of speed and intelligence | $2.000 | $0.200 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash-Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $1.500 | $7.500 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $15.000 | $0.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $30.000 | $1.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.6 Cyber | $12.500 | $15.625 |  |
| OpenAI | GPT-5.6 Luna | $1.200 | $0.040 |  |
| OpenAI | GPT-5.6 Sol | $20.000 | $0.800 |  |
| OpenAI | GPT-5.6 Terra | $12.000 | $0.400 |  |
| OpenAI | GPT-6.1 Sol | $10.000 | $0.200 |  |
| OpenAI | gpt-6-astra | $50.000 | $2.000 |  |
| OpenAI | gpt-6-luna | $0.500 | $0.020 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-09-01 (화) 15:02 KST

**실행 상태:** 성공  
**이전 커밋:** `5f5a4248c17b3921116ba31c50322c970197d33e` — 롤백: `git checkout 5f5a4248c17b3921116ba31c50322c970197d33e -- prices.json`  
**수집 현황:** Anthropic 16개 · OpenAI 4개 · Google 0개 (총 49개)  
**가격 변동:** 3건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Sonnet 5 | 신규 | — | $2.000 / $10.000 | — |
| GPT-5.6 Sol | 입력 | $30.000 | $20.000 | ↓33.3% |
| GPT-5.6 Sol | 출력 | $1.000 | $0.800 | ↓20.0% |
| GPT-5.6 Cyber | 신규 | — | $12.500 / $15.625 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 / Claude Opus 4.8 | $10.000 | $50.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5 | $2.000 | $10.000 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash-Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $1.500 | $7.500 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $15.000 | $0.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $30.000 | $1.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.6 Cyber | $12.500 | $15.625 |  |
| OpenAI | GPT-5.6 Luna | $1.200 | $0.040 |  |
| OpenAI | GPT-5.6 Sol | $20.000 | $0.800 |  |
| OpenAI | GPT-5.6 Terra | $12.000 | $0.400 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-08-01 (토) 13:20 KST

**실행 상태:** 성공  
**이전 커밋:** `87667407d49ed7be23dc43beda8fa847b142e98c` — 롤백: `git checkout 87667407d49ed7be23dc43beda8fa847b142e98c -- prices.json`  
**수집 현황:** Anthropic 17개 · OpenAI 5개 · Google 10개 (총 47개)  
**가격 변동:** 9건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Opus 5 | 신규 | — | $5.000 / $25.000 | — |
| Claude Opus 5 / Claude Opus 4.8 | 신규 | — | $10.000 / $50.000 | — |
| GPT-5.6 Sol | 신규 | — | $30.000 / $1.000 | — |
| GPT-5.6 Terra | 신규 | — | $12.000 / $0.400 | — |
| GPT-5.6 Luna | 신규 | — | $1.200 / $0.040 | — |
| GPT-5.5 | 입력 | $10.000 | $30.000 | ↑200.0% |
| GPT-5.5 | 출력 | $45.000 | $1.000 | ↓97.8% |
| GPT-5.4 | 입력 | $5.000 | $15.000 | ↑200.0% |
| GPT-5.4 | 출력 | $22.500 | $0.500 | ↓97.8% |
| Gemini 3.6 Flash | 신규 | — | $1.500 / $7.500 | — |
| Gemini 3.5 Flash-Lite | 신규 | — | $0.300 / $2.500 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 5 / Claude Opus 4.8 | $10.000 | $50.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini 3.5 Flash-Lite | $0.300 | $2.500 |  |
| Google | Gemini 3.6 Flash | $1.500 | $7.500 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $15.000 | $0.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $30.000 | $1.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.6 Luna | $1.200 | $0.040 |  |
| OpenAI | GPT-5.6 Sol | $30.000 | $1.000 |  |
| OpenAI | GPT-5.6 Terra | $12.000 | $0.400 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-07-01 (수) 14:21 KST

**실행 상태:** 성공  
**이전 커밋:** `cb6915c795ec20e7031bfee06726f4d81e28e7f8` — 롤백: `git checkout cb6915c795ec20e7031bfee06726f4d81e28e7f8 -- prices.json`  
**수집 현황:** Anthropic 15개 · OpenAI 6개 · Google 8개 (총 40개)  
**가격 변동:** 5건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Fable 5 | 신규 | — | $10.000 / $50.000 | — |
| Claude Mythos 5 (limited availability) | 신규 | — | $10.000 / $50.000 | — |
| Claude Sonnet 5through August 31, 2026 | 신규 | — | $2.000 / $10.000 | — |
| Claude Sonnet 5starting September 1, 2026 | 신규 | — | $3.000 / $15.000 | — |
| Gemini Omni Flash | 신규 | — | $1.500 / $9.000 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Fable 5 | $10.000 | $50.000 |  |
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Mythos 5 (limited availability) | $10.000 | $50.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5starting September 1, 2026 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 5through August 31, 2026 | $2.000 | $10.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| Google | Gemini Omni Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $5.000 | $22.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $10.000 | $45.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-06-01 (월) 15:02 KST

**실행 상태:** 성공  
**이전 커밋:** `36cf273057dbb7f85893e06d11d8105b4983b220` — 롤백: `git checkout 36cf273057dbb7f85893e06d11d8105b4983b220 -- prices.json`  
**수집 현황:** Anthropic 12개 · OpenAI 6개 · Google 7개 (총 35개)  
**가격 변동:** 2건

### 변동 내역

| 모델 | 구분 | 이전 | 이후 | 변동률 |
|------|------|-----:|-----:|-------:|
| Claude Opus 4.8 | 신규 | — | $5.000 / $25.000 | — |
| Claude Opus 4.6 / Claude Opus 4.7 | 신규 | — | $30.000 / $150.000 | — |

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 / Claude Opus 4.7 | $30.000 | $150.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.8 | $5.000 | $25.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $5.000 | $22.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $10.000 | $45.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---

## 2026-05-24 (일) 18:48 KST

**실행 상태:** 성공  
**이전 커밋:** `test-sha-local` — 롤백: `git checkout test-sha-local -- prices.json`  
**수집 현황:** Anthropic 10개 · OpenAI 6개 · Google 7개 (총 23개)  
**가격 변동:** 없음

### 전체 가격 스냅샷

| 제공사 | 모델 | 입력 ($/MTok) | 출력 ($/MTok) | 비고 |
|--------|------|-------------:|-------------:|------|
| Anthropic | Claude Haiku 3 | $0.250 | $1.250 |  |
| Anthropic | Claude Haiku 3.5 | $0.800 | $4.000 | deprecated |
| Anthropic | Claude Haiku 4.5 | $1.000 | $5.000 |  |
| Anthropic | Claude Opus 3 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4 | $15.000 | $75.000 | deprecated |
| Anthropic | Claude Opus 4.1 | $15.000 | $75.000 |  |
| Anthropic | Claude Opus 4.5 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.6 | $5.000 | $25.000 |  |
| Anthropic | Claude Opus 4.7 | $5.000 | $25.000 |  |
| Anthropic | Claude Sonnet 3.7 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4 | $3.000 | $15.000 | deprecated |
| Anthropic | Claude Sonnet 4.5 | $3.000 | $15.000 |  |
| Anthropic | Claude Sonnet 4.6 | $3.000 | $15.000 |  |
| Google | Gemini 2.0 Flash | $0.150 | $0.600 |  |
| Google | Gemini 2.0 Flash Lite | $0.075 | $0.300 |  |
| Google | Gemini 2.5 Flash | $0.300 | $2.500 |  |
| Google | Gemini 2.5 Flash Lite | $0.100 | $0.400 |  |
| Google | Gemini 2.5 Pro | $1.250 | $10.000 |  |
| Google | Gemini 3 Flash Preview | $0.500 | $3.000 |  |
| Google | Gemini 3 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.1 Flash Lite | $0.250 | $1.500 |  |
| Google | Gemini 3.1 Pro Preview | $2.000 | $12.000 |  |
| Google | Gemini 3.5 Flash | $1.500 | $9.000 |  |
| OpenAI | GPT-5.4 | $5.000 | $22.500 |  |
| OpenAI | GPT-5.4 Mini | $0.750 | $4.500 |  |
| OpenAI | GPT-5.4 Nano | $0.200 | $1.250 |  |
| OpenAI | GPT-5.4 Pro | $60.000 | $270.000 |  |
| OpenAI | GPT-5.5 | $10.000 | $45.000 |  |
| OpenAI | GPT-5.5 Pro | $60.000 | $270.000 |  |
| xai | Grok 4.1 Fast | $0.200 | $0.500 |  |
| xai | Grok 4.20 | $1.250 | $2.500 |  |
| xai | Grok 4.20 Multi-Agent | $1.250 | $2.500 |  |
| xai | Grok 4.3 | $1.250 | $2.500 |  |

---
