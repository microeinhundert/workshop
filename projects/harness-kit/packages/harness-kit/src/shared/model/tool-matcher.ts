import { Array, Option, pipe, Predicate, RegExp, String } from 'effect';

/**
 * The character of a tool matcher that stands for any run of characters, none included.
 */
const WILDCARD = '*';

/**
 * The regular expression source of a tool matcher: every `*` anywhere in it stands for any run of characters, and every
 * other character for itself. It is the pattern of Claude Code's hook `matcher`.
 */
export const toolMatcherPattern = (matcher: string) => {
  return pipe(matcher, String.split(WILDCARD), Array.map(RegExp.escape), Array.join('.*'));
};

/**
 * Where the pieces of a matcher between its wildcards are found in a name, each after the one before: the name's rest
 * after the last piece found, none when a piece is missing.
 */
const restAfterPieces = (name: string, pieces: readonly string[]) => {
  return Array.reduce(pieces, Option.some(name), (rest, piece) => {
    return Option.flatMap(rest, (text) => {
      return Option.map(String.indexOf(text, piece), (found) => {
        return pipe(text, String.slice(found + piece.length));
      });
    });
  });
};

/**
 * Whether a name is what a wildcard matcher, split at its `*`, names: it starts with the first piece, ends with the
 * last, and holds the pieces between in order.
 */
const matchesWildcard = (toolName: string, pieces: readonly [string, ...string[]]) => {
  const first = Array.headNonEmpty(pieces);
  const last = Array.lastNonEmpty(pieces);
  const middle = Array.drop(Array.dropRight(pieces, 1), 1);

  if (!pipe(toolName, String.startsWith(first)) || !pipe(toolName, String.endsWith(last)) || toolName.length < first.length + last.length) {
    return false;
  }

  return Option.isSome(restAfterPieces(pipe(toolName, String.slice(first.length, toolName.length - last.length)), middle));
};

/**
 * Whether a tool matcher names the given tool: exactly, or with each `*` standing for any run of characters (`mcp__*`,
 * `mcp__*__createIssue`, `*__createIssue`).
 */
export const namesTool = (toolName: string) => {
  return (matcher: string) => {
    const pieces = String.split(matcher, WILDCARD);

    if (!Array.isReadonlyArrayNonEmpty(pieces) || Predicate.isTupleOf(pieces, 1)) {
      return matcher === toolName;
    }

    return matchesWildcard(toolName, pieces);
  };
};
