// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Array, Effect, MutableRef, Stream } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { hostedWindow, type PostedValue } from '#tests/helpers/hosted-window.ts';
import { postedRequests } from '#tests/helpers/posted-requests.ts';

/**
 * A message with one image: the bytes `1, 2, 3` as a JPEG.
 */
const MESSAGE = {
  images: [
    {
      data: Uint8Array.of(1, 2, 3),
      mime: 'image/jpeg',
    },
  ],
  text: 'FLUX ui: action=mode_chosen',
};

/**
 * The text block of the message.
 */
const TEXT_BLOCK = {
  text: 'FLUX ui: action=mode_chosen',
  type: 'text',
};

/**
 * The content of the `ui/message` request a bridge posts for the message, after its host answered `ui/initialize` with
 * the given capabilities.
 */
const contentPostedTo = Effect.fnUntraced(function* (hostCapabilities: PostedValue) {
  const host = yield* hostedWindow;
  const posted = yield* postedRequests;
  const bridge = windowBridge(host.viewWindow);

  yield* Stream.runDrain(bridge.toolResults).pipe(Effect.forkScoped);
  yield* settled('the bridge posted ui/initialize', () => {
    return MutableRef.get(posted).length === 1;
  });
  yield* host.sendFromHost({
    id: 1,
    jsonrpc: '2.0',
    result: {
      hostCapabilities,
    },
  });
  yield* bridge.sendMessage(MESSAGE);
  yield* settled('the host received ui/message', () => {
    return MutableRef.get(posted).length === 2;
  });

  return Array.map(Array.takeRight(MutableRef.get(posted), 1), ({ params }) => {
    return params;
  });
});

describe('MCP Apps window bridge: messages', () => {
  it.live('sends the images of a message as image blocks after its text to a host that takes them', () => {
    return Effect.gen(function* () {
      const content = yield* contentPostedTo({
        message: {
          image: {},
          text: {},
        },
      });

      assert.deepStrictEqual(content, [
        {
          content: [
            TEXT_BLOCK,
            {
              data: 'AQID',
              mimeType: 'image/jpeg',
              type: 'image',
            },
          ],
          role: 'user',
        },
      ]);
    });
  });

  it.live('sends the text alone to a host that names no image blocks among its message content', () => {
    return Effect.gen(function* () {
      const content = yield* contentPostedTo({
        message: {
          text: {},
        },
      });

      assert.deepStrictEqual(content, [
        {
          content: [TEXT_BLOCK],
          role: 'user',
        },
      ]);
    });
  });
});
