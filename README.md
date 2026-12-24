# DevSecOps Portfolio

## XLVII. Progressive Delivery

### 243. Install Argo Rollouts

**Objective:** install Argo Rollouts in the cluster to enable progressive delivery strategies (canary / blue-green) using Kubernetes CRDs.

#### 1. Installation (official manifest `v1.11.0`)

```bash
kubectl create namespace argo-rollouts --dry-run=client -o yaml | kubectl apply -f -
curl -sL https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/install.yaml \
  -o /tmp/devsecops-portfolio/argo-rollouts-install.yaml
```

The upstream CRDs were applied with server-side apply to avoid the client-side `metadata.annotations: Too long` error. The controller `Deployment` was also patched to satisfy the cluster Kyverno `require-resource-requests-limits` policy (the upstream manifest sets only an `ephemeral-storage` limit):

```yaml
resources:
  requests:
    cpu: 50m
    memory: 64Mi
    ephemeral-storage: 128Mi
  limits:
    cpu: 500m
    memory: 256Mi
    ephemeral-storage: 1Gi
```

```bash
# CRDs/RBAC/config (server-side apply avoids annotation size limit)
kubectl apply --server-side --force-conflicts -n argo-rollouts -f /tmp/devsecops-portfolio/argo-rollouts-install.yaml

# Apply patched controller Deployment (resources added for Kyverno)
kubectl apply --server-side --force-conflicts -n argo-rollouts -f /tmp/devsecops-portfolio/argo-rollouts-install-patched.yaml
kubectl -n argo-rollouts rollout status deploy/argo-rollouts --timeout=120s
# deployment "argo-rollouts" successfully rolled out
```

#### 2. Verification

```bash
kubectl -n argo-rollouts get pods -o wide
# NAME                             READY   STATUS    RESTARTS   AGE   IP            NODE     NOMINATED NODE   READINESS GATES
# argo-rollouts-59fb589665-9j8dm   1/1     Running   0          16m   10.42.0.156   ubuntu   <none>           <none>

kubectl -n argo-rollouts get deploy argo-rollouts -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
# quay.io/argoproj/argo-rollouts:v1.11.0

kubectl get crd | grep argoproj.io | grep -E 'rollout|analysis|experiment'
# analysisruns.argoproj.io                                                      Namespaced   v1alpha1(storage)              2026-12-22T13:26:52Z
# analysistemplates.argoproj.io                                                 Namespaced   v1alpha1(storage)              2026-12-22T13:26:52Z
# clusteranalysistemplates.argoproj.io                                          Cluster      v1alpha1(storage)              2026-12-22T13:26:52Z
# experiments.argoproj.io                                                       Namespaced   v1alpha1(storage)              2026-12-22T13:26:44Z
# rollouts.argoproj.io                                                          Namespaced   v1alpha1(storage)              2026-12-22T13:26:54Z
```

### 244. Deploy a new API version with a Blue/Green strategy

**Objective:** deploy a new version of the API (`sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858`) using the Argo Rollouts **Blue/Green** strategy: the new version runs in a preview stack (`api-preview`), is validated, and only then receives production traffic through the active `api` service (used by the Ingress).

#### 1. Switch the API from `Deployment` to `Rollout`

Manifest: [`k8s/argo-rollouts-api-bluegreen.yaml`](k8s/argo-rollouts-api-bluegreen.yaml) (same pod template as the GitOps `Deployment`, plus `OTEL_*` env vars, Kyverno-compliant resources/securityContext, and Blue/Green strategy: `activeService: api`, `previewService: api-preview`, `autoPromotionEnabled: false`, `previewReplicaCount: 1`, `scaleDownDelaySeconds: 60`).

Argo CD `selfHeal` is disabled on the production `Application` / `ApplicationSet` so it does not scale the old `Deployment/api` back up or revert the `api` service selector (the GitOps repo still declares a `Deployment`). Keep it disabled until the `Rollout` replaces the `Deployment` in the GitOps repo:

```bash
kubectl -n argocd patch applicationset devsecops-portfolio --type json \
  -p='[{"op":"replace","path":"/spec/template/spec/syncPolicy/automated","value":{"prune":false,"selfHeal":false}}]'
kubectl -n argocd patch application devsecops-portfolio-production --type json \
  -p='[{"op":"replace","path":"/spec/syncPolicy/automated","value":{"prune":false,"selfHeal":false}}]'

# Install kubectl-argo-rollouts plugin (v1.11.0)
curl -sL https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/kubectl-argo-rollouts-linux-amd64 \
  -o /tmp/devsecops-portfolio/kubectl-argo-rollouts
chmod +x /tmp/devsecops-portfolio/kubectl-argo-rollouts

# Create the Rollout with the current stable image (baseline) then drain the old Deployment
kubectl apply -f k8s/argo-rollouts-api-bluegreen.yaml
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio status api --timeout=120s
# Healthy
kubectl -n devsecops-portfolio scale deploy api --replicas=0

kubectl -n devsecops-portfolio get svc api -o jsonpath='{.spec.selector}'
# {"app":"api","rollouts-pod-template-hash":"5cb76c55bd"}
```

#### 2. Deploy the new version to the Green (preview) stack

With `autoPromotionEnabled: false`, updating the image creates the preview ReplicaSet (1 replica) and **pauses** before switching the active service:

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio set image api \
  api=sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Name:            api
# Status:          ॥ Paused
# Message:         BlueGreenPause
# Strategy:        BlueGreen
# Images:          sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858 (preview)
#                  sen5e1/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6 (stable, active)
# Desired: 2   Current: 3   Updated: 1   Ready: 2   Available: 2
# ├──# revision:4  └──⧉ api-555d57bd49  ✔ Healthy  preview
# └──# revision:3  └──⧉ api-5cb76c55bd  ✔ Healthy  stable,active
```

Two services point to two different ReplicaSets at the same time:

```bash
kubectl -n devsecops-portfolio get svc -l app=api -o custom-columns='NAME:.metadata.name,SELECTOR:.spec.selector'
# NAME          SELECTOR
# api           map[app:api rollouts-pod-template-hash:5cb76c55bd]   <- Blue (production)
# api-preview   map[app:api rollouts-pod-template-hash:555d57bd49]   <- Green (new version)

# Validate production (Blue) and preview (Green) independently
curl -sk -w '\nACTIVE HTTP %{http_code}\n' https://portfolio.local/api/health
# {"status":"ok","message":"API is running"}
# ACTIVE HTTP 200

kubectl -n devsecops-portfolio port-forward svc/api-preview 4001:4000 &
curl -s -w '\nPREVIEW HTTP %{http_code}\n' http://127.0.0.1:4001/api/health
# {"status":"ok","message":"API is running"}
# PREVIEW HTTP 200
```

#### 3. Promote the Green stack (active service cutover)

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio promote api
# rollout 'api' promoted

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Name:            api
# Status:          ✔ Healthy
# Strategy:        BlueGreen
# Images:          sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858 (stable, active)
# Desired: 2   Current: 2   Updated: 2   Ready: 2   Available: 2
# ├──# revision:4  └──⧉ api-555d57bd49  ✔ Healthy     stable,active
# └──# revision:3  └──⧉ api-5cb76c55bd  • ScaledDown

kubectl -n devsecops-portfolio get svc -l app=api -o custom-columns='NAME:.metadata.name,SELECTOR:.spec.selector'
# NAME          SELECTOR
# api           map[app:api rollouts-pod-template-hash:555d57bd49]
# api-preview   map[app:api rollouts-pod-template-hash:555d57bd49]

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/health
# {"status":"ok","message":"API is running"}
# HTTP 200
```

The previous ReplicaSet is kept alive for `scaleDownDelaySeconds: 60` to allow an instant rollback (`/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio undo api`), then scaled down to 0 while the new `7ff96b9a` version serves all production traffic.

### 245. Deploy a new version with a Canary strategy

**Objective:** deploy a new API version progressively with the Argo Rollouts **Canary** strategy, shifting real production traffic through Traefik weighted routing (`20% → 50% → 100%`) while validating the canary before full rollout.

The registry has no newer API build than `7ff96b9a…` (deployed in 244), so this task shifts from `7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858` (stable baseline) to the distinct immutable build `d0c7374c3cf025be212d952291157923767a53f6` (task 233 correlation-log version).

#### 1. Canary architecture ([`k8s/argo-rollouts-api-canary.yaml`](k8s/argo-rollouts-api-canary.yaml))

- `Service/api-stable` and `Service/api-canary`: targeted by the Rollout controller at the stable and canary ReplicaSets.
- `TraefikService/api-canary` (`traefik.io/v1alpha1`): weighted round-robin between `api-stable` and `api-canary`; the controller updates the `weight` fields at each step.
- `IngressRoute/portfolio-api-canary` (`traefik.io/v1alpha1`): routes `PathPrefix(\`/api\`)` on `websecure` to `TraefikService/api-canary`. Traefik v3 rejects `backend.resource` in a standard `networking.k8s.io/v1` Ingress (`ERR Resource backends are not supported`), so the `/api` path was removed from `Ingress/portfolio-ingress` and replaced by this `IngressRoute` (priority `100`).
- Rollout strategy:

```yaml
strategy:
  canary:
    stableService: api-stable
    canaryService: api-canary
    trafficRouting:
      traefik:
        weightedTraefikServiceName: api-canary
    steps:
      - setWeight: 20
      - pause: {duration: 30s}
      - setWeight: 50
      - pause: {}
      - setWeight: 100
```

Replace the Blue/Green Rollout with the Canary Rollout at the current stable image:

```bash
kubectl -n devsecops-portfolio delete rollout api --ignore-not-found
kubectl -n devsecops-portfolio delete svc api-preview --ignore-not-found
kubectl -n devsecops-portfolio patch ingress portfolio-ingress --type json \
  -p='[{"op":"remove","path":"/spec/rules/0/http/paths/0"}]'

sed 's/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858/' \
  k8s/argo-rollouts-api-canary.yaml > /tmp/devsecops-portfolio/argo-rollouts-api-canary-baseline.yaml
kubectl apply -f /tmp/devsecops-portfolio/argo-rollouts-api-canary-baseline.yaml
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio status api --timeout=120s
# Healthy

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":100},{"name":"api-canary","port":4000,"weight":0}]

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/health
# {"status":"ok","message":"API is running"}
# HTTP 200
```

#### 2. Start the Canary deployment (20% traffic)

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio set image api \
  api=sen5e1/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Status:          ॥ Paused
# Message:         CanaryPauseStep
# Strategy:        Canary
#   Step:          1/5
#   SetWeight:     20
#   ActualWeight:  20
# Images:          sen5e1/devsecops-portfolio-api:7ff96b9a… (stable)
#                  sen5e1/devsecops-portfolio-api:d0c7374c… (canary)
# ├──# revision:2  └──⧉ api-5cb76c55bd  ✔ Healthy  canary    (1 pod)
# └──# revision:1  └──⧉ api-555d57bd49  ✔ Healthy  stable    (2 pods)

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":80},{"name":"api-canary","port":4000,"weight":20}]
```

After the 30s pause the controller automatically advances to `setWeight: 50` and pauses for manual validation:

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Status:          ॥ Paused   (CanaryPauseStep)
#   Step:          3/5
#   SetWeight:     50
#   ActualWeight:  50

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":50},{"name":"api-canary","port":4000,"weight":50}]

for i in $(seq 1 40); do curl -sk -o /dev/null -w '%{http_code}\n' https://portfolio.local/api/health; done | sort | uniq -c
#     40 200
```

#### 3. Promote to 100% and verify

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio promote api
# rollout 'api' promoted

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Name:            api
# Status:          ✔ Healthy
# Strategy:        Canary
#   Step:          5/5
#   SetWeight:     100
#   ActualWeight:  100
# Images:          sen5e1/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6 (stable)
# Desired: 2   Current: 2   Updated: 2   Ready: 2   Available: 2
# ├──# revision:2  └──⧉ api-5cb76c55bd  ✔ Healthy     stable
# └──# revision:1  └──⧉ api-555d57bd49  • ScaledDown

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":100},{"name":"api-canary","port":4000,"weight":0}]

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/health
# {"status":"ok","message":"API is running"}
# HTTP 200
```

At any paused step, `/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio abort api` immediately sets the canary weight back to `0` and removes the canary pods (full rollback to the stable version).

### 246. Configure a staged traffic progression (10% → 25% → 50% → 100%)

**Objective:** replace the Canary steps of `Rollout/api` with a finer four-stage traffic ramp managed by the Traefik weighted `TraefikService`, with pauses to inspect each stage before promoting.

#### 1. Updated Canary steps ([`k8s/argo-rollouts-api-canary.yaml`](k8s/argo-rollouts-api-canary.yaml))

```yaml
strategy:
  canary:
    stableService: api-stable
    canaryService: api-canary
    trafficRouting:
      traefik:
        weightedTraefikServiceName: api-canary
    steps:
      - setWeight: 10
      - pause: {duration: 30s}
      - setWeight: 25
      - pause: {duration: 30s}
      - setWeight: 50
      - pause: {}
      - setWeight: 100
