import { Array, Function, Option, Predicate } from 'effect';
import type { Comment, ESTree, Fix, Fixer, Location, SourceCode, Token } from 'vite-plus/lint/plugins';

/**
 * A syntax token or a comment, as the token API returns them when comments are included.
 */
type TokenOrComment = Comment | Token;

/**
 * Anything with a source location: a node, a token or a comment.
 */
interface Located {
  readonly loc: Location;
}

/**
 * Whether a token is the punctuator `value`; comment text never counts as punctuation.
 */
const isPunctuator = (token: TokenOrComment, value: string): boolean => {
  return token.type === 'Punctuator' && token.value === value;
};

/**
 * Whether a token is a closing brace.
 */
export const isClosingBrace = (token: TokenOrComment): boolean => {
  return isPunctuator(token, '}');
};

/**
 * Whether a token is anything but a semicolon, to look past a statement's optional final semicolon.
 */
export const isNotSemicolon = (token: TokenOrComment): boolean => {
  return !isPunctuator(token, ';');
};

/**
 * Whether the second location starts on the line where the first one ends.
 */
const isOnSameLine = (left: Located, right: Located): boolean => {
  return left.loc.end.line === right.loc.start.line;
};

/**
 * Whether a node starts and ends on the same line.
 */
export const isSingleLine = (node: ESTree.Node): boolean => {
  return node.loc.start.line === node.loc.end.line;
};

/**
 * Token before a semicolon-less style's leading semicolon (`foo()\n;[1].forEach(bar)`), whose semicolon belongs to the next line.
 */
const semicolonLessEnd = (statement: ESTree.Node, lastToken: Token, sourceCode: SourceCode): Option.Option<Token> => {
  const before = sourceCode.getTokenBefore(lastToken);
  const after = sourceCode.getTokenAfter(lastToken);

  if (Predicate.isNull(before) || Predicate.isNull(after) || before.range[0] < statement.range[0] || isNotSemicolon(lastToken)) {
    return Option.none();
  }

  if (isOnSameLine(before, lastToken) || !isOnSameLine(lastToken, after)) {
    return Option.none();
  }

  return Option.some(before);
};

/**
 * Last token that really ends a statement, ignoring a semicolon that starts the next line in semicolon-less style.
 */
const statementEnd = (statement: ESTree.Node, sourceCode: SourceCode): Option.Option<Token> => {
  return Option.map(Option.fromNullishOr(sourceCode.getLastToken(statement)), (lastToken) => {
    return Option.getOrElse(semicolonLessEnd(statement, lastToken, sourceCode), Function.constant(lastToken));
  });
};

/**
 * Whether a blank line follows `token`, or any later token or comment, up to the start of `next`.
 */
const hasBlankLineAfter = (token: TokenOrComment, next: ESTree.Node, sourceCode: SourceCode): boolean => {
  const following = sourceCode.getTokenAfter(token, {
    includeComments: true,
  });

  if (Predicate.isNull(following)) {
    return false;
  }

  if (following.loc.start.line - token.loc.end.line >= 2) {
    return true;
  }

  if (following.range[0] >= next.range[0]) {
    return false;
  }

  return hasBlankLineAfter(following, next, sourceCode);
};

/**
 * Whether a blank line separates two statements; comments between them split the gap into separate stretches.
 */
export const hasBlankLineBetween = (previous: ESTree.Node, next: ESTree.Node, sourceCode: SourceCode): boolean => {
  return Option.exists(statementEnd(previous, sourceCode), (end) => {
    return next.loc.start.line - end.loc.end.line >= 2 && hasBlankLineAfter(end, next, sourceCode);
  });
};

/**
 * Last token or comment on the line where `token` ends and before `next`, so a blank line goes after trailing comments.
 */
const lineEnd = (token: TokenOrComment, next: ESTree.Node, sourceCode: SourceCode): TokenOrComment => {
  const following = sourceCode.getTokenAfter(token, {
    includeComments: true,
  });

  if (Predicate.isNull(following) || following.range[0] >= next.range[0] || !isOnSameLine(token, following)) {
    return token;
  }

  return lineEnd(following, next, sourceCode);
};

/**
 * Fix that inserts a blank line after the previous statement and its trailing comments,
 * breaking the line first when the next statement starts on the same line.
 */
export const insertBlankLine = (
  fixer: Fixer,
  statements: {
    readonly next: ESTree.Node;
    readonly previous: ESTree.Node;
  },
  sourceCode: SourceCode,
): Fix | null => {
  const { next, previous } = statements;

  return Option.match(statementEnd(previous, sourceCode), {
    onNone: Function.constNull,
    onSome: (end) => {
      const anchor = lineEnd(end, next, sourceCode);

      if (isOnSameLine(anchor, next)) {
        return fixer.insertTextAfter(anchor, '\n\n');
      }

      return fixer.insertTextAfter(anchor, '\n');
    },
  });
};

/**
 * Location to report for a statement: the whole statement when it fits on one line, otherwise its first line.
 */
export const firstLineLocation = (statement: ESTree.Node, sourceCode: SourceCode): Location => {
  const { start } = statement.loc;

  if (isSingleLine(statement)) {
    return statement.loc;
  }

  return Option.match(Array.get(sourceCode.lines, start.line - 1), {
    onNone: Function.constant(statement.loc),
    onSome: (firstLine) => {
      return {
        end: {
          column: firstLine.length,
          line: start.line,
        },
        start,
      };
    },
  });
};
