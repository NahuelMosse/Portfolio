// The browser side of `kit app probe`: drives the shared app (`.validation/app.json`) through a list of simple
// steps at several widths and writes, per step and width, `.validation/probe/w<width>-step<NN>.png` and `.json`.
// Playwright comes from the repo it runs in, or from KIT_PLAYWRIGHT_ROOT; axe from `axe-core` there, or AXE_CORE.
// `kit help judge` prints FLAGS, ACTION_DOC, EXAMPLE_STEPS, DEFAULT_OUT and RECORD_FIELDS from here: what a judge is told
// about the probe is what the code accepts.
// Measured: the reviewing agents each wrote their own script to read the same things from the app —
// the focus, what a status region says, whether the page scrolls sideways, whether a node was really gone, the
// contrast of a button —and each script's setup errors cost more than the judgment.
import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { endsWithLine } from './final-line.mjs';
import { closeBrowser, trackBrowser } from './browser-lock.mjs';
import { wallOf, BotWall, productRefOf } from './bot-wall.mjs';
import { cardOf, capturesDirOf } from './kit-context.mjs';
import { pageFn } from './page-fn.mjs';
import { wcagRatio } from './design-checks.mjs';

// One entry per flag: how it is written, what it does, and whether it may be repeated.
export const FLAGS = [
  { use: '--widths 320,390,1280', note: 'viewports, comma separated: a width in px (200 to 3000, height 900) or `<width>x<height>` (`1440x900,390x844`: the sizes the visual rounds are captured at); the default is 320,390,1280' },
  { use: '--route "METHOD /path=<status>|hold"', note: 'the app\'s backend answers that method and path with the status, or never (`hold`: the request stays pending)', repeat: true },
  { use: '--axe', note: 'axe violations of the page after each step' },
  { use: '--watch <locator>', note: 'count of the locator at t=0 and +500 ms after each step (a node that is really gone is 0 at t=0)', repeat: true },
  { use: '--contrast "<selector>[,<selector>…]"', note: 'per selector and step: text color, effective background, font size and weight, contrast ratio, AA yes or no' },
  { use: '--states', note: 'selectable controls (aria-pressed, aria-checked, aria-selected, checkbox and radio inputs) shown selected, unselected and disabled in light and dark (`prefers-color-scheme`): the selected one needs AA contrast, a visible difference from the other two and a cue that is not color (WCAG 1.4.1); `--contrast` turns it on too' },
  { use: '--enter-skip "<selector>[,<selector>…]"', note: 'css selectors of the controls `enter-each` does not fail for (a control that does not submit on Enter by design)' },
  { use: '--url <app url>', note: 'probe another app than the one of APP_URL or .validation/app.json' },
  { use: '--out <folder>', note: 'write there instead of .validation/probe (relative to the repo or absolute; never the repo, a folder above it, or one with .git or specs)' },
  { use: '--keep <folder>', note: 'copy the 390 px captures (the last step of each route, 8 at most; else the narrowest width) to that folder. Without it, a probe of the card\'s app keeps them in .validation/captures/<card>, prefixed with its --out folder, and kit close shows them in the PR' },
  { use: '--features', note: 'instead of a steps file: the steps come from `docs/features/*.md`: a goto and a wait for `main` per static `routes:` entry, and the page\'s `reach:` (a JSON list of steps in its front-matter) when the route is dynamic or needs login' },
  { use: '--quiet', note: 'print nothing' },
];
export const USAGE = `usage: kit app probe <steps.json> ${FLAGS.map((f) => `[${f.use}]${f.repeat ? '…' : ''}`).join(' ')}`;

