# FraudGraph AI — Complete System Architecture

**Document ID:** `FG-P2-DOC-09`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Architectural Style:** Modular Monolith Backend (FastAPI) + App Router Frontend (Next.js) + Managed Platform (Supabase)  

---

## 1. Architectural Philosophy

FraudGraph AI adopts a **clean modular monolith** separating:
1. **Next.js (TypeScript + Tailwind CSS)** web application for UI, server-side session gating, Plotly/Cytoscape/Three.js visualizations, and Motion transitions.
2. **Python FastAPI** modular backend hosting all compute-intensive domain modules (`ml_engine`, `graph_engine`, `xai_engine`, `replay_engine`, `ai_assistant` via Gemini API, and `ingestion_service`).
3. **Supabase** (`PostgreSQL + Auth + Storage + Realtime`) as the single authoritative persistent and real-time platform—with zero Redis, Neo4j, SQLite, or unnecessary microservices.

---

## 2. Twelve Required System Architecture Diagrams

### Diagram 1 — High-Level System Architecture
```mermaid
flowchart TB
    User["Investigator / Analyst Browser"]
    subgraph FE["Frontend: Next.js App Router (TypeScript + Tailwind)"]
        UI["7 Primary Pages + Auth/Settings<br/>Radix UI, TanStack Table/Query, Motion"]
        Viz["Lazy Client Visualizers<br/>Plotly, Cytoscape.js (2D), Three.js/FG3D (3D)"]
    end
    subgraph BE["Backend: Python FastAPI Modular Monolith"]
        API["REST API + JWT Auth + Rate Limiter"]
        ML["Scikit-learn ML Engine<br/>OneClassSVM, IF, LOF, Joblib"]
        GR["NetworkX Graph Engine<br/>Subgraphs, Communities, Snapshots"]
        XAI["XAI Engine<br/>Deviations, Perturbation, SHAP"]
        REP["Historical Replay & Alert Engine"]
        GEM["Gemini AI Narrative Client<br/>(Server-Side Assistant Only)"]
    end
    subgraph SB["Supabase Managed Platform"]
        AUTH["Supabase Auth (JWT)"]
        PG[("Supabase PostgreSQL + RLS")]
        ST[("Supabase Private Storage")]
        RT["Supabase Realtime"]
    end
    User <--> FE
    FE <-->|"HTTPS JSON + Bearer JWT"| API
    FE <-->|"Session & SSR Cookies"| AUTH
    FE <-->|"Subscribed Alerts / Replay / Jobs"| RT
    API --> ML & GR & XAI & REP & GEM
    API <-->|"Supavisor Pool (DATABASE_URL) / Secret Key"| PG
    API <-->|"Signed URLs / .joblib / Reports"| ST
    ML -->|"Parquet Working Files (Offline ML)"| BE
```

### Diagram 2 — Frontend and Backend Communication
```mermaid
sequenceDiagram
    participant Browser as Next.js Client (TanStack Query)
    participant Next as Next.js Server / Middleware
    participant FastAPI as FastAPI REST API
    participant SupaAuth as Supabase Auth / JWKS

    Browser->>Next: Request protected route (/dashboard)
    Next->>SupaAuth: Validate SSR session cookie
    SupaAuth-->>Next: Valid session + Access JWT
    Browser->>FastAPI: GET /api/v1/dashboard/summary (Authorization: Bearer JWT)
    FastAPI->>FastAPI: Verify JWT signature & claims (sub, role, exp)
    FastAPI-->>Browser: 200 OK JSON DTO (typed Pydantic -> TS)
    Note over Browser,FastAPI: Long-running tasks (ML train, SHAP) return 202 Accepted + job_id
```

