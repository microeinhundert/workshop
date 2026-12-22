import { Array, Effect, Tuple } from 'effect';
import { Param, Primitive } from 'effect/cli';

import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The flag of the given name that takes one of a few words (`--view`, `StageView.literals`). Effect lists the words in
 * the help and in the shell completions as it does for its own `Flag.Literals`; a text that is none of them is refused
 * in the sentence every refused flag has (`schemaFlag`), `Invalid value for flag --shutter-mode: "on". Expected steady,
 * strobe or pulse-open`, where Effect's own flag lists them as `Expected: "steady" | "strobe" | …`.
 */
export const wordFlag = <const Words extends readonly [string, ...string[]]>(name: string, words: Words): Param.Param<typeof Param.flagKind, Words[number]> => {
  const choice = Primitive.Choice<Words[number]>(
    Array.map(words, (word) => {
      return Tuple.make(word, word);
    }),
  );

  return Param.makeSingle({
    kind: Param.flagKind,
    name,
    primitiveType: {
      ...choice,
      parse: (text: string) => {
        return Effect.mapError(choice.parse(text), () => {
          return `Expected ${spokenList(words, 'or')}`;
        });
      },
    },
  });
};