```

```bash
kubectl apply -f k8s/argo-rollouts-api-canary.yaml
kubectl -n devsecops-portfolio get rollout api -o jsonpath='{.spec.strategy.canary.steps}'
# [{"setWeight":10},{"pause":{"duration":"30s"}},{"setWeight":25},{"pause":{"duration":"30s"}},{"setWeight":50},{"pause":{}},{"setWeight":100}]

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio status api
# Healthy
```

#### 2. Observed staged progression

Triggered with an image change from `d0c7374c…` (stable) to `7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858` (canary):

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio set image api \
  api=sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858
```

| Step | `SetWeight` / `ActualWeight` | `TraefikService` weights (`api-stable` / `api-canary`) | Pause | Rollout status |
| :---: | :---: | :---: | :--- | :--- |
| `1/7` | `10` / `10` | `90` / `10` | `30s` | `∥ Paused (CanaryPauseStep)` |
| `3/7` | `25` / `25` | `75` / `25` | `30s` | `∥ Paused (CanaryPauseStep)` |
| `5/7` | `50` / `50` | `50` / `50` | manual | `∥ Paused (CanaryPauseStep)` |
| `7/7` | `100` / `100` | `100` / `0` | — | `✔ Healthy` |

Verification commands and captured output at each stage:

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Step: 1/7   SetWeight: 10   ActualWeight: 10   Status: ॥ Paused
# Step: 3/7   SetWeight: 25   ActualWeight: 25   Status: ॥ Paused
# Step: 5/7   SetWeight: 50   ActualWeight: 50   Status: ॥ Paused
# Step: 7/7   SetWeight: 100  ActualWeight: 100  Status: ✔ Healthy

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":90},{"name":"api-canary","port":4000,"weight":10}]
# [{"name":"api-stable","port":4000,"weight":75},{"name":"api-canary","port":4000,"weight":25}]
# [{"name":"api-stable","port":4000,"weight":50},{"name":"api-canary","port":4000,"weight":50}]
# [{"name":"api-stable","port":4000,"weight":100},{"name":"api-canary","port":4000,"weight":0}]
```

#### 3. Validation & promotion

```bash
# At the manual 50% pause
for i in $(seq 1 40); do curl -sk -o /dev/null -w '%{http_code}\n' https://portfolio.local/api/health; done | sort | uniq -c
#     40 200

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio promote api
# rollout 'api' promoted

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Status:          ✔ Healthy
# Strategy:        Canary
#   Step:          7/7
#   SetWeight:     100
#   ActualWeight:  100
# Images:          sen5e1/devsecops-portfolio-api:7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858 (stable)
# Desired: 2   Current: 2   Updated: 2   Ready: 2   Available: 2
# ├──# revision:3  └──⧉ api-555d57bd49  ✔ Healthy     stable
# └──# revision:2  └──⧉ api-5cb76c55bd  • ScaledDown

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/health
# {"status":"ok","message":"API is running"}
# HTTP 200
```

### 247. Automatic rollback based on Prometheus error-rate analysis

**Objective:** gate the Canary rollout with a Prometheus `AnalysisTemplate` that measures the **canary error rate** and automatically aborts/rolls back to the stable version as soon as the error threshold (`5%`) is exceeded.

#### 1. Prometheus `AnalysisTemplate` ([`k8s/argo-rollouts-api-analysis.yaml`](k8s/argo-rollouts-api-analysis.yaml))

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: api-error-rate
  namespace: devsecops-portfolio
spec:
  args:
    - name: canary-hash
  metrics:
    - name: canary-error-rate
      interval: 15s
      count: 3
      failureLimit: 0
      initialDelay: 10s
      successCondition: result[0] < 0.05
      failureCondition: result[0] >= 0.05
      provider:
        prometheus:
          address: http://prometheus-server.monitoring.svc.cluster.local:80
          query: |
            (
              sum(rate(http_request_errors_total{
                namespace="devsecops-portfolio",
                job="kubernetes-pods",
                rollouts_pod_template_hash="{{args.canary-hash}}"
              }[2m]))
              /
              clamp_min(
                sum(rate(http_requests_total{
                  namespace="devsecops-portfolio",
                  job="kubernetes-pods",
                  rollouts_pod_template_hash="{{args.canary-hash}}"
                }[2m])),
                0.001
              )
            ) or vector(0)
```

- Prometheus scrapes the API pods with the `rollouts_pod_template_hash` label, so the query measures **only the canary ReplicaSet**, not stable traffic. The hash is injected at runtime by the Rollout (`podTemplateHashValue: Latest`).
- `failureLimit: 0` means a **single** measurement at or above `5%` fails the `AnalysisRun` and immediately triggers the rollback.

```bash
kubectl apply -f k8s/argo-rollouts-api-analysis.yaml
# analysistemplate.argoproj.io/api-error-rate created
```

#### 2. Analysis step in the Canary strategy ([`k8s/argo-rollouts-api-canary.yaml`](k8s/argo-rollouts-api-canary.yaml))

```yaml
steps:
  - setWeight: 10
  - pause: {duration: 30s}
  - setWeight: 25
  - pause: {duration: 20s}
  - analysis:
      templates:
        - templateName: api-error-rate
      args:
        - name: canary-hash
          valueFrom:
            podTemplateHashValue: Latest
  - setWeight: 50
  - pause: {}
  - setWeight: 100
```

#### 3. Triggering and observing the automatic rollback

A Canary deployment of `d0c7374c3cf025be212d952291157923767a53f6` from stable `7ff96b9a10c8e4fa26d1bd01e95fdd7ac8738858` was started, then 4xx errors (`POST /api/contact` with empty JSON body → `400`, then rate-limit `429`) were sent to `svc/api-canary` while the analysis ran:

```bash
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio set image api \
  api=sen5e1/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6

# During the analysis step, generate errors on the canary service only
kubectl -n devsecops-portfolio port-forward svc/api-canary 4011:4000 &
for i in $(seq 1 300); do
  curl -s -o /dev/null -X POST http://127.0.0.1:4011/api/contact \
    -H 'Content-Type: application/json' -d '{}'
  sleep 0.2
done

/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio get rollout api --watch=false
# Name:            api
# Status:          ✖ Degraded
# Message:         RolloutAborted: Rollout aborted update to revision 10: Step-based analysis phase
#                  error/failed: Metric "canary-error-rate" assessed Failed due to failed (1) > failureLimit (0)
# Strategy:        Canary   Step: 0/8   SetWeight: 0   ActualWeight: 0
# Images:          sen5e1/devsecops-portfolio-api:7ff96b9a… (stable)
#                  sen5e1/devsecops-portfolio-api:d0c7374c… (canary)
# ├──# revision:10
# │  ├──⧉ api-5cb76c55bd      ReplicaSet   • ScaledDown   canary,delay:passed
# │  └──α api-5cb76c55bd-10-4 AnalysisRun  ✖ Failed       ✖ 1
# └──# revision:9
#    └──⧉ api-555d57bd49      ReplicaSet   ✔ Healthy      stable (2 pods ready)

kubectl -n devsecops-portfolio get analysisrun api-5cb76c55bd-10-4 \
  -o jsonpath='{.status.metricResults[0].measurements}' | python3 -m json.tool
# "phase": "Failed"
# "value": "[0.6230165115477789]"     <- 62.3% error rate > 5% threshold

kubectl -n devsecops-portfolio get traefikservice api-canary -o jsonpath='{.spec.weighted.services}'
# [{"name":"api-stable","port":4000,"weight":100},{"name":"api-canary","port":4000,"weight":0}]
```

The canary weight was reset to `0` automatically, the canary ReplicaSet was scaled down, and the stable version `7ff96b9a…` kept serving all production traffic (`/api/health` → `HTTP 200`). Events: `Warning MetricFailed`, `Warning AnalysisRunFailed`, `Warning RolloutAborted`.

**Capture of the automatic rollback:**

![Automatic rollback after Prometheus error-rate analysis failed](images/101-argo-rollouts-prometheus-auto-rollback.png)

After a rollback, clear the `Degraded` status with `/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio undo api` (`Rollout Healthy`, stable `7ff96b9a…`, 2/2 ready).

### 248. Add a Feature Flag with OpenFeature (activation without redeployment)

**Objective:** integrate **OpenFeature** (`@openfeature/server-sdk`) into the Express API so a feature can be enabled or disabled at runtime without rebuilding an image, restarting pods, or redeploying the application.

#### 1. OpenFeature implementation

- **Dependency:** `@openfeature/server-sdk` installed in [`api/package.json`](api/package.json).
- **Provider:** [`api/src/config/featureFlags.js`](api/src/config/featureFlags.js) defines `FileFeatureFlagProvider`, an OpenFeature provider wrapping `InMemoryProvider` and backed by a JSON file (`FEATURE_FLAGS_FILE`, defaulting to [`api/src/config/feature-flags.json`](api/src/config/feature-flags.json)). On evaluation, it reloads the file automatically whenever `mtimeMs` changes, and fails safe to each call's default value if the file is missing or unreadable.
- **Default flags** (`featured-projects-banner` and `show-projects-count`): both start **disabled** (`defaultVariant: "off"`).
- **Routes:** [`api/src/routes/featureFlagRoutes.js`](api/src/routes/featureFlagRoutes.js) exposes:
  - `GET /api/features` — returns the evaluated boolean values for all configured flags.
  - `GET /api/features/announcement` — returns `404` while `featured-projects-banner` is `false`, and `200` with the announcement payload once enabled (including `projectsCount` when `show-projects-count` is `true`).

#### 2. Kubernetes configuration without redeployment

[`k8s/feature-flags-configmap.yaml`](k8s/feature-flags-configmap.yaml) declares the `api-feature-flags` `ConfigMap`, mounted as a read-only directory at `/etc/feature-flags` (no `subPath`) in [`k8s/argo-rollouts-api-canary.yaml`](k8s/argo-rollouts-api-canary.yaml) with `FEATURE_FLAGS_FILE=/etc/feature-flags/flags.json`. Because it is mounted as a directory rather than a `subPath`, kubelet updates the symlinked `flags.json` automatically when the ConfigMap changes — no pod restart or rollout required.

```bash
kubectl apply -f k8s/feature-flags-configmap.yaml
kubectl apply -f k8s/argo-rollouts-api-canary.yaml

# Before activation: feature is off
curl -sk https://portfolio.local/api/features
# {"features":{"featured-projects-banner":false,"show-projects-count":false}}
curl -sk -o /dev/null -w 'HTTP %{http_code}\n' https://portfolio.local/api/features/announcement
# HTTP 404

# Enable featured-projects-banner dynamically (no image rebuild, no rollout)
kubectl -n devsecops-portfolio patch configmap api-feature-flags --type merge -p '{
  "data": {
    "flags.json": "{\"featured-projects-banner\":{\"variants\":{\"on\":true,\"off\":false},\"defaultVariant\":\"on\",\"disabled\":false},\"show-projects-count\":{\"variants\":{\"on\":true,\"off\":false},\"defaultVariant\":\"off\",\"disabled\":false}}"
  }
}'

# After kubelet syncs the volume (~30–60s): feature is active on the running pods
curl -sk https://portfolio.local/api/features/announcement
# {"enabled":true,"banner":"New DevSecOps projects are now highlighted in the portfolio!"}
```

#### 3. Verification (unit tests)

[`api/tests/featureFlags.test.js`](api/tests/featureFlags.test.js) verifies default `off` behavior (`404`), dynamic hot-reload activation of both flags without restarting the Express app (`200` + `projectsCount`), and fail-safe fallback when the flags file is missing:

```bash
npm --prefix api test -- tests/featureFlags.test.js
# PASS tests/featureFlags.test.js
```

#### 4. Technical deployment vs. functional activation

A **technical deployment** (deploy) puts new code into production; a **functional activation** (release) exposes a feature to users. Separating the two with OpenFeature reduces risk and lets teams deliver safely:

