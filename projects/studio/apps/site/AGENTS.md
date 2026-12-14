# Agent guide

Standing requirements from the repository owner. They apply to every change. Lint (`vp check`) enforces every code rule a check can see, and the repository's [`docs/conventions.md`](../../../../docs/conventions.md), with the Site's own additions in [CONVENTIONS.md](CONVENTIONS.md), holds only the conventions no check enforces; [ARCHITECTURE.md](ARCHITECTURE.md) states the general architecture rules only; what a single module does belongs in its JSDoc, its tests and the package READMEs. Record every new requirement the owner states in this file.

Read on demand:

- **Composition workflow**: before changing the plugin's tool descriptions, the cards' flow, the generation modes, polling or a tool result's content, read [`docs/composition-workflow.md`](docs/composition-workflow.md).
- **Walk through** requires ChatGPT’s native questionnaire tool for every question, clarification and retry. Keep the Studio widget hidden during questions. If the tool is unavailable, pause on the current stage.
- **Frontend structure**: before adding or moving a page, a component or a stylesheet, or changing a chat card, read [`docs/frontend-requirements.md`](docs/frontend-requirements.md).
- **Gates**: before running lint, format, tests or coverage, read [`docs/gates.md`](docs/gates.md).

## Project status

- The project is greenfield: no deployed data, clients or integrations depend on the current behavior, wire formats or storage layout. Breaking changes to any of them are permitted when they improve the design. Do not add compatibility shims or legacy fallbacks that keep reading an old format. A change to what stored records hold, their schema or the format of a stored value (such as a resolution BFL no longer accepts, or a submitted prompt that no longer carries the layout), appends a migration to `SCHEMA_MIGRATIONS` that converts every stored record to the new format ([ARCHITECTURE.md, Hosting platform: ChatGPT Sites](ARCHITECTURE.md#hosting-platform-chatgpt-sites)), so the code reads only the new one.
- Runtime: the application is a ChatGPT site deployed as a Cloudflare Worker. Code under `src/`, and under `src/` of the workspace packages the Worker bundles (`@microeinhundert/studio-ui`, `@microeinhundert/studio-icons`, `@microeinhundert/effect-kit`, `@microeinhundert/studio-image-search`), targets the Workers runtime and uses Web-standard and Workers APIs (bindings such as R2) through Effect; it never imports Node.js modules. Node.js runs only the local tooling (`scripts/`, `tooling/`, `tests/`, the build and test packages). Local execution should use workerd (Miniflare) wherever a faithful Workers runtime matters.
- Optimize for maintainability and readability, the primary quality goal; in the owner's words, the code should read like a poem to humans: every module reads top to bottom as a narrative of small named steps, each line states its intent, modules of the same role share one structure and rhythm (constants, types, private steps, exported operations), and incidental mechanics sit in well-named helpers or library calls so the remaining code expresses only domain intent. Minimal code size, a single idiomatic way to express each concept.

## Dependency policy

- Keep every dependency on its latest stable release, pinned exactly; upgrade toolchain companions together (`vite-plus` with its `vite` alias, its `vitest` override and `@vitest/coverage-v8`; Dependabot raises them as their own pull request, the `vite-plus-toolchain` group of `.github/dependabot.yml`, without the alias and the override, which the repository's vite-plus pins check (`npm run check`) names for you to set by hand; `@effect/tsgo` with the TypeScript and Oxlint versions it supports). Pre-release versions are not used. The one exception is Effect UI (`@effect/ui`, `@effect/ui-kit`, `@effect/ui-devtools`), installed from a pkg.pr.new snapshot pinned by commit until it is published to npm (`projects/studio/docs/adr/0006-frontend-on-effect-ui-snapshot.md` at the repository root).
- Do not implement functionality that an installed dependency already provides. Before writing a helper, search the dependency's exports and documentation. Unneeded code is treated as a defect.
- Effect 4 is the standard library. Express data manipulation, control flow, concurrency, time, I/O, configuration and error handling with Effect modules instead of ECMAScript built-ins, Web APIs or Node.js APIs, also when modernizing: a newer runtime or ECMAScript feature is adopted only where no Effect module covers the job, and an Effect primitive stays. Use the first-party packages that ship with `effect` (`effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai`, `effect/crypto`, `effect/encoding`, `effect/testing`) and, for local tooling only, `@effect/platform-node`, with their advanced facilities (`Schema` as the single source of truth for types and codecs, `Redacted`, `Config`, `Schedule`, `Stream`, `RequestResolver`, `LayerMap`, `ManagedRuntime`, `PubSub`, tracing).
- `effect/http` is the HTTP framework (#248): one `HttpRouter`, served by the `HttpRouter.toWebHandler` of `worker.ts`, does the routing and middleware, under the same no-reimplementation rule.
- Browser-to-server data access uses `effect/rpc`: an `RpcGroup` defines the contract, the Worker serves it and the browser calls it through `RpcClient`. Client-side caching, refetching and invalidation build on Effect UI's `Query` and `Command`.

## Code requirements

- Lint rules are errors; do not disable or downgrade them to make a change pass. Code over a size limit is split, never suppressed (`max-lines` counts code lines only, so `wc -l` overcounts; a suite callback in `*.test.ts` files is exempt, `docs/conventions.md`).
- Architecture: strict hexagonal (ports and adapters) layering, enforced by `site/hexagonal-architecture`.
- One concern per file in `src/`, `tests/`, `scripts/` and `tooling/`, and the file name names it: one domain concept with its schema and rules, one service or port, one adapter, one component (or one same-prefix family), one test suite for one module, one test helper. No grab-bag modules (`utils`, `helpers`, `common`, `misc`, `types`, `constants`) and nothing parked in a file because a caller happens to be there; when two concerns need a constant, type or helper, it becomes its own named concern. Split a file the moment it holds a second concern, not only at the size limit.
- Control flow: guard clauses with early returns handle exceptional cases, and the normal result is returned last. Do not return conditional expressions; never nest them.
- Effects: `Effect.gen` and `Effect.fn`; every failure is a typed, tagged error value in the error channel.
- Wire shapes: a `Schema` owns every shape that crosses a boundary (MCP tool inputs and outputs, RPC payloads and errors, HTTP JSON and form bodies, persisted database records), decoded and encoded at the boundary, and the boundary's types are the schema's types. Data shapes come from their `Schema` (`typeof X.Type`, `Omit`/`Pick`/`mapFields`); no DTO interface restates one.
- Declaration order: a type alias or interface is declared above the function that uses it ([Module structure](../../../../docs/conventions.md#module-structure)). The owner keeps this a written convention, not a house rule.
- Type safety: no unsafe code. Type assertions, non-null assertions, `any`, unchecked index access, `@ts-ignore`/`@ts-expect-error` and untyped JSON are not used in source or tests; untrusted data, test responses included, is decoded through its `Schema`. Where a library type forces a gap, close it with a decoder or a typed adapter, never a cast.
- Design smells: avoid feature envy (a function that mostly reads another module's data belongs in that module) and data clumps (values that travel together become one named Schema or type). For every piece of Effect and Effect UI code, ask whether a framework primitive replaces it fully or partly, and whether it can be shortened without losing behavior.
- The rules stay enabled in full: the Perfectionist sorting rules of the shared preset (`HOUSE_PRESET`, `packages/oxlint-config/src/app/preset.ts`), the `house` rules of [`@microeinhundert/oxlint-config`](../../../../packages/oxlint-config/) and the Site's own `site` plugin (`tooling/lint/`, built with [`@microeinhundert/architecture-lint`](../../../../packages/architecture-lint/README.md)). The project owns them: they follow these requirements and are tested like all other code.

## Frontend requirements

- The frontend is Effect UI (`@effect/ui`, `@effect/ui-kit`), built on the design system and primitives of [`@microeinhundert/studio-ui`](../../packages/ui/README.md): component state lives in the component's Model and changes through its `update`; events become messages; remote data comes from Effect UI queries over the `effect/rpc` client, and work that reaches a service runs as a `Command`. Components never call `Effect.run*`, `addEventListener` or `fetch` themselves. Page and component structure, chat cards and styling: [`docs/frontend-requirements.md`](docs/frontend-requirements.md).
- The Site's code is plain `.ts` view functions with no JSX, and no `.tsx` file or JSX setting remains in the Site or the packages it imports. This holds for the Site only: the repository's docs shell (`apps/docs/` at the root) is built with React. The agent harness names Effect UI only (#249). ADRs keep their history as written.
- Where the `effect-auditor` agent's findings and the behaviour of the earlier pages disagree, the auditor's finding wins, and the change is recorded as a documented behaviour change ([Effect UI pages](ARCHITECTURE.md#effect-ui-pages)).

## Testing requirements

- Use the libraries' test utilities: `@effect/vitest` (`it.effect`, `layer`), `effect/testing` (`TestClock`, `TestConsole`), Effect UI's `HtmlScene` and `Story` and `RpcTest`.
- Recurring test setup no library covers goes into single-purpose modules: under `tests/helpers/` when it knows the Site, in [`@microeinhundert/test-kit`](../../../../packages/test-kit/README.md) when it knows nothing of the Site; no helper is duplicated across test files.
- Test behavior through public surfaces at the level where it lives: domain rules and `lib/` logic with fast unit and property tests (`it.prop` with Schemas), adapters against their ports, components with `HtmlScene` and `Story`, and the Worker end to end only for routing, security and wire contracts. Each test states one behavior in its name; no test only restates an implementation, asserts incidental formatting, or duplicates coverage from another level.
- Every package keeps 90% or more of the lines, branches and functions of its source (`npm run test:coverage`, enforced in CI by each package's `vite.config.ts`); never lower the threshold or leave source out.
- A change to a page keeps `npm run browser-tests -- e2e` and `verify` (in `projects/studio/apps/browser-tests/`) passing: no axe violation of WCAG 2.2 AA, every screenshot within its tolerance. Recapture with `capture` only for an intended visual change, and say why in the commit.
- Tests specify only the current intended behavior, never a previous one: no regression framing in names or fixtures ("instead of reusing stale exports", "no longer re-encodes", "old" and "new" versions of a value), no assertion that a removed behavior, module or message is absent, and no comparison against a value read before the action when the intended result can be stated directly. When behavior changes, rewrite the affected tests.

## Workflow

- Research before adopting a library feature or pattern, in the documentation of the installed versions (`node_modules/effect/AGENTS.md` and `ai-docs/`, `node_modules/@effect/ui/AGENTS.md` and `ai-docs/`, `node_modules/@effect/ui-kit/AGENTS.md`), then a second, independent pass for native replacements the first missed. After implementing, audit the result for hand-written code a dependency covers.
- An antipattern the syntax tree shows becomes a house rule (the root [`AGENTS.md`](../../../../AGENTS.md) and [`packages/oxlint-config/AGENTS.md`](../../../../packages/oxlint-config/AGENTS.md) give the steps). Where a rule legitimately does not apply, exempt the files with the reason: Site files in `SITE_EXEMPTIONS` of `tooling/lint/site-exemptions.ts`, paths every package shares in `HOUSE_RULE_EXEMPTIONS` of `packages/oxlint-config/src/app/house-rules.ts`. An antipattern that needs type information or judgment (which services a layer should expose, whether a wait is shared) stays a written convention (in [CONVENTIONS.md](CONVENTIONS.md) when it holds for the Site alone) and a check of the [`effect-auditor`](../../../../.agents/agents/effect-auditor.md) agent.
- Record what you learn from the official documentation, community guides and real open-source codebases of the libraries in use as reusable playbooks under the root `.agents/skills/` (for Effect: [`effect`](../../../../.agents/skills/effect/SKILL.md)); consult them before changing code that uses the library and update them when new knowledge is gained.
- Documentation is code. `README.md`, `ARCHITECTURE.md`, `CONVENTIONS.md`, this file and `docs/`, the root playbooks and agents, and every JSDoc comment describe the code as it is now, and a statement that no longer holds is a defect like a failing test. When a module, function, constant, route, tool, log event, lint rule, limit or behaviour is renamed, moved, added or removed, search the documentation for its name and path and correct every mention in the same change, examples included. Write only what can be checked against the code: name the file, the symbol and the number, never an intention or a history ("legacy", "no longer", "previously"). When a document and the code disagree, decide which side is wrong and fix that side.
- A change is complete only when `npm run check` passes (the root [`AGENTS.md`](../../../../AGENTS.md), Work tracking, step 3). Format, lint and test the changed files while working; the commands and timings are in [`docs/gates.md`](docs/gates.md).

## Local setup traps

- The class-name typings of the CSS modules (`*.module.css.d.ts`) are git-ignored. `npm install` (the `prepare` script), the Turborepo tasks, the dev server and the build generate them; a fresh worktree has none, and a lint or type check run straight from the package reports TS2307 for every `*.module.css` import and the `no-unsafe-*` errors after it. Run `npx turbo run css:types` first (it covers `@microeinhundert/studio-ui` too).
- The package scripts (`npm run lint`, `npm test`) run only their own command: `npm test` does not build first, so `tests/app/worker.artifact.test.ts` and `tests/app/worker.artifact-size.test.ts` read whatever `dist/` holds. `npx turbo run test` and `test:artifact` build first.
- `npm run dev` reads the key of your `.env`, which cannot decrypt the key that `npm run browser-tests -- serve` connected while seeding: use `serve` for seeded state.
- The DevTools server (`studioDevToolsPlugin`) binds `127.0.0.1:4774`; when another checkout's dev server holds it, `npm run dev` fails rather than start pages that report to the other server. In that run `src/app/http/page-csp-policy.ts` relaxes the page policy (`connect-src`, `img-src`, and `'self' 'unsafe-inline'` for styles, because the overlay writes inline styles); `vp build` folds every DevTools branch away.
- `studioClockPlugin` defines `STUDIO_SERVER_STARTED_AT`, which `devClockLayer` (`src/app/dev-clock.ts`) reads so that a reload of the Worker after an edit keeps the clock where `STUDIO_CLOCK_START` put it; browser testing sets it so seeded dates read the same on every day.
- workerd's `fetch` ignores `HTTPS_PROXY`, and a cloud session resolves no DNS outside the proxy, so a Worker under `npm run dev` reaches no outside host itself. Nothing routes its other fetches through the proxy: `@cloudflare/vite-plugin` sets no Miniflare `outboundService`, and Miniflare's support for `NODE_USE_ENV_PROXY` covers only its own requests from Node into the Worker. `studioSentryRelay` relays Sentry's envelopes through the proxy; Turborepo passes `SENTRY_DSN` and the proxy variables to the `dev` task (`turbo.json`), and the dev server logs `Sentry relay:` with the relay's port when it runs. The `ENOTFOUND workers.cloudflare.com` lines at start are Wrangler failing to fetch the `Request.cf` object, which falls back to a placeholder.
- The Cloudflare Cache API stores only on a Worker served from a custom domain or route (`WorkersResponseCache`, `src/shared/api/workers-response-cache.ts`); on `*.workers.dev` and in previews every lookup misses. Whether the hosted Sites domain keeps the cache is unverified.
- The live smoke suites of `projects/studio/packages/image-search` reach the real providers and stay outside `npm run check`: `SNAPSHOTS_LIVE=1 WIKIMEDIA_USER_AGENT='<client>/<version> (<contact>)' npm run test:live -- tests/features/commons tests/features/openverse`, and with `FLICKR_API_KEY='<key>' FLICKR_KEY_USE_CONFIRMED=true` for `tests/features/flickr`, from that package.
- A Worker size over the limit is a test failure (`WORKER_SIZE_LIMIT_BYTES` of `tests/app/worker.artifact-size.test.ts`); the README's "Worker size" names the platform limits it follows.

## Agent resources

The Site's dependencies install into the repository root's `node_modules/` (`../../../../node_modules/` from here); every `node_modules/…` path below is in that folder. The agent harness lives at the repository root ([Agent resources](../../../../AGENTS.md#agent-resources)); this package keeps only this file and its `CLAUDE.md` symlink. Before changing code, read:

- **The rules shipped with the installed packages** (they match the installed versions): `node_modules/effect/AGENTS.md` and `ai-docs/`, `node_modules/@effect/vitest/AGENTS.md`, `node_modules/@effect/platform-node/AGENTS.md`, `node_modules/@effect/ui/AGENTS.md` and `ai-docs/`, `node_modules/@effect/ui-kit/AGENTS.md`, `node_modules/vite-plus/docs/` (summarized in the Vite+ section below, maintained by `vp config --agent`), and the vendored Cloudflare Workers rule [`cloudflare-workers.md`](../../../../.agents/rules/cloudflare-workers.md).
- **The Effect UI kit rules**, before building a notification, menu, popover, picker, tabs, accordion, switch, form validation or motion: the repository's [`effect-ui.md`](../../../../.agents/rules/effect-ui.md) (the kit's components and their jobs) and the Studio's [`effect-ui.md`](../../.agents/rules/effect-ui.md) (which `@effect/ui-kit` component or `@microeinhundert/studio-ui` primitive to build on, and which Studio primitives stay).
- **The playbooks**: [`effect`](../../../../.agents/skills/effect/SKILL.md) and [`effect-ui`](../../../../.agents/skills/effect-ui/SKILL.md), and the Studio's exemplars [`studio-effect`](../../.agents/skills/studio-effect/SKILL.md) and [`studio-effect-ui`](../../.agents/skills/studio-effect-ui/SKILL.md).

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
