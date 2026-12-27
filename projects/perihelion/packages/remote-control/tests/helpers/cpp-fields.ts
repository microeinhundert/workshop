import { Array, Function, Match, Option, pipe, Record, Result, String } from 'effect';

import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { type Dictionary, groupsOf } from '#tests/helpers/cpp-text.ts';

/**
 * The headers that declare the stage actor's functions and the structs of their commands, as a failure names them.
 */
export const COMMAND_STRUCTS_FILE = 'Public/Perihelion*.h';

/**
 * A number of a command as the stage's C++ declares it, by its path from the function's name
 * (`SetFixtures.Command.Fixtures[].Parameters.Pan`), and whether its type holds whole numbers alone: the guard refuses
 * a fraction for such a field.
 */
export interface CppNumber {
  readonly isWhole: boolean;
  readonly path: string;
}

/**
 * A type of the C++ at a path of a command, and the text of the value a property of it starts with, empty where the
 * C++ gives none.
 */
interface Place {
  readonly initial?: string;
  readonly path: string;
  readonly type: string;
}

/**
 * The value the stage takes for a plain property of a command that a request leaves out, by the property's path.
 */
export interface CppInitial {
  readonly initial: string;
  readonly path: string;
}

/**
 * Reads the numbers a type holds at a path.
 */
type Reader = (place: Place) => Result.Result<readonly CppNumber[], CppUnreadable>;

/**
 * The numbers of a type that holds none.
 */
const NO_NUMBERS: readonly CppNumber[] = [];

/**
 * The bodies of the structs a text declares, by their names, each after the body of the struct it derives from.
 */
const structsOf = (text: string): Dictionary<string> => {
  const declared = groupsOf(text, /struct PERIHELION_API (?<name>F\w+)(?: : public (?<base>F\w+))?\s*\{(?<body>[\s\S]*?)\n\};/gu);

  const own: Dictionary<string> = Record.fromEntries(
    Array.map(declared, ({ body = '', name = '' }) => {
      return [name, body];
    }),
  );

  return Record.fromEntries(
    Array.map(declared, ({ base = '', body = '', name = '' }) => {
      return [name, String.concat(own[base] ?? '', body)];
    }),
  );
};

/**
 * The properties a struct's body declares, each its type at its path with the value it starts with.
 */
const placesOf = (body: string, path: string) => {
  return Array.map(groupsOf(body, /UPROPERTY\([^)]*\)\s*(?<type>[\w<>]+)\s+(?<name>\w+)\s*(?:=\s*(?<initial>[^;]*))?;/gu), ({ initial = '', name = '', type = '' }): Place => {
    return {
      initial,
      path: `${path}.${name}`,
      type,
    };
  });
};

/**
 * A number at a path.
 */
const numberAt = (path: string, isWhole: boolean): CppNumber => {
  return {
    isWhole,
    path,
  };
};

/**
 * The numbers of a type that is a number, a yes or no, a text or an enum, none where it is another.
 */
const plainNumbers = ({ path, type }: Place): Option.Option<readonly CppNumber[]> => {
  return Match.value(type).pipe(
    Match.when(Match.is('double', 'float'), () => {
      return [numberAt(path, false)];
    }),
    Match.when(Match.is('int32', 'uint8'), () => {
      return [numberAt(path, true)];
    }),
    Match.whenOr('bool', 'FString', String.startsWith('EPerihelion'), Function.constant(NO_NUMBERS)),
    Match.option,
  );
};

/**
 * The path of the values a type that holds another writes: an array's by `[]`, an optional's its own.
 */
const heldPath = (path: string, outer: string) => {
  if (outer !== 'TArray') {
    return path;
  }

  return `${path}[]`;
};

/**
 * The type an optional or a list holds, at the path its values are written at, none where the type is neither.
 */
const innerPlace = ({ path, type }: Place): Option.Option<Place> => {
  const wrapper = Array.head(groupsOf(type, /^(?<outer>TOptional|TArray)<(?<inner>\w+)>$/gu));

  return Option.map(wrapper, ({ inner = '', outer = '' }) => {
    return {
      path: heldPath(path, outer),
      type: inner,
    };
  });
};

/**
 * Reads the numbers of a struct, each property by the reader. A type that is no struct of the stage fails, since it
 * could hold a number.
 */
const requireStructNumbers = ({ path, type }: Place, structs: Dictionary<string>, read: Reader) => {
  return pipe(
    Result.fromNullishOr(structs[type], () => {
      return cppUnreadable({
        file: COMMAND_STRUCTS_FILE,
        found: `the type ${type}`,
        sought: `a number, a bool, a text, an enum or a struct of the stage at ${path}`,
      });
    }),
    Result.flatMap((body) => {
      return Result.all(Array.map(placesOf(body, path), read));
    }),
    Result.map(Array.flatten),
  );
};

/**
 * The reader of the types of the stage's commands, whose structs the dictionary holds.
 */
const readerOf = (structs: Dictionary<string>): Reader => {
  /**
   * Reads a type: a plain one, what an optional or a list holds, or a struct.
   */
  const read: Reader = (place) => {
    return Option.match(plainNumbers(place), {
      onNone: () => {
        return Option.match(innerPlace(place), {
          onNone: () => {
            return requireStructNumbers(place, structs, read);
          },
          onSome: read,
        });
      },
      onSome: Result.succeed,
    });
  };

  return read;
};

/**
 * The command a function of the stage actor takes, read from the headers' text by the function's declaration.
 */
const requireCommandPlace = (text: string, functionName: string) => {
  return pipe(
    Array.head(groupsOf(text, new RegExp(`(?:void|FPerihelionAnswer) ${functionName}\\(const (?<type>F\\w+)& Command\\);`, 'gu'))),
    Result.fromOption(() => {
      return cppUnreadable({
        file: COMMAND_STRUCTS_FILE,
        found: `no declaration of ${functionName} with a Command`,
        sought: `the struct ${functionName} takes`,
      });
    }),
    Result.map(({ type = '' }): Place => {
      return {
        path: `${functionName}.Command`,
        type,
      };
    }),
  );
};

/**
 * The numbers of the command a function of the stage actor takes, read from the headers' text by the function's
 * declaration and the structs it leads to.
 */
export const requireCommandNumbers = (text: string, functionName: string) => {
  return Result.flatMap(requireCommandPlace(text, functionName), readerOf(structsOf(text)));
};

/**
 * The values the plain properties at a place and below it start with, none for a property the C++ gives none.
 */
const initialsAt = (place: Place, structs: Dictionary<string>): readonly CppInitial[] => {
  const { initial = '', path, type } = Option.getOrElse(innerPlace(place), Function.constant(place));
  const body = Option.fromNullishOr(structs[type]);

  return Option.match(body, {
    onNone: () => {
      if (String.isEmpty(initial)) {
        return [];
      }

      return [
        {
          initial,
          path,
        },
      ];
    },
    onSome: (text) => {
      return Array.flatMap(placesOf(text, path), (inner) => {
        return initialsAt(inner, structs);
      });
    },
  });
};

/**
 * The value the stage takes for each plain property of a function's command that a request leaves out, as the C++
 * writes it (`2.8`, `true`, `EPerihelionView::Floor`).
 */
export const requireCommandInitials = (text: string, functionName: string) => {
  return Result.map(requireCommandPlace(text, functionName), (place) => {
    return initialsAt(place, structsOf(text));
  });
};
