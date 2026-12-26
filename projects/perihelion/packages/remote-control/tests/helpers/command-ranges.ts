import { Array, Match, Option, pipe, Record, Result, String, Struct } from 'effect';

import { COMMAND_RANGES_FILE, type Definitions, requireDefinitions, resolverOf, type StageSources } from '#tests/helpers/cpp-constants.ts';
import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { requirePaths, requireTexts, type Texts } from '#tests/helpers/cpp-paths.ts';
import { bracketedAt, callsOf, type Dictionary, groupsOf, partsOf, requireBody } from '#tests/helpers/cpp-text.ts';
import { type Declared, requireOwn } from '#tests/helpers/range-declarations.ts';

/**
 * What a function of `CommandRanges.cpp` binds: the paths of its texts, and the expression each of its numbers names
 * (a truss's `Count`).
 */
interface Bindings {
  readonly numbers: Dictionary<string>;
  readonly texts: Texts;
}

/**
 * A parameter of a function of the C++, by its type and its name.
 */
interface Parameter {
  readonly name: string;
  readonly type: string;
}

/**
 * What every function's body is read with: the text of `CommandRanges.cpp`, the helpers it holds that declare into the
 * table (`AddHead`), and the definitions of the C++.
 */
interface Reading {
  readonly commandRanges: string;
  readonly definitions: Definitions;
  readonly helpers: readonly string[];
}

/**
 * The bindings unchanged where the moving head passed is the one the check reads.
 */
const requireProfile = (bindings: Bindings, { name }: Parameter, argument: string) => {
  if (argument !== 'Personalities::Profile') {
    return Result.fail(
      cppUnreadable({
        file: COMMAND_RANGES_FILE,
        found: `${argument} as ${name}`,
        sought: `Personalities::Profile as ${name}, the one moving head the check reads`,
      }),
    );
  }

  return Result.succeed(bindings);
};

/**
 * The failure of a helper's parameter of a type the check does not bind.
 */
const unreadParameter = ({ name, type }: Parameter) => {
  return cppUnreadable({
    file: COMMAND_RANGES_FILE,
    found: `${name} of type ${type}`,
    sought: 'a helper parameter of type FString, FDeclared, FFixturePersonality, double or int32',
  });
};

/**
 * Binds one argument of a helper's call to its parameter: a text to the paths it names, a number to its expression
 * (evaluated where the helper's body names it), the moving head only where it is the one the check reads, and a
 * declaration to nothing, since `Declare()`'s own body makes it.
 */
const requireBinding = (bindings: Bindings, [parameter, argument]: readonly [Parameter, string], callerTexts: Texts): Result.Result<Bindings, CppUnreadable> => {
  return Match.value(parameter.type).pipe(
    Match.when(String.includes('FString'), () => {
      return Result.map(requirePaths(argument, callerTexts), (paths) => {
        return Struct.assign(bindings, {
          texts: Record.set(bindings.texts, parameter.name, paths),
        });
      });
    }),
    Match.when(String.includes('FDeclared'), () => {
      return Result.succeed(bindings);
    }),
    Match.when(String.includes('FFixturePersonality'), () => {
      return requireProfile(bindings, parameter, argument);
    }),
    Match.whenOr(String.includes('double'), String.includes('int32'), () => {
      return Result.succeed(
        Struct.assign(bindings, {
          numbers: Record.set(bindings.numbers, parameter.name, argument),
        }),
      );
    }),
    Match.orElse(() => {
      return Result.fail(unreadParameter(parameter));
    }),
  );
};

/**
 * The bindings of one call of a helper, each argument after the table bound to its parameter, over the caller's
 * numbers, which an argument may name.
 */
const requireBindings = (parameters: readonly Parameter[], call: readonly string[], caller: Bindings) => {
  const initial: Result.Result<Bindings, CppUnreadable> = Result.succeed({
    numbers: caller.numbers,
    texts: {},
  });

  return Array.reduce(Array.zip(parameters, Array.drop(call, 1)), initial, (result, pair) => {
    return Result.flatMap(result, (bindings) => {
      return requireBinding(bindings, pair, caller.texts);
    });
  });
};

