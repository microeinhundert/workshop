import { Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

/**
 * The `Schema` functions that build a decoder or an encoder from a schema, such as `Schema.decodeUnknownEffect`.
 */
const CODEC_CONSTRUCTOR = /^Schema\.(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Promise|Result|Sync)$/u;

/**
 * Name of the codec constructor a call's callee calls, as in `Schema.decodeEffect(schema)(value)`.
 */
const codecConstructor = (call: ESTree.CallExpression): Option.Option<string> => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('CallExpression', (constructorCall) => {
      return Option.filter(qualifiedMemberName(constructorCall.callee), (name) => {
        return CODEC_CONSTRUCTOR.test(name);
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Bans building a codec and applying it in one expression (`Schema.decodeEffect(schema)(value)`), which rebuilds
 * the codec on every call. The codec is built once, at module scope or in a factory that runs once per schema.
 */
export const noInlineCodec = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const constructor = codecConstructor(node);

        if (Option.isNone(constructor)) {
          return;
        }

        context.report({
          data: {
            constructor: constructor.value,
          },
          messageId: 'inlineCodec',
          node: node.callee,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow building a Schema codec and applying it in the same expression.',
    },
    messages: {
      inlineCodec: '`{{constructor}}(…)(value)` rebuilds the codec on every call. Build it once, as a module-scope constant or in a factory that runs once per schema, and call that.',
    },
    type: 'problem',
  },
});
