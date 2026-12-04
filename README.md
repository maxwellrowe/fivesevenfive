# Haiku

A Bootstrap 5 social prototype with a PHP/SQLite account backend and vanilla JavaScript UI.

## Run locally

From this directory:

```sh
php -S 127.0.0.1:8081 router.php
```

Open **http://127.0.0.1:8081**. The old Python/static preview on port 8080 has been stopped. Always launch with `router.php`; it serves only approved public files and API routes.

Requirements: PHP 8+ with PDO SQLite, mbstring, and GD. This machine currently has PHP 8.0.15, sufficient for local testing but not a supported production runtime. Use a currently supported PHP version for deployment.

Choose **Sign in → Create account**, enter a display name, username, email, and a password of at least 12 characters (maximum 72 bytes). After registration, use **Account** to edit your name/bio, change your password, or sign out. Reading the feed is public; posting and reactions require an account. Accounts share the same server feed. Test a second account in another browser profile or private window.

## Deploy to Railway from GitHub

The root `Dockerfile` runs PHP 8.4 with Apache and the required extensions.
Apache sends every request through the existing router; application source and
data are outside its document root. `railway.json` configures one replica and a
`/healthz` deployment check that opens the database.

1. Push this directory to a private GitHub repository. Do not commit `.data/`,
   database copies, sessions, or environment secrets.
2. In Railway, create a project from that repository. Railway detects the Dockerfile.
3. Attach a volume to the app service at **`/data`** before deploying. The startup
   script refuses to run in Railway without a matching volume mount.
4. Generate a public Railway domain targeting port **8080**. Set `PORT=8080`,
   `HAIKU_DATA_DIR=/data`, `HAIKU_SECURE_COOKIES=1`, and
   `HAIKU_ORIGIN=https://YOUR-DOMAIN` (no trailing slash). If `HAIKU_ORIGIN` is
   omitted, startup uses `RAILWAY_PUBLIC_DOMAIN` when available. A custom domain
   requires updating `HAIKU_ORIGIN`; use that canonical domain for the app.
5. Deploy, open `/healthz`, then verify registration, login, a post, and an image.
   Redeploy once and confirm the account and post survive. Keep one replica;
   this SQLite deployment is not configured for horizontal scaling.
6. Enable volume backups in Railway and verify a restore before relying on them.
   For a portable SQLite copy, use SQLite's online backup API; do not copy the
   live database file alone while WAL writes are active.
7. Connect the `main` branch for automatic deployments. The included GitHub
   Actions workflow checks PHP and runs account integration tests; enable
   Railway's **Wait for CI** setting before subsequent deployments.

New deployments start with fictional demo posts. Local accounts and posts are
not uploaded automatically. Any migration of local data should use a consistent
database backup and be handled separately from GitHub source deployment.

Railway startup enables trust of its `X-Real-IP` header for per-client rate
limiting. Use Railway HTTP public networking, do not expose a TCP proxy, and do
not put untrusted services in the same private environment. Local development
does not trust this header by default.

Container smoke test (requires Docker):

```sh
docker build -t haiku .
docker run --rm -p 8082:8080 -v haiku-test:/data -e HAIKU_ORIGIN=http://localhost:8082 -e HAIKU_SECURE_COOKIES=0 haiku
```

Open `http://localhost:8082`. This named volume is separate from `.data/`.

## Data and persistence

Users, password hashes, posts, image bytes, likes, bookmarks, and follows are in SQLite. Sessions are separate files. The default data directory is `.data/`, created with owner-only directory permissions and excluded from version control. It survives server restarts. The router refuses all requests to this directory. Never serve the project with a generic static server or expose the source directory directly. For production, set an absolute private directory outside the web root:

```sh
HAIKU_DATA_DIR=/absolute/private/haiku-data php -S 127.0.0.1:8081 router.php
```

Back up the database consistently using SQLite's backup facility; don't copy a running WAL database alone. The server initializes schema version 3 automatically. Four fictional demo haikus and three non-login demo authors populate a new database. Real engagement counts start at zero.

