// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Effect, Fiber, Option, Stream } from 'effect';

import { hostThemes, themeOfHostEvent } from '#src/shared/client/mcp-apps/mcp-apps-host-theme.ts';
import { hostedWindow, type PostedValue } from '#tests/helpers/hosted-window.ts';

/**
 * A message event of the host, carrying a message.
 */
const hostEvent = (data: PostedValue) => {
  return new MessageEvent('message', {
    data,
  });
};

/**
 * The host's answer to `ui/initialize`, with the theme its context names.
 */
const initializeAnswerIn = (theme: string) => {
  return {
    id: 1,
    jsonrpc: '2.0',
    result: {
      hostContext: {
        displayMode: 'inline',
        theme,
      },
    },
  };
};

/**
 * The host's `ui/notifications/host-context-changed`, with the context that changed.
 */
const contextChange = (params: { readonly [Key in string]: string }) => {
  return {
    jsonrpc: '2.0',
    method: 'ui/notifications/host-context-changed',
    params,
  };
};

describe('MCP Apps host theme', () => {
  it('is the theme the host names in its answer to ui/initialize', () => {
    assert.deepStrictEqual(themeOfHostEvent(hostEvent(initializeAnswerIn('light'))), Option.some('light'));
  });

  it('is the theme the host changes its context to', () => {
    assert.deepStrictEqual(
      themeOfHostEvent(
        hostEvent(
          contextChange({
            theme: 'dark',
          }),
        ),
      ),
      Option.some('dark'),
    );
  });

  it('is none for a change of the host context that names no theme', () => {
    assert.deepStrictEqual(
      themeOfHostEvent(
        hostEvent(
          contextChange({
            displayMode: 'fullscreen',
          }),
        ),
      ),
      Option.none(),
    );
  });

  it('is none for a theme the widget does not know', () => {
    assert.deepStrictEqual(themeOfHostEvent(hostEvent(initializeAnswerIn('sepia'))), Option.none());
  });

  it('is none for a message of the host that is no answer to ui/initialize nor a change of its context', () => {
    assert.deepStrictEqual(
      themeOfHostEvent(
        hostEvent({
          jsonrpc: '2.0',
          method: 'ui/notifications/tool-result',
          params: {
            theme: 'dark',
          },
        }),
      ),
      Option.none(),
    );
  });

  it.live('hears the themes the host names, in order, and none another frame names', () => {
    return Effect.gen(function* () {
      const host = yield* hostedWindow;
      const themes = yield* Stream.runCollect(Stream.take(hostThemes(host.viewWindow), 2)).pipe(Effect.forkScoped);

      yield* settled('the stream listens', host.listens);
      yield* host.sendFromOtherFrame(
        contextChange({
          theme: 'dark',
        }),
      );
      yield* host.sendFromHost(initializeAnswerIn('light'));
      yield* host.sendFromHost(
        contextChange({
          theme: 'dark',
        }),
      );

      const heard = yield* Fiber.join(themes);

      assert.deepStrictEqual(heard, ['light', 'dark']);
    });
  });
});
