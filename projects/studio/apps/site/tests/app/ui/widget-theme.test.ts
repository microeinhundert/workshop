// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect, Stream } from 'effect';

import { drawTheme, followHostTheme, type ThemeWindow, widgetTheme } from '#src/app/ui/widget-theme.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import type { HostTheme } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import { recordingBridge } from '#tests/helpers/recording-bridge.ts';

import tokens from '@microeinhundert/studio-ui/shared/ui/styles/tokens.module.css';

/**
 * A widget window whose frame prefers light colors or not, with what its host sets as `window.openai.theme`.
 */
const windowOf = (prefersLight: boolean, theme?: string): ThemeWindow => {
  return {
    matchMedia: () => {
      return {
        matches: prefersLight,
      };
    },
    openai: {
      theme,
    },
  };
};

/**
 * The classes of a document root, in order.
 */
const classesOf = (root: Element) => {
  return [...root.classList];
};

describe('Widget theme', () => {
  it('is the light theme the host sets, whatever the frame prefers', () => {
    assert.strictEqual(widgetTheme(windowOf(false, 'light')), 'light');
  });

  it('is the dark theme the host sets, whatever the frame prefers', () => {
    assert.strictEqual(widgetTheme(windowOf(true, 'dark')), 'dark');
  });

  it('is the theme the frame prefers when the host sets none', () => {
    assert.strictEqual(widgetTheme(windowOf(true)), 'light');
    assert.strictEqual(widgetTheme(windowOf(false)), 'dark');
  });

  it('is the theme the frame prefers when the host sets one it does not know', () => {
    assert.strictEqual(widgetTheme(windowOf(true, 'sepia')), 'light');
  });

  it.effect('draws a light chat in the chat theme and its light variant', () => {
    return Effect.gen(function* () {
      const root = document.createElement('html');

      yield* drawTheme(root, 'light');

      assert.deepStrictEqual(classesOf(root), [tokens.chat, tokens.light]);
    });
  });

  it.effect('draws a dark chat in the chat theme alone, over a light one drawn before', () => {
    return Effect.gen(function* () {
      const root = document.createElement('html');

      yield* drawTheme(root, 'light');
      yield* drawTheme(root, 'dark');

      assert.deepStrictEqual(classesOf(root), [tokens.chat]);
    });
  });

  it.effect('redraws the widget in the last theme the host names', () => {
    return Effect.gen(function* () {
      const root = document.createElement('html');
      const themes: readonly HostTheme[] = ['dark', 'light'];

      const bridge = McpAppsBridge.of({
        ...recordingBridge().bridge,
        hostThemes: Stream.fromIterable(themes),
      });

      yield* followHostTheme(root).pipe(Effect.provideService(McpAppsBridge, bridge));

      assert.deepStrictEqual(classesOf(root), [tokens.chat, tokens.light]);
    });
  });
});
