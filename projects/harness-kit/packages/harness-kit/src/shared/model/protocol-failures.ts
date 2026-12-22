import { Schema } from 'effect';

import { shownLines } from '#src/shared/model/printed-text.ts';

/**
 * The fields every failure of an adapter's call names: the adapter that answered it (an executable's path, or the name
 * of an in-process adapter such as `jira` or `gh`, which runs no executable of the protocol) and the operation it was
 * called with.
 */
const CALL_FIELDS = {
  adapter: Schema.String,
  message: Schema.String,
  operation: Schema.String,
};

/**
 * The fields of a failure of an adapter's call: the adapter and the operation it was called with, and a message that
 * names both before the given problem (`<adapter> <operation>: <problem>`), which is often the remote's own text
 * ({@link shownLines}).
 */
export const callFailureFields = (adapter: string, operation: string, problem: string) => {
  return {
    adapter,
    message: `${adapter} ${operation}: ${shownLines(problem)}`,
    operation,
  };
};

/**
 * The remote said that what the input names does not exist (exit 1, kind `not_found`). Kept apart from every other
 * refusal, so a caller can read it as "missing" and anything else as "cannot tell".
 */
export class ExternalNotFound extends Schema.TaggedError<
  ExternalNotFound,
  {
    readonly brand: unique symbol;
  }
>()('ExternalNotFound', CALL_FIELDS) {}

/**
 * The adapter does not support the operation (exit 1, kind `unsupported`); the core falls back where it can.
 */
export class ExternalUnsupported extends Schema.TaggedError<
  ExternalUnsupported,
  {
    readonly brand: unique symbol;
  }
>()('ExternalUnsupported', CALL_FIELDS) {}

/**
 * The remote refused the operation (exit 1) for a reason other than a missing thing or a missing operation: `auth`,
 * `invalid` or `network`.
 */
export class ExternalRefused extends Schema.TaggedError<
  ExternalRefused,
  {
    readonly brand: unique symbol;
  }
>()('ExternalRefused', {
  ...CALL_FIELDS,
  kind: Schema.Literals(['auth', 'invalid', 'network']),
}) {}

/**
 * The executable could not do its work on this machine (exit 2), such as a missing CLI or credentials, or could not be
 * run at all; the message is what it wrote on standard error, and the `cause` the platform's error when it could not be
 * run.
 */
export class ExternalSetupFailed extends Schema.TaggedError<
  ExternalSetupFailed,
  {
    readonly brand: unique symbol;
  }
>()('ExternalSetupFailed', {
  ...CALL_FIELDS,
  cause: Schema.optionalKey(Schema.Defect()),
}) {}

/**
 * The executable broke the protocol: an exit code other than 0, 1 and 2, a signal, or a response that is not the JSON
 * the operation's schema and the protocol version require.
 */
export class ExternalProtocolViolated extends Schema.TaggedError<
  ExternalProtocolViolated,
  {
    readonly brand: unique symbol;
  }
>()('ExternalProtocolViolated', CALL_FIELDS) {}

/**
 * The executable did not answer within the timeout its configuration gives it; it was stopped.
 */
export class ExternalTimedOut extends Schema.TaggedError<
  ExternalTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('ExternalTimedOut', CALL_FIELDS) {}

/**
 * Every way an external call can fail.
 */
export type ExternalFailure = ExternalNotFound | ExternalProtocolViolated | ExternalRefused | ExternalSetupFailed | ExternalTimedOut | ExternalUnsupported;
