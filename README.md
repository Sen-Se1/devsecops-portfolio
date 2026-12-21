# DevSecOps Portfolio

## XXXIII. Helm

### 190. Install Helm and verify the installation

**Objective:** Install Helm 3 and verify that the client can query the K3s cluster.

#### 1. Install Helm

```bash
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
```

#### 2. Verify the client version

```bash
helm version
```

```text
version.BuildInfo{Version:"v3.22.2", GitCommit:"408a02119ceab973b89c93f17bd2b00400dc9ae5", GitTreeState:"clean", GoVersion:"go1.26.11"}
```

#### 3. Verify access to the cluster

```bash
helm list -A
```

```text
NAME            	NAMESPACE          	REVISION	UPDATED                                	STATUS  	CHART                        	APP VERSION
external-secrets	external-secrets   	3       	2026-12-13 10:27:28.024226849 +0100 CET	deployed	external-secrets-2.15.0      	v2.15.0
falco           	falco              	3       	2026-12-13 11:23:52.164224317 +0100 CET	deployed	falco-9.2.2                  	0.45.2
gatekeeper      	gatekeeper-system  	1       	2026-12-12 22:20:14.225125724 +0100 CET	deployed	gatekeeper-3.17.1            	v3.17.1
gateway-api-crd 	kube-system        	1       	2026-12-11 00:50:46.355766052 +0000 UTC	deployed	gateway-api-crd-1.7.1        	v1.7.0
kyverno         	kyverno            	3       	2026-12-13 11:29:01.779605318 +0100 CET	deployed	kyverno-3.9.2                	v1.19.2
portfolio       	devsecops-portfolio	3       	2026-12-13 18:27:50.786502137 +0100 CET	deployed	devsecops-portfolio-0.1.0    	1.0.0
reloader        	reloader           	2       	2026-12-13 10:47:11.547542113 +0100 CET	deployed	reloader-2.2.21              	v1.4.25
traefik         	kube-system        	1       	2026-12-11 00:51:02.129457105 +0000 UTC	deployed	traefik-42.4.101+up42.4.1    	v3.7.19
traefik-crd     	kube-system        	1       	2026-12-11 00:50:46.38101163 +0000 UTC 	deployed	traefik-crd-41.6.101+up42.4.1	v3.7.1
trivy-operator  	trivy-system       	1       	2026-12-13 10:56:32.793839263 +0100 CET	deployed	trivy-operator-0.39.0        	0.37.0
vault           	vault              	1       	2026-12-12 22:30:53.907059844 +0100 CET	deployed	vault-0.28.1                 	1.17.2
```

**Result:** Helm `v3.22.2` is installed and lists every existing release in the cluster, so the client uses the same kubeconfig as `kubectl`.

---

### 191. Convert the frontend and API manifests into a Helm chart

**Objective:** Move the frontend and API Kubernetes manifests into a reusable chart and validate it with `helm lint`.

#### 1. Chart structure

```text
helm/devsecops-portfolio/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── _helpers.tpl
    ├── api-configmap.yaml
    ├── api-deployment.yaml
    ├── api-service.yaml
    ├── frontend-configmap.yaml
    ├── frontend-deployment.yaml
    ├── frontend-service.yaml
    ├── ingress.yaml
    └── NOTES.txt
```

The existing manifests map directly to chart templates:

| Static manifest | Chart template |
|---|---|
| `k8s/frontend-deployment.yaml` | `templates/frontend-deployment.yaml` |
| `k8s/frontend-service.yaml` | `templates/frontend-service.yaml` |
| `k8s/configmap.yaml` (`frontend-config`) | `templates/frontend-configmap.yaml` |
| `k8s/api-deployment.yaml` | `templates/api-deployment.yaml` |
| `k8s/api-service.yaml` | `templates/api-service.yaml` |
| `k8s/configmap.yaml` (`api-config`) | `templates/api-configmap.yaml` |
| `k8s/ingress.yaml` | `templates/ingress.yaml` |

The Deployments keep the same security settings as the static manifests: non-root UID/GID `1001`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, all capabilities dropped, and the `portfolio-sa` ServiceAccount with `automountServiceAccountToken: false`.

#### 2. Validate the chart

```bash
helm lint helm/devsecops-portfolio
```

```text
==> Linting helm/devsecops-portfolio
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
```

The `[INFO]` line is only a recommendation for the chart metadata (`icon`), not a lint error. The chart renders successfully with `helm template`, and `helm install` later accepts it.

---

### 192. Define the chart values

**Objective:** Expose the images, tags, replicas, ingress and resources through `values.yaml` instead of hard-coding them in templates.

The relevant part of `helm/devsecops-portfolio/values.yaml` is:

```yaml
frontend:
  image:
    repository: sen5e1/devsecops-portfolio-frontend
    tag: "8baaab40cdaf0b1134dd3a33c5e7a11ea56867a3"
    pullPolicy: Always
  replicas: 2
  resources:
    requests:
      cpu: "100m"
      memory: "128Mi"
    limits:
      cpu: "500m"
      memory: "512Mi"

api:
  image:
    repository: sen5e1/devsecops-portfolio-api
    tag: "8baaab40cdaf0b1134dd3a33c5e7a11ea56867a3"
    pullPolicy: Always
  replicas: 2
  resources:
    requests:
      cpu: "100m"
      memory: "128Mi"
    limits:
      cpu: "500m"
      memory: "512Mi"

ingress:
  enabled: true
  className: traefik
  host: portfolio.local
  tlsSecretName: portfolio-tls-secret
```

| Required value | Key in `values.yaml` |
|---|---|
| Frontend image | `frontend.image.repository` |
| Frontend tag | `frontend.image.tag` |
| API image | `api.image.repository` |
| API tag | `api.image.tag` |
| Replicas | `frontend.replicas` and `api.replicas` |
| Ingress | `ingress.enabled`, `ingress.className`, `ingress.host`, `ingress.tlsSecretName`, `ingress.paths` |
| Resources | `frontend.resources` and `api.resources` |

The tags are pinned to the same immutable commit tag already running in the cluster, not to `:latest`, so the Kyverno `disallow-latest-tag` policy still accepts the pods. The chart also exposes the frontend/API configuration under `frontend.config` and `api.config`, while the existing `api-secret`, `postgres-secret` and `floci-secret` Secrets stay outside the chart and are referenced by name.

---

### 193. Deploy the application with `helm install`

**Objective:** Install the chart as a Helm release and verify that all frontend and API pods are running.

The static resources had to be removed first so Helm could own the same resource names:

```bash
kubectl delete deployment frontend api -n devsecops-portfolio
kubectl delete service frontend api -n devsecops-portfolio
kubectl delete configmap frontend-config api-config -n devsecops-portfolio
kubectl delete ingress portfolio-ingress -n devsecops-portfolio
```

Then install the chart:

```bash
helm install portfolio ./helm/devsecops-portfolio \
  --namespace devsecops-portfolio \
  --wait \
  --timeout 10m
```

```text
NAME: portfolio
LAST DEPLOYED: Sun Dec 13 18:26:37 2026
NAMESPACE: devsecops-portfolio
STATUS: deployed
REVISION: 1
TEST SUITE: None
NOTES:
The DevSecOps Portfolio chart was deployed as release portfolio in namespace devsecops-portfolio.

Frontend: https://portfolio.local/
API:      https://portfolio.local/api/health

Check the pods with:
  kubectl get pods -n devsecops-portfolio -l app.kubernetes.io/instance=portfolio
```

```bash
kubectl get pods -n devsecops-portfolio -l app.kubernetes.io/instance=portfolio -o wide
```

```text
NAME                        READY   STATUS    RESTARTS   AGE   IP            NODE     NOMINATED NODE   READINESS GATES
api-67d454446f-j8p68        1/1     Running   0          23s   10.42.0.116   ubuntu   <none>           <none>
api-67d454446f-nh7tm        1/1     Running   0          23s   10.42.0.117   ubuntu   <none>           <none>
frontend-57f9bccd46-7wbjl   1/1     Running   0          23s   10.42.0.114   ubuntu   <none>           <none>
frontend-57f9bccd46-npp9t   1/1     Running   0          23s   10.42.0.115   ubuntu   <none>           <none>
```

![helm install and the four portfolio pods](images/83-helm-install.png)

#### Verify the release and the application

```bash
helm list -n devsecops-portfolio
kubectl get deploy,svc,ingress -n devsecops-portfolio
curl -sk --resolve portfolio.local:443:192.168.122.115 \
  https://portfolio.local/api/health
```

```text
NAME     	NAMESPACE          	REVISION	UPDATED                                	STATUS  	CHART                    	APP VERSION
portfolio	devsecops-portfolio	1       	2026-12-13 18:26:37.280833222 +0100 CET	deployed	devsecops-portfolio-0.1.0	1.0.0

NAME                       READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/api        2/2     2            2           29s
deployment.apps/frontend   2/2     2            2           29s
deployment.apps/postgres   1/1     1            1           24h

NAME               TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)   AGE
service/api        ClusterIP   10.43.122.248   <none>        4000/TCP  29s
service/frontend   ClusterIP   10.43.109.125   <none>        80/TCP    29s
service/postgres   ClusterIP   None            <none>        5432/TCP  24h

NAME                                          CLASS     HOSTS             ADDRESS          PORTS   AGE
ingress.networking.k8s.io/portfolio-ingress   traefik   portfolio.local   192.168.122.115  80, 443  29s

{"status":"ok","message":"API is running"}
```

**Result:** the `portfolio` release is revision `1`, all four application pods are `Running`, and the API answers through the Traefik Ingress with HTTPS.

---

### 194. Change the number of replicas with `helm upgrade`

**Objective:** Scale the frontend through `values.yaml` and apply the change with `helm upgrade`.

The frontend replica count was changed from `2` to `3` in `helm/devsecops-portfolio/values.yaml`:

```yaml
frontend:
  # Number of frontend replicas.
  replicas: 3
```

```bash
helm upgrade portfolio ./helm/devsecops-portfolio \
  --namespace devsecops-portfolio \
  --wait \
  --timeout 10m
```

```text
Release "portfolio" has been upgraded. Happy Helming!
NAME: portfolio
LAST DEPLOYED: Sun Dec 13 18:27:23 2026
NAMESPACE: devsecops-portfolio
STATUS: deployed
REVISION: 2
TEST SUITE: None
NOTES:
The DevSecOps Portfolio chart was deployed as release portfolio in namespace devsecops-portfolio.

Frontend: https://portfolio.local/
API:      https://portfolio.local/api/health

Check the pods with:
  kubectl get pods -n devsecops-portfolio -l app.kubernetes.io/instance=portfolio
```

```bash
kubectl get pods -n devsecops-portfolio -l app=frontend -o wide
```

```text
NAME                        READY   STATUS    RESTARTS   AGE   IP            NODE     NOMINATED NODE   READINESS GATES
frontend-57f9bccd46-7wbjl   1/1     Running   0          65s   10.42.0.114   ubuntu   <none>           <none>
frontend-57f9bccd46-bkhb5   1/1     Running   0          18s   10.42.0.120   ubuntu   <none>           <none>
frontend-57f9bccd46-npp9t   1/1     Running   0          65s   10.42.0.115   ubuntu   <none>           <none>
```

The upgrade created a third frontend pod while the two existing pods stayed available. The API replica count was left at `2`; the existing `api-hpa` only targets the API Deployment, so it does not interfere with the frontend scale test.

---

### 195. Roll back to the previous revision

**Objective:** Restore revision `1` with `helm rollback` and verify the release history.

The frontend replica count was restored to `2` in `values.yaml` so the chart default matches revision `1` again. Then the release was rolled back:

```bash
helm rollback portfolio 1 \
  --namespace devsecops-portfolio \
  --wait \
  --timeout 10m
```

```text
Rollback was a success! Happy Helming!
```

```bash
helm history portfolio --namespace devsecops-portfolio
```

```text
REVISION	UPDATED                 	STATUS    	CHART                    	APP VERSION	DESCRIPTION
1       	Sun Dec 13 18:26:37 2026	superseded	devsecops-portfolio-0.1.0	1.0.0      	Install complete
2       	Sun Dec 13 18:27:23 2026	superseded	devsecops-portfolio-0.1.0	1.0.0      	Upgrade complete
3       	Sun Dec 13 18:27:50 2026	deployed  	devsecops-portfolio-0.1.0	1.0.0      	Rollback to 1
```

`helm rollback` does not delete revisions: it creates revision `3` whose state points back to revision `1`. The third frontend pod was then terminated, leaving the original two replicas:

```bash
kubectl get pods -n devsecops-portfolio -l app=frontend
```

```text
NAME                        READY   STATUS    RESTARTS   AGE
frontend-57f9bccd46-7wbjl   1/1     Running   0          2m32s
frontend-57f9bccd46-npp9t   1/1     Running   0          2m32s
```

**Result:** the release is back to the revision `1` state (two frontend replicas and two API replicas), and `helm history` keeps the full audit trail of install, upgrade and rollback.

---

## XXXIV. Kustomize

### 196. Create the Kustomize base and overlays

**Objective:** Split the frontend/API manifests into a reusable `base` and three environment overlays: `dev`, `staging` and `prod`.

The structure is created at the repository root so the documented deployment command works unchanged:

```text
base/
├── kustomization.yaml
├── api-configmap.yaml
├── api-deployment.yaml
├── api-service.yaml
├── frontend-configmap.yaml
├── frontend-deployment.yaml
└── frontend-service.yaml

overlays/
├── dev/
│   ├── kustomization.yaml
│   └── namespace.yaml
├── staging/
│   ├── kustomization.yaml
│   └── namespace.yaml
└── prod/
    ├── kustomization.yaml
    └── namespace.yaml
```

The base contains the stateless frontend and API layer: Deployments, Services and ConfigMaps. It keeps the same security settings as the Helm chart: non-root UID/GID `1001`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, all capabilities dropped, resource requests/limits, and no service account token mounted. The PostgreSQL Deployment and the application Secrets remain managed by the Helm release, so the Kustomize overlays stay focused on environment-specific values.

Each overlay creates its own namespace and reuses the base:

```yaml
# overlays/dev/kustomization.yaml
namespace: portfolio-dev

resources:
  - namespace.yaml
  - ../../base
```

---

### 197. Configure replicas per environment

**Objective:** Use the Kustomize `replicas` transformer so each environment runs a different number of frontend and API pods.

| Environment | Namespace | Frontend replicas | API replicas |
|---|---|---:|---:|
| DEV | `portfolio-dev` | 1 | 1 |
| STAGING | `portfolio-staging` | 2 | 2 |
| PROD | `portfolio-prod` | 3 | 3 |

The DEV overlay contains:

```yaml
replicas:
  - name: frontend
    count: 1
  - name: api
    count: 1
```

STAGING uses `count: 2` for both Deployments, and PROD uses `count: 3` for both. All three overlays were validated by rendering them with `kubectl kustomize`:

```bash
for env in dev staging prod; do
  kubectl kustomize "overlays/$env" >/dev/null && echo "$env: overlay OK"
done
```

```text
dev: overlay OK
staging: overlay OK
prod: overlay OK
```

The rendered Deployments have `replicas: 1` for DEV, `2` for STAGING and `3` for PROD.

---

### 198. Configure a different `API_URL` per environment

**Objective:** Point the frontend to the API Service of its own namespace using a Kustomize patch on the `frontend-config` ConfigMap.

| Environment | `API_URL` |
|---|---|
| DEV | `http://api.portfolio-dev.svc.cluster.local:4000` |
| STAGING | `http://api.portfolio-staging.svc.cluster.local:4000` |
| PROD | `http://api.portfolio-prod.svc.cluster.local:4000` |

The DEV overlay applies a JSON 6902 patch:

```yaml
patches:
  - target:
      kind: ConfigMap
      name: frontend-config
    patch: |-
      - op: replace
        path: /data/API_URL
        value: http://api.portfolio-dev.svc.cluster.local:4000
```

STAGING and PROD use the same patch with their own namespace in the DNS name. Because every environment has its own namespace and its own `api` Service, the fully qualified name always resolves to the correct API.

The base value remains `http://api:4000`, so the overlay is the only place where the environment-specific API endpoint is defined.

---

### 199. Deploy the DEV environment

**Objective:** Apply the DEV overlay and verify the namespace, replicas, ConfigMap and API connectivity.

```bash
kubectl apply -k overlays/dev
```

```text
namespace/portfolio-dev created
configmap/api-config created
configmap/frontend-config created
service/api created
service/frontend created
deployment.apps/api created
deployment.apps/frontend created
```

```bash
kubectl rollout status deployment/frontend -n portfolio-dev --timeout=180s
kubectl rollout status deployment/api -n portfolio-dev --timeout=180s
kubectl get pods -n portfolio-dev -o wide
```

```text
deployment "frontend" successfully rolled out
deployment "api" successfully rolled out

NAME                        READY   STATUS    RESTARTS   AGE   IP            NODE     NOMINATED NODE   READINESS GATES
api-5fd8db9984-x2tb6        1/1     Running   0          15s   10.42.0.127   ubuntu   <none>           <none>
frontend-79df487566-jzf7p   1/1     Running   0          15s   10.42.0.128   ubuntu   <none>           <none>
```

![kubectl apply -k overlays/dev and the DEV pods](images/84-kustomize-dev.png)

The overlay created exactly one frontend pod and one API pod, as required for DEV. The API URL was applied to the ConfigMap:

```bash
kubectl get cm frontend-config -n portfolio-dev \
  -o jsonpath='{.data.API_URL}'
```

```text
http://api.portfolio-dev.svc.cluster.local:4000
```

The frontend pod can resolve that URL and reach the API:

