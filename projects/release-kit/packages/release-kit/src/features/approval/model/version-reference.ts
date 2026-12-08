import { Option, pipe, String } from 'effect';

/**
 * A version of an npm target as `approve` and `reject` name it: the package name of its workspace and the version.
 */
export interface VersionReference {
  readonly version: string;
  readonly workspace: string;
}

/**
 * The version a `<package>@<version>` reference names, split at its last `@` so that a scoped package's own `@` stays
 * in its name; none where either side is empty.
 */
export const parseReference = (reference: string): Option.Option<VersionReference> => {
  return pipe(
    reference,
    String.lastIndexOf('@'),
    Option.filter((at) => {
      return at > 0 && at < reference.length - 1;
    }),
    Option.map((at) => {
      return {
        version: pipe(reference, String.slice(at + 1)),
        workspace: pipe(reference, String.slice(0, at)),
      };
    }),
  );
};
