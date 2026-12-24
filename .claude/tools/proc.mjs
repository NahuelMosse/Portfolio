// The kit's processes and how they end. On Windows a child killed by `spawnSync`'s timeout, `child.kill()` or
// `taskkill /F` without `/T` dies alone: with `shell: true` that child is `cmd.exe`, and npm, node, jest or Chromium under
// it live on, orphaned, holding RAM and files. Every kill here takes the whole tree; what outlives its caller is in
// `.validation/procs.json` with its owner and its expiry, where kit reap --sweep finds it.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const WIN = process.platform === 'win32';
export const DEFAULT_TTL_MS = 4 * 3600_000;

export const pidAlive = (pid) => {
  if (!(pid > 0)) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

// Every process of the machine visible to this user: pid, parent, name, command line, start (ms) and memory (bytes).
// Windows asks CIM once (about a second); elsewhere `ps`. An empty list when neither answers.
export const processTable = () => {
  if (WIN) {
    const script = 'Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ p=$_.ProcessId; pp=$_.ParentProcessId; n=$_.Name; c=$_.CommandLine; s=if ($_.CreationDate) { [int64](($_.CreationDate.ToUniversalTime() - [datetime]\'1970-01-01\').TotalMilliseconds) } else { 0 }; m=[int64]$_.WorkingSetSize } } | ConvertTo-Json -Compress';
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
    try {
      const rows = JSON.parse(r.stdout || '[]');
      return (Array.isArray(rows) ? rows : [rows]).map((x) => ({ pid: x.p, ppid: x.pp, name: x.n ?? '', command: x.c ?? '', startedAt: x.s, memory: x.m }));
    } catch { return []; }
  }
  // `etime` (`[[dd-]hh:]mm:ss`), not `etimes`: the ps of macOS has no seconds keyword and prints nothing when given one.
  // `ucomm`, not `comm`: on macOS `comm` is the executable's whole path, cut to 16 characters when it is not the last column.
  const r = spawnSync('ps', ['-ww', '-eo', 'pid=,ppid=,etime=,rss=,ucomm=,args='],{ encoding: 'utf8', windowsHide: true, timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
  const now = Date.now();
  const seconds = (etime) => {
    const [days, clock] = etime.includes('-') ? etime.split('-') : ['0', etime];
    return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0) + Number(days) * 86400;
  };
  return String(r.stdout ?? '').split('\n').map((line) => /^\s*(\d+)\s+(\d+)\s+([\d:-]+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line)).filter(Boolean)
    .map(([, pid, ppid, age, rss, name, command]) => ({ pid: Number(pid), ppid: Number(ppid), name, command, startedAt: now - seconds(age) * 1000, memory: Number(rss) * 1024 }));
};

// The pids under `pid`, deepest first, from one snapshot. A process whose parent died keeps the dead parent's pid as its
// ParentProcessId on Windows, so the children of a killed `cmd.exe` are still found by its pid. A child that started
// before its "parent" cannot be its child: the pid was reused.
export const descendants = (pid, table = processTable()) => {
  const byParent = new Map();
  for (const row of table) if (row.pid !== row.ppid) byParent.set(row.ppid, [...(byParent.get(row.ppid) ?? []), row]);
  const self = table.find((r) => r.pid === pid);
  const out = [];
  const walk = (p, since) => {
    for (const child of byParent.get(p) ?? []) {
      if (since && child.startedAt && child.startedAt < since) continue;
      walk(child.pid, child.startedAt);
      out.push(child.pid);
    }
  };
  walk(pid, self?.startedAt);
  return out;
};

// Kills `pid` and everything under it. Windows: `taskkill /T /F` while the root lives; once it is dead, its orphans one by
// one. POSIX: the process group when the root leads one (`detached: true`), then the process.
export const killTree = (pid, { table } = {}) => {
  if (!(pid > 0) || pid === process.pid) return false;
  if (WIN) {
    const orphans = descendants(pid, table ?? processTable());
    spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true, timeout: 30_000 });
    for (const child of orphans) if (pidAlive(child)) spawnSync('taskkill', ['/F', '/PID', String(child)], { stdio: 'ignore', windowsHide: true, timeout: 10_000 });
    return !pidAlive(pid);
  }
  for (const child of descendants(pid, table ?? processTable())) { try { process.kill(child, 'SIGKILL'); } catch { /* gone */ } }
  try { process.kill(-pid, 'SIGKILL'); } catch { /* not a group leader */ }
  try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ }
  return !pidAlive(pid);
};

// spawnSync with a timeout that takes the whole tree: on timeout the shell is dead and its children are killed by its pid.
export const runSync = (command, args = [], options = {}) => {
  const r = spawnSync(command, args, { windowsHide: true, ...options });
  if (options.timeout && (r.error?.code === 'ETIMEDOUT' || r.signal) && r.pid) killTree(r.pid);
  return r;
};

// The registry: `.validation/procs.json` of `root`, `{ pid, command, owner, startedAt, expiresAt }` per entry.
const registryFile = (root) => join(root, '.validation', 'procs.json');
export const readRegistry = (root) => { try { const x = JSON.parse(readFileSync(registryFile(root), 'utf8')); return Array.isArray(x) ? x : []; } catch { return []; } };
export const writeRegistry = (root, list) => {
  mkdirSync(join(root, '.validation'), { recursive: true });
  const file = registryFile(root);
  const tmp = `${file}.${process.pid}.tmp`;
  const text = `${JSON.stringify(list, null, 2)}\n`;
  writeFileSync(tmp, text);
  // On Windows a rename over a file another process has open (a parallel reader) fails with EPERM/EBUSY/EACCES: it is
  // retried for half a second, then the file is written in place and the temporary one removed.
  for (let attempt = 0; attempt < 20; attempt++) {
    try { renameSync(tmp, file); return; } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { rmSync(tmp, { force: true }); throw e; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  rmSync(tmp, { force: true });
  writeFileSync(file, text);
};
export const register = (root, pid, { command = '', owner, ttlMs = DEFAULT_TTL_MS } = {}) => {
  const now = Date.now();
  const entry = { pid, command: String(command).slice(0, 300), owner: owner ?? (Number(process.env.KIT_OWNER_PID) || process.pid), startedAt: now, expiresAt: now + ttlMs };
  writeRegistry(root, [...readRegistry(root).filter((e) => e.pid !== pid && pidAlive(e.pid)), entry]);
  return entry;
};
export const unregister = (root, pid) => {
  const list = readRegistry(root);
  if (list.some((e) => e.pid === pid)) writeRegistry(root, list.filter((e) => e.pid !== pid));
};

// spawn that registers the child, kills its tree when its TTL passes or when this process exits, and unregisters it when
// it ends. On POSIX the child leads its own process group so the tree can be killed at once.
export const spawnTracked = (command, args = [], { root = process.cwd(), ttlMs = DEFAULT_TTL_MS, owner, ...options } = {}) => {
  const child = spawn(command, args, { windowsHide: true, ...(WIN ? {} : { detached: true }), ...options });
  if (!child.pid) return child;
  register(root, child.pid, { command: [command, ...args].join(' '), owner, ttlMs });
  const expire = setTimeout(() => killTree(child.pid), ttlMs);
  expire.unref();
  const onExit = () => { if (child.exitCode === null && child.signalCode === null) killTree(child.pid); };
  process.once('exit', onExit);
  child.once('exit', () => { clearTimeout(expire); process.removeListener('exit', onExit); unregister(root, child.pid); });
  return child;
};
