# Code conventions

`vp check` (format, lint, type check) enforces most of these rules. The rest are review rules: follow them even where no lint rule fires.

## Structure

- Source lives in `src/` and is layered from lowest to highest: `shared` → `features/connections` → `features/drafts` → `features/generations` → `features/results` → `app`. A layer imports only itself and lower layers; lint rejects anything else.
- Inside a slice, `model/` holds domain types, invariants and ports, `lib/` holds Effect services and use cases, `api/` holds outbound adapters (R2, BFL, attachments), and `ui/` holds Remix components and their styles.
- Import source modules through the extensionless `@/` alias. Relative imports are allowed only between sibling files in `tests/` and `scripts/`.
- No barrel modules. One primary concern per file; the file name (kebab-case) says what it contains.

## Functions and control flow

- Every function is an arrow function assigned to a `const` (`const parseCursor = (value: string) => { ... }`). Class methods and `function*` generators passed to `Effect.gen` / `Effect.fn` are the only exceptions.
- Every arrow function has a block body with an explicit `return` (`(value) => { return value.id; }`), never an expression body.
- Guard clauses first, happy path last: handle the exceptional case with an early `return`, then return the normal result. Never `return condition ? a : b`.
- Ternaries are only for small inline values (JSX attributes, object fields). Never nest them.
- Cyclomatic complexity stays at or below 10 per function; extract a named helper instead.
- One declaration per `const`/`let`. Prefer `const`; never reassign parameters.
- Alphabetize object keys, interface members, named imports and destructuring wherever order carries no meaning.

## Effect

- Write effectful code with `Effect.gen` / `Effect.fn('Service.operation')(function* () { ... })` and `yield*`, not `pipe(Effect.flatMap(...))` chains. Short combinator tails such as `.pipe(Effect.asVoid)` or `Effect.provide` at a boundary are fine.
- Pure fallible domain logic returns `Result` and is lifted with `domain(() => ...)`.
- Every failure is a typed, tagged error from an `errors` module (built on `Data.TaggedError` via `taggedError`). Never `throw`, `Effect.die` or an untyped `Error` in application code. Defects are reserved for genuine programmer errors at foreign boundaries.
- Use Effect's own modules before hand-writing an equivalent: `Array`, `Option`, `Record`, `Match`, `Schema`, `HashSet`, `Duration`, `Schedule`, `Clock`, `Context.Service` and `Layer`.
- Model branching over unions with `Match` or exhaustive `switch` statements so a new variant fails to compile.

## Naming and comments

- Names are full words that describe the concept: `generationAccess`, not `access`; `requestId`, not `rid`. Booleans read as predicates (`is*`, `has*`, `should*`); guards that return `Result` are `require*`.
- Module-level constants use `SCREAMING_SNAKE_CASE`.
- Application code has almost no comments: rename or restructure instead. Shared primitives and services get a one-sentence doc comment on their public API.

## Tests

- Tests are TypeScript under `tests/` and run with `vp test`. Import `describe`, `expect`, `it` and `vi` from `vite-plus/test`.
- Test names describe behavior in the third-person present tense (`'reuses the stored result'`). Use `it.each` for input/output tables.
- Use the fixtures in `tests/helpers/` (`studio()`, `application()`, `png()`) instead of hand-building ports or requests.
