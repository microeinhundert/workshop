import { Array, Function, HashMap, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { namedDefinition } from '../../shared/lib/called-definition.ts';
import { failureReferences, givesFailure, isConstruction } from '../../shared/lib/failure-constructions.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Both sides of a comparison of whole values, by the places of the arguments.
 */
const BOTH_SIDES = [0, 1];

/**
 * The expected value of a comparison with a part of the actual one: the actual value may hold a failure that is not
 * compared.
 */
const EXPECTED_PART = [1];

/**
 * The expected value of a property, after the object and the property's name.
 */
const EXPECTED_PROPERTY = [2];

/**
 * The deep comparisons of Chai's `assert`, which read three fields of an `Error`, by the places of the arguments they
 * compare.
 */
const CHAI_COMPARISONS = HashMap.make(
  ['assert.containsAllDeepKeys', EXPECTED_PART],
  ['assert.deepEqual', BOTH_SIDES],
  ['assert.deepInclude', EXPECTED_PART],
  ['assert.deepNestedInclude', EXPECTED_PART],
  ['assert.deepNestedPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepOwnInclude', EXPECTED_PART],
  ['assert.deepOwnPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepStrictEqual', BOTH_SIDES],
  ['assert.doesNotHaveAllDeepKeys', EXPECTED_PART],
  ['assert.doesNotHaveAnyDeepKeys', EXPECTED_PART],
  ['assert.hasAllDeepKeys', EXPECTED_PART],
  ['assert.hasAnyDeepKeys', EXPECTED_PART],
  ['assert.includeDeepMembers', EXPECTED_PART],
  ['assert.includeDeepOrderedMembers', EXPECTED_PART],
  ['assert.notDeepEqual', BOTH_SIDES],
  ['assert.notDeepInclude', EXPECTED_PART],
  ['assert.notDeepNestedInclude', EXPECTED_PART],
  ['assert.notDeepNestedPropertyVal', EXPECTED_PROPERTY],
  ['assert.notDeepOwnInclude', EXPECTED_PART],
  ['assert.notDeepOwnPropertyVal', EXPECTED_PROPERTY],
  ['assert.notDeepPropertyVal', EXPECTED_PROPERTY],
  ['assert.notDeepStrictEqual', BOTH_SIDES],
  ['assert.notIncludeDeepMembers', EXPECTED_PART],
  ['assert.notIncludeDeepOrderedMembers', EXPECTED_PART],
  ['assert.notSameDeepMembers', BOTH_SIDES],
  ['assert.notSameDeepOrderedMembers', BOTH_SIDES],
  ['assert.sameDeepMembers', BOTH_SIDES],
  ['assert.sameDeepOrderedMembers', BOTH_SIDES],
);

/**
 * The functions of `effect` whose result holds the value they are given.
 */
const HOLDERS = ['Array.make', 'Array.of', 'Cause.fail', 'Exit.fail', 'Exit.failCause', 'Exit.succeed', 'Option.some', 'Result.fail', 'Result.succeed', 'Tuple.make'];

/**
 * How many levels of names, lists, objects and holders a value is followed through, which ends a constant that holds
 * itself.
 */
const DEPTH_LIMIT = 10;

/**
 * What a value stands for: what the `const` of the file it names holds, through further names, else itself.
 */
const standsFor = (references: References, value: ESTree.Node, depth = 0): ESTree.Node => {
  const written = unwrapSyntax(value);

  if (depth > DEPTH_LIMIT) {
    return written;
  }

  return Option.match(namedDefinition(references.sourceCode, written), {
    onNone: Function.constant(written),
    onSome: (definition) => {
      return standsFor(references, definition, depth + 1);
    },
  });
};

/**
 * Whether a node builds a failure, in place or by a function of the file.
 */
const isFailure = (references: References, node: ESTree.Node): boolean => {
  return isConstruction(node) && givesFailure(references, node);
};

/**
 * The nodes a value holds: the elements of a list, the properties of an object, what is spread into either, and the
 * content of a holder such as `Option.some(…)`. A failure spread into an object is its fields, no failure.
 */
const heldBy = (references: References, value: ESTree.Node): readonly ESTree.Node[] => {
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
      return heldBy(references, standsFor(references, argument));
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: held, callee }) => {
      if (!isReferenceTo(references, callee, HOLDERS)) {
        return [];
      }

      return held;
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Whether a value is a failure or holds one ({@link heldBy}). A field read from a failure, or what another function
 * makes of one, is none.
 */
const holdsFailure = (references: References, value: ESTree.Node, depth = 0): boolean => {
  const written = standsFor(references, value);

  if (isFailure(references, written)) {
    return true;
  }

  if (depth > DEPTH_LIMIT) {
    return false;
  }

  return Array.some(heldBy(references, written), (held) => {
    return holdsFailure(references, held, depth + 1);
  });
};

/**
 * The arguments that a call of a deep comparison of Chai compares, none for any other call.
 */
const comparedArguments = (assertions: References, call: ESTree.CallExpression): readonly ESTree.Argument[] => {
  return pipe(
    referencePath(assertions, call.callee),
    Option.flatMap((path) => {
      return HashMap.get(CHAI_COMPARISONS, path);
    }),
    Option.getOrElse(Array.empty<number>),
    Array.map((place) => {
      return Array.get(call.arguments, place);
    }),
    Array.getSomes,
  );
};

/**
 * Bans a failure in a deep comparison of Chai (`assert.deepStrictEqual(failure, Refused.make({ … }))`), on the
 * expected side, or on either where whole values are compared, also inside another value or held by a `const` of the
 * file: deep-eql compares an `Error` by its `name`, `message` and `code` alone, where `deepStrictEqual` of
 * `@effect/vitest/utils` compares every field.
 *
 * Left out on purpose: two values the file builds neither of, a value held by a `let`, which may be another by then,
 * and `expect(…).toEqual(…)` of Vitest, whose equality is not Chai's and which the workspace's tests do not write.
 */
export const noChaiFailureComparison = defineRule({
  create: (context) => {
    const assertions = packageAndGlobalReferences(context.sourceCode, '@effect/vitest', 'vitest');
    const failures = failureReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        const comparesFailure = Array.some(comparedArguments(assertions, node), (compared) => {
          return holdsFailure(failures, compared);
        });

        if (comparesFailure) {
          context.report({
            messageId: 'chaiFailure',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow comparing a failure built in the test with Chai, which reads three fields of an Error; deepStrictEqual of @effect/vitest/utils reads them all.',
    },
    messages: {
      chaiFailure: 'Chai compares an `Error` by its `name`, `message` and `code` alone, so this assertion passes though another field of the failure differs. Compare it with `deepStrictEqual` of `@effect/vitest/utils`, which compares every field.',
    },
    type: 'problem',
  },
});
