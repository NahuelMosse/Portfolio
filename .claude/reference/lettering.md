# Lettering and the icons that come from it

Read when the card makes or refreshes a wordmark, or when the page shows things of the trade as icons. A word with a reason in its
letters needs no explaining and comes back in the header, the hero, the icons, the objects and the motion.

## 1. Draw the word whole

A brand the card creates gets a word drawn as one piece, where **one gesture of the trade runs through every letter**: the leaf-shaped cut of a baker's blade is each counter of a bakery's name. In the logo no letter is more than about 1.5 times the height or width of the others, or nobody can use it. A font with a trick on one letter was judged weak beside studio work.

- **Look first.** Four to six identities by studios for this trade and its neighbours go on one sheet, and beside each one what its letters do (`design-refs.md`, the galleries).
- **Three or four directions, each with a different gesture,** drawn by the connected generator as solid black ink on white: the exact word, nothing else on the sheet, heavy shapes, no texture. The
  prompt says how the gesture makes each letter. No generator: the outlines of a font, changed on every letter by the same operation (section 2).
- **Compare them beside the studio sheet** at the same size. Out goes what is misread, looks like a font, carries an object stuck on, or could be a competitor's. The best is refined once with a second prompt that names what to correct.
- **Trace it** letter by letter to closed curves (potrace on the bitmap at 4000 px wide), one path per letter, so a part can move, fall or stretch by itself. Uneven stems and wobbly ends of the tracing are redrawn as exact curves.

### The symbol is a thing, never only a letter

An initial, however well cut, identifies nobody. The symbol is something named from across the street with the word covered: a cat that stretches for the physiotherapist, a crumb walking off for the bakery.
- **Ideas before drawings:** ten things or characters from what happens at this business, said in a few words each; the three least expected that still make sense are drawn, several versions of each.
- **One compact closed mass,** one or two cuts, no loose lines, the cuts being the same shape as those of the letters. It can also stand inside the word (the crumb is the dot of the «i»); then the lockup is the word alone, never the character twice.
- **A body is physically possible:** the right number of limbs, joints that bend where they really do, the weight over the feet. A figure that fails this is drawn again, never explained.
- **It moves and grows as the real one does.** Longer, taller or in motion, the character takes another pose the animal really takes, with a real maximum: a cat that stretches lifts its hips, straightens the hind legs, lets the back sink towards the shoulders and reaches with its paws. It walks by reaching and bringing the hind legs along, and turns round to go back. A trunk pulled like rubber and a tail that grows to fill a towel were rejected as unnatural. A tall format gets a pose that is tall (standing on its hind legs), never a longer part. Look at three frames in between, not only at both ends.
- **It has its place beside the word:** on the same floor, with room of its own, and with the roundness and weight of the letters. A character perched on a letter or bent into one was judged forced; a clear character beside a plain name beats a clever fusion.
- **Judged beside real marks, before any object carries it.** One sheet, all in black: the symbol in a row with eight or ten well-known marks of its kind (animals, characters, objects; `cdn.simpleicons.org/<name>/000000`), at 120, 48, 24 and 16 px and once blurred. Write what each of them has that this one lacks: a dominant mass, a look or a gesture, weight balanced across the shape, cuts that stay open. The defects written there are the next round's brief, and the sheet is made again until none is left. The marks set the level; none is copied.
- **Drawn with few curves.** Good marks take from about 10 to 80 curves; an outline with hundreds is a raw tracing, and its edge trembles. Corners are kept and everything between them is one or two long curves.
- **Misreadings sink it.** Turn it, mirror it, blur it, and write the first three things it could be: a loaf with one cut was a coffee bean. Then search for the marks of the trade it could be taken for, and write what was searched or `not run`.
- **It holds at 16, 24 and 48 px,** and reversed (light on dark looks heavier: thin it 2–5 %). The smallest size allowed is the one just above where its defining feature closes up; a smaller use has its own drawing with wider gaps. Clear space is a part of the mark itself (its foot, the dot).

### Illustrations by the same hand

