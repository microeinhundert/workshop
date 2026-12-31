import { LookupTable } from '@microeinhundert/effect-kit';
import { DEPENDENCY_FIELDS, type PackageManifest } from '@microeinhundert/workspaces';
import { Array, Option, pipe, Record, Schema, String, Struct } from 'effect';

/**
 * What a package of each boundary may depend on. Each boundary a package may depend on may itself depend on no more
 * than that package may, so holding every package's own dependencies to its line holds those they bring to it as well.
 */
export const BOUNDARIES = LookupTable.make({
  app: ['app', 'config', 'library'],
  artifact: ['config', 'library', 'tooling'],
  config: ['config'],
  library: ['config', 'library'],
  tooling: ['config', 'library', 'tooling'],
});

/**
 * A boundary, by its name.
 */
export type Boundary = typeof BOUNDARIES.keys.Type;

/**
 * Decodes the text of a `package.json` that names its package's boundary.
 */
const decodeBoundedManifest = Schema.decodeOption(
  Schema.fromJsonString(
    Schema.Struct({
      boundary: BOUNDARIES.keys,
    }),
  ),
);

/**
 * The boundary the text of a `package.json` names, none where it names none or one that is not known.
 */
export const boundaryOf = (text: string): Option.Option<Boundary> => {
  return Option.map(decodeBoundedManifest(text), Struct.get('boundary'));
};

/**
 * Whether a package of one boundary may depend on a package of another.
 */
export const mayDependOn = (from: Boundary, on: Boundary): boolean => {
  return Array.contains<string>(BOUNDARIES.get(from), on);
};

/**
 * The names of every package a manifest depends on, of whatever kind the dependency is, in alphabetical order.
 */
export const dependencyNames = (manifest: PackageManifest): readonly string[] => {
  return pipe(
    DEPENDENCY_FIELDS,
    Array.flatMap((field) => {
      return Record.keys(manifest[field] ?? {});
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
};
