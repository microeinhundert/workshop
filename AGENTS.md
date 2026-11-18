# Agent guide

Standing requirements from the repository owner. They apply to every change. [CONVENTIONS.md](CONVENTIONS.md) specifies the code rules and the tooling that enforces them; [ARCHITECTURE.md](ARCHITECTURE.md) describes the system. Record every new requirement the owner states in this file.

## Project status

- The project is greenfield: no deployed data, clients or integrations depend on the current behavior, wire formats or storage layout. Breaking changes to any of them are permitted when they improve the design. Do not add compatibility shims, migrations or legacy fallbacks.
- Optimize for maintainability: minimal code size, a single idiomatic way to express each concept, consistent naming, and code that a reader understands without context.

## Dependency policy

- Do not implement functionality that an installed dependency already provides. Before writing a helper, search the dependency's exports and documentation. Unneeded code is treated as a defect.
- Effect 4 is the standard library. Express data manipulation, control flow, concurrency, time, I/O, configuration and error handling with Effect modules instead of ECMAScript built-ins, Web APIs or Node.js APIs. Use the first-party packages that ship with `effect` (`effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai`, `effect/crypto`, `effect/encoding`, `effect/testing`) and `@effect/platform-node`, including their advanced facilities: services and layers, `Schema` as the single source of truth for types and codecs, `Schema.TaggedError`, `Redacted`, `Config`, `Schedule`, `Stream`, `RequestResolver`, `LayerMap`, `ManagedRuntime`, `PubSub` and tracing.
- Remix 3 is the web framework. Routing, middleware, request parsing, response construction, header handling and UI components use Remix packages, under the same no-reimplementation rule.
- Browser-to-server data access uses `effect/rpc`: an `RpcGroup` defines the contract, the Worker serves it and the browser calls it through `RpcClient`. Client-side caching, refetching and invalidation build on `effect/reactivity` (`AtomRpc`, `Reactivity`), bound to the Remix component lifecycle (`Handle`), comparable in scope to TanStack Query.

## Code requirements

- Tooling: Vite+ (`vp`) runs formatting (Oxfmt), linting (Oxlint, type-aware), type checking and tests (Vitest). Lint rules are errors; do not disable or downgrade them to make a change pass.
- Architecture: strict hexagonal (ports and adapters) layering, enforced by the custom Oxlint rule `studio/hexagonal-architecture`.
- Functions: arrow function expressions only, each with a block body and an explicit `return`. Every function is single-purpose and within the lint-enforced size limits: cyclomatic complexity ≤ 10, ≤ 30 lines, ≤ 10 statements, ≤ 3 parameters, nesting depth ≤ 2; modules ≤ 300 lines. Code over a limit is split, never suppressed.
- Control flow: guard clauses with early returns handle exceptional cases, and the normal result is returned last. Do not return conditional expressions; never nest them.
- Effects: write effectful code with `Effect.gen` and `Effect.fn`. Every failure is a typed, tagged error value in the error channel.
- Documentation: every function and every module-scope constant, exported or not, has a multi-line JSDoc block comment (`/** … */`).
- Layout: one blank line separates top-level statements (enforced by `anti-slop/require-readable-spacing`).
- Ordering and quality rules stay enabled in full: Perfectionist sorting rules and the vendored [anti-slop](tooling/lint/anti-slop/UPSTREAM.md) rule sets.

## Testing requirements

- Use the test utilities of the libraries in use: `@effect/vitest` (`it.effect`, `layer`), `effect/testing` (`TestClock`, `TestConsole`), `remix/component/test` and `RpcTest`.
- Factor recurring test setup that no library covers into single-purpose modules under `tests/helpers/`; do not duplicate helpers across test files.

## Workflow

- Research before adopting a library feature or pattern. Use the documentation of the installed versions (`node_modules/effect/AGENTS.md`, `node_modules/effect/ai-docs/`, `node_modules/remix/INDEX.md`, `node_modules/remix/guides/`), then run a second, independent research pass that looks for further native replacements the first pass missed.
- After implementing, audit the result for remaining hand-written code that a dependency covers.
- A change is complete only when `npm run check` passes: format check, lint, type check, build and the full test suite.
