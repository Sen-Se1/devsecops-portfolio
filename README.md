# DevSecOps Portfolio

## LII. GitLab CI/CD — Comparison

### 269. Reproduce part of the pipeline with GitLab CI/CD

**Objective:** reproduce the Activity-9 sequential security pipeline in GitLab CI/CD syntax, mapping every GitHub Actions job to an equivalent GitLab job.

#### Pipeline ([`.gitlab-ci.yml`](.gitlab-ci.yml))

The file is committed at the repository root. It is **not executed** (no GitLab instance is connected); it exists as a configuration artefact for comparison.

**Stage mapping:**

| GitLab stage | GitLab job(s) | Equivalent GitHub Actions job |
|---|---|---|
| `test-frontend` | `frontend-tests` | `frontend-tests` |
| `test-api` | `api-tests` | `api-tests` |
| `secret-scanning` | `secret-scanning` | `secret-scanning` |
| `sast` | `sast-semgrep`, `npm-audit-frontend`, `npm-audit-api` | `sast` (sequential in GHA) |
| `iac-scan` | `iac-scan-trivy` | `iac-scan` |
| `docker-build` | `docker-build` | `docker-build` |
| `dast-zap` | `dast-zap` | `dast-zap` |
| `load-test` | `load-test-k6` | `k6-load-test` |

**Key GitLab CI/CD idioms used:**

- `services:` for PostgreSQL and Floci sidecars (same purpose as GitHub Actions `services:`)
- `artifacts:` with `reports: junit:` for test result publishing
- `cache:` with `key: files:` to cache `node_modules` per lockfile hash
- `rules:` to restrict heavy jobs (`docker-build`, `dast-zap`, `load-test`) to `main` and tags
- YAML anchors (`&npm-cache`) to deduplicate cache configuration across jobs
- `workflow: rules:` to skip pipelines on `[skip ci]` commits
- `default:` block for image, retry and interruptible settings that apply to all jobs
- Parallel jobs within a stage (`sast-semgrep` + `npm-audit-*` run simultaneously, like Jenkins `parallel {}`)

---

### 270. Comparison: Jenkins vs GitHub Actions vs GitLab CI/CD

#### Configuration

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Config file** | `Jenkinsfile` (Groovy DSL) at repo root | `.github/workflows/*.yml` (YAML) | `.gitlab-ci.yml` (YAML) at repo root |
| **Language** | Groovy (Declarative or Scripted Pipeline) | YAML + shell/composite actions | YAML + shell scripts |
| **Reuse** | Shared Libraries (`@Library`), `parallel {}` blocks | Reusable workflows (`workflow_call`), composite actions | Includes (`include:`), YAML anchors, `extends:` |
| **Parallelism** | `parallel {}` stage block | Jobs with no `needs:` dependency run in parallel | Multiple jobs in the same stage run in parallel |
| **Learning curve** | High — Groovy, plugin ecosystem, agent concepts | Low-Medium — YAML, abundant official actions | Low-Medium — YAML, close to GitHub Actions |

#### Runners

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Hosted option** | None (self-hosted only) | GitHub-hosted (`ubuntu-24.04`, macOS, Windows) | GitLab.com SaaS runners (Linux, macOS, Windows) |
| **Self-hosted** | Jenkins agent (SSH, JNLP, Docker) | `actions-runner` binary or ARC (Kubernetes) | `gitlab-runner` binary (Docker, Kubernetes, shell executors) |
| **Kubernetes mode** | Kubernetes plugin; pods defined in `podTemplate {}` | ARC `gha-runner-scale-set` (this project, task 267) | `gitlab-runner` with `kubernetes` executor, native pod specs |
| **Autoscaling** | Manual or via Kubernetes plugin | ARC scales 0→N on demand | GitLab Runner autoscaler (fleeting) or Kubernetes executor |
| **Isolation** | Per-workspace on the agent; Docker optional | Each job gets a fresh VM or container | Each job gets a fresh container (Docker executor) |

