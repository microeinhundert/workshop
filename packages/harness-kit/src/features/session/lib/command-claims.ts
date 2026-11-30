import { Effect, Option, type Predicate } from 'effect';

import { commandStart } from '#src/features/git/lib/command-start.ts';
import { bashCallOf } from '#src/features/git/model/bash-call.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { type ClaimingCommands, claimingFolders } from '#src/features/session/model/claimed-commands.ts';

/**
 * Records a Touch for every folder a Bash call runs a claiming command in (`claimingFolders`) whose checked-out branch
 * the check accepts, so the session's stop checks judge that branch. Recording reads only files, never the forge or
 * the tracker; a call of another tool records nothing.
 */
export const recordCommandClaims = Effect.fn('recordCommandClaims')(function* (input: HookInput, commands: ClaimingCommands, accepts: Predicate.Predicate<string>) {
  const call = bashCallOf(input);

  if (Option.isNone(call)) {
    return;
  }

  const start = yield* commandStart(call.value.cwd);
  const sessionState = yield* SessionState;

  yield* Effect.forEach(
    claimingFolders(call.value.command, start, commands),
    Effect.fnUntraced(function* (folder: string) {
      const checkout = yield* sessionState.checkout(folder);

      const accepted = Option.exists(checkout, (found) => {
        return Option.exists(found.branch, accepts);
      });

      if (accepted) {
        yield* recordTouch(input, folder);
      }
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});
