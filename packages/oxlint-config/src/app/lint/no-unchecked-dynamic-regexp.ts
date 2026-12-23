import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { type IdentifierNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The `RegExp` constructor, as the global (`RegExp`) or as Effect's `RegExp.RegExp`.
 */
const REGEXP_CONSTRUCTORS = ['RegExp', 'RegExp.RegExp'];

/**
 * The escaping function whose result matches its argument literally, whatever the argument holds.
 */
const ESCAPE_FUNCTIONS = ['RegExp.escape'];

/**
 * The function that joins a list into one text, and the one that maps it: `Array.join(Array.map(words, RegExp.escape),
 * '|')` is an alternation of escaped words.
 */
const JOIN_FUNCTIONS = ['Array.join'];

/**
 * The function that maps a list, whose callback escapes each item when it is `RegExp.escape`.
 */
const MAP_FUNCTIONS = ['Array.map'];

/**
 * The tag of a template whose text is taken raw, so its static parts stay static, as the global's or as that of the
 * constructor Effect's `String` module exports.
 */
const RAW_TAGS = ['String.raw', 'String.String.raw'];

/**
 * The Schema check whose predicate may compile a pattern to tell whether it is one.
 */
const FILTER_FUNCTIONS = ['Schema.makeFilter'];

/**
 * The deepest nesting of parts followed into a pattern's text, through `const` bindings too, which also ends a cycle.
 */
const MAX_DEPTH = 32;

/**
 * What tells a static pattern from a dynamic one: the file, to follow a `const`, and its references.
 */
interface Reader {
  readonly references: References;
  readonly sourceCode: SourceCode;
}

/**
 * Whether a call maps a list with `RegExp.escape`: `Array.map(words, RegExp.escape)`.
 */
const isEscapedMap = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'CallExpression' || !isReferenceTo(references, node.callee, MAP_FUNCTIONS)) {
    return false;
  }

  return Option.exists(Array.get(node.arguments, 1), (callback) => {
    return isReferenceTo(references, callback, ESCAPE_FUNCTIONS);
  });
};

/**
 * The parts of a call whose text is static when they are: none for a call that is not `RegExp.escape` or a join of
 * escaped items, which `Array.join(Array.map(words, RegExp.escape), '|')` is when its separator is static.
 */
const callParts = (references: References, call: ESTree.CallExpression): Option.Option<readonly ESTree.Node[]> => {
  if (isReferenceTo(references, call.callee, ESCAPE_FUNCTIONS)) {
    return Option.some([]);
  }

  if (
    !isReferenceTo(references, call.callee, JOIN_FUNCTIONS) ||
    !Option.exists(Array.head(call.arguments), (list) => {
      return isEscapedMap(references, list);
    })
  ) {
    return Option.none();
  }

  return Option.some(Array.drop(call.arguments, 1));
};

/**
 * The value of a `const` an identifier names, defined once and never reassigned; none for any other binding.
 */
const constValue = (sourceCode: SourceCode, identifier: IdentifierNode): Option.Option<readonly ESTree.Node[]> => {
  return pipe(resolveVariable(sourceCode, identifier), Option.flatMap(stableConstInitializer), Option.map(Array.of));
};

/**
 * The parts of a tagged template whose text is static when they are: its expressions for `String.raw`, none for any
 * other tag.
 */
const taggedParts = (references: References, tagged: ESTree.TaggedTemplateExpression): Option.Option<readonly ESTree.Node[]> => {
  return Option.liftPredicate(tagged.quasi.expressions, () => {
    return isReferenceTo(references, tagged.tag, RAW_TAGS);
  });
};

/**
 * The parts a pattern's text is made of, which make it static when every one of them is; none for a part that is not
 * static itself. A literal or what `RegExp.escape` returns has no parts; a template (also `String.raw`), a `+` and a
 * choice between two values have their operands, and a `const` its value.
 */
const staticParts = ({ references, sourceCode }: Reader, node: ESTree.Node): Option.Option<readonly ESTree.Node[]> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.withReturnType<Option.Option<readonly ESTree.Node[]>>(),
    Match.discriminator('type')('Literal', () => {
      return Option.some([]);
    }),
    Match.discriminator('type')('TemplateLiteral', (template) => {
      return Option.some(template.expressions);
    }),
    Match.discriminator('type')('TaggedTemplateExpression', (tagged) => {
      return taggedParts(references, tagged);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return callParts(references, call);
    }),
    Match.discriminator('type')('ConditionalExpression', (choice) => {
      return Option.some([choice.consequent, choice.alternate]);
    }),
    Match.discriminator('type')('BinaryExpression', (binary) => {
      return Option.liftPredicate([binary.left, binary.right], () => {
        return binary.operator === '+';
      });
    }),
    Match.when(isNodeOfType('Identifier'), (identifier) => {
      return constValue(sourceCode, identifier);
    }),
    Match.orElse(Option.none<readonly ESTree.Node[]>),
  );
};

/**
 * Whether a pattern's text is fixed where it is written, or matches its parts literally: a literal, a template (also
 * `String.raw`) or `+` of static parts, a choice between static parts, a `const` holding one, or what `RegExp.escape`
 * returns, also a list of escaped items joined with a static separator.
 */
const isStaticPattern = (reader: Reader, node: ESTree.Node, depth: number): boolean => {
  if (depth >= MAX_DEPTH) {
    return false;
  }

  return Option.exists(staticParts(reader, node), (parts) => {
    return Array.every(parts, (part) => {
      return isStaticPattern(reader, part, depth + 1);
    });
  });
};

/**
 * Whether a node sits in a call to `Schema.makeFilter`, as the predicate that checks a pattern compiles.
 */
const isInsideFilter = (references: References, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return ancestor.type === 'CallExpression' && isReferenceTo(references, ancestor.callee, FILTER_FUNCTIONS);
  });
};

/**
 * Requires a regular expression whose pattern is known only at run time (a configuration's text, a parameter) to be
 * compiled where it is checked: in a `Schema.makeFilter` that refuses a pattern that does not compile when the
 * configuration loads. A pattern compiled anywhere else throws on every call once a bad one gets in, which a
 * fail-closed Policy turns into refusing everything. A static pattern passes: a literal, a template or concatenation of
 * static parts, a `const` holding one, and a value passed through `RegExp.escape` (also a list of them joined with a
 * static separator).
 */
export const noUncheckedDynamicRegexp = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    const reader: Reader = {
      references,
      sourceCode: context.sourceCode,
    };

    /**
     * Reports a construction of a `RegExp` from a dynamic pattern outside a Schema filter.
     */
    const check = (node: ESTree.CallExpression | ESTree.NewExpression) => {
      if (!isReferenceTo(references, node.callee, REGEXP_CONSTRUCTORS)) {
        return;
      }

      const pattern = Array.head(node.arguments);

      if (Option.isNone(pattern) || isStaticPattern(reader, pattern.value, 0) || isInsideFilter(references, node)) {
        return;
      }

      context.report({
        messageId: 'dynamicRegExp',
        node,
      });
    };

    return {
      CallExpression: check,
      NewExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Compile a regular expression from a run-time pattern only in a Schema filter, where a bad pattern is refused when it is decoded.',
    },
    messages: {
      dynamicRegExp:
        'Check a regular expression whose pattern is known only at run time in a `Schema.makeFilter` when the configuration loads, so a bad pattern is refused there instead of throwing on every call; compile the checked text in the one helper beside that filter, exempted from this rule with its reason. A literal pattern, a `const` holding one, and a value passed through `RegExp.escape(…)` need no check.',
    },
    type: 'problem',
  },
});
