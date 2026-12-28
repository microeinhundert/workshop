import { Schema } from 'effect';

/**
 * The build of a docs app's site that its `pretest` step runs ended with another exit code than 0, having said why
 * above, or was ended by a signal.
 */
export class SiteBuildFailed extends Schema.TaggedError<
  SiteBuildFailed,
  {
    readonly brand: unique symbol;
  }
>()('SiteBuildFailed', {
  message: Schema.String,
}) {}
