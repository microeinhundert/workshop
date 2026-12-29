import { Context, Effect, FileSystem, Function, Layer, Option, Path } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { optionalVariable } from '#src/shared/api/environment-variable.ts';
import { approveStage, rejectStage, stagedPublishes } from '#src/shared/api/npm-approval.ts';
import { checkNpmFloor } from '#src/shared/api/npm-cli.ts';
import type { NpmContext } from '#src/shared/api/npm-context.ts';
import { addDistTag } from '#src/shared/api/npm-dist-tags.ts';
import { packWithCommit } from '#src/shared/api/npm-packing.ts';
import { DEFAULT_REGISTRY, distTagsOf, publishedOf, registryConnection } from '#src/shared/api/npm-registry.ts';
import { publishDryRun, registryVersion, stagePublish } from '#src/shared/api/npm-staging.ts';
import { setRunPlace } from '#src/shared/api/run-place.ts';
import type { NpmCommandFailed, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import type { RegistryVersion, StagedPublish, StagedVersion, StageId, Tarball } from '#src/shared/model/npm-records.ts';

/**
 * What release-kit does with npm: pack a workspace, read a version from the registry, stage a tarball for a person's
 * approval, and (on a maintainer's machine) approve or reject a staged publish.
 */
export interface NpmPort {
  /**
   * Points a dist-tag of a package at a published version (`npm dist-tag add`, OIDC with npm 11.21 or later); a refusal
   * of the credentials names the trusted publisher's "Allow npm dist-tag" setting, and a one-time password asked for
   * the command that moves it by hand.
   */
  readonly addDistTag: (name: string, version: string, distTag: string) => Effect.Effect<void, NpmCommandFailed>;
  /**
   * Approves a staged publish by its stage id (`npm stage approve <id>`, with the maintainer's 2FA), which publishes
   * the version.
   */
  readonly approveStage: (stageId: StageId) => Effect.Effect<void, NpmCommandFailed>;
  /**
   * A package's dist-tags, each with the version it points at; empty where the registry has no such package.
   */
  readonly distTags: (name: string) => Effect.Effect<{ readonly [Tag in string]: string }, NpmCommandFailed>;
  /**
   * Packs the workspace in a folder (`npm pack`) into a tarball, recording the commit it was packed from, with the
   * README written for npm (relative to the folder) in the place of the workspace's where the target names one.
   */
  readonly pack: (folder: string, readme: Option.Option<string>) => Effect.Effect<Tarball, NpmCommandFailed>;
  /**
   * Rehearses publishing a tarball under a dist-tag (`npm publish --dry-run`), sending nothing to the registry.
   */
  readonly publishDryRun: (tarball: Tarball, distTag: string) => Effect.Effect<void, NpmCommandFailed>;
  /**
   * Every version of a package the registry has published (the packument's `versions`), staged ones left out; none for
   * a package it does not know.
   */
  readonly published: (name: string) => Effect.Effect<readonly string[], NpmCommandFailed>;
  /**
   * Rejects a staged publish by its stage id (`npm stage reject <id>`), which deletes it and frees the version.
   */
  readonly rejectStage: (stageId: StageId) => Effect.Effect<void, NpmCommandFailed>;
  /**
   * The publishes of a package staged and awaiting approval (`npm stage list <name> --json`), each with its stage id.
   */
  readonly stagedPublishes: (name: string) => Effect.Effect<readonly StagedVersion[], NpmCommandFailed>;
  /**
   * Stages a tarball for approval under a dist-tag (`npm stage publish --tag`); fails `VersionAlreadyExists` where the
   * registry holds the version, staged or published.
   */
  readonly stagePublish: (tarball: Tarball, distTag: string) => Effect.Effect<StagedPublish, NpmCommandFailed | VersionAlreadyExists>;
  /**
   * A version of a package as the registry holds it, staged or published; none where it holds neither.
   */
  readonly version: (name: string, version: string) => Effect.Effect<Option.Option<RegistryVersion>, NpmCommandFailed>;
}

/**
 * npm's operations over its command line and the registry, in the given context.
 */
const npmOverCli = (context: NpmContext, fileSystem: FileSystem.FileSystem, path: Path.Path): NpmPort => {
  return {
    addDistTag: addDistTag(context),
    approveStage: approveStage(context),
    distTags: distTagsOf(context.registry),
    pack: packWithCommit({
      fileSystem,
      floor: context.floor,
      path,
      spawner: context.spawner,
    }),
    publishDryRun: publishDryRun(context),
    published: publishedOf(context.registry),
    rejectStage: rejectStage(context),
    stagedPublishes: stagedPublishes(context),
    stagePublish: stagePublish(context),
    version: registryVersion(context),
  };
};

/**
 * npm's command line (npm 11.21 or later, checked once before its first command) and the registry's HTTP reads at
 * `npm_config_registry` (npm's own registry where it is not set).
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const fileSystem = yield* FileSystem.FileSystem;
  const httpClient = yield* HttpClient.HttpClient;
  const path = yield* Path.Path;
  const place = yield* setRunPlace;
  const registry = yield* optionalVariable('npm_config_registry');
  const floor = yield* Effect.cached(checkNpmFloor(childProcessSpawner));

  const context: NpmContext = {
    floor,
    place,
    registry: registryConnection(httpClient, Option.getOrElse(registry, Function.constant(DEFAULT_REGISTRY))),
    spawner: childProcessSpawner,
  };

  return npmOverCli(context, fileSystem, path);
});

/**
 * npm: the CLI for packing, staging and dist-tags, the registry for reads. `Npm.layerNoDeps` is npm's command line and
 * the registry over HTTP (`src/shared/api/npm-*.ts`); tests run against its fake over the in-memory world
 * (`tests/helpers/fake-npm.ts`), and the contract suite runs both.
 */
export class Npm extends Context.Service<Npm, NpmPort>()('@microeinhundert/release-kit/shared/api/npm', {
  make,
}) {
  /**
   * npm's command line and registry, over the process spawner, file system and HTTP client the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
