import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Function, MutableRef, Option, Path } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';

import { fetchVoice } from '#src/features/voice/lib/fetch-voice.ts';
import { DOWNLOADED_FILES, VOICE_FILES } from '#src/features/voice/model/voice-files.ts';
import { LAUNCHER_FOLDER } from '#tests/helpers/launcher-electron.ts';

/**
 * The folder `launcher fetch-voice` brings the voice into, which nobody has filled in CI.
 */
const VOICE_FOLDER = `${LAUNCHER_FOLDER}/voice`;

/**
 * The package `phonon-tts`, as far as the voice needs it.
 */
const PACKAGE_FILES = {
  'LICENSE-APACHE': 'apache',
  'LICENSE-MIT': 'mit',
  'THIRD_PARTY_LICENSES.md': 'third parties',
  'wasm/phonon_tts_bg.wasm': 'a runtime',
};

/**
 * Brings the voice into a folder from a source that answers each address
 * as told: what came of it, and the addresses that were asked for.
 */
const broughtInto = Effect.fnUntraced(function* (folder: string, answer: (url: URL) => Effect.Effect<Response>) {
  const packageFolder = yield* temporaryDirectory(PACKAGE_FILES);
  const asked = MutableRef.make<readonly string[]>([]);

  const httpClient = HttpClient.make((request, url) => {
    MutableRef.update(asked, Array.append(url.href));

    return Effect.map(answer(url), (response) => {
      return HttpClientResponse.fromWeb(request, response);
    });
  });

  const result = yield* fetchVoice({
    folder,
    packageFolder,
  }).pipe(Effect.provideService(HttpClient.HttpClient, httpClient), Effect.result);

  return {
    asked: MutableRef.get(asked),
    result,
  };
});

/**
 * The message a fetch into a new folder fails with.
 */
const refusalOf = Effect.fnUntraced(function* (answer: (url: URL) => Effect.Effect<Response>) {
  const folder = yield* temporaryDirectory();
  const { asked, result } = yield* broughtInto(folder, answer);
  const { message } = yield* Effect.flip(Effect.fromResult(result));

  return {
    asked,
    folder,
    message,
  };
});

layer(NodeServices.layer)('fetchVoice', (it) => {
  it.effect('keeps nothing of a file that is another one than the pinned', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const { folder, message } = yield* refusalOf(() => {
        return Effect.sync(() => {
          return new Response('another model');
        });
      });

      const names = yield* fileSystem.readDirectory(folder);
      const hasModel = yield* existsWhenReadable(fileSystem.exists(path.join(folder, VOICE_FILES.model)));

      assert.include(message, 'is not the pinned file');
      assert.isFalse(hasModel);
      assert.sameMembers(Array.fromIterable(names), ['licenses', VOICE_FILES.runtime]);
    });
  });

  it.effect('keeps nothing of a file whose source breaks off', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const { folder } = yield* refusalOf(() => {
        return Effect.sync(() => {
          const brokenOff = new ReadableStream<Uint8Array>({
            pull: (controller) => {
              controller.error(new Error('the line went dead'));
            },
            start: (controller) => {
              controller.enqueue(new TextEncoder().encode('half a mod'));
            },
          });

          return new Response(brokenOff);
        });
      });

      const names = yield* fileSystem.readDirectory(folder);

      assert.sameMembers(Array.fromIterable(names), ['licenses', VOICE_FILES.runtime]);
    });
  });

  it.effect('asks no address that is not https, wherever the source leads', () => {
    return Effect.gen(function* () {
      const { asked, message } = yield* refusalOf(() => {
        return Effect.sync(() => {
          return new Response(null, {
            headers: {
              location: 'http://example.com/model',
            },
            status: 302,
          });
        });
      });

      assert.include(message, 'not https');
      assert.lengthOf(asked, 1);
    });
  });

  it.effect('says which file could not be had', () => {
    return Effect.gen(function* () {
      const { message } = yield* refusalOf(() => {
        return Effect.sync(() => {
          return new Response(null, {
            status: 503,
          });
        });
      });

      assert.include(message, 'model.q8.gguf');
      assert.include(message, '503');
    });
  });

  it.effect('gives up on a source that falls silent', () => {
    return Effect.gen(function* () {
      const patience = Duration.seconds(30);
      const run = yield* forkUntilSleeping(refusalOf(Function.constant(Effect.never)), patience);

      yield* TestClock.adjust(patience);

      const { message } = yield* Fiber.join(run);

      assert.include(message, 'it was silent for 30s');
    });
  });

  it.effect('gives up on a source that falls silent in the middle of a file', () => {
    return Effect.gen(function* () {
      const patience = Duration.seconds(30);

      const halfSent = Effect.sync(() => {
        return new Response(
          new ReadableStream<Uint8Array>({
            start: (controller) => {
              controller.enqueue(new TextEncoder().encode('half a mod'));
            },
          }),
        );
      });

      const run = yield* forkUntilSleeping(refusalOf(Function.constant(halfSent)), patience);

      yield* TestClock.adjust(patience);

      const { message } = yield* Fiber.join(run);

      assert.include(message, 'it was silent for 30s');
    });
  });

  it.effect('takes what is sent as it is pinned, with the runtime and the licences, and fetches it once', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* existsWhenReadable(fileSystem.exists(path.join(VOICE_FOLDER, VOICE_FILES.model))))) {
        return skip();
      }

      const folder = yield* temporaryDirectory();

      /**
       * Sends the real file that is at an address.
       */
      const send = Effect.fnUntraced(function* (url: URL) {
        const file = yield* Effect.fromOption(
          Array.findFirst(DOWNLOADED_FILES, ({ address }) => {
            return address === url.href;
          }),
        );

        const bytes = yield* fileSystem.readFile(path.join(VOICE_FOLDER, file.name));

        return new Response(Uint8Array.from(bytes));
      }, Effect.orDie);

      const first = yield* broughtInto(folder, send);
      const second = yield* broughtInto(folder, send);
      const downloaded = yield* Effect.fromResult(first.result);
      const licences = yield* fileSystem.readDirectory(path.join(folder, 'licenses'));
      const runtime = yield* fileSystem.readFileString(path.join(folder, VOICE_FILES.runtime));

      assert.lengthOf(downloaded, DOWNLOADED_FILES.length);
      assert.lengthOf(second.asked, 0);
      assert.strictEqual(runtime, 'a runtime');
      assert.sameMembers(Array.fromIterable(licences), ['notice.txt', 'phonon-model-and-voice.txt', 'phonon-tts-apache.txt', 'phonon-tts-mit.txt', 'phonon-tts-third-parties.md']);
      assert.isTrue(Option.isSome(Array.head(first.asked)));
    });
  });
});
