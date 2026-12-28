import { createServer } from 'node:http';

import { NodeHttpServer } from '@effect/platform-node';
import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Context, Effect, Function, Layer, Option, Schema, String } from 'effect';
import { Headers, HttpRouter, HttpServer, HttpServerError, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

import { AnnouncementPart } from '#src/features/announcement/model/announcement.ts';

/**
 * The address of this machine for itself, which no other machine reaches.
 */
const LOOPBACK = '127.0.0.1';

/**
 * What a request names: a part of an announcement, by the announcement's ID. Whatever is not listed here names nothing,
 * a path of the disk included.
 */
const askedPart = HttpRouter.schemaPathParams(
  Schema.Struct({
    file: Schema.TemplateLiteralParser([AnnouncementPart, '.wav']),
    id: AnnouncementId,
  }),
);

/**
 * Finds a part of an announcement, none where there is none.
 */
type FindPart = (id: AnnouncementId, part: AnnouncementPart) => Effect.Effect<Option.Option<Uint8Array>>;

/**
 * The answer to every request for something else, which says no more.
 */
const NOTHING = HttpServerResponse.empty({
  status: 404,
});

/**
 * Whether a request is one of a program that was given the address. A browser says of every request what page it comes
 * from, and a page that leads its own name here asks for another host: neither may find out who was announced.
 */
const isFromProgram = ({ headers }: HttpServerRequest.HttpServerRequest) => {
  if (Headers.has(headers, 'sec-fetch-site') || Headers.has(headers, 'origin')) {
    return false;
  }

  return Option.exists(Headers.get(headers, 'host'), String.startsWith(`${LOOPBACK}:`));
};

/**
 * Answers a request with the part it names.
 */
const answerWith = (find: FindPart) => {
  return Effect.fnUntraced(
    function* (httpServerRequest: HttpServerRequest.HttpServerRequest) {
      const {
        file: [part],
        id,
      } = yield* askedPart;

      if (!isFromProgram(httpServerRequest)) {
        return NOTHING;
      }

      const bytes = yield* find(id, part);

      return Option.match(bytes, {
        onNone: Function.constant(NOTHING),
        onSome: (wav) => {
          return HttpServerResponse.uint8Array(wav, {
            contentType: 'audio/wav',
          });
        },
      });
    },
    Effect.catchTag('SchemaError', Function.constant(Effect.succeed(NOTHING))),
  );
};

/**
 * Serves the parts of announcements, and nothing else, on a free port of the loopback address for the scope: gives the
 * port. A part is at `/<ID>/greeting.wav` or `/<ID>/welcome.wav`.
 */
export const serveAnnouncements = Effect.fn('serveAnnouncements')(function* (find: FindPart) {
  const services = yield* HttpRouter.serve(HttpRouter.add('GET', '/:id/:file', answerWith(find)), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(
    Layer.provideMerge(
      NodeHttpServer.layer(createServer, {
        // The Stage has closed by then, or no longer waits.
        disablePreemptiveShutdown: true,
        host: LOOPBACK,
        port: 0,
      }),
    ),
    Layer.build,
  );

  const { address } = Context.get(services, HttpServer.HttpServer);

  if (NetAddress.isInetAddress(address)) {
    return address.port;
  }

  return yield* new HttpServerError.ServeError({
    cause: new Error('the listener has no port'),
  });
});
