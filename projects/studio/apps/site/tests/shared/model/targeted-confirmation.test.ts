import { assert, describe, it } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { CLOSED, declined, succeeded } from '#src/shared/model/confirmation.ts';
import { askedFor, confirmationTarget, confirmedTarget, failedTargetWith, type TargetedConfirmation, targetedConfirmationSchema } from '#src/shared/model/targeted-confirmation.ts';

/**
 * A confirmation whose dialog opens on a name.
 */
const NamedConfirmationSchema = targetedConfirmationSchema(Schema.String);

/**
 * The dialog asking about the first name.
 */
const ASKING = NamedConfirmationSchema.cases.Asking.make({
  target: 'first',
});

/**
 * The run on the first name in flight.
 */
const RUNNING = NamedConfirmationSchema.cases.Running.make({
  target: 'first',
});

/**
 * The dialog showing that the run on the first name failed.
 */
const FAILED = NamedConfirmationSchema.cases.Failed.make({
  reason: 'Studio is busy',
  target: 'first',
});

/**
 * One of the steps of a confirmation.
 */
const StepSchema = Schema.Literals(['askedForTheSecond', 'confirmed', 'declined', 'failed', 'succeeded']);

/**
 * The steps of a confirmation, by what happened.
 */
const STEPS = LookupTable.make<{ readonly [Key in typeof StepSchema.Type]: (confirmation: TargetedConfirmation<string>) => TargetedConfirmation<string> }>({
  askedForTheSecond: askedFor('second'),
  confirmed: confirmedTarget,
  declined,
  failed: failedTargetWith('Studio is busy'),
  succeeded,
});

describe('Targeted confirmation', () => {
  it.each<{
    readonly from: TargetedConfirmation<string>;
    readonly step: typeof StepSchema.Type;
    readonly to: TargetedConfirmation<string>;
  }>([
    {
      from: CLOSED,
      step: 'askedForTheSecond',
      to: NamedConfirmationSchema.cases.Asking.make({
        target: 'second',
      }),
    },
    {
      from: FAILED,
      step: 'askedForTheSecond',
      to: NamedConfirmationSchema.cases.Asking.make({
        target: 'second',
      }),
    },
    {
      from: RUNNING,
      step: 'askedForTheSecond',
      to: RUNNING,
    },
    {
      from: ASKING,
      step: 'confirmed',
      to: RUNNING,
    },
    {
      from: FAILED,
      step: 'confirmed',
      to: RUNNING,
    },
    {
      from: CLOSED,
      step: 'confirmed',
      to: CLOSED,
    },
    {
      from: RUNNING,
      step: 'confirmed',
      to: RUNNING,
    },
    {
      from: ASKING,
      step: 'declined',
      to: CLOSED,
    },
    {
      from: RUNNING,
      step: 'declined',
      to: RUNNING,
    },
    {
      from: RUNNING,
      step: 'succeeded',
      to: CLOSED,
    },
    {
      from: ASKING,
      step: 'succeeded',
      to: ASKING,
    },
    {
      from: RUNNING,
      step: 'failed',
      to: FAILED,
    },
    {
      from: ASKING,
      step: 'failed',
      to: ASKING,
    },
  ])('goes from $from._tag to $to._tag once it is $step', ({ from, step, to }) => {
    const next = STEPS.get(step)(from);

    assert.deepStrictEqual([next, Schema.is(NamedConfirmationSchema)(next)], [to, true]);
  });

  it('names the target its dialog is open on, and none once it is closed', () => {
    assert.deepStrictEqual([confirmationTarget(ASKING), confirmationTarget(RUNNING), confirmationTarget(FAILED), confirmationTarget(CLOSED)], [Option.some('first'), Option.some('first'), Option.some('first'), Option.none()]);
  });
});