#### Secrets

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Storage** | Jenkins Credentials Store (UI or JCasC) | Encrypted GitHub Secrets (repo / org / environment) | CI/CD Variables (project / group / instance) |
| **Injection** | `withCredentials {}`, `environment {}` | `${{ secrets.NAME }}` in `env:` or step inputs | `$VARIABLE_NAME` environment variable |
| **Masking** | Automatic when using Credentials Binding plugin | Automatic — values never appear in logs | Automatic when "Masked" flag is set |
| **External vault** | HashiCorp Vault plugin, AWS Secrets Manager plugin | `hashicorp/vault-action`, OIDC + AWS/Azure/GCP | Native HashiCorp Vault integration, `CI_JOB_JWT` for OIDC |
| **Scoping** | Credential scopes: Global / Folder / Pipeline | Repo / org / environment (requires protection rules) | Project / group / instance + protected branches/tags |

#### Security

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Attack surface** | Jenkins server exposed (HTTP/HTTPS + agent ports); plugins are a large attack vector | GitHub-managed control plane; self-hosted runners are the risk boundary | GitLab server or GitLab.com; shared runners are isolated per job |
| **Supply chain** | Plugin integrity relies on Jenkins update centre signatures | Actions pinned by SHA (`@sha256`) recommended; `GITHUB_TOKEN` least-privilege | No external actions marketplace — scripts inline or via `include:` from trusted repos |
| **OIDC / keyless auth** | Via HashiCorp Vault JWT auth or manual plugins | Native OIDC: `id-token: write` permission → AWS/GCP/Azure without static creds | Native OIDC: `CI_JOB_JWT_V2` → Vault, AWS, GCP without static creds |
| **Secret sprawl** | Credentials in Jenkins UI; rotation is manual | Secrets scoped per repo/env; audited in security log | Variables per project/group; audit log in GitLab Premium |
| **Policy enforcement** | No built-in; relies on plugins (e.g. Job DSL restrictions) | Branch protection + required status checks + CODEOWNERS | Protected branches/tags + approval rules + merge request pipelines |

#### Maintenance

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Infrastructure** | Self-managed: OS, JVM, plugins, agents, backups, upgrades | GitHub-managed control plane; only self-hosted runners need care | GitLab.com (managed) or self-managed GitLab instance |
| **Plugin management** | 1 900+ plugins; version conflicts, security advisories frequent | Actions from marketplace; pinned by SHA for stability | No plugin system — features built into GitLab core |
| **Upgrade risk** | High — plugin API breaks across major Jenkins versions | Low — workflows are version-pinned per SHA | Medium — `.gitlab-ci.yml` syntax is stable; GitLab API changes in major releases |
| **Observability** | Build logs + Blue Ocean; metrics via Prometheus plugin | Job logs, run summary, annotations; no built-in metrics | Job logs, pipeline graph, test reports; Prometheus metrics built in |
| **Config as code** | JCasC plugin for server config; Jenkinsfile for pipelines | Native — `.github/workflows/*.yml` are the source of truth | Native — `.gitlab-ci.yml` + GitLab API for project config |

#### Git Integration

| Criterion | Jenkins | GitHub Actions | GitLab CI/CD |
|-----------|---------|---------------|--------------|
| **Trigger model** | Webhook from GitHub/GitLab/Bitbucket; polling fallback | Native: `on: push/pull_request/release/schedule/workflow_dispatch` | Native: push, MR, tag, schedule, `trigger:`, pipeline bridges |
| **PR/MR awareness** | GitHub PR Builder plugin; limited status feedback | First-class: PR-level secrets, environments, reviewers | First-class: MR pipelines, diff annotations, merge trains |
| **Status checks** | Via GitHub Commit Status plugin | Required status checks on branch protection | Pipeline status enforced on merge request approvals |
| **Merge strategy** | No native control | Branch protection rules | Merge trains, squash, fast-forward — configurable per project |
| **Code review gate** | External (GitHub/GitLab PR review) | CODEOWNERS + required reviewers | Native MR approvals, approval rules, security approvals |

#### Summary

Jenkins is the most flexible but demands the most operational effort. GitHub Actions is tightly integrated with GitHub and ideal for open-source projects that already live there — the hosted runners and OIDC-based keyless auth reduce infrastructure burden significantly. GitLab CI/CD offers the most complete platform when the full GitLab suite is in use (issues, MRs, registry, security dashboards), and its native Kubernetes executor makes it competitive with ARC for self-hosted workloads without requiring a separate controller deployment.

For this project, **GitHub Actions** was chosen as the primary CI because the source repository is on GitHub, the Docker and GHCR integrations are seamless, and OIDC eliminates the need for static registry credentials in the pipeline.
