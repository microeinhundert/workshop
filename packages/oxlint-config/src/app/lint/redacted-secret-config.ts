import { Array, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { importedPath, packageImports } from '../../shared/lib/module-imports.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The package whose `Config` reads the environment.
 */
const EFFECT = 'effect';

/**
 * The `Config` constructors that read a variable as plain text.
 */
const PLAIN_TEXT_CONFIGS = ['Config.NonEmptyString', 'Config.String'];

/**
 * A variable name that holds a credential: a `KEY`, `SECRET`, `TOKEN` or `PASSWORD` word of a `SNAKE_CASE` name.
 */
const SECRET_NAME = /(?:^|_)(?:KEY|PASSWORD|SECRET|TOKEN)(?:_|$)/iu;

/**
 * The string a name argument writes, inline or as the initializer of a constant of the module.
 */
const nameText = (sourceCode: SourceCode, name: ESTree.Expression): Option.Option<string> => {
  const unwrapped = unwrapTypedExpression(name);

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('Literal', (literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.flatMap(Option.flatMap(resolveVariable(sourceCode, identifier), stableConstInitializer), (initializer) => {
        return nameText(sourceCode, initializer);
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Requires a credential read from the environment to be `Config.Redacted`: a `Config.String` of a variable named for a
 * key, secret, token or password holds the credential as a plain string, which a log line, an error message or a
 * span attribute prints; a `Redacted` prints as `<redacted>` until `Redacted.value` reads it at the one call that sends it.
 */
export const redactedSecretConfig = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      CallExpression: (node) => {
        const [name] = node.arguments;

        if (Predicate.isUndefined(name) || name.type === 'SpreadElement') {
          return;
        }

        const isPlainText = Option.exists(importedPath(imports, node.callee), (path) => {
          return Array.contains(PLAIN_TEXT_CONFIGS, path);
        });

        if (
          !isPlainText ||
          !Option.exists(nameText(context.sourceCode, name), (text) => {
            return SECRET_NAME.test(text);
          })
        ) {
          return;
        }

        context.report({
          messageId: 'plainSecret',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Config.Redacted` for a variable named for a key, secret, token or password.',
    },
    messages: {
      plainSecret: 'This variable holds a credential, which a plain string prints in every log line, error and span that carries it. Read it with `Config.Redacted` and unwrap it with `Redacted.value` only where it is sent.',
    },
    type: 'problem',
  },
});
