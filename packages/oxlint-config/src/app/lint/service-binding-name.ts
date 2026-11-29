import { Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';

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
 * Names a service binding (`const drafts = yield* Drafts`) after its tag: the tag in camelCase, with a trailing
 * `Service` dropped (`const studio = yield* StudioService`, `const fileSystem = yield* FileSystem.FileSystem`).
 */
export const serviceBindingName = defineRule({
  create: (context) => {
    return {
      VariableDeclarator: (node) => {
        const tag = yieldedTag(node);

        if (Option.isNone(tag) || node.id.type !== 'Identifier' || node.id.name === bindingName(tag.value)) {
          return;
        }

        context.report({
          data: {
            expected: bindingName(tag.value),
            tag: tag.value,
          },
          messageId: 'serviceBindingName',
          node: node.id,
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
