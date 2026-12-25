import { Array, Function, Match, Option, pipe, Record, Result, String, Struct } from 'effect';

import { COMMAND_RANGES_FILE, type Definitions, requireDefinitions, resolverOf, type StageSources } from '#tests/helpers/cpp-constants.ts';
import { requireValue, type Resolve } from '#tests/helpers/cpp-expression.ts';
import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { requirePaths, requireTexts, type Texts } from '#tests/helpers/cpp-paths.ts';
import { bracketedAt, callsOf, type Dictionary, groupsOf, partsOf, requireBody } from '#tests/helpers/cpp-text.ts';

/**
 * A field of a command the stage's guard declares in `CommandRanges.cpp`, by its path from the function's name
 * (`SetFixtures.Command.Fixtures[].Parameters.Pan`): one ranged from its lowest to its highest value, one that takes
 * any finite number (the stage wraps it), a head's index within the group its entry names, a colour preset's name, or
 * one refused.
 */
export type Declared =
  | {
      readonly highest: number;
      readonly kind: 'ranged';
      readonly lowest: number;
      readonly path: string;
    }
  | {
      readonly kind: 'group-index' | 'preset-name' | 'refused' | 'wrapped';
      readonly path: string;
    };

/**
 * A kind of declaration and the C++ function that makes it.
 */
interface Declaration {
  readonly kind: Declared['kind'];
  readonly maker: string;
}

/**
 * Every kind of declaration of `CommandRanges.cpp`.
 */
const DECLARATIONS: readonly Declaration[] = [
  { kind: 'ranged', maker: 'Ranged' },
  { kind: 'wrapped', maker: 'Wrapped' },
  { kind: 'group-index', maker: 'GroupIndex' },
  { kind: 'preset-name', maker: 'PresetName' },
  { kind: 'refused', maker: 'Refused' },
];

/**
 * What a function of `CommandRanges.cpp` binds: the paths of its texts, and the expression each of its numbers names
 * (a truss's `Count`).
 */
interface Bindings {
  readonly numbers: Dictionary<string>;
  readonly texts: Texts;
}

/**
 * Where a function's declarations are read: the paths its texts name and the resolver of its numbers.
 */
interface Scope {
  readonly resolve: Resolve;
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
 * What a helper's calls are read with: `Declare()`'s body and texts, and the definitions of the C++.
 */
interface Caller {
  readonly body: string;
  readonly definitions: Definitions;
  readonly texts: Texts;
}

/**
 * The argument of a call at an index, empty where the call has none.
 */
const argumentAt = (call: readonly string[], index: number) => {
  return Option.getOrElse(Array.get(call, index), Function.constant(''));
};

/**
 * The ranged declarations of one call of `Ranged`, its bounds evaluated.
 */
const requireRanged = (paths: readonly string[], call: readonly string[], resolve: Resolve) => {
  /**
   * The value of the bound the call's argument at an index names.
   */
  const requireBound = (index: number) => {
    return requireValue(
      {
        file: COMMAND_RANGES_FILE,
        text: argumentAt(call, index),
      },
      resolve,
    );
  };

  const bounds = Result.all([requireBound(1), requireBound(2)]);

  return Result.map(bounds, ([lowest, highest]) => {
    return Array.map(paths, (path): Declared => {
      return {
        highest,
        kind: 'ranged',
        lowest,
        path,
      };
    });
  });
};

/**
 * The declarations of one call of `Wrapped`, `GroupIndex`, `PresetName` or `Refused`.
 */
const unrangedAt = (paths: readonly string[], kind: Exclude<Declared['kind'], 'ranged'>) => {
  return Array.map(paths, (path): Declared => {
    return {
      kind,
      path,
    };
  });
};

/**
 * The declarations of one call of a declaration's maker, a path for each its pattern names.
 */
const requireCall = ({ kind }: Declaration, call: readonly string[], scope: Scope) => {
  return Result.flatMap(requirePaths(argumentAt(call, 0), scope.texts), (paths) => {
    return Match.value(kind).pipe(
      Match.when('ranged', () => {
        return requireRanged(paths, call, scope.resolve);
      }),
      Match.when(Match.is('wrapped', 'group-index', 'preset-name', 'refused'), (unranged) => {
        return Result.succeed(unrangedAt(paths, unranged));
      }),
      Match.exhaustive,
    );
  });
};

/**
 * Every declaration a function's body makes, its paths and bounds read in the bindings given.
 */
const requireDeclared = (body: string, bindings: Bindings, definitions: Definitions) => {
  return Result.flatMap(requireTexts(body, bindings.texts), (texts) => {
    const scope: Scope = {
      resolve: resolverOf(definitions, bindings.numbers),
      texts,
    };

    const calls = Array.flatMap(DECLARATIONS, (declaration) => {
      return Array.map(callsOf(body, declaration.maker), (call) => {
        return requireCall(declaration, call, scope);
      });
    });

    return Result.map(Result.all(calls), Array.flatten);
  });
};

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
    sought: 'a helper parameter of type FString, FDeclared, FFixturePersonality or int32',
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
    Match.when(String.includes('int32'), () => {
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
 * The bindings of one call of a helper, each argument after the table bound to its parameter.
 */
const requireBindings = (parameters: readonly Parameter[], call: readonly string[], callerTexts: Texts) => {
  const initial: Result.Result<Bindings, CppUnreadable> = Result.succeed({
    numbers: {},
    texts: {},
  });

  return Array.reduce(Array.zip(parameters, Array.drop(call, 1)), initial, (result, pair) => {
    return Result.flatMap(result, (bindings) => {
      return requireBinding(bindings, pair, callerTexts);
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
 * The declarations of every call `Declare()` makes of one helper (`AddHead`), the helper's body read with each call's
 * arguments bound to its parameters.
 */
const requireHelper = (helper: string, commandRanges: string, caller: Caller) => {
  return Result.gen(function* () {
    const body = yield* requireBody(COMMAND_RANGES_FILE, commandRanges, `void ${helper}(`);
    const parameters = yield* requireParameters(commandRanges, helper);

    const calls = Array.map(callsOf(caller.body, helper), (call) => {
      return Result.flatMap(requireBindings(parameters, call, caller.texts), (bindings) => {
        return requireDeclared(body, bindings, caller.definitions);
      });
    });

    return Array.flatten(yield* Result.all(calls));
  });
};

/**
 * Every field the stage's guard declares, read from `CommandRanges.cpp` with the constants of the headers it names:
 * `Declare()`'s own declarations and those of each helper it calls with a table (`AddEffect`, `AddHead`, `AddTruss`).
 * Fails, naming what it could not read, where the C++ takes a form the check does not know.
 */
export const requireDeclaredFields = (sources: StageSources) => {
  return Result.gen(function* () {
    const definitions = yield* requireDefinitions(sources);
    const body = yield* requireBody(COMMAND_RANGES_FILE, sources.commandRanges, 'TArray<FDeclared> Declare()');
    const texts = yield* requireTexts(body, {});

    const own = yield* requireDeclared(
      body,
      {
        numbers: {},
        texts,
      },
      definitions,
    );

    const helpers = Array.map(groupsOf(sources.commandRanges, /void (?<name>\w+)\(TArray<FDeclared>& Table/gu), ({ name = '' }) => {
      return requireHelper(name, sources.commandRanges, {
        body,
        definitions,
        texts,
      });
    });

    return [...own, ...Array.flatten(yield* Result.all(helpers))];
  });
};
