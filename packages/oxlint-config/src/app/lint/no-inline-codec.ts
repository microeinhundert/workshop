import { Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isPipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isNodeOfType, isRuntimeFunction, listsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The `Schema` functions that build a decoder, an encoder or a guard from a schema, such as
 * `Schema.decodeUnknownEffect` and `Schema.is`.
 */
const CODEC_CONSTRUCTOR = /^Schema\.(?:is|(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Promise|Result|Sync))$/u;

/**
 * The HTTP functions that build a parser or encoder from a schema when called and return
 * what applies it (a function or an Effect that closes over it), such as
 * `HttpServerResponse.schemaJson(schema)` and `HttpServerRequest.schemaHeaders(schema)`.
 */
const HTTP_CODEC_CONSTRUCTOR =
  /^(?:HttpBody\.jsonSchema|HttpClientRequest\.schemaBodyJson|HttpClientResponse\.schema(?:BodyJson|BodyUrlParams|Headers|Json|NoBody)|HttpIncomingMessage\.schema(?:BodyJson|BodyUrlParams|Headers)|HttpRouter\.schema(?:Json|NoBody|Params|PathParams)|HttpServerRequest\.schema(?:BodyForm|BodyFormJson|BodyJson|BodyMultipart|BodyUrlParams|Cookies|Headers|SearchParams)|HttpServerResponse\.schemaJson|Multipart\.schema(?:Json|Persisted))$/u;

/**
 * Whether a node sits inside a function, where the codec it builds is rebuilt on every call.
 */
const isInsideFunction = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return false;
  }

  return isRuntimeFunction(parent) || isInsideFunction(parent);
};

/**
 * Whether a name is an HTTP codec constructor used inside a function.
 */
const isHttpCodecInsideFunction = (name: string, node: ESTree.Node): boolean => {
  return HTTP_CODEC_CONSTRUCTOR.test(name) && isInsideFunction(node);
};

/**
 * Name of the HTTP codec constructor a call makes, when it makes one inside a function.
 */
const httpCodecConstructor = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  return Option.filter(referencePath(references, call.callee), (name) => {
    return isHttpCodecInsideFunction(name, call);
  });
};

/**
 * Name of the HTTP codec constructor a function receives as an argument, as in
 * `Schema.pipe(HttpServerRequest.schemaHeaders)`, inside a function.
 */
const httpCodecArgument = (references: References, member: ESTree.MemberExpression): Option.Option<string> => {
  const { parent } = member;

  if (parent.type !== 'CallExpression' || parent.callee === member) {
    return Option.none();
  }

  return Option.filter(referencePath(references, member), (name) => {
    return isHttpCodecInsideFunction(name, member);
  });
};

/**
 * Name of the codec constructor a call's callee calls, as in `Schema.decodeEffect(schema)(value)`.
 */
const codecConstructor = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('CallExpression', (constructorCall) => {
      return Option.filter(referencePath(references, constructorCall.callee), (name) => {
        return CODEC_CONSTRUCTOR.test(name);
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a call runs the steps it receives on every run: `pipe(…)`, `.pipe(…)` or `Effect.flatMap(…)`.
 */
const isStepRunner = (references: References, call: ESTree.CallExpression): boolean => {
  return isPipeCall(references, call) || isReferenceTo(references, call.callee, ['Effect.flatMap']);
};

/**
 * Whether a call is an argument of a call that runs it as a step, as in `json.pipe(Schema.decodeEffect(schema))`.
 */
const isStepArgument = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    Option.liftPredicate(call.parent, isNodeOfType('CallExpression')),
    Option.exists((runner) => {
      return listsNode(runner.arguments, call) && isStepRunner(references, runner);
    }),
  );
};

/**
 * Name of the codec constructor a call makes as a step of a pipe or of `Effect.flatMap` inside a function, as in
 * `json.pipe(Schema.decodeEffect(schema))`, which rebuilds the codec on every call of the function.
 */
const codecStep = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  if (!isStepArgument(references, call) || !isInsideFunction(call)) {
    return Option.none();
  }

  return Option.filter(referencePath(references, call.callee), (name) => {
    return CODEC_CONSTRUCTOR.test(name);
  });
};

/**
 * Reports a node for the codec constructor it names, when it names one.
 */
const reportConstructor = (context: Context, messageId: 'inlineCodec' | 'inlineHttpCodec') => {
  return (node: ESTree.Node, constructor: Option.Option<string>): void => {
    if (Option.isNone(constructor)) {
      return;
    }

    context.report({
      data: {
        constructor: constructor.value,
      },
      messageId,
      node,
    });
  };
};

/**
 * Bans building a codec or a guard and applying it in one expression (`Schema.decodeEffect(schema)(value)`,
 * `Schema.is(schema)(value)`) or as a step of
 * `pipe`, `.pipe` or `Effect.flatMap` inside a function, which rebuilds the codec on every call, and calling a curried
 * HTTP schema function (`HttpServerResponse.schemaJson(schema)`) inside a function or handing it to `pipe`, which
 * rebuilds it on every call too. A Schema codec is built once, at module scope or in a factory that runs once per
 * schema; an HTTP schema codec is built at module scope.
 */
export const noInlineCodec = defineRule({
  create: (context) => {
    const reportCodec = reportConstructor(context, 'inlineCodec');
    const reportHttpCodec = reportConstructor(context, 'inlineHttpCodec');
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/http');

    return {
      CallExpression: (node) => {
        reportCodec(node.callee, codecConstructor(references, node));
        reportCodec(node, codecStep(references, node));
        reportHttpCodec(node, httpCodecConstructor(references, node));
      },
      MemberExpression: (node) => {
        reportHttpCodec(node, httpCodecArgument(references, node));
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow building a Schema codec and applying it in the same expression, or an HTTP schema codec inside a function.',
    },
    messages: {
      inlineCodec: '`{{constructor}}(…)` builds its parser on every call, and compiles any schema built inline again. Build it once, as a module-scope constant or in a factory that runs once per schema, and call that.',
      inlineHttpCodec: '`{{constructor}}` builds its codec when it is called, so inside a function it rebuilds it on every call. Build it once as a module-scope constant and use that.',
    },
    type: 'problem',
  },
});
