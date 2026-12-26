# One card or several

The method runs the same in two modes; what you were asked decides yours, before your first tool call.

| You were asked for | Your mode |
|---|---|
| One card: `/card <ID>`, a Jira key, a pasted requirement | **You run it**, steps 1 to 5 of `METHOD.md`, in this session. |
| Several: a list of keys, a board or filter («the To Do», «the sprint»), «these three» | **You orchestrate**: one `card-runner` per card runs it; you never run a card's steps yourself. |
| You are a `card-runner` | One card, always: the one your prompt names. |

A request that starts as one card and grows («and also PRJ-12») becomes orchestration: the card in progress stays yours until its close, and the new one goes to a `card-runner`.

## Orchestrating

1. **One worktree per card,** from the up-to-date default branch: `.claude/kit worktrees add <ID> <slug>` makes
   `../<repo>-<ID>` on `<ID>-<slug>` and links its `node_modules` to the main checkout's while package.json and the lockfile
   match, without installing. A card that adds a package runs `kit worktrees unlink <worktree>`, then
   installs (guard-shell refuses an install through the link). A Next.js project gets a hard-linked copy (Turbopack refuses a linked node_modules) and installs when hard links fail. Other workspaces install too.
   Cards that touch the same files, or one that needs another merged, run in sequence; the rest in parallel: `review-cap` says the limit and how to raise it.
   A card on an unmerged one: `kit worktrees add <ID> <slug> --base <branch>` (stored for the PR and gate); `kit worktrees integrate <base> <branches…>` merges in order, stopping on conflict. Log conflict: `kit log --merge <card>`.
2. **One `card-runner` per card,** launched with `run_in_background`, its prompt only the card key and the absolute path of
   its worktree. It reads the method itself, asks its one question round on Jira and publishes its own PR. A board not in `specs/jira-flow.md`: you ask first (`kit jira-flow <KEY> start`).
3. **End your turn.** Each runner's notification wakes you; meanwhile the person can talk. Pass each report on in one
   line per card: key, passed / failed / could not run, PR and merge, what waits for a person, its `Kit:` issues; a kit
   defect you meet is filed then and there (METHOD.md).
4. **You do not repair a card.** A runner that stopped (turn or context cap, a crash) is relaunched once with the same key and
   worktree, plus `continue from specs/<card>/runner-handoff.md`; a second stop goes to the person as is. A question about a card
   goes to its runner by `SendMessage`, which resumes it. A split card runs one `builder` per part; a relaunched runner resumes at the part `card-view` marks `next`.
5. **Remove the worktree** once its runner reports the PR merged:
   `.claude/kit worktrees prune --execute --idle-hours 0 --only ../<repo>-<ID>`. It removes it only when its work
   is all on the remote (clean, pushed, merged, no ignored file but rebuildable output), unlinking its junctions first: on
   Windows `git worktree remove` empties a junction's target. The worktree's build folders (`target/`, `build/`, `bin/`, `obj/`,
   `.dart_tool`) go with it: only the last build of a checkout is kept. Never `git worktree remove` by hand or `--force`.
   One not merged yet stays: each session start sweeps worktrees idle 6 h with all their work on the remote
   (the `worktree-sweep` hook, logging to `.validation/worktrees.log`); `git worktree lock <path>` keeps one on purpose.

Each `closing.md` carries its own `Cost:`: with worktrees, only messages naming the card or run in its
checkout count, plus its runner and builders whole.
