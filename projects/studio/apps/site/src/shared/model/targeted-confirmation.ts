import { Data, Option, Schema } from 'effect';

/**
 * Where a run that asks before it starts stands when the dialog can be opened on one of many targets, as the dialog of
 * a viewer that deletes the image on screen: a {@link Confirmation} whose asking, running and failed members name the
 * target the dialog was opened on, so no dialog asks about nothing and a run cannot lose what it runs on.
 */
export type TargetedConfirmation<Target> = Data.TaggedEnum<{
  readonly Asking: {
    readonly target: Target;
  };
  readonly Closed: { readonly [Key in never]: never };
  readonly Failed: {
    readonly reason: string;
    readonly target: Target;
  };
  readonly Running: {
    readonly target: Target;
  };
}>;

/**
 * The targeted confirmation as a tagged enum of one type parameter, its target.
 */
interface TargetedConfirmationDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: TargetedConfirmation<this['A']>;
}

/**
 * Constructors and guards of a targeted confirmation.
 */
const TARGETED = Data.taggedEnum<TargetedConfirmationDefinition>();

/**
 * The schema of a targeted confirmation over targets of the schema given, for a Model that holds one.
 */
export const targetedConfirmationSchema = <Target extends Schema.Top>(target: Target) => {
  return Schema.TaggedUnion({
    Asking: {
      target,
    },
    Closed: {},
    Failed: {
      reason: Schema.String,
      target,
    },
    Running: {
      target,
    },
  });
};

/**
 * The target the dialog is open on, none while it is closed.
 */
export const confirmationTarget = <Target>(confirmation: TargetedConfirmation<Target>): Option.Option<Target> => {
  if (TARGETED.$is('Closed')(confirmation)) {
    return Option.none();
  }

  return Option.some(confirmation.target);
};

/**
 * The person asked for the run on the target: the dialog asks about it, without the failure of an earlier run; a run
 * in flight stays, on its own target.
 */
export const askedFor = <Target>(target: Target) => {
  return (confirmation: TargetedConfirmation<Target>): TargetedConfirmation<Target> => {
    if (TARGETED.$is('Running')(confirmation)) {
      return confirmation;
    }

    return TARGETED.Asking({
      target,
    });
  };
};

/**
 * The person confirmed: the run on the target is in flight where the dialog asked or showed why the last run failed; a
 * closed dialog stays closed and a run in flight stays.
 */
export const confirmedTarget = <Target>(confirmation: TargetedConfirmation<Target>): TargetedConfirmation<Target> => {
  if (TARGETED.$is('Closed')(confirmation) || TARGETED.$is('Running')(confirmation)) {
    return confirmation;
  }

  return TARGETED.Running({
    target: confirmation.target,
  });
};

/**
 * The run in flight failed for the reason, which the open dialog shows beside its target. The answer of a run the
 * confirmation does not hold changes nothing.
 */
export const failedTargetWith = (reason: string) => {
  return <Target>(confirmation: TargetedConfirmation<Target>): TargetedConfirmation<Target> => {
    if (!TARGETED.$is('Running')(confirmation)) {
      return confirmation;
    }

    return TARGETED.Failed({
      reason,
      target: confirmation.target,
    });
  };
};
