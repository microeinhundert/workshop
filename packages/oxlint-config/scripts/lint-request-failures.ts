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
 * The command line named a package the workspace does not have.
 */
export class PackageNotNamed extends Schema.TaggedError<
  PackageNotNamed,
  {
    readonly brand: unique symbol;
  }
>()('PackageNotNamed', {
  message: Schema.String,
}) {}
