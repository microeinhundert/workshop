import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceStartingWith, isReferenceTo, type References } from '../references.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { pipeCall } from './pipe-calls.ts';

/**
 * The functions of `effect` whose result holds the value they are given. An effect holds what it is made of too, so
 * every function of `Effect` counts beside them.
 */
const HOLDERS = ['Array.make', 'Array.of', 'Cause.die', 'Cause.fail', 'Exit.die', 'Exit.fail', 'Exit.failCause', 'Exit.succeed', 'Option.some', 'Result.fail', 'Result.succeed', 'Tuple.make'];

/**
 * Whether a function gives something that holds what it is given ({@link HOLDERS}).
 */
const isHolder = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, HOLDERS) || isReferenceStartingWith(references, callee, 'Effect.');
};

/**
 * Whether a step of a pipe holds what it is given: `Option.some`, or a call as `Effect.delay('1 second')`.
 */
const isHoldingStep = (references: References, step: ESTree.Node): boolean => {
  const written = unwrapSyntax(step);

  if (written.type !== 'CallExpression') {
    return isHolder(references, written);
  }

  return isHolder(references, written.callee);
};

/**
 * What a call holds: the arguments of a holder, or the value of a pipe each step of which is one.
 */
const heldByCall = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  const piped = pipeCall(references, call);

  if (Option.isSome(piped)) {
    const isHeld = Array.every(piped.value.steps, (step) => {
      return isHoldingStep(references, step);
    });

    return Array.filter([piped.value.value], Function.constant(isHeld));
  }

  if (!isHolder(references, call.callee)) {
    return [];
  }

  return call.arguments;
};

/**
 * The nodes a value holds: the elements of a list, the properties of an object, what is spread into either (which the
 * given function may follow to what it stands for), and the content of a holder such as `Option.some(…)`. A value
 * spread into an object gives its fields, not itself. A field read from a value and what any other function makes of
 * one hold nothing.
 */
export const heldBy = (references: References, value: ESTree.Node, standsFor: (spread: ESTree.Node) => ESTree.Node = Function.identity): readonly ESTree.Node[] => {
  return Match.value(value).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return Array.getSomes(Array.map(elements, Option.fromNullishOr));
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return properties;
    }),
    Match.discriminator('type')('Property', (property) => {
      return [property.value];
    }),
    Match.discriminator('type')('SpreadElement', ({ argument }) => {
      return heldBy(references, standsFor(argument), standsFor);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return heldByCall(references, call);
    }),
    Match.orElse(Array.empty<ESTree.Node>),
  );
};

/**
 * The values an expression gives, one of them for each input: the branches of a conditional and the sides of `??`,
 * `||` and `&&`, or itself.
 */
export const alternativesOf = (expression: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return Array.flatMap([consequent, alternate], alternativesOf);
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return Array.flatMap([left, right], alternativesOf);
    }),
    Match.orElse(Array.of<ESTree.Node>),
  );
};
