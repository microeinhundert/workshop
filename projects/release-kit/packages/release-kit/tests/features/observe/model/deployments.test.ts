import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { advances } from '#src/features/observe/model/deployments.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { REJECTED_DEPLOYMENT } from '#tests/helpers/release-scenario.ts';

/**
 * A state of a Deployment's newest status, or `new` for a Deployment that has no status yet.
 */
type From = 'new' | DeploymentStatus['state'];

/**
 * Every point a Deployment can be at.
 */
const EVERY_FROM: readonly From[] = ['new', 'error', 'failure', 'inactive', 'in_progress', 'pending', 'queued', 'success'];

/**
 * A row of the table: a state to add, and the points a Deployment moves from by adding it.
 */
interface TransitionRow {
  readonly from: readonly From[];
  readonly to: DeploymentStatus['state'];
}

/**
 * A Deployment at a point: its newest status of that state over an older `pending` one, or no status at all.
 */
const deploymentAt = (from: From): Deployment => {
  if (from !== 'new') {
    return {
      ...REJECTED_DEPLOYMENT,
      statuses: [
        {
          description: '',
          state: from,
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
      from: ['new', 'error', 'failure', 'inactive', 'pending', 'queued', 'success'],
      to: 'in_progress',
    },
    {
      from: ['new', 'error', 'failure', 'inactive', 'in_progress', 'pending', 'queued'],
      to: 'success',
    },
    {
      from: ['new', 'error', 'inactive', 'in_progress', 'pending', 'queued', 'success'],
      to: 'failure',
    },
    {
      from: ['new', 'failure', 'inactive', 'in_progress', 'pending', 'queued', 'success'],
      to: 'error',
    },
    {
      from: ['new', 'error', 'failure', 'in_progress', 'pending', 'queued', 'success'],
      to: 'inactive',
    },
    {
      from: ['new', 'error', 'failure', 'inactive', 'in_progress', 'pending', 'success'],
      to: 'queued',
    },
  ])('adds $to only from the points its row lists', ({ from, to }) => {
    const moved = Array.filter(EVERY_FROM, (point) => {
      return advances(deploymentAt(point), to);
    });

    assert.deepStrictEqual(moved, from);
  });

  it('reads the newest status alone, whatever the history holds', () => {
    assert.isFalse(advances(REJECTED_DEPLOYMENT, 'failure'));
    assert.isTrue(advances(REJECTED_DEPLOYMENT, 'success'));
  });
});
