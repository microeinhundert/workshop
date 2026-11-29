import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parentOfType } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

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
 * The call that applies a schema constructor, as `Schema.Defect()` applies `Schema.Defect`, or none when the schema
 * is not called.
 */
const constructorCall = (node: ESTree.Node): Option.Option<ESTree.CallExpression> => {
  return Option.filter(parentOfType(node, 'CallExpression'), ({ callee }) => {
    return callee === node;
  });
};

/**
 * The `Schema.optional*` call that wraps a field schema, as `Schema.optionalKey(schema)` does, or none.
 */
const optionalWrapper = (references: References, node: ESTree.Node): Option.Option<ESTree.CallExpression> => {
  return Option.filter(parentOfType(node, 'CallExpression'), (call) => {
    return Array.contains(call.arguments, node) && isReferenceStartingWith(references, call.callee, 'Schema.optional');
  });
};

/**
 * The outermost `Schema.optional*` wrapper of a field schema, or the schema itself when none wraps it.
 */
const unwrapOptional = (references: References, node: ESTree.Node): ESTree.Node => {
  return Option.match(optionalWrapper(references, node), {
    onNone: Function.constant(node),
    onSome: (wrapper) => {
      return unwrapOptional(references, wrapper);
    },
  });
};

/**
 * The field schema a schema node declares: the node, or its constructor call, inside any `Schema.optional*` wrappers.
 */
const fieldSchema = (references: References, node: ESTree.Node): ESTree.Node => {
  const declared = Option.getOrElse(constructorCall(node), Function.constant(node));

  return unwrapOptional(references, declared);
};

/**
 * The `cause` property a schema node is the field schema of, if it is; a schema used inside a cause's value, such as
 * one a `Schema.decode*` call there decodes with, declares no field.
 */
const causeOf = (references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  const field = fieldSchema(references, node);

  return Option.filter(parentOfType(field, 'Property'), (property) => {
    return property.value === field && isCauseProperty(property);
  });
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

      Option.match(causeOf(references, callee), {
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
