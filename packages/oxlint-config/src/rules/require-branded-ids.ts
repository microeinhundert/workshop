import { HashSet, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Names of an id: `id`, or a camel-case name ending in `Id`, such as `draftId`.
 */
const ID_NAME = /^(?:id|[a-z][a-zA-Z0-9]*Id)$/u;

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
 * Whether an expression is a plain text schema: `Schema.String`, `Schema.NonEmptyString` or `Schema.Trimmed`.
 */
const isPlainTextSchema = (value: ESTree.Node): boolean => {
  return value.type === 'MemberExpression' && value.object.type === 'Identifier' && value.object.name === 'Schema' && value.property.type === 'Identifier' && HashSet.has(PLAIN_TEXT_SCHEMAS, value.property.name);
};

/**
 * Whether an object property names an id and its value is a plain text schema.
 */
const isPlainIdSchemaField = (property: ESTree.Node): boolean => {
  return property.type === 'Property' && property.key.type === 'Identifier' && ID_NAME.test(property.key.name) && isPlainTextSchema(property.value);
};

/**
 * Requires ids to be branded: a parameter, property or field named `id` or `…Id` is not typed `string`, and a schema
 * field of that name is not `Schema.String`.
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
        if (
          node.typeAnnotation.type !== 'TSStringKeyword' ||
          !Option.exists(annotatedName(node), (name) => {
            return ID_NAME.test(name);
          })
        ) {
          return;
        }

        context.report({
          messageId: 'plainIdType',
          node: node.typeAnnotation,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require ids to be branded types rather than plain strings.',
    },
    messages: {
      plainIdSchema: 'An id field must use the id kind’s branded schema (such as `DraftIdSchema`), not plain text.',
      plainIdType: 'An id must be typed by the id kind’s brand (such as `DraftId`), not `string`.',
    },
    type: 'problem',
  },
});
