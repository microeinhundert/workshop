# Agent guide

Standing requirements from the repository owner. They apply to every change. Lint (`vp check`) enforces every code rule a check can see, and [CONVENTIONS.md](CONVENTIONS.md) holds only the conventions no check enforces; [ARCHITECTURE.md](ARCHITECTURE.md) states the general architecture rules only; what a single module does belongs in its JSDoc, its tests and the package READMEs. Record every new requirement the owner states in this file.

## Project status

- The project is greenfield: no deployed data, clients or integrations depend on the current behavior, wire formats or storage layout. Breaking changes to any of them are permitted when they improve the design. Do not add compatibility shims, data migrations or legacy fallbacks; a schema change appends a migration to `SCHEMA_MIGRATIONS` (ARCHITECTURE.md, "Database schema").
- Runtime: the application is a ChatGPT site deployed as a Cloudflare Worker. Code under `src/`, and under `src/` of the workspace packages the Worker bundles (`@studio/ui`, `@studio/icons`), targets the Workers runtime and uses Web-standard and Workers APIs (bindings such as R2) through Effect; it never imports Node.js modules. Node.js runs only the local tooling in `scripts/`, `tooling/` and `tests/` and the build and test packages (`@studio/vite-plugins`, `@studio/sites-vite-plugin`, `@studio/architecture-lint`, `@studio/test-kit`). Local execution should use workerd (Miniflare) wherever a faithful Workers runtime matters.
- Optimize for maintainability: minimal code size, a single idiomatic way to express each concept, consistent naming, and code that a reader understands without context.
- Readability is the primary quality goal: in the owner's words, the code should read like a poem to humans. Concretely, every module reads top to bottom as a narrative of small named steps; identifiers are chosen so that each line states its intent without needing the surrounding code; modules of the same role share one structure and rhythm (constants, types, private steps, exported operations); and incidental mechanics are pushed into well-named helpers or library calls so that the remaining code expresses only domain intent.

## Dependency policy

- Keep every dependency on its latest stable release, pinned exactly; upgrade toolchain companions together (`vite-plus` with its `vite` alias and `vitest` override, `@effect/tsgo` with the TypeScript and Oxlint versions it supports). Pre-release versions are not used.
- Do not implement functionality that an installed dependency already provides. Before writing a helper, search the dependency's exports and documentation. Unneeded code is treated as a defect.
- Effect 4 is the standard library. Express data manipulation, control flow, concurrency, time, I/O, configuration and error handling with Effect modules instead of ECMAScript built-ins, Web APIs or Node.js APIs. This holds when modernizing too: a newer runtime or ECMAScript feature is adopted only where no Effect module covers the job, and an Effect primitive stays. Use the first-party packages that ship with `effect` (`effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai`, `effect/crypto`, `effect/encoding`, `effect/testing`) and, for local tooling only, `@effect/platform-node`, including their advanced facilities: services and layers, `Schema` as the single source of truth for types and codecs, `Schema.TaggedError`, `Redacted`, `Config`, `Schedule`, `Stream`, `RequestResolver`, `LayerMap`, `ManagedRuntime`, `PubSub` and tracing.
- Remix 3 is the web framework. Routing, middleware, request parsing, response construction, header handling and UI components use Remix packages, under the same no-reimplementation rule.
- Browser-to-server data access uses `effect/rpc`: an `RpcGroup` defines the contract, the Worker serves it and the browser calls it through `RpcClient`. Client-side caching, refetching and invalidation build on `effect/reactivity` (`AtomRpc`, `Reactivity`), bound to the Remix component lifecycle (`Handle`), comparable in scope to TanStack Query.

## Code requirements

