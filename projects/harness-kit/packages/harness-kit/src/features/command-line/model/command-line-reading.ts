// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import type { Option } from 'effect';

/**
 * An argument of a command.
 */
export interface CommandWord {
  /**
   * What the line wrote for it, the quotes removed: `$FILE`,
   * `*.ts`. It is for a message; what it stands for is `value`.
   */
  readonly text: string;
  /**
   * The one argument the program gets for it, the variables the line sets and a leading `~` expanded;
   * none where the line does not tell: a variable set elsewhere, what a substitution prints, a
   * pattern for file names. A word without a value may stand for several arguments, or for none.
   */
  readonly value: Option.Option<string>;
}

/**
 * A command a line runs.
 */
export interface LineCommand {
  readonly args: readonly CommandWord[];
  /**
   * The folder it runs in, an absolute path; none where the line does not tell
   * (after `cd "$DIR"`, or after a `cd` that may not have run) and on another host.
   */
  readonly folder: Option.Option<string>;
  /**
   * The program's name, without the folder it is called from
   * (`git` for `/usr/bin/git`); none where the line does not tell.
   */
  readonly program: Option.Option<string>;
  /**
   * The names of the programs it stands behind, outermost first: `sudo` and `timeout` for `sudo timeout 5 git push`,
   * `sh` for the commands of `sh -c '…'`, `ssh` for those another host runs.
   */
  readonly wrappers: readonly string[];
}

/**
 * What the kit reads of the command line of a Bash call.
 */
export interface CommandLineReading {
  /**
   * The commands it runs, or may run (after an `&&`, in a branch, a loop or a function), each once, those of its
   * substitutions and of the scripts it hands to a shell among them.
   */
  readonly commands: readonly LineCommand[];
  /**
   * Whether the kit could read the whole line. Where it could not, the line may run and write more than the reading
   * holds, which is nothing at all for a line that costs too much to read or nests too deeply.
   */
  readonly isComplete: boolean;
  /**
   * The files its redirections write (`> out`, `2>> log`), as absolute paths,
   * none for one the line does not tell. A file of another host is left out.
   */
  readonly writes: readonly Option.Option<string>[];
}

/**
 * The reading of a call that runs no command line.
 */
export const NO_COMMAND_LINE: CommandLineReading = {
  commands: [],
  isComplete: true,
  writes: [],
};

/**
 * The reading of a line the kit could not read.
 */
export const UNREAD_COMMAND_LINE: CommandLineReading = {
  commands: [],
  isComplete: false,
  writes: [],
};
