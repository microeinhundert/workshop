import { Context, Effect, FileSystem, Layer } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { siteOverCli } from '#src/shared/api/site-cli.ts';
import type { SiteCommandFailed } from '#src/shared/model/site-failures.ts';

/**
 * What builds a site: a script of its workspace's manifest or a turbo task, by its name.
 */
export interface SiteBuilder {
  readonly kind: 'script' | 'task';
  readonly name: string;
}

/**
 * A site to build: the repository's root, the workspace (its package name) and its folder, what builds it, the base
 * path GitHub Pages serves the site under, and the folder the build writes the site into; the folders are absolute.
 */
export interface SiteBuild {
  readonly basePath: string;
  readonly builder: SiteBuilder;
  readonly folder: string;
  readonly output: string;
  readonly root: string;
  readonly workspace: string;
}

/**
 * How release-kit builds a Pages site and packs it into the tarball its GitHub Release carries.
 */
export interface SitePort {
  /**
   * Packs a folder's contents into a gzipped tarball.
   */
  readonly archive: (folder: string, file: string) => Effect.Effect<void, SiteCommandFailed>;
  /**
   * Builds a site, failing where the build fails or writes no output folder.
   */
  readonly build: (site: SiteBuild) => Effect.Effect<void, SiteCommandFailed>;
  /**
   * Unpacks a gzipped tarball into a folder.
   */
  readonly extract: (file: string, folder: string) => Effect.Effect<void, SiteCommandFailed>;
}

/**
 * The command line on the job's checkout: npm or turbo builds, `tar` packs.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const fileSystem = yield* FileSystem.FileSystem;

  return siteOverCli(childProcessSpawner, fileSystem);
});

/**
 * A Pages site's build and tarball. `Site.layerNoDeps` is the command line (`src/shared/api/site-cli.ts`); tests run
 * against its fake over the in-memory world (`tests/helpers/fake-site.ts`).
 */
export class Site extends Context.Service<Site, SitePort>()('@microeinhundert/release-kit/shared/api/site', {
  make,
}) {
  /**
   * The command line, over the process spawner and file system the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
