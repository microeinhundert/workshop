import { Array, Option } from 'effect';
import type { Context, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { functionName } from './function-names.ts';
import { parameterBindingName, parameterTypeAnnotation } from './function-parameters.ts';
import { type FunctionLike, localFunctionForCall } from './local-definitions.ts';
import { createTypeAliasEnvironment, resolvedTypeMatches, UNKNOWN_TYPE } from './type-alias-resolution.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { hasKnownCallArgumentEvidence } from './value-evidence.ts';

/**
 * Call argument passed for the subject parameter of a local type predicate.
 */
interface PredicateArgument {
  readonly argument: ESTree.Expression;
  readonly owner: FunctionLike;
  readonly parameter: ESTree.ParamPattern;
}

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

    if (argument.type === 'SpreadElement' || !resolvedTypeMatches(annotation.typeAnnotation, createTypeAliasEnvironment(sourceCode.ast, sourceCode.visitorKeys), UNKNOWN_TYPE)) {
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
 * Reports a known argument passed for an `unknown` type predicate subject.
 */
export const checkUnknownPredicateArgument = (context: Context, environment: TypeEnvironment) => {
  return (call: ESTree.CallExpression) => {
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
