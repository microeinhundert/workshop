import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Result, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { requireObservedLane } from '#src/features/plan/model/release-lanes.ts';
import { deployed, plannedFiles } from '#tests/helpers/files-plan-rows.ts';
import { NPM_TARGET, OPEN_LANES } from '#tests/helpers/files-targets.ts';
import { draftedFiles, FILES_CONFIG, observedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';

/**
 * A lane fed by releases.
 */
const OPEN_LANE: ReleaseConfigInput['lanes'][string] = {
  approval: false,
  source: 'release',
};

/**
 * {@link FILES_CONFIG} with an npm target of the same workspace that carries
 * lanes under the given dist-tags, in a Project with the given lanes.
 */
const besideNpm = (lanes: ReleaseConfigInput['lanes'], distTags: { readonly [Lane in string]: string } = {}): ReleaseConfigInput => {
  return {
    ...FILES_CONFIG,
    lanes,
    targets: [
      {
        ...NPM_TARGET,
        distTags,
        kind: 'npm',
      },
      ...FILES_CONFIG.targets,
    ],
  };
};

/**
 * A row of the table: a configuration, a version and the lane both targets of its workspace release it into.
 */
interface SharedLaneRow {
  readonly config: ReleaseConfigInput;
  readonly lane: string;
  readonly title: string;
  readonly version: string;
}

describe('File plan: lanes beside an npm target', () => {
  it.effect.each<SharedLaneRow>([
    {
      config: besideNpm(
        {
          next: OPEN_LANE,
          stable: OPEN_LANE,
        },
        {
          stable: 'latest',
        },
      ),
      lane: 'stable',
      title: 'a stable version goes to the lane under `latest` where none is called `prod`',
      version: '1.3.0',
    },
    {
      config: besideNpm(
        {
          ...OPEN_LANES,
          stable: OPEN_LANE,
        },
        {
          prod: 'prod',
          stable: 'latest',
        },
      ),
      lane: 'stable',
      title: 'a stable version goes to the lane under `latest` though another is called `prod`',
      version: '1.3.0',
    },
    {
      config: besideNpm({
        ...OPEN_LANES,
        next: OPEN_LANE,
      }),
      lane: 'prod',
      title: 'a stable version goes to `prod`, which carries `latest` unless told otherwise',
      version: '1.3.0',
    },
    {
      config: besideNpm({
        stable: OPEN_LANE,
      }),
      lane: 'stable',
      title: 'a stable version goes to the only lane',
      version: '1.3.0',
    },
    {
      config: besideNpm(
        {
          next: OPEN_LANE,
          stable: OPEN_LANE,
        },
        {
          stable: 'latest',
        },
      ),
      lane: 'next',
      title: 'a prerelease goes to the lane of its pre tag',
      version: '1.3.0-next.0',
    },
  ])('$title', ({ config, lane, version }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      const npm = requireObservedLane(decoded, {
        version,
        workspace: '@acme/widgets',
      });

      const plan = yield* plannedFiles({
        config,
        files: observedFiles(unreleasedFiles(version)),
      });

      assert.deepStrictEqual(Result.map(npm, Struct.get('lane')), Result.succeed(lane));
      assert.deepStrictEqual(Array.map(plan.fileReleases, Struct.get('lane')), [lane]);
      assert.deepStrictEqual(plan.notices, []);
    });
  });

  it.effect('says of a version no lane takes what the npm target says of it', () => {
    return Effect.gen(function* () {
      const config = besideNpm({
        ...OPEN_LANES,
        next: OPEN_LANE,
      });

      const decoded = yield* decodedConfig(config);

      const npm = requireObservedLane(decoded, {
        version: '1.3.0-beta.0',
        workspace: '@acme/widgets',
      });

      const plan = yield* plannedFiles({
        config,
        files: observedFiles(unreleasedFiles('1.3.0-beta.0')),
      });

      assert.deepStrictEqual(npm, Result.fail(plan.notices));
      assert.strictEqual(plan.notices.length, 1);
    });
  });

  it.effect('keeps a version in the lane of its Deployment whatever lane carries `latest` since', () => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles({
        config: besideNpm(
          {
            ...OPEN_LANES,
            stable: OPEN_LANE,
          },
          {
            prod: 'prod',
            stable: 'latest',
          },
        ),
        files: deployed(draftedFiles('1.3.0', 'schema.json'), {
          description: '',
          state: 'pending',
        }),
      });

      assert.deepStrictEqual(Array.map(plan.fileReleases, Struct.get('lane')), ['prod']);
    });
  });
});
