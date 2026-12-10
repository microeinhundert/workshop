import type { Workspace as PackageWorkspace } from '@microeinhundert/workspaces';
import { Array, Record } from 'effect';

import { packageExports } from '#src/shared/model/package-exports.ts';
import type { Workspace } from '#src/shared/model/workspace.ts';

/**
 * The workspace as the structure checks read it, from the manifest the repository read once: the names of every package
 * it depends on, of any kind, and every target of its `exports`.
 */
export const checkedWorkspace = ({ folder, manifest, name }: PackageWorkspace): Workspace => {
  const dependencies = Array.flatMap([manifest.dependencies, manifest.devDependencies, manifest.peerDependencies, manifest.optionalDependencies], (entries) => {
    return Record.keys(entries ?? {});
  });

  return {
    dependencies: Array.dedupe(dependencies),
    exports: packageExports(manifest.exports),
    folder,
    name,
  };
};
