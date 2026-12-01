// Performance test (load test) of the read routes, with autocannon.
// It sends many requests at the same time to the running API and checks two thresholds:
//   - no error answer (every response is a 2xx),
//   - the response time of 97.5 % of the requests stays under MAX_P97_5_MS.
// Only GET routes are tested, so it never changes the data. The server must already run.
//   npm run dev                         (in another terminal)
//   npm run test:perf
// Optional: API_URL (default http://localhost:3000/api), CONNECTIONS (default 20), DURATION (seconds, default 10).
import autocannon from 'autocannon';

const API_URL = process.env.API_URL ?? 'http://localhost:3000/api';
const CONNECTIONS = Number(process.env.CONNECTIONS ?? 20);
const DURATION = Number(process.env.DURATION ?? 10);
const MAX_P97_5_MS = 500;

const scenarios = [
  { name: 'Public gallery, page 1', path: '/announcements?page=1' },
  { name: 'Gallery with a keyword search', path: '/announcements?page=1&q=bag' },
  { name: 'Reference data (categories and places)', path: '/reference-data' },
];

const reachable = await fetch(`${API_URL}/reference-data`).then((r) => r.ok).catch(() => false);
if (!reachable) {
  console.error(`The API does not answer at ${API_URL}. Start the server first (npm run dev).`);
  process.exit(2);
}

console.log(`${CONNECTIONS} simultaneous connections for ${DURATION} seconds on each route.\n`);
let failed = false;

for (const scenario of scenarios) {
  const result = await autocannon({ url: `${API_URL}${scenario.path}`, connections: CONNECTIONS, duration: DURATION });
  const errors = result.errors + result.timeouts + result.non2xx;
  const p975 = result.latency.p97_5;
  const ok = errors === 0 && p975 <= MAX_P97_5_MS;
  failed ||= !ok;
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${scenario.name}\n` +
      `     ${Math.round(result.requests.average)} requests/s, average ${result.latency.average} ms, ` +
      `97.5 % under ${p975} ms (limit ${MAX_P97_5_MS} ms), errors: ${errors}`,
  );
}

console.log(failed ? '\nThresholds NOT met.' : '\nAll thresholds met.');
process.exit(failed ? 1 : 0);
