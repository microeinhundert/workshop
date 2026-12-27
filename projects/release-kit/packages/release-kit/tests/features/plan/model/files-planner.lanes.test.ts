import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { NO_FILES } from '#src/features/plan/model/files-plan.ts';
import { type FilesRow, noted, plannedFiles } from '#tests/helpers/files-plan-rows.ts';
import { FILE_RELEASE, FILES_CONFIG, observedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';

/**
 * A lane fed by releases without approval.
 */
const OPEN_LANE: ReleaseConfigInput['lanes'][string] = {
  approval: false,
  source: 'release',
};

/**
 * {@link FILES_CONFIG} with a `next` lane beside `prod`.
 */
const TWO_LANES: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    next: OPEN_LANE,
    prod: OPEN_LANE,
  },
};

/**
 * Two lanes of which none is `prod`.
 */
const NO_PROD: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    canary: OPEN_LANE,
    next: OPEN_LANE,
  },
};

/**
 * One lane that is not called `prod`.
 */
const ONE_LANE: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    stable: OPEN_LANE,
  },
};

describe('File plan: lanes', () => {
  it.effect.each<FilesRow>([
    {
      config: {
        ...TWO_LANES,
        prerelease: 'next',
      },
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: noted('@acme/widgets 1.3.0 is a stable version, but widgets is in its `next` prerelease train, which makes no stable release: it is released once the train ends.'),
      title: 'holds a stable version back during a prerelease train',
    },
    {
      config: TWO_LANES,
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
      },
      title: 'releases a stable version into `prod` where the target carries several lanes',
    },
    {
      config: ONE_LANE,
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            lane: 'stable',
          },
        ],
      },
      title: 'releases a stable version into the only lane where none is `prod`',
    },
    {
      config: NO_PROD,
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: noted(
        '@acme/widgets 1.3.0 is a stable version, but the target carries several `release` lanes that start a chain (canary, next) and none is `prod`, so release-kit cannot tell which one it goes to: call one `prod`, or name one in the target’s `lanes`.',
      ),
      title: 'leaves a stable version with several lanes of which none is `prod`, saying so',
    },
    {
      config: TWO_LANES,
      files: observedFiles(unreleasedFiles('1.3.0-next.0')),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            files: ['schema.json', 'widgets-1.3.0-next.0.tar.gz'],
            lane: 'next',
            prerelease: true,
            tag: 'widgets@1.3.0-next.0',
            version: '1.3.0-next.0',
          },
        ],
      },
      title: 'releases a prerelease into the lane of its pre tag, marked as one, though no stable version was released',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0-next.0')),
      plan: noted('@acme/widgets 1.3.0-next.0 is a prerelease, but the target carries no `release` lane named after its pre tag, so it is not released.'),
      title: 'leaves a prerelease with no lane of its pre tag, saying so',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });
});
