import { assert, describe, it } from '@effect/vitest';

import { type GenerationPhase, generationPhase, isGenerationPending } from '#src/features/generations/model/generation-status.ts';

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
});
