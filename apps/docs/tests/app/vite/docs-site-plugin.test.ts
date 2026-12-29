import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import { type DocsSite, loadSiteModule, resolveSiteModule } from '#src/app/vite/docs-site-plugin.ts';
import { siteLocation } from '#src/app/vite/site-location.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';

/**
 * The root manifest of a fixture repository: its name and the repository it names, in either form npm takes.
 */
interface FixtureManifest {
  readonly name: string;
  readonly repository?:
    | string
    | {
        readonly type: string;
        readonly url: string;
      };
  readonly workspaces?: readonly string[];
}

/**
 * The profile of a project that publishes no package.
 */
const WITHOUT_PACKAGE: DocsProfile = {
  description: 'Alpha',
  title: 'Alpha',
};

/**
 * Encodes a manifest as the text of its file.
 */
const encodeManifest = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * A project at a fixture path and base, in a repository whose root manifest is the given one.
 */
const siteWith = Effect.fn('siteWith')(function* (manifest: FixtureManifest, profile: DocsProfile = WITHOUT_PACKAGE) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repositoryRoot = yield* fileSystem.makeTempDirectoryScoped();

  const text = yield* encodeManifest(manifest);

  const packageText = yield* encodeManifest({
    name: '@acme/alpha',
    version: '2.3.0',
  });

  yield* fileSystem.writeFileString(path.join(repositoryRoot, 'package.json'), text);
  yield* fileSystem.makeDirectory(path.join(repositoryRoot, 'packages', 'alpha'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(repositoryRoot, 'packages', 'alpha', 'package.json'), packageText);

  const site: DocsSite = {
    contributionModule: '/work/repo/projects/alpha/apps/docs/src/contribution.ts',
    location: siteLocation('/work/repo/projects/alpha/apps/docs', '/fixture-base/'),
    profile,
    repositoryRoot,
  };

  return site;
});

/**
 * The source of the site module for a repository whose root manifest is the given one.
 */
const sourceWith = Effect.fn('sourceWith')(function* (manifest: FixtureManifest, profile: DocsProfile = WITHOUT_PACKAGE) {
  const site = yield* siteWith(manifest, profile);
  const loaded = yield* loadSiteModule(site, '\0virtual:docs-site');

  return Option.getOrThrow(loaded);
});

layer(NodeServices.layer)('the docs site module', (it) => {
  it('resolves the virtual module of the site, and no other', () => {
    assert.deepStrictEqual(resolveSiteModule('virtual:docs-site'), Option.some('\0virtual:docs-site'));
    assert.deepStrictEqual(resolveSiteModule('virtual:other'), Option.none());
  });

  it.effect("loads the project's contribution, its name and the place its sub-site is served", () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
      });

      assert.include(source, 'import contribution from "/work/repo/projects/alpha/apps/docs/src/contribution.ts";');
      assert.include(source, 'export const PROJECT = "alpha";');
      assert.include(source, 'export const SITE_BASE = "/fixture-base/alpha/";');
      assert.include(source, 'export const DOCS_TITLE = contribution.title;');
      assert.include(source, 'export const STORYBOOK_BASE = "/fixture-base/storybook/";');
      assert.include(source, 'export const STORYBOOK_URL = "https://microeinhundert.com/fixture-base/storybook/";');
    });
  });

  it.effect('links the repository the root manifest names, as the web page of its git URL', () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
        repository: {
          type: 'git',
          url: 'git+https://github.com/acme/widgets.git',
        },
      });

      assert.include(source, 'export const REPOSITORY_URL = "https://github.com/acme/widgets";');
    });
  });

  it.effect('links a repository the root manifest names by its URL alone', () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
        repository: 'https://github.com/acme/widgets',
      });

      assert.include(source, 'export const REPOSITORY_URL = "https://github.com/acme/widgets";');
    });
  });

  it.effect("links a repository the root manifest names by npm's shorthand, on GitHub", () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
        repository: 'github:acme/widgets',
      });

      assert.include(source, 'export const REPOSITORY_URL = "https://github.com/acme/widgets";');
    });
  });

  it.effect('links no repository when the root manifest names none', () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
      });

      assert.include(source, 'export const REPOSITORY_URL = undefined;');
    });
  });

  it.effect('names the release the docs cover: the package the profile names, at the version of its manifest', () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith(
        {
          name: 'fixture',
          workspaces: ['packages/*'],
        },
        {
          ...WITHOUT_PACKAGE,
          package: '@acme/alpha',
        },
      );

      assert.include(source, 'export const RELEASE = {"package":"@acme/alpha","version":"2.3.0"};');
    });
  });

  it.effect('names no release for a project that publishes no package', () => {
    return Effect.gen(function* () {
      const source = yield* sourceWith({
        name: 'fixture',
        workspaces: ['packages/*'],
      });

      assert.include(source, 'export const RELEASE = undefined;');
    });
  });

  it.effect('loads no other module', () => {
    return Effect.gen(function* () {
      const site = yield* siteWith({
        name: 'fixture',
      });

      const source = yield* loadSiteModule(site, '/work/repo/other.ts');

      assert.deepStrictEqual(source, Option.none());
    });
  });
});
