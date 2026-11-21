import { Runtime, Schema } from 'effect';

/**
 * The verifier asked to run a command outside its checks; `message` tells the agent which commands it may run. The
 * guard prints it itself, so the runtime does not log it a second time.
 */
export class CommandRefused extends Schema.TaggedError<CommandRefused, { readonly brand: unique symbol }>()('CommandRefused', {
  command: Schema.String,
  message: Schema.String,
}) {
  /**
   * Tells the runtime not to log the failure: the guard has printed it.
   */
  override readonly [Runtime.errorReported] = false;
}

/**
 * Claude Code sent the hook something other than the PreToolUse input of a Bash call: unreadable standard input,
 * text that is not JSON, or another tool's call. The guard prints it itself, so the runtime does not log it a
 * second time.
 */
export class HookInputInvalid extends Schema.TaggedError<HookInputInvalid, { readonly brand: unique symbol }>()('HookInputInvalid', {
  message: Schema.String,
}) {
  /**
   * Tells the runtime not to log the failure: the guard has printed it.
   */
  override readonly [Runtime.errorReported] = false;
}
