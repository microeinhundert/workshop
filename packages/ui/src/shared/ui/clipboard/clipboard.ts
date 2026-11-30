import { Context, Effect, Layer } from 'effect';

import { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';

/**
 * What a page asks of the person's clipboard: to write plain text, which fails with {@link ClipboardRefused} when
 * there is no clipboard to write (a page that is not served securely) or the browser denies the write.
 */
export interface ClipboardPort {
  readonly writeText: (text: string) => Effect.Effect<void, ClipboardRefused>;
}

/**
 * The person's clipboard as a service, so a Command that copies reaches it through a layer and a test answers it
 * without a browser: {@link Clipboard.layerBrowser} writes through the browser's.
 */
export class Clipboard extends Context.Service<Clipboard, ClipboardPort>()('@studio/ui/shared/ui/clipboard/clipboard') {
  /**
   * The browser's clipboard, written exactly as given; the browser is only asked when a write runs, so a server render
   * can hold the layer.
   */
  static readonly layerBrowser = Layer.succeed(
    this,
    this.of({
      writeText: (text) => {
        return Effect.tryPromise({
          catch: (cause) => {
            return ClipboardRefused.make({
              cause,
            });
          },
          try: () => {
            return navigator.clipboard.writeText(text);
          },
        });
      },
    }),
  );
}
