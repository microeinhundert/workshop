import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GenerationPolling } from '../worker/application/generation-polling.js';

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
    const check = t.mock.fn(async () => states.shift());
    const poller = new GenerationPolling({
      check,
      clock: {
        now: () => elapsed,
        sleep: async () => {
          elapsed = 19999.9;
        },
      },
    });
    await poller.wait({ draftId: 'draft', requestId: 'request' }, 20);
    assert.equal(check.mock.calls[1].arguments[1], 1);
  });

  it('does not start another check when a timer wakes after the deadline', async (t) => {
    let elapsed = 0;
    const check = t.mock.fn(async () => pending);
    const poller = new GenerationPolling({
      check,
      clock: {
        now: () => elapsed,
        sleep: async () => {
          elapsed = 20001;
        },
      },
    });
    await poller.wait({ draftId: 'draft', requestId: 'request' }, 20);
    assert.equal(check.mock.callCount(), 1);
  });
});
