import { Array, Function, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../../shared/lib/called-definition.ts';
import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { memberReadFrom } from '../../shared/lib/vitest/assertion-calls.ts';

/**
 * The packages an `expect` or an `assert` of a test comes from.
 */
const TEST_FRAMEWORK_SOURCES = ['@effect/vitest', 'storybook/test', 'vite-plus/test', 'vitest'];

/**
 * The matchers of `expect` that compare the own fields of two values.
 */
const DEEP_MATCHERS = ['toEqual', 'toMatchObject', 'toStrictEqual'];

/**
 * The assertions that compare the own fields of their first two arguments.
 */
const DEEP_ASSERTIONS = ['assert.deepEqual', 'assert.deepStrictEqual', 'assert.notDeepEqual', 'assert.notDeepStrictEqual'];

/**
 * The method of an element or a range that gives its rectangle.
 */
const RECT_METHOD = 'getBoundingClientRect';

/**
 * What builds a rectangle itself.
 */
const RECT_CONSTRUCTIONS = ['DOMRect', 'DOMRect.fromRect', 'DOMRectReadOnly', 'DOMRectReadOnly.fromRect'];

/**
 * Whether an expression, written out or held by a `const` of the file, is a `DOMRect`: a call of
 * `getBoundingClientRect()`, `new DOMRect(…)` or `DOMRect.fromRect(…)`.
 */
const isRect = (references: References, expression: ESTree.Node): boolean => {
  const written = writtenValue(references.sourceCode, expression);

  if (written.type !== 'CallExpression' && written.type !== 'NewExpression') {
    return false;
  }

  if (isReferenceTo(references, written.callee, RECT_CONSTRUCTIONS)) {
    return true;
  }

  return written.callee.type === 'MemberExpression' && isMemberNamed(written.callee, RECT_METHOD);
};

/**
 * The member that names the matcher: the one read from a `.not`, or the member itself.
 */
const pastNot = (member: ESTree.MemberExpression): ESTree.MemberExpression => {
  if (!isMemberNamed(member, 'not')) {
    return member;
  }

  return Option.getOrElse(memberReadFrom(member), Function.constant(member));
};

/**
 * The matcher call that follows `expect(…)`, past a `.not`, where it is one of the {@link DEEP_MATCHERS}.
 */
const deepMatcherCall = (expectCall: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return pipe(
    memberReadFrom(expectCall),
    Option.map(pastNot),
    Option.filter((member) => {
      return Option.exists(memberName(member), (name) => {
        return Array.contains(DEEP_MATCHERS, name);
      });
    }),
    Option.flatMap((member) => {
      return Option.liftPredicate(member.parent, isNodeOfType('CallExpression'));
    }),
  );
};

/**
 * The two values a call compares field by field: those of `expect(value).toEqual(expected)` and its like, read at the
 * `expect`, or the first two arguments of one of the {@link DEEP_ASSERTIONS}; none for any other call.
 */
const deeplyCompared = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (isReferenceTo(references, call.callee, DEEP_ASSERTIONS)) {
    return Array.take(call.arguments, 2);
  }

  if (!isReferenceTo(references, call.callee, ['expect'])) {
    return [];
  }

  return Array.flatMap(Option.toArray(deepMatcherCall(call)), (matched) => {
    return [...Array.take(call.arguments, 1), ...Array.take(matched.arguments, 1)];
  });
};

/**
 * Bans a deep comparison of a `DOMRect`: `expect(a.getBoundingClientRect()).toStrictEqual(b.getBoundingClientRect())`,
 * `toEqual` and `toMatchObject` alike, and `assert.deepStrictEqual` and `deepEqual` of one. The numbers of a `DOMRect`
 * are getters of its prototype, so it has no own enumerable fields: two of them always compare as equal, and the test
 * passes wherever the elements are. One such test hid a jump of 16 px.
 *
 * A rectangle is known where the compared value is a call of `getBoundingClientRect()`, a `new DOMRect(…)` or a
 * `DOMRect.fromRect(…)`, written in place or held by a `const` of the file. One that a function gives
 * (`placeOf(element)`) is not seen: the rule has no types.
 */
export const noDomRectEquality = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, ...TEST_FRAMEWORK_SOURCES);

    return {
      CallExpression: (node) => {
        const comparesRect = Array.some(deeplyCompared(references, node), (compared) => {
          return isRect(references, compared);
        });

        if (comparesRect) {
          context.report({
            messageId: 'rectEquality',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a deep comparison of a `DOMRect`, which has no own fields and so equals every other one.',
    },
    messages: {
      rectEquality:
        'A `DOMRect` has no own enumerable fields (its numbers are getters of its prototype), so this comparison passes wherever the elements are. Compare what the rectangles measure: `toJSON()` of each, or the fields the test is about (`const { left, top } = element.getBoundingClientRect()`).',
    },
    type: 'problem',
  },
});
