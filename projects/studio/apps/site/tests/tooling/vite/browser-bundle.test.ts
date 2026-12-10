import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { bundleBrowserEntries, type BundleFile, PURE_CONSTRUCTORS } from '@microeinhundert/studio-vite-plugins/browser-bundle';
import { moduleName } from '@microeinhundert/studio-vite-plugins/bundle-modules';
import { Array, Context, Duration, Effect, FileSystem, Layer, Match, MutableList, Order, Path, pipe, Record, Result, String, Tuple } from 'effect';
import { type BindingPattern, type Expression, parseSync, type Program, Visitor } from 'oxc-parser';

import { BROWSER_ENTRIES } from '#tooling/vite/browser-bundle.ts';

/**
 * The Site's root, three folders above this file's folder.
 */
const SITE_ROOT = ['..', '..', '..'];

/**
 * How long building the Site's browser bundle, which every case of the suite reads, may take.
 */
const BUILD_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * How long the case that parses the source of every module the bundle holds may take, in milliseconds: about 4.5 s
 * alone, so Vitest's default of 5 s fails it on a machine loaded by other suites (#1062).
 */
const SOURCE_SCAN_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The Site's browser bundle: the files the build emits and the Site's root, which names their modules.
 */
interface BuiltBundle {
  readonly files: readonly BundleFile[];
  readonly root: string;
}

/**
 * The Site's browser bundle, built once for every case of the suite.
 */
class SiteBundle extends Context.Service<SiteBundle, BuiltBundle>()('@microeinhundert/studio-site/tests/tooling/vite/browser-bundle.test/SiteBundle') {}

/**
 * Builds the Site's browser bundle once, as the Worker embeds it.
 */
const siteBundleLayer = Layer.effect(
  SiteBundle,
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const root = path.join(import.meta.dirname, ...SITE_ROOT);

    const { files } = yield* bundleBrowserEntries({
      define: {},
      entries: BROWSER_ENTRIES,
      keptOut: [],
      root,
    });

    const bundle: BuiltBundle = {
      files,
      root,
    };

    return bundle;
  }),
);

/**
 * Every top-level declaration of the bundle named like a bare entry of `PURE_CONSTRUCTORS`, as `<name> <module>`, each
 * read and found to be a constructor that only builds a value (#930). The bundler takes every call of the name as free
 * of side effects, so a new declaration of one of these names, from a dependency or the Site, is reviewed and added
 * here before it ships, or the name leaves the list. Each here is a constructor of Effect's `Schema`, `Duration`,
 * `DateTime` or `Data` (a class factory for `TaggedError`), or its counterpart on the AST, a transformation or a time
 * zone, `flow` of Effect's `Function`, which only composes functions, or one of the Site's schema helpers
 * (`addressedInput`, `shownInput`), which only build a struct schema from their arguments (#931).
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
  'addressedInput src/shared/model/identifiers.ts',
  'brand effect/dist/Schema.js',
  'decodeTo effect/dist/Schema.js',
  'decodeTo effect/dist/SchemaAST.js',
  'flow effect/dist/Function.js',
  'fromFormData effect/dist/Schema.js',
  'fromFormData effect/dist/SchemaTransformation.js',
  'fromJsonString effect/dist/Schema.js',
  'fromJsonString effect/dist/SchemaTransformation.js',
  'optionalKey effect/dist/Schema.js',
  'optionalKey effect/dist/SchemaAST.js',
  'seconds effect/dist/Duration.js',
  'shownInput src/features/generations/model/shown-input.ts',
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
 * The name a call's callee goes by in the source: a function's name (`Struct`), or a member of an object named by an
 * identifier, as `<object>.<member>` (`Option.match`); none for any other callee.
 */
const calleeNames = (callee: Expression): readonly string[] => {
  return Match.value(callee).pipe(
    Match.discriminators('type')({
      Identifier: ({ name }) => {
        return [name];
      },
      MemberExpression: ({ object, property }) => {
        if (object.type !== 'Identifier' || property.type !== 'Identifier') {
          return [];
        }

        return [`${object.name}.${property.name}`];
      },
    }),
    Match.orElse(Array.empty<string>),
  );
};

