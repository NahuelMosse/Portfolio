# Cards in parts

A card over 3 tasks (3 `S#` at poc) is split into parts that each stand on their own. The card stays one branch and one PR,
with one gated commit per part.

## The plan

- `## Specs` carries a `### P<n> · <title>` heading before each part's `S#` and `ASM` lines: at most 3 tasks per part, a task
  in the part of its `S#`, each part depending only on earlier ones. A split card is exempt from the 180-minute `estimate:` criterion of `kit plan`.
- `## Gate`: the block before the first `### P<n>` is shared (`suite:`, `lint:`, `app:`…); each `### P<n>` block has the lines
  of its part. `.claude/kit verify --part P<n>` runs the shared block and the blocks of P1 to P<n>, and checks the `S#` of those parts.
- Questions: one round for the whole card, grouped by part: `<ID>-AMB-NN · <date> · open · P<n> · <question>`.
- Jira: `Jira parts: comment|subtasks` in the repo's CLAUDE.md, `comment` by default. With `comment`, `publish.mjs` lets
  one comment that lists the parts through, never a second; `subtasks` creates the card's sub-tasks from the parts and never
  moves them. Any other value stops `kit jira-flow` (exit 2).

## Building

- One `builder` per part, in order, given the path of `card.md` and `P<n>`.
  `.claude/kit card-view specs/<card> P<n>` prints that part's specs, tasks and Gate blocks.
- A part's tests go in new files: an earlier part's test files are frozen at its commit.
- The builder commits the part without running `verify`. Then you run `.claude/kit verify --part P<n> --bg` and
  `.claude/kit wait --run verify --max 570`; a red goes back to a builder with its lines. When it exits 0, you log the
  checkpoint, `P<n> · checkpoint · verify --part P<n>: exit 0` (`P<n> · checkpoint · poc` at poc, with no verify), and commit
  it alone. That commit is the checkpoint, and the next builder starts after it.
- A part with its checkpoint is done. `card-view` marks the next part `next`, and a resumed or relaunched card starts there.

## Closing

`kit close` check 12 wants every part's checkpoint line in the Log, in order, each in its own committed checkpoint commit.
