# FamilyDoc

A family health record manager that turns photographed or scanned medical
documents into structured, searchable records.

Upload a prescription or lab report — including handwritten ones — and FamilyDoc
reads it with a vision model, extracts the medications, tests and diagnosis into
structured fields, and indexes it for semantic search across a patient's history.

**Live demo:** _(added after deploy)_

## Features

- **Multi-patient records** — one account manages documents for the whole family
- **Handwritten prescription reading** — images go straight to a vision model,
  which handles cursive and mixed Hindi/English better than classical OCR
- **Structured extraction** — medications, dosages, tests, lab values, diagnosis
  and doctor pulled out into typed JSON, not just free text
- **Semantic search** — ask "when was my last blood test" rather than matching
  keywords; embeddings are generated locally and searched with pgvector
- **Private by default** — Postgres row-level security scopes every record to
  its owner; files live in a private Supabase Storage bucket

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 (App Router) |
| UI | Tailwind CSS v4, Framer Motion |
| Auth & data | Supabase (Postgres + RLS + Storage) |
| Extraction | Groq — `llama-4-scout` (vision), `llama-3.3-70b` (text) |
| PDF text | `pdf-parse` |
| Embeddings | `all-MiniLM-L6-v2` via `@xenova/transformers`, run locally (384-dim) |
| Vector search | pgvector `match_documents` RPC |
| Hosting | Vercel |

Embeddings run in-process rather than through an API: it removes a paid
dependency, keeps document text from leaving the server, and the model is small
enough (~25 MB) to load inside a serverless function.

## How a document is processed

```
upload → PDF?  ── yes ─→ pdf-parse ──→ llama-3.3-70b  ─┐
          │                                            ├─→ structured JSON
          └─ no  ─→ base64 image ──→ llama-4-scout ────┘        │
                                                                ▼
                                          embed summary (MiniLM, 384-dim)
                                                                │
                                                                ▼
                                    Postgres row + private Storage upload
```

## Running locally

```bash
git clone https://github.com/afraazhashmi/FamilyDoc.git
cd FamilyDoc
npm install
cp .env.example .env.local   # then fill in your keys
npm run dev
```

Requires a Supabase project with the `pgvector` extension enabled, a
`medical-docs` storage bucket, and the `match_documents` RPC.

## Project status

Final-year B.Tech CSE project, built across two semesters. The current release
covers record capture, extraction and search. A medication-intelligence engine —
interaction checking and dose scheduling — is designed and planned in
[`docs/`](docs/) and is the next milestone.