// One action per step; `value` and `on` go beside it.
export const ACTION_DOC = {
  goto: '{ "goto": "/path" }  navigates; only inside the app',
  fill: '{ "fill": "<locator>", "value": "text" }',
  click: '{ "click": "<locator>" }',
  press: '{ "press": "Enter" }  a key to the page, or to a locator with "on": "<locator>"',
  select: '{ "select": "<locator>", "value": "option" }',
  wait: '{ "wait": 300 }  milliseconds, or { "wait": "<locator>" } until it shows (5 s; "timeout": <ms> beside it waits up to 10 min, for a state that shows late)',
  scroll: '{ "scroll": "<locator>" }  brings the section to the top of the viewport: the capture of that step is that section, never the whole page',
  'enter-each': '{ "enter-each": "<form locator>" }  per field of the form that is not a textarea or a button: replays the steps before this one, focuses it, presses Enter and records whether the form submitted (`enter` in the JSON); one that did not fails the probe unless `--enter-skip` names it',
  'type-markup': '{ "type-markup": "<locator>" }  types `<b data-kit-markup>x</b>` into the field; if any `[data-kit-markup]` element exists afterwards the probe fails: a user text was read as HTML',
};
const ACTIONS = Object.keys(ACTION_DOC);
export const EXAMPLE_STEPS = [
  { goto: '/' },
  { fill: 'input[name=title]', value: 'Buy milk' },
  { select: 'select#status', value: 'done' },
  { press: 'Enter', on: 'input[name=title]' },
  { click: 'role=button[name="Add"]' },
  { wait: 'text=Added' },
  { wait: 300 },
];
export const DEFAULT_OUT = '.validation/probe';
export const RECORD_FIELDS = 'width, height, step, action, url, error, activeElement (tag, id, role, name, aria), announcements (role=status/alert texts), scrollWidth and clientWidth, animations running, axe (null without --axe), watch (per --watch locator: t0, t500), contrast (per --contrast selector; a disabled element is `skipped: disabled` unless it is busy: `aria-busy="true"` or a label ending in «…»), states (with --states or --contrast: per selectable control and theme, the three states\' contrast and the problems found), enter (per `enter-each` step: control, submitted), markup (after a `type-markup`: elements found), statusContrast (always: the alerts, live regions, invalid fields, what their aria-describedby points to and the busy buttons), design (always: font families and sizes in use, and the action controls with no transition or animation), reduced (the last step: the large or continuous movement left with prefers-reduced-motion)';

const STEP_TIMEOUT_MS = 5000;
const WATCH_DELAY_MS = 500;
const SETTLE_MS = 5000;
const WAIT_TIMEOUT_MAX_MS = 600000;

// The steps file, checked before a browser opens: a list of one-action objects, `goto` only inside the app.
export const parseSteps = (list, appUrl) => {
  if (!Array.isArray(list) || !list.length) return { error: 'the steps file is a non-empty JSON list of steps' };
  const origin = new URL(appUrl).origin;
  for (const [i, step] of list.entries()) {
    const n = i + 1;
    const actions = ACTIONS.filter((a) => step && typeof step === 'object' && a in step);
    if (actions.length !== 1) return { error: `step ${n}: unknown action (one of ${ACTIONS.join(', ')} per step)` };
    const value = step[actions[0]];
    if (actions[0] === 'wait' ? !(typeof value === 'number' && value >= 0 || typeof value === 'string' && value) : typeof value !== 'string' || !value)
      return { error: `step ${n}: ${actions[0]} needs ${actions[0] === 'wait' ? 'milliseconds or a locator' : 'a string'}` };
    if ('timeout' in step && !(actions[0] === 'wait' && typeof value === 'string' && Number.isInteger(step.timeout) && step.timeout > 0 && step.timeout <= WAIT_TIMEOUT_MAX_MS))
      return { error: `step ${n}: timeout goes beside a locator wait, in milliseconds from 1 to ${WAIT_TIMEOUT_MAX_MS}` };
    if (actions[0] === 'goto' && new URL(value, appUrl).origin !== origin) return { error: `step ${n}: ${value} is outside the app (${origin})` };
  }
  return { steps: list };
};

// Steps from the feature pages (`docs/features/*.md` front-matter): a `reach:` (JSON list of steps, one line) is the way to the
// page's screen when the route is dynamic or needs login; otherwise each static `routes:` entry is a goto and a wait for main.
// A dynamic route with no `reach:` has no way in: it is returned in `skipped`.
const frontJson = (text, key) => {
  const raw = text.match(new RegExp(`^${key}:[ \\t]*(\\[.*\\])[ \\t]*$`, 'm'))?.[1];
  if (!raw) return null;
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : null; } catch { return null; }
};
export const featureSteps = (pages) => {
  const steps = [];
  const skipped = [];
  for (const { name, text } of pages) {
    const reach = frontJson(text, 'reach');
    if (reach?.length) { steps.push(...reach); continue; }
    for (const r of frontJson(text, 'routes') ?? []) {
      if (typeof r !== 'string') continue;
      if (/\[[^\]]+\]/.test(r)) skipped.push(`${name}: ${r}`);
      else steps.push({ goto: r }, { wait: 'main' });
    }
  }
  return { steps, skipped };
};