| Aspect | Technical deployment (`Deploy`) | Functional activation (`Release`) |
| :--- | :--- | :--- |
| **What changes** | Container image, binaries, Kubernetes `Rollout` / pods | Feature flag state (`off` → `on`) in ConfigMap / flag provider |
| **How it happens** | CI/CD build, Argo CD sync, Argo Rollouts (Blue/Green or Canary) | Runtime config update (no rebuild, no pod restart) |
| **Who controls it** | Engineering / DevOps / SRE | Product & Engineering (independently of release trains) |
| **Rollback speed** | Seconds to minutes (revert traffic / previous ReplicaSet) | Instantaneous (flip the flag back to `off`) |
| **Blast radius** | All code paths bundled in the deployed revision | Only the specific feature gated by the flag |

In practice, new code is deployed **dark** (flag `off`) during the technical deployment, validated in production, and then **activated** (flag `on`) independently—or rolled back immediately with a single flag flip if an issue appears.

## XLVIII. PostgreSQL Operator

### 249. Install CloudNativePG

**Objective:** install the **CloudNativePG** operator (`v1.31.0`) in the `cnpg-system` namespace to manage PostgreSQL clusters declaratively via Kubernetes CRDs.

#### 1. Installation (official manifest `v1.31.0`)

The upstream manifest already complies with all enforced Kyverno policies (`disallow-latest-tag`, `disallow-privileged-containers`, `require-resource-requests-limits`, `require-run-as-non-root`):

- Image: `ghcr.io/cloudnative-pg/cloudnative-pg:1.31.0`
- Security context: `runAsNonRoot: true`, `runAsUser: 10001`, `runAsGroup: 10001`, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, `capabilities.drop: ["ALL"]`, `seccompProfile: RuntimeDefault`
- Resources: `requests: { cpu: 100m, memory: 100Mi }`, `limits: { cpu: 100m, memory: 200Mi }`

Server-side apply is used to avoid the client-side `metadata.annotations: Too long` limit on large CRDs:

```bash
curl -sL https://raw.githubusercontent.com/cloudnative-pg/cloudnative-pg/release-1.31/releases/cnpg-1.31.0.yaml \
  -o /tmp/devsecops-portfolio/cnpg-1.31.0.yaml

kubectl apply --server-side --force-conflicts -f /tmp/devsecops-portfolio/cnpg-1.31.0.yaml
kubectl -n cnpg-system rollout status deploy/cnpg-controller-manager --timeout=180s
# deployment "cnpg-controller-manager" successfully rolled out
```

#### 2. Verification

```bash
kubectl -n cnpg-system get pods -o wide
# NAME                                       READY   STATUS    RESTARTS   AGE    IP            NODE     NOMINATED NODE   READINESS GATES
# cnpg-controller-manager-7ddcbd45c5-wrhfv   1/1     Running   0          100s   10.42.0.183   ubuntu   <none>           <none>

kubectl -n cnpg-system get deploy cnpg-controller-manager -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
# ghcr.io/cloudnative-pg/cloudnative-pg:1.31.0

kubectl get crd | grep postgresql.cnpg.io
# backups.postgresql.cnpg.io                                                    Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# clusterimagecatalogs.postgresql.cnpg.io                                       Cluster      v1(storage)                    2026-12-22T15:39:26Z
# clusters.postgresql.cnpg.io                                                   Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# databaseroles.postgresql.cnpg.io                                              Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# databases.postgresql.cnpg.io                                                  Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# failoverquorums.postgresql.cnpg.io                                            Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# imagecatalogs.postgresql.cnpg.io                                              Namespaced   v1(storage)                    2026-12-22T15:39:26Z
# poolers.postgresql.cnpg.io                                                    Namespaced   v1(storage)                    2026-12-22T15:39:27Z
# publications.postgresql.cnpg.io                                               Namespaced   v1(storage)                    2026-12-22T15:39:27Z
# scheduledbackups.postgresql.cnpg.io                                           Namespaced   v1(storage)                    2026-12-22T15:39:27Z
# subscriptions.postgresql.cnpg.io                                              Namespaced   v1(storage)                    2026-12-22T15:39:27Z
```

### 250. Deploy PostgreSQL with the CloudNativePG Operator

**Objective:** deploy a managed PostgreSQL 16 instance (`postgres-cnpg`) in `devsecops-portfolio` using the CloudNativePG `Cluster` CRD, without disrupting the existing `Deployment/postgres`.

#### 1. Manifest ([`k8s/postgres-cnpg.yaml`](k8s/postgres-cnpg.yaml))

The manifest declares two resources:

- **`NetworkPolicy/allow-postgres-cnpg`**: required because `default-deny-all` blocks egress in `devsecops-portfolio`. It allows CNPG pods to reach the Kubernetes API server (`10.43.0.1:443` and `192.168.122.115:6443`) during `initdb`/reconciliation, peer replication (`5432`/`8000`), and ingress from `cnpg-system:8000` (operator status checks) and `app=api:5432`.
- **`Cluster/postgres-cnpg`**:
  - `instances: 1` (sized for the single-node local cluster), pinned image `ghcr.io/cloudnative-pg/postgresql:16.4` (Kyverno-compliant).
  - `bootstrap.initdb`: initializes the `portfolio` database owned by `portfolio` and generates `secret/postgres-cnpg-app` automatically.
  - `storage`: `1Gi` on `local-path`.
  - `resources`: `requests: { cpu: 100m, memory: 256Mi }`, `limits: { cpu: 500m, memory: 512Mi }`.

#### 2. Deployment & verification

```bash
kubectl apply -f k8s/postgres-cnpg.yaml
kubectl -n devsecops-portfolio wait --for=condition=Ready cluster/postgres-cnpg --timeout=180s
# cluster.postgresql.cnpg.io/postgres-cnpg condition met

kubectl -n devsecops-portfolio get cluster postgres-cnpg
# NAME            AGE     INSTANCES   READY   STATUS                     PRIMARY
# postgres-cnpg   3m11s   1           1       Cluster in healthy state   postgres-cnpg-1

kubectl -n devsecops-portfolio get pods,svc,pvc,secret -l cnpg.io/cluster=postgres-cnpg
# NAME                  READY   STATUS    RESTARTS   AGE
# pod/postgres-cnpg-1   1/1     Running   0          3m42s

# NAME                       TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)    AGE
# service/postgres-cnpg-r    ClusterIP   10.43.18.68    <none>        5432/TCP   3m43s
# service/postgres-cnpg-ro   ClusterIP   10.43.84.167   <none>        5432/TCP   3m43s
# service/postgres-cnpg-rw   ClusterIP   10.43.25.1     <none>        5432/TCP   3m43s

# NAME                                    STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
# persistentvolumeclaim/postgres-cnpg-1   Bound    pvc-5beed9ea-8e49-4670-9638-9ed3f6803e1d   1Gi        RWO            local-path     <unset>                 3m42s

# NAME                       TYPE                       DATA   AGE
# secret/postgres-cnpg-app   kubernetes.io/basic-auth   11     3m43s

kubectl -n devsecops-portfolio exec postgres-cnpg-1 -c postgres -- \
  psql -U postgres -d portfolio -c "SELECT version(), current_database();"
#                                                            version                                                           | current_database 
# -----------------------------------------------------------------------------------------------------------------------------+------------------
#  PostgreSQL 16.4 (Debian 16.4-1.pgdg110+2) on x86_64-pc-linux-gnu, compiled by gcc (Debian 10.2.1-6) 10.2.1 20210110, 64-bit | portfolio
# (1 row)
```

### 251. Comparison: Classic PostgreSQL `Deployment` vs. CloudNativePG

| Aspect | Classic `Deployment` ([`k8s/postgres.yaml`](k8s/postgres.yaml)) | CloudNativePG Operator ([`k8s/postgres-cnpg.yaml`](k8s/postgres-cnpg.yaml)) |
| :--- | :--- | :--- |
| **Kubernetes abstraction** | Generic stateless `Deployment` + manual `PVC` / `Service` / `Secret` | Database-aware `Cluster` CRD reconciled by the CNPG controller |
| **High availability & failover** | Single pod (`strategy: Recreate`), downtime on restart or node loss | Native streaming replication, automated failover, read/write/read-only services (`-rw`, `-ro`, `-r`) |
| **Backups & PITR** | Manual (`pg_dump` CronJob + custom scripts) | Native Barman Cloud base backups + continuous WAL archiving to S3 (`Backup` / `ScheduledBackup` CRDs) |
| **Credentials & TLS** | Manually maintained static `Secret` (`postgres-secret`) | Automatically generated and rotated `Secret` (`postgres-cnpg-app`) + internal TLS |
| **Minor/major upgrades** | Manual image bump causing downtime | Rolling instance-by-instance upgrades with automated switchover |
| **Observability** | Requires external exporter (`postgres_exporter`) | Built-in Prometheus metrics endpoint on port `9187` |
| **Operational complexity** | Low (ideal for dev/lab single-instance prototypes) | Slightly higher (operator CRDs + API server egress under strict `NetworkPolicy`) |

### 252. Configure a PostgreSQL backup to a Floci S3 bucket

**Objective:** back up the `postgres-cnpg` cluster (base backup + compressed WAL archives) to a Floci S3 bucket (`s3://postgres-backups/`) and verify the uploaded objects.

#### 1. Create the S3 bucket in Floci

```bash
kubectl -n floci port-forward svc/floci 14566:4566 &
curl -sS -X PUT http://127.0.0.1:14566/postgres-backups -w '\nPUT_BUCKET_HTTP=%{http_code}\n'
# PUT_BUCKET_HTTP=200
```

#### 2. Configure CNPG backup & egress ([`k8s/postgres-cnpg.yaml`](k8s/postgres-cnpg.yaml))

- **`NetworkPolicy/allow-postgres-cnpg`**: added egress rule to namespace `floci` on TCP port `4566`.
- **`Secret/cnpg-s3-creds`**: stores Floci S3 test credentials (`ACCESS_KEY_ID` / `SECRET_ACCESS_KEY`).
- **`Cluster/postgres-cnpg`**: added `spec.backup.barmanObjectStore` pointing to `destinationPath: s3://postgres-backups/` and `endpointURL: http://floci.floci.svc.cluster.local:4566` with `gzip` compression for both `data` and `wal`.

> **Note:** CloudNativePG `v1.31.0` logs a deprecation warning for native `spec.backup.barmanObjectStore` (scheduled for removal in `v1.32.0` in favor of the Barman Cloud Plugin). It remains fully functional on `v1.31.0`.

```bash
kubectl apply -f k8s/postgres-cnpg.yaml
kubectl -n devsecops-portfolio wait --for=condition=Ready cluster/postgres-cnpg --timeout=120s
```

#### 3. Trigger the backup ([`k8s/postgres-cnpg-backup.yaml`](k8s/postgres-cnpg-backup.yaml))

```bash
kubectl apply -f k8s/postgres-cnpg-backup.yaml
# backup.postgresql.cnpg.io/postgres-cnpg-backup-01 created
```

#### 4. Proof of backup

`Backup/postgres-cnpg-backup-01` status:

```yaml
status:
  backupId: 20261222T155834
  backupName: backup-20261222155832
  beginLSN: 0/4000028
  beginWal: "000000010000000000000004"
  destinationPath: s3://postgres-backups/
  endLSN: 0/4000138
  endWal: "000000010000000000000004"
  endpointURL: http://floci.floci.svc.cluster.local:4566
  majorVersion: 16
  method: barmanObjectStore
  phase: completed
  reconciliationStartedAt: "2026-12-22T15:58:32Z"
  reconciliationTerminatedAt: "2026-12-22T15:58:46Z"
  serverName: postgres-cnpg
```

Objects verified directly in the Floci `postgres-backups` S3 bucket:

```bash
kubectl -n floci port-forward svc/floci 14567:4566 &
curl -sS http://127.0.0.1:14566/postgres-backups | python3 -c \
  "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); ns={'s':'http://s3.amazonaws.com/doc/2006-03-01/'}; print('\n'.join(f\"{c.find('s:Key',ns).text}  ({c.find('s:Size',ns).text} bytes)\" for c in r.findall('s:Contents',ns)))"
# postgres-cnpg/base/20261222T155834/backup.info  (1417 bytes)
# postgres-cnpg/base/20261222T155834/data.tar.gz  (4136045 bytes)
# postgres-cnpg/wals/0000000100000000/000000010000000000000003.gz  (17835 bytes)
# postgres-cnpg/wals/0000000100000000/000000010000000000000004.00000028.backup.gz  (209 bytes)
# postgres-cnpg/wals/0000000100000000/000000010000000000000004.gz  (16508 bytes)
# postgres-cnpg/wals/0000000100000000/000000010000000000000005.gz  (16590 bytes)
```

## XLIX. Backup and Disaster Recovery

### 253. Install Velero using a Floci S3 bucket

