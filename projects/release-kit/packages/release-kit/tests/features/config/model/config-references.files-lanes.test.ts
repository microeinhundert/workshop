import { assert, describe, it } from '@effect/vitest';
import { Effect, Record, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { type ProblemRow, problemsWith } from '#tests/helpers/config-references.ts';
import { FILES_TARGET, NPM_TARGET, OPEN_LANES, PAGES_TARGET } from '#tests/helpers/files-targets.ts';

/**
 * Two lanes a stable version could go to, none called `prod`.
 */
const NO_PROD: ReleaseConfigInput['lanes'] = {
  next: {
    approval: false,
    source: 'release',
  },
  stable: {
    approval: false,
    source: 'release',
  },
};

describe('Config references of the lanes of files targets', () => {
  it.effect.each<ProblemRow>([
    {
      fields: {
        targets: [
          {
            ...FILES_TARGET,
            lanes: ['staging'],
          },
        ],
      },
      problem: '`targets[0].lanes` names `staging`, a `push` lane, which a files target declines: it is released into `release` lanes only, since its files are attached to a GitHub Release; remove it',
      title: 'a push lane',
    },
    {
      fields: {
        lanes: {
          ...OPEN_LANES,
          preview: {
            approval: false,
            source: 'pull_request',
          },
        },
        targets: [
          {
            ...FILES_TARGET,
            lanes: ['prod', 'preview'],
          },
        ],
      },
      problem: '`targets[0].lanes` names `preview`, a `pull_request` lane, which a files target declines: it is released into `release` lanes only, since its files are attached to a GitHub Release; remove it',
      title: 'a pull request lane',
    },
    {
      fields: {
        lanes: {
          ...OPEN_LANES,
          hotfix: {
            approval: false,
            source: 'dispatch',
          },
        },
        targets: [
          {
            ...FILES_TARGET,
            lanes: ['prod', 'hotfix'],
          },
        ],
      },
      problem: '`targets[0].lanes` names `hotfix`, a `dispatch` lane, which a files target declines: it is released into `release` lanes only, since its files are attached to a GitHub Release; remove it',
      title: 'a dispatch lane',
    },
    {
      fields: {
        lanes: {
          ...OPEN_LANES,
          stable: {
            after: 'prod',
            approval: false,
            source: 'release',
          },
        },
        targets: [
          {
            ...FILES_TARGET,
            lanes: ['prod', 'stable'],
          },
        ],
      },
      problem: '`targets[0].lanes` names `stable`, a `release` lane, which a files target declines: the lane follows `prod`, and a published file keeps its address, so there is nothing to promote; remove it',
      title: 'a chained lane',
    },
    {
      fields: {
        lanes: {
          hotfix: {
            approval: false,
            source: 'dispatch',
          },
        },
        targets: [FILES_TARGET],
      },
      problem: "`targets[0]` is a files target, but `lanes` declares no `release` lane without `after`, which is where its files are released: declare one, such as `prod: { approval: false, source: 'release' }`",
      title: 'no lane to release into',
    },
    {
      fields: {
        targets: [FILES_TARGET],
      },
      problem:
        '`lanes.prod.approval` is `true`, but `targets[0]` is a files target without an npm target of its workspace, whose approval on npm would be the lane’s, and files alone cannot be approved yet: set `approval: false`, or name only lanes without approval in `targets[0].lanes`',
      title: 'approval of files alone',
    },
    {
      fields: {
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
        },
        targets: [PAGES_TARGET, FILES_TARGET],
      },
      problem:
        '`lanes.prod.approval` is `true`, but `targets[1]` is a files target without an npm target of its workspace, whose approval on npm would be the lane’s, and files alone cannot be approved yet: set `approval: false`, or name only lanes without approval in `targets[1].lanes`',
      title: 'approval of files beside a site',
    },
    {
      fields: {
        lanes: NO_PROD,
        targets: [FILES_TARGET],
      },
      problem: '`targets[0]` is a files target alone in its workspace, and its stable versions could go to next or stable: call the lane they go to `prod`, or name only that one in `targets[0].lanes`',
      title: 'several lanes for the stable versions of files alone',
    },
    {
      fields: {
        lanes: NO_PROD,
        targets: [PAGES_TARGET, FILES_TARGET],
      },
      problem: '`targets[0]` carries the lanes next, stable, but a Pages target deploys the one site GitHub Pages serves: name one of them in `targets[0].lanes`',
      title: 'several lanes for the stable versions of files beside a site',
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
        targets: [
          NPM_TARGET,
          {
            ...FILES_TARGET,
            lanes: ['prod'],
          },
        ],
      },
      problem: '`targets[1]` is released into prod, but `targets[0]`, which ships the same workspace, into beta, prod: the targets that share a GitHub Release are released into the same lanes; give both the same `lanes`',
      title: 'other first lanes than the npm target',
    },
    {
      fields: {
        lanes: {
          ...OPEN_LANES,
          snapshot: {
            approval: false,
            source: {
              push: {
                branches: ['main'],
              },
            },
          },
        },
        targets: [
          {
            ...NPM_TARGET,
            lanes: ['snapshot'],
          },
          FILES_TARGET,
        ],
      },
      problem: '`targets[1]` is released into prod, but `targets[0]`, which ships the same workspace, into none: the targets that share a GitHub Release are released into the same lanes; give both the same `lanes`',
      title: 'a package that is never released beside it',
    },
  ])('reports $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });

  it.effect('takes a chained lane the npm target carries and the files are left out of', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({
        targets: [NPM_TARGET, FILES_TARGET],
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('takes several lanes without a `prod` beside an npm target, whose version says the lane', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({
        lanes: Record.map(
          NO_PROD,
          Struct.assign({
            approval: true,
          }),
        ),
        targets: [
          {
            distTags: {
              stable: 'latest',
            },
            kind: 'npm',
            workspace: '@acme/widgets',
          },
          FILES_TARGET,
        ],
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('takes several lanes of files alone where the target names one of them', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({
        lanes: NO_PROD,
        targets: [
          {
            ...FILES_TARGET,
            lanes: ['stable'],
          },
        ],
      });

      assert.deepStrictEqual(problems, []);
    });
  });
});
