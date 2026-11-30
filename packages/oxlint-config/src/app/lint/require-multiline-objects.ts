import { Array, Function, HashSet, Match, Option, pipe, Record, String, type Types } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';

/**
 * A node whose members sit between braces: an object literal, an object type or an interface body.
 */
type BracedNode = ESTree.ObjectExpression | ESTree.TSInterfaceBody | ESTree.TSTypeLiteral;

/**
 * The node types of every function and function type, whose parameters the formatter keeps object types inline in.
 */
const FUNCTION_TYPES = HashSet.fromIterable(Record.keys(functionSignatureVisitor(Function.constVoid)));

/**
 * The members between a braced node's braces.
 */
const membersOf = (node: BracedNode): readonly ESTree.Node[] => {
  return Match.value(node).pipe(
    Match.discriminatorsExhaustive('type')({
      ObjectExpression: (object) => {
        return object.properties;
      },
      TSInterfaceBody: (body) => {
        return body.body;
      },
      TSTypeLiteral: (literal) => {
        return literal.members;
      },
    }),
  );
};

/**
 * The node a parameter belongs to: its function, or for a constructor's parameter property
 * (`constructor(private readonly options: { … })`) the constructor the property sits in.
 */
const parameterOwner = (parameter: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.flatMap(Option.fromNullishOr(parameter.parent), (owner) => {
    return Match.value(owner).pipe(
      Match.discriminator('type')('TSParameterProperty', (property) => {
        return Option.fromNullishOr<ESTree.Node | null>(property.parent);
      }),
      Match.orElse((other) => {
        return Option.some<ESTree.Node>(other);
      }),
    );
  });
};

/**
 * Whether a node is the type annotation of a function parameter, a constructor's parameter property among them.
 */
const isFunctionParameterAnnotation = (annotation: ESTree.Node): boolean => {
  return (
    annotation.type === 'TSTypeAnnotation' &&
    pipe(
      Option.fromNullishOr(annotation.parent),
      Option.flatMap(parameterOwner),
      Option.exists((owner) => {
        return HashSet.has(FUNCTION_TYPES, owner.type);
      }),
    )
  );
};

/**
 * Whether an object type annotates a function parameter, which the formatter always prints on the parameter's line.
 */
const annotatesParameter = (node: BracedNode) => {
  const annotation = node.parent;

  return node.type === 'TSTypeLiteral' && isFunctionParameterAnnotation(annotation);
};

/**
 * Whether a node is a row of a data table: an object literal on one line that is an element of an array literal and
 * holds only plain keys with literal values (`{ lat: 48.1, lon: 11.6 }`). The formatter keeps such a row on its line, and
 * a table of hundreds of them stays readable as a table.
 */
const isDataRow = (node: BracedNode): boolean => {
  return (
    node.type === 'ObjectExpression' &&
    node.parent.type === 'ArrayExpression' &&
    node.loc.start.line === node.loc.end.line &&
    Array.every(node.properties, (property) => {
      return property.type === 'Property' && !property.computed && (property.value.type === 'Literal' || (property.value.type === 'TemplateLiteral' && Array.isReadonlyArrayEmpty(property.value.expressions)));
    })
  );
};

/**
 * The opening brace of a braced node when its first member, or a comment before it, starts on the brace's line.
 */
const braceOnMemberLine = (node: BracedNode, sourceCode: SourceCode) => {
  const openBrace = Option.fromNullishOr(sourceCode.getFirstToken(node));

  return Option.filter(openBrace, (brace) => {
    return Option.exists(
      Option.fromNullishOr(
        sourceCode.getTokenAfter(brace, {
          includeComments: true,
        }),
      ),
      (first) => {
        return first.loc.start.line === brace.loc.end.line;
      },
    );
  });
};

/**
 * The line break a fix inserts after an opening brace: a new line indented one level (two spaces) deeper than the line
 * the brace is on, where the formatter keeps the first member, then prints the rest one per line.
 */
const lineBreakAfter = (brace: ESTree.Token, sourceCode: SourceCode): string => {
  const line = Option.getOrElse(Array.get(sourceCode.lines, brace.loc.start.line - 1), Function.constant(''));
  const indentation = pipe(line, String.match(/^\s*/u), Option.flatMap(Array.head), Option.getOrElse(Function.constant('')));

  return `\n${indentation}  `;
};

/**
 * The range between an opening brace and the token or comment after it, which the line break replaces.
 */
const spaceAfter = (brace: ESTree.Token, sourceCode: SourceCode): Types.Mutable<readonly [number, number]> => {
  const braceEnd = brace.range[1];

  const next = Option.fromNullishOr(
    sourceCode.getTokenAfter(brace, {
      includeComments: true,
    }),
  );

  const nextStart = Option.match(next, {
    onNone: Function.constant(braceEnd),
    onSome: (token) => {
      return token.range[0];
    },
  });

  return [braceEnd, nextStart];
};

/**
 * Requires a line break after the opening brace of every non-empty object literal, object type and interface body,
 * so that the formatter, which keeps such objects expanded, prints one member per line. Object types that annotate a
 * function parameter are exempt: the formatter collapses them onto the parameter's line. So is a row of a data table, a
 * one-line object of literal values in an array literal, which stays one row per line. The fix replaces the white
 * space after the brace with a line break and the indentation of the brace's line plus two spaces; it relies on the
 * formatter to indent the members of nested braces and to print one member per line.
 */
export const requireMultilineObjects = defineRule({
  create: (context) => {
    /**
     * Reports a non-empty braced node whose first member shares the opening brace's line.
     */
    const check = (node: BracedNode) => {
      const openBrace = braceOnMemberLine(node, context.sourceCode);

      if (Array.isReadonlyArrayEmpty(membersOf(node)) || annotatesParameter(node) || isDataRow(node) || Option.isNone(openBrace)) {
        return;
      }

      context.report({
        fix: (fixer) => {
          return fixer.replaceTextRange(spaceAfter(openBrace.value, context.sourceCode), lineBreakAfter(openBrace.value, context.sourceCode));
        },
        loc: openBrace.value.loc,
        messageId: 'expectedLineBreak',
        node,
      });
    };

    return {
      ObjectExpression: check,
      TSInterfaceBody: check,
      TSTypeLiteral: check,
    };
  },
  meta: {
    docs: {
      description: 'Require every non-empty object literal, object type and interface body to put one member per line.',
    },
    fixable: 'whitespace',
    hasSuggestions: false,
    messages: {
      expectedLineBreak: 'Put a line break after this brace; the formatter then prints one member per line.',
    },
    schema: [],
    type: 'layout',
  },
});
