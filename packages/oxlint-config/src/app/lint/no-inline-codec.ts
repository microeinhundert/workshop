import { Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

/**
 * The `Schema` functions that build a decoder or an encoder from a schema, such as `Schema.decodeUnknownEffect`.
 */
const CODEC_CONSTRUCTOR = /^Schema\.(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Promise|Result|Sync)$/u;

/**
 * The curried HTTP functions that build a codec from a schema and return the function that applies it, such as
 * `HttpServerResponse.schemaJson(schema)`.
 */
const HTTP_CODEC_CONSTRUCTOR =
  /^(?:HttpBody\.jsonSchema|HttpClientRequest\.schemaBodyJson|HttpClientResponse\.schema(?:BodyJson|BodyUrlParams|Headers|Json|NoBody)|HttpIncomingMessage\.schema(?:BodyJson|BodyUrlParams|Headers)|HttpServerResponse\.schemaJson|Multipart\.schema(?:Json|Persisted))$/u;

/**
 * Whether a node sits inside a function, where the codec it builds is rebuilt on every call.
 */
const insideFunction = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return false;
  }

  return parent.type === 'ArrowFunctionExpression' || parent.type === 'FunctionDeclaration' || parent.type === 'FunctionExpression' || insideFunction(parent);
};

/**
 * Name of the HTTP codec constructor a call makes, when it makes one inside a function.
 */
const httpCodecConstructor = (call: ESTree.CallExpression): Option.Option<string> => {
  return Option.filter(qualifiedMemberName(call.callee), (name) => {
    return HTTP_CODEC_CONSTRUCTOR.test(name) && insideFunction(call);
  });
};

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
 * the codec on every call, and calling a curried HTTP schema function (`HttpServerResponse.schemaJson(schema)`) inside a
 * function, which rebuilds it on every call too. The codec is built once, at module scope or in a factory that runs once per schema.
 */
export const noInlineCodec = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const constructor = Option.orElse(codecConstructor(node), () => {
          return httpCodecConstructor(node);
        });

        if (Option.isNone(constructor)) {
          return;
        }

        context.report({
          data: {
            constructor: constructor.value,
          },
          messageId: 'inlineCodec',
          node: Option.isSome(codecConstructor(node)) ? node.callee : node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow building a Schema codec and applying it in the same expression, or an HTTP schema codec inside a function.',
    },
    messages: {
      inlineCodec: '`{{constructor}}(…)` rebuilds the codec on every call. Build it once, as a module-scope constant or in a factory that runs once per schema, and call that.',
    },
    type: 'problem',
  },
});
