import { assert, describe, it } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Option, Schema } from 'effect';

import { asked, CLOSED, type Confirmation, confirmationFailure, ConfirmationSchema, confirmed, declined, failedWith, isConfirmable, isOpen, isRunning, succeeded } from '#src/shared/model/confirmation.ts';

/**
 * The dialog asking.
 */
const ASKING = ConfirmationSchema.cases.Asking.make({});

/**
 * The confirmed run in flight.
 */
const RUNNING = ConfirmationSchema.cases.Running.make({});

/**
 * The dialog showing that the last run failed.
 */
const FAILED = ConfirmationSchema.cases.Failed.make({
  reason: 'Group not found',
});

/**
 * What can happen to a confirmation, by name.
 */
const EVENTS = LookupTable.make({
  asked,
  confirmed,
  declined,
  failed: failedWith('Studio is busy'),
  succeeded,
});

/**
 * One of the events of a confirmation.
 */
const EventSchema = Schema.Literals(['asked', 'confirmed', 'declined', 'failed', 'succeeded']);

/**
 * A confirmation after the events, in order.
 */
const after = (start: Confirmation, events: readonly (typeof EventSchema.Type)[]) => {
  return Array.reduce(events, start, (confirmation, event) => {
    return EVENTS.get(event)(confirmation);
  });
};

describe('Confirmation', () => {
  it.each<{
    readonly event: typeof EventSchema.Type;
    readonly from: Confirmation;
    readonly to: Confirmation;
  }>([
    {
      event: 'asked',
      from: CLOSED,
      to: ASKING,
    },
    {
      event: 'asked',
      from: ASKING,
      to: ASKING,
    },
    {
      event: 'asked',
      from: RUNNING,
      to: RUNNING,
    },
    {
      event: 'asked',
      from: FAILED,
      to: ASKING,
    },
    {
      event: 'confirmed',
      from: CLOSED,
      to: CLOSED,
    },
    {
      event: 'confirmed',
      from: ASKING,
      to: RUNNING,
    },
    {
      event: 'confirmed',
      from: RUNNING,
      to: RUNNING,
    },
    {
      event: 'confirmed',
      from: FAILED,
      to: RUNNING,
    },
    {
      event: 'declined',
      from: CLOSED,
      to: CLOSED,
    },
    {
      event: 'declined',
      from: ASKING,
      to: CLOSED,
    },
    {
      event: 'declined',
      from: RUNNING,
      to: RUNNING,
    },
    {
      event: 'declined',
      from: FAILED,
      to: CLOSED,
    },
    {
      event: 'succeeded',
      from: CLOSED,
      to: CLOSED,
    },
    {
      event: 'succeeded',
      from: ASKING,
      to: ASKING,
    },
    {
      event: 'succeeded',
      from: RUNNING,
      to: CLOSED,
    },
    {
      event: 'succeeded',
      from: FAILED,
      to: FAILED,
    },
    {
      event: 'failed',
      from: CLOSED,
      to: CLOSED,
    },
    {
      event: 'failed',
      from: ASKING,
      to: ASKING,
    },
    {
      event: 'failed',
      from: RUNNING,
      to: ConfirmationSchema.cases.Failed.make({
        reason: 'Studio is busy',
      }),
    },
    {
      event: 'failed',
      from: FAILED,
      to: FAILED,
    },
  ])('goes from $from._tag to $to._tag when $event', ({ event, from, to }) => {
    assert.deepStrictEqual(EVENTS.get(event)(from), to);
  });

  it.prop(
    'leaves a run in flight only by its own answer',
    {
      events: Schema.Array(Schema.Literals(['asked', 'confirmed', 'declined'])),
    },
    ({ events }) => {
      assert.deepStrictEqual(after(RUNNING, events), RUNNING);
    },
  );

  it.prop(
    'starts a run only from a confirm of an open dialog',
    {
      events: Schema.Array(EventSchema),
      start: ConfirmationSchema,
    },
    ({ events, start }) => {
      const before = after(start, events);

      assert.strictEqual(!isRunning(before) && isRunning(confirmed(before)), isConfirmable(before));
    },
  );

  it.prop(
    'shows a failure only in an open dialog with no run in flight',
    {
      events: Schema.Array(EventSchema),
      start: ConfirmationSchema,
    },
    ({ events, start }) => {
      const reached = after(start, events);

      assert.isTrue(Option.isNone(confirmationFailure(reached)) || (isOpen(reached) && !isRunning(reached)));
    },
  );
});
