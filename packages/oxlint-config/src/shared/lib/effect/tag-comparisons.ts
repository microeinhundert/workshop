import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from '../called-definition.ts';
import { holdsNode } from '../child-nodes.ts';
import { identifierName } from '../identifier-name.ts';
import { isMemberNamed } from '../member-name.ts';
import { isNodeOfType } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { staticString } from '../static-name.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { assertedComparison } from '../vitest/assertion-calls.ts';

/**
 * A comparison of a value with a tag written out: the tag, whether they are said to be equal, whether the file shows
 * that a `_tag` is read for it, also by a function of the file, and the value it is read from, where it is written
 * there.
 */
export interface TagComparison {
  readonly equal: boolean;
  readonly owner: Option.Option<ESTree.Node>;
  readonly readsTag: boolean;
  readonly tag: string;
}

/**
 * Two sides of a comparison, and whether they are said to be equal.
 */
interface Sides {
  readonly equal: boolean;
  readonly left: ESTree.Node;
  readonly right: ESTree.Node;
}

/**
 * The tag a side spells: a string, or `Option.some` of one, which `Option.map(failure, Struct.get('_tag'))` equals.
 */
const spelledTag = (references: References, side: ESTree.Node): Option.Option<string> => {
  const written = unwrapSyntax(side);

  if (written.type === 'CallExpression' && isReferenceTo(references, written.callee, ['Option.some'])) {
    return Option.flatMap(Array.head(written.arguments), staticString);
  }

  return staticString(written);
};

/**
 * The value whose `_tag` a side reads, also held by a `const` of the file.
 */
const tagOwner = (references: References, side: ESTree.Node): Option.Option<ESTree.Node> => {
  const read = writtenValue(references.sourceCode, side);

  if (read.type !== 'MemberExpression' || !isMemberNamed(read, '_tag')) {
    return Option.none();
  }

  return Option.some(read.object);
};

/**
 * Whether a side reads a `_tag`: it names the member, in place, in the `const` it names or in the function of the file
 * it calls (`Option.map(failure, Struct.get('_tag'))`, `({ _tag }) => _tag`).
 */
const isReadOfTag = ({ sourceCode }: References, side: ESTree.Node): boolean => {
  const read = writtenValue(sourceCode, side);

  const called = Option.flatMap(Option.liftPredicate(read, isNodeOfType('CallExpression')), (call) => {
    return calledDefinition(sourceCode, call);
  });

  return Array.some([read, ...Option.toArray(called)], (code) => {
    return holdsNode(code, sourceCode.visitorKeys, (node) => {
      return Option.contains(Option.orElse(identifierName(node), Function.constant(staticString(node))), '_tag');
    });
  });
};

/**
 * The comparison of two sides, when one of them spells a tag.
 */
const comparisonOf = (references: References, { equal, left, right }: Sides): Option.Option<TagComparison> => {
  /**
   * The comparison, when the first side given spells the tag.
   */
  const spelledBy = (spelled: ESTree.Node, other: ESTree.Node): Option.Option<TagComparison> => {
    return Option.map(spelledTag(references, spelled), (tag) => {
      return {
        equal,
        owner: tagOwner(references, other),
        readsTag: isReadOfTag(references, other),
        tag,
      };
    });
  };

  return Option.orElse(spelledBy(right, left), () => {
    return spelledBy(left, right);
  });
};

/**
 * The comparison `assert.propertyVal(value, '_tag', tag)` makes, or its negation.
 */
const propertyComparison = (references: References, call: ESTree.CallExpression): Option.Option<TagComparison> => {
  if (!isReferenceTo(references, call.callee, ['assert.propertyVal', 'assert.notPropertyVal'])) {
    return Option.none();
  }

  return Option.gen(function* () {
    const owner = yield* Array.get(call.arguments, 0);
    const property = yield* Option.flatMap(Array.get(call.arguments, 1), staticString);
    const tag = yield* Option.flatMap(Array.get(call.arguments, 2), staticString);

    return yield* Option.liftPredicate(
      {
        equal: isReferenceTo(references, call.callee, ['assert.propertyVal']),
        owner: Option.some<ESTree.Node>(owner),
        readsTag: true,
        tag,
      },
      () => {
        return property === '_tag';
      },
    );
  });
};

/**
 * The comparison with a tag that an assertion itself makes: `assert.strictEqual(value._tag, 'Failure')`,
 * `expect(value._tag).toBe('Failure')`, `assert.propertyVal(value, '_tag', 'Failure')`.
 */
export const assertedTag = (references: References, call: ESTree.CallExpression): Option.Option<TagComparison> => {
  return pipe(
    assertedComparison(references, call),
    Option.flatMap(({ equal, expected, value }) => {
      return comparisonOf(references, {
        equal,
        left: value,
        right: expected,
      });
    }),
    Option.orElse(() => {
      return propertyComparison(references, call);
    }),
  );
};

/**
 * The comparison with a tag that a condition makes: `value._tag === 'Failure'`, its negation, or
 * `Predicate.isTagged(value, 'Failure')`.
 */
export const conditionTag = (references: References, condition: ESTree.Node): Option.Option<TagComparison> => {
  return Match.value(unwrapSyntax(condition)).pipe(
    Match.withReturnType<Option.Option<TagComparison>>(),
    Match.discriminator('type')('BinaryExpression', ({ left, operator, right }) => {
      if (operator !== '===' && operator !== '!==') {
        return Option.none();
      }

      return comparisonOf(references, {
        equal: operator === '===',
        left,
        right,
      });
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: args, callee }) => {
      if (!isReferenceTo(references, callee, ['Predicate.isTagged'])) {
        return Option.none();
      }

      return Option.zipWith(Array.get(args, 0), Option.flatMap(Array.get(args, 1), staticString), (owner, tag) => {
        return {
          equal: true,
          owner: Option.some(owner),
          readsTag: true,
          tag,
        };
      });
    }),
    Match.orElse(Option.none<TagComparison>),
  );
};