```bash
kubectl exec -n portfolio-dev deploy/frontend -- \
  node -e "fetch('http://api.portfolio-dev.svc.cluster.local:4000/api/health').then(r=>r.text()).then(console.log)"
```

```text
{"status":"ok","message":"API is running"}
```

Kyverno also accepted both workloads: the policy reports for the DEV Deployments and Pods show `4` passes and `0` failures.

**Result:** the DEV environment is deployed in the `portfolio-dev` namespace with one frontend replica, one API replica, and an environment-specific `API_URL`.

Only DEV was applied. The STAGING and PROD overlays are ready and validated with `kubectl kustomize`, but have not been deployed.

---

### 200. Compare Helm and Kustomize

Both tools manage Kubernetes YAML, but they solve different problems:

| Aspect | Helm | Kustomize |
|---|---|---|
| Configuration model | Go templates rendered with `values.yaml` | Plain YAML base plus overlays and patches |
| Environment variation | Values files, `--set`, per-environment values | One overlay directory per environment |
| Packaging | Versioned chart with dependencies and metadata | Directory composition, no package format |
| Release tracking | Helm release, revisions and `helm history` | No release state; Kubernetes objects are applied directly |
| Rollback | `helm rollback` restores a previous revision | Re-apply a previous Git revision, or restore with `kubectl` tooling |
| Diffing | `helm diff` plugin or `helm get manifest` | `kubectl diff -k overlays/<env>` |
| Reuse | Share a chart across teams and clusters | Reuse a base across overlays |
| Secrets | Values or external secret operators | Patches/generators, ideally with an external secret manager |
| Best fit | Application packaging, parameterization and release lifecycle | GitOps-friendly environment overlays without a template language |

**Helm** is the better fit when the application is packaged as a reusable artifact and the release lifecycle matters: install, upgrade, rollback and history. **Kustomize** is the better fit when the manifests should stay as plain YAML and each environment is a small, reviewable overlay on a shared base.

In this repository, Helm manages the main `devsecops-portfolio` release, while Kustomize provides isolated `portfolio-dev`, `portfolio-staging` and `portfolio-prod` environments without changing the Helm release.

---

## XXXIX. GitOps avec Argo CD

### 205. Installer Argo CD

**Objective:** Deploy Argo CD on the K3s cluster as the GitOps engine. Argo CD continuously reconciles the cluster state against manifests stored in Git — any drift is detected and can be auto-corrected.

#### Prerequisite — Kyverno namespace exemptions

The Kyverno policies from task 175 (`require-resource-requests-limits`) apply cluster-wide. System tool namespaces are excluded so their internal Jobs and init containers aren't blocked. The exemption list in `k8s/kyverno-policies.yaml` covers:

```
kube-system, kyverno, gatekeeper-system, cert-manager,
argocd, vault, falco, trivy-system, external-secrets, reloader
```

#### Helm values — `k8s/argocd-values.yaml`

```yaml
global:
  securityContext:
    runAsNonRoot: true
    seccompProfile:
      type: RuntimeDefault

configs:
  params:
    server.insecure: true   # TLS terminated at Traefik ingress

controller:
  replicas: 1
  resources:
    requests: { cpu: 100m, memory: 256Mi }
    limits:   { cpu: 500m, memory: 512Mi }

server:
  replicas: 1
  resources:
    requests: { cpu: 50m, memory: 128Mi }
    limits:   { cpu: 300m, memory: 256Mi }

repoServer:
  replicas: 1
  resources:
    requests: { cpu: 50m, memory: 128Mi }
    limits:   { cpu: 300m, memory: 256Mi }

applicationSet:
  replicas: 1
  resources:
    requests: { cpu: 50m, memory: 64Mi }
    limits:   { cpu: 200m, memory: 128Mi }

notifications:
  resources:
    requests: { cpu: 50m, memory: 64Mi }
    limits:   { cpu: 100m, memory: 128Mi }

redis:
  resources:
    requests: { cpu: 50m, memory: 64Mi }
    limits:   { cpu: 200m, memory: 128Mi }

dex:
  enabled: false   # local admin user only
```

#### Install

```bash
helm repo add argo https://argoproj.github.io/argo-helm
helm repo update argo

helm install argocd argo/argo-cd \
  --namespace argocd \
  --create-namespace \
  --version 7.9.1 \
  -f k8s/argocd-values.yaml
```

#### Result

```bash
kubectl get pods -n argocd
```

```
NAME                                                READY   STATUS      RESTARTS   AGE
argocd-application-controller-0                     1/1     Running     0          39s
argocd-applicationset-controller-6ffd9d75b8-z8ht4   1/1     Running     0          40s
argocd-notifications-controller-67d6bd9c58-94fsg    1/1     Running     0          40s
argocd-redis-7775cb47d8-srtv5                       1/1     Running     0          40s
argocd-redis-secret-init-492lw                      0/1     Completed   0          87s
argocd-repo-server-869fc744b-8gtgt                  1/1     Running     0          40s
argocd-server-6688dff5b8-4dk7h                      1/1     Running     0          40s
```

```bash
helm list -n argocd
```

```
NAME    NAMESPACE  REVISION  STATUS    CHART          APP VERSION
argocd  argocd     1         deployed  argo-cd-7.9.1  v2.14.11
```

**Components:**

| Pod | Role |
|---|---|
| `application-controller` | Watches cluster state and reconciles against Git |
| `repo-server` | Clones Git repos, renders manifests (Helm, Kustomize, plain YAML) |
| `server` | API server + Web UI |
| `applicationset-controller` | Generates Applications from templates (multi-env, multi-cluster) |
| `notifications-controller` | Sends sync/health alerts to Slack, email, etc. |
| `redis` | Caches repo and app state for the controllers |

#### Get the initial admin password

```bash
kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d
```

#### Verify API health

```bash
kubectl -n argocd port-forward svc/argocd-server 8080:80 &
curl http://localhost:8080/healthz      # → ok
curl http://localhost:8080/api/version  # → {"Version":"v2.14.11+8283115",...}
```

**Result:**

- Argo CD v2.14.11 deployed via Helm chart 7.9.1 in the `argocd` namespace.
- Six components running: application-controller, repo-server, server, applicationset-controller, notifications-controller, redis.
- Dex disabled — local `admin` account with the auto-generated initial password.
- `server.insecure: true` configured so TLS can be terminated at the Traefik ingress layer.
- API server health check returns `ok`, version endpoint confirms `v2.14.11`.

![ArgoCD install — helm install, kubectl get pods, helm list](images/83-argocd-install.png)

---

### 206. Créer le dépôt GitOps devsecops-portfolio-gitops

**Objective:** Create a dedicated GitHub repository that holds only the Kubernetes manifests for the portfolio application. Separating manifests from application code is the foundational GitOps principle — the repo becomes the single source of truth for the cluster state.

**Repository:** https://github.com/Sen-Se1/devsecops-portfolio-gitops

#### Structure

```
devsecops-portfolio-gitops/
└── apps/
    └── devsecops-portfolio/
        ├── api-deployment.yaml
        ├── api-service.yaml
        ├── frontend-deployment.yaml
        ├── frontend-service.yaml
        ├── configmap.yaml
        ├── ingress.yaml
        └── kustomization.yaml
```

The `kustomization.yaml` tells ArgoCD (via Kustomize) which files to include and which namespace to target:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: devsecops-portfolio
resources:
  - api-deployment.yaml
  - api-service.yaml
  - frontend-deployment.yaml
  - frontend-service.yaml
  - configmap.yaml
  - ingress.yaml
```

**What is NOT in the gitops repo:**

| File | Reason |
|---|---|
| `postgres.yaml` | Stateful data — PVC deletion on sync would destroy the database |
| `tls.yaml`, `rbac.yaml` | Infrastructure concerns managed by the cluster admin |
| `network-policy.yaml`, `kyverno-policies.yaml` | Security posture — separate change control |
| `hpa.yaml` | Scaling config — may conflict with ArgoCD managing replicas |
| Any Secret | Secrets stay in the cluster (Vault / ESO / Sealed Secrets) |

---

### 207. Configurer Argo CD pour déployer automatiquement frontend et API

**Objective:** Create an ArgoCD `Application` resource that connects the gitops repo to the cluster, enables automated sync, and self-heals any manual drift.

#### Manifest — `k8s/argocd-app.yaml`

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: devsecops-portfolio
  namespace: argocd
  labels:
    project: devsecops-portfolio
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default

  source:
    repoURL: https://github.com/Sen-Se1/devsecops-portfolio-gitops.git
    targetRevision: main
    path: apps/devsecops-portfolio

  destination:
    server: https://kubernetes.default.svc
    namespace: devsecops-portfolio

  syncPolicy:
    automated:
      prune: false       # never delete resources absent from Git
      selfHeal: true     # auto-revert manual cluster changes
    syncOptions:
      - CreateNamespace=false
      - ServerSideApply=true

  ignoreDifferences:
    - group: apps
      kind: Deployment
      jsonPointers:
        - /status
```

**Key settings:**

| Setting | Value | Effect |
|---|---|---|
| `targetRevision: main` | `main` branch | Any push to `main` triggers a sync |
| `automated.prune: false` | false | Resources deleted from Git are NOT deleted from the cluster |
| `automated.selfHeal: true` | true | Manual `kubectl` edits are reverted to match Git |
| `ServerSideApply` | true | Uses server-side apply — avoids annotation size limits |
| `ignoreDifferences` | `/status` | Prevents spurious OutOfSync on `.status.terminatingReplicas` (K8s 1.37 field not in ArgoCD v2.14 schema) |

#### Apply

```bash
kubectl apply -f k8s/argocd-app.yaml
```

```
application.argoproj.io/devsecops-portfolio created
```

#### Sync result

```bash
kubectl get application devsecops-portfolio -n argocd -o wide
```

```
NAME                  SYNC STATUS   HEALTH STATUS   REVISION     PROJECT
devsecops-portfolio   Synced        Healthy         a014429...   default
```

**Resources tracked by ArgoCD:**

```
api-config      (ConfigMap)   Synced / Healthy
frontend-config (ConfigMap)   Synced / Healthy
api             (Service)     Synced / Healthy
frontend        (Service)     Synced / Healthy
api             (Deployment)  Synced / Healthy
frontend        (Deployment)  Synced / Healthy
portfolio-ingress (Ingress)   Synced / Healthy
```

**Result:** ArgoCD continuously watches the `main` branch of the gitops repo. Any commit triggers a reconciliation — the cluster state is brought in line with the manifests within seconds of a push (or at the next polling interval, whichever comes first).

![ArgoCD Application Synced — kubectl apply, get application, get deployments](images/84-argocd-app-synced.png)

---

### 208. Modifier les replicas dans Git et vérifier la synchronisation automatique

**Objective:** Demonstrate the GitOps loop end-to-end: edit a manifest in the gitops repo, push to `main`, and confirm that ArgoCD detects the change and applies it to the cluster without any `kubectl` intervention.

#### Before — baseline state

```bash
kubectl get deployments -n devsecops-portfolio api frontend
```

```
NAME       READY   UP-TO-DATE   AVAILABLE   AGE
api        2/2     2            2           15h
frontend   2/2     2            2           15h
```

ArgoCD revision: `0b59bcdd07839887c3aaed4115ae82cc0c5d82cd`

![ArgoCD 208 — BEFORE: git commit + push, frontend replicas=2, Synced/Healthy](images/85-argocd-replica-before.png)

#### Change — scale frontend from 2 → 3 replicas

In the `devsecops-portfolio-gitops` repo, edit `apps/devsecops-portfolio/frontend-deployment.yaml`:

```diff
-  replicas: 2
+  replicas: 3
```

```bash
git add apps/devsecops-portfolio/frontend-deployment.yaml
git commit -m "feat(208): scale frontend to 3 replicas — ArgoCD sync demo"
git push
```

```
To https://github.com/Sen-Se1/devsecops-portfolio-gitops.git
   0b59bcd..f15733c  main -> main
```

#### ArgoCD detects and syncs

ArgoCD polls every 3 minutes by default. A hard refresh forces immediate detection:

```bash
kubectl annotate application devsecops-portfolio -n argocd \
  argocd.argoproj.io/refresh=hard --overwrite
```

ArgoCD transitions through `OutOfSync` → `Syncing` → `Synced`:

```bash
kubectl get application devsecops-portfolio -n argocd -o wide
```

```
NAME                  SYNC STATUS   HEALTH STATUS   REVISION     PROJECT
devsecops-portfolio   Synced        Healthy         f15733c...   default
```

New revision `f15733c` matches the pushed commit exactly.

#### After — scaled state

```bash
kubectl get deployments -n devsecops-portfolio api frontend
```

```
NAME       READY   UP-TO-DATE   AVAILABLE   AGE
api        2/2     2            2           15h
frontend   3/3     3            3           15h
```

```bash
kubectl get pods -n devsecops-portfolio -l app=frontend
```

```
NAME                        READY   STATUS    RESTARTS   AGE
frontend-677f994745-5px55   1/1     Running   0          69s
frontend-677f994745-ns44j   1/1     Running   0          2m34s
frontend-677f994745-v62g6   1/1     Running   0          2m49s
```

A third pod was created automatically — no `kubectl scale` or `kubectl apply` was run.

![ArgoCD 208 — AFTER: Synced/Healthy, frontend 3/3, 3 pods Running](images/86-argocd-replica-after.png)

**Result:**

- A single `git push` to the gitops repo triggered a full cluster reconciliation.
- ArgoCD tracked the new commit SHA (`f15733c`) and updated the Deployment's replica count from 2 to 3.
- The `selfHeal: true` policy means any manual scale-down via `kubectl` would be immediately reverted to match the 3-replica state declared in Git.
- The gitops repo is now the authoritative source for the cluster state — changes flow Git → ArgoCD → cluster, never the reverse.

---

### 209. Self-healing — Argo CD détecte et corrige la dérive manuelle

**Objective:** Demonstrate ArgoCD's `selfHeal` behaviour: introduce drift by editing the cluster directly with `kubectl`, then confirm that ArgoCD detects the divergence from Git and restores the declared state without any human action.

#### Configuration that enables self-healing

In `k8s/argocd-app.yaml`:

```yaml
syncPolicy:
  automated:
    prune: false
    selfHeal: true     # ← reverts any manual cluster change that diverges from Git
  syncOptions:
    - ServerSideApply=true   # ← makes the revert sub-second
```

`selfHeal: true` instructs the application controller to re-sync immediately whenever it detects that the live cluster state diverges from the Git-declared state. `ServerSideApply` makes the revert atomic and near-instant.

---

#### ① BEFORE — cluster matches Git

ArgoCD reports `Synced / Healthy`. The `frontend` Deployment has 3 replicas — matching the value declared in `apps/devsecops-portfolio/frontend-deployment.yaml` on the `main` branch.

```bash
kubectl get deployment frontend -n devsecops-portfolio
# NAME       DESIRED   READY
# frontend   3         3       ← Git = cluster
```

![ArgoCD 209 — Self-heal: scale to 1, drift events, restored to 3](images/87-argocd-selfheal.png)

---

#### ② DRIFT — manual scale bypasses Git

```bash
kubectl scale deployment frontend \
  --replicas=1 \
  -n devsecops-portfolio
```

This change is made **directly against the cluster**, not through Git. It contradicts what Git declares (`replicas: 3`).

ArgoCD detects the divergence in under one second and transitions:

```
Synced  →  OutOfSync  (drift detected)
Healthy →  Degraded   (fewer replicas than desired)
```

The Kubernetes event log confirms the transition:

```
Updated sync status:   Synced → OutOfSync
Updated health status: Healthy → Progressing
```

---

#### ③ HEALED — ArgoCD restores Git state automatically

Without any human intervention, ArgoCD immediately re-applies the Git manifest using `ServerSideApply` and restores `replicas: 3`:

```
OutOfSync  →  Synced   (self-heal applied)
Progressing → Healthy  (3 pods running)
```

```bash
kubectl get deployment frontend -n devsecops-portfolio
# NAME       DESIRED   READY
# frontend   3         3       ← restored by ArgoCD
```

The full cycle — drift detection + revert — completes in **under 1 second**.

---

#### Event timeline

```bash
kubectl get events -n argocd --sort-by='.lastTimestamp' \
  --field-selector reason=ResourceUpdated | tail -6
```

```
Updated sync status:   Synced      → OutOfSync   ← drift detected
Updated health status: Healthy     → Progressing ← rollout started
Updated sync status:   OutOfSync   → Synced      ← self-heal applied
Updated health status: Progressing → Healthy     ← 3 pods ready
```

**Result:**

- `kubectl scale --replicas=1` introduced drift in the live cluster.
- ArgoCD detected the divergence from Git in under 1 second.
- `selfHeal: true` triggered an automatic re-sync — no `kubectl apply`, no `git push`, no human action.
- The `frontend` Deployment was restored to 3 replicas exactly as declared in the gitops repo.
- Any manual cluster edit — whether a scale, a label change, or a full resource deletion — is treated as drift and reverted. Git is the only valid way to change the cluster state.

---

### 210. Modifier la version de l'image dans le dépôt GitOps

**Objective:** Update the API container image in the gitops repo and confirm that ArgoCD detects the change, rolls out the new image with a zero-downtime rolling update, and marks the application `Synced / Healthy`.

#### Available image versions on Docker Hub

| Tag | SHA digest | Built |
|---|---|---|
| `6e7293d2...` | `sha256:30ba4ecd...` | Dec 11 — **v1 (baseline)** |
| `8baaab40...` | `sha256:d286504c...` | Dec 12 — **v2 (new version)** |

---

#### ① BEFORE — API running image v1

The gitops repo references the Dec 11 build. ArgoCD reports `Synced / Healthy`, revision `7b66c93`.

```
IMAGE: sen5e1/devsecops-portfolio-api:6e7293d20e6ac26f9837274036eeb2207f54f812
```

