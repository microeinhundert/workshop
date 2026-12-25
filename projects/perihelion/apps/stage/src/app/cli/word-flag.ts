import { Array, Effect, Tuple } from 'effect';
import { Param, Primitive } from 'effect/cli';

import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The flag of the given name that takes one of a few words (`--view`, `StageView.literals`). Effect lists the words in
 * the help and in the shell completions as it does for its own `Flag.Literals`; a text that is none of them is refused
 * in the sentence every refused flag has (`schemaFlag`), `Invalid value for flag --shutter-mode: "on". Expected steady,
 * strobe or pulse-open`, where Effect's own flag lists them as `Expected: "steady" | "strobe" | …`.
 *
 * The help and the completions read the words from a property of Effect's choice that its types do not declare
 * (`choiceKeys`, set in `Primitive.Choice` and read by `Primitive.getChoiceKeys` in effect 4.2.1), which the spread
 * below copies. An upgrade that renames it, or keeps it where a spread does not reach, breaks no type and no parsing:
 * the words only disappear from both lists, which the tests of the help and of each shell hold.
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
