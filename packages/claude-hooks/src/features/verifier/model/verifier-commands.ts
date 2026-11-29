import { Array, pipe, RegExp, Result, String } from 'effect';

import { CommandRefused } from '#src/shared/model/hook-failures.ts';

/**
 * One argument the verifier may pass to a check or to git: a flag, a package filter or a revision, with no shell
 * syntax (no quotes, separators, substitutions or redirections).
 */
const ARGUMENT = globalThis.String.raw`[\w@/.:=*~^-]+`;

/**
 * The commands the verifier may run: the repository's checks, read-only git commands and the Node.js version.
 */
const VERIFIER_COMMANDS: readonly RegExp[] = [
  new RegExp.RegExp(`^npm run (?:check|lint|test|fmt:check|boundaries)(?: -- ${ARGUMENT}(?: ${ARGUMENT})*)?$`, 'u'),
  new RegExp.RegExp(`^git (?:status|diff|log|show)(?: ${ARGUMENT})*$`, 'u'),
  new RegExp.RegExp('^node -v$', 'u'),
];

/**
 * The one flag of the admitted git commands that writes a file.
 */
const FILE_WRITING_FLAG = '--output';

/**
 * What the agent reads when a command is refused: the commands it may run instead.
 */
export const VERIFIER_COMMANDS_TEXT = 'The verifier only runs npm run check|lint|test|fmt:check|boundaries and read-only git commands.';

/**
 * Whether a trimmed command is one the verifier may run.
 */
const isVerifierCommand = (command: string) => {
  if (pipe(command, String.includes(FILE_WRITING_FLAG))) {
    return false;
  }

  return Array.some(VERIFIER_COMMANDS, (pattern) => {
    return pattern.test(command);
  });
};

/**
 * Admits a shell command the verifier may run, trimmed, or refuses it with the commands it may run instead.
 */
export const admitVerifierCommand = (command: string): Result.Result<string, CommandRefused> => {
  const trimmed = String.trim(command);

  if (!isVerifierCommand(trimmed)) {
    return Result.fail(
      CommandRefused.make({
        command: trimmed,
        message: `${VERIFIER_COMMANDS_TEXT} Blocked: ${trimmed}`,
      }),
    );
  }

  return Result.succeed(trimmed);
};
