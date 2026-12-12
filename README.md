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
