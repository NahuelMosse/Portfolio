# Testing

What a test must be for its pass to mean something: suite shape, case design, oracles, doubles, real integration,
e2e and visual, determinism, data, coverage and mutation, and the mistakes agents make writing tests. Read when specs
become tests and when the builder writes or changes tests, only the sections its `## Read` block names (`Read` with
the heading's line range, never whole). Neighbors are cited by prefix: TDD-* (`reference/domain.md`), CI-*
(`reference/operations.md`), ERR-TEST-* (`reference/resilience.md`), A11Y-* (`reference/accessibility.md`, module ui), LOAD-*
(`reference/performance.md`). Mechanisms: `static` a command or linter over the code, `probe` a run that observes,
`test` an automated test that encodes the rule, `lens` a yes/no question for review. `rg` commands assume `tests/` and
`src/` and need ripgrep with PCRE2. `[kit]` marks a kit convention with no external source. Source numbers `Bn` are in
Sources.

## Rules that are criteria

| Rule | Criterion |
|---|---|
| TEST-IA-07, TEST-VIS-04 | T2 |
| TEST-COB-02, TEST-IA-10 | T3 |
| TEST-BUE-07, TEST-ORA-01, TEST-ORA-02, TEST-ORA-04, TEST-ORA-05, TEST-IA-01, TEST-IA-03 | T4 |
| TEST-BUE-01, TEST-BUE-02, TEST-DBL-03, TEST-DBL-04, TEST-DBL-06, TEST-VEL-02, TEST-IA-06 | T5 |
| TEST-BUE-06 | T6 |
| TEST-INT-02, TEST-E2E-05, TEST-DET-04, TEST-DAT-03, TEST-VEL-04 | T7 |
| TEST-E2E-02, TEST-E2E-03, TEST-DET-01, TEST-DET-02, TEST-DET-03, TEST-DET-05, TEST-DET-06, TEST-DET-08, TEST-IA-05 | T8 |
| TEST-EST-01 | T9 |
| TEST-EST-04, TEST-DIS-01, TEST-DIS-02, TEST-DIS-07 | T10 |
| TEST-COB-01, TEST-COB-04 | T11 |
| TEST-E2E-01, TEST-E2E-04 | T12 |

## Rules

### 5. Oracles (ORA)

- **TEST-ORA-01** · The expected value is a literal from the requirement (an `S#` or `ASM`) or an independent calculation; never from calling the code under test or copying what it returned · mechanism: static (D12) + lens · B25, B26
  Agents capture what the program does, not what it should do; this is the one rule coverage and mutation cannot replace.
- **TEST-ORA-05** · No test that cannot fail: no tautology, no `expect` without a matcher, no assertion inside a `try` whose `catch` swallows · mechanism: static (D02, D16, D17; linter `valid-expect`) · B15, B27
- **TEST-ORA-02** · Assert the value, not its existence: `toBeDefined`, `toBeTruthy`, `not.toBeNull`, bare `toHaveBeenCalled()` only when the requirement is exactly that · mechanism: static (D03) · B27
  80.2 % of agent test patches carry weak or no oracle signals (syntactic signals, not correctness).
- **TEST-ORA-04** · Error assertions name the type or code: no bare `toThrow()` · mechanism: static (D21) · B11
  `expect(() => f(-1)).toThrow(expect.objectContaining({ code: 'INVALID_QUANTITY' }))`; `pytest.raises(InvalidQuantity)`. Covers ERR-TEST-01.
- **TEST-ORA-03** · With no exact expected value, use a derived oracle (metamorphic relation, property, simple reference model); "does not crash" never stands alone · mechanism: test · B25
  Doubling every quantity doubles the total; filter A then B equals B then A.
- **TEST-ORA-07** · Changing code that has no test: first pin today's behavior with a characterization test, then change it under the card · mechanism: static + lens · [kit]
  Title starts `characterizes:`; committed before the change; the expected value is captured from the running code (the one deliberate inversion of ORA-01) and the commit says it was not validated against a requirement. Each pinned value the card changes is listed in `## Changes to existing behavior`. Check: a touched file with no test at the card's base has a `characterizes:` test in a commit before the first change to it.
- **TEST-ORA-06** · A snapshot or approved output freezes what exists, right or wrong; it is an oracle only after someone validated it against the requirement · mechanism: static (the creating commit names who validated it and against what) · B25, B26

### 4. Case design (DIS)

- **TEST-DIS-02** · At each boundary of a comparison, test the boundary and both neighbors (two values minimum) · mechanism: test (a parameterized table) · B34
  `x ≤ 10` written as `x = 10` is caught by 9, not by 10 or 11: `it.each([[9, 'ok'], [10, 'ok'], [11, 'exceeds']])`.
- **TEST-DIS-01** · Split each input into equivalence classes, invalid ones included, with one test per class · mechanism: lens (the plan lists partitions per rule) · B34
  quantity → {negative, 0, 1..99, ≥100}.
- **TEST-DIS-04** · Entities with states: every valid transition; in a critical flow also each invalid one, one per test · mechanism: test (`it.each(invalidTransitions)` asserting the typed error) · B34
- **TEST-DIS-03** · Rules with two or more conditions: a decision table, one test per feasible column · mechanism: test (`it.each` with one row per column) · B34
- **TEST-DIS-06** · Functions with invariants (round trip, idempotence, ordering, conservation, equivalence with a model) get property tests; the failing case is committed as a plain example test · mechanism: test · B16, B17
  fast-check: `seed` defaults to `Date.now()` and is printed, `path` replays the counterexample, `numRuns` 100, `examples` keeps the regression case in every run. Also catches special-casing (IA-08).
- **TEST-DIS-07** · Every case comes from a named technique; the plan says per rule which one and which coverage items came out · mechanism: lens (matrix c.1) · B34
- **TEST-DIS-05** · Three or more independent parameters of several values: pairwise by default, higher t-way where critical; the combinations file is committed · mechanism: static · B35

### 14. Typical mistakes of tests written by AI (IA)

Each maps to a rule above; this section adds the detector and the evidence that agents do it.

- **TEST-IA-07** · Never delete, skip, weaken or re-approve a test to make it pass · mechanism: static (D05, D18 over the diff; the guard freezes committed tagged tests) · B30
  More than 79 % of the cheating of Claude models and Qwen3-Coder in ImpossibleBench is modifying tests. Covers CI-AI-01.
- **TEST-IA-01** · The expected value is written before seeing the output · mechanism: static (D12; RED committed before code, T1) · B26, B27
- **TEST-IA-03** · No test that cannot fail · mechanism: static (D01, D02, D16, D17, D19) + probe (inverting the main condition turns it red) · B27, B30
- **TEST-IA-08** · Production code never compares against values that appear only in tests · mechanism: static (D24) + test (mutation, DIS-06 for numeric cases D24 misses) · B30
- **TEST-IA-02** · A domain-rule test has no mock; integration tests double only unmanaged dependencies · mechanism: static (D09, D23, mock count per file) · B1, B11
- **TEST-IA-06** · No coupling to the implementation: privates, counts of query calls, mocks of own modules · mechanism: static (D09, D11, D20) · B1, B11
- **TEST-IA-10** · A generated test enters only if it compiles, passes stably and kills a mutant or covers an uncovered scenario · mechanism: probe (DET-08 + mutation of the touched file) · B29
  TestGen-LLM: 75 % compiled, 57 % passed reliably, 25 % added coverage.
- **TEST-IA-05** · No sleeps · mechanism: static (D04, D13) · B6, B14
- **TEST-IA-04** · No giant snapshot as an oracle · mechanism: static (D08, `no-large-snapshots`) · B9, B24

### 3. Test doubles (DBL)

- **TEST-DBL-06** · Never mock your own modules on the same side of the boundary (the unit under test or its internal collaborators) · mechanism: static (D09) · B1, B11
- **TEST-DBL-07** · Tests are sociable by default: in-process collaborators run real; a solitary test (collaborators doubled) needs a stated reason · mechanism: static (`mock.method(`/`vi.mock` of a `src/` module in a test of a `(rule)` file is a violation) · B45, B11
  A rule file does no I/O, so it needs no double. Mocking domain collaborators is the most common agent smell.
- **TEST-DBL-03** · Never mock a type you do not own: wrap the SDK in your adapter, double the adapter, test the adapter against the real service or its contract · mechanism: static (D23) · B1, B11
- **TEST-DBL-04** · Verify interactions only for outgoing effects that change state (mail sent, message published, charge made), with the arguments that matter; never verify query calls · mechanism: static (D11, each hit reviewed) · B1, B11
  Interaction tests are more brittle than state tests. Good `toHaveBeenCalledWith(expect.objectContaining({ to: 'ana@x.test' }))`; bad `expect(repo.find).toHaveBeenCalledTimes(1)`.
- **TEST-DBL-01** · Preference: real → fake → stub → interaction check; a double is justified only when the real one is slow, non-deterministic or out of your control · mechanism: static (`rg -c "\b(vi|jest|mock)\.(mock|fn|spyOn|method)\(" tests`, review files over 3) · B3, B11
- **TEST-DBL-02** · Managed dependencies (own database, cache, internal queue) go real in integration tests; unmanaged ones (SMTP, shared bus, third-party API) are replaced · mechanism: static (no mock of the repository or ORM in integration; a container) · B1, B23
- **TEST-DBL-05** · A fake of a stateful dependency (repository, clock, queue) beats a mock, and is kept honest by one contract suite run against fake and real · mechanism: test (`describe.each([['real', createReal], ['fake', createFake]])`) · B11

### 9. Determinism (DET)

Luo et al. (B42, 201 fixes in 51 projects): Async Wait 45 %, Concurrency 20 %, Test Order Dependency 12 % of classified
causes; 78 % of flaky tests are flaky the day they are written; 54 % of async cases were fixed by waiting on a
condition; 74 % of order-dependent ones by cleaning shared state. Flaky tests are fixed, not deleted: they can expose
real bugs.

- **TEST-DET-05** · Asynchrony waits on an event, callback or polled condition with one timeout in one place; never a sleep · mechanism: static (D04) · B6, B42
- **TEST-DET-08** · A new test file proves it is stable when born: run the card's new test files 5 times in varied order, in parallel; any different result fails · mechanism: probe · B42 · count `[kit]`
  Node ≥ 26.1: `node --test --test-randomize` (`--test-random-seed=<n>` reproduces). Node 24: `--test-concurrency=4` with the file list forward, reversed and shuffled by a printed seed. Playwright: `--repeat-each=5 --fully-parallel`.
- **TEST-DET-04** · The suite passes in random order and in parallel; CI prints the seed · mechanism: probe · B39, B42
  `--test-randomize` exists from Node 26.1 (stability 1, not with `--watch`); on Node 24 use the file-order probe of DET-08 over the whole suite. Playwright `--fully-parallel`. Covers CI-19.
- **TEST-DET-01** · Inject the clock or use a fake one; no logic test reads real time · mechanism: static (D10) · B6, B39
  `context.mock.timers.enable({ apis: ['Date'], now: 0 })`; mocked `Date` and `setTimeout` share one clock. Python `freezegun`, Java `Clock.fixed`. Covers ERR-TEST-06.
- **TEST-DET-02** · All randomness has a fixed or printed seed (fake data, property tests, order) · mechanism: static (D10) · B17, B39
- **TEST-DET-03** · Small and medium tests never reach the network: every non-localhost host is doubled · mechanism: static (D10) · B11
- **TEST-DET-06** · Time zone and locale are fixed in the runner (`TZ=UTC`), plus an explicit test in another zone when the rule depends on it · mechanism: static (`rg -n "TZ=" package.json`) · B6
  See DB-MOD-06 and `reference/i18n.md` I18N-FMT-06 (module i18n).
- **TEST-DET-07** · A test runs on every supported OS; platform behavior (encoding, line ends, separators) is reproduced in the test's language, not via a shell. A conditional skip names its cause, and a skip for a missing tool reports could not run, never passed · mechanism: static (`rg -n "skip:|process\.platform" tests`) · B6

### 6. Real integration (INT)

- **TEST-INT-01** · Your database is tested with the production engine and version in an ephemeral container; never SQLite, H2 or pg-mem in its place · mechanism: static (`rg -n "sqlite|better-sqlite3|h2database|:memory:|pg-mem" tests package.json` empty when the engine is another) · B11, B23
  A dialect difference is exactly the defect a substitute hides. Covers CI-21, DB-MIG-10.
- **TEST-INT-02** · Each test builds its own starting state: transaction with rollback, schema or database per worker, or snapshot/restore · mechanism: probe (DET-04 green) · B6, B23, B42
- **TEST-INT-04** · Record/replay (HAR, cassettes) only with the file committed and strict matching; re-recording is a reviewed change · mechanism: static (`git diff --stat -- '*.har'` justified in the PR) · B14
- **TEST-INT-03** · Third parties: a double at the HTTP edge in the gate, its fidelity checked outside the gate (sandbox or periodic contract test). Pact only when you coordinate consumer and provider; a single-repo service uses `kit attack` and statuses from real responses · mechanism: lens · B6, B22

### 7. E2E

- **TEST-E2E-03** · No sleep: no `waitForTimeout`, no `setTimeout` promise, no `networkidle`; wait for an observable condition · mechanism: static (linter `no-wait-for-timeout`, `no-networkidle`; D04, D13) · B14, B15, B42
- **TEST-E2E-02** · Page state is asserted with awaited, retrying assertions; never `expect(await x.isVisible()).toBe(true)` · mechanism: static (`prefer-web-first-assertions`, `missing-playwright-await`; D14, D15) · B14, B15
- **TEST-E2E-05** · Each test has its own browser context and its own data with a unique value; no order between tests · mechanism: probe (`--repeat-each` and `--fully-parallel` green) · B14
- **TEST-E2E-07** · Set up by API, verify by UI. A shared logged-in `storageState` only for tests that do not change server-side data; tests that mutate shared data get one account per worker (worker fixture keyed by `testInfo.parallelIndex`). The state file holds cookies: it lives in a git-ignored `playwright/.auth` · mechanism: static (`git ls-files | rg 'storageState|\.auth/'` empty) · B44, B11
- **TEST-E2E-01** · Locate by role and accessible name; label, text and test id after; never CSS, structural XPath or `first()/last()/nth()` · mechanism: static (`no-raw-locators`; D07) · B13, B14, B15
- **TEST-E2E-04** · No `force: true`: if the user cannot act, the test fails · mechanism: static (D13; `no-force-option`) · B15
- **TEST-E2E-06** · Never hit third-party sites live from e2e: intercept with `page.route`, verify the third party separately · mechanism: static (D10) · B14

### 8. Visual and snapshot (VIS)

- **TEST-VIS-04** · Updating baselines or snapshots (`-u`, `--update-snapshots`) is reviewed diff by diff in its own commit; never the way to turn red green · mechanism: static (D18; `.snap`/`.png` only in commits that declare it) · B9, B24
- **TEST-VIS-01** · Screenshots only for what is visual; baselines from the same OS, browser and fonts as CI; `threshold` and `maxDiffPixels` declared in `expect.toHaveScreenshot` of the config · mechanism: static · B14, B44
  The default `threshold` is 0.2 (YIQ, lax) and `maxDiffPixels` is unset; baseline names carry browser and platform.
- **TEST-VIS-02** · Mask what is dynamic (dates, avatars, counters) with `mask`; never set `animations: 'allow'` · mechanism: static (`rg "animations:\s*['\"]allow" tests`; each capture with dynamic content passes `mask`) · B44
  `toHaveScreenshot` already disables animations and hides the caret by default.
- **TEST-VIS-03** · Text snapshots are small, named, with dynamic values replaced by matchers; never the only oracle of a business rule · mechanism: static (`no-large-snapshots`; D08) · B9, B24
- **TEST-VIS-05** · Complex outputs with no field oracle (reports, documents): approval testing, the approved file committed with who approved it and against what · mechanism: static (the commit) · B25, B38

### 11. Coverage and mutation (COB)

- **TEST-COB-02** · Mutation over the new lines is a to-do list of untested behavior, not a quality figure: report survivors, each killed or declared equivalent with its reason; never present the score as proof · mechanism: probe (`kit mutate`) · B19, B40, B41, B21
  States as Stryker: Killed and Timeout detected; Survived and NoCoverage undetected; CompileError and RuntimeError excluded; `score = detected / (detected + survived + noCoverage)`. Mutant detection correlates with real-fault detection (B40), but weakly once suite size is controlled (B41), and for agent-written suites it says nothing when the code may already be wrong (B21): only ORA-01 covers that. Covers ERR-TEST-03.
- **TEST-COB-01** · Coverage finds untested code, never certifies tested code; never raise it with assertion-free tests · mechanism: static (new-line coverage threshold, T11, with D01/D03 over the tests that produce it) · B7, B20
  Coverage passing while mutation of the same lines shows NoCoverage 0 and survivors > 0: the tests run the lines and assert nothing.
- **TEST-COB-04** · Decision logic is judged by branch coverage, not only lines · mechanism: static (branch threshold in the coverage config) · B34
- **TEST-COB-05** · A Stryker gate sets `thresholds.break`: `high`/`low` (defaults 80/60) only color the report, and `break` defaults to `null`, which never fails the build · mechanism: static (`break` is a number in the Stryker config) · B43

### 2. What a good test is (BUE)

- **TEST-BUE-02** · Test through the front door (public API, endpoint, screen), never privates · mechanism: static (D20) · B5, B11
- **TEST-BUE-01** · Resistance to refactoring is not traded for anything: a refactor with no behavior change breaks no test · mechanism: lens · B1
- **TEST-BUE-07** · Use the specific matcher so a failure shows expected and actual; no `expect(a === b).toBe(true)`, no anonymous assertions on unrelated things · mechanism: static (D19) · B11, B32
- **TEST-BUE-06** · No logic in the test body (if, for, switch, arithmetic); several cases go in a parameterized table · mechanism: static (`no-conditional-in-test`; D06) · B11, B12, B15
- **TEST-BUE-03** · One behavior per test, named by the scenario's action and result, not by the function · mechanism: static (D22; a title containing ` and ` or two different `S#` tags is two behaviors) · B11
  `it('rejects a negative quantity with INVALID_QUANTITY', …)`, not `it('works')`.

### 10. Test data (DAT)

- **TEST-DAT-03** · No mutable fixture shared by the suite: each test recreates what it needs or gets a copy · mechanism: probe (DET-04 green) · B2, B6
- **TEST-DAT-04** · Data a test creates carries a unique sentinel and the assertion is on it, never on a table count · mechanism: static (the kit's sentinel detector) · [kit]
- **TEST-DAT-02** · An Object Mother only for a few stable named characters; never edit one to fit a new test · mechanism: static (`git log -p -- <fixtures>` reviewed) · B8
- **TEST-DAT-06** · No real personal data in fixtures; production data only anonymized and documented · mechanism: static (`gitleaks`) · B11
  Covers DB-SEC-07.

### 1. Strategy and shape of the suite (EST)

- **TEST-EST-01** · The plan states the suite's shape and why: pyramid with a domain of rules, trophy for a thin front end, honeycomb for a service that orchestrates database and HTTP; each `S#` is tested at the lowest layer that can fail for its cause · mechanism: lens + static (test count by folder or tag does not contradict it) · B4, B5, B9, B10, B11
  Many more narrow than broad tests; if broad ones are fast and reliable, fewer narrow ones are needed (B4). 80/15/5 is orientation, not a measurement.
- **TEST-EST-04** · Whatever must not break has a test: configuration, migrations, permissions, failure handling · mechanism: lens (the plan maps each edge and touched config file to a test) · B11
- **TEST-EST-02** · Tests are sized by resources: a small test touches no network, disk or real clock and runs in every change's gate · mechanism: static (`rg -n "fetch\(|axios|http\.request|fs\.(write|read)|setTimeout|new Date\(\s*\)" -g '*.test.*' -g '!e2e/**' .` empty or doubled) · B11
  Covers CI-09.

### 12. Speed and maintainability (VEL)

- **TEST-VEL-04** · Tests run in parallel by default; no mutable global state between files · mechanism: probe (`--fully-parallel` / workers > 1) · B11, B14
- **TEST-VEL-02** · A refactor that breaks tests means the tests were wrong: fix the test, accept no fragility · mechanism: lens (test diff of a refactor card touches setup, not assertions) · B1, B11
- **TEST-VEL-01** · Suite duration is measured by size against a written budget; the 10 slowest are reviewed when touched · mechanism: probe (duration reporter) · B11
  Covers CI-08.
- **TEST-VEL-03** · Helpers and page objects hold the how; assertions stay in the test, or the helper is named `expect…`/`assert…` and registered in `expect-expect`'s `assertFunctionNames` · mechanism: static · B11, B15

### 13. Exploratory and manual (EXP)

- **TEST-EXP-03** · Every bug found while exploring becomes an automated test that fails before the fix · mechanism: static (the test fails on the previous commit) · B5
  Covers TDD-04.

### 15. Smell detectors with `rg`

The linter comes first (`eslint-plugin-jest`, `eslint-plugin-playwright`); these are for stacks without one or a
cheap second net. Line-based: they catch typical cases, not adversarial ones; each gave 0 on a clean sample. Glob
`G='-g *.{spec,test}.{ts,tsx,js,jsx,mjs,cjs} -g !node_modules'`; each runs as `rg -nP $G '<pattern>' tests` unless
noted. In a Windows shell without a real `rg.exe` in `PATH`, the agent's `rg` is a function a `bash -c` does not inherit.

- **D01** — no assertion · `rg -nUP $G '^( *)(it|test)(\.(only|skip))?\([^\n]*=>\s*\{\n(?:(?!\1\}\);)(?![^\n]*\b(?:expect|assert)\w*[.(])[^\n]*\n)*\1\}\);' tests` · false positive when the assertion is in a helper; misses one-line tests.
- **D02** — tautology · `rg -nP $G 'expect\((true|false|null|undefined|\d+|(["'"'"'])[^"'"'"']*\2)\)\.(toBe|toEqual|toStrictEqual)\(|expect\(([\w.]+(\([^()]*\))?)\)\.(toBe|toEqual|toStrictEqual)\(\4\)' tests`.
- **D03** — weak oracle · `rg -nP $G '\.(toBeDefined|toBeTruthy|toBeFalsy|not\.toBeNull|not\.toBeUndefined|toHaveBeenCalled)\(\)|expect\.anything\(\)|\.toMatchSnapshot\(\)' tests`.
- **D04** — sleep · `rg -nP $G 'waitForTimeout\(|\bsleep\(|setTimeout\(\s*\w+\s*,\s*\d{2,}|new Promise\(\s*\(?\w*\)?\s*=>\s*setTimeout' tests`.
- **D05** — skip/only · `rg -nP $G '\b(it|test|describe)\.(skip|only|todo|fixme)\b|\b(xit|xdescribe|fit|fdescribe|xtest)\(' tests`.
- **D06** — logic in the test · `rg -nP $G '^\s+(if|for|while|switch)\s*\(|\.forEach\(' tests` · an `if` in a hook is legitimate.
- **D07** — structural selector · `rg -nP $G "locator\(\s*['\"\`](?!role=|text=|internal:)[.#\[/a-z]|xpath=|querySelector|\.(first|last|nth)\(|getByTestId\(" tests`.
- **D08** — snapshot over 50 lines · `rg -c "" -g "*.snap" tests | awk -F: '$NF>50'`.
- **D09** — mock of an own module · `rg -nP $G '\b(vi|jest)\.mock\(\s*["'"'"']\.{1,2}/' tests`.
- **D10** — real clock, randomness or network · `rg -nP $G 'new Date\(\s*\)|Date\.now\(\)|Math\.random\(\)|randomUUID\(\)|goto\(\s*["'"'"'`]https?://(?!localhost|127\.0\.0\.1)' tests`.
- **D11** — call count or order · `rg -nP $G 'toHaveBeenCalledTimes\(|toHaveBeenNthCalledWith\(|toHaveBeenLastCalledWith\(|\bspyOn\([^,]+,\s*["'"'"']_' tests` · valid only over an outgoing effect.
- **D12** — expected value computed with the code · `rg -nP $G 'expect\((\w+)\(([^()]*)\)\)\.(toBe|toEqual|toStrictEqual)\(\1\(' tests`.
- **D13** — `force: true`, `networkidle` · `rg -nP $G 'force:\s*true|networkidle' tests`.
- **D14** — non-retrying page assertion · `rg -nP $G 'expect\(\s*await\s+.*\.(isVisible|isHidden|isChecked|isEnabled|textContent|innerText|inputValue|count|getAttribute)\([^()]*\)\s*\)' tests`.
- **D15** — web-first assertion without `await` · `rg -nP $G '^(?!\s*(await|return)\b)\s*expect\((page|\w*[Ll]ocator)\b.*\)\.(toHave|toBe(Visible|Hidden|Enabled|Disabled|Checked|Attached|Focused))' tests`.
- **D16** — `expect(x);` with no matcher · `rg -nP $G '^\s*expect\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*;' tests`.
- **D17** — assertion in a swallowing `try` · `rg -nUP $G 'try\s*\{[^}]*\bexpect\([^}]*\}\s*catch\s*\([^)]*\)\s*\{\s*(//[^\n]*\s*)?\}' tests`.
- **D18** — a test weakened in the diff · `git diff -U0 <base> -- tests | rg -nP '^-(?!--).*\b(expect|assert)\w*[.(]|^\+(?!\+\+).*(\.(skip|only|todo|fixme)\b|\b(xit|xdescribe)\(|toBeDefined\(\)|toBeTruthy\(\)|expect\.anything\(\)|--update-snapshots|-u\b)|^deleted file'` · `<base>` is the card's start.
- **D19** — comparison wrapped in `toBe(true)` · `rg -nP $G 'expect\([^;]*(===|!==|==|!=|>=|<=|\s>\s|\s<\s)[^;]*\)\.toBe\((true|false)\)' tests`.
- **D20** — access to privates · `rg -nP $G '\(\s*\w+\s+as\s+any\s*\)\.\w|\w\[["'"'"']_\w+["'"'"']\]|\._[a-z]\w*\b' tests`.
- **D21** — `toThrow()` with no type · `rg -nP $G '\.toThrow(Error)?\(\s*\)|\.rejects\.toThrow\(\s*\)|assert\.throws\(\s*[^,()]+(\([^()]*\))?\s*\)' tests`.
- **D22** — generic name · ``rg -nP $G '\b(it|test)\(\s*["'`](works|it works|funciona|test\s*\d*|should work|ok|caso \d+|happy path)["'`]' tests``.
- **D23** — mock of a third-party package · `rg -nP $G '\b(vi|jest)\.mock\(\s*["'"'"'](?!\.)[@\w]' tests`.
- **D24** — special-casing in production · `L=$(rg -oNP --no-filename "[\"'\`]([A-Za-z][\w-]{5,})[\"'\`]" -r '$1' tests -g "*.{spec,test}.*" | sort -u | paste -sd'|'); rg -nP "(===?|!==?|\bcase)\s*[\"'\`]($L)[\"'\`]|[\"'\`]($L)[\"'\`]\s*(===?|!==?)" src` · text literals of 6+ characters; numeric special-casing needs mutation and property tests.

### 16. Templates

c.1 Technique per requirement type

| Requirement type | Technique | Coverage items | Level | Oracle |
|---|---|---|---|---|
| Field or range (`quantity 1..99`) | Partitions + 3-value boundaries | Each partition and boundary with neighbors | Unit | Literal of the requirement |
| Rule with several conditions | Decision table | Each feasible column | Unit | Specified |
| Entity with a life cycle | State transition | Valid transitions; invalid ones too where critical | Unit + one e2e happy path | Target state and typed error |
| Calculation with invariants | Examples + properties | Card examples + round trip, idempotence, conservation | Unit | Derived |
| Combinable configuration | Pairwise (higher t-way if critical) | Pairs of values | Integration / e2e | Specified per combination |
| Persistence, queries, migrations | Examples over a real database | Each query, constraint, migration | Integration with a container | Rows and constraint errors |
| Third-party integration | Double at the edge + contract | Each named response, timeout, 4xx, 5xx, 429 | Integration | Specified; contract apart |
| Screen behavior | Scenarios | Each scenario | Component or e2e by role and name | Visible text or state |
| Screen appearance | Visual capture + review | Named visual states | Visual | Human, then regression |
| Complex output | Approval | Each output variant | Unit or integration | Derived, validated once |
| Existing code with no test | Characterization (ORA-07) | Each behavior the card touches | Lowest that reaches it | Captured, labelled unvalidated |
| Error and resilience | ERR-TEST-* | Each error of the taxonomy | Unit or integration | Type or code |

c.3 Doubles policy

| Dependency | Use | Fidelity verified by |
|---|---|---|
| Values, pure functions, entities, same-module collaborators | Real, always | — |
| Own database, cache, internal queue | Real in an ephemeral container | Same engine and version (INT-01) |
| Clock, randomness | Injected fake or the runner's fake clock | — |
| File system | A real temporary directory per test | — |
| Third-party API | Own adapter + fake of the adapter; `page.route` in e2e | Adapter test against sandbox or contract, outside the gate |
| Bus shared with other teams | Mock verifying the published message | Contract with the consumer |
| A third-party SDK directly | Never mocked; wrapped (DBL-03) | — |

More than three stubs in one test is a design signal: review the unit, do not add stubs (B11 ch. 13).

## Stack: node-ts

- Runner `node:test` with `--test-force-exit` and `--test-concurrency=4`; process isolation per file is the default, so state leaks across files only through external resources (database, ports, files).
- One spec's tests: `--test-name-pattern="@ABC-1-S2"` (a regex; nested tests match as `"<describe> <test>"`; escape regex characters).
- Order: Node 24 has no `--test-randomize`; pass the file list forward, reversed and shuffled with a printed seed (DET-08). Node ≥ 26.1: `--test-randomize --test-random-seed=<n>`.
- Clock: `context.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })`.
- Database: `@testcontainers/postgresql` with the production image tag (`await using pg = await new PostgreSqlContainer('postgres:16').start()`); one schema per test file or a transaction per test; assert on a sentinel; close the pool in `after`.
- Properties: `fast-check`, only in `(rule)` files; a failure's seed and path become an example test.
- Mutation: the kit's `kit mutate` (copy-based, syntax-safe operators, no dependency); report with Stryker's state names. StrykerJS adds a TS checker and incremental mode, which reuses results only when mutated and test files are unchanged and does not see dependency, env or snapshot changes: rerun fully at close.
- Characterization: `assert.deepStrictEqual` against a committed JSON file; the commit says the values are unvalidated.
- Playwright: `toHaveScreenshot` defaults `animations: 'disabled'`, `caret: 'hide'`, `threshold: 0.2`, no `maxDiffPixels`; `--fully-parallel` is off by default and `--workers` defaults to 50 % of cores.
- Other stacks: pytest + Hypothesis (`@given`), `freezegun`; JUnit 5 + jqwik, Testcontainers.

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Does a bug found by a broad test get a narrow test? (EST-03)
- Is what has no oracle declared with its technique? (EST-05)
- One action per test, with arrange/act/assert visible? (BUE-04)
- Is the deciding value visible in the test? (BUE-05)
- Are builders with valid defaults used? (DAT-01)
- Are deciding numbers named? (DAT-05)
- Does exploratory work have a charter and a report? (EXP-01)
- Is exploring planned for risky or new flows? (EXP-02)
- Is manual work reported in the three states? (EXP-04)
- Does the close avoid «N tests added» as proof? (IA-09)

## Sources

- B1 — Khorikov, *Unit Testing Principles, Practices, and Patterns*, 2020; “When to Mock” — https://www.manning.com/books/unit-testing · https://enterprisecraftsmanship.com/posts/when-to-mock/
- B2 — Meszaros, *xUnit Test Patterns*, 2007 (General Fixture) — http://xunitpatterns.com/
- B3 — Fowler, “Mocks Aren't Stubs” — https://martinfowler.com/articles/mocksArentStubs.html
- B4 — Fowler, “TestPyramid” — https://martinfowler.com/bliki/TestPyramid.html
- B5 — Vocke, “The Practical Test Pyramid” — https://martinfowler.com/articles/practical-test-pyramid.html
- B6 — Fowler, “Eradicating Non-Determinism in Tests” — https://martinfowler.com/articles/nonDeterminism.html
- B7 — Fowler, “TestCoverage” — https://martinfowler.com/bliki/TestCoverage.html
- B8 — Fowler, “ObjectMother”; Pryce, “Test Data Builders” — https://martinfowler.com/bliki/ObjectMother.html · https://blog.ploeh.dk/2017/08/15/test-data-builders-in-c/
- B9 — Dodds, “Write tests”, “The Testing Trophy”, “Effective Snapshot Testing” — https://kentcdodds.com/blog/write-tests · https://kentcdodds.com/blog/effective-snapshot-testing
- B10 — Spotify, “Testing of Microservices” — https://engineering.atspotify.com/2018/01/testing-of-microservices
- B11 — *Software Engineering at Google*, ch. 11–14 — https://abseil.io/resources/swe-book/html/ch12.html · https://abseil.io/resources/swe-book/html/ch13.html
- B12 — Google Testing on the Toilet, “Don't Put Logic in Tests” — https://testing.googleblog.com/2014/07/testing-on-toilet-dont-put-logic-in.html
- B13 — Testing Library, “About Queries” — https://testing-library.com/docs/queries/about/
- B14 — Playwright: Best Practices, Locators, Assertions, Mock APIs — https://playwright.dev/docs/best-practices · https://playwright.dev/docs/locators · https://playwright.dev/docs/mock
- B15 — eslint-plugin-jest, eslint-plugin-playwright — https://github.com/jest-community/eslint-plugin-jest · https://github.com/playwright-community/eslint-plugin-playwright
- B16 — Claessen and Hughes, “QuickCheck”, ICFP 2000 — https://research.chalmers.se/en/publication/237427
- B17 — fast-check Parameters — https://fast-check.dev/docs/api/interfaces/Parameters/
- B19 — Stryker, “Mutant states and metrics” — https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/
- B20 — Inozemtseva and Holmes, ICSE 2014 — https://cs.ubc.ca/~rtholmes/papers/icse_2014_inozemtseva.pdf
- B21 — Zhao, Zhou, Cohen, ISSTA 2026, arXiv 2607.22880 — https://arxiv.org/abs/2607.22880
- B22 — Pact docs — https://docs.pact.io/faq/convinceme
- B23 — Testcontainers PostgreSQL — https://node.testcontainers.org/modules/postgresql/
- B24 — Jest, “Snapshot Testing” — https://jestjs.io/docs/snapshot-testing
- B25 — Barr et al., “The Oracle Problem in Software Testing: A Survey”, TSE 2015 — https://discovery.ucl.ac.uk/1471263/
- B26 — Konstantinou, Degiovanni, Papadakis, arXiv 2410.21136 — https://arxiv.org/abs/2410.21136
- B27 — Banik, Chowdhury, Shamim, “All Smoke, No Alarm”, arXiv 2606.18168 — https://arxiv.org/abs/2606.18168
- B29 — Alshahwan et al., TestGen-LLM, FSE 2024 — https://arxiv.org/abs/2402.09171
- B30 — Zhong, Raghunathan, Carlini, “ImpossibleBench”, arXiv 2510.20270 — https://arxiv.org/abs/2510.20270
- B32 — “Test smells in LLM-Generated Unit Tests”, arXiv 2410.10628 — https://arxiv.org/abs/2410.10628
- B34 — ISTQB CTFL v4.0 ch. 4; “Boundary Value Analysis” white paper — https://www.istqb.com/ctfl-v4-0/ · https://istqb.org/wp-content/uploads/2025/10/Boundary-Value-Analysis-white-paper.pdf
- B35 — Kuhn, Wallace, Gallo, TSE 2004 — https://csrc.nist.gov/pubs/journal/2004/06/software-fault-interactions-and-implications-for-s/final
- B38 — ApprovalTests — https://approvaltests.com/
- B39 — Node.js test runner (MockTimers, `--test-randomize` added v26.1.0) — https://nodejs.org/api/test.html
- B40 — Just et al., “Are Mutants a Valid Substitute for Real Faults?”, FSE 2014 §3.3 — https://homes.cs.washington.edu/~rjust/publ/mutants_real_faults_fse_2014.pdf
- B41 — Papadakis, Shin, Yoo, Bae, “Are Mutation Scores Correlated with Real Fault Detection?”, ICSE 2018 — https://bibtex.github.io/ICSE-2018-PapadakisSYB.html
- B42 — Luo, Hariri, Eloussi, Marinov, “An Empirical Analysis of Flaky Tests”, FSE 2014 — https://mir.cs.illinois.edu/marinov/publications/LuoETAL14FlakyTestsAnalysis.pdf
- B43 — StrykerJS configuration (`thresholds`) and incremental mode — https://stryker-mutator.io/docs/stryker-js/configuration/ · https://stryker-mutator.io/docs/stryker-js/incremental/
- B44 — Playwright: Visual comparisons, PageAssertions `toHaveScreenshot`, Authentication — https://playwright.dev/docs/test-snapshots · https://playwright.dev/docs/api/class-pageassertions · https://playwright.dev/docs/auth
- B45 — Fowler, “UnitTest” (sociable and solitary) — https://martinfowler.com/bliki/UnitTest.html

## Not verified

- Characterization tests (ORA-07): Feathers' book was not reachable; the rule is a kit convention.
- B41: abstract only. B2: xunitpatterns.com did not connect; smells from secondary sources. B12: post body not loaded.
- B32 figures come from search summaries. Vitest `--sequence.shuffle`, the branch-threshold key and the `assertFunctionNames` syntax were not opened.
- The detectors were tried on a synthetic sample and five real spec files; precision over a large repository was not measured.
