import { Schema } from 'effect';

/**
 * A dev server that failed to start, and whether Vite rejected with the DevTools server's failure to listen.
 */
export class DevServerFailed extends Schema.TaggedError<
  DevServerFailed,
  {
    readonly brand: unique symbol;
  }
>()('DevServerFailed', {
  serveError: Schema.Boolean,
}) {}
