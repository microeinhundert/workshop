import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isQualifiedMember } from '../shared/qualified-member.ts';

/**
 * Calls whose last argument is the value of the service their key names.
 */
const SERVICE_VALUE_CALLS = ['Context.add', 'Context.make', 'Effect.provideService', 'Layer.succeed'];

/**
 * Calls whose last argument is a function returning the value of the service their key names.
 */
const SERVICE_THUNK_CALLS = ['Layer.sync'];

/**
 * The object literal a function returns directly, from an expression body or a body of one `return` statement.
 */
const returnedLiteral = (node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') {
    return Option.none();
  }

  const { body } = node;

  if (body?.type === 'ObjectExpression') {
    return Option.some(body);
  }

  if (body?.type !== 'BlockStatement') {
    return Option.none();
  }

  return Option.filter(
    Option.flatMapNullishOr(Array.head(body.body), (statement) => {
      if (statement.type !== 'ReturnStatement') {
        return null;
      }

      return statement.argument;
    }),
    (argument): argument is ESTree.ObjectExpression => {
      return argument.type === 'ObjectExpression';
    },
  );
};

/**
 * The object literal a call passes as its service value, directly or as the result of its last-argument function.
 */
const literalServiceValue = (call: ESTree.CallExpression): Option.Option<ESTree.ObjectExpression> => {
  const value = Option.filter(Array.last(call.arguments), () => {
    return call.arguments.length > 1;
  });

  if (Option.isNone(value)) {
    return Option.none();
  }

  if (isQualifiedMember(call.callee, SERVICE_VALUE_CALLS) && value.value.type === 'ObjectExpression') {
    return Option.some(value.value);
  }

  if (isQualifiedMember(call.callee, SERVICE_THUNK_CALLS)) {
    return returnedLiteral(value.value);
  }

  return Option.none();
};

/**
 * Requires a service value written as an object literal to be wrapped in `Service.of({ … })`, as Effect's service
 * guide does, so the literal is checked against the service's shape where it is written.
 */
export const requireServiceOf = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const literal = literalServiceValue(node);

        if (Option.isNone(literal)) {
          return;
        }

        context.report({
          messageId: 'serviceOf',
          node: literal.value,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Service.of around a service value written as an object literal.',
    },
    messages: {
      serviceOf: 'Wrap this service value in `Service.of({ … })`, so it is checked against the shape of the service it implements.',
    },
    type: 'suggestion',
  },
});
