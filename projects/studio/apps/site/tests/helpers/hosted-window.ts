import { Array, Effect, MutableRef, type Schema } from 'effect';

import type { BridgeWindow } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';

/**
 * A value a host posts: JSON, or a value the structured clone of `postMessage` carries and JSON does not, `undefined`.
 */
export type PostedValue = boolean | null | number | readonly PostedValue[] | string | undefined | { readonly [Key in string]: PostedValue };

/**
 * A widget window in a host's frame, and the host that sends it messages.
 */
interface HostedWindow {
  /**
   * Whether the widget listens to the window's messages.
   */
  readonly listens: () => boolean;

  /**
   * Delivers a message to the widget as the host's frame would, from the origin given (none by default).
   */
  readonly sendFromHost: (data: PostedValue, origin?: string) => Effect.Effect<void>;

  /**
   * Delivers a message to the widget as a frame other than the host's would: with no source.
   */
  readonly sendFromOtherFrame: (data: Schema.Json) => Effect.Effect<void>;

  /**
   * The window the widget runs in; its parent is the test window, where the posts of the widget land.
   */
  readonly viewWindow: BridgeWindow;
}

/**
 * The listeners of message events a window holds.
 */
type Listeners = MutableRef.MutableRef<readonly ((event: MessageEvent) => void)[]>;

/**
 * The window of a widget as far as the bridge uses it, over the listeners it holds; its parent is the test window.
 */
const windowOver = (listeners: Listeners): BridgeWindow => {
  return {
    addEventListener: (_event, listener) => {
      MutableRef.update(listeners, Array.append(listener));
    },
    parent: globalThis.parent,
    removeEventListener: (_event, listener) => {
      MutableRef.update(
        listeners,
        Array.filter((heard) => {
          return heard !== listener;
        }),
      );
    },
  };
};

/**
 * Hands an event to every listener the window holds.
 */
const delivered = (listeners: Listeners, event: MessageEvent) => {
  return Effect.sync(() => {
    Array.forEach(MutableRef.get(listeners), (listener) => {
      listener(event);
    });
  });
};

/**
 * A widget window of its own, apart from the test window, which is its parent, as the host's frame is the parent of a
 * widget's window; the test window receives what the widget posts (`postedMethods`, `postedOpenLinks`).
 */
export const hostedWindow = Effect.sync((): HostedWindow => {
  const listeners: Listeners = MutableRef.make([]);

  return {
    listens: () => {
      return listeners.pipe(MutableRef.get, Array.isReadonlyArrayNonEmpty);
    },
    sendFromHost: (data, origin = '') => {
      return delivered(
        listeners,
        new MessageEvent('message', {
          data,
          origin,
          source: globalThis.parent,
        }),
      );
    },
    sendFromOtherFrame: (data) => {
      return delivered(
        listeners,
        new MessageEvent('message', {
          data,
          source: null,
        }),
      );
    },
    viewWindow: windowOver(listeners),
  };
});
