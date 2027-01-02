# Hosting CoverPro on Railway

`railway.ts` describes everything that runs: the API, the five websites, Redis and NATS. Postgres stays on Neon. Never put secrets in this folder.

Deploys build from the `main` branch on GitHub, so commit and push first. After the first setup, each push to `main` redeploys only the parts that changed. Run `railway config apply` again only when `railway.ts` changes.

## 1. Prepare

1. Subscribe to the Hobby plan and set a usage limit (Workspace → Usage).
2. Connect GitHub to Railway and give it access to `Sekwaticode/coverpro`.
3. The test database is the Neon project `Coverpro_railway_test` (Frankfurt). Its tables already exist; later deploys update them. `neon env pull` writes its address to `.env.local`.
4. Install the command line tool and create the project:

   ```
   npm install -g @railway/cli
   cd .railway
   npm install
   cd ..
   railway login
   railway init --name coverpro
   ```

## 2. Add the secrets

In the Railway project: Settings → Shared Variables → `production`. Add these **before** the first apply. Most values are in `services/.env`.

| Name | Value |
|---|---|
| `DATABASE_URL` | From `.env.local` in the project root (not `services/.env`, which is the old database) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | From `services/.env` |
| `CLERK_SECRET_KEY` | From `services/.env` |
| `CLERK_JWT_KEY` | The whole key, including the BEGIN and END lines |
| `ADMIN_SESSION_SECRET` | New random value (see below) |
| `IDENTITY_HASH_SECRET` | New random value. Keep a copy: it must never change |
| `TRADESAFE_CLIENT_ID`, `TRADESAFE_CLIENT_SECRET`, `TRADESAFE_CALLBACK_SECRET` | From `services/.env` |
| `VERIFYNOW_API_KEY`, `VERIFYNOW_WEBHOOK_SECRET` | From `services/.env` |
| `IMAGEKIT_PRIVATE_KEY`, `ONE_MINUTE_LOGS_API_KEY` | From `services/.env` |

For a random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

Optional: `ANTHROPIC_API_KEY`, `DAILY_API_KEY`, `DAILY_WEBHOOK_SECRET`. After adding one, also add its name to `OPTIONAL_SECRETS` in `railway.ts`. The Stripe keys are no longer used.

## 3. Deploy

```
railway config plan
railway config apply
```

Read the plan first. The first one should only create things.

## 4. Point the domain at Railway

1. Stop `scripts/tunnels.mjs`.
2. In each website's service and the API: Settings → Networking → Custom Domain. Add the address from the table below, with port `8080`. Railway shows the DNS records it needs.
3. In Cloudflare DNS, replace the tunnel's records with those. Set them to **DNS only** (grey cloud): with Cloudflare's proxy on, `TRUST_PROXY_HOPS` would be wrong.
4. In `railway.ts`, set `DOMAINS_ADDED` to `true`. Run `railway config plan`: it must not remove any domains. Commit the change.

| Service | Address |
|---|---|
| landing | sekwaticode.co.za |
| freelancer | pro.sekwaticode.co.za |
| client | client.sekwaticode.co.za |
| agency | agency.sekwaticode.co.za |
| admin | admin.sekwaticode.co.za |
| api | api.sekwaticode.co.za |

## 5. Check it

- [ ] Open https://api.sekwaticode.co.za/api/v1/health. `yourIp` must match what a "what is my IP" site shows. If not, change `TRUST_PROXY_HOPS` in `railway.ts`; otherwise all visitors share one rate limit.
- [ ] In TradeSafe's sandbox, the callback URL is `https://api.sekwaticode.co.za/api/v1/tradesafe/callback?token=<TRADESAFE_CALLBACK_SECRET>`.
- [ ] Add an admin. From `services/`, with `DATABASE_URL` in `.env` temporarily set to the new database: `npm run admin -- add you@example.com "Your Name"`. Then sign in to the admin site.
- [ ] Sign up as a pro and as a client, then publish, book, accept, pay, submit and approve.
- [ ] `cd e2e && npm install && npm run smoke` passes.
- [ ] Two browsers: chat messages and notifications arrive without refreshing.

Emails are only written to the logs while testing.

## 6. Switch to real money

Not before TradeSafe has answered the questions about partial refunds and fees.

1. Get live access from TradeSafe and VerifyNow, a production instance in Clerk, and a verified sending domain in Resend.
2. Create another new, empty database in Frankfurt. Never reuse the test one: its payout accounts and ID checks aren't real.
3. Add these shared variables. The values must be the live ones, with new random secrets:
   `LIVE_DATABASE_URL`, `LIVE_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `LIVE_CLERK_SECRET_KEY`, `LIVE_CLERK_JWT_KEY`, `LIVE_ADMIN_SESSION_SECRET`, `LIVE_IDENTITY_HASH_SECRET`, `LIVE_TRADESAFE_CLIENT_ID`, `LIVE_TRADESAFE_CLIENT_SECRET`, `LIVE_TRADESAFE_CALLBACK_SECRET`, `LIVE_VERIFYNOW_API_KEY`, `LIVE_VERIFYNOW_WEBHOOK_SECRET`, plus `RESEND_API_KEY` and `EMAIL_FROM` (for example `CoverPro <notifications@sekwaticode.co.za>`).
4. Set the callback URL in TradeSafe's live account, using the live callback secret.
5. In `railway.ts`, change `MODE` to `"live"`. Then run `railway config plan` and `railway config apply`.
6. Add an admin to the live database.
7. Between people you know, do two single-milestone bookings: pay one out, and cancel the other for a refund. Check both against the bank statements before inviting anyone else.

This replaces the test site: both use the same addresses.

## If something goes wrong

- **A deploy failed:** the version before it keeps running. Open the service → Deployments → logs.
- **A bad version is live:** Deployments → the last good one → Rollback. This doesn't undo database changes.
- **The API won't start:** the log names the missing setting.
- **The API needs exactly one copy.** Don't raise its replicas: chat and notifications would stop reaching some people.