![ArgoCD 210 — BEFORE: API image v1 (6e7293d2), git commit + push](images/88-argocd-image-before.png)

---

#### Change — update image tag in gitops repo

In `devsecops-portfolio-gitops`, edit `apps/devsecops-portfolio/api-deployment.yaml`:

```diff
-          image: sen5e1/devsecops-portfolio-api:6e7293d20e6ac26f9837274036eeb2207f54f812
+          image: sen5e1/devsecops-portfolio-api:8baaab40cdaf0b1134dd3a33c5e7a11ea56867a3
```

```bash
git add apps/devsecops-portfolio/api-deployment.yaml
git commit -m "feat(210): upgrade api image 6e7293d2 → 8baaab40 (Dec 12 build)"
git push
```

```
To https://github.com/Sen-Se1/devsecops-portfolio-gitops.git
   7b66c93..5d06c40  main -> main
```

---

#### ArgoCD detects the image change and rolls out

```bash
kubectl annotate application devsecops-portfolio -n argocd \
  argocd.argoproj.io/refresh=hard --overwrite
```

ArgoCD detects that `spec.template.spec.containers[0].image` differs from the live cluster state and triggers a rolling update:

- New pods are created with the `8baaab40` image.
- Old pods (`6e7293d2`) are terminated only after the new ones pass readiness probes.
- The Deployment transitions: `Healthy → Progressing → Healthy`.

```bash
kubectl rollout status deployment/api -n devsecops-portfolio
# → deployment "api" successfully rolled out
```

---

#### ② AFTER — API running image v2

ArgoCD reports `Synced / Healthy`, revision `5d06c40`. Both API pods carry the new image.

```
IMAGE: sen5e1/devsecops-portfolio-api:8baaab40cdaf0b1134dd3a33c5e7a11ea56867a3
```

```bash
kubectl get pods -n devsecops-portfolio -l app=api \
  -o custom-columns="NAME:.metadata.name,IMAGE:.spec.containers[0].image,READY:.status.containerStatuses[0].ready"
```

```
NAME                   IMAGE                                            READY
api-67d454446f-5bpzr   sen5e1/devsecops-portfolio-api:8baaab40...      true
api-67d454446f-zxpwc   sen5e1/devsecops-portfolio-api:8baaab40...      true
```

```bash
curl -sk https://portfolio.local/api/health
# → {"status":"ok","message":"API is running"}
```

![ArgoCD 210 — AFTER: API image v2 (8baaab40), rollout succeeded](images/89-argocd-image-after.png)

**Result:**

- Updating one field (`image`) in the gitops repo triggered a full rolling update.
- ArgoCD tracked the new commit SHA (`5d06c40`) and replaced the two API pods with zero downtime.
- The API health endpoint continued responding throughout the rollout.
- The GitOps workflow for image upgrades is: build → push → update tag in gitops repo → ArgoCD handles the rest. No `kubectl set image`, no `kubectl apply`, no direct cluster access.

---

## XL. Environnements GitOps

### 211. Organiser le dépôt GitOps en trois environnements

**Objective:** Restructure `devsecops-portfolio-gitops` using the **Kustomize base + overlays** pattern so that dev, staging, and production share the same manifests but differ only in what each environment needs to override.

---

#### Repository structure

```
devsecops-portfolio-gitops/
│
├── base/                          # DRY — manifests shared by all environments
│   ├── api-deployment.yaml        # base Deployment (no namespace, no image tag)
│   ├── api-service.yaml
│   ├── frontend-deployment.yaml
│   ├── frontend-service.yaml
│   ├── configmap.yaml
│   └── kustomization.yaml
│
├── overlays/
│   ├── dev/                       # namespace: portfolio-dev
│   │   ├── kustomization.yaml
│   │   ├── replica-patch.yaml     # replicas: 1
│   │   ├── configmap-patch.yaml   # NODE_ENV=development
│   │   └── ingress.yaml           # dev.portfolio.local  HTTP
│   │
│   ├── staging/                   # namespace: portfolio-staging
│   │   ├── kustomization.yaml
│   │   ├── configmap-patch.yaml   # NODE_ENV=production
│   │   └── ingress.yaml           # staging.portfolio.local  HTTP
│   │
│   └── production/                # namespace: devsecops-portfolio
│       ├── kustomization.yaml
│       ├── configmap-patch.yaml   # NODE_ENV=production
│       └── ingress.yaml           # portfolio.local  HTTPS + TLS
│
└── apps/devsecops-portfolio/      # backward compat → delegates to overlays/production
    └── kustomization.yaml
```

The `base/` layer contains the full resource definitions with no environment-specific values. Each overlay's `kustomization.yaml` sets `namespace:`, patches the image tag, replica count, resource limits, and configmap values, and adds an environment-specific Ingress.

---

#### Per-environment differences

| | dev | staging | production |
|---|---|---|---|
| Namespace | `portfolio-dev` | `portfolio-staging` | `devsecops-portfolio` |
| API replicas | 1 | 2 | 2 |
| Frontend replicas | 1 | 2 | 3 |
| Image pin | `:latest` (mutable) | SHA tag (pinned) | SHA tag (pinned) |
| Resource limits | half | full | full |
| `NODE_ENV` | `development` | `production` | `production` |
| Ingress host | `dev.portfolio.local` | `staging.portfolio.local` | `portfolio.local` |
| TLS | no | no | yes (cert-manager) |

**dev** uses `:latest` to allow fast image iteration without updating the gitops repo on every build. **staging** pins the same SHA as production so it validates the exact binary before it goes live. **production** uses fully pinned immutable digests and HTTPS.

---

#### Kustomize overlay example — dev `kustomization.yaml`

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: portfolio-dev

resources:
  - ../../base
  - ingress.yaml

patches:
  - path: replica-patch.yaml
    target:
      kind: Deployment
      name: api

  - patch: |-
      - op: replace
        path: /spec/template/spec/containers/0/image
        value: sen5e1/devsecops-portfolio-api:latest
    target:
      kind: Deployment
      name: api

  - patch: |-
      - op: replace
        path: /spec/template/spec/containers/0/resources
        value:
          requests: { cpu: "50m",  memory: "64Mi"  }
          limits:   { cpu: "200m", memory: "256Mi" }
    target:
      kind: Deployment

  - path: configmap-patch.yaml
```

---

#### Validation

```bash
# Build and inspect each overlay
kubectl kustomize overlays/dev        | grep -E 'namespace:|replicas:|image:'
kubectl kustomize overlays/staging    | grep -E 'namespace:|replicas:|image:'
kubectl kustomize overlays/production | grep -E 'namespace:|replicas:|image:'
```

```
# dev
namespace: portfolio-dev      replicas: 1   image: ...api:latest

# staging
namespace: portfolio-staging  replicas: 2   image: ...api:8baaab40...

# production
namespace: devsecops-portfolio replicas: 2/3  image: ...api:8baaab40...
```

ArgoCD production application (`apps/devsecops-portfolio/`) delegates to `overlays/production` and remains `Synced / Healthy` after the restructure.

![211 — multi-environment GitOps: tree, kustomize build per overlay, ArgoCD Synced](images/90-argocd-multi-env.png)

**Result:**

- One base, three overlays — zero duplication of Deployment/Service specs.
- Each overlay overrides only what differs: namespace, image, replicas, resources, configmap values, ingress host, and TLS.
- `kubectl kustomize overlays/<env>` renders the full manifest set for any environment without touching the cluster.
- The existing ArgoCD Application continues to track `apps/devsecops-portfolio/` which now delegates to `overlays/production` — no change to the ArgoCD configuration was required.
- To deploy a new environment, create a new overlay and a new ArgoCD Application pointing at it.

---

### 212. Déployer les trois environnements avec des configurations différentes

**Objective:** Create one ArgoCD `Application` per environment and confirm that each deploys with the correct namespace, image, replica count, and configuration.

---

#### ArgoCD Application manifests

**`k8s/argocd-app-dev.yaml`** — tracks `overlays/dev`

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: devsecops-portfolio-dev
  namespace: argocd
spec:
  source:
    repoURL: https://github.com/Sen-Se1/devsecops-portfolio-gitops.git
    targetRevision: main
    path: overlays/dev
  destination:
    server: https://kubernetes.default.svc
    namespace: portfolio-dev
  syncPolicy:
    automated:
      prune: false
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
      - ServerSideApply=true
```

**`k8s/argocd-app-staging.yaml`** — tracks `overlays/staging`, targets `portfolio-staging`.

The existing `k8s/argocd-app.yaml` (production) targets `apps/devsecops-portfolio/` → `overlays/production` → `devsecops-portfolio`.

#### Apply

```bash
kubectl apply -f k8s/argocd-app-dev.yaml -f k8s/argocd-app-staging.yaml
```

```
application.argoproj.io/devsecops-portfolio-dev     created
application.argoproj.io/devsecops-portfolio-staging created
```

---

#### All three Applications — Synced / Healthy

```bash
kubectl get applications -n argocd -o wide
```

```
NAME                          SYNC STATUS   HEALTH STATUS   REVISION      PROJECT
devsecops-portfolio           Synced        Healthy         89bb1a8...    default
devsecops-portfolio-dev       Synced        Healthy         89bb1a8...    default
devsecops-portfolio-staging   Synced        Healthy         89bb1a8...    default
```

All three Applications track the same gitops commit (`89bb1a8`) but render different manifests through their respective overlays.

---

#### Verification per environment

**dev** — `portfolio-dev`

```bash
kubectl get deployments -n portfolio-dev -o wide
```

```
NAME       READY   IMAGE
api        1/1     sen5e1/devsecops-portfolio-api:latest
frontend   1/1     sen5e1/devsecops-portfolio-frontend:latest
```

```bash
kubectl get configmap api-config -n portfolio-dev -o jsonpath='{.data}'
```

```json
{"API_PORT": "4000", "NODE_ENV": "development"}
```

**staging** — `portfolio-staging`

```bash
kubectl get deployments -n portfolio-staging -o wide
```

```
NAME       READY   IMAGE
api        2/2     sen5e1/devsecops-portfolio-api:8baaab40...
frontend   2/2     sen5e1/devsecops-portfolio-frontend@sha256:6ec5f1...
```

```bash
kubectl get configmap api-config -n portfolio-staging -o jsonpath='{.data}'
```

```json
{"API_PORT": "4000", "NODE_ENV": "production"}
```

**production** — `devsecops-portfolio`

```bash
kubectl get deployments -n devsecops-portfolio api frontend -o wide
```

```
NAME       READY   IMAGE
api        2/2     sen5e1/devsecops-portfolio-api:8baaab40...
frontend   3/3     sen5e1/devsecops-portfolio-frontend@sha256:6ec5f1...
```

---

#### Configuration diff across environments

| | dev | staging | production |
|---|---|---|---|
| Namespace | `portfolio-dev` | `portfolio-staging` | `devsecops-portfolio` |
| ArgoCD Application | `devsecops-portfolio-dev` | `devsecops-portfolio-staging` | `devsecops-portfolio` |
| API replicas | 1 | 2 | 2 |
| Frontend replicas | 1 | 2 | 3 |
| API image | `:latest` | `8baaab40` (SHA tag) | `8baaab40` (SHA tag) |
| `NODE_ENV` | `development` | `production` | `production` |
| Ingress host | `dev.portfolio.local` | `staging.portfolio.local` | `portfolio.local` |
| TLS | no | no | yes (cert-manager) |
| CPU limit | 200m | 500m | 500m |
| Memory limit | 256Mi | 512Mi | 512Mi |
| Secrets | none (ConfigMap only) | copied from production | production secrets |

![212 — three environments Synced/Healthy, deployments and NODE_ENV verified](images/91-argocd-three-envs.png)

**Result:**

- Three independent ArgoCD Applications, one per environment, all `Synced / Healthy` on the same gitops commit.
- Each environment is isolated in its own namespace with its own service discovery, ingress, and resource limits.
- Promoting a change across environments means updating the image tag in the overlay and merging — no manual `kubectl` applies in any environment.
- dev intentionally uses `:latest` for fast image iteration; Kyverno and Gatekeeper `disallow-latest-tag` policies are scoped to exclude `portfolio-dev`.

---

### 213. Promotion GitOps sans reconstruire l'image — DEV → STAGING → PRODUCTION

**Objective:** Promote a validated image tag through environments using only Git commits. The same container binary moves from dev to staging to production — no `docker build`, no `docker push`, no `kubectl` commands.

#### Principle

```
docker build + push  ←  happens once in CI
        ↓
   image tag exists in registry
        ↓
  dev overlay      ← :latest (auto-picks new pushes)
        ↓  git commit (update pinned tag in staging overlay)
  staging overlay  ← 8baaab40  (ArgoCD syncs)
        ↓  git commit (update pinned tag in production overlay)
  production overlay ← 8baaab40  (ArgoCD syncs)
```

No image is rebuilt. The same SHA tag that ran in dev is what goes to production.

---

#### Promotion script — `scripts/promote.sh`

The gitops repo ships a promotion helper at `scripts/promote.sh`:

```bash
./scripts/promote.sh <service> <tag> <from-env> <to-env>

# Examples:
./scripts/promote.sh api 8baaab40... dev     staging
./scripts/promote.sh api 8baaab40... staging production
```

The script: reads the current image, replaces the tag in the target overlay's `kustomization.yaml`, validates the kustomize build, commits with a standard `promote(<env>):` message, and pushes. ArgoCD detects the push and applies the change automatically.

---

#### Before state

| Environment | Namespace | API image |
|---|---|---|
| dev | `portfolio-dev` | `:latest` (auto) |
| staging | `portfolio-staging` | `6e7293d2...` (old) |
| production | `devsecops-portfolio` | `6e7293d2...` (old) |

---

#### Step 1 — dev → staging

```bash
# In devsecops-portfolio-gitops
git commit -m "promote(staging): api dev → staging tag=8baaab40"
git push
# → 0eeca92..af806dd  main -> main
```

ArgoCD detects the push and rolls out the new image on `portfolio-staging`:

```
staging rollout: 6e7293d2 → 8baaab40
```

Validate staging before proceeding:

```bash
curl -sk https://staging.portfolio.local/api/health
# → {"status":"ok","message":"API is running"}  ✓
```

---

#### Step 2 — staging → production

Only after staging is healthy:

```bash
git commit -m "promote(production): api staging → production tag=8baaab40"
git push
# → af806dd..7d1301f  main -> main
```

ArgoCD rolls out the same image on `devsecops-portfolio` (production).

---

#### After state

```bash
kubectl get applications -n argocd -o wide
```

```
NAME                          SYNC    HEALTH    REVISION
devsecops-portfolio           Synced  Healthy   7d1301f...
devsecops-portfolio-dev       Synced  Healthy   7d1301f...
devsecops-portfolio-staging   Synced  Healthy   7d1301f...
```

All three Applications converge on the same gitops commit `7d1301f`.

| Environment | API image | Status |
|---|---|---|
| dev | `:latest` (= `8baaab40` at runtime) | always up to date |
| staging | `8baaab40...` | ✓ promoted from dev |
| production | `8baaab40...` | ✓ promoted from staging |

![213 — GitOps promotion DEV→STAGING→PRODUCTION, no image rebuild](images/92-argocd-promotion.png)

**Result:**

- The same container image (`8baaab40`) moved from dev → staging → production through two `git commit + push` operations.
- No image was rebuilt, no `kubectl` command touched any cluster.
- Each promotion is a git commit with a clear audit trail: who promoted, which tag, from which environment, and when.
- ArgoCD's automated sync applied each change within seconds of the push.
- Rolling back is a `git revert` of the promotion commit — ArgoCD restores the previous state automatically.

---

### 214. Vérifier que la même image signée est utilisée dans les trois environnements

**Objective:** Confirm that the exact same container image digest (not just the same tag) is running in all three environments, and prove it is signed with a known key — so no environment can silently run a different binary.

---

#### Why digest, not tag

A tag like `:latest` or `:8baaab40` is mutable — a registry push can change what it resolves to. A **digest** (`sha256:...`) is content-addressed and immutable: if the digest matches, the binary is byte-for-byte identical.

```
tag  :8baaab40  →  can be re-pushed with different content
digest sha256:d286504c...  →  cryptographically unique, immutable
```

---

#### Step 1 — Generate a cosign key pair

```bash
cd cosign/
cosign generate-key-pair
```

```
Private key written to cosign.key
Public key written to cosign.pub
```

The private key signs; the public key verifies. The public key is committed to the repo so anyone can verify.

---

#### Step 2 — Sign the image digest references

```bash
# Record the canonical digest reference for each image
echo "sen5e1/devsecops-portfolio-api@sha256:d286504cd19ef9499c5de6b02809504f1ed0360533cfd7a2d2e4d1de92483221" \
  > cosign/api-image.txt
echo "sen5e1/devsecops-portfolio-frontend@sha256:6ec5f16675c3b9a3ab43ca87742f82d988fccfbf2a6c0eb52a785d2a1c92864f" \
  > cosign/frontend-image.txt

# Sign both
cosign sign-blob --key cosign/cosign.key --tlog-upload=false \
  --output-signature cosign/api-image.sig  cosign/api-image.txt

cosign sign-blob --key cosign/cosign.key --tlog-upload=false \
  --output-signature cosign/frontend-image.sig  cosign/frontend-image.txt
```

```
Wrote signature to file cosign/api-image.sig
Wrote signature to file cosign/frontend-image.sig
```

---

#### Step 3 — Verify same digest across all three environments

```bash
for ns in portfolio-dev portfolio-staging devsecops-portfolio; do
  kubectl get pod -n $ns -l app=api \
    -o jsonpath='{.items[0].status.containerStatuses[0].imageID}'
done
```

