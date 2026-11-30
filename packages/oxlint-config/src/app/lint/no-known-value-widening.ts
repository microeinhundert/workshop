import { Array, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { enclosingFunctionName, functionName, sourceKeyName } from '../../shared/lib/function-names.ts';
import { parameterBindingName } from '../../shared/lib/function-parameters.ts';
import { checkLiteralsArgument } from '../../shared/lib/literals-argument.ts';
import { variableDeclarator } from '../../shared/lib/local-definitions.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { expressionBody, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { checkRecordKeyWidening } from '../../shared/lib/record-key-widening.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { createTypeEnvironment, type TypeEnvironment } from '../../shared/lib/type-environment.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';
import { checkUnknownPredicateArgument } from '../../shared/lib/unknown-predicate-argument.ts';
import { hasKnownEvidence } from '../../shared/lib/value-evidence.ts';
import { classifyWideningTarget, type WideningTargetKind } from '../../shared/lib/widening-target.ts';

/**
 * File state every check shares: the rule context and the program's type environment.
 */
interface WideningContext {
  readonly context: Context;
  readonly environment: TypeEnvironment;
}

/**
 * A value flowing into an explicitly typed destination, described for the report.
 */
interface ValueFlow {
  readonly expression: ESTree.Expression;
  readonly subject: string;
  readonly target: Option.Option<WideningTargetKind>;
}

/**
 * Innermost runtime function enclosing a node.
 */
const enclosingFunction = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  return Array.findFirst(ancestorsBelowProgram(node), isRuntimeFunction);
};

/**
 * Whether an expression is an empty object literal, the usual seed of a dictionary accumulator.
 */
const isEmptyObjectExpression = (expression: ESTree.Expression): boolean => {
  const unwrapped = unwrapTypedExpression(expression);

  return unwrapped.type === 'ObjectExpression' && Array.isReadonlyArrayEmpty(unwrapped.properties);
};

/**
 * Whether a target is a dictionary that an empty object may legitimately seed.
 */
const isDictionaryAccumulatorTarget = (kind: WideningTargetKind): boolean => {
  return kind === 'open dictionary' || kind === 'generic container';
};

/**
 * Whether a node is the operand of another type assertion, which reports the whole chain.
 */
const hasParentAssertion = (node: ESTree.Node): boolean => {
  return node.parent?.type === 'TSAsExpression' || node.parent?.type === 'TSTypeAssertion';
};

/**
 * Widening target an optional type annotation declares.
 */
const annotationTarget = (widening: WideningContext, annotation: ESTree.TSTypeAnnotation | null | undefined): Option.Option<WideningTargetKind> => {
  return Option.flatMap(Option.fromNullishOr(annotation), (present) => {
    return classifyWideningTarget(present.typeAnnotation, widening.environment);
  });
};

/**
 * Reports a known value flowing into a broad or anonymous destination type.
 */
const reportFlow = (widening: WideningContext, flow: ValueFlow) => {
  const { context } = widening;

  if (Option.isNone(flow.target)) {
    return;
  }

  if (isDictionaryAccumulatorTarget(flow.target.value) && isEmptyObjectExpression(flow.expression)) {
    return;
  }

  if (!hasKnownEvidence(context.sourceCode, flow.expression)) {
    return;
  }

  context.report({
    data: {
      subject: flow.subject,
      target: flow.target.value,
    },
    messageId: 'widening',
    node: flow.expression,
  });
};

/**
 * Checks a binding initialized with a value, a plain name or an object or array pattern.
 */
const checkDeclarator = (widening: WideningContext) => {
  return (declarator: ESTree.VariableDeclarator) => {
    if (Predicate.isNull(declarator.init) || declarator.id.type === 'AssignmentPattern') {
      return;
    }

    reportFlow(widening, {
      expression: declarator.init,
      subject: `binding \`${parameterBindingName(declarator.id, widening.context.sourceCode)}\``,
      target: annotationTarget(widening, declarator.id.typeAnnotation),
    });
  };
};

/**
 * Checks a parameter's default value against the parameter's annotation.
 */
const checkDefault = (widening: WideningContext) => {
  return (pattern: ESTree.AssignmentPattern) => {
    if (!isRuntimeFunction(pattern.parent)) {
      return;
    }

    reportFlow(widening, {
      expression: pattern.right,
      subject: `default of parameter \`${parameterBindingName(pattern, widening.context.sourceCode)}\``,
      target: annotationTarget(widening, pattern.left.typeAnnotation),
    });
  };
};

/**
 * Checks a class property or accessor initialized with a value.
 */
