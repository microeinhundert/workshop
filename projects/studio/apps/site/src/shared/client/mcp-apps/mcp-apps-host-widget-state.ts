import { Effect, type Option, Predicate, Schema } from 'effect';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { SharedImagesSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * What the widget shows the model through the host's widget state.
 */
type SharedImages = typeof SharedImagesSchema.Type;

/**
 * The widget state as the host holds it: what `SharedImages` encodes to.
 */
type SharedImagesEncoded = typeof SharedImagesSchema.Encoded;

/**
 * The widget-state operations ChatGPT adds to a widget's window as `window.openai`, an extension of MCP Apps that other
 * hosts lack: each may be missing.
 */
export interface WidgetStateApi {
  /**
   * Sets the widget's state: the text and the images the model receives, and the record only the widget sees.
   */
  readonly setWidgetState?: (state: SharedImagesEncoded) => Promise<void>;

  /**
   * What the widget set as its state before, which the host hands back when it mounts the widget again; untrusted until
   * decoded.
   */
  readonly widgetState?: unknown;
}

/**
 * The window of a widget, as far as its widget state uses it: the host's widget-state extension, when the host adds
 * one.
 */
export interface WidgetStateHostWindow {
  readonly openai?: WidgetStateApi;
}

/**
 * What the user is told, and the log carries, when the host does not take the widget state.
 */
const WIDGET_STATE_REFUSED = 'The host did not take the images the widget shows the model.';

/**
 * What the user is told when the widget state could not be written as the host holds it.
 */
const WIDGET_STATE_UNWRITABLE = 'The Studio could not write the images it shows the model.';

/**
 * Decodes the widget state the host holds as what the widget shared.
 */
const decodeSharedImages = Schema.decodeUnknownOption(SharedImagesSchema);

/**
 * Encodes what the widget shows the model as the widget state the host holds.
 */
const encodeSharedImages = Schema.encodeEffect(SharedImagesSchema);

/**
 * Sets the widget state of the host to the images the widget shows the model and their text; a host without the
 * operation leaves it undone. It fails with `HostRequestFailed` when the state cannot be encoded or the host refuses
 * it.
 */
export const showImagesOnHost = ({ openai }: WidgetStateHostWindow) => {
  return (images: SharedImages) => {
    const setWidgetState = openai?.setWidgetState;

    if (!Predicate.isFunction(setWidgetState)) {
      return Effect.void;
    }

    return Effect.gen(function* () {
      const state = yield* Effect.mapError(encodeSharedImages(images), (cause) => {
        return HostRequestFailed.make({
          cause,
          message: WIDGET_STATE_UNWRITABLE,
        });
      });

      yield* Effect.tryPromise({
        catch: (cause) => {
          return HostRequestFailed.make({
            cause,
            message: WIDGET_STATE_REFUSED,
          });
        },
        try: () => {
          return setWidgetState.call(openai, state);
        },
      });
    });
  };
};

/**
 * What the widget shared before, as the host holds it in the widget's state: none when the host holds no state or one
 * of another shape.
 */
export const readSharedImages = ({ openai }: WidgetStateHostWindow): Option.Option<SharedImages> => {
  return decodeSharedImages(openai?.widgetState);
};
