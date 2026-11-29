import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * Calls whose last argument is the value of the service their key names.
 */
const SERVICE_VALUE_CALLS = ['Context.add', 'Context.make', 'Effect.provideService', 'Layer.succeed'];

/**
 * Calls whose last argument is a function returning the value of the service their key names.
 */
const SERVICE_THUNK_CALLS = ['Layer.sync'];

/**
 * The value a statement returns, or none when it is not a `return` statement with an argument.
 */
const returnedValue = (statement: ESTree.Directive | ESTree.Statement): Option.Option<ESTree.Expression> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', (returned) => {
      return Option.fromNullishOr(returned.argument);
    }),
    Match.orElse(Option.none<ESTree.Expression>),
  );
};

/**
 * The object literal a function body returns, from an expression body or a body of one `return` statement.
 */
const bodyLiteral = (body: ESTree.Expression | ESTree.FunctionBody): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(body).pipe(
    Match.discriminator('type')('ObjectExpression', Option.some<ESTree.ObjectExpression>),
    Match.discriminator('type')('BlockStatement', (block) => {
      return pipe(
        block.body,
        Array.head,
        Option.flatMap(returnedValue),
        Option.filter((argument): argument is ESTree.ObjectExpression => {
          return argument.type === 'ObjectExpression';
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.ObjectExpression>),
  );
};

/**
 * The object literal a function returns directly, from an expression body or a body of one `return` statement.
 */
const returnedLiteral = (node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') {
    return Option.none();
  }

  return Option.flatMap(Option.fromNullishOr(node.body), bodyLiteral);
};

/**
 * The object literal a call passes as its service value, directly or as the result of its last-argument function.
 */
const literalServiceValue = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.ObjectExpression> => {
  const value = Option.filter(Array.last(call.arguments), () => {
    return Predicate.isTupleOfAtLeast(call.arguments, 2);
  });

  if (Option.isNone(value)) {
    return Option.none();
  }

  if (isReferenceTo(references, call.callee, SERVICE_VALUE_CALLS) && value.value.type === 'ObjectExpression') {
    return Option.some(value.value);
  }

  if (isReferenceTo(references, call.callee, SERVICE_THUNK_CALLS)) {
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
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const literal = literalServiceValue(references, node);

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
