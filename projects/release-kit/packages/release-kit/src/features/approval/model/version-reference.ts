import { Function, Number, Option, pipe, Result, Schema, SchemaTransformation, SemVer, String } from 'effect';

/**
 * A semantic version as `SemVer.parse` of `effect` reads one: `major.minor.patch` without leading zeros, with an
 * optional prerelease (`-beta.0`) and build metadata (`+sha.1`) of non-empty identifiers.
 */
export const VersionSchema = Schema.String.check(
  Schema.makeFilter((version) => {
    return Result.isSuccess(SemVer.parse(version));
  }),
).annotate({
  description: 'A semantic version, such as 1.3.0 or 1.3.0-beta.0',
});

/**
 * An npm package name, scoped or not, as a reference's left side holds it.
 */
export const PackageNameSchema = Schema.String.check(Schema.isPattern(/^(?:@[^@/\s]+\/)?[^@/\s]+$/u)).annotate({
  description: 'An npm package name, such as @acme/widgets',
});

/**
 * A version of an npm target as `approve`, `reject` and a manual run's `reject` input name it: the package name of
 * its workspace and the version.
 */
const VersionReferenceFieldsSchema = Schema.Struct({
  version: VersionSchema,
  workspace: PackageNameSchema,
});

/**
 * A version reference.
 */
export type VersionReference = typeof VersionReferenceFieldsSchema.Type;

/**
 * The index of a reference's last `@`, which splits a scoped package's name from the version.
 */
const lastAt = (reference: string) => {
  return pipe(reference, String.lastIndexOf('@'), Option.getOrElse(Function.constant(-1)));
};

/**
 * A `<package>@<version>` reference, decoded into the version it names: split at its last `@`, so that a scoped
 * package's own `@` stays in its name, each side checked (a package name, a semantic version).
 */
export const VersionReferenceSchema = Schema.String.pipe(
  Schema.decodeTo(
    VersionReferenceFieldsSchema,
    SchemaTransformation.transform({
      decode: (reference: string) => {
        const at = lastAt(reference);

        return {
          version: pipe(reference, String.slice(at + 1)),
          workspace: pipe(reference, String.slice(0, Number.max(at, 0))),
        };
      },
      encode: ({ version, workspace }: VersionReference) => {
        return `${workspace}@${version}`;
      },
    }),
  ),
).annotate({
  description: 'A version of a package, as <package>@<version>',
});
