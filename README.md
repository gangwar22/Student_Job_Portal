# Rozgar — Nearby Blue-Collar Work & Voice RAG Assistant

**Rozgar** connects India's informal and blue-collar workforce (cooks, drivers, security guards, helpers, cleaners) with local recruiters using **phone-number-only OTP login**, **GeoJSON location-based job matching**, **two-way trust ratings**, and **Ask Rozgar**, a voice-first RAG assistant powered by `speech-to-speech` (Web Speech STT + Piper neural TTS) and MongoDB Atlas Vector Search.

New worker accounts start with clearly marked sample profile details; workers must replace and confirm them to remove the sample label. Workers cannot browse other workers' profiles. Admins can view worker profiles; recruiters can see professional details only for applicants to their own jobs. Phone numbers and uploaded PDF resumes are not exposed to recruiters; admins retain access.

Only worker profiles can store a resume PDF, LinkedIn, GitHub, and portfolio links. Recruiters can view a worker's professional links only after that worker applies to one of their jobs.

When a recruiter rejects an application, the worker sees the rejected status in My Applications. Recruiters may optionally include brief feedback with the rejection.

Recruiters can post IT & Technology jobs with a role title, technology skills, and required experience. Workers can filter the open-job feed to see IT jobs.

Job locations are entered as addresses and geocoded on save for nearby-job matching; the form does not depend on a map display. New job postings use monthly or yearly pay units.

---

## Project Structure

```text
├── client/                  # React + Vite mobile-first frontend
│   ├── vite.config.js       # Configures speechAssetsPlugin + COOP/COEP headers + /api proxy
│   └── src/
│       ├── api/             # Authenticated REST fetch helper
│       ├── components/      # JobDescription, RatingBadge, RateUserModal, WorkerProfilePanel
│       ├── context/         # AuthContext (JWT session)
│       └── pages/           # Login, WorkerFeed, Applications, RecruiterJobs, PostJob, JobApplicants, Profile, AskRozgar
├── server/                  # Node.js + Express + Mongoose backend
│   ├── config/db.js         # MongoDB connection
│   ├── middleware/auth.js   # JWT verification & role-based access control
│   ├── models/              # User, Job (2dsphere), Application, Rating, Chunk, Otp
│   ├── routes/              # authRoutes, jobRoutes, applicationRoutes, ratingRoutes, assistantRoutes
│   ├── services/            # otpService, aiService (Gemini/OpenAI), ragService (chunking, vector search, reranking)
│   └── scripts/seed.js      # Sample recruiters, workers, geo jobs, applications, ratings, and RAG chunks
└── docs/
    └── ARCHITECTURE_WRITEUP.md  # 1-2 page technical write-up on embedding, vector DB, LLM & k selection
```

---

## Prerequisites

- **Node.js** 18+ (tested with v22)
- **MongoDB Atlas** cluster (M0 free tier or higher, for `$vectorSearch` and `2dsphere` geospatial queries)
- **Gemini API Key** (recommended, for `gemini-3.5-flash-lite` + `gemini-embedding-001`, requested at 768 dimensions) or **OpenAI API Key** (`gpt-4o-mini` + `text-embedding-3-small`)
- **Phone OTP provider**: **Twilio** (`TWILIO_VERIFY_SERVICE_SID` or `TWILIO_PHONE_NUMBER` for real SMS OTP)

---

## Setup Instructions

### 1. Install Dependencies

```bash
cd server
npm install

cd ../client
npm install
```

### 2. Configure Environment Variables

Create `server/.env` from `server/.env.example`:

```bash
cp server/.env.example server/.env
```

Fill in at minimum:
- `MONGODB_URI` — Your free MongoDB Atlas M0 connection string
- `JWT_SECRET` — A strong random string (32+ characters)
- `GEMINI_API_KEY` — Free Google AI Studio key (`https://aistudio.google.com/apikey`, no credit card needed)
- `ADMIN_PASSKEY` — A strong private passkey for `/admin`
- **Twilio Credentials**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_VERIFY_SERVICE_SID` (Twilio Verify, recommended) or `TWILIO_PHONE_NUMBER` (Twilio SMS)

> **Security:** Never commit `.env` files or API keys to Git. `.gitignore` ignores all `.env` files by default.

### 3. Create the MongoDB Atlas Vector Search Index

In **MongoDB Atlas → Database → Atlas Search / Vector Search**, create an index named `chunk_vector_index` on the `chunks` collection:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    }
  ]
}
```

> **Note:** Set `numDimensions` to `768` for Gemini embeddings (the server requests 768-dimensional vectors) or `1536` for OpenAI `text-embedding-3-small`. Including `userId` as a `filter` field is **mandatory** so `$vectorSearch` pre-filters strictly to the authenticated worker's records before scoring.

### 4. Seed Sample Data

```bash
cd server
npm run seed
```

This creates:
- **Recruiters:** `9876543210` (Rajesh Sharma), `9876543211` (Priya Nair), `9876543212` (Vikram Singh), `9876543213` (Meena Patel)
- **Workers:** `9123456780` (Ramesh Kumar — shortlisted Cook, 5.0 rating), `9123456781` (Suresh Yadav — Driver, 4.0 rating), `9123456782` (Anita Devi — new user, 0 ratings), `9123456783` (Deepak Verma — hired Plumber)
- **Geo-indexed Jobs** around Indiranagar, Bengaluru (`12.9716, 77.6412`), with jobs both inside 5 km, between 5–10 km, and beyond 10 km.
- **Applications, Two-way Ratings, and RAG chunks**, including worker profile chunks when an AI provider is configured. New postings support daily, monthly, or yearly pay with days or months duration.

