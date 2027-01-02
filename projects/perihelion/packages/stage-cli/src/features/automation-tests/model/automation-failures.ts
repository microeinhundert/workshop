import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The project's Automation tests did not all pass, or none ran: the report the engine wrote says which.
 */
export class AutomationTestsFailed extends Schema.TaggedError<
  AutomationTestsFailed,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the tests that did not pass.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine crashed while it ran the Automation tests, which leaves no
 * report of them: its log names the Spec that ran and what went wrong.
 */
export class AutomationTestsCrashed extends Schema.TaggedError<
  AutomationTestsCrashed,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsCrashed', {
  message: Schema.String,
}) {
  /**
   * The exit code the process ends with: the engine's own for a crash, whatever code or signal this one ended with.
   */
  override readonly [Runtime.errorExitCode] = 3;

  /**
   * What a person reads when the command stops, below what the engine printed: the message, which names the
   * Spec, the assertion or the fatal error, and the log.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine ended the Automation tests otherwise than it should, before it
 * had written their report, and its log holds no crash that would say why.
 */
export class AutomationTestsUnreported extends Schema.TaggedError<
  AutomationTestsUnreported,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsUnreported', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names how the engine
   * ended, that there is no report, the result file where it tells of a crash, and the log.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }

  /**
   * The exit code the process ends with: the engine's own, or 1 where a signal or the deadline ended it.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}

/**
 * A file of how long the Automation tests took could not be read or written, which costs no
 * test its verdict: the next run only shares them out by older times, or starts fewer engines.
 */
export class TestSecondsUnusable extends Schema.TaggedError<
  TestSecondsUnusable,
  {
    readonly brand: unique symbol;
  }
>()('TestSecondsUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads of it: the message, which names the file and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine ended without a readable report of its Automation tests: it wrote none,
 * as a run that stopped before the tests ended leaves it, or one that is not a report.
 */
export class AutomationReportUnreadable extends Schema.TaggedError<
  AutomationReportUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('AutomationReportUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
