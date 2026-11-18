import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { GenerationRef } from '@/shared/model/identity';

import { run } from './helpers/effects';

type Check = Parameters<typeof waitForGeneration>[3];

const pending = {
  draft_id: 'draft',
  id: 'request',
  polling_url: 'private-poll-url',
  status: 'Pending',
};

describe('Polling deadline boundaries', () => {
  it('uses an integer timeout for a fractional remaining budget', async () => {
    let elapsed = 0;
    const check = vi
      .fn<Check>()
      .mockReturnValueOnce(Effect.succeed(pending))
      .mockReturnValueOnce(Effect.succeed({ ...pending, status: 'Ready' }));
    const time = {
      millis: Effect.sync(() => {
        return elapsed;
      }),
      sleep: () => {
        return Effect.sync(() => {
          elapsed = 19_999.9;
        });
      },
      timestamp: Effect.succeed(''),
    };
    await run(waitForGeneration(new GenerationRef('draft', 'request'), 20, time, check));
    expect(check.mock.calls[1][1]).toBe(1);
  });

  it('does not start another check when a timer wakes after the deadline', async () => {
    let elapsed = 0;
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(pending));
    const time = {
      millis: Effect.sync(() => {
        return elapsed;
      }),
      sleep: () => {
        return Effect.sync(() => {
          elapsed = 20_001;
        });
      },
      timestamp: Effect.succeed(''),
    };
    await run(waitForGeneration(new GenerationRef('draft', 'request'), 20, time, check));
    // oxlint-disable-next-line vitest/prefer-called-once -- Conflicts with prefer-called-times; the explicit count wins.
    expect(check).toHaveBeenCalledTimes(1);
  });
});
