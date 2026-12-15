# Ask Rozgar — RAG & Voice Architecture Write-Up

## 1. Problem Context & Design Goals

**Ask Rozgar** enables blue-collar workers with limited literacy to query their personal job history, application statuses, received ratings, and nearby open jobs using natural speech. Because user records change frequently (e.g., an application moves from `applied` to `shortlisted` to `hired`), and because leaking one worker's private ratings or applications to another user is unacceptable, Ask Rozgar cannot rely on static prompts or passing the entire database to an LLM.

The pipeline was designed around four strict requirements:
1. **Strict per-user data isolation** enforced from the JWT (`req.user.userId`), never from the request body.
2. **Fresh records** through write-path chunk upserts, plus JWT-scoped reconciliation before retrieval to repair missing or stale chunks after transient failures.
3. **Low end-to-end latency (~1–3 seconds server-side)** suitable for conversational voice UX.
4. **Transparent retrieval observability** so every answer exposes the exact chunks retrieved, their scores, and why they were chosen.

---

## 2. Embedding Model Selection

- **Selected Model:** Google Gemini `gemini-embedding-001` requested at 768 dimensions (the default); or OpenAI `text-embedding-3-small` at 1536 dimensions when configured via `AI_PROVIDER=openai`.
- **Why this model:**
  - **Compact dimensionality (768 floats):** Lower memory footprint in MongoDB Atlas and faster cosine similarity computation compared to 1536/3072-dim models, while retaining strong semantic accuracy on short English and Indian-context entity strings (e.g., `"Cook"`, `"Sharma Dhaba"`, `"shortlisted"`, `"Rs 18,000 per month"`).
  - **Semantic matching across colloquial phrasing:** Workers rarely speak exact database field names. When a worker asks *"Did the hotel owner pick me?"* or *"How did my last interview go?"*, dense embeddings map those queries close to `"Applied to Cook job at Sharma Dhaba... Application status: shortlisted."` even without exact keyword overlap.

---

## 3. Vector Database & Schema Design

- **Selected Vector DB:** **MongoDB Atlas Vector Search (`$vectorSearch`)** on the `chunks` collection inside the same MongoDB database that stores core `User`, `Job`, `Application`, and `Rating` documents.
- **Why MongoDB Atlas instead of a separate vector store:**
  - **Single operational footprint:** Keeping `Chunk` documents alongside operational data eliminates cross-database synchronization lag and simplifies deployment.
  - **Pre-filtered vector search (`filter: { userId }`):** Atlas `$vectorSearch` applies the `userId` equality filter *before* ANN graph traversal/scoring. This guarantees mathematically that another worker's chunk can never enter the candidate pool—even if their record has higher semantic similarity to the query.
  - **Upsert-by-source-record:** Each `Chunk` carries a unique compound index `{ userId: 1, sourceType: 1, sourceId: 1 }`. When an application changes from `applied` to `shortlisted` or `hired`, `ragService.indexApplicationChunk` overwrites that exact chunk and re-embeds it, preventing stale status duplicates.
  - **Why chunk per record as one short sentence:** A worker's application, rating, or completed job naturally forms one atomic semantic fact (25–45 tokens). Splitting at the record boundary avoids arbitrary token-window cuts and ensures each retrieved chunk is self-contained and unambiguous for the LLM.
  - **Repair after transient failures:** Chunks carry a schema version. Before retrieval, a JWT-scoped reconciliation checks the worker's profile, applications, ratings, and completed jobs, then re-embeds only missing or stale chunks.
  - **Current rating context:** The worker profile chunk includes the latest average rating and count, so later ratings do not leave older rating chunks with stale aggregate values.

---

## 4. Retrieval, Top-`k`, and Hybrid Reranking

- **Candidate Pool & `k` Value:**
  - Atlas `$vectorSearch` fetches `limit = 10` candidates from `numCandidates = 40` per user.
  - Hybrid reranking scores each candidate and selects the **top `k = 5`** chunks (`RAG_TOP_K=5`) that pass a minimum relevance threshold (`RAG_MIN_SCORE=0.25`).
- **Why `k = 5`:**
  - Most worker voice questions target 1–3 recent events (*"What's my rating?"*, *"What happened with my last application?"*), while comparative questions (*"Compare my recent jobs"*) benefit from up to 5 records.
  - Setting `k = 5` keeps the LLM prompt compact (~250–400 input tokens), minimizes latency and cost, and avoids drowning relevant facts in unrelated historical records.
- **Why Hybrid Reranking (75% vector + 15% keyword + 10% recency + intent boost):**
  - Pure vector similarity sometimes ranks an older `job` chunk nearly equal to a newer `application` chunk, or misses an exact place/employer name (`"Sharma Dhaba"`).
  - Adding a lightweight lexical overlap term (`15%`), exponential recency decay (`10%`, 30-day half-life), and source-type intent alignment (`+0.08` when `"rating"`, `"application"`, or `"completed"` appears in the query) explains clearly why one chunk outranks another—and surfaces those exact reasons in the **RAG Retrieval Debug View**.
- **Handling Public Nearby Jobs:**
  - Open jobs do not belong to any single worker, so they are **not** stored per-user in `chunks`. Instead, when the client shares GPS/area coordinates, the backend executes the same `2dsphere` `$geoNear` query (within 5–10 km, capped at 5 nearest jobs) and attaches them to a clearly labeled `NEARBY OPEN JOBS` section separate from `WORKER RECORDS`.

---

## 5. LLM & Voice Pipeline Selection

- **Selected LLM:** **Gemini 3.5 Flash-Lite** (default via the Interactions API, or `gpt-4o-mini` via `AI_PROVIDER=openai`).
- **Why Gemini Flash-Lite / GPT-4o-mini:**
  - Voice assistants require fast time-to-first-audio. Flash-class models generate grounded 1–3 sentence responses in ~400–800 ms at minimal per-query cost.
  - Strict system instructions (`"Answer ONLY using WORKER RECORDS and NEARBY OPEN JOBS... If missing, say 'I could not find that in your records.' Output 1 to 3 plain-text sentences with no markdown."`) prevent hallucinations and produce clean spoken prose.
- **Voice Loop (`speech-to-speech` + `onnxruntime-web`):**
  - **STT:** Browser Web Speech (`useSpeechToText`, `en-IN` locale, silence auto-stop) captures the worker's spoken query with live interim captions.
  - **TTS:** Local Piper neural TTS (`useTextToSpeech`, ONNX Runtime WASM cached in browser) speaks the plain-text reply immediately without round-tripping audio files to the server.
