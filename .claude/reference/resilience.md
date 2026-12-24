# Resilience

Errors, timeouts, retries, idempotency, races, jobs and queues, process lifecycle, and the integration patterns between services.
Read when the card adds a failure path: a new error, an outbound call, a write that can race, a queue consumer or a job, an event
published from a data change, a screen that fetches, a form, a process entry point. Read only the sections the card's Tasks touch.
Mechanism: `static` a check of the gate over the card's lines (`err-ai` in the gate runs the detectors of the ERR-AI table),
`judgment` a question in Questions the plan judge and `/card` ask, `probe` a request against the running app, `test` a test the plan requires, `lens` a written answer in the plan. Neighbors:
the problem-details body is API-* (`reference/documentation.md`, module docs), logs and the reference id OBS-* (`reference/operations.md`),
transactions and locks DB-TX-* (`reference/data.md`, module data). Source keys `[Sn]` are in Sources.

## Rules

### Timeouts and deadlines

- **ERR-RES-01** · Every outbound call has its own explicit timeout, never the client's default: HTTP, pool acquire, `statement_timeout`/`lock_timeout`, queue publish, SDK calls · mechanism: static · [S1 §Timeouts] [S3 §interval]
  The gate (`timeoutProblems`, `kit gate-checks`) flags per call a `fetch` with no `signal`, an `axios` call with no `timeout`, a Dart `Dio` with no `connectTimeout`/`receiveTimeout` and an `http.*` future with no `.timeout(`; one signal elsewhere in the file does not cover the next call. Pools and SDK clients: test. Value: the downstream's p99.9 when 0.1 % false timeouts is acceptable, padded when p99.9 is near p50; too low starts a retry storm.
- **ERR-RES-02** · Propagate the deadline and the cancellation: each child call gets the time left, and work stops when the client left · mechanism: test · [S11 §Latency and Deadlines] [S7]
  A test cancels the request and asserts the downstream call received `abort`.
- **ERR-RES-11** · The sum of all attempts fits the caller's budget: attempts × timeout + the sum of backoff delays ≤ the end-to-end deadline · mechanism: test · [S3 §interval]
  Budget, attempts and delays are named constants; a fake-clock test reads them and asserts the inequality.
- **ERR-PROC-08** · An HTTP server sets `requestTimeout`, `headersTimeout` and `keepAliveTimeout` explicitly; the card names the idle timeout of the balancer in front · mechanism: probe · [S5] [S14]
  Node defaults: `requestTimeout` 300 000 ms, `headersTimeout` min(60 000, requestTimeout), `keepAliveTimeout` 5 000 (v22, v24). The docs ask for a non-zero `requestTimeout` when there is no reverse proxy. Probe: send half a header and stall; the server drops it within `headersTimeout`.
- **ERR-JOB-04** · Each job has a timeout or a heartbeat; a hung job is detected and released; periodic jobs carry a stable per-host offset or jitter · mechanism: test · [S1 §Jitter]

### Retries

- **ERR-RES-03** · Retry only transient faults (429, 5xx, timeouts; not 400/401/403/404) of idempotent operations, bounded, with exponential backoff with cap and full jitter, in one layer of the stack; honor `Retry-After` · mechanism: test · [S1 §Retries and backoff] [S3 §Avoid antipatterns]
  Three retries × five layers is 243× load: switch off the SDK's retries when a layer above retries. Immediate retry at most once. Retries log at `warn` with operation, attempt and cause; the final failure at `error`. A bounded loop whose delay grows is not a patch for the gate (`isBackoff`, `kit hygiene`); a fixed sleep is.
- **ERR-TEST-06** · A retry helper in the diff has a fake-clock test: exact attempts, delays within `[0, min(cap, base·2^n)]`, zero retries on `retryable: false` or a non-idempotent method · mechanism: test · [S1 §Retries and backoff]
- **ERR-RES-04** · Cap the total volume of retries per dependency, not only per request: a token bucket (first attempts never consume tokens) · mechanism: test · [S1 §Token bucket] [S3 §Avoid antipatterns] [S10 §Deciding to Retry]
  With the fake dependency down for N calls, total attempts ≤ N + bucket capacity. Equivalent sourced forms: Azure's absolute N per minute, Google's per-client retry ratio below 10 %.