### Diagram 3 — Supabase Service Integration
```mermaid
flowchart LR
    Next["Next.js Frontend"] -->|"@supabase/ssr Auth"| Auth["Supabase Auth"]
    Next -->|"Realtime Channels (RLS-gated)"| RT["Supabase Realtime"]
    Next -->|"Signed URL Download"| Storage["Supabase Storage (Private)"]
    FastAPI["FastAPI Backend"] -->|"DATABASE_URL (Pooler)"| PG["Supabase PostgreSQL (RLS)"]
    FastAPI -->|"SUPABASE_SECRET_KEY (Server Only)"| Storage
    FastAPI -->|"Writes alerts / replay / job rows"| PG
    PG -->|"WAL Changes (Selective Tables)"| RT
```

### Diagram 4 — Dataset Ingestion Pipeline
```mermaid
flowchart LR
    Src["HI-Small CSV / ML Lab Upload"] --> Val["Positional Header & Schema Validator"]
    Val --> Clean["Clean Types + Canonical Bank:Account + Sort(ts, row_idx)"]
    Clean --> Parq["Backend Versioned Parquet Store<br/>(Full Dataset ML Lineage)"]
    Clean --> Slice["Bounded Chronological Operational Slice<br/>(Fits 500 MB Free-Tier PostgreSQL)"]
    Slice --> PG[("PostgreSQL: institutions, accounts, transactions")]
    Src -->|"<= Tier File Cap"| ST[("Supabase Storage: datasets/")]
```

### Diagram 5 — Machine Learning Training Pipeline
```mermaid
flowchart TB
    Parq["Sorted Versioned Parquet"] --> Split["Chronological Split (Train < Val < Test)"]
    Split -->|"Train (y=0 only, 5K-50K budget)"| Feat["Causal Tier 1/2/3 Feature Builder"]
    Feat --> Pipe["Fit OHE + RobustScaler + OneClassSVM / IF / LOF"]
    Pipe --> ValEval["Tune Hyperparameters & Threshold tau on Val"]
    ValEval --> TestEval["Frozen X_test Evaluation (PR-AUC, P@K, Latency)"]
    TestEval --> Reg["Save .joblib -> Storage + Metrics -> PostgreSQL"]
```

### Diagram 6 — Transaction Inference Pipeline
```mermaid
flowchart LR
    Tx["Incoming Replayed / Simulated Transaction"] --> Val["Pydantic Input Validation"]
    Val --> Cache["Lookup Account Behavioural State & Prior Graph Snapshot"]
    Cache --> Feat["Assemble Tier 1/2/3 Feature Vector"]
    Feat --> Model["Active Joblib OneClassSVM.decision_function()"]
    Model --> Score["Compute Raw Anomaly Score + Composite Risk (0-100)"]
    Score --> Threshold{"Breach Alert Threshold<br/>or Compound Rule?"}
    Threshold -- Yes --> Alert["Insert Prediction + Alert in PostgreSQL -> Realtime"]
    Threshold -- No --> Pred["Insert Prediction in PostgreSQL"]
```

### Diagram 7 — Graph Analytics Pipeline
```mermaid
flowchart LR
    TxDB["Operational / Snapshot Transactions (non-self-loop)"] --> NX["NetworkX DiGraph Builder"]
    NX --> Comm["Louvain Community Detection & Cluster Scoring"]
    NX --> Sub["Bounded k-Hop Ego Subgraph + Fund-Flow Paths"]
    Sub --> DTO["CanonicalGraphDTO"]
    DTO --> Viz2D["Cytoscape.js (2D)"]
    DTO --> Viz3D["React Force Graph 3D (WebGL)"]
```

### Diagram 8 — Authentication and Authorization Flow
```mermaid
sequenceDiagram
    participant U as User
    participant N as Next.js (@supabase/ssr)
    participant A as Supabase Auth
    participant F as FastAPI API
    participant DB as PostgreSQL (RLS)

    U->>N: Sign In (email + password)
    N->>A: signInWithPassword()
    A-->>N: Access JWT + Refresh Token (HTTP-only cookies)
    U->>F: API Request with Bearer JWT
    F->>F: Verify JWT via Supabase JWT secret / JWKS
    F->>DB: Execute query scoped to user_id / workspace RLS context
    DB-->>F: Authorized rows only
    F-->>U: JSON response (zero secret leakage)
```