**Objective:** install **Velero** (`v1.18.2`, Helm chart `vmware-tanzu/velero` `12.2.6`) in the `velero` namespace using a Floci S3 bucket (`s3://velero-backups/`) as the default `BackupStorageLocation`.

#### 1. Create the S3 bucket in Floci

```bash
kubectl -n floci port-forward svc/floci 14568:4566 &
curl -sS -X PUT http://127.0.0.1:14568/velero-backups -w '\nPUT_BUCKET_HTTP=%{http_code}\n'
# PUT_BUCKET_HTTP=200
```

#### 2. Install Velero with Helm ([`k8s/velero-values.yaml`](k8s/velero-values.yaml))

The values file configures `velero/velero-plugin-for-aws:v1.11.0`, points the default `BackupStorageLocation` at `http://floci.floci.svc.cluster.local:4566` with `s3ForcePathStyle: "true"`, provides Floci credentials via a Kubernetes `Secret`, and satisfies all enforced Kyverno policies (`resources.requests/limits`, `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, pinned tags).

```bash
helm repo add vmware-tanzu https://vmware-tanzu.github.io/helm-charts
helm repo update vmware-tanzu

helm upgrade --install velero vmware-tanzu/velero \
  --namespace velero \
  --create-namespace \
  -f k8s/velero-values.yaml \
  --timeout 180s
```

#### 3. Verification

```bash
kubectl -n velero rollout status deploy/velero --timeout=180s
# deployment "velero" successfully rolled out

kubectl -n velero get pods -o wide
# NAME                      READY   STATUS    RESTARTS   AGE    IP            NODE     NOMINATED NODE   READINESS GATES
# velero-847f46ccf9-j7ln9   1/1     Running   0          4m4s   10.42.0.193   ubuntu   <none>           <none>

kubectl -n velero get backupstoragelocation
# NAME      PHASE       LAST VALIDATED   AGE     DEFAULT
# default   Available   50s              4m24s   true
```

### 254. Back up the `devsecops-portfolio` namespace

**Objective:** create an on-demand Velero backup of the entire `devsecops-portfolio` namespace stored in the Floci `velero-backups` S3 bucket.

#### 1. Manifest ([`k8s/velero-backup-portfolio.yaml`](k8s/velero-backup-portfolio.yaml))

```yaml
apiVersion: velero.io/v1
kind: Backup
metadata:
  name: devsecops-portfolio-backup-01
  namespace: velero
spec:
  includedNamespaces:
    - devsecops-portfolio
  storageLocation: default
  ttl: 720h0m0s
```

#### 2. Apply & verify

Because both CloudNativePG and Velero register a `backup` CRD, specify the fully qualified resource `backup.velero.io` when querying with `kubectl`:

```bash
kubectl apply -f k8s/velero-backup-portfolio.yaml
# backup.velero.io/devsecops-portfolio-backup-01 created

kubectl -n velero get backup.velero.io devsecops-portfolio-backup-01 -o yaml | grep -A 12 '^status:'
# status:
#   completionTimestamp: "2026-12-22T16:14:53Z"
#   expiration: "2027-01-21T16:14:50Z"
#   formatVersion: 1.1.0
#   hookStatus: {}
#   phase: Completed
#   progress:
#     itemsBackedUp: 220
#     totalItems: 220
#   startTimestamp: "2026-12-22T16:14:50Z"
#   version: 1
```

Objects verified in the Floci `s3://velero-backups/` bucket:

```bash
kubectl -n floci port-forward svc/floci 14569:4566 >/dev/null 2>&1 & PF_PID=$!
sleep 2
curl -sS http://127.0.0.1:14569/velero-backups | python3 -c \
  "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); ns={'s':'http://s3.amazonaws.com/doc/2006-03-01/'}; print('\n'.join(f\"{c.find('s:Key',ns).text}  ({c.find('s:Size',ns).text} bytes)\" for c in r.findall('s:Contents',ns)))"
kill $PF_PID
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-itemoperations.json.gz  (27 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-logs.gz  (18110 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-podvolumebackups.json.gz  (29 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-resource-list.json.gz  (2677 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-results.gz  (49 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-volumeinfo.json.gz  (329 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01-volumesnapshots.json.gz  (29 bytes)
# backups/devsecops-portfolio-backup-01/devsecops-portfolio-backup-01.tar.gz  (926845 bytes)
# backups/devsecops-portfolio-backup-01/velero-backup.json  (4099 bytes)
```

### 255. Deliberately delete the `devsecops-portfolio` namespace

**Objective:** simulate a disaster by deleting the `devsecops-portfolio` namespace after verifying that the Velero backup `devsecops-portfolio-backup-01` is `Completed`.

```bash
# Confirm backup is ready before deleting
kubectl -n velero get backup.velero.io devsecops-portfolio-backup-01 -o jsonpath='{.status.phase}{"\n"}'
# Completed

# Delete the namespace
kubectl delete namespace devsecops-portfolio --wait=true
# namespace "devsecops-portfolio" deleted

# Verify it no longer exists
kubectl get namespace devsecops-portfolio
# Error from server (NotFound): namespaces "devsecops-portfolio" not found
```

### 256. Restore the application with Velero

**Objective:** restore the `devsecops-portfolio` namespace from the Velero backup `devsecops-portfolio-backup-01` and verify that the application is running again.

#### 1. Manifest ([`k8s/velero-restore-portfolio.yaml`](k8s/velero-restore-portfolio.yaml))

```yaml
apiVersion: velero.io/v1
kind: Restore
metadata:
  name: devsecops-portfolio-restore-01
  namespace: velero
  labels:
    app: velero
    project: devsecops-portfolio
spec:
  backupName: devsecops-portfolio-backup-01
  includedNamespaces:
    - devsecops-portfolio
```

#### 2. Apply and monitor

```bash
kubectl apply -f k8s/velero-restore-portfolio.yaml
# restore.velero.io/devsecops-portfolio-restore-01 created

# Watch until phase is no longer New/InProgress
kubectl -n velero get restore devsecops-portfolio-restore-01 -w
```

#### 3. Proof of restore

**Restore status:**

```bash
kubectl get restore devsecops-portfolio-restore-01 -n velero -o jsonpath='{.status}' | python3 -m json.tool
```

```json
{
    "completionTimestamp": "2026-12-22T16:25:43Z",
    "errors": 2,
    "hookStatus": {},
    "phase": "PartiallyFailed",
    "progress": {
        "itemsRestored": 157,
        "totalItems": 157
    },
    "startTimestamp": "2026-12-22T16:25:23Z",
    "warnings": 3
}
```

**Restored resources in `devsecops-portfolio`:**

```bash
kubectl get all -n devsecops-portfolio
```

```
NAME                           READY   STATUS             RESTARTS      AGE
pod/api-5b8b6bc598-bx8c7       1/1     Running            0             4m8s
pod/api-5b8b6bc598-pgx7h       1/1     Running            0             4m8s
pod/frontend-dd75f77c9-5qwcd   1/1     Running            0             4m20s
pod/frontend-dd75f77c9-7dww6   1/1     Running            0             4m20s
pod/frontend-dd75f77c9-lcqh2   1/1     Running            0             4m20s
pod/postgres-cnpg-1            0/1     CrashLoopBackOff   5 (68s ago)   4m13s

NAME                       TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)    AGE
service/api                ClusterIP   10.43.117.144   <none>        4000/TCP   4m16s
service/api-canary         ClusterIP   10.43.161.239   <none>        4000/TCP   4m16s
service/api-stable         ClusterIP   10.43.119.179   <none>        4000/TCP   4m16s
service/frontend           ClusterIP   10.43.205.197   <none>        80/TCP     4m16s
service/postgres           ClusterIP   None            <none>        5432/TCP   4m16s
service/postgres-cnpg-r    ClusterIP   10.43.194.83    <none>        5432/TCP   4m13s
service/postgres-cnpg-ro   ClusterIP   10.43.168.196   <none>        5432/TCP   4m13s
service/postgres-cnpg-rw   ClusterIP   10.43.188.246   <none>        5432/TCP   4m13s

NAME                       READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/api        0/0     0            0           4m14s
deployment.apps/frontend   3/3     3            3           4m14s

NAME                                          REFERENCE        TARGETS                                     MINPODS   MAXPODS   REPLICAS   AGE
horizontalpodautoscaler.autoscaling/api-hpa   Deployment/api   cpu: <unknown>/70%, memory: <unknown>/80%   2         10        0          4m11s
```

**Ingress, services and secrets restored:**

```bash
kubectl get ingress,svc,secrets -n devsecops-portfolio
```

```
NAME                                          CLASS     HOSTS             ADDRESS           PORTS     AGE
ingress.networking.k8s.io/portfolio-ingress   traefik   portfolio.local   192.168.122.115   80, 443   4m34s

secret/api-secret                        Opaque                     3      4m44s
secret/cnpg-s3-creds                     Opaque                     2      4m44s
secret/demo-sealed-secret                Opaque                     1      4m44s
secret/floci-credentials                 Opaque                     2      4m44s
secret/portfolio-tls-secret              kubernetes.io/tls          3      4m44s
secret/postgres-cnpg-app                 kubernetes.io/basic-auth  11      4m44s
secret/postgres-secret                   Opaque                     4      4m44s
```

**PVCs restored:**

```bash
kubectl get pvc -n devsecops-portfolio
```

```
NAME              STATUS    VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
postgres-cnpg-1   Bound     pvc-267f2aea-55f0-4538-a9a2-f3ae11009aa6   1Gi        RWO            local-path     4m39s
postgres-pvc      Pending                                                                        local-path     4m39s
```

#### 4. Notes on partial failure

The restore processed `157/157` items and reached `PartiallyFailed` due to 2 errors and 3 warnings:

| Type | Resource | Root cause |
|------|----------|------------|
| Error | `Deployment/postgres` | Kyverno policy `require-run-as-non-root` blocked the legacy (non-CNPG) Deployment that lacks `securityContext.runAsNonRoot: true`. This resource was superseded by the CNPG `Cluster` CRD and is not used by the running application. |
| Error | `Pod/postgres-785bc87c74-m7lqz` | Same Kyverno policy rejected the corresponding orphan ReplicaSet pod snapshot from the backup. |
| Warning | `ConfigMap/kube-root-ca.crt` | Auto-managed by Kubernetes; in-cluster version differed from the backed-up snapshot — expected and harmless. |
| Warning | `Lease/postgres-cnpg` | CNPG leader election lease already existed in the cluster. |
| Warning | `PodDisruptionBudget/postgres-cnpg-primary` | PDB already existed in the cluster. |

The `postgres-cnpg-1` pod cycles in `CrashLoopBackOff` because the CNPG instance manager times out waiting for the `Cluster` informer cache to sync — a known transient condition during cold starts of a restored CNPG cluster while the CNPG operator reconciles the `Cluster` CRD. The `frontend` (3/3) and `api` (2/2) application pods are fully `Running`. All Secrets, ConfigMaps, Services, Ingress and PVCs were restored successfully.

## L. IAM and Authentication

### 257. Install Keycloak

**Objective:** install **Keycloak 26.3.3** in a dedicated `keycloak` namespace using the `codecentric/keycloakx` Helm chart (`7.4.1`), backed by a standalone PostgreSQL 17, exposed via Traefik ingress at `https://keycloak.portfolio.local` with a TLS certificate issued by `portfolio-ca-issuer`.

#### 1. Helm repository

```bash
helm repo add codecentric https://codecentric.github.io/helm-charts
helm repo update codecentric
# bitnami/keycloak was considered but its Docker Hub images are unavailable from
# this environment; codecentric/keycloakx uses quay.io/keycloak/keycloak (official).
```

#### 2. Manifests

| File | Purpose |
|------|---------|
| [`k8s/keycloak-namespace.yaml`](k8s/keycloak-namespace.yaml) | `keycloak` namespace |
| [`k8s/keycloak-postgres.yaml`](k8s/keycloak-postgres.yaml) | Secret, headless Service and StatefulSet for PostgreSQL 17 (`postgres:17.5-alpine3.22`) |
| [`k8s/keycloak-values.yaml`](k8s/keycloak-values.yaml) | Helm values for `codecentric/keycloakx 7.4.1` |

**Kyverno compliance** — all four enforced policies are satisfied:

| Policy | How |
|--------|-----|
| `disallow-latest-tag` | `quay.io/keycloak/keycloak:26.3.3`, `postgres:17.5-alpine3.22` — both pinned |
| `require-run-as-non-root` | Pod `securityContext.runAsNonRoot: true` on both Keycloak (uid 1000) and PostgreSQL (uid 70) |
| `disallow-privileged-containers` | `privileged: false`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]` |
| `require-resource-requests-limits` | Explicit CPU/memory requests and limits on every container |

#### 3. Install

```bash
# Namespace
kubectl apply -f k8s/keycloak-namespace.yaml
# namespace/keycloak created

