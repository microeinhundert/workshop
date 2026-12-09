import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The plan refuses what makes the repository's shared `.changeset/` ambiguous (a changeset spanning two Projects or
 * naming a package no Project ships, a workspace in two Projects, two Projects of one name, a dependent bump across
 * Projects), an event no lane accepts, and a deployment to a lane the lane does not take. Its message names each
 * problem; the command line prints it with its fix.
 */
export class PlanRefused extends Schema.TaggedError<
  PlanRefused,
  {
    readonly brand: unique symbol;
  }
>()('PlanRefused', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the refusal: its message, then its fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * The event that started the run cannot be released from: an event release-kit does not take, or a manual run whose
 * inputs are malformed or do not fit together. Its message names each input and its problem; nothing has acted yet.
 */
export class RunEventRefused extends Schema.TaggedError<
  RunEventRefused,
  {
    readonly brand: unique symbol;
  }
>()('RunEventRefused', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the refusal: its message, then its fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
