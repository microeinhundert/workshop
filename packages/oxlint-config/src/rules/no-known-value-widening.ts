import { Array, Function, Option } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { containsUnknownType, parameterBindingName, parameterTypeAnnotation } from '../shared/function-parameters.ts';
import { type FunctionLike, localFunctionForCall, variableDeclarator } from '../shared/local-definitions.ts';
import { ancestorsBelowProgram } from '../shared/node-ancestors.ts';
import { resolveVariable } from '../shared/scope.ts';
import { createTypeEnvironment, type TypeEnvironment } from '../shared/type-environment.ts';
import { unwrapTypedExpression } from '../shared/typed-wrappers.ts';
import { hasKnownCallArgumentEvidence, hasKnownEvidence } from '../shared/value-evidence.ts';
import { classifyWideningTarget, type WideningTargetKind } from '../shared/widening-target.ts';

/**
 * Name reported for a function that has no name of its own and is not bound to one.
 */
const ANONYMOUS_FUNCTION = 'anonymous function';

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
 * Call argument passed for the subject parameter of a local type predicate.
 */
interface PredicateArgument {
  readonly argument: ESTree.Expression;
  readonly owner: FunctionLike;
  readonly parameter: ESTree.ParamPattern;
}

/**
 * Source text of a property key: its name, its literal value, or the computed expression.
 */
const sourceKeyName = (sourceCode: SourceCode, key: ESTree.PropertyKey): string => {
  if (key.type === 'Identifier' || key.type === 'PrivateIdentifier') {
    return key.name;
  }

  if (key.type === 'Literal') {
    return String(key.value);
  }

  return sourceCode.getText(key);
};

/**
 * Name of a function: its own, the binding it initializes, or the method it implements.
 */
const functionName = (sourceCode: SourceCode, owner: FunctionLike): string => {
  if (owner.id !== null) {
    return owner.id.name;
  }

  const { parent } = owner;

  if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
    return parent.id.name;
  }

  if (parent.type === 'MethodDefinition') {
    return sourceKeyName(sourceCode, parent.key);
  }

  return ANONYMOUS_FUNCTION;
};

/**
 * Innermost runtime function enclosing a node.
 */
const enclosingFunction = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  return Array.findFirst(ancestorsBelowProgram(node), (ancestor): ancestor is ESTree.ArrowFunctionExpression | ESTree.Function => {
    return ancestor.type === 'ArrowFunctionExpression' || ancestor.type === 'FunctionDeclaration' || ancestor.type === 'FunctionExpression';
  });
};

/**
 * Name of the function enclosing a statement, or the anonymous name at module level.
 */
const enclosingFunctionName = (sourceCode: SourceCode, owner: Option.Option<FunctionLike>): string => {
  return Option.match(owner, {
    onNone: Function.constant(ANONYMOUS_FUNCTION),
    onSome: (present) => {
      return functionName(sourceCode, present);
    },
  });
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
 * Index of the parameter a local function's type predicate narrows.
 */
const typePredicateSubjectIndex = (sourceCode: SourceCode, owner: FunctionLike): Option.Option<number> => {
  const predicate = owner.returnType?.typeAnnotation;

  if (predicate?.type !== 'TSTypePredicate' || predicate.parameterName.type !== 'Identifier') {
    return Option.none();
  }

  const subjectName = predicate.parameterName.name;

  return Array.findFirstIndex(owner.params, (parameter) => {
    return parameterBindingName(parameter, sourceCode) === subjectName;
  });
};

/**
 * Argument a call passes for the subject of the local type predicate it calls, when that subject is typed `unknown`.
 */
const unknownPredicateArgument = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<PredicateArgument> => {
  return Option.gen(function* () {
    const owner = yield* localFunctionForCall(sourceCode, call.callee);
    const index = yield* typePredicateSubjectIndex(sourceCode, owner);
    const parameter = yield* Array.get(owner.params, index);
    const argument = yield* Array.get(call.arguments, index);
    const annotation = yield* parameterTypeAnnotation(parameter);

    if (argument.type === 'SpreadElement' || !containsUnknownType(annotation.typeAnnotation)) {
      return yield* Option.none();
    }

    return {
      argument,
      owner,
      parameter,
    };
  });
};

/**
 * Checks a binding initialized with a value.
 */
const checkDeclarator = (widening: WideningContext) => {
  return (declarator: ESTree.VariableDeclarator) => {
    if (declarator.init === null || declarator.id.type !== 'Identifier') {
      return;
    }

    reportFlow(widening, {
      expression: declarator.init,
      subject: `binding \`${declarator.id.name}\``,
      target: annotationTarget(widening, declarator.id.typeAnnotation),
    });
  };
};

/**
 * Checks a class property or accessor initialized with a value.
 */
const checkProperty = (widening: WideningContext) => {
  return (property: ESTree.AccessorProperty | ESTree.PropertyDefinition) => {
    if (property.value === null) {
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
 * Checks a known argument passed for an `unknown` type predicate subject.
 */
const checkPredicateArgument = (widening: WideningContext) => {
  return (call: ESTree.CallExpression) => {
    const { context, environment } = widening;
    const predicateArgument = unknownPredicateArgument(context.sourceCode, call);

    if (
      Option.isNone(predicateArgument) ||
      !hasKnownCallArgumentEvidence(
        {
          environment,
          sourceCode: context.sourceCode,
        },
        predicateArgument.value.argument,
      )
    ) {
      return;
    }

    const { argument, owner, parameter } = predicateArgument.value;
    const subject = `argument for parameter \`${parameterBindingName(parameter, context.sourceCode)}\` of \`${functionName(context.sourceCode, owner)}\``;

    context.report({
      data: {
        subject,
        target: 'unknown',
      },
      messageId: 'widening',
      node: argument,
    });
  };
};

/**
 * Checks a returned value against the enclosing function's return type.
 */
const checkReturn = (widening: WideningContext) => {
  return (statement: ESTree.ReturnStatement) => {
    if (statement.argument === null) {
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
    if (arrow.body.type === 'BlockStatement') {
      return;
    }

    const subject = `return value of \`${functionName(widening.context.sourceCode, arrow)}\``;

    reportFlow(widening, {
      expression: arrow.body,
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
      environment: createTypeEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys),
    };

    return {
      AccessorProperty: checkProperty(widening),
      ArrowFunctionExpression: checkArrowBody(widening),
      AssignmentExpression: checkAssignment(widening),
      CallExpression: checkPredicateArgument(widening),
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
      widening: 'The explicit {{target}} type on {{subject}} discards known type evidence. Keep inference, validate with `satisfies`, or use a named owner contract.',
    },
    type: 'problem',
  },
});