- **ERR-LAY-02** · The adapter translates provider failures to own errors marked `retryable` or permanent; that mark feeds the retry policy · mechanism: test · [S1] [S3]
  429/5xx/`TimeoutError` → retryable; validation 4xx → permanent; SQLSTATE `40001`/`40P01` → retryable, `23505` → domain conflict. One fake case per mapping.

### Idempotency and races

- **ERR-RES-12** · Check-then-act on shared state is one atomic statement: unique index + `INSERT … ON CONFLICT`, conditional `UPDATE … WHERE version = $v` (0 rows = conflict), `SET n = n - 1 WHERE n > 0`, or `SELECT … FOR UPDATE` in the same transaction; never a `SELECT` then a write in application code · mechanism: probe · [S8 §Read Committed]
  Under Read Committed an `UPDATE` re-evaluates its `WHERE` on the committed row, so the single conditional statement is safe and a prior read is not. Probe: concurrent duplicate creates and concurrent `PATCH` with the same version give exactly one 2xx and one 409/412. Test with a real database: two concurrent writers (DB-TX-03). Optimistic for user-edited low-contention rows, pessimistic for hot rows; never a lock or a transaction held across an external call (DB-TX-05). Under Repeatable Read/Serializable retry the whole transaction on `40001`/`40P01` (DB-TX-02).
- **ERR-RES-13** · A retryable state-changing operation is idempotent by a caller-supplied key stored in the same transaction as the mutation; a repeat returns a response equal to the first, the same key with other parameters is a 4xx, keys expire after a declared window · mechanism: probe · [S2 §Atomic commit, §Semantic equivalence, §Parameter mismatch]
  Probe: the same request twice with one `Idempotency-Key` gives one effect and an equal body. Test: the mutation fails after the key insert and no key row remains. Storage: DB-TX-04.
- **ERR-JOB-01** · Every queue consumer, webhook and retryable job is idempotent: delivery is at-least-once · mechanism: test · [S3 §Other considerations]
  The same message delivered twice gives one effect. Dedupe on the message id with a unique index, written in the effect's transaction.
- **PAT-IDEMPOTENT-RECEIVER** · Choose how the receiver dedupes, never whether: a naturally idempotent effect (`UPSERT`, "set state = X") needs no table; otherwise `processed_messages (subscriber, message_id)` in the effect's transaction, a key violation = duplicate, ignored · mechanism: test · [S15] [S17]

### Jobs and queues

- **ERR-JOB-02** · Bounded retries with backoff, then a dead-letter queue; permanent errors skip retry · mechanism: test · [S3 §interval] [S12]
  Test: a poison message ends in the DLQ within N deliveries and does not block the next one. On a FIFO queue whose order matters, decide in the plan whether a failure blocks the group or breaks the order: a DLQ breaks it.
- **ERR-JOB-03** · The DLQ alarms, retains longer than the source queue, and has a written redrive procedure · mechanism: judgment · [S12]
  A DLQ nobody watches is a distributed empty catch. Detector: queue definitions (IaC, BullMQ options) with no `maxReceiveCount`/`attempts`/dead-letter target.
- **ERR-JOB-05** · Each job failure logs the job or message id, the attempt number and the chained cause · mechanism: test · [S3 §Log and track]
- **ERR-JOB-07** · A work queue in a database claims rows with `SELECT … FOR UPDATE SKIP LOCKED` · mechanism: test · [S9 §The Locking Clause]
  Two workers claim disjoint rows. Skipping gives an inconsistent view: only for queue-like tables.

### Integration between services

These presuppose several processes with their own state and a broker. In a monolith with one database a local transaction solves almost everything (ARQ-10).

- **PAT-OUTBOX** · An event caused by a data change is inserted in an outbox table in the same transaction as the change; a relay publishes and marks it; never `save` then `publish`, nor publish inside the transaction · mechanism: test · [S4 §Solution, §Error handling, §Cleanup]
  Tests: rollback leaves no outbox row; commit leaves one; a relay crash then restart publishes it again and the consumer dedupes (PAT-IDEMPOTENT-RECEIVER). Order per aggregate; purge processed rows. Not when nothing outside the database consumes. Storage side: DB-TX-06.
