# agent-kit: agent instructions

Adds to the root `AGENTS.md`.

- **Protected code**: `data/`, the manifest, the entry and the modules the `owner-approval` command imports are in `data/protected-paths.json`, so a change to them needs the owner's approval. They are listed by file, so adding a command needs no approval. `tests/files/protected-paths.workspace.test.ts` follows the imports of the owner-approval command inside the package and fails on a module no glob covers.
- **Required checks**: `tests/files/required-checks.workspace.test.ts` fails when a name of `data/required-checks.json` is not the `name:` of a job of a workflow triggered by `pull_request` or `pull_request_target`, since such a check would never appear on a pull request.
- **Layout**: the decision is pure and separate from the reads. `src/features/owner-approval/lib/` and `src/features/merge-gate/lib/` take facts and return the reasons; `src/features/*/api/` read GitHub through `GitHub` (`src/shared/api/github.ts`), scripted in tests with `GitHub.layerFrom` or run over a scripted spawner (`scriptedSpawner` and `hangingSpawner` of `@microeinhundert/test-kit`); `src/app/cli.ts` is the entry.
- **Reading GitHub**: REST paths through `gh api` only. Lists are read as a stream of pages (`per_page=100&page=N`, since `--paginate` is unreliable on them), capped at 100 pages. Timestamps are decoded as dates, so a malformed one is exit code 2.
- **Exit codes**: the entry runs `failClosedTeardown` of `@microeinhundert/effect-kit` (0 on success, the failure's own code, 2 otherwise); `AnswerRecord` and `failWithoutAnswer` of effect-kit keep a built-in success flag from reading as a pass (`answerWith` records each verdict), and their two modules are in `data/protected-paths.json`. `--repository` is `RepositoryShorthand` of `@microeinhundert/git`.
- **Changed files**: owner-approval globs go through `matchesAnyGlob` of effect-kit (Effect's `Glob` with `dot`).
