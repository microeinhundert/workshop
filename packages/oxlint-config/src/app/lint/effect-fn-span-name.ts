import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticString } from '../../shared/lib/static-name.ts';

/**
 * A span name of `Effect.fn`: the literal that spells it and its text.
 */
interface SpanName {
  readonly literal: ESTree.Node;
  readonly text: string;
}

/**
 * The span name of `Effect.fn('Owner.name')(…)`, written as a string or a template literal without expressions, when
 * the expression is such a call.
 */
const spanName = (references: References, value: ESTree.Node | null | undefined): Option.Option<SpanName> => {
  if (value?.type !== 'CallExpression' || value.callee.type !== 'CallExpression' || !isReferenceTo(references, value.callee.callee, ['Effect.fn'])) {
    return Option.none();
  }

  return Option.flatMap(Array.head(value.callee.arguments), (literal) => {
    return Option.map(staticString(literal), (text) => {
      return {
        literal,
        text,
      };
    });
  });
};

/**
 * The last dot-separated segment of a span name: `writeRecord` of `UserStorage.writeRecord`.
 */
const lastSegment = (span: string): string => {
  return pipe(span, String.split('.'), Array.lastNonEmpty);
};

/**
 * Requires the span name of `Effect.fn('Owner.name')` to end in the name of the constant, property or class member
 * it defines, as Effect's guide asks, so that a trace and a stack frame name the same function.
 */
export const effectFnSpanName = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a named `Effect.fn` whose span does not end in the name it is bound to.
     */
    const check = (name: ESTree.Node, value: ESTree.Node | null | undefined) => {
      const span = spanName(references, value);

      if (name.type !== 'Identifier' || Option.isNone(span) || lastSegment(span.value.text) === name.name) {
        return;
      }

      context.report({
        data: {
          name: name.name,
          span: span.value.text,
        },
        messageId: 'spanName',
        node: span.value.literal,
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
