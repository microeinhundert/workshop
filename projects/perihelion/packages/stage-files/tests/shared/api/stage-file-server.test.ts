import { NodeHttpClient, NodeServices, NodeSocket } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, Exit, Fiber, Layer, Option, Ref, Scope, String } from 'effect';
import { HttpClient, HttpClientRequest, type HttpMethod } from 'effect/http';

import { serveStageFiles } from '#src/shared/api/stage-file-server.ts';
import type { AskedFile } from '#src/shared/model/asked-file.ts';
import { servedBytes } from '#src/shared/model/served-file.ts';

/**
 * The ID everything is there for.
 */
const ID = String.repeat('0123456789abcdef', 4);

/**
 * Serves a file for every request that asks for the ID, whose text is what was asked
 * for: gives the address the files are below, and what was looked for so far.
 */
const served = Effect.gen(function* () {
  const lookedFor = yield* Ref.make<readonly AskedFile[]>([]);

  const port = yield* serveStageFiles((asked) => {
    return Effect.as(
      Ref.update(lookedFor, Array.append(asked)),
      Option.liftPredicate(servedBytes(new TextEncoder().encode(asked._tag)), () => {
        return asked.id === ID;
      }),
    );
  });

  return {
    address: `http://127.0.0.1:${port}`,
    lookedFor: Ref.get(lookedFor),
    port,
  };
});

/**
 * What is answered to a request: its status, its text and the headers that describe it.
 */
const answerTo = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest) {
  const httpClient = yield* HttpClient.HttpClient;
  const { headers, status, text } = yield* httpClient.execute(request);

  return {
    length: headers['content-length'],
    status,
    text: yield* text,
    type: headers['content-type'],
  };
});

/**
 * Sends the start of a request to a port of this machine, and
 * never the rest, for the scope: gives what reads the answer.
 */
const begunRequest = Effect.fnUntraced(function* (port: number) {
  const socket = yield* NodeSocket.makeNet({
    host: '127.0.0.1',
    port,
  });

  // The connection is opened by whoever reads from it.
  const reader = yield* socket.reader;
  const writer = yield* socket.writer;

  yield* writer.write('GET /tracks/');

  return reader;
});

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici))('Server of the files of a Stage', (it) => {
  it.effect.each([
    {
      path: `/${ID}/greeting.wav`,
      text: 'AnnouncementSound',
      type: 'audio/wav',
    },
    {
      path: `/tracks/${ID}/sound.wav`,
      text: 'TrackSound',
      type: 'audio/wav',
    },
    {
      path: `/music/${ID}.json`,
      text: 'Music',
      type: 'application/json',
    },
    {
      path: `/scores/${ID}.json`,
      text: 'Score',
      type: 'application/json',
    },
  ])('answers $path with the file, its kind and its length', ({ path, text, type }) => {
    return Effect.gen(function* () {
      const { address } = yield* served;
      const answer = yield* answerTo(HttpClientRequest.get(String.concat(address, path)));

      assert.deepStrictEqual(answer, {
        length: `${text.length}`,
        status: 200,
        text,
        type,
      });
    });
  });

  it.effect('answers what nobody was given and what names nothing alike, and looks for the first alone', () => {
    return Effect.gen(function* () {
      const { address, lookedFor } = yield* served;
      const unknown = yield* answerTo(HttpClientRequest.get(`${address}/scores/${String.repeat('f', 64)}.json`));
      const nameless = yield* answerTo(HttpClientRequest.get(`${address}/scores/nightdrive.json`));
      const looked = yield* lookedFor;

      assert.strictEqual(unknown.status, 404);
      assert.strictEqual(unknown.text, '');
      assert.deepStrictEqual(nameless, unknown);
      assert.lengthOf(looked, 1);
    });
  });

  it.effect.each([
    {
      headers: {
        'sec-fetch-site': 'same-origin',
      },
      what: 'a page of a browser',
    },
    {
      headers: {
        origin: 'null',
      },
      what: 'a script of another page',
    },
    {
      headers: {
        host: 'example.com',
      },
      what: 'a page whose own name leads here',
    },
    {
      headers: {
        host: 'localhost',
      },
      what: 'this machine by its name',
    },
    {
      headers: {
        host: '127.0.0.1.example.com:80',
      },
      what: 'a name that starts as the address does',
    },
  ])('answers $what as if nothing were there, and looks for nothing', ({ headers }) => {
    return Effect.gen(function* () {
      const { address, lookedFor } = yield* served;

      const answers = yield* Effect.forEach(
        [`/${ID}/welcome.wav`, `/tracks/${ID}/sound.wav`, `/music/${ID}.json`, `/scores/${ID}.json`],
        (path) => {
          return answerTo(HttpClientRequest.setHeaders(HttpClientRequest.get(String.concat(address, path)), headers));
        },
        {
          concurrency: 1,
        },
      );

      const looked = yield* lookedFor;

      const seen = Array.map(answers, ({ status, text }) => {
        return `${status} ${text}`;
      });

      assert.deepStrictEqual(seen, ['404 ', '404 ', '404 ', '404 ']);
      assert.deepStrictEqual(looked, []);
    });
  });

  it.effect.each<{
    readonly method: HttpMethod.HttpMethod;
  }>([{ method: 'DELETE' }, { method: 'HEAD' }, { method: 'OPTIONS' }, { method: 'POST' }, { method: 'PUT' }])('answers no $method', ({ method }) => {
    return Effect.gen(function* () {
      const { address, lookedFor } = yield* served;
      const { status } = yield* answerTo(HttpClientRequest.make(method)(`${address}/scores/${ID}.json`));
      const looked = yield* lookedFor;

      assert.strictEqual(status, 404);
      assert.deepStrictEqual(looked, []);
    });
  });

  it.effect('listens on the loopback address of the fourth version alone', () => {
    return Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const { port } = yield* served;
      const refused = yield* Effect.flip(httpClient.get(`http://[::1]:${port}/scores/${ID}.json`));

      assert.strictEqual(refused.reason._tag, 'TransportError');
    });
  });

  it.effect('closes although somebody still waits for a file', () => {
    return Effect.gen(function* () {
      const isAsked = yield* Deferred.make<void>();
      const scope = yield* Scope.make();

      const port = yield* serveStageFiles(() => {
        return Effect.andThen(Deferred.succeed(isAsked, undefined), Effect.never);
      }).pipe(Scope.provide(scope));

      const waiting = yield* HttpClientRequest.get(`http://127.0.0.1:${port}/scores/${ID}.json`).pipe(answerTo, Effect.exit, Effect.forkChild);

      yield* Deferred.await(isAsked);
      yield* Scope.close(scope, Exit.void).pipe(inRealTime('closing the server'));
      yield* Fiber.interrupt(waiting);
    });
  });

  it.effect('closes although somebody has sent only a part of a request, and cuts the connection', () => {
    return Effect.gen(function* () {
      const scope = yield* Scope.make();
      const { address, port } = yield* served.pipe(Scope.provide(scope));
      const reader = yield* begunRequest(port);

      // Once this one is answered, the server has the other as well.
      yield* answerTo(HttpClientRequest.get(`${address}/scores/${ID}.json`));
      yield* Scope.close(scope, Exit.void).pipe(inRealTime('closing the server'));

      // An open connection would keep the program from ending.
      const cut = yield* Effect.flip(reader.pull).pipe(inRealTime('cutting the connection'));

      assert.strictEqual(cut._tag, 'SocketError');
    });
  });
});
