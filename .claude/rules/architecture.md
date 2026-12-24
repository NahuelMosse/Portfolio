---
paths: ["apps/**","src/**","packages/**","lib/**"]
---

# Architecture

Loaded only when a file under those globs is touched; the globs must match the repo's real layout, and the first card of a
new repo checks that this rule loads (a rule activated by path fails silently). The dependency direction is also held by the
gate. Rules with sources, the patterns that pay and the ones that are overdesign: `.claude/reference/domain.md`.

## Simplest structure that works

**This section wins over every other one when it comes to abstractions.** An interface, a pattern or a class exists only
where today's code needs it. The *folders* are another matter: every feature is
a slice with its layers as folders (see «Structure»), because a feature that reads by layer at a glance is the readable one.

- **A CRUD feature** is one slice with the layers it has: `presentation/` (route or screen), `domain/` (the entity and its
  rules), `data/` (the repository on the stack's ORM). No use-case class that only forwards to the repository.
- **`application/`** appears for a use case that orchestrates more than one thing (two repositories, a payment and an email).
- **Dependency injection** is the framework's DI or plain constructor
  parameters. A container (awilix, tsyringe) only when the
  app wires many services and the framework has none; never a hand-rolled container or service locator.
- **No** interface with a single implementation (unless a test needs the fake), generic repository, event bus with one consumer,
  factory, strategy or adapter without a second variant, or config for a value that never changes.
- Extracting duplicated logic (see «Duplicated logic») is not abstraction; a **new pattern** is, and it is justified or removed.
- **Do not add an interface, pattern or use case the card does not need today.** If the card is a CRUD, deliver a CRUD.

The gate checks it: `overdesign` fails a pass-through method, an interface or abstract class with one implementation, a folder
with one tiny file outside the layer folders that the card added, and reports the ones already in the repo; empty layer folders
of a slice are never flagged. It also fails a new factory, strategy, adapter, bus or `I<Name>` interface file unless
`kit-overdesign:` in the file or `declared · overdesign` in the Log says which second variant or fake it serves. A
finding kept on purpose goes in the Log as `declared · overdesign · <file> · <the rule that asks for it>`.

## The five that matter

1. **A request-handling file does not talk to persistence.** It validates, delegates to a use case and responds; it imports no
   persistence client, ORM or table model (file patterns in `.claude/stacks/<stack>.md`).
2. **The domain carries no appearance, but it does carry the name** (no color, icon, width or date format in `domain/`).
3. **The domain does not import infrastructure.** Nothing under `**/domain/**` imports an SDK, the ORM, HTTP, a queue or the
   file system; data from outside arrives as a parameter.
4. **Modules do not import each other in a circle.** Extract the third thing or invert the dependency. The gate's `boundaries`
   fails a cycle the card closes; a cycle the repo already had is a note.
5. **A service does one thing.** More than two “and”s to explain it: two services.

## Structure: vertical slices, clean-architecture layers inside

Each feature is a vertical slice, a folder `src/modules/<feature>/` (or the stack's equivalent: a Nest module, a .NET project,
a Python package, a Flutter `lib/features/<feature>/`) holding everything from the route or screen to the table.
**Inside each slice, the clean-architecture layers are folders from its first file:**

| Folder | Holds | Role in `## Tasks` |
|---|---|---|
| `presentation/` | routes, controllers, request schemas; in a front end the screens, widgets and their state | `(presentation)` |
| `domain/` | entities, value objects and the rules, pure: no I/O, no framework | `(rule)` |
| `application/` | use cases that orchestrate, only when one does | `(rule)` |
| `data/` | repositories on the ORM, API clients, DTOs and their mapping | `(data)` |

Folder and file names are English everywhere: route segments, migrations, probe and state names, `docs/features/` files. A localized URL is only a declared `URL language: <lang>` line in CLAUDE.md, done with rewrites or i18n routing over the English folders.

Each folder exists when it holds something; the slice's public index (`index.ts`, `<feature>.dart`) stays at its root. Imports
point inward: `domain/` imports neither `presentation/` nor `data/`, and `data/` does not import `presentation/`.
`presentation/` may call `data/` directly while there is one implementation. A repo that already names a layer otherwise keeps
its name. At the top there is only a small `shared/` kernel (config, logging, base error types, pure utilities, UI primitives)
and the composition root.

```
src/modules/                                   lib/features/                       (Flutter)
  customers/                                     bookings/
    presentation/  customers.routes.ts             presentation/  bookings_page.dart  booking_tile.dart
    domain/        customer.ts                     domain/        booking.dart  booking_window.dart
    data/          customers.repository.ts         data/          bookings_repository.dart  booking_dto.dart
    index.ts                                       bookings.dart
```

**A top-level folder by layer or by kind** (`domain/`, `data/`, `screens/`, `widgets/`, `services/`, `models/`, `providers/`)
**that spans features is a failure**: `kit plan` refuses a `## Tasks` file placed there or outside its layer folder, and the
gate's `layers` check refuses a created file outside its layer folder and an import that points outward.

**A slice grows one step at a time, each only on its signal**: layer folders → a folder per use case (past ~5) → named
sub-slices, one level → a workspace package. Two slices that import each other both ways are one. Trees, names, tests and
what `shared/` may hold: `.claude/reference/structure.md`.

Inside each slice, between its layer folders:

```
presentation (routes, screens) → application (use cases) → domain (entities, rules)
data (ORM, HTTP clients, DTOs) → domain
```

## APIs: REST over resources, not over tables

Resources, routes, status codes and the contract: `reference/api.md` (Resources and routes, API-40 to API-42).

## Module boundaries

You import another module's public index, never its inside; the index lists what is public by name, never `export *`.

- **Direction:** the composition root (`app`, routes) → slices → `shared/`. `shared/` imports no slice and holds no domain.
  The gate's `boundaries` check holds it; `kit-boundary: <reason>` declares an exception.
- **The door of a Rust slice is its `mod.rs`**: `crate::modules::<other>::Item` enters through it, `crate::modules::<other>::domain::x`
  reaches inside, and `pub use …::*;` in a `mod.rs` is the `export *` the check refuses. `crate::`, `super::` and `self::` are resolved.
- **`forbid: <a> -> <b>`** on its own line in the repo's CLAUDE.md bans an edge the repo chooses (`forbid: mealplan -> shopping`;
  with a `/` the two sides are path prefixes: `forbid: src/shared -> src/modules`). `boundaries` checks it on the imports the card adds.
