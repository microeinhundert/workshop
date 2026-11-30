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

/**
 * A lint run printed no readable report: the tool could not start, stopped early or printed something else. The message
 * carries what it printed to standard error, which the failure's report shows, and `cause` the failure of reading it.
 */
export class LintRunFailed extends Schema.TaggedError<
  LintRunFailed,
  {
    readonly brand: unique symbol;
  }
>()('LintRunFailed', {
  cause: Schema.Defect(),
  message: Schema.String,
}) {}
