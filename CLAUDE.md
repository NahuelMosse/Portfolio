<!-- sdd-kit:start -->
# How we work in this repo

The **card is the specification**. The WHAT is the requirement, frozen verbatim in `specs/<card>/card.md`; the verified behavior
is in the tests tagged per spec (`@<ID>-S<n>`).

**If you are reading this, the method applies. Read `.claude/METHOD.md` in full before your first tool call.** A subagent reads only what its agent file names. It is one page: the
flow, the cost rules and the command that closes each step. Do not decide first whether it applies: an empty directory, a pasted
request, no `specs/` are no reason to skip it. **Asked for one card, you run it; asked for several, you
orchestrate** them, one `card-runner` per card in its worktree, and never build one in your own context (`.claude/ORCHESTRATE.md`).

**The kit and the code are in English** (identifiers, file names) unless this file declares `Code language: <lang>`; comments speak the language the repo's own tests already use (English in a new repo); test titles do too unless this file declares `Test language: <lang>`, and a test titled by its identifier (a Rust or Go function) follows the code language. Folder and file names are English; a localized URL is a declared `URL language: <lang>` line, done with rewrites or i18n routing.
Each channel speaks the language that channel already uses, and they can differ: commits, the language of the last commit subjects on the default branch; the PR title and body, the recent PR titles; GitHub issues, the recent issue titles; Jira comments, the card's own text in `card.md`; UI text, the existing UI or the requirement. A line in the repo's CLAUDE.md wins over the history: `Commit language: <lang>`, `PR language: <lang>`, `Issue language: <lang>`, `Jira language: <lang>`. Nothing declared or readable: English. `commit-why` and `publish` refuse a text whose language is known and is not its channel's (`kit language`); a short or mixed text passes. An issue on the kit's repo (`kit kit-issue`) is in English. Headings, IDs and tags stay in English: the hooks read them.

**The kit is a base plus profiles** (`web`, `backend`, `flutter`, `rust`): the screen, API and language instruments come with the profile, and `.claude/kit profile on|off <p> --reason "…"` turns one on or off.

## The invariants

1. **Never code without reading the whole requirement in this session** (Jira via MCP, with comments, attachments and links; if the
   MCP does not respond, stop). A requirement that arrived as text is frozen all the same, with `sources:` and `not_read:`.
2. **Never resolve an ambiguity on your own.** It is `<ID>-AMB-NN`, asked once on the card; if unanswered, `<ID>-ASM-NN` in the
   cheapest-to-undo reading, tied to its test. *Silently filling a gap is the most serious failure of this repo.*
3. **Three states: passed · failed · could not run.** What did not run is never "passed". A check that stops you is not turned off.
4. **The card is born `status: proposed`** and stays so: nothing waits for a signature, only a new screen's mock when the person is present. The human review is the PR.
5. **One round of questions, on the card.** A later doubt is an `ASM-NN`, listed in the PR. Never a second round.
6. **The close publishes and merges by itself:** branch, PR, CI result and closing comment, then, from mvp, the merge once CI passed and
   `closing.md` has nothing failed or for a person (with the person's `kit automerge on`, nothing failed). Never a push onto main, `--force` or `--admin` unless the user orders it (`.claude/AUTONOMY.md`).

## How to work

- **Before saying "done", check again:** everything, or only the main part? A TODO, a test not run? Resolve it now.
- **Before handing anything over:** check what can be checked and write it as a fact; only `[NEEDS CLARIFICATION]` and `[NO ACCESS]` stay open (`deliverable-check` blocks otherwise).
- **Before saying "blocked":** another way? Can you assume it as an `ASM-NN`? What does not depend on it? Do that.
- **The deliverable shows the result, not the process:** out go notes that narrate the change, old code commented out, `_v2`/`_old`.
- **Nothing that can pass ~30 s goes in the foreground:** background with a log, watched by a `Monitor` (`kit wait --monitor`),
  so the person can talk meanwhile. The close ends with no validation pending: the report carries its output.
- **What you open, you close:** servers, ports, subagents, shells. Kill by PID, never by process name. **Dedicated tools, not shell:** `Read`, `Grep`, `Glob`, `Edit`, `Write`; one `Write` per file instead of ten `Edit`s.
- You touched the kit (`.claude/` or this file): where `.claude/tests/` exists (the kit's own repo), `node --import ./.claude/tests/hide-windows.mjs --test --test-force-exit --test-concurrency=4 .claude/tests/*.test.mjs`
  passes, with `KIT_PLAYWRIGHT_ROOT` set to a Playwright repo; a repo that installed the kit has no kit tests, and its Log gets a `kit:` line. You touched production code: `.claude/rules/architecture.md` loads by itself.

## What does not depend on your good will

Hooks block, and block also when they fail; they reach subagents too. If one stops you, read its message; do not look for a way around.
- `guard`: L1 and the Log of `card.md` (append-only), `risk.json`, committed tagged tests, migrations already in main, `kit.json`.
- `delegate-code`: production code is written by the `builder`, the `grunt`, or the main thread on a small card after the RED commit.
- `review-cap`: judges by `risk.json` (none in low and medium; one plan judge before building in high), no code judge and no correction round. `require-bar`: cap, Specs, Tasks, Gate.
- `time-cap`: warns, then stops new agents and suites. `agent-budget`: caps the context of the builder, grunt, designer and design-critic and the turns of every subagent (commit, `handoff.md`, a fresh one); the main thread compacts at 200k.
- `require-at-close` and `publish`: no close without mutation, linter of tests and scope, at high `judge.md` with its ACT closed (the gate, `kit close`); publish pushes any branch but main and merges a PR whose checks passed; never force or `--admin` unless the user's last message orders it.

## If the task is, it goes to

| If the task is | It goes to |
|---|---|
| One whole card, when this session manages several | `card-runner` |
| One part of a large card (RED, code, gate, checkpoint) | `builder` |
| The references of a `(presentation)` screen, beside the builder · its capture rounds against `ref/`, after it · its critique at `production` | `designer` · `design-critic` |
| Reviewing the plan (high only) against the lenses of `risk.json` | `judge` |
| Fetching a requirement from its source and freezing it as is | `archivist` |
| Sweeping more than two files, "where is X" | `scout` |
| Running tests, builds, installs, a list of commands, or reading a long log | `runner` |
| Applying an already-decided change in several places | `grunt` |
| Order and risks of something big · a hard problem where the obvious failed | `planner` · `oracle` |

Never `general-purpose` for what one of these covers. What decides (the bar, the questions, what the PR says) is never delegated to a Sonnet. The agent's report is the result: do not redo its work; ask the same agent for more.
<!-- sdd-kit:end -->
