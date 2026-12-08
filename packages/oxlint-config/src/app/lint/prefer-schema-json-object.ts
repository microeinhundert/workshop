import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Requires `Schema.JsonObject` for an object of JSON values with string keys, instead of the record spelled out as
 * `Schema.Record(Schema.String, Schema.Json)`, which is the same schema under a name a reader has to work out. The fix
 * names `JsonObject` on the namespace the record was called on, so it adds no import.
 */
export const preferSchemaJsonObject = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const {
          arguments: [key, value],
          callee,
        } = node;

        if (node.arguments.length !== 2 || callee.type !== 'MemberExpression' || !isReferenceTo(references, callee, ['Schema.Record'])) {
          return;
        }

        const isJsonObject = Option.exists(Option.all([Option.fromNullishOr(key), Option.fromNullishOr(value)]), ([keySchema, valueSchema]) => {
          return isReferenceTo(references, keySchema, ['Schema.String']) && isReferenceTo(references, valueSchema, ['Schema.Json']);
        });

        if (!isJsonObject) {
          return;
        }

        context.report({
          fix: (fixer) => {
            return fixer.replaceText(node, Array.join([context.sourceCode.getText(callee.object), 'JsonObject'], '.'));
          },
          messageId: 'jsonObject',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Schema.JsonObject` for an object of JSON values, not `Schema.Record(Schema.String, Schema.Json)`.',
    },
    fixable: 'code',
    messages: {
      jsonObject: 'Write `Schema.JsonObject` (its type is `Schema.JsonObject` too) for an object of JSON values, not `Schema.Record(Schema.String, Schema.Json)`.',
    },
    type: 'suggestion',
  },
});
