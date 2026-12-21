import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'https://staging.portfolio.local';
const P95_THRESHOLD_MS = Number(__ENV.K6_P95_THRESHOLD_MS || 500);

export const options = {
  insecureSkipTLSVerify: true,
  stages: [
    { duration: '10s', target: 10 }, // ramp up to 10 virtual users
    { duration: '20s', target: 20 }, // sustain 20 virtual users
    { duration: '10s', target: 0 },  // ramp down to 0
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],                         // < 1% errors (matches 99% availability SLO)
    http_req_duration: [`p(95)<${P95_THRESHOLD_MS}`],       // 95% of requests under threshold (default 500 ms)
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, {
    'GET /api/health returns 200': (r) => r.status === 200,
    'health status is ok': (r) => r.json('status') === 'ok',
  });

  const projects = http.get(`${BASE_URL}/api/projects`);
  check(projects, {
    'GET /api/projects returns 200': (r) => r.status === 200,
  });

  const skills = http.get(`${BASE_URL}/api/skills`);
  check(skills, {
    'GET /api/skills returns 200': (r) => r.status === 200,
  });

  sleep(0.5);
}

