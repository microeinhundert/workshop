import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree, type Options } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { destructuredPath, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The unsafe APIs the rule options allow, such as `Layer.makeMemoMapUnsafe` or, for a method called on a value, `.pollUnsafe`.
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
 * Whether a method name is an unsafe one, named with the suffix (`pollUnsafe`) or with the prefix (`unsafeRun`).
 */
const isUnsafeMethod = (name: string): boolean => {
  return /^(?:\w+Unsafe|unsafe[A-Z]\w*)$/u.test(name);
};

/**
 * The unsafe method a call invokes on a value (`.pollUnsafe` of `fiber.pollUnsafe()`) that the options do not allow;
 * a member of an Effect module is the member branch's.
 */
const unsafeMethodOf = (references: References, allowed: readonly string[], call: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(call.callee, (callee): callee is ESTree.MemberExpression => {
      return callee.type === 'MemberExpression';
    }),
    Option.filter((callee) => {
      return !Option.exists(referencePath(references, callee), (path) => {
        return isUnsafeApi(moduleMember(path));
      });
    }),
    Option.flatMap(memberName),
    Option.filter(isUnsafeMethod),
    Option.map((name) => {
      return `.${name}`;
    }),
    Option.filter((api) => {
      return !Array.contains(allowed, api);
    }),
  );
};

/**
 * The visitor that reports a call of an unsafe method on a value the options do not allow.
 */
const unsafeMethodReporter = (context: Context, references: References, allowed: readonly string[]) => {
  return (call: ESTree.CallExpression) => {
    Option.match(unsafeMethodOf(references, allowed, call), {
      onNone: Function.constVoid,
      onSome: (api) => {
        context.report({
          data: {
            api,
          },
          messageId: 'unsafeApi',
          node: call,
        });
      },
    });
  };
};

/**
 * Bans the unsafe functions of Effect's modules (`Module.nameUnsafe`, `Module.unsafeName`), which either throw
 * instead of failing in the error channel (`BigDecimal.divideUnsafe`, `DateTime.makeUnsafe`) or act outside any runtime
 * (they read no service and cannot be replaced in tests), skipping the checks of their safe counterparts. A read is
 * reported as a member (`Semaphore.makeUnsafe`), at an import by name (`import { makeUnsafe } from 'effect/Semaphore'`)
 * and at a destructuring (`const { makeUnsafe } = Semaphore`). A method called on a value (`fiber.pollUnsafe()`,
 * `fiber.interruptUnsafe()`) is reported too, as `.pollUnsafe` in the message and in the `allow` option. The few that must exist before a runtime does are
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

      if (Option.isSome(api)) {
        context.report({
          data: {
            api: api.value,
          },
          messageId: 'unsafeApi',
          node,
        });
      }
    };

    return {
      CallExpression: unsafeMethodReporter(context, references, allowed),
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
