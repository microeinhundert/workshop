import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Function, Option, Path } from 'effect';

import { writeChangedPages } from '#src/shared/lib/generated-pages.ts';

/**
 * A modification time, in seconds since the epoch, far before any file the test writes.
 */
const LONG_AGO = 1000;

/**
 * The folder and the file the pages below go in, as a kit's generated pages do.
 */
const GENERATED = ['reference', 'glossary.mdx'];

/**
 * The modification time of a file, in milliseconds.
 */
const modifiedAt = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.stat(file);

  return Option.match(info.mtime, {
    onNone: Function.constant(0),
    onSome: (time) => {
      return time.getTime();
    },
  });
});

layer(NodeServices.layer)('writeChangedPages', (it) => {
  it.effect('writes a page only when its text changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const content = yield* fileSystem.makeTempDirectoryScoped();
      const kept = path.join(content, 'reference', 'kept.mdx');
      const changed = path.join(content, 'reference', 'changed.mdx');
      const single = path.join(content, 'glossary.mdx');

      const keptPage = {
        file: 'reference/kept.mdx',
        text: 'kept',
      };

      const glossaryPage = {
        file: 'glossary.mdx',
        text: 'glossary',
      };

      const written = yield* writeChangedPages(content, GENERATED, [keptPage, { file: 'reference/changed.mdx', text: 'one' }, glossaryPage]);

      assert.sameMembers(written, ['reference/kept.mdx', 'reference/changed.mdx', 'glossary.mdx']);

      yield* Effect.forEach(
        [kept, changed, single],
        (file) => {
          return fileSystem.utimes(file, LONG_AGO, LONG_AGO);
        },
        {
          concurrency: 1,
        },
      );

      yield* writeChangedPages(content, GENERATED, [keptPage, { file: 'reference/changed.mdx', text: 'two' }, glossaryPage]);

      const keptAt = yield* modifiedAt(kept);
      const singleAt = yield* modifiedAt(single);
      const changedAt = yield* modifiedAt(changed);
      const text = yield* fileSystem.readFileString(changed);

      assert.strictEqual(keptAt, LONG_AGO * 1000);
      assert.strictEqual(singleAt, LONG_AGO * 1000);
      assert.notStrictEqual(changedAt, LONG_AGO * 1000);
      assert.strictEqual(text, 'two');
    });
  });

  it.effect('removes a file of a generated folder, or a generated file, whose page is no longer generated', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const content = yield* fileSystem.makeTempDirectoryScoped();
      const nested = path.join(content, 'reference', 'nested', 'gone.mdx');

      yield* fileSystem.makeDirectory(path.dirname(nested), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(nested, 'stale');

      const guide = path.join(content, '(guides)', 'x.mdx');
      const notes = path.join(content, 'reference-notes.mdx');

      yield* fileSystem.makeDirectory(path.dirname(guide), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(guide, 'guide');
      yield* fileSystem.writeFileString(notes, 'notes');

      yield* writeChangedPages(content, GENERATED, [
        { file: 'reference/a.mdx', text: 'a' },
        { file: 'glossary.mdx', text: 'glossary' },
      ]);
      const deep = path.join(content, 'reference', 'a', 'b', 'gone.mdx');

      yield* fileSystem.makeDirectory(path.dirname(deep), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(deep, 'stale');

      yield* writeChangedPages(content, GENERATED, [{ file: 'reference/b.mdx', text: 'b' }]);

      const nestedThere = yield* fileSystem.exists(nested);
      const aThere = yield* fileSystem.exists(path.join(content, 'reference', 'a.mdx'));
      const glossaryThere = yield* fileSystem.exists(path.join(content, 'glossary.mdx'));
      const bThere = yield* fileSystem.exists(path.join(content, 'reference', 'b.mdx'));

      const nestedFolderThere = yield* fileSystem.exists(path.dirname(nested));
      const referenceThere = yield* fileSystem.exists(path.join(content, 'reference'));
      const guideThere = yield* fileSystem.exists(guide);
      const notesThere = yield* fileSystem.exists(notes);

      const deepFolderThere = yield* fileSystem.exists(path.join(content, 'reference', 'a'));

      assert.isFalse(deepFolderThere);
      assert.isFalse(nestedFolderThere);
      assert.isTrue(referenceThere);
      assert.isTrue(guideThere);
      assert.isTrue(notesThere);
      assert.isFalse(nestedThere);
      assert.isFalse(aThere);
      assert.isFalse(glossaryThere);
      assert.isTrue(bThere);
    });
  });

  it.effect('removes a symbolic link of a generated folder that is no page, whatever it names, and leaves what it names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const content = yield* fileSystem.makeTempDirectoryScoped();
      const reference = path.join(content, 'reference');
      const guides = path.join(content, '(guides)');
      const guide = path.join(guides, 'x.mdx');

      yield* fileSystem.makeDirectory(guides);
      yield* fileSystem.makeDirectory(reference);
      yield* fileSystem.writeFileString(guide, 'guide');
      yield* fileSystem.symlink(guide, path.join(reference, 'linked.mdx'));
      yield* fileSystem.symlink(guides, path.join(reference, 'linked-folder'));
      yield* fileSystem.symlink(path.join(content, 'gone.mdx'), path.join(reference, 'dangling.mdx'));

      yield* writeChangedPages(content, GENERATED, [{ file: 'reference/b.mdx', text: 'b' }]);

      const left = yield* fileSystem.readDirectory(reference);
      const text = yield* fileSystem.readFileString(guide);

      assert.deepStrictEqual(left, ['b.mdx']);
      assert.strictEqual(text, 'guide');
    });
  });
});
