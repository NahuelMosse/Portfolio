---
description: Checks the card against its card.md, writes closing.md from the gate, the judge and the cost, and publishes the branch, the PR and the closing comment using only what they said.
argument-hint: <CARD-ID>
---

Card: `$1`.

1. Bring down every server, port, container and shell you started, by PID (`.claude/kit app down` for the shared app), never by name, before the first run.
2. `.claude/kit close --bg`, awaited as METHOD.md's wait rule says (`--run close`). It runs verify when the record is missing or stale (poc skips it) and `kit friction --file --card specs/<card>` (exit 2, no transcript, is a `## Could not run` line, not a stop),
   then runs checks 1, 8, 10, 11 and 12 (L1, plan judge, critique, Jira, parts) and writes
   `specs/<card>/closing.md` between its `close.mjs:begin` and `close.mjs:end` markers: what passed, failed and could not run, `## Kit issues` from the Log's `kit:` lines, `## Needs a person` from its `closing: person · <what>` lines, `## Captures`. Paste its raw output. `--check` runs and writes nothing; a rerun regenerates only its block. Exit 0 all passed, 1 something failed, 2 no card in progress. Do not reread the sources: `closing.md` and the diff say what changed.
3. Anything `failed` or `could not run` is not closed over: fix and rerun. A failing check is never silenced (turned off, edited around). Turning on a module the repo needs (`kit on <module>`, AUTONOMY.md) is not silencing. A step that cannot run (no remote, `gh`, Jira, CI) stays in `## Could not run`; nothing is invented.
4. `.claude/kit publish specs/<card> --bg`, awaited as in 2 (`--run publish`). At grade poc it ends at the push of the branch: no PR, no merge. It merges only when the checks passed and `closing.md` has no failure and no `## Needs a person` (otherwise the PR stays open for a
   person; under the person's automerge, `AUTONOMY.md`, `## Needs a person` does not hold it). Exit: 0 done; 1 refused or CI red (fix, commit, rerun); 2 could not run (no remote: `## Could not run` gets `publish: could not run, no remote configured`; the card closes locally and is not given as passed); 3 needs the model: the closing comment on Jira over the MCP (unless `jira: off`; in the language of the card's own text, checked with `.claude/kit language check jira "<text>"`) with the PR link, once, then `.claude/kit jira-flow <ID> review`, then rerun publish, which resumes. Never a push onto main, `--force` or `--admin` unless the user's last message, or a standing order of theirs, orders it (`AUTONOMY.md`).
5. CI red: a `runner` reads `gh run view <run> --log-failed`; fix, commit, rerun publish, at most two rounds, then `## Needs a person`.
   A page the merge deploys is checked live once the deploy ends: its files match the merged ones by hash, and the browser tests pass against the public URL. A test that fails there and passes alone is reported with both results.
   Each failure the gate missed: `.claude/kit kit-issue "gate missed: <what>" --label enhancement --card specs/<card>`.