```
── portfolio-dev ──
  ✓ api      sha256:d286504cd19e...
  ✓ frontend sha256:6ec5f16675c3...
── portfolio-staging ──
  ✓ api      sha256:d286504cd19e...
  ✓ frontend sha256:6ec5f16675c3...
── devsecops-portfolio ──
  ✓ api      sha256:d286504cd19e...
  ✓ frontend sha256:6ec5f16675c3...
```

The `imageID` field is set by the container runtime from the **actual pulled manifest digest** — it cannot be faked by the deployment spec.

---

#### Step 4 — Verify signatures

```bash
cosign verify-blob --key cosign/cosign.pub \
  --signature cosign/api-image.sig \
  --insecure-ignore-tlog \
  cosign/api-image.txt
# → Verified OK

cosign verify-blob --key cosign/cosign.pub \
  --signature cosign/frontend-image.sig \
  --insecure-ignore-tlog \
  cosign/frontend-image.txt
# → Verified OK
```

---

#### Summary

| Image | Digest | Envs matching | Signature |
|---|---|---|---|
| `devsecops-portfolio-api` | `sha256:d286504c...` | 3 / 3 | ✓ Valid |
| `devsecops-portfolio-frontend` | `sha256:6ec5f166...` | 3 / 3 | ✓ Valid |

![214 — cosign key pair, sign digests, verify 3/3 environments match](images/93-cosign-digest-verify.png)

**Result:**

- All three environments (`portfolio-dev`, `portfolio-staging`, `devsecops-portfolio`) pull the **same binary** — confirmed by comparing the `imageID` field from each running pod, which the container runtime sets from the actual manifest digest.
- The digests are signed with a cosign ECDSA key pair. `Verified OK` means the signature was produced by the holder of `cosign.key` and the content has not changed since signing.
- In a full CI/CD pipeline, `cosign sign` would run immediately after `docker push` in the build job, and a Kyverno `ImageVerificationPolicy` or Gatekeeper constraint would reject any pod whose image digest lacks a valid signature — preventing unsigned or tampered images from ever reaching the cluster.

---

### 215. Argo CD ApplicationSet — générer les trois applications depuis un seul manifest

**Objective:** Replace the three individual `Application` manifests with a single `ApplicationSet` that uses a List generator to produce one `Application` per environment. Adding or removing an environment becomes a one-line change in the generator list.

---

#### How ApplicationSet works

```
ApplicationSet  (one manifest)
  └── List generator
        ├── element: dev        → renders Application: devsecops-portfolio-dev
        ├── element: staging    → renders Application: devsecops-portfolio-staging
        └── element: production → renders Application: devsecops-portfolio-production
```

The generator substitutes each element's parameters into the template at reconciliation time. The ApplicationSet controller watches the resource and creates, updates, or deletes the generated Applications automatically.

---

#### Manifest — `k8s/argocd-appset.yaml`

```yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: devsecops-portfolio
  namespace: argocd
spec:
  generators:
    - list:
        elements:
          - environment: dev
            namespace:   portfolio-dev
            path:        overlays/dev
            createNS:    "true"

          - environment: staging
            namespace:   portfolio-staging
            path:        overlays/staging
            createNS:    "true"

          - environment: production
            namespace:   devsecops-portfolio
            path:        overlays/production
            createNS:    "false"

  template:
    metadata:
      name: "devsecops-portfolio-{{environment}}"
      namespace: argocd
      labels:
        project:     devsecops-portfolio
        environment: "{{environment}}"
      finalizers:
        - resources-finalizer.argocd.argoproj.io
    spec:
      project: default
      source:
        repoURL:        https://github.com/Sen-Se1/devsecops-portfolio-gitops.git
        targetRevision: main
        path:           "{{path}}"
      destination:
        server:    https://kubernetes.default.svc
        namespace: "{{namespace}}"
      syncPolicy:
        automated:
          prune:    false
          selfHeal: true
        syncOptions:
          - "CreateNamespace={{createNS}}"
          - ServerSideApply=true
      ignoreDifferences:
        - group: apps
          kind:  Deployment
          jsonPointers: [/status]
```

**Parameters substituted per element:**

| `{{environment}}` | `{{namespace}}` | `{{path}}` | `{{createNS}}` |
|---|---|---|---|
| `dev` | `portfolio-dev` | `overlays/dev` | `true` |
| `staging` | `portfolio-staging` | `overlays/staging` | `true` |
| `production` | `devsecops-portfolio` | `overlays/production` | `false` |

---

#### Apply

```bash
# Remove the three individual Application resources
kubectl delete application \
  devsecops-portfolio \
  devsecops-portfolio-dev \
  devsecops-portfolio-staging \
  -n argocd

# Apply the ApplicationSet — generates all three automatically
kubectl apply -f k8s/argocd-appset.yaml
```

```
applicationset.argoproj.io/devsecops-portfolio created
```

---

#### Result — three Applications, one source

```bash
kubectl get applicationset -n argocd
```

```
NAME                  AGE
devsecops-portfolio   46s
```

```bash
kubectl get applications -n argocd -o wide
```

```
NAME                             SYNC    HEALTH    REVISION      PROJECT
devsecops-portfolio-dev          Synced  Healthy   7d1301f...    default
devsecops-portfolio-staging      Synced  Healthy   7d1301f...    default
devsecops-portfolio-production   Synced  Healthy   7d1301f...    default
```

All three Applications share the same gitops revision `7d1301f` and are `Synced / Healthy`.

![215 — ApplicationSet generates three Applications: dev, staging, production](images/94-argocd-appset.png)

**Result:**

- One `ApplicationSet` replaces three `Application` manifests — the diff for adding a fourth environment is a single list element.
- The ApplicationSet controller reconciles continuously: if an element is added, the Application is created; if removed, the Application (and optionally its resources) is deleted.
- All three Applications are `Synced / Healthy` on the same gitops commit, with correct per-environment configurations: dev at 1 replica, staging at 2, production at 2/3.
- `selfHeal: true` and `ServerSideApply` are inherited by all Applications from the shared template — no duplication.

**Comparison with individual Applications:**

| | 3 × Application | 1 × ApplicationSet |
|---|---|---|
| Files to manage | 3 | 1 |
| Add new environment | new file + apply | add one list element |
| Shared sync policy | copy-paste | single template |
| Drift between envs | possible | impossible (same template) |

---

## XLI. Pipeline CI/CD GitOps

### 216. Faire évoluer Jenkins pour piloter le flux GitOps complet

**Objective:** Extend the Jenkins pipeline so one run validates code, secures artifacts, publishes images, then updates the GitOps repository. The cluster is reconciled by ArgoCD from Git (no `kubectl apply` from CI).

**Requested order (implemented in `Jenkinsfile`):**

```text
test frontend
  -> test API
  -> security scans (Gitleaks + Semgrep + npm audit)
  -> build Docker images
  -> scan images (Trivy)
  -> generate SBOM (Syft, SPDX JSON)
  -> sign images (Cosign)
  -> publish images (Docker registry)
  -> update GitOps repo (commit image tag in overlays)
```

**Plugin-first implementation (simple):** the pipeline tries the Jenkins plugin step first (`try/catch`). If the plugin is not installed, it falls back to a shell script.

| Stage | Plugin step (if available) | Fallback |
|---|---|---|
| Checkout | `git` | `git clone` |
| Test reports | `junit` | archive XML |
| Build images | `docker.build` | `docker build` |
| Trivy results in Jenkins UI | not used (no Warnings NG plugin) | archive JSON reports as build artifacts |
| Registry login/push | `docker.withRegistry` + `withCredentials` | `docker login` + `docker push` |
| Cosign / GitOps credentials | `withCredentials` | env/file credentials |
| Gitleaks, Semgrep, npm audit, Syft, Cosign, GitOps commit | no dedicated plugin | `sh` scripts |

**What was added to the pipeline:**

| Stage | Purpose |
|---|---|
| `Test Frontend` | Runs `npm test` (Jest) with JUnit report archived to Jenkins. |
| `Test API` | Boots PostgreSQL via `docker compose`, runs Prisma migrations, runs API Jest tests. |
| `Security Scans` | Parallel Gitleaks secret scan, Semgrep SAST, and npm audit gates (frontend + API). |
| `Build Docker Images` | Builds frontend and API images tagged with the short Git SHA (`${GIT_SHA}`). |
| `Scan Images (Trivy)` | Fails on HIGH/CRITICAL vulnerabilities; JSON reports archived as `trivy-reports/*.json`. |
| `Generate SBOM (Syft)` | Produces SPDX JSON SBOMs for both images (`sbom/*.spdx.json`). |
| `Sign Images (Cosign)` | Resolves immutable image digests and signs them with a Jenkins-provided cosign key (skips safely when credential not configured). |
| `Publish Images` | Pushes `${REGISTRY}/...:${IMAGE_TAG}` images when registry credentials are configured. |
| `Update GitOps Repo` | Clones the gitops repo, bumps image tags in overlays, commits `chore(gitops): promote images to <tag> [ci skip]`, pushes. ArgoCD syncs. |

**Jenkins credentials / configuration (no secrets in the repo):**

- `REGISTRY_CREDENTIALS_ID` — Docker registry username/password credential.
- `COSIGN_KEY_ID` — secret file credential containing the cosign private key (optional `COSIGN_PASSWORD`).
- `GITOPS_CREDENTIALS_ID` — GitHub token/username+password for pushing to the GitOps repo.
- `GITOPS_REPO_URL` / `GITOPS_OVERLAYS` — GitOps repo and overlay paths to update.

The signing/publish/GitOps steps are guarded so the pipeline remains runnable in environments where those credentials are not yet provisioned; the security, test, build, scan, and SBOM stages still execute and gate the build.

**Result:**

- The Jenkinsfile now encodes the full GitOps delivery flow in the requested order.
- Each image is traceable to a Git SHA tag, scanned (Trivy), inventoried (Syft SBOM), and optionally signed (Cosign) before promotion.
- Promotion is Git-based: Jenkins updates the GitOps repo, ArgoCD reconciles the cluster. No direct cluster mutation from CI.
- Evidence artifacts are archived in Jenkins (JUnit, npm audit JSON, Trivy JSON, SBOM SPDX JSON).

**Pipeline complet (capture):**

![216 — Jenkins pipeline GitOps complet : tests, scans, build, SBOM, signature, publication et mise à jour GitOps](images/95-jenkins-gitops-pipeline-1.png)

![216 — Jenkins pipeline GitOps complet : tests, scans, build, SBOM, signature, publication et mise à jour GitOps](images/95-jenkins-gitops-pipeline-2.png)

---

### 217. Vérifier qu'Argo CD détecte la nouvelle version et met à jour l'application dans K3s

**Objective:** confirm that a version pushed to the GitOps repository is picked up by Argo CD and applied automatically to the K3s cluster — without any `kubectl apply` from CI.

**Method (live cluster, read-only checks):**

1. Read the revision currently published in the GitOps repository.
2. Compare it with `status.sync.revision` of each Argo CD Application generated by the ApplicationSet (task 215).
3. Confirm the last deployment was started by `initiatedBy.automated: true` (automatic sync, not a manual sync).
4. Compare the image tag in the K3s Deployment with the value declared in the GitOps overlay.

```bash
# 1. New revision available in Git
cd ~/Desktop/devsecops-portfolio-gitops
git log -1 --format='%h %s'
# 7d1301f promote(production): api staging → production tag=8baaab40

# 2/3. Argo CD sees that exact revision and synced it automatically
kubectl get applications -n argocd
kubectl get application devsecops-portfolio-production -n argocd -o json \
  | python3 -c 'import json,sys; s=json.load(sys.stdin)["status"]; \
      print(s["sync"]["revision"][:7], s["sync"]["status"], s["health"]["status"], \
            s["history"][-1]["initiatedBy"]["automated"])'
# 7d1301f Synced Healthy True

# 4. K3s runs the image declared in overlays/production
kubectl get deploy -n devsecops-portfolio \
  -o custom-columns='NAME:.metadata.name,IMAGE:.spec.template.spec.containers[*].image'
# api        sen5e1/devsecops-portfolio-api:8baaab40cdaf0b1134dd3a33c5e7a11ea56867a3
# frontend   sen5e1/devsecops-portfolio-frontend@sha256:6ec5f166...
```

**Result:**

| Environment | Argo CD app | Synced revision | Auto | K3s image matches GitOps |
|---|---|---|---|---|
| dev | `devsecops-portfolio-dev` | `7d1301f` | ✅ | ✅ (`:latest` overlay) |
| staging | `devsecops-portfolio-staging` | `7d1301f` | ✅ | ✅ (API `8baaab40`, frontend digest) |
| production | `devsecops-portfolio-production` | `7d1301f` | ✅ | ✅ (API `8baaab40`, frontend digest) |

The three Applications are generated from the single ApplicationSet (task 215), point at `overlays/dev`, `overlays/staging` and `overlays/production`, and use `syncPolicy.automated` (`selfHeal: true`, `prune: false`). Their history shows `initiatedBy.automated: true`, which proves the update was detected from Git and applied automatically in K3s. This is the reconciliation half of the Jenkins flow from task 216: CI only commits the new tag to the GitOps repository, Argo CD performs the deployment.

---

### 218. Exécuter les migrations de base de données lors de la livraison (hook Argo CD PreSync)

**Objective:** run `prisma migrate deploy` automatically **before** the API Deployment is updated by Argo CD. The migration is part of the GitOps delivery, not a manual `kubectl` step and not something Jenkins executes against the cluster.

**Choice:** an Argo CD `PreSync` hook Kubernetes `Job` stored in the GitOps repository (task 216 ends with a commit to that repository; Argo CD then reconciles it).

| File | Role |
|---|---|
| `devsecops-portfolio-gitops/overlays/production/db-migrate-job.yaml` | PreSync hook Job (new) |
| `devsecops-portfolio-gitops/overlays/production/kustomization.yaml` | adds the Job as a resource + patches its image to the API image |
| `devsecops-portfolio-gitops/scripts/promote.sh` | also updates the Job image on promotion (tested with a local fake origin) |
| `k8s/network-policy.yaml` (this repo) | allows the Job pod to reach PostgreSQL despite `default-deny-all` |

**Job — key manifest lines:**

```yaml
metadata:
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
spec:
  backoffLimit: 3
  ttlSecondsAfterFinished: 300
  template:
    spec:
      restartPolicy: Never
      serviceAccountName: portfolio-sa
      containers:
        - name: prisma-migrate
          image: sen5e1/devsecops-portfolio-api:<same tag as the API Deployment>
          command: [node, node_modules/prisma/build/index.js, migrate, deploy]
          envFrom:
            - secretRef: {name: postgres-secret}
```

- The Prisma CLI is already inside the API image; `npm`/`npx` are removed from its runner stage, so the CLI is invoked with `node`.
- The Job uses the **same image** as the API Deployment. The Jenkins `sed` rule (`devsecops-portfolio-api:<tag>`) and `promote.sh` both update both values, so a migration can never run against a different API version.
- `BeforeHookCreation` deletes the previous hook on the next sync, so migrations re-run on **every** delivery; `prisma migrate deploy` is idempotent.
- `default-deny-all` in the namespace blocked egress from the Job pod (`P1001`), so two explicit `NetworkPolicy` rules were added for `app: db-migrate` ↔ `app: postgres:5432` (mirroring the existing API rules).

**One-time baseline:** the live `portfolio` database already had tables but no `_prisma_migrations` tracking table, so the first run returned `P3005`. It was baselined once with the same image and secret:

```
node node_modules/prisma/build/index.js migrate resolve --applied 20261027192821_init
# Migration 20261027192821_init marked as applied.
```

**Verification (live K3s):**

```bash
cd ~/Desktop/devsecops-portfolio-gitops
kubectl kustomize overlays/production | grep -A2 'kind: Job'
# kind: Job / name: db-migrate
# argocd.argoproj.io/hook: PreSync

kubectl get job db-migrate -n devsecops-portfolio
# NAME         COMPLETIONS   DURATION   AGE
# db-migrate   1/1           9s         9s

kubectl logs job/db-migrate -n devsecops-portfolio
# 1 migration found in prisma/migrations
# No pending migrations to apply.
```

**Result:** the rendered production overlay contains a `PreSync` hook Job using the exact API image; running it against the live database completed (`1/1`) with `No pending migrations to apply.`. Once these GitOps changes are pushed, Argo CD will create and run this Job automatically before each sync, then roll the new API image.

**Scope:** the hook is attached to the `production` overlay only, because `portfolio-dev` and `portfolio-staging` have no PostgreSQL Service in this cluster. Add the same Job to an overlay once that environment has a reachable database.

> These changes are currently local: nothing was committed or pushed in either repository.

---

## XLIV. Monitoring applicatif

### 219. Installer Prometheus dans le cluster

**Objective:** install a Prometheus server in K3s, scraping the cluster and the node exporter, with resource requests/limits and a non-root security context that satisfy the cluster-wide Kyverno policies.

**Helm repositories:**

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update prometheus-community
```

**Values:** `k8s/prometheus-values.yaml` (small single-node profile):

- `server.retention: 7d`, no PVC (`emptyDir`) — this is a demo cluster;
- `server.resources`: requests `100m`/`256Mi`, limits `500m`/`512Mi`;
- config-reloader also has requests/limits (required by Kyverno);
- `alertmanager` and `pushgateway` disabled;
- `kube-state-metrics` enabled (later needed by the task 221 dashboard for pod count and restarts) with `50m`/`64Mi` → `200m`/`256Mi`;
- `prometheus-node-exporter` kept with `50m`/`64Mi` → `200m`/`128Mi`.

**Install:**

```bash
kubectl create namespace monitoring
helm upgrade --install prometheus prometheus-community/prometheus \
  --version 31.3.1 -n monitoring -f k8s/prometheus-values.yaml --wait
