# Security

Application security for the code an agent writes and the pipeline that ships it: authorization, injection and input
handling, authentication and sessions, secrets, runtime headers, supply chain, personal data, incident response and LLM
features. Read when a card adds or changes a route, an outbound call, an upload, a role, a secret, a personal datum, a
dependency, a Dockerfile or a workflow; only the sections its Tasks touch. The ASVS 5.0.0 matrix per card lives in
`templates/asvs-level-1.md` and `templates/asvs-level-2.md` (module security-l2); the threat model and inventories in `templates/system-design.md`;
rotation and incident steps in `templates/runbook.md` (module infra). Mechanisms: `static` a command or Semgrep rule over the diff, `probe`
an attack against the running app (`http-attack`), `test` an automated test, `lens` a reviewer question with written evidence.
`[NV]` marks guidance not verified; it is never the only evidence of a `meets`. Commands are syntax to validate on first
use; several `-P` regexes need `rg` with PCRE2. Generated code fails most on XSS and log injection (B37), and an agent most
often breaks object-, function- and property-level authorization (B52 API1, API3, API5).

## Rules

### Authorization

- **SEC-AZ-02** · Every read, update and delete by id filters by owner or tenant in the query itself, never "fetch by id, then compare"; list endpoints filter the same way; an unguessable id does not replace the check · mechanism: test, probe · B52 API1, B10
  Test with two users: B gets 403/404 on GET/PUT/PATCH/DELETE of A's id and does not see A in the list.
- **SEC-AZ-01** · Deny by default: every route requires authentication and an explicit policy; public routes are a named allow-list; every route added in the diff has its auth middleware or is on the list · mechanism: test, static · B10, B2 A01
  A test walks the router's registered routes without credentials; only allow-listed ones answer other than 401/403. Diff: ``git diff main... -U0 -- src/ | rg "^\+.*\.(get|post|put|patch|delete)\("`` reviewed against the list.
- **SEC-AZ-06** · The role check for privileged routes sits in the route's policy, not in the UI; a low-privilege user calling each privileged route gets 403 · mechanism: test, probe · B52 API5, B10
  Same walk as SEC-AZ-01, logged in as a regular user, over the routes the spec or config marks admin.
- **SEC-AZ-05** · Write side of property-level authorization: input goes through an allow-list schema with unknown keys stripped or rejected; `role`, `isAdmin`, `ownerId`, `tenantId`, `price`, `id` never come from the client; never `create(req.body)` · mechanism: static, test, probe · B40 "Allow-list fields", B52 API3
  A block-list alone fails: a field added later is bindable. Grep `\.(create|update|insert|save|upsert)\(\s*(req\.body|body|input|\{\s*\.\.\.req\.body)` and `Object\.assign\(\w+,\s*req\.body`; probe sends `role`, `isAdmin`, `ownerId`, `__proto__` and diffs the read-back.
- **SEC-AZ-07** · Read side: a response is built from an explicit field list (`select`, a mapper), never the whole row or document · mechanism: probe · B52 API3, B40
  Fail on keys the card's `## Specs` did not name (`passwordHash`, `deletedAt`, `internal*`).
- **SEC-AZ-03** · Multi-tenant: the tenant comes from the session, never from body, query or params; data access goes through a layer that injects the tenant filter, or Row-Level Security · mechanism: static, test · B10 [NV RLS]
  `rg -n "req\.(body|query|params)\.(tenantId|orgId|companyId)" src/` is empty; cross-tenant test as SEC-AZ-02.
- **SEC-AZ-04** · Authorization lives in one place and fails closed: an exception in the check denies · mechanism: test · B10, B2 A10
  A mocked permission provider that throws yields 403/500 with no data.
- **SEC-AZ-08** · A flow abusable by volume or order (one-time token, coupon, signup, reset, quota) has a per-user limit and a state check; steps cannot be skipped · mechanism: test · B52 API6, B1 V2.3.1
  Tests: reuse, two concurrent uses, going below zero.

### Injection and input

- **SEC-IN-01** · SQL values go through placeholders or ORM parameters, never concatenation or a template literal in a query string · mechanism: static · B42, B1 V1.2.4
  Fail on a non-tagged template or `+` inside `query(`, `execute(`, `$queryRawUnsafe`, `sequelize.query`, `knex.raw`, `sql.raw`, `Prisma.raw`. Binding into a stored procedure does not make its internal dynamic SQL safe.
- **SEC-IN-02** · Identifiers that cannot be bound (column, table, `ORDER BY` field, direction) are mapped from a closed allow-list in code, never taken from the request; direction becomes the literal `ASC`/`DESC` · mechanism: probe, static · B42 "Parameters can't carry table names, column names, or keywords"
  Quoting an identifier does not limit which columns are reachable. Probe: `?sort=id;--`, `nonexistent`, `password` answer 400, never 500 or the column's data.
