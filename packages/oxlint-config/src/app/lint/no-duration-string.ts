import { Array, Option, Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * A string that is a whole Effect duration input and nothing else, such as `'20 seconds'` or `'250 millis'`.
 */
const DURATION_STRING = /^\d+(?:\.\d+)? (?:nanos?|micros?|millis?|seconds?|minutes?|hours?|days?|weeks?)$/u;

/**
 * Rejects a time span written as a string, such as `Effect.sleep('2 seconds')`; the Studio writes every span with a
 * `Duration` constructor (`Duration.seconds(2)`), so spans read, compare and convert the same way everywhere. Prose
 * that merely mentions a span, such as `'Wait 20 seconds'`, is not a duration input and passes.
 */
export const noDurationString = defineRule({
  create: (context) => {
    return {
      Literal: (node) => {
        if (!Predicate.isString(node.value) || !DURATION_STRING.test(node.value)) {
          return;
        }

        context.report({
          messageId: 'durationString',
          node,
        });
      },
      TemplateLiteral: (node) => {
        const isDuration = Option.exists(Array.head(node.quasis), (quasi) => {
          return DURATION_STRING.test(quasi.value.raw);
        });

        if (Array.isReadonlyArrayNonEmpty(node.expressions) || !isDuration) {
          return;
        }

        context.report({
          messageId: 'durationString',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a time span written as a string; write it with a Duration constructor.',
    },
    messages: {
      durationString: 'Write this time span with a `Duration` constructor, such as `Duration.seconds(2)`, not a string.',
    },
    type: 'suggestion',
  },
});
