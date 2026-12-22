import { Array, HashSet, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { variableTypeAnnotation } from '../../shared/lib/local-definitions.ts';
import { globalTypeName } from '../../shared/lib/readonly-wrappers.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { createTypeAliasEnvironment, resolvedTypeMatchesThrough } from '../../shared/lib/type-alias-resolution.ts';

/**
 * The built-in wrappers that keep which keys of their argument are optional.
 */
const KEY_KEEPING_WRAPPERS = HashSet.make('Readonly');

/**
 * Whether a type is `Partial<…>`, also through a type alias of the file or inside `Readonly<…>`.
 */
const isPartial = (context: Context, type: ESTree.TSType): boolean => {
  return resolvedTypeMatchesThrough(
    type,
    {
      environment: createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys),
      wrappers: KEY_KEEPING_WRAPPERS,
    },
    (resolved) => {
      return resolved.type === 'TSTypeReference' && Option.contains(globalTypeName(context, resolved.typeName), 'Partial');
    },
  );
};

/**
 * Whether an object literal is made of exactly two spreads and nothing else: `{ ...a, ...b }`.
 */
const isTwoSpreadMerge = (node: ESTree.ObjectExpression): boolean => {
  return (
    Predicate.isTupleOf(node.properties, 2) &&
    Array.every(node.properties, (property) => {
      return property.type === 'SpreadElement';
    })
  );
};

/**
 * Whether the last object a literal spreads is a name annotated `Partial<…>`: `Struct.assign` would make every key it
 * names optional in the result, where the spreads keep the first object's required keys required.
 */
const mergesPartial = (context: Context, node: ESTree.ObjectExpression): boolean => {
  return pipe(
    Array.last(node.properties),
    Option.filter((property) => {
      return property.type === 'SpreadElement';
    }),
    Option.flatMap(({ argument }) => {
      return resolveExpressionBinding(context.sourceCode, argument);
    }),
    Option.flatMap((variable) => {
      return variableTypeAnnotation(context.sourceCode, variable);
    }),
    Option.exists(({ typeAnnotation }) => {
      return isPartial(context, typeAnnotation);
    }),
  );
};

/**
 * Requires `Struct.assign(a, b)` for an object literal that only merges two objects, `{ ...a, ...b }`. A merge whose
 * second object is annotated `Partial<…>` keeps its spreads, since `Struct.assign` types the result by the second
 * object's optional keys.
 */
export const preferStructAssign = defineRule({
  create: (context) => {
    return {
      ObjectExpression: (node) => {
        if (!isTwoSpreadMerge(node) || mergesPartial(context, node)) {
          return;
        }

        context.report({
          messageId: 'assign',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Struct.assign` for an object literal that only merges two objects with spreads.',
    },
    messages: {
      assign:
        'This object only merges two objects. Use `Struct.assign(first, second)` from `effect`, where the second wins on shared keys, as with the spreads; narrow an operand that may be `undefined` before merging. `Struct.assign` types an optional key of the second object as optional in the result, also over a required one, so where the second object leaves keys out, annotate its binding `Partial<…>` and keep the spreads, which this rule allows then.',
    },
    type: 'suggestion',
  },
});
