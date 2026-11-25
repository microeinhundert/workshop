import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isQualifiedMember } from '../shared/qualified-member.ts';

/**
 * The span name literal of `Effect.fn('Owner.name')(…)`, when the expression is such a call.
 */
const spanLiteral = (value: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  if (value?.type !== 'CallExpression' || value.callee.type !== 'CallExpression' || !isQualifiedMember(value.callee.callee, ['Effect.fn'])) {
    return Option.none();
  }

  return Option.filter(Array.head(value.callee.arguments), (argument): argument is ESTree.StringLiteral => {
    return argument.type === 'Literal' && Predicate.isString(argument.value);
  });
};

/**
 * The last dot-separated segment of a span name: `writeRecord` of `UserStorage.writeRecord`.
 */
const lastSegment = (span: string): string => {
  return pipe(
    span,
    String.split('.'),
    Array.last,
    Option.getOrElse(() => {
      return span;
    }),
  );
};

/**
 * Requires the span name of `Effect.fn('Owner.name')` to end in the name of the constant, property or class member
 * it defines, as Effect's guide asks, so that a trace and a stack frame name the same function.
 */
export const effectFnSpanName = defineRule({
  create: (context) => {
    /**
     * Reports a named `Effect.fn` whose span does not end in the name it is bound to.
     */
    const check = (name: ESTree.Node, value: ESTree.Node | null | undefined) => {
      const span = spanLiteral(value);

      if (name.type !== 'Identifier' || Option.isNone(span) || lastSegment(span.value.value) === name.name) {
        return;
      }

      context.report({
        data: {
          name: name.name,
          span: span.value.value,
        },
        messageId: 'spanName',
        node: span.value,
      });
    };

    return {
      Property: (node) => {
        check(node.key, node.value);
      },
      PropertyDefinition: (node) => {
        check(node.key, node.value);
      },
      VariableDeclarator: (node) => {
        check(node.id, node.init);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the span name of Effect.fn to end in the name of the function it defines.',
    },
    messages: {
      spanName: 'The span `{{span}}` does not name `{{name}}`. End the span name in the function name, as in `Owner.{{name}}`.',
    },
    type: 'suggestion',
  },
});
