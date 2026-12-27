import { NodeServices, NodeSocketServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Context, Duration, Effect, Exit, Fiber, Option, Scope, Stream } from 'effect';
import { Socket } from 'effect/socket';

import { stageCall } from '#src/shared/api/stage-calls.ts';
import { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import { stageCallOf } from '#tests/helpers/session-quotes.ts';
import { connectionTo, eachMessage, portOf, standInServer, webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Remote Control over WebSocket', (it) => {
  it.effect('wraps a request in an http message and gives the answer that carries its id', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const remoteControl = yield* connectionTo(port);

      const response = yield* remoteControl.send({
        body: Option.some({
          FunctionName: 'Cue',
        }),
        route: '/remote/object/call',
        verb: 'PUT',
      });

      assert.strictEqual(response.status, 200);
      assertSome(response.body, {
        Body: {
          FunctionName: 'Cue',
        },
        MessageName: 'http',
        URL: '/remote/object/call',
        Verb: 'PUT',
      });
    });
  });

  it.effect('sends the call that stores drawings as the stage’s own message, with the parameters of an http message, and any other call as http', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const remoteControl = yield* connectionTo(port);

      const stored = yield* remoteControl.send(
        stageCall('SetScreenDrawings', {
          Command: {},
        }),
      );

      const removed = yield* remoteControl.send(
        stageCall('RemoveScreenDrawings', {
          Command: {},
        }),
      );

      assertSome(stored.body, {
        Body: stageCallOf('SetScreenDrawings', {
          Command: {},
        }),
        MessageName: 'stage.setScreenDrawings',
        URL: '/remote/object/call',
        Verb: 'PUT',
      });
      assertSome(removed.body, {
        Body: stageCallOf('RemoveScreenDrawings', {
          Command: {},
        }),
        MessageName: 'http',
        URL: '/remote/object/call',
        Verb: 'PUT',
      });
    });
  });

  it.effect('settles requests in flight together each with its own answer, and an empty body as none', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const remoteControl = yield* connectionTo(port);

      const responses = yield* Effect.all(
        [
          remoteControl.send({
            body: Option.none(),
            route: '/remote/info',
            verb: 'GET',
          }),
          remoteControl.send({
            body: Option.some(1),
            route: '/remote/object/property',
            verb: 'PUT',
          }),
          remoteControl.send({
            body: Option.some(2),
            route: '/remote/object/call',
            verb: 'PUT',
          }),
        ],
        {
          concurrency: 'unbounded',
        },
      );

      assert.deepStrictEqual(
        Array.map(responses, (response) => {
          return [response.status, Option.getOrNull(response.body)];
        }),
        [
          [404, null],
          [200, { Body: 1, MessageName: 'http', URL: '/remote/object/property', Verb: 'PUT' }],
          [200, { Body: 2, MessageName: 'http', URL: '/remote/object/call', Verb: 'PUT' }],
        ],
      );
    });
  });

  it.effect('fails with RemoteControlUnreachable, naming the address, where nothing listens', () => {
    return Effect.gen(function* () {
      const closedPort = yield* Effect.scoped(standInServer);

      const failure = yield* Effect.flip(connectionTo(closedPort));

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${closedPort} could not be reached: SocketOpenError. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });

  it.effect('fails a request in flight with RemoteControlUnreachable when the server closes the connection', () => {
    return Effect.gen(function* () {
      const server = yield* NodeSocketServer.makeWebSocket({
        host: '127.0.0.1',
        port: 0,
      });

      yield* Effect.forkScoped(
        server.run((socket) => {
          return eachMessage(socket, (_text, writer) => {
            return writer.write(new Socket.CloseEvent(1011, 'stage stopped'));
          });
        }),
      );

      const remoteControl = yield* connectionTo(portOf(server.address));

      const failure = yield* Effect.flip(
        remoteControl.send({
          body: Option.none(),
          route: '/remote/info',
          verb: 'GET',
        }),
      );

      deepStrictEqual(
        failure,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${portOf(server.address)} closed the connection: SocketCloseError. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });

  it.effect('ends the pushed messages and fails a post at once when its layer is released under their readers', () => {
    return Effect.gen(function* () {
      const port = yield* standInServer;
      const connectionScope = yield* Scope.make();
      const services = yield* webSocketServicesTo(port).pipe(Scope.provide(connectionScope));
      const remoteControlPushes = Context.get(services, RemoteControlPushes);
      const messages = yield* remoteControlPushes.subscribe;
      const listening = yield* Stream.fromSubscription(messages).pipe(Stream.runDrain, Effect.forkChild);

      yield* Scope.close(connectionScope, Exit.void);

      const listened = yield* Fiber.await(listening).pipe(Effect.timeout(Duration.seconds(3)));
      const refused = yield* remoteControlPushes.post('stage.subscribe').pipe(Effect.flip, Effect.timeout(Duration.seconds(3)));

      assert.isTrue(Exit.isSuccess(listened));
      deepStrictEqual(
        refused,
        RemoteControlUnreachable.make({
          message: `Remote Control at 127.0.0.1:${port} is no longer connected: the connection was released. Is the stage running (npm run unreal:game)?`,
        }),
      );
    });
  });
});
