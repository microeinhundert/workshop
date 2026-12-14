import { assert, describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';

import { advances, type DeploymentPoint, isOpen, withStatus } from '#src/features/observe/model/deployments.ts';
import { type Deployment, type DeploymentStatus, DeploymentStatusSchema } from '#src/shared/model/github-records.ts';
import { REJECTED_DEPLOYMENT } from '#tests/helpers/release-scenario.ts';

/**
 * Every state a Deployment status has.
 */
const StateSchema = DeploymentStatusSchema.fields.state;

/**
 * Every point a Deployment can be at: without a status yet, or at the state of its newest one.
 */
const PointSchema = Schema.Union([Schema.Literal('new'), StateSchema]);

/**
 * Every point a Deployment can be at, in the order the rows list them.
 */
const EVERY_POINT: readonly DeploymentPoint[] = ['new', 'error', 'failure', 'inactive', 'in_progress', 'pending', 'queued', 'success'];

/**
 * A row of the table: a state to add, and the points a Deployment moves from by adding it.
 */
interface TransitionRow {
  readonly from: readonly DeploymentPoint[];
  readonly to: DeploymentStatus['state'];
}

/**
 * A Deployment at a point: its newest status of that state over an older `pending` one, or no status at all.
 */
const deploymentAt = (point: DeploymentPoint): Deployment => {
  if (point !== 'new') {
    return {
      ...REJECTED_DEPLOYMENT,
      statuses: [
        {
          description: '',
          state: point,
        },
        {
          description: '',
          state: 'pending',
        },
      ],
    };
  }

  return {
    ...REJECTED_DEPLOYMENT,
    statuses: [],
  };
};

describe('Deployment status transitions', () => {
  it.each<TransitionRow>([
    {
      from: ['new'],
      to: 'pending',
    },
    {
      from: ['new', 'pending', 'queued'],
      to: 'in_progress',
    },
    {
      from: ['new', 'in_progress', 'pending', 'queued'],
      to: 'success',
    },
    {
      from: ['new', 'in_progress', 'pending', 'queued'],
      to: 'failure',
    },
    {
      from: ['new', 'in_progress', 'pending', 'queued'],
      to: 'inactive',
    },
    {
      from: [],
      to: 'error',
    },
    {
      from: [],
      to: 'queued',
    },
  ])('adds $to only from the points its row lists', ({ from, to }) => {
    const moved = Array.filter(EVERY_POINT, (point) => {
      return advances(deploymentAt(point), to);
    });

    assert.deepStrictEqual(moved, from);
  });

  it.prop('moves only an open Deployment, and never to the state it is at', [PointSchema, StateSchema], ([point, to]) => {
    const deployment = deploymentAt(point);

    if (advances(deployment, to)) {
      assert.isTrue(isOpen(deployment));
      assert.notStrictEqual(point, to);
    }
  });

  it.prop('a status that moved a Deployment does not move the Deployment it left', [PointSchema, StateSchema], ([point, to]) => {
    const deployment = deploymentAt(point);

    const moved = withStatus(deployment, {
      description: '',
      state: to,
    });

    if (advances(deployment, to)) {
      assert.isFalse(advances(moved, to));
    }
  });

  it('keeps a recorded rejection the newest status: nothing follows it', () => {
    const followed = Array.filter(StateSchema.literals, (to) => {
      return advances(REJECTED_DEPLOYMENT, to);
    });

    assert.deepStrictEqual(followed, []);
  });

  it('puts an added status first, over the ones the Deployment had', () => {
    const moved = withStatus(deploymentAt('pending'), {
      description: 'Moving.',
      state: 'in_progress',
    });

    assert.deepStrictEqual(
      Array.map(moved.statuses, (status) => {
        return status.state;
      }),
      ['in_progress', 'pending', 'pending'],
    );
  });
});
