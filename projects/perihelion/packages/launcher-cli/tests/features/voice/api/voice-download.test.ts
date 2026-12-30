import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path } from 'effect';
import { CliError } from 'effect/cli';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { downloadPinned, isPinned } from '#src/features/voice/api/voice-download.ts';
import { VoiceNotFetched } from '#src/features/voice/model/voice-download-failures.ts';

/**
 * A pinned file of three bytes, `abc`, whose SHA-256 the standard itself gives as its example.
 */
const FILE = {
  address: 'https://example.com/abc.txt',
  name: 'abc.txt',
  sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
};

/**
 * A source that answers every request with the text.
 */
const sending = (text: string) => {
  return HttpClient.make((request) => {
    return Effect.sync(() => {
      return HttpClientResponse.fromWeb(request, new Response(text));
    });
  });
};

layer(NodeServices.layer)('downloadPinned', (it) => {
  it.effect('puts the pinned file in its place, and leaves nothing beside it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const target = path.join(folder, FILE.name);

      yield* downloadPinned(target, FILE).pipe(Effect.provideService(HttpClient.HttpClient, sending('abc')));

      const names = yield* fileSystem.readDirectory(folder);
      const isThere = yield* isPinned(target, FILE);

      assert.deepStrictEqual(Array.fromIterable(names), [FILE.name]);
      assert.isTrue(isThere);
    });
  });

  it.effect('tells a person which file it was, and nothing else, where another one is sent', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      const failure = yield* downloadPinned(path.join(folder, FILE.name), FILE).pipe(Effect.provideService(HttpClient.HttpClient, sending('another')), Effect.flip);

      assert.instanceOf(failure, VoiceNotFetched);
      assert.strictEqual(failure[CliError.userMessage], `Could not fetch ${FILE.address}: what it sends is not the pinned file, whose SHA-256 is ${FILE.sha256}.`);
    });
  });
});
