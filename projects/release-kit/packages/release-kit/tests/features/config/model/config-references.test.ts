import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import { configProblems } from '#src/features/config/model/config-references.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The problems of a configuration that differs from the valid one by the given fields.
 */
const problemsWith = (fields: Partial<ReleaseConfigInput>) => {
  return Effect.map(decodedConfig(Struct.assign(VALID_CONFIG, fields)), configProblems);
};

/**
 * A row of the table: a configuration's differing fields and the one problem found in it.
 */
interface ProblemRow {
  readonly fields: Partial<ReleaseConfigInput>;
  readonly problem: string;
  readonly title: string;
}

describe('Config references', () => {
  it.effect('finds no problem in a configuration whose references hold', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({});

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect.each<ProblemRow>([
    {
      fields: {
        lanes: {},
      },
      problem: "`lanes` declares no lane: declare at least one, such as `prod: { approval: true, source: 'release' }`",
      title: 'no lane',
    },
    {
      fields: {
        lanes: {
          next: {
            after: 'prd',
            approval: true,
            source: 'release',
          },
          prod: {
            approval: true,
            source: 'release',
          },
        },
      },
      problem: '`lanes.next.after` names `prd`, which `lanes` does not declare: name a declared `release` lane',
      title: 'an `after` that names no lane',
    },
    {
      fields: {
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
          staging: {
            after: 'prod',
            approval: false,
            source: 'dispatch',
          },
        },
      },
      problem: '`lanes.staging.after` chains a `dispatch` lane: only a `release` lane follows another; remove `after`',
      title: 'an `after` on a lane that is not a release lane',
    },
    {
      fields: {
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
          stable: {
            after: 'staging',
            approval: true,
            source: 'release',
          },
          staging: {
            approval: false,
            source: 'dispatch',
          },
        },
      },
      problem: '`lanes.stable.after` names `staging`, a `dispatch` lane: a release is promoted only from a `release` lane',
      title: 'an `after` that names a lane that is not a release lane',
    },
    {
      fields: {
        lanes: {
          one: {
            after: 'two',
            approval: true,
            source: 'release',
          },
          two: {
            after: 'one',
            approval: true,
            source: 'release',
          },
        },
      },
      problem: '`lanes.one.after` leads back to `one` (one → two → one): end the chain at a lane without `after`',
      title: 'an `after` chain that loops',
    },
    {
      fields: {
        lanes: {
          prod: {
            approval: true,
            source: 'release',
            verify: true,
          },
        },
      },
      problem: '`lanes.prod.verify` is set on a `release` lane, which is always verified: remove it',
      title: 'a `verify` on a release lane',
    },
    {
      fields: {
        lanes: {
          preview: {
            approval: false,
            instance: 'pr-{number}',
            source: 'dispatch',
          },
          prod: {
            approval: true,
            source: 'release',
          },
        },
      },
      problem: '`lanes.preview.instance` is set on a `dispatch` lane: only a `pull_request` lane has instances; remove it',
      title: 'an `instance` on a lane that is not a pull request lane',
    },
    {
      fields: {
        targets: [
          {
            distTags: {
              staging: 'canary',
            },
            kind: 'npm',
            lanes: ['prod'],
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: "`targets[0].distTags` names `staging`, a lane the target does not carry: add it to the target's `lanes` or remove it",
      title: 'a dist-tag for a lane the target does not carry',
    },
    {
      fields: {
        lanes: {
          preview: {
            approval: false,
            instance: 'pr-{number}',
            source: 'pull_request',
          },
          prod: {
            approval: true,
            source: 'release',
          },
        },
        targets: [
          {
            distTags: {
              preview: 'next',
            },
            kind: 'npm',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: "`targets[0].distTags` names `preview`, a lane the target does not carry: add it to the target's `lanes` or remove it",
      title: 'a dist-tag for a pull request lane, which a target without `lanes` does not carry',
    },
    {
      fields: {
        prerelease: 'beta',
      },
      problem: "`prerelease` is `beta`, but `lanes` declares no `beta` lane: declare `beta: { approval: true, source: 'release' }` for the train to deploy to",
      title: 'a prerelease train without its lane',
    },
    {
      fields: {
        prerelease: 'staging',
      },
      problem: "`prerelease` is `staging`, whose lane is a `push` lane: the train deploys to a `release` lane of its tag's name",
      title: 'a prerelease train whose lane is not a release lane',
    },
    {
      fields: {
        prerelease: 'next',
      },
      problem: '`prerelease` is `next`, whose lane follows `prod`: a train releases into its lane first; remove `lanes.next.after`',
      title: 'a prerelease train whose lane is promoted into from another',
    },
    {
      fields: {
        prerelease: 'prod',
      },
      problem: '`prerelease` is `prod`, which `targets[0]` carries under `latest`: a prerelease never becomes `latest`; name the train after another lane, or set `targets[0].distTags.prod`',
      title: 'a prerelease train an npm target carries under `latest`',
    },
    {
      fields: {
        lanes: {
          beta: {
            approval: true,
            source: 'release',
          },
          prod: {
            approval: true,
            source: 'release',
          },
        },
        prerelease: 'beta',
        targets: [
          {
            distTags: {
              beta: 'latest',
            },
            kind: 'npm',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`prerelease` is `beta`, which `targets[0]` carries under `latest`: a prerelease never becomes `latest`; name the train after another lane, or set `targets[0].distTags.beta`',
      title: "a prerelease train whose lane a target's `distTags` maps to `latest`",
    },
    {
      fields: {
        targets: [
          {
            kind: 'npm',
            workspace: '@acme/widgets',
          },
          {
            kind: 'npm',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[1]` ships `@acme/widgets` as `npm` again: a workspace has at most one target of each kind; remove one',
      title: 'a workspace with two targets of one kind',
    },
  ])('finds $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });
});
