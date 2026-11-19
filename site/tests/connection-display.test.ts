import { describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { connectionNotice, ConnectionNoticeSchema, connectionView, submitLabel } from '@/features/connections/model/connection-display';

describe('Connection page changes', () => {
  it.prop('shows the failure of the last change instead of the notice, keeping whether a key is saved', { busy: Schema.Boolean, notice: ConnectionNoticeSchema }, ({ busy, notice }) => {
    const view = connectionView(notice, { busy, failure: Option.some('BFL rejected the key.') });

    return view.busy === busy && view.connected === notice.connected && view.failed && view.message === 'BFL rejected the key.';
  });

  it.prop('shows the notice while no change failed', { busy: Schema.Boolean, notice: ConnectionNoticeSchema }, ({ busy, notice }) => {
    const view = connectionView(notice, { busy, failure: Option.none() });

    return view.busy === busy && view.connected === notice.connected && view.failed === notice.failed && view.message === notice.message;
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
