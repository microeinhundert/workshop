import { Array, Option, pipe, String, Tuple } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedName } from '../../shared/lib/module-imports.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { destructuredPath, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { isServiceConstructorExport } from '../../shared/lib/service-constructors.ts';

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
 * The export a property of a destructuring pattern reads directly from a namespace import of the package's own modules
 * (`makeIssueService` of `const { makeIssueService } = Issues`); none for any other property.
 */
const destructuredExport = (references: References, property: ESTree.Node): Option.Option<string> => {
  return Option.filter(destructuredPath(references, property), (path) => {
    return !pipe(path, String.includes('.'));
  });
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
 * member or destructured, that its module defines as an Effect built with `Effect` or `Layer`. The rule reads the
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
      Property: (node) => {
        reportRead(node, destructuredExport);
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
