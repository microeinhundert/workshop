import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isServiceClass } from '../../shared/lib/effect/service-class.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * Matches a use-case module: a `*-service.ts` file in a `lib/` directory.
 */
const USE_CASE_MODULE = /(?:^|\/)lib\/[^/]+-service\.ts$/u;

/**
 * The class a top-level statement exports with `export class`, none for any other statement.
 */
const exportedClass = (statement: ESTree.Node): Option.Option<ESTree.Class> => {
  if (statement.type !== 'ExportNamedDeclaration' || statement.declaration?.type !== 'ClassDeclaration') {
    return Option.none();
  }

  return Option.some(statement.declaration);
};

/**
 * Whether a top-level statement exports a class that extends `Context.Service<…>()('id')`.
 */
const exportsService = (references: References, statement: ESTree.Node): boolean => {
  return Option.exists(exportedClass(statement), (exported) => {
    return isServiceClass(references, exported);
  });
};

/**
 * Requires a use-case module (`lib/*-service.ts`) to export exactly one `Context.Service` class: the use case's
 * service. Its steps stay private to the module, or live in modules of their own that the service imports.
 */
export const singleServiceModule = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      Program: (node) => {
        const services = Array.filter(node.body, (statement) => {
          return exportsService(references, statement);
        });

        if (!USE_CASE_MODULE.test(pipe(context.filename, String.replaceAll('\\', '/'))) || Predicate.isTupleOf(services, 1)) {
          return;
        }

        context.report({
          messageId: 'singleService',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a lib/*-service.ts module to export exactly one Context.Service class.',
    },
    messages: {
      singleService: 'A `lib/*-service.ts` module exports exactly one `Context.Service` class, the use case. Keep its steps private or move them to a module of their own, and put another service in its own `*-service.ts`.',
    },
    type: 'problem',
  },
});
