import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Option } from 'effect';

import { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteRequest } from '#src/shared/model/remote-control.ts';
import { binaryStandInServer, connectionTo, refusingConnectionTo, standInServer } from '#tests/helpers/stand-in-web-socket.ts';

/**
 * A call whose body holds characters of more than one byte in UTF-8.
 */
const LABELLED_CALL: RemoteRequest = {
  body: Option.some({
    Label: 'Bühne – Pyro ✨',
  }),
  route: '/remote/object/call',
  verb: 'PUT',
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Remote Control over WebSocket, frame by frame', (it) => {
  it.effect('reads answers sent in binary frames, each decoded alone, a byte order mark and multi-byte characters included', () => {
    return Effect.gen(function* () {
      const port = yield* binaryStandInServer;
      const remoteControl = yield* connectionTo(port);

      const first = yield* remoteControl.send(LABELLED_CALL);
      const second = yield* remoteControl.send(LABELLED_CALL);

      assert.deepStrictEqual(
        Array.map([first, second], (response) => {
          return Option.getOrNull(response.body);
        }),
        Array.replicate(
          {
            Body: {
              Label: 'Bühne – Pyro ✨',
            },
            MessageName: 'http',
            URL: '/remote/object/call',
            Verb: 'PUT',
          },
          2,
        ),
      );
    });
  });

  it.effect('fails a request the socket refuses to send with RemoteControlUnreachable at once, and a later one too', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const remoteControl = yield* refusingConnectionTo(port);

      const first = yield* Effect.flip(remoteControl.send(LABELLED_CALL));
      const second = yield* Effect.flip(remoteControl.send(LABELLED_CALL));

      deepStrictEqual(
        [first, second],
        Array.replicate(
          RemoteControlUnreachable.make({
            message: `Remote Control at 127.0.0.1:${port} refused the request: SocketWriteError. Is the stage running (npm run unreal:game)?`,
          }),
          2,
        ),
      );
    });
  });
});
