# DevSecOps Portfolio

## XXVI. Introduction à Kubernetes

### 137. Vérifier le cluster K3s

**Objective:** Verify that the **K3s** Kubernetes cluster is running correctly by listing nodes and all pods across all namespaces.

#### 1. List Cluster Nodes

```bash
kubectl get nodes
```

#### 2. List All Pods Across All Namespaces

```bash
kubectl get pods -A
```

#### 3. Result Screenshot

![K3s cluster verification with kubectl get nodes and kubectl get pods -A](images/68-k3s-cluster-verify.png)

**Result:**

- The K3s node `ubuntu` is in `Ready` status with the `control-plane` role.
- All system pods (`coredns`, `traefik`, `metrics-server`, `local-path-provisioner`, etc.) are running successfully across the `kube-system` namespace.
- The K3s cluster is operational and ready to host workloads.

### 138. Créer un Namespace dédié au DevSecOps Portfolio

**Objective:** Create a dedicated Kubernetes namespace `devsecops-portfolio` to isolate all portfolio workloads from the default and system namespaces.

#### 1. Create the Namespace

```bash
kubectl create namespace devsecops-portfolio
```

Expected output:

```text
namespace/devsecops-portfolio created
```

#### 2. Verify the Namespace

```bash
kubectl get namespaces
```

Expected output (example):

```text
NAME                   STATUS   AGE
default                Active   32h
kube-node-lease        Active   32h
kube-public            Active   32h
kube-system            Active   32h
devsecops-portfolio    Active   1m
```

#### 3. Set the Namespace as Default (Optional)

```bash
kubectl config set-context --current --namespace=devsecops-portfolio
```

**Result:**

- The `devsecops-portfolio` namespace was created successfully.
- All subsequent portfolio workloads can be deployed in this isolated namespace.

---

### 139. Créer un Deployment pour le frontend Next.js

**Objective:** Deploy the Next.js frontend application on the K3s cluster using a Kubernetes `Deployment` in the `devsecops-portfolio` namespace.

#### 1. Manifest — `k8s/frontend-deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend
  namespace: devsecops-portfolio
  labels:
    app: frontend
    tier: frontend
    project: devsecops-portfolio
spec:
  replicas: 2
  selector:
    matchLabels:
      app: frontend
  template:
    metadata:
      labels:
        app: frontend
        tier: frontend
        project: devsecops-portfolio
    spec:
      containers:
        - name: frontend
          image: sen5e1/devsecops-portfolio-frontend:latest
          imagePullPolicy: Always
          ports:
            - containerPort: 3000
              protocol: TCP
          env:
            - name: NODE_ENV
              value: "production"
            - name: NEXT_TELEMETRY_DISABLED
              value: "1"
            - name: PORT
              value: "3000"
            - name: HOSTNAME
              value: "0.0.0.0"
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
          readinessProbe:
            httpGet:
              path: /
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /
              port: 3000
            initialDelaySeconds: 15
            periodSeconds: 10
      restartPolicy: Always
```

#### 2. Apply the Deployment

```bash
kubectl apply -f k8s/frontend-deployment.yaml
```

Expected output:

```text
deployment.apps/frontend created
```

#### 3. Verify the Pods

```bash
kubectl get pods -n devsecops-portfolio
```

```text
NAME                        READY   STATUS    RESTARTS   AGE
frontend-666fb7d49d-dn7s9   1/1     Running   0          34s
frontend-666fb7d49d-vb64x   1/1     Running   0          34s
```

**Result:**

- The `frontend` Deployment runs **2 replicas** of the Next.js app from the public image `sen5e1/devsecops-portfolio-frontend:latest`.
- Both pods reached `Running` status with `1/1` containers ready.
- Readiness and liveness probes on port `3000` ensure traffic is only routed to healthy pods.
- CPU and memory resource limits protect the node from overconsumption.

---

### 140. Créer un Deployment pour l'API Express

**Objective:** Deploy the Express API on the K3s cluster using a Kubernetes `Deployment` in the `devsecops-portfolio` namespace.

#### 1. Manifest — `k8s/api-deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: devsecops-portfolio
  labels:
    app: api
    tier: backend
    project: devsecops-portfolio
spec:
  replicas: 2
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
        tier: backend
        project: devsecops-portfolio
    spec:
      containers:
        - name: api
          image: sen5e1/devsecops-portfolio-api:latest
          imagePullPolicy: Always
          ports:
            - containerPort: 4000
              protocol: TCP
          env:
            - name: NODE_ENV
              value: "production"
            - name: API_PORT
              value: "4000"
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
          readinessProbe:
            httpGet:
              path: /api/health
              port: 4000
            initialDelaySeconds: 10
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /api/health
              port: 4000
            initialDelaySeconds: 15
            periodSeconds: 10
      restartPolicy: Always
