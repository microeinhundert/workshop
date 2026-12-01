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

/**
 * The browser bundle holds modules kept out of it; `message` names each with the reason it is kept out.
 */
export class BrowserModuleKeptOut extends Schema.TaggedError<
  BrowserModuleKeptOut,
  {
    readonly brand: unique symbol;
  }
>()('BrowserModuleKeptOut', {
  message: Schema.String,
}) {}
