import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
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
 * The `Config` constructor that reads a variable through a schema, plain text unless the schema is `Schema.Redacted`.
 */
const SCHEMA_CONFIG = 'Config.schema';

/**
 * The words that name a credential: a DSN holds its service's key, and a proxy URL may hold a user and password.
 */
const SECRET_WORDS = ['dsn', 'key', 'password', 'proxy', 'secret', 'token'];

/**
 * The boundary between two words of a `camelCase` name, such as the one in `apiKey`.
 */
const CAMEL_BOUNDARY = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;

/**
 * The separators between the words of a `SNAKE_CASE`, `kebab-case` or dotted name.
 */
const WORD_SEPARATOR = /[_.-]/u;

/**
 * Whether a variable name holds a credential: one of its words, in `SNAKE_CASE` (`ANTHROPIC_API_KEY`) or `camelCase`
 * (`accessToken`), is a key, secret, token, password, DSN or proxy.
 */
const isSecretName = (name: string): boolean => {
  const words = pipe(name, String.replaceAll(CAMEL_BOUNDARY, '$<lower>_$<upper>'), String.toLowerCase, String.split(WORD_SEPARATOR));

  return Array.some(words, (word) => {
    return Array.contains(SECRET_WORDS, word);
  });
};

/**
 * An expression as written, or the initializer of the module constant it names.
 */
const resolvedExpression = (sourceCode: SourceCode, expression: ESTree.Expression): ESTree.Expression => {
  const unwrapped = unwrapTypedExpression(expression);

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.match(Option.flatMap(resolveVariable(sourceCode, identifier), stableConstInitializer), {
        onNone: Function.constant(unwrapped),
        onSome: (initializer) => {
          return resolvedExpression(sourceCode, initializer);
        },
      });
    }),
    Match.orElse(Function.constant(unwrapped)),
  );
};

/**
 * The string a name argument writes, inline or as the initializer of a constant of the module.
 */
const nameText = (sourceCode: SourceCode, name: ESTree.Expression): Option.Option<string> => {
  const resolved = resolvedExpression(sourceCode, name);

  return Match.value(resolved).pipe(
    Match.discriminator('type')('Literal', (literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a call's argument is an expression, rather than a spread or missing.
 */
const expressionArgument = (argument: ESTree.CallExpression['arguments'][number] | undefined): Option.Option<ESTree.Expression> => {
  return Option.filter(Option.fromUndefinedOr(argument), (present): present is ESTree.Expression => {
    return present.type !== 'SpreadElement';
  });
};

/**
 * Whether a schema, as written or as the constant it names, is a `Schema.Redacted(…)` call.
 */
const isRedactedSchema = (sourceCode: SourceCode, references: References, schema: ESTree.Expression): boolean => {
  const resolved = resolvedExpression(sourceCode, schema);

  return resolved.type === 'CallExpression' && isReferenceTo(references, resolved.callee, ['Schema.Redacted']);
};

/**
 * The name argument of a `Config` read that holds its variable as plain text: the first argument of `Config.String`
 * and `Config.NonEmptyString`, and the second of a `Config.schema` whose schema is not `Schema.Redacted`.
 */
const plainTextName = (sourceCode: SourceCode, references: References, node: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  if (isReferenceTo(references, node.callee, PLAIN_TEXT_CONFIGS)) {
    return expressionArgument(node.arguments[0]);
  }

  if (!isReferenceTo(references, node.callee, [SCHEMA_CONFIG])) {
    return Option.none();
  }

  const plainSchema = Option.filter(expressionArgument(node.arguments[0]), (schema) => {
    return !isRedactedSchema(sourceCode, references, schema);
  });

  return Option.flatMap(plainSchema, () => {
    return expressionArgument(node.arguments[1]);
  });
};

/**
 * Requires a credential read from the environment to be redacted, through `Config.Redacted` or a `Config.schema` of a
 * `Schema.Redacted`: a plain `Config.String` or `Config.schema` of a variable named for a key, secret, token, password,
 * DSN or proxy holds the credential as a plain value, which a log line, an error message or a span attribute prints; a
 * `Redacted` prints as `<redacted>` until `Redacted.value` reads it at the one call that sends it.
 */
export const redactedSecretConfig = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT);

    return {
      CallExpression: (node) => {
        const secretName = Option.filter(
          Option.flatMap(plainTextName(context.sourceCode, references, node), (name) => {
            return nameText(context.sourceCode, name);
          }),
          isSecretName,
        );

        if (Option.isNone(secretName)) {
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
      description: 'Require `Config.Redacted` or a `Schema.Redacted` schema for a variable named for a key, secret, token, password, DSN or proxy.',
    },
    messages: {
      plainSecret:
        'This variable holds a credential, which a plain value prints in every log line, error and span that carries it. Read it with `Config.Redacted`, or `Config.schema` of a `Schema.Redacted`, and unwrap it with `Redacted.value` only where it is sent.',
    },
    type: 'problem',
  },
});