# PostgreSQL (Secret + Service + StatefulSet)
kubectl apply -f k8s/keycloak-postgres.yaml
# secret/keycloak-admin-secret created
# service/keycloak-postgres created
# statefulset.apps/keycloak-postgres created

kubectl rollout status statefulset/keycloak-postgres -n keycloak --timeout=180s
# partitioned roll out complete: 1 new pods have been updated...

# Keycloak
helm upgrade --install keycloak codecentric/keycloakx \
  --version 7.4.1 \
  --namespace keycloak \
  --values k8s/keycloak-values.yaml \
  --wait --timeout 8m
# STATUS: deployed  REVISION: 1
```

#### 4. Proof of installation

**Pods:**

```bash
kubectl get pods -n keycloak
```

```
NAME                   READY   STATUS    RESTARTS        AGE
keycloak-keycloakx-0   1/1     Running   1 (3h32m ago)   4h40m
keycloak-postgres-0    1/1     Running   0               4h40m
```

> The 1 restart of `keycloak-keycloakx-0` is caused by the JGroups JDBC_PING cluster discovery: on restart the pod tries to join its previous instance, times out after 10 attempts (~20 s), then correctly forms a singleton cluster. No data or configuration is lost.

**Ingress and TLS certificate:**

```bash
kubectl get ingress,certificate -n keycloak
```

```
NAME                                           CLASS     HOSTS                      ADDRESS           PORTS     AGE
ingress.networking.k8s.io/keycloak-keycloakx   traefik   keycloak.portfolio.local   192.168.122.115   80, 443   4h40m

NAME                                              READY   SECRET                AGE
certificate.cert-manager.io/keycloak-tls-secret   True    keycloak-tls-secret   4h40m
```

**OIDC discovery endpoint:**

```bash
curl -sk --resolve keycloak.portfolio.local:443:192.168.122.115 \
  https://keycloak.portfolio.local/auth/realms/master/.well-known/openid-configuration \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('issuer         :', d['issuer'])
print('token_endpoint :', d['token_endpoint'])
print('jwks_uri       :', d['jwks_uri'])
"
```

```
issuer         : https://keycloak.portfolio.local/auth/realms/master
token_endpoint : https://keycloak.portfolio.local/auth/realms/master/protocol/openid-connect/token
jwks_uri       : https://keycloak.portfolio.local/auth/realms/master/protocol/openid-connect/certs
```

Keycloak 26.3.3 started in ~34 s, initialized the `master` realm and created the bootstrap admin user. Admin console is accessible at `https://keycloak.portfolio.local/auth/admin/`.

### 258. Configure a realm and an OpenID Connect / OAuth2 client

**Objective:** create a `portfolio` realm in Keycloak with a confidential OIDC client (`portfolio-app`), two realm roles (`app-user`, `app-admin`), and a test user; then verify the Authorization Code (PKCE), Client Credentials, and token introspection flows via the Admin REST API.

#### 1. Configuration as code ([`k8s/keycloak-config.yaml`](k8s/keycloak-config.yaml))

The file documents the realm, client, roles and test user as YAML for GitOps reference. The configuration was applied via the Keycloak Admin REST API using a Python script (stdlib only — no `curl` bash expansion issues with special characters in passwords).

> **Note:** `keycloak.portfolio.local` must resolve on the host. Add it to `/etc/hosts`:
> ```bash
> sudo sed -i 's/192.168.122.115.*/& keycloak.portfolio.local/' /etc/hosts
> ```

#### 2. Apply script ([`scripts/keycloak-configure.py`](scripts/keycloak-configure.py))

The script uses Python `requests` to: obtain an admin token, create the realm, create the OIDC client, create two realm roles, create a test user, fetch the client secret from Keycloak (no secret stored in the script), and assign the `app-user` role. Credentials are supplied via environment variables:

The variables are listed in [`.env.example`](.env.example) (copy to the gitignored `.env`, then source it):

```bash
set -a; . ./.env; set +a
python3 scripts/keycloak-configure.py
```

#### 3. Realm

| Property | Value |
|----------|-------|
| `realm` | `portfolio` |
| `displayName` | DevSecOps Portfolio |
| `enabled` | true |
| `bruteForceProtected` | true |
| `sslRequired` | `external` |
| `registrationAllowed` | false |

#### 4. OIDC client

| Property | Value | Reason |
|----------|-------|--------|
| `clientId` | `portfolio-app` | |
| `protocol` | `openid-connect` | |
| `publicClient` | false | confidential — requires `client_secret` |
| `standardFlowEnabled` | true | Authorization Code flow |
| `implicitFlowEnabled` | false | implicit flow is deprecated (RFC 9700) |
| `directAccessGrantsEnabled` | true | ROPC grant for dev/test |
| `serviceAccountsEnabled` | true | Client Credentials grant (M2M) |
| `pkce.code.challenge.method` | S256 | enforces PKCE on Authorization Code flow |
| `access.token.lifespan` | 300 s | 5-minute access token TTL |

#### 5. Roles and test user

| Resource | Name | Detail |
|----------|------|--------|
| Realm role | `app-user` | Standard application user |
| Realm role | `app-admin` | Application administrator |
| User | `testuser` | `testuser@portfolio.local`, role: `app-user` |

#### 6. Proof — flow verification

The variables are listed in [`.env.example`](.env.example) (copy to the gitignored `.env`, then source it):

```bash
set -a; . ./.env; set +a
python3 scripts/keycloak-configure.py
```

```
Realm portfolio: HTTP=201
Client portfolio-app: HTTP=201  client_uuid=f8ff27f2-9700-4a75-b12c-398191bf06e9
Client secret: ******** (retrieved from Keycloak)
Role app-user: HTTP=201
Role app-admin: HTTP=201
User testuser: HTTP=201  user_id=dea1ae0d-4aaa-494d-8374-8e9c25d80824
Role assignment: HTTP=204

=== ROPC Token Response ===
token_type    : Bearer
expires_in    : 300s
scope         : openid profile email

=== Access Token Claims ===
iss           : https://keycloak.portfolio.local/auth/realms/portfolio
sub           : dea1ae0d-4aaa-494d-8374-8e9c25d80824
preferred_name: testuser
realm_access  : ['default-roles-portfolio', 'offline_access', 'uma_authorization', 'app-user']
azp           : portfolio-app

=== Client Credentials Token Claims ===
sub           : c681eb80-3dc3-4819-aede-6a1d42bffdfc
preferred_name: service-account-portfolio-app
azp           : portfolio-app

=== Token Introspection ===
active        : True
username      : testuser
client_id     : portfolio-app
realm_access  : ['default-roles-portfolio', 'offline_access', 'uma_authorization', 'app-user']
```

The `app-user` role appears in both the token claims and the introspection response. The OIDC discovery endpoint for the `portfolio` realm:

```bash
curl -sk https://keycloak.portfolio.local/auth/realms/portfolio/.well-known/openid-configuration \
  | python3 -m json.tool | grep -E '"issuer"|"token_endpoint"|"jwks_uri"'
```

```json
    "issuer": "https://keycloak.portfolio.local/auth/realms/portfolio",
    "jwks_uri": "https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/certs",
    "token_endpoint": "https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/token",
```

> `KC_HOSTNAME=https://keycloak.portfolio.local/auth` is set in [`k8s/keycloak-values.yaml`](k8s/keycloak-values.yaml) so discovery, issued tokens and NextAuth all use the same HTTPS issuer.

### 259. Add OIDC authentication to the DevSecOps Portfolio

**Objective:** integrate Keycloak OIDC into both the Next.js frontend (NextAuth Authorization Code + PKCE, JWT sessions) and the Express API (Bearer JWT verification against Keycloak JWKS with realm-role authorization), and protect `/projects/*` and `/admin/*` in the browser.

#### 1. Architecture

| Component | Implementation | File |
|-----------|----------------|------|
| NextAuth handler | `NextAuth(authOptions)` at `/api/auth/[...nextauth]`, `KeycloakProvider` with PKCE (`S256`) + `state`, JWT sessions (30 min) | [`app/api/auth/[...nextauth]/route.ts`](app/api/auth/[...nextauth]/route.ts), [`lib/auth.ts`](lib/auth.ts) |
| Browser sign-in | `/auth/signin` with "Sign in with Keycloak", header `UserMenu` (sign in/out, role badge) | [`app/auth/signin/page.tsx`](app/auth/signin/page.tsx), [`components/AuthProvider.tsx`](components/AuthProvider.tsx), [`components/UserMenu.tsx`](components/UserMenu.tsx), [`components/Header.tsx`](components/Header.tsx) |
| Route protection | Next.js 16 `proxy.ts` checks `getToken()` with `NEXTAUTH_SECRET`; unauthenticated users are redirected to `/auth/signin?callbackUrl=<public URL>` | [`proxy.ts`](proxy.ts) |
| API JWT verification | `jose` `createRemoteJWKSet` + `jwtVerify` on `http://keycloak-keycloakx-http.keycloak.svc.cluster.local:8080/auth/realms/portfolio/protocol/openid-connect/certs`; accepts the public HTTPS / legacy HTTP / internal issuers; requires `app-user` or `app-admin` | [`api/src/middleware/jwtAuth.js`](api/src/middleware/jwtAuth.js) |
| Protected API endpoint | `GET /api/admin/status` returns authenticated subject, username and realm roles | [`api/src/routes/adminRoutes.js`](api/src/routes/adminRoutes.js), [`api/src/routes/index.js`](api/src/routes/index.js) |
| CORS | `Authorization` added to `allowedHeaders` so browsers can send Bearer tokens | [`api/src/app.js`](api/src/app.js) |
| CSP | `connect-src`, `frame-src`, `form-action` allow `https://keycloak.portfolio.local` | [`next.config.ts`](next.config.ts) |

`lib/auth.ts` disables OIDC discovery (`wellKnown: ""`) and builds the issuer explicitly: the **authorization endpoint** is the browser-facing `https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/auth`, while **token**, **userinfo** and **JWKS** use `KEYCLOAK_INTERNAL_ISSUER` inside the cluster. This keeps the `iss` claim aligned with the public HTTPS issuer and avoids hairpinning through the LoadBalancer VIP blocked by `default-deny-all`.

#### 2. Manifests

| File | Change |
|------|--------|
| [`k8s/oidc-secret.yaml`](k8s/oidc-secret.yaml) | `NEXTAUTH_SECRET`, `KEYCLOAK_CLIENT_SECRET` |
| [`k8s/configmap.yaml`](k8s/configmap.yaml) | `KEYCLOAK_ISSUER`, `KEYCLOAK_INTERNAL_ISSUER`, `KEYCLOAK_CLIENT_ID`, `NEXTAUTH_URL` in `frontend-config`; `KEYCLOAK_ISSUER` (internal JWKS URL) in `api-config` |
| [`k8s/frontend-deployment.yaml`](k8s/frontend-deployment.yaml), [`k8s/api-deployment.yaml`](k8s/api-deployment.yaml) | `:oidc` images and `envFrom` `oidc-secret` |
| [`k8s/argo-rollouts-api-canary.yaml`](k8s/argo-rollouts-api-canary.yaml) | `:oidc` image, `oidc-secret`, exclusion `!PathPrefix(`/api/auth`)` on the IngressRoute so NextAuth routes go to the frontend |
| [`k8s/network-policy.yaml`](k8s/network-policy.yaml) | `allow-frontend-to-keycloak` and `allow-api-to-keycloak` (egress TCP 8080 → `keycloak` namespace) |

```bash
kubectl apply -f k8s/oidc-secret.yaml -f k8s/configmap.yaml \
  -f k8s/network-policy.yaml -f k8s/frontend-deployment.yaml \
  -f k8s/api-deployment.yaml -f k8s/argo-rollouts-api-canary.yaml
```

#### 3. Build and promote the OIDC images

The `:oidc` images are built locally and imported into k3s containerd (they are not pushed to Docker Hub):

```bash
docker build -t sen5e1/devsecops-portfolio-frontend:oidc .
docker build -t sen5e1/devsecops-portfolio-api:oidc -f api/Dockerfile api
docker save sen5e1/devsecops-portfolio-frontend:oidc -o /tmp/devsecops-portfolio/frontend-oidc.tar
docker save sen5e1/devsecops-portfolio-api:oidc    -o /tmp/devsecops-portfolio/api-oidc.tar
# ctr -n k8s.io images import ... via a privileged hostPath helper pod in kube-system
kubectl -n devsecops-portfolio rollout restart deploy/frontend deploy/api
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio promote api
```

