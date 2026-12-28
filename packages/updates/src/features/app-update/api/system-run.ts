import { runBoundedProcess } from '@microeinhundert/effect-kit';
import { type Duration, Effect } from 'effect';
import type { ChildProcess } from 'effect/process';

import { ProgramRefused } from '#src/features/app-update/model/app-update-failures.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';

/**
 * Runs a program of the Mac to its end within a deadline. It fails with what the program says of it where that ends
 * with anything but 0.
 */
export const runSystem = Effect.fnUntraced(function* (command: ChildProcess.Command, deadline: Duration.Duration) {
  const { exitCode, stderr } = yield* runBoundedProcess(command, deadline).pipe(
    Effect.mapError((cause) => {
      return LibraryUnusable.make({
        cause,
      });
    }),
  );

  if (exitCode !== 0) {
    return yield* LibraryUnusable.make({
      cause: ProgramRefused.make({
        exitCode,
        stderr,
      }),
    });
  }
});
