import { Effect } from 'effect';
import { run } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { waitForGeneration } from '../worker/application/generation-polling.ts';

const pending = {
  id: 'request',
  draft_id: 'draft',
  status: 'Pending',
  polling_url: 'private-poll-url',
};

describe('Polling deadline boundaries', () => {
  it('uses an integer timeout for a fractional remaining budget', async (t) => {
    let elapsed = 0;
    const states = [pending, { ...pending, status: 'Ready' }];
    const check = t.mock.fn(() => Effect.sync(() => states.shift()));
    const time = {
      millis: Effect.sync(() => elapsed),
      sleep: () =>
        Effect.sync(() => {
          elapsed = 19999.9;
        }),
    };
    await run(
      waitForGeneration({ draftId: 'draft', requestId: 'request' }, 20, time, check),
    );
    assert.equal(check.mock.calls[1].arguments[1], 1);
  });

  it('does not start another check when a timer wakes after the deadline', async (t) => {
    let elapsed = 0;
    const check = t.mock.fn(() => Effect.succeed(pending));
    const time = {
      millis: Effect.sync(() => elapsed),
      sleep: () =>
        Effect.sync(() => {
          elapsed = 20001;
        }),
    };
    await run(
      waitForGeneration({ draftId: 'draft', requestId: 'request' }, 20, time, check),
    );
    assert.equal(check.mock.callCount(), 1);
  });
});
