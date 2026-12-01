import { Schema } from 'effect';

/**
 * Vite failed to bundle the browser entries; `cause` carries its diagnostics or the unexpected build result.
 */
export class BrowserBundleError extends Schema.TaggedError<
  BrowserBundleError,
  {
    readonly brand: unique symbol;
  }
>()('BrowserBundleError', {
  cause: Schema.Defect(),
}) {}
