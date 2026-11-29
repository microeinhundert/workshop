import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isServiceClass } from '../../shared/lib/service-class.ts';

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
const exportsService = (statement: ESTree.Node): boolean => {
  return Option.exists(exportedClass(statement), isServiceClass);
};

/**
 * Requires a use-case module (`lib/*-service.ts`) to export exactly one `Context.Service` class: the use case's
 * service. Its steps stay private to the module, or live in modules of their own that the service imports.
 */
export const singleServiceModule = defineRule({
  create: (context) => {
    return {
      Program: (node) => {
        if (!USE_CASE_MODULE.test(pipe(context.filename, String.replaceAll('\\', '/'))) || Array.filter(node.body, exportsService).length === 1) {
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
