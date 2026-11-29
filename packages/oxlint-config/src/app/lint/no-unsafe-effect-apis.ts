import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree, type Options } from 'vite-plus/lint/plugins';

import { destructuredPath, packageAndGlobalReferences, referencePath } from '../../shared/lib/references.ts';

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
 * Whether a qualified member is an unsafe API of a module, named with the suffix (`Semaphore.makeUnsafe`) or with the
 * prefix (`Tool.unsafeSecureJsonParse`).
 */
const isUnsafeApi = (qualified: string): boolean => {
  return /^[A-Z]\w*\.(?:\w+Unsafe|unsafe[A-Z]\w*)$/u.test(qualified);
};

/**
 * Bans the unsafe functions of Effect's modules (`Module.nameUnsafe`, `Module.unsafeName`), which either throw
 * instead of failing in the error channel (`BigDecimal.divideUnsafe`, `DateTime.makeUnsafe`) or act outside any runtime
 * (they read no service and cannot be replaced in tests), skipping the checks of their safe counterparts. A read is
 * reported as a member (`Semaphore.makeUnsafe`), at an import by name (`import { makeUnsafe } from 'effect/Semaphore'`)
 * and at a destructuring (`const { makeUnsafe } = Semaphore`). The few that must exist before a runtime does are
 * listed, each with its reason, in the rule's `allow` option.
 */
export const noUnsafeEffectApis = defineRule({
  create: (context) => {
    const allowed = allowedApis(context.options[0]);
    const references = packageAndGlobalReferences(context.sourceCode, ...EFFECT_PACKAGES);

    /**
     * Reports a node when the path it reads is an unsafe API the options do not allow.
     */
    const reportUnsafe = (path: Option.Option<string>, node: ESTree.Node) => {
      const api = Option.filter(Option.map(path, moduleMember), (qualified) => {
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
    };

    return {
      ImportSpecifier: (node) => {
        reportUnsafe(referencePath(references, node.local), node);
      },
      MemberExpression: (node) => {
        reportUnsafe(referencePath(references, node), node);
      },
      Property: (node) => {
        reportUnsafe(destructuredPath(references, node), node);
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
      description: 'Disallow the *Unsafe and unsafe* functions of Effect modules unless the options allow them.',
    },
    messages: {
      unsafeApi:
        '`{{api}}` is an unsafe variant: it either throws instead of failing in the error channel or acts outside the runtime. Use the safe variant where the module has one (returning an Effect, Option or Result) or read the service; if the code needs it, because it must exist before a runtime does or no safe variant exists, allow it with its reason in the lint configuration.',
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
