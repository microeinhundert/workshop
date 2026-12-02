import { Schema } from 'effect';

/**
 * The fields of a package manager failure: what is wrong (`message`) and the step that clears it (`fix`).
 */
const PACKAGE_MANAGER_FAILURE_FIELDS = {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
};

/**
 * The project's lockfiles belong to more than one package manager and nothing else names one, so the kit cannot tell
 * which install command, program runner or layout the project uses.
 */
export class PackageManagerConflict extends Schema.TaggedError<
  PackageManagerConflict,
  {
    readonly brand: unique symbol;
  }
>()('PackageManagerConflict', PACKAGE_MANAGER_FAILURE_FIELDS) {}

/**
 * The project names a package manager the kit does not run under (yarn, or another): its `packageManager` field or its
 * only lockfile.
 */
export class PackageManagerUnsupported extends Schema.TaggedError<
  PackageManagerUnsupported,
  {
    readonly brand: unique symbol;
  }
>()('PackageManagerUnsupported', {
  ...PACKAGE_MANAGER_FAILURE_FIELDS,
  manager: Schema.String,
}) {}

/**
 * Any reason the project's package manager cannot be named.
 */
export type PackageManagerFailure = PackageManagerConflict | PackageManagerUnsupported;
