import { Context, type Effect, type Option } from 'effect';

import type { NpmCommandFailed, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import type { RegistryVersion, StagedPublish, StagedVersion, StageId, Tarball } from '#src/shared/model/npm-records.ts';

/**
 * What release-kit does with npm: pack a workspace, read a version from the registry, stage a tarball for a person's
 * approval, and (on a maintainer's machine) approve or reject a staged publish.
 */
export interface NpmPort {
  /**
   * Approves a staged publish by its stage id (`npm stage approve <id>`, with the maintainer's 2FA), which publishes
   * the version.
   */
  readonly approveStage: (stageId: StageId) => Effect.Effect<void, NpmCommandFailed>;
  /**
   * Packs the workspace in a folder (`npm pack`) into a tarball, recording the commit it was packed from.
   */
  readonly pack: (folder: string) => Effect.Effect<Tarball, NpmCommandFailed>;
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
 * npm: the CLI for packing and staging, the registry for reads. The live layer (npm 11.21 or later) comes with the
 * live platform services; tests run against its fake over the in-memory world (`tests/helpers/fake-npm.ts`).
 */
export class Npm extends Context.Service<Npm, NpmPort>()('@microeinhundert/release-kit/shared/api/npm') {}
