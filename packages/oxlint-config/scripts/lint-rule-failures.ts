import { Schema } from 'effect';

/**
 * The command line named no rule.
 */
export class RuleNotNamed extends Schema.TaggedError<
  RuleNotNamed,
  {
    readonly brand: unique symbol;
  }
>()('RuleNotNamed', {
  message: Schema.String,
}) {}
