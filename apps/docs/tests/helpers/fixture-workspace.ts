import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path, Struct } from 'effect';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { encodeProjectMetadata } from '#src/shared/model/project-metadata.ts';

/**
 * The base path the fixture deployment is served under.
 */
export const FIXTURE_BASE = '/fixture-base/';

/**
 * A project's docs app in a fixture workspace: what its build leaves behind, or less, and the release its pages
 * describe, where its project publishes a package.
 */
export interface FixtureApp {
  readonly description: string;
  readonly metadata: boolean;
  readonly pages: boolean;
  readonly project: string;
  readonly release?: CoveredRelease;
  readonly title: string;
}

/**
 * Writes the docs app of a fixture project: its manifest, and as far as its build got, its pages and metadata.
 */
export const writeApp = Effect.fn('writeApp')(function* (root: string, app: FixtureApp) {
  const folder = `projects/${app.project}/apps/docs`;

  const manifest: FileTree = {
    [`${folder}/package.json`]: '{}',
  };

  const pages: FileTree = app.pages
    ? {
        [`${folder}/dist/pages/index.html`]: `<html>${app.title}</html>`,
        [`${folder}/dist/pages/sitemap.xml`]: '<urlset/>',
      }
    : {};

  const metadata: FileTree = app.metadata
    ? {
        [`${folder}/dist/project.json`]: yield* encodeProjectMetadata(Struct.pick(app, ['description', 'project', 'release', 'title'])),
      }
    : {};

  yield* writeFiles(root, {
    ...manifest,
    ...pages,
    ...metadata,
  });
});

/**
 * A fixture workspace in a temporary folder, with the given docs apps, and a project that has no docs app; and a folder
 * for the deployment beside it.
 */
export const fixtureWorkspace = Effect.fn('fixtureWorkspace')(function* (apps: readonly FixtureApp[]) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const root = path.join(folder, 'workspace');

  yield* Effect.forEach(
    apps,
    (app) => {
      return writeApp(root, app);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
  yield* writeFiles(root, {
    'projects/without-docs/apps/site/package.json': '{}',
  });

  return {
    out: path.join(folder, 'deployment'),
    root,
  };
});

/**
 * A fully built docs app of a fixture project.
 */
export const builtApp = (project: string, title: string): FixtureApp => {
  return {
    description: `What ${title} is & does`,
    metadata: true,
    pages: true,
    project,
    title,
  };
};
