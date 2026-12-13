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

#### Section summary

| Task | Command | Result |
|---|---|---|
| 190 | `helm version` / `helm list -A` | Helm `v3.22.2` installed and connected to the K3s cluster |
| 191 | `helm lint helm/devsecops-portfolio` | `1 chart(s) linted, 0 chart(s) failed` |
| 192 | `helm/devsecops-portfolio/values.yaml` | Images, tags, replicas, ingress and resources are configurable |
| 193 | `helm install portfolio ./helm/devsecops-portfolio -n devsecops-portfolio` | Revision `1` deployed; 4 pods `Running`; HTTPS API healthy |
| 194 | Edit `frontend.replicas: 3` + `helm upgrade` | Revision `2`; 3 frontend pods `Running` |
| 195 | `helm rollback portfolio 1` + `helm history` | Revision `3` deployed from revision `1`; back to 2 frontend pods |
