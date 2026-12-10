import { Array, Option, pipe, Predicate, String, Tuple } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { staticString } from '../../shared/lib/static-name.ts';

/**
 * The tag that removes a snippet's indentation, `unindent` of `@microeinhundert/effect-kit`.
 */
const UNINDENT_TAG = 'unindent';

/**
 * Text that opens with a space or a tab.
 */
const INDENTED = /^[\t ]/u;

/**
 * The separator that makes an array of literal lines one snippet.
 */
const LINE_BREAK = '\n';

/**
 * What a report adds where `@microeinhundert/effect-kit` cannot be imported.
 */
const FALLBACK =
  '`unindent` keeps the indentation the lines have relative to each other, so a template whose indentation is part of its output (a generated source) is tagged too; where that package is unavailable (`@microeinhundert/oxlint-config`, which `@microeinhundert/effect-kit` lints with), indent the lines with the code and pass the template to `unindented` of `src/shared/lib/rule-scaffold.ts`.';

/**
 * Whether a template literal is the template of an `unindent` tag.
 */
const isUnindented = (template: ESTree.TemplateLiteral) => {
  const { parent } = template;

  if (parent.type !== 'TaggedTemplateExpression') {
    return false;
  }

  return parent.tag.type === 'Identifier' && parent.tag.name === UNINDENT_TAG;
};

/**
 * Whether a literal piece of a template starts a line at column 0: a line after one of its line breaks holds text that
 * is not indented, or, when a value follows the piece, its last line is empty and the value opens that line.
 */
const startsColumnZeroLine = (quasi: ESTree.TemplateElement) => {
  const starting = pipe(quasi.value.raw, String.split('\n'), Array.drop(1));

  return Array.some(starting, (line, index) => {
    if (String.isNonEmpty(line)) {
      return !INDENTED.test(line);
    }

    return !quasi.tail && index === Array.length(starting) - 1;
  });
};

/**
 * Whether an element of an array literal is a line written out: a string literal or a template literal.
 */
const isLiteralLine = (element: ESTree.ArrayExpression['elements'][number]) => {
  if (Predicate.isNull(element)) {
    return false;
  }

  return isNodeOfType('TemplateLiteral')(element) || Option.isSome(staticString(element));
};

/**
 * Whether a node is an array literal of two or more lines written out.
 */
const isLineArray = (node: ESTree.Node) => {
  if (!isNodeOfType('ArrayExpression')(node)) {
    return false;
  }

  return Predicate.isTupleOfAtLeast(node.elements, 2) && Array.every(node.elements, isLiteralLine);
};

/**
 * The array and the separator a join call passes: `Array.join(lines, separator)` of `effect`, or the native
 * `lines.join(separator)`.
 */
const joinParts = (call: ESTree.CallExpression): Option.Option<readonly [ESTree.Node, ESTree.Node]> => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'join')) {
    return Option.none();
  }

  if (isIdentifierNamed(callee.object, 'Array')) {
    return Option.all([Array.get(call.arguments, 0), Array.get(call.arguments, 1)]);
  }

  return Option.map(Array.get(call.arguments, 0), (separator) => {
    return Tuple.make(callee.object, separator);
  });
};

/**
 * Whether a call joins an array literal of lines written out with a line break, a snippet the template literal rule
 * cannot see.
 */
const isLineArrayJoin = (call: ESTree.CallExpression) => {
  return Option.exists(joinParts(call), ([lines, separator]) => {
    return isLineArray(lines) && pipe(staticString(separator), Option.contains(LINE_BREAK));
  });
};

/**
 * Requires a multi-line template literal to be indented with the code around it: a line at column 0 breaks the
 * surrounding indentation. Indent the snippet with its code and tag it with `unindent` from
 * `@microeinhundert/effect-kit`, which removes that indentation again and keeps the indentation the lines have relative
 * to each other, so a snippet whose indentation is part of its output (a generated source) is tagged too.
 * `@microeinhundert/oxlint-config`, which `@microeinhundert/effect-kit` lints with, cannot import the tag and passes
 * such a snippet, indented with its code, to `unindented` of `src/shared/lib/rule-scaffold.ts`. A snippet built by
 * joining an array of string or template literals with a line break is reported too, to be written as one such template
 * literal.
 */
export const requireUnindent = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isLineArrayJoin(node)) {
          return;
        }

        context.report({
          messageId: 'lineArrayJoin',
          node,
        });
      },
      TemplateLiteral: (node) => {
        if (isUnindented(node) || !Array.some(node.quasis, startsColumnZeroLine)) {
          return;
        }

        context.report({
          messageId: 'columnZeroLine',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require multi-line snippets to be template literals indented with their code, through the `unindent` tag of `@microeinhundert/effect-kit`.',
    },
    messages: {
      columnZeroLine: `This template literal continues at column 0. Indent its lines with the surrounding code and tag it with \`unindent\` from \`@microeinhundert/effect-kit\`, which removes that indentation; ${FALLBACK}`,
      lineArrayJoin: `This joins lines written out with a line break. Write them as one template literal indented with the surrounding code and tagged with \`unindent\` from \`@microeinhundert/effect-kit\`; ${FALLBACK}`,
    },
    type: 'suggestion',
  },
});
