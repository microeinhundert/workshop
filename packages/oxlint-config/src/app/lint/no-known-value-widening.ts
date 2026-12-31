import { Array, HashSet, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { enclosingFunctionName, functionName, sourceKeyName } from '../../shared/lib/function-names.ts';
import { isKnownEvidenceExpression } from '../../shared/lib/known-value-expressions.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { expressionBody, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, referencePath } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { typeArgument, typeReferenceName } from '../../shared/lib/type-references.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Broad or anonymous type that discards the evidence of a known value flowing into it.
 */
type Target = 'anonymous object' | 'object' | 'open dictionary' | 'unknown';

/**
 * Key types that admit every property name of their kind.
 */
const BROAD_KEY_KEYWORDS = HashSet.make('TSNumberKeyword', 'TSStringKeyword', 'TSSymbolKeyword');

/**
 * Whether a key type admits every key of a kind: `string`, `number`, `symbol` or `PropertyKey`.
 */
const isBroadKey = (key: ESTree.TSType): boolean => {
  return Match.value(key).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Option.contains(typeReferenceName(reference), 'PropertyKey');
    }),
    Match.orElse((other) => {
      return HashSet.has(BROAD_KEY_KEYWORDS, other.type);
    }),
  );
};

/**
 * The target when a condition holds.
 */
const targetWhen = (target: Target, holds: boolean): Option.Option<Target> => {
  if (!holds) {
    return Option.none();
  }

  return Option.some(target);
};

/**
 * Broad or anonymous target a written type is: `unknown`, `object`,
 * a type literal, `Record` or a mapped type over a broad key.
 */
const targetOf = (type: ESTree.TSType): Option.Option<Target> => {
  return Match.value(type).pipe(
    Match.withReturnType<Option.Option<Target>>(),
    Match.discriminator('type')('TSUnknownKeyword', () => {
      return Option.some('unknown');
    }),
    Match.discriminator('type')('TSObjectKeyword', () => {
      return Option.some('object');
    }),
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      if (
        Array.some(literal.members, (member) => {
          return member.type === 'TSIndexSignature';
        })
      ) {
        return Option.some('open dictionary');
      }

      return targetWhen('anonymous object', !Array.isReadonlyArrayEmpty(literal.members));
    }),
    Match.discriminator('type')('TSMappedType', (mapped) => {
      return targetWhen('open dictionary', isBroadKey(mapped.constraint));
    }),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return targetWhen('open dictionary', Option.contains(typeReferenceName(reference), 'Record') && Option.exists(typeArgument(reference, 0), isBroadKey));
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether an expression is a known value written in place or as the initializer of the stable `const` it names.
 */
const isKnownValue = (context: Context, expression: ESTree.Expression): boolean => {
  const unwrapped = unwrapTypedExpression(expression);

  if (unwrapped.type !== 'Identifier') {
    return isKnownEvidenceExpression(unwrapped);
  }

  return Option.exists(Option.flatMap(resolveVariable(context.sourceCode, unwrapped), stableConstInitializer), isKnownEvidenceExpression);
};

/**
 * A value flowing into a written type, described for the report.
 */
interface ValueFlow {
  readonly expression: ESTree.Expression;
  readonly subject: string;
  readonly type: Option.Option<ESTree.TSType>;
}

/**
 * Whether an expression is an empty object, which a dictionary may start from.
 */
const isEmptySeed = (expression: ESTree.Expression): expression is ESTree.ObjectExpression => {
  return expression.type === 'ObjectExpression' && Array.isReadonlyArrayEmpty(expression.properties);
};

/**
 * Reports a known value flowing into a written broad or anonymous type; an empty object may seed a dictionary.
 */
const reportFlow = (context: Context, flow: ValueFlow) => {
  const { expression, subject } = flow;
  const target = Option.flatMap(flow.type, targetOf);

  if (Option.isNone(target) || (target.value === 'open dictionary' && isEmptySeed(unwrapTypedExpression(expression))) || !isKnownValue(context, expression)) {
    return;
  }

  context.report({
    data: {
      subject,
      target: target.value,
    },
    messageId: 'widening',
    node: expression,
  });
};

/**
 * The type an optional annotation writes.
 */
const written = (annotation: ESTree.TSTypeAnnotation | null | undefined): Option.Option<ESTree.TSType> => {
  return Option.map(Option.fromNullishOr(annotation), (present) => {
    return present.typeAnnotation;
  });
};

/**
 * Whether an argument is no array literal or property read, so may be a widened array.
 */
const isWidenedArray = (argument: ESTree.Argument): boolean => {
  return argument.type !== 'SpreadElement' && !['ArrayExpression', 'MemberExpression'].includes(unwrapTypedExpression(argument).type);
};

/**
 * Reports a `Schema.Literals` argument that may be a widened array.
 */
const checkLiterals = (context: Context) => {
  return (call: ESTree.CallExpression) => {
    const first = Array.head(call.arguments);

    if (!isReferenceTo(packageReferences(context.sourceCode, 'effect'), call.callee, ['Schema.Literals'])) {
      return;
    }

    if (Option.exists(first, isWidenedArray)) {
      context.report({
        messageId: 'literalsWidening',
        node: call,
      });
    }
  };
};