const checkProperty = (widening: WideningContext) => {
  return (property: ESTree.AccessorProperty | ESTree.PropertyDefinition) => {
    if (Predicate.isNull(property.value)) {
      return;
    }

    const subject = `property \`${sourceKeyName(widening.context.sourceCode, property.key)}\``;

    reportFlow(widening, {
      expression: property.value,
      subject,
      target: annotationTarget(widening, property.typeAnnotation),
    });
  };
};

/**
 * Checks a plain assignment to a binding declared with a type annotation.
 */
const checkAssignment = (widening: WideningContext) => {
  return (assignment: ESTree.AssignmentExpression) => {
    if (assignment.operator !== '=' || assignment.left.type !== 'Identifier') {
      return;
    }

    const declarator = Option.flatMap(resolveVariable(widening.context.sourceCode, assignment.left), variableDeclarator);

    if (Option.isNone(declarator) || declarator.value.id.type !== 'Identifier') {
      return;
    }

    const { id } = declarator.value;

    reportFlow(widening, {
      expression: assignment.right,
      subject: `binding \`${id.name}\``,
      target: annotationTarget(widening, id.typeAnnotation),
    });
  };
};

/**
 * Checks a returned value against the enclosing function's return type.
 */
const checkReturn = (widening: WideningContext) => {
  return (statement: ESTree.ReturnStatement) => {
    if (Predicate.isNull(statement.argument)) {
      return;
    }

    const owner = enclosingFunction(statement);
    const subject = `return value of \`${enclosingFunctionName(widening.context.sourceCode, owner)}\``;

    reportFlow(widening, {
      expression: statement.argument,
      subject,
      target: annotationTarget(widening, Option.getOrUndefined(owner)?.returnType),
    });
  };
};

/**
 * Checks the expression body of an arrow function against its return type.
 */
const checkArrowBody = (widening: WideningContext) => {
  return (arrow: ESTree.ArrowFunctionExpression) => {
    const body = expressionBody(arrow);

    if (Option.isNone(body)) {
      return;
    }

    const subject = `return value of \`${functionName(widening.context.sourceCode, arrow)}\``;

    reportFlow(widening, {
      expression: body.value,
      subject,
      target: annotationTarget(widening, arrow.returnType),
    });
  };
};

/**
 * Checks the outermost assertion of a chain against the type it asserts.
 */
const checkAssertion = (widening: WideningContext) => {
  return (assertion: ESTree.TSAsExpression | ESTree.TSTypeAssertion) => {
    if (hasParentAssertion(assertion)) {
      return;
    }

    reportFlow(widening, {
      expression: assertion.expression,
      subject: 'assertion',
      target: classifyWideningTarget(assertion.typeAnnotation, widening.environment),
    });
  };
};

/**
 * Detects sound syntactic cases where a known value is explicitly widened and loses evidence.
 */
export const noKnownValueWidening = defineRule({
  create: (context) => {
    const widening = {
      context,
      environment: createTypeEnvironment(context.sourceCode),
    };

    return {
      AccessorProperty: checkProperty(widening),
      ArrowFunctionExpression: checkArrowBody(widening),
      AssignmentExpression: checkAssignment(widening),
      AssignmentPattern: checkDefault(widening),
      CallExpression: (call) => {
        checkUnknownPredicateArgument(context, widening.environment)(call);
        checkRecordKeyWidening(context, widening.environment)(call);
        checkLiteralsArgument(context)(call);
      },
      PropertyDefinition: checkProperty(widening),
      ReturnStatement: checkReturn(widening),
      TSAsExpression: checkAssertion(widening),
      TSTypeAssertion: checkAssertion(widening),
      VariableDeclarator: checkDeclarator(widening),
    };
  },
  meta: {
    docs: {
      description: 'Disallow syntactically established values from flowing into explicitly broad or anonymous target types that discard useful evidence.',
    },
    messages: {
      literalsWidening: 'A `Schema.Literals` argument that is a call or a name may be a widened array, which it does not support: write the literals inline as an array and check a table against them with `as const satisfies`.',
      recordWidening:
        'The explicit type arguments of `{{callee}}` widen a table of known keys to a dictionary. Make the table a `LookupTable` (`LookupTable.make({ … })`) and read it with `LookupTable.lookup(table, key)` from `@studio/effect-kit` instead of widening it. Inside @studio/oxlint-config, which cannot import `LookupTable`, see `LOOKUP_TABLE_EXEMPTIONS` in its vite.config.ts: type the table by annotation (`const TABLE: { readonly [Key in Name]: Value } = { … }`) and list the file in `WIDENED_LOOKUP_EXEMPTIONS`.',
      widening: 'The explicit {{target}} type on {{subject}} discards known type evidence. Keep inference, validate with `as const satisfies`, or use a named owner contract; a table read by a key is a `LookupTable`, read with `LookupTable.lookup`.',
    },
    type: 'problem',
  },
});
