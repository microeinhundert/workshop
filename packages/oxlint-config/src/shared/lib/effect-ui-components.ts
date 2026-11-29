import { Array, Function, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceTo, packageReferences, type References } from './references.ts';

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
export const buildsComponent = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return buildsComponent(references, call.callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isReferenceTo(references, member, [COMPONENT_CONSTRUCTOR]) || buildsComponent(references, member.object);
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
 * The classes a top-level statement declares, exported or not.
 */
export const topLevelClasses = (statement: ESTree.Program['body'][number]): readonly ESTree.Class[] => {
  if (statement.type === 'ExportDefaultDeclaration' || statement.type === 'ExportNamedDeclaration') {
    return Match.value(statement.declaration).pipe(
      Match.withReturnType<readonly ESTree.Class[]>(),
      Match.when(
        {
          type: 'ClassDeclaration',
        },
        (declaration) => {
          return [declaration];
        },
      ),
      Match.orElse(Function.constant([])),
    );
  }

  return Array.filter([statement], isNodeOfType('ClassDeclaration'));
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

/**
 * Whether a node is a call of the HTML component constructor (`Html.component(…)`) under any local name of the import.
 */
export const isComponentConstruction = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, [COMPONENT_CONSTRUCTOR]);
};

/**
 * Calls of the HTML component constructor in a node and its descendants, in source order.
 */
const constructionsIn = (references: References, visitorKeys: VisitorKeys, node: ESTree.Node): readonly ESTree.Node[] => {
  const nested = Array.flatMap(childNodes(node, visitorKeys), (child) => {
    return constructionsIn(references, visitorKeys, child);
  });

  if (!isComponentConstruction(references, node)) {
    return nested;
  }

  return Array.prepend(nested, node);
};

/**
 * Every place a module builds an HTML component, wherever it sits (a binding, `export default`, an object property or a
 * factory's return value), in source order.
 */
export const componentConstructions = (sourceCode: SourceCode): readonly ESTree.Node[] => {
  return constructionsIn(packageReferences(sourceCode, EFFECT_UI), sourceCode.visitorKeys, sourceCode.ast);
};
