# SDD method

**The Jira card is the specification. What is assumed is declared (`<ID>-ASM-NN`) and tied to a test.**
## The flow

1. **`/card <ID>`.** Before `card.md`, one batch of ≤3 parallel calls, ~10k tokens. Bring the whole requirement: Jira over MCP (description, comments, attachments, links; or the `archivist`) or the given text; no MCP answer, stop. `/card` has the shape: header, `## Specs`, `## Tasks`, `## Gate`, `## Log`, `## Look`, `## Changes to existing behavior`, the AMB round and `kit card commit`.
2. **`.claude/kit risk specs/<card>`** checks the plan and freezes `risk.json` (`size`, `review`, `lenses`); `/card` walks the lenses (`.claude/reference/lenses.md`) before `## Specs` closes.
   **Plan judge** (`high` only, production only: never `poc` or `mvp`): a `judge` prompted `PLAN` reads only `card.md` and writes `judge.md`; each ACT is closed before RED.
3. **Build.**
   - **small:** inline; first read the `## Read` of `kit card-view specs/<card>`. RED first: the planned tests, tag `@<ID>-S<n>` (assumption: `@<ID>-ASM-NN`) in the title,
     failing for the right reason, **committed before any code** by `.claude/kit red`; then the code, then the gate. English locals from RED (unless `Code language:`): frozen tests cannot be renamed. Test titles: `Test language: <lang>` in CLAUDE.md, else the repo tests'; one titled by its identifier (Rust, Go) follows the code.
   - **large:** over 3 tasks (3 `S#` at poc) `## Specs` splits into `### P<n> · <title>` parts of ≤3 tasks, each on earlier ones only: one PR, a gated commit per part. One `builder` per part (`kit red --part P<n>`; per-task checks `kit once <name> --task T<n> -- <cmd>` write the Log line), given the `card.md` path and `P<n>`; after it you run `.claude/kit verify --part P<n>` and commit the checkpoint. AMBs per part, one round; the rest: `.claude/reference/parts.md`.
   - A new or rethought screen, the person present: first an HTML mock they approve (`reference/mock-first.md`, profile web).
   - Visual lens: `plain:` or `remove-only:` in `## Look`: no designer or critic. Otherwise a `designer` captures `ref/` beside the builder; after tests pass a fresh one does the capture rounds per grade (`designer.md`: one at `poc` and `mvp`), or the gate fails. At `production` only, before `/close`, the `design-critic` commits `critique.md`; a designer fixes its blockers, the critic re-checks them (`RECHECK`).
   - Before the code of a task, list every place the change must reach: callers (`Grep` them), tests, fixtures, config, exports, docs; it lands in all.
   - Validate outside input on the way in; a missing key of a closed enumeration is an error. Scope is the card's: an unasked control, endpoint, header, error path or status code is not built; an ASM never widens the card, nor a shared helper (only an `S#` of `## Changes to existing behavior`).
4. **Gate.** `.claude/kit verify` runs each `## Gate` line once (browser lines last; a flaky e2e goes to `## Needs a person`), checks every `S#` has a test, prints what fails; red at the card's base too is main's (`rules/architecture.md`). Without running the CI it fails what the CI would (`ci-parity`, `deps`, `import-case`, `base-moved`); earlier cards' tests the diff reaches run unless the suite is `{affected}`. Formatters and generators run before it, committed: a line that changes versioned files fails. Two rounds of fixes without progress: log it, stop, `## Could not run`.
5. **`/close`.** `.claude/kit close` runs verify and friction itself when the record is missing or stale (poc skips verify), runs its checks and writes `closing.md`. Then publish per `commands/close.md`; never main, `--force`, `--admin` unless ordered.

## The invariants

