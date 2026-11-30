import type { Location } from '@studio/shell-syntax';
import { Array, Config, Effect, Option } from 'effect';

import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { type GitLocation, resolvedPath } from '#src/shared/model/git-commands.ts';

/**
 * Where a screened command line starts: the payload's `cwd`, with the hook's `$HOME` for `~` and `$HOME/…`.
 */
export const commandStart = Effect.fnUntraced(function* (cwd: string) {
  const home = yield* Config.String('HOME').pipe(Config.option, Effect.orElseSucceed(Option.none<string>));

  return {
    cwd: resolvedPath('/', cwd),
    environment: Option.match(home, {
      onNone: () => {
        return {};
      },
      onSome: (value) => {
        return {
          HOME: value,
        };
      },
    }),
  } satisfies Location;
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
export const deployBranchesWith = Effect.fnUntraced(function* (configured: readonly string[]) {
  const { root } = yield* PolicyRoot;
  const resolver = yield* ProjectResolver;

  const project = yield* resolver.resolve(root).pipe(Effect.option);

  return Array.appendAll(
    configured,
    Option.match(project, {
      onNone: () => {
        return [];
      },
      onSome: ({ deployBranches }) => {
        return deployBranches;
      },
    }),
  );
});