### 5. Run the App Locally

In two terminals:

```bash
# Terminal 1 — Backend API (port 5001)
cd server
npm run dev

# Terminal 2 — Frontend Vite App (port 5173)
cd client
npm run dev
```

Open `http://localhost:5173` in Chrome or Edge (for Web Speech STT + Piper WASM TTS).

---

## Key API Endpoints

| Method & Path | Role | Purpose |
| --- | --- | --- |
| `POST /api/auth/send-otp` | Public | Validate 10-digit Indian phone and send OTP |
| `POST /api/auth/verify-otp` | Public | Verify OTP; returns JWT for returning user or `signupToken` for new user |
| `POST /api/auth/complete-signup` | Public | Complete signup with role (`worker` / `recruiter`) and name |
| `POST /api/jobs` | Recruiter | Post a new geo-indexed job |
| `GET /api/jobs/nearby` | Auth | `$geoNear` query within 1–10 km sorted nearest first |
| `GET /api/jobs/my` | Recruiter | View own posted jobs and applicant counts |
| `PATCH /api/jobs/:id` | Recruiter | Edit or close/reopen own job |
| `PATCH /api/jobs/:id/complete` | Recruiter | Mark `in_progress` job completed and index RAG chunks |
| `POST /api/applications` | Worker | One-tap apply (duplicate prevented) |
| `GET /api/applications/my` | Worker | View own applications and statuses |
| `GET /api/applications/job/:jobId` | Recruiter | View applicants sorted by rating |
| `PATCH /api/applications/:id/status` | Recruiter | Shortlist, reject, or hire (moves job to `in_progress`) |
| `POST /api/ratings` | Auth | Submit 1–5 star rating for a completed job participant |
| `GET /api/ratings/user/:userId` | Owner / Admin / Recruiter of an applicant | View average rating, count (`"New"` if 0), and past reviews |
| `POST /api/assistant/ask` | Worker | Voice/text RAG pipeline (JWT `userId` filter + `$vectorSearch` + rerank + LLM) |
| `GET /api/assistant/chunks` | Worker | Inspect indexed RAG chunks for the logged-in worker |

---

## Demo Walkthrough

1. **Recruiter posts a job:** Log in with `9876543210`, open **Post Job**, enter an address near Indiranagar, and submit to geocode it.
2. **Worker sees nearby feed:** Log in with `9123456780` at Indiranagar (`12.9716, 77.6412`). Jobs within `5 km` appear sorted nearest first; the `11.8 km` Whitefield job stays hidden; the `5.2 km` Koramangala job appears when sliding radius to `6+ km`.
3. **Apply → Shortlist → Hire → Complete → Rate:** Worker taps **Apply in 1 Tap**; Recruiter sorts applicants by rating, shortlists/hires, marks job **Completed**, and both sides rate each other.
4. **Ask Rozgar voice loop & RAG debug:**
   - Ask `"What jobs are near me?"`, `"What is my rating?"`, `"What happened with my last application?"`, and follow up `"Which of those pays the most?"`.
   - Expand **RAG Retrieval Debug View** to inspect `userIdFiltered`, `vectorScore`, `rerankScore`, and `whySelected` for each retrieved chunk.
   - Switch to Worker 2 (`9123456781`) and ask the same question: only Suresh's records return; asking about Ramesh's jobs returns `"I could not find that in your records."`.

---

## Production Deployment (Backend on Render + Frontend on Vercel)

### 1. Deploy Backend on Render (`server/`)

Create a new **Web Service** on [Render](https://render.com) connected to your repository (or deploy via [render.yaml](render.yaml)):
- **Root Directory:** `server`
- **Build Command:** `npm ci --omit=dev`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

Set these **Environment Variables** on Render:
- `NODE_ENV=production`
- `SERVE_CLIENT=false`
- `TRUST_PROXY=true`
- `MONGODB_URI` — Your MongoDB Atlas connection string
- `JWT_SECRET` — Strong random string (32+ characters)
- `ADMIN_PASSKEY` — Private passkey for `/admin`
- `CLIENT_URL` — Your Vercel frontend URL(s), comma-separated (e.g. `https://your-app.vercel.app,https://*.vercel.app`)
- `GEMINI_API_KEY` (or `OPENAI_API_KEY`) — Required for Ask Rozgar RAG & embeddings
- `OTP_PROVIDER=demo` (or `twilio` + Twilio credentials for real SMS)

### 2. Deploy Frontend on Vercel (`client/`)

Import the repository into [Vercel](https://vercel.com):
- **Root Directory:** `client`
- **Framework Preset:** `Vite` (configured in [client/vercel.json](client/vercel.json))
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Set this **Environment Variable** on Vercel:
- `VITE_API_BASE_URL` — Your Render backend URL (e.g. `https://rozgar-api.onrender.com/api`)

> Note: After Vercel gives you the live `https://...vercel.app` URL, make sure it is included in `CLIENT_URL` on Render so CORS allows browser requests.

### Optional: Single-Service Docker Deployment

```bash
docker build -t rozgar-job-portal .
docker run -p 5001:5001 --env-file server/.env -e NODE_ENV=production rozgar-job-portal
```