- **The requirement is frozen and verbatim,** also as text. Never code from a summary. An attached artifact: its structure, never personal values (names, amounts, user-name paths).
- **Never resolve an ambiguity on your own:** AMB asked once, else ASM with a test.
- **A checkable fact is checked, never assumed:** a delivery (`deliverable-check`) leaves open only `[NEEDS CLARIFICATION: … · decide: …]` and `[NO ACCESS: … · confirms: …]`. A CA departure carries its literal variant: mockup, cost, risks, what it breaks.
- **Tagged tests are frozen once committed (from mvp).** A wrong one is replaced by a new file with the same tag; the Log gets `- L<n> · <date> · replaces: <file> "<test>" · <why wrong> · by: <file> "<test>"` (a removed behavior: `by: none`, then `git rm`); the gate says `passed with replaced`, the close «Needs a person».
- **Three states: passed · failed · could not run.** Not run is never "passed" (a mostly red suite is `could not run`); a check that stops you stays on; an uncorrected finding stops the close.
- **Nothing waits for a person,** except that mock. Their call goes in `## Needs a person` (`.claude/AUTONOMY.md`).
- **A kit defect is filed when met, unasked** (a wrong refusal, a crash, a workaround): `.claude/kit kit-issue "<title>" --body "…" --label bug|enhancement --card specs/<card>`. An unfixed product defect: `gh issue create`, named in the PR.
- **Grade** (`poc`, `mvp`, `production`): how much of the bar the repo asks (`kit kit status`). `poc` is a facade: cap, Specs and Look, mock data, one capture round, close ends at the push. `mvp` is the first real use: specs, tests first, the card's own tests, types, lint, the frozen-test guard and K12; mutation, HTTP attacks, the plan judge and the design critic wait for `production`; dead-click, axe, `layers`, `dead-code`, `slow-code`, `boundaries`, `code-language`, `overflow` and `motion` are `info` (reported, never blocking); `public` blocks. **Modules** add lenses and gate lines, not steps; a **profile** brings its instruments.

## Cost rules

- **One `Write` per file, not ten `Edit`s.** No `sed -i` or `node -e` on files: the hook refuses it. Temp files go under the absolute `os.tmpdir()` path, never `/tmp`.
- **Nothing over ~30 s runs in the foreground.** A long kit tool (`verify`, `close`, `publish`) runs with `--bg`; the main thread awaits it with a Bash `run_in_background` `.claude/kit wait --run <tool> --notify --max 14400` and ends the turn: its end is the one notification (`Monitor` with `--monitor --max 1790` only to follow progress). A subagent waits as the hook says.
- **A subagent only from the table below** (the `review-cap` hook names the allowed agent); a Sonnet never decides.
- **Read in depth only what an `S#` touches;** the rest by `Grep`. Reread the card with `.claude/kit card-view specs/<card> [S<n> T<n>…]`; `Read` it only to edit. `.claude/kit bar <IDs>` prints criteria rows. Tool usage: `.claude/kit help <tool>`, never its code.
- **Verify by what you touched:** `.claude/kit affected <files>` lists the tests importing them; run those. `node --test` carries `--test-force-exit`.

## Who does what

| Task | Agent |
|---|---|
| One part of a large card | `builder` |
| A `(presentation)` screen's `ref/` and capture rounds | `designer` |
| Critiques the look (`production`) | `design-critic` (Opus) |
| Judges the plan at high (`PLAN`) | `judge` (Opus) |
| Freezes the requirement from Jira | `archivist` |
| Sweeps more than two files | `scout` |
| Tests, builds, installs, a list of commands, long logs | `runner` |
| A decided change in several places | `grunt` |
| Big plan order · hard problem | `planner` · `oracle` |

## What does not depend on your good will

Hooks block, even when they fail (the list: `CLAUDE.md`); production code is written by the `builder`, the `grunt`, or you on a small card after RED.

## Where the scenario tests live

`kit kit e2e <path>` sets `$E2E`; `kit kit rule-paths <rule> <globs>`, a rule's `paths:`.
```
E2E=e2e        # this repo's path
```
