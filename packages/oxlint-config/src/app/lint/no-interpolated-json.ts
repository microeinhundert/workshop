import { Array, Match, Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { staticString } from '../../shared/lib/static-name.ts';
import { isInTestsFolder } from '../../shared/lib/tests-folder.ts';

/**
 * Text that opens a JSON object with a quoted key.
 */
const JSON_OBJECT_OPENING = /\{\s*"[^"\n]*"\s*:/u;

/**
 * Stands for an interpolated value, so a key that is itself interpolated still reads as one.
 */
const HOLE = '0';

/**
 * Text a piece of a string spells, and whether it interpolates a value.
 */
interface Piece {
  readonly interpolates: boolean;
  readonly text: string;
}

/**
 * The text a template literal spells, with a hole for each interpolated value.
 */
const templatePiece = (template: ESTree.TemplateLiteral): Piece => {
  return {
    interpolates: Array.isReadonlyArrayNonEmpty(template.expressions),
    text: Array.join(
      Array.map(template.quasis, (quasi) => {
        return quasi.value.raw;
      }),
      HOLE,
    ),
  };
};

/**
 * Whether a node is a `+` that joins strings.
 */
const isConcatenation = (node: ESTree.Node): node is ESTree.BinaryExpression => {
  return node.type === 'BinaryExpression' && node.operator === '+';
};

/**
 * The piece an operand that is neither a `+` nor a template literal stands for: its text when it is a static string,
 * a hole otherwise.
 */
const operandPiece = (node: ESTree.Node): Piece => {
  return Option.match(staticString(node), {
    onNone: () => {
      return {
        interpolates: true,
        text: HOLE,
      };
    },
    onSome: (text) => {
      return {
        interpolates: false,
        text,
      };
    },
  });
};

/**
 * The pieces a `+` chain joins, left to right: a string literal's text, a template literal's text with its holes, and
 * a hole for any other operand.
 */
const concatenationPieces = (node: ESTree.Node): readonly Piece[] => {
  return Match.value(node).pipe(
    Match.withReturnType<readonly Piece[]>(),
    Match.when(isConcatenation, (concatenation) => {
      return Array.appendAll(concatenationPieces(concatenation.left), concatenationPieces(concatenation.right));
    }),
    Match.discriminator('type')('TemplateLiteral', (template) => {
      return [templatePiece(template)];
    }),
    Match.orElse((operand) => {
      return [operandPiece(operand)];
    }),
  );
};

/**
 * Reports pieces that build JSON text around an interpolated value.
 */
const reportInterpolatedJson = (context: Context, node: ESTree.Node, pieces: readonly Piece[]) => {
  const text = Array.join(
    Array.map(pieces, ({ text: piece }) => {
      return piece;
    }),
    '',
  );

  const interpolates = Array.some(pieces, ({ interpolates: piece }) => {
    return piece;
  });

  if (!JSON_OBJECT_OPENING.test(text) || !interpolates) {
    return;
  }

  context.report({
    messageId: isInTestsFolder(context.filename) ? 'interpolatedFixture' : 'interpolatedJson',
    node,
  });
};

/**
 * Bans building JSON by interpolating values into a template literal or by joining them with `+` between JSON-looking
 * strings, which neither quotes nor escapes them. A `Schema.fromJsonString` codec encodes the value instead. In a
 * `tests/` folder, where the text is mostly a fixture that needs no shape of its own, the message names the whole JSON
 * text first and one codec for any JSON value second.
 */
export const noInterpolatedJson = defineRule({
  create: (context) => {
    return {
      BinaryExpression: (node) => {
        if (!isConcatenation(node) || isConcatenation(node.parent)) {
          return;
        }

        reportInterpolatedJson(context, node, concatenationPieces(node));
      },
      TemplateLiteral: (node) => {
        if (isConcatenation(node.parent)) {
          return;
        }

        reportInterpolatedJson(context, node, [templatePiece(node)]);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow interpolating or concatenating values into JSON text; encode them with a Schema.fromJsonString codec.',
    },
    messages: {
      interpolatedFixture:
        'Do not build JSON in a template literal or with `+`, which leaves values unescaped. Write a fixture as one whole JSON text with its values in it (`\'{"name":"atlas"}\'`), or, where a value varies, encode the whole value with a module constant, `const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json))`.',
      interpolatedJson: 'Do not build JSON in a template literal or with `+`, which leaves values unescaped. Describe the shape with a `Schema` and encode it with a `Schema.fromJsonString` codec.',
    },
    type: 'problem',
  },
});
