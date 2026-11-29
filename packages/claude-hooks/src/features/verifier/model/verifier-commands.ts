import { Array, pipe, RegExp, Result, String } from 'effect';

import { CommandRefused } from '#src/shared/model/hook-failures.ts';

/**
 * One argument the verifier may pass to a check or to git: a flag, a package filter or a revision, with no shell
 * syntax (no quotes, separators, substitutions or redirections).
 */
const ARGUMENT = globalThis.String.raw`[\w@/.:=*~^-]+`;

/**
 * The one flag of the admitted git commands that writes a file.
 */
const FILE_WRITING_FLAG = '--output';

/**
 * The npm scripts the verifier may run.
 */
const NPM_SCRIPTS: readonly string[] = ['check', 'lint', 'typecheck', 'test', 'fmt:check', 'boundaries'];

/**
 * The read-only git commands the verifier may run.
 */
const GIT_COMMANDS: readonly string[] = ['status', 'diff', 'log', 'show'];

/**
 * A command the verifier may run: the pattern a trimmed command must match and how the refusal names it.
 */
interface VerifierCommand {
  readonly description: string;
  readonly pattern: RegExp;
}

/**
 * The commands the verifier may run: the repository's checks, read-only git commands and the Node.js version.
 */
export const VERIFIER_COMMANDS: readonly VerifierCommand[] = [
  {
    description: `npm run ${Array.join(NPM_SCRIPTS, '|')}`,
    pattern: new RegExp.RegExp(`^npm run (?:${Array.join(NPM_SCRIPTS, '|')})(?: -- ${ARGUMENT}(?: ${ARGUMENT})*)?$`, 'u'),
  },
  {
    description: `git ${Array.join(GIT_COMMANDS, '|')}, without ${FILE_WRITING_FLAG}`,
    pattern: new RegExp.RegExp(`^git (?:${Array.join(GIT_COMMANDS, '|')})(?: ${ARGUMENT})*$`, 'u'),
  },
  {
    description: 'node -v',
    pattern: new RegExp.RegExp('^node -v$', 'u'),
  },
];

/**
 * What the agent reads when a command is refused: the commands it may run instead, derived from `VERIFIER_COMMANDS`.
 */
export const VERIFIER_COMMANDS_TEXT = `The verifier only runs: ${Array.join(
  Array.map(VERIFIER_COMMANDS, ({ description }) => {
    return description;
  }),
  '; ',
)}.`;

/**
 * Whether a trimmed command is one the verifier may run.
 */
const isVerifierCommand = (command: string) => {
  if (pipe(command, String.includes(FILE_WRITING_FLAG))) {
    return false;
  }

  return Array.some(VERIFIER_COMMANDS, ({ pattern }) => {
    return pattern.test(command);
  });
};

/**
 * Admits a shell command the verifier may run, trimmed, or refuses it with the commands it may run instead.
 */
export const requireAdmittedVerifierCommand = (command: string): Result.Result<string, CommandRefused> => {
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
