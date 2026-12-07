import { Effect, HashSet, Option, pipe, Predicate, Schema, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { globalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { staticString } from '../../shared/lib/static-name.ts';

/**
 * Comparison operators that let `typeof x === 'undefined'` probe for a possibly absent binding.
 */
const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * Functions that run code, and so may declare a type predicate as their return type.
 */
type RuntimeFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Nearest function that encloses a node, searched up to the program.
 */
const enclosingRuntimeFunction = (node: ESTree.Node | null): Option.Option<RuntimeFunction> => {
  if (Predicate.isNull(node) || node.type === 'Program') {
    return Option.none();
  }

  if (isRuntimeFunction(node)) {
    return Option.some(node);
  }

  return enclosingRuntimeFunction(node.parent);
};

/**
 * Whether the nearest enclosing function is a type guard, declaring a type predicate as its return type.
 */
const isInsideTypeGuard = (node: ESTree.Node): boolean => {
  return Option.exists(enclosingRuntimeFunction(node.parent), (owner) => {
    return owner.returnType?.typeAnnotation.type === 'TSTypePredicate';
  });
};

/**
 * Whether an operand is a global the platform may not provide: an undeclared name (`document`, `process`) or a member
 * of a global owner (`globalThis.crypto`, `window.localStorage`), read directly rather than below another value.
 */
const isPlatformGlobal = (references: References, operand: ESTree.Node): boolean => {
  return Option.exists(referencePath(references, operand), (path) => {
    return !pipe(path, String.includes('.'));
  });
};

/**
 * Whether `typeof` only probes for the existence of a global the platform may not provide
 * (`typeof document === 'undefined'`, `typeof globalThis.crypto !== 'undefined'`). The same comparison on a local
 * binding or a member of a value narrows a representation, so it is no probe.
 */
const isExistenceProbe = (references: References, node: ESTree.UnaryExpression): boolean => {
  const { parent } = node;

  if (parent.type !== 'BinaryExpression' || !HashSet.has(EQUALITY_OPERATORS, parent.operator)) {
    return false;
  }

  const other = parent.left === node ? parent.right : parent.left;

  return Option.contains(staticString(other), 'undefined') && isPlatformGlobal(references, node.argument);
};

/**
 * The rule options: whether `typeof` is permitted inside type guards.
 */
const readOptions = ruleOptions(
  Schema.Struct({
    allowInTypeGuards: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  }),
);

/**
 * Disallows runtime typeof checks that narrow unparsed values instead of decoding them.
 */
export const noRuntimeTypeof = defineRule({
  create: (context) => {
    const allowInTypeGuards = readOptions(context.options[0]).allowInTypeGuards;
    const references = globalReferences(context.sourceCode);

    return {
      UnaryExpression: (node) => {
        if (node.operator !== 'typeof' || isExistenceProbe(references, node) || (allowInTypeGuards && isInsideTypeGuard(node))) {
          return;
        }

        context.report({
          messageId: 'runtimeTypeof',
          node,
        });
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        allowInTypeGuards: false,
      },
    ],
    docs: {
      description: 'Disallow runtime typeof checks; external values must be decoded into meaningful types at their I/O boundary.',
    },
    messages: {
      runtimeTypeof: 'A `typeof` check narrows a representation without establishing its contract. Parse input at its I/O boundary, then branch on the domain value.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          allowInTypeGuards: {
            type: 'boolean',
          },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
