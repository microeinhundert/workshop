import { NodeHttpServer } from '@effect/platform-node';
import { Array, Context, Effect, Function, Layer, Match, MutableRef, Number, Option, pipe, Record, Stream, String } from 'effect';
import { Headers, HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse, Url } from 'effect/http';
import { NetAddress } from 'effect/net';

/**
 * How the server answers a request for an archive: as asked, with the whole archive whatever range is asked for, or
 * with the first part of what is asked for, after which it falls silent, breaks the connection or ends the answer.
 */
export type ArchiveManner = 'breaks' | 'ends' | 'serves' | 'silent' | 'unranged';

/**
 * How many bytes of an answer arrive before a server that does not serve it whole stops.
 */
export const FIRST_PART = 100_000;

/**
 * Files by the paths they are offered at.
 */
export type OfferedFiles = {
  readonly [Key in string]: Uint8Array;
};

/**
 * The addresses of files that lie elsewhere, by the paths they are asked for at.
 */
type MovedFiles = {
  readonly [Key in string]: string;
};

/**
 * What a server of the test's own offers, by path, and what it was asked.
 */
export interface VersionServer {
  /**
   * The address of the signed list.
   */
  readonly address: URL;
  /**
   * The requests for archives, each as the range it asked for, none where it asked for the whole.
   */
  readonly asked: MutableRef.MutableRef<readonly Option.Option<string>[]>;
  /**
   * What it offers, by path.
   */
  readonly files: MutableRef.MutableRef<OfferedFiles>;
  /**
   * How often it was asked for the list.
   */
  readonly listings: MutableRef.MutableRef<number>;
  readonly manner: MutableRef.MutableRef<ArchiveManner>;
  /**
   * The archives it sends a request on for, each as the address it sends it to, by path.
   */
  readonly moved: MutableRef.MutableRef<MovedFiles>;
}

/**
 * The byte a range starts at, the first where none is asked for.
 */
const startOf = (range: Option.Option<string>) => {
  return pipe(range, Option.flatMap(String.match(/^bytes=(\d+)-$/u)), Option.flatMap(Array.get(1)), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(0)));
};

/**
 * The first part of an answer, and what comes after it.
 */
const firstPartThen = (bytes: Uint8Array, after: Stream.Stream<Uint8Array, string>) => {
  return Stream.concat(Stream.make(bytes.slice(0, FIRST_PART)), after);
};

/**
 * What a server sends of the bytes that were asked for.
 */
const sentOf = (bytes: Uint8Array, manner: ArchiveManner) => {
  return Match.value(manner).pipe(
    Match.when('breaks', () => {
      return firstPartThen(bytes, Stream.fail('the connection breaks'));
    }),
    Match.when('ends', () => {
      return firstPartThen(bytes, Stream.empty);
    }),
    Match.when('silent', () => {
      return firstPartThen(bytes, Stream.never);
    }),
    Match.whenOr('serves', 'unranged', () => {
      return Stream.make(bytes);
    }),
    Match.exhaustive,
  );
};

/**
 * The answer to a request for an archive.
 */
const answerArchive = (bytes: Uint8Array, range: Option.Option<string>, manner: ArchiveManner) => {
  const start = startOf(range);

  if (start === 0 || manner === 'unranged') {
    return HttpServerResponse.stream(sentOf(bytes, manner));
  }

  return HttpServerResponse.stream(sentOf(bytes.slice(start), manner), {
    headers: {
      'content-range': `bytes ${start}-${bytes.length - 1}/${bytes.length}`,
    },
    status: 206,
  });
};

/**
 * Keeps what a request asked for: how often the list, and which range of an archive.
 */
const keepAsked = ({ asked, listings }: Omit<VersionServer, 'address'>, { url }: HttpServerRequest.HttpServerRequest, range: Option.Option<string>) => {
  return Effect.sync(() => {
    if (String.endsWith(url, '.json')) {
      MutableRef.increment(listings);
    } else {
      MutableRef.update(asked, Array.append(range));
    }
  });
};

/**
 * Answers a request with the file at its path, or with the address it moved to, and keeps what was asked for.
 */
const answerWith = (server: Omit<VersionServer, 'address'>) => {
  return Effect.fnUntraced(
    function* (httpServerRequest: HttpServerRequest.HttpServerRequest) {
      const elsewhere = Record.get(MutableRef.get(server.moved), httpServerRequest.url);
      const range = Headers.get(httpServerRequest.headers, 'range');

      yield* keepAsked(server, httpServerRequest, range);

      if (Option.isSome(elsewhere)) {
        return HttpServerResponse.redirect(elsewhere.value);
      }

      const file = yield* Effect.fromOption(Record.get(MutableRef.get(server.files), httpServerRequest.url));

      if (String.endsWith(httpServerRequest.url, '.json')) {
        return HttpServerResponse.uint8Array(file);
      }

      return answerArchive(file, range, MutableRef.get(server.manner));
    },
    Effect.orElseSucceed(() => {
      return HttpServerResponse.empty({
        status: 404,
      });
    }),
  );
};

/**
 * A server on a free loopback port that offers nothing yet, for as long as the test's scope is open.
 */
export const versionServer = Effect.gen(function* () {
  const server = {
    asked: MutableRef.make<readonly Option.Option<string>[]>([]),
    files: MutableRef.make<OfferedFiles>({}),
    listings: MutableRef.make(0),
    manner: MutableRef.make<ArchiveManner>('serves'),
    moved: MutableRef.make<MovedFiles>({}),
  };

  const services = yield* HttpRouter.serve(HttpRouter.add('*', '/*', answerWith(server)), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  const { address } = Context.get(services, HttpServer.HttpServer);

  if (!NetAddress.isInetAddress(address)) {
    return yield* Effect.die('the test server listens on no TCP port');
  }

  const offered: VersionServer = {
    ...server,
    address: yield* Effect.fromResult(Url.fromString(`http://127.0.0.1:${address.port}/list.json`)),
  };

  return offered;
});