// `POST /x=201`: the method, the path and what the app's backend answers; `hold` never answers.
export const parseRoute = (text) => {
  const m = text.match(/^([A-Za-z]+)\s+(\S+?)=(\d{3}|hold)$/);
  return m ? { method: m[1].toUpperCase(), path: m[2], answer: m[3] === 'hold' ? 'hold' : Number(m[3]) } : null;
};

// WCAG 2 contrast of two [r, g, b] colors (0-255), and the AA floor: 4.5:1, or 3:1 for large text
// (24 px, or 18.66 px in bold).
export { wcagRatio as contrastRatio };
export const isLargeText = (fontSize, fontWeight) => fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
const hex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
export const contrastOf = ({ color, background, fontSize, fontWeight }) => {
  const ratio = wcagRatio(color, background);
  const large = isLargeText(fontSize, fontWeight);
  const needed = large ? 3 : 4.5;
  return { color: hex(color), background: hex(background), fontSize, fontWeight, large, ratio: Math.round(ratio * 100) / 100, needed, aa: ratio >= needed };
};
export const contrastLine = (c) => (c.found === false
  ? `  contrast ${c.selector} · not on the page`
  : c.skipped ? `  contrast ${c.selector} · skipped: ${c.skipped}`
  : `  contrast ${c.selector} · ${c.color} on ${c.background}${c.approximate ? ' (a background image is under it: approximate)' : ''} · ${c.fontSize}px/${c.fontWeight}${c.large ? ' large' : ''} · ${c.ratio}:1 · AA ${c.aa ? 'pass' : `fail (needs ${c.needed})`}`);

const playwright = () => {
  for (const root of [process.cwd(), process.env.KIT_PLAYWRIGHT_ROOT].filter(Boolean)) {
    const req = createRequire(join(root, 'package.json'));
    for (const name of ['playwright', '@playwright/test']) {
      try { return req(name); } catch { /* next */ }
    }
  }
  return null;
};
// AXE_CORE, else the project's own axe-core, else the copy that ships with the kit (`vendor/axe-core`).
const VENDORED_AXE = join(import.meta.dirname, 'vendor', 'axe-core', 'axe.min.js');
const axeFile = () => {
  if (process.env.AXE_CORE && existsSync(process.env.AXE_CORE)) return process.env.AXE_CORE;
  for (const root of [process.cwd(), process.env.KIT_PLAYWRIGHT_ROOT].filter(Boolean)) {
    try { return createRequire(join(root, 'package.json')).resolve('axe-core/axe.min.js'); } catch { /* next */ }
  }
  return existsSync(VENDORED_AXE) ? VENDORED_AXE : null;
};

const snapshotPage = pageFn('snapshot-page');

const measureContrast = pageFn('measure-contrast');

const listSelectable = pageFn('list-selectable');

const setSelectState = pageFn('set-select-state');

const selectCues = pageFn('select-cues');

const channelGap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const STATE_NAMES = ['unselected', 'selected', 'disabled'];
const COLOR_GAP = 24;

// Pure: what a control breaks, from its three states `{ m: raw measure of the text, cues }`. Selected needs AA, a visible difference
// from unselected and from disabled, and a difference that is not only color (WCAG 1.4.1).
export const stateProblems = ({ unselected, selected, disabled }) => {
  const problems = [];
  const c = contrastOf(selected.m);
  if (!c.aa) problems.push(`selected text ${c.color} on ${c.background} is ${c.ratio}:1, AA needs ${c.needed}`);
  const colorDiffers = (a, b) => channelGap(a.m.background, b.m.background) >= COLOR_GAP || channelGap(a.m.color, b.m.color) >= COLOR_GAP;
  const cueDiffers = (a, b) => JSON.stringify(a.cues) !== JSON.stringify(b.cues);
  for (const [name, other] of [['unselected', unselected], ['disabled', disabled]]) {
    if (!colorDiffers(selected, other) && !cueDiffers(selected, other)) problems.push(`selected looks the same as ${name}`);
  }
  if (colorDiffers(selected, unselected) && !cueDiffers(selected, unselected)) problems.push('selected differs from unselected by color only (WCAG 1.4.1)');
  return problems;
};

