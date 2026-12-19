import type { FileTree } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Ref, type Schema } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * A git repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`, with the given
 * release configuration at its root, committed.
 */
export const repositoryWith = Effect.fn('repositoryWith')(function* (config: Schema.Json) {
  const files: FileTree = {
    'package.json': {
      name: '@acme/widgets',
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      version: '1.0.0',
    },
    'release.config.ts': yield* configModuleText(config),
  };

  return yield* committedRepository(files);
});

/**
 * Where a case's plan runs: the world whose GitHub, npm and git it reads (an empty one unless given), with the case's
 * overrides, and the command it runs (`plan` unless given).
 */
export interface PlanWorld {
  readonly command?: readonly string[];
  readonly overrides?: PortOverrides;
  readonly world?: FakeWorld;
}

/**
 * Runs `release-kit plan --config <file>` in a job of the given repository, with a recording runner and console and
 * the world's GitHub, npm and git, and returns what it printed and reported, or its failure.
 */
export const runPlan = Effect.fn('runPlan')(function* (configFile: string, env: { readonly [key: string]: string }, where: PlanWorld = {}) {
  const report = yield* emptyReport;
  const world = where.world ?? (yield* makeWorld());

  const provider = ConfigProvider.fromEnv({
    env,
  });

  const exit = yield* releaseKit([...(where.command ?? ['plan']), '--config', configFile]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    withWorldPlatforms(world, where.overrides),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
    Effect.exit,
  );

  const errors = yield* TestConsole.errorLines;
  const lines = yield* TestConsole.logLines;
  const reported = yield* Ref.get(report);

  return {
    errors,
    exit,
    lines,
    report: reported,
  };
});

/**
 * The environment of a GitHub Actions job of the `acme/widgets` repository.
 */
export const JOB_ENV = {
  GITHUB_REPOSITORY: 'acme/widgets',
};
