// The context the browser tools need from the repo: the card in progress, its git folder and where its captures go.
// `.claude/kit` passes it in KIT_CARD, KIT_OPEN_CARD, KIT_GIT_DIR and KIT_CAPTURES_DIR when it runs a tool through node; a
// direct `node <tool>.mjs` computes it here. An env value answers only for the folder the binary ran in.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

const isCwd = (root) => resolve(root) === resolve(process.cwd());
const hasCard = (dir) => ['card.md', 'card.snapshot.md'].some((f) => existsSync(join(dir, f)));
const CARD_ID = /^[A-Za-z][A-Za-z0-9]*-\d+(?![\d])/;

const git = (root, args) => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : '';
};

// The card folder the branch `<ID>-<slug>` belongs to: the folder of specs/ with the same ID that shares the longest start.
const cardOfBranch = (root) => {
  const last = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).split('/').pop();
  const id = last.match(CARD_ID)?.[0];
  if (!id) return null;
  let names = [];
  try { names = readdirSync(join(root, 'specs')); } catch { return null; }
  const shared = (n) => { let i = 0; while (i < n.length && n[i] === last[i]) i++; return i; };
  const hit = names.filter((n) => n.match(CARD_ID)?.[0] === id && hasCard(join(root, 'specs', n))).sort((a, b) => shared(b) - shared(a))[0];
  return hit ? join(root, 'specs', hit) : null;
};

// The card in progress: the branch's, else the one `specs/.current` names; null when there is none.
export const cardOf = (root) => {
  const env = process.env.KIT_CARD;
  if (env && resolve(env).startsWith(resolve(root) + sep)) return env;
  if (!existsSync(join(root, 'specs'))) return null;
  const ofBranch = cardOfBranch(root);
  if (ofBranch) return ofBranch;
  try {
    const named = readFileSync(join(root, 'specs', '.current'), 'utf8').trim();
    if (/^[\w][\w.-]*$/.test(named) && hasCard(join(root, 'specs', named))) return join(root, 'specs', named);
  } catch { /* no pointer */ }
  return null;
};

// The card in progress with the fallback the browser lock needs: the named card, else the most recent open snapshot.
// `.claude/kit` always passes KIT_OPEN_CARD to the tools it runs; a direct run names its card, so it answers `cardOf`.
export const openCardOf = (root) => {
  const env = process.env.KIT_OPEN_CARD;
  if (env !== undefined && isCwd(root)) return env || null;
  const named = cardOf(root);
  if (named || !existsSync(join(root, 'specs'))) return named;
  const frozen = readdirSync(join(root, 'specs'))
    .flatMap((d) => ['card.md', 'card.snapshot.md'].map((f) => join(root, 'specs', d, f)).filter(existsSync).slice(0, 1))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return frozen.length ? dirname(frozen[0]) : null;
};

// The nearest `.git` up from the folder (a folder, or in a worktree a file `gitdir: <path>`); else what git says.
export const gitDirOf = (folder) => {
  if (process.env.KIT_GIT_DIR && isCwd(folder)) return process.env.KIT_GIT_DIR;
  for (let dir = resolve(folder); ; dir = dirname(dir)) {
    const dotGit = join(dir, '.git');
    try {
      if (statSync(dotGit).isDirectory()) return dotGit;
      const pointer = readFileSync(dotGit, 'utf8').match(/^gitdir:\s*(.+?)\s*$/m)?.[1];
      if (pointer) return resolve(dir, pointer);
    } catch { /* no .git here: one folder up */ }
    if (dirname(dir) === dir) break;
  }
  return git(folder, ['rev-parse', '--absolute-git-dir']) || null;
};

// Where a probe of the card's app keeps its captures: `.validation/captures/<card>`.
export const capturesDirOf = (root, cardDir) => {
  if (process.env.KIT_CAPTURES_DIR && isCwd(root) && process.env.KIT_CARD && resolve(process.env.KIT_CARD) === resolve(cardDir)) return process.env.KIT_CAPTURES_DIR;
  return join(root, '.validation', 'captures', basename(cardDir));
};
