# Interface character: what a product people remember does

Read it before the `## Direction` of an app or a product screen that has no design system of its own, or whose redesign asks for
personality. The bar is five interfaces that a person picked for having one, after turning down sixteen well-made SaaS panels, Linear among
them: those are the floor (`modern-interface.md`), the most basic interface that looks right.

- https://poolsuite.net/ · a summer radio that is a 1997 computer
- https://nightride.fm/eq · a night radio seen on the screen of one machine
- https://play.date/pulp/ · a game editor made of the console it writes for
- https://gentlerstories.com/gentlerstreak · training told by a character who cares how you are
- https://notbor.ing/product/camera · a camera with the knobs of an object

## What the five share

| | What they do | Check on this screen |
|---|---|---|
| **One world** | every piece belongs to one thing the user would recognise. Poolsuite: windows, icons, cursor, footage and even the date are of 1997. Pulp: the green of a field, the yellow of the console, work areas in black and white pixels | name it in one line, with where it comes from in this product, and the one or two places where it is seen (`How far it goes`); crop the list, the menu or the empty state with no logo, and it is still this product |
| **The main control is the content** | Nightride: the bars of the equalizer are what is seen and what is dragged. Poolsuite: the mixtapes are discs beside a turntable. Not Boring: a material dial, not a row of buttons | where the task has a natural gesture, it is done on the content itself, not in a form beside its picture; where it has none, a good common control; keyboard and screen reader reach the same control |
| **Words before numbers** | Gentler Streak: «Great Effort Today», then the figure; a day can be «Sick» or «On a break». The energy spent is drawn as food | the first line answers the question of the screen in a sentence someone would say; the figure that proves it is beside it. Buttons and labels say what they do in the user's words, never in the metaphor's |
| **The type is part of the thing** | Nightride: one bitmap face for everything, chat and archive included. Poolsuite: pixel faces, one per role | the face is there because the world has it, and the smallest text still reads |
| **Few colours, each with a job** | Poolsuite: pink, cream, black, aqua, pale yellow. Gentler Streak: a colour world per metric | no colour is there only to be an accent, and a state never depends on colour alone |
| **Each part has its own temper** | the calendar is a tall yellow window, the newsroom wears sunglasses in its title: same rules, another personality | two parts of different use are told apart from across the room without reading them |
| **The dull parts are inside** | tables, chat, settings and the loading screen are drawn with the same hand | the empty, error, loading and offline states speak and look like the rest |

## The order of work

1. **The question.** Write the one question the screen answers and who asks it, where, with what in the hands. From `## Information` when
   the card has it.
2. **The thing.** List ten objects, places or gestures of that trade: what is used today with no screen, what is hung, stamped, stacked, turned.
   Choose the one whose behaviour answers the question, and take that behaviour (how it orders, fills, warns), not its look. Two tests: with
   the drawing of the object taken away the screen still works better than a common one, and someone of the trade does not smile at the
   joke. If either fails it is a costume: choose again, or go without an object and let type, colour and words carry the character.
3. **The gesture.** Decide which of its movements is the main control, and what moves in answer. It answers in the same frame.
4. **Three pictures.** One key screen each for three different things, with real data, shown to the person before more is built
   (`mock-first.md`).
5. **The dull parts.** The list, the form, the empty state and the error, in the same round as the key screen.
6. **Side by side.** Next to one of the five and next to a screen of `design-refs.md` of the same type: the first says whether it has
   character, the second whether it can be worked with. Write what is poorer in ours and fix that first.

## What it is, before what it looks like

The first screen of an app, empty, tells a stranger what it does: the headline is the question they came with or the answer they get, in their words («¿Cuelgo la ropa?»,
not «¿Dónde colgás?», which only its author understands), and one sentence says what they put in and what they get back.
*Check:* show the empty screen alone and ask what the product is for. A name and a mood is not an answer.

An invented brief starts from a business: who runs it, what they sell, to whom, where and from what price, and what the main button gets you. A clever object with nobody behind
it reads as an experiment however well it is made. The object that carried the page can stay (pegs and laundry); what it now does is sell something.

## How far it goes

**One or two decisions carry the world; everything else is a good interface.** Usually the main control and the way a state is drawn. When the
card, the button, the title and the background all wear the object, the screen is a theme party: nobody can tell what matters and
the product looks like a toy. Take the object off one piece at a time, and leave it only where the screen gets worse without it.

- **A tool used all day** (a desk of cases, a warehouse, a till). None of the five is one. The structure, the density and the
  decisions stay as in `modern-interface.md` and `ia-check` still measures them; the thing goes into the sentence that opens the screen, the main
  control, the way a state is drawn, the type of titles and figures, and the empty states. A row stays a row.
- **A product opened for a minute** (a forecast, a habit, a player, a small shop). The thing can be the whole screen.
- **A repo with a design system.** It is kept: character enters through the words, the states and the pieces the set lacks. Changing the
  system is a question for the person.

Limits that hold in all of them: controls stay where they are when the content changes; text contrast, touch targets, keyboard and reduced motion as
in `accessibility.md`; an object with volume is a picture, a canvas or a model, never bevels and glows made with CSS (`product: dated idioms`); a
texture or a gradient that belongs to the world is declared in `brand-chrome:`.

## What is not copied

The five are a level, not a style: no old desktop, scanlines, pixels, mascot or knobs on a product whose trade does not have them. Nor their
costs: text of 8 px, windows that cover each other on a phone, or a control that has to be discovered.
