import { Function, HashSet, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../shared/effect-source-scope.ts';
import { isIdentifierNamed } from '../shared/identifier-named.ts';

/**
 * Names of an id: `id`, or a camel-case name ending in `Id`, such as `draftId`.
 */
const ID_NAME = /^(?:id|[a-z][a-zA-Z0-9]*Id)$/u;

/**
 * Names of the schema of an id or a key that text carries, such as `DraftIdSchema` or `ImageKeySchema`.
 */
const ID_SCHEMA_NAME = /^[A-Z][a-zA-Z0-9]*(?:Id|Key)Schema$/u;

/**
 * Schema members that type a value as plain text.
 */
const PLAIN_TEXT_SCHEMAS = HashSet.make('NonEmptyString', 'String', 'Trimmed');

/**
 * The name a type annotation types: the parameter, property or class field it belongs to.
 */
const annotatedName = (annotation: ESTree.TSTypeAnnotation): Option.Option<string> => {
  return Match.value(annotation.parent).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.when(
      {
        type: 'Identifier',
      },
      (identifier) => {
        return Option.some(identifier.name);
      },
    ),
    Match.when(
      {
        key: {
          type: 'Identifier',
        },
      },
      ({ key }) => {
        return Option.some(key.name);
      },
    ),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a node is an identifier whose name matches a pattern.
 */
const isNamedLike = (node: ESTree.Node, pattern: RegExp): boolean => {
  return Option.exists(identifierName(node), (name) => {
    return pattern.test(name);
  });
};

/**
 * Whether an expression is a plain text schema: `Schema.String`, `Schema.NonEmptyString` or `Schema.Trimmed`.
 */
const isPlainTextSchema = (value: ESTree.Node): boolean => {
  return Match.value(value).pipe(
    Match.discriminator('type')('MemberExpression', ({ object, property }) => {
      return (
        isIdentifierNamed(object, 'Schema') &&
        Option.exists(identifierName(property), (name) => {
          return HashSet.has(PLAIN_TEXT_SCHEMAS, name);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object property names an id and its value is a plain text schema.
 */
const isPlainIdSchemaField = (property: ESTree.Node): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', ({ key, value }) => {
      return isNamedLike(key, ID_NAME) && isPlainTextSchema(value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type annotation types a parameter, property or field named as an id as `string`.
 */
const isPlainIdType = (annotation: ESTree.TSTypeAnnotation): boolean => {
  return (
    annotation.typeAnnotation.type === 'TSStringKeyword' &&
    Option.exists(annotatedName(annotation), (name) => {
      return ID_NAME.test(name);
    })
  );
};

/**
 * Whether a declarator names the schema of an id or a key and declares it as a plain text schema.
 */
const isPlainIdSchemaConstant = (declarator: ESTree.VariableDeclarator): boolean => {
  return (
    isNamedLike(declarator.id, ID_SCHEMA_NAME) &&
    Option.exists(Option.fromNullishOr(declarator.init), (init) => {
      return isPlainTextSchema(init);
    })
  );
};

/**
 * Requires ids to be branded: a parameter, property or field named `id` or `…Id` is not typed `string`, and a schema
 * field of that name is not `Schema.String`, and the schema of an id or a key (`…IdSchema`, `…KeySchema`) is not a
 * plain text schema.
 */
export const requireBrandedIds = defineRule({
  create: (context) => {
    return {
      Property: (node) => {
        if (!isPlainIdSchemaField(node)) {
          return;
        }

        context.report({
          messageId: 'plainIdSchema',
          node: node.value,
        });
      },
      TSTypeAnnotation: (node) => {
        if (!isPlainIdType(node)) {
          return;
        }

        context.report({
          messageId: 'plainIdType',
          node: node.typeAnnotation,
        });
      },
      VariableDeclarator: (node) => {
        if (isPlainIdSchemaConstant(node)) {
          context.report({
            messageId: 'plainIdSchemaConstant',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require ids to be branded types rather than plain strings.',
    },
    messages: {
      plainIdSchema: 'An id field must use the id kind’s branded schema (such as `DraftIdSchema`), not plain text.',
      plainIdSchemaConstant: 'The schema of an id or a key must be branded (`Schema.NonEmptyString.pipe(Schema.brand(…))`), not plain text.',
      plainIdType: 'An id must be typed by the id kind’s brand (such as `DraftId`), not `string`.',
    },
    type: 'problem',
  },
});
