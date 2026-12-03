const BASE_URL = process.env.LOAD_TEST_URL || 'http://127.0.0.1:3000';
const CONCURRENCY = Number(process.env.LOAD_TEST_CONCURRENCY || 10);
const ITERATIONS = Number(process.env.LOAD_TEST_ITERATIONS || 30);

const requests = [
  { run: () => fetch(`${BASE_URL}/api/health`), expectStatus: 200 },
  { run: () => fetch(`${BASE_URL}/api/policy/wallet`), expectStatus: 200 },
  {
    run: () =>
      fetch(`${BASE_URL}/api/media/session-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: 'load_room_1',
          uid: 'load_user_1',
          displayName: 'Load Tester',
          role: 'viewer',
        }),
      }),
    expectStatus: 401,
  },
];

async function run() {
  const latencies = [];
  let passed = 0;
  let failed = 0;
  let index = 0;

  async function worker() {
    while (index < ITERATIONS) {
      const current = index++;
      const entry = requests[current % requests.length];
      const start = performance.now();
      try {
        const res = await entry.run();
        const elapsed = performance.now() - start;
        latencies.push(elapsed);
        if (res.status === entry.expectStatus) passed += 1;
        else failed += 1;
      } catch {
        latencies.push(performance.now() - start);
        failed += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;

  console.log(
    JSON.stringify(
      {
        baseUrl: BASE_URL,
        total: ITERATIONS,
        concurrency: CONCURRENCY,
        passed,
        failed,
        p50Ms: Number(p50.toFixed(1)),
        p95Ms: Number(p95.toFixed(1)),
      },
      null,
      2
    )
  );
  if (failed > 0) process.exit(1);
}

run();
