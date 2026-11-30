import { Effect, Function, Option } from 'effect';

import type { CommandKind } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { ghCommandKind } from '#src/features/github/model/gh-command-kind.ts';

/**
 * What a command, as its words, does to the forge: the configured forge's `classify_command` when one is given (a
 * failure of it counts as `unreadable`), else GitHub's CLI read as `gh` reads it, the kit's default forge.
 */
export const classifyWords = Effect.fn('classifyWords')(function* (words: readonly string[]) {
  const forge = yield* Effect.serviceOption(Forge);

  if (Option.isNone(forge)) {
    return ghCommandKind(words);
  }

  return yield* forge.value
    .classifyCommand({
      argv: words,
    })
    .pipe(
      Effect.map(({ kind }) => {
        return kind;
      }),
      Effect.orElseSucceed(Function.constant<CommandKind>('unreadable')),
    );
});