```

```
NAME         NAMESPACE    STATUS    CHART               APP VERSION
prometheus   monitoring   deployed  prometheus-31.3.1   v3.17.0
```

**Verification:**

```bash
kubectl get pods -n monitoring
# prometheus-kube-state-metrics-...        1/1  Running
# prometheus-prometheus-node-exporter-...  1/1  Running
# prometheus-server-...                    2/2  Running  (config-reloader + server)

kubectl port-forward -n monitoring svc/prometheus-server 9090:80
curl -s 'http://127.0.0.1:9090/api/v1/query?query=up' | python3 -m json.tool
# "status": "success", "job": "kubernetes-nodes" ... "value": [..., "1"]
```

Prometheus is reachable in-cluster at `prometheus-server.monitoring.svc.cluster.local:80`.

---

### 220. Installer Grafana et le connecter à Prometheus

**Objective:** install Grafana in the same namespace and provision the Prometheus datasource automatically, so no manual "Add data source" step is needed.

**Helm repository:**

```bash
helm repo add grafana https://grafana.github.io/helm-charts
helm repo update grafana
```

**Values:** `k8s/grafana-values.yaml`:

- `datasources.datasources.yaml` provisions a `Prometheus` datasource (`type: prometheus`, `access: proxy`) pointing at `http://prometheus-server.monitoring.svc.cluster.local:80`, marked `isDefault`, `editable: false`;
- `persistence.enabled: true` (`local-path`, `2Gi`, `ReadWriteOnce`) — Grafana dashboards/datasource state survive pod restarts and Helm upgrades (previously `false`, which caused UI-imported dashboards to be lost on restart; the API dashboard was re-imported from `k8s/grafana-api-dashboard.json` after enabling persistence). `initChownData.enabled: false` — no root init container;
- `testFramework.enabled: false`, resources `100m`/`128Mi` → `300m`/`256Mi`;
- HTTPS ingress on `grafana.portfolio.local` (Traefik, TLS).

**TLS:** `k8s/tls.yaml` now also contains a `Certificate` `grafana-portfolio-tls` issued by the existing `portfolio-ca-issuer` into the `monitoring` namespace (`Ready: True`, secret `grafana-portfolio-tls`).

**Install:**

```bash
helm upgrade --install grafana grafana/grafana \
  --version 10.5.15 -n monitoring -f k8s/grafana-values.yaml --wait
```

```
NAME      NAMESPACE    STATUS    CHART            APP VERSION
grafana   monitoring   deployed  grafana-10.5.15  12.3.1
```

**Verification:**

```bash
# 1. Datasource provisioned from the ConfigMap
kubectl get cm grafana -n monitoring -o jsonpath='{.data.datasources\.yaml}'
# name: Prometheus / type: prometheus / access: proxy
# url: http://prometheus-server.monitoring.svc.cluster.local:80 / isDefault: true

# 2. Grafana API sees it
kubectl port-forward -n monitoring svc/grafana 3000:80
curl -u admin:admin123 http://127.0.0.1:3000/api/datasources
# "name": "Prometheus", "type": "prometheus", "isDefault": true

# 3. Query Prometheus THROUGH Grafana (proves the connection, not just the config)
curl -u admin:admin123 \
  'http://127.0.0.1:3000/api/datasources/proxy/1/api/v1/query?query=up'
# "status": "success", ... "job": "kubernetes-nodes", "value": [..., "1"]

# 4. HTTPS ingress
curl -k --resolve grafana.portfolio.local:443:192.168.122.115 \
  https://grafana.portfolio.local/api/health
# {"database":"ok","version":"12.3.1",...}
```

**Client DNS:** `grafana.portfolio.local` is a lab-only hostname, it is not in public DNS. Add it on the machine running the browser (like the existing `portfolio.local` entry):

```bash
echo "192.168.122.115  grafana.portfolio.local" | sudo tee -a /etc/hosts
getent hosts grafana.portfolio.local
# 192.168.122.115  grafana.portfolio.local
```

Then reopen `https://grafana.portfolio.local` and accept the self-signed certificate issued by `portfolio-local-ca` (the same CA already used for `portfolio.local`). If the browser cached the failed lookup, restart it or clear its DNS cache.

**Result:** both releases are `deployed` in `monitoring`; Prometheus scrapes the K3s node and pods; Grafana is provisioned with a default Prometheus datasource and a successful proxy query returns live `up` samples. Grafana UI: `https://grafana.portfolio.local` (`admin` / `admin123` — demo credentials, change them outside this lab).

**Lighter profile note:** Alertmanager and pushgateway are disabled to keep the single-node cluster small; they can be re-enabled in `k8s/prometheus-values.yaml` without changing the Grafana datasource. `kube-state-metrics` is enabled since task 221 for pod/restart metrics.

---

### 221. Importer un dashboard de vue d'ensemble du cluster

**Objective:** import a Grafana dashboard showing at least CPU, memory, pod count and container restarts, all from the Prometheus datasource provisioned in task 220.

**Dashboard definition:** `k8s/grafana-dashboard.json` — uid `devsecops-cluster-overview`, title **DevSecOps Portfolio - Cluster Overview**, refresh `30s`, range `now-1h`, namespace variable from `label_values(kube_pod_info, namespace)` with "All".

| Panel | Type | Prometheus expression |
| --- | --- | --- |
| CPU busy (%) | stat | `100 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100` |
| Memory used (GiB) | stat | `sum(node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes) / 1024^3` |
| Pods | stat | `count(kube_pod_info{namespace=~"$namespace"})` |
| Restarts (last 1h) | stat | `sum(increase(kube_pod_container_status_restarts_total{namespace=~"$namespace"}[1h]))` |
| CPU busy by node (%) | timeseries | `100 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100` |
| Memory working set by namespace (GiB) | timeseries | `sum by (namespace) (container_memory_working_set_bytes{namespace=~"$namespace",container!=""}) / 1024^3` |

**Import via the Grafana API** (port-forward already running as in task 220):

```bash
python3 - <<'PY'
import json
d = json.load(open('k8s/grafana-dashboard.json'))
json.dump({'dashboard': d, 'overwrite': True,
           'message': 'imported from k8s/grafana-dashboard.json'},
          open('/tmp/dashboard-payload.json', 'w'))
PY
curl -s -u admin:admin123 -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:3000/api/dashboards/db \
  --data-binary @/tmp/dashboard-payload.json | python3 -m json.tool
# {"status":"success","uid":"devsecops-cluster-overview","url":"/d/devsecops-cluster-overview/devsecops-portfolio-cluster-overview",...}
```

The same JSON can also be imported from the Grafana UI: **Dashboards → New → Import → Upload JSON file**. It is stored in the repository so the dashboard is reproducible and versioned.

**Verification:**

```bash
curl -s -u admin:admin123 \
  http://127.0.0.1:3000/api/dashboards/uid/devsecops-cluster-overview | python3 -c \
  "import json,sys; d=json.load(sys.stdin); print(d['dashboard']['title']); print([p['title'] for p in d['dashboard']['panels']])"
# DevSecOps Portfolio - Cluster Overview
# ['CPU busy (%)', 'Memory used (GiB)', 'Pods', 'Restarts (last 1h)', ...]

# Values returned live through the Grafana proxy at capture time
# CPU busy: 22.6 %   |   Memory used: 4.8 GiB   |   Pods: 51   |   Restarts: 0
```

**Dashboard screenshot:** `images/221-grafana-dashboard.png`

![Grafana dashboard — CPU, memory, pods and restarts](images/96-grafana-dashboard.png)

Open it directly at `http://127.0.0.1:3000/d/devsecops-cluster-overview/devsecops-portfolio-cluster-overview` while the port-forward is active, or via the HTTPS ingress at `https://grafana.portfolio.local/d/devsecops-cluster-overview/devsecops-portfolio-cluster-overview` once the `/etc/hosts` entry from task 220 is in place.

---

### 222. Exposer des métriques applicatives dans l'API

**Objective:** add a `GET /api/metrics` route that exposes HTTP request count, errors and latency in Prometheus text exposition format, without adding a dependency to the API image.

**Implementation:**

- `api/src/middleware/metrics.js` — in-memory registry + middleware installed in `api/src/app.js` before the routers. On `res.on("finish")` it records the method, the **route pattern** (not the raw URL, to keep cardinality low), the status code and the duration from `process.hrtime.bigint()`. The scrape endpoint itself is excluded.
- `api/src/routes/metricsRoutes.js` — mounted at `/api/metrics` by `api/src/routes/index.js`, returns `Content-Type: text/plain; version=0.0.4; charset=utf-8`.
- Metrics:
  - `http_requests_total{method,route,status}` — counter;
  - `http_request_errors_total{method,route,status}` — counter, only for `status >= 400`;
  - `http_request_duration_seconds{method,route}` — histogram with buckets `0.005 … 10` + `+Inf`, `_sum` and `_count`.
- `api/tests/metrics.test.js` — covers the three families and confirms that the scrape request is not self-counted.

**Scrape configuration:** the API pod template in the GitOps repo (`base/api-deployment.yaml`, mirrored in `apps/devsecops-portfolio/api-deployment.yaml`) now carries:

```yaml
prometheus.io/scrape: "true"
prometheus.io/path: /api/metrics
prometheus.io/port: "4000"
```

The Prometheus chart job `kubernetes-pods` uses these annotations. `k8s/network-policy.yaml` adds `allow-prometheus-to-api` so the `monitoring` namespace can reach port 4000 despite `default-deny-all`; it was applied to the cluster and the production overlay renders the annotations correctly.

**Verification (locally):**

```bash
cd api
npx jest tests/metrics.test.js --runInBand
# Test Suites: 1 passed, 1 total — Tests: 1 passed, 1 total
```

**Exemple de métrique** returned by `curl http://localhost:4000/api/metrics` after three `GET /api/health` and one unknown route:

```text
# HELP http_requests_total Total number of HTTP requests handled by the API.
# TYPE http_requests_total counter
http_requests_total{method="GET",route="/api/health",status="200"} 3
http_requests_total{method="GET",route="unmatched",status="404"} 1
# HELP http_request_errors_total Total number of HTTP requests with a 4xx or 5xx status.
# TYPE http_request_errors_total counter
http_request_errors_total{method="GET",route="unmatched",status="404"} 1
# HELP http_request_duration_seconds HTTP request latency in seconds.
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.01",method="GET",route="/api/health"} 3
http_request_duration_seconds_bucket{le="+Inf",method="GET",route="/api/health"} 3
http_request_duration_seconds_sum{method="GET",route="/api/health"} 0.005048
http_request_duration_seconds_count{method="GET",route="/api/health"} 3
```

In Prometheus/Grafana the useful queries are `rate(http_requests_total[5m])`, `rate(http_request_errors_total[5m])` and `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`.

**Deployment note:** the counters live in the API process, so they reset on restart and are per-replica (Prometheus scrapes each pod separately). A new API image must be built/pushed and the GitOps annotation change committed/pushed before the live cluster starts scraping this route; neither action was performed as part of this task.

---

### 223. Configurer Prometheus pour récupérer les métriques de l'API

**Objective:** Configure **Prometheus** (`prometheus-31.3.1` in `monitoring`) with a dedicated 15s scrape job for the Express API pods (`GET /api/metrics` on port `4000`) and keep the local deployment manifests synchronized with the `prometheus.io/*` annotations.

**Configuration:**

- [`base/api-deployment.yaml`](base/api-deployment.yaml) & [`k8s/api-deployment.yaml`](k8s/api-deployment.yaml): pod templates carry `prometheus.io/scrape: "true"`, `prometheus.io/path: /api/metrics`, and `prometheus.io/port: "4000"`.
- [`k8s/prometheus-values.yaml`](k8s/prometheus-values.yaml):
  - Set `server.global.scrape_interval: 15s` and `evaluation_interval: 15s` for faster metric visibility and Pod lifecycle tracking.
  - Added `extraScrapeConfigs` job `devsecops-portfolio-api` (`metrics_path: /api/metrics`, `scrape_interval: 15s`) discovering `app=api` pods across `devsecops-portfolio`, `portfolio-dev`, and `portfolio-staging` on port `4000`.

**Apply & Verification:**

```bash
helm upgrade --install prometheus prometheus-community/prometheus \
  --version 31.3.1 -n monitoring -f k8s/prometheus-values.yaml --wait

# Verify active devsecops-portfolio-api targets in Prometheus
kubectl exec -n monitoring deploy/prometheus-server -c prometheus-server -- \
  wget -qO- 'http://127.0.0.1:9090/api/v1/targets?state=active'
```

**Result:**

- All 5 API targets (`devsecops-portfolio` x2, `portfolio-staging` x2, `portfolio-dev` x1) report `health: up` under `job="devsecops-portfolio-api"` scraping `http://<pod-ip>:4000/api/metrics`.
- Prometheus stores `http_requests_total`, `http_request_errors_total`, and `http_request_duration_seconds_bucket` / `_sum` / `_count` per Pod and route.

---

### 224. Afficher dans Grafana les requêtes HTTP, le taux d'erreurs et la latence de l'API

**Objective:** Build and import a Grafana dashboard visualizing **HTTP request rate**, **HTTP error rate (4xx/5xx)**, **API latency quantiles (`p50`, `p95`, `p99`)**, and **per-Pod traffic distribution**.

**Dashboard definition:** [`k8s/grafana-api-dashboard.json`](k8s/grafana-api-dashboard.json) (`uid: devsecops-api-monitoring`, title **DevSecOps Portfolio - API Monitoring**, refresh `10s`).

| Panel | Type | PromQL Expression (`job="devsecops-portfolio-api"`) |
| :--- | :--- | :--- |
| **HTTP Request Rate (req/s)** | `stat` | `sum(rate(http_requests_total{job="devsecops-portfolio-api",namespace=~"$namespace"}[1m]))` |
| **Error Rate (%)** | `stat` | `((sum(rate(http_request_errors_total{...}[1m])) or vector(0)) / clamp_min(sum(rate(http_requests_total{...}[1m])), 1e-9)) * 100` |
| **Latency p95 (ms)** | `stat` | `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{...}[1m]))) * 1000` |
| **Ready API Pods** | `stat` | `sum(kube_pod_status_ready{condition="true",namespace=~"$namespace",pod=~"api-.*"})` |
| **HTTP Requests by Route & Status (req/s)** | `timeseries` | `sum by (route, status) (rate(http_requests_total{...}[1m]))` |
| **HTTP Error Rate (% 4xx/5xx)** | `timeseries` | Error rate `%` total and per `(route, status)` |
| **API Latency Quantiles (ms)** | `timeseries` | `p50`, `p95`, and `p99` from `http_request_duration_seconds_bucket` |
| **HTTP Requests by API Pod (req/s)** | `timeseries` | `sum by (pod) (rate(http_requests_total{...}[1m]))` |

**Import via Grafana API & Mixed Traffic Verification:**

```bash
python3 - <<'PY'
import json
d = json.load(open('k8s/grafana-api-dashboard.json'))
json.dump({'dashboard': d, 'overwrite': True,
           'message': 'imported from k8s/grafana-api-dashboard.json'},
          open('/tmp/api-dashboard-payload.json', 'w'))
PY
curl -k -u admin:admin123 --resolve grafana.portfolio.local:443:192.168.122.115 \
  -H 'Content-Type: application/json' -X POST https://grafana.portfolio.local/api/dashboards/db \
  --data-binary @/tmp/api-dashboard-payload.json
```

![Grafana API Monitoring Dashboard — HTTP requests, error rate, and latency](images/97-grafana-api-dashboard.png)

**Result:** After generating mixed `200` (`/api/health`, `/api/projects`, `/api/skills`, `/api/profile`) and `404` traffic (`200=552, 404=35`) against `https://portfolio.local`, Grafana displays `7.20 req/s`, `4.32%` error rate, `4.75 ms` p95 latency, and `2` Ready API Pods balanced evenly across `api-64896cd7c6-84mkq` and `api-64896cd7c6-z6zdb`.

**Post-reboot stabilization:** after the VM was rebooted with more RAM, Prometheus initially entered `CrashLoopBackOff` (`exit 137`) while replaying its WAL with the old `512Mi` limit. `k8s/prometheus-values.yaml` was updated to `memory: 1Gi` and the release upgraded:

```bash
helm upgrade prometheus prometheus-community/prometheus -n monitoring \
  -f k8s/prometheus-values.yaml --version 31.3.1 --wait --timeout 5m
```

Prometheus returned to `2/2 Running`, and a fresh check showed all 5 API targets `up`, `5.84 req/s`, `0%` errors, and `4.77 ms` p95.

---

### 225. Supprimer manuellement un Pod API et observer sa recréation et son impact dans le monitoring

**Objective:** Manually delete one running API Pod in `devsecops-portfolio` under continuous HTTP load, verify Kubernetes ReplicaSet self-healing, and observe the impact on Prometheus targets and Grafana graphs.

#### 1. Executed Command & Pod Lifecycle

```bash
kubectl get pods -n devsecops-portfolio -l app=api -o wide
kubectl delete pod -n devsecops-portfolio api-64896cd7c6-84mkq
kubectl get pods -n devsecops-portfolio -l app=api -w
```

Observed transition while streaming continuous HTTPS requests to `https://portfolio.local`:

```text
16:17:43  pod "api-64896cd7c6-84mkq" deleted from devsecops-portfolio namespace
16:17:45  api-64896cd7c6-84mkq (Terminating) | api-64896cd7c6-rhlfv (0/1 ContainerCreating, 2s) | api-64896cd7c6-z6zdb (1/1 Running)
16:18:01  api-64896cd7c6-rhlfv reached 1/1 Running (18s after creation)
16:18:45  api-64896cd7c6-rhlfv (10.42.0.128) & api-64896cd7c6-z6zdb (10.42.0.126) both 1/1 Running
```