- **PAT-SAGA** · A business transaction across services with their own databases is a sequence of local transactions, each with its compensation and its test, and the saga's state persisted · mechanism: test · [S17]
  No isolation between concurrent sagas; compensations are hand-designed. If the steps share one database it is a transaction (DB-OWN-03).
- **PAT-CQRS** · Separate read and write models only for a bounded context whose reads need another shape or scale and that tolerates replica lag; `CommandHandler`/`QueryHandler` over one model and one store is ceremony · mechanism: judgment · [S18] [S17]
  Detector: `rg -n "(Command|Query)(Handler|Bus)\b" src/` with one store. Instead: a read query with a projection or a view.
- **PAT-EVENT-SOURCING** · Event sourcing only when the requirement rebuilds past states; "who changed what" is an audit table · mechanism: lens · [S18] [S17]
- **ERR-RES-05** · A circuit breaker only for a dependency that falls and is called often, added after timeouts and budgeted retries; open, it fails fast and is visible (log or metric) · mechanism: test · [S1 §Retries] [S3 §Manage operations that continually fail]
  Test: after N failures the next call does not touch the fake; after the wait one trial passes. A breaker adds modal behavior that is hard to test and can lengthen recovery.
- **ERR-RES-06** · Each dependency has its own pool or concurrency limit (bulkhead): a slow one does not exhaust sockets or connections for the rest · mechanism: test · [S11 §Queue Management]
- **ERR-RES-07** · A fallback only if tested with the dependency down and it moves no load onto a weaker resource; stale data is shown as stale · mechanism: test · [S19]
  The failure mode: the cache fell and every server went to the database, which locked up.
- **ERR-RES-08** · The degradation per dependency is declared: what turns off, what the user sees, which metric records it · mechanism: test · [S11]
  The degraded path is exercised by a test with the dependency down; it almost never runs in production.
- **ERR-TEST-02** · Each dependency's failures are injected at the edge with a fake: timeout (a handler that never answers + short `AbortSignal.timeout`), 5xx, 429, connection refused, malformed body, slowness · mechanism: test · [S1] [S19]
  Probe variant: point the dependency URL at a stub that accepts and never answers; the route answers 503/504 within budget.
- **ERR-RES-09** · Everything that grows has a cap: in-memory queues, caches, pending retries, result sets · mechanism: judgment · [S11 §Queue Management]
  Detector (low confidence): a module-scope `Map`/array with `.set`/`.push` and no `.delete`/`max`/LRU.
- **ERR-RES-10** · Under saturation reject early (429/503 with `Retry-After`) instead of accepting and collapsing · mechanism: test · [S11 §Load Shedding]
  Load test; response shape API-*, thresholds PERF-12. Patterns are implemented once, in the adapter of each dependency or with the library the repo has, never stacked in layers.

### Catching and propagating

- **ERR-CAP-02** · No empty `catch` and no `.catch` that discards; an ignored error is a specific type with a comment saying why · mechanism: static · [S20] [S30]
  The gate (`sourceProblems`) flags an empty catch with no comment and `.catch(() => {}|null|undefined|void 0)`. Not yet seen: `.catch(() => [])`/`false`/`{}`, `.catch(console.log)`.
- **ERR-CAP-01** · Catch only to recover, translate between layers, add context or release a resource; otherwise let it rise to the edge · mechanism: lens · [S22] [S20]
- **ERR-CAP-03** · Log each error once, where it is handled; in between, handle or rethrow with context, not both · mechanism: judgment · [S21] [S23]
- **ERR-CAP-04** · Wrapping keeps the cause and adds the operation and ids, no personal data: `new X(msg, { cause })`, never `new Error(e.message)` · mechanism: test · [S15] [S22]
  Test: `rejects.toMatchObject({ cause: driverError })`. `cause` is not in `JSON.stringify`: the logger serializes it.
