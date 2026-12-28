import { Array, Match, Option, pipe, Predicate, String } from 'effect';

import { splitsApart } from '#src/features/invocation/model/argument-value.ts';
import { leftOver } from '#src/features/invocation/model/left-over-text.ts';
import type { TextReader } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { partValue, type VariableLookup } from '#src/features/invocation/model/word-value.ts';
import { type AnyPart, partsReadApart } from '#src/features/invocation/model/zsh-parameters.ts';

/**
 * A sequence some shells replace as they print it: a backslash of `echo`, and what `printf` reads its format by.
 */
const REPLACED_IN_PRINT = /[%\\]/u;

/**
 * Whether every shell prints the arguments of `echo` or `printf` as the line writes them: `printf` prints no argument
 * after a plain format, and shells differ on `echo` and a backslash.
 */
const printsPlainly: TextReader['printsPlainly'] = (program, args) => {
  return Match.value(program).pipe(
    Match.when('printf', () => {
      return Predicate.isTupleOf(args, 1) && !REPLACED_IN_PRINT.test(args[0]);
    }),
    Match.orElse(() => {
      return !Array.some(args, String.includes('\\'));
    }),
  );
};

/**
 * Whether a part of a word is one the shell splits: a variable, or text beside it, without quotes.
 */
const isUnquoted = Predicate.or(Predicate.isTagged('Literal'), Predicate.isTagged('Parameter'));

/**
 * The text a part expands to, given whether bash and zsh expand it apart: the value the walk knows, else what the line
 * wrote, marked as left over (`leftOver`).
 */
const certainPart = (part: AnyPart, isApart: boolean, lookup: VariableLookup): string => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts, translated }) => {
      const inner = Array.map(partsReadApart(parts), ([quoted, isQuotedApart]) => {
        return certainPart(quoted, isQuotedApart, lookup);
      });

      return Array.join(translated ? [leftOver('$'), ...inner] : inner, '');
    }),
    Match.tag('Literal', ({ text }) => {
      if (!isApart) {
        return text;
      }

      return pipe(text, String.replaceAll('$', leftOver('$')));
    }),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Escaped', 'Parameter', 'ProcessSubstitution', 'SingleQuoted', (single) => {
      return pipe(
        partValue(single, lookup),
        Option.filter(() => {
          return !isApart;
        }),
        Option.getOrElse(() => {
          return leftOver(single.text);
        }),
      );
    }),
    Match.exhaustive,
  );
};

/**
 * How the words and heredocs of a shell read once it expanded them, as far as bash and zsh expand them alike: an
 * expansion without a value, one they read apart and an unquoted text they split apart stay as the line wrote them,
 * each marked as left over, so that no word of a script they are written into (`sh -c "ls '$F' $X:r"`) is known.
 */
export const certainReader = (lookup: VariableLookup, shell: Shell): TextReader => {
  return {
    bodyText: ({ body, parts, quoted }) => {
      if (quoted) {
        return body;
      }

      return Option.map(body, () => {
        return pipe(
          Array.map(partsReadApart(parts), ([part, isApart]) => {
            return certainPart(part, isApart, lookup);
          }),
          Array.join(''),
        );
      });
    },
    printsPlainly,
    wordText: (word) => {
      const isSplit = splitsApart(word, lookup, shell);

      return pipe(
        Array.map(partsReadApart(word.parts), ([part, isApart]) => {
          if (isUnquoted(part) && isSplit(part)) {
            return leftOver(part.text);
          }

          return certainPart(part, isApart, lookup);
        }),
        Array.join(''),
      );
    },
  };
};
