# @microeinhundert/release-kit

Releases a Project's targets into its lanes from GitHub Actions, driven by one `release.config.ts` per Project: a command line, `release-kit` (`src/app/cli.ts`, with its `effect/cli` subcommands in `src/app/cli/`), which runs from its bundled build behind the committed stub `bin/release-kit.mjs`, and a library entry (`src/app/release-kit.ts`) that exports only `defineConfig` and the configuration types. The design is spec #1280 and the project's decisions 0020 to 0027 ([`docs/adr/`](../../docs/adr/)); the terms are in its [`GLOSSARY.md`](../../GLOSSARY.md), and where new code goes is in the project's [`AGENTS.md`](../../AGENTS.md).

## Configuration

A Project's `release.config.ts` default-exports `defineConfig({ … })`:

```ts
import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: { approval: true, source: 'release' },
    staging: { approval: false, source: { push: { branches: ['main'] } }, verify: true },
  },
  name: 'widgets',
  targets: [{ kind: 'npm', workspace: '@acme/widgets' }],
  verify: { workflow: 'ci.yml' },
});
```

Every subcommand takes its path with `--config`; there is no discovery. Node imports the file with its types stripped through `@microeinhundert/kit-foundation`'s `configModule`, the Schema in `src/features/config/model/release-config.ts` decodes it, refusing unknown keys, and `configProblems` checks the references between its keys (a lane's `after` chain, `verify` and `instance` only on the lane sources that take them, a target's `distTags` only for lanes it carries, the prerelease train's release lane, one target per workspace and kind). Each target's workspace is then resolved from the manifests the repository root's `workspaces` globs name, and an npm target's manifest must name the repository the run releases from (`GITHUB_REPOSITORY`) in `repository.url`, which trusted publishing and provenance need. Every failure prints its message and a `Fix:` line and exits with 1.

## Commands

- `release-kit plan --config <path>` loads the configuration, plans its releases and prints the plan as JSON; in a GitHub Actions job it also writes the plan to the job output `plan` and a summary to the job summary (the `Runner` service, `src/shared/api/runner.ts`). The planner observes nothing yet, so the plan is empty.

## Testing

- `npm run test` (or `npm run test:coverage`, held to 90%) runs the suites with `@effect/vitest`; `npm run typecheck` is one `effect-tsgo tsc -p tsconfig.json` of this package; `npm run lint` runs the house preset with the `release-kit/hexagonal-architecture` rule.
- Configuration loading and workspace resolution are tested over temporary repositories (`@microeinhundert/test-kit`'s `temporaryDirectory`); configuration checks and the planner as tables; the command in-process through `Command.runWith`, with the `it.effect` test console and `tests/helpers/recorded-runner.ts` as the runner.
- The cases of one `layer(…)` block share its test console, so a helper that reads `TestConsole.logLines` or `errorLines` keeps only the lines after those of earlier cases (`runPlan` in `tests/app/cli/plan-command.test.ts`).
- `npm run build` (`vp pack`) bundles `dist/cli.mjs` and `dist/release-kit.mjs` with their declarations; `@microeinhundert/kit-foundation` is bundled, `effect` and `@effect/platform-node` stay dependencies.

## Differences from the conventions

- The bin (`src/app/bin.ts`) and its committed stand-in (`bin/release-kit.mjs`) are held to `PRE_EFFECT_MODULE_RULES`: they run on whatever Node starts them, before Effect loads.
- The library entry re-exports the configuration's surface (`house/no-re-export` off for `src/app/release-kit.ts`).

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
