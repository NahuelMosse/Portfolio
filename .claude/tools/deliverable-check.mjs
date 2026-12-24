#!/usr/bin/env node
// The check before handing over a deliverable (design, plan, report): it fails while the text hedges on something that
// could have been checked, and while it departs from an acceptance criterion without the literal variant beside it.
// Measured: a design went out with «supuesto», «no verifiqué» and «no ubicado» on things a grep, a local query or an
// API call settled, and with three departures from the card's criteria and no literal option to choose from.
//
// Two rules (hedge words in English and Spanish: the team's documents speak either):
// 1. A hedge line («assumed», «not verified», «supuesto», «no verifiqué»…) passes only with one of the two open marks
//    near it: `[NEEDS CLARIFICATION: … · decide: …]` (a business decision) or `[NO ACCESS: … · confirms: …]` (the
//    source exists and cannot be read from here: qa/prod, a third party).
//    Lines that carry an `ASM-`/`AMB-` id are the card's own readings and pass.
// 2. Every criterion the text departs from (`CA<n>`/`AC<n>` on a line that says it departs, diverges, contradicts…)
//    needs a heading or table row naming the same criterion and «literal» / «al pie de la letra» / «as written».
//
// Usage: node .claude/tools/deliverable-check.mjs <file> [<file>…]   exit 0 clean · exit 2 with the lines to fix.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Word edges by letter, not by \b: in JavaScript \b does not see «é» as a letter, and «verifiqué» would never match.
const W = (body) => new RegExp(`(?<![\\p{L}\\d])(?:${body})(?![\\p{L}\\d])`, 'iu');
export const HEDGE = W('supuestos?|asum(?:o|í|imos|ido)|no\\s+(?:lo\\s+|la\\s+|se\\s+)?verifiqu[eé]|sin\\s+verificar|no\\s+verificad[oa]s?|no\\s+(?:se\\s+)?(?:pudo\\s+)?ubica(?:r|do|da)|no\\s+ubiqu[eé]|no\\s+(?:lo\\s+|la\\s+)?encontr[eé]|probablemente|presumiblemente|assum(?:e|ed|ption)s?|not\\s+verified|unverified|could\\s+not\\s+(?:find|locate|check)|did\\s+not\\s+(?:check|verify)');
export const OPEN = /\[(?:NEEDS CLARIFICATION|NO ACCESS)\b[^\]]*\]/i;
const READING = /\b[A-Z][A-Z0-9-]*-(?:ASM|AMB)-\d+/;
export const DEPARTS = W('se\\s+aparta|apart(?:a|arse|amiento)|diverge|divergencia|contradice|choca|en\\s+(?:vez|lugar)\\s+de\\s+lo\\s+que|(?:hay\\s+que\\s+)?corregir\\s+el\\s+texto|no\\s+se\\s+cumple\\s+tal\\s+cual|departs?\\s+from|departures?|deviat\\w*|instead\\s+of\\s+what');
const LITERAL = W('al\\s+pie\\s+de\\s+la\\s+letra|literal|as\\s+written');
const CRITERION = /(?<![\p{L}\d])(?:CA|AC)\s?(\d+)(?![\p{L}\d])/gu;
const HEADING = /^#{1,6}\s/;
const levelOf = (line) => /^(#{1,6})\s/.exec(line)?.[1].length ?? 0;

// HTML headings become markdown headings; the rest of the markup goes.
const toLines = (text) => text.replace(/<h([1-6])[^>]*>/gi, (_, n) => `\n${'#'.repeat(Number(n))} `)
  .replace(/<\/h[1-6]>/gi, '\n').replace(/<[^>]+>/g, ' ').split(/\r?\n/);

// The lines of the section a heading opens: up to the next heading of the same level or higher.
const sectionEnd = (lines, start) => {
  const level = levelOf(lines[start]);
  const next = lines.findIndex((l, j) => j > start && levelOf(l) > 0 && levelOf(l) <= level);
  return next === -1 ? lines.length : next;
};

// The headings above each line, nearest last.
const headingsOf = (lines) => {
  const stack = [];
  return lines.map((line, i) => {
    const level = levelOf(line);
    if (level) {
      while (stack.length && levelOf(lines[stack.at(-1)]) >= level) stack.pop();
      stack.push(i);
    }
    return [...stack];
  });
};

export const check = (text) => {
  const lines = toLines(String(text ?? ''));
  const above = headingsOf(lines);
  const problems = [];
  let fence = false;
  let paraStart = 0;
  lines.forEach((line, i) => {
    if (/^\s*(?:```|~~~)/.test(line)) { fence = !fence; return; }
    if (!line.trim() || HEADING.test(line)) { paraStart = i + 1; return; }
    // Quoted text —UI copy, a message, a citation, code— is not the author hedging.
    const own = line.replace(/«[^»]*»|“[^”]*”|"[^"]*"|`[^`]*`/g, ' ');
    if (fence || !HEDGE.test(own) || READING.test(own)) return;
    // A hedge passes when its paragraph, the line after it or one of its headings carries an open mark.
    const near = [...lines.slice(paraStart, i + 2), ...above[i].map((h) => lines[h])].join('\n');
    if (!OPEN.test(near)) problems.push({ line: i + 1, kind: 'hedge', text: line.trim().slice(0, 160) });
  });
  // A section whose heading names a criterion and whose body says «literal» is the literal variant of it; a departure
  // written inside such a section is the comparison itself, not a new departure.
  const literal = new Set();
  const compared = new Set();
  lines.forEach((line, i) => {
    if (!HEADING.test(line)) return;
    const named = [...line.matchAll(CRITERION)].map((m) => m[1]);
    const end = sectionEnd(lines, i);
    if (!named.length || !LITERAL.test(lines.slice(i, end).join('\n'))) return;
    named.forEach((n) => literal.add(n));
    for (let j = i; j < end; j += 1) compared.add(j);
  });
  lines.forEach((line) => {
    if (/^\s*\|/.test(line) && LITERAL.test(line)) [...line.matchAll(CRITERION)].forEach((m) => literal.add(m[1]));
  });
  const departed = new Set();
  lines.forEach((line, i) => {
    if (compared.has(i) || !DEPARTS.test(line)) return;
    [...line.matchAll(CRITERION)].forEach((m) => departed.add(m[1]));
  });
  for (const n of [...departed].sort((a, b) => a - b)) {
    if (!literal.has(n)) problems.push({ line: 0, kind: 'literal', text: `criterion ${n} is departed from and has no literal variant beside it` });
  }
  return problems;
};

export const report = (file, problems) => problems.map((p) => (p.kind === 'hedge'
  ? `${file}:${p.line} · open fact that can be checked: «${p.text}»`
  : `${file} · ${p.text}`)).join('\n');

export const ADVICE = 'Check each one (code, git, a local base, the local API, tests) and write the result as a fact. Only a business decision,\n' +
  '`[NEEDS CLARIFICATION: … · decide: …]`, and what this session cannot read, `[NO ACCESS: … · confirms: …]`, stay open.\n' +
  'A departure from an acceptance criterion carries its literal variant beside it (mockup, cost, risks, what it breaks).\n';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv.slice(2).map((f) => report(f, check(readFileSync(f, 'utf8')))).filter(Boolean);
  if (out.length) {
    process.stderr.write(`${out.join('\n')}\n\n${ADVICE}`);
    process.exit(2);
  }
}
