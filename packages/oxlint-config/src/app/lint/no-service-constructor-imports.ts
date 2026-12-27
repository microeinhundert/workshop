import { Array, Function, HashSet, Match, Option, pipe, Predicate, Record, String, Tuple } from 'effect';
import type { CallExpression, Expression, MemberExpression } from 'oxc-parser';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_FN_CONSTRUCTORS } from '../../shared/lib/effect/effect-fn-body.ts';
import { localModule } from '../../shared/lib/local-module.ts';
import { importedName } from '../../shared/lib/module-imports.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { definitionsOf, type Scope, scopeOf } from '../../shared/lib/parsed-module.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The Effect modules whose constructors build a service as a value: `Effect.gen(…)`, `Layer.effect(…)`.
 */
const SERVICE_MODULES = HashSet.make('Effect', 'Layer');

/**
 * The constructors of `Effect` that make a function returning an Effect rather than an Effect, by their qualified
 * names: what they build takes its input as parameters, so the module that has the input calls it.
 */
const FUNCTION_BUILDERS = HashSet.fromIterable(EFFECT_FN_CONSTRUCTORS);

/**
 * The Effect module a local name of a module stands for: `Effect` for `import { Effect } from 'effect'` and for
 * `import * as Effect from 'effect/Effect'`.
 */
const effectModuleOf = (scope: Scope, local: string): Option.Option<string> => {
  return Option.flatMap(Record.get(scope.imports, local), ({ imported, specifier }) => {
    return Match.value(specifier).pipe(
      Match.when('effect', () => {
        return Option.some(imported);
      }),
      Match.orElse(() => {
        return pipe(
          specifier,
          String.replace(/^effect\//u, ''),
          Option.liftPredicate(() => {
            return imported === '*' && pipe(specifier, String.startsWith('effect/'));
          }),
        );
      }),
    );
  });
};

/**
 * A constructor of an Effect module as a callee names it.
 */
interface ModuleConstructor {
  readonly builder: string;
  readonly module: string;
}

/**
 * The constructor a name imported from a module of `effect` stands for: `Effect.gen` for
 * `import { gen } from 'effect/Effect'`, under whatever local name.
 */
const namedConstructorOf = (scope: Scope, local: string): Option.Option<ModuleConstructor> => {
  return pipe(
    Record.get(scope.imports, local),
    Option.filter(({ imported, specifier }) => {
      return imported !== '*' && pipe(specifier, String.startsWith('effect/'));
    }),
    Option.map(({ imported, specifier }) => {
      return {
        builder: imported,
        module: pipe(specifier, String.replace(/^effect\//u, '')),
      };
    }),
  );
};

/**
 * The constructor a member of an Effect module stands for (`Effect.gen`, `Layer.effect`), none for a member of
 * anything else.
 */
const memberConstructorOf = (scope: Scope, member: MemberExpression): Option.Option<ModuleConstructor> => {
  if (member.computed || member.object.type !== 'Identifier') {
    return Option.none();
  }

  const builder = member.property.name;

  return Option.map(effectModuleOf(scope, member.object.name), (module) => {
    return {
      builder,
      module,
    };
  });
};

/**
 * The constructor of an Effect module a callee names: a member of the module (`Effect.gen`, `Layer.effect`) or a name
 * imported from it (`gen`).
 */
const constructorOf = (scope: Scope, callee: Expression): Option.Option<ModuleConstructor> => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return namedConstructorOf(scope, identifier.name);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return memberConstructorOf(scope, member);
    }),
    Match.orElse(Option.none<ModuleConstructor>),
  );
};

/**
 * Whether a callee is a constructor of an Effect value of `Effect` or `Layer` (`Effect.gen`, `Layer.effect`), not a
 * builder of a function (`Effect.fn`).
 */
const isServiceModuleConstructor = (scope: Scope, callee: Expression): boolean => {
  return Option.exists(constructorOf(scope, callee), ({ builder, module }) => {
    return HashSet.has(SERVICE_MODULES, module) && !HashSet.has(FUNCTION_BUILDERS, `${module}.${builder}`);
  });
};

