# Card sections of the visual lens

Read only when the card's lens is `visual`: these sections go into `card.md` beside those of `templates/card.md`.

## Look

Only with the lens `visual`, 15 lines or fewer; kit risk refuses the plan without the four keys. `ref:` is the approved mock, else the design the card brings saved in `specs/<card>/ref/`, or a URL; if none, it comes from the repo's design system or `.claude/reference/design-refs.md` (profile web; a product of that level, never «the simplest») and is declared as an `ASM`. One reference of the same field gives the structure; one or two lateral ones from other fields (`### Lateral` of that gallery) give the trait of excellence. A product screen declares `ref-kind: product`: its references are real product UI (`reference/design-refs.md`), the capture refuses a login or marketing page, `design-round --kind` measures it with the `product:` rows, and `brand-chrome: glass, gradient` lists the surfaces the brand asks for. A landing also declares `ref-genre: <genre>` and its `ref:` is of that genre. An optional `intent: collage|statement|grid|pinned-media` says what a section family is on purpose; the focal, competing, axes and elements measures of `design-round` are then reported, never flagged (`reference/composition.md`). An optional `generator: <name>` names the image or video API or external CLI the card may spend on; session tools and local models need no line (`design-taste-frontend` `references/generation.md`). `tokens:` states mood and genre, spacing and easing; fonts and palette come from the brand: a business with no brand gets one in the card's first commit (`## Brand`, an `ASM`; owned colour, voice, device and wordmark, `reference/brand.md`), never the genre's cliché. A selected state (chip, toggle, tab) names its contrast in both themes, against the unselected and disabled ones; `kit app probe --states` turns each on and measures it. `copy:` is the concrete number of the offer and who speaks (`reference/copy.md`). A card that only takes something off a screen writes `remove-only: <what goes>` instead of the four keys: no `ref:` or design rounds, the states and accessibility lines still run on what remains, and the gate fails if its presentation files gain more lines than they lose. A card whose requirement asks for a screen and names no look, reference, brand, design or landing writes `plain: <why>` instead: the screen takes the repo's styles (plain semantic HTML if none), with no `ref:`, designer, design rounds, brand sheet, design line, component set or critique; the states and accessibility lines still run.

- ref: specs/GST-208/ref/search.png · https://linear.app/issues
- behavior: load · the rows enter in a 60 ms stagger, once
- behavior: cursor · a row lifts 2 px on hover; the buttons answer to press and focus
- behavior: view · the table enters once, on first sight
- behavior: loading, empty · skeleton with the shape of a row; the empty state offers the action
- tokens: mood warm, artisanal · genre drink-food · spacing 4 8 12 16 24 32 · easing out cubic-bezier(.22,1,.36,1) 200 ms (or: the repo's, in <path>)
- copy: 1,884 events in 13 days · the brand speaks in first person, one quote from a named attendee

## Information

Only for a product screen (`ref-kind: product`); kit risk refuses it without this section. The screen is laid out as a dense record (`I-set` asks for the set's record blocks) unless a `- layout: dashboard` line says it is not one (`record` is the default). List what the user decides on the screen and, per field, the decision it serves and its tier. `glance` is seen without interaction (the fields of D1, the main decision, in the first viewport), 7 at most per decision; `detail` is one interaction away; `audit` stays out of the first view. A field no decision needs is `audit` or leaves the screen. What can go wrong is named too: `signal:` lists the states that block a decision as the screen writes them (a policy not met, a missing document) with their tone, and a field a rule bounds carries `· limit: <op> <number>`; a screen where nothing can go wrong says so with `declared · signals · <why>`. The label is written as the screen shows it: `ia-check.mjs` (the `ia:` line) finds each field by it and measures the tiers, that the fields of D1 stay in view on a long record, that a value stands out from its label, that each signal state and value past its limit is toned and one is in the first viewport, that the fields of one decision sit together, numbers right-aligned, tabular data in a table and one spacing scale.

- decision: D1 · open the right customer · who: sales rep
- decision: D2 · see who needs a follow-up · who: sales rep
- signal: Blocked, Overdue · danger
- Company name · D1 · glance
- Tax ID · D1 · glance
- Status · D1,D2 · glance
- Days since last contact · D2 · glance · limit: ≤ 30
- Billing address · D1 · detail
- Created by · - · audit

## Gate lines of a screen

`probe:`, `overflow:` and `ia:` (a product screen) are Gate lines. `overflow: .claude/kit overflow [--only <selector>]` (profile web) measures the page on load; a state's text is measured by its `probe`. The steps of a `probe` can press Enter from each control and type markup: `[{ "enter-each": "form" }, { "type-markup": "input[name=q]" }]`; `--enter-skip` lists the controls where Enter does not submit.

```
probe loading: .claude/kit app probe steps/loading.json --axe --contrast "[role=status]" --route "GET /api/customers=hold" --out .validation/probe/loading
probe empty: .claude/kit app probe steps/empty.json --axe --contrast "[role=status]" --out .validation/probe/empty
probe typed: .claude/kit app probe steps/typed.json --enter-skip "textarea" --out .validation/probe/typed
overflow: .claude/kit overflow
ia: .claude/kit ia-check specs/GST-208-customer-search
```
