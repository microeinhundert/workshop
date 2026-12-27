import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The schema builders of a set of string literals.
 */
const LITERAL_SCHEMAS = ['Schema.Literal', 'Schema.Literals'];

/**
 * The wrappers that make a field optional, around the schema of its value.
 */
const OPTIONAL_WRAPPERS = ['Schema.optional', 'Schema.optionalKey'];

/**
 * The deepest chain of `const` bindings followed to a schema before giving up.
 */
const MAX_DEPTH = 8;

/**
 * Whether a node is a call of `Schema.Literal` or `Schema.Literals`, or an identifier bound to one by a `const`, also
 * inside `Schema.optional(…)` or `Schema.optionalKey(…)`.
 */
const isLiteralSchema = (references: References, node: ESTree.Node, depth: number): boolean => {
  if (depth >= MAX_DEPTH) {
    return false;
  }

  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', ({ arguments: passed, callee }) => {
      if (isReferenceTo(references, callee, LITERAL_SCHEMAS)) {
        return true;
      }

      return (
        isReferenceTo(references, callee, OPTIONAL_WRAPPERS) &&
        Option.exists(Array.head(passed), (wrapped) => {
          return isLiteralSchema(references, wrapped, depth + 1);
        })
      );
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return pipe(
        resolveVariable(references.sourceCode, identifier),
        Option.flatMap(stableConstInitializer),
        Option.exists((initializer) => {
          return isLiteralSchema(references, initializer, depth + 1);
        }),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call is `Schema.TaggedError<…>()('Name', fields)`: a call of the call of the class builder.
 */
const isTaggedErrorDeclaration = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    Option.liftPredicate(unwrapSyntax(call.callee), isNodeOfType('CallExpression')),
    Option.exists(({ callee }) => {
      return isReferenceTo(references, callee, ['Schema.TaggedError']);
    }),
  );
};

/**
 * The values of the `reason` properties of the fields object a tagged error declaration takes as its second argument.
 */
const reasonSchemas = (call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return pipe(
    Array.get(call.arguments, 1),
    Option.map(unwrapSyntax),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.map(({ properties }) => {
      return Array.getSomes(
        Array.map(properties, (property) => {
          return pipe(
            Option.liftPredicate(property, isNodeOfType('Property')),
            Option.filter(({ computed, key }) => {
              return Option.contains(
                staticKeyName({
                  computed,
                  key,
                }),
                'reason',
              );
            }),
            Option.map(({ value }) => {
              return value;
            }),
          );
        }),
      );
    }),
    Option.getOrElse(Function.constant([])),
  );
};

/**
 * Rejects a tagged error whose `reason` field is a `Schema.Literal`/`Schema.Literals` (or a module `const` of one) in
 * `Schema.TaggedError<…>()('Name', { … })`, also inside `Schema.optional` or `Schema.optionalKey`: the reasons are
 * classes of their own, joined with `Schema.Union`, so a handler can match one with `Effect.catchReason` and a reason
 * can carry fields.
 */
export const taggedErrorReasonUnion = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isTaggedErrorDeclaration(references, node)) {
          return;
        }

        Array.forEach(reasonSchemas(node), (schema) => {
          if (isLiteralSchema(references, schema, 0)) {
            context.report({
              messageId: 'literalReason',
              node: schema,
            });
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Require a tagged error's `reason` field to be a Schema.Union of reason classes, not Schema.Literal or Schema.Literals.",
    },
    messages: {
      literalReason: 'Declare each reason as a tagged class and join them with `Schema.Union([ReasonA, ReasonB])`, as `BflError` does, instead of `Schema.Literal(s)`.',
    },
    type: 'suggestion',
  },
});
