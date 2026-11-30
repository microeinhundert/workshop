import { Effect, Function, Option } from 'effect';

import { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';

/**
 * The part of the browser's clipboard that writes plain text.
 */
export interface ClipboardWriter {
  readonly writeText: (text: string) => Promise<void>;
}

/**
 * Puts `text` on the person's clipboard as plain text, exactly as given, through the browser's clipboard unless
 * another writer is given (none, for a page without one); fails with {@link ClipboardRefused} when there is no clipboard to write (a page that is not
 * served securely) or the browser denies the write. A page runs it in a Command, which answers a message of its own
 * with the outcome.
 */
export const copyToClipboard = (text: string, clipboard: Option.Option<ClipboardWriter> = Option.fromUndefinedOr(navigator.clipboard)) => {
  return Option.match(clipboard, {
    onNone: Function.constant(Effect.fail(ClipboardRefused.make({}))),
    onSome: (writer) => {
      return Effect.tryPromise({
        catch: () => {
          return ClipboardRefused.make({});
        },
        try: () => {
          return writer.writeText(text);
        },
      });
    },
  });
};
