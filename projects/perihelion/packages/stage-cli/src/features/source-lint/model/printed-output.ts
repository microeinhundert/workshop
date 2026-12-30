import type { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { Function, Match, String } from 'effect';

import { outputTail } from '#src/features/source-lint/model/lint-finding.ts';

/**
 * What a process printed, standard output first.
 */
export const printedBy = ({ stderr, stdout }: { readonly stderr: string; readonly stdout: string }) => {
  return String.concat(stdout, stderr);
};

/**
 * The last lines a process printed where a signal ended it; nothing where it did not run
 * to its end otherwise, since then it had nothing to say or its output was not read.
 */
export const printedBeforeEnd = (reason: ProcessUnfinished['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessSignalled', (signalled) => {
      return outputTail(printedBy(signalled));
    }),
    Match.tag('ProcessLost', 'ProcessNotStarted', 'ProcessTimedOut', Function.constant('')),
    Match.exhaustive,
  );
};
