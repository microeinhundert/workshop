// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * The stage's Remote Control server did not answer: nothing listens at its address,
 * as when the stage is not running, the connection broke, or no answer came in time.
 */
export class RemoteControlUnreachable extends Schema.TaggedError<
  RemoteControlUnreachable,
  {
    readonly brand: unique symbol;
  }
>()('RemoteControlUnreachable', {
  message: Schema.String,
}) {}

/**
 * Remote Control refused a request with a status other than a success, as it does for an object path that names no
 * object, and the stage's guard for a function other than the stage actor's own, a property write or a read of
 * anything but the stage's state (403): the status and Remote Control's reason.
 */
export class RemoteCallRefused extends Schema.TaggedError<
  RemoteCallRefused,
  {
    readonly brand: unique symbol;
  }
>()('RemoteCallRefused', {
  message: Schema.String,
  status: Schema.Int,
}) {}

/**
 * The stage's guard refused a field of a command with 403, as it refuses a number outside its range, a field the stage
 * takes no value for or an index past the last head of its group: the field by its path from `Command`
 * (`Command.Fixtures[0].Parameters.Pan`) and the stage's reason.
 */
export class RemoteCommandRefused extends Schema.TaggedError<
  RemoteCommandRefused,
  {
    readonly brand: unique symbol;
  }
>()('RemoteCommandRefused', {
  field: Schema.String,
  message: Schema.String,
}) {}

/**
 * Remote Control answered with a body the client cannot read, such as a state of another shape than the stage's.
 */
export class RemoteAnswerUnreadable extends Schema.TaggedError<
  RemoteAnswerUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('RemoteAnswerUnreadable', {
  message: Schema.String,
}) {}

/**
 * The stage speaks another version of its Remote Control API than the client is built for, newer or older, so what the
 * client would send or read may mean something else there: both versions, and what to do.
 */
export class StageVersionUnsupported extends Schema.TaggedError<
  StageVersionUnsupported,
  {
    readonly brand: unique symbol;
  }
>()('StageVersionUnsupported', {
  clientVersion: Schema.Int,
  message: Schema.String,
  stageVersion: Schema.Int,
}) {}

/**
 * A command the stage cannot take, such as a zoom outside 1 to 7 or a
 * Fixture index past the Rig's last, refused before anything is sent.
 */
export class RemoteCommandInvalid extends Schema.TaggedError<
  RemoteCommandInvalid,
  {
    readonly brand: unique symbol;
  }
>()('RemoteCommandInvalid', {
  message: Schema.String,
}) {}
