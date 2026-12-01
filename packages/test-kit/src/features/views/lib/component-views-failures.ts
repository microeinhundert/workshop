import { Schema } from 'effect';

/**
 * A page that never showed what a test waited for: the condition still did not hold after the last look. It names
 * the condition by the description the test gave, so the failing test points at the wait and not at an unrelated
 * assertion after it.
 */
export class SettledTimedOut extends Schema.TaggedError<
  SettledTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('SettledTimedOut', {
  attempts: Schema.Finite,
  message: Schema.String,
  waitedFor: Schema.String,
}) {}
