// The mark of a browser run in progress. Two Playwright runs share `test-results/` (the `outputDir`): one erased
// the other's output and a complete verification was repeated, 30 minutes. While a card is in progress, kit once
// —and so kit verify— writes `<git dir>/sdd-browser-run.json` with its PID and command, and removes it when it ends;
// guard-shell refuses a command that launches Playwright while that PID lives. The file is in the git folder: it is
// not committed, and `.validation/` cleanups do not erase it. A PID that is dead means a run that was killed: ignored.
// Across repos, browser runs also take turns: `takeLock` waits for a machine-wide lock in os.tmpdir().
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gitDirOf, openCardOf } from './kit-context.mjs';
import { killTree, pidAlive, register, unregister } from './proc.mjs';

// A command with the package.json scripts it runs written out: `npm test` becomes the body of the `test` script,
// and so on down `npm run <other>` calls.
// npm, pnpm, yarn and bun are expanded; `run` is optional for all. A folder flag (`--prefix`, `-C`, `--dir`,
// `--cwd`) moves the scripts to that folder's package.json, read from `root` when given.
const FOLDER_FLAGS = String.raw`(?:\s+(?:--prefix|-C|--dir|--cwd)(?:=|\s+)(?:"[^"]*"|'[^']*'|\S+))*`;
const RUNNER = new RegExp(String.raw`\b(npm|pnpm|yarn|bun)(${FOLDER_FLAGS})\s+(?:(?:run(?:-script)?)\s+)?([\w:.-]+)`, 'g');
const scriptsOf = (folder) => {
  try { return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).scripts ?? {}; } catch { return {}; }
};
export const expandScripts = (command, scripts, depth = 0, root = null) => command.replace(
  RUNNER,
  (whole, _tool, flags, name) => {
    const dir = flags.match(/(?:--prefix|-C|--dir|--cwd)(?:=|\s+)("[^"]*"|'[^']*'|\S+)/)?.[1]?.replace(/^["']|["']$/g, '');
    const own = dir && root ? scriptsOf(resolve(root, dir)) : scripts;
    return own[name] && depth < 5 ? expandScripts(own[name], own, depth + 1, dir && root ? resolve(root, dir) : root) : whole;
  });

