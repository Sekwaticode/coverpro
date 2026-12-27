# CoverPro launch checklist

Checked on 27 December 2026. ✅ in place · 🟡 partly, or needs a deploy or setting · ❌ still to do

## Before real money

These can't be finished in code.

- [ ] **Clerk:** confirm the old secret key was deleted. It's still readable in git history (commit `5c83fc8`), so anyone with access to the repository can see it. Clerk dashboard → API keys.
- [ ] **Authenticator codes:** until this version, setting up two-factor sign-in sent the person's secret to api.qrserver.com to draw the QR code. Ask anyone who set it up earlier to disable and enable it again.
- [ ] **Neon:** choose a plan whose restore window you're happy with, and do one practice restore (see Backups).
- [ ] **Uptime monitor:** create the two monitors below.
- [ ] **Lawyer:** have the terms and privacy policy checked, including the POPIA parts, and register an Information Officer with the Information Regulator.
- [ ] **TradeSafe:** settle the open questions on accepting delivery and partial refunds.
- [ ] **Mailboxes:** check that hello@, legal@, privacy@ and accessibility@coverpro.co.za exist and someone reads them.

## The list

| # | Item | | Where it stands |
|---|---|---|---|
| 1 | Authentication | ✅ | Clerk for users; separate admin accounts |
| 2 | Authorization | ✅ | A test calls every private API route signed out. Fixed: someone could delete another person's portfolio images |
| 3 | Role-based access | ✅ | Client, pro, company owner/member, admin. Role comes from the database, not the request |
| 4 | API security | ✅ | Security headers, size limits, private errors. Fixed: suspended people and removed team members kept live chat connections |
| 5 | Input validation | ✅ | Fixed: portfolio links accepted any address, including `javascript:`; chat accepted web pages as files |
| 6 | SQL injection | ✅ | All queries are parameterised; the two raw fragments use fixed values |
| 7 | XSS | 🟡 | React escapes output. The websites' content policy doesn't restrict scripts yet |
| 8 | CSRF | ✅ | Users send a token, not a cookie; the admin cookie is SameSite and HTTP-only |
| 9 | CORS | ✅ | Only CoverPro's own sites. Tested |
| 10 | Rate limiting | ✅ | Per address, per user, sign-in attempts, and paid features |
| 11 | Secret management | 🟡 | Railway variables. Old Clerk key: see above |
| 12 | Environment variables | ✅ | The API refuses to start if one is missing or wrong |
| 13 | Database permissions | ❌ | The API uses the owner role. A separate role without the right to change tables would limit damage from a leak |
| 14 | Data encryption | ✅ | HTTPS, and encrypted storage at Neon. ID numbers and card numbers are never stored |
| 15 | Sessions | ✅ | Clerk; admin sessions last 12 hours and end when the password changes |
| 16 | Password hashing | ✅ | Clerk for users, scrypt for admins |
| 17 | Dependency scanning | 🟡 | CI and Dependabot added; they start after the push. Next.js upgraded to 16.5.3, because the old version had known remote code execution flaws |
| 18 | Payment verification | ✅ | Payment state is always fetched from TradeSafe, never trusted from the callback or the browser |
| 19 | Webhook security | ✅ | Secret or signature on all three. Tested |
| 20 | Error handling | ✅ | Added error and "not found" pages to all five apps |
| 21 | Mobile | ✅ | Public pages are tested at phone size for sideways scrolling. Dashboards need a look on a real phone |
| 22 | Cross-browser | 🟡 | Tests for Chrome, Firefox, Safari, Android and iPhone added; they run on GitHub after the push |
| 23 | Loading states | ✅ | Added page-level loading to the dashboards |
| 24 | Empty states | 🟡 | Not reviewed screen by screen |
| 25 | Form validation | ✅ | In the forms and again in the API |
| 26 | Accessibility | 🟡 | Public pages are tested automatically; low-contrast text and an unlabelled slider fixed. White on the brand orange (`#e8552a`) is 3.6:1, below the recommended 4.5:1. Dashboards not tested |
| 27 | Code optimisation | ✅ | Fixed: pro search asked Clerk for each person separately; now one cached request |
| 28 | Image optimisation | 🟡 | Some images still skip Next's resizing |
| 29 | Lazy loading | ✅ | Portfolio images and the QR code load when needed |
| 30 | Caching | ✅ | Account checks, names and featured services |
| 31 | Database indexes | 🟡 | Added nine (migration `0049`); applied by the next deploy |
| 32 | Pagination | 🟡 | Lists are paged, but searching pros or companies by text only looks within one page of 20 at a time |
| 33 | SEO | 🟡 | Titles, sharing previews, sitemap and robots.txt added. Google is kept out until `MODE` is `live` |
| 34 | Unit tests | ✅ | `cd services && npm test` |
| 35 | Integration tests | 🟡 | The API over HTTP, for everything refused before the database. Nothing covers a full booking with a database |
| 36 | End-to-end tests | 🟡 | Public pages only. Book → pay → deliver → approve is still tested by hand |
| 37 | Load testing | 🟡 | Script ready (`e2e/load.mjs`), not run against the hosted site |
| 38 | Security testing | 🟡 | This review and the automatic tests. No outside penetration test |
| 39 | Database backups | 🟡 | Neon's point-in-time restore. Confirm the window and practise |
| 40 | Error logging | ✅ | One Minute Logs, and the admin Logs page |
| 41 | Uptime monitoring | ❌ | The address to watch now exists; the monitor doesn't |
| 42 | Performance monitoring | 🟡 | Railway's CPU and memory graphs, and the admin Systems page. No page-speed tracking |
| 43 | Privacy policy | 🟡 | Rewritten to match what CoverPro does. Needs a lawyer |
| 44 | Terms of service | 🟡 | Added prices, escrow and fees. Needs a lawyer |
| 45 | Account deletion | ✅ | In settings for clients and pros; company owners write to support |
| 46 | HTTPS | ✅ | Railway certificates; browsers are now told to always use HTTPS |
| 47 | CI/CD | 🟡 | Added. Run `railway config apply` so that deploys wait for the checks |
| 48 | Staging | ❌ | Going live replaces the test site, so afterwards there's nowhere to try changes. Make a second Railway environment first |
| 49 | Rollback | ✅ | See below |
| 50 | Disaster recovery | 🟡 | See below; not practised yet |

