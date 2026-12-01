import { Array, ByteSize, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The bytes in a kibibyte, the factor a size written by hand multiplies or divides by.
 */
const KIBIBYTE = ByteSize.toNumberUnsafe(ByteSize.kibibytes(1));

/**
 * The bytes in a mebibyte: a literal that is a whole number of them (`1_048_576`, `33_554_432`) is a size spelled out.
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * The bases of the byte units, decimal and binary, which a unit ladder raises to a computed power (`1000 ** unit`).
 */
const UNIT_BASES = [1000, KIBIBYTE];

/**
 * The files that write sizes by hand on purpose, each with its reason, matched by the end of the linted path.
 */
const EXEMPT_FILES = [
  // The byte size label of code the browser loads: `effect/ByteSize` would add about 1.3 KB gzipped to the browser
  // bundle the Site's performance budget holds, so this file labels sizes with plain numbers, property-tested to give
  // `ByteSize.format`'s text.
  'apps/site/src/shared/lib/byte-size-label.ts',
  // The stand-in of the result details the browser shows while they load holds a size of the browser bundle too.
  'apps/site/src/features/results/ui/result-details/result-details-stand-in.ts',
  // `MAX_ORIGINAL_BYTES` is loaded by the browser too, so it is a count of bytes rather than `ByteSize.mebibytes(32)`,
  // held to 32 MiB by its test.
  'packages/image-search/src/shared/model/snapshot-download-target.ts',
];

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
 * A name that says it holds the base of byte units or a byte count: `base`, `unitBase`, `BYTES_PER_UNIT`.
 */
const BYTE_BASE_NAME = /base|byte/iu;

/**
 * An identifier's name, or none for any other node.
 */
const identifierName = (node: ESTree.Node): Option.Option<string> => {
  if (node.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(node.name);
};

/**
 * The name a node reads a value by: an identifier's, or the property's of a member access (`sizes.base`).
 */
const nameOf = (node: ESTree.Node): Option.Option<string> => {
  if (node.type !== 'MemberExpression') {
    return identifierName(node);
  }

  return identifierName(node.property);
};

/**
 * Whether a binary expression raises a byte base to a computed power, as a ladder of byte units does: `1000 ** unit`,
 * `1024 ** unit`, or a value named as a base or a byte count (`base ** unit`). A literal exponent (`side ** 2`), another
 * literal base (`2 ** bits`) and another name (`GROWTH ** retries`) pass.
 */
const powersUnitBase = (node: Binary): boolean => {
  if (node.operator !== '**' || node.right.type === 'Literal') {
    return false;
  }

  return (
    isNumberLiteral(node.left, UNIT_BASES) ||
    Option.exists(nameOf(node.left), (name) => {
      return BYTE_BASE_NAME.test(name);
    })
  );
};

/**
 * A number literal written in hexadecimal, octal or binary: a bit pattern, such as a version field, never a size.
 */
const BIT_PATTERN = /^0[box]/iu;

/**
 * Whether a node is a decimal number literal of a whole number of mebibytes.
 */
const isWholeMebibytes = (node: ESTree.Node): boolean => {
  if (node.type !== 'Literal' || !Predicate.isNumber(node.value) || BIT_PATTERN.test(node.raw ?? '')) {
    return false;
  }

  return node.value > 0 && node.value % MEBIBYTE === 0;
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
const BYTE_STEPS = [scalesByKibibyte, powersKibibyte, powersUnitBase, shiftsByUnit];

/**
 * Whether a node is a step of a size computed by hand: scaled by 1024, a power of 1024, a unit base raised to a computed
 * power or a shift by a unit's bits.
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
 * Whether a linted file is one of the files that write sizes by hand on purpose.
 */
const isExempt = (filename: string): boolean => {
  return Array.some(EXEMPT_FILES, (file) => {
    return pipe(filename, String.endsWith(file));
  });
};

/**
 * Rejects a byte size computed or labelled by hand: arithmetic on 1024 (`9 * 1024 * 1024`, `size / 1024`,
 * `1024 ** 2`), a unit base raised to a computed power (`base ** unit`, `1000 ** unit`), a shift by a binary unit's bits
 * (`1 << 20`), a whole number of mebibytes spelled out (`1_048_576`, `33_554_432`), and a label built from a value that ends in ` KB`, ` MB` or ` GB` (`${(size / mebibyte).toFixed(1)} MB`). The Studio
 * writes every size with an `effect/ByteSize` constructor (`ByteSize.mebibytes(9)`, converted with
 * `ByteSize.toNumberUnsafe` where an API takes a number of bytes), compares it with `ByteSize.isLessThanOrEqualTo` and
 * prints it with `ByteSize.format`, so a size reads, converts and is labelled the same way everywhere (`KiB`, never a
 * `KB` or `MB` that means a power of 1024). Code the browser loads labels sizes with the Site's `byteSizeLabel` instead,
 * since `effect/ByteSize` adds about 1.3 KB gzipped to the browser bundle, and is listed in `EXEMPT_FILES`. A 1024 that is no factor, such as a width of 1024 pixels, passes. A chain
 * such as `9 * 1024 * 1024` is reported once, at its outermost step.
 */
export const noByteArithmetic = defineRule({
  create: (context) => {
    if (isExempt(context.filename)) {
      return {};
    }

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
        if (isWholeMebibytes(node)) {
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
        "Write this size with an `effect/ByteSize` constructor, such as `ByteSize.mebibytes(9)` (`ByteSize.toNumberUnsafe` where an API takes a number of bytes), compare it with `ByteSize.isLessThanOrEqualTo` and print it with `ByteSize.format` (`system: 'binary'` labels it `KiB`, `MiB`, `GiB`), not arithmetic on 1024, a shift or a hand-made `KB`, `MB` or `GB` label. Code the browser loads is the exception: `effect/ByteSize` adds about 1.3 KB gzipped to the Site's browser bundle, so there a size is a count of bytes printed with `byteSizeLabel` (`apps/site/src/shared/lib/byte-size-label.ts`), and the file joins this rule's exemptions with its reason.",
    },
    type: 'suggestion',
  },
});
