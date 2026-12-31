import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { docsBasePath } from '#src/app/vite/site-location.ts';
import { recordSourcesAtStart, takeRecordedSources } from '#src/app/vite/source-record-plugin.ts';
import { BASE_PATH_FILE, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * The docs app of the project `atlas`, below the repository's root.
 */
export const APP = 'projects/atlas/apps/docs';

/**
 * A repository with the docs app of the project `atlas`, built: its page, its example, its page generator, which writes
 * nothing, its own source and one of the docs shell, the built site, and the records of the sources and
 * of the base path a build writes beside it. Its `build` script leaves the file `rebuilt.txt` in the app.
 */
export const builtRepository = Effect.fn('builtRepository')(function* () {
  const path = yield* Path.Path;
  const basePath = yield* docsBasePath;

  const root = yield* temporaryDirectory({
    [`${APP}/content/page.mdx`]: '# Page',
    [`${APP}/dist/${BASE_PATH_FILE}`]: basePath,
    [`${APP}/dist/pages/index.html`]: '<html/>',
    [`${APP}/examples/config.ts`]: 'export {};',
    [`${APP}/package.json`]: {
      name: 'atlas-docs',
      scripts: {
        build: 'echo built > rebuilt.txt',
      },
    },
    [`${APP}/src/app/contribution.ts`]: 'export {};',
    [`${APP}/src/app/generate-pages.ts`]: 'export {};',
    'apps/docs/src/app/app.css': 'body {}',
  });

  const app = path.join(root, APP);

  yield* recordSourcesAtStart(app);
  yield* takeRecordedSources(app, path.join(app, 'dist', SOURCE_HASHES_FILE));

  return {
    app,
    root,
  };
});
