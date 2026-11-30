import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isNodeOfType, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * A name in CapitalCase that is more than an acronym: `StudioService`, not `STEPS` or `A`.
 */
const SERVICE_NAME = /^[A-Z][a-z]\w*$/u;

/**
 * The suffix a service's name loses in its binding, when something else is left of the name.
 */
const SERVICE_SUFFIX = /(?<=.)Service$/u;

/**
 * The name of the tag a namespace holds under its own name (`FileSystem` of `FileSystem.FileSystem`).
 */
const namespacedTag = ({ computed, object, property }: ESTree.MemberExpression): Option.Option<string> => {
  return pipe(
    identifierName(object),
    Option.filter(() => {
      return !computed;
    }),
    Option.filter((name) => {
      return isIdentifierNamed(property, name);
    }),
  );
};

/**
 * The name of the service an expression yields, when it is a bare tag (`Drafts`) or a namespaced one
 * (`FileSystem.FileSystem`).
 */
const tagName = (expression: ESTree.Node): Option.Option<string> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.discriminator('type')('MemberExpression', namespacedTag),
    Match.orElse(Option.none<string>),
  );
};

/**
 * The name a binding of a service takes: the tag in camelCase, with a trailing `Service` dropped.
 */
const bindingName = (tag: string): string => {
  return pipe(tag, String.replace(SERVICE_SUFFIX, ''), String.uncapitalize);
};

/**
 * What a `yield*` expression delegates to.
 */
const delegatedTo = (expression: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('YieldExpression', (yielded) => {
      return pipe(
        Option.liftPredicate(yielded, ({ delegate }) => {
          return delegate;
        }),
        Option.flatMap(({ argument }) => {
          return Option.fromNullishOr(argument);
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * The tag a declarator yields from.
 */
const yieldedTag = ({ init }: ESTree.VariableDeclarator): Option.Option<string> => {
  return pipe(
    Option.fromNullishOr(init),
    Option.flatMap(delegatedTo),
    Option.flatMap(tagName),
    Option.filter((name) => {
      return SERVICE_NAME.test(name);
    }),
  );
};

/**
 * The methods that hand a service to a callback: `Tag.use(callback)` and `Tag.useSync(callback)`.
 */
const USE_METHODS: readonly string[] = ['use', 'useSync'];

/**
 * The `use` functions of Effect's modules that hand their callback something other than a service: `Pool.use` an item
 * of the pool. (`Scope.use` takes no callback, and `HttpRouter.use` hands over the `HttpRouter` service.)
 */
const EFFECT_USE_FUNCTIONS: readonly string[] = ['Pool.use'];

/**
 * The tag a call hands to its callback (`Drafts` of `Drafts.use(…)`), when its callee is a `use` method of a tag and
 * not one of Effect's own `use` functions.
 */
const usedTag = (references: References, { callee }: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(callee, isNodeOfType('MemberExpression')),
    Option.filter((member) => {
      return !isReferenceTo(references, member, EFFECT_USE_FUNCTIONS);
    }),
    Option.filter(({ computed }) => {
      return !computed;
    }),
    Option.filter(({ property }) => {
      return Array.some(USE_METHODS, (method) => {
        return isIdentifierNamed(property, method);
      });
    }),
    Option.flatMap(({ object }) => {
      return tagName(object);
    }),
    Option.filter((name) => {
      return SERVICE_NAME.test(name);
    }),
  );
};

/**
 * The first parameter of the callback a call passes first, when it is a plain name.
 */
const callbackParameter = ({ arguments: callArguments }: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Array.head(callArguments),
    Option.filter(isRuntimeFunction),
    Option.flatMap(({ params }) => {
      return Array.head(params);
    }),
    Option.flatMap(Option.liftPredicate(isNodeOfType('Identifier'))),
  );
};

/**
 * Reports a binding of a service whose name is not the one its tag gives.
 */
const reportBinding = (context: Context, tag: string, binding: ESTree.Node): void => {
  const expected = bindingName(tag);

  if (isIdentifierNamed(binding, expected)) {
    return;
  }

  context.report({
    data: {
      expected,
      tag,
    },
    messageId: 'serviceBindingName',
    node: binding,
  });
};

/**
 * Names a service binding after its tag: the tag in camelCase, with a trailing `Service` dropped. It applies to the
 * binding of a `yield*` (`const studio = yield* StudioService`, `const fileSystem = yield* FileSystem.FileSystem`) and
 * to the first parameter of the callback of `Tag.use` and `Tag.useSync` (`Drafts.use((drafts) => …)`).
 */
export const serviceBindingName = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Option.match(Option.all([usedTag(references, node), callbackParameter(node)]), {
          onNone: Function.constVoid,
          onSome: ([tag, parameter]) => {
            reportBinding(context, tag, parameter);
          },
        });
      },
      VariableDeclarator: (node) => {
        Option.match(Option.all([yieldedTag(node), Option.liftPredicate(node.id, isNodeOfType('Identifier'))]), {
          onNone: Function.constVoid,
          onSome: ([tag, id]) => {
            reportBinding(context, tag, id);
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Name a service binding after its tag.',
    },
    messages: {
      serviceBindingName: 'Name the binding of `{{tag}}` `{{expected}}`: the tag in camelCase, with a trailing `Service` dropped.',
    },
    type: 'suggestion',
  },
});
