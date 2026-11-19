import { describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { connectionNotice, ConnectionNoticeSchema, connectionView, submitLabel } from '@/features/connections/model/connection-display';
import { failedFor, isBusy, MutationProgressSchema } from '@/shared/model/mutation-progress';

describe('Connection page changes', () => {
  it.prop('shows the failure of the last change instead of the notice, keeping whether a key is saved', { notice: ConnectionNoticeSchema, reason: Schema.String }, ({ notice, reason }) => {
    const view = connectionView(notice, failedFor(reason));

    return !view.busy && view.connected === notice.connected && view.failed && view.message === reason;
  });

  it.prop(
    'shows the notice while no change failed, busy while one runs',
    { notice: ConnectionNoticeSchema, progress: Schema.Union([MutationProgressSchema.cases.Busy, MutationProgressSchema.cases.Idle]) },
    ({ notice, progress }) => {
      const view = connectionView(notice, progress);

      return view.busy === isBusy(progress) && view.connected === notice.connected && view.failed === notice.failed && view.message === notice.message;
    },
  );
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
