// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Effect, MutableRef, Stream } from 'effect';

import { drawTheme, followHostTheme, followingHostTheme, type ThemeWindow, widgetTheme } from '#src/app/ui/widget-theme.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import type { HostTheme } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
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
 * The widget's app as far as the theme needs it: it reads the host's tool results, which opens the conversation with
 * `ui/initialize`.
 */
const readingToolResults = Effect.gen(function* () {
  const mcpAppsBridge = yield* McpAppsBridge;

  return yield* Stream.runDrain(mcpAppsBridge.toolResults);
});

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

  it.live('draws the theme the host names in its answer to the ui/initialize the app sends, over the one bridge of both', () => {
    return Effect.gen(function* () {
      const root = document.createElement('html');
      const host = yield* hostedWindow;
      const posted = yield* postedMethods;

      yield* Effect.forkScoped(followingHostTheme(root, host.viewWindow, readingToolResults));
      yield* settled('the app posted ui/initialize', () => {
        return MutableRef.get(posted).includes('ui/initialize');
      });
      yield* host.sendFromHost({
        id: 1,
        jsonrpc: '2.0',
        result: {
          hostContext: {
            theme: 'light',
          },
        },
      });
      yield* settled('the widget drew the light theme', () => {
        return root.classList.contains(tokens.light);
      });

      assert.deepStrictEqual(classesOf(root), [tokens.chat, tokens.light]);
    });
  });
});
