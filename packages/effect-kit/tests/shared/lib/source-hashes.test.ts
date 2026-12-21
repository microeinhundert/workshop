import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { changedSource, hashSources } from '#src/shared/lib/source-hashes.ts';

/**
 * Whether a path runs through a `node_modules` folder.
 */
const isDependencyPath = (path: string) => {
  return pipe(path, String.split('/'), Array.contains('node_modules'));
};

/**
 * The platform file system, except that anything below a `node_modules` folder dies when read: a listing that descends
 * into one, and a listing, a stat or an lstat of a path inside one.
 */
const withoutDependencyReads = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const guarded: FileSystem.FileSystem = {
    ...fileSystem,
    lstat: (file) => {
      if (isDependencyPath(file)) {
        return Effect.die(`${file} was read, below a node_modules folder`);
      }

      return fileSystem.lstat(file);
    },
    readDirectory: (folder, options) => {
      if (isDependencyPath(folder)) {
        return Effect.die(`${folder} was listed, below a node_modules folder`);
      }

      return fileSystem.readDirectory(folder, options).pipe(
        Effect.tap((entries) => {
          if (Array.some(entries, String.includes('node_modules/'))) {
            return Effect.die(`${folder} was listed down into a node_modules folder`);
          }

          return Effect.void;
        }),
      );
    },
    readDirectoryEntries: (folder) => {
      if (isDependencyPath(folder)) {
        return Effect.die(`${folder} was listed, below a node_modules folder`);
      }

      return fileSystem.readDirectoryEntries(folder);
    },
    stat: (file) => {
      if (isDependencyPath(file)) {
        return Effect.die(`${file} was read, below a node_modules folder`);
      }

      return fileSystem.stat(file);
    },
  };

  return guarded;
});

/**
 * The file system whose listing cannot tell what an entry is, as some file systems answer: every entry is `Unknown`.
 * The kit's `listingUnknown` of `@microeinhundert/test-kit` is out of this `config` package's reach; built as it is:
 * `glob`, the one derived method that reads the listing, is built again by `FileSystem.make` over the changed listing,
 * and the wrapped system's other methods are kept, where `FileSystem.make` alone would discard an override of one.
 */
