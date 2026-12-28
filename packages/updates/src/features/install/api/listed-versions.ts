import { ByteSize, Duration, Effect, Option, Stream, String } from 'effect';
import { Headers, HttpClient, type HttpClientError, type HttpClientRequest, type HttpClientResponse, Url } from 'effect/http';

import { SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { mayLeadTo, type VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * How long the source may take to answer, or to send the next piece of an archive, before it counts as gone.
 */
const PATIENCE = Duration.seconds(30);

/**
 * How often a request may be sent on to another address, as storage behind a content network does.
 */
const MOST_REDIRECTS = 5;

/**
 * How large the file at the address of the list may be: room for thousands of Versions, and far less than memory.
 */
const MOST_LIST_BYTES = ByteSize.mebibytes(4);

/**
 * The status of an answer that holds the part of a file that was asked for. A server that knows no ranges answers with
 * the whole file and 200.
 */
const PARTIAL_CONTENT = 206;

/**
 * Turns what went wrong between here and the source into the failure an installation ends with.
 */
const unreachable = (cause: unknown) => {
  return SourceUnreachable.make({
    cause,
  });
};

/**
 * The failure of a source that answers in a way that is not taken, said in words.
 */
const faulty = (message: string) => {
  return unreachable(
    SourceFault.make({
      message,
    }),
  );
};

/**
 * Fails where a request goes to an address the source may not lead to. Of the address it names the origin alone, since
 * the rest may hold a token.
 */
const checkRequest = Effect.fnUntraced(function* (list: URL, { url }: HttpClientRequest.HttpClientRequest) {
  const address = yield* Effect.mapError(Effect.fromResult(Url.fromString(url)), unreachable);

  if (!mayLeadTo(list, address)) {
    return yield* faulty(`The source leads to ${address.origin}, which is not safe to ask.`);
  }
});

/**
 * The client that asks the source whose list is at an address: every address it is sent on to is checked, and an
 * answer ends with the scope of the attempt. The client it is made of must not follow redirects by itself.
 */
const sourceClient = Effect.fnUntraced(function* (list: URL) {
  const httpClient = yield* HttpClient.HttpClient;

  return httpClient.pipe(
    HttpClient.transform((response, request): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError | SourceUnreachable> => {
      return Effect.andThen(checkRequest(list, request), response);
    }),
    HttpClient.followRedirects(MOST_REDIRECTS),
    HttpClient.filterOrFail(
      ({ status }) => {
        return status >= 200 && status < 300;
      },
      ({ status }) => {
        return faulty(`The source answered ${status}.`);
      },
    ),
    HttpClient.transformResponse((response) => {
      return Effect.catchTag(response, 'HttpClientError', (error) => {
        return Effect.fail(unreachable(error));
      });
    }),
    HttpClient.withScope,
  );
});

/**
 * The failure of a source that has not been heard of for {@link PATIENCE}.
 */
const silent = () => {
  return faulty(`The source was silent for ${Duration.format(PATIENCE)}.`);
};

/**
 * Fails where the source takes longer than {@link PATIENCE} to answer.
 */
const patiently = Effect.timeoutOrElse({
  duration: PATIENCE,
  orElse: () => {
    return Effect.fail(silent());
  },
});

/**
 * What the source whose list is at an address answers to a request for that address or another one. The client gets the
 * address as text: it writes the query of a URL anew, and a signed one would no longer fit its signature.
 */
const answerAt = Effect.fnUntraced(function* (list: URL, { href }: URL, headers: Headers.Headers) {
  const client = yield* sourceClient(list);

  return yield* patiently(
    client.get(href, {
      headers,
    }),
  );
});

/**
 * The bytes of an answer, which fail where the next ones take longer than {@link PATIENCE}, however long all take.
 */
const bytesOf = ({ stream }: HttpClientResponse.HttpClientResponse) => {
  return stream.pipe(
    Stream.mapError(unreachable),
    Stream.timeoutOrElse({
      duration: PATIENCE,
      orElse: () => {
        return Stream.fail(silent());
      },
    }),
  );
};

/**
 * The text of the file at the address of the list. An answer that goes on past any list's size is no list.
 */
const listText = Effect.fnUntraced(function* (list: URL) {
  const response = yield* answerAt(list, list, Headers.empty);

  return yield* bytesOf(response).pipe(
    Stream.limitBytes<SourceUnreachable | VersionListUntrusted, never>(MOST_LIST_BYTES, () => {
      return Stream.fail(
        VersionListUntrusted.make({
          cause: SourceFault.make({
            message: `The list is larger than ${ByteSize.format(MOST_LIST_BYTES)}.`,
          }),
        }),
      );
    }),
    Stream.decodeText(),
    Stream.mkString,
  );
});

/**
 * Makes what asks a source for the Version list of a product, once a trusted key is found to have signed it: until then
 * nothing of the list is read. Whether the list is older than one that was accepted before is not asked here.
 */
export const listReader = <Listed extends Version>(product: Product<Listed>) => {
  const verifyList = listVerifier(product);

  return Effect.fn('listVersions')(function* ({ list, publicKeys }: VersionSource) {
    const text = yield* listText(list);

    return yield* verifyList(text, publicKeys);
  });
};

/**
 * The end of an archive.
 */
export interface ArchiveRest {
  readonly bytes: Stream.Stream<Uint8Array, SourceUnreachable>;
  /**
   * Which byte of the archive the first one is: 0 where the server sends the whole archive whatever it is asked for.
   */
  readonly start: number;
}

/**
 * The byte an answer starts at: the one that was asked for where the server says that it answers from there, 0 where it
 * answers with the whole archive.
 */
const startOf = Effect.fnUntraced(function* ({ headers, status }: HttpClientResponse.HttpClientResponse, asked: number) {
  if (status !== PARTIAL_CONTENT) {
    return 0;
  }

  const isAsAsked = Option.exists(Headers.get(headers, 'content-range'), (range) => {
    return String.startsWith(range, `bytes ${asked}-`);
  });

  if (!isAsAsked) {
    return yield* faulty('The source answered with another part of the archive than the one asked for.');
  }

  return asked;
});

/**
 * The headers that ask for a file from a given byte on: as it is stored, since a server that packed it once more would
 * change its size, and in a range only where some of it is here.
 */
const headersFor = (asked: number) => {
  const whole = Headers.fromInput({
    'accept-encoding': 'identity',
  });

  if (asked === 0) {
    return whole;
  }

  return Headers.set(whole, 'range', `bytes=${asked}-`);
};

/**
 * The bytes of a Version's archive from a given one on, for as long as the scope is open.
 */
export const archiveFrom = Effect.fn('archiveFrom')(function* ({ list }: VersionSource, { archive }: Version, asked: number) {
  const address = yield* Effect.mapError(Effect.fromResult(Url.fromString(archive, list)), unreachable);
  const response = yield* answerAt(list, address, headersFor(asked));
  const start = yield* startOf(response, asked);

  const rest: ArchiveRest = {
    bytes: bytesOf(response),
    start,
  };

  return rest;
});
