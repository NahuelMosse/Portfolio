// page-fn.mjs: loads the code the kit's tools run inside a browser page from `tools/page/<name>.js`.
// Shape of every file there: one function expression (arrow or `function`, optionally async) after its comments, with no
// imports and no reference to anything outside it: whatever it needs comes in as its single argument. That one shape is what
// Playwright's `evaluate` takes (as the source string or as the function this module builds) and what a raw CDP client takes
// (`Runtime.evaluate` of the source, or `Runtime.callFunctionOn` with the source as `functionDeclaration`).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'page');
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const sources = new Map();
const functions = new Map();

// The source text of `page/<name>.js`, read once.
export const pageSource = (name) => {
  if (typeof name !== 'string' || !NAME.test(name)) throw new Error(`page function name is not kebab-case: ${String(name)}`);
  if (!sources.has(name)) sources.set(name, readFileSync(join(DIR, `${name}.js`), 'utf8'));
  return sources.get(name);
};

// The same source as a function: `page.evaluate(pageFn('x'), arg)` and `context.addInitScript(pageFn('x'))` serialize it back to
// its text, so the browser receives what the file holds.
export const pageFn = (name) => {
  if (!functions.has(name)) functions.set(name, new Function(`return (${pageSource(name)}\n);`)());
  return functions.get(name);
};
