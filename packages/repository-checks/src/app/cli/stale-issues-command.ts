import { answering } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { printStaleIssues } from '#src/features/tracker/lib/stale-issues.ts';

/**
 * `stale-issues`: lists the open issues that look finished or left behind.
 */
export const staleIssuesCommand = Command.make(
  'stale-issues',
  {},
  Effect.fn('staleIssuesCommand')(function* () {
    yield* printStaleIssues('.');
  }, answering),
).pipe(Command.withDescription('List the open issues that look finished or left behind, each with its reasons; it only reads'));