/**
 * The parameters of a helper of `CommandRanges.cpp` after its table, by their types and names.
 */
const requireParameters = (text: string, helper: string) => {
  const header = `void ${helper}(`;

  return pipe(
    String.indexOf(text, header),
    Option.flatMap((start) => {
      return bracketedAt(text, start + header.length - 1);
    }),
    Option.map((list) => {
      return Array.map(Array.drop(partsOf(list), 1), (part): Parameter => {
        const words = String.split(part, ' ');

        return {
          name: Array.lastNonEmpty(words),
          type: Array.join(Array.dropRight(words, 1), ' '),
        };
      });
    }),
    Result.fromOption(() => {
      return cppUnreadable({
        file: COMMAND_RANGES_FILE,
        found: `${header} with no brackets that close after it`,
        sought: `the parameters of ${header}…)`,
      });
    }),
  );
};

/**
 * Reads every declaration a function's body makes, in the bindings given.
 */
type Declare = (body: string, bindings: Bindings, reading: Reading) => Result.Result<readonly Declared[], CppUnreadable>;

/**
 * A helper of the guard, by its name, with what its body is read with and by.
 */
interface Helper {
  readonly name: string;
  readonly reading: Reading;
  readonly requireDeclared: Declare;
}

/**
 * The declarations of every call a body makes of a helper, the helper's body read with each call's arguments bound to
 * its parameters.
 */
const requireHelped = ({ name, reading, requireDeclared }: Helper, body: string, caller: Bindings) => {
  const calls = callsOf(body, name);

  if (Array.isReadonlyArrayEmpty(calls)) {
    return Result.succeed([]);
  }

  return Result.gen(function* () {
    const held = yield* requireBody(COMMAND_RANGES_FILE, reading.commandRanges, `void ${name}(`);
    const parameters = yield* requireParameters(reading.commandRanges, name);

    const made = Array.map(calls, (call) => {
      return Result.flatMap(requireBindings(parameters, call, caller), (bound) => {
        return requireDeclared(held, bound, reading);
      });
    });

    return Array.flatten(yield* Result.all(made));
  });
};

/**
 * Every declaration a function's body makes, itself and through the helpers it calls.
 */
const requireDeclared: Declare = (body, bindings, reading) => {
  return Result.gen(function* () {
    const texts = yield* requireTexts(body, bindings.texts);

    const caller: Bindings = {
      numbers: bindings.numbers,
      texts,
    };

    const own = yield* requireOwn(body, {
      resolve: resolverOf(reading.definitions, bindings.numbers),
      texts,
    });

    const helped = Array.map(reading.helpers, (name) => {
      const helper: Helper = {
        name,
        reading,
        requireDeclared,
      };

      return requireHelped(helper, body, caller);
    });

    return [...own, ...Array.flatten(yield* Result.all(helped))];
  });
};

/**
 * Every field the stage's guard declares, read from `CommandRanges.cpp` with the constants of the headers it names:
 * `Declare()`'s own declarations and those of each helper it calls with a table (`AddEffect`, `AddHead`, `AddTruss`),
 * and of those a helper calls in turn (`AddNumbers`). Fails, naming what it could not read, where the C++ takes a form
 * the check does not know.
 */
export const requireDeclaredFields = (sources: StageSources) => {
  return Result.gen(function* () {
    const definitions = yield* requireDefinitions(sources);
    const body = yield* requireBody(COMMAND_RANGES_FILE, sources.commandRanges, 'TArray<FDeclared> Declare()');

    const helpers = Array.map(groupsOf(sources.commandRanges, /void (?<name>\w+)\(TArray<FDeclared>& Table/gu), ({ name = '' }) => {
      return name;
    });

    return yield* requireDeclared(
      body,
      {
        numbers: {},
        texts: {},
      },
      {
        commandRanges: sources.commandRanges,
        definitions,
        helpers,
      },
    );
  });
};
