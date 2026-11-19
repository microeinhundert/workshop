import { describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { changeFailed, changeStarted, changeSucceeded, connectionNotice, ConnectionNoticeSchema, INVALID_KEY_NOTICE, keyRejected, submitLabel } from '@/features/connections/model/connection-display';

/**
 * Any state of the connection page.
 */
const ConnectionView = Schema.Struct({ ...ConnectionNoticeSchema.fields, busy: Schema.Boolean });

describe('Connection page changes', () => {
  it.prop('keeps whether a key is saved when a change fails', { view: ConnectionView }, ({ view }) => {
    const failed = changeFailed(changeStarted(view), 'BFL rejected the key.');

    return failed.connected === view.connected && failed.failed && !failed.busy && failed.message === 'BFL rejected the key.';
  });

  it.prop('rejects a malformed key without starting a change', { view: ConnectionView }, ({ view }) => {
    const rejected = keyRejected(view);

    return rejected.busy === view.busy && rejected.connected === view.connected && rejected.failed && rejected.message === INVALID_KEY_NOTICE;
  });

  it('clears an earlier failure once a change succeeds', () => {
    expect(changeSucceeded(false, 'Saved key removed.')).toStrictEqual({ busy: false, connected: false, failed: false, message: 'Saved key removed.' });
  });
});

describe('Connection page labels', () => {
  it.each([
    ['Verifying…', { busy: true, connected: true }],
    ['Update connection', { busy: false, connected: true }],
    ['Connect BFL', { busy: false, connected: false }],
  ])('labels the key form %j', (label, state) => {
    expect(submitLabel({ ...state, failed: false, message: '' })).toBe(label);
  });

  it('names only known confirmations from the notice parameter', () => {
    expect([Option.isSome(connectionNotice('connected')), Option.isSome(connectionNotice('removed')), connectionNotice('toString')]).toStrictEqual([true, true, Option.none()]);
  });
});
