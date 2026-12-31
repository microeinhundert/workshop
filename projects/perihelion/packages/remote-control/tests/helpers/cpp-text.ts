import { Array, Function, Iterable, Option, pipe, Result, String } from 'effect';

import { cppUnreadable } from '#tests/helpers/cpp-failures.ts';

/**
 * Values by their names.
 */
export type Dictionary<Value> = { readonly [Key in string]: Value };

/**
 * The depth of brackets a character changes: up for an opening one, down for a closing one.
 */
const depthAfter = (depth: number, character: string) => {
  if (String.includes('({[', character)) {
    return depth + 1;
  }

  if (String.includes(')}]', character)) {
    return depth - 1;
  }

  return depth;
};

/**
 * The depth of brackets before each character of a text, and after its last.
 */
const depthsOf = (text: string) => {
  return Array.scan(String.split(text, ''), 0, depthAfter);
};

/**
 * The groups each match of a pattern names in a text, in order.
 */
export const groupsOf = (text: string, pattern: RegExp): readonly Dictionary<string>[] => {
  return pipe(
    String.matchAll(text, pattern),
    Array.fromIterable,
    Array.map((match) => {
      return match.groups ?? {};
    }),
  );
};

/**
 * A bracket of a text by its place, with the depth of brackets after it.
 */
interface Bracket {
  readonly depth: number;
  readonly index: number | undefined;
}

/**
 * The text between the bracket at `open` and the one that closes it, none where it is not closed. The brackets are read
 * one by one up to the closing one, since a file holds thousands after it.
 */
export const bracketedAt = (text: string, open: number) => {
  const before: Bracket = {
    depth: 0,
    index: undefined,
  };

  return pipe(
    text,
    String.slice(open),
    String.matchAll(/[()[\]{}]/gu),
    Iterable.scan(before, ({ depth }, { 0: bracket, index }): Bracket => {
      return {
        depth: depthAfter(depth, bracket),
        index,
      };
    }),
    Iterable.drop(1),
    Iterable.findFirst(({ depth }) => {
      return depth === 0;
    }),
    Option.flatMap(({ index }) => {
      return Option.fromUndefinedOr(index);
    }),
    Option.map((close) => {
      return String.slice(text, open + 1, open + close);
    }),
  );
};

/**
 * The text between the braces that open after `header`, failing where the header or its body is not in the text.
 */
export const requireBody = (file: string, text: string, header: string) => {
  const sought = `${header} with its body in braces`;

  return pipe(
    String.indexOf(text, header),
    Result.fromOption(() => {
      return cppUnreadable({
        file,
        found: `no ${header}`,
        sought,
      });
    }),
    Result.flatMap((start) => {
      return pipe(
        String.slice(text, start),
        String.indexOf('{'),
        Option.flatMap((offset) => {
          return bracketedAt(text, start + offset);
        }),
        Result.fromOption(() => {
          return cppUnreadable({
            file,
            found: `${header} with no braces that close after it`,
            sought,
          });
        }),
      );
    }),
  );
};

/**
 * The parts of a list between its commas, a comma inside brackets left in, each trimmed, an empty part left out.
 */
export const partsOf = (list: string) => {
  const depths = depthsOf(list);

  const cuts = pipe(
    String.split(list, ''),
    Array.filterMap((character, index) => {
      return Result.liftPredicate(
        index,
        () => {
          return character === ',' && depths[index] === 0;
        },
        Function.constVoid,
      );
    }),
  );

  return pipe(
    Array.zip([-1, ...cuts], [...cuts, list.length]),
    Array.filterMap(([from, to]) => {
      const part = pipe(list, String.slice(from + 1, to), String.trim);

      return Result.liftPredicate(part, String.isNonEmpty, Function.constVoid);
    }),
  );
};

/**
 * The arguments of every call of a function in a text, in order.
 */
export const callsOf = (text: string, name: string) => {
  return pipe(
    String.matchAll(text, new RegExp(`\\b${name}\\(`, 'gu')),
    Array.fromIterable,
    Array.filterMap((match) => {
      return pipe(
        Option.fromNullishOr(match.index),
        Option.flatMap((index) => {
          return bracketedAt(text, index + match[0].length - 1);
        }),
        Option.map(partsOf),
        Result.fromOption(Function.constVoid),
      );
    }),
  );
};

/**
 * A value of a `UENUM`: its enumerator, and the name a command carries it
 * by, which is its display name, or the enumerator's own where it gives none.
 */
export interface EnumValue {
  readonly enumerator: string;
  readonly name: string;
}

/**
 * The values of a `UENUM` of the stage's C++, in its order.
 */
export const requireEnumValues = (file: string, header: string, name: string) => {
  return Result.map(requireBody(file, header, `enum class ${name}`), (body) => {
    const code = pipe(body, String.replaceAll(/\/\*[\s\S]*?\*\//gu, ''), String.replaceAll(/\/\/.*$/gmu, ''));
    const values = groupsOf(code, /^\s*(?<enumerator>\w+)\s*(?:UMETA\((?:[^)]*\bDisplayName\s*=\s*"(?<displayName>[^"]*)")?[^)]*\))?\s*(?:=\s*[^,]+)?,?\s*$/gmu);

    return Array.map(values, ({ enumerator = '', displayName = enumerator }): EnumValue => {
      return {
        enumerator,
        name: displayName,
      };
    });
  });
};

/**
 * The names a command carries the values of a `UENUM` of the stage's C++ by, in its order.
 */
export const requireEnumNames = (file: string, header: string, name: string) => {
  return Result.map(
    requireEnumValues(file, header, name),
    Array.map((value) => {
      return value.name;
    }),
  );
};

/**
 * The texts of `TEXT("…")` literals in a text, in order.
 */
export const literalsOf = (text: string) => {
  return Array.map(groupsOf(text, /TEXT\("(?<value>[^"]*)"\)/gu), ({ value = '' }) => {
    return value;
  });
};
