import { workspaceRoot } from '@microeinhundert/workspaces';
import { Console, Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { stampVersion } from '#src/app/cli/stamp-version.ts';

/**
 * Stamps the version of the named package into the given files and
 * folders of this workspace, and says how many files it changed.
 */
const stampInWorkspace = Effect.fn('stampInWorkspace')(function* (request: { readonly name: string; readonly paths: readonly string[] }) {
  const root = yield* workspaceRoot(import.meta.dirname);
  const { changed, release } = yield* stampVersion(root, request);

  yield* Console.log(`${release.package}@${release.version}: ${changed.length} file(s) stamped`);
});

/**
 * `stamp <package> <paths…>`: the version step of a release, run by the package's `version` script once its manifest
 * has the new version, so its docs install the version they describe.
 */
export const stampCommand = Command.make(
  'stamp',
  {
    name: Argument.String('package').pipe(Argument.withDescription('The package whose install commands are stamped, by its name')),
    paths: Argument.String('path').pipe(Argument.withDescription('A file or folder whose text files are stamped, relative to the current folder'), Argument.atLeast(1)),
  },
  stampInWorkspace,
).pipe(Command.withDescription("Make every install command of a package in its docs name the version in the package's manifest"));
