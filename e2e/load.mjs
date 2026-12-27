/**
 * Load test for the public pages of the API. Only for a site of your own.
 *   URL=https://api.example/api/v1/listings/public USERS=20 SECONDS=30 npm run load
 * The API allows one address RATE_LIMIT_IP_PER_MINUTE (1200) requests a minute; past that it
 * answers 429, counted apart here because it means the limit works, not that the API failed.
 */
const url = process.env.URL;
if (!url) {
  console.error("Set URL to the address to test.");
  process.exit(1);
}
const users = Math.min(Number(process.env.USERS ?? 10), 100);
const seconds = Math.min(Number(process.env.SECONDS ?? 20), 60);

const times = [];
const results = { ok: 0, limited: 0, failed: 0 };
const end = Date.now() + seconds * 1000;

await Promise.all(
  Array.from({ length: users }, async () => {
    while (Date.now() < end) {
      const start = performance.now();
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        await response.arrayBuffer();
        if (response.status === 429) results.limited += 1;
        else if (response.ok) {
          results.ok += 1;
          times.push(performance.now() - start);
        } else results.failed += 1;
      } catch {
        results.failed += 1;
      }
    }
  }),
);

times.sort((a, b) => a - b);
const at = (share) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))] ?? 0);
console.log(`${users} users for ${seconds}s:`, results);
console.log(`${(results.ok / seconds).toFixed(1)} answers a second; median ${at(0.5)} ms, 95% within ${at(0.95)} ms, slowest ${at(1)} ms`);
process.exitCode = results.failed > (results.ok + results.failed) * 0.01 ? 1 : 0;
