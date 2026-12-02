// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Duration, Effect, Fiber, MutableRef, Option, Stream } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';

/**
 * The tool result a window sends itself, which a widget with no host has no way to tell from the host's.
 */
const OWN_TOOL_RESULT = {
  jsonrpc: '2.0',
  method: 'ui/notifications/tool-result',
  params: {
    structuredContent: {
      id: 'draft-1',
    },
  },
};

describe('MCP Apps window bridge without a parent frame', () => {
  it.live('ignores the messages its own window sends, as the widget opened top-level is its own parent', () => {
    return Effect.gen(function* () {
      const posted = yield* postedMethods;

      const reading = yield* Stream.runHead(windowBridge(globalThis).toolResults).pipe(Effect.timeoutOption(Duration.millis(200)), Effect.forkScoped);

      yield* settled('the bridge posted ui/initialize', () => {
        return MutableRef.get(posted).includes('ui/initialize');
      });
      yield* Effect.sync(() => {
        globalThis.dispatchEvent(
          new MessageEvent('message', {
            data: OWN_TOOL_RESULT,
            source: globalThis.parent,
          }),
        );
      });

      const heard = yield* Fiber.join(reading);

      assert.deepStrictEqual(heard, Option.none());
    });
  });
});
