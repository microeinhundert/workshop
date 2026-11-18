import { Effect, Option, Path, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { dependencyViolation } from '../../architecture.ts';

/**
 * Statements and expressions that load another module through a `source` specifier.
 */
type ModuleReference = ESTree.ExportAllDeclaration | ESTree.ExportNamedDeclaration | ESTree.ImportDeclaration | ESTree.ImportExpression;

/**
 * Effect's platform-neutral POSIX path implementation, resolved once for the synchronous rule callbacks.
 */
const PATHS = Effect.runSync(
  Effect.gen(function* () {
    return yield* Path.Path;
  }).pipe(Effect.provide(Path.layer)),
);

/**
 * Enforces the layer order and hexagonal role boundaries declared in `tooling/architecture.ts`.
 */
export const hexagonalArchitecture = defineRule({
  create: (context) => {
    const sourcePath = PATHS.relative(context.cwd, context.filename);

    /**
     * Reports a module specifier that breaks the architecture.
     * Local re-exports (`export { x }`) and computed dynamic imports have no static specifier and are skipped.
     */
    const check = ({ source }: ModuleReference) => {
      if (source?.type !== 'Literal' || !Predicate.isString(source.value)) {
        return;
      }

      const violation = dependencyViolation(sourcePath, source.value);

      if (Option.isNone(violation)) {
        return;
      }

      context.report({ data: { violation: violation.value }, messageId: 'violation', node: source });
    };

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
