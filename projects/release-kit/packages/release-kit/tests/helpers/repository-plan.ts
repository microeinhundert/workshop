import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { ConfigProvider, Effect, FileSystem, Option, Path, pipe, Ref, Schema, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { ReleasePlanSchema } from '#src/features/plan/model/release-plan.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * The repository's name on GitHub as a manifest's `repository.url` gives it.
 */
const decodeRepositoryUrl = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      repository: Schema.Struct({
        url: Schema.String,
      }),
    }),
  ),
);

/**
 * Reads the plan a job printed as its `plan` output.
 */
const decodePlan = Schema.decodeEffect(Schema.fromJsonString(ReleasePlanSchema));

/**
 * The absolute path of a file of the repository release-kit is developed in, from the repository root.
 */
export const repositoryFile = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return path.join(root, relative);
});

/**
 * The `<owner>/<name>` of the repository a workspace's manifest names in `repository.url`, as a job's
 * `GITHUB_REPOSITORY` gives it, read rather than written down so that no test names the repository.
 */
export const manifestRepository = Effect.fnUntraced(function* (manifest: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* repositoryFile(manifest);
  const text = yield* fileSystem.readFileString(file);
  const { repository } = yield* decodeRepositoryUrl(text);

  return pipe(
    repository.url,
    String.match(/github\.com\/(?<name>[\w.-]+\/[\w.-]+?)(?:\.git)?$/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.name;
    }),
    Option.getOrElse(() => {
      return repository.url;
    }),
  );
});

/**
 * Where a repository plan runs: the configuration's path relative to the repository root, the manifest that names the
 * repository, the event's variables, and the world whose GitHub, npm and git it reads (an empty one unless given).
 */
export interface RepositoryPlanRun {
  readonly config: string;
  readonly env: {
    readonly [key: string]: string;
  };
  readonly manifest: string;
  readonly world?: FakeWorld;
}

/**
 * Runs `release-kit job plan` over a configuration of this repository as it is laid out (its workspaces, its shared
 * `.changeset/` read by the live Changesets service, its other Projects), with GitHub, npm and git the world's, and
 * returns what it printed and reported, and the plan it set as its output.
 */
export const repositoryJobPlan = Effect.fn('repositoryJobPlan')(function* (run: RepositoryPlanRun) {
  const report = yield* emptyReport;
  const world = run.world ?? (yield* makeWorld());
  const config = yield* repositoryFile(run.config);
  const repository = yield* manifestRepository(run.manifest);

  const provider = ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: repository,
      ...run.env,
    },
  });

  const exit = yield* releaseKit(['job', 'plan', '--config', config]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    withWorldPlatforms(world),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
    Effect.exit,
  );

  const reported = yield* Ref.get(report);
  const plan = yield* Effect.option(decodePlan(reported.outputs.plan ?? ''));

  return {
    errors: yield* TestConsole.errorLines,
    exit,
    plan,
    report: reported,
  };
});

/**
 * A push to `main`.
 */
export const PUSH_TO_MAIN = {
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF_NAME: 'main',
};
