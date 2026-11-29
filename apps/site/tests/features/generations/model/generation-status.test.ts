import { assert, describe, it } from '@effect/vitest';
import { DateTime } from 'effect';

import { type GenerationPhase, generationPhase, isGenerationPending, standingStatus } from '#src/features/generations/model/generation-status.ts';
import { A_MINUTE_LATER, CREATED } from '#tests/helpers/generation-records.ts';

describe('Generation status', () => {
  it.each([
    {
      phase: 'active',
      status: 'Submitting',
    },
    {
      phase: 'active',
      status: 'Generating',
    },
    {
      phase: 'ready',
      status: 'Ready',
    },
    {
      phase: 'failed',
      status: 'Rejected',
    },
    {
      phase: 'unknown',
      status: 'Unknown',
    },
    {
      phase: 'deleted',
      status: 'Deleted',
    },
  ] satisfies readonly {
    readonly phase: GenerationPhase;
    readonly status: Parameters<typeof generationPhase>[0];
  }[])('classifies $status as $phase', ({ phase, status }) => {
    assert.strictEqual(generationPhase(status), phase);
  });

  it('counts a submission as still able to progress', () => {
    assert.isTrue(isGenerationPending('Submitting'));
  });

  it('keeps a submission younger than a minute in progress', () => {
    const status = standingStatus(
      {
        created: CREATED,
        status: 'Submitting',
      },
      DateTime.add(CREATED, {
        seconds: 59,
      }),
    );

    assert.strictEqual(status, 'Submitting');
  });

  it('reads a submission a minute old as of unknown outcome, needing attention', () => {
    const status = standingStatus(
      {
        created: CREATED,
        status: 'Submitting',
      },
      A_MINUTE_LATER,
    );

    assert.strictEqual(status, 'Unknown');
    assert.strictEqual(generationPhase(status), 'unknown');
  });

  it('keeps any other status as stored however old it is', () => {
    const status = standingStatus(
      {
        created: CREATED,
        status: 'Pending',
      },
      A_MINUTE_LATER,
    );

    assert.strictEqual(status, 'Pending');
  });
});
