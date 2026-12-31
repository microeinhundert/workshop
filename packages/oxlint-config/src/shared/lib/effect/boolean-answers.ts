import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { annotatedReturnType } from '../function-signatures.ts';
import { isGuardName } from '../guard-calls.ts';
import { isReferenceTo, type References, typeReferences } from '../references.ts';
import { returnedExpressions } from '../returned-expressions.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { isBooleanExpression, isNonGuard } from './boolean-matches.ts';
import { pipeCall } from './pipe-calls.ts';

/**
 * The functions of `effect` beside its `is…` and `has…` ones whose result is a boolean, or a function that answers with
 * one where they are called without their data or join predicates.
 */
const ANSWERING_FUNCTIONS = [
  'Array.contains',
  'Array.containsWith',
  'Array.every',
  'Array.some',
  'Boolean.every',
  'Boolean.some',
  'Equal.equals',
  'HashMap.has',
  'HashSet.has',
  'Number.between',
  'Option.contains',
  'Option.containsWith',
  'Option.exists',
  'Predicate.and',
  'Predicate.compose',
  'Predicate.every',
  'Predicate.not',
  'Predicate.or',
  'Predicate.some',
  'Predicate.Struct',
  'Record.every',
  'Record.has',
  'Record.some',
  'Schema.is',
  'String.endsWith',
  'String.includes',
  'String.startsWith',
];

/**
 * The functions of `effect` that answer one call later: they take
 * an equivalence or a schema, and what they give takes the data.
 */
const ANSWER_BUILDERS = ['Array.containsWith', 'Option.containsWith', 'Schema.is'];

/**
 * The types of a predicate.
 */
const PREDICATE_TYPES = ['Predicate.Predicate', 'Predicate.Refinement'];

/**
 * Whether a function is built where it is called, by one of {@link ANSWER_BUILDERS}: `Schema.is(schema)(value)`.
 */
const isBuiltAnswer = (references: References, callee: ESTree.Node): boolean => {
  return callee.type === 'CallExpression' && isReferenceTo(references, callee.callee, ANSWER_BUILDERS);
};

/**
 * Whether a function a file names or builds answers yes or no: one of `effect`,
 * one that a function of `effect` builds, or one whose name reads as a guard.
 */
const isAnsweringFunction = (references: References, callee: ESTree.Node): boolean => {
  if (isReferenceTo(references, callee, ANSWERING_FUNCTIONS) || isBuiltAnswer(references, callee)) {
    return true;
  }

  return isGuardName(callee) && !isNonGuard(references, callee);
};

/**
 * Whether a step of a pipe answers yes or no: `Option.isSome`, `String.startsWith(prefix)`.
 */
const isAnsweringStep = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression') {
    return isAnsweringFunction(references, step);
  }

  return isAnsweringFunction(references, step.callee);
};

/**
 * Whether a call gives a boolean or a predicate: a pipe that ends
 * in a step that answers, or a call of a function that does.
 */
const isAnsweringCall = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.match(pipeCall(references, call), {
    onNone: () => {
      return isAnsweringFunction(references, call.callee);
    },
    onSome: ({ steps }) => {
      return Option.exists(Array.last(steps), (step) => {
        return isAnsweringStep(references, step);
      });
    },
  });
};

/**
 * Whether an expression is a boolean or a predicate as written: what `isBooleanExpression` finds, a call of a function
 * that answers yes or no, a pipe that ends in one, and what `&&` and `||` join of these.
 */
export const isAnswer = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isAnsweringCall(references, call);
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return isAnswer(references, left) && isAnswer(references, right);
    }),
    Match.orElse((other) => {
      return isBooleanExpression(references, other);
    }),
  );
};

/**
 * Whether a type is `Predicate.Predicate<…>` or `Predicate.Refinement<…>`.
 */
export const isPredicateType = (references: References, type: ESTree.TSType): type is ESTree.TSTypeReference => {
  return type.type === 'TSTypeReference' && isReferenceTo(typeReferences(references), type.typeName, PREDICATE_TYPES);
};

/**
 * Whether a return type is that of a predicate: `boolean`, a type predicate
 * that is no assertion, or the type of a predicate the function builds.
 */
const isAnswerType = (references: References, type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSBooleanKeyword', Function.constTrue),
    Match.discriminator('type')('TSTypePredicate', ({ asserts }) => {
      return !asserts;
    }),
    Match.orElse((other) => {
      return isPredicateType(references, other);
    }),
  );
};

/**
 * Whether a function is a predicate, or builds one, as far as the file shows it: its return type says so, or, where it
 * has none, every value it returns is an answer or such a function.
 */
export const isPredicateFunction = (references: References, fn: ESTree.Node): boolean => {
  return Option.match(annotatedReturnType(fn), {
    onNone: () => {
      const returned = returnedExpressions(references.sourceCode, fn);

      return (
        Array.isReadonlyArrayNonEmpty(returned) &&
        Array.every(returned, (value) => {
          return isAnswer(references, value) || isPredicateFunction(references, value);
        })
      );
    },
    onSome: (type) => {
      return isAnswerType(references, type);
    },
  });
};
