import { Array, Function, Match, Number, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * Where `unindent` is imported from: its package, and its own module inside that package, which the package's tests
 * import through the subpath import.
 */
const UNINDENT_MODULES = ['@microeinhundert/effect-kit', '#src/shared/lib/unindent.ts'];

/**
 * The path of `unindent` below either module.
 */
const UNINDENT = 'unindent';

/**
 * An escape of a template's raw text: a code point by its hexadecimal digits (`\x0A`, `\u000A`, `\u{A}`), or a
 * backslash and the character after it (`\n`, `\\`). Read in one pass, so an escaped backslash is never taken for the
 * start of the escape after it.
 */
const ESCAPE = /\\(?:x[\da-f]{2}|u[\da-f]{4}|u\{[\da-f]+\}|[\s\S])/giu;

/**
 * The hexadecimal digits of an escape that names a code point.
 */
const HEX_DIGITS = /^\\(?:x|u\{?)([\da-f]+)\}?$/iu;

/**
 * The line feed, which `unindent` splits a template's lines at.
 */
const LINE_FEED = 0x0a;

/**
 * The carriage return.
 */
const CARRIAGE_RETURN = 0x0d;

/**
 * The code point an escape names by its hexadecimal digits (`\x0A`, `\u000A`, `\u{A}`); none for any other escape.
 */
const hexCodePoint = (escape: string): Option.Option<number> => {
  return pipe(
    escape,
    String.match(HEX_DIGITS),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap((digits) => {
      return Number.parse(`0x${digits}`);
    }),
  );
};

/**
 * The code point an escape stands for: the line feed of `\n`, the carriage return of `\r`, the one its hexadecimal
 * digits name; none for any other escape, which can stand for no line break.
 */
const escapedCodePoint = (escape: string): Option.Option<number> => {
  return Match.value(escape).pipe(Match.when('\\n', Function.constant(Option.some(LINE_FEED))), Match.when('\\r', Function.constant(Option.some(CARRIAGE_RETURN))), Match.orElse(hexCodePoint));
};

/**
 * Whether a code point is a line break: the line feed or the carriage return.
 */
const isLineBreak = (codePoint: number) => {
  return codePoint === LINE_FEED || codePoint === CARRIAGE_RETURN;
};

/**
 * Whether a template spans lines in its source: a line break of its raw text that no escape writes, a line continuation
 * (a backslash before a line break) aside.
 */
const isMultiline = (template: ESTree.TemplateLiteral) => {
  return Array.some(template.quasis, (quasi) => {
    return pipe(quasi.value.raw, String.replaceAll(ESCAPE, ''), String.includes('\n'));
  });
};

/**
 * A node that may hand `unindent` a template: a call, or a tagged template.
 */
type UnindentCall = ESTree.CallExpression | ESTree.TaggedTemplateExpression;

/**
 * The template whose text `unindent` reads cooked: the template of an `unindent` tag, or a template literal passed to
 * the function form, under any local name of the import.
 */
const unindentedTemplate = (references: References, node: UnindentCall): Option.Option<ESTree.TemplateLiteral> => {
  return Match.value(node).pipe(
    Match.discriminatorsExhaustive('type')({
      CallExpression: (call) => {
        return pipe(
          Array.head(call.arguments),
          Option.filter(isNodeOfType('TemplateLiteral')),
          Option.filter(() => {
            return isReferenceTo(references, call.callee, [UNINDENT]);
          }),
        );
      },
      TaggedTemplateExpression: (tagged) => {
        return Option.liftPredicate(tagged.quasi, () => {
          return isReferenceTo(references, tagged.tag, [UNINDENT]);
        });
      },
    }),
  );
};

/**
 * Reports each line-break escape of a multi-line template.
 */
const reportEscapes = (context: Context, template: ESTree.TemplateLiteral) => {
  if (!isMultiline(template)) {
    return;
  }

  Array.forEach(template.quasis, (quasi) => {
    const escapes = pipe(quasi.value.raw, String.matchAll(ESCAPE), Array.fromIterable);

    Array.forEach(escapes, ([escape]) => {
      const codePoint = escapedCodePoint(escape);

      if (!Option.exists(codePoint, isLineBreak)) {
        return;
      }

      context.report({
        data: {
          doubled: `\\${escape}`,
          escape,
        },
        messageId: Option.contains(codePoint, LINE_FEED) ? 'lineFeed' : 'carriageReturn',
        node: quasi,
      });
    });
  });
};

/**
 * Rejects a line-break escape (`\n` or `\r`, also spelled `\x0A`, `\u000A` or `\u{A}`) in a multi-line template of
 * `unindent` from `@microeinhundert/effect-kit`. `unindent` reads its template cooked and hands the unindented text
 * to `String.raw`, which cooks nothing again: an escape is read once, as the template literal reads it. A cooked `\n`
 * is a real line break in the middle of a line of the source, the text after it a line at column 0, so the common
 * indentation is 0 and nothing is removed: a `printf '%s\n'` in a stand-in script left its `#!/bin/sh` indented, which
 * macOS refuses to run (#1443). A cooked `\r` cancels no indentation, since `unindent` splits lines at line feeds only,
 * but it is the same mistake: a line break the snippet's own lines do not show, where the escape was meant for the
 * language of the snippet. Write the escape with its backslash doubled (`\\n`), which reaches the snippet as written,
 * or break the line in the source. A tab escape (`\t`) is left alone: it adds no line, counts as indentation at a
 * line's start as a written tab does, and is the value a snippet means elsewhere (a separator of columns).
 *
 * The rule fixes nothing: the doubled escape changes the string (a backslash and an `n` where a line break was), and
 * which of the two the snippet means only its writer knows.
 */
export const noLineBreakEscapeInUnindent = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, ...UNINDENT_MODULES);

    /**
     * Reports the line-break escapes of the template a node hands `unindent`, where it hands it one.
     */
    const check = (node: UnindentCall) => {
      Option.match(unindentedTemplate(references, node), {
        onNone: Function.constVoid,
        onSome: (template) => {
          reportEscapes(context, template);
        },
      });
    };

    return {
      CallExpression: check,
      TaggedTemplateExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow a line-break escape in a multi-line `unindent` template, which reads it cooked as a line break that cancels the unindent.',
    },
    messages: {
      carriageReturn: '`unindent` reads `{{escape}}` cooked, as a carriage return the lines of this multi-line template do not show. Write `{{doubled}}` for the escape the snippet means, which reaches it as written.',
      lineFeed:
        '`unindent` reads `{{escape}}` cooked, as a line break that starts a line at column 0, so the common indentation is 0 and nothing is unindented. Write `{{doubled}}` for the escape the snippet means, which reaches it as written, or break the line in the source.',
    },
    type: 'problem',
  },
});
