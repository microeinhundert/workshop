// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Effect, Exit, MutableRef, Stream } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { postedOpenLinks } from '#tests/helpers/posted-open-links.ts';

/**
 * The host's answer to `ui/initialize`, as the host frame of the given origin sends it. The test window is its own
 * parent, and the DOM refuses a post whose target origin is not the recipient's, so a message reaches it only when the
 * bridge addresses the origin the answer came from.
 */
const answeredFrom = (origin: string) => {
  return Effect.sync(() => {
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        data: {
          id: 1,
          jsonrpc: '2.0',
          result: {},
        },
        origin,
        source: globalThis.parent,
      }),
    );
  });
};

/**
 * Starts the bridge, which posts `ui/initialize` to any origin, and waits until the post has arrived.
 */
const startedBridge = Effect.gen(function* () {
  const posted = yield* postedMethods;
  const bridge = windowBridge(globalThis);

  yield* Stream.runDrain(bridge.toolResults).pipe(Effect.forkScoped);
  yield* settled(() => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  return {
    bridge,
    posted,
  };
});

describe('MCP Apps window bridge target origin', () => {
  it.live('posts the messages after the host answer to the origin the answer came from', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const { bridge, posted } = yield* startedBridge;

      yield* answeredFrom(globalThis.location.origin);
      yield* bridge.openLink('https://studio.example/a');
      yield* settled(() => {
        return MutableRef.get(opened).length === 1;
      });

      assert.deepStrictEqual(MutableRef.get(posted), ['ui/initialize', 'ui/notifications/initialized', 'ui/open-link']);
    });
  });

  it.live('refuses to post to a host origin that is not the recipient when the answer came from another origin', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const { bridge } = yield* startedBridge;

      yield* Effect.exit(answeredFrom('https://other.example'));
      const exit = yield* Effect.exit(bridge.openLink('https://studio.example/a'));

      assert.isTrue(Exit.isFailure(exit));
      assert.deepStrictEqual(MutableRef.get(opened), []);
    });
  });
});