## Turning on the new checks

1. Commit and push. The **CI** checks run on GitHub under Actions.
2. Once they pass, run `railway config plan`, read it, then `railway config apply`. From then on Railway only deploys a push that passed.
3. After the deploy, run **Site tests** by hand once under Actions. It also runs every night.

From this PC, without downloading browsers: `cd e2e`, `npm install`, then `npm run smoke`, and in PowerShell `$env:LOCAL_BROWSER="msedge"; npm test`.

## Uptime monitoring

In any uptime service, check every 5 minutes and alert by email or phone:

- `https://api.<domain>/api/v1/health/ready`: 200 means the API, database, Redis and NATS all work; 503 names the one that doesn't.
- `https://<domain>/`: the website.

Leave Railway's own check on `/api/v1/health`. It only asks whether the process is up, so a short database outage can't block a deploy.

## Backups

Neon keeps a history of the database and can go back to any moment within the plan's restore window. The free plan's window is short: check it under Project settings.

Practise once before launch, and every few months:

1. In Neon, create a branch from a moment an hour ago. This doesn't touch the live database.
2. Open it in the SQL editor and check that recent bookings are there.
3. Delete the branch.

Not covered by Neon: uploaded files (ImageKit), accounts (Clerk) and money (TradeSafe). Each keeps its own data. Keep a copy of `IDENTITY_HASH_SECRET` somewhere safe outside Railway: it can't be recovered or replaced.

## Rollback

- **A bad version:** Railway → the service → Deployments → last good one → Rollback. This doesn't undo database changes, so migrations should only add things; remove columns in a later version.
- **Bad data:** restore Neon to just before it happened. Bookings and payments since then are lost from CoverPro but not from TradeSafe, so compare the two afterwards.

## If something big breaks

1. Find out what: `/api/v1/health/ready`, Railway's logs, and the status pages of Railway, Neon, Clerk and TradeSafe.
2. If money could go wrong, stop the `api` service in Railway. Escrow stays safe at TradeSafe.
3. Roll back or restore, as above.
4. If Railway itself is gone: `.railway/README.md` rebuilds everything from this repository, plus the secrets and the Neon database.
5. Run `npm run smoke` in `e2e`, then check TradeSafe transactions from that period.
6. If personal information was exposed, POPIA requires telling the Information Regulator and the people affected as soon as reasonably possible.

If a key leaks: make a new one at the provider, change it in Railway, redeploy, then delete the old one. Never change `IDENTITY_HASH_SECRET`.
