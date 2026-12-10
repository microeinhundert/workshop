import { Array, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { globalReferences, isReferenceTo, type References } from '../../shared/lib/references.ts';

/**
 * The global `Number` function, however a reference reaches it (`Number`, `globalThis.Number`, a `const` alias).
 */
const NUMBER_FUNCTION = ['Number'];

/**
 * What a reference to the global `Number` on its own is reported as: a callback handed on or the class of `new`.
 */
type ReferenceMessage = 'numberCallback' | 'numberObject';

/**
 * Reports, on the file being linted, a node that refers to the global `Number` on its own.
 */
const referenceReporter = (context: Context, references: References) => {
  return (node: ESTree.Node, messageId: ReferenceMessage) => {
    if (isReferenceTo(references, node, NUMBER_FUNCTION)) {
      context.report({
        messageId,
        node,
      });
    }
  };
};

/**
 * Whether a call takes its argument as a class, not as a function that parses: `Match.instanceOf(Number)`,
 * `Schema.instanceOf(Number)`.
 */
const takesClass = (callee: ESTree.Node): boolean => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'instanceOf');
};

/**
 * Reports the global `Number` handed on as an argument, however it is wrapped (`as`, parentheses, `?.`), except to a
 * call that takes a class.
 */
const callbackReporter = (reportReference: (node: ESTree.Node, messageId: ReferenceMessage) => void) => {
  return (node: ESTree.CallExpression | ESTree.NewExpression) => {
    if (takesClass(node.callee)) {
      return;
    }

    Array.forEach(node.arguments, (argument) => {
      reportReference(argument, 'numberCallback');
    });
  };
};

/**
 * Bans parsing text with the global `Number`: a `Number(…)` call, `new Number(…)`, or `Number` handed on as a callback
 * (`Option.map(Number)`). It turns an empty or blank text into `0` and any other text that is no number into `NaN`, so
 * a caller that forgets the check works with a wrong number; `Number.parse` of `effect` returns an `Option` that is
 * none for empty, blank and non-numeric text (but some for `"NaN"` and for text of a non-finite number such as
 * `"Infinity"` or `"1e999"`, which `Option.filter` with the global `Number.isFinite` keeps out). A literal that is no
 * string (`Number(true)`, `Number(10n)`) parses nothing and stays.
 */
export const noNumberConstructor = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);
    const reportReference = referenceReporter(context, references);
    const reportCallbacks = callbackReporter(reportReference);

    return {
      CallExpression: (node) => {
        reportCallbacks(node);

        if (!isReferenceTo(references, node.callee, NUMBER_FUNCTION)) {
          return;
        }

        if (!Predicate.isTupleOf(node.arguments, 1)) {
          return;
        }

        const argument = node.arguments[0];

        if (argument.type === 'SpreadElement' || (argument.type === 'Literal' && !Predicate.isString(argument.value))) {
          return;
        }

        context.report({
          messageId: 'numberConstructor',
          node,
        });
      },
      NewExpression: (node) => {
        reportCallbacks(node);
        reportReference(node.callee, 'numberObject');
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow parsing text with the global Number(…) call; use Number.parse of effect, which returns an Option.',
    },
    messages: {
      numberCallback: 'Pass `Number.parse` of `effect` instead of the global `Number` (`Option.flatMap(Number.parse)`, `Array.filterMap(Number.parse)`): `Number` turns empty or blank text into `0` and other non-numeric text into `NaN`.',
      numberConstructor:
        'Replace `Number(text)` with `Number.parse(text)` of `effect`, which returns an `Option`: none for empty, blank and non-numeric text, where `Number` returns `0` or `NaN`. `"NaN"` and text of a non-finite number (`"Infinity"`, `"1e999"`) still parse to some; add `Option.filter(globalThis.Number.isFinite)` where only a finite number will do. A byte count such as `File.Info.size` is a `ByteSize`: convert it with `ByteSize.toNumber`, or `ByteSize.toNumberUnsafe` once `ByteSize.min` has bounded it.',
      numberObject: 'Replace `new Number(text)` with `Number.parse(text)` of `effect`: a `Number` object is no number primitive, and `Number` turns empty or blank text into `0`.',
    },
    type: 'problem',
  },
});
