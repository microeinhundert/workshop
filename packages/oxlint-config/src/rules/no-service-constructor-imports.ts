import { Array, Match, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Name of an Effect service constructor: `make` followed by a capitalized capability name.
 */
const SERVICE_CONSTRUCTOR_NAME = /^make[A-Z]/u;

/**
 * Test and spec module file names, which may build services directly.
 */
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;

/**
 * Whether an import specifier refers to a module of this project rather than a package.
 */
const isProjectLocalImport = (source: string): boolean => {
  return pipe(source, String.startsWith('./')) || pipe(source, String.startsWith('../'));
};

/**
 * Name an import specifier imports, whether written as an identifier or a string.
 */
const importedName = (specifier: ESTree.ImportSpecifier): string => {
  return Match.value(specifier.imported).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifier.name;
    }),
    Match.orElse((literal) => {
      return literal.value;
    }),
  );
};

/**
 * Named imports of an import declaration that bring in a service constructor.
 */
const serviceConstructorImports = (declaration: ESTree.ImportDeclaration): readonly ESTree.ImportSpecifier[] => {
  return Array.filter(declaration.specifiers, (specifier): specifier is ESTree.ImportSpecifier => {
    return specifier.type === 'ImportSpecifier' && SERVICE_CONSTRUCTOR_NAME.test(importedName(specifier));
  });
};

/**
 * Keeps dependency-bearing Effect service constructors local to their owning capability modules.
 */
export const noServiceConstructorImports = defineRule({
  create: (context) => {
    const isTestFile = TEST_FILE.test(pipe(context.filename, String.replaceAll('\\', '/')));

    return {
      ImportDeclaration: (node) => {
        if (isTestFile || !isProjectLocalImport(node.source.value)) {
          return;
        }

        Array.forEach(serviceConstructorImports(node), (specifier) => {
          context.report({
            data: {
              name: importedName(specifier),
            },
            messageId: 'serviceConstructorImport',
            node: specifier,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow project-local make<CapabilityName> imports outside test and spec files.',
    },
    messages: {
      serviceConstructorImport: 'Do not import Effect service constructor "{{name}}" into runtime code. Import the owning Layer, yield the contextual service, and allow its requirements to propagate to the composition root.',
    },
    type: 'problem',
  },
});