Earlier browser-only posts remain untouched in localStorage and are not imported or assigned to an account. New account posts go to the server. Theme preferences remain browser-local. The current feed returns the latest 200 posts; older posts remain in SQLite but pagination is not implemented yet.

## Mentions, conversations, and profile photos

Use **Send a public haiku to** to mention up to five existing accounts. Type a
username to see suggestions; separate recipients with commas. Mentions are
public metadata outside the three haiku lines and do not affect syllable counts.
The **For you** feed shows mentions and replies to your posts. Use **Refresh**
to fetch new activity; email and push notifications are not sent.

**Reply** opens the composer with the original haiku as context. Replies follow
the same 5–7–5 rules. The reply-count button opens a conversation; **View original**
returns to the parent. Conversations show up to 200 recent direct replies.
**Like / Liked** toggles one like per account and updates the visible count.

In **Account**, upload or remove a profile photo. JPG, PNG, and WebP files up to
10 MB are prepared in the browser; the server validates the JPEG, center-crops
it, and stores a 256×256 version in SQLite. Photos are public and appear beside
posts and people. Existing accounts retain initials until they upload a photo.
The schema upgrade adds tables and indexes without replacing existing data.

## Images and haikus

Attach one JPG, PNG, or WebP up to 10 MB. The client prepares a JPEG no larger than 1440px on either side and limits its encoded size. Transparent pixels are composited onto Ivory. The server independently decodes and re-encodes the JPEG, verifies dimensions, and stores it with the authenticated author's post. Optional alt text is accessibility metadata, not a haiku line. Failed submissions preserve the current draft.

Both client and server enforce the same approximate English 5–7–5 heuristic. It can miscount names, unusual words, and variant pronunciations; it is not a dictionary-based linguistic validator. Unsupported languages and numerals are rejected. Client controls alone cannot bypass server validation.

## Account protections

- Passwords use PHP `password_hash` and `password_verify`, with opportunistic rehashing.
- Sessions use strict mode, cookie-only IDs, HttpOnly and SameSite=Lax cookies, and rotate on authentication.
- Every write needs a session-bound CSRF token; supplied cross-origin requests are rejected.
- Authentication and posting are rate-limited in SQLite.
- Sessions expire after two idle hours or 24 total hours; password changes revoke other sessions.
- Ownership comes from the server session, never a client-provided user ID.
- SQL uses prepared statements; public profiles never expose email addresses or password hashes.
- The router blocks server source, database, tests, and arbitrary file paths.

Session implementation reference: [PHP session security guidance](https://www.php.net/manual/en/features.session.security.management.php).

Before public deployment: use supported PHP, HTTPS, a durable private data directory, and a production web-server configuration that replicates the router's allowlist. Set `HAIKU_ORIGIN=https://your-host.example` and `HAIKU_SECURE_COOKIES=1` behind a trusted HTTPS proxy. The PHP development server is local-only. Email verification, recovery emails, account deletion, moderation, pagination, and production operations are not implemented; an email delivery provider is not connected. Do not treat email addresses as verified identities.

## Checks

```sh
php -l router.php
php -l server/bootstrap.php
php -l server/api.php
php -l server/syllables.php
node --check accounts.js
node --check app.js
node tests/smoke.cjs
node tests/theme.cjs
python3 tests/contrast.py
python3 tests/accounts.py
```

Account integration tests launch a temporary PHP server, use a disposable database, and cover account isolation, sessions, CSRF, rate limits, profile updates, password changes, server validation, and images. Frontend tests use a minimal DOM stub. They do not replace rendered UI and accessibility testing; live browser access was not permitted during development.

## Brand

See [BRAND.md](BRAND.md) and [brand.html](brand.html) for design tokens, logo variants, and the final palette. Google Fonts are optional; system font fallbacks work without internet. Bootstrap 5.3.3 is bundled locally.