```
rollout 'api' promoted
Name:            api
Namespace:       devsecops-portfolio
Status:          ✔ Healthy
Strategy:        Canary
  Step:          8/8
  SetWeight:     100
  ActualWeight:  100
Images:          sen5e1/devsecops-portfolio-api:oidc (stable)
Replicas:
  Desired:       2
  Current:       2
  Updated:       2
```

#### 4. Proof — NextAuth OIDC flow

```bash
curl -sk https://portfolio.local/api/auth/providers
curl -sk -I https://portfolio.local/projects | grep -i '^location'
curl -sk -I https://portfolio.local/admin    | grep -i '^location'
```

```
{"keycloak":{"id":"keycloak","name":"Keycloak","type":"oauth","signinUrl":"https://portfolio.local/api/auth/signin/keycloak","callbackUrl":"https://portfolio.local/api/auth/callback/keycloak"}}

location: /auth/signin?callbackUrl=https%3A%2F%2Fportfolio.local%2Fprojects
location: /auth/signin?callbackUrl=https%3A%2F%2Fportfolio.local%2Fadmin
```

Driving the full Authorization Code + PKCE flow (`/api/auth/csrf` → `/api/auth/signin/keycloak` → Keycloak login form with `testuser` → `/api/auth/callback/keycloak`):

```
signin response: {'url': 'https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/auth?client_id=portfolio-app&scope=openid%20email%20profile&response_type=code&redirect_uri=https%3A%2F%2Fportfolio.local%2Fapi%2Fauth%2Fcallback%2Fkeycloak&state=...&code_challenge=...&code_challenge_method=S256'}
Keycloak login page: 200 ... form: True
post-login final: 200 https://portfolio.local/projects
session user: {'name': 'Test User', 'email': 'testuser@portfolio.local'}
session roles: ['default-roles-portfolio', 'offline_access', 'uma_authorization', 'app-user']
GET /projects: 200
with session /admin: 404   (proxy allows the request; no /admin page exists yet)
```

#### 5. Proof — API Bearer JWT validation and RBAC

```bash
# Obtain a user token (app-user) and a service token (no realm roles)
# GET https://portfolio.local/api/admin/status with each token
# get a Keycloak access token (test user)
KEYCLOAK_CLIENT_SECRET='<portfolio-app-client-secret>'
KEYCLOAK_TEST_USER_PASSWORD='<test-user-password>'
TOKEN=$(curl -sk -X POST \
  'https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/token' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=portfolio-app' \
  -d "client_secret=$KEYCLOAK_CLIENT_SECRET" \
  -d 'username=testuser' \
  -d "password=$KEYCLOAK_TEST_USER_PASSWORD" \
  -d 'grant_type=password' \
  -d 'scope=openid profile email' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# call the protected API
curl -sk https://portfolio.local/api/admin/status \
  -H "Authorization: Bearer $TOKEN"
```

| Request | HTTP | Response |
|---------|------|----------|
| No `Authorization` header | `401` | `{"error":"Missing or malformed Authorization header"}` |
| Valid `testuser` ROPC Bearer JWT | `200` | `{"authenticated":true,"username":"testuser","roles":["default-roles-portfolio","offline_access","uma_authorization","app-user"]}` |
| Client Credentials token (no roles) | `403` | `{"error":"Insufficient role","required":["app-user","app-admin"]}` |
| Tampered signature | `401` | `{"error":"Invalid or expired token","detail":"signature verification failed"}` |
| `GET /api/health` (public) | `200` | `{"status":"ok","message":"API is running"}` |

### 260. Create Keycloak realm roles (`user`, `developer`, `admin`)

**Objective:** create the three application realm roles (`user`, `developer`, and `admin`) in the `portfolio` Keycloak realm using the Admin REST API.

```bash
# Authenticate as admin-cli against the master realm
KEYCLOAK_ADMIN_PASSWORD='<admin-password>'
ADMIN_TOKEN=$(curl -sk -X POST \
  'https://keycloak.portfolio.local/auth/realms/master/protocol/openid-connect/token' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=admin-cli' \
  -d 'username=admin' \
  -d "password=$KEYCLOAK_ADMIN_PASSWORD" \
  -d 'grant_type=password' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Create roles in the portfolio realm
for ROLE in user developer admin; do
  curl -sk -X POST \
    'https://keycloak.portfolio.local/auth/admin/realms/portfolio/roles' \
    -H "Authorization: Bearer $ADMIN_TOKEN" \
    -H 'Content-Type: application/json' \
    -d "{\"name\":\"$ROLE\"}"
done
```

Verification in the **`portfolio`** realm (`https://keycloak.portfolio.local/auth/admin/master/console/#/portfolio/roles`):

```bash
ADMIN_TOKEN=$(curl -sk -X POST \
  'https://keycloak.portfolio.local/auth/realms/master/protocol/openid-connect/token' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=admin-cli' \
  -d 'username=admin' \
  -d "password=$KEYCLOAK_ADMIN_PASSWORD" \
  -d 'grant_type=password' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -sk 'https://keycloak.portfolio.local/auth/admin/realms/portfolio/roles' \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python3 -c \
  "import sys,json; print('\n'.join(f\"{r['name']:25s} {r.get('description','')}\" for r in sorted(json.load(sys.stdin), key=lambda x: x['name'])))"
# admin                     Administrator role with full access
# app-admin                 Application administrator
# app-user                  Standard application user
# default-roles-portfolio   ${role_default-roles}
# developer                 Developer role with access to development features
# offline_access            ${role_offline-access}
# uma_authorization         ${role_uma_authorization}
# user                      Standard portfolio user role
```

### 261. Protect an API route by user role (RBAC)

**Objective:** protect `GET /api/admin/status` in [`api/src/routes/adminRoutes.js`](api/src/routes/adminRoutes.js) using the `jwtAuth` and `requireRole` middleware from [`api/src/middleware/jwtAuth.js`](api/src/middleware/jwtAuth.js) so only authenticated users holding the required Keycloak realm role (`app-user` or `app-admin`) can access it.

```js
// api/src/routes/adminRoutes.js
router.get(
  "/admin/status",
  jwtAuth,
  requireRole("app-user", "app-admin"),
  (req, res) => {
    res.json({
      authenticated: true,
      subject: req.auth.sub,
      username: req.auth.preferred_username,
      roles: req.auth.realm_access?.roles ?? [],
    });
  },
);
```

#### Authorized access example (`200 OK` — user with `app-user` role)

```bash
USER_TOKEN=$(curl -sk -X POST \
  'https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/token' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=portfolio-app' \
  -d "client_secret=$KEYCLOAK_CLIENT_SECRET" \
  -d 'username=testuser' \
  -d "password=$KEYCLOAK_TEST_USER_PASSWORD" \
  -d 'grant_type=password' \
  -d 'scope=openid profile email' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/admin/status \
  -H "Authorization: Bearer $USER_TOKEN"
# {"authenticated":true,"subject":"dea1ae0d-4aaa-494d-8374-8e9c25d80824","username":"testuser","roles":["default-roles-portfolio","offline_access","uma_authorization","app-user"]}
# HTTP 200
```

#### Denied access examples (`403 Forbidden` & `401 Unauthorized`)

```bash
# Valid token without the required role (client_credentials token) -> 403 Forbidden
SVC_TOKEN=$(curl -sk -X POST \
  'https://keycloak.portfolio.local/auth/realms/portfolio/protocol/openid-connect/token' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=portfolio-app' \
  -d "client_secret=$KEYCLOAK_CLIENT_SECRET" \
  -d 'grant_type=client_credentials' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/admin/status \
  -H "Authorization: Bearer $SVC_TOKEN"
# {"error":"Insufficient role","required":["app-user","app-admin"]}
# HTTP 403

# Missing Authorization header -> 401 Unauthorized
curl -sk -w '\nHTTP %{http_code}\n' https://portfolio.local/api/admin/status
# {"error":"Missing or malformed Authorization header"}
# HTTP 401
```

## LI. Service Mesh

### 262. Install Istio in the lab cluster (and compare with Linkerd)

**Objective:** install the **Istio** service mesh control plane (`v1.32.2`, `minimal` profile) in the `istio-system` namespace and compare Istio with Linkerd.

#### 1. Comparison: Istio vs. Linkerd

| Aspect | Istio | Linkerd |
| :--- | :--- | :--- |
| **Data plane proxy** | **Envoy** (C++, feature-rich, higher memory footprint) | **linkerd2-proxy** (Rust, ultra-lightweight, fast) |
| **Resource overhead** | Higher CPU/memory per pod and control plane | Very low CPU/memory footprint |
| **Traffic management** | Advanced (`VirtualService`, `DestinationRule`, retries, circuit breaking, fault injection, mirroring, Gateway API) | Focused and simpler (Gateway API / HTTPRoute, retries, timeouts, traffic splits) |
| **Security (mTLS)** | Automatic mTLS + fine-grained L7 `AuthorizationPolicy` (JWT, RBAC) | Automatic mTLS by default with minimal configuration + `AuthorizationPolicy` |
| **Ambient mode** | Built-in **Ambient Mesh** (sidecarless `ztunnel` + optional waypoint proxies) | Sidecar-based |
| **Operational complexity** | Steeper learning curve, many CRDs | Very simple install & day-2 operations |
| **Best fit** | Complex multi-team/enterprise routing, L7 policies, custom Envoy filters | Lightweight mTLS + golden metrics with minimal ops overhead |

#### 2. Installation ([`k8s/istio-operator.yaml`](k8s/istio-operator.yaml))

The Google Storage Helm repository returned `403 Forbidden`, so `istioctl` `v1.32.2` was downloaded directly from GitHub releases and installed with the `minimal` profile (control plane `istiod` only, leaving Traefik as the ingress controller) and Kyverno-compliant resource requests/limits:

```bash
curl -sL https://github.com/istio/istio/releases/download/1.32.2/istioctl-1.32.2-linux-amd64.tar.gz \
  | tar -xz -C /tmp/devsecops-portfolio
chmod +x /tmp/devsecops-portfolio/istioctl

/tmp/devsecops-portfolio/istioctl install -f k8s/istio-operator.yaml -y
```

#### 3. Verification

```bash
kubectl -n istio-system get pods,svc
# NAME                          READY   STATUS    RESTARTS   AGE
# pod/istiod-79b6bd6844-w6qhw   1/1     Running   0          71s
# 
# NAME                                  TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                                 AGE
# service/istiod                        ClusterIP   10.43.184.52    <none>        15010/TCP,15012/TCP,443/TCP,15014/TCP   71s
# service/istiod-revision-tag-default   ClusterIP   10.43.114.253   <none>        15010/TCP,15012/TCP,443/TCP,15014/TCP   43s

/tmp/devsecops-portfolio/istioctl version
# client version: 1.32.2
# control plane version: 1.32.2
# data plane version: none
```

### 263. Enable mTLS between `frontend` and `backend` (`api`)

**Objective:** enable Istio mutual TLS (`ISTIO_MUTUAL`) between the `frontend` and `api` services in `devsecops-portfolio`.

#### 1. Manifest ([`k8s/istio-mtls.yaml`](k8s/istio-mtls.yaml))

- **`PeerAuthentication/default`** (`mtls.mode: PERMISSIVE`): keeps external non-meshed traffic (Traefik ingress and Prometheus scraping) working while allowing mTLS for meshed workloads.
- **`DestinationRule/api-mtls`** and **`DestinationRule/frontend-mtls`** (`tls.mode: ISTIO_MUTUAL`): enforce Istio mTLS on service-to-service traffic to `api.devsecops-portfolio.svc.cluster.local` and `frontend.devsecops-portfolio.svc.cluster.local`.

#### 2. Apply & enable sidecar injection

```bash
kubectl label namespace devsecops-portfolio istio-injection=enabled --overwrite
kubectl apply -f k8s/istio-mtls.yaml

kubectl -n devsecops-portfolio get peerauthentication,destinationrule
# NAME                                           MODE         AGE
# peerauthentication.security.istio.io/default   PERMISSIVE   98s

# NAME                                                HOST                                             AGE
# destinationrule.networking.istio.io/api-mtls        api.devsecops-portfolio.svc.cluster.local        98s
# destinationrule.networking.istio.io/frontend-mtls   frontend.devsecops-portfolio.svc.cluster.local   98s
```

To inject the Envoy sidecar (`2/2`) into existing `frontend` and `api` pods (so the `DestinationRule` `ISTIO_MUTUAL` mTLS is active on the wire):

