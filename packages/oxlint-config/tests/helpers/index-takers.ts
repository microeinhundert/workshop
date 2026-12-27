import { Array, Effect, FileSystem, HashSet, Number, Option, Path, pipe, Record, Result, String, Tuple } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { type Overload, overloadsOfName } from '#src/features/helper-tables/lib/effect-overloads.ts';
import { type ModuleFile, type Resolve, scopeOf } from '#src/shared/lib/parsed-module.ts';
import { toolRun } from '#tests/helpers/tool-run.ts';
import { LINT_SHUTDOWN_GRACE, writeFixtures } from '#tests/helpers/wrapper-lint.ts';

/**
 * The name of a module the index of `effect` exports from the file of that name: `export * as Array from "./Array.ts"`.
 */
const EXPORTED_MODULE = /^export \* as (\w+) from "\.\/\1\.ts";$/gmu;

/**
 * The line of an error the type checker reports in the first fixture module.
 */
const PROBE_ERROR = /probe-0\.ts\((\d+),\d+\): error TS/gu;

/**
 * The lines of the probe before its first call.
 */
const PROBE_HEAD = ["import * as effect from 'effect';", 'declare const none: readonly never[];'];

/**
 * What the group of a pattern holds, for each of its matches in a text.
 */
const captured = (text: string, pattern: RegExp): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return Array.get(match, 1);
    }),
    Array.getSomes,
  );
};

/**
 * The folder of the declarations of the installed `effect`.
 */
const declarationsFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('effect/package.json')));
  const manifest = yield* path.fromFileUrl(url);

  return path.join(path.dirname(manifest), 'dist');
});

/**
 * The declarations of the main modules of the installed `effect`, by the name of the module.
 */
const moduleDeclarations = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* declarationsFolder;
  const index = yield* fileSystem.readFileString(path.join(folder, 'index.d.ts'));

  return yield* Effect.forEach(
    captured(index, EXPORTED_MODULE),
    (module) => {
      const declarations = path.join(folder, `${module}.d.ts`);

      return Effect.map(fileSystem.readFileString(declarations), (text): readonly [string, ModuleFile] => {
        return Tuple.make(module, {
          path: declarations,
          text,
        });
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * How the declarations of the main modules read one another: `./Array.ts` names `Array.d.ts` beside the importing file.
 */
const siblingResolver = (files: readonly ModuleFile[]): Resolve => {
  return (specifier) => {
    const name = pipe(specifier, String.replace(/^\.\//u, '/'), String.replace(/\.ts$/u, '.d.ts'));

    return Array.findFirst(files, ({ path }) => {
      return String.endsWith(path, name);
    });
  };
};

/**
 * Whether an overload takes an argument after its first that may be left out: an optional second parameter, or a rest.
 */
const takesFurtherArgument = ({ parameters }: Overload): boolean => {
  const isRest = Option.exists(Array.head(parameters), ({ rest }) => {
    return rest;
  });

  return (
    isRest ||
    Option.exists(Array.get(parameters, 1), ({ required }) => {
      return !required;
    })
  );
};

/**
 * The functions of a module whose last overload, the one the type checker infers a handed-on function from, takes a
 * further argument that may be left out, as `Module.name`.
 */
const candidatesOf = (module: string, file: ModuleFile, resolve: Resolve): readonly string[] => {
  const scope = scopeOf(file);

  return Array.filterMap(Record.toEntries(scope.exports), ([exported, local]) => {
    const last = Array.last(overloadsOfName(scope, local, resolve));

    if (Option.exists(last, takesFurtherArgument)) {
      return Result.succeed(`${module}.${exported}`);
    }

    return Result.failVoid;
  });
};

/**
 * What the type checker prints about a module that hands each of the given functions to `Array.map`, a line each.
 */
const typeCheckOf = Effect.fn('typeCheckOf')(function* (names: readonly string[]) {
  const path = yield* Path.Path;

  const calls = Array.map(names, (name, index) => {
    return `export const probe${index} = effect.Array.map(none, effect.${name});`;
  });

  const probes = yield* writeFixtures([Array.join([...PROBE_HEAD, ...calls, ''], '\n')]);
  const probe = yield* Effect.fromOption(Array.head(probes));

  const { stdout } = yield* toolRun(
    ChildProcess.make('effect-tsgo', ['tsc', '--noEmit', '--pretty', 'false', '-p', path.join(path.dirname(probe), 'tsconfig.json')], {
      cwd: path.resolve('.'),
      forceKillAfter: LINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return stdout;
}, Effect.scoped);

/**
 * The functions of the main modules of the installed `effect` that `Array.map` may be handed by name and that then get
 * the index as an argument that may be left out, without a type error, as `Module.name`: the declarations tell which
 * have such an argument, and the type checker, over a module that hands each of them to `Array.map`, which of them take
 * a number there.
 *
 * Not told: a function declared by a named type (`Filter.string`, `RegExp.RegExp`), whose overloads the declarations
 * do not write out; one whose further argument is optional only in an overload before the last; and what a subpath of
 * `effect`, a service or another package holds.
 */
export const functionsTakingIndex = Effect.gen(function* () {
  const modules = yield* moduleDeclarations;
  const resolve = siblingResolver(Array.map(modules, Tuple.get(1)));

  const candidates = Array.flatMap(modules, ([module, file]) => {
    return candidatesOf(module, file, resolve);
  });

  const report = yield* typeCheckOf(candidates);

  const refused = pipe(captured(report, PROBE_ERROR), Array.map(Number.parse), Array.getSomes, HashSet.fromIterable);

  return Array.filter(candidates, (_name, index) => {
    return !HashSet.has(refused, Array.length(PROBE_HEAD) + index + 1);
  });
});
