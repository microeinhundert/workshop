# repository-checks: agent instructions

Adds to the root `AGENTS.md`.

- **Effect import**: the modules import Effect from `effect` itself, not from `@microeinhundert/workspace-checks/effect` as the workspace-checks docs advise a Check written elsewhere: the house lint rules read Effect's modules from `effect` alone, so `Array.sort` of the subpath reads to `house/no-mutation` as the in-place array method.
- **Adding a Check**: build it with `checkConstructor` and `NoOptionsSchema`, and add its constructor to `CONSTRUCTORS` of `src/app/repository-checks.ts`. Its JSDoc is its only documentation.
- **`commit-subject` starts on every commit**: its entry `src/app/cli.ts` and what it imports stay free of `@microeinhundert/workspace-checks`, whose build a fresh worktree lacks, and of `@effect/platform-node`'s barrel, which doubles the time. So `issues:stale` and `links:web` have entries of their own and are no subcommands. Exit code 65 is the one the hook refuses a commit for: a refusal keeps it, and nothing else takes it.
- **`issues:stale` and `links:web`** must run right after an install, so nothing they import may come from a package that is built first. Judge a change of the reasons of `issues:stale` on the real tracker: a list of more than a few issues is one nobody reads.
- **Testing**: test each Check through `runCheck` over a `temporaryRepository` holding just the files it reads. No suite runs the Checks over this repository.