#### 2. Impact Observed in Prometheus & Grafana

![Grafana monitoring impact after deleting api-64896cd7c6-84mkq and recreating api-64896cd7c6-rhlfv](images/98-grafana-pod-recreation.png)

- **Zero downtime (`843/843` HTTP `200`, `0` errors):** Because the Deployment runs `replicas: 2`, the surviving pod `api-64896cd7c6-z6zdb` absorbed 100% of incoming traffic (peaking at ~8–9 req/s in **HTTP Requests by API Pod**) while the replacement pod started, keeping **Error Rate (%)** at `0.00%` and **Latency p95** steady at `4.75 ms`.
- **Self-healing & Pod swap visible in charts:** **Ready API Pods** dipped `2 -> 1 -> 2` in the sparkline during replacement. In **HTTP Requests by API Pod (req/s)**, `api-64896cd7c6-84mkq` disappeared upon termination while `api-64896cd7c6-rhlfv` was automatically discovered by Prometheus (`up` at `http://10.42.0.128:4000/api/metrics`) and took half of the traffic (`2.378 req/s` vs `2.797 req/s` on `api-64896cd7c6-z6zdb`).
- **Process counter reset:** As documented in task 222, `api-64896cd7c6-rhlfv` started with fresh in-memory counters from `0`, handled cleanly by Prometheus `rate()` without producing negative counter-reset spikes.

---

## XLV.  OpenTelemetry et traces distribuées

### 226. Instrumentez l'API Express avec OpenTelemetry

**Objective:** produce distributed traces for the Express API and export them through the in-cluster OTel Collector to Jaeger.

**Implementation:**

- `api/src/tracing.js` starts the OTel `NodeSDK` with `getNodeAutoInstrumentations()` (HTTP, Express, DNS, Prisma, etc.), a resource (`service.name`, `service.version`, `deployment.environment`), and an OTLP/HTTP exporter.
- `api/Dockerfile` starts the service with `CMD ["node", "--require", "./src/tracing.js", "src/server.js"]` so instrumentation is installed before Express is loaded. The `./` prefix is required: `node --require src/tracing.js` fails with `MODULE_NOT_FOUND`.
- Runtime configuration is injected by the GitOps overlays (`overlays/production/kustomization.yaml`, `overlays/staging/kustomization.yaml`):
  ```yaml
  OTEL_SERVICE_NAME=devsecops-portfolio-api
  OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector.observability.svc.cluster.local:4318
  OTEL_TRACES_SAMPLER=always_on
  ```
- Dependencies added to `api/package.json`: `@opentelemetry/sdk-node`, `@opentelemetry/exporter-trace-otlp-http`, `@opentelemetry/auto-instrumentations-node`, `@opentelemetry/resources`, `@opentelemetry/semantic-conventions`.
- The collector pipeline is defined in `k8s/otel-stack.yaml`: OTLP/HTTP `:4318` → `memory_limiter` + `batch` → Jaeger OTLP/gRPC `:4317` (with a `debug` exporter for troubleshooting).

**Verification:**

```bash
# Confirm the image actually starts the preload (broken builds omit the ./ prefix).
# Pull first: the K3s nodes may have the image cached, but the workstation/VM does not.
docker pull sen5e1/devsecops-portfolio-api:7cccb21964ba26662ee4ef1b6819bcabf491e697
docker image inspect sen5e1/devsecops-portfolio-api:7cccb21964ba26662ee4ef1b6819bcabf491e697 \
  --format '{{json .Config.Cmd}}'
# ["node","--require","./src/tracing.js","src/server.js"]

# After the GitOps pin is synced:
kubectl -n devsecops-portfolio logs deploy/api | grep tracing
# [tracing] OpenTelemetry started — service=devsecops-portfolio-api exporter=http://otel-collector.observability.svc.cluster.local:4318

kubectl -n observability port-forward svc/jaeger 16686:16686
# Jaeger UI → Service: devsecops-portfolio-api
```

During verification the GitOps overlays still pinned `96d11c8…`, whose image CMD is `node --require src/tracing.js`; that build starts the API but **does not** load tracing, and Jaeger returned no traces for `devsecops-portfolio-api`. The corrected image `7cccb219…` exists on Docker Hub with the `./src/tracing.js` CMD, and a dev pod was observed running that preload. However, `overlays/dev` intentionally has no `OTEL_EXPORTER_OTLP_ENDPOINT`, so those spans are sent to `localhost:4318` and do not reach Jaeger. The local GitOps image pins (base, apps, production, staging and the `db-migrate` Job) were therefore updated to `7cccb219…`; these changes still need to be committed/pushed and synced by Argo CD before the API service appears in Jaeger.

---

### 227. Instrumentez le frontend Next.js avec OpenTelemetry

**Objective:** instrument the Next.js frontend automatically and correlate frontend traces with the API in the same Jaeger backend.

**Implementation:**

- `instrumentation.js` exports `register()` and calls `@vercel/otel`'s `registerOTel()` only in the Node.js runtime. The exporter is `otlp`, so `OTEL_EXPORTER_OTLP_ENDPOINT` controls the destination.
- `next.config.ts` needs no experimental flag: Next.js 16 loads `instrumentation.js` automatically (`instrumentationHook` was removed in Next.js 15+).
- Dependencies added to the root `package.json`: `@vercel/otel`, `@opentelemetry/api`, `@opentelemetry/api-logs`, `@opentelemetry/instrumentation`, `@opentelemetry/sdk-logs`.
- Runtime configuration from the production/staging overlays:
  ```yaml
  OTEL_SERVICE_NAME=devsecops-portfolio-frontend
  OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector.observability.svc.cluster.local:4318
  NEXT_OTEL_VERBOSE=1
  ```

**Verification:**

A temporary Grafana `jaeger` datasource (`http://jaeger.observability.svc.cluster.local:16686`) was created through the Grafana API, then removed after the check:

```bash
curl -k -u admin:admin123 --resolve grafana.portfolio.local:443:192.168.122.115 \
  -H 'Content-Type: application/json' -X POST https://grafana.portfolio.local/api/datasources \
  --data '{"name":"temp-jaeger-verify","type":"jaeger","url":"http://jaeger.observability.svc.cluster.local:16686","access":"proxy","isDefault":false}'
# GET /api/datasources/proxy/uid/<uid>/api/services
# DELETE /api/datasources/uid/<uid>
```

Jaeger returned:

```json
{"data":["devsecops-portfolio-frontend"],"total":1,"limit":0,"offset":0,"errors":null}
```

Sampled traces contained frontend spans such as `LoadComponents.loadComponents`, confirming that instrumentation.js, the OTel Collector, and Jaeger are connected end-to-end. The instrumentation source needed no further change; the GitOps base/apps frontend pins were moved to the corrected `7cccb219…` tag together with the API fix, and Argo CD must sync them for the new image to become active.

---

### 228. Ajoutez un correlation ID transmis du frontend Next.js à l'API Express et présent dans les logs

**Objective:** attach one `X-Correlation-ID` value to every frontend → API call so a request can be followed from the Next.js application into Express logs and error logs.

**Frontend (`lib/api.ts`):**

- `createCorrelationId()` generates a fresh ID per request using Web Crypto `randomUUID()` (with a `getRandomValues()`/random fallback for older test environments).
- `withCorrelationId()` adds `X-Correlation-ID` to both the generic `apiRequest()` GET helper and the `submitContact()` POST helper.
- API failures include the ID in the thrown error message, e.g. `API request failed: /api/projects (500) correlationId=<id>`, so browser/server errors can be matched to the API log line.

**API:**

- `api/src/middleware/correlation.js` is mounted before metrics/routes in `api/src/app.js`.
- It accepts only safe values (`^[A-Za-z0-9._:-]{1,128}$`); missing or unsafe values are replaced with a generated UUID.
- It sets `req.correlationId` / `res.locals.correlationId`, echoes the validated ID in the response `X-Correlation-ID` header, and logs a structured JSON line on `res.on("finish")`:
  ```json
  {"level":"info","msg":"request completed","correlationId":"frontend-228","method":"GET","route":"/api/health","status":200,"durationMs":2.31}
  ```
- `api/src/middleware/errorHandler.js` prefixes 5xx logs with `[correlationId=<id>]`, and `api/src/controllers/contactController.js` does the same for contact persistence/Floci failures. Those calls use literal format strings (`"[correlationId=%s] …"`) with the ID as a separate argument, so request-controlled data cannot forge the log message (`semgrep` `unsafe-formatstring` stays clean).
- CORS now explicitly allows `Content-Type` and `X-Correlation-ID`.

**Verification:**

```bash
# API middleware tests (valid, generated, unsafe, and 404 cases)
cd api && npx jest tests/correlation.test.js --runInBand
# 4 passed, 4 total

# Frontend propagation tests (GET, POST, and error message)
cd .. && npx jest __tests__/correlation.test.js --runInBand
# 3 passed, 3 total

# After the new image is deployed (-k for the local self-signed ingress cert):
curl -k -i -H 'X-Correlation-ID: frontend-228' https://portfolio.local/api/health
# HTTP/2 200
# x-correlation-id: frontend-228

# Check both API pods (kubectl logs deploy/api only picks one pod):
kubectl -n devsecops-portfolio logs -l app=api --prefix | grep frontend-228
# [pod/api-...] {"level":"info","msg":"request completed","correlationId":"frontend-228",...}
```

**Cache Components build fix:** the first CI image build failed during `next build`:

```text
Error: Route "/": Next.js encountered the unstable value `crypto.randomUUID()` while prerendering.
    at c (lib/api.ts:12:22) → d (lib/api.ts:60:25) → i (components/Skills.tsx:4:28)
```

With `cacheComponents: true`, synchronous unstable reads such as `crypto.randomUUID()`, `Date.now()` and `Math.random()` are rejected in the static shell. `lib/api.ts` now calls `await io()` from `next/cache` immediately before generating the ID in both `apiRequest()` and `submitContact()`. `io()` suspends during prerendering, so the ID is computed at request time inside the existing `<Suspense>` boundaries (`app/page.tsx`, `app/projects/page.tsx`, `app/projects/[project-name]/page.tsx`), and resolves immediately during real requests, in cache scopes and in the browser. The frontend unit test mocks `next/cache` so the correlation logic still runs in jsdom.

```bash
npm run build
# ✓ Compiled successfully in 1634ms
# ✓ Generating static pages using 7 workers (6/6)
#   ◐ /   ◐ /projects   ◐ /projects/[project-name]   (Partial Prerender)
```

No image was built or pushed locally as part of this task; CI builds the image from these sources.

---

### 229. Installez Grafana Tempo pour collecter les traces distribuées

**Objective:** add Grafana Tempo as a tracing backend so spans emitted by the Next.js frontend and the Express API are collected, retained and searchable from Grafana. Jaeger stays in place; the OTel Collector now fans traces out to both backends.

**Helm install (`observability` namespace):**

```bash
helm upgrade --install tempo grafana/tempo --version 1.24.4 \
  -n observability -f k8s/tempo-values.yaml --wait --timeout 5m
# NAME: tempo, STATUS: deployed, REVISION: 1
```

`k8s/tempo-values.yaml` uses single-binary mode with:

- OTLP gRPC `:4317` / HTTP `:4318` (chart defaults).
- Local block storage on the existing `local-path` StorageClass, 5 GiB PVC, `retention: 24h`.
- `memBallastSizeMbs: 128` — the chart default of 1024 MB would exhaust the container limit on this single node.
- Requests `100m` / `256Mi`, limits `500m` / `768Mi`.

The chart prints a deprecation warning for this single-binary chart; the release is healthy. A distributed chart can be adopted if trace volume grows.

**Collector fan-out (`k8s/otel-stack.yaml`):**

```yaml
exporters:
  otlp/jaeger:
    endpoint: jaeger:4317
    tls: { insecure: true }
  otlp/tempo:
    endpoint: tempo:4317
    tls: { insecure: true }
  debug:
    verbosity: basic

service:
  pipelines:
    traces:
      exporters: [otlp/jaeger, otlp/tempo, debug]
```

Applied with `kubectl apply -f k8s/otel-stack.yaml` followed by `kubectl rollout restart deploy/otel-collector -n observability`.

**Grafana datasource (`k8s/grafana-values.yaml`):**

```yaml
- name: Tempo
  type: tempo
  uid: tempo
  access: proxy
  url: http://tempo.observability.svc.cluster.local:3200
  isDefault: false
```

`helm upgrade grafana grafana/grafana --version 10.5.15 -n monitoring -f k8s/grafana-values.yaml --wait` completed at revision 2. Prometheus remains the default datasource with its original UID `PBFA97CFB590B2093`, so existing dashboards were not broken.

**Verification:**

```bash
kubectl -n observability get pods -l app.kubernetes.io/name=tempo
# NAME      READY   STATUS    RESTARTS   AGE
# tempo-0   1/1     Running   0          4m28s

kubectl -n observability get pvc storage-tempo-0
# NAME              STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
# storage-tempo-0   Bound    pvc-cc74ae8e-2250-4e72-bbb2-c1d44a626d96   5Gi        RWO            local-path     <unset>                 5m22s

# Generate fresh traffic (use -k for the self-signed ingress cert):
for i in $(seq 1 12); do
  curl -sk --connect-timeout 3 --max-time 8 \
    "https://portfolio.local/api/$([ $((i%3)) -eq 0 ] && echo skills || echo health)" \
    -o /dev/null
done

# Search through the Grafana Tempo datasource (uid=tempo):
curl -sk -u admin:admin123 \
  'https://grafana.portfolio.local/api/datasources/proxy/uid/tempo/api/search?service.name=devsecops-portfolio-api&limit=3' \
  | jq '.traces | length'
# 3   (rootTraceName: "GET /api/health")

curl -sk -u admin:admin123 \
  'https://grafana.portfolio.local/api/datasources/proxy/uid/tempo/api/search?service.name=devsecops-portfolio-frontend&limit=3' \
  | jq '.traces | length'
# 3   (rootTraceName: "NextServer.getRequestHandler")
```

Tempo also returns the full trace by ID (`GET /api/traces/<traceID>`) with `service.name=devsecops-portfolio-api`, and the OTel Collector logs show no export errors. No screenshot was requested and no image was built or pushed locally for this task.

---

### 230. Visualiser dans Grafana une requête complète : Next.js -> Express -> PostgreSQL / Floci

**Objective:** capture one end-to-end distributed trace in Grafana Tempo that shows the frontend (`devsecops-portfolio-frontend`) calling the API (`devsecops-portfolio-api`) and the API performing its PostgreSQL persistence work and Floci SQS publish.

**Trace used (Tempo TraceID):** `5a6e76a30ebf6d2237b310c6cf879ded` (TraceQL query by trace ID in Grafana Explore, datasource `Tempo` / `uid: tempo`).

**Get a new Trace ID (for testing):**

```bash
# Generate traffic, then list recent API traces (Tempo datasource proxy, uid=tempo)
curl -sk https://portfolio.local/api/health -o /dev/null
curl -sk -u admin:admin123 \
  'https://grafana.portfolio.local/api/datasources/proxy/uid/tempo/api/search?service.name=devsecops-portfolio-api&limit=5' \
  | python3 -m json.tool
# -> copy traces[].traceID (and check rootTraceName/startTimeUnixNano)

# Full chain (Next.js -> Express -> PostgreSQL/Floci) uses POST /api/contact:
curl -sk -X POST https://portfolio.local/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Trace Test","email":"trace@test.local","message":"tempo test"}'
# then search for rootTraceName "POST /api/contact"

# In Grafana: Explore -> Tempo -> Query type TraceID (paste ID) or Search/TraceQL:
# { resource.service.name = "devsecops-portfolio-api" && span:name = "POST /api/contact" }
```

Use `service.name=...` in Tempo search (not `service=`).

**How the trace was produced:**

1. Fixed the production egress gap that prevented OTLP export: the production `default-deny-all` NetworkPolicy had no egress rule to the `observability` namespace, so API/frontend spans never reached the collector (confirmed with a failing `fetch` to `http://otel-collector.observability.svc.cluster.local:4318/v1/traces` from production pods, then HTTP `200` after the fix). Added `allow-api-to-otel-collector` and `allow-frontend-to-otel-collector` in `k8s/network-policy.yaml` (egress to `observability` on `4318/TCP`) and applied the manifest.
2. Opened a frontend page to obtain a real `NextServer.getRequestHandler` root span/trace context.
3. Sent a contact request through the ingress with that trace context so the API work joined the same trace:

```bash
curl -sk -X POST https://portfolio.local/api/contact \
  -H 'Content-Type: application/json' \
  -H 'X-Correlation-ID: trace230-prod' \
  -H 'traceparent: 00-5a6e76a30ebf6d2237b310c6cf879ded-ce36d128c5f07038-01' \
  -d '{"name":"Tempo Trace 230","email":"trace230@example.com","message":"Full chain Next.js to Express to PostgreSQL and Floci"}'
# HTTP 201, {"success":true,...,"floci":{"enabled":true,...,"sqs":{"sent":true,...}}}
```

**What the trace shows in Grafana:**

- `devsecops-portfolio-frontend` — root `NextServer.getRequestHandler` and page render spans, including `fetch GET http://api.portfolio-staging.svc.cluster.local:4000/api/projects|skills`.
- `devsecops-portfolio-api` — `POST /api/contact` (server span, `http.route=/api/contact`, `http.response.status_code=201`) with Express middleware/router/handler spans.
- PostgreSQL persistence — the contact is created through Prisma in `contactController.js` (`prisma.contactMessage.create()`), recorded by the API contact flow (the request returned the created contact with `id: "4"`). Prisma span emission was not visible as a separate `db.*` span in this trace; the DB work is evidenced by the successful `POST /api/contact` 201 and the persisted contact record.
- Floci SQS — `contact-notifications send` (`rpc.system=aws-api`, `rpc.method=SendMessage`, `messaging.system=aws_sqs`, `messaging.destination.name=contact-notifications`, `http.response.status_code=200`) plus HTTP `POST` to `floci.floci.svc.cluster.local:4566` and `tcp.connect`.

