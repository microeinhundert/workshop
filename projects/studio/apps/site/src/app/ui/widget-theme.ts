import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Option, Schema, Stream } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { type HostTheme, HostThemeSchema } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import type { BridgeWindow } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';

import tokens from '@microeinhundert/studio-ui/shared/ui/styles/tokens.module.css';

/**
 * The window of a widget, as far as its first theme reads it: the theme ChatGPT sets on `window.openai`, untrusted
 * until decoded and missing in other hosts, and the color scheme the frame prefers.
 */
export interface ThemeWindow {
  readonly matchMedia: (query: string) => {
    readonly matches: boolean;
  };
  readonly openai?: {
    readonly theme?: unknown;
  };
}

/**
 * The element the widget's theme is drawn on, the document root, as far as the theme changes it: its classes.
 */
export interface ThemeRoot {
  readonly classList: {
    readonly add: (...names: readonly string[]) => void;
    readonly toggle: (name: string, force: boolean) => boolean;
  };
}

/**
 * The media query of a frame whose host asks for light colors.
 */
const PREFERS_LIGHT = '(prefers-color-scheme: light)';

/**
 * Decodes the theme a host sets on `window.openai`.
 */
const decodeTheme = Schema.decodeUnknownOption(HostThemeSchema);

/**
 * The theme the frame prefers: light when its color scheme asks for light, dark otherwise.
 */
const preferredTheme = (window: ThemeWindow): HostTheme => {
  if (window.matchMedia(PREFERS_LIGHT).matches) {
    return 'light';
  }

  return 'dark';
};

/**
 * The theme the widget first draws its card in, before the host names one through MCP Apps (`hostThemes`), so the card
 * sits in the chat as its own surfaces do from the first frame: the one the host sets on `window.openai`, or the one
 * the frame prefers when the host sets none it knows.
 */
export const widgetTheme = (window: ThemeWindow) => {
  return Option.getOrElse(decodeTheme(window.openai?.theme), () => {
    return preferredTheme(window);
  });
};

/**
 * Draws the widget in a theme, on top of the design tokens of the document root: the chat theme, and its light variant
 * for a light chat only, so drawing another theme replaces the one drawn before.
 */
export const drawTheme = (root: ThemeRoot, theme: HostTheme) => {
  return Effect.sync(() => {
    root.classList.add(tokens.chat);
    root.classList.toggle(tokens.light, theme === 'light');
  });
};

/**
 * Redraws the widget in every theme its host names (`hostThemes` of the bridge) for as long as it runs, so the card
 * follows the user's switch between light and dark without a reload.
 */
export const followHostTheme = Effect.fnUntraced(function* (root: ThemeRoot) {
  const mcpAppsBridge = yield* McpAppsBridge;

  return yield* Stream.runForEach(mcpAppsBridge.hostThemes, (theme) => {
    return drawTheme(root, theme);
  });
});

/**
 * Runs the widget's app beside the follower of its host's theme (`followHostTheme`), both over one bridge to the host
 * of the window. The follower listens before the host's answer to `ui/initialize` can come, since that answer is a
 * later message event than the request the app posts, so it hears the theme the answer names; that `Effect.all` also
 * starts the follower before the app is how Effect 4.2 runs it, not a promise of its documentation.
 */
export const followingHostTheme = <Success, Failure, Requirements>(root: ThemeRoot, viewWindow: BridgeWindow, app: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.all([followHostTheme(root), app], {
    concurrency: 'unbounded',
  }).pipe(provideBuilt(McpAppsBridge.layerWindow(viewWindow)));
};
