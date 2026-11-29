import { Array, Function, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath, type References } from './references.ts';

/**
 * The package that defines Effect UI components, Commands and mounts.
 */
export const EFFECT_UI = '@effect/ui';

/**
 * The path of the constructor of an HTML component below the package.
 */
const COMPONENT_CONSTRUCTOR = 'html.Html.component';

/**
 * Whether an expression builds an HTML component: a chain that starts with `Html.component(…)` under any local name of
 * the import, such as `Html.component({ … }).make({ … })`.
 */
const buildsComponent = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return buildsComponent(references, call.callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(referencePath(references, member), COMPONENT_CONSTRUCTOR) || buildsComponent(references, member.object);
    }),
    Match.discriminator('type')('TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'TSInstantiationExpression', (wrapped) => {
      return buildsComponent(references, wrapped.expression);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The declarations of a top-level statement, exported or not.
 */
export const declarators = (statement: ESTree.Program['body'][number]): readonly ESTree.VariableDeclarator[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('VariableDeclaration', (declaration) => {
      return declaration.declarations;
    }),
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return Option.match(Option.fromNullishOr(exported.declaration), {
        onNone: Function.constant([]),
        onSome: declarators,
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The top-level declarations of a module that bind an HTML component, in source order.
 */
export const componentDefinitions = (sourceCode: SourceCode): readonly ESTree.VariableDeclarator[] => {
  const references = packageReferences(sourceCode, EFFECT_UI);

  return Array.filter(Array.flatMap(sourceCode.ast.body, declarators), (declarator) => {
    return Predicate.isNotNull(declarator.init) && buildsComponent(references, declarator.init);
  });
};