- **Each module owns its tables**; cross effects go through the other module's index or an event.
- **A non-trivial library** (ORM, HTTP client, payments, mail, PDF, queues) is used behind an adapter
  module in `data/` (or beside the repository when the module has no layers), with names from the domain; domain and application do not import it.

## Solved problems use the stack's library

Persistence, dependency injection, validation, authentication, dates, the HTTP client, queues and migrations use the stack's
library named in `.claude/stacks/<stack>.md`; **the repo's existing choice always wins**, and a new repo takes the default.

- **Persistence:** a migration tool and one data-access layer in the module's `data/`; no home-made mapper or scattered SQL strings.
- **Dependency injection:** the framework's DI or plain constructor parameters; a container only in the composition root.
- **Validation:** a schema library (zod, valibot, pydantic, FluentValidation) at the edge.

Hand-rolling one of these is allowed only with an `<ID>-ASM-NN` that says why and a test tied to it.

## Before writing a new piece, in this order

1. **Does it already exist in the repo?** *Search before writing, not after:* `Grep` the module and `shared/` by
   intent words (`format`, `price`, `validate`), by the names it would have, and for a snippet of its logic. Close but not equal: extend it.
2. **Does the standard library bring it?** (`node:crypto`, `URL`, `Intl`; others in `.claude/stacks/<stack>.md`.)
3. **Does the platform do it?** `required` before a JS validation, `<details>` before an accordion, a unique constraint
   before a check in code.
4. **Is it one of the solved problems above?** The stack's library, even as a new dependency. Otherwise, **does a dependency
   already there cover it?** Adding a new one for a
   small utility (one function) is adding a tree; this step is for those.
5. Only then, **the minimum that works.**

Edge validation, error handling, security, accessibility and the gate's tests are not “extra” code: the ladder never cuts them.
Two uses are not a pattern
*of design*: no interface, base class, generic repository or configuration layer for them. That is not permission to copy logic.

## Duplicated logic is not a premature abstraction

The same rule written twice is already evidence; it is extracted as a plain function with domain names:

- **Second use inside a module:** extract it there.
- **Second use in another module:** the module that owns the concept exports it through its public
  index. **Third use across modules:** it moves to
  `shared/`.
