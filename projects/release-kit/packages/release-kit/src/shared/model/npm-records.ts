import { pipe, Schema, String } from 'effect';

/**
 * An npm tarball `npm pack` wrote: its file, the package name and version it holds, its integrity, its SHA-1 `shasum`
 * (which the registry records of a staged version) and the commit it was packed from (the `gitHead` npm writes into the
 * packed manifest).
 */
export const TarballSchema = Schema.Struct({
  file: Schema.NonEmptyString,
  gitHead: Schema.NonEmptyString,
  integrity: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  shasum: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
});

/**
 * A tarball.
 */
export type Tarball = typeof TarballSchema.Type;

/**
 * A version as the registry holds it: `staged` while it awaits a person's approval (`npm stage list`, which only an
 * authenticated user reads), `published` once approved (the packument). `gitHead` is the commit it was packed from,
 * which the registry records of a published version only; `shasum` is its tarball's, which `npm stage view` gives of a
 * staged one, the fact that tells this run's tarball from another.
 */
export const RegistryVersionSchema = Schema.Struct({
  gitHead: Schema.Option(Schema.NonEmptyString),
  shasum: Schema.Option(Schema.NonEmptyString),
  status: Schema.Literals(['published', 'staged']),
  version: Schema.NonEmptyString,
});

/**
 * A registry version.
 */
export type RegistryVersion = typeof RegistryVersionSchema.Type;

/**
 * The id the registry gives a staged publish, a UUID, which `npm stage approve` and `npm stage reject` take.
 */
export const StageIdSchema = Schema.NonEmptyString.pipe(Schema.brand('StageId'));

/**
 * A stage id.
 */
export type StageId = typeof StageIdSchema.Type;

/**
 * A publish of a package staged on the registry, as `npm stage list --json` lists it: its stage id and version.
 */
export const StagedVersionSchema = Schema.Struct({
  stageId: StageIdSchema,
  version: Schema.NonEmptyString,
});

/**
 * A staged version.
 */
export type StagedVersion = typeof StagedVersionSchema.Type;

/**
 * A staged publish the registry accepted.
 */
export interface StagedPublish {
  readonly stageId: StageId;
}

/**
 * The file name `npm pack` gives a package's tarball, the name its GitHub Release asset goes by: the package name
 * without its scope's `@` and with `/` turned to `-`, then the version.
 */
export const tarballName = (packageName: string, version: string) => {
  return `${pipe(packageName, String.replace(/^@/u, ''), String.replaceAll('/', '-'))}-${version}.tgz`;
};
