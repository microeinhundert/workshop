import { NodeFileSystem } from '@effect/platform-node';
import type { Config } from '@react-router/dev/config';
import { Array, Effect, FileSystem, String } from 'effect';

import { prerenderPaths } from '#src/app/vite/prerender-paths.ts';

/**
 * The MDX files of `content/docs/`, relative to that folder.
 */
const CONTENT_FILES = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const files = yield* fileSystem.readDirectory('content/docs', {
    recursive: true,
  });

  return Array.filter(files, String.endsWith('.mdx'));
});

/**
 * A static site: no server rendering at request time, every page and the search index prerendered into `dist/client/`.
 */
const CONFIG: Config = {
  appDirectory: 'src/app',
  buildDirectory: 'dist',
  prerender: ({ getStaticPaths }) => {
    return CONTENT_FILES.pipe(
      Effect.map((files) => {
        return [...prerenderPaths(getStaticPaths(), files)];
      }),
      Effect.provide(NodeFileSystem.layer),
      Effect.runPromise,
    );
  },
  ssr: false,
};

export default CONFIG;
