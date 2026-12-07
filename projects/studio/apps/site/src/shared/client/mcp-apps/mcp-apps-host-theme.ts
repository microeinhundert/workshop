import { Filter, Option, Schema, Stream } from 'effect';

import { INITIALIZE_REQUEST_ID } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * The themes an MCP Apps host draws its conversation in (`hostContext.theme`).
 */
export const HostThemeSchema = Schema.Literals(['dark', 'light']);

/**
 * The theme an MCP Apps host draws its conversation in.
 */
export type HostTheme = typeof HostThemeSchema.Type;

/**
 * The host context of MCP Apps, as far as the widget reads it: the theme the host draws its conversation in.
 */
const HostContextSchema = Schema.Struct({
  theme: HostThemeSchema,
});

/**
 * Decodes the host's answer to `ui/initialize` as one that names the host's theme in its `hostContext`.
 */
const decodeInitializeTheme = Schema.decodeUnknownOption(
  Schema.Struct({
    id: Schema.Literal(INITIALIZE_REQUEST_ID),
    result: Schema.Struct({
      hostContext: HostContextSchema,
    }),
  }),
);

/**
 * Decodes the host's `ui/notifications/host-context-changed` as one whose changed context names a theme, as ChatGPT
 * sends it when the user switches between light and dark.
 */
const decodeChangedTheme = Schema.decodeUnknownOption(
  Schema.Struct({
    method: Schema.Literal('ui/notifications/host-context-changed'),
    params: HostContextSchema,
  }),
);

/**
 * The theme a message event of the host names: the one of its answer to `ui/initialize` or of a change of its context;
 * none for any other message, or one that names no theme the widget knows.
 */
export const themeOfHostEvent = ({ data }: MessageEvent) => {
  return Option.orElse(
    Option.map(decodeInitializeTheme(data), ({ result }) => {
      return result.hostContext.theme;
    }),
    () => {
      return Option.map(decodeChangedTheme(data), ({ params }) => {
        return params.theme;
      });
    },
  );
};

/**
 * The window of a widget, as far as its host's theme reaches it: it hears message events, and its parent is the host's
 * frame, the one sender whose messages it reads.
 */
export interface ThemeHostWindow extends Stream.EventListener<MessageEvent> {
  readonly parent: unknown;
}

/**
 * The themes the host names, in the order it names them: in its answer to `ui/initialize` and in every change of its
 * context, for as long as the stream is read. It only listens, so it neither opens the conversation with the host nor
 * hears a theme named before it is read.
 */
export const hostThemes = (viewWindow: ThemeHostWindow) => {
  return Stream.fromEventListener<MessageEvent>(viewWindow, 'message').pipe(
    Stream.filter((event) => {
      return event.source === viewWindow.parent;
    }),
    Stream.filterMap(Filter.fromPredicateOption(themeOfHostEvent)),
  );
};
