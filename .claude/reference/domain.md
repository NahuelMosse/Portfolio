# Domain

Domain modelling, code structure and changing existing code: where a rule lives, how a value with rules is typed, how
expected failures travel, which pattern pays and which is overdesign, how slices depend on each other, and how code that
has no tests is changed. Read by section when a card's Tasks touch `(rule)` files, add a module or a boundary, bring a
design decision (an interface, a repository, a factory, a bus, a state machine), or edit code without tests. The core that
loads with every code file is `rules/architecture.md`; this file does not repeat it. The user's rules win where a source is
softer: every feature is a slice with `presentation/ domain/ data/` folders, solved problems use the stack's library, and no
abstraction exists without a force present today. `[kit]` marks a kit convention, not a sourced rule.

## Rules

### Parse at the boundary

- **ARQ-16** · Input (HTTP, env, file, queue, JSON read from the DB) goes through one schema at the edge that returns the
  typed value or an error; past the edge nothing takes raw `string`/`unknown` for a concept that has rules, and nothing
  re-validates · mechanism: static · lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/ §The essence of type-driven design
  (a handler in `presentation/` that hands `req.body`, `params` or `process.env` to a use case with no `.parse(`/`.safeParse(` is a finding; the plan's tests send `null`, `{}` and nothing.)
- **ARQ-17** · All parsing happens before the first write or external call; checks interleaved with effects leave partial
  state when a late check fails · mechanism: test · lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/ §Shotgun parsing
  (a multi-field write has a test: the last field invalid leaves no row.)
- **ARQ-03** · What crosses a boundary outwards is plain data in the inner shape: no ORM entity, framework request/response
  or SDK type · mechanism: static · blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
  (dependency-cruiser `from: ^src/modules/[^/]+/(domain|application|presentation)/` `to: node_modules/(typeorm|@prisma/client|mongoose|sequelize)`.)
- **PAT-DTO** · Inside the process there are no DTO classes or mappers; at the HTTP edge the validation schema is the DTO
  (`z.infer`) · mechanism: static · martinfowler.com/bliki/LocalDTO.html
  (`rg -n "class \w+Dto\b" src/` outside the edge returns 0.)

### Types that make illegal states unrepresentable

- **ARQ-18** · A value with several states is one discriminated union (`status`/`kind`), not sibling booleans; a field valid
  in one state lives inside that member. Preference: union > branded type from a parser > class with private constructor ·
  mechanism: static · lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/ §Use a data structure that makes illegal states unrepresentable
  (two or more `is\w+: boolean` in one `domain/` type is a finding.)
- **ARQ-19** · A `switch` or `if` chain over a closed union ends in an exhaustiveness check (`default: const _x: never = v;
  throw`); a missing key is an error, never a default value · mechanism: static ·
  typescriptlang.org/docs/handbook/2/narrowing.html §Exhaustiveness checking
  (ESLint `@typescript-eslint/switch-exhaustiveness-check`.)
- **PAT-VALUE-OBJECT** · A value with a rule or an operation (tax id, email, currency, range, an id that must not be swapped)
  is an immutable value object compared by value: a zod `.brand<'Name'>()` schema, built only through its `parse`/`safeParse`,
  never `as Name`. A free-text name stays `string` · mechanism: static · martinfowler.com/bliki/ValueObject.html; zod.dev/api §Branded types
  (`rg -n "(taxid|email|currency|phone)\w*\s*:\s*string" src/**/domain/`; `rg -n " as [A-Z]\w*(Id|Email|Money)\b" src/` outside the schema file returns 0.)
- **PAT-MONEY** · Money is integer minor units (`bigint` or cents) plus currency in the type; splits assign the remainder;
  never `number`, `toFixed` or `parseFloat` in a rule · mechanism: static+test · martinfowler.com/eaaCatalog/money.html
  (a test: 100 split in 3 adds to 100; DB-MOD-05 stores it as `numeric`.)
- **PAT-IMMUTABILITY** · Domain types are `Readonly<>`/`readonly`; a received object or prop is never mutated; local mutation
  inside a function is fine · mechanism: static · martinfowler.com/bliki/ValueObject.html
  (`rg -n "props\.\w+\.(push|splice|sort)\(|props\.\w+\s*=" src/` returns 0.)
- **PAT-STATE** · Transitions of a state union live in one table plus one function that validates them, one test per forbidden
  transition; a class per state or a statecharts library only with hierarchical or parallel states · mechanism: test ·
  refactoring.guru/design-patterns/state
  (`const transitions: Record<State, readonly State[]> = { draft: ['sent'], sent: ['approved', 'rejected'], approved: [], rejected: ['draft'] }`.)

### Invariants and the domain model

- **ARQ-20** · An invariant has one owner: the smallest object that sees all its data. Inside one entity it is that entity's
  pure function in `domain/`; the use case orchestrates and does not re-implement it · mechanism: lens ·
  dddcommunity.org/library/vernon_2011/ §Model True Invariants In Consistency Boundaries
  (the plan line is `invariant: <sentence>; owner: <file>`; a `domain/` function that awaits or calls `.save(` is a finding.)
- **PAT-AGGREGATE** · An aggregate exists only for an invariant that spans several objects, named in one sentence; outside
  code reaches its parts only through the root, other aggregates are referenced by id, and one transaction writes one
  aggregate (a card that writes two says why in an `ASM`) · mechanism: lens · martinfowler.com/bliki/DDD_Aggregate.html; dddcommunity.org/library/vernon_2011/ §Design Small Aggregates, §Reference Other Aggregates By Identity
  (no sentence, no aggregate: entities referenced by id.)
- **ARQ-21** · An invariant the database can enforce (unique, FK, CHECK, exclusion) is enforced there too: the domain check
  gives the clear error, the constraint holds under concurrency · mechanism: probe · `[kit]` ladder step 3
  (a uniqueness or reference rule in `## Specs` has its `UNIQUE|REFERENCES|CHECK|EXCLUDE` in a migration; `attack --unique` proves it.)
- **PAT-TRANSACTION-SCRIPT** · A CRUD is a transaction script (validate, save, read) in the slice; a domain model starts when
  rules repeat across scripts or an invariant crosses operations. A model whose entities have no behavior and whose service
  holds every `if` is the anemic anti-pattern: move the rule into the entity or admit the script · mechanism: lens ·
  martinfowler.com/bliki/AnemicDomainModel.html
- **PAT-PURE-FUNCTION** · A business rule receives the instant, config and data as parameters; no `Date.now()`,
  `new Date()`, `Math.random()`, `process.env` or I/O under `domain/` · mechanism: static · domainlanguage.com/ddd/reference/ §Side-Effect-Free Functions
  (C15: `rg -n "Date\.now\(|new Date\(\)|Math\.random\(|process\.env" src --glob '**/domain/**'` returns 0.)
- **PAT-DOMAIN-SERVICE** · An operation that belongs to no single entity is a pure function of the domain module named in
  the business's language; no state, no I/O, never a class with one stateless method · mechanism: static ·
  domainlanguage.com/ddd/reference/ §Services
- **PAT-DOMAIN-EVENT** · A domain event only when another module must react and the emitter must not know it; never to call
  a function in the same module; one emitted in memory before the commit is lost (DB-TX-06) · mechanism: static ·
  martinfowler.com/eaaDev/DomainEvent.html (events with no subscriber are dead code, K5.)
- **ARQ-22** · The domain carries the business name but no appearance: no color, icon, column width or date format in
  `domain/`; a label is presentation only when the app is translated · mechanism: static · `[kit]` measured: a parallel
  label map doubled the files a new field touches (8 against 4).

### Errors as values

- **PAT-RESULT** · Expected failures the caller decides (invalid input, not found, conflict) are typed values (a
  discriminated union `{ ok: true, value } | { ok: false, error }`); a broken precondition, an invariant the type could not
  encode and infrastructure faults are exceptions. One style per repo, never both for the same case; a parse returns the
  reason, never `| null` · mechanism: static · doc.rust-lang.org/book/ch09-03-to-panic-or-not-to-panic.html; learn.microsoft.com/dotnet/standard/exceptions/best-practices-for-exceptions §Handle common conditions to avoid exceptions
  (K11: `rg -n "neverthrow|Result<" src/` against `rg -n "throw new" src/**/domain/` gives one style; each expected error has a test asserting the typed value. ERR-DES-06 decides the repo default.)
- **ARQ-23** · A refinement or transform inside a schema pushes an issue; it never throws · mechanism: static · zod.dev/api §Refinements

### Structure and dependency direction

- **ARQ-02** · Split by business capability: `src/modules/customers/` with its layer folders (`presentation/`, `domain/`,
  `application/` when a use case orchestrates, `data/`), never a top-level folder by layer (`controllers/`, `services/`,
  `domain/`, `application/`, `infrastructure/`); `kit plan` refuses a `## Tasks` file there. A CRUD of a single entity
  keeps the folders but no ports, use cases or adapters · mechanism: static ·
  martinfowler.com/bliki/PresentationDomainDataLayering.html; jimmybogard.com/vertical-slice-architecture/
  (minimize coupling between slices, maximize it inside one; no rule that every request crosses controller → service → repository.)
- **ARQ-01** · Each decision likely to change (payment provider, export format, pricing rule) has one owner module that hides
  it; the plan names `decision → module` · mechanism: static · doi.org/10.1145/361598.361623 (Parnas 1972)
  (the decision's vocabulary — SDK name, separator — greps to one directory.)
- **ARQ-04** · A module exposes one contract, its public index; nobody imports its inside · mechanism: static ·
  github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md (the gate's `boundaries` check; dependency-cruiser `only-public-index`.)
- **ARQ-05** · A cycle is broken by inverting the dependency or extracting the shared part to a third module, never by a
  deferred `import()` or a `require` inside a function · mechanism: static · en.wikipedia.org/wiki/Software_package_metrics (ADP)
  (`depcruise` `no-circular` at `error`; `rg -n "await import\(|require\(" src/` reviewed.)
- **ARQ-06** · A module many depend on (`shared/`, `domain/`) imports no volatile one (UI, integration); with more than ~5
  modules measure I = Ce/(Ca+Ce) · mechanism: static · en.wikipedia.org/wiki/Software_package_metrics (SDP)
- **ARQ-07** · An SDK or service that embodies a decision that can change (payments, mail, storage, maps, AI) is imported
  from one thin adapter module in `data/` with domain names; it translates and does not decide. Not for the standard
  library, the framework in `presentation/` or the design system's primitives · mechanism: static · martinfowler.com/eaaCatalog/gateway.html
  (`rg -l "from 'stripe'" src/` gives one file. PAT-ADAPTER and PAT-GATEWAY are this rule.)
- **ARQ-08** · Types you do not own are not mocked: domain tests double your adapter; the adapter is tested against the real
  service, its sandbox or the provider's fake · mechanism: static · testing.googleblog.com/2020/07/testing-on-toilet-dont-mock-types-you.html
  (`rg -n --pcre2 "vi\.mock\('(?!\.)|jest\.mock\('(?!\.)" src/ --glob '!**/data/**'` returns 0.)
- **ARQ-09** · Between modules only connascence of name or type: business literals defined once by the owner, public
  functions with at most 3 positional parameters · mechanism: static · connascence.io
  (ESLint `max-params: ["error", 3]` on `src/modules/*/index.ts`.)
- **ARQ-11** · A module writes only its own tables; others go through its index or an event (DB-OWN-01/02/05) · mechanism:
  test · `[kit]` the architecture test reads `system-design.md`'s table → owner module.
- **ARQ-12** · Every architecture property the plan states — direction, cycles, public index, SDK confinement — is a test in
  the default command; breaking one on purpose fails it · mechanism: test · thoughtworks.com/insights/articles/fitness-function-driven-development
  (large repo: `"test": "depcruise src --config .dependency-cruiser.cjs && vitest run"`; small repo: the hand-written arrows test of `rules/architecture.md`.)
- **ARQ-13** · In the UI each state has one owner: data down by props, changes up by callbacks; a component never mutates
  what it receives nor reads a sibling's state · mechanism: static · react.dev/learn/sharing-state-between-components
  (`Readonly<Props>`; Vue `vue/no-mutating-props`.)
- **ARQ-14** · An isolated component's API is attributes/properties plus a `CustomEvent` with a typed `detail`, `bubbles`
  and `composed` chosen on purpose; nobody enters another's `shadowRoot` · mechanism: static · developer.mozilla.org/en-US/docs/Web/API/Web_components
- **ARQ-15** · A solved problem uses the stack's library: persistence (ORM or query builder with migrations), dependency
  injection (the framework's or a container), validation (a schema library), auth, dates, the HTTP client, queues. The repo's
  choice wins; hand-rolling needs an `<ID>-ASM-NN` · mechanism: lens · `[kit]` user rule
- **ARQ-24** · The type checker runs at its strictest mode (`strict`, `noUncheckedIndexedAccess`); a `!`, `as any` or
  `@ts-ignore` is removed: the floor and the `suppressions` check refuse them · mechanism: static ·
  typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html

### Patterns: when they pay

Each pays only when its force is in the code or the requirement today; otherwise the simpler form wins.

- **PAT-STRATEGY** · Only when the same `switch` over one discriminant repeats in several places or someone outside picks the
  variant; otherwise a union plus exhaustive `switch`, or a map of functions · mechanism: static · norvig.com/design-patterns/
- **PAT-FACTORY** · Only when the concrete type is chosen at run time or creation can reject; otherwise `createX()` or a
  `static create()` returning the value or an error; a `XFactory` with one `new` is indirection · mechanism: static · refactoring.com/catalog/replaceConstructorWithFactoryFunction.html
  (`PAT-DDD-FACTORY` is this rule for an aggregate.)
- **PAT-BUILDER** · Only when steps validate or change the available type (a query builder); an options object with defaults
  otherwise; in tests `anOrder(overrides)` · mechanism: static · refactoring.com/catalog/introduceParameterObject.html
- **PAT-ADAPTER**, **PAT-GATEWAY** · See ARQ-07 · mechanism: static · martinfowler.com/eaaCatalog/gateway.html
- **PAT-FACADE**, **PAT-MODULE** · The module's `index.ts` is the facade; a class that forwards each method 1:1, or a class of
  only `static` members, is a module in disguise · mechanism: static · norvig.com/design-patterns/ (C14.)
- **PAT-DECORATOR**, **PAT-PROXY** · Only when the same wrapping is copied around several calls; a higher-order function or
  the framework's middleware first; a JS `Proxy` that hides I/O is a finding · mechanism: static · refactoring.guru/design-patterns/decorator
- **PAT-OBSERVER** · Only when an emitter must not know its receivers; one subscriber in the same module is a direct call; an
  in-memory event is not a durable message (outbox) · mechanism: static · refactoring.guru/design-patterns/observer
- **PAT-COMMAND**, **PAT-MEDIATOR** · Only when an operation is data (queued, persisted, undone, retried); a command bus or
  `mediator.send` over one database is a function per use case · mechanism: static · refactoring.com/catalog/replaceCommandWithFunction.html
- **PAT-TEMPLATE-METHOD**, **PAT-COMPOSITION** · Composition over inheritance: steps passed as functions; `extends` only
  where the platform asks (`HTMLElement`, `Error`) · mechanism: static · refactoring.com/catalog/replaceSuperclassWithDelegate.html (C13.)
- **PAT-SINGLETON** · Create the instance once in the composition root and pass it; no `getInstance()` · mechanism: static ·
  refactoring.guru/design-patterns/singleton
- **PAT-ITERATOR** · Generators and `for await`, never a hand-written `hasNext()/next()` · mechanism: static ·
  developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols
- **PAT-REPOSITORY** · A domain repository with intent methods (`byTaxId`) only per aggregate root that needs it; never
  `BaseRepository<T>`/`findOne(criteria)`, never a 1:1 wrapper of an ORM that already is one · mechanism: static ·
  martinfowler.com/eaaCatalog/repository.html
- **PAT-UNIT-OF-WORK**, **PAT-IDENTITY-MAP** · `db.transaction(async (tx) => …)` in the use case, `tx` passed to the
  repositories; no hand-made class · mechanism: static+test · martinfowler.com/eaaCatalog/unitOfWork.html (a rollback leaves everything as it was.)
- **PAT-ACTIVE-RECORD** · Follow what the repo's ORM does; more than two classes per concept (ORM model, entity, DTO, mapper)
  with no invariant is ceremony · mechanism: static · martinfowler.com/eaaCatalog/dataMapper.html
- **PAT-SERVICE-LAYER** · A use case coordinates domain, transaction and response and stays thin; a per-entity service that
  forwards CRUD to the repository is Middle Man · mechanism: static · martinfowler.com/eaaCatalog/serviceLayer.html (C14.)
- **PAT-LAZY-LOAD** · Relations load explicitly per use case (join, `IN`, `include`, DataLoader), never lazily inside a loop
  or serializer · mechanism: test · martinfowler.com/eaaCatalog/lazyLoad.html (DB-IDX-06 counts queries.)
- **PAT-FRONT-STATE** · One owner, derived values computed, one `status` instead of contradictory booleans, no effect that
  copies state into state · mechanism: static · react.dev/learn/choosing-the-state-structure
- **PAT-ENTITY** · An entity is told apart by identity and life cycle, not by its attributes; what is a value (an address,
  a date range) is a value object, and in a CRUD the row type · mechanism: lens · domainlanguage.com/ddd/reference/
- **PAT-SPECIFICATION** · A business condition used in two or more places is one named predicate (`isDelinquent(c, today)`),
  plus a function returning the query builder's condition when SQL needs it; combinable and/or/not only when the user
  builds criteria · mechanism: lens · martinfowler.com/apsupp/spec.pdf
- **PAT-SPECIAL-CASE** · `T | null` with explicit handling; a Special Case object only when the case is a business concept
  with behaviour (a guest customer, a free plan), never to hide a record that had to exist · mechanism: lens ·
  martinfowler.com/eaaCatalog/specialCase.html
- **PAT-COMPOSITE** · A recursive type plus a recursive function, only for arbitrary depth walked by two or more operations;
  two fixed levels are an array · mechanism: lens · industriallogic.com/refactoring-to-patterns/
- **PAT-PIPELINE** · A transformation in stages is named functions called in sequence with named intermediates (Split
  Phase); no generic `pipe(...)` for three calls; `node:stream` `pipeline` for streams · mechanism: lens · refactoring.com/catalog/splitPhase.html
- **PAT-WEB-COMPONENT** · A custom element only for a widget shared across frameworks or pages with none; inside a
  single-framework app, a framework component · mechanism: lens · developer.mozilla.org/en-US/docs/Web/API/Web_components

### Overdesign signals

The gate's `overdesign` check fails what the card adds of A1 (one implementation, no fake), A3 (a method that forwards with
the same arguments) and A11 (a folder with one tiny file; empty layer folders of a slice are expected, not flagged), and
reports what was already there; it also fails a new pattern-named file without a declared second variant or fake. All are mechanism: static.

| # | Signal | Detection | Instead |
|---|---|---|---|
| A1 | Interface with one implementation and no fake | C12 | the concrete function; the interface comes with the second one or the fake |
| A2 | Generic or per-table repository | `rg -n "class \w*(Base\|Generic\|Abstract)Repository\|Repository<\w+>" src/` | the slice's data access |
| A3 | Service that forwards | C14 | call data access from the use case |
| A4 | Trivial factory or builder | `rg -n "class \w+(Factory\|Builder)\b" src/` | `static create()`; options object |
| A5 | Strategy for two stable branches | C12, `Strategy\b` | union plus exhaustive `switch` |
| A6 | Singleton | `static (getInstance\|instance)\b` | instance in the composition root |
| A7 | Abstract class with one subclass | C13 | one function with step parameters |
| A8 | CQRS, command bus or mediator in a CRUD | `(Command\|Query)(Handler\|Bus)\b\|mediator\.send\(` | a function per use case |
| A9 | In-process bus with one subscriber | `new EventEmitter\(\|class \w*EventBus` | a direct call |
| A10 | DTO and mapper inside the process | `class \w+Dto\b`, `toDomain\|toDto` | domain types inside, schema at the edge |
| A11 | Hexagonal for a CRUD | `ports/`, `adapters/` | a CRUD |
| A12 | Hand-made unit of work or identity map | `class \w*(UnitOfWork\|IdentityMap)` | `db.transaction()` |
| A13 | Event sourcing or saga with one database | `EventStore\|Saga\b` | an audit table; a local transaction |
| A14 | Decorator or proxy for one use | `new Proxy\(` | inline; middleware |
| A15 | Static utility class | classes with only `static` | module functions |
| A16 | Result and exceptions mixed | PAT-RESULT | one style |

- **C12** interfaces with at most one implementation and no test fake; **C13** abstract classes with at most one subclass;
  **C14** methods that only forward to the same-named method (`rg -U -n --pcre2 "(?:async\s+)?(\w+)\s*\(([^)]*)\)\s*(?::[^{]+)?\{\s*return\s+(?:await\s+)?this\.\w+\.\1\([^)]*\);?\s*\}" src`);
  **C15** impurity in `domain/` (PAT-PURE-FUNCTION); **C16** name patterns (`Factory|Builder|Strategy|Mediator|UnitOfWork|IdentityMap|Dto`, `getInstance`).
  The gate runs them through `kit overdesign`; `knip` reports unused files and exports (knip.dev), not run by the kit.

### Changing existing code

- **TDD-08** · Before changing code with no tests, pin its current behavior with characterization tests in a commit of
  their own that passes on the unchanged code; then change. Procedure: placeholder expectation, run, paste the actual output,
  name the test for what the code does (`characterization:` in the title), keep behavior not yet judged a bug. These tests
  are the declared exception to TDD-03; the card's `@S` tests are still written from the requirement · mechanism: test ·
  michaelfeathers.silvrback.com/characterization-testing
  (`git diff --name-only <base>..<characterization commit>` holds only test files, green on the parent; a later behavior change edits that test in its own commit.)
- **TDD-11** · Refactoring and behavior change go in different commits; each refactoring step keeps the tests green, and a
  preparatory refactor ("make the change easy, then make the easy change") lands first, alone · mechanism: test ·
  martinfowler.com/articles/preparatory-refactoring-example.html; refactoring.com
  (a `refactor` commit adds or edits no `@<ID>-S` test and changes no expectation; the separate commit is `[kit]`.)
- **TDD-12** · What cannot be tested yet is changed through a seam, never a rewrite: new code beside the old, routed per
  slice, the old deleted when nothing calls it — in the same card, or the card names the one that deletes it and the callers
  left · mechanism: static · martinfowler.com/bliki/LegacySeam.html; martinfowler.com/bliki/StranglerFigApplication.html
  (the `dead-code` check catches the unused leftover.)

### Test-first

- **TDD-01** · The scenario list speaks behavior and names no class, table or function; each new test maps to one item ·
  mechanism: lens · newsletter.kentbeck.com/p/canon-tdd
- **TDD-02** · A new test fails for the behavior's reason (`AssertionError`, `expected … received`), never a missing module,
  type or timeout; the symbols it needs exist as stubs · mechanism: test · newsletter.kentbeck.com/p/canon-tdd
- **TDD-03** · Expected values come from the requirement or an independent calculation, never from running the code; a
  snapshot is never the only oracle of a rule; characterization tests (TDD-08) are the one declared exception · mechanism:
  static · newsletter.kentbeck.com/p/canon-tdd (`rg -n "toMatchSnapshot|toMatchInlineSnapshot" test/` reviewed.)
- **TDD-04** · A bug fix starts with a test that reproduces it and fails on the fix's parent commit · mechanism: test ·
  arxiv.org/abs/2510.23761
- **TDD-05** · Mock only edges you do not control whose effects are seen outside (mail, payments, queues); never internal
  call sequences · mechanism: static · testing.googleblog.com/2015/01/testing-on-toilet-change-detector-tests.html (`vi.mock('../…')` each justified.)
- **TDD-06** · Each behavior is tested once, at the lowest level that observes it; e2e covers the journey, not the rules ·
  mechanism: lens · martinfowler.com/articles/practical-test-pyramid.html
- **TDD-07** · Between modules with different owners or deployments, the consumer's contract test runs on the provider ·
  mechanism: test · martinfowler.com/articles/practical-test-pyramid.html §Contract Tests
- **TDD-09** · What has no behavior oracle (layout, aesthetics, copy, config wiring) gets no TDD test: a before/after
  capture, axe and the existing suite · mechanism: probe · martinfowler.com/articles/practical-test-pyramid.html
- **TDD-10** · Cycles are small and even: one scenario per cycle and per commit; a cycle that touches two modules is split ·
  mechanism: static · arxiv.org/abs/1611.05994 (Fucci 2017: the small uniform step explains the benefit.)

### Presentation-only changes

- **LANE-01** · A change is classified presentation-only by a check over the diff, never by the agent's word: an allow-list
  of types and a deny-list of paths and patterns (logic keywords, handlers, hooks, `data-testid`, `href`, `name`, tests,
  `domain|application|data|migrations`, manifests, `.env`, token files) · mechanism: static · tdx.cornell.edu/TDClient/189/Portal/KB/ArticleDet?ID=7719 (ITIL standard change)
- **LANE-02** · Only four types qualify: non-business text, position within the same screen, style using existing tokens,
  an asset replaced with the same role · mechanism: static · ITIL standard change (tdx.cornell.edu glossary)
- **LANE-03** · Out: business text (prices, terms, legal, consent, rule errors), one locale of a translated text, a
  control's accessible name, email/PDF/notification templates, token values or global styles, ids and routes, dependencies,
  config, flags, any line of logic · mechanism: static · w3.org/TR/WCAG22/ §2.5.3
- **LANE-04** · At most 30 changed lines, 3 files and one screen or component · mechanism: static · google.github.io/eng-practices/review/developer/small-cls.html
- **LANE-05** · What stays: the frozen requirement, the whole suite, lint and types, before/after captures at 320 px and
  desktop, axe, contrast when a color changed, keyboard when the order changed · mechanism: probe · dora.dev
- **LANE-06** · No test changes except the changed literal and the accessible-name locator that uses it, in the same commit ·
  mechanism: static · google.github.io/eng-practices/
- **LANE-07** · Escalation is one way: a trigger moves the card to the full method; never back · mechanism: static · ITIL standard change (tdx.cornell.edu glossary)
- **LANE-08** · An open ambiguity takes the card out · mechanism: static · ITIL standard change (tdx.cornell.edu glossary)
- **LANE-09** · The lane is measured as a change category: share of cards, reopen or rework rate (`specs/lane.md`); a
  reopened lane card adds its pattern to the deny-list · mechanism: static · dora.dev/capabilities/working-in-small-batches/

## Stack: node-ts

- Edge: one zod schema per request, env and file in `presentation/` (or `shared/config`); `safeParse`, issues mapped to the
  API's error shape; `z.infer` is the type. A DB read that carries branded ids is a boundary too.
- Brand: `const Email = z.string().email().brand<'Email'>(); type Email = z.infer<typeof Email>;` constructed only through
  `Email.safeParse` (the issue keeps the reason). This is the only brand style.
- Union and exhaustiveness: `type Quote = { kind: 'draft' } | { kind: 'sent'; at: Date }`, `switch (q.kind)` ending in
  `default: { const _x: never = q; throw new Error(\`unhandled ${String(_x)}\`); }`; ESLint
  `@typescript-eslint/switch-exhaustiveness-check` with `requireDefaultForNonUnion: false`.
- Errors: domain errors as a discriminated union returned from `application/`; exceptions for bugs and infrastructure; follow
  the repo when it already uses neverthrow or Effect (ERR-DES-06).
- tsconfig: `strict`, `noUncheckedIndexedAccess`. `exactOptionalPropertyTypes` only after `tsc --showConfig` confirms it.
- Folders: `src/modules/<feature>/{presentation,domain,application,data}/` plus `index.ts`; trees in `reference/structure.md`.
- Architecture test: dependency-cruiser in large repos, the ten-line arrows test in small ones.
- Characterization: the repo's runner (`node:test` or vitest), titles starting `characterization:`; golden output allowed
  only there.

## Stack: dart

- Folders: `lib/features/<feature>/{presentation,domain,data}/` plus `<feature>.dart`; sealed classes for state unions and an
  exhaustive `switch` expression (the compiler rejects a missing case).

## Questions

Yes/no questions the plan judge and `/card` ask through this topic.

- Can two flags of this type both be true?
- Is every validation done before the first write or external call?
- Does one transaction write two aggregates?
- What force does this pattern answer, and in which file?
- Is the old code deleted in this card, or does the card name who deletes it?
- Is extracting a service to its own deployment backed by a reason written in the plan? (ARQ-10)

## Sources

- King, "Parse, don't validate" — https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/
- Fowler, bliki: PresentationDomainDataLayering, DDD_Aggregate, ValueObject, AnemicDomainModel, LocalDTO, Yagni,
  BeckDesignRules, LegacySeam, StranglerFigApplication — https://martinfowler.com/bliki/
- Fowler, PoEAA catalog — https://martinfowler.com/eaaCatalog/ · Domain Event — https://martinfowler.com/eaaDev/DomainEvent.html
- Fowler, Preparatory Refactoring — https://martinfowler.com/articles/preparatory-refactoring-example.html · refactoring.com
- Fowler, Practical Test Pyramid — https://martinfowler.com/articles/practical-test-pyramid.html
- Vernon, "Effective Aggregate Design" I–III — https://www.dddcommunity.org/library/vernon_2011/
- Evans, DDD Reference — https://www.domainlanguage.com/ddd/reference/
- Feathers, "Characterization Testing" — https://michaelfeathers.silvrback.com/characterization-testing
- Bogard, "Vertical Slice Architecture" — https://www.jimmybogard.com/vertical-slice-architecture/
- Rust Book 9.3 — https://doc.rust-lang.org/book/ch09-03-to-panic-or-not-to-panic.html
- Microsoft, exceptions best practices — https://learn.microsoft.com/dotnet/standard/exceptions/best-practices-for-exceptions
- TypeScript Handbook, Narrowing — https://www.typescriptlang.org/docs/handbook/2/narrowing.html · TSConfig — https://www.typescriptlang.org/tsconfig/
- Zod API — https://zod.dev/api
- Norvig, "Design Patterns in Dynamic Languages" — https://norvig.com/design-patterns/ · refactoring.guru — https://refactoring.guru/
- Metz, "The Wrong Abstraction" — https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction
- React docs — https://react.dev/learn/choosing-the-state-structure · MDN Web Components, Iteration protocols — https://developer.mozilla.org/
- Beck, "Canon TDD" — https://newsletter.kentbeck.com/p/canon-tdd · TDFlow — https://arxiv.org/abs/2510.23761 · Fucci et al. 2017 — https://arxiv.org/abs/1611.05994
- Parnas 1972 — https://doi.org/10.1145/361598.361623 · package metrics — https://en.wikipedia.org/wiki/Software_package_metrics · connascence — https://connascence.io/
- Clean Architecture — https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html · fitness functions — https://www.thoughtworks.com/insights/articles/fitness-function-driven-development · dependency-cruiser — https://github.com/sverweij/dependency-cruiser
- Google Testing on the Toilet — https://testing.googleblog.com/ · Google eng-practices — https://google.github.io/eng-practices/ · WCAG 2.2 — https://www.w3.org/TR/WCAG22/ · ITIL standard change (glossary) — https://tdx.cornell.edu/TDClient/189/Portal/KB/ArticleDet?ID=7719 · DORA — https://dora.dev · knip — https://knip.dev
