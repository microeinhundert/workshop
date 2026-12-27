import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A capture ended without every file it should have written, though the engine exited 0, as a run that quit before its
 * frame or whose capture failed leaves it: the files missing from the captures folder.
 */
export class CaptureIncomplete extends Schema.TaggedError<
  CaptureIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('CaptureIncomplete', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the files missing.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture places a camera by hand with half of what it needs: a place without the target it looks at, or a target or
 * focal length without the place, which the stage would pass over in silence.
 */
export class CameraUnplaced extends Schema.TaggedError<
  CameraUnplaced,
  {
    readonly brand: unique symbol;
  }
>()('CameraUnplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag missing.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run asks for a moment of the Opening in a way it cannot give: beside a second of the Show, or by the artist's name
 * alone.
 */
export class OpeningUnplaced extends Schema.TaggedError<
  OpeningUnplaced,
  {
    readonly brand: unique symbol;
  }
>()('OpeningUnplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag to leave out or to add.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture asks for a sequence of frames in a way it cannot give: with frame times measured beside it, with the flash
 * warning over it, or by its frame rate alone.
 */
export class CaptureSequenceRefused extends Schema.TaggedError<
  CaptureSequenceRefused,
  {
    readonly brand: unique symbol;
  }
>()('CaptureSequenceRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag to leave out or to add.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture sets one console variable more than once, by `--set` twice or by `--set` and the flag that sets it, of
 * which only one value would reach the run.
 */
export class CaptureSettingRepeated extends Schema.TaggedError<
  CaptureSettingRepeated,
  {
    readonly brand: unique symbol;
  }
>()('CaptureSettingRepeated', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each variable set more than once.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The record a capture wrote beside its frame (`<name>.json`) could not be read as a JSON object or written back with
 * the console variables the capture set.
 */
export class CaptureRecordUnreadable extends Schema.TaggedError<
  CaptureRecordUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('CaptureRecordUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the record and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A folder given as a sequence holds fewer than two frames, so nothing in it moves.
 */
export class SequenceTooShort extends Schema.TaggedError<
  SequenceTooShort,
  {
    readonly brand: unique symbol;
  }
>()('SequenceTooShort', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the command that fills one.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
