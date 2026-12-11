import type { Workspace as PackageWorkspace } from '@microeinhundert/workspaces';
import { Array, pipe, Record, Tuple } from 'effect';

import { packageExports } from '#src/shared/model/package-exports.ts';
import type { Workspace, WorkspaceDependency } from '#src/shared/model/workspace.ts';

/**
 * The fields of a manifest that list the packages it depends on, in the order a dependency's fields are named.
 */
const DEPENDENCY_FIELDS: readonly ('dependencies' | 'devDependencies' | 'optionalDependencies' | 'peerDependencies')[] = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

/**
 * The workspace as the structure checks read it, from the manifest the repository read once: every package it depends
 * on, of any kind, with the fields that list it, every target of its `exports` and whether it is private.
 */
export const checkedWorkspace = ({ folder, manifest, name }: PackageWorkspace): Workspace => {
  const listed = Array.flatMap(DEPENDENCY_FIELDS, (field) => {
    return Array.map(Record.keys(manifest[field] ?? {}), (dependency) => {
      return Tuple.make(dependency, field);
    });
  });

  const dependencies = pipe(
    Array.groupBy(listed, ([dependency]) => {
      return dependency;
    }),
    Record.toEntries,
    Array.map(([dependency, entries]): WorkspaceDependency => {
      return {
        fields: Array.map(entries, ([, field]) => {
          return field;
        }),
        name: dependency,
      };
    }),
  );

  return {
    dependencies,
    exports: packageExports(manifest.exports),
    folder,
    name,
    private: manifest.private === true,
  };
};
