# Brand identity

A brand is defined once and every asset reuses it: packaging, label, social piece, the landing. An asset in another typeface or palette
breaks the brand, whatever its craft: a label in another typeface reads as a different brand.

## The brand sheet

One sheet per card, as a `## Brand` block in `card.md` or a `brand.json` next to it. It holds:
- `wordmark`: the exact font and its settings (family, style, weight and every variable axis), and its minimum size.
- `fonts:` the families the brand allows, wordmark first, text face next (`fonts: <wordmark family>, <text family>`). The gate reads this line.
- `palette`: tokens per variant (flavor, line, season), with the neutral and the legal-text color. In a `## Brand` block, one colour per line, `- <name> #hex · <role>`; the checks take the button from the line that says `primary action` and leave the ones that say `text` out of the page backgrounds.
- `icon`: the mark that travels without the wordmark, its clear space and its minimum size.
- `voice`: 3 to 5 traits with a line of example each, and the dialect of the audience.

Where the card gives no sheet, the repo's existing site, logo or design system is the sheet; the Direction writes it down and an `ASM` marks it. The brand of an existing site is written into `## Brand` in the card's first commit; a later `## Brand` passes only with colours the requirement (L1) names. A brand fixed in another repository or document is cited in `## Look` as `brand-from: <file>`, `<repo dir>@<sha>:<path>` or an `https://` URL: a sheet whose every colour that source holds is the brand copied, not chosen.
`.claude/kit design-round <url> --brand <brand.json|card.md|DESIGN.md|direction.json>` fails a text family outside `fonts`; without a sheet it only reports the fonts used, and the gate's `brand` check fails that round. A sheet with colors (a DESIGN.md's `colors:`, the dealt `direction.json` of the taste skill, for a page or an app screen, a `brand.json` `palette`) also fails a primary action more than 0.06 OKLab from all its action colors (the dealt accent; the DESIGN.md primary, accent, brand or cta keys that are not error, disabled or text variants), or a page background whose tint (OKLab chroma) is more than 0.008 from all its background colors (not its ink or text colors): a cream canvas is not the sheet's white or gray. The gate blocks on the last round: no sheet, a sheet with no colors, a dealt `direction.json` that differs from the library entry of its palette or type id, a dealt `direction.json` whose recorded `deal` does not give its palette when dealt again, a sheet whose fonts, colors or text (its `sheetHash` in round.json) changed since the round ran, a sheet of another origin (the accepted ones: the dealt `direction.json`, a template of `.claude/templates/design-md/` as is, the `## Brand` block the card was committed with, a file the repo held unchanged before the card, a sheet whose every colour the product's code already used before the card, outside `.claude/` and `specs/`, or the requirement or a `brand-from:` source names), or one failed `brand:` row.

## A business with no brand: the identity comes first

When the card brings no brand, the card makes one in its first commit, as the `## Brand` block (an `ASM`, the cheapest to undo), from the thing the design line names; the gate accepts that block as the sheet, and the designer builds every section from it. The dealt palette and type are a starting point to replace, never the identity: where the deal and the `## Brand` block differ, the block wins. Pages built from a dealt direction looked unthought in blind tests: nothing on them belonged to that business. The identity has four parts, each answering «why this business and no other»:
- **An owned colour** taken from the business's own thing (the crust, the tile of the room, the pack), used at full strength in large fields (a whole section, the hero, the product), not only as a button. A page of tinted greys with one small accent reads dead; a page with no colour is a decision written as such (`palette: monochrome because …`) and then stark, never grey on grey.
- **A voice** a reader would recognise with the logo covered, written as 3 lines of the page's real copy for this audience in its dialect (Oatly is the bar: the copy is the brand). `reference/copy.md` is the floor, not the voice.
- **A signature device** that comes back in every section and is the business's own: a piece of its object made with that object's own detail and never a bare triangle or circle (`reference/finish.md`, 1), its way of numbering, its handwriting, its unit (loaves, sessions, minutes). One device, repeated with variation, never a decoration from the genre. The strongest is an act (next section).
- **A wordmark** drawn whole, one gesture of the trade running through its letters, a symbol that is a thing and never only a letter, and a set of illustrations by the same hand (`reference/lettering.md`), used in the header, the footer and any asset.

