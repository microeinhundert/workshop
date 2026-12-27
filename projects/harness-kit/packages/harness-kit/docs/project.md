# Projects and stacks

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** a Policy can be scoped to a [**stack**](../../../GLOSSARY.md#language) (the ecosystem of a folder, such as Ruby or Node) and runs in that folder. The kit also resolves the repository's [**project**](../../../GLOSSARY.md#language) from a catalog: its group, kind, gates and deploy branches.

## A Policy runs where its stack is, and the kit resolves the repository's project

`src/features/project/` replaces the reference harness's manifest and its stack launcher (`spec.md` §2.4 and "Stack scoping"). Later Policies use three things from it:

- **`PolicyRoot`**: every Policy of a configuration reads, with `yield* PolicyRoot`, the folder it works in (`{ root }`). An entry (data or code) may take `stack: '<name>'` or `whenFile: '<file>'`, not both: its Policy then runs only where the nearest folder up to the repository root holds a marker of that stack, or that file, and that folder is its root; where no folder does, it allows without running.
  - Without either it runs everywhere, in the repository root.
  - The search starts at each file a tool call touches (the file of `Edit`, `MultiEdit`, `NotebookEdit` and `Write`, and the files a Bash command writes, as `callWrites` reads them), so in a monorepo whose session starts at a root with no marker a `stack: node` formatter still formats `web/src/app.ts` in `web/`; a call that touches no file, and a file below no folder of the scope or outside the repository, start from the session's folder (`CLAUDE_PROJECT_DIR`, else the payload's `cwd`), as every call did before files placed it.
  - A call that touches files in two folders of the scope (`tee web/a admin/b`) runs the Policy once in each, one after the other, each run seeing the whole call; its Decisions combine as `mergeDecisions` weighs those of several Policies (the first deny, else question, else block-stop reason, else the contexts joined), so a refusal in either folder refuses the call, and its `afterVerdict` runs in each.
  - `placePolicy` wraps each configured Policy's `run` and `afterVerdict` so, beside the constructor services it keeps: the lookup happens under the Policy's own timeout and fail mode, and a closed Policy still denies when the dispatcher degrades.
  - The file placement parses no Bash command without a word that may write (`WRITE_MARKER`), and costs nothing for a Policy without a scope.
  - Each scope is looked up once per starting folder (`Cache`), so Policies of one stack share one root.
  - An entry (data or code) may also take `projectKind` (a kind name or a list, `requireKinds` in `project-kinds.ts`): `placePolicy` then runs the Policy only where `resolver.resolve` of the repository root gives a project of one of those kinds, at the repository root unless `stack` or `whenFile` scopes it too, which must hold as well; a repository the catalog does not resolve (any failure of `resolve`) runs none.
  - The configuration's load fails (`the entry <id> cannot run anywhere: its projectKind <kind> is not a kind of the project catalog (…)`) when the `projects` source is an inline `catalog` that does not define a named kind; a file or a command source is not read at load.
  - The placed Policy carries `projectKindCheck`, which `explain` prints as `Project kind: <id> ran|skipped: <why>` for each such Policy that applies to the call; an extending configuration that adds or changes `projectKind` narrows the entry (`scopeLoosenings`).
  - The kind check (`kindCheck`) maps only `NotListed` to "does not run"; a `ProjectUnresolved` failure (an unreadable catalog) fails the Policy's `run`, so its fail mode answers, and `explain` prints it as a check that could not run.
