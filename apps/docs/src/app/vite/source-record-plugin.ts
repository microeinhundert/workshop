import { NodeServices } from '@effect/platform-node';
import { Array, Effect, FileSystem, Path } from 'effect';
import type { Plugin } from 'vite-plus';

import { SourcesNotRecorded } from '#src/app/vite/source-record-failures.ts';
import { siteHashes, writeSourceHashes } from '#src/shared/lib/source-hashes.ts';
import { SITE_SOURCES, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * The folder of a docs app that React Router writes its typings to and git ignores, where a running build keeps what
 * its start read until its end takes it.
 */
const WORK_FOLDER = '.react-router';

/**
 * The file a running build of the docs app keeps the hashes of its sources in, from its start to its end. Vite loads
 * its configuration and React Router its own in separate module graphs, so the plugin that starts the build and the
 * step that ends it share a file and no value.
 */
const startedRecord = Effect.fnUntraced(function* (directory: string) {
  const path = yield* Path.Path;

  return path.join(directory, WORK_FOLDER, SOURCE_HASHES_FILE);
});

/**
 * Reads what a build of the docs app is about to be made from, the hashes of its page and example files, and keeps it
 * for the build's end. A build starts more than once (the browser build, then the server build): only the first start
 * reads, since a later one would record a page edited in between as built, though the browser build holds its older
 * text. A start left behind by a build that broke off is older than the next build's sources, which at worst counts
 * that build as changed and builds again.
 */
export const recordSourcesAtStart = Effect.fn('recordSourcesAtStart')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const started = yield* startedRecord(directory);

  if (yield* fileSystem.exists(started)) {
    return;
  }

  const hashes = yield* siteHashes(
    Array.map(SITE_SOURCES, (source) => {
      return path.join(directory, source);
    }),
  );

  yield* fileSystem.makeDirectory(path.dirname(started), {
    recursive: true,
  });
  yield* writeSourceHashes(started, hashes);
});

/**
 * Ends a build's read of its sources: moves what its start read into the record file beside the built pages, so the
 * next build reads anew. It fails, writing no record, when the build's start read nothing.
 */
export const takeRecordedSources = Effect.fn('takeRecordedSources')(function* (directory: string, recordFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const started = yield* startedRecord(directory);

  if (!(yield* fileSystem.exists(started))) {
    return yield* SourcesNotRecorded.make({
      message: `The build of ${directory} ended without the hashes of its sources, which the plugin of the docs shell reads when a build starts (${started}): build the app with the Vite configuration of docsSiteConfig.`,
    });
  }

  yield* fileSystem.rename(started, recordFile);
});

/**
 * The plugin that reads a docs app's sources, with the parts a caller reads typed as written.
 */
interface SourceRecordPlugin extends Plugin {
  /**
   * A dev server leaves the plugin out.
   */
  readonly apply: 'build';
  /**
   * The read of the sources, which runs ahead of the other plugins' `buildStart`.
   */
  readonly buildStart: {
    readonly handler: () => Promise<void>;
    readonly order: 'pre';
  };
}

/**
 * The Vite plugin that reads a docs app's sources when a build starts. Its `buildStart` runs ahead of the other
 * plugins' and the bundler awaits it before it starts the next plugin or reads a module, so the hashes are those of the
 * files as the build then reads them, or older: a page edited after the read is recorded with its older hash and counts
 * as changed. A read that fails, fails the build before it bundles anything. Vite calls the hook outside any
 * application runtime, so it starts its own effect and hands Vite the promise it awaits; a dev server never runs it.
 */
export const sourceRecordPlugin = (directory: string): SourceRecordPlugin => {
  return {
    apply: 'build',
    buildStart: {
      handler: () => {
        return recordSourcesAtStart(directory).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);
      },
      order: 'pre',
    },
    name: 'source-record',
  };
};
