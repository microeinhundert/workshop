import { Effect, Option, Path, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { dependencyViolation } from '../../shared/lib/dependency-violation.ts';
import type { Architecture } from '../../shared/model/architecture.ts';

/**
 * Statements and expressions that load another module through a `source` specifier.
 */
type ModuleReference = ESTree.ExportAllDeclaration | ESTree.ExportNamedDeclaration | ESTree.ImportDeclaration | ESTree.ImportExpression;

/**
 * Effect's platform-neutral POSIX path implementation, resolved once for the synchronous rule callbacks.
 */
const PATHS = Effect.runSync(Effect.provide(Path.Path, Path.layer));

/**
 * Creates the check of one file's module references: it reports a module specifier that breaks the architecture,
 * reading the file's path relative to the directory Oxlint runs in. Local re-exports (`export { x }`) and computed
 * dynamic imports have no static specifier and are skipped.
 */
const moduleReferenceCheck = <Role extends string>(architecture: Architecture<Role>, context: Context) => {
  const sourcePath = PATHS.relative(context.cwd, context.filename);

  return ({ source }: ModuleReference) => {
    if (source?.type !== 'Literal' || !Predicate.isString(source.value)) {
      return;
    }

    const violation = dependencyViolation(architecture, sourcePath, source.value);

    if (Option.isNone(violation)) {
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
 * The rule that enforces an architecture's layer order and role boundaries on every module specifier of a file,
 * whose path it reads relative to the directory Oxlint runs in.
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
      };
    },
    meta: {
      messages: {
        violation: 'Hexagonal architecture: {{violation}}',
      },
    },
  });
};
