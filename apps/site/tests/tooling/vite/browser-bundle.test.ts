import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { bundleBrowserEntries, PURE_CONSTRUCTORS } from '@studio/vite-plugins/browser-bundle';
import { moduleName } from '@studio/vite-plugins/bundle-modules';
import { Array, Duration, Effect, MutableList, Order, Path, pipe, Record, Result, String, Tuple } from 'effect';
import { type BindingPattern, parseSync, type Program, Visitor } from 'oxc-parser';

import { BROWSER_ENTRIES } from '#tooling/vite/browser-bundle.ts';

/**
 * The Site's root, three folders above this file's folder.
 */
const SITE_ROOT = ['..', '..', '..'];

/**
 * How long the suite may take: each case builds the Site's browser bundle.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Every top-level declaration of the bundle named like a bare entry of `PURE_CONSTRUCTORS`, as `<name> <module>`, each
 * read and found to be a constructor that only builds a value (#930). The bundler takes every call of the name as free
 * of side effects, so a new declaration of one of these names, from a dependency or the Site, is reviewed and added here
 * before it ships, or the name leaves the list. Each here is a constructor of Effect's `Schema`, `Duration`, `DateTime` or
 * `Data` (a class factory for `TaggedError`), or its counterpart on the AST, a transformation or a time zone.
 */
const REVIEWED_DECLARATIONS = [
  'ArraySchema effect/dist/Schema.js',
  'Literal effect/dist/Schema.js',
  'Literal effect/dist/SchemaAST.js',
  'Literals effect/dist/Schema.js',
  'OptionFromOptionalKey effect/dist/Schema.js',
  'RedactedFromValue effect/dist/Schema.js',
  'Struct effect/dist/Schema.js',
  'TaggedError effect/dist/Data.js',
  'TaggedError effect/dist/Schema.js',
  'TaggedError effect/dist/internal/core.js',
  'Union effect/dist/Schema.js',
  'Union effect/dist/SchemaAST.js',
  'brand effect/dist/Schema.js',
  'decodeTo effect/dist/Schema.js',
  'decodeTo effect/dist/SchemaAST.js',
  'fromFormData effect/dist/Schema.js',
  'fromFormData effect/dist/SchemaTransformation.js',
  'fromJsonString effect/dist/Schema.js',
  'fromJsonString effect/dist/SchemaTransformation.js',
  'optionalKey effect/dist/Schema.js',
  'optionalKey effect/dist/SchemaAST.js',
  'seconds effect/dist/Duration.js',
  'toType effect/dist/Schema.js',
  'toType effect/dist/SchemaAST.js',
  'withConstructorDefault effect/dist/Schema.js',
  'withConstructorDefault effect/dist/SchemaAST.js',
  'withDecodingDefaultKey effect/dist/Schema.js',
  'zoneMakeNamedUnsafe effect/dist/DateTime.js',
  'zoneMakeNamedUnsafe effect/dist/internal/dateTime.js',
];

/**
 * The entries of `PURE_CONSTRUCTORS` that are bare names, which match any function the bundle declares under them.
 */
const BARE_NAMES = Array.filter(PURE_CONSTRUCTORS, (name) => {
  return !pipe(name, String.includes('.'));
});

/**
 * The bare name a declared identifier stands for, as the bundler renames a clash (`Union$1`).
 */
const bareName = (identifier: string) => {
  return pipe(identifier, String.replace(/\$\d+$/u, ''));
};

/**
 * The name a binding declares, when it is a plain identifier.
 */
const bindingName = (id: BindingPattern | null): readonly string[] => {
  if (id?.type !== 'Identifier') {
    return [];
  }

  return [id.name];
};

/**
 * The name a top-level function or class declares; none for any other statement.
 */
const functionOrClassName = (statement: Program['body'][number]): readonly string[] => {
  if (statement.type !== 'FunctionDeclaration' && statement.type !== 'ClassDeclaration') {
    return [];
  }

  return bindingName(statement.id);
};

/**
 * The names a module's top-level statements declare: its variables, functions and classes.
 */
const declaredNames = (program: Program): readonly string[] => {
  return Array.flatMap(program.body, (statement) => {
    if (statement.type !== 'VariableDeclaration') {
      return functionOrClassName(statement);
    }

    return Array.flatMap(statement.declarations, ({ id }) => {
      return bindingName(id);
    });
  });
};

/**
 * The objects named like a bare entry whose members a module calls (`Struct.map(…)`), which the bundler would take as
 * pure too, one entry per call.
 */
const memberCallObjects = (program: Program): readonly string[] => {
  const objects = MutableList.make<string>();

  new Visitor({
    CallExpression: ({ callee }) => {
      if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && Array.contains(BARE_NAMES, bareName(callee.object.name))) {
        MutableList.append(objects, callee.object.name);
      }
    },
  }).visit(program);

  return MutableList.takeAll(objects);
};

/**
 * The code of every module of the Site's browser bundle, before minifying, by its module name.
 */
const bundledModules = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = path.join(import.meta.dirname, ...SITE_ROOT);

  const { files } = yield* bundleBrowserEntries({
    define: {},
    entries: BROWSER_ENTRIES,
    keptOut: [],
    root,
  });

  const modules = Array.flatMap(files, (file) => {
    if (file.type !== 'chunk') {
      return [];
    }

    return Record.toEntries(file.modules);
  });

  return yield* Effect.forEach(
    modules,
    ([id, { code }]) => {
      return Effect.map(moduleName(root, id), (name) => {
        return Tuple.make(name, parseSync(name, code ?? '').program);
      });
    },
    {
      concurrency: 1,
    },
  );
});

layer(NodeServices.layer)('The browser bundle', (it) => {
  it.effect(
    'declares each bare name of the pure constructors only where it was reviewed as a constructor without side effects',
    () => {
      return Effect.gen(function* () {
        const modules = yield* bundledModules;

        const declarations = Array.flatMap(modules, ([name, program]) => {
          return Array.filterMap(declaredNames(program), (declared) => {
            if (!Array.contains(BARE_NAMES, bareName(declared))) {
              return Result.failVoid;
            }

            return Result.succeed(`${bareName(declared)} ${name}`);
          });
        });

        assert.deepStrictEqual(Array.sort(Array.dedupe(declarations), Order.String), REVIEWED_DECLARATIONS);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'calls no member of an object named like a bare name of the pure constructors, whose calls the bundler would drop too',
    () => {
      return Effect.gen(function* () {
        const modules = yield* bundledModules;

        const calls = Array.flatMap(modules, ([name, program]) => {
          return Array.map(memberCallObjects(program), (object) => {
            return `${object} ${name}`;
          });
        });

        assert.deepStrictEqual(calls, []);
      });
    },
    CASE_TIMEOUT,
  );
});
