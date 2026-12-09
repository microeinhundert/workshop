import { describe, it } from '@effect/vitest';
import { Struct } from 'effect';

import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { inProd, type PlanRow, plansRow, PROD_AT_130, released } from '#tests/helpers/lane-plan-rows.ts';
import { planOf, stateWith } from '#tests/helpers/observed-widgets.ts';
import { PUSH_TO_MAIN, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';

describe('Release plan: drift', () => {
  it.effect.each<PlanRow>([
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        drift: [
          {
            current: '1.2.0',
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'corrects a dist-tag moved back by hand to the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        drift: [
          {
            current: '1.4.0',
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.4.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'corrects a dist-tag moved forward by hand to the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.pull_request.make({
        branch: 'feature',
        number: 7,
      }),
      plan: {
        ...planOf(),
        drift: [
          {
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(released({}, PROD_AT_130)),
      title: 'corrects drift on every plan, whatever the event, a dist-tag removed included',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [inProd(7, '1.3.0', ['success', 'in_progress']), inProd(5, '1.4.0', ['inactive', 'success'])],
        ),
      ),
      title: 'reads the intended release from the newest Deployment that succeeded, a rollback included',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [inProd(9, '1.2.0', ['inactive', 'pending']), ...PROD_AT_130],
        ),
      ),
      title: 'never takes a superseded Deployment, which never succeeded, for the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: [
          'The `prod` lane of @acme/widgets has no intended release (no successful Deployment), so its dist-tag `latest` is left at 1.2.0: deploy the release it should run with a manual run of the release workflow (`target` @acme/widgets, `version`, `lane` prod) or `release-kit deploy`.',
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
          },
          [],
        ),
      ),
      title: 'only reports a lane with no intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: [
          'The `prod` lane of @acme/widgets intends 1.3.0, which is no longer on the registry, so its dist-tag `latest` is left as it is: deploy the release it should run with a manual run of the release workflow (`target` @acme/widgets, `version`, `lane` prod) or `release-kit deploy`.',
        ],
      },
      state: stateWith(
        Struct.assign(
          released(
            {
              latest: '1.2.0',
            },
            PROD_AT_130,
          ),
          {
            published: ['1.2.0', '1.4.0'],
          },
        ),
      ),
      title: 'only reports a lane whose intended version left the registry',
    },
  ])('$title', plansRow);
});
