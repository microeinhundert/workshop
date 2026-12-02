import { Context, Effect, Layer } from 'effect';

import { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';
import type { ClipboardPort } from '#src/shared/model/clipboard-port.ts';

/**
 * What a clipboard writes through, as the browser's `navigator.clipboard` has it.
 */
export interface BrowserClipboard {
  readonly writeText: (text: string) => Promise<void>;
}

/**
 * The person's clipboard as a service, so a Command that copies reaches it through a layer and a test answers it
 * without a browser: {@link Clipboard.layerBrowser} writes through the browser's.
 */
export class Clipboard extends Context.Service<Clipboard, ClipboardPort>()('@microeinhundert/studio-ui/shared/ui/clipboard/clipboard') {
  /**
   * A clipboard that writes through the one `read` finds each time a write runs, exactly as given; a write is refused,
   * with the cause kept, when `read` finds none or the clipboard rejects it.
   */
  static readonly layerFrom = (read: () => BrowserClipboard | undefined) => {
    return Layer.succeed(
      this,
      this.of({
        writeText: Effect.fnUntraced(function* (text: string) {
          const browserClipboard = yield* Effect.suspend(() => {
            return Effect.fromNullishOr(read());
          }).pipe(
            Effect.mapError((cause) => {
              return ClipboardRefused.make({
                cause,
              });
            }),
          );

          yield* Effect.tryPromise({
            catch: (cause) => {
              return ClipboardRefused.make({
                cause,
              });
            },
            try: () => {
              return browserClipboard.writeText(text);
            },
          });
        }),
      }),
    );
  };

  /**
   * The browser's clipboard, written exactly as given; the browser is only asked when a write runs, so a server render
   * can hold the layer.
   */
  static readonly layerBrowser = this.layerFrom(() => {
    return navigator.clipboard;
  });
}