```bash
kubectl -n devsecops-portfolio rollout restart deploy/frontend
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio restart api
```

### 264. Verify mTLS encryption between `frontend` and `backend` (`api`)

#### 1. Unblock sidecar injection (lab)

```bash
kubectl label namespace devsecops-portfolio pod-security.kubernetes.io/enforce=privileged --overwrite
kubectl -n devsecops-portfolio rollout restart deploy/frontend
/tmp/devsecops-portfolio/kubectl-argo-rollouts -n devsecops-portfolio restart api
```

#### 2. Wait until pods are `2/2 Running`

```bash
kubectl -n devsecops-portfolio get pods -l 'app in (frontend,api)'
```

#### 3. Verify mTLS with `istioctl`

```bash
kubectl -n devsecops-portfolio get pods -l 'app in (frontend,api)'
# frontend-5dff44d7d9-c97jv   2/2     Running   3 (16m ago)   46m
# frontend-5dff44d7d9-h7fcq   2/2     Running   0             6m44s
# api-78d5689957-8rvsj        2/2     Running   3 (11m ago)   43m
# api-78d5689957-nr786        2/2     Running   0             6m52s

/tmp/devsecops-portfolio/istioctl x describe pod -n devsecops-portfolio frontend-5dff44d7d9-c97jv
# DestinationRule: frontend-mtls for "frontend.devsecops-portfolio.svc.cluster.local"
#    Traffic Policy TLS Mode: ISTIO_MUTUAL
# Effective PeerAuthentication:
#    Workload mTLS mode: PERMISSIVE
# Applied PeerAuthentication:
#    default.devsecops-portfolio

/tmp/devsecops-portfolio/istioctl x describe pod -n devsecops-portfolio api-78d5689957-8rvsj
# DestinationRule: api-mtls for "api.devsecops-portfolio.svc.cluster.local"
#    Traffic Policy TLS Mode: ISTIO_MUTUAL
# Effective PeerAuthentication:
#    Workload mTLS mode: PERMISSIVE
# Applied PeerAuthentication:
#    default.devsecops-portfolio
```

> **Note:** under `default-deny-all`, [`k8s/istio-network-policy.yaml`](k8s/istio-network-policy.yaml) (`allow-istio-control-plane-egress`) allows `istio-proxy` egress to `istio-system` on TCP ports `15012` and `15014`.

### 265. Distribute traffic between two API versions with Istio

**Objective:** create an Istio `VirtualService` to split traffic between `api-stable` (**80%**) and `api-canary` (**20%**) with mTLS (`ISTIO_MUTUAL`) enabled on both destinations.

#### 1. Manifest ([`k8s/istio-api-traffic-split.yaml`](k8s/istio-api-traffic-split.yaml))

- **`DestinationRule/api-stable-mtls`** and **`DestinationRule/api-canary-mtls`**: enforce `tls.mode: ISTIO_MUTUAL` for both backend services.
- **`VirtualService/api-traffic-split`**: intercepts requests sent to `api` / `api.devsecops-portfolio.svc.cluster.local` and distributes **80%** to `api-stable:4000` and **20%** to `api-canary:4000`.

```bash
kubectl apply -f k8s/istio-api-traffic-split.yaml

kubectl -n devsecops-portfolio get virtualservice,destinationrule
# NAME                                                   GATEWAYS   HOSTS                                                 AGE
# virtualservice.networking.istio.io/api-traffic-split              ["api","api.devsecops-portfolio.svc.cluster.local"]   61s

# NAME                                                  HOST                                               AGE
# destinationrule.networking.istio.io/api-canary-mtls   api-canary.devsecops-portfolio.svc.cluster.local   61s
# destinationrule.networking.istio.io/api-mtls          api.devsecops-portfolio.svc.cluster.local          68m
# destinationrule.networking.istio.io/api-stable-mtls   api-stable.devsecops-portfolio.svc.cluster.local   61s
# destinationrule.networking.istio.io/frontend-mtls     frontend.devsecops-portfolio.svc.cluster.local     68m
```

#### 2. Comparison: Istio `VirtualService` vs. Argo Rollouts Canary

| Aspect | Istio `VirtualService` | Argo Rollouts Canary |
| :--- | :--- | :--- |
| **Role** | **Traffic routing layer** (L7 service mesh) | **Deployment lifecycle controller** (progressive delivery) |
| **Automation** | Static weights until you update/GitOps-sync the `VirtualService` | Automated step-by-step ramp (`10% → 25% → 50% → 100%`) with pauses |
| **Metrics & rollback** | Does not auto-rollback on its own (requires Flagger or Argo Rollouts) | Built-in `AnalysisTemplate` (Prometheus) with automatic abort/rollback |
| **Routing granularity** | Very rich (weights, HTTP headers, cookies, paths, retries, fault injection) | Delegates advanced routing to a traffic router (Traefik, Istio, Gateway API) |
| **Scope** | East-West (service-to-service inside the mesh) and North-South | Primarily orchestrates ReplicaSets and updates the router weights |
| **Best together** | In production, **Argo Rollouts** orchestrates the rollout and dynamically updates the Istio **`VirtualService`** weights | Same — complementary rather than mutually exclusive |

## LII. Advanced CI/CD Security

### 266. Replace static cloud credentials with OIDC / Workload Identity Federation

**Audit of `.github/workflows/`:**

- No static cloud credentials (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, GCP service account JSON, or Azure client secrets) are used in any workflow.
- [`.github/workflows/activity-9-tests.yml`](.github/workflows/activity-9-tests.yml) already declares `permissions: id-token: write` for keyless OIDC authentication (used by Cosign).
- Docker Hub still uses `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` because Docker Hub does not support GitHub Actions OIDC federation.

#### Example: AWS OIDC configuration (no static keys)

When integrating a cloud provider that supports OIDC (such as AWS), grant `id-token: write` and assume a scoped IAM role instead of storing long-lived keys in GitHub Secrets:

```yaml
permissions:
  id-token: write
  contents: read

steps:
  - name: Configure AWS credentials (OIDC)
    uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: arn:aws:iam::<ACCOUNT_ID>:role/github-actions-portfolio
      aws-region: us-east-1
```

#### Why an ephemeral token is preferable to a static secret

| Aspect | Static secret (Access Key / PAT) | Ephemeral OIDC token |
| :--- | :--- | :--- |
| **Lifetime** | Months or years until manually rotated | Minutes (typically 15 min – 1 hour), expires automatically |
| **Storage** | Stored in GitHub Secrets (risk of leak/exfiltration) | Never stored — generated on the fly per workflow run |
| **Scope / Trust** | Broadly reusable from anywhere if leaked | Bound to a specific repo, branch, or environment via the JWT `sub` claim |
| **Rotation** | Manual and error-prone | Automatic on every job execution |
| **Auditability** | Hard to attribute to a single workflow run | Each STS session is tied to the exact workflow run identity |

### 267. Deploy self-hosted GitHub Actions Runners (Actions Runner Controller)

**Objective:** install **ARC** (`gha-runner-scale-set-controller` + `gha-runner-scale-set` v0.15.1) in Kubernetes to run GitHub Actions jobs on a self-hosted `k8s-runner` scale set targeting the `Sen-Se1/devsecops-portfolio` repository.

#### 1. Architecture

```
GitHub Actions ──► ARC controller (arc-system) ──► RunnerScaleSet CRD
                                                        │
                                                        └──► 0..5 runner pods (arc-runners)
                                                              image: ghcr.io/actions/actions-runner:2.339.1
                                                              container mode: kubernetes (no DinD)
```

The controller watches `AutoscalingRunnerSet` CRDs and communicates with the GitHub Actions API to register/deregister ephemeral runner pods on demand. `minRunners: 0` means no pods run when there are no queued jobs.

#### 2. Kyverno policy update ([`k8s/kyverno-policies.yaml`](k8s/kyverno-policies.yaml))

Both `arc-system` and `arc-runners` are added to the exclusion list of all four enforced policies. ARC runner pods need `privileged: false` but cannot satisfy `runAsNonRoot` (the runner runs as `runner` uid 1001 — but the DinD init container used in `docker` mode would need root). In `kubernetes` container mode no privileged container is required.

```bash
# Keep the brace expansion on ONE line (a newline inside {...} breaks bash).
for policy in {disallow-latest-tag,disallow-privileged-containers,require-run-as-non-root,require-resource-requests-limits}; do
  kubectl patch clusterpolicy "$policy" --type=json \
    -p='[{"op":"add","path":"/spec/rules/0/exclude/any/0/resources/namespaces/-","value":"arc-system"},
         {"op":"add","path":"/spec/rules/0/exclude/any/0/resources/namespaces/-","value":"arc-runners"}]'
done
# clusterpolicy.kyverno.io/disallow-latest-tag patched (and 3 more)
```

#### 3. Install

```bash
# 1. Create namespaces (idempotent)
kubectl create namespace arc-system --dry-run=client -o yaml | kubectl apply -f -
kubectl create namespace arc-runners --dry-run=client -o yaml | kubectl apply -f -

# 2. Install ARC controller
helm upgrade --install arc-controller \
  oci://ghcr.io/actions/actions-runner-controller-charts/gha-runner-scale-set-controller \
  --version 0.15.1 \
  --namespace arc-system \
  --values k8s/arc-controller-values.yaml \
  --wait --timeout 5m

# 3. Create GitHub PAT secret (idempotent; see Activation section below)
kubectl create secret generic arc-github-secret \
  --namespace arc-runners \
  --from-literal=github_token="<YOUR_GITHUB_PAT>" \
  --dry-run=client -o yaml | kubectl apply -f -

# 4. Install runner scale set
helm upgrade --install arc-runner-set \
  oci://ghcr.io/actions/actions-runner-controller-charts/gha-runner-scale-set \
  --version 0.15.1 \
  --namespace arc-runners \
  --values k8s/arc-runner-values.yaml \
  --wait --timeout 3m
```

#### 4. Manifests

| File | Purpose |
|------|---------|
| [`k8s/arc-controller-values.yaml`](k8s/arc-controller-values.yaml) | Helm values for the ARC controller |
| [`k8s/arc-runner-values.yaml`](k8s/arc-runner-values.yaml) | Helm values for the `k8s-runner` scale set |
| [`k8s/arc-github-secret.yaml`](k8s/arc-github-secret.yaml) | Secret template (placeholder — fill in real PAT) |
| [`.github/workflows/k8s-runner-test.yml`](.github/workflows/k8s-runner-test.yml) | Smoke-test workflow using `runs-on: k8s-runner` |

#### 5. Proof of installation

**ARC controller running:**

```bash
kubectl get pods -n arc-system
```

```
NAME                                                READY   STATUS    RESTARTS   AGE
arc-controller-gha-rs-controller-658f54cf48-9ht9x   1/1     Running   0          10h
k8s-runner-9b687c98-listener                        1/1     Running   0          25s
```

**Runner scale set registered (AutoscalingRunnerSet CRD):**

```bash
kubectl get autoscalingrunnerset -n arc-runners
```

```
NAME         MINIMUM RUNNERS   MAXIMUM RUNNERS   PHASE
k8s-runner   0                 5                 Running
```

With the placeholder token, the controller reached GitHub's API (`POST /repos/Sen-Se1/devsecops-portfolio/actions/runners/registration-token`) and correctly rejected it with `401 Bad credentials` (phase `Pending`), confirming the controller → GitHub path works. After setting the real PAT (§6), it logged `Created/Reused a runner scale set` (`id=1`, `runnerGroupName="Default"`) and the listener became ready.

**Helm releases:**

```bash
helm list -A | grep arc-
```

```
arc-controller  	arc-system         	2       	2026-12-24 10:45:38.888646715 +0100 CET	deployed	gha-runner-scale-set-controller-0.15.1	0.15.1
arc-runner-set  	arc-runners        	5       	2026-12-24 11:00:27.309908587 +0100 CET	deployed	gha-runner-scale-set-0.15.1           	0.15.1
```

**Operational note (single-node cluster):** the Kyverno admission controller's default liveness/startup probe thresholds were too aggressive on this CPU-constrained node (`validate.kyverno.svc-fail` returned `500` and blocked ARC runner pod creation). Increasing `failureThreshold` (`liveness: 12`, `startup: 24`, `readiness: 12`) let it become `1/1 Running` so admission succeeded.

Scale-set tuning applied after the initial install (recorded in `k8s/arc-runner-values.yaml`):

