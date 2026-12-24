# API

The HTTP API contract: resources and routes, method and status semantics, the error body, common headers, lost updates and
retries, collections, the OpenAPI contract, compatibility and deprecation, rate limits and caching, and the defaults for the
questions an HTTP card leaves open. Read when a task adds or changes a route, a response shape, an error, a list or the API's
spec. Rules checked by `skills/http-attack/SKILL.md` (profile backend) name their probe row (`references/probes.md`) and the script's rule id.

## Rules

### Defaults for open questions

- **API-30** · When the card says nothing on a question of this section and it touches the card's routes, take the default
  without deliberating, all as ONE `<ID>-ASM-NN · HTTP defaults` with a planned test per rule, each tagged with that ASM. What the
  card says wins; a default that contradicts a sentence of `L1` is not taken. · mechanism: test · [kit]
- **API-31** · In a repo that already answers the question, its answer is the default: a new route parses its id, shapes its
  errors and searches as the routes beside it do, through the same helper. A helper the existing routes share is never changed
  to fit a default: that changes every route, outside the card. · mechanism: lens+test · [kit]
  (measured: a stricter id rule written into the shared `toId` turned `GET /contacts/01` from 200 into 404 on every route, and no suite caught it.)

### Resources and routes

- **API-40** · The response is the resource's own shape, written in the slice (a schema or a mapper at the edge); an ORM entity,
  a table row or internal columns (foreign keys, audit fields, soft-delete flags) never go out as is, and a request body never
  maps straight onto a table. · mechanism: test · [kit]
  (the response-schema test of API-02 fails on a property the schema does not declare.)
- **API-41** · Routes are nouns of the domain (`/orders/{id}`, `/orders/{id}/cancel` for an action that is not an edit); a table
  with no meaning for the client gets no route. When resource and table really coincide, the mapping is one small schema, not
  a layer. · mechanism: static · [kit]
- **API-42** · REST by default; GraphQL only when the card, `system-design.md` or the repo's existing choice says so. Its schema
  describes resources, not tables; resolvers are batched (no N+1) with depth and cost limits. · mechanism: test · [kit]

### Method and status semantics

- **API-18** · GET, HEAD and OPTIONS change no persisted state. · mechanism: test · RFC 9110 §9.2.1
- **API-19** · PUT and DELETE are idempotent: the same request twice leaves the same state (a second DELETE may be 404 [kit]).
  POST and PATCH are not. A DELETE answers 200, 202 or 204; a PUT that creates answers 201, one that modifies 200 or 204.
  · mechanism: test · RFC 9110 §9.2.2, §9.3.4, §9.3.5; RFC 5789 §2
- **API-20** · 201 carries `Location` of the created resource, a path relative to the host (`/items/7`), and a GET of it is 200;
  a 204 has no content. · mechanism: test · RFC 9110 §15.3.2, §10.2.2, §15.3.5
- **API-21** · A path that matches a route answers an unsupported method with 405 and `Allow`, even with an invalid id
  (`DELETE /items/abc`). · mechanism: probe (input row, PUT/DELETE/PATCH; `missing-allow`) · RFC 9110 §15.5.6, §10.2.1
- **API-22** · A JSON route refuses content in another media type with 415, at the first bytes. An `Accept` it cannot serve may
  be ignored (serve JSON) or answered 406, never 5xx or HTML. · mechanism: probe (resources row, 50 MB `text/plain`;
  `media-type-strict`) · RFC 9110 §15.5.16, §12.1, §15.5.7; OWASP REST cheat sheet
- **API-23** · Validation failures use one status, 400 or 422, on every route: the mix is the defect, the choice is not [kit].
  409 for a conflict with current state, 413 Content Too Large. · mechanism: test · RFC 9110 §15.5.1, §15.5.10, §15.5.14, §15.5.21
- **API-24** · A 401 carries `WWW-Authenticate` with at least one challenge; another user's resource answers 404 (or 403).
  · mechanism: probe (auth row; `unauthenticated-access`) + test for the header · RFC 9110 §15.5.2, §11.6.1, §15.5.4