- **ERR-CAP-05** · Throw errors of the caller's abstraction; `domain/` and `application/` import no error class of `pg`, `axios`, an SDK · mechanism: test · [S20]
- **ERR-CAP-06** · Catch specific types; catch-everything only at the edge (central handler, worker loop, `main`) · mechanism: lens · [S22] [S23]
- **ERR-CAP-07** · The catch variable is `unknown` and narrowed; no `any` on errors (`strict` keeps `useUnknownInCatchVariables`) · mechanism: static (ERR-AI-09) · [S30]
- **ERR-CAP-08** · Rethrow without losing the stack: `throw err`, `return await` inside `try`; never `throw { ...err }` · mechanism: judgment · [S22] [S21]
- **ERR-CAP-09** · Every promise is awaited, returned or caught; parallel work goes through `Promise.all`/`allSettled` and the aggregate is handled; no `forEach(async …)` · mechanism: judgment · [S13]
  `@typescript-eslint/no-floating-promises` and `no-misused-promises` need type information. A lost rejection crashes the process later, far from the cause (ERR-PROC-02).
- **ERR-CAP-10** · Streams are built with `pipeline` so any stage's error closes all; an emitter carries its `error` handler · mechanism: test · [S21]
- **ERR-LAY-01** · The domain fails with domain errors in the business's vocabulary; no HTTP status, ORM or SDK there · mechanism: test · `rules/architecture.md` rules 1 and 3
- **ERR-LAY-03** · One place maps error → response with an explicit table; anything else is a generic 500 with a reference id and a log line with the cause · mechanism: static · [S23]
  The gate flags a `catch` that answers 500 and logs nothing. Test per table row plus an unknown `Error` → 500 with no detail. Body: API-07; id: OBS-SUP-01.
- **ERR-LAY-04** · 4xx for what the client can correct, 5xx only for what the server could not handle; never `200` with `{ error }` or `{ success: false }` · mechanism: test · [S23]
- **ERR-LAY-05** · The error response carries no stack, driver message, SQL, path or internal class name · mechanism: test · [S24] [S23]
  Test: a repo rejects with `ECONNREFUSED 10.0.0.3:5432`; the body contains no `at `, `ECONNREFUSED`, the address or `Error:`.

### Error design

- **ERR-TAX-03** · Classify each error as domain (the caller resolves it, not retried), operational (the system retries if transient and idempotent) or bug; a bug aborts the operation and is never returned as a domain error nor retried · mechanism: test · [S25] [S26] [S27]
  The plan lists one row per new error in the taxonomy of `templates/system-design.md`.
- **ERR-TAX-02** · Expected errors are part of the contract: a discriminated union or a class with a stable `code`, handled by an exhaustive `switch` · mechanism: test · [S27] [S28]
- **ERR-TAX-04** · Everything thrown or rejected is an `Error` with a stable `name` and `code`; never a string · mechanism: static (ERR-AI-11) · [S20] [S13]
- **ERR-DES-01** · Before adding an error, define it out of existence when the caller does not need to tell the case apart (an idempotent delete answers 204 also when absent) · mechanism: lens · [S29]
- **ERR-DES-02** · The routine case has a form that does not throw (`find` → `T | undefined` beside `get` → throws) · mechanism: lens · [S22] [S27]
- **ERR-DES-03** · Invalid states are unrepresentable: validate once at construction (branded type, value object) and pass only valid values on · mechanism: test · [S27]
- **ERR-DES-04** · Fail fast at the edge: validate input before taking resources or starting effects · mechanism: test · [S20]
  Test: an invalid body and the repository was not called.
- **ERR-DES-05** · Failure atomicity outside the database too: on failure the state stays as before (temp file + `rename`; inject a failure at step 2 of 3) · mechanism: test · [S22]
- **ERR-DES-06** · `Result` only for domain errors the caller decides; operational faults and bugs stay exceptions; follow the style the repo already chose · mechanism: lens · [S31] [S28]
  Without a library: `{ ok: true, value } | { ok: false, error }`. One style per repo (PAT-RESULT, K11).

### Process lifecycle

- **ERR-PROC-02** · The global handlers (`uncaughtException`, `unhandledRejection`) log fatal, clean up briefly and exit non-zero; they never continue · mechanism: test · [S6]
  "It is not safe to resume normal operation after 'uncaughtException'"; `uncaughtExceptionMonitor` observes without changing behavior.
