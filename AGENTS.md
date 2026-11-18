# Agent guide

These are the owner's standing principles for this repository. Follow them for every change. [CONVENTIONS.md](CONVENTIONS.md) holds the detailed code rules, [ARCHITECTURE.md](ARCHITECTURE.md) the system design. When the owner states a new principle, add it here.

## Project

- This is a greenfield project. Behavior, wire formats and storage layouts may change whenever that makes the code better; there is no legacy data or compatibility to preserve.
- The goal is a perfectly efficient, consistent and beautiful codebase: visually pleasing, readable by humans, with clear and consistent naming.

## Libraries first

- Never build something yourself that an installed library already provides. Every line written unnecessarily is a defect.
- Effect is the standard library. Replace native language and Node.js constructs and standard-library functions with their Effect equivalents, and use Effect's first-party packages (`effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai`, `effect/crypto`, `effect/encoding`, `@effect/platform-node`, …) to their fullest, including advanced patterns: services and layers, `Schema` as the single source of truth, `Schema.TaggedError`, `Redacted`, `Config`, `Schedule`, `Stream`, `RequestResolver`, `LayerMap`, `ManagedRuntime`, `PubSub`, observability.
- Remix is the web framework, used to its fullest in the same way: routing, middleware, responses, headers, forms and components come from Remix packages, not hand-written code.
- Remote data in the Remix app goes through `effect/rpc`. The client-side data layer is modeled on what Effect RPC provides (`AtomRpc` / `Reactivity`), bound to Remix component handles, similar in spirit to TanStack Query.

## Code

- Use Vite+ (`vp`) for formatting, linting, type checking and tests; the configuration in `vite.config.ts` is strict and enforced.
- Strict hexagonal architecture, enforced by the custom Oxlint plugin in `tooling/lint/`.
- Small, focused functions; cyclomatic complexity below 10.
- Arrow functions everywhere, always with a block body and an explicit `return`.
- Early returns for the exceptional case, happy path last. Avoid ternaries where an early return can be written, and never nest ternaries.
- `Effect.gen` / `Effect.fn` everywhere; typed, tagged errors throughout.
- Every function and module-level constant, exported or not, has a multiline `/** ... */` block comment.
- One empty line between top-level module definitions: let the code breathe.
- Sorted keys and members (Perfectionist), and the vendored [anti-slop](tooling/lint/anti-slop/UPSTREAM.md) rules, stay enabled in full.

## Tests

- Take full advantage of the Effect and Remix test utilities (`@effect/vitest`, `effect/testing`, `remix/component/test`, `RpcTest`).
- Build focused helpers in `tests/helpers/` for recurring patterns that no library covers; never copy a helper into individual test files.

## Process

- Before adopting libraries or patterns, research the installed versions' own documentation (`node_modules/effect/AGENTS.md` and `ai-docs/`, `node_modules/remix/INDEX.md` and `guides/`), then always run a second, independent research and audit pass to find more that can be used natively.
- After implementing, audit again for remaining hand-written code that a library covers.
- Gate every change on `npm run check` (format, lint, types, build and the full test suite).
