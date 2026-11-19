# Code conventions

`vp check` enforces most rules below: Oxfmt formatting, Oxlint linting with type information, and type checking. Rules marked _review_ have no automated check; reviewers enforce them.

## Module structure

- Source code lives in `src/` and is partitioned into layers, ordered from lowest to highest: `shared`, `features/connections`, `features/drafts`, `features/generations`, `features/results`, `app`. A module may import only from its own layer and from lower layers.
- Every source module has a hexagonal role, derived from its path by `tooling/architecture.ts`. The rule `studio/hexagonal-architecture` rejects imports that violate the role's allowed dependencies or the layer order:

  | Role         | Location                                                                                 | May import                                                                      |
  | ------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
  | domain       | `*/model/`                                                                               | domain, kernel; package `effect`                                                |
  | kernel       | `src/shared/lib/`                                                                        | domain, kernel; package `effect`                                                |
  | application  | `features/*/lib/`, `src/app/studio-service.ts`, `user-data.ts`, `studio-requirements.ts` | application, domain, kernel; package `effect`                                   |
  | outbound     | `*/api/`                                                                                 | domain, kernel, outbound; `effect`, `purejsimage`, Workers types                |
  | contract     | `src/shared/rpc/`                                                                        | contract, domain, kernel; package `effect`; may span layers                     |
  | inbound      | `src/app/http/`, `src/app/mcp/`, `src/app/rpc/`, `src/app/views/`                        | application, contract, domain, inbound, kernel, presentation; `effect`, `remix` |
  | presentation | `*/ui/`, `src/app/ui/`, `src/shared/routes/`                                             | contract, domain, kernel, presentation; `effect`, `remix`                       |
  | composition  | the other modules directly in `src/app/` (`worker.ts`, layers, `r2-storage.ts`)          | any                                                                             |

- Import source modules through the `@/` path alias without file extensions. Tests, scripts and tooling import each other through the package subpath imports `#tests/*`, `#scripts/*` and `#tooling/*`; parent-relative specifiers (`../`) are rejected by `eslint/no-restricted-imports`.
- No re-export modules (barrels). Each file holds exactly one concern, and its kebab-case file name names it (_review_). A concern is one nameable responsibility: one domain concept with its schema and rules, one service or port, one adapter, one component family, one test suite for one module, one test helper. Grab-bag files (`utils`, `common`, `misc`, `types`, `constants`) and unrelated exports side by side are rejected; constants, types and private helpers live with the concern they serve, and shared ones become their own named file. A file is split when it gains a second concern, regardless of its size.

## Functions and control flow

- Function declarations are not used: every function is an arrow function expression bound to a `const` (`eslint/func-style: expression`). Exceptions: class methods and the generator functions passed to `Effect.gen` and `Effect.fn`.
- Arrow functions always have a block body with an explicit `return` statement (`eslint/arrow-body-style: always`).
- Size limits, enforced as errors:

  | Limit                                           | Maximum | Rule                            |
  | ----------------------------------------------- | ------- | ------------------------------- |
  | Cyclomatic complexity per function              | 10      | `eslint/complexity`             |
  | Lines per function (excluding blanks, comments) | 30      | `eslint/max-lines-per-function` |
  | Statements per function                         | 10      | `eslint/max-statements`         |
  | Parameters per function                         | 3       | `eslint/max-params`             |
  | Block nesting depth                             | 2       | `eslint/max-depth`              |
  | Nested callbacks                                | 3       | `eslint/max-nested-callbacks`   |
  | Lines per module (excluding blanks, comments)   | 250     | `eslint/max-lines`              |

  A function or module that exceeds a limit is split into named functions or modules; suppression is not permitted. More than three inputs are passed as one options object. Test files (`*.test.ts`) keep the module limit but are exempt from the per-function line and statement limits because a suite groups its cases in one `describe` callback, and their callback nesting limit is 5 to account for the `describe` and `it` levels; test helpers follow the general limits.

