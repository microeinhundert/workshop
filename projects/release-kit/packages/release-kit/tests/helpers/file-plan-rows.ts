import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFiles } from '#src/features/observe/model/observed-state.ts';
import { NO_FILES, planFiles } from '#src/features/plan/model/file-plan.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';

/**
 * What the planner does about files.
 */
type FilePlan = Pick<ReleasePlan, 'filePublications' | 'fileReleases' | 'notices'>;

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