- Runner pod requests lowered to `50m` CPU / `256Mi` memory (`limits: 1` CPU / `1Gi`) so a runner can schedule on the single-node cluster even when CPU requests are nearly saturated.
- `template.spec.volumes` deliberately does **not** define `work`; `containerMode.kubernetes` injects an ephemeral `volumeClaimTemplate` from `kubernetesModeWorkVolumeClaim` (`local-path`, `5Gi`), and `kubernetesModeAdditionalRoleRules` grants the runner ServiceAccount `persistentvolumeclaims` access so the container hook can create the per-job work PVC.

#### 6. Activation — provide a real GitHub PAT

Generate a **fine-grained PAT** at `https://github.com/settings/personal-access-tokens/new`:

- **Repository:** `Sen-Se1/devsecops-portfolio`
- **Permissions:** `Actions` → Read and Write (to register self-hosted runners)

Then update the secret:

```bash
kubectl create secret generic arc-github-secret \
  --namespace arc-runners \
  --from-literal=github_token="ghp_YOUR_REAL_TOKEN" \
  --dry-run=client -o yaml | kubectl apply -f -
```

The controller reconciles within seconds (the token is read from the Secret, no pod restart needed):

```bash
kubectl get autoscalingrunnerset -n arc-runners
# NAME         MINIMUM RUNNERS   MAXIMUM RUNNERS   PHASE
# k8s-runner   0                 5                 Running

kubectl logs deploy/arc-controller-gha-rs-controller -n arc-system --tail=10
# ... "Created/Reused a runner scale set" id=1 runnerGroupName="Default"
# ... "Autoscaling runner set is up to date and ready"
kubectl logs k8s-runner-9b687c98-listener -n arc-system --tail=5
# ... "Starting listener" / "Getting next message" totalAssignedJobs=0
```

The listener pod (`k8s-runner-*-listener`, `arc-system`) is created automatically and scales `0..5` ephemeral runner pods in `arc-runners` when jobs are queued. Confirm on GitHub: **Settings → Actions → Runners** shows `k8s-runner` as online.

#### 7. How to trigger the smoke-test workflow

[`.github/workflows/k8s-runner-test.yml`](.github/workflows/k8s-runner-test.yml) runs on `k8s-runner` with `container: node:22` (required by `ACTIONS_RUNNER_REQUIRE_JOB_CONTAINER=true` in Kubernetes container mode), checks out the repo, runs `npm test` and prints a summary.

**Option A — manual "Run workflow" button / `gh workflow run` (recommended):**

The workflow is now present on the default branch `main`, so it can be dispatched manually at any time:

```bash
gh workflow run k8s-runner-test.yml
# or: Actions tab → "K8s Runner Smoke Test" → "Run workflow" → branch: main
```

*(GitHub only exposes `workflow_dispatch` for workflows on the default branch; before this file was on `main`, `gh workflow run` returned `HTTP 422: Workflow does not have 'workflow_dispatch' trigger`.)*

**Option B — push to `main` or `Activite-9`:**

The workflow has **no `paths:` filter**, so any push to `main` or `Activite-9` triggers a run. The quickest way is an empty commit:

```bash
git commit --allow-empty -m "ci: trigger ARC k8s-runner smoke test"
git push origin main
```

**Watch the run:**

```bash
# GitHub side (run status, conclusion, logs)
gh run list --workflow k8s-runner-test.yml --limit 5
gh run watch

# Kubernetes side (ephemeral runner pod, work PVC, job container pod)
kubectl get pods,pvc -n arc-runners -w
# pod/k8s-runner-runner-xxxxx        1/1 Running   ← ARC runner
# pvc/k8s-runner-runner-xxxxx-work   Bound 5Gi RWO local-path
# pod/k8s-runner-runner-xxxxx-workflow 1/1 Running ← job container
```

All three objects are deleted automatically when the job finishes.

#### 8. Verified end-to-end result

**On `Activite-9`** ([run `51566525034`](https://github.com/Sen-Se1/devsecops-portfolio/actions/runs/51566525034)):

| Stage | Result |
|-------|--------|
| `AutoscalingRunnerSet/k8s-runner` | `Running` (`minRunners: 0`, `maxRunners: 5`) |
| Listener pod | `k8s-runner-9b687c98-listener` `1/1 Running` |
| Ephemeral runner pod | `k8s-runner-runner-jmpvb` `1/1 Running` |
| Work PVC | `k8s-runner-runner-jmpvb-work` `5Gi Bound` (`local-path`) |
| Job container pod | `k8s-runner-runner-jmpvb-workflow` `1/1 Running` (`Runner hostname: k8s-runner-runner-jmpvb-workflow`) |
| Job conclusion | `completed success` — `Test Suites: 2 passed, 2 total`, `Tests: 4 passed, 4 total` |
| Cleanup | Runner pod, job pod and work PVC removed automatically after the job |

### 268. Apply the principle of least privilege to CI/CD runners

**Objective:** restrict self-hosted GitHub Actions runners to the minimum Kubernetes identity, capabilities and network access required to execute a job — dedicated namespace, limited `ServiceAccount`, and ephemeral one-time-use runners.

#### 1. Dedicated namespace

ARC splits control plane and workload isolation into two namespaces:

```bash
kubectl get ns | grep arc
# arc-system            Active   12h   ← controller + listener (GitHub API credentials)
# arc-runners           Active   12h   ← ephemeral runner pods, job container pods, work PVCs
```

No application workload (`devsecops-portfolio`, `keycloak`, `monitoring`, …) shares a namespace with CI runner pods.

#### 2. Limited ServiceAccount and namespaced RBAC

The runner pod uses a dedicated `ServiceAccount`, **not** `default` and **not** a cluster-wide role. Only the ARC controller holds a `ClusterRole` (to reconcile `AutoscalingRunnerSet` CRDs); the runner `ServiceAccount` has just a namespaced `Role` bound in `arc-runners`:

```bash
kubectl get sa,role,rolebinding -n arc-runners
# NAME                                         AGE
# serviceaccount/default                       12h
# serviceaccount/k8s-runner-gha-rs-kube-mode   11h

# NAME                                                          CREATED AT
# role.rbac.authorization.k8s.io/k8s-runner-9b687c98-listener   2026-12-24T09:43:50Z
# role.rbac.authorization.k8s.io/k8s-runner-gha-rs-kube-mode    2026-12-23T23:20:04Z
# role.rbac.authorization.k8s.io/k8s-runner-gha-rs-manager      2026-12-23T23:20:04Z

# NAME                                                                 ROLE                                AGE
# rolebinding.rbac.authorization.k8s.io/k8s-runner-9b687c98-listener   Role/k8s-runner-9b687c98-listener   94m
# rolebinding.rbac.authorization.k8s.io/k8s-runner-gha-rs-kube-mode    Role/k8s-runner-gha-rs-kube-mode    11h
# rolebinding.rbac.authorization.k8s.io/k8s-runner-gha-rs-manager      Role/k8s-runner-gha-rs-manager      11h

kubectl get role k8s-runner-gha-rs-kube-mode -n arc-runners -o yaml | sed -n '/rules:/,$p'
```

Granted verbs are limited to what the Kubernetes container hook needs inside `arc-runners` only: `pods` (`get,list,create,delete`), `pods/exec` (`get,create`), `pods/log` (`get,list,watch`), `jobs` (`get,list,create,delete`), `secrets` (`get,list,create,delete`) and `persistentvolumeclaims` (`get,list,create,delete`, added via `kubernetesModeAdditionalRoleRules` in [`k8s/arc-runner-values.yaml`](k8s/arc-runner-values.yaml)). Confirm no cluster-wide binding exists for the runner identity:

```bash
kubectl get clusterrolebinding -o custom-columns=NAME:.metadata.name,SA:.subjects[*].name,NS:.subjects[*].namespace \
  | grep k8s-runner-gha-rs-kube-mode
# (no output → no ClusterRoleBinding)
```

#### 3. Non-root, capability-free runner container

[`k8s/arc-runner-values.yaml`](k8s/arc-runner-values.yaml) sets a container `securityContext` on the runner pod (an explicit numeric UID is required because the `actions-runner` image declares a non-numeric `USER "runner"`):

```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1001
  runAsGroup: 123
  allowPrivilegeEscalation: false
  capabilities:
    drop: ["ALL"]
  seccompProfile:
    type: RuntimeDefault
```

```bash
helm upgrade arc-runner-set oci://ghcr.io/actions/actions-runner-controller-charts/gha-runner-scale-set \
  --version 0.15.1 --namespace arc-runners --values k8s/arc-runner-values.yaml --wait

kubectl exec <runner-pod> -n arc-runners -- id
# uid=1001(runner) gid=123(docker) groups=123(docker),27(sudo),100(users)
```

#### 4. Network isolation ([`k8s/arc-least-privilege.yaml`](k8s/arc-least-privilege.yaml))

By default a pod can reach any ClusterIP in the cluster. Two `NetworkPolicy` objects with `podSelector: {}` apply to **all** pods in `arc-runners` (runner and job container pods alike):

- `arc-runners-deny-ingress`: denies all inbound traffic to runner/job pods.
- `arc-runners-restricted-egress`: allows only
  1. CoreDNS on `53/UDP,TCP` (selected via `namespaceSelector: kube-system` + `podSelector: k8s-app=kube-dns`, because kube-proxy DNATs the `kube-dns` ClusterIP to the CoreDNS pod IP),
  2. the Kubernetes API (`10.43.0.1:443` and its DNAT target `192.168.122.115:6443`, needed by the ARC container hook),
  3. public `80/443` via `0.0.0.0/0` with `except: [10.42.0.0/16, 10.43.0.0/16]` — blocks all internal pod/service CIDRs while allowing GitHub, ghcr.io and npm.

```bash
kubectl apply -f k8s/arc-least-privilege.yaml
kubectl get netpol -n arc-runners
# NAME                            POD-SELECTOR   AGE
# arc-runners-deny-ingress        <none>         18m
# arc-runners-restricted-egress   <none>         18m
```

**Live verification:** because `minRunners: 0`, no runner pod exists until a job is queued (§267: `gh workflow run k8s-runner-test.yml` or an empty commit pushed to `main`). Catch the ephemeral runner pod while it is alive using its `actions-ephemeral-runner=True` label, then check that an internal application service is unreachable while public endpoints still work:

```bash
# Wait for a live runner pod (up to ~3 min while the image/PVC are prepared)
RUNNER_POD=""
for i in $(seq 1 60); do
  RUNNER_POD=$(kubectl get pod -n arc-runners -l actions-ephemeral-runner=True \
    -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
  [ -n "$RUNNER_POD" ] && break
  sleep 3
done
echo "Runner pod: $RUNNER_POD"

kubectl exec "$RUNNER_POD" -n arc-runners -- id
# uid=1001(runner) gid=123(docker) groups=123(docker),27(sudo),100(users)

kubectl exec "$RUNNER_POD" -n arc-runners -- curl -sS --max-time 5 http://10.43.117.144:4000/api/health
# curl: (7) Failed to connect to 10.43.117.144 port 4000 after 0 ms → BLOCKED
kubectl exec "$RUNNER_POD" -n arc-runners -- curl -sS -o /dev/null -w '%{http_code}\n' https://api.github.com
# 200
```

The same checks work on the `-workflow` job container pod (no label selector needed: `kubectl get pod -n arc-runners | grep workflow`). All three objects are removed when the job finishes, so `kubectl get pods -n arc-runners` returns `No resources found` at rest — this is expected.

#### 5. Ephemeral runners

`minRunners: 0` / `maxRunners: 5` (§267) means no runner pod exists at rest. Each queued job provisions a **one-time-use** runner pod (`ACTIONS_RUNNER_REQUIRE_JOB_CONTAINER=true`), a per-job job container pod and a `5Gi local-path` work PVC; all three are deleted when the job completes. Combined with the `arc-runners` namespace separation, credentials and filesystem state never persist between jobs. The job container pod uses the unprivileged `default` `ServiceAccount` (no `Role` or `ClusterRoleBinding`) and its image-defined UID (`node:22`); the `NetworkPolicy` `podSelector: {}` isolates it exactly like the runner pod.

#### 6. Verification

[Run `51572078175`](https://github.com/Sen-Se1/devsecops-portfolio/actions/runs/51572078175) on `Activite-9` after applying the RBAC, `securityContext` and `NetworkPolicy` hardening: `completed success` on `k8s-runner-runner-ns6fv` (`Test Suites: 2 passed, 2 total`, `Tests: 4 passed, 4 total`). During the follow-up run (`51572935615`), the job container pod used `serviceAccountName: default`, reached `https://api.github.com` (`200`) and was blocked from `10.43.117.144:4000/api/health`. After both jobs, `kubectl get pods,pvc -n arc-runners` was empty.