// Runs `fn` with the page's transitions and animations stopped, so a state or theme set by the probe is read at its final
// colors and not halfway through a `transition-colors`; the page is left as settled as it was, with nothing still moving.
export const stillPage = async (page, fn) => {
  const id = `kit-still-${Math.random().toString(36).slice(2)}`;
  await page.evaluate(pageFn('still-on'), id);
  // The style is flushed before the transitions come back: otherwise the last state set and its removal land in one recalc
  // and the page animates from the state measured last.
  try { return await fn(); } finally { await page.evaluate(pageFn('still-off'), id).catch(() => {}); }
};

// Browser step: every selectable control in the current theme, as `{ control, problems }`. A state with no text to measure is not judged.
export const measureStates = (page) => stillPage(page, async () => {
  const out = [];
  for (const { n, label } of await page.evaluate(listSelectable)) {
    const states = {};
    try {
      for (const name of STATE_NAMES) {
        await page.evaluate(setSelectState, [n, name]);
        const [m] = await page.evaluate(measureContrast, [[`[data-kit-selm="${n}"]`], false, true]);
        if (!m?.found || m.skipped) { states.none = true; break; }
        states[name] = { m, cues: await page.evaluate(selectCues, n) };
      }
    } finally { await page.evaluate(setSelectState, [n, 'original']).catch(() => {}); }
    if (states.none) continue;
    out.push({ control: label, states: Object.fromEntries(STATE_NAMES.map((s) => [s, { ...contrastOf(states[s].m), cues: states[s].cues }])), problems: stateProblems(states) });
  }
  return out;
});

const measureDesign = pageFn('measure-design');

const measureReduced = pageFn('measure-reduced');

const MARKUP = '<b data-kit-markup>x</b>';
// The controls of a form that Enter submits from: every field but textareas and buttons.
const ENTER_CONTROLS = 'input:not([type=hidden],[type=submit],[type=button],[type=reset],[type=image],[type=file],[disabled]),select:not([disabled])';

// For each control of the form: the state the step started from is rebuilt (the steps before it run again on a blank page),
// the control is focused, Enter is pressed and a capture-phase `submit` listener says whether the form submitted. The flag
// lives in sessionStorage: a form that navigates away on submit still leaves it.
const enterEach = async (page, step, ctx, appUrl) => {
  const form = () => page.locator(step['enter-each']).first();
  const count = await form().locator(ENTER_CONTROLS).count();
  const skips = ctx.skip;
  const out = [];
  for (let k = 0; k < count; k++) {
    if (k > 0) {
      await page.goto('about:blank');
      for (const before of ctx.steps.slice(0, ctx.i)) await run(page, before, appUrl, { ...ctx, silent: true });
    }
    const control = form().locator(ENTER_CONTROLS).nth(k);
    const label = await control.evaluate(pageFn('control-label'));
    let skipped = false;
    for (const s of skips) skipped ||= await control.evaluate(pageFn('control-matches'), s);
    await page.evaluate(() => sessionStorage.removeItem('kitSubmit'));
    await form().evaluate(pageFn('watch-submit'));
    await control.focus({ timeout: STEP_TIMEOUT_MS });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const submitted = await page.evaluate(() => sessionStorage.getItem('kitSubmit') === '1');
    out.push({ control: label, submitted, ...(skipped ? { skipped: true } : {}) });
  }
  return out;
};