- Exceptional cases return early through guard clauses; the normal result is returned last. A `return` statement never returns a conditional expression (`studio/no-return-ternary`). Conditional expressions are limited to inline values such as JSX attributes or object properties and are never nested (`eslint/no-nested-ternary`).
- Each `const`/`let` statement declares exactly one binding (`eslint/one-var: never`). Bindings are `const` unless reassignment is required; parameters are never reassigned.
- Top-level statements are separated by one blank line; consecutive imports and undocumented single-line bindings may stay grouped (`anti-slop/require-readable-spacing`).
- Object keys, interface and type members, union members, class members, JSX props, named imports and exports and `switch` cases are sorted in natural ascending order (Perfectionist rules). Where order is semantically significant, construct the value from an ordered sequence instead of an object literal.
- In `async` functions, returned promises are always awaited (`typescript/return-await: always`). Type-only imports use `import type`; mixed imports mark types inline (`typescript/consistent-type-imports`).

## Type safety

- TypeScript runs `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`, `noUnusedLocals`, `noUnusedParameters`, `allowUnreachableCode: false` and `allowUnusedLabels: false` (`tsconfig.base.json`).
- Indexed reads return `T | undefined`: read through `Array.head`, `Array.get`, `Record.get` (an `Option`) or destructure a tuple type; in effectful tests lift the `Option` with `Effect.fromOption`. An optional member that may receive an explicit `undefined` declares it (`readonly cursor?: string | undefined`).
- Boundary schemas decode into and encode from domain shapes (_review_): a tool input, RPC payload, HTTP body or stored record is decoded by its `Schema` straight into the value the use case takes, and a domain value is encoded straight through its view or record schema. Defaults (`Schema.withDecodingDefaultKey`), subsets (`mapFields(Struct.pick/omit)`) and extensions (`mapFields(Struct.assign)`) live in the schema; no hand-written mapping functions and no interfaces or types that restate a schema. A view keeps the domain's layout (a nested value stays nested, and a view naming a generation spreads the reference's `draftId`/`requestId` fields), and an absent optional is an absent key, never `null`: every optional field of a domain, view or record schema is `Schema.optionalKey` (or `Schema.OptionFromOptionalKey` for an `Option`, which a clearable field uses), so its Type admits no explicit `undefined`; `Schema.optional` is left to foreign shapes Studio only reads (response headers).
- `noPropertyAccessFromIndexSignature` stays off: it would force bracket access on index-signature types such as JSON Schema documents and Remix route params without adding safety.

## Immutability

Data is immutable: a value is never changed after construction; a change produces a new value. Lint enforces this at the type level and at every write site.

