import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Context, Effect, Option } from 'effect';

import { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import type { RemoteRequest } from '#src/shared/model/remote-control.ts';
import { recordedSpans } from '#tests/helpers/recorded-spans.ts';
import { connectionTo, standInServer, webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';

/**
 * The request for the routes Remote Control serves.
 */
const INFO_REQUEST: RemoteRequest = {
  body: Option.none(),
  route: '/remote/info',
  verb: 'GET',
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Spans of the connection over WebSocket', (it) => {
  it.effect('names the connection of a request and of a message', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const remoteControl = yield* connectionTo(port);
      const services = yield* webSocketServicesTo(port);

      const sent = yield* recordedSpans(remoteControl.send(INFO_REQUEST));
      const posted = yield* recordedSpans(Context.get(services, RemoteControlPushes).post('stage.unsubscribe'));

      assert.deepStrictEqual(sent.spans, [
        {
          attributes: {
            'sentry.op': 'websocket.client',
            'stage.connection': 'websocket',
            'stage.outcome': 'Success',
          },
          name: 'WebSocketRemoteControl.send',
        },
      ]);
      assert.deepStrictEqual(posted.spans, [
        {
          attributes: {
            'sentry.op': 'websocket.client',
            'stage.connection': 'websocket',
            'stage.message': 'stage.unsubscribe',
            'stage.outcome': 'Success',
          },
          name: 'WebSocketRemoteControl.post',
        },
      ]);
    });
  });
});
