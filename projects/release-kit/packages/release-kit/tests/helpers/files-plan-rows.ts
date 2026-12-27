import { Effect, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { type FilePlan, NO_FILES } from '#src/features/plan/model/files-plan.ts';
import { planFiles } from '#src/features/plan/model/files-planner.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { draftedFiles, FILES_CONFIG, filesDeployment, observedFiles } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';

/**
 * A row of the file planner's table: the observed files and the plan a run makes of them, a push to `main` in the
 * widgets Project with nothing pending where the row does not say otherwise.
 */
export interface FilesRow {
  readonly bumped?: readonly string[];
  readonly config?: ReleaseConfigInput;
  readonly event?: ReleaseEvent;
  readonly files: ObservedFiles;
  readonly plan: FilePlan;
  readonly title: string;
}

/**
 * 1.3.0 tagged and drafted with every file.
 */
export const COMPLETE = draftedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz');

/**
 * 1.3.0 observed with its Deployment into `prod`, whose statuses are given, newest first.
 */
export const deployed = (version: ObservedFilesVersion, ...statuses: readonly DeploymentStatus[]): ObservedFiles => {
  const deployment = filesDeployment('1.3.0', statuses);

  return observedFiles(
    {
      ...version,
      deployment: Option.some(deployment),
    },
    [deployment],
  );
};

/**
 * What the plan says of 1.3.0 with two GitHub Releases on its tag.
 */
export const SECOND_RELEASE = "@acme/widgets 1.3.0 has 2 GitHub Releases on widgets@1.3.0, so it is not published: delete the extra ones, keeping the one that is this release's.";

/**
 * A manual run that gives 1.3.0 up.
 */
export const REJECTING = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  reject: {
    version: '1.3.0',
    workspace: '@acme/widgets',
  },
});

/**
 * A plan that only notes something.
 */
export const noted = (...notices: readonly string[]): FilePlan => {
  return {
    ...NO_FILES,
    notices,
  };
};

/**
 * The plan of a row's files for its run.
 */
export const plannedFiles = Effect.fnUntraced(function* ({ bumped = [], config = FILES_CONFIG, event = PUSH_TO_MAIN, files }: Omit<FilesRow, 'plan' | 'title'>) {
  const decoded = yield* decodedConfig(config);

  return planFiles(
    decoded,
    {
      bumped,
      commit: RELEASED_COMMIT,
      defaultBranch: 'main',
      files: [files],
      sites: [],
      targets: [],
    },
    event,
  );
});
