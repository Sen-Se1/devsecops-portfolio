# DevSecOps Portfolio

## XXVI. Introduction to Kubernetes

### 137. Verify the K3s cluster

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

### 138. Create a dedicated DevSecOps Portfolio Namespace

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

### 139. Create a Deployment for the Next.js frontend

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

### 140. Create a Deployment for the Express API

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

### 141. Create a Service for the frontend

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

### 142. Create a Service for the API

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

### 143. Configure the frontend to communicate with the API through the Kubernetes Service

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

---

## XXVII. Kubernetes with Ansible

### 144. Create an Ansible role to install K3s automatically

**Objective:** Write a reusable Ansible role that installs K3s on any Ubuntu VM, waits for the node to become `Ready`, and copies the kubeconfig for the target user.

#### Role structure — `ansible/roles/k3s/`

```
ansible/roles/k3s/
├── defaults/
│   └── main.yml        # overridable defaults (version, timeout, paths)
├── handlers/
│   └── main.yml        # restart / enable k3s service
├── meta/
│   └── main.yml        # role metadata
├── tasks/
│   └── main.yml        # main task list
└── vars/
    └── main.yml        # fixed internal variables
```

#### `defaults/main.yml`

```yaml
---
# K3s version to install — leave empty to get the current stable release
k3s_version: ""
# Extra flags passed to the K3s installer script
# --write-kubeconfig-mode 644 makes k3s.yaml readable by all users
k3s_install_flags: "--write-kubeconfig-mode 644"
k3s_kubeconfig_path: /etc/rancher/k3s/k3s.yaml
k3s_wait_for_ready: true
k3s_ready_timeout: 120
k3s_service_name: k3s
```

#### `vars/main.yml`

```yaml
---
k3s_install_script_url: "https://get.k3s.io"
k3s_bin_path: /usr/local/bin/k3s
k3s_config_dir: /etc/rancher/k3s
```

#### `handlers/main.yml`

```yaml
---
- name: Restart k3s
  ansible.builtin.systemd:
    name: "{{ k3s_service_name }}"
    state: restarted
    daemon_reload: true

- name: Enable k3s
  ansible.builtin.systemd:
    name: "{{ k3s_service_name }}"
    enabled: true
```

#### `tasks/main.yml`

```yaml
---
- name: Install prerequisites
  ansible.builtin.apt:
    name:
      - curl
      - ca-certificates
    state: present
    update_cache: true
    cache_valid_time: 3600

- name: Check if K3s is already installed
  ansible.builtin.stat:
    path: "{{ k3s_bin_path }}"
  register: k3s_binary

- name: Download the K3s install script
  ansible.builtin.get_url:
    url: "{{ k3s_install_script_url }}"
    dest: /tmp/k3s-install.sh
    mode: "0700"
    force: true
  when: not k3s_binary.stat.exists

- name: Install K3s via the official script
  ansible.builtin.command:
    argv:
      - /tmp/k3s-install.sh
  environment:
    INSTALL_K3S_VERSION: "{{ k3s_version }}"
    INSTALL_K3S_EXEC: "{{ k3s_install_flags }}"
  when: not k3s_binary.stat.exists
  changed_when: true
  notify:
    - Enable k3s

- name: Ensure K3s service is enabled and running
  ansible.builtin.systemd:
    name: "{{ k3s_service_name }}"
    enabled: true
    state: started

- name: Fix kubeconfig file permissions (readable by all users)
  ansible.builtin.file:
    path: "{{ k3s_kubeconfig_path }}"
    mode: "0644"

- name: Wait for K3s node to become Ready
  ansible.builtin.command:
    argv:
      - kubectl
      - get
      - nodes
      - --no-headers
  register: k3s_nodes
  retries: "{{ (k3s_ready_timeout / 5) | int }}"
  delay: 5
  until: "'Ready' in k3s_nodes.stdout"
  when: k3s_wait_for_ready
  changed_when: false
  environment:
    KUBECONFIG: "{{ k3s_kubeconfig_path }}"

- name: Create .kube directory for the remote user
  ansible.builtin.file:
    path: "/home/{{ ansible_user }}/.kube"
    state: directory
    mode: "0700"
    owner: "{{ ansible_user }}"
    group: "{{ ansible_user }}"

- name: Copy kubeconfig to remote user home
  ansible.builtin.copy:
    src: "{{ k3s_kubeconfig_path }}"
    dest: "/home/{{ ansible_user }}/.kube/config"
    remote_src: true
    owner: "{{ ansible_user }}"
    group: "{{ ansible_user }}"
    mode: "0600"

- name: Verify cluster is reachable
  ansible.builtin.command:
    argv:
      - kubectl
      - get
      - nodes
  register: k3s_node_status
  changed_when: false
  environment:
    KUBECONFIG: "{{ k3s_kubeconfig_path }}"

- name: Display cluster node status
  ansible.builtin.debug:
    msg: "{{ k3s_node_status.stdout_lines }}"
```

#### Playbook — `ansible/playbooks/install-k3s.yml`

```yaml
---
- name: Install K3s on portfolio server
  hosts: portfolio_servers
  become: true
  gather_facts: true
  roles:
    - role: k3s
```

#### Run

```bash
cd ansible/
ansible-playbook playbooks/install-k3s.yml
```

#### Result

![Ansible K3s role execution and kubectl get nodes](images/73-ansible-k3s-install.png)

**Result:**

- The role installs K3s idempotently — it skips the install step if `/usr/local/bin/k3s` already exists.
- After install, the role polls until the node reports `Ready`, then copies the kubeconfig to `~/.kube/config`.
- The node `ubuntu` is `Ready` with role `control-plane` running K3s `v1.37.3+k3s1`.
- Play recap: `ok=12  changed=3  unreachable=0  failed=0`.

---

### 145. Automate VM creation with Vagrant + Ansible

**Objective:** Fully automate the provisioning of a VM with the complete stack — Ubuntu → SSH hardening → Docker → K3s — using a single `vagrant up` command backed by Ansible.

#### Architecture

![Vagrant + Ansible automated provisioning stack diagram](images/74-vagrant-ansible-k3s-diagram.png)

#### Files

| File | Role |
|---|---|
| `Vagrantfile` | Defines the VM (box, resources, network, provisioners) |
| `ansible/playbooks/provision-vm.yml` | 3-play playbook: system baseline, Docker, K3s |
| `ansible/roles/k3s/` | Reusable K3s role (idempotent install + kubeconfig) |
| `ansible/ansible.cfg` | Sets `roles_path = ./roles` so Vagrant finds the role |

#### `Vagrantfile`

```ruby
Vagrant.configure("2") do |config|
  config.vm.box      = "generic/ubuntu2204"
  config.vm.hostname = "devsecops-node"

  config.vm.network "private_network", ip: "192.168.56.10"
  config.vm.network "forwarded_port",  guest: 3000, host: 3000
  config.vm.network "forwarded_port",  guest: 4000, host: 4000

  config.vm.provider "libvirt" do |v|
    v.memory = 4096
    v.cpus   = 2
  end

  # 1 — DNS fix (libvirt guest requires explicit resolver)
  config.vm.provision "shell", name: "dns-fix", inline: <<-SHELL
    mkdir -p /etc/systemd/resolved.conf.d
    cat > /etc/systemd/resolved.conf.d/99-vagrant-dns.conf <<'EOF'
[Resolve]
DNS=1.1.1.1 8.8.8.8
FallbackDNS=9.9.9.9
Domains=~.
DNSSEC=no
EOF
    systemctl restart systemd-resolved
    resolvectl flush-caches
  SHELL

  # 2 — Ansible: Ubuntu baseline > SSH > Docker > K3s
  config.vm.provision "ansible" do |ansible|
    ansible.playbook           = "ansible/playbooks/provision-vm.yml"
    ansible.become             = true
    ansible.compatibility_mode = "2.0"
    ansible.config_file        = "ansible/ansible.cfg"
  end
end
```

#### `ansible/playbooks/provision-vm.yml` — 3 plays

```yaml
- name: Bootstrap VM — system update and SSH hardening
  hosts: all
  become: true
  gather_facts: true
  roles:
    - role: baseline

- name: Install Docker Engine
  hosts: all
  become: true
  gather_facts: true
  roles:
    - role: docker
  tasks:
    - name: Add vagrant user to docker group
      ansible.builtin.user:
        name: vagrant
        groups: docker
        append: true

- name: Install K3s
  hosts: all
  become: true
  gather_facts: true
  roles:
    - role: k3s
```

#### Commands

```bash
# Boot, provision and verify — all in one command
cd ~/devsecops-portfolio
vagrant up

# Verify inside the VM
vagrant ssh -- docker --version && kubectl get nodes
```

#### Result

![vagrant up full output — DNS fix, Ansible plays, kubectl get nodes](images/75-vagrant-up-output.png)

**Result:**

- One `vagrant up` boots Ubuntu 22.04, fixes DNS, runs all 3 Ansible plays and exits clean.
- Play recap: `ok=29  changed=12  unreachable=0  failed=0`.
- Inside the VM: Docker `29.10.2` and K3s `v1.37.3+k3s1`, node `devsecops-node` in `Ready` state.
- The setup is fully reproducible — `vagrant destroy && vagrant up` rebuilds the entire stack from scratch.

---

## XXVIII. Kubernetes — Application configuration

### 147. Create a ConfigMap for non-sensitive configuration

**Objective:** Extract all non-sensitive environment variables from the frontend and API Deployments into dedicated `ConfigMap` resources, then reference them via `envFrom` so pods always read config from a single source.

#### Manifest — `k8s/configmap.yaml`

```yaml
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: frontend-config
  namespace: devsecops-portfolio
  labels:
    app: frontend
    project: devsecops-portfolio
data:
  NODE_ENV: "production"
  NEXT_TELEMETRY_DISABLED: "1"
  PORT: "3000"
  HOSTNAME: "0.0.0.0"
  API_URL: "http://api:4000"

---
apiVersion: v1
kind: ConfigMap
metadata:
  name: api-config
  namespace: devsecops-portfolio
  labels:
    app: api
    project: devsecops-portfolio
data:
  NODE_ENV: "production"
  API_PORT: "4000"
```

#### Deployments updated — `envFrom` replaces inline `env`

Both Deployments now load their entire config from their respective ConfigMap:

```yaml
# frontend-deployment.yaml
envFrom:
  - configMapRef:
      name: frontend-config

# api-deployment.yaml
envFrom:
  - configMapRef:
      name: api-config
```

#### Apply

```bash
kubectl apply -f k8s/configmap.yaml
# configmap/frontend-config created
# configmap/api-config created

kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/api-deployment.yaml
```

#### Result

![kubectl get configmap and describe — frontend-config and api-config](images/76-k8s-configmap.png)

**Result:**

- `frontend-config` holds 5 keys: `API_URL`, `HOSTNAME`, `NEXT_TELEMETRY_DISABLED`, `NODE_ENV`, `PORT`.
- `api-config` holds 2 keys: `API_PORT`, `NODE_ENV`.
- Both Deployments rolled out successfully — all 4 pods `Running` with `1/1` ready.
- Config is now managed in one place: changing a value in the ConfigMap and restarting the pods is enough — no Deployment manifest edit required.

---

### 148. Create a Kubernetes Secret for the API's sensitive values

**Objective:** Store the API's sensitive AWS credentials (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`) in a Kubernetes `Secret` so they are never hardcoded in manifests or ConfigMaps, and mount them into the API pods via `envFrom`.

#### Why these values

The API's `src/config/floci.js` reads `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` at runtime to authenticate against S3 / SQS (Floci). They are the only credentials in the codebase and must stay out of version control.

#### Commands

```bash
# Create the Secret imperatively — values never written to a YAML file
kubectl create secret generic api-secret \
    --namespace devsecops-portfolio \
    --from-literal=AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE \
    --from-literal=AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

# Verify — values are shown as byte counts, never plain text
kubectl get secret -n devsecops-portfolio
kubectl describe secret api-secret -n devsecops-portfolio

# Confirm base64 encoding in etcd
kubectl get secret api-secret -n devsecops-portfolio -o jsonpath='{.data}'
```

#### API Deployment updated — `secretRef` added alongside `configMapRef`

```yaml
envFrom:
  - configMapRef:
      name: api-config
  - secretRef:
      name: api-secret
```

#### Result

![kubectl create secret, describe, jsonpath and pods](images/77-k8s-secret.png)

**Result:**

- `api-secret` of type `Opaque` holds 2 keys: `AWS_ACCESS_KEY_ID` (20 bytes) and `AWS_SECRET_ACCESS_KEY` (40 bytes).
- Values are base64-encoded in etcd — `describe` only shows byte counts, never the raw value.
- The API Deployment rolled out with new pods reading both the ConfigMap and the Secret via `envFrom`.
- The Secret was created imperatively — no sensitive value ever appears in a committed YAML file.

---

### 150. Deploy PostgreSQL with a PersistentVolumeClaim

**Objective:** Deploy PostgreSQL 16 in the `devsecops-portfolio` namespace backed by a `PersistentVolumeClaim`, prove that data survives pod deletion, and expose the database only via a **headless** Service (no virtual IP, unreachable from outside the cluster).

#### Manifest — `k8s/postgres.yaml`

```yaml
# 1 — Secret
apiVersion: v1
kind: Secret
metadata:
  name: postgres-secret
  namespace: devsecops-portfolio
type: Opaque
stringData:
  POSTGRES_DB: portfolio
  POSTGRES_USER: portfolio
  POSTGRES_PASSWORD: portfolio_pass
  DATABASE_URL: "postgresql://portfolio:portfolio_pass@postgres:5432/portfolio"

---
# 2 — PersistentVolumeClaim
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: postgres-pvc
  namespace: devsecops-portfolio
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi

---
# 3 — Deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: postgres
  namespace: devsecops-portfolio
spec:
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  strategy:
    type: Recreate        # ensures old pod is gone before new one mounts the PVC
  template:
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          envFrom:
            - secretRef:
                name: postgres-secret
          volumeMounts:
            - name: postgres-data
              mountPath: /var/lib/postgresql/data
          readinessProbe:
            exec:
              command: ["pg_isready", "-U", "portfolio", "-d", "portfolio"]
      volumes:
        - name: postgres-data
          persistentVolumeClaim:
            claimName: postgres-pvc

---
# 4 — Headless Service (clusterIP: None)
# DNS resolves directly to the pod IP — no virtual IP, not reachable from outside
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: devsecops-portfolio
spec:
  clusterIP: None
  selector:
    app: postgres
  ports:
    - port: 5432
      targetPort: 5432
```

#### Apply

```bash
kubectl apply -f k8s/postgres.yaml
```

#### `kubectl get pvc`

```text
NAME           STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS
postgres-pvc   Bound    pvc-ad048f10-83bb-4be5-936a-1b83305e499a   1Gi        RWO            local-path
```

#### `kubectl get svc`

```text
NAME       TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)    AGE
api        ClusterIP   10.43.48.89  <none>        4000/TCP   7h38m
frontend   ClusterIP   10.43.195.15 <none>        80/TCP     7h38m
postgres   ClusterIP   None         <none>        5432/TCP   5s
```

`CLUSTER-IP: None` confirms the headless Service — DNS resolves directly to the pod IP (`10.42.0.36`), no virtual IP is allocated.

#### Persistence test — data survives pod deletion

```bash
# 1 — Insert a row in the original pod
kubectl exec postgres-785bc87c74-hfn8b -n devsecops-portfolio -- \
  psql -U portfolio -d portfolio \
  -c "INSERT INTO persistence_test (msg) VALUES ('data survives pod deletion - K8s PVC test');"
# INSERT 0 1

# 2 — Delete the pod (Deployment recreates it on the same PVC)
kubectl delete pod postgres-785bc87c74-hfn8b -n devsecops-portfolio
# pod deleted → new pod: postgres-785bc87c74-m7lqz

# 3 — Query the new pod
kubectl exec postgres-785bc87c74-m7lqz -n devsecops-portfolio -- \
  psql -U portfolio -d portfolio -c "SELECT * FROM persistence_test;"
#  id |                    msg                    |          created_at
# ----+-------------------------------------------+-------------------------------
#   1 | data survives pod deletion - K8s PVC test | 2026-12-12 17:01:49.561736+00
```

**Result:**

- PVC `postgres-pvc` is `Bound` to a `1Gi` `local-path` volume — data is stored on the K3s node.
- The headless Service (`clusterIP: None`) makes PostgreSQL reachable only within the cluster at `postgres.devsecops-portfolio.svc.cluster.local` — no external IP, no NodePort.
- After deleting the pod and waiting for the Deployment to recreate it, the row inserted in the original pod was still present in the new pod — persistence confirmed.
- The API Deployment now also references `postgres-secret` to inject `DATABASE_URL` via `envFrom`.

---

### 151 & 152. Create an Ingress — `portfolio.local` and `portfolio.local/api`