### Diagram 9 — Historical Transaction Replay Flow
```mermaid
sequenceDiagram
    participant UI as Transaction Monitor / Dashboard
    participant API as FastAPI Replay Controller
    participant Worker as Async Replay Loop
    participant ML as Active OneClassSVM + State Cache
    participant DB as PostgreSQL + Realtime

    UI->>API: POST /api/v1/replay/start (speed=5x, dataset_id)
    API->>DB: Upsert replay_sessions (status=RUNNING, cursor_idx)
    API-->>UI: 202 Accepted (session_id)
    loop Every batch interval
        Worker->>Worker: Read next chronological chunk from cursor_idx
        Worker->>ML: Score batch + update causal account/graph state
        Worker->>DB: Idempotent upsert predictions, alerts & cursor checkpoint
        DB-->>UI: Selective Realtime broadcast (new alerts + session tick)
    end
```

### Diagram 10 — Explainable AI Workflow
```mermaid
flowchart TB
    Req["User Requests XAI for Transaction T"] --> Fast["Fast Statistical Deviations (<50ms)<br/>Account History Percentiles & Z-Scores"]
    Req --> Pert["Fast Local Perturbation Sensitivity (<50ms)<br/>OneClassSVM.decision_function Deltas"]
    Req --> GraphCtx["Graph Neighborhood Context<br/>Cluster Membership & Counterparty Risk"]
    Req --> ShapOpt{"On-Demand Kernel SHAP<br/>Requested or Cached?"}
    ShapOpt -- "Cached in DB" --> Return["Return Unified XAI Payload"]
    ShapOpt -- "Compute Async" --> KShap["shap.KernelExplainer (kmeans K<=30, nsamples<=150)"]
    KShap --> CacheDB["Cache SHAP Values + Latency Metadata in PostgreSQL"]
    CacheDB --> Return
    Return -.->|"Optional Separate Action"| Gem["Gemini API: Summarize Verified Evidence<br/>(Never Computes/Alters ML Scores)"]
```

### Diagram 11 — Fraud Investigation Workflow
```mermaid
flowchart LR
    Alert["Suspicious Alert (PG-05) / Monitor (PG-02)"] --> Graph["Graph Intelligence (PG-03)<br/>Trace Cluster & Fund Flow"]
    Graph --> Acct["Account Intelligence (PG-04)<br/>Baseline & Full History"]
    Acct --> Case["Create Case in Workspace (PG-06)"]
    Case --> Evid["Attach Tx, Alerts, Graph Snapshot, Evidence Files"]
    Evid --> Notes["Add Notes & Human Review Verdict"]
    Notes --> Audit["Immutable Audit Timeline"]
    Audit --> Rep["Generate Report -> Private Supabase Storage (Signed URL)"]
```

### Diagram 12 — Production Deployment Architecture
```mermaid
flowchart TB
    Client["Users / Competition Judges (HTTPS)"]
    Client --> FEHost["Frontend Web Host (Next.js App)<br/>NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_API_URL"]
    Client -->|"Realtime WSS + Auth"| Supa["Supabase Managed Cloud<br/>PostgreSQL + Auth + Storage + Realtime"]
    FEHost <-->|"HTTPS REST API"| BEHost["Persistent Containerized Python Worker<br/>(FastAPI + Scikit-learn + NetworkX + Joblib)<br/>Holds Active Model & Graph Cache in RAM"]
    BEHost <-->|"DATABASE_URL + SUPABASE_SECRET_KEY"| Supa
    BEHost -->|"GEMINI_API_KEY (Server Only)"| Gemini["Google Gemini API"]
```
