import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A recording could not be read: `ffmpeg` is not there, or the file holds no picture or no sound it reads.
 */
export class RecordingUnreadable extends Schema.TaggedError<
  RecordingUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('RecordingUnreadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and the reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A recording has too few frames a second to say when a light came, or has them only where the picture changes.
 */
export class FramesTooFew extends Schema.TaggedError<
  FramesTooFew,
  {
    readonly brand: unique symbol;
  }
>()('FramesTooFew', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how long a frame lasts and how to record again.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The beginning of the click track is not heard in a recording, or not the clicks
 * its hits fall on, so that a light cannot be told to belong to one of them.
 */
export class ClicksUnheard extends Schema.TaggedError<
  ClicksUnheard,
  {
    readonly brand: unique symbol;
  }
>()('ClicksUnheard', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how to record it again.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Too few of the Show's hits are seen beside a click at the start of the Track or after five minutes.
 */
export class HitsUnseen extends Schema.TaggedError<
  HitsUnseen,
  {
    readonly brand: unique symbol;
  }
>()('HitsUnseen', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says where hits are missing and how to record again.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The log of a stage could not be read, or holds no picture of a strobe hit.
 */
export class HitsUnlogged extends Schema.TaggedError<
  HitsUnlogged,
  {
    readonly brand: unique symbol;
  }
>()('HitsUnlogged', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how to have the pictures logged.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The stage could not be recorded: none is open, the terminal may not record the screen, or a tool is missing.
 */
export class StageUnrecorded extends Schema.TaggedError<
  StageUnrecorded,
  {
    readonly brand: unique symbol;
  }
>()('StageUnrecorded', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says what was in the way.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
