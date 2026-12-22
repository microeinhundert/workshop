import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The page holds no module script to append the hook to: the hook reads the module's own state, so it runs only inside
 * that script.
 */
export class ModuleScriptMissing extends Schema.TaggedError<
  ModuleScriptMissing,
  {
    readonly brand: unique symbol;
  }
>()('ModuleScriptMissing', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the page.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file of the reference could not be read or written: the page or its hook, a frame, the frames' manifest or a
 * benchmark's report.
 */
export class ReferenceFilesUnusable extends Schema.TaggedError<
  ReferenceFilesUnusable,
  {
    readonly brand: unique symbol;
  }
>()('ReferenceFilesUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A step of the reference page did not settle by its deadline, as a hook whose promise never settles does: the message
 * names the step and the deadline.
 */
export class ReferencePageHung extends Schema.TaggedError<
  ReferencePageHung,
  {
    readonly brand: unique symbol;
  }
>()('ReferencePageHung', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the step that hung.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The browser could not be started, or the reference page could not be opened, driven or captured: the message names
 * the step and Playwright's own reason.
 */
export class ReferencePageFailed extends Schema.TaggedError<
  ReferencePageFailed,
  {
    readonly brand: unique symbol;
  }
>()('ReferencePageFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the step and why it failed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The page renders on another GPU than the M2 Max the reference numbers are measured on, such as Chrome's software
 * renderer: frame times from it would compare nothing.
 */
export class ReferenceRendererMismatch extends Schema.TaggedError<
  ReferenceRendererMismatch,
  {
    readonly brand: unique symbol;
  }
>()('ReferenceRendererMismatch', {
  message: Schema.String,
  renderer: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the renderer the page reported.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Another program kept the GPU busy for as long as the benchmark waits for it to go idle: frame times measured beside
 * it would measure both.
 */
export class GpuBusy extends Schema.TaggedError<
  GpuBusy,
  {
    readonly brand: unique symbol;
  }
>()('GpuBusy', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how long it waited.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The GPU's utilization could not be read: `ioreg` did not run, or printed no `Device Utilization %` of an
 * accelerator, as on a Mac without an Apple GPU.
 */
export class GpuUtilizationUnreadable extends Schema.TaggedError<
  GpuUtilizationUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('GpuUtilizationUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
