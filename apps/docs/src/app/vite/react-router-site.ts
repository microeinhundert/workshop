import { NodeServices } from '@effect/platform-node';
import type { Config } from '@react-router/dev/config';
import { Array, Effect, Fiber, FileSystem, Path, type PlatformError, String } from 'effect';

import { removeLeakedTypings } from '#src/app/vite/leaked-typings.ts';
import { layOutForPages } from '#src/app/vite/pages-layout.ts';
import { prerenderPaths } from '#src/app/vite/prerender-paths.ts';
import { environmentBasePath, siteLocation } from '#src/app/vite/site-location.ts';
import { siteHashes, writeSourceHashes } from '#src/shared/lib/source-hashes.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';
import { encodeProjectMetadata, PROJECT_METADATA_FILE } from '#src/shared/model/project-metadata.ts';
import { SITE_SOURCES, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * What a project's `react-router.config.ts` gives the shell: its docs app's folder, which holds `content/docs/` and
 * receives `dist/`, and its profile.
 */
export interface DocsRouterOptions {
  /**
   * The base path of the deployment; the value of the environment when omitted.
   */
  readonly basePath?: string;
  /**
   * The folder of the project's docs app, which holds `content/docs/` and receives `dist/`.
   */
  readonly directory: string;
  /**
   * What the landing page of the documented projects lists the project by.
   */
  readonly profile: DocsProfile;
}

/**
 * The folder of the shell's app, which React Router reads the root layout and the route table from: the folder of this
 * module's own folder.
 */
const APP_DIRECTORY = Effect.gen(function* () {
  const path = yield* Path.Path;

  return path.join(import.meta.dirname, '..');
}).pipe(Effect.provide(NodeServices.layer), Effect.runSync);

/**
 * The MDX files of a docs app's `content/docs/`, relative to that folder.
 */
const contentFiles = Effect.fn('contentFiles')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(path.join(directory, 'content', 'docs'), {
    recursive: true,
  });

  return Array.filter(files, String.endsWith('.mdx'));
});

/**
 * Writes what the landing page of the documented projects lists the project by, beside the folder of the pages.
 */
const writeProjectMetadata = Effect.fn('writeProjectMetadata')(function* (buildDirectory: string, project: string, profile: DocsProfile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* encodeProjectMetadata({
    description: profile.description,
    project,
    title: profile.title,
  });

  yield* fileSystem.writeFileString(path.join(buildDirectory, PROJECT_METADATA_FILE), `${text}\n`);
});

/**
 * What a build of the app is made from, as it is at the call: the hashes of the app's page and example files.
 */
const readSources = (directory: string) => {
  return siteHashes(
    Array.map(SITE_SOURCES, (source) => {
      return `${directory}/${source}`;
    }),
  );
};

/**
 * Records what the build was made from, beside the folder of the pages, once the read of it is done.
 */
const recordSources = Effect.fn('recordSources')(function* (buildDirectory: string, sources: DocsBuild['sources']) {
  const hashes = yield* Fiber.join(sources);

  yield* writeSourceHashes(`${buildDirectory}/${SOURCE_HASHES_FILE}`, hashes);
});

/**
 * A build of a docs app, from the moment React Router loads its configuration.
 */
export interface DocsBuild {
  /**
   * The step that ends the build, which React Router runs once every page is prerendered.
   */
  readonly end: () => Promise<void>;
  /**
   * The read of what the build is made from, the hashes of the app's page and example files, running since the build
   * began.
   */
  readonly sources: Fiber.Fiber<string, PlatformError.PlatformError>;
}

/**
 * Begins a docs app's build, when React Router loads the configuration: the read of the sources starts at this call,
 * while the build still resolves its configuration and plugins and has read no page. The step that ends the build lays
 * the browser build out in `dist/pages/` as Pages serves it, removes the typings React Router left in the project's
 * sources and writes the project's metadata and the record of those sources beside the pages. Read at the end instead,
 * a page edited while the build ran would be recorded as built, though the site holds its older text. A read that
 * failed fails the step.
 */
export const docsBuild = ({ basePath, directory, profile }: Required<DocsRouterOptions>): DocsBuild => {
  const location = siteLocation(directory, basePath);
  const buildDirectory = `${directory}/dist`;
  const sources = readSources(directory).pipe(Effect.provide(NodeServices.layer), Effect.runFork);

  return {
    end: () => {
      return layOutForPages(buildDirectory, location.base).pipe(
        Effect.andThen(removeLeakedTypings(directory, APP_DIRECTORY)),
        Effect.andThen(writeProjectMetadata(buildDirectory, location.project, profile)),
        Effect.andThen(recordSources(buildDirectory, sources)),
        Effect.provide(NodeServices.layer),
        Effect.runPromise,
      );
    },
    sources,
  };
};

/**
 * A static sub-site under the project's path below the deployment's base: no server rendering at request time, every
 * page and the search index prerendered, then laid out in `dist/pages/` as Pages serves it, with the project's metadata
 * beside it. The app (root layout, routes, pages) is the shell's, whose folder `appDirectory` names.
 */
export const docsRouterConfig = ({ basePath = environmentBasePath(), directory, profile }: DocsRouterOptions): Config => {
  const location = siteLocation(directory, basePath);
  const buildDirectory = `${directory}/dist`;

  return {
    appDirectory: APP_DIRECTORY,
    basename: location.base,
    buildDirectory,
    buildEnd: docsBuild({
      basePath,
      directory,
      profile,
    }).end,
    prerender: ({ getStaticPaths }) => {
      return contentFiles(directory).pipe(
        Effect.map((files) => {
          return [...prerenderPaths(getStaticPaths(), files)];
        }),
        Effect.provide(NodeServices.layer),
        Effect.runPromise,
      );
    },
    ssr: false,
  };
};
