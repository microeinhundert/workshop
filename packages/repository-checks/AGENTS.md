# repository-checks: agent instructions

Adds to the root `AGENTS.md`.

- **Effect import**: the modules import Effect from `effect` itself, not from `@microeinhundert/workspace-checks/effect` as the workspace-checks docs advise a Check written elsewhere: the house lint rules read Effect's modules from `effect` alone, so `Array.sort` of the subpath reads to `house/no-mutation` as the in-place array method.
- **Adding a Check**: build it with `checkConstructor` and `NoOptionsSchema`, and add its constructor to `CONSTRUCTORS` of `src/app/repository-checks.ts`. Its JSDoc is its only documentation.
- **The command line starts on every commit** (`commit-subject`), so whatever `src/app/cli.ts` imports stays free of `@microeinhundert/workspace-checks`, whose build a fresh worktree lacks, and of `@effect/platform-node`'s barrel, which doubles the time. Exit code 65 is the one the hook refuses a commit for: a refusal keeps it, and nothing else takes it.
- **`stale-issues`**: judge a change of its reasons on the real tracker. A list of more than a few issues is one nobody reads.
- **Testing**: test each Check through `runCheck` over a `temporaryRepository` holding just the files it reads. No suite runs the Checks over this repository.