- **ERR-TEST-04** · A child process that throws uncaught exits non-zero with a fatal log line; `SIGTERM` drains and exits 0 · mechanism: test · [S6] [S5]
- **ERR-PROC-03** · No relaxed unhandled-rejections mode: no `--unhandled-rejections=warn|none|warn-with-error-code` in `package.json`, Dockerfile, CI or `NODE_OPTIONS` (the default since Node 15 is `throw`) · mechanism: static (`err-ai`) · [S6]
- **ERR-PROC-01** · A bug or unknown state ends the process and an external supervisor restarts it · mechanism: test · [S25] [S26]
- **ERR-PROC-07** · An operational error in one request is answered and logged, and the server keeps serving the others · mechanism: test · [S23]
- **ERR-PROC-04** · On `SIGTERM`/`SIGINT`: stop accepting (`server.close()`), drain in flight under a cap, close pools and queues, exit 0; after the cap `closeAllConnections()` and exit non-zero · mechanism: test · [S5] [S6]
  Test: a slow request in flight plus `SIGTERM` completes and the process exits 0; a request that outlives the cap gives a non-zero exit. A signal listener removes Node's default exit.
- **ERR-PROC-05** · A startup error (missing config, pending migration) exits non-zero before accepting traffic, naming the variable without its value · mechanism: test · [S25]

### Errors to the user

The message: what happened (required, specific, no blame) · why, only if known · what to do (required, ideally a button) · what was kept · a reference id only on unexpected errors. Forbidden alone: "Something went wrong", "invalid", "oops", a stack, an internal code, color.

- **ERR-UX-01** · Each message says what happened and what to do, in the user's language · mechanism: judgment · [S32] [S33] [S34]
- **ERR-UX-02** · An unknown cause is said honestly, with an action and a searchable reference id · mechanism: test · [S34]
- **ERR-UX-03** · On error, what the user typed stays: no cleared form, no lost draft, no jump back · mechanism: test · [S32] [S33]
  E2E: fill, force a 500 with `page.route`, submit, the fields keep their values.
- **ERR-UX-04** · Validation: a message by the field and a summary with links on top, same text; focus moves to the summary; `<title>` starts with "Error: " · mechanism: test · [S33] [S35]
- **ERR-UX-05** · Errors that do not move focus are announced through a `role="alert"` region present from the start · mechanism: test · [S35]
- **ERR-UX-06** · An error is never shown by color alone · mechanism: test · [S32]
- **ERR-UX-07** · A screen that fetches tests its loading, empty, error, offline and partial states; offline is decided by a failed `fetch`, not `navigator.onLine` · mechanism: test · [S36]
- **ERR-UX-08** · The client reports `window` `error` and `unhandledrejection`; error boundaries go per zone with a fallback that lets the user continue (they do not catch handlers or async code) · mechanism: test · [S36]
- **ERR-UX-10** · 403, not eligible, service down and 404 have their own page or state, not a validation message · mechanism: test · [S33]

### Testing errors

- **ERR-TEST-01** · Each error of the card's taxonomy has a test that provokes it and asserts the code, the state left intact and what the caller sees · mechanism: test · [S21]
- **ERR-TEST-03** · Mutation runs over files with error branches; a surviving mutant in a `catch` or a guard is an untested branch · mechanism: test · [S30]

### AI-generated anti-patterns