- **Same shape, different rule** is not
  duplication: leave both, and say it in the Log as `declared · K4 · <file> · <why the two must differ>`.

`kit verify` runs K4 (`jscpd`, 10 lines and 50 tokens): a clone where the card wrote half of one side fails; one already in
the repo is reported. It finds exact copies; K4b, the same step, catches renamed copies: it maps identifiers and literals
to one token each and fails a window of 50 tokens that holds a token the card wrote and occurs elsewhere. Both honour the
same `declared · K4` line; the search before writing is still cheaper than either. A declaration whose file exists and
let no clone through in the last verify is spent: close does not ask a person about it.

## Readable files

- **One file, one responsibility.** A file exports one concept (a use case, an entity, a repository adapter, a controller, a
  component).
- **One paradigm per file and per layer**, per `.claude/stacks/<stack>.md`: in an OO stack one class per file and pure helpers
  in their own module, never as loose functions next to a class. The gate's `shape` check flags a class plus a top-level
  function, two classes, or a name like `utils`, `helpers` or `manager`.
- **Readability limits** (file, function, complexity, nesting, parameters) are enforced by the stack's linter in the `lint:`
  line; going over needs an inline reason.

## Readable code

- **A name says what the thing is in the domain**; a boolean is a question (`isActive`).
- **The code reads as what it does.** A name promises all of its body and nothing more: a `get`, `is`, `find` or `validate`
  changes no state, a `save` does not also send mail, a `parse` does not fall back to a default it does not name. When the body
  changes what it does, the name changes in the same commit; a wrapper whose name hides what it calls is inlined or renamed.
- **A function does one thing at one level.** **No boolean flag parameters**; more than four parameters: one object.
- **Early return for the edge cases**; no nested ternaries.
- **A literal that carries a rule has a name** (`MAX_HOURS = 4`); `0`, `1` and `""` are exempt.
- **A comment says why**, never what the next line does; dead code is deleted.
- **Types at the boundaries, errors by name**: no silent `None`, `false` or empty `catch`. The compiler runs at its strictest;
  the lint floor refuses `as any`, `@ts-ignore` and the other suppressions.
- **Formatting is the formatter's** (the `fmt:` line of the gate).

## A fix removes its cause

An `if` for one value, a parameter one caller passes, a dropped error, a retry or a sleep, a skipped test: each is a
requirement the design never accounted for. The fix goes to the cause, the general piece learns the case, and the special
cases it makes unnecessary are deleted in the same commit. The gate's `patch` check fails, on the card's lines, an error caught
and dropped and a fixed wait; one kept on purpose carries `kit-keep: <why>`.

## The card answers for what it changes

The gate holds the standard for the card's code, not for main's debt; the card never reworks code outside its scope.
`{affected}` is the tests the card's files can break, `{changed}` the files it changed. A clone, a font or a colour off the sheet,
an axe violation or an overflow that main's version at the card's base shows too is reported, never failed. A failing test with
none of the card's tags that also fails at the base is `passed with red at base`; `declared · red-at-base · <test file> · <why>`
`declared · axe-at-base · <rule id> · <why>` or `declared · states-at-base · <control's visible text> · <why>` in the Log. The close lists them for a person.

## Static assets change their URL when they change

A static file that can change (video, image, poster, font) is published under a URL that changes with its content (a hash in
the name or `?v=<hash>`), served `max-age=31536000, immutable`; a URL with no version is served `max-age=0, must-revalidate`.
The gate's `assets` check fails a card that rewrites a file under `public/` or `static/` in place while nothing versions its URLs.

## How it is reviewed

`/code-review` for the diff. **The dependency direction is asserted with a test, not eyeballed**: ten lines, no dependency.

```
modules/<x>/domain/**          imports nothing from outside its own domain/ (and shared/)
modules/<x>/application/**     does not import from data/ or presentation/
modules/<x>/presentation/**    does not import from data/ (while there is one implementation it may; see Structure)
modules/<x>/**                 imports another module only through modules/<y>/index
```

The test runs the arrows per module, so a new module is covered without editing it, and it fails any production file under a top-level `domain/`,
`application/` or `data/` folder outside `modules/<x>/` and `shared/`. It also asserts that each table is touched only by its
owner module (`docs/technical/system-design.md`) and that domain and application import no library outside the allow-list.
A large repo encodes the same arrows in `dependency-cruiser`.