const run = async (page, step, appUrl, ctx) => {
  const loc = (s) => page.locator(s).first();
  if ('enter-each' in step) { if (!ctx.silent) ctx.found.enter = await enterEach(page, step, ctx, appUrl); }
  else if ('type-markup' in step) { await loc(step['type-markup']).fill(MARKUP, { timeout: STEP_TIMEOUT_MS }); ctx.found.typed = true; }
  else if ('goto' in step) {
    const target = new URL(step.goto, appUrl).href;
    const response = await page.goto(target, { waitUntil: 'load', timeout: STEP_TIMEOUT_MS * 3 });
    const why = await wallOf(page, response, target);
    if (why) throw new BotWall(target, why);
    // A local error page is a failed step, not a page to probe.
    if (response && response.status() >= 400) throw new Error(`${target} answered HTTP ${response.status()}`);
    const notProduct = await productRefOf(page, target);
    if (notProduct) throw new BotWall(target, null, notProduct);
  } else if ('fill' in step) await loc(step.fill).fill(step.value ?? '', { timeout: STEP_TIMEOUT_MS });
  else if ('click' in step) await loc(step.click).click({ timeout: STEP_TIMEOUT_MS });
  else if ('press' in step) await (step.on ? loc(step.on).press(step.press, { timeout: STEP_TIMEOUT_MS }) : page.keyboard.press(step.press));
  else if ('select' in step) await loc(step.select).selectOption(step.value ?? '', { timeout: STEP_TIMEOUT_MS });
  else if ('scroll' in step) { await loc(step.scroll).evaluate((el) => el.scrollIntoView({ block: 'start' })); await page.waitForTimeout(400); }
  else if (typeof step.wait === 'number') await page.waitForTimeout(step.wait);
  else await loc(step.wait).waitFor({ timeout: step.timeout ?? STEP_TIMEOUT_MS });
};

// Whether `selector` is on the page the app at `appUrl` serves at `route`, within a few seconds. `kit app pairs` asks it of the
// base: true when it cannot tell (no Playwright), so the pairs go on and the probe reports the missing browser.
export const shownAt = async (appUrl, route, selector) => {
  const pw = playwright();
  if (!pw) return true;
  const browser = trackBrowser(await (pw.chromium ?? pw.default.chromium).launch(), { tool: 'probe' });
  try {
    const page = await browser.newPage();
    await page.goto(new URL(route, appUrl).href, { waitUntil: 'load', timeout: STEP_TIMEOUT_MS * 3 });
    await page.locator(selector).first().waitFor({ state: 'attached', timeout: STEP_TIMEOUT_MS / 2 });
    return true;
  } catch { return false; } finally { await closeBrowser(browser); }
};

// Each node named as the controls are (its classes, its text or its ancestors'), so the gate can find the same element in main's
// version; a node axe reaches through a frame or a shadow root keeps axe's selector.
// axe goes in through `evaluate`, not a script tag: a page whose CSP says `script-src 'self'` refuses the tag (measured: axe could
// not run on a CRM with that header), and the CSP is the app's, not something to turn off for the probe.
const axeOf = async (page, axePath) => {
  if (await page.evaluate(() => typeof window.axe) === 'undefined') await page.evaluate(readFileSync(axePath, 'utf8'));
  return page.evaluate(pageFn('axe-violations'));
};

// The same steps on main's version (`APP_BASE_URL`, kit app up --base), at one viewport: only what the gate compares (axe and
// the controls), in `<name>.base.json`, and main's home in `w<width>-home.base.json`. A step that fails there ends main's run
// at that width: the later steps are compared with everything main showed at that width (the gate's `probeRecords`).
const probeBase = async (browser, { width, height }, { list, baseUrl, routes, axePath, enterSkip, out }) => {
  const parsed = parseSteps(list, baseUrl);
  if (parsed.error) return;
  const context = await browser.newContext({ viewport: { width, height } });
  try {
    const page = await context.newPage();
    for (const r of routes) {
      await page.route(`**${r.path}`, (route) => {
        if (route.request().method() !== r.method) return route.continue();
        if (r.answer === 'hold') return undefined;
        return route.fulfill({ status: r.answer, contentType: 'application/json', body: '{}' });
      });
    }
    for (const [i, step] of parsed.steps.entries()) {
      const name = `w${width}${height === 900 ? '' : `x${height}`}-step${String(i + 1).padStart(2, '0')}`;
      const record = { error: null };
      try {
        await run(page, step, baseUrl, { steps: parsed.steps, i, skip: enterSkip, found: {} });
        record.axe = axePath ? { violations: await axeOf(page, axePath) } : null;
        record.design = await page.evaluate(measureDesign);
      } catch (e) { record.error = String(e.message).split('\n')[0]; }
      writeFileSync(join(out, `${name}.base.json`), JSON.stringify(record, null, 1));
      if (record.error) break;
    }
    // Main's home: what every page shares (header, footer) is measured even when the card's steps reach a page main lacks.
    const home = { error: null };
    try {
      await page.goto(new URL('/', baseUrl).href, { waitUntil: 'load', timeout: 45000 });
      home.axe = axePath ? { violations: await axeOf(page, axePath) } : null;
      home.design = await page.evaluate(measureDesign);
    } catch (e) { home.error = String(e.message).split('\n')[0]; }
    writeFileSync(join(out, `w${width}${height === 900 ? '' : `x${height}`}-home.base.json`), JSON.stringify(home, null, 1));
  } finally { await context.close(); }
};

