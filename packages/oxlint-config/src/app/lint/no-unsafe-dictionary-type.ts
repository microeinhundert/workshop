import { Array, HashSet, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { visibleTypeAlias } from '../../shared/lib/type-alias-resolution.ts';
import { createTypeEnvironment, type TypeEnvironment } from '../../shared/lib/type-environment.ts';
import { typeReferenceName } from '../../shared/lib/type-references.ts';
import { classifyUnsafeDictionary, classifyUnsafeDictionaryValue, type UnsafeValue } from '../../shared/lib/unsafe-dictionary.ts';

/**
 * Node types of TypeScript type expressions, whose enclosing dictionaries are reported instead of the types inside
 * them.
 */
const TYPE_NODE_TYPES = HashSet.make(
  'JSDocNonNullableType',
  'JSDocNullableType',
  'JSDocUnknownType',
  'TSAnyKeyword',
  'TSArrayType',
  'TSBigIntKeyword',
  'TSBooleanKeyword',
  'TSConditionalType',
  'TSConstructorType',
  'TSFunctionType',
  'TSImportType',
  'TSIndexedAccessType',
  'TSInferType',
  'TSIntersectionType',
  'TSIntrinsicKeyword',
  'TSLiteralType',
  'TSMappedType',
  'TSNamedTupleMember',
  'TSNeverKeyword',
  'TSNullKeyword',
  'TSNumberKeyword',
  'TSObjectKeyword',
  'TSParenthesizedType',
  'TSStringKeyword',
  'TSSymbolKeyword',
  'TSTemplateLiteralType',
  'TSThisType',
  'TSTupleType',
  'TSTypeLiteral',
  'TSTypeOperator',
  'TSTypePredicate',
  'TSTypeQuery',
  'TSTypeReference',
  'TSUndefinedKeyword',
  'TSUnionType',
  'TSUnknownKeyword',
  'TSVoidKeyword',
);

/**
 * Whether a node is a TypeScript type expression.
 */
const isTypeNode = (node: ESTree.Node): node is ESTree.TSType => {
  return HashSet.has(TYPE_NODE_TYPES, node.type);
};

/**
 * Whether a type sits inside a type alias declaration.
 */
const isInsideTypeAliasDeclaration = (type: ESTree.TSType): boolean => {
  return Array.some(ancestorsBelowProgram(type), (ancestor) => {
    return ancestor.type === 'TSTypeAliasDeclaration';
  });
};

/**
 * Whether a type is a plain use of a visible local alias outside alias declarations; the alias itself is reported
 * instead.
 */
const isPlainAliasConsumerUse = (type: ESTree.TSType, environment: TypeEnvironment): boolean => {
  if (type.type !== 'TSTypeReference' || (type.typeArguments?.params.length ?? 0) > 0) {
    return false;
  }

  const isVisibleAlias = Option.exists(typeReferenceName(type), (name) => {
    return Option.isSome(visibleTypeAlias(name, type, environment.typeAliases));
  });

  return isVisibleAlias && !isInsideTypeAliasDeclaration(type);
};

/**
 * Whether a type sits inside the constraint of a type parameter, where broad dictionaries only bound generic inputs.
 */
const isInsideTypeParameterConstraint = (type: ESTree.TSType): boolean => {
  const lineage = [type, ...ancestorsBelowProgram(type)];

  return Array.some(Array.zip(lineage, Array.drop(lineage, 1)), ([child, parent]) => {
    return parent.type === 'TSTypeParameter' && parent.constraint === child;
  });
};

/**
 * Whether an enclosing type is itself an unsafe dictionary, which is reported instead.
 */
const isInsideUnsafeDictionary = (type: ESTree.TSType, environment: TypeEnvironment): boolean => {
  return Array.some(ancestorsBelowProgram(type), (ancestor) => {
    return isTypeNode(ancestor) && Option.isSome(classifyUnsafeDictionary(ancestor, environment));
  });
};

/**
 * Unsafe value type of the outermost unsafe dictionary a type expression is, outside constraints and plain alias uses.
 */
const reportableUnsafeValue = (type: ESTree.TSType, environment: TypeEnvironment): Option.Option<UnsafeValue> => {
  if (isInsideTypeParameterConstraint(type) || isPlainAliasConsumerUse(type, environment)) {
    return Option.none();
  }

  const unsafeValue = classifyUnsafeDictionary(type, environment);

  if (Option.isNone(unsafeValue) || isInsideUnsafeDictionary(type, environment)) {
    return Option.none();
  }

  return unsafeValue;
};

/**
 * Disallows object-dictionary contracts whose direct value type is an unsafe escape hatch.
 */
export const noUnsafeDictionaryType = defineRule({
  create: (context) => {
    const environment = createTypeEnvironment(context.sourceCode);

    /**
     * Reports a node whose dictionary value type is the given escape hatch.
     */
    const report = (node: ESTree.Node, value: UnsafeValue) => {
      context.report({
        data: {
          value,
        },
        messageId: 'unsafeDictionary',
        node,
      });
    };

    /**
     * Reports a type expression that is an outermost unsafe dictionary.
     */
    const reportUnsafeType = (type: ESTree.TSType) => {
      const unsafeValue = reportableUnsafeValue(type, environment);

      if (Option.isSome(unsafeValue)) {
        report(type, unsafeValue.value);
      }
    };

    return {
      TSIndexSignature: (signature) => {
        const unsafeValue = classifyUnsafeDictionaryValue(signature.typeAnnotation.typeAnnotation, environment);

        if (signature.parent.type !== 'TSTypeLiteral' && Option.isSome(unsafeValue)) {
          report(signature, unsafeValue.value);
        }
      },
      TSMappedType: reportUnsafeType,
      TSTypeLiteral: reportUnsafeType,
      TSTypeReference: reportUnsafeType,
    };
  },
  meta: {
    docs: {
      description: 'Disallow object-dictionary contracts whose direct value type is unknown, any, object, {}, or a union/alias containing one of those escape hatches.',
    },
    messages: {
      unsafeDictionary:
        "This dictionary's {{value}} value type gives callers no concrete value contract. Use an owner/schema-derived value type (`{ readonly [Key in string]: V }` with a concrete `V`, such as `Schema.Json` for a decoded JSON payload); parse external payloads before insertion.",
    },
    type: 'problem',
  },
});
