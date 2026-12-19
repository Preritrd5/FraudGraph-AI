# FraudGraph AI — Phase 5 Model Persistence & Versioning Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Module:** `backend/app/ml/registry.py`  
**Storage Backend:** Supabase Storage (`models` private bucket) + PostgreSQL `ml_models` & `ml_evaluations`

---

## 1. Persisted Model Registry Inventory (`ml_models = 5`, `ml_evaluations = 15`)

Every trained experiment persists a self-contained Joblib bundle containing the fitted Scikit-learn `Pipeline` (`ColumnTransformer` + estimator), ordered feature column manifest, validation ECDF score anchors, and training metadata, serialized to Supabase Storage with retry protection (`3` attempts, exponential backoff, `120s` upload timeout) and SHA-256 verification before `joblib.load()`:

| Version Tag | Algorithm | Tier | Size (Bytes) | SHA-256 Digest | Storage Key | Active |
|---|---|---|---:|---|---|---|
| `one_class_svm-tier1_tx-n25000-20261213083241` | `one_class_svm` | `tier1_tx` | `15,110` | `9ec01d43...cbcc` | `shared/one_class_svm-tier1_tx-n25000-20261213083241.joblib` | `false` |
| `one_class_svm-tier2_behaviour-n25000-20261214115951` | `one_class_svm` | `tier2_behaviour` | `73,449` | `1396ee3f...c8a1` | `shared/one_class_svm-tier2_behaviour-n25000-20261214115951.joblib` | `false` |
| `one_class_svm-tier3_graph-n25000-20261214123345` | `one_class_svm` | `tier3_graph` | `221,461` | `7b4f07c6...70c1` | `shared/one_class_svm-tier3_graph-n25000-20261214123345.joblib` | **`true`** (`7a628a19-...ef158efb`) |
| `isolation_forest-tier3_graph-n25000-20261214123527` | `isolation_forest` | `tier3_graph` | `1,265,488` | `538a27ed...c669` | `shared/isolation_forest-tier3_graph-n25000-20261214123527.joblib` | `false` |
| `lof-tier3_graph-n10000-20261214124313` | `lof` | `tier3_graph` | `2,643,296` | `1a89343a...9394` | `shared/lof-tier3_graph-n10000-20261214124313.joblib` | `false` |

---

## 2. Integrity & Deserialization Security

- **Pre-load Checksum Guard:** `registry.py` computes the SHA-256 hex digest of any downloaded or cached `.joblib` artifact and verifies an exact match against `ml_models.sha256_digest` prior to invoking `joblib.load()`.
- **Model Activation (`POST /api/v1/ml/models/{model_id}/activate`):** Atomically flips `is_active` across the dataset's candidate models inside PostgreSQL, enabling zero-downtime switching inside the ML Lab without editing source code.
