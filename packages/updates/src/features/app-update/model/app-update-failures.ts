import { Schema } from 'effect';

/**
 * The copy of an app is another app than the one that runs, so it takes no place.
 * It is why a `LibraryUnusable` came about, and a log names it by its tag.
 */
export class CopyDiffers extends Schema.TaggedError<
  CopyDiffers,
  {
    readonly brand: unique symbol;
  }
>()('CopyDiffers', {}) {}

/**
 * A program of the Mac ended with anything but 0. What it says of it may
 * name folders of the person's, so a log names this by its tag alone.
 */
export class ProgramRefused extends Schema.TaggedError<
  ProgramRefused,
  {
    readonly brand: unique symbol;
  }
>()('ProgramRefused', {
  exitCode: Schema.Int,
  stderr: Schema.String,
}) {}

/**
 * That a newer app did not work could not be written down.
 */
export class RefusalNotKept extends Schema.TaggedError<
  RefusalNotKept,
  {
    readonly brand: unique symbol;
  }
>()('RefusalNotKept', {}) {}
