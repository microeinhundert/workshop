import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, Option, Path, PlatformError } from 'effect';

import { recordSourcesAtStart, sourceRecordPlugin, takeRecordedSources } from '#src/app/vite/source-record-plugin.ts';
import { changedSinceBuild } from '#src/shared/lib/source-hashes.ts';
import { SITE_SOURCES, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * A docs app in a folder of its own with one page: the folder of the app, the file of the page and the file its build
 * records its sources in.
 */
const appWithPage = Effect.fn('appWithPage')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fileSystem.makeTempDirectoryScoped();
  const page = path.join(directory, 'content', 'docs', 'index.mdx');

  yield* fileSystem.makeDirectory(path.dirname(page), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(page, '# As the build reads it');

  return {
    directory,
    page,
    record: path.join(directory, SOURCE_HASHES_FILE),
  };
});

/**
 * The first source of a docs app that differs from what the record holds, none when the record matches.
 */
const changedSource = Effect.fn('changedSource')(function* (directory: string, record: string) {
  const path = yield* Path.Path;

  return yield* changedSinceBuild(
    record,
    Array.map(SITE_SOURCES, (source) => {
      return path.join(directory, source);
    }),
  );
});

/**
 * A file system that reads no file: every read of a file's content fails, as on a file the build may not read.
 */
const unreadableFiles = Layer.effect(
  FileSystem.FileSystem,
  Effect.map(FileSystem.FileSystem, (fileSystem) => {
    return overridingFileSystem(fileSystem, {
      readFile: (file) => {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'PermissionDenied',
            method: 'readFile',
            module: 'FileSystem',
            pathOrDescriptor: file,
          }),
        );
      },
    });
  }),
);

layer(NodeServices.layer)("The record of a docs app's sources", (it) => {
  it.effect('holds the sources as they were when the build started, so a page edited while the build ran counts as changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, page, record } = yield* appWithPage();

      yield* recordSourcesAtStart(directory);
      yield* fileSystem.writeFileString(page, '# Edited while the build ran');
      yield* takeRecordedSources(directory, record);

      const changed = yield* changedSource(directory, record);

      assert.deepStrictEqual(changed, Option.some('content/docs/index.mdx'));
    });
  });

  it.effect('counts a build of unchanged sources as current', () => {
    return Effect.gen(function* () {
      const { directory, record } = yield* appWithPage();

      yield* recordSourcesAtStart(directory);
      yield* takeRecordedSources(directory, record);

      const changed = yield* changedSource(directory, record);

      assert.deepStrictEqual(changed, Option.none());
    });
  });

  it.effect('keeps what the first start of a build read when a later part of the same build starts after an edit', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, page, record } = yield* appWithPage();

      const { buildStart } = sourceRecordPlugin(directory);

      yield* Effect.promise(buildStart.handler);
      yield* fileSystem.writeFileString(page, '# Edited between the browser build and the server build');
      yield* Effect.promise(buildStart.handler);
      yield* takeRecordedSources(directory, record);

      const changed = yield* changedSource(directory, record);

      assert.deepStrictEqual(changed, Option.some('content/docs/index.mdx'));
    });
  });

  it.effect('is read anew by a build that follows one that broke off before its end, whose sources were others', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, page, record } = yield* appWithPage();
      const brokenOff = sourceRecordPlugin(directory);
      const following = sourceRecordPlugin(directory);

      yield* fileSystem.writeFileString(page, '# As the build that broke off read it');
      yield* Effect.promise(brokenOff.buildStart.handler);
      yield* fileSystem.writeFileString(page, '# As the build reads it');
      yield* Effect.promise(following.buildStart.handler);
      yield* takeRecordedSources(directory, record);
      yield* fileSystem.writeFileString(page, '# As the build that broke off read it');

      const changed = yield* changedSource(directory, record);

      assert.deepStrictEqual(changed, Option.some('content/docs/index.mdx'));
    });
  });

  it.effect('is read anew by the next build, once a build took it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, page, record } = yield* appWithPage();

      yield* recordSourcesAtStart(directory);
      yield* takeRecordedSources(directory, record);
      yield* fileSystem.writeFileString(page, '# Edited between two builds');
      yield* recordSourcesAtStart(directory);
      yield* takeRecordedSources(directory, record);

      const changed = yield* changedSource(directory, record);

      assert.deepStrictEqual(changed, Option.none());
    });
  });

  it.effect('fails a build that ends with no sources read at its start, and writes no record', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { directory, record } = yield* appWithPage();

      const failure = yield* Effect.flip(takeRecordedSources(directory, record));
      const written = yield* fileSystem.exists(record);

      assert.strictEqual(failure._tag, 'SourcesNotRecorded');
      assert.include(failure.message, directory);
      assert.include(failure.message, 'Another test run or build of this app');
      assert.isFalse(written);
    });
  });

  it.effect('is read by a plugin that runs in a build alone, ahead of the other plugins', () => {
    return Effect.gen(function* () {
      const { directory, record } = yield* appWithPage();
      const { apply, buildStart, sharedDuringBuild } = sourceRecordPlugin(directory);

      yield* Effect.promise(buildStart.handler);
      yield* takeRecordedSources(directory, record);

      const changed = yield* changedSource(directory, record);

      assert.strictEqual(apply, 'build');
      assert.isTrue(sharedDuringBuild);
      assert.strictEqual(buildStart.order, 'pre');
      assert.deepStrictEqual(changed, Option.none());
    });
  });

  it.layer(unreadableFiles)('when a file cannot be read', (unreadable) => {
    unreadable.effect('fails the start of the build, and leaves nothing for its end to take', () => {
      return Effect.gen(function* () {
        const { directory, record } = yield* appWithPage();

        const failure = yield* recordSourcesAtStart(directory).pipe(Effect.flip);
        const taken = yield* takeRecordedSources(directory, record).pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'PlatformError');
        assert.strictEqual(taken._tag, 'SourcesNotRecorded');
      });
    });
  });
});
