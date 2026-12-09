// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Array, Effect, Exit, Fiber, MutableRef, Option, Stream, Struct } from 'effect';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { hostedWindow, type PostedValue } from '#tests/helpers/hosted-window.ts';
import { postedRequests } from '#tests/helpers/posted-requests.ts';

/**
 * The call the widget makes in these tests.
 */
const CALL = {
  arguments: {
    draftId: 'draft-1',
  },
  name: 'compose_attach_image',
};

/**
 * The answer of the host to the request with the id, whose result is the given one.
 */
const answerTo = (id: number, result: PostedValue) => {
  return {
    id,
    jsonrpc: '2.0',
    result,
  };
};

/**
 * Starts a widget that listens to its host and calls a tool, and waits until its `tools/call` request is posted. It
 * succeeds with the host, the request's id and the fiber of the call.
 */
const callingTool = Effect.gen(function* () {
  const host = yield* hostedWindow;
  const posted = yield* postedRequests;
  const bridge = windowBridge(host.viewWindow);

  yield* Stream.runDrain(bridge.toolResults).pipe(Effect.forkScoped);
  yield* settled('the bridge posted ui/initialize', () => {
    return Array.some(MutableRef.get(posted), ({ method }) => {
      return method === 'ui/initialize';
    });
  });

  const call = yield* Effect.exit(bridge.callTool(CALL)).pipe(Effect.forkScoped);

  yield* settled('the bridge posted tools/call', () => {
    return Array.some(MutableRef.get(posted), ({ method }) => {
      return method === 'tools/call';
    });
  });

  const request = Array.findFirst(MutableRef.get(posted), ({ method }) => {
    return method === 'tools/call';
  });

  return {
    call,
    host,
    id: Option.getOrThrow(request).id,
    posted,
  };
});

describe('MCP Apps window bridge tool calls and messages', () => {
  it.live('posts a tools/call request with the tool and its arguments', () => {
    return Effect.gen(function* () {
      const { id, posted } = yield* callingTool;

      assert.deepInclude(MutableRef.get(posted), {
        id,
        method: 'tools/call',
        params: CALL,
      });
    });
  });

  it.live('answers with the result the host sends under the id of the call', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      const result = {
        structuredContent: {
          status: 'saved',
        },
      };

      yield* host.sendFromHost(answerTo(id, result));

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(exit, Exit.succeed(result));
    });
  });

  it.live('keeps waiting through an answer to another request, then answers with the result under its own id', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      const result = {
        structuredContent: {
          status: 'saved',
        },
      };

      yield* host.sendFromHost(
        answerTo(id + 1, {
          structuredContent: {
            status: 'other',
          },
        }),
      );
      yield* host.sendFromHost(answerTo(id, result));

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(exit, Exit.succeed(result));
    });
  });

  it.live('fails with the host’s error message, as a failure the call may not meet again, when the host answers with an error', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      yield* host.sendFromHost({
        error: {
          message: 'Tool not allowed',
        },
        id,
        jsonrpc: '2.0',
      });

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('HostRequestFailed'));
      assert.deepStrictEqual(
        Exit.findErrorOption(exit).pipe(
          Option.map(({ message, retryable }) => {
            return {
              message,
              retryable,
            };
          }),
        ),
        Option.some({
          message: 'Tool not allowed',
          retryable: true,
        }),
      );
    });
  });

  it.live('fails with the text of a result marked as an error', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      yield* host.sendFromHost(
        answerTo(id, {
          content: [
            {
              text: 'The photo is not a PNG.',
              type: 'text',
            },
          ],
          isError: true,
        }),
      );

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(
        Exit.findErrorOption(exit).pipe(
          Option.map(({ message }) => {
            return message;
          }),
        ),
        Option.some('The photo is not a PNG.'),
      );
    });
  });

  it.live('fails with a plain reason when an error result carries no text', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      yield* host.sendFromHost(
        answerTo(id, {
          isError: true,
        }),
      );

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(
        Exit.findErrorOption(exit).pipe(
          Option.map(({ message }) => {
            return message;
          }),
        ),
        Option.some('The Studio could not finish this request. Try again.'),
      );
    });
  });

  it.live('fails when the host answers with something that is no tool result', () => {
    return Effect.gen(function* () {
      const { call, host, id } = yield* callingTool;

      yield* host.sendFromHost(answerTo(id, 'saved'));

      const exit = yield* Fiber.join(call);

      assert.deepStrictEqual(
        Exit.findErrorOption(exit).pipe(
          Option.map(({ message }) => {
            return message;
          }),
        ),
        Option.some('The Studio could not read the answer to this request. Try again.'),
      );
    });
  });

  it.live('posts a ui/message request whose content is the list of the message’s blocks', () => {
    return Effect.gen(function* () {
      const { viewWindow } = yield* hostedWindow;
      const posted = yield* postedRequests;

      yield* windowBridge(viewWindow).sendMessage({
        images: [],
        text: 'FLUX ui: action=photo_saved',
      });
      yield* settled('the host received ui/message', () => {
        return MutableRef.get(posted).length === 1;
      });

      assert.deepStrictEqual(MutableRef.get(posted), [
        {
          id: 2,
          method: 'ui/message',
          params: {
            content: [
              {
                text: 'FLUX ui: action=photo_saved',
                type: 'text',
              },
            ],
            role: 'user',
          },
        },
      ]);
    });
  });
});