- **SEC-IN-03** · No `eval`, `new Function`, `vm.runIn*`, `setTimeout("string")`; OS commands only via `execFile`/`spawn` with an argument array, no `shell: true`, and arguments validated by allow-list · mechanism: static · B43, B2 A05
  Semgrep `sdd-sec-ai-06-eval` and `sdd-sec-ai-06-exec-interp` (`.claude/rules/semgrep/sdd.yml`); argument separation does not replace validation.
- **SEC-IN-04** · Output is encoded for its context: text to the DOM as text; raw-HTML sinks (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`, `{@html}`, `bypassSecurityTrust*`) receive only HTML sanitized by a maintained library (DOMPurify); URLs from input allow only `http`, `https`, `mailto` · mechanism: static, test · B1 V1.2.1–V1.2.3, V3.2.2, B41
  Each sink hit needs a sanitizer import in the same file. Test: a stored `<img src=x onerror=…>` rendered in the browser runs nothing; a stored `javascript:alert(1)` link is rejected or inert. Validation is not encoding.
- **SEC-IN-05** · Every request value is validated on the server at the boundary by allow-list (type, format, length, range); rejected, never repaired; size and nesting limits apply before parsing · mechanism: test, probe · B41, B1 V2.2.1, V2.2.2, B2 A06
- **SEC-IN-06** · A regex that runs on request input is anchored, has no nested or overlapping quantifiers, and the input length is bounded before matching; a request value placed inside a regex is escaped · mechanism: static · B1 V1.3.12, V1.2.9
  Check new regexes in the diff with `safe-regex2` or `recheck`.
- **SEC-IN-07** · Prototype pollution: request-keyed data goes in `Map`/`Set` or `Object.create(null)`, not object literals; no recursive merge, `_.merge`, `lodash.set` or `obj[req.body.key] =` fed by request keys · mechanism: probe, static · B1 V15.3.6, B46
  Removing `__proto__` is not enough (`constructor.prototype` also pollutes); `Object.seal` does not protect; `node --disable-proto=delete` is defense in depth. Probe: `{"__proto__":{"polluted":1}}` and `{"constructor":{"prototype":{"polluted":1}}}`, then no read returns `polluted`.
- **SEC-IN-08** · No insecure deserialization of external data (`node-serialize`, `unserialize(`, `pickle.loads`, `BinaryFormatter`, `ObjectInputStream`, `yaml.load` without a safe loader); JSON with schema validation · mechanism: static · B1 V1.5.2
- **SEC-IN-09** · SSRF: a request value that chooses host, scheme or port goes through an allow-list of protocols, domains, paths and ports; for a known destination accept an id and build the URL · mechanism: static, test · B1 V1.3.6, B44, B52 API7
  For arbitrary destinations (webhooks): resolve, require every A/AAAA to be public (block loopback, RFC 1918, link-local 169.254.169.254, ULA, multicast; unmap `::ffff:0:0/96` and NAT64 first), connect to the validated IP keeping the hostname for `Host`/SNI, reject a URL two parsers disagree on (V1.5.3). A value that only fills a path on a fixed host is not SSRF, unless that host redirects (SEC-IN-10). Test with a stub resolver: `127.0.0.1`, `169.254.169.254`, `::ffff:127.0.0.1`, `localhost`, `http://a@b` all rejected.
- **SEC-IN-10** · Outbound calls do not follow redirects unless intended; when they must, each hop is re-validated as SEC-IN-09 · mechanism: test, static · B1 V15.3.2, B44
  Test: an allowed host answering `302 Location: http://127.0.0.1` is not followed.
- **SEC-IN-11** · Open redirect: a redirect to a host the app does not control happens only for an allow-listed target; `next`, `returnTo`, `redirect`, `url` accept relative paths or allow-listed hosts · mechanism: probe · B1 V3.7.2
  Probe sends `https://evil.example`, `//evil.example`, `/\evil.example`, `javascript:`; expect 4xx or a relative `Location`.
- **SEC-IN-12** · File upload: authenticated, authorized, CSRF-protected; extension allow-list checked after decoding (reject double extensions, null bytes, `:`); magic bytes checked as well as `Content-Type`; stored name generated server-side; size limited, and archives limited after decompression; stored outside the webroot and served by an id-to-file handler with `Content-Disposition: attachment` and `nosniff`; images re-encoded and stripped of metadata · mechanism: probe, test · B45, B1 V5.3.2
  SVG is active content: sanitize it (V1.3.4) and serve user files as `attachment` or under a sandbox CSP (V3.2.1). Probe: `shell.php.jpg`, a `.jpg` with HTML, `../../x` as name, SVG with a script, one byte over the limit, a gzip bomb; each 4xx. Only when the card has an upload.

### Authentication and session

- **SEC-AUTH-06** · Session cookie `__Host-` with `Secure; HttpOnly; SameSite=Lax|Strict; Path=/`, no `Domain`; id from a CSPRNG with ≥64 bits of entropy, carrying no data; new id after login and any privilege change, never an id the server did not issue; idle and absolute expiry on the server; logout invalidates on the server; `Cache-Control: no-store` on authenticated responses · mechanism: test, probe · B7
  `Set-Cookie` matches `/^__Host-[^=]+=.*;\s*Secure.*HttpOnly.*SameSite=(Lax|Strict)/i`; id differs before/after login; the old cookie gets 401 after logout.
- **SEC-AUTH-08** · JWT: verify with `verify` and a fixed algorithm list (never `decode` server-side); validate `iss`, `aud`, `exp`, `nbf`; never take the key from the header; HMAC secret ≥256 bits from a CSPRNG, never a literal (`"secret"`, `"changeme"`); one secret per issuer–audience pair; short access-token life with revocation by `jti`/session or rotating refresh; nothing sensitive in claims · mechanism: static, test · B9, B13
  `rg -n "jwt\.decode\(|jwtDecode\(" src/ --glob "!**/*.test.*"` empty outside the UI; `rg -n "jwt\.verify\([^)]*\)" src/ | rg -v algorithms` empty; `rg -n -i "jwt\.sign\([^,]+,\s*['\"](secret|changeme|test|dev)" src/` empty. Test: `alg:none`, another key, expired, foreign `aud` all 401. For a first-party browser app prefer a server session.
- **SEC-AUTH-02** · Passwords per NIST 800-63B-4: at least 15 characters (8 inside MFA), accept at least 64, spaces and Unicode (NFC before hashing), no composition rules, no periodic rotation, whole-password check against a compromised list with the reason shown, no hints or security questions, no truncation, paste allowed · mechanism: test · B20 §3.1.1.2, B5
  Tests: 14 characters rejected without MFA, 64 accepted, `password123456789` rejected by the blocklist.
- **SEC-AUTH-03** · Hash with Argon2id (m≥19 MiB, t≥2, p=1); scrypt N=2^17, r=8, p=1 if no Argon2; bcrypt cost ≥10 with the 72-byte cap rejected explicitly, legacy only; PBKDF2-HMAC-SHA256 600,000 iterations under FIPS · mechanism: static, test · B8
  ``rg -n -i "createHash\(['\"](md5|sha1|sha256)['\"]\).*pass" src/`` empty; a test reads the stored hash prefix `$argon2id$v=19$m=19456,t=2,p=1` or higher.
- **SEC-AUTH-10** · Secrets, tokens, signatures, HMACs and password hashes are compared in constant time (`crypto.timingSafeEqual` on equal-length buffers; hash both sides first when lengths may differ), never with `===` · mechanism: static · B5, B11
  Flag `===`/`==` against a variable named `token|secret|signature|hmac|digest`.
- **SEC-AUTH-11** · Tokens, session ids, codes and nonces come from `crypto.randomBytes`/`randomUUID`, never `Math.random` · mechanism: static · B11
  `rg -n "Math\.random\(\)" src/ | rg -i "token|code|otp|nonce|secret|id"` is empty.
- **SEC-AUTH-04** · Attempts are limited per account (not only per IP) with a threshold, window and exponential delay or lock that cannot be used to deny service; the ceiling comes from the threat model · mechanism: test, probe · B5, B20
  N+1 failures on one account from different `X-Forwarded-For` values get 429 or a delay; the user recovers through the reset flow.
- **SEC-AUTH-05** · Login, signup and recovery answer the same body, status and similar time whether the account exists or not; the missing-account path also runs the hash · mechanism: test · B5
- **SEC-AUTH-01** · MFA required for privileged accounts and offered to all: at login (API and mobile too), on changing password or email, disabling MFA and raising privileges; passkeys/WebAuthn or TOTP before SMS · mechanism: test · B6, B5
- **SEC-AUTH-09** · Re-authenticate with the current password before changing password, email, MFA, billing data or exporting personal data · mechanism: test · B5, B6
- **SEC-AUTH-07** · No session or access tokens in `localStorage`/`sessionStorage` [kit: stricter than ASVS V14.3.3, which allows session tokens there] · mechanism: static · B7
  `rg -n -i "(localStorage|sessionStorage)\.setItem\(.*(token|jwt|session|auth)" src/` is empty.

### Runtime and HTTP

- **SEC-RT-08** · CSRF on cookie-authenticated non-safe methods: `Sec-Fetch-Site: cross-site` is untrusted; without `Sec-Fetch-*`, `Origin`/`Referer` must match the full origin; a missing header or `Origin: null` is not same-origin; state never changes on GET or HEAD; the login form carries a pre-session token · mechanism: probe · B47, B1 V3.5.1–V3.5.3
  `SameSite` is defense in depth, not the defense: `Lax` sends cookies on top-level GET and sibling subdomains are same-site.
- **SEC-RT-02** · CORS closed by default: no `*` on authenticated routes, never reflect the received `Origin`, never `*` or `origin: true` with credentials; an exact origin list per environment · mechanism: static, test · B13, B39
  `rg -n "cors\(\s*\)|origin:\s*(true|['\"]\*['\"])" src/` is empty (`cors()` with no options is `*`); `Origin: https://evil.example` gets no `Access-Control-Allow-Origin`.
- **SEC-RT-07** · On an exception the response is generic: no stack, SQL or path; detail goes to the log with a correlation id that the body carries · mechanism: test, probe · B2 A10, B13, B10
  Body of 4xx/5xx has no `at `, `Error:`, `SELECT`, absolute paths.
- **SEC-RT-03** · Rate limits per client and per account on login, signup, recovery, expensive endpoints and webhooks; 429 with `Retry-After`; limits on body size, page size and time · mechanism: test, probe · B13, B1 V15.1.3, V15.2.2, B52 API4
- **SEC-RT-01** · Browser-facing headers: CSP, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'` or `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` with unused features off, HSTS `max-age` ≥ one year (`preload` is a person's decision: a lapsed certificate locks users out); COOP `same-origin` only where no OAuth popup needs `window.opener`; `X-XSS-Protection` absent or `0`; JSON APIs send `application/json` and `nosniff`; 405 outside the method list, 415 on an unsupported `Content-Type` · mechanism: probe, test · B13
  No `X-Powered-By` and no version in `Server` (B1 V13.4.6). `curl -sI` on `/` and on an API route asserts each header.
- **SEC-RT-05** · Minimal network surface: only the app port exposed; database, cache and queues private; Kubernetes NetworkPolicy deny-all by default; dev ports bound to `127.0.0.1`; admin, metrics, docs and debug unreachable from the Internet · mechanism: static, test · B15, B13, B1 V13.4.2, V13.4.5
  `rg -n "/var/run/docker.sock" .` empty; `/metrics`, `/docs`, `/debug` from outside give 404/401.
- **SEC-RT-06** · Separate dev, staging and production accounts, credentials, databases and domains; nothing in production reachable from dev; debug off in production · mechanism: test · B4, B3, B1 V13.4.2
  Startup test with `NODE_ENV=production` asserts no stack trace in an error response.
- **SEC-RT-04** · Container runs as non-root with a read-only root filesystem, `cap_drop: ALL`, `no-new-privileges` and CPU/memory limits · mechanism: static · B15, B27 [NV controls]
  `rg -P -q "^USER\s+(?!root|0\b)" Dockerfile`; Kubernetes `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `resources.limits`.

### Secrets

- **SEC-SECR-03** · No secret in code, history, image or bundle: not as a literal, not as a fallback (`process.env.X || "…"`), not in Dockerfile `ARG`/`ENV`, layers, source maps or `NEXT_PUBLIC_`/`VITE_`/`REACT_APP_` variables · mechanism: static · B1, B11, B15, B37
  ``rg -n "process\.env\.[A-Z_]+\s*(\|\||\?\?)\s*['\"][^'\"]{8,}['\"]" src/`` empty; `gitleaks dir dist/` after build; `trivy image --scanners secret`; secrets in build via `RUN --mount=type=secret`.
- **SEC-SECR-04** · `.env` is local only and gitignored; a versioned `.env.example` lists every key with fictitious values; the app fails at startup when a required variable is missing · mechanism: static, test · B28, B4
  `git check-ignore -q .env && test -f .env.example`; a config-schema test.
- **SEC-SECR-10** · No secret or personal data in logs, error bodies, traces, spans or URLs: the logger redacts by field name and pattern (`password`, `authorization`, `token`, `cookie`, `apiKey`), no `console.log(req.body)` or raw `err` dumps, and a test proves the redaction · mechanism: test, static · B4, B12, B13, B7
  `rg -n "console\.(log|error)\(.*(req\.(body|headers)|token|password|secret)" src/` and `rg -n "[?&](token|api_key|password)=" src/` empty.
- **SEC-SECR-05** · Secrets reach the app through the manager's API/SDK or a read-only mounted volume; environment variables are never printed (`/env`, error dumps, `printenv`, `set -x` in CI) · mechanism: static · B31, B15, B28
  12-Factor recommends env, GCP and Kubernetes guidance discourage it; env is acceptable if never dumped.
- **SEC-SECR-02** · Outside the local machine secrets come from a secrets manager (Vault/OpenBao, cloud secret managers, Doppler, 1Password, Infisical, or the orchestrator's encrypted store), one space per environment; production and development share none · mechanism: static · B1 V13.3.1, B4, B31
- **SEC-SECR-08** · Least privilege per secret: one per service and purpose, never the admin credential in the app, read permission per secret · mechanism: static · B1 V13.3.2, B4, B31
  `rg -n "(root|admin|sa|postgres):[^@]*@" .env.example src/` is empty.
- **SEC-SECR-07** · Prefer credentials that need no rotation: workload identity and OIDC (CI to cloud, app to database), dynamic credentials with a TTL · mechanism: static · B22, B31, B29
  No `AWS_SECRET_ACCESS_KEY`, `AZURE_CLIENT_SECRET`, `credentials_json` in workflows; deploy jobs use `id-token: write`.
- **SEC-SECR-01** · An inventory lists every secret with purpose, consumer, owner, location per environment, privileges, creation date, rotation frequency and last rotation, never values · mechanism: static · B4, B11, B31
  Every `process.env.X` used in `src/` appears in the inventory of `system-design.md`.
- **SEC-SECR-06** · Each secret rotates at the frequency its inventory row states, automated where the manager allows it, with two valid credentials during the change; user passwords do not rotate by calendar · mechanism: static · B4, B1 V13.3.4 (L3, kit criterion), B11
  A script fails when `last rotation + frequency` is past. 60–90 days is an example, not a standard.
- **SEC-SECR-09** · On a leak: revoke → issue a replacement → deploy → verify the old one fails → clean the leak's location → review use during the exposure window → record; revoke everything exposed in one operation · mechanism: test · B4, B11, B38
  Deleting the commit revokes nothing. A non-atomic rotation caused the March 2026 Trivy compromise (B38).
- **SEC-SECR-11** · Secrets are scanned at pre-commit and in CI: gitleaks pinned in `.pre-commit-config.yaml`, `gitleaks git --log-opts="origin/main..HEAD"` in CI; a second detector (Betterleaks, trufflehog) is evaluated · mechanism: static · B4, B16, B39
- **SEC-SECR-12** · Forge push protection is on and each bypass is reviewed as an incident · mechanism: static · B22 [NV `gh api` field path]

### Supply chain and CI/CD

- **SEC-SC-11** · A new dependency is checked before it enters: it exists under that exact name (not a hallucinated one or a conflation of two real names), and its age, maintainers, last release within 12 months and Scorecard meet the repo's threshold · mechanism: static, lens · B48, B24, B36
  `scorecard --repo=github.com/<org>/<pkg> --format=json | jq .score`; the threshold is the repo's. Also DEP-02.
- **SEC-SC-13** · Third-party install scripts do not run by default; the needed ones are enabled by name · mechanism: static · B48
  `npm ci --ignore-scripts` then `npm rebuild <pkg>`; pnpm `onlyBuiltDependencies` [NV]. Also DEP-05.
- **SEC-SC-12** · The update bot waits after publication (≥3 days; 14 with third-party automerge), groups updates, automerges only patch and dev with green tests, leaves majors to a person, and applies security updates without waiting · mechanism: static · B50, B51
  Renovate `config:best-practices` with `minimumReleaseAge`; `.npmrc` `min-release-age`; Dependabot `cooldown`. Also DEP-03.
- **SEC-SC-01** · Third-party CI steps pinned by full commit SHA (tag as a comment), base images by digest, dev tools by exact version, updated by a bot · mechanism: static · B22, B24, B38
  ``rg -n -P "uses:\s*[^@]+@(?![0-9a-f]{40}\b)" .github/workflows/ | rg -v "uses:\s*\./"`` and `rg -n "^FROM\s+[^@\s]+(\s|$)" Dockerfile*` are empty. tj-actions (CVE-2025-30066) and trivy-action (CVE-2026-33634) moved tags to malicious commits. Also DEP-04.
- **SEC-SC-10** · Dependency confusion is prevented: own scopes reserved in the public registry and the registry fixed per scope (`@org:registry=` in `.npmrc`) · mechanism: static · B1 V15.2.4 (L3, kit criterion)
- **SEC-SC-03** · No dangerous workflows: no `${{ github.event.* }}` inside `run:` (pass it through `env:`), no PR checkout in `pull_request_target`/`workflow_run`, no self-hosted runners in public repos · mechanism: static · B22, B24, B16 CICD-SEC-4
  `rg -n 'run:.*\$\{\{\s*github\.event\.' .github/workflows/` is empty.
- **SEC-SC-02** · `GITHUB_TOKEN` read-only at workflow level; write only in the job that needs it · mechanism: static · B22, B24, B16 CICD-SEC-5
  Every workflow has a top-level `permissions:`; no `write-all`.
- **SEC-SC-09** · A written remediation term per severity, and nothing in production past it; `npm audit --omit=dev --audit-level=high` also on a schedule · mechanism: static · B1 V15.1.1, V15.2.1, B19 [NV task ID]
- **SEC-SC-06** · Minimal base image (distroless, `-slim`, `scratch`), multi-stage, scanned in CI with a severity cut · mechanism: static · B15
  `trivy image --severity HIGH,CRITICAL --exit-code 1 app:ci` or `grype app:ci --fail-on high` [NV flags].
- **SEC-SC-08** · The SBOM is generated from the deployed image, attached to the release and rescanned on new CVEs · mechanism: static · B15, B1 V15.1.2, B24
- **SEC-SC-07** · Infrastructure as code (Terraform, Kubernetes, Helm, Dockerfile, workflows) is scanned in CI and high findings block · mechanism: static · B16, B39
  `checkov -d . --compact` or `trivy config --severity HIGH,CRITICAL --exit-code 1 .` [NV flags].
- **SEC-SC-05** · Published images, packages and binaries are signed with provenance from a hosted build (SLSA Build L2+), and the deploy verifies both · mechanism: static · B23, B25, B26
  `cosign sign`/`cosign verify` with OIDC; npm trusted publishing [NV flags]. Also VER-11: nobody publishes from a laptop.
- **SEC-SC-04** · The main branch merges only through a PR with review and required checks, admins included · mechanism: static · B16, B24
  `gh api repos/{o}/{r}/branches/main/protection` shows `enforce_admins.enabled=true` [NV shape].

### Personal data and transport

- **SEC-DAT-01** · TLS on all transit, internal too: 1.3 by default, 1.2 accepted, 1.0/1.1 off; the client verifies certificates and never turns verification off · mechanism: static · B14, B1 V12
  Semgrep `sdd-sec-ai-04-tls-off` (`.claude/rules/semgrep/sdd.yml`) catches `rejectUnauthorized: false`, `NODE_TLS_REJECT_UNAUTHORIZED = '0'`; `rg -n "strictSSL:\s*false|verify\s*=\s*False|InsecureSkipVerify:\s*true|--insecure" .` empty; PG `sslmode=verify-full`.
- **SEC-DAT-03** · An inventory of personal data: field, subject, category under the applicable norm (GDPR art. 9, Ley 25.326 art. 2), purpose, legal basis, location (tables, logs, backups, third parties, analytics, LLM providers), retention, deletion; every new PII field in the diff appears in it · mechanism: static · B32, B34 art. 5, B1 V14.1.1, V14.2.3
- **SEC-DAT-05** · Retention per personal datum with automatic deletion or anonymization on expiry, logs, replicas and backups included · mechanism: test · B32, B34 art. 5(1)(e), B1 V14.2.7 (L3, kit criterion)
- **SEC-DAT-07** · Data-subject rights have a tested path: access/export, rectification and erasure within the norm's term (GDPR one month; Ley 25.326: 10 calendar days for access, 5 business days for rectification and erasure), derived tables and third parties included · mechanism: test · B32 arts. 14, 16, B34 art. 12(3)
- **SEC-DAT-02** · Encryption at rest for disks, databases, buckets and backups with keys in a separate KMS; the most sensitive fields with application-level envelope encryption · mechanism: static · B11, B33, B34 art. 34
- **SEC-DAT-06** · Backups encrypted, accessed separately from production, restored as a test periodically (DB-OPS-05) · mechanism: static · B33, B11
- **SEC-DAT-08** · No real personal data in development, tests or fixtures · mechanism: static · B33 [NV annex], B4

### Threat model and incidents

- **SEC-TM-01** · The first card of a repo writes a lightweight threat model, and a card that adds a component, data store, integration, role or exposed surface (route, webhook, upload, queue) updates it in `system-design.md` · mechanism: static · B17, B18
  Surface triggers: `git diff main... --name-only | rg "routes?/|webhook|upload|migrations/|Dockerfile|\.github/workflows/"`.
- **SEC-TM-02** · The model answers the four questions on one page: what we build (flows and trust boundaries), what can go wrong (STRIDE per boundary-crossing flow), what we do (mitigate, eliminate, transfer, accept with an owner), whether it was enough · mechanism: static · B17, B18
- **SEC-TM-03** · Each mitigated threat `T-NN` appears in a test or an ASVS matrix row · mechanism: static · B17
- **SEC-TM-04** · The model is revised in the card that changes the surface: its last commit is newer than the last surface change · mechanism: static · B17
- **SEC-IR-01** · Security events (authn/authz failures, lockouts, privilege changes, sensitive-data access, key use, push-protection bypass) are emitted as structured events without PII and have threshold alerts · mechanism: test · B12, B2 A09, B16 CICD-SEC-10
  A provoked 403 emits `security.authz.denied` with `userId`, `resource`, `requestId`.
- **SEC-IR-02** · Logs resist injection and tampering: no user CR/LF, one JSON line per event, encrypted shipping, append-only storage, ≥90 days of retention · mechanism: test · B12, B4
- **SEC-IR-03** · A written runbook names roles, contacts and the phases detect → contain → eradicate → recover → postmortem · mechanism: static · B21, B3, B11
- **SEC-IR-04** · Legal notification is decided before the incident: who assesses personal-data impact, GDPR authority within 72 h and subjects when risk is high, every breach documented; the runbook lists the DPO or legal contact · mechanism: static · B34 arts. 33–34, B33 [NV Argentine notification]
- **SEC-IR-05** · A blameless postmortem with timeline, root cause and owned actions; each technical action returns as a card with a regression test, and the pattern is searched across the code · mechanism: static · B19, B17

### LLM features

Only when the product calls a model. B35 names verified; the content of each risk is [NV].

- **SEC-LLM-01** · Model output is untrusted input: escaped when shown, never executed or passed to SQL, a shell or `eval` without validation (LLM05) · mechanism: test · B35
- **SEC-LLM-03** · No secret or authorization rule in the system prompt; authorization runs in the code that executes the tool (LLM01, LLM07) · mechanism: static · B35
- **SEC-LLM-06** · In RAG the retriever filters by the user's permissions before the model sees content (LLM08) · mechanism: test · B35
- **SEC-LLM-02** · Tools the model invokes have least privilege; irreversible actions need human confirmation (LLM06) · mechanism: test · B35
- **SEC-LLM-05** · Tokens, requests and cost are limited per user, 429 when exceeded (LLM10) · mechanism: test · B35

### Aliases

- **SEC-AI-04** · see SEC-DAT-01 (Semgrep `sdd-sec-ai-04-tls-off`)
- **SEC-AI-06** · see SEC-IN-03 (Semgrep `sdd-sec-ai-06-eval`, `sdd-sec-ai-06-exec-interp`)

## Stack: node-ts

- **Validation:** zod `.strict()` on every body, query and params schema; handlers receive only the parsed object. `express.json({ limit })`, raised per route only.
- **Mass assignment:** Prisma `data: parsed`, never `data: req.body`; responses through `select` or a mapper.
- **SQL:** Prisma `$queryRaw` as a tagged template and Drizzle `sql` templates are safe; `$queryRawUnsafe`, `Prisma.raw`, `sql.raw()` with request data are not; `pg`/`better-sqlite3` use `$1`/`?`.
- **Sort fields:** `const SORT = { name: 'name', created: 'created_at' } as const; SORT[req.query.sort] ?? 'created_at'`.
- **Passwords:** `argon2` with `memoryCost: 19456, timeCost: 2, parallelism: 1` as a floor; `bcrypt` rejects input over 72 bytes.
- **Tokens:** `crypto.randomBytes(32).toString('base64url')`, `crypto.randomUUID()`; `crypto.timingSafeEqual(a, b)` after a length check.
- **JWT:** `jsonwebtoken.verify(token, key, { algorithms: ['HS256'], issuer, audience })`.
- **Sessions:** `express-session` with a custom `name`, `cookie.secure: true`, `app.set('trust proxy', 1)` behind one proxy, `req.session.regenerate()` at login.
- **Headers:** `helmet()` removes `X-Powered-By` and sets `X-XSS-Protection: 0`; check its CSP fits the app and HSTS is set only behind TLS.
- **CORS:** `cors({ origin: [..], credentials: true })`; never `origin: true` or `*` with cookies.
- **SSRF:** `undici` with a `connect.lookup` that rejects non-public addresses and `maxRedirections: 0`; `fetch(url, { redirect: 'error' })`.
- **Redirects:** `res.redirect(target)` only after `new URL(target, base).origin === base` or a relative-path check.
- **Child processes:** `execFile(cmd, [args])`; never `exec` with interpolation or `shell: true` with request data.
- **Prototype pollution:** `Map`, `Set`, `Object.create(null)`; `node --disable-proto=delete` as defense in depth. Rejecting `__proto__`/`constructor`/`prototype` keys in a merge is common practice, not sourced.
- **Uploads:** `multer` with `limits.fileSize`, a `fileFilter` allow-list, a UUID name, `file-type` for magic bytes.
- **Logging:** pino `redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token']`; one request id in logs and in the 500 body.
- **Rate limiting:** `express-rate-limit` keyed by account and IP; trust `X-Forwarded-For` only with `trust proxy` set to a known hop count.
- **Dependencies:** `npm ci`, `npm audit --omit=dev --audit-level=high`, the lockfile in the diff, `--ignore-scripts` for unfamiliar packages.

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Is each new personal field justified by a sentence of the requirement? (DAT-04)
- Is each transfer to third parties or abroad in the inventory and allowed? (DAT-09)
- Are personal data sent to the model provider minimized and out of prompt logs? (LLM-04)
- Is the owner filter written in ## Specs?
- Are response fields the card does not name kept out?
- Is any outbound host taken from the request?
- Do webhooks follow redirects?
- Are one-time limits enforced?
- Is every upload path covered?
- Does any regex run without a length bound?

## Sources

- B1 — OWASP ASVS 5.0.0 (May 2025) — https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en
- B2 — OWASP Top 10:2025 — https://top10.owasp.org/2025
- B3 — OWASP SAMM 2.0 — https://owaspsamm.org/model/
- B4 — Secrets Management Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
- B5 — Authentication Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- B6 — Multifactor Authentication Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html
- B7 — Session Management Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- B8 — Password Storage Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- B9 — JSON Web Token Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html
- B10 — Authorization Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- B11 — Cryptographic Storage and Key Management Cheat Sheets — https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html · https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html
- B12 — Logging Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- B13 — REST Security and HTTP Headers Cheat Sheets — https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html · https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html
- B14 — Transport Layer Security Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html
- B15 — Docker and Kubernetes Security Cheat Sheets — https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html · https://cheatsheetseries.owasp.org/cheatsheets/Kubernetes_Security_Cheat_Sheet.html
- B16 — CI/CD Security Cheat Sheet and Top 10 CI/CD Security Risks — https://cheatsheetseries.owasp.org/cheatsheets/CI_CD_Security_Cheat_Sheet.html · https://owasp.org/www-project-top-10-ci-cd-security-risks/
- B17 — Threat Modeling Cheat Sheet and Threat Modeling Manifesto — https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html · https://www.threatmodelingmanifesto.org/
- B18 — Shostack, Four Question Frame — https://github.com/adamshostack/4QuestionFrame
- B19 — NIST SP 800-218 SSDF — https://csrc.nist.gov/pubs/sp/800/218/final
- B20 — NIST SP 800-63B-4 (July 2025) — https://pages.nist.gov/800-63-4/sp800-63b/authenticators/
- B21 — NIST SP 800-61 Rev. 3 — https://csrc.nist.gov/pubs/sp/800/61/r3/final
- B22 — GitHub Docs: Actions secure use, OIDC, push protection — https://docs.github.com/en/actions/reference/security/secure-use · https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection
- B23 — SLSA v1.1 levels — https://slsa.dev/spec/v1.1/levels
- B24 — OpenSSF Scorecard checks — https://github.com/ossf/scorecard/blob/main/docs/checks.md
- B25 — Sigstore cosign — https://docs.sigstore.dev/cosign/signing/signing_with_containers/
- B26 — npm trusted publishing — https://docs.npmjs.com/trusted-publishers
- B27 — CIS Docker and Kubernetes Benchmarks — https://www.cisecurity.org/benchmark/docker · https://www.cisecurity.org/benchmark/kubernetes
- B28 — The Twelve-Factor App, III Config — https://12factor.net/config
- B29 — HashiCorp Vault database secrets engine — https://developer.hashicorp.com/vault/docs/secrets/databases
- B31 — Azure Key Vault and GCP Secret Manager best practices — https://learn.microsoft.com/en-us/azure/key-vault/secrets/secure-secrets · https://docs.cloud.google.com/secret-manager/docs/best-practices
- B32 — Ley 25.326 (Argentina) — https://servicios.infoleg.gob.ar/infolegInternet/anexos/60000-64999/64790/texact.htm
- B33 — AAIP Resolución 47/2018 — https://www.argentina.gob.ar/normativa/nacional/resolución-47-2018-312662/texto
- B34 — GDPR arts. 5, 12, 33, 34 — https://gdpr-info.eu/art-5-gdpr/ · https://gdpr-info.eu/art-33-gdpr/
- B35 — OWASP Top 10 for LLM Applications 2025 — https://genai.owasp.org/llm-top-10/
- B36 — Spracklen et al., package hallucination, USENIX Security 2025 — https://arxiv.org/html/2406.10279v3
- B37 — Veracode 2025 GenAI Code Security Report — https://www.veracode.com/resources/genai-code-security-report/
- B38 — trivy-action advisory GHSA-69fq-xp46-6x23 — https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23
- B39 — Tools: gitleaks, Trivy, Checkov, expressjs/cors — https://github.com/gitleaks/gitleaks · https://trivy.dev/latest/docs/ · https://www.checkov.io/ · https://github.com/expressjs/cors
- B40 — Mass Assignment Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html
- B41 — Input Validation Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- B42 — SQL Injection Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- B43 — Injection Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Injection_Prevention_Cheat_Sheet.html
- B44 — Server-Side Request Forgery Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- B45 — File Upload Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- B46 — Prototype Pollution Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html
- B47 — Cross-Site Request Forgery Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- B48 — OpenSSF Concise Guide for Evaluating Open Source Software — https://best.openssf.org/Concise-Guide-for-Evaluating-Open-Source-Software
- B50 — Renovate upgrade best practices and minimum release age — https://docs.renovatebot.com/upgrade-best-practices/ · https://docs.renovatebot.com/key-concepts/minimum-release-age/
- B51 — Dependabot options reference — https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference
- B52 — OWASP API Security Top 10 2023 — https://api-security.owasp.org/editions/2023/en/0x11-t10
