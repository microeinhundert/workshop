import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { beginRecord, findHandOver } from '#src/features/app-update/api/hand-over-record.ts';
import { keepAcceptedSequence, readAcceptedSequence } from '#src/features/install/api/accepted-sequence.ts';
import { keepHistory, readHistory } from '#src/features/install/api/kept-history.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';

/**
 * A file an app keeps on people's machines, to the letter as it is written today. An
 * app that is put back reads what the newer one has written, and the newer one what
 * the old one has: a text is changed only by adding what an older app can pass over.
 */
interface KeptFile {
  readonly name: string;
  readonly text: string;
}

/**
 * The number of the last Version list.
 */
const ACCEPTED_LIST: KeptFile = {
  name: 'accepted-list.json',
  text: '{"sequence":12}',
};

/**
 * The record of a change.
 */
const HAND_OVER: KeptFile = {
  name: 'hand-over/awaited.json',
  text: '{"bundle":"/Applications/Editor.app","version":"1.5.0"}',
};

/**
 * What is known of the Versions.
 */
const HISTORY: KeptFile = {
  name: 'history.json',
  text: '{"damaged":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],"refused":["1.5.0"],"tried":["1.6.0","1.6.0"],"working":["1.4.0"]}',
};

/**
 * The record of a Version.
 */
const VERSION: KeptFile = {
  name: 'version.json',
  text: '{"archive":"editor.tar.gz","platform":"darwin-arm64","sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","size":120000000,"unpackedSize":250000000,"version":"1.5.0","cdhash":"cccccccccccccccccccccccccccccccccccccccc","minimumSystem":"13.0"}',
};

/**
 * What says which Version the folder of an app's update holds.
 */
const RECORD = versionRecord(EDITOR, VERSION.name);

/**
 * What a file holds once an app has read all of it in one folder and written
 * that into another, where one it could not read or write is missed.
 */
const rewritten = Effect.fnUntraced(function* <Value, ReadFailure, WriteFailure, Requirements>({ name, text }: KeptFile, read: Effect.Effect<Value, ReadFailure, Requirements>, write: (value: Value) => Effect.Effect<unknown, WriteFailure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const to = yield* temporaryDirectory();

  const from = yield* temporaryDirectory({
    [name]: text,
  });

  const value = yield* Effect.provideService(read, LibraryFolder, from);

  yield* Effect.provideService(write(value), LibraryFolder, to);

  return yield* fileSystem.readFileString(path.join(to, name));
});

/**
 * What the record of a change says, without what the file itself tells of it.
 */
const readHandOver = Effect.gen(function* () {
  const begun = yield* findHandOver();
  const { bundle, version } = yield* Effect.fromOption(begun);

  return {
    bundle,
    version,
  };
});

/**
 * What the record of a Version says.
 */
const readVersion = Effect.gen(function* () {
  const libraryFolder = yield* LibraryFolder;
  const version = yield* RECORD.read(libraryFolder);

  return yield* Effect.fromOption(version);
});

layer(NodeServices.layer)('What every app reads and writes in the same words', (it) => {
  it.effect('is the number of the last Version list', () => {
    return Effect.gen(function* () {
      const text = yield* rewritten(ACCEPTED_LIST, readAcceptedSequence(), keepAcceptedSequence);

      assert.strictEqual(text, ACCEPTED_LIST.text);
    });
  });

  it.effect('is what is known of the Versions', () => {
    return Effect.gen(function* () {
      const text = yield* rewritten(HISTORY, readHistory(), keepHistory);

      assert.strictEqual(text, HISTORY.text);
    });
  });

  it.effect('is the record of a change', () => {
    return Effect.gen(function* () {
      const text = yield* rewritten(HAND_OVER, readHandOver, beginRecord);

      assert.strictEqual(text, HAND_OVER.text);
    });
  });

  it.effect('is the record of a Version', () => {
    return Effect.gen(function* () {
      const text = yield* rewritten(
        VERSION,
        readVersion,
        Effect.fnUntraced(function* (version) {
          const libraryFolder = yield* LibraryFolder;

          yield* RECORD.write(version, libraryFolder);
        }),
      );

      assert.strictEqual(text, VERSION.text);
    });
  });
});
