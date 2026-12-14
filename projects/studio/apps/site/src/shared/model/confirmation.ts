import { Function, Option, Schema } from 'effect';

/**
 * Where a run that asks before it starts stands, as a dialog that confirms a deletion does: its dialog is closed, it
 * asks, the confirmed run is in flight, or the last run failed for a reason, which the open dialog shows. One value
 * holds both whether the dialog is open and how the run goes, so no dialog is closed over a run in flight and no
 * closed dialog keeps a failure.
 */
export const ConfirmationSchema = Schema.TaggedUnion({
  Asking: {},
  Closed: {},
  Failed: {
    reason: Schema.String,
  },
  Running: {},
});

/**
 * Where a run that asks before it starts stands.
 */
export type Confirmation = typeof ConfirmationSchema.Type;

/**
 * The dialog is closed: before any question, once the person declined and after a run succeeded.
 */
export const CLOSED = ConfirmationSchema.cases.Closed.make({});

/**
 * The dialog asks.
 */
const ASKING: Confirmation = ConfirmationSchema.cases.Asking.make({});

/**
 * The confirmed run is in flight.
 */
const RUNNING: Confirmation = ConfirmationSchema.cases.Running.make({});

/**
 * Whether the confirmed run is in flight.
 */
export const isRunning = (confirmation: Confirmation) => {
  return ConfirmationSchema.guards.Running(confirmation);
};

/**
 * Whether the dialog is open: while it asks, while the run is in flight and while it shows why the last run failed.
 */
export const isOpen = (confirmation: Confirmation) => {
  return !ConfirmationSchema.guards.Closed(confirmation);
};

/**
 * Whether a confirm starts a run: while the dialog asks or shows why the last run failed, never while a run is in
 * flight or the dialog is closed.
 */
export const isConfirmable = (confirmation: Confirmation) => {
  return ConfirmationSchema.guards.Asking(confirmation) || ConfirmationSchema.guards.Failed(confirmation);
};

/**
 * Why the last run failed, while the dialog shows it.
 */
export const confirmationFailure = ConfirmationSchema.match({
  Asking: Function.constant(Option.none<string>()),
  Closed: Function.constant(Option.none<string>()),
  Failed: ({ reason }) => {
    return Option.some(reason);
  },
  Running: Function.constant(Option.none<string>()),
});

/**
 * The person asked for the run: the dialog asks, without the failure of an earlier run; a run in flight stays.
 */
export const asked = ConfirmationSchema.match({
  Asking: Function.constant(ASKING),
  Closed: Function.constant(ASKING),
  Failed: Function.constant(ASKING),
  Running: Function.constant(RUNNING),
});

/**
 * The person confirmed: the run is in flight where a confirm starts one ({@link isConfirmable}); a closed dialog
 * stays closed.
 */
export const confirmed = ConfirmationSchema.match({
  Asking: Function.constant(RUNNING),
  Closed: Function.constant(CLOSED),
  Failed: Function.constant(RUNNING),
  Running: Function.constant(RUNNING),
});

/**
 * The person declined: the dialog closes; a run in flight stays, with its dialog open. It holds for a confirmation
 * that names its target too (`TargetedConfirmation`), whose run in flight keeps its target.
 */
export const declined = <Held extends Confirmation>(confirmation: Held): Held | typeof CLOSED => {
  if (isRunning(confirmation)) {
    return confirmation;
  }

  return CLOSED;
};

/**
 * The run in flight succeeded: the dialog closes. The answer of a run the confirmation does not hold changes nothing.
 * It holds for a confirmation that names its target too (`TargetedConfirmation`).
 */
export const succeeded = <Held extends Confirmation>(confirmation: Held): Held | typeof CLOSED => {
  if (!isRunning(confirmation)) {
    return confirmation;
  }

  return CLOSED;
};

/**
 * The run in flight failed for the reason, which the open dialog shows. The answer of a run the confirmation does
 * not hold changes nothing.
 */
export const failedWith = (reason: string) => {
  return (confirmation: Confirmation): Confirmation => {
    if (!isRunning(confirmation)) {
      return confirmation;
    }

    return ConfirmationSchema.cases.Failed.make({
      reason,
    });
  };
};
