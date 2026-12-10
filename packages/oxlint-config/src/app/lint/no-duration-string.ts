import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * A string that is a whole Effect duration input and nothing else, such as `'20 seconds'`, `'250 millis'` and
 * `'-5 seconds'`. Its number may be any token that starts like a number (`'1E3 millis'`, `'.5 seconds'`, `'+1 hour'`,
 * `'0x10 millis'`): such a string type-checks as a `Duration.Input` but throws when it is parsed, because the installed
 * `Duration` accepts only an optional minus, digits and an optional fraction.
 */
const DURATION_STRING = /^(?:[-+.]?\d\S*\s+(?:nanos?|micros?|millis?|seconds?|minutes?|hours?|days?|weeks?))$/u;

/**
 * The word an infinite duration is written as (`'Infinity'`, `'-Infinity'`). Alone it is plain text wherever it is not
 * passed to a function that takes a duration (a corrupt-record fixture), so it is reported only as an argument of a
 * call of a module's function (`Effect.timeout(work, 'Infinity')`), never of a plain function (`recordSync(root,
 * 'Infinity')`).
 */
const INFINITE_TEXT = /^[-+]?Infinity$/u;

/**
 * A name that starts with a capital letter, as a module's namespace does.
 */
const CAPITALISED = /^[A-Z]/u;

/**
 * Whether a node is an argument of a call written `Module.function(…)`, a member of a capitalised namespace such as
 * `Effect` or `Duration`.
 */
const isModuleCallArgument = (node: ESTree.Node): boolean => {
  const call = node.parent;

  if (call?.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') {
    return false;
  }

  const owner = call.callee.object;

  return owner.type === 'Identifier' && CAPITALISED.test(owner.name);
};

/**
 * Whether a node is the key of the property, member or signature it sits in, where a string names a field and is no
 * duration input.
 */
const isKey = (node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('Property', 'PropertyDefinition', 'MethodDefinition', 'AccessorProperty', 'TSPropertySignature', ({ key }) => {
      return key === node;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a string node is a value a program passes on: neither a key nor a literal type such as `type Pause = '2
 * seconds'`.
 */
const isValuePosition = (node: ESTree.Node): boolean => {
  return node.parent?.type !== 'TSLiteralType' && !isKey(node);
};

/**
 * Whether a text is a whole duration input.
 */
const isDurationText = (text: string): boolean => {
  return DURATION_STRING.test(text);
};

/**
 * Whether a string node is a duration input: a whole duration text, or an infinite one passed to a module's function.
 */
const isDurationInput = (text: string, node: ESTree.Node): boolean => {
  if (isDurationText(text)) {
    return true;
  }

  return INFINITE_TEXT.test(text) && isModuleCallArgument(node);
};

/**
 * Whether a template literal without holes spells a whole duration input.
 */
const spellsDuration = (node: ESTree.TemplateLiteral): boolean => {
  return (
    Array.isReadonlyArrayEmpty(node.expressions) &&
    Option.exists(Array.head(node.quasis), (quasi) => {
      return isDurationText(quasi.value.raw);
    })
  );
};

/**
 * Rejects a time span written as a string, such as `Effect.sleep('2 seconds')`; code writes every span with a
 * `Duration` constructor (`Duration.seconds(2)`, `Duration.infinity`), so spans read, compare and convert the same way
 * everywhere. Prose that merely mentions a span, such as `'Wait 20 seconds'`, a key and a literal type are no duration
 * input and pass.
 */
export const noDurationString = defineRule({
  create: (context) => {
    /**
     * Reports a duration string.
     */
    const report = (node: ESTree.Node) => {
      context.report({
        messageId: 'durationString',
        node,
      });
    };

    return {
      Literal: (node) => {
        if (!Predicate.isString(node.value)) {
          return;
        }

        if (isDurationInput(node.value, node) && isValuePosition(node)) {
          report(node);
        }
      },
      TemplateLiteral: (node) => {
        if (spellsDuration(node) && isValuePosition(node)) {
          report(node);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a time span written as a string; write it with a Duration constructor.',
    },
    messages: {
      durationString: 'Write this time span with a `Duration` constructor or constant, such as `Duration.seconds(2)` or `Duration.infinity`, not a string (a number such as `1e3`, `.5` or `+1` would even throw).',
    },
    type: 'suggestion',
  },
});