A sketch with a scene in it is not a logo, and a logo alone is not a personality: a brand the card makes has both. Five or six drawings of the symbol's own character in the life of the business (asleep, facing a sparrow, on the rim of a cup), generated with the finished symbol attached so body, proportions and cuts stay. They go on bags, posters, empty states and social pieces, big and few, never as a pattern.
*Check:* the sheet beside the symbol: same character, possible bodies, real contact with what it touches; the one that fails is left out.

A cast (one character per flavour, plan or team) shares line, proportion and finish, and each one is told apart by its silhouette, not only its colour. Each is drawn for its smallest frame: whole inside every button and thumbnail. Redrawing the style keeps who they are: the same people, ages and roles.

## 2. When the word is a font

A brand that exists, or a card with no room for lettering, keeps the font's outlines:
- **One letter changes, the others stay exactly as the font has them.** It is the letter that already looks like the thing: an «i» is a loaf standing up, an «n» an arch, a counter a window. None fits: careful spacing, and the identity sits elsewhere.
- **An object added to a letter fails.** A part the letter already has may become the thing (the dot of an «i»); nothing is stuck on. A leg of the «k» pulled out into a limb reads as a sledge, and a strip of tape laid over the accent as a noodle.
- **Work on the real outline,** never on a retyped word: one SVG path per colour, no strokes, text or filters:

  ```python
  # fonttools: outline of each glyph, in font units, y up (a variable font goes first through varLib.instancer)
  gs = font.getGlyphSet(); pen = SVGPathPen(gs); gs[font.getBestCmap()[ord(ch)]].draw(pen); d = pen.getCommands(); advance = gs[name].width
  ```
  Then `paper-jsdom`: `new paper.CompoundPath(d)`, `.unite()`, `.subtract()`, and `scale(1 -1)` on the group of the SVG.
- **It keeps the font's own measures:** stem width, contrast, the form of the ends, the overshoot of the rounds (2–5 % past the flat line).
- The font's licence allows a logo from its outlines (OFL does); it is written in `CREDITS.md`.

Drawn or cut:
- **The spacing is redone by eye** around the changed letter, since its sides changed.
- **It is read first.** Somebody who does not know the name reads it right at 120 px wide; look at it at 60 and 30 px too. Below that the symbol stands alone.

## 3. Let it live

- **The change can be an act.** The «i» of a physiotherapist starts bowed and stands up straight: one still, one motion, the whole business. Draw both ends and one frame between with the
  same number of points and move between them once, on load or on scroll; with reduced motion it is at its final state.
- **A letter that stretches keeps its ends:** the middle takes the length and thins a little, with a slope that eases in and out; scaling the whole letter, or a hard change of slope, shows.
- **A part turns on the joint it really has.** The tip, fold or arm that moves is hinged on the line where it meets the stem; the stem stays still and the word stays readable at both ends of the turn.
- The same cut, angle or bend comes back where the page needs a graphic: a divider, a marker, a mask for a photograph, the icons.
- Large type of the page may carry it once, in the hero or the footer. Never in running text, never on every heading.
- The page never says what the letter means (`finish.md`, 4).

## 4. Icons of the trade, drawn from the word

Interface icons (search, close, arrow) stay in one Iconify set. The things this business sells or treats (its breads, its joints, its rooms) get a set of their own when there are 3 to 8 of them:
- **One gesture shared with the wordmark:** the loaves carry the same leaf-shaped cut as the «i»; the joints are the same bowed stem with the same dot for a head.
- **One construction for all:** silhouette or line, never both; one weight taken from the stem; one kind of end; one accent, in the same role in each.
- **Same size to the eye, not to the ruler:** a circle and a long diagonal go out to the edge of the box, a square stays inside it.
- **Two or three details that only that thing has** (the shoulder of a tin loaf, the cuts of a croissant). A generic outline with a name under it is not an icon.
- **Outlines come from a photograph of the thing**, looked at while drawing, with curves that are not symmetrical by formula.

*Check:* the set alone, without labels, at 160 px and at 24 px on the page's ground. Each one is named by somebody who was not told, no two could be swapped, and beside the wordmark they look cut by the same
hand. The one that fails (an ankle that reads as an «L») is redrawn or replaced by a photograph; the set does not ship with it.
