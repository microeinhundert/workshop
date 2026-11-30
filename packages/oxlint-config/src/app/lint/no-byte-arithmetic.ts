import { Array, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The bytes in a kibibyte, the factor a size written by hand multiplies or divides by.
 */
const KIBIBYTE = 1024;

/**
 * The bytes in a mebibyte and a gibibyte, which a size written by hand spells out.
 */
const SPELLED_OUT_SIZES = [1024 ** 2, 1024 ** 3];

/**
 * The operators that scale a number by a unit.
 */
const SCALING_OPERATORS = ['*', '/'];

/**
 * Whether a node is a number literal of the given value.
 */
const isNumberLiteral = (node: ESTree.Node, value: number): boolean => {
  return node.type === 'Literal' && node.value === value;
};

/**
 * Whether either side of a binary expression is 1024.
 */
const hasKibibyteOperand = (node: ESTree.BinaryExpression | ESTree.PrivateInExpression): boolean => {
  return isNumberLiteral(node.left, KIBIBYTE) || isNumberLiteral(node.right, KIBIBYTE);
};

/**
 * Whether a node multiplies or divides by 1024.
 */
const scalesByKibibyte = (node: ESTree.Node | null | undefined): boolean => {
  if (Predicate.isNullish(node) || node.type !== 'BinaryExpression') {
    return false;
  }

  return Array.contains(SCALING_OPERATORS, node.operator) && hasKibibyteOperand(node);
};

/**
 * Rejects a byte size written as arithmetic on 1024, such as `9 * 1024 * 1024` or `size / 1024`, and the factors
 * `1_048_576` and `1_073_741_824` spelled out: the Studio writes every size with an `effect/ByteSize` constructor
 * (`ByteSize.mebibytes(9)`, converted with `ByteSize.toNumberUnsafe` where an API takes a number of bytes), compares it
 * with `ByteSize.isLessThanOrEqualTo` and prints it with `ByteSize.format`, so a size reads, converts and is labelled
 * the same way everywhere (`KiB`, never a `KB` or `MB` that means a power of 1024). A 1024 that is no factor, such as a
 * width of 1024 pixels, passes. A chain such as `9 * 1024 * 1024` is reported once, at its outermost step.
 */
export const noByteArithmetic = defineRule({
  create: (context) => {
    /**
     * Reports a hand-written size.
     */
    const report = (node: ESTree.Node) => {
      context.report({
        messageId: 'byteArithmetic',
        node,
      });
    };

    return {
      BinaryExpression: (node) => {
        if (scalesByKibibyte(node) && !scalesByKibibyte(node.parent)) {
          report(node);
        }
      },
      Literal: (node) => {
        if (Predicate.isNumber(node.value) && Array.contains(SPELLED_OUT_SIZES, node.value)) {
          report(node);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a byte size written as arithmetic on 1024; write it with an effect/ByteSize constructor.',
    },
    messages: {
      byteArithmetic:
        'Write this size with an `effect/ByteSize` constructor, such as `ByteSize.mebibytes(9)` (`ByteSize.toNumberUnsafe` where an API takes a number of bytes), compare it with `ByteSize.isLessThanOrEqualTo` and print it with `ByteSize.format`, not arithmetic on 1024.',
    },
    type: 'suggestion',
  },
});
