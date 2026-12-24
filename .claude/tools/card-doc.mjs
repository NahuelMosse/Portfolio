// Reading of `specs/<card>/card.md`, the card's single document: `## Specs`, `## Tasks`, `## Gate` and `## Log`.
// One reading for kit risk (classification), kit verify (the gate) and `kit card` (the File map of a card with no plan).
// The tag a test carries for a spec is `@<ID>-S<n>` (the shape of the scenario tags, `@<ID>-H<NN>-<NN>`).
// Log declarations: `declared · <kind> · <target> · <why>` (the target is a file, a glob or a comma list: `declaredMatch`).
// A Log in git conflict is merged by `mergeLogConflicts` (kit log --merge) and a write that resolves it passes `logViolation` when it keeps every line of both sides.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CARD_FILE = 'card.md';

export const readCard = (cardDir) => {
  const path = join(cardDir, CARD_FILE);
  // A worktree on Windows with autocrlf checks card.md out with CRLF; every parser reads lines that end in `\n`.
  return existsSync(path) ? readFileSync(path, 'utf8').replace(/\r\n?/g, '\n') : null;
};

// The lines of a `## <name>` section, up to the next `## ` heading. Null when the section is missing.
export const sectionOf = (text, name) => {
  const section = String(text).split(/^## /m).slice(1).find((s) => s.split('\n')[0].trim().split(/\s/)[0] === name);
  return section ? section.split('\n').slice(1).join('\n') : null;
};

// `- S1 · "quote" · acceptance: …` → { id: 'S1', text }. The ASM lines of the same section are not specs.
export const specsOf = (text) => (sectionOf(text, 'Specs') ?? '').split('\n').flatMap((line) => {
  const m = line.match(/^\s*(?:[-*]\s*)?(S\d+)\b[\s·:.-]*(.*)$/);
  return m ? [{ id: m[1], text: m[2].trim() }] : [];
});

// A file of a Tasks line may carry its role: `src/db.mjs (data)`, `src/rules.mjs (rule)`, `src/screen.mjs (presentation)`.
export const ROLES = ['presentation', 'rule', 'data'];
const ROLE_MARK = new RegExp(`([^\\s,\`]+)\`?\\s*\\((${ROLES.join('|')})\\)`, 'g');
export const rolesOf = (text) => {
  const roles = new Map();
  for (const line of (sectionOf(text, 'Tasks') ?? '').split('\n')) {
    for (const m of line.matchAll(ROLE_MARK)) roles.set(m[1].replaceAll('\\', '/'), m[2]);
  }
  return roles;
};

const TESTS_MARK = /\s*·\s*tests:/i;
// A parenthesis with spaces is prose about the files (`server/src/modules/ (the mod.rs of each module)`): only the paths in it count.
const PROSE = /\(([^()]*\s[^()]*)\)/g;
const pathsIn = (prose) => prose.split(/[\s,]+/).filter((w) => w.includes('/')).join(' ');
// `- T1 · S1,S2 · src/a.mjs, test/a.test.mjs · tests: test/a.test.mjs "title @ID-S1"` → { id: 'T1', specs: ['S1', 'S2'], files: [...] }.
// What follows `· tests:` is the planned tests (plannedTestsOf), not files.
export const tasksOf = (text) => (sectionOf(text, 'Tasks') ?? '').split('\n').flatMap((line) => {
  const m = line.match(/^\s*(?:[-*]\s*)?(T\d+)\s*·\s*([^·]*?)\s*·\s*(.+?)\s*$/);
  if (!m) return [];
  return [{
    id: m[1],
    specs: m[2].split(/[\s,]+/).filter((s) => /^S\d+$/.test(s)),
    files: m[3].split(TESTS_MARK)[0].replace(ROLE_MARK, '$1').replace(PROSE, (_, prose) => ` ${pathsIn(prose)} `).split(/[\s,]+/).map((f) => f.replace(/^`|`$/g, '').replaceAll('\\', '/')).filter(Boolean),
  }];
});

// The tests `## Tasks` plans: after `· tests:`, `<file> "<title with its tag>"` separated by `;` → [{ task, file, title }].
export const plannedTestsOf = (text) => (sectionOf(text, 'Tasks') ?? '').split('\n').flatMap((line) => {
  const id = line.match(/^\s*(?:[-*]\s*)?(T\d+)\s*·/)?.[1];
  const at = line.search(TESTS_MARK);
  if (!id || at < 0) return [];
  return [...line.slice(at).matchAll(/([^\s"“;:]+)\s+["“]([^"”]+)["”]/g)].map((m) => ({ task: id, file: m[1].replace(/^`|`$/g, '').replaceAll('\\', '/'), title: m[2] }));
});

// The assumptions `## Specs` declares: `<ID>-ASM-NN · <reading> · S<n>`.
export const asmsOf = (text) => [...new Set((sectionOf(text, 'Specs') ?? '').match(/[A-Z][A-Z0-9]*-\d+[A-Za-z0-9]*-ASM-\d+/g) ?? [])];

// The parts a card declares in `## Specs` with `### P<n> · <title>`: the S# and ASM lines under each heading, the tasks that
// name those S#, and the fenced blocks of the `### P<n>` of `## Gate`. A card with no such heading has no parts.
export const partsOf = (text) => {
  const parts = [];
  for (const line of (sectionOf(text, 'Specs') ?? '').split('\n')) {
    const head = line.match(/^###\s+(P\d+)\s*·\s*(.*?)\s*$/);
    if (head) { parts.push({ id: head[1], title: head[2], specs: [], asms: [], tasks: [], gate: '' }); continue; }
    const part = parts.at(-1);
    if (!part) continue;
    const spec = line.match(/^\s*(?:[-*]\s*)?(S\d+)\b/);
    if (spec) part.specs.push(spec[1]);
    for (const asm of line.match(/[A-Z][A-Z0-9]*-\d+[A-Za-z0-9]*-ASM-\d+/g) ?? []) if (!part.asms.includes(asm)) part.asms.push(asm);
  }
  for (const chunk of (sectionOf(text, 'Gate') ?? '').split(/^### (?=P\d+\b)/m).slice(1)) {
    const part = parts.find((p) => p.id === chunk.match(/^P\d+/)[0]);
    if (part) part.gate = fencedBlocks(chunk).join('\n');
  }
  for (const task of tasksOf(text)) parts.find((p) => task.specs.some((s) => p.specs.includes(s)))?.tasks.push(task.id);
  return parts;
};

// What `--part P<n>` covers: the parts P1..Pn (`ids`, their S# in `specs`, `last` when n is the final part). A card with no parts is
// one implicit part, P1, whose scope is the whole card (`specs: null`). Null when the card has no such part.
export const partScopeOf = (text, id) => {
  const parts = partsOf(text);
  if (!parts.length) return id === 'P1' ? { ids: ['P1'], specs: null, last: true } : null;
  const at = parts.findIndex((p) => p.id === id);
  if (at < 0) return null;
  const upTo = parts.slice(0, at + 1);
  return { ids: upTo.map((p) => p.id), specs: upTo.flatMap((p) => p.specs), last: at === parts.length - 1 };
};

// The fenced blocks of `## Gate` for the parts in `ids`: the shared block before the first `### P<n>` and each listed part's, in file order.
export const gateBlocksThrough = (text, ids) => {
  const section = sectionOf(text, 'Gate');
  if (section === null) return [];
  const [shared, ...chunks] = section.split(/^### (?=P\d+\b)/m);
  return [...fencedBlocks(shared), ...chunks.filter((c) => ids.includes(c.match(/^P\d+/)[0])).flatMap(fencedBlocks)];
};

export const hasTasksSection =(text) => sectionOf(text, 'Tasks') !== null;

// The commands of the first code block of `## Gate`.
// Every fenced block of the section, in order: a gate split in two blocks runs both.
export const fencedBlocks = (section) => [...String(section ?? '').matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
export const gateBlock = (text) => { const blocks = fencedBlocks(sectionOf(text, 'Gate')); return blocks.length ? blocks.join('\n') : null; };

// The words of the card's own text —its specs and the verbatim requirement L1— that bring risk with them.
// Whole words, with boundaries that hold for accents (`\b` does not); `rol`, `roles` and `role` do not count as the
// attribute name of an HTML `role="…"`.
const L = '[\\p{L}\\d_]';
const AUTH_PAYMENT = `auth(?:entic${L}*|oriz${L}*|n|z)?|login|log-in|contrase[nñ]a${L}*|password${L}*|token${L}*|pago${L}*|payment${L}*|sesi[oó]n|sesiones|session${L}*`;
const EDGE = (words) => `(?<![\\p{L}\\d])(${words})(?![\\p{L}\\d])`;
export const RISK_WORDS = new RegExp(EDGE(`${AUTH_PAYMENT}|migraci[oó]n${L}*|migration${L}*|permiso${L}*|permission${L}*|(?:rol|roles|role)(?!\\s*=)`), 'giu');
export const AUTH_OR_PAYMENT = new RegExp(EDGE(AUTH_PAYMENT), 'iu');

// A `token` is risk only beside an auth word (a design token is not); a payment or secret term after a negation
// within four words of the same clause («sin servicios pagos», «no paid», «nada de contraseñas») is not risk.
const TOKEN_WORD = /^token/i;
const GATED = /^(?:token|pago|payment|password|contrase[nñ]a)/i;
const AUTH_CONTEXT = /(?<![\p{L}\d])(?:acceso|access|sesi[oó]n|sesiones|session\p{L}*|jwt|api|bearer|refresh|auth\p{L}*|login|log-in|oauth|credencial\p{L}*|credential\p{L}*|password|contrase[nñ]a\p{L}*)(?![\p{L}\d])/iu;
const NEGATION = /(?<![\p{L}\d])(?:sin|no|ni|nada|without|never|nunca|neither|nor)(?![\p{L}\d])/iu;
export const riskWordsIn = (text) => {
  const src = String(text);
  const out = [];
  for (const m of src.matchAll(RISK_WORDS)) {
    const word = m[0];
    // An assumption that rules a thing out («ASM-09 · no authentication») brings no risk; the requirement's own
    // negated auth words («sin sesión iniciada ve…») still describe an auth feature, so only ASM lines are spared.
    const line = src.slice(src.lastIndexOf('\n', m.index) + 1, m.index);
    if (GATED.test(word) || /-ASM-\d+/.test(line)) {
      const before = src.slice(0, m.index).split(/[.;:!?\n]/).pop().split(/\s+/).filter(Boolean).slice(-4).join(' ');
      if (NEGATION.test(before)) continue;
    }
    if (TOKEN_WORD.test(word)) {
      const near = (s) => s.split(/\s+/).filter(Boolean);
      const before = near(src.slice(0, m.index).split(/[.;\n]/).pop()).slice(-6).join(' ');
      const after = near(src.slice(m.index + word.length).split(/[.;\n]/)[0]).slice(0, 6).join(' ');
      if (!AUTH_CONTEXT.test(`${before} ${after}`)) continue;
    }
    out.push(word);
  }
  return out;
};

// `L1 · <verbatim requirement>` of `## Log`, the last section: everything after its heading, so a `## ` inside the
// verbatim text does not cut it. The lines that continue L1 are part of it, up to the next `L<n> ·`.
export const requirementOf = (text) => {
  const log = String(text).split(/^## Log\b.*$/m)[1] ?? '';
  const start = log.search(/^\s*(?:[-*]\s*)?L1\b/m);
  if (start < 0) return '';
  return log.slice(start).split(/^\s*(?:[-*]\s*)?L(?!1\b)\d+\b/m)[0];
};

// The spec tags a test text carries for `id`: `@<ID>-S<n>` not followed by a digit.
export const specTagsIn = (id, text) => [...String(text).matchAll(new RegExp(`@${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(S\\d+)(?!\\d)`, 'g'))].map((m) => m[1]);

// `specs/GST-208-customer-search` → `GST-208`: the ID is the `card:` line of its card.md, else the H1 of card.md,
// else the start of the folder name, with an alphanumeric suffix glued to the number (`MC-2b-edit` → `MC-2b`).
const ID_SHAPE = /^[A-Z][A-Z0-9]*-\d+[A-Za-z0-9]*$/;
export const cardIdOf = (cardDir) => {
  const folder = String(cardDir).split(/[\\/]/).filter(Boolean).pop() ?? '';
  const text = readCard(cardDir);
  if (text) {
    const header = text.match(/^card:\s*(\S+)/m)?.[1] ?? text.match(/^#\s+(\S+)/m)?.[1];
    if (header && ID_SHAPE.test(header) && folder.startsWith(header)) return header;
  }
  return folder.match(/^[A-Z][A-Z0-9]*-\d+[A-Za-z0-9]*/)?.[0] ?? null;
};

// The classification `kit risk` froze, or null when the card has none yet.
// What the diff raised (`escalated`, written by `kit risk --diff`) is what counts: review and lenses come out already raised.
export const riskOf = (cardDir) => {
  try {
    const frozen = JSON.parse(readFileSync(join(cardDir, 'risk.json'), 'utf8'));
    return frozen.escalated ? { ...frozen, review: frozen.escalated.review, lenses: frozen.escalated.lenses } : frozen;
  } catch { return null; }
};

// The text a file would have after an Edit or a Write call.
export const applyEdit = (current, input = {}) => {
  if (typeof input.content === 'string') return input.content;
  const { old_string: from = '', new_string: to = '' } = input;
  return input.replace_all ? current.replaceAll(from, to) : current.replace(from, to);
};

// What `## Log` holds, from its heading to the end of the file (the last section).
export const logOf = (text) => String(text).split(/^## Log\b.*$/m)[1] ?? '';

// What the card waives on purpose: the Log lines `declared · <kind> · <target> · <why>`, as a Map from the target (a file,
// a rule id, a test file; with `/`) to the why. Every check that can be waived reads its kind here; the close lists them.
// The target may be a glob (`src/**/seed-*.ts`) or a comma list (`a.ts, b.ts`): the Map key is the whole target text, one
// declaration being one entry; `declaredMatch` asks whether a file falls under any key.
export const declaredIn = (text, kind) => {
  const line = new RegExp(`declared\\s*·\\s*${kind}\\s*·\\s*\`?([^·:\`]+?)\`?\\s*·\\s*(.+?)\\s*$`);
  return new Map(logOf(text).split('\n').map((l) => l.match(line)).filter(Boolean).map((m) => [m[1].trim().replaceAll('\\', '/'), m[2]]));
};

// `src/**/seed-*.ts`: `*` stays inside a folder, `**` crosses folders, `?` is one character.
export const globRegExp = (glob) => new RegExp(`^${String(glob).replaceAll('\\', '/').replace(/^\.\//, '').replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\*\*\//g, '\u0000').replace(/\*\*/g, '\u0001').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replaceAll('\u0000', '(?:.*/)?').replaceAll('\u0001', '.*')}$`);
export const targetsOf = (key) => String(key).split(',').map((t) => t.trim()).filter(Boolean);
export const declaredMatch = (declared, file) => [...declared.keys()].some((key) => targetsOf(key).some((t) => t === file || (/[*?]/.test(t) && globRegExp(t).test(file))));
// A Log with git conflict markers, as the two branches that appended to it left it. `ours` and `theirs` are the lines of each side.
const NUMBER = /^\s*[-*]\s*L\d+\s*·\s*/;
const bodyOf = (line) => line.replace(NUMBER, '').trim();
const dateOf = (line) => bodyOf(line).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
const segmentsOf = (text) => {
  const out = [];
  let plain = [];
  let hunk = null;
  for (const line of String(text).split('\n')) {
    if (!hunk && /^<<<<<<< /.test(line)) { out.push({ plain }); plain = []; hunk = { ours: [], theirs: [], side: 'ours' }; continue; }
    if (hunk && /^\|\|\|\|\|\|\| /.test(line)) { hunk.side = 'base'; continue; }
    if (hunk && /^=======\s*$/.test(line)) { hunk.side = 'theirs'; continue; }
    if (hunk && /^>>>>>>> /.test(line)) { out.push(hunk); hunk = null; continue; }
    if (hunk) { if (hunk.side !== 'base') hunk[hunk.side].push(line); } else plain.push(line);
  }
  out.push({ plain });
  return out;
};
export const hasLogConflict = (text) => /^<<<<<<< /m.test(logOf(text));

// Resolves the conflicts of the `## Log`: both sides stay, in date order; only the incoming lines (`theirs`) are renumbered,
// after the highest number, and they keep their date. A line both sides wrote is kept once. Returns { text } or { error }.
export const mergeLogConflicts = (text) => {
  const segs = segmentsOf(text);
  let seenLog = false;
  for (const s of segs) {
    if (s.plain) { if (/^## Log\b/m.test(s.plain.join('\n'))) seenLog = true; } else if (!seenLog) return { error: 'a conflict outside `## Log`: resolve it by hand, this only merges the Log' };
  }
  const mine = segs.flatMap((s) => s.plain ?? s.ours);
  const ours = new Set(mine.map(bodyOf));
  let n = Math.max(0, ...mine.flatMap((l) => l.match(/^\s*[-*]\s*L(\d+)\b/)?.slice(1) ?? []).map(Number));
  const merged = segs.flatMap((s) => {
    if (s.plain) return s.plain;
    const incoming = s.theirs.filter((l) => l.trim() && !ours.has(bodyOf(l))).map((l) => `- L${++n} · ${bodyOf(l)}`);
    return [...s.ours.filter((l) => l.trim()), ...incoming].map((line, i) => ({ line, i })).sort((a, b) => dateOf(a.line).localeCompare(dateOf(b.line)) || a.i - b.i).map((x) => x.line);
  });
  return { text: merged.join('\n') };
};

// Why a write to card.md is not allowed, or null: L1 never changes and `## Log` only grows at its end. A Log in conflict may be
// resolved by a write that keeps every line of both sides (the incoming ones renumbered).
export const logViolation = (current, next) => {
  if (requirementOf(current).trim() && requirementOf(next).trim() !== requirementOf(current).trim()) return 'L1, the requirement as the card gave it, is never edited';
  if (hasLogConflict(current)) {
    const kept = new Set(logOf(next).split('\n').map(bodyOf));
    const lost = segmentsOf(logOf(current)).flatMap((s) => s.plain ?? [...s.ours, ...s.theirs]).filter((l) => NUMBER.test(l) && !kept.has(bodyOf(l)));
    return lost.length ? `\`## Log\` is in conflict: the resolution keeps every line of both sides, and ${lost.length} ${lost.length === 1 ? 'is' : 'are'} missing (${lost[0].trim().slice(0, 60)})` : null;
  }
  const before = logOf(current).trimEnd();
  if (before.trim() && !logOf(next).startsWith(before)) return '`## Log` only grows: a line written there is not changed or removed';
  return null;
};

// The findings of judge.md: `- ACT-01 · H · <what fails> · <path:line> · open` and, once fixed, `… · closed · <output of
// the command or the test>` or `… · declared · <why it is not fixed>`.
export const actsOf = (text) => String(text).split('\n').flatMap((line) => {
  const m = line.match(/^\s*(?:[-*]\s*)?(ACT-\d+)\b(.*)$/);
  if (!m) return [];
  const parts = m[2].split('·').map((p) => p.trim()).filter(Boolean);
  const at = parts.findIndex((p) => /^(open|closed|declared)\b/i.test(p));
  const state = at < 0 ? 'open' : parts[at].toLowerCase().match(/^\w+/)[0];
  const evidence = at < 0 ? '' : [parts[at].replace(/^\w+\s*/, ''), ...parts.slice(at + 1)].join(' · ').trim();
  return [{ id: m[1], severity: parts.find((p) => /^[HML]$/.test(p)) ?? '', state, evidence, plan: parts.some((p) => /^plan$/i.test(p)), line: line.trim() }];
});

// What a plan ACT closed in the card points at: an `ASM-NN` of the card, a task `T<n>` or a Gate line (by its name and
// colon, `vs-main:`, when `doc` has it in `## Gate`).
const PLAN_EVIDENCE = /\b(?:[A-Z][A-Z0-9]*-\d+-)?ASM-\d+\b|\bT\d+\b|\bprobe\b|\battacks:|\bmigrate-upgrade\b/;
const gateNames = (doc) => [...String(gateBlock(String(doc ?? '')) ?? '').matchAll(/^\s*([a-z][\w-]*)\s*:/gim)].map((m) => m[1].toLowerCase());
const citesGate = (evidence, doc) => gateNames(doc).some((n) => new RegExp(`(?:^|[^\\w-])${n.replace(/[-]/g, '\\-')}:`, 'i').test(evidence));

// Why an ACT still holds the close, or null. A code ACT closed carries the output of its command or test; a plan ACT closed
// carries where the card now answers it (`doc` is card.md: an `ASM-NN` it cites must be there).
export const actHold = (a, doc = null) => {
  if (a.state === 'open') return 'open';
  if (!a.evidence) return `${a.state} with no ${a.state === 'closed' ? 'output' : 'reason'}`;
  if (a.plan && a.state === 'closed') {
    if (!PLAN_EVIDENCE.test(a.evidence) && !citesGate(a.evidence, doc)) return 'a plan ACT closed in the card cites the `ASM-NN`, the task `T<n>` or the Gate line that answers it';
    const missingAsm = doc === null ? [] : (a.evidence.match(/\b(?:[A-Z][A-Z0-9]*-\d+-)?ASM-\d+\b/g) ?? []).filter((x) => !String(doc).includes(x));
    if (missingAsm.length) return `${missingAsm.join(', ')} is not in card.md`;
  }
  return null;
};

// The ACT that still hold the close: open, or `closed`/`declared` without its output or reason.
export const actsHolding = (text, doc = null) => actsOf(text).filter((a) => actHold(a, doc));

// The line `kit install --update --card-open` leaves in the card's `## Log`.
export const nextLogNumber = (text) => Math.max(0, ...[...String(text).matchAll(/^\s*[-*]\s*L(\d+)\b/gm)].map((m) => Number(m[1]))) + 1;
export const kitLogLine = (text, from, to, reason) => `- L${nextLogNumber(text)} · ${new Date().toISOString().slice(0, 10)} · kit updated ${from} → ${to} · ${reason}\n`;
