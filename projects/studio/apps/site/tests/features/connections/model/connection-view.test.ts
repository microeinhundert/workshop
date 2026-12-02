import { assert, describe, it } from '@effect/vitest';
import { failedFor, isBusy, MutationProgressSchema } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Boolean, Equal, Option, pipe, Predicate, Schema } from 'effect';

import { connectionNotice, ConnectionNoticeSchema, connectionView, submitLabel } from '#src/features/connections/model/connection-view.ts';

describe('Connection view', () => {
  it.prop(
    'shows the failure of the last change instead of the notice, keeping whether a key is saved',
    {
      notice: ConnectionNoticeSchema,
      reason: Schema.String,
    },
    ({ notice, reason }) => {
      const view = connectionView(notice, failedFor(reason));

      return pipe(
        view,
        Predicate.Struct({
          busy: Boolean.not,
          connected: Equal.equals(notice.connected),
          failed: Equal.equals(true),
          message: Equal.equals(reason),
        }),
      );
    },
  );

  it.prop(
    'shows the notice while no change failed, busy while one runs',
    {
      notice: ConnectionNoticeSchema,
      progress: Schema.Union([MutationProgressSchema.cases.Busy, MutationProgressSchema.cases.Idle]),
    },
    ({ notice, progress }) => {
      const view = connectionView(notice, progress);

      return pipe(
        view,
        Predicate.Struct({
          busy: Equal.equals(isBusy(progress)),
          connected: Equal.equals(notice.connected),
          failed: Equal.equals(notice.failed),
          message: Equal.equals(notice.message),
        }),
      );
    },
  );

  it.each([
    {
      label: 'Verifying…',
      state: {
        busy: true,
        connected: true,
      },
    },
    {
      label: 'Update connection',
      state: {
        busy: false,
        connected: true,
      },
    },
    {
      label: 'Connect BFL',
      state: {
        busy: false,
        connected: false,
      },
    },
  ])('labels the key form $label for the state $state', ({ label, state }) => {
    assert.strictEqual(
      submitLabel({
        ...state,
        failed: false,
        message: '',
      }),
      label,
    );
  });

  it.each([
    {
      notice: 'connected',
    },
    {
      notice: 'removed',
    },
  ])('names the known confirmation $notice from the notice parameter', ({ notice }) => {
    assert.isTrue(Option.isSome(connectionNotice(notice)));
  });

  it('names no confirmation for an unknown notice parameter', () => {
    assert.deepStrictEqual(connectionNotice('toString'), Option.none());
  });
});
