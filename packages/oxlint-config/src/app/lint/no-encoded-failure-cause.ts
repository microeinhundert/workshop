import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Whether a node is the object property `cause`.
 */
const isCauseProperty = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', ({ key }) => {
      return Match.value(key).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return name === 'cause';
        }),
        Match.discriminator('type')('Literal', ({ value }) => {
          return value === 'cause';
        }),
        Match.orElse(Function.constFalse),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The schemas that give a `cause` field an encoded form: `Schema.Defect(…)` encodes the name and message of the wrapped
 * error, and `Schema.Unknown` and `Schema.Any` encode whatever value is put in.
 */
const ENCODING_SCHEMAS = ['Schema.Any', 'Schema.Defect', 'Schema.Unknown'];

/**
 * The `cause` property a schema node is declared in, if it is.
 */
const causeOf = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Array.findFirst(ancestorsBelowProgram(node), isCauseProperty);
};

/**
 * Bans a `cause` field declared with `Schema.Defect`, `Schema.Unknown` or `Schema.Any`, which encode the wrapped error or
 * value and so send them to whoever receives the failure. A failure spreads `FAILURE_FIELDS`, whose cause never encodes.
 */
export const noEncodedFailureCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports the `cause` property a reference to one of the encoding schemas is declared in.
     */
    const reportCause = (callee: ESTree.Node) => {
      if (!isReferenceTo(references, callee, ENCODING_SCHEMAS)) {
        return;
      }

      Option.match(causeOf(callee), {
        onNone: Function.constVoid,
        onSome: (cause) => {
          context.report({
            messageId: 'encodedCause',
            node: cause,
          });
        },
      });
    };

    return {
      MemberExpression: (node) => {
        reportCause(node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a cause field declared with Schema.Defect, which encodes the wrapped error for the receiver.',
    },
    messages: {
      encodedCause: '`Schema.Defect`, `Schema.Unknown` and `Schema.Any` encode the wrapped error or value into the wire form of this failure. Spread `FAILURE_FIELDS`, whose `cause` stays on the server.',
    },
    type: 'problem',
  },
});
