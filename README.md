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
