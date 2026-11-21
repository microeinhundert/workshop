import { HashSet, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Options } from 'vite-plus/lint/plugins';

/**
 * Comparison operators that let `typeof x === 'undefined'` probe for a possibly absent binding.
 */
const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * Functions that run code, and so may declare a type predicate as their return type.
 */
type RuntimeFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Whether a node is a function that runs code.
 */
const isRuntimeFunction = (node: ESTree.Node): node is RuntimeFunction => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression';
};

/**
 * Nearest function that encloses a node, searched up to the program.
 */
const enclosingRuntimeFunction = (node: ESTree.Node | null): Option.Option<RuntimeFunction> => {
  if (node === null || node.type === 'Program') {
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
 * Whether `typeof` only probes for the existence of a possibly absent binding (`typeof x === 'undefined'`).
 */
const isExistenceProbe = (node: ESTree.UnaryExpression): boolean => {
  const { parent } = node;

  if (parent.type !== 'BinaryExpression' || !HashSet.has(EQUALITY_OPERATORS, parent.operator)) {
    return false;
  }

  const other = parent.left === node ? parent.right : parent.left;

  return other.type === 'Literal' && other.value === 'undefined';
};

/**
 * Whether the rule options permit `typeof` inside type guards.
 */
const allowsTypeGuards = (option: Options[number] | undefined): boolean => {
  return Predicate.hasProperty(option, 'allowInTypeGuards') && option.allowInTypeGuards === true;
};

/**
 * Disallows runtime typeof checks that narrow unparsed values instead of decoding them.
 */
export const noRuntimeTypeof = defineRule({
  create: (context) => {
    const allowInTypeGuards = allowsTypeGuards(context.options[0]);

    return {
      UnaryExpression: (node) => {
        if (node.operator !== 'typeof' || isExistenceProbe(node) || (allowInTypeGuards && isInsideTypeGuard(node))) {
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
