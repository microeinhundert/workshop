import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { annotatedReturnType } from '../../shared/lib/function-signatures.ts';
import { identifierName, isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References, typeReferences } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { takesOneParameter } from '../../shared/lib/sole-parameters.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * A guard of `@microeinhundert/effect-kit` for a JSON value.
 */
type JsonGuard = 'isJsonArray' | 'isJsonObject';

/**
 * A function the file writes: an arrow function, a function expression or a function declaration.
 */
type WrittenFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Whether a type is one of the types a reference to `effect` names.
 */
const isTypeNamed = (references: References, type: ESTree.TSType, paths: readonly string[]): boolean => {
  return type.type === 'TSTypeReference' && isReferenceTo(typeReferences(references), type.typeName, paths);
};

/**
 * Whether a type is `Schema.Json`, alone or beside the `undefined` a missing key reads as.
 */
const isJsonType = (references: References, type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSUnionType', ({ types }) => {
      return Array.every(types, (member) => {
        return member.type === 'TSUndefinedKeyword' || isTypeNamed(references, member, ['Schema.Json']);
      });
    }),
    Match.orElse((single) => {
      return isTypeNamed(references, single, ['Schema.Json']);
    }),
  );
};

/**
 * The name of the parameter a function takes alone, where it is a JSON value.
 */
const jsonParameter = (references: References, fn: WrittenFunction): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(fn, takesOneParameter),
    Option.flatMap(({ params }) => {
      return Array.head(params);
    }),
    Option.filter((parameter) => {
      return Option.exists(parameterTypeAnnotation(parameter), ({ typeAnnotation }) => {
        return isJsonType(references, typeAnnotation);
      });
    }),
    Option.flatMap(identifierName),
  );
};

/**
 * The guard that narrows to the type a function's type predicate names, `Schema.JsonArray` or `Schema.JsonObject`.
 */
const guardOfPredicate = (references: References, fn: WrittenFunction): Option.Option<JsonGuard> => {
  const narrowed = pipe(
    annotatedReturnType(fn),
    Option.filter(isNodeOfType('TSTypePredicate')),
    Option.flatMapNullishOr(({ typeAnnotation }) => {
      return typeAnnotation?.typeAnnotation;
    }),
  );

  return Option.flatMap(narrowed, (type) => {
    if (isTypeNamed(references, type, ['Schema.JsonArray'])) {
      return Option.some<JsonGuard>('isJsonArray');
    }

    return Option.liftPredicate<JsonGuard>('isJsonObject', () => {
      return isTypeNamed(references, type, ['Schema.JsonObject']);
    });
  });
};

/**
 * The guard whose test a call is: `Array.isArray` or `Predicate.isObject` of a parameter.
 */
const testedGuard = (references: References, { arguments: given, callee }: ESTree.CallExpression, parameter: string): Option.Option<JsonGuard> => {
  const asked = Option.filter(Array.head(given), (argument) => {
    return isIdentifierNamed(argument, parameter);
  });

  return Option.flatMap(asked, () => {
    if (isReferenceTo(references, callee, ['Array.isArray'])) {
      return Option.some<JsonGuard>('isJsonArray');
    }

    return Option.liftPredicate<JsonGuard>('isJsonObject', () => {
      return isReferenceTo(references, callee, ['Predicate.isObject', 'Predicate.isReadonlyObject']);
    });
  });
};

/**
 * Whether an expression asks only what kind of value a parameter is: `Array.isArray` or `Predicate.isObject` of it,
 * also negated or several of them joined. Any other test may ask more than the guards do.
 */
