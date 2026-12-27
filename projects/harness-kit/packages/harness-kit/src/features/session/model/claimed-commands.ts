import { type Location, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe } from 'effect';

import { GH_PULL_REQUEST_CLI } from '#src/features/github/model/gh-pull-request.ts';
import { gitCommands } from '#src/shared/model/git-commands.ts';
import { screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The commands that claim the branch they run on: git subcommands (`push`, `merge` …) and the forge CLI's pull request
 * subcommands (`gh pr create` …).
 */
export interface ClaimingCommands {
  readonly git: readonly string[];
  readonly pullRequest: readonly string[];
}

/**
 * Whether a command's words run one of the claiming pull request subcommands of the forge's CLI (`gh pr create`).
 */
const runsPullRequestCommand = (words: readonly string[], commands: ClaimingCommands) => {
  const isForgeCli = Option.exists(Array.head(words), (program) => {
    return programName(program) === GH_PULL_REQUEST_CLI.program;
  });

  const claims = Option.exists(Array.get(words, 2), (subcommand) => {
    return Array.contains(commands.pullRequest, subcommand) && Option.contains(Array.get(words, 1), GH_PULL_REQUEST_CLI.group);
  });

  return isForgeCli && claims;
};

/**
 * The folders a command line runs a claiming command in, each once: a git subcommand's folder (after `cd` and `-C`),
 * and the folder `gh pr <subcommand>` runs in. Commands behind wrappers, in `sh -c` or a command substitution count; a
 * mention in quoted text, a heredoc or backticks does not.
 */
export const claimingFolders = (commandLine: string, start: Location, commands: ClaimingCommands): readonly string[] => {
  const gitFolders = Array.map(gitCommands(commandLine, start), (command) => {
    const claims = Option.exists(command.invocation.subcommand, (subcommand) => {
      return Array.contains(commands.git, subcommand);
    });

    return pipe(
      command.location,
      Option.filter(Function.constant(claims)),
      Option.map((location) => {
        return location.folder;
      }),
    );
  });

  const pullRequestFolders = Array.map(screenedCommands(commandLine, start), (command) => {
    const folder = Option.getOrElse(command.cwd, Function.constant(start.cwd));

    return Option.liftPredicate(folder, () => {
      return runsPullRequestCommand(command.words, commands);
    });
  });

  return Array.dedupe(Array.getSomes([...gitFolders, ...pullRequestFolders]));
};
