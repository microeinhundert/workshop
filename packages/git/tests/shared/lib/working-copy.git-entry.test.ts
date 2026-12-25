import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, PlatformError } from 'effect';

import { isUnderGitEntry } from '#src/shared/lib/working-copy.ts';
import { git } from '#tests/helpers/hermetic-git.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';

/**
 * A folder two levels below a temporary one, under which no `.git` entry lies unless a case makes one.
 */
const nestedFolder = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const top = yield* temporaryDirectory();
  const folder = path.join(top, 'site', 'src');

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  return {
    folder,
    top,
  };
});

layer(NodeServices.layer)('isUnderGitEntry', (it) => {
  it.effect('is false where neither the folder nor one above it holds a `.git` entry', () => {
    return Effect.gen(function* () {
      const { folder } = yield* nestedFolder();

      const under = yield* isUnderGitEntry(folder);

      assert.isFalse(under);
    });
  });

  it.effect('is true below a repository', () => {
    return Effect.gen(function* () {
      const { folder, top } = yield* nestedFolder();

      yield* git(top, ['init', '--quiet']);

      const under = yield* isUnderGitEntry(folder);

      assert.isTrue(under);
    });
  });

  it.effect('is true where the folder itself holds a `.git` file, whatever it names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder } = yield* nestedFolder();

      yield* fileSystem.writeFileString(path.join(folder, '.git'), 'gitdir: missing\n');

      const under = yield* isUnderGitEntry(folder);

      assert.isTrue(under);
    });
  });

  it.effect('is true for a `.git` link that names nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder, top } = yield* nestedFolder();

      yield* fileSystem.symlink(path.join(top, 'missing'), path.join(top, '.git'));

      const under = yield* isUnderGitEntry(folder);

      assert.isTrue(under);
    });
  });

  it.effect('looks above the real path of a folder reached through a link', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder, top } = yield* nestedFolder();
      const elsewhere = yield* temporaryDirectory();
      const link = path.join(elsewhere, 'link');

      yield* git(top, ['init', '--quiet']);
      yield* fileSystem.symlink(folder, link);

      const under = yield* isUnderGitEntry(link);

      assert.isTrue(under);
    });
  });

  it.effect('fails for a folder that does not exist', () => {
    return Effect.gen(function* () {
      const { folder } = yield* nestedFolder();

      const failure = yield* Effect.flip(isUnderGitEntry(`${folder}/missing`));

      assert.strictEqual(failure.reason._tag, 'NotFound');
    });
  });

  it.effect('fails for a file, below which it cannot look for an entry, rather than answering that there is none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { folder } = yield* nestedFolder();
      const file = path.join(folder, 'page.ts');

      yield* fileSystem.writeFileString(file, 'export {};\n');

      const failure = yield* Effect.flip(isUnderGitEntry(file));

      assert.strictEqual(failure.reason._tag, 'BadResource');
    });
  });

  it.effect('fails where it may not look for the entry, rather than answering that there is none', () => {
    return Effect.gen(function* () {
      const forbidden = FileSystem.makeNoop({
        lstat: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'lstat',
              module: 'FileSystem',
            }),
          );
        },
        realPath: Effect.succeed,
      });

      const failure = yield* isUnderGitEntry('/site').pipe(Effect.provideService(FileSystem.FileSystem, forbidden), Effect.flip);

      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
      assert.strictEqual(failure.reason.method, 'lstat');
    });
  });
});
