# GST-208 · customer search

status: proposed
cap: 45 min
sources: description, comments (4), attachment acceptance-criteria-v3.xlsx
not_read: attachment mockups.fig (could not be opened)

<!-- The card's single document. Headings are in English: the tools read them. The text is in the repo's language.
     Lines starting with `- S`, `- T` and `- L` are read by kit risk and kit verify: keep their shape. -->

## Specs

Each spec quotes a sentence or criterion of the card verbatim. A test carries its tag: `@GST-208-S1`. One behavior per spec: past 500 characters of its own text (the quote does not count) `kit plan` asks to split it, or `declared · long-spec · S<n> · <why it is one>`.

- S1 · "Search customers by partial company name"
- S2 · "Results show tax ID and status" · state: loading, empty
- GST-208-ASM-01 · the search is by prefix, not by substring (the cheapest to undo) · S1

## Tasks

`T<n> · <specs> · <files> · tests: <file> "<title with its tag>"`: one line per group of files; several tests are separated with `;`; a folder of generated files is named once (`assets/frames/`). Every `S#` and every `ASM-NN` has its planned test in some T line (kit risk refuses a plan without it). A card's tests go in files holding no earlier card's tagged tests: those are frozen. A test of an earlier card that this card contradicts is replaced in a new file whose title carries the replaced test's tags (L3).
Paths are feature-first, layers inside: `src/modules/<feature>/{presentation,domain,data}/…` (`lib/features/<feature>/…` in Flutter), `application/` for a use case that orchestrates, a small `shared/` kernel; `kit risk` refuses a new file under a top-level folder by layer or kind (`domain/`, `screens/`, `services/`…) or outside its layer folder. Names are in English unless CLAUDE.md declares `Code language:`. Keep the structure simple: no use case that only forwards; a factory, strategy, adapter, bus or `I<Name>` interface file needs a second variant or a test fake, or the gate's `overdesign` fails it. Where the card adds persistence, dependency injection, validation, auth, a client or a queue, the plan names the library per category (the repo's own, else the stack's default in `.claude/stacks/`); hand-rolling one is an `ASM`. A file carries its layer in parentheses: `(rule)` domain, no I/O (validation and calculations are pure and live here), `(data)` the only place with SQL or db access, `(presentation)` a screen. The gate's `layers` check reads them. The logic of a screen (validation, messages, payload) goes in a pure `presentation/<name>-state.js` that `node --test` imports and `mutate` covers; the DOM file only wires it.

- T1 · S1 · src/modules/customers/domain/search.mjs (rule), test/customer-search.test.mjs · tests: test/customer-search.test.mjs "search by partial name @GST-208-S1"; test/customer-search.test.mjs "search by prefix @GST-208-ASM-01"
- T2 · S2 · src/modules/customers/presentation/customers.routes.mjs (presentation), src/modules/customers/data/customers.repository.mjs (data), test/customer-results.test.mjs · tests: test/customer-results.test.mjs "results show tax ID and status @GST-208-S2"

## Changes to existing behavior

A route, screen or file of main that this card changes, one line each, with the earlier test it affects; `none` if the card only adds.

- GET /api/customers · the list now takes `q` · test/customers.test.mjs "list all @GST-190-S1" stays valid

Lens visual: the sections in `templates/card-look.md`.

## Gate

