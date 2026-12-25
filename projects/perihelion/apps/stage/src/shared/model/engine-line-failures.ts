import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * An engine run waited longer than the engine line lets it for its turn, behind the engine runs of other checkouts of
 * this host.
 */
export class EngineLineBusy extends Schema.TaggedError<
  EngineLineBusy,
  {
    readonly brand: unique symbol;
  }
>()('EngineLineBusy', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names how long the run waited and the runs ahead.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The system's process list did not say what it was asked, so whether a process lives is not known. The message says
 * why, to go on a sentence (`it had not finished after 10s`).
 */
export class ProcessListUnanswered extends Schema.TaggedError<
  ProcessListUnanswered,
  {
    readonly brand: unique symbol;
  }
>()('ProcessListUnanswered', {
  message: Schema.String,
}) {}

/**
 * The engine line's folder could not be read or written, so no engine run could take its turn.
 */
export class EngineLineUnusable extends Schema.TaggedError<
  EngineLineUnusable,
  {
    readonly brand: unique symbol;
  }
>()('EngineLineUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
