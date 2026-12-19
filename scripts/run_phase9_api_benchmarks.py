"""Phase 9 Backend API Latency Benchmark Script (Live FastAPI Server on 127.0.0.1:8000)."""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
import time
import uuid

import httpx
from dotenv import dotenv_values
from supabase import create_client

ROOT = Path(__file__).resolve().parents[1]
ENV = dotenv_values(ROOT / ".env")
BASE_URL = "http://127.0.0.1:8000"
OUT_PATH = ROOT / "docs" / "phase-09" / "evidence" / "api_latency_benchmarks.json"


def percentile(vals: list[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = (len(s) - 1) * (p / 100.0)
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return s[lo]
    return s[lo] + (s[hi] - s[lo]) * (idx - lo)


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    sb_url = str(ENV.get("NEXT_PUBLIC_SUPABASE_URL") or ENV.get("SUPABASE_URL") or "")
    sb_pub = str(ENV.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") or ENV.get("SUPABASE_ANON_KEY") or "")
    sb_sec = str(ENV.get("SUPABASE_SECRET_KEY") or "")
    if not (sb_url and sb_pub and sb_sec):
        raise RuntimeError("Missing Supabase credentials in .env")

    admin = create_client(sb_url, sb_sec)
    client_sb = create_client(sb_url, sb_pub)
    tag = uuid.uuid4().hex[:8]
    email = f"bench9_{tag}@example.com"
    pw = f"FG_Bench9_{tag}!9"
    created = admin.auth.admin.create_user({"email": email, "password": pw, "email_confirm": True})
    uid = created.user.id
    try:
        sess = client_sb.auth.sign_in_with_password({"email": email, "password": pw})
        token = sess.session.access_token
        headers = {"Authorization": f"Bearer {token}"}

        endpoints = [
            ("GET", "/api/v1/health/ready", False),
            ("GET", "/api/v1/analytics/summary", True),
            ("GET", "/api/v1/analytics/trends?bucket_hours=6", True),
            ("GET", "/api/v1/analytics/risk-distribution", True),
            ("GET", "/api/v1/transactions?page=1&page_size=25", True),
            ("GET", "/api/v1/accounts?page=1&page_size=20", True),
            ("GET", "/api/v1/alerts?page=1&page_size=20", True),
            ("GET", "/api/v1/graph/explore?max_nodes=300&max_edges=600", True),
            ("GET", "/api/v1/ml/experiments/compare", True),
            ("GET", "/api/v1/cases?page=1&page_size=20", True),
        ]

        results = []
        with httpx.Client(base_url=BASE_URL, timeout=60.0) as http:
            # Find one real tx & account for detail/XAI benchmark
            tx_resp = http.get("/api/v1/transactions?page=1&page_size=5&min_risk=50", headers=headers)
            tx_items = tx_resp.json().get("items", []) if tx_resp.status_code == 200 else []
            sample_tx_id = tx_items[0]["id"] if tx_items else None
            if sample_tx_id:
                endpoints.append(("GET", f"/api/v1/predictions/{sample_tx_id}/explain", True))

            for method, path, auth in endpoints:
                req_headers = headers if auth else {}
                # 2 warmup requests
                for _ in range(2):
                    http.request(method, path, headers=req_headers)
                # 12 measured samples
                latencies: list[float] = []
                statuses: set[int] = set()
                for _ in range(12):
                    t0 = time.perf_counter()
                    r = http.request(method, path, headers=req_headers)
                    dt_ms = (time.perf_counter() - t0) * 1000.0
                    latencies.append(round(dt_ms, 2))
                    statuses.add(r.status_code)
                results.append(
                    {
                        "method": method,
                        "endpoint": path.split("?")[0],
                        "query": path.split("?")[1] if "?" in path else "",
                        "samples": len(latencies),
                        "status_codes": sorted(statuses),
                        "min_ms": round(min(latencies), 2),
                        "p50_ms": round(percentile(latencies, 50), 2),
                        "p95_ms": round(percentile(latencies, 95), 2),
                        "max_ms": round(max(latencies), 2),
                        "mean_ms": round(sum(latencies) / len(latencies), 2),
                    }
                )

        payload = {
            "measured_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "base_url": BASE_URL,
            "warmup_requests_per_endpoint": 2,
            "measured_requests_per_endpoint": 12,
            "endpoints": results,
        }
        OUT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"WROTE {OUT_PATH} ({len(results)} endpoints)")
    finally:
        admin.auth.admin.delete_user(uid)


if __name__ == "__main__":
    main()
