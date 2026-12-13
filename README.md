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
