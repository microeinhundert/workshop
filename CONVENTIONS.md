# Code conventions

`vp check` (format, lint, type check) enforces most of these rules. The rest are review rules: follow them even where no lint rule fires.

## Structure

- Source lives in `src/` and is layered from lowest to highest: `shared` → `features/connections` → `features/drafts` → `features/generations` → `features/results` → `app`. A layer imports only itself and lower layers.
- The architecture is hexagonal. `tooling/architecture.ts` defines each role and what it may depend on, and the `studio/hexagonal-architecture` lint rule enforces it:
  - `model/` is **domain**: types, invariants and ports; it imports only Effect.
  - `lib/` is **application**: Effect services and use cases; it depends on ports, never on adapters. `src/shared/lib/` is the platform-neutral **kernel**.
  - `api/` holds **outbound** adapters (R2, BFL, attachments) implementing ports.
  - `src/app/http` and `src/app/mcp` are **inbound** adapters; `ui/` folders are browser **presentation**.
  - `src/app/worker.ts`, `studio-layer.ts` and `r2-storage.ts` form the **composition** root, the only place that wires adapters to ports.
- Import source modules through the extensionless `@/` alias. Relative imports are allowed only between sibling files in `tests/` and `scripts/`.
- No barrel modules. One primary concern per file; the file name (kebab-case) says what it contains.

## Functions and control flow

- Prefer small, focused functions: at most 40 lines, 12 statements, 4 parameters and nesting depth 3. Extract a named helper instead.
- Every function is an arrow function assigned to a `const` (`const parseCursor = (value: string) => { ... }`). Class methods and `function*` generators passed to `Effect.gen` / `Effect.fn` are the only exceptions.
- Every arrow function has a block body with an explicit `return` (`(value) => { return value.id; }`), never an expression body.
- Guard clauses first, happy path last: handle the exceptional case with an early `return`, then return the normal result. Never `return condition ? a : b`.
- Ternaries are only for small inline values (JSX attributes, object fields). Never nest them.
- Cyclomatic complexity stays at or below 10 per function.
- Keep one empty line between top-level module definitions; only consecutive imports stay grouped.
- One declaration per `const`/`let`. Prefer `const`; never reassign parameters.
- Alphabetize object keys, interface members, named imports and destructuring wherever order carries no meaning.

## Dependencies

- Never write what an installed library already provides. Check `package.json` and the libraries' full APIs (Effect, Remix, Vite+ / Vitest, `@effect/vitest`, `effect/testing`, `remix/component/test`) before writing a helper.
- `tooling/lint/anti-slop/` vendors [anti-slop](https://github.com/dmmulroy/anti-slop) (provenance in its `UPSTREAM.md`); its generic and Effect rules are enabled in full. Parse unknown input at its boundary into owned types instead of passing `unknown` or `object` around, and justify every remaining type assertion with a safety comment.
- The one deliberate exception is `scripts/lib/memory-bucket.ts`, an in-memory R2 subset. Miniflare's Node proxy diverges from real R2 (reading `body` consumes the object), and `@cloudflare/vitest-pool-workers` does not support Vitest 5.

## Effect

- Effect is the standard library. Use its modules instead of native language and Node.js constructs: `Array`, `Record`, `Struct`, `String`, `Number`, `Order` and `Equivalence` for data; `Option` instead of `null`/`undefined` juggling; `Predicate`, `Match` and `Schema` instead of `typeof`/`instanceof` checks and hand-written shape tests; `Schema` JSON codecs instead of `JSON.parse`/`JSON.stringify`; `HashMap`/`HashSet` instead of `Map`/`Set`; `DateTime` and `Clock` instead of `Date`; `Effect.sleep` and `Schedule` instead of timers; `Console` instead of `console`.
- Use Effect's first-party packages at the edges: `effect/http` for HTTP clients and responses, `effect/crypto` for cryptography and secure randomness, `effect/encoding` for Base64 and hex, `FileSystem`/`Path` with `@effect/platform-node` in scripts.
- Native constructs remain only where a platform contract requires them: the Worker's `fetch(request)` entry, Remix components and rendering, Cloudflare bindings, and the R2 stand-in's Promise API.
- Write effectful code with `Effect.gen` / `Effect.fn('Service.operation')(function* () { ... })` and `yield*`, not `pipe(Effect.flatMap(...))` chains. Short combinator tails such as `.pipe(Effect.asVoid)` or `Effect.provide` at a boundary are fine.
- Pure fallible domain logic returns `Result` and is lifted with `domain(() => ...)`.
- Every failure is a typed, tagged error from an `errors` module (built on `Data.TaggedError` via `taggedError`). Never `throw`, `Effect.die` or an untyped `Error` in application code. Defects are reserved for genuine programmer errors at foreign boundaries.
- Model branching over unions with `Match` or exhaustive `switch` statements so a new variant fails to compile.

## Naming and comments

- Names are full words that describe the concept: `generationAccess`, not `access`; `requestId`, not `rid`. Booleans read as predicates (`is*`, `has*`, `should*`); guards that return `Result` are `require*`.
- Module-level constants use `SCREAMING_SNAKE_CASE`.
- Every function and module-level constant, exported or not, has a multiline `/** ... */` block comment that says what it is for (`studio/require-block-comments`). Inline comments explain only a non-obvious _why_.

## Tests

- Tests are TypeScript under `tests/` and run with `vp test`. Import `describe`, `expect`, `it` and `vi` from `vite-plus/test`.
- Test names describe behavior in the third-person present tense (`'reuses the stored result'`). Use `it.each` for input/output tables.
- Use library test utilities first: `@effect/vitest` (`it.effect`, `layer`, `TestClock`), `@effect/vitest/utils` assertions, `effect/testing` and `remix/component/test`. Recurring patterns that no library covers live once in `tests/helpers/`, never as per-file copies.