*Check:* a crop of any section, with the name covered, is still this business: its colour, its device or its voice is in it.

## The act: how the brand reaches the next product

A logo and a palette identify one page. What carries a brand onto a bag, an apron or a street sign is **one act of the trade, really done to every object**, and the best act is something the logo itself does: the dot of a bakery's «i» is a crumb that always falls off, and turns up in the apron's pocket, on the pavement under the sign, on the table beside the plate; the cat of a physiotherapy practice stretches as a real cat does, on the wall, on the band, over the days of the week.
- **Find it** in what happens at this business every day, and say it as a verb («it falls off», «it stretches»). The trade may be shared; the way it is done here is not. If it still works with a competitor's symbol in place of this one, look again.
- **It gives the brand a temper, and the copy speaks from it.** The bakery that drops crumbs apologises («Perdón por el sillón»); the therapist writes by hand beside the mark («un cachito más», «uf»). A second voice, a person's handwriting or a campaign line, does more for personality than one more colour.
- **It is done, not drawn.** The fallen dot is enamelled metal under the sign and stitched cloth on the apron. The same idea as a vector pattern of the trade's shapes reads as decoration: a pattern of crumbs read as cow print.
- **It could be bought or made.** On each object the act happens at its real size and where a hand could do it: a clothes peg closes over the folded edge of a paper bag and is the size of a peg.
  A giant one stuck to the middle of the bag is refused, however good the picture is.
- **Fixed:** the wordmark file, the palette, the act and how far it goes. **Varies:** one palette colour per object, the material, the phrase. Written in `## Brand` as `act:`, `fixed:` and `varies:`, short enough for whoever makes the next product.
- **Prove it on six objects this business really uses** (what it hands over, what its people wear, its door, a poster, something the customer keeps), never the stock mockups of the genre, when the card asks for a brand, or makes one at grade `production` with a generator connected. Otherwise prove it on the objects the page already shows. They are pictures of real objects in use, with the wordmark printed from its file (`codex-images.md`); the best ones go on the page.

*Check:* the objects side by side on one sheet, before any goes on a page. The act is done the same way on each (two crumbs where every other object lost one is generated again); each logo is compared at 100 % with the file; with every logo covered, they still belong to one owner. **Then beside the studio sheet of `lettering.md`, 1, at the same size:** write what theirs has that ours lacks, and correct the first two before showing it. Two brands made with the kit never share a page template, a light or a palette.

## Every asset reuses it

- The wordmark is the same file or the same font settings everywhere; it is never retyped in a similar face.
- Text on any asset uses the text face of the sheet; the palette of a variant is the palette of that variant on the page, the label and the social piece.
- Variants share layout and change at most two variables (color and motif or character).
- A new asset is checked against the sheet before it is shown: font, palette, icon, voice.
- A page redrawn with a new character, mark or palette takes the brand page and its files with it, in the same change.
- Choosing a variant changes it everywhere it appears on the page, not only in the first section.

## When the product is a physical package

- **Silhouette against a real photo:** the object's outline is overlaid on a real photo of it and its proportions are corrected before the label or finish is judged.
- **One style across variants:** same frame, same wordmark, same text face; per variant a color, a character or pattern, and a phrase. Characters and motifs are made one at a time with a fixed seed and prompt and compared side by side.
- **A personality strategy chosen on purpose** (character, massive type, pattern system, color block, voice, collectible series) and named in the Direction; a centered small wordmark with a stock photo is the generic default.
- **Real over code-made:** the label of a real package is composited onto a photograph of the real object when one exists; organic objects are never built from primitives (`reference/3d.md`). A generated illustration is checked at 100 % (hands, eyes, props), and carries no text except the wordmark, or one short phrase in its typeface, printed from an attached file and compared with it letter by letter.
- **Judge generated imagery next to a real photo of the same object.**
- **The label obeys the country it is sold in:** the mandatory seals, net content, ingredients and nutrition table of that product's rules, looked up and cited, with the size and place the rule gives.
- **It behaves like the object:** it rests or hangs from something, a cable or a strap arrives somewhere, and a drag turns it the way the finger goes.