```

#### 2. Apply the Deployment

```bash
kubectl apply -f k8s/api-deployment.yaml
```

Expected output:

```text
deployment.apps/api created
```

#### 3. Verify the Pods

```bash
kubectl get pods -n devsecops-portfolio
```

```text
NAME                        READY   STATUS    RESTARTS   AGE
api-8476d9bc9c-7jghm        1/1     Running   0          41s
api-8476d9bc9c-dqzw6        1/1     Running   0          41s
frontend-666fb7d49d-dn7s9   1/1     Running   0          3m40s
frontend-666fb7d49d-vb64x   1/1     Running   0          3m40s
```

**Result:**

- The `api` Deployment runs **2 replicas** of the Express API from `sen5e1/devsecops-portfolio-api:latest`.
- The API listens on port `4000` (configurable via `API_PORT`).
- Health probes target `GET /api/health` to gate readiness.
- Both API pods reached `Running` status alongside the two existing frontend pods.

---

### 141. Créer un Service pour le frontend

**Objective:** Expose the frontend pods inside the cluster via a `ClusterIP` Service so other workloads (e.g. an Ingress) can reach the Next.js app.

#### Manifest — `k8s/frontend-service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: frontend
  namespace: devsecops-portfolio
  labels:
    app: frontend
    project: devsecops-portfolio
spec:
  type: ClusterIP
  selector:
    app: frontend
  ports:
    - name: http
      protocol: TCP
      port: 80
      targetPort: 3000
```

#### Apply the Service

```bash
kubectl apply -f k8s/frontend-service.yaml
```

Expected output:

```text
service/frontend created
```

---

### 142. Créer un Service pour l'API

**Objective:** Expose the API pods inside the cluster via a `ClusterIP` Service so the frontend and other workloads can reach the Express API on port `4000`.

#### Manifest — `k8s/api-service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: api
  namespace: devsecops-portfolio
  labels:
    app: api
    project: devsecops-portfolio
spec:
  type: ClusterIP
  selector:
    app: api
  ports:
    - name: http
      protocol: TCP
      port: 4000
      targetPort: 4000
```

#### Apply the Service

```bash
kubectl apply -f k8s/api-service.yaml
```

Expected output:

```text
service/api created
```

#### Verify All Services

```bash
kubectl get svc -n devsecops-portfolio
```

```text
NAME       TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)    AGE
api        ClusterIP   10.43.48.89    <none>        4000/TCP   40s
frontend   ClusterIP   10.43.195.15   <none>        80/TCP     41s
```

**Result:**

- `frontend` Service routes external port `80` → pod port `3000` (Next.js).
- `api` Service routes port `4000` → pod port `4000` (Express).
- Both Services are `ClusterIP`: reachable within the cluster by DNS name (`frontend.devsecops-portfolio.svc.cluster.local`, `api.devsecops-portfolio.svc.cluster.local`).
- The frontend can now reach the API via `http://api:4000`.

---

### 143. Configurer le frontend pour communiquer avec l'API via le Service Kubernetes

**Objective:** Inject the Kubernetes Service DNS address into the frontend Deployment so that `lib/api.ts` resolves `API_URL` to the in-cluster API Service instead of `localhost:4000`.

#### How the frontend consumes the API

`lib/api.ts` reads `process.env.API_URL` at server-render time:

```typescript
const API_URL = process.env.API_URL || "http://localhost:4000";
```

Setting `API_URL=http://api:4000` in the Deployment spec makes every server-side `fetch()` call resolve through the `api` ClusterIP Service.

#### Change — `k8s/frontend-deployment.yaml`

Add `API_URL` to the container's `env` block:

```yaml
env:
  - name: NODE_ENV
    value: "production"
  - name: NEXT_TELEMETRY_DISABLED
    value: "1"
  - name: PORT
    value: "3000"
  - name: HOSTNAME
    value: "0.0.0.0"
  - name: API_URL
    value: "http://api:4000"   # Kubernetes Service DNS
```

#### Apply and roll out

```bash
kubectl apply -f k8s/frontend-deployment.yaml
# deployment.apps/frontend configured

kubectl rollout status deployment/frontend -n devsecops-portfolio
# deployment "frontend" successfully rolled out
```

#### Verify the env var is live inside the pod

```bash
kubectl exec -n devsecops-portfolio \
  $(kubectl get pod -n devsecops-portfolio -l app=frontend \
    -o jsonpath='{.items[0].metadata.name}') \
  -- env | grep API_URL
# API_URL=http://api:4000
```

#### Result — data fetched from inside the frontend pod

```bash
kubectl exec frontend-55dcf64967-fg24j -- wget -qO- http://api:4000/api/health
kubectl exec frontend-55dcf64967-fg24j -- wget -qO- http://api:4000/api/profile
kubectl exec frontend-55dcf64967-fg24j -- wget -qO- http://api:4000/api/skills
kubectl exec frontend-55dcf64967-fg24j -- wget -qO- http://api:4000/api/projects
```

![Frontend pod fetching data from the API through the Kubernetes Service](images/69-k8s-frontend-api-data.png)

**Result:**

- `API_URL=http://api:4000` is injected at the Deployment level; no code change is required.
- Kubernetes DNS resolves `api` to the ClusterIP `10.43.48.89`, which load-balances across the two API pods.
- All four endpoints (`/api/health`, `/api/profile`, `/api/skills`, `/api/projects`) return data successfully from inside the frontend pod.
- The frontend rollout replaced pods transparently with zero downtime thanks to the rolling update strategy.
