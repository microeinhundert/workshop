import { commandRuns } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Path, Ref, type Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * A git repository of one npm workspace named `@acme/widgets` whose manifest names
 * `acme/widgets`, at 1.0.0, with the given release configuration at its root, committed.
 */
const repositoryWith = Effect.fn('repositoryWith')(function* (config: Schema.Json) {
  return yield* committedRepository({
    'package.json': {
      name: '@acme/widgets',
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      version: '1.0.0',
    },
    'release.config.ts': yield* configModuleText(config),
  });
});

/**
 * The environment of a job.
 */
export type JobEnv = { readonly [Key in string]: string };

/**
 * A `release-kit job` call: its stage, the job's environment and the further arguments.
 */
interface JobCall {
  readonly env: JobEnv;
  readonly more: readonly string[];
  readonly stage: string;
}

/**
 * Runs `release-kit job <stage> --config <file>` and the given further arguments in a job of `acme/widgets` with the
 * given environment, against an empty world, and returns what it printed and reported, or its failure.
 */
export const runJobWith = Effect.fn('runJobWith')(function* (config: Schema.Json, call: JobCall) {
  const path = yield* Path.Path;
  const root = yield* repositoryWith(config);
  const report = yield* emptyReport;
  const world = yield* makeWorld();

  const provider = ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: 'acme/widgets',
      ...call.env,
    },
  });

  const exit = yield* releaseKit(['job', call.stage, '--config', path.join(root, 'release.config.ts'), ...call.more]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    withWorldPlatforms(world),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
    Effect.exit,
  );

  return {
    errors: yield* TestConsole.errorLines,
    exit,
    report: yield* Ref.get(report),
  };
});

/**
 * Runs `release-kit job <stage>` ({@link runJobWith}) on the valid configuration.
 */
export const runJob = (stage: string, env: JobEnv, more: readonly string[] = []) => {
  return runJobWith(VALID_CONFIG, {
    env,
    more,
    stage,
  });
};

/**
 * A push to `main`.
 */
export const PUSH = {
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF_NAME: 'main',
};
