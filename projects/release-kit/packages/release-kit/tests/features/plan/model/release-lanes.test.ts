import { assert, describe, it } from '@effect/vitest';
import { Effect, Result } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { acceptingLanes, requireObservedLane } from '#src/features/plan/model/release-lanes.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';

/**
 * A Project declaring a lane of every source: `prod` and `next` fed by releases (`next` left after a train), `staging`
 * by pushes to `main`, `preview` by pull requests and `hotfix` by manual runs only.
 */
const EVERY_SOURCE: ReleaseConfigInput = {
  lanes: {
    hotfix: {
      approval: true,
      source: 'dispatch',
    },
    next: {
      approval: true,
      source: 'release',
    },
    preview: {
      approval: false,
      source: 'pull_request',
    },
    prod: {
      approval: true,
      source: 'release',
    },
    staging: {
      approval: false,
      source: {
        push: {
          branches: ['main', 'develop'],
        },
      },
    },
  },
  name: 'widgets',
  targets: [
    {
      kind: 'npm',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * A row of the event → lane table: an event and the lanes that accept it.
 */
interface LaneRow {
  readonly event: ReleaseEvent;
  readonly lanes: readonly string[];
  readonly title: string;
}

/**
 * A row of the stable lane table: a configuration's lanes and target, and the lane a stable version is staged into or
 * the notices that say why there is none.
 */
interface StableRow {
  readonly config: ReleaseConfigInput;
  readonly lane: Result.Result<string, readonly string[]>;
  readonly title: string;
}

describe('Release lanes', () => {
  it.effect.each<LaneRow>([
    {
      event: ReleaseEventSchema.cases.push.make({
        branch: 'main',
      }),
      lanes: ['next', 'prod', 'staging'],
      title: 'a push to the default branch starts the `release` lanes and the `push` lanes naming it',
    },
    {
      event: ReleaseEventSchema.cases.push.make({
        branch: 'develop',
      }),
      lanes: ['staging'],
      title: 'a push to another branch starts only the `push` lanes naming it',
    },
    {
      event: ReleaseEventSchema.cases.push.make({
        branch: 'feature',
      }),
      lanes: [],
      title: 'a push to a branch no lane names starts none',
    },
    {
      event: ReleaseEventSchema.cases.pull_request.make({
        branch: 'feature',
        number: 12,
      }),
      lanes: ['preview'],
      title: 'a pull request starts the `pull_request` lanes',
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
      }),
      lanes: ['hotfix', 'next', 'prod'],
      title: 'a manual run on the default branch starts the `dispatch` and `release` lanes',
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'feature',
      }),
      lanes: ['hotfix'],
      title: 'a manual run on another branch starts only the `dispatch` lanes',
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'prod',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
      }),
      lanes: ['prod'],
      title: 'a manual run naming a lane starts that lane alone',
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'gone',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
      }),
      lanes: [],
      title: 'a manual run naming an undeclared lane starts none',
    },
  ])('$title', ({ event, lanes }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(EVERY_SOURCE);

      assert.deepStrictEqual(acceptingLanes(config, event, 'main'), lanes);
    });
  });

  it.effect.each<StableRow>([
    {
      config: {
        ...EVERY_SOURCE,
        lanes: {
          next: {
            approval: true,
            source: 'release',
          },
          prod: {
            approval: true,
            source: 'release',
          },
        },
      },
      lane: Result.succeed('prod'),
      title: 'a stable version goes to the release lane carried under `latest`, never the alphabetically first',
    },
    {
      config: {
        ...EVERY_SOURCE,
        lanes: {
          beta: {
            approval: true,
            source: 'release',
          },
        },
      },
      lane: Result.succeed('beta'),
      title: 'a stable version goes to the only release lane starting a chain',
    },
    {
      config: {
        ...EVERY_SOURCE,
        lanes: {
          beta: {
            approval: true,
            source: 'release',
          },
          canary: {
            approval: true,
            source: 'release',
          },
        },
      },
      lane: Result.fail([
        '@acme/widgets 1.3.0 is a stable version, but the target carries several `release` lanes that start a chain (beta, canary) and none under `latest`, so release-kit cannot tell which one it goes to: carry one of them under `latest` (`distTags`), chain the others after it, or take them out of the target’s `lanes`.',
      ]),
      title: 'a stable version with several first lanes and none under `latest` is not released, with a notice',
    },
  ])('$title', ({ config, lane }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      const found = requireObservedLane(decoded, {
        version: '1.3.0',
        workspace: '@acme/widgets',
      });

      assert.deepStrictEqual(
        Result.map(found, (staging) => {
          return staging.lane;
        }),
        lane,
      );
    });
  });
});
