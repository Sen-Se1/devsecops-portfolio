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

---

## XXVII. Kubernetes avec Ansible

### 144. Créer un rôle Ansible pour installer K3s automatiquement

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

### 145. Automatiser la création d'une VM avec Vagrant + Ansible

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

## XXVIII. Kubernetes — Configuration de l'application

### 147. Créer un ConfigMap pour la configuration non sensible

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

### 148. Créer un Secret Kubernetes pour les valeurs sensibles de l'API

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

### 150. Déployer PostgreSQL avec un PersistentVolumeClaim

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

### 151 & 152. Créer un Ingress — `portfolio.local` et `portfolio.local/api`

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

## XXIX. HTTPS et certificats

### 153. Installer cert-manager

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

### 154. Créer un Issuer CA local et le certificat TLS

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

### 155. Passer l'Ingress en HTTPS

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

### 156. Vérifier l'état de l'API avec /api/health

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

### 157. Ajouter une readinessProbe au Deployment de l'API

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

### 158. Ajouter une livenessProbe au Deployment de l'API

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

### 159. Ajouter les ressources requests et limits pour le frontend et l'API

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

### 160. Ajouter un HorizontalPodAutoscaler pour l'API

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

## XXVIII. Kubernetes Security et RBAC

### 161. Créer un ServiceAccount pour l'application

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

### 162. Créer un Role autorisant uniquement les actions nécessaires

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

### 163. Créer un RoleBinding associant le Role au ServiceAccount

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

### 164. Tester les permissions avec kubectl auth can-i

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

### 165. Configurer les conteneurs sans privilèges élevés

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

### 166. Appliquer les Pod Security Standards sur le namespace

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

### 167. Interdire par défaut toutes les communications entre Pods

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

### 168. Autoriser uniquement les chemins nécessaires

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

### 169. Vérifier qu'un Pod non autorisé ne peut pas contacter l'API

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

### 171. Installer Kyverno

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

### 172. Policy — Interdire les images avec le tag :latest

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

### 173. Policy — Interdire les conteneurs privilégiés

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

### 174. Policy — Imposer runAsNonRoot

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

### 175. Policy — Imposer requests et limits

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

### 176. Tester un Deployment non conforme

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

### 177. OPA Gatekeeper — réécriture de disallow-latest-tag et comparaison avec Kyverno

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

## XXXI. Gestion avancée des secrets

### 178. Installer HashiCorp Vault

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

### 179. Stocker un secret de l'API dans Vault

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
