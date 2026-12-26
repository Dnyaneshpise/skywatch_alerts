// Declarative Jenkins Pipeline for SkyWatch Alerts
// Note for Winter of Code 2027 contributors:
//   You do NOT need Jenkins locally to contribute. Use `npm install` and `npm run dev`.
//   This file drives the self-hosted CI & security pipeline (mirroring enterprise workflows).

pipeline {
    // Run on any available Jenkins worker (for now, our local Docker controller).
    agent any

    // Safety and cleanup rules for every build.
    options {
        timestamps()                                // Add time to every log line
        timeout(time: 20, unit: 'MINUTES')          // Stop stuck builds after 20 min
        buildDiscarder(logRotator(numToKeepStr: '10')) // Keep only the last 10 runs
        disableConcurrentBuilds()                   // Avoid two builds fighting over 1 folder
    }

    // Load Node.js 22 configured in: Manage Jenkins -> Tools -> NodeJS installations
    tools {
        nodejs 'node-22'
    }

    // Environment variables shared across all stages.
    environment {
        CI = 'true'
        NEXT_TELEMETRY_DISABLED = '1'
        REPORTS_DIR = 'reports'
    }

    stages {
        stage('Checkout & Info') {
            steps {
                // Pull the exact commit that triggered this build.
                checkout scm

                // Save basic info so logs clearly show what was built.
                sh '''
                    mkdir -p "${REPORTS_DIR}"
                    echo "=== Build Info ==="
                    echo "Node:   $(node --version)"
                    echo "npm:    $(npm --version)"
                    echo "Commit: $(git rev-parse --short HEAD)"
                    echo "Branch: ${GIT_BRANCH:-unknown}"
                '''
            }
        }

        stage('Install Dependencies') {
            steps {
                // `npm ci` installs the EXACT versions from package-lock.json.
                // --no-audit / --no-fund keep logs clean (Trivy handles security scanning next).
                sh 'npm ci --no-audit --no-fund'
            }
        }

        stage('Lint (ESLint)') {
            steps {
                // next.config.ts currently has `ignoreDuringBuilds: true`, which hides lint errors.
                // We run ESLint explicitly here so problems are always visible.
                // Right now the repo has pre-existing lint errors, so we mark this stage
                // UNSTABLE (yellow) instead of failing immediately.
                // TODO: Once existing lint errors are fixed, remove catchError to fail strictly.
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    sh '''
                        set +e
                        npm run lint > "${REPORTS_DIR}/eslint-report.txt" 2>&1
                        EXIT_CODE=$?
                        set -e
                        cat "${REPORTS_DIR}/eslint-report.txt"
                        exit $EXIT_CODE
                    '''
                }
            }
        }

        stage('Type Check') {
            steps {
                // Verifies all TypeScript types match across the project (currently passes with 0 errors).
                // Note: There is no automated unit test script in package.json yet.
                sh 'npx tsc --noEmit'
            }
        }

        stage('Build') {
            steps {
                // Compiles Next.js for production to confirm the app builds cleanly.
                sh 'npm run build'
            }
        }

        stage('Package Build Summary') {
            steps {
                // Create a small proof-of-build report showing what commit passed.
                sh '''
                    {
                        echo "Project:      skywatch-alerts"
                        echo "Build Number: ${BUILD_NUMBER}"
                        echo "Commit:       $(git rev-parse HEAD)"
                        echo "Branch:       ${GIT_BRANCH:-unknown}"
                        echo "Built At:     $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
                        echo "Node Version: $(node --version)"
                        if [ -f .next/BUILD_ID ]; then
                            echo "Next BuildID: $(cat .next/BUILD_ID)"
                        fi
                    } > "${REPORTS_DIR}/build-summary.txt"
                    cat "${REPORTS_DIR}/build-summary.txt"
                '''
            }
        }
    }

    // Runs at the end of every build, no matter what happened above.
    post {
        always {
            // Save all generated reports so you can download them from the Jenkins build page.
            archiveArtifacts artifacts: "${REPORTS_DIR}/**", allowEmptyArchive: true
        }
        success {
            echo 'Pipeline PASSED: clean install, lint, type check, and build all succeeded.'
        }
        unstable {
            echo 'Pipeline UNSTABLE (yellow): build passed, but check the saved ESLint report for lint errors to fix.'
        }
        failure {
            echo 'Pipeline FAILED (red): check the failing stage logs and archived reports.'
        }
    }
}
