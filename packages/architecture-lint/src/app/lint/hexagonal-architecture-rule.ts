import { Array, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { dependencyViolation } from '../../shared/lib/dependency-violation.ts';
import { packagePath } from '../../shared/lib/package-path.ts';
import type { Architecture } from '../../shared/model/architecture.ts';

/**
 * Statements, expressions and types that load another module through a `source` specifier.
 */
type ModuleReference = ESTree.ExportAllDeclaration | ESTree.ExportNamedDeclaration | ESTree.ImportDeclaration | ESTree.ImportExpression | ESTree.TSImportType;

/**
 * The module a template literal names when it has no expressions (`` `#src/app/main.ts` ``).
 */
const templateSpecifier = ({ expressions, quasis }: ESTree.TemplateLiteral): Option.Option<string> => {
  if (Array.isReadonlyArrayNonEmpty(expressions)) {
    return Option.none();
  }

  return Option.flatMap(Array.head(quasis), ({ value }) => {
    return Option.fromNullishOr(value.cooked);
  });
};

/**
 * The module a specifier names when it is static: a string literal, or a template literal without expressions
 * (`` import(`#src/app/main.ts`) ``).
 */
const staticSpecifier = (source: ESTree.Node | null): Option.Option<string> => {
  return Match.value(source).pipe(
    Match.when(
      {
        type: 'Literal',
      },
      ({ value }) => {
        return Option.liftPredicate(value, Predicate.isString);
      },
    ),
    Match.when(
      {
        type: 'TemplateLiteral',
      },
      templateSpecifier,
    ),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Creates the check of one file's module references: it reports a module specifier that breaks the architecture,
 * reading the file's path relative to the root of its package. Local re-exports (`export { x }`) and computed
 * dynamic imports have no static specifier and are skipped.
 */
const moduleReferenceCheck = <Role extends string>(architecture: Architecture<Role>, context: Context) => {
  const sourcePath = packagePath(architecture, context.filename, context.cwd);

  return ({ source }: ModuleReference) => {
    const violation = Option.flatMap(staticSpecifier(source), (specifier) => {
      return dependencyViolation(architecture, sourcePath, specifier);
    });

    if (Option.isNone(violation) || Predicate.isNull(source)) {
      return;
    }

    context.report({
      data: {
        violation: violation.value,
      },
      messageId: 'violation',
      node: source,
    });
  };
};

/**
 * The rule that enforces an architecture's layer order and role boundaries on every module specifier of a file, in
 * imports, exports, dynamic imports and import types (`import('#src/app/main.ts').Main`), reading the file's path
 * relative to the root of its package.
 */
export const hexagonalArchitectureRule = <Role extends string>(architecture: Architecture<Role>) => {
  return defineRule({
    create: (context) => {
      const check = moduleReferenceCheck(architecture, context);

      return {
        ExportAllDeclaration: check,
        ExportNamedDeclaration: check,
        ImportDeclaration: check,
        ImportExpression: check,
        TSImportType: check,
      };
    },
    meta: {
      docs: {
        description: "Enforces the architecture's layer order and role boundaries on every module specifier of a file.",
      },
      messages: {
        violation: 'Hexagonal architecture: {{violation}}',
      },
      type: 'problem',
    },
  });
};
