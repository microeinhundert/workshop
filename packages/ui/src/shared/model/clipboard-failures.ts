import { Schema } from 'effect';

/**
 * The browser refused to write to the clipboard: the page has no clipboard (a page that is not served securely), or the
 * person's browser or settings denied the write.
 */
export class ClipboardRefused extends Schema.TaggedError<
  ClipboardRefused,
  {
    readonly brand: unique symbol;
  }
>()('ClipboardRefused', {}) {}
