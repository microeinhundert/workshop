# The configurable kits share one bundled foundation

- Status: accepted
- Date: 2026-12-06
- Issues: #1372; precedes #1371 (workspace-checks) and #1280 (the release tool)

## Context

harness-kit, workspace-checks (#1371) and the release tool (#1280) are meant to feel like one family of configurable tools. Each has a `<tool>.config.ts` or `.json` at the repository root, entries that name a constructor by `use`, and an `extend` chain that may only tighten. They share the four configuration failures, the `Fix:` line under a refusal, the `--config` and `--root` flags, and a bin that checks its environment before it loads a bundled `dist/`. Until now this machinery lived only inside harness-kit. A shared package cannot import a project (ADR 0015), so #1371 as specified would have copied it into workspace-checks, with a conformance suite copied from harness-kit's tests to hold the copies together, and the release tool would have made a third copy.

## Decision

The tool-independent part moves into one private shared package, `@microeinhundert/kit-foundation` (`packages/kit-foundation/`). Each tool describes itself to it once, as a `KitTool`: its name, its configuration's file name and nouns, its `check` command and the wording of its fixes. harness-kit's is `HARNESS_KIT_TOOL` (`src/features/config/model/harness-kit-tool.ts`). The package names no tool, and its tests use a stand-in tool of their own.

**It is bundled, never a runtime dependency.** A tool bundles it into its `dist/` as harness-kit already bundles its shell parser: a devDependency in the manifest, which `vp pack` bundles, code and declarations, with no option of its own (`deps.alwaysBundle` and `dts.alwaysBundle` were dropped where they changed nothing, #1819), `deps.onlyImport` in `vite.config.ts`, which fails a build that would import it, and `BUNDLED_WORKSPACES` in `tooling/pack/source-hashes.ts`. The declaration emit reaches its sources through the `paths` of `tsconfig.declarations.json`, because the emit leaves out a file it resolves through `node_modules`. The bundle check still finds no `@microeinhundert/` import in `dist/`, and the package is not published.

**The line, item by item:**

| Item                                                                                                              | Where                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The four failures (`ConfigNotFound`, `ConfigUnloadable`, `ConfigInvalid`, `ConfigLoosened`) and `ConfigFile`      | foundation, with the invalid, unloadable and loosened messages worded from the `KitTool`              |
| The `Fix:` line (`withFixLine`)                                                                                   | foundation                                                                                            |
| A cause as a problem's words (`causeProblem`)                                                                     | first the foundation; now `@microeinhundert/effect-kit`, since it needs no `KitTool`                  |
| Discovery: the file names, the both-files refusal, `--config`                                                     | foundation (`configPathIn`); harness-kit keeps the repository root it searches by default             |
| Loading a TypeScript module's default export or a JSON file, decoded with unknown keys refused                    | foundation (`configModule`)                                                                           |
| The `extend` chain: resolution relative to the file, loops                                                        | foundation (`loadChain`); each tool gives the steps that read, root, extend and own a file            |
| Entries by id: unique ids, merging, overrides, a constructor named by `use`                                       | foundation; harness-kit keeps the wording of a repeated Policy id                                     |
| The constructor contract: `name`, `options`, `defaultId`, `loosenings`, options decoded with unknown keys refused | foundation (`entryConstructor`); `policyConstructor` specialises it with the rule, fail mode, timeout |
| The `--config` and `--root` flags                                                                                 | foundation (`configFlag`, `rootFlag`); each tool gives its own `--root` description                   |
| The supported-environment check (platforms, Node major, the message)                                              | foundation, importing nothing; the stream and exit code of a refusal stay with the tool's own calls   |
| The compile cache of the bundle's package                                                                         | foundation (`enableCompileCache`)                                                                     |
| The curated `@effect/platform-node` module list                                                                   | foundation; the tool's `./effect/platform-node` entry re-exports it                                   |
| The `bin/*.mjs` launcher                                                                                          | each tool: it is a committed file that runs before the build and cannot import a bundled package      |
| The bundle's chunk resolution (`bundleResolution`)                                                                | each tool: it resolves the tool's own chunks                                                          |
| The `./effect` subpath entries                                                                                    | each tool: every entry must be an entry of the tool's own pack run; it re-exports from the foundation |
| `defineConfig`, Policies, hooks, adapters, presets, Policy settings, override loosenings, hint placeholders       | harness-kit                                                                                           |

**It comes first.** The extraction is done from harness-kit alone, before workspace-checks or the release tool are built. This way the second tool is built on working code with tests, not on a copy and a conformance suite copied from harness-kit's tests. A fix to discovery or to the `Fix:` line lands once.

## Considered options

- **Copy the machinery into each tool and keep a conformance suite.** Rejected: copies drift, and copied expectations catch only what someone copied.
- **Extract after #1371, deduplicating two copies.** Rejected: it builds the second copy only to remove it.
- **Publish the package and depend on it at runtime.** Rejected: every tool would then publish in step with it, and a tool's install would carry another package. Bundling keeps each tool's published surface its own.
- **Move the bin launcher and the `./effect` entries too.** Rejected: the launcher runs before any build and so cannot import a bundled package, and a subpath export must be an entry of the tool's own pack run. Both stay one-line files in each tool.

## Consequences

- harness-kit's exports, bin, CLI help, messages and exit codes are unchanged. Its tests pass with no expectation about its behaviour changed. Three tests changed around the move: the bundled-sources fixture now lists the foundation; the `causeProblem` test moved with the function, and now names a stand-in failure of the foundation's own tests where it named one of harness-kit's; and new tests cover the declaration guard with a bundled workspace and against the installed generator.
- The package has one consumer when it lands, where the root `packages/` asks for a package that is stack-level or used by two projects. It is shared because the next two consumers are planned on it (#1371 builds workspace-checks, itself a shared package, on it). Building it inside harness-kit first would have meant moving it a second time, past the boundary rule, as soon as workspace-checks needed it.
- The decision is recorded here and not in the repository's `docs/adr/`, because a document outside a project's folder may not name the project (ADR 0015), and this one has to name what stays in harness-kit. The package's README says what it holds without naming a tool.
- `defineConfig` is the family's convention for a TypeScript configuration's default export, so the foundation's fix for an unloadable configuration names it. Each tool writes its own `defineConfig`, typed by its own configuration.
- A change to the foundation changes every tool's bundle. harness-kit's source hashes include the foundation's `src/`, so a change there marks its build stale.
- The declaration guard (`declarationsOutside`) counts the bundled sources as part of the declaration program, which they are by design, and roots its emit where the build's generator roots it, at the root of the file system (#1374).
- workspace-checks (#1371) and the release tool (#1280) describe themselves as a `KitTool` and build on the package. #1371's conformance suite shrinks to one wiring check per shared behaviour.