- **API-25** · A client mistake is never a 5xx. · mechanism: probe (input, paths, parser rows; `server-error`, `accepted-invalid`)
  · OWASP REST cheat sheet "Error handling"
- **API-26** · HEAD is supported wherever GET is, with the same header fields. · mechanism: probe (paths row, HEAD/OPTIONS;
  `head-unsupported`) · RFC 9110 §9.3.2

### Error body

- **API-07** · Errors share one shape on every 4xx and 5xx, parser errors included. With no precedent and a silent card, the shape
  is RFC 9457 `application/problem+json`: a stable, documented `type` (default `about:blank`), `status` equal to the status line,
  a constant `title` per type, `detail` to help the client correct the request (not debugging data), machine data in extensions.
  A shape the card or repo fixes (`{"error":"…"}`) wins [kit]; the rule is then the same shape everywhere.
  · mechanism: test · RFC 9457 §3, §3.1.1-§3.1.5
- **API-27** · The error `Content-Type` is the error type (problem+json or the card's JSON type), never missing or `text/html`.
  · mechanism: test · [kit]
- **API-28** · An internal error is 500 with one generic body for every cause, no stack or internal hint, the common headers, the
  error logged; a broken database is 503/500 and the process keeps answering. · mechanism: probe (faults row, `--fault-db` /
  `--fault-sqlite`; `stack-leak`, `fault-not-reported`, `process-died`) · RFC 9457 §5; OWASP REST cheat sheet

### Common headers and parsing

- **API-29** · Every response, errors and parser errors included, carries `Content-Type` for its body, `X-Content-Type-Options:
  nosniff`, `Cache-Control` and the request id [kit]. · mechanism: probe (`headers-missing`, `parser-no-common-headers` with
  `--common-headers`) · OWASP REST cheat sheet "Security headers"
- **API-32** · The request media type is compared without case and without parameters: `Application/JSON; charset=utf-8` is JSON;
  missing or `application/jsonx` is not. · mechanism: probe (input row, no `Content-Type` and `Application/JSON; charset=utf-8`;
  `media-type-strict`) · RFC 9110 §8.3, §8.3.1
- **API-33** · JSON is UTF-8: invalid UTF-8 bytes (or a `charset` other than utf-8 [kit]) are refused with 4xx, never repaired into
  U+FFFD; `application/json` takes no `charset` parameter on responses. · mechanism: probe (input row, invalid UTF-8 inside a
  string; `accepted-invalid`) · RFC 8259 §8.1, §11
- **API-34** · The byte limit counts raw body bytes while reading: exactly at the limit passes, one byte more is refused before
  parsing (413); a body that never ends is 413 at the limit or 408/close. · mechanism: probe (input row limit+1 multibyte,
  resources row chunked; `no-body-limit`, `limit-counts-characters`, `read-before-reject`) · [kit]; RFC 9110 §15.5.14
- **API-35** · A malformed request is 400, a header over the limit 431, a request timeout 408, all with the common headers, and the
  connection closes; `Content-Length` with `Transfer-Encoding` is refused. · mechanism: probe (parser row; `parser-accepted`,
  `parser-no-common-headers`) · Node.js http docs
- **API-36** · Broken percent-encoding in the path or query (`%`, `%zz`, `%E0%A4%A`) is 400 with the error body, never decoded to
  U+FFFD and searched. · mechanism: probe (paths row, `/%`, `?x=%FF%`) · [kit]
- **API-37** · Unknown path is 404 with the not-found body; `/items/` is not `/items`; `//items` is a path, never a host or a 5xx;
  `/.git/config`, `/.env`, traversal are 404. · mechanism: probe (paths row; `double-slash-mismatch`, `file-served`) · [kit]
- **API-38** · Integer id in the path: `^[1-9][0-9]*$` up to the largest integer the language represents exactly; anything else
  (`0`, `01`, `-1`, `1.5`, `1e3`, 20 digits, invalid UUID) is not found. · mechanism: probe (paths row, 30-digit and `abc`) · [kit]
- **API-39** · Integer in the query: decimal digits only; empty (`?limit=`), repeated, `+5`, ` 5` are 400; a filter above the largest
  exact integer is valid and matches nothing (200 `[]`). · mechanism: probe (paths row, 30-digit query) + test · [kit]
- **API-43** · Only a JSON string is text: a number, `true`, `null`, an array or an object in a text field is invalid, never
  coerced. Extra keys are ignored and not stored; a repeated key keeps the last value. · mechanism: probe (input row, string field
  as number/null/array/object; `accepted-invalid`) · [kit]
- **API-44** · A text field is trimmed at the edges (tab, newline, NBSP), its length counted in code points, stored trimmed.
  · mechanism: test (`"\tAna\n"`, NBSP, an emoji at the cap) · [kit]
- **API-45** · One case rule for uniqueness and search: Unicode case folding, applied in the app. · mechanism: probe (concurrency
  row `race-case-twin`) + test (`Ñandú` against `ñandú`) · [kit]
- **API-46** · Free-text search is a literal substring: `%`, `_`, `'` are characters, bound as parameters with `ESCAPE`; empty means
  no filter; over several fields an OR field by field, never over the concatenated text. · mechanism: probe (search row;
  `sql-injection`, `wildcard-unescaped`) · [kit]; OWASP SQL Injection Prevention Cheat Sheet
- **API-47** · The request id follows `traceparent` (`reference/operations.md` OBS-IA-10); `X-Request-Id` is only an alias, taken
  when it is 1 to a configurable limit (default 128) of visible ASCII (`0x21`-`0x7E`), otherwise a generated id.
  · mechanism: test (over the limit, a space, a newline) · [kit]
- **API-48** · Writes check `Origin` and `Host`: a foreign origin, another port of the host or `Origin: null` is 4xx; a foreign
  `Host` is 4xx (421). · mechanism: probe (csrf, origin, host rows; `foreign-origin-accepted`, `foreign-host-accepted`,
  `ambient-credentials`) · [kit]

### Lost updates and retries

- **API-50** · Natural uniqueness (email, external id) is a database unique constraint answered 409: N identical creates together
  give one 201, the rest 409, never 5xx. · mechanism: probe (concurrency row; `duplicates-stored`) · [kit]
- **API-51** · A resource two clients can edit returns an `ETag`; a write with `If-Match` compares strongly and a stale one is 412;
  a server that requires the precondition answers 428 without it. Otherwise last-write-wins is written as an `ASM`.
  · mechanism: test ("two updates with the same version", today a hand check under probes.md) · RFC 9110 §13.1.1, §15.5.13; RFC 6585 §3
- **API-52** · A conditional GET (`If-None-Match`, weak comparison) answers 304 with no body and the `ETag`, `Cache-Control` and
  `Vary` the 200 would carry. · mechanism: test · RFC 9110 §13.1.2, §15.4.5
- **API-53** · A POST with money, stock or a one-time effect accepts `Idempotency-Key` (a String; a UUID recommended): the same key
  and body give the same response and one effect; same key with another payload 422; a retry while the first runs 409; a
  required key missing 400. The key store and the effect commit in one transaction [kit]. It does not replace API-50.
  · mechanism: test · draft-ietf-httpapi-idempotency-key-header-08 (Internet-Draft, not an RFC)
- **API-15** · An operation longer than a client expects answers 202 with `Location` of its status and `Retry-After`; the
  connection is not left hanging. · mechanism: test · Microsoft REST API Guidelines (Azure)

### Collections

- **API-10** · Every collection is paginated from day one with a default and a maximum page size validated server-side; the next
  page is advertised in the body or by `Link: <…>; rel="next"`, one mechanism per API [kit], and not on the last page.
  · mechanism: test (N+1 items, page size N: two pages, no gap or duplicate, the second without next) · OWASP API4:2023; RFC 8288 §3
- **API-54** · A page size above the cap is 400; `0`, `-1`, `abc` are 400. Write the choice in the OpenAPI. · mechanism: test · [kit]
  (Google AIP-158 coerces down to the maximum instead; the kit refuses, because silently changing what was asked is filling a gap.)
- **API-55** · A list has a total order with a unique tiebreaker, also after a filter. · mechanism: test (three rows with equal sort
  key or created out of name order, page size 1: the union is the set with no repeat) · [kit]
- **API-56** · A list that grows or changes while read uses keyset (`WHERE key < last ORDER BY key LIMIT n`), not offset (see
  DB-IDX-07, `reference/data.md`, module data). · mechanism: test · use-the-index-luke.com/no-offset
- **API-57** · A cursor is opaque and URL-safe; a tampered, truncated or other-filter cursor is 400 [kit], never a 500 or a restart at
  page 1. · mechanism: test · Google AIP-158
- **API-58** · `sort=` and `filter[field]=` map onto a whitelist in code; an unknown field or direction is 400 [kit]. Column names
  and direction are never interpolated from the request. · mechanism: static (grep `ORDER BY ${`, `orderBy(req.query`) + test
  · OWASP SQL Injection Prevention Cheat Sheet

### Contract

- **API-01** · Every API exposed to another team, service or client has a machine-readable contract in the repo (OpenAPI 3.1 for
  HTTP, AsyncAPI 3 for events, SDL for GraphQL) that does not diverge from the code: design-first validates code against it,
  code-first generates it in the build and CI demands `git diff --exit-code`. Stay on 3.1.x unless a stack tool needs 3.2 [kit].
  · mechanism: static · OpenAPI 3.1.1 §4.3.1; Zalando guidelines
- **API-02** · Real responses are validated against the spec in tests, against the running app: every operation, every documented
  status, the body against its schema (JSON Schema 2020-12), the spec's examples against their schema. Never against production.
  · mechanism: test + probe (contract row, `--openapi` checks the status only; `undocumented-status`) · OpenAPI 3.1.1 §4.8.24; Schemathesis
- **API-03** · The spec passes a linter with a ruleset versioned in the repo, with no errors. · mechanism: static · Spectral; Redocly CLI
- **API-11** · One naming convention per API (property casing, path casing, plural resources), applied by the linter rules.
  · mechanism: static · Zalando guidelines
- **API-14** · Every operation carries a description, every status it can return with its error schema, and a request and response
  example valid against the schema. · mechanism: static · Zalando guidelines; Diátaxis reference
- **API-13** · Before releasing a new API or schema change, fuzz it against its spec in a disposable environment: no 5xx, no
  out-of-schema response, no invalid data accepted. · mechanism: test · Schemathesis
- **API-12** · Between own services the provider does not deploy unless its consumer contracts pass (TDD-07); an external provider
  is validated against its spec (API-02). · mechanism: static (CI gate) · Pact can-i-deploy; Fowler, Tolerant Reader
- **API-17** · The interactive reference (Swagger UI, Redoc, Scalar, a docs plugin) is generated from the same versioned spec, never a
  hand-written endpoint page; "Try it out" never reaches production with real credentials; an internal API's docs UI is 401/403/404
  in production. · mechanism: static + test (a request to `/swagger-ui/`, `/api-docs`, `/openapi.json` with production config answers 401, 403 or 404) · OWASP API9:2023
  (not opened by the kit's research: renderer names and `supportedSubmitMethods`.)

### Compatibility and deprecation

- **API-05** · Breaking, even when the diff looks small: removing or renaming a field, endpoint or enum value; changing a type, format,
  default or serialization; adding a required request field; tightening a validation or raising a string's max length; changing a
  status code [kit]; adding a value to a response enum not documented as extensible; changing behavior clients rely on.
  · mechanism: test (a snapshot per operation from the previous version fails on anything but an added field) · Google AIP-180
- **API-04** · No breaking change leaves without a machine detecting it and a person approving it as a new major version with a
  deprecation plan. · mechanism: static (`oasdiff breaking <main spec> <PR spec>`) · oasdiff; AIP-180
- **API-08** · One versioning mechanism per API (path or media type or header), written in an ADR; minor and patch never reach the
  client; an unknown requested version is 400. · mechanism: static · Zalando; Google; Azure; Stripe (they disagree: the ADR picks)
- **API-09** · A deprecated operation has `deprecated: true` in the spec and answers `Deprecation: @<unix-ts>`, `Sunset: <HTTP-date>`
  (not earlier than Deprecation) and `Link: <doc>; rel="deprecation"`, with a changelog entry and a declared minimum period.
  · mechanism: test · RFC 9745; RFC 8594 §3, §6
- **API-06** · Own clients are tolerant readers: they ignore unknown fields, treat response enums as open, parse in one place.
  · mechanism: test (a response with an extra field and a new enum value does not fail) · Fowler, Tolerant Reader; AIP-180
- **API-16** · GraphQL evolves without versions: fields are added, old ones deprecated with a reason, one pagination model,
  authorization in the business layer. · mechanism: static (`graphql-inspector diff`) + test · GraphQL Best Practices

### Rate limits and caching

- **API-59** · Calls are limited per client and window, tuned per endpoint, login included; excess is 429. · mechanism: test
  (today a hand check under probes.md "rate limits on login") · OWASP API4:2023; OWASP REST cheat sheet
- **API-60** · A 429 and a 503 send `Retry-After` [kit: the spec makes it optional]. `RateLimit`/`RateLimit-Policy` are emitted
  only when the card asks, copying the repo's scheme. · mechanism: test · RFC 6585 §4; RFC 9110 §15.6.4, §10.2.3;
  draft-ietf-httpapi-ratelimit-headers-11 (Internet-Draft)
- **API-61** · Responses with user data are `Cache-Control: private` or `no-store`, errors `no-store`; nothing relies on heuristic
  freshness (PERF-10). · mechanism: test · RFC 9111 §5.2.2.5, §5.2.2.7, §4.2.2
- **API-62** · `Vary` names every request field that changed the response. · mechanism: test · RFC 9110 §12.5.5; RFC 9111 §4.1

## Stack: node-ts

- Node `http`: without a `'clientError'` listener the server answers 400 (431 for `HPE_HEADER_OVERFLOW`) and closes. A custom
  listener gets no `req`/`res`: it writes the raw response to the `socket` with the common headers by hand, checks
  `socket.writable` first, and closes or destroys it.
- Set `requestTimeout` (default 300 s), `headersTimeout` (default min(requestTimeout, 60 s)), `maxHeaderSize` (16 KiB) and
  `maxHeadersCount` (1000) explicitly; both timeouts answer 408 and close.
- Fastify `bodyLimit` defaults to 1 MiB and replies `FST_ERR_CTP_BODY_TOO_LARGE`; its status is not documented: test it expecting 413.
- express-rate-limit: `standardHeaders: 'draft-8'` (`'draft-6'`/`'draft-7'`/`true` also exist), `legacyHeaders: false`; any truthy
  `standardHeaders` sends `Retry-After` when blocking. These are older drafts than draft-11: check the emitted format before
  claiming conformance.
- Contract: `npm run openapi:emit && git diff --exit-code docs/api/openapi.yaml`, or `openapi-typescript docs/api/openapi.yaml -o
  src/api.d.ts` and `tsc --noEmit` (API-01). Lint: `npx @stoplight/spectral-cli lint docs/api/openapi.yaml` with
  `extends: ["spectral:oas"]`, or `npx @redocly/cli lint` (API-03); AsyncAPI `npx @asyncapi/cli validate`.
- Fuzz: `docker compose -p <card> up -d app db && uvx schemathesis run http://localhost:$PORT/openapi.json` (API-02, API-13); one compose project per card (`-p <card>`), and the close brings it down with `docker compose -p <card> down -v`.
- Breaking: `git show origin/main:docs/api/openapi.yaml > .base.yaml && docker run --rm -v "$PWD":/w tufin/oasdiff breaking
  /w/.base.yaml /w/docs/api/openapi.yaml` (API-04); oasdiff also installs with `go install github.com/oasdiff/oasdiff@latest`.
- Consumer contracts: `@pact-foundation/pact` and `pact-broker can-i-deploy --pacticipant <svc> --version $GIT_SHA
  --to-environment production` (API-12).
- Error test (API-07): `expect(res.headers['content-type']).toMatch(/application\/problem\+json/); expect(res.body.status)
  .toBe(res.status); expect(JSON.stringify(res.body)).not.toMatch(/\bat .+\.(ts|js):\d+/)`.
- Deprecation test (API-09): `expect(res.headers.deprecation).toMatch(/^@\d+$/); expect(res.headers.link)
  .toMatch(/rel="deprecation"/)`.
- Tolerant client (API-06): third-party response schemas without zod `.strict()`; response-enum `switch` with a non-throwing `default`.
- 202 (API-15): ``res.status(202).set('Location', `/operations/${id}`).set('Retry-After', '2')``.
- The probes (profile backend): `skills/http-attack/SKILL.md` with `--common-headers "X-Request-Id, Cache-Control, X-Content-Type-Options"`, `--openapi`,
  `--fault-db`; Schemathesis and oasdiff are runners, not app dependencies. Playwright's `request` fixture is enough for the
  tests a plan requires.
- Other stacks: Spring has RFC 9457 natively (`ProblemDetail`, `ErrorResponse`); ASP.NET Core `AddProblemDetails()`.

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Does a PUT/PATCH/DELETE on an editable resource use ETag/If-Match, or is last-write-wins an ASM?
- Does a money, stock or one-time POST take Idempotency-Key or answer 409 on a natural key?
- Does every list have a default, a maximum and a total order?
- Is every change additive, or a new version with Deprecation and Sunset?
- Is GraphQL justified by the card or system-design.md?
- Does the resource hide its table's internals?

## Sources

- RFC 9110 HTTP Semantics: https://www.rfc-editor.org/rfc/rfc9110.html
- RFC 9111 HTTP Caching: https://www.rfc-editor.org/rfc/rfc9111.html
- RFC 8259 JSON: https://www.rfc-editor.org/rfc/rfc8259.html · RFC 5789 PATCH · RFC 8288 Web Linking: https://www.rfc-editor.org/rfc/rfc8288.html
- RFC 6585 (428, 429): https://www.rfc-editor.org/rfc/rfc6585.html
- RFC 9457 Problem Details: https://www.rfc-editor.org/rfc/rfc9457.html
- RFC 9745 Deprecation: https://www.rfc-editor.org/rfc/rfc9745.html · RFC 8594 Sunset: https://www.rfc-editor.org/rfc/rfc8594.html
- Idempotency-Key draft-08: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
- RateLimit headers draft-11: https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
- OpenAPI 3.1.1: https://spec.openapis.org/oas/v3.1.1.html · AsyncAPI 3.0.0: https://www.asyncapi.com/docs/reference/specification/v3.0.0
- OWASP API4:2023: https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption
- OWASP API9:2023: https://owasp.org/API-Security/editions/2023/en/0xa9-improper-inventory-management/
- OWASP REST Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
- OWASP SQL Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- Google AIP-158: https://google.aip.dev/158 · AIP-180: https://google.aip.dev/180
- Zalando RESTful API Guidelines: https://opensource.zalando.com/restful-api-guidelines/
- Microsoft REST API Guidelines: https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md
- GraphQL Best Practices: https://graphql.org/learn/best-practices/
- Fowler, Tolerant Reader: https://martinfowler.com/bliki/TolerantReader.html
- Winand, No offset: https://use-the-index-luke.com/no-offset
- Schemathesis: https://schemathesis.readthedocs.io/en/stable/ · oasdiff: https://github.com/oasdiff/oasdiff
- Spectral: https://github.com/stoplightio/spectral · Redocly lint: https://redocly.com/docs/cli/commands/lint
- Pact can-i-deploy: https://docs.pact.io/pact_broker/can_i_deploy
- Node.js http: https://nodejs.org/api/http.html · Fastify Server: https://fastify.dev/docs/latest/Reference/Server/
- express-rate-limit: https://express-rate-limit.mintlify.app/reference/configuration
- Spring REST exceptions: https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