// A command launches Playwright when, with the scripts it runs written out, it says `playwright test`. Through
// `kit once` it is the command after `--`. Naming Playwright (`grep playwright`) is not launching it. It lives here,
// not in `kit verify`, because `kit once` needs it and `kit verify` imports `kit once`.
const PLAYWRIGHT_TEST = /(^|[\s/\\"'])playwright(?:\.cmd)?\s+test\b/;
export const launchesPlaywright = (command, root) => {
  let scripts = {};
  try { scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {}; } catch {}
  return PLAYWRIGHT_TEST.test(expandScripts(String(command).replace(/^.*\bonce\.mjs\s+\S+\s+--\s+/, ''), scripts, 0, root));
};

export { gitDirOf };
export const lockFile = (root) => {
  const dir = gitDirOf(root);
  return dir ? join(dir, 'sdd-browser-run.json') : null;
};

// When the process started, as text that is stable for its lifetime; null when the system cannot say. A PID
// that was recycled by another process has another start time.
export const startOf = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const r = process.platform === 'win32'
    ? spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).StartTime.ToFileTimeUtc()`], { encoding: 'utf8', windowsHide: true })
    : spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, windowsHide: true });
  const text = r.status === 0 ? String(r.stdout).trim() : '';
  return text || null;
};

const alive = (pid, started) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; }
  if (!started) return true;
  const now = startOf(pid);
  return now === null || now === started;
};

const readLock = (file) => {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch { return null; }
};

// `{ pid, command }` of the browser run that holds the lock, or null: no card in progress, no lock, a lock
// nobody can read, or a PID that is dead.
export const liveLock = (root) => {
  if (!openCardOf(root)) return null;
  const file = lockFile(root);
  const held = file && readLock(file);
  return held && alive(held.pid, held.started) ? { pid: held.pid, command: String(held.command ?? '') } : null;
};

// One browser run at a time on the machine: parallel card-runners (each in its own repo, so with its own mark above)
// starved each other's e2e and turned a passing test into a failing one. The lock is `sdd-browser-machine.lock` in
// os.tmpdir(), taken with an exclusive create and waited for (KIT_BROWSER_LOCK_WAIT_MIN minutes, 60 by default; past
// that the run goes on without it rather than hang). The holder's PID is checked like the mark's: a dead one is replaced.
const machineLockFile = () => join(tmpdir(), 'sdd-browser-machine.lock');
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const takeMachineLock = (command) => {
  const file = machineLockFile();
  const waitMs = (Number(process.env.KIT_BROWSER_LOCK_WAIT_MIN) > 0 ? Number(process.env.KIT_BROWSER_LOCK_WAIT_MIN) : 60) * 60000;
  const mine = JSON.stringify({ pid: process.pid, started: startOf(process.pid), command, at: new Date().toISOString() });
  const deadline = Date.now() + waitMs;
  for (let announced = false; ; announced = true) {
    try {
      writeFileSync(file, mine, { flag: 'wx' });
      return () => { if (readLock(file)?.pid === process.pid) { try { rmSync(file, { force: true }); } catch { /* a dead holder's file is replaced */ } } };
    } catch (e) {
      if (e.code !== 'EEXIST') return () => {};
    }
    const held = readLock(file);
    if (held?.pid === process.pid) return () => {};
    if (!held || !alive(held.pid, held.started)) { try { rmSync(file, { force: true }); } catch { /* another process took it */ } continue; }
    if (Date.now() >= deadline) return () => {};
    if (!announced) process.stderr.write(`[browser-lock] waiting for the browser run of pid ${held.pid} (${String(held.command ?? '').slice(0, 80)}): one browser run at a time on this machine\n`);
    sleep(500);
  }
};

// Marks a browser run of this process. Returns the function that removes the mark (a no-op when nothing was
// marked: no card in progress, or another live run already holds it). Also removed when the process is ended.
// The run also waits for the machine-wide lock above before it starts.
export const takeLock = (root, command) => {
  if (!openCardOf(root)) return () => {};
  const file = lockFile(root);
  if (!file) return () => {};
  const other = liveLock(root);
  if (other && other.pid !== process.pid) return () => {};
  const releaseMachine = takeMachineLock(command);
  try { writeFileSync(file, JSON.stringify({ pid: process.pid, started: startOf(process.pid), command, at: new Date().toISOString() })); } catch { releaseMachine(); return () => {}; }
  const release = () => {
    if (readLock(file)?.pid === process.pid) { try { rmSync(file, { force: true }); } catch { /* a stale mark is ignored once its PID is dead */ } }
    releaseMachine();
  };
  process.once('exit', release);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { release(); process.exit(1); });
  return release;
};

// Records the browser a tool launched in the process registry (.validation/procs.json of `root`): `kit reap --sweep`
// kills it once this process is dead or the TTL passes. A registry that cannot be written does not break the run.
export const trackBrowser = (browser, { root = process.cwd(), tool = 'browser', ttlMs = 2 * 3_600_000 } = {}) => {
  const pid = browser?.process?.()?.pid;
  if (pid > 0) {
    try { register(root, pid, { command: `chromium (${tool})`, owner: process.pid, ttlMs }); } catch { /* untracked: the run goes on */ }
  }
  return browser;
};

// Closes a Playwright browser and, when it does not end by itself, kills its process tree; then drops it from the registry.
export const closeBrowser = async (browser, timeoutMs = 10000, { root = process.cwd() } = {}) => {
  const pid = browser?.process?.()?.pid;
  await Promise.race([Promise.resolve(browser?.close?.()).catch(() => {}), new Promise((r) => setTimeout(r, timeoutMs).unref())]);
  if (pid && pidAlive(pid)) killTree(pid);
  if (pid > 0) { try { unregister(root, pid); } catch { /* the sweep drops a stale entry */ } }
};
