// Jenkinsfile — TurbineOps Lite Test Pipeline
// Declarative pipeline: API → GraphQL → E2E (Chrome) → E2E (Firefox) → Security → Performance
// Environment: Docker Compose spins up NestJS + PostgreSQL + MongoDB + Redis
// Reports: Allure (primary) + HTML (backup) + JSON artifact

pipeline {

  agent {
    docker {
      image 'mcr.microsoft.com/playwright:v1.60.0-jammy'
      args '--network=host -v /var/run/docker.sock:/var/run/docker.sock'
    }
  }

  environment {
    BASE_URL  = 'http://localhost:3000'
    API_URL   = 'http://localhost:4000'
    NODE_ENV  = 'test'
    CI        = 'true'
  }

  options {
    timeout(time: 60, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    ansiColor('xterm')
  }

  stages {

    // ── 1. Environment boot ─────────────────────────────────────────────────
    stage('Boot environment') {
      steps {
        sh 'docker compose up -d --wait'
        sh 'docker compose ps'
        // Wait for NestJS health check — avoids race between Docker ready and app ready
        sh '''
          for i in $(seq 1 30); do
            curl -sf ${API_URL}/api/health && break || sleep 2
          done
        '''
      }
    }

    // ── 2. Install dependencies ─────────────────────────────────────────────
    stage('Install') {
      steps {
        sh 'npm ci'
        sh 'npx playwright install --with-deps chromium firefox'
      }
    }

    // ── 3. API tests — runs fully parallel, fastest feedback ────────────────
    stage('API tests') {
      steps {
        sh 'npx playwright test --project=api --reporter=list,json'
      }
      post {
        always {
          archiveArtifacts artifacts: 'playwright-report/results.json', allowEmptyArchive: true
        }
      }
    }

    // ── 4. GraphQL tests ────────────────────────────────────────────────────
    stage('GraphQL tests') {
      steps {
        sh 'npx playwright test --project=graphql --reporter=list'
      }
    }

    // ── 5. Security tests ───────────────────────────────────────────────────
    stage('Security tests') {
      steps {
        sh 'npm run test:security'
      }
    }

    // ── 6. E2E — Chrome ─────────────────────────────────────────────────────
    stage('E2E — Chrome') {
      steps {
        sh 'npx playwright test --project=e2e --reporter=list'
      }
      post {
        failure {
          // Retain trace zips and screenshots on E2E failure for Trace Viewer
          archiveArtifacts artifacts: 'test-results/**/*', allowEmptyArchive: true
        }
      }
    }

    // ── 7. E2E — Firefox (cross-browser parity) ─────────────────────────────
    stage('E2E — Firefox') {
      steps {
        sh 'npx playwright test --project=e2e-firefox --reporter=list'
      }
      post {
        failure {
          archiveArtifacts artifacts: 'test-results/**/*', allowEmptyArchive: true
        }
      }
    }

    // ── 8. Performance tests ────────────────────────────────────────────────
    stage('Performance tests') {
      steps {
        sh 'npm run test:perf'
      }
    }

    // ── 9. Allure report generation ─────────────────────────────────────────
    stage('Generate Allure report') {
      steps {
        sh 'npm run allure:generate'
      }
    }

  }

  // ── Post pipeline ───────────────────────────────────────────────────────────
  post {

    always {
      // Publish Allure report — requires Allure Jenkins plugin
      allure([
        includeProperties: false,
        jdk: '',
        results: [[path: 'allure-results']],
        reportBuildPolicy: 'ALWAYS',
      ])

      // Publish HTML report as backup
      publishHTML([
        allowMissing: true,
        alwaysLinkToLastBuild: true,
        keepAll: true,
        reportDir: 'playwright-report',
        reportFiles: 'index.html',
        reportName: 'Playwright HTML Report',
      ])

      // Clean up Docker environment regardless of result
      sh 'docker compose down -v'
    }

    success {
      echo "Pipeline passed — all test suites green."
    }

    failure {
      echo "Pipeline failed — check Allure report and archived test-results/ for traces and screenshots."
      // Notify team — replace with your Slack/Teams webhook or email config
      // slackSend channel: '#qa-alerts', message: "TurbineOps test pipeline FAILED — ${env.BUILD_URL}"
    }

    unstable {
      echo "Pipeline unstable — some tests failed. Review Allure report."
    }

  }

}