/**
 * Whether the bundler takes a callee as free of side effects with `pure` as its pure functions: the callee is named in
 * it, or is a member of an object whose bare name is in it (a listed name covers its members' calls).
 */
const isTakenAsPure = (pure: readonly string[], callee: string) => {
  return Array.contains(pure, callee) || Array.contains(pure, pipe(callee, String.split('.'), Array.headNonEmpty));
};

/**
 * The calls of a module's source made for their side effects alone (a statement whose result nothing reads) that the
 * bundler would drop with `pure` as its pure functions, as the names of their callees, one entry per call. Listing
 * `Option` dropped every `Option.match(…, { onSome: … })` statement of `@microeinhundert/studio-ui`, among them the one
 * that lifts the page's `inert` when a modal closes (`modal/inert-page.ts`), so the Snapshot Finder's notices dialog no
 * longer gave focus back to its button (#938).
 */
const droppedStatements = (program: Program, pure: readonly string[]): readonly string[] => {
  const calls = MutableList.make<string>();

  new Visitor({
    ExpressionStatement: ({ expression }) => {
      if (expression.type !== 'CallExpression') {
        return;
      }

      Array.forEach(calleeNames(expression.callee), (callee) => {
        if (isTakenAsPure(pure, callee)) {
          MutableList.append(calls, callee);
        }
      });
    },
  }).visit(program);

  return MutableList.takeAll(calls);
};

/**
 * The source of every module of the Site's browser bundle that is a file, the Site's or a dependency's, by its module
 * name: what the bundler reads, before it resolves a namespace's members to their own names.
 */
const bundledSources = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const { files, root } = yield* SiteBundle;

  const ids = Array.flatMap(files, (file) => {
    if (file.type !== 'chunk') {
      return [];
    }

    return Array.filter(file.moduleIds, (id) => {
      return /^\/[^?\0]+\.[cm]?[jt]s$/u.test(id);
    });
  });

  return yield* Effect.forEach(
    ids,
    (id) => {
      return Effect.all([moduleName(root, id), fileSystem.readFileString(id)], {
        concurrency: 1,
      }).pipe(
        Effect.map(([name, source]) => {
          return Tuple.make(name, parseSync(id, source).program);
        }),
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The code of every module of the Site's browser bundle, before minifying, by its module name.
 */
const bundledModules = Effect.gen(function* () {
  const { files, root } = yield* SiteBundle;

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

layer(Layer.provideMerge(siteBundleLayer, NodeServices.layer), {
  timeout: BUILD_TIMEOUT,
})('The browser bundle', (it) => {
  it.effect('declares each bare name of the pure constructors only where it was reviewed as a constructor without side effects', () => {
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
  });

  it.effect('calls no member of an object named like a bare name of the pure constructors, whose calls the bundler would drop too', () => {
    return Effect.gen(function* () {
      const modules = yield* bundledModules;

      const calls = Array.flatMap(modules, ([name, program]) => {
        return Array.map(memberCallObjects(program), (object) => {
          return `${object} ${name}`;
        });
      });

      assert.deepStrictEqual(calls, []);
    });
  });

  it.effect(
    'makes no call for its side effects alone that the pure constructors would drop, in the source of any module it holds',
    () => {
      return Effect.gen(function* () {
        const sources = yield* bundledSources;

        const dropped = Array.flatMap(sources, ([name, program]) => {
          return Array.map(droppedStatements(program, PURE_CONSTRUCTORS), (callee) => {
            return `${callee} ${name}`;
          });
        });

        assert.deepStrictEqual(dropped, []);
      });
    },
    SOURCE_SCAN_TIMEOUT,
  );

  it.effect('would drop the Option.match statements that give focus back if Option were a pure constructor', () => {
    return Effect.gen(function* () {
      const sources = yield* bundledSources;

      const dropped = Array.flatMap(sources, ([name, program]) => {
        return Array.map(droppedStatements(program, [...PURE_CONSTRUCTORS, 'Option']), (callee) => {
          return `${callee} ${name}`;
        });
      });

      assert.include(dropped, 'Option.match ../../packages/ui/src/shared/ui/modal/inert-page.ts');
      assert.include(dropped, 'Option.match ../../packages/ui/src/shared/ui/virtual-grid/focus-cell.ts');
    });
  });
});
