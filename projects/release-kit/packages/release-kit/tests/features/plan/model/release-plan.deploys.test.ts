import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { eventProblems } from '#src/features/plan/model/deploy-request.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { CHAINED, deployRun, inProd, inStaging, type PlanRow, plansRow, PROD_AT_130, released } from '#tests/helpers/lane-plan-rows.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { planOf, stateWith } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';

/**
 * A row of the event's refusals: the problems the plan refuses an event with.
 */
interface ProblemRow {
  readonly config: ReleaseConfigInput;
  readonly event: ReleaseEvent;
  readonly problems: readonly string[];
  readonly title: string;
}

describe('Release plan: manual deployments', () => {
  it.effect.each<PlanRow>([
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0'),
      plan: {
        ...planOf(),
        deploys: [
          {
            distTag: 'latest',
            from: '1.3.0',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.2.0',
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'rolls a lane back to an older published release a manual run names, releasing nothing else',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.3.0'),
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'deploys nothing where the lane already intends the release a manual run names',
    },
  ])('$title', plansRow);

  it.effect.each<ProblemRow>([
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.push.make({
        branch: 'feature',
      }),
      problems: ['no lane of widgets accepts a push to `feature`'],
      title: 'refuses an event no lane accepts',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.pull_request.make({
        branch: 'feature',
        number: 7,
      }),
      problems: ['no lane of widgets accepts pull request #7'],
      title: 'refuses a pull request where no lane takes them',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('staging', '1.2.0'),
      problems: ['no lane of widgets accepts a manual run deploying to `staging`'],
      title: 'refuses a deployment to an undeclared lane',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0', '@acme/gadgets'),
      problems: ['`target` names `@acme/gadgets`, which is no npm target of widgets carrying the `prod` lane'],
      title: 'refuses a deployment of a package the Project does not ship',
    },
    {
      config: FILES_CONFIG,
      event: deployRun('prod', '1.2.0'),
      problems: ['`target` names `@acme/widgets`, a files target of widgets, whose versions are released by the run that finds every file attached and are never rolled back: release a new version instead'],
      title: 'refuses a deployment of a files target, whose releases no manual run repeats or undoes',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.5.0'),
      problems: ['@acme/widgets 1.5.0 is not published on the registry, so it cannot be deployed'],
      title: 'refuses a deployment of an unpublished version',
    },
    {
      config: CHAINED,
      event: deployRun('prod', '1.4.0'),
      problems: ["@acme/widgets 1.4.0 was never current on `staging`, the lane `prod` follows, so it cannot skip that lane's approval"],
      title: 'refuses a promotion that skips the lane before',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'prod',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
        reject: {
          version: '1.4.0',
          workspace: '@acme/widgets',
        },
      }),
      problems: ['a manual run either records a rejection (`reject`) or deploys (`target`, `version`, `lane`), not both'],
      title: 'refuses a manual run that rejects and deploys at once',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0'),
      problems: [],
      title: 'accepts a rollback to an older published release',
    },
  ])('$title', ({ config, event, problems }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      const state = stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [inStaging(9, '1.3.0', ['success']), ...PROD_AT_130],
        ),
      );

      assert.deepStrictEqual(eventProblems(decoded, state, event), problems);
    });
  });

  it.effect('refuses a deployment of a version the lane rejected', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(WIDGETS_CONFIG);

      const rejected: Deployment = {
        ...inProd(4, '1.2.0', []),
        statuses: [
          {
            description: 'release-kit: rejected',
            state: 'failure',
          },
        ],
      };

      const state = stateWith(released({}, [rejected]));

      assert.deepStrictEqual(eventProblems(decoded, state, deployRun('prod', '1.2.0')), ['@acme/widgets 1.2.0 was rejected for `prod`, so it is never deployed there']);
    });
  });
});