One command per line, as kit verify runs them: `suite:`, `lint:`, `mutate <file>: <suite>`, `app:`, `probe:`, `attacks:`, `overflow:`, `ia:` (a product screen). A `mutate` line per logic file of `## Tasks` (`(rule)`, `(data)`, a `*-state.js`) with the node tests that import it; never the DOM wiring or `main`. `suite:` runs the tests the card can break, `{affected}` standing for them (`node --test {affected}`, `npx vitest run {affected}`, `pytest {affected}`, `flutter test {affected}`); the whole suite runs once in the PR's CI, which `/close` waits for. Each static tool a `.github/workflows` file runs on a PR has its Gate line with the CI's scope (`{changed}` or its paths; a whole-program checker unscoped): verify's `ci-parity` fails a gap. `refactor-tests: <why>` lets a mechanical change edit frozen tests in place; the close lists each for a person. With `app:`, kit verify starts the app once and brings it down at the end; every line gets `APP_URL`, `PORT` and `DATA_DIR` in its environment (`$APP_URL`, `${APP_URL}` and `%APP_URL%` also work in the text, in any shell), and `kit attack`, `overflow.mjs`, `motion-audit.mjs` and `kit app probe` take the URL from `APP_URL` by default. `kit app` expands `$PORT`, `$DATA_DIR` and `$APP_URL` in the `app:` and `seed:` lines on every platform; `ready: <url|log regex>` says when the app is ready, and `seed:` waits for it; `base-app:`/`base-seed:` when main's version starts otherwise. A line may end in `[timeout N min]`, which a `mutate` line passes to `kit mutate --budget <min>`. Browser lines (probe, overflow, motion, e2e) run after the others, once `build` passed; a flaky e2e goes to `## Needs a person`. `dead-click-ok: <selector> · <why>` lets an inert control pass the dead-click sweep. `declared · mutate · <glob or comma list>` declares files with no mutation line.
`no-visual: <why>` declares that the card touches code files that build markup without changing what a screen shows: the `visual` lens stays off while no `## Tasks` file is a view, and the gate fails if the diff changes a markup line of those files. `no-docs: <why>` declares a card that changes no behavior: without it, with the `docs` module on and from mvp, the `docs` check wants the feature page, contract and data model the card touched (`templates/docs.md`, module docs); with the module off nobody writes docs. `public-allow: <file glob> [<kind>] · <why>` lets a line the public bar flags stay (kinds: secret, path, email, host, debug, commented-code, todo, trace); it is read only inside the fenced block of this section, and its file and kind are English identifiers: `kit plan` flags a line the close will not read; `public-skip: <the user's words>` turns the bar off for the card and is written only when the user's last message orders it.
Planned before the code, so the gate and the judge find them done: a screen (lens `visual`) has one `probe <state>:` line per state a spec names (`state: …`), transient ones with the route held (`--route "GET /api/x=hold"`). An API (lens `contract`) must have the `attacks:` line; `--body-limit` is the limit the card sets, in bytes; `--common-headers` the headers every response carries, `--unique` the write that must answer a duplicate, `--search` a read with a free-text parameter, `--fault-db` the database file to damage, `--openapi` the contract to compare (every flag and rule id: `.claude/skills/http-attack/SKILL.md`, profile backend).

```
suite: node --test {affected}
fmt: npx prettier --check .
lint: npx eslint src test
mutate src/modules/customers/domain/search.mjs: node --test test/customer-search.test.mjs
app: node src/main.mjs
attacks: .claude/kit attack --json --body-limit 1024 --write "POST /api/customers name=Ana" --read "/api/customers" --common-headers "content-type, cache-control" --unique "POST /api/customers name=Ana" --search "/api/customers q" --fault-db $DATA_DIR/customers.db --openapi openapi.json
```

## Log

L1 is the requirement, verbatim and whole. Then one line per answer from Jira, decision or evidence. A frozen test of an earlier card that this card contradicts is declared before building: `Grep` its `@<ID>-S` tags in the files the Tasks touch. A line is appended with `.claude/kit log specs/<card> "<text>"`, which numbers and dates it; after a Log merge conflict, `kit log --merge <card>` keeps both sides.

- L1 · Search customers by partial company name. Results show tax ID and status. <rest of the card as written>
- L2 · 2026-08-31 · Jira answer: …
- L3 · 2026-09-01 · replaces: test/search.test.mjs "search is exact @GST-190-S2" · S1 asks for partial match · by: test/customer-search.test.mjs "search by partial name @GST-190-S2 @GST-208-S1"
