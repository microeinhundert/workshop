import { NodeFileSystem, NodeServices } from '@effect/platform-node';
import type { Config } from '@react-router/dev/config';
import { Array, Effect, FileSystem, String } from 'effect';

import { layOutForPages } from '#src/app/vite/pages-layout.ts';
import { prerenderPaths } from '#src/app/vite/prerender-paths.ts';
import { SITE_BASE } from '#src/shared/model/docs-site.ts';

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
 * The folder the build writes into.
 */
const BUILD_DIRECTORY = 'dist';

/**
 * A static site under the GitHub Pages base path: no server rendering at request time, every page and the search
 * index prerendered, then laid out in `dist/pages/` as Pages serves it.
 */
const CONFIG: Config = {
  appDirectory: 'src/app',
  basename: SITE_BASE,
  buildDirectory: BUILD_DIRECTORY,
  buildEnd: () => {
    return layOutForPages(BUILD_DIRECTORY, SITE_BASE).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);
  },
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