export const probe = async (argv, root = process.cwd()) => {
  const args = [...argv];
  const take = (name) => { const found = []; for (let i = args.indexOf(name); i >= 0; i = args.indexOf(name)) found.push(args.splice(i, 2)[1]); return found; };
  const axe = args.includes('--axe');
  if (axe) args.splice(args.indexOf('--axe'), 1);
  const viewports = (take('--widths')[0] ?? '320,390,1280').split(',').map((v) => { const [w, h = '900'] = v.trim().split('x'); return { width: Number(w), height: Number(h) }; });
  const routeTexts = take('--route');
  const watches = take('--watch');
  const contrastFlags = take('--contrast');
  const contrasts = contrastFlags.flatMap((v) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  // `--url` probes another app than the shared one and `--out` writes elsewhere: `kit app pairs` takes the base this way.
  const enterSkip = take('--enter-skip').flatMap((v) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  const [urlFlag] = take('--url');
  const [outFlag] = take('--out');
  const [keepFlag] = take('--keep');
  const features = args.includes('--features');
  if (features) args.splice(args.indexOf('--features'), 1);
  const statesFlag = args.includes('--states');
  if (statesFlag) args.splice(args.indexOf('--states'), 1);
  const states = statesFlag || contrastFlags.length > 0;
  const quiet = args.includes('--quiet');
  if (quiet) args.splice(args.indexOf('--quiet'), 1);
  const log = (...a) => { if (!quiet) console.log(...a); };
  const [stepsPath, ...extra] = args;
  if (features ? stepsPath || extra.length : !stepsPath || extra.length || viewports.some(({ width, height }) => !(width >= 200 && width <= 3000 && height >= 200 && height <= 3000)) || [...routeTexts, ...watches].some((v) => !v) || keepFlag === ''
    || contrastFlags.length && !contrasts.length) {
    console.error(USAGE);
    return 2;
  }
  const routes = routeTexts.map(parseRoute);
  if (routes.includes(null)) { console.error(`${USAGE}\n--route is METHOD /path=<status>|hold`); return 2; }

  let appUrl = urlFlag ?? process.env.APP_URL;
  if (!appUrl) try { appUrl = JSON.parse(readFileSync(join(root, '.validation', 'app.json'), 'utf8')).url; } catch { /* no state */ }
  if (!appUrl) { console.error('No app: `.claude/kit app up` writes .validation/app.json first.'); return 1; }
  // Main's version runs beside the card's when verify started it; a probe of another app (`--url`) has none.
  const baseUrl = urlFlag ? null : process.env.APP_BASE_URL || null;
  let list;
  if (features) {
    const dir = join(root, 'docs', 'features');
    const pages = existsSync(dir) ? readdirSync(dir).filter((f) => /\.md$/.test(f)).sort().map((f) => ({ name: f, text: readFileSync(join(dir, f), 'utf8') })) : [];
    const built = featureSteps(pages);
    for (const s of built.skipped) log(`--features: no \`reach:\` for the dynamic route ${s}, not probed`);
    if (!built.steps.length) { console.error('--features: no feature page in docs/features/ has a static `routes:` entry or a `reach:`'); return 2; }
    list = built.steps;
  } else try { list = JSON.parse(readFileSync(join(root, stepsPath), 'utf8')); } catch (e) { console.error(`${stepsPath}: ${e.message}`); return 2; }
  const parsed = parseSteps(list, appUrl);
  if (parsed.error) { console.error(parsed.error); return 2; }

  const out = resolve(root, outFlag ?? DEFAULT_OUT);
  // `--out` is emptied before writing: the repo root, a folder above it or one holding `.git` or `specs` is never a probe folder.
  const rel = relative(out, resolve(root));
  if (rel === '' || !rel.startsWith('..') && !isAbsolute(rel) || existsSync(join(out, '.git')) || existsSync(join(out, 'specs'))) {
    console.error(`--out ${out} is the repo, a folder above it or one with .git or specs: it is emptied before writing; pick a folder of its own`);
    return 2;
  }
  const pw = playwright();
  if (!pw) { console.error('could not run: Playwright is not installed here nor at KIT_PLAYWRIGHT_ROOT'); return 2; }
  const axePath = axe ? axeFile() : null;
  if (axe && !axePath) { console.error('could not run --axe: axe-core is not installed here nor at KIT_PLAYWRIGHT_ROOT, and AXE_CORE does not name an axe.min.js'); return 2; }
  // The default folder holds the `--out .validation/probe/<state>` folders of the other probe lines: it loses its own files only.
  const empty = () => {
    if (outFlag !== undefined) return rmSync(out, { recursive: true, force: true });
    if (existsSync(out)) for (const f of readdirSync(out, { withFileTypes: true })) if (!f.isDirectory()) rmSync(join(out, f.name), { force: true });
  };
  empty();
  mkdirSync(out, { recursive: true });
  const browser = trackBrowser(await (pw.chromium ?? pw.default.chromium).launch(), { root, tool: 'probe' });
  let failed = false;
  let wall = null;
  // The last capture of each route at 390 × 900, else at the narrowest width probed: what the PR shows.
  const lastShotOf = new Map();
  const narrowestOf = new Map();
  const narrowest = Math.min(...viewports.map((v) => v.width));
  try {
    for (const { width, height } of viewports) {
      if (wall) break;
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      // The page's open fetch and xhr requests, by identity; one the probe holds (`--route … hold`) never ends and is not waited for.
      const pending = new Set();
      const held = new WeakSet();
      page.on('request', (q) => { if (['fetch', 'xhr'].includes(q.resourceType())) pending.add(q); });
      page.on('requestfinished', (q) => pending.delete(q));
      page.on('requestfailed', (q) => pending.delete(q));
      for (const r of routes) {
        await page.route(`**${r.path}`, (route) => {
          if (route.request().method() !== r.method) return route.continue();
          if (r.answer === 'hold') { held.add(route.request()); return undefined; }
          return route.fulfill({ status: r.answer, contentType: 'application/json', body: '{}' });
        });
      }
      const found = {};
      let markupHit = 0;
      for (const [i, step] of parsed.steps.entries()) {
        const name = `w${width}${height === 900 ? '' : `x${height}`}-step${String(i + 1).padStart(2, '0')}`;
        let error = null;
        delete found.enter;
        try { await run(page, step, appUrl, { steps: parsed.steps, i, skip: enterSkip, found }); } catch (e) { error = `${JSON.stringify(step)}: ${String(e.message).split('\n')[0]}`; if (e.botWall) wall = e.message; }
        const record = { width, height, step: i + 1, action: step, url: page.url(), error };
        if (found.enter) {
          record.enter = found.enter;
          const stuck = found.enter.filter((c) => !c.submitted && !c.skipped).map((c) => c.control);
          if (stuck.length) { failed = true; log(`${name} enter-each · Enter did not submit from: ${stuck.join(', ')}`); }
        }
        if (found.typed) {
          const n = await page.locator('[data-kit-markup]').count().catch(() => 0);
          record.markup = { found: n };
          if (n) markupHit = n;
        }
        try {
          const t0 = {};
          for (const w of watches) t0[w] = await page.locator(w).count();
          // The record is of the page at rest: its requests answered (at most SETTLE_MS) and the finite animations they start
          // ended, so a spinner fading out or a list still loading is not read as the state. A loading state is probed with
          // `--route … hold`, which holds its request deterministically.
          for (let t = 0; t < SETTLE_MS && [...pending].some((q) => !held.has(q)); t += 50) await page.waitForTimeout(50);
          await page.waitForTimeout(100);
          await page.evaluate(pageFn('settle-animations'));
          Object.assign(record, await page.evaluate(snapshotPage));
          const measures = (await page.evaluate(measureContrast, [contrasts, true])).map((c) => (c.skipped ? c : c.found ? { selector: c.selector, ...contrastOf(c), approximate: c.approximate, auto: c.auto } : c));
          if (contrasts.length) record.contrast = measures.filter((c) => !c.auto);
          record.statusContrast = measures.filter((c) => c.auto);
          if (states) {
            record.states = [];
            // The themes switch with the transitions stopped: axe, after, reads the page settled, as on main's version.
            await stillPage(page, async () => {
              for (const theme of ['light', 'dark']) {
                await page.emulateMedia({ colorScheme: theme });
                for (const s of await measureStates(page)) record.states.push({ theme, ...s });
              }
              await page.emulateMedia({ colorScheme: null });
            });
          }
          if (axePath) {
            record.axe = { violations: await axeOf(page, axePath) };
          } else record.axe = null;
          record.design = await page.evaluate(measureDesign);
          await page.screenshot({ path: join(out, `${name}.png`) });
          if (width === 390 && height === 900) lastShotOf.set(new URL(page.url()).pathname, name);
          if (width === narrowest) narrowestOf.set(new URL(page.url()).pathname, name);
          record.watch = {};
          if (watches.length) await page.waitForTimeout(WATCH_DELAY_MS);
          for (const w of watches) record.watch[w] = { t0: t0[w], t500: await page.locator(w).count() };
          if (i === parsed.steps.length - 1) {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            record.reduced = await page.evaluate(measureReduced);
          }
        } catch (e) { record.error ??= String(e.message).split('\n')[0]; }
        writeFileSync(join(out, `${name}.json`), JSON.stringify(record, null, 1));
        log(`${name} ${Object.keys(step)[0]} · focus ${record.activeElement ? `${record.activeElement.tag}${record.activeElement.id ? `#${record.activeElement.id}` : ''}` : 'none'} · announcements ${record.announcements?.length ?? 0} · scroll ${record.scrollWidth}/${record.clientWidth} · animations ${record.animations?.length ?? 0}${record.axe ? ` · axe ${record.axe.violations.length}` : ''}${error ? ` · ERROR ${error}` : ''}`);
        for (const c of [...(record.contrast ?? []), ...(record.statusContrast ?? [])]) log(contrastLine(c));
        // The gate judges the states (`states` in screenChecks), where a control main already shows that way can be declared.
        for (const s of record.states ?? []) {
          if (!s.problems.length) continue;
          log(`${name} states ${s.theme} ${s.control} · ${s.problems.join('; ')}`);
        }
        if (error || record.error) { failed = true; break; }
      }
      if (markupHit) { failed = true; log(`w${width} type-markup · un texto del usuario se interpretó como HTML (${markupHit} [data-kit-markup])`); }
      await context.close();
      if (baseUrl) await probeBase(browser, { width, height }, { list, baseUrl, routes, axePath, enterSkip, out }).catch((e) => log(`w${width} main's version: ${String(e.message).split('\n')[0]}`));
    }
  } finally {
    await closeBrowser(browser, undefined, { root });
  }
  if (wall) { empty(); console.error(wall); return 2; }
  // A probe of the card's own app keeps its captures for the PR even without --keep, in .validation/captures/<card> (outside the
  // repo's tree: kit close publishes them in refs/captures/<card>), each prefixed with its --out folder so two probes coexist.
  const card = keepFlag || urlFlag ? null : cardOf(root);
  const keep = keepFlag ? resolve(root, keepFlag) : card ? capturesDirOf(root, card) : null;
  if (keep) {
    const prefix = keepFlag ? '' : `${basename(out)}-`;
    mkdirSync(keep, { recursive: true });
    for (const f of readdirSync(keep)) if (/\.png$/i.test(f) && f.startsWith(prefix)) rmSync(join(keep, f));
    const names = [...(lastShotOf.size ? lastShotOf : narrowestOf).values()].slice(0, 8);
    for (const n of names) copyFileSync(join(out, `${n}.png`), join(keep, `${prefix}${n}.png`));
    log(names.length ? `${names.length} captures kept in ${keep}${keepFlag ? '' : ': kit close shows them in the PR'}` : 'no capture to keep');
  }
  log(`probe written to ${out}`);
  return failed ? 1 : 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  endsWithLine('probe');
  process.exit(await probe(process.argv.slice(2)));
}
