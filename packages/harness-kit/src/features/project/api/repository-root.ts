import { Config, Effect, Function, Option, Path } from 'effect';

import { findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * An environment variable's value; none when it is unset or cannot be read.
 */
const environmentValue = (name: string) => {
  return Config.String(name).pipe(Config.option, Effect.orElseSucceed(Option.none<string>));
};

/**
 * The folder a call starts from: `CLAUDE_PROJECT_DIR`, which Claude Code sets for hooks, else the payload's `cwd`, else
 * the process's working directory; absolute.
 */
export const sessionFolder = Effect.fn('sessionFolder')(function* (cwd: Option.Option<string>) {
  const path = yield* Path.Path;
  const projectDirectory = yield* environmentValue('CLAUDE_PROJECT_DIR');

  return path.resolve(Option.getOrElse(Option.orElse(projectDirectory, Function.constant(cwd)), Function.constant('.')));
});

/**
 * The repository root of a call: the git toplevel of the folder it starts from ({@link sessionFolder}), found by
 * climbing to the first folder that holds a `.git` (a linked worktree's `.git` file included), else that folder itself.
 * A repository rooted at `$HOME` is ignored, since a dotfiles repository there would make every project one. Reads
 * files only, never runs git, and never fails.
 */
export const repositoryRoot = Effect.fn('repositoryRoot')(function* (cwd: Option.Option<string>) {
  const path = yield* Path.Path;
  const start = yield* sessionFolder(cwd);
  const homeValue = yield* environmentValue('HOME');
  const home = Option.map(homeValue, path.resolve);
  const checkout = yield* findCheckout(start);

  const root = Option.filter(
    Option.map(checkout, (found) => {
      return found.root;
    }),
    (found) => {
      return !Option.contains(home, found);
    },
  );

  return Option.getOrElse(root, Function.constant(start));
});
