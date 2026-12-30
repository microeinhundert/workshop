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
 * A capture asks for a sequence of frames in a way it cannot give: with frame times
 * measured beside it, with the flash warning over it, or by its frame rate alone.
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
 * A record the engine wrote for a capture (`<name>.json`, or `<name>.perf.json` of its frame times)
 * could not be read as a JSON object or written back with what the capture adds to it.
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