- Type declarations are read-only (`studio/readonly-types`, autofixable): property and index signatures of interfaces and object type literals carry `readonly`; array and tuple types are `readonly T[]` and `readonly [A, B]`. `Array<T>` is fixed to `ReadonlyArray<T>`, which `typescript/array-type` (`readonly: 'array'`) normalizes to `readonly T[]`. Ambient module declarations (`declare module`, `declare global`, `declare namespace`) are exempt because they mirror types owned by another package. Where a dependency's signature still demands a mutable array, the value is typed `Types.Mutable<readonly T[]>` at that boundary.
- Values are never modified in place (`studio/no-mutation`). The rule rejects assignments, compound assignments and `++`/`--` whose target is an object member (`a.b`, `a[i]`); the `delete` operator; `Object.assign`, `Object.defineProperty`, `Object.defineProperties`, `Object.setPrototypeOf` and their `Reflect` counterparts unless the first argument is a fresh object, array or `new` expression; and the in-place array methods `push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, `fill` and `copyWithin`. Derive new values with spread syntax, Effect's `Array`, `Record` and `Struct` modules (`Struct.omit` instead of `delete`), or the ECMAScript copying methods (`toSorted`, `toSpliced`, `with`).
- Two forms are not mutations and stay allowed: assignments to `this.field` inside a class constructor, which initialize the instance before it is observable, and calls on imported modules (`Array.reverse(items)`, `MutableRef.set(ref, value)`), which are function calls rather than writes to the receiver.
- State that must change over time lives in an explicit Effect container whose module functions perform the update: `Ref` or `SubscriptionRef` in effectful code, `MutableRef`, `MutableHashMap` or `MutableList` in synchronous callbacks. A class that replaces its snapshot holds it in a `readonly` `MutableRef` field, or returns a new instance.
- Remix component state is no exception: a component's setup closure creates its state with `MutableRef.make(initial)` and replaces it with a fresh value (`MutableRef.update(state, (current) => ({ ...current, isBusy: true }))`) before calling `handle.update()`. DOM element references captured by `ref` callbacks are stored the same way.
- Supporting built-in rules: `eslint/no-param-reassign` with `props: true` (no writes through parameters), `eslint/prefer-const`, `typescript/prefer-readonly` (private class members that are never reassigned are `readonly`), `typescript/no-dynamic-delete`, `unicorn/no-array-sort` and `unicorn/no-array-reverse` with `allowExpressionStatement: false`, `unicorn/no-immediate-mutation` and `oxc/no-accumulating-spread`.
- `typescript/prefer-readonly-parameter-types` stays disabled: it requires every parameter type to be deeply read-only, including types the project cannot change (`Uint8Array`, `Request`, `Response`, Effect data types and containers, Remix `Handle`, ESTree nodes), so it reports parameters whose own declarations are already read-only. `studio/readonly-types` gives the precise signal at the declaration site instead.

## Dependencies

- Do not reimplement functionality that an installed package provides. Before adding a helper, check `package.json` and the exports and documentation of the installed packages (_review_).
- `tooling/lint/anti-slop/` holds the [anti-slop](https://github.com/dmmulroy/anti-slop) rule sets as project-owned code: rewritten to these conventions with unchanged behavior, tested in `tests/lint/anti-slop/`, and checked like all other code. `UPSTREAM.md` records the upstream base commit, the deviations and how to merge upstream updates (the `install-anti-slop` skill's three-way merge). All of its generic and Effect rules are enabled. Untrusted input is parsed into owned types at the boundary where it enters the system, so functions do not accept `unknown` or `object` parameters. Every remaining type assertion carries a comment that justifies its safety.
- `scripts/lib/memory-bucket.ts`, an in-memory implementation of the R2 API subset the Worker uses, is the one intentional hand-written substitute; tests run the R2 adapters over it (the application harness uses `R2Generations` on a `MemoryBucket`) instead of hand-writing repository doubles that restate their rules. Miniflare's Node.js R2 proxy diverges from R2 semantics (reading `body` consumes the object), and `@cloudflare/vitest-pool-workers` supports only Vitest 4.

## Effect

- Effect modules replace ECMAScript built-ins, Web APIs and Node.js APIs:

  | Concern                     | Use                                                                     | Instead of                                        |
  | --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- |
  | Collections and primitives  | `Array`, `Record`, `Struct`, `String`, `Number`, `Order`, `Equivalence` | prototype methods and manual loops                |
  | Absence                     | `Option`                                                                | `null`/`undefined` checks                         |
  | Runtime type tests          | `Predicate`, `Match`, `Schema.is`, Schema decoding                      | `typeof`, `instanceof`, hand-written shape checks |
  | JSON                        | Schema codecs (`Schema.fromJsonString`)                                 | `JSON.parse`, `JSON.stringify`                    |
  | Hash-based collections      | `HashMap`, `HashSet`, `MutableHashMap`                                  | `Map`, `Set`                                      |
  | Time                        | `DateTime`, `Clock`, `Duration`                                         | `Date`, numeric milliseconds                      |
  | Scheduling                  | `Effect.sleep`, `Schedule`                                              | `setTimeout`, polling loops                       |
  | Output                      | `Console`, `Effect.log*`                                                | `console`                                         |
  | HTTP                        | `effect/http` (`HttpClient`, `HttpServerResponse`, `Headers`)           | `fetch`, hand-built `Response` and headers        |
  | Cryptography and randomness | `effect/crypto` (`Aead`, `SecureRandom`)                                | `crypto.subtle`, `crypto.randomUUID`              |
  | Binary encodings            | `effect/encoding` (`Base64`, `Hex`), `Schema.Uint8ArrayFromBase64`      | `atob`, `btoa`, manual hex parsing                |
  | File system (scripts)       | `FileSystem`, `Path` with `@effect/platform-node`                       | `node:fs`, `node:path`                            |

- Effect's strict lint preset (`@effect/tsgo`, rules `effecttsgo/*`) is enabled in full, except `unstable-api-usage` and `api-stability-leak` (the unstable `effect/http`, `effect/rpc` and `effect/ai` modules are adopted deliberately and pinned exactly) `unnecessary-arrow-block` (contradicts the block-body rule above) and `missing-pipeable-signature` (data-first/data-last overloads via `Function.dual` serve pipeable library modules; Studio's operations are called directly, and the overloads would double every exported signature). Oxlint's `unicorn/throw-new-error` is off: it flags any call to a name ending in `Error`, including the `Schema.TaggedError<X>()(…)` class heritage, and TypeScript already rejects calling a class without `new`. Oxlint's `typescript/promise-function-async` is off: it requires `async` on every Promise-returning function, which Effect's `async-function` rule forbids; Promise thunks at foreign boundaries (`Effect.promise`, `Effect.tryPromise`) stay plain arrow functions. For the same reason `promise/prefer-await-to-then` and `promise/valid-params` are off: they read `Effect.catch(effect, f)` as a Promise `.catch` call and recommend `await`.
- Native constructs are permitted only where an external interface requires them: the Worker `fetch(request, env)` entry point, Remix component and rendering APIs, Cloudflare bindings, byte-level parsing of `Uint8Array`/`DataView`, and the Promise-based API of the R2 stand-in.
- Effectful code is written with `Effect.gen` and with `Effect.fn('Service.operation')` (traced) or `Effect.fnUntraced`, using `yield*`. Do not chain `Effect.flatMap` through `pipe`, and do not write functions that only wrap and return an `Effect.gen`; a short combinator suffix (`.pipe(Effect.asVoid)`, `Effect.provide` at a boundary) is acceptable.
- Pure, fallible domain logic returns `Result` and is lifted into an effect with `domain(() => …)`.
- Every failure is a value of a tagged error class declared in an `errors` module and travels in the error channel. Application code never uses `throw`, `Effect.die` or untagged `Error`; defects are reserved for programmer errors at foreign-API boundaries.
- Configuration is read with `Config` (secrets with `Schema.Redacted`), never from the Worker `env` record directly; the request context provides the `ConfigProvider` over the request's bindings. Logging uses `Effect.log*` with `Effect.annotateLogs` fields, never hand-built JSON event objects; a log entry's message names the event and its annotations carry ids, states and sizes, never messages, URLs, payloads or secrets. Unexpected failures are reported with `ErrorReporter.report`. Use cases announce state changes by publishing an event on their slice's domain event bus (`ConnectionEvents`, `GenerationEvents`), never by logging them.
- Branching over a tagged union uses `Match` (ending in `Match.exhaustive`) or an exhaustive `switch`, so that adding a variant is a compile-time error.

## Components and styling

- One component per `.tsx` file, named after it in kebab case; a file holds several components only when they share a name prefix (_review_). Helpers that return JSX are components. Labels, counts, states, URLs and validation live in the slice's `model/` or `lib/` and are unit-tested there; `ui/` modules render and wire events.
- Components integrate Effect only through `src/shared/ui/`: `useAtom`, `useQuery` and `useState` (`component-atoms.ts`) for state, `PreviewImage` (`preview-image.tsx`) for preview images and `useLoadFailure` (`load-failure.ts`) for other image fallbacks, `onEvent`, `onSubmit` and `preventDefault` (`component-programs.ts`) and `mutate` (`atom-mutation.ts`) for behavior, `useTrackedMutation` (`tracked-mutation.ts`) for a mutation whose progress the component shows, and Remix mixins such as `modal`. Components never call `Effect.run*`, `addEventListener` or `fetch` (_review_).
- Each component styles itself with `<component>.module.css` next to it, imported as a default class map (`import styles from '…/x.module.css'`) and applied with `class={styles.name}`; `classNames(...)` joins optional classes. Rules use only the custom properties of `src/shared/ui/tokens.module.css` for color, type, spacing, sizes, radius, elevation, motion and layering (_review_); media queries use the named breakpoints of `src/shared/ui/breakpoints.module.css` (`@value tablet from '#breakpoints';`, then `@media tablet`), because custom properties cannot be used in media conditions; a script that needs a media condition (an image's `sizes`) imports the same `@value`s from the breakpoints module. A dynamic value reaches CSS as a typed custom property through the `style` prop, never as a style string.
- Class-name typings (`*.module.css.d.ts`) are generated by `vite-css-modules`, git-ignored and refreshed by `npm install`, `npm run check`, `vp dev` and `vp build` (`npm run css:types` refreshes them on demand). Referencing a class a module does not define is a type error.

## Naming and documentation

- Identifiers are unabbreviated words naming the concept (`generationAccess`, not `access`; `requestId`, not `rid`), at least two characters long (`eslint/id-length`). Service and port bindings use the camel-cased name of their tag (`Generations` → `generations`).
- Data fields are camelCase on the domain and on every wire and storage shape the Studio owns: every field of a `Schema` Type (domain values, records, views, inputs, error fields), of a plain data value built from one (a storage `Page`, a link context) and of the MCP tool parameters and results, RPC payloads, HTTP JSON bodies, query and route parameters, form fields, stored R2 records and log annotations uses one camelCase name (`draftId`, `requestId`, `submittedPrompt`, `imageNumber`, `hasPerson`), so an own boundary maps no keys. A field has one name on both sides; a wire never renames a field only to describe it. Foreign contracts keep the names their owner defines (BFL bodies such as `polling_url` and `aspect_ratio`, BFL's prompt layout rows `src_bbox`/`tgt_bbox`, the ChatGPT host's native file `download_url`/`file_id`, `_meta` and `openai/*` keys, MCP/JSON-RPC protocol fields, OAuth and HTTP standard names, R2 `httpMetadata`, `effect/rpc` frames) and are mapped only in their adapter: `Schema.encodeKeys` appears only at such a foreign seam (`BflAcceptedSubmissionSchema`: `encodeKeys({ bflId: 'id', pollingUrl: 'polling_url' })`). Variables, parameters, functions and the members of services, ports and option bags are camelCase too.
- Boolean values and predicates start with `is`, `has` or `should`. Functions that validate and return a `Result` start with `require`.
- Module-scope constants holding data (strings, numbers, lookup tables, lists) use `SCREAMING_SNAKE_CASE`. Functions, effects, schemas and classes use their conventional casing.
- Every function and module-scope constant, exported or not, is preceded by a multi-line JSDoc block comment stating its purpose (`studio/require-block-comments`). Inline comments only explain a non-obvious reason.
- A component's props interface is documented as `Props of {@link Component}: …` followed by what its fields carry, in one sentence (_review_).

## Tests

- Tests are TypeScript modules under `tests/`, executed by `vp test` (Vitest). Import `describe`, `expect`, `it` and `vi` from `vite-plus/test`, or `it` from `@effect/vitest` for effectful tests.
- Tests mirror `src/` paths: the tests of `src/<path>/<module>.ts(x)` live in `tests/<path>/<module>.test.ts`; a further suite that would push it past the module limit is `<module>.<aspect>.test.ts`. Tests that drive a whole inbound adapter end to end through the Worker live in its directory under `tests/app/` (`mcp/`, `http/`, `rpc/`), named by behavior; application use cases run against `src/app/studio-service.ts` are `tests/app/studio-service[.<aspect>].test.ts`. Tests of `tooling/lint/` mirror it under `tests/lint/`, and tests of the codebase as a whole (dependency graph, deployment artifact) live in `tests/codebase/`.
- Test names state the observable behavior in the third-person present tense (`'reuses the stored result'`). Input/output tables use `it.each`.
- Prefer library test utilities: `@effect/vitest` (`it.effect`, `layer`), the `@effect/vitest/utils` assertions, `effect/testing` (`TestClock`, `TestConsole`) and `remix/component/test`. Setup that recurs across suites and has no library equivalent lives in exactly one module under `tests/helpers/`.
- Component tests that run programs render with `renderScoped` (`tests/helpers/component-views.ts`), so the component is removed even when an assertion fails, and wait for the page's observable outcome with `click`, `interact` or `settled` instead of fixed sleeps; an assertion that something did not happen first waits with `quiet`. These helpers wait on real time, so their tests use `it.live`. Synchronous render tests register `onTestFinished(view.cleanup)` right after `render`.