The gate's `err-ai` check runs the detectors over the card's added lines in `.ts .tsx .js .mjs .cjs` production files (ERR-AI-13 reads
the handler's whole body); `kit-keep: <why>` on or above the line, or `declared · err-ai · <file> · <why>` in the Log, is the escape.

| ID | Anti-pattern | Detector | Mechanism | Rule |
|---|---|---|---|---|
| ERR-AI-01 | `catch {}` | `catch\s*(\([^)]*\))?\s*\{\s*\}` | static (`sourceProblems`) | CAP-02 |
| ERR-AI-02 | `catch (e) { console.log(e) }` and carry on | `catch\s*\(\s*\w+[^)]*\)\s*\{\s*console\.(log\|error\|warn)\([^)]*\);?\s*\}` | static (`err-ai`, fails) | CAP-01, CAP-03 |
| ERR-AI-03 | `catch { return null }`/`[]`/`false` | `catch\s*(\([^)]*\))?\s*\{[^{}]*return\s+(null\|undefined\|false\|\[\]\|\{\})\s*;?\s*\}` | static (`err-ai`, fails) | DES-02, TAX-02 |
| ERR-AI-04 | `.catch(() => {})` | `\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(\{\s*\}\|undefined\|null)\s*\)` | static (`sourceProblems`) | CAP-02 |
| ERR-AI-05 | One generic `try` around a whole handler | cognitive complexity (K3) | lens | CAP-06, LAY-03 |
| ERR-AI-06 | Unbounded retry: `while (true) { try … catch { sleep } }` | `while\s*\(\s*true\s*\)\s*\{[^}]*\btry\b` | static (`err-ai`, a note) | RES-03, RES-04 |
| ERR-AI-07 | "Something went wrong" alone | `(something went wrong\|an error (has )?occurred)` (case-insensitive) | static (`err-ai`, a note) | UX-01, UX-02 |
| ERR-AI-08 | Stack or internal message to the client | `.stack` inside `res.json`/`res.send`/`reply.send` or a `return`, or `res.json(err)` | static (`err-ai`, a note) | LAY-05 |
| ERR-AI-09 | `catch (e: any)` | `catch\s*\(\s*\w+\s*:\s*any\s*\)` | static (`err-ai`, fails) | CAP-07 |
| ERR-AI-10 | Floating promise, `forEach(async …)` | `no-floating-promises`, `no-misused-promises` | judgment | CAP-09 |
| ERR-AI-11 | `throw "text"` | `throw\s+["'\`]` | static (`err-ai`, fails) | TAX-04 |
| ERR-AI-12 | `throw new Error(err.message)` | `new \w*Error\(\s*(e\|err\|error)\.message\s*\)` | static (`err-ai`, fails) | CAP-04, CAP-08 |
| ERR-AI-13 | Global handler with no exit | `process\.on\(\s*['"](uncaughtException\|unhandledRejection)` whose body lacks `exit`/`exitCode`/`throw` | static (`err-ai`, fails) | PROC-02 |
| ERR-AI-14 | Outbound call with no timeout | per call: `fetch` without `signal`, `axios` without `timeout` | static (`timeoutProblems`) | RES-01 |
| ERR-AI-15 | `log.error(e); throw e;` in every layer | `catch\s*\([^)]*\)\s*\{[^{}]*(console\|log\|logger)\.\w+\([^{}]*\bthrow\b` | static (`err-ai`, a note) | CAP-03 |
| ERR-AI-16 | `200` with `{ success: false }` | `status\(200\)[^;]*(error\s*:\|success\s*:\s*false)` | static (`err-ai`, fails) | LAY-04 |
| ERR-AI-17 | Silent fallback to empty data in an adapter | a `catch` returning a default in `data/` | lens | RES-07, UX-07 |

## Stack: node-ts

- **Timeout:** `fetch(url, { signal: AbortSignal.timeout(ms) })`; a timeout rejects with `DOMException` `TimeoutError`, a user abort with `AbortError`. Deadline + cancellation: `AbortSignal.any([req.signal, AbortSignal.timeout(ms)])` (Node ≥ 20.3 / 18.17); `signal.throwIfAborted()` in long loops. `axios.create({ timeout })`.
- **Backoff:** `delay = Math.random() * Math.min(capMs, baseMs * 2 ** attempt)`, in a `for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++)` loop, the wait aborting with the request's signal; `Retry-After` overrides the delay; stop on `retryable === false`. One module holds the helper, `MAX_ATTEMPTS` and the budget.
- **Retry budget:** a token bucket per dependency (capacity, refill rate, cost 1 per retry).
- **Postgres (`pg`, Prisma, Drizzle):** pool `connectionTimeoutMillis`; role-level `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout` (DB-OPS-02); `INSERT … ON CONFLICT DO NOTHING/UPDATE`; `UPDATE … SET version = version + 1 WHERE id = $1 AND version = $2` and check `rowCount` (Prisma `updateMany({ where: { id, version } })` → `count`); queue claims `FOR UPDATE SKIP LOCKED`; retry `40001`/`40P01` around the whole `$transaction`.
- **HTTP server:** set `server.requestTimeout`, `headersTimeout`, `keepAliveTimeout`. Shutdown: `process.once('SIGTERM')` → fail readiness → `server.close()` → drain under a cap → `closeAllConnections()` → `Promise.allSettled([db.end(), queue.close()])` → `process.exit(0)`; the force-exit guard is a `setTimeout(...).unref()`.
- **Process:** `process.on('uncaughtException', (err) => { logger.fatal({ err }); process.exitCode = 1; shutdown().finally(() => process.exit(1)) })`; `uncaughtExceptionMonitor` for pure logging.
- **Errors:** `class SlotTaken extends DomainError { readonly code = 'SLOT_TAKEN' }` in `domain/`; `throw new PaymentFailed(\`charge of order ${id}\`, { cause: err })`; `catch (e) { if (e instanceof UniqueViolation) return conflict(); throw e }`; `await pipeline(src, transform, dest)` from `node:stream/promises`; config `EnvSchema.parse(process.env)` at startup.
- **Lint:** `@typescript-eslint/no-floating-promises`, `no-misused-promises`, `only-throw-error`, `no-empty`; `tsconfig` `strict`.
- **Queues:** BullMQ `attempts` + `backoff: { type: 'exponential' }`, `UnrecoverableError` for permanent failures [kit, not verified]; SQS `RedrivePolicy.maxReceiveCount`, DLQ retention longer than the source's.
- **Tests:** a fake clock for retries; `spawnSync(process.execPath, ['fixtures/crash.js'])` for the crash; a local fake server that never answers for timeouts.

## Stack: dart

- **Timeout** [kit]: `Dio(BaseOptions(connectTimeout: …, receiveTimeout: …))`; a `package:http` call ends in `.timeout(Duration(seconds: n))`. Both are what `timeoutProblems` checks.

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Does supervision restart with backoff and alert on a restart loop? (PROC-06)
- Was the dependency turned off once and the documented behaviour seen? (TEST-05)
- Does validation show on submit or on leaving the field, not while typing? (UX-09)
- Can the total time of all attempts exceed what the caller waits?
- With the dependency down, is the load 1 + budget?
- Is the breaker justified by call volume?
- Does each read-modify-write name optimistic or pessimistic locking?
- Does each dead-letter queue alarm, retain longer than its source queue and have a written redrive procedure? (JOB-03)
- Does each in-memory queue, cache, pending-retry list and result set have a cap? (RES-09)
- Is each error logged once, where it is handled, and only rethrown with context in between? (CAP-03)
- Is every promise awaited, returned or caught, with no `forEach(async …)`, or does the repo's ESLint run `no-floating-promises` with type information? (CAP-09)
- Does each rethrow keep the original error and its stack (`throw err`, `{ cause }`, never `throw { ...err }`)? (CAP-08)
- Does each error message say what happened and what to do, in the user's language? (UX-01)
- Do the separate read and write models serve a context whose reads need another shape or scale and that tolerates lag? (PAT-CQRS)

## Sources

- S1 · AWS Builders' Library, "Timeouts, retries, and backoff with jitter" · https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
- S2 · AWS Builders' Library, "Making retries safe with idempotent APIs" · https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/
- S3 · Azure Architecture Center, "Transient fault handling" · https://learn.microsoft.com/azure/architecture/best-practices/transient-faults
- S4 · Azure Architecture Center, "Transactional Outbox pattern with Azure Cosmos DB" · https://learn.microsoft.com/azure/architecture/databases/guide/transactional-outbox-cosmos
- S5 · Node.js docs, `http` · https://nodejs.org/api/http.html
- S6 · Node.js docs, `process` · https://nodejs.org/api/process.html
- S7 · Node.js docs, globals (`AbortSignal.timeout`, `AbortSignal.any`); MDN `AbortSignal.timeout()` · https://nodejs.org/api/globals.html · https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static
- S8 · PostgreSQL, "Transaction Isolation" · https://www.postgresql.org/docs/current/transaction-iso.html
- S9 · PostgreSQL, SELECT, "The Locking Clause" · https://www.postgresql.org/docs/current/sql-select.html
- S10 · Google SRE Book ch. 21 "Handling Overload" · https://sre.google/sre-book/handling-overload/
- S11 · Google SRE Book ch. 22 "Addressing Cascading Failures" · https://sre.google/sre-book/addressing-cascading-failures/
- S12 · AWS SQS, "Using dead-letter queues" · https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
- S13 · typescript-eslint, `no-floating-promises`, `no-misused-promises`, `only-throw-error` · https://typescript-eslint.io/rules/
- S14 · Node.js source, `lib/_http_server.js` (v20.x, v22.x, v24.x) · https://github.com/nodejs/node
- S15 · Gregor Hohpe, Bobby Woolf, *Enterprise Integration Patterns*, Idempotent Receiver · https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html
- S17 · Chris Richardson, microservices.io: Saga, Transactional Outbox, Idempotent Consumer, CQRS, Event Sourcing · https://microservices.io/patterns/data/saga.html · https://microservices.io/patterns/data/transactional-outbox.html · https://microservices.io/patterns/communication-style/idempotent-consumer.html · https://microservices.io/patterns/data/cqrs.html · https://microservices.io/patterns/data/event-sourcing.html
- S18 · Martin Fowler, "CQRS" and "Event Sourcing" · https://martinfowler.com/bliki/CQRS.html · https://martinfowler.com/eaaDev/EventSourcing.html
- S19 · AWS Builders' Library, "Avoiding fallback in distributed systems" · https://aws.amazon.com/builders-library/avoiding-fallback-in-distributed-systems/
- S20 · Joshua Bloch, *Effective Java* 3rd ed., ch. 10, items 69–77 (titles) · https://www.informit.com/store/effective-java-9780134686059
- S21 · Node.js Best Practices, section 2 (error handling) · https://github.com/goldbergyoni/nodebestpractices
- S22 · Microsoft, "Best practices for exceptions" · https://learn.microsoft.com/dotnet/standard/exceptions/best-practices-for-exceptions
- S23 · OWASP Error Handling Cheat Sheet; OWASP Top 10:2025 A10 · https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html
- S24 · RFC 9457, Problem Details for HTTP APIs · https://www.rfc-editor.org/rfc/rfc9457.html
- S25 · Joe Duffy, "The Error Model" · https://joeduffyblog.com/2016/02/07/the-error-model/
- S26 · Joe Armstrong, *Making reliable distributed systems in the presence of software errors* · https://erlang.org/download/armstrong_thesis_2003.pdf
- S27 · *The Rust Programming Language* ch. 9.3 · https://doc.rust-lang.org/book/ch09-03-to-panic-or-not-to-panic.html
- S28 · Effect, "Expected Errors" · https://effect.website/docs/error-management/expected-errors/
- S29 · John Ousterhout, *A Philosophy of Software Design*, ch. 10 (title and examples only) · https://web.stanford.edu/~ouster/cgi-bin/book.php
- S30 · ESLint `no-empty`; TS `useUnknownInCatchVariables`; Stryker mutators · https://eslint.org/docs/latest/rules/no-empty · https://www.typescriptlang.org/tsconfig/#useUnknownInCatchVariables · https://stryker-mutator.io/docs/mutation-testing-elements/supported-mutators/
- S31 · Scott Wlaschin, "Against Railway-Oriented Programming" · https://fsharpforfunandprofit.com/posts/against-railway-oriented-programming/
- S32 · Nielsen Norman Group, "Error-Message Guidelines" · https://www.nngroup.com/articles/error-message-guidelines/
- S33 · GOV.UK Design System, "Error message", "Error summary" · https://design-system.service.gov.uk/components/error-summary/
- S34 · Microsoft, "Error Messages" (Windows UX) · https://learn.microsoft.com/windows/win32/uxguide/mess-error
- S35 · W3C, Understanding WCAG 2.2 SC 4.1.3 Status Messages · https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- S36 · React `Component` (error boundaries); MDN `unhandledrejection`, `navigator.onLine` · https://react.dev/reference/react/Component · https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine

Not verified: the content of Ousterhout ch. 10 and *Effective Java* item bodies; library API names (BullMQ, `opossum`, `p-limit`, `undici` `MockAgent`, `msw`); `pipeline` of `node:stream/promises`; whether Stryker's BlockStatement mutator empties `catch` blocks; the outbox's at-least-once relay restart rests on S4 as a summary.
