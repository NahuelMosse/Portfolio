# Operations

What a running service needs beyond its feature: backend speed under data and load, logs, metrics, traces, health and shutdown,
alerts and support, the pipeline and the deploy, infrastructure and its cost, dependencies, licenses and versions. Read the
sections the card's Tasks touch (an endpoint, a job, an external call, a log, a pipeline, a deploy, a dependency, a release, a
piece of infrastructure); the code-level speed shape is `.claude/rules/speed.md` (auto-loaded) and is not repeated here. Front-end
performance stays in `reference/performance.md` §5; supply-chain security (pins, update bots, install scripts, provenance) is in
`reference/security.md`. `[kit]` marks a convention of the kit with no source; `[NV]` a name or flag not verified. Mechanisms:
`static` (a grep or detector exits 0 or not), `probe` (against the running app), `test` (automated), `lens` (judgment with written
evidence). Source keys are in Sources. The `rg` examples assume `src/`, `observability/`, `docs/runbooks/`, `.github/workflows/`.

## Rules

### Backend performance (PERF)
- **PERF-15** · A list or detail endpoint runs a constant number of queries whatever the rows it returns · test · ENG
  Seed 2 and 50 rows, count queries (Prisma `$on('query')`, a pg wrapper counter, or the canonical line's query count): `queries(50) <= queries(2)`. `kit hygiene` only sees a query in a literal loop; a helper, a lazy relation or a resolver is invisible to it.
- **PERF-16** · Every list endpoint clamps the page size on the server (default and maximum) and answers 400/422 or clamps `limit=0`, `-1`, `abc`, `1e9`, `1000000`, `offset=-1`; never 500, never more than the maximum · probe · OWASP-API4 §Prevention
- **PERF-17** · A paginated query orders by a total order (unique tiebreaker); `take`/`LIMIT` without `orderBy` fails; deep paging is keyset, `OFFSET` only while max page × max page number stays bounded [kit] · static · PG-LIMIT
- **PERF-09** · Latency does not grow with the volume: p95 at 10× the requirement's data is at most 2× p95 at 1× [kit] · test · NYGARD
- **PERF-18** · Input size is bounded before `JSON.parse`, a regex or a loop; no regex with nested quantifiers `(a+)*`, overlapping alternations or backreferences on user input (`node-re2` for untrusted patterns) · static+probe · NODE-LOOP §ReDoS, OWASP-API4
  Probe: limit+1 bodies (`http-attack`); a regex-validated field gets `'/'.repeat(100)+'\n'` and must answer under 500 ms.
- **PERF-19** · No `crypto.*Sync`, `zlib.*Sync`, `fs.*Sync` or `child_process` `*Sync` in a request path (startup is allowed) · static (`kit hygiene` SYNC) · NODE-LOOP §blocking APIs
- **PERF-20** · CPU work over ~50 ms is partitioned (`setImmediate`) or sent to a worker pool sized near the core count, never a process per request · probe · NODE-LOOP
  `monitorEventLoopDelay({ resolution: 10 })` during a probe: p99 over 50 ms with one request in flight means a handler blocks. The 50 ms is [kit], borrowed from the browser long-task threshold.
- **PERF-21** · A fan-out over user-sized data has bounded concurrency (a p-limit-style limiter or one batch query), never `Promise.all(items.map(query))` · static (flag) + lens · PG-POOL
  `pg.Pool` defaults: `max` 10, `connectionTimeoutMillis` 0, which waits forever for a client: 5,000 items queue 5,000 acquires with no timeout.
- **PERF-22** · Memory does not grow with requests: no module-level `Map`/`Set`/array filled in a handler without eviction or TTL, no listener added per request without `off`/`once`, timers cleared or `unref()`ed · static + test · NODE-EVENTS
  Test: `node --expose-gc`, 2,000 identical requests, `global.gc()`, `heapUsed` within +20 % of the value after the first 200 [kit: separates JIT and cache warm-up from per-request growth]; the harness fails on `MaxListenersExceededWarning` (default limit 10, a warning, not a cap).
- **PERF-23** · The HTTP server sets its timeouts explicitly: `requestTimeout` and `headersTimeout` below the defaults, `keepAliveTimeout` above the load balancer's idle timeout · static + probe · NODE-HTTP, ALB §Connection idle timeout
  Node 24 defaults: `requestTimeout` 300000, `headersTimeout` 60000, `keepAliveTimeout` 5000. Behind an ALB (idle 60 s) a 5 s keep-alive gives sporadic 502s. Probe: slow headers/body (1 byte per 10 s) is closed within the configured timeout.
- **PERF-12** · Under saturation the service sheds load fast (concurrency limit, bounded queue, 429/503 with `Retry-After`) instead of queueing without limit; retries multiply load per layer (3 retries × 5 layers = 243×) · test · SRE21, AWS-RETRY
  Timeouts, retries and breakers per call are `reference/resilience.md` ERR-RES-*.
- **PERF-01** · Every performance requirement has a number, a percentile, a load and a data volume; if the card gives none, ask (AMB), then assume the default below as an ASM · lens · AZ-PERF
- **PERF-02** · Report p50, p95, p99 and max, never an average alone, never an average of percentiles · static · TENE
- **PERF-03** · Error latency is measured with the successes and the error rate of the same run is reported · static · SRE6
- **PERF-08** · "Latency at N req/s" is measured with open load (fixed arrival rate); a sequential client measures only service time · test · TENE, K6-OC
- **PERF-10** · Every response has an explicit `Cache-Control` (the values are in `rules/speed.md` § Server) · test · RFC9111
- **PERF-11** · A response that varies by a header declares `Vary`; an authenticated response is never shared-cacheable without `private` · test · RFC9111
- **PERF-13** · An optimization carries a before/after measurement on the same machine, volume and runs · lens · GREGG-SP
- **PERF-14** · Diagnose with USE per resource (CPU, memory, event loop, pool, disk, network) before touching code · lens · USE

Backend defaults when the card gives none (each as an `ASM` with its source):

| What | Default | Source |
|---|---|---|
| Interactive API read by a screen, p95, test env, no other load | ≤ 200 ms | AZ-PERF example, not a norm |
| Split when the total is about 1 s | API 400 ms · database 150 ms | AZ-PERF example |
| Error rate under nominal load | ≤ 1 %, 0 unhandled 5xx | AZ-PERF; the 0 is [kit] |
| Operation the user waits for | > 1 s shows progress; > 10 s estimate or background | NIELSEN |
| Growth with volume | p95(10×) ≤ 2 × p95(1×) | [kit] |
| Limiting resource under nominal load | ≤ 70 % utilization | [kit] (queueing: R = S/(1−ρ)) |
| Regression that fails a gate | +10 % p95/p99 and outside the run spread | [kit] |
| Server timeouts | `requestTimeout` 30–60 s, `headersTimeout` 10–20 s, `keepAliveTimeout` > LB idle (65 s behind an ALB) | [kit]; derive from p99.9 + margin |

### Logs (OBS-LOG)
- **OBS-LOG-01** · Logs are JSON, one object per line, on stdout; the app neither rotates nor ships files · static (`rg "createWriteStream|transports\.File" src/`) · 12F §XI, OTEL-LOG
- **OBS-LOG-02** · Every line carries the schema of `templates/system-design.md`: UTC time, level, service, version, environment, trace/span ids, tenant if multi-tenant, pseudonymized user, stable event, readable message · test · OTEL-LOG
- **OBS-LOG-03** · Timestamps UTC ISO 8601 with `Z` (`pino.stdTimeFunctions.isoTime`) · test · OWASP-LOG
- **OBS-LOG-04** · Every event has a stable name `domain.object.action` (OWASP vocabulary for security) · static (`rg "log\.(info|warn|error)\(\s*['\`]" src/` empty) · OWASP-LOGV
- **OBS-LOG-05** · Variable data goes in fields, never interpolated in the message (this is also what keeps secrets out of free text) · static (``rg "log\.\w+\(`[^`]*\$\{" src/`` empty) · HEROKU-LOG
- **OBS-LOG-06** · Level by impact: expected handled exception WARN (13), unhandled that does not stop the app ERROR (17), stops it FATAL (21), client-cancelled DEBUG (5); a rejected validation is never ERROR · lens + test · OTEL-EXC
- **OBS-LOG-07** · One canonical line per request at the end (`http.request.completed`) with method, route, status, duration, tenant, user ref, query count and `error.code` · test · STRIPE-CLL
- **OBS-LOG-08** · Secrets never reach a log: redaction set at logger init with static paths (`req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.token`); the test logs the logger's real shape and expects `[Redacted]`, since a mistyped path redacts nothing · test · PINO-RED, OWASP-LOG
  Explicit paths cost ~2 %, wildcards up to 50 % in one case; paths never come from user input; redaction does not touch the message string (OBS-LOG-05 closes that).
- **OBS-LOG-09** · No PII in clear (email, name, document, phone, address): the user is an internal id or an HMAC · test · OWASP-LOG
- **OBS-LOG-10** · User input is sanitized (CR/LF, control chars) and bodies are never logged whole · test · OWASP-LOG
- **OBS-LOG-11** · Logging never blocks or crashes the app (`pino.destination({ sync: false })`, OTel `BatchLogRecordProcessor`) · test · OWASP-LOG
- **OBS-LOG-12** · The level comes from config (`LOG_LEVEL`, `info` in production), changeable without redeploy · static (`rg "level:\s*['\"]debug" src/` empty) · SRE12
- **OBS-LOG-13** · Security events of the OWASP vocabulary are logged (`authn_login_fail`, access denied, privilege change) · test · OWASP-LOGV
- **OBS-LOG-15** · Sampling drops only high-volume success logs, never error, audit or security; traces keep errors and slow ones · test · OTEL-SAMP

### Code that AI usually gets wrong (OBS-IA)
- **OBS-IA-01** · No `console.*` in production code · static (`no-console`) · 12F §XI
- **OBS-IA-02** · No swallowed error: `catch {}` or `catch { return null }` with no trace · static · SRE6
- **OBS-IA-03** · No floating promise; global `unhandledRejection`/`uncaughtException` handlers log and exit · static · OTEL-EXC
- **OBS-IA-04** · No context-free log (`"Error"`, `"here"`) · static · HEROKU-LOG
- **OBS-IA-05** · Log the error object in `err` (type, message, stack, cause), never `log.error(err.message)` · static · OTEL-EXC
- **OBS-IA-06** · A generated alert is on a symptom or SLO with the full anatomy, never CPU or "any error" (as OBS-ALR-01, OBS-ALR-05) · static · SRE6
- **OBS-IA-07** · Never log a whole object (`log.info(user)`, `log.debug(req)`, `{ body }`, `process.env`) · static · OWASP-LOG
- **OBS-IA-08** · No ids, URLs or messages as metric labels (as OBS-COS-01) · static · OTEL-SDK
- **OBS-IA-09** · No `debug` left on, no log inside a hot loop · static · AZ-MON
- **OBS-IA-10** · No home-made `x-request-id` beside `traceparent`, no invented names where a semantic convention exists; a third party's id is logged beside the trace id · static · W3C-TC
- **OBS-IA-11** · A 4xx produces no line at ERROR (pino `level >= 50`) · test · OTEL-EXC
- **OBS-IA-12** · Liveness never queries a dependency, and no health check answers 200 without looking (as OBS-SAL-01/02) · static + test · K8S
- **OBS-COS-05** · An error is logged once, where it is handled, not in every layer that rethrows it [kit] · static (log-and-rethrow grep) · OTEL-EXC

### Health, shutdown and support at the edge (OBS-SAL, OBS-SUP)
- **OBS-SAL-01** · Separate liveness (process advances), readiness (can take traffic now: required dependencies) and startup (finished starting); with the database down, `/livez` 200 and `/readyz` 503 · test · K8S
  K8S also allows one cheap endpoint for both with a higher liveness `failureThreshold`; the kit's three endpoints are the stricter choice.
- **OBS-SAL-02** · Liveness never checks an external dependency: it turns a database outage into a restart storm · static (`rg "livez|liveness" -A15 src/` has no `query(`, `fetch(`, `redis`) · K8S
- **OBS-SAL-03** · Health checks are cheap (`/readyz` < 100 ms with a slow dependency [kit]), expose no versions or hosts publicly and stay out of the SLI · test · K8S, OWASP-LOG
- **OBS-SAL-06** · On SIGTERM: `server.close()` (also closes idle connections since Node 19), wait for in-flight work with a cap, then `closeAllConnections()`, close the pool, exit 0 · test · NODE-HTTP
  Test: a child process gets SIGTERM during a slow request; the response completes and the exit is 0 (ERR-PROC-04 is the rule).
- **OBS-SUP-01** · Every error the user sees carries a reference that support finds in the logs (format below) · test · RFC9457
- **OBS-SUP-02** · The user's error says what happened, what to do and the reference; never a stack, SQL, path or internal name · test · RFC9457, OWASP-LOG
- **OBS-SUP-03** · Every stable error code (`PAY-002`) has a catalog entry in `docs/support/errors.md` (meaning, cause, what to tell, when to escalate) [kit] · static · AWS-OPS

**The error reference** [kit]: the user sees `PAY-002 · 7K3F-9QX2`: a stable catalog code plus 8 Crockford Base32 characters (no I, L,
O, U; 40 random bits) in two groups. Generated once per failed request in the edge error handler, logged as `error.ref` in the same
line as `trace_id`, `error.code`, tenant and `user.hash`; not the trace id (32 hex cannot be dictated); in APIs RFC 9457
`instance: "urn:ref:7K3F-9QX2"` with extensions `code`, `ref`. Search is bounded by date; date and tenant disambiguate a collision.

```ts
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newErrorRef(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = ''; for (let i = 0; i < 8; i++) { s = ALPHABET[Number(n & 31n)] + s; n >>= 5n; }
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
```

### Metrics and traces (OBS-MED, OBS-TRZ)
- **OBS-MED-01** · Every service that answers requests exposes RED per low-cardinality route: `http.server.request.duration` (Stable, histogram, `s`) with `http.route` from the route template, never the raw path · test (in-memory exporter expects `http.route="/orders/:id"` and no `url.path`/`url.full`) · OTEL-HTTP-MET, RED
- **OBS-MED-02** · Latency is a histogram read by percentiles; buckets are the semconv advisory `[0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10]` · static (`rg "avg\(|mean\(" observability/`) · OTEL-HTTP-MET, SRE6
- **OBS-MED-03** · Latency of successes and errors is separated; "errors" include explicit (5xx), implicit (a 200 with wrong content) and policy ones (slower than the committed limit) · static · SRE6
- **OBS-MED-04** · Resources are watched with USE as diagnosis, never as page signals: pool `totalCount/idleCount/waitingCount` (`db.client.connection.pending_requests`, Development), `nodejs.eventloop.delay.p99` and `nodejs.eventloop.utilization` (Development, names may change) · lens · USE, OTEL-DB, OTEL-NODE
- **OBS-MED-05** · The business events that define whether the product works are counters with an outcome (`outcome=ok|rejected|failed`), each with a test · test · AWS-OPS
- **OBS-MED-07** · Every SLO declares objective, window and scope, never 100 %, with a written error-budget policy in `docs/slo/<service>.md` · static + lens · SRE4, SREW-SLO
- **OBS-MED-08** · What can be counted is a monotonic counter, not a gauge · static · PROM
- **OBS-MED-09** · Base units, declared: seconds and bytes (`rg "_ms\b|_millis" src/ observability/` empty for new metrics) · static · PROM
- **OBS-MED-10** · The deployed version is visible (`service.version` or `build_info{version,commit}`) and deploys annotate dashboards · static · SREW-MON
- **OBS-MED-11** · Each dependency is measured with RED from the client side (`http.client.request.duration`, `server.address`) · test · AWS-OPS
- **OBS-MED-12** · Monitoring monitors itself: `absent(up{job=…})` and a "last success" rule per batch job · static · PROM
- **OBS-TRZ-01** · W3C `traceparent`/`tracestate` propagates on every incoming and outgoing call, never a parallel own header · test (`/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/`) · W3C-TC
- **OBS-TRZ-02** · A request without context gets one at the edge; an untrusted third party's context starts a new trace with a link [kit] · test · W3C-TC
- **OBS-TRZ-03** · Context propagates through queues and jobs (`propagation.inject`/`extract` on message headers) · test · W3C-TC
- **OBS-TRZ-04** · Span name `{method} {http.route}`; database spans by operation; ids are attributes, never in the name · test · OTEL-HTTP-SPAN
- **OBS-TRZ-06** · Span status: server 4xx stays UNSET, client 4xx is ERROR, any 5xx or unhandled exception is ERROR with `error.type` · test · OTEL-HTTP-SPAN §Status
- **OBS-TRZ-07** · Every log inside a request carries `trace_id` and `span_id` (`@opentelemetry/instrumentation-pino`) · test · OTEL-LOG
- **OBS-TRZ-09** · No PII or secret in `tracestate`, baggage or span attributes (`user.hash`, never `user.email`) · static + test · W3C-TC
- **OBS-TRZ-10** · Semconv attribute names and resource `service.name`, `service.version`, `deployment.environment.name` (Stable; `deployment.environment` is deprecated) · static · OTEL-DEPLOY

### Alerts, dashboards and runbooks (OBS-ALR, OBS-DSH, OBS-SUP)
- **OBS-ALR-01** · Pages fire on symptoms the user sees (SLO, edge errors, latency), never on CPU, memory or a host down · static (`rg "cpu|memory|node_load|disk"` over `severity: page` rules) · SRE6, GRAF-ALR
- **OBS-ALR-02** · Every alert has `severity: page|ticket`; what needs no action is a panel · static · SRE10
- **OBS-ALR-04** · SLO alerts use multi-window burn rate: page 14.4× (1 h and 5 min) and 6× (6 h and 30 min), ticket 1× (3 d and 6 h); short window = 1/12 of the long one (2 %, 5 %, 10 % of a 99.9 % budget) · test (`promtool test rules` [NV]) · SREW-ALR
- **OBS-ALR-05** · Every alert carries `summary`, `impact`, `first_step`, `runbook_url`, `dashboard_url`, `owner` (anatomy in `templates/system-design.md`) · static · SRE6, AWS-OPS
- **OBS-ALR-06** · Every `runbook_url` resolves to `docs/runbooks/<id>.md` with the runbook template's sections; a broken link fails CI [kit] · static · GITLAB-RB
- **OBS-ALR-07** · A page waits `for:` ≥ 2 m (or is burn-rate) and related alerts are grouped (`group_by: [service, alertname]`) · static · SRE10
- **OBS-ALR-08** · Every rules file has a synthetic-series test run by CI · test · SREW-MON
- **OBS-ALR-10** · Alerts live as code in the repo, reviewed in a PR · static · SREW-MON
- **OBS-DSH-01** · A service dashboard has, in order: header, health/SLO, RED with baseline, business, per route, dependencies, USE, drill-down · static (row titles) · SRE6, GRAF-DSH
- **OBS-DSH-03** · Each panel has a `description` that states its question; no metric name as title · static · GRAF-DSH
- **OBS-DSH-04** · Every axis has a unit other than `short`/`none`; latency and error panels show thresholds · static · GRAF-DSH
- **OBS-DSH-07** · Stat panels define `decimals` · static · FEW
- **OBS-DSH-09** · Dashboards are code with template variables (environment, region, version), no "Copy of …" · static · GRAF-DSH
- **OBS-DSH-12** · Deploys, config changes and incidents are annotated · static · SREW-MON
- **OBS-DSH-13** · Every dashboard has an `owner:` tag, purpose and runbook links; temporary ones carry `TMP` · static · GRAF-DSH
- **OBS-SUP-06** · Every runbook follows `templates/runbook.md` (module infra; symptoms, impact, confirm, mitigate, verify, escalate, communicate, owner, review date) and is reviewed by someone other than its author · static + lens · AWS-OPS, GITLAB-RB
- **OBS-SUP-07** · `docs/support/escalation.md` has the severity × support-level matrix (who, channel, time, data package) · static · PD, SRE14

### Telemetry cost (OBS-COS)
- **OBS-COS-01** · No unbounded metric attribute (user, order or request id, email, full URL, message); the SDK caps 2000 series per metric by default and folds the rest into `otel.metric.overflow=true` · test (emit 2,500 distinct values, expect no overflow on a sane label) · OTEL-SDK §Cardinality limits
- **OBS-COS-06** · Dashboard `refresh` ≥ 30 s · static · GRAF-DSH
- **OBS-LOG-16** · Retention is declared per data type (debug 7 d, operational 30 d, aggregates 13 months, audit per regulation [kit]) and the backend matches · static + lens · OWASP-LOG

### Pipeline (CI)
The repo's verification commands live once as `verify:*` scripts or targets; the plan's `## Verification` and the pipeline call
the same ones (criterion O23); `kit required` asks for a `verify:*` no pipeline invokes unless `- CI: unchanged — <why>`. Stages:
commit (types, unit, linters and the diff analyzers, secrets, licenses, cycles; ≤ 10 min); acceptance (scenarios, attacks, axe,
contract, migrations on the real engine); pre-release (full load, DAST, image and IaC scanning); post-deploy (smoke, health,
automatic rollback). Mutation stays local per card. **Anti-cheating (A9):** never disable a test, add `continue-on-error`, skip
hooks or add retries to get green; `kit required` and `guard-shell.mjs` check the diff; a legitimate skip needs an `AMB-NN`.
- **CI-AI-01** · No test disabled, skipped, deleted or weakened to pass (`.skip(`, `.only(`, `xit(`, `test.fixme`, `@Disabled`, `pytest.mark.skip`) · static (`guard.mjs`, diff grep) · DORA-CAP
- **CI-AI-02** · No hidden failure: `continue-on-error: true`, `|| true`, `set +e`, `allow_failure: true`, `if: always()` on a deciding step · static · GHA, GITLAB-CI
- **CI-AI-03** · No blind retry (`retries:`, `retry:`, `nick-fields/retry`) outside the flaky policy · static · MICCO, PW-RETRY
- **CI-AI-04** · No `--no-verify` or skipped hooks; CI runs what the hook runs · static (`guard-shell.mjs`) · FOWLER-CI
- **CI-AI-05** · A red is never fixed by touching the cache, its key or the matrix · test (CI-12) · GHA
- **CI-AI-06** · No secrets in CI logs (`printenv`, `set -x`, `echo ${{ secrets.* }}`) · static · GHA
- **CI-AI-07** · The pipeline, protections and required checks change only in a card that asks for it · static + CODEOWNERS · SRE8
- **CI-AI-08** · A workflow is validated locally (`actionlint` [NV]) and each script it calls runs with exit 0; the rest is "could not run" · static · DORA-CAP
- **CI-AI-09** · A pipeline is green only when seen finishing (`gh pr checks <n> --watch`) · static · [kit]
- **CI-02** · A clean clone builds and passes tests with no manual step · test · FOWLER-CI, SRE8
- **CI-03** · The pipeline is a versioned file covered by CODEOWNERS; the UI keeps only secrets, variables, protections · static · FOWLER-CI
- **CI-04** · Every push to trunk and every PR triggers the full pipeline; no `paths-ignore` on the workflow that gives the required check · static · FOWLER-CI
- **CI-06** · Each job calls a repo script (`npm run ci:test`), not more than ~5 lines of inline logic · static · FOWLER-CI
- **CI-07** · Cheap before expensive (lint → typecheck → unit → build → integration → e2e) with `needs:` · static · FOWLER-DP
- **CI-08** · The commit stage is ≤ 10 min at p50 and p90 (`gh run list --json createdAt,updatedAt`) · static · DORA-CAP
- **CI-09** · On the PR only fast deterministic suites; slow or non-hermetic ones after merge or nightly, with an owner · lens · SWE-GOOGLE
- **CI-10** · Every job has `timeout-minutes` about 2–3× its p90 · static · GITLAB-CI
- **CI-11** · A new push cancels the old PR run; a deploy is never cancelled (`cancel-in-progress: false`) · static · GHA
- **CI-12** · Dependency cache keyed on the lockfile hash; the pipeline passes with an empty cache; never cache results, secrets or `node_modules` on a fixed key · test · GHA, SETUP-NODE
- **CI-13** · Committed lockfile and frozen install (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --immutable`) · static · SETUP-NODE
- **CI-14** · Independent checks run in parallel; shards for long suites; matrix only for supported versions · static · GITLAB-CI
- **CI-15** · Build once, pass the artifact between jobs with short retention · static · CD-PRIN
- **CI-16** · A monorepo PR runs only what is affected from the last green `main`; `main` or nightly runs everything · static · NX
- **CI-17** · Repeated CI goes to a reusable workflow pinned by immutable ref · static · GHA
- **CI-18** · A flaky test goes to quarantine with owner, issue and expiry (`@quarantine owner: issue: until:`); a job fails on an expired one; `flaky` is never `passed` · test · MICCO, SWE-GOOGLE
- **CI-19** · A new test enters the gate after N repeated, random-order, parallel runs (`--repeat-each=10`) · test · SWE-GOOGLE
- **CI-20** · Hermetic build: runtime, package manager, base image and runner pinned (no `-latest`, no `node-version: lts`); two clean builds give the same hash · static · REPRO, SETUP-NODE
- **CI-21** · Integration tests use ephemeral dependencies made by the job (service container, Testcontainers), never a shared environment · static · SWE-GOOGLE
- **CI-22** · A preview environment, if any, uses synthetic data and is destroyed when the PR closes · static · FOWLER-CI
- **CI-23** · Protected trunk: mandatory PR, required checks, up-to-date branch or merge queue, no force push, no admin bypass · static (`gh api …/branches/main/protection`) · GHA
- **CI-24** · The only required check is an aggregator (`ci-ok`, `if: always()`, `needs:` all) that fails on any failure or cancel: a required check that ends skipped counts as passed · static · GHA
- **CI-25** · One approval from someone other than the last pusher, stale approvals dismissed, CODEOWNERS over pipeline, infra and config · static · GHA, SRE8
- **CI-26** · Coverage and mutation of new lines gate; global coverage is a trend · static · [kit]

Flaky policy: at most 1 retry, only in CI, only with a published flaky list; a new test that needed a retry does not enter;
quarantine ≤ 14 days, owner is the code's owner, extended once with a reason; quarantine over 1 % of tests or a `main` flaky rate
over 1 % stops feature work [SWE-GOOGLE]; each fix records its cause.

### Delivery and deployment (CD, DPL)
- **CD-01 · DPL-01** · One immutable artifact per commit, identified by digest, promoted through every environment; no deploy job builds · static (`rg "docker build|npm run build" .github/workflows/deploy*.yml` empty) · 12F §V, CD-PRIN
- **CD-02** · Every release has a unique id and a queryable record of what, where, when · static · 12F §V
- **CD-04 · DPL-04** · Migrations run as a pipeline step before the app, backward compatible (expand → migrate → contract); version N-1 passes against schema N (`reference/data.md` DB-MIG-*, module data) · test · CD-PRIN
- **CD-05 · DPL-05** · Unfinished or risky work ships behind a flag with owner and expiry; a test fails on an expired flag; tests run with new flags off · test · HODGSON
- **CD-06 · DPL-03** · Deploy and rollback are one command each; rollback redeploys the previous artifact and is rehearsed (N → N-1 → N, timed) · test · CD-PRIN, BLUEGREEN
- **CD-07** · After every deploy a smoke checks health, served version (`/version` = SHA) and a critical route; failure rolls back · test · SWE-GOOGLE
- **CD-08** · Deploys to one environment are serialized (`concurrency: deploy-<env>`, GitLab `resource_group`) · static · GHA
- **CD-09** · Release branches, if any, are cut late; fixes land on trunk first and are cherry-picked (`git cherry`) · static · TBD
- **CD-10 · DPL-11** · Measure the five DORA metrics from pipeline and incident data: lead time, deploy frequency, failed deployment recovery time, change fail rate, deployment rework rate · static · DORA-MET
- **CD-11** · Pipeline health: commit-stage p50/p90, time `main` is red, success rate, flaky rate (< 1 %), quarantine size · static · SWE-GOOGLE
- **DPL-07** · The platform routes only to ready instances (OBS-SAL-01) · test · K8S
- **DPL-08** · RPO and RTO are written and a restore is tested and timed; replication is not backup (DB-OPS-05) · test · AWS-DR
- **DPL-10** · Production deploys run only from CI after the tests; production credentials live only in CI · static · SRE8
- **DPL-12** · Every external call has a timeout, retries with backoff only if idempotent, and a failure behavior (ERR-RES-*) · test · NYGARD, AWS-RETRY

### Dependencies, licenses and versions (DEP, LIC, VER)
- **DEP-01** · Before adding a dependency, the plan writes what would replace it and the transitive count. This is for small utilities: persistence (ORM or query builder with migrations), dependency injection, validation, authentication, dates, the HTTP client and queues use the stack's library (`stacks/<stack>.md`, «Default libraries by category»), and hand-rolling one needs an `ASM` · static (new lockfile packages) + lens · OSSF-EVAL, COX
- **DEP-06** · Unused dependencies are removed; dev dependencies do not reach the artifact (`npm ci --omit=dev`, `knip` [NV]) · static · COX
- **DEP-07** · A central library is imported only in its adapter module in `data/`, named in the domain's terms (`no-restricted-imports`) · static · COX
- **DEP-08** · An update PR runs the whole suite and the license check; majors carry a written risk · test · COX
- **LIC-01** · A machine-readable license policy (allowed, review, blocked by SPDX id) with the distribution context (`saas`, `browser-bundle`, `binary`, `container-delivered`, `on-prem`) · static · SPDX, BLUEOAK, ASF-POL
- **LIC-02 · LIC-11** · CI checks every production dependency's license, transitive included, on every PR that touches the lockfile, bot PRs included (`npx licensee --production --errors-only`) · static · LIC-TOOLS
- **LIC-03** · `UNKNOWN`, `UNLICENSED`, `SEE LICENSE IN`, `LicenseRef-*` or a declared/found mismatch (ClearlyDefined) fails into manual review · static · CLEARLY
- **LIC-05 · LIC-10** · Blocked by default: AGPL in anything served over a network; GPL in anything distributed (browser bundle included); SSPL, BUSL, Commons Clause, CC-BY-NC and any non-OSI license · static · GNU-FAQ, OSI
- **LIC-07** · `THIRD_PARTY_NOTICES.md` is generated in the build (name, version, license, copyright, text, Apache `NOTICE`), regenerating leaves no diff, reachable from "About" in apps with an interface · test · APACHE, MIT-BSD
- **LIC-08** · The own `NOTICE` holds no MIT/BSD text · static · APACHE
- **LIC-09** · Every font directory has its `OFL.txt`; a modified font drops the Reserved Font Name · static · OFL
- **LIC-12** · The repo declares its license: `LICENSE` and an SPDX id in the manifest (or `"private": true`) · static · REUSE
- **LIC-13** · Copied code, icons, images and datasets carry origin and license (SPDX header or `REUSE.toml`) · static · REUSE
- **VER-02** · The bump follows evidence: a detected break (`oasdiff breaking`, API-04) forces a major · static · SEMVER
- **VER-03** · A published tag or number is never moved or reused · static · SEMVER
- **VER-04** · Commits follow Conventional Commits with `!`/`BREAKING CHANGE:`; a linter checks the PR range · static · CONVCOMMITS
- **VER-06** · `CHANGELOG.md` has `## [Unreleased]`, `## [x.y.z] - YYYY-MM-DD` and only Added/Changed/Deprecated/Removed/Fixed/Security; generated at publish, never hand-written in a card · test · KEEPACHANGELOG
- **VER-07** · Nothing is removed without an earlier `Deprecated` entry; HTTP APIs send `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) · test · SEMVER, KEEPACHANGELOG
- **VER-09** · Version, SHA and build date are injected at build and exposed (`/version`, startup log, `service.version`) · test · OTEL-SERVICE
- **VER-10** · Tag, manifest, changelog and `/version` agree in the release job · test · SEMVER

### Load testing (LOAD)
Types by question: smoke (the script works, every change), load (nominal, the baseline), stress (peak × 1.5–2, degrades in
control), spike (sudden jump, recovers), soak (hours, leaks), breakpoint (where it breaks, which resource first) [K6-TYPES]. The
per-card smoke is the node-ts profile's 200-request script (O10); the open-rate script below enters when the card asks for req/s
or concurrency; the full test (O22) is for a release, a hot-path card or a volume requirement. Plan and report: `templates/load-test.md` (module api).
- **LOAD-03 · LOAD-04** · Public traffic is modeled open (arrival rate); a closed model under a stalling system hides latency (coordinated omission). Pause the server 2 s mid-run (`kill -STOP`): p99 must show seconds · test · K6-OC, TENE, WRK2
- **LOAD-05** · Mix from real use; varied ids and filters (`rg "/items/1\b" load/` empty) · static · AZ-PERF
- **LOAD-06** · The database has the requirement's volume (and 10× for PERF-09) from a versioned, seeded script · static · AZ-PERF
- **LOAD-09** · The generator runs elsewhere, or its CPU is reported; over ~80 % the run is void [kit] · static · GREGG-SP
- **LOAD-10** · An explicit, discarded warm-up · static · AUTOCANNON, WRK2
- **LOAD-12** · At least two identical runs, spread reported; a spread above the regression to detect voids the gate · static · K6-AUTO
- **LOAD-13** · USE per resource sampled each second during the run; the report names the limiting one · static · USE
- **LOAD-14 · LOAD-16** · Report p50, p95, p99, max, offered vs achieved rps, error rate with error latency included; a timeout is an error; k6 thresholds include `dropped_iterations: ['count==0']` and `http_req_failed` · static · K6-MET, SRE6
- **LOAD-15** · A percentile is reported only with n ≥ 10/(1−p) samples (p95: 200, p99: 1000) [kit] · static · [kit]
- **LOAD-19** · At 2–3× capacity, admitted traffic keeps its SLO, the rest gets fast 429/503, memory is bounded, p95 returns to baseline · test · SRE21, NYGARD
- **LOAD-20** · Soak before a release that changes connections, cache or queues: heap, descriptors and connections flat in the second half · test · K6-TYPES
- **LOAD-21** · Thresholds live in the script and exit non-zero · static · K6-THR, ARTILLERY
- **LOAD-22** · Load smoke per hot-endpoint card in CI; full load per release (`load:` line via `kit once`, `kit required` on `hot-path`) · static · K6-AUTO
- **LOAD-23** · Each run compares against a versioned `baseline.json`; +10 % p95/p99 outside the spread fails [kit] · static · K6-AUTO
- **LOAD-25** · The report uses the template and declares what did not run · static · [kit]

### Infrastructure and cost (INF, COST)
| Hosting | Fits when | Leave when |
|---|---|---|
| PaaS | No dedicated operator, small/medium traffic, one app and one database | Monthly cost exceeds a person-day of ops, or a requirement does not fit |
| Serverless | Intermittent or spiky load, events, scale-to-zero has value | Sustained use costs more than an instance, or long connections are needed |
| VPS | Cost dominates, stable load, the team runs Linux | High availability needs several nodes |
| Orchestrated containers | Several services, a platform team, network or compliance needs | Nobody to operate it: back to PaaS |
- **INF-05** · The app starts locally with one command and the same backing services and major versions as production · static · 12F
- **INF-06** · Config and secrets come from the environment; one artifact for every environment; no fixed environment URLs in `src/` · static · 12F §III
- **INF-07** · Each proprietary SDK import lives in one adapter module and has a row in the ADR's lock-in table (alternative, exit effort, export format) · static + lens · AWS-WA
- **INF-08** · Infrastructure is versioned code; `terraform plan` shows no drift · static · IAC-MORRIS
- **COST-01** · A card that adds infrastructure ships `templates/infra-cost.md` (module infra): assumptions with numbers, price per component with URL and `checked: YYYY-MM-DD`, total today and at 10× · static + lens · FINOPS, CALC
- **COST-02** · No price without source and date; older than 90 days is re-checked [kit] · static · PAAS-PRICES
- **COST-06** · With IaC, the PR shows the cost diff (Infracost); an increase over the threshold needs approval · static · INFRACOST
- **COST-07** · Every paid environment has a budget with real and forecast alerts; an alert does not cap spend; a hard cap is decided in writing · static · GCP-BUDGET, AWS-BUDGET
- **COST-09** · Every resource is tagged with owner, environment and product · static · FINOPS
- **COST-10** · Production logs at `info`, no bodies, retention in days in IaC or the ADR · static · AWS-WA, SRE6

## Stack: node-ts
- Logger: one `pino` module; `pino({ level: process.env.LOG_LEVEL ?? 'info', timestamp: pino.stdTimeFunctions.isoTime, redact: { paths: [...], censor: '[Redacted]' } })`; `log.<level>({ event, err, ...fields }, 'message')`; canonical line from a middleware on `res.on('finish')`.
- OTel: `@opentelemetry/sdk-node` with the HTTP/Express and pino instrumentations, default W3C propagator, a view with the semconv buckets for `http.server.request.duration`, an attribute allow-list without `url.full`; `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=prod`.
- Server: `server.requestTimeout`, `server.headersTimeout`, `server.keepAliveTimeout` set at startup (defaults 300000 / 60000 / 5000); shutdown `close()` → capped wait → `closeAllConnections()` → `pool.end()` → exit.
- `pg.Pool`: `max` 10 by default; set `connectionTimeoutMillis` below the request timeout (0 waits forever); `statement_timeout` per role (DB-OPS-02); export `totalCount/idleCount/waitingCount` as gauges.
- `perf_hooks.monitorEventLoopDelay({ resolution: 10 })` reports nanoseconds; export p99 in seconds.
- Test harness: a query counter around the DB client (PERF-15); `process.on('warning', w => { if (w.name === 'MaxListenersExceededWarning') throw w })`; `node --expose-gc` for PERF-22.
- Open-rate load script (no dependencies; for more than a few hundred req/s use k6, wrk2 or autocannon):

```ts
// load/open-rate.ts: node --experimental-strip-types load/open-rate.ts
const url = process.env.TARGET_URL!, rate = Number(process.env.RATE ?? 50), seconds = Number(process.env.SECONDS ?? 30);
const warmup = Number(process.env.WARMUP ?? 5), p95Max = Number(process.env.P95_MS ?? 200), errMax = Number(process.env.ERR_RATE ?? 0.01);
const t0 = performance.now(), lat: number[] = []; let errors = 0, measured = 0;
await Promise.all(Array.from({ length: rate * (warmup + seconds) }, async (_, i) => {
  const scheduled = t0 + (i * 1000) / rate;
  await new Promise((r) => setTimeout(r, Math.max(0, scheduled - performance.now())));
  let ok = false;
  try { const res = await fetch(url, { signal: AbortSignal.timeout(5000) }); await res.arrayBuffer(); ok = res.ok; } catch { ok = false; }
  if (scheduled - t0 < warmup * 1000) return;
  measured++; if (!ok) errors++; lat.push(performance.now() - scheduled);
}));
lat.sort((a, b) => a - b);
const q = (p: number) => (lat.length >= 10 / (1 - p) ? lat[Math.ceil(p * lat.length) - 1] : null);
const report = { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: lat.at(-1), offered_rps: rate,
  achieved_rps: measured / ((performance.now() - t0) / 1000 - warmup), error_rate: errors / measured, n: measured };
console.log(JSON.stringify(report));
if ((report.p95 ?? Infinity) > p95Max || report.error_rate > errMax) process.exit(1);
```

- k6: `scenarios: { nominal: { executor: 'constant-arrival-rate', rate: 50, timeUnit: '1s', duration: '5m', preAllocatedVUs: 50, maxVUs: 200 } }`, `thresholds: { http_req_duration: ['p(95)<200', 'p(99)<500'], http_req_failed: ['rate<0.01'], dropped_iterations: ['count==0'] }`.
- CI (GHA): `actions/setup-node` with `node-version-file: .nvmrc` and `cache: npm`, `npm ci`, runner `ubuntu-24.04`, `concurrency` per ref, `ci-ok` aggregator; licenses `npx licensee --production --errors-only`; version `define: { __APP_VERSION__, __GIT_SHA__ }` and `GET /version`.

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Is each SLI written as good events over valid events, measured close to the user, with what it excludes, and no more than five per service? (OBS-MED-06)
- Is telemetry classified by purpose (operation, security, audit, business), with audit kept out of sampling? (OBS-LOG-14)
- Does every manual span answer a concrete diagnostic question, with none wrapping a trivial helper? (OBS-TRZ-05)
- Can one go from a latency spike to a concrete trace and its logs in two clicks or fewer (exemplars, links by trace id)? (OBS-TRZ-08)
- Does every new page answer B1's three questions (urgent and actionable, cannot be ignored as benign, users affected), and is anything mechanical automated instead? (OBS-ALR-03)
- Is the alert load reviewed periodically (pages per shift, pages with no action, repeats), and is what leads to no action pruned? (OBS-ALR-09)
- For a low-traffic service, does the SLO declare its expected volume and a strategy (synthetic traffic, grouping, longer windows) so a single error does not page? (OBS-ALR-11)
- Does the severity matrix say that a doubtful incident is treated at the highest level and discussed in the postmortem? (OBS-ALR-12)
- Does the dashboard's first screen answer "is the service OK now?" with RED panels against a baseline (last week or the objective), without scrolling? (OBS-DSH-02, OBS-DSH-05)
- Does every panel lead to a possible action, with no vanity totals, no decoration and color used only for state against the objective? (OBS-DSH-06, OBS-DSH-08)
- Is there one view per audience, and do the support and business views use the business's names rather than metric names? (OBS-DSH-10, OBS-DSH-11)
- Can support follow one customer or order (business events, errors with ref, dependency state) without production access, with fields per level, PII masked and access audited? (OBS-SUP-04, OBS-SUP-05)
- Does the escalation ticket require the minimum package: ref or trace id, tenant, UTC time, expected, happened, steps? (OBS-SUP-08)
- Is there a written procedure covering when an incident is declared, customer updates per state at the stated cadence, and a blameless reviewed postmortem with owned actions? (OBS-SUP-09, OBS-SUP-10, OBS-SUP-11)
- Does every runbook put "Mitigate" (rollback, divert, disable, preserve evidence) before deep diagnosis? (OBS-SUP-12)
- Is there an authenticated internal status endpoint, and a black-box synthetic probe of the critical journey that feeds the page? (OBS-SAL-04, OBS-SAL-05)
- Does the plan estimate the telemetry volume (lines per request, new series), keep high-cardinality ids in events and traces rather than labels, and tier retention? (OBS-COS-02, OBS-COS-03, OBS-COS-04)
- Does the stack ADR give a value or a reasoned "does not apply" on all six axes, and a trade-off line per Well-Architected pillar? (INF-01, INF-10)
- Is each new technology justified (requirement unmet by what exists, who operates it, before/after count, radar ring), and does the stack stay within the team's cognitive load? (INF-02, INF-11, INF-12)
- Is the deployment a modular monolith unless the ADR names the requirement that forces a split, and does it say why each of the other hosting models was discarded? (INF-03, INF-04)
- Does the ADR answer how a production bug is reproduced locally, where the logs are and for how long, whether a debugger or profiler can run, and how long a rollback takes? (INF-09)
- Does the cost model list every hidden cost (or "0: reason"), give the cost per business unit today and at 10×, and name the step changes and the threshold for changing hosting? (COST-03, COST-04, COST-05)
- Are non-production environments off or at zero outside working hours, or is the reason written down? (COST-08)
- Does the change keep trunk-based flow (branches of hours, at most three active, a red trunk reverted first) without adding a code freeze? (CI-01, CI-05, VER-08)
- Does every manual approval in the pipeline name the information automation lacks (regulation, irreversible step, business window)? (CI-27)
- Is promotion between environments a single parameterized deploy script, with no production-only procedure? (CD-03)
- Were CI minutes optimized (cancellation, affected-only, cache, fail fast) before any check was removed, and do self-hosted runners come with a total-cost calculation? (CD-12)
- Do environments share service types, versions and deploy process, with size differences declared? (DPL-02)
- Do the canary or blue-green criteria (percentage, duration, SLIs, thresholds, who reverts) and the DR strategy (the cheapest that meets RTO/RPO, with why not the cheaper one) appear in writing? (DPL-06, DPL-09)
- Is the card one reversible deploy, or does the plan number each deployable step? (DPL-13)
- Does the load plan state its objectives with their origin and the test type with the question it answers before running? (LOAD-01, LOAD-02)
- Is each external dependency under load declared as real or simulated with measured latency, and does the environment's shape and difference from production appear in the report? (LOAD-07, LOAD-08)
- Is the cache state measured realistically (cold and hot, or a reason why one is enough)? (LOAD-11)
- Does the report check Little's law, fit the USL over six or more levels before extrapolating, and refuse to compare against a baseline whose script, data or environment changed? (LOAD-17, LOAD-18, LOAD-24)
- Is the version scheme (SemVer or CalVer, what counts as public API) and the single release tool written in an ADR? (VER-01, VER-05)
- Do the license obligations match the declared distribution context, and does every weak-copyleft exception record package, version, reason, approver and date? (LIC-04, LIC-06)

## Sources
**Observability.** 12F: https://12factor.net/ (§III config, §V build-release-run, §XI logs) · AWS-OPS: https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_observability_application_telemetry.html · AZ-MON: https://learn.microsoft.com/en-us/azure/well-architected/design-guides/monitoring · FEW: https://www.perceptualedge.com/articles/Whitepapers/Common_Pitfalls.pdf · GITLAB-RB: https://gitlab.com/gitlab-com/runbooks · GRAF-ALR: https://grafana.com/docs/grafana/latest/alerting/guides/best-practices/ · GRAF-DSH: https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/ · HEROKU-LOG: https://devcenter.heroku.com/articles/writing-best-practices-for-application-logs · K8S: https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/ · OTEL-DB: https://opentelemetry.io/docs/specs/semconv/db/database-metrics/ · OTEL-DEPLOY: https://opentelemetry.io/docs/specs/semconv/registry/attributes/deployment/ · OTEL-EXC: https://opentelemetry.io/docs/specs/semconv/exceptions/exceptions-logs/ · OTEL-HTTP-MET: https://opentelemetry.io/docs/specs/semconv/http/http-metrics/ · OTEL-HTTP-SPAN: https://opentelemetry.io/docs/specs/semconv/http/http-spans/ · OTEL-LOG: https://opentelemetry.io/docs/specs/otel/logs/data-model/ · OTEL-NODE: https://opentelemetry.io/docs/specs/semconv/runtime/nodejs-metrics/ · OTEL-SAMP: https://opentelemetry.io/docs/concepts/sampling/ · OTEL-SDK: https://opentelemetry.io/docs/specs/otel/metrics/sdk/ · OTEL-SERVICE: https://opentelemetry.io/docs/specs/semconv/resource/service/ · OWASP-LOG: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html · OWASP-LOGV: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Vocabulary_Cheat_Sheet.html · PD: https://response.pagerduty.com/ · PINO-RED: https://github.com/pinojs/pino/blob/main/docs/redaction.md · PROM: https://prometheus.io/docs/practices/naming/ · https://prometheus.io/docs/practices/alerting/ · RED: https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/ · RFC9457: https://www.rfc-editor.org/rfc/rfc9457.html · SRE4, SRE6, SRE8, SRE10, SRE12, SRE14, SRE21: https://sre.google/sre-book/ (ch. 4 SLOs, 6 monitoring, 8 release engineering, 10 alerting, 12 troubleshooting, 14 incidents, 21 overload) · SREW-ALR, SREW-MON, SREW-SLO: https://sre.google/workbook/alerting-on-slos/ · https://sre.google/workbook/monitoring/ · https://sre.google/workbook/implementing-slos/ · STRIPE-CLL: https://stripe.com/blog/canonical-log-lines · USE: https://www.brendangregg.com/usemethod.html · W3C-TC: https://www.w3.org/TR/trace-context/

**Performance and load.** ALB: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html · ARTILLERY: https://www.artillery.io/docs/reference/extensions/ensure · AUTOCANNON: https://github.com/mcollina/autocannon · AWS-RETRY: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter · AZ-PERF: https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-test · ENG: engineering practice (constant work per request), no standard · GREGG-SP: https://www.brendangregg.com/activebenchmarking.html · K6-AUTO: https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/ · K6-MET: https://grafana.com/docs/k6/latest/using-k6/metrics/reference/ · K6-OC: https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/ · K6-THR: https://grafana.com/docs/k6/latest/using-k6/thresholds/ · K6-TYPES: https://grafana.com/docs/k6/latest/testing-guides/test-types/ · NIELSEN: https://www.nngroup.com/articles/response-times-3-important-limits/ · NODE-EVENTS: https://nodejs.org/api/events.html · NODE-HTTP: https://nodejs.org/api/http.html (defaults confirmed on Node 24.13.1) · NODE-LOOP: https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop · NYGARD: https://pragprog.com/titles/mnee2/release-it-second-edition/ [NV content] · OWASP-API4: https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption · PG-LIMIT: https://www.postgresql.org/docs/current/queries-limit.html · PG-POOL: https://node-postgres.com/apis/pool · RFC9111: https://www.rfc-editor.org/rfc/rfc9111.html · TENE: https://bravenewgeek.com/everything-you-know-about-latency-is-wrong/ · WRK2: https://github.com/giltene/wrk2

**Pipeline and delivery.** AWS-DR: https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html · BLUEGREEN: https://martinfowler.com/bliki/BlueGreenDeployment.html · CD-PRIN: https://continuousdelivery.com/principles/ · DORA-CAP: https://dora.dev/capabilities/continuous-integration/ · DORA-MET: https://dora.dev/guides/dora-metrics/ · FOWLER-CI: https://martinfowler.com/articles/continuousIntegration.html · FOWLER-DP: https://martinfowler.com/bliki/DeploymentPipeline.html · GHA: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches · https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching · GITLAB-CI: https://docs.gitlab.com/ci/pipelines/pipeline_efficiency/ · HODGSON: https://martinfowler.com/articles/feature-toggles.html · MICCO: https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html [NV body] · NX: https://nx.dev/docs/features/ci-features/affected · PW-RETRY: https://playwright.dev/docs/test-retries · REPRO: https://reproducible-builds.org/docs/definition/ · SETUP-NODE: https://github.com/actions/setup-node · SWE-GOOGLE: https://abseil.io/resources/swe-book/html/ch14.html · https://abseil.io/resources/swe-book/html/ch23.html · TBD: https://trunkbaseddevelopment.com/branch-for-release/

**Infrastructure and cost.** AWS-BUDGET: https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html · AWS-WA: https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/design-principles.html · CALC: https://calculator.aws/ · https://azure.microsoft.com/pricing/calculator/ · https://cloud.google.com/products/calculator · FINOPS: https://www.finops.org/framework/ · GCP-BUDGET: https://docs.cloud.google.com/billing/docs/how-to/budgets · IAC-MORRIS: https://www.oreilly.com/library/view/-/9781098150341/ [NV content] · INFRACOST: https://www.infracost.io/docs/ · PAAS-PRICES: https://docs.fly.io/about/pricing · https://railway.com/pricing · https://vercel.com/pricing · https://www.hetzner.com/cloud/

**Dependencies, licenses, versions.** APACHE: https://www.apache.org/licenses/LICENSE-2.0 · https://infra.apache.org/licensing-howto.html · ASF-POL: https://www.apache.org/legal/resolved.html · BLUEOAK: https://blueoakcouncil.org/list · CLEARLY: https://docs.clearlydefined.io/docs/get-involved/using-data · CONVCOMMITS: https://www.conventionalcommits.org/en/v1.0.0/ · COX: https://research.swtch.com/deps · GNU-FAQ: https://www.gnu.org/licenses/gpl-faq.html · KEEPACHANGELOG: https://keepachangelog.com/en/1.1.0/ · LIC-TOOLS: https://github.com/jslicense/licensee.js · MIT-BSD: https://opensource.org/license/mit · https://opensource.org/license/bsd-3-clause · OFL: https://openfontlicense.org/open-font-license-official-text/ · OSI: https://opensource.org/licenses · OSSF-EVAL: https://best.openssf.org/Concise-Guide-for-Evaluating-Open-Source-Software · REUSE: https://reuse.software/spec-3.3/ · SEMVER: https://semver.org/ · SPDX: https://spdx.org/licenses/