- **`ProjectResolver`** (the port, built by `makeProjectResolver(settings)` in `lib/configured-resolver.ts` once the configuration is loaded, and given to every configured Policy's `run` beside `PolicyRoot`): `repositoryRoot(cwd)`, `scopeRoot(cwd, scope, file?)` (from the folder of a file the call touches, else from the session's folder) and `resolve(root)`. `resolve` returns the `Project` (`ProjectSchema` in `model/project-catalog.ts`: `name`, `group`, `kind`, `stack`, `deprecated`, `gates`, `deployBranches`, `reviewGate`, `tracker.projects`, `docs.space`, `notify.channel`, `errors.project`; snake_case on the wire) or fails with `NotListed` (with the stack detected at the root, never matched by its text), `ProjectCatalogInvalid` (every problem of the catalog, one line each) or `ProjectSourceFailed`.
- **The repository root** (`repositoryRoot`): the git toplevel, found by climbing to the first folder with a `.git` (a linked worktree's `.git` file included, no git process), of `CLAUDE_PROJECT_DIR`, else of the payload's `cwd`, else of the working directory; that folder itself outside a repository, and a repository rooted at `$HOME` is ignored.

The configuration's `projects` names where projects come from and `stacks` how they are detected; a configuration that sets either replaces that of the configuration it extends, and a local entry that adds or changes a `stack` or `whenFile` loosens its Policy (`ConfigLoosened`).

- **`projects.source`**: `{ catalog: {…} }` (a static map in the configuration), `{ file: './projects.json' }` (the same map as JSON) or `{ command: './bin/projects', timeoutMillis? }`, an executable of the protocol of [External Policies and adapters](protocol.md) that answers `resolve_project` (`{name}` → the project, `not_found` → `NotListed`); paths are relative to the configuration that names them. Without `projects` every repository is `NotListed`.
- **The catalog** (`ProjectCatalogSchema`, checked by `requireValidCatalog` in `model/catalog-rules.ts` when a project is first resolved): `groups.<name>` (`tracker.projects`, `docs.space`, `notify.channel`, `errors.project`, all optional), `kinds.<name>` (defaults `stack`, `gates`, `deploy_branches`; `stackless: true` takes no stack), `projects[]` (`name`, `group`, `kind`, and `stack`, `gates`, `deploy_branches`, `deprecated`, `review_gate` of its own) and `excluded[]`. Unknown keys, a name listed twice across projects and excluded, an undeclared group or kind, an unknown stack, a stack on a stackless kind and a project with no stack are problems. A listed project's stack is its own, else its kind's, never the files'.
- **`projects.identity`**: `origin-basename` (the default: the last segment of `git remote get-url origin` without `.git`, else the root folder's name), `dirname`, `remote-url` or `{ explicit: '<name>' }`.
- **`stacks`**: a list of `{ name, detect }`, each name once, or a map of `stacks.<name>.detect`; both decode to the map, in the order written. Markers are `{ file, depth? }` (a file in the folder, or up to `depth` folders below it, skipping hidden folders and `node_modules`); the first stack written whose marker a folder holds is its stack. The list is the form for an order that does not sort, since a formatter or a sorted-keys lint (such as `perfectionist/sort-objects`) reorders a map's keys unless the map says `Key order matters.` in the comment above its declaration. The defaults keep the reference order: `ruby` (`Gemfile`), `node` (`package.json` or `pnpm-lock.yaml`), `kustomize` (`kustomization.yaml` up to two folders down).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                | Where                   |
| ----------------------------------- | ----------------------- |
| Stacks, the catalog and the project | `src/features/project/` |

### Files named on this page

| Symbol                          | File                                             |
| ------------------------------- | ------------------------------------------------ |
| `PolicyRoot`                    | `src/features/project/model/policy-root.ts`      |
| `placePolicy`                   | `src/features/project/lib/placed-policy.ts`      |
| —                               | `src/features/project/lib/file-placement.ts`     |
| —                               | `src/features/hook/model/combined-decision.ts`   |
| `makeProjectResolver(settings)` | `src/features/project/model/project-resolver.ts` |
| `ProjectSourceFailed`           | `src/features/project/model/project-failures.ts` |
| `repositoryRoot`                | `src/features/project/api/repository-root.ts`    |
| `projects.source`               | `src/features/project/model/project-settings.ts` |
| `stacks.<name>.detect`          | `src/features/project/model/stacks.ts`           |
| `stacks.<name>.detect`          | `src/features/project/api/stack-detection.ts`    |
