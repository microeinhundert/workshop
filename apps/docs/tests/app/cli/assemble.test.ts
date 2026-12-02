import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import { NoDocumentedProjects, ProjectMetadataMissing } from '#src/app/cli/assemble-failures.ts';
import { assemble, documentedProjects } from '#src/app/cli/assemble.ts';
import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import { encodeProjectMetadata } from '#src/shared/model/project-metadata.ts';

/**
 * The base path the fixture deployment is served under.
 */
const FIXTURE_BASE = '/fixture-base/';

/**
 * A project's docs app in a fixture workspace: what its build leaves behind, or less.
 */
interface FixtureApp {
  readonly description: string;
  readonly metadata: boolean;
  readonly pages: boolean;
  readonly project: string;
  readonly title: string;
}

/**
 * Writes a file below the fixture workspace, making its folder.
 */
const writeFixtureFile = Effect.fn('writeFixtureFile')(function* (root: string, file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(root, file);

  yield* fileSystem.makeDirectory(path.dirname(target), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(target, text);
});

/**
 * Writes the docs app of a fixture project: its manifest, and as far as its build got, its pages and metadata.
 */
const writeApp = Effect.fn('writeApp')(function* (root: string, app: FixtureApp) {
  const folder = `projects/${app.project}/apps/docs`;

  yield* writeFixtureFile(root, `${folder}/package.json`, '{}');

  if (app.pages) {
    yield* writeFixtureFile(root, `${folder}/dist/pages/index.html`, `<html>${app.title}</html>`);
    yield* writeFixtureFile(root, `${folder}/dist/pages/sitemap.xml`, '<urlset/>');
  }

  if (app.metadata) {
    const text = yield* encodeProjectMetadata({
      description: app.description,
      project: app.project,
      title: app.title,
    });

    yield* writeFixtureFile(root, `${folder}/dist/project.json`, text);
  }
});

/**
 * A fixture workspace in a temporary folder, with the given docs apps, and a project that has no docs app; and a folder
 * for the deployment beside it.
 */
const fixtureWorkspace = Effect.fn('fixtureWorkspace')(function* (apps: readonly FixtureApp[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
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
  yield* writeFixtureFile(root, 'projects/without-docs/apps/site/package.json', '{}');

  return {
    out: path.join(folder, 'deployment'),
    root,
  };
});

/**
 * A fully built docs app of a fixture project.
 */
const builtApp = (project: string, title: string): FixtureApp => {
  return {
    description: `What ${title} is & does`,
    metadata: true,
    pages: true,
    project,
    title,
  };
};

layer(NodeServices.layer)('The docs assembler', (it) => {
  it.effect('finds the projects with built docs by folder and skips a project without a docs app or without built pages', () => {
    return Effect.gen(function* () {
      const { root } = yield* fixtureWorkspace([
        builtApp('alpha', 'Alpha'),
        builtApp('beta', 'Beta'),
        {
          ...builtApp('unbuilt', 'Unbuilt'),
          metadata: false,
          pages: false,
        },
      ]);

      const projects = yield* documentedProjects(root);

      assert.deepStrictEqual(
        Array.map(projects, (project) => {
          return project.metadata.project;
        }),
        ['alpha', 'beta'],
      );
    });
  });

  it.effect('serves each project below its own folder, with the page that lists them, the index for agents, a sitemap index and the page for a missing path', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha'), builtApp('beta', 'Beta')]);

      const assembled = yield* assemble(root, out, FIXTURE_BASE);
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));
      const llms = yield* fileSystem.readFileString(path.join(out, 'llms.txt'));
      const sitemap = yield* fileSystem.readFileString(path.join(out, 'sitemap.xml'));
      const notFound = yield* fileSystem.readFileString(path.join(out, '404.html'));
      const alpha = yield* fileSystem.readFileString(path.join(out, 'alpha', 'index.html'));
      const betaSitemap = yield* fileSystem.readFileString(path.join(out, 'beta', 'sitemap.xml'));

      assert.deepStrictEqual(assembled, ['alpha', 'beta']);
      assert.strictEqual(alpha, '<html>Alpha</html>');
      assert.strictEqual(betaSitemap, '<urlset/>');
      assert.include(landing, '<a href="/fixture-base/alpha/">Alpha</a>');
      assert.include(landing, '<a href="/fixture-base/beta/">Beta</a>');
      assert.include(landing, 'What Alpha is &amp; does');
      assert.include(landing, '<title>Documentation</title>');
      assert.include(llms, `- [Beta](${PAGES_ORIGIN}/fixture-base/beta/llms.txt): What Beta is & does`);
      assert.include(sitemap, `<sitemap><loc>${PAGES_ORIGIN}/fixture-base/alpha/sitemap.xml</loc></sitemap>`);
      assert.include(sitemap, `<sitemap><loc>${PAGES_ORIGIN}/fixture-base/beta/sitemap.xml</loc></sitemap>`);
      assert.include(notFound, '<a href="/fixture-base/">');
    });
  });

  it.effect('lists a second project without any change to the shell, and drops a folder an earlier assembly left', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeFixtureFile(out, 'stale/index.html', 'stale');
      yield* assemble(root, out, FIXTURE_BASE);
      yield* writeApp(root, builtApp('gamma', 'Gamma'));

      const assembled = yield* assemble(root, out, FIXTURE_BASE);

      assert.deepStrictEqual(assembled, ['alpha', 'gamma']);
      const gamma = yield* fileSystem.exists(path.join(out, 'gamma', 'index.html'));
      const stale = yield* fileSystem.exists(path.join(out, 'stale'));

      assert.isTrue(gamma);
      assert.isFalse(stale);
    });
  });

  it.effect('fails when no project has built docs, naming what builds them', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* fixtureWorkspace([
        {
          ...builtApp('unbuilt', 'Unbuilt'),
          pages: false,
        },
      ]);

      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, NoDocumentedProjects);
      assert.include(failure.message, 'npx turbo run build');
    });
  });

  it.effect('fails for built pages with no metadata beside them, naming the file', () => {
    return Effect.gen(function* () {
      const { out, root } = yield* fixtureWorkspace([
        {
          ...builtApp('half', 'Half'),
          metadata: false,
        },
      ]);

      const failure = yield* Effect.flip(assemble(root, out, FIXTURE_BASE));

      assert.instanceOf(failure, ProjectMetadataMissing);
      assert.include(failure.message, 'project.json');
    });
  });
});
