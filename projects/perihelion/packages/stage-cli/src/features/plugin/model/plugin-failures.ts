import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The archive of a plugin could not be had: its source did not answer, answered
 * with an error, fell silent or led to an address that is not safe to ask.
 */
export class PluginUnreachable extends Schema.TaggedError<
  PluginUnreachable,
  {
    readonly brand: unique symbol;
  }
>()('PluginUnreachable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the address and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * What arrived is not the archive the workspace pins: it has another size or another hash. Nothing of it was unpacked.
 */
export class PluginArchiveRefused extends Schema.TaggedError<
  PluginArchiveRefused,
  {
    readonly brand: unique symbol;
  }
>()('PluginArchiveRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names what differs.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The archive is the pinned one, but it could not be unpacked or its patch does not apply.
 */
export class PluginUnusable extends Schema.TaggedError<
  PluginUnusable,
  {
    readonly brand: unique symbol;
  }
>()('PluginUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the program and what it printed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
