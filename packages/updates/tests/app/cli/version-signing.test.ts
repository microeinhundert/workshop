import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { commandRuns, firstOf, printedBy } from '@microeinhundert/test-kit';
import { ByteSize, Effect, FileSystem, Schema, Struct } from 'effect';
import { Command, Flag } from 'effect/cli';

import { signingFlags, signingHandler } from '#src/app/cli/version-signing.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';
import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { PLAYER, PLAYER_PROGRAM, READER, READER_PROGRAM, VIEWER, VIEWER_PROGRAM } from '#tests/helpers/example-products.ts';
import { runSignViewer, signingArguments, viewerArguments } from '#tests/helpers/signing-runs.ts';

/**
 * Signs a Version of the player, which has no fields of its own.
 */
const runSignPlayer = commandRuns(Command.make('sign-player-version', signingFlags('Player', {}), signingHandler(PLAYER)));

/**
 * Signs a Version of the reader, whose own fields are called as the files of a signing.
 */
const runSignReader = commandRuns(
  Command.make(
    'sign-reader-version',
    signingFlags('Reader', {
      file: Flag.String('guide'),
      list: Flag.String('index'),
      privateKey: Flag.String('chapter'),
    }),
    signingHandler(READER),
  ),
);

/**
 * Reads the Version list of the viewer.
 */
const readViewerList = listVerifier(VIEWER);

/**
 * Reads the Version list of the player.
 */
const readPlayerList = listVerifier(PLAYER);

/**
 * Reads the bytes of a key.
 */
const decodeBytes = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * Reads the text a signature covers from the file at the address of the list.
 */
const decodeSigned = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      list: Schema.String,
    }),
  ),
);

/**
 * Reads what a list says of its Versions, whatever it is.
 */
const decodeRawList = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      versions: Schema.Array(Schema.JsonObject),
    }),
  ),
);

/**
 * The file at the address of a list that a command wrote: its text, and the text of the list it holds.
 */
const publishedIn = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const { list } = yield* decodeSigned(text);

  return {
    list,
    text,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('The signing command of a product', (it) => {
  it.effect('writes a list signed with the key, with the sizes and the hash of the archive and the fields of the product', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const key = yield* createdKey;
      const publicKey = yield* decodeBytes(key.logText);
      const { archive, args, list } = yield* viewerArguments(key.file);
      const { logText } = yield* printedBy(runSignViewer(args));
      const { text } = yield* publishedIn(list);

      const versions = yield* readViewerList(text, {
        publicKey,
      });

      const { size } = yield* fileSystem.stat(archive);
      const sha256 = yield* fileSha256(archive);

      assert.strictEqual(logText, `signed ${list}`);
      deepStrictEqual(versions, [
        {
          archive: 'viewer%201.4.0.tar.gz',
          platform: Platform.make('darwin-arm64'),
          program: VIEWER_PROGRAM,
          protocol: 3,
          sha256,
          size: ByteSize.toNumberUnsafe(size),
          unpackedSize: 13,
          version: VersionNumber.make('1.4.0'),
        },
      ]);
    });
  });

  it.effect('publishes nothing else a person told it, such as where the private key lies', () => {
    return Effect.gen(function* () {
      const { file } = yield* createdKey;
      const { args, list } = yield* viewerArguments(file);

      yield* runSignViewer(args);
      const published = yield* publishedIn(list);
      const { versions } = yield* decodeRawList(published.list);
      const listed = yield* firstOf(versions);

      assert.hasAllKeys(listed, ['archive', 'platform', 'program', 'protocol', 'sha256', 'size', 'unpackedSize', 'version']);
    });
  });

  it.effect('keeps the fields of a product apart from the files it is told of, whatever they are called', () => {
    return Effect.gen(function* () {
      const { file } = yield* createdKey;
      const { args, list } = yield* signingArguments(file, 'reader', READER_PROGRAM);

      yield* runSignReader([...args, '--guide', 'guide.txt', '--index', 'index.txt', '--chapter', 'one.txt']);
      const published = yield* publishedIn(list);
      const { versions } = yield* decodeRawList(published.list);
      const listed = yield* firstOf(versions);

      deepStrictEqual(Struct.pick(listed, ['file', 'list', 'privateKey']), {
        file: 'guide.txt',
        list: 'index.txt',
        privateKey: 'one.txt',
      });
    });
  });

  it.effect('signs a Version of a product without fields of its own, whose program the product knows', () => {
    return Effect.gen(function* () {
      const key = yield* createdKey;
      const publicKey = yield* decodeBytes(key.logText);
      const { args, list } = yield* signingArguments(key.file, 'player', PLAYER_PROGRAM);

      yield* runSignPlayer(args);
      const { text } = yield* publishedIn(list);

      const versions = yield* readPlayerList(text, {
        publicKey,
      });

      const { unpackedSize, version } = yield* firstOf(versions);

      assert.strictEqual(unpackedSize, 13);
      assert.strictEqual(version, '1.4.0');
    });
  });

  it.effect.each([
    {
      address: 'https://files.invalid/viewer-v1.4.0/viewer-1.4.0.tar.gz',
    },
    {
      address: 'http://localhost:8080/viewer-1.4.0.tar.gz',
    },
  ])('names the archive at $address where it is told so, with the hash of the file here', ({ address }) => {
    return Effect.gen(function* () {
      const key = yield* createdKey;
      const publicKey = yield* decodeBytes(key.logText);
      const { archive, args, list } = yield* viewerArguments(key.file);

      yield* runSignViewer([...args, '--archive-address', address]);
      const { text } = yield* publishedIn(list);

      const versions = yield* readViewerList(text, {
        publicKey,
      });

      const listed = yield* firstOf(versions);
      const hashHere = yield* fileSha256(archive);

      assert.strictEqual(listed.archive, address);
      assert.strictEqual(listed.sha256, hashHere);
    });
  });
});