const listingUnknown = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  /**
   * The wrapped system's listing, every entry typed `Unknown`.
   */
  const readDirectoryEntries: FileSystem.FileSystem['readDirectoryEntries'] = (folder) => {
    return fileSystem.readDirectoryEntries(folder).pipe(
      Effect.map(
        Array.map(({ name }): FileSystem.DirectoryEntry => {
          return {
            name,
            type: 'Unknown',
          };
        }),
      ),
    );
  };

  return FileSystem.FileSystem.of({
    ...fileSystem,
    glob: FileSystem.make({
      ...fileSystem,
      readDirectoryEntries,
    }).glob,
    readDirectoryEntries,
  });
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('the sources a build records', (it) => {
  it('names the first file, in path order, whose hash differs or that only one side lists, and none when they agree', () => {
    const built = 'aaa  content/a.mdx\nbbb  content/b.mdx\n';

    assert.deepStrictEqual(changedSource(built, built), Option.none());
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nccc  content/b.mdx\n'), Option.some('content/b.mdx'));
    assert.deepStrictEqual(changedSource(built, 'aaa  content/a.mdx\nbbb  content/b.mdx\nddd  content/c.mdx\n'), Option.some('content/c.mdx'));
    assert.deepStrictEqual(changedSource(built, 'bbb  content/b.mdx\n'), Option.some('content/a.mdx'));
  });

  it('keeps spaces in the first changed path when several files differ', () => {
    assert.deepStrictEqual(changedSource('aaa  content/a  z.mdx\n', 'bbb  content/b.mdx\n'), Option.some('content/a  z.mdx'));
  });

  it.effect('hashes the content of the files below each folder by its path, so a file written again with the same text hashes alike', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const page = path.join(app, 'content', 'docs', 'page.mdx');

      const inputs = [
        {
          root: app,
          source: 'one.ts',
        },
        {
          root: app,
          source: 'content',
        },
      ];

      yield* fileSystem.makeDirectory(path.dirname(page), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(page, '# Page');
      yield* fileSystem.writeFileString(path.join(app, 'one.ts'), 'export {};');

      const first = yield* hashSources(inputs);

      yield* fileSystem.utimes(page, 5000, 5000);

      const again = yield* hashSources(inputs);

      yield* fileSystem.writeFileString(page, '# Page, edited');

      const edited = yield* hashSources(inputs);

      assert.strictEqual(again, first);
      assert.match(first, /^[0-9a-f]{64} {2}content\/docs\/page\.mdx\n[0-9a-f]{64} {2}one\.ts\n$/u);
      assert.deepStrictEqual(changedSource(first, edited), Option.some('content/docs/page.mdx'));
    });
  });

  it.effect('leaves the files of a node_modules folder below a source out, where a tool keeps its cache', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const cached = path.join(app, 'src', 'node_modules', '.cache', 'tool', 'compiled');

      yield* fileSystem.makeDirectory(path.dirname(cached), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(app, 'src', 'one.ts'), 'export {};');
      yield* fileSystem.writeFileString(cached, 'compiled');

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]);

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/one\.ts\n$/u);
    });
  });

  it.effect('never reads below a node_modules folder, where a tool may write while the sources are hashed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const cached = path.join(app, 'src', 'node_modules', '.cache', 'tool', 'compiled');

      yield* fileSystem.makeDirectory(path.dirname(cached), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(app, 'src', 'one.ts'), 'export {};');
      yield* fileSystem.writeFileString(cached, 'compiled');

      const guarded = yield* withoutDependencyReads;

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]).pipe(Effect.provideService(FileSystem.FileSystem, guarded));

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/one\.ts\n$/u);
    });
  });

  it.effect('leaves out the symbolic links below a source, whatever they name: a file, a folder, an ancestor and nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const src = path.join(app, 'src');

      yield* fileSystem.makeDirectory(path.join(src, 'nested'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(src, 'one.ts'), 'export {};');
      yield* fileSystem.writeFileString(path.join(src, 'nested', 'two.ts'), 'export {};');
      yield* fileSystem.symlink(path.join(src, 'one.ts'), path.join(src, 'linked-file.ts'));
      yield* fileSystem.symlink(path.join(src, 'nested'), path.join(src, 'linked-folder'));
      yield* fileSystem.symlink(app, path.join(src, 'nested', 'above'));
      yield* fileSystem.symlink(path.join(src, 'missing.ts'), path.join(src, 'dangling.ts'));

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]);

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/nested\/two\.ts\n[0-9a-f]{64} {2}src\/one\.ts\n$/u);
    });
  });

  it.effect('learns the own type of an entry the listing reports as Unknown: files hash, folders are walked, links count as neither', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();
      const src = path.join(app, 'src');

      yield* fileSystem.makeDirectory(path.join(src, 'nested'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(src, 'one.ts'), 'export {};');
      yield* fileSystem.writeFileString(path.join(src, 'nested', 'two.ts'), 'export {};');
      yield* fileSystem.symlink(path.join(src, 'one.ts'), path.join(src, 'linked-file.ts'));
      yield* fileSystem.symlink(path.join(src, 'nested'), path.join(src, 'linked-folder'));
      yield* fileSystem.symlink(path.join(src, 'missing.ts'), path.join(src, 'dangling.ts'));

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]).pipe(Effect.provideService(FileSystem.FileSystem, listingUnknown(fileSystem)));

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/nested\/two\.ts\n[0-9a-f]{64} {2}src\/one\.ts\n$/u);
    });
  });

  it.effect('follows a source that is itself a symbolic link, and fails on one that names nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.makeDirectory(path.join(app, 'shared'));
      yield* fileSystem.writeFileString(path.join(app, 'shared', 'one.ts'), 'export {};');
      yield* fileSystem.symlink(path.join(app, 'shared'), path.join(app, 'src'));
      yield* fileSystem.symlink(path.join(app, 'missing'), path.join(app, 'gone'));

      const hashes = yield* hashSources([
        {
          root: app,
          source: 'src',
        },
      ]);

      const failure = yield* Effect.flip(
        hashSources([
          {
            root: app,
            source: 'gone',
          },
        ]),
      );

      assert.match(hashes, /^[0-9a-f]{64} {2}src\/one\.ts\n$/u);
      assert.strictEqual(failure._tag, 'PlatformError');
    });
  });
});
