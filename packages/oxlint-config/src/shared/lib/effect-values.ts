import { Array, Function, HashSet, Match, Option, pipe, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { pipedSteps } from './pipe-calls.ts';
import { isReferenceStartingWith, referencePath, type References } from './references.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The prefix of every function of `Effect`.
 */
const EFFECT = 'Effect.';

/**
 * The modules of `effect` whose questions run no effect. `Option.match` or `Option.getOrElse` may give one back, so
 * only a function named as a question ({@link QUESTION}) counts.
 */
const PURE_MODULES = HashSet.make('Array', 'Chunk', 'Equal', 'HashMap', 'HashSet', 'Option', 'Predicate', 'Record', 'Result', 'String');

/**
 * The name of a function that answers with a boolean: `isSome`, `has`, `hasProperty`, `contains`, `some`, …
 */
const QUESTION = /^(?:contains|endsWith|equals|every|exists|has|includes|some|startsWith)$|^(?:has|is)[A-Z]/u;

/**
 * Whether a callee asks a question of a pure module of `effect` (`String.isNonEmpty`, `HashSet.has`), in the data-last
 * form too (`Array.contains(value)`).
 */
const isPureQuestion = (references: References, callee: ESTree.Node): boolean => {
  if (callee.type !== 'CallExpression') {
    return pipe(
      referencePath(references, callee),
      Option.map(String.split('.')),
      Option.exists((path) => {
        return HashSet.has(PURE_MODULES, Array.headNonEmpty(path)) && QUESTION.test(Array.lastNonEmpty(path));
      }),
    );
  }

  return isPureQuestion(references, callee.callee);
};

/**
 * Whether an expression cannot be an effect, by its syntax alone: a literal, a comparison, a negation, a function, a
 * question of a pure module of `effect`, or a choice between such expressions. Any other call or name may be one.
 */
export const isNoEffect = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('ArrayExpression', 'ArrowFunctionExpression', 'BinaryExpression', 'FunctionExpression', 'Literal', 'ObjectExpression', 'TemplateLiteral', 'UnaryExpression', Function.constTrue),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return isNoEffect(references, left) && isNoEffect(references, right);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return isNoEffect(references, consequent) && isNoEffect(references, alternate);
    }),
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isPureQuestion(references, callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an expression is an effect, or a function that returns one, for sure: a call of a function of `Effect`
 * (`Effect.succeed(…)`, `Effect.fn('name')(…)`), or a pipe whose last step is one.
 */
export const isSurelyEffect = (references: References, expression: ESTree.Node): boolean => {
  const node = unwrapSyntax(expression);

  if (node.type !== 'CallExpression') {
    return isReferenceStartingWith(references, node, EFFECT);
  }

  return Option.match(Array.last(pipedSteps(references, node)), {
    onNone: () => {
      return isSurelyEffect(references, node.callee);
    },
    onSome: (step) => {
      return isSurelyEffect(references, step);
    },
  });
};
