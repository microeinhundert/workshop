import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Option } from 'effect';

import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { type GitLocation, resolvedPath } from '#src/shared/model/git-commands.ts';

/**
 * Where a screened command line starts: the payload's `cwd`, with the hook's `$HOME` for `~` and `$HOME/…`.
 */
export const commandStart = Effect.fn('commandStart')(function* (cwd: string) {
  const home = yield* sessionVariable('HOME');

  const start: Location = {
    cwd: resolvedPath('/', cwd),
    environment: Option.match(home, {
      onNone: Function.constant({}),
      onSome: (value) => {
        return {
          HOME: value,
        };
      },
    }),
  };

  return start;
});

/**
 * The location of a folder, with no git dir or work tree pointed at.
 */
export const folderLocation = (folder: string): GitLocation => {
  return {
    folder,
    gitDir: Option.none(),
    workTree: Option.none(),
  };
};

/**
 * The deploy branches of the configured ones and those of the repository's project, when the project resolves; a
 * repository the catalog does not list adds none.
 */
export const deployBranchesWith = Effect.fn('deployBranchesWith')(function* (configured: readonly string[]) {
  const { root } = yield* PolicyRoot;
  const projectResolver = yield* ProjectResolver;

  const project = yield* projectResolver.resolve(root).pipe(Effect.option);

  return Array.appendAll(
    configured,
    Option.match(project, {
      onNone: Function.constant([]),
      onSome: ({ deployBranches }) => {
        return deployBranches;
      },
    }),
  );
});