**Screenshot:** `images/99-grafana-trace-nextjs-express-floci.jpeg`

![Grafana Tempo trace — Next.js to Express to PostgreSQL/Floci contact flow](images/99-grafana-trace-nextjs-express-floci.jpeg)

No image was built or pushed locally for this task.

---

### 231. Installez Loki

**Objective:** centralize logs by installing Grafana Loki as the log aggregation backend in the `observability` namespace (alongside Jaeger, the OTel Collector and Tempo).

**Helm install:**

```bash
helm upgrade --install loki grafana/loki --version 6.55.0 \
  -n observability -f k8s/loki-values.yaml --wait --timeout 5m
# NAME: loki, STATUS: deployed, REVISION: 1, APP VERSION: 3.6.7
```

`k8s/loki-values.yaml` (single-binary, sized for the single-node homelab):

- `deploymentMode: SingleBinary`, `singleBinary.replicas: 1` (`loki-0` runs `loki` + `loki-sc-rules` = `2/2 Running`).
- `loki.auth_enabled: false` (internal cluster use), filesystem storage, TSDB schema (`v13`, 24h index period).
- Retention/compactor: `limits_config.retention_period: 168h` (7 days), `compactor.retention_enabled: true` with `delete_request_store: filesystem`.
- Persistence: `5Gi` PVC on `local-path` (`storage-loki-0` Bound).
- Resources: requests `100m/256Mi`, limits `500m/768Mi`.
- Disabled for this small install: `minio`, `chunksCache`, `resultsCache`, gateway, canary, test pods, monitoring rules/ServiceMonitor/self-monitoring; scalable targets (`read`/`write`/`backend`) set to `0`.

**Verification:**

```bash
kubectl --request-timeout=30s get pods -n observability -l app.kubernetes.io/name=loki -o wide
# NAME     READY   STATUS    RESTARTS   AGE   IP           NODE     NOMINATED NODE   READINESS GATES
# loki-0   2/2     Running   0          13h   10.42.0.31   ubuntu   <none>           <none>

kubectl --request-timeout=20s get svc,pvc -n observability | grep loki
# service/loki              ClusterIP   10.43.46.193    <none>        3100/TCP,9095/TCP                                                                                         13h
# service/loki-headless     ClusterIP   None            <none>        3100/TCP                                                                                                  13h
# service/loki-memberlist   ClusterIP   None            <none>        7946/TCP                                                                                                  13h
# persistentvolumeclaim/storage-loki-0    Bound    pvc-6f8647a0-9018-4a08-bb3b-1f540d2d8185   5Gi        RWO            local-path     <unset>                 13h

kubectl --request-timeout=20s -n observability port-forward svc/loki 13100:3100 >/tmp/opencode-loki-pf.log 2>&1 & PF=$!
sleep 4; curl -s http://127.0.0.1:13100/ready; kill $PF
# ready
```

**Grafana datasource:** added `Loki` (`uid: loki`, `http://loki.observability.svc.cluster.local:3100`) to `k8s/grafana-values.yaml` and applied (`helm upgrade grafana ... --reuse-values` not used; full values file reapplied). Grafana health check reports `Data source successfully connected.` (`/api/datasources/uid/loki/health` → `OK`). The existing API dashboard was re-confirmed present after the Grafana rollout.

**Notes:** Loki is exposed only as an in-cluster `ClusterIP` (no ingress). Log shipping (Promtail/Alloy/OTel logs) is not configured in this task; Loki is installed and ready to receive pushed logs at `http://loki.observability.svc.cluster.local:3100/loki/api/v1/push`.

---

### 232. Centralisez les logs du frontend et de l'API

**Objective:** ship frontend and API pod logs to Loki so they can be queried centrally in Grafana (LogQL) instead of per-pod `kubectl logs`.

**Log shipper (Promtail DaemonSet, `observability`):**

```bash
helm upgrade --install promtail grafana/promtail --version 6.17.1 \
  -n observability -f k8s/promtail-values.yaml --wait --timeout 5m
# NAME: promtail, STATUS: deployed, REVISION: 1, app 3.5.1 (chart deprecated upstream but functional)
```

`k8s/promtail-values.yaml`:

- Pushes to `http://loki.observability.svc.cluster.local:3100/loki/api/v1/push`.
- `kubernetes_sd_configs` (`role: pod`) + `cri` pipeline stage.
- Relabel keeps only the requested scope: namespaces `devsecops-portfolio|portfolio-staging|portfolio-dev` and pod label `app=frontend|api`.
- Labels promoted to Loki: `namespace`, `pod`, `container`, `app` (+ other pod labels). Runs as a DaemonSet with toleration `Exists`.

**Node prerequisite (inotify):** Promtail initially crashed (`failed to make file target manager: too many open files`) because the node had low inotify limits (`fs.inotify.max_user_instances=128`, `fs.inotify.max_user_watches=68181`). Fixed **on the k3s node** (`ubuntu`, where the Promtail DaemonSet runs) and persisted:

```bash
# Run on the k3s NODE (ubuntu), not on your workstation/laptop
sudo sysctl -w fs.inotify.max_user_instances=512 fs.inotify.max_user_watches=524288
# persisted in /etc/sysctl.conf
```

> Running this on your laptop only changes the laptop's kernel (and is not persisted there unless you add it to `/etc/sysctl.conf`); it does **not** affect the k3s node and will **not** fix Promtail. Promtail/Loki `kubectl`/`curl` verification commands should be run from a machine with cluster access (or with `kubectl -n observability port-forward svc/loki 3100:3100`).

After that the DaemonSet pod recovered (`promtail-gmv96 1/1 Running`) and started tailing frontend/API pod logs.

**Verification (Loki labels + LogQL queries):**

```bash
kubectl --request-timeout=30s get pods -n observability -l app.kubernetes.io/name=promtail -o wide
# NAME             READY   STATUS    RESTARTS        AGE    IP           NODE     NOMINATED NODE   READINESS GATES
# promtail-gmv96   1/1     Running   3 (8m27s ago)   9m1s   10.42.0.43   ubuntu   <none>           <none>

# Loki is ClusterIP-only: port-forward first (run from a machine with kubectl access).
# Terminal 1:
kubectl -n observability port-forward svc/loki 3100:3100

# Terminal 2 (while the port-forward is running):
# Loki labels
curl -sG http://127.0.0.1:3100/loki/api/v1/label/app/values
# {"status":"success","data":["api","frontend"]}

curl -sG http://127.0.0.1:3100/loki/api/v1/label/namespace/values
# {"status":"success","data":["devsecops-portfolio","portfolio-dev","portfolio-staging"]}

# Centralized API logs (JSON access logs, correlationId present)
curl -sG http://127.0.0.1:3100/loki/api/v1/query_range \
  --data-urlencode 'query={app="api",namespace="devsecops-portfolio"}' --data-urlencode 'limit=2'
# {"level":"info","msg":"request completed","correlationId":"...","method":"GET","route":"/api/health","status":200,...}

# Centralized frontend logs (new pod startup log after a controlled frontend pod restart)
curl -sG http://127.0.0.1:3100/loki/api/v1/query_range \
  --data-urlencode 'query={app="frontend",namespace="devsecops-portfolio"}' --data-urlencode 'limit=3'
# "▲ Next.js 16.1.6" / "- Local: http://localhost:3000" / "✓ Ready in ..."
```

> Note: `curl http://127.0.0.1:3100/...` on the node/host without the port-forward returns nothing (no local listener). From inside the cluster you can also target `http://loki.observability.svc.cluster.local:3100`.

Grafana can query the same logs via the `Loki` datasource (`uid: loki`) with LogQL, e.g. `{app="api", namespace="devsecops-portfolio"}` or `{app="frontend"}`. No screenshot was requested and no image was built or pushed locally for this task.

### 233. Correlate Metrics, Logs, and Traces for the Same Incident (Grafana + Prometheus + Loki + Tempo)

**Goal:** demonstrate end-to-end observability for the same incident by joining a **metric** (Prometheus), a **log** (Loki), and a **trace** (Tempo) with the request correlation ID.

**What changed (code/config):**

- `api/src/middleware/correlation.js` - enriched API request logs with the active OpenTelemetry `traceId`/`spanId` (`trace.getSpan(context.active())`) alongside the existing `correlationId`, so a Loki log line can pivot to the exact Tempo trace.
- `k8s/grafana-values.yaml` - wired Grafana correlation:
  - Tempo datasource (`uid: tempo`) `tracesToLogsV2` -> Loki (`uid: loki`) with `correlationId`/`traceId` tags and a `trace_id` filter.
  - Loki datasource (`uid: loki`) `derivedFields` extract `traceId` and `correlationId` from JSON logs and link `traceId` to Tempo.
- Grafana dashboard `incident-correlation-233` (`/d/incident-correlation-233/incident-correlation-233-metrics-logs-traces`) shows the 3 signals on one screen (metric panel, Loki log panel filtered by correlation ID, Tempo trace panel).

The API/frontend image containing the log enrichment was rolled to the running namespaces (tag `d0c7374c3cf025be212d952291157923767a53f6`, the commit that added the traceId log field):

```bash
kubectl --request-timeout=30s -n devsecops-portfolio set image deployment/api \
  api=sen5e1/devsecops-portfolio-api:d0c7374c3cf025be212d952291157923767a53f6
kubectl --request-timeout=120s -n devsecops-portfolio rollout status deployment/api --timeout=120s
# deployment "api" successfully rolled out
```

**Controlled incident (same request / same correlation ID):**

```bash
CID="incident-233-1797761272"
curl -sk -o /tmp/c233-new.json -w 'HTTP %{http_code}\n' \
  -X POST https://portfolio.local/api/contact \
  -H 'Content-Type: application/json' \
  -H "X-Correlation-ID: $CID" \
  -d '{"name":"Incident 233","email":"incident233@example.com","message":"correlation test after d0c7374 image"}'
# HTTP 201
# contact id: 11, floci.sqs.sent: True
```

**1) Metric (Prometheus) - same incident signal**

```promql
sum by (route, status) (increase(http_requests_total{job="devsecops-portfolio-api",route="/api/contact",status="201"}[2h]))
# result: {route="/api/contact", status="201"} => 1.0169 (one 201 observed in the window)
```

**2) Log (Loki) - same incident by correlation ID (contains traceId)**

```logql
{app="api", namespace="devsecops-portfolio"} |= "incident-233-1797761272"
```

Observed Loki log (same `correlationId`, includes `traceId`/`spanId` for Tempo pivot):

```json
{"level":"info","msg":"request completed","correlationId":"incident-233-1797761272","traceId":"c39873338dabb153728396d940fd1d2a","spanId":"8af3d6f4f9cf46a6","method":"POST","route":"/api/contact","status":201,"durationMs":214.52}
```

**3) Trace (Tempo) - same trace (API + downstream Floci SQS spans)**

Tempo trace `c39873338dabb153728396d940fd1d2a` (`devsecops-portfolio-api`, `POST /api/contact`) was found in the same incident window and contains 33 spans (API middleware/route handling plus the contact/SQS work for that request):

```bash
# Tempo trace lookup (port-forward svc/tempo 3200:3200)
# GET /api/traces/c39873338dabb153728396d940fd1d2a
# service.name=devsecops-portfolio-api, span count=33 (POST /api/contact request trace)
```

**Grafana capture (metric -> log -> trace, same incident):**

- Grafana dashboard: `Incident Correlation (233) - Metrics / Logs / Traces` (`incident-correlation-233`), time window `Last 2 hours`.
- Panel 1 (Prometheus): `POST /api/contact` `status=201` increase.
- Panel 2 (Loki): log line filtered by `correlationId=incident-233-1797761272` showing the same request with `traceId=c39873338dabb153728396d940fd1d2a`.
- Panel 3 (Tempo): trace query for the same `POST /api/contact` incident trace in Tempo.

![Grafana metric-log-trace correlation (task 233)](images/100-grafana-metric-log-trace-correlation.png)

> Grafana access note (local): `kubectl --request-timeout=20s -n monitoring port-forward --address 127.0.0.1 svc/grafana 13020:80` then open `http://127.0.0.1:13020` (credentials from `monitoring/grafana-admin`, or local Grafana admin as configured). Loki/Tempo are ClusterIP services and are queried through Grafana datasources (`loki` / `tempo`) or `kubectl port-forward` (`svc/loki 3100:3100`, `svc/tempo 3200:3200`).

---

## XLV. SLI, SLO et alerting

### 234. Définir un SLI de disponibilité de l'API

**Objective:** define a clear, measurable **Service Level Indicator (SLI)** for the availability of the `devsecops-portfolio` API using the Prometheus metrics already collected by `job="devsecops-portfolio-api"`.

#### 1. SLI Definition

- **Service:** `devsecops-portfolio` Express API (`GET /api/metrics` scraped on port `4000`).
- **Metric source:** `http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio"}` (excludes `/api/metrics` scrapes themselves, per `api/src/middleware/metrics.js`).
- **Good events:** HTTP requests that do **not** return a server error (`status !~ "5.."`). Client errors (`4xx`) are intentionally excluded from availability failures because they reflect invalid caller requests rather than API unavailability.
- **Total events:** all HTTP requests received by the API.
- **Measurement window:** rolling `5m` window for real-time monitoring/alerting (and `30d` when evaluating a monthly SLO/error budget).

$$\text{SLI}_{\text{availability}} = \frac{\text{good requests (non-5xx)}}{\text{total requests}} \times 100\%$$

#### 2. PromQL Implementation

```promql
# Availability SLI (%) over a 5-minute window
(
  sum(rate(http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio", status!~"5.."}[5m]))
  or vector(0)
)
/
clamp_min(
  sum(rate(http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio"}[5m])),
  1e-9
)
* 100
```

#### 3. Verification (live Prometheus)

```bash
kubectl --request-timeout=15s exec -n monitoring deploy/prometheus-server -c prometheus-server -- \
  wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=(sum(rate(http_requests_total{job="devsecops-portfolio-api",namespace="devsecops-portfolio",status!~"5.."}[5m]))%20or%20vector(0))%20/%20clamp_min(sum(rate(http_requests_total{job="devsecops-portfolio-api",namespace="devsecops-portfolio"}[5m])),%201e-9)%20*%20100'
# {"status":"success","data":{"resultType":"vector","result":[{"metric":{},"value":[1797780838.932,"100"]}]}}
```

**Observed value:** `100%` availability over the last 5 minutes in `devsecops-portfolio`.

---

### 235. Définir un SLO et expliquer la différence entre SLI, SLO et SLA

#### 1. SLO Definition (`devsecops-portfolio` API)

- **SLO (Service Level Objective):** API availability **≥ 99.0%** over a rolling **30-day** window.
- **Measured by (SLI):** non-`5xx` ratio computed from `http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio"}` (defined in task 234).
- **Error budget:** `100% - 99.0% = 1.0%` of requests may fail with `5xx` during the 30-day window (equivalent to up to **7h 12m** / `432 min` of cumulative downtime over 30 days).
- **Evaluation query:**

```promql
# 30-day availability SLO (%) — target >= 99
(
  sum(increase(http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio", status!~"5.."}[30d]))
  or vector(0)
)
/
clamp_min(
  sum(increase(http_requests_total{job="devsecops-portfolio-api", namespace="devsecops-portfolio"}[30d])),
  1e-9
)
* 100
```

- **Alerting / operational policy:**
  - Remaining error budget `> 50%`: normal feature deployments continue.
  - Rapid burn or budget `< 20%`: trigger warning alert, prioritize reliability fixes over new features.
  - Budget exhausted (`availability < 99%`): freeze non-critical releases until stability is restored.

#### 2. Difference Between SLI, SLO, and SLA

| Concept | Role | Example (`devsecops-portfolio` API) | Audience / Consequence if missed |
| :--- | :--- | :--- | :--- |
| **SLI** (*Service Level Indicator*) | **The metric** — quantitative measurement of actual service behavior | `%` of non-`5xx` HTTP requests in `http_requests_total` | Internal observability signal (no target on its own) |
| **SLO** (*Service Level Objective*) | **The internal target** — threshold the SLI must meet over a time window | Availability SLI **≥ 99%** over 30 days (error budget: `1%`) | Internal engineering/SRE teams; triggers alerts, release freezes, or remediation |
| **SLA** (*Service Level Agreement*) | **The external contract** — formal promise to users/customers with penalties | Contractual commitment of **≥ 98.5%** monthly uptime | External customers & business; breach entails credits, refunds, or legal consequences |

In short: **SLI** measures *what is happening*, **SLO** defines *what we aim to achieve internally*, and **SLA** defines *what we contractually promise externally* (typically set slightly looser than the SLO to keep a safety margin).

---

### 236. Créer une alerte Prometheus lorsque le SLO n'est plus respecté

**Objective:** add Prometheus alerting rules in `k8s/prometheus-values.yaml` (and load them live into `ConfigMap/prometheus-server` in namespace `monitoring`) that fire when the API availability SLI drops below the **99% SLO**.

#### 1. Alerting Rules (`k8s/prometheus-values.yaml`)

Defined under `serverFiles.alerting_rules.yml` in group `devsecops-portfolio-api-slo` (`interval: 15s`):

