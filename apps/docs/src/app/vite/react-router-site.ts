import { NodeServices } from '@effect/platform-node';
import { storyIds } from '@microeinhundert/storybook/stories';
import type { Config } from '@react-router/dev/config';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';

import { coveredRelease } from '#src/app/vite/covered-release.ts';
import { checkEmbeddedStories } from '#src/app/vite/embedded-stories.ts';
import { removeLeakedTypings } from '#src/app/vite/leaked-typings.ts';
import { layOutForPages } from '#src/app/vite/pages-layout.ts';
import { prerenderPaths } from '#src/app/vite/prerender-paths.ts';
import { environmentBasePath, repositoryRootOf, siteLocation } from '#src/app/vite/site-location.ts';
import { takeRecordedSources } from '#src/app/vite/source-record-plugin.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { encodeProjectMetadata, PROJECT_METADATA_FILE, type ProjectMetadata } from '#src/shared/model/project-metadata.ts';
import { BASE_PATH_FILE, SOURCE_HASHES_FILE } from '#src/shared/model/site-sources.ts';

/**
 * What a project's `react-router.config.ts` gives the shell: its docs app's
 * folder, which holds `content/docs/` and receives `dist/`, and its profile.
 */
interface DocsRouterOptions {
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
 * The folder of the shell's app, which React Router reads the root layout
 * and the route table from: the folder of this module's own folder.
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
 * What the landing page of the documented projects lists a project
 * by, with the release its docs cover where they cover one.
 */
const metadataOf = (project: string, profile: DocsProfile, covered: Option.Option<CoveredRelease>): ProjectMetadata => {
  const metadata: ProjectMetadata = {
    description: profile.description,
    project,
    title: profile.title,
  };

  if (Option.isNone(covered)) {
    return metadata;
  }

  return {
    ...metadata,
    release: covered.value,
  };
};

/**
 * Writes what the landing page of the documented projects lists the project by, beside the folder of the pages: with
 * the release the docs cover, read from the checkout of the app at `directory`.
 */
const writeProjectMetadata = Effect.fn('writeProjectMetadata')(function* (directory: string, project: string, profile: DocsProfile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const covered = yield* coveredRelease(repositoryRootOf(directory), profile);
  const text = yield* encodeProjectMetadata(metadataOf(project, profile, covered));

  yield* fileSystem.writeFileString(path.join(directory, 'dist', PROJECT_METADATA_FILE), `${text}\n`);
});

/**
 * Records the base path the pages of a build are for, beside the record of their sources.
 */
const recordBasePath = Effect.fn('recordBasePath')(function* (buildDirectory: string, basePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.writeFileString(path.join(buildDirectory, BASE_PATH_FILE), basePath);
});

/**
 * The step that ends a docs app's build, which React Router runs once every page is prerendered. It first
 * asks whether the stories the pages show exist (`checkEmbeddedStories`), then writes the records of the
 * sources, from what the build's start read (`sourceRecordPlugin`), and of the base path beside the
 * pages, so a build that shows a story there is not, or that read no sources, fails before anything is
 * laid out; then it lays the browser build out in `dist/pages/` as Pages serves it, removes the typings
 * React Router left in the project's sources and writes the project's metadata. Nothing runs when this is
 * called, which React Router does on every load of the configuration, a dev server's included.
 */
export const docsBuildEnd = ({ basePath, directory, profile }: Required<DocsRouterOptions>): (() => Promise<void>) => {
  const location = siteLocation(directory, basePath);
  const buildDirectory = `${directory}/dist`;

  return () => {
    return checkEmbeddedStories(`${buildDirectory}/client`, storyIds).pipe(
      Effect.andThen(takeRecordedSources(directory, `${buildDirectory}/${SOURCE_HASHES_FILE}`)),
      Effect.andThen(recordBasePath(buildDirectory, basePath)),
      Effect.andThen(layOutForPages(buildDirectory, location.base)),
      Effect.andThen(removeLeakedTypings(directory, APP_DIRECTORY)),
      Effect.andThen(writeProjectMetadata(directory, location.project, profile)),
      Effect.provide(NodeServices.layer),
      Effect.runPromise,
    );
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
    buildEnd: docsBuildEnd({
      basePath,
      directory,
      profile,
    }),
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
