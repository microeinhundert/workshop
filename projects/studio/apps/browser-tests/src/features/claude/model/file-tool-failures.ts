import { Schema } from 'effect';

/**
 * A file tool did not do what Claude asked: the path lies outside what it may read, or the file system refused. The
 * message goes back to Claude, which can try something else.
 */
export class FileToolRefused extends Schema.TaggedError<
  FileToolRefused,
  {
    readonly brand: unique symbol;
  }
>()('FileToolRefused', {
  message: Schema.String,
}) {}
