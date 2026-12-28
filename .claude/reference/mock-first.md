# The mock comes first

A new screen, or the redesign of one, is shown to the person as an HTML page before any of it is programmed. They see it, ask for
changes, and the version they approve is what gets built into the system. An hour spent on the wrong screen costs little
in HTML and a lot once it has data, tests and routes.

## When

- The person is in the session and the card creates a screen or rethinks one.
- Not for a control added to a screen that stays as it is, a `plain:` or `remove-only:` card, or grade `poc`, whose build
  is already the facade.
- With nobody to look (a `card-runner`, an unattended run, a card taken from the board) there is no mock and nothing waits:
  the screen is built and the person sees it in the PR.

## Making it

- **After the requirement is frozen, before `card commit`.** It lives in `specs/<card>/mock/index.html`, with its files
  beside it, opens in a browser with nothing installed and is not committed: `mock/` goes in the same `.gitignore` as `ref/`.
  With no card, it goes wherever the person asked.
- **The same bar as the real screen.** The person judges identity, composition and copy here, so they are final: the
  direction, the references looked at, the brand and `finish.md` apply. A redesign starts from its inventory (`modern-interface.md`,
  «Redesign»). One context that carries nothing else makes it: this one if it is fresh, else a `designer`.
- **Fast by covering less, never by looking worse.** The main screen first, whole and working: its real flow answers to
  clicks, at 390 and at desktop. One round of captures, put it beside the reference, fix what is
  poorer, then show it; the other screens follow once the direction is liked.
- **Only what the system can build.** It uses the repo's tokens, components and names when it has them. Each datum on the
  screen exists in the system or is listed as new. The data is invented and believable, never copied from a real person.

## Showing it

One message, with the link or the path, in the person's language:

- what they are looking at, and what the mock does not cover yet;
- on a redesign, where each function of the current version went, and any that has no place;
- what the system lacks to make it real (a datum, an endpoint);
- the card's open questions: this is its one round, and the mock usually answers half of them.

Then the turn ends, and nothing is programmed until they answer. Changes go into the same file and it is shown again, as many
times as they ask: that is the same round. A «yes, but» is a change to make, not an approval.

## Building what was approved

- The Log gets `mock approved · <what they said>`; each thing they decided becomes an `S#` or an `ASM`, and what the mock
  showed and nobody asked for is not built.
- The mock is the first `ref:`. Serve its folder and capture it with `kit design-round --ref <url> --name <genre>-mock --out specs/<card>/ref`,
  so every round compares the real screen with it at the same widths. It outranks the other references.
- It is a drawing, not a source: the screen is written with the repo's components, data and states, and no markup is pasted from it.
- A difference with the mock is fixed, or it is told in the PR with its reason. The states the mock left out (loading, empty,
  error, long text) are designed in its language.
