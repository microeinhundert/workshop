import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, type Predicate, Schema, String } from 'effect';

import { advances, type DeploymentPoint, isOpen, rejects, withStatus } from '#src/features/observe/model/deployments.ts';
import { type Deployment, type DeploymentStatus, DeploymentStatusSchema } from '#src/shared/model/github-records.ts';
import { REJECTED_DEPLOYMENT } from '#tests/helpers/release-scenario.ts';

/**
 * Every point a Deployment can be at: without a status yet, or at the state of its newest one.
 */
const PointSchema = Schema.Union([Schema.Literal('new'), DeploymentStatusSchema.fields.state]);

/**
 * Every point a Deployment can be at: `new`, then every state the schema of a Deployment status has.
 */
const EVERY_POINT: readonly DeploymentPoint[] = ['new', ...DeploymentStatusSchema.fields.state.literals];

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

/**
 * The points among {@link EVERY_POINT} that hold of a Deployment there, sorted.
 */
const pointsWhere = (holds: Predicate.Predicate<Deployment>) => {
  return pipe(
    EVERY_POINT,
    Array.filter((point) => {
      return holds(deploymentAt(point));
    }),
    Array.sort(String.Order),
  );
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
      from: ['in_progress', 'new', 'pending', 'queued'],
      to: 'success',
    },
    {
      from: ['in_progress', 'new', 'pending', 'queued'],
      to: 'failure',
    },
    {
      from: ['in_progress', 'new', 'pending', 'queued'],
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
    const moved = pointsWhere((deployment) => {
      return advances(deployment, to);
    });

    assert.deepStrictEqual(moved, from);
  });

  it.prop('counts a Deployment as open exactly where some status moves it', [PointSchema], ([point]) => {
    const deployment = deploymentAt(point);

    const moves = Array.some(DeploymentStatusSchema.fields.state.literals, (to) => {
      return advances(deployment, to);
    });

    assert.strictEqual(isOpen(deployment), moves);
  });

  it('records a rejection on an open Deployment and on one that failed plainly, never on a released or superseded one', () => {
    assert.deepStrictEqual(pointsWhere(rejects), ['failure', 'in_progress', 'new', 'pending', 'queued']);
  });

  it('records a rejection once: a Deployment whose history holds one takes no second', () => {
    assert.isFalse(rejects(REJECTED_DEPLOYMENT));
  });

  it.prop('moves only an open Deployment, and never to the state it is at', [PointSchema, DeploymentStatusSchema.fields.state], ([point, to]) => {
    const deployment = deploymentAt(point);

    if (advances(deployment, to)) {
      assert.isTrue(isOpen(deployment));
      assert.notStrictEqual(point, to);
    }
  });

  it.prop('a status that moved a Deployment does not move the Deployment it left', [PointSchema, DeploymentStatusSchema.fields.state], ([point, to]) => {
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
    const followed = Array.filter(DeploymentStatusSchema.fields.state.literals, (to) => {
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
