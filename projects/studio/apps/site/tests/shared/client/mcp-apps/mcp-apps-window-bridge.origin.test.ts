// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Cause, Effect, Exit, MutableRef, Stream } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { postedOpenLinks } from '#tests/helpers/posted-open-links.ts';

/**
 * The host's answer to `ui/initialize`.
 */
const INITIALIZE_ANSWER = {
  id: 1,
  jsonrpc: '2.0',
  result: {},
};

/**
 * Starts the bridge, which posts `ui/initialize` to any origin, and waits until the post has arrived. The test window
 * is the host's frame, and the DOM refuses a post whose target origin is not the recipient's, so a message reaches it
 * only when the bridge addresses the origin the host's answer came from.
 */
const startedBridge = Effect.gen(function* () {
  const host = yield* hostedWindow;
  const posted = yield* postedMethods;
  const bridge = windowBridge(host.viewWindow);

  yield* Stream.runDrain(bridge.toolResults).pipe(Effect.forkScoped);
  yield* settled('the bridge posted ui/initialize', () => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  return {
    bridge,
    host,
    posted,
  };
});

describe('MCP Apps window bridge target origin', () => {
  it.live('posts the messages after the host answer to the origin the answer came from', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const { bridge, host, posted } = yield* startedBridge;

      yield* host.sendFromHost(INITIALIZE_ANSWER, globalThis.location.origin);
      yield* bridge.openLink('https://studio.example/a');
      yield* settled('the host opened one link', () => {
        return MutableRef.get(opened).length === 1;
      });

      assert.deepStrictEqual(MutableRef.get(posted), ['ui/initialize', 'ui/notifications/initialized', 'ui/open-link']);
    });
  });

  it.live('refuses to post to a host origin that is not the recipient when the answer came from another origin', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const { bridge, host } = yield* startedBridge;

      yield* Effect.exit(host.sendFromHost(INITIALIZE_ANSWER, 'https://other.example'));
      const exit = yield* Effect.exit(bridge.openLink('https://studio.example/a'));

      // happy-dom throws for a target origin that is not the recipient's, where a browser drops the message; the bridge
      // keeps a thrown post a defect (see `postToHost`), so the die is the sign the post went to the other origin.
      assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
      assert.deepStrictEqual(MutableRef.get(opened), []);
    });
  });
});