/**
 * Reports a `Record.get` or `Record.has` with a broad key type argument on a table of known keys.
 */
const checkRecordKey = (context: Context) => {
  return (call: ESTree.CallExpression) => {
    const callee = Option.filter(referencePath(packageReferences(context.sourceCode, 'effect'), call.callee), (path) => {
      return path === 'Record.get' || path === 'Record.has';
    });

    const key = Array.head(call.typeArguments?.params ?? []);
    const table = Array.head(call.arguments);

    if (Option.isNone(callee) || !Option.exists(key, isBroadKey)) {
      return;
    }

    if (
      !Option.exists(table, (argument) => {
        return argument.type !== 'SpreadElement' && isKnownValue(context, argument);
      })
    ) {
      return;
    }

    context.report({
      data: {
        callee: callee.value,
      },
      messageId: 'recordWidening',
      node: call,
    });
  };
};

/**
 * Checks the expression body of an arrow function against its return type.
 */
const checkArrowBody = (context: Context) => {
  return (arrow: ESTree.ArrowFunctionExpression) => {
    const body = expressionBody(arrow);

    if (Option.isSome(body)) {
      reportFlow(context, {
        expression: body.value,
        subject: `return value of \`${functionName(context.sourceCode, arrow)}\``,
        type: written(arrow.returnType),
      });
    }
  };
};

/**
 * Checks a class property initialized with a value against its annotation.
 */
const checkProperty = (context: Context) => {
  return (property: ESTree.PropertyDefinition) => {
    if (!Predicate.isNull(property.value)) {
      reportFlow(context, {
        expression: property.value,
        subject: `property \`${sourceKeyName(context.sourceCode, property.key)}\``,
        type: written(property.typeAnnotation),
      });
    }
  };
};

/**
 * Checks a returned value against the enclosing function's return type.
 */
const checkReturn = (context: Context) => {
  return (statement: ESTree.ReturnStatement) => {
    const owner = Array.findFirst(ancestorsBelowProgram(statement), isRuntimeFunction);

    if (!Predicate.isNull(statement.argument)) {
      reportFlow(context, {
        expression: statement.argument,
        subject: `return value of \`${enclosingFunctionName(context.sourceCode, owner)}\``,
        type: written(Option.getOrUndefined(owner)?.returnType),
      });
    }
  };
};

/**
 * Checks an `as` assertion against the type it asserts.
 */
const checkAssertion = (context: Context) => {
  return (assertion: ESTree.TSAsExpression) => {
    reportFlow(context, {
      expression: assertion.expression,
      subject: 'assertion',
      type: Option.some(assertion.typeAnnotation),
    });
  };
};

/**
 * Checks a binding initialized with a value against its annotation.
 */
const checkDeclarator = (context: Context) => {
  return (declarator: ESTree.VariableDeclarator) => {
    if (!Predicate.isNull(declarator.init) && declarator.id.type === 'Identifier') {
      reportFlow(context, {
        expression: declarator.init,
        subject: `binding \`${declarator.id.name}\``,
        type: written(declarator.id.typeAnnotation),
      });
    }
  };
};

/**
 * Detects the written forms where a known value is explicitly widened and loses
 * evidence: an annotated `const`, class property, return value and an `as` assertion.
 */
export const noKnownValueWidening = defineRule({
  create: (context) => {
    return {
      ArrowFunctionExpression: checkArrowBody(context),
      CallExpression: (call) => {
        checkLiterals(context)(call);
        checkRecordKey(context)(call);
      },
      PropertyDefinition: checkProperty(context),
      ReturnStatement: checkReturn(context),
      TSAsExpression: checkAssertion(context),
      VariableDeclarator: checkDeclarator(context),
    };
  },
  meta: {
    docs: {
      description: 'Disallow syntactically established values from flowing into explicitly broad or anonymous target types that discard useful evidence.',
    },
    messages: {
      literalsWidening: 'A `Schema.Literals` argument that is a call or a name may be a widened array, which it does not support: write the literals inline as an array and check a table against them with `as const satisfies`.',
      recordWidening:
        'The explicit type arguments of `{{callee}}` widen a table of known keys to a dictionary. Make the table a `LookupTable` (`LookupTable.make({ … })`) and read it with `table.lookup(key)` from `@microeinhundert/effect-kit` instead of widening it. A package that `@microeinhundert/effect-kit` itself depends on (this lint configuration, the workspaces package) cannot import `LookupTable`: it types the table by annotation (`const TABLE: { readonly [Key in Name]: Value } = { … }`) and turns the rule off for the file in its configuration, with the reason (see `WIDENED_LOOKUP_EXEMPTIONS` in the vite.config.ts of oxlint-config).',
      widening: 'The explicit {{target}} type on {{subject}} discards known type evidence. Keep inference, validate with `as const satisfies`, or use a named owner contract; a table read by a key is a `LookupTable`, read with `table.lookup`.',
    },
    type: 'problem',
  },
});
