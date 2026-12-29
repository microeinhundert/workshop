import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, FileSystem, Path, Predicate } from 'effect';

import { NoDocumentedProjects, ProjectMetadataMissing } from '#src/app/cli/assemble-failures.ts';
import { assemble, assembleDeployment, documentedProjects } from '#src/app/cli/assemble.ts';
import { PAGES_ORIGIN } from '#src/app/vite/site-location.ts';
import { decodeDeployedReleases, versionLabel } from '#src/shared/model/covered-release.ts';
import { builtApp, FIXTURE_BASE, fixtureWorkspace, writeApp } from '#tests/helpers/fixture-workspace.ts';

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

  it.effect('serves each project below its own folder, with the page that lists them, the index for agents and the page for a missing path', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha'), builtApp('beta', 'Beta')]);

      const assembled = yield* assemble(root, out, FIXTURE_BASE);
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));
      const llms = yield* fileSystem.readFileString(path.join(out, 'llms.txt'));
      const notFound = yield* fileSystem.readFileString(path.join(out, '404.html'));
      const alpha = yield* fileSystem.readFileString(path.join(out, 'alpha', 'index.html'));

      assert.deepStrictEqual(assembled, ['alpha', 'beta']);
      assert.include(alpha, '<title>Alpha</title>');
      assert.include(landing, '<a href="/fixture-base/alpha/">Alpha</a>');
      assert.include(landing, '<a href="/fixture-base/beta/">Beta</a>');
      assert.include(landing, 'What Alpha is &amp; does');
      assert.include(landing, '<a href="/fixture-base/llms.txt">');
      assert.include(landing, '<title>Documentation</title>');
      assert.include(llms, `- [Beta](${PAGES_ORIGIN}/fixture-base/beta/llms.txt): What Beta is & does`);
      assert.include(notFound, 'href="/fixture-base/"');
    });
  });

  it.effect('shows the release each sub-site describes on the first page and in the list at the root, and says so where a project has none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const { out, root } = yield* fixtureWorkspace([
        {
          ...builtApp('alpha', 'Alpha'),
          release: {
            package: '@acme/alpha',
            version: '1.4.0',
          },
        },
        builtApp('beta', 'Beta'),
      ]);

      yield* assemble(root, out, FIXTURE_BASE);

      const text = yield* fileSystem.readFileString(path.join(out, 'releases.json'));
      const releases = yield* decodeDeployedReleases(text);
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));

      assert.deepStrictEqual(releases, [
        {
          package: '@acme/alpha',
          project: 'alpha',
          version: '1.4.0',
        },
      ]);
      assert.match(landing, /Alpha<\/a><\/h3>\s*<p class="version">v1\.4\.0<\/p>/u);
      assert.match(landing, /Beta<\/a><\/h3>\s*<p class="version">No npm release<\/p>/u);
    });
  });

  it.effect('words the version of a package before its first release on the first page as the docs pages do', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const release = {
        package: '@acme/alpha',
        version: '0.0.0',
      };

      const { out, root } = yield* fixtureWorkspace([
        {
          ...builtApp('alpha', 'Alpha'),
          release,
        },
      ]);

      yield* assemble(root, out, FIXTURE_BASE);

      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));

      assert.include(landing, `<p class="version">${versionLabel(release)}</p>`);
    });
  });

  it.effect('reads the base path the deployment is served under from the configuration, and gives it a slash at each end', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      const assembled = yield* assembleDeployment(root, out).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            DOCS_BASE_PATH: 'fixture-base',
          }),
        ),
      );

      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));

      assert.deepStrictEqual(assembled, ['alpha']);
      assert.include(landing, '<a href="/fixture-base/alpha/">Alpha</a>');
    });
  });

  it.effect('copies the typeface the root pages set their text in, with its license, below the deployment', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* assemble(root, out, FIXTURE_BASE);
      const landing = yield* fileSystem.readFileString(path.join(out, 'index.html'));
      const notFound = yield* fileSystem.readFileString(path.join(out, '404.html'));
      const fonts = yield* fileSystem.readDirectory(path.join(out, 'fonts'));

      assert.sameMembers([...fonts], ['OFL.txt', 'schibsted-grotesk-latin-ext.woff2', 'schibsted-grotesk-latin.woff2', 'typeface.css']);
      assert.include(landing, "url('/fixture-base/fonts/schibsted-grotesk-latin.woff2')");
      assert.include(notFound, "url('/fixture-base/fonts/schibsted-grotesk-latin.woff2')");
    });
  });

  it.effect('lists a second project without any change to the shell, and drops a folder an earlier assembly left', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { out, root } = yield* fixtureWorkspace([builtApp('alpha', 'Alpha')]);

      yield* writeFiles(out, {
        'stale/index.html': 'stale',
      });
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
      assert.isTrue(Predicate.isTagged(failure.cause, 'NotFound'));
    });
  });
});