```yaml
serverFiles:
  alerting_rules.yml:
    groups:
      - name: devsecops-portfolio-api-slo
        interval: 15s
        rules:
          - alert: ApiAvailabilitySLOBreached
            expr: |
              (
                (
                  sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api", status!~"5.."}[5m]))
                  or on(namespace) (0 * sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])))
                )
                /
                clamp_min(sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])), 1e-9)
                * 100
              ) < 99
              and
              sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])) > 0
            for: 2m
            labels:
              severity: critical
              slo: availability
              service: devsecops-portfolio-api
            annotations:
              summary: "API availability SLO breached (< 99%) in {{ $labels.namespace }}"
              description: "API availability over the last 5m is {{ $value | printf \"%.2f\" }}%, below the 99% SLO target in namespace {{ $labels.namespace }}."
              runbook_url: "https://github.com/Sen-Se1/devsecops-portfolio/blob/Activite-8/runbooks/api-availability-slo.md"

          - alert: ApiAvailabilitySLOBurnWarning
            expr: |
              (
                (
                  sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api", status!~"5.."}[5m]))
                  or on(namespace) (0 * sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])))
                )
                /
                clamp_min(sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])), 1e-9)
                * 100
              ) < 99.5
              and
              sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])) > 0
            for: 1m
            labels:
              severity: warning
              slo: availability
              service: devsecops-portfolio-api
            annotations:
              summary: "API availability error budget burning fast (< 99.5%) in {{ $labels.namespace }}"
              description: "API availability over the last 5m is {{ $value | printf \"%.2f\" }}% in namespace {{ $labels.namespace }} (warning threshold: 99.5%, SLO: 99%)."
              runbook_url: "https://github.com/Sen-Se1/devsecops-portfolio/blob/Activite-8/runbooks/api-availability-slo.md"
```

- `and sum by (namespace) (rate(http_requests_total{job="devsecops-portfolio-api"}[5m])) > 0` prevents false alerts when a namespace receives no traffic during the 5-minute window.
- `ApiAvailabilitySLOBreached` (`severity: critical`) triggers after **2m** below **99%**; `ApiAvailabilitySLOBurnWarning` (`severity: warning`) provides early warning after **1m** below **99.5%**.

#### 2. Deployment & Verification

Because the Helm release `prometheus` was previously blocked from patching the Deployment by Kyverno (revision `6`), the rules were applied live directly to `ConfigMap/prometheus-server` (which `prometheus-server-configmap-reload` watches) while keeping `k8s/prometheus-values.yaml` in sync:

```bash
kubectl patch configmap prometheus-server -n monitoring --type=merge -p '{"data":{"alerting_rules.yml":"..."}}'
kubectl exec -n monitoring deploy/prometheus-server -c prometheus-server -- \
  wget -qO- --post-data='' http://127.0.0.1:9090/-/reload

kubectl exec -n monitoring deploy/prometheus-server -c prometheus-server -- \
  wget -qO- 'http://127.0.0.1:9090/api/v1/rules?type=alert'
# devsecops-portfolio-api-slo ApiAvailabilitySLOBreached state=inactive health=ok lastEval=2026-12-20T19:02:35.654292599Z
# devsecops-portfolio-api-slo ApiAvailabilitySLOBurnWarning state=inactive health=ok lastEval=2026-12-20T19:02:35.655372392Z
```

**Note:** Alertmanager is currently disabled (`alertmanager.enabled: false`) in this single-node lab, so alerts are evaluated and visible in Prometheus (`/api/v1/alerts` and the Prometheus UI **Alerts** tab) without sending external notifications.

---

### 237. Rédiger un runbook associé à l'alerte SLO

**Objective:** provide a step-by-step operational runbook for `ApiAvailabilitySLOBreached` / `ApiAvailabilitySLOBurnWarning` and link it directly from the Prometheus alert `runbook_url` annotation.

#### 1. Runbook File

- [`runbooks/api-availability-slo.md`](runbooks/api-availability-slo.md): covers alert overview, immediate triage (`kubectl get pods`, events, rollout history), diagnosis across **Prometheus** (`http_requests_total`), **Loki** (`correlationId`), **Tempo** (`traceId`), **PostgreSQL** and **Floci**, remediation actions (rollback, pod restart, dependency recovery, scaling), verification, and post-incident error-budget follow-up.

#### 2. Alert Annotation Link

Added to both `ApiAvailabilitySLOBreached` and `ApiAvailabilitySLOBurnWarning` in [`k8s/prometheus-values.yaml`](k8s/prometheus-values.yaml) and reloaded live into `ConfigMap/prometheus-server`:

```yaml
annotations:
  runbook_url: "https://github.com/Sen-Se1/devsecops-portfolio/blob/Activite-8/runbooks/api-availability-slo.md"
```

---

## XLVI. DAST et tests de performance

### 238. Ajouter OWASP ZAP au pipeline pour effectuer un scan DAST (DEV / STAGING)

**Objective:** integrate **OWASP ZAP** (`ghcr.io/zaproxy/zaproxy:stable`, `zap-baseline.py`) into the CI/CD pipelines to perform automated Dynamic Application Security Testing (**DAST**) against the deployed application and archive the generated HTML/JSON/Markdown reports.

#### 1. GitHub Actions ([`.github/workflows/activity-8-tests.yml`](.github/workflows/activity-8-tests.yml))

Added sequential job `dast-zap` (`needs: docker-build`, `runs-on: ubuntu-24.04`):

- If repository variable `DAST_TARGET_URL` is set (e.g., an externally reachable STAGING URL), ZAP scans it directly.
- Otherwise, the job starts an ephemeral staging stack (`zap-api` + `zap-frontend` on `zap-net`) using the freshly built images, waits for `http://127.0.0.1:3000/`, runs `zap-baseline.py`, uploads `zap-reports/` (`zap-report.html`, `zap-report.json`, `zap-report.md`) as artifact `owasp-zap-dast-report-<sha>`, and cleans up the containers in `if: always()`.

```yaml
docker run --rm $DOCKER_NET_FLAG \
  -v "$PWD/zap-reports:/zap/wrk:rw" \
  ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py \
  -t "$TARGET_URL" \
  -r zap-report.html \
  -J zap-report.json \
  -w zap-report.md \
  -I
```

#### 2. Jenkins Pipeline ([`Jenkinsfile`](Jenkinsfile))

Added stage **`DAST Scan (OWASP ZAP)`** after `Update GitOps Repo`:

- Targets `${env.DAST_TARGET_URL ?: 'https://staging.portfolio.local'}` (verified live: frontend `/` HTTP `200`, API `/api/health` HTTP `200`).
- Resolves `staging.portfolio.local` and `dev.portfolio.local` to `192.168.122.115` via `--add-host`.
- Archives `zap-reports/*` with `archiveArtifacts`.
- `zap-reports/` was added to [`.gitignore`](.gitignore) so local scan outputs are never committed.

#### 3. Verification

- GitHub Actions YAML validated: `Jobs: ['frontend-tests', 'api-tests', 'secret-scanning', 'sast', 'iac-scan', 'docker-build', 'dast-zap']` (`dast-zap needs: docker-build`).
- Live staging endpoints verified: `https://staging.portfolio.local/` → HTTP `200`, `https://staging.portfolio.local/api/health` → HTTP `200`.

---

### 239. Corriger les alertes détectées par OWASP ZAP (rapport avant / après)

**Objective:** remediate security header alerts reported by the GitHub Actions **OWASP ZAP Baseline** scan ([`owasp-zap-dast-report-16e3a7d1500551a183ffe5a2a9e83f4d7df65ed0/zap-report.md`](owasp-zap-dast-report-16e3a7d1500551a183ffe5a2a9e83f4d7df65ed0/zap-report.md)) and verify the fix with a new scan.

#### 1. Remediation Applied ([`next.config.ts`](next.config.ts))

Added `poweredByHeader: false` and an `async headers()` configuration on `source: "/:path*"`:

- `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`
- `X-Frame-Options`: `DENY`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`
- `Cross-Origin-Opener-Policy`: `same-origin`
- `Cross-Origin-Embedder-Policy`: `require-corp`
- `Cross-Origin-Resource-Policy`: `same-origin`

#### 2. Report Comparison (Before vs After)

**Summary of Alerts:**

| Risk Level | Before (CI artifact `16e3a7d`) | After (local ZAP baseline re-scan) |
| :--- | :---: | :---: |
| **High** | `0` | `0` |
| **Medium** | `2` | `3` *(CSP policy tuning)* |
| **Low** | `6` | `1` |
| **Informational** | `5` | `4` |

**Detailed Alert Diff:**

| Alert | Risk | Before | After |
| :--- | :--- | :---: | :---: |
| `Content Security Policy (CSP) Header Not Set` (`10038`) | Medium | Systemic | **PASS (fixed)** |
| `Missing Anti-clickjacking Header` (`10020`) | Medium | Systemic | **PASS (fixed)** |
| `Cross-Origin-Embedder-Policy Header Missing or Invalid` (`90004`) | Low | 2 | **PASS (fixed)** |
| `Cross-Origin-Opener-Policy Header Missing or Invalid` (`90004`) | Low | 2 | **PASS (fixed)** |
| `Cross-Origin-Resource-Policy Header Missing or Invalid` (`90004`) | Low | Systemic | **PASS (fixed)** |
| `Permissions Policy Header Not Set` (`10063`) | Low | Systemic | **PASS (fixed)** |
| `Server Leaks Information via "X-Powered-By" HTTP Response Header Field(s)` (`10037`) | Low | Systemic | **PASS (fixed)** |
| `X-Content-Type-Options Header Missing` (`10021`) | Low | Systemic | **PASS (fixed)** |
| `CSP: Wildcard Directive` (`10055`) | Medium | — | 4 (`img-src https:`) |
| `CSP: script-src unsafe-inline` (`10055`) | Medium | — | 4 *(required for static Next.js RSC hydration without nonces)* |
| `CSP: style-src unsafe-inline` (`10055`) | Medium | — | 4 *(required for inline styles without nonces)* |
| `Timestamp Disclosure - Unix` (`10096`) | Low | — | 3 |

#### 3. Verification

```bash
# Built frontend image with updated next.config.ts and verified response headers
curl -sI http://127.0.0.1:13001/
# Content-Security-Policy: default-src 'self'; ...
# X-Frame-Options: DENY
# X-Content-Type-Options: nosniff
# Permissions-Policy: camera=(), microphone=(), geolocation=()
# Cross-Origin-Opener-Policy: same-origin
# Cross-Origin-Embedder-Policy: require-corp
# Cross-Origin-Resource-Policy: same-origin
# (X-Powered-By header removed)

# Re-ran OWASP ZAP baseline scan (FAIL-NEW: 0, PASS: 63)
docker run --rm --network zap-net -v "$PWD/zap-reports/after:/zap/wrk:rw" \
  ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t http://zap-frontend:3000 -r zap-report.html -J zap-report.json -w zap-report.md -I
```

All **8** original missing-header / `X-Powered-By` alerts (**2 Medium** + **6 Low**) now report **`PASS`** (`FAIL-NEW: 0`, `PASS: 63`). The remaining `CSP: unsafe-inline` notices are expected with static Next.js rendering and can be tightened further by switching to per-request CSP nonces if needed.

---

### 240. Installer k6 et créer un test de charge simple pour l'API

**Objective:** install **k6** (`v2.4.0`), write a reproducible load test covering the main read endpoints of the API (`/api/health`, `/api/projects`, `/api/skills`), and validate error rate and latency thresholds against `https://staging.portfolio.local`.

#### 1. Installation

```bash
TAG=$(curl -fsSL https://api.github.com/repos/grafana/k6/releases/latest | grep -oE '"tag_name": "v[0-9.]+"' | head -n1 | cut -d'"' -f4)
curl -fsSL "https://github.com/grafana/k6/releases/download/${TAG}/k6-${TAG}-linux-amd64.tar.gz" -o /tmp/k6.tar.gz
tar -xzf /tmp/k6.tar.gz -C /tmp
install -m 0755 "/tmp/k6-${TAG}-linux-amd64/k6" ~/.local/bin/k6
rm -rf /tmp/k6.tar.gz "/tmp/k6-${TAG}-linux-amd64"
k6 version
# k6 v2.4.0 (commit/dd9395906d, go1.26.11, linux/amd64)
```

#### 2. Load Test Script ([`k6/api-load-test.js`](k6/api-load-test.js))

- **Stages:** `10s -> 10 VUs`, `20s -> 20 VUs`, `10s -> 0 VUs` (`40s` total).
- **Endpoints tested:** `GET /api/health` (`status === 200` & `json('status') === 'ok'`), `GET /api/projects` (`200`), `GET /api/skills` (`200`).
- **Thresholds (aligned with the 99% availability SLO):**
  - `http_req_failed: ['rate<0.01']`
  - `http_req_duration: ['p(95)<500']`

#### 3. Execution & Results

```bash
k6 run k6/api-load-test.js
# Override target if needed: BASE_URL=https://portfolio.local k6 run k6/api-load-test.js
```

| Metric | Result | Threshold |
| :--- | :---: | :---: |
| **Total HTTP Requests** | `2631` (`65.04 req/s`) | — |
| **Iterations** | `877` (`21.68 iter/s`) | — |
| **Checks Passed** | `3508 / 3508` (`100.00%`) | — |
| **Failed Requests (`http_req_failed`)** | `0.00%` (`0 / 2631`) | `< 1%` ✅ |
| **Latency `avg` / `med` / `p(90)` / `p(95)` / `max`** | `3.99ms` / `2.84ms` / `6.20ms` / **`8.59ms`** / `71.74ms` | `p(95) < 500ms` ✅ |

---

### 241. Exécuter automatiquement le test k6 sur STAGING avant toute promotion vers PRODUCTION

**Objective:** enforce an automated **k6** performance and reliability gate against **STAGING** before any promotion to **PRODUCTION** in both CI/CD pipelines.

#### 1. Jenkins Promotion Gate ([`Jenkinsfile`](Jenkinsfile))

Added stage **`k6 Load Test (STAGING)`** directly **before** `stage('Update GitOps Repo')`:

- Runs `grafana/k6:latest` via Docker with `k6/api-load-test.js` targeting `${env.K6_TARGET_URL ?: 'https://staging.portfolio.local'}` (`--add-host staging.portfolio.local:192.168.122.115`).
- Exports and archives `k6-summary.json` (added to [`.gitignore`](.gitignore)).
- If any threshold fails (`http_req_failed >= 1%` or `p(95) >= 500ms`), `k6` exits with a non-zero status code, halting the pipeline **before** `Update GitOps Repo` can promote image tags to `PRODUCTION`.

#### 2. GitHub Actions Gate ([`.github/workflows/activity-8-tests.yml`](.github/workflows/activity-8-tests.yml))

Added sequential job **`k6-load-test`** (`needs: dast-zap`, `runs-on: ubuntu-24.04`):

- Targets `vars.K6_TARGET_URL` when set (external STAGING environment), otherwise starts an ephemeral API container (`k6-api`) from the freshly built image on `k6-net`.
- Runs `grafana/k6:latest` with `k6/api-load-test.js` and uploads `k6-summary.json` as artifact `k6-load-test-summary-<sha>` (using pinned `actions/upload-artifact` SHA).
- Cleans up the ephemeral container and network in `if: always()`.

#### 3. Verification

- GitHub Actions YAML validated: `Jobs: ['frontend-tests', 'api-tests', 'secret-scanning', 'sast', 'iac-scan', 'docker-build', 'dast-zap', 'k6-load-test']` (`k6-load-test needs: dast-zap`).
- `Jenkinsfile`: `stage('k6 Load Test (STAGING)')` placed immediately before `stage('Update GitOps Repo')`.
- GitHub Actions run `#4` (`a4ebfd5`) passed all 8 sequential jobs in `10m 11s`, including `DAST Scan (OWASP ZAP)` (`1m 29s`) and `k6 Load Test Gate (STAGING)` (`59s`).

---

### 242. Définir un seuil de performance provoquant l'échec du pipeline

**Objective:** verify that crossing a **k6** performance threshold exits with a non-zero status code (`99`) and blocks the CI/CD pipeline before promotion to **PRODUCTION**.

#### 1. Configurable Threshold ([`k6/api-load-test.js`](k6/api-load-test.js))

```javascript
const P95_THRESHOLD_MS = Number(__ENV.K6_P95_THRESHOLD_MS || 500);

thresholds: {
  http_req_failed: ['rate<0.01'],
  http_req_duration: [`p(95)<${P95_THRESHOLD_MS}`],
},
```

#### 2. Failing Threshold Test (STAGING)

```bash
K6_P95_THRESHOLD_MS=1 k6 run --vus 5 --duration 8s k6/api-load-test.js
echo "EXIT_CODE=$?"
```

**Observed Output:**

```text
  █ THRESHOLDS

    http_req_duration
    ✗ 'p(95)<1' p(95)=7.71ms

    http_req_failed
    ✓ 'rate<0.01' rate=0.00%

  █ TOTAL RESULTS

    checks_total.......: 320     39.017038/s
    checks_succeeded...: 100.00% 320 out of 320
    checks_failed......: 0.00%   0 out of 320
    http_req_duration..: avg=3.63ms min=1.32ms med=2.92ms max=13.73ms p(90)=6.53ms p(95)=7.71ms
    http_req_failed....: 0.00%  0 out of 240
    http_reqs..........: 240    29.262778/s

level=error msg="thresholds on metrics 'http_req_duration' have been crossed"
EXIT_CODE=99
```

#### 3. Pipeline Impact Comparison

| Scenario | `p(95)` Threshold | Measured `p(95)` | Failed Requests | Exit Code | Pipeline Outcome |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Normal (`STAGING`)** | `< 500ms` | `8.59ms` | `0.00%` (`0 / 2631`) | `0` | ✅ Promotion allowed |
| **Strict Threshold Test** | `< 1ms` | `7.71ms` | `0.00%` (`0 / 240`) | **`99`** | ❌ Pipeline fails & blocks promotion |