**Objective:** Expose the frontend at `http://portfolio.local` and the API at `http://portfolio.local/api` using the K3s built-in Traefik Ingress controller, accessible from the physical machine.

#### Manifest — `k8s/ingress.yaml`

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: portfolio-ingress
  namespace: devsecops-portfolio
  labels:
    project: devsecops-portfolio
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: web
spec:
  ingressClassName: traefik
  rules:
    - host: portfolio.local
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: api
                port:
                  number: 4000
          - path: /
            pathType: Prefix
            backend:
              service:
                name: frontend
                port:
                  number: 80
```

#### Add `portfolio.local` to the physical machine's `/etc/hosts`

```bash
echo "192.168.122.115  portfolio.local" | sudo tee -a /etc/hosts
```

#### Apply and verify

```bash
kubectl apply -f k8s/ingress.yaml
# ingress.networking.k8s.io/portfolio-ingress created

kubectl get ingress -n devsecops-portfolio
# NAME                CLASS     HOSTS             ADDRESS           PORTS   AGE
# portfolio-ingress   traefik   portfolio.local   192.168.122.115   80      15s
```

#### Result

![Ingress apply, get, describe and curl tests](images/79-k8s-ingress.png)
![Ingress apply, get, describe and curl tests](images/80-interface.png)

**Result:**

- Traefik routes `portfolio.local/api/*` → `api:4000` (2 pod endpoints).
- Traefik routes `portfolio.local/` → `frontend:80` (2 pod endpoints).
- `curl http://portfolio.local` → HTTP `200`.
- `curl http://portfolio.local/api/health` → `{"status":"ok","message":"API is running"}`.
- `curl http://portfolio.local/api/projects` → full project list from the Express API.
- The Ingress address `192.168.122.115` matches the K3s node IP where Traefik's `LoadBalancer` Service is bound.

---

## XXIX. HTTPS and certificates

### 153. Install cert-manager

**Objective:** Deploy cert-manager v1.21.3 in the cluster to automate TLS certificate lifecycle (issuance, renewal, rotation).

```bash
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.21.3/cert-manager.yaml
```

All three components reach `Running`:

```text
NAME                                      READY   STATUS    RESTARTS   AGE
cert-manager-64497b768f-xd97c             1/1     Running   0          55s
cert-manager-cainjector-b7d8cdb95-lw2bz   1/1     Running   0          55s
cert-manager-webhook-58fc97f776-j8vzl     1/1     Running   0          55s
```

---

### 154. Create a local CA Issuer and the TLS certificate

**Objective:** Bootstrap a local CA using a self-signed ClusterIssuer, then issue a one-year TLS certificate for `portfolio.local` signed by that CA.

#### Manifest — `k8s/tls.yaml`

```yaml
---
# 1 — Self-signed bootstrap issuer
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: selfsigned-issuer
spec:
  selfSigned: {}

---
# 2 — Local CA certificate
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: portfolio-ca
  namespace: cert-manager
spec:
  isCA: true
  commonName: portfolio-local-ca
  secretName: portfolio-ca-secret
  privateKey:
    algorithm: ECDSA
    size: 256
  issuerRef:
    name: selfsigned-issuer
    kind: ClusterIssuer

---
# 3 — CA-backed ClusterIssuer
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: portfolio-ca-issuer
spec:
  ca:
    secretName: portfolio-ca-secret

---
# 4 — TLS certificate for portfolio.local
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: portfolio-tls
  namespace: devsecops-portfolio
spec:
  secretName: portfolio-tls-secret
  duration: 8760h       # 1 year
  renewBefore: 720h     # renew 30 days before expiry
  commonName: portfolio.local
  dnsNames:
    - portfolio.local
  issuerRef:
    name: portfolio-ca-issuer
    kind: ClusterIssuer
```

```bash
kubectl apply -f k8s/tls.yaml
```

#### `kubectl get certificate -A`

```text
NAMESPACE             NAME            READY   SECRET                 ISSUER                AGE
cert-manager          portfolio-ca    True    portfolio-ca-secret    selfsigned-issuer     30s
devsecops-portfolio   portfolio-tls   True    portfolio-tls-secret   portfolio-ca-issuer   30s
```

---

### 155. Switch the Ingress to HTTPS

**Objective:** Update the Ingress to terminate TLS with the cert-manager-issued certificate, making `https://portfolio.local` the entry point for both the frontend and the API.

#### Updated manifest — `k8s/ingress.yaml`

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: portfolio-ingress
  namespace: devsecops-portfolio
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
    traefik.ingress.kubernetes.io/router.tls: "true"
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - portfolio.local
      secretName: portfolio-tls-secret
  rules:
    - host: portfolio.local
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: api
                port:
                  number: 4000
          - path: /
            pathType: Prefix
            backend:
              service:
                name: frontend
                port:
                  number: 80
```

#### Result

![cert-manager install, certificate issuance, HTTPS curl tests](images/81-k8s-https-cert-manager.png)
![cert-manager install, certificate issuance, HTTPS curl tests](images/82-interface-https.png)

**Result:**

- cert-manager issued two certificates: `portfolio-ca` (CA) in `cert-manager` namespace, and `portfolio-tls` (leaf) in `devsecops-portfolio` — both `READY=True`.
- TLS certificate details: `subject=CN=portfolio.local`, `issuer=CN=portfolio-local-ca`, valid Dec 2026 → Dec 2027.
- Ingress now listens on ports `80, 443` — Traefik terminates TLS using `portfolio-tls-secret`.
- `curl -sk https://portfolio.local` → `200`.
- `curl -sk https://portfolio.local/api/health` → `{"status":"ok","message":"API is running"}`.
- Both routes fully functional over HTTPS from the physical machine.

---

## XXVII. Health Checks, Resource Limits, and Autoscaling

### 156. Verify the API status with /api/health

**Objective:** Verify that the `/api/health` route exists and returns a successful response to serve as the health check endpoint for Kubernetes probes.

#### Test health endpoint

```bash
curl -sk https://portfolio.local/api/health
```

**Expected output:**

```json
{"status":"ok","message":"API is running"}
```

**Result:**

- The API exposes a health endpoint at `/api/health` on port 4000.
- This endpoint returns a successful response indicating API availability.
- Kubernetes readiness and liveness probes will use this route.

---

### 157. Add a readinessProbe to the API Deployment

**Objective:** Configure a **readinessProbe** to ensure the API container is ready to accept traffic before Kubernetes routes requests to it.

#### Updated section — `k8s/api-deployment.yaml`

```yaml
      containers:
        - name: api
          image: sen5e1/devsecops-portfolio-api:latest
          imagePullPolicy: Always
          ports:
            - containerPort: 4000
              protocol: TCP
          envFrom:
            - configMapRef:
                name: api-config
            - secretRef:
                name: api-secret
            - secretRef:
                name: postgres-secret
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
```

**Configuration:**

- **path:** `/api/health` — the endpoint that returns `200` when API is ready.
- **initialDelaySeconds: 10** — wait 10 seconds after container start before the first probe.
- **periodSeconds: 5** — probe every 5 seconds.

**Result:**

- The readinessProbe ensures the API pod is marked `Ready` only when the health endpoint responds successfully.
- Kubernetes will not route traffic to the pod until the probe passes.

---

### 158. Add a livenessProbe to the API Deployment

**Objective:** Configure a **livenessProbe** to automatically restart the API container if it becomes unresponsive or stuck.

#### Updated section — `k8s/api-deployment.yaml`

```yaml
          livenessProbe:
            httpGet:
              path: /api/health
              port: 4000
            initialDelaySeconds: 15
            periodSeconds: 10
```

**Configuration:**

- **path:** `/api/health` — same endpoint used for readiness.
- **initialDelaySeconds: 15** — wait 15 seconds before the first liveness check (longer than readiness to avoid false positives during startup).
- **periodSeconds: 10** — probe every 10 seconds.

**Result:**

- The livenessProbe ensures the API container is restarted if the health endpoint stops responding (e.g., deadlock, crash).
- Combined with readinessProbe, Kubernetes maintains high availability by detecting and recovering from unhealthy states.

---

#### kubectl describe pod output (API)

```bash
kubectl describe pod -n devsecops-portfolio -l app=api
```

**Output (excerpt):**

```
Name:             api-55fbd894fb-rml4d
Namespace:        devsecops-portfolio
Priority:         0
Service Account:  default
Node:             ubuntu/192.168.122.115
Start Time:       Sat, 12 Dec 2026 18:35:01 +0100
Labels:           app=api
                  pod-template-hash=55fbd894fb
                  project=devsecops-portfolio
                  tier=backend
Annotations:      <none>
Status:           Running
IP:               10.42.0.40
IPs:
  IP:           10.42.0.40
Controlled By:  ReplicaSet/api-55fbd894fb
Containers:
  api:
    Container ID:   containerd://2b768e9fbca6ee2a114aa19e24340adc334cbf6c58648362676c0d6e82c66ea8
    Image:          sen5e1/devsecops-portfolio-api:latest
    Image ID:       docker.io/sen5e1/devsecops-portfolio-api@sha256:d286504cd19ef9499c5de6b02809504f1ed0360533cfd7a2d2e4d1de92483221
    Port:           4000/TCP
    Host Port:      0/TCP
    State:          Running
      Started:      Sat, 12 Dec 2026 18:35:03 +0100
    Ready:          True
    Restart Count:  0
    Limits:
      cpu:     500m
      memory:  512Mi
    Requests:
      cpu:      100m
      memory:   128Mi
    Liveness:   http-get http://:4000/api/health delay=20s timeout=3s period=10s #1 #3
    Readiness:  http-get http://:4000/api/health delay=10s timeout=3s period=5s #1 #3
    Startup:    http-get http://:4000/api/health delay=0s timeout=1s period=5s #1 #12
    Environment Variables from:
      api-config       ConfigMap  Optional: false
      api-secret       Secret     Optional: false
      postgres-secret  Secret     Optional: false
    Environment:       <none>
    Mounts:
      /var/run/secrets/kubernetes.io/serviceaccount from kube-api-access-h8skn (ro)
Conditions:
  Type                        Status
  PodReadyToStartContainers   True 
  Initialized                 True 
  Ready                       True 
  ContainersReady             True 
  PodScheduled                True 
```

**Result:**

- Liveness probe: `http-get http://:4000/api/health delay=20s period=10s` ✅
- Readiness probe: `http-get http://:4000/api/health delay=10s period=5s` ✅
- Startup probe: Kubernetes also added a startup probe automatically to avoid liveness killing slow-starting containers.
- Pod status: `Running`, `Ready: True` — probes are passing.

---

### 159. Add resource requests and limits for the frontend and the API

**Objective:** Configure CPU and memory resource **requests** (guaranteed allocation) and **limits** (maximum usage) to ensure stable performance, enable proper scheduling, and prevent resource starvation.

#### API Deployment — `k8s/api-deployment.yaml`

```yaml
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
```

#### Frontend Deployment — `k8s/frontend-deployment.yaml`

```yaml
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
```

**Configuration:**

- **requests.cpu: 100m** — minimum 0.1 CPU core reserved.
- **requests.memory: 128Mi** — minimum 128 MiB RAM reserved.
- **limits.cpu: 500m** — maximum 0.5 CPU core allowed (throttled if exceeded).
- **limits.memory: 512Mi** — maximum 512 MiB RAM allowed (OOMKilled if exceeded).

**Result:**

- Kubernetes scheduler uses `requests` to place pods on nodes with sufficient capacity.
- `limits` prevent runaway resource usage that could impact other workloads.
- Both API and frontend containers have guaranteed and bounded resource allocation.

---

#### kubectl describe pod output (Frontend)

```bash
kubectl describe pod -n devsecops-portfolio -l app=frontend
```

**Output (excerpt):**

```
Name:             frontend-5c497f49fb-88szr
Namespace:        devsecops-portfolio
Priority:         0
Service Account:  default
Node:             ubuntu/192.168.122.115
Start Time:       Sat, 12 Dec 2026 18:35:18 +0100
Labels:           app=frontend
                  pod-template-hash=5c497f49fb
                  project=devsecops-portfolio
                  tier=frontend
Annotations:      <none>
Status:           Running
IP:               10.42.0.43
IPs:
  IP:           10.42.0.43
Controlled By:  ReplicaSet/frontend-5c497f49fb
Containers:
  frontend:
    Container ID:   containerd://66a31d0027966483ca4dab26ebba8ca1fde330ce105e47399b6abb013b5cafbd
    Image:          sen5e1/devsecops-portfolio-frontend:latest
    Image ID:       docker.io/sen5e1/devsecops-portfolio-frontend@sha256:6ec5f16675c3b9a3ab43ca87742f82d988fccfbf2a6c0eb52a785d2a1c92864f
    Port:           3000/TCP
    Host Port:      0/TCP
    State:          Running
      Started:      Sat, 12 Dec 2026 18:35:20 +0100
    Ready:          True
    Restart Count:  0
    Limits:
      cpu:     500m
      memory:  512Mi
    Requests:
      cpu:      100m
      memory:   128Mi
    Liveness:   http-get http://:3000/ delay=20s timeout=3s period=10s #1 #3
    Readiness:  http-get http://:3000/ delay=10s timeout=3s period=5s #1 #3
    Startup:    http-get http://:3000/ delay=0s timeout=1s period=5s #1 #12
    Environment Variables from:
      frontend-config  ConfigMap  Optional: false
    Environment:       <none>
    Mounts:
      /var/run/secrets/kubernetes.io/serviceaccount from kube-api-access-7xcp8 (ro)
Conditions:
  Type                        Status
  PodReadyToStartContainers   True 
  Initialized                 True 
  Ready                       True 
  ContainersReady             True 
  PodScheduled                True 
```

**Result:**

- Requests: `cpu: 100m`, `memory: 128Mi` ✅
- Limits: `cpu: 500m`, `memory: 512Mi` ✅
- Both frontend and API pods have resource boundaries configured.
- QoS Class: `Burstable` (requests < limits) — appropriate for typical web services.

---

### 160. Add a HorizontalPodAutoscaler for the API

**Objective:** Automatically scale the number of API pod replicas based on CPU and memory utilization to handle variable traffic loads while maintaining performance and resource efficiency.

#### HPA Manifest — `k8s/hpa.yaml`

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: api-hpa
  namespace: devsecops-portfolio
  labels:
    app: api
    project: devsecops-portfolio
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: api
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 50
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 30
        - type: Pods
          value: 2
          periodSeconds: 30
      selectPolicy: Max
```

**Configuration:**

- **Target:** `api` Deployment.
- **Replicas:** min 2, max 10.
- **Metrics:** Scale when average CPU exceeds 70% or memory exceeds 80%.
- **Behavior:** Fast scale-up (immediate, up to 100% or +2 pods), gradual scale-down (after 5 min stabilization, max 50% reduction per minute).

#### Apply HPA

```bash
kubectl apply -f k8s/hpa.yaml
```

**Output:**

```
horizontalpodautoscaler.autoscaling/api-hpa configured
```

---

#### kubectl get hpa output

```bash
kubectl get hpa -n devsecops-portfolio
```

**Output:**

```
NAME      REFERENCE        TARGETS                        MINPODS   MAXPODS   REPLICAS   AGE
api-hpa   Deployment/api   cpu: 1%/70%, memory: 30%/80%   2         10        2          25m
```

**Result:**

- HPA is active and monitoring the `api` Deployment.
- Current metrics: CPU at 1% (target 70%), memory at 30% (target 80%).
- Current replicas: 2 (at minimum) — no scaling action needed.
- HPA will automatically scale up when load increases above the thresholds and scale down when load decreases.
- K3s includes metrics-server by default, enabling HPA without additional components.

---

## XXVIII. Kubernetes Security and RBAC

### 161. Create a ServiceAccount for the application

**Objective:** Create a dedicated ServiceAccount so that application pods have an explicit, auditable identity instead of using the `default` account.

#### Manifest — `k8s/rbac.yaml` (ServiceAccount section)

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: portfolio-sa
  namespace: devsecops-portfolio
  labels:
    app: portfolio
    project: devsecops-portfolio
automountServiceAccountToken: false   # explicit opt-in only
```

**Key point:** `automountServiceAccountToken: false` prevents the token from being mounted into every pod by default, limiting lateral movement if a container is compromised.

---

### 162. Create a Role granting only the necessary actions

**Objective:** Apply the principle of least privilege by defining a Role that grants only the verbs the application actually needs.

#### Manifest — `k8s/rbac.yaml` (Role section)

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: portfolio-role
  namespace: devsecops-portfolio
  labels:
    app: portfolio
    project: devsecops-portfolio
rules:
  - apiGroups: [""]
    resources: ["configmaps"]
    verbs: ["get", "list"]
  - apiGroups: [""]
    resources: ["secrets"]
    verbs: ["get"]
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
```

**Grants:**

| Resource | Verbs | Reason |
|---|---|---|
| configmaps | get, list | App reads its own runtime config |
| secrets | get | Injected env vars need read access |
| pods | get, list, watch | Health dashboard feature |

No write permissions, no cluster-scoped access, no Deployment or Service control.

---

### 163. Create a RoleBinding associating the Role with the ServiceAccount

**Objective:** Bind the `portfolio-role` to `portfolio-sa` so the permissions take effect for pods using that ServiceAccount.

#### Manifest — `k8s/rbac.yaml` (RoleBinding section)

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: portfolio-rolebinding
  namespace: devsecops-portfolio
  labels:
    app: portfolio
    project: devsecops-portfolio
subjects:
  - kind: ServiceAccount
    name: portfolio-sa
    namespace: devsecops-portfolio
roleRef:
  kind: Role
  name: portfolio-role
  apiGroup: rbac.authorization.k8s.io
```

#### Apply

```bash
kubectl apply -f k8s/rbac.yaml
```

**Output:**

```
serviceaccount/portfolio-sa created
role.rbac.authorization.k8s.io/portfolio-role created
rolebinding.rbac.authorization.k8s.io/portfolio-rolebinding created
```

---

### 164. Test permissions with kubectl auth can-i

**Objective:** Verify that `portfolio-sa` can perform only the granted actions and is denied everything else.

```bash
kubectl auth can-i <verb> <resource> \
  --as=system:serviceaccount:devsecops-portfolio:portfolio-sa \
  -n devsecops-portfolio
```

#### Results

```
--- ALLOWED ---
kubectl auth can-i get    configmaps   --as=portfolio-sa  → yes
kubectl auth can-i list   configmaps   --as=portfolio-sa  → yes
kubectl auth can-i get    secrets      --as=portfolio-sa  → yes
kubectl auth can-i get    pods         --as=portfolio-sa  → yes
kubectl auth can-i list   pods         --as=portfolio-sa  → yes
kubectl auth can-i watch  pods         --as=portfolio-sa  → yes

--- DENIED ---
kubectl auth can-i create pods         --as=portfolio-sa  → no
kubectl auth can-i delete pods         --as=portfolio-sa  → no
kubectl auth can-i update pods         --as=portfolio-sa  → no
kubectl auth can-i create deployments  --as=portfolio-sa  → no
kubectl auth can-i delete secrets      --as=portfolio-sa  → no
kubectl auth can-i list   secrets      --as=portfolio-sa  → no
kubectl auth can-i get    nodes        --as=portfolio-sa  → no
kubectl auth can-i create services     --as=portfolio-sa  → no
```

**Result:**

- All six permitted actions return `yes`.
- All eight restricted actions return `no`.
- The ServiceAccount cannot write any resource, cannot access cluster-scoped objects (nodes), and cannot list secrets (only read a specific one).

---

### 165. Configure containers without elevated privileges

**Objective:** Harden every container so it runs as a non-root user with the minimum Linux capabilities and no ability to escalate privileges.

The `securityContext` is set at two levels:

#### Pod-level (applies to all containers in the pod)

```yaml
spec:
  serviceAccountName: portfolio-sa
  automountServiceAccountToken: false
  securityContext:
    runAsNonRoot: true        # refuse to start if image runs as root
    runAsUser: 1001           # UID 1001 — nodejs/nextjs user created in Dockerfile
    runAsGroup: 1001          # GID 1001
    fsGroup: 1001             # volumes owned by GID 1001
    seccompProfile:
      type: RuntimeDefault    # apply the container runtime's default seccomp filter
```

#### Container-level (overrides and extends pod-level)

```yaml
        securityContext:
          allowPrivilegeEscalation: false   # no sudo, no setuid binaries
          readOnlyRootFilesystem: true      # filesystem is immutable at runtime
          runAsNonRoot: true
          runAsUser: 1001
          capabilities:
            drop: ["ALL"]                   # drop every Linux capability
```

**Parameter reference:**

| Parameter | Value | Effect |
|---|---|---|
| `runAsNonRoot` | `true` | Kubernetes rejects pod if image UID is 0 |
| `runAsUser` | `1001` | Matches the `nodejs`/`nextjs` user (UID 1001) created in the Dockerfile |
| `runAsGroup` | `1001` | Explicit GID |
| `fsGroup` | `1001` | Mounted volumes are group-writable by GID 1001 |
| `seccompProfile.type` | `RuntimeDefault` | Syscall filtering via the container runtime |
| `allowPrivilegeEscalation` | `false` | Cannot gain more privileges than the parent process |
| `readOnlyRootFilesystem` | `true` | Prevents writes to container filesystem (writable paths use emptyDir volumes) |
| `capabilities.drop` | `["ALL"]` | Removes every Linux capability (NET_RAW, SYS_ADMIN, etc.) |

**Writable paths provided via `emptyDir` volumes:**

- `/tmp` — both API and frontend
- `/app/.next/cache` — frontend Next.js build cache

#### Verification

```bash
kubectl get pod -n devsecops-portfolio -l app=api \
  -o jsonpath='{.items[0].spec.securityContext}' | python3 -m json.tool
```

**Pod-level output:**

```json
{
    "fsGroup": 1001,
    "runAsGroup": 1001,
    "runAsNonRoot": true,
    "runAsUser": 1001,
    "seccompProfile": {
        "type": "RuntimeDefault"
    }
}
```

```bash
kubectl get pod -n devsecops-portfolio -l app=api \
  -o jsonpath='{.items[0].spec.containers[0].securityContext}' | python3 -m json.tool
```

**Container-level output:**

```json
{
    "allowPrivilegeEscalation": false,
    "capabilities": {
        "drop": [
            "ALL"
        ]
    },
    "readOnlyRootFilesystem": true,
    "runAsNonRoot": true,
    "runAsUser": 1001
}
```

**Result:**

- Both API and frontend pods rolled out successfully with the hardened security context.
- Containers run as UID 1001, with no Linux capabilities and an immutable filesystem.
- Rollout completed without errors — the application images are compatible with non-root execution.

---

### 166. Apply Pod Security Standards to the namespace

**Objective:** Enforce Kubernetes Pod Security Standards (PSS) on the namespace to automatically block or warn on non-compliant pods.

#### Labels applied

```bash
kubectl label namespace devsecops-portfolio \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/enforce-version=latest \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/warn-version=latest \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/audit-version=latest
```

| Label | Value | Effect |
|---|---|---|
| `enforce=baseline` | `latest` | **Blocks** pods that violate baseline (privileged containers, host namespaces, dangerous capabilities) |
| `enforce-version` | `latest` | Enforces the current version of the policy |
| `warn=restricted` | `latest` | **Warns** at admission for anything that violates restricted (but still admits) |
| `warn-version` | `latest` | Warns against the current version of the policy |
| `audit=restricted` | `latest` | **Logs** restricted violations in the audit log |
| `audit-version` | `latest` | Audits against the current version of the policy |

**Profile summary:**

- **baseline** — blocks the most dangerous configurations: privileged containers, host PID/network/IPC, dangerous capabilities (`NET_RAW`, `SYS_ADMIN`, etc.).
- **restricted** — adds requirements for non-root UID, dropped capabilities, `allowPrivilegeEscalation: false`, seccomp profile, and read-only filesystem.

#### Verification

```bash
kubectl get namespace devsecops-portfolio --show-labels
```

**Output:**

```
NAME                  STATUS   AGE   LABELS
devsecops-portfolio   Active   8h    kubernetes.io/metadata.name=devsecops-portfolio,
                                     pod-security.kubernetes.io/audit-version=latest,
                                     pod-security.kubernetes.io/audit=restricted,
                                     pod-security.kubernetes.io/enforce-version=latest,
                                     pod-security.kubernetes.io/enforce=baseline,
                                     pod-security.kubernetes.io/warn-version=latest,
                                     pod-security.kubernetes.io/warn=restricted
```

---

#### Example 1 — Pod rejected by baseline (privileged container)

```bash
kubectl run privileged-pod \
  --image=nginx:alpine \
  --restart=Never \
  -n devsecops-portfolio \
  --overrides='{
    "spec": {
      "containers": [{
        "name": "privileged-pod",
        "image": "nginx:alpine",
        "securityContext": { "privileged": true }
      }]
    }
  }'
```

**Output:**

```
Error from server (Forbidden): pods "privileged-pod" is forbidden:
  violates PodSecurity "baseline:latest":
  privileged (container "privileged-pod" must not set securityContext.privileged=true)
```

The pod is **blocked** — it never reaches the scheduler.

---

#### Example 2 — Pod admitted but warned by restricted profile

```bash
kubectl run violated-pod \
  --image=nginx:alpine \
  --restart=Never \
  -n devsecops-portfolio \
  --overrides='{
    "spec": {
      "containers": [{
        "name": "violated-pod",
        "image": "nginx:alpine",
        "securityContext": {
          "allowPrivilegeEscalation": true,
          "runAsUser": 0
        }
      }]
    }
  }'
```

**Output:**

```
Warning: would violate PodSecurity "restricted:latest":
  allowPrivilegeEscalation != false (container "violated-pod" must set securityContext.allowPrivilegeEscalation=false),
  unrestricted capabilities (container "violated-pod" must set securityContext.capabilities.drop=["ALL"]),
  runAsNonRoot != true (pod or container "violated-pod" must set securityContext.runAsNonRoot=true),
  runAsUser=0 (container "violated-pod" must not set runAsUser=0),
  seccompProfile (pod or container "violated-pod" must set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost")
pod/violated-pod created
```

The pod is **admitted** (baseline is not violated) but the five restricted violations are surfaced as warnings and recorded in the audit log. This allows workloads to be migrated to restricted compliance incrementally.

**Result:**

- `enforce=baseline` acts as a hard gate against privileged and host-access pods.
- `warn=restricted` + `audit=restricted` provide visibility into pods that do not meet the full restricted standard without breaking existing workloads.
- The portfolio API and frontend pods — with their hardened `securityContext` — comply with the `restricted` profile and produce no warnings at admission.

---

## XXIX. Network Security

### 167. Deny all Pod-to-Pod communication by default

**Objective:** Apply a default-deny NetworkPolicy that blocks all ingress and egress traffic for every pod in the namespace. Explicit allowlist rules added in task 168 carve out only the paths the application needs.

#### Manifest — `k8s/network-policy.yaml` (default-deny section)

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: devsecops-portfolio
  labels:
    project: devsecops-portfolio
spec:
  podSelector: {}       # matches every pod in the namespace
  policyTypes:
    - Ingress
    - Egress
```

`podSelector: {}` with no `matchLabels` selects all pods. Listing both `Ingress` and `Egress` in `policyTypes` without any rules means zero traffic is permitted by default.

---

### 168. Allow only the necessary paths

**Objective:** Allowlist exactly three traffic flows — Traefik → frontend, frontend → API, and API → PostgreSQL — plus DNS egress for all pods so service name resolution continues to work.

#### Full manifest — `k8s/network-policy.yaml`

```yaml
# ── Default deny ─────────────────────────────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: devsecops-portfolio
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
---
# ── DNS egress for all pods ───────────────────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-dns-egress
  namespace: devsecops-portfolio
spec:
  podSelector: {}
  policyTypes:
    - Egress
  egress:
    - ports:
        - port: 53
          protocol: UDP
        - port: 53
          protocol: TCP
---
# ── frontend → API (egress from frontend) ────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-frontend-to-api
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: frontend
  policyTypes:
    - Egress
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: api
      ports:
        - port: 4000
          protocol: TCP
---
# ── API ingress (from frontend + Traefik) ────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-ingress-from-frontend
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: frontend
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
      ports:
        - port: 4000
          protocol: TCP
---
# ── API → PostgreSQL (egress from API) ───────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-to-postgres
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes:
    - Egress
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: postgres
      ports:
        - port: 5432
          protocol: TCP
---
# ── PostgreSQL ingress (from API only) ───────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-postgres-ingress-from-api
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: postgres
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: api
      ports:
        - port: 5432
          protocol: TCP
---
# ── frontend ingress (from Traefik only) ─────────────────────
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-traefik-to-frontend
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: frontend
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
      ports:
        - port: 3000
          protocol: TCP
```

**Traffic matrix after applying all policies:**

| Source | Destination | Port | Allowed |
|---|---|---|---|
| Traefik (kube-system) | frontend | 3000 | yes |
| frontend | api | 4000 | yes |
| Traefik (kube-system) | api | 4000 | yes |
| api | postgres | 5432 | yes |
| all pods | kube-dns | 53 | yes |
| frontend | postgres | 5432 | no |
| unlabelled pod | api | 4000 | no |
| unlabelled pod | postgres | 5432 | no |
| any pod | any other egress | * | no |

#### Apply

```bash
kubectl apply -f k8s/network-policy.yaml
```

**Output:**

```
networkpolicy.networking.k8s.io/default-deny-all created
networkpolicy.networking.k8s.io/allow-dns-egress created
networkpolicy.networking.k8s.io/allow-frontend-to-api created
networkpolicy.networking.k8s.io/allow-api-ingress-from-frontend created
networkpolicy.networking.k8s.io/allow-api-to-postgres created
networkpolicy.networking.k8s.io/allow-postgres-ingress-from-api created
networkpolicy.networking.k8s.io/allow-traefik-to-frontend created
```

#### Verify

```bash
kubectl get networkpolicies -n devsecops-portfolio
```

```
NAME                              POD-SELECTOR   AGE
allow-api-ingress-from-frontend   app=api        38m
allow-api-to-postgres             app=api        38m
allow-dns-egress                  <none>         38m
allow-frontend-to-api             app=frontend   38m
allow-postgres-ingress-from-api   app=postgres   38m
allow-traefik-to-frontend         app=frontend   38m
default-deny-all                  <none>         38m
```

```bash
kubectl describe networkpolicy default-deny-all -n devsecops-portfolio
```

```
Name:         default-deny-all
Namespace:    devsecops-portfolio
Spec:
  PodSelector:     <none> (Allowing the specific traffic to all pods in this namespace)
  Allowing ingress traffic:
    <none> (Selected pods are isolated for ingress connectivity)
  Allowing egress traffic:
    <none> (Selected pods are isolated for egress connectivity)
  Policy Types: Ingress, Egress
```

---

### 169. Verify that an unauthorized Pod cannot contact the API

**Objective:** Confirm the allowlist is effective by testing every permitted and blocked path from an ad-hoc pod with no matching NetworkPolicy rule.

Pod IPs during the test:

| Pod | Label | IP |
|---|---|---|
| api-6c7c7879d7-2bzbv | app=api | 10.42.0.51 |
| frontend-68599648fb-82khm | app=frontend | 10.42.0.50 |
| postgres-785bc87c74-m7lqz | app=postgres | 10.42.0.36 |

#### Deploy an unauthorised test pod

```bash
kubectl run netshoot \
  --image=nicolaka/netshoot \
  --restart=Never \
  -n devsecops-portfolio \
  --labels="app=netshoot" \
  --command -- sleep 120
```

`netshoot` carries the label `app=netshoot`. No NetworkPolicy grants it egress to any destination.

---

#### Allowed paths

**frontend → API (port 4000)**

```bash
kubectl exec frontend-68599648fb-82khm -n devsecops-portfolio -- \
  wget -qO- --timeout=5 http://10.42.0.51:4000/api/health
```

```
{"status":"ok","message":"API is running"}
exit: 0
```

**API → PostgreSQL (port 5432)**

```bash
kubectl exec api-6c7c7879d7-2bzbv -n devsecops-portfolio -- \
  nc -zv -w 5 10.42.0.36 5432
```

```
10.42.0.36 (10.42.0.36:5432) open
exit: 0
```

---

#### Blocked paths

**netshoot → API (port 4000)**

```bash
kubectl exec netshoot -n devsecops-portfolio -- \
  curl -s --connect-timeout 5 http://10.42.0.51:4000/api/health
```

```
command terminated with exit code 7
```

curl exit 7 = `CURLE_COULDNT_CONNECT`. The TCP SYN was dropped — no RST, no response.

**netshoot → PostgreSQL (port 5432)**

```bash
kubectl exec netshoot -n devsecops-portfolio -- \
  nc -zv -w 5 10.42.0.36 5432
```

```
nc: connect to 10.42.0.36 port 5432 (tcp) failed: Connection refused
exit: 1
```

**frontend → PostgreSQL (port 5432)**

```bash
kubectl exec frontend-68599648fb-82khm -n devsecops-portfolio -- \
  nc -zv -w 5 10.42.0.36 5432
```

```
command terminated with exit code 1
```

The frontend has no egress rule to PostgreSQL. Traffic is dropped even though both pods share the same namespace.

**Result:**

- All allowed paths respond correctly: frontend reaches the API, the API reaches PostgreSQL, and the application serves traffic through Traefik at `https://portfolio.local`.
- All blocked paths fail to connect: `netshoot` cannot reach the API or PostgreSQL, and `frontend` cannot directly access PostgreSQL.
- NetworkPolicy enforces least-privilege network segmentation without any changes to the application.

---

## XXX. Policy as Code — Kyverno

### 171. Install Kyverno

**Objective:** Install Kyverno as a Kubernetes-native policy engine. Kyverno runs as an admission webhook and evaluates ClusterPolicy resources against every resource submitted to the API server.

#### Add Helm repo and install

```bash
helm repo add kyverno https://kyverno.github.io/kyverno/
helm repo update kyverno

helm install kyverno kyverno/kyverno \
  --namespace kyverno \
  --create-namespace \
  --version 3.9.2 \
  --set admissionController.replicas=1 \
  --set backgroundController.replicas=1 \
  --set cleanupController.replicas=1 \
  --set reportsController.replicas=1 \
  --set admissionController.resources.requests.cpu=100m \
  --set admissionController.resources.requests.memory=128Mi \
  --set admissionController.resources.limits.cpu=500m \
  --set admissionController.resources.limits.memory=512Mi \
  --set backgroundController.resources.requests.cpu=50m \
  --set backgroundController.resources.requests.memory=64Mi \
  --set backgroundController.resources.limits.cpu=200m \
  --set backgroundController.resources.limits.memory=256Mi \
  --set cleanupController.resources.requests.cpu=50m \
  --set cleanupController.resources.requests.memory=64Mi \
  --set cleanupController.resources.limits.cpu=100m \
  --set cleanupController.resources.limits.memory=128Mi \
  --set reportsController.resources.requests.cpu=50m \
  --set reportsController.resources.requests.memory=64Mi \
  --set reportsController.resources.limits.cpu=100m \
  --set reportsController.resources.limits.memory=128Mi
```

Single replica per controller keeps the memory footprint under 1 GB on the 2-CPU / 3.8 GB VM.

#### Result

```bash
kubectl get pods -n kyverno
```

```
NAME                                             READY   STATUS    RESTARTS   AGE
kyverno-admission-controller-75c55c6475-c5czm    1/1     Running   0          33m
kyverno-background-controller-66fc8fb85d-sm58b   1/1     Running   0          33m
kyverno-cleanup-controller-7b476c746d-mtqjj      1/1     Running   0          33m
kyverno-reports-controller-7c5d67ffbd-6d98b      1/1     Running   0          33m
```

**Four controllers, all Running:**

| Controller | Role |
|---|---|
| admission-controller | Webhook that validates/mutates every incoming request |
| background-controller | Evaluates existing resources against policies in the background |
| cleanup-controller | Garbage-collects generated resources |
| reports-controller | Aggregates PolicyReport and ClusterPolicyReport objects |

---

### 172. Policy — Deny images with the :latest tag

**Objective:** Block any Pod whose containers use `:latest`, which is mutable and breaks reproducibility. Containers must carry an explicit version tag or SHA digest.

#### Manifest — `k8s/kyverno-policies.yaml` (policy 172)

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: disallow-latest-tag
  annotations:
    policies.kyverno.io/title: Disallow Latest Tag
    policies.kyverno.io/severity: medium
spec:
  validationFailureAction: Enforce
  background: true
  rules:
    - name: check-image-tag
      match:
        any:
          - resources:
              kinds: [Pod]
      validate:
        message: "Image must not use the ':latest' tag. Specify an explicit version tag or digest."
        foreach:
          - list: "request.object.spec.containers"
            deny:
              conditions:
                any:
                  - key: "{{ element.image }}"
                    operator: Equals
                    value: "*:latest"
```

`validationFailureAction: Enforce` blocks the admission request immediately. `background: true` also evaluates already-running pods and surfaces violations in `PolicyReport` objects.

#### Test

```bash
# REJECTED — image uses :latest
kubectl run test-latest --image=nginx:latest -n kyverno-test ...
```

```
Error from server: admission webhook "validate.kyverno.svc-fail" denied the request:
resource Pod/kyverno-test/test-latest was blocked due to the following policies
disallow-latest-tag:
  check-image-tag: 'validation failure: Image must not use the '':latest'' tag.
  Specify an explicit version tag or digest.'
```

```bash
# ALLOWED — explicit tag
kubectl run test-pinned --image=nginx:1.27 -n kyverno-test ...
# → pod/test-pinned created
```

---

### 173. Policy — Deny privileged containers

**Objective:** Block any container that sets `securityContext.privileged=true`. A privileged container has full access to the host kernel — equivalent to running as root on the node itself.

#### Manifest — `k8s/kyverno-policies.yaml` (policy 173)

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: disallow-privileged-containers
  annotations:
    policies.kyverno.io/title: Disallow Privileged Containers
    policies.kyverno.io/severity: high
spec:
  validationFailureAction: Enforce
  background: true
  rules:
    - name: check-privileged
      match:
        any:
          - resources:
              kinds: [Pod]
      validate:
        message: "Containers must not set securityContext.privileged=true."
        foreach:
          - list: "request.object.spec.containers"
            deny:
              conditions:
                any:
                  - key: "{{ element.securityContext.privileged || false }}"
                    operator: Equals
                    value: true
          - list: "request.object.spec.initContainers"
            deny:
              conditions:
                any:
                  - key: "{{ element.securityContext.privileged || false }}"
                    operator: Equals
                    value: true
```

The `|| false` default handles containers that do not set the field at all — avoiding a false positive when `privileged` is simply absent.

#### Test

```bash
# REJECTED — privileged=true
kubectl run test-privileged --image=nginx:1.27 -n kyverno-test \
  --overrides='{"spec":{"containers":[{"securityContext":{"privileged":true},...}]}}'
```

```
Error from server: admission webhook "validate.kyverno.svc-fail" denied the request:
resource Pod/kyverno-test/test-privileged was blocked due to the following policies
disallow-privileged-containers:
  check-privileged: 'validation failure: Containers must not set securityContext.privileged=true.'
```

---

### 174. Policy — Enforce runAsNonRoot

**Objective:** Require every Pod to set `runAsNonRoot: true` — either at the pod-level `securityContext` or on each container individually — so processes never run as UID 0 inside the container.

#### Manifest — `k8s/kyverno-policies.yaml` (policy 174)

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: require-run-as-non-root
  annotations:
    policies.kyverno.io/title: Require runAsNonRoot
    policies.kyverno.io/severity: high
spec:
  validationFailureAction: Enforce
  background: true
  rules:
    - name: check-run-as-non-root
      match:
        any:
          - resources:
              kinds: [Pod]
      validate:
        message: "Pod must set securityContext.runAsNonRoot=true (at pod or container level)."
        anyPattern:
          - spec:
              securityContext:
                runAsNonRoot: true
          - spec:
              containers:
                - securityContext:
                    runAsNonRoot: true
```

`anyPattern` accepts either form — pod-level or container-level — so teams have flexibility in how they express the constraint.

#### Test

```bash
# REJECTED — runAsNonRoot not set anywhere
kubectl run test-root --image=nginx:1.27 -n kyverno-test \
  --overrides='{"spec":{"containers":[{"resources":{...}}]}}'
```

```
Error from server: admission webhook "validate.kyverno.svc-fail" denied the request:
resource Pod/kyverno-test/test-root was blocked due to the following policies
require-run-as-non-root:
  check-run-as-non-root: 'validation error: Pod must set securityContext.runAsNonRoot=true
  (at pod or container level).
  rule check-run-as-non-root[0] failed at path /spec/securityContext/runAsNonRoot/
  rule check-run-as-non-root[1] failed at path /spec/containers/0/securityContext/'
```

---

### 175. Policy — Enforce requests and limits

**Objective:** Require every container to declare `cpu` and `memory` for both `requests` and `limits`. Missing requests break scheduler placement; missing limits allow runaway processes to starve adjacent workloads.

#### Manifest — `k8s/kyverno-policies.yaml` (policy 175)

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: require-resource-requests-limits
  annotations:
    policies.kyverno.io/title: Require Resource Requests and Limits
    policies.kyverno.io/severity: medium
spec:
  validationFailureAction: Enforce
  background: true
  rules:
    - name: check-resources
      match:
        any:
          - resources:
              kinds: [Pod]
      validate:
        message: "Every container must set resources.requests.cpu, resources.requests.memory, resources.limits.cpu and resources.limits.memory."
        foreach:
          - list: "request.object.spec.containers"
            deny:
              conditions:
                any:
                  - key: "{{ element.resources.requests.cpu    || '' }}"
                    operator: Equals
                    value: ""
                  - key: "{{ element.resources.requests.memory || '' }}"
                    operator: Equals
                    value: ""
                  - key: "{{ element.resources.limits.cpu      || '' }}"
                    operator: Equals
                    value: ""
                  - key: "{{ element.resources.limits.memory   || '' }}"
                    operator: Equals
                    value: ""
```

The `|| ''` default converts a missing field to an empty string, which is then matched against `""`. Any absent value triggers the denial.

#### Test

```bash
# REJECTED — no resources block at all
kubectl run test-no-resources --image=nginx:1.27 -n kyverno-test \
  --overrides='{"spec":{"containers":[{"securityContext":{"runAsNonRoot":true}}],...}}'
```

```
Error from server: admission webhook "validate.kyverno.svc-fail" denied the request:
resource Pod/kyverno-test/test-no-resources was blocked due to the following policies
require-resource-requests-limits:
  check-resources: 'validation failure: Every container must set resources.requests.cpu,
  resources.requests.memory, resources.limits.cpu and resources.limits.memory.'
```

```bash
# ALLOWED — all four policies satisfied
kubectl run test-compliant --image=nginx:1.27 -n kyverno-test \
  --overrides='{
    "spec":{
      "containers":[{
        "name":"test-compliant","image":"nginx:1.27",
        "resources":{"requests":{"cpu":"50m","memory":"64Mi"},"limits":{"cpu":"100m","memory":"128Mi"}},
        "securityContext":{"runAsNonRoot":true,"runAsUser":101,"allowPrivilegeEscalation":false}
      }],
      "securityContext":{"runAsNonRoot":true}
    }}'
# → pod/test-compliant created
```

---

#### Final policy status

```bash
kubectl get clusterpolicies
```

```
NAME                               ADMISSION   BACKGROUND   READY   AGE   VALIDATE   MESSAGE
disallow-latest-tag                true        true         True    3m    1          Ready
disallow-privileged-containers     true        true         True    3m    1          Ready
require-resource-requests-limits   true        true         True    3m    1          Ready
require-run-as-non-root            true        true         True    3m    1          Ready
```

**Result:**

- Kyverno v1.19.2 runs as four controllers in the `kyverno` namespace, all healthy.
- Four `ClusterPolicy` objects with `validationFailureAction: Enforce` are active across the entire cluster.
- Every test violation was blocked at admission with a precise error message identifying the failing policy and rule.
- The portfolio API and frontend Deployments already comply with all four policies: they use explicit image tags, no privileged containers, `runAsNonRoot: true`, and full resource requests/limits — zero violations.

---

### 176. Test a non-compliant Deployment

**Objective:** Submit a Deployment that intentionally violates all four Kyverno policies in a single manifest, verify that the admission webhook rejects it, and confirm that nothing was persisted to the cluster.

#### Non-compliant manifest — `k8s/test-non-compliant-deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: non-compliant-app
  namespace: devsecops-portfolio
spec:
  replicas: 1
  selector:
    matchLabels:
      app: non-compliant-app
  template:
    metadata:
      labels:
        app: non-compliant-app
    spec:
      containers:
        - name: non-compliant-app
          image: nginx:latest          # 172 – forbidden :latest tag
          ports:
            - containerPort: 80
          securityContext:
            privileged: true           # 173 – privileged container
                                       # 174 – runAsNonRoot absent
                                       # 175 – no resources block
```

Four violations in one spec:

| # | Field | Violation |
|---|---|---|
| 172 | `image: nginx:latest` | `:latest` tag is non-reproducible |
| 173 | `privileged: true` | grants full host kernel access |
| 174 | `runAsNonRoot` absent | container defaults to running as root |
| 175 | `resources` absent | no requests or limits defined |

#### Apply and observe rejection

```bash
kubectl apply -f k8s/test-non-compliant-deployment.yaml
```

**Output:**

```
Error from server: error when creating "k8s/test-non-compliant-deployment.yaml":
admission webhook "validate.kyverno.svc-fail" denied the request:
resource Deployment/devsecops-portfolio/non-compliant-app was blocked due to the following policies

disallow-latest-tag:
  autogen-check-image-tag: 'validation failure: Image must not use the '':latest'' tag.
  Specify an explicit version tag or digest.'

disallow-privileged-containers:
  autogen-check-privileged: 'validation failure: Containers must not set
  securityContext.privileged=true.'

require-resource-requests-limits:
  autogen-check-resources: 'validation failure: Every container must set
  resources.requests.cpu, resources.requests.memory, resources.limits.cpu
  and resources.limits.memory.'

require-run-as-non-root:
  autogen-check-run-as-non-root: 'validation error: Pod must set
  securityContext.runAsNonRoot=true (at pod or container level).
  rule autogen-check-run-as-non-root[0] failed at path
    /spec/template/spec/securityContext/runAsNonRoot/
  rule autogen-check-run-as-non-root[1] failed at path
    /spec/template/spec/containers/0/securityContext/runAsNonRoot/'
```

#### Confirm nothing was persisted

```bash
kubectl get deployment non-compliant-app -n devsecops-portfolio
```

```
Error from server (NotFound): deployments.apps "non-compliant-app" not found
```

**Result:**

- All four policies triggered simultaneously in a single admission request.
- The Deployment was rejected before reaching etcd — no object was created, no pods were scheduled.
- Kyverno's **auto-generation** (`autogen-` prefix on the rule names) automatically extended the Pod-level policies to Deployment pod templates — no extra rules were needed to cover Deployments, DaemonSets, or StatefulSets.
- Each rejection message names the exact policy, the rule, and the JSON path where the violation was found, making remediation straightforward for developers.

---

### 177. OPA Gatekeeper — rewriting disallow-latest-tag and comparison with Kyverno

**Objective:** Rewrite the `disallow-latest-tag` policy using OPA Gatekeeper to understand its two-object model and Rego language, then compare the two engines on the dimensions that matter for a production choice.

---

#### Install Gatekeeper

```bash
helm repo add gatekeeper https://open-policy-agent.github.io/gatekeeper/charts
helm repo update gatekeeper

helm install gatekeeper gatekeeper/gatekeeper \
  --namespace gatekeeper-system \
  --create-namespace \
  --version 3.17.1 \
  --set replicas=1 \
  --set controllerManager.resources.requests.cpu=50m \
  --set controllerManager.resources.requests.memory=128Mi \
  --set controllerManager.resources.limits.cpu=500m \
  --set controllerManager.resources.limits.memory=512Mi \
  --set audit.resources.requests.cpu=50m \
  --set audit.resources.requests.memory=64Mi \
  --set audit.resources.limits.cpu=200m \
  --set audit.resources.limits.memory=256Mi
```

```bash
kubectl get pods -n gatekeeper-system
```

```
NAME                                             READY   STATUS    RESTARTS   AGE
gatekeeper-audit-8c4fc6dcc-vv75m                 1/1     Running   0          45s
gatekeeper-controller-manager-579d8876b4-s7jzz   1/1     Running   0          45s
```

---

#### How Gatekeeper policies work

Gatekeeper requires **two separate objects** for every policy:

```
ConstraintTemplate  →  defines the CRD kind + Rego logic (compiled once)
       ↓
  Constraint         →  an instance: sets scope, namespaces, parameters
```

The `ConstraintTemplate` registers a new Custom Resource Definition on the cluster (here: `DisallowLatestTag`). The `Constraint` is then an instance of that CRD with its match rules.

---

#### Manifest — `k8s/gatekeeper-disallow-latest.yaml`

```yaml
# ── 1. ConstraintTemplate — Rego logic + CRD schema ──────────
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: disallowlatesttag
spec:
  crd:
    spec:
      names:
        kind: DisallowLatestTag
      validation:
        openAPIV3Schema:
          type: object
          properties:
            message:
              type: string
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package disallowlatesttag

        # Block explicit :latest tag
        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          image     := container.image
          endswith(image, ":latest")
          msg := sprintf(
            "container '%v' uses image '%v' — the ':latest' tag is not allowed. Use an explicit version tag or digest.",
            [container.name, image]
          )
        }

        # Block images with no tag at all (defaults to :latest on pull)
        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          image     := container.image
          name_part := split(image, "/")[count(split(image, "/")) - 1]
          not contains(name_part, ":")
          msg := sprintf(
            "container '%v' uses image '%v' with no tag — this defaults to ':latest'. Specify an explicit version tag or digest.",
            [container.name, image]
          )
        }
---
# ── 2. Constraint — scope and enforcement ────────────────────
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: DisallowLatestTag
metadata:
  name: disallow-latest-tag
spec:
  enforcementAction: deny
  match:
    kinds:
      - apiGroups: [""]
        kinds: ["Pod"]
    excludedNamespaces:
      - kube-system
      - kyverno
      - gatekeeper-system
      - cert-manager
```

---

#### Test results

```bash
# REJECTED — explicit :latest tag
kubectl run gk-test-latest --image=nginx:latest --namespace=default ...
```

```
Error from server (Forbidden): admission webhook "validation.gatekeeper.sh"
denied the request: [disallow-latest-tag] container 'gk-test-latest' uses
image 'nginx:latest' — the ':latest' tag is not allowed.
Use an explicit version tag or digest.
```

```bash
# REJECTED — no tag at all (defaults to :latest)
kubectl run gk-test-notag --image=nginx --namespace=default ...
```

```
Error from server (Forbidden): admission webhook "validation.gatekeeper.sh"
denied the request: [disallow-latest-tag] container 'gk-test-notag' uses
image 'nginx' with no tag — this defaults to ':latest'.
Specify an explicit version tag or digest.
```

```bash
# ALLOWED — explicit pinned tag
kubectl run gk-test-pinned --image=nginx:1.27 --namespace=default ...
# → pod/gk-test-pinned created
```

```bash
kubectl get disallowlatesttag
```

```
NAME                  ENFORCEMENT-ACTION   TOTAL-VIOLATIONS
disallow-latest-tag   deny                 4
```

The `TOTAL-VIOLATIONS: 4` count comes from the **background audit**: Gatekeeper continuously scans the existing cluster state and surfaces existing violations in `ConstraintPodStatus` objects, even for resources that pre-date the policy.

---

#### Kyverno vs OPA Gatekeeper — comparison

| Dimension | Kyverno | OPA Gatekeeper |
|---|---|---|
| **Policy language** | YAML (JMESPath / CEL expressions, `anyPattern`, `foreach`) | Rego (purpose-built logic language from OPA) |
| **Objects per policy** | 1 — `ClusterPolicy` bundles match, exclude, and rules | 2 — `ConstraintTemplate` (Rego + CRD) + `Constraint` (instance) |
| **Learning curve** | Low — YAML-native, readable by anyone who knows Kubernetes | High — Rego is a declarative query language with its own mental model |
| **Auto-generation** | Yes — Pod rules automatically extend to Deployment, DaemonSet, StatefulSet via `autogen` | No — must write separate rules or use `expand.gatekeeper.sh` |
| **Mutation** | Yes — `MutatingPolicy` can add defaults (e.g. inject labels) | Yes — via `Assign` / `AssignMetadata` mutation objects |
| **Background audit** | Yes — `PolicyReport` and `ClusterPolicyReport` | Yes — built-in audit controller, results in `ConstraintPodStatus` |
| **External data** | Via `ConfigMap` or HTTP call in Rego | Via `ExternalData` provider (HTTP) |
| **Policy exceptions** | `PolicyException` object | `excludedNamespaces` in Constraint + CEL expressions |
| **Expressiveness** | Sufficient for most security policies | Full Turing-complete logic — handles complex cross-resource queries |
| **Ecosystem** | Kyverno Policy Library (100+ ready policies) | OPA Hub + Gatekeeper Policy Library |
| **Error messages** | Auto-generated from `message` field | Fully custom — written in Rego with `sprintf` |
| **Community** | CNCF Graduated | CNCF Graduated (OPA) |

#### When to choose each

**Kyverno** is the right default for most teams: one YAML object, no new language to learn, auto-gen covers Deployments automatically, and the built-in policy library covers the most common security controls. Policies read like Kubernetes manifests, which makes code review straightforward.

**Gatekeeper** is the better choice when policy logic is complex — for example, cross-referencing two resource types, enforcing label taxonomy rules, or when the team already uses OPA for other systems (Terraform, microservice authz) and wants a single policy language across the stack. The two-object model and Rego syntax have a higher upfront cost but offer more power for non-trivial rules.

For this portfolio, Kyverno covers all required policies (172–176) with less operational overhead. Gatekeeper's `disallow-latest-tag` rewrite demonstrates that both engines enforce the same semantics — the choice is an engineering trade-off, not a correctness question.

---

## XXXI. Advanced secret management

### 178. Install HashiCorp Vault

**Objective:** Deploy Vault inside the cluster as a secrets backend. Use dev mode for the lab (auto-unsealed, in-memory) with a fixed root token, so the focus stays on the secret management workflow rather than the operational unsealing ceremony.

#### Add Helm repo and install

```bash
helm repo add hashicorp https://helm.releases.hashicorp.com
helm repo update hashicorp
```

Helm values — `k8s/vault-install-values.yaml`:

```yaml
server:
  dev:
    enabled: true
    devRootToken: root     # fixed root token for the lab
  resources:
    requests:
      cpu: 100m
      memory: 128Mi
    limits:
      cpu: 500m
      memory: 256Mi

injector:
  enabled: false   # Vault Agent Injector not used — direct Kubernetes auth

ui:
  enabled: true
```

```bash
helm install vault hashicorp/vault \
  --namespace vault \
  --create-namespace \
  --version 0.28.1 \
  -f k8s/vault-install-values.yaml
```

#### Verify

```bash
kubectl get pods -n vault
```

```
NAME      READY   STATUS    RESTARTS   AGE
vault-0   1/1     Running   0          11m
```

```bash
kubectl exec -n vault vault-0 -- vault status
```

```
Key             Value
---             -----
Seal Type       shamir
Initialized     true
Sealed          false
Total Shares    1
Threshold       1
Version         1.17.2
Build Date      2024-07-05T15:19:12Z
Storage Type    inmem
Cluster Name    vault-cluster-453cd51b
Cluster ID      eb5701a1-eb7d-27c8-1148-4194daa1d271
HA Enabled      false
```

Vault is initialized, unsealed, and ready. Dev mode starts with a single unseal key and a root token — the same token is reused on every restart, which is acceptable for a lab cluster.

#### Kubernetes auth method

Vault's Kubernetes auth method lets pods authenticate using their ServiceAccount JWT token — no static credentials needed.

```bash
# Enable Kubernetes auth
kubectl exec -n vault vault-0 -- vault auth enable kubernetes

# Point Vault at the cluster API server
kubectl exec -n vault vault-0 -- vault write auth/kubernetes/config \
  kubernetes_host="https://kubernetes.default.svc.cluster.local:443"
```

```bash
kubectl exec -n vault vault-0 -- vault auth list
```

```
Path           Type          Accessor                    Description                Version
----           ----          --------                    -----------                -------
kubernetes/    kubernetes    auth_kubernetes_d971f1f4    n/a                        n/a
token/         token         auth_token_6a2192af         token based credentials    n/a
```

---

### 179. Store an API secret in Vault

**Objective:** Store the API's sensitive credentials in Vault under a structured path, define a least-privilege policy granting the API service account read-only access, and bind the policy to `portfolio-sa` via a Kubernetes auth role. Verify the full flow: SA JWT → Vault token → secret retrieval.

#### Configuration script — `k8s/vault-config.sh`

The full idempotent script is at `k8s/vault-config.sh`. Key steps:

**Step 1 — Store API credentials**

```bash
vault kv put secret/devsecops-portfolio/api \
  NODE_ENV="production" \
  AWS_ACCESS_KEY_ID="AKIAIOSFODNN7EXAMPLE" \
  AWS_SECRET_ACCESS_KEY="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
```

**Step 2 — Store PostgreSQL credentials**

```bash
vault kv put secret/devsecops-portfolio/postgres \
  POSTGRES_USER="portfolio" \
  POSTGRES_PASSWORD="portfolio_pass" \
  POSTGRES_DB="portfolio" \
  DATABASE_URL="postgresql://portfolio:portfolio_pass@postgres:5432/portfolio"
```

**Step 3 — Least-privilege policy**

```bash
vault policy write devsecops-portfolio-api - <<'POLICY'
path "secret/data/devsecops-portfolio/api" {
  capabilities = ["read"]
}
path "secret/data/devsecops-portfolio/postgres" {
  capabilities = ["read"]
}
path "secret/metadata/devsecops-portfolio/*" {
  capabilities = ["list"]
}
POLICY
```

**Step 4 — Kubernetes role binding**

```bash
vault write auth/kubernetes/role/devsecops-portfolio-api \
  bound_service_account_names="portfolio-sa" \
  bound_service_account_namespaces="devsecops-portfolio" \
  policies="devsecops-portfolio-api" \
  ttl="1h"
```

---

#### Verification

**Secret stored and readable:**

```bash
kubectl exec -n vault vault-0 -- vault kv get secret/devsecops-portfolio/api
```

```
=========== Secret Path ===========
secret/data/devsecops-portfolio/api

======= Metadata =======
Key                Value
---                -----
created_time       2026-12-12T22:15:30.031229644Z
custom_metadata    <nil>
deletion_time      n/a
destroyed          false
version            4

============ Data ============
Key                      Value
---                      -----
AWS_ACCESS_KEY_ID        AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY    wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
NODE_ENV                 production
```

**Policy bound to ServiceAccount:**

```bash
kubectl exec -n vault vault-0 -- vault read auth/kubernetes/role/devsecops-portfolio-api
```

```
Key                                         Value
---                                         -----
alias_name_source                           serviceaccount_uid
bound_service_account_names                 [portfolio-sa]
bound_service_account_namespace_selector    n/a
bound_service_account_namespaces            [devsecops-portfolio]
policies                                    [devsecops-portfolio-api]
token_bound_cidrs                           []
token_explicit_max_ttl                      0s
token_max_ttl                               0s
token_no_default_policy                     false
token_num_uses                              0
token_period                                0s
token_policies                              [devsecops-portfolio-api]
token_ttl                                   1h
token_type                                  default
ttl                                         1h
```

**End-to-end authentication test from inside the cluster:**

A pod using `vault-test-sa` (bound to the same policy) performs the complete auth flow:

```
Step 1: POST /v1/auth/kubernetes/login  (SA JWT → Vault token)
Step 2: GET  /v1/secret/data/devsecops-portfolio/api  (Vault token → secret)
Step 3: GET  /v1/secret/data/devsecops-portfolio/postgres
```

**Output:**

```
=== Step 1: Authenticate with Vault using Kubernetes auth ===
"client_token":"<vault-token-redacted>"

=== Step 2: Read API secret from Vault ===
  AWS_ACCESS_KEY_ID     = AKIA****MPLE
  AWS_SECRET_ACCESS_KEY = wJal****EKEY
  NODE_ENV              = prod****tion

=== Step 3: Read PostgreSQL secret from Vault ===
  POSTGRES_USER         = port****lio
  POSTGRES_PASSWORD     = port****ass
  DATABASE_URL          = post****lio
```

**Result:**

- Vault runs in the `vault` namespace, unsealed, with a KV-v2 engine at `secret/`.
- API credentials are stored at `secret/devsecops-portfolio/api`, PostgreSQL credentials at `secret/devsecops-portfolio/postgres`.
- The `devsecops-portfolio-api` policy grants `read` on both secret paths and `list` on the namespace — nothing more.
- The Kubernetes auth role binds that policy exclusively to `portfolio-sa` in `devsecops-portfolio` with a 1-hour token TTL.
- A pod inside the cluster can exchange its SA JWT for a short-lived Vault token and read its own secrets — no static credentials are ever stored in a Kubernetes Secret or ConfigMap.

**Comparison with Kubernetes Secrets:**

| | Kubernetes Secret | Vault |
|---|---|---|
| Storage | etcd (base64, optionally encrypted) | Vault backend (AES-256 at rest) |
| Access control | RBAC on the Secret object | Fine-grained policy per path and operation |
| Rotation | Manual re-apply | Dynamic secrets or versioned KV with lease |
| Audit log | Kubernetes audit log | Vault audit device (file, syslog, socket) |
| Leasing / TTL | None | Per-token and per-secret TTL |
| Cross-cluster | Not natively | Single Vault cluster serves multiple k8s clusters |

---

### 180. Install External Secrets Operator

**Objective:** Install the External Secrets Operator (ESO) so that secrets stored in Vault or in Floci's Secrets Manager can be reconciled into native Kubernetes `Secret` objects without any manual `kubectl create secret` step.

ESO is made of three controllers plus the `external-secrets.io` CRDs: the main controller, an admission webhook, and a certificate controller. On the 2-CPU / 3.8 GB lab VM each controller runs with one replica and modest resource requests.

#### Helm values — `k8s/eso-install-values.yaml`

```yaml
replicaCount: 1

# The AWS provider has no endpoint field in the SecretStore spec: the endpoint
# is configured on the controller with the SDK's service-specific env vars.
# Both AWS Secrets Manager and STS calls are redirected to the in-cluster
# Floci emulator; EC2 metadata probing is disabled so the controller never
# tries to reach the real AWS.
extraEnv:
  - name: AWS_SECRETSMANAGER_ENDPOINT
    value: http://floci.floci.svc.cluster.local:4566
  - name: AWS_STS_ENDPOINT
    value: http://floci.floci.svc.cluster.local:4566
  - name: AWS_EC2_METADATA_DISABLED
    value: "true"

resources:
  requests:
    cpu: 50m
    memory: 96Mi
  limits:
    cpu: 300m
    memory: 256Mi

webhook:
  replicaCount: 1
  resources:
    requests:
      cpu: 25m
      memory: 32Mi
    limits:
      cpu: 200m
      memory: 128Mi

certController:
  replicaCount: 1
  resources:
    requests:
      cpu: 25m
      memory: 32Mi
    limits:
      cpu: 200m
      memory: 128Mi
```

#### Install

```bash
helm repo add external-secrets https://charts.external-secrets.io
helm repo update external-secrets

helm upgrade --install external-secrets external-secrets/external-secrets \
  --namespace external-secrets \
  --create-namespace \
  --version 2.15.0 \
  -f k8s/eso-install-values.yaml \
  --wait
```

#### Verify

```bash
kubectl get pods -n external-secrets
helm list -n external-secrets
```

```text
NAME                                                READY   STATUS    RESTARTS   AGE
external-secrets-74d84d48f7-z58gd                   1/1     Running   0          8m45s
external-secrets-cert-controller-74cb667d85-nht5n   1/1     Running   0          15m
external-secrets-webhook-65d7bb7fc5-k7jxc           1/1     Running   0          15m
```

```text
NAME            	NAMESPACE       	REVISION	STATUS  	CHART                  	APP VERSION
external-secrets	external-secrets	2       	deployed	external-secrets-2.15.0	v2.15.0
```

The CRDs `ExternalSecret`, `SecretStore`, `ClusterSecretStore` and `PushSecret` are installed automatically by the chart (`installCRDs: true`). Both `external-secrets.io/v1` and the deprecated `v1beta1` versions are served; the manifests in this portfolio use `v1`.

**Result:**

- ESO v2.15.0 runs as three healthy pods in the `external-secrets` namespace.
- The controller is already configured to reach Floci for the AWS provider (task 182); the Vault provider is configured per-store (task 181).
- No application manifest contains a static Vault token: authentication is delegated to Kubernetes ServiceAccount tokens.

---

### 181. Synchronize the Vault secret to a Kubernetes Secret used by the API

**Objective:** Create a `SecretStore` backed by Vault and an `ExternalSecret` that materialises the Vault KV entry `secret/devsecops-portfolio/api` into the existing `api-secret` Kubernetes Secret consumed by the API Deployment.

#### Authentication model

The Vault Kubernetes auth method is already enabled and the role `devsecops-portfolio-api` is bound to `portfolio-sa` in the `devsecops-portfolio` namespace (task 179). The `SecretStore` references that ServiceAccount; ESO requests a short-lived token via the TokenRequest API, exchanges it with Vault, and receives a Vault token carrying only the `devsecops-portfolio-api` policy (read on the API and PostgreSQL paths).

#### Manifest — `k8s/eso-vault.yaml`

```yaml
apiVersion: external-secrets.io/v1
kind: SecretStore
metadata:
  name: vault-backend
  namespace: devsecops-portfolio
  labels:
    app: portfolio
    project: devsecops-portfolio
spec:
  provider:
    vault:
      server: http://vault.vault.svc.cluster.local:8200
      path: secret
      version: v2
      auth:
        kubernetes:
          mountPath: kubernetes
          role: devsecops-portfolio-api
          serviceAccountRef:
            name: portfolio-sa
---
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: api-secret
  namespace: devsecops-portfolio
  labels:
    app: api
    project: devsecops-portfolio
spec:
  refreshInterval: 1m
  secretStoreRef:
    name: vault-backend
    kind: SecretStore
  target:
    name: api-secret
    creationPolicy: Owner
    deletionPolicy: Retain
  dataFrom:
    - extract:
        key: devsecops-portfolio/api
```

`dataFrom.extract` creates one key in the Kubernetes Secret for every property stored in Vault (`NODE_ENV`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`).

#### Apply

The Secret used to be created imperatively in task 148. It is deleted once so that ESO can take ownership and add its controller owner reference:

```bash
kubectl delete secret api-secret -n devsecops-portfolio --ignore-not-found
kubectl apply -f k8s/eso-vault.yaml
```

The API Deployment does **not** change: it already references `api-secret` via `envFrom`.

```yaml
envFrom:
  - configMapRef:
      name: api-config
  - secretRef:
      name: api-secret
  - secretRef:
      name: postgres-secret
  - secretRef:
      name: floci-secret    # added in task 182
```

#### Verify

```bash
kubectl get secretstore,externalsecret -n devsecops-portfolio
kubectl get secret api-secret -n devsecops-portfolio
kubectl describe externalsecret api-secret -n devsecops-portfolio
```

```text
NAME                                                   AGE     STATUS   CAPABILITIES   READY
secretstore.external-secrets.io/vault-backend          8m38s   Valid    ReadWrite      True

NAME                                              STORETYPE     STORE           REFRESH INTERVAL   STATUS         READY   LAST SYNC
externalsecret.external-secrets.io/api-secret     SecretStore   vault-backend   1m                 SecretSynced   True    37s
```

```text
NAME        TYPE     DATA   AGE
api-secret  Opaque   3      9s
```

```text
Status:
  Binding:
    Name:  api-secret
  Conditions:
    Message:  secret synced
    Reason:   SecretSynced
    Status:   True
    Type:     Ready
  Refresh Time:  2026-12-12T22:48:36Z
Events:
  Normal  Created  external-secrets  secret created
```

The keys inside the pod confirm that the Secret is the one Vault produced:

```bash
kubectl exec -n devsecops-portfolio \
  $(kubectl get pod -n devsecops-portfolio -l app=api \
    -o jsonpath='{.items[0].metadata.name}') \
  -- env | grep -E '^(AWS_|NODE_ENV)'
```

```text
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
NODE_ENV=production
```

**Result:**

- ESO created and now owns `api-secret`; the API consumes it exactly as before.
- The Secret is refreshed from Vault every 60 seconds; drift between Vault and the cluster is reconciled automatically.
- No static Vault credential is stored in the cluster: ESO authenticates with the `portfolio-sa` ServiceAccount token and the least-privilege Vault role.
- The SecretStore reports `Valid` and the ExternalSecret reports `SecretSynced / Ready=True`.

---

### 182. Also synchronize a secret from Floci Secrets Manager

**Objective:** Add a second backend to ESO — the AWS Secrets Manager emulator exposed by Floci — and materialise a secret from it as a native Kubernetes Secret consumed by the API.

#### Deploy Floci in the cluster — `k8s/floci.yaml`

The Floci container is normally started by Docker Compose on the host, but the ESO controller runs inside K3s and needs a stable in-cluster endpoint. Floci is therefore deployed as a small Stateful-like workload with a `PersistentVolumeClaim` for `/app/data`.

Two details matter:

1. The upstream image runs as root. To satisfy the Kyverno `require-run-as-non-root` policy, the pod runs as UID/GID `1000` and the PVC is mounted with `fsGroup: 1000`, which makes `/app/data` writable.
2. Kubernetes normally injects `FLOCI_SERVICE_HOST` and `FLOCI_PORT=tcp://…` for a Service named `floci`. SmallRye Config maps `FLOCI_PORT` onto the integer `floci.port` property, which crashes the emulator at boot. `enableServiceLinks: false` disables those injected variables.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: floci
  labels:
    project: devsecops-portfolio
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: floci-data
  namespace: floci
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: floci
  namespace: floci
spec:
  replicas: 1
  selector:
    matchLabels:
      app: floci
  strategy:
    type: Recreate
  template:
    metadata:
      labels:
        app: floci
    spec:
      enableServiceLinks: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        fsGroup: 1000
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: floci
          image: floci/floci:2.6.0
          ports:
            - name: http
              containerPort: 4566
          env:
            - name: FLOCI_HOSTNAME
              value: floci.floci.svc.cluster.local
            - name: FLOCI_STORAGE_MODE
              value: persistent
            - name: FLOCI_STORAGE_PERSISTENT_PATH
              value: /app/data
            - name: FLOCI_SECURITY_ALLOW_UNSAFE_NETWORK_EXPOSURE
              value: "true"
          volumeMounts:
            - name: data
              mountPath: /app/data
            - name: tmp
              mountPath: /tmp
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            runAsNonRoot: true
            runAsUser: 1000
            capabilities:
              drop: ["ALL"]
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: 500m
              memory: 512Mi
          readinessProbe:
            httpGet:
              path: /_localstack/health
              port: 4566
            initialDelaySeconds: 5
            periodSeconds: 5
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: floci-data
        - name: tmp
          emptyDir: {}
---
apiVersion: v1
kind: Service
metadata:
  name: floci
  namespace: floci
spec:
  selector:
    app: floci
  ports:
    - name: http
      port: 4566
      targetPort: 4566
```

```bash
kubectl apply -f k8s/floci.yaml
kubectl rollout status deployment/floci -n floci
```

```text
NAME                        READY   STATUS    RESTARTS   AGE
pod/floci-bf66cc8bc-8dl2h   1/1     Running   0          9m53s

NAME    TYPE        CLUSTER-IP    PORT(S)    AGE
floci   ClusterIP   10.43.96.6    4566/TCP   13m
```

#### Create the secret in Floci Secrets Manager — `k8s/floci-secret-config.sh`

The standard Floci image does not contain a shell or the AWS CLI, so the script opens a short-lived port-forward and drives the emulator from the host with the real AWS CLI:

```bash
kubectl port-forward -n floci svc/floci 4566:4566 &
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1

aws --endpoint-url http://127.0.0.1:4566 secretsmanager create-secret \
  --name devsecops-portfolio/floci \
  --secret-string '{"FLOCI_ENABLED":"true","FLOCI_ENDPOINT":"http://floci.floci.svc.cluster.local:4566","AWS_REGION":"us-east-1","FLOCI_S3_BUCKET":"devsecops-portfolio-bucket","FLOCI_SQS_QUEUE_NAME":"contact-notifications"}'
```

```bash
./k8s/floci-secret-config.sh
```

```text
▶ Upserting Secrets Manager secret devsecops-portfolio/floci ...
✓ Secret created
{
    "Name": "devsecops-portfolio/floci",
    "ARN": "arn:aws:secretsmanager:us-east-1:000000000000:secret:devsecops-portfolio/floci-Q6SAV5",
    "VersionIdsToStages": {
        "4b8bf4f8-d5d4-4a7c-8c6d-082c4d48621f": ["AWSCURRENT"]
    }
}
```

#### ESO SecretStore + ExternalSecret — `k8s/eso-floci.yaml`

The ESO AWS provider does not expose an `endpoint` field in the `SecretStore` spec. The endpoint is therefore set on the ESO controller with `AWS_SECRETSMANAGER_ENDPOINT` and `AWS_STS_ENDPOINT` (see `k8s/eso-install-values.yaml`). The store itself only declares the region, the service and the static Floci credentials.

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: floci-credentials
  namespace: devsecops-portfolio
type: Opaque
stringData:
  access-key-id: test
  secret-access-key: test
---
apiVersion: external-secrets.io/v1
kind: SecretStore
metadata:
  name: floci-secretsmanager
  namespace: devsecops-portfolio
spec:
  provider:
    aws:
      service: SecretsManager
      region: us-east-1
      auth:
        secretRef:
          accessKeyIDSecretRef:
            name: floci-credentials
            key: access-key-id
          secretAccessKeySecretRef:
            name: floci-credentials
            key: secret-access-key
---
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: floci-secret
  namespace: devsecops-portfolio
spec:
  refreshInterval: 1m
  secretStoreRef:
    name: floci-secretsmanager
    kind: SecretStore
  target:
    name: floci-secret
    creationPolicy: Owner
    deletionPolicy: Retain
  dataFrom:
    - extract:
        key: devsecops-portfolio/floci
```

```bash
kubectl apply -f k8s/eso-floci.yaml
```

```text
NAME                                                   STATUS   CAPABILITIES   READY
secretstore.external-secrets.io/floci-secretsmanager   Valid    ReadWrite      True

NAME                                              STORETYPE     STORE                  REFRESH INTERVAL   STATUS         READY
externalsecret.external-secrets.io/floci-secret   SecretStore   floci-secretsmanager   1m                 SecretSynced   True
```

```bash
kubectl get secret floci-secret -n devsecops-portfolio -o jsonpath='{.data}' \
  | python3 -c 'import json,sys; print("\n".join(sorted(json.load(sys.stdin))))'
```

```text
AWS_REGION
FLOCI_ENABLED
FLOCI_ENDPOINT
FLOCI_S3_BUCKET
FLOCI_SQS_QUEUE_NAME
```

The API Deployment now consumes the synced Secret next to the Vault and PostgreSQL secrets:

```yaml
envFrom:
  - configMapRef:
      name: api-config
  - secretRef:
      name: api-secret
  - secretRef:
      name: postgres-secret
  - secretRef:
      name: floci-secret
```

A NetworkPolicy was added so the API can reach Floci on port `4566`:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-to-floci
  namespace: devsecops-portfolio
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: floci
      ports:
        - port: 4566
          protocol: TCP
```

The running API pod confirms both the SyncedSecret values and reachability:

```bash
kubectl exec -n devsecops-portfolio <api-pod> -- env | grep -E '^(AWS_|FLOCI_)'
```

```text
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_REGION=us-east-1
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
FLOCI_ENABLED=true
FLOCI_ENDPOINT=http://floci.floci.svc.cluster.local:4566
FLOCI_S3_BUCKET=devsecops-portfolio-bucket
FLOCI_SQS_QUEUE_NAME=contact-notifications
```

```bash
kubectl exec -n devsecops-portfolio <api-pod> -- node -e \
  "fetch('http://floci.floci.svc.cluster.local:4566/_localstack/health').then(r=>r.text()).then(console.log)"
```

```json
{"status":"UP","cloud":"aws","services":{"ssm":"running","sqs":"running","s3":"running", ...}}
```

**Result:**

- Floci 2.6.0 runs in its own namespace with a persistent volume and health probes.
- The `devsecops-portfolio/floci` secret is stored in Floci's Secrets Manager and synced every minute by ESO into the `floci-secret` Kubernetes Secret.
- The API receives the Floci endpoint, bucket and queue names through `envFrom`; it can reach the emulator through the new NetworkPolicy.
- The same ESO controller now reconciles two different providers (Vault and AWS Secrets Manager) with two namespaced `SecretStore` objects.

---

### 183. Test Sealed Secrets

**Objective:** Encrypt a Kubernetes Secret with Sealed Secrets so that only the ciphertext is committed to Git, while the in-cluster controller can decrypt it into a normal Kubernetes Secret.

#### Install the controller

The historical Bitnami Helm repository for Sealed Secrets is no longer published, so the upstream release manifest is vendored as `k8s/sealed-secrets-controller.yaml` (v0.41.2) with `resources.requests`/`limits` added so that it passes the Kyverno `require-resource-requests-limits` policy. The controller already runs as non-root with a read-only root filesystem.

```bash
kubectl apply -f k8s/sealed-secrets-controller.yaml
kubectl rollout status deployment/sealed-secrets-controller -n kube-system
```

```text
NAME                                         READY   STATUS    RESTARTS   AGE
sealed-secrets-controller-68f7c96f6b-7ttkp   1/1     Running   0          3m10s
```

#### Install the kubeseal client

```bash
curl -fsSL -o kubeseal.tar.gz \
  https://github.com/bitnami-labs/sealed-secrets/releases/download/v0.41.2/kubeseal-0.41.2-linux-amd64.tar.gz
tar -xzf kubeseal.tar.gz kubeseal
install -m 0755 kubeseal "$HOME/.local/bin/kubeseal"
kubeseal --version
```

```text
kubeseal version: 0.41.2
```

#### Generate the sealed manifest

`kubeseal` fetches the controller's public certificate and encrypts the Secret. The plaintext Secret never needs to be written to disk.

```bash
kubeseal --fetch-cert \
  --controller-name sealed-secrets-controller \
  --controller-namespace kube-system > /tmp/sealed-secrets-cert.pem

kubectl create secret generic demo-sealed-secret \
  --namespace devsecops-portfolio \
  --from-literal=DEMO_API_TOKEN='s3cr3t-demo-token-2026' \
  --dry-run=client -o yaml \
  | kubeseal --cert /tmp/sealed-secrets-cert.pem --format yaml \
  > k8s/sealed-secret-demo.yaml
```

The committed file — `k8s/sealed-secret-demo.yaml` — contains only ciphertext:

```yaml
apiVersion: bitnami.com/v1alpha1
kind: SealedSecret
metadata:
  name: demo-sealed-secret
  namespace: devsecops-portfolio
spec:
  encryptedData:
    DEMO_API_TOKEN: AgCcxmr/XnEZjLLxyWn3PnVY6n/myUfcc9SfQ+FjfApJCYiGvQJlgKo3kpF1MO94Zpz0bD6S+Fbkape4dmii5i9IZKDak+KdtSk3snT6y2S/wUwJQFH+XLy0+pmK6HUIw6qkTjWNifIRQU89uBctHdf2q6uh6A71BjDfplZcsaYDn58xd/bKeucA/OymR4jFuzjRTNyV+4mTaHELdLHuYyvDYP2mdePc3x2W0e7pe3hc6fu2EHdIqvANQAgwChRt+NZeNshGItSJH/1h9JInzr8P85Wro1f7GgbGQjBSgSmXuld92NvJyJFEVw1W2erDKASBjout0oMVgO5juBh0zJuJZollCzLZp/oWRqbeLgWbNPK3/n/IIsSejX4mP7rLOesGv1lflcc4prMz1bRFD67CH3IDNIxfvvLpY2mxJz1sttSWRmSFtbZHikqW9oWZB61t2SCgvWOpgMk16ImR8IAIOd9OYlvGViP+A5XW3YdbzuOecCxAHTeA5nu2W4qxiBlaMrLhZeFdmwzKQOcsDG7aPBkUGjMTefDDNieyXFSHIYcy0dG0RllV4mBaEHUL+Zqq5x1+puKzK6kEGH2ZCB8Jd3CBJtIofA/Z3shypGgERGrWKzK4EGp8Bs4cN1j8S4/EleqE7hiH3sAH38DzsCRkH26fX5y9D5COPxa95QBoY3nN9tOAbv0ZVJ2KHNUY8j/kIWGysUELLu6zKfWb8WLRmim4+YpP
  template:
    metadata:
      name: demo-sealed-secret
      namespace: devsecops-portfolio
```

#### Apply and verify

```bash
kubectl apply -f k8s/sealed-secret-demo.yaml
kubectl get sealedsecret -n devsecops-portfolio
kubectl get secret demo-sealed-secret -n devsecops-portfolio \
  -o jsonpath='{.data.DEMO_API_TOKEN}' | base64 -d
```

```text
NAME                 AGE
demo-sealed-secret   2m15s

s3cr3t-demo-token-2026
```

**Result:**

- The SealedSecret CRD is applied from Git; the controller decrypts it into a normal `demo-sealed-secret` Secret in `devsecops-portfolio`.
- Only ciphertext is versioned: no manifest in the repository contains the plaintext value (it appears solely in the `kubectl create secret` example above, which is never applied or committed as a Secret).
- The keypair is cluster-specific and stored in `kube-system`; the same SealedSecret can only be decrypted by this controller. Re-sealing is required after a cluster rebuild or key rotation.
- `kubeseal` uses the default `strict` scope, binding the ciphertext to the exact secret name and namespace — it cannot be replayed into another namespace.

---

### 184. Rotate a secret and verify its refresh in the application

**Objective:** Rotate the API credential in Vault, let ESO refresh the Kubernetes Secret, and have Reloader restart the API pods so the new value is actually used by the running application.

#### Why Reloader is needed

The API consumes the Secret with `envFrom`. Environment variables are resolved only when the container starts: updating a Secret does not modify the environment of an already-running process. ESO can update the Secret, but a rollout is required for the pods to see the new value.

Reloader watches Secrets and restarts annotated Deployments when their content changes.

```bash
helm upgrade --install reloader stakater/reloader \
  --namespace reloader --create-namespace \
  --version 2.2.21 \
  --set reloader.deployment.resources.requests.cpu=10m \
  --set reloader.deployment.resources.requests.memory=32Mi \
  --set reloader.deployment.resources.limits.cpu=100m \
  --set reloader.deployment.resources.limits.memory=128Mi \
  --set reloader.readOnlyRootFileSystem=true \
  --set reloader.deployment.containerSecurityContext.allowPrivilegeEscalation=false \
  --set reloader.deployment.containerSecurityContext.capabilities.drop[0]=ALL \
  --wait
```

The annotation is set on the Deployment metadata (not on the pod template):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: devsecops-portfolio
  annotations:
    reloader.stakater.com/auto: "true"
spec:
  ...
```

#### Rotate the Vault value — `k8s/rotate-api-secret.sh`

```bash
kubectl exec -n vault vault-0 -- sh -c \
  'VAULT_ADDR=http://127.0.0.1:8200 VAULT_TOKEN=root vault kv patch \
     secret/devsecops-portfolio/api \
     AWS_SECRET_ACCESS_KEY=rotated-2026-EXAMPLE-AWS-SECRET-KEY'
```

The script performs the patch and then polls the whole chain: ExternalSecret `refreshTime`, Kubernetes Secret content, Reloader rollout, and the environment of the new API pods.

```bash
./k8s/rotate-api-secret.sh 'rotated-2026-EXAMPLE-AWS-SECRET-KEY'
```

```text
▶ Current Vault value:
wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

▶ Rotating AWS_SECRET_ACCESS_KEY in Vault ...
Secret Path:  secret/data/devsecops-portfolio/api
Metadata:     version 5

▶ New Vault version:
current_version         5

▶ Waiting for External Secrets Operator to refresh (refreshInterval: 1m) ...
✓ ESO synced at 2026-12-12T22:56:36Z (status: SecretSynced)

▶ Waiting for Reloader to roll the API Deployment ...
✓ Reloader restarted the API pods; pods now report the rotated value:
NAME                   READY   STATUS        RESTARTS   AGE
api-58fd6cfd5d-bp2nc   1/1     Running       0          30s
api-58fd6cfd5d-sl978   1/1     Running       0          16s

  AWS_SECRET_ACCESS_KEY=rotated-2026-EXAMPLE-AWS-SECRET-KEY
```

#### Verify independently

```bash
# 1 — Vault source of truth
kubectl exec -n vault vault-0 -- sh -c \
  'VAULT_ADDR=http://127.0.0.1:8200 VAULT_TOKEN=root vault kv get -field=AWS_SECRET_ACCESS_KEY secret/devsecops-portfolio/api'

# 2 — Kubernetes Secret refreshed by ESO
kubectl get secret api-secret -n devsecops-portfolio \
  -o jsonpath='{.data.AWS_SECRET_ACCESS_KEY}' | base64 -d; echo

# 3 — Application pod actually using the new value
kubectl exec -n devsecops-portfolio <new-api-pod> -- printenv AWS_SECRET_ACCESS_KEY

# 4 — Application still healthy after the rolling restart
curl -sk https://portfolio.local/api/health
```

```text
rotated-2026-EXAMPLE-AWS-SECRET-KEY
rotated-2026-EXAMPLE-AWS-SECRET-KEY
rotated-2026-EXAMPLE-AWS-SECRET-KEY
{"status":"ok","message":"API is running"}
```

**Result:**

- The Vault KV entry moved from version 4 to version 5 without touching any Kubernetes manifest or Git file.
- ESO reconciled the new value into `api-secret` within the 1-minute `refreshInterval`; the ExternalSecret reported `SecretSynced` and a new `Refresh Time`.
- Reloader detected the Secret update and performed a rolling restart; both new API pods report the rotated value.
- The application remained available (`/api/health` returns `200`) throughout the rolling update.
- Without Reloader, the same result is obtained with `kubectl rollout restart deployment/api -n devsecops-portfolio`; the restart step is inherent to `envFrom` consumption.

> **Policy note:** the first rotation rollout was blocked by the Kyverno and Gatekeeper `disallow-latest-tag` policies because the Deployment still used `:latest`. Both application Deployments were pinned to their immutable manifest digests (`image: sen5e1/...@sha256:...`), which satisfies the policies and makes the rollout reproducible.

---

### Comparison — Kubernetes Secret, Vault + External Secrets and Sealed Secrets

| Criterion | Kubernetes Secret (native) | Vault + External Secrets Operator | Sealed Secrets |
|---|---|---|---|
| **Source of truth** | The Secret object in etcd | Vault KV / dynamic engines | The SealedSecret manifest in Git |
| **At rest** | base64 in etcd; encrypted only if the API server has an `EncryptionConfiguration` | Vault encrypts at rest (AES-256) and can use auto-unseal/KMS | Ciphertext in Git; the decrypted Secret is a normal base64 Secret in etcd |
| **Safe to commit to Git** | No — base64 is trivially reversible | Yes for the `ExternalSecret`/`SecretStore` (they contain references, not values) | Yes — only asymmetric ciphertext is committed |
| **Secret value in Git** | Plaintext/base64 | No | No |
| **Authentication** | Kubernetes RBAC on the Secret object | Vault policies + Kubernetes auth / AppRole / OIDC | Controller private key in the cluster; Git access controls the ciphertext |
| **Access control granularity** | Namespace / resource / verb | Per path and operation, short-lived tokens, leases | Kubernetes RBAC on the decrypted Secret; no per-value policy |
| **Rotation** | Manual edit/apply | Versioned KV or dynamic secrets; ESO refresh interval; Reloader for env consumers | Re-seal and commit a new ciphertext; no automatic rotation |
| **Dynamic secrets / TTL** | No | Yes — database credentials, cloud keys, leases | No — static secrets only |
| **Audit** | Kubernetes audit log | Vault audit devices (file/syslog/socket) + Kubernetes audit | Git history + Kubernetes audit on the decrypted Secret |
| **Runtime update** | Env vars require a restart; mounted volumes are refreshed by kubelet | ESO updates the K8s Secret; Reloader (or a rollout) updates env consumers | Controller updates the K8s Secret; a rollout is still required for env consumers |
| **External dependency** | None | Vault + ESO (+ Reloader for automatic env refresh) | Sealed Secrets controller |
| **GitOps friendliness** | Poor without an external tool | Excellent — only references are committed | Excellent — ciphertext is committed |
| **Multi-cluster portability** | Per-cluster object | One Vault can serve many clusters | Ciphertext is bound to one controller key; re-seal per cluster |
| **Operational cost** | Lowest | Highest (Vault HA/unseal, policies, ESO, monitoring) | Low (one controller, key backup) |
| **Best fit** | Ephemeral/local values, bootstrap secrets | Centralised, audited, rotated secrets across environments | Static secrets in a GitOps repository with no external secret manager |

#### How the three approaches fit together

- **Kubernetes Secret** is the runtime primitive. Every solution ultimately materialises one — including ESO and Sealed Secrets. It is not, by itself, a secret-management strategy.
- **Vault + External Secrets** is the strongest option when secrets must be centralised, audited, rotated, or issued dynamically (database credentials, cloud tokens). The application manifests only reference an `ExternalSecret`; the value never appears in Git. The trade-off is operational complexity: Vault must be installed, unsealed, backed up, and its policies maintained.
- **Sealed Secrets** is the lightest GitOps option for static secrets. It requires no external service and keeps the whole workflow in Git, but it cannot rotate values, issue short-lived credentials, or provide a central audit trail. It is a good fit for small teams and for bootstrap secrets needed before Vault is available.

For this portfolio the three layers are complementary:

1. **Vault + ESO** manages the API and PostgreSQL credentials that need rotation and audit.
2. **Floci Secrets Manager + ESO** demonstrates that the same operator can reconcile a second provider without changing the application.
3. **Sealed Secrets** provides a Git-native path for static bootstrap secrets, with the ciphertext committed alongside the manifests.
4. **Kubernetes Secrets** remain the final delivery mechanism consumed by the pods through `envFrom`.

## XXXII. Continuous Kubernetes Security

This section adds three complementary layers to the cluster's security:

- **Trivy Operator** continuously scans workload images and publishes Kubernetes-native `VulnerabilityReport` resources.
- **Trivy CLI** analyzes the repository manifests (`trivy config`) and the cluster's actual state (`trivy k8s`) to detect misconfigurations.
- **Falco** monitors runtime behavior (system calls) and alerts on suspicious actions inside containers.

The whole setup is sized for the lab K3s VM (2 vCPU / ~3.9 GiB): one Trivy scan job at a time, one Falco DaemonSet, and pinned Helm values in `k8s/`.

### 185. Install Trivy Operator

**Objective:** Install Trivy Operator so that Kubernetes workloads are scanned continuously and their vulnerabilities are exposed as `VulnerabilityReport` custom resources.

#### 1. Add the Helm repository and install the operator

```bash
helm repo add aqua https://aquasecurity.github.io/helm-charts/
helm repo update aqua

helm install trivy-operator aqua/trivy-operator \
  --namespace trivy-system \
  --create-namespace \
  --version 0.39.0 \
  -f k8s/trivy-operator-values.yaml
```

The values file is intentionally small to fit the lab node:

```yaml
targetNamespaces: "devsecops-portfolio,floci,vault,external-secrets,reloader"

operator:
  replicas: 1
  scanJobsConcurrentLimit: 1
  scanJobTimeout: 10m
  vulnerabilityScannerScanOnlyCurrentRevisions: true
  sbomGenerationEnabled: false
  clusterSbomCacheEnabled: false
  configAuditScannerEnabled: false
  rbacAssessmentScannerEnabled: false
  infraAssessmentScannerEnabled: false
  clusterComplianceEnabled: false
  exposedSecretScannerEnabled: false
  builtInTrivyServer: true

podSecurityContext:
  runAsNonRoot: true
  runAsUser: 65534
  runAsGroup: 65534
  fsGroup: 65534
```

Key choices:

- **`targetNamespaces`** limits scanning to the portfolio workloads and the operators that serve them. Scanning every system namespace would multiply the number of jobs on a 2-vCPU node.
- **`builtInTrivyServer: true`** keeps a single vulnerability database cache in a 5 GiB `local-path` PVC instead of downloading the database in every scan job.
- **Only the vulnerability scanner is enabled.** Configuration, RBAC, infra and compliance scanning are covered by the Trivy CLI in task 187, so the operator does not create redundant jobs.
- The operator and its scan jobs run as UID 65534 with a read-only root filesystem, no privilege escalation and all capabilities dropped, so they satisfy the Kyverno policies from section XXX.

#### 2. Verify the installation

```bash
helm list -n trivy-system
kubectl get pods -n trivy-system
kubectl get crd | grep aquasecurity
```

Output:

```text
NAME          	NAMESPACE   	REVISION	UPDATED                                	STATUS  	CHART                	APP VERSION
trivy-operator	trivy-system	1       	2026-12-13 10:56:32.793839263 +0100 CET	deployed	trivy-operator-0.39.0	0.37.0
```

```text
NAME                              READY   STATUS    RESTARTS   AGE
trivy-operator-77b95cc56f-bv94r   1/1     Running   0          8m16s
trivy-server-0                    1/1     Running   0          35m
```

```text
clustercompliancereports.aquasecurity.github.io                               Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
clusterconfigauditreports.aquasecurity.github.io                              Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
clusterinfraassessmentreports.aquasecurity.github.io                          Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
clusterrbacassessmentreports.aquasecurity.github.io                           Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
clustersbomreports.aquasecurity.github.io                                     Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
clustervulnerabilityreports.aquasecurity.github.io                            Cluster      v1alpha1(storage)              2026-12-13T09:56:32Z
configauditreports.aquasecurity.github.io                                     Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
exposedsecretreports.aquasecurity.github.io                                   Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
infraassessmentreports.aquasecurity.github.io                                 Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
rbacassessmentreports.aquasecurity.github.io                                  Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
sbomreports.aquasecurity.github.io                                            Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
vulnerabilityreports.aquasecurity.github.io                                   Namespaced   v1alpha1(storage)              2026-12-13T09:56:32Z
```

**Result:** the operator and its Trivy server are running, the 12 `aquasecurity.github.io` CRDs are installed, and the scan jobs are queued one at a time.

### 186. Scan workloads and analyze vulnerabilities

**Objective:** List the vulnerability reports generated by Trivy Operator, identify the most exposed images and prioritise remediation.

#### 1. Real output of `kubectl get vulnerabilityreports -A`

```bash
kubectl get vulnerabilityreports -A
```

```text
NAMESPACE             NAME                                                       REPOSITORY                            TAG                                   SCANNER   AGE
devsecops-portfolio   pod-vault-auth-test-vault-auth-test                        curlimages/curl                       8.11.0                                Trivy     33m
devsecops-portfolio   replicaset-api-58fd6cfd5d-api                              sen5e1/devsecops-portfolio-api        sen5e1/devsecops-portfolio-api        Trivy     10m
devsecops-portfolio   replicaset-frontend-68b895fb85-frontend                    sen5e1/devsecops-portfolio-frontend   sen5e1/devsecops-portfolio-frontend   Trivy     10m
devsecops-portfolio   replicaset-postgres-785bc87c74-postgres                    library/postgres                      16-alpine                             Trivy     8m54s
external-secrets      replicaset-56cbfcc7c9                                      external-secrets/external-secrets     v2.15.0                               Trivy     9m46s
external-secrets      replicaset-external-secrets-74d84d48f7-external-secrets    external-secrets/external-secrets     v2.15.0                               Trivy     28m
external-secrets      replicaset-external-secrets-webhook-65d7bb7fc5-webhook     external-secrets/external-secrets     v2.15.0                               Trivy     9m46s
floci                 replicaset-floci-bf66cc8bc-floci                           floci/floci                           2.6.0                                 Trivy     33m
reloader              replicaset-reloader-reloader-565b94f56-reloader-reloader   stakater/reloader                     v1.4.25                               Trivy     10m
vault                 statefulset-vault-vault                                    hashicorp/vault                       1.17.2                                Trivy     30m
```

The `TAG` column shows the repository name for the API and frontend because those images are referenced by digest (`@sha256:...`) in the Deployment; Trivy reports the digest-pinned artifact without a separate tag.

#### 2. Severity summary

| Namespace | Image | Critical | High | Medium | Low |
|---|---|---:|---:|---:|---:|
| devsecops-portfolio | `curlimages/curl:8.11.0` (leftover `vault-auth-test` pod) | 2 | 13 | 1 | 3 |
| devsecops-portfolio | `sen5e1/devsecops-portfolio-api` (digest-pinned) | 0 | 0 | 0 | 0 |
| devsecops-portfolio | `sen5e1/devsecops-portfolio-frontend` (digest-pinned) | 0 | 0 | 0 | 0 |
| devsecops-portfolio | `library/postgres:16-alpine` | 1 | 6 | 3 | 0 |
| external-secrets | `external-secrets/external-secrets:v2.15.0` | 0 | 0 | 0 | 0 |
| external-secrets | `external-secrets/external-secrets:v2.15.0` (previous ReplicaSet) | 0 | 0 | 0 | 0 |
| external-secrets | `external-secrets/external-secrets:v2.15.0` (webhook) | 0 | 0 | 0 | 0 |
| floci | `floci/floci:2.6.0` | 0 | 3 | 17 | 15 |
| reloader | `stakater/reloader:v1.4.25` | 0 | 1 | 0 | 0 |
| vault | `hashicorp/vault:1.17.2` | 3 | 30 | 23 | 8 |

#### 3. Analysis of the main findings

- **`hashicorp/vault:1.17.2` is the most exposed image:** 3 critical and 30 high findings. The critical ones are `CVE-2024-41110` (moby authorization bypass, fixed in Docker 23.0.15/25.0.6/26.1.5/27.1.1), `CVE-2025-68121` (Go `crypto/tls` certificate validation, fixed in Go 1.24.13/1.25.7/1.26.0-rc.3) and `CVE-2026-33186` (gRPC authz, fixed in gRPC 1.79.3). The image is pinned to `1.17.2` for the lab; in production Vault should be upgraded to a supported patched release.
- **`library/postgres:16-alpine`:** 1 critical and 6 high findings, all in the bundled Go `stdlib` (`CVE-2025-68121`, `CVE-2026-32281`, `CVE-2026-33811`, `CVE-2026-39820`, etc.). The PostgreSQL server itself is not affected; the vulnerable components come from a Go binary embedded in the image. Rebuilding from a refreshed `postgres:16-alpine` digest resolves them.
- **`floci/floci:2.6.0`:** 3 high, 17 medium and 15 low findings, mostly in the UBI/RHEL 9 base packages (`glibc`, `libxml2`, etc.). The Floci emulator is only used for the Secrets Manager demo and is not exposed outside the cluster; the image should still be refreshed when a newer release is available.
- **`stakater/reloader:v1.4.25`:** 1 high finding, `CVE-2026-85280` in `go-openapi/swag/yamlutils` (YAML anchor/alias expansion leading to uncontrolled resource consumption). Upgrading Reloader to a release that embeds `swag` 0.27.1 or later fixes it.
- **`curlimages/curl:8.11.0`:** 2 critical and 13 high findings. This image belongs to the stale `vault-auth-test` pod left in `Error` state by the earlier Vault authentication experiment. It is not part of the application and should be deleted.
- **The portfolio's own images (`api`, `frontend`) and `external-secrets` are clean:** 0 findings across all severities. They use recent distroless/Alpine bases and are referenced by digest.

**Result:** the scan gives a clear remediation order: remove the leftover debug pod, upgrade Vault, refresh the PostgreSQL base image, then Reloader and Floci. The application code images themselves introduce no known package vulnerability.

### 187. Analyze manifests and cluster configuration with Trivy

**Objective:** Use the Trivy CLI to audit the Kubernetes manifests stored in the repository and the live cluster configuration, then compare the findings with the controls already enforced by Kyverno and Gatekeeper.

#### 1. Install a pinned Trivy CLI

```bash
cd /tmp
curl -sSfL -o trivy.tar.gz \
  https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz
tar xzf trivy.tar.gz trivy
sudo install -m 0755 trivy /usr/local/bin/trivy
trivy --version
```

```text
Version: 0.77.0
```

#### 2. Scan the repository manifests

```bash
cd /home/sense1/Desktop/devsecops-portfolio
trivy config k8s/
```

Trivy detects 20 manifests. Aggregating the `Tests:` / `Failures:` lines produced for each file gives 752 tests and 50 failures: **1 CRITICAL, 6 HIGH, 19 MEDIUM and 24 LOW**.

```text
┌────────────────────────────────────┬────────────┬───────────────────┐
│               Target               │    Type    │ Misconfigurations │
├────────────────────────────────────┼────────────┼───────────────────┤
│ api-deployment.yaml                │ kubernetes │         3         │
│ api-service.yaml                   │ kubernetes │         0         │
│ configmap.yaml                     │ kubernetes │         2         │
│ eso-floci.yaml                     │ kubernetes │         0         │
│ eso-vault.yaml                     │ kubernetes │         0         │
│ falco-policy-exception.yaml        │ kubernetes │         0         │
│ floci.yaml                         │ kubernetes │         3         │
│ frontend-deployment.yaml           │ kubernetes │         3         │
│ frontend-service.yaml              │ kubernetes │         0         │
│ gatekeeper-disallow-latest.yaml    │ kubernetes │         0         │
│ hpa.yaml                           │ kubernetes │         0         │
│ ingress.yaml                       │ kubernetes │         0         │
│ kyverno-policies.yaml              │ kubernetes │         0         │
│ network-policy.yaml                │ kubernetes │         0         │
│ postgres.yaml                      │ kubernetes │        12         │
│ rbac.yaml                          │ kubernetes │         1         │
│ sealed-secret-demo.yaml            │ kubernetes │         0         │
│ sealed-secrets-controller.yaml     │ kubernetes │         8         │
│ test-non-compliant-deployment.yaml │ kubernetes │        18         │
│ tls.yaml                           │ kubernetes │         0         │
└────────────────────────────────────┴────────────┴───────────────────┘
```

Main findings:

- **CRITICAL — `KSV-0041`:** the `secrets-unsealer` ClusterRole can manage `secrets`. It is required by the Sealed Secrets controller, but the permission is cluster-wide; in production it should be reduced to the specific namespaces and resources the controller needs.
- **HIGH — `KSV-0014` (read-only root filesystem), `KSV-0118` (default security context / root):** concentrated in `postgres.yaml` and the intentionally non-compliant demo manifest. The official PostgreSQL image starts as root before dropping to the `postgres` user, so the Kubernetes security context does not express the runtime user.
- **HIGH — `KSV-0017` (privileged container):** only in `test-non-compliant-deployment.yaml`, which is the deliberately bad manifest used to demonstrate Kyverno enforcement in section XXX. Its 18 findings are expected.
- **MEDIUM — `KSV-0125` (untrusted registry):** the API, frontend, Floci and Sealed Secrets images come from Docker Hub. This reflects the lab's image hosting, not a misconfiguration of the cluster; in production the images would be mirrored to a private registry.
- **MEDIUM — `KSV-01010` (sensitive content in ConfigMap):** Trivy flags `API_PORT` and `PORT` because the key names match its sensitive-data heuristics. These values are port numbers, not secrets, so this is a false positive.
- **MEDIUM — `KSV-0113` (Role can manage secrets):** `portfolio-role` is allowed to manage secrets in `devsecops-portfolio`; this is needed by the External Secrets workflow but should be reviewed regularly.
- **MEDIUM — `KSV-0037` (workload in `kube-system`):** the vendored Sealed Secrets manifest deploys its controller in `kube-system`. That is the upstream default and is documented in the Sealed Secrets section.

#### 3. Scan the live cluster

```bash
trivy k8s --scanners misconfig --report summary --disable-node-collector
```

`--disable-node-collector` avoids scheduling the privileged node-collector job on the memory-constrained node; the API-resource assessment below is still complete.

```text
Summary Report for default
==========================

Workload Assessment
┌─────────────────────┬─────────────────────────────────────────────┬────────────────────┐
│      Namespace      │                  Resource                   │ Misconfigurations  │
│                     │                                             ├───┬───┬───┬────┬───┤
│                     │                                             │ C │ H │ M │ L  │ U │
├─────────────────────┼─────────────────────────────────────────────┼───┼───┼───┼────┼───┤
│ vault               │ StatefulSet/vault                           │   │ 1 │ 2 │ 6  │   │
│ trivy-system        │ Deployment/trivy-operator                   │   │   │ 1 │ 1  │   │
│ trivy-system        │ ConfigMap/trivy-operator-config             │   │ 1 │   │    │   │
│ trivy-system        │ StatefulSet/trivy-server                    │   │   │ 2 │ 5  │   │
│ reloader            │ Deployment/reloader-reloader                │   │   │ 1 │ 1  │   │
│ kyverno             │ Job/kyverno-migrate-resources               │   │ 1 │ 1 │    │   │
│ kyverno             │ ConfigMap/kyverno                           │   │   │ 1 │    │   │
│ kyverno             │ Deployment/kyverno-cleanup-controller       │   │ 1 │ 1 │    │   │
│ kyverno             │ Deployment/kyverno-background-controller    │   │ 1 │ 1 │    │   │
│ kyverno             │ Deployment/kyverno-reports-controller       │   │ 1 │ 1 │    │   │
│ kyverno             │ Deployment/kyverno-admission-controller     │   │ 1 │ 2 │ 1  │   │
│ gatekeeper-system   │ Deployment/gatekeeper-audit                 │   │   │ 1 │ 2  │   │
│ gatekeeper-system   │ ResourceQuota/gatekeeper-critical-pods      │   │   │   │ 1  │   │
│ gatekeeper-system   │ Deployment/gatekeeper-controller-manager    │   │   │ 1 │ 2  │   │
│ floci               │ Deployment/floci                            │   │   │ 1 │ 2  │   │
│ falco               │ ConfigMap/falco                             │   │   │ 1 │    │   │
│ falco               │ DaemonSet/falco                             │   │ 2 │ 7 │ 11 │   │
│ external-secrets    │ Deployment/external-secrets                 │   │ 1 │ 1 │ 2  │   │
│ external-secrets    │ Deployment/external-secrets-cert-controller │   │ 1 │ 1 │ 2  │   │
│ external-secrets    │ Deployment/external-secrets-webhook         │   │ 1 │ 1 │ 2  │   │
│ devsecops-portfolio │ Deployment/frontend                         │   │   │ 1 │ 2  │   │
│ devsecops-portfolio │ Deployment/postgres                         │   │ 3 │ 3 │ 6  │   │
│ devsecops-portfolio │ ConfigMap/frontend-config                   │   │   │ 1 │    │   │
│ devsecops-portfolio │ Deployment/api                              │   │   │ 1 │ 2  │   │
│ devsecops-portfolio │ ConfigMap/api-config                        │   │   │ 1 │    │   │
│ devsecops-portfolio │ Pod/vault-auth-test                         │   │ 2 │ 3 │ 3  │   │
│ cert-manager        │ Deployment/cert-manager                     │   │   │ 1 │ 6  │   │
│ cert-manager        │ Deployment/cert-manager-cainjector          │   │   │ 1 │ 6  │   │
│ cert-manager        │ Deployment/cert-manager-webhook             │   │   │ 1 │ 6  │   │
└─────────────────────┴─────────────────────────────────────────────┴───┴───┴───┴────┴───┘
Severities: C=CRITICAL H=HIGH M=MEDIUM L=LOW U=UNKNOWN
```

The infra assessment also scanned the `kube-system` components. The largest findings are on `DaemonSet/svclb-traefik` (6 high, 13 medium, 20 low), `Deployment/local-path-provisioner` (3 high, 5 medium, 10 low) and `Deployment/coredns` (1 high, 6 medium, 4 low), which are upstream K3s manifests with default security contexts. The portfolio Deployments are mostly medium/low because Kyverno already enforces non-root, resource limits and immutable tags.

**Result:** `trivy config` gives a reproducible audit of the Git manifests, while `trivy k8s` confirms the same weaknesses at runtime. The remaining findings fall into three categories: (1) third-party charts that run as root or use default security contexts, (2) the intentionally non-compliant Kyverno demo, and (3) permissions that are required by Sealed Secrets/External Secrets but should be narrowed in production. No new critical issue was found in the portfolio application manifests.

### 188. Install Falco

**Objective:** Install Falco as a runtime security agent that detects suspicious behaviour inside containers using the modern eBPF probe.

#### 1. Add the Helm repository and install Falco

```bash
helm repo add falcosecurity https://falcosecurity.github.io/charts
helm repo update falcosecurity

helm install falco falcosecurity/falco \
  --namespace falco \
  --create-namespace \
  --version 9.2.2 \
  -f k8s/falco-install-values.yaml
```

The values file uses the modern eBPF driver in least-privileged mode:

```yaml
driver:
  kind: modern_ebpf
  loader:
    enabled: false
  modernEbpf:
    leastPrivileged: true

podSecurityContext:
  runAsUser: 0
  runAsGroup: 0

containerSecurityContext:
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop:
      - ALL
    add:
      - BPF
      - PERFMON
      - SYS_RESOURCE
      - SYS_PTRACE
```

Falco still needs UID 0 to load the eBPF probe and read host process metadata, but the container is **not privileged** and only receives the four capabilities above. The old `driver.kind=ebpf`/kernel-module path is avoided because it requires a privileged init container and a matching kernel header build.

#### 2. Allow the Falco namespace in Kyverno

The cluster-wide `require-run-as-non-root` policy would otherwise reject the Falco pod. Kyverno's PolicyException feature is disabled by default, so it must be enabled first — scoped to the `falco` namespace only:

```bash
helm upgrade kyverno kyverno/kyverno \
  --namespace kyverno \
  --version 3.9.2 \
  --reuse-values \
  --set features.policyExceptions.enabled=true \
  --set features.policyExceptions.namespace=falco

kubectl apply -f k8s/falco-policy-exception.yaml
```

The exception is deliberately narrow: it matches only Pods in `falco` and only the `require-run-as-non-root` policy/rule. The image tag, resource limits, no-privileged and no-`latest` policies still apply.

#### 3. Verify the DaemonSet and the eBPF probe

```bash
helm list -n falco
kubectl get ds -n falco
kubectl logs -n falco -l app.kubernetes.io/name=falco | head -12
```

```text
NAME 	NAMESPACE	REVISION	UPDATED                                	STATUS  	CHART      	APP VERSION
falco	falco    	3       	2026-12-13 11:23:52.164224317 +0100 CET	deployed	falco-9.2.2	0.45.2
```

```text
NAME    DESIRED   CURRENT   READY   UP-TO-DATE   AVAILABLE   NODE SELECTOR   AGE   CONTAINERS   IMAGES
falco   1         1         1       1            1           <none>          14m   falco        docker.io/falcosecurity/falco:0.45.2
```

```text
Sun Dec 13 10:30:15 2026: The chosen syscall buffer dimension is: 8388608 bytes (8 MBs)
Sun Dec 13 10:30:15 2026: Starting health webserver with threadiness 2, listening on 0.0.0.0:8765
Sun Dec 13 10:30:15 2026: Loaded event sources: syscall
Sun Dec 13 10:30:15 2026: Enabled event sources: syscall
Sun Dec 13 10:30:15 2026: Opening 'syscall' source with modern BPF probe.
Sun Dec 13 10:30:15 2026: One ring buffer every '2' CPUs.
Sun Dec 13 10:30:15 2026: [libs]: Trying to open the right engine!
Sun Dec 13 10:30:15 2026: [libs]: libpman: disabled BPF iterators (not running in the root PID namespace, or failed to determine it)
```

The `disabled BPF iterators` message is expected in this setup: the container is not in the host PID namespace, so Falco falls back to the ring-buffer probe without the optional BPF iterators. Event collection still works, as demonstrated in task 189.

**Troubleshooting:** an earlier attempt with `runAsUser: 1000` failed at startup with:

```text
libpman: ring buffer map type is not supported (errno: 1 | message: Operation not permitted)
```

The modern eBPF probe needs UID 0 for the `BPF`/`PERFMON` map operations. Running as root with only the four capabilities (instead of `privileged: true`) is the least-privilege compromise.

### 189. Trigger a demo event and verify the Falco alert

**Objective:** Trigger a suspicious runtime action in a real workload and prove that Falco detects it.

#### 1. Open an interactive shell in the API container and try to read `/etc/shadow`

```bash
POD=$(kubectl get pod -n devsecops-portfolio -l app=api -o jsonpath='{.items[0].metadata.name}')

script -qec "kubectl exec -it -n devsecops-portfolio $POD -- \
  /bin/sh -c 'id; cat /etc/shadow 2>&1 | head -2'" /dev/null
```

Output in the container:

```text
uid=1001(nodejs) gid=1001(nodejs) groups=1001(nodejs),65533(nogroup)
cat: can't open '/etc/shadow': Permission denied
```

The command uses a pseudo-terminal (`script -qec ... /dev/null`) so that `kubectl exec -it` really attaches a TTY; this is what Falco's shell rule inspects.

#### 2. Read the Falco alert

```bash
kubectl logs -n falco -l app.kubernetes.io/name=falco --since=2m \
  | grep -E "^[0-9]{2}:"
```

```text
10:31:57.708904699: Notice A shell was spawned in a container with an attached terminal | evt_type=execve user=nodejs user_uid=1001 user_loginuid=-1 process=sh proc_exepath=/bin/busybox parent=containerd-shim command=sh -c id; cat /etc/shadow 2>&1 | head -2 terminal=34816 exe_flags=EXE_LOWER_LAYER container_id=39af2578e372 container_name=api container_image_repository=docker.io/sen5e1/devsecops-portfolio-api container_image_tag=latest k8s_pod_name=api-58fd6cfd5d-bp2nc k8s_ns_name=devsecops-portfolio
```

#### 3. Analysis

- Falco raised the rule **“A shell was spawned in a container with an attached terminal”** with severity `Notice`.
- The alert contains the full context needed for triage: namespace `devsecops-portfolio`, pod `api-58fd6cfd5d-bp2nc`, container `api`, image `docker.io/sen5e1/devsecops-portfolio-api`, user `nodejs` (UID 1001), parent process `containerd-shim`, and the exact command line.
- The `/etc/shadow` read itself was denied by the container's file permissions because the API runs as UID 1001. This is defense in depth: the file is not readable, **and** the attempt to open an interactive shell was still detected by Falco. A root container would additionally trigger the `Read sensitive file untrusted` rule.
- Because the alert includes `k8s_pod_name` and `k8s_ns_name`, it can be routed to a SIEM or `falcosidekick` without additional enrichment.

**Result:** the runtime detection chain is operational. Falco sees real `execve` events through the modern eBPF probe, identifies the workload from Kubernetes metadata, and emits a structured alert for a shell spawned in a container.

#### Section summary

| Task | Tool | Scope | Result |
|---|---|---|---|
| 185 | Trivy Operator `0.39.0` | 5 application namespaces | Operator, Trivy server and 12 CRDs running |
| 186 | Trivy Operator | Image vulnerabilities | 10 reports; application images clean, third-party images to upgrade |
| 187 | Trivy CLI `0.77.0` | `k8s/` manifests + live cluster | 50 manifest misconfigurations and a full workload/infra assessment |
| 188 | Falco `9.2.2` (app `0.45.2`) | Modern eBPF runtime probe | DaemonSet `1/1` Ready under Kyverno enforcement |
| 189 | Falco | Interactive shell in the API pod | Runtime alert captured with pod, namespace, user and command |

The three layers answer different questions:

1. **Trivy Operator** continuously answers *“which known vulnerabilities are present in the images I run?”*
2. **Trivy CLI** answers *“are my manifests and my live cluster configured securely?”*
3. **Falco** answers *“is something suspicious happening right now inside my containers?”*

Together they cover the image, configuration and runtime dimensions of Kubernetes security, while Kyverno and Gatekeeper continue to prevent non-compliant resources from being admitted in the first place.

---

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
