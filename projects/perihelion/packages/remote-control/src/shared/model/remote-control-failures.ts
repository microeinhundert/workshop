import { Schema } from 'effect';

/**
 * The stage's Remote Control server did not answer: nothing listens at its address, as when the stage is not running,
 * the connection broke, or no answer came in time.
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
 * object, a function the stage actor lacks or parameters it cannot read: the status and Remote Control's reason.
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
 * A command the stage cannot take, such as a zoom outside 1 to 7 or a Fixture index past the Rig's last, refused before
 * anything is sent.
 */
export class RemoteCommandInvalid extends Schema.TaggedError<
  RemoteCommandInvalid,
  {
    readonly brand: unique symbol;
  }
>()('RemoteCommandInvalid', {
  message: Schema.String,
}) {}
