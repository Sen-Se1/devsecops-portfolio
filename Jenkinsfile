pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 90, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
        skipDefaultCheckout(true)
    }

    tools {
        nodejs 'NodeJS-22'
    }

    environment {
        API_TEST_IMAGE = 'devsecops-api-test:latest'
        TEST_DATABASE  = 'portfolio_test'

        GITLEAKS_IMAGE = 'ghcr.io/gitleaks/gitleaks:latest'
        SEMGREP_IMAGE  = 'semgrep/semgrep:latest'
        TRIVY_IMAGE    = 'aquasec/trivy:latest'
        SYFT_IMAGE     = 'anchore/syft:latest'
        COSIGN_IMAGE   = 'ghcr.io/sigstore/cosign/cosign:v2.4.1'

        NPM_AUDIT_LEVEL = 'high'

        REGISTRY        = 'docker.io/sen5e1'
        GITOPS_REPO_URL = 'https://github.com/Sen-Se1/devsecops-portfolio-gitops.git'
        GITOPS_BRANCH   = 'main'
        GITOPS_OVERLAYS = 'overlays/dev overlays/staging overlays/production'
    }

    stages {

        stage('Checkout') {
            steps {
                script {
                    try {
                        git branch: "${env.BRANCH_NAME ?: 'Activite-8'}",
                            url: 'https://github.com/Sen-Se1/devsecops-portfolio.git'
                    } catch (err) {
                        echo "Git plugin not available, using script fallback: ${err}"
                        sh '''
                            set -eu
                            BRANCH="${BRANCH_NAME:-Activite-8}"
                            rm -rf .git ./*
                            git clone --branch "$BRANCH" --single-branch \
                              https://github.com/Sen-Se1/devsecops-portfolio.git .
                        '''
                    }
                }
            }
        }

        stage('Get Git SHA') {
            steps {
                script {
                    env.GIT_SHA = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = env.GIT_SHA
                    env.FRONTEND_IMAGE = "devsecops-portfolio:${env.GIT_SHA}"
                    env.API_IMAGE = "devsecops-api:${env.GIT_SHA}"
                    env.FRONTEND_REGISTRY_IMAGE = "${env.REGISTRY}/devsecops-portfolio-frontend:${env.IMAGE_TAG}"
                    env.API_REGISTRY_IMAGE = "${env.REGISTRY}/devsecops-portfolio-api:${env.IMAGE_TAG}"
                }
            }
        }

        stage('Install Dependencies') {
            parallel {
                stage('Install Frontend Dependencies') {
                    steps { sh 'npm ci' }
                }
                stage('Install API Dependencies') {
                    steps { dir('api') { sh 'npm ci' } }
                }
            }
        }

        stage('Test Frontend') {
            steps {
                sh 'npm test -- --runInBand --ci --reporters=default --reporters=jest-junit'
            }
            post {
                always {
                    script {
                        try {
                            junit testResults: 'junit.xml', allowEmptyResults: true
                        } catch (err) {
                            echo "JUnit plugin not available: ${err}"
                            archiveArtifacts artifacts: 'junit.xml', allowEmptyArchive: true
                        }
                    }
                }
            }
        }

        stage('Test API') {
            steps {
                sh '''
                    set -eu
                    docker compose up -d postgres

                    ready=false
                    for i in $(seq 1 30); do
                        if docker compose exec -T postgres pg_isready; then ready=true; break; fi
                        sleep 2
                    done
                    [ "$ready" = "true" ] || { docker compose logs postgres; exit 1; }

                    DB_USER=$(docker compose exec -T postgres sh -c 'printf "%s" "$POSTGRES_USER"')
                    DB_PASS=$(docker compose exec -T postgres sh -c 'printf "%s" "$POSTGRES_PASSWORD"')

                    docker compose exec -T postgres psql -U "$DB_USER" -d postgres -tAc \
                      "SELECT 1 FROM pg_database WHERE datname='$TEST_DATABASE'" | grep -q 1 || \
                      docker compose exec -T postgres psql -U "$DB_USER" -d postgres \
                      -c "CREATE DATABASE $TEST_DATABASE OWNER $DB_USER;"

                    docker build -f api/Dockerfile.test -t "$API_TEST_IMAGE" ./api

                    POSTGRES_CONTAINER=$(docker compose ps -q postgres)
                    NETWORK=$(docker inspect "$POSTGRES_CONTAINER" \
                      --format '{{range $name, $value := .NetworkSettings.Networks}}{{$name}}{{end}}')
                    mkdir -p "$WORKSPACE/api/test-results"

                    set +x
                    docker run --rm \
                      --network "$NETWORK" \
                      --user "$(id -u):$(id -g)" \
                      -e DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@postgres:5432/${TEST_DATABASE}?schema=public" \
                      -e JEST_JUNIT_OUTPUT_DIR=/app/test-results \
                      -e JEST_JUNIT_OUTPUT_NAME=junit.xml \
                      -v "$WORKSPACE/api/test-results:/app/test-results" \
                      "$API_TEST_IMAGE" \
                      sh -c 'npx prisma migrate deploy && npm test -- --reporters=default --reporters=jest-junit'
                '''
            }
            post {
                always {
                    script {
                        try {
                            junit testResults: 'api/test-results/junit.xml', allowEmptyResults: true
                        } catch (err) {
                            echo "JUnit plugin not available: ${err}"
                            archiveArtifacts artifacts: 'api/test-results/junit.xml', allowEmptyArchive: true
                        }
                    }
                    sh 'docker compose down || true'
                }
            }
        }

        stage('Security Scans') {
            parallel {
                stage('Gitleaks Secret Scan') {
                    steps {
                        sh '''
                            set -eu
                            docker run --rm -v "$WORKSPACE:/repo" -w /repo "$GITLEAKS_IMAGE" \
                              git --redact --verbose --exit-code 1 .
                        '''
                    }
                }
                stage('Semgrep SAST Scan') {
                    steps {
                        sh '''
                            set -eu
                            docker run --rm -v "$WORKSPACE:/src" -w /src "$SEMGREP_IMAGE" \
                              semgrep scan --config p/default --metrics=off --error .
                        '''
                    }
                }
                stage('npm audit (Frontend)') {
                    steps {
                        sh '''
                            set -eu
                            npm audit --omit=dev --json > npm-audit-frontend.json || true
                            node ci/npm-audit-gate.js "$NPM_AUDIT_LEVEL" < npm-audit-frontend.json
                        '''
                    }
                }
                stage('npm audit (API)') {
                    steps {
                        dir('api') {
                            sh '''
                                set -eu
                                npm audit --omit=dev --json > npm-audit-api.json || true
                                node ../ci/npm-audit-gate.js "$NPM_AUDIT_LEVEL" < npm-audit-api.json
                            '''
                        }
                    }
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: 'npm-audit-frontend.json, api/npm-audit-api.json', allowEmptyArchive: true
                }
            }
        }

        stage('Build Next.js') {
            steps { sh 'npm run build' }
        }

        stage('Build Docker Images') {
            parallel {
                stage('Build Frontend Docker Image') {
                    steps {
                        script {
                            try {
                                docker.build(env.FRONTEND_IMAGE, '.')
                            } catch (err) {
                                echo "Docker Pipeline plugin not available, using script: ${err}"
                                sh 'docker build -t "$FRONTEND_IMAGE" .'
                            }
                        }
                    }
                }
                stage('Build API Docker Image') {
                    steps {
                        script {
                            try {
                                docker.build(env.API_IMAGE, './api')
                            } catch (err) {
                                echo "Docker Pipeline plugin not available, using script: ${err}"
                                sh 'docker build -t "$API_IMAGE" ./api'
                            }
                        }
                    }
                }
            }
        }

        stage('Scan Images (Trivy)') {
            parallel {
                stage('Trivy Frontend Scan') {
                    steps {
                        sh '''
                            set -eu
                            mkdir -p trivy-reports
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
                              -v "$WORKSPACE/trivy-reports:/reports" "$TRIVY_IMAGE" \
                              image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 \
                              --format json --output /reports/frontend.json "$FRONTEND_IMAGE"
                        '''
                    }
                }
                stage('Trivy API Scan') {
                    steps {
                        sh '''
                            set -eu
                            mkdir -p trivy-reports
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
                              -v "$WORKSPACE/trivy-reports:/reports" "$TRIVY_IMAGE" \
                              image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 \
                              --format json --output /reports/api.json "$API_IMAGE"
                        '''
                    }
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: 'trivy-reports/*.json', allowEmptyArchive: true
                }
            }
        }

        stage('Generate SBOM (Syft)') {
            parallel {
                stage('SBOM Frontend') {
                    steps {
                        sh '''
                            set -eu
                            mkdir -p sbom
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
                              -v "$WORKSPACE/sbom:/out" "$SYFT_IMAGE" \
                              "docker:${FRONTEND_IMAGE}" -o spdx-json=/out/frontend-sbom.spdx.json
                        '''
                    }
                }
                stage('SBOM API') {
                    steps {
                        sh '''
                            set -eu
                            mkdir -p sbom
                            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
                              -v "$WORKSPACE/sbom:/out" "$SYFT_IMAGE" \
                              "docker:${API_IMAGE}" -o spdx-json=/out/api-sbom.spdx.json
                        '''
                    }
                }
            }
            post {
                always { archiveArtifacts artifacts: 'sbom/*.spdx.json', allowEmptyArchive: true }
            }
        }

        stage('Sign Images (Cosign)') {
            steps {
                script {
                    if (!env.COSIGN_KEY_ID && !env.COSIGN_KEY_FILE) {
                        echo 'COSIGN_KEY_ID/COSIGN_KEY_FILE not set; skipping signing.'
                        return
                    }
                    def signCmd = '''
                        set -eu
                        mkdir -p signatures
                        KEY_PATH="${COSIGN_KEY_PATH:-/cosign.key}"
                        FRONTEND_DIGEST=$(docker image inspect "$FRONTEND_IMAGE" --format '{{.Id}}')
                        API_DIGEST=$(docker image inspect "$API_IMAGE" --format '{{.Id}}')
                        printf '%s\\n' "$FRONTEND_DIGEST" > signatures/frontend-image.txt
                        printf '%s\\n' "$API_DIGEST" > signatures/api-image.txt
                        for file in frontend-image api-image; do
                          docker run --rm -v "$WORKSPACE/signatures:/signatures" \
                            -v "$KEY_PATH:/cosign.key:ro" -e COSIGN_PASSWORD="${COSIGN_PASSWORD:-}" \
                            "$COSIGN_IMAGE" sign-blob --key /cosign.key --tlog-upload=false \
                            --output-signature "/signatures/${file}.sig" "/signatures/${file}.txt"
                        done
                    '''
                    if (env.COSIGN_KEY_FILE) {
                        env.COSIGN_KEY_PATH = env.COSIGN_KEY_FILE
                        sh signCmd
                    } else {
                        try {
                            withCredentials([file(credentialsId: env.COSIGN_KEY_ID, variable: 'COSIGN_KEY')]) {
                                env.COSIGN_KEY_PATH = COSIGN_KEY
                                sh signCmd
                            }
                        } catch (err) {
                            echo "Credentials Binding plugin not available: ${err}"
                        }
                    }
                    archiveArtifacts artifacts: 'signatures/*', allowEmptyArchive: true
                }
            }
        }

        stage('Publish Images') {
            steps {
                script {
                    if (!env.REGISTRY_CREDENTIALS_ID) {
                        echo 'REGISTRY_CREDENTIALS_ID not set; skipping publish.'
                        return
                    }
                    def pushCmd = '''
                        set -eu
                        docker tag "$FRONTEND_IMAGE" "$FRONTEND_REGISTRY_IMAGE"
                        docker tag "$API_IMAGE" "$API_REGISTRY_IMAGE"
                        docker push "$FRONTEND_REGISTRY_IMAGE"
                        docker push "$API_REGISTRY_IMAGE"
                    '''
                    try {
                        docker.withRegistry("https://${env.REGISTRY}", env.REGISTRY_CREDENTIALS_ID) {
                            sh pushCmd
                        }
                    } catch (err) {
                        echo "Docker Pipeline plugin not available, using docker login fallback: ${err}"
                        withCredentials([usernamePassword(credentialsId: env.REGISTRY_CREDENTIALS_ID,
                                                          usernameVariable: 'REG_USER',
                                                          passwordVariable: 'REG_PASSWORD')]) {
                            sh '''
                                set -eu
                                printf '%s' "$REG_PASSWORD" | docker login "$REGISTRY" -u "$REG_USER" --password-stdin
                            '''
                            sh pushCmd
                        }
                    }
                }
            }
        }

        stage('k6 Load Test (STAGING)') {
            steps {
                script {
                    def targetUrl = env.K6_TARGET_URL ?: 'https://staging.portfolio.local'
                    sh """
                        set -eu
                        rm -f k6-summary.json
                        docker run --rm \
                          --add-host staging.portfolio.local:192.168.122.115 \
                          --add-host dev.portfolio.local:192.168.122.115 \
                          -e BASE_URL="${targetUrl}" \
                          -v "\$PWD:/scripts:ro" \
                          -v "\$PWD:/out:rw" \
                          grafana/k6:latest \
                          run --summary-export /out/k6-summary.json /scripts/k6/api-load-test.js
                    """
                }
                archiveArtifacts artifacts: 'k6-summary.json', allowEmptyArchive: true
            }
        }

        stage('Update GitOps Repo') {
            steps {
                script {
                    if (!env.GITOPS_CREDENTIALS_ID && !env.GITOPS_TOKEN) {
                        echo 'GITOPS_CREDENTIALS_ID/GITOPS_TOKEN not set; skipping GitOps update.'
                        return
                    }
                    def updateCmd = '''
                        set -eu
                        rm -rf .gitops-tmp
                        if [ -n "${GITOPS_USER:-}" ] && [ -n "${GITOPS_TOKEN:-}" ]; then
                          git clone "https://${GITOPS_USER}:${GITOPS_TOKEN}@${GITOPS_REPO_URL#https://}" .gitops-tmp
                        else
                          git clone "$GITOPS_REPO_URL" .gitops-tmp
                        fi
                        cd .gitops-tmp
                        git checkout "$GITOPS_BRANCH"
                        for overlay in $GITOPS_OVERLAYS; do
                          if [ -f "$overlay/kustomization.yaml" ]; then
                            sed -i -E "s#(value:[[:space:]]*[^[:space:]]*devsecops-portfolio-(api|frontend):)[^[:space:]]*#\\1${IMAGE_TAG}#g" "$overlay/kustomization.yaml" || true
                            sed -i -E "s#(newTag:[[:space:]]*)[^[:space:]]+#\\1${IMAGE_TAG}#g" "$overlay/kustomization.yaml" || true
                          fi
                        done
                        git config user.email "jenkins@devsecops.local"
                        git config user.name "Jenkins CI"
                        git diff --quiet || { git add -A && git commit -m "chore(gitops): promote images to ${IMAGE_TAG} [ci skip]" && git push origin "$GITOPS_BRANCH"; }
                    '''
                    if (env.GITOPS_TOKEN && !env.GITOPS_CREDENTIALS_ID) {
                        sh updateCmd
                    } else {
                        try {
                            withCredentials([usernamePassword(credentialsId: env.GITOPS_CREDENTIALS_ID,
                                                              usernameVariable: 'GITOPS_USER',
                                                              passwordVariable: 'GITOPS_TOKEN')]) {
                                sh updateCmd
                            }
                        } catch (err) {
                            echo "Credentials Binding plugin not available: ${err}"
                        }
                    }
                }
            }
        }

        stage('DAST Scan (OWASP ZAP)') {
            steps {
                script {
                    def targetUrl = env.DAST_TARGET_URL ?: 'https://staging.portfolio.local'
                    sh """
                        set -eu
                        mkdir -p zap-reports
                        chmod 777 zap-reports
                        docker run --rm \
                          --add-host staging.portfolio.local:192.168.122.115 \
                          --add-host dev.portfolio.local:192.168.122.115 \
                          -v "\$PWD/zap-reports:/zap/wrk:rw" \
                          ghcr.io/zaproxy/zaproxy:stable \
                          zap-baseline.py \
                          -t "${targetUrl}" \
                          -r zap-report.html \
                          -J zap-report.json \
                          -w zap-report.md \
                          -I
                    """
                }
                archiveArtifacts artifacts: 'zap-reports/*', allowEmptyArchive: true
            }
        }
    }

    post {
        success {
            echo "Pipeline SUCCESS - ${env.GIT_SHA} (plugins used when available, scripts otherwise)."
        }
        failure {
            echo 'Pipeline FAILURE - check Console Output.'
        }
        always {
            echo 'Pipeline finished.'
        }
    }
}