- Tooling: Vite+ (`vp`) runs formatting (Oxfmt), linting (Oxlint, type-aware), type checking and tests (Vitest). Effect's language service (`@effect/tsgo`) adds its strict rule preset: lint runs through `effect-tsgo --tsrs-lint vp lint` (the `lint` script, which `npm run check` runs as a Turborepo task), and `tsc` and editors are patched by `npm install` in the repository root. Lint rules are errors; do not disable or downgrade them to make a change pass.
- Architecture: strict hexagonal (ports and adapters) layering, enforced by the custom Oxlint rule `site/hexagonal-architecture`.
- One concern per file: every file in `src/`, `tests/`, `scripts/` and `tooling/` holds exactly one concern, and its file name names it. A concern is one responsibility a reader can name in a few words: one domain concept with its schema and rules, one service or port, one adapter, one component (or one same-prefix component family), one test suite for one module, one test helper. Never mix two concerns in one file: no grab-bag modules (`utils`, `helpers`, `common`, `misc`, `types`, `constants`), no unrelated exports side by side, and no constants, types or helpers parked in a file because a caller happens to be there. Constants, types and private helpers live in the file of the concern they serve; when two concerns need them, they become their own named concern. Split a file the moment it starts to hold a second concern, not only when it reaches the size limit.
- Functions: arrow function expressions only, each with a block body and an explicit `return`. Every function is single-purpose and within the lint-enforced size limits: cyclomatic complexity ≤ 10, ≤ 30 lines, ≤ 10 statements, ≤ 3 parameters, nesting depth ≤ 2; modules ≤ 250 lines (in `*.test.ts` files the callback of a suite is exempt from the line and statement limits and may nest five callbacks deep, see CONVENTIONS.md). Code over a limit is split, never suppressed.
- Control flow: guard clauses with early returns handle exceptional cases, and the normal result is returned last. Do not return conditional expressions; never nest them.
- Immutability: data is never mutated in place. Interface and object type members, arrays and tuples are declared `readonly` (`studio/readonly-types`); member writes, `delete`, in-place array methods and `Object.assign` on existing objects are rejected (`studio/no-mutation`); state that changes over time lives in an Effect container (`Ref`, `MutableRef`, `MutableHashMap`).
- Effects: write effectful code with `Effect.gen` and `Effect.fn`. Every failure is a typed, tagged error value in the error channel.
- Wire shapes: a `Schema` owns every shape that crosses a boundary — MCP tool inputs and outputs, RPC payloads and errors, HTTP JSON and form bodies, and persisted database records. Values are decoded and encoded through that schema at the boundary, and the boundary's types are the schema's types.
- Types: data shapes come from their `Schema` (`typeof X.Type`, narrowed with `Omit`/`Pick` or `mapFields`); do not write DTO interfaces that restate an existing schema. Never derive a type with `ReturnType<…>` (`studio/no-return-type`): a function whose result other code names declares that result as a named interface or type alias and annotates its return type with it, a parameter is typed by the members it reads (or a generic over them), and a library's or schema's own exported type is reused (`RenderResult`, `LoadModule`, `typeof XSchema.Type`). An effect value's success stays inferred (`Effect.Success<typeof program>`), and a service's operations are its shape (`(typeof Service)['Service']`).
- Services: one definition pattern, enforced by `studio/consistent-service-definition`. A service its module implements infers its shape from the `make` it passes (`Context.Service<Self>()(id, { make })`, `static readonly layerNoDeps = Layer.effect(this, this.make)`); a port, a request value or a pure service names its shape with an interface (`Context.Service<Self, Port>()(id)`) and is implemented with `Self.of({ … })` or by an adapter class that `implements` the port. Never an inline object type and never `Effect.Success<typeof make>` as the shape.
- Documentation: every function, method, class, interface, type alias, enum and module-scope constant, exported or not, has a multi-line JSDoc block comment (`/** … */`).
- Layout: one blank line separates top-level statements (enforced by `studio/require-readable-spacing`).
- Type safety: no unsafe code. Type assertions (`as`, `<T>`), non-null assertions, `any`, unchecked index access, `@ts-ignore`/`@ts-expect-error` and untyped JSON are not used in source or tests; untrusted data, including test responses, is decoded through its `Schema`. Where a library type forces a gap, close it with a decoder or a typed adapter, never with a cast.
- Design smells: avoid feature envy (a function that mostly reads another module's data belongs in that module) and data clumps (values that travel together become one named Schema or type). For every piece of Effect and Remix code, ask whether a framework primitive replaces it fully or partly, and whether it can be shortened without losing behavior; prefer the primitive and the shorter form.
- Ordering and quality rules stay enabled in full: the Perfectionist sorting rules listed in the shared preset (`STUDIO_LINT` in [`../../packages/oxlint-config/src/studio-lint.ts`](../../packages/oxlint-config/src/studio-lint.ts); imports are sorted by Oxfmt instead), the Studio's house rules (the `studio` Oxlint plugin of `@studio/oxlint-config`, [`../../packages/oxlint-config/`](../../packages/oxlint-config/)) and the Site's own rule (the `site` Oxlint plugin in `tooling/lint/`, built with [`@studio/architecture-lint`](../../packages/architecture-lint/README.md)), which the project owns: they follow these requirements like all other code and are tested like it.

## Composition workflow

- A clear completed-image change request runs one revision operation through child creation, full-plan save, same-child submission, polling, pixel inspection and child-result delivery. Prepared/saved revision status or a Ready parent never fulfills the requested child. Preserve holds, explicit preparation-only work, original references, mode, stable IDs and correction budgets; source groupCount does not request multiple new revisions.

- Reduce chat context by using image-free owned-draft state for routine checks, retaining pixel reads for first/changed/missing visual context, and emitting compact bounded polling output. Actual new-chat recovery is read-only for existing jobs; never infer fresh paid intent, absence of submission or a reset correction budget from a handoff or lost context. A plugin cannot raise host chat limits.

- Chat progress uses ChatGPT’s actual native segmented stepper with six segments and visible labels disabled, using the host’s supplied component schema. Never imitate it with characters, HTML/CSS or boxes; omit it when unavailable and continue the task. Ordinary task headings/status remain. Active Pending/Reasoning/Generating polls continue on the same IDs without a Continue waiting/Resume waiting gate; only an actual interruption or user stop permits recovery UI.

- Continue available Studio work after every answer/tool result in the active turn; end only at a real user decision, completed task, explicit hold/stop, observed blocker or host boundary. Internal saves and unsubmitted statuses are not terminal replies. Preserve original render intent and stable IDs without creating new paid authorization.

- Retain a saved generation mode across reads/resumes and reference changes; ask it only while genuinely unanswered. Surprise me uses catalog-valid batched creative answers and a complete saved plan, followed by the already-authorized submission; actual tool/decision blockers are reported precisely.

- Ask for the scene photo and person photo on separate screens, one current-photo card each; verify the scene save before asking for the person. Reuse already supplied files without redundant uploads.
- Saved reference pixels and generated inspection pixels must reach the host image sink through structured-only tool projections, retaining private ownership controls and metadata without placing bytes in textual summaries. Verification edits require an exposed purpose-capable tool; never bypass a missing capability with an omitted or fabricated argument.

- After saving scene and person images, ask the generation mode using exactly Surprise me, Walk through, and Walk through and verify. Surprise me delegates creative answers; Walk through keeps the staged questionnaire. Verification mode automatically inspects and corrects the output with at most five additional paid attempts per requested composition, stopping earlier when it meets the prompt. Show the paid retry limit before selection, preserve versions, and reuse existing job IDs on uncertain responses.

## Frontend requirements

- A thin, Effect-based frontend framework on top of Remix lives in the workspace package [`@studio/ui`](../../packages/ui/README.md) (`packages/ui/`) and is the only way components integrate the two libraries. It binds Effect to the Remix component lifecycle (`Handle`): component state lives in atoms or Effect containers and re-renders through `handle.update()`; event handlers are Effect programs run by the framework on the component's runtime and interrupted with the component (`handle.signal`); remote data comes from the `effect/rpc` + `effect/reactivity` data layer. Components never call `Effect.run*`, `addEventListener` or `fetch` themselves.
- Components: one component per file; a file may hold several components only when they share the same name prefix (for example `ViewerSlide` and `ViewerSlideArrow`). UI modules (`ui/`) render and wire events; business logic (deriving labels, counts, states, URLs, validation) belongs in the feature's `lib/` or `model/` and is unit-tested there.
- Styling: a design system of CSS custom properties (design tokens for color, typography, spacing, radius, elevation, motion) in one shared tokens stylesheet; each component styles itself with a real CSS module (`<component>/<component>.module.css`) in the component's own directory that uses only token variables, never raw values. Class names are type-checked without casts or hand-written declarations (generated typings), and the same scoped names apply to the server render and the browser bundle. Stylesheets reach the page through the platform and Remix (`<link rel="stylesheet">` with the CSP nonce, asset URLs from the build), not hand-written style plumbing.

## Testing requirements

- Use the test utilities of the libraries in use: `@effect/vitest` (`it.effect`, `layer`), `effect/testing` (`TestClock`, `TestConsole`), `remix/component/test` and `RpcTest`.
- Factor recurring test setup that no library covers into single-purpose modules: under `tests/helpers/` when it knows the Site, in [`@studio/test-kit`](../../packages/test-kit/README.md) when it knows nothing of the Site; do not duplicate helpers across test files.
- Test behavior through public surfaces at the level where it lives: domain rules and `lib/` logic with fast unit and property tests (`it.prop` with Schemas), adapters against their ports, components with `remix/component/test`, and the Worker end to end only for routing, security and wire contracts. Each test states one behavior in its name; avoid tests that only restate an implementation, assert on incidental formatting, or duplicate coverage from another level.
- Tests specify only the current intended behavior, never a previous one. A test does not reproduce, contrast with or guard against how the code used to behave: no regression framing in names or fixtures (such as "instead of reusing stale exports", "no longer re-encodes", "old" and "new" versions of a value), no assertions that a removed behavior, module or message is absent, and no comparisons against a value read before the action when the intended result can be stated directly. When behavior changes, rewrite the affected tests to state the new behavior.

## Workflow

- Research before adopting a library feature or pattern. Use the documentation of the installed versions (`node_modules/effect/AGENTS.md`, `node_modules/effect/ai-docs/`, `node_modules/remix/INDEX.md`, `node_modules/remix/guides/`), then run a second, independent research pass that looks for further native replacements the first pass missed.
- After implementing, audit the result for remaining hand-written code that a dependency covers.
- Catch antipatterns mechanically. For every antipattern that is easily detectable in the syntax tree (a banned call, a naming mismatch, a missing wrapper), implement a house rule in the `studio` Oxlint plugin of [`@studio/oxlint-config`](../../packages/oxlint-config/README.md) (one file per rule in `packages/oxlint-config/src/rules/`, registered in `packages/oxlint-config/src/studio-plugin.ts`, with a `RuleTester` suite in `packages/oxlint-config/tests/rules/`), enable it as an error in `packages/oxlint-config/src/house-rules.ts` and fix what it reports in the same change; a convention that a rule can check is not left to review, and once a rule enforces it, CONVENTIONS.md does not restate it. Where a rule legitimately does not apply, exempt the files with the reason: Site files in `SITE_EXEMPTIONS` of `scripts/vite/oxlint.ts`, paths every package shares in `HOUSE_RULE_EXEMPTIONS` of `packages/oxlint-config/src/house-rules.ts`. An antipattern that needs type information or judgment (which services a layer should expose, whether a wait is shared) stays a written convention and a check of the `effect-auditor` agent (`../../.agents/agents/effect-auditor.md`).
- Fix a pattern everywhere. When a defect, an audit finding or a review comment names one place, search the whole codebase (`src/`, `tests/`, `scripts/`, `tooling/` and the workspace packages in `../../packages/`) for the same pattern and fix every occurrence in the same change, including the related spots it touches (callers, tests, documentation); never correct a single instance and leave its siblings. Prevent it from returning with a house rule where the syntax tree shows it; otherwise record the rule in [CONVENTIONS.md](CONVENTIONS.md), and in the Effect playbook when it is about Effect.
- Learn from the official documentation, community guides and real open-source codebases of the libraries in use, and record the learnings as reusable playbooks under the repository root's `.agents/skills/` (for Effect: [`effect`](../../.agents/skills/effect/SKILL.md)). Consult these playbooks before changing code that uses the library, and update them when new knowledge is gained.
- Documentation is code. `README.md`, `ARCHITECTURE.md`, `CONVENTIONS.md`, this file, the repository's playbooks under `../../.agents/skills/` and agents under `../../.agents/agents/` and every JSDoc comment describe the code as it is now, and a statement that no longer holds is a defect like a failing test. Update them in the same change that makes them untrue: when a module, function, constant, route, tool, log event, lint rule, limit or behaviour is renamed, moved, added or removed, search the documentation for it (`grep` its name and its path) and correct every mention, including examples that mirror the code. Write only what can be checked against the code: name the file, the symbol and the number, never an intention or a history ("legacy", "no longer", "previously"). Before finishing a change, re-read the documentation sections that cover what it touched; when a document and the code disagree, decide which side is wrong and fix that side, never leave both.
- A change is complete only when `npm run check` passes: format check, lint, type check, build and the full test suite, run by Turborepo (`turbo.json`).

## Agent resources

The Site is a package of the repository's npm workspace, so its dependencies install into the repository root's `node_modules/` (`../../node_modules/` from here); every `node_modules/…` path below is in that folder.

The agent harness (skills, agents, the rules in `.agents/rules/`, MCP servers and their Claude Code symlinks) lives at the repository root and is described in its [`AGENTS.md`](../../AGENTS.md) ("Agent resources"); this package keeps only this file and the `CLAUDE.md` symlink to it. Before changing code, read:

- **The rules shipped with the installed packages** (they match the installed versions): `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/`, `node_modules/@effect/vitest/AGENTS.md`, `node_modules/@effect/platform-node/AGENTS.md`, `node_modules/remix/INDEX.md` and `node_modules/remix/guides/`, `node_modules/vite-plus/docs/` (summarized in the Vite+ section below, maintained by `vp config --agent`), and the vendored Cloudflare Workers rule [`cloudflare-workers.md`](../../.agents/rules/cloudflare-workers.md).
- **The Remix UI kit rule** [`remix-ui.md`](../../.agents/rules/remix-ui.md), before building a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion: which `@remix-run/ui` module to build on, and which Studio helpers stay.
- **The Studio's playbooks** for the libraries the Site uses: [`effect`](../../.agents/skills/effect/SKILL.md) and [`remix-playbook`](../../.agents/skills/remix-playbook/SKILL.md).

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
