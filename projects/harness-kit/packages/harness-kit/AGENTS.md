# @microeinhundert/harness-kit: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md), which also says when a change updates the docs and needs a changeset.

Read before you act:

- **Running, writing or changing a test of the kit**: [Testing](docs/agents/testing.md), the gates, the stale bundle, the model checks and the traps of each kind of test. After you rename, move or delete one, run `npm run -s tracker:check` (a few seconds): the coverage matrix names tests by their file and title, and a run of the changed file alone does not see it.
- **A change its users notice, or a release**: [Releasing](docs/agents/releasing.md), the changeset, the release pull request, the approval and what a maintainer sets up once.

## The docs of the slices

Each slice of the kit is documented in its own file under `docs/`, so changes to different slices never touch the same file; code and docs cite a section by its file and title, such as ([A hook call loads only what answering it needs](docs/bin.md#a-hook-call-loads-only-what-answering-it-needs)). Each file opens with an "In short" summary, keeps one idea per paragraph, names a source path in a sentence only where the path is the point of it and lists the others under "Where it lives" at its end, and draws a flow as an SVG of `docs/diagrams/`. Each file links back to this folder's [`AGENTS.md`](AGENTS.md); rename a section only together with every citation of it (`git grep` for the title).

## The configuration the kit is built under

While the kit lives in this repository (ADR 0009), the repository's own hooks run the kit, so the package's `typecheck` also type-checks the root configuration file with the modules of `tooling/harness/` it imports (`tsconfig.json`, with both among the task's inputs in `turbo.json`, as for the tests). The kit is a peer dependency of the root `package.json`, as every workspace whose bin the root runs is ([Packages](../../../../docs/conventions/packages.md#dependencies) says why).

The configuration has no unit tests of its own ([Configuration has no test](../../../../docs/conventions/test-files.md#configuration-has-no-test)): the kit's built-in Policies are tested over fixture configurations, the startup test times a hook under it, and the suites `tests/app/cli.repository-config*.test.ts` run the bundled hook under a copy of it and its modules (`tests/helpers/repository-policies.ts`) for what its own Policies decide. They are the net of every edit to its patterns: a command one of them reads wrongly becomes a case there, and an edit that changes an answer on purpose changes the case in the same pull request.

An agent, to which the configuration and its modules are denied, writes a proposed text into a folder outside the checkout and proves it there with `HARNESS_KIT_TEST_CONFIG` ([A configuration of several modules](docs/configuration.md#a-configuration-of-several-modules)).

## Extending the kit

- **A subcommand** is one module, `src/app/cli/<name>-command.ts`, added to the list in `src/app/cli/harness-kit-command.ts`; it wires a `features/<slice>/lib/` function and holds no logic of its own. Its tests run the command tree in-process through `tests/helpers/harness-kit-run.ts`.
- **A Policy** is a value of the `Policy` interface added to the list `HookPolicies` provides (a constructor's `run` may read `PolicyRoot` and `ProjectResolver`); a new kind of answer is a case of `DecisionSchema`, merged in `mergeDecisions` and encoded per event in `hook-answer-codec.ts`.
- **A built-in constructor's tests** go through the constructor, as a configuration does: its rule through `requireRule(options)` (or `BUILT_IN_CONSTRUCTORS` and a hook run), and its `loosenings` through `requireLoosenings(central, local)`, which decodes both options as written, defaults included, and names each way the local ones loosen the central ones (`keep-awake-constructor.test.ts`, `main-checkout-commands-rule.test.ts`).
- **A slice** is `src/features/<slice>/` with `model/` (schemas, pure decisions), `lib/` (effects, use cases) and `api/` (processes, files, HTTP), as `house/package-layout` allows; `src/features/hook/` is the first. What several slices share sits in `src/shared/`.
- **A public module** is named once in the entry of its subpath. An adapter adds its own entry: a source `src/app/<name>.ts`, a line in `tooling/pack/package-entries.ts` and the export `./<name>` in `package.json`.
- **Dependencies** stay on shared workspace packages (`@microeinhundert/effect-kit`, `@microeinhundert/git`, `@microeinhundert/kit-foundation`, `@microeinhundert/test-kit`, `@microeinhundert/workspaces`, the config presets), so the package can move out of the repository; the same test fails on a dependency on an app. `@microeinhundert/harness-kit-shell-syntax` and `@microeinhundert/kit-foundation` (the configuration and command-line machinery shared by configurable kits, ADR 0019) are bundled into the build and not published.
