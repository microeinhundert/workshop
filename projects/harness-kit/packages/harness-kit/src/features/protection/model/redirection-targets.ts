import type { FileRedirection } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Result } from 'effect';

import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * A redirection that writes a file, with the form that writes it.
 */
export interface WritingRedirection extends FileRedirection {
  readonly form: string;
}

/**
 * The redirections of a line's walk (`commandLineWalk`) that write a file (`writesFile`), each with the form that
 * writes it: in compound commands, substitutions and the scripts of `sh -c` too.
 */
export const writingRedirections = (redirections: readonly FileRedirection[]): readonly WritingRedirection[] => {
  return Array.filterMap(redirections, (found) => {
    if (!writesFile(found)) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...found,
      form: `a ${found.redirection.operator} redirection`,
    });
  });
};
