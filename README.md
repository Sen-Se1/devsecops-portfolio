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
