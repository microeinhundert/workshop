// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Array, Effect, Fiber, MutableRef, Option, Stream } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { postedOpenLinks } from '#tests/helpers/posted-open-links.ts';

/**
 * A `ui/initialize` answer of the host.
 */
const INITIALIZE_ANSWER = {
  id: 1,
  jsonrpc: '2.0',
  result: {},
};

/**
 * The `ui/notifications/tool-result` of a draft, as the host sends it.
 */
const TOOL_RESULT = {
  jsonrpc: '2.0',
  method: 'ui/notifications/tool-result',
  params: {
    structuredContent: {
      id: 'draft-1',
    },
  },
};

/**
 * Starts reading the first tool result of a bridge over a hosted window and waits until the bridge listens, which its
 * `ui/initialize` request shows.
 */
const readingFirstResult = Effect.gen(function* () {
  const host = yield* hostedWindow;
  const posted = yield* postedMethods;
  const first = yield* Stream.runHead(windowBridge(host.viewWindow).toolResults).pipe(Effect.forkScoped);

  yield* settled('the bridge posted ui/initialize', () => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  return {
    first,
    host,
    posted,
  };
});

describe('MCP Apps window bridge', () => {
  it.live('opens the conversation with ui/initialize when its tool results are read', () => {
    return Effect.gen(function* () {
      const { viewWindow } = yield* hostedWindow;
      const posted = yield* postedMethods;

      const reading = yield* Stream.runDrain(windowBridge(viewWindow).toolResults).pipe(Effect.forkScoped);

      yield* settled('the bridge posted ui/initialize', () => {
        return MutableRef.get(posted).includes('ui/initialize');
      });

      yield* Fiber.interrupt(reading);

      assert.deepStrictEqual(MutableRef.get(posted), ['ui/initialize']);
    });
  });

  it.live('announces itself initialized once the host answers ui/initialize', () => {
    return Effect.gen(function* () {
      const { host, posted } = yield* readingFirstResult;

      yield* host.sendFromHost(INITIALIZE_ANSWER);
      yield* settled('the bridge posted ui/notifications/initialized', () => {
        return MutableRef.get(posted).includes('ui/notifications/initialized');
      });

      assert.deepStrictEqual(MutableRef.get(posted), ['ui/initialize', 'ui/notifications/initialized']);
    });
  });

  it.live('announces itself initialized when the host answers ui/initialize with undefined values', () => {
    return Effect.gen(function* () {
      const { host, posted } = yield* readingFirstResult;

      yield* host.sendFromHost({
        ...INITIALIZE_ANSWER,
        result: {
          hostContext: {
            theme: undefined,
          },
        },
      });
      yield* settled('the bridge posted ui/notifications/initialized', () => {
        return MutableRef.get(posted).includes('ui/notifications/initialized');
      });

      assert.deepStrictEqual(MutableRef.get(posted), ['ui/initialize', 'ui/notifications/initialized']);
    });
  });

  it.live('hears a tool result with undefined values, without their keys', () => {
    return Effect.gen(function* () {
      const { first, host } = yield* readingFirstResult;

      yield* host.sendFromHost({
        ...TOOL_RESULT,
        params: {
          ...TOOL_RESULT.params,
          _meta: undefined,
          content: [
            {
              annotations: undefined,
              text: 'draft-1',
              type: 'text',
            },
          ],
        },
      });

      const heard = yield* Fiber.join(first);

      assert.deepStrictEqual(
        heard,
        Option.some({
          ...TOOL_RESULT.params,
          content: [
            {
              text: 'draft-1',
              type: 'text',
            },
          ],
        }),
      );
    });
  });

  it.live('hears the tool result the host sends', () => {
    return Effect.gen(function* () {
      const { first, host } = yield* readingFirstResult;

      yield* host.sendFromHost(TOOL_RESULT);

      const heard = yield* Fiber.join(first);

      assert.deepStrictEqual(heard, Option.some(TOOL_RESULT.params));
    });
  });

  it.live('asks the host to open each link it is given, as ui/open-link requests with their own ids', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const { viewWindow } = yield* hostedWindow;
      const bridge = windowBridge(viewWindow);

      yield* bridge.openLink('https://studio.example/a');
      yield* bridge.openLink('https://studio.example/b');
      yield* settled('the host opened two links', () => {
        return MutableRef.get(opened).length === 2;
      });

      assert.deepStrictEqual(
        Array.map(MutableRef.get(opened), (request) => {
          return request.params.url;
        }),
        ['https://studio.example/a', 'https://studio.example/b'],
      );
      assert.deepStrictEqual(
        Array.map(MutableRef.get(opened), (request) => {
          return request.id;
        }),
        [2, 3],
      );
    });
  });

  it.live('ignores a message that is no tool result and a tool result from another frame', () => {
    return Effect.gen(function* () {
      const { first, host } = yield* readingFirstResult;

      yield* host.sendFromHost({
        jsonrpc: '2.0',
        method: 'ui/notifications/tool-input',
      });
      yield* host.sendFromOtherFrame(TOOL_RESULT);
      yield* host.sendFromHost(TOOL_RESULT);

      const heard = yield* Fiber.join(first);

      assert.deepStrictEqual(heard, Option.some(TOOL_RESULT.params));
    });
  });
});
