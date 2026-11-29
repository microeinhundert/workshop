import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Text that opens a JSON object with a quoted key.
 */
const JSON_OBJECT_OPENING = /\{\s*"[^"\n]*"\s*:/u;

/**
 * Stands for an interpolated value, so a key that is itself interpolated still reads as one.
 */
const HOLE = '0';

/**
 * Bans building JSON by interpolating values into a template literal, which neither quotes nor escapes them. A
 * `Schema.fromJsonString` codec encodes the value instead.
 */
export const noInterpolatedJson = defineRule({
  create: (context) => {
    return {
      TemplateLiteral: (node) => {
        const text = Array.join(
          Array.map(node.quasis, (quasi) => {
            return quasi.value.raw;
          }),
          HOLE,
        );

        if (!JSON_OBJECT_OPENING.test(text) || !Array.isReadonlyArrayNonEmpty(node.expressions)) {
          return;
        }

        context.report({
          messageId: 'interpolatedJson',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow interpolating values into JSON text; encode them with a Schema.fromJsonString codec.',
    },
    messages: {
      interpolatedJson: 'Do not build JSON in a template literal, which leaves values unescaped. Describe the shape with a `Schema` and encode it with a `Schema.fromJsonString` codec.',
    },
    type: 'problem',
  },
});