/**
 * The subject of a pipe, the value its steps start from: the object of a `pipe` method (`effect.pipe(…)`) or the first
 * argument of `pipe` of `effect` (`pipe(effect, …)`); none for any other call.
 */
const pipeSubject = (scope: Scope, call: CallExpression): Option.Option<Expression> => {
  const { callee } = call;

  if (callee.type === 'MemberExpression' && !callee.computed && callee.property.name === 'pipe') {
    return Option.some(callee.object);
  }

  if (callee.type !== 'Identifier' || !Option.contains(effectModuleOf(scope, callee.name), 'pipe')) {
    return Option.none();
  }

  return pipe(
    Array.head(call.arguments),
    Option.filter((argument) => {
      return argument.type !== 'SpreadElement';
    }),
  );
};

/**
 * Whether an expression builds an Effect value with `Effect` or `Layer`, also in parentheses and TypeScript wrappers
 * and as the subject of a pipe, whose steps keep it an Effect built from the context.
 */
const buildsService = (scope: Scope, expression: Expression): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', (wrapper) => {
      return buildsService(scope, wrapper.expression);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.match(pipeSubject(scope, call), {
        onNone: () => {
          return isServiceModuleConstructor(scope, call.callee);
        },
        onSome: (subject) => {
          return buildsService(scope, subject);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an export of a module is a service constructor: a constant whose value is an Effect built with `Effect` or
 * `Layer` (`export const makeIssueService = Effect.gen(…)`), which takes nothing but the context. A function (a pure
 * `makeLexer`, or an `Effect.fn` that builds a service from a value it is passed) is none.
 */
const isServiceConstructorOf = (scope: Scope, name: string): boolean => {
  return Option.exists(Record.get(scope.exports, name), (local) => {
    return Array.some(definitionsOf(scope, local), (definition) => {
      if (definition.type !== 'VariableDeclarator' || Predicate.isNull(definition.init)) {
        return false;
      }

      return buildsService(scope, definition.init);
    });
  });
};

/**
 * Whether the export a file imports by name from a module of its own package is a service constructor; none of a
 * module that cannot be read counts.
 */
const isServiceConstructorExport = (filename: string, specifier: string, name: string): boolean => {
  return Option.exists(localModule(filename, specifier), (file) => {
    return isServiceConstructorOf(scopeOf(file), name);
  });
};

/**
 * Name of an Effect service constructor: `make` followed by a capitalized capability name. Only a name its module
 * defines as a service constructor counts (`isServiceConstructorExport`); a pure `makeLexer` does not.
 */
const SERVICE_CONSTRUCTOR_NAME = /^make[A-Z]/u;

/**
 * Test and spec module file names, which may build services directly.
 */
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;

/**
 * The prefixes of a specifier that names a module of the importing package: a relative path, or one of the package's
 * subpath imports (`#src/`, `#tests/`).
 */
const PACKAGE_LOCAL_PREFIXES = ['./', '../', '#'];

/**
 * Whether an import specifier refers to a module of this package rather than to another package.
 */
const isPackageLocalSource = (source: string): boolean => {
  return Array.some(PACKAGE_LOCAL_PREFIXES, (prefix) => {
    return pipe(source, String.startsWith(prefix));
  });
};

/**
 * Whether a name is a service constructor's.
 */
const isServiceConstructorName = (name: string): boolean => {
  return SERVICE_CONSTRUCTOR_NAME.test(name);
};

/**
 * A named import of a service constructor, with the name it imports.
 */
interface ConstructorImport {
  readonly name: string;
  readonly specifier: ESTree.ImportSpecifier;
}

/**
 * Named imports of an import declaration that bring in a service constructor of the importing file's package.
 */
const serviceConstructorImports = (filename: string, declaration: ESTree.ImportDeclaration): readonly ConstructorImport[] => {
  return Array.flatMap(declaration.specifiers, (specifier) => {
    return pipe(
      Option.liftPredicate(specifier, isNodeOfType('ImportSpecifier')),
      Option.flatMap((named) => {
        return pipe(
          importedName(named),
          Option.filter((name) => {
            return isServiceConstructorName(name) && isServiceConstructorExport(filename, declaration.source.value, name);
          }),
          Option.map((name) => {
            return {
              name,
              specifier: named,
            };
          }),
        );
      }),
      Option.toArray,
    );
  });
};

/**
 * The sources of a module's value imports from its own package.
 */
const packageLocalSources = (program: ESTree.Program): readonly string[] => {
  return Array.flatMap(program.body, (statement) => {
    if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type' || !isPackageLocalSource(statement.source.value)) {
      return [];
    }

    return [statement.source.value];
  });
};

/**
 * The export a member reads directly from a namespace import of the package's own modules (`Issues.makeIssueService`
 * of `import * as Issues from '#src/issues.ts'`); none for any other member.
 */
const namespaceExport = (references: References, member: ESTree.MemberExpression): Option.Option<string> => {
  return pipe(
    referencePath(references, member),
    Option.filter((path) => {
      return !pipe(path, String.includes('.'));
    }),
  );
};

/**
 * The references of a module to each of its value imports from its own package, by the import's source.
 */
type SourceReferences = readonly (readonly [string, References])[];

/**
 * The service constructor a namespace read names, as `exportOf` finds the export it reads from one of the module's
 * own-package imports; none for a read of anything else.
 */
const constructorRead = (filename: string, sources: SourceReferences, exportOf: (references: References) => Option.Option<string>): Option.Option<string> => {
  return Array.findFirst(sources, ([source, references]) => {
    return Option.filter(Option.filter(exportOf(references), isServiceConstructorName), (name) => {
      return isServiceConstructorExport(filename, source, name);
    });
  });
};

/**
 * Reports an import or a namespace read of the named service constructor.
 */
const report = (context: Context, node: ESTree.Node, name: string) => {
  context.report({
    data: {
      name,
    },
    messageId: 'serviceConstructorImport',
    node,
  });
};

/**
 * The reporter of a file's namespace reads of service constructors from its own-package imports.
 */
const constructorReadReporter = (context: Context, sources: SourceReferences) => {
  /**
   * Reports the read a node makes, as `exportOf` finds the export it reads (a member, or a property of a destructuring
   * pattern), when it is a service constructor.
   */
  const reportRead = <Read extends ESTree.Node>(node: Read, exportOf: (references: References, read: Read) => Option.Option<string>) => {
    const name = constructorRead(context.filename, sources, (references) => {
      return exportOf(references, node);
    });

    if (Option.isNone(name)) {
      return;
    }

    report(context, node, name.value);
  };

  return reportRead;
};

/**
 * Keeps dependency-bearing Effect service constructors local to their owning capability modules: a module imports no
 * `make…` from its own package (`./`, `../` or a `#` subpath import), by name or through a namespace import, read as a
 * member, that its module defines as an Effect built with `Effect` or `Layer`. The rule reads the
 * imported module to tell: a pure `make…` function, or one that builds a service from a value it is passed, is no
 * service constructor.
 */
export const noServiceConstructorImports = defineRule({
  create: (context) => {
    const isTestFile = TEST_FILE.test(pipe(context.filename, String.replaceAll('\\', '/')));

    const sources: SourceReferences = Array.map(isTestFile ? [] : packageLocalSources(context.sourceCode.ast), (source) => {
      return Tuple.make(source, packageReferences(context.sourceCode, source));
    });

    const reportRead = constructorReadReporter(context, sources);

    return {
      ImportDeclaration: (node) => {
        if (isTestFile || !isPackageLocalSource(node.source.value)) {
          return;
        }

        Array.forEach(serviceConstructorImports(context.filename, node), ({ name, specifier }) => {
          report(context, specifier, name);
        });
      },
      MemberExpression: (node) => {
        reportRead(node, namespaceExport);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow package-local make<CapabilityName> imports outside test and spec files.',
    },
    messages: {
      serviceConstructorImport:
        'Do not import Effect service constructor "{{name}}" into runtime code. Import the owning Layer, yield the contextual service, and allow its requirements to propagate to the composition root. A service built from a value known only at run time (configuration the program loads), which no Layer at the composition root can build, takes that value as a parameter: make its constructor a function of it and provide what it returns with `Effect.provideService` where the value is loaded.',
    },
    type: 'problem',
  },
});
