import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { identifierName } from '../../shared/lib/identifier-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { type Keyed, staticKeyName } from '../../shared/lib/static-name.ts';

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
const PLAIN_TEXT_SCHEMAS = ['Schema.NonEmptyString', 'Schema.String', 'Schema.Trimmed'];

/**
 * Schema constructors that make the schema they take optional or nullable, leaving its values as they are.
 */
const OPTIONAL_SCHEMAS = ['Schema.NullOr', 'Schema.NullishOr', 'Schema.UndefinedOr', 'Schema.optional', 'Schema.optionalKey'];

/**
 * The schema constructor that brands the schema it is piped over.
 */
const BRAND = ['Schema.brand'];

/**
 * Types that leave the values of a union as they are: `undefined` and `null` beside `string`.
 */
const isNullishType = pipe(isNodeOfType('TSUndefinedKeyword'), Predicate.or(isNodeOfType('TSNullKeyword')));

/**
 * Types of plain text, or of nothing: `string`, `undefined` and `null`.
 */
const isStringOrNullishType = pipe(isNodeOfType('TSStringKeyword'), Predicate.or(isNullishType));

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
    Match.discriminator('type')('PropertyDefinition', 'TSPropertySignature', staticKeyName),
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
 * Whether a pipe step is a schema step other than a brand, as `Schema.check(…)`.
 */
const isUnbrandedStep = (references: References, step: ESTree.Node): boolean => {
  return Match.value(step).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceStartingWith(references, callee, 'Schema.') && !isReferenceTo(references, callee, BRAND);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The schema a call keeps the values of: the schema an optional or nullable constructor takes
 * (`Schema.optional(Schema.String)`), or the schema piped through schema steps none of which brands it
 * (`Schema.String.pipe(Schema.check(…))`).
 */
const unbrandedInnerSchema = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  if (isReferenceTo(references, call.callee, OPTIONAL_SCHEMAS)) {
    return Array.head(call.arguments);
  }

  return pipe(
    pipeCall(references, call),
    Option.filter(({ steps }) => {
      return Array.every(steps, (step) => {
        return isUnbrandedStep(references, step);
      });
    }),
    Option.map(({ value }) => {
      return value;
    }),
  );
};

/**
 * Whether an expression is a plain text schema: `Schema.String`, `Schema.NonEmptyString` or `Schema.Trimmed`, also
 * made optional or nullable or piped through steps that do not brand it.
 */
const isPlainTextSchema = (references: References, value: ESTree.Node): boolean => {
  return (
    isReferenceTo(references, value, PLAIN_TEXT_SCHEMAS) ||
    pipe(
      Option.liftPredicate(value, isNodeOfType('CallExpression')),
      Option.flatMap((call) => {
        return unbrandedInnerSchema(references, call);
      }),
      Option.exists((inner) => {
        return isPlainTextSchema(references, inner);
      }),
    )
  );
};

/**
 * Whether a key names an id, written as an identifier or a string (`draftId`, `'draftId'`).
 */
const isIdKey = (keyed: Keyed): boolean => {
  return Option.exists(staticKeyName(keyed), (name) => {
    return ID_NAME.test(name);
  });
};

/**
 * Whether an object property names an id and its value is a plain text schema.
 */
const isPlainIdSchemaField = (references: References, property: ESTree.Node): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (field) => {
      return isIdKey(field) && isPlainTextSchema(references, field.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type is plain text: `string`, or a union of `string` with `undefined` or `null`.
 */
const isPlainStringType = (type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSStringKeyword', Function.constTrue),
    Match.discriminator('type')('TSUnionType', ({ types }) => {
      return Array.every(types, isStringOrNullishType) && Array.some(types, isNodeOfType('TSStringKeyword'));
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type annotation types a parameter, property or field named as an id as plain text.
 */
const isPlainIdType = (annotation: ESTree.TSTypeAnnotation): boolean => {
  return (
    isPlainStringType(annotation.typeAnnotation) &&
    Option.exists(annotatedName(annotation), (name) => {
      return ID_NAME.test(name);
    })
  );
};

/**
 * Whether a declarator names the schema of an id or a key and declares it as a plain text schema.
 */
const isPlainIdSchemaConstant = (references: References, declarator: ESTree.VariableDeclarator): boolean => {
  return (
    isNamedLike(declarator.id, ID_SCHEMA_NAME) &&
    Option.exists(Option.fromNullishOr(declarator.init), (init) => {
      return isPlainTextSchema(references, init);
    })
  );
};

/**
 * Reports a schema field named like an id whose schema is plain text, at its schema.
 */
const reportPlainIdSchemaField = (context: Context, references: References, property: ESTree.AssignmentTargetProperty | ESTree.BindingProperty | ESTree.ObjectMethodProperty | ESTree.ObjectProperty) => {
  if (!isPlainIdSchemaField(references, property)) {
    return;
  }

  context.report({
    messageId: 'plainIdSchema',
    node: property.value,
  });
};

/**
 * Requires ids to be branded: a parameter, property or field named `id` or `…Id`, under an identifier or a string key,
 * is not typed `string` (alone or beside `undefined` or `null`), a schema field of that name is not a plain text schema
 * (`Schema.String`, also inside `Schema.optional`, `Schema.NullOr` and the like, or piped through steps without
 * `Schema.brand`), and the schema of an id or a key (`…IdSchema`, `…KeySchema`) is not one either.
 */
export const requireBrandedIds = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      Property: (node) => {
        reportPlainIdSchemaField(context, references, node);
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
        if (isPlainIdSchemaConstant(references, node)) {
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
