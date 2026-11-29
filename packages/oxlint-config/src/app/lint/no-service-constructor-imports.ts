import { Array, Function, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedName } from '../../shared/lib/module-imports.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * Name of an Effect service constructor: `make` followed by a capitalized capability name.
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
 * Named imports of an import declaration that bring in a service constructor.
 */
const serviceConstructorImports = (declaration: ESTree.ImportDeclaration): readonly ESTree.ImportSpecifier[] => {
  return Array.filter(declaration.specifiers, (specifier): specifier is ESTree.ImportSpecifier => {
    return specifier.type === 'ImportSpecifier' && Option.exists(importedName(specifier), isServiceConstructorName);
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
 * Keeps dependency-bearing Effect service constructors local to their owning capability modules: a module imports no
 * `make…` from its own package (`./`, `../` or a `#` subpath import), by name or through a namespace import.
 */
export const noServiceConstructorImports = defineRule({
  create: (context) => {
    const isTestFile = TEST_FILE.test(pipe(context.filename, String.replaceAll('\\', '/')));
    const sources = isTestFile ? [] : packageLocalSources(context.sourceCode.ast);
    const references = packageReferences(context.sourceCode, ...sources);

    return {
      ImportDeclaration: (node) => {
        if (isTestFile || !isPackageLocalSource(node.source.value)) {
          return;
        }

        Array.forEach(serviceConstructorImports(node), (specifier) => {
          report(context, specifier, Option.getOrElse(importedName(specifier), Function.constant('')));
        });
      },
      MemberExpression: (node) => {
        const name = Option.filter(namespaceExport(references, node), isServiceConstructorName);

        if (Option.isNone(name)) {
          return;
        }

        report(context, node, name.value);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow package-local make<CapabilityName> imports outside test and spec files.',
    },
    messages: {
      serviceConstructorImport: 'Do not import Effect service constructor "{{name}}" into runtime code. Import the owning Layer, yield the contextual service, and allow its requirements to propagate to the composition root.',
    },
    type: 'problem',
  },
});
