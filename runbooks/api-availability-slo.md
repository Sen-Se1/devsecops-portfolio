# Runbook: `ApiAvailabilitySLOBreached` / `ApiAvailabilitySLOBurnWarning`

## 1. Alert Overview

| Field | Value |
| :--- | :--- |
| **Alerts** | `ApiAvailabilitySLOBreached` (`critical`, `< 99%` for `2m`) / `ApiAvailabilitySLOBurnWarning` (`warning`, `< 99.5%` for `1m`) |
| **Service** | `devsecops-portfolio-api` (`GET /api/metrics` on port `4000`) |
| **SLI** | Percentage of non-`5xx` HTTP requests over a rolling `5m` window |
| **SLO Target** | Availability **>= 99.0%** over `30d` (error budget: `1.0%`, ~`7h 12m`/month) |
| **User Impact** | Users may experience failed API requests (`500`/`502`/`503`/`504`) on `/api/contact`, `/api/projects`, `/api/skills`, or `/api/profile` |

---

## 2. Immediate Triage (First 2 Minutes)

Replace `<ns>` with the `namespace` label from the alert (typically `devsecops-portfolio`):

```bash
# 1. Check API pod health, restarts, and readiness
kubectl get pods -n <ns> -l app=api -o wide

# 2. Check recent events in the namespace
kubectl get events -n <ns> --sort-by='.lastTimestamp' | tail -n 20

# 3. Check recent deployments / rollouts (did a change just land?)
kubectl rollout history deployment/api -n <ns>
```

---

## 3. Diagnosis Using Observability Stack

### 3.1 Identify Failing Routes & Status Codes (Prometheus)

```promql
# Error rate per route and status code
sum by (route, status) (rate(http_requests_total{job="devsecops-portfolio-api", namespace="<ns>", status=~"5.."}[5m]))

# Ready API replicas
sum(kube_pod_status_ready{condition="true", namespace="<ns>", pod=~"api-.*"})
```

Open Grafana dashboard **DevSecOps Portfolio - API Monitoring** (`/d/devsecops-api-monitoring/devsecops-portfolio-api-monitoring`) to inspect request rate, error rate, `p50`/`p95`/`p99` latency, and per-pod balance.

### 3.2 Inspect API Error Logs (Loki / kubectl)

In Grafana (**Explore → Loki**):

```logql
{app="api", namespace="<ns>"} |= "\"status\":5"
```

Or directly via `kubectl`:

```bash
kubectl logs -n <ns> -l app=api --tail=100 --prefix=true
```

Copy the `correlationId` and `traceId` from a failing JSON log line.

### 3.3 Inspect Distributed Trace (Tempo)

In Grafana (**Explore → Tempo**), open the `traceId` copied from Loki to pinpoint whether the `5xx` originates inside the Express API, PostgreSQL (`prisma`), or Floci (`S3`/`SQS`).

### 3.4 Check Core Dependencies

```bash
# PostgreSQL pod & connectivity
kubectl get pods -n <ns> -l app=postgres

# Floci local AWS emulator pod
kubectl get pods -n floci
```

---

## 4. Remediation Actions

Choose the action matching the root cause found in Section 3:

1. **Regression after a recent deployment:**
   - Roll back via GitOps (`devsecops-portfolio-gitops`, preferred so Argo CD stays in sync) or temporarily with:
     ```bash
     kubectl rollout undo deployment/api -n <ns>
     kubectl rollout status deployment/api -n <ns> --timeout=120s
     ```
2. **Stuck or unhealthy API pod:**
   ```bash
   kubectl delete pod -n <ns> <failing-pod-name>
   kubectl get pods -n <ns> -l app=api -w
   ```
3. **Database (`postgres`) or Floci unavailable:**
   - Inspect failing dependency logs: `kubectl logs -n <ns> -l app=postgres --tail=50` or `kubectl logs -n floci -l app=floci --tail=50`.
   - Restart the affected dependency pod if it is wedged, and confirm API readiness probes recover.
4. **High load / resource saturation:**
   - Scale replicas temporarily:
     ```bash
     kubectl scale deployment/api -n <ns> --replicas=3
     ```
   - Verify CPU/memory limits in Grafana (**Cluster Overview** dashboard).

---

## 5. Verification & Closure

1. Confirm all API pods are `1/1 Running` with no ongoing restarts:
   ```bash
   kubectl get pods -n <ns> -l app=api
   ```
2. Verify the API responds normally:
   ```bash
   curl -sk https://portfolio.local/api/health
   ```
3. Confirm availability SLI is back **>= 99%** and both alerts return to `inactive` in Prometheus (`/api/v1/alerts`).

---

## 6. Post-Incident Follow-Up

- Record incident timeline, root cause, `correlationId`/`traceId` examples, and total downtime.
- Deduct the outage duration from the 30-day error budget (`432 min` total for a `99%` SLO).
- Create follow-up tickets for preventive fixes (tests, resource limits, retry/timeout tuning, or new alerting thresholds).

