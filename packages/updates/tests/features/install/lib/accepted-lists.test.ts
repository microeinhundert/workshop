import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem, printedBy, structuredLogs, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Function, Layer, Number, Path, PlatformError, Ref, Schema, Struct } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { readAcceptedSequence } from '#src/features/install/api/accepted-sequence.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { VIEWER } from '#tests/helpers/example-products.ts';
import { handSigned, LISTED, newKey, VIEWER_LIST } from '#tests/helpers/hand-signed.ts';
import { A_SOURCE, askedOf, LIST_ADDRESS } from '#tests/helpers/scripted-source.ts';

/**
 * Asks a source for the viewer's Versions.
 */
const acceptVersions = listAccepter(VIEWER);

/**
 * A list that arrives, and whether the app was opened anew before it did.
 */
const Arrival = Schema.Struct({
  isReopened: Schema.Boolean,
  sequence: Schema.Int.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(5)),
});

/**
 * Why a list is refused that is older than one an app has accepted.
 */
const REPLAYED = 'The list is older than one that was accepted before.';

/**
 * An app that knows of no list yet, and what asks for the one with a number: `accepted`, or why the app refuses it.
 * `reopen` closes the app and opens it again.
 */
const listeningApp = Effect.gen(function* () {
  const key = yield* newKey;
  const { list } = yield* A_SOURCE;
  const highest = yield* Ref.make(0);

  return {
    arrives: Effect.fnUntraced(function* (sequence: number) {
      const { text } = yield* handSigned(
        {
          ...VIEWER_LIST,
          sequence,
          versions: [LISTED],
        },
        [key],
      );

      const accepting = acceptVersions(highest, {
        list,
        publicKeys: [key.publicBytes],
      });

      const { value } = yield* askedOf(
        {
          [LIST_ADDRESS]: () => {
            return new Response(text);
          },
        },
        Effect.match(accepting, {
          onFailure: failureReason,
          onSuccess: Function.constant('accepted'),
        }),
      );

      return value;
    }),
    reopen: Ref.set(highest, 0),
  };
});

/**
 * The highest of some numbers, 0 where there is none.
 */
const highestOf = (sequences: readonly number[]) => {
  return Array.reduce(sequences, 0, Number.max);
};

// A test console per case, so each reads only what its own app logged.
layer(Layer.mergeAll(NodeServices.layer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)), structuredLogs), {
  buildPerTest: true,
})('The lists an app accepts', (it) => {
  it.effect.prop(
    'never go back to a lower number, in whatever order they arrive and however often the app is opened anew',
    [Schema.Array(Arrival).check(Schema.isMaxLength(6))],
    ([arrivals]) => {
      return Effect.gen(function* () {
        const folder = yield* temporaryDirectory();
        const { arrives, reopen } = yield* listeningApp;

        const accepted = yield* Effect.forEach(
          arrivals,
          ({ isReopened, sequence }) => {
            return Effect.andThen(Effect.when(reopen, Effect.succeed(isReopened)), arrives(sequence));
          },
          {
            concurrency: 1,
          },
        ).pipe(Effect.provideService(LibraryFolder, folder));

        const kept = yield* Effect.provideService(readAcceptedSequence(), LibraryFolder, folder);
        const sequences = Array.map(arrivals, Struct.get('sequence'));

        const expected = Array.map(sequences, (sequence, index) => {
          if (sequence < highestOf(Array.take(sequences, index))) {
            return REPLAYED;
          }

          return 'accepted';
        });

        deepStrictEqual(accepted, expected);
        assert.strictEqual(kept, highestOf(sequences));
      });
    },
    {
      // Every run writes files and signs lists, which takes a loaded machine a while.
      arbitrary: {
        runs: 20,
      },
      timeout: Duration.toMillis(Duration.seconds(30)),
    },
  );

  it.effect('never go back while the app is open either where the disk keeps nothing, which the log says', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory();
      const { arrives } = yield* listeningApp;

      const failing = overridingFileSystem(fileSystem, {
        rename: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'rename',
              module: 'FileSystem',
            }),
          );
        },
      });

      const { logLines, value } = yield* printedBy(
        Effect.all([arrives(3), arrives(2), arrives(3)], {
          concurrency: 1,
        }).pipe(Effect.provideService(LibraryFolder, folder), Effect.provideService(FileSystem.FileSystem, failing)),
      );

      const line = {
        annotations: {
          reason: 'PlatformError',
        },
        message: 'accepted_list_not_kept',
      };

      deepStrictEqual(value, ['accepted', REPLAYED, 'accepted']);
      deepStrictEqual(logLines, [line, line]);
    });
  });

  it.effect('leave the highest number in a file every later app reads', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const { arrives } = yield* listeningApp;

      yield* Effect.provideService(arrives(3), LibraryFolder, folder);
      const text = yield* fileSystem.readFileString(path.join(folder, 'accepted-list.json'));

      assert.strictEqual(text, '{"sequence":3}');
    });
  });
});
