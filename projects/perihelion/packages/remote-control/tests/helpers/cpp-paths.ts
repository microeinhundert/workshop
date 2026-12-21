import { Array, Option, pipe, Record, Result, String, Struct } from 'effect';

import { type Dictionary, groupsOf, literalsOf } from '#tests/helpers/cpp-text.ts';

/**
 * The paths each text of a function of `CommandRanges.cpp` names (`Path`, `Parameters`, a loop's `Share`), by the
 * text's name.
 */
export type Texts = Dictionary<readonly string[]>;

/**
 * Every path that joins one choice of each piece, in order.
 */
const joined = (choices: readonly (readonly string[])[]) => {
  return Array.reduce(choices, Array.of(''), (prefixes: readonly string[], options) => {
    return Array.flatMap(prefixes, (prefix) => {
      return Array.map(options, (option) => {
        return String.concat(prefix, option);
      });
    });
  });
};

/**
 * The paths one piece of a text expression names: a literal its text, a name the paths it is bound to.
 */
const requirePiece = (piece: string, texts: Texts) => {
  return Option.match(Array.head(literalsOf(piece)), {
    onNone: () => {
      return Result.fromNullishOr(texts[String.trim(piece)], () => {
        return `${String.trim(piece)} is bound to no text`;
      });
    },
    onSome: (literal) => {
      return Result.succeed(Array.of(literal));
    },
  });
};

/**
 * The paths a text expression of the C++ names (`Parameters + Share`, `FString::Printf(TEXT("…%s"), Effect)`), each
 * name in it bound to its paths.
 */
export const requirePaths = (expression: string, texts: Texts) => {
  const added = String.replace(expression, /^FString::Printf\(TEXT\("(?<before>[^"%]*)%s(?<after>[^"]*)"\),\s*(?<name>\w+)\)$/u, 'TEXT("$<before>") + $<name> + TEXT("$<after>")');

  return pipe(
    String.split(added, '+'),
    Array.map((piece) => {
      return requirePiece(piece, texts);
    }),
    Result.all,
    Result.map(joined),
  );
};

/**
 * The texts a function's body binds over the texts already bound: each loop's values (`for (const TCHAR* const Share :
 * {…})`) and each text local (`const FString Parameters = Path + TEXT(".Parameters.");`), in order.
 */
export const requireTexts = (body: string, bound: Texts) => {
  const loops = Record.fromEntries(
    Array.map(groupsOf(body, /for\s*\(const TCHAR\* const (?<name>\w+)\s*:\s*\{(?<list>[^}]*)\}\)/gu), ({ list = '', name = '' }) => {
      return [name, literalsOf(list)];
    }),
  );

  const initial: Result.Result<Texts, string> = Result.succeed(Struct.assign(bound, loops));

  return Array.reduce(groupsOf(body, /const FString (?<name>\w+) = (?<value>[^;]+);/gu), initial, (result, { name = '', value = '' }) => {
    return Result.flatMap(result, (texts) => {
      return Result.map(requirePaths(value, texts), (paths) => {
        return Record.set(texts, name, paths);
      });
    });
  });
};
