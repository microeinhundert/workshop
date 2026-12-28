import { Array, Effect, Function, MutableRef, Option, Record, Schema, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { Headers, HttpClient, HttpClientResponse } from 'effect/http';

import { VersionSource } from '#src/features/version-list/model/version-source.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { VIEWER_PROGRAM, type ViewerVersion } from '#tests/helpers/example-products.ts';
import { VIEWER_PLATFORM, VIEWER_PROTOCOL } from '#tests/helpers/packaged-viewer.ts';

/**
 * The address of the list of a source no network is asked for.
 */
export const LIST_ADDRESS = 'https://viewer.invalid/list.json';

/**
 * The address of the archive beside it.
 */
export const ARCHIVE_ADDRESS = 'https://viewer.invalid/viewer.tar.gz';

/**
 * A Version whose archive nobody checks.
 */
export const A_VERSION: ViewerVersion = {
  archive: 'viewer.tar.gz',
  platform: VIEWER_PLATFORM,
  program: VIEWER_PROGRAM,
  protocol: VIEWER_PROTOCOL,
  sha256: String.repeat('0', 64),
  size: 10,
  unpackedSize: 20,
  version: VersionNumber.make('1.0.0'),
};

/**
 * The source at {@link LIST_ADDRESS}, whose public key no test of it reaches.
 */
export const A_SOURCE = Schema.decodeEffect(VersionSource)({
  list: LIST_ADDRESS,
  publicKeys: [Base64.encode(new Uint8Array(32))],
});

/**
 * What a scripted source answers, by address.
 */
export type SourceAnswers = {
  readonly [Address in string]: () => Response;
};

/**
 * A request as a scripted source got it.
 */
interface SourceRequest {
  readonly address: string;
  readonly encoding: Option.Option<string>;
  readonly range: Option.Option<string>;
}

/**
 * Runs an effect with a source that answers as scripted, and never where nothing is scripted for an address: what came
 * of it, and each request as its address and the headers it was sent with.
 */
export const askedOf = Effect.fnUntraced(function* <Value, Failure, Requirements>(answers: SourceAnswers, use: Effect.Effect<Value, Failure, Requirements>) {
  const asked = MutableRef.make<readonly SourceRequest[]>([]);

  const httpClient = HttpClient.make((request, url) => {
    MutableRef.update(
      asked,
      Array.append({
        address: url.href,
        encoding: Headers.get(request.headers, 'accept-encoding'),
        range: Headers.get(request.headers, 'range'),
      }),
    );

    return Option.match(Record.get(answers, url.href), {
      onNone: Function.constant(Effect.never),
      onSome: (answer) => {
        return Effect.sync(() => {
          return HttpClientResponse.fromWeb(request, answer());
        });
      },
    });
  });

  const value = yield* Effect.provideService(use, HttpClient.HttpClient, httpClient);

  return {
    asked: MutableRef.get(asked),
    value,
  };
});
