import { createServer } from 'node:http';

import { NodeHttpServer } from '@effect/platform-node';
import { Context, Effect, Function, Layer, Option, type Scope, String } from 'effect';
import { Headers, HttpServer, HttpServerError, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

import { AskedFile, askedFile } from '#src/shared/model/asked-file.ts';
import type { ServedFile } from '#src/shared/model/served-file.ts';

/**
 * The variable that tells the Stage on which port of the loopback address its files are.
 */
export const STAGE_PORT_VARIABLE = 'PERIHELION_ANNOUNCEMENTS_PORT';

/**
 * The address of this machine for itself, which no other machine reaches.
 */
const LOOPBACK = '127.0.0.1';

/**
 * Finds a file a Stage asks for, none where there is none. What it opens stays open until the file is sent.
 */
export type FindFile = (asked: AskedFile) => Effect.Effect<Option.Option<ServedFile>, never, Scope.Scope>;

/**
 * The answer to every request for something else, which says no more.
 */
const NOTHING = HttpServerResponse.empty({
  status: 404,
});

/**
 * Whether a request is one of a program that was given the address. A browser says of every request what page it comes
 * from, and a page that leads its own name here asks for another host: neither may find out what is played.
 */
const isFromProgram = ({ headers }: HttpServerRequest.HttpServerRequest) => {
  if (Headers.has(headers, 'sec-fetch-site') || Headers.has(headers, 'origin')) {
    return false;
  }

  return Option.exists(Headers.get(headers, 'host'), String.startsWith(`${LOOPBACK}:`));
};

/**
 * What a request asks for, none where it is no plain question of a program for a file a Stage may ask for.
 */
const askedBy = (httpServerRequest: HttpServerRequest.HttpServerRequest) => {
  if (httpServerRequest.method !== 'GET' || !isFromProgram(httpServerRequest)) {
    return Option.none<AskedFile>();
  }

  return askedFile(httpServerRequest.url);
};

/**
 * What kind of content a file is.
 */
const contentType = AskedFile.match({
  AnnouncementSound: Function.constant('audio/wav'),
  Music: Function.constant('application/json'),
  Score: Function.constant('application/json'),
  TrackSound: Function.constant('audio/wav'),
});

/**
 * Answers a request with the file it asks for.
 */
const answerWith = Effect.fnUntraced(function* (find: FindFile) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
  const asked = askedBy(httpServerRequest);

  if (Option.isNone(asked)) {
    return NOTHING;
  }

  const found = yield* find(asked.value);

  return Option.match(found, {
    onNone: Function.constant(NOTHING),
    onSome: ({ bytes, size }) => {
      return HttpServerResponse.stream(bytes, {
        contentLength: size,
        contentType: contentType(asked.value),
      });
    },
  });
});

/**
 * Serves the files a Stage may ask for, and nothing else, on a free port of the loopback address
 * for the scope: gives the port, which the Stage is told in {@link STAGE_PORT_VARIABLE}. No path
 * of the disk is ever taken from a request: who serves says what lies behind an ID.
 */
export const serveStageFiles = Effect.fn('serveStageFiles')(function* (find: FindFile) {
  const server = yield* Effect.sync(() => {
    return createServer();
  });

  // The server lets a handler run to its end unless told otherwise, and one may wait for a sound that is being made.
  const services = yield* HttpServer.serve(Effect.interruptible(answerWith(find))).pipe(
    Layer.provideMerge(
      NodeHttpServer.layer(Function.constant(server), {
        // The Stage has closed by then, or no longer waits.
        disablePreemptiveShutdown: true,
        host: LOOPBACK,
        port: 0,
      }),
    ),
    Layer.build,
  );

  // Runs before the layer closes the server, which would wait for whoever has sent only a part of a request.
  yield* Effect.addFinalizer(() => {
    return Effect.sync(() => {
      // First, so that no connection comes in once the others are cut.
      server.close();
      server.closeAllConnections();
    });
  });

  const { address } = Context.get(services, HttpServer.HttpServer);

  if (NetAddress.isInetAddress(address)) {
    return address.port;
  }

  return yield* new HttpServerError.ServeError({
    cause: new Error('the listener has no port'),
  });
});
