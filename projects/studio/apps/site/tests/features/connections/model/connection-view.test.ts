import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { CONNECTED_NOTICE, connectionCardView, ConnectionChangeSchema, connectionOutcome, ConnectionOutcomeSchema, NO_CHANGE, outcomeNotice, REMOVED_NOTICE, submitLabel } from '#src/features/connections/model/connection-view.ts';
import { ERASED_NOTICE } from '#src/features/connections/model/erasure-copy.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

describe('Connection view', () => {
  it.each([
    {
      connected: true,
      outcome: ConnectionOutcomeSchema.cases.Connected.make({}),
      shown: CONNECTED_NOTICE,
    },
    {
      connected: false,
      outcome: ConnectionOutcomeSchema.cases.Connected.make({}),
      shown: '',
    },
    {
      connected: false,
      outcome: ConnectionOutcomeSchema.cases.Removed.make({}),
      shown: REMOVED_NOTICE,
    },
    {
      connected: true,
      outcome: ConnectionOutcomeSchema.cases.Removed.make({}),
      shown: '',
    },
    {
      connected: true,
      outcome: ConnectionOutcomeSchema.cases.Erased.make({}),
      shown: ERASED_NOTICE,
    },
    {
      connected: false,
      outcome: ConnectionOutcomeSchema.cases.Erased.make({}),
      shown: ERASED_NOTICE,
    },
    {
      connected: true,
      outcome: ConnectionOutcomeSchema.cases.Failed.make({
        message: 'Studio could not remove the key',
      }),
      shown: 'Studio could not remove the key',
    },
  ])('shows "$shown" for the outcome $outcome._tag over a loaded status of connected $connected', ({ connected, outcome, shown }) => {
    const view = connectionCardView({
      change: NO_CHANGE,
      notice: Option.some(outcome),
      status: AsyncResult.success({
        connected,
      }),
    });

    assert.deepStrictEqual([view.message, view.connected], [shown, connected]);
  });

  it.prop(
    'shows every outcome while the status has not loaded, without a saved key',
    {
      outcome: ConnectionOutcomeSchema,
    },
    ({ outcome }) => {
      const view = connectionCardView({
        change: NO_CHANGE,
        notice: Option.some(outcome),
        status: AsyncResult.initial(true),
      });

      assert.deepStrictEqual(view, {
        ...outcomeNotice(outcome),
        busy: false,
        connected: false,
        verifying: false,
      });
    },
  );

  it('shows why a status that never loaded failed while no outcome is told', () => {
    const view = connectionCardView({
      change: NO_CHANGE,
      notice: Option.none(),
      status: AsyncResult.fail(
        OperationError.make({
          message: 'Studio could not read the connection',
        }),
      ),
    });

    assert.deepStrictEqual(view, {
      busy: false,
      connected: false,
      failed: true,
      message: 'Studio could not read the connection',
      verifying: false,
    });
  });

  it.prop(
    'disables the forms exactly while a change is in flight',
    {
      change: ConnectionChangeSchema,
    },
    ({ change }) => {
      const view = connectionCardView({
        change,
        notice: Option.none(),
        status: AsyncResult.success({
          connected: true,
        }),
      });

      assert.strictEqual(view.busy, !ConnectionChangeSchema.guards.Idle(change));
    },
  );

  it.prop(
    'verifies a key exactly while a key connection is in flight',
    {
      change: ConnectionChangeSchema,
    },
    ({ change }) => {
      const view = connectionCardView({
        change,
        notice: Option.none(),
        status: AsyncResult.success({
          connected: true,
        }),
      });

      assert.strictEqual(view.verifying, ConnectionChangeSchema.guards.Connecting(change));
    },
  );

  it.each([
    {
      label: 'Verifying…',
      state: {
        busy: true,
        connected: true,
        verifying: true,
      },
    },
    {
      label: 'Update connection',
      state: {
        busy: true,
        connected: true,
        verifying: false,
      },
    },
    {
      label: 'Connect BFL',
      state: {
        busy: true,
        connected: false,
        verifying: false,
      },
    },
    {
      label: 'Connect BFL',
      state: {
        busy: false,
        connected: false,
        verifying: false,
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
    assert.isTrue(Option.isSome(connectionOutcome(notice)));
  });

  it('names no confirmation for an unknown notice parameter', () => {
    assert.deepStrictEqual(connectionOutcome('toString'), Option.none());
  });
});
