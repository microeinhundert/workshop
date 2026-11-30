import { Array, ByteSize, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The bytes in a kibibyte, the factor a size written by hand multiplies or divides by.
 */
const KIBIBYTE = ByteSize.toNumberUnsafe(ByteSize.kibibytes(1));

/**
 * The bytes in a mebibyte and a gibibyte, which a size written by hand spells out.
 */
const SPELLED_OUT_SIZES = Array.map([ByteSize.mebibytes(1), ByteSize.gibibytes(1)], ByteSize.toNumberUnsafe);

/**
 * The operators that scale a number by a unit.
 */
const SCALING_OPERATORS = ['*', '/'];

/**
 * The shifts that make a kibibyte, a mebibyte and a gibibyte (`1 << 20`).
 */
const UNIT_SHIFTS = [10, 20, 30];

/**
 * The text after the last hole of a template literal that labels a number in a unit a power of 1024 is mistaken for:
 * `${…} KB`, `${…} MB`, `${…} GB`.
 */
const DECIMAL_UNIT_LABEL = /^\s?[KMG]B$/u;

/**
 * A binary expression, or the `#field in object` check the parser types alongside it.
 */
type Binary = ESTree.BinaryExpression | ESTree.PrivateInExpression;

/**
 * Whether a node is a number literal of one of the given values.
 */
const isNumberLiteral = (node: ESTree.Node, values: readonly number[]): boolean => {
  if (node.type !== 'Literal' || !Predicate.isNumber(node.value)) {
    return false;
  }

  return Array.contains(values, node.value);
};

/**
 * Whether a binary expression multiplies or divides by 1024.
 */
const scalesByKibibyte = (node: Binary): boolean => {
  if (!Array.contains(SCALING_OPERATORS, node.operator)) {
    return false;
  }

  return isNumberLiteral(node.left, [KIBIBYTE]) || isNumberLiteral(node.right, [KIBIBYTE]);
};

/**
 * Whether a binary expression raises 1024 to a power (`1024 ** 2`).
 */
const powersKibibyte = (node: Binary): boolean => {
  return node.operator === '**' && isNumberLiteral(node.left, [KIBIBYTE]);
};

/**
 * Whether a binary expression shifts by the bits of a binary unit (`1 << 20`).
 */
const shiftsByUnit = (node: Binary): boolean => {
  return node.operator === '<<' && isNumberLiteral(node.right, UNIT_SHIFTS);
};

/**
 * The ways a step of a size computed by hand is written.
 */
const BYTE_STEPS = [scalesByKibibyte, powersKibibyte, shiftsByUnit];

/**
 * Whether a node is a step of a size computed by hand: scaled by 1024, a power of 1024 or a shift by a unit's bits.
 */
const isByteStep = (node: ESTree.Node | null | undefined): boolean => {
  if (Predicate.isNullish(node) || node.type !== 'BinaryExpression') {
    return false;
  }

  return Array.some(BYTE_STEPS, (step) => {
    return step(node);
  });
};

/**
 * Whether a template literal labels a computed number in `KB`, `MB` or `GB`, as a size formatted by hand does.
 */
const labelsDecimalUnit = (node: ESTree.TemplateLiteral): boolean => {
  if (Array.isReadonlyArrayEmpty(node.expressions)) {
    return false;
  }

  return Option.exists(Array.last(node.quasis), (quasi) => {
    return DECIMAL_UNIT_LABEL.test(quasi.value.raw);
  });
};

/**
 * Rejects a byte size computed or labelled by hand: arithmetic on 1024 (`9 * 1024 * 1024`, `size / 1024`,
 * `1024 ** 2`), a shift by a binary unit's bits (`1 << 20`), the factors `1_048_576` and `1_073_741_824` spelled out,
 * and a label built from a value that ends in ` KB`, ` MB` or ` GB` (`${(size / mebibyte).toFixed(1)} MB`). The Studio
 * writes every size with an `effect/ByteSize` constructor (`ByteSize.mebibytes(9)`, converted with
 * `ByteSize.toNumberUnsafe` where an API takes a number of bytes), compares it with `ByteSize.isLessThanOrEqualTo` and
 * prints it with `ByteSize.format`, so a size reads, converts and is labelled the same way everywhere (`KiB`, never a
 * `KB` or `MB` that means a power of 1024). A 1024 that is no factor, such as a width of 1024 pixels, passes. A chain
 * such as `9 * 1024 * 1024` is reported once, at its outermost step.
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
        if (isByteStep(node) && !isByteStep(node.parent)) {
          report(node);
        }
      },
      Literal: (node) => {
        if (isNumberLiteral(node, SPELLED_OUT_SIZES)) {
          report(node);
        }
      },
      TemplateLiteral: (node) => {
        if (labelsDecimalUnit(node)) {
          report(node);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a byte size computed or labelled by hand; write it with an effect/ByteSize constructor and print it with ByteSize.format.',
    },
    messages: {
      byteArithmetic:
        "Write this size with an `effect/ByteSize` constructor, such as `ByteSize.mebibytes(9)` (`ByteSize.toNumberUnsafe` where an API takes a number of bytes), compare it with `ByteSize.isLessThanOrEqualTo` and print it with `ByteSize.format` (`system: 'binary'` labels it `KiB`, `MiB`, `GiB`), not arithmetic on 1024, a shift or a hand-made `KB`, `MB` or `GB` label.",
    },
    type: 'suggestion',
  },
});
