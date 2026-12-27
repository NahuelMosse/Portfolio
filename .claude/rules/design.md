---
paths: ["**/*.css","**/*.tsx","**/*.jsx","**/*.vue","**/*.svelte","**/*.html"]
---

# Design: the level of a screen comes from the process, not from the model

Loads by itself when you touch a screen file. It applies to product screens (forms, admin and data screens, dashboards) and to landings. A
repo with its own design system uses it: where this rule names a font, token or curve, the repo's wins. The card's `## Look`
(`ref:`, `behavior:`, `tokens:`) is the brief; this is how it is built.

## Before
- Whoever designs a screen (the `designer`, or the thread when no designer runs) first reads the skill `design-taste-frontend`, deals the palette and the type with its `draw.mjs` instead of choosing them, runs every design round with `--brand` on that sheet (the gate's `brand` check blocks without it), takes a DESIGN.md from `.claude/templates/design-md/` as the token system when the repo has none of its own, and starts every component the set lacks from the gallery (`agents/designer.md`, «Taste and a design system»).
- Build against the `ref:` of `## Look`: copy its system (hierarchy, density, depth, motion), not its pixels.
- The reference sets the level (quality, depth, motion, type); the composition is yours. `## Direction` names 3 layout decisions that differ from it.
- One visual direction in two lines (tone, density, a memorable trait). One focal point per screen.
- One line runs through the whole page, and every resource says something about the business on it: the palette, the type, the buttons, a marquee, an illustration, an ornament (`design/line.md` section 2). Nothing is banned; what is there to look designed leaves. Where the skill endorses a resource (a marquee as the loud moment, inline SVG as enough), it still answers what it says. What leaves is replaced by something alive with a reason, never by nothing: a page that lost its decoration and now feels still has failed the same rule. The nav of anchor links to the page's own sections, and its copy in the footer, is a resource with a row like the rest.

## Tokens, in one place
- Colors, fonts, spacing, radii, shadows, easings and durations are CSS variables or the theme file. No loose value in a component.
- The `tokens:` of `## Look` fixes no font family unless the brand or the requester gives one; the designer picks a display font with character (Google Fonts or the repo's) in `## Direction`; never only the system font.
- Two font families with character, one for display and one for text. Never Inter, Roboto, Arial or the system font as identity.
- Six to eight font sizes in a fixed scale, within the ceiling of `.claude/reference/excellence.md` (at most nine in the first viewport); at most three weights.
- Spacing on a scale (4 8 12 16 24 32 48 64 96); no margin or padding outside it.
- Two or three radii and two or three layered, tinted shadow levels. No pure `#000` or `#fff`.

## Motion: every control answers
- Hover, press, focus-visible and success each have their own response, on every button, link, field, row and switch.
- A control stays where it was when what it changes changes, so the next click lands without aiming again. Reserve the size of the longest content (the panels in one grid cell, the idle ones `visibility: hidden`), keep the controls outside the block that varies, give a label or price that changes `tabular-nums` and a fixed width, and keep the button's size while it loads. A disclosure pushes what is under it, never its own trigger. It moves only when the person drags, scrolls or reorders it, or leaves the screen.
- Two or three easings with their duration, defined once: `out` 200 to 300 ms, `pop` or spring 400 to 500 ms, `inout` for large moves. No curve invented per component.
- Micro responses 120 to 180 ms; section entries 600 ms at most; nothing over 800 ms unless the card names a scene.
- Animate `transform`, `opacity` and color only (`reference/performance.md`).
- One entry choreography per screen: elements enter in order, 40 to 80 ms apart, eight items at most per group, once and not at every scroll pass.
- A state change is animated: open, close, success, error, an item appearing or leaving.
- `prefers-reduced-motion: reduce` removes movement, scale, parallax and autoplay; opacity and color stay.
- Libraries: CSS when it is enough; Motion (`motion/react`) in React; GSAP with ScrollTrigger in landings with narrative scroll; never a dependency the card does not allow. Three.js only if the product is the hero.

## States and assets
- Loading (a skeleton with the shape of the content), empty (it says why and offers the action), error (recoverable, it says what to do) and success (it confirms) are designed, never loose text.
- Real assets: product renders, photographs, generated or commissioned illustration (`reference/assets.md`), real data in the mocks; SVG for icons, diagrams and data, never an object or scene drawn with shapes. The order is the business's own media, then generated media, then a stand-in labelled as one; with none of them the page is led by type, never by a weak drawing. Never gray boxes, `lorem`, `placeholder` URLs or placeholder emojis.
- Specific copy: «Guardar cambios», not «Enviar».

## Anti-patterns
- Three identical cards in a row.
- A violet or blue gradient as the hero.
- The same fade-up on everything.
- An uppercase eyebrow over every section title.
- The same shadow on every card; `01/02/03` numbering with no real sequence.

## After: look before you finish
- Looking at the screen (captures, verdict against `ref:`, correction) is the `designer`'s rounds and, at grade `production`, the `design-critic`'s.
- A public page (landing, product, pricing, post) is also built to be found: title, description, canonical, sharing cards (no date or stock in the picture), structured data, alt and size on images, links that name where they go, no jump while it loads. The values and what the skill's `inspect.mjs` checks are in its `references/seo.md`; a screen behind a login says `noindex` and nothing more.
- Small pieces, gestures, stages, lines of copy, people in pictures and product screens that answer pass the checks of `reference/finish.md`.
- If two rules collide, clarity and accessibility win over aesthetics and motion.
