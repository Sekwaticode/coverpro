/**
 * Quick check of a deployed CoverPro (about 10 seconds, only reads): npm run smoke
 * DOMAIN=example.co.za picks another site.
 */
const domain = process.env.DOMAIN ?? "sekwaticode.co.za";
const site = `https://${domain}`;
const api = `https://api.${domain}`;
let failed = 0;

const check = async (name, run) => {
  try {
    const problem = await run();
    if (problem) throw new Error(problem);
    console.log(`ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}: ${error.cause?.code ?? error.message}`);
  }
};
const get = (url, init) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), ...init });
const status = (url, expected, init) => async () => {
  const response = await get(url, init);
  return response.status === expected ? "" : `status ${response.status}, expected ${expected}`;
};

const HEADERS = ["strict-transport-security", "x-content-type-options", "x-frame-options", "content-security-policy"];
const hasHeaders = (url) => async () => {
  const { headers } = await get(url);
  const missing = HEADERS.filter((name) => !headers.get(name));
  return missing.length ? `missing ${missing.join(", ")}` : "";
};

await Promise.all([
  check("API is up", status(`${api}/api/v1/health`, 200)),
  check("API can reach its database, Redis and NATS", status(`${api}/api/v1/health/ready`, 200)),
  check("API refuses visitors on private routes", status(`${api}/api/v1/contracts/client?role=client`, 401)),
  check("API refuses visitors on admin routes", status(`${api}/api/v1/admin/accounts`, 401)),
  check("Payment callback refuses strangers", status(`${api}/api/v1/tradesafe/callback`, 401, { method: "POST" })),
  check("API ignores other websites (CORS)", async () => {
    const response = await get(`${api}/api/v1/health`, { headers: { Origin: "https://evil.example" } });
    return response.headers.get("access-control-allow-origin") ? "another origin is allowed" : "";
  }),
  ...["/", "/talents", "/agencies", "/signup", "/login", "/terms", "/privacy", "/robots.txt", "/sitemap.xml"].map(
    (path) => check(`Site ${path}`, status(site + path, 200)),
  ),
  check("Site security headers", hasHeaders(site)),
  check("HTTP goes to HTTPS", async () => {
    const response = await get(`http://${domain}`);
    const location = response.headers.get("location") ?? "";
    return location.startsWith("https://") ? "" : `status ${response.status}`;
  }),
  ...["client", "pro", "agency", "admin"].flatMap((name) => [
    check(`${name} dashboard sends visitors to log in`, async () => {
      const response = await get(`https://${name}.${domain}/`);
      const location = response.headers.get("location") ?? "";
      return response.status >= 300 && response.status < 400 && location ? "" : `status ${response.status}`;
    }),
    check(`${name} dashboard security headers`, hasHeaders(`https://${name}.${domain}/coverpro-logo.png`)),
  ]),
]);

console.log(failed ? `\n${failed} failed.` : "\nAll good.");
process.exitCode = failed ? 1 : 0;
