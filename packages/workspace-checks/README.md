# @microeinhundert/workspace-checks

The repository-wide checks, run with this package's tests (`npm test` here, or `npm run check` at the root). Each reads files of the whole repository, which no other package owns, so this package's `turbo.json` makes every file of the repository an input of `test` and `test:coverage`. Every check finds the repository root with `workspaceRoot` (`src/shared/lib/workspace-root.ts`), the nearest folder whose `package.json` declares `workspaces`, and reads the list of workspaces from those globs (`src/shared/api/workspaces.ts`), never from a literal list of folders or a count of `..` segments.

## The structure checks

`tests/features/structure/api/repository-violations.workspace.test.ts` runs `repositoryViolations` (`src/features/structure/api/repository-violations.ts`) over the repository and compares what it finds with the record in [`data/recorded-violations.json`](data/recorded-violations.json). A project is a folder directly below `projects/`; everything outside the project folders is shared. The checks, each a `check` of `Violation` (`src/features/structure/model/violation.ts`):

- **`location`**: every workspace sits in `apps/<name>`, `packages/<name>`, `projects/<project>/apps/<name>` or `projects/<project>/packages/<name>`; **`nesting`**: no workspace lies inside another, which the task runner does not support (`src/features/structure/lib/workspace-locations.ts`).
- **`name`**: a shared workspace is named `@microeinhundert/<name>` and never starts with a project's name; a project's is `@microeinhundert/<project>` or `@microeinhundert/<project>-<name>` (same module).
- **`dependency`**: no shared workspace depends on a project's package (`src/features/structure/lib/workspace-dependencies.ts`). A project reaches another only through a dependency its manifest declares, which the lint preset's `declared-dependencies` enforces for every import.
- **`mention`**: outside `projects/<project>/`, a project's name appears only in a file listed as one of its consumption points (a dependency entry, an import, a command, the project's own workflow, the glossary map), each with its reason, in [`data/name-lists.json`](data/name-lists.json). The name counts as a word of its own in any case, so `atlas-lint`, `@microeinhundert/atlas-ui` and `ATLAS_LINT` all name `atlas` (`src/features/structure/lib/project-mentions.ts`).
- **`retired-name`**: no retired name of `data/name-lists.json` is left, except in the folders listed with it; **`repository-name`**: the repository's name appears only in the files listed as its places (`src/features/structure/lib/retired-names.ts`).
- **`project-files`**: every project has its `README.md` and `AGENTS.md`; a project's `GLOSSARY.md` is linked from the root `GLOSSARY-MAP.md`, and every glossary the map links to exists (`src/features/structure/lib/project-files.ts`).
- **`broken-link`**: a relative link of a tracked `.md` file (inline, image or reference-style definition, outside fenced code blocks and inline code) names a path no tracked file or folder has; the message names the file, the lines and the target. A target that exists on disk but is not tracked yet (a new file before `git add`) says so and asks for `git add`. Web, mail, anchor-only and absolute `/` links are skipped, a `#anchor` or `?query` is dropped before the lookup, and the skills the root `skills-lock.json` names (`.agents/skills/<name>/`, installed by the skills CLI) are left out (`src/features/structure/lib/markdown-links.ts`). Since the tracked files it looks up leave out symbolic links (below), a link to a tracked symbolic link is reported as broken; none exists today.

The text checks read every regular file git tracks, staged additions included, and leave out binary files, symbolic links and this package's `data/`, which names the projects, the retired names and the repository by design.

### The record

The record lists, by check, the subject of every violation the repository is known to have (a folder, a file, a file and the name it holds). The test fails on a violation the record lacks, with the message of each, which names the file, its lines and where the text belongs, and on a recorded violation that no longer occurs. After a change removes violations, run `npm run record` here and commit the shorter record; a change that adds one fixes it instead, or lists a consumption point with its reason. Each step of #1007 shrinks the record until it is empty.

## The agent resources

- `tests/features/agents/lib/primitive-map.test.ts` checks the Effect playbook's [primitive map](../../.agents/skills/effect/references/primitive-map.md) that `effect-auditor` searches with: every module it names exists in the installed packages and is exported, and every command it shows is a single read-only `grep`, `find` or `sed -n`, so the map fails when an Effect upgrade renames or removes a module.
- `tests/features/agents/lib/mcp-servers.test.ts` checks that `.mcp.json` (Claude Code) and `.codex/config.toml` (Codex) declare the same MCP servers with the same addresses, commands and arguments.

## Every package's coverage script passes its arguments on

Every workspace package's `test:coverage` script is `HOUSE_COVERAGE=true vp test`, and its `vite.config.ts` turns the coverage on (`coverage.enabled`) with `COVERAGE` of `@microeinhundert/oxlint-config/coverage-run`, which reads `HOUSE_COVERAGE`, so the arguments after `npm run test:coverage --` (`run <files>`, `<files>`, `--run`, `--coverage.include=<file>`) read as they would after `vp test`; a script ending in a flag (`vp test --coverage`) takes a trailing `run` as that flag's value or a file filter. `tests/features/workspace/lib/coverage-scripts.workspace.test.ts` reads every package manifest the root `package.json`'s `workspaces` name and fails on a script of any other form (`isOpenCoverageScript`, `src/features/workspace/lib/coverage-scripts.ts`).