const asksKind = (references: References, expression: ESTree.Node, parameter: string): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (test) => {
      return Option.isSome(testedGuard(references, test, parameter));
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return asksKind(references, left, parameter) && asksKind(references, right, parameter);
    }),
    Match.discriminator('type')('UnaryExpression', ({ argument }) => {
      return asksKind(references, argument, parameter);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The guard a function is a copy of: it takes a JSON value and nothing else, returns only tests of its kind, and
 * narrows it to an array or an object, or is the test of one alone.
 */
const copiedGuard = (references: References, fn: WrittenFunction): Option.Option<JsonGuard> => {
  return Option.flatMap(Option.all([jsonParameter(references, fn), returnedExpression(fn)]), ([parameter, returned]) => {
    if (!asksKind(references, returned, parameter)) {
      return Option.none();
    }

    return Option.orElse(guardOfPredicate(references, fn), () => {
      return pipe(
        Option.some(unwrapSyntax<ESTree.Node>(returned)),
        Option.filter(isNodeOfType('CallExpression')),
        Option.flatMap((test) => {
          return testedGuard(references, test, parameter);
        }),
      );
    });
  });
};

/**
 * Whether a schema is `Schema.Array(Schema.Json)`.
 */
const isJsonArraySchema = (references: References, schema: ESTree.Node): boolean => {
  if (schema.type !== 'CallExpression' || !isReferenceTo(references, schema.callee, ['Schema.Array'])) {
    return false;
  }

  return Option.exists(Array.head(schema.arguments), (element) => {
    return isReferenceTo(references, element, ['Schema.Json']);
  });
};

/**
 * The guard a call of `Schema.is` builds anew: of `Schema.JsonObject` or of `Schema.Array(Schema.Json)`.
 */
const builtGuard = (references: References, call: ESTree.CallExpression): Option.Option<JsonGuard> => {
  if (!isReferenceTo(references, call.callee, ['Schema.is'])) {
    return Option.none();
  }

  return Option.flatMap(Array.head(call.arguments), (schema) => {
    if (isReferenceTo(references, schema, ['Schema.JsonObject'])) {
      return Option.some<JsonGuard>('isJsonObject');
    }

    return Option.liftPredicate<JsonGuard>('isJsonArray', () => {
      return isJsonArraySchema(references, schema);
    });
  });
};

/**
 * Requires `isJsonArray` and `isJsonObject` of `@microeinhundert/effect-kit` to ask whether a JSON value is an array or
 * an object, instead of a guard a module writes for itself: a function that takes a `Schema.Json` (also beside
 * `undefined`) and narrows it to `Schema.JsonArray` or `Schema.JsonObject`, one that returns only `Array.isArray` or
 * `Predicate.isObject` of it, and `Schema.is` of either schema, which walks the whole value to answer about its kind.
 * That `Schema.is` is reported whatever it is given: an unknown value, which the guards do not take, is decoded. The
 * test written where it is asked, `if (Array.isArray(value))`, is left alone, and so is a guard that asks more of the
 * value than its kind.
 */
export const preferJsonGuard = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a node that is a copy of a guard.
     */
    const report = (node: ESTree.Node, copied: Option.Option<JsonGuard>) => {
      Option.match(copied, {
        onNone: Function.constVoid,
        onSome: (guard) => {
          context.report({
            data: {
              guard,
            },
            messageId: 'jsonGuard',
            node,
          });
        },
      });
    };

    /**
     * Reports a function that is a copy of a guard.
     */
    const reportFunction = (fn: WrittenFunction) => {
      report(fn, copiedGuard(references, fn));
    };

    return {
      ArrowFunctionExpression: reportFunction,
      CallExpression: (call) => {
        report(call, builtGuard(references, call));
      },
      FunctionDeclaration: reportFunction,
      FunctionExpression: reportFunction,
    };
  },
  meta: {
    docs: {
      description: 'Require `isJsonArray` and `isJsonObject` of `@microeinhundert/effect-kit` to ask what a JSON value is, not a guard written or built anew.',
    },
    messages: {
      jsonGuard:
        'Import `{{guard}}` from `@microeinhundert/effect-kit` to ask this of a `Schema.Json` value, not a guard of this module. The guards do not take a value of an unknown type: decode it (`Schema.decodeUnknownOption(Schema.JsonObject)`, or `Schema.Array(Schema.Json)` for an array).',
    },
    type: 'suggestion',
  },
});
