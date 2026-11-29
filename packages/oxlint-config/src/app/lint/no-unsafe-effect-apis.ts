import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type Options } from 'vite-plus/lint/plugins';

import { packageAndGlobalReferences, referencePath } from '../../shared/lib/references.ts';

/**
 * The qualified unsafe APIs the rule options allow, such as `Layer.makeMemoMapUnsafe`.
 */
const allowedApis = (option: Options[number] | undefined): readonly string[] => {
  if (!Predicate.hasProperty(option, 'allow') || !Array.isArray(option.allow)) {
    return [];
  }

  return Array.filter(option.allow, Predicate.isString);
};

/**
 * The packages whose modules the rule checks.
 */
const EFFECT_PACKAGES = ['effect', '@effect/platform-node', '@effect/ui'];

/**
 * The module and member a reference path ends in, `HttpServerResponse.jsonUnsafe` of
 * `http.HttpServerResponse.jsonUnsafe`, so a module reads the same whatever subpath it is imported from.
 */
const moduleMember = (path: string): string => {
  return pipe(path, String.split('.'), Array.takeRight(2), Array.join('.'));
};

/**
 * Whether a qualified member is an unsafe API of a module: `Module.nameUnsafe`.
 */
const isUnsafeApi = (qualified: string): boolean => {
  return /^[A-Z]\w*\.\w+Unsafe$/u.test(qualified) && String.isNonEmpty(qualified);
};

/**
 * Bans the `*Unsafe` functions of Effect's modules, which act outside any runtime: they read no service, cannot be
 * replaced in tests and skip the checks of their safe counterparts. The few that must exist before a runtime does
 * are listed, each with its reason, in the rule's `allow` option.
 */
export const noUnsafeEffectApis = defineRule({
  create: (context) => {
    const allowed = allowedApis(context.options[0]);
    const references = packageAndGlobalReferences(context.sourceCode, ...EFFECT_PACKAGES);

    return {
      MemberExpression: (node) => {
        const api = Option.filter(Option.map(referencePath(references, node), moduleMember), (qualified) => {
          return isUnsafeApi(qualified) && !Array.contains(allowed, qualified);
        });

        if (Option.isNone(api)) {
          return;
        }

        context.report({
          data: {
            api: api.value,
          },
          messageId: 'unsafeApi',
          node,
        });
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        allow: [],
      },
    ],
    docs: {
      description: 'Disallow the *Unsafe functions of Effect modules unless the options allow them.',
    },
    messages: {
      unsafeApi: '`{{api}}` acts outside any runtime. Read the service or use the safe counterpart; if it must exist before a runtime does, allow it with its reason in the lint configuration.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          allow: {
            items: {
              type: 'string',
            },
            type: 'array',
          },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
