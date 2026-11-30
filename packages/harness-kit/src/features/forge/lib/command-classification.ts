import { Effect, Function, Option } from 'effect';

import type { CommandKind } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { ghCommandKind } from '#src/features/github/model/gh-command-kind.ts';

/**
 * What a command, as its words, does to the forge: the configured forge's `classify_command`, else GitHub's CLI read as
 * `gh` reads it, the kit's default forge. The default answers when no forge is given, when none is configured or set up
 * (`ExternalSetupFailed`) and when the forge does not classify (`ExternalUnsupported`); any other failure of the forge
 * counts as `unreadable`.
 */
export const classifyWords = Effect.fn('classifyWords')(function* (words: readonly string[]) {
  const forge = yield* Effect.serviceOption(Forge);

  const byDefault = Effect.sync(() => {
    return ghCommandKind(words);
  });

  if (Option.isNone(forge)) {
    return yield* byDefault;
  }

  return yield* forge.value
    .classifyCommand({
      argv: words,
    })
    .pipe(
      Effect.map(({ kind }) => {
        return kind;
      }),
      Effect.catchTags({
        ExternalSetupFailed: Function.constant(byDefault),
        ExternalUnsupported: Function.constant(byDefault),
      }),
      Effect.orElseSucceed(Function.constant<CommandKind>('unreadable')),
    );
});
