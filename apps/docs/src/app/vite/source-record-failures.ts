import { Schema } from 'effect';

/**
 * A build of a docs app ended without the hashes its start reads: the build did not run the plugin that reads them, so
 * what it was made from is unknown and no record is written.
 */
export class SourcesNotRecorded extends Schema.TaggedError<
  SourcesNotRecorded,
  {
    readonly brand: unique symbol;
  }
>()('SourcesNotRecorded', {
  message: Schema.String,
}) {}
