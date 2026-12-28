# How a command fails

The rules for Node.js entry points of the `effect` playbook ([How the repository uses Effect](../../../../.agents/skills/effect/SKILL.md#how-the-repository-uses-effect)) hold in full. What release-kit adds:

- **The exemplar of a failure** is `RunnerWriteFailed` (`src/shared/model/runner-failures.ts`).
- **Another package's failure**: kit-foundation's configuration failures become `ReleaseConfigBroken` (`src/features/config/model/config-failures.ts`, its `reason` the original failure) in `loadReleaseConfig`, and a platform's failure becomes one of the slice that met it.
- **Standard output is the plan's JSON**, so `src/app/cli.ts` reports through kit-foundation's `withFailureReport` and `withLayerFailureReport` and ends through its `exitingTeardown`: a configuration module that keeps a timer would otherwise hold the job's step.
- **An environment variable** is read through `optionalVariable` (`src/shared/api/environment-variable.ts`), which cannot fail, so a service's `make` may read one; the environment's `ConfigProvider` reads an empty one as unset.
