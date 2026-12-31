import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Number, Ref, Stream, String } from 'effect';

import { openFile } from '#src/shared/api/opened-file.ts';

/**
 * A text longer than one piece of a file.
 */
const LONG_TEXT = String.repeat('Perihelion', 20_000);

/**
 * When a file was written again, in seconds.
 */
const REWRITTEN = 1_000_000_000;

/**
 * The file of a folder, open for the test, which has to be there.
 */
const opened = Effect.fnUntraced(function* (path: string) {
  const file = yield* openFile(path);

  return yield* Effect.fromOption(file);
});

layer(NodeServices.layer)('A file that is open to be sent', (it) => {
  it.effect('gives its bytes in pieces, as often as it is read, and its length', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'long.txt': LONG_TEXT,
      });

      const { bytes, size } = yield* opened(`${root}/long.txt`);
      const pieces = yield* Stream.runCollect(bytes);
      const again = yield* bytes.pipe(Stream.decodeText, Stream.mkString);

      assert.strictEqual(size, LONG_TEXT.length);
      assert.isAbove(pieces.length, 1);
      assert.strictEqual(again, LONG_TEXT);
    });
  });

  it.effect('has no pieces where it is empty', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'empty.txt': '',
      });

      const { bytes } = yield* opened(`${root}/empty.txt`);
      const pieces = yield* Stream.runCollect(bytes);

      assert.isTrue(Array.isReadonlyArrayEmpty(pieces));
    });
  });

  it.effect('stays the file it was when another takes its place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        'new.txt': 'new',
        'score.txt': 'before',
      });

      const { bytes } = yield* opened(`${root}/score.txt`);

      yield* fileSystem.rename(`${root}/new.txt`, `${root}/score.txt`);

      const text = yield* bytes.pipe(Stream.decodeText, Stream.mkString);

      assert.strictEqual(text, 'before');
    });
  });

  it.effect('fails where it became shorter than it was', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        'score.txt': 'before',
      });

      const { bytes } = yield* opened(`${root}/score.txt`);

      yield* fileSystem.truncate(`${root}/score.txt`, 3);

      const failure = yield* bytes.pipe(Stream.runDrain, Effect.flip);

      assert.strictEqual(failure.reason._tag, 'UnexpectedEof');
    });
  });

  it.effect('fails before its last piece where it was written while it was read, though it is as long as before', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const given = yield* Ref.make(0);

      const root = yield* temporaryDirectory({
        'long.txt': LONG_TEXT,
      });

      const path = `${root}/long.txt`;
      const { bytes, size } = yield* opened(path);

      const failure = yield* bytes.pipe(
        Stream.tap(({ length }) => {
          return Ref.update(given, Number.sum(length));
        }),
        Stream.tap(() => {
          // Its own time, since the file may have been made within the same millisecond.
          return Effect.andThen(fileSystem.writeFileString(path, String.repeat('perihelioN', 20_000)), fileSystem.utimes(path, REWRITTEN, REWRITTEN));
        }),
        Stream.runDrain,
        Effect.flip,
      );

      const sent = yield* Ref.get(given);

      assert.strictEqual(failure.reason._tag, 'UnexpectedEof');
      assert.isBelow(sent, size);
    });
  });

  it.effect('is not there for a missing path, a folder or a link', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        'folder/secret.txt': 'secret',
      });

      yield* fileSystem.symlink(`${root}/folder/secret.txt`, `${root}/link.txt`);

      const missing = yield* openFile(`${root}/missing.txt`);
      const folder = yield* openFile(`${root}/folder`);
      const link = yield* openFile(`${root}/link.txt`);

      assertNone(missing);
      assertNone(folder);
      assertNone(link);
    });
  });
});
