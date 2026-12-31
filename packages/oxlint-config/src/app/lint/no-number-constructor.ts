import { Array, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { globalReferences, isReferenceTo, type References } from '../../shared/lib/references.ts';

/**
 * The global `Number` function, however a reference reaches it (`Number`,
 * `globalThis.Number`, or `Number.Number` of `effect`, whose import shadows the name).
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
 * Whether a call takes its argument as a class, not as a function that
 * parses: `Match.instanceOf(Number)`, `Schema.instanceOf(Number)`.
 */
const takesClass = (callee: ESTree.Node): callee is ESTree.MemberExpression => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'instanceOf');
};

/**
 * Reports the global `Number` handed on as an argument, however it is
 * wrapped (`as`, parentheses, `?.`), except to a call that takes a class.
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
 * Bans parsing text with the global `Number` (`Number.Number` of `effect` is the same function): a `Number(…)` call,
 * `new Number(…)`, or `Number` handed on as a callback (`Option.map(Number)`). It turns an empty or blank text into `0`
 * and any other text that is no number into `NaN`, so a caller that forgets the check works with a wrong number. The
 * text is read by a schema that checks it first, the form `house/no-unchecked-number-text` holds a coercion to.
 * `Number.parse` of `effect` returns an `Option` that is none for empty, blank and non-numeric text, but reads `0x10`,
 * `1.`, `"NaN"` and `"Infinity"` as `Number` does, so it is for text a pattern has matched already; no rule asks
 * whether one has, since the match is mostly in another expression (the group of a regular expression, a test some
 * lines before). A literal that is no string (`Number(true)`, `Number(10n)`) parses nothing and stays.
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
      description: 'Disallow parsing text with the global Number(…) call; read it with a schema that checks the text first.',
    },
    messages: {
      numberCallback:
        '`Number` as a callback turns empty or blank text into `0` and other text that is no number into `NaN`. Decode each text with a schema that checks it first, built once (`Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`), or pass `Number.parse` of `effect` where a pattern has matched the text already.',
      numberConstructor:
        '`Number(text)` returns `0` for empty or blank text and `NaN` for other text that is no number. Read the text with a schema that checks it first: `Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`. Text a pattern has matched already is `Number.parse(text)` of `effect`, an `Option`; on any other text `Number.parse` reads `0x10` as 16 and `Infinity` as a number, as `Number` does. A byte count such as `File.Info.size` is a `ByteSize`: convert it with `ByteSize.toNumber`, or `ByteSize.toNumberUnsafe` once `ByteSize.min` has bounded it.',
      numberObject:
        '`new Number(text)` makes an object, which is no number primitive, and reads empty or blank text as `0`. Read the text with a schema that checks it first: `Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`.',
    },
    type: 'problem',
  },
});
